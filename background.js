import * as X from './lib/extract.js';
import { load, save, patchState, activeSources } from './lib/store.js';

const HOUR = 36e5, DAY = 864e5;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- schedule ----------
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await ensureTick();
  if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('settings.html?welcome') });
});
chrome.runtime.onStartup.addListener(async () => { await patchState({ running: 0 }); await ensureTick(); tick(); });
async function ensureTick() {
  if (!(await chrome.alarms.get('tick'))) chrome.alarms.create('tick', { delayInMinutes: 1, periodInMinutes: 30 });
}
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'tick') tick(); });

async function tick() {
  const { settings, state } = await load();
  if (!settings.setupDone) return;
  if (Date.now() - state.lastRun >= settings.every * HOUR - 5 * 60e3) await check(false);
  await sendAlerts();
  await sendReminders();
}

chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  if (msg?.type === 'check') { check(true).then(sendAlerts); reply({ started: true }); }
  if (msg?.type === 'read') { readOne(msg.id); reply({}); }
  if (msg?.type === 'badge') { updateBadge(); reply({}); }
});

// Asking for access to a new site can close the popup, so finish adding it here.
chrome.permissions.onAdded.addListener(async () => {
  const { pending } = await chrome.storage.local.get('pending');
  if (!pending) return;
  if (!(await chrome.permissions.contains({ origins: [new URL(pending.url).origin + '/*'] }))) return;
  await chrome.storage.local.remove('pending');
  const { settings } = await load();
  if (!settings.mySources.some(s => s.url === pending.url)) {
    settings.mySources.push(pending);
    await save({ settings });
  }
  readOne(pending.id);
});

// ---------- reading ----------
async function get(url) {
  const res = await fetch(url, { credentials: 'omit', cache: 'no-cache', signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(res.status === 404 ? 'The page has moved or was removed' : res.status === 403 || res.status === 429 ? 'The site refused the check' : `The site answered with error ${res.status}`);
  return { text: await res.text(), url: res.url || url, type: res.headers.get('content-type') || '' };
}

let opening = null;
async function parser() {
  const open = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  if (open.length) return;
  opening ||= chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['DOM_PARSER'], justification: 'Read promo titles and dates out of web pages and feeds.' }).finally(() => { opening = null; });
  await opening;
}
async function parse(job, text, base, opts) {
  await parser();
  const r = await chrome.runtime.sendMessage({ target: 'offscreen', job, text, base, opts });
  if (!r || r.error) throw new Error('The page could not be read');
  return r.ok;
}

// Some pages only fill in inside a real tab. Open one quietly, read it, close it.
async function readTab(src) {
  const tab = await chrome.tabs.create({ url: src.url, active: false });
  try {
    for (let i = 0; i < 50 && (await chrome.tabs.get(tab.id)).status !== 'complete'; i++) await sleep(500);
    let best = [], same = 0;
    for (let i = 0; i < 12 && same < 2; i++) {
      await sleep(1500);
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['lib/parse-dom.js'] });
      const [r] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: opts => AbangParse.page(document, location.href, opts),
        args: [{ match: src.match, cards: !!src.cards }]
      });
      const now = r?.result || [];
      same = now.length >= 3 && now.length === best.length ? same + 1 : 0;
      if (now.length > best.length) best = now;
    }
    return best;
  } finally {
    const t = await chrome.tabs.get(tab.id).catch(() => null);
    if (t && !t.active) await chrome.tabs.remove(tab.id).catch(() => {});
  }
}

async function readSource(src, settings) {
  if (src.how === 'tab') {
    if (!settings.openTabs) return null;
    return readTab(src);
  }
  const page = await get(src.url);
  const isFeed = src.how === 'feed' || (src.mine && /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)?<(?:rss|feed|rdf)/i.test(page.text));
  if (isFeed) {
    const list = await parse('feed', page.text);
    return list.map(x => ({ ...x, sourceName: src.name })).filter(x => X.keepNews(x, { mine: src.mine }));
  }
  const list = await parse('page', page.text, page.url, { match: src.match, cards: src.cards });
  if (!list.length && src.mine && settings.openTabs) return readTab(src);
  return list;
}

// ---------- the check ----------
class Book {
  constructor(items, now) { this.items = items; this.now = now; this.fresh = 0; }
  add(raw, src) {
    const it = X.analyse(raw, src, this.now);
    if (src.trust === 'listing' && !src.kind && !X.isDeal(`${it.title} ${it.desc}`)) return;
    const old = this.items[it.id];
    if (old) {
      it.firstSeen = old.firstSeen; it.alerted = old.alerted; it.detailAt = old.detailAt;
      if (old.detailAt) { it.end ||= old.end; it.start ||= old.start; it.minSpend ||= old.minSpend; it.code ||= old.code; it.offer ||= old.offer; it.register ||= old.register; }
      if (old.source === it.source) it.kinds = [...new Set([...it.kinds, ...old.kinds])];
    } else { it.firstSeen = this.now; this.fresh++; }
    it.seen = this.now;
    this.items[it.id] = it;
  }
}

// Keep anything the person saved from "Scan this page" while a check was running.
async function saveItems(book) {
  const { items } = await load();
  for (const it of Object.values(items)) if (it.source === 'scan' && !book.items[it.id]) book.items[it.id] = it;
  await save({ items: book.items });
}

async function progress(done, total, label) { await patchState({ running: Date.now(), progress: { done, total, label } }); }

let busy = null;
function check(manual) { return (busy ||= runCheck(manual).catch(e => console.error('Abang check failed', e)).finally(async () => { busy = null; await patchState({ running: 0, progress: null }); })); }

async function runCheck(manual) {
  const { settings, items, state } = await load();
  const now = Date.now(), book = new Book(items, now), status = { ...state.sources };
  const sources = activeSources(settings);
  const tabGap = manual ? HOUR : 20 * HOUR;
  const quick = sources.filter(s => s.how !== 'tab');
  const slow = settings.openTabs ? sources.filter(s => s.how === 'tab' && now - (status[s.id]?.at || 0) > tabGap) : [];
  const topics = settings.off.includes('news') ? [] : settings.topics;
  const total = quick.length + slow.length + topics.length;
  let done = 0;
  const step = async label => { done++; await progress(done, total, label); };
  await progress(0, total, 'Starting');

  const readInto = async src => {
    try {
      const list = await readSource(src, settings);
      if (list) {
        for (const raw of list) book.add(raw, src);
        status[src.id] = list.length || src.how === 'feed' || src.mine ? { at: now, ok: true, count: list.length } : { at: now, ok: false, count: 0, error: 'No promos found on the page. Its layout may have changed' };
      }
    } catch (e) {
      status[src.id] = { ...(status[src.id] || {}), at: now, ok: false, error: plain(e) };
    }
    await step(src.name);
  };

  const news = async () => {
    let ok = 0, count = 0, error = '';
    for (const t of topics) {
      const q = t.q.replace('{sale}', X.nearestSale(now));
      try {
        const page = await get('https://www.bing.com/news/search?q=' + encodeURIComponent(q) + '&format=rss');
        const list = (await parse('feed', page.text)).filter(x => X.keepNews(x, t, now));
        for (const x of list) book.add(x, { id: 'news', name: 'News', trust: 'news', kind: t.kind });
        ok++; count += list.length;
      } catch (e) { error = plain(e); }
      await step('News: ' + q);
      await sleep(350);
    }
    if (topics.length) status.news = ok ? { at: now, ok: true, count } : { at: now, ok: false, count: 0, error };
  };

  await Promise.all([...quick.map(readInto), news()]);
  await tidy(book, settings, status, now);
  await saveItems(book);
  await patchState({ sources: status });
  for (const src of slow) await readInto(src);

  await details(book, sources, settings, now);
  await tidy(book, settings, status, now);
  const list = Object.values(book.items);
  if (!state.firstDone) {
    for (const it of list) it.alerted = true;
    const fit = list.filter(it => !it.dupOf && X.rank(it, settings, now).mine).length;
    if (settings.alerts !== 'off' && list.length) notify('first', `Abang found ${list.length} promos`, fit ? `${fit} of them fit what you have. Click to see them.` : 'Click to see them.');
  }
  await saveItems(book);
  await patchState({ sources: status, lastRun: now, firstDone: state.firstDone || list.length > 0 });
  await updateBadge();
  await chrome.offscreen.closeDocument().catch(() => {});
}

const plain = e => e?.name === 'TimeoutError' ? 'The site took too long to answer' : /Failed to fetch|NetworkError/i.test(e?.message) ? 'The site could not be reached' : String(e?.message || e);

// Open the terms page of promos the person can use, a few per check, to learn the
// end date, minimum spend, code and whether they must register first.
async function details(book, sources, settings, now) {
  const until = Date.now() + 2.5 * 60e3;
  await Promise.all(sources.filter(s => s.details).map(async src => {
    const list = Object.values(book.items)
      .filter(it => it.source === src.id && !it.detailAt)
      .map(it => ({ it, r: X.rank(it, settings, now) }))
      .sort((a, b) => (b.r.mine - a.r.mine) || b.r.score - a.r.score).slice(0, 20);
    for (const { it } of list) {
      if (Date.now() > until) return;
      try {
        const page = await get(it.url);
        const m = await parse('main', page.text, page.url);
        X.addDetails(it, m.text, now);
      } catch { it.detailTries = (it.detailTries || 0) + 1; if (it.detailTries > 2) it.detailAt = now; }
      await sleep(600);
    }
  }));
}

async function tidy(book, settings, status, now) {
  const { marks } = await load('marks');
  const on = new Set([...activeSources(settings).map(s => s.id), 'news', 'scan']);
  if (settings.off.includes('news')) on.delete('news');
  for (const it of Object.values(book.items)) {
    const saved = marks[it.id]?.saved;
    const over = it.end && X.daysLeft(it.end, now) < 0;
    const old = it.published && now - it.published > (it.kinds[0] === 'know' ? 7 : 21) * DAY && !(it.end && !over);
    const s = status[it.source];
    const gone = it.source !== 'news' && it.trust !== 'news' && s?.ok && s.at === now && it.seen < now;
    const drop = saved ? over && X.daysLeft(it.end, now) < -7 : over || old || gone || !on.has(it.source) || X.skipped(it, settings);
    if (drop) delete book.items[it.id];
  }
  X.groupRepeats(Object.values(book.items));
}

async function readOne(id) {
  if (busy) await busy;
  const { settings, items, state } = await load();
  const src = activeSources(settings).find(s => s.id === id);
  if (!src) return;
  const now = Date.now(), book = new Book(items, now);
  let st;
  try {
    const list = await readSource(src, settings) || [];
    for (const raw of list) book.add(raw, src);
    // The first read is what was already there, not news.
    for (const it of Object.values(book.items)) if (it.source === id) it.alerted = true;
    st = { at: now, ok: true, count: list.length };
  } catch (e) { st = { at: now, ok: false, count: 0, error: plain(e) }; }
  await saveItems(book);
  await patchState({ sources: { ...state.sources, [id]: st } });
}

// ---------- telling the person ----------
function notify(id, title, message) {
  chrome.notifications.create(id, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/128.png'), title: title.slice(0, 90), message: message.slice(0, 240) });
}
const isQuiet = s => { if (!s.quiet) return false; const h = new Date().getHours(); return s.quietFrom > s.quietTo ? h >= s.quietFrom || h < s.quietTo : h >= s.quietFrom && h < s.quietTo; };
const facts = it => {
  const d = it.end ? X.daysLeft(it.end) : null;
  if (it.start && it.start > Date.now()) return [it.sourceName, `Starts ${new Date(it.start).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`, it.code ? `Code ${it.code}` : '', it.minSpend ? `Min. spend ${X.peso(it.minSpend)}` : '', it.register ? 'Register first' : ''].filter(Boolean).join('. ') + '.';
  return [it.sourceName, d === null ? '' : d === 0 ? 'Ends today' : d === 1 ? 'Ends tomorrow' : `Ends in ${d} days`, it.code ? `Code ${it.code}` : '', it.minSpend ? `Min. spend ${X.peso(it.minSpend)}` : '', it.register ? 'Register first' : ''].filter(Boolean).join('. ') + '.';
};

async function sendAlerts() {
  const { settings, items, marks, state } = await load();
  if (!state.firstDone || isQuiet(settings)) return;
  const fresh = Object.values(items).filter(it => !it.alerted);
  if (!fresh.length) return;
  const pick = settings.alerts === 'off' ? [] : fresh
    .filter(it => !it.dupOf && !marks[it.id]?.hidden && X.rank(it, settings).mine && (settings.alerts === 'all' || X.isBig(it, settings)))
    .sort((a, b) => X.rank(b, settings).score - X.rank(a, settings).score);
  for (const it of fresh) it.alerted = true;
  await save({ items });
  if (pick.length === 1) notify('deal:' + pick[0].id, pick[0].title, facts(pick[0]));
  else if (pick.length) notify('batch', `${pick.length} new promos for you`, pick.slice(0, 3).map(it => it.title.slice(0, 70)).join('\n'));
}

async function sendReminders() {
  const { settings, items, marks } = await load();
  if (!settings.remindSaved || isQuiet(settings) || new Date().getHours() < 9) return;
  let changed = false;
  for (const it of Object.values(items)) {
    const m = marks[it.id];
    if (!m?.saved || m.reminded || !it.end) continue;
    const d = X.daysLeft(it.end);
    if (d > 1 || d < 0) continue;
    m.reminded = changed = true;
    notify('deal:' + it.id, `${d ? 'Ends tomorrow' : 'Ends today'}: ${it.title}`, facts(it));
  }
  if (changed) await save({ marks });
}

chrome.notifications.onClicked.addListener(async id => {
  chrome.notifications.clear(id);
  if (id.startsWith('deal:')) {
    const { items } = await load();
    const it = items[id.slice(5)];
    if (it) return chrome.tabs.create({ url: it.url });
  }
  chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?full') });
});

async function updateBadge() {
  const { settings, items, marks, state } = await load();
  const since = state.lastOpened;
  const n = since ? Object.values(items).filter(it => it.firstSeen > since && !it.dupOf && !marks[it.id]?.hidden && X.rank(it, settings).mine).length : 0;
  await chrome.action.setBadgeBackgroundColor({ color: '#C81E3A' });
  await chrome.action.setBadgeTextColor({ color: '#FFFFFF' });
  await chrome.action.setBadgeText({ text: n ? (n > 99 ? '99+' : String(n)) : '' });
}

import * as X from './lib/extract.js';
import { load, save, allSources } from './lib/store.js';
import { KINDS, BRANDS } from './lib/sources.js';

const $ = s => document.querySelector(s);
const full = location.search.includes('full');
document.body.classList.toggle('full', full);

let db, tab = 'you', openId = null, shown = 60, scanned = null, page = null;
const nameOf = Object.fromEntries(BRANDS.map(b => [b.id, b.name]));

// Everything on screen is built as text, never as HTML, because titles come from other sites.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false && x !== ''));
  return el;
}
const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', d); s.append(p); return s; };
const ICON = { save: 'M5.5 3h9v14l-4.5-3.6L5.5 17z', hide: 'M5 5l10 10M15 5L5 15', open: 'M5 8l5 5 5-5' };
const goodUrl = u => /^https?:/i.test(u) ? u : 'about:blank';
const fmt = (t, o) => new Date(t).toLocaleDateString('en-PH', o);
const short = t => fmt(t, { month: 'short', day: 'numeric' });
const long = t => fmt(t, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

// ---------- which promos ----------
const isEvent = it => it.kinds[0] === 'event';
function rows() {
  const now = Date.now(), q = $('#search').value.trim().toLowerCase(), kind = $('#kind').value;
  const list = scanned ? scanned.items : Object.values(db.items);
  return list.filter(it => {
    if (scanned) return true;
    if (db.marks[it.id]?.hidden) return false;
    return tab === 'saved' ? db.marks[it.id]?.saved : !it.dupOf;
  }).map(it => ({ it, r: X.rank(it, db.settings, now), left: it.end ? X.daysLeft(it.end, now) : null }))
    .filter(({ it, r, left }) => {
      if (kind && !it.kinds.includes(kind)) return false;
      if (q && !`${it.title} ${it.desc} ${it.sourceName} ${it.brands.map(b => nameOf[b]).join(' ')}`.toLowerCase().includes(q)) return false;
      if (scanned || tab === 'saved' || tab === 'all' ) return true;
      if (tab === 'soon') return r.mine && left !== null && left >= 0 && left <= 14 && !(it.start > now);
      return r.mine;
    });
}
function groups(list) {
  const byScore = (a, b) => b.r.score - a.r.score;
  const byEnd = (a, b) => (a.left ?? 9e9) - (b.left ?? 9e9) || byScore(a, b);
  if (scanned) return [[`Found on ${scanned.host}`, list]];
  if (tab === 'saved') return [['', list.sort(byEnd)]];
  if (tab === 'soon') {
    const m = new Map();
    for (const x of list.sort(byEnd)) { const k = x.left === 0 ? 'Ends today' : x.left === 1 ? 'Ends tomorrow' : `Ends ${long(x.it.end).replace(/, \d{4}$/, '')}`; (m.get(k) || m.set(k, []).get(k)).push(x); }
    return [...m];
  }
  if (tab === 'all') return [['', list.sort(byScore)]];
  const seen = db.state.prevOpened, now = Date.now();
  const isNew = x => seen && x.it.firstSeen > seen;
  const soon = x => x.left !== null && x.left <= 7 && !isEvent(x.it) && !(x.it.start > now);
  const know = x => x.it.kinds[0] === 'know';
  return [
    ['New since you last looked', list.filter(isNew).sort(byScore)],
    ['Ends within a week', list.filter(x => !isNew(x) && soon(x)).sort(byScore)],
    ['Worth a look', list.filter(x => !isNew(x) && !soon(x) && !know(x) && !isEvent(x.it)).sort(byScore)],
    ['Good to know', list.filter(x => !isNew(x) && !soon(x) && know(x)).sort((a, b) => b.it.published - a.it.published)],
    ['Events', list.filter(x => !isNew(x) && !soon(x) && isEvent(x.it)).sort((a, b) => (a.it.start || 9e15) - (b.it.start || 9e15))]
  ];
}

// ---------- one row ----------
function tagFor(it) {
  if (isEvent(it)) return it.start ? { big: short(it.start), small: 'event', quiet: true } : { big: 'Event', small: '', quiet: true };
  if (it.kinds[0] === 'know') return { big: 'News', small: '', quiet: true };
  if (it.offer) return { big: it.offer.big, small: it.offer.small, quiet: it.offer.big === 'Win' || it.offer.small === 'to win' };
  if (it.code) return { big: 'Code', small: '' };
  return { big: 'Promo', small: '', quiet: true };
}
function when(it, left) {
  const now = Date.now();
  if (isEvent(it)) {
    if (!it.start) return null;
    const d = X.daysLeft(it.start, now);
    return h('span', {}, d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d > 1 ? `In ${d} days` : it.end && left > 0 ? `Until ${short(it.end)}` : '');
  }
  if (it.start && it.start > now) return h('span', {}, `Starts ${short(it.start)}`);
  if (left === null) return it.published ? h('span', {}, ago(it.published)) : null;
  if (left < 0) return h('span', {}, 'Ended');
  const words = left === 0 ? 'Ends today' : left === 1 ? 'Ends tomorrow' : left <= 14 ? `${left} days left` : `Until ${short(it.end)}`;
  return h('span', { class: left <= 3 ? 'soon' : null }, words);
}
function row({ it, r, left }) {
  const mark = db.marks[it.id] || {}, t = tagFor(it), isOpen = openId === it.id;
  return h('article', { class: 'row', 'data-id': it.id },
    h('div', { class: 'tag' + (t.quiet ? ' quiet' : '') }, h('b', { class: t.big.length > 6 ? 'long' : null }, t.big), t.small ? h('small', {}, t.small) : null),
    h('div', { class: 'what' },
      h('a', { class: 'title', href: goodUrl(it.url), target: '_blank', rel: 'noreferrer', title: it.title }, it.title),
      h('div', { class: 'meta' }, h('b', {}, it.sourceName), when(it, left), it.register ? h('span', { class: 'flag' }, 'Register first') : null, it.code ? h('span', { class: 'flag' }, `Code ${it.code}`) : null)),
    h('div', { class: 'tools' },
      h('button', { class: 'icon', 'aria-pressed': String(!!mark.saved), title: mark.saved ? 'Saved. Click to remove' : 'Save', 'aria-label': `Save ${it.title}`, onclick: () => toggleSave(it) }, svg(ICON.save)),
      h('button', { class: 'icon', 'aria-expanded': String(isOpen), title: 'Details', 'aria-label': `Details of ${it.title}`, onclick: () => { openId = isOpen ? null : it.id; draw(); } }, svg(ICON.open))),
    isOpen ? more(it, r) : null);
}
function more(it, r) {
  const fact = (k, ...v) => [h('dt', {}, k), h('dd', {}, ...v)];
  const extra = it.desc && it.desc !== it.title ? it.desc.replace(it.title, '').replace(/^[\s.:-]+/, '').replace(/\s*(?:view details|view promotion|learn more|check it out|buy tickets)(?:\s.*)?$/i, '') : '';
  const wallet = it.brands.filter(b => r.fits.includes(b)).map(b => nameOf[b]);
  const others = it.brands.filter(b => !r.fits.includes(b)).map(b => nameOf[b]);
  return h('div', { class: 'more' },
    extra ? h('p', {}, extra.length > 320 ? extra.slice(0, 320) + '…' : extra) : null,
    h('dl', {},
      it.code ? fact('Code', h('span', { class: 'code' }, it.code), h('button', { class: 'copy', onclick: e => { navigator.clipboard.writeText(it.code); e.target.textContent = 'Copied'; } }, 'Copy')) : null,
      it.start ? fact(isEvent(it) ? 'Date' : 'Starts', long(it.start)) : null,
      it.end && it.end !== it.start ? fact('Ends', long(it.end)) : null,
      it.minSpend ? fact('Min. spend', X.peso(it.minSpend)) : null,
      it.register ? fact('Before you pay', 'Register for the promo first, or it will not count') : null,
      wallet.length ? fact('You have', wallet.join(', ')) : null,
      others.length ? fact('Also mentions', others.join(', ')) : null,
      it.also?.length ? fact('Also on', ...it.also.slice(0, 4).flatMap((a, i) => [i ? ', ' : '', h('a', { href: goodUrl(a.url), target: '_blank', rel: 'noreferrer' }, a.name)])) : null,
      !it.end && !isEvent(it) && it.kinds[0] !== 'know' ? fact('End date', 'Not stated, so check the page') : null),
    h('div', { class: 'do' },
      h('button', { class: 'btn main', onclick: () => chrome.tabs.create({ url: goodUrl(it.url) }) }, it.trust === 'news' ? 'Read the news' : isEvent(it) ? 'Open event' : 'Open promo'),
      it.end || it.start ? h('button', { class: 'btn', onclick: () => chrome.tabs.create({ url: calendar(it) }) }, 'Add to Google Calendar') : null,
      scanned ? null : h('button', { class: 'btn', onclick: () => hide(it) }, 'Hide')));
}
function calendar(it) {
  const at = isEvent(it) ? it.start : it.end || it.start;
  const d = t => { const x = new Date(t); return `${x.getFullYear()}${String(x.getMonth() + 1).padStart(2, '0')}${String(x.getDate()).padStart(2, '0')}`; };
  const p = new URLSearchParams({ action: 'TEMPLATE', text: (isEvent(it) ? '' : 'Last day: ') + it.title, dates: `${d(at)}/${d(at + 864e5 + 36e5)}`, details: it.url });
  return 'https://calendar.google.com/calendar/render?' + p;
}
async function toggleSave(it) {
  const m = (await load('marks')).marks, on = !m[it.id]?.saved;
  m[it.id] = { ...m[it.id], saved: on ? Date.now() : 0, reminded: false };
  db.marks = m;
  const patch = { marks: m };
  if (on && !db.items[it.id]) { db.items[it.id] = it; patch.items = { ...(await load('items')).items, [it.id]: it }; }
  await save(patch);
  draw();
}
async function hide(it) {
  const m = (await load('marks')).marks;
  m[it.id] = { ...m[it.id], hidden: Date.now(), saved: 0 };
  db.marks = m; openId = null;
  await save({ marks: m });
  draw();
}

// ---------- page ----------
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 60 * 24 ? `${Math.round(m / 60)} hr ago` : m < 60 * 48 ? 'yesterday' : `${Math.round(m / 1440)} days ago`; };

function draw() {
  const { state, settings } = db, main = $('#list'), top = main.scrollTop;
  const running = state.running && Date.now() - state.running < 6e4 * 4;
  const p = state.progress;
  $('#progress').hidden = !running;
  $('#progress span').style.width = running && p?.total ? `${Math.max(4, 100 * p.done / p.total)}%` : '4%';
  $('#check').disabled = !!running; $('#check').textContent = running ? 'Checking' : 'Check now';
  const failed = Object.entries(state.sources).filter(([id, s]) => !s.ok && !settings.off.includes(id)).length;
  $('#when').textContent = running ? `Checking ${p?.label || ''}` : state.lastRun ? `Checked ${ago(state.lastRun)}${failed ? `, ${failed} source${failed > 1 ? 's' : ''} failed` : ''}` : 'Not checked yet';

  const saved = Object.keys(db.items).filter(id => db.marks[id]?.saved).length;
  $('.tabs').replaceChildren(...[['you', 'For you'], ['soon', 'Ending soon'], ['saved', 'Saved'], ['all', 'All']].map(([id, name]) =>
    h('button', { role: 'tab', 'aria-selected': String(!scanned && tab === id), onclick: () => { tab = id; scanned = null; openId = null; shown = 60; draw(); main.scrollTop = 0; } }, name, id === 'saved' && saved ? h('span', { class: 'n' }, String(saved)) : null)));

  const out = [];
  if (!settings.setupDone) return main.replaceChildren(h('div', { class: 'note' }, h('h2', {}, 'Tell Abang what you have'), h('p', {}, 'Pick your cards, wallets and stores. Promos you can use will come first.'), h('button', { class: 'btn main', onclick: openSettings }, 'Pick mine')));

  if (page?.brand && !scanned) {
    const n = Object.values(db.items).filter(it => !it.dupOf && !db.marks[it.id]?.hidden && it.brands.includes(page.brand)).length;
    if (n && !$('#search').value) out.push(h('div', { class: 'strip' }, h('span', {}, `You are on ${nameOf[page.brand]}. ${n} promo${n > 1 ? 's' : ''} mention${n > 1 ? '' : 's'} it.`), h('button', { class: 'btn', onclick: () => { tab = 'all'; $('#search').value = nameOf[page.brand]; draw(); } }, 'Show')));
  }
  if (scanned) out.push(h('div', { class: 'strip' }, h('span', {}, 'Save the ones you want to keep.'), h('button', { class: 'btn', onclick: () => { scanned = null; draw(); } }, 'Back to my list')));

  const list = rows(); let room = shown;
  for (const [name, xs] of groups(list)) {
    if (!xs.length || room <= 0) continue;
    if (name) out.push(h('h2', {}, name));
    out.push(...xs.slice(0, room).map(row)); room -= xs.length;
  }
  if (list.length > shown) out.push(h('button', { class: 'btn showmore', onclick: () => { shown += 60; draw(); } }, `Show more (${list.length - shown} left)`));
  if (!list.length) out.push(empty(running));
  main.replaceChildren(...out);
  main.scrollTop = top;
}
function empty(running) {
  const say = (t, p, b) => h('div', { class: 'note' }, h('h2', {}, t), h('p', { class: 'soft' }, p), b || null);
  if (scanned) return say('No promos found on this page', 'Open a page that lists promos, wait for it to load, then scan again.');
  if (running) return say('Checking your sources', 'The first check takes a few minutes. Promos appear here as they come in.');
  if ($('#search').value || $('#kind').value) return say('Nothing matches', 'Try another word, or set the kind back to all.');
  if (tab === 'saved') return say('Nothing saved yet', 'Save a promo and Abang reminds you the day before it ends.');
  if (!db.state.lastRun) return say('Not checked yet', 'Run the first check to fill this list.', h('button', { class: 'btn main', onclick: startCheck }, 'Check now'));
  if (tab === 'soon') return say('Nothing ends in the next two weeks', 'Promos you can use appear here as their last day gets close.');
  return say('Nothing fits right now', 'See everything under All, or add more cards and stores in Settings.', h('button', { class: 'btn', onclick: openSettings }, 'Open Settings'));
}

const openSettings = () => chrome.tabs.create({ url: chrome.runtime.getURL('settings.html' + (db.settings.setupDone ? '' : '?welcome')) });
async function startCheck() {
  db.state.running = Date.now(); db.state.progress = null; draw();
  await chrome.runtime.sendMessage({ type: 'check' });
}

async function scan() {
  try {
    await chrome.scripting.executeScript({ target: { tabId: page.id }, files: ['lib/parse-dom.js'] });
    const [r] = await chrome.scripting.executeScript({ target: { tabId: page.id }, func: () => ({ list: AbangParse.page(document, location.href), self: AbangParse.main(document) }) });
    const { list, self } = r.result, now = Date.now(), src = { id: 'scan', name: page.host, trust: 'page' };
    const items = list.map(x => X.analyse(x, src, now)).filter(it => X.isDeal(`${it.title} ${it.desc}`) || it.offer);
    if (self.title && X.isDeal(self.title)) items.unshift(X.addDetails(X.analyse({ title: self.title, url: page.url.split('#')[0], desc: self.desc }, src, now), self.text, now));
    const seen = new Set();
    scanned = { host: page.host, items: items.filter(it => !seen.has(it.id) && seen.add(it.id)).map(it => ({ ...it, firstSeen: now, alerted: true })) };
  } catch { scanned = { host: page.host, items: [] }; }
  openId = null; draw(); $('#list').scrollTop = 0;
}
async function follow() {
  const btn = $('#follow'), url = page.url.split('#')[0], known = allSources(db.settings).find(s => s.url.replace(/\/$/, '') === url.replace(/\/$/, ''));
  if (known) { btn.textContent = 'Already followed'; btn.disabled = true; return; }
  const src = { id: 'my-' + X.hash(url), name: (page.title || page.host).split(/ [|–-] /)[0].slice(0, 40), url, how: 'auto' };
  await chrome.storage.local.set({ pending: src });
  const origins = [new URL(url).origin + '/*'];
  const had = await chrome.permissions.contains({ origins });
  const ok = had || await chrome.permissions.request({ origins });
  if (!ok) return chrome.storage.local.remove('pending');
  if (had) {
    db.settings.mySources.push(src);
    await save({ settings: db.settings }); await chrome.storage.local.remove('pending');
    chrome.runtime.sendMessage({ type: 'read', id: src.id });
  }
  btn.textContent = 'Following'; btn.disabled = true;
}

async function start() {
  db = await load();
  if (!full) {
    const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (t?.url && /^https?:/.test(t.url)) {
      const host = new URL(t.url).hostname.replace(/^www\./, '');
      page = { id: t.id, url: t.url, title: t.title, host, brand: BRANDS.find(b => b.hosts?.some(x => host === x || host.endsWith('.' + x)))?.id };
      if (allSources(db.settings).some(s => s.url.replace(/\/$/, '') === t.url.split('#')[0].replace(/\/$/, ''))) { $('#follow').textContent = 'Following'; $('#follow').disabled = true; }
    }
  }
  $('#scan').hidden = $('#follow').hidden = !page;
  $('#kind').append(h('option', { value: '' }, 'All kinds'), ...KINDS.map(k => h('option', { value: k.id }, k.name)));
  $('#days').replaceChildren(...X.saleDays().map(d => h('span', {}, `${d.name} ${d.days === 0 ? 'today' : d.days === 1 ? 'tomorrow' : `in ${d.days} days`}`)));
  if (db.state.firstDone) {
    // Remember the last visit so "new" means new to this person. A quick reopen does not reset it.
    const now = Date.now(), again = now - db.state.lastOpened < 10 * 6e4;
    const patch = { lastOpened: now, prevOpened: again ? db.state.prevOpened : db.state.lastOpened };
    Object.assign(db.state, patch);
    const { state } = await chrome.storage.local.get('state');
    await save({ state: { ...state, ...patch } });
    chrome.runtime.sendMessage({ type: 'badge' });
  }
  $('#search').addEventListener('input', () => { shown = 60; if (tab === 'you' && $('#search').value) tab = 'all'; draw(); });
  $('#kind').addEventListener('change', () => { shown = 60; draw(); });
  $('#check').addEventListener('click', startCheck);
  $('#settings').addEventListener('click', openSettings);
  $('#scan').addEventListener('click', scan);
  $('#follow').addEventListener('click', follow);
  chrome.storage.onChanged.addListener(async ch => {
    if (ch.items) db.items = ch.items.newValue || {};
    if (ch.state) db.state = { ...db.state, ...ch.state.newValue };
    if (ch.settings) db.settings = { ...db.settings, ...ch.settings.newValue };
    if (ch.items || ch.state || ch.settings) draw();
  });
  draw();
}
start();

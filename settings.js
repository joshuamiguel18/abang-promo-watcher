import { load, save, allSources } from './lib/store.js';
import { BRANDS, KINDS, TOPICS } from './lib/sources.js';
import { hash } from './lib/extract.js';

const $ = s => document.querySelector(s);
const welcome = location.search.includes('welcome');
let db;

let timer;
async function keep(patch) {
  // Read first, so a page followed from the popup is never overwritten.
  const now = (await load()).settings;
  db.settings = { ...now, ...patch };
  await save({ settings: db.settings });
  chrome.runtime.sendMessage({ type: 'badge' }).catch(() => {});
  $('#saved').textContent = 'Saved'; $('#saved').classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => $('#saved').classList.remove('on'), 1200);
}
function chip(name, on, flip) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip'; b.textContent = name; b.setAttribute('aria-pressed', String(on));
  b.addEventListener('click', async () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(v)); await flip(v); });
  return b;
}
const toggled = (list, id, on) => on ? [...new Set([...list, id])] : list.filter(x => x !== id);
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 60 ? `${Math.max(m, 1)} min ago` : m < 2880 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} days ago`; };

function drawSources() {
  const { settings, state } = db;
  const list = [{ id: 'news', name: 'News searches', url: 'https://www.bing.com/news', trust: 'news' }, ...allSources(settings)];
  $('#sources').replaceChildren(...list.map(s => {
    const li = document.createElement('li'), box = document.createElement('input'), label = document.createElement('label'), a = document.createElement('a'), st = document.createElement('span');
    box.type = 'checkbox'; box.id = 'src-' + s.id; box.checked = !settings.off.includes(s.id);
    box.addEventListener('change', () => keep({ off: toggled(db.settings.off, s.id, !box.checked) }).then(drawSources));
    label.htmlFor = box.id; label.textContent = s.name;
    a.href = s.url; a.target = '_blank'; a.rel = 'noreferrer'; a.textContent = new URL(s.url).hostname.replace(/^www\./, '');
    const mid = document.createElement('span'); mid.append(label, a);
    const x = state.sources[s.id];
    st.className = 'st' + (x && !x.ok && box.checked ? ' bad' : '');
    st.textContent = !box.checked ? 'Off' : !x ? (s.how === 'tab' && !settings.openTabs ? 'Needs a background tab' : 'Not checked yet') : x.ok ? `${x.count} found, ${ago(x.at)}` : `${x.error}, ${ago(x.at)}`;
    if (s.mine) {
      const rm = document.createElement('button'); rm.type = 'button'; rm.textContent = 'Remove';
      rm.addEventListener('click', () => keep({ mySources: db.settings.mySources.filter(m => m.id !== s.id) }).then(drawSources));
      st.append(rm);
    }
    li.append(box, mid, st);
    return li;
  }));
}
const showTopics = () => { $('#topics').value = db.settings.topics.map(t => t.q).join('\n'); };

async function start() {
  db = await load();
  const s = db.settings;
  $('#hello').textContent = welcome || !s.setupDone
    ? 'It means "watching for something". Pick what you have, and Abang will watch for promos you can use.'
    : 'Changes save as you make them.';
  $('#go').hidden = s.setupDone;

  for (const box of document.querySelectorAll('[data-group]'))
    box.append(...BRANDS.filter(b => b.group === box.dataset.group).map(b => chip(b.name, s.wallet.includes(b.id), on => keep({ wallet: toggled(db.settings.wallet, b.id, on) }))));
  $('#kinds').append(...KINDS.map(k => chip(k.name, s.kinds.includes(k.id), on => keep({ kinds: toggled(db.settings.kinds, k.id, on) }))));

  $('#begin').addEventListener('click', async () => {
    await keep({ setupDone: true });
    chrome.runtime.sendMessage({ type: 'check' });
    location.href = 'popup.html?full';
  });

  const hour = n => `${n % 12 || 12} ${n < 12 ? 'AM' : 'PM'}`;
  for (const id of ['quietFrom', 'quietTo']) for (let i = 0; i < 24; i++) $('#' + id).add(new Option(hour(i), i));
  for (const id of ['every', 'bigPeso', 'bigPercent', 'quietFrom', 'quietTo']) { $('#' + id).value = s[id]; $('#' + id).addEventListener('change', e => { const n = Number(e.target.value); if (Number.isFinite(n) && e.target.value !== '') keep({ [id]: n }); }); }
  const big = () => { $('#bigline').hidden = $('#alerts').value !== 'big'; };
  $('#alerts').value = s.alerts; $('#alerts').addEventListener('change', e => { big(); keep({ alerts: e.target.value }); }); big();
  for (const id of ['remindSaved', 'quiet', 'openTabs', 'skipGambling']) { $('#' + id).checked = s[id]; $('#' + id).addEventListener('change', e => keep({ [id]: e.target.checked }).then(drawSources)); }
  $('#skipWords').value = s.skipWords; $('#skipWords').addEventListener('change', e => keep({ skipWords: e.target.value }));

  showTopics();
  $('#topics').addEventListener('change', e => {
    const had = new Map([...TOPICS, ...db.settings.topics].map(t => [t.q, t]));
    keep({ topics: [...new Set(e.target.value.split('\n').map(x => x.trim()).filter(Boolean))].slice(0, 40).map(q => had.get(q) || { q, mine: true }) });
  });
  $('#resetTopics').addEventListener('click', () => keep({ topics: TOPICS }).then(showTopics));

  $('#add').addEventListener('submit', async e => {
    e.preventDefault();
    const say = t => { $('#addmsg').textContent = t; };
    let u; try { u = new URL($('#url').value.trim()); } catch { return say('That does not look like a web address.'); }
    if (!/^https?:$/.test(u.protocol)) return say('Use an address that starts with https.');
    u.hash = '';
    if (allSources(db.settings).some(x => x.url.replace(/\/$/, '') === u.href.replace(/\/$/, ''))) return say('Abang already checks that page.');
    const src = { id: 'my-' + hash(u.href), name: u.hostname.replace(/^www\./, ''), url: u.href, how: 'auto' }, origins = [u.origin + '/*'];
    const had = await chrome.permissions.contains({ origins });
    if (!had) await chrome.storage.local.set({ pending: src });
    if (!had && !(await chrome.permissions.request({ origins }))) { await chrome.storage.local.remove('pending'); return say('Chrome needs your permission to read that site, so it was not added.'); }
    if (had) { await keep({ mySources: [...db.settings.mySources, src] }); chrome.runtime.sendMessage({ type: 'read', id: src.id }); }
    $('#url').value = ''; say(`Added ${src.name}. Reading it now.`);
    drawSources();
  });

  drawSources();
  chrome.storage.onChanged.addListener(ch => {
    if (ch.state) db.state = { ...db.state, ...ch.state.newValue };
    if (ch.settings) db.settings = { ...db.settings, ...ch.settings.newValue };
    if (ch.state || ch.settings) drawSources();
  });
}
start();

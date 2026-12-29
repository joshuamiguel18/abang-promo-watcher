// Turns a title and a bit of text into facts: amount, end date, code, minimum spend.
// No browser APIs here, so it can be tested on its own.
import { BRANDS } from './sources.js';

const DAY = 864e5;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const WD = '(?:\\s*\\((?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\\))?';
const YEAR = '(?:,?\\s*(20\\d\\d))?';
const DATE = `(?:(${MON})\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?${WD}${YEAR}|(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MON})${YEAR}|(\\d{1,2})/(\\d{1,2})/(20\\d\\d))`;

export const clean = s => String(s || '').replace(/[\u200b-\u200d\ufeff\u2060]/g, '').replace(/\s+/g, ' ').trim();

export const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const daysLeft = (end, now = Date.now()) => Math.round((startOfDay(end) - startOfDay(now)) / DAY);

function toTime(m, i, ref, anchorYear) {
  let mon, day, year;
  if (m[i]) { mon = m[i]; day = m[i + 1]; year = m[i + 2]; }
  else if (m[i + 3]) { day = m[i + 3]; mon = m[i + 4]; year = m[i + 5]; }
  else if (m[i + 6]) { const t = new Date(+m[i + 8], +m[i + 6] - 1, +m[i + 7]); return ok(t) && +m[i + 6] <= 12 ? t.getTime() : null; }
  else return null;
  return build(MONTHS.indexOf(mon.slice(0, 3).toLowerCase()), +day, year || anchorYear, ref);
}
const ok = d => !isNaN(d);
function build(mon, day, year, ref) {
  if (mon < 0 || day < 1 || day > 31) return null;
  if (year) return new Date(+year, mon, day).getTime();
  // No year given: pick the one closest to when the text was written.
  const y = new Date(ref).getFullYear();
  let t = new Date(y, mon, day).getTime();
  if (t < ref - 120 * DAY) t = new Date(y + 1, mon, day).getTime();
  else if (t > ref + 300 * DAY) t = new Date(y - 1, mon, day).getTime();
  return t;
}

const RE_LEFT = /\bends? in (\d{1,3}) days?\b|\b(\d{1,3}) days? (?:left|to go)\b/i;
const RE_UNTIL = new RegExp(`\\b(?:until|till|til|ends?(?: on)?|expires?(?: on)?|through|thru|valid (?:until|through|thru|to)|deadline(?: is)?)\\s+(?:only\\s+)?(?:(?:mon|tues?|wed(?:nes)?|thur?s?|fri|sat(?:ur)?|sun)(?:day)?,?\\s+)?${DATE}`, 'ig');
const RE_RANGE = new RegExp(`${DATE},?\\s*(?:to|until|till|-|–|—|through)\\s*${DATE}`, 'ig');
const RE_SHORT_RANGE = new RegExp(`\\b(${MON})\\s+(\\d{1,2})\\s*(?:to|until|-|–|—)\\s*(\\d{1,2})(?!\\d)${YEAR}`, 'ig');
const RE_MIDNIGHT = new RegExp(`\\b${DATE},? (?:at )?11:59(?::\\d\\d)? ?pm`, 'ig');
const RE_ONE = new RegExp(`\\b${DATE}`, 'i');
const NOT_PROMO_DATE = /(?:travel(?:ling)?(?: period| dates?)?|flights?|fly|stay period|redeem\w*|redemption|announce\w*|draw\w*)[^.]{0,45}$/i;

// Returns {start, end} as local-midnight timestamps, or nulls.
export function findDates(text, ref = Date.now()) {
  text = clean(text);
  const left = RE_LEFT.exec(text);
  if (left) return { start: null, end: startOfDay(ref) + (+(left[1] || left[2])) * DAY };
  if (/\b(?:ends|until|last day is) (?:today|tonight)\b|\btoday only\b/i.test(text)) return { start: null, end: startOfDay(ref) };
  if (/\bends tomorrow\b/i.test(text)) return { start: null, end: startOfDay(ref) + DAY };

  const hits = [];
  for (const m of text.matchAll(RE_RANGE)) {
    const end = toTime(m, 10, ref);
    if (!end) continue;
    const endYear = new Date(end).getFullYear();
    let start = toTime(m, 1, end, m[3] || m[6] || undefined);
    if (start && start > end) start = new Date(endYear - 1, new Date(start).getMonth(), new Date(start).getDate()).getTime();
    hits.push({ at: m.index, start, end });
  }
  for (const m of text.matchAll(RE_SHORT_RANGE)) {
    const mon = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    if (+m[3] <= +m[2]) continue;
    hits.push({ at: m.index, start: build(mon, +m[2], m[4], ref), end: build(mon, +m[3], m[4], ref) });
  }
  for (const re of [RE_UNTIL, RE_MIDNIGHT]) for (const m of text.matchAll(re)) {
    const end = toTime(m, 1, ref);
    if (end) hits.push({ at: m.index, start: null, end });
  }
  const good = hits.filter(h => h.end && !NOT_PROMO_DATE.test(text.slice(Math.max(0, h.at - 60), h.at)));
  good.sort((a, b) => a.at - b.at);
  return good[0] ? { start: good[0].start, end: good[0].end } : { start: null, end: null };
}

export function firstDate(text, ref = Date.now()) {
  const m = RE_ONE.exec(clean(text));
  return m ? toTime(m, 1, ref) : null;
}

// Terms pages: look right after "Promo period" first, then anywhere near the top.
export function findDetailDates(text, ref = Date.now()) {
  text = clean(text);
  const re = /promo(?:tion)?(?:al)? (?:period|duration|dates?|runs?|validity)|campaign period|valid(?:ity)? (?:period|from|until)|offer (?:period|valid)/ig;
  for (const m of text.matchAll(re)) {
    const d = findDates(text.slice(m.index, m.index + 200), ref);
    if (d.end) return d;
  }
  return findDates(text.slice(0, 2500), ref);
}

// ---------- money ----------
const PESO = '(?:₱|\\bphp\\s?|\\bp(?=\\d))\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s?(k\\b|m\\b|million\\b)?';
const RE_PESO = new RegExp(PESO, 'ig');
const RE_PCT = /(\d{1,3})\s?(?:%|percent)/ig;
const SPEND_BEFORE = /(?:spend(?:ing)?|spent|minimum|min\.?|every|worth|purchase|single receipt|at least|transactions?)(?:\s+(?:of|spend|purchase|amount|single|receipt|a|is|at least|total|cumulative|requirement))*\s*:?\s*$/i;

function pesoValue(m) {
  let v = parseFloat(m[1].replace(/,/g, ''));
  const s = (m[2] || '').toLowerCase();
  if (s === 'k') v *= 1e3; else if (s) v *= 1e6;
  return v;
}
export function peso(v) {
  if (v >= 1e6) return '₱' + (+(v / 1e6).toFixed(1)) + 'M';
  return '₱' + (v % 1 ? v.toFixed(2) : Math.round(v).toLocaleString('en-US'));
}

// The headline number for the price tag: {big, small, peso, percent}
export function findOffer(text) {
  text = clean(text);
  if (!text) return null;
  const hits = [];
  for (const m of text.matchAll(RE_PESO)) {
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 42);
    if (SPEND_BEFORE.test(before) || /^\s*(?:min(?:imum|\.)?|and up spend|spend)\b/i.test(after)) continue;
    const v = pesoValue(m);
    if (!v) continue;
    let small = null, w = 2;
    if (/^\s*(?:in\s+|worth of\s+)?(?:\w+\s+){0,2}(?:cash\s?back|rebate|back\b)/i.test(after) || /cash\s?back(?: of)?(?: up to)?\s*$/i.test(before)) { small = 'cashback'; w = 6; }
    else if (/^\s*(?:off\b|discount|less\b)/i.test(after) || /discounts?(?: of)?(?: up to)?\s*$|save(?: up to)?\s*$/i.test(before)) { small = 'off'; w = 5; }
    else if (/\bwin\b[^.]{0,30}$/i.test(before)) { small = 'to win'; w = 4; }
    else if (/^\s*(?:worth of\s+)?(?:free|freebies|credits?|vouchers?|e-?gc|gift|bonus)/i.test(after)) { small = 'free'; w = 4; }
    else if (!/up to\s*$/i.test(before) && /(?:as low as|for as low as|starts? at|from|for only|only|for just|at|for|to)\s*$/i.test(before)) { small = /low as|from|starts?/i.test(before.slice(-14)) ? 'and up' : 'only'; w = 3; }
    hits.push({ big: peso(v), small: small || 'deal', peso: v, percent: 0, w, at: m.index, kind: small });
  }
  for (const m of text.matchAll(RE_PCT)) {
    const n = +m[1];
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 34);
    if (n > 100) continue;
    if (n === 0) { if (/^\s*(?:interest|instal)/i.test(after)) hits.push({ big: '0%', small: 'interest', peso: 0, percent: 0, w: 3, at: m.index, kind: 'interest' }); continue; }
    let small = null, w = 1;
    if (/^\s*(?:off\b|discount|less\b|savings?)/i.test(after)) { small = 'off'; w = 5; }
    else if (/^\s*(?:\w+\s+){0,1}(?:cash\s?back|rebate|back\b)/i.test(after)) { small = 'cashback'; w = 6; }
    else if (/^\s*(?:bonus|extra|more)/i.test(after)) { small = 'extra'; w = 3; }
    if (small) hits.push({ big: n + '%', small, peso: 0, percent: n, w, at: m.index, kind: small });
  }
  if (!hits.length) {
    if (/\bbuy (?:1|one)[, ]*(?:get|take) (?:1|one)\b|\bb1[tg]1\b/i.test(text)) return { big: '1+1', small: 'buy 1 take 1', peso: 0, percent: 50, kind: 'off' };
    if (/\bpiso (?:sale|fare|flights?|deal)/i.test(text)) return { big: '₱1', small: 'piso sale', peso: 0, percent: 60, kind: 'off' };
    if (/\b(?:raffle|win an?|chance to win)\b/i.test(text)) return { big: 'Win', small: 'raffle', peso: 0, percent: 0, kind: 'to win' };
    if (/\bfree\b|\bcomplimentary\b|\blibreng?\b|\bfreebies?\b/i.test(text)) return { big: 'Free', small: 'freebie', peso: 0, percent: 0, kind: 'free' };
    return null;
  }
  hits.sort((a, b) => b.w - a.w || b.peso - a.peso || b.percent - a.percent || a.at - b.at);
  const { w, at, ...best } = hits[0];
  return best;
}

export function findMinSpend(text) {
  text = clean(text);
  const a = new RegExp(`(?:min(?:imum|\\.)?)\\s+(?:single[- ]receipt\\s+|accumulated\\s+|cumulative\\s+)?(?:spend|purchase|transaction|amount|order|deposit)?(?:\\s+(?:requirement|amount))?\\s*(?:of|is|:|worth)?\\s*(?:at least\\s+)?${PESO}`, 'i').exec(text);
  if (a) return pesoValue(a);
  const b = new RegExp(`${PESO}\\s+(?:min(?:imum|\\.)?)\\s+(?:spend|purchase|transaction)`, 'i').exec(text);
  if (b) return pesoValue(b);
  const d = new RegExp(`\\bspend (?:at least |a minimum of |a min\\.? of )?${PESO}`, 'i').exec(text);
  if (d) return pesoValue(d);
  const c = new RegExp(`(?:transactions?|purchases?|receipts?|orders?|spend)(?: worth)?(?: of)? (?:at least )?${PESO}(?: or (?:more|higher|above)| and (?:up|above)| each)`, 'i').exec(text);
  return c ? pesoValue(c) : null;
}

export function findCode(text) {
  text = clean(text);
  const re = /\b(?:promo|voucher|discount|coupon|gift|checkout)?\s*codes?\s*(?:is|are|:|-|–)?\s*["“‘'(]?\s*([A-Z0-9][A-Z0-9_-]{3,19})\b/g;
  const re2 = /\b(?:use|enter|apply|input)\s+(?:the\s+)?(?:promo |voucher |discount )?(?:codes?\s+)?["“‘']?([A-Z][A-Z0-9]{3,19})["”’']?\s+(?:at|upon|on|during|to|when)\b/g;
  // "Code", "CODE" and "code" are all fine, but the code itself must be capitals or digits.
  for (const r of [new RegExp(re.source.replace('codes?', '[Cc][Oo][Dd][Ee][Ss]?').replace('promo|voucher|discount|coupon|gift|checkout', '[Pp]romo|PROMO|[Vv]oucher|VOUCHER|[Dd]iscount|[Cc]oupon|[Gg]ift|[Cc]heckout'), 'g'), re2]) {
    for (const m of text.matchAll(r)) {
      if (!/[A-Z]/.test(m[1])) continue;
      if (/^(?:CODES?|PROMOS?|VOUCHERS?|HERE|UPON|FROM|WITH|THAT|THIS|YOUR|WILL|ONLY|MUST|VISA|JCB|GCASH|BPI|BDO|RCBC|SMS|OFF|SALE|FREE|DISCOUNT|MECHANICS|MERCHANT|TERMS|AND|FOR|THE|DTI|FTEB|OTP|NAME|VALID|OFFER|PHILIPPINES|LAZADA|SHOPEE|CATEGORY|USE)$/.test(m[1])) continue;
      return m[1];
    }
  }
  return null;
}

export const needsRegistration = text =>
  /\bregister (?:your|to|before|for|first|here|via|online)\b|\bregistration (?:is )?(?:required|link|form|page)\b|\bmust (?:first )?(?:be )?(?:register|enrol)|\benrol?l (?:your|to|in|first|now|here)\b|\bsuccessfully registered\b/i.test(clean(text));

// ---------- what is it about ----------
export function findBrands(text) {
  return BRANDS.filter(b => b.re.test(text)).map(b => b.id);
}

const KIND_RE = {
  cashback: /cash\s?back|\brebates?\b|money[- ]back|\d (?:pesos? )?back\b/i,
  code: /\b(?:promo|voucher|discount|coupon) ?codes?\b|\bvouchers?\b|\bcoupons?\b/i,
  sale: /\bsale\b|% ?off\b|\b\d[\d,]*k? off\b|\bdiscount(?:s|ed)?\b|\bmarkdown|\bclearance\b|\bdeals?\b|\bas low as\b|% savings?\b|\bprice (?:drop|cut)/i,
  freebie: /\bfree\b|\bfreebies?\b|\braffles?\b|\bwin\b|\bgiveaways?\b|\bbuy (?:1|one)\b|\bcomplimentary\b|\bb1[tg]1\b/i,
  travel: /\bflights?\b|\bseat sale\b|\bairfares?\b|\bfares?\b|\bairlines?\b|\bhotels?\b|\bresorts?\b|\btravel\b|\btours?\b(?! dates)|\bcebu pacific\b|\bairasia\b|\bklook\b|\bagoda\b|\btrip\.com\b|\bbooking\.com\b|\bstaycation|\baccommodations?\b/i,
  food: /\bpizza\b|\brestaurants?\b|\bdin(?:e|ing)\b|\bbuffet|\bfood|\bcoffee\b|\bbrunch\b|\bbreakfast\b|\bburgers?\b|\bchicken\b|\bmeals?\b|\bcaf[eé]s?\b|\bmilk ?tea\b|\bice cream\b|\bensaimada\b|\bgrocer/i,
  event: /\bconcerts?\b|\bfestival\b|\bcountdown\b|\bexpo\b|\btravel fair\b|\bfan ?(?:sign|meet)|\bconvention\b|\bexhibit|\bbazaars?\b|\bevents?\b|\bnye\b|\bfireworks\b|\bmusical\b|\bworld tour\b/i,
  know: /\bfuel prices?\b|\brollback\b|\bgasoline\b|\bdiesel\b|\blibreng sakay\b|\bfree (?:train |lrt |mrt )?rides?\b|\btoll\b|\bpag-ibig\b|\bphilhealth\b|\bholiday pay\b|\bminimum wage\b/i
};
export function findKinds(text, forced) {
  const k = Object.keys(KIND_RE).filter(x => x !== 'know' && KIND_RE[x].test(text));
  return forced ? [forced, ...k.filter(x => x !== forced)] : k;
}

const DEAL = /\bpromos?\b|cash\s?back|\brebates?\b|\bdiscount(?:s|ed)?\b|\bvouchers?\b|\bcoupons?\b|% ?off\b|\d ?k? off\b|\boff on\b|\bseat sale\b|\bfreebies?\b|\bgiveaways?\b|\braffles?\b|\bbuy (?:1|one)\b|\bas low as\b|\bdeals?\b|\bpiso\b|\bfree\b|\bsale\b|\bperks\b|\brewards?\b|\bprice (?:drop|cut)|\bsavings?\b/i;
const NOISE = /\bsales? (?:growth|fell|rose|drops?|dropp|surg|figures?|target|volume|slump|record|jump|declin|climb)|\b(?:car|vehicle|home|condo|property|retail|q[1-4]|quarter\w*) sales\b|\bnet income\b|\bearnings\b|\bsurvey\b|\bscams?\b|\bphishing\b|\barrest|\brobber|\bsmuggl|\bkilled\b|\blawsuit|\bfor sale\b|\bplea deal\b|\btrade deal\b|\bpeace deal\b|\bsigns? deal\b|\bunhcr\b|\bsenator|\bbuying guide\b|\breview\b|\bshortlist|\bfree trade\b|\bmarketing effectiveness\b/i;
export const GAMBLING = /\bcasinos?\b|\bbetting\b|\bsports ?book|\bbookmaker|\bbet\b|\bslot (?:games?|machines?)\b|\b1 ?win\b|\b1xbet\b|\bpoker\b|\bbingo\b|\bigaming\b|\bonline gaming\b|\bwager/i;
const HERE = /\bPH\b|\bPHL\b|\bPhilippines?\b|\bFilipinos?\b|\bPinoys?\b|\bManila\b|\bCebu\b|\bDavao\b|\bBoracay\b|\bTagaytay\b|\bLuzon\b|\bMakati\b|\bBGC\b|\bPHP\b|₱|\bPhp ?\d|\bP\d|\bLRT\b|\bMRT\b|\bDOTr\b|\bPag-IBIG\b|\bPasko\b|\blibreng\b|\bMMFF\b/;
const HERE_HOST = /\.ph(?:$|\/)|rappler|philstar|inquirer|gmanetwork|abs-cbn|yugatech|unbox|gizguide|jamonline|ungeek|manila|pilipinas|pinoy|bworld|businessmirror|tribune|benteuno|autoindustriya|dailypedia|gadgetmatch|wheninmanila|visor|topgear/i;

export const isDeal = text => DEAL.test(text) && !NOISE.test(text);

// Should this news result be kept at all?
export function keepNews(item, topic, now = Date.now()) {
  const text = `${item.title} ${item.desc || ''}`;
  const age = item.published ? (now - item.published) / DAY : 0;
  if (topic.kind === 'know') return age <= 7 && KIND_RE.know.test(text) && !/\bIndia\b|\bPakistan\b/.test(text);
  if (age > 21) return false;
  if (!topic.mine) {
    const local = HERE.test(text) || HERE_HOST.test(item.sourceName || '') || HERE_HOST.test(item.url || '') || findBrands(item.title).length > 0;
    if (!local) return false;
  }
  if (topic.kind === 'event') return KIND_RE.event.test(text) && !/\bdie[sd]?\b|\bkilled\b|\bstampede\b|\breveals?\b/i.test(item.title);
  // Headline must look like a deal; a passing mention in the summary is not enough.
  return isDeal(item.title) || (!!topic.mine && isDeal(text));
}

// ---------- put it together ----------
export function hash(s) {
  let a = 0x811c9dc5, b = 5381;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

export function analyse(raw, src, now = Date.now()) {
  const title = clean(raw.title).slice(0, 220);
  const desc = clean(raw.desc).slice(0, 420);
  const both = desc.toLowerCase().startsWith(title.toLowerCase()) ? desc : `${title}. ${desc}`;
  const ref = raw.published || now;
  const kinds = findKinds(both, src.kind);
  let { start, end } = findDates(both, ref);
  if (kinds.includes('event') && !start) {
    start = firstDate(both, ref);
    if (src.kind === 'event' && start && !end) end = start;
  }
  const brands = findBrands(`${title} ${desc}`);
  if (src.brand && !brands.includes(src.brand)) brands.unshift(src.brand);
  const code = findCode(both);
  if (code && !kinds.includes('code')) kinds.push('code');
  return {
    id: hash(raw.key || raw.url),
    title, desc, url: raw.url,
    source: src.id, sourceName: raw.sourceName || src.name, trust: src.trust || 'page',
    kinds: kinds.length ? kinds : ['sale'],
    offer: findOffer(title) || findOffer(desc),
    start, end, code,
    minSpend: findMinSpend(both),
    register: needsRegistration(both),
    brands, published: raw.published || null
  };
}

// Adds what the promo's own page says to what the listing said.
export function addDetails(item, text, now = Date.now()) {
  const t = clean(text);
  if (!item.end) { const d = findDetailDates(t, now); item.end = d.end; item.start = item.start || d.start; }
  if (!item.minSpend) item.minSpend = findMinSpend(t);
  if (!item.code) { item.code = findCode(t); if (item.code && !item.kinds.includes('code')) item.kinds.push('code'); }
  if (!item.register) item.register = needsRegistration(t);
  if (!item.offer) item.offer = findOffer(t.slice(0, 700));
  item.detailAt = now;
  return item;
}

const groupOf = Object.fromEntries(BRANDS.map(b => [b.id, b.group]));

// How well a promo fits the person. mine: they can use it. score: only for ordering.
export function rank(item, settings, now = Date.now()) {
  const have = new Set(settings.wallet);
  const inGroup = (ids, g) => ids.filter(id => groupOf[id] === g);
  const need = { bank: inGroup(item.brands, 'bank'), network: inGroup(item.brands, 'network'), store: inGroup(item.brands, 'store') };
  const own = { bank: inGroup(settings.wallet, 'bank'), network: inGroup(settings.wallet, 'network') };
  const fits = item.brands.filter(id => have.has(id));

  let blocked = false, matched = false;
  for (const g of ['bank', 'network']) {
    if (!need[g].length || !own[g].length) continue;
    if (need[g].some(id => have.has(id))) matched = true; else blocked = true;
  }
  if ([...need.store, ...inGroup(item.brands, 'pay')].some(id => have.has(id))) matched = true;

  let s = 0;
  const o = item.offer;
  if (o) {
    s += 12;
    if (o.peso) s += Math.min(26, 6 * Math.log10(o.peso + 1)) * (o.small === 'to win' ? 0.4 : o.small === 'and up' || o.small === 'only' ? 0.5 : 1);
    if (o.percent) s += Math.min(22, o.percent / 2.3);
  }
  if (item.kinds.includes('cashback')) s += 10;
  if (item.code) s += 8;
  if (item.kinds.includes('freebie') && o?.small !== 'to win' && o?.big !== 'Win') s += 4;
  s += { official: 10, listing: 4, news: 2, page: 3 }[item.trust] || 0;
  if (item.minSpend && item.minSpend > 10000) s -= 6;
  if (item.end) { const d = daysLeft(item.end, now); if (d >= 0 && d <= 7) s += 8; }
  if (item.published) s -= Math.min(10, (now - item.published) / DAY / 2);
  if (matched) s += 22 + 4 * (fits.length - 1);

  const general = !need.bank.length && !need.network.length;
  const wanted = item.kinds.some(k => settings.kinds.includes(k));
  const fresh = !item.published || now - item.published < 5 * DAY;
  const mine = wanted && !blocked && (
    matched ||
    (!settings.wallet.length && s >= 24) ||
    (general && (o ? s >= 26 : false)) ||
    (general && item.kinds.includes('know') && fresh)
  );
  return { score: Math.round(s), mine, fits, wanted };
}

export const isBig = (item, settings) => {
  const o = item.offer;
  if (!o || o.small === 'to win' || o.small === 'only' || o.small === 'and up') return !!item.code;
  return o.peso >= settings.bigPeso || o.percent >= settings.bigPercent || !!item.code;
};

export function skipped(item, settings) {
  const text = `${item.title} ${item.desc}`;
  if (settings.skipGambling && GAMBLING.test(text)) return true;
  const words = settings.skipWords.split(/[,\n]/).map(w => w.trim().toLowerCase()).filter(Boolean);
  const low = text.toLowerCase();
  return words.some(w => low.includes(w));
}

const STOP = new Set('the a an and or of for to in on at with your you up get as is are by from this that its it our now new more all ph philippines promo promos off sale deals deal holiday christmas until dec december php'.split(' '));
const tokens = s => new Set(clean(s).toLowerCase().replace(/[^a-z0-9.%]+/g, ' ').split(' ').map(w => w.replace(/^\.+|\.+$/g, '')).filter(w => w.length > 1 && !STOP.has(w)));

// Several sites often report the same promo. Keep one and list the rest under it.
export function groupRepeats(items) {
  const heads = [];
  const order = { official: 0, listing: 1, page: 2, news: 3 };
  const list = [...items].sort((a, b) => (order[a.trust] - order[b.trust]) || (b.published || 0) - (a.published || 0));
  for (const it of list) {
    it.dupOf = null; it.also = [];
    const t = tokens(it.title);
    const head = it.trust !== 'news' ? null : heads.find(h => {
      if (h.item.trust === 'news' && Math.abs((h.item.published || 0) - (it.published || 0)) > 10 * DAY) return false;
      if (h.item.offer?.peso && it.offer?.peso && h.item.offer.peso !== it.offer.peso) return false;
      let shared = 0; for (const w of t) if (h.t.has(w)) shared++;
      return shared >= 3 && shared / Math.min(t.size, h.t.size) >= 0.6;
    });
    if (head) { it.dupOf = head.item.id; head.item.also.push({ name: it.sourceName, url: it.url }); }
    else heads.push({ item: it, t });
  }
  return items;
}

// ---------- calendar ----------
// Usual Philippine sale days: paydays, double-digit dates, Black Friday.
export function saleDays(now = Date.now(), count = 2) {
  const out = [], today = startOfDay(now), d0 = new Date(today);
  for (let i = 0; i < 3; i++) {
    const y = d0.getFullYear(), m = d0.getMonth() + i;
    const first = new Date(y, m, 1), mm = first.getMonth(), yy = first.getFullYear();
    const last = new Date(yy, mm + 1, 0).getDate();
    out.push({ name: 'Payday', at: new Date(yy, mm, 15).getTime() });
    out.push({ name: 'Payday', at: new Date(yy, mm, Math.min(30, last)).getTime() });
    out.push({ name: `${mm + 1}.${mm + 1} sale`, at: new Date(yy, mm, mm + 1).getTime() });
    if (mm === 10) { const f = new Date(yy, 10, 1); const fri = 1 + ((5 - f.getDay() + 7) % 7) + 21; out.push({ name: 'Black Friday', at: new Date(yy, 10, fri).getTime() }); }
  }
  return out.filter(x => x.at >= today).sort((a, b) => a.at - b.at).slice(0, count).map(x => ({ ...x, days: daysLeft(x.at, now) }));
}
export function nearestSale(now = Date.now()) {
  const d = new Date(now), y = d.getFullYear();
  const days = []; for (let i = -1; i <= 12; i++) { const f = new Date(y, i, 1); days.push({ n: f.getMonth() + 1, at: new Date(f.getFullYear(), f.getMonth(), f.getMonth() + 1).getTime() }); }
  days.sort((a, b) => Math.abs(a.at - now) - Math.abs(b.at - now));
  return `${days[0].n}.${days[0].n} sale`;
}

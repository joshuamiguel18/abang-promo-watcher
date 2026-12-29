// Reads promos out of a page or feed. Runs in the hidden parser page and, when
// asked, inside a tab. Plain script on purpose so it can be injected.
(() => {
  const squash = s => String(s || '').replace(/[\u200b-\u200d\ufeff\u2060]/g, '').replace(/\s+/g, ' ').trim();
  const GENERIC = /^(?:filter|archive|promo icon|view|see|read|learn|find|show|load|check|shop|buy|book|apply|download|register|sign up|sign in|log ?in|login|know|get|more|click|here|details|continue|next|previous|prev|back|home|all|promos?|deals?|offers?|events?|perks and promos|explore)(?: (?:view|see|read|learn|check|shop|click|get|to|it|out|now|more|all|here|details?|promos?|promotions?|deals?|offers?|events?|full|the|this|started|today|us|in|page|tickets?|promotion))*[\s!.>»→]*$/i;
  const DATE_PREFIX = /^(?:(?:valid |promo )?(?:until|till|ends?(?: on| in)?)\s+(?:[A-Z][a-z]+\.? \d{1,2},? ?(?:\d{4})?|(?:\d+ (?:days?|hours?|hrs?|minutes?|mins?|secs?)\s*)+)|coming soon|ongoing)\s*/i;
  const DEALISH = /promo|cash ?back|rebate|discount|voucher|coupon|% ?off|\boff\b|\bsale\b|\bfree\b|raffle|\bwin\b|deal|₱|php ?\d|\bp\d|buy (?:1|one)|as low as|savings?|installment/i;
  const SKIP_AREA = 'nav,header,footer,[role=navigation],[role=contentinfo],[class*="breadcrumb" i],[class*="navbar" i],[class*="mega-menu" i],[id*="cookie" i],[class*="cookie" i]';

  // textContent glues neighbours together ("Ends in 3 days20% OFF"), so join with spaces.
  function text(el, max = 1500) {
    if (!el) return '';
    let out = '';
    const walk = n => {
      if (out.length > max) return;
      if (n.nodeType === 3) { const v = squash(n.nodeValue); if (v) out += ' ' + v; }
      else if (n.nodeType === 1 && !/^(?:SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|svg)$/.test(n.tagName)) for (const c of n.childNodes) walk(c);
    };
    walk(el);
    return squash(out);
  }
  const fromSlug = url => {
    const last = decodeURIComponent(new URL(url).pathname.replace(/\/+$/, '').split('/').pop() || '');
    const s = last.replace(/[-_]+/g, ' ').replace(/\.\w{2,4}$/, '');
    return /[a-z]{3}/i.test(s) && s.includes(' ') ? s[0].toUpperCase() + s.slice(1) : '';
  };
  const TITLE = 'h1,h2,h3,h4,h5,h6,[class*="title" i],[class*="heading" i]';
  const useful = s => s && s.length >= 6 && !GENERIC.test(s);

  function linked(doc, base, match) {
    const here = new URL(base), re = match ? new RegExp(match, 'i') : null;
    const root = here.pathname.replace(/\/+$/, '');
    const all = [];
    for (const a of doc.querySelectorAll('a[href]')) {
      let u; try { u = new URL(a.getAttribute('href'), base); } catch { continue; }
      if (!/^https?:$/.test(u.protocol)) continue;
      u.hash = '';
      if (u.pathname.replace(/\/+$/, '') === root && u.host === here.host) continue;
      all.push({ a, u, key: u.host.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '') });
    }
    let pick;
    if (re) pick = all.filter(x => x.u.host.replace(/^www\./, '') === here.host.replace(/^www\./, '') && re.test(x.u.pathname));
    else {
      const kids = all.filter(x => x.u.host === here.host && root && x.u.pathname.startsWith(root + '/') && !x.a.closest(SKIP_AREA));
      pick = new Set(kids.map(x => x.key)).size >= 3 ? kids : all.filter(x => !x.a.closest(SKIP_AREA) && DEALISH.test(text(x.a) + ' ' + (x.a.querySelector('img')?.alt || '')));
    }
    const keyOf = new Map(pick.map(x => [x.a, x.key]));
    const groups = new Map();
    for (const x of pick) (groups.get(x.key) || groups.set(x.key, []).get(x.key)).push(x);

    const out = [];
    for (const [key, xs] of groups) {
      // Prefer a copy of the link outside menus.
      const best = xs.filter(x => !x.a.closest(SKIP_AREA));
      const use = best.length ? best : xs;
      if (!re && !best.length) continue;
      // Grow from the link to its card: stop before the box holds someone else's promo.
      // A promo can be linked twice (a banner and a card), so keep the fuller one.
      const grow = el => {
        for (let i = 0; i < 7; i++) {
          const p = el.parentElement;
          if (!p || p === doc.body) break;
          if ([...p.querySelectorAll('a[href]')].some(a => keyOf.has(a) && keyOf.get(a) !== key)) break;
          const size = text(p, 1300).length;
          if (size > 1200 || (size > 500 && text(el, 700).length >= 60)) break;
          el = p;
        }
        return { el, size: text(el, 1300).length };
      };
      const card = use.slice(0, 4).map(x => grow(x.a)).sort((a, b) => b.size - a.size)[0].el;
      const words = use.map(x => text(x.a, 300)).filter(useful).sort((a, b) => a.length - b.length);
      const head = [...card.querySelectorAll(TITLE)].map(h => text(h, 300)).filter(useful)[0] || '';
      const alt = squash([...card.querySelectorAll('img[alt]')].map(i => i.getAttribute('alt')).find(s => useful(squash(s))) || '');
      let title = words[0] || '';
      if (title.length > 130 && head) title = head;
      else if (title && head && head.length <= 30 && !title.toLowerCase().includes(head.toLowerCase()) && title.length > head.length) title = `${head}: ${title}`;
      title = squash((title || head || '').replace(DATE_PREFIX, '')) || head || alt || fromSlug(use[0].u.href);
      if (!useful(title)) continue;
      out.push({ title: title.slice(0, 220), url: use[0].u.href, desc: text(card, 700).slice(0, 600) });
    }
    return out;
  }

  // Some pages draw cards you can click but never give them a link.
  function unlinked(doc, base) {
    const sel = '[role=button][aria-label],[class*="card" i],[class*="tile" i],[class*="promo" i],[class*="offer" i]';
    let boxes = [...doc.querySelectorAll(sel)].filter(el => {
      if (el.closest(SKIP_AREA)) return false;
      const t = text(el, 900);
      return t.length >= 8 && t.length <= 700 && el.querySelector(TITLE);
    });
    // Real buttons beat boxes that only look like cards, such as section headings.
    const buttons = boxes.filter(el => el.matches('[role=button][aria-label]'));
    if (buttons.length >= 3) boxes = buttons;
    const set = new Set(boxes), seen = new Set(), out = [];
    for (const el of boxes) {
      if ([...el.querySelectorAll(sel)].some(k => set.has(k))) continue;   // keep the innermost card
      const titles = [...el.querySelectorAll(TITLE)].map(h => text(h, 300)).filter(useful);
      const title = titles[0];
      if (!title || (title.split(' ').length < 3 && !DEALISH.test(title))) continue;
      const key = title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const frag = encodeURIComponent(title.slice(0, 80)).replace(/-/g, '%2D');
      out.push({ title: title.slice(0, 220), url: base.split('#')[0] + '#:~:text=' + frag, key: base.split('#')[0] + '|' + key, desc: text(el, 700).slice(0, 600) });
    }
    return out;
  }

  function page(doc, base, opts = {}) {
    const links = opts.cards ? [] : linked(doc, base, opts.match);
    if (opts.cards || (links.length < 3 && !opts.match)) {
      const cards = unlinked(doc, base);
      if (cards.length > links.length) return cards;
    }
    return links;
  }

  function feed(xml) {
    const get = (el, ...names) => { for (const n of names) { const x = [...el.children].find(c => c.localName.toLowerCase() === n); if (x && squash(x.textContent)) return x.textContent; } return ''; };
    return [...xml.querySelectorAll('item, entry')].map(el => {
      let url = squash(get(el, 'link'));
      if (!url) url = [...el.children].find(c => c.localName === 'link' && (c.getAttribute('rel') || 'alternate') === 'alternate')?.getAttribute('href') || '';
      try { const u = new URL(url); if (/bing\.com$/.test(u.host) && u.searchParams.get('url')) url = u.searchParams.get('url'); } catch { return null; }
      const html = get(el, 'description', 'summary', 'encoded', 'content');
      const desc = squash(new DOMParser().parseFromString(html, 'text/html').body.textContent).slice(0, 500);
      const when = Date.parse(squash(get(el, 'pubdate', 'published', 'updated', 'date')));
      return { title: squash(new DOMParser().parseFromString(get(el, 'title'), 'text/html').body.textContent), url, desc, published: isNaN(when) ? null : when, sourceName: squash(get(el, 'source')) };
    }).filter(x => x && x.title && /^https?:/.test(x.url));
  }

  // Terms from a promo's own page, starting at its heading.
  function main(doc) {
    const title = text(doc.querySelector('h1'), 200) || squash(doc.title);
    const body = doc.querySelector('main,[role=main],article') || doc.body;
    let t = '';
    const walk = n => {
      if (t.length > 9000) return;
      if (n.nodeType === 3) { const v = squash(n.nodeValue); if (v) t += ' ' + v; }
      else if (n.nodeType === 1 && !/^(?:SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|svg|NAV|HEADER|FOOTER|SELECT)$/.test(n.tagName)) for (const c of n.childNodes) walk(c);
    };
    if (body) walk(body);
    t = squash(t);
    const at = title ? t.toLowerCase().indexOf(title.toLowerCase()) : -1;
    return { title, text: (at > 0 ? t.slice(at) : t).slice(0, 8000), desc: squash(doc.querySelector('meta[name=description],meta[property="og:description"]')?.getAttribute('content')) };
  }

  globalThis.AbangParse = { page, feed, main };
})();

// A service worker has no DOMParser, so pages and feeds are parsed here.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.target !== 'offscreen') return;
  try {
    if (msg.job === 'feed') reply({ ok: AbangParse.feed(new DOMParser().parseFromString(msg.text, 'text/xml')) });
    else {
      const doc = new DOMParser().parseFromString(msg.text, 'text/html');
      reply({ ok: msg.job === 'main' ? AbangParse.main(doc) : AbangParse.page(doc, msg.base, msg.opts) });
    }
  } catch (e) { reply({ error: String(e?.message || e) }); }
});

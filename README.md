# Abang: promo watcher

A Chrome and Edge extension that checks bank, wallet, event and news pages for cashback, promo codes, sales and events, then puts the ones you can use first.

## Install

1. Unzip this folder somewhere it can stay, such as Documents. Chrome runs it from there, so do not delete it.
2. Open `chrome://extensions` (in Edge, `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and pick the `abang` folder.
5. Pick your cards, wallets and stores on the page that opens, then run the first check.

## Good to know

- It checks only while the browser is running.
- Visa, BDO and Metrobank load their promos with scripts, so Abang opens each in a background tab for a few seconds, once a day. You can switch this off in Settings.
- What you pick stays in your browser. Page checks are sent without your cookies or sign-ins. The background tabs are normal visits.
- It never signs up, registers or pays for you.
- If a site changes its layout, Settings shows which source stopped working. Source addresses are in `lib/sources.js`.
- Always read the promo's own page before you spend. Dates and amounts are read automatically and can be wrong.

The Archivo font is included under the SIL Open Font License (`fonts/OFL.txt`).

// Where Abang looks, and what it knows about cards, wallets and stores.
// how: "fetch" reads the page code directly, "tab" opens a background tab for a
// few seconds because the page only fills in with a real browser tab, "feed" is RSS.

export const SOURCES = [
  { id: 'rcbc', name: 'RCBC', url: 'https://rcbccredit.com/promos', how: 'fetch', match: '^/promos/', brand: 'rcbc', trust: 'official', details: true },
  { id: 'bpi', name: 'BPI', url: 'https://www.bpi.com.ph/personal/rewards-and-promotions/promos', how: 'fetch', match: '/promos/[^/]+', brand: 'bpi', trust: 'official', details: true },
  { id: 'eastwest', name: 'EastWest', url: 'https://www.eastwestbanker.com/promos', how: 'fetch', match: '^/promos/', brand: 'eastwest', trust: 'official', details: true },
  { id: 'maya', name: 'Maya', url: 'https://www.maya.ph/deals', how: 'fetch', match: '^/deals/', brand: 'maya', trust: 'official', details: true },
  { id: 'gcash', name: 'GCash', url: 'https://gcash.com/promos', how: 'fetch', match: '^/promos/', brand: 'gcash', trust: 'official', details: true },
  { id: 'visa', name: 'Visa', url: 'https://www.visa.com.ph/en_ph/visa-offers-and-perks/', how: 'tab', match: '/visa-offers-and-perks/.+/\\d+', brand: 'visa', trust: 'official' },
  { id: 'bdo', name: 'BDO', url: 'https://www.deals.bdo.com.ph/home', how: 'tab', cards: true, brand: 'bdo', trust: 'official' },
  { id: 'metrobank', name: 'Metrobank', url: 'https://www.metrobank.com.ph/promos', how: 'tab', cards: true, brand: 'metrobank', trust: 'official' },
  { id: 'beat-deals', name: 'The Beat Manila deals', url: 'https://thebeat.asia/manila/the-list/deals', how: 'fetch', match: '/the-list/deals/', trust: 'listing' },
  { id: 'beat-events', name: 'The Beat Manila events', url: 'https://thebeat.asia/manila/the-list/events', how: 'fetch', match: '/the-list/events/', kind: 'event', trust: 'listing' },
  { id: 'smtickets', name: 'SM Tickets', url: 'https://smtickets.com/events', how: 'fetch', match: '^/events/view/', kind: 'event', trust: 'listing' },
  { id: 'gadgetmatch', name: 'GadgetMatch deals', url: 'https://www.gadgetmatch.com/category/deals/feed/', how: 'feed', trust: 'news' },
  { id: 'gadgetpilipinas', name: 'Gadget Pilipinas', url: 'https://www.gadgetpilipinas.net/feed/', how: 'feed', trust: 'news' }
];

// Searches run against Bing News. "{sale}" becomes the nearest double-digit sale, such as "1.1 sale".
export const TOPICS = [
  { q: 'cashback Philippines' },
  { q: 'promo Philippines' },
  { q: 'promo code voucher Philippines' },
  { q: 'discount Philippines' },
  { q: 'freebies Philippines' },
  { q: 'raffle promo Philippines' },
  { q: 'buy 1 take 1 Philippines' },
  { q: '{sale} Philippines' },
  { q: 'Shopee Lazada sale Philippines' },
  { q: 'GCash promo' },
  { q: 'Visa Google Pay cashback Philippines' },
  { q: 'Cebu Pacific seat sale' },
  { q: 'free event Manila', kind: 'event' },
  { q: 'concert tickets Manila', kind: 'event' },
  { q: 'fuel price rollback Philippines', kind: 'know' },
  { q: 'libreng sakay', kind: 'know' }
];

export const KINDS = [
  { id: 'cashback', name: 'Cashback' },
  { id: 'code', name: 'Promo codes' },
  { id: 'sale', name: 'Sales' },
  { id: 'freebie', name: 'Freebies and raffles' },
  { id: 'travel', name: 'Travel' },
  { id: 'food', name: 'Food' },
  { id: 'event', name: 'Events' },
  { id: 'know', name: 'Good to know' }
];

// group: bank (banks and e-wallets), network (card networks), pay (tap-to-pay, which anyone can set up), store
export const BRANDS = [
  { id: 'bpi', name: 'BPI', group: 'bank', re: /\bBPI\b/ },
  { id: 'bdo', name: 'BDO', group: 'bank', re: /\bBDO\b/ },
  { id: 'metrobank', name: 'Metrobank', group: 'bank', re: /\bMetrobank\b/i },
  { id: 'rcbc', name: 'RCBC', group: 'bank', re: /\bRCBC\b/ },
  { id: 'eastwest', name: 'EastWest', group: 'bank', re: /\bEast ?West\b/i },
  { id: 'unionbank', name: 'UnionBank', group: 'bank', re: /\bUnion ?Bank\b/i },
  { id: 'securitybank', name: 'Security Bank', group: 'bank', re: /\bSecurity Bank\b/i },
  { id: 'pnb', name: 'PNB', group: 'bank', re: /\bPNB\b/ },
  { id: 'chinabank', name: 'Chinabank', group: 'bank', re: /\bChina ?bank\b/i },
  { id: 'landbank', name: 'Landbank', group: 'bank', re: /\bLand ?bank\b/i },
  { id: 'psbank', name: 'PSBank', group: 'bank', re: /\bPS ?Bank\b/ },
  { id: 'gcash', name: 'GCash', group: 'bank', re: /\bGCash\b|\bG(?:Give|Loan|Credit)s?\b/i },
  { id: 'maya', name: 'Maya', group: 'bank', re: /\bMaya\b|\bPayMaya\b/ },
  { id: 'gotyme', name: 'GoTyme', group: 'bank', re: /\bGo ?Tyme\b/i },
  { id: 'maribank', name: 'MariBank', group: 'bank', re: /\bMari ?Bank\b|\bSeaBank\b/i },
  { id: 'tonik', name: 'Tonik', group: 'bank', re: /\bTonik\b/ },
  { id: 'cimb', name: 'CIMB', group: 'bank', re: /\bCIMB\b/ },
  { id: 'palawanpay', name: 'PalawanPay', group: 'bank', re: /\bPalawan ?Pay\b/i },
  { id: 'coins', name: 'Coins.ph', group: 'bank', re: /\bCoins\.ph\b/i },

  { id: 'visa', name: 'Visa', group: 'network', re: /\bVisa\b(?! (?:assistance|application|requirements|processing|free|on arrival))|\bVISA\b/ },
  { id: 'mastercard', name: 'Mastercard', group: 'network', re: /\bMaster ?card\b/i },
  { id: 'jcb', name: 'JCB', group: 'network', re: /\bJCB\b/ },
  { id: 'amex', name: 'American Express', group: 'network', re: /\bAmerican Express\b|\bAmex\b/i },
  { id: 'unionpay', name: 'UnionPay', group: 'network', re: /\bUnion ?Pay\b/i },
  { id: 'googlepay', name: 'Google Pay', group: 'pay', re: /\bGoogle (?:Pay|Wallet)\b|\bG ?Pay\b/i },
  { id: 'applepay', name: 'Apple Pay', group: 'pay', re: /\bApple Pay\b/i },

  { id: 'shopee', name: 'Shopee', group: 'store', re: /\bShopee\b/i, hosts: ['shopee.ph'] },
  { id: 'lazada', name: 'Lazada', group: 'store', re: /\bLazada\b|\bLazMall\b/i, hosts: ['lazada.com.ph'] },
  { id: 'tiktokshop', name: 'TikTok Shop', group: 'store', re: /\bTikTok Shop\b/i, hosts: ['tiktok.com'] },
  { id: 'zalora', name: 'Zalora', group: 'store', re: /\bZalora\b/i, hosts: ['zalora.com.ph'] },
  { id: 'grab', name: 'Grab', group: 'store', re: /\bGrab(?:Food|Car|Pay|Mart|Unlimited)\b|\bGrab (?:PH|Philippines|app|Dine Out|rides?|vouchers?)\b|\b(?:at|on|with|via|from) Grab\b/, hosts: ['grab.com'] },
  { id: 'foodpanda', name: 'foodpanda', group: 'store', re: /\bfood ?panda\b|\bpandapro\b/i, hosts: ['foodpanda.ph'] },
  { id: 'jollibee', name: 'Jollibee', group: 'store', re: /\bJollibee\b/i, hosts: ['jollibeedelivery.com', 'jollibee.com.ph'] },
  { id: 'mcdo', name: "McDonald's", group: 'store', re: /\bMcDonald['’]?s\b|\bMcDo\b/i, hosts: ['mcdonalds.com.ph', 'mcdelivery.com.ph'] },
  { id: 'starbucks', name: 'Starbucks', group: 'store', re: /\bStarbucks\b/i, hosts: ['starbucks.ph'] },
  { id: 'sm', name: 'SM', group: 'store', re: /\bSM (?:Store|Super\w*|Markets?|City|Cinemas?|Advantage|malls?|Mall of Asia|eGC)\b|\bat SM\b/, hosts: ['smmarkets.ph', 'shopsm.com', 'smtickets.com'] },
  { id: 'robinsons', name: 'Robinsons', group: 'store', re: /\bRobinsons\b/i, hosts: ['robinsonsmalls.com'] },
  { id: 'puregold', name: 'Puregold', group: 'store', re: /\bPuregold\b/i, hosts: ['puregold.com.ph'] },
  { id: 'landers', name: 'Landers', group: 'store', re: /\bLanders\b/i, hosts: ['landers.ph'] },
  { id: 'snr', name: 'S&R', group: 'store', re: /\bS&R\b/, hosts: ['snrshopping.com'] },
  { id: 'watsons', name: 'Watsons', group: 'store', re: /\bWatsons\b/i, hosts: ['watsons.com.ph'] },
  { id: 'cebupac', name: 'Cebu Pacific', group: 'store', re: /\bCebu Pacific\b|\bCebPac\b/i, hosts: ['cebupacificair.com'] },
  { id: 'pal', name: 'Philippine Airlines', group: 'store', re: /\bPhilippine Airlines\b|\bPAL\b/, hosts: ['philippineairlines.com'] },
  { id: 'airasia', name: 'AirAsia', group: 'store', re: /\bAir ?Asia\b/i, hosts: ['airasia.com'] },
  { id: 'agoda', name: 'Agoda', group: 'store', re: /\bAgoda\b/i, hosts: ['agoda.com'] },
  { id: 'booking', name: 'Booking.com', group: 'store', re: /\bBooking\.com\b/i, hosts: ['booking.com'] },
  { id: 'klook', name: 'Klook', group: 'store', re: /\bKlook\b/i, hosts: ['klook.com'] },
  { id: 'tripcom', name: 'Trip.com', group: 'store', re: /\bTrip\.com\b/i, hosts: ['trip.com'] },
  { id: 'samsung', name: 'Samsung', group: 'store', re: /\bSamsung\b/i, hosts: ['samsung.com'] },
  { id: 'xiaomi', name: 'Xiaomi', group: 'store', re: /\bXiaomi\b|\bPOCO\b/i, hosts: ['mi.com'] },
  { id: 'appleshop', name: 'Apple', group: 'store', re: /\biPhones?\b|\biPad\b|\bMacBook\b|\bPower Mac Center\b|\bBeyond the Box\b|\bApp Store\b/, hosts: ['apple.com', 'beyondthebox.ph', 'powermaccenter.com'] },
  { id: 'playstation', name: 'PlayStation', group: 'store', re: /\bPlayStation\b|\bPS5\b/i, hosts: ['store.playstation.com'] },
  { id: 'steam', name: 'Steam', group: 'store', re: /\bSteam\b(?! (?:iron|engine))/, hosts: ['store.steampowered.com'] },
  { id: 'globe', name: 'Globe', group: 'store', re: /\bGlobe\b(?! (?:Theatre|and Mail))/, hosts: ['globe.com.ph'] },
  { id: 'smart', name: 'Smart', group: 'store', re: /\bSmart (?:Communications|Prepaid|Postpaid|Signature|subscribers?)\b|\bTNT\b/, hosts: ['smart.com.ph'] },
  { id: 'petron', name: 'Petron', group: 'store', re: /\bPetron\b/, hosts: ['petron.com'] },
  { id: 'shell', name: 'Shell', group: 'store', re: /\bShell\b/, hosts: ['shell.com.ph'] }
];

export const DEFAULTS = {
  setupDone: false,
  wallet: [],
  kinds: KINDS.map(k => k.id),
  every: 3,                 // hours between checks
  alerts: 'big',            // big | all | off
  bigPeso: 500,
  bigPercent: 30,
  quiet: true, quietFrom: 22, quietTo: 8,
  remindSaved: true,
  openTabs: true,
  skipGambling: true,
  skipWords: '',
  off: [],                  // ids of built-in sources switched off
  mySources: [],            // pages and feeds the person added
  topics: TOPICS
};

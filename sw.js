// Offline support. Bump VERSION whenever the app files change so phones pick up the update:
// the new worker installs, takes over, and the open app reloads into the new version.
const VERSION = 'budget-v92';
const SHARE = 'budget-share'; // a picture or message shared to Budget, until the app picks it up
const SHELL = [
  './',
  './index.html',
  './tokens.css',
  './style.css',
  './icons.js',
  './js/keep.js',
  './js/account.js',
  './js/core.js',
  './js/money.js',
  './js/groups.js',
  './js/schedule.js',
  './js/rate.js',
  './js/acctui.js',
  './js/pics.js',
  './js/main.js',
  './js/hide.js',
  './js/split.js',
  './js/loans.js',
  './js/bridge.js',
  './liquid.css',
  './liquid.js',
  './bridge.css',
  './ios.css',
  './icons-ios.js',
  './icons-ios2.js',
  './iconfx.css',
  './js/iconfx.js',
  './js/repeat.js',
  './js/safety.js',
  './next.css',
  './datepick.css',
  './fix17.css',
  './icons-next.js',
  './js/palette.js',
  './js/next.js',
  './js/bio.js',
  './js/next3.js',
  './js/glass.js',
  './js/datepick.js',
  './js/tabshrink.js',
  './js/glassbend.js',
  './js/settings2.js',
  './js/fix17.js',
  './fix18.css',
  './fix19.css',
  './js/fix19.js',
  './js/updatenow.js',
  './bcolors.css',
  './js/bcolors.js',
  './js/fix30.js',
  './js/uniholiday.js',
  './js/schedule2.js',
  './schedule2.css',
  './js/tapfix.js',
  './js/island.js',
  './js/t13glass.js',
  './js/trial13.js',
  './trial13.css',
  './motion.css',
  './entry.css',
  './js/motion.js',
  './uniholiday.css',
  './icons-line.js',
  './js/fix3dec.js',
  './manifest.webmanifest',
  './icons/icon-96.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './fonts/inter-latin.woff2',
  './fonts/inter-latin-ext.woff2',
  './fonts/inter-cyrillic.woff2',
  './fonts/inter-cyrillic-ext.woff2',
  './icons/sch/cap.png',
  './icons/sch/book.png',
  './icons/sch/board.png',
  './icons/sch/kids.png',
  './icons/sch/paper.png',
  './icons/sch/gym.png',
  './icons/sch/bus.png',
  './icons/sch/house.png',
  './icons/sch/plate.png',
  './icons/sch/shelf.png',
  './icons/sch/cup.png',
  './icons/sch/medic.png',
  './icons/sch/bag.png',
  './icons/sch/work.png',
  './icons/sch/cal.png',
  './icons/sch/clock.png',
  './icons/cat/bills.png',
  './icons/cat/business.png',
  './icons/cat/clothes.png',
  './icons/cat/debt.png',
  './icons/cat/eating.png',
  './icons/cat/education.png',
  './icons/cat/family.png',
  './icons/cat/fun.png',
  './icons/cat/gift.png',
  './icons/cat/gifts.png',
  './icons/cat/groceries.png',
  './icons/cat/health.png',
  './icons/cat/home.png',
  './icons/cat/lessons.png',
  './icons/cat/other_in.png',
  './icons/cat/other_out.png',
  './icons/cat/phone.png',
  './icons/cat/refund.png',
  './icons/cat/salary.png',
  './icons/cat/sidework.png',
  './icons/cat/transport.png',
];

// '?v=' makes GitHub's servers hand over this version's files, never a copy they kept of the old ones
// (the fetch handler below matches with ignoreSearch, so the address works without it).
const fresh = (u) => new Request(u + (u.includes('?') ? '&' : '?') + 'v=' + VERSION, { cache: 'reload' });
self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's HTTP cache so a new version never installs stale files
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(SHELL.map(fresh)))
      .then(() => self.skipWaiting())
  );
});

// The Notes app lives on the same site and has its own caches ("notes-…"): only clear ours.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('budget-') && k !== VERSION && k !== SHARE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// The app opens straight from the phone's copy: no waiting for the network and no re-downloading
// every file at each start. New versions arrive through a new service worker (see VERSION).
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/share-target')) { e.respondWith(takeShare(req)); return; }
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  const scopeP = new URL(self.registration.scope).pathname; // only the app page itself comes from the saved copy: other pages (the repair page reset.html) always come from the network
  if (req.mode === 'navigate' && url.pathname !== scopeP && url.pathname !== scopeP + 'index.html') return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const key = req.mode === 'navigate' ? './index.html' : req;
      const hit = await cache.match(key, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(key, res.clone());
        return res;
      } catch (err) {
        return (req.mode === 'navigate' && (await cache.match('./index.html', { ignoreSearch: true }))) || Response.error();
      }
    })
  );
});

// Android's Share menu → Budget: a screenshot is kept for a moment, then the app opens with ?share=1
// and starts a new entry with it attached (js/pics.js).
async function takeShare(req) {
  try {
    const fd = await req.formData();
    const file = fd.getAll('file').find((f) => f && typeof f !== 'string' && f.size > 0);
    const text = ['title', 'text', 'url'].map((k) => fd.get(k)).filter((x) => typeof x === 'string' && x.trim()).join('\n');
    if (file || text) {
      const c = await caches.open(SHARE);
      await c.put('./shared', new Response(file || text, { headers: { 'Content-Type': file ? file.type || 'image/png' : 'text/plain', 'X-Kind': file ? 'image' : 'text' } }));
    }
  } catch (err) { /* nothing kept: the app just opens */ }
  return Response.redirect(new URL('./?share=1', self.registration.scope).href, 303);
}

// 4 Dec 2026: the Update button in Settings can tell a waiting version to take over now
self.addEventListener('message', (e) => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });

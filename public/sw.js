'use strict';
// Apka otwiera się od razu z pamięci telefonu, nawet gdy darmowy serwer dopiero się budzi.
const CACHE = 'gierki-__V__';
const SHELL = ['./', 'style.css?v=__V__', 'config.js?v=__V__', 'i18n.js?v=__V__', 'vendor/qrcode.js?v=__V__', 'ui.js?v=__V__', 'fx.js?v=__V__',
  'cardsui.js?v=__V__', 'nutaui.js?v=__V__', 'partyui.js?v=__V__', 'lobby.js?v=__V__', 'tysiac.js?v=__V__', 'licznik.js?v=__V__', 'app.js?v=__V__', 'fonts/bricolage-latin.woff2', 'fonts/bricolage-latin-ext.woff2'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // najpierw świeża strona; gdy serwer zwleka (albo odpowiada ktoś inny niż nasza apka), bierzemy zapisaną
    e.respondWith((async () => {
      const saved = await caches.match('./', { cacheName: CACHE });
      const net = fetch(req).then((r) => {
        if (!r.ok || !r.headers.get('X-Party')) throw new Error('nie nasza strona');
        return r;
      });
      if (!saved) return fetch(req);
      const slow = new Promise((done) => setTimeout(() => done(saved), 1200));
      return Promise.race([net.catch(() => saved), slow]);
    })());
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok && req.url.includes('?v=')) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  })));
});

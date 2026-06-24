const CACHE = 'stc-pwa-v5';
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './logo.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS).catch(function () {}); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // API + CDN go straight to network

  const isDoc = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html');
  if (isDoc) {
    // network-first: always get the latest app when online, fall back to cache offline
    e.respondWith(
      fetch(req).then(function (r) {
        caches.open(CACHE).then(function (c) { c.put(req, r.clone()); });
        return r;
      }).catch(function () {
        return caches.match(req).then(function (r) { return r || caches.match('./index.html'); });
      })
    );
    return;
  }
  // cache-first for static assets
  e.respondWith(
    caches.match(req).then(function (r) {
      return r || fetch(req).then(function (rr) {
        caches.open(CACHE).then(function (c) { c.put(req, rr.clone()); });
        return rr;
      });
    })
  );
});

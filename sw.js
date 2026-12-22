const CACHE_PREFIX = 'stc-pwa-';
const CACHE = CACHE_PREFIX + 'v6';
const ASSETS = ['./', './index.html', './manifest.json', './icon-192.png', './logo.jpg'];
const NAV_TIMEOUT_MS = 3000;

self.addEventListener('install', function (e) {
  // If any asset fails, the install fails and the previous worker keeps its cache.
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// Copies the response before the page reads it, and stores only successful ones.
function fetchAndCache(e, req) {
  const network = fetch(req).then(function (r) { return { page: r, copy: r.ok ? r.clone() : null }; });
  e.waitUntil(network.then(function (n) {
    return n.copy && caches.open(CACHE).then(function (c) { return c.put(req, n.copy); });
  }).catch(function () {}));
  return network.then(function (n) { return n.page; });
}

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // API + CDN go straight to network

  const isDoc = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('index.html');
  if (isDoc) {
    // network-first: latest app when online; saved copy when offline or after NAV_TIMEOUT_MS
    const network = fetchAndCache(e, req);
    const saved = function () {
      return caches.match(req).then(function (r) { return r || caches.match('./index.html'); });
    };
    const slow = new Promise(function (resolve) { setTimeout(resolve, NAV_TIMEOUT_MS); })
      .then(saved).then(function (r) { return r || network; });
    e.respondWith(Promise.race([network, slow]).catch(saved));
    return;
  }
  // cache-first for static assets
  e.respondWith(
    caches.match(req).then(function (r) {
      return r || fetchAndCache(e, req);
    })
  );
});

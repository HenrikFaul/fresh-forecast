/* Fresh Forecast service worker v10.
   v9 bug: cache-first stored 404 asset responses forever, so phones that
   visited before the asset fix kept broken catalogue images. v10 deletes
   old caches, never caches non-OK responses, and is network-first for
   documents/scripts/styles so fixes reach returning visitors. */
const CACHE = 'fresh-forecast-v10-assetfix';
const CORE = ['./', './index.html?v=20261220c', './styles.css?v=20261220c', './engine.js?v=20261220c',
  './intelligence.js?v=20261220c', './catalog-data.js?v=20261220c', './catalog-ui.js?v=20261220c',
  './physics.js?v=20261220c', './app.js?v=20261220c',
  './assets/key-art-store.webp?v=20261220c', './assets/boardroom.webp?v=20261220c', './assets/favicon.svg'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(CORE.map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const isCode = e.request.mode === 'navigate' || /\.(?:html|js|css|webmanifest)$/.test(url.pathname);
  if (isCode) {
    e.respondWith(fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then(hit => hit || caches.match('./index.html?v=20261220c'))));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  })));
});

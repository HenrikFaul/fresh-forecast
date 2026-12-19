/* Fresh Forecast service worker: cache-first for static assets, network-first for APIs. */
const CACHE = 'fresh-forecast-v9-assets-fix';
const CORE = ['./', './index.html', './styles.css', './engine.js', './intelligence.js', './catalog-data.js', './catalog-ui.js', './physics.js', './app.js',
  './assets/key-art-store.webp', './assets/boardroom.webp', './assets/favicon.svg',
  './assets/sprites/v13/characters.png', './assets/sprites/v13/products_hd.png', './assets/sprites/v13/props.png', './assets/sprites/v13/fx/starburst_akcio.png', './assets/sprites/v13/decor/garland.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(CORE.map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // APIs: network only, app-level cache
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return res;
  }).catch(() => caches.match('./index.html'))));
});

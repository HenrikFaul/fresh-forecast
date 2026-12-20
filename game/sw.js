/* Fresh Forecast service worker: SELF-DESTRUCT (2026-12-20).
   Earlier cache-first versions poisoned returning phones with broken
   catalogue images. This worker deletes every cache, unregisters itself
   and reloads clients once so they fetch fresh from the network.
   The app no longer registers a service worker. */
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map(k => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(c => { try { c.navigate(c.url); } catch (_) {} });
  })());
});
self.addEventListener('fetch', e => { /* network only, never cache */ });

'use strict';
// Keeps the app working offline. Online, it always asks for the newest version first.
const CACHE = 'mymoney-2';
const FILES = ['./', 'app.css', 'app.js', 'cat.svg', 'walk.svg', 'manifest.webmanifest',
  'upload-0f8d2c7f1e001cd8.png', 'upload-ac835e70a9635f47.png', 'upload-4110c6ca259745bb.png', 'upload-9181fe05d857bc0c.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mymoney-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const stored = async () => (await cache.match(request, { ignoreSearch: true })) ||
      (request.mode === 'navigate' ? await cache.match('./') : undefined);
    const fresh = fetch(request.url, { cache: 'no-cache' }).then(async (response) => {
      if (!response.ok || response.redirected) return null;
      await cache.put(request, response.clone());
      return response;
    }).catch(() => null);
    const slow = new Promise((resolve) => setTimeout(resolve, 3000, null));
    return (await Promise.race([fresh, slow])) || (await stored()) || (await fresh) || Response.error();
  })());
});

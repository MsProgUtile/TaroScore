/* Changer VERSION à chaque publication, avec version.json et index.html. */
const VERSION = '1.1.1';
const PREFIX = 'tarotscore-shell-';
const CACHE = PREFIX + VERSION;
const BASE = new URL('./', self.location.href);
const FILES = ['index.html', 'updates.js', 'apple-touch-icon.png', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map(path => new Request(new URL(path, BASE), {cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== BASE.origin || !url.pathname.startsWith(BASE.pathname)) return;
  if (url.pathname === new URL('version.json', BASE).pathname || url.pathname === new URL('sw.js', BASE).pathname) return;
  const path = url.pathname.slice(BASE.pathname.length);
  if (request.mode !== 'navigate' && !FILES.includes(path)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = request.mode === 'navigate' ? new URL('index.html', BASE).href : new URL(path, BASE).href;
    try {
      const response = await fetch(request);
      if (response.ok && response.type !== 'opaque') await cache.put(key, response.clone());
      return response;
    } catch(error) {
      const cached = await cache.match(key);
      if (cached) return cached;
      throw error;
    }
  })());
});

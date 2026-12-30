const CACHE_NAME = 'snake-v104';

const FILES_TO_CACHE = [
  './index.html',
  './style.css',
  './pwa-toast.css',
  './pwa-update.js',
  './pwa-toast.js',
  './register-sw.js',
  './umami-loader.js'
  './index.js',
  './block.js',
  './analytics.js',
  './track.js',
  './manifest.json',
  './favicon.ico',
  './icon-192.png',
  './icon-512.png'
];
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(FILES_TO_CACHE))
      .catch((e) => {
        console.warn('[SW] Ошибка кэширования при установке:', e);
      })
  );
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
      )
      .catch((e) => {
        console.warn('[SW] Ошибка очистки старых кэшей:', e);
      })
  );
  self.clients.claim();
});
self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html')
        .then(r => r || fetch(event.request))
        .catch(() => caches.match('./index.html'))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request)
      .then(r => r || fetch(event.request))
      .catch(() => caches.match('./index.html'))
  );
});
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

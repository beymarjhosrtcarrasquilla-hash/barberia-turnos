const CACHE_NAME = 'frankbarber-cache-v64';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './barbero.html',
  './styles/main.css',
  './js/config.js',
  './js/qr.js',
  './js/storage.js',
  './js/app.js',
  './js/barbero.js',
  './manifest.json',
  './manifest-barbero.json',
  './icon-192.png',
  './icon-512.png',
  './icon-barbero-192.png',
  './icon-barbero-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  // Evitar interceptar LiveReload, métodos distintos de GET o peticiones a Supabase
  if (event.request.method !== 'GET' || url.includes('__live_reload') || url.includes('supabase.co')) {
    return;
  }

  const parsedUrl = new URL(url);
  const esMismoOrigen = parsedUrl.origin === self.location.origin;
  if (!esMismoOrigen) return;
  const esRecursoApp = /\.(html|js|css|json)(\?.*)?$/i.test(parsedUrl.pathname);

  // Navegación y recursos de la app (.html, .js, .css, .json): Network-First para evitar caché obsoleta
  if (event.request.mode === 'navigate' || esRecursoApp) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' }).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return networkResponse;
      }).catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          if (parsedUrl.pathname.endsWith('/barbero') || parsedUrl.pathname.endsWith('/barbero.html')) {
            return caches.match('./barbero.html');
          }
          return caches.match('./index.html');
        }
        return new Response('Sin conexión', { status: 503, statusText: 'Offline' });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse));
          }
        }).catch(() => {});
        return cachedResponse;
      }
      return fetch(event.request);
    })
  );
});

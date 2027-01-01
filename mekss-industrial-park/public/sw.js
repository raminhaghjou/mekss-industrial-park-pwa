const CACHE_NAME = 'karoum-static-v10';
/** Large, rarely changing OCR runtime + models: runtime-cached on first use, kept across app releases. */
const MODEL_CACHE = 'mekss-ocr-models-v1';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/offline.html',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
  /* __PRECACHE_ASSETS__ */
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        APP_SHELL.map((url) =>
          cache.add(url).catch(() => undefined),
        ),
      ),
    ),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME && key !== MODEL_CACHE).map((key) => caches.delete(key))),
    ),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/socket.io/')) return;

  // On-device OCR fallback assets: cache-first (not precached, so normal page loads stay light).
  if (url.pathname.startsWith('/models/') || url.pathname.startsWith('/ort/')) {
    event.respondWith(
      caches.open(MODEL_CACHE).then(async (cache) => {
        const cached = await cache.match(request, { ignoreVary: true });
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok && response.status === 200) event.waitUntil(cache.put(request, response.clone()));
        return response;
      }),
    );
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
          }
          return response;
        })
        .catch(async () =>
          (await caches.match(request)) ||
          (await caches.match('/index.html')) ||
          (await caches.match('/offline.html')),
        ),
    );
    return;
  }

  // Immutable build assets: cache-first for fast standalone launches.
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
          }
          return response;
        });
      }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok && ['script', 'style', 'image', 'font'].includes(request.destination)) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
      }
      return response;
    }).catch(() => cached)),
  );
});

self.addEventListener('push', (event) => {
  const data = event.data?.json() || {};
  event.waitUntil(Promise.all([
    self.registration.showNotification(data.title || 'کاروم', {
      body: data.body || 'اعلان جدید دارید.',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-96.png',
      // The same tag as the one the open app may show: one event, one notification.
      tag: data.id,
      renotify: Boolean(data.id),
      vibrate: data.type === 'EMERGENCY' ? [400, 150, 400, 150, 400] : [180, 80, 180],
      requireInteraction: data.type === 'EMERGENCY',
      dir: 'rtl',
      lang: 'fa',
      data: { url: data.url || '/dashboard' },
    }),
    // An open window rings with the app's own chime.
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((windows) => windows.forEach((client) => client.postMessage({ type: 'karoum:notification' }))),
  ]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/dashboard';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows[0];
      if (!open) return self.clients.openWindow(url);
      open.postMessage({ type: 'karoum:open', url });
      return open.focus();
    }),
  );
});

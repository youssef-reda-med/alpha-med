/* Alpha Med service worker: app shell cache + offline lecture media. */
const SHELL = 'alphamed-shell-v2'; // v2 drops pages cached before the auth-page fix
const MEDIA = 'alphamed-media-v1';
const SHELL_ASSETS = ['/css/app.css', '/js/app.js', '/fonts/am-sans-regular.woff2', '/fonts/am-sans-bold.woff2', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => ![SHELL, MEDIA].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // saved lectures: serve from the media cache first
  if (url.pathname.startsWith('/media/') || url.pathname.startsWith('/download/')) {
    event.respondWith(caches.open(MEDIA).then(async (cache) => {
      const hit = await cache.match(url.pathname) || await cache.match(request);
      return hit || fetch(request);
    }));
    return;
  }

  // static assets: cache first
  if (url.pathname.startsWith('/css/') || url.pathname.startsWith('/js/') || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(caches.open(SHELL).then(async (cache) => {
      const hit = await cache.match(request);
      if (hit) return hit;
      const res = await fetch(request);
      if (res.ok) cache.put(request, res.clone());
      return res;
    }));
    return;
  }

  // pages: network first, fall back to the last cached copy.
  // Sign-in and sign-up are never cached: a copy saved before a deploy would be
  // served back whenever the connection stalls, showing content the server has
  // already replaced.
  if (request.mode === 'navigate') {
    const path = new URL(request.url).pathname;
    const authPage = path === '/login' || path === '/signup';
    event.respondWith(fetch(request).then((res) => {
      if (!authPage) {
        const copy = res.clone();
        caches.open(SHELL).then((cache) => cache.put(request, copy)).catch(() => {});
      }
      return res;
    }).catch(() => (authPage ? Response.error() : caches.match(request).then((hit) => hit || caches.match('/')))));
  }
});

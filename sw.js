// Retirement Control Centre service worker - v5.9
// Change CACHE whenever app files change, so phones load the new version.
const CACHE = 'rcc-v59-turkiye';
const ASSETS = ['/', '/index.html', '/app.js', '/lang-tr.js', '/style.css', '/icon.svg', '/icon-180.png', '/manifest.webmanifest'];
// Each file is cached on its own, so one missing or renamed file cannot stop the service worker installing.
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(a => c.add(new Request(a, { cache: 'reload' })).catch(() => {})))));
});
// Delete old caches (v5.6, v5.7, v5.8 ...) and take control straight away.
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
// Network-first for same-origin GETs; cache only good responses; never touch the API.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok && !r.redirected) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('/') : undefined)))
  );
});

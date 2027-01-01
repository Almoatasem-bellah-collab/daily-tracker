// Keeps the app's own files for use without internet. Patient data is never here.
// Raise the version whenever any file below changes.
const V = 'tracker-9', FILES = ['./', 'index.html', 'style.css', 'core.js', 'store.js', 'export.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('tracker-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && u.href.startsWith(self.registration.scope) && !u.pathname.includes('/tests/') && await c.match('index.html')) || fetch(e.request)));
});

// Offline: App-Dateien aus dem Cache, Netz zuerst (damit Updates sofort ankommen).
const C = 'remember-v18';
const FILES = ['scene.js', 'img/villnoess.jpg', 'img/seceda.jpg', 'img/seiser-alm.jpg', 'img/prags.jpg', './', 'index.html', 'app.js', 'parse.js', 'sync.js', 'layout.js', 'claude.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(w => w.length ? w[0].focus() : self.clients.openWindow('./')));
});
// Erinnerung von Server01, auch wenn die App zu ist.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || 'Remember', { body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag }));
});

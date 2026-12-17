// Service worker de Bulle.
// - Pages : réseau d'abord, copie en cache si hors ligne.
// - Fichiers de l'app (JS, CSS, icônes) : cache d'abord, mis à jour en arrière-plan.
// - Appels à l'API (POST) : jamais mis en cache (l'app garde sa propre copie).
// - Photos du serveur maison : gardées en cache (elles ne changent jamais).
// - Notifications : affichées, et un appui ouvre Bulle au bon endroit.
const CACHE = 'bulle-v4';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Bulle', {
      body: data.body || '',
      icon: './icon-192.png',
      badge: './icon-192.png',
      data: { go: data.go || 'sofa' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const go = (event.notification.data && event.notification.data.go) || 'sofa';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(self.registration.scope));
      if (open) {
        open.postMessage({ type: 'bulle-go', go });
        return open.focus();
      }
      return self.clients.openWindow(`${self.registration.scope}?go=${encodeURIComponent(go)}`);
    })
  );
});

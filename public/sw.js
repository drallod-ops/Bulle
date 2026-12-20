// Service worker de Bulle.
// - Pages : réseau d'abord, copie en cache si hors ligne.
// - Fichiers de l'app (JS, CSS, icônes) : cache d'abord, mis à jour en arrière-plan.
// - Appels à l'API (POST) : jamais mis en cache (l'app garde sa propre copie).
// - Photos : jamais gardées par l'app (elles sont déjà dans la pellicule) ; hors ligne, seul le texte reste.
// - Notifications : affichées, et un appui ouvre Bulle au bon endroit.
const CACHE = 'bulle-v4';

// À l'installation : la page et tous les fichiers qu'elle charge (JS, CSS),
// pour que l'app s'ouvre même sans connexion juste après une mise à jour.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(['./', './index.html', './manifest.webmanifest']);
    try {
      const html = await (await fetch('./index.html', { cache: 'no-store' })).text();
      const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
      if (assets.length) await c.addAll(assets);
    } catch { /* hors ligne : ce sera pour la prochaine fois */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      // Ménage : on retire les photos gardées par les anciennes versions.
      .then(() => caches.open(CACHE))
      .then((c) => c.keys().then((reqs) => Promise.all(reqs.filter((r) => /\/(souvenirs|photos)\//.test(new URL(r.url).pathname)).map((r) => c.delete(r)))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Photos (album TS et photos envoyées) : directement au réseau, sans copie.
  if (/\/(souvenirs|photos)\//.test(url.pathname)) return;

  if (req.mode === 'navigate') {
    // Réseau d'abord, mais au bout de 3 s sans réponse (Tailscale coupé, pas de réseau),
    // on ouvre la copie en cache : l'app s'ouvre quoi qu'il arrive.
    event.respondWith((async () => {
      const cached = await caches.match('./index.html');
      const network = fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
        }
        return res;
      });
      if (!cached) return network;
      const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), 3000));
      return Promise.race([network.catch(() => cached), timeout]);
    })());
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

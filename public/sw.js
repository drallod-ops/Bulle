// Service worker de Bulle.
// - Page : copie du téléphone d'abord (ouverture immédiate), mise à jour en arrière-plan ;
//   un bandeau propose alors la nouvelle version (sinon, elle vient au lancement suivant).
// - Fichiers de l'app (JS, CSS, polices) : copie du téléphone d'abord.
// - Appels à l'API (POST) : jamais mis en cache (l'app garde sa propre copie).
// - Photos : jamais gardées par l'app (elles sont déjà dans la pellicule) ; hors ligne, seul le texte reste.
// - Notifications : affichées, et un appui ouvre Bulle au bon endroit.
const CACHE = 'bulle-v6';

const FONTS = ['./fonts/figtree.woff2', './fonts/bricolage.woff2'];

// Copie la page et tous les fichiers qu'elle charge. La page est enregistrée en
// dernier : si le réseau coupe en route, l'ancienne version complète reste en place.
async function saveApp() {
  const c = await caches.open(CACHE);
  const res = await fetch('./', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Page : ${res.status}`);
  const html = await res.text();
  if (!html.includes('id="root"')) throw new Error("Ce n'est pas la page de Bulle.");
  const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
  for (const f of [...assets, ...FONTS]) if (!(await c.match(f))) await c.add(f);
  await c.put('./index.html', new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await saveApp();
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
  if (url.searchParams.has('maj')) return; // « y a-t-il une nouvelle version ? » : toujours le serveur
  // Photos (album TS et photos envoyées) : directement au réseau, sans copie.
  if (/\/(souvenirs|photos)\//.test(url.pathname)) return;

  if (req.mode === 'navigate') {
    // La copie du téléphone s'affiche tout de suite, sans attendre le serveur.
    event.respondWith(caches.match('./index.html').then((cached) => cached || fetch(req)));
    event.waitUntil(saveApp().catch(() => undefined));
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      // Ces fichiers changent de nom à chaque version (ou jamais) : inutile de les redemander.
      if (cached && /\/(assets|fonts)\//.test(url.pathname)) return cached;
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

// L'app demande la nouvelle version : on la copie, puis on répond pour qu'elle se relance.
self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'bulle-maj') return;
  event.waitUntil(saveApp().then(() => true, () => false).then((ok) => event.ports[0] && event.ports[0].postMessage(ok)));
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

/* Le service worker du site publié : il garde le livre en cache pour qu'il marche sans connexion.
   outils/construire.py remplace VERSION et FICHIERS ; une nouvelle VERSION = une nouvelle mise en cache,
   que la page propose d'activer (bouton « Recharger ») sans jamais l'imposer. */
const VERSION = '@VERSION@', CACHE = 'rx-' + VERSION, FICHIERS = @FICHIERS@;

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k.startsWith('rx-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'maintenant') self.skipWaiting(); });

/* D'abord le cache (instantané, même hors connexion), puis le réseau. Une page inconnue renvoie au livre. */
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(r, { ignoreSearch: true }).then(x => x || fetch(r).catch(() => r.mode === 'navigate' ? c.match('./') : Response.error()))));
});

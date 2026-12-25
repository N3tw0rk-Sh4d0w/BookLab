/* Le service worker du site publié : il garde le livre en cache pour qu'il marche sans connexion.
   outils/construire.py remplace VERSION et FICHIERS ; une nouvelle VERSION = une nouvelle mise en cache.
   Une page déjà ouverte n'est jamais rechargée d'office : elle propose « Recharger ». */
const VERSION = '@VERSION@', CACHE = 'rx-' + VERSION, FICHIERS = @FICHIERS@;

/* La page contient tout le livre : rien ne peut se mélanger entre deux versions, donc la nouvelle prend la main tout de suite. */
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k.startsWith('rx-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'maintenant') self.skipWaiting(); });

/* La page du livre : le réseau d'abord, pour toujours lire la dernière version quand on est connecté.
   La requête est conditionnelle (« no-cache ») : si rien n'a changé, le serveur répond 304 et presque rien ne transite.
   Sans réponse en 3 s, ou sans connexion, on sert la copie gardée ; le réseau la met à jour pour la visite suivante. */
const pageDuLivre = u => u.origin === location.origin && /\/(index\.html)?$/.test(u.pathname);
function reseauDAbord(r) {
  return caches.open(CACHE).then(c => {
    const frais = fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(x => { if (x.ok) c.put('./', x.clone()); return x; });
    frais.catch(() => { });
    const garde = c.match('./');
    const delai = new Promise(ok => setTimeout(ok, 3000)).then(() => garde);
    return Promise.race([frais.catch(() => garde), delai]).then(x => x || frais.catch(() => garde)).then(x => x || Response.error());
  });
}

/* Le reste (icônes, manifeste) : d'abord le cache, puis le réseau. Une page inconnue renvoie au livre. */
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate' && pageDuLivre(u)) { e.respondWith(reseauDAbord(r)); return; }
  e.respondWith(caches.open(CACHE).then(c => c.match(r, { ignoreSearch: true }).then(x => x || fetch(r).catch(() => r.mode === 'navigate' ? c.match('./') : Response.error()))));
});

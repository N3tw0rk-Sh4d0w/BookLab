/* Le service worker du site publié : il garde le livre pour qu'il marche sans connexion.
   outils/construire.py remplace VERSION et FICHIERS (le manifeste et les icônes, quelques ko).
   Les pages du livre (une par langue lue, environ 7 Mo chacune) vivent dans un cache à part, PAGES, que les nouvelles
   versions du service worker gardent tel quel : le livre ne se télécharge jamais de lui-même. On ouvre toujours la copie
   gardée, connecté ou non ; c'est la page qui la remplace, quand la personne choisit « Mettre à jour » (installer.js). */
const VERSION = '@VERSION@', CACHE = 'rx-' + VERSION, PAGES = 'rx-pages', FICHIERS = @FICHIERS@;

const pageDuLivre = u => u.origin === location.origin && /\/(index\.html)?$/.test(u.pathname);
/* Une page par langue (le français à la racine, en/, zh/…) : chacune sa place dans le cache. */
const clePage = u => u.pathname.replace(/index\.html$/, '');

/* Venant d'une version d'avant (la page était gardée dans le cache de chaque version) : on reprend les pages déjà
   gardées dans PAGES, sans rien télécharger. Seule exception, une seule fois : une page trop ancienne pour connaître
   l'avis « Mettre à jour » (elle ne parle pas de PAGES) ne pourrait jamais se mettre à jour ; on la remplace par la
   version du site (ce service worker vient d'arriver par le réseau : la connexion est là). */
const reprendre = () => caches.open(PAGES).then(P => caches.keys().then(K => Promise.all(K.filter(k => k.startsWith('rx-') && k !== PAGES && k !== CACHE).map(k => caches.open(k).then(c => c.keys().then(R => Promise.all(R.map(r => new URL(r.url)).filter(pageDuLivre).map(u => P.match(clePage(u)).then(x => x || c.match(u.href).then(y => y && y.clone().text().then(t => t.includes('rx-pages') ? P.put(clePage(u), y)
  : fetch(new Request(clePage(u), { cache: 'reload' })).then(z => P.put(clePage(u), z.ok ? z : y)).catch(() => P.put(clePage(u), y)))))))))))));

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(Promise.all([caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))), reprendre()])); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(K => Promise.all(K.filter(k => k.startsWith('rx-') && k !== CACHE && k !== PAGES).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => {
  /* La page ouverte demande à être gardée pour la lecture sans connexion (sa langue seulement, pas les autres). */
  if (e.data === 'maintenant') self.skipWaiting(); // (envoyé par les pages d'avant)
  if (e.data && e.data.garder) { const u = new URL(e.data.garder, self.registration.scope); if (u.origin === location.origin && pageDuLivre(u)) e.waitUntil(caches.open(PAGES).then(c => c.match(clePage(u)).then(x => x || c.add(new Request(clePage(u), { cache: 'reload' }))))); }
});

/* Sans connexion, une page jamais lue (une autre langue, par exemple) : plutôt que l'erreur du navigateur, une page
   gardée, celle de la racine si elle y est, sinon la première venue. */
const unePage = () => caches.open(PAGES).then(P => P.match(new URL('./', self.registration.scope).pathname).then(y => y || P.keys().then(K => K.length ? P.match(K[0]) : null))).then(y => y || Response.error());

/* Une page du livre : la copie gardée d'abord. Sans copie (première visite), le réseau, et on la garde. */
function pageGardee(r, u) {
  return caches.open(PAGES).then(c => c.match(clePage(u)).then(x => x || fetch(r).then(y => { if (y.ok && !y.redirected) c.put(clePage(u), y.clone()); return y; }, unePage)));
}

/* Le manifeste : le réseau d'abord (quelques centaines d'octets), parce que c'est lui que le navigateur relit pour savoir
   si l'icône ou le nom de l'app installée ont changé. Sans réponse en 3 s, ou sans connexion, la copie gardée. */
function reseauDAbord(r, cle) {
  return caches.open(CACHE).then(c => {
    const frais = fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(x => { if (x.ok) c.put(cle, x.clone()); return x; });
    frais.catch(() => { });
    const garde = c.match(cle);
    const delai = new Promise(ok => setTimeout(ok, 3000)).then(() => garde);
    return Promise.race([frais.catch(() => garde), delai]).then(x => x || frais.catch(() => garde)).then(x => x || Response.error());
  });
}

/* Le reste (les icônes, dont l'adresse change avec le dessin ; version.json, jamais gardé) : d'abord le cache, puis le
   réseau. Une page inconnue renvoie au livre. */
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate' && pageDuLivre(u)) { e.respondWith(pageGardee(r, u)); return; }
  if (u.pathname.endsWith('/manifest.webmanifest')) { e.respondWith(reseauDAbord(r, 'manifest.webmanifest')); return; }
  if (u.pathname.endsWith('/version.json')) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(r, { ignoreSearch: true }).then(x => x || fetch(r).catch(() => r.mode === 'navigate' ? unePage() : Response.error()))));
});

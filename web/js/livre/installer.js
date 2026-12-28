/* Application installable : mise en cache pour lire sans connexion, avis de mise à jour, bouton « Installer ».
   Ne s'active que sur le site publié (servi en http ou https, avec un manifeste) : le fichier unique ouvert
   depuis le disque continue de marcher tel quel. */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el, $ = s => document.querySelector(s);

  /* Un petit avis en bas de l'écran, avec un bouton facultatif. */
  let cour = null;
  const avis = (texte, bouton, action, duree, siFerme) => {
    if (cour) cour.remove();
    const b = bouton ? el('button', { class: 'btn fort', onclick: () => { fermer(); action(); } }, bouton) : null;
    const fermer = () => { a.classList.remove('vu'); setTimeout(() => a.remove(), 250); if (cour === a) cour = null; };
    const a = cour = el('div', { class: 'avis', role: 'status' }, el('p', {}, texte), b, el('button', { class: 'ib', 'aria-label': RX.t('Fermer'), onclick: () => { fermer(); if (siFerme) siFerme(); } }, '×'));
    document.body.append(a); requestAnimationFrame(() => a.classList.add('vu'));
    if (duree) setTimeout(fermer, duree);
  };
  RX.avis = avis;

  /* La barre du navigateur prend la couleur du thème choisi. */
  const teinte = () => { const c = getComputedStyle(document.documentElement).getPropertyValue('--papier').trim(); document.querySelectorAll('meta[name=theme-color]').forEach(m => m.remove()); document.head.append(el('meta', { name: 'theme-color', content: c })); };
  if ($('link[rel=manifest]')) { new MutationObserver(teinte).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); teinte(); }

  const enLigne = location.protocol.startsWith('http') && 'serviceWorker' in navigator && $('link[rel=manifest]');
  const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  /* Mise en cache. Le service worker garde la page de la langue lue, pour la lecture sans connexion ; lui-même (quelques
     ko) se met à jour seul, sans jamais toucher au livre : le livre ne change que si la personne le décide (plus bas). */
  if (enLigne) {
    addEventListener('load', () => {
      const premiere = !navigator.serviceWorker.controller;
      navigator.serviceWorker.register((RX.RACINE || '') + 'sw.js', { scope: (RX.RACINE || './') }).then(reg => {
        navigator.serviceWorker.ready.then(r => r.active && r.active.postMessage({ garder: location.pathname })).catch(() => { });
        const w = reg.installing;
        if (premiere && w) w.addEventListener('statechange', () => { if (w.state === 'activated') avis(RX.t('BookLab est maintenant disponible sans connexion, laboratoires compris.'), null, null, 6000); });
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); });
        setInterval(() => reg.update().catch(() => { }), 3600e3);
      }).catch(() => { /* pas de cache possible (navigation privée…) : le livre marche quand même, en ligne */ });
      if (installee() && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    });
  }

  /* Les mises à jour, pour l'application installée, le site et le fichier téléchargé. Connecté, on demande au site son
     numéro de version (version.json, quelques centaines d'octets) : au chargement, au retour de la connexion, quand on
     revient sur la page, et toutes les heures. S'il en existe une plus récente, un avis le dit ; sa fenêtre donne la date,
     la taille et les nouveautés, et rien ne se télécharge avant « Mettre à jour ». « Plus tard » (ou l'avis fermé) : on
     reposera la question dans 20 heures. Sans connexion, rien ne se passe : le livre marche comme avant. */
  const jour = d => RX.date(d);
  RX.jourVersion = jour;
  const P = RX.prefs, fichierLocal = location.protocol === 'file:';
  const source = enLigne ? (RX.RACINE || '') : fichierLocal && RX.MARQUE ? RX.MARQUE.site : null;
  const taille = v => (v.tailles && v.tailles[RX.LANGUE]) || v.taille || 0;
  const mo = n => RX.t('{n} Mo', { n: (n / 1048576).toLocaleString(RX.LANGUE === 'zh' ? 'zh-CN' : RX.LANGUE, { maximumFractionDigits: 1 }) });
  const plusTard = v => P && P.set('maj-plus-tard', { v: v.version, t: Date.now() });
  const rate = () => avis(RX.t('Le téléchargement n\'a pas abouti. Votre version reste en place ; réessayez quand la connexion sera meilleure.'), null, null, 9000);

  /* Le site et l'application : la nouvelle page remplace la copie gardée (le cache rx-pages, voir sw.js), puis on relance. */
  const installerMaj = v => {
    if (!('caches' in globalThis) || !navigator.serviceWorker || !navigator.serviceWorker.controller) { location.reload(); return; }
    avis(RX.t('Téléchargement de la nouvelle version…'));
    const cle = location.pathname.replace(/index\.html$/, '');
    fetch(cle, { cache: 'reload' }).then(r => { if (!r.ok) throw new Error(r.status); return r.clone().text().then(t => [r, t]); }).then(([r, t]) => {
      /* Le site n'a pas encore partout la nouvelle page (quelques minutes après une publication) : on ne garde pas l'ancienne à sa place. */
      if (!t.includes(v.version)) { avis(RX.t('La nouvelle version n\'est pas encore prête sur le site. Réessayez dans quelques minutes.'), null, null, 9000); return; }
      return caches.open('rx-pages').then(c => c.put(cle, r)).then(() => { avis(RX.t('Mise à jour faite. BookLab redémarre…')); setTimeout(() => location.reload(), 900); });
    }).catch(rate);
  };

  /* Le fichier téléchargé ne peut pas se remplacer lui-même : le nouveau fichier part dans les téléchargements. */
  const telecharger = v => {
    const f = RX.FICHIER || v.fichier;
    avis(RX.t('Téléchargement de la nouvelle version…'));
    fetch(RX.MARQUE.site + f + '?t=' + Date.now(), { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(b => {
      const u = URL.createObjectURL(b), a = el('a', { href: u, download: f }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 120e3);
      avis(RX.t('La nouvelle version est dans vos téléchargements. Ouvrez-la ; ensuite, vous pouvez supprimer ce fichier-ci.'), null, null, 20000);
    }).catch(() => avis(RX.t('Le téléchargement n\'a pas abouti. Vous pouvez aussi prendre le fichier sur le site.'), RX.t('Ouvrir le site'), () => { location.href = RX.MARQUE.site + (RX.LANGUE === 'fr' ? '' : RX.LANGUE + '/'); }, 12000));
  };

  const detailMaj = v => {
    const N = (v.nouveautes && (v.nouveautes[RX.LANGUE] || v.nouveautes.fr)) || [], t = mo(taille(v));
    let choisi = false;
    const ok = el('button', { class: 'btn fort', onclick: () => { choisi = true; d.close(); (fichierLocal ? telecharger : installerMaj)(v); } }, fichierLocal ? RX.t('Télécharger la nouvelle version') : RX.t('Mettre à jour'));
    const d = RX.fenetre(RX.t('Une nouvelle version de BookLab'),
      el('p', {}, RX.t('Version du {a} ; la vôtre date du {b}.', { a: jour(v.date), b: jour(RX.VERSION.date) })),
      ...(N.length ? [el('ul', { class: 'nouv' }, N.map(x => el('li', {}, x)))] : []),
      el('p', { class: 'pg-aide' }, fichierLocal
        ? RX.t('Taille : {t}. Ce fichier ne peut pas se remplacer lui-même : le nouveau s\'enregistre dans vos téléchargements. Votre progression reste dans ce navigateur ; pour l\'emporter ailleurs, gardez-la d\'abord (« Sauvegarder ou transférer ma progression »).', { t })
        : RX.t('Taille : {t}, à télécharger une seule fois. Ensuite, tout remarche sans connexion. Votre progression et vos réglages sont gardés.', { t })),
      el('p', { class: 'pg-b' }, ok, ' ', el('button', { class: 'btn', onclick: () => d.close() }, RX.t('Plus tard'))));
    d.addEventListener('close', () => { if (!choisi) plusTard(v); });
  };

  let derniere = 0, proposee = null;
  const verifier = manuel => {
    if (!source || !RX.VERSION) return;
    if (navigator.onLine === false) { if (manuel) avis(RX.t('Pas de connexion : la recherche de mise à jour attendra.'), null, null, 5000); return; }
    if (!manuel && Date.now() - derniere < 15 * 60e3) return;
    derniere = Date.now();
    fetch(source + 'version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => {
      if (!v || v.version === RX.VERSION.version || v.date < RX.VERSION.date) { if (manuel) avis(RX.t('BookLab est à jour.'), null, null, 4000); return; }
      if (manuel) { detailMaj(v); return; }
      const pt = P && P.get('maj-plus-tard', null);
      if (proposee === v.version || (pt && pt.v === v.version && Date.now() - pt.t < 20 * 3600e3)) return;
      proposee = v.version;
      avis(RX.t('Une nouvelle version de BookLab est disponible ({t}).', { t: mo(taille(v)) }), RX.t('Voir'), () => detailMaj(v), null, () => plusTard(v));
    }).catch(() => { if (manuel) avis(RX.t('Le site ne répond pas : la recherche de mise à jour attendra.'), null, null, 5000); });
  };
  RX.verifierMaj = () => verifier(true);
  RX.majPossible = () => !!source;
  if (source && RX.VERSION) {
    addEventListener('load', () => setTimeout(() => verifier(false), 4000));
    addEventListener('online', () => verifier(false));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verifier(false); });
    setInterval(() => verifier(false), 3600e3);
  }

  /* Après une mise à jour (« Mettre à jour », ou le nouveau fichier ouvert) : on le dit une fois, avec les nouveautés. */
  const vue = RX.prefs && RX.prefs.get('version-vue', null), ici = RX.VERSION && RX.VERSION.version, N = (RX.MARQUE && RX.MARQUE.nouveautes) || [];
  RX.nouveautes = () => { const d = RX.fenetre(RX.t('Quoi de neuf dans BookLab ?'), el('ul', { class: 'nouv' }, N.map(t => el('li', {}, RX.t(t)))),
    el('p', {}, RX.t('Connecté, BookLab regarde s\'il existe une nouvelle version et vous le dit ; vous choisissez quand la télécharger. Sans connexion, tout marche comme avant.')),
    ...(RX.majPossible() ? [el('p', { class: 'pg-b' }, el('button', { class: 'btn', onclick: () => { d.close(); RX.verifierMaj(); } }, RX.t('Chercher une mise à jour')))] : [])); };
  /* (sans version notée mais avec des réglages : quelqu'un qui revient d'avant cet avis) */
  const revient = vue || Object.keys(RX.prefs ? RX.prefs.d || {} : {}).some(k => !['theme', 'version-vue'].includes(k));
  if (ici && RX.prefs) { if (revient && vue !== ici && N.length) addEventListener('load', () => setTimeout(() => avis(RX.t('BookLab a été mis à jour') + (RX.VERSION.date ? ' (' + RX.date(RX.VERSION.date, { day: 'numeric', month: 'numeric', year: 'numeric' }) + ')' : '') + RX.t('. Nouveau : {n}.', { n: RX.t(N[0]).split(RX.t(' : '))[0] }), RX.t('Voir les nouveautés'), RX.nouveautes, 15000), 1500)); RX.prefs.set('version-vue', ici); }

  /* Installer. Chrome, Edge et Android proposent une vraie fenêtre ; ailleurs, on explique le geste propre au navigateur,
     et on propose toujours le fichier unique, qui s'ouvre partout sans connexion. */
  const b = $('#installer');
  let invite = null;
  const ua = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /android/i.test(ua), firefox = /firefox|fxios/i.test(ua), safariMac = !ios && /safari/i.test(ua) && !/chrome|chromium|edg|firefox/i.test(ua) && /macintosh/i.test(ua);
  const geste = () => ios ? RX.t('Touchez le bouton Partager (le carré avec une flèche vers le haut), puis « Sur l\'écran d\'accueil ».')
    : android && firefox ? RX.t('Touchez le menu ⋮ de Firefox, puis « Installer » ou « Ajouter à l\'écran d\'accueil ».')
    : android ? RX.t('Touchez le menu ⋮ du navigateur, puis « Installer l\'application » ou « Ajouter à l\'écran d\'accueil ».')
    : firefox ? RX.t('Firefox sur ordinateur ne sait pas toujours installer les applications web. Ouvrez cette page dans Chrome, Edge ou Brave, ou prenez le fichier ci-dessous.')
    : safariMac ? RX.t('Dans Safari : menu Fichier, puis « Ajouter au Dock ».')
    : RX.t('Cliquez sur l\'icône d\'installation à droite de la barre d\'adresse, ou ouvrez le menu ⋮ du navigateur et cherchez « Installer BookLab ».');
  RX.installer = () => {
    if (invite) { invite.prompt(); invite.userChoice.finally(() => { invite = null; }); return; }
    if (!enLigne) { RX.fenetre(RX.t('Utiliser BookLab sans connexion'), el('p', {}, RX.t('Vous lisez déjà la version en un seul fichier : elle marche sans connexion, et se partage telle quelle par clé USB ou par message.')), el('p', {}, RX.t('Pour l\'installer comme une application, ouvrez le site : '), el('a', { href: RX.MARQUE.site + (RX.LANGUE === 'fr' ? '' : RX.LANGUE + '/') }, RX.MARQUE.site + (RX.LANGUE === 'fr' ? '' : RX.LANGUE + '/')))); return; }
    if (installee()) { RX.avis(RX.t('BookLab est déjà installé sur cet appareil.'), null, null, 4000); return; }
    RX.fenetre(RX.t('Installer BookLab'),
      el('p', {}, RX.t('Une fois installé, BookLab s\'ouvre comme une application et marche sans connexion, laboratoires compris.')),
      el('p', { class: 'pg-geste' }, geste()),
      el('h3', {}, RX.t('Ou en un seul fichier')),
      el('p', { class: 'pg-aide' }, RX.t('Tout BookLab dans un fichier HTML d\'environ 7 Mo : il s\'ouvre dans n\'importe quel navigateur, même sans connexion, et se partage par clé USB ou par message. Quand il a une connexion, il vous prévient si une version plus récente est sortie.')),
      el('p', { class: 'pg-b' }, el('a', { class: 'btn fort', href: (RX.RACINE || '') + (RX.FICHIER || 'booklab-reseaux-tcpip.html'), download: RX.FICHIER || 'booklab-reseaux-tcpip.html' }, RX.t('Télécharger le fichier'))),
      /* Un fichier par langue : chacun ne contient que la sienne, pour rester léger. */
      el('p', { class: 'pg-aide' }, RX.t('Dans une autre langue : '), Object.entries(RX.LANGUES).filter(([k]) => k !== RX.LANGUE).map(([k, l], i) => { const f = 'booklab-reseaux-tcpip' + (k === 'fr' ? '' : '-' + k) + '.html'; return [i ? ' · ' : '', el('a', { href: (RX.RACINE || '') + f, download: f, lang: k === 'zh' ? 'zh-Hans' : k }, l.nom)]; })));
  };
  RX.installable = () => !!enLigne && !installee();

  if (!b) return;
  b.hidden = !RX.installable();
  b.addEventListener('click', RX.installer);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; b.hidden = false; });
  addEventListener('appinstalled', () => { invite = null; b.hidden = true; avis(RX.t('C\'est installé. Vous retrouverez BookLab parmi vos applications, même sans connexion.'), null, null, 6000); });
})();

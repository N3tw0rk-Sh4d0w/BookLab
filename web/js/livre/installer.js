/* Application installable : mise en cache pour lire sans connexion, avis de mise à jour, bouton « Installer ».
   Ne s'active que sur le site publié (servi en http ou https, avec un manifeste) : le fichier unique ouvert
   depuis le disque continue de marcher tel quel. */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el, $ = s => document.querySelector(s);

  /* Un petit avis en bas de l'écran, avec un bouton facultatif. */
  let cour = null;
  const avis = (texte, bouton, action, duree) => {
    if (cour) cour.remove();
    const b = bouton ? el('button', { class: 'btn fort', onclick: () => { fermer(); action(); } }, bouton) : null;
    const fermer = () => { a.classList.remove('vu'); setTimeout(() => a.remove(), 250); if (cour === a) cour = null; };
    const a = cour = el('div', { class: 'avis', role: 'status' }, el('p', {}, texte), b, el('button', { class: 'ib', 'aria-label': 'Fermer', onclick: fermer }, '×'));
    document.body.append(a); requestAnimationFrame(() => a.classList.add('vu'));
    if (duree) setTimeout(fermer, duree);
  };
  RX.avis = avis;

  /* La barre du navigateur prend la couleur du thème choisi. */
  const teinte = () => { const c = getComputedStyle(document.documentElement).getPropertyValue('--papier').trim(); document.querySelectorAll('meta[name=theme-color]').forEach(m => m.remove()); document.head.append(el('meta', { name: 'theme-color', content: c })); };
  if ($('link[rel=manifest]')) { new MutationObserver(teinte).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); teinte(); }

  const enLigne = location.protocol.startsWith('http') && 'serviceWorker' in navigator && $('link[rel=manifest]');
  const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  /* Mise en cache. La première fois : « disponible sans connexion ». Ensuite, une nouvelle version s'installe d'elle-même
     (la prochaine ouverture sera à jour) et la page ouverte propose « Recharger », sans jamais couper une lecture ou un TP. */
  if (enLigne) {
    addEventListener('load', () => {
      const premiere = !navigator.serviceWorker.controller;
      navigator.serviceWorker.register('sw.js').then(reg => {
        /* Une nouvelle version vient de s'installer en arrière-plan. On ne le dit que si la page ouverte est plus ancienne :
           à l'ouverture, la page vient déjà du réseau (donc à jour), et il n'y a rien à recharger. */
        let dit = false;
        const prete = () => { if (dit || !navigator.serviceWorker.controller) return; fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => {
          if (dit || !v || (RX.VERSION && v.version === RX.VERSION.version)) return; dit = true;
          avis('Une nouvelle version de BookLab est prête.', 'Recharger', () => { if (reg.waiting) reg.waiting.postMessage('maintenant'); location.reload(); });
        }).catch(() => { }); };
        const suivre = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed' || w.state === 'activated') prete(); if (w.state === 'activated' && premiere) avis('BookLab est maintenant disponible sans connexion, laboratoires compris.', null, null, 6000); });
        if (reg.waiting) prete(); suivre(reg.installing); reg.addEventListener('updatefound', () => suivre(reg.installing));
        /* On vérifie de temps en temps s'il existe une nouvelle version, sans jamais l'imposer. */
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); });
        setInterval(() => reg.update().catch(() => { }), 3600e3);
      }).catch(() => { /* pas de cache possible (navigation privée…) : le livre marche quand même, en ligne */ });
      if (installee() && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
    });
  }

  /* Après une mise à jour : on le dit une fois, avec les nouveautés (le site se met à jour tout seul, sans rien demander). */
  const vue = RX.prefs && RX.prefs.get('version-vue', null), ici = RX.VERSION && RX.VERSION.version, N = (RX.MARQUE && RX.MARQUE.nouveautes) || [];
  RX.nouveautes = () => RX.fenetre('Quoi de neuf dans BookLab ?', el('ul', { class: 'nouv' }, N.map(t => el('li', {}, t))), el('p', {}, 'Les mises à jour arrivent toutes seules : connecté, vous ouvrez toujours la dernière version.'));
  /* (sans version notée mais avec des réglages : quelqu'un qui revient d'avant cet avis) */
  const revient = vue || Object.keys(RX.prefs ? RX.prefs.d || {} : {}).some(k => !['theme', 'version-vue'].includes(k));
  if (ici && RX.prefs) { if (revient && vue !== ici && N.length) addEventListener('load', () => setTimeout(() => avis(`BookLab a été mis à jour${RX.VERSION.date ? ' (' + RX.VERSION.date.split('-').reverse().join('/') + ')' : ''}. Nouveau : ${N[0].split(' : ')[0]}.`, 'Voir les nouveautés', RX.nouveautes, 15000), 1500)); RX.prefs.set('version-vue', ici); }

  /* Installer. Chrome, Edge et Android proposent une vraie fenêtre ; ailleurs, on explique le geste propre au navigateur,
     et on propose toujours le fichier unique, qui s'ouvre partout sans connexion. */
  const b = $('#installer');
  let invite = null;
  const ua = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /android/i.test(ua), firefox = /firefox|fxios/i.test(ua), safariMac = !ios && /safari/i.test(ua) && !/chrome|chromium|edg|firefox/i.test(ua) && /macintosh/i.test(ua);
  const geste = () => ios ? 'Touchez le bouton Partager (le carré avec une flèche vers le haut), puis « Sur l\'écran d\'accueil ».'
    : android && firefox ? 'Touchez le menu ⋮ de Firefox, puis « Installer » ou « Ajouter à l\'écran d\'accueil ».'
    : android ? 'Touchez le menu ⋮ du navigateur, puis « Installer l\'application » ou « Ajouter à l\'écran d\'accueil ».'
    : firefox ? 'Firefox sur ordinateur ne sait pas toujours installer les applications web. Ouvrez cette page dans Chrome, Edge ou Brave, ou prenez le fichier ci-dessous.'
    : safariMac ? 'Dans Safari : menu Fichier, puis « Ajouter au Dock ».'
    : 'Cliquez sur l\'icône d\'installation à droite de la barre d\'adresse, ou ouvrez le menu ⋮ du navigateur et cherchez « Installer BookLab ».';
  RX.installer = () => {
    if (invite) { invite.prompt(); invite.userChoice.finally(() => { invite = null; }); return; }
    if (!enLigne) { RX.fenetre('Utiliser BookLab sans connexion', el('p', {}, 'Vous lisez déjà la version en un seul fichier : elle marche sans connexion, et se partage telle quelle par clé USB ou par message.'), el('p', {}, 'Pour l\'installer comme une application, ouvrez le site : ', el('a', { href: RX.MARQUE.site }, RX.MARQUE.site))); return; }
    if (installee()) { RX.avis('BookLab est déjà installé sur cet appareil.', null, null, 4000); return; }
    RX.fenetre('Installer BookLab',
      el('p', {}, 'Une fois installé, BookLab s\'ouvre comme une application et marche sans connexion, laboratoires compris.'),
      el('p', { class: 'pg-geste' }, geste()),
      el('h3', {}, 'Ou en un seul fichier'),
      el('p', { class: 'pg-aide' }, 'Tout BookLab dans un fichier HTML d\'environ 4 Mo : il s\'ouvre dans n\'importe quel navigateur, même sans connexion, et se partage par clé USB ou par message. Quand il a une connexion, il vous prévient si une version plus récente est sortie.'),
      el('p', { class: 'pg-b' }, el('a', { class: 'btn fort', href: 'booklab-reseaux-tcpip.html', download: 'booklab-reseaux-tcpip.html' }, 'Télécharger le fichier')));
  };
  RX.installable = () => !!enLigne && !installee();

  /* Le fichier téléchargé ne peut pas se mettre à jour seul. Ouvert depuis le disque, avec une connexion, il demande au site
     sa version (au plus une fois par jour) et prévient s'il en existe une plus récente. Sans connexion, il ne fait rien. */
  const jour = d => new Date(d + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  RX.jourVersion = jour;
  if (location.protocol === 'file:' && RX.VERSION && navigator.onLine !== false) {
    let derniere = 0; try { derniere = +localStorage.getItem('rx-maj') || 0; } catch (e) { /* stockage interdit */ }
    if (Date.now() - derniere > 20 * 3600e3) addEventListener('load', () => setTimeout(() => {
      fetch(RX.MARQUE.site + 'version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => {
        try { localStorage.setItem('rx-maj', String(Date.now())); } catch (e) { /* tant pis */ }
        if (!v || v.version === RX.VERSION.version || v.date < RX.VERSION.date) return;
        avis(`Une nouvelle version de BookLab est sortie le ${jour(v.date)}. Votre fichier date du ${jour(RX.VERSION.date)}.`, 'Télécharger', () => { location.href = RX.MARQUE.site + (v.fichier || ''); });
      }).catch(() => { /* pas de connexion : on réessaiera une autre fois */ });
    }, 3000));
  }
  if (!b) return;
  b.hidden = !RX.installable();
  b.addEventListener('click', RX.installer);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; b.hidden = false; });
  addEventListener('appinstalled', () => { invite = null; b.hidden = true; avis('C\'est installé. Vous retrouverez BookLab parmi vos applications, même sans connexion.', null, null, 6000); });
})();

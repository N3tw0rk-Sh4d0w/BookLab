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
  if (!enLigne) return;
  const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  /* Mise en cache. La première fois : « disponible sans connexion ». Ensuite : une nouvelle version attend qu'on la demande,
     pour ne jamais recharger la page au milieu d'une lecture ou d'un TP. */
  let demande = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (demande) location.reload(); });
  addEventListener('load', () => {
    const premiere = !navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(reg => {
      const prete = w => { if (!navigator.serviceWorker.controller) return; avis('Une nouvelle version du livre est prête.', 'Recharger', () => { demande = true; w.postMessage('maintenant'); }); };
      if (reg.waiting) prete(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed') prete(w); if (w.state === 'activated' && premiere) avis('Le livre est maintenant disponible sans connexion, laboratoires compris.', null, null, 6000); }); });
      /* On vérifie de temps en temps s'il existe une nouvelle version, sans jamais l'imposer. */
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); });
      setInterval(() => reg.update().catch(() => { }), 3600e3);
    }).catch(() => { /* pas de cache possible (navigation privée…) : le livre marche quand même, en ligne */ });
    if (installee() && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  });

  /* Installer. Chrome, Edge et Android proposent une vraie fenêtre ; sur iPhone et iPad, il faut passer par le menu Partager. */
  const b = $('#installer'); if (!b) return;
  let invite = null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; b.hidden = false; });
  addEventListener('appinstalled', () => { invite = null; b.hidden = true; avis('C\'est installé. Vous retrouverez le livre parmi vos applications, même sans connexion.', null, null, 6000); });
  if (ios && !installee()) b.hidden = false;
  b.addEventListener('click', () => {
    if (invite) { invite.prompt(); invite.userChoice.finally(() => { invite = null; b.hidden = true; }); return; }
    if (ios) avis('Pour installer le livre : touchez le bouton Partager de Safari, puis « Sur l\'écran d\'accueil ».');
  });
})();

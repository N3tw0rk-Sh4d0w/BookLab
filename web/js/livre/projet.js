/* Le projet du chapitre : une fiche qui rassemble les épreuves (questions, TP, exercices) et se coche toute seule.
   @projet questions=N tp=a,b defis=nom:N  ->  <div data-projet data-chap data-questions data-tps data-defis>.
   Quand tout est réussi, le projet est marqué « réussi » (prefs.projets) : c'est l'une des activités qui comptent
   pour terminer la séance (voir suivi.js). */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el, P = RX.prefs;
  /* Ce que demande chaque exercice du livre, en clair. */
  const DEFIS = {
    exos: n => [RX.t('Réussir {n} exercices d’adressage du premier coup', { n }), RX.t('Dans « Entraînement sans fin », choisissez le genre d\'exercice que vous voulez.')],
    ranger: n => [RX.t('Ranger {n} éléments sur 12 dans la bonne couche, du premier coup', { n }), RX.t('Chaque nouvelle série vous donne une nouvelle chance.')] };

  RX.projet = function (e, d) {
    const art = e.closest('article') || document, chap = d.chap, D = () => P.get('defis', {});
    /* On vise, puis on se recale : les labos et animations traversés se construisent en chemin. */
    const viser = s => { const x = art.querySelector(s); if (x) { const aller = b => x.scrollIntoView({ block: 'start', behavior: b }); aller(RX.W && RX.W.calme() ? 'auto' : 'smooth'); setTimeout(() => aller('auto'), 700); setTimeout(() => aller('auto'), 1500); const f = x.querySelector('button, input, textarea, [tabindex]'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 400); } };
    const epreuves = () => {
      const L = [];
      if (d.questions) {
        const q = art.querySelector('[data-quiz]'), n = q ? +q.dataset.n : 0, min = Math.min(+d.questions, n || +d.questions), v = D()[chap + ':quiz'];
        L.push({ ok: v >= min, t: RX.t('Répondre juste du premier coup à {m} questions sur {n}', { m: min, n }), x: v === undefined ? RX.t('Pas encore tenté.') : RX.t('Votre meilleur score : {v} sur {n}.', { v, n }), aller: () => viser('[data-quiz]') });
      }
      for (const id of (d.tps || '').split(',').filter(Boolean)) {
        const T = RX.TP[id]; if (!T) continue; const ok = !!P.get('tp', {})[id], ici = art.querySelector(`[data-tp="${id}"]`);
        L.push({ ok, t: (T.panne ? RX.t('Réparer la panne : ') : RX.t('Réussir le TP : ')) + T.titre, x: ok ? RX.t('Réussi.') : T.but, aller: ici ? () => viser(`[data-tp="${id}"]`) : () => { location.hash = '#/tp/' + id; } });
      }
      for (const x of (d.defis || '').split(',').filter(Boolean)) {
        const [nom, n] = x.split(':'), v = D()[chap + ':' + nom] || 0, [t, aide] = (DEFIS[nom] || (k => [RX.t('Réussir l’exercice {nom} ({k})', { nom, k }), '']))(+n);
        L.push({ ok: v >= +n, t, x: v >= +n ? RX.t('Réussi.') : RX.t('Pour l\'instant : {v} sur {n}.', { v, n }) + ' ' + aide, aller: () => viser(`[data-anim="${nom}"]`) });
      }
      return L;
    };
    const dessiner = () => {
      const L = epreuves(), faits = L.filter(x => x.ok).length, fini = L.length && faits === L.length;
      if (fini && !P.get('projets', {})[chap]) { P.set('projets', Object.assign({}, P.get('projets', {}), { [chap]: Date.now() })); RX.avis && RX.avis(RX.t('Projet réussi : une étoile de plus pour cette séance.'), null, null, 5000); }
      e.classList.toggle('fini', !!fini);
      RX.mettre(e, el('div', { class: 'pj-h' }, el('div', {}, el('p', { class: 'pj-k' }, RX.t('Projet du chapitre')), el('h3', {}, d.titre || RX.t('Testez-vous'))), el('span', { class: 'pj-e', 'aria-label': RX.t('{f} épreuves réussies sur {n}', { f: faits, n: L.length }) }, `${faits}/${L.length}`)),
        el('ol', { class: 'pj-l' }, L.map((x, i) => el('li', { class: x.ok ? 'ok' : '' }, el('span', { class: 'pj-c', 'aria-hidden': 'true' }, x.ok ? '✓' : String(i + 1)), el('div', {}, el('b', {}, x.t), el('small', {}, x.x)), x.ok ? null : el('button', { type: 'button', class: 'btn', onclick: x.aller }, RX.t('Y aller'))))),
        el('p', { class: 'pj-f', role: 'status' }, fini ? RX.t('Projet réussi : bravo ! Il compte dans la progression de la séance, avec la lecture et les labos.') : faits ? RX.t('Encore {n} {n:épreuve|épreuves}, et le projet est réussi.', { n: L.length - faits }) : RX.t('Chaque épreuve se coche toute seule dès qu’elle est réussie.')));
    };
    dessiner(); const off = [P.sur('defis', dessiner), P.sur('tp', dessiner)];
    return { detruire: () => off.forEach(f => f()) };
  };
})();

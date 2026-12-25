/* Le projet du chapitre : une fiche qui rassemble les épreuves (questions, TP, exercices) et se coche toute seule.
   @projet questions=N tp=a,b defis=nom:N  ->  <div data-projet data-chap data-questions data-tps data-defis>.
   Quand tout est réussi, le projet est marqué « réussi » (prefs.projets) : c'est l'une des activités qui comptent
   pour terminer la séance (voir suivi.js). */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el, P = RX.prefs;
  /* Ce que demande chaque exercice du livre, en clair. */
  const DEFIS = {
    exos: n => [`Réussir ${n} exercices d’adressage du premier coup`, 'Dans « Entraînement sans fin », choisissez le genre d\'exercice que vous voulez.'],
    ranger: n => [`Ranger ${n} éléments sur 12 dans la bonne couche, du premier coup`, 'Chaque nouvelle série vous donne une nouvelle chance.'] };

  RX.projet = function (e, d) {
    const art = e.closest('article') || document, chap = d.chap, D = () => P.get('defis', {});
    /* On vise, puis on se recale : les labos et animations traversés se construisent en chemin. */
    const viser = s => { const x = art.querySelector(s); if (x) { const aller = b => x.scrollIntoView({ block: 'start', behavior: b }); aller(RX.W && RX.W.calme() ? 'auto' : 'smooth'); setTimeout(() => aller('auto'), 700); setTimeout(() => aller('auto'), 1500); const f = x.querySelector('button, input, textarea, [tabindex]'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 400); } };
    const epreuves = () => {
      const L = [];
      if (d.questions) {
        const q = art.querySelector('[data-quiz]'), n = q ? +q.dataset.n : 0, min = Math.min(+d.questions, n || +d.questions), v = D()[chap + ':quiz'];
        L.push({ ok: v >= min, t: `Répondre juste du premier coup à ${min} questions sur ${n}`, x: v === undefined ? 'Pas encore tenté.' : `Votre meilleur score : ${v} sur ${n}.`, aller: () => viser('[data-quiz]') });
      }
      for (const id of (d.tps || '').split(',').filter(Boolean)) {
        const T = RX.TP[id]; if (!T) continue; const ok = !!P.get('tp', {})[id], ici = art.querySelector(`[data-tp="${id}"]`);
        L.push({ ok, t: (T.panne ? 'Réparer la panne : ' : 'Réussir le TP : ') + T.titre, x: ok ? 'Réussi.' : T.but, aller: ici ? () => viser(`[data-tp="${id}"]`) : () => { location.hash = '#/tp/' + id; } });
      }
      for (const x of (d.defis || '').split(',').filter(Boolean)) {
        const [nom, n] = x.split(':'), v = D()[chap + ':' + nom] || 0, [t, aide] = (DEFIS[nom] || (k => [`Réussir l’exercice ${nom} (${k})`, '']))(+n);
        L.push({ ok: v >= +n, t, x: v >= +n ? 'Réussi.' : `Pour l'instant : ${v} sur ${n}. ${aide}`, aller: () => viser(`[data-anim="${nom}"]`) });
      }
      return L;
    };
    const dessiner = () => {
      const L = epreuves(), faits = L.filter(x => x.ok).length, fini = L.length && faits === L.length;
      if (fini && !P.get('projets', {})[chap]) { P.set('projets', Object.assign({}, P.get('projets', {}), { [chap]: Date.now() })); RX.avis && RX.avis('Projet réussi : une étoile de plus pour cette séance.', null, null, 5000); }
      e.classList.toggle('fini', !!fini);
      RX.mettre(e, el('div', { class: 'pj-h' }, el('div', {}, el('p', { class: 'pj-k' }, 'Projet du chapitre'), el('h3', {}, d.titre || 'Testez-vous')), el('span', { class: 'pj-e', 'aria-label': `${faits} épreuves réussies sur ${L.length}` }, `${faits}/${L.length}`)),
        el('ol', { class: 'pj-l' }, L.map((x, i) => el('li', { class: x.ok ? 'ok' : '' }, el('span', { class: 'pj-c', 'aria-hidden': 'true' }, x.ok ? '✓' : String(i + 1)), el('div', {}, el('b', {}, x.t), el('small', {}, x.x)), x.ok ? null : el('button', { type: 'button', class: 'btn', onclick: x.aller }, 'Y aller')))),
        el('p', { class: 'pj-f', role: 'status' }, fini ? 'Projet réussi : bravo ! Il compte dans la progression de la séance, avec la lecture et les labos.' : faits ? `Encore ${L.length - faits} épreuve${L.length - faits > 1 ? 's' : ''}, et le projet est réussi.` : 'Chaque épreuve se coche toute seule dès qu’elle est réussie.'));
    };
    dessiner(); const off = [P.sur('defis', dessiner), P.sur('tp', dessiner)];
    return { detruire: () => off.forEach(f => f()) };
  };
})();

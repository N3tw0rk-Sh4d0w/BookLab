/* Le livre : outils communs aux animations (RX.W), et les questions de fin de chapitre (RX.quiz).
   Une animation est une fonction RX.anims[nom](element, donnees) qui remplit l'élément et peut rendre { detruire }. */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el; RX.anims = {};
  const W = RX.W = {
    sv: (t, a, ...c) => el('svg:' + t, a, ...c),
    svg: (l, h, titre, ...c) => W.sv('svg', { viewBox: `0 0 ${l} ${h}`, role: 'group', 'aria-label': titre, class: 'an-svg', style: { '--l': l + 'px' } }, ...c),
    txt: (x, y, t, a) => W.sv('text', Object.assign({ x, y, 'text-anchor': 'middle' }, a), t),
    calme: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
    /* Habillage : un titre, des commandes, un corps, et une phrase qui dit ce qui vient de se passer. */
    monter(e, titre, cmd, ...corps) { e.classList.add('an'); const dit = el('p', { class: 'an-dit', role: 'status', hidden: true }); RX.mettre(e, el('div', { class: 'an-tete' }, el('b', {}, titre), cmd && cmd.length ? el('div', { class: 'an-cmd' }, cmd) : null), el('div', { class: 'an-corps' }, corps), dit); return (t, etat) => { dit.className = 'an-dit' + (etat ? ' ' + etat : ''); RX.mettre(dit, ...[].concat(t || '')); dit.hidden = !t || !t.length; }; },
    plus: (e, ...c) => e.append(...c.flat(9).filter(x => x)),
    btn: (t, f, fort) => el('button', { class: 'btn' + (fort ? ' fort' : ''), type: 'button', onclick: f }, t),
    /* Choix exclusif : W.seg('Câble', [['droit', 'Câble droit'], …], 'droit', v => …) */
    seg(nom, choix, val, f) { const b = choix.map(([v, t]) => el('button', { type: 'button', 'aria-pressed': String(v === val), onclick: () => { b.forEach((x, i) => x.setAttribute('aria-pressed', String(choix[i][0] === v))); f(v); } }, t)); return el('div', { class: 'seg', role: 'group', 'aria-label': nom }, b); },
    glisse(nom, min, max, val, f, pas = 1) { const o = el('output', {}), i = el('input', { type: 'range', min, max, step: pas, value: val, oninput: () => { o.textContent = f(+i.value) ?? ''; } }); const l = el('label', { class: 'an-gl' }, el('span', {}, nom), i, o); l.champ = i; l.maj = () => { o.textContent = f(+i.value) ?? ''; }; l.poser = v => { i.value = v; l.maj(); }; return l; },
    champ(nom, val, f, a) { const i = el('input', Object.assign({ type: 'text', value: val, spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off', oninput: () => f(i.value) }, a)); const l = el('label', { class: 'an-ch' }, el('span', {}, nom), i); l.champ = i; return l; },
    /* Rend un dessin cliquable à la souris comme au clavier. */
    cliq(n, nom, f) { n.setAttribute('role', 'button'); n.setAttribute('tabindex', '0'); n.setAttribute('aria-label', nom); n.classList.add('cliq'); n.addEventListener('click', f); n.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(e); } }); return n; },
    /* Le temps : await film.va(800, x => …) avance de 0 à 1. Relancer ou détruire abandonne la suite en cours. */
    film() { let tour = 0; return { debut() { tour++; }, va(ms, f) { const t = tour; return new Promise(ok => { const d0 = performance.now(), bref = W.calme(); if (bref && f) f(1); const pas = () => { if (t !== tour) return; const x = ms ? Math.min(1, Math.max(0, (performance.now() - d0) / ms)) : 1; if (f && !bref) f(x); if (x < 1) requestAnimationFrame(pas); else ok(); }; pas(); }); }, detruire() { tour++; } }; },
    doux: x => x < .5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x),
    /* Point à la fraction x d'une ligne brisée. */
    surLigne(P, x) { let L = 0; const d = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1])); for (const v of d) L += v; let r = x * L; for (let i = 0; i < d.length; i++) { if (r <= d[i] || i === d.length - 1) { const k = d[i] ? Math.min(1, r / d[i]) : 1; return [P[i][0] + (P[i + 1][0] - P[i][0]) * k, P[i][1] + (P[i + 1][1] - P[i][1]) * k]; } r -= d[i]; } return P[0]; },
    ligne: P => P.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(''),
    /* Plus court chemin dans un graphe ; morts : ensemble de points hors service. */
    chemin(liens, de, a, morts = new Set()) { if (morts.has(de) || morts.has(a)) return null; const av = new Map([[de, null]]), q = [de]; while (q.length) { const n = q.shift(); if (n === a) { const c = []; for (let x = a; x !== null; x = av.get(x)) c.unshift(x); return c; } for (const [u, v] of liens) { const w = u === n ? v : v === n ? u : null; if (w !== null && !av.has(w) && !morts.has(w)) { av.set(w, n); q.push(w); } } } return null; },
    hasard: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
    num: n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f'),
  };

  /* Réussites gardées (meilleur score) pour les projets de chapitre : cle = « chapitre:quoi ». */
  RX.defi = (cle, val) => { if (!cle) return; const D = Object.assign({}, RX.prefs.get('defis', {})); if (!(cle in D) || val > D[cle]) { D[cle] = val; RX.prefs.set('defis', D); } };

  /* Questions : on peut se tromper, l'explication vient ensuite, et on retente. */
  let nq = 0;
  RX.quiz = function (e, Q, cle) {
    e.classList.add('qz'); let justes = 0, faits = 0; const id = 'qz' + (++nq) + '-', fin = el('p', { class: 'qz-f', role: 'status', hidden: true }), encore = el('button', { type: 'button', class: 'btn', hidden: true, onclick: () => { RX.quiz(e, Q, cle); e.querySelector('.qz-r').focus(); } }, RX.t('Recommencer les questions'));
    RX.mettre(e, el('h3', {}, RX.t('Vérifiez que c’est clair')), Q.map((q, i) => { let rate = false, clos = false; const exp = el('p', { class: 'qz-e', role: 'status', hidden: true }), b = q.r.map(([t, ok]) => el('button', { type: 'button', class: 'qz-r', onclick: ev => { if (clos) return; const x = ev.currentTarget; if (ok) { clos = true; x.classList.add('juste'); b.forEach(y => { if (y !== x) y.disabled = true; }); exp.className = 'qz-e bon'; exp.innerHTML = RX.t('<b>Oui.</b> ') + q.e; faits++; if (!rate) justes++; if (faits === Q.length) { RX.defi(cle, justes); encore.hidden = justes === Q.length; fin.hidden = false; fin.textContent = justes === Q.length ? RX.t('Tout juste du premier coup. Vous pouvez passer à la suite.') : RX.t('{j} sur {n} du premier coup.', { j: justes, n: Q.length }) + ' ' + (justes * 2 < Q.length ? RX.t('Relire le chapitre à froid vous ferait gagner du temps pour la suite.') : RX.t('Relisez seulement ce qui vous a fait hésiter.')); } } else { rate = true; x.classList.add('faux'); x.disabled = true; exp.className = 'qz-e mal'; exp.innerHTML = RX.t('<b>Non.</b> Essayez encore.'); } exp.hidden = false; } }, el('span', { html: t }))); return el('div', { class: 'qz-q', role: 'group', 'aria-labelledby': id + i }, el('p', { class: 'qz-t', id: id + i, html: q.q }), el('div', { class: 'qz-l' }, b), exp); }), fin, encore);
  };
})();

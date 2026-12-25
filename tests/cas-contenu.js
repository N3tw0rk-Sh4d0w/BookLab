/* Le livre : tout ce qu'il cite doit exister et fonctionner (après outils/construire.py). */
(function () {
  (0, eval)(lire('web/js/livre/contenu.js')); const CH = RX.LIVRE.parties.flatMap(p => p.chapitres).filter(c => !c.avenir), src = ['couches', 'cables', 'adresses', 'services', 'modernes'].map(f => lire(`web/js/livre/anims-${f}.js`)).join('\n'), ids = new Set(CH.map(c => c.id)), css = lire('web/css/livre.css');
  const tous = (h, re) => [...h.matchAll(re)].map(m => m[1]);
  for (const c of CH) {
    test(`Livre ${c.n} ${c.id} : animations, TP et réseaux existent`, () => {
      for (const a of tous(c.html, /data-anim="(\w+)"/g)) vrai(src.includes(`A.${a} = `), 'animation absente : ' + a); for (const t of tous(c.html, /data-tp="([\w-]+)"/g)) vrai(RX.TP[t], 'TP absent : ' + t); for (const t of tous(c.html, /data-labo="(\w+)"/g)) vrai(RX.TOPOS[t], 'réseau absent : ' + t); for (const m of c.html.matchAll(/data-labo="(\w+)"[^>]*data-node="([\w-]+)"/g)) vrai(RX.construire(m[1], {}).noeuds.get(m[2]), 'machine absente : ' + m[2]);
      for (const l of tous(c.html, /href="#([^"]*)"/g)) { const [, v, a, s] = l.split('/'); vrai(v === 'tp' ? !a || RX.TP[a] : v === 'labo' ? !a || RX.TOPOS[a] || a === 'atelier' : v === 'livre' && ids.has(a), 'lien mort : #' + l); if (s) vrai(CH.find(x => x.id === a).html.includes(`id="${s}"`), 'ancre morte : #' + l); }
      pasdans(c.html.replace(/<pre>.*?<\/pre>|<code>.*?<\/code>|<script.*?<\/script>/gs, ''), '**'); pasdans(c.html, '[[img');
    });
    test(`Livre ${c.n} ${c.id} : le projet du chapitre tient debout`, () => {
      const p = c.projet; vrai(p, 'pas de @projet'); const att = k => (c.html.match(new RegExp(`data-projet[^>]*data-${k}="([^"]*)"`)) || [])[1];
      vrai(att('titre'), 'projet sans titre'); vrai(att('chap') === c.id, 'data-chap');
      if (p.questions) { const n = +(c.html.match(/data-quiz [^>]*data-n="(\d+)"/) || [])[1]; vrai(n >= +p.questions, `quiz trop court : ${n} < ${p.questions}`); vrai(n >= 4 || c.n < 2, 'moins de 4 questions'); }
      for (const t of (p.tp || '').split(',').filter(Boolean)) vrai(RX.TP[t], 'TP du projet absent : ' + t);
      for (const d of (p.defis || '').split(',').filter(Boolean)) { const [a, k] = d.split(':'); vrai(c.html.includes(`data-anim="${a}"`), 'exercice du projet absent du chapitre : ' + a); vrai(+k > 0, 'seuil ' + d); vrai(lire('web/js/livre/projet.js').includes(a + ': n =>'), 'libellé du défi ' + a); vrai(/RX\.defi\(d && d\.cle/.test(src.slice(src.indexOf(`A.${a} = `)).split(/\n  A\.\w+ = /)[0]), 'le défi ' + a + ' n\'enregistre rien'); }
      vrai(p.questions || p.tp || p.defis, 'projet vide');
    });
    (c.labos || []).forEach(([topo, cmds, op], i) => test(`Livre ${c.n} ${c.id} : commandes du laboratoire ${i + 1} (${topo})`, () => { const s = RX.construire(topo, op ? Object.fromEntries(op.split(',').map(k => [k, true])) : {}); for (const [n, cmd] of cmds) { vrai(s.noeuds.get(n), `machine absente : ${n} dans ${topo}`); const h = s.noeuds.get(n); let r = ''; if (h.type === 'switch') { const k = new RX.Console(h); k.ecrit = x => { r += x; }; k.lancer(cmd); } else r = ex(s, n, cmd); vrai(!/command not found|Unrecognized|n'est pas reconnu|(^|\n)\s*usage:|invalid option/i.test(r), `${n}: ${cmd}\n${r}`); } }));
  }
  test('Livre : chaque réseau du sommaire a un titre', () => { for (const k in RX.TOPOS) vrai(RX.TOPOS[k].titre, k); });
})();
/* Le programme : chaque séance a son identifiant unique, sa durée et ses objectifs. */
test('Programme : niveaux et séances bien formés', () => {
  const T = RX.LIVRE.parties.flatMap(p => p.chapitres), ids = new Set(T.map(c => c.id)); vrai(ids.size === T.length, 'identifiants de séance en double');
  for (const c of T) { vrai(c.duree && /\d+\s*(min|h)/.test(c.duree), 'durée manquante : ' + c.id); vrai(c.objectifs && c.objectifs.length >= 2, 'objectifs manquants : ' + c.id); }
  vrai(RX.LIVRE.parties.every((p, i) => p.n === i && p.desc), 'niveaux numérotés de 0 et décrits');
});

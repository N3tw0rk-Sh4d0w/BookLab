/* Les langues : l'interface (web/js/langues/*.js) et le livre traduit (contenu/<code>/ -> web/js/livre/contenu-<code>.js).
   Une traduction peut manquer (le français s'affiche alors), mais celle qui existe doit tenir debout. */
(function () {
  const LG = ['en', 'zh'];
  for (const l of LG) (0, eval)(lire(`web/js/langues/${l}.js`));
  if (!RX.LIVRES || !RX.LIVRES.fr) (0, eval)(lire('web/js/livre/contenu.js'));
  for (const l of LG) (0, eval)(lire(`web/js/livre/contenu-${l}.js`));
  const FR = RX.LIVRES.fr, chap = L => Object.fromEntries(L.parties.flatMap(p => p.chapitres).map(c => [c.id, c]));

  test('langues : RX.t remplace les variables et accorde le pluriel', () => {
    vrai(RX.t('Séance {n}', { n: 3 }) === 'Séance 3');
    vrai(RX.t('{n} {n:séance terminée|séances terminées}', { n: 1 }) === '1 séance terminée');
    vrai(RX.t('{n} {n:séance terminée|séances terminées}', { n: 2 }) === '2 séances terminées');
    vrai(RX.t('{n} {n:séance terminée|séances terminées}', { n: 0 }) === '0 séance terminée', 'en français, 0 est au singulier');
    vrai(RX.t('texte sans traduction') === 'texte sans traduction');
  });

  test('langues : chaque traduction de l\'interface garde les variables de son texte français', () => {
    for (const l of LG) for (const [k, v] of Object.entries(RX.TRAD[l])) {
      if (!v) continue; const vars = s => new Set([...s.matchAll(/\{(\w+)(?::[^{}]*)?\}/g)].map(m => m[1])), a = vars(k), b = vars(v);
      for (const x of b) vrai(a.has(x), `${l} : {${x}} inconnu dans « ${k} »`);
      for (const x of a) vrai(b.has(x), `${l} : {${x}} oublié dans la traduction de « ${k} »`);
      vrai(/<b>/.test(k) === /<b>/.test(v), `${l} : balises différentes pour « ${k} »`);
    }
  });

  test('langues : le livre traduit a les mêmes séances, ancres et activités que le français', () => {
    const F = chap(FR);
    for (const l of LG) {
      const L = RX.LIVRES[l], C = chap(L);
      vrai(L.parties.length === FR.parties.length, `${l} : nombre de niveaux`);
      vrai(Object.keys(C).join() === Object.keys(F).join(), `${l} : séances différentes du français`);
      for (const [id, c] of Object.entries(C)) {
        const f = F[id]; if (f.avenir) continue;
        vrai(!c.avenir, `${l} : ${id} manque`);
        vrai(c.minutes === f.minutes, `${l} : durée de ${id}`);
        if (c.vo) continue;
        const ancres = h => [...h.matchAll(/<h[2-4] id="([^"]+)"/g)].map(m => m[1]).join();
        vrai(ancres(c.html) === ancres(f.html), `${l} : ${id}, les titres ne suivent pas ceux du français`);
        vrai(c.sections.map(s => s.id).join() === f.sections.map(s => s.id).join(), `${l} : ${id}, sections`);
        /* les mêmes activités, au même endroit dans l'ordre : labos (réseau, commandes), animations, TP, quiz, projet */
        const act = h => [...h.matchAll(/data-(labo|anim|tp|quiz|projet)(?:="([^"]*)")?/g)].map(m => m[1] + ':' + (m[1] === 'quiz' || m[1] === 'projet' ? '' : m[2])).join(' ');
        vrai(act(c.html) === act(f.html), `${l} : ${id}, activités différentes du français\n${act(c.html)}\n${act(f.html)}`);
        const cmds = c2 => (c2.labos || []).map(([r, cm]) => r + '|' + cm.map(x => x[0] + ':' + x[1]).join(';')).join('\n');
        vrai(cmds(c) === cmds(f), `${l} : ${id}, les commandes des labos doivent rester les mêmes (seules les explications se traduisent)`);
        const nq = h => (h.match(/data-n="(\d+)"/) || [])[1];
        vrai(nq(c.html) === nq(f.html), `${l} : ${id}, nombre de questions du quiz`);
        const photos = h => [...h.matchAll(/src="img\/([\w-]+)\./g)].map(m => m[1]).join();
        vrai(photos(c.html) === photos(f.html), `${l} : ${id}, photos`);
      }
      const g = L.glossaire; if (!g.vo) vrai(g.termes.map(x => x.id).sort().join() === FR.glossaire.termes.map(x => x.id).sort().join(), `${l} : glossaire`);
    }
  });
})();

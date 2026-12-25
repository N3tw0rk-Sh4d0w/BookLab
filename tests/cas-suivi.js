/* La progression réelle (livre/suivi.js) : faire défiler ne suffit pas, la séance n'est terminée qu'une fois lue
   ET ses activités faites ; remise à zéro d'une séance ou de tout ; transfert vers un autre appareil (progression.js). */
(function () {
  if (!RX.LIVRE) (0, eval)(lire('web/js/livre/contenu.js'));
  const d = {}, P0 = RX.prefs; RX.prefs = { get: (k, v) => k in d ? d[k] : v, set: (k, v) => { d[k] = v; }, sur: () => () => {} };
  const vider = () => { for (const k in d) delete d[k]; };
  (0, eval)(lire('web/js/livre/suivi.js')); (0, eval)(lire('web/js/livre/progression.js'));
  const S = RX.suivi, c = S.seances().find(x => x.id === 'couche1'), A = S.activites(c);
  const toutLire = () => S.noterLecture(c.id, Object.fromEntries(c.mots.map(([k, m]) => [k, S.requis(m)])));
  const toutFaire = () => { for (const a of A) { if (a.type === 'labo') a.cmds.forEach(([n, cmd]) => S.commande(a.k, n, '  ' + cmd + ' ')); if (a.type === 'quiz') d.defis = Object.assign({}, d.defis, { [a.cle]: 0 }); if (a.type === 'tp') d.tp = Object.assign({}, d.tp, { [a.id]: 1 }); if (a.type === 'projet') d.projets = { [c.id]: 1 }; } S.synchro(); };
  test('Suivi : une séance a des activités (labos, quiz, projet)', () => { vrai(A.some(a => a.type === 'labo') && A.some(a => a.type === 'quiz') && A.some(a => a.type === 'projet'), JSON.stringify(A.map(a => a.type))); vrai(c.mots.length > 3, 'sections'); });
  test('Suivi : rien de fait, 0 %', () => { vider(); const E = S.etat(c); vrai(E.pct === 0 && !E.fini && !E.commencee, JSON.stringify(E)); });
  test('Suivi : une section survolée trop vite ne compte pas', () => { vider(); const [k, m] = c.mots.find(x => x[1] > 100); S.noterLecture(c.id, { [k]: 1 }); const E = S.etat(c); vrai(E.lecture < .05 && E.reste.includes(k), 'lecture ' + E.lecture); });
  test('Suivi : tout lire sans rien faire, 50 % et pas terminée', () => { vider(); toutLire(); const E = S.etat(c); vrai(E.lecture === 1 && E.pct === 50 && !E.fini && !d.lus?.[c.id], JSON.stringify([E.lecture, E.pct])); });
  test('Suivi : tout faire sans lire, pas terminée non plus', () => { vider(); toutFaire(); const E = S.etat(c); vrai(E.faites === A.length && E.pct === 50 && !E.fini, E.pct); });
  test('Suivi : un labo n\'est fait que si toutes ses commandes ont été lancées', () => { vider(); const a = A.find(x => x.type === 'labo' && x.cmds.length > 1); S.commande(a.k, a.cmds[0][0], a.cmds[0][1]); vrai(!S.etat(c).activites.find(x => x.k === a.k).ok, 'une seule commande'); S.commande(a.k, 'personne', a.cmds[1][1]); vrai(!S.etat(c).activites.find(x => x.k === a.k).ok, 'mauvaise machine'); a.cmds.forEach(([n, cmd]) => S.commande(a.k, n, cmd)); vrai(S.etat(c).activites.find(x => x.k === a.k).ok, 'toutes'); });
  test('Suivi : tout lu et tout fait, 100 % et terminée', () => { vider(); toutLire(); toutFaire(); const E = S.etat(c); vrai(E.pct === 100 && E.fini && d.lus[c.id], E.pct); });
  test('Suivi : remettre une séance à zéro', () => { vider(); toutLire(); toutFaire(); const autre = S.seances().find(x => x.id === 'maison'); S.noterLecture(autre.id, { [autre.mots[1][0]]: 9 }); S.raz([c.id]); const E = S.etat(c); vrai(E.pct === 0 && !d.lus[c.id] && !Object.keys(d.labos).some(k => k.startsWith(c.id + '#')), 'séance'); vrai(S.etat(autre).commencee, 'les autres séances restent'); });
  test('Suivi : tout remettre à zéro', () => { vider(); toutLire(); toutFaire(); d.theme = 'sombre'; S.razTout(); vrai(S.etat(c).pct === 0 && !Object.keys(d.lus).length && d.theme === 'sombre', 'tout'); });
  test('Suivi : la progression voyage (lecture et labos compris)', () => { vider(); toutLire(); toutFaire(); const e = JSON.parse(JSON.stringify(RX.progression.etat())); vrai(e.e[c.id] === true, 'lecture compacte'); S.razTout(); const n = RX.progression.fusionner(e); vrai(S.etat(c).fini && n.lus === 1, JSON.stringify(n)); });
  RX.prefs = P0;
})();

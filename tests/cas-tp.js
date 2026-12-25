/* Chaque TP est joué avec sa propre solution : l'étape doit être fausse avant, vraie après. */
for (const id in RX.TP) test('TP ' + id, () => {
  const T = RX.TP[id], s = RX.construire(T.topo, T.opt || {}); if (T.casse) T.casse(s); const c = new RX.ContexteTP(s); s.ecoute = e => c.note(e); const sh = {};
  T.etapes.forEach((E, i) => {
    c.raz(); vrai(!E.ok(c), `étape ${i + 1} déjà validée avant d'agir`); let t = '';
    for (const x of E.sol) if (x[0] === '!attendre') s.courir(x[1]); else RX.solutionTP(s, x, (n, cmd, ent, mode) => { const h = s.noeuds.get(n); if (h.type === 'switch') { (sh[n] = sh[n] || new RX.Console(h)).lancer(cmd); return; } const k = mode === 'fond' ? new RX.Shell(h) : (sh[n] = sh[n] || new RX.Shell(h)); if (mode === 'fond') { k.ecrit = () => { }; k.lancer(cmd); s.courir(5); return; } if (mode === 'bref') { k.ecrit = () => { }; k.lancer(cmd); s.courir(60); return; } t += `\n[${n}] ${cmd}\n` + RX.executer(s, n, cmd, { sh: k, entree: ent }); });
    if (voir) print(t); vrai(E.ok(c), `étape ${i + 1} non validée par sa solution :${t}`);
  });
});

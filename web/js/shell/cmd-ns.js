/* ip netns, ip link add … type veth | bridge, ip link set … netns | master, et la commande bridge.
   Le modèle est dans net/netns.js ; ici, seulement la ligne de commande, avec les messages de la vraie. */
(() => {
  const RX = globalThis.RX, C = RX.cmd, U = RX.util, NS = RX.ns;
  const ip0 = C.ip;
  /* lancer une ligne de commande dans un autre espace, en partageant le terminal */
  const dans = function* (x, n, mots) {
    if (!mots.length) { x.err('No command specified\n'); return 1; }
    if (/^(ba|z|da)?sh$/.test(mots[0]) && mots.length === 1) { x.err(`(un shell interactif dans l'espace n'est pas simulé : tapez plutôt ip netns exec ${n.nsNom} <commande>)\n`); return 1; }
    const ex = { k: 'ligne', prog: mots[0] === 'sudo' ? mots[1] : mots[0], cmd: mots.join(' '), node: n.id }, vider = () => { };
    const sh = new RX.Shell(n, { user: x.sh ? x.sh.user : 'root', ecrit: (s, e) => x.out(s, e || ex) }); if (x.sh) sh.cwd = x.sh.cwd;
    const p = sh.lancer(mots.map(m => /[\s'"$|;&<>]/.test(m) ? `'${m.replace(/'/g, `'\\''`)}'` : m).join(' ')); if (!p) { vider(true); return +sh.env['?'] || 0; }
    const r = yield p.attendre(); vider(true); return typeof r === 'number' ? r : +sh.env['?'] || 0;
  };
  C.ip = function (x) {
    const h = x.h, A = x.a.slice(1), racine = NS.hoteDe(h);
    /* ip -n rouge … : la même chose que ip netns exec rouge ip … */
    const kn = A.findIndex(w => w === '-n' || w === '-netns' || w === '--netns');
    if (kn >= 0) { const nom = A[kn + 1], n = NS.liste(racine).get(nom); if (!n) { x.err(`Cannot open network namespace "${nom}": No such file or directory\n`); return 255; } return dans(x, n, ['ip', ...A.slice(0, kn), ...A.slice(kn + 2)]); }
    let i = 0; while (A[i] && A[i][0] === '-') i++; const ob = A[i] || '', g = A.slice(i + 1), act = g[0] || '';
    if (ob === 'netns') {
      const L = NS.liste(racine);
      if (!act || /^l(i(st?)?|s)?$/.test(act) || act === 'show') { for (const [nom, n] of [...L].reverse()) { const lie = [...n.ifs.values()].some(f => f.veth); x.ln(lie ? `${nom} (id: ${[...L.keys()].indexOf(nom)})` : nom); } return 0; }
      const nom = g[1];
      if (act === 'add') { if (!nom) { x.err('Usage: ip netns add NAME\n'); return 255; } if (!NS.creer(racine, nom)) { x.err(`Cannot create namespace file "/run/netns/${nom}": File exists\n`); return 1; } return 0; }
      if (/^del(ete)?$/.test(act)) { if (!NS.detruire(racine, nom)) { x.err(`Cannot remove namespace file "/run/netns/${nom}": No such file or directory\n`); return 1; } return 0; }
      if (act === 'exec') { const n = L.get(nom); if (!n) { x.err(`Cannot open network namespace "${nom}": No such file or directory\n`); return 255; } return dans(x, n, g.slice(2)); }
      if (act === 'identify') { if (h.nsNom) x.ln(h.nsNom); return 0; }
      x.err(`Command "${act}" is unknown, try "ip netns help".\n`); return 255;
    }
    if (ob && 'link'.startsWith(ob)) {
      const v = k => { const j = g.indexOf(k); return j >= 0 ? g[j + 1] : null; };
      if (act === 'add' && (g.includes('veth') || g.includes('bridge'))) {
        const nom = g[1] === 'name' || g[1] === 'dev' ? g[2] : g[1];
        if (g.includes('bridge')) { const e = NS.pont(h, nom); if (e) { x.err(e + '\n'); return 2; } return 0; }
        const jp = g.indexOf('peer'), pg = jp >= 0 ? g.slice(jp + 1) : [], pair = pg[0] === 'name' ? pg[1] : pg[0];
        if (!nom || !pair) { x.err('Usage: ip link add veth0 type veth peer name veth1\n'); return 255; }
        const pn = pg.indexOf('netns'), cible = pn >= 0 ? NS.liste(racine).get(pg[pn + 1]) : null; if (pn >= 0 && !cible) { x.err(`Cannot open network namespace "${pg[pn + 1]}": No such file or directory\n`); return 2; }
        const e = NS.veth(h, nom, pair, cible); if (e) { x.err(e + '\n'); return 2; }
        return 0;
      }
      if (/^del(ete)?$/.test(act)) { const nom = g[1] === 'dev' ? g[2] : g[1], f = h.ifs.get(nom); if (f && f.veth) { const q = NS.pair(h, f); NS.retirerIf(h, nom); if (q) NS.retirerIf(q.n, q.i); NS.redessiner(h.sim); return 0; } if (f && f.pont) { NS.detruirePont(h, nom); return 0; } }
      if (act === 'set') {
        const r = g.slice(1).filter(w => w !== 'dev'), nom = r[0], f = h.ifs.get(nom), reste = [nom]; if (!f) return ip0(x);
        for (let k = 1; k < r.length; k++) {
          if (r[k] === 'netns') { const cible = r[++k], n = /^\d+$/.test(cible) ? null : NS.liste(racine).get(cible); if (!n) { x.err(`Cannot open network namespace "${cible}": No such file or directory\n`); return 2; } const e = NS.deplacer(h, nom, n); if (e) { x.err(e + '\n'); return 2; } continue; }
          if (r[k] === 'master') { const e = NS.maitre(h, nom, r[++k]); if (e) { x.err(e + '\n'); return 2; } continue; }
          if (r[k] === 'nomaster') { NS.sansMaitre(h, nom); continue; }
          if (r[k] === 'name') { const e = NS.renommer(h, nom, r[++k]); if (e) { x.err(e + '\n'); return 2; } reste[0] = r[k]; continue; }
          reste.push(r[k]);
        }
        if (reste.length > 1 && h.ifs.has(nom)) return ip0(Object.assign({}, x, { a: ['ip', 'link', 'set', 'dev', ...reste] })); return 0;
      }
    }
    return ip0(x);
  };

  /* bridge link | bridge fdb : les ports d'un pont, et ce qu'il a appris */
  C.bridge = x => {
    const h = x.h, a = x.a.slice(1).filter(w => w[0] !== '-'), ob = a[0] || 'link', idx = [...h.ifs.keys()];
    if ('link'.startsWith(ob)) { for (const f of h.ifs.values()) if (f.master) { const ok = h.lienOk(f) && f.up, q = f.veth && NS.pair(h, f); x.ln(`${idx.indexOf(f.nom) + 1}: ${f.nom}${q ? '@if' + ([...q.n.ifs.keys()].indexOf(q.i) + 1) : ''}: <${f.up && !ok ? 'NO-CARRIER,' : ''}BROADCAST,MULTICAST${f.up ? ',UP' : ''}${ok ? ',LOWER_UP' : ''}> mtu ${f.mtu} master ${f.master} state ${ok ? 'forwarding' : 'disabled'} priority 32 cost 2 `); } return 0; }
    if ('fdb'.startsWith(ob)) {
      for (const b of h.ifs.values()) if (b.pont) { const sw = h.sim.noeuds.get(b.pont); if (!sw) continue; const port = p => { for (const f of h.ifs.values()) if (f.master === b.nom && f.port === p) return f.nom; return p === 'p1' ? b.nom : null; };
        for (const f of h.ifs.values()) if (f.master === b.nom) x.ln(`${f.mac} dev ${f.nom} vlan 1 master ${b.nom} permanent`);
        for (const [k, e] of sw.cam) { const mac = k.split('|').pop(), d = port(e.port); if (d && d !== b.nom) x.ln(`${mac} dev ${d} master ${b.nom} `); } }
      return 0;
    }
    x.err(`Object "${ob}" is unknown, try "bridge help".\n`); return 255;
  };
})();

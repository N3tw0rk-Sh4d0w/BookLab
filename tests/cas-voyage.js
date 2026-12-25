/* Le voyage en 3D : chaque commande proposée dans les labos doit se raconter de bout en bout, sans trou ni texte cassé.
   (La mise en scène 3D elle-même demande un navigateur ; ici, on vérifie le récit.) */
(function () {
  const essais = []; for (const [t, L] of Object.entries(RX.ESSAIS || {})) for (const [n, c] of L) essais.push([t, n, c]);
  test('voyage : des commandes à raconter', () => vrai(essais.length > 40, 'seulement ' + essais.length + ' essais'));
  const VUES = new Set(['etage', 'composant', 'cable', 'signal']), MAUVAIS = /undefined|NaN|\[object|null\b/;
  /* Pour qui débute : ces noms techniques n'ont leur place que dans « Pour les curieux ». */
  const JARGON = /\b(DMA|qdisc|PID|ASIC|PHY|OFDM|CSMA|MLT-3|PAM-5|4B5B|1000BASE-T|100BASE-TX|AF_PACKET|Netlink|Netfilter|fork|exec|syscall|IRQ|NAPI|socket|recvmsg|sendto|recv|CRC|FCS|BSSID|CCMP|MIC|CAM|SIFS|TX ring|802\.11)\b|\w+\(\)/;
  for (const [t, n, c] of essais) test(`voyage : ${t} / ${c}`, () => {
    if (!RX.TOPOS[t]) return; const sim = RX.construire(t), d = sim.ji, h = sim.noeuds.get(n); RX.executer(sim, n, c, { max: 120000, tty: true, sh: h && h.type === 'switch' ? new RX.Console(h) : undefined });
    const V = RX.voyage.construire(sim, d); if (!V && sim.journal[0].i > d) return; /* une tempête a déjà effacé le début du journal */ vrai(V, 'pas de voyage');
    vrai(V.plans.length >= 2, 'trop court');
    vrai(V.plans[V.plans.length - 1].cle === 'sortie', 'pas de fin');
    vrai(V.phases[0].k === 'cmd', 'pas de départ');
    for (const p of V.plans) {
      vrai(p.titre && p.titre.length > 3, `plan ${p.n} sans titre`);
      vrai(!MAUVAIS.test(p.titre + ' ' + (p.texte || '')), `plan ${p.n} : ${p.titre} / ${p.texte}`);
      vrai(VUES.has(p.vue.type), `plan ${p.n} : vue ${p.vue.type}`);
      const jg = (p.titre + ' ' + (p.texte || '')).match(JARGON); vrai(!jg, jg && `plan ${p.n} : mot technique « ${jg[0]} » dans « ${p.titre} » : ${p.texte}`);
      vrai(sim.noeuds.has(p.node), `plan ${p.n} : machine ${p.node}`);
      if (p.vue.type === 'cable') vrai(p.vue.liens.length && p.vue.liens.every(l => sim.liens.has(l)), `plan ${p.n} : câble inconnu`);
      if (p.couches) for (const e of p.couches) vrai(e.t && e.L, `plan ${p.n} : enveloppe sans nom`);
    }
    /* Les terminaux : chaque ligne rattachée à un plan qui existe, dans l'ordre où elles s'affichent. */
    for (const [nom, L] of [['départ', V.ecran], ['en face', V.dest ? V.dest.lignes : []]]) { let m = 0; for (const l of L) { vrai(Number.isInteger(l.n) && l.n >= m && l.n < V.plans.length, `terminal ${nom} : ligne mal placée (${l.n}) : ${l.txt}`); vrai(!/undefined|NaN|\[object/.test(l.txt), `terminal ${nom} : ${l.txt}`); m = l.n; } }
    if (V.dest) vrai(V.dest.id !== V.origine && sim.noeuds.has(V.dest.id), 'en face : ' + V.dest.id);
    /* Un message qui sort de la machine : on doit le voir partir sur le support et arriver. */
    if (V.plans.some(p => /^trame/.test(p.cle))) vrai(V.plans.some(p => p.vue.type === 'cable') || V.plans.some(p => p.fin), 'une trame faite, mais rien sur le support');
  });
  test('voyage : ping raconté en entier', () => {
    const sim = RX.construire('deux'), d = sim.ji; RX.executer(sim, 'koffi', 'ping -c 1 192.168.0.2'); const V = RX.voyage.construire(sim, d), T = V.plans.map(p => p.titre).join('\n');
    dans(T, 'Vous tapez la commande', 'Le programme ping démarre', 'ping passe la main au noyau', 'L\'enveloppe IP', 'La carte réseau prépare le départ', 'Le signal redevient des bits', 'La carte réveille le processeur', 'sans réveiller aucun programme', 'La réponse revient à ping');
    vrai(V.phases.map(p => p.k).join() === 'cmd,q,arp,r,sortie', V.phases.map(p => p.k).join());
    /* L'en-tête IP n'apparaît qu'une fois écrit ; la trame Ethernet seulement après. */
    const i = V.plans.findIndex(p => p.titre === 'L\'enveloppe IP'), av = V.plans[i - 1];
    vrai(!av.couches.some(c => c.k === 'ip') && V.plans[i].couches.some(c => c.k === 'ip') && !V.plans[i].couches.some(c => c.k === 'eth'), 'ordre des enveloppes');
  });
  test('voyage : le Wi-Fi a sa propre enveloppe dans l\'air', () => {
    const sim = RX.construire('wifi'), d = sim.ji; RX.executer(sim, 'sena', 'dhclient wlan0', { max: 120000 }); const V = RX.voyage.construire(sim, d), C = V.plans.map(p => p.cle);
    vrai(C.includes('carte-air') && C.includes('entree-borne'), C.join());
    const p = V.plans.find(q => q.cle === 'carte-air'); vrai(p.couches.some(c => c.k === 'wifi') && !p.couches.some(c => c.k === 'eth'), 'enveloppe Wi-Fi');
    const tx = sim.journal.find(e => e.k === 'tx' && e.i > d && sim.liens.get(e.lien).type === 'wifi'), r = RX.radio(sim, tx);
    vrai(r && RX.codec.crcOk(r.b) && r.b[0] === 0x88 && r.protege, 'trame 802.11');
    const D = RX.codec.dissequerRadio(r.b); vrai(D.couches[0].id === 'wlan' && D.couches.some(c => c.id === 'ccmp'), 'dissection');
  });
  test('voyage : les terminaux suivent le voyage (le TTL baissé par le routeur se lit à l\'écran)', () => {
    const sim = RX.construire('routageok'), d = sim.ji; RX.executer(sim, 'debian01', 'ping -c 1 192.168.11.1', { tty: true }); const V = RX.voyage.construire(sim, d), P = V.plans;
    const tete = V.ecran.find(l => /^PING /.test(l.txt)), rep = V.ecran.find(l => /ttl=63/.test(l.txt)), tampon = P.find(p => p.effet === 'tampon' && /64 → 63/.test(p.tampon || ''));
    vrai(tete && rep && tampon, 'lignes ou tampon manquants : ' + V.ecran.map(l => l.txt).join(''));
    vrai(tete.n < tampon.n && tampon.n < rep.n, `ordre : en-tête ${tete.n}, routeur ${tampon.n}, réponse ${rep.n}`);
    dans(P[rep.n].titre, 'La réponse revient à ping');
    vrai(RX.pourquoi.sait(rep.ex, rep.txt.trim(), sim), 'la ligne de réponse doit s\'expliquer');
    vrai(V.dest && V.dest.mode === 'capture' && P.find(p => p.node === V.dest.id), 'en face : ' + JSON.stringify(V.dest && V.dest.id));
    const q = V.dest.lignes.find(l => /echo request/.test(l.txt)), r = V.dest.lignes.find(l => /echo reply/.test(l.txt));
    vrai(q && r && P[q.n].node === V.dest.id && q.n < r.n && r.n < rep.n, 'capture en face : ' + V.dest.lignes.map(l => l.n + ' ' + l.txt).join(''));
  });
  test('voyage : l\'essentiel garde les moments clés d\'un long voyage', () => {
    const sim = RX.construire('maison'), d = sim.ji; RX.executer(sim, 'moi', 'curl http://www.reseau.fr/', { tty: true }); const V = RX.voyage.construire(sim, d), P = V.plans, E = V.essentiel;
    vrai(P.length > 300 && Array.isArray(E), 'plans : ' + P.length);
    vrai(E.every((n, i) => Number.isInteger(n) && n >= 0 && n < P.length && (!i || n > E[i - 1])), 'liste triée, sans doublon');
    const oblige = new Set([0, P.length - 1, ...V.phases.map(ph => ph.plan), ...V.ecran.filter(l => String(l.txt).trim()).map(l => l.n)]);
    for (const n of oblige) vrai(E.includes(n), 'plan obligatoire oublié : ' + n + ' ' + (P[n] && P[n].titre));
    vrai(E.length <= Math.max(40, oblige.size) && E.length * 5 < P.length, 'trop long : ' + E.length + ' / ' + P.length);
    vrai(E.some(n => P[n].node === V.dest.id), 'l\'arrivée chez le serveur doit en faire partie');
  });
  test('voyage : une commande qui reste dans la machine', () => { const sim = RX.construire('deux'), d = sim.ji; RX.executer(sim, 'koffi', 'ip route'); const V = RX.voyage.construire(sim, d); dans(V.plans.map(p => p.titre).join('\n'), 'interroge le noyau', 'la table de routage'); });
})();

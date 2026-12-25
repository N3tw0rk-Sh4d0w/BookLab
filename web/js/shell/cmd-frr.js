/* vtysh : la console de FRRouting, la suite de routage des routeurs Linux (OSPF, BGP…). Elle imite celle des routeurs Cisco.
   « vtysh » seul ouvre la console (invite « routeur# ») ; « vtysh -c 'show ip route' » lance une commande d'un coup,
   et plusieurs -c s'enchaînent, configuration comprise. */
(function () {
  'use strict';
  const RX = globalThis.RX, C = RX.cmd, U = RX.util, IP = RX.ip;
  const DAEMONS = '# Les démons de FRRouting à lancer. Mettez yes pour activer un protocole, puis : systemctl restart frr\nzebra=yes\nbgpd=no\nospfd=yes\nospf6d=no\nripd=no\nisisd=no\n';
  RX.PAQUETS.frr = h => { if (!h.fs.existe('/etc/frr/daemons')) h.fs.poser('/etc/frr/daemons', DAEMONS.replace('ospfd=yes', h.def && (h.def.ospf || h.def.frr === 'ospf') ? 'ospfd=yes' : 'ospfd=no')); if (!h.fs.existe('/etc/frr/frr.conf')) h.fs.poser('/etc/frr/frr.conf', `frr version 10.2\nfrr defaults traditional\nhostname ${(h.fs.lire('/etc/hostname') || h.id).trim()}\n!\nend\n`); };
  const ospfdLance = h => /^ospfd=yes/m.test(h.fs.lire('/etc/frr/daemons') || '');
  const nomH = h => (h.fs.lire('/etc/hostname') || h.id).trim();
  const duree = ms => { ms = Math.max(0, ms); const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  const court = ms => { const s = Math.max(0, ms) / 1000; return s >= 60 ? `${Math.floor(s / 60)}m${String(Math.floor(s % 60)).padStart(2, '0')}s` : `${s.toFixed(3)}s`; };
  const aire = a => /^\d+$/.test(a) ? IP.s(+a) : a;
  const SUFFIXE = { exec: '#', config: '(config)#', router: '(config-router)#', if: '(config-if)#' };
  RX.inviteVty = sh => `${nomH(sh.h)}${SUFFIXE[sh.vty.mode] || '#'} `;

  /* Une ligne de console, dans l'état v ({ mode, ifn }). Rend false si la console doit se fermer. */
  function ligne(x, v, t, ex) {
    const h = x.h, a = t.trim().split(/\s+/), mot = (i, ...L) => a[i] && L.some(l => l.startsWith(a[i].toLowerCase()) && a[i].length >= (i ? 1 : 2));
    const dire = s => { for (const l of String(s).split('\n')) x.ln(l, ex); }, inconnu = () => dire(`% Unknown command: ${t.trim()}`);
    if (!a[0] || a[0].startsWith('!')) return true;
    if (mot(0, 'do') && v.mode !== 'exec') return ligne(x, Object.assign({}, v, { mode: 'exec' }), a.slice(1).join(' '), ex);
    if (mot(0, 'exit', 'quit')) { if (v.mode === 'exec') return false; v.mode = v.mode === 'config' ? 'exec' : 'config'; return true; }
    if (mot(0, 'end')) { v.mode = 'exec'; return true; }
    if (v.mode === 'exec') {
      if (mot(0, 'configure') && (!a[1] || mot(1, 'terminal'))) { v.mode = 'config'; return true; }
      if (mot(0, 'write') || (mot(0, 'copy') && mot(1, 'running-config'))) { const o = h.ospf; h.fs.poser('/etc/frr/frr.conf', (o ? o.config() : `frr version 10.2\nhostname ${nomH(h)}\n!\nend`) + '\n'); dire('Note: this version of vtysh never writes vtysh.conf\nBuilding Configuration...\nIntegrated configuration saved to /etc/frr/frr.conf\n[OK]'); return true; }
      if (mot(0, 'show')) return montrer(x, h, a.slice(1), dire, inconnu);
      inconnu(); return true;
    }
    if (v.mode === 'config') {
      if (mot(0, 'router') && mot(1, 'ospf')) { if (!ospfdLance(h)) { dire(`% Unknown command: ${t.trim()}`); dire('(le démon ospfd n\'est pas lancé : mettez ospfd=yes dans /etc/frr/daemons, puis systemctl restart frr)'); return true; } RX.ospfDe(h, true); v.mode = 'router'; return true; }
      if (mot(0, 'interface') && a[1]) { if (!h.ifs.has(a[1])) { dire(`% Interface ${a[1]} does not exist`); return true; } v.mode = 'if'; v.ifn = a[1]; return true; }
      if (mot(0, 'hostname') && a[1]) { h.fs.ecrire('/etc/hostname', a[1] + '\n'); return true; }
      if (mot(0, 'no') && mot(1, 'router') && mot(2, 'ospf')) { if (h.ospf) { h.ospf.arreter(); h.ospf = null; } return true; }
      inconnu(); return true;
    }
    if (v.mode === 'if') {
      if (mot(0, 'ip') && mot(1, 'ospf') && mot(2, 'cost')) { if (!(+a[3] >= 1 && +a[3] <= 65535)) { dire('% Command incomplete: ip ospf cost'); return true; } const o = RX.ospfDe(h, true); o.couts[v.ifn] = +a[3]; o.majLSA(); return true; }
      if (mot(0, 'no') && mot(1, 'ip') && mot(2, 'ospf') && mot(3, 'cost')) { if (h.ospf) { delete h.ospf.couts[v.ifn]; h.ospf.majLSA(); } return true; }
      inconnu(); return true;
    }
    if (v.mode === 'router') {
      const o = RX.ospfDe(h, true), non = mot(0, 'no'), b = non ? a.slice(1) : a, m2 = (i, ...L) => b[i] && L.some(l => l.startsWith(b[i].toLowerCase()) && b[i].length >= 2);
      if (m2(0, 'network')) { if (!b[1] || !m2(2, 'area') || !b[3]) { dire(`% Command incomplete: ${t.trim()}`); return true; } if (!/\/\d+$/.test(b[1]) || !IP.ok(b[1].split('/')[0])) { dire(`% Malformed prefix: ${b[1]}`); return true; } const [n, p] = b[1].split('/'), net = `${IP.net(n, +p)}/${p}`; /* comme FRR, on garde la partie réseau */ if (non) o.retirerReseau(net); else o.ajouterReseau(net, aire(b[3])); return true; }
      if (m2(0, 'ospf') && m2(1, 'router-id')) { if (non) o.ridFixe = null; else { if (!IP.ok(b[2] || '')) { dire('% Command incomplete: ospf router-id'); return true; } o.ridFixe = b[2]; } dire('For this router-id change to take effect, use "clear ip ospf process" command'); return true; }
      if (m2(0, 'passive-interface') && b[1]) { if (non) o.passifs.delete(b[1]); else o.passifs.add(b[1]); o._nettoyer(); o.majLSA(); return true; }
      if (m2(0, 'default-information') && m2(1, 'originate')) { o.orig = !non; o.majLSA(); return true; }
      inconnu(); return true;
    }
    return true;
  }

  function montrer(x, h, a, dire, inconnu) {
    const o = h.ospf, m = (i, ...L) => a[i] && L.some(l => l.startsWith(a[i].toLowerCase()) && a[i].length >= 2), now = x.sim.now;
    if (m(0, 'running-config')) { dire(`Building configuration...\n\nCurrent configuration:\n!\n${o ? o.config() : `frr version 10.2\nfrr defaults traditional\nhostname ${nomH(h)}\n!\nend`}`); return true; }
    if (m(0, 'ip') && m(1, 'route')) {
      const filtre = a[2] ? a[2].toLowerCase() : null, L = [], nets = h.adresses(4).filter(z => z.dev !== 'lo');
      for (const r of h.rt.filter(r => IP.v(r.dst) === 4 && r.proto !== 'ospf' && r.via)) L.push([`${r.dst}/${r.p}`, `K>* ${r.dst}/${r.p} [0/${r.metric || 0}] via ${r.via}, ${r.dev}, 00:10:00`, 'kernel']);
      for (const z of nets) { const k = `${IP.net(z.ip, z.p)}/${z.p}`, oo = o && o.adr(h.ifs.get(z.dev)) && o.reseaux.length; if (oo) L.push([k, `O   ${k} [110/${o.cout(h.ifs.get(z.dev))}] is directly connected, ${z.dev}, weight 1, ${duree(now - (o.dernierSpf || 0))}`, 'ospf']); L.push([k, `C>* ${k} is directly connected, ${z.dev}, 00:10:00`, 'connected']); L.push([`${z.ip}/32`, `L>* ${z.ip}/32 is directly connected, ${z.dev}, 00:10:00`, 'local']); }
      for (const r of h.rt.filter(r => r.proto === 'ospf')) { const k = `${r.dst}/${r.p}`; L.push([k, `O>* ${k} [110/${r.cout}] via ${r.via}, ${r.dev}, weight 1, ${duree(now - (o ? o.depuis.get(k) || 0 : 0))}`, 'ospf']); }
      const K = L.filter(l => !filtre || l[2] === filtre || (filtre === 'connected' && l[2] === 'local')).sort((p, q) => IP.n(p[0].split('/')[0]) - IP.n(q[0].split('/')[0]) || +p[0].split('/')[1] - +q[0].split('/')[1]);
      dire('Codes: K - kernel route, C - connected, L - local, S - static,\n       O - OSPF, B - BGP,\n       > - selected route, * - FIB route\n\nIPv4 unicast VRF default:'); for (const l of K) dire(l[1]); return true;
    }
    if (m(0, 'ip') && m(1, 'ospf')) {
      if (!o || !o.reseaux.length) { dire('% OSPF instance not found'); return true; }
      if (m(2, 'neighbor')) { dire(`\nNeighbor ID     Pri State           Up Time         Dead Time Address         Interface                        RXmtL RqstL DBsmL`); for (const v of [...o.vois.values()].sort((p, q) => IP.n(p.rid) - IP.n(q.rid))) { const f = h.ifs.get(v.dev), ad = o.adr(f), role = IP.n(v.rid) > IP.n(o.rid) ? 'DR' : 'Backup', et = v.etat === 'Full' ? `Full/${role}` : v.etat === 'Loading' ? `Loading/${role}` : `${v.etat}/DROther`; dire(`${U.pad(v.rid, 15)} ${U.padL(v.prio || 1, 3)} ${U.pad(et, 15)} ${U.pad(court(now - v.depuis), 15)} ${U.padL(court(OSPFDEAD() - (now - v.vu)), 9)} ${U.pad(v.ip, 15)} ${U.pad(`${v.dev}:${ad ? ad.ip : ''}`, 32)} ${U.padL(0, 5)} ${U.padL(0, 5)} ${U.padL(0, 5)}`); } dire(''); return true; }
      if (m(2, 'database')) { dire(`\n       OSPF Router with ID (${o.rid})\n\n                Router Link States (Area 0.0.0.0)\n\nLink ID         ADV Router      Age  Seq#       CkSum  Link count`); const L = [...o.lsdb.values()].sort((p, q) => IP.n(p.rid) - IP.n(q.rid)); for (const l of L) dire(`${U.pad(l.rid, 15)} ${U.pad(l.rid, 15)} ${U.padL(Math.min(3600, Math.floor((now - (l.recu || 0)) / 1000)), 4)} 0x${(l.seq >>> 0).toString(16)} 0x${somme(l)}  ${l.liens.length}`); const E = L.filter(l => (l.ext || []).length); if (E.length) { dire(`\n                AS External Link States\n\nLink ID         ADV Router      Age  Seq#       CkSum  Route`); for (const l of E) dire(`0.0.0.0         ${U.pad(l.rid, 15)} ${U.padL(Math.min(3600, Math.floor((now - (l.recu || 0)) / 1000)), 4)} 0x${(l.seq >>> 0).toString(16)} 0x${somme(l)}  E2 0.0.0.0/0 [0x0]`); } dire(''); return true; }
      if (m(2, 'interface')) { for (const f of o.actives()) { if (a[3] && a[3] !== f.nom) continue; const ad = o.adr(f), nv = [...o.vois.values()].filter(v => v.dev === f.nom); dire(`${f.nom} is ${h.lienOk(f) ? 'up' : 'down'}\n  Internet Address ${ad.ip}/${ad.p}, Broadcast ${IP.bcast(ad.ip, ad.p)}, Area 0.0.0.0\n  Router ID ${o.rid}, Network Type BROADCAST, Cost: ${o.cout(f)}\n  Timer intervals configured, Hello 10s, Dead 40s, Wait 40s, Retransmit 5\n  ${o.passifs.has(f.nom) ? 'No Hellos (Passive interface)' : `Neighbor Count is ${nv.length}, Adjacent neighbor count is ${nv.filter(v => v.etat === 'Full').length}`}`); } return true; }
      if (!a[2]) { dire(` OSPF Routing Process, Router ID: ${o.rid}\n Supports only single TOS (TOS0) routes\n This implementation conforms to RFC2328\n Initial SPF scheduling delay 0 millisec(s)\n Refresh timer 10 secs\n SPF algorithm ${o.nSpf ? `last executed ${court(now - o.dernierSpf)} ago` : 'has not been run'}\n SPF algorithm executed ${o.nSpf} times\n Number of external LSA ${[...o.lsdb.values()].filter(l => (l.ext || []).length).length}\n Number of areas attached to this router: 1\n\n Area ID: 0.0.0.0 (Backbone)\n   Number of interfaces in this area: Total: ${o.actives().length}, Active: ${o.actives().filter(f => !o.passifs.has(f.nom)).length}\n   Number of fully adjacent neighbors in this area: ${[...o.vois.values()].filter(v => v.etat === 'Full').length}\n   Number of LSA ${o.lsdb.size}`); return true; }
    }
    if (m(0, 'version')) { dire('FRRouting 10.2 (simulé).\nCopyright 1996-2005 Kunihiro Ishiguro, et al.'); return true; }
    if (m(0, 'interface') && a[1] === 'brief') { dire('Interface       Status  VRF             Addresses\n---------       ------  ---             ---------'); for (const f of h.ifs.values()) dire(`${U.pad(f.nom, 15)} ${U.pad(f.up && h.lienOk(f) ? 'up' : 'down', 7)} ${U.pad('default', 15)} ${f.addrs.filter(z => IP.v(z.ip) === 4).map(z => z.ip + '/' + z.p).join(' ')}`); return true; }
    inconnu(); return true;
  }
  const OSPFDEAD = () => RX.OSPF.DEAD;
  const somme = l => { let s = 0; for (const c of JSON.stringify(l.liens) + l.seq) s = (s * 31 + c.charCodeAt(0)) & 0xffff; return s.toString(16).padStart(4, '0'); };

  C.vtysh = x => {
    const h = x.h, sh = x.sh, ex = { k: 'ligne', prog: 'vtysh', cmd: x.a.join(' '), node: h.id }; if (!h.installes.has('frr')) { x.err('bash: vtysh: command not found\n(installez FRRouting : apt install frr)\n'); return 127; }
    if (x.a[1] === '--vty' && sh && sh.vty) { if (!ligne(x, sh.vty, x.a[2] || '', { k: 'ligne', prog: 'vtysh', cmd: x.a[2] || '', node: h.id })) sh.vty = null; return 0; }
    const L = []; for (let i = 1; i < x.a.length; i++) if (x.a[i] === '-c' && x.a[i + 1] !== undefined) L.push(x.a[++i]);
    if (!L.length) { if (sh) { sh.vty = { mode: 'exec' }; x.ln(`\nHello, this is FRRouting (version 10.2).\nCopyright 1996-2005 Kunihiro Ishiguro, et al.\n`, ex); } return 0; }
    const v = { mode: 'exec' }; for (const t of L) if (!ligne(x, v, t, ex)) break; return 0;
  };
  C.vtysh.paquet = 'frr';
})();

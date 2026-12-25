/* Mesurer et enregistrer : iperf3 (débit), iftop (qui parle à qui, et combien), tcpdump -w / -r (fichiers pcap),
   wireshark (le fichier part dans le navigateur, pour le vrai Wireshark) et file.
   Les gros transferts passent par RX.flux (net/flux.js) : un débit, pas des milliers de paquets. */
(function () {
  'use strict';
  const RX = globalThis.RX, C = RX.cmd, S = RX.SERVICES, U = RX.util, IP = RX.ip, K = RX.codec, att = RX.att, opts = (...a) => RX.opts(...a), F = () => RX.flux;
  RX.PAQUETS.iperf3 = h => { h.installes.add('iperf3'); };
  RX.PAQUETS.iftop = () => { };

  /* ---------- les unités d'iperf3 : octets en base 1024, bits en base 1000, trois chiffres significatifs ---------- */
  const trois = v => v < 9.995 ? v.toFixed(2) : v < 99.95 ? v.toFixed(1) : v.toFixed(0);
  const octets = b => { const [d, u] = b >= 1073741824 ? [1073741824, 'GBytes'] : b >= 1048576 ? [1048576, 'MBytes'] : b >= 1024 ? [1024, 'KBytes'] : [1, 'Bytes']; return `${U.padL(trois(b / d), 4)} ${u}`; };
  const bits = r => { const [d, u] = r >= 1e9 ? [1e9, 'Gbits/sec'] : r >= 1e6 ? [1e6, 'Mbits/sec'] : r >= 1e3 ? [1e3, 'Kbits/sec'] : [1, 'bits/sec']; return `${U.padL(trois(r / d), 4)} ${u}`; };
  const debitOpt = s => { const m = /^([\d.]+)([KMG]?)$/i.exec(String(s || '')); return m ? +m[1] * ({ '': 1, k: 1e3, m: 1e6, g: 1e9 }[m[2].toLowerCase()]) : NaN; };
  const iv = (a, b) => `${a.toFixed(2).padStart(6)}-${b.toFixed(2).padEnd(6)}`;
  const LIGNE = '- - - - - - - - - - - - - - - - - - - - - - - - -', TIRETS = '-----------------------------------------------------------';
  RX.iperfUnites = { octets, bits };

  /* ---------- le serveur ---------- */
  const tests = RX.iperfTests = new Map(); /* cookie → { h, ctrl, data, udp, params, fl } */
  const cookie = sim => { const A = 'abcdefghijklmnopqrstuvwxyz234567'; let s = ''; for (let i = 0; i < 36; i++) s += A[Math.floor(sim.hasard() * 32)]; return s; };
  /* Écoute sur port ; dit(evenement) reçoit ce qu'un serveur au premier plan affiche. Rend de quoi fermer, ou null si le port est pris. */
  function ecouter(h, port, dit, fond) {
    let n = 0, occupe = null;
    const e = h.tcpEcouter(port, 'iperf3', k => {
      h.lancer('iperf3', function* () {
        const r = yield k.lire(); if (!r.data) { k.fermer(); return; } const txt = U.text(r.data), ck = txt.slice(0, 36), T = tests.get(ck);
        if (T && T.ctrl && !T.data) { T.data = k; T.serveur = h; return; } /* la connexion de données du test en cours */
        if (occupe && occupe !== ck) { k.envoyer('ACCESS_DENIED'); k.fermer(); return; }
        let params = {}; try { params = JSON.parse(txt.slice(37)); } catch (z) { /* rien */ }
        const t = { h, ctrl: k, params, num: ++n }; tests.set(ck, t); occupe = ck; dit({ k: 'accepte', ip: k.rip, port: k.rport, t });
        if (params.udp) { const u = h.udp({ port, prog: 'iperf3' }); t.udp = u; u.surMsg = m => { if (m.err || t.uClient) return; t.uClient = { ip: m.ip, port: m.port }; u.envoyer(m.ip, m.port, new Uint8Array([0x39, 0x38, 0x37, 0x36]), { s: 'Le serveur iperf3 répond au premier datagramme : le test UDP peut commencer.' }); }; }
        k.envoyer('PARAM_EXCHANGE', 'Le serveur iperf3 accepte le test.');
        yield k.lire(); /* jusqu'à la fin du test : le client ferme la connexion de contrôle */
        if (t.udp) t.udp.fermer(); k.fermer(); for (let i = 0; i < 300 && !fond && !t.bilan; i++) yield att.dormir(h.sim, 10); /* le bilan du serveur s'affiche avant qu'il ne se remette à attendre */
        tests.delete(ck); occupe = null; dit({ k: 'fin', t, n: n + 1 });
      }).service = true;
    });
    return e;
  }
  S.iperf3 = { desc: 'iperf3 server', manuel: true /* Debian l'installe sans le lancer */, exe: '/usr/bin/iperf3 --server', user: 'nobody', demarrer(h, srv) { const e = ecouter(h, 5201, () => { }, true); if (!e) return 'iperf3: error - unable to start listener for connections: Address already in use'; srv.aFermer.push(() => e.fermer()); return null; } };

  /* ---------- la commande ---------- */
  C.iperf3 = function* (x) {
    const { o, r } = opts(x.a, 'cptibPlw', ['connect-timeout', 'port', 'time', 'bitrate', 'bandwidth', 'client']), h = x.h, sim = x.sim, port = +(o.p || o.port || 5201);
    if (o.v || o.version) { x.ln('iperf 3.18 (cJSON 1.7.15)\nLinux ' + (x.fs.lire('/etc/hostname') || '').trim() + ' 6.12.48+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.48-1 x86_64\nOptional features available: CPU affinity setting, IPv6 flow label, SCTP, TCP congestion algorithm setting, sendfile / zerocopy, socket pacing, authentication, bind to device, support IPv4 don\'t fragment, POSIX threads'); return 0; }
    if (o.s || o.server) {
      const pousser = [], ev = { rv: null }, dit = e => { pousser.push(e); if (ev.rv) { const q = ev.rv; ev.rv = null; q(); } };
      if (o.D || o.daemon) { const e = ecouter(h, port, () => { }, true); if (!e) { x.err('iperf3: error - unable to start listener for connections: Address already in use\n'); return 1; } return 0; } /* en arrière-plan, sans rien afficher */
      const e = ecouter(h, port, dit); if (!e) { x.err('iperf3: error - unable to start listener for connections: Address already in use\niperf3: exiting\n'); return 1; }
      const entete = k => { x.ln(TIRETS); x.ln(`Server listening on ${port} (test #${k})`); x.ln(TIRETS); };
      entete(1);
      try {
        for (; ;) {
          while (pousser.length) {
            const v = pousser.shift();
            if (v.k === 'accepte') { x.ln(`Accepted connection from ${v.ip}, port ${v.port}`); h.lancer('iperf3', function* () { /* les relevés du serveur : il voit le flux depuis son bout */
              const t = v.t; for (let i = 0; i < 300 && !t.fl; i++) yield att.dormir(sim, 10); if (!t.fl) return; const fl = t.fl, d = t.data, u = t.params.udp;
              dit({ k: 'txt', l: u ? `[  5] local ${t.ctrl.lip} port ${port} connected to ${t.uClient ? t.uClient.ip : v.ip} port ${t.uClient ? t.uClient.port : 0}` : `[  5] local ${d.lip} port ${port} connected to ${d.rip} port ${d.rport}` });
              dit({ k: 'txt', l: u ? '[ ID] Interval           Transfer     Bitrate         Jitter    Lost/Total Datagrams' : '[ ID] Interval           Transfer     Bitrate' });
              let a = 0, o0 = 0, s = 0; const T0 = sim.now, fin = +(t.params.time || 10); while (s < fin) { yield att.dormir(sim, 1000); if (!fl.ferme) F().maj(sim); const dO = fl.octets - o0; o0 = fl.octets; s++; dit({ k: 'txt', l: `[  5] ${iv(a, s)} sec  ${octets(dO)}  ${bits(dO * 8)}${u ? `  ${(0.02 + sim.hasard() * 0.1).toFixed(3)} ms  ${Math.round(dO / fl.charge * F().perte(fl))}/${Math.round(dO / fl.charge / Math.max(0.01, 1 - F().perte(fl)))} (${Math.round(F().perte(fl) * 100)}%)` : '                  '}` }); a = s; }
              for (let i = 0; i < 100 && !fl.ferme; i++) yield att.dormir(sim, 10); const dur = ((fl.fin || sim.now) - T0) / 1000 + 0.04; dit({ k: 'txt', l: LIGNE }); dit({ k: 'txt', l: u ? '[ ID] Interval           Transfer     Bitrate         Jitter    Lost/Total Datagrams' : '[ ID] Interval           Transfer     Bitrate' }); dit({ k: 'txt', l: `[  5] ${iv(0, dur)} sec  ${octets(fl.octets)}  ${bits(fl.octets * 8 / dur)}                  receiver` }); t.bilan = true;
            }); }
            else if (v.k === 'txt') x.ln(v.l);
            else if (v.k === 'fin') { if (o[1] || o['one-off']) return 0; entete(v.n); }
          }
          yield q => { ev.rv = q; return () => { ev.rv = null; }; };
        }
      } finally { e.fermer(); }
    }
    const cible = o.c || o.client;
    if (!cible) { x.err('iperf3: parameter error - must either be a client (-c) or server (-s)\n\nUsage: iperf3 [-s|-c host] [options]\n       iperf3 [-h|--help] [-v|--version]\n'); return 1; }
    const a = yield* RX.nomVersIP(h, cible, o[6] ? 6 : 4, 'iperf3'); if (a.err) { x.err(`iperf3: error - unable to resolve host: ${cible}\n`); return 1; }
    const duree = +(o.t || o.time || 10), pas = Math.max(0.1, +(o.i || 1)), udp = !!(o.u || o.udp), rev = !!(o.R || o.reverse), b = debitOpt(o.b || o.bitrate || o.bandwidth || (udp ? '1M' : '')), dem = isNaN(b) || !b ? Infinity : b / 1e6;
    x.ln(`Connecting to host ${cible}, port ${port}`); if (rev) x.ln(`Reverse mode, remote host ${cible} is sending`);
    const ck = cookie(sim), ctl = h.tcpConnecter(a.ip, port, 'iperf3'), delai = +(o['connect-timeout'] || 0);
    let ok; try { ok = delai ? yield att.max(sim, delai, ctl.etablie()) : yield ctl.etablie(); } finally { if (!ok && ctl.etat === 'SYN_SENT') ctl.couper(); }
    if (!ok) { x.err(`iperf3: error - unable to connect to server - server may have stopped running or use a different port, firewall issue, etc.: ${RX.ERR[ctl.err] || 'Connection timed out'}\n`); return 1; }
    ctl.envoyer(ck + '\0' + JSON.stringify({ tcp: !udp, udp, time: duree, reverse: rev, bandwidth: isFinite(dem) ? dem * 1e6 : 0, len: udp ? 1448 : 131072, client_version: '3.18' }), 'iperf3 envoie son identifiant de test et ses paramètres sur la connexion de contrôle.');
    const rep = yield att.max(sim, 5000, ctl.lire()); const txt = rep && rep.data ? U.text(rep.data) : '';
    if (/ACCESS_DENIED/.test(txt)) { x.err('iperf3: error - the server is busy running a test. try again later\n'); ctl.fermer(); return 1; }
    if (!txt) { x.err('iperf3: error - control socket has closed unexpectedly\n'); ctl.fermer(); return 1; }
    const T = tests.get(ck); let dc = null, uc = null, local;
    try {
      if (udp) {
        uc = h.udp({ prog: 'iperf3' }); uc.envoyer(a.ip, port, new Uint8Array([0x36, 0x37, 0x38, 0x39]), { s: 'iperf3 envoie un premier datagramme pour ouvrir le chemin du test UDP.' });
        const rr = yield att.max(sim, 3000, uc.lire); if (!rr || rr.err) { x.err('iperf3: error - unable to read from stream socket: Resource temporarily unavailable\n'); return 1; }
        local = { ip: h.route(a.ip).src, port: uc.port };
      } else {
        dc = h.tcpConnecter(a.ip, port, 'iperf3'); const ok2 = yield att.max(sim, 5000, dc.etablie()); if (!ok2) { x.err('iperf3: error - unable to connect stream: Connection timed out\n'); return 1; }
        dc.envoyer(ck, 'La connexion de données s\'annonce avec le même identifiant.'); for (let i = 0; i < 100 && T && !T.data; i++) yield att.dormir(sim, 5); local = { ip: dc.lip, port: dc.lport };
      }
      x.ln(`[  5] local ${local.ip} port ${local.port} connected to ${a.ip} port ${port}`);
      /* le flux : du client vers le serveur, ou l'inverse avec -R (vu depuis le serveur, à travers son NAT éventuel) */
      let fl;
      if (rev && T) { const sc = udp ? null : T.data, src = udp ? T.uClient : null; fl = F().ouvrir(T.h, udp ? { pr: 'udp', src: T.ctrl.lip, sport: port, dst: src.ip, dport: src.port } : { pr: 'tcp', src: sc.lip, sport: sc.lport, dst: sc.rip, dport: sc.rport }, { prog: 'iperf3', demande: dem }); }
      else fl = F().ouvrir(h, { pr: udp ? 'udp' : 'tcp', src: local.ip, sport: local.port, dst: a.ip, dport: port }, { prog: 'iperf3', demande: dem });
      if (fl.err) { x.err('iperf3: error - control socket has closed unexpectedly\n'); return 1; }
      if (T) T.fl = fl;
      const entetes = udp ? (rev ? '[ ID] Interval           Transfer     Bitrate         Jitter    Lost/Total Datagrams' : '[ ID] Interval           Transfer     Bitrate         Total Datagrams') : rev ? '[ ID] Interval           Transfer     Bitrate' : '[ ID] Interval           Transfer     Bitrate         Retr  Cwnd';
      x.ln(entetes);
      let t = 0, o0 = 0, retr = 0, n = Math.round(duree / pas); const sat = () => fl.cles && fl.cles.some(k => sim.fluxSat && sim.fluxSat.has(k));
      for (let i = 0; i < n; i++) {
        yield att.dormir(sim, pas * 1000); F().maj(sim); const dO = fl.octets - o0; o0 = fl.octets; const t1 = +(t + pas).toFixed(2);
        const envoye = udp && !rev && isFinite(dem) ? dem * 1e6 / 8 * pas : dO, dg = Math.round(envoye / fl.charge);
        if (udp) x.ln(rev ? `[  5] ${iv(t, t1)} sec  ${octets(dO)}  ${bits(dO * 8 / pas)}  ${(0.02 + sim.hasard() * 0.1).toFixed(3)} ms  ${Math.round(dg * F().perte(fl))}/${dg} (${Math.round(F().perte(fl) * 100)}%)  ` : `[  5] ${iv(t, t1)} sec  ${octets(envoye)}  ${bits(envoye * 8 / pas)}  ${dg}  `);
        else if (rev) x.ln(`[  5] ${iv(t, t1)} sec  ${octets(dO)}  ${bits(dO * 8 / pas)}                  `);
        else { const rr = sat() ? (i === 0 ? 8 + Math.floor(sim.hasard() * 30) : sim.hasard() < 0.3 ? 1 + Math.floor(sim.hasard() * 4) : 0) : 0; retr += rr; const cw = Math.max(14600, F().utile(fl) * 1e6 / 8 * F().rtt(fl) / 1000 * (sat() ? 1.15 : 1.4)); x.ln(`[  5] ${iv(t, t1)} sec  ${octets(dO)}  ${bits(dO * 8 / pas)}  ${U.padL(rr, 4)}   ${octets(cw).trim()}       `); }
        t = t1;
      }
      F().fermer(fl); const tot = fl.octets, rtt = F().rtt(fl) / 1000, dR = +(duree + rtt + 0.01).toFixed(2);
      x.ln(LIGNE);
      if (udp) { const env = rev ? tot / Math.max(0.01, 1 - F().perte(fl)) : isFinite(dem) ? dem * 1e6 / 8 * duree : tot, dg = Math.round(env / fl.charge), perdu = Math.round(dg * F().perte(fl)), pc = dg ? Math.round(perdu / dg * 100) : 0; x.ln('[ ID] Interval           Transfer     Bitrate         Jitter    Lost/Total Datagrams'); x.ln(`[  5] ${iv(0, duree)} sec  ${octets(env)}  ${bits(env * 8 / duree)}  0.000 ms  0/${dg} (0%)  sender`); x.ln(`[  5] ${iv(0, dR)} sec  ${octets(tot)}  ${bits(tot * 8 / dR)}  ${(0.03 + sim.hasard() * 0.1).toFixed(3)} ms  ${perdu}/${dg} (${pc}%)  receiver`); }
      else { const vol = Math.max(0, tot - F().utile(fl) * 1e6 / 8 * rtt); x.ln('[ ID] Interval           Transfer     Bitrate         Retr'); x.ln(`[  5] ${iv(0, duree)} sec  ${octets(tot)}  ${bits(tot * 8 / duree)}  ${U.padL(rev ? Math.floor(retr / 2) : retr, 4)}             sender`); x.ln(`[  5] ${iv(0, dR)} sec  ${octets(vol)}  ${bits(vol * 8 / dR)}                  receiver`); }
      x.ln(''); x.ln('iperf Done.'); return 0;
    } finally { if (dc) dc.fermer(); if (uc) uc.fermer(); ctl.fermer(); }
  };
  C.iperf3.paquet = 'iperf3';

  /* ---------- iftop -t : qui parle à qui sur une carte, et à quel débit ---------- */
  const kb = v => { const [d, u] = v >= 1e9 ? [1e9, 'Gb'] : v >= 1e6 ? [1e6, 'Mb'] : v >= 1e3 ? [1e3, 'Kb'] : [1, 'b']; return (v / d < 10 && d > 1 ? (v / d).toFixed(2) : (v / d).toFixed(v / d < 100 && d > 1 ? 1 : 0)) + u; };
  const kB = v => { const [d, u] = v >= 1073741824 ? [1073741824, 'GB'] : v >= 1048576 ? [1048576, 'MB'] : v >= 1024 ? [1024, 'KB'] : [1, 'B']; return (v / d < 10 && d > 1 ? (v / d).toFixed(2) : (v / d).toFixed(v / d < 100 && d > 1 ? 1 : 0)) + u; };
  C.iftop = function* (x) {
    const { o } = opts(x.a, 'isfFNBL'), h = x.h, sim = x.sim, dev = o.i || [...h.ifs.keys()].find(n => n !== 'lo'), f = h.ifs.get(dev);
    if (!f) { x.err(`interface: ${dev}\npcap_open_live(${dev}): ${dev}: No such device exists (SIOCGIFHWADDR: No such device)\n`); return 1; }
    const ip = h.ipDe(dev), net = f.addrs.find(q => IP.v(q.ip) === 4), duree = +(o.s || 10), P = !!o.P, nom = a => { if (o.n) return a; const l = (x.fs.lire('/etc/hosts') || '').split('\n').find(z => z.split(/\s+/)[0] === a); return l ? l.split(/\s+/)[1] : a; };
    x.err(`interface: ${dev}\n${ip ? `IP address is: ${ip}\n` : ''}${f.mac ? `MAC address is: ${f.mac}\n` : ''}`); x.ln(`Listening on ${dev}`);
    const paires = new Map(), garde = (a, ap, b, bp, n, sortant) => { const loc = q => net && IP.inNet(q, net.ip, net.p); let g = [a, ap, b, bp, sortant]; if (!loc(a) && loc(b)) g = [b, bp, a, ap, !sortant]; const k = P ? `${g[0]}:${g[1]}|${g[2]}:${g[3]}` : `${g[0]}|${g[2]}`; const e = paires.get(k) || paires.set(k, { g, env: 0, rec: 0 }).get(k); if (g[4]) e.env += n; else e.rec += n; };
    const t = { dev, fn: (b, d, sens) => { const p = K.lire(b); if (!p.ip) return; const l4 = p.tcp || p.udp || {}; garde(p.ip.src, l4.sport || '', p.ip.dst, l4.dport || '', p.ip.len || 0, true); } }; h.taps.add(t);
    F().maj(sim); const flux = F().sur(h, dev), avant = flux.map(z => z.fl.cumB);
    try { yield att.dormir(sim, duree * 1000); } finally { h.taps.delete(t); }
    F().maj(sim); flux.forEach((z, i) => { const dB = z.fl.cumB - avant[i], n = z.ret ? (dB / z.fl.trame / 2) * 54 : dB; garde(z.s.src, z.s.sport, z.s.dst, z.s.dport, n, true); });
    const L = [...paires.values()].sort((p, q) => (q.env + q.rec) - (p.env + p.rec)), r = v => v * 8 / duree, col = (a, b, c, d) => `${U.padL(a, 10)} ${U.padL(b, 10)} ${U.padL(c, 10)} ${U.padL(d, 10)}`;
    x.ln('   # Host name (port/service if enabled)            last 2s   last 10s   last 40s cumulative'); x.ln('-'.repeat(92));
    L.slice(0, +(o.L || 10)).forEach((p, i) => { const [a, ap, b, bp] = p.g, w = (q, pp) => U.pad(nom(q) + (P && pp !== '' ? ':' + (RX.codec.PORTS[pp] && !o.N ? RX.codec.PORTS[pp] : pp) : ''), 40); x.ln(`${U.padL(i + 1, 4)} ${w(a, ap)} =>${col(kb(r(p.env)), kb(r(p.env)), kb(r(p.env)), kB(p.env))}`); x.ln(`     ${w(b, bp)} <=${col(kb(r(p.rec)), kb(r(p.rec)), kb(r(p.rec)), kB(p.rec))}`); });
    const E = L.reduce((s, p) => s + p.env, 0), R2 = L.reduce((s, p) => s + p.rec, 0), z3 = (a, b, c) => `${U.padL(a, 10)} ${U.padL(b, 10)} ${U.padL(c, 10)}`;
    x.ln('-'.repeat(92)); x.ln(`Total send rate:                                   ${z3(kb(r(E)), kb(r(E)), kb(r(E)))}`); x.ln(`Total receive rate:                                ${z3(kb(r(R2)), kb(r(R2)), kb(r(R2)))}`); x.ln(`Total send and receive rate:                       ${z3(kb(r(E + R2)), kb(r(E + R2)), kb(r(E + R2)))}`);
    x.ln('-'.repeat(92)); x.ln(`Peak rate (sent/received/total):                   ${z3(kb(r(E)), kb(r(R2)), kb(r(E + R2)))}`); x.ln(`Cumulative (sent/received/total):                  ${z3(kB(E), kB(R2), kB(E + R2))}`); x.ln('='.repeat(92)); x.ln('');
    return 0;
  };
  C.iftop.paquet = 'iftop';

  /* ---------- pcap : le format de fichier de tcpdump et de Wireshark ---------- */
  const LT = { EN10MB: 1, RAW: 101, LINUX_SLL2: 276 }, NOM_LT = { 1: 'EN10MB (Ethernet)', 101: 'RAW (Raw IP)', 276: 'LINUX_SLL2 (Linux cooked v2)' };
  const u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255], u16be = v => [(v >> 8) & 255, v & 255], u32be = v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  /* paquets : [{ t (ms depuis le début de la simulation), b (trame avec FCS), dev, sens, ifindex }] → chaîne d'octets (un caractère par octet) */
  RX.pcapEcrire = (sim, lt, paquets) => {
    const o = [...u32(0xa1b2c3d4), 2, 0, 4, 0, ...u32(0), ...u32(0), ...u32(262144), ...u32(lt)];
    for (const p of paquets) {
      let d = Array.from(p.b.slice(0, p.b.length - 4));
      if (lt === LT.RAW) d = d.slice(14);
      else if (lt === LT.LINUX_SLL2) { const eth = d.slice(0, 14), mac = p.sens === 'out' ? eth.slice(6, 12) : eth.slice(6, 12); d = [...eth.slice(12, 14), 0, 0, ...u32be(p.ifindex || 2), 0, 1, p.sens === 'out' ? 4 : 0, 6, ...mac, 0, 0].concat(d.slice(14)); }
      const ms = sim.date0 + p.t, s = Math.floor(ms / 1000), us = Math.round((ms - s * 1000) * 1000);
      o.push(...u32(s), ...u32(us), ...u32(d.length), ...u32(d.length), ...d);
    }
    let r = ''; for (let i = 0; i < o.length; i += 8192) r += String.fromCharCode.apply(null, o.slice(i, i + 8192)); return r;
  };
  RX.pcapLire = s => {
    const b = i => s.charCodeAt(i) & 255, r32 = i => (b(i) | b(i + 1) << 8 | b(i + 2) << 16 | b(i + 3) << 24) >>> 0;
    if (!s || s.length < 24 || r32(0) !== 0xa1b2c3d4) return null; const lt = r32(20), P = [];
    for (let i = 24; i + 16 <= s.length;) { const sec = r32(i), us = r32(i + 4), n = r32(i + 8); const d = new Uint8Array(n); for (let k = 0; k < n; k++) d[k] = b(i + 16 + k); i += 16 + n; P.push({ ms: sec * 1000 + us / 1000, d }); }
    return { lt, paquets: P };
  };
  /* Une trame lue dans le fichier, remise sous la forme que comprend le simulateur (Ethernet + FCS). */
  RX.pcapTrame = (lt, d) => { let e; if (lt === LT.RAW) e = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...((d[0] >> 4) === 6 ? [0x86, 0xdd] : [8, 0]), ...d]; else if (lt === LT.LINUX_SLL2) e = [0, 0, 0, 0, 0, 0, ...Array.from(d.slice(12, 18)), d[0], d[1], ...Array.from(d.slice(20))]; else e = Array.from(d); return K.sceller(new Uint8Array(e)); };
  RX.pcapLT = LT; RX.pcapNomLT = NOM_LT;

  /* file : ce que contient un fichier, d'après ses premiers octets */
  C.file = x => {
    const r = opts(x.a).r; if (!r.length) { x.err('Usage: file [-bcCdEhikLlNnprsSvzZ0] [--apple] [--extension] [--mime-encoding] [--mime-type] [-e <testname>] [-F <separator>]  [-f <namefile>] [-m <magicfiles>] [-P <parameter=value>] [--exclude-quiet] <file> ...\n'); return 1; }
    for (const n of r) { const p = x.fichier(n), c = x.fs.lire(p), nd = x.fs.noeud(p); let d;
      if (!nd) d = `cannot open \`${n}' (No such file or directory)`; else if (nd.t === 'd') d = 'directory'; else if (!c) d = 'empty';
      else if (c.length >= 24 && c.charCodeAt(0) === 0xd4 && c.charCodeAt(1) === 0xc3) { const q = RX.pcapLire(c); d = `pcap capture file, microsecond ts (little-endian) - version 2.4 (${{ 1: 'Ethernet', 101: 'raw IPv4/IPv6', 276: 'Linux cooked v2' }[q.lt] || 'unknown'}, capture length 262144)`; }
      else if (/^-----BEGIN CERTIFICATE/.test(c)) d = 'PEM certificate'; else if (/^-----BEGIN .*PRIVATE KEY/.test(c)) d = 'OpenSSH private key'; else if (/^#!.*\b(ba)?sh\b/.test(c)) d = 'Bourne-Again shell script, ASCII text executable'; else if (/^<!DOCTYPE html|^<html/i.test(c)) d = 'HTML document, ASCII text'; else if (/^\x1f\x8b/.test(c)) d = 'gzip compressed data'; else d = /[^\x00-\x7f]/.test(c) ? 'Unicode text, UTF-8 text' : 'ASCII text';
      x.ln(`${n}: ${d}`); }
    return 0;
  };

  /* wireshark : il n'y a pas d'écran graphique dans le simulateur. Le fichier est donné au navigateur, pour le vrai Wireshark. */
  C.wireshark = x => {
    const r = opts(x.a, 'rkiY').r, n = opts(x.a, 'rkiY').o.r || r[0]; if (!n) { x.err('wireshark: le simulateur n\'a pas d\'écran graphique. Enregistrez une capture (tcpdump -w capture.pcap), puis : wireshark capture.pcap\n'); return 1; }
    const c = x.fs.lire(x.fichier(n)); if (c === null) { x.err(`wireshark: The file "${n}" doesn't exist.\n`); return 1; } if (!RX.pcapLire(c)) { x.err(`wireshark: The file "${n}" isn't a capture file in a format Wireshark understands.\n`); return 1; }
    const nom = RX.FS.base(n), ok = RX.telecharger ? RX.telecharger(nom, c) : false;
    x.ln(ok ? `${nom} est téléchargé par votre navigateur : ouvrez-le dans Wireshark, sur votre propre ordinateur (https://www.wireshark.org).` : `Ici, ${nom} serait remis à votre navigateur, pour l'ouvrir dans le vrai Wireshark.`); return 0;
  };
})();

/* Le service qui envoie les photos d'Akouvi vers le stockage en ligne (rclone, en WebDAV sur HTTPS),
   et le stockage lui-même, sur Dassa. Un seul gros flux TCP vers le port 443, qui prend tout ce que la ligne peut donner,
   sauf si --bwlimit le retient. Le fichier d'unité est relu par systemctl daemon-reload, comme dans systemd. */
(function () {
  'use strict';
  const RX = globalThis.RX, S = RX.SERVICES, U = RX.util, att = RX.att, F = () => RX.flux;
  RX.PAQUETS.rclone = () => { };
  const UNITE = '/etc/systemd/system/sauvegarde-photos.service';
  const charge = h => { h.unites = h.unites || {}; if (h.unites['sauvegarde-photos'] === undefined) h.unites['sauvegarde-photos'] = h.fs.lire(UNITE) || ''; return h.unites['sauvegarde-photos']; };
  const champ = (u, k) => ((new RegExp('^' + k + '=(.*)$', 'm').exec(u) || [])[1] || '').trim();
  /* --bwlimit, en octets par seconde comme rclone : 1M = 1 Mio/s ; un nombre seul compte en Kio/s. Rend un débit utile en Mbit/s. */
  RX.bwlimit = s => { const m = /--bwlimit[= ]"?([^\s"]+)/.exec(s || ''); if (!m || /^(off|0)$/i.test(m[1])) return Infinity; const v = /^([\d.]+)([BKMG]?)i?$/i.exec(m[1]); if (!v) return Infinity; return +v[1] * { b: 1, '': 1024, k: 1024, m: 1048576, g: 1073741824 }[v[2].toLowerCase()] * 8 / 1e6; };
  const TOTAL = 18.204 * 1073741824, DEJA = 3600 * 2.37 * 1048576; /* 18 Gio de photos ; à 9 h, le service tourne depuis une heure */
  const stats = (tot, d) => `NOTICE: ${U.padL(taille(tot), 14)} / ${taille(TOTAL)}, ${Math.floor(tot / TOTAL * 100)}%, ${taille(d)}/s, ETA ${eta((TOTAL - tot) / d)}`;
  const taille = b => b >= 1073741824 ? `${(b / 1073741824).toFixed(3)} GiB` : `${(b / 1048576).toFixed(3)} MiB`, eta = s => { if (!isFinite(s)) return '-'; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return `${h ? h + 'h' : ''}${m}m${Math.floor(s % 60)}s`; };
  S['sauvegarde-photos'] = { desc: 'Copie des photos vers le stockage en ligne', unite: UNITE, exe: '/usr/bin/rclone sync /home/akouvi/Photos dassa:photos', user: 'akouvi',
    demarrer(h, srv) {
      const u = charge(h), ex = champ(u, 'ExecStart'); if (!ex) return 'sauvegarde-photos.service: Service has no ExecStart= setting. Refusing.';
      srv.exe = ex; srv.user = champ(u, 'User') || 'root'; const lim = RX.bwlimit(ex), conf = h.fs.lire(`/home/${srv.user}/.config/rclone/rclone.conf`) || '', url = /url\s*=\s*https?:\/\/([^/:\s]+)/.exec(conf), sim = h.sim;
      const log = (t, txt) => srv.log.push(Object.assign(new String(txt), { t, prog: 'rclone', pid: srv.pid || (srv.pid = 2214) }));
      /* au démarrage de la machine, le service tournait déjà depuis une heure : son journal en garde la trace, une ligne par minute */
      if (sim.now < 1000) srv.t0 = srv.depuis = -3600000; if (sim.now < 1000 && !srv.log.length) { for (let k = 1; k < 60; k++) log(-3600000 + k * 60000, stats(k * 60 * 2.37 * 1048576, 2.37 * 1048576)); }
      const p = h.lancer('rclone', function* () {
        if (!url) { log(sim.now, 'CRITICAL: Failed to create file system for "dassa:photos": didn\'t find section in config file'); return; }
        const c = h.tcpConnecter(url[1], 443, 'rclone'); const ok = yield att.max(sim, 30000, c.etablie()); if (!ok) { log(sim.now, `ERROR : : error reading source root directory: couldn't connect: dial tcp ${url[1]}:443: connect: connection timed out`); return; }
        const fl = F().ouvrir(h, { pr: 'tcp', src: c.lip, sport: c.lport, dst: c.rip, dport: 443 }, { prog: 'rclone', demande: lim }); srv.fl = fl; srv.conn = c; c.flux = fl;
        if (fl.err) { log(sim.now, 'ERROR : : couldn\'t reach the remote'); return; }
        if (srv.depuis) F().passe(fl, -srv.depuis); /* une heure d'envoi déjà comptée par les cartes */
        let t0 = sim.now; const T0 = sim.now;
        for (; ;) {
          yield att.dormir(sim, 1000); if (fl.ferme) return;
          if (sim.now - t0 >= 60000) { F().maj(sim); t0 = sim.now; const d = fl.octets / ((sim.now - T0) / 1000), tot = DEJA + fl.octets; log(sim.now, stats(tot, d)); }
        }
      }, { uid: srv.user }); p.service = true;
      srv.aFermer.push(() => { if (srv.fl) F().fermer(srv.fl); if (srv.conn) srv.conn.fermer(); srv.fl = srv.conn = null; p.tuer(); });
      return null;
    } };
  /* systemctl daemon-reload : relire les fichiers d'unité ; avant cela, systemd garde l'ancienne version et prévient. */
  RX.uniteChangee = (h, n) => { const d = S[n]; if (!d || !d.unite || !h.unites || h.unites[n] === undefined) return false; return (h.fs.lire(d.unite) || '') !== h.unites[n]; };
  RX.rechargerUnites = h => { for (const n in h.unites || {}) h.unites[n] = h.fs.lire(S[n].unite) || ''; };

  S.webdav = { desc: 'Stockage en ligne (rclone serve webdav)', exe: '/usr/bin/rclone serve webdav /srv/stockage --addr :443 --cert /etc/rclone/dassa.crt --key /etc/rclone/dassa.key', user: 'rclone',
    demarrer(h, srv) { const e = h.tcpEcouter(443, 'rclone', k => { h.lancer('rclone', function* () { for (; ;) { const r = yield k.lire(); if (!r.data) break; } k.fermer(); }).service = true; }); if (!e) return 'Failed to serve: listen tcp :443: bind: address already in use'; srv.aFermer.push(() => e.fermer()); return null; } };
})();

/* Dans le navigateur : remettre un fichier du simulateur à l'utilisateur (une capture pour Wireshark). */
globalThis.RX.telecharger = (nom, chaine) => {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return false;
  const b = new Uint8Array(chaine.length); for (let i = 0; i < chaine.length; i++) b[i] = chaine.charCodeAt(i) & 255;
  const u = URL.createObjectURL(new Blob([b], { type: 'application/vnd.tcpdump.pcap' })), a = document.createElement('a'); a.href = u; a.download = nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); return true;
};

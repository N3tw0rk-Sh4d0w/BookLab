/* RX.flux : les gros transferts, traités comme un débit plutôt que paquet par paquet.
   Un téléchargement de 100 Mo, c'est 70 000 trames : trop pour le simulateur, et personne ne veut les voir une à une.
   Un flux suit le chemin réel (routes, switchs, NAT lu dans les tables de suivi des routeurs), se partage
   équitablement chaque lien avec les autres flux (partage « max-min », comme TCP le fait à peu près),
   fait monter les compteurs des cartes, et remplit la file d'attente d'un lien saturé : les paquets ordinaires
   qui passent par là attendent derrière lui (c'est ainsi qu'un envoi trop gros fait ramer tout un bureau).
   tcpdump voit passer un échantillon de ses trames, fabriquées à la demande. */
(function () {
  'use strict';
  const RX = globalThis.RX, K = RX.codec, IP = RX.ip;
  const F = RX.flux = {};
  const SURCOUT = 24; /* préambule, début de trame, FCS et silence entre deux trames : ce que le câble transporte en plus de la trame comptée par Linux */
  const L2 = n => n.type === 'switch' || n.type === 'hub';

  /* ---- le chemin ---- */
  const cote = (l, n, i) => l.a.n === n && l.a.i === i ? 'a' : 'b';
  const bout = (l, n, i) => l.a.n === n && l.a.i === i ? l.b : l.a;
  /* De la carte dev de n jusqu'à la machine qui porte l'adresse nh, à travers les switchs. */
  function local(sim, n, dev, nh) {
    const p = n.prise(dev), l = p && p.lien; if (!l || !l.up) return null;
    const file = [[bout(l, n, dev), [{ l, cote: cote(l, n, dev) }]]], vus = new Set();
    while (file.length) {
      const [e, ch] = file.shift(), m = e.n;
      if (!L2(m)) { if (m.estLocale && m.estLocale(nh)) return { liens: ch, m, mi: e.i }; continue; }
      if (vus.has(m)) continue; vus.add(m);
      for (const q of sim.liens.values()) { if (!q.up || q === ch[ch.length - 1].l) continue; const s = q.a.n === m ? q.a : q.b.n === m ? q.b : null; if (s && !(m.ports && m.ports[s.i] && m.ports[s.i].bloque)) file.push([bout(q, m, s.i), ch.concat({ l: q, cote: cote(q, m, s.i) })]); }
    }
    return null;
  }
  /* Le NAT d'un routeur, lu dans sa table de suivi : une connexion déjà ouverte y a laissé sa traduction. */
  function traduire(n, t) {
    for (const e of n.ct || []) {
      if (e.pr !== t.pr) continue;
      if (e.o.s === t.src && e.o.sp === t.sport && e.o.d === t.dst && e.o.dp === t.dport) return { pr: t.pr, src: e.r.d, sport: e.r.dp, dst: e.r.s, dport: e.r.sp };
      if (e.r.s === t.src && e.r.sp === t.sport && e.r.d === t.dst && e.r.dp === t.dport) return { pr: t.pr, src: e.o.d, sport: e.o.dp, dst: e.o.s, dport: e.o.sp };
    }
    return t;
  }
  F.chemin = (sim, h, t0) => {
    const sauts = []; let n = h, t = Object.assign({}, t0);
    for (let g = 0; g < 32; g++) {
      if (n !== h) t = traduire(n, t);
      if (n.estLocale(t.dst)) return { sauts, fin: n, t };
      if (n !== h && !+n.sysctl[IP.v(t.dst) === 6 ? 'net.ipv6.conf.all.forwarding' : 'net.ipv4.ip_forward']) return null;
      const r = n.route(t.dst); if (!r || r.locale) return null; const f = n.ifs.get(r.dev); if (!f || f.wg) return null;
      const s = local(sim, n, r.dev, r.via || t.dst); if (!s) return null;
      sauts.push({ n, dev: r.dev, m: s.m, mi: s.mi, liens: s.liens, src: t.src, dst: t.dst, sport: t.sport, dport: t.dport, ttl: 64 - g });
      n = s.m;
    }
    return null;
  };

  /* ---- ouvrir, fermer ---- */
  const liste = sim => sim.flux || (sim.flux = []);
  let nId = 0;
  /* t : { pr, src, sport, dst, dport } tel que le voit h. o.demande : débit utile voulu en Mbit/s (Infinity pour TCP sans limite). */
  F.ouvrir = (h, t, o = {}) => {
    const sim = h.sim, aller = F.chemin(sim, h, t); if (!aller) return { err: 'chemin' };
    const ft = aller.t, retour = F.chemin(sim, aller.fin, { pr: t.pr, src: ft.dst, sport: ft.dport, dst: ft.src, dport: ft.sport });
    const charge = o.charge || (t.pr === 'udp' ? 1448 : IP.v(t.dst) === 6 ? 1440 : 1460), trame = charge + (t.pr === 'udp' ? 8 : 20) + (IP.v(t.dst) === 6 ? 40 : 20) + 14;
    const fl = { id: ++nId, h, de: h, vers: aller.fin, t, aller: aller.sauts, retour: retour ? retour.sauts : [], pr: t.pr, prog: o.prog || '', charge, trame, demande: o.demande === undefined ? Infinity : o.demande, w: 0, debut: sim.now, octets: 0, trames: 0, cumB: 0, cumP: 0, seq: 1 + Math.floor(sim.hasard() * 1e9), ack: 1 + Math.floor(sim.hasard() * 1e9), surMaj: o.surMaj || null };
    F.maj(sim); liste(sim).push(fl); F.partager(sim); F.reveiller(sim, fl); return fl;
  };
  F.fermer = fl => { if (!fl || fl.ferme) return; const sim = fl.h.sim; F.maj(sim); fl.ferme = true; fl.fin = sim.now; sim.flux = liste(sim).filter(x => x !== fl); F.partager(sim); };
  F.limiter = (fl, demande) => { const sim = fl.h.sim; F.maj(sim); fl.demande = demande; F.partager(sim); };
  F.recalc = sim => { if (!sim.flux || !sim.flux.length) return; F.maj(sim); F.partager(sim); };

  /* ---- le partage : remplissage progressif, chaque flux monte jusqu'à saturer un lien ou atteindre ce qu'il demande ---- */
  const cle = (l, c) => l.id + ':' + c;
  const filaire = fl => fl.demande === Infinity ? Infinity : fl.demande * (fl.trame + SURCOUT) / fl.charge; /* la demande, en débit sur le câble */
  F.partager = sim => {
    const L = liste(sim), reste = new Map(), sur = new Map();
    for (const fl of L) { fl.w = 0; fl.cles = []; let ok = true; for (const s of fl.aller) for (const x of s.liens) { if (!x.l.up) ok = false; const k = cle(x.l, x.cote); fl.cles.push(k); if (!reste.has(k)) { reste.set(k, x.l.debit); sur.set(k, x.l); } } fl.bloque = !ok; }
    /* UDP d'abord : il n'écoute personne et envoie ce qu'on lui demande ; TCP se partage ce qui reste. Une machine seule (boucle locale) : 40 Gbit/s. */
    for (const fl of L) if (!fl.bloque && !fl.cles.length) fl.w = Math.min(filaire(fl), 40000);
    for (const pr of ['udp', 'tcp']) {
      let actifs = L.filter(fl => fl.pr === pr && !fl.bloque && fl.cles.length && filaire(fl) > 0 && fl.cles.every(k => reste.get(k) > 1e-9));
      for (let g = 0; g < 50 && actifs.length; g++) {
        const n = new Map(); for (const fl of actifs) for (const k of fl.cles) n.set(k, (n.get(k) || 0) + 1);
        let d = Infinity; for (const [k, c] of n) d = Math.min(d, reste.get(k) / c); for (const fl of actifs) d = Math.min(d, filaire(fl) - fl.w);
        if (!isFinite(d)) break;
        for (const fl of actifs) { fl.w += d; for (const k of fl.cles) reste.set(k, reste.get(k) - d); }
        actifs = actifs.filter(fl => fl.w < filaire(fl) - 1e-9 && fl.cles.every(k => reste.get(k) > 1e-9));
      }
    }
    const sat = new Set(); for (const [k, r] of reste) if (r <= 1e-9 && L.some(fl => fl.cles.includes(k) && fl.w < filaire(fl) - 1e-9)) sat.add(k);
    sim.fluxSat = sat; sim.fluxT = sim.now;
  };
  /* Le temps que passe un paquet ordinaire dans la file d'un lien saturé : la place qu'y prennent les flux. l.tampon (ms) se règle par lien. */
  F.file = (sim, l, c) => sim.fluxSat && sim.fluxSat.has(cle(l, c)) ? (l.tampon === undefined ? 5 : l.tampon) : 0;

  /* ---- le temps qui passe : octets transmis, compteurs des cartes ---- */
  const compter = (sauts, dP, dB, sens) => { for (const s of sauts) { const a = s.n.ifs.get(s.dev), b = s.m.ifs && s.m.ifs.get(s.mi); if (a) { a.tx += dP; a.txo += dB; } if (b) { b.rx += dP; b.rxo += dB; } } };
  F.maj = sim => {
    const L = liste(sim), dt = sim.now - (sim.fluxT === undefined ? sim.now : sim.fluxT); sim.fluxT = sim.now; if (dt <= 0) return;
    for (const fl of L) {
      if (!fl.w) continue; const B = fl.w * 1e6 / 8 * dt / 1000 * fl.trame / (fl.trame + SURCOUT), P = B / fl.trame;
      const p0 = Math.floor(fl.cumP), b0 = Math.floor(fl.cumB), a0 = Math.floor(fl.cumP / 2); fl.cumP += P; fl.cumB += B; fl.octets += P * fl.charge; fl.trames += P;
      const dP = Math.floor(fl.cumP) - p0, dB = Math.floor(fl.cumB) - b0; compter(fl.aller, dP, dB);
      if (fl.pr === 'tcp') { const dA = Math.floor(fl.cumP / 2) - a0; compter(fl.retour, dA, dA * 54); }
      if (fl.surMaj) fl.surMaj(fl);
    }
  };
  /* Un flux qui tournait déjà avant le début de la simulation : les compteurs des cartes en gardent la trace. */
  F.passe = (fl, ms) => { const B = fl.w * 1e6 / 8 * ms / 1000 * fl.trame / (fl.trame + SURCOUT), P = Math.floor(B / fl.trame); compter(fl.aller, P, Math.floor(B)); if (fl.pr === 'tcp') compter(fl.retour, Math.floor(P / 2), Math.floor(P / 2) * 54); };
  /* Débit utile d'un flux, en Mbit/s ; perte (UDP) quand on demande plus que le chemin ne peut porter. */
  F.utile = fl => fl.w * fl.charge / (fl.trame + SURCOUT);
  F.perte = fl => fl.pr === 'udp' && fl.demande !== Infinity && fl.demande > 0 ? Math.max(0, 1 - F.utile(fl) / fl.demande) : 0;
  F.attente = fl => fl.cles ? fl.cles.reduce((s, k) => { const l = fl.h.sim.liens.get(k.slice(0, k.lastIndexOf(':'))); return s + (l ? F.file(fl.h.sim, l, k.slice(k.lastIndexOf(':') + 1)) : 0); }, 0) : 0;
  F.rtt = fl => { let t = 0; for (const s of fl.aller.concat(fl.retour)) for (const x of s.liens) t += x.l.lat; return t + F.attente(fl) + 0.1; };
  F.de = h => liste(h.sim).filter(fl => fl.de === h || fl.vers === h);

  /* Les flux qui traversent une carte, dans un sens ou dans l'autre. */
  F.sur = (h, dev) => {
    const r = []; for (const fl of liste(h.sim)) for (const [sauts, ret] of [[fl.aller, false], [fl.retour, true]]) for (const s of sauts) {
      if (s.n === h && (dev === 'any' || s.dev === dev)) r.push({ fl, s, ret, sens: 'out', dev: s.dev });
      if (s.m === h && (dev === 'any' || s.mi === dev)) r.push({ fl, s, ret, sens: 'in', dev: s.mi });
    }
    return r;
  };

  /* ---- tcpdump : un échantillon de trames, au plus une toutes les 2 ms par flux ---- */
  F.ecouter = (h, t) => { const sim = h.sim; (sim.fluxTaps = sim.fluxTaps || new Set()).add({ h, t }); for (const x of F.sur(h, t.dev)) semer(h, t, x); };
  F.reveiller = (sim, fl) => { if (!sim.fluxTaps) return; for (const e of [...sim.fluxTaps]) { if (!e.h.taps.has(e.t)) { sim.fluxTaps.delete(e); continue; } for (const x of F.sur(e.h, e.t.dev)) if (x.fl === fl) semer(e.h, e.t, x); } };
  function trame(x) {
    const { fl, s, ret } = x, A = s.n.ifs.get(s.dev), B = s.m.ifs && s.m.ifs.get(s.mi), mac = { src: A ? A.mac : '00:00:00:00:00:00', dst: B ? B.mac : '00:00:00:00:00:00' }, ip = { src: s.src, dst: s.dst, ttl: s.ttl, df: true, id: (fl.trames + fl.id * 977) & 0xffff };
    if (fl.pr === 'udp') return K.construire({ eth: mac, ip, udp: { sport: s.sport, dport: s.dport }, data: remplir(fl, fl.charge) });
    if (ret) return K.construire({ eth: mac, ip, tcp: { sport: s.sport, dport: s.dport, seq: fl.ack, ack: fl.seq, flags: 'A', win: 24576 } });
    const b = K.construire({ eth: mac, ip, tcp: { sport: s.sport, dport: s.dport, seq: fl.seq, ack: fl.ack, flags: 'A', win: 502 }, data: remplir(fl, fl.charge) }); return b;
  }
  /* Du contenu chiffré (TLS) ou des octets d'essai (iperf3) : de toute façon illisible. */
  function remplir(fl, n) { const d = new Uint8Array(n); let v = fl.seq ^ (fl.id * 2654435761); for (let i = 0; i < n; i++) { v = (v * 1103515245 + 12345) >>> 0; d[i] = v >>> 24; } if (fl.t.dport === 443 || fl.t.sport === 443) { d[0] = 0x17; d[1] = 3; d[2] = 3; d[3] = (n - 5) >> 8; d[4] = (n - 5) & 255; } return d; }
  function semer(h, t, x) {
    const sim = h.sim, k = '_semis' + x.fl.id + (x.ret ? 'r' : 'a') + x.sens; if (t[k]) return; t[k] = true;
    const pas = () => { if (!h.taps.has(t) || x.fl.ferme) { t[k] = false; return; } const fl = x.fl; if (fl.w > 0) { if (!x.ret) { const b = trame(x); t.fn(b, x.dev, x.sens, 0); } else if (fl.pr === 'tcp') t.fn(trame(x), x.dev, x.sens, 0); }
      if (!x.ret) fl.seq = (fl.seq + fl.charge) >>> 0; const iv = fl.w > 0 ? Math.max(2, fl.trame * 8 / (fl.w * 1000)) * (x.ret ? 2 : 1) : 100; sim.dans(iv * (0.9 + 0.2 * sim.hasard()), pas); };
    sim.dans(0.3 + sim.hasard(), pas);
  }
})();

/* WireGuard côté commandes : wg (wireguard-tools 1.0), wg-quick et le service wg-quick@wg0.
   Le moteur (chiffrement, poignées de main, routage par clé) est dans net/wg.js. */
(function () {
  'use strict';
  const RX = globalThis.RX, C = RX.cmd, S = RX.SERVICES, IP = RX.ip, W = () => RX.wg;
  RX.PAQUETS['wireguard-tools'] = h => { h.fs.dossiers('/etc/wireguard'); for (const n of ['wg0', 'wg1']) h.installes.add('wg-quick@' + n); };

  const octetsTxt = n => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(2)} KiB` : n < 1073741824 ? `${(n / 1048576).toFixed(2)} MiB` : `${(n / 1073741824).toFixed(2)} GiB`;
  const depuis = s => { s = Math.max(0, Math.floor(s)); if (!s) return 'Now'; const U = [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]], L = []; for (const [n, d] of U) { const k = Math.floor(s / d); if (k) { L.push(`${k} ${n}${k > 1 ? 's' : ''}`); s -= k * d; } } return L.join(', ') + ' ago'; };
  const cartes = h => [...h.ifs.values()].filter(f => f.wg);
  const resoudre = function* (h, hote) { if (IP.ok(hote)) return IP.norm(hote); const a = yield* RX.nomVersIP(h, hote, 4, 'wg'); return a.err ? null : a.ip || a; };

  /* wg show : l'interface, puis chaque pair (les plus récents d'abord) */
  const montrer = (x, f) => {
    const w = f.wg, now = x.sim.now; x.ln(`interface: ${f.nom}`); if (w.priv) { x.ln(`  public key: ${W().pubkey(w.priv)}`); x.ln('  private key: (hidden)'); } if (w.port) x.ln(`  listening port: ${w.port}`);
    const P = [...w.peers].sort((a, b) => (b.hs || 0) - (a.hs || 0));
    for (const q of P) { x.ln(''); x.ln(`peer: ${q.pub}`); if (q.psk) x.ln('  preshared key: (hidden)'); if (q.endpoint) x.ln(`  endpoint: ${q.endpoint.ip}:${q.endpoint.port}`); x.ln(`  allowed ips: ${q.allowed.length ? q.allowed.map(a => `${a.ip}/${a.p}`).join(', ') : '(none)'}`); if (q.hs !== null && q.hs !== undefined) x.ln(`  latest handshake: ${depuis((now - q.hs) / 1000)}`); if (q.rxo || q.txo) x.ln(`  transfer: ${octetsTxt(q.rxo)} received, ${octetsTxt(q.txo)} sent`); if (q.keepalive) x.ln(`  persistent keepalive: every ${q.keepalive} seconds`); }
  };
  const CHAMPS = { 'public-key': f => f.wg.priv ? W().pubkey(f.wg.priv) : '(none)', 'private-key': f => f.wg.priv || '(none)', 'listen-port': f => String(f.wg.port || 0), peers: f => f.wg.peers.map(q => q.pub).join('\n'), endpoints: f => f.wg.peers.map(q => `${q.pub}\t${q.endpoint ? q.endpoint.ip + ':' + q.endpoint.port : '(none)'}`).join('\n'), 'allowed-ips': f => f.wg.peers.map(q => `${q.pub}\t${q.allowed.map(a => `${a.ip}/${a.p}`).join(' ') || '(none)'}`).join('\n'), 'latest-handshakes': (f, x) => f.wg.peers.map(q => `${q.pub}\t${q.hs === null || q.hs === undefined ? 0 : Math.floor((Date.UTC(2026, 0, 12, 9) + q.hs) / 1000)}`).join('\n'), transfer: f => f.wg.peers.map(q => `${q.pub}\t${q.rxo}\t${q.txo}`).join('\n'), 'persistent-keepalive': f => f.wg.peers.map(q => `${q.pub}\t${q.keepalive || 'off'}`).join('\n') };

  /* « wg set » et « wg setconf » partagent la même traduction vers le moteur */
  const appliquer = function* (x, f, r, remplacer) {
    const o = { peers: [] }; if (r.iface.priv !== undefined) o.priv = r.iface.priv; if (r.iface.port !== undefined) o.port = r.iface.port;
    for (const p of r.peers) { const z = { pub: p.pub, psk: p.psk, keepalive: p.keepalive, allowed: p.allowed, remplacer: true }; if (p.endpoint) { const ip = yield* resoudre(x.h, p.endpoint.hote); if (!ip) { x.err(`Name or service not known: \`${p.endpoint.hote}'\nConfiguration parsing error\n`); return 1; } z.endpoint = { ip, port: p.endpoint.port }; } o.peers.push(z); }
    if (remplacer) { f.wg.peers = f.wg.peers.filter(q => r.peers.some(p => p.pub === q.pub)); if (r.iface.priv === undefined) f.wg.priv = null; }
    W().regler(x.h, f, o); return 0;
  };

  C.wg = function* (x) {
    const a = x.a.slice(1), sous = a[0] || 'show', h = x.h;
    if (sous === 'genkey') { x.ln(W().genkey(`${h.id}|${x.sim.now}|${x.sim.hasard()}`)); return 0; }
    if (sous === 'genpsk') { x.ln(W().b64(W().octets(`psk|${h.id}|${x.sim.now}|${x.sim.hasard()}`, 32))); return 0; }
    if (sous === 'pubkey') { const t = (yield* x.ent.tout()).trim(); const p = W().pubkey(t); if (!p) { x.err('pubkey: Key is not the correct length or format\n'); return 1; } x.ln(p); return 0; }
    if (sous === '--version' || sous === '-v') { x.ln('wireguard-tools v1.0.20210914 - https://git.zx2c4.com/wireguard-tools/'); return 0; }
    if (sous === '--help' || sous === '-h' || sous === 'help') { x.ln('Usage: wg <cmd> [<args>]\n\nAvailable subcommands:\n  show: Shows the current configuration and device information\n  showconf: Shows the current configuration of a given WireGuard interface, for use with `setconf\'\n  set: Change the current configuration, add peers, remove peers, or change peers\n  setconf: Applies a configuration file to a WireGuard interface\n  addconf: Appends a configuration file to a WireGuard interface\n  syncconf: Synchronizes a configuration file to a WireGuard interface\n  genkey: Generates a new private key and writes it to stdout\n  genpsk: Generates a new preshared key and writes it to stdout\n  pubkey: Reads a private key from stdin and writes a public key to stdout\nYou may pass `--help\' to any of these subcommands to view usage.'); return 0; }
    const carte = n => { const f = h.ifs.get(n); if (!f || !f.wg) { x.err(`Unable to access interface: ${f ? 'Operation not supported' : 'No such device'}\n`); return null; } return f; };
    if (sous === 'show') {
      const n = a[1]; if (n === 'interfaces') { x.ln(cartes(h).map(f => f.nom).join(' ')); return 0; }
      const L = !n || n === 'all' ? cartes(h) : [carte(n)]; if (L.includes(null)) return 1;
      if (a[2]) { const c = CHAMPS[a[2]]; if (!c) { x.err(`Usage: wg show { <interface> | all | interfaces } [public-key | private-key | listen-port | fwmark | peers | preshared-keys | endpoints | allowed-ips | latest-handshakes | transfer | persistent-keepalive | dump]\n`); return 1; } for (const f of L) { const t = c(f, x); if (t) x.ln(t); } return 0; }
      L.forEach((f, i) => { if (i) x.ln(''); montrer(x, f); }); return 0;
    }
    if (sous === 'showconf') { const f = carte(a[1]); if (!f) return 1; x.ln(W().conf(f)); return 0; }
    if (sous === 'setconf' || sous === 'addconf' || sous === 'syncconf') {
      const f = carte(a[1]); if (!f) return 1; const t = x.fs.lire(x.fichier(a[2] || '')); if (t === null) { x.err(`fopen: No such file or directory\nConfiguration parsing error\n`); return 1; }
      const r = W().lireConf(t, false); if (r.err) { x.err(`${r.err}\nConfiguration parsing error\n`); return 1; } return yield* appliquer(x, f, r, sous !== 'addconf');
    }
    if (sous === 'set') {
      const f = carte(a[1]); if (!f) return 1; const r = { iface: {}, peers: [] }; let q = null;
      for (let i = 2; i < a.length; i++) { const k = a[i], v = a[i + 1];
        if (!q && k === 'listen-port') { r.iface.port = +v; i++; continue; }
        if (!q && k === 'fwmark') { i++; continue; }
        if (!q && k === 'private-key') { const t = x.fs.lire(x.fichier(v || '')); if (t === null) { x.err('fopen: No such file or directory\n'); return 1; } if (!W().valide(t.trim())) { x.err('Key is not the correct length or format: `' + v + '\'\n'); return 1; } r.iface.priv = t.trim(); i++; continue; }
        if (k === 'peer') { if (!W().valide(v || '')) { x.err(`Key is not the correct length or format: \`${v || ''}'\n`); return 1; } q = { pub: v }; r.peers.push(q); i++; continue; }
        if (q && k === 'remove') { q.remove = true; continue; }
        if (q && k === 'endpoint') { const e = (v || '').match(/^\[?([^\]]+?)\]?:(\d+)$/); if (!e) { x.err(`Unable to parse endpoint: \`${v}'\n`); return 1; } q.endpoint = { hote: e[1], port: +e[2] }; i++; continue; }
        if (q && k === 'allowed-ips') { q.allowed = (v || '').split(',').filter(Boolean).map(z => { const c = IP.cidr(z.includes('/') ? z : z + '/32'); return c && { ip: IP.net(c.ip, c.p), p: c.p }; }); if (q.allowed.includes(null)) { x.err(`Unable to parse IP address: \`${v}'\n`); return 1; } i++; continue; }
        if (q && k === 'persistent-keepalive') { q.keepalive = v === 'off' ? 0 : +v; i++; continue; }
        if (q && k === 'preshared-key') { const t = x.fs.lire(x.fichier(v || '')); if (t === null) { x.err('fopen: No such file or directory\n'); return 1; } q.psk = t.trim(); i++; continue; }
        x.err(`Invalid argument: ${k}\n`); return 1; }
      const o = { peers: [] }; if (r.iface.priv !== undefined) o.priv = r.iface.priv; if (r.iface.port !== undefined) o.port = r.iface.port;
      for (const p of r.peers) { const z = { pub: p.pub, remove: p.remove, psk: p.psk, keepalive: p.keepalive, allowed: p.allowed, remplacer: !!p.allowed }; if (p.endpoint) { const ip = yield* resoudre(h, p.endpoint.hote); if (!ip) { x.err(`Name or service not known: \`${p.endpoint.hote}'\n`); return 1; } z.endpoint = { ip, port: p.endpoint.port }; } o.peers.push(z); }
      W().regler(h, f, o); return 0;
    }
    x.err(`Invalid subcommand: \`${sous}'\n`); return 1;
  };
  C.wg.paquet = 'wireguard-tools';

  /* wg-quick : lit /etc/wireguard/NOM.conf, crée la carte, l'adresse, les routes. Il raconte chaque commande qu'il lance. */
  const monter = function* (h, nom, dit, x) {
    const fichier = `/etc/wireguard/${nom}.conf`, t = h.fs.lire(fichier); if (t === null) return `wg-quick: \`${fichier}' does not exist`;
    if (h.ifs.has(nom)) return `wg-quick: \`${nom}' already exists`;
    const r = W().lireConf(t, true); if (r.err) return `${r.err}\nConfiguration parsing error`;
    if (r.peers.some(p => (p.allowed || []).some(a => a.p === 0))) return 'wg-quick : AllowedIPs = 0.0.0.0/0 (tout faire passer par le tunnel) demande des règles de routage par marque, que ce simulateur ne reproduit pas encore. Indiquez les réseaux à joindre.';
    const o = { peers: [] }; if (r.iface.priv) o.priv = r.iface.priv; if (r.iface.port) o.port = r.iface.port;
    for (const p of r.peers) { const z = { pub: p.pub, psk: p.psk, keepalive: p.keepalive, allowed: p.allowed || [] }; if (p.endpoint) { const ip = yield* resoudre(h, p.endpoint.hote); if (!ip) return `Name or service not known: \`${p.endpoint.hote}'\nConfiguration parsing error`; z.endpoint = { ip, port: p.endpoint.port }; } o.peers.push(z); }
    dit(`[#] ip link add ${nom} type wireguard`); const f = W().creer(h, nom);
    dit(`[#] wg setconf ${nom} /dev/fd/63`);
    W().regler(h, f, o);
    for (const ad of r.quick.adresses) { const c = IP.cidr(ad.includes('/') ? ad : ad + (ad.includes(':') ? '/128' : '/32')); if (!c) continue; dit(`[#] ip -${IP.v(c.ip)} address add ${c.ip}/${c.p} dev ${nom}`); h.adresseAjouter(nom, c.ip, c.p); }
    f.mtu = r.quick.mtu || 1420; dit(`[#] ip link set mtu ${f.mtu} up dev ${nom}`); h.ifUp(nom, true);
    const toutes = []; for (const q of f.wg.peers) for (const a of q.allowed) toutes.push(a); toutes.sort((a, b) => b.p - a.p);
    for (const a of toutes) { if (h.rt.some(z => z.dev === nom && IP.v(z.dst) === IP.v(a.ip) && z.p <= a.p && IP.inNet(a.ip, z.dst, z.p))) continue; dit(`[#] ip -${IP.v(a.ip)} route add ${a.ip}/${a.p} dev ${nom}`); h.routeAjouter({ dst: a.ip, p: a.p, via: null, dev: nom, metric: 0, scope: 'link' }); }
    if (r.quick.dns.length) dit(`[#] resolvconf -a ${nom} -m 0 -x`);
    return null;
  };
  const demonter = (h, nom, dit) => { if (!h.ifs.has(nom) || !h.ifs.get(nom).wg) return `wg-quick: \`${nom}' is not a WireGuard interface`; dit(`[#] ip link delete dev ${nom}`); W().detruire(h, nom); return null; };
  C['wg-quick'] = function* (x) {
    const [act, n0] = x.a.slice(1); if (!['up', 'down', 'save', 'strip'].includes(act) || !n0) { x.err(`Usage: wg-quick [ up | down | save | strip ] [ CONFIG_FILE | INTERFACE ]\n`); return 1; }
    const nom = n0.replace(/^.*\//, '').replace(/\.conf$/, ''), dit = l => x.err(l + '\n');
    if (act === 'strip') { const t = x.fs.lire(`/etc/wireguard/${nom}.conf`); if (t === null) { x.err(`wg-quick: \`/etc/wireguard/${nom}.conf' does not exist\n`); return 1; } x.ln(t.split('\n').filter(l => !/^\s*(Address|DNS|MTU|Table|PreUp|PostUp|PreDown|PostDown|SaveConfig)\s*=/i.test(l)).join('\n').trim()); return 0; }
    if (act === 'save') { const f = x.h.ifs.get(nom); if (!f || !f.wg) { x.err(`wg-quick: \`${nom}' is not a WireGuard interface\n`); return 1; } return 0; }
    const e = act === 'up' ? yield* monter(x.h, nom, dit, x) : demonter(x.h, nom, dit); if (e) { x.err(e + '\n'); return 1; } return 0;
  };
  C['wg-quick'].paquet = 'wireguard-tools';

  /* systemctl enable --now wg-quick@wg0 */
  for (const n of ['wg0', 'wg1']) S['wg-quick@' + n] = { desc: `WireGuard via wg-quick(8) for ${n}`, exe: `/usr/bin/wg-quick up ${n}`, user: 'root', oneshot: true,
    demarrer(h, srv) { const g = monter(h, n, () => { }), r = g.next(); if (!r.done) return `wg-quick : au démarrage, Endpoint doit être une adresse IP dans /etc/wireguard/${n}.conf`; if (r.value) return r.value; srv.aFermer.push(() => W().detruire(h, n)); return null; } };
})();

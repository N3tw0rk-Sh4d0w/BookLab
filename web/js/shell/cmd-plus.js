/* Commandes réseau modernes : Wi-Fi (nmcli, iw), et les outils ajoutés niveau par niveau.
   Comme ailleurs, tout vient de l'état réel du réseau simulé : les ondes (sim.ondes) décrivent les réseaux Wi-Fi
   qu'on capte, et chaque machine sans fil garde dans def.wifi le BSSID de la borne où elle est accrochée. */
(function () {
  'use strict';
  const RX = globalThis.RX, C = RX.cmd, U = RX.util, att = RX.att, opts = (...a) => RX.opts(...a);

  /* ================= Wi-Fi ================= */
  const qualite = dbm => Math.max(0, Math.min(100, 2 * (dbm + 100)));
  const barres = q => ['▂', '▄', '▆', '█'].map((b, i) => q > [0, 35, 55, 75][i] ? b : '_').join('');
  const sansFil = h => [...h.ifs.values()].find(f => f.nom !== 'lo' && f.lien && f.lien.type === 'wifi' && h.def && h.def.wifi) || null;
  const connecte = (h, f) => f && h.lienOk(f) && f.up;
  const reseau = (h) => { const w = h.def && h.def.wifi, O = h.sim.ondes || []; return w ? O.find(o => o.bssid === w.bssid) : null; };
  const signalVu = (h, o) => (h.def.wifi.signaux || {})[o.bssid] ?? o.signal;
  RX.wifi = { qualite, reseau, sansFil, connecte };

  C.nmcli = function* (x) {
    const h = x.h, a = x.a.slice(1).filter(v => !/^-(t|p|f)$/.test(v)), f = sansFil(h), w = h.def && h.def.wifi, O = h.sim.ondes || [], ko = (m, c = 2) => { x.err('Error: ' + m + '\n'); return c; };
    const ob = (a[0] || '').replace(/^dev$/, 'device').replace(/^con$|^c$/, 'connection').replace(/^d$/, 'device').replace(/^g$|^gen$/, 'general'), sous = a[1] || '';
    if (!a.length) {
      for (const g of h.ifs.values()) { if (g.nom === 'lo') continue; const ok = h.lienOk(g) && g.up, sf = g === f, o = sf && reseau(h); x.ln(`${g.nom}: ${ok ? (sf ? `connected to ${o ? o.ssid : '?'}` : `connected to Wired connection 1`) : (sf ? 'disconnected' : 'unavailable')}`, { k: 'ligne', prog: 'nmcli', cmd: x.a.join(' '), node: h.id }); x.ln(`        "${sf ? 'Intel Wi-Fi 6E AX211' : 'Intel Ethernet I219-V'}"`); x.ln(`        ${sf ? 'wifi (iwlwifi)' : 'ethernet (e1000e)'}, ${g.mac.toUpperCase()}, hw, mtu ${g.mtu}`); if (ok) { const v4 = g.addrs.find(z => RX.ip.v(z.ip) === 4), d = h.rt.find(r => (r.dst === 'default' || (r.dst === '0.0.0.0' && !r.p)) && r.dev === g.nom); if (d) x.ln('        ip4 default'); if (v4) x.ln(`        inet4 ${v4.ip}/${v4.p}`); if (d) x.ln(`        route4 default via ${d.via} metric 600`); for (const z of g.addrs.filter(z => RX.ip.v(z.ip) === 6)) x.ln(`        inet6 ${z.ip}/${z.p}`); } x.ln(''); }
      const dns = RX.serveursDNS ? RX.serveursDNS(h) : []; if (dns.length) x.ln(`DNS configuration:\n        servers: ${dns.join(' ')}\n`); x.ln('Use "nmcli device show" to get complete information about known devices and\n"nmcli connection show" to get an overview on active connection profiles.'); return 0;
    }
    if (ob === 'general') { const ok = [...h.ifs.values()].some(g => g.nom !== 'lo' && h.lienOk(g) && g.up); x.ln('STATE      CONNECTIVITY  WIFI-HW  WIFI     WWAN-HW  WWAN'); x.ln(`${U.pad(ok ? 'connected' : 'disconnected', 10)} ${U.pad(ok ? 'full' : 'none', 13)} ${f ? 'enabled  enabled ' : 'missing  disabled'} missing  disabled`, { k: 'ligne', prog: 'nmcli', cmd: x.a.join(' '), node: h.id }); return 0; }
    if (ob === 'connection') {
      if (sous && !/^(show|s)$/.test(sous)) return ko(`argument '${sous}' not understood. Try passing --help instead.`);
      x.ln('NAME                UUID                                  TYPE      DEVICE'); for (const g of h.ifs.values()) { if (g.nom === 'lo') { x.ln(`lo                  ${U.uuid(h.id + 'lo')}  loopback  lo`); continue; } const sf = g === f, o = sf && reseau(h), ok = h.lienOk(g) && g.up; if (sf && !o) continue; x.ln(`${U.pad(sf ? o.ssid : 'Wired connection 1', 19)} ${U.uuid(h.id + g.nom)}  ${U.pad(sf ? 'wifi' : 'ethernet', 9)} ${ok ? g.nom : '--'}`); } return 0;
    }
    if (ob !== 'device') return ko(`argument '${a[0]}' not understood. Try passing --help instead.`);
    if (!sous || /^(status|s)$/.test(sous)) { x.ln('DEVICE  TYPE      STATE                   CONNECTION'); for (const g of h.ifs.values()) { const sf = g === f, ok = h.lienOk(g) && g.up, o = sf && reseau(h); x.ln(g.nom === 'lo' ? 'lo      loopback  connected (externally)  lo' : `${U.pad(g.nom, 7)} ${U.pad(sf ? 'wifi' : 'ethernet', 9)} ${U.pad(ok ? 'connected' : sf ? 'disconnected' : 'unavailable', 23)} ${ok ? (sf ? o.ssid : 'Wired connection 1') : '--'}`); } return 0; }
    if (sous === 'disconnect') { const d = a[2] || (f && f.nom), g = d && h.ifs.get(d); if (!g) return ko(`Device '${d || ''}' not found.`, 10); if (!(h.lienOk(g) && g.up)) return ko(`Device '${d}' (${g.nom}) disconnecting failed: This device is not active`, 6); if (h.bail && h.bail[d]) yield* RX.dhclient(h, d, { liberer: true }); h.adresses(4).filter(z => z.dev === d).forEach(z => h.adresseRetirer(d, z.ip)); h.rt = h.rt.filter(r => r.dev !== d || r.proto === 'kernel'); if (g.lien) h.sim.etatLien(g.lien.id, false); x.ln(`Device '${d}' successfully disconnected.`, { k: 'ligne', prog: 'nmcli', cmd: x.a.join(' '), node: h.id }); return 0; }
    if (sous === 'connect') { const d = a[2]; if (!d || !h.ifs.has(d)) return ko(`Device '${d || ''}' not found.`, 10); const g = h.ifs.get(d); if (g.lien && !h.lienOk(g)) h.sim.etatLien(g.lien.id, true); x.ln(`Device '${d}' successfully activated with '${U.uuid(h.id + d)}'.`); return 0; }
    if (sous !== 'wifi') return ko(`argument '${sous}' not understood. Try passing --help instead.`);
    if (!f) return ko('No Wi-Fi device found.', 10);
    const verbe = a[2] || 'list';
    if (/^(list|l)$/.test(verbe) || verbe === 'rescan') {
      if (verbe === 'rescan') return 0;
      const L = O.slice().sort((p, q) => signalVu(h, q) - signalVu(h, p)); x.ln('IN-USE  BSSID              SSID                 MODE   CHAN  RATE         SIGNAL  BARS  SECURITY');
      for (const o of L) { const q = qualite(signalVu(h, o)), moi = connecte(h, f) && o.bssid === w.bssid; x.ln(`${moi ? '*' : ' '}       ${o.bssid.toUpperCase()}  ${U.pad(o.ssid || '--', 20)} Infra  ${U.pad(String(o.canal), 5)} ${U.pad(o.debit + ' Mbit/s', 12)} ${U.pad(String(q), 7)} ${barres(q)}  ${o.sec}`, { k: 'ligne', prog: 'nmcli', cmd: x.a.join(' '), node: h.id, bssid: o.bssid }); }
      return 0;
    }
    if (verbe === 'show-password') { const o = reseau(h); if (!connecte(h, f) || !o) return ko('No Wi-Fi device found.', 10); x.ln(`SSID: ${o.ssid}\nSecurity: ${o.sec}\nPassword: ${o.mdp}`, { k: 'ligne', prog: 'nmcli', cmd: x.a.join(' '), node: h.id }); return 0; }
    if (verbe === 'connect') {
      const ssid = a[3], i = a.indexOf('password'), mdp = i > 0 ? a[i + 1] : null, cand = O.filter(o => o.ssid === ssid).sort((p, q) => signalVu(h, q) - signalVu(h, p)), o = cand.find(c => c.ap) || cand[0];
      if (!ssid) return ko('SSID or BSSID is missing.', 2);
      yield att.dormir(h.sim, 600);
      if (!o) return ko(`No network with SSID '${ssid}' found.`, 10);
      if (o.sec !== '--' && (!mdp || !o.mdp || mdp !== o.mdp)) return ko('Connection activation failed: (7) Secrets were required, but not provided.', 4);
      if (!o.ap) return ko('Connection activation failed: (53) The Wi-Fi network could not be found.', 4);
      w.bssid = o.bssid; if (f.lien) h.sim.etatLien(f.lien.id, true); if (!f.up) h.ifUp(f.nom, true);
      const r = yield* RX.dhclient(h, f.nom, {}); if (r) return ko(`Connection activation failed: (5) IP configuration could not be reserved (no available address, timeout, etc.).`, 4);
      x.ln(`Device '${f.nom}' successfully activated with '${U.uuid(h.id + ssid)}'.`, { k: 'ligne', prog: 'nmcli', cmd: x.a.join(' '), node: h.id }); return 0;
    }
    return ko(`argument '${verbe}' not understood. Try passing --help instead.`);
  };

  C.iw = x => {
    const h = x.h, a = x.a.slice(1), f = sansFil(h), w = h.def && h.def.wifi;
    if (a[0] === 'dev' && !a[1]) { if (!f) return 0; const o = reseau(h), ok = connecte(h, f); x.ln(`phy#0\n\tInterface ${f.nom}\n\t\tifindex ${[...h.ifs.keys()].indexOf(f.nom) + 1}\n\t\twdev 0x1\n\t\taddr ${f.mac}`); if (ok && o) x.ln(`\t\tssid ${o.ssid}`); x.ln('\t\ttype managed'); if (ok && o) x.ln(`\t\tchannel ${o.canal} (${o.freq} MHz), width: ${o.largeur} MHz, center1: ${o.centre || o.freq} MHz`, { k: 'ligne', prog: 'iw', cmd: x.a.join(' '), node: h.id }); x.ln('\t\ttxpower 22.00 dBm'); return 0; }
    if (a[0] === 'dev' && a[2] === 'link') {
      const g = h.ifs.get(a[1]); if (!g) { x.err(`command failed: No such device (-19)\n`); return 237; } if (g !== f) { x.err('command failed: Operation not supported (-95)\n'); return 161; }
      const o = reseau(h); if (!connecte(h, f) || !o) { x.ln('Not connected.'); return 0; }
      const sig = signalVu(h, o), mcs = o.norme === 'be' ? 'EHT-MCS 13 EHT-NSS 2' : o.norme === 'ax' ? 'HE-MCS 11 HE-NSS 2 HE-GI 0 HE-DCM 0' : 'VHT-MCS 9 VHT-NSS 2', ex = { k: 'ligne', prog: 'iw', cmd: x.a.join(' '), node: h.id };
      x.ln(`Connected to ${o.bssid} (on ${f.nom})`, ex); x.ln(`\tSSID: ${o.ssid}`, ex); x.ln(`\tfreq: ${o.freq}`, ex); x.ln(`\tRX: ${f.rxo || 0} bytes (${f.rx || 0} packets)`, ex); x.ln(`\tTX: ${f.txo || 0} bytes (${f.tx || 0} packets)`, ex); x.ln(`\tsignal: ${sig} dBm`, ex);
      x.ln(`\trx bitrate: ${o.debit.toFixed(1)} MBit/s ${o.largeur}MHz ${mcs}`, ex); x.ln(`\ttx bitrate: ${(o.debit * 0.8).toFixed(1)} MBit/s ${o.largeur}MHz ${mcs}`, ex); x.ln('');
      x.ln(`\tbss flags: short-slot-time\n\tdtim period: 1\n\tbeacon int: 100`, ex); return 0;
    }
    if (a[0] === 'dev' && a[2] === 'scan') { const L = (h.sim.ondes || []).slice().sort((p, q) => signalVu(h, q) - signalVu(h, p)); for (const o of L) x.ln(`BSS ${o.bssid}(on ${a[1]})${f && connecte(h, f) && w.bssid === o.bssid ? ' -- associated' : ''}\n\tfreq: ${o.freq}\n\tsignal: ${signalVu(h, o)}.00 dBm\n\tSSID: ${o.ssid || ''}\n\tDS Parameter set: channel ${o.canal}\n\tRSN:\t * Authentication suites: ${o.sec.includes('WPA3') ? 'SAE' : o.sec === '--' ? 'none' : 'PSK'}`); return 0; }
    x.err('Usage:\tiw dev\n\tiw dev <interface> link\n\tiw dev <interface> scan\n'); return 1;
  };

  /* ================= ipcalc : la plage d'une adresse, en décimal et en binaire ================= */
  const IP = RX.ip;
  C.ipcalc = x => {
    const A = x.a.slice(1).filter(w => w[0] !== '-'), bref = x.a.some(w => /^-(b|-nobinary)$/.test(w)); let [ad, p] = (A[0] || '').split('/');
    if (p === undefined && A[1]) p = /^\d+$/.test(A[1]) ? A[1] : (IP.ok4(A[1]) ? IP.prefix(A[1]) : -1); p = p === undefined ? 24 : +p;
    if (!A[0]) { x.err('Usage: ipcalc [options] <ADRESSE>[[/]<MASQUE>]\n'); return 1; }
    if (!IP.ok4(ad || '')) { x.err(`INVALID ADDRESS: ${ad}\n`); return 1; } if (!(p >= 0 && p <= 32) || !Number.isInteger(p)) { x.err(`INVALID MASK: ${A[0].split('/')[1] || A[1]}\n`); return 1; }
    const ex = { k: 'ligne', prog: 'ipcalc', cmd: x.a.join(' '), node: x.h.id }, n = IP.n(ad), m = IP.maskN(p), w = (~m) >>> 0, net = (n & m) >>> 0, bc = (net | w) >>> 0;
    const bin = v => { const b = v.toString(2).padStart(32, '0'); let r = ''; for (let i = 0; i < 32; i++) { if (i && i % 8 === 0) r += '.'; if (i === p && p % 32) r += ' '; r += b[i]; } return r; };
    const L = (nom, val, v) => x.ln(`${U.pad(nom, 11)}${bref ? val : U.pad(val, 21) + bin(v)}`, ex);
    const o1 = n >>> 24, cl = o1 < 128 ? 'Class A' : o1 < 192 ? 'Class B' : o1 < 224 ? 'Class C' : o1 < 240 ? 'Class D, Multicast' : 'Class E', priv = IP.isPrivate(ad) ? ', Private Internet' : IP.isLoop(ad) ? ', Loopback' : '';
    L('Address:', ad, n); L('Netmask:', `${IP.s(m)} = ${p}`, m); L('Wildcard:', IP.s(w), w); x.ln('=>', ex); L('Network:', `${IP.s(net)}/${p}`, net);
    if (p >= 31) { L('HostMin:', IP.s(net), net); L('HostMax:', IP.s(bc), bc); x.ln(`${U.pad('Hosts/Net:', 11)}${U.pad(p === 32 ? 1 : 2, 21)}${p === 32 ? 'Hostroute' : 'PtP network'}`, ex); return 0; }
    L('HostMin:', IP.s(net + 1), net + 1); L('HostMax:', IP.s(bc - 1), bc - 1); L('Broadcast:', IP.s(bc), bc);
    x.ln(`${U.pad('Hosts/Net:', 11)}${U.pad(Math.pow(2, 32 - p) - 2, 21)}${cl}${priv}`, ex); return 0;
  };
})();

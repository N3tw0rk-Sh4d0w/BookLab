/* RX.util, RX.ip : adresses, octets, sommes de contrôle. Scripts classiques, espace global RX. */
(function () {
  'use strict';
  const RX = globalThis.RX = globalThis.RX || {};

  /* ---------- octets et textes ---------- */
  const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: false });
  const util = RX.util = {
    /* Un identifiant stable tiré d'un texte (pour les UUID de NetworkManager, les clés…) : même texte, même résultat. */
    uuid: t => { let a = 2166136261, b = 5381; const o = []; for (const c of String(t)) { a = Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0; b = (Math.imul(b, 33) + c.charCodeAt(0)) >>> 0; } for (let i = 0; i < 16; i++) { a = Math.imul(a ^ (a >>> 15), 2246822507) >>> 0; b = Math.imul(b ^ (b >>> 13), 3266489909) >>> 0; o.push(((a ^ b) >>> (i % 4 * 8)) & 255); } o[6] = o[6] & 15 | 64; o[8] = o[8] & 63 | 128; const h = o.map(v => v.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; },
    utf8: s => enc.encode(String(s)),
    text: b => dec.decode(b instanceof Uint8Array ? b : new Uint8Array(b)),
    hex: (n, w = 2) => (n >>> 0).toString(16).padStart(w, '0'),
    hexOctets: b => Array.from(b, x => x.toString(16).padStart(2, '0')).join(' '),
    concat(...parts) {
      let n = 0; for (const p of parts) n += p.length;
      const o = new Uint8Array(n); let k = 0;
      for (const p of parts) { o.set(p, k); k += p.length; }
      return o;
    },
    u16: n => [(n >>> 8) & 255, n & 255],
    u32: n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255],
    r16: (b, o) => (b[o] << 8) | b[o + 1],
    r32: (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0,
    /* Générateur pseudo-aléatoire à graine : la simulation est reproductible. */
    rng(seed) {
      let a = seed >>> 0;
      return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a; t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    /* Somme de contrôle Internet (RFC 1071) : IPv4, ICMP, UDP, TCP. */
    cksum(b, from = 0, to = b.length, init = 0) {
      let s = init;
      for (let i = from; i < to; i += 2) s += (b[i] << 8) | (i + 1 < to ? b[i + 1] : 0);
      while (s > 0xffff) s = (s & 0xffff) + Math.floor(s / 65536);
      return (~s) & 0xffff;
    },
    /* CRC-32 d'Ethernet (polynôme 0xEDB88320). */
    crc32(b, from = 0, to = b.length) {
      let c = 0xffffffff;
      for (let i = from; i < to; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    },
    /* base64 (en-têtes HTTP Basic, données d'Ansible…) : octets → texte, texte → octets */
    b64: o => { const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let s = ''; for (let i = 0; i < o.length; i += 3) { const n = (o[i] << 16) | ((o[i + 1] || 0) << 8) | (o[i + 2] || 0); s += B[n >> 18 & 63] + B[n >> 12 & 63] + (i + 1 < o.length ? B[n >> 6 & 63] : '=') + (i + 2 < o.length ? B[n & 63] : '='); } return s; },
    deb64: s => { const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; s = String(s).replace(/[^A-Za-z0-9+/]/g, ''); const o = []; for (let i = 0; i + 1 < s.length; i += 4) { const n = (B.indexOf(s[i]) << 18) | (B.indexOf(s[i + 1]) << 12) | ((B.indexOf(s[i + 2]) & 63) << 6) | (B.indexOf(s[i + 3]) & 63); o.push(n >> 16 & 255); if (s[i + 2] && s[i + 2] !== '=') o.push(n >> 8 & 255); if (s[i + 3] && s[i + 3] !== '=') o.push(n & 255); } return new Uint8Array(o); },
    pad: (s, n) => { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); },
    padL: (s, n) => { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; },
    esc: s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    plural: (n, mot) => n + ' ' + mot + (n > 1 ? 's' : ''),
  };
  const CRC = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[i] = c >>> 0; }

  /* ---------- adresses MAC ---------- */
  RX.mac = {
    BCAST: 'ff:ff:ff:ff:ff:ff',
    ok: s => /^([0-9a-f]{1,2}[:-]){5}[0-9a-f]{1,2}$/i.test(s),
    norm: s => s.toLowerCase().split(/[:-]/).map(x => x.padStart(2, '0')).join(':'),
    bytes: s => s.split(':').map(x => parseInt(x, 16)),
    str: (b, o = 0) => { let r = []; for (let i = 0; i < 6; i++) r.push(b[o + i].toString(16).padStart(2, '0')); return r.join(':'); },
    win: s => s.toUpperCase().replace(/:/g, '-'),
    isGroup: s => (parseInt(s.slice(0, 2), 16) & 1) === 1,
    isLocal: s => (parseInt(s.slice(0, 2), 16) & 2) === 2,
  };

  /* ---------- adresses IP (v4 et v6, sous forme de texte canonique) ---------- */
  const ip = RX.ip = {
    v: s => s.indexOf(':') >= 0 ? 6 : 4,
    ok4(s) {
      const p = String(s).split('.');
      return p.length === 4 && p.every(x => /^\d{1,3}$/.test(x) && +x < 256);
    },
    ok6(s) { try { return ip.bytes6(s) !== null; } catch (e) { return false; } },
    ok: s => typeof s === 'string' && (ip.ok4(s) || (s.includes(':') && ip.ok6(s))),
    n: s => { const p = s.split('.'); return ((+p[0] * 16777216) + (+p[1] << 16) + (+p[2] << 8) + +p[3]) >>> 0; },
    s: n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'),
    bytes6(s) {
      s = s.split('%')[0];
      if (!/^[0-9a-f:.]+$/i.test(s)) return null;
      const halves = s.split('::'); if (halves.length > 2) return null;
      const grp = h => h === '' ? [] : h.split(':');
      const a = grp(halves[0]), b = halves.length === 2 ? grp(halves[1]) : [];
      const fill = 8 - a.length - b.length;
      if (halves.length === 1 ? fill !== 0 : fill < 1) return null;
      const all = a.concat(halves.length === 2 ? Array(fill).fill('0') : [], b);
      const o = [];
      for (const g of all) { if (!/^[0-9a-f]{1,4}$/i.test(g)) return null; const n = parseInt(g, 16); o.push(n >> 8, n & 255); }
      return o;
    },
    bytes: s => ip.v(s) === 6 ? ip.bytes6(s) : s.split('.').map(Number),
    from(b, o = 0, v = 4) {
      if (v === 4) return b[o] + '.' + b[o + 1] + '.' + b[o + 2] + '.' + b[o + 3];
      const g = []; for (let i = 0; i < 8; i++) g.push((b[o + 2 * i] << 8) | b[o + 2 * i + 1]);
      let best = -1, bl = 1;
      for (let i = 0; i < 8;) { let j = i; while (j < 8 && g[j] === 0) j++; if (j - i > bl) { best = i; bl = j - i; } i = Math.max(j, i + 1); }
      const h = x => x.map(n => n.toString(16)).join(':');
      return best < 0 ? h(g) : h(g.slice(0, best)) + '::' + h(g.slice(best + bl));
    },
    norm: s => ip.from(ip.bytes(s), 0, ip.v(s)),
    maskN: p => p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0,
    mask: p => ip.s(ip.maskN(p)),
    /* Masque → préfixe, ou -1 si les bits à 1 ne sont pas contigus. */
    prefix(m) { if (!ip.ok4(m)) return -1; const n = ip.n(m); for (let p = 0; p <= 32; p++) if (ip.maskN(p) === n) return p; return -1; },
    bits: s => ip.v(s) === 6 ? 128 : 32,
    net(a, p) {
      if (ip.v(a) === 4) return ip.s((ip.n(a) & ip.maskN(p)) >>> 0);
      const b = ip.bytes(a); for (let i = 0; i < 16; i++) { const k = Math.max(0, Math.min(8, p - 8 * i)); b[i] &= (0xff00 >> k) & 255; }
      return ip.from(b, 0, 6);
    },
    bcast: (a, p) => p >= 31 ? null : ip.s((ip.n(a) | ~ip.maskN(p)) >>> 0),
    inNet: (a, net, p) => ip.v(a) === ip.v(net) && ip.net(a, p) === ip.net(net, p),
    first: (a, p) => ip.s((ip.n(ip.net(a, p)) + (p < 31 ? 1 : 0)) >>> 0),
    last: (a, p) => ip.s((ip.n(ip.net(a, p)) + Math.pow(2, 32 - p) - (p < 31 ? 2 : 1)) >>> 0),
    count: p => p >= 31 ? Math.pow(2, 32 - p) : Math.pow(2, 32 - p) - 2,
    isPrivate: a => ip.inNet(a, '10.0.0.0', 8) || ip.inNet(a, '172.16.0.0', 12) || ip.inNet(a, '192.168.0.0', 16),
    isLoop: a => a === '::1' || a.startsWith('127.'),
    isMulti: a => ip.v(a) === 6 ? a.startsWith('ff') : (+a.split('.')[0] >= 224 && +a.split('.')[0] < 240),
    isLL: a => ip.v(a) === 6 ? ip.inNet(a, 'fe80::', 10) : ip.inNet(a, '169.254.0.0', 16),
    bin: a => a.split('.').map(x => (+x).toString(2).padStart(8, '0')).join('.'),
    /* « 192.168.0.1/24 » ou « 192.168.0.1/255.255.255.0 » → {ip, p} ; null si invalide. */
    cidr(s) {
      const [a, m] = String(s).split('/'); if (!ip.ok(a)) return null;
      let p = ip.bits(a);
      if (m !== undefined) { p = /^\d+$/.test(m) ? +m : ip.prefix(m); if (p < 0 || p > ip.bits(a)) return null; }
      return { ip: ip.norm(a), p };
    },
    arpa: a => ip.v(a) === 4 ? a.split('.').reverse().join('.') + '.in-addr.arpa'
      : ip.bytes(a).map(x => x.toString(16).padStart(2, '0')).join('').split('').reverse().join('.') + '.ip6.arpa',
    /* Adresse lien-local dérivée de la MAC (EUI-64) ; préfixe /64 fourni. */
    eui64(pre, mac) {
      const p = ip.bytes(pre).slice(0, 8), m = RX.mac.bytes(mac);
      return ip.from(p.concat([m[0] ^ 2, m[1], m[2], 0xff, 0xfe, m[3], m[4], m[5]]), 0, 6);
    },
    solicited: a => { const b = ip.bytes(a); return ip.from([255, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 255, b[13], b[14], b[15]], 0, 6); },
    mcastMac: a => { const b = ip.bytes(a); return ip.v(a) === 6 ? RX.mac.str([0x33, 0x33, b[12], b[13], b[14], b[15]]) : RX.mac.str([1, 0, 0x5e, b[1] & 127, b[2], b[3]]); },
  };
})();

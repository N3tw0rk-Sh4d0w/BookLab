/* RX.codec : fabrique et relit de vraies trames (octets exacts, sommes de contrôle comprises).
   construire(p) → Uint8Array ; lire(octets) → p ; dissequer(octets) → couches et champs situés à l'octet près. */
(function () {
  'use strict';
  const RX = globalThis.RX, U = RX.util, IP = RX.ip, MAC = RX.mac;
  const { u16, u32, r16, r32, concat } = U;

  const TYPE = { IP4: 0x0800, ARP: 0x0806, VLAN: 0x8100, IP6: 0x86dd };
  const PROTO = { ICMP: 1, TCP: 6, UDP: 17, ICMP6: 58 };
  const VIDE = new Uint8Array(0);

  /* ================= DNS ================= */
  const RR = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, DS: 43, RRSIG: 46, DNSKEY: 48, HTTPS: 65, OPT: 41, AXFR: 252, ANY: 255, CAA: 257 };
  const RRN = {}; for (const k in RR) RRN[RR[k]] = k;
  const RCODE = ['NOERROR', 'FORMERR', 'SERVFAIL', 'NXDOMAIN', 'NOTIMP', 'REFUSED'];
  const dns = {
    RR, RRN, RCODE,
    encode(m) {
      const o = [], seen = {};
      const nom = n => {
        n = n.replace(/\.$/, '').toLowerCase();
        while (n) {
          if (seen[n] !== undefined) { o.push(0xc0 | (seen[n] >> 8), seen[n] & 255); return; }
          if (o.length < 0x3fff) seen[n] = o.length;
          const i = n.indexOf('.'), lab = i < 0 ? n : n.slice(0, i), b = U.utf8(lab);
          o.push(b.length, ...b); n = i < 0 ? '' : n.slice(i + 1);
        }
        o.push(0);
      };
      const fl = (m.qr ? 0x8000 : 0) | ((m.opcode || 0) << 11) | (m.aa ? 0x400 : 0) | (m.tc ? 0x200 : 0) | (m.rd ? 0x100 : 0) | (m.ra ? 0x80 : 0) | (m.ad ? 0x20 : 0) | (m.cd ? 0x10 : 0) | (m.rcode || 0);
      const S = ['an', 'ns', 'ar'];
      o.push(...u16(m.id), ...u16(fl), ...u16((m.qd || []).length));
      for (const s of S) o.push(...u16((m[s] || []).length + (s === 'ar' && m.edns ? 1 : 0)));
      for (const q of m.qd || []) { nom(q.name); o.push(...u16(RR[q.type] || 1), 0, 1); }
      for (const s of S) for (const r of m[s] || []) {
        nom(r.name); o.push(...u16(RR[r.type] || 1), 0, 1, ...u32(r.ttl === undefined ? 86400 : r.ttl));
        const at = o.length; o.push(0, 0);
        if (r.type === 'A' || r.type === 'AAAA') o.push(...IP.bytes(r.data));
        else if (r.type === 'MX') { o.push(...u16(r.pref || 0)); nom(r.data); }
        else if (r.type === 'SOA') { nom(r.data.mname); nom(r.data.rname); for (const k of ['serial', 'refresh', 'retry', 'expire', 'minimum']) o.push(...u32(r.data[k] || 0)); }
        else if (r.type === 'TXT') { const b = U.utf8(r.data).slice(0, 255); o.push(b.length, ...b); }
        else if (r.type === 'DS') { o.push(...u16(r.data.tag), r.data.alg, r.data.dt); for (let i = 0; i < r.data.digest.length; i += 2) o.push(parseInt(r.data.digest.slice(i, i + 2), 16)); }
        else if (r.type === 'DNSKEY') o.push(...u16(r.data.flags), r.data.proto, r.data.alg, ...RX.dnssec.deb64(r.data.pub));
        else if (r.type === 'RRSIG') { o.push(...u16(RR[r.data.tc] || 1), r.data.alg, r.data.labels, ...u32(r.data.ottl), ...u32(r.data.exp), ...u32(r.data.inc), ...u16(r.data.tag)); for (const l of r.data.signer.replace(/\.$/, '').split('.').filter(Boolean)) { const b = U.utf8(l.toLowerCase()); o.push(b.length, ...b); } o.push(0, ...RX.dnssec.deb64(r.data.sig)); }
        else if (r.type === 'CAA') { const t = U.utf8(r.data.tag), v = U.utf8(r.data.value); o.push(r.data.flags || 0, t.length, ...t, ...v); }
        else if (r.type === 'HTTPS') { o.push(...u16(r.data.prio)); nom(r.data.cible === '.' ? '' : r.data.cible); if (r.data.alpn) { const v = []; for (const a of r.data.alpn) { const b = U.utf8(a); v.push(b.length, ...b); } o.push(0, 1, ...u16(v.length), ...v); } }
        else nom(r.data);
        const n = o.length - at - 2; o[at] = n >> 8; o[at + 1] = n & 255;
      }
      if (m.edns) o.push(0, 0, 41, ...u16(m.edns.udp || 1232), 0, 0, m.edns.do ? 0x80 : 0, 0, 0, 0);
      return new Uint8Array(o);
    },
    decode(b) {
      let p = 12;
      const nom = () => {
        const l = []; let q = p, sauts = 0, fin = -1;
        for (;;) {
          if (q >= b.length || sauts > 40) throw new Error('nom DNS invalide');
          const n = b[q];
          if (n === 0) { if (fin < 0) fin = q + 1; break; }
          if ((n & 0xc0) === 0xc0) { if (fin < 0) fin = q + 2; q = ((n & 63) << 8) | b[q + 1]; sauts++; continue; }
          l.push(U.text(b.slice(q + 1, q + 1 + n))); q += n + 1;
        }
        p = fin; return l.join('.') + '.';
      };
      const f = r16(b, 2), m = { id: r16(b, 0), qr: f >> 15, opcode: (f >> 11) & 15, aa: !!(f & 0x400), tc: !!(f & 0x200), rd: !!(f & 0x100), ra: !!(f & 0x80), ad: !!(f & 0x20), cd: !!(f & 0x10), rcode: f & 15, qd: [], an: [], ns: [], ar: [], pos: [] };
      const n = [r16(b, 4), r16(b, 6), r16(b, 8), r16(b, 10)];
      for (let i = 0; i < n[0]; i++) { const s = p, q = { name: nom(), type: RRN[r16(b, p)] || '?' }; p += 4; m.qd.push(q); m.pos.push(['qd', i, s, p]); }
      ['an', 'ns', 'ar'].forEach((S, k) => {
        for (let i = 0; i < n[k + 1]; i++) {
          const s = p, r = { name: nom(), type: RRN[r16(b, p)] || '?', ttl: r32(b, p + 4) }, len = r16(b, p + 8); p += 10; const e = p + len;
          if (r.type === 'A') r.data = IP.from(b, p, 4);
          else if (r.type === 'AAAA') r.data = IP.from(b, p, 6);
          else if (r.type === 'MX') { r.pref = r16(b, p); p += 2; r.data = nom(); }
          else if (r.type === 'SOA') { r.data = { mname: nom(), rname: nom() }; for (const x of ['serial', 'refresh', 'retry', 'expire', 'minimum']) { r.data[x] = r32(b, p); p += 4; } }
          else if (r.type === 'TXT') r.data = U.text(b.slice(p + 1, p + 1 + b[p]));
          else if (r.type === 'DS') { r.data = { tag: r16(b, p), alg: b[p + 2], dt: b[p + 3], digest: [...b.slice(p + 4, e)].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase() }; }
          else if (r.type === 'DNSKEY') r.data = { flags: r16(b, p), proto: b[p + 2], alg: b[p + 3], pub: RX.dnssec.b64(b.slice(p + 4, e)) };
          else if (r.type === 'RRSIG') { r.data = { tc: RRN[r16(b, p)] || '?', alg: b[p + 2], labels: b[p + 3], ottl: r32(b, p + 4), exp: r32(b, p + 8), inc: r32(b, p + 12), tag: r16(b, p + 16) }; p += 18; r.data.signer = nom(); r.data.sig = RX.dnssec.b64(b.slice(p, e)); }
          else if (r.type === 'OPT') { m.edns = { udp: r16(b, p - 8), do: !!(b[p - 4] & 0x80) }; p = e; continue; }
          else if (r.type === 'CAA') { const l = b[p + 1]; r.data = { flags: b[p], tag: U.text(b.slice(p + 2, p + 2 + l)), value: U.text(b.slice(p + 2 + l, e)) }; }
          else if (r.type === 'HTTPS') { r.data = { prio: r16(b, p) }; p += 2; r.data.cible = nom(); while (p + 4 <= e) { const k = r16(b, p), l = r16(b, p + 2); p += 4; if (k === 1) { r.data.alpn = []; for (let q = p; q < p + l; q += b[q] + 1) r.data.alpn.push(U.text(b.slice(q + 1, q + 1 + b[q]))); } p += l; } }
          else if (len) r.data = nom();
          p = e; m[S].push(r); m.pos.push([S, i, s, e]);
        }
      });
      return m;
    },
    texte: r => r.type === 'SOA' ? `${r.data.mname} ${r.data.rname} ${r.data.serial} ${r.data.refresh} ${r.data.retry} ${r.data.expire} ${r.data.minimum}`
      : r.type === 'MX' ? r.pref + ' ' + r.data : ['DS', 'DNSKEY', 'RRSIG'].includes(r.type) ? RX.dnssec.texte(r): r.type === 'CAA' ? `${r.data.flags} ${r.data.tag} "${r.data.value}"` : r.type === 'HTTPS' ? `${r.data.prio} ${r.data.cible}${r.data.alpn ? ` alpn="${r.data.alpn.join(',')}"` : ''}` : r.type === 'TXT' ? '"' + r.data + '"' : r.data,
  };

  /* ================= DHCP ================= */
  const DHCPT = ['', 'DISCOVER', 'OFFER', 'REQUEST', 'DECLINE', 'ACK', 'NAK', 'RELEASE', 'INFORM'];
  const OPT = { 1: 'mask', 3: 'routeur', 6: 'dns', 12: 'hote', 15: 'domaine', 50: 'demandee', 51: 'bail', 53: 'type', 54: 'serveur', 55: 'params' };
  const OPTN = {}; for (const k in OPT) OPTN[OPT[k]] = +k;
  const OPTL = { mask: 'Masque de sous-réseau', routeur: 'Passerelle (routeur)', dns: 'Serveurs DNS', hote: 'Nom de la machine', domaine: 'Nom de domaine', demandee: 'Adresse IP demandée', bail: 'Durée du bail (s)', type: 'Type de message DHCP', serveur: 'Identifiant du serveur', params: 'Paramètres demandés' };
  const dhcp = {
    T: DHCPT,
    encode(m) {
      const b = new Uint8Array(240); b[0] = m.op; b[1] = 1; b[2] = 6; b.set(u32(m.xid), 4); if (m.diffusion) b[10] = 0x80;
      const a = (x, o) => b.set(IP.bytes(x || '0.0.0.0'), o);
      a(m.ciaddr, 12); a(m.yiaddr, 16); a(m.siaddr, 20); a(m.giaddr, 24); b.set(MAC.bytes(m.chaddr), 28); b.set([0x63, 0x82, 0x53, 0x63], 236);
      const o = [], opt = (k, v) => o.push(OPTN[k], v.length, ...v);
      opt('type', [DHCPT.indexOf(m.type)]);
      for (const k of ['serveur', 'demandee', 'mask', 'routeur']) if (m[k]) opt(k, IP.bytes(m[k]));
      if (m.dns && m.dns.length) opt('dns', [].concat(...m.dns.map(IP.bytes)));
      if (m.domaine) opt('domaine', [...U.utf8(m.domaine)]);
      if (m.hote) opt('hote', [...U.utf8(m.hote)]);
      if (m.bail) opt('bail', u32(m.bail));
      if (m.params) opt('params', m.params);
      o.push(255);
      return concat(b, o);
    },
    decode(b) {
      const a = o => IP.from(b, o), m = { op: b[0], xid: r32(b, 4), diffusion: !!(b[10] & 0x80), ciaddr: a(12), yiaddr: a(16), siaddr: a(20), giaddr: a(24), chaddr: MAC.str(b, 28), opts: [] };
      for (let p = 240; p < b.length && b[p] !== 255;) {
        if (b[p] === 0) { p++; continue; }
        const k = OPT[b[p]], n = b[p + 1], v = b.slice(p + 2, p + 2 + n); let x;
        if (k === 'type') x = DHCPT[v[0]];
        else if (k === 'bail') x = r32(v, 0);
        else if (k === 'hote' || k === 'domaine') x = U.text(v);
        else if (k === 'dns') { x = []; for (let i = 0; i < n; i += 4) x.push(IP.from(v, i)); }
        else if (k === 'params') x = Array.from(v);
        else if (n === 4) x = IP.from(v, 0);
        if (k) { m[k] = x; m.opts.push([k, OPTL[k], x, p, p + 2 + n]); }
        p += 2 + n;
      }
      return m;
    },
  };

  /* ================= construction ================= */
  const FL = { F: 1, S: 2, R: 4, P: 8, A: 16, U: 32, E: 64, C: 128 };
  const flagsN = s => { let n = 0; for (const c of s) n |= FL[c] || 0; return n; };
  const flagsS = n => 'FSRPAU'.split('').filter(c => n & FL[c]).join('');
  const pseudo = (ip, proto, len) => {
    const b = IP.v(ip.src) === 6 ? concat(IP.bytes(ip.src), IP.bytes(ip.dst), u32(len), [0, 0, 0, proto])
      : concat(IP.bytes(ip.src), IP.bytes(ip.dst), [0, proto], u16(len));
    let s = 0; for (let i = 0; i < b.length; i += 2) s += (b[i] << 8) | b[i + 1]; return s;
  };

  /* Le contenu d'un datagramme IP (segment TCP, datagramme UDP ou message ICMP). */
  function segment(p) {
    if (p.tcp) {
      const t = p.tcp, o = []; if (t.mss) o.push(2, 4, ...u16(t.mss));
      if (t.sackOk) o.push(4, 2); if (t.wscale !== undefined) o.push(3, 3, t.wscale); while (o.length % 4) o.push(1);
      const h = 20 + o.length, b = concat(u16(t.sport), u16(t.dport), u32(t.seq), u32(t.ack || 0), [(h / 4) << 4, flagsN(t.flags)], u16(t.win === undefined ? 64240 : t.win), [0, 0, 0, 0], o, p.data || VIDE);
      b.set(u16(U.cksum(b, 0, b.length, pseudo(p.ip, 6, b.length))), 16); return b;
    }
    if (p.udp) {
      const d = p.data || VIDE, n = 8 + d.length, b = concat(u16(p.udp.sport), u16(p.udp.dport), u16(n), [0, 0], d);
      b.set(u16(U.cksum(b, 0, n, pseudo(p.ip, 17, n)) || 0xffff), 6); return b;
    }
    if (p.icmp) {
      const c = p.icmp, v6 = IP.v(p.ip.src) === 6; let reste;
      if (c.id !== undefined) reste = [...u16(c.id), ...u16(c.seq)];
      else if (c.gw) reste = IP.bytes(c.gw);
      else if (c.mtu) reste = v6 ? u32(c.mtu) : [0, 0, ...u16(c.mtu)];
      else if (c.reste) reste = c.reste; else reste = [0, 0, 0, 0];
      const b = concat([c.type, c.code || 0, 0, 0], reste, p.data || VIDE);
      b.set(u16(U.cksum(b, 0, b.length, v6 ? pseudo(p.ip, 58, b.length) : 0)), 2); return b;
    }
    return p.data || VIDE;
  }
  function paquet(p) {
    const i = p.ip, seg = p.brut || segment(p);
    const proto = i.proto || (p.tcp ? 6 : p.udp ? 17 : p.icmp ? (IP.v(i.src) === 6 ? 58 : 1) : 0);
    if (IP.v(i.src) === 6) return concat([0x60, 0, 0, 0], u16(seg.length), [proto, i.ttl], IP.bytes(i.src), IP.bytes(i.dst), seg);
    const n = 20 + seg.length, fr = (i.df ? 0x4000 : 0) | (i.mf ? 0x2000 : 0) | ((i.off || 0) >> 3);
    const h = concat([0x45, i.tos || 0], u16(n), u16(i.id || 0), u16(fr), [i.ttl, proto, 0, 0], IP.bytes(i.src), IP.bytes(i.dst));
    h.set(u16(U.cksum(h)), 10); return concat(h, seg);
  }
  function construire(p) {
    const e = p.eth, t = p.vlan ? [0x81, 0, ...u16((p.vlan.pcp || 0) << 13 | p.vlan.id)] : [];
    let c, type;
    if (p.arp) { const a = p.arp; type = TYPE.ARP; c = concat([0, 1, 8, 0, 6, 4], u16(a.op), MAC.bytes(a.sha), IP.bytes(a.spa), MAC.bytes(a.tha || '00:00:00:00:00:00'), IP.bytes(a.tpa)); }
    else if (p.ip) { c = paquet(p); type = IP.v(p.ip.src) === 6 ? TYPE.IP6 : TYPE.IP4; }
    else { c = p.data || VIDE; type = e.type || 0x88b5; }
    let b = concat(MAC.bytes(e.dst), MAC.bytes(e.src), t, u16(type), c);
    return sceller(b.length < 60 ? concat(b, new Uint8Array(60 - b.length)) : b);
  }
  /* Ajoute le CRC (FCS) en fin de trame, poids faible d'abord comme sur le câble. */
  function sceller(b) { const c = U.crc32(b); return concat(b, [c & 255, (c >>> 8) & 255, (c >>> 16) & 255, c >>> 24]); }
  const crcOk = b => { const n = b.length - 4, c = U.crc32(b, 0, n); return ((b[n] | b[n + 1] << 8 | b[n + 2] << 16 | b[n + 3] << 24) >>> 0) === c; };

  /* ================= lecture ================= */
  function lireIP(b, o, fin, p) {
    p = p || {};
    if ((b[o] >> 4) === 6) {
      p.ip = { v: 6, ttl: b[o + 7], proto: b[o + 6], src: IP.from(b, o + 8, 6), dst: IP.from(b, o + 24, 6), len: 40 + r16(b, o + 4), hl: 40 };
    } else {
      const f = r16(b, o + 6);
      p.ip = { v: 4, tos: b[o + 1], len: r16(b, o + 2), id: r16(b, o + 4), df: !!(f & 0x4000), mf: !!(f & 0x2000), off: (f & 0x1fff) << 3, ttl: b[o + 8], proto: b[o + 9], src: IP.from(b, o + 12), dst: IP.from(b, o + 16), hl: (b[o] & 15) * 4 };
      p.ipOk = U.cksum(b, o, o + p.ip.hl) === 0;
    }
    const s = o + p.ip.hl, e = Math.min(fin, o + p.ip.len); p.segPos = s; p.segFin = e;
    if (p.ip.v === 4 && (p.ip.off || p.ip.mf)) { p.frag = true; p.brut = b.slice(s, e); if (p.ip.off) return p; }
    const pr = p.ip.proto;
    if (pr === 6 && e - s >= 14) {
      const h = (b[s + 12] >> 4) * 4 || 20, t = p.tcp = { sport: r16(b, s), dport: r16(b, s + 2), seq: r32(b, s + 4), ack: r32(b, s + 8), flags: flagsS(b[s + 13]), win: r16(b, s + 14), hl: h };
      for (let q = s + 20; q < s + h && q < e;) { const k = b[q]; if (k === 0) break; if (k === 1) { q++; continue; } if (k === 2) t.mss = r16(b, q + 2); if (k === 3) t.wscale = b[q + 2]; if (k === 4) t.sackOk = true; q += b[q + 1] || 1; }
      p.data = b.slice(s + h, e);
    } else if ((pr === 6 || pr === 17) && e - s >= 8 && pr === 17) { p.udp = { sport: r16(b, s), dport: r16(b, s + 2), len: r16(b, s + 4) }; p.data = b.slice(s + 8, e); }
    else if (pr === 6 && e - s >= 8) { p.tcp = { sport: r16(b, s), dport: r16(b, s + 2), seq: r32(b, s + 4), ack: 0, flags: '', hl: 20 }; p.data = VIDE; }
    else if (pr === 1 || pr === 58) {
      const c = p.icmp = { type: b[s], code: b[s + 1] }, v6 = pr === 58, echo = v6 ? c.type === 128 || c.type === 129 : c.type === 0 || c.type === 8;
      p.data = b.slice(s + 8, e);
      if (echo) { c.id = r16(b, s + 4); c.seq = r16(b, s + 6); }
      else if (!v6 && c.type === 5) c.gw = IP.from(b, s + 4);
      else { c.reste = Array.from(b.slice(s + 4, s + 8)); if (!v6 && c.type === 3 && c.code === 4) c.mtu = r16(b, s + 6); if (v6 && c.type === 2) c.mtu = r32(b, s + 4); }
      if ((!v6 && (c.type === 3 || c.type === 5 || c.type === 11)) || (v6 && c.type < 5)) { try { c.inner = lireIP(b, s + 8, e, {}); } catch (x) { } }
    } else p.data = b.slice(s, e);
    return p;
  }
  function lire(b) {
    const p = { eth: { dst: MAC.str(b, 0), src: MAC.str(b, 6) } }; let o = 12, t = r16(b, o);
    if (t === TYPE.VLAN) { const v = r16(b, 14); p.vlan = { id: v & 4095, pcp: v >> 13 }; o = 16; t = r16(b, o); }
    p.eth.type = t; o += 2; p.l3 = o; const fin = b.length - 4;
    if (t === TYPE.ARP) p.arp = { op: r16(b, o + 6), sha: MAC.str(b, o + 8), spa: IP.from(b, o + 14), tha: MAC.str(b, o + 18), tpa: IP.from(b, o + 24) };
    else if (t === TYPE.IP4 || t === TYPE.IP6) lireIP(b, o, fin, p);
    else p.data = b.slice(o, fin);
    return p;
  }
  const etiqueter = (b, vid) => { const n = b.slice(0, b.length - 4); return sceller(concat(n.slice(0, 12), [0x81, 0], u16(vid), n.slice(12))); };
  const desetiqueter = b => r16(b, 12) !== TYPE.VLAN ? b : sceller(concat(b.slice(0, 12), b.slice(16, b.length - 4)));

  /* ================= noms lisibles ================= */
  const ICMP4 = { 0: 'Réponse écho (pong)', 3: 'Destination inaccessible', 4: 'Ralentissement (obsolète)', 5: 'Redirection', 8: 'Demande d\'écho (ping)', 11: 'Durée de vie expirée', 12: 'Problème de paramètre' };
  const ICMP3 = ['réseau inaccessible', 'hôte inaccessible', 'protocole inaccessible', 'port inaccessible', 'fragmentation nécessaire mais interdite (DF)', 'échec de la route source', 'réseau inconnu', 'hôte inconnu', '', 'réseau interdit par l\'administrateur', 'hôte interdit par l\'administrateur', '', '', 'communication interdite par un filtre'];
  const ICMP6 = { 1: 'Destination inaccessible', 2: 'Paquet trop gros', 3: 'Durée de vie expirée', 128: 'Demande d\'écho (ping)', 129: 'Réponse écho (pong)', 133: 'Sollicitation de routeur (RS)', 134: 'Annonce de routeur (RA)', 135: 'Sollicitation de voisin (NS)', 136: 'Annonce de voisin (NA)' };
  const nomICMP = (c, v6) => { const n = (v6 ? ICMP6 : ICMP4)[c.type] || 'type ' + c.type; return !v6 && c.type === 3 ? n + ' : ' + (ICMP3[c.code] || 'code ' + c.code) : !v6 && c.type === 11 && c.code === 1 ? 'Délai de réassemblage dépassé' : n; };
  const PORTS = { 7: 'echo', 20: 'ftp-data', 21: 'ftp', 22: 'ssh', 23: 'telnet', 25: 'smtp', 53: 'domain', 67: 'bootps', 68: 'bootpc', 80: 'http', 110: 'pop3', 123: 'ntp', 143: 'imap', 443: 'https', 465: 'smtps', 587: 'submission', 993: 'imaps', 995: 'pop3s', 3306: 'mysql', 3389: 'ms-wbt-server', 5432: 'postgresql', 8080: 'http-alt' };

  function appli(p) {
    if (!p.data || !p.data.length || p.frag) return null;
    const a = p.tcp || p.udp; if (!a) return null; const sur = n => a.sport === n || a.dport === n;
    try {
      if (p.udp && sur(53)) return { k: 'dns', m: dns.decode(p.data), o: 0 };
      if (p.tcp && sur(53) && p.data.length > 14) return { k: 'dns', m: dns.decode(p.data.slice(2)), o: 2 };
      if (p.udp && (sur(67) || sur(68))) return { k: 'dhcp', m: dhcp.decode(p.data), o: 0 };
      if (p.udp && sur(443) && (p.data[0] & 0x40) && RX.quic) { const L = RX.quic.lire(p.data); if (L.length) return { k: 'quic', m: L, o: 0 }; }
      if (p.tcp && p.data[0] >= 20 && p.data[0] <= 23 && p.data[1] === 3) return { k: 'tls', m: null, o: 0 };
      if (p.tcp) { const t = U.text(p.data); if (/^(GET|POST|HEAD|PUT|DELETE|OPTIONS) \S+ HTTP\/|^HTTP\/\d/.test(t)) return { k: 'http', m: t, o: 0 }; return { k: 'texte', m: t, o: 0 }; }
    } catch (e) { }
    return { k: 'data', m: p.data, o: 0 };
  }

  /* Résumé d'une trame en une ligne. */
  function resume(b) {
    const p = b instanceof Uint8Array ? lire(b) : b;
    if (p.arp) return p.arp.op === 1 ? (p.arp.spa === p.arp.tpa ? `ARP : annonce, « ${p.arp.spa} c'est moi »` : `ARP : qui a ${p.arp.tpa} ? répondre à ${p.arp.spa}`) : `ARP : ${p.arp.spa} est à ${p.arp.sha}`;
    if (!p.ip) return 'Trame de type 0x' + U.hex(p.eth.type, 4);
    if (p.ip.off) return `Fragment IP, suite à l'octet ${p.ip.off}`;
    if (p.icmp) return (p.ip.v === 6 ? 'ICMPv6 : ' : 'ICMP : ') + nomICMP(p.icmp, p.ip.v === 6) + (p.icmp.seq !== undefined ? ` n° ${p.icmp.seq}` : '');
    const a = appli(p);
    if (a && a.k === 'dns') { const m = a.m, q = m.qd[0] || { name: '?', type: '' }; return m.qr ? `DNS : réponse ${q.type} ${q.name} ${m.rcode ? RCODE[m.rcode] : m.an.length ? '→ ' + dns.texte(m.an.filter(r => r.type !== 'RRSIG').pop() || m.an[0]) : m.ns.some(r => r.type === 'NS') ? '(renvoi)' : '(vide)'}` : `DNS : question ${q.type} ${q.name}`; }
    if (a && a.k === 'dhcp') return 'DHCP : ' + a.m.type;
    if (a && a.k === 'http') return 'HTTP : ' + a.m.split('\r\n')[0];
    if (a && a.k === 'tls') return 'TLS : ' + nomTLS(p.data);
    if (a && a.k === 'quic') { const L = a.m, i = L.find(x => x.t === 0), f = i && RX.quic.trames(i), ch = f && f.find(x => x[1] === 'ClientHello'); return 'QUIC : ' + L.map(x => x.type).join(' + ') + (ch ? ` (ClientHello, ${ch[2].sni})` : f && f.some(x => x[1] === 'ServerHello') ? ' (ServerHello)' : L.every(x => !x.long) ? ' (chiffré)' : ''); }
    if (p.tcp) return `TCP : ${nomFlags(p.tcp.flags)}${p.data.length ? ', ' + p.data.length + ' octets' : ''}`;
    if (p.udp) return `UDP : ${p.udp.sport} → ${p.udp.dport}, ${p.data.length} octets`;
    if (p.ip.proto === 89) { try { const m = JSON.parse(U.text(p.data)); return m.t === 1 ? `OSPF : Hello de ${m.rid}` : `OSPF : mise à jour, ${(m.lsas || []).length} fiche(s)`; } catch (e) { return 'OSPF'; } }
    return 'IP, protocole ' + p.ip.proto;
  }
  const nomFlags = f => f.split('').map(c => ({ S: 'SYN', A: 'ACK', F: 'FIN', R: 'RST', P: 'PSH', U: 'URG' }[c])).sort((a, b) => (a === 'ACK') - (b === 'ACK')).join('+') || 'aucun drapeau';
  const nomTLS = d => d[0] === 22 ? ({ 1: 'ClientHello', 2: 'ServerHello' }[d[5]] || 'poignée de main chiffrée') : d[0] === 23 ? 'données chiffrées' : d[0] === 21 ? 'alerte' : 'changement de chiffrement';

  /* ================= dissection détaillée, pour l'affichage ================= */
  function dissequer(b) {
    const C = [], p = lire(b), fin = b.length - 4;
    const couche = (id, L, nom, s, e) => { const c = { id, L, nom, s, e, champs: [], f(i, n, v, s, e, plus) { c.champs.push(Object.assign({ id: id + '.' + i, n, v: String(v), s, e }, plus)); return c; } }; C.push(c); return c; };
    const hx = (n, w) => '0x' + U.hex(n, w);
    const eth = couche('eth', 2, 'Ethernet II', 0, p.l3);
    eth.f('dst', 'MAC destination', p.eth.dst + (p.eth.dst === MAC.BCAST ? ' (tout le monde)' : ''), 0, 6).f('src', 'MAC source', p.eth.src, 6, 12);
    if (p.vlan) eth.f('vlan', 'Étiquette 802.1Q', 'VLAN ' + p.vlan.id, 12, 16);
    eth.f('type', 'Type (protocole au-dessus)', hx(p.eth.type, 4) + ({ [TYPE.IP4]: ' = IPv4', [TYPE.ARP]: ' = ARP', [TYPE.IP6]: ' = IPv6' }[p.eth.type] || ''), p.l3 - 2, p.l3);
    let utile = p.l3;
    if (p.arp) {
      const a = p.arp, o = p.l3; utile = o + 28;
      couche('arp', 3, 'ARP', o, o + 28).f('htype', 'Type de matériel', '1 = Ethernet', o, o + 2).f('ptype', 'Type de protocole', '0x0800 = IPv4', o + 2, o + 4).f('len', 'Longueurs d\'adresses', '6 et 4 octets', o + 4, o + 6)
        .f('op', 'Opération', a.op + (a.op === 1 ? ' = question' : ' = réponse'), o + 6, o + 8).f('sha', 'MAC de l\'émetteur', a.sha, o + 8, o + 14).f('spa', 'IP de l\'émetteur', a.spa, o + 14, o + 18)
        .f('tha', 'MAC de la cible', a.tha + (a.op === 1 ? ' (inconnue)' : ''), o + 18, o + 24).f('tpa', 'IP de la cible', a.tpa, o + 24, o + 28);
    }
    if (p.ip) { dissIP(b, p.l3, p, couche, hx); utile = Math.min(fin, p.l3 + p.ip.len); }
    if (utile < fin) couche('pad', 2, 'Bourrage', utile, fin).f('pad', 'Octets de bourrage', `${fin - utile} octets à zéro pour atteindre le minimum de 64`, utile, fin);
    couche('fcs', 2, 'Contrôle de la trame', fin, b.length).f('crc', 'CRC', hx(((b[fin] | b[fin + 1] << 8 | b[fin + 2] << 16 | b[fin + 3] << 24) >>> 0), 8) + (crcOk(b) ? ' (correct)' : ' (FAUX)'), fin, b.length);
    return { p, couches: C };
  }
  function dissIP(b, o, p, couche, hx, dans) {
    const i = p.ip, pf = dans ? 'i' : '', PN = { 1: 'ICMP', 6: 'TCP', 17: 'UDP', 58: 'ICMPv6', 89: 'OSPF' };
    if (i.v === 6) couche(pf + 'ip6', 3, dans ? 'Paquet d\'origine : IPv6' : 'IPv6', o, o + 40).f('v', 'Version', 6, o, o + 1).f('flow', 'Classe et étiquette de flux', 0, o + 1, o + 4).f('len', 'Longueur des données', i.len - 40, o + 4, o + 6).f('proto', 'En-tête suivant', i.proto + ' = ' + (PN[i.proto] || '?'), o + 6, o + 7).f('ttl', 'Limite de sauts', i.ttl, o + 7, o + 8).f('src', 'IP source', i.src, o + 8, o + 24).f('dst', 'IP destination', i.dst, o + 24, o + 40);
    else {
      const f = [i.df ? 'DF (ne pas fragmenter)' : '', i.mf ? 'MF (il y a une suite)' : ''].filter(Boolean).join(', ') || 'aucun';
      couche(pf + 'ip', 3, dans ? 'Paquet d\'origine : IPv4' : 'IPv4', o, o + i.hl).f('v', 'Version et longueur d\'en-tête', '4, ' + i.hl + ' octets', o, o + 1).f('tos', 'Qualité de service (DSCP)', i.tos, o + 1, o + 2).f('len', 'Longueur totale', i.len + ' octets', o + 2, o + 4).f('id', 'Identification', i.id, o + 4, o + 6)
        .f('frag', 'Drapeaux et position', f + (i.off ? ', position ' + i.off : ''), o + 6, o + 8).f('ttl', 'TTL (durée de vie)', i.ttl, o + 8, o + 9).f('proto', 'Protocole au-dessus', i.proto + ' = ' + (PN[i.proto] || '?'), o + 9, o + 10)
        .f('sum', 'Somme de contrôle', hx(r16(b, o + 10), 4) + (dans ? '' : p.ipOk ? ' (correcte)' : ' (FAUSSE)'), o + 10, o + 12).f('src', 'IP source', i.src, o + 12, o + 16).f('dst', 'IP destination', i.dst, o + 16, o + 20);
    }
    const s = p.segPos, e = p.segFin;
    if (i.off) { couche('frag', 3, 'Suite du fragment', s, e).f('data', 'Données', (e - s) + ' octets', s, e); return; }
    if (p.tcp) {
      const t = p.tcp, c = couche(pf + 'tcp', 4, 'TCP', s, Math.min(e, s + t.hl)); c.f('sport', 'Port source', t.sport, s, s + 2).f('dport', 'Port destination', t.dport, s + 2, s + 4).f('seq', 'Numéro de séquence', t.seq, s + 4, s + 8);
      if (!dans || e - s >= 20) { c.f('ack', 'Numéro d\'acquittement', t.ack, s + 8, s + 12).f('hl', 'Longueur d\'en-tête', t.hl + ' octets', s + 12, s + 13).f('flags', 'Drapeaux', nomFlags(t.flags), s + 13, s + 14).f('win', 'Fenêtre', t.win, s + 14, s + 16).f('sum', 'Somme de contrôle', hx(r16(b, s + 16), 4), s + 16, s + 18).f('urg', 'Pointeur urgent', 0, s + 18, s + 20); if (t.hl > 20) c.f('opt', 'Options', [t.mss ? 'MSS ' + t.mss : '', t.sackOk ? 'SACK' : '', t.wscale !== undefined ? 'échelle ×' + (1 << t.wscale) : ''].filter(Boolean).join(', '), s + 20, s + t.hl); }
    }
    if (p.udp) couche(pf + 'udp', 4, 'UDP', s, s + 8).f('sport', 'Port source', p.udp.sport, s, s + 2).f('dport', 'Port destination', p.udp.dport, s + 2, s + 4).f('len', 'Longueur', p.udp.len + ' octets', s + 4, s + 6).f('sum', 'Somme de contrôle', hx(r16(b, s + 6), 4), s + 6, s + 8);
    if (p.icmp) {
      const c = p.icmp, v6 = i.v === 6, L = couche(pf + (v6 ? 'icmp6' : 'icmp'), 3, v6 ? 'ICMPv6' : 'ICMP', s, s + 8);
      L.f('type', 'Type', c.type + ' = ' + ((v6 ? ICMP6 : ICMP4)[c.type] || '?'), s, s + 1).f('code', 'Code', c.code + (!v6 && c.type === 3 ? ' = ' + (ICMP3[c.code] || '') : ''), s + 1, s + 2).f('sum', 'Somme de contrôle', hx(r16(b, s + 2), 4), s + 2, s + 4);
      if (c.id !== undefined) L.f('id', 'Identifiant', c.id, s + 4, s + 6).f('seq', 'Numéro de séquence', c.seq, s + 6, s + 8);
      else if (c.gw) L.f('gw', 'Meilleure passerelle', c.gw, s + 4, s + 8);
      else L.f('reste', 'Reste de l\'en-tête', c.mtu ? 'MTU ' + c.mtu : 'inutilisé', s + 4, s + 8);
      if (c.inner) { if (!dans) dissIP(b, s + 8, c.inner, couche, hx, true); return; }
      if (v6 && (c.type === 135 || c.type === 136)) { const N = couche('ndp', 3, 'Découverte de voisins', s + 8, e).f('cible', 'Adresse cible', IP.from(b, s + 8, 6), s + 8, s + 24); if (e - s >= 32) N.f('ll', c.type === 135 ? 'MAC de l\'émetteur' : 'MAC de la cible', MAC.str(b, s + 26), s + 24, s + 32); return; }
      if (v6 && c.type === 134) { const N = couche('ra', 3, 'Annonce de routeur', s + 8, e); for (let q = s + 16; q < e; q += b[q + 1] * 8 || 8) if (b[q] === 3) N.f('pre', 'Préfixe annoncé', IP.from(b, q + 16, 6) + '/' + b[q + 2], q, q + 32); return; }
      if (e > s + 8) couche('data', 7, 'Données du ping', s + 8, e).f('data', 'Contenu', (e - s - 8) + ' octets de remplissage', s + 8, e);
      return;
    }
    if (dans || !p.data || !p.data.length) return;
    const d = e - p.data.length, a = appli(p);
    if (i.proto === 89) { let m = null; try { m = JSON.parse(U.text(p.data)); } catch (x) { } if (m) { const c = couche('ospf', 3, 'OSPF : ' + ({ 1: 'Hello', 4: 'mise à jour des liens (LS-Update)' }[m.t] || 'type ' + m.t), d, e).f('rid', 'Routeur qui envoie (Router ID)', m.rid, d, e).f('aire', 'Zone (area)', m.aire || '0.0.0.0', d, e); if (m.t === 1) c.f('timers', 'Minuteries', `Hello toutes les ${m.hello} s, déclaré mort après ${m.dead} s`, d, e).f('masque', 'Masque du réseau', m.masque, d, e).f('vus', 'Voisins déjà entendus', (m.vus || []).join(', ') || 'aucun', d, e); else for (const l of m.lsas || []) c.f('lsa', 'Fiche du routeur ' + l.rid, l.liens.map(x => x.type === 'rtr' ? `voisin ${x.rid} (coût ${x.cout})` : `réseau ${x.net}/${x.p} (coût ${x.cout})`).join(', '), d, e); return; } }
    if (!a || a.k === 'data' || a.k === 'texte') { couche('data', 7, 'Données', d, e).f('data', 'Contenu', a && a.k === 'texte' ? a.m.replace(/\r?\n/g, ' ⏎ ').slice(0, 400) : p.data.length + ' octets', d, e); return; }
    if (a.k === 'dns') {
      const m = a.m, q = d + a.o, c = couche('dns', 7, 'DNS', d, e);
      if (a.o) c.f('len', 'Longueur du message', p.data.length - 2, d, d + 2);
      c.f('id', 'Identifiant', hx(m.id, 4), q, q + 2).f('flags', 'Drapeaux', [m.qr ? 'réponse' : 'question', m.aa ? 'fait autorité (AA)' : '', m.rd ? 'récursion demandée (RD)' : '', m.ra ? 'récursion possible (RA)' : '', RCODE[m.rcode]].filter(Boolean).join(', '), q + 2, q + 4).f('n', 'Compteurs', `${m.qd.length} question, ${m.an.length} réponse, ${m.ns.length} autorité, ${m.ar.length} additionnel`, q + 4, q + 12);
      for (const [S, n, x, y] of m.pos) { const r = m[S][n]; c.f(S, { qd: 'Question', an: 'Réponse', ns: 'Autorité', ar: 'Additionnel' }[S], S === 'qd' ? `${r.type} ${r.name}` : `${r.name} ${r.ttl} ${r.type} ${dns.texte(r)}`, q + x, q + y); }
    } else if (a.k === 'dhcp') {
      const m = a.m, c = couche('dhcp', 7, 'DHCP', d, e);
      c.f('op', 'Sens', m.op === 1 ? '1 = du client' : '2 = du serveur', d, d + 1).f('xid', 'Numéro de transaction', hx(m.xid, 8), d + 4, d + 8).f('ciaddr', 'IP actuelle du client', m.ciaddr, d + 12, d + 16).f('yiaddr', '« Votre » adresse IP', m.yiaddr, d + 16, d + 20).f('hops', 'Relais traversés', String(b[d + 3]), d + 3, d + 4).f('giaddr', 'Adresse du relais', m.giaddr === '0.0.0.0' ? '0.0.0.0 (pas de relais)' : m.giaddr, d + 24, d + 28).f('chaddr', 'MAC du client', m.chaddr, d + 28, d + 34);
      for (const [k, n, v, x, y] of m.opts) c.f(k, n, Array.isArray(v) ? v.join(', ') : v, d + x, d + y);
    } else if (a.k === 'http') {
      const c = couche('http', 7, 'HTTP', d, e), b0 = p.data; let x = 0, n = 0;
      for (let k = 0; k < b0.length; k++) if (b0[k] === 10) { const l = U.text(b0.slice(x, k)).trim(); if (!l) { c.f('vide', 'Ligne vide', 'fin des en-têtes', d + x, d + k + 1); x = k + 1; break; } const j = l.indexOf(':'); if (n++ === 0) c.f('l1', l.startsWith('HTTP') ? 'Ligne d\'état' : 'Requête', l, d + x, d + k + 1); else c.f('h', l.slice(0, j), l.slice(j + 1).trim(), d + x, d + k + 1); x = k + 1; }
      if (x < b0.length) c.f('corps', 'Corps', U.text(b0.slice(x)).replace(/\s+/g, ' ').slice(0, 300), d + x, e);
    } else if (a.k === 'quic') {
      const Q = RX.quic;
      for (const q of a.m) {
        const c = couche('quic', 4, q.long ? `QUIC, paquet ${q.type}` : 'QUIC, paquet 1-RTT (en-tête court)', d + q.s, d + q.e), x = q.pos;
        c.f('forme', 'Forme', q.long ? `en-tête long, type ${q.type}` : 'en-tête court : la connexion est établie', d + q.s, d + q.s + 1);
        if (q.long) c.f('v', 'Version', '1 (QUIC v1, RFC 9000)', d + x.v, d + x.v + 4);
        c.f('dcid', 'Identifiant de destination', Q.hex(q.dcid), d + x.dcid, d + x.dcid + q.dcid.length);
        if (q.long) c.f('scid', 'Identifiant de source', Q.hex(q.scid), d + x.scid, d + x.scid + q.scid.length);
        c.f('pn', 'Numéro de paquet', q.pn, d + x.pn, d + x.pn + 2);
        const f = Q.trames(q); c.f('contenu', 'Contenu', f ? `${Q.nomTrames(f)}. Protégé par une clé que tout le monde peut calculer${f.some(x => x[1] === 'ClientHello') ? ' : le nom du site, ' + (f.find(x => x[1] === 'ClientHello')[2].sni) + ', reste lisible' : ''}.` : 'chiffré : seuls le client et le serveur peuvent le lire', d + x.c, d + q.e);
      }
    } else if (a.k === 'tls') {
      const c = couche('tls', 7, 'TLS', d, e); let q = 0;
      while (q + 5 <= p.data.length) {
        const n = r16(p.data, q + 3), sub = p.data.slice(q), ch = sub[0] === 22 && sub[5] === 1;
        c.f('rec', nomTLS(sub), ch && p.sni === undefined ? 'nom demandé visible en clair : ' + sniDe(sub) : n + ' octets' + (sub[0] === 23 ? ' illisibles pour un espion' : ''), d + q, Math.min(e, d + q + 5 + n)); q += 5 + n;
      }
    }
  }
  function sniDe(d) { const t = U.text(d), m = t.match(/[a-z0-9-]+(\.[a-z0-9-]+)+/i); return m ? m[0] : '?'; }

  /* ================= Wi-Fi : la trame telle qu'elle passe dans l'air (802.11) =================
     Le système voit une carte Wi-Fi comme une carte Ethernet : il lui donne une trame Ethernet, et c'est la pile Wi-Fi
     (le pilote et la puce) qui la récrit pour l'air, avec trois adresses (ou quatre entre deux bornes), puis la chiffre.
     o = { sens: 'versBorne' | 'depuisBorne' | 'relais', bssid, ra, ta, protege, seq }.
     Le chiffrement du simulateur n'est pas un vrai AES : il brouille les octets pour montrer qu'ils sont illisibles. */
  function radio(eth, o = {}) {
    const p = lire(eth); if (!p || !p.eth) return null;
    const fin = eth.length - 4, bout = p.ip ? Math.min(fin, p.l3 + p.ip.len) : p.arp ? p.l3 + 28 : fin;
    const da = MAC.bytes(p.eth.dst), sa = MAC.bytes(p.eth.src), B = MAC.bytes(o.bssid || p.eth.src), wds = o.sens === 'relais';
    const ds = o.sens === 'versBorne' ? 1 : o.sens === 'depuisBorne' ? 2 : 3, prot = !!o.protege, seq = (o.seq || 0) & 4095;
    const a1 = wds ? MAC.bytes(o.ra) : ds === 1 ? B : da, a2 = wds ? MAC.bytes(o.ta) : ds === 1 ? sa : B, a3 = wds ? da : ds === 1 ? da : sa;
    const tete = [0x88, ds | (prot ? 0x40 : 0), 44, 0, ...a1, ...a2, ...a3, (seq << 4) & 255, seq >> 4, ...(wds ? sa : []), 0, 0];
    const corps = [0xaa, 0xaa, 0x03, 0, 0, 0, p.eth.type >> 8, p.eth.type & 255, ...eth.slice(p.l3, bout)];
    let r;
    if (prot) {
      const pn = (o.seq || 0) + 1, ccmp = [pn & 255, (pn >> 8) & 255, 0, 0x20, 0, 0, 0, 0];
      let x = (pn * 2654435761 ^ 0x9e3779b9) >>> 0; const brouille = corps.map(v => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return v ^ (x & 255); });
      const mic = []; for (let i = 0; i < 8; i++) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; mic.push(x & 255); }
      r = Uint8Array.from([...tete, ...ccmp, ...brouille, ...mic]);
    } else r = Uint8Array.from([...tete, ...corps]);
    const t = sceller(r); t.radio = { ds, wds, prot, tete: tete.length, corps: corps.length, eth: p, seq };
    return t;
  }
  /* Les champs d'une trame Wi-Fi, comme dissequer() pour Ethernet. */
  function dissequerRadio(b) {
    const R = b.radio, C = [], couche = (id, L, nom, s, e) => { const c = { id, L, nom, s, e, champs: [], f(i, n, v, s, e) { c.champs.push({ id: id + '.' + i, n, v: String(v), s, e }); return c; } }; C.push(c); return c; };
    const m = o => MAC.str(b, o), hx = (n, w) => '0x' + U.hex(n, w), ds = R.ds, nomDS = ['', 'vers la borne (To DS)', 'depuis la borne (From DS)', 'de borne à borne (To DS + From DS)'][ds];
    const w = couche('wlan', 2, 'Wi-Fi 802.11 (en-tête radio)', 0, R.tete);
    w.f('fc', 'Contrôle de trame', `données QoS, ${nomDS}${R.prot ? ', chiffrée' : ''}`, 0, 2).f('dur', 'Durée réservée', '44 µs : le temps de l\'accusé de réception', 2, 4);
    const N = R.wds ? ['Adresse 1 : borne qui reçoit', 'Adresse 2 : borne qui émet', 'Adresse 3 : destination finale', 'Adresse 4 : source d\'origine'] : ds === 1 ? ['Adresse 1 : la borne (BSSID)', 'Adresse 2 : l\'émetteur', 'Adresse 3 : la destination finale'] : ['Adresse 1 : le destinataire', 'Adresse 2 : la borne (BSSID)', 'Adresse 3 : la source d\'origine'];
    w.f('a1', N[0], m(4), 4, 10).f('a2', N[1], m(10), 10, 16).f('a3', N[2], m(16), 16, 22).f('seq', 'Numéro de séquence', R.seq, 22, 24);
    if (R.wds) w.f('a4', N[3], m(24), 24, 30);
    w.f('qos', 'Contrôle QoS', 'priorité 0 (ordinaire)', R.tete - 2, R.tete);
    let o = R.tete;
    if (R.prot) { couche('ccmp', 2, 'Chiffrement (en-tête CCMP)', o, o + 8).f('pn', 'Numéro de paquet', b[o] | b[o + 1] << 8, o, o + 2).f('cle', 'Clé utilisée', 'n° 0, numéro étendu', o + 3, o + 4); o += 8;
      couche('chif', 3, 'Contenu chiffré', o, o + R.corps).f('x', 'Données', `${R.corps} octets illisibles sans la clé du Wi-Fi (étiquette LLC, puis le paquet ${R.eth.ip ? 'IP' : R.eth.arp ? 'ARP' : ''})`, o, o + R.corps); o += R.corps;
      couche('mic', 2, 'Sceau d\'intégrité (MIC)', o, o + 8).f('mic', 'MIC', '8 octets : prouve que personne n\'a modifié la trame', o, o + 8); o += 8;
    } else {
      couche('llc', 2, 'Étiquette LLC/SNAP', o, o + 8).f('snap', 'En-tête SNAP', 'aa aa 03 00 00 00', o, o + 6).f('type', 'Type (protocole au-dessus)', hx(R.eth.eth.type, 4) + ({ [TYPE.IP4]: ' = IPv4', [TYPE.ARP]: ' = ARP', [TYPE.IP6]: ' = IPv6' }[R.eth.eth.type] || ''), o + 6, o + 8); o += 8;
      couche('wdata', 3, R.eth.ip ? 'Le paquet IP' : 'Le message ARP', o, o + R.corps - 8).f('x', 'Contenu', `${R.corps - 8} octets, en clair : ce Wi-Fi n'est pas protégé`, o, o + R.corps - 8); o += R.corps - 8;
    }
    couche('fcs', 2, 'Contrôle de la trame', o, b.length).f('crc', 'CRC', hx(((b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0), 8) + (crcOk(b) ? ' (correct)' : ' (FAUX)'), o, b.length);
    return { p: R.eth, couches: C, resume: `Wi-Fi : ${nomDS}${R.prot ? ', chiffrée' : ''} · ${resume(R.eth)}` };
  }

  RX.codec = { TYPE, PROTO, PORTS, dns, dhcp, construire, paquet, segment, lire, lireIP, dissequer, resume, appli, crcOk, sceller, etiqueter, desetiqueter, nomICMP, nomFlags, nomTLS, radio, dissequerRadio };

  /* Sur un lien Wi-Fi du réseau simulé : qui est la borne, quel réseau, chiffré ou non ? Puis la trame dans l'air. */
  RX.radio = function (sim, e) {
    const l = e && e.lien && sim.liens.get(e.lien); if (!l || l.type !== 'wifi' || !e.bytes) return null;
    const moi = l.a.n.id === e.node ? l.a : l.b, lui = moi === l.a ? l.b : l.a, poste = x => !!(x.n.def && x.n.def.wifi) || /^wlan/.test(x.i) && !['switch', 'hub'].includes(x.n.type);
    const O = sim.ondes || [], macDe = x => { const n = x.n, o = O.find(w => w.ap === n.id) || (n.def && n.def.interne ? O.find(w => w.ap === 'box') : null); if (o) return o.bssid; const f = n.ifs && n.ifs.get && n.ifs.get(x.i); return (f && f.mac) || n.mac || '02:00:00:00:00:01'; };
    let sens, bssid, ra, ta;
    if (poste(moi) && !poste(lui)) { sens = 'versBorne'; bssid = (moi.n.def.wifi && moi.n.def.wifi.bssid) || macDe(lui); }
    else if (poste(lui) && !poste(moi)) { sens = 'depuisBorne'; bssid = (lui.n.def.wifi && lui.n.def.wifi.bssid) || macDe(moi); }
    else if (!poste(moi) && !poste(lui)) { sens = 'relais'; ra = macDe(lui); ta = macDe(moi); bssid = ta; }
    else { sens = 'versBorne'; bssid = macDe(lui); }
    const onde = O.find(w => w.bssid === bssid), protege = onde ? onde.sec !== '--' : true;
    const b = radio(e.bytes, { sens, bssid, ra, ta, protege, seq: (e.i || 0) % 4096 });
    return b ? { b, sens, bssid, onde, protege, borne: sens === 'versBorne' ? lui.n.id : sens === 'depuisBorne' ? moi.n.id : null } : null;
  };
})();

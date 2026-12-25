/* WireGuard : le VPN du noyau Linux. Une carte réseau virtuelle (wg0) ; ce qu'on y envoie est chiffré pour un pair,
   emballé dans UDP et posté à son adresse publique. À l'arrivée, le paquet est déballé, vérifié, puis rendu au noyau
   comme s'il était arrivé par wg0.
   Ce qui est fidèle : les messages et leurs tailles (initiation 148 octets, réponse 92, données 32 + contenu arrondi à 16),
   les index, le compteur, le « routage par clé » (AllowedIPs dans les deux sens), le silence face à un inconnu,
   l'adresse du pair apprise au vol (itinérance), les sessions de 3 minutes.
   Ce qui est simplifié : la cryptographie. Les clés ont le bon format, mais la publique est tirée de la privée par
   un simple hachage, et le chiffrement est un masque pseudo-aléatoire tiré de la clé de session. */
(function () {
  'use strict';
  const RX = globalThis.RX, IP = RX.ip, K = RX.codec;
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const b64 = o => { let s = ''; for (let i = 0; i < o.length; i += 3) { const n = (o[i] << 16) | ((o[i + 1] || 0) << 8) | (o[i + 2] || 0); s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < o.length ? B64[n >> 6 & 63] : '=') + (i + 2 < o.length ? B64[n & 63] : '='); } return s; };
  const octets = (graine, n) => RX.pki.octets(RX.pki.hache(graine), n);
  const valide = k => typeof k === 'string' && /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/.test(k.trim());
  /* une clé privée Curve25519 : 32 octets, « bornés » comme le fait wg genkey */
  const genkey = graine => { const o = octets('wg|' + graine, 32); o[0] &= 248; o[31] = (o[31] & 127) | 64; return b64(o); };
  const pubkey = priv => valide(priv) ? b64(octets('wgpub|' + priv.trim(), 32)) : null;
  const SESSION = 180000, RELANCE = 5000, ESSAIS = 18, PORT = 51820;
  const reg = new Map(); /* index → { h, f, pair } : le destinataire d'un message se retrouve par son index, comme dans le vrai protocole */
  const poignees = new Map(); /* index d'initiation → ce que le message chiffré contient (clés, préclé) ; clé de session des réponses */
  const le32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255], lu32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
  const index = h => { for (; ;) { const i = Math.floor(h.sim.hasard() * 0xffffffff) >>> 0; if (i && !reg.has(i)) return i; } };
  const masque = (cle, n, len) => octets(`${cle}|${n}`, len);
  const xor = (a, m) => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] ^ m[i]; return o; };
  const bourre = n => Math.ceil(n / 16) * 16;
  const nouv = () => ({ priv: null, port: null, peers: [], fwmark: 0 });
  const pairPour = (f, ip) => { let best = null, bp = -1; for (const q of f.wg.peers) for (const a of q.allowed) if (IP.v(a.ip) === IP.v(ip) && IP.inNet(ip, a.ip, a.p) && a.p > bp) { best = q; bp = a.p; } return best; };
  const court = k => k ? k.slice(0, 8) + '…' : '?';

  /* La prise UDP du noyau : elle existe dès que la carte est levée. */
  const ecouter = (h, f) => {
    if (!f.wg || !f.up || f.wg.sock) return;
    if (!f.wg.port) { for (let p = 0; p < 50; p++) { const c = 32768 + Math.floor(h.sim.hasard() * 28000); if (!h.udps.some(s => s.port === c)) { f.wg.port = c; break; } } }
    f.wg.sock = h.udp({ port: f.wg.port, prog: 'wireguard', surMsg: m => { if (!m.err && m.data) recevoir(h, f, m); } /* une erreur ICMP (port fermé en face) : WireGuard l'ignore et réessaiera */ }) || null;
  };
  const fermer = (h, f) => { if (f.wg && f.wg.sock) { f.wg.sock.fermer(); f.wg.sock = null; } };

  const poster = (h, f, q, data, s, x, jid) => { ecouter(h, f); if (!f.wg.sock) return; q.txo += data.length; const c0 = h.sim.cause; if (jid) h.sim.cause = jid; f.wg.sock.envoyer(q.endpoint.ip, q.endpoint.port, data, { s, x }); h.sim.cause = c0; };

  const initier = (h, f, q, jid) => {
    if (!f.wg.priv) return; const now = h.sim.now; if (q.init && now - q.init.t < RELANCE) return;
    const essai = q.init && now - q.init.t < RELANCE * 2 ? q.init.essai + 1 : 1; if (essai > ESSAIS) { q.attente = []; q.init = null; return; }
    const i = index(h); reg.set(i, { h, f, q }); poignees.set(i, { de: pubkey(f.wg.priv), pour: q.pub, psk: q.psk || null });
    const d = new Uint8Array([1, 0, 0, 0, ...le32(i), ...octets(`eph|${i}`, 32), ...octets(`st|${i}`, 48), ...octets(`ts|${i}`, 28), ...octets(`m1|${i}`, 16), ...new Uint8Array(16)]);
    q.init = { t: now, i, essai };
    poster(h, f, q, d, `WireGuard (${f.nom}) n'a pas de session avec ${court(q.pub)} : il lui envoie une poignée de main. Elle contient sa clé publique, chiffrée pour celle du pair : seul ce pair-là pourra la lire.${essai > 1 ? ` (essai n° ${essai} : la précédente est restée sans réponse)` : ''}`, `WireGuard initiation, index ${i}, 148 octets`, jid);
    h.sim.dans(RELANCE, () => { if (q.init && q.init.i === i && !(q.session && q.session.t >= q.init.t)) initier(h, f, q, jid); }, jid);
  };

  const donnees = (h, f, q, p, jid) => {
    const S = q.session, n = S.n++, ipb = p ? K.paquet(p) : new Uint8Array(0), clair = new Uint8Array(bourre(ipb.length)); clair.set(ipb);
    const d = new Uint8Array([4, 0, 0, 0, ...le32(S.lui), ...le32(n), 0, 0, 0, 0, ...xor(clair, masque(S.cle, n, clair.length)), ...octets(`tag|${S.cle}|${n}`, 16)]);
    if (p) { f.tx++; f.txo += ipb.length; h._tap(f.nom, K.construire({ eth: { src: '00:00:00:00:00:00', dst: '00:00:00:00:00:00' }, ...p }), jid, 'out'); }
    poster(h, f, q, d, p ? `WireGuard chiffre le paquet entier (${p.ip.src} → ${p.ip.dst}, en-tête IP compris) avec la clé de session, et l'emballe dans un datagramme UDP pour ${q.endpoint.ip}:${q.endpoint.port}. Sur Internet, on ne verra que ces deux adresses-là.` : `WireGuard envoie un paquet vide, un simple signe de vie (keepalive), pour que le NAT de la box garde le passage ouvert.`, `WireGuard données, compteur ${n}, ${d.length} octets (${ipb.length} chiffrés + 32)`, jid);
  };

  /* Un paquet part par wg0 : à quel pair, et a-t-on une session ? */
  const sortie = (h, p, f, jid) => {
    const dst = p.ip.dst, q = pairPour(f, dst);
    if (!q) { h.noter(3, 'jete', `Aucun pair de ${f.nom} n'a ${dst} dans ses AllowedIPs : WireGuard ne sait pas pour qui le chiffrer. Le paquet est jeté.`, `wg : pas de pair pour ${dst} (ENOKEY)`, { jid, raison: 'wg' }); return; }
    if (!q.endpoint) { h.noter(3, 'jete', `Le pair ${court(q.pub)} n'a pas d'adresse connue (pas d'Endpoint, et il ne s'est jamais manifesté) : impossible de lui écrire. C'est à lui de commencer.`, `wg : pair sans endpoint (EDESTADDRREQ)`, { jid, raison: 'wg' }); return; }
    h.noter(3, 'wg', `La route mène à ${f.nom}, la carte WireGuard. ${dst} fait partie des AllowedIPs du pair ${court(q.pub)} : c'est pour lui que le paquet sera chiffré.`, `${f.nom} : ${dst} → pair ${court(q.pub)} (${q.endpoint.ip}:${q.endpoint.port})`, { jid, dir: 'down' });
    if (q.session && h.sim.now - q.session.t < SESSION) { donnees(h, f, q, p, jid); return; }
    q.attente.push({ p, jid }); if (q.attente.length > 16) q.attente.shift(); initier(h, f, q, jid);
  };

  const recevoir = (h, f, m) => {
    const d = m.data, jid = m.jid, ty = d[0], now = h.sim.now; if (!f.wg || !f.up) return;
    const muet = (s, x) => h.noter(3, 'jete', s + ' WireGuard ne répond rien : pour qui ne connaît pas la bonne clé, ce port semble fermé.', x, { jid, dir: 'up', raison: 'wg' });
    if (ty === 1 && d.length === 148) {
      const i = lu32(d, 4), c = poignees.get(i), moi = pubkey(f.wg.priv);
      if (!c || c.pour !== moi) return muet('Une poignée de main arrive, mais elle n\'a pas été chiffrée pour la clé de cette machine : impossible de la lire.', 'WireGuard initiation illisible : ignorée');
      const q = f.wg.peers.find(z => z.pub === c.de); if (!q) return muet(`La poignée de main vient de la clé ${court(c.de)}, qu'aucun [Peer] de ${f.nom} ne connaît.`, 'WireGuard initiation d\'une clé inconnue : ignorée');
      if ((q.psk || null) !== c.psk) return muet('La clé partagée (PresharedKey) ne correspond pas.', 'WireGuard : préclé différente, initiation ignorée');
      const avant = q.endpoint; q.endpoint = { ip: m.ip, port: m.port }; q.rxo += d.length;
      const r = index(h), cle = b64(octets(`sess|${i}|${r}|${now}`, 32)); reg.set(r, { h, f, q }); poignees.set(r, { cle });
      q.session = { t: now, moi: r, lui: i, cle, n: 0 }; q.hs = now; q.init = null;
      h.noter(3, 'wg', `${f.nom} reconnaît la clé de ce pair : la poignée de main est valide. Il note d'où elle vient (${m.ip}:${m.port}) : c'est là qu'il répondra désormais${avant && (avant.ip !== m.ip || avant.port !== m.port) ? `, au lieu de ${avant.ip}:${avant.port}` : ''}.`, `WireGuard initiation de ${court(c.de)} acceptée, endpoint ${m.ip}:${m.port}`, { jid, dir: 'up' });
      const rep = new Uint8Array([2, 0, 0, 0, ...le32(r), ...le32(i), ...octets(`eph|${r}`, 32), ...octets(`vide|${r}`, 16), ...octets(`m1|${r}`, 16), ...new Uint8Array(16)]);
      poster(h, f, q, rep, `${f.nom} répond. Les deux côtés en tirent la même clé de session, valable deux à trois minutes, sans qu'elle soit jamais passée sur le réseau.`, `WireGuard réponse, index ${r} → ${i}, 92 octets`, jid);
      return;
    }
    if (ty === 2 && d.length === 92) {
      const r = lu32(d, 4), i = lu32(d, 8), e = reg.get(i), c = poignees.get(r);
      if (!e || e.h !== h || e.f !== f || !c || !c.cle) return muet('Une réponse arrive pour une poignée de main que cette machine n\'a pas commencée.', 'WireGuard réponse inattendue : ignorée');
      const q = e.q; q.endpoint = { ip: m.ip, port: m.port }; q.rxo += d.length; q.session = { t: now, moi: i, lui: r, cle: c.cle, n: 0 }; q.hs = now; q.init = null;
      h.noter(3, 'wg', `La réponse est arrivée : la session est ouverte avec ${court(q.pub)}. Les paquets qui attendaient partent maintenant.`, `WireGuard réponse acceptée, session ${i} ↔ ${r}`, { jid, dir: 'up' });
      const L = q.attente; q.attente = []; for (const a of L) donnees(h, f, q, a.p, a.jid);
      if (!L.length && q.keepalive) donnees(h, f, q, null, jid);
      return;
    }
    if (ty === 4 && d.length >= 32) {
      const i = lu32(d, 4), e = reg.get(i); if (!e || e.h !== h || e.f !== f) return muet('Des données chiffrées arrivent pour une session inconnue.', 'WireGuard données : index inconnu');
      const q = e.q, S = q.session; if (!S || S.moi !== i || now - S.t > SESSION) return muet('Des données arrivent pour une session expirée.', 'WireGuard données : session expirée');
      const n = lu32(d, 8), enc = d.slice(16, d.length - 16), clair = xor(enc, masque(S.cle, n, enc.length)); q.rxo += d.length; q.endpoint = { ip: m.ip, port: m.port };
      if (!enc.length) { h.noter(3, 'wg', `Un paquet vide : le signe de vie (keepalive) du pair ${court(q.pub)}.`, 'WireGuard keepalive', { jid, dir: 'up' }); return; }
      const p = K.lireIP(clair, 0, clair.length);
      if (!q.allowed.some(a => IP.v(a.ip) === IP.v(p.ip.src) && IP.inNet(p.ip.src, a.ip, a.p))) { h.noter(3, 'jete', `Le paquet se déchiffre bien, mais il prétend venir de ${p.ip.src}, qui n'est pas dans les AllowedIPs de ce pair. WireGuard le jette : chaque pair ne peut parler qu'au nom des adresses qu'on lui a confiées.`, `wg : source ${p.ip.src} hors des AllowedIPs du pair`, { jid, dir: 'up', raison: 'wg' }); return; }
      f.rx++; f.rxo += p.ip.len || clair.length;
      h.noter(3, 'wg', `WireGuard déchiffre le datagramme : dedans, un paquet complet de ${p.ip.src} pour ${p.ip.dst}. Il vient bien d'un pair autorisé à utiliser cette adresse. Le noyau le traite comme s'il était arrivé par ${f.nom}.`, `${f.nom} : déchiffré, ${p.ip.src} → ${p.ip.dst}, ${p.ip.len || clair.length} octets`, { jid, dir: 'up', pk: p.ip });
      h._tap(f.nom, K.construire({ eth: { src: '00:00:00:00:00:00', dst: '00:00:00:00:00:00' }, ...p }), jid, 'in');
      h._ipEntree(p, f.nom, jid); return;
    }
    muet('Un datagramme arrive sur le port de WireGuard, mais ce n\'est pas un message WireGuard.', 'WireGuard : message invalide');
  };

  /* Réglages (wg set, wg setconf, wg-quick) */
  const regler = (h, f, o) => {
    f.wg = f.wg || nouv(); const w = f.wg;
    if (o.priv !== undefined) w.priv = o.priv;
    if (o.port !== undefined && o.port !== w.port) { fermer(h, f); w.port = o.port; }
    for (const z of o.peers || []) {
      let q = w.peers.find(x => x.pub === z.pub);
      if (z.remove) { if (q) w.peers = w.peers.filter(x => x !== q); continue; }
      if (!q) { q = { pub: z.pub, psk: null, endpoint: null, allowed: [], keepalive: 0, hs: null, rxo: 0, txo: 0, session: null, attente: [], init: null }; w.peers.push(q); }
      if (z.psk !== undefined) q.psk = z.psk; if (z.endpoint) q.endpoint = z.endpoint; if (z.keepalive !== undefined) q.keepalive = z.keepalive;
      if (z.allowed) { if (z.remplacer) q.allowed = []; for (const a of z.allowed) { if (!q.allowed.some(b => b.ip === a.ip && b.p === a.p)) { for (const x of w.peers) if (x !== q) x.allowed = x.allowed.filter(b => !(b.ip === a.ip && b.p === a.p)); q.allowed.push(a); } } }
    }
    if (f.up) { ecouter(h, f); for (const q of w.peers) if (q.keepalive && q.endpoint && !q.session && w.priv) initier(h, f, q, h.sim.trajet('WireGuard', { de: h.id, dst: q.endpoint.ip })); }
  };
  const creer = (h, nom) => { const f = h.ajouterIf(nom, { up: false, mtu: 1420 }); f.mac = null; f.macUsine = null; f.wg = nouv(); return f; };
  const lever = (h, f) => { ecouter(h, f); for (const q of f.wg.peers) if (q.keepalive && q.endpoint && f.wg.priv && !q.session) initier(h, f, q, h.sim.trajet('WireGuard', { de: h.id, dst: q.endpoint.ip })); };
  const detruire = (h, nom) => { const f = h.ifs.get(nom); if (!f) return; fermer(h, f); h.ifUp(nom, false); h.rt = h.rt.filter(r => r.dev !== nom); h.ifs.delete(nom); };

  /* Le fichier de wg setconf / wg showconf (et la partie WireGuard d'un fichier wg-quick) */
  const lireConf = (t, quick) => {
    const r = { iface: {}, peers: [], err: null, quick: { adresses: [], mtu: null, dns: [] } }; let cur = null, n = 0;
    for (const l0 of t.split('\n')) { n++; const l = l0.replace(/#.*/, '').trim(); if (!l) continue;
      if (/^\[interface\]$/i.test(l)) { cur = r.iface; continue; } if (/^\[peer\]$/i.test(l)) { cur = {}; r.peers.push(cur); continue; }
      const m = l.match(/^(\w+)\s*=\s*(.*)$/); if (!m || !cur) { r.err = `Line unrecognized: \`${l}'`; r.ligne = n; return r; }
      const k = m[1].toLowerCase(), v = m[2].trim();
      if (quick && cur === r.iface && ['address', 'mtu', 'dns', 'table', 'preup', 'postup', 'predown', 'postdown', 'saveconfig'].includes(k)) { if (k === 'address') r.quick.adresses.push(...v.split(/\s*,\s*/)); else if (k === 'mtu') r.quick.mtu = +v; else if (k === 'dns') r.quick.dns.push(...v.split(/\s*,\s*/)); continue; }
      if (cur === r.iface) { if (k === 'privatekey') { if (!valide(v)) { r.err = 'Key is not the correct length or format'; r.ligne = n; return r; } cur.priv = v; } else if (k === 'listenport') cur.port = +v; else if (k === 'fwmark') cur.fwmark = v; else { r.err = `Invalid key for [Interface] section: ${m[1]}`; r.ligne = n; return r; } }
      else { if (k === 'publickey') { if (!valide(v)) { r.err = 'Key is not the correct length or format'; r.ligne = n; return r; } cur.pub = v; } else if (k === 'presharedkey') cur.psk = v; else if (k === 'allowedips') { cur.allowed = (cur.allowed || []).concat(v.split(/\s*,\s*/).filter(Boolean).map(a => { const c = IP.cidr(a.includes('/') ? a : a + (a.includes(':') ? '/128' : '/32')); return c ? { ip: IP.net(c.ip, c.p), p: c.p } : null; })); if (cur.allowed.includes(null)) { r.err = `Unable to parse IP address: \`${v}'`; r.ligne = n; return r; } } else if (k === 'endpoint') { const e = v.match(/^\[?([^\]]+?)\]?:(\d+)$/); if (!e) { r.err = `Unable to parse endpoint: \`${v}'`; r.ligne = n; return r; } cur.endpoint = { hote: e[1], port: +e[2] }; } else if (k === 'persistentkeepalive') cur.keepalive = v === 'off' ? 0 : +v; else { r.err = `Invalid key for [Peer] section: ${m[1]}`; r.ligne = n; return r; } }
    }
    for (const p of r.peers) if (!p.pub) { r.err = 'A peer is missing a public key'; return r; }
    return r;
  };
  const conf = (f, cacher) => { const w = f.wg, L = ['[Interface]']; if (w.port) L.push(`ListenPort = ${w.port}`); if (w.priv) L.push(`PrivateKey = ${cacher ? '(hidden)' : w.priv}`); for (const q of w.peers) { L.push('', '[Peer]', `PublicKey = ${q.pub}`); if (q.psk) L.push(`PresharedKey = ${q.psk}`); if (q.allowed.length) L.push(`AllowedIPs = ${q.allowed.map(a => `${a.ip}/${a.p}`).join(', ')}`); if (q.endpoint) L.push(`Endpoint = ${q.endpoint.ip}:${q.endpoint.port}`); if (q.keepalive) L.push(`PersistentKeepalive = ${q.keepalive}`); } return L.join('\n'); };

  RX.wg = { genkey, pubkey, valide, creer, regler, lever, detruire, sortie, lireConf, conf, fermer, PORT, b64, octets, SESSION };
})();

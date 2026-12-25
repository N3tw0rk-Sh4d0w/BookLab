/* DNSSEC, en miniature. Les zones signées portent des clés (DNSKEY), des signatures (RRSIG) et, chez le parent, une
   empreinte de la clé de l'enfant (DS). La forme des enregistrements est celle du vrai DNSSEC (algorithme 13, ECDSA P-256,
   une seule clé « CSK » par zone, comme le fait BIND avec dnssec-policy default).
   La mathématique, elle, est remplacée par un calcul simple : une signature est une suite d'octets tirée de la clé secrète
   et du contenu signé. Seul celui qui connaît la clé secrète peut la produire ; pour vérifier, le simulateur retrouve la
   clé secrète qui correspond à la clé publique (c'est le rôle que joue la vraie cryptographie). */
(function () {
  'use strict';
  const RX = globalThis.RX, U = RX.util;
  const fq = n => { n = n.toLowerCase(); return n.endsWith('.') ? n : n + '.'; }, sans = n => n.replace(/\.$/, '');
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const b64 = o => { let s = ''; for (let i = 0; i < o.length; i += 3) { const n = (o[i] << 16) | ((o[i + 1] || 0) << 8) | (o[i + 2] || 0); s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < o.length ? B64[n >> 6 & 63] : '=') + (i + 2 < o.length ? B64[n & 63] : '='); } return s; };
  const deb64 = s => { const o = []; s = String(s).replace(/[^A-Za-z0-9+/]/g, ''); for (let i = 0; i < s.length; i += 4) { const n = (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | ((B64.indexOf(s[i + 2]) & 63) << 6) | (B64.indexOf(s[i + 3]) & 63); o.push(n >> 16 & 255); if (s[i + 2] !== undefined) o.push(n >> 8 & 255); if (s[i + 3] !== undefined) o.push(n & 255); } return new Uint8Array(o); };
  const hache = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
  const octets = (graine, n) => { const r = U.rng(graine), o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = Math.floor(r() * 256); return o; };
  const hexa = o => [...o].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
  /* le numéro d'une clé (key tag), calculé comme dans la RFC 4034, annexe B */
  const numero = rd => { let a = 0; for (let i = 0; i < rd.length; i++) a += i & 1 ? rd[i] : rd[i] << 8; a += (a >> 16) & 0xffff; return a & 0xffff; };
  const SECRETS = new Map();
  const cle = (zone, gen = '') => { zone = fq(zone); const p = octets(hache('cle|' + zone + '|' + gen), 64), pub = b64(p), secret = hache('secret|' + zone + '|' + gen); SECRETS.set(pub, secret); const rd = new Uint8Array([1, 1, 3, 13, ...p]); return { zone, flags: 257, proto: 3, alg: 13, pub, secret, tag: numero(rd) }; };
  const enreg = k => ({ name: k.zone, type: 'DNSKEY', ttl: 3600, data: { flags: k.flags, proto: 3, alg: 13, pub: k.pub } });
  const empreinte = (zone, pub) => hexa(octets(hache('ds|' + fq(zone) + '|' + pub), 32));
  const ds = (zone, gen = '') => { const k = cle(zone, gen); return { tag: k.tag, alg: 13, dt: 2, digest: empreinte(zone, k.pub) }; };
  const texte = r => ({ DNSKEY: d => `${d.flags} ${d.proto} ${d.alg} ${d.pub}`, DS: d => `${d.tag} ${d.alg} ${d.dt} ${d.digest}`, RRSIG: d => `${d.tc} ${d.alg} ${d.labels} ${d.ottl} ${date14(d.exp)} ${date14(d.inc)} ${d.tag} ${d.signer} ${d.sig}` })[r.type](r.data);
  const date14 = s => new Date(s * 1000).toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const de14 = t => Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(8, 10), +t.slice(10, 12), +t.slice(12, 14)) / 1000;
  /* forme canonique d'un ensemble d'enregistrements : ce qui est signé */
  const canon = rs => rs.map(r => `${r.name.toLowerCase()}|${r.type}|${RX.codec.dns.texte(r)}`).sort().join('\n');
  const etiquettes = n => sans(n) ? sans(n).split('.').filter(x => x !== '*').length : 0;
  const signer = (rs, k, now) => { const r0 = rs[0], ins = Math.floor(now / 1000) - 3600, sig = b64(octets(hache(k.secret + '|' + canon(rs)), 64)); return { name: r0.name, type: 'RRSIG', ttl: r0.ttl, data: { tc: r0.type, alg: 13, labels: etiquettes(r0.name), ottl: r0.ttl, exp: ins + 3600 + 30 * 86400, inc: ins, tag: k.tag, signer: k.zone, sig } }; };
  const verifier = (sig, rs, dnskeys, now) => { if (!sig || !rs.length) return 'RRSIG missing'; const k = dnskeys.find(d => d.data.alg === sig.data.alg && numero(new Uint8Array([d.data.flags >> 8, d.data.flags & 255, 3, d.data.alg, ...deb64(d.data.pub)])) === sig.data.tag); if (!k) return 'no DNSKEY matching RRSIG'; const t = Math.floor(now / 1000); if (t > sig.data.exp) return 'RRSIG has expired'; if (t < sig.data.inc) return 'RRSIG validity period has not begun'; const s = SECRETS.get(k.data.pub); if (s === undefined || b64(octets(hache(s + '|' + canon(rs.map(r => Object.assign({}, r, { ttl: sig.data.ottl })))), 64)) !== sig.data.sig) return 'no valid signature found'; return null; };
  /* Signe une zone : une clé, et une signature par ensemble (nom, type). Les NS de délégation et leurs colles ne sont
     pas signés : ils appartiennent à la zone fille. */
  const signerZone = (z, now, gen = '') => {
    const k = cle(z.nom, gen), coupes = new Set(z.rr.filter(r => r.type === 'NS' && r.name !== z.nom).map(r => r.name)), sousCoupe = n => [...coupes].some(c => n !== c && n.endsWith('.' + c));
    z.rr = z.rr.filter(r => r.type !== 'RRSIG' && r.type !== 'DNSKEY'); z.rr.push(enreg(k)); const g = new Map();
    for (const r of z.rr) { if ((coupes.has(r.name) && r.type !== 'DS') || sousCoupe(r.name)) continue; const c = r.name + '|' + r.type; if (!g.has(c)) g.set(c, []); g.get(c).push(r); }
    for (const rs of g.values()) z.rr.push(signer(rs, k, now)); z.cle = k; z.signee = true; return k;
  };
  /* Valide une réponse en partant de la racine, comme delv ou un résolveur qui valide.
     chercher(nom, type) rend une réponse DNS (avec ses RRSIG). Résultat : { etat: secure | insecure | bogus, raison, chaine } */
  const valider = function* (chercher, nom, type, rs, sigs, now, ancre) {
    nom = fq(nom); const chaine = []; const rrs = (r, n, t) => (r.an || []).filter(x => x.name === n && x.type === t), sigDe = (r, n, t) => (r.an || []).concat(r.ns || []).find(x => x.type === 'RRSIG' && x.name === n && x.data.tc === t);
    let zone = '.', r = yield* chercher('.', 'DNSKEY'); if (r.err) return { etat: 'bogus', raison: 'pas de réponse pour la clé de la racine', en: './DNSKEY: no response' }; let cles = rrs(r, '.', 'DNSKEY');
    if (!cles.some(k => k.data.pub === ancre.pub)) return { etat: 'bogus', raison: 'la clé de la racine ne correspond pas à l\'ancre de confiance', en: './DNSKEY: no DNSKEY matching trust anchor', chaine };
    let e = verifier(sigDe(r, '.', 'DNSKEY'), cles, cles, now); if (e) return { etat: 'bogus', raison: `.: DNSKEY: ${e}`, en: `./DNSKEY: ${e}`, chaine }; chaine.push({ zone: '.', tag: ancre.tag });
    const L = sans(nom).split('.'); for (let i = L.length - 1; i >= 0; i--) {
      const c = fq(L.slice(i).join('.'));
      if (type === 'DS' && c === nom) break; /* un DS est signé par le parent : on s'arrête à lui */
      const d = yield* chercher(c, 'DS'); if (d.err || d.rcode === 2) return { etat: 'bogus', raison: `${sans(c)}: impossible d'obtenir le DS`, en: `${c}/DS: no valid response`, chaine }; const dss = rrs(d, c, 'DS');
      if (dss.length) { e = verifier(sigDe(d, c, 'DS'), dss, cles, now); if (e) return { etat: 'bogus', raison: `${sans(c)}/DS: ${e}`, en: `${c}/DS: ${e}`, chaine }; const k = yield* chercher(c, 'DNSKEY'), kk = rrs(k, c, 'DNSKEY'); const bon = kk.find(x => dss.some(s => s.data.tag === numero(new Uint8Array([x.data.flags >> 8, x.data.flags & 255, 3, x.data.alg, ...deb64(x.data.pub)])) && s.data.digest === empreinte(c, x.data.pub))); if (!bon) return { etat: 'bogus', raison: `${sans(c)}: aucune clé ne correspond au DS publié par ${sans(zone) || 'la racine'}`, en: `${c}/DNSKEY: no valid signature found (DS)`, chaine }; e = verifier(sigDe(k, c, 'DNSKEY'), kk, kk, now); if (e) return { etat: 'bogus', raison: `${sans(c)}/DNSKEY: ${e}`, en: `${c}/DNSKEY: ${e}`, chaine }; zone = c; cles = kk; chaine.push({ zone: c, tag: dss[0].data.tag }); continue; }
      if (c === nom) break; /* pas de DS pour le nom lui-même : il est dans la zone courante */
      const s = yield* chercher(c, 'SOA'); if (rrs(s, c, 'SOA').length) return { etat: 'insecure', raison: `${sans(c)} n'est pas signé (pas de DS chez ${sans(zone) || 'la racine'})`, chaine };
    }
    if (!rs.length) return { etat: 'secure', chaine }; e = verifier(sigs.find(x => x.data.tc === type && x.name === nom) || sigs.find(x => x.data.tc === rs[0].type), rs, cles, now); if (e) return { etat: 'bogus', raison: `${sans(nom)}/${type}: ${e}`, en: `${nom}/${type}: ${e}`, chaine }; return { etat: 'secure', chaine };
  };
  RX.dnssec = { cle, ds, enreg, texte, signer, signerZone, verifier, valider, numero, b64, deb64, date14, de14, empreinte, ancre: () => cle('.') };
})();

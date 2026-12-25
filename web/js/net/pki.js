/* Certificats X.509, en miniature. Un certificat a ici tout ce qu'en montre openssl : sujet, émetteur, numéro de série,
   dates de validité, noms couverts (SAN), clé publique, signature. Il voyage en PEM, comme les vrais
   (-----BEGIN CERTIFICATE-----, puis du base64 qui commence par « MII »).
   Comme pour DNSSEC, la mathématique est remplacée par un calcul simple : une signature est une suite d'octets tirée de
   la clé secrète de l'émetteur et du contenu signé. Pour vérifier, le simulateur retrouve la clé secrète qui correspond
   à la clé publique de l'émetteur ; c'est le rôle que joue la vraie cryptographie.
   La hiérarchie reproduit celle d'une autorité réelle très répandue : deux racines, deux intermédiaires. */
(function () {
  'use strict';
  const RX = globalThis.RX, U = RX.util;
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const b64 = o => { let s = ''; for (let i = 0; i < o.length; i += 3) { const n = (o[i] << 16) | ((o[i + 1] || 0) << 8) | (o[i + 2] || 0); s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < o.length ? B64[n >> 6 & 63] : '=') + (i + 2 < o.length ? B64[n & 63] : '='); } return s; };
  const deb64 = s => { const o = []; s = String(s).replace(/[^A-Za-z0-9+/]/g, ''); for (let i = 0; i < s.length; i += 4) { const n = (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | ((B64.indexOf(s[i + 2]) & 63) << 6) | (B64.indexOf(s[i + 3]) & 63); o.push(n >> 16 & 255); if (s[i + 2] !== undefined) o.push(n >> 8 & 255); if (s[i + 3] !== undefined) o.push(n & 255); } return new Uint8Array(o); };
  const hache = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
  const octets = (graine, n) => { const r = U.rng(graine), o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = Math.floor(r() * 256); return o; };
  const hex = o => [...o].map(x => x.toString(16).padStart(2, '0')).join('');
  const jour = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +(s.slice(11, 13) || 0), +(s.slice(14, 16) || 0), +(s.slice(17, 19) || 0)) / 1000;

  /* ---- les clés ---- */
  const SECRETS = new Map();
  const cle = (graine, alg = 'ec', bits = 256) => { const pub = hex(octets(hache('pub|' + graine), alg === 'ec' ? bits / 4 + 1 : 64)), secret = hache('sec|' + graine + '|' + pub); SECRETS.set(pub, secret); return { alg, bits, pub, secret }; };
  const cleTexte = k => { const j = U.utf8(JSON.stringify({ alg: k.alg, bits: k.bits, pub: k.pub, secret: k.secret })); return '-----BEGIN PRIVATE KEY-----\n' + b64(U.concat([0x30, 0x81, j.length & 255], j)).match(/.{1,64}/g).join('\n') + '\n-----END PRIVATE KEY-----\n'; };
  const lireCle = t => { const m = String(t || '').match(/-----BEGIN (?:EC |RSA )?PRIVATE KEY-----([\s\S]*?)-----END/); if (!m) return null; try { const k = JSON.parse(U.text(deb64(m[1]).slice(3))); SECRETS.set(k.pub, k.secret); return k; } catch (e) { return null; } };

  /* ---- les certificats ---- */
  const nomDN = d => ['C', 'ST', 'L', 'O', 'OU', 'CN'].filter(k => d[k]).map(k => `${k} = ${d[k]}`).join(', ');
  const tbs = c => JSON.stringify(Object.assign({}, c, { sig: undefined }));
  const signer = (c, cleE) => Object.assign(c, { sig: hex(octets(hache(cleE.secret + '|' + tbs(c)), 71)) });
  /* creer({ sujet, emetteur, cleSujet, cleEmetteur, debut, fin, san, ca, serie }) : dates en secondes depuis 1970 */
  const creer = o => { const c = { v: 3, serie: o.serie || hex(octets(hache('serie|' + JSON.stringify(o.sujet) + '|' + o.debut + '|' + o.cleSujet.pub), 18)).replace(/^./, '0'), sigalg: o.cleEmetteur.alg === 'ec' ? (o.cleEmetteur.bits > 256 ? 'ecdsa-with-SHA384' : 'ecdsa-with-SHA256') : 'sha256WithRSAEncryption', emetteur: o.emetteur || o.sujet, debut: o.debut, fin: o.fin, sujet: o.sujet, cle: { alg: o.cleSujet.alg, bits: o.cleSujet.bits, pub: o.cleSujet.pub }, san: o.san || [], ca: !!o.ca }; return signer(c, o.cleEmetteur); };
  const pem = c => { const j = U.utf8(JSON.stringify(c)); return '-----BEGIN CERTIFICATE-----\n' + b64(U.concat([0x30, 0x82, j.length >> 8 & 255, j.length & 255], j)).match(/.{1,64}/g).join('\n') + '\n-----END CERTIFICATE-----\n'; };
  const lirePem = t => [...String(t || '').matchAll(/-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g)].map(m => { try { return JSON.parse(U.text(deb64(m[1]).slice(4))); } catch (e) { return null; } }).filter(Boolean);
  const autoSigne = c => nomDN(c.sujet) === nomDN(c.emetteur);
  const signePar = (c, e) => { const s = SECRETS.get(e.cle.pub); return s !== undefined && c.sig === hex(octets(hache(s + '|' + tbs(c)), 71)); };
  const empreinte = (c, alg = 'sha256') => hex(octets(hache(alg + '|' + pem(c)), alg === 'sha1' ? 20 : 32)).toUpperCase().match(/../g).join(':');

  /* ---- l'autorité : deux racines, deux intermédiaires ---- */
  const LE = { C: 'US', O: 'Let\'s Encrypt' }, ISRG = { C: 'US', O: 'Internet Security Research Group' };
  const CA = {}; {
    const kX1 = cle('ISRG Root X1', 'rsa', 4096), kX2 = cle('ISRG Root X2', 'ec', 384), kE6 = cle('E6', 'ec', 384), kR11 = cle('R11', 'rsa', 2048);
    const X1 = creer({ sujet: Object.assign({ CN: 'ISRG Root X1' }, ISRG), cleSujet: kX1, cleEmetteur: kX1, debut: jour('2015-06-04T11:04:38'), fin: jour('2035-06-04T11:04:38'), ca: true, serie: '8210cfb0d240e3594463e0bb63828b00' });
    const X2 = creer({ sujet: Object.assign({ CN: 'ISRG Root X2' }, ISRG), cleSujet: kX2, cleEmetteur: kX2, debut: jour('2020-09-04T00:00:00'), fin: jour('2040-09-17T16:00:00'), ca: true, serie: '41d29dd172eaeea780c12c6ce92f8752' });
    const E6 = creer({ sujet: Object.assign({ CN: 'E6' }, LE), emetteur: X2.sujet, cleSujet: kE6, cleEmetteur: kX2, debut: jour('2024-03-13T00:00:00'), fin: jour('2027-03-12T23:59:59'), ca: true, serie: 'b0573e9173972770dbb487cb3a452b38' });
    const R11 = creer({ sujet: Object.assign({ CN: 'R11' }, LE), emetteur: X1.sujet, cleSujet: kR11, cleEmetteur: kX1, debut: jour('2024-03-13T00:00:00'), fin: jour('2027-03-12T23:59:59'), ca: true, serie: '8a7d3e13d62f30ef2386bd29076b34f8' });
    Object.assign(CA, { X1, X2, E6, R11, kE6, kR11 });
  }
  const RACINES = () => [CA.X1, CA.X2];
  const magasinTexte = () => RACINES().map(c => `# ${c.sujet.CN}\n` + pem(c)).join('');
  /* le magasin de confiance d'une machine : /etc/ssl/certs/ca-certificates.crt */
  const magasin = (h, fichier) => { const t = h.fs.lire(fichier || '/etc/ssl/certs/ca-certificates.crt'); return t === null ? (fichier ? [] : RACINES()) : lirePem(t); };

  /* Émettre un certificat de site, signé par l'intermédiaire E6 (ce que fait l'autorité à la fin d'une commande ACME). */
  const CACHE = new Map();
  const emettre = (noms, o = {}) => { noms = [].concat(noms).map(n => n.toLowerCase()); const debut = o.debut !== undefined ? o.debut : jour('2025-12-20T08:00:00'), k = o.cle || cle('site|' + noms.join(',')); const c = creer({ sujet: { CN: noms[0] }, emetteur: CA.E6.sujet, cleSujet: k, cleEmetteur: CA.kE6, debut, fin: debut + 90 * 86400 - 1, san: noms.map(n => (IPv(n) ? 'IP Address:' : 'DNS:') + n) }); return { chaine: [c, CA.E6], cle: k }; };
  const IPv = n => /^[\d.]+$/.test(n) || n.includes(':');
  /* Un certificat de démonstration pour un nom : celui que présentent les serveurs déjà en place (Caddy, la banque…). */
  const pour = nom => { if (!CACHE.has(nom)) CACHE.set(nom, emettre([nom])); return CACHE.get(nom); };
  /* Un certificat autosigné (openssl req -x509, ou le certificat « snakeoil » de Debian) */
  const autosigne = (sujet, k, debut, jours, san, ca = true) => creer({ sujet, cleSujet: k, cleEmetteur: k, debut, fin: debut + jours * 86400, san: san || [], ca });

  /* ---- vérifier une chaîne, comme OpenSSL : les codes et les messages sont les siens ---- */
  const ERR = { 0: 'ok', 7: 'certificate signature failure', 9: 'certificate is not yet valid', 10: 'certificate has expired', 18: 'self-signed certificate', 19: 'self-signed certificate in certificate chain', 20: 'unable to get local issuer certificate', 21: 'unable to verify the first certificate', 62: 'hostname mismatch' };
  /* d'abord construire la chaîne jusqu'à une ancre (erreurs 18, 19, 20), puis la parcourir de la racine vers le site :
     signature (7), puis dates (9, 10). C'est l'ordre d'OpenSSL : un certificat autosigné ET expiré est d'abord « self-signed ». */
  const verifier = (chaine, ancres, now) => { const vu = [], ok = c => ancres.some(a => a.cle.pub === c.cle.pub && nomDN(a.sujet) === nomDN(c.sujet)); let c = chaine[0], code = 0;
    if (!c) return { code: 20, err: ERR[20], chemin: [], prof: 0 };
    for (let n = 0; n < 10; n++) { vu.push(c); if (ok(c)) break;
      if (autoSigne(c)) { code = n === 0 ? 18 : 19; break; }
      const e = chaine.find(x => nomDN(x.sujet) === nomDN(c.emetteur) && x !== c) || ancres.find(x => nomDN(x.sujet) === nomDN(c.emetteur));
      if (!e) { code = 20; break; } c = e; }
    if (code) return { code, err: ERR[code], chemin: vu, prof: vu.length - 1 };
    for (let i = vu.length - 1; i >= 0; i--) { const x = vu[i]; if (i < vu.length - 1 && !signePar(x, vu[i + 1])) code = 7; else if (now < x.debut) code = 9; else if (now > x.fin) code = 10; if (code) return { code, err: ERR[code], chemin: vu, prof: i }; }
    return { code: 0, err: ERR[0], chemin: vu, prof: 0 }; };
  /* le nom demandé est-il couvert ? (SAN d'abord ; le CN seulement s'il n'y a aucun SAN DNS, comme OpenSSL) */
  const couvre = (c, nom) => { nom = nom.toLowerCase(); const ip = IPv(nom), S = c.san.filter(s => s.startsWith(ip ? 'IP Address:' : 'DNS:')).map(s => s.split(':').slice(1).join(':').toLowerCase()); const eq = p => p === nom || (p.startsWith('*.') && nom.split('.').slice(1).join('.') === p.slice(2) && nom.split('.').length > 2); if (S.length) return { ok: S.some(eq), par: S.find(eq), san: true }; if (!ip && c.san.every(s => !s.startsWith('DNS:')) && c.sujet.CN) return { ok: eq(c.sujet.CN.toLowerCase()), par: c.sujet.CN, san: false }; return { ok: false, san: c.san.length > 0 }; };
  const date = s => { const d = new Date(s * 1000), M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return `${M[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, ' ')} ${d.toISOString().slice(11, 19)} ${d.getUTCFullYear()} GMT`; };

  RX.pki = { cle, cleTexte, lireCle, creer, pem, lirePem, nomDN, autoSigne, signePar, empreinte, CA, RACINES, magasin, magasinTexte, emettre, pour, autosigne, verifier, couvre, ERR, date, jour, hex, octets, hache };
})();

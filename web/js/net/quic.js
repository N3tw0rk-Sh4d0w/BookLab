/* QUIC et HTTP/3, simplifiés mais fidèles dans la forme.
   - Les paquets ont les vrais en-têtes QUIC v1 : en-tête long (Initial, Handshake) avec version et identifiants de connexion,
     en-tête court (1-RTT) avec le seul identifiant de destination. Plusieurs paquets peuvent voyager dans un même datagramme UDP.
   - Le premier datagramme du client est gonflé à 1200 octets, comme l'exige le RFC 9000.
   - Le contenu est « chiffré » par un flot pseudo-aléatoire (comme TLS dans services.js). Les paquets Initial utilisent une clé
     que tout observateur peut calculer : c'est vrai aussi dans le vrai QUIC (la clé vient de l'identifiant de connexion),
     c'est pourquoi le nom du site (SNI) y reste lisible.
   - Les trames transportées sont de vraies trames QUIC (CRYPTO, ACK, STREAM, HANDSHAKE_DONE, CONNECTION_CLOSE), écrites en JSON.
   Étend RX : RX.quic (outils), RX.h3 (client HTTP/3), RX.quicServeur (serveur), et le service Caddy. */
(function () {
  const RX = globalThis.RX, U = RX.util, att = RX.att, S = RX.SERVICES, P = RX.PAQUETS;
  const TYPES = ['Initial', '0-RTT', 'Handshake', 'Retry'], KI = 0x51554943, Q = (RX.quic = { TYPES, KI });
  const alea = (h, n) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = Math.floor(h.sim.hasard() * 256); return o; };
  const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  const xor = (d, k) => { const r = U.rng(k), o = d.slice(); for (let i = 0; i < o.length; i++) o[i] ^= Math.floor(r() * 256); return o; };
  /* Une charge : les trames en JSON, du bourrage (trames PADDING = octets nuls), puis 16 octets d'étiquette d'authentification. */
  const charge = (trames, k, bourrage = 0) => xor(U.concat(U.utf8(JSON.stringify(trames)), new Uint8Array(bourrage + 16)), k);
  Q.ouvrir = (c, k) => { const d = xor(c, k); let n = d.indexOf(0); if (n < 0) n = d.length; try { return JSON.parse(U.text(d.slice(0, n))); } catch (e) { return null; } };
  Q.long = (t, dcid, scid, pn, c) => { const n = c.length + 2, tete = [0xc1 | (t << 4), 0, 0, 0, 1, dcid.length, ...dcid, scid.length, ...scid]; if (t === 0) tete.push(0); tete.push(0x40 | (n >> 8), n & 255, (pn >> 8) & 255, pn & 255); return U.concat(new Uint8Array(tete), c); };
  Q.court = (dcid, pn, c) => U.concat(new Uint8Array([0x41, ...dcid, (pn >> 8) & 255, pn & 255]), c);
  /* Lire un datagramme : la liste des paquets QUIC qu'il contient, avec la position de chaque champ (pour la vue Trame). */
  Q.lire = d => {
    const L = []; let i = 0;
    while (i < d.length) {
      const b = d[i]; if (!(b & 0x40)) break;
      if (b & 0x80) {
        const t = (b >> 4) & 3, v = U.r32(d, i + 1); let j = i + 5; const dl = d[j++], dcid = d.slice(j, j + dl); j += dl; const sl = d[j++], scid = d.slice(j, j + sl); j += sl; if (t === 0) j += 1 + d[j];
        const n = ((d[j] & 0x3f) << 8) | d[j + 1], pn = (d[j + 2] << 8) | d[j + 3];
        L.push({ long: true, t, type: TYPES[t], v, dcid, scid, pn, c: d.slice(j + 4, j + 2 + n), s: i, e: j + 2 + n, pos: { v: i + 1, dcid: i + 6, scid: i + 7 + dl, pn: j + 2, c: j + 4 } }); i = j + 2 + n;
      } else { L.push({ long: false, type: '1-RTT', dcid: d.slice(i + 1, i + 9), pn: (d[i + 9] << 8) | d[i + 10], c: d.slice(i + 11), s: i, e: d.length, pos: { dcid: i + 1, pn: i + 9, c: i + 11 } }); break; }
    }
    return L;
  };
  Q.hex = hex;
  /* Ce qu'un observateur peut dire d'un paquet : le contenu d'un Initial (clé publique), rien pour les autres. */
  Q.trames = p => p.t === 0 ? Q.ouvrir(p.c, KI) : null;
  Q.nomTrames = f => (f || []).map(x => x[0] === 'CRYPTO' ? x[1] : x[0]).join(', ');

  /* ---------- le client : une requête HTTP/3 complète ---------- */
  RX.h3 = function* (h, ip, port, hote, req, o = {}) {
    const prog = o.prog || 'curl', s = h.udp({ prog }), log = o.log || (() => { }), t0 = h.sim.now, scid = alea(h, 8), dcid0 = alea(h, 8), cr = Math.floor(h.sim.hasard() * 4294967296) >>> 0; let pn = 0;
    try {
      const corps = [['CRYPTO', 'ClientHello', { sni: hote, alpn: ['h3'], r: cr }]], brut = Q.long(0, dcid0, scid, 0, charge(corps, KI)), dg1 = Q.long(0, dcid0, scid, pn++, charge(corps, KI, Math.max(0, 1200 - brut.length)));
      const envInitial = re => s.envoyer(ip, port, dg1, { s: re ? `Pas de réponse : ${h.nom} renvoie son paquet Initial.` : `${h.nom} ouvre une connexion QUIC vers ${hote}. Un seul paquet Initial, gonflé à 1200 octets, contient déjà le ClientHello de TLS 1.3 : transport et chiffrement se négocient en même temps.`, x: 'QUIC Initial : ClientHello' });
      envInitial(false); let sdcid = null, sr = null, cert = null, fini = false, essais = 0;
      while (!fini) {
        const m = yield att.max(h.sim, 1000, s.lire);
        if (!m) { if (++essais > 2) return { err: 'ETIMEDOUT', duree: h.sim.now - t0 }; envInitial(true); continue; }
        if (m.err) return { err: 'ECONNREFUSED', duree: h.sim.now - t0 };
        for (const p of Q.lire(m.data)) {
          const k = p.t === 0 ? KI : (cr ^ sr ^ 0x1111) >>> 0, f = sr === null && p.t !== 0 ? null : Q.ouvrir(p.c, k);
          for (const x of f || []) { if (x[1] === 'ServerHello') { sr = x[2].r; sdcid = p.scid; } if (x[1] === 'Certificate' && x[2].cn) cert = x[2].cn; if (x[1] === 'Finished') fini = true; }
        }
      }
      const kh = (cr ^ sr ^ 0x1111) >>> 0, k1 = (cr ^ sr ^ 0x2222) >>> 0, tApp = h.sim.now; log('quic', { ip, port, cert, hote });
      const dg3 = U.concat(Q.long(0, sdcid, scid, pn++, charge([['ACK', 0]], KI)), Q.long(2, sdcid, scid, pn++, charge([['ACK', 1], ['CRYPTO', 'Finished']], kh)), Q.court(sdcid, pn++, charge([['STREAM', 0, { h3: 'HEADERS', texte: req }, true]], k1)));
      const envReq = re => s.envoyer(ip, port, dg3, { s: re ? `Toujours rien : ${h.nom} renvoie sa requête.` : `${h.nom} termine la poignée de main et, dans le même datagramme, envoie déjà sa requête HTTP/3 sur le flux n° 0. Un seul aller-retour a suffi.`, x: 'QUIC Handshake Finished + 1-RTT : requête HTTP/3' });
      envReq(false); log('requete', { req }); const morceaux = []; let total = -1, tPremier = null; essais = 0;
      while (total < 0 || morceaux.filter(x => x !== undefined).length < total) {
        const m = yield att.max(h.sim, 1000, s.lire);
        if (!m) { if (++essais > 3) return { err: 'ETIMEDOUT', duree: h.sim.now - t0 }; envReq(true); continue; } if (m.err) continue;
        for (const p of Q.lire(m.data)) if (!p.long) for (const x of Q.ouvrir(p.c, k1) || []) if (x[0] === 'STREAM' && x[2].i !== undefined) { if (tPremier === null) tPremier = h.sim.now; morceaux[x[2].i] = x[2].texte; total = x[2].n; }
      }
      s.envoyer(ip, port, Q.court(sdcid, pn++, charge([['ACK', 3], ['CONNECTION_CLOSE', 0, '']], k1)), { s: `${h.nom} ferme la connexion : une seule trame CONNECTION_CLOSE. Pas d'adieux en quatre temps comme avec TCP.`, x: 'QUIC CONNECTION_CLOSE' });
      return { texte: morceaux.join(''), cert, t: { app: tApp - t0, premier: tPremier - t0 } };
    } finally { s.fermer(); }
  };

  /* ---------- le serveur : accepte les connexions QUIC sur un port UDP ---------- */
  RX.quicServeur = (h, port, prog, cert, repondre) => {
    const C = new Map(), u = h.udp({ port, prog }); if (!u) return null;
    u.surMsg = m => {
      if (m.err) return;
      for (const p of Q.lire(m.data)) {
        let c = C.get(hex(p.dcid));
        if (p.t === 0 && !c) { const f = Q.ouvrir(p.c, KI), ch = f && f.find(x => x[1] === 'ClientHello'); if (!ch) continue; c = { scid: alea(h, 8), cdcid: p.scid, cr: ch[2].r, sr: Math.floor(h.sim.hasard() * 4294967296) >>> 0, sni: ch[2].sni, pn: 0, rep: null }; c.kh = (c.cr ^ c.sr ^ 0x1111) >>> 0; c.k1 = (c.cr ^ c.sr ^ 0x2222) >>> 0; C.set(hex(p.dcid), c); C.set(hex(c.scid), c); }
        if (!c) continue;
        if (p.t === 0 && !p.dcid.every((x, i) => x === c.scid[i])) {
          const a = U.concat(Q.long(0, c.cdcid, c.scid, c.pn++, charge([['ACK', 0], ['CRYPTO', 'ServerHello', { r: c.sr }]], KI)), Q.long(2, c.cdcid, c.scid, c.pn++, charge([['CRYPTO', 'EncryptedExtensions', { alpn: 'h3' }], ['CRYPTO', 'Certificate', { cn: cert, part: '1/2' }]], c.kh, 700)));
          const b = Q.long(2, c.cdcid, c.scid, c.pn++, charge([['CRYPTO', 'Certificate', { part: '2/2' }], ['CRYPTO', 'CertificateVerify'], ['CRYPTO', 'Finished']], c.kh, 640));
          u.envoyer(m.ip, m.port, a, { parent: m.jid, s: `${h.nom} répond par un paquet Initial (ServerHello) et un paquet Handshake qui commence le certificat, chiffré.`, x: 'QUIC Initial + Handshake : ServerHello, Certificate' });
          u.envoyer(m.ip, m.port, b, { parent: m.jid, s: `${h.nom} envoie la fin du certificat et son Finished : de son côté, la poignée de main est faite.`, x: 'QUIC Handshake : Certificate, Finished' });
          continue;
        }
        if (p.long) continue;
        const f = Q.ouvrir(p.c, c.k1) || [];
        if (f.some(x => x[0] === 'CONNECTION_CLOSE')) { C.delete(hex(c.scid)); for (const [k, v] of C) if (v === c) C.delete(k); continue; }
        const st = f.find(x => x[0] === 'STREAM'); if (!st) continue;
        if (!c.rep) { const t = repondre(st[2].texte, c.sni, m.ip), L = []; for (let i = 0; i < t.length; i += 1100) L.push(t.slice(i, i + 1100)); c.rep = L.length ? L : ['']; }
        c.rep.forEach((t, i) => u.envoyer(m.ip, m.port, Q.court(c.cdcid, c.pn++, charge((i ? [] : [['HANDSHAKE_DONE'], ['ACK', 2]]).concat([['STREAM', 0, { h3: i ? 'DATA' : 'HEADERS + DATA', texte: t, i, n: c.rep.length }, i === c.rep.length - 1]]), c.k1)), { parent: m.jid, s: i ? `${h.nom} envoie la suite de la réponse (${i + 1}/${c.rep.length}).` : `${h.nom} répond sur le même flux n° 0 : les en-têtes HTTP/3, puis la page.`, x: `QUIC 1-RTT : réponse HTTP/3${c.rep.length > 1 ? ` (${i + 1}/${c.rep.length})` : ''}` }));
      }
    };
    return u;
  };

  /* ---------- Caddy : HTTPS automatique, HTTP/1.1 et HTTP/2 sur TCP, HTTP/3 sur UDP ---------- */
  const lireCaddy = h => {
    const t = h.fs.lire('/etc/caddy/Caddyfile'); if (t === null) return { err: 'open /etc/caddy/Caddyfile: no such file or directory' };
    const L = t.split('\n').map(l => l.replace(/#.*/, '').trim()).filter(Boolean); let site = null, racine = null, prof = 0, glob = false, interne = false;
    for (const l of L) { if (prof === 0 && l === '{') { glob = true; prof = 1; continue; } if (prof === 0) { const m = l.match(/^(?:https?:\/\/)?([^\s{]+)\s*\{$/); if (!m) return { err: `Error: adapting config using caddyfile: ${l}: unrecognized directive` }; site = m[1].replace(/:443$/, ''); prof = 1; continue; } if (l === '}') { prof--; glob = false; continue; } if (glob) continue; const r = l.match(/^root\s+(?:\*\s+)?(\S+)/); if (r) racine = r[1]; if (/^tls\s+internal$/.test(l)) interne = true; if (/\{$/.test(l)) prof++; }
    if (prof) return { err: 'Error: adapting config using caddyfile: unexpected EOF' }; if (!site) return { err: 'Error: no sites defined' };
    return { site, racine: racine || '/usr/share/caddy', interne };
  };
  const MIME = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', txt: 'text/plain; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml' };
  RX.repondreCaddy = (h, conf, req) => {
    const L = req.split(/\r?\n/), [m, url] = L[0].split(' '); let ch = decodeURIComponent((url || '/').split('?')[0]), f = conf.racine.replace(/\/$/, '') + ch; if (h.fs.estDossier(f)) f = f.replace(/\/$/, '') + '/index.html';
    const d = h.sim.date(), corps = h.fs.lire(f), code = corps === null ? 404 : 200, b = code === 200 ? corps : '', n = U.utf8(b).length;
    const tete = `HTTP/1.1 ${code} ${code === 200 ? 'OK' : 'Not Found'}\r\nAlt-Svc: h3=":443"; ma=2592000\r\nContent-Length: ${n}\r\n${code === 200 ? `Content-Type: ${MIME[(f.split('.').pop() || '').toLowerCase()] || 'application/octet-stream'}\r\nLast-Modified: ${new Date(h.sim.date0).toUTCString()}\r\n` : ''}Server: Caddy\r\nDate: ${d.toUTCString()}\r\n\r\n`;
    return tete + (m === 'HEAD' ? '' : b);
  };
  /* tls internal : Caddy devient sa propre petite autorité. Une racine valable dix ans, gardée sur le disque,
     un intermédiaire de sept jours, et des certificats de douze heures, renouvelés tout seuls. Les clients
     ne lui font confiance que si on installe sa racine chez eux. */
  const PKI_CADDY = '/var/lib/caddy/.local/share/caddy/pki/authorities/local/';
  RX.caddyPKI = (h, site) => { const K = RX.pki, now = Math.floor(h.sim.date().getTime() / 1000), kR = K.cle('caddy-racine|' + h.id), kI = K.cle('caddy-inter|' + h.id);
    let racine = (K.lirePem(h.fs.lire(PKI_CADDY + 'root.crt') || '') || [])[0];
    if (!racine || racine.cle.pub !== kR.pub) { const an = new Date(now * 1000).getUTCFullYear(); racine = K.creer({ sujet: { CN: `Caddy Local Authority - ${an} ECC Root` }, cleSujet: kR, cleEmetteur: kR, debut: now, fin: now + 3600 * 86400, ca: true }); h.fs.poser(PKI_CADDY + 'root.crt', K.pem(racine)); }
    const inter = K.creer({ sujet: { CN: 'Caddy Local Authority - ECC Intermediate' }, emetteur: racine.sujet, cleSujet: kI, cleEmetteur: kR, debut: now, fin: now + 7 * 86400, ca: true }); h.fs.poser(PKI_CADDY + 'intermediate.crt', K.pem(inter));
    const feuille = K.creer({ sujet: {}, emetteur: inter.sujet, cleSujet: K.cle('caddy-site|' + h.id + '|' + site), cleEmetteur: kI, debut: now, fin: now + 12 * 3600, san: ['DNS:' + site] });
    h.fs.poser(`/var/lib/caddy/.local/share/caddy/certificates/local/${site}/${site}.crt`, K.pem(feuille) + K.pem(inter));
    return { nom: site, chaine: [feuille, inter] }; };
  S.caddy = { desc: 'Caddy', exe: '/usr/bin/caddy run --environ --config /etc/caddy/Caddyfile', user: 'caddy', demarrer(h, srv) {
    const conf = lireCaddy(h); if (conf.err) return conf.err; srv.conf = conf; srv.cert = conf.interne ? RX.caddyPKI(h, conf.site) : null;
    const t = h.tcpEcouter(443, 'caddy', k => { h.lancer('caddy', function* () { const c = yield* RX.tlsServeur(h, k, srv.cert || conf.site, ['h2', 'http/1.1']); if (!c) return; let b = ''; for (; ;) { while (!b.includes('\r\n\r\n')) { const r = yield c.lire(); if (!r.data) { c.fermer(); return; } b += U.text(r.data); } const i = b.indexOf('\r\n\r\n') + 4, req = b.slice(0, i); b = b.slice(i); const rep = RX.repondreCaddy(h, conf, req); c.envoyer(rep, `Caddy répond${c.alpn === 'h2' ? ' en HTTP/2' : ''}, dans la connexion chiffrée.`, `HTTP ${rep.split(' ')[1]}`); } }).service = true; });
    if (!t) return 'Error: loading initial config: listen tcp :443: bind: address already in use';
    const u = RX.quicServeur(h, 443, 'caddy', conf.site, req => RX.repondreCaddy(h, conf, req)); if (!u) { t.fermer(); return 'Error: listen udp :443: bind: address already in use'; }
    srv.aFermer.push(() => t.fermer(), () => u.fermer()); return null;
  }, recharger(h, srv) { const c = lireCaddy(h); if (c.err) return c.err; srv.conf = c; srv.cert = c.interne ? RX.caddyPKI(h, c.site) : null; return null; } };
  P.caddy = h => { if (!h.fs.existe('/etc/caddy/Caddyfile')) h.fs.poser('/etc/caddy/Caddyfile', '# Remplacez :80 par le nom de votre site pour avoir HTTPS automatiquement.\n:80 {\n\troot * /usr/share/caddy\n\tfile_server\n}\n'); if (!h.fs.existe('/usr/share/caddy/index.html')) h.fs.poser('/usr/share/caddy/index.html', '<!DOCTYPE html>\n<title>Caddy works!</title>\n<h1>Caddy works!</h1>\n'); };
})();

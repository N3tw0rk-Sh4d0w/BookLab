/* Le courrier électronique. Côté serveur : Postfix (SMTP sur 25, soumission sur 587 et 465), policyd-spf, OpenDKIM, OpenDMARC
   et Dovecot (IMAP sur 143 et 993). Côté client : swaks, mail, sendmail, mailq, postqueue, postconf, postfix, et curl imap:// smtp://.
   Les dialogues, les en-têtes et les lignes du journal sont ceux des vrais programmes. Les signatures DKIM sont des jouets :
   la forme est exacte, le calcul ne protège rien. */
(function () {
  'use strict';
  const RX = globalThis.RX, U = RX.util, IP = RX.ip, C = RX.cmd, S = RX.SERVICES, att = RX.att, opts = RX.opts, PK = () => RX.pki;

  /* ---------- petits outils ---------- */
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const b64 = o => { let s = ''; for (let i = 0; i < o.length; i += 3) { const n = (o[i] << 16) | ((o[i + 1] || 0) << 8) | (o[i + 2] || 0); s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < o.length ? B64[n >> 6 & 63] : '=') + (i + 2 < o.length ? B64[n & 63] : '='); } return s; };
  const deb64 = s => { s = String(s).replace(/[^A-Za-z0-9+/]/g, ''); const o = []; for (let i = 0; i + 1 < s.length; i += 4) { const n = (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | ((B64.indexOf(s[i + 2]) & 63) << 6) | (B64.indexOf(s[i + 3]) & 63); o.push(n >> 16 & 255); if (i + 2 < s.length) o.push(n >> 8 & 255); if (i + 3 < s.length) o.push(n & 255); } return new Uint8Array(o); };
  const b64t = s => b64(U.utf8(s)), deb64t = s => U.text(deb64(s));
  const hache = (s, n) => PK().octets(PK().hache(String(s)), n);
  const nomH = h => (h.fs.lire('/etc/hostname') || h.id).trim();
  const JOURS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MOIS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], d2 = n => String(n).padStart(2, '0');
  const dateMail = (sim, t) => { const d = new Date(sim.date0 + (t === undefined ? sim.now : t)); return `${JOURS[d.getUTCDay()]}, ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${d2(d.getUTCHours())}:${d2(d.getUTCMinutes())}:${d2(d.getUTCSeconds())} +0000`; };
  const dateMbox = (sim, t) => { const d = new Date(sim.date0 + (t === undefined ? sim.now : t)); return `${JOURS[d.getUTCDay()]} ${MOIS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${d2(d.getUTCHours())}:${d2(d.getUTCMinutes())}:${d2(d.getUTCSeconds())} ${d.getUTCFullYear()}`; };
  const pile = (sim, t) => { const d = new Date(sim.date0 + (t === undefined ? sim.now : t)); return `${d.getUTCFullYear()}${d2(d.getUTCMonth() + 1)}${d2(d.getUTCDate())}${d2(d.getUTCHours())}${d2(d.getUTCMinutes())}${d2(d.getUTCSeconds())}`; };
  const qid = h => { let s = ''; for (let i = 0; i < 10; i++) s += '0123456789ABCDEF'[Math.floor(h.sim.hasard() * 16)]; return s; };
  const sec = ms => (Math.max(ms, 10) / 1000).toFixed(2).replace(/^0(?=\.)/, '0');
  const domaineDe = a => (String(a).split('@')[1] || '').toLowerCase();
  const adresse = s => { const m = String(s || '').match(/<([^>]*)>/); return (m ? m[1] : String(s || '').replace(/\(.*?\)/g, '')).trim(); };
  const compte = (h, u) => { const l = (h.fs.lire('/etc/passwd') || '').split('\n').find(l => l.split(':')[0] === u); if (!l) return null; const f = l.split(':'); return { u, uid: +f[2], nom: (f[4] || '').split(',')[0], home: f[5] }; };

  /* ---------- messages : en-têtes et corps ---------- */
  const lireMsg = txt => { const t = String(txt).replace(/\r\n/g, '\n'), i = t.indexOf('\n\n'), tete = i < 0 ? t : t.slice(0, i), corps = i < 0 ? '' : t.slice(i + 2), E = []; for (const l of tete.split('\n')) { if (/^[ \t]/.test(l) && E.length) E[E.length - 1][1] += '\n' + l; else { const k = l.indexOf(':'); if (k > 0) E.push([l.slice(0, k), l.slice(k + 1).replace(/^ /, '')]); } } return { E, corps }; };
  const ecrireMsg = m => m.E.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\n' + m.corps;
  const entete = (m, k) => { const e = m.E.find(([n]) => n.toLowerCase() === k.toLowerCase()); return e ? e[1] : null; };
  const unifier = v => String(v).replace(/\n[ \t]+/g, ' ').replace(/[ \t]+/g, ' ').trim();

  /* ---------- DKIM (jouet) ---------- */
  const PREF_ED = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20];
  const privDkim = graine => `-----BEGIN PRIVATE KEY-----\n${b64(U.concat(PREF_ED, hache('dkim-priv|' + graine, 32)))}\n-----END PRIVATE KEY-----\n`;
  const pubDePriv = pem => { const c = String(pem).replace(/-----[^-]+-----|\s/g, ''); return c ? b64(hache('dkim-pub|' + c, 32)) : null; };
  const pubDkim = graine => pubDePriv(privDkim(graine));
  const corpsCanon = c => { const L = String(c).replace(/\r/g, '').split('\n').map(l => l.replace(/[ \t]+/g, ' ').replace(/ $/, '')); while (L.length && L[L.length - 1] === '') L.pop(); return L.join('\r\n') + '\r\n'; };
  const signature = (p, m, liste, sansB) => b64(hache('sig|' + p + '|' + liste.map(k => k.toLowerCase() + ':' + unifier(entete(m, k) || '')).join('\r\n') + '|' + unifier(sansB), 64));
  const plier = (s, n = 72) => { const o = []; for (let i = 0; i < s.length; i += n) o.push(s.slice(i, i + n)); return o.join('\n\t '); };
  const signer = (h, m, d, s, pem, canon) => { const p = pubDePriv(pem), bh = b64(hache('bh|' + corpsCanon(m.corps), 32)), liste = ['From', 'To', 'Subject', 'Date', 'Message-Id'].filter(k => entete(m, k) !== null), t = Math.floor((h.sim.date0 + h.sim.now) / 1000);
    const tete = `v=1; a=ed25519-sha256; c=${canon || 'relaxed/simple'}; d=${d};\n\ts=${s}; t=${t};\n\tbh=${bh};\n\th=${liste.join(':')};\n\tb=`, b = signature(p, m, liste, tete); m.E.unshift(['DKIM-Signature', tete + plier(b)]); return b; };
  const tagsDkim = v => Object.fromEntries(unifier(v).split(';').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf('='); return [x.slice(0, i).trim(), x.slice(i + 1).replace(/\s+/g, '')]; }));
  function* verifierDkim(h, m) {
    const v = entete(m, 'DKIM-Signature'); if (!v) return null; const t = tagsDkim(v), r = { d: t.d, s: t.s, a: t.a, b8: (t.b || '').slice(0, 8) };
    const k = yield* txts(h, `${t.s}._domainkey.${t.d}`); const cle = (k.l || []).find(x => /v=DKIM1/i.test(x)); if (!cle) { r.res = k.err ? 'temperror' : 'permerror'; r.raison = k.err ? 'key query timeout' : `'${t.s}._domainkey.${t.d}' record not found`; return r; }
    const p = (cle.match(/p=([A-Za-z0-9+/=]+)/) || [])[1]; if (!p) { r.res = 'permerror'; r.raison = 'key revoked'; return r; }
    if (b64(hache('bh|' + corpsCanon(m.corps), 32)) !== t.bh) { r.res = 'fail'; r.raison = 'body hash did not verify'; return r; }
    const sansB = v.replace(/b=[^;]*$/, 'b='), liste = (t.h || '').split(':'); r.res = signature(p, m, liste, sansB) === t.b ? 'pass' : 'fail'; if (r.res === 'fail') r.raison = 'signature verification failed'; return r;
  }

  /* ---------- DNS : TXT, MX, adresses ---------- */
  function* txts(h, nom) { const r = yield* RX.resoudre(h, nom, 'TXT', { exact: true, prog: 'postfix' }); if (r.err) return { err: r.err }; return { l: r.an.filter(a => a.type === 'TXT').map(a => String(a.data)), rcode: r.rcode }; }
  function* adresses(h, nom) { const r = yield* RX.resoudre(h, nom, 'A', { exact: true, prog: 'postfix' }); return r.err ? [] : r.an.filter(a => a.type === 'A').map(a => a.data); }
  function* mxDe(h, dom) { const r = yield* RX.resoudre(h, dom, 'MX', { exact: true, prog: 'postfix' }); if (r.err) return { err: r.err }; const L = r.an.filter(a => a.type === 'MX').map(a => ({ pref: a.pref, nom: String(a.data).replace(/\.$/, '') })).sort((a, b) => a.pref - b.pref); return { l: L, rcode: r.rcode }; }
  const dans = (ip, net, p) => { if (!IP.ok(ip) || !IP.ok(net)) return false; const pl = p === undefined || p === null || p === '' ? (IP.v(net) === 4 ? 32 : 128) : +p; return IP.inNet(ip, net, pl); };

  /* ---------- SPF ---------- */
  function* spf(h, ip, dom, prof = 0) {
    if (prof > 10) return { r: 'permerror' }; if (!dom) return { r: 'none' };
    const t = yield* txts(h, dom); if (t.err) return { r: 'temperror' }; const recs = t.l.filter(s => /^v=spf1(\s|$)/i.test(s)); if (!recs.length) return { r: 'none' }; if (recs.length > 1) return { r: 'permerror' };
    let redir = null;
    for (const w of recs[0].split(/\s+/).slice(1)) {
      const r2 = w.match(/^redirect=(.+)$/i); if (r2) { redir = r2[1]; continue; }
      const m = w.match(/^([+\-~?]?)(all|ip4|ip6|a|mx|include)(?::([^/]+))?(?:\/(\d+))?$/i); if (!m) continue;
      const q = { '+': 'pass', '-': 'fail', '~': 'softfail', '?': 'neutral' }[m[1] || '+'], mec = m[2].toLowerCase(), arg = m[3], pl = m[4]; let ok = false;
      if (mec === 'all') ok = true; else if (mec === 'ip4' || mec === 'ip6') ok = dans(ip, arg, pl);
      else if (mec === 'a') ok = (yield* adresses(h, arg || dom)).some(a => dans(ip, a, pl));
      else if (mec === 'mx') { const mx = yield* mxDe(h, arg || dom); for (const n of mx.l || []) if ((yield* adresses(h, n.nom)).some(a => dans(ip, a, pl))) { ok = true; break; } }
      else if (mec === 'include') { const r = yield* spf(h, ip, arg, prof + 1); if (r.r === 'pass') ok = true; else if (r.r === 'none' || r.r === 'permerror') return { r: 'permerror' }; else if (r.r === 'temperror') return r; }
      if (ok) return { r: q, mec: w, rec: recs[0] };
    }
    if (redir) return yield* spf(h, ip, redir, prof + 1);
    return { r: 'neutral', rec: recs[0] };
  }
  const SPFNOM = { pass: 'Pass', fail: 'Fail', softfail: 'Softfail', neutral: 'Neutral', none: 'None', temperror: 'Temperror', permerror: 'Permerror' };

  /* ---------- DMARC ---------- */
  const lireDmarc = t => Object.fromEntries(t.split(';').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf('='); return [x.slice(0, i).trim().toLowerCase(), x.slice(i + 1).trim()]; }));
  const aligne = (a, b, mode) => { a = (a || '').toLowerCase(); b = (b || '').toLowerCase(); if (!a || !b) return false; if (a === b) return true; if (mode === 's') return false; const org = d => d.split('.').slice(-2).join('.'); return org(a) === org(b); };
  function* dmarc(h, deDom, spfR, envDom, dk) {
    const t = yield* txts(h, '_dmarc.' + deDom); const rec = (t.l || []).find(x => /^v=DMARC1/i.test(x)); if (!rec) return { res: 'none', dom: deDom };
    const p = lireDmarc(rec), spfOk = spfR === 'pass' && aligne(envDom, deDom, p.aspf), dkOk = dk && dk.res === 'pass' && aligne(dk.d, deDom, p.adkim), ok = spfOk || dkOk;
    return { res: ok ? 'pass' : 'fail', p: p.p || 'none', dom: deDom, dis: ok ? 'none' : (p.p === 'reject' ? 'reject' : p.p === 'quarantine' ? 'quarantine' : 'none'), rec };
  }

  /* ---------- la configuration de Postfix ---------- */
  const DEF = { mail_name: 'Postfix', mail_version: '3.10.5', myhostname: '', mydomain: '', myorigin: '$myhostname', mydestination: '$myhostname, localhost.$mydomain, localhost', mynetworks: '127.0.0.0/8 [::ffff:127.0.0.0]/104 [::1]/128', relayhost: '', inet_interfaces: 'all', inet_protocols: 'all', smtpd_banner: '$myhostname ESMTP $mail_name', biff: 'yes', append_dot_mydomain: 'yes', readme_directory: 'no', compatibility_level: '0', alias_maps: 'hash:/etc/aliases', alias_database: 'hash:/etc/aliases', mailbox_size_limit: '51200000', message_size_limit: '10240000', recipient_delimiter: '', smtpd_tls_cert_file: '', smtpd_tls_key_file: '', smtpd_tls_security_level: '', smtp_tls_security_level: '', smtp_tls_CApath: '', smtp_tls_session_cache_database: '', smtpd_relay_restrictions: 'permit_mynetworks, permit_sasl_authenticated, defer_unauth_destination', smtpd_recipient_restrictions: '', smtpd_milters: '', non_smtpd_milters: '', milter_default_action: 'tempfail', smtpd_sasl_type: 'cyrus', smtpd_sasl_path: 'smtpd', smtpd_sasl_auth_enable: 'no', 'policyd-spf_time_limit': '', disable_vrfy_command: 'no', maximal_queue_lifetime: '5d', queue_directory: '/var/spool/postfix', data_directory: '/var/lib/postfix', mail_owner: 'postfix', setgid_group: 'postdrop', smtpd_helo_required: 'no' };
  const lireMain = h => { const t = h.fs.lire('/etc/postfix/main.cf'), v = {}, ordre = [], inconnus = []; if (t === null) return { v, ordre, inconnus, absent: true }; let der = null;
    for (const l of t.split('\n')) { if (/^\s*#/.test(l) || !l.trim()) { der = null; continue; } if (/^[ \t]/.test(l) && der) { v[der] += ' ' + l.trim(); continue; } const m = l.match(/^([\w-]+)\s*=\s*(.*)$/); if (!m) { der = null; continue; } der = m[1]; if (!(m[1] in v)) ordre.push(m[1]); v[m[1]] = m[2].trim(); if (!(m[1] in DEF)) inconnus.push(m[1]); }
    return { v, ordre, inconnus }; };
  const conf = h => { const M = lireMain(h), memo = {}, brut = k => k in M.v ? M.v[k] : k === 'myhostname' ? nomH(h) : k === 'mydomain' ? (val('myhostname').split('.').slice(1).join('.') || 'localdomain') : (DEF[k] !== undefined ? DEF[k] : '');
    const val = (k, prof = 0) => { if (k in memo) return memo[k]; let s = brut(k); if (prof < 8) s = s.replace(/\$\{?([\w-]+)\}?/g, (_, n) => val(n, prof + 1)); memo[k] = s; return s; };
    const liste = k => val(k).split(/[\s,]+/).filter(Boolean);
    const origine = () => { const o = val('myorigin'); return o.startsWith('/') ? (h.fs.lire(o) || nomH(h)).trim() : o; };
    const master = h.fs.lire('/etc/postfix/master.cf') || '';
    return { M, val, liste, origine, nom: val('myhostname'), sub: /^submission\s+inet/m.test(master), subs: /^submissions\s+inet/m.test(master), local: d => liste('mydestination').map(x => x.toLowerCase()).includes(String(d).toLowerCase()), reseaux: () => liste('mynetworks').map(x => { const m = x.replace(/[[\]]/g, '').match(/^(.+?)(?:\/(\d+))?$/); return m; }).filter(Boolean),
      interne(ip) { return this.reseaux().some(m => dans(ip, m[1], m[2])) || IP.isLoop(ip); }, milters: (k = 'smtpd_milters') => liste(k).map(x => (x.match(/:(\d+)$/) || [])[1]).filter(Boolean).map(Number), spf: /check_policy_service\s+unix:private\/policyd-spf/.test(val('smtpd_recipient_restrictions')), relais: () => { const r = val('relayhost'); if (!r) return null; const m = r.match(/^\[?([^\]:]+)\]?(?::(\d+))?$/); return m ? { nom: m[1], port: +(m[2] || 25), direct: r.startsWith('[') } : null; } };
  };
  /* Postfix lit /etc/aliases.db, que seul newaliases fabrique : une ligne ajoutée au fichier texte n'a aucun effet avant newaliases */
  const aliases = h => { const A = {}; if (h.aliasesDb === undefined) h.aliasesDb = h.fs.lire('/etc/aliases') || ''; for (const l of h.aliasesDb.split('\n')) { const m = l.replace(/#.*/, '').match(/^([\w.+-]+)\s*:\s*(.+)$/); if (m) A[m[1].toLowerCase()] = m[2].split(',').map(x => x.trim()).filter(Boolean); } return A; };
  const destinataire = (h, local, prof = 0) => { local = local.toLowerCase().split('+')[0]; const A = aliases(h); if (A[local] && prof < 5) { const c = A[local][0]; return c.includes('@') ? { externe: c } : destinataire(h, c, prof + 1); } return compte(h, local) ? { user: local } : null; };
  const opendkim = h => { const s = h.services.get('opendkim'); if (!s || !s.actif) return null; const t = h.fs.lire('/etc/opendkim.conf') || '', g = k => ((t.match(new RegExp('^\\s*' + k + '\\s+(.+)$', 'mi')) || [])[1] || '').trim(); return { s, domaine: g('Domain'), selecteur: g('Selector'), cle: g('KeyFile'), mode: g('Mode') || 'sv', canon: g('Canonicalization') || 'simple/simple', internes: (g('InternalHosts') || '127.0.0.1').split(/[\s,]+/).filter(Boolean) }; };
  const opendmarcC = h => { const s = h.services.get('opendmarc'); if (!s || !s.actif) return null; const t = h.fs.lire('/etc/opendmarc.conf') || '', g = k => ((t.match(new RegExp('^\\s*' + k + '\\s+(.+)$', 'mi')) || [])[1] || '').trim(); return { s, id: g('AuthservID') || nomH(h), rejeter: /^(true|yes|1)$/i.test(g('RejectFailures')) }; };

  /* ---------- le journal ---------- */
  /* un léger décalage (un millionième de ms par ligne) garde l'ordre exact quand le journal mélange plusieurs services */
  const J = (h, srv, prog, pid, msg) => srv.log.push(Object.assign(new String(msg), { t: h.sim.now + (h.jn = (h.jn || 0) + 1) * 1e-6, prog, pid }));
  const pids = (h, srv) => { if (srv.pids) return srv.pids; let p = 1200 + Math.floor(h.sim.hasard() * 400); const n = () => (p += 2 + Math.floor(h.sim.hasard() * 9)); srv.pids = { master: n(), qmgr: n(), pickup: n(), cleanup: n(), local: n(), smtp: n(), bounce: n(), spf: n() }; return srv.pids; };

  /* ---------- lire des lignes sur une connexion (TCP ou TLS) ---------- */
  const lecteur = c => { let b = ''; const L = { c, *ligne() { for (; ;) { const i = b.indexOf('\n'); if (i >= 0) { L.nu = b[i - 1] !== '\r'; const l = b.slice(0, i).replace(/\r$/, ''); b = b.slice(i + 1); return l; } const r = yield L.c.lire(); if (!r || !r.data) { if (b) { const l = b.replace(/\r$/, ''); b = ''; return l; } return null; } b += U.text(r.data); } } }; return L; };

  /* ---------- les boîtes aux lettres (format mbox, /var/mail/utilisateur) ---------- */
  const lireBoite = t => { const M = []; if (!t) return M; const L = t.split('\n'); let cur = null; for (let i = 0; i < L.length; i++) { const l = L[i]; if (/^From \S+ /.test(l) && (i === 0 || L[i - 1] === '')) { cur = { de: l.split(' ')[1], ligne: l, l: [] }; M.push(cur); continue; } if (cur) cur.l.push(l.replace(/^>From /, 'From ')); } for (const m of M) { while (m.l.length && m.l[m.l.length - 1] === '') m.l.pop(); m.texte = m.l.join('\n') + '\n'; delete m.l; } return M; };
  const deposerBoite = (h, user, de, texte) => { const p = '/var/mail/' + user, m = lireMsg(texte), corps = m.corps.replace(/^From /gm, '>From '); h.fs.ajouter(p, `From ${de || 'MAILER-DAEMON'}  ${dateMbox(h.sim)}\n${m.E.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${corps}${corps.endsWith('\n') ? '' : '\n'}\n`); const nd = h.fs.noeud(p); if (nd) { nd.o = user; nd.m = '0600'; } };
  const ecrireBoite = (h, user, M) => { const p = '/var/mail/' + user; h.fs.ecrire(p, M.map(m => { const x = lireMsg(m.texte); return `${m.ligne}\n${x.E.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${x.corps.replace(/^From /gm, '>From ')}\n`; }).join('')); const nd = h.fs.noeud(p); if (nd) { nd.o = user; nd.m = '0600'; } };

  /* =====================================================================================
     LE CŒUR DE POSTFIX : un message entre (par SMTP ou par la commande mail), on le range, on le signe ou on le vérifie,
     puis on le livre : dans une boîte d'ici, ou en le portant au serveur du destinataire.
     ===================================================================================== */
  function* traiter(h, srv, e) {
    const P = conf(h), I = pids(h, srv), id = e.qid || qid(h), m = lireMsg(e.texte), t0 = e.t0 || h.sim.now, cl = e.ctx || {};
    h.fileMail = h.fileMail || [];
    /* l'en-tête Received de cette étape */
    const date = dateMail(h.sim);
    if (cl.local) m.E.unshift(['Received', `by ${P.nom} (${P.val('mail_name')}, from userid ${cl.uid})\n\tid ${id}; ${date.replace('+0000', '+0000 (UTC)')}`]);
    else { const proto = (cl.ehlo ? 'ESMTP' : 'SMTP') + (cl.tls ? 'S' : '') + (cl.auth ? 'A' : ''); m.E.unshift(['Received', `from ${cl.helo || 'unknown'} (${cl.nomClient || 'unknown'} [${cl.ip}])\n${cl.tls ? '\t(using TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits)\n\t key-exchange X25519 server-signature ECDSA (P-256) server-digest SHA256)\n\t(No client certificate requested)\n' : ''}${cl.auth ? `\t(Authenticated sender: ${cl.auth})\n` : ''}\tby ${P.nom} (${P.val('mail_name')}) with ${proto} id ${id}\n\t${e.a.length === 1 ? `for <${e.a[0]}>; ` : ''}${date.replace('+0000', '+0000 (UTC)')}`]); }
    if (e.spfEntete) m.E.unshift(['Received-SPF', e.spfEntete]);
    /* cleanup : ce qui manque, on l'ajoute… mais seulement pour le courrier local (Postfix ≥ 2.6 : always_add_missing_headers = no, local_header_rewrite_clients = permit_inet_interfaces) */
    const complete = cl.local || /^(127\.|::1$)/.test(cl.ip || '') || String(P.val('always_add_missing_headers') || 'no') === 'yes';
    if (complete && entete(m, 'Message-Id') === null && entete(m, 'Message-ID') === null) m.E.push(['Message-Id', `<${pile(h.sim)}.${id}@${P.nom}>`]);
    if (complete && entete(m, 'Date') === null) m.E.push(['Date', date.replace('+0000', '+0000 (UTC)')]);
    if (complete && entete(m, 'From') === null) { const c = cl.local && compte(h, cl.user); m.E.push(['From', c && c.nom ? `${c.nom} <${e.de}>` : `<${e.de}>`]); }
    if (!e.qid) J(h, srv, 'postfix/cleanup', I.cleanup, `${id}: message-id=${entete(m, 'Message-Id') || entete(m, 'Message-ID') || '<>'}`);
    else J(h, srv, 'postfix/cleanup', I.cleanup, `${id}: message-id=${entete(m, 'Message-Id') || entete(m, 'Message-ID') || '<>'}`);
    const deDom = domaineDe(adresse(entete(m, 'From'))), interne = cl.local || cl.auth || (cl.ip && P.interne(cl.ip));
    /* les milters : OpenDKIM (signer ou vérifier), puis OpenDMARC */
    const ports = P.milters(cl.local ? 'non_smtpd_milters' : 'smtpd_milters');
    let dk = null;
    if (ports.includes(8891)) { const K = opendkim(h); if (!K) J(h, srv, cl.local ? 'postfix/cleanup' : 'postfix/cleanup', I.cleanup, `warning: connect to Milter service inet:localhost:8891: Connection refused`);
      else { const ici = cl.local || cl.auth || K.internes.some(x => { const q = x.split('/'); return x === cl.ip || (IP.ok(q[0]) && dans(cl.ip, q[0], q[1])); });
        if (ici && K.mode.includes('s') && deDom === K.domaine.toLowerCase()) { const pem = h.fs.lire(K.cle); if (pem) { signer(h, m, K.domaine, K.selecteur, pem, K.canon); J(h, K.s, 'opendkim', K.s.pid || 611, `${id}: DKIM-Signature field added (s=${K.selecteur}, d=${K.domaine})`); } else J(h, K.s, 'opendkim', K.s.pid || 611, `${K.cle}: open(): No such file or directory`); }
        else if (!ici && K.mode.includes('v') && entete(m, 'DKIM-Signature')) { dk = yield* verifierDkim(h, m); if (dk.res === 'pass') J(h, K.s, 'opendkim', K.s.pid || 611, `${id}: DKIM verification successful`); else if (dk.res === 'fail') J(h, K.s, 'opendkim', K.s.pid || 611, `${id}: bad signature data`); else J(h, K.s, 'opendkim', K.s.pid || 611, `${id}: key retrieval failed (s=${dk.s}, d=${dk.d}): ${dk.raison}`);
          m.E.unshift(['Authentication-Results', `${P.nom};\n\tdkim=${dk.res}${dk.res === 'pass' ? ' (256-bit key; unprotected)' : dk.raison ? ` reason="${dk.raison}"` : ''} header.d=${dk.d} header.i=@${dk.d} header.a=${dk.a} header.s=${dk.s} header.b=${dk.b8};\n\tdkim-atps=neutral`]); } } }
    if (ports.includes(8893) && !interne) { const D = opendmarcC(h); if (!D) J(h, srv, 'postfix/cleanup', I.cleanup, `warning: connect to Milter service inet:localhost:8893: Connection refused`);
      else { const r = yield* dmarc(h, deDom, e.spf, domaineDe(e.de), dk); J(h, D.s, 'opendmarc', D.s.pid || 613, `${id}: ${deDom} ${r.res}`);
        if (r.res === 'fail' && r.p === 'reject' && D.rejeter) { J(h, srv, 'postfix/cleanup', I.cleanup, `${id}: milter-reject: END-OF-MESSAGE from ${cl.nomClient || 'unknown'}[${cl.ip}]: 5.7.1 rejected by DMARC policy for ${deDom}; from=<${e.de}> to=<${e.a[0]}> proto=ESMTP helo=<${cl.helo}>`); h.noter(7, 'app', `${h.nom} applique la politique DMARC de ${deDom} : « rejeter ce qui échoue ». Ni SPF ni DKIM ne prouvent que ce message vient de ${deDom}. Il est refusé avant d'entrer.`, `DMARC fail → 550 5.7.1 (p=reject)`, { dir: 'up' }); return { code: `550 5.7.1 rejected by DMARC policy for ${deDom}`, rejet: true }; }
        m.E.unshift(['Authentication-Results', `${D.id}; dmarc=${r.res}${r.res === 'none' ? '' : ` (p=${r.p} dis=${r.dis})`} header.from=${deDom}`]); } }
    const texte = ecrireMsg(m), taille = U.utf8(texte).length;
    J(h, srv, 'postfix/qmgr', I.qmgr, `${id}: from=<${e.de}>, size=${taille}, nrcpt=${e.a.length} (queue active)`);
    const q = { id, de: e.de, a: e.a.slice(), texte, taille, t0, ctx: cl };
    h.lancer('postfix/qmgr', () => livrer(h, srv, q)).service = true;
    return { code: `250 2.0.0 Ok: queued as ${id}`, id };
  }

  /* livrer : chaque destinataire, ici ou ailleurs */
  function* livrer(h, srv, q) {
    const P = conf(h), I = pids(h, srv); yield att.dormir(h.sim, 30); const reste = [], loin = {};
    for (const a of q.a) { const dom = domaineDe(a), loc = a.split('@')[0];
      if (P.local(dom) || !dom) { const d = destinataire(h, loc); const delai = h.sim.now - q.t0;
        if (d && d.user) { const m = lireMsg(q.texte); m.E.unshift(['Return-Path', `<${q.de}>`], ['X-Original-To', a], ['Delivered-To', d.user === loc ? a : `${d.user}@${P.origine()}`] /* un alias sans domaine reçoit @$myorigin (append_at_myorigin) */); deposerBoite(h, d.user, q.de, ecrireMsg(m)); J(h, srv, 'postfix/local', I.local, `${q.id}: to=<${d.user === loc ? a : d.user + '@' + P.origine()}>, ${d.user === loc ? '' : `orig_to=<${a}>, `}relay=local, delay=${sec(delai)}, delays=${sec(delai * 0.6)}/0.01/0/${sec(delai * 0.3)}, dsn=2.0.0, status=sent (delivered to mailbox)`); h.noter(7, 'app', `${h.nom} range le message dans la boîte de ${d.user} : le fichier /var/mail/${d.user}. Le voyage est fini.`, `livré dans /var/mail/${d.user}`, { dir: 'up' }); }
        else if (d && d.externe) { (loin[domaineDe(d.externe)] = loin[domaineDe(d.externe)] || []).push(d.externe); }
        else { J(h, srv, 'postfix/local', I.local, `${q.id}: to=<${a}>, relay=local, delay=${sec(delai)}, delays=0.01/0.01/0/0, dsn=5.1.1, status=bounced (unknown user: "${loc}")`); yield* renvoyer(h, srv, q, a, `unknown user: "${loc}"`, '5.1.1'); } }
      else (loin[dom] = loin[dom] || []).push(a); }
    for (const dom in loin) { const r = yield* expedier(h, srv, q, dom, loin[dom]); if (r === 'differe') reste.push(...loin[dom]); }
    if (reste.length) { q.a = reste; q.differe = true; h.fileMail.push(q); } else J(h, srv, 'postfix/qmgr', I.qmgr, `${q.id}: removed`);
  }

  /* expedier : porter le message au serveur de l'autre domaine (enregistrement MX), en SMTP, comme un client */
  function* expedier(h, srv, q, dom, A) {
    const P = conf(h), I = pids(h, srv), rel = P.relais(); let cibles = [];
    if (rel) cibles = [{ nom: rel.nom, port: rel.port }];
    else { const mx = yield* mxDe(h, dom); if (mx.err) { J(h, srv, 'postfix/smtp', I.smtp, `${q.id}: to=<${A[0]}>, relay=none, delay=${sec(h.sim.now - q.t0)}, delays=0/0/${sec(h.sim.now - q.t0)}/0, dsn=4.4.3, status=deferred (Host or domain name not found. Name service error for name=${dom} type=MX: Host not found, try again)`); return 'differe'; }
      if (!mx.l.length && mx.rcode === 3) { for (const a of A) { J(h, srv, 'postfix/smtp', I.smtp, `${q.id}: to=<${a}>, relay=none, delay=${sec(h.sim.now - q.t0)}, delays=0/0/0.1/0, dsn=5.4.4, status=bounced (Host or domain name not found. Name service error for name=${dom} type=A: Host not found)`); yield* renvoyer(h, srv, q, a, `Host or domain name not found. Name service error for name=${dom} type=A: Host not found`, '5.4.4'); } return 'fini'; }
      cibles = mx.l.length ? mx.l.map(x => ({ nom: x.nom, port: 25 })) : [{ nom: dom, port: 25 }];
      h.noter(7, 'dns', `${h.nom} cherche où livrer le courrier de ${dom} : il demande au DNS l'enregistrement MX. Réponse : ${cibles.map(c => c.nom).join(', ')}.`, `MX ${dom} → ${cibles.map(c => c.nom).join(', ')}`, { dir: 'down' }); }
    let dernier = null;
    for (const cb of cibles) { const ips = IP.ok(cb.nom) ? [cb.nom] : yield* adresses(h, cb.nom); if (!ips.length) { dernier = `Host or domain name not found. Name service error for name=${cb.nom} type=A: Host not found`; continue; }
      const ip = ips[0], c = h.tcpConnecter(ip, cb.port, 'smtp'), ok = yield att.max(h.sim, 30000, c.etablie());
      if (!ok) { if (!c.err) c.couper(); dernier = `connect to ${cb.nom}[${ip}]:${cb.port}: ${c.err === 'ECONNREFUSED' ? 'Connection refused' : 'Connection timed out'}`; J(h, srv, 'postfix/smtp', I.smtp, dernier); continue; }
      let tlsLog = null; const r = yield* clientSmtp(h, c, { helo: P.nom, de: q.de, a: A, data: q.texte, tls: P.val('smtp_tls_security_level') === 'encrypt' ? 'encrypt' : P.val('smtp_tls_security_level') ? 'may' : 'non', nom: cb.nom, prog: 'smtp', surTls: () => { tlsLog = true; }, quoi: `le message ${q.id}` });
      if (tlsLog) J(h, srv, 'postfix/smtp', I.smtp, `Trusted TLS connection established to ${cb.nom}[${ip}]:${cb.port}: TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits) key-exchange X25519 server-signature ECDSA (P-256) server-digest SHA256`);
      const delai = h.sim.now - q.t0, dl = `delay=${sec(delai)}, delays=0.02/0.01/${sec(delai * 0.4)}/${sec(delai * 0.5)}`, relay = `relay=${cb.nom}[${ip}]:${cb.port}`;
      if (r.err === 'coupe' || !r.r) { dernier = `lost connection with ${cb.nom}[${ip}] while receiving the initial server greeting`; continue; }
      const rep = r.r.l.map(x => x.slice(4)).join(' '), code = r.r.code, cmdE = { MAIL: 'MAIL FROM', RCPT: 'RCPT TO', DATA: 'end of DATA', banner: 'the initial server greeting', EHLO: 'EHLO' }[r.etape] || r.etape;
      if (r.ok) { for (const a of A) if (!r.refus.some(x => x[0] === a)) J(h, srv, 'postfix/smtp', I.smtp, `${q.id}: to=<${a}>, ${relay}, ${dl}, dsn=2.0.0, status=sent (${code} ${rep})`); h.noter(7, 'app', `${cb.nom} a répondu « ${code} » : il a pris le message en charge. Pour ${h.nom}, le travail est fini.`, `${code} ${rep}`, { dir: 'up' }); }
      for (const [a, rr] of r.refus || []) { const t = rr.l.map(x => x.slice(4)).join(' '), en = String(rr.code)[0] === '4'; J(h, srv, 'postfix/smtp', I.smtp, `${q.id}: to=<${a}>, ${relay}, ${dl}, dsn=${(t.match(/^\d\.\d\.\d+/) || [en ? '4.0.0' : '5.0.0'])[0]}, status=${en ? 'deferred' : 'bounced'} (host ${cb.nom}[${ip}] said: ${rr.code} ${t} (in reply to RCPT TO command))`); if (!en) yield* renvoyer(h, srv, q, a, `host ${cb.nom}[${ip}] said: ${rr.code} ${t} (in reply to RCPT TO command)`, (t.match(/^\d\.\d\.\d+/) || ['5.0.0'])[0]); }
      if (!r.ok && r.etape !== 'RCPT') { const en = String(code)[0] === '4'; for (const a of A) { J(h, srv, 'postfix/smtp', I.smtp, `${q.id}: to=<${a}>, ${relay}, ${dl}, dsn=${(rep.match(/^\d\.\d\.\d+/) || [en ? '4.0.0' : '5.0.0'])[0]}, status=${en ? 'deferred' : 'bounced'} (host ${cb.nom}[${ip}] said: ${code} ${rep} (in reply to ${cmdE} command))`); if (!en) yield* renvoyer(h, srv, q, a, `host ${cb.nom}[${ip}] said: ${code} ${rep} (in reply to ${cmdE} command)`, (rep.match(/^\d\.\d\.\d+/) || ['5.0.0'])[0]); } if (en) return 'differe'; }
      return 'fini'; }
    for (const a of A) J(h, srv, 'postfix/smtp', I.smtp, `${q.id}: to=<${a}>, relay=none, delay=${sec(h.sim.now - q.t0)}, delays=0.02/0/${sec(h.sim.now - q.t0)}/0, dsn=4.4.1, status=deferred (${dernier || 'no route to host'})`);
    return 'differe';
  }

  /* renvoyer : l'avis de non-remise, adressé à l'expéditeur */
  function* renvoyer(h, srv, q, a, raison, dsn) {
    if (!q.de) return; const P = conf(h), I = pids(h, srv), id = qid(h);
    J(h, srv, 'postfix/bounce', I.bounce, `${q.id}: sender non-delivery notification: ${id}`);
    const texte = `From: MAILER-DAEMON@${P.nom} (Mail Delivery System)\nSubject: Undelivered Mail Returned to Sender\nTo: ${q.de}\nAuto-Submitted: auto-replied\nMIME-Version: 1.0\nContent-Type: text/plain; charset=us-ascii\n\nThis is the mail system at host ${P.nom}.\n\nI'm sorry to have to inform you that your message could not\nbe delivered to one or more recipients. It's attached below.\n\nFor further assistance, please send mail to postmaster.\n\nIf you do so, please include this problem report. You can\ndelete your own text from the attached returned message.\n\n                   The mail system\n\n<${a}>: ${raison}\n\n--- Message d'origine (en-têtes) ---\n${q.texte.split('\n\n')[0]}\n`;
    J(h, srv, 'postfix/cleanup', I.cleanup, `${id}: message-id=<${pile(h.sim)}.${id}@${P.nom}>`);
    const m = lireMsg(texte); m.E.unshift(['Received', `by ${P.nom} (${P.val('mail_name')})\n\tid ${id}; ${dateMail(h.sim).replace('+0000', '+0000 (UTC)')}`]); m.E.push(['Message-Id', `<${pile(h.sim)}.${id}@${P.nom}>`], ['Date', dateMail(h.sim).replace('+0000', '+0000 (UTC)')]);
    const t = ecrireMsg(m); J(h, srv, 'postfix/qmgr', I.qmgr, `${id}: from=<>, size=${U.utf8(t).length}, nrcpt=1 (queue active)`); void dsn;
    h.lancer('postfix/qmgr', () => livrer(h, srv, { id, de: '', a: [q.de], texte: t, taille: t.length, t0: h.sim.now, ctx: { local: true } })).service = true;
  }

  /* =====================================================================================
     LE CLIENT SMTP : utilisé par Postfix (pour porter un message), par swaks et par curl.
     ===================================================================================== */
  const DIT_C = { EHLO: 'se présente (EHLO) et demande ce que le serveur sait faire', HELO: 'se présente (HELO, l\'ancienne façon)', STARTTLS: 'demande à passer en chiffré (STARTTLS)', AUTH: 'donne son identifiant et son mot de passe (AUTH)', MAIL: 'annonce l\'expéditeur de l\'enveloppe (MAIL FROM)', RCPT: 'annonce un destinataire (RCPT TO)', DATA: 'annonce qu\'il va envoyer le message (DATA)', QUIT: 'dit au revoir (QUIT)', RSET: 'efface la transaction en cours (RSET)', NOOP: 'vérifie que le serveur est là (NOOP)' };
  function* clientSmtp(h, c, o) {
    let ch = c, L = lecteur(c), chiffre = false, offre = [];
    const T = (s, l) => { if (o.trace) o.trace(s, l, chiffre); };
    const rep = function* () { const l = []; for (; ;) { const x = yield* L.ligne(); if (x === null) return l.length ? { code: +l[l.length - 1].slice(0, 3) || 0, l } : null; l.push(x); T('<', x); if (!/^\d{3}-/.test(x)) break; } return { code: +l[l.length - 1].slice(0, 3) || 0, l }; };
    const dit = (ligne, s) => { T('>', ligne); const k = ligne.split(' ')[0].toUpperCase(); ch.envoyer(ligne + '\r\n', s || `${h.nom} ${DIT_C[k] || 'parle au serveur'}${chiffre ? ', dans le tunnel chiffré' : ', en clair'}.`, `SMTP ${k === 'AUTH' ? 'AUTH ' + (ligne.split(' ')[1] || '') : ligne.slice(0, 60)}`); };
    const fin = function* (x) { try { dit('QUIT'); yield* rep(); } catch (e) { /* */ } ch.fermer(); return x; };
    if (o.tls === 'connect') { const t = yield* RX.tlsClient(h, c, o.nom, []); if (!t) return { err: 'tls', etape: 'tls' }; ch = t; L = lecteur(t); chiffre = true; if (o.surTls) o.surTls(t); }
    let r = yield* rep(); if (!r) return { err: 'coupe', etape: 'banner' }; if (r.code !== 220) return yield* fin({ r, etape: 'banner' });
    const ehlo = function* () { dit('EHLO ' + o.helo); let x = yield* rep(); if (x && x.code !== 250) { dit('HELO ' + o.helo); x = yield* rep(); } if (x) offre = x.l.map(l => l.slice(4).toUpperCase()); return x; };
    r = yield* ehlo(); if (!r) return { err: 'coupe', etape: 'EHLO' }; if (r.code !== 250) return yield* fin({ r, etape: 'EHLO' });
    if (o.tls !== 'non' && !chiffre && offre.includes('STARTTLS')) { dit('STARTTLS'); r = yield* rep(); if (r && r.code === 220) { const t = yield* RX.tlsClient(h, c, o.nom, []); if (!t) return { err: 'tls', etape: 'tls' }; ch = t; L = lecteur(t); chiffre = true; if (o.surTls) o.surTls(t); r = yield* ehlo(); if (!r) return { err: 'coupe', etape: 'EHLO' }; } else if (o.tls === 'encrypt') return yield* fin({ r, etape: 'STARTTLS' }); }
    else if (o.tls === 'encrypt' && !chiffre) return yield* fin({ err: 'notls', r, etape: 'STARTTLS' });
    if (o.auth) { const a = offre.find(x => x.startsWith('AUTH')), meth = (o.auth.meth || (a && a.includes('PLAIN') ? 'PLAIN' : 'LOGIN')).toUpperCase(); if (!a) return yield* fin({ err: 'noauth', r, etape: 'AUTH' });
      if (meth === 'PLAIN') { dit('AUTH PLAIN ' + b64t('\0' + o.auth.u + '\0' + o.auth.p)); r = yield* rep(); }
      else { dit('AUTH LOGIN'); r = yield* rep(); if (r && r.code === 334) { dit(b64t(o.auth.u), `${h.nom} envoie l'identifiant, en base64 (ce n'est pas un chiffrement).`); r = yield* rep(); } if (r && r.code === 334) { dit(b64t(o.auth.p), `${h.nom} envoie le mot de passe, en base64. Sans TLS, n'importe qui pourrait le relire.`); r = yield* rep(); } }
      if (!r || r.code !== 235) return yield* fin({ r, etape: 'AUTH' }); }
    dit(`MAIL FROM:<${o.de}>`); r = yield* rep(); if (!r) return { err: 'coupe', etape: 'MAIL' }; if (r.code !== 250) return yield* fin({ r, etape: 'MAIL' });
    const refus = []; let n = 0; for (const a of o.a) { dit(`RCPT TO:<${a}>`); const x = yield* rep(); if (!x) return { err: 'coupe', etape: 'RCPT' }; if (x.code === 250 || x.code === 251) n++; else refus.push([a, x]); r = x; }
    if (!n) return yield* fin({ r, etape: 'RCPT', refus });
    if (o.quitter === 'RCPT') return yield* fin({ ok: true, r, etape: 'RCPT', refus });
    dit('DATA'); r = yield* rep(); if (!r) return { err: 'coupe', etape: 'DATA' }; if (r.code !== 354) return yield* fin({ r, etape: 'DATA', refus });
    const lignes = String(o.data).replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n').map(l => l.startsWith('.') ? '.' + l : l); for (const l of lignes) T('>', l); T('>', '.');
    ch.envoyer(lignes.join('\r\n') + '\r\n.\r\n', `${h.nom} envoie ${o.quoi || 'le message'} : les en-têtes, une ligne vide, le texte, puis un point seul sur sa ligne pour dire « fini ».${chiffre ? ' Tout passe dans le tunnel TLS.' : ' En clair : chaque routeur sur le chemin peut le lire.'}`, `SMTP DATA (${lignes.length} lignes)`);
    r = yield* rep(); if (!r) return { err: 'coupe', etape: 'DATA' }; const ok = r.code === 250;
    return yield* fin({ ok, r, etape: 'DATA', refus, chiffre });
  }

  /* =====================================================================================
     LE SERVEUR SMTP (smtpd) : ports 25 (entre serveurs), 587 (soumission, STARTTLS), 465 (soumission, TLS d'emblée)
     ===================================================================================== */
  const EHLO_L = (P, ctx) => [P.nom, 'PIPELINING', `SIZE ${P.val('message_size_limit')}`, ...(P.val('disable_vrfy_command') === 'yes' ? [] : ['VRFY']), 'ETRN', ...(ctx.tls || !P.val('smtpd_tls_cert_file') ? [] : ['STARTTLS']), ...(ctx.authOk ? ['AUTH PLAIN LOGIN'] : []), 'ENHANCEDSTATUSCODES', '8BITMIME', 'DSN', 'SMTPUTF8', 'CHUNKING'];
  const DIT_S = c => c === 220 ? 'est prêt' : c === 221 ? 'dit au revoir et raccroche' : c === 250 ? 'répond « d\'accord »' : c === 235 ? 'accepte l\'identifiant et le mot de passe' : c === 334 ? 'attend la suite de l\'authentification' : c === 354 ? 'dit « allez-y, j\'écoute ; finissez par un point seul sur une ligne »' : String(c)[0] === '4' ? 'refuse pour l\'instant (code 4xx : réessayez plus tard)' : String(c)[0] === '5' ? 'refuse pour de bon (code 5xx)' : 'répond';
  function* smtpd(h, srv, c, mode, pid) {
    const P = conf(h), I = pids(h, srv), prog = mode === 'submission' ? 'postfix/submission/smtpd' : mode === 'submissions' ? 'postfix/submissions/smtpd' : 'postfix/smtpd';
    const ctx = { ip: c.rip, port: c.rport, tls: false, auth: null, helo: null, ehlo: false, authOk: false, cmds: {}, n: 0 };
    let ch = c, L = lecteur(c), tr = null; const Jx = m => J(h, srv, prog, pid, m);
    const env = (l, s) => { const L2 = [].concat(l), code = +L2[L2.length - 1].slice(0, 3); ch.envoyer(L2.join('\r\n') + '\r\n', s || `${h.nom} (Postfix) ${DIT_S(code)}${ctx.tls ? ', dans le tunnel chiffré' : ''}.`, `SMTP ${L2[L2.length === 1 ? 0 : 0].slice(0, 60)}${L2.length > 1 ? ` (+${L2.length - 1} lignes)` : ''}`); };
    const compter = k => { ctx.cmds[k] = ctx.cmds[k] || [0, 0]; ctx.cmds[k][1]++; }, reussi = k => { ctx.cmds[k][0]++; };
    const bilan = () => { const K = Object.keys(ctx.cmds); let a = 0, b = 0; const s = K.map(k => { const [x, y] = ctx.cmds[k]; a += x; b += y; return `${k.toLowerCase()}=${x === y ? x : x + '/' + y}`; }); return s.join(' ') + ` commands=${a === b ? a : a + '/' + b}`; };
    ctx.nomClient = (yield* RX.ipVersNom(h, c.rip)) || 'unknown';
    if (mode === 'submissions') { const t = yield* RX.tlsServeur(h, c, P.nom, []); if (!t) { Jx(`warning: TLS library problem: error:0A000126:SSL routines::unexpected eof while reading`); Jx(`lost connection after CONNECT from ${ctx.nomClient}[${ctx.ip}]`); return; } ch = t; L = lecteur(t); ctx.tls = true; }
    Jx(`connect from ${ctx.nomClient}[${ctx.ip}]`);
    const sasl = () => { const d = h.services.get('dovecot'); return mode !== 'smtp' && ctx.tls && d && d.actif; };
    ctx.authOk = sasl(); env(`220 ${P.val('smtpd_banner')}`, `${h.nom} décroche et se présente : « 220, ici ${P.nom}, serveur de courrier Postfix ». Il attend qu'on lui parle.`);
    try { for (; ;) {
      const l = yield* L.ligne(); if (l === null) { Jx(`lost connection after ${ctx.der || 'CONNECT'} from ${ctx.nomClient}[${ctx.ip}]`); break; }
      const k = (l.match(/^\s*(\S+)/) || [, ''])[1].toUpperCase(), arg = l.replace(/^\s*\S+\s*/, ''); ctx.der = k || 'CONNECT';
      if (/^(GET|POST|HEAD|PUT|CONNECT|USER)$/.test(k)) { Jx(`warning: non-SMTP command from ${ctx.nomClient}[${ctx.ip}]: ${l}`); env('221 2.7.0 Error: I can break rules, too. Goodbye.'); break; }
      if (!k) { env('500 5.5.2 Error: bad syntax'); continue; }
      compter(k);
      if (k === 'EHLO' || k === 'HELO') { if (!arg) { env(`501 Syntax: ${k} hostname`); continue; } ctx.helo = arg.trim(); ctx.ehlo = k === 'EHLO'; tr = null; ctx.authOk = sasl(); reussi(k); env(k === 'HELO' ? `250 ${P.nom}` : EHLO_L(P, ctx).map((x, i, a) => `250${i === a.length - 1 ? ' ' : '-'}${x}`), `${h.nom} répond à ${ctx.helo} et donne la liste de ce qu'il sait faire${!ctx.tls && P.val('smtpd_tls_cert_file') ? ', dont STARTTLS : passer en chiffré' : ''}${ctx.authOk ? ', dont AUTH : vérifier un mot de passe' : ''}.`); continue; }
      if (k === 'STARTTLS') { if (ctx.tls) { env('554 5.5.1 Error: TLS already active'); continue; } if (!P.val('smtpd_tls_cert_file')) { env('502 5.5.1 Error: command not implemented'); continue; } reussi(k); env('220 2.0.0 Ready to start TLS', `${h.nom} dit « allez-y » : la poignée de main TLS commence. Tout ce qui suit sera chiffré.`); const t = yield* RX.tlsServeur(h, c, P.nom, []); if (!t) { Jx(`lost connection after STARTTLS from ${ctx.nomClient}[${ctx.ip}]`); return; } ch = t; L = lecteur(t); ctx.tls = true; ctx.helo = null; tr = null; ctx.authOk = sasl(); continue; }
      if (k === 'QUIT') { reussi(k); env('221 2.0.0 Bye'); break; }
      if (k === 'NOOP') { reussi(k); env('250 2.0.0 Ok'); continue; }
      if (k === 'RSET') { reussi(k); tr = null; env('250 2.0.0 Ok'); continue; }
      if (k === 'VRFY') { if (P.val('disable_vrfy_command') === 'yes') { env('502 5.5.1 VRFY command is disabled'); continue; } const u = adresse(arg).split('@')[0], d = u && destinataire(h, u); reussi(k); env(d ? `252 2.0.0 ${adresse(arg)}` : `550 5.1.1 <${adresse(arg)}>: Recipient address rejected: User unknown in local recipient table`); continue; }
      if (k === 'AUTH') { if (!ctx.authOk) { env(mode === 'smtp' || ctx.tls ? '503 5.5.1 Error: authentication not enabled' : '503 5.5.1 Error: authentication not enabled'); continue; } if (ctx.auth) { env('503 5.5.1 Error: already authenticated'); continue; }
        const w = arg.split(/\s+/), meth = (w[0] || '').toUpperCase(); let u = null, p = null;
        if (meth === 'PLAIN') { let b = w[1]; if (!b) { env('334 '); b = yield* L.ligne(); } const d = deb64t(b || '').split('\0'); u = d[1]; p = d[2]; }
        else if (meth === 'LOGIN') { env('334 VXNlcm5hbWU6', `${h.nom} demande l'identifiant (« VXNlcm5hbWU6 », c'est « Username: » en base64).`); u = deb64t((yield* L.ligne()) || ''); env('334 UGFzc3dvcmQ6', `${h.nom} demande le mot de passe (« UGFzc3dvcmQ6 », c'est « Password: » en base64).`); p = deb64t((yield* L.ligne()) || ''); }
        else { env('535 5.7.8 Error: authentication failed: Invalid authentication mechanism'); continue; }
        if (u && RX.verifMdp(h, u, p)) { ctx.auth = u; reussi(k); env('235 2.7.0 Authentication successful'); h.noter(7, 'app', `${h.nom} a demandé à Dovecot de vérifier le mot de passe de ${u} : c'est bon. ${ctx.ip} peut maintenant envoyer du courrier vers n'importe où.`, `SASL ${meth} : ${u} authentifié`, { dir: 'up' }); }
        else { yield att.dormir(h.sim, 1500); Jx(`warning: ${ctx.nomClient}[${ctx.ip}]: SASL ${meth} authentication failed: (reason unavailable), sasl_username=${u || ''}`); env('535 5.7.8 Error: authentication failed: (reason unavailable)'); }
        continue; }
      if (k === 'MAIL') { const m = l.match(/^\s*MAIL\s+FROM:\s*<([^>]*)>/i); if (!ctx.helo && P.val('smtpd_helo_required') === 'yes') { env('503 5.5.1 Error: send HELO/EHLO first'); continue; } if (!ctx.helo) { env('503 5.5.1 Error: send HELO/EHLO first'); continue; } if (tr) { env('503 5.5.1 Error: nested MAIL command'); continue; } if (!m) { env('501 5.5.4 Syntax: MAIL FROM:<address>'); continue; } if (mode !== 'smtp' && !ctx.tls) { env('530 5.7.0 Must issue a STARTTLS command first'); continue; } tr = { de: m[1], a: [], spf: null }; reussi(k); env('250 2.1.0 Ok', `${h.nom} note l'expéditeur de l'enveloppe : <${m[1]}>. Il ne vérifie encore rien : il attend les destinataires.`); continue; }
      if (k === 'RCPT') { const m = l.match(/^\s*RCPT\s+TO:\s*<([^>]*)>/i); if (!tr) { env('503 5.5.1 Error: need MAIL command'); continue; } if (!m) { env('501 5.5.4 Syntax: RCPT TO:<address>'); continue; }
        const a = m[1], dom = domaineDe(a), loc = a.split('@')[0], ref = (code, txt, expl) => { Jx(`NOQUEUE: reject: RCPT from ${ctx.nomClient}[${ctx.ip}]: ${code} ${txt}; from=<${tr.de}> to=<${a}> proto=${ctx.ehlo ? 'ESMTP' : 'SMTP'} helo=<${ctx.helo}>`); env(`${code} ${txt}`, expl); };
        if (mode !== 'smtp' && !ctx.auth) { ref(554, `5.7.1 <${ctx.nomClient}[${ctx.ip}]>: Client host rejected: Access denied`, `${h.nom} refuse : sur ce port, on ne dépose du courrier qu'après s'être identifié (AUTH).`); continue; }
        const interne = ctx.auth || P.interne(ctx.ip);
        if (P.local(dom)) { if (!destinataire(h, loc)) { ref(550, `5.1.1 <${a}>: Recipient address rejected: User unknown in local recipient table`, `${h.nom} ne connaît personne qui s'appelle ${loc} ici : refusé.`); continue; } }
        else if (!interne) { ref(454, `4.7.1 <${a}>: Relay access denied`, `${h.nom} refuse de relayer : ${dom} n'est pas un domaine d'ici, et ${ctx.ip} n'est ni une machine de confiance ni un utilisateur identifié. Sinon, n'importe qui pourrait se servir de lui pour envoyer du spam.`); continue; }
        if (P.spf && !interne && !tr.spf) { const envd = domaineDe(tr.de) || ctx.helo, r = yield* spf(h, ctx.ip, envd); tr.spf = r.r; const S2 = SPFNOM[r.r];
          if (r.r === 'fail') { const pq = `Message rejected due to: SPF fail - not authorized. Please see http://www.open-spf.org/Why;id=${encodeURIComponent(tr.de || 'postmaster@' + ctx.helo)};ip=${ctx.ip};r=<UNKNOWN>`; J(h, srv, 'policyd-spf', I.spf, `550 5.7.23 ${pq}`); h.noter(7, 'app', `${h.nom} vérifie SPF : la liste publiée par ${envd} (« ${r.rec} ») n'autorise pas ${ctx.ip} à envoyer son courrier. Refusé.`, `SPF fail pour ${envd} depuis ${ctx.ip}`, { dir: 'up' }); tr.spf = null; ref(550, `5.7.23 <${a}>: Recipient address rejected: ${pq}`, `${h.nom} refuse : SPF a échoué.`); continue; }
          tr.spfEntete = `${S2} (mailfrom) identity=mailfrom; client-ip=${ctx.ip}; helo=${ctx.helo}; envelope-from=${tr.de}; receiver=<UNKNOWN> `; J(h, srv, 'policyd-spf', I.spf, `prepend Received-SPF: ${tr.spfEntete}`);
          h.noter(7, 'app', r.r === 'pass' ? `${h.nom} vérifie SPF : il lit l'enregistrement TXT de ${envd} (« ${r.rec} »). ${ctx.ip} y est autorisé (${r.mec}) : SPF pass.` : `${h.nom} vérifie SPF pour ${envd} : résultat « ${r.r} ». Pas de refus, mais il le note dans un en-tête.`, `SPF ${r.r} pour ${envd}`, { dir: 'up' }); }
        tr.a.push(a); if (!tr.id) { tr.id = qid(h); Jx(`${tr.id}: client=${ctx.nomClient}[${ctx.ip}]${ctx.auth ? `, sasl_method=PLAIN, sasl_username=${ctx.auth}` : ''}`); }
        reussi(k); env('250 2.1.5 Ok', `${h.nom} accepte le destinataire <${a}>.`); continue; }
      if (k === 'DATA') { if (!tr || !tr.a.length) { env(tr ? '554 5.5.1 Error: no valid recipients' : '503 5.5.1 Error: need RCPT command'); continue; }
        env('354 End data with <CR><LF>.<CR><LF>'); const corps = []; for (; ;) { const x = yield* L.ligne(); if (x === null) { Jx(`lost connection after DATA (${corps.length} bytes) from ${ctx.nomClient}[${ctx.ip}]`); return; } if (x === '.' && !L.nu) break; /* Postfix ≥ 3.9 (smtpd_forbid_bare_newline = normal) : seul <CR><LF>.<CR><LF> termine le message ; un « . » suivi d'un simple <LF> reste du texte (parade au « SMTP smuggling ») */ corps.push(x.startsWith('..') ? x.slice(1) : x); }
        const r = yield* traiter(h, srv, { qid: tr.id, de: tr.de, a: tr.a, texte: corps.join('\n') + '\n', spf: tr.spf || (ctx.auth || P.interne(ctx.ip) ? null : 'none'), spfEntete: tr.spfEntete, ctx: Object.assign({}, ctx) });
        if (!r.rejet) reussi(k); env(r.code, r.rejet ? `${h.nom} refuse le message, après l'avoir lu en entier : la politique DMARC du domaine affiché dans « From » le demande.` : `${h.nom} répond « 250 » : il prend le message en charge, sous le numéro ${r.id}. C'est maintenant SA responsabilité de le livrer.`); tr = null; continue; }
      if (k === 'BDAT') { env('502 5.5.1 Error: command not implemented'); continue; }
      env('502 5.5.2 Error: command not recognized');
    } } finally { Jx(`disconnect from ${ctx.nomClient}[${ctx.ip}] ${bilan()}`); ch.fermer(); }
  }

  /* les fichiers de Postfix et de ses voisins (Debian 13) */
  const MAIN_CF = (k = {}) => `# Réglages de Postfix. Voir : man 5 postconf
# Une ligne « nom = valeur » par réglage. Pour en changer un : postconf -e 'nom = valeur'
# puis : systemctl reload postfix

smtpd_banner = $myhostname ESMTP $mail_name (Debian/GNU)
biff = no
append_dot_mydomain = no
readme_directory = no
compatibility_level = 3.6

# TLS quand on nous appelle (serveur)
smtpd_tls_cert_file = ${k.cert || '/etc/ssl/certs/ssl-cert-snakeoil.pem'}
smtpd_tls_key_file = ${k.cle || '/etc/ssl/private/ssl-cert-snakeoil.key'}
smtpd_tls_security_level = may

# TLS quand on appelle les autres (client)
smtp_tls_CApath = /etc/ssl/certs
smtp_tls_security_level = may
smtp_tls_session_cache_database = btree:\${data_directory}/smtp_scache

smtpd_relay_restrictions = permit_mynetworks permit_sasl_authenticated defer_unauth_destination
myhostname = ${k.nom}
alias_maps = hash:/etc/aliases
alias_database = hash:/etc/aliases
myorigin = /etc/mailname
mydestination = ${k.dest || '$myhostname, localhost.localdomain, localhost'}
relayhost =
mynetworks = 127.0.0.0/8 [::ffff:127.0.0.0]/104 [::1]/128
mailbox_size_limit = 0
recipient_delimiter = +
inet_interfaces = ${k.interfaces || 'all'}
inet_protocols = all
${k.sasl ? `
# Les mots de passe (port 587 et 465) : c'est Dovecot qui les vérifie
smtpd_sasl_type = dovecot
smtpd_sasl_path = private/auth
` : ''}${k.spf ? `
# SPF : chaque message qui arrive d'ailleurs passe par policyd-spf
policyd-spf_time_limit = 3600
smtpd_recipient_restrictions = permit_mynetworks, permit_sasl_authenticated, reject_unauth_destination, check_policy_service unix:private/policyd-spf
` : ''}${k.milters ? `
# Les « milters » : des programmes à qui Postfix montre chaque message
# 8891 : OpenDKIM (signer ce qui part, vérifier ce qui arrive)${k.milters.includes(8893) ? '\n# 8893 : OpenDMARC (appliquer la politique du domaine expéditeur)' : ''}
milter_default_action = accept
smtpd_milters = ${k.milters.map(p => 'inet:localhost:' + p).join(', ')}
non_smtpd_milters = $smtpd_milters
` : ''}`;
  const MASTER_CF = sub => `# Les services de Postfix : un par ligne. Voir : man 5 master
# service  type  private unpriv  chroot  wakeup  maxproc command + args
smtp      inet  n       -       y       -       -       smtpd
${sub ? '' : '#'}submission inet n       -       y       -       -       smtpd
${sub ? '' : '#'}  -o syslog_name=postfix/submission
${sub ? '' : '#'}  -o smtpd_tls_security_level=encrypt
${sub ? '' : '#'}  -o smtpd_sasl_auth_enable=yes
${sub ? '' : '#'}  -o smtpd_tls_auth_only=yes
${sub ? '' : '#'}  -o smtpd_client_restrictions=permit_sasl_authenticated,reject
${sub ? '' : '#'}submissions inet n      -       y       -       -       smtpd
${sub ? '' : '#'}  -o syslog_name=postfix/submissions
${sub ? '' : '#'}  -o smtpd_tls_wrappermode=yes
${sub ? '' : '#'}  -o smtpd_sasl_auth_enable=yes
${sub ? '' : '#'}  -o smtpd_client_restrictions=permit_sasl_authenticated,reject
pickup    unix  n       -       y       60      1       pickup
cleanup   unix  n       -       y       -       0       cleanup
qmgr      unix  n       -       n       300     1       qmgr
smtp      unix  -       -       y       -       -       smtp
local     unix  -       n       n       -       -       local
bounce    unix  -       -       y       -       0       bounce
policyd-spf  unix  -    n       n       -       0       spawn
  user=policyd-spf argv=/usr/bin/policyd-spf
`;
  const OPENDKIM_CONF = (d, s) => `# Réglages d'OpenDKIM. Voir : man opendkim.conf
Syslog			yes
SyslogSuccess		yes

# s = signer ce qui part, v = vérifier ce qui arrive
Mode			sv
Canonicalization	relaxed/simple
OversignHeaders		From

# Le domaine, le sélecteur et la clé privée. La clé publique est dans le DNS :
#   ${s}._domainkey.${d}  TXT  "v=DKIM1; k=ed25519; p=…"
Domain			${d}
Selector		${s}
KeyFile			/etc/dkimkeys/${s}.private

# On ne signe que le courrier venu de ces machines (ou d'un utilisateur identifié)
InternalHosts		127.0.0.1, ::1

UserID			opendkim
UMask			007
Socket			inet:8891@localhost
PidFile			/run/opendkim/opendkim.pid
TrustAnchorFile		/usr/share/dns/root.key
`;
  const OPENDMARC_CONF = n => `# Réglages d'OpenDMARC. Voir : man opendmarc.conf
AuthservID		${n}
TrustedAuthservIDs	${n}
PidFile			/run/opendmarc/opendmarc.pid
PublicSuffixList	/usr/share/publicsuffix/public_suffix_list.dat
Socket			inet:8893@localhost
Syslog			true
UMask			0002
UserID			opendmarc
IgnoreAuthenticatedClients	true

# Par défaut, OpenDMARC se contente de NOTER l'échec. Pour appliquer vraiment
# « p=reject », il faut le lui demander :
RejectFailures		true
`;
  const DOVECOT_CONF = n => `# Dovecot : le serveur IMAP. Les vrais réglages sont dans conf.d/ ; voici l'essentiel.
protocols = imap
listen = *, ::

# Les boîtes : /var/mail/utilisateur, au format mbox
mail_location = mbox:~/mail:INBOX=/var/mail/%u

# Pas de mot de passe en clair hors TLS (port 143 sans STARTTLS : refusé)
auth_mechanisms = plain login
disable_plaintext_auth = yes
ssl = required
ssl_cert = </etc/ssl/certs/${n}.pem
ssl_key = </etc/ssl/private/${n}.key

# Postfix demande à Dovecot de vérifier les mots de passe (port 587)
service auth {
  unix_listener /var/spool/postfix/private/auth {
    mode = 0660
    user = postfix
    group = postfix
  }
}
`;
  RX.PAQUETS.postfix = h => {
    const k = (h.def && h.def.courrier) || {}, n = k.nom || nomH(h), si = (p, t) => { if (!h.fs.existe(p)) h.fs.poser(p, t); };
    si('/etc/postfix/main.cf', MAIN_CF({ nom: n, dest: k.dest, interfaces: k.interfaces, sasl: k.sasl, spf: k.spf, milters: k.milters, cert: k.tls ? `/etc/ssl/certs/${n}.pem` : null, cle: k.tls ? `/etc/ssl/private/${n}.key` : null }));
    si('/etc/postfix/master.cf', MASTER_CF(k.sasl)); si('/etc/mailname', (k.origine || n) + '\n');
    si('/etc/aliases', '# Les alias : « nom: destinataire ». Après un changement : newaliases\npostmaster: root\n' + Object.entries(k.alias || {}).map(([a, b]) => `${a}: ${b}\n`).join('')); h.aliasesDb = h.fs.lire('/etc/aliases') || ''; /* comme si newaliases avait tourné à l'installation */
    h.fs.dossiers('/var/mail'); h.fs.dossiers('/var/spool/postfix/maildrop'); h.installes.add('bsd-mailx');
    if (k.tls) { const c = PK().pour(n); si(`/etc/ssl/certs/${n}.pem`, c.chaine.map(PK().pem).join('')); si(`/etc/ssl/private/${n}.key`, PK().cleTexte(c.cle)); }
    for (const [u, L] of Object.entries(k.boites || {})) if (!h.fs.existe('/var/mail/' + u)) { h.fs.poser('/var/mail/' + u, L.join('')); const nd = h.fs.noeud('/var/mail/' + u); if (nd) { nd.o = u; nd.m = '0600'; } }
  };
  RX.PAQUETS.opendkim = h => { const k = (h.def && h.def.courrier) || {}, d = k.domaine || nomH(h), s = k.selecteur || 'mail'; if (!h.fs.existe('/etc/opendkim.conf')) h.fs.poser('/etc/opendkim.conf', OPENDKIM_CONF(d, s)); const p = `/etc/dkimkeys/${s}.private`; if (!h.fs.existe(p)) { h.fs.poser(p, privDkim(d)); const nd = h.fs.noeud(p); if (nd) { nd.o = 'opendkim'; nd.m = '0600'; } } };
  RX.PAQUETS.opendmarc = h => { const k = (h.def && h.def.courrier) || {}; if (!h.fs.existe('/etc/opendmarc.conf')) h.fs.poser('/etc/opendmarc.conf', OPENDMARC_CONF(k.nom || nomH(h))); };
  RX.PAQUETS.dovecot = h => { const k = (h.def && h.def.courrier) || {}, n = k.nom || nomH(h); if (!h.fs.existe('/etc/dovecot/dovecot.conf')) h.fs.poser('/etc/dovecot/dovecot.conf', DOVECOT_CONF(n)); if (!h.fs.existe(`/etc/ssl/certs/${n}.pem`)) { const c = PK().pour(n); h.fs.poser(`/etc/ssl/certs/${n}.pem`, c.chaine.map(PK().pem).join('')); h.fs.poser(`/etc/ssl/private/${n}.key`, PK().cleTexte(c.cle)); } };
  RX.PAQUETS['bsd-mailx'] = () => { }; RX.PAQUETS.swaks = () => { };

  S.postfix = {
    desc: 'Postfix Mail Transport Agent (instance -)', exe: '/usr/lib/postfix/sbin/master -w', user: 'root',
    demarrer(h, srv) {
      const M = lireMain(h); if (M.absent) return 'fatal: open /etc/postfix/main.cf: No such file or directory';
      const P = conf(h), I = pids(h, srv); h.fileMail = h.fileMail || [];
      for (const x of M.inconnus) J(h, srv, 'postfix/postfix-script', I.master, `warning: /etc/postfix/main.cf: unused parameter: ${x}=${M.v[x]}`);
      const k = h.def && h.def.courrier; if (k && k.journal && !h.journalMailPose) { h.journalMailPose = true; for (const [t, prog, pid, msg] of k.journal) { const s = prog === 'opendmarc' || prog === 'opendkim' ? null : srv; (s ? s.log : (h.journalAttente = h.journalAttente || [])).push(Object.assign(new String(msg), { t: t * 1000, prog, pid })); } }
      const ip = P.val('inet_interfaces') === 'loopback-only' ? '127.0.0.1' : undefined, ecoute = (port, mode) => { const e = h.tcpEcouter(port, 'master', c => { const q = h.lancer('smtpd', p => smtpd(h, srv, c, mode, p.pid)); q.service = true; }, Object.assign({ pid: I.master }, ip ? { ip } : {})); if (!e) return `fatal: bind 0.0.0.0 port ${port}: Address already in use`; srv.aFermer.push(() => e.fermer()); return null; };
      const e = ecoute(25, 'smtp') || (P.sub && ecoute(587, 'submission')) || (P.subs && ecoute(465, 'submissions')); if (e) return e;
      if (!(k && k.journal) || h.postfixDejaLance) { J(h, srv, 'postfix/postfix-script', I.master - 1, 'starting the Postfix mail system'); J(h, srv, 'postfix/master', I.master, `daemon started -- version ${P.val('mail_version')}, configuration /etc/postfix`); } h.postfixDejaLance = true;
      /* ce qui attendait dans maildrop (déposé pendant que Postfix était arrêté) */
      for (const m of (h.maildrop || []).splice(0)) h.lancer('postfix/pickup', () => prendre(h, srv, m)).service = true;
      return null;
    },
    recharger(h, srv) { const M = lireMain(h); if (M.absent) return 'fatal: open /etc/postfix/main.cf: No such file or directory'; const I = pids(h, srv), P = conf(h), avant = srv.ports || ''; for (const x of M.inconnus) J(h, srv, 'postfix/postfix-script', I.master, `warning: /etc/postfix/main.cf: unused parameter: ${x}=${M.v[x]}`); J(h, srv, 'postfix/postfix-script', I.master - 1, 'refreshing the Postfix mail system'); J(h, srv, 'postfix/master', I.master, 'reload -- version ' + P.val('mail_version') + ', configuration /etc/postfix'); void avant; return null; },
  };
  const milterSrv = (port, nom, vers) => ({ desc: nom === 'opendkim' ? 'OpenDKIM Milter' : 'OpenDMARC Milter', exe: `/usr/sbin/${nom} -P /run/${nom}/${nom}.pid -p inet:${port}@localhost`, user: nom, demarrer(h, srv) { const e = h.tcpEcouter(port, nom, c => c.fermer(), { ip: '127.0.0.1' }); if (!e) return `${nom}: inet:${port}@localhost: bind(): Address already in use`; srv.aFermer.push(() => e.fermer()); srv.pid = 600 + port % 100; J(h, srv, nom, srv.pid, `${nom === 'opendkim' ? 'OpenDKIM Filter' : 'OpenDMARC Filter'} v${vers} starting (args: -P /run/${nom}/${nom}.pid -p inet:${port}@localhost)`); if (h.journalAttente) { for (const l of h.journalAttente.filter(l => l.prog === nom)) srv.log.push(l); } return null; } });
  S.opendkim = milterSrv(8891, 'opendkim', '2.11.0'); S.opendmarc = milterSrv(8893, 'opendmarc', '1.4.2');

  /* déposer un message depuis la machine elle-même (mail, sendmail) : maildrop, puis pickup */
  function* prendre(h, srv, m) { const P = conf(h), I = pids(h, srv), id = qid(h); yield att.dormir(h.sim, 20); J(h, srv, 'postfix/pickup', I.pickup, `${id}: uid=${m.uid} from=<${m.deCourt}>`); h.noter(7, 'app', `Postfix ramasse le message déposé par ${m.user} (le programme pickup) et lui donne un numéro : ${id}.`, `pickup ${id}`, { dir: 'down' }); yield* traiter(h, srv, { qid: id, de: m.de, a: m.a, texte: m.texte, ctx: { local: true, uid: m.uid, user: m.user } }); void P; }
  const deposer = (x, de, a, texte) => { const h = x.h, u = x.sh.user || 'root', c = compte(h, u) || { uid: 0 }, P = conf(h), dc = de || u, dl = dc.includes('@') ? dc : `${dc}@${P.origine()}`; const m = { uid: c.uid, user: u, deCourt: dc, de: dl, a: a.map(r => r.includes('@') ? r : `${r}@${P.origine()}`), texte };
    const s = h.services.get('postfix'); if (s && s.actif) h.lancer('postfix/pickup', () => prendre(h, s, m)).service = true; else (h.maildrop = h.maildrop || []).push(m); return 0; };

  /* =====================================================================================
     DOVECOT : IMAP (143 avec STARTTLS, 993 chiffré d'emblée)
     ===================================================================================== */
  const CAPA = (tls, connecte) => connecte ? 'IMAP4rev1 SASL-IR LOGIN-REFERRALS ID ENABLE IDLE SORT SORT=DISPLAY THREAD=REFERENCES THREAD=REFS THREAD=ORDEREDSUBJECT MULTIAPPEND URL-PARTIAL CATENATE UNSELECT CHILDREN NAMESPACE UIDPLUS LIST-EXTENDED I18NLEVEL=1 CONDSTORE QRESYNC ESEARCH ESORT SEARCHRES WITHIN CONTEXT=SEARCH LIST-STATUS BINARY MOVE SNIPPET=FUZZY PREVIEW=FUZZY PREVIEW STATUS=SIZE SAVEDATE LITERAL+ NOTIFY SPECIAL-USE' : `IMAP4rev1 SASL-IR LOGIN-REFERRALS ID ENABLE IDLE LITERAL+ ${tls ? 'AUTH=PLAIN AUTH=LOGIN' : 'STARTTLS LOGINDISABLED'}`;
  const motsImap = s => { const o = []; const re = /"((?:[^"\\]|\\.)*)"|(\((?:[^()]|\([^()]*\))*\))|(\S+)/g; let m; while ((m = re.exec(s))) o.push(m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : m[2] || m[3]); return o; };
  const ensemble = (s, n) => { const r = new Set(); for (const p of String(s).split(',')) { const [a, b] = p.split(':'), v = x => x === '*' ? n : +x; if (b === undefined) { if (v(a) >= 1 && v(a) <= n) r.add(v(a)); } else for (let i = Math.min(v(a), v(b)); i <= Math.max(v(a), v(b)); i++) if (i >= 1 && i <= n) r.add(i); } return [...r].sort((a, b) => a - b); };
  function* imapd(h, srv, c, tls0, pid) {
    let ch = c, L = lecteur(c), tls = false, user = null, boite = null; const ctx = { ip: c.rip, lip: c.lip || h.ipPrincipale() }, sess = b64(hache('s|' + h.sim.now + c.rport, 12));
    const D = m => J(h, srv, 'dovecot', srv.pid, m), env = (t, s) => ch.envoyer(t.replace(/\n/g, '\r\n') + '\r\n', s || `${h.nom} (Dovecot) répond${tls ? ', dans le tunnel chiffré' : ''}.`, `IMAP ${t.split('\n')[0].slice(0, 60)}`);
    if (tls0) { const t = yield* RX.tlsServeur(h, c, (h.def && h.def.courrier && h.def.courrier.nom) || nomH(h), []); if (!t) { D(`imap-login: Disconnected: Connection closed (no auth attempts in 0 secs): user=<>, rip=${ctx.ip}, lip=${ctx.lip}, TLS handshaking: Connection closed, session=<${sess}>`); return; } ch = t; L = lecteur(t); tls = true; }
    env(`* OK [CAPABILITY ${CAPA(tls)}] Dovecot (Debian) ready.`, `${h.nom} décroche : « Dovecot est prêt ».${tls ? '' : ' Sa liste de capacités dit LOGINDISABLED : pas de mot de passe tant que la connexion n\'est pas chiffrée.'}`);
    const charger = () => { boite = { M: lireBoite(h.fs.lire('/var/mail/' + user) || ''), vu: (srv.vus[user] = srv.vus[user] || new Set()), suppr: new Set() }; };
    const drapeaux = i => { const f = []; if (boite.vu.has(boite.M[i - 1].ligne)) f.push('\\Seen'); if (boite.suppr.has(i)) f.push('\\Deleted'); return `(${f.join(' ')})`; };
    try { for (; ;) {
      const l = yield* L.ligne(); if (l === null) break; if (!l.trim()) continue; const w = motsImap(l), tag = w[0], cmd = (w[1] || '').toUpperCase(); let a = w.slice(2);
      if (!cmd) { env(`${tag} BAD Error in IMAP command received by server.`); continue; }
      if (cmd === 'CAPABILITY') { env(`* CAPABILITY ${CAPA(tls, !!user)}\n${tag} OK Pre-login capabilities listed, post-login capabilities have more.`); continue; }
      if (cmd === 'NOOP') { env(`${tag} OK NOOP completed (0.001 + 0.000 secs).`); continue; }
      if (cmd === 'LOGOUT') { env(`* BYE Logging out\n${tag} OK Logout completed (0.001 + 0.000 + 0.001 secs).`); if (user) D(`imap(${user})<${srv.pid + 3}><${sess}>: Logged out in=${l.length} out=${512}`); break; }
      if (cmd === 'STARTTLS') { if (tls) { env(`${tag} BAD TLS is already active.`); continue; } env(`${tag} OK Begin TLS negotiation now.`); const t = yield* RX.tlsServeur(h, c, (h.def && h.def.courrier && h.def.courrier.nom) || nomH(h), []); if (!t) return; ch = t; L = lecteur(t); tls = true; continue; }
      if (cmd === 'ID') { env(`* ID ("name" "Dovecot")\n${tag} OK ID completed (0.001 + 0.000 secs).`); continue; }
      if (cmd === 'LOGIN' || cmd === 'AUTHENTICATE') { if (user) { env(`${tag} BAD Error in IMAP command ${cmd}: Already authenticated`); continue; } if (!tls) { env(`* BAD [ALERT] Plaintext authentication not allowed without SSL/TLS, but your client did it anyway. If anyone was listening, the password was exposed.\n${tag} NO [PRIVACYREQUIRED] Plaintext authentication disallowed on non-secure (SSL/TLS) connections.`, `${h.nom} refuse le mot de passe : il est arrivé en clair. Dovecot prévient même que, si quelqu'un écoutait, il l'a vu passer.`); D(`imap-login: Disconnected: Aborted login by logging out (tried to use disallowed plaintext auth): user=<>, rip=${ctx.ip}, lip=${ctx.lip}, session=<${sess}>`); continue; }
        let u = a[0], p = a[1]; if (cmd === 'AUTHENTICATE') { const d = deb64t(a[1] || '').split('\0'); u = d[1]; p = d[2]; }
        if (u && RX.verifMdp(h, u, p)) { user = u; charger(); env(`${tag} OK [CAPABILITY ${CAPA(true, true)}] Logged in`, `${h.nom} a vérifié le mot de passe de ${u} : la boîte aux lettres est ouverte.`); D(`imap-login: Login: user=<${u}>, method=PLAIN, rip=${ctx.ip}, lip=${ctx.lip}, mpid=${srv.pid + 3}, TLS, session=<${sess}>`); }
        else { yield att.dormir(h.sim, 2000); env(`${tag} NO [AUTHENTICATIONFAILED] Authentication failed.`); D(`auth: pam_unix(dovecot:auth): authentication failure; logname= uid=0 euid=0 tty=dovecot ruser=${u || ''} rhost=${ctx.ip}  user=${u || ''}`); }
        continue; }
      if (!user) { env(`${tag} BAD Error in IMAP command ${cmd}: Unknown command (Not logged in).`); continue; }
      if (cmd === 'LIST' || cmd === 'LSUB') { env(`* ${cmd} (\\HasNoChildren) "/" INBOX\n${tag} OK ${cmd === 'LIST' ? 'List' : 'Lsub'} completed (0.001 + 0.000 secs).`); continue; }
      if (cmd === 'SELECT' || cmd === 'EXAMINE' || cmd === 'STATUS') { if ((a[0] || '').toUpperCase() !== 'INBOX') { env(`${tag} NO Mailbox doesn't exist: ${a[0] || ''}`); continue; } charger(); const n = boite.M.length, nv = boite.M.filter(m => !boite.vu.has(m.ligne)).length, p1 = boite.M.findIndex(m => !boite.vu.has(m.ligne)) + 1;
        if (cmd === 'STATUS') { env(`* STATUS INBOX (MESSAGES ${n} UNSEEN ${nv})\n${tag} OK Status completed (0.001 + 0.000 secs).`); continue; }
        boite.lecture = cmd === 'EXAMINE'; env(`* FLAGS (\\Answered \\Flagged \\Deleted \\Seen \\Draft)\n* OK [PERMANENTFLAGS (\\Answered \\Flagged \\Deleted \\Seen \\Draft \\*)] Flags permitted.\n* ${n} EXISTS\n* 0 RECENT${p1 ? `\n* OK [UNSEEN ${p1}] First unseen.` : ''}\n* OK [UIDVALIDITY 1768208400] UIDs valid\n* OK [UIDNEXT ${n + 1}] Predicted next UID\n${tag} OK [${cmd === 'EXAMINE' ? 'READ-ONLY' : 'READ-WRITE'}] ${cmd === 'EXAMINE' ? 'Examine' : 'Select'} completed (0.002 + 0.000 + 0.001 secs).`, `${h.nom} ouvre la boîte : ${n} message${n > 1 ? 's' : ''}, dont ${nv} pas encore lu${nv > 1 ? 's' : ''}.`); continue; }
      if (!boite) { env(`${tag} BAD Error in IMAP command ${cmd}: No mailbox selected.`); continue; }
      let uid = false; if (cmd === 'UID') { uid = true; a = w.slice(3); }
      const C2 = uid ? (w[2] || '').toUpperCase() : cmd;
      if (C2 === 'SEARCH') { const crit = a.join(' ').toUpperCase(), r = boite.M.map((m, i) => i + 1).filter(i => { const m = lireMsg(boite.M[i - 1].texte); if (/UNSEEN/.test(crit)) return !boite.vu.has(boite.M[i - 1].ligne); if (/^SEEN/.test(crit)) return boite.vu.has(boite.M[i - 1].ligne); const f = crit.match(/^(FROM|SUBJECT|TO)\s+(.+)/); if (f) return (entete(m, f[1]) || '').toUpperCase().includes(f[2]); return true; }); env(`* SEARCH${r.length ? ' ' + r.join(' ') : ''}\n${tag} OK Search completed (0.001 + 0.000 secs).`); continue; }
      if (C2 === 'FETCH') { const brut = l.replace(/^\s*\S+\s+(?:UID\s+)?FETCH\s+/i, ''), jeu = brut.split(/\s+/)[0], S2 = ensemble(jeu, boite.M.length), it = brut.slice(jeu.length).trim().replace(/^\(|\)$/g, '').toUpperCase(), out = [];
        if (!S2.length) { env(`${tag} BAD Error in IMAP command ${cmd}: Invalid messageset`); continue; }
        for (const i of S2) { const msg = boite.M[i - 1], m = lireMsg(msg.texte), tete = m.E.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\n', P2 = [];
          if (uid) P2.push(`UID ${i}`);
          const parts = it.match(/BODY(?:\.PEEK)?\[[^\]]*\](?:<[^>]*>)?|RFC822\.SIZE|RFC822\.HEADER|RFC822\.TEXT|RFC822|FLAGS|UID|INTERNALDATE|ENVELOPE|ALL|FAST|FULL/g) || [];
          let lu = false;
          for (const p of parts) {
            if (p === 'UID') { if (!uid) P2.push(`UID ${i}`); }
            else if (p === 'FLAGS' || p === 'FAST' || p === 'ALL') P2.push(`FLAGS ${drapeaux(i)}`);
            else if (p === 'RFC822.SIZE') P2.push(`RFC822.SIZE ${U.utf8(msg.texte).length}`);
            else if (p === 'INTERNALDATE') P2.push(`INTERNALDATE "12-Jan-2026 09:00:00 +0000"`);
            else if (p === 'ENVELOPE') P2.push(`ENVELOPE ("${unifier(entete(m, 'Date') || '')}" "${unifier(entete(m, 'Subject') || '')}" ((NIL NIL "${adresse(entete(m, 'From')).split('@')[0]}" "${domaineDe(adresse(entete(m, 'From')))}")) NIL NIL NIL NIL NIL NIL "${entete(m, 'Message-Id') || entete(m, 'Message-ID') || ''}")`);
            else { const b = p.match(/\[([^\]]*)\]/), sect = b ? b[1].toUpperCase() : p === 'RFC822.HEADER' ? 'HEADER' : p === 'RFC822.TEXT' ? 'TEXT' : '', nomP = p.startsWith('BODY.PEEK') ? p.replace('.PEEK', '') : p; let t;
              if (sect === 'HEADER') t = tete; else if (sect === 'TEXT') t = m.corps; else if (sect.startsWith('HEADER.FIELDS')) { const ch2 = (sect.match(/\(([^)]*)\)/) || [, ''])[1].split(/\s+/).filter(Boolean); t = m.E.filter(([k]) => ch2.includes(k.toUpperCase())).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\n'; } else t = msg.texte;
              t = t.replace(/\r?\n/g, '\r\n'); P2.push(`${nomP.replace(/\.PEEK/, '')} {${U.utf8(t).length}}\n${t.replace(/\r\n$/, '').replace(/\r\n/g, '\n')}\n`); if (!p.includes('PEEK') && !p.startsWith('RFC822.HEADER') && !boite.lecture) lu = true; } }
          if (lu && !boite.vu.has(msg.ligne)) { boite.vu.add(msg.ligne); if (!parts.includes('FLAGS')) P2.splice(uid ? 1 : 0, 0, 'FLAGS (\\Seen)'); }
          out.push(`* ${i} FETCH (${P2.join(' ').replace(/\n /g, '\n')})`); }
        env(out.join('\n') + `\n${tag} OK Fetch completed (0.002 + 0.000 + 0.001 secs).`, `${h.nom} envoie ce qu'on lui a demandé, message par message. Les nombres entre accolades { } annoncent la taille, en octets, du texte qui suit.`); continue; }
      if (C2 === 'STORE') { const S2 = ensemble(a[0], boite.M.length), op = (a[1] || '').toUpperCase(), f = (a[2] || '').toUpperCase(), out = []; for (const i of S2) { const ln = boite.M[i - 1].ligne; if (/SEEN/.test(f)) { if (op.startsWith('-')) boite.vu.delete(ln); else boite.vu.add(ln); } if (/DELETED/.test(f)) { if (op.startsWith('-')) boite.suppr.delete(i); else boite.suppr.add(i); } if (!op.includes('SILENT')) out.push(`* ${i} FETCH (FLAGS ${drapeaux(i)})`); } env(out.concat(`${tag} OK Store completed (0.001 + 0.000 secs).`).join('\n')); continue; }
      if (C2 === 'EXPUNGE' || C2 === 'CLOSE') { const S2 = [...boite.suppr].sort((a, b) => b - a), out = []; for (const i of S2) { boite.M.splice(i - 1, 1); if (C2 === 'EXPUNGE') out.push(`* ${i} EXPUNGE`); } if (S2.length) ecrireBoite(h, user, boite.M); boite.suppr.clear(); if (C2 === 'CLOSE') boite = null; env(out.concat(`${tag} OK ${C2 === 'CLOSE' ? 'Close' : 'Expunge'} completed (0.001 + 0.000 secs).`).join('\n')); continue; }
      env(`${tag} BAD Error in IMAP command ${cmd}: Unknown command.`);
    } } finally { ch.fermer(); }
  }
  S.dovecot = { desc: 'Dovecot IMAP/POP3 email server', exe: '/usr/sbin/dovecot -F', user: 'root', demarrer(h, srv) { if (!h.fs.existe('/etc/dovecot/dovecot.conf')) return 'Fatal: Error reading configuration: stat(/etc/dovecot/dovecot.conf) failed: No such file or directory'; srv.pid = 700 + Math.floor(h.sim.hasard() * 80); srv.vus = h.vusImap = h.vusImap || {};
    for (const [p, t] of [[143, false], [993, true]]) { const e = h.tcpEcouter(p, 'dovecot', c => { h.lancer('imap-login', () => imapd(h, srv, c, t)).service = true; }); if (!e) return `Fatal: service(imap-login): listen(*, ${p}) failed: Address already in use`; srv.aFermer.push(() => e.fermer()); }
    J(h, srv, 'dovecot', srv.pid, 'master: Dovecot v2.4.1-4 (7d8c0e5759) starting up for imap'); return null; } };

  /* =====================================================================================
     LES COMMANDES
     ===================================================================================== */
  /* swaks : le couteau suisse du test SMTP. Il montre chaque ligne du dialogue. */
  C.swaks = function* (x) {
    const a = x.a.slice(1), o = { h: [] }; const val = (i) => a[i + 1];
    for (let i = 0; i < a.length; i++) { const w = a[i], k = w.replace(/^--?/, ''), v = () => a[++i];
      if (k === 'to' || k === 't') o.to = v(); else if (k === 'from' || k === 'f') o.from = v(); else if (k === 'server' || k === 's') o.server = v(); else if (k === 'port' || k === 'p') o.port = +v(); else if (k === 'helo' || k === 'ehlo') o.helo = v();
      else if (k === 'tls') o.tls = 'encrypt'; else if (k === 'tls-optional' || k === 'tlso') o.tls = 'may'; else if (k === 'tls-on-connect' || k === 'tlsc') o.tls = 'connect';
      else if (k === 'auth' || k === 'a') { o.auth = /^[A-Za-z-]+$/.test(val(i) || '') && !/^-/.test(val(i)) ? v() : 'ANY'; } else if (k === 'auth-user' || k === 'au') o.au = v(); else if (k === 'auth-password' || k === 'ap') o.ap = v();
      else if (k === 'header' || k === 'add-header' || k === 'ah') o.h.push(v()); else if (/^h-/.test(k)) o.h.push(k.slice(2) + ': ' + v()); else if (k === 'body') o.body = v(); else if (k === 'data' || k === 'd') o.data = v(); else if (k === 'quit-after' || k === 'q') o.quitter = v().toUpperCase(); else if (k === 'silent' || k === 'S') o.silencieux = true;
      else if (k === 'version') { x.ln('swaks version 20240103.0'); return 0; } else if (k === 'help') { x.ln('swaks --to adresse [--from adresse] [--server hôte] [--port n] [--tls] [--auth] [--auth-user u] [--header "Nom: valeur"] [--body texte]'); return 0; }
      else { x.err(`*** unknown option: ${w}\n`); return 1; } }
    if (!o.to) { x.err('To: '); const l = yield* x.ent.ligne(); if (!l) return 1; o.to = l.trim(); }
    const h = x.h, moi = nomH(h), user = x.sh.user || 'root', de = o.from || `${user}@${moi}`, port = o.port || (o.tls === 'connect' ? 465 : o.auth ? 587 : 25);
    let serveur = o.server; if (serveur && serveur.includes(':')) { const [s, p] = serveur.split(':'); serveur = s; o.port = +p; }
    if (!serveur) { const d = domaineDe(o.to), mx = yield* mxDe(h, d); serveur = mx.l && mx.l.length ? mx.l[0].nom : d; }
    let au = o.au, ap = o.ap; if (o.auth && !au) { x.err('Username: '); au = ((yield* x.ent.ligne()) || '').trim(); } if (o.auth && ap === undefined) { x.err('Password: '); x.sh.muet = true; try { ap = ((yield* x.ent.ligne()) || ''); } finally { x.sh.muet = false; x.err('\n'); } }
    const pt = o.port || port, S3 = s => { if (!o.silencieux) x.ln(s); };
    S3(`=== Trying ${serveur}:${pt}...`);
    const ad = yield* RX.nomVersIP(h, serveur, 4, 'swaks'); if (ad.err) { x.ln(`*** Error connecting to ${serveur}:${pt}:\n***\tIO::Socket::INET6: getaddrinfo: Name or service not known`); return 2; }
    const c = h.tcpConnecter(ad.ip, pt, 'swaks'), ok = yield att.max(x.sim, 30000, c.etablie()); if (!ok) { if (!c.err) c.couper(); x.ln(`*** Error connecting to ${serveur}:${pt}:\n***\tIO::Socket::INET6: connect: ${c.err === 'ECONNREFUSED' ? 'Connection refused' : 'Connection timed out'}`); return 2; }
    S3(`=== Connected to ${serveur}.`);
    const dt = dateMail(x.sim), en = [['Date', dt], ['To', o.to], ['From', de], ['Subject', `test ${dt}`], ['Message-Id', `<${pile(x.sim)}.${process_id(x)}@${moi}>`], ['X-Mailer', 'swaks v20240103.0 jetmore.org/john/code/swaks/']];
    for (const l of o.h) { const i = l.indexOf(':'), k = l.slice(0, i).trim(), v = l.slice(i + 1).trim(), j = en.findIndex(([n]) => n.toLowerCase() === k.toLowerCase()); if (j >= 0) en[j][1] = v; else en.push([k, v]); }
    let data; if (o.data) { data = o.data.startsWith('@') || x.fs.existe(x.fichier(o.data)) ? (x.fs.lire(x.fichier(o.data.replace(/^@/, ''))) || '') : o.data.replace(/\\n/g, '\n'); } else data = en.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\n' + (o.body === undefined ? 'This is a test mailing' : o.body.replace(/\\n/g, '\n')) + '\n\n';
    let vu = null;
    const r = yield* clientSmtp(h, c, { helo: o.helo || moi, de, a: [o.to], data, tls: o.tls || 'non', nom: serveur, auth: o.auth ? { u: au, p: ap, meth: o.auth === 'ANY' ? null : o.auth } : null, quitter: o.quitter, quoi: 'le message de test',
      surTls: t => { vu = t; S3(`=== TLS started with cipher TLSv1.3:TLS_AES_256_GCM_SHA384:256\n=== TLS no local certificate set\n=== TLS peer DN="/CN=${t.cert || serveur}"`); },
      trace: (s, l, chiffre) => { if (s === '>') S3(` ${chiffre ? '~' : '-'}> ${l}`); else S3(/^[45]\d\d/.test(l) ? `<${chiffre ? '~' : '*'}* ${l}` : `<${chiffre ? '~' : '-'}  ${l}`); } });
    void vu; S3('=== Connection closed with remote host.');
    if (r.err === 'coupe') { x.ln('*** Remote host closed connection unexpectedly.'); return 21; }
    if (r.err === 'notls') { x.ln('*** STARTTLS not supported by server'); return 29; } if (r.err === 'noauth') { x.ln('*** Host did not advertise authentication'); return 28; } if (r.err === 'tls') { x.ln('*** TLS startup failed'); return 29; }
    return r.ok ? 0 : ({ banner: 21, EHLO: 22, STARTTLS: 29, AUTH: 28, MAIL: 23, RCPT: 24, DATA: 25 }[r.etape] || 26);
  };
  C.swaks.paquet = 'swaks';
  const process_id = x => 1000 + Math.floor(x.sim.hasard() * 8000);

  /* mail (bsd-mailx) : envoyer en une ligne, ou lire sa boîte */
  C.mail = C.mailx = function* (x) {
    const a = x.a.slice(1), o = { h: [] }, dest = []; for (let i = 0; i < a.length; i++) { const w = a[i]; if (w === '-s') o.s = a[++i]; else if (w === '-r') o.r = a[++i]; else if (w === '-a') o.h.push(a[++i]); else if (w === '-f') o.f = a[i + 1] && !a[i + 1].startsWith('-') ? a[++i] : '~/mbox'; else if (w === '-c') o.c = a[++i]; else if (w === '-u') o.u = a[++i]; else if (w === '-H') o.H = true; else dest.push(w); }
    const h = x.h, user = o.u || x.sh.user || 'root';
    if (dest.length) { /* envoyer */ let corps; if (x.tty && x.ent === x.sh.clavier) { if (!o.s) { x.err('Subject: '); o.s = ((yield* x.ent.ligne()) || '').trim(); } const L = []; for (; ;) { const l = yield* x.ent.ligne(); if (l === null || l === '.') break; L.push(l); } corps = L.join('\n') + '\n'; x.ln('EOT'); } else corps = yield* x.ent.tout();
      const P = conf(h), deV = o.r || null, E = [`To: ${dest.join(', ')}`, ...(o.c ? [`Cc: ${o.c}`] : []), ...(o.s !== undefined ? [`Subject: ${o.s}`] : []), ...o.h, ...(deV ? [`From: ${deV}`] : []), 'MIME-Version: 1.0', 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: 8bit'];
      void P; return deposer(x, deV ? adresse(deV) : null, dest.concat(o.c ? [o.c] : []), E.join('\n') + '\n\n' + corps); }
    /* lire */ const p = o.f ? x.fichier(o.f.replace(/^~/, '/home/' + user)) : '/var/mail/' + user, t = h.fs.lire(p);
    if (t === null || !t.trim()) { x.err(`No mail for ${user}\n`); return 1; }
    const M = lireBoite(t), vus = (h.mailVus = h.mailVus || new Set()), ligne = (m, i) => { const e = lireMsg(m.texte), d = new Date(Date.parse(unifier(entete(e, 'Date') || '')) || x.sim.date0), n = m.texte.split('\n').length; return `${i === cur ? '>' : ' '}${vus.has(m.ligne) ? ' ' : 'N'} ${String(i + 1).padStart(2)} ${adresse(entete(e, 'From') || m.de).slice(0, 18).padEnd(18)}  ${JOURS[d.getUTCDay()]} ${MOIS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${d2(d.getUTCHours())}:${d2(d.getUTCMinutes())}  ${String(n).padStart(2)}/${U.utf8(m.texte).length}   ${unifier(entete(e, 'Subject') || '').slice(0, 30)}`; };
    let cur = M.findIndex(m => !vus.has(m.ligne)); if (cur < 0) cur = 0;
    const tete = () => { x.ln(`Mail version 8.1.2 01/15/2001.  Type ? for help.\n"${p}": ${M.length} message${M.length > 1 ? 's' : ''} ${M.filter(m => !vus.has(m.ligne)).length} new`); M.forEach((m, i) => x.ln(ligne(m, i))); };
    if (o.H) { M.forEach((m, i) => x.ln(ligne(m, i))); return 0; }
    tete(); const montrer = i => { const m = M[i]; if (!m) { x.ln(`${i + 1}: Invalid message number`); return; } cur = i; vus.add(m.ligne); x.ln(`Message ${i + 1}:\nFrom ${m.de}  ${m.ligne.split(/\s+/).slice(2).join(' ')}`); x.out(m.texte); };
    for (; ;) { x.out('& '); const l = yield* x.ent.ligne(); if (l === null) { x.ln(''); break; } const c2 = l.trim(); if (!c2) { montrer(cur < M.length - 1 && vus.has(M[cur].ligne) ? cur + 1 : cur); continue; }
      if (/^\d+$/.test(c2)) { montrer(+c2 - 1); continue; } const m2 = c2.match(/^(p|t|print|type)\s*(\d+)?$/); if (m2) { montrer(m2[2] ? +m2[2] - 1 : cur); continue; }
      if (c2 === 'h' || c2 === 'headers') { M.forEach((m, i) => x.ln(ligne(m, i))); continue; } if (c2 === 'q' || c2 === 'quit' || c2 === 'x' || c2 === 'exit') { if (c2[0] === 'q') x.ln(`Held ${M.length} message${M.length > 1 ? 's' : ''} in ${p}`); break; }
      const m3 = c2.match(/^d\s*(\d+)?$/); if (m3) { const i = m3[1] ? +m3[1] - 1 : cur; if (M[i]) { M.splice(i, 1); ecrireBoite(h, user, M); } continue; }
      if (c2 === '?' || c2 === 'help') { x.ln('    Mail   Commands\nt <message list>\t\ttype messages\nn\t\t\t\tgoto and type next message\nd <message list>\t\tdelete messages\nh\t\t\t\tprint out active message headers\nq\t\t\t\tquit\nx\t\t\t\tquit, do not remove system mailbox'); continue; }
      x.ln(`Unknown command: "${c2}"`); }
    return 0;
  };
  C.mail.paquet = 'bsd-mailx';

  /* sendmail : le message complet (en-têtes compris) arrive sur l'entrée standard */
  C.sendmail = function* (x) { const { o, r } = opts(x.a, 'fFrBNoO'), t = yield* x.ent.tout(); let texte = t.replace(/\r\n/g, '\n'); if (!o.i && !o.oi) { const k = texte.split('\n').indexOf('.'); if (k >= 0) texte = texte.split('\n').slice(0, k).join('\n') + '\n'; } const m = lireMsg(texte), dest = r.slice(); if (o.t) for (const k of ['To', 'Cc', 'Bcc']) { const v = entete(m, k); if (v) dest.push(...v.split(',').map(adresse).filter(Boolean)); } if (!dest.length) { x.err('sendmail: fatal: no recipient addresses found in message header\n'); return 75; } m.E = m.E.filter(([k]) => k.toLowerCase() !== 'bcc'); return deposer(x, o.f || o.r || null, dest, ecrireMsg(m)); };
  C.sendmail.paquet = 'postfix';

  /* la file d'attente */
  const fileTexte = (x) => { const F = x.h.fileMail || []; if (!F.length) return 'Mail queue is empty'; const o = ['-Queue ID-  --Size-- ----Arrival Time---- -Sender/Recipient-------']; for (const q of F) { const d = new Date(x.sim.date0 + q.t0); o.push(`${q.id}${q.differe ? ' ' : '*'}   ${String(q.taille).padStart(6)} ${JOURS[d.getUTCDay()]} ${MOIS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${d2(d.getUTCHours())}:${d2(d.getUTCMinutes())}:${d2(d.getUTCSeconds())}  ${q.de || 'MAILER-DAEMON'}`); if (q.raison) o.push(`(${q.raison})`); for (const a of q.a) o.push(' '.repeat(41) + a); o.push(''); } o.push(`-- ${Math.ceil(F.reduce((n, q) => n + q.taille, 0) / 1024)} Kbytes in ${F.length} Request${F.length > 1 ? 's' : ''}.`); return o.join('\n'); };
  C.mailq = x => { const s = x.h.services.get('postfix'); x.ln(fileTexte(x, s)); return 0; }; C.mailq.paquet = 'postfix';
  C.postqueue = x => { const { o } = opts(x.a, 'cis'), s = x.h.services.get('postfix'); if (o.p) { x.ln(fileTexte(x, s)); return 0; } if (o.f) { if (!s || !s.actif) { x.err('postqueue: fatal: Cannot flush mail queue - mail system is down\n'); return 69; } for (const q of (x.h.fileMail || []).splice(0)) { q.differe = false; x.h.lancer('postfix/qmgr', () => livrer(x.h, s, q)).service = true; } return 0; } x.err('usage: postqueue -f | postqueue -p\n'); return 64; }; C.postqueue.paquet = 'postfix';
  C.postsuper = x => { const { o } = opts(x.a, 'd'), s = x.h.services.get('postfix'); if (o.d) { const F = x.h.fileMail || [], n = o.d === 'ALL' ? F.length : F.filter(q => q.id === o.d).length; x.h.fileMail = o.d === 'ALL' ? [] : F.filter(q => q.id !== o.d); if (o.d !== 'ALL' && n) x.err(`postsuper: ${o.d}: removed\n`); x.err(`postsuper: Deleted: ${n} message${n > 1 ? 's' : ''}\n`); return 0; } x.err('usage: postsuper -d queue_id|ALL\n'); return 64; }; C.postsuper.paquet = 'postfix';

  /* postconf : lire et changer main.cf */
  C.postconf = x => { const a = x.a.slice(1), h = x.h; if (!h.installes.has('postfix')) { x.err('bash: postconf: command not found\n'); return 127; } const M = lireMain(h), P = conf(h), dflt = a.includes('-d'), noms = a.filter(w => !w.startsWith('-'));
    if (a.includes('-e')) { let t = h.fs.lire('/etc/postfix/main.cf') || ''; for (const w of noms) { const m = w.match(/^\s*([\w-]+)\s*=\s*(.*)$/); if (!m) { x.err(`postconf: fatal: invalid parameter assignment: ${w}\n`); return 1; } const re = new RegExp(`^${m[1]}\\s*=.*(?:\\n[ \\t].*)*$`, 'm'); t = re.test(t) ? t.replace(re, `${m[1]} = ${m[2]}`) : t + (t.endsWith('\n') ? '' : '\n') + `${m[1]} = ${m[2]}\n`; } h.fs.ecrire('/etc/postfix/main.cf', t); return 0; }
    if (a.includes('-n')) { for (const k of [...M.ordre].sort()) x.ln(`${k} =${M.v[k] ? " " + M.v[k] : ""}`); for (const k of M.inconnus) x.err(`postconf: warning: /etc/postfix/main.cf: unused parameter: ${k}=${M.v[k]}\n`); return 0; }
    if (a.includes('-m')) { x.ln('btree\ncidr\nenviron\nfail\nhash\ninline\ninternal\nlmdb\nmemcache\nnis\npipemap\nproxy\nrandmap\nregexp\nsocketmap\nstatic\ntcp\ntexthash\nunionmap\nunix'); return 0; }
    const L = noms.length ? noms : Object.keys(DEF).concat(M.ordre.filter(k => !(k in DEF))).sort(); let ret = 0;
    for (const k of L) { if (!(k in DEF) && !(k in M.v)) { x.err(`postconf: warning: ${k}: unknown parameter\n`); ret = 0; continue; } const v = dflt ? (k === 'myhostname' ? nomH(h) : DEF[k]) : (k in M.v ? M.v[k] : k === 'myhostname' ? P.val('myhostname') : k === 'mydomain' ? P.val('mydomain') : DEF[k]); x.ln(`${k} = ${a.includes('-h') ? '' : ''}${v}`.replace(/ = $/, ' =')); }
    return ret; };
  C.postfix = x => { const s = x.a[1], h = x.h; if (!h.installes.has('postfix')) { x.err('bash: postfix: command not found\n'); return 127; } const sv = h.services.get('postfix'), on = sv && sv.actif;
    if (s === 'check') { const M = lireMain(h); for (const k of M.inconnus) x.err(`postfix/postfix-script: warning: /etc/postfix/main.cf: unused parameter: ${k}=${M.v[k]}\n`); return 0; }
    if (s === 'status') { if (on) { x.err(`postfix/postfix-script: the Postfix mail system is running: PID: ${pids(h, sv).master}\n`); return 0; } x.err('postfix/postfix-script: the Postfix mail system is not running\n'); return 1; }
    if (s === 'reload') { if (!on) { x.err('postfix/postfix-script: fatal: the Postfix mail system is not running\n'); return 1; } x.err('postfix/postfix-script: refreshing the Postfix mail system\n'); S.postfix.recharger(h, sv); return 0; }
    if (s === 'start') { if (on) { x.err('postfix/postfix-script: fatal: the Postfix mail system is already running\n'); return 1; } x.err('postfix/postfix-script: starting the Postfix mail system\n'); const e = RX.demarrerService(h, 'postfix'); if (e) { x.err(e + '\n'); return 1; } return 0; }
    if (s === 'stop') { if (!on) { x.err('postfix/postfix-script: fatal: the Postfix mail system is not running\n'); return 1; } x.err('postfix/postfix-script: stopping the Postfix mail system\n'); RX.arreterService(h, 'postfix'); return 0; }
    if (s === 'flush') return C.postqueue(Object.assign({}, x, { a: ['postqueue', '-f'] }));
    x.err('postfix: fatal: usage: postfix [-c config_dir] [-Dv] command\n'); return 1; };
  C.newaliases = x => { if (!x.h.installes.has('postfix')) { x.err('bash: newaliases: command not found\n'); return 127; } x.h.aliasesDb = x.fs.lire('/etc/aliases') || ''; return 0; };

  /* openssl s_client -starttls smtp|imap : le dialogue en clair d'abord, puis TLS */
  C.base64 = function* (x) { const d = x.a.slice(1).some(w => /^(-d|--decode)$/.test(w)), f = x.a.slice(1).filter(w => !w.startsWith('-'))[0]; let t; if (f) { t = x.fs.lire(x.fichier(f)); if (t == null) { x.err(`base64: ${f}: No such file or directory\n`); return 1; } } else t = yield* x.ent.tout(); if (d) { const v = t.replace(/\s+/g, ''); if (!/^[A-Za-z0-9+/]*={0,2}$/.test(v) || v.length % 4 === 1) { x.err('base64: invalid input\n'); return 1; } x.out(deb64t(v).replace(/\0/g, '')); /* les octets nuls ne s'affichent pas dans un terminal */ return 0; } const e = b64t(t); x.ln(e.replace(/(.{76})/g, '$1\n').replace(/\n$/, '')); return 0; };
  RX.preTls = function* (x, c, proto, hote) { const L = lecteur(c), dit = (t, s) => c.envoyer(t + '\r\n', s, t);
    if (proto === 'smtp') { let l; do { l = yield* L.ligne(); if (l === null) return false; } while (/^\d{3}-/.test(l)); dit(`EHLO ${nomH(x.h)}`, `openssl se présente au serveur (EHLO), en clair.`); do { l = yield* L.ligne(); if (l === null) return false; } while (/^\d{3}-/.test(l)); dit('STARTTLS', 'openssl demande à passer en chiffré (STARTTLS).'); l = yield* L.ligne(); return !!l && l.startsWith('220'); }
    if (proto === 'imap') { let l = yield* L.ligne(); if (l === null) return false; dit('. STARTTLS', 'openssl demande à passer en chiffré (STARTTLS).'); l = yield* L.ligne(); return !!l && /^\. OK/.test(l); }
    void hote; return true; };

  /* curl : imap://, imaps://, smtp://, smtps:// ; le reste (http, https) va à la version d'avant */
  const curl0 = C.curl;
  C.curl = function* (x) {
    const url = x.a.slice(1).find(w => /^(imaps?|smtps?):\/\//i.test(w)); if (!url) return yield* curl0(x);
    const a = x.a.slice(1), o = { rcpt: [] }; for (let i = 0; i < a.length; i++) { const w = a[i]; if (w === '-u' || w === '--user') o.u = a[++i]; else if (w === '--mail-from') o.from = a[++i]; else if (w === '--mail-rcpt') o.rcpt.push(a[++i]); else if (w === '-T' || w === '--upload-file') o.T = a[++i]; else if (w === '-v' || w === '--verbose') o.v = true; else if (w === '-s' || w === '--silent') o.s = true; else if (w === '--ssl-reqd') o.ssl = true; else if (w === '-X' || w === '--request') o.X = a[++i]; else if (w === '-k' || w === '--insecure') o.k = true; }
    const m = url.match(/^(imaps?|smtps?):\/\/([^/:]+)(?::(\d+))?(\/[^\s]*)?/i), proto = m[1].toLowerCase(), hote = m[2], tlsDirect = proto.endsWith('s'), port = +(m[3] || { imap: 143, imaps: 993, smtp: 25, smtps: 465 }[proto]), chemin = decodeURIComponent(m[4] || '/'), h = x.h;
    const V = (s, l) => { if (o.v) x.err(`${s} ${l}\n`); };
    const ad = yield* RX.nomVersIP(h, hote, 4, 'curl'); if (ad.err) { x.err(`curl: (6) Could not resolve host: ${hote}\n`); return 6; }
    if (o.v) x.err(`*   Trying ${ad.ip}:${port}...\n`); const c = h.tcpConnecter(ad.ip, port, 'curl'), ok = yield att.max(x.sim, 30000, c.etablie()); if (!ok) { if (!c.err) c.couper(); x.err(`curl: (7) Failed to connect to ${hote} port ${port} after ${Math.round(x.sim.now % 3000)} ms: ${c.err === 'ECONNREFUSED' ? 'Could not connect to server' : 'Timeout was reached'}\n`); return 7; }
    if (o.v) x.err(`* Connected to ${hote} (${ad.ip}) port ${port}\n`);
    if (proto.startsWith('smtp')) { const [u, p] = (o.u || '').split(':'); const data = o.T ? (x.fs.lire(x.fichier(o.T)) || '') : yield* x.ent.tout();
      const r = yield* clientSmtp(h, c, { helo: nomH(h), de: o.from || '', a: o.rcpt, data, tls: tlsDirect ? 'connect' : o.ssl ? 'encrypt' : 'non', nom: hote, auth: o.u ? { u, p } : null, quoi: 'le message', trace: (s, l) => V(s === '>' ? '>' : '<', l) });
      if (r.ok) return 0; if (r.err === 'coupe') { x.err('curl: (56) Failure when receiving data from the peer\n'); return 56; } if (r.etape === 'AUTH') { x.err('curl: (67) Login denied\n'); return 67; } if (r.etape === 'RCPT') { x.err(`curl: (55) RCPT failed: ${r.r.code}\n`); return 55; } if (r.etape === 'MAIL') { x.err(`curl: (55) MAIL failed: ${r.r.code}\n`); return 55; } x.err(`curl: (56) Failure when receiving data from the peer\n`); return 56; }
    /* IMAP */
    let ch = c; if (tlsDirect) { const t = yield* RX.tlsClient(h, c, hote, []); if (!t) { x.err('curl: (35) TLS connect error\n'); return 35; } ch = t; }
    let L = lecteur(ch), n = 0; const lire = function* (tag) { const L2 = []; for (; ;) { const l = yield* L.ligne(); if (l === null) return null; L2.push(l); V('<', l); if (!tag || l.startsWith(tag + ' ')) return L2; } };
    const dit = t => { const tag = 'A' + String(++n).padStart(3, '0'); V('>', `${tag} ${t.startsWith('LOGIN') ? t.replace(/ \S+$/, ' *****') : t}`); ch.envoyer(`${tag} ${t}\r\n`, `curl envoie la commande IMAP ${t.split(' ')[0]}${t.startsWith('LOGIN') ? ' (identifiant et mot de passe)' : ''}.`, `IMAP ${tag} ${t.startsWith('LOGIN') ? 'LOGIN …' : t.slice(0, 40)}`); return tag; };
    let g = yield* lire(null); if (!g) { x.err('curl: (56) Failure when receiving data from the peer\n'); return 56; }
    if (!tlsDirect && o.ssl) { const tg = dit('STARTTLS'); yield* lire(tg); const t = yield* RX.tlsClient(h, c, hote, []); if (!t) return 35; ch = t; L = lecteur(t); }
    const [u, p] = (o.u || '').split(':'); if (o.u) { const tg = dit(`LOGIN ${u} ${p}`), r = yield* lire(tg); if (!r || !/ OK /.test(r[r.length - 1])) { ch.fermer(); x.err('curl: (67) Login denied\n'); return 67; } }
    const mm = chemin.match(/^\/([^;/]+)?(?:\/?;UID=(\d+))?(?:\/?;SECTION=(.+))?/i) || [], box = mm[1], uid = mm[2], sect = mm[3];
    if (o.X) { if (box) { const tg = dit(`SELECT ${box}`); yield* lire(tg); } const tg = dit(o.X), r = yield* lire(tg); for (const l of r.slice(0, -1)) x.ln(l); }
    else if (!box) { const tg = dit('LIST "" *'), r = yield* lire(tg); for (const l of r.slice(0, -1)) x.ln(l); }
    else if (!uid) { const tg0 = dit(`SELECT ${box}`); yield* lire(tg0); const tg = dit('FETCH 1:* FLAGS'), r = yield* lire(tg); for (const l of r.slice(0, -1)) x.ln(l); }
    else { const tg0 = dit(`SELECT ${box}`); yield* lire(tg0); const tg = dit(`UID FETCH ${uid} BODY[${sect || ''}]`), r = yield* lire(tg); if (!r || r.length < 2 || !/ OK /.test(r[r.length - 1])) { x.err('curl: (78) No such message\n'); return 78; } const corps = r.slice(1, -1).join('\n').replace(/\)\s*$/, ''); x.out(corps.replace(/\n?$/, '\n')); }
    dit('LOGOUT'); yield* lire(null); ch.fermer(); return 0;
  };
  RX.cmdWin && (RX.cmdWin.curl = C.curl);

  /* ---------- exports ---------- */
  RX.mail = { pubDkim, privDkim, lireMsg, ecrireMsg, entete, lireBoite, dateMail, signer, cleDkim: g => ({ priv: privDkim(g), p: pubDkim(g) }), b64t, deb64t };
})();

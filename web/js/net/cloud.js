/* Le cloud, tel qu'un projet le voit.
   - Les groupes de sécurité : un pare-feu à états posé sur la prise virtuelle de chaque instance, donc HORS de la machine.
     Un paquet refusé n'arrive jamais jusqu'à elle : ni tcpdump ni nft ne le voient à l'intérieur.
   - HAProxy : le répartiteur de charge, avec ses contrôles de santé, sa configuration et ses journaux.
   - Le service de métadonnées (169.254.169.254) : ce que l'instance peut apprendre sur elle-même.
   Le client openstack, qui pilote tout cela, est dans shell/cmd-cloud.js ; le réseau d'exemple dans labo/topos.js (T.cloud). */
(() => {
  const RX = globalThis.RX, U = RX.util, IP = RX.ip, K = RX.codec, S = RX.SERVICES, att = RX.att, W = RX.web;
  const CL = RX.cloud = {};

  /* ================= groupes de sécurité ================= */
  CL.uuid = sim => { const h = n => Array.from({ length: n }, () => Math.floor(sim.hasard() * 16).toString(16)).join(''); return `${h(8)}-${h(4)}-4${h(3)}-${'89ab'[Math.floor(sim.hasard() * 4)]}${h(3)}-${h(12)}`; };
  CL.serveurs = sim => sim.cloud ? [...sim.cloud.serveurs.values()] : [];
  /* les adresses des instances qui portent ce groupe : c'est ce que veut dire « --remote-group » */
  CL.membres = (sim, g) => CL.serveurs(sim).filter(s => s.sg.includes(g)).flatMap(s => Object.values(s.ips));
  const tuple = p => { const i = p.ip; if (p.tcp) return { pr: 'tcp', s: i.src, sp: p.tcp.sport, d: i.dst, dp: p.tcp.dport }; if (p.udp) return { pr: 'udp', s: i.src, sp: p.udp.sport, d: i.dst, dp: p.udp.dport }; if (p.icmp) { const c = p.icmp; if (c.inner && c.inner.ip) { const t = tuple(c.inner); return t && { pr: t.pr, s: t.d, sp: t.dp, d: t.s, dp: t.sp, erreur: true }; } return { pr: 'icmp', s: i.src, sp: c.id || 0, d: i.dst, dp: c.id || 0, type: c.type }; } return null; };
  const cle = t => `${t.pr}|${t.s}|${t.sp}|${t.d}|${t.dp}`, inverse = t => `${t.pr}|${t.d}|${t.dp}|${t.s}|${t.sp}`;
  CL.regles = (sim, srv) => srv.sg.flatMap(n => (sim.cloud.sg.get(n) || { regles: [] }).regles);
  CL.colle = (sim, r, t, sens, v) => {
    if (r.dir !== sens || r.ether !== (v === 6 ? 'IPv6' : 'IPv4')) return false; if (r.proto && r.proto !== t.pr) return false;
    if (r.ports && t.pr !== 'icmp' && (t.dp < r.ports[0] || t.dp > r.ports[1])) return false;
    const loin = sens === 'ingress' ? t.s : t.d; if (r.groupe) return CL.membres(sim, r.groupe).includes(loin);
    if (r.ip) { const [n, p] = r.ip.split('/'); return IP.v(n) === IP.v(loin) && (+p === 0 || IP.inNet(loin, n, +p)); } return true;
  };
  /* Vrai si le paquet passe. Le suivi des connexions est celui de la prise : une réponse à ce que la machine a envoyé rentre toujours. */
  CL.filtrer = (h, p, sens, jid) => {
    const sim = h.sim, srv = h.cloudSrv, t = tuple(p); if (!t || !sim.cloud) return true; const E = h.sgEtat || (h.sgEtat = new Map()), now = sim.now;
    const k = sens === 'ingress' ? inverse(t) : cle(t); /* un flux connu, dans un sens ou dans l'autre */
    if ((E.get(cle(t)) || 0) > now || (E.get(inverse(t)) || 0) > now) { E.set(cle(t), now + 300000); return true; }
    if (t.erreur) return false;
    if (CL.regles(sim, srv).some(r => CL.colle(sim, r, t, sens, p.ip.v))) { E.set(cle(t), now + 300000); E.set(k, now + 300000); return true; }
    const quoi = t.pr === 'icmp' ? 'ICMP' : `${t.pr.toUpperCase()} ${t.dp}`;
    h.noter(3, 'jete', sens === 'ingress' ? `Le groupe de sécurité de ${h.nom} jette ce paquet sur la prise virtuelle, avant la machine : aucune règle d'entrée n'autorise ${quoi} depuis ${t.s}. ${h.nom} ne saura jamais qu'il est venu.` : `Le groupe de sécurité de ${h.nom} retient ce paquet à la sortie : aucune règle de sortie n'autorise ${quoi} vers ${t.d}.`, `groupe de sécurité (${srv.sg.join(', ')}) : ${sens} ${t.pr} ${t.s} → ${t.d}${t.pr !== 'icmp' ? ':' + t.dp : ''} refusé`, { jid, dir: sens === 'ingress' ? 'up' : 'down' });
    return false;
  };
  const recevoir0 = RX.Hote.prototype.recevoir;
  RX.Hote.prototype.recevoir = function (dev, b, jid) { if (this.cloudSrv && this.allume && dev === 'eth0') { const p = K.lire(b); if (p.ip && !CL.filtrer(this, p, 'ingress', jid)) return; } return recevoir0.call(this, dev, b, jid); };
  const emettre0 = RX.Sim.prototype.emettre;
  RX.Sim.prototype.emettre = function (h, dev, b, jid) { if (h.cloudSrv && dev === 'eth0') { const p = K.lire(b); if (p.ip && !CL.filtrer(h, p, 'egress', jid)) return; } return emettre0.call(this, h, dev, b, jid); };

  /* ================= HAProxy ================= */
  const duree = v => { const m = String(v || '').match(/^(\d+)(ms|s|m|h)?$/); return m ? +m[1] * ({ ms: 1, s: 1000, m: 60000, h: 3600000 }[m[2] || 'ms']) : NaN; };
  const IGNORES = new Set(['log', 'chroot', 'stats', 'user', 'group', 'daemon', 'ca-base', 'crt-base', 'ssl-default-bind-ciphers', 'ssl-default-bind-ciphersuites', 'ssl-default-bind-options', 'errorfile', 'maxconn', 'http-request', 'http-response', 'nbthread', 'pidfile', 'description', 'hash-type', 'http-reuse', 'compression']);
  /* Lit la configuration. Rend { fronts, backs, erreurs, avis } avec les messages exacts de haproxy -c. */
  CL.lireHaproxy = (t, f = '/etc/haproxy/haproxy.cfg') => {
    const C = { fronts: [], backs: new Map(), def: { opts: new Set(), to: {}, retries: 3 }, erreurs: [], avis: [] }; let cur = null;
    const err = (n, m) => C.erreurs.push(`config : parsing [${f}:${n}] : ${m}`);
    (t || '').split('\n').forEach((l, i) => {
      const w = l.replace(/(^|\s)#.*/, '').trim().split(/\s+/).filter(Boolean), n = i + 1; if (!w.length) return; const k = w[0];
      if (/^(global|defaults|frontend|backend|listen)$/.test(k)) {
        if (k !== 'global' && k !== 'defaults' && !w[1]) { err(n, `'${k}' cannot handle unexpected argument ''.`); return; }
        cur = k === 'global' ? { type: k } : k === 'defaults' ? Object.assign(C.def, { type: k }) : { type: k, nom: w[1], ligne: n, binds: [], servers: [], opts: new Set(C.def.opts), to: Object.assign({}, C.def.to), retries: C.def.retries, mode: C.def.mode, balance: C.def.balance, httpchk: C.def.httpchk };
        if (k === 'frontend' || k === 'listen') C.fronts.push(cur); if (k === 'backend' || k === 'listen') { if (C.backs.has(w[1])) C.erreurs.push(`config : Parsing [${f}:${n}]: backend '${w[1]}' has the same name as backend '${w[1]}' declared at ${f}:${C.backs.get(w[1]).ligne}.`); C.backs.set(w[1], cur); if (k === 'listen') cur.defaut = w[1]; } return;
      }
      if (!cur) { err(n, `unknown keyword '${k}' out of section.`); return; }
      if (cur.type === 'global' || IGNORES.has(k)) return;
      const ici = `in '${cur.type}' section`;
      if (k === 'bind') { if (cur.type === 'backend' || cur.type === 'defaults') { err(n, `unknown keyword 'bind' ${ici}`); return; } const m = (w[1] || '').match(/^(?:(\*|[\d.]+|::|\[[^\]]*\]))?:(\d+)$/); if (!m) { err(n, `'bind' : missing port number: '${w[1] || ''}'`); return; } cur.binds.push({ ip: m[1] && m[1] !== '*' && m[1] !== '0.0.0.0' && m[1] !== '::' ? m[1] : null, port: +m[2] }); return; }
      if (k === 'mode') { if (!/^(http|tcp)$/.test(w[1] || '')) { err(n, `unknown proxy mode '${w[1] || ''}'.`); return; } cur.mode = w[1]; return; }
      if (k === 'default_backend') { if (cur.type === 'backend') { err(n, `unknown keyword 'default_backend' ${ici}`); return; } cur.defaut = w[1]; return; }
      if (k === 'balance') { if (!/^(roundrobin|leastconn|source|first|static-rr)$/.test(w[1] || '')) { err(n, `'balance' only supports 'roundrobin', 'static-rr', 'leastconn', 'source', 'uri', 'url_param', 'hdr(name)' and 'rdp-cookie(name)' options.`); return; } cur.balance = w[1]; return; }
      if (k === 'option') { const o = w[1] || ''; if (!/^(httplog|tcplog|dontlognull|forwardfor|redispatch|httpchk|http-server-close|http-keep-alive|log-health-checks|tcp-check)$/.test(o)) { err(n, `unknown option '${o}'.`); return; } cur.opts.add(o); if (o === 'httpchk') cur.httpchk = w.length > 3 ? { m: w[2], uri: w[3] } : { m: w.length > 2 && !w[2].startsWith('/') ? w[2] : 'OPTIONS', uri: w.length > 2 && w[2].startsWith('/') ? w[2] : '/' }; return; }
      if (k === 'retries') { cur.retries = +w[1]; return; }
      if (k === 'timeout') { const v = duree(w[2]); if (!/^(connect|client|server|check|queue|http-request|http-keep-alive|tunnel)$/.test(w[1] || '') || isNaN(v)) { err(n, `'timeout' supports 'client', 'server', 'connect', 'check', 'queue', 'handshake', 'http-keep-alive', 'http-request', 'tarpit', 'tunnel' and 'client-fin' (got '${w[1] || ''}')`); return; } cur.to[w[1]] = v; return; }
      if (k === 'server') {
        if (cur.type === 'frontend' || cur.type === 'defaults') { err(n, `unknown keyword 'server' ${ici}`); return; }
        const m = (w[2] || '').match(/^([\d.]+)(?::(\d+))?$/); if (!w[1] || !m) { err(n, `'server ${w[1] || ''}' : invalid address: '${w[2] || ''}'`); return; }
        const s = { nom: w[1], ip: m[1], port: m[2] ? +m[2] : null, check: false, inter: 2000, fall: 3, rise: 2, backup: false, poids: 1, etat: 'UP', ok: 0, ko: 0, sessions: 0 };
        for (let j = 3; j < w.length; j++) { const o = w[j]; if (o === 'check') s.check = true; else if (o === 'backup') s.backup = true; else if (o === 'inter') s.inter = duree(w[++j]); else if (o === 'fall') s.fall = +w[++j]; else if (o === 'rise') s.rise = +w[++j]; else if (o === 'weight') s.poids = +w[++j]; else { err(n, `'server ${w[1]}' unknown keyword '${o}'. Registered keywords :\n    [ ALL] agent-check backup check cookie disabled enabled fall inter maxconn rise ssl weight [...]`); return; } }
        cur.servers.push(s); return;
      }
      const prox = ['default_backend', 'server', 'balance', 'bind', 'option', 'mode', 'timeout', 'retries'], proche = prox.find(x => x[0] === k[0] && Math.abs(x.length - k.length) <= 2);
      err(n, `unknown keyword '${k}' ${ici}${proche ? `; did you mean '${proche}' maybe ?` : ''}`);
    });
    for (const fe of C.fronts) { if (!fe.binds.length && fe.type === 'frontend') C.avis.push(`config : Proxy '${fe.nom}' has no 'bind' directive. Please declare it as a backend if this was intended.`); if (fe.defaut && !C.backs.has(fe.defaut)) C.erreurs.push(`config : Proxy '${fe.nom}': unable to find required default_backend: '${fe.defaut}'.`); }
    for (const b of C.backs.values()) if (b.httpchk && b.mode !== 'http') C.avis.push(`config : 'option httpchk' ignored for proxy '${b.nom}' as it requires HTTP mode.`);
    if (!C.erreurs.length && !C.fronts.some(fe => fe.binds.length)) C.vide = true;
    return C;
  };
  const PID_HA = 812;
  const noteHA = (h, srv, m) => srv.log.push(Object.assign(new String(m), { t: h.sim.now, prog: 'haproxy', pid: PID_HA }));
  const dateHA = h => { const d = h.sim.date(), M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], z = (n, k = 2) => String(n).padStart(k, '0'); return `${z(d.getUTCDate())}/${M[d.getUTCMonth()]}/${d.getUTCFullYear()}:${z(d.getUTCHours())}:${z(d.getUTCMinutes())}:${z(d.getUTCSeconds())}.${z(d.getUTCMilliseconds(), 3)}`; };
  const actifs = b => b.servers.filter(s => s.etat === 'UP' && !s.backup).length, secours = b => b.servers.filter(s => s.etat === 'UP' && s.backup).length;
  /* un contrôle de santé : TCP seulement, ou une vraie requête HTTP si « option httpchk » */
  function* controle(h, b, s) {
    const sim = h.sim, port = s.port || 80, lim = b.to.check || s.inter, t0 = sim.now, c = h.tcpConnecter(s.ip, port, 'haproxy');
    const ok = yield att.max(sim, lim, c.etablie()); if (!ok) { if (!c.err) c.couper(); return c.err === 'ECONNREFUSED' ? { ok: false, raison: 'Layer4 connection problem, info: "Connection refused"', d: sim.now - t0 } : { ok: false, raison: 'Layer4 timeout', d: sim.now - t0 }; }
    if (!b.httpchk) { c.fermer(); return { ok: true, raison: 'Layer4 check passed', d: sim.now - t0 }; }
    c.envoyer(`${b.httpchk.m} ${b.httpchk.uri} HTTP/1.0\r\n\r\n`, `HAProxy vérifie que ${s.nom} va bien : il demande ${b.httpchk.uri}.`, `contrôle de santé ${b.httpchk.m} ${b.httpchk.uri}`);
    let d = ''; for (; ;) { const r = yield att.max(sim, Math.max(1, lim - (sim.now - t0)), c.lire()); if (!r) { c.couper(); return { ok: false, raison: 'Layer7 timeout', d: sim.now - t0 }; } if (!r.data) break; d += U.text(r.data); if (/^HTTP\/\d\.\d \d{3}/.test(d)) break; } c.fermer();
    const code = +((d.match(/^HTTP\/\d\.\d (\d{3})/) || [])[1] || 0);
    return code >= 200 && code < 400 ? { ok: true, raison: `Layer7 check passed, code: ${code}`, d: sim.now - t0, code } : { ok: false, raison: code ? `Layer7 wrong status, code: ${code}, info: "${W.RAISON[code] || ''}"` : 'Layer7 invalid response', d: sim.now - t0, code };
  }
  const majEtat = (h, srv, b, s, r) => {
    s.dernier = r; if (r.ok) { s.ok++; s.ko = 0; } else { s.ko++; s.ok = 0; }
    if (s.etat === 'DOWN' && r.ok && s.ok >= s.rise) { s.etat = 'UP'; noteHA(h, srv, `[WARNING]  (${PID_HA}) : Server ${b.nom}/${s.nom} is UP, reason: ${r.raison}, check duration: ${Math.round(r.d)}ms. ${actifs(b)} active and ${secours(b)} backup servers online. 0 sessions requeued, 0 total in queue.`); h.noter(7, 'appli', `HAProxy remet ${s.nom} dans la rotation : ${s.rise} contrôles réussis d'affilée.`, `${b.nom}/${s.nom} UP`); }
    else if (s.etat === 'UP' && !r.ok && s.ko >= s.fall) { s.etat = 'DOWN'; noteHA(h, srv, `[WARNING]  (${PID_HA}) : Server ${b.nom}/${s.nom} is DOWN, reason: ${r.raison}, check duration: ${Math.round(r.d)}ms. ${actifs(b)} active and ${secours(b)} backup servers left. ${s.sessions} sessions active, 0 requeued, 0 remaining in queue.`); h.noter(7, 'appli', `HAProxy retire ${s.nom} de la rotation : ${s.fall} contrôles ratés d'affilée.`, `${b.nom}/${s.nom} DOWN`); if (!actifs(b) && !secours(b)) noteHA(h, srv, `[ALERT]    (${PID_HA}) : backend '${b.nom}' has no server available!`); }
  };
  const PAGE = { 503: '<html><body><h1>503 Service Unavailable</h1>\nNo server is available to handle this request.\n</body></html>\n', 504: '<html><body><h1>504 Gateway Time-out</h1>\nThe server didn\'t respond in time.\n</body></html>\n', 502: '<html><body><h1>502 Bad Gateway</h1>\nThe server returned an invalid or incomplete response.\n</body></html>\n' };
  const erreurHA = code => `HTTP/1.1 ${code} ${W.RAISON[code]}\r\ncontent-length: ${PAGE[code].length}\r\ncache-control: no-cache\r\ncontent-type: text/html\r\nconnection: close\r\n\r\n${PAGE[code]}`;
  /* le choix du serveur : chacun son tour (roundrobin), ou toujours le même pour une même adresse (source) */
  const choisir = (b, rip, sauf) => {
    let L = b.servers.filter(s => s.etat === 'UP' && !s.backup && s !== sauf); if (!L.length) L = b.servers.filter(s => s.etat === 'UP' && s.backup && s !== sauf); if (!L.length) return null;
    if (b.balance === 'source') { let x = 0; for (const ch of rip) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return L[x % L.length]; }
    if (b.balance === 'first') return L[0]; if (b.balance === 'leastconn') return L.reduce((a, s) => s.sessions < a.sessions ? s : a);
    b.rr = ((b.rr === undefined ? -1 : b.rr) + 1) % L.length; return L[b.rr];
  };
  function* servir(h, srv, fe, k) {
    const sim = h.sim, st = { b: '' }, q = yield* W.lireRequete(k, st); if (!q) { k.fermer(); return; }
    const t0 = sim.now, b = srv.conf.backs.get(fe.defaut), ligne = (s, code, n, tc, tr, etat, ret) => { if (fe.opts.has('httplog')) noteHA(h, srv, `${k.rip}:${k.rport || 0} [${dateHA(h)}] ${fe.nom} ${b ? b.nom : fe.nom}/${s ? s.nom : '<NOSRV>'} 0/0/${tc}/${tr}/${Math.round(sim.now - t0)} ${code} ${n} - - ${etat} 1/1/0/${s ? 1 : 0}/${ret} 0/0 "${q.ligne}"`); };
    const fin = (brut, code, s, tc, tr, etat, ret, dit) => { k.envoyer(brut, dit, `HTTP ${code} ${W.RAISON[code] || ''}`); ligne(s, code, U.utf8(brut).length, tc, tr, etat, ret); k.fermer(); };
    if (!b) { fin(erreurHA(503), 503, null, -1, -1, 'SC--', 0, 'HAProxy n\'a aucun groupe de serveurs pour ce site : 503.'); return; }
    let s = choisir(b, k.rip); if (!s) { h.noter(7, 'appli', `HAProxy ne trouve aucun serveur en bonne santé dans « ${b.nom} » : il répond lui-même 503.`, `${b.nom} : aucun serveur UP`); fin(erreurHA(503), 503, null, -1, -1, 'SC--', 0, 'HAProxy répond 503 : aucun serveur disponible.'); return; }
    h.noter(7, 'appli', `HAProxy choisit ${s.nom} (${s.ip}) dans le groupe « ${b.nom} »${b.balance === 'source' ? ', toujours le même pour cette adresse' : ', chacun son tour'}.`, `${fe.nom} → ${b.nom}/${s.nom}`, { dir: 'down' });
    let c = null, essais = 0; const limC = b.to.connect || 5000;
    for (; ;) {
      c = h.tcpConnecter(s.ip, s.port || k.lport || 80, 'haproxy'); const ok = yield att.max(sim, limC, c.etablie()); if (ok) break; if (!c.err) c.couper();
      if (essais >= b.retries) { h.noter(7, 'appli', `HAProxy n'arrive pas à joindre ${s.nom} après ${essais + 1} tentatives : 503.`, `${s.nom} injoignable`); fin(erreurHA(503), 503, s, -1, -1, 'SC--', essais, 'HAProxy répond 503 : le serveur choisi ne répond pas.'); return; }
      essais++; if (essais === b.retries && b.opts.has('redispatch')) { const autre = choisir(b, k.rip, s); if (autre) { h.noter(7, 'appli', `${s.nom} ne répond pas : comme « option redispatch » le permet, HAProxy tente sa dernière chance sur ${autre.nom}.`, `redispatch ${s.nom} → ${autre.nom}`); s = autre; } }
    }
    const tc = Math.round(sim.now - t0); s.sessions++;
    const E = Object.entries(q.E).filter(([n]) => !['connection', 'keep-alive', 'proxy-connection'].includes(n) && !(n === 'x-forwarded-for' && b.opts.has('forwardfor'))).map(([n, v]) => `${n}: ${v}\r\n`).join('');
    const xff = b.opts.has('forwardfor') ? `x-forwarded-for: ${q.E['x-forwarded-for'] ? q.E['x-forwarded-for'] + ', ' : ''}${k.rip}\r\n` : '';
    c.envoyer(`${q.m} ${q.url} HTTP/1.1\r\n${E}${xff}connection: close\r\n\r\n${q.corps || ''}`, `HAProxy refait la demande auprès de ${s.nom}${xff ? `, en ajoutant X-Forwarded-For : ${k.rip}` : ' (sans dire qui la posait : ajoutez « option forwardfor » pour transmettre l\'adresse du visiteur)'}.`, `HTTP ${q.m} ${q.url} → ${s.nom}`);
    let d = '', t1 = null; for (; ;) { const r = yield att.max(sim, b.to.server || 50000, c.lire()); if (!r) { c.couper(); s.sessions--; fin(erreurHA(504), 504, s, tc, -1, 'sH--', essais, 'Le serveur n\'a pas répondu à temps : HAProxy renvoie 504.'); return; } if (t1 === null) t1 = sim.now; if (!r.data) break; d += U.text(r.data); }
    c.fermer(); s.sessions--; const code = +((d.match(/^HTTP\/\d\.\d (\d{3})/) || [])[1] || 0);
    if (!code) { fin(erreurHA(502), 502, s, tc, -1, 'SH--', essais, 'Réponse illisible du serveur : 502.'); return; }
    fin(d, code, s, tc, Math.round(t1 - t0 - tc), '----', essais, `HAProxy transmet au visiteur la réponse de ${s.nom} : ${code} ${W.RAISON[code] || ''}.`);
  }
  S.haproxy = { desc: 'HAProxy Load Balancer', exe: '/usr/sbin/haproxy -Ws -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -S /run/haproxy-master.sock', user: 'root', demarrer(h, srv) {
    const C = CL.lireHaproxy(h.fs.lire('/etc/haproxy/haproxy.cfg'));
    if (C.erreurs.length) return C.erreurs.map(e => `[ALERT]    (${PID_HA}) : ${e}`).concat(`[ALERT]    (${PID_HA}) : config : Fatal errors found in configuration.`).join('\n');
    if (C.vide) return `[ALERT]    (${PID_HA}) : [haproxy.main()] No enabled listener found (check for 'bind' directives) ! Exiting.`;
    srv.conf = C; noteHA(h, srv, `[NOTICE]   (${PID_HA}) : haproxy version is 3.0.11-1`); for (const a of C.avis) noteHA(h, srv, `[WARNING]  (${PID_HA}) : ${a}`);
    for (const fe of C.fronts) for (const bd of fe.binds) { const e = h.tcpEcouter(bd.port, 'haproxy', k => { k.lport = bd.port; h.lancer('haproxy', () => servir(h, srv, fe, k)).service = true; }, { ip: bd.ip }); if (!e) return `[ALERT]    (${PID_HA}) : Binding [/etc/haproxy/haproxy.cfg:${fe.ligne}] for frontend ${fe.nom}: cannot bind socket (Address already in use) [${bd.ip || '0.0.0.0'}:${bd.port}]`; srv.aFermer.push(() => e.fermer()); }
    noteHA(h, srv, `[NOTICE]   (${PID_HA}) : New worker (${PID_HA + 2}) forked`); noteHA(h, srv, `[NOTICE]   (${PID_HA}) : Loading success.`);
    const gen = srv.gen = (srv.gen || 0) + 1;
    for (const b of C.backs.values()) for (const s of b.servers) if (s.check) { const tour = () => { if (!srv.actif || srv.gen !== gen || !h.allume) return; h.lancer('haproxy', function* () { const r = yield* controle(h, b, s); if (srv.gen !== gen) return; majEtat(h, srv, b, s, r); h.sim.fond(Math.max(1, s.inter - r.d), tour); }).service = true; }; h.sim.fond(5 + Math.floor(h.sim.hasard() * 200), tour); }
    srv.aFermer.push(() => { srv.gen = -1; }); return null; } };
  RX.PAQUETS = RX.PAQUETS || {}; RX.PAQUETS.haproxy = h => { if (!h.fs.lire('/etc/haproxy/haproxy.cfg')) h.fs.poser('/etc/haproxy/haproxy.cfg', CL.HAPROXY_DEFAUT); };
  CL.HAPROXY_DEFAUT = 'global\n\tlog /dev/log\tlocal0\n\tlog /dev/log\tlocal1 notice\n\tchroot /var/lib/haproxy\n\tstats socket /run/haproxy/admin.sock mode 660 level admin\n\tstats timeout 30s\n\tuser haproxy\n\tgroup haproxy\n\tdaemon\n\n\t# Default SSL material locations\n\tca-base /etc/ssl/certs\n\tcrt-base /etc/ssl/private\n\n\tssl-default-bind-options ssl-min-ver TLSv1.2 no-tls-tickets\n\ndefaults\n\tlog\tglobal\n\tmode\thttp\n\toption\thttplog\n\toption\tdontlognull\n\ttimeout connect 5000\n\ttimeout client  50000\n\ttimeout server  50000\n\terrorfile 400 /etc/haproxy/errors/400.http\n\terrorfile 403 /etc/haproxy/errors/403.http\n\terrorfile 408 /etc/haproxy/errors/408.http\n\terrorfile 500 /etc/haproxy/errors/500.http\n\terrorfile 502 /etc/haproxy/errors/502.http\n\terrorfile 503 /etc/haproxy/errors/503.http\n\terrorfile 504 /etc/haproxy/errors/504.http\n';
  /* haproxy -c -f fichier : vérifier sans lancer */
  CL.verifier = (h, f) => { const t = h.fs.lire(f); if (t === null) return { code: 1, txt: `[ALERT]    (${PID_HA + 600}) : config : Cannot open configuration file/directory ${f} : No such file or directory` }; const C = CL.lireHaproxy(t, f), pid = PID_HA + 600; const L = C.avis.map(a => `[WARNING]  (${pid}) : ${a}`); if (C.erreurs.length) return { code: 1, txt: L.concat(C.erreurs.map(e => `[ALERT]    (${pid}) : ${e}`), `[ALERT]    (${pid}) : config : Fatal errors found in configuration.`).join('\n') }; return { code: 0, txt: L.concat('Configuration file is valid').join('\n') }; };

  /* ================= métadonnées ================= */
  const META = ['ami-id', 'ami-launch-index', 'ami-manifest-path', 'block-device-mapping/', 'hostname', 'instance-action', 'instance-id', 'instance-type', 'local-hostname', 'local-ipv4', 'placement/', 'public-hostname', 'public-ipv4', 'public-keys/', 'reservation-id', 'security-groups'];
  const meta = (sim, s, ch) => {
    const C = sim.cloud, ip = Object.values(s.ips)[0], fip = s.flottante || '', V = { 'ami-id': 'ami-00000007', 'ami-launch-index': '0', 'ami-manifest-path': 'FIXME', hostname: s.nom + '.novalocal', 'instance-action': 'none', 'instance-id': s.ec2, 'instance-type': s.flavor, 'local-hostname': s.nom + '.novalocal', 'local-ipv4': ip, 'public-hostname': s.nom + '.novalocal', 'public-ipv4': fip, 'reservation-id': s.resa, 'security-groups': s.sg.join('\n'), 'placement/': 'availability-zone', 'placement/availability-zone': s.zone, 'public-keys/': '0=dossou', 'block-device-mapping/': 'ami\nroot' };
    if (/^\/latest\/meta-data\/?$/.test(ch)) return META.join('\n'); if (/^\/(latest\/?)?$/.test(ch)) return 'meta-data/\nuser-data'; if (ch === '/') return '1.0\n2007-01-19\n2009-04-04\nlatest';
    if (/^\/openstack\/?$/.test(ch)) return '2012-08-10\n2013-04-04\n2013-10-17\n2015-10-15\n2016-06-30\n2016-10-06\n2017-02-22\n2018-08-27\n2020-10-14\nlatest';
    if (/^\/openstack\/latest\/meta_data\.json$/.test(ch)) return JSON.stringify({ uuid: s.id, public_keys: { dossou: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDos5ouDossouCleDeDemoPasUneVraie dossou@dossou' }, keys: [{ name: 'dossou', type: 'ssh', data: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDos5ouDossouCleDeDemoPasUneVraie dossou@dossou' }], hostname: s.nom + '.novalocal', name: s.nom, launch_index: 0, availability_zone: s.zone, random_seed: 'xY7…', project_id: C.projetId, devices: [], dedicated_cpus: [] });
    if (/^\/openstack\/latest\/network_data\.json$/.test(ch)) return JSON.stringify({ links: [{ id: 'tap' + s.port.slice(0, 11), vif_id: s.port, type: 'ovs', mtu: 1450, ethernet_mac_address: s.mac }], networks: [{ id: 'network0', type: 'ipv4_dhcp', link: 'tap' + s.port.slice(0, 11), network_id: C.reseaux[0].id }], services: [] });
    const k = ch.replace(/^\/latest\/meta-data\//, ''); return ch.startsWith('/latest/meta-data/') && V[k] !== undefined ? V[k] : null;
  };
  S.metadata = { desc: 'Neutron metadata proxy (relais vers le service de métadonnées)', exe: 'haproxy -f /var/lib/neutron/ns-metadata-proxy/okpara.conf', user: 'neutron', demarrer(h, srv) {
    const e = h.tcpEcouter(9697, 'haproxy', k => { h.lancer('haproxy', function* () { const st = { b: '' }; const q = yield* W.lireRequete(k, st); if (!q) { k.fermer(); return; }
      const s = CL.serveurs(h.sim).find(x => Object.values(x.ips).includes(k.rip)), ch = q.url.split('?')[0], v = s ? meta(h.sim, s, ch) : null;
      h.noter(7, 'appli', s ? `Le relais de métadonnées reconnaît ${s.nom} à son adresse ${k.rip} et lui répond sur ${ch}.` : `Le relais ne connaît pas l'adresse ${k.rip} : aucune instance du projet ne la porte.`, `métadonnées ${ch} pour ${s ? s.nom : k.rip}`, { dir: 'up' });
      const r = v === null ? { code: 404, type: 'text/html; charset=UTF-8', corps: '<html>\n <head>\n  <title>404 Not Found</title>\n </head>\n <body>\n  <h1>404 Not Found</h1>\n  The resource could not be found.<br /><br />\n\n\n\n </body>\n</html>' } : { code: 200, type: ch.endsWith('.json') ? 'application/json' : 'text/plain; charset=UTF-8', corps: v };
      r.serveur = ''; k.envoyer(W.teteHTTP(h, r, true, false) + r.corps, `Le relais renvoie ${r.code === 200 ? 'l\'information demandée' : '404'}.`, `HTTP ${r.code}`); k.fermer(); }).service = true; });
    if (!e) return 'cannot bind socket [0.0.0.0:9697]'; srv.aFermer.push(() => e.fermer()); return null; } };

  /* les deux règles du TP, déjà posées (variante « pret » du réseau d'exemple) */
  CL.ouvrir = sim => { const P = sim.cloud, r = (g, o) => P.sg.get(g).regles.push(Object.assign({ id: CL.uuid(sim), sg: P.sg.get(g).id, dir: 'ingress', ether: 'IPv4', proto: 'tcp', ports: [80, 80], ip: null, groupe: null, cree: '2026-01-11T16:42:07Z' }, o)); r('lb', { ip: '0.0.0.0/0' }); r('app', { groupe: 'lb' }); };
  /* ================= arrêter et rallumer une instance ================= */
  CL.eteindre = (sim, s) => { const n = sim.noeuds.get(s.node); s.etat = 'SHUTOFF'; n.eteindre(); n.sgEtat = new Map(); };
  CL.allumer = (sim, s) => { const n = sim.noeuds.get(s.node); s.etat = 'ACTIVE'; n.allume = true; RX.redemarrer(n); };
})();

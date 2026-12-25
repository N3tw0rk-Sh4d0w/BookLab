/* Le petit Python, troisième partie : les modules (socket, struct, select, threading…) et la commande python3.
   Les sockets Python sont branchées sur la pile TCP/IP du simulateur : chaque send() devient de vrais segments,
   visibles dans le Pas à pas comme ceux de curl ou de nc. */
(() => {
  const RX = globalThis.RX, U = RX.util, att = RX.att, Y = RX.py, IP = RX.ip;
  const { Flt, Tup, Bytes, Dict, Builtin, Classe, Inst, Mod, Obj, PyErr, EXC, lever, errOS, excOS, typeDe, vrai, egal, dSet, dict, repr, chaine, num, isInt, nouvelleExc, fFloat, idDe } = Y;
  const { gen, decoder, octetsDe, entier, chercher } = Y;
  const MODULES = Y.MODULES = {};
  const F = (nom, f) => new Builtin(nom, f);
  const mod = (nom, attrs, fichier) => new Mod(nom, attrs, fichier === undefined ? `/usr/lib/python3.13/${nom.replace(/\./g, '/')}.py` : fichier);
  const BASE = Date.UTC(2026, 0, 12, 9, 0, 0) / 1000;
  const maintenant = P => BASE + (P.sim.date ? (P.sim.date().getTime() / 1000 - BASE) : P.sim.now / 1000);
  const apercu = b => { const t = U.text(b.slice(0, 60)).replace(/\r/g, '\\r').replace(/\n/g, '\\n'); return /[\x00-\x08\x0e-\x1f]/.test(t) || /\ufffd/.test(t) ? U.hexOctets(b.slice(0, 16)) + (b.length > 16 ? ' …' : '') : t + (b.length > 60 ? '…' : ''); };

  /* ================= socket ================= */
  const SOCKPY = '/usr/lib/python3.13/socket.py';
  const AF_INET = 2, AF_INET6 = 10, SOCK_STREAM = 1, SOCK_DGRAM = 2;
  const ERRNO = { ECONNREFUSED: ['ConnectionRefusedError', 111, 'Connection refused'], ETIMEDOUT: ['TimeoutError', 110, 'Connection timed out'], EHOSTUNREACH: ['OSError', 113, 'No route to host'], ENETUNREACH: ['OSError', 101, 'Network is unreachable'], ECONNRESET: ['ConnectionResetError', 104, 'Connection reset by peer'], EPERM: ['PermissionError', 1, 'Operation not permitted'], FERME: ['ConnectionAbortedError', 103, 'Software caused connection abort'], EPIPE: ['BrokenPipeError', 32, 'Broken pipe'] };
  const errConn = (P, e) => { const [c, n, t] = ERRNO[e] || ['OSError', 5, String(e)]; errOS(P, c, n, t); };
  const gaierror = new Classe('gaierror', EXC.OSError, {}, 'socket'); gaierror.os = true; const herror = new Classe('herror', EXC.OSError, {}, 'socket');
  const estLocale = (h, ip) => ip === '127.0.0.1' || ip.startsWith('127.') || [...h.ifs.values()].some(f => f.addrs.some(a => a.ip === ip));
  const adresse = (P, v, quoi = 'AF_INET') => { if (!(v instanceof Tup)) lever(P, 'TypeError', `${quoi} address must be tuple, not ${typeDe(v)}`); if (v.a.length !== 2) lever(P, 'TypeError', `${quoi} address must be a pair (host, port)`); const [h, p] = v.a; if (typeof h !== 'string') lever(P, 'TypeError', `str, bytes or bytearray expected, not ${typeDe(h)}`); const n = entier(P, p); if (n < 0 || n > 65535) lever(P, 'OverflowError', 'bind(): port must be 0-65535.'); return [h, n]; };
  const resoudre = function* (P, host) { if (host === '' || host === '0.0.0.0') return '0.0.0.0'; if (host === 'localhost') return '127.0.0.1'; if (IP.ok4(host)) return host; if (host === '<broadcast>') return '255.255.255.255';
    const r = yield* RX.nomVersIP(P.h, host, 4, 'python3'); if (r.err) throw new PyErr(excOS(gaierror, r.err === 'SERVFAIL' || r.err === 'timeout' ? -3 : -2, r.err === 'SERVFAIL' || r.err === 'timeout' ? 'Temporary failure in name resolution' : 'Name or service not known')); return r.ip; };
  const vivant = (P, o) => { if (o.s.ferme) errOS(P, 'OSError', 9, 'Bad file descriptor'); return o.s; };
  /* une attente avec le délai de la socket : settimeout(None) = bloquant, 0 = non bloquant */
  const attendreTO = function* (P, S, s, w) { if (s.to === null) return yield* P.att(S, w); if (s.to === 0) { let v, ok = false; const c = w(x => { ok = true; v = x; }); if (!ok) { if (c) c(); errOS(P, 'BlockingIOError', 11, 'Resource temporarily unavailable'); } return v; }
    const r = yield* P.att(S, att.max(P.sim, s.to, w)); if (r === undefined) lever(P, 'TimeoutError', 'timed out'); return r; };
  const lierUDP = (P, s, port, ip) => { const u = P.h.udp({ port: port || undefined, ip: ip || undefined, prog: 'python3', pid: P.x.p.pid }); if (!u) errOS(P, 'OSError', 98, 'Address already in use'); s.u = u; s.lie = true; return u; };
  const nouvSock = (P, fam, type) => {
    if (fam !== AF_INET && fam !== AF_INET6) errOS(P, 'OSError', 97, 'Address family not supported by protocol'); if (type !== SOCK_STREAM && type !== SOCK_DGRAM) errOS(P, 'OSError', 94, 'Socket type not supported');
    const o = new Obj('socket', SOCK, { family: fam, type, proto: 0 }); o.s = { fam, type, fd: P.fd++, to: P.toDefaut === undefined ? null : P.toDefaut, ferme: false, c: null, e: null, file: [], attente: null, u: null, tamp: new Uint8Array(0), veilleurs: [], udpq: [], errLue: null, lip: null, lport: 0, reuse: false, pair: null, lie: false };
    o.repr = () => { const s = o.s; if (s.ferme) return `<socket.socket [closed] fd=-1, family=${s.fam}, type=${s.type}, proto=0>`; const l = local(s), r = s.c && s.c.etat !== 'CLOSED' ? `, raddr=('${s.c.rip}', ${s.c.rport})` : ''; return `<socket.socket fd=${s.fd}, family=${s.fam}, type=${s.type}, proto=0${l ? `, laddr=('${l[0]}', ${l[1]})` : ''}${r}>`; };
    o.fermerOS = () => { const s = o.s; if (s.c && s.c.etat !== 'CLOSED') { if (s.c.etat === 'SYN_SENT') s.c.couper(); else s.c.fermer(); } if (s.e) s.e.fermer(); if (s.u) s.u.fermer(); for (const k of s.file) k.fermer(); s.file = []; s.e = null; s.u = null; };
    o.cle = () => 'o' + idDe(o); P.socks.add(o); return o; };
  const local = s => s.c ? [s.c.lip, s.c.lport] : s.u ? [s.u.ip || '0.0.0.0', s.u.port] : s.lie ? [s.lip || '0.0.0.0', s.lport] : null;
  const dire = (P, n, m) => [`Le script Python envoie ${n} octet${n > 1 ? 's' : ''} avec ${m}().`, `socket.${m}(), ${n} octet${n > 1 ? 's' : ''}`];
  const envoyerTCP = (P, s, b, m) => { if (!s.c) errOS(P, 'BrokenPipeError', 32, 'Broken pipe'); if (s.c.etat === 'CLOSED') errConn(P, s.c.err === 'ECONNRESET' ? 'ECONNRESET' : 'EPIPE'); if (s.c.finTx) errOS(P, 'BrokenPipeError', 32, 'Broken pipe'); const [d, x] = dire(P, b.length, m); s.c.envoyer(b, `${d} Contenu : « ${apercu(b)} »`, x); return b.length; };
  const lireUDP = function* (P, S, s) { const u = s.u || lierUDP(P, s, 0); const m = s.udpq.length ? s.udpq.shift() : yield* attendreTO(P, S, s, u.lire); if (m.err) { /* Linux ne remonte les erreurs ICMP qu'aux prises UDP « connectées » ; les autres attendent en silence */ if (!s.pair) return yield* lireUDP(P, S, s); if (m.err.type === 3 && m.err.code === 3) errConn(P, 'ECONNREFUSED'); errConn(P, m.err.type === 3 && m.err.code === 0 ? 'ENETUNREACH' : 'EHOSTUNREACH'); } return m; };
  const SOCK = {
    bind: function* (P, a, kw, S, o) { const s = vivant(P, o); if (s.lie) errOS(P, 'OSError', 22, 'Invalid argument'); let [ip, port] = adresse(P, a[0]); ip = yield* resoudre(P, ip);
      if (ip !== '0.0.0.0' && !estLocale(P.h, ip)) errOS(P, 'OSError', 99, 'Cannot assign requested address');
      if (port && port < 1024 && P.x.p.uid !== 'root') errOS(P, 'PermissionError', 13, 'Permission denied');
      const lip = ip === '0.0.0.0' ? null : ip;
      if (s.type === SOCK_DGRAM) { lierUDP(P, s, port, lip); return null; }
      if (port) { const pris = P.h.ecoutes.some(e => e.port === port && (!e.ip || !lip || e.ip === lip)) || [...P.socks].some(x => x !== o && !x.s.ferme && x.s.type === SOCK_STREAM && x.s.lie && !x.s.c && x.s.lport === port) || (!s.reuse && P.h.tcpConns().some(c => c.lport === port && c.etat !== 'CLOSED' && (!lip || c.lip === lip)));
        if (pris) errOS(P, 'OSError', 98, 'Address already in use'); }
      s.lip = lip; s.lport = port || P.h.portLibre('tcp'); s.lie = true; return null; },
    listen: (P, a, kw, S, o) => { const s = vivant(P, o); if (s.type !== SOCK_STREAM) errOS(P, 'OSError', 95, 'Operation not supported'); if (s.e) return null; if (!s.lie) { s.lport = P.h.portLibre('tcp'); s.lie = true; }
      const e = P.h.tcpEcouter(s.lport, 'python3', k => { if (s.attente) { const f = s.attente; s.attente = null; f(k); } else { s.file.push(k); for (const f of s.veilleurs.splice(0)) f(); } }, { ip: s.lip, pid: P.x.p.pid }); if (!e) errOS(P, 'OSError', 98, 'Address already in use'); e.fd = s.fd; s.e = e; s.backlog = e.backlog = a.length ? num(a[0]) : 128; return null; },
    accept: function* (P, a, kw, S, o) { const s = vivant(P, o); if (!s.e) errOS(P, 'OSError', 22, 'Invalid argument');
      const k = yield* attendreTO(P, S, s, r => { if (s.file.length) { r(s.file.shift()); return () => { }; } s.attente = r; return () => { if (s.attente === r) s.attente = null; }; });
      const n = nouvSock(P, s.fam, SOCK_STREAM); n.s.c = k; n.s.lie = true; n.s.lip = k.lip; n.s.lport = k.lport; n.s.to = P.toDefaut === undefined ? null : P.toDefaut; k.pid = P.x.p.pid; k.fd = n.s.fd; return new Tup([n, new Tup([k.rip, k.rport])]); },
    connect: function* (P, a, kw, S, o) { const s = vivant(P, o); const [host, port] = adresse(P, a[0]); const ip = yield* resoudre(P, host);
      if (s.type === SOCK_DGRAM) { if (!s.u) lierUDP(P, s, 0); s.pair = [ip, port]; return null; }
      if (s.c) errOS(P, 'OSError', 106, 'Transport endpoint is already connected'); if (s.e) errOS(P, 'OSError', 22, 'Invalid argument');
      const c = P.h.tcpConnecter(ip === '0.0.0.0' ? '127.0.0.1' : ip, port, 'python3', s.lie ? { src: s.lip || undefined, sport: s.lport } : {}); c.pid = P.x.p.pid; c.fd = s.fd; s.c = c;
      let ok; try { ok = yield* attendreTO(P, S, s, c.etablie()); } catch (e) { if (c.etat !== 'CLOSED') c.couper(); s.c = null; throw e; }
      if (!ok) { s.c = null; errConn(P, c.err); } s.lie = true; return null; },
    connect_ex: function* (P, a, kw, S, o) { try { yield* SOCK.connect(P, a, kw, S, o); return 0; } catch (e) { if (e instanceof PyErr && e.inst.d.has('errno') && isInt(e.inst.d.get('errno'))) return e.inst.d.get('errno'); if (e instanceof PyErr && e.inst.cls === EXC.TimeoutError) return 11; throw e; } },
    send: (P, a, kw, S, o) => { const s = vivant(P, o), b = octetsDe(P, a[0]); if (s.type === SOCK_DGRAM) { if (!s.pair) errOS(P, 'OSError', 89, 'Destination address required'); const [d, x] = dire(P, b.length, 'send'); s.u.envoyer(s.pair[0], s.pair[1], b, { s: `${d} Contenu : « ${apercu(b)} »`, x }); return b.length; } return envoyerTCP(P, s, b, 'send'); },
    sendall: (P, a, kw, S, o) => { const s = vivant(P, o), b = octetsDe(P, a[0]); if (s.type === SOCK_DGRAM) return SOCK.send(P, a, kw, S, o) && null; envoyerTCP(P, s, b, 'sendall'); return null; },
    sendto: function* (P, a, kw, S, o) { const s = vivant(P, o), b = octetsDe(P, a[0]); if (s.type !== SOCK_DGRAM) { if (s.c) errOS(P, 'OSError', 106, 'Transport endpoint is already connected'); errOS(P, 'BrokenPipeError', 32, 'Broken pipe'); }
      const [host, port] = adresse(P, a[a.length - 1]), ip = yield* resoudre(P, host); const u = s.u || lierUDP(P, s, 0);
      if (ip === '255.255.255.255' && !s.broadcast) errOS(P, 'PermissionError', 13, 'Permission denied');
      const [d, x] = dire(P, b.length, 'sendto'); const e = u.envoyer(ip, port, b, { s: `${d} Destination ${ip}:${port}. Contenu : « ${apercu(b)} »`, x }); if (e === 'ENETUNREACH') errConn(P, 'ENETUNREACH'); return b.length; },
    recv: function* (P, a, kw, S, o) { const s = vivant(P, o), n = entier(P, a[0]); if (n < 0) lever(P, 'ValueError', 'negative buffersize in recv');
      if (s.type === SOCK_DGRAM) { const m = yield* lireUDP(P, S, s); return new Bytes(m.data.slice(0, n)); }
      if (!s.c) errOS(P, 'OSError', 107, 'Transport endpoint is not connected');
      if (!s.tamp.length) { if (s.errLue) { const e = s.errLue; s.errLue = null; errConn(P, e); } if (s.finVu) return new Bytes([]); const r = yield* attendreTO(P, S, s, s.c.lire()); if (r.data) s.tamp = r.data; else if (r.fin) { s.finVu = true; return new Bytes([]); } else errConn(P, r.err); }
      const d = s.tamp.slice(0, n); s.tamp = s.tamp.slice(n); return new Bytes(d); },
    recvfrom: function* (P, a, kw, S, o) { const s = vivant(P, o), n = entier(P, a[0]); if (s.type === SOCK_DGRAM) { const m = yield* lireUDP(P, S, s); return new Tup([new Bytes(m.data.slice(0, n)), new Tup([m.ip, m.port])]); } return new Tup([yield* SOCK.recv(P, a, kw, S, o), null]); },
    close: (P, a, kw, S, o) => { const s = o.s; if (s.ferme) return null; o.fermerOS(); s.ferme = true; P.socks.delete(o); return null; },
    detach: (P, a, kw, S, o) => { o.s.ferme = true; return o.s.fd; },
    shutdown: (P, a, kw, S, o) => { const s = vivant(P, o), how = entier(P, a[0]); if (!s.c) errOS(P, 'OSError', 107, 'Transport endpoint is not connected'); if (how >= 1) s.c.fermer(); if (how !== 1) s.finVu = true; return null; },
    settimeout: (P, a, kw, S, o) => { const v = a[0]; if (v === null || v === undefined) o.s.to = null; else { const t = num(v); if (t < 0) lever(P, 'ValueError', 'Timeout value out of range'); o.s.to = t * 1000; } return null; },
    gettimeout: (P, a, kw, S, o) => o.s.to === null ? null : new Flt(o.s.to / 1000),
    setblocking: (P, a, kw, S, o) => { o.s.to = vrai(a[0]) ? null : 0; return null; }, getblocking: (P, a, kw, S, o) => o.s.to !== 0,
    setsockopt: (P, a, kw, S, o) => { vivant(P, o); const opt = num(a[1]); if (opt === 2) o.s.reuse = vrai(a[2]); if (opt === 6) o.s.broadcast = vrai(a[2]); return null; },
    getsockopt: (P, a, kw, S, o) => { const opt = num(a[1]); return opt === 2 ? +!!o.s.reuse : opt === 4 ? 0 : opt === 3 ? o.s.type : 0; },
    getsockname: (P, a, kw, S, o) => { const s = vivant(P, o), l = local(s) || ['0.0.0.0', 0]; return new Tup(l); },
    getpeername: (P, a, kw, S, o) => { const s = vivant(P, o); if (s.c && s.c.etat !== 'CLOSED') return new Tup([s.c.rip, s.c.rport]); if (s.pair) return new Tup(s.pair); errOS(P, 'OSError', 107, 'Transport endpoint is not connected'); },
    fileno: (P, a, kw, S, o) => o.s.ferme ? -1 : o.s.fd,
    makefile: (P, a, kw, S, o) => fichierSocket(P, o, a[0] || kw.mode || 'r'),
    __enter__: (P, a, kw, S, o) => o, __exit__: (P, a, kw, S, o) => { SOCK.close(P, a, kw, S, o); return false; },
  };
  /* sock.makefile('r') : lire ligne par ligne une connexion TCP */
  const fichierSocket = (P, o, mode) => { const f = new Obj('_io.TextIOWrapper', {}, { mode, closed: false, name: o.s.fd }); let tamp = '';
    const ligne = function* (S) { for (; ;) { const i = tamp.indexOf('\n'); if (i >= 0) { const l = tamp.slice(0, i + 1); tamp = tamp.slice(i + 1); return l; } const b = yield* SOCK.recv(P, [4096], {}, S, o); if (!b.a.length) { const l = tamp; tamp = ''; return l; } tamp += decoder(P, b.a); } };
    f.meth = { readline: function* (P2, a, kw, S) { const l = yield* ligne(S); return mode.includes('b') ? new Bytes(U.utf8(l)) : l; }, write: (P2, a, kw, S) => { const s = typeof a[0] === 'string' ? U.utf8(a[0]) : octetsDe(P, a[0]); envoyerTCP(P, o.s, s, 'write'); return s.length; }, flush: () => null, close: () => { f.d.closed = true; return null; }, __enter__: () => f, __exit__: () => false };
    f.iterG = function* (P2, S) { const l = yield* ligne(S); return l ? { value: l } : { done: true }; }; return f; };
  const getaddrinfo = function* (P, a) { const host = a[0] === null ? '127.0.0.1' : a[0], port = a[1] === null || a[1] === undefined ? 0 : typeof a[1] === 'string' ? ({ http: 80, https: 443, ssh: 22, domain: 53 }[a[1]] || +a[1]) : num(a[1]); const ip = yield* resoudre(P, host); const t = a[3] ? [num(a[3])] : [SOCK_STREAM, SOCK_DGRAM, 3]; return t.map(k => new Tup([AF_INET, k, k === SOCK_STREAM ? 6 : k === SOCK_DGRAM ? 17 : 0, '', new Tup([ip, port])])); };
  MODULES.socket = P => mod('socket', {
    AF_INET, AF_INET6, AF_UNSPEC: 0, SOCK_STREAM, SOCK_DGRAM, SOCK_RAW: 3, SOL_SOCKET: 1, SO_REUSEADDR: 2, SO_KEEPALIVE: 9, SO_BROADCAST: 6, SO_RCVBUF: 8, SO_SNDBUF: 7, IPPROTO_TCP: 6, IPPROTO_UDP: 17, IPPROTO_IP: 0, TCP_NODELAY: 1, SHUT_RD: 0, SHUT_WR: 1, SHUT_RDWR: 2, INADDR_ANY: 0,
    socket: F('socket', (P2, a, kw) => nouvSock(P2, a.length > 0 ? num(a[0]) : kw.family !== undefined ? num(kw.family) : AF_INET, a.length > 1 ? num(a[1]) : kw.type !== undefined ? num(kw.type) : SOCK_STREAM)),
    error: EXC.OSError, timeout: EXC.TimeoutError, gaierror, herror,
    gethostbyname: F('gethostbyname', function* (P2, a) { if (typeof a[0] !== 'string') lever(P2, 'TypeError', `gethostbyname() argument 1 must be str, not ${typeDe(a[0])}`); const ip = yield* resoudre(P2, a[0]); return ip === '0.0.0.0' ? '0.0.0.0' : ip; }),
    gethostname: F('gethostname', P2 => (P2.h.fs.lire('/etc/hostname') || P2.h.nom || P2.h.id).trim()),
    getfqdn: F('getfqdn', P2 => (P2.h.fs.lire('/etc/hostname') || P2.h.id).trim()),
    gethostbyaddr: F('gethostbyaddr', (P2, a) => { throw new PyErr(excOS(herror, 1, 'Unknown host')); }),
    getaddrinfo: F('getaddrinfo', getaddrinfo),
    create_connection: F('create_connection', function* (P2, a, kw, S) { const o = nouvSock(P2, AF_INET, SOCK_STREAM); const to = a[1] !== undefined ? a[1] : kw.timeout; if (to !== undefined && to !== null) o.s.to = num(to) * 1000; try { yield* SOCK.connect(P2, [a[0]], {}, S, o); } catch (e) { SOCK.close(P2, [], {}, S, o); if (e instanceof PyErr) { const L = P2.sources[SOCKPY] || (P2.sources[SOCKPY] = []); L[848] = '        sock.connect(sa)'; L[863] = '        raise exceptions[0]'; e.tb.push({ fr: { nom: 'create_connection', fichier: SOCKPY }, l: 849 }, { fr: { nom: 'create_connection', fichier: SOCKPY }, l: 864 }); } throw e; } return o; }),
    create_server: F('create_server', function* (P2, a, kw, S) { const o = nouvSock(P2, AF_INET, SOCK_STREAM); o.s.reuse = true; yield* SOCK.bind(P2, [a[0]], {}, S, o); SOCK.listen(P2, [], {}, S, o); return o; }),
    inet_aton: F('inet_aton', (P2, a) => { if (!IP.ok4(a[0])) errOS(P2, 'OSError', 0, 'illegal IP address string passed to inet_aton'); return new Bytes(IP.bytes(a[0])); }),
    inet_ntoa: F('inet_ntoa', (P2, a) => { const b = octetsDe(P2, a[0]); if (b.length !== 4) errOS(P2, 'OSError', 0, 'packed IP wrong length for inet_ntoa'); return [...b].join('.'); }),
    inet_pton: F('inet_pton', (P2, a) => new Bytes(IP.bytes(a[1]))), inet_ntop: F('inet_ntop', (P2, a) => IP.from(octetsDe(P2, a[1]), 0, num(a[0]) === AF_INET6 ? 6 : 4)),
    htons: F('htons', (P2, a) => { const n = entier(P2, a[0]); return ((n & 0xff) << 8) | ((n >> 8) & 0xff); }), ntohs: F('ntohs', (P2, a) => { const n = entier(P2, a[0]); return ((n & 0xff) << 8) | ((n >> 8) & 0xff); }),
    htonl: F('htonl', (P2, a) => { const n = entier(P2, a[0]) >>> 0; return (((n & 0xff) << 24) | ((n & 0xff00) << 8) | ((n >>> 8) & 0xff00) | (n >>> 24)) >>> 0; }), ntohl: F('ntohl', (P2, a) => { const n = entier(P2, a[0]) >>> 0; return (((n & 0xff) << 24) | ((n & 0xff00) << 8) | ((n >>> 8) & 0xff00) | (n >>> 24)) >>> 0; }),
    getservbyname: F('getservbyname', (P2, a) => { const p = { http: 80, https: 443, ssh: 22, domain: 53, smtp: 25, ftp: 21, telnet: 23, ntp: 123 }[a[0]]; if (!p) errOS(P2, 'OSError', 0, 'service/proto not found'); return p; }),
    getdefaulttimeout: F('getdefaulttimeout', P2 => P2.toDefaut === undefined || P2.toDefaut === null ? null : new Flt(P2.toDefaut / 1000)), setdefaulttimeout: F('setdefaulttimeout', (P2, a) => { P2.toDefaut = a[0] === null ? null : num(a[0]) * 1000; return null; }),
  });

  /* ================= struct ================= */
  const structErr = new Classe('error', EXC.Exception, {}, 'struct');
  const serr = m => { throw new PyErr(nouvelleExc(structErr, [m])); };
  const TAILLE = { x: 1, c: 1, b: 1, B: 1, '?': 1, h: 2, H: 2, i: 4, I: 4, l: 4, L: 4, q: 8, Q: 8, n: 8, N: 8, e: 2, f: 4, d: 8, s: 1, p: 1, P: 8 };
  const LIM = { b: [-128, 127, 'byte format requires -128 <= number <= 127'], B: [0, 255, 'ubyte format requires 0 <= number <= 255'], h: [-32768, 32767], H: [0, 65535], i: [-2147483648, 2147483647], I: [0, 4294967295], l: [-2147483648, 2147483647], L: [0, 4294967295], q: [-(2 ** 63), 2 ** 63 - 1], Q: [0, 2 ** 64 - 1], n: [-(2 ** 63), 2 ** 63 - 1], N: [0, 2 ** 64 - 1] };
  const lireFmt = f => { if (f instanceof Bytes) f = U.text(f.a); let i = 0, o = '@'; if ('@=<>!'.includes(f[0])) { o = f[0]; i = 1; } const it = []; let taille = 0;
    while (i < f.length) { if (/\s/.test(f[i])) { i++; continue; } let n = ''; while (/\d/.test(f[i] || '')) n += f[i++]; const c = f[i++]; if (!c) serr('repeat count given without format specifier'); if (!(c in TAILLE)) serr('bad char in struct format');
      let t = TAILLE[c]; if (o === '@' && 'lLqQnN'.includes(c)) t = 8; if (o !== '@' && 'nNP'.includes(c)) serr('bad char in struct format');
      if (o === '@' && t > 1 && !'sp'.includes(c)) taille = Math.ceil(taille / t) * t;
      const k = n === '' ? 1 : +n; it.push({ c, k, t, off: taille }); taille += 'sp'.includes(c) ? k : t * k; }
    return { o, it, taille, petit: o === '@' || o === '=' || o === '<' }; };
  const ecrireNombre = (dv, off, c, t, v, petit) => { if (c === 'f') dv.setFloat32(off, v, petit); else if (c === 'd') dv.setFloat64(off, v, petit); else if (c === 'e') { dv.setUint16(off, demi(v), petit); } else if (t === 8) dv.setBigUint64(off, BigInt.asUintN(64, BigInt(Math.trunc(v))), petit); else if (t === 4) dv.setUint32(off, v >>> 0, petit); else if (t === 2) dv.setUint16(off, v & 0xffff, petit); else dv.setUint8(off, v & 0xff); };
  const demi = v => { const f = new Float32Array([v]), i = new Uint32Array(f.buffer)[0], s = (i >>> 16) & 0x8000, e = ((i >>> 23) & 0xff) - 112, m = (i >>> 13) & 0x3ff; return e <= 0 ? s : e >= 31 ? s | 0x7c00 : s | (e << 10) | m; };
  const pack = (P, f, V) => { const F2 = lireFmt(f); const n = F2.it.reduce((a, x) => a + ('sp'.includes(x.c) ? 1 : x.c === 'x' ? 0 : x.k), 0); if (V.length !== n) serr(`pack expected ${n} items for packing (got ${V.length})`);
    const out = new Uint8Array(F2.taille), dv = new DataView(out.buffer); let j = 0;
    for (const x of F2.it) { if (x.c === 'x') continue; if ('sp'.includes(x.c)) { const v = V[j++]; if (!(v instanceof Bytes)) serr(`argument for '${x.c}' must be a bytes object`); out.set(v.a.slice(0, x.k), x.off); continue; }
      for (let r = 0; r < x.k; r++) { const v = V[j++], off = x.off + r * x.t;
        if (x.c === 'c') { if (!(v instanceof Bytes) || v.a.length !== 1) serr('char format requires a bytes object of length 1'); out[off] = v.a[0]; continue; }
        if (x.c === '?') { out[off] = vrai(v) ? 1 : 0; continue; }
        if ('efd'.includes(x.c)) { if (!isInt(v) && !(v instanceof Flt)) serr('required argument is not a float'); ecrireNombre(dv, off, x.c, x.t, num(v), F2.petit); continue; }
        if (!isInt(v)) serr('required argument is not an integer'); const w = num(v), L = LIM[x.c]; if (w < L[0] || w > L[1]) serr(L[2] || `'${x.c}' format requires ${L[0]} <= number <= ${L[1]}`); ecrireNombre(dv, off, x.c, x.t, w, F2.petit); } }
    return new Bytes(out); };
  const unpack = (P, f, b, off = 0, nom = 'unpack') => { const F2 = lireFmt(f), a = octetsDe(P, b); if (nom === 'unpack' && a.length !== F2.taille) serr(`unpack requires a buffer of ${F2.taille} bytes`); if (nom === 'unpack_from' && a.length - off < F2.taille) serr(`unpack_from requires a buffer of at least ${F2.taille + off} bytes for unpacking ${F2.taille} bytes at offset ${off} (actual buffer size is ${a.length})`);
    const dv = new DataView(a.buffer, a.byteOffset + off, F2.taille), r = [];
    for (const x of F2.it) { if (x.c === 'x') continue; if (x.c === 's') { r.push(new Bytes(a.slice(off + x.off, off + x.off + x.k))); continue; } if (x.c === 'p') { const n = Math.min(a[off + x.off], x.k - 1); r.push(new Bytes(a.slice(off + x.off + 1, off + x.off + 1 + n))); continue; }
      for (let k = 0; k < x.k; k++) { const o = x.off + k * x.t, s = 'bhilqn'.includes(x.c);
        if (x.c === 'c') r.push(new Bytes([a[off + o]])); else if (x.c === '?') r.push(a[off + o] !== 0); else if (x.c === 'f') r.push(new Flt(dv.getFloat32(o, F2.petit))); else if (x.c === 'd') r.push(new Flt(dv.getFloat64(o, F2.petit)));
        else if (x.c === 'e') { const h = dv.getUint16(o, F2.petit), e = (h >> 10) & 0x1f, m = h & 0x3ff, v = e === 0 ? m * 2 ** -24 : e === 31 ? (m ? NaN : Infinity) : (1 + m / 1024) * 2 ** (e - 15); r.push(new Flt(h & 0x8000 ? -v : v)); }
        else if (x.t === 8) r.push(Number(s ? dv.getBigInt64(o, F2.petit) : dv.getBigUint64(o, F2.petit))); else if (x.t === 4) r.push(s ? dv.getInt32(o, F2.petit) : dv.getUint32(o, F2.petit)); else if (x.t === 2) r.push(s ? dv.getInt16(o, F2.petit) : dv.getUint16(o, F2.petit)); else r.push(s ? dv.getInt8(o) : dv.getUint8(o)); } }
    return new Tup(r); };
  MODULES.struct = () => mod('struct', { error: structErr, pack: F('pack', (P, a) => pack(P, a[0], a.slice(1))), unpack: F('unpack', (P, a) => unpack(P, a[0], a[1])), unpack_from: F('unpack_from', (P, a, kw) => unpack(P, a[0], a[1], num(a[2] !== undefined ? a[2] : kw.offset || 0), 'unpack_from')), calcsize: F('calcsize', (P, a) => lireFmt(a[0]).taille),
    iter_unpack: F('iter_unpack', (P, a) => { const t = lireFmt(a[0]).taille, b = octetsDe(P, a[1]); if (b.length % t) serr(`iterative unpacking requires a buffer of a multiple of ${t} bytes`); const r = []; for (let i = 0; i < b.length; i += t) r.push(unpack(P, a[0], new Bytes(b.slice(i, i + t)))); return gen(r, 'iter_unpack', 'unpack_iterator'); }) });

  /* ================= select ================= */
  const pret = (P, o) => { if (o instanceof Obj && o.s) { const s = o.s; if (s.ferme) lever(P, 'ValueError', 'file descriptor cannot be a negative integer (-1)'); if (s.e) return s.file.length > 0; if (s.c) return s.tamp.length > 0 || !!s.errLue || s.finVu || s.c.rxN > 0 || s.c.finRx || s.c.etat === 'CLOSED'; if (s.u) return s.udpq.length > 0 || s.u.file.length > 0; return false; }
    if (estEntree(P, o)) return P.x.ent.b.length > 0 || P.x.ent.fini; return true; };
  const estEntree = (P, o) => (o instanceof Obj && o.d && o.d.fd === 0) || (isInt(o) && num(o) === 0);
  /* Une attente qui se réveille quand la socket devient lisible. Ce qui arrive est rangé dans la socket : rien ne se perd. */
  const veiller = (P, o) => { if (o instanceof Obj && o.s) { const s = o.s;
      if (s.e) return r => { s.veilleurs.push(r); return () => { const i = s.veilleurs.indexOf(r); if (i >= 0) s.veilleurs.splice(i, 1); }; };
      if (s.c) return r => s.c.lire()(v => { if (v.data) s.tamp = U.concat(s.tamp, v.data); else if (v.fin) s.finVu = true; else s.errLue = v.err || 'ECONNRESET'; r(true); });
      if (s.u) return r => s.u.lire(m => { s.udpq.push(m); r(true); }); return null; }
    if (estEntree(P, o)) return P.x.ent._att(); return null; };
  MODULES.select = () => mod('select', { error: EXC.OSError, select: F('select', function* (P, a, kw, S) { if (a.length < 3) lever(P, 'TypeError', `select expected at least 3 arguments, got ${a.length}`); const R = P.liste(a[0]), W = P.liste(a[1]); const to = a[3] === undefined || a[3] === null ? null : num(a[3]) * 1000;
    const prets = () => new Tup([R.filter(o => pret(P, o)), W.filter(o => !(o instanceof Obj && o.s && o.s.ferme)), []]);
    let t = prets(); if (t.a[0].length || t.a[1].length || to === 0) return t;
    const W2 = R.map(o => veiller(P, o)).filter(Boolean); if (to !== null) W2.push(att.dormir(P.sim, to)); if (!W2.length) lever(P, 'ValueError', 'select() : rien à surveiller');
    yield* P.att(S, att.course(...W2)); return prets(); }) }, null);

  /* ================= threading ================= */
  const THREAD = {
    start: (P, a, kw, S, t) => { if (t.d.parti) lever(P, 'RuntimeError', 'threads can only be started once'); t.d.parti = true; P.lancerFil(t, S); return null; },
    join: function* (P, a, kw, S, t) { if (!t.d.parti) lever(P, 'RuntimeError', 'cannot join thread before it is started'); const to = a[0] !== undefined ? a[0] : kw.timeout; if (!t.d.vivant) return null; if (to === undefined || to === null) yield* P.att(S, t.d.proc.attendre()); else yield* P.att(S, att.max(P.sim, num(to) * 1000, t.d.proc.attendre())); return null; },
    is_alive: (P, a, kw, S, t) => !!t.d.vivant, run: function* (P, a, kw, S, t) { return yield* P.appeler(t.d.target, t.d.args, t.d.kwargs, S); },
  };
  const verrou = (P, re) => { const o = new Obj(re ? '_thread.RLock' : '_thread.lock', {}); let pris = false, n = 0, qui = null; const attente = [];
    o.meth = { acquire: function* (P2, a, kw, S) { const bloque = a[0] === undefined ? kw.blocking === undefined || vrai(kw.blocking) : vrai(a[0]); if (re && pris && qui === S.th) { n++; return true; } while (pris) { if (!bloque) return false; yield* P2.att(S, r => { attente.push(r); return () => { const i = attente.indexOf(r); if (i >= 0) attente.splice(i, 1); }; }); } pris = true; qui = S.th; n = 1; return true; },
      release: (P2) => { if (!pris) lever(P2, 'RuntimeError', re ? 'cannot release un-acquired lock' : 'release unlocked lock'); if (re && --n > 0) return null; pris = false; qui = null; const f = attente.shift(); if (f) f(); return null; }, locked: () => pris };
    o.meth.__enter__ = o.meth.acquire; o.meth.__exit__ = (P2) => o.meth.release(P2); o.repr = () => `<${pris ? 'locked' : 'unlocked'} _thread.${re ? 'RLock' : 'lock'} object at 0x7f3a2b${(idDe(o) * 64).toString(16)}>`; return o; };
  const evenement = P => { const o = new Obj('Event', {}); let ok = false; const att2 = []; o.meth = { set: () => { ok = true; att2.splice(0).forEach(f => f()); return null; }, clear: () => { ok = false; return null; }, is_set: () => ok, wait: function* (P2, a, kw, S) { if (ok) return true; const to = a[0] !== undefined ? a[0] : kw.timeout; const w = r => { att2.push(r); return () => { const i = att2.indexOf(r); if (i >= 0) att2.splice(i, 1); }; }; if (to === undefined || to === null) yield* P2.att(S, w); else yield* P2.att(S, att.max(P2.sim, num(to) * 1000, w)); return ok; } }; return o; };
  MODULES.threading = P => mod('threading', {
    Thread: F('Thread', (P2, a, kw) => { const n = ++P2.nThread, tg = kw.target !== undefined ? kw.target : a[1] !== undefined ? a[1] : null; const t = new Obj('Thread', THREAD, { target: tg, args: kw.args ? P2.liste(kw.args) : [], kwargs: kw.kwargs ? Object.fromEntries([...kw.kwargs.m.values()]) : {}, daemon: kw.daemon !== undefined && kw.daemon !== null ? vrai(kw.daemon) : false, name: kw.name || `Thread-${n}${tg && tg.nom ? ` (${tg.nom})` : ''}` });
      t.ecrire = (P3, nom, v) => { t.d[nom] = v; }; t.repr = () => `<Thread(${t.d.name}, ${t.d.vivant ? 'started' : t.d.parti ? 'stopped' : 'initial'}${t.d.daemon ? ' daemon' : ''} ${140000000000000 + idDe(t)})>`; return t; }),
    Lock: F('Lock', P2 => verrou(P2, false)), RLock: F('RLock', P2 => verrou(P2, true)), Event: F('Event', P2 => evenement(P2)),
    current_thread: F('current_thread', (P2, a, kw, S) => new Obj('Thread', {}, { name: S.th.nom, daemon: false })),
    active_count: F('active_count', P2 => 1 + P2.threads.filter(t => t.d.vivant).length),
    enumerate: F('enumerate', P2 => [new Obj('_MainThread', {}, { name: 'MainThread' }), ...P2.threads.filter(t => t.d.vivant)]),
    get_ident: F('get_ident', (P2, a, kw, S) => 140000000000000 + (S.th.principal ? 0 : 4096 * (P2.threads.findIndex(t => t.d.name === S.th.nom) + 1))),
  });

  /* ================= time, datetime ================= */
  const JOURS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MOIS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const JOURSL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MOISL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const z = (n, w = 2) => String(n).padStart(w, '0');
  const strftime = (f, d, us = 0) => f.replace(/%([a-zA-Z%])/g, (m, c) => ({ Y: d.getUTCFullYear(), y: z(d.getUTCFullYear() % 100), m: z(d.getUTCMonth() + 1), d: z(d.getUTCDate()), H: z(d.getUTCHours()), M: z(d.getUTCMinutes()), S: z(d.getUTCSeconds()), I: z(d.getUTCHours() % 12 || 12), p: d.getUTCHours() < 12 ? 'AM' : 'PM', a: JOURS[d.getUTCDay()], A: JOURSL[d.getUTCDay()], b: MOIS[d.getUTCMonth()], B: MOISL[d.getUTCMonth()], f: z(us, 6), j: z(Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1, 3), Z: 'UTC', z: '+0000', w: d.getUTCDay(), c: `${JOURS[d.getUTCDay()]} ${MOIS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}:${z(d.getUTCSeconds())} ${d.getUTCFullYear()}`, x: `${z(d.getUTCMonth() + 1)}/${z(d.getUTCDate())}/${z(d.getUTCFullYear() % 100)}`, X: `${z(d.getUTCHours())}:${z(d.getUTCMinutes())}:${z(d.getUTCSeconds())}`, '%': '%' })[c] ?? m);
  const instant = (P, t) => { const s = t === undefined || t === null ? maintenant(P) : num(t); return new Date(s * 1000); };
  const structTime = d => { const o = new Obj('time.struct_time', {}, { tm_year: d.getUTCFullYear(), tm_mon: d.getUTCMonth() + 1, tm_mday: d.getUTCDate(), tm_hour: d.getUTCHours(), tm_min: d.getUTCMinutes(), tm_sec: d.getUTCSeconds(), tm_wday: (d.getUTCDay() + 6) % 7, tm_yday: Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1, tm_isdst: 0 }); o.date = d; o.repr = () => `time.struct_time(${Object.entries(o.d).map(([k, v]) => `${k}=${v}`).join(', ')})`; return o; };
  const dateDe = (P, v) => v instanceof Obj && v.date ? v.date : instant(P, v instanceof Tup ? undefined : v);
  MODULES.time = P => mod('time', {
    time: F('time', P2 => new Flt(Math.round(maintenant(P2) * 1e6) / 1e6)), time_ns: F('time_ns', P2 => Math.round(maintenant(P2) * 1e9)),
    sleep: F('sleep', function* (P2, a, kw, S) { if (!isInt(a[0]) && !(a[0] instanceof Flt)) lever(P2, 'TypeError', `'${typeDe(a[0])}' object cannot be interpreted as an integer or float`); const s = num(a[0]); if (s < 0) lever(P2, 'ValueError', 'sleep length must be non-negative'); yield* P2.att(S, att.dormir(P2.sim, s * 1000)); return null; }),
    monotonic: F('monotonic', P2 => new Flt(4821.5 + P2.sim.now / 1000)), perf_counter: F('perf_counter', P2 => new Flt(4821.5 + P2.sim.now / 1000)), perf_counter_ns: F('perf_counter_ns', P2 => Math.round((4821.5 + P2.sim.now / 1000) * 1e9)),
    strftime: F('strftime', (P2, a) => strftime(a[0], dateDe(P2, a[1]))), ctime: F('ctime', (P2, a) => strftime('%c', instant(P2, a[0]))),
    localtime: F('localtime', (P2, a) => structTime(instant(P2, a[0]))), gmtime: F('gmtime', (P2, a) => structTime(instant(P2, a[0]))), timezone: 0, tzname: new Tup(['UTC', 'UTC']),
  }, null);
  const dt = (P, d, us) => { const o = new Obj('datetime.datetime', {}, { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds(), microsecond: us }); o.date = d;
    o.str = () => strftime('%Y-%m-%d %H:%M:%S', d) + (us ? '.' + z(us, 6) : ''); o.repr = () => `datetime.datetime(${[o.d.year, o.d.month, o.d.day, o.d.hour, o.d.minute, o.d.second].join(', ')}${us ? ', ' + us : ''})`;
    o.meth = { strftime: (P2, a) => strftime(a[0], d, us), isoformat: (P2, a) => strftime(`%Y-%m-%d${a[0] || 'T'}%H:%M:%S`, d) + (us ? '.' + z(us, 6) : ''), timestamp: () => new Flt(d.getTime() / 1000), date: () => dt(P, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())), 0) };
    o.format = spec => spec ? strftime(spec, d, us) : o.str(); o.cmp = b => d - b.date; return o; };
  const maintenantDt = P => { const s = maintenant(P), us = Math.round((s - Math.floor(s)) * 1e6); return dt(P, new Date(Math.floor(s) * 1000), us); };
  MODULES.datetime = P => { const D = new Obj('type', {}, { __name__: 'datetime' }); D.repr = () => "<class 'datetime.datetime'>"; D.meth = { now: P2 => maintenantDt(P2), today: P2 => maintenantDt(P2), utcnow: P2 => maintenantDt(P2), fromtimestamp: (P2, a) => dt(P2, new Date(Math.floor(num(a[0])) * 1000), 0) };
    const J = new Obj('type', {}, { __name__: 'date' }); J.repr = () => "<class 'datetime.date'>"; J.meth = { today: P2 => { const d = instant(P2); const o = dt(P2, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())), 0); o.str = () => strftime('%Y-%m-%d', o.date); return o; } };
    return mod('datetime', { datetime: D, date: J, timezone: new Obj('type', {}, { utc: null }) }); };

  /* ================= sys et os ================= */
  const flux = (P, nom, fd) => { const o = new Obj('_io.TextIOWrapper', {}, { name: `<${nom}>`, fd, mode: fd ? 'w' : 'r', encoding: 'utf-8' }); o.repr = () => `<_io.TextIOWrapper name='<${nom}>' mode='${fd ? 'w' : 'r'}' encoding='utf-8'>`;
    if (fd === 0) { o.meth = { readline: function* (P2, a, kw, S) { const l = yield* P2.ligne(S); return l === null ? '' : l + '\n'; }, read: function* (P2, a, kw, S) { let s = ''; for (; ;) { const l = yield* P2.ligne(S); if (l === null) return s; s += l + '\n'; } }, readlines: function* (P2, a, kw, S) { const L = []; for (; ;) { const l = yield* P2.ligne(S); if (l === null) return L; L.push(l + '\n'); } }, fileno: () => 0, isatty: P2 => !!P2.x.tty, close: () => null };
      o.iterG = function* (P2, S) { const l = yield* P2.ligne(S); return l === null ? { done: true } : { value: l + '\n' }; }; }
    else o.meth = { write: (P2, a) => { if (typeof a[0] !== 'string') lever(P2, 'TypeError', `write() argument must be str, not ${typeDe(a[0])}`); (fd === 2 ? P2.x.err : P2.x.out)(a[0]); return a[0].length; }, flush: () => null, fileno: () => fd, isatty: P2 => !!P2.x.tty, writelines: (P2, a) => { for (const l of P2.liste(a[0])) (fd === 2 ? P2.x.err : P2.x.out)(l); return null; } };
    return o; };
  MODULES.sys = P => mod('sys', { argv: P.argv.slice(), exit: F('exit', (P2, a) => lever(P2, 'SystemExit', a.length ? a[0] : undefined)), stdin: P.stdin || (P.stdin = flux(P, 'stdin', 0)), stdout: P.stdout || (P.stdout = flux(P, 'stdout', 1)), stderr: P.stderr || (P.stderr = flux(P, 'stderr', 2)),
    platform: 'linux', version: '3.13.5 (main, Jun 25 2025, 18:55:22) [GCC 14.2.0]', version_info: new Tup([3, 13, 5, 'final', 0]), byteorder: 'little', executable: '/usr/bin/python3', path: [P.dossier, '/usr/lib/python313.zip', '/usr/lib/python3.13', '/usr/lib/python3.13/lib-dynload', '/usr/local/lib/python3.13/dist-packages', '/usr/lib/python3/dist-packages'], maxsize: 2 ** 53 - 1, getrecursionlimit: F('getrecursionlimit', () => 1000), setrecursionlimit: F('setrecursionlimit', () => null), modules: new Dict(), getsizeof: F('getsizeof', (P2, a) => 49 + (a[0] instanceof Bytes ? a[0].a.length : typeof a[0] === 'string' ? a[0].length : 0)) }, null);
  const chemin = (P, p) => P.x.fichier(String(p));
  const osPath = P => mod('posixpath', { join: F('join', (P2, a) => a.reduce((r, x) => String(x).startsWith('/') ? String(x) : r ? r.replace(/\/$/, '') + '/' + x : String(x), '')), exists: F('exists', (P2, a) => P2.h.fs.existe(chemin(P2, a[0]))), isfile: F('isfile', (P2, a) => P2.h.fs.existe(chemin(P2, a[0])) && !P2.h.fs.estDossier(chemin(P2, a[0]))), isdir: F('isdir', (P2, a) => P2.h.fs.estDossier(chemin(P2, a[0]))),
    basename: F('basename', (P2, a) => String(a[0]).split('/').pop()), dirname: F('dirname', (P2, a) => { const s = String(a[0]), i = s.lastIndexOf('/'); return i < 0 ? '' : i === 0 ? '/' : s.slice(0, i); }), abspath: F('abspath', (P2, a) => chemin(P2, a[0])), getsize: F('getsize', (P2, a) => { const c = chemin(P2, a[0]); if (!P2.h.fs.existe(c)) errOS(P2, 'FileNotFoundError', 2, 'No such file or directory', { filename: a[0] }); return P2.h.fs.taille(c); }),
    splitext: F('splitext', (P2, a) => { const s = String(a[0]), m = s.match(/^(.*?)(\.[^./]*)?$/); return new Tup([m[1], m[2] || '']); }), sep: '/' }, '/usr/lib/python3.13/posixpath.py');
  MODULES.os = P => { const env = new Dict(); for (const [k, v] of Object.entries(P.x.sh.env)) if (/^[A-Z_]+$/.test(k)) dSet(env, P, k, v);
    return mod('os', { name: 'posix', sep: '/', linesep: '\n', environ: env, path: osPath(P), getpid: F('getpid', P2 => P2.x.p.pid), getppid: F('getppid', P2 => P2.x.p.ppid || 1), getcwd: F('getcwd', P2 => P2.x.sh.cwd), getlogin: F('getlogin', P2 => P2.x.sh.user), getuid: F('getuid', P2 => P2.x.p.uid === 'root' ? 0 : 1000),
      getenv: F('getenv', (P2, a) => { const v = P2.x.sh.env[a[0]]; return v === undefined ? (a[1] === undefined ? null : a[1]) : v; }), listdir: F('listdir', (P2, a) => { const c = chemin(P2, a[0] === undefined ? '.' : a[0]); if (!P2.h.fs.estDossier(c)) errOS(P2, 'FileNotFoundError', 2, 'No such file or directory', { filename: a[0] === undefined ? '.' : a[0] }); return P2.h.fs.lister(c); }),
      urandom: F('urandom', (P2, a) => new Bytes(Array.from({ length: entier(P2, a[0]) }, () => Math.floor(P2.sim.hasard() * 256)))), cpu_count: F('cpu_count', () => 2), remove: F('remove', (P2, a) => { const c = chemin(P2, a[0]); if (!P2.h.fs.existe(c)) errOS(P2, 'FileNotFoundError', 2, 'No such file or directory', { filename: a[0] }); P2.h.fs.supprimer(c); return null; }),
      mkdir: F('mkdir', (P2, a) => { const c = chemin(P2, a[0]); if (P2.h.fs.existe(c)) errOS(P2, 'FileExistsError' in EXC ? 'FileExistsError' : 'OSError', 17, 'File exists', { filename: a[0] }); P2.h.fs.dossiers(c); return null; }), system: F('system', P2 => { P2.x.err('(os.system n\'est pas simulé ici : lancez la commande dans le terminal)\n'); return 0; }), _exit: F('_exit', (P2, a) => lever(P2, 'SystemExit', a[0])) }); };

  /* ================= json ================= */
  const JSONErr = new Classe('JSONDecodeError', EXC.ValueError, {}, 'json.decoder');
  const jsonChaine = (s, ascii) => '"' + s.replace(/[\\"\x00-\x1f\x7f-\uffff]/g, c => { const k = c.charCodeAt(0); if (c === '\\') return '\\\\'; if (c === '"') return '\\"'; if (c === '\n') return '\\n'; if (c === '\r') return '\\r'; if (c === '\t') return '\\t'; if (c === '\b') return '\\b'; if (c === '\f') return '\\f'; if (k < 0x20 || (ascii && k > 0x7e)) return '\\u' + k.toString(16).padStart(4, '0'); return c; }) + '"';
  const dumps = (P, v, o, niv = 0) => { const ind = o.indent, nl = ind !== null && ind !== undefined, pad = nl ? '\n' + (typeof ind === 'string' ? ind : ' '.repeat(num(ind))).repeat(niv + 1) : '', fin = nl ? '\n' + (typeof ind === 'string' ? ind : ' '.repeat(num(ind))).repeat(niv) : '', [sep, dp] = o.separators || (nl ? [',', ': '] : [', ', ': ']);
    if (v === null || v === undefined) return 'null'; if (v === true) return 'true'; if (v === false) return 'false'; if (typeof v === 'number') return String(v); if (v instanceof Flt) return Number.isFinite(v.v) ? fFloat(v.v) : Number.isNaN(v.v) ? 'NaN' : v.v > 0 ? 'Infinity' : '-Infinity'; if (typeof v === 'string') return jsonChaine(v, o.ascii);
    if (Array.isArray(v) || v instanceof Tup) { const L = v.a || v; if (!L.length) return '[]'; return '[' + pad + L.map(x => dumps(P, x, o, niv + 1)).join(sep + pad) + fin + ']'; }
    if (v instanceof Dict) { let E = [...v.m.values()]; if (!E.length) return '{}'; E = E.map(([k, x]) => { if (typeof k !== 'string') { if (isInt(k) || k instanceof Flt || k === null) k = k === null ? 'null' : k === true ? 'true' : k === false ? 'false' : chaine(k); else lever(P, 'TypeError', `keys must be str, int, float, bool or None, not ${typeDe(k)}`); } return [k, x]; }); if (o.tri) E.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); return '{' + pad + E.map(([k, x]) => jsonChaine(k, o.ascii) + dp + dumps(P, x, o, niv + 1)).join(sep + pad) + fin + '}'; }
    lever(P, 'TypeError', `Object of type ${typeDe(v)} is not JSON serializable`); };
  const loads = (P, s) => { if (s instanceof Bytes) s = decoder(P, s.a); if (typeof s !== 'string') lever(P, 'TypeError', `the JSON object must be str, bytes or bytearray, not ${typeDe(s)}`); let i = 0;
    const err = (m, k = i) => { const av = s.slice(0, k), l = av.split('\n').length, c = k - av.lastIndexOf('\n'); const e = nouvelleExc(JSONErr, [`${m}: line ${l} column ${c} (char ${k})`]); throw new PyErr(e); };
    const ws = () => { while (/[ \t\n\r]/.test(s[i] || '')) i++; };
    const val = () => { ws(); const c = s[i];
      if (c === '{') { i++; const d = new Dict(); ws(); if (s[i] === '}') { i++; return d; } for (; ;) { ws(); if (s[i] !== '"') err('Expecting property name enclosed in double quotes'); const k = chn(); ws(); if (s[i] !== ':') err("Expecting ':' delimiter"); i++; dSet(d, P, k, val()); ws(); if (s[i] === ',') { i++; continue; } if (s[i] === '}') { i++; return d; } err("Expecting ',' delimiter"); } }
      if (c === '[') { i++; const L = []; ws(); if (s[i] === ']') { i++; return L; } for (; ;) { L.push(val()); ws(); if (s[i] === ',') { i++; continue; } if (s[i] === ']') { i++; return L; } err("Expecting ',' delimiter"); } }
      if (c === '"') return chn(); if (s.startsWith('true', i)) { i += 4; return true; } if (s.startsWith('false', i)) { i += 5; return false; } if (s.startsWith('null', i)) { i += 4; return null; } if (s.startsWith('NaN', i)) { i += 3; return new Flt(NaN); } if (s.startsWith('Infinity', i)) { i += 8; return new Flt(Infinity); }
      const m = s.slice(i).match(/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/); if (m && m[0] !== '-' && m[0]) { i += m[0].length; return m[2] || m[3] ? new Flt(parseFloat(m[0])) : parseInt(m[0], 10); } err('Expecting value'); };
    const chn = () => { const d = i; i++; let r = ''; for (; ;) { if (i >= s.length) err('Unterminated string starting at', d); const c = s[i]; if (c === '"') { i++; return r; } if (c === '\\') { const e = s[i + 1]; if (e === 'u') { r += String.fromCharCode(parseInt(s.slice(i + 2, i + 6), 16)); i += 6; continue; } r += { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '/': '/', '\\': '\\', '"': '"' }[e] ?? err('Invalid \\escape', i); i += 2; continue; } if (c < ' ') err('Invalid control character at', i); r += c; i++; } };
    const v = val(); ws(); if (i < s.length) err('Extra data'); return v; };
  const optsJson = kw => ({ indent: kw.indent, tri: vrai(kw.sort_keys), ascii: kw.ensure_ascii === undefined ? true : vrai(kw.ensure_ascii), separators: kw.separators ? (kw.separators.a || kw.separators) : null });
  MODULES.json = P => mod('json', { dumps: F('dumps', (P2, a, kw) => dumps(P2, a[0], optsJson(kw))), loads: F('loads', (P2, a) => loads(P2, a[0])), JSONDecodeError: JSONErr,
    dump: F('dump', function* (P2, a, kw, S) { const r = a[1].meth.write(P2, [dumps(P2, a[0], optsJson(kw))], {}, S, a[1]); return null; }), load: F('load', function* (P2, a, kw, S) { const t = a[0].meth.read(P2, [], {}, S, a[0]); return loads(P2, Y.estGen(t) ? yield* t : t); }) }, '/usr/lib/python3.13/json/__init__.py');

  /* ================= random, math, string, binascii, hashlib ================= */
  MODULES.random = P => { let h = () => P.sim.hasard(); const rnd = () => h();
    return mod('random', { random: F('random', () => new Flt(rnd())), seed: F('seed', (P2, a) => { h = U.rng(typeof a[0] === 'string' ? U.crc32(U.utf8(a[0])) : num(a[0] || 0)); return null; }),
      randint: F('randint', (P2, a) => { const x = entier(P2, a[0]), y = entier(P2, a[1]); if (y < x) lever(P2, 'ValueError', `empty range in randrange(${x}, ${y + 1})`); return x + Math.floor(rnd() * (y - x + 1)); }),
      randrange: F('randrange', (P2, a) => { const [x, y, s] = a.length === 1 ? [0, num(a[0]), 1] : [num(a[0]), num(a[1]), num(a[2] || 1)]; const n = Math.ceil((y - x) / s); if (n <= 0) lever(P2, 'ValueError', `empty range in randrange(${x}, ${y})`); return x + s * Math.floor(rnd() * n); }),
      choice: F('choice', (P2, a) => { const L = P2.liste(a[0]); if (!L.length) lever(P2, 'IndexError', 'Cannot choose from an empty sequence'); return L[Math.floor(rnd() * L.length)]; }),
      shuffle: F('shuffle', (P2, a) => { const L = a[0]; for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return null; }),
      sample: F('sample', (P2, a, kw) => { const L = P2.liste(a[0]), k = num(a[1] !== undefined ? a[1] : kw.k); if (k > L.length) lever(P2, 'ValueError', 'Sample larger than population or is negative'); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L.slice(0, k); }),
      uniform: F('uniform', (P2, a) => new Flt(num(a[0]) + rnd() * (num(a[1]) - num(a[0])))), getrandbits: F('getrandbits', (P2, a) => Math.floor(rnd() * 2 ** Math.min(52, num(a[0])))), randbytes: F('randbytes', (P2, a) => new Bytes(Array.from({ length: num(a[0]) }, () => Math.floor(rnd() * 256)))) }); };
  const fl = (n, f) => F(n, (P, a) => { for (const v of a) if (!isInt(v) && !(v instanceof Flt)) lever(P, 'TypeError', `must be real number, not ${typeDe(v)}`); return f(P, ...a.map(num)); });
  MODULES.math = () => mod('math', { pi: new Flt(Math.PI), e: new Flt(Math.E), inf: new Flt(Infinity), nan: new Flt(NaN), tau: new Flt(2 * Math.PI),
    sqrt: fl('sqrt', (P, x) => { if (x < 0) lever(P, 'ValueError', 'math domain error'); return new Flt(Math.sqrt(x)); }), floor: fl('floor', (P, x) => Math.floor(x)), ceil: fl('ceil', (P, x) => Math.ceil(x)), trunc: fl('trunc', (P, x) => Math.trunc(x)), fabs: fl('fabs', (P, x) => new Flt(Math.abs(x))),
    log: fl('log', (P, x, b) => { if (x <= 0) lever(P, 'ValueError', 'math domain error'); return new Flt(b ? Math.log(x) / Math.log(b) : Math.log(x)); }), log2: fl('log2', (P, x) => { if (x <= 0) lever(P, 'ValueError', 'math domain error'); return new Flt(Math.log2(x)); }), log10: fl('log10', (P, x) => { if (x <= 0) lever(P, 'ValueError', 'math domain error'); return new Flt(Math.log10(x)); }),
    pow: fl('pow', (P, x, y) => new Flt(x ** y)), exp: fl('exp', (P, x) => new Flt(Math.exp(x))), sin: fl('sin', (P, x) => new Flt(Math.sin(x))), cos: fl('cos', (P, x) => new Flt(Math.cos(x))), gcd: fl('gcd', (P, x, y) => { x = Math.abs(x); y = Math.abs(y); while (y) [x, y] = [y, x % y]; return x; }),
    isclose: fl('isclose', (P, x, y) => Math.abs(x - y) <= 1e-9 * Math.max(Math.abs(x), Math.abs(y))), isnan: fl('isnan', (P, x) => Number.isNaN(x)), isinf: fl('isinf', (P, x) => !Number.isFinite(x) && !Number.isNaN(x)) }, null);
  MODULES.string = () => mod('string', { ascii_letters: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', ascii_lowercase: 'abcdefghijklmnopqrstuvwxyz', ascii_uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', hexdigits: '0123456789abcdefABCDEF', octdigits: '01234567', punctuation: '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~', whitespace: ' \t\n\r\x0b\x0c', printable: '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~ \t\n\r\x0b\x0c' });
  const binErr = new Classe('Error', EXC.ValueError, {}, 'binascii');
  MODULES.binascii = () => mod('binascii', { Error: binErr, hexlify: F('hexlify', (P, a) => new Bytes(U.utf8(Y.hexOctets(octetsDe(P, a[0]), a[1] instanceof Bytes ? U.text(a[1].a) : a[1])))), b2a_hex: F('b2a_hex', (P, a) => new Bytes(U.utf8(Y.hexOctets(octetsDe(P, a[0]))))),
    unhexlify: F('unhexlify', (P, a) => { const s = a[0] instanceof Bytes ? U.text(a[0].a) : String(a[0]); if (s.length % 2) throw new PyErr(nouvelleExc(binErr, ['Odd-length string'])); if (!/^[0-9a-fA-F]*$/.test(s)) throw new PyErr(nouvelleExc(binErr, ['Non-hexadecimal digit found'])); return new Bytes(Y.deHex(P, s)); }),
    crc32: F('crc32', (P, a) => U.crc32(octetsDe(P, a[0])) >>> 0) }, null);
  MODULES.base64 = () => mod('base64', { b64encode: F('b64encode', (P, a) => new Bytes(U.utf8(U.b64(octetsDe(P, a[0]))))), b64decode: F('b64decode', (P, a) => new Bytes(U.deb64(a[0] instanceof Bytes ? U.text(a[0].a) : a[0]))) });
  MODULES.hashlib = () => { const h = (nom, f, taille) => F(nom, (P, a) => { let b = a[0] ? octetsDe(P, a[0], 'Strings must be encoded before hashing') : new Uint8Array(0); const o = new Obj(`_hashlib.HASH`, {}, { name: nom, digest_size: taille }); o.meth = { update: (P2, x) => { b = U.concat(b, octetsDe(P2, x[0], 'Strings must be encoded before hashing')); return null; }, hexdigest: () => Y.hexOctets(f(b)), digest: () => new Bytes(f(b)) }; o.repr = () => `<${nom} _hashlib.HASH object @ 0x7f3a2b${(idDe(o) * 64).toString(16)}>`; return o; });
    return mod('hashlib', { sha1: h('sha1', b => RX.sha1(b), 20) }); };

  /* ================= ipaddress ================= */
  const ipErr = (P, s, q = 'address') => lever(P, 'ValueError', `${repr(s)} does not appear to be an IPv4 or IPv6 ${q}`);
  const v4 = (P, s) => { if (isInt(s)) { const n = num(s); if (n < 0 || n > 0xffffffff) ipErr(P, s); return n; } if (typeof s !== 'string' || !/^\d{1,3}(\.\d{1,3}){3}$/.test(s) || s.split('.').some(x => +x > 255 || (x.length > 1 && x[0] === '0'))) return null; return IP.n(s); };
  const adr4 = (P, n) => { const o = new Obj('IPv4Address', {}, { version: 4, max_prefixlen: 32 }); o.n = n; const s = IP.s(n); o.str = () => s; o.repr = () => `IPv4Address('${s}')`; o.int = () => n; o.cle = () => 'ip4:' + n; o.cmp = b => n - b.n;
    o.props = { packed: () => new Bytes(IP.bytes(s)), is_private: () => IP.isPrivate(s) || IP.isLoop(s) || IP.isLL(s) || /^(100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|0\.|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.)/.test(s), is_global: () => !(IP.isPrivate(s) || IP.isLoop(s) || IP.isLL(s) || /^(100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(s)), is_loopback: () => IP.isLoop(s), is_multicast: () => IP.isMulti(s), is_link_local: () => IP.isLL(s), is_unspecified: () => n === 0, is_reserved: () => n >= 0xf0000000, exploded: () => s, compressed: () => s, reverse_pointer: () => s.split('.').reverse().join('.') + '.in-addr.arpa' };
    o.op = { '+': (P2, a, b) => adr4(P2, n + entier(P2, b)), '-': (P2, a, b) => b instanceof Obj && b.type === 'IPv4Address' ? n - b.n : adr4(P2, n - entier(P2, b)) };
    o.meth = { __eq__: () => false }; Object.defineProperty(o.meth, '__eq__', { value: (a, b) => b instanceof Obj && b.n === n && b.type === o.type, enumerable: false }); return o; };
  const reseau4 = (P, s, strict = true, interf = false) => { let t = s; if (s instanceof Tup) t = `${IP.s(v4(P, s.a[0]))}/${s.a[1]}`; if (isInt(t)) t = IP.s(num(t)) + '/32'; if (typeof t !== 'string') ipErr(P, s, 'network'); const [a, m] = t.split('/'); const n = v4(P, a); if (n === null) ipErr(P, s, interf ? 'interface' : 'network');
    let p = m === undefined ? 32 : /^\d+$/.test(m) ? +m : IP.ok4(m) ? IP.prefix(m) : -1; if (p < 0 && IP.ok4(m)) { const hm = IP.prefix(IP.s(~IP.n(m) >>> 0)); if (hm >= 0) p = hm; } if (p < 0 || p > 32) lever(P, 'NetmaskValueError' in EXC ? 'NetmaskValueError' : 'ValueError', `'${m}' is not a valid netmask`);
    const mask = IP.maskN(p), net = (n & mask) >>> 0; if (strict && !interf && net !== n) lever(P, 'ValueError', `${t} has host bits set`); return { n, p, net, mask }; };
  const net4 = (P, net, p) => { const o = new Obj('IPv4Network', {}, { version: 4, prefixlen: p, max_prefixlen: 32 }); const mask = IP.maskN(p), tot = 2 ** (32 - p), bc = (net + tot - 1) >>> 0, txt = `${IP.s(net)}/${p}`; o.net = net; o.p = p;
    o.str = () => txt; o.repr = () => `IPv4Network('${txt}')`; o.cle = () => 'net4:' + txt; o.len = () => tot; o.cmp = b => net - b.net || p - b.p;
    o.props = { network_address: P2 => adr4(P2, net), broadcast_address: P2 => adr4(P2, bc), netmask: P2 => adr4(P2, mask), hostmask: P2 => adr4(P2, (~mask) >>> 0), num_addresses: () => tot, with_prefixlen: () => txt, with_netmask: () => `${IP.s(net)}/${IP.s(mask)}`, with_hostmask: () => `${IP.s(net)}/${IP.s((~mask) >>> 0)}`, is_private: P2 => adr4(P2, net).props.is_private() && adr4(P2, bc).props.is_private(), is_global: P2 => adr4(P2, net).props.is_global() };
    o.contient = (P2, v) => v instanceof Obj && v.type === 'IPv4Address' && v.n >= net && v.n <= bc;
    o.iter = P2 => { let i = 0; return { next: () => i < Math.min(tot, 65536) ? { value: adr4(P2, net + i++) } : { done: true } }; };
    o.getitem = (P2, i) => { let k = entier(P2, i); if (k < 0) k += tot; if (k < 0 || k >= tot) lever(P2, 'IndexError', 'address out of range'); return adr4(P2, net + k); };
    const hotes = P2 => { const L = []; if (p === 32) return [adr4(P2, net)]; const d = p === 31 ? 0 : 1, f = p === 31 ? tot : tot - 1; if (f - d > 65536) lever(P2, 'ValueError', 'trop d\'adresses pour ce simulateur : choisissez un réseau plus petit'); for (let i = d; i < f; i++) L.push(adr4(P2, net + i)); return L; };
    o.meth = { hosts: P2 => gen(hotes(P2), 'hosts'), subnets: (P2, a, kw) => { const np = kw.new_prefix !== undefined ? num(kw.new_prefix) : p + num(a[0] !== undefined ? a[0] : kw.prefixlen_diff !== undefined ? kw.prefixlen_diff : 1); if (np < p) lever(P2, 'ValueError', 'new prefix must be longer'); if (np > 32) lever(P2, 'ValueError', `prefix length diff ${np - p} is invalid for netblock ${txt}`); const L = []; const pas = 2 ** (32 - np); for (let i = 0; i < tot && L.length < 4096; i += pas) L.push(net4(P2, net + i, np)); return gen(L, 'subnets'); },
      supernet: (P2, a, kw) => { const np = kw.new_prefix !== undefined ? num(kw.new_prefix) : p - num(a[0] !== undefined ? a[0] : 1); if (np < 0) lever(P2, 'ValueError', 'new prefix must be shorter'); return net4(P2, (net & IP.maskN(np)) >>> 0, np); },
      overlaps: (P2, a) => a[0].net <= bc && net <= (a[0].net + 2 ** (32 - a[0].p) - 1), subnet_of: (P2, a) => net >= a[0].net && bc <= a[0].net + 2 ** (32 - a[0].p) - 1 && p >= a[0].p, supernet_of: (P2, a) => a[0].net >= net && a[0].net + 2 ** (32 - a[0].p) - 1 <= bc && a[0].p >= p, address_exclude: (P2, a) => gen([], 'address_exclude') };
    Object.defineProperty(o.meth, '__eq__', { value: (x, b) => b instanceof Obj && b.type === 'IPv4Network' && b.net === net && b.p === p, enumerable: false }); return o; };
  const interf4 = (P, n, p) => { const N = net4(P, (n & IP.maskN(p)) >>> 0, p), o = new Obj('IPv4Interface', {}, { version: 4 }), txt = `${IP.s(n)}/${p}`; o.str = () => txt; o.repr = () => `IPv4Interface('${txt}')`; o.cle = () => 'if4:' + txt;
    o.props = { ip: P2 => adr4(P2, n), network: () => N, netmask: P2 => adr4(P2, IP.maskN(p)), with_prefixlen: () => txt, with_netmask: () => `${IP.s(n)}/${IP.mask(p)}`, is_private: P2 => adr4(P2, n).props.is_private() }; o.d.network = N; return o; };
  MODULES.ipaddress = P => mod('ipaddress', {
    ip_address: F('ip_address', (P2, a) => { const n = v4(P2, a[0]); if (n !== null) return adr4(P2, n); if (typeof a[0] === 'string' && IP.ok6(a[0])) { const o = new Obj('IPv6Address', {}, { version: 6, max_prefixlen: 128 }); const s = IP.norm(a[0]); o.str = () => s; o.repr = () => `IPv6Address('${s}')`; o.cle = () => 'ip6:' + s; o.props = { is_link_local: () => IP.isLL(s), is_loopback: () => s === '::1', is_multicast: () => IP.isMulti(s), is_private: () => /^f[cd]/.test(s) || IP.isLL(s) || s === '::1' || s.startsWith('2001:db8'), packed: () => new Bytes(IP.bytes(s)), exploded: () => [...IP.bytes(s)].reduce((r, b, i) => r + (i && !(i % 2) ? ':' : '') + b.toString(16).padStart(2, '0'), '') }; return o; } ipErr(P2, a[0]); }),
    ip_network: F('ip_network', (P2, a, kw) => { const r = reseau4(P2, a[0], a[1] !== undefined ? vrai(a[1]) : kw.strict === undefined ? true : vrai(kw.strict)); return net4(P2, r.net, r.p); }),
    ip_interface: F('ip_interface', (P2, a) => { const r = reseau4(P2, a[0], false, true); return interf4(P2, r.n, r.p); }),
    IPv4Address: F('IPv4Address', (P2, a) => { const n = v4(P2, a[0]); if (n === null) lever(P2, 'AddressValueError' in EXC ? 'AddressValueError' : 'ValueError', `Expected 4 octets in ${repr(a[0])}`); return adr4(P2, n); }),
    IPv4Network: F('IPv4Network', (P2, a, kw) => { const r = reseau4(P2, a[0], a[1] !== undefined ? vrai(a[1]) : kw.strict === undefined ? true : vrai(kw.strict)); return net4(P2, r.net, r.p); }),
    IPv4Interface: F('IPv4Interface', (P2, a) => { const r = reseau4(P2, a[0], false, true); return interf4(P2, r.n, r.p); }),
    summarize_address_range: F('summarize_address_range', (P2, a) => { const L = []; let d = a[0].n; const f = a[1].n; while (d <= f) { let p = 32; while (p > 0 && (d & IP.maskN(p - 1)) >>> 0 === d && d + 2 ** (32 - p + 1) - 1 <= f) p--; L.push(net4(P2, d, p)); d += 2 ** (32 - p); } return gen(L, 'summarize_address_range'); }),
  });

  /* ================= fichiers : open() ================= */
  Y.ouvrir = (P, nom, mode, S) => {
    if (typeof nom !== 'string') lever(P, 'TypeError', `expected str, bytes or os.PathLike object, not ${typeDe(nom)}`); if (!/^[rwax]b?\+?$|^[rwax]\+?b?$|^[rwax]t$|^b[rwax]$/.test(mode)) lever(P, 'ValueError', `invalid mode: '${mode}'`);
    const fs = P.h.fs, ch = P.x.fichier(nom), bin = mode.includes('b'), m = mode.replace(/[bt+]/g, '');
    if (fs.estDossier(ch)) errOS(P, 'IsADirectoryError', 21, 'Is a directory', { filename: nom });
    let contenu = '';
    if (m === 'r') { const c = fs.lire(ch); if (c === null) errOS(P, 'FileNotFoundError', 2, 'No such file or directory', { filename: nom }); const nd = fs.noeud(ch); contenu = bin && nd && nd.bin ? c : bin ? String.fromCharCode(...U.utf8(c)) : c; }
    else { if (m === 'x' && fs.existe(ch)) errOS(P, 'FileExistsError' in EXC ? 'FileExistsError' : 'OSError', 17, 'File exists', { filename: nom }); if (m === 'a') contenu = fs.lire(ch) || ''; const e = fs.ecrire(ch, contenu, bin ? { bin: true } : undefined); if (e) errOS(P, e === 'Permission denied' ? 'PermissionError' : e === 'Is a directory' ? 'IsADirectoryError' : 'FileNotFoundError', e === 'Permission denied' ? 13 : e === 'Is a directory' ? 21 : 2, e, { filename: nom }); }
    let pos = m === 'a' ? contenu.length : 0, ferme = false;
    const o = new Obj(bin ? (m === 'r' ? '_io.BufferedReader' : '_io.BufferedWriter') : '_io.TextIOWrapper', {}, { name: nom, mode, closed: false }); o.repr = () => bin ? `<_io.${m === 'r' ? 'BufferedReader' : 'BufferedWriter'} name='${nom}'>` : `<_io.TextIOWrapper name='${nom}' mode='${mode}' encoding='UTF-8'>`;
    const ouvert = () => { if (ferme) lever(P, 'ValueError', 'I/O operation on closed file.'); }, lisible = () => { ouvert(); if (m !== 'r' && !mode.includes('+')) throw new PyErr(nouvelleExc(EXC.OSError, ['not readable'])); }, ecrivable = () => { ouvert(); if (m === 'r' && !mode.includes('+')) throw new PyErr(nouvelleExc(EXC.OSError, ['not writable'])); };
    const sortie = s => bin ? new Bytes([...s].map(c => c.charCodeAt(0) & 255)) : s;
    const ligne = () => { if (pos >= contenu.length) return null; const i = contenu.indexOf('\n', pos), f = i < 0 ? contenu.length : i + 1, l = contenu.slice(pos, f); pos = f; return l; };
    o.meth = {
      read: (P2, a) => { lisible(); const n = a[0] === undefined || a[0] === null || num(a[0]) < 0 ? Infinity : num(a[0]); const s = contenu.slice(pos, pos + n); pos += s.length; return sortie(s); },
      readline: () => { lisible(); const l = ligne(); return sortie(l === null ? '' : l); }, readlines: () => { lisible(); const L = []; for (let l = ligne(); l !== null; l = ligne()) L.push(sortie(l)); return L; },
      write: (P2, a) => { ecrivable(); const v = a[0]; let s; if (bin) s = String.fromCharCode(...octetsDe(P2, v)); else { if (typeof v !== 'string') lever(P2, 'TypeError', `write() argument must be str, not ${typeDe(v)}`); s = v; } contenu = contenu.slice(0, pos) + s + contenu.slice(pos + s.length); pos += s.length; fs.ecrire(ch, contenu, bin ? { bin: true } : undefined); return bin ? s.length : [...s].length; },
      writelines: (P2, a) => { for (const l of P2.liste(a[0])) o.meth.write(P2, [l]); return null; }, flush: () => null, seek: (P2, a) => { pos = num(a[0]); return pos; }, tell: () => pos, fileno: () => P.fd++,
      close: () => { ferme = true; o.d.closed = true; return null; }, __enter__: () => o, __exit__: () => { ferme = true; o.d.closed = true; return false; }, readable: () => m === 'r' || mode.includes('+'), writable: () => m !== 'r' || mode.includes('+'),
    };
    o.iter = () => { lisible(); return { next: () => { const l = ligne(); return l === null ? { done: true } : { value: sortie(l) }; } }; }; return o; };

  /* ================= python3 -m http.server ================= */
  const serveurHTTP = function* (P, x, args) {
    let port = 8000, ip = null; for (let i = 0; i < args.length; i++) { if (args[i] === '-b' || args[i] === '--bind') ip = args[++i]; else if (args[i] === '-d' || args[i] === '--directory') i++; else if (/^\d+$/.test(args[i])) port = +args[i]; }
    const h = x.h, dossier = x.sh.cwd, W = RX.web, aff = ip || '0.0.0.0';
    if (port < 1024 && x.p.uid !== 'root') { x.err(`Traceback (most recent call last):\n  File "<frozen runpy>", line 198, in _run_module_as_main\n  File "/usr/lib/python3.13/http/server.py", line 1314, in <module>\n    test(\nPermissionError: [Errno 13] Permission denied\n`); return 1; }
    const journal = (k, l, code, msg) => { const d = h.sim.date(), q = `${k.rip} - - [${z(d.getUTCDate())}/${MOIS[d.getUTCMonth()]}/${d.getUTCFullYear()} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}:${z(d.getUTCSeconds())}] ${l === null ? `code ${code}, message ${msg}` : `"${l}" ${code} -`}\n`; x.err(q); };
    const e = h.tcpEcouter(port, 'python3', k => { h.lancer('python3', function* () { const st = { b: '' }; for (; ;) { const q = yield* W.lireRequete(k, st); if (!q) { k.fermer(); return; }
      const url = decodeURIComponent(q.url.split('?')[0]), ch = RX.FS.abs(dossier, '.' + url), fs = h.fs; let r;
      if (!['GET', 'HEAD'].includes(q.m)) r = { code: 501, corps: `<!DOCTYPE HTML>\n<html lang="en">\n    <head>\n        <meta charset="utf-8">\n        <title>Error response</title>\n    </head>\n    <body>\n        <h1>Error response</h1>\n        <p>Error code: 501</p>\n        <p>Message: Unsupported method ('${q.m}').</p>\n        <p>Error code explanation: 501 - Server does not support this operation.</p>\n    </body>\n</html>\n`, type: 'text/html;charset=utf-8' };
      else if (fs.estDossier(ch)) { if (!url.endsWith('/')) r = { code: 301, corps: '', plus: `Location: ${url}/\r\n` }; else if (fs.lire(ch + '/index.html') !== null) r = { code: 200, corps: fs.lire(ch + '/index.html'), type: 'text/html' }; else { const L = fs.lister(ch).filter(f => !f.startsWith('.')); r = { code: 200, type: 'text/html; charset=utf-8', corps: `<!DOCTYPE HTML>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Directory listing for ${url}</title>\n</head>\n<body>\n<h1>Directory listing for ${url}</h1>\n<hr>\n<ul>\n${L.map(f => { const d = fs.estDossier(ch + '/' + f) ? '/' : ''; return `<li><a href="${encodeURIComponent(f)}${d}">${U.esc(f)}${d}</a></li>\n`; }).join('')}</ul>\n<hr>\n</body>\n</html>\n` }; } }
      else { const c = fs.lire(ch); if (c === null) r = { code: 404, corps: `<!DOCTYPE HTML>\n<html lang="en">\n    <head>\n        <meta charset="utf-8">\n        <title>Error response</title>\n    </head>\n    <body>\n        <h1>Error response</h1>\n        <p>Error code: 404</p>\n        <p>Message: File not found.</p>\n        <p>Error code explanation: 404 - Nothing matches the given URI.</p>\n    </body>\n</html>\n`, type: 'text/html;charset=utf-8' }; else { const ext = (ch.match(/\.([a-z0-9]+)$/i) || [])[1] || ''; r = { code: 200, corps: c, type: { html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', txt: 'text/plain', py: 'text/x-python', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml' }[ext] || 'application/octet-stream', modif: (fs.noeud(ch) || {}).d || 0 }; } }
      const n = U.utf8(r.corps || '').length, RS = { 200: 'OK', 301: 'Moved Permanently', 404: 'File not found', 501: `Unsupported method ('${q.m}')` };
      let tete = `HTTP/1.0 ${r.code} ${RS[r.code]}\r\nServer: SimpleHTTP/0.6 Python/3.13.5\r\nDate: ${h.sim.date().toUTCString()}\r\n`;
      if (r.code === 200) tete += `Content-type: ${r.type}\r\nContent-Length: ${n}\r\n${r.modif !== undefined ? `Last-Modified: ${new Date(h.sim.date0 + r.modif).toUTCString()}\r\n` : ''}`; else if (r.code === 301) tete += `${r.plus}Content-Length: 0\r\n`; else tete += `Connection: close\r\nContent-Type: text/html;charset=utf-8\r\nContent-Length: ${n}\r\n`;
      h.noter(7, 'appli', `Le petit serveur web de Python reçoit « ${q.m} ${q.url} » de ${k.rip}.`, `${q.m} ${q.url} → ${r.code}`, { dir: 'up', prog: 'python3' });
      k.envoyer(tete + '\r\n' + (q.m === 'HEAD' ? '' : r.corps || ''), `python3 -m http.server répond ${r.code} ${RS[r.code]}.`, `HTTP/1.0 ${r.code}, ${n} octets`);
      if (r.code >= 400) journal(k, null, r.code, RS[r.code]); journal(k, `${q.m} ${q.url} ${q.ver}`, r.code); k.fermer(); return; } }); }, { ip, pid: x.p.pid });
    if (!e) { x.err(`Traceback (most recent call last):\n  File "<frozen runpy>", line 198, in _run_module_as_main\n  File "/usr/lib/python3.13/http/server.py", line 1314, in <module>\n    test(\nOSError: [Errno 98] Address already in use\n`); return 1; }
    x.out(`Serving HTTP on ${aff} port ${port} (http://${aff}:${port}/) ...\n`);
    const sh = x.sh.avant;
    try { yield r => { if (sh) sh.surInt = () => { x.out('\nKeyboard interrupt received, exiting.\n'); r(); }; return () => { }; }; } finally { e.fermer(); if (sh) sh.surInt = null; }
    return 0; };

  /* ================= la commande python3 ================= */
  RX.python = function* (x, srcEntree) {
    const a = x.a.slice(1); let i = 0, mode = null, code = null, nomMod = null;
    if (srcEntree === undefined) while (i < a.length && a[i].startsWith('-') && a[i] !== '-') { const o = a[i];
      if (o === '-c') { if (a[i + 1] === undefined) { x.err('Argument expected for the -c option\nusage: python3 [option] ... [-c cmd | -m mod | file | -] [arg] ...\nTry `python -h\' for more information.\n'); return 2; } code = a[i + 1]; mode = 'c'; i += 2; break; }
      if (o === '-m') { nomMod = a[i + 1]; mode = 'm'; i += 2; break; }
      if (/^(-V|--version|-h|--help|-VV)$/.test(o)) return undefined;
      if (/^-[uBqIEsOS]+$/.test(o)) { i++; continue; } if (o === '-X' || o === '-W') { i += 2; continue; }
      x.err(`unknown option ${o}\nusage: python3 [option] ... [-c cmd | -m mod | file | -] [arg] ...\nTry \`python -h' for more information.\n`); return 2; }
    let src, fichier, argv, dossier = x.sh.cwd;
    if (srcEntree !== undefined) { src = srcEntree; fichier = '<stdin>'; argv = ['-']; }
    else if (mode === 'c') { src = code; fichier = '<string>'; argv = ['-c', ...a.slice(i)]; }
    else if (mode === 'm') { if (nomMod === 'http.server') return yield* serveurHTTP(null, x, a.slice(i)); if (nomMod === 'json.tool') { const t = yield* x.ent.tout(); const P0 = new Y.Interp(x); try { x.out(dumps(P0, loads(P0, t), { indent: 4, ascii: true }) + '\n'); return 0; } catch (e) { if (e instanceof PyErr) { x.err(chaine(e.inst) + '\n'); return 1; } throw e; } }
      if (!nomMod) { x.err('Argument expected for the -m option\n'); return 2; } x.err(`/usr/bin/python3: No module named ${nomMod}\n`); return 1; }
    else if (i >= a.length) { if (x.tty === false || x.sh.nonInteractif) return undefined; argv = ['']; fichier = '<stdin>'; }
    else { if (a[i] === '-') { src = yield* x.ent.tout(); fichier = '<stdin>'; argv = ['-', ...a.slice(i + 1)]; } else { fichier = x.fichier(a[i]); if (x.fs.estDossier(fichier)) { x.err(`/usr/bin/python3: can't find '__main__' module in '${a[i]}'\n`); return 1; } src = x.fs.lire(fichier); if (src === null) { x.err(`/usr/bin/python3: can't open file '${fichier}': [Errno 2] No such file or directory\n`); return 2; } argv = a.slice(i); dossier = fichier.replace(/\/[^/]*$/, '') || '/'; } }
    const P = new Y.Interp(x, { argv, dossier }); const sh = x.sh.avant; if (sh) sh.surInt = () => P.interrompre(); x.p.surInt = () => P.interrompre();
    x.p.apres.push(() => P.nettoyer());
    try { if (src === undefined) return yield* P.interactif(); return yield* P.programme(src, fichier); }
    finally { if (sh && sh.surInt) sh.surInt = null; P.nettoyer(); } };
  RX.py.dumps = dumps; RX.py.loads = loads; RX.py.pack = pack; RX.py.unpack = unpack;
})();

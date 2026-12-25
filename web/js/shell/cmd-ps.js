/* PowerShell, sur les machines Windows : la commande powershell change l'invite en « PS C:\…> », puis les cmdlets réseau
   (Get-NetAdapter, Get-NetIPConfiguration, Test-NetConnection, Resolve-DnsName…) lisent l'état réel de la machine simulée.
   Comme le vrai Windows, l'invite de commandes classique (cmd.exe) ne les connaît pas : « powershell Get-NetAdapter » les lance d'un coup. */
(function () {
  'use strict';
  const RX = globalThis.RX, W = RX.cmdWin, C = RX.cmd, U = RX.util, IP = RX.ip, K = RX.codec, att = RX.att;
  const reels = h => [...h.ifs.values()].filter(f => f.nom !== 'lo'), alias = (f, i) => i ? 'Ethernet ' + (i + 1) : 'Ethernet', DESC = 'Intel(R) Ethernet Connection (7) I219-V';
  const cartes = h => reels(h).map((f, i) => ({ f, i, alias: alias(f, i), idx: i + 4 }));
  const params = a => { const o = {}, r = []; for (let i = 1; i < a.length; i++) { if (/^-\w/.test(a[i])) { const k = a[i].slice(1).toLowerCase(); o[k] = a[i + 1] && !/^-\w/.test(a[i + 1]) ? a[++i] : true; } else r.push(a[i]); } return { o, r }; };
  const exDe = (x, nom) => ({ k: 'ligne', prog: nom, cmd: x.a.join(' '), node: x.h.id, win: true });
  const fam = o => { const v = String(o.addressfamily || '').toLowerCase(); return v === 'ipv4' ? 4 : v === 'ipv6' ? 6 : 0; };
  const tableau = (x, ex, cols, lignes) => { x.ln('', ex); x.ln(cols.map(([t, w, d]) => d ? U.padL(t, w) : U.pad(t, w)).join(' ').trimEnd(), ex); x.ln(cols.map(([t, w, d]) => d ? U.padL('-'.repeat(t.length), w) : U.pad('-'.repeat(t.length), w)).join(' ').trimEnd(), ex); for (const l of lignes) x.ln(l.map((v, i) => cols[i][2] ? U.padL(v, cols[i][1]) : U.pad(v, cols[i][1])).join(' ').trimEnd(), ex); x.ln('', ex); };
  const liste = (x, ex, paires) => { const w = Math.max(...paires.map(p => p[0].length)); x.ln('', ex); for (const [k, v] of paires) x.ln(`${U.pad(k, w)} : ${v}`.trimEnd(), ex); x.ln('', ex); };
  const enPS = x => x.ps || (x.sh && x.sh.ps);
  /* Une cmdlet tapée dans cmd.exe : le vrai Windows ne la connaît pas. */
  const cmdlet = (nom, f) => { const g = function* (x) { if (!enPS(x)) { x.ln(`'${x.a[0]}' n'est pas reconnu en tant que commande interne\nou externe, un programme exécutable ou un fichier de commandes.\n(C'est une commande PowerShell : tapez d'abord powershell, ou bien « powershell ${x.a.join(' ')} ».)`, exDe(x, nom)); return 1; } const r = f(x, exDe(x, nom)); return r && r.next ? yield* r : r; }; W[nom] = g; return g; };

  W.powershell = W.pwsh = function* (x) {
    let a = x.a.slice(1); if (/^-(c|command)$/i.test(a[0] || '')) a = a.slice(1); if (/^-(noprofile|nologo)$/i.test(a[0] || '')) a = a.slice(1);
    if (a.length) { const fn = W[a[0].toLowerCase()]; if (!fn) { x.ln(`${a[0]} : Le terme « ${a[0]} » n'est pas reconnu comme nom d'applet de commande, fonction, fichier de script ou programme exécutable.`); return 1; } const r = fn(Object.assign({}, x, { a, ps: true })); return r && r.next ? yield* r : r; }
    if (x.sh) x.sh.ps = true; x.ln('Windows PowerShell\nCopyright (C) Microsoft Corporation. Tous droits réservés.\n\nInstallez la dernière version de PowerShell pour de nouvelles fonctionnalités et améliorations ! https://aka.ms/PSWindows\n', exDe(x, 'powershell')); return 0;
  };
  W['get-help'] = x => C.man(x);
  const sortie = W.exit; W.exit = x => { if (x.sh && x.sh.ps) { x.sh.ps = false; return 0; } return sortie(x); };

  cmdlet('get-netadapter', (x, ex) => { const h = x.h; tableau(x, ex, [['Name', 25], ['InterfaceDescription', 39], ['ifIndex', 7, 1], ['Status', 12], ['MacAddress', 22], ['LinkSpeed', 9, 1]], cartes(h).map(c => { const ok = c.f.up && h.lienOk(c.f), d = c.f.lien && c.f.lien.debit || 1000; return [c.alias, DESC, c.idx, !c.f.up ? 'Disabled' : ok ? 'Up' : 'Disconnected', RX.mac.win(c.f.mac), ok ? (d >= 1000 ? d / 1000 + ' Gbps' : d + ' Mbps') : '0 bps']; })); return 0; });
  cmdlet('get-netadapterstatistics', (x, ex) => { tableau(x, ex, [['Name', 25], ['ReceivedBytes', 13, 1], ['ReceivedUnicastPackets', 22, 1], ['SentBytes', 12, 1], ['SentUnicastPackets', 18, 1]], cartes(x.h).map(c => [c.alias, c.f.rxo || 0, c.f.rx || 0, c.f.txo || 0, c.f.tx || 0])); return 0; });

  cmdlet('get-netipconfiguration', (x, ex) => { const h = x.h, dns = RX.serveursDNS(h), d4 = h.rt.find(r => r.p === 0 && IP.v(r.dst) === 4 && r.via), d6 = h.rt.find(r => r.p === 0 && IP.v(r.dst) === 6 && r.via);
    for (const c of cartes(h)) { const ok = c.f.up && h.lienOk(c.f), v4 = c.f.addrs.filter(a => IP.v(a.ip) === 4), v6 = c.f.addrs.filter(a => IP.v(a.ip) === 6 && !IP.isLL(a.ip)); liste(x, ex, [['InterfaceAlias', c.alias], ['InterfaceIndex', String(c.idx)], ['InterfaceDescription', DESC], ['NetProfile.Name', ok ? 'Réseau' : ''], ...(v6.length ? [['IPv6Address', v6.map(a => a.ip).join(', ')]] : []), ['IPv4Address', ok ? v4.map(a => a.ip).join(', ') : ''], ['IPv6DefaultGateway', d6 && d6.dev === c.f.nom ? d6.via : ''], ['IPv4DefaultGateway', d4 && d4.dev === c.f.nom ? d4.via : ''], ['DNSServer', ok ? dns.join(', ') : ''], ...(ok ? [] : [['NetAdapter.Status', 'Disconnected']])]); } return 0; });
  W.gip = W['get-netipconfiguration'];

  cmdlet('get-netipaddress', (x, ex) => { const { o } = params(x.a), v = fam(o), h = x.h; for (const c of cartes(h)) for (const a of c.f.addrs) { if (v && IP.v(a.ip) !== v) continue; const dh = !!(h.bail && h.bail[c.f.nom]) && IP.v(a.ip) === 4, ll = IP.isLL(a.ip); liste(x, ex, [['IPAddress', a.ip], ['InterfaceIndex', String(c.idx)], ['InterfaceAlias', c.alias], ['AddressFamily', IP.v(a.ip) === 4 ? 'IPv4' : 'IPv6'], ['Type', 'Unicast'], ['PrefixLength', String(a.p)], ['PrefixOrigin', ll ? 'WellKnown' : dh ? 'Dhcp' : IP.v(a.ip) === 6 && a.dyn ? 'RouterAdvertisement' : 'Manual'], ['SuffixOrigin', ll ? 'Link' : dh ? 'Dhcp' : IP.v(a.ip) === 6 && a.dyn ? 'Random' : 'Manual'], ['AddressState', 'Preferred'], ['ValidLifetime', dh ? '23:59:12' : 'Infinite ([TimeSpan]::MaxValue)'], ['PreferredLifetime', dh ? '23:59:12' : 'Infinite ([TimeSpan]::MaxValue)'], ['SkipAsSource', 'False'], ['PolicyStore', 'ActiveStore']]); } return 0; });

  cmdlet('get-netroute', (x, ex) => { const { o } = params(x.a), v = fam(o), h = x.h, C2 = cartes(h), idx = d => (C2.find(c => c.f.nom === d) || { idx: 1 }).idx, L = []; for (const r of h.rt) { if (v && IP.v(r.dst) !== v) continue; if (r.dev === 'lo') continue; L.push([idx(r.dev), `${r.dst}/${r.p}`, r.via || (IP.v(r.dst) === 6 ? '::' : '0.0.0.0'), r.via ? 0 : 256, 25, 'ActiveStore']); } tableau(x, ex, [['ifIndex', 7], ['DestinationPrefix', 30], ['NextHop', 26], ['RouteMetric', 11, 1], ['ifMetric', 8], ['PolicyStore', 11]], L); return 0; });

  cmdlet('get-netneighbor', (x, ex) => { const { o } = params(x.a), v = fam(o), h = x.h, C2 = cartes(h), L = []; for (const [ip, e] of h.voisins) { if (v && IP.v(ip) !== v) continue; const c = C2.find(c => c.f.nom === e.dev); L.push([c ? c.idx : 1, ip, e.mac ? RX.mac.win(e.mac) : '00-00-00-00-00-00', e.etat === 'PERMANENT' ? 'Permanent' : e.etat === 'INCOMPLETE' ? 'Incomplete' : x.sim.now - e.t > 30000 ? 'Stale' : 'Reachable', 'ActiveStore']); } tableau(x, ex, [['ifIndex', 7], ['IPAddress', 30], ['LinkLayerAddress', 21], ['State', 11], ['PolicyStore', 11]], L); return 0; });

  cmdlet('get-dnsclientserveraddress', (x, ex) => { const dns = RX.serveursDNS(x.h); tableau(x, ex, [['InterfaceAlias', 28], ['InterfaceIndex', 14, 1], ['AddressFamily', 13], ['ServerAddresses', 15]], cartes(x.h).map(c => [c.alias, c.idx, 'IPv4', `{${dns.join(', ')}}`])); return 0; });
  cmdlet('clear-dnsclientcache', x => { if (x.h.cacheDNS) x.h.cacheDNS.clear(); return 0; });

  cmdlet('get-nettcpconnection', (x, ex) => { const { o } = params(x.a), et = { LISTEN: 'Listen', ESTABLISHED: 'Established', TIME_WAIT: 'TimeWait', SYN_SENT: 'SynSent', SYN_RECV: 'SynReceived', FIN_WAIT1: 'FinWait1', FIN_WAIT2: 'FinWait2', CLOSE_WAIT: 'CloseWait', LAST_ACK: 'LastAck', CLOSING: 'Closing' }, L = RX.prises(x.h).filter(s => s.pr === 'tcp').map(s => [s.l === '0.0.0.0' ? '0.0.0.0' : s.l, s.lp, s.r, s.rp === '*' ? 0 : s.rp, et[s.et] || s.et, s.et === 'LISTEN' ? '' : 'Internet', s.pid || (s.prog === 'System' ? 4 : s.prog ? 1000 + s.lp % 4000 : 4)]).filter(l => !o.state || l[4].toLowerCase() === String(o.state).toLowerCase()); tableau(x, ex, [['LocalAddress', 20], ['LocalPort', 9, 1], ['RemoteAddress', 20], ['RemotePort', 10, 1], ['State', 11], ['AppliedSetting', 14], ['OwningProcess', 13, 1]], L); return 0; });

  /* Test-NetConnection : un ping, ou une connexion TCP sur un port, ou le chemin. */
  const capter = function* (fn, x, a) { const L = []; yield* fn(Object.assign({}, x, { a, ln: s => L.push(String(s)), out: s => L.push(String(s)), err: s => L.push(String(s)) })); return L.join('\n'); };
  W.tnc = cmdlet('test-netconnection', function* (x, ex) {
    const { o, r } = params(x.a), h = x.h, cible = r[0] || o.computername || 'internetbeacon.msedge.net', port = +(o.port || ({ http: 80, rdp: 3389, smb: 445, winrm: 5985 })[String(o.commontcpport || '').toLowerCase()] || 0);
    const n = yield* RX.nomVersIP(h, cible, 4, 'Test-NetConnection'); if (n.err) { x.ln(`AVERTISSEMENT : Name resolution of ${cible} failed`, ex); liste(x, ex, [['ComputerName', cible], ['RemoteAddress', ''], ['InterfaceAlias', ''], ['SourceAddress', ''], ['PingSucceeded', 'False']]); return 1; }
    const ip = n.ip, rt = h.route(ip), c0 = cartes(h).find(c => rt && c.f.nom === rt.dev), src = rt ? rt.src || h.ipDe(rt.dev) : '', base = [['ComputerName', cible], ['RemoteAddress', ip]];
    if (port) { const c = h.tcpConnecter(ip, port, 'powershell'); let ok = false; try { ok = yield att.max(x.sim, 5000, c.etablie()); } finally { if (ok) c.fermer(); else if (c.etat === 'SYN_SENT') c.couper(); } if (!ok) x.ln(`AVERTISSEMENT : TCP connect to (${ip} : ${port}) failed`, ex); liste(x, ex, [...base, ['RemotePort', String(port)], ['InterfaceAlias', c0 ? c0.alias : ''], ['SourceAddress', src], ['TcpTestSucceeded', ok ? 'True' : 'False']]); return ok ? 0 : 1; }
    const t = yield* capter(W.ping, x, ['ping', '-n', '1', ip]), m = t.match(/temps(?:=(\d+)|<1) ?ms/), ok = !!m;
    if (!ok) x.ln(`AVERTISSEMENT : Ping to ${ip} failed with status: TimedOut`, ex);
    const L = [...base, ['InterfaceAlias', c0 ? c0.alias : ''], ['SourceAddress', src], ['PingSucceeded', ok ? 'True' : 'False'], ['PingReplyDetails (RTT)', ok ? `${m[1] || 0} ms` : '0 ms']];
    if (o.traceroute) { const tr = yield* capter(W.tracert, x, ['tracert', '-d', ip]), sauts = [...tr.matchAll(/^\s*\d+\s+.*?(\d+\.\d+\.\d+\.\d+|\*)\s*$/gm)].map(z => z[1] === '*' ? '0.0.0.0' : z[1]); L.push(['TraceRoute', sauts.join('\n' + ' '.repeat(25))]); }
    liste(x, ex, L); return ok ? 0 : 1;
  });

  W['resolve-dnsname'] = cmdlet('resolve-dnsname', function* (x, ex) {
    const { o, r } = params(x.a), h = x.h, nom = r[0] || o.name; if (!nom) { x.ln('Resolve-DnsName : Impossible de lier l\'argument au paramètre « Name », car il a la valeur Null.', ex); return 1; }
    const type = String(o.type || 'A').toUpperCase(), srv = o.server || RX.serveursDNS(h)[0]; if (!srv) { x.ln(`Resolve-DnsName : ${nom} : Aucun serveur DNS configuré`, ex); return 1; }
    const q = yield* RX.requeteDNS(h, srv, nom.replace(/\.?$/, '.'), type, { prog: 'Resolve-DnsName' }); if (q.err) { x.ln(`Resolve-DnsName : ${nom} : Expiration du délai d'attente de l'opération`, ex); return 1; } if (q.rcode === 3) { x.ln(`Resolve-DnsName : ${nom} : Nom DNS inexistant`, ex); return 1; }
    const D = K.dns, sans = s => String(s).replace(/\.$/, ''), col = { A: 'IPAddress', AAAA: 'IPAddress', MX: 'NameExchange', CNAME: 'NameHost', NS: 'NameHost', PTR: 'NameHost', TXT: 'Strings' }[type] || 'Data';
    const L = [...q.an, ...(q.an.length ? [] : q.ns)].map(z => { const t = sans(D.texte(z)), mx = z.type === 'MX' && t.match(/^(\d+) (.+)$/); return [sans(z.name), z.type, z.ttl, q.an.includes(z) ? 'Answer' : 'Authority', mx ? mx[2] : t, ...(type === 'MX' ? [mx ? mx[1] : ''] : [])]; });
    tableau(x, ex, [['Name', 30], ['Type', 5], ['TTL', 5], ['Section', 10], [col, type === 'MX' ? 16 : 20], ...(type === 'MX' ? [['Preference', 10, 1]] : [])], L); return 0;
  });
})();

/* Automatiser : Ansible (inventaire, playbooks, modules envoyés par SSH), l'API RESTCONF d'un routeur,
   et deux petits services que l'on déploie partout (chrony, prometheus-node-exporter).
   Ansible n'a rien de magique ici non plus : pour chaque machine, une vraie connexion SSH (une seule, gardée
   ouverte comme avec ControlPersist), et pour chaque tâche un « module » envoyé dans le tunnel et exécuté par
   python3 sur la machine, qui répond en JSON. */
(() => {
  const RX = globalThis.RX, C = RX.cmd, S = RX.SERVICES, U = RX.util, att = RX.att;
  RX.PAQUETS = RX.PAQUETS || {};

  /* ---------- SHA-1 (les sommes de contrôle qu'affiche Ansible) ---------- */
  const sha1 = txt => { const m = U.utf8(txt), l = m.length, n = ((l + 9 + 63) >> 6) << 6, b = new Uint8Array(n); b.set(m); b[l] = 0x80; const dv = new DataView(b.buffer); dv.setUint32(n - 4, l * 8); dv.setUint32(n - 8, Math.floor(l / 0x20000000));
    let [a0, b0, c0, d0, e0] = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0]; const w = new Uint32Array(80), r = (x, k) => (x << k) | (x >>> (32 - k));
    for (let o = 0; o < n; o += 64) { for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4); for (let i = 16; i < 80; i++) w[i] = r(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
      let [A, B, Cc, D, E] = [a0, b0, c0, d0, e0];
      for (let i = 0; i < 80; i++) { const f = i < 20 ? (B & Cc) | (~B & D) : i < 40 ? B ^ Cc ^ D : i < 60 ? (B & Cc) | (B & D) | (Cc & D) : B ^ Cc ^ D, k = i < 20 ? 0x5A827999 : i < 40 ? 0x6ED9EBA1 : i < 60 ? 0x8F1BBCDC : 0xCA62C1D6, t = (r(A, 5) + f + E + k + w[i]) >>> 0; E = D; D = Cc; Cc = r(B, 30) >>> 0; B = A; A = t; }
      a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + Cc) >>> 0; d0 = (d0 + D) >>> 0; e0 = (e0 + E) >>> 0; }
    return [a0, b0, c0, d0, e0].map(v => v.toString(16).padStart(8, '0')).join(''); };
  RX.sha1 = sha1;

  /* ---------- YAML : ce qu'utilisent les playbooks et les inventaires ---------- */
  class ErrYaml extends Error { constructor(msg, n, col) { super(msg); this.n = n; this.col = col; } }
  const LIGNE = new WeakMap(); /* objet ou liste → numéro de la ligne où il commence (pour les messages d'erreur) */
  const scalaire = s => { if (s === '' || s === '~' || /^null$/i.test(s)) return null; if (/^(true|yes|on)$/i.test(s)) return true; if (/^(false|no|off)$/i.test(s)) return false; if (/^[-+]?(0|[1-9]\d*)$/.test(s)) return +s; if (/^[-+]?\d*\.\d+$/.test(s)) return +s; return s; };
  const yaml = src => {
    const brut = String(src).replace(/\r/g, '').split('\n'), N = brut.length;
    const sansCom = l => { let q = null; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === q) q = null; continue; } if ((c === '"' || c === "'") && (i === 0 || /[\s[{,]/.test(l[i - 1]))) q = c; else if (c === '#' && (i === 0 || /\s/.test(l[i - 1]))) return l.slice(0, i).replace(/\s+$/, ''); } return l.replace(/\s+$/, ''); };
    const T = brut.map(sansCom);
    for (let i = 0; i < N; i++) { const m = brut[i].match(/^( *)\t/); if (m && T[i].trim()) throw new ErrYaml("found character '\\t' that cannot start any token", i + 1, m[1].length + 1); }
    const vide = i => !T[i].trim() || /^(---|\.\.\.)$/.test(T[i].trim()) || /^%/.test(T[i]), ind = i => T[i].match(/^ */)[0].length, saute = i => { while (i < N && vide(i)) i++; return i; }, tiret = t => /^-( |$)/.test(t);
    const deuxPoints = t => { let q = null, p = 0; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === q) q = null; continue; } if ((c === '"' || c === "'") && (i === 0 || /[\s[{,]/.test(t[i - 1]))) { q = c; continue; } if (c === '[' || c === '{') p++; else if (c === ']' || c === '}') p--; else if (c === ':' && !p && (i + 1 === t.length || t[i + 1] === ' ')) return i; } return -1; };
    const cite = (t, p, i, col) => { const q = t[p]; let s = ''; p++; for (; p < t.length; p++) { const c = t[p]; if (q === "'" && c === "'") { if (t[p + 1] === "'") { s += "'"; p++; continue; } return [s, p + 1]; } if (q === '"' && c === '\\') { const e = t[++p]; s += { n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/', r: '\r', '0': '\0' }[e] ?? (e === 'u' ? String.fromCharCode(parseInt(t.slice(p + 1, p + 5), 16)) : e); if (e === 'u') p += 4; continue; } if (q === '"' && c === '"') return [s, p + 1]; s += c; } throw new ErrYaml('found unexpected end of stream', i + 1, col + t.length + 1); };
    const flux = (t, p, i, col) => { const ouvre = t[p], ferme = ouvre === '[' ? ']' : '}', r = ouvre === '[' ? [] : {}; p++; const blanc = () => { while (t[p] === ' ') p++; };
      const elem = () => { blanc(); if (t[p] === '[' || t[p] === '{') { const q = flux(t, p, i, col); p = q[1]; return q[0]; } if (t[p] === '"' || t[p] === "'") { const q = cite(t, p, i, col); p = q[1]; return q[0]; } let s = ''; while (p < t.length && !/[,\]}]/.test(t[p]) && !(ouvre === '{' && t[p] === ':' && /[ ,}]/.test(t[p + 1] || ' '))) s += t[p++]; return scalaire(s.trim()); };
      for (; ;) { blanc(); if (t[p] === ferme) return [r, p + 1]; if (p >= t.length) throw new ErrYaml(`did not find expected ',' or '${ferme}'`, i + 1, col + p + 1);
        if (ouvre === '{') { const k = elem(); blanc(); let v = null; if (t[p] === ':') { p++; v = elem(); } r[String(k)] = v; } else r.push(elem());
        blanc(); if (t[p] === ',') { p++; continue; } if (t[p] === ferme) return [r, p + 1]; throw new ErrYaml(`did not find expected ',' or '${ferme}'`, i + 1, col + p + 1); } };
    const valeur = (t, i, c, col) => {
      const bs = t.match(/^([|>])([-+]?)$/);
      if (bs) { let j = i + 1, bi = null; const L = []; while (j < N) { const b = brut[j]; if (!b.trim()) { L.push(''); j++; continue; } const k = b.match(/^ */)[0].length; if (k <= c || (bi !== null && k < bi)) break; if (bi === null) bi = k; L.push(b.slice(bi)); j++; }
        let fin = 0; while (L.length && L[L.length - 1] === '') { L.pop(); fin++; }
        let s = bs[1] === '|' ? L.join('\n') : L.reduce((o, l) => l === '' ? o + '\n' : o && !o.endsWith('\n') ? o + ' ' + l : o + l, '');
        if (s) s += bs[2] === '-' ? '' : bs[2] === '+' ? '\n'.repeat(fin + 1) : '\n'; return [s, j]; }
      if (t[0] === '[' || t[0] === '{') { const r = flux(t, 0, i, col); if (t.slice(r[1]).trim()) throw new ErrYaml('did not find expected key', i + 1, col + r[1] + 1); return [r[0], i + 1]; }
      if (t[0] === '"' || t[0] === "'") { const r = cite(t, 0, i, col); if (t.slice(r[1]).trim()) throw new ErrYaml('did not find expected key', i + 1, col + r[1] + 1); return [r[0], i + 1]; }
      const k = deuxPoints(t); if (k >= 0) throw new ErrYaml('mapping values are not allowed in this context', i + 1, col + k + 1);
      let s = t, j = i + 1; for (let q = saute(j); q < N && ind(q) > c; q = saute(q + 1)) { const u = T[q].trim(); if (deuxPoints(u) >= 0) throw new ErrYaml('mapping values are not allowed in this context', q + 1, ind(q) + deuxPoints(u) + 1); s += ' ' + u; j = q + 1; }
      return [scalaire(s), j];
    };
    const bloc = (i, min) => { i = saute(i); if (i >= N || ind(i) < min) return [null, i]; const c = ind(i); return tiret(T[i].trim()) ? seq(i, c) : map(i, c); };
    const seq = (i, c) => { const a = []; LIGNE.set(a, i + 1);
      for (i = saute(i); i < N && ind(i) === c && tiret(T[i].slice(c)); i = saute(i)) {
        const reste = T[i].slice(c + 1), t = reste.trim(), col = c + 1 + reste.match(/^ */)[0].length;
        if (!t) { const [v, j] = bloc(i + 1, c + 1); a.push(v); i = j; continue; }
        if (tiret(t) || (deuxPoints(t) >= 0 && !/^["'[{]/.test(t)) || (/^["']/.test(t) && deuxPoints(t) >= 0)) { T[i] = ' '.repeat(col) + t; const [v, j] = tiret(t) ? seq(i, col) : map(i, col); a.push(v); i = j; continue; }
        const [v, j] = valeur(t, i, c, col); a.push(v); i = j;
      }
      return [a, i]; };
    const map = (i, c) => { const o = {}; LIGNE.set(o, i + 1);
      for (i = saute(i); i < N && ind(i) === c; i = saute(i)) {
        const t = T[i].slice(c); if (tiret(t)) throw new ErrYaml('did not find expected key', i + 1, c + 1);
        const k = deuxPoints(t); if (k < 0) throw new ErrYaml("could not find expected ':'", i + 1, c + t.length + 1);
        const kb = t.slice(0, k).trim(), cle = /^["']/.test(kb) ? cite(kb, 0, i, c)[0] : String(scalaire(kb)), reste = t.slice(k + 1).trim();
        if (!reste) { const j = saute(i + 1); if (j < N && ind(j) > c) { const [v, j2] = bloc(j, c + 1); o[cle] = v; i = j2; } else if (j < N && ind(j) === c && tiret(T[j].slice(c))) { const [v, j2] = seq(j, c); o[cle] = v; i = j2; } else { o[cle] = null; i++; } }
        else { const [v, j] = valeur(reste, i, c, c + k + 2); o[cle] = v; i = j; }
        const j = saute(i); if (j < N && ind(j) > c) throw new ErrYaml(tiret(T[j].trim()) ? 'did not find expected key' : 'mapping values are not allowed in this context', j + 1, ind(j) + 1);
      }
      return [o, i]; };
    const [v, j] = bloc(0, 0), k = saute(j); if (k < N) throw new ErrYaml(tiret(T[k].trim()) ? 'did not find expected key' : "did not find expected '-' indicator", k + 1, ind(k) + 1);
    return v;
  };
  RX.yaml = yaml;

  /* ---------- JSON comme l'écrit Python (Ansible trie les clés) ---------- */
  const trie = v => Array.isArray(v) ? v.map(trie) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => (o[k] = trie(v[k]), o), {}) : v;
  const json4 = v => JSON.stringify(trie(v), null, 4), json1 = v => v === null || v === undefined ? 'null' : Array.isArray(v) ? '[' + v.map(json1).join(', ') + ']' : typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ': ' + json1(v[k])).join(', ') + '}' : JSON.stringify(v);

  /* ---------- Jinja, juste ce qu'il faut : {{ variable.attribut | filtre }} et les conditions de when ---------- */
  class Indefini extends Error { constructor(n) { super(`'${n}' is undefined`); this.nom = n; } }
  const jeton = s => { const T = [], re = /\s*(?:(\d+\.\d+|\d+)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|(==|!=|<=|>=|[<>|().,[\]~+-])|([A-Za-z_][\w]*))/y; let m; re.lastIndex = 0; while (re.lastIndex < s.length && (m = re.exec(s))) { if (m[1]) T.push({ n: +m[1] }); else if (m[2]) T.push({ s: m[2].slice(1, -1).replace(/\\(.)/g, '$1') }); else if (m[3]) T.push({ o: m[3] }); else T.push({ id: m[4] }); if (!s.slice(re.lastIndex).trim()) break; } return T; };
  const FILTRES = { default: (v, d = '') => v === undefined ? d : v, d: (v, d = '') => v === undefined ? d : v, upper: v => String(v).toUpperCase(), lower: v => String(v).toLowerCase(), join: (v, s = '') => [].concat(v).join(s), length: v => (v && v.length) || (v && typeof v === 'object' ? Object.keys(v).length : 0), count: v => (v || []).length, int: v => parseInt(v, 10) || 0, string: v => String(v), trim: v => String(v).trim(), first: v => v[0], last: v => v[v.length - 1], replace: (v, a, b) => String(v).split(a).join(b), bool: v => v === true || /^(yes|true|on|1)$/i.test(String(v)), sort: v => [...v].sort(), unique: v => [...new Set(v)], list: v => [].concat(v), to_json: v => JSON.stringify(v), to_nice_json: v => json4(v) };
  const evaluer = (s, V) => { const T = jeton(s); let p = 0; const vu = x => T[p] && (T[p].o === x || T[p].id === x), pris = x => { if (vu(x)) { p++; return true; } return false; };
    const prim = () => { const t = T[p++]; if (!t) throw new Error('unexpected end of template'); if (t.n !== undefined) return t.n; if (t.s !== undefined) return t.s; if (t.o === '(') { const v = ou(); pris(')'); return v; } if (t.o === '[') { const a = []; while (!pris(']')) { a.push(ou()); pris(','); } return a; } if (t.o === '-') return -prim();
      if (t.id === 'true' || t.id === 'True') return true; if (t.id === 'false' || t.id === 'False') return false; if (t.id === 'none' || t.id === 'None') return null;
      let v = Object.prototype.hasOwnProperty.call(V, t.id) ? V[t.id] : undefined, nom = t.id, ind = v === undefined;
      for (; ;) { if (pris('.')) { const k = T[p++].id; nom += '.' + k; if (v !== undefined && v !== null && typeof v === 'object' && k in v) v = v[k]; else { if (v !== undefined && !ind) ind = nom; v = undefined; } } else if (pris('[')) { const k = ou(); pris(']'); nom += `['${k}']`; v = v && typeof v === 'object' && k in v ? v[k] : undefined; } else break; }
      return v === undefined ? { __ind: typeof ind === 'string' ? ind : t.id } : v; };
    const def = v => v && typeof v === 'object' && v.__ind ? undefined : v, sur = v => { if (v && typeof v === 'object' && v.__ind) throw new Indefini(v.__ind); return v; };
    const filtre = () => { let v = prim(); while (pris('|')) { const f = T[p++].id, a = []; if (pris('(')) { while (!pris(')')) { a.push(sur(ou())); pris(','); } } if (!FILTRES[f]) throw new Error(`No filter named '${f}'.`); v = FILTRES[f](f === 'default' || f === 'd' ? def(v) : sur(v), ...a); } return v; };
    const test = () => { let v = filtre(); if (pris('is')) { const non = pris('not'), t = T[p++].id; const r = t === 'defined' ? def(v) !== undefined : t === 'undefined' ? def(v) === undefined : t === 'none' ? def(v) === null : !!def(v); return non ? !r : r; } return v; };
    const cmp = () => { let a = test(); for (; ;) { const o = T[p] && T[p].o; if (['==', '!=', '<', '>', '<=', '>='].includes(o)) { p++; const b = sur(test()); a = sur(a); a = o === '==' ? a == b : o === '!=' ? a != b : o === '<' ? a < b : o === '>' ? a > b : o === '<=' ? a <= b : a >= b; } else if (vu('in') || (vu('not') && T[p + 1] && T[p + 1].id === 'in')) { const non = pris('not'); p++; const b = sur(test()), r = Array.isArray(b) || typeof b === 'string' ? b.includes(sur(a)) : !!b && sur(a) in b; a = non ? !r : r; } else if (o === '~' || o === '+') { p++; const b = sur(test()); a = o === '~' ? String(sur(a)) + String(b) : sur(a) + b; } else return a; } };
    const non = () => pris('not') ? !sur(non()) : cmp(), et = () => { let a = non(); while (pris('and')) { const b = non(); a = sur(a) && sur(b); } return a; }, ou = () => { let a = et(); while (pris('or')) { const b = et(); a = sur(a) || sur(b); } return a; };
    return sur(ou()); };
  const templer = (v, V) => { if (typeof v === 'string') { const m = v.match(/^\s*\{\{\s*([\s\S]+?)\s*\}\}\s*$/); if (m && !/\}\}[\s\S]*\{\{/.test(v)) return evaluer(m[1], V); return v.replace(/\{\{\s*([\s\S]+?)\s*\}\}/g, (z, e) => { const r = evaluer(e, V); return r && typeof r === 'object' ? JSON.stringify(r) : String(r); }); } if (Array.isArray(v)) return v.map(x => templer(x, V)); if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, templer(x, V)])); return v; };
  const condition = (c, V) => [].concat(c).every(e => typeof e === 'boolean' ? e : !!evaluer(String(e).replace(/^\s*\{\{|\}\}\s*$/g, ''), V));

  /* ---------- Les modules : ce qui tourne sur la machine gérée ---------- */
  const vrai = v => v === true || /^(yes|true|on|1)$/i.test(String(v));
  const lancerSur = function* (h, cmd, user = 'root') { let out = ''; const sh = new RX.Shell(h, { user, ecrit: s => { out += s; } }); sh.cwd = user === 'root' ? '/root' : '/home/' + user; const p = sh.lancer(cmd, { discret: true }); let rc = +sh.env['?'] || 0; if (p) { const r = yield p.attendre(); rc = typeof r === 'number' ? r : +sh.env['?'] || 0; } return { rc, out: out.replace(/\x1b\[[\d;]*m/g, '') }; };
  const NOMS_PAQUETS = { 'openssh-server': 'ssh', 'node-exporter': 'prometheus-node-exporter' }, nomPaquet = n => NOMS_PAQUETS[n] || n;
  const installer = (h, n) => { h.installes.add(n); RX.PAQUETS[n](h); if (RX.SERVICES[n] && !RX.SERVICES[n].manuel) RX.demarrerService(h, n); };
  const octal = m => m === undefined || m === null ? null : typeof m === 'number' ? m.toString(8).padStart(4, '0') : String(m).padStart(4, '0');
  const horodate = h => { const d = h.sim.date(), z = n => String(n).padStart(2, '0'); return `${d.getUTCFullYear()}-${z(d.getUTCMonth() + 1)}-${z(d.getUTCDate())} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}:${z(d.getUTCSeconds())}.${String(Math.floor(h.sim.now * 1000) % 1000000).padStart(6, '0')}`; };
  const faits = h => { const nom = (h.fs.lire('/etc/hostname') || h.id).trim(), dr = h.rt.find(r => r.dst === '0.0.0.0' && r.p === 0), f = dr && h.ifs.get(dr.dev), a = f && f.addrs.find(x => RX.ip.v(x.ip) === 4), d = h.sim.date(), z = n => String(n).padStart(2, '0');
    return { ansible_hostname: nom, ansible_nodename: nom, ansible_fqdn: nom, ansible_distribution: 'Debian', ansible_distribution_release: 'trixie', ansible_distribution_major_version: '13', ansible_distribution_version: '13.2', ansible_os_family: 'Debian', ansible_system: 'Linux', ansible_kernel: '6.12.57+deb13-amd64', ansible_architecture: 'x86_64', ansible_processor_vcpus: 2, ansible_memtotal_mb: 1967, ansible_python_version: '3.13.5', ansible_service_mgr: 'systemd', ansible_interfaces: [...h.ifs.keys()], ansible_all_ipv4_addresses: [...h.ifs.values()].filter(g => g.nom !== 'lo').flatMap(g => g.addrs.filter(x => RX.ip.v(x.ip) === 4).map(x => x.ip)),
      ansible_default_ipv4: a ? { address: a.ip, prefix: String(a.p), network: RX.ip.net(a.ip, a.p), interface: dr.dev, gateway: dr.via, macaddress: f.mac, type: 'ether' } : {}, ansible_dns: { nameservers: ((h.fs.lire('/etc/resolv.conf') || '').match(/^nameserver\s+(\S+)/gm) || []).map(l => l.split(/\s+/)[1]) },
      ansible_date_time: { date: `${d.getUTCFullYear()}-${z(d.getUTCMonth() + 1)}-${z(d.getUTCDate())}`, time: `${z(d.getUTCHours())}:${z(d.getUTCMinutes())}:${z(d.getUTCSeconds())}`, epoch: String(Math.floor(d.getTime() / 1000)), tz: 'UTC' }, discovered_interpreter_python: '/usr/bin/python3' }; };
  const fichierInfo = (h, p, plus = {}) => { const nd = h.fs.noeud(p), c = h.fs.lire(p); return Object.assign({ path: p, dest: p, state: nd ? (nd.t === 'd' ? 'directory' : 'file') : 'absent', mode: nd ? nd.m || '0644' : undefined, owner: nd ? nd.o || 'root' : undefined, group: 'root', uid: 0, gid: 0, size: c === null ? 4096 : U.utf8(c).length }, plus); };
  const M = {};
  M.ping = function* (h, a) { return { changed: false, ping: a.data || 'pong' }; };
  M.setup = function* (h, a) { const f = faits(h); if (a.filter) { const re = new RegExp('^' + String([].concat(a.filter)[0]).replace(/\*/g, '.*') + '$'); return { changed: false, ansible_facts: Object.fromEntries(Object.entries(f).filter(([k]) => re.test(k))) }; } return { changed: false, ansible_facts: f }; };
  const commande = shell => function* (h, a, ctx) { let cmd = a._raw_params || a.cmd || (a.argv && a.argv.join(' ')); if (!cmd) return { failed: true, changed: false, msg: 'no command given', rc: 256 };
    if (a.creates && h.fs.existe(a.creates)) return { changed: false, cmd: shell ? cmd : cmd.split(/\s+/), rc: 0, stdout: `skipped, since ${a.creates} exists`, stdout_lines: [`skipped, since ${a.creates} exists`], msg: `Did not run command since '${a.creates}' exists` };
    if (ctx.check) return { changed: false, skipped: true, msg: 'Command would have run if not in check mode' };
    if (!shell) cmd = (cmd.match(/'[^']*'|"[^"]*"|\S+/g) || []).map(w => /^['"]/.test(w) ? w : `'${w}'`).join(' '); /* le module command n'interprète rien : ni |, ni >, ni $ */
    const t0 = horodate(h), r = yield* lancerSur(h, cmd, ctx.user), out = r.out.replace(/\n$/, ''), t1 = horodate(h);
    const res = { changed: true, cmd: shell ? a._raw_params || a.cmd : (a._raw_params || a.cmd).split(/\s+/), rc: r.rc, stdout: out, stdout_lines: out ? out.split('\n') : [], stderr: '', stderr_lines: [], start: t0, end: t1, delta: '0:00:00.00' + String(4000 + Math.floor(h.sim.hasard() * 5000)) }; if (r.rc) { res.failed = true; res.msg = 'non-zero return code'; } return res; };
  M.command = commande(false); M.shell = commande(true);
  M.apt = function* (h, a, ctx) { const noms = [].concat(a.name || a.pkg || a.package || []).flatMap(n => String(n).split(',')).map(s => s.trim()).filter(Boolean), etat = a.state || 'present';
    if (!noms.length) return vrai(a.update_cache) ? { changed: false, cache_updated: true, cache_update_time: Math.floor(h.sim.date().getTime() / 1000) } : { failed: true, changed: false, msg: 'one of the following is required: name, pkg, package, upgrade, update_cache, deb, autoremove, autoclean' };
    if (etat === 'absent') { const la = noms.filter(n => h.installes.has(nomPaquet(n))); if (!ctx.check) for (const n of la) { RX.arreterService(h, nomPaquet(n)); h.installes.delete(nomPaquet(n)); } return { changed: la.length > 0, stdout: la.length ? `Reading package lists...\nThe following packages will be REMOVED:\n  ${la.join(' ')}\n` : '', stderr: '' }; }
    const absent = noms.find(n => !RX.PAQUETS[nomPaquet(n)]); if (absent) return { failed: true, changed: false, msg: `No package matching '${absent}' is available` };
    const neufs = noms.filter(n => !h.installes.has(nomPaquet(n))); if (!ctx.check) for (const n of neufs) installer(h, nomPaquet(n));
    const plan = `The following NEW packages will be installed:\n  ${neufs.join(' ')}\n0 upgraded, ${neufs.length} newly installed, 0 to remove and 0 not upgraded.\n`;
    const r = { changed: neufs.length > 0, cache_updated: vrai(a.update_cache), cache_update_time: Math.floor(h.sim.date().getTime() / 1000), stdout: neufs.length ? `Reading package lists...\nBuilding dependency tree...\nReading state information...\n${plan}${neufs.map(n => `Setting up ${n} ...`).join('\n')}\n` : '', stderr: '' }; if (ctx.diff && neufs.length) r.diff = { prepared: plan }; return r; };
  M.package = M.apt;
  M.copy = function* (h, a, ctx) { let dest = a.dest !== undefined && a.dest !== null ? String(a.dest) : ''; if (!dest) return { failed: true, changed: false, msg: 'missing required arguments: dest' };
    const contenu = a.content !== undefined && a.content !== null ? (typeof a.content === 'string' ? a.content : json4(a.content)) : a._contenu_src; if (contenu === undefined) return { failed: true, changed: false, msg: 'src (or content) is required' };
    if (dest.endsWith('/') || h.fs.estDossier(dest)) dest = dest.replace(/\/$/, '') + '/' + (a._nom_src || 'fichier');
    const parent = dest.replace(/\/[^/]*$/, '') || '/'; if (!h.fs.estDossier(parent)) return { failed: true, changed: false, checksum: sha1(contenu), msg: `Destination directory ${parent} does not exist` };
    const avant = h.fs.lire(dest), nd = h.fs.noeud(dest), mode = octal(a.mode), change = avant !== contenu || (mode && nd && (nd.m || '0644') !== mode) || (a.owner && nd && (nd.o || 'root') !== a.owner);
    if (change && !ctx.check) { h.fs.ecrire(dest, contenu); const n2 = h.fs.noeud(dest); if (mode) n2.m = mode; if (a.owner) n2.o = a.owner; }
    const r = fichierInfo(h, dest, { changed: !!change, checksum: sha1(contenu), state: 'file' }); if (ctx.check && change) Object.assign(r, { size: U.utf8(contenu).length }); if (avant !== contenu) r.diff = [{ before: avant || '', after: contenu, before_header: dest, after_header: a._nom_src ? `/root/.ansible/tmp/ansible-local-${h.id}/${a._nom_src}` : 'dynamically generated' }]; return r; };
  M.lineinfile = function* (h, a, ctx) { const p = String(a.path || a.dest || ''), etat = a.state || 'present'; if (!p) return { failed: true, changed: false, msg: 'missing required arguments: path' };
    let avant = h.fs.lire(p); if (avant === null) { if (!vrai(a.create) || etat === 'absent') return etat === 'absent' ? { changed: false, found: 0, msg: '' } : { failed: true, changed: false, rc: 257, msg: `Destination ${p} does not exist !` }; avant = ''; }
    const L = avant.split('\n'); if (L[L.length - 1] === '') L.pop(); const re = a.regexp ? new RegExp(String(a.regexp).replace(/\(\?P</g, '(?<')) : null, ligne = a.line !== undefined && a.line !== null ? String(a.line) : null;
    let msg = '', apres = L.slice(), found = 0;
    if (etat === 'absent') { apres = L.filter(l => !(re ? re.test(l) : l === ligne)); found = L.length - apres.length; msg = found ? `${found} line(s) removed` : ''; }
    else { if (ligne === null) return { failed: true, changed: false, msg: 'line is required with state=present' }; let i = -1; if (re) L.forEach((l, k) => { if (re.test(l)) i = k; }); if (i < 0) i = L.lastIndexOf(ligne);
      if (i >= 0) { if (L[i] !== ligne) { apres[i] = ligne; msg = 'line replaced'; } } else if (a.insertbefore === 'BOF') { apres.unshift(ligne); msg = 'line added'; } else { apres.push(ligne); msg = 'line added'; } }
    const txt = apres.length ? apres.join('\n') + '\n' : '', change = txt !== (h.fs.lire(p) || ''); if (change && !ctx.check) h.fs.ecrire(p, txt);
    const r = { changed: change, msg, backup: '' }; if (etat === 'absent') r.found = found; if (change) r.diff = [{ before: h.fs.lire(p) === txt && !ctx.check ? avant : avant, after: txt, before_header: `${p} (content)`, after_header: `${p} (content)` }]; return r; };
  M.file = function* (h, a, ctx) { const p = String(a.path || a.dest || ''), nd = h.fs.noeud(p), etat = a.state || (nd ? (nd.t === 'd' ? 'directory' : 'file') : 'file'), mode = octal(a.mode); let change = false;
    if (etat === 'absent') { change = !!nd; if (change && !ctx.check) h.fs.supprimer(p); return { changed: change, path: p, state: 'absent' }; }
    if (etat === 'directory') { change = !nd || nd.t !== 'd'; if (nd && nd.t !== 'd') return { failed: true, changed: false, path: p, msg: `There was an issue creating ${p} as requested: [Errno 17] File exists: '${p}'` }; if (!ctx.check && change) h.fs.dossiers(p); }
    else if (etat === 'touch') { change = true; if (!ctx.check && !nd) h.fs.poser(p, ''); }
    else if (etat === 'file' && !nd) return { failed: true, changed: false, path: p, state: 'absent', msg: `file (${p}) is absent, cannot continue` };
    const n2 = h.fs.noeud(p); if (mode && n2 && (n2.m || '0644') !== mode) { change = true; if (!ctx.check) n2.m = mode; } if (a.owner && n2 && (n2.o || 'root') !== a.owner) { change = true; if (!ctx.check) n2.o = a.owner; }
    return fichierInfo(h, p, { changed: change }); };
  M.service = function* (h, a, ctx) { const n = String(a.name || '').replace(/\.service$/, ''); if (!n) return { failed: true, changed: false, msg: 'missing required arguments: name' };
    const s = RX.SERVICES[n]; if (!s || (!h.services.has(n) && !h.installes.has(n) && !(h.def && (h.def.services || []).includes(n)))) return { failed: true, changed: false, msg: `Could not find the requested service ${n}: host` };
    const actif = () => { const x = h.services.get(n); return !!(x && x.actif); }, avant = actif(); let change = false, act = null;
    if (a.state === 'started' && !avant) act = 'start'; else if (a.state === 'stopped' && avant) act = 'stop'; else if (a.state === 'restarted') act = 'restart'; else if (a.state === 'reloaded') act = avant ? 'reload' : 'start';
    if (act) { change = true; if (!ctx.check) { const r = yield* lancerSur(h, `systemctl ${act} ${n}`); if (r.rc) return { failed: true, changed: false, name: n, msg: `Unable to ${act} service ${n}: ${r.out.trim()}` }; } }
    if (a.enabled !== undefined && a.enabled !== null) { h.activesAuBoot = h.activesAuBoot || new Set(h.services.keys()); const on = h.activesAuBoot.has(n); if (on !== vrai(a.enabled)) { change = true; if (!ctx.check) { if (vrai(a.enabled)) h.activesAuBoot.add(n); else h.activesAuBoot.delete(n); } } }
    const r = { changed: change, name: n, state: a.state ? (actif() || (ctx.check && act === 'start') ? (a.state === 'stopped' ? 'stopped' : 'started') : 'stopped') : undefined, status: { ActiveState: actif() ? 'active' : 'inactive', SubState: actif() ? 'running' : 'dead', Description: s.desc } }; if (a.enabled !== undefined) r.enabled = vrai(a.enabled); return r; };
  M.systemd = M.systemd_service = M.service;
  const MODULES = Object.keys(M).concat(['debug', 'set_fact', 'fail', 'assert']);
  const nomModule = k => { const m = String(k).match(/^(?:ansible\.(?:builtin|legacy)\.)?(\w+)$/); return m && MODULES.includes(m[1]) ? m[1] : null; };

  /* ---------- python3 : ici, il sait surtout exécuter les modules qu'Ansible lui envoie ---------- */
  C.python3 = C.python = function* (x) { const a = x.a.slice(1);
    if (a[0] === '-V' || a[0] === '--version') { x.ln('Python 3.13.5'); return 0; }
    if (RX.python && (a.length || (x.tty !== false && !x.sh.nonInteractif))) { const r = yield* RX.python(x); if (r !== undefined) return r; }
    if (!a.length) { const src = yield* x.ent.tout(), m = src.match(/ZIPDATA = """([A-Za-z0-9+/=\s]+)"""/);
      if (m) { let q; try { q = JSON.parse(U.text(U.deb64(m[1]))); } catch (e) { x.out('Traceback (most recent call last):\n  File "<stdin>", line 1, in <module>\nzipfile.BadZipFile: File is not a zip file\n'); return 1; }
        const f = M[q.module]; let r; try { r = f ? yield* f(x.h, q.args || {}, { check: q.check, diff: q.diff, user: x.sh.user }) : { failed: true, msg: `module ${q.module} not found` }; } catch (e) { r = { failed: true, msg: `MODULE FAILURE: ${e.message}` }; }
        r.invocation = { module_args: Object.fromEntries(Object.entries(q.args || {}).filter(([k]) => k[0] !== '_')) }; x.out(json1(r) + '\n'); return r.failed ? 1 : 0; }
      if (src.trim() && RX.python) return yield* RX.python(x, src); if (src.trim()) return 1; return 0; }
    x.err('Python 3.13.5 (main, Jun 25 2025, 18:55:22) [GCC 14.2.0] on linux\n(l\'interpréteur interactif n\'est pas simulé ici)\n'); return 0; };

  /* ---------- sh -c '…' et bash script.sh ---------- */
  C.sh = C.bash = C.dash = function* (x) { const a = x.a.slice(1), i = a.indexOf('-c');
    let cmds; if (i >= 0) { if (!a[i + 1]) { x.err(`${x.nom}: -c: option requires an argument\n`); return 2; } cmds = [a[i + 1]]; }
    else if (a[0]) { const t = x.fs.lire(x.fichier(a[0])); if (t === null) { x.err(`${x.nom}: ${a[0]}: No such file or directory\n`); return 127; } cmds = t.split('\n').filter(l => l.trim() && !/^\s*#/.test(l)); }
    else { x.err(`(un shell interactif dans le shell n'est pas simulé : tapez vos commandes directement)\n`); return 0; }
    let rc = 0; for (const c of cmds) { const sh = new RX.Shell(x.h, { user: x.sh.user, ecrit: (s, e) => x.out(s, e) }); sh.nonInteractif = true; sh.cwd = x.sh.cwd; Object.assign(sh.env, x.sh.env); const p = sh.lancer(c, { discret: true }); if (!p) { rc = +sh.env['?'] || 0; continue; }
      let ouvert = true; for (; ;) { const r = yield att.course(p.attendre(), ouvert ? x.ent.morceau() : () => () => { }); if (r.i === 0) { rc = typeof r.v === 'number' ? r.v : +sh.env['?'] || 0; break; } if (r.v.fin) { ouvert = false; sh.clavier.fin(); } else sh.clavier.pousser(r.v.s); } }
    return rc; };

  /* ---------- Configuration, inventaire, motifs d'hôtes ---------- */
  const VERSION = '2.18.6';
  const lireCfg = x => { const env = x.sh.env, essais = [env.ANSIBLE_CONFIG, x.sh.cwd + '/ansible.cfg', (env.HOME || '/root') + '/.ansible.cfg', '/etc/ansible/ansible.cfg'].filter(Boolean);
    for (const f of essais) { const t = x.fs.lire(RX.FS.abs(x.sh.cwd, f)); if (t === null) continue; const c = { _fichier: RX.FS.abs(x.sh.cwd, f) }; let sec = ''; for (const l of t.split('\n')) { const s = l.replace(/[#;].*$/, '').trim(); if (!s) continue; const m = s.match(/^\[(.+)\]$/); if (m) { sec = m[1]; continue; } const k = s.indexOf('='); if (k > 0) c[sec + '.' + s.slice(0, k).trim()] = s.slice(k + 1).trim(); } return c; }
    return { _fichier: null }; };
  const etendre = n => { const m = n.match(/^(.*)\[(\d+):(\d+)\](.*)$/); if (!m) return [n]; const L = []; for (let i = +m[2]; i <= +m[3]; i++) L.push(m[1] + String(i).padStart(m[2].length, '0') + m[4]); return L; };
  const valeurIni = v => { v = v.replace(/^(['"])(.*)\1$/, '$2'); return /^\d+$/.test(v) ? +v : /^(true|false)$/i.test(v) ? /^true$/i.test(v) : v; };
  const kv = s => { const o = {}; for (const m of String(s).matchAll(/([\w.-]+)=("(?:[^"\\]|\\.)*"|'[^']*'|\S+)/g)) o[m[1]] = valeurIni(m[2]); return o; };
  const lireInventaire = (x, f) => {
    const inv = { hotes: new Map(), groupes: new Map([['all', { hotes: [], enfants: ['ungrouped'], vars: {} }], ['ungrouped', { hotes: [], enfants: [], vars: {} }]]), erreurs: [] };
    const g = n => { if (!inv.groupes.has(n)) { inv.groupes.set(n, { hotes: [], enfants: [], vars: {} }); inv.groupes.get('all').enfants.push(n); } return inv.groupes.get(n); };
    const hote = (n, vars, grp) => { if (!inv.hotes.has(n)) inv.hotes.set(n, { vars: {} }); Object.assign(inv.hotes.get(n).vars, vars); if (grp && !g(grp).hotes.includes(n)) g(grp).hotes.push(n); };
    const t = x.fs.lire(f); if (t === null) return null;
    if (/\.ya?ml$/.test(f)) { let d; try { d = yaml(t); } catch (e) { inv.erreurs.push(`${f}:${e.n}: ${e.message}`); return inv; }
      const parcourir = (n, o) => { o = o || {}; const gr = g(n); Object.assign(gr.vars, o.vars || {}); for (const [h, v] of Object.entries(o.hosts || {})) for (const hh of etendre(h)) hote(hh, v || {}, n); for (const [c, v] of Object.entries(o.children || {})) { if (!gr.enfants.includes(c)) gr.enfants.push(c); parcourir(c, v); } };
      for (const [n, o] of Object.entries(d || {})) parcourir(n, o); }
    else { let sec = null, mode = 'hotes'; t.split('\n').forEach((l0, i) => { const l = l0.replace(/(^|\s)[#;].*$/, '').trim(); if (!l) return; const m = l.match(/^\[([^\]:]+)(?::(vars|children))?\]$/); if (m) { sec = m[1]; mode = m[2] || 'hotes'; g(sec); return; }
      if (mode === 'vars') { const k = l.indexOf('='); if (k < 0) { inv.erreurs.push(`${f}:${i + 1}: Expected key=value, got: ${l}`); return; } g(sec).vars[l.slice(0, k).trim()] = valeurIni(l.slice(k + 1).trim()); return; }
      if (mode === 'children') { const gr = g(sec); g(l); if (!gr.enfants.includes(l)) gr.enfants.push(l); const all = inv.groupes.get('all'); all.enfants = all.enfants.filter(e => e !== l || sec === 'all'); return; }
      const [n, ...rest] = l.split(/\s+/), vars = kv(rest.join(' ')); for (const hh of etendre(n)) hote(hh, vars, sec || 'ungrouped'); }); }
    for (const [n] of inv.hotes) if (![...inv.groupes.entries()].some(([k, gr]) => k !== 'all' && k !== 'ungrouped' && gr.hotes.includes(n))) { const u = inv.groupes.get('ungrouped'); if (!u.hotes.includes(n)) u.hotes.push(n); }
    return inv; };
  const membres = (inv, n, vus = new Set()) => { const gr = inv.groupes.get(n); if (!gr || vus.has(n)) return []; vus.add(n); return [...new Set(gr.hotes.concat(...gr.enfants.map(e => membres(inv, e, vus))))]; };
  const groupesDe = (inv, h) => [...inv.groupes.keys()].filter(k => k !== 'all' && membres(inv, k).includes(h));
  const motif = (inv, pat) => { const tous = membres(inv, 'all'), un = p => { if (p === 'all' || p === '*') return tous; if (inv.groupes.has(p)) return membres(inv, p); if (p.includes('*')) { const re = new RegExp('^' + p.replace(/\./g, '\\.').replace(/\*/g, '.*') + '$'); return tous.filter(h => re.test(h)).concat(...[...inv.groupes.keys()].filter(k => re.test(k)).map(k => membres(inv, k))); } return inv.hotes.has(p) ? [p] : []; };
    let r = [], inconnus = []; for (const p0 of String(pat).split(/[:,]/).filter(Boolean)) { const op = p0[0] === '&' || p0[0] === '!' ? p0[0] : '', p = op ? p0.slice(1) : p0, s = un(p); if (!s.length && !op) inconnus.push(p); if (op === '&') r = r.filter(h => s.includes(h)); else if (op === '!') r = r.filter(h => !s.includes(h)); else r = r.concat(s.filter(h => !r.includes(h))); }
    return { hotes: tous.filter(h => r.includes(h)), inconnus }; };
  const varsHote = (inv, h) => { const v = {}, ordre = ['all', ...[...inv.groupes.keys()].filter(k => k !== 'all' && membres(inv, k).includes(h)).sort((a, b) => membres(inv, b).length - membres(inv, a).length)]; for (const k of ordre) Object.assign(v, inv.groupes.get(k).vars); Object.assign(v, (inv.hotes.get(h) || { vars: {} }).vars); return v; };

  /* ---------- L'affichage d'Ansible ---------- */
  const CO = { ok: '0;32', changed: '0;33', skipping: '0;36', fatal: '0;31', unreachable: '1;31', warn: '1;35', debug: '0;32' }, co = (k, s) => `\x1b[${CO[k]}m${s}\x1b[0m`;
  const banniere = t => `${t} ${'*'.repeat(Math.max(3, 79 - t.length))}`;
  const diffTexte = d => { const out = []; for (const x of [].concat(d || [])) { if (x.prepared) { out.push(x.prepared.replace(/\n$/, '')); continue; } const A = (x.before || '').split('\n'), B = (x.after || '').split('\n'); if (A[A.length - 1] === '') A.pop(); if (B[B.length - 1] === '') B.pop();
    const n = A.length, m = B.length, L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const lignes = []; let i = 0, j = 0; while (i < n || j < m) { if (i < n && j < m && A[i] === B[j]) { lignes.push(' ' + A[i]); i++; j++; } else if (i < n && (j >= m || L[i + 1][j] >= L[i][j + 1])) lignes.push('-' + A[i++]); else lignes.push('+' + B[j++]); }
    /* un seul bloc, avec trois lignes de contexte autour des changements */
    const idx = lignes.map((l, k) => l[0] !== ' ' ? k : -1).filter(k => k >= 0); if (!idx.length) continue; const a0 = Math.max(0, idx[0] - 3), a1 = Math.min(lignes.length, idx[idx.length - 1] + 4), bloc = lignes.slice(a0, a1);
    const avantA = lignes.slice(0, a0).filter(l => l[0] !== '+').length, avantB = lignes.slice(0, a0).filter(l => l[0] !== '-').length, nA = bloc.filter(l => l[0] !== '+').length, nB = bloc.filter(l => l[0] !== '-').length, plage = (s, k) => k === 1 ? `${s}` : `${k ? s : s - 1},${k}`;
    out.push(`--- before: ${x.before_header}`, `+++ after: ${x.after_header}`, `@@ -${plage(avantA + 1, nA)} +${plage(avantB + 1, nB)} @@`, ...bloc); } return out; };

  /* ---------- Lire un playbook et vérifier sa forme ---------- */
  class ErrAnsible extends Error { constructor(msg, f, n, col, code = 4) { super(msg); this.f = f; this.n = n; this.col = col; this.code = code; } }
  const extrait = (x, f, n, col) => { const L = (x.fs.lire(f) || '').split('\n'), l = L[n - 1] || '', p = L[n - 2]; if (!col) col = l.match(/^[\s-]*/)[0].length + 1; return `\n\nThe error appears to be in '${f}': line ${n}, column ${col}, but may\nbe elsewhere in the file depending on the exact syntax problem.\n\nThe offending line appears to be:\n\n${p !== undefined && p.trim() ? p + '\n' : ''}${l}\n${' '.repeat(Math.max(0, col - 1))}^ here`; };
  const CLES_TACHE = ['name', 'when', 'loop', 'with_items', 'notify', 'register', 'ignore_errors', 'changed_when', 'failed_when', 'become', 'become_user', 'tags', 'vars', 'delegate_to', 'listen', 'no_log', 'check_mode', 'diff', 'environment', 'loop_control', 'run_once', 'timeout', 'args'];
  const analyserTache = (t, f) => { const n = LIGNE.get(t) || 1; if (!t || typeof t !== 'object' || Array.isArray(t)) throw new ErrAnsible('A malformed block was encountered while loading tasks: should be a list of dictionaries', f, n, 1);
    const acts = Object.keys(t).filter(k => !CLES_TACHE.includes(k)); if (!acts.length) throw new ErrAnsible('no module/action detected in task.', f, n, 0); if (acts.length > 1) throw new ErrAnsible(`conflicting action statements: ${acts.join(', ')}`, f, n, 0);
    const mod = nomModule(acts[0]); if (!mod) throw new ErrAnsible(`couldn't resolve module/action '${acts[0]}'. This often indicates a misspelling, missing collection, or incorrect module path.`, f, n, 0);
    let a = t[acts[0]]; if (typeof a === 'string') a = mod === 'command' || mod === 'shell' ? Object.assign({ _raw_params: a.replace(/\s*\b(creates|chdir)=\S+/g, '') }, kv((a.match(/\b(creates|chdir)=\S+/g) || []).join(' '))) : kv(a); else if (a === null) a = {}; if (t.args) a = Object.assign({}, t.args, a);
    return { nom: t.name, mod, cle: acts[0], args: a, t, n }; };
  const chargerPlaybook = (x, f) => { const src = x.fs.lire(f); if (src === null) throw new ErrAnsible(`the playbook: ${f.replace(x.sh.cwd + '/', '')} could not be found`, null, 0, 0, 1);
    let d; try { d = yaml(src); } catch (e) { if (e instanceof ErrYaml) throw new ErrAnsible(`We were unable to read either as JSON nor YAML, these are the errors we got from each:\nJSON: Expecting value: line 1 column 1 (char 0)\n\nSyntax Error while loading YAML.\n  ${e.message}`, f, e.n, e.col); throw e; }
    if (!Array.isArray(d)) throw new ErrAnsible("A playbook must be a list of plays, got a <class 'ansible.parsing.yaml.objects.AnsibleMapping'> instead", f, (d && LIGNE.get(d)) || 1, 1);
    return d.map(p => { const n = LIGNE.get(p) || 1; if (!p || typeof p !== 'object') throw new ErrAnsible('A malformed play was encountered', f, n, 1); if (!p.hosts) throw new ErrAnsible("the field 'hosts' is required but was not set", f, n, 0);
      const L = k => { const v = p[k] || []; if (!Array.isArray(v)) throw new ErrAnsible(`A malformed block was encountered while loading ${k}`, f, LIGNE.get(v) || n, 3); return v.map(t => analyserTache(t, f)); };
      return { nom: p.name, hosts: String(p.hosts), faits: p.gather_facts === undefined ? true : vrai(p.gather_facts), vars: p.vars || {}, user: p.remote_user, taches: L('pre_tasks').concat(L('tasks'), L('post_tasks')), handlers: L('handlers'), n }; }); };

  /* ---------- Le moteur ---------- */
  const lireOptions = (A, avecVal) => { const o = { v: 0, e: [] }, r = []; for (let i = 0; i < A.length; i++) { const w = A[i]; if (/^-v+$/.test(w)) { o.v += w.length - 1; continue; } if (w === '--verbose') { o.v++; continue; }
      const m = w.match(/^(--[\w-]+)=(.*)$/); if (m) { o[m[1].slice(2)] = m[2]; continue; } if (avecVal.includes(w)) { const v = A[++i]; if (w === '-e' || w === '--extra-vars') o.e.push(v); else o[w.replace(/^-+/, '')] = v; continue; } if (w[0] === '-' && w.length > 1) { o[w.replace(/^-+/, '')] = true; continue; } r.push(w); } return { o, r }; };
  const contexte = (x, o) => { const cfg = lireCfg(x), fi = o.i || o.inventory || x.sh.env.ANSIBLE_INVENTORY || cfg['defaults.inventory'] || '/etc/ansible/hosts', chemin = RX.FS.abs(x.sh.cwd, fi.replace(/^~(?=\/)/, x.sh.env.HOME || '/root'));
    const inv = lireInventaire(x, chemin), forks = +(o.f || o.forks || cfg['defaults.forks'] || 5), delai = +(o.T || o.timeout || cfg['defaults.timeout'] || 10), hkc = !/^(false|no|0)$/i.test(cfg['defaults.host_key_checking'] || 'true');
    const ex = {}; for (const e of o.e) Object.assign(ex, kv(e));
    return { cfg, inv, chemin, forks, delai, hkc, user: o.u || o.user || cfg['defaults.remote_user'], ex, check: !!(o.C || o.check), diff: !!(o.D || o.diff), v: o.v, conns: new Map(), stats: new Map(), faits: new Map(), vars: new Map() }; };
  const avertir = (x, s) => x.err(co('warn', `[WARNING]: ${s}`) + '\n');
  const connexion = function* (x, K, h) { if (K.conns.has(h)) return K.conns.get(h); const V = varsHote(K.inv, h), ip = String(V.ansible_host || h), user = String(V.ansible_user || K.user || x.sh.user), port = V.ansible_port || 22;
    if (K.v >= 3) { x.ln(`<${ip}> ESTABLISH SSH CONNECTION FOR USER: ${user}`); x.ln(`<${ip}> SSH: EXEC ssh -C -o ControlMaster=auto -o ControlPersist=60s -o Port=${port} -o 'User="${user}"' -o ConnectTimeout=${K.delai} -o 'ControlPath="${x.sh.env.HOME || '/root'}/.ansible/cp/${sha1(ip + user).slice(0, 10)}"' ${ip} '/bin/sh -c '"'"'echo ~${user} && sleep 0'"'"''`); }
    const so = { connecttimeout: String(K.delai), port: String(port) }; if (!K.hkc) so.stricthostkeychecking = 'no';
    const r = yield* RX.ssh.ouvrirSession(x, `${user}@${ip}`, so); const c = r.s ? r : { err: (r.err || '').split('\n').filter(Boolean).pop() || 'unknown error' }; c.ip = ip; c.user = user; K.conns.set(h, c); return c; };
  const executerModule = function* (x, K, h, mod, args) { const c = yield* connexion(x, K, h); if (c.err) return { unreachable: true, changed: false, msg: `Failed to connect to the host via ssh: ${c.err}` };
    const charge = U.b64(U.utf8(JSON.stringify({ module: mod, args, check: K.check, diff: K.diff }))), cmd = `/bin/sh -c '/usr/bin/python3 && sleep 0'`;
    if (K.v >= 3) x.ln(`<${c.ip}> SSH: EXEC ssh -C -o ControlMaster=auto -o ControlPersist=60s -o 'User="${c.user}"' ${c.ip} '/bin/sh -c '"'"'/usr/bin/python3 && sleep 0'"'"''`);
    const r = yield* c.exec(cmd, `#!/usr/bin/python3\n# -*- coding: utf-8 -*-\n_ANSIBALLZ_WRAPPER = True\n# module ansible.builtin.${mod}, empaqueté par Ansible avec ses arguments\nZIPDATA = """${charge}"""\n`, `${x.h.nom} envoie le module ${mod} et ses arguments dans le tunnel SSH ; python3 l'exécutera sur la machine.`);
    if (r.code === 255 && !r.out) { K.conns.delete(h); return { unreachable: true, changed: false, msg: `Failed to connect to the host via ssh: ${r.err || 'Connection closed'}` }; }
    try { return JSON.parse(r.out.trim().split('\n').pop()); } catch (e) { return { failed: true, changed: false, module_stdout: r.out, module_stderr: '', msg: 'MODULE FAILURE\nSee stdout/stderr for the exact error', rc: r.code }; } };
  const stat = (K, h) => { if (!K.stats.has(h)) K.stats.set(h, { ok: 0, changed: 0, unreachable: 0, failed: 0, skipped: 0, rescued: 0, ignored: 0 }); return K.stats.get(h); };
  const varsDe = (K, h, play) => { const V = Object.assign({}, varsHote(K.inv, h), K.faits.get(h) || {}, (play && play.vars) || {}, K.vars.get(h) || {}, K.ex); V.inventory_hostname = h; V.inventory_hostname_short = h.split('.')[0]; V.group_names = groupesDe(K.inv, h).filter(g => g !== 'ungrouped'); V.groups = Object.fromEntries([...K.inv.groupes.keys()].map(g => [g, membres(K.inv, g)])); V.ansible_facts = Object.fromEntries(Object.entries(K.faits.get(h) || {}).map(([k, v]) => [k.replace(/^ansible_/, ''), v])); V.hostvars = new Proxy({}, { get: (o, k) => typeof k === 'string' && K.inv.hotes.has(k) ? Object.assign({}, varsHote(K.inv, k), K.faits.get(k) || {}) : undefined, has: (o, k) => K.inv.hotes.has(k) }); return V; };
  /* une tâche sur une machine : le résultat, déjà préparé pour l'affichage */
  const uneTache = function* (x, K, h, T, play) { const V = varsDe(K, h, play);
    try { if (T.t.when !== undefined && !condition(T.t.when, V)) return { skipped: true, changed: false, false_condition: String(T.t.when), skip_reason: 'Conditional result was False' }; } catch (e) { return { failed: true, changed: false, msg: `The conditional check '${T.t.when}' failed. The error was: error while evaluating conditional (${T.t.when}): ${e.message}` }; }
    const boucle = T.t.loop !== undefined ? T.t.loop : T.t.with_items; let items = null;
    try { if (boucle !== undefined) { items = templer(boucle, V); if (!Array.isArray(items)) return { failed: true, changed: false, msg: `Invalid data passed to 'loop', it requires a list, got this instead: ${items}. Hint: If you passed a list/dict of just one element, try adding wantlist=True to your lookup invocation or use q/query instead of lookup.` }; } } catch (e) { return { failed: true, changed: false, msg: `The task includes an option with an undefined variable. The error was: ${e.message}` }; }
    const un = function* (item) { const VV = item === undefined ? V : Object.assign({}, V, { item }); let a; try { a = templer(T.args, VV); } catch (e) { return { failed: true, changed: false, msg: e instanceof Indefini ? `The task includes an option with an undefined variable. The error was: ${e.message}` : `template error while templating string: ${e.message}` }; }
      if (T.mod === 'debug') { if (a.var !== undefined) { let v; try { v = evaluer(String(a.var), VV); } catch (e) { v = 'VARIABLE IS NOT DEFINED!'; } return { changed: false, [a.var]: v }; } return { changed: false, msg: a.msg !== undefined ? a.msg : 'Hello world!' }; }
      if (T.mod === 'set_fact') { K.vars.set(h, Object.assign(K.vars.get(h) || {}, a)); return { changed: false, ansible_facts: a }; }
      if (T.mod === 'fail') return { failed: true, changed: false, msg: a.msg || 'Failed as requested from task' };
      if (T.mod === 'assert') { const ok = [].concat(a.that || []).every(c => { try { return !!evaluer(String(c), VV); } catch (e) { return false; } }); return ok ? { changed: false, msg: a.success_msg || 'All assertions passed' } : { failed: true, changed: false, assertion: String([].concat(a.that)[0]), evaluated_to: false, msg: a.fail_msg || a.msg || 'Assertion failed' }; }
      if (T.mod === 'copy' && a.src && a.content === undefined) { const p = RX.FS.abs(x.sh.cwd, String(a.src)), t = x.fs.lire(p); if (t === null) return { failed: true, changed: false, msg: `Could not find or access '${a.src}' on the Ansible Controller.\nIf you are using a module and expect the file to exist on the remote, see the remote_src option` }; a = Object.assign({}, a, { _contenu_src: t, _nom_src: RX.FS.base(p) }); delete a.src; }
      return yield* executerModule(x, K, h, T.mod, a); };
    if (!items) return yield* un();
    const res = []; for (const it of items) { const r = yield* un(it); r.item = it; r.ansible_loop_var = 'item'; res.push(r); x.ln(ligneResultat(K, h, r, T, true)); if (r.unreachable) break; }
    return { changed: res.some(r => r.changed), failed: res.some(r => r.failed), unreachable: res.some(r => r.unreachable), results: res, msg: res.some(r => r.failed) ? 'One or more items failed' : 'All items completed', _boucle: true }; };
  const etiquette = r => r.unreachable ? 'unreachable' : r.failed ? 'fatal' : r.skipped ? 'skipping' : r.changed ? 'changed' : 'ok';
  const affichable = r => { const o = Object.assign({}, r); delete o._boucle; delete o.invocation; delete o.failed; if (o.diff) delete o.diff; return o; };
  const ligneResultat = (K, h, r, T, item) => { const k = etiquette(r), it = item ? ` => (item=${typeof r.item === 'object' ? json1(r.item) : r.item})` : '', v = K.v ? ` => ${json1(affichable(item ? r : r))}` : '';
    if (k === 'unreachable') return co(k, `fatal: [${h}]: UNREACHABLE! => ${json1({ changed: false, msg: r.msg, unreachable: true })}`);
    if (k === 'fatal') return co(k, item ? `failed: [${h}]${it.replace(' => ', ' ')} => ${json1(affichable(r))}` : `fatal: [${h}]: FAILED! => ${json1(affichable(r))}`);
    if (T.mod === 'debug' && !item) { const o = affichable(r); delete o.changed; return co('ok', `ok: [${h}] => ${json4(o)}`); }
    return co(k, `${k === 'skipping' ? 'skipping' : k}: [${h}]${it}${item ? '' : v}`); };
  /* une tâche sur toutes les machines encore en jeu, par paquets de « forks » machines à la fois */
  const surTous = function* (x, K, hotes, T, play, notes) { const fini = [];
    for (let i = 0; i < hotes.length; i += K.forks) { const paquet = hotes.slice(i, i + K.forks), ps = paquet.map(h => x.h.lancer('ansible', function* () { let r; try { r = yield* uneTache(x, K, h, T, play); } catch (e) { r = { failed: true, changed: false, msg: `Unexpected failure during module execution: ${e.message}` }; }
        if (T.t.changed_when !== undefined) { try { r.changed = condition(T.t.changed_when, Object.assign(varsDe(K, h, play), { [T.t.register || '_r']: r })); } catch (e) { } }
        if (T.t.register) K.vars.set(h, Object.assign(K.vars.get(h) || {}, { [T.t.register]: affichable(r) }));
        if (K.diff && !r._boucle) for (const l of diffTexte(r.diff)) x.ln(l); else if (K.diff && r._boucle) for (const q of r.results) for (const l of diffTexte(q.diff)) x.ln(l);
        const s = stat(K, h), ign = r.failed && !r.unreachable && vrai(T.t.ignore_errors);
        if (r._boucle) { if (r.unreachable) { s.unreachable++; } else if (r.failed && !ign) s.failed++; else { s.ok++; if (r.changed) s.changed++; if (ign) s.ignored++; } }
        else { x.ln(ligneResultat(K, h, r, T)); if (r.unreachable) s.unreachable++; else if (r.failed && !ign) s.failed++; else if (r.skipped) s.skipped++; else { s.ok++; if (r.changed) s.changed++; if (ign) { s.ignored++; x.ln(co('skipping', '...ignoring')); } } }
        if (r.changed && T.t.notify && notes) for (const n of [].concat(T.t.notify)) { if (!notes.has(n)) notes.set(n, new Set()); notes.get(n).add(h); }
        fini.push([h, r]); }));
      for (const p of ps) yield p.attendre(); }
    return fini; };
  const recap = (x, K) => { x.ln(''); x.ln(banniere('PLAY RECAP')); for (const h of [...K.stats.keys()].sort()) { const s = K.stats.get(h), c = (k, n) => n ? co(k, `${{ ok: 'ok', changed: 'changed', unreachable: 'unreachable', failed: 'failed', skipped: 'skipped', rescued: 'rescued', ignored: 'ignored' }[k === 'skipping' ? 'skipped' : k]}=${n}`) + ' '.repeat(Math.max(0, 4 - String(n).length)) : `${k === 'skipping' ? 'skipped' : k}=${n}` + ' '.repeat(Math.max(0, 4 - String(n).length));
      const col = s.unreachable ? 'unreachable' : s.failed ? 'fatal' : s.changed ? 'changed' : 'ok';
      x.ln(`${co(col, h)}${' '.repeat(Math.max(1, 27 - h.length))}: ${c('ok', s.ok)} ${c('changed', s.changed)} ${s.unreachable ? co('unreachable', `unreachable=${s.unreachable}`) + ' '.repeat(Math.max(0, 4 - String(s.unreachable).length)) : 'unreachable=0   '} ${s.failed ? co('fatal', `failed=${s.failed}`) + ' '.repeat(Math.max(0, 4 - String(s.failed).length)) : 'failed=0   '} ${c('skipping', s.skipped)} rescued=0    ignored=${s.ignored}   `); } x.ln(''); };
  const fermerTout = K => { for (const c of K.conns.values()) if (c.fermer) c.fermer(); };

  C['ansible-playbook'] = function* (x) {
    const { o, r } = lireOptions(x.a.slice(1), ['-i', '--inventory', '-l', '--limit', '-e', '--extra-vars', '-f', '--forks', '-u', '--user', '-T', '--timeout', '--start-at-task', '-t', '--tags']);
    if (o.version) { x.ln(versionTexte(x, 'ansible-playbook')); return 0; }
    if (o.h || o.help || !r.length) { x.err('usage: ansible-playbook [-h] [--version] [-v] [-k] [--private-key PRIVATE_KEY_FILE]\n                        [-u REMOTE_USER] [-c CONNECTION] [-T TIMEOUT]\n                        [-C] [-D] [-i INVENTORY] [--list-hosts] [-l SUBSET]\n                        [-e EXTRA_VARS] [-f FORKS] [--syntax-check]\n                        playbook [playbook ...]\n' + (r.length ? '' : 'ansible-playbook: error: the following arguments are required: playbook\n')); return r.length ? 0 : 5; }
    const K = contexte(x, o); if (K.v) x.ln(`${versionTexte(x, 'ansible-playbook')}\n${K.cfg._fichier ? `Using ${K.cfg._fichier} as config file` : 'No config file found; using defaults'}`);
    if (!K.inv) { avertir(x, 'No inventory was parsed, only implicit localhost is available'); K.inv = lireInventaire({ fs: { lire: () => '' } }, '/x'); } else for (const e of K.inv.erreurs) avertir(x, ` * Failed to parse ${K.chemin} with ini plugin: ${e}`);
    let plays = []; for (const pb of r) { const f = RX.FS.abs(x.sh.cwd, pb); try { plays = plays.concat(chargerPlaybook(x, f).map(p => Object.assign(p, { fichier: f }))); } catch (e) { if (!(e instanceof ErrAnsible)) throw e; x.err(co('fatal', `ERROR! ${e.message}${e.f ? extrait(x, e.f, e.n, e.col) : ''}`) + '\n'); return e.code; } }
    if (o['syntax-check']) { x.ln(''); x.ln(`playbook: ${r.join(' ')}`); return 0; }
    if (o['list-hosts'] || o['list-tasks']) { x.ln(''); x.ln(`playbook: ${r.join(' ')}`); plays.forEach((p, i) => { const m = motif(K.inv, p.hosts).hotes.filter(h => !o.l && !o.limit || motif(K.inv, o.l || o.limit).hotes.includes(h)); x.ln(''); x.ln(`  play #${i + 1} (${p.hosts}): ${p.nom || p.hosts}\tTAGS: []`); if (o['list-hosts']) { x.ln(`    pattern: ['${p.hosts}']`); x.ln(`    hosts (${m.length}):`); m.forEach(h => x.ln(`      ${h}`)); } if (o['list-tasks']) { x.ln('    tasks:'); p.taches.forEach(t => x.ln(`      ${t.nom || t.cle}\tTAGS: []`)); } }); return 0; }
    const limite = o.l || o.limit;
    for (const p of plays) {
      const m = motif(K.inv, p.hosts); for (const u of m.inconnus) avertir(x, `Could not match supplied host pattern, ignoring: ${u}`);
      let hotes = m.hotes; if (limite) { const L = motif(K.inv, limite); hotes = hotes.filter(h => L.hotes.includes(h)); }
      x.ln(''); x.ln(banniere(`PLAY [${p.nom || p.hosts}]`)); if (!hotes.length) { x.ln(co('skipping', 'skipping: no hosts matched')); continue; }
      if (p.user) K.user = p.user;
      const enJeu = () => hotes.filter(h => { const s = K.stats.get(h); return !s || (!s.failed && !s.unreachable); }), notes = new Map();
      if (p.faits) { x.ln(''); x.ln(banniere('TASK [Gathering Facts]')); const T = { nom: 'Gathering Facts', mod: 'setup', args: {}, t: {} }; const R = yield* surTous(x, K, enJeu(), T, p, null); for (const [h, res] of R) if (res.ansible_facts) K.faits.set(h, res.ansible_facts); }
      for (const T of p.taches) { const H = enJeu(); if (!H.length) { x.ln(''); x.ln(co('fatal', 'NO MORE HOSTS LEFT ' + '*'.repeat(61))); break; } x.ln(''); x.ln(banniere(`TASK [${T.nom || T.cle}]`)); yield* surTous(x, K, H, T, p, notes); }
      for (const n of notes.keys()) if (!p.handlers.some(hd => hd.nom === n || [].concat(hd.t.listen || []).includes(n))) { x.err(co('fatal', `ERROR! The requested handler '${n}' was not found in either the main handlers list nor in the listening handlers list`) + '\n'); fermerTout(K); return 1; }
      for (const hd of p.handlers) { const qui = new Set(); for (const [n, s] of notes) if (hd.nom === n || [].concat(hd.t.listen || []).includes(n)) s.forEach(h => qui.add(h)); const H = enJeu().filter(h => qui.has(h)); if (!H.length) continue; x.ln(''); x.ln(banniere(`RUNNING HANDLER [${hd.nom || hd.cle}]`)); yield* surTous(x, K, H, hd, p, null); }
    }
    recap(x, K); fermerTout(K);
    const bilan = { fichier: r.join(' '), check: K.check, stats: Object.fromEntries(K.stats) }; (x.sim.ansible = x.sim.ansible || []).push(bilan);
    const S0 = [...K.stats.values()]; return S0.some(s => s.failed) ? 2 : S0.some(s => s.unreachable) ? 4 : 0; };
  C['ansible-playbook'].paquet = 'ansible';

  const versionTexte = (x, prog) => { const c = lireCfg(x), home = x.sh.env.HOME || '/root'; return `${prog} [core ${VERSION}]\n  config file = ${c._fichier || 'None'}\n  configured module search path = ['${home}/.ansible/plugins/modules', '/usr/share/ansible/plugins/modules']\n  ansible python module location = /usr/lib/python3/dist-packages/ansible\n  ansible collection location = ${home}/.ansible/collections:/usr/share/ansible/collections\n  executable location = /usr/bin/${prog}\n  python version = 3.13.5 (main, Jun 25 2025, 18:55:22) [GCC 14.2.0] (/usr/bin/python3)\n  jinja version = 3.1.6\n  pyyaml version = 6.0.2 (with libyaml v0.2.5)`; };

  /* ansible MOTIF -m module -a 'arguments' : une seule tâche, tout de suite (« ad hoc ») */
  C.ansible = function* (x) {
    const { o, r } = lireOptions(x.a.slice(1), ['-i', '--inventory', '-m', '--module-name', '-a', '--args', '-l', '--limit', '-e', '--extra-vars', '-f', '--forks', '-u', '--user', '-T', '--timeout']);
    if (o.version) { x.ln(versionTexte(x, 'ansible')); return 0; }
    if (!r.length) { x.err('usage: ansible [-h] [--version] [-v] [-b] [-i INVENTORY] [-f FORKS] [-m MODULE_NAME]\n               [-a MODULE_ARGS] [-C] [-D] [-l SUBSET] [-u REMOTE_USER]\n               pattern\nansible: error: the following arguments are required: pattern\n'); return 5; }
    const K = contexte(x, o), modNom = o.m || o['module-name'] || 'command', mod = nomModule(modNom), brut = o.a || o.args || '';
    if (!mod) { x.err(co('fatal', `ERROR! couldn't resolve module/action '${modNom}'. This often indicates a misspelling, missing collection, or incorrect module path.`) + '\n'); return 4; }
    if ((mod === 'command' || mod === 'shell') && !brut) { x.err(co('fatal', `ERROR! No argument passed to ${mod} module`) + '\n'); return 1; }
    if (!K.inv) { avertir(x, 'No inventory was parsed, only implicit localhost is available'); avertir(x, "provided hosts list is empty, only localhost is available. Note that the implicit localhost does not match 'all'"); avertir(x, `Could not match supplied host pattern, ignoring: ${r[0]}`); return 0; }
    const m = motif(K.inv, r[0]); let hotes = m.hotes; if (o.l || o.limit) { const L = motif(K.inv, o.l || o.limit); hotes = hotes.filter(h => L.hotes.includes(h)); }
    if (!hotes.length) { avertir(x, `Could not match supplied host pattern, ignoring: ${r[0]}`); avertir(x, 'No hosts matched, nothing to do'); return 0; }
    const args = mod === 'command' || mod === 'shell' ? { _raw_params: brut } : kv(brut), T = { nom: modNom, mod, args, t: {} }; let code = 0;
    for (let i = 0; i < hotes.length; i += K.forks) { const ps = hotes.slice(i, i + K.forks).map(h => x.h.lancer('ansible', function* () { let res; try { res = yield* uneTache(x, K, h, T, null); } catch (e) { res = { failed: true, changed: false, msg: e.message }; }
        if (K.diff) for (const l of diffTexte(res.diff)) x.ln(l); const o2 = affichable(res);
        if (res.unreachable) { code = Math.max(code, 4); x.ln(co('unreachable', `${h} | UNREACHABLE! => ${json4({ changed: false, msg: res.msg, unreachable: true })}`)); return; }
        if ((mod === 'command' || mod === 'shell') && !res.skipped && res.rc !== undefined) { const k = res.failed ? 'fatal' : 'changed'; if (res.failed) code = Math.max(code, 2); x.ln(co(k, `${h} | ${res.failed ? 'FAILED' : 'CHANGED'} | rc=${res.rc} >>`)); if (res.stdout) x.ln(co(k, res.stdout)); if (res.failed) x.ln(co(k, res.msg)); return; }
        if (res.failed) { code = Math.max(code, 2); x.ln(co('fatal', `${h} | FAILED! => ${json4(o2)}`)); return; }
        if (res.skipped) { x.ln(co('skipping', `${h} | SKIPPED`)); return; }
        if (mod === 'ping' || mod === 'setup') { if (!K.faits.has(h)) { o2.ansible_facts = Object.assign({ discovered_interpreter_python: '/usr/bin/python3' }, o2.ansible_facts || {}); K.faits.set(h, {}); } }
        x.ln(co(res.changed ? 'changed' : 'ok', `${h} | ${res.changed ? 'CHANGED' : 'SUCCESS'} => ${json4(o2)}`)); }));
      for (const p of ps) yield p.attendre(); }
    fermerTout(K); return code; };
  C.ansible.paquet = 'ansible';

  C['ansible-inventory'] = x => { const { o, r } = lireOptions(x.a.slice(1), ['-i', '--inventory', '--host']); const K = contexte(x, o);
    if (!K.inv) { avertir(x, 'No inventory was parsed, only implicit localhost is available'); x.ln(o.graph ? '@all:\n  |--@ungrouped:' : '{\n    "_meta": {\n        "hostvars": {}\n    },\n    "all": {\n        "children": [\n            "ungrouped"\n        ]\n    }\n}'); return 0; }
    if (o.host) { if (!K.inv.hotes.has(o.host)) { x.err(co('fatal', `ERROR! You must pass a single valid host to --host parameter`) + '\n'); return 1; } x.ln(json4(varsHote(K.inv, o.host))); return 0; }
    if (o.graph) { const dessiner = (g, pre) => { x.ln(`${pre}@${g}:`); const gr = K.inv.groupes.get(g), p2 = pre ? pre.replace(/\|--$/, '|  ') + '|--' : '  |--'; for (const e of gr.enfants) if (K.inv.groupes.get(e) && (membres(K.inv, e).length || e === 'ungrouped')) dessiner(e, p2); for (const h of gr.hotes) x.ln(`${p2}${h}`); }; dessiner(r[0] || 'all', ''); return 0; }
    const out = { _meta: { hostvars: Object.fromEntries([...K.inv.hotes.keys()].map(h => [h, varsHote(K.inv, h)]).filter(([, v]) => Object.keys(v).length)) } }; for (const [g, gr] of K.inv.groupes) { const e = {}; if (gr.enfants.length) e.children = gr.enfants.filter(c => K.inv.groupes.get(c) && (membres(K.inv, c).length || g === 'all')); if (gr.hotes.length) e.hosts = gr.hotes; if (Object.keys(e).length && (g === 'all' || membres(K.inv, g).length)) out[g] = e; } x.ln(json4(out)); return 0; };
  C['ansible-inventory'].paquet = 'ansible';
  RX.PAQUETS.ansible = h => { h.installes.add('ansible-core'); h.fs.dossiers('/etc/ansible'); };

  /* ---------- Les services que l'on déploie ---------- */
  S.chrony = { desc: 'chrony, an NTP client/server', exe: '/usr/sbin/chronyd -F 1', user: '_chrony', demarrer(h, srv) { srv.log.push('chronyd version 4.6.1 starting (+CMDMON +NTP +REFCLOCK +RTC +PRIVDROP +SCFILTER +SIGND +ASYNCDNS +NTS +SECHASH +IPV6 -DEBUG)', 'Loaded seccomp filter (level 1)', `Using ${((h.fs.lire('/etc/chrony/chrony.conf') || '').match(/^(?:pool|server)\s+(\S+)/m) || [, '2.debian.pool.ntp.org'])[1]} as time source`); return null; } };
  RX.PAQUETS.chrony = h => { if (!h.fs.existe('/etc/chrony/chrony.conf')) h.fs.poser('/etc/chrony/chrony.conf', '# Welcome to the chrony configuration file. See chrony.conf(5) for more\n# information about usable directives.\n\n# Use Debian vendor zone.\npool 2.debian.pool.ntp.org iburst\n\n# Use time sources from DHCP.\nsourcedir /run/chrony-dhcp\n\n# This directive specify the location of the file containing ID/key pairs for\n# NTP authentication.\nkeyfile /etc/chrony/chrony.keys\n\n# This directive specify the file into which chronyd will store the rate\n# information.\ndriftfile /var/lib/chrony/chrony.drift\n\n# Stop bad estimates upsetting machine clock.\nmaxupdateskew 100.0\n\n# This directive enables kernel synchronisation (every 11 minutes) of the\n# real-time clock.\nrtcsync\n\n# Step the system clock instead of slewing it if the adjustment is larger than\n# one second, but only in the first three clock updates.\nmakestep 1 3\n\n# Get TAI-UTC offset and leap seconds from the system tz database.\nleapsectz right/UTC\n'); };
  S['prometheus-node-exporter'] = { desc: 'Prometheus exporter for machine metrics', exe: '/usr/bin/prometheus-node-exporter', user: 'prometheus', demarrer(h, srv) {
    const e = RX.web.petitWeb(h, srv, 9100, 'node_exporter', q => { if (q.url.split('?')[0] !== '/metrics') return { code: 200, type: 'text/html; charset=UTF-8', corps: '<html><head><title>Node Exporter</title></head><body><h1>Node Exporter</h1><p><a href="/metrics">Metrics</a></p></body></html>\n' };
      const nom = (h.fs.lire('/etc/hostname') || h.id).trim(), L = ['# HELP node_boot_time_seconds Node boot time, in unixtime.', '# TYPE node_boot_time_seconds gauge', `node_boot_time_seconds ${Math.floor(h.sim.date0 / 1000) - 86400 * 3}`, '# HELP node_load1 1m load average.', '# TYPE node_load1 gauge', `node_load1 ${(0.02 + h.sim.hasard() * 0.2).toFixed(2)}`, '# HELP node_memory_MemAvailable_bytes Memory information field MemAvailable_bytes.', '# TYPE node_memory_MemAvailable_bytes gauge', 'node_memory_MemAvailable_bytes 1.587863552e+09', '# HELP node_network_receive_bytes_total Network device statistic receive_bytes.', '# TYPE node_network_receive_bytes_total counter'];
      for (const f of h.ifs.values()) L.push(`node_network_receive_bytes_total{device="${f.nom}"} ${f.rxo || 0}`); L.push('# HELP node_network_transmit_bytes_total Network device statistic transmit_bytes.', '# TYPE node_network_transmit_bytes_total counter'); for (const f of h.ifs.values()) L.push(`node_network_transmit_bytes_total{device="${f.nom}"} ${f.txo || 0}`);
      L.push('# HELP node_time_seconds System time in seconds since epoch (1970).', '# TYPE node_time_seconds gauge', `node_time_seconds ${(h.sim.date().getTime() / 1000).toFixed(3)}`, '# HELP node_uname_info Labeled system information as provided by the uname system call.', '# TYPE node_uname_info gauge', `node_uname_info{domainname="(none)",machine="x86_64",nodename="${nom}",release="6.12.57+deb13-amd64",sysname="Linux",version="#1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05)"} 1`);
      return { code: 200, type: 'text/plain; version=0.0.4; charset=utf-8; escaping=underscores', corps: L.join('\n') + '\n' }; }, '');
    if (!e) return 'listen tcp :9100: bind: address already in use'; srv.aFermer.push(() => e.fermer()); srv.log.push('level=INFO source=node_exporter.go:216 msg="Starting node_exporter" version="(version=1.9.0, branch=debian/sid)"', 'level=INFO source=tls_config.go:347 msg="Listening on" address=[::]:9100', 'level=INFO source=tls_config.go:350 msg="TLS is disabled." http2=false address=[::]:9100'); return null; } };
  RX.PAQUETS['prometheus-node-exporter'] = h => { if (!h.fs.existe('/etc/default/prometheus-node-exporter')) h.fs.poser('/etc/default/prometheus-node-exporter', '# Set the command-line arguments to pass to the server.\n# Due to shell scaping, to pass backslashes for regexes, you need to double\n# them (\\\\d for \\d). If running under systemd, you need to double them again\n# (\\\\\\\\d to mean \\d), and escape newlines too.\nARGS=""\n'); };

  /* ---------- L'API RESTCONF d'un routeur (RFC 8040, modèles ietf-interfaces et ietf-ip) ---------- */
  const IETF = 'ietf-interfaces:', ERREUR = (code, type, tag, msg) => ({ code, type: 'application/yang-data+json', corps: JSON.stringify({ 'ietf-restconf:errors': { error: [Object.assign({ 'error-type': type, 'error-tag': tag }, msg ? { 'error-message': msg } : {})] } }, null, 2) + '\n' });
  const vueInterface = (h, f) => { const v4 = f.addrs.filter(a => RX.ip.v(a.ip) === 4), v6 = f.addrs.filter(a => RX.ip.v(a.ip) === 6 && !RX.ip.isLL(a.ip)), o = { name: f.nom }; if (f.desc) o.description = f.desc; Object.assign(o, { type: f.nom === 'lo' ? 'iana-if-type:softwareLoopback' : 'iana-if-type:ethernetCsmacd', enabled: !!f.up, 'oper-status': f.up && (f.nom === 'lo' || RX.porteuse === undefined || f.lien !== false) ? 'up' : 'down', 'phys-address': f.mac || '00:00:00:00:00:00' });
    if (v4.length) o['ietf-ip:ipv4'] = { address: v4.map(a => ({ ip: a.ip, 'prefix-length': a.p })) }; if (v6.length) o['ietf-ip:ipv6'] = { address: v6.map(a => ({ ip: a.ip, 'prefix-length': a.p })) }; o.statistics = { 'in-octets': String(f.rxo || 0), 'out-octets': String(f.txo || 0) }; return o; };
  S.restconf = { desc: 'restconfd - API RESTCONF (RFC 8040) du routeur', exe: '/usr/sbin/restconfd --port 443', user: 'root', demarrer(h, srv) {
    const comptes = () => Object.fromEntries((h.fs.lire('/etc/restconf/utilisateurs') || '').split('\n').filter(l => l.includes(':')).map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1)]));
    const J = (q, k, r, u) => srv.log.push(Object.assign(new String(`${k.rip} ${u || '-'} "${q.m} ${q.url}" ${r.code}`), { t: h.sim.now, prog: 'restconfd', pid: 733 }));
    const repondre = (q, k) => { const ch = decodeURIComponent(q.url.split('?')[0]);
      if (q.m === 'GET' && ch === '/.well-known/host-meta') return { code: 200, type: 'application/xrd+xml', corps: "<XRD xmlns='http://docs.oasis-open.org/ns/xri/xrd-1.0'>\n  <Link rel='restconf' href='/restconf'/>\n</XRD>\n" };
      const a = (q.E.authorization || '').match(/^Basic\s+(\S+)/i), id = a ? U.text(U.deb64(a[1])) : '', u = id.slice(0, id.indexOf(':')), mdp = id.slice(id.indexOf(':') + 1);
      if (!a || comptes()[u] === undefined || comptes()[u] !== mdp) { const r = ERREUR(401, 'protocol', 'access-denied', 'Access denied'); r.plus = 'WWW-Authenticate: Basic realm="restconf"\r\n'; J(q, k, r, u); return r; }
      let r; const m = ch.match(/^\/restconf\/data\/ietf-interfaces:interfaces(?:\/interface=([^/]+))?\/?$/);
      if (ch === '/restconf' || ch === '/restconf/') r = q.m === 'GET' ? { code: 200, type: 'application/yang-data+json', corps: JSON.stringify({ 'ietf-restconf:restconf': { data: {}, operations: {}, 'yang-library-version': '2019-01-04' } }, null, 2) + '\n' } : ERREUR(405, 'protocol', 'operation-not-supported');
      else if (!m) r = ERREUR(404, 'protocol', 'invalid-value', 'uri keypath not found');
      else { const f = m[1] && h.ifs.get(m[1]);
        if (m[1] && !f) r = ERREUR(404, 'application', 'invalid-value', `uri keypath not found: interface "${m[1]}"`);
        else if (q.m === 'GET') r = { code: 200, type: 'application/yang-data+json', corps: JSON.stringify(m[1] ? { [IETF + 'interface']: [vueInterface(h, f)] } : { [IETF + 'interfaces']: { interface: [...h.ifs.values()].map(g => vueInterface(h, g)) } }, null, 2) + '\n' };
        else if (q.m === 'PATCH' || q.m === 'PUT') { if (!m[1]) r = ERREUR(405, 'protocol', 'operation-not-supported', 'only one interface at a time in this API');
          else if (!/application\/(yang-data\+)?json/.test(q.E['content-type'] || '')) r = ERREUR(415, 'protocol', 'invalid-value', 'unsupported media type: use application/yang-data+json');
          else { let d; try { d = JSON.parse(q.corps); } catch (e) { d = null; }
            const e0 = d && (d[IETF + 'interface'] || d.interface), e = Array.isArray(e0) ? e0[0] : e0;
            if (!e || typeof e !== 'object') r = ERREUR(400, 'protocol', 'malformed-message', d ? `expected "${IETF}interface"` : 'JSON parse error');
            else if (e.name && e.name !== m[1]) r = ERREUR(400, 'protocol', 'invalid-value', `key leaf "name" (${e.name}) does not match the URI (${m[1]})`);
            else if (e.enabled !== undefined && typeof e.enabled !== 'boolean') r = ERREUR(400, 'application', 'invalid-value', `invalid value for leaf "enabled": ${JSON.stringify(e.enabled)} is not a boolean`);
            else { if (e.description !== undefined) f.desc = String(e.description); if (e.enabled !== undefined && e.enabled !== f.up) { h.ifUp(f.nom, e.enabled); h.noter(3, 'appli', `L'API allume ou éteint ${f.nom} : comme ip link set ${f.nom} ${e.enabled ? 'up' : 'down'}.`, `${f.nom} ${e.enabled ? 'up' : 'down'}`); if (h.sim.surTopo) h.sim.surTopo(); } r = { code: 204, serveur: '' }; } } }
        else r = ERREUR(405, 'protocol', 'operation-not-supported'); }
      if (r.serveur === undefined) r.serveur = ''; J(q, k, r, u); return r; };
    const e = h.tcpEcouter(443, 'restconfd', k => { h.lancer('restconfd', function* () { const ch = yield* RX.tlsServeur(h, k, srv.cert || (h.fs.lire('/etc/hostname') || h.id).trim(), ['http/1.1']); if (!ch) return; const st = { b: '' };
      for (; ;) { const q = yield* RX.web.lireRequete(ch, st); if (!q) { ch.fermer(); return; } const r = repondre(q, k), ferme = q.E.connection === 'close';
        h.noter(7, 'appli', `restconfd reçoit « ${q.m} ${q.url} » de ${k.rip}.`, `${q.m} ${q.url} → ${r.code}`, { dir: 'up' });
        ch.envoyer(RX.web.teteHTTP(h, r, ferme, false) + (r.corps || ''), `restconfd répond ${r.code} ${RX.web.RAISON[r.code] || ''}.`, `HTTP ${r.code}, chiffré dans TLS`); if (ferme) { ch.fermer(); return; } } }).service = true; });
    if (!e) return 'restconfd: bind 0.0.0.0:443: Address already in use'; srv.aFermer.push(() => e.fermer()); srv.log.push(Object.assign(new String('restconfd 2.4 listening on 0.0.0.0:443 (TLS)'), { t: h.sim.now + 1, prog: 'restconfd', pid: 733 })); return null; } };
  RX.web.RAISON[415] = RX.web.RAISON[415] || 'Unsupported Media Type'; RX.web.RAISON[405] = RX.web.RAISON[405] || 'Method Not Allowed';
  RX.ansible = { yaml, templer, evaluer, sha1, M };
})();

/* nftables : le pare-feu actuel de Linux. Ce fichier lit le langage de nft (lignes de commande et fichiers),
   garde les tables, chaînes, règles et ensembles de chaque machine, les réaffiche comme nft list ruleset,
   et juge les paquets. Le noyau (kernel.js) le consulte aux mêmes endroits que les chaînes d'iptables,
   avec le même suivi des connexions. */
(function () {
  'use strict';
  const RX = globalThis.RX, IP = RX.ip, K = RX.codec;
  const FAMILLES = ['ip', 'ip6', 'inet', 'arp', 'bridge', 'netdev'];
  const HOOKS = ['prerouting', 'input', 'forward', 'output', 'postrouting', 'ingress'];
  const PRIO = { raw: -300, mangle: -150, dstnat: -100, filter: 0, security: 50, srcnat: 100 };
  const ICMP4 = { 'echo-reply': 0, 'destination-unreachable': 3, 'source-quench': 4, redirect: 5, 'echo-request': 8, 'router-advertisement': 9, 'router-solicitation': 10, 'time-exceeded': 11, 'parameter-problem': 12, 'timestamp-request': 13, 'timestamp-reply': 14 };
  const ICMP6 = { 'destination-unreachable': 1, 'packet-too-big': 2, 'time-exceeded': 3, 'parameter-problem': 4, 'echo-request': 128, 'echo-reply': 129, 'mld-listener-query': 130, 'nd-router-solicit': 133, 'nd-router-advert': 134, 'nd-neighbor-solicit': 135, 'nd-neighbor-advert': 136, 'nd-redirect': 137 };
  const REJ4 = { 'net-unreachable': 0, 'host-unreachable': 1, 'prot-unreachable': 2, 'port-unreachable': 3, 'net-prohibited': 9, 'host-prohibited': 10, 'admin-prohibited': 13 };
  const REJ6 = { 'no-route': 0, 'admin-prohibited': 1, 'addr-unreachable': 3, 'port-unreachable': 4 };
  const ETATS = ['new', 'established', 'related', 'invalid', 'untracked'];
  const PROTOS = ['tcp', 'udp', 'icmp', 'ipv6-icmp', 'icmpv6', 'sctp', 'esp', 'gre'];
  const UNITES = { second: 1000, minute: 60000, hour: 3600000, day: 86400000 };
  const SERVICES = (() => { const o = {}; for (const p in K.PORTS) o[K.PORTS[p]] = +p; Object.assign(o, { http: 80, https: 443, domain: 53, ssh: 22, smtp: 25, submission: 587, submissions: 465, imaps: 993, imap: 143, ntp: 123, 'http-alt': 8080, wireguard: 51820 }); return o; })();

  /* ---------- lecture : des mots, des chaînes entre guillemets, et les signes { } ; , ---------- */
  const lexer = s => { const T = []; let i = 0; while (i < s.length) { const c = s[i]; if (c === '\n') { T.push({ t: 'nl', p: i, f: i + 1 }); i++; continue; } if (/\s/.test(c)) { i++; continue; } if (c === '#') { while (i < s.length && s[i] !== '\n') i++; continue; } if (c === '\\' && s[i + 1] === '\n') { i += 2; continue; }
    if (c === '"') { let j = i + 1; while (j < s.length && s[j] !== '"' && s[j] !== '\n') j++; T.push({ t: 'str', v: s.slice(i + 1, j), p: i, f: j + 1 }); i = j + 1; continue; }
    if ('{};,'.includes(c)) { T.push({ t: c, v: c, p: i, f: i + 1 }); i++; continue; } let j = i; while (j < s.length && !/[\s{};,"#]/.test(s[j])) j++; T.push({ t: 'w', v: s.slice(i, j), p: i, f: j }); i = j; } return T; };
  class Err extends Error { constructor(m, tok) { super(m); this.tok = tok; } }

  /* ---------- l'analyseur ---------- */
  const analyser = (src, vars = {}) => {
    let T = lexer(src), i = 0; const ops = [];
    const vu = () => T[i], fin = () => i >= T.length, mot = () => T[i] && (T[i].t === 'w' || T[i].t === 'str') ? T[i].v : null, est = (...v) => T[i] && v.includes(T[i].v) && T[i].t !== 'str';
    const inattendu = () => { const t = T[i]; throw new Err(`syntax error, unexpected ${!t ? 'end of file' : t.t === 'nl' ? 'newline' : t.t === '{' ? "'{'" : t.t === '}' ? "'}'" : t.t === ';' ? "';'" : t.v}`, t || T[T.length - 1]); };
    const prendre = v => { if (!est(v)) inattendu(); return T[i++]; }, nom = () => { if (!T[i] || (T[i].t !== 'w' && T[i].t !== 'str')) inattendu(); if (T[i].t === 'w' && T[i].v[0] === '$') throw new Err(`unknown identifier '${T[i].v.slice(1)}'`, T[i]); return T[i++]; };
    const sauter = () => { while (T[i] && (T[i].t === 'nl' || T[i].t === ';')) i++; };
    /* $variables : remplacées par leur valeur avant de lire */
    const devel = () => { for (let k = i; k < T.length; k++) if (T[k].t === 'w' && T[k].v[0] === '$') { const v = vars[T[k].v.slice(1)]; if (!v) continue; T.splice(k, 1, ...v.map(x => Object.assign({}, x, { p: T[k].p, f: T[k].f }))); } };
    const fam = () => { if (est(...FAMILLES)) return T[i++].v; return 'ip'; };
    /* une règle : jusqu'au bout de la ligne, à un ; ou à une accolade fermante */
    const regle = () => { const d = i; const st = []; while (!fin() && !['nl', ';', '}'].includes(T[i].t)) st.push(instruction()); if (!st.length) inattendu(); return { st, tok: T[d] }; };
    const liste = (lire) => { const L = []; if (est('{') && T[i].t === '{') { i++; while (T[i] && T[i].t === 'nl') i++; while (!(T[i] && T[i].t === '}')) { L.push(lire()); while (T[i] && (T[i].t === ',' || T[i].t === 'nl')) i++; if (fin()) inattendu(); } i++; return { L, ens: true }; } if (T[i] && T[i].t === 'w' && T[i].v[0] === '@') return { set: T[i++].v.slice(1) }; L.push(lire()); while (T[i] && T[i].t === ',') { i++; L.push(lire()); } return { L }; };
    const op = () => { if (est('!=', 'ne')) { i++; return '!='; } if (est('==', 'eq')) i++; return '=='; };
    const adresse = () => { const t = nom(), c = IP.cidr(t.v.includes('/') ? t.v : t.v + '/' + (t.v.includes(':') ? 128 : 32)); if (!c) throw new Err(`Could not resolve hostname: Name or service not known`, t); return { ip: IP.net(c.ip, c.p), p: c.p, txt: t.v }; };
    const port = () => { const t = nom(), m = t.v.match(/^([\w-]+?)(?:-(\d+))?$/); const v = s => /^\d+$/.test(s) ? +s : SERVICES[s]; const a = m && v(m[1]), b = m && m[2] ? +m[2] : a; if (a === undefined || isNaN(a)) throw new Err(`Could not resolve service: Servname not supported for ai_socktype`, t); return [a, b]; };
    const instruction = () => {
      const t = T[i], w = t.v;
      if (t.t !== 'w') inattendu();
      if (w === 'ct') { i++; const k = nom().v; if (k !== 'state' && k !== 'status') throw new Err(`syntax error, unexpected ${k}`, T[i - 1]); const o = op(), v = liste(() => { const x = nom(); if (!ETATS.includes(x.v)) throw new Err(`Error: ${x.v} is not a valid ct state`, x); return x.v; }); return { k: 'm', f: 'ct state', o, v }; }
      if (['iif', 'oif', 'iifname', 'oifname'].includes(w)) { i++; const o = op(); return { k: 'm', f: w, o, v: liste(() => nom().v) }; }
      if ((w === 'ip' || w === 'ip6') && T[i + 1] && ['saddr', 'daddr'].includes(T[i + 1].v)) { const f = `${w} ${T[i + 1].v}`; i += 2; const o = op(); return { k: 'm', f, o, v: liste(adresse) }; }
      if ((w === 'ip' && T[i + 1] && T[i + 1].v === 'protocol') || (w === 'ip6' && T[i + 1] && T[i + 1].v === 'nexthdr') || (w === 'meta' && T[i + 1] && T[i + 1].v === 'l4proto')) { i += 2; const f = `${w} ${T[i - 1].v}`, o = op(); return { k: 'm', f, o, v: liste(() => { const x = nom(); if (!PROTOS.includes(x.v)) throw new Err(`Could not resolve protocol name`, x); return x.v === 'icmpv6' ? 'ipv6-icmp' : x.v; }) }; }
      if (w === 'meta' && T[i + 1] && T[i + 1].v === 'nfproto') { i += 2; const o = op(); return { k: 'm', f: 'meta nfproto', o, v: liste(() => nom().v) }; }
      if (['tcp', 'udp', 'th'].includes(w) && T[i + 1] && ['dport', 'sport'].includes(T[i + 1].v)) { i += 2; const f = `${w} ${T[i - 1].v}`, o = op(); return { k: 'm', f, o, v: liste(port) }; }
      if (w === 'tcp' && T[i + 1] && T[i + 1].v === 'flags') { i += 2; const o = op(); return { k: 'm', f: 'tcp flags', o, v: liste(() => nom().v) }; }
      if ((w === 'icmp' || w === 'icmpv6') && T[i + 1] && T[i + 1].v === 'type') { i += 2; const f = `${w} type`, o = op(), D = w === 'icmp' ? ICMP4 : ICMP6; return { k: 'm', f, o, v: liste(() => { const x = nom(); if (D[x.v] === undefined) throw new Err(`Could not parse ${w} type`, x); return x.v; }) }; }
      if (w === 'counter') { i++; const c = { k: 'counter', pk: 0, oc: 0 }; if (est('packets')) { i++; c.pk = +nom().v; prendre('bytes'); c.oc = +nom().v; } return c; }
      if (w === 'log') { i++; const l = { k: 'log' }; while (est('prefix', 'level')) { const k = T[i++].v; l[k] = nom().v; } return l; }
      if (w === 'limit') { i++; prendre('rate'); const l = { k: 'limit', over: false, burst: 5 }; if (est('over')) { i++; l.over = true; } const r = nom(), m = r.v.match(/^(\d+)\/(second|minute|hour|day)$/); if (!m) throw new Err(`syntax error, unexpected ${r.v}`, r); l.n = +m[1]; l.u = m[2]; if (est('burst')) { i++; l.burst = +nom().v; if (est('packets')) i++; } return l; }
      if (w === 'comment') { i++; return { k: 'comment', v: nom().v }; }
      if (['accept', 'drop', 'return', 'continue', 'masquerade'].includes(w)) { i++; return { k: 'v', v: w }; }
      if (w === 'reject') { i++; const r = { k: 'v', v: 'reject' }; if (est('with')) { i++; const ty = nom().v; if (ty === 'tcp') { prendre('reset'); r.avec = 'tcp reset'; } else { if (est('type')) i++; const c = nom(); const D = ty === 'icmp' ? REJ4 : ty === 'icmpv6' ? REJ6 : REJ4; if (D[c.v] === undefined) throw new Err(`syntax error, unexpected ${c.v}`, c); r.avec = `${ty} ${c.v}`; } } return r; }
      if (w === 'jump' || w === 'goto') { i++; return { k: 'v', v: w, cible: nom().v }; }
      if (w === 'snat' || w === 'dnat') { i++; if (est('ip', 'ip6')) i++; prendre('to'); const x = nom(), m = x.v.match(/^\[?([0-9a-fA-F.:]+?)\]?(?::(\d+))?$/); if (!m || !IP.v(m[1])) throw new Err(`syntax error, unexpected ${x.v}`, x); return { k: 'v', v: w, vers: { ip: m[1], port: m[2] ? +m[2] : undefined } }; }
      if (w === 'redirect') { i++; const r = { k: 'v', v: 'redirect', vers: {} }; if (est('to')) { i++; const x = nom(), m = x.v.match(/^:?(\d+)$/); if (!m) throw new Err(`syntax error, unexpected ${x.v}`, x); r.vers.port = +m[1]; } return r; }
      if (['tcp', 'udp', 'th', 'icmp', 'icmpv6', 'ip', 'ip6', 'meta'].includes(w) && T[i + 1] && T[i + 1].t === 'w') { i++; inattendu(); }
      inattendu();
    };
    const prio = () => { const t = nom(); let v = PRIO[t.v] !== undefined ? PRIO[t.v] : /^-?\d+$/.test(t.v) ? +t.v : NaN; if (isNaN(v)) throw new Err(`'${t.v}' is invalid priority in this context.`, t); if (est('+', '-')) { const s = T[i++].v; v += (s === '-' ? -1 : 1) * +nom().v; } return v; };
    const corpsChaine = (c) => { prendre('{'); for (; ;) { sauter(); if (fin()) inattendu(); if (T[i].t === '}') { i++; return; }
      if (est('type')) { i++; c.type = nom().v; if (!['filter', 'nat', 'route'].includes(c.type)) throw new Err(`unknown chain type`, T[i - 1]); prendre('hook'); const h = nom(); if (!HOOKS.includes(h.v)) throw new Err(`unknown chain hook`, h); c.hook = h.v; if (est('device')) { i++; nom(); } prendre('priority'); c.prio = prio(); if (!c.pol) c.pol = 'accept'; continue; }
      if (est('policy')) { i++; const p = nom(); if (!['accept', 'drop'].includes(p.v)) throw new Err(`syntax error, unexpected ${p.v}`, p); c.pol = p.v; continue; }
      if (est('comment')) { i++; nom(); continue; }
      c.regles.push(regle()); } };
    const corpsSet = (s) => { prendre('{'); for (; ;) { sauter(); if (fin()) inattendu(); if (T[i].t === '}') { i++; return; } if (est('type')) { i++; s.type = nom().v; continue; } if (est('flags')) { i++; s.flags = liste(() => nom().v).L; continue; } if (est('elements')) { i++; prendre('='); s.el = liste(() => nom().v).L || []; continue; } if (est('timeout', 'size', 'policy', 'comment')) { i++; nom(); continue; } inattendu(); } };
    const corpsTable = (t) => { prendre('{'); for (; ;) { sauter(); if (fin()) inattendu(); if (T[i].t === '}') { i++; return; } if (est('chain')) { i++; const n = nom(), c = { nom: n.v, regles: [], tok: n }; corpsChaine(c); t.chaines.push(c); continue; } if (est('set')) { i++; const n = nom(), s = { nom: n.v, el: [], tok: n }; corpsSet(s); t.sets.push(s); continue; } if (est('flags', 'comment')) { i++; nom(); continue; } inattendu(); } };
    for (; ;) {
      sauter(); if (fin()) break; const t0 = T[i];
      if (est('define')) { i++; const n = nom().v; prendre('='); const d = i; while (!fin() && T[i].t !== 'nl' && T[i].t !== ';') i++; vars[n] = T.slice(d, i); continue; }
      if (est('include')) { i++; const f = nom(); ops.push({ c: 'include', f: f.v, tok: f }); continue; }
      devel();
      const verbe = est('add', 'create', 'insert', 'delete', 'destroy', 'flush', 'list', 'reset', 'replace') ? T[i++].v : est('table') ? 'add' : null; if (!verbe) inattendu();
      const quoi = nom(); const o = { c: verbe, quoi: quoi.v, tok: t0, toks: {} };
      if (quoi.v === 'ruleset') { if (est(...FAMILLES)) o.fam = T[i++].v; ops.push(o); continue; }
      if (['tables', 'chains', 'sets'].includes(quoi.v) && verbe === 'list') { if (est(...FAMILLES)) o.fam = T[i++].v; ops.push(o); continue; }
      if (!['table', 'chain', 'rule', 'set', 'element', 'counters'].includes(quoi.v)) { i--; inattendu(); }
      o.fam = fam(); const tt = nom(); o.table = tt.v; o.toks.table = tt;
      if (quoi.v === 'table') { if (est('{') && T[i].t === '{') { o.corps = { chaines: [], sets: [] }; corpsTable(o.corps); } ops.push(o); continue; }
      const nn = nom(); o.nom = nn.v; o.toks.nom = nn;
      if (quoi.v === 'chain') { if (T[i] && T[i].t === '{') { o.ch = { nom: nn.v, regles: [] }; corpsChaine(o.ch); } ops.push(o); continue; }
      if (quoi.v === 'set') { if (T[i] && T[i].t === '{') { o.set = { nom: nn.v, el: [] }; corpsSet(o.set); } ops.push(o); continue; }
      if (quoi.v === 'element') { o.el = liste(() => nom().v).L || []; ops.push(o); continue; }
      if (quoi.v === 'rule') { if (est('handle', 'position', 'index')) { const k = T[i++].v, v = nom(); o[k] = +v.v; o.toks.handle = v; } if (verbe !== 'delete' && verbe !== 'list') o.r = regle(); ops.push(o); continue; }
    }
    return ops;
  };

  /* ---------- le modèle : h.nft = { tables, h (prochain numéro) } ---------- */
  const modele = h => h.nft || (h.nft = { tables: [], h: 1 });
  const cloner = m => JSON.parse(JSON.stringify(m));
  const table = (m, fam, n) => m.tables.find(t => t.fam === fam && t.nom === n);
  const prochaine = m => m.h++;
  const pret = r => ({ h: 0, st: r.st.map(s => Object.assign({}, s)) });
  /* applique les opérations au modèle ; renvoie le texte à afficher (pour list) */
  const appliquer = (m, ops, o = {}) => {
    const out = [], pas = (msg, tok) => { throw new Err(msg, tok); };
    for (const x of ops) {
      if (x.c === 'include') { if (!o.lire) pas('include non pris en charge ici', x.tok); const t = o.lire(x.f); if (t === null) pas(`File not found: ${x.f}`, x.tok); appliquer(m, analyser(t, o.vars), o); continue; }
      if (x.quoi === 'ruleset') { if (x.c === 'flush') { m.tables = m.tables.filter(t => x.fam && t.fam !== x.fam); m.videIpt = !x.fam || x.fam; continue; } if (x.c === 'list') { out.push(...rendre(m, Object.assign({}, o, { fam: x.fam }))); continue; } }
      if (x.c === 'list' && x.quoi === 'tables') { for (const t of m.tables) if (!x.fam || t.fam === x.fam) out.push(`table ${t.fam} ${t.nom}`); continue; }
      if (x.c === 'list' && (x.quoi === 'chains' || x.quoi === 'sets')) { for (const t of m.tables) if (!x.fam || t.fam === x.fam) { out.push(`table ${t.fam} ${t.nom} {`); for (const c of (x.quoi === 'chains' ? t.chaines : t.sets)) { out.push(`\t${x.quoi === 'chains' ? 'chain' : 'set'} ${c.nom} {`); if (c.hook) out.push(`\t\ttype ${c.type} hook ${c.hook} priority ${nomPrio(c.prio)}; policy ${c.pol};`); if (c.type && !c.hook) out.push(`\t\ttype ${c.type}`); out.push('\t}'); } out.push('}'); } continue; }
      let T0 = table(m, x.fam, x.table);
      /* la table d'iptables-nft se lit avec nft list, comme les autres (sans y toucher) */
      if (!T0 && x.c === 'list' && !m.videIpt) T0 = (o.extra || []).find(t => t.fam === x.fam && t.nom === x.table) || null;
      const sansTable = () => pas(x.c === 'list' || x.c === 'delete' || x.c === 'flush' ? 'No such file or directory' : 'Could not process rule: No such file or directory', x.toks.table);
      if (x.quoi === 'table') {
        if (x.c === 'add' || x.c === 'create') { if (T0 && x.c === 'create') pas('Could not process rule: File exists', x.toks.table); if (!T0) { T0 = { fam: x.fam, nom: x.table, h: prochaine(m), chaines: [], sets: [] }; m.tables.push(T0); } if (x.corps) { for (const s of x.corps.sets) ajouterSet(m, T0, s); for (const c of x.corps.chaines) ajouterChaine(m, T0, c, pas); } continue; }
        if (!T0) sansTable();
        if (x.c === 'delete' || x.c === 'destroy') { m.tables.splice(m.tables.indexOf(T0), 1); continue; }
        if (x.c === 'flush') { for (const c of T0.chaines) c.regles = []; continue; }
        if (x.c === 'list') { out.push(...rendre({ tables: [T0] }, Object.assign({}, o, { extra: [] }))); continue; }
      }
      if (!T0) sansTable();
      if (x.quoi === 'chain') {
        let C = T0.chaines.find(c => c.nom === x.nom);
        if (x.c === 'add' || x.c === 'create') { if (C && x.c === 'create') pas('Could not process rule: File exists', x.toks.nom); ajouterChaine(m, T0, x.ch || { nom: x.nom, regles: [] }, pas); continue; }
        if (!C) pas(x.c === 'list' ? 'No such file or directory' : 'Could not process rule: No such file or directory', x.toks.nom);
        if (x.c === 'delete' || x.c === 'destroy') { if (C.regles.length) pas('Could not process rule: Device or resource busy', x.toks.nom); if (T0.chaines.some(c => c.regles.some(r => r.st.some(s => s.cible === C.nom)))) pas('Could not process rule: Device or resource busy', x.toks.nom); T0.chaines.splice(T0.chaines.indexOf(C), 1); continue; }
        if (x.c === 'flush') { C.regles = []; continue; }
        if (x.c === 'list') { out.push(...rendre({ tables: [Object.assign({}, T0, { chaines: [C], sets: [] })] }, Object.assign({}, o, { extra: [] }))); continue; }
      }
      if (x.quoi === 'rule') {
        const C = T0.chaines.find(c => c.nom === x.nom); if (!C) pas('Could not process rule: No such file or directory', x.toks.nom);
        if (x.c === 'delete' || x.c === 'destroy') { const k = C.regles.findIndex(r => r.h === x.handle); if (k < 0 || x.handle === undefined) pas('Could not process rule: No such file or directory', x.toks.handle || x.toks.nom); C.regles.splice(k, 1); continue; }
        verifierRegle(T0, x.r, pas);
        const r = { h: prochaine(m), st: x.r.st };
        if (x.c === 'replace') { const k = C.regles.findIndex(q => q.h === x.handle); if (k < 0) pas('Could not process rule: No such file or directory', x.toks.handle); r.h = x.handle; C.regles[k] = r; continue; }
        let k = x.c === 'insert' ? 0 : C.regles.length;
        if (x.handle !== undefined || x.position !== undefined) { const j = C.regles.findIndex(q => q.h === (x.handle !== undefined ? x.handle : x.position)); if (j < 0) pas('Could not process rule: No such file or directory', x.toks.handle); k = x.c === 'insert' ? j : j + 1; }
        if (x.index !== undefined) { if (x.index > C.regles.length) pas('Could not process rule: No such file or directory', x.toks.handle); k = x.c === 'insert' ? x.index : x.index + 1; }
        C.regles.splice(k, 0, r); continue;
      }
      if (x.quoi === 'set') { const S = T0.sets.find(s => s.nom === x.nom); if (x.c === 'add' || x.c === 'create') { ajouterSet(m, T0, x.set || { nom: x.nom, el: [] }); continue; } if (!S) pas('No such file or directory', x.toks.nom); if (x.c === 'delete') { T0.sets.splice(T0.sets.indexOf(S), 1); continue; } if (x.c === 'flush') { S.el = []; continue; } if (x.c === 'list') { out.push(...rendre({ tables: [Object.assign({}, T0, { chaines: [], sets: [S] })] }, o)); continue; } }
      if (x.quoi === 'element') { const S = T0.sets.find(s => s.nom === x.nom); if (!S) pas('Could not process rule: No such file or directory', x.toks.nom); for (const e of x.el) { verifierElement(S, e, x.toks.nom, pas); if (x.c === 'delete') { if (!S.el.includes(e)) pas('Could not process rule: No such file or directory', x.toks.nom); S.el = S.el.filter(v => v !== e); } else if (!S.el.includes(e)) S.el.push(e); } continue; }
      if (x.quoi === 'counters' && x.c === 'reset') { for (const c of T0.chaines) for (const r of c.regles) for (const s of r.st) if (s.k === 'counter') s.pk = s.oc = 0; continue; }
      pas('syntax error', x.tok);
    }
    return out;
  };
  const ajouterSet = (m, T0, s) => { const S = T0.sets.find(x => x.nom === s.nom); if (S) { for (const e of s.el || []) if (!S.el.includes(e)) S.el.push(e); return; } T0.sets.push({ nom: s.nom, h: prochaine(m), type: s.type || 'ipv4_addr', flags: s.flags || [], el: (s.el || []).slice() }); };
  const verifierElement = (S, e, tok, pas) => { if (/addr$/.test(S.type) && !IP.cidr(e.includes('/') ? e : e + '/' + (e.includes(':') ? 128 : 32))) pas(`Could not resolve hostname: Name or service not known`, tok); if (S.type === 'inet_service' && !/^\d+$/.test(e) && SERVICES[e] === undefined) pas('Could not resolve service', tok); };
  const ajouterChaine = (m, T0, c, pas) => { let C = T0.chaines.find(x => x.nom === c.nom); if (!C) { C = { nom: c.nom, h: prochaine(m), regles: [] }; T0.chaines.push(C); } if (c.hook) { Object.assign(C, { type: c.type, hook: c.hook, prio: c.prio, pol: c.pol || 'accept' }); } else if (c.pol && C.hook) C.pol = c.pol; for (const r of c.regles || []) { verifierRegle(T0, r, pas); C.regles.push({ h: prochaine(m), st: r.st }); } };
  const verifierRegle = (T0, r, pas) => { for (const s of r.st) { if (s.k === 'v' && (s.v === 'jump' || s.v === 'goto') && !T0.chaines.some(c => c.nom === s.cible)) pas(`Could not process rule: No such file or directory`, r.tok); if (s.k === 'm' && s.v.set && !T0.sets.some(x => x.nom === s.v.set)) pas(`Could not process rule: No such file or directory`, r.tok); } };

  /* ---------- l'affichage, comme nft list ---------- */
  const nomPrio = p => { for (const k in PRIO) if (PRIO[k] === p) return k; return String(p); };
  const val = (v, f) => { if (v.set) return '@' + v.set; const t = v.L.map(x => Array.isArray(x) ? (x[0] === x[1] ? String(x[0]) : `${x[0]}-${x[1]}`) : x && x.ip ? (x.p === IP.bits(x.ip) ? x.ip : `${x.ip}/${x.p}`) : /^(iif|oif)/.test(f) ? `"${x}"` : x); if (f === 'ct state') return t.join(','); return v.ens || t.length > 1 ? `{ ${t.join(', ')} }` : t[0]; };
  const texteInstr = s => {
    if (s.k === 'm' && s.f === 'raw') return s.txt;
    if (s.k === 'm') return `${s.f}${s.o === '!=' ? ' !=' : ''} ${val(s.v, s.f)}`.replace(/^meta l4proto (\{|ipv6-icmp|icmp|tcp|udp)/, 'meta l4proto $1');
    if (s.k === 'counter') return `counter packets ${s.pk} bytes ${s.oc}`;
    if (s.k === 'log') return 'log' + (s.prefix !== undefined ? ` prefix "${s.prefix}"` : '') + (s.level ? ` level ${s.level}` : '');
    if (s.k === 'limit') return `limit rate ${s.over ? 'over ' : ''}${s.n}/${s.u} burst ${s.burst} packets`;
    if (s.k === 'comment') return `comment "${s.v}"`;
    if (s.v === 'reject') return 'reject' + (s.avec ? ' with ' + s.avec : '');
    if (s.v === 'jump' || s.v === 'goto') return `${s.v} ${s.cible}`;
    if (s.v === 'snat' || s.v === 'dnat') return `${s.v} to ${s.vers.ip.includes(':') && s.vers.port ? `[${s.vers.ip}]` : s.vers.ip}${s.vers.port ? ':' + s.vers.port : ''}`;
    if (s.v === 'redirect') return 'redirect' + (s.vers && s.vers.port ? ` to :${s.vers.port}` : '');
    return s.v;
  };
  /* nft déplace le commentaire à la fin de la règle */
  const texteRegle = r => { const c = r.st.find(s => s.k === 'comment'); return r.st.filter(s => s.k !== 'comment').map(texteInstr).join(' ') + (c ? ` comment "${c.v}"` : ''); };
  const rendre = (m, o = {}) => {
    const L = [], hd = (x) => o.a ? ` # handle ${x}` : '';
    for (const t of (o.extra || []).concat(m.tables)) { if (o.fam && t.fam !== o.fam) continue; if (t.ipt) L.push(`# Warning: table ${t.fam} ${t.nom} is managed by iptables-nft, do not touch!`); L.push(`table ${t.fam} ${t.nom} {${hd(t.h)}`); const B = [];
      for (const s of t.sets) { const b = [`\tset ${s.nom} {${hd(s.h)}`, `\t\ttype ${s.type}`]; if (s.flags && s.flags.length) b.push(`\t\tflags ${s.flags.join(',')}`); if (s.el.length) b.push(`\t\telements = { ${s.el.join(', ')} }`); b.push('\t}'); B.push(b); }
      for (const c of t.chaines) { const b = [`\tchain ${c.nom} {${hd(c.h)}`]; if (c.hook) b.push(`\t\ttype ${c.type} hook ${c.hook} priority ${nomPrio(c.prio)}; policy ${c.pol};`); for (const r of c.regles) b.push(`\t\t${o.s ? texteRegle(r).replace(/counter packets \d+ bytes \d+/g, 'counter') : texteRegle(r)}${hd(r.h)}`); b.push('\t}'); B.push(b); }
      B.forEach((b, k) => { if (k) L.push(''); L.push(...b); }); L.push('}'); }
    return L;
  };
  /* Les règles écrites avec iptables (iptables-nft) apparaissent aussi dans nft list ruleset */
  const depuisIptables = h => { const R = []; for (const [fam, P] of [['ip', h.pare], ['ip6', h.pare6]]) for (const tn of ['filter', 'nat']) { const T = P[tn], ch = Object.keys(T); if (!ch.some(c => T[c].regles.length || (T[c].pol && T[c].pol !== 'ACCEPT') || T[c].pol === null)) continue;
      const HK = { INPUT: 'input', FORWARD: 'forward', OUTPUT: 'output', PREROUTING: 'prerouting', POSTROUTING: 'postrouting' }, PR = { filter: 0, nat: { PREROUTING: -100, OUTPUT: -100, POSTROUTING: 100, INPUT: 100 } };
      R.push({ fam, nom: tn, ipt: true, h: 0, sets: [], chaines: ch.filter(c => T[c].pol === null || T[c].regles.length || T[c].pol !== 'ACCEPT' || tn === 'filter').map(c => ({ nom: c, h: 0, type: T[c].pol === null ? undefined : tn, hook: T[c].pol === null ? undefined : HK[c], prio: tn === 'filter' ? 0 : PR.nat[c], pol: T[c].pol ? T[c].pol.toLowerCase() : undefined, regles: T[c].regles.map(q => ({ h: 0, st: [{ k: 'm', f: 'raw', txt: ipt2nft(q, fam) }] })) })) }); } return R; };
  const ipt2nft = (q, fam) => { const n = k => q.non && q.non[k] ? '!= ' : '', a = c => c.p === IP.bits(c.ip) ? c.ip : `${c.ip}/${c.p}`, pr = q.proto === 'icmpv6' ? 'ipv6-icmp' : q.proto, P = [];
    if (q.iif) P.push(`iifname ${n('iif')}"${q.iif}"`); if (q.oif) P.push(`oifname ${n('oif')}"${q.oif}"`); if (q.src) P.push(`${fam} saddr ${n('src')}${a(q.src)}`); if (q.dst) P.push(`${fam} daddr ${n('dst')}${a(q.dst)}`);
    const pp = l => l.map(z => z[0] === z[1] ? z[0] : `${z[0]}-${z[1]}`), ens = l => l.length > 1 ? `{ ${pp(l).join(', ')} }` : pp(l)[0];
    if (pr && pr !== 'all' && !q.dport && !q.sport && q.icmp === undefined) P.push(`${fam === 'ip' ? 'ip protocol' : 'meta l4proto'} ${n('proto')}${pr}`);
    if (q.sport) P.push(`${pr} sport ${n('sport')}${ens(q.sport)}`); if (q.dport) P.push(`${pr} dport ${n('dport')}${ens(q.dport)}`);
    if (q.icmp !== undefined) { const D = fam === 'ip' ? ICMP4 : ICMP6, nm = Object.keys(D).find(k => D[k] === q.icmp); P.push(`${fam === 'ip' ? 'icmp' : 'icmpv6'} type ${nm || q.icmp}`); } if (q.syn) P.push('tcp flags syn / fin,syn,rst,ack');
    if (q.etats) P.push(`ct state ${n('etats')}${q.etats.map(e => e.toLowerCase()).join(',')}`); P.push(`counter packets ${q.pk || 0} bytes ${q.oc || 0}`);
    const c = q.cible; if (c === 'LOG') P.push('log' + (q.prefixe ? ` prefix "${q.prefixe}"` : '')); else if (c === 'REJECT') P.push(q.avec === 'tcp-reset' ? 'reject with tcp reset' : 'reject'); else if (c === 'MASQUERADE') P.push('masquerade'); else if (c === 'DNAT' || c === 'SNAT') P.push(`${c.toLowerCase()} to ${q.vers.ip || ''}${q.vers.port ? ':' + q.vers.port : ''}`); else if (c === 'REDIRECT') P.push(`redirect to :${q.vers && q.vers.port}`); else if (/^(ACCEPT|DROP|RETURN)$/.test(c)) P.push(c.toLowerCase()); else if (c) P.push(`jump ${c}`);
    return P.join(' '); };

  /* ---------- juger un paquet ---------- */
  const etatCt = (h, c) => { const ic = c.p && c.p.ip && c.p.ip.v === 6 && c.p.icmp; if (ic && [130, 131, 132, 133, 134, 135, 136, 143].includes(ic.type)) return 'untracked'; /* comme le noyau (noct_valid_new) : la découverte des voisins et MLD ne sont pas suivies */ const s = h._suivi(c); return !s ? 'invalid' : s.sens === 'lie' ? 'related' : s.e.vu ? 'established' : 'new'; };
  const protoDe = p => p.tcp ? 'tcp' : p.udp ? 'udp' : p.icmp ? (p.ip.v === 6 ? 'ipv6-icmp' : 'icmp') : '';
  const dans = (v, T0, test) => { if (v.set) { const S = T0.sets.find(s => s.nom === v.set); return !!S && S.el.some(e => test(eltDe(S, e))); } return v.L.some(test); };
  const eltDe = (S, e) => { if (/addr$/.test(S.type)) { const c = IP.cidr(e.includes('/') ? e : e + '/' + (e.includes(':') ? 128 : 32)); return c && { ip: IP.net(c.ip, c.p), p: c.p }; } if (S.type === 'inet_service') { const m = String(e).match(/^(\w+)(?:-(\d+))?$/), a = /^\d+$/.test(m[1]) ? +m[1] : SERVICES[m[1]]; return [a, m[2] ? +m[2] : a]; } return e; };
  const colle = (h, s, c, T0) => {
    const p = c.p, i = p.ip, l = p.tcp || p.udp, f = s.f; let ok;
    if (f === 'ct state') ok = dans(s.v, T0, e => e === etatCt(h, c));
    else if (f === 'iif' || f === 'iifname') ok = dans(s.v, T0, e => e === (c.iif || ''));
    else if (f === 'oif' || f === 'oifname') ok = dans(s.v, T0, e => e === (c.oif || ''));
    else if (/^ip6? [sd]addr$/.test(f)) { const v6 = f.startsWith('ip6'); if ((i.v === 6) !== v6) return false; const a = f.endsWith('saddr') ? i.src : i.dst; ok = dans(s.v, T0, e => !!e && IP.v(e.ip) === i.v && IP.inNet(a, e.ip, e.p)); }
    else if (f === 'ip protocol' || f === 'ip6 nexthdr' || f === 'meta l4proto') { if ((f === 'ip protocol' && i.v !== 4) || (f === 'ip6 nexthdr' && i.v !== 6)) return false; ok = dans(s.v, T0, e => e === protoDe(p)); }
    else if (f === 'meta nfproto') ok = dans(s.v, T0, e => e === (i.v === 6 ? 'ipv6' : 'ipv4'));
    else if (/^(tcp|udp|th) [sd]port$/.test(f)) { const pr = f.split(' ')[0]; if (!l || (pr === 'tcp' && !p.tcp) || (pr === 'udp' && !p.udp)) return false; const n = f.endsWith('dport') ? l.dport : l.sport; ok = dans(s.v, T0, e => n >= e[0] && n <= e[1]); }
    else if (f === 'tcp flags') { if (!p.tcp) return false; const F = { syn: 'S', ack: 'A', fin: 'F', rst: 'R', psh: 'P', urg: 'U' }; ok = dans(s.v, T0, e => p.tcp.flags.includes(F[e] || '?')); }
    else if (f === 'icmp type' || f === 'icmpv6 type') { if (!p.icmp || (f === 'icmp type') !== (i.v === 4)) return false; const D = i.v === 4 ? ICMP4 : ICMP6; ok = dans(s.v, T0, e => D[e] === p.icmp.type); }
    else return true;
    return s.o === '!=' ? !ok : ok;
  };
  const limiter = (h, s) => { const now = h.sim.now, per = UNITES[s.u] / s.n; if (s.tok === undefined) { s.tok = s.burst; s.t = now; } s.tok = Math.min(s.burst, s.tok + Math.max(0, now - s.t) / per); s.t = now; if (s.tok >= 1) { s.tok -= 1; return !s.over; } return s.over; };
  const journal = (h, s, c) => { const p = c.p, l = p.tcp || p.udp, P = p.tcp ? 'TCP' : p.udp ? 'UDP' : p.icmp ? (p.ip.v === 6 ? 'ICMPv6' : 'ICMP') : '?'; (h.noyau = h.noyau || []).push({ t: h.sim.now, l: `${s.prefix || ''}IN=${c.iif || ''} OUT=${c.oif || ''} SRC=${p.ip.src} DST=${p.ip.dst} LEN=${p.ip.len || 60} PROTO=${P}${l ? ` SPT=${l.sport} DPT=${l.dport}` : p.icmp ? ` TYPE=${p.icmp.type}` : ''}${p.tcp ? ' ' + [...p.tcp.flags].map(x => ({ S: 'SYN', A: 'ACK', F: 'FIN', R: 'RST', P: 'PSH' })[x]).filter(Boolean).join(' ') : ''}` }); h.noter(3, 'log', `Pare-feu : paquet noté dans le journal du noyau (${s.prefix || ''}${p.ip.src} → ${p.ip.dst}).`, 'nft log', { jid: c.jid }); };
  /* parcourt une chaîne ; renvoie { v, s, r, ch } ou null si on arrive au bout */
  const parcourir = (h, T0, C, c, prof = 0) => {
    if (prof > 16) return { v: 'drop' };
    for (const r of C.regles) { let va = true; for (const s of r.st) {
      if (s.k === 'm') { if (!colle(h, s, c, T0)) { va = false; break; } continue; }
      if (s.k === 'counter') { s.pk++; s.oc += c.p.ip.len || 60; continue; } if (s.k === 'log') { journal(h, s, c); continue; } if (s.k === 'limit') { if (!limiter(h, s)) { va = false; break; } continue; } if (s.k === 'comment') continue;
      if (s.k === 'v') { if (s.v === 'continue') continue; if (s.v === 'jump' || s.v === 'goto') { const D = T0.chaines.find(x => x.nom === s.cible), q = D && parcourir(h, T0, D, c, prof + 1); if (q && q.v !== 'return') return q; if (s.v === 'goto') return null; va = false; break; } if (s.v === 'return') return { v: 'return' }; return { v: s.v, s, r, ch: C }; } }
      if (!va) continue; }
    return null;
  };
  const familleOk = (t, v) => t.fam === 'inet' || (t.fam === 'ip' && v === 4) || (t.fam === 'ip6' && v === 6);
  const bases = (h, type, hook, v) => { const B = []; for (const t of (h.nft || { tables: [] }).tables) if (familleOk(t, v)) for (const C of t.chaines) if (C.type === type && C.hook === hook) B.push([t, C]); return B.sort((a, b) => a[1].prio - b[1].prio); };
  RX.nft = {
    analyser, appliquer, rendre, modele, cloner, Err, depuisIptables, texteRegle, ICMP4, ICMP6, SERVICES,
    actif: h => !!(h.nft && h.nft.tables.some(t => t.chaines.some(C => C.hook && (C.regles.length || C.type === 'nat' || C.pol === 'drop')))),
    /* filtre : chaque chaîne de base accrochée à ce point doit laisser passer */
    filtrer(h, hook, c) {
      const p = c.p;
      for (const [t, C] of bases(h, 'filter', hook, p.ip.v)) { if (!C.regles.length && C.pol === 'accept') continue;
        const q = parcourir(h, t, C, c), v = q && q.v !== 'return' ? q.v : C.pol, txt = q && q.r ? texteRegle(q.r) : `policy ${C.pol}`, ou = `${t.fam} ${t.nom} ${C.nom}`, ok = v === 'accept';
        h.noter(3, 'pare', ok ? `Pare-feu (nftables, chaîne ${C.nom}) : le paquet a le droit de passer (${q && q.r ? 'règle « ' + txt + ' »' : 'politique accept'}).` : `Pare-feu (nftables, chaîne ${C.nom}) : paquet ${v === 'reject' ? 'refusé, l\'expéditeur est prévenu' : 'jeté en silence'} (${q && q.r ? 'règle « ' + txt + ' »' : 'politique drop de la chaîne'}).`, `nft ${ou} → ${v} (${txt})`, { jid: c.jid, verdict: v.toUpperCase(), chaine: hook.toUpperCase(), n: q && q.r ? C.regles.indexOf(q.r) + 1 : 0 });
        if (ok) continue;
        if (v === 'reject') { const a = q.s.avec || '', six = p.ip.v === 6; if (a === 'tcp reset' && p.tcp && h._tcpRst) h._tcpRst(p, c.jid); else { const nm = a.split(' ')[1]; h._icmpErreur(six ? 1 : 3, six ? (REJ6[nm] !== undefined ? REJ6[nm] : 4) : (REJ4[nm] !== undefined ? REJ4[nm] : 3), p, { iif: c.iif, jid: c.jid }); } }
        return 'DROP'; }
      return 'ACCEPT';
    },
    /* NAT : la première règle de traduction trouvée, au format attendu par le noyau */
    nat(h, hook, c) {
      for (const [t, C] of bases(h, 'nat', hook, c.p.ip.v)) { const q = parcourir(h, t, C, c); if (!q) { if (C.pol === 'drop') return { v: 'DROP' }; continue; } const s = q.s, txt = texteRegle(q.r);
        if (q.v === 'drop') return { v: 'DROP' }; if (q.v === 'accept' || q.v === 'return') return null;
        const V = { masquerade: 'MASQUERADE', snat: 'SNAT', dnat: 'DNAT', redirect: 'REDIRECT' }[q.v]; if (V) return { v: V, regle: { vers: s.vers || {}, texte: txt }, n: C.regles.indexOf(q.r) + 1 }; }
      return null;
    },
  };
})();

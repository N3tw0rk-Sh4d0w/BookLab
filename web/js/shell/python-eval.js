/* Le petit Python, deuxième partie : l'exécution. Tout est générateur, pour qu'un recv() ou un sleep() puisse
   rendre la main au simulateur sans bloquer la page. */
(() => {
  const RX = globalThis.RX, U = RX.util, att = RX.att, Y = RX.py;
  const { Flt, Tup, Bytes, Dict, PySet, Range, Fn, Builtin, Classe, Inst, Lie, Mod, Obj, PyErr, EXC, TYPES, ErrSyntaxe, lever, excOS, typeDe, vrai, egal, cle, dGet, dSet, dict, ens, repr, chaine, formater, pourcent, analyser, num, isInt, sousClasse, estExc, nouvelleExc, idDe } = Y;
  const BRK = { k: 'break' }, CNT = { k: 'continue' }, KBI = { kbi: true };
  const estGen = r => r !== null && typeof r === 'object' && Object.prototype.toString.call(r) === '[object Generator]';
  const isNum = v => isInt(v) || v instanceof Flt;
  const pluriel = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;
  const enumFr = L => L.length === 1 ? L[0] : L.length === 2 ? `${L[0]} and ${L[1]}` : L.slice(0, -1).join(', ') + ', and ' + L[L.length - 1];

  /* ---------- Suggestions « Did you mean » (comme Python 3.12+) ---------- */
  /* La distance de CPython (Python/suggestions.c) : remplacer ou insérer coûte 2, changer seulement la casse coûte 1. */
  const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i * 2]); for (let j = 1; j <= b.length; j++) d[0][j] = j * 2; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 2, d[i][j - 1] + 2, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : a[i - 1].toLowerCase() === b[j - 1].toLowerCase() ? 1 : 2)); return d[a.length][b.length]; };
  const proche = (nom, L) => { let m = null, b = Infinity; for (const c of L) { if (c === nom) continue; const max = Math.floor((nom.length + c.length + 3) * 2 / 6), d = lev(nom, c); if (d <= max && d < b) { b = d; m = c; } } return m; };
  const suggestion = (nom, L) => { const p = proche(nom, L); return p ? `. Did you mean: '${p}'?` : ''; };

  /* ---------- Portées ---------- */
  class Portee { constructor(parent, o) { this.v = new Map(); this.parent = parent; this.glob = parent ? parent.glob : this; if (o) Object.assign(this, o); } }
  /* Les noms qu'une fonction affecte sont locaux à cette fonction : c'est décidé à la lecture, pas à l'exécution. */
  const analyseFn = (corps, params) => {
    const loc = new Set(params.map(p => p.nom)), globaux = new Set(), nonloc = new Set();
    const cible = c => { if (!c) return; if (c.k === 'nom') loc.add(c.v); else if (c.k === 'tuple' || c.k === 'liste') c.elts.forEach(cible); else if (c.k === 'etoile') cible(c.e); };
    const voir = L => { for (const s of L) switch (s.k) {
      case 'assign': s.cibles.forEach(cible); break; case 'aug': cible(s.cible); break; case 'for': cible(s.cible); voir(s.corps); if (s.sinon) voir(s.sinon); break;
      case 'while': voir(s.corps); if (s.sinon) voir(s.sinon); break; case 'if': s.tests.forEach(t => voir(t[1])); if (s.sinon) voir(s.sinon); break;
      case 'try': voir(s.corps); s.handlers.forEach(h => { if (h.nom) loc.add(h.nom); voir(h.corps); }); if (s.sinon) voir(s.sinon); if (s.fin) voir(s.fin); break;
      case 'with': s.items.forEach(i => cible(i[1])); voir(s.corps); break; case 'def': case 'class': loc.add(s.nom); break;
      case 'import': s.noms.forEach(([m, a]) => loc.add(a || m.split('.')[0])); break; case 'from': s.noms.forEach(([n, a]) => n !== '*' && loc.add(a || n)); break;
      case 'del': s.cibles.forEach(cible); break; case 'global': s.noms.forEach(n => globaux.add(n)); break; case 'nonlocal': s.noms.forEach(n => nonloc.add(n)); break; } };
    voir(corps); for (const n of globaux) loc.delete(n); for (const n of nonloc) loc.delete(n); return { loc, globaux, nonloc };
  };
  const chercher = (cls, nom) => { for (let c = cls; c; c = c.base) if (Object.prototype.hasOwnProperty.call(c.attrs, nom)) return c.attrs[nom]; return undefined; };
  const nomExc = c => c.mod === 'builtins' || c.mod === '__main__' ? c.nom : `${c.mod}.${c.nom}`;

  /* ---------- Octets et textes ---------- */
  const utf8 = s => U.utf8(s);
  const decoder = (P, b, enc = 'utf-8', errors = 'strict') => { enc = String(enc).toLowerCase().replace(/_/g, '-');
    if (enc === 'latin-1' || enc === 'latin1' || enc === 'iso-8859-1') return String.fromCharCode(...b);
    if (enc === 'ascii') { let s = ''; for (let i = 0; i < b.length; i++) { if (b[i] > 127) { if (errors === 'strict') lever(P, 'UnicodeDecodeError', `'ascii' codec can't decode byte 0x${b[i].toString(16)} in position ${i}: ordinal not in range(128)`); s += errors === 'ignore' ? '' : '\ufffd'; } else s += String.fromCharCode(b[i]); } return s; }
    if (enc !== 'utf-8' && enc !== 'utf8') lever(P, 'LookupError', `unknown encoding: ${enc}`);
    let s = '', i = 0; while (i < b.length) { const c = b[i]; let n = c < 0x80 ? 0 : (c & 0xe0) === 0xc0 ? 1 : (c & 0xf0) === 0xe0 ? 2 : (c & 0xf8) === 0xf0 ? 3 : -1; let cp = n === 0 ? c : n === 1 ? c & 0x1f : n === 2 ? c & 0x0f : c & 0x07, ok = n >= 0 && !(n === 1 && c < 0xc2);
      let raison = n < 0 || (n === 1 && c < 0xc2) ? 'invalid start byte' : null;
      if (ok) for (let k = 1; k <= n; k++) { if (i + k >= b.length) { ok = false; raison = 'unexpected end of data'; break; } if ((b[i + k] & 0xc0) !== 0x80) { ok = false; raison = 'invalid continuation byte'; break; } cp = (cp << 6) | (b[i + k] & 0x3f); }
      if (!ok) { if (errors === 'strict') lever(P, 'UnicodeDecodeError', `'utf-8' codec can't decode byte 0x${c.toString(16).padStart(2, '0')} in position ${i}: ${raison}`); s += errors === 'ignore' ? '' : errors === 'backslashreplace' ? '\\x' + c.toString(16).padStart(2, '0') : '\ufffd'; i++; continue; }
      s += String.fromCodePoint(cp); i += n + 1; } return s; };
  const encoder = (P, s, enc = 'utf-8') => { enc = String(enc).toLowerCase().replace(/_/g, '-'); if (enc === 'utf-8' || enc === 'utf8') return utf8(s); if (enc === 'ascii' || enc === 'latin-1' || enc === 'latin1') { const lim = enc === 'ascii' ? 128 : 256; return new Uint8Array([...s].map((c, i) => { const k = c.codePointAt(0); if (k >= lim) lever(P, 'UnicodeEncodeError', `'${enc === 'ascii' ? 'ascii' : 'latin-1'}' codec can't encode character '\\u${k.toString(16).padStart(4, '0')}' in position ${i}: ordinal not in range(${lim})`); return k; })); } lever(P, 'LookupError', `unknown encoding: ${enc}`); };
  const octetsDe = (P, v, quoi) => { if (v instanceof Bytes) return v.a; lever(P, 'TypeError', quoi || `a bytes-like object is required, not '${typeDe(v)}'`); };

  /* ---------- Index et tranches ---------- */
  const entier = (P, v, msg) => { if (isInt(v)) return num(v); lever(P, 'TypeError', msg || `'${typeDe(v)}' object cannot be interpreted as an integer`); };
  const tranche = (n, a, b, c) => { const s = c === null || c === undefined ? 1 : c; if (s === 0) throw new Error('step0'); let d, f; if (s > 0) { d = a === null ? 0 : a < 0 ? Math.max(0, n + a) : Math.min(a, n); f = b === null ? n : b < 0 ? Math.max(0, n + b) : Math.min(b, n); } else { d = a === null ? n - 1 : a < 0 ? n + a : Math.min(a, n - 1); f = b === null ? -1 : b < 0 ? Math.max(-1, n + b) : Math.min(b, n - 1); } const I = []; for (let i = d; s > 0 ? i < f : i > f; i += s) I.push(i); return I; };
  class Sl { constructor(a, b, c) { this.a = a; this.b = b; this.c = c; } }

  /* ================= L'interpréteur ================= */
  class Interp {
    constructor(x, o = {}) { this.x = x; this.h = x.h; this.sim = x.sim; this.sources = {}; this.mods = {}; this.pas = 0; this.reveil = null; this.kbi = false; this.socks = new Set(); this.threads = []; this.fd = 3; this.argv = o.argv || ['']; this.dossier = o.dossier || '/'; this.nThread = 0; this.main = { principal: true, prof: 0, nom: 'MainThread' }; }
    /* Toute attente passe par ici : c'est là qu'un Ctrl-C devient KeyboardInterrupt. */
    *att(S, w) { const th = S.th, P = this; if (th.principal && P.kbi) { P.kbi = false; lever(P, 'KeyboardInterrupt'); }
      const res = yield r => { let fini = false, an = null; const fin = v => { if (fini) return; fini = true; if (th.principal && P.reveil === rv) P.reveil = null; r(v); }; const rv = () => { if (an) an(); fin(KBI); }; if (th.principal) P.reveil = rv; an = w(v => fin({ v })); if (fini) return () => { }; return () => { fini = true; if (P.reveil === rv) P.reveil = null; if (an) an(); }; };
      if (res === KBI) { P.kbi = false; lever(P, 'KeyboardInterrupt'); } return res.v; }
    interrompre() { if (this.reveil) this.reveil(); else this.kbi = true; }
    /* Une ligne de l'entrée standard, ou null à la fin. */
    *ligne(S) { const f = this.x.ent; for (; ;) { const i = f.b.indexOf('\n'); if (i >= 0) { const l = f.b.slice(0, i); f.b = f.b.slice(i + 1); return l; } if (f.fini) { if (f.b) { const l = f.b; f.b = ''; return l; } return null; } yield* this.att(S, f._att()); } }

    /* ---------- noms ---------- */
    lire(n, S) { const nom = n.v; if (S.globaux && S.globaux.has(nom)) return this.lireGlob(nom, S);
      let s = S; for (; ;) { if (s.v.has(nom)) return s.v.get(nom); if (s === s.glob) break; if (s === S && s.loc && s.loc.has(nom)) lever(this, 'UnboundLocalError', `cannot access local variable '${nom}' where it is not associated with a value`); s = s.parent; while (s.cls && s !== s.glob) s = s.parent; }
      return this.lireGlob(nom, S); }
    lireGlob(nom, S) { const g = S.glob; if (g.v.has(nom)) return g.v.get(nom); if (BUILTINS.has(nom)) return BUILTINS.get(nom);
      const vus = new Set([...g.v.keys(), ...BUILTINS.keys()]); for (let s = S; s && s !== g; s = s.parent) for (const k of s.v.keys()) vus.add(k);
      lever(this, 'NameError', `name '${nom}' is not defined${suggestion(nom, vus)}`); }
    ecrireNom(nom, v, S) { if (S.globaux && S.globaux.has(nom)) S.glob.v.set(nom, v); else if (S.nonloc && S.nonloc.has(nom)) { let s = S.parent; while (s !== s.glob && !s.v.has(nom)) s = s.parent; s.v.set(nom, v); } else S.v.set(nom, v); }

    /* ---------- attributs ---------- */
    getattr(v, nom, opt) {
      if (v instanceof Inst) { if (v.d.has(nom)) return v.d.get(nom); const a = chercher(v.cls, nom); if (a !== undefined) return a instanceof Fn ? new Lie(a, v) : a; if (nom === '__class__') return v.cls; if (nom === '__dict__') return dict(this, [...v.d]); if (estExc(v) && nom === 'add_note') return null; if (opt) return undefined; lever(this, 'AttributeError', `'${v.cls.nom}' object has no attribute '${nom}'${suggestion(nom, [...v.d.keys(), ...Object.keys(v.cls.attrs)])}`); }
      if (v instanceof Classe) { const a = chercher(v, nom); if (a !== undefined) return a; if (nom === '__name__') return v.nom; if (opt) return undefined; lever(this, 'AttributeError', `type object '${v.nom}' has no attribute '${nom}'`); }
      if (v instanceof Mod) { if (Object.prototype.hasOwnProperty.call(v.attrs, nom)) return v.attrs[nom]; if (nom === '__name__') return v.nom; if (opt) return undefined; lever(this, 'AttributeError', `module '${v.nom}' has no attribute '${nom}'${suggestion(nom, Object.keys(v.attrs))}`); }
      if (v instanceof Obj) { if (v.props && v.props[nom]) return v.props[nom](this, v); if (Object.prototype.hasOwnProperty.call(v.d, nom)) return v.d[nom]; const m = v.meth[nom]; if (m) return Object.assign(new Builtin(nom, m), { self: v, lie: true }); }
      const t = typeDe(v), T = METH[t] || (v instanceof Bytes ? METH.bytes : null); if (T && T[nom]) return Object.assign(new Builtin(nom, T[nom]), { self: v, lie: true });
      if (v instanceof Builtin && TYPES.get(v.nom) === v && STATIQUES[v.nom] && STATIQUES[v.nom][nom]) return new Builtin(nom, STATIQUES[v.nom][nom]);
      if (v instanceof Builtin && TYPES.get(v.nom) === v && METH[v.nom] && METH[v.nom][nom]) { const m = METH[v.nom][nom]; return new Builtin(nom, (P, a, kw, S) => { if (!a.length || typeDe(a[0]) !== v.nom) lever(P, 'TypeError', `unbound method ${v.nom}.${nom}() needs an argument`); return m(P, a.slice(1), kw, S, a[0]); }); }
      if ((v instanceof Fn || v instanceof Builtin) && nom === '__name__') return v.nom;
      if (opt) return undefined;
      lever(this, 'AttributeError', `'${t}' object has no attribute '${nom}'${suggestion(nom, Object.keys(T || (v instanceof Obj ? v.meth : {})))}`); }
    setattr(v, nom, x) { if (v instanceof Inst) { v.d.set(nom, x); return; } if (v instanceof Classe) { v.attrs[nom] = x; return; } if (v instanceof Mod) { v.attrs[nom] = x; return; } if (v instanceof Obj && v.ecrire) { v.ecrire(this, nom, x); return; } if (v instanceof Fn) { v[nom] = x; return; } lever(this, 'AttributeError', `'${typeDe(v)}' object has no attribute '${nom}' and no __dict__ for setting new attributes`); }

    /* ---------- str() et repr() qui savent appeler __str__ ---------- */
    *chaineG(v, S) { if (v instanceof Inst) { const f = chercher(v.cls, '__str__') || chercher(v.cls, '__repr__'); if (f instanceof Fn) return yield* this.appeler(new Lie(f, v), [], {}, S); } if (typeof v !== 'string' && avecInst(v)) return yield* this.reprG(v, S); return chaine(v); }
    *reprG(v, S) { if (v instanceof Inst) { const f = chercher(v.cls, '__repr__'); if (f instanceof Fn) return yield* this.appeler(new Lie(f, v), [], {}, S); return repr(v); } if (!avecInst(v)) return repr(v); const L = [];
      if (Array.isArray(v) || v instanceof Tup) { for (const e of v.a || v) L.push(yield* this.reprG(e, S)); return Array.isArray(v) ? '[' + L.join(', ') + ']' : L.length === 1 ? `(${L[0]},)` : '(' + L.join(', ') + ')'; }
      if (v instanceof Dict) { for (const [k, x] of v.m.values()) L.push((yield* this.reprG(k, S)) + ': ' + (yield* this.reprG(x, S))); return '{' + L.join(', ') + '}'; } return repr(v); }

    /* ---------- itération ---------- */
    iterer(v) {
      if (typeof v === 'string') return v[Symbol.iterator](); if (Array.isArray(v)) { let i = 0; return { next: () => i < v.length ? { value: v[i++] } : { done: true } }; }
      if (v instanceof Tup) return v.a[Symbol.iterator](); if (v instanceof Bytes) return v.a[Symbol.iterator](); if (v instanceof Dict) return [...v.m.values()].map(e => e[0])[Symbol.iterator](); if (v instanceof PySet) return [...v.m.values()][Symbol.iterator](); if (v instanceof Range) return v[Symbol.iterator]();
      if (v instanceof Obj && v.iter) return v.iter(this);
      lever(this, 'TypeError', `'${typeDe(v)}' object is not iterable`); }
    liste(v) { if (Array.isArray(v)) return v.slice(); if (v instanceof Tup) return v.a.slice(); const r = [], it = this.iterer(v); for (let e = it.next(); !e.done; e = it.next()) r.push(e.value); return r; }
    longueur(v) { if (typeof v === 'string') return [...v].length; if (Array.isArray(v)) return v.length; if (v instanceof Tup) return v.a.length; if (v instanceof Bytes) return v.a.length; if (v instanceof Dict || v instanceof PySet) return v.m.size; if (v instanceof Range) return v.length; if (v instanceof Obj && v.len) return v.len(); lever(this, 'TypeError', `object of type '${typeDe(v)}' has no len()`); }

    /* ---------- opérateurs ---------- */
    binop(op, a, b) {
      if (isNum(a) && isNum(b)) { const f = a instanceof Flt || b instanceof Flt, x = num(a), y = num(b), F = r => f ? new Flt(r) : r;
        switch (op) { case '+': return F(x + y); case '-': return F(x - y); case '*': return F(x * y);
          case '/': if (y === 0) lever(this, 'ZeroDivisionError', 'division by zero'); return new Flt(x / y);
          case '//': if (y === 0) lever(this, 'ZeroDivisionError', f ? 'float floor division by zero' : 'integer division or modulo by zero'); return F(Math.floor(x / y));
          case '%': if (y === 0) lever(this, 'ZeroDivisionError', f ? 'float modulo by zero' : 'integer modulo by zero'); return F(x - y * Math.floor(x / y));
          case '**': if (x === 0 && y < 0) lever(this, 'ZeroDivisionError', 'zero to a negative power'); return f || y < 0 ? new Flt(x ** y) : x ** y;
          case '<<': case '>>': case '&': case '|': case '^': if (f) break; if (op === '<<') { if (y < 0) lever(this, 'ValueError', 'negative shift count'); return x * 2 ** y; } if (op === '>>') { if (y < 0) lever(this, 'ValueError', 'negative shift count'); return Math.floor(x / 2 ** y); } { const X = BigInt(x), Y2 = BigInt(y); return Number(op === '&' ? X & Y2 : op === '|' ? X | Y2 : X ^ Y2); } } }
      if (op === '+') { if (typeof a === 'string') { if (typeof b === 'string') return a + b; lever(this, 'TypeError', `can only concatenate str (not "${typeDe(b)}") to str`); }
        if (Array.isArray(a)) { if (Array.isArray(b)) return a.concat(b); lever(this, 'TypeError', `can only concatenate list (not "${typeDe(b)}") to list`); }
        if (a instanceof Tup) { if (b instanceof Tup) return new Tup(a.a.concat(b.a)); lever(this, 'TypeError', `can only concatenate tuple (not "${typeDe(b)}") to tuple`); }
        if (a instanceof Bytes) { if (b instanceof Bytes) return new Bytes(U.concat(a.a, b.a), a.mut); lever(this, 'TypeError', `can't concat ${typeDe(b)} to ${typeDe(a)}`); } }
      if (op === '*') { const rep = (s, n) => { n = Math.max(0, num(n)); return s; }; if ((typeof a === 'string' || Array.isArray(a) || a instanceof Tup || a instanceof Bytes) && isInt(b)) return this.repeter(a, num(b)); if ((typeof b === 'string' || Array.isArray(b) || b instanceof Tup || b instanceof Bytes) && isInt(a)) return this.repeter(b, num(a)); void rep;
        if ((typeof a === 'string' || Array.isArray(a)) && !isInt(b)) lever(this, 'TypeError', `can't multiply sequence by non-int of type '${typeDe(b)}'`); }
      if (op === '%' && typeof a === 'string') return pourcent(this, a, b);
      if (op === '%' && a instanceof Bytes) return new Bytes([...pourcent(this, String.fromCharCode(...a.a), b instanceof Bytes ? String.fromCharCode(...b.a) : b instanceof Tup ? new Tup(b.a.map(e => e instanceof Bytes ? String.fromCharCode(...e.a) : e)) : b)].map(c => c.charCodeAt(0) & 255));
      if (a instanceof PySet && b instanceof PySet) { const r = new PySet(); if (op === '|') { for (const [k, v] of a.m) r.m.set(k, v); for (const [k, v] of b.m) r.m.set(k, v); return r; } if (op === '&') { for (const [k, v] of a.m) if (b.m.has(k)) r.m.set(k, v); return r; } if (op === '-') { for (const [k, v] of a.m) if (!b.m.has(k)) r.m.set(k, v); return r; } if (op === '^') { for (const [k, v] of a.m) if (!b.m.has(k)) r.m.set(k, v); for (const [k, v] of b.m) if (!a.m.has(k)) r.m.set(k, v); return r; } }
      if (a instanceof Dict && b instanceof Dict && op === '|') { const r = new Dict(a); for (const [k, v] of b.m) r.m.set(k, v); return r; }
      if (a instanceof Obj && a.op && a.op[op]) return a.op[op](this, a, b);
      lever(this, 'TypeError', `unsupported operand type(s) for ${op === '**' ? '** or pow()' : op}: '${typeDe(a)}' and '${typeDe(b)}'`); }
    repeter(s, n) { n = Math.max(0, n); if (typeof s === 'string') return s.repeat(n); if (Array.isArray(s)) { const r = []; for (let i = 0; i < n; i++) r.push(...s); return r; } if (s instanceof Tup) { const r = []; for (let i = 0; i < n; i++) r.push(...s.a); return new Tup(r); } const r = new Uint8Array(s.a.length * n); for (let i = 0; i < n; i++) r.set(s.a, i * s.a.length); return new Bytes(r, s.mut); }
    comparer(a, b, op) {
      if (isNum(a) && isNum(b)) { const x = num(a), y = num(b); return x < y ? -1 : x > y ? 1 : 0; }
      if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
      if ((Array.isArray(a) && Array.isArray(b)) || (a instanceof Tup && b instanceof Tup) || (a instanceof Bytes && b instanceof Bytes)) { const x = a.a || a, y = b.a || b; for (let i = 0; i < Math.min(x.length, y.length); i++) { if (egal(x[i], y[i])) continue; return this.comparer(x[i], y[i], op); } return x.length - y.length; }
      if (a instanceof Obj && a.cmp && b instanceof Obj && b.type === a.type) return a.cmp(b);
      lever(this, 'TypeError', `'${op}' not supported between instances of '${typeDe(a)}' and '${typeDe(b)}'`); }
    contient(c, v) {
      if (typeof c === 'string') { if (typeof v !== 'string') lever(this, 'TypeError', `'in <string>' requires string as left operand, not ${typeDe(v)}`); return c.includes(v); }
      if (Array.isArray(c)) return c.some(e => egal(e, v)); if (c instanceof Tup) return c.a.some(e => egal(e, v));
      if (c instanceof Dict || c instanceof PySet) return c.m.has(cle(this, v));
      if (c instanceof Bytes) { if (isInt(v)) return c.a.includes(num(v)); const s = octetsDe(this, v, `a bytes-like object is required, not '${typeDe(v)}'`); return U.hex(c.a).includes(U.hex(s)) && chercherOctets(c.a, s) >= 0; }
      if (c instanceof Range) { if (!isInt(v)) return false; const x = num(v); return c.s > 0 ? x >= c.a && x < c.b && (x - c.a) % c.s === 0 : x <= c.a && x > c.b && (c.a - x) % -c.s === 0; }
      if (c instanceof Obj && c.contient) return c.contient(this, v);
      if (c instanceof Obj && c.iter) return this.liste(c).some(e => egal(e, v));
      lever(this, 'TypeError', `argument of type '${typeDe(c)}' is not iterable`); }
    unop(op, v) { if (op === 'not') return !vrai(v); if (isNum(v)) { const f = v instanceof Flt, x = num(v); if (op === '-') return f ? new Flt(-x) : -x; if (op === '+') return f ? v : x; if (op === '~' && !f) return -x - 1; } lever(this, 'TypeError', `bad operand type for unary ${op}: '${typeDe(v)}'`); }

    /* ---------- indices ---------- */
    indexer(v, i) {
      const seq = typeof v === 'string' || Array.isArray(v) || v instanceof Tup || v instanceof Bytes || v instanceof Range;
      if (seq) { const L = typeof v === 'string' ? v : v instanceof Range ? [...v] : v.a || v, n = L.length;
        if (i instanceof Sl) { const [a, b, c] = [i.a, i.b, i.c].map(x => x === null ? null : entier(this, x, 'slice indices must be integers or None or have an __index__ method')); if (c === 0) lever(this, 'ValueError', 'slice step cannot be zero'); const I = tranche(n, a, b, c);
          if (typeof v === 'string') return I.map(k => L[k]).join(''); if (v instanceof Bytes) return new Bytes(I.map(k => L[k]), v.mut); if (v instanceof Tup) return new Tup(I.map(k => L[k])); if (v instanceof Range) return I.map(k => L[k]); return I.map(k => L[k]); }
        if (!isInt(i)) lever(this, 'TypeError', typeof v === 'string' ? `string indices must be integers, not '${typeDe(i)}'` : `${v instanceof Bytes ? 'byte' : typeDe(v)} indices must be integers or slices, not ${typeDe(i)}`);
        let k = num(i); if (k < 0) k += n; if (k < 0 || k >= n) lever(this, 'IndexError', `${typeof v === 'string' ? 'string' : v instanceof Tup ? 'tuple' : v instanceof Range ? 'range object' : v instanceof Bytes ? 'index' : 'list'} index out of range`.replace('index index', 'index'));
        return L[k]; }
      if (v instanceof Dict) { const r = dGet(v, this, i); if (r === undefined) { const e = nouvelleExc(EXC.KeyError, [i]); throw new PyErr(e); } return r; }
      if (v instanceof Obj && v.getitem) return v.getitem(this, i);
      if (v instanceof Builtin && TYPES.get(v.nom) === v) return v; /* list[int] dans une annotation */
      lever(this, 'TypeError', `'${typeDe(v)}' object is not subscriptable`); }
    setitem(v, i, x) {
      if (Array.isArray(v) || (v instanceof Bytes && v.mut)) { const L = v.a || v;
        if (i instanceof Sl) { const I = tranche(L.length, i.a, i.b, i.c), nv = v instanceof Bytes ? [...octetsDe(this, x)] : this.liste(x); if ((i.c || 1) === 1) { const d = I.length ? I[0] : Math.min(L.length, i.a === null ? 0 : i.a < 0 ? Math.max(0, L.length + i.a) : i.a); if (Array.isArray(v)) v.splice(d, I.length, ...nv); else { const a = [...v.a]; a.splice(d, I.length, ...nv); v.a = new Uint8Array(a); } return; } if (I.length !== nv.length) lever(this, 'ValueError', `attempt to assign sequence of size ${nv.length} to extended slice of size ${I.length}`); I.forEach((k, j) => { L[k] = nv[j]; }); return; }
        let k = entier(this, i, `${Array.isArray(v) ? 'list' : 'bytearray'} indices must be integers or slices, not ${typeDe(i)}`); if (k < 0) k += L.length; if (k < 0 || k >= L.length) lever(this, 'IndexError', `${Array.isArray(v) ? 'list' : 'bytearray'} assignment index out of range`);
        if (v instanceof Bytes) { if (!isInt(x)) lever(this, 'TypeError', `'${typeDe(x)}' object cannot be interpreted as an integer`); if (num(x) < 0 || num(x) > 255) lever(this, 'ValueError', 'byte must be in range(0, 256)'); } L[k] = x instanceof Flt ? x : v instanceof Bytes ? num(x) : x; return; }
      if (v instanceof Dict) { dSet(v, this, i, x); return; } if (v instanceof Obj && v.setitem) { v.setitem(this, i, x); return; }
      lever(this, 'TypeError', `'${typeDe(v)}' object does not support item assignment`); }
    delitem(v, i) { if (Array.isArray(v)) { if (i instanceof Sl) { const I = new Set(tranche(v.length, i.a, i.b, i.c)); const r = v.filter((_, k) => !I.has(k)); v.length = 0; v.push(...r); return; } let k = entier(this, i); if (k < 0) k += v.length; if (k < 0 || k >= v.length) lever(this, 'IndexError', 'list assignment index out of range'); v.splice(k, 1); return; }
      if (v instanceof Dict) { const c = cle(this, i); if (!v.m.has(c)) throw new PyErr(nouvelleExc(EXC.KeyError, [i])); v.m.delete(c); return; } lever(this, 'TypeError', `'${typeDe(v)}' object doesn't support item deletion`); }

    /* ================= expressions ================= */
    *ev(n, S) {
      switch (n.k) {
        case 'const': return n.v;
        case 'nom': return this.lire(n, S);
        case 'attr': return this.getattr(yield* this.ev(n.e, S), n.nom);
        case 'indice': { const v = yield* this.ev(n.e, S); return this.indexer(v, yield* this.evIndice(n.i, S)); }
        case 'appel': return yield* this.evAppel(n, S);
        case 'bin': { const a = yield* this.ev(n.g, S), b = yield* this.ev(n.d, S); if (a instanceof Inst) { const f = chercher(a.cls, { '+': '__add__', '-': '__sub__', '*': '__mul__', '==': '__eq__' }[n.op]); if (f instanceof Fn) return yield* this.appeler(new Lie(f, a), [b], {}, S); } return this.binop(n.op, a, b); }
        case 'un': return this.unop(n.op, yield* this.ev(n.e, S));
        case 'bool': { let v; for (const e of n.v) { v = yield* this.ev(e, S); if (n.op === 'and' ? !vrai(v) : vrai(v)) return v; } return v; }
        case 'cmp': { let g = yield* this.ev(n.g, S); for (let i = 0; i < n.ops.length; i++) { const d = yield* this.ev(n.d[i], S), o = n.ops[i]; let r;
            if (o === '==') r = g instanceof Inst && chercher(g.cls, '__eq__') instanceof Fn ? vrai(yield* this.appeler(new Lie(chercher(g.cls, '__eq__'), g), [d], {}, S)) : egal(g, d); else if (o === '!=') r = !egal(g, d); else if (o === 'is') r = g === d || (g === null && d === undefined) || (g === undefined && d === null); else if (o === 'is not') r = !(g === d || (g == null && d == null)); else if (o === 'in') r = this.contient(d, g); else if (o === 'not in') r = !this.contient(d, g);
            else { const c = this.comparer(g, d, o); r = o === '<' ? c < 0 : o === '>' ? c > 0 : o === '<=' ? c <= 0 : c >= 0; }
            if (!r) return false; g = d; } return true; }
        case 'ifexp': return vrai(yield* this.ev(n.test, S)) ? yield* this.ev(n.a, S) : yield* this.ev(n.b, S);
        case 'fstr': { let s = ''; for (const p of n.parts) { if (typeof p === 'string') { s += p; continue; } let v = yield* this.ev(p.e, S); let spec = ''; if (p.spec) for (const q of p.spec) spec += typeof q === 'string' ? q : formater(this, yield* this.ev(q.e, S), '');
            if (p.conv === 'r') v = yield* this.reprG(v, S); else if (p.conv === 's' || (!spec && v instanceof Inst)) v = yield* this.chaineG(v, S); else if (p.conv === 'a') v = repr(v).replace(/[^\x00-\x7f]/g, c => '\\x' + c.charCodeAt(0).toString(16));
            s += spec ? formater(this, v, spec) : chaine(v); } return s; }
        case 'liste': return yield* this.elements(n.elts, S);
        case 'tuple': return new Tup(yield* this.elements(n.elts, S));
        case 'ens': return ens(this, yield* this.elements(n.elts, S));
        case 'dict': { const d = new Dict(); for (let i = 0; i < n.cles.length; i++) { const k = yield* this.ev(n.cles[i], S); dSet(d, this, k, yield* this.ev(n.vals[i], S)); } return d; }
        case 'comp': return yield* this.comp(n, S);
        case 'lambda': { const f = new Fn('<lambda>', n.params, n.corps, S, { fichier: S.fr.fichier }, true); f.qual = '<lambda>'; f.ana = n.ana || (n.ana = analyseFn([], n.params)); f.defs = yield* this.defauts(n.params, S); f.l = n.l; return f; }
        case 'etoile': lever(this, 'SyntaxError', "can't use starred expression here"); break;
        case 'tranche': return yield* this.evIndice(n, S);
      }
      throw new Error('nœud inconnu ' + n.k); }
    *evIndice(i, S) { if (i.k === 'tranche') return new Sl(i.a ? yield* this.ev(i.a, S) : null, i.b ? yield* this.ev(i.b, S) : null, i.c ? yield* this.ev(i.c, S) : null); if (i.k === 'tuple' && i.elts.some(e => e.k === 'tranche')) { const L = []; for (const e of i.elts) L.push(yield* this.evIndice(e, S)); return new Tup(L); } return yield* this.ev(i, S); }
    *elements(L, S) { const r = []; for (const e of L) { if (e.k === 'etoile') r.push(...this.liste(yield* this.ev(e.e, S))); else r.push(yield* this.ev(e, S)); } return r; }
    *defauts(params, S) { const d = {}; for (const p of params) if (p.def) d[p.nom] = yield* this.ev(p.def, S); return d; }
    *comp(n, S) {
      const C = new Portee(S, { th: S.th, fr: S.fr }); C.glob = S.glob; const out = n.genre === 'dict' ? new Dict() : [];
      const P = this; function* tour(k) { if (k === n.gens.length) { if (n.genre === 'dict') dSet(out, P, yield* P.ev(n.cle, C), yield* P.ev(n.elt, C)); else out.push(yield* P.ev(n.elt, C)); return; }
        const g = n.gens[k], it = P.iterer(yield* P.ev(g.iter, k === 0 ? S : C)); for (let e = it.next(); !e.done; e = it.next()) { yield* P.affecter(g.cible, e.value, C); let ok = true; for (const c of g.conds) if (!vrai(yield* P.ev(c, C))) { ok = false; break; } if (ok) yield* tour(k + 1); } }
      /* les variables de la compréhension restent dedans, mais les autres noms se lisent dans la portée qui l'entoure */
      C.lire = true; yield* tour(0);
      if (n.genre === 'ens') return ens(this, out); if (n.genre === 'gen') return gen(out, '<genexpr>'); return out; }

    /* ---------- appels ---------- */
    *evAppel(n, S) {
      const f = yield* this.ev(n.f, S), args = [], kw = Object.create(null);
      for (const a of n.args) { if (a.etoile === 1) args.push(...this.liste(yield* this.ev(a.e, S))); else if (a.etoile === 2) { const d = yield* this.ev(a.e, S); if (!(d instanceof Dict)) lever(this, 'TypeError', `argument after ** must be a mapping, not ${typeDe(d)}`); for (const [k, v] of d.m.values()) kw[k] = v; } else if (a.nom) kw[a.nom] = yield* this.ev(a.e, S); else args.push(yield* this.ev(a.e, S)); }
      return yield* this.appeler(f, args, kw, S); }
    *appeler(f, args, kw = {}, S) {
      if (f instanceof Fn) return yield* this.appelerFn(f, args, kw, S);
      if (f instanceof Lie) return yield* this.appeler(f.f, [f.self, ...args], kw, S);
      if (f instanceof Builtin) { const r = f.f(this, args, kw, S, f.self); return estGen(r) ? yield* r : r; }
      if (f instanceof Classe) return yield* this.instancier(f, args, kw, S);
      if (f instanceof Inst) { const c = chercher(f.cls, '__call__'); if (c instanceof Fn) return yield* this.appelerFn(c, [f, ...args], kw, S); }
      lever(this, 'TypeError', `'${typeDe(f)}' object is not callable`); }
    lier(f, args, kw) {
      const P = f.params, res = new Map(), q = f.qual || f.nom; let i = 0, var1 = null, var2 = null; const pos = P.filter(p => !p.etoile);
      let k = 0; for (const p of P) { if (p.etoile === 1) { var1 = p.nom; break; } if (p.etoile === 2) { var2 = p.nom; break; } if (i < args.length) res.set(p.nom, args[i++]); k++; }
      for (const p of P) if (p.etoile === 2) var2 = p.nom;
      if (var1) { res.set(var1, new Tup(args.slice(i))); i = args.length; }
      if (i < args.length) { const nd = pos.filter(p => p.def).length, max = pos.length, min = max - nd; lever(this, 'TypeError', `${q}() takes ${nd ? `from ${min} to ${max}` : max} positional argument${max > 1 || nd ? 's' : ''} but ${args.length} ${args.length > 1 ? 'were' : 'was'} given`); }
      const extra = new Dict(); for (const c in kw) { const p = pos.find(p => p.nom === c); if (p) { if (res.has(c)) lever(this, 'TypeError', `${q}() got multiple values for argument '${c}'`); res.set(c, kw[c]); } else if (var2) dSet(extra, this, c, kw[c]); else lever(this, 'TypeError', `${q}() got an unexpected keyword argument '${c}'`); }
      const manque = []; for (const p of pos) if (!res.has(p.nom)) { if (p.nom in f.defs) res.set(p.nom, f.defs[p.nom]); else manque.push(`'${p.nom}'`); }
      if (manque.length) lever(this, 'TypeError', `${q}() missing ${manque.length} required positional argument${manque.length > 1 ? 's' : ''}: ${enumFr(manque)}`);
      if (var2) res.set(var2, extra); void k; return res; }
    *appelerFn(f, args, kw, Sa) {
      const a = f.ana, S = new Portee(f.portee, { loc: a.loc, globaux: a.globaux, nonloc: a.nonloc, th: Sa.th, fnCls: f.cls, fr: { nom: f.nom, fichier: f.fichier, l: f.l } });
      S.v = this.lier(f, args, kw); if (f.cls && args.length) S.soi = args[0];
      const th = Sa.th; if (th.prof >= 160) lever(this, 'RecursionError', 'maximum recursion depth exceeded'); th.prof++;
      try { if (f.expr) return yield* this.ev(f.corps, S); const r = yield* this.bloc(f.corps, S); return r && r.k === 'ret' ? r.v : null; }
      catch (e) { if (e instanceof PyErr) noter(e, S.fr); throw e; }
      finally { th.prof--; } }
    *instancier(cls, args, kw, S) {
      const i = new Inst(cls), init = chercher(cls, '__init__');
      if (sousClasse(cls, EXC.BaseException)) { i.d.set('args', new Tup(args)); if (cls.os || sousClasse(cls, EXC.OSError)) { if (args.length >= 2) { i.os = true; i.d.set('errno', args[0]); i.d.set('strerror', args[1]); } else { i.d.set('errno', null); i.d.set('strerror', null); } } if (init instanceof Fn) yield* this.appelerFn(init, [i, ...args], kw, S); return i; }
      if (init instanceof Fn) { const r = yield* this.appelerFn(init, [i, ...args], kw, S); if (r !== null && r !== undefined) lever(this, 'TypeError', `__init__() should return None, not '${typeDe(r)}'`); }
      else if (args.length || Object.keys(kw).length) lever(this, 'TypeError', `${cls.nom}() takes no arguments`);
      return i; }

    /* ---------- affectations ---------- */
    *affecter(c, v, S) {
      switch (c.k) {
        case 'nom': if (S.lire && !S.v.has(c.v)) { S.v.set(c.v, v); return; } this.ecrireNom(c.v, v, S); return;
        case 'attr': this.setattr(yield* this.ev(c.e, S), c.nom, v); return;
        case 'indice': { const o = yield* this.ev(c.e, S); this.setitem(o, yield* this.evIndice(c.i, S), v); return; }
        case 'tuple': case 'liste': {
          if (!(typeof v === 'string' || Array.isArray(v) || v instanceof Tup || v instanceof Bytes || v instanceof Dict || v instanceof PySet || v instanceof Range || (v instanceof Obj && v.iter))) lever(this, 'TypeError', `cannot unpack non-iterable ${typeDe(v)} object`);
          const L = this.liste(v), E = c.elts, et = E.findIndex(e => e.k === 'etoile');
          if (et < 0) { if (L.length > E.length) lever(this, 'ValueError', `too many values to unpack (expected ${E.length})`); if (L.length < E.length) lever(this, 'ValueError', `not enough values to unpack (expected ${E.length}, got ${L.length})`); for (let i = 0; i < E.length; i++) yield* this.affecter(E[i], L[i], S); return; }
          const apres = E.length - et - 1; if (L.length < E.length - 1) lever(this, 'ValueError', `not enough values to unpack (expected at least ${E.length - 1}, got ${L.length})`);
          for (let i = 0; i < et; i++) yield* this.affecter(E[i], L[i], S); yield* this.affecter(E[et].e, L.slice(et, L.length - apres), S); for (let i = 0; i < apres; i++) yield* this.affecter(E[et + 1 + i], L[L.length - apres + i], S); return; }
        case 'etoile': lever(this, 'SyntaxError', 'starred assignment target must be in a list or tuple'); break;
      }
      lever(this, 'SyntaxError', 'cannot assign to expression'); }

    /* ================= instructions ================= */
    *bloc(L, S) { for (const st of L) { const r = yield* this.instr(st, S); if (r) return r; } }
    *instr(st, S) {
      S.fr.l = st.l; if (++this.pas % 2500 === 0) yield* this.att(S, att.dormir(this.sim, 1));
      switch (st.k) {
        case 'expr': { const v = yield* this.ev(st.e, S); if (this.repl && S === S.glob && v !== null && v !== undefined) { this.x.out((yield* this.reprG(v, S)) + '\n'); S.v.set('_', v); } return; }
        case 'assign': { const v = yield* this.ev(st.v, S); for (const c of st.cibles) yield* this.affecter(c, v, S); return; }
        case 'aug': { const c = st.cible; let o, i, cur;
          if (c.k === 'nom') cur = this.lire(c, S); else if (c.k === 'attr') { o = yield* this.ev(c.e, S); cur = this.getattr(o, c.nom); } else { o = yield* this.ev(c.e, S); i = yield* this.evIndice(c.i, S); cur = this.indexer(o, i); }
          const v = yield* this.ev(st.v, S); let r;
          if (st.op === '+' && Array.isArray(cur)) { cur.push(...this.liste(v)); r = cur; } else if (st.op === '+' && cur instanceof Bytes && cur.mut) { cur.a = U.concat(cur.a, octetsDe(this, v)); r = cur; } else r = this.binop(st.op, cur, v);
          if (c.k === 'nom') this.ecrireNom(c.v, r, S); else if (c.k === 'attr') this.setattr(o, c.nom, r); else this.setitem(o, i, r); return; }
        case 'pass': case 'global': case 'nonlocal': return;
        case 'break': return BRK; case 'continue': return CNT;
        case 'return': return { k: 'ret', v: st.v ? yield* this.ev(st.v, S) : null };
        case 'if': { for (const [t, b] of st.tests) if (vrai(yield* this.ev(t, S))) return yield* this.bloc(b, S); if (st.sinon) return yield* this.bloc(st.sinon, S); return; }
        case 'while': { for (; ;) { S.fr.l = st.l; if (!vrai(yield* this.ev(st.c, S))) break; const r = yield* this.bloc(st.corps, S); if (r === BRK) return; if (r === CNT) continue; if (r) return r; } if (st.sinon) return yield* this.bloc(st.sinon, S); return; }
        case 'for': { const v = yield* this.ev(st.iter, S);
          if (v instanceof Obj && v.iterG) { for (; ;) { const e = yield* v.iterG(this, S); if (e.done) break; yield* this.affecter(st.cible, e.value, S); const r = yield* this.bloc(st.corps, S); if (r === BRK) return; if (r === CNT) continue; if (r) return r; } if (st.sinon) return yield* this.bloc(st.sinon, S); return; }
          const it = this.iterer(v); for (let e = it.next(); !e.done; e = it.next()) { S.fr.l = st.l; yield* this.affecter(st.cible, e.value, S); const r = yield* this.bloc(st.corps, S); if (r === BRK) return; if (r === CNT) continue; if (r) return r; } if (st.sinon) return yield* this.bloc(st.sinon, S); return; }
        case 'def': { const f = new Fn(st.nom, st.params, st.corps, S, { fichier: S.fr.fichier }); f.ana = st.ana || (st.ana = analyseFn(st.corps, st.params)); f.defs = yield* this.defauts(st.params, S); f.l = st.l; f.qual = S.cls ? `${S.clsNom}.${st.nom}` : st.nom; this.ecrireNom(st.nom, f, S); return; }
        case 'class': { let base = null; for (const b of st.bases) { const v = yield* this.ev(b, S); if (v instanceof Classe) base = v; else if (!(v instanceof Builtin && v.nom === 'object')) lever(this, 'TypeError', `cannot inherit from ${typeDe(v)} here`); }
          const C = new Portee(S, { cls: true, clsNom: st.nom, th: S.th, fr: S.fr }); yield* this.bloc(st.corps, C);
          const cls = new Classe(st.nom, base, Object.fromEntries(C.v), S.glob.v.get('__name__') || '__main__'); for (const v of C.v.values()) if (v instanceof Fn) v.cls = cls; if (base && base.os) cls.os = true; this.ecrireNom(st.nom, cls, S); return; }
        case 'try': return yield* this.essayer(st, S);
        case 'with': return yield* this.avec(st.items, 0, st.corps, S);
        case 'import': for (const [m, a] of st.noms) { const mod = yield* this.importer(m, S); if (a) this.ecrireNom(a, mod, S); else { const tete = m.split('.')[0]; this.ecrireNom(tete, tete === m ? mod : yield* this.importer(tete, S), S); } } return;
        case 'from': { const mod = yield* this.importer(st.mod, S); for (const [n, a] of st.noms) { if (n === '*') { for (const k of Object.keys(mod.attrs)) if (!k.startsWith('_')) this.ecrireNom(k, mod.attrs[k], S); continue; } let v = mod.attrs[n]; if (v === undefined && this.modulePossible(st.mod + '.' + n)) v = yield* this.importer(st.mod + '.' + n, S); if (v === undefined) lever(this, 'ImportError', `cannot import name '${n}' from '${mod.nom}' (${mod.fichier || 'unknown location'})`); this.ecrireNom(a || n, v, S); } return; }
        case 'del': for (const c of st.cibles) { if (c.k === 'nom') { if (!S.v.has(c.v)) lever(this, 'NameError', `name '${c.v}' is not defined`); S.v.delete(c.v); } else if (c.k === 'indice') { const o = yield* this.ev(c.e, S); this.delitem(o, yield* this.evIndice(c.i, S)); } else if (c.k === 'attr') { const o = yield* this.ev(c.e, S); if (o instanceof Inst && o.d.has(c.nom)) o.d.delete(c.nom); else lever(this, 'AttributeError', `'${typeDe(o)}' object has no attribute '${c.nom}'`); } } return;
        case 'raise': {
          if (!st.e) { if (S.th.enCours) throw S.th.enCours; lever(this, 'RuntimeError', 'No active exception to reraise'); }
          let v = yield* this.ev(st.e, S); if (v instanceof Classe) v = yield* this.instancier(v, [], {}, S); if (!estExc(v)) lever(this, 'TypeError', 'exceptions must derive from BaseException');
          const e = new PyErr(v); if (st.cause) { let c = yield* this.ev(st.cause, S); if (c === null) e.suppr = true; else { if (c instanceof Classe) c = yield* this.instancier(c, [], {}, S); e.cause = c.__err || new PyErr(c); } } else if (S.th.enCours && S.th.enCours.inst !== v) e.ctx = S.th.enCours; v.__err = e; throw e; }
        case 'assert': if (!vrai(yield* this.ev(st.test, S))) lever(this, 'AssertionError', st.msg ? yield* this.ev(st.msg, S) : undefined); return;
      }
      throw new Error('instruction inconnue ' + st.k); }
    *essayer(st, S) {
      let r, err = null, pris = false;
      try { r = yield* this.bloc(st.corps, S); }
      catch (e) { if (!(e instanceof PyErr)) throw e; noter(e, S.fr); pris = true; let h = null;
        for (const x of st.handlers) { if (!x.type) { h = x; break; } const t = yield* this.ev(x.type, S), T = t instanceof Tup ? t.a : [t]; for (const c of T) if (!(c instanceof Classe && sousClasse(c, EXC.BaseException))) lever(this, 'TypeError', 'catching classes that do not inherit from BaseException is not allowed'); if (T.some(c => sousClasse(e.inst.cls, c))) { h = x; break; } }
        if (!h) err = e; else { const avant = S.th.enCours; S.th.enCours = e; if (h.nom) this.ecrireNom(h.nom, e.inst, S);
          try { r = yield* this.bloc(h.corps, S); } catch (e2) { if (!(e2 instanceof PyErr)) throw e2; if (e2 !== e && !e2.ctx && !e2.cause && !e2.suppr) e2.ctx = e; err = e2; }
          S.th.enCours = avant; if (h.nom) S.v.delete(h.nom); } }
      if (!pris && !r && st.sinon) { try { r = yield* this.bloc(st.sinon, S); } catch (e) { if (!(e instanceof PyErr)) throw e; err = e; } }
      if (st.fin) { const avant = S.th.enCours; if (err) S.th.enCours = err; let rf; try { rf = yield* this.bloc(st.fin, S); } catch (e3) { if (e3 instanceof PyErr && err && e3 !== err && !e3.ctx) e3.ctx = err; throw e3; } finally { S.th.enCours = avant; } if (rf) return rf; }
      if (err) throw err; return r; }
    *avec(items, i, corps, S) {
      if (i === items.length) return yield* this.bloc(corps, S);
      const [ex, c] = items[i], m = yield* this.ev(ex, S), entrer = this.getattr(m, '__enter__', true), sortir = this.getattr(m, '__exit__', true);
      if (entrer === undefined || sortir === undefined) lever(this, 'TypeError', `'${typeDe(m)}' object does not support the context manager protocol`);
      const v = yield* this.appeler(entrer, [], {}, S); if (c) yield* this.affecter(c, v, S);
      let r; try { r = yield* this.avec(items, i + 1, corps, S); } catch (e) { if (!(e instanceof PyErr)) throw e; const sup = yield* this.appeler(sortir, [e.inst.cls, e.inst, null], {}, S); if (vrai(sup)) return; throw e; }
      yield* this.appeler(sortir, [null, null, null], {}, S); return r; }

    /* ---------- modules ---------- */
    modulePossible(nom) { return !!Y.MODULES[nom] || this.h.fs.lire(`${this.dossier}/${nom.replace(/\./g, '/')}.py`) !== null; }
    *importer(nom, S) {
      if (this.mods[nom]) return this.mods[nom];
      if (Y.MODULES[nom]) { const m = Y.MODULES[nom](this); this.mods[nom] = m; const i = nom.lastIndexOf('.'); if (i > 0) { const p = yield* this.importer(nom.slice(0, i), S); p.attrs[nom.slice(i + 1)] = m; } return m; }
      const ch = `${this.dossier}/${nom.replace(/\./g, '/')}.py`, src = this.h.fs.lire(ch);
      if (src === null) lever(this, 'ModuleNotFoundError', `No module named '${nom}'`);
      let A; try { A = analyser(src); } catch (e) { if (e instanceof ErrSyntaxe) { const i = nouvelleExc(e.indent ? EXC.IndentationError : EXC.SyntaxError, [e.message]); i.syntaxe = { e, fichier: ch, src }; throw new PyErr(i); } throw e; }
      const M = new Portee(null, { th: S.th, fr: { nom: '<module>', fichier: ch, l: 1 } }); M.v.set('__name__', nom); M.v.set('__file__', ch); this.sources[ch] = src.split('\n');
      const mod = new Mod(nom, {}, ch); this.mods[nom] = mod; try { yield* this.bloc(A, M); } catch (e) { if (e instanceof PyErr) noter(e, M.fr); delete this.mods[nom]; throw e; }
      for (const [k, v] of M.v) mod.attrs[k] = v; return mod; }

    /* ---------- les fils (threading) ---------- */
    lancerFil(t, S) {
      const P = this, th = { principal: false, prof: 0, nom: t.d.name }; t.d.vivant = true;
      const p = this.h.lancer('python3', function* () {
        const Sf = new Portee(S.glob, { th, fr: { nom: '<thread>', fichier: S.fr.fichier, l: 0 } }); Sf.glob = S.glob;
        try { yield* P.appeler(t.d.target, t.d.args, t.d.kwargs, Sf); }
        catch (e) { if (e instanceof PyErr) { if (e.inst.cls !== EXC.SystemExit) P.x.err(`Exception in thread ${t.d.name}:\n` + P.trace(e)); } else P.x.err(`Exception in thread ${t.d.name}:\n${e.message}\n`); }
        finally { t.d.vivant = false; } return 0; }, { uid: this.x.p.uid });
      t.d.proc = p; this.threads.push(t); return p; }
    *attendreFils(S) { for (; ;) { const t = this.threads.find(t => t.d.vivant && !t.d.daemon); if (!t) return; yield* this.att(S, t.d.proc.attendre()); } }
    nettoyer() { for (const t of this.threads) if (t.d.proc && !t.d.proc.fini) t.d.proc.tuer(0); for (const s of this.socks) if (s.fermerOS) s.fermerOS(); this.socks.clear(); }

    /* ---------- les messages d'erreur ---------- */
    ligneSource(fichier, l) { const L = this.sources[fichier]; return L && L[l - 1] !== undefined ? L[l - 1].trim() : null; }
    trace(e) {
      let s = '';
      if (e.cause) s += this.trace(e.cause) + '\nThe above exception was the direct cause of the following exception:\n\n';
      else if (e.ctx && !e.suppr) s += this.trace(e.ctx) + '\nDuring handling of the above exception, another exception occurred:\n\n';
      if (e.inst.syntaxe) return s + this.texteSyntaxe(e.inst.syntaxe.e, e.inst.syntaxe.fichier, e.inst.syntaxe.src, e.tb);
      if (e.tb.length) { s += 'Traceback (most recent call last):\n'; for (const t of [...e.tb].reverse()) { s += `  File "${t.fr.fichier}", line ${t.l}, in ${t.fr.nom}\n`; const src = this.ligneSource(t.fr.fichier, t.l); if (src) s += `    ${src}\n`; } }
      const m = chaine(e.inst); return s + nomExc(e.inst.cls) + (m ? ': ' + m : '') + '\n'; }
    texteSyntaxe(e, fichier, src, tb) {
      let s = ''; if (tb && tb.length) { s += 'Traceback (most recent call last):\n'; for (const t of [...tb].reverse()) { s += `  File "${t.fr.fichier}", line ${t.l}, in ${t.fr.nom}\n`; const x = this.ligneSource(t.fr.fichier, t.l); if (x) s += `    ${x}\n`; } }
      const L = src.split('\n'), brut = L[e.l - 1]; s += `  File "${fichier}", line ${e.l}\n`;
      if (brut !== undefined && brut.trim()) { const ind = brut.length - brut.trimStart().length; s += `    ${brut.trim()}\n    ${' '.repeat(Math.max(0, e.c - 1 - ind))}^\n`; }
      return s + `${e.indent ? 'IndentationError' : 'SyntaxError'}: ${e.message}\n`; }
    /* Fin du programme sur une exception : rend le code de sortie. */
    finir(e) {
      if (e instanceof PyErr) { const c = e.inst.cls;
        if (c === EXC.SystemExit) { const a = e.inst.d.get('args').a, v = a.length ? a[0] : null; if (v === null || v === undefined) return 0; if (isInt(v)) return num(v) & 255; this.x.err(chaine(v) + '\n'); return 1; }
        this.x.err(this.trace(e)); return c === EXC.KeyboardInterrupt ? 130 : 1; }
      if (e instanceof RangeError || /too much recursion|call stack/i.test(e.message)) { this.x.err('RecursionError: maximum recursion depth exceeded\n'); return 1; }
      throw e; }

    /* ---------- un programme entier ---------- */
    portee(fichier, nom = '__main__') { const S = new Portee(null, { th: this.main, fr: { nom: '<module>', fichier, l: 1 } }); S.v.set('__name__', nom); S.v.set('__file__', fichier); S.v.set('__builtins__', null); return S; }
    *programme(src, fichier) {
      if (fichier !== '<stdin>') this.sources[fichier] = src.split('\n'); let A;
      try { A = analyser(src); } catch (e) { if (e instanceof ErrSyntaxe) { this.x.err(this.texteSyntaxe(e, fichier, src)); return 1; } throw e; }
      const S = this.portee(fichier); let code = 0;
      try { yield* this.bloc(A, S); yield* this.attendreFils(S); }
      catch (e) { if (e instanceof PyErr) noter(e, S.fr); code = this.finir(e); }
      return code; }
    /* L'interpréteur interactif : >>> */
    *interactif() {
      const x = this.x; x.err('Python 3.13.5 (main, Jun 25 2025, 18:55:22) [GCC 14.2.0] on linux\nType "help", "copyright", "credits" or "license" for more information.\n');
      const S = this.portee('<stdin>'); this.repl = true; let n = 0;
      for (; ;) { let src = '', l;
        for (; ;) { x.err(src ? '... ' : '>>> '); try { l = yield* this.ligne(S); } catch (e) { if (e instanceof PyErr && e.inst.cls === EXC.KeyboardInterrupt) { x.err('\nKeyboardInterrupt\n'); src = ''; continue; } throw e; }
          if (l === null) { x.err('\n'); return 0; } if (!src && !l.trim()) continue; src += l + '\n';
          if (src.split('\n').length > 2 && !l.trim()) break; if (/:\s*(#.*)?$/.test(l) && !src.startsWith('@')) continue; if (src.split('\n').length > 2) continue;
          try { analyser(src); break; } catch (e) { if (e instanceof ErrSyntaxe && /never closed|triple-quoted|expected an indented/.test(e.message)) continue; break; } }
        n++; S.fr.fichier = '<stdin>'; let A; try { A = analyser(src); } catch (e) { if (e instanceof ErrSyntaxe) { x.err(`  File "<stdin>", line ${e.l}\n    ${(src.split('\n')[e.l - 1] || '').trim()}\n    ${' '.repeat(Math.max(0, e.c - 1 - ((src.split('\n')[e.l - 1] || '').length - (src.split('\n')[e.l - 1] || '').trimStart().length)))}^\n${e.indent ? 'IndentationError' : 'SyntaxError'}: ${e.message}\n`); continue; } throw e; }
        try { yield* this.bloc(A, S); } catch (e) { if (e instanceof PyErr) { noter(e, S.fr); if (e.inst.cls === EXC.SystemExit) return this.finir(e); x.err(this.trace(e)); continue; } if (e instanceof RangeError) { x.err('RecursionError: maximum recursion depth exceeded\n'); continue; } throw e; } } }
  }
  const avecInst = v => (Array.isArray(v) || v instanceof Tup) ? (v.a || v).some(e => e instanceof Inst || avecInst(e)) : v instanceof Dict ? [...v.m.values()].some(([k, x]) => x instanceof Inst || avecInst(x)) : false;
  const noter = (e, fr) => { if (!e.tb.some(t => t.fr === fr)) e.tb.push({ fr, l: fr.l }); };
  const chercherOctets = (a, b) => { outer: for (let i = 0; i + b.length <= a.length; i++) { for (let j = 0; j < b.length; j++) if (a[i + j] !== b[j]) continue outer; return i; } return -1; };
  const gen = (items, nom, type = 'generator') => { const o = new Obj(type, {}); o.items = items; let i = 0; o.iter = () => ({ next: () => i < items.length ? { value: items[i++] } : { done: true } }); o.repr = () => type === 'generator' ? `<generator object ${nom} at 0x7f3a2b${(idDe(o) * 64).toString(16).padStart(4, '0')}>` : `<${type} object at 0x7f3a2b${(idDe(o) * 64).toString(16).padStart(4, '0')}>`; o.meth.__next__ = P => { if (i >= items.length) lever(P, 'StopIteration'); return items[i++]; }; return o; };
  const vue = (type, items) => { const o = new Obj(type, {}); o.iter = () => items[Symbol.iterator](); o.len = () => items.length; o.repr = () => `${type}(${repr(items)})`; o.contient = (P, v) => items.some(e => egal(e, v)); return o; };

  /* ================= Fonctions intégrées ================= */
  const BUILTINS = new Map(), METH = {}, STATIQUES = {};
  const B = (nom, f) => { const b = new Builtin(nom, f); BUILTINS.set(nom, b); return b; };
  const T = (nom, f) => { const b = B(nom, f); TYPES.set(nom, b); return b; };
  const nArgs = (P, nom, a, min, max) => { if (a.length < min) lever(P, 'TypeError', min === max ? `${nom}() takes exactly ${min === 1 ? 'one argument' : min + ' arguments'} (${a.length} given)` : `${nom} expected at least ${min} argument${min > 1 ? 's' : ''}, got ${a.length}`); if (max !== undefined && a.length > max) lever(P, 'TypeError', max === 1 ? `${nom}() takes exactly one argument (${a.length} given)` : `${nom} expected at most ${max} arguments, got ${a.length}`); };
  for (const [n, c] of Object.entries(EXC)) if (c.mod === 'builtins') BUILTINS.set(n, c);
  B('print', function* (P, a, kw, S) { const L = []; for (const v of a) L.push(yield* P.chaineG(v, S)); const sep = kw.sep === undefined || kw.sep === null ? ' ' : kw.sep, end = kw.end === undefined || kw.end === null ? '\n' : kw.end, s = L.join(sep) + end, f = kw.file;
    if (f && f !== null && f instanceof Obj && f.meth.write) { const r = f.meth.write(P, [s], {}, S, f); if (estGen(r)) yield* r; } else P.x.out(s); return null; });
  B('input', function* (P, a, kw, S) { if (a.length) P.x.out(chaine(a[0])); const l = yield* P.ligne(S); if (l === null) lever(P, 'EOFError', 'EOF when reading a line'); return l; });
  B('len', (P, a) => { nArgs(P, 'len', a, 1, 1); return P.longueur(a[0]); });
  T('range', (P, a) => { if (!a.length) lever(P, 'TypeError', 'range expected at least 1 argument, got 0'); const n = a.map(v => entier(P, v)); if (n[2] === 0) lever(P, 'ValueError', 'range() arg 3 must not be zero'); return n.length === 1 ? new Range(0, n[0], 1) : new Range(n[0], n[1], n[2] || 1); });
  const versInt = (P, v, base) => {
    if (base !== undefined || typeof v === 'string' || v instanceof Bytes) { let s = (v instanceof Bytes ? String.fromCharCode(...v.a) : v); if (typeof s !== 'string') lever(P, 'TypeError', "int() can't convert non-string with explicit base"); const b0 = base === undefined ? 10 : num(base), t = s.trim().replace(/_/g, ''); let b = b0, c = t.replace(/^[+-]/, ''); const sg = t.startsWith('-') ? -1 : 1;
      if ((b === 16 || b === 0) && /^0x/i.test(c)) { c = c.slice(2); b = 16; } else if ((b === 2 || b === 0) && /^0b/i.test(c)) { c = c.slice(2); b = 2; } else if ((b === 8 || b === 0) && /^0o/i.test(c)) { c = c.slice(2); b = 8; } else if (b === 0) b = 10;
      const ok = c.length && [...c.toLowerCase()].every(ch => { const d = parseInt(ch, 36); return !Number.isNaN(d) && d < b; }); if (!ok) lever(P, 'ValueError', `invalid literal for int() with base ${b0}: ${repr(v instanceof Bytes ? v : s)}`); return sg * parseInt(c, b); }
    if (v instanceof Flt) { if (!Number.isFinite(v.v)) lever(P, Number.isNaN(v.v) ? 'ValueError' : 'OverflowError', Number.isNaN(v.v) ? 'cannot convert float NaN to integer' : 'cannot convert float infinity to integer'); return Math.trunc(v.v); }
    if (isInt(v)) return num(v); if (v instanceof Obj && v.int) return v.int();
    lever(P, 'TypeError', `int() argument must be a string, a bytes-like object or a real number, not '${typeDe(v)}'`); };
  T('int', (P, a, kw) => a.length ? versInt(P, a[0], a[1] !== undefined ? a[1] : kw.base) : 0);
  T('float', (P, a) => { if (!a.length) return new Flt(0); const v = a[0]; if (v instanceof Flt) return v; if (isInt(v)) return new Flt(num(v)); if (typeof v === 'string') { const t = v.trim().toLowerCase().replace(/_/g, ''); if (/^[+-]?(inf|infinity)$/.test(t)) return new Flt(t.startsWith('-') ? -Infinity : Infinity); if (/^[+-]?nan$/.test(t)) return new Flt(NaN); if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(t)) return new Flt(parseFloat(t)); lever(P, 'ValueError', `could not convert string to float: ${repr(v)}`); } lever(P, 'TypeError', `float() argument must be a string or a real number, not '${typeDe(v)}'`); });
  T('str', function* (P, a, kw, S) { if (!a.length) return ''; if (a[0] instanceof Bytes && (a.length > 1 || kw.encoding)) return decoder(P, a[0].a, a[1] || kw.encoding, a[2] || kw.errors); return yield* P.chaineG(a[0], S); });
  T('bool', (P, a) => a.length ? vrai(a[0]) : false);
  const versOctets = (P, a, kw, mut) => { if (!a.length) return new Bytes([], mut); const v = a[0], enc = a[1] || kw.encoding;
    if (typeof v === 'string') { if (!enc) lever(P, 'TypeError', 'string argument without an encoding'); return new Bytes(encoder(P, v, enc), mut); }
    if (isInt(v)) { if (num(v) < 0) lever(P, 'ValueError', 'negative count'); return new Bytes(new Uint8Array(num(v)), mut); }
    if (v instanceof Bytes) return new Bytes(v.a.slice(), mut);
    const L = P.liste(v); return new Bytes(L.map(x => { if (!isInt(x)) lever(P, 'TypeError', `'${typeDe(x)}' object cannot be interpreted as an integer`); if (num(x) < 0 || num(x) > 255) lever(P, 'ValueError', 'bytes must be in range(0, 256)'); return num(x); }), mut); };
  T('bytes', (P, a, kw) => versOctets(P, a, kw, false)); T('bytearray', (P, a, kw) => versOctets(P, a, kw, true));
  T('list', (P, a) => a.length ? P.liste(a[0]) : []); T('tuple', (P, a) => a.length ? (a[0] instanceof Tup ? a[0] : new Tup(P.liste(a[0]))) : new Tup([]));
  T('dict', (P, a, kw) => { const d = new Dict(); if (a.length) { if (a[0] instanceof Dict) for (const [k, v] of a[0].m) d.m.set(k, v); else for (const e of P.liste(a[0])) { const p = P.liste(e); if (p.length !== 2) lever(P, 'ValueError', `dictionary update sequence element #0 has length ${p.length}; 2 is required`); dSet(d, P, p[0], p[1]); } } for (const k in kw) dSet(d, P, k, kw[k]); return d; });
  T('set', (P, a) => ens(P, a.length ? P.liste(a[0]) : [])); T('frozenset', (P, a) => ens(P, a.length ? P.liste(a[0]) : []));
  T('object', () => new Inst(new Classe('object', null, {}, 'builtins'))); T('type', (P, a) => { const v = a[0]; return v instanceof Inst ? v.cls : TYPES.get(typeDe(v)) || TYPES.get('object'); });
  for (const n of ['NoneType', 'function', 'module', 'builtin_function_or_method']) TYPES.set(n, new Builtin(n, () => null));
  B('repr', function* (P, a, kw, S) { return yield* P.reprG(a[0], S); });
  B('ascii', (P, a) => repr(a[0]).replace(/[^\x00-\x7f]/g, c => { const k = c.charCodeAt(0); return k < 256 ? '\\x' + k.toString(16).padStart(2, '0') : '\\u' + k.toString(16).padStart(4, '0'); }));
  const estType = (P, v, t) => { if (t instanceof Tup) return t.a.some(x => estType(P, v, x)); if (t instanceof Classe) return v instanceof Inst && sousClasse(v.cls, t); if (t instanceof Builtin && TYPES.get(t.nom) === t) { const n = typeDe(v); return n === t.nom || (t.nom === 'int' && n === 'bool') || t.nom === 'object'; } lever(P, 'TypeError', 'isinstance() arg 2 must be a type, a tuple of types, or a union'); };
  B('isinstance', (P, a) => estType(P, a[0], a[1])); B('issubclass', (P, a) => a[0] instanceof Classe && a[1] instanceof Classe && sousClasse(a[0], a[1]));
  B('abs', (P, a) => { const v = a[0]; if (v instanceof Flt) return new Flt(Math.abs(v.v)); if (isInt(v)) return Math.abs(num(v)); lever(P, 'TypeError', `bad operand type for abs(): '${typeDe(v)}'`); });
  const avecCle = function* (P, L, kw, S) { if (!kw.key || kw.key === null) return L.map(v => [v, v]); const r = []; for (const v of L) r.push([yield* P.appeler(kw.key, [v], {}, S), v]); return r; };
  const extreme = (nom, signe) => function* (P, a, kw, S) { const L = a.length === 1 ? P.liste(a[0]) : a; if (!L.length) { if ('default' in kw) return kw.default; lever(P, 'ValueError', `${nom}() iterable argument is empty`); } const K = yield* avecCle(P, L, kw, S); let m = K[0]; for (const k of K.slice(1)) if (P.comparer(k[0], m[0], signe > 0 ? '>' : '<') * signe > 0) m = k; return m[1]; };
  B('min', extreme('min', -1)); B('max', extreme('max', 1));
  B('sum', (P, a) => { let s = a[1] !== undefined ? a[1] : 0; for (const v of P.liste(a[0])) s = P.binop('+', s, v); return s; });
  B('sorted', function* (P, a, kw, S) { const K = yield* avecCle(P, P.liste(a[0]), kw, S); K.sort((x, y) => P.comparer(x[0], y[0], '<')); if (vrai(kw.reverse)) K.reverse(); return K.map(k => k[1]); });
  B('reversed', (P, a) => gen(P.liste(a[0]).reverse(), 'reversed', 'list_reverseiterator'));
  B('enumerate', (P, a, kw) => { const d = num(a[1] !== undefined ? a[1] : kw.start || 0); return gen(P.liste(a[0]).map((v, i) => new Tup([i + d, v])), 'enumerate', 'enumerate'); });
  B('zip', (P, a) => { const L = a.map(v => P.liste(v)), n = L.length ? Math.min(...L.map(l => l.length)) : 0; return gen(Array.from({ length: n }, (_, i) => new Tup(L.map(l => l[i]))), 'zip', 'zip'); });
  B('map', function* (P, a, kw, S) { const L = a.slice(1).map(v => P.liste(v)), n = Math.min(...L.map(l => l.length)), r = []; for (let i = 0; i < n; i++) r.push(yield* P.appeler(a[0], L.map(l => l[i]), {}, S)); return gen(r, 'map', 'map'); });
  B('filter', function* (P, a, kw, S) { const r = []; for (const v of P.liste(a[1])) if (a[0] === null ? vrai(v) : vrai(yield* P.appeler(a[0], [v], {}, S))) r.push(v); return gen(r, 'filter', 'filter'); });
  B('any', (P, a) => P.liste(a[0]).some(vrai)); B('all', (P, a) => P.liste(a[0]).every(vrai));
  B('chr', (P, a) => { const n = entier(P, a[0]); if (n < 0 || n > 0x10ffff) lever(P, 'ValueError', 'chr() arg not in range(0x110000)'); return String.fromCodePoint(n); });
  B('ord', (P, a) => { const v = a[0]; if (typeof v === 'string' && [...v].length === 1) return v.codePointAt(0); if (v instanceof Bytes && v.a.length === 1) return v.a[0]; lever(P, 'TypeError', typeof v === 'string' ? `ord() expected a character, but string of length ${[...v].length} found` : `ord() expected string of length 1, but ${typeDe(v)} found`); });
  const base = (pre, b) => (P, a) => { const n = entier(P, a[0]); return (n < 0 ? '-' : '') + pre + Math.abs(n).toString(b); };
  B('hex', base('0x', 16)); B('bin', base('0b', 2)); B('oct', base('0o', 8));
  B('round', (P, a) => { const x = num(a[0]), n = a[1] === undefined || a[1] === null ? null : num(a[1]); const r = v => { const f = Math.floor(v), d = v - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); }; if (n === null) return r(x); const m = 10 ** n; return a[0] instanceof Flt ? new Flt(r(x * m) / m) : r(x * m) / m; });
  B('divmod', (P, a) => new Tup([P.binop('//', a[0], a[1]), P.binop('%', a[0], a[1])]));
  B('pow', (P, a) => { if (a.length === 3) { let b = BigInt(num(a[0])), e = BigInt(num(a[1])), m = BigInt(num(a[2])), r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return Number(r); } return P.binop('**', a[0], a[1]); });
  B('hash', (P, a) => { const k = cle(P, a[0]); let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) | 0; return h; });
  B('id', (P, a) => 140000000000000 + idDe(a[0]) * 48);
  B('callable', (P, a) => a[0] instanceof Fn || a[0] instanceof Builtin || a[0] instanceof Classe || a[0] instanceof Lie);
  B('getattr', (P, a) => { const v = P.getattr(a[0], a[1], a.length > 2); return v === undefined ? a[2] : v; });
  B('setattr', (P, a) => { P.setattr(a[0], a[1], a[2]); return null; }); B('hasattr', (P, a) => P.getattr(a[0], a[1], true) !== undefined);
  B('format', (P, a) => formater(P, a[0], a[1] || ''));
  B('iter', (P, a) => { if (a[0] instanceof Obj && a[0].meth.__next__) return a[0]; return gen(P.liste(a[0]), 'iter', `${typeDe(a[0])}_iterator`); });
  B('next', function* (P, a, kw, S) { const o = a[0]; if (!(o instanceof Obj) || !o.meth.__next__) lever(P, 'TypeError', `'${typeDe(o)}' object is not an iterator`); try { return o.meth.__next__(P, [], {}, S, o); } catch (e) { if (e instanceof PyErr && e.inst.cls === EXC.StopIteration && a.length > 1) return a[1]; throw e; } });
  B('vars', (P, a) => a[0] instanceof Inst ? dict(P, [...a[0].d]) : new Dict());
  B('dir', (P, a) => { const v = a[0]; const L = v instanceof Mod ? Object.keys(v.attrs) : v instanceof Inst ? [...v.d.keys(), ...Object.keys(v.cls.attrs)] : v instanceof Obj ? [...Object.keys(v.d), ...Object.keys(v.meth)] : Object.keys(METH[typeDe(v)] || {}); return [...new Set(L)].sort(); });
  B('super', (P, a, kw, S) => { let s = S; while (s && !s.fnCls) s = s.parent; if (!s) lever(P, 'RuntimeError', 'super(): no arguments'); const cls = s.fnCls, soi = s.soi, o = new Obj('super', {});
    o.props = new Proxy({}, { get: (t, nom) => typeof nom !== 'string' ? undefined : () => { const a = chercher(cls.base, nom); if (a instanceof Fn) return new Lie(a, soi); if (a !== undefined) return a; if (nom === '__init__') return new Builtin('__init__', (P2, args) => { if (soi instanceof Inst && estExc(soi)) soi.d.set('args', new Tup(args)); return null; }); if (nom === '__str__') return new Builtin('__str__', () => chaine(soi)); lever(P, 'AttributeError', `'super' object has no attribute '${nom}'`); } }); return o; });
  const sortir = (P, a) => lever(P, 'SystemExit', a.length ? a[0] : undefined);
  B('exit', sortir); B('quit', sortir);
  B('help', (P) => { P.x.out('Ce petit Python ne contient pas l\'aide intégrée : la documentation est sur https://docs.python.org/fr/3/\n'); return null; });
  B('globals', (P, a, kw, S) => dict(P, [...S.glob.v]));
  B('open', function* (P, a, kw, S) { return Y.ouvrir(P, a[0], a[1] !== undefined ? a[1] : kw.mode || 'r', S); });
  B('NotImplemented', () => null);

  /* ---------- méthodes des types de base ---------- */
  const espaces = /^[\s]+|[\s]+$/g;
  const strip = (s, ch, g, d) => { if (ch === undefined || ch === null) { if (g) s = s.replace(/^\s+/, ''); if (d) s = s.replace(/\s+$/, ''); return s; } let i = 0, j = s.length; if (g) while (i < j && ch.includes(s[i])) i++; if (d) while (j > i && ch.includes(s[j - 1])) j--; return s.slice(i, j); };
  const split = (P, s, sep, max, droite) => { max = max === undefined || max === null ? -1 : num(max);
    if (sep === undefined || sep === null) { const L = s.trim() ? s.trim().split(/\s+/) : []; if (max < 0 || L.length <= max + 1) return L; if (droite) { const r = L.slice(L.length - max); const reste = s.trim(); let k = reste.length; for (let i = 0; i < max; i++) k = reste.slice(0, k).trimEnd().lastIndexOf(r[r.length - 1 - i] === undefined ? ' ' : r[max - 1 - i]); return [reste.slice(0, k).trimEnd(), ...r]; } const r = []; let reste = s.trimStart(); for (let i = 0; i < max; i++) { const m = reste.match(/^(\S+)\s+/); if (!m) break; r.push(m[1]); reste = reste.slice(m[0].length); } if (reste) r.push(reste); return r; }
    if (sep === '') lever(P, 'ValueError', 'empty separator'); const L = s.split(sep); if (max < 0 || L.length <= max + 1) return L; return droite ? [L.slice(0, L.length - max).join(sep), ...L.slice(L.length - max)] : [...L.slice(0, max), L.slice(max).join(sep)]; };
  const fmtChamp = function* (P, f, a, kw, S, auto) {
    let out = '', i = 0; while (i < f.length) { const c = f[i]; if (c === '{' && f[i + 1] === '{') { out += '{'; i += 2; continue; } if (c === '}' && f[i + 1] === '}') { out += '}'; i += 2; continue; }
      if (c === '}') lever(P, 'ValueError', "Single '}' encountered in format string"); if (c !== '{') { out += c; i++; continue; }
      let n = 0, j = i + 1; for (; j < f.length; j++) { if (f[j] === '{') n++; else if (f[j] === '}') { if (!n) break; n--; } } if (j >= f.length) lever(P, 'ValueError', "Single '{' encountered in format string");
      const champ = f.slice(i + 1, j), m = champ.match(/^([^!:]*)(?:!([rsa]))?(?::(.*))?$/s); let [, nom, conv, spec] = m; spec = spec ? yield* fmtChamp(P, spec, a, kw, S, auto) : '';
      const base = nom.match(/^[^.[]*/)[0]; let v; if (base === '') { if (auto.n < 0) lever(P, 'ValueError', 'cannot switch from manual field specification to automatic field numbering'); v = a[auto.n++]; if (v === undefined) lever(P, 'IndexError', `Replacement index ${auto.n - 1} out of range for positional args tuple`); } else if (/^\d+$/.test(base)) { v = a[+base]; if (v === undefined) lever(P, 'IndexError', `Replacement index ${base} out of range for positional args tuple`); } else { if (!(base in kw)) throw new PyErr(nouvelleExc(EXC.KeyError, [base])); v = kw[base]; }
      for (const r of nom.slice(base.length).matchAll(/\.(\w+)|\[([^\]]*)\]/g)) v = r[1] ? P.getattr(v, r[1]) : P.indexer(v, /^\d+$/.test(r[2]) ? +r[2] : r[2]);
      if (conv === 'r') v = yield* P.reprG(v, S); else if (conv === 's' || (!spec && v instanceof Inst)) v = yield* P.chaineG(v, S);
      out += formater(P, v, spec); i = j + 1; } return out; };
  METH.str = {
    upper: (P, a, k, S, s) => s.toUpperCase(), lower: (P, a, k, S, s) => s.toLowerCase(), casefold: (P, a, k, S, s) => s.toLowerCase(), swapcase: (P, a, k, S, s) => [...s].map(c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join(''),
    strip: (P, a, k, S, s) => strip(s, a[0], 1, 1), lstrip: (P, a, k, S, s) => strip(s, a[0], 1, 0), rstrip: (P, a, k, S, s) => strip(s, a[0], 0, 1),
    split: (P, a, k, S, s) => split(P, s, a[0] !== undefined ? a[0] : k.sep, a[1] !== undefined ? a[1] : k.maxsplit), rsplit: (P, a, k, S, s) => split(P, s, a[0] !== undefined ? a[0] : k.sep, a[1] !== undefined ? a[1] : k.maxsplit, true),
    splitlines: (P, a, k, S, s) => { const L = s.split(/\r\n|\r|\n/); if (L[L.length - 1] === '') L.pop(); return vrai(a[0] || k.keepends) ? s.match(/[^\r\n]*(\r\n|\r|\n|$)/g).filter(x => x) : L; },
    join: (P, a, k, S, s) => { const L = P.liste(a[0]); L.forEach((v, i) => { if (typeof v !== 'string') lever(P, 'TypeError', `sequence item ${i}: expected str instance, ${typeDe(v)} found`); }); return L.join(s); },
    replace: (P, a, k, S, s) => { const n = a[2] === undefined ? -1 : num(a[2]); if (n < 0) return s.split(a[0]).join(a[1]); let r = s, o = '', c = 0; while (c < n) { const i = r.indexOf(a[0]); if (i < 0) break; o += r.slice(0, i) + a[1]; r = r.slice(i + a[0].length); c++; } return o + r; },
    startswith: (P, a, k, S, s) => (a[0] instanceof Tup ? a[0].a : [a[0]]).some(p => s.startsWith(p, a[1] || 0)), endswith: (P, a, k, S, s) => (a[0] instanceof Tup ? a[0].a : [a[0]]).some(p => s.endsWith(p)),
    find: (P, a, k, S, s) => s.indexOf(a[0], a[1] || 0), rfind: (P, a, k, S, s) => s.lastIndexOf(a[0]),
    index: (P, a, k, S, s) => { const i = s.indexOf(a[0], a[1] || 0); if (i < 0) lever(P, 'ValueError', 'substring not found'); return i; }, rindex: (P, a, k, S, s) => { const i = s.lastIndexOf(a[0]); if (i < 0) lever(P, 'ValueError', 'substring not found'); return i; },
    count: (P, a, k, S, s) => a[0] === '' ? s.length + 1 : s.split(a[0]).length - 1,
    encode: (P, a, k, S, s) => new Bytes(encoder(P, s, a[0] || k.encoding || 'utf-8')),
    format: function* (P, a, k, S, s) { return yield* fmtChamp(P, s, a, k, S, { n: 0 }); },
    format_map: function* (P, a, k, S, s) { return yield* fmtChamp(P, s, [], Object.fromEntries([...a[0].m.values()]), S, { n: 0 }); },
    isdigit: (P, a, k, S, s) => /^\d+$/.test(s), isdecimal: (P, a, k, S, s) => /^\d+$/.test(s), isnumeric: (P, a, k, S, s) => /^\d+$/.test(s), isalpha: (P, a, k, S, s) => /^\p{L}+$/u.test(s), isalnum: (P, a, k, S, s) => /^[\p{L}\d]+$/u.test(s), isspace: (P, a, k, S, s) => /^\s+$/.test(s), isupper: (P, a, k, S, s) => /\p{Lu}/u.test(s) && s === s.toUpperCase(), islower: (P, a, k, S, s) => /\p{Ll}/u.test(s) && s === s.toLowerCase(), isidentifier: (P, a, k, S, s) => /^[A-Za-z_]\w*$/.test(s), isprintable: (P, a, k, S, s) => !/[\x00-\x1f\x7f]/.test(s), isascii: (P, a, k, S, s) => /^[\x00-\x7f]*$/.test(s),
    title: (P, a, k, S, s) => s.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (z, p, c) => p + c.toUpperCase()), capitalize: (P, a, k, S, s) => s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s,
    center: (P, a, k, S, s) => { const n = num(a[0]), f = a[1] || ' ', m = Math.max(0, n - s.length), g = Math.floor(m / 2) + (m % 2 && n % 2 ? 1 : 0); return f.repeat(g) + s + f.repeat(m - g); }, ljust: (P, a, k, S, s) => s.padEnd(num(a[0]), a[1] || ' '), rjust: (P, a, k, S, s) => s.padStart(num(a[0]), a[1] || ' '),
    zfill: (P, a, k, S, s) => { const sg = /^[+-]/.test(s) ? s[0] : '', r = sg ? s.slice(1) : s; return sg + r.padStart(num(a[0]) - sg.length, '0'); },
    partition: (P, a, k, S, s) => { const i = s.indexOf(a[0]); return i < 0 ? new Tup([s, '', '']) : new Tup([s.slice(0, i), a[0], s.slice(i + a[0].length)]); }, rpartition: (P, a, k, S, s) => { const i = s.lastIndexOf(a[0]); return i < 0 ? new Tup(['', '', s]) : new Tup([s.slice(0, i), a[0], s.slice(i + a[0].length)]); },
    removeprefix: (P, a, k, S, s) => s.startsWith(a[0]) ? s.slice(a[0].length) : s, removesuffix: (P, a, k, S, s) => a[0] && s.endsWith(a[0]) ? s.slice(0, -a[0].length) : s,
    expandtabs: (P, a, k, S, s) => s.replace(/\t/g, ' '.repeat(a[0] === undefined ? 8 : num(a[0]))),
  };
  void espaces;
  METH.list = {
    append: (P, a, k, S, l) => { nArgs(P, 'list.append', a, 1, 1); l.push(a[0]); return null; }, extend: (P, a, k, S, l) => { l.push(...P.liste(a[0])); return null; }, insert: (P, a, k, S, l) => { let i = num(a[0]); if (i < 0) i = Math.max(0, l.length + i); l.splice(i, 0, a[1]); return null; },
    pop: (P, a, k, S, l) => { if (!l.length) lever(P, 'IndexError', 'pop from empty list'); let i = a.length ? num(a[0]) : l.length - 1; if (i < 0) i += l.length; if (i < 0 || i >= l.length) lever(P, 'IndexError', 'pop index out of range'); return l.splice(i, 1)[0]; },
    remove: (P, a, k, S, l) => { const i = l.findIndex(e => egal(e, a[0])); if (i < 0) lever(P, 'ValueError', 'list.remove(x): x not in list'); l.splice(i, 1); return null; },
    index: (P, a, k, S, l) => { const i = l.findIndex(e => egal(e, a[0])); if (i < 0) lever(P, 'ValueError', `${repr(a[0])} is not in list`); return i; }, count: (P, a, k, S, l) => l.filter(e => egal(e, a[0])).length,
    sort: function* (P, a, k, S, l) { const K = yield* avecCle(P, l.slice(), k, S); K.sort((x, y) => P.comparer(x[0], y[0], '<')); if (vrai(k.reverse)) K.reverse(); l.length = 0; l.push(...K.map(x => x[1])); return null; },
    reverse: (P, a, k, S, l) => { l.reverse(); return null; }, clear: (P, a, k, S, l) => { l.length = 0; return null; }, copy: (P, a, k, S, l) => l.slice(),
  };
  METH.tuple = { index: (P, a, k, S, t) => { const i = t.a.findIndex(e => egal(e, a[0])); if (i < 0) lever(P, 'ValueError', 'tuple.index(x): x not in tuple'); return i; }, count: (P, a, k, S, t) => t.a.filter(e => egal(e, a[0])).length };
  METH.dict = {
    get: (P, a, k, S, d) => { const v = dGet(d, P, a[0]); return v === undefined ? (a[1] === undefined ? null : a[1]) : v; }, keys: (P, a, k, S, d) => vue('dict_keys', [...d.m.values()].map(e => e[0])), values: (P, a, k, S, d) => vue('dict_values', [...d.m.values()].map(e => e[1])), items: (P, a, k, S, d) => vue('dict_items', [...d.m.values()].map(e => new Tup(e))),
    pop: (P, a, k, S, d) => { const c = cle(P, a[0]); if (!d.m.has(c)) { if (a.length > 1) return a[1]; throw new PyErr(nouvelleExc(EXC.KeyError, [a[0]])); } const v = d.m.get(c)[1]; d.m.delete(c); return v; },
    setdefault: (P, a, k, S, d) => { const v = dGet(d, P, a[0]); if (v !== undefined) return v; const x = a[1] === undefined ? null : a[1]; dSet(d, P, a[0], x); return x; },
    update: (P, a, k, S, d) => { if (a[0] instanceof Dict) for (const [c, v] of a[0].m) d.m.set(c, v); else if (a.length) for (const e of P.liste(a[0])) { const p = P.liste(e); dSet(d, P, p[0], p[1]); } for (const c in k) dSet(d, P, c, k[c]); return null; },
    copy: (P, a, k, S, d) => new Dict(d), clear: (P, a, k, S, d) => { d.m.clear(); return null; }, popitem: (P, a, k, S, d) => { if (!d.m.size) throw new PyErr(nouvelleExc(EXC.KeyError, ['popitem(): dictionary is empty'])); const [c, e] = [...d.m].pop(); d.m.delete(c); return new Tup(e); },
  };
  STATIQUES.dict = { fromkeys: (P, a) => dict(P, P.liste(a[0]).map(k => [k, a[1] === undefined ? null : a[1]])) };
  METH.set = { add: (P, a, k, S, s) => { s.m.set(cle(P, a[0]), a[0]); return null; }, remove: (P, a, k, S, s) => { const c = cle(P, a[0]); if (!s.m.has(c)) throw new PyErr(nouvelleExc(EXC.KeyError, [a[0]])); s.m.delete(c); return null; }, discard: (P, a, k, S, s) => { s.m.delete(cle(P, a[0])); return null; }, pop: (P, a, k, S, s) => { if (!s.m.size) throw new PyErr(nouvelleExc(EXC.KeyError, ['pop from an empty set'])); const [c, v] = s.m.entries().next().value; s.m.delete(c); return v; }, union: (P, a, k, S, s) => P.binop('|', s, ens(P, P.liste(a[0]))), intersection: (P, a, k, S, s) => P.binop('&', s, ens(P, P.liste(a[0]))), difference: (P, a, k, S, s) => P.binop('-', s, ens(P, P.liste(a[0]))), issubset: (P, a, k, S, s) => [...s.m.keys()].every(c => ens(P, P.liste(a[0])).m.has(c)), copy: (P, a, k, S, s) => P.binop('|', s, new PySet()), clear: (P, a, k, S, s) => { s.m.clear(); return null; }, update: (P, a, k, S, s) => { for (const v of P.liste(a[0])) s.m.set(cle(P, v), v); return null; } };
  METH.frozenset = METH.set;
  const hexOctets = (b, sep) => { const h = [...b].map(x => x.toString(16).padStart(2, '0')); return sep ? h.join(sep) : h.join(''); };
  METH.bytes = {
    decode: (P, a, k, S, b) => decoder(P, b.a, a[0] || k.encoding || 'utf-8', a[1] || k.errors || 'strict'), hex: (P, a, k, S, b) => hexOctets(b.a, a[0]),
    startswith: (P, a, k, S, b) => (a[0] instanceof Tup ? a[0].a : [a[0]]).some(p => { const x = octetsDe(P, p); return x.every((v, i) => b.a[i] === v) && x.length <= b.a.length; }), endswith: (P, a, k, S, b) => { const x = octetsDe(P, a[0]); return x.length <= b.a.length && x.every((v, i) => b.a[b.a.length - x.length + i] === v); },
    find: (P, a, k, S, b) => isInt(a[0]) ? b.a.indexOf(num(a[0])) : chercherOctets(b.a, octetsDe(P, a[0])), index: (P, a, k, S, b) => { const i = isInt(a[0]) ? b.a.indexOf(num(a[0])) : chercherOctets(b.a, octetsDe(P, a[0])); if (i < 0) lever(P, 'ValueError', 'subsection not found'); return i; }, count: (P, a, k, S, b) => isInt(a[0]) ? b.a.filter(x => x === num(a[0])).length : String.fromCharCode(...b.a).split(String.fromCharCode(...octetsDe(P, a[0]))).length - 1,
    split: (P, a, k, S, b) => split(P, String.fromCharCode(...b.a), a[0] === undefined || a[0] === null ? null : String.fromCharCode(...octetsDe(P, a[0])), a[1]).map(s => new Bytes([...s].map(c => c.charCodeAt(0)), b.mut)),
    strip: (P, a, k, S, b) => new Bytes([...strip(String.fromCharCode(...b.a), a[0] ? String.fromCharCode(...a[0].a) : undefined, 1, 1)].map(c => c.charCodeAt(0)), b.mut), rstrip: (P, a, k, S, b) => new Bytes([...strip(String.fromCharCode(...b.a), a[0] ? String.fromCharCode(...a[0].a) : undefined, 0, 1)].map(c => c.charCodeAt(0)), b.mut), lstrip: (P, a, k, S, b) => new Bytes([...strip(String.fromCharCode(...b.a), a[0] ? String.fromCharCode(...a[0].a) : undefined, 1, 0)].map(c => c.charCodeAt(0)), b.mut),
    replace: (P, a, k, S, b) => new Bytes([...String.fromCharCode(...b.a).split(String.fromCharCode(...octetsDe(P, a[0]))).join(String.fromCharCode(...octetsDe(P, a[1])))].map(c => c.charCodeAt(0)), b.mut),
    join: (P, a, k, S, b) => { const L = P.liste(a[0]).map((v, i) => { if (!(v instanceof Bytes)) lever(P, 'TypeError', `sequence item ${i}: expected a bytes-like object, ${typeDe(v)} found`); return [...v.a]; }); const r = []; L.forEach((x, i) => { if (i) r.push(...b.a); r.push(...x); }); return new Bytes(r, b.mut); },
    upper: (P, a, k, S, b) => new Bytes(b.a.map(x => x >= 97 && x <= 122 ? x - 32 : x), b.mut), lower: (P, a, k, S, b) => new Bytes(b.a.map(x => x >= 65 && x <= 90 ? x + 32 : x), b.mut),
    append: (P, a, k, S, b) => { if (!b.mut) lever(P, 'AttributeError', "'bytes' object has no attribute 'append'"); const v = entier(P, a[0]); if (v < 0 || v > 255) lever(P, 'ValueError', 'byte must be in range(0, 256)'); b.a = U.concat(b.a, new Uint8Array([v])); return null; },
    extend: (P, a, k, S, b) => { if (!b.mut) lever(P, 'AttributeError', "'bytes' object has no attribute 'extend'"); b.a = U.concat(b.a, a[0] instanceof Bytes ? a[0].a : new Uint8Array(P.liste(a[0]).map(num))); return null; },
    isdigit: (P, a, k, S, b) => b.a.length > 0 && b.a.every(x => x >= 48 && x <= 57), isascii: (P, a, k, S, b) => b.a.every(x => x < 128),
  };
  METH.bytearray = METH.bytes;
  const deHex = (P, s) => { const t = String(s); const r = []; let i = 0; while (i < t.length) { if (/\s/.test(t[i])) { i++; continue; } const h = t.slice(i, i + 2); if (!/^[0-9a-fA-F]{2}$/.test(h)) lever(P, 'ValueError', `non-hexadecimal number found in fromhex() arg at position ${/^[0-9a-fA-F]$/.test(t[i]) ? i + 1 : i}`); r.push(parseInt(h, 16)); i += 2; } return r; };
  STATIQUES.bytes = { fromhex: (P, a) => new Bytes(deHex(P, a[0])) }; STATIQUES.bytearray = { fromhex: (P, a) => new Bytes(deHex(P, a[0]), true) };
  const ordre = (P, o) => { if (o !== 'big' && o !== 'little') lever(P, 'ValueError', "byteorder must be either 'little' or 'big'"); return o; };
  STATIQUES.int = { from_bytes: (P, a, k) => { const b = octetsDe(P, a[0]), o = ordre(P, a[1] || k.byteorder || 'big'); const L = o === 'big' ? [...b] : [...b].reverse(); let n = 0n; for (const x of L) n = n * 256n + BigInt(x); if (vrai(k.signed) && L.length && L[0] & 0x80) n -= 1n << BigInt(8 * L.length); return Number(n); } };
  METH.int = { to_bytes: (P, a, k, S, n) => { const len = num(a[0] !== undefined ? a[0] : k.length !== undefined ? k.length : 1), o = ordre(P, a[1] || k.byteorder || 'big'); let v = BigInt(num(n)); if (v < 0n) { if (!vrai(k.signed)) lever(P, 'OverflowError', "can't convert negative int to unsigned"); v += 1n << BigInt(8 * len); } if (v >= 1n << BigInt(8 * len)) lever(P, 'OverflowError', 'int too big to convert'); const r = []; for (let i = 0; i < len; i++) { r.unshift(Number(v & 255n)); v >>= 8n; } return new Bytes(o === 'big' ? r : r.reverse()); },
    bit_length: (P, a, k, S, n) => Math.abs(num(n)).toString(2).replace(/^0$/, '').length, bit_count: (P, a, k, S, n) => [...Math.abs(num(n)).toString(2)].filter(c => c === '1').length };
  METH.bool = METH.int;
  METH.float = { is_integer: (P, a, k, S, f) => Number.isInteger(f.v), hex: (P, a, k, S, f) => String(f.v) };

  Object.assign(Y, { Interp, Portee, BUILTINS, METH, STATIQUES, gen, vue, decoder, encoder, octetsDe, entier, hexOctets, deHex, chercher, nomExc, estGen, noter, versInt });
})();

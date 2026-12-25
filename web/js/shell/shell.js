/* RX.Shell : interpréteur de commandes. Chaque commande est un générateur inscrit dans RX.cmd (ou RX.cmdWin). */
(function () {
  'use strict';
  const RX = globalThis.RX; RX.cmd = RX.cmd || {}; RX.cmdWin = RX.cmdWin || {}; RX.aide = RX.aide || {};

  /* Flux de texte entre deux programmes, ou depuis le clavier. */
  class Flux {
    constructor() { this.b = ''; this.fini = false; this.r = null; }
    pousser(s) { this.b += s; this._v(); } fin() { this.fini = true; this._v(); }
    _v() { if (this.r) { const f = this.r; this.r = null; f(); } }
    _att() { return r => { this.r = r; return () => { this.r = null; }; }; }
    /* Une ligne sans son retour, ou null à la fin. */
    *ligne() { for (; ;) { const i = this.b.indexOf('\n'); if (i >= 0) { const l = this.b.slice(0, i); this.b = this.b.slice(i + 1); return l; } if (this.fini) { if (this.b) { const l = this.b; this.b = ''; return l; } return null; } yield this._att(); } }
    *tout() { while (!this.fini) yield this._att(); const s = this.b; this.b = ''; return s; }
    /* Attente d'un morceau quelconque : { s } ou { fin }. */
    morceau() { return r => { const v = () => { if (this.b) { const s = this.b; this.b = ''; r({ s }); return true; } if (this.fini) { r({ fin: true }); return true; } return false; }; if (v()) return () => { }; this.r = v; return () => { this.r = null; }; }; }
  }
  RX.Flux = Flux;

  /* Découpe une ligne en mots et opérateurs. */
  function mots(l, env, win) {
    const o = []; let i = 0, m = null, cite = false; const fin = () => { if (m !== null) { o.push({ m, cite }); m = null; cite = false; } };
    const vars = () => { if (win) { const r = l.slice(i).match(/^%([A-Za-z_]+)%/); if (r) { i += r[0].length; m = (m || '') + (env[r[1].toUpperCase()] || ''); return true; } return false; } const r = l.slice(i).match(/^\$(\{?)([A-Za-z_]\w*|\?|\$)(\}?)/); if (!r) return false; i += r[0].length; m = (m || '') + (env[r[2]] === undefined ? '' : env[r[2]]); return true; };
    while (i < l.length) {
      const c = l[i];
      if (c === ' ' || c === '\t') { fin(); i++; } else if (c === '#' && m === null && !win) break;
      else if (c === "'" && !win) { const j = l.indexOf("'", i + 1); if (j < 0) throw new Error('apostrophe non refermée'); m = (m || '') + l.slice(i + 1, j); cite = true; i = j + 1; }
      else if (c === '"') { i++; m = m || ''; cite = true; while (i < l.length && l[i] !== '"') { if (l[i] === '\\' && !win && '"\\$`'.includes(l[i + 1])) { m += l[i + 1]; i += 2; } else if (!((l[i] === '$' && !win) || (l[i] === '%' && win)) || !vars()) m += l[i++]; } if (i >= l.length) throw new Error('guillemet non refermé'); i++; }
      else if (c === '\\' && !win) { m = (m || '') + (l[i + 1] || ''); i += 2; }
      else if ((c === '$' && !win) || (c === '%' && win)) { if (!vars()) { m = (m || '') + c; i++; } }
      else if ('|&;<>'.includes(c) && !(win && c === ';')) { let op = l.slice(i).match(/^(&&|\|\||>>|&>|>&|[|&;<>])/)[0]; let num = ''; if ((op[0] === '>') && m !== null && /^[12]$/.test(m) && !cite && l[i - 1] === m) { num = m; m = null; } fin(); if (op[0] === '>' && l[i + op.length] === '&' && /[12]/.test(l[i + op.length + 1] || '')) { o.push({ op: num + '>&' + l[i + op.length + 1] }); i += op.length + 2; continue; } o.push({ op: num + op, p0: i, p1: i + op.length }); i += op.length; }
      else if (c === '~' && m === null && !win && /^(\/|\s|$|:)/.test(l.slice(i + 1, i + 2) || '')) { m = env.HOME || '/root'; i++; } /* ~ : le dossier personnel */
      else { m = (m || '') + c; i++; }
    }
    fin(); return o;
  }
  function analyser(l, env, win) {
    const t = mots(l, env, win), liste = []; let pipe = [], c = null, deb = 0; const nouv = () => c = { mots: [], red: [] }; nouv();
    const clos = sep => { if (!c.mots.length && !c.red.length) { if (sep && (pipe.length || sep !== ';')) throw new Error(`erreur de syntaxe près de « ${sep} »`); return; } pipe.push(c); nouv(); };
    for (let i = 0; i < t.length; i++) {
      const x = t[i]; if (x.op === undefined) { c.mots.push(x); continue; }
      if (x.op === '|') { clos('|'); continue; }
      if (['&&', '||', ';', '&'].includes(x.op)) { clos(x.op); if (pipe.length) liste.push({ pipe, sep: x.op, txt: l.slice(deb, x.p0) }); deb = x.p1; pipe = []; continue; }
      if (/>&\d$/.test(x.op)) { c.red.push({ op: x.op }); continue; }
      const f = t[++i]; if (!f || f.op !== undefined) throw new Error('il manque un nom de fichier après « ' + x.op + ' »'); c.red.push({ op: x.op, f: f.m });
    }
    if (c.mots.length || c.red.length) pipe.push(c); else if (pipe.length) throw new Error('il manque une commande après « | »'); if (pipe.length) liste.push({ pipe, sep: ';', txt: l.slice(deb) }); return liste;
  }

  let numero = 0;
  class Shell {
    constructor(h, o = {}) {
      this.h = h; this.sim = h.sim; this.id = o.id || 't' + (++numero); this.win = h.os === 'windows'; this.user = o.user || (h.def && h.def.utilisateur) || 'root'; this.cwd = this.win ? '/Users/koffi' : this.user === 'root' ? '/root' : '/home/' + this.user; this.env = { HOME: this.cwd, USER: this.user, PATH: '/usr/sbin:/usr/bin', '?': '0', $: '1' }; this.hist = []; this.avant = null; this.ecrit = o.ecrit || null; this.alias = { ll: 'ls -l', la: 'ls -a' }; this.surFin = null; this.ferme = false; this.taches = [];
    }
    invite() { if (this.ferme) return ''; if (this.vty && RX.inviteVty) return RX.inviteVty(this); if (this.win) return (this.ps ? 'PS ' : '') + 'C:' + (this.cwd === '/' ? '\\' : this.cwd.replace(/\//g, '\\')) + (this.ps ? '> ' : '>'); const d = this.cwd === this.env.HOME ? '~' : this.cwd.startsWith(this.env.HOME + '/') ? '~' + this.cwd.slice(this.env.HOME.length) : this.cwd; return `${this.user}@${(this.h.fs.lire('/etc/hostname') || this.h.id).trim()}:${d}${this.user === 'root' ? '#' : '$'} `; }
    /* ex : de quoi expliquer la ligne (« Pourquoi cette ligne ? » dans le terminal), seulement quand elle va à l'écran. */
    ecrire(s, ex) { if (!s) return; if (this.ecrit) this.ecrit(s, ex); else this.sim.noter({ node: this.h.id, k: 'tty', L: 7, term: this.id, txt: s, ex, jid: this.sim.cause }); }
    chemin(p) { return this.win ? RX.FS.abs(this.cwd, p.replace(/^c:/i, '').replace(/\\/g, '/')) : RX.FS.abs(this.cwd, p); }
    _glob(m) { if (m.cite || !/[*?]/.test(m.m)) return [m.m]; const i = m.m.lastIndexOf('/'), d = i < 0 ? '' : m.m.slice(0, i + 1), f = m.m.slice(i + 1), re = new RegExp('^' + f.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'); const r = this.h.fs.lister(this.chemin(d || '.')).filter(x => re.test(x) && (f[0] === '.' || x[0] !== '.')); return r.length ? r.map(x => d + x) : [m.m]; }
    /* Lance une ligne ; rend le processus de premier plan, ou null si la ligne est vide. */
    lancer(ligne, o = {}) {
      ligne = ligne.trim(); if (!ligne) return null; if (!o.discret) this.hist.push(ligne); let l;
      if (this.vty) l = [{ pipe: [{ mots: [{ m: 'vtysh' }, { m: '--vty' }, { m: ligne, cite: true }], red: [] }], sep: null, txt: ligne }]; /* dans la console de FRRouting, la ligne entière va à vtysh */
      else try { l = analyser(ligne, this.env, this.win); } catch (e) { this.ecrire((this.win ? '' : 'bash: ') + e.message + '\n'); this.env['?'] = '2'; return null; } if (!l.length) return null;
      const jid = this.sim.trajet('cmd', { cmd: ligne, node: this.h.id, parent: o.parent || 0 }); this.sim.noter({ node: this.h.id, k: 'cmd', L: 7, jid, dir: 'down', term: this.id, cmd: ligne, s: `Sur ${this.h.nom}, vous lancez : ${ligne}`, x: 'processus créé par le shell' });
      const c0 = this.sim.cause; this.sim.cause = jid; this.clavier = new Flux(); const sh = this; const p = new RX.Proc(this.h, this.win ? 'cmd.exe' : 'bash', { cause: jid, uid: this.user }); p.cmd = jid; p.surErreur = e => this.ecrire('erreur interne : ' + e.message + '\n'); this.avant = p; this.env.$ = String(p.pid);
      p.apres.push(c => { if (sh.avant === p) sh.avant = null; if (sh.surFin) sh.surFin(c); }); p.demarrer(this._liste(l, jid)); this.sim.cause = c0; return p;
    }
    *_liste(l, jid) {
      let sauter = null; for (const { pipe, sep, txt } of l) {
        if (sauter && ((sauter === '&&' && this.env['?'] !== '0') || (sauter === '||' && this.env['?'] === '0'))) { sauter = sep === ';' || sep === '&' ? null : sep === sauter ? sauter : sep; if (sauter && sauter !== sep) sauter = sep; continue; }
        this._brut = txt; const ps = this._pipe(l.length > 1 ? analyser(txt, this.env, this.win)[0].pipe : pipe, jid, sep === '&'); if (!ps) { this.env['?'] = '127'; sauter = sep; continue; }
        if (sep === '&') { if (!this.taches.includes(ps[ps.length - 1])) this.taches.push(ps[ps.length - 1]); this.env['?'] = '0'; sauter = null; continue; }
        try { let c = 0; for (const p of ps) c = yield p.attendre(); this.env['?'] = String(c); } finally { for (const p of ps) p.tuer(); }
        sauter = sep;
      } return +this.env['?'];
    }
    _pipe(pipe, jid, fond) {
      const ps = [], prets = []; let entree = fond ? new Flux() : this.clavier;
      for (let i = 0; i < pipe.length; i++) {
        let a = [].concat(...pipe[i].mots.map(m => this._glob(m))); if (a.length && this.alias[a[0]] && !this.win) a = this.alias[a[0]].split(' ').concat(a.slice(1)); while (a[0] === 'sudo') a = a.slice(a[1] && a[1][0] === '-' ? 2 : 1);
        const suite = i < pipe.length - 1 ? new Flux() : null, tty = (s, ex) => this.ecrire(s, ex); let out = suite ? s => suite.pousser(s) : tty, err = tty, ent = entree; const ko = m => { this.ecrire((this.win ? '' : 'bash: ') + m + '\n'); return null; };
        while (a.length && /^[A-Za-z_]\w*=/.test(a[0]) && !this.win) { const [k, ...v] = a.shift().split('='); if (!a.length) this.env[k] = v.join('='); }
        for (const r of pipe[i].red) {
          if (r.op === '2>&1') { err = out; continue; } if (r.op === '>&2' || r.op === '1>&2') { out = err; continue; } const f = this.chemin(r.f);
          if (r.op === '<') { const c = this.h.fs.lire(f); if (c === null) return ko(`${r.f}: No such file or directory`); ent = new Flux(); ent.pousser(c); ent.fin(); continue; }
          if (f === '/dev/null' || /^nul$/i.test(r.f)) { if (r.op.startsWith('2')) err = () => { }; else { out = () => { }; if (r.op === '&>') err = out; } continue; }
          const ajout = r.op.endsWith('>>'); if (!ajout || !this.h.fs.existe(f)) { const e = this.h.fs.ecrire(f, ''); if (e) return ko(`${r.f}: ${e}`); } const w = this._fichier(f); if (r.op.startsWith('2')) err = w; else { out = w; if (r.op === '&>') err = w; }
        }
        if (!a.length) { if (suite) suite.fin(); entree = suite; continue; }
        const nom = a[0], T = this.win ? RX.cmdWin : RX.cmd, cle = this.win ? nom.toLowerCase().replace(/\.exe$/, '') : nom.replace(/^\/(usr\/)?s?bin\//, ''), init = !this.win && nom.match(/^\/etc\/init\.d\/(.+)$/), fn = init ? T.service : Object.prototype.hasOwnProperty.call(T, cle) ? T[cle] : null;
        if (!fn) { if (suite) suite.fin(); this.ecrire(this.win && this.ps ? `${nom} : Le terme « ${nom} » n'est pas reconnu comme nom d'applet de commande, fonction, fichier de script ou programme exécutable.\nVérifiez l'orthographe du nom, ou si un chemin d'accès existe, vérifiez que le chemin d'accès est correct et réessayez.\n` : this.win ? `'${nom}' n'est pas reconnu en tant que commande interne\nou externe, un programme exécutable ou un fichier de commandes.\n` : `bash: ${nom}: command not found\n`); if (RX.surInconnue) RX.surInconnue(this, nom); if (!suite) return null; entree = suite; continue; }
        if (fn.paquet && !this.h.installes.has(fn.paquet)) { if (suite) suite.fin(); this.ecrire(`bash: ${nom}: command not found\n(cette commande s'installe avec : apt install ${fn.paquet})\n`); if (!suite) return null; entree = suite; continue; }
        const p = new RX.Proc(this.h, cle, { cause: jid, uid: this.user }); p.args = a; p.cmd = jid; p.surErreur = e => { err(`${nom}: erreur interne : ${e.message}\n`); if (RX.debug) print(e.stack); };
        /* Ce qui part à l'écran est étiqueté avec le programme qui l'écrit : de quoi expliquer chaque ligne (labo/lignes.js). */
        const surTty = out === tty, brut = this._brut, etiq = f => (t, ex) => f(t, ex || { k: 'ligne', prog: cle, cmd: a.join(' '), brut, node: this.h.id, win: !!this.win });
        if (out === tty) out = etiq(tty); if (err === tty) err = etiq(tty);
        const x = { a: init ? ['service', init[1], a[1]] : a, nom: cle, h: this.h, sh: this, sim: this.sim, p, out, err, ent, tty: !suite && surTty, fichier: q => this.chemin(q), fs: this.h.fs, ln: (s, ex) => out(s + '\n', ex) }; if (suite) p.apres.push(() => suite.fin()); prets.push([p, fn, x]); ps.push(p); entree = suite;
      }
      if (fond && ps.length) { /* bash annonce la tâche avant que le programme n'écrive quoi que ce soit */ this.taches.push(ps[ps.length - 1]); this.ecrire(`[${this.taches.length}] ${ps[ps.length - 1].pid}\n`, { k: 'ligne', prog: 'bash', cmd: '&', node: this.h.id }); }
      for (const [p, fn, x] of prets) { const g = fn(x); p.demarrer(g && g.next ? g : (function* () { return g; })()); } return ps.length ? ps : [Object.assign(new RX.Proc(this.h, 'true'), {}).demarrer((function* () { return 0; })())];
    }
    _fichier(f) { let t = this.h.fs.lire(f) || ''; const x = this.h.fs.noeud(f); if (x && x.w) return s => x.w(s); return s => { t += s; this.h.fs.ecrire(f, t); }; }
    entree(s) { if (this.avant) this.clavier.pousser(s + '\n'); }
    finEntree() { if (this.avant) this.clavier.fin(); }
    interrompre() { if (this.avant) { this.ecrire('^C\n'); const p = this.avant; if (p.surInt) { p.surInt(); return; } p.tuer(130); this.env['?'] = '130'; } }
    /* Complétion : rend { debut, choix }. */
    completer(l) {
      const m = l.match(/([^\s|;&]*)$/)[1], avant = l.slice(0, l.length - m.length).trim(), T = this.win ? RX.cmdWin : RX.cmd;
      if (!avant || /[|;&]$/.test(avant) || avant === 'sudo') return { debut: m, choix: Object.keys(T).filter(c => c.startsWith(m) && !c.startsWith('_') && !T[c].cache && (!T[c].paquet || this.h.installes.has(T[c].paquet))).sort() };
      const s = this.win ? '\\' : '/', i = m.lastIndexOf(s), d = m.slice(0, i + 1), f = m.slice(i + 1), dir = this.chemin(d || '.'); const r = this.h.fs.lister(dir).filter(x => x.startsWith(f)).map(x => d + x + (this.h.fs.estDossier(dir + '/' + x) ? s : ''));
      if (/(systemctl\s+\S+|service)$/.test(avant)) r.push(...[...Object.keys(RX.SERVICES)].filter(x => x.startsWith(m) && this.h.installes.has(x))); if (/\b(dev|-i|ifconfig|dhclient|tcpdump)$/.test(avant)) r.push(...[...this.h.ifs.keys()].filter(x => x.startsWith(m))); return { debut: m, choix: r };
    }
  }
  RX.Shell = Shell; RX.analyserLigne = analyser;
})();

/* RX.Sim : le monde. Horloge virtuelle (ms), file d'événements, câbles, journal, processus.
   Tout ce qui arrive est écrit dans sim.journal ; l'interface ne fait que le lire. */
(function () {
  'use strict';
  const RX = globalThis.RX, U = RX.util, MAC = RX.mac;

  class Sim {
    constructor(opt = {}) {
      this.now = 0; this.file = []; this.n = 0; this.noeuds = new Map(); this.liens = new Map();
      this.journal = []; this.ji = 0; this.trajets = new Map(); this.nj = 0; this.cause = 0;
      this.hasard = U.rng(opt.graine || 20130101); this.enVol = 0; this.maxVol = opt.maxVol || 220; this.tempete = false;
      this.date0 = opt.date || Date.UTC(2026, 0, 12, 9, 0, 0); this.ecoute = null; this.macN = 1;
    }
    /* ---- temps ---- */
    dans(ms, fn, cause) {
      const e = { t: this.now + Math.max(0, ms), n: this.n++, fn, cause: cause || 0, mort: false };
      let lo = 0, hi = this.file.length;
      while (lo < hi) { const m = (lo + hi) >> 1, x = this.file[m]; if (x.t < e.t || (x.t === e.t && x.n < e.n)) lo = m + 1; else hi = m; }
      this.file.splice(lo, 0, e); return e;
    }
    /* Un événement « de fond » (minuterie d'un protocole qui parle sans fin, comme les Hello d'OSPF) : il arrive quand le temps passe, mais il ne suffit pas à rendre le réseau « occupé ». */
    fond(ms, fn) { const e = this.dans(ms, fn); e.fond = true; return e; }
    occupe() { return this.file.some(e => !e.fond); }
    annuler(e) { if (e && !e.mort) { e.mort = true; const i = this.file.indexOf(e); if (i >= 0) this.file.splice(i, 1); } }
    prochain() { return this.file.length ? this.file[0].t : Infinity; }
    pas() {
      const e = this.file.shift(); if (!e) return false;
      e.mort = true; this.now = Math.max(this.now, e.t); this.cause = e.cause; e.fn(); this.cause = 0; return true;
    }
    /* Avance jusqu'à ce que la condition soit vraie, que tout soit calme, ou que la durée soit écoulée. */
    courir(ms = 1e9, cond) {
      const fin = this.now + ms; let g = 0;
      while (this.file.length && this.file[0].t <= fin && (ms < 1e9 || this.occupe())) { if (cond && cond()) return true; this.pas(); if (++g > 2e6) throw new Error('simulation sans fin'); }
      if (ms < 1e9 && !(cond && cond())) this.now = fin;
      return cond ? !!cond() : true;
    }
    date() { return new Date(this.date0 + this.now); }

    /* ---- journal ---- */
    noter(ev) {
      ev.i = this.ji++; ev.t = this.now; if (ev.jid === undefined) ev.jid = this.cause;
      this.journal.push(ev); if (this.journal.length > 30000) this.journal.splice(0, 10000);
      if (this.ecoute) this.ecoute(ev); return ev;
    }
    /* Un trajet = la vie d'un datagramme, de sa création à sa livraison. Il garde son numéro à travers les routeurs. */
    trajet(nom, info) { const id = ++this.nj; this.trajets.set(id, Object.assign({ id, parent: this.cause, nom, t: this.now }, info)); if (this.trajets.size > 8000) for (const k of this.trajets.keys()) { this.trajets.delete(k); if (this.trajets.size < 6000) break; } return id; }
    racine(jid) { let x = this.trajets.get(jid), r = jid, g = 0; while (x && x.parent && g++ < 500) { r = x.parent; x = this.trajets.get(r); } return r; }

    /* ---- topologie ---- */
    ajouter(n) { if (this.noeuds.has(n.id)) throw new Error('nœud en double : ' + n.id); n.sim = this; this.noeuds.set(n.id, n); return n; }
    nouvelleMac(oui = '08:00:27') { const n = this.macN++ * 0x1f3d + 0x2a10; return oui + ':' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(x => x.toString(16).padStart(2, '0')).join(':'); }
    relier(a, ia, b, ib, opt = {}) {
      const A = typeof a === 'string' ? this.noeuds.get(a) : a, B = typeof b === 'string' ? this.noeuds.get(b) : b;
      const pa = A.prise(ia), pb = B.prise(ib);
      if (!pa || !pb) throw new Error(`prise inconnue : ${A.id}/${ia} ou ${B.id}/${ib}`);
      if (pa.lien || pb.lien) throw new Error(`prise déjà utilisée : ${pa.lien ? A.id + '/' + ia : B.id + '/' + ib}`);
      const id = opt.id || `${A.id}.${ia}-${B.id}.${ib}`;
      const l = { id, a: { n: A, i: ia }, b: { n: B, i: ib }, lat: opt.lat === undefined ? 0.2 : opt.lat, debit: opt.debit || 100, perte: opt.perte || 0, gigue: opt.gigue || 0, up: true, type: opt.type || 'cuivre', tampon: opt.tampon, libre: { a: 0, b: 0 } };
      pa.lien = pb.lien = l; this.liens.set(id, l); this.recalculer(); return l;
    }
    couper(id) { const l = this.liens.get(id); if (!l) return; l.a.n.prise(l.a.i).lien = null; l.b.n.prise(l.b.i).lien = null; this.liens.delete(id); this.recalculer(); }
    etatLien(id, up) {
      const l = this.liens.get(id); if (!l || l.up === up) return; l.up = up;
      this.noter({ node: l.a.n.id, k: 'lien', L: 1, jid: 0, lien: id, s: up ? `Le câble entre ${l.a.n.nom} et ${l.b.n.nom} est rebranché.` : `Le câble entre ${l.a.n.nom} et ${l.b.n.nom} est coupé.`, x: up ? 'porteuse détectée' : 'perte de porteuse (NO-CARRIER)' });
      for (const x of [l.a, l.b]) if (x.n.surLien) x.n.surLien(x.i, up); this.recalculer();
    }
    retirer(id) { for (const l of [...this.liens.values()]) if (l.a.n.id === id || l.b.n.id === id) this.couper(l.id); const n = this.noeuds.get(id); if (n && n.eteindre) n.eteindre(); this.noeuds.delete(id); this.recalculer(); }
    recalculer() { stp(this); if (RX.flux) RX.flux.recalc(this); }

    /* ---- le câble ---- */
    emettre(n, i, octets, jid, sens) {
      const p = n.prise(i), l = p && p.lien;
      const base = { node: n.id, iface: i, L: 1, jid, bytes: octets, dir: 'down' };
      if (!l) { this.noter(Object.assign(base, { k: 'perdu', s: `Rien n'est branché sur ${i} : la trame n'ira nulle part.`, x: `${i} : pas de porteuse` })); return; }
      const cote = l.a.n === n && l.a.i === i ? 'a' : 'b', dest = cote === 'a' ? l.b : l.a;
      if (!l.up) { this.noter(Object.assign(base, { k: 'perdu', lien: l.id, s: 'Le câble est coupé : la trame est perdue.', x: `${i} : NO-CARRIER` })); return; }
      if (this.enVol >= this.maxVol) { this.tempete = true; this.noter(Object.assign(base, { k: 'perdu', lien: l.id, tempete: true, s: 'Le réseau est saturé : la trame est abandonnée.', x: `file d'émission pleine, plus de ${this.maxVol} trames en vol` })); return; }
      const duree = octets.length * 8 / (l.debit * 1000), dep = Math.max(this.now, l.libre[cote]); l.libre[cote] = dep + duree;
      const fq = RX.flux ? RX.flux.file(this, l, cote) : 0; /* derrière les gros transferts qui saturent le lien */
      /* gigue : un délai qui varie d'une trame à l'autre (radio, satellite), sans jamais doubler la trame précédente */
      const gi = l.gigue ? Math.round(this.hasard() * l.gigue * 100) / 100 : 0; let arr = dep + duree + l.lat + fq + gi; if (l.gigue) { const A = l.arrivee || (l.arrivee = { a: 0, b: 0 }); arr = Math.max(arr, A[cote] + 0.001); A[cote] = arr; } const perdue = l.perte > 0 && this.hasard() * 100 < l.perte;
      this.enVol++;
      this.noter(Object.assign(base, { k: 'tx', lien: l.id, vers: dest.n.id, versIface: dest.i, fin: arr, perdue, s: `La trame part sur le câble vers ${dest.n.nom}.`, x: `${octets.length} octets sur ${i}, ${duree.toFixed(3)} ms d'émission + ${l.lat} ms de propagation${gi ? ` + ${gi} ms de gigue (le délai de ce lien varie d'une trame à l'autre)` : ''}${fq ? ` + ${fq} ms d'attente dans la file, derrière un transfert qui sature le lien` : ''}` }));
      this.dans(arr - this.now, () => {
        this.enVol--;
        if (this.tempete && this.enVol < this.maxVol / 2) this.tempete = false;
        if (perdue || !l.up) { this.noter({ node: n.id, iface: i, L: 1, jid, bytes: octets, k: 'perdu', lien: l.id, s: 'La trame s\'est perdue en route.', x: l.up ? `perte aléatoire (${l.perte} %)` : 'câble coupé pendant le transit' }); return; }
        dest.n.recevoir(dest.i, octets, jid);
      }, jid);
    }
  }

  /* ================= concentrateur ================= */
  class Boitier {
    constructor(sim, c, pre) { this.id = c.id; this.nom = c.nom || c.id; this.role = c.role || ''; this.type = c.type; this.ports = {}; this.ordre = []; for (let i = 1; i <= (c.ports || 8); i++) { const n = pre + i; this.ordre.push(n); this.ports[n] = { nom: n, lien: null }; } sim.ajouter(this); }
    prise(i) { return this.ports[i]; }
    libre() { return this.ordre.find(p => !this.ports[p].lien); }
  }
  class Hub extends Boitier {
    constructor(sim, c) { super(sim, Object.assign({ type: 'hub' }, c), 'p'); }
    recevoir(i, b, jid) {
      const s = this.ordre.filter(p => p !== i && this.ports[p].lien);
      this.sim.noter({ node: this.id, iface: i, k: 'hub', L: 1, jid, bytes: b, sorties: s, s: `${this.nom} ne lit rien : il répète le signal sur toutes ses autres prises.`, x: `répéteur : ${i} → ${s.join(', ') || 'aucun port'}` });
      for (const p of s) this.sim.emettre(this, p, b, jid);
    }
  }

  /* ================= commutateur ================= */
  class Switch extends Boitier {
    constructor(sim, c) {
      super(sim, Object.assign({ type: 'switch' }, c), 'p'); this.cam = new Map(); this.vieux = 300000; this.stp = !!c.stp; this.mac = sim.nouvelleMac('00:1b:54'); this.camMax = c.camMax || 8192;
      for (const p of this.ordre) Object.assign(this.ports[p], { mode: 'access', vlan: 1, up: true, bloque: false, rx: 0, tx: 0 });
      for (const p in c.vlans || {}) this.vlan(p, c.vlans[p]);
    }
    vlan(p, v) { const q = this.ports[p]; if (!q) return; if (v === 'trunk') { q.mode = 'trunk'; } else { q.mode = 'access'; q.vlan = +v; } for (const [k, e] of this.cam) if (e.port === p) this.cam.delete(k); }
    table() { const r = []; for (const [k, e] of this.cam) { if (this.sim.now - e.t > this.vieux) { this.cam.delete(k); continue; } r.push({ mac: k.split('|')[1], vlan: +k.split('|')[0], port: e.port, age: this.sim.now - e.t }); } return r; }
    recevoir(i, b, jid) {
      const sim = this.sim, p = this.ports[i], f = RX.codec.lire(b), dit = o => sim.noter(Object.assign({ node: this.id, iface: i, L: 2, jid, bytes: b }, o));
      if (!p.up) return; p.rx++;
      if (p.bloque) { dit({ k: 'stp', s: `${this.nom} a bloqué la prise ${i} pour éviter une boucle : trame ignorée.`, x: `STP : port ${i} en état BLOCKING` }); return; }
      const v = f.vlan ? f.vlan.id : p.vlan;
      if (f.vlan && p.mode === 'access' && f.vlan.id !== p.vlan) { dit({ k: 'jete', s: `Trame étiquetée VLAN ${f.vlan.id} sur une prise du VLAN ${p.vlan} : rejetée.`, x: 'port access, étiquette 802.1Q inattendue' }); return; }
      if ((this.secu || p.ps) && RX.secu && !RX.secu.filtrer(this, i, f, v, dit)) return;
      const src = f.eth.src, dst = f.eth.dst, cle = v + '|' + src, vu = this.cam.get(cle), neuf = !vu || vu.port !== i || sim.now - vu.t > this.vieux;
      if (!MAC.isGroup(src) && (vu || this.cam.size < this.camMax)) this.cam.set(cle, { port: i, t: sim.now });
      const multi = Object.values(this.ports).some(q => q.vlan !== 1 || q.mode === 'trunk'), vt = multi ? ` (VLAN ${v})` : '';
      if (neuf) dit({ k: 'cam', mac: src, table: this.table(), s: `${this.nom} apprend : la machine ${src} est derrière la prise ${i}${vt}.`, x: vu ? `CAM : ${src} déplacée de ${vu.port} vers ${i}` : `CAM : nouvelle entrée ${src} → ${i}, vlan ${v}` });
      let s = [], k, txt, tx; const d = this.cam.get(v + '|' + dst), bon = q => this.ports[q].lien && this.ports[q].up && !this.ports[q].bloque && q !== i && (this.ports[q].mode === 'trunk' || this.ports[q].vlan === v);
      if (!MAC.isGroup(dst) && d && sim.now - d.t <= this.vieux) {
        if (d.port === i) { dit({ k: 'jete', s: `Le destinataire est du même côté que l'expéditeur : ${this.nom} ne renvoie rien.`, x: `filtrage : ${dst} est aussi sur ${i}` }); return; }
        s = bon(d.port) ? [d.port] : []; k = 'commute'; txt = `${this.nom} trouve ${dst} dans sa table : prise ${d.port}, et elle seule.`; tx = `CAM : ${dst} → ${d.port}`;
      } else {
        s = this.ordre.filter(bon); k = 'inonde';
        txt = dst === MAC.BCAST ? `La trame est pour tout le monde : ${this.nom} la copie sur toutes ses autres prises${vt}.` : MAC.isGroup(dst) ? `Trame multidiffusion : ${this.nom} la copie partout${vt}.` : `${this.nom} ne sait pas encore où est ${dst} : il copie la trame partout, sauf d'où elle vient${vt}.`;
        tx = (dst === MAC.BCAST ? 'broadcast' : MAC.isGroup(dst) ? 'multicast' : 'unicast inconnu') + ` : inondation ${i} → ${s.join(', ') || 'aucun port'}`;
      }
      dit({ k, sorties: s, mac: dst, table: this.table(), s: txt, x: tx });
      const nu = RX.codec.desetiqueter(b);
      for (const q of s) { const Q = this.ports[q]; Q.tx++; sim.emettre(this, q, Q.mode === 'trunk' && v !== 1 ? RX.codec.etiqueter(nu, v) : nu, jid); }
    }
  }

  /* Arbre couvrant : résultat de 802.1D calculé d'un coup (les BPDU ne sont pas simulées). */
  function stp(sim) {
    const sw = [...sim.noeuds.values()].filter(n => n.type === 'switch'), avant = sw.map(s => s.ordre.map(p => s.ports[p].bloque ? 1 : 0).join('')).join('|'); for (const s of sw) for (const p of s.ordre) s.ports[p].bloque = false;
    stpArbre(sim, sw);
    /* L'arbre a changé : comme un vrai switch qui reçoit une notification de changement de topologie, chacun oublie ce qu'il a appris. */
    if (sw.map(s => s.ordre.map(p => s.ports[p].bloque ? 1 : 0).join('')).join('|') !== avant) for (const s of sw) if (s.stp) s.cam.clear();
  }
  function stpArbre(sim, sw) {
    const on = sw.filter(s => s.stp).sort((a, b) => (a.priorite || 32768) - (b.priorite || 32768) || (a.mac < b.mac ? -1 : 1)); if (!on.length) return;
    const vus = new Set();
    for (const r of on) {
      if (vus.has(r)) continue; vus.add(r); const q = [r], garde = new Set();
      while (q.length) { const s = q.shift(); for (const p of s.ordre) { const l = s.ports[p].lien; if (!l || !l.up) continue; const o = l.a.n === s ? l.b : l.a; if (o.n.type !== 'switch' || !o.n.stp || vus.has(o.n)) continue; vus.add(o.n); garde.add(l); q.push(o.n); } }
      for (const l of sim.liens.values()) if (l.up && l.a.n.type === 'switch' && l.b.n.type === 'switch' && l.a.n.stp && l.b.n.stp && !garde.has(l) && vus.has(l.a.n)) {
        if (l.b.n.ports[l.b.i].garde || l.a.n.ports[l.a.i].garde) continue;
        const x = l.a.n.mac > l.b.n.mac ? l.a : l.b; if (!l.a.n.ports[l.a.i].bloque && !l.b.n.ports[l.b.i].bloque) x.n.ports[x.i].bloque = true;
      }
      for (const l of garde) { l.a.n.ports[l.a.i].bloque = false; l.b.n.ports[l.b.i].bloque = false; }
    }
  }

  /* ================= processus (générateurs) =================
     Une attente est une fonction (reprendre) => annuler. Un processus fait « const v = yield attente ». */
  const att = RX.att = {
    dormir: (sim, ms) => r => { const e = sim.dans(ms, () => r()); return () => sim.annuler(e); },
    course: (...w) => r => { let fini = false; const a = []; w.forEach((x, i) => { if (fini) return; const c = x(v => { if (fini) return; fini = true; a.forEach((f, j) => j !== i && f && f()); r({ i, v }); }); if (fini) { if (c && a.length < i) c(); } else a[i] = c; }); return () => { fini = true; a.forEach(f => f && f()); }; },
    /* Attente avec délai : rend undefined si le délai est dépassé. */
    max: (sim, ms, w) => r => att.course(w, att.dormir(sim, ms))(x => r(x.i === 0 ? x.v : undefined)),
    maintenant: v => r => { r(v); return () => { }; },
  };
  class Proc {
    constructor(hote, nom, opt = {}) { this.hote = hote; this.sim = hote.sim; this.nom = nom; this.pid = hote.pid = (hote.pid || 400) + 1 + Math.floor(hote.sim.hasard() * 3); this.ppid = opt.ppid || 1; this.uid = opt.uid || 'root'; this.cause = opt.cause || hote.sim.cause; this.fini = false; this.code = 0; this.apres = []; this.t0 = hote.sim.now; hote.procs.set(this.pid, this); }
    demarrer(gen) { this.gen = gen; this._suite(); return this; }
    _suite(v) {
      const sim = this.sim;
      for (;;) {
        if (this.fini) return; let r; const c0 = sim.cause; if (!sim.cause) sim.cause = this.cause;
        const fs = this.hote.fs, q0 = fs && fs.qui; if (fs) fs.qui = this.uid; /* les fichiers créés appartiennent à l'utilisateur du processus */
        try { this.enMarche = true; r = this.gen.next(v); } catch (e) { if (fs) fs.qui = q0; this.enMarche = false; sim.cause = c0; if (this.surErreur) this.surErreur(e); else if (typeof console !== 'undefined') console.error(this.nom, e.message, e.stack); this._fin(1); return; }
        this.enMarche = false; if (fs) fs.qui = q0;
        if (this.aTuer || r.done) { sim.cause = c0; if (this.aTuer && !r.done) { this.enMarche = false; this.tuer(); } else this._fin(typeof r.value === 'number' ? r.value : 0); return; }
        let sync = true, deja = false, val; this.annule = null;
        const a = r.value(x => { if (deja) return; deja = true; if (sync) { val = x; return; } this.annule = null; this._suite(x); });
        sync = false; sim.cause = c0; if (!deja) { this.annule = a; return; } v = val;
      }
    }
    tuer(code = 130) { if (this.fini) return; if (this.enMarche) { this.aTuer = true; return; } if (this.annule) this.annule(); this.fini = false; try { const g = this.gen.return(); if (g && !g.done) { /* un finally ne doit pas attendre */ } } catch (e) { } this._fin(code); }
    _fin(c) { if (this.fini) return; this.fini = true; this.code = c; this.hote.procs.delete(this.pid); const a = this.apres; this.apres = []; a.forEach(f => f(c)); }
    attendre() { return r => { if (this.fini) { r(this.code); return () => { }; } this.apres.push(r); return () => { this.apres = this.apres.filter(x => x !== r); }; }; }
  }

  RX.Sim = Sim; RX.Hub = Hub; RX.Switch = Switch; RX.Proc = Proc;
})();

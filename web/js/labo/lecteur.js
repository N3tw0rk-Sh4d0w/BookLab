/* RX.Lecteur : fait défiler le journal de la simulation à vitesse humaine.
   La tête de lecture avance d'un groupe d'événements à la fois ; quand elle arrive au bout, la simulation calcule la suite. */
(function () {
  'use strict';
  const RX = globalThis.RX;
  const el = RX.el = function (t, a, ...c) { const e = t.startsWith('svg:') ? document.createElementNS('http://www.w3.org/2000/svg', t.slice(4)) : document.createElement(t); for (const k in a || {}) { const v = a[k]; if (v === null || v === undefined || v === false) continue; if (k === 'class') e.setAttribute('class', v); else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') for (const s in v) e.style.setProperty(s, v[s]); else e.setAttribute(k, v === true ? '' : v); } for (const x of c.flat(9)) if (x !== null && x !== undefined && x !== false) e.append(x.nodeType ? x : String(x)); return e; };
  /* Remplace le contenu en ignorant les vides. */
  RX.mettre = (e, ...c) => e.replaceChildren(...c.flat(9).filter(x => x !== null && x !== undefined && x !== false));
  /* Durées par vitesse : [étape dans une machine, trajet sur un câble, temps mort] en ms. */
  const VIT = RX.VITESSES = [{ nom: 'Lent', t: [1500, 1700, 700] }, { nom: 'Normal', t: [440, 760, 380] }, { nom: 'Rapide', t: [80, 230, 120] }, { nom: 'Direct', t: [0, 0, 0] }];
  const SILENCE = new Set(['tty', 'cmd']);

  class Lecteur {
    constructor(sim) { this.sim = sim; this.tete = sim.ji; this.maxTty = sim.ji; this.vitesse = 1; this.pause = false; this.actif = true; this.abonnes = []; this.tic = null; this.groupe = null; this.cid = 0; this.nCid = 0; this.debut = sim.ji; }
    sur(f) { this.abonnes.push(f); return () => { this.abonnes = this.abonnes.filter(x => x !== f); }; }
    _dire(t, d) { for (const f of this.abonnes) f(t, d); }
    ev(i) { const j = this.sim.journal, b = j.length ? j[0].i : 0; return j[i - b]; }
    get enDirect() { return this.tete >= this.sim.ji; }
    /* Groupe suivant : des émissions simultanées d'un même équipement se jouent ensemble. */
    _prendre() { const e = this.ev(this.tete); if (!e) return null; const g = [e]; let k = this.tete + 1; if (e.k === 'tx' || e.k === 'perdu') for (let x; (x = this.ev(k)) && x.k === e.k && x.node === e.node && x.t === e.t && x.jid === e.jid; k++) g.push(x); return { evs: g, e, fin: k }; }
    _facteur() { if (this.sim.enVol > 4) return this.sim.enVol > 40 ? 25 : this.sim.enVol > 8 ? 8 : 3.5; if (this.vitesse === 0) return 1; const n = this.nCid; return n < 90 ? 1 : n < 220 ? 1.5 : n < 500 ? 3 : n < 1200 ? 8 : 30; }
    reveiller() { if (!this.tic && !this.pause && this.actif) this._tour(); }
    _tour() {
      this.tic = null; if (this.pause || !this.actif) return; const V = VIT[this.vitesse].t; let garde = 0; const t0 = performance.now();
      for (; ;) {
        if (this.enDirect) {
          if (!this.sim.occupe()) { this._dire('calme'); return; }
          const avant = this.sim.now; this.sim.pas(); const saut = this.sim.now - avant; if (this.enDirect) { if (++garde > 400 || performance.now() - t0 > 12) { this.tic = setTimeout(() => this._tour(), 0); return; } if (saut > 200 && V[2]) { this._dire('attente', saut); this.tic = setTimeout(() => this._tour(), Math.min(V[2] * (saut > 3000 ? 1.6 : 1), 1200) / Math.min(this._facteur(), 4)); return; } continue; }
          if (saut > 200 && V[2]) { this._dire('attente', saut); this.tic = setTimeout(() => this._tour(), V[2] / Math.min(this._facteur(), 4)); return; }
        }
        const d = this._jouer(); if (d > 0) { this.tic = setTimeout(() => this._tour(), d); return; } if (++garde > 400 || performance.now() - t0 > 12) { this.tic = setTimeout(() => this._tour(), 0); return; }
      }
    }
    _jouer(manuel) {
      const g = this._prendre(); if (!g) return 0; this.tete = g.fin; const e = g.e, V = VIT[manuel ? Math.min(this.vitesse, 1) : this.vitesse].t; if (e.k === 'cmd') { this.cid = e.jid; this.nCid = 0; this.debut = e.i; } this.nCid += g.evs.length;
      if (e.k === 'tty') { if (e.i >= this.maxTty) { this.maxTty = e.i + 1; this._dire('tty', e); } return 0; } const d = SILENCE.has(e.k) ? 0 : (e.k === 'tx' ? V[1] : e.k === 'ignore' || e.k === 'cam' || e.k === 'udp' ? V[0] * 0.6 : e.k === 'etat' ? V[0] * 0.5 : V[0]) / (manuel ? 1 : this._facteur()) * (manuel ? 1 : this.lenteur || 1); this.groupe = g; this.retenue = 0; this._dire('groupe', { g, duree: d }); return manuel ? 0 : d + (this.retenue || 0); /* une vue peut demander un temps de lecture en plus */
    }
    basculer() { this.pause = !this.pause; if (this.pause) { clearTimeout(this.tic); this.tic = null; } else this.reveiller(); this._dire('etat'); }
    arreter() { if (!this.pause) this.basculer(); }
    /* Un seul pas : avance jusqu'au prochain événement visible. */
    avancer() { this.arreter(); for (let n = 0; n < 5000; n++) { while (this.enDirect) { if (!this.sim.occupe()) { this._dire('calme'); return; } this.sim.pas(); } const e = this.ev(this.tete); this._jouer(true); if (e && !SILENCE.has(e.k)) return; } }
    reculer() { this.arreter(); for (let k = (this.groupe ? this.groupe.e.i : this.tete) - 1; k >= this.debut; k--) { const e = this.ev(k); if (!e) return; if (!SILENCE.has(e.k)) { while (e.k === 'tx' && this.ev(k - 1) && this.ev(k - 1).k === 'tx' && this.ev(k - 1).node === e.node && this.ev(k - 1).t === e.t && this.ev(k - 1).jid === e.jid) k--; this.aller(k); return; } } }
    aller(i) { this.arreter(); this.tete = i; const g = this._prendre(); if (!g) return; this.tete = g.fin; this.groupe = g; this._dire('groupe', { g, duree: 0, saut: true }); }
    /* Va directement au bout : calcule tout ce qui reste sans l'animer. */
    finir(max = 4000) { let n = 0; const p = this.pause; while (n++ < max) { if (this.enDirect) { if (!this.sim.occupe()) break; this.sim.pas(); continue; } const e = this.ev(this.tete); if (!e) break; if (e.k === 'cmd') { this.cid = e.jid; this.debut = e.i; this.nCid = 0; } if (e.k === 'tty' && e.i >= this.maxTty) { this.maxTty = e.i + 1; this._dire('tty', e); } if (!SILENCE.has(e.k)) this.groupe = this._prendre(); this.tete++; } if (this.groupe) this._dire('groupe', { g: this.groupe, duree: 0, saut: true }); if (!p) this.reveiller(); }
    /* Absorbe sans animation ce qui est déjà calculé (avant une nouvelle commande). */
    rattraper() { while (!this.enDirect) { const e = this.ev(this.tete); if (!e) { this.tete = this.sim.ji; break; } if (e.k === 'tty' && e.i >= this.maxTty) { this.maxTty = e.i + 1; this._dire('tty', e); } this.tete++; } }
    detruire() { this.actif = false; clearTimeout(this.tic); this.abonnes = []; }
    /* Octets d'un trajet au plus près d'un instant (le paquet n'existe en octets qu'une fois mis en trame). */
    octets(e) { if (e.bytes) return e.bytes; const j = this.sim.journal, b = j.length ? j[0].i : 0; for (let k = e.i - b; k >= 0 && e.i - b - k < 4000; k--) if (j[k] && j[k].jid === e.jid && j[k].bytes) return j[k].bytes; for (let k = e.i - b + 1; k < j.length; k++) if (j[k].jid === e.jid && j[k].bytes) return j[k].bytes; return null; }
    /* Octets du même trajet avant cet événement, quand ils diffèrent. */
    octetsAvant(e) { const j = this.sim.journal, b = j.length ? j[0].i : 0, o = this.octets(e); for (let k = e.i - b - 1; k >= 0 && e.i - b - k < 4000; k--) if (j[k].jid === e.jid && j[k].bytes && j[k].bytes !== o) { const x = j[k].bytes; if (x.length !== o.length || x.some((v, n) => v !== o[n])) return x; } return null; }
  }
  RX.Lecteur = Lecteur;
})();

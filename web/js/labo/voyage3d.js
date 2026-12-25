/* Le voyage en 3D : on suit le message comme si on était lui, d'une machine à l'autre.
   Chaque machine est une tour, un étage par couche (7 en haut, 1 en bas) ; entre la couche 7 et la couche 4,
   la frontière entre le programme et le noyau. Le paquet est un empilement d'enveloppes (une par en-tête),
   qui se ferment à la descente et s'ouvrent à la montée ; sur le support, il devient un train de bits.
   Le récit (plans, commentaires) vient de RX.voyage : ce fichier ne fait que le mettre en scène.
   Trois.js est chargé comme script classique (web/js/vendor/three.min.js). */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el;
  const COUL = { 7: '#b99bee', 4: '#82abf7', 3: '#4fc5a2', 2: '#e6a94f', 1: '#f0859b' };
  const NOMS = { 7: 'Application', 4: 'Transport', 3: 'Réseau', 2: 'Liaison', 1: 'Physique' };
  const FOND = 0x0a1116, ETAGE = 2.4, LARGE = 4.6;
  const POLICE = '"Red Hat Text", system-ui, sans-serif', MONO = 'Hack, ui-monospace, monospace';
  const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const doux = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  RX.webgl = () => { try { const c = document.createElement('canvas'); return !!(globalThis.THREE && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; } };

  /* ---------- textes dessinés sur toile ---------- */
  function toile(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
  function arrondi(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function etiquette(T, texte, o = {}) {
    const fs = o.fs || 30, pad = 14, [c0, g0] = toile(8, 8); g0.font = `${o.gras ? 700 : 500} ${fs}px ${o.mono ? MONO : POLICE}`;
    const L = String(texte).split('\n'), w = Math.ceil(Math.max(...L.map(l => g0.measureText(l).width))) + pad * 2 + (o.pastille ? fs : 0), h = L.length * fs * 1.25 + pad * 1.4;
    const [c, g] = toile(w, Math.ceil(h)); g.font = g0.font; g.textBaseline = 'middle';
    arrondi(g, 1, 1, w - 2, h - 2, 10); g.fillStyle = o.fond || 'rgba(10,17,22,.86)'; g.fill(); if (o.bord) { g.lineWidth = 3; g.strokeStyle = o.bord; g.stroke(); }
    if (o.pastille) { g.fillStyle = o.pastille; g.beginPath(); g.arc(pad + fs * .3, h / 2, fs * .26, 0, 7); g.fill(); }
    g.fillStyle = o.coul || '#e2eaec'; L.forEach((l, i) => g.fillText(l, pad + (o.pastille ? fs * .8 : 0), pad * .7 + fs * .62 + i * fs * 1.25));
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
    const s = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, depthTest: o.devant ? false : true }));
    const k = (o.taille || .5) / fs; s.scale.set(w * k, h * k, 1); if (o.devant) s.renderOrder = 10; s.userData.w = w * k; s.userData.h = h * k; return s;
  }
  /* Un panneau holographique : un titre, puis des lignes (tableau ou texte). */
  function panneau(T, titre, lignes, o = {}) {
    const W = 760, lh = 38, cols = o.cols, n = lignes.length + (cols ? 1 : 0), H = 70 + n * lh + 18, [c, g] = toile(W, H);
    arrondi(g, 2, 2, W - 4, H - 4, 18); g.fillStyle = 'rgba(12,22,30,.9)'; g.fill(); g.lineWidth = 3; g.strokeStyle = o.coul || '#82abf7'; g.stroke();
    g.fillStyle = o.coul || '#82abf7'; g.font = `700 30px ${POLICE}`; g.textBaseline = 'middle'; g.fillText(titre, 24, 38);
    let y = 70 + lh / 2; const X = cols ? cols.map((_, i) => 24 + i * (W - 48) / cols.length) : [24];
    if (cols) { g.font = `600 22px ${POLICE}`; g.fillStyle = '#7f949d'; cols.forEach((t, i) => g.fillText(t, X[i], y)); y += lh; }
    for (const l of lignes) {
      const v = Array.isArray(l.v) ? l.v : [l.v || l];
      if (l.oui || l.manque) { g.fillStyle = l.manque ? 'rgba(240,133,155,.22)' : 'rgba(79,197,162,.22)'; arrondi(g, 12, y - lh / 2 + 3, W - 24, lh - 6, 8); g.fill(); }
      g.font = `${l.oui ? 700 : 400} 24px ${o.mono === false ? POLICE : MONO}`; g.fillStyle = l.manque ? '#f0859b' : l.oui ? '#e2eaec' : '#b6c6cc';
      v.forEach((t, i) => { let s = String(t); while (s.length > 2 && g.measureText(s).width > (W - 48) / v.length - 12) s = s.slice(0, -2) + '…'; g.fillText(s, X[i] || 24, y); }); y += lh;
    }
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4;
    const m = new T.Mesh(new T.PlaneGeometry(1, H / W), new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, side: T.DoubleSide }));
    m.scale.setScalar(o.largeur || 6); m.userData.face = true; return m;
  }
  /* Halo lumineux (sprite additif). */
  let halo = null;
  function texHalo(T) { if (halo) return halo; const [c, g] = toile(128, 128), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); halo = new T.CanvasTexture(c); return halo; }
  const lueur = (T, coul, t) => { const s = new T.Sprite(new T.SpriteMaterial({ map: texHalo(T), color: coul, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); s.scale.setScalar(t); return s; };
  let texBit = {};
  /* Libérer la mémoire de la carte graphique (sauf les textures partagées des bits et du halo). */
  const jeter = o => o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) { const m = x.material; if (m.map && m.map !== halo && !Object.values(texBit).includes(m.map)) m.map.dispose(); m.dispose(); } });
  const vider = g => { for (const o of [...g.children]) { g.remove(o); jeter(o); } };
  function bitTex(T, b) { if (texBit[b]) return texBit[b]; const [c, g] = toile(64, 64); g.font = `700 50px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#f0859b'; g.shadowBlur = 14; g.fillStyle = '#ffd9e1'; g.fillText(b, 32, 34); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return texBit[b] = t; }

  /* =====================================================================
     La scène
     ===================================================================== */
  class Scene3D {
    constructor(hote, sim, V) {
      const T = this.T = globalThis.THREE; this.sim = sim; this.V = V; this.hote = hote;
      this.r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); this.r.setClearColor(FOND, 1); this.r.outputColorSpace = T.SRGBColorSpace;
      hote.prepend(this.r.domElement); this.r.domElement.className = 'v3-toile';
      const S = this.s = new T.Scene(); S.fog = new T.FogExp2(FOND, .0065);
      this.cam = new T.PerspectiveCamera(50, 1, .1, 1500);
      S.add(new T.HemisphereLight(0x9fc4ff, 0x0b1218, .9)); const d = new T.DirectionalLight(0xffffff, 1.1); d.position.set(30, 60, 40); S.add(d);
      this.monde(); this.tours = new Map(); this.cables = new Map(); this.modules = new Map();
      for (const id of this.ids) this.tour(id); for (const l of sim.liens.values()) if (this.pos.has(l.a.n.id) && this.pos.has(l.b.n.id)) this.cable(l);
      this.paquet = new T.Group(); this.paquet.visible = false; S.add(this.paquet); this.coquilles = []; this.bits = new T.Group(); S.add(this.bits); this.effets = new T.Group(); S.add(this.effets);
      this.oeil = { pos: new T.Vector3(0, 60, 80), cible: new T.Vector3() }; this.cam.position.copy(this.oeil.pos); this.zoom = 1; this.az = 0; this.el = 0; this.anim = []; this.t0 = performance.now();
      this._souris(); this.ro = new ResizeObserver(() => this.taille()); this.ro.observe(hote); this.taille();
      const boucle = () => { if (this.mort) return; this.raf = requestAnimationFrame(boucle); if (!document.hidden) this.image(); }; boucle();
    }
    /* ---- le décor : fond étoilé, sol en grille ---- */
    monde() {
      const T = this.T, S = this.s, sim = this.sim, ids = this.ids = [...sim.noeuds.keys()].filter(id => { const n = sim.noeuds.get(id); return n && n.type !== 'conteneur'; });
      /* Les machines à leur place du plan, à une échelle où deux voisines ne se touchent jamais. */
      const P = ids.map(id => { const n = sim.noeuds.get(id); return [id, +n.x || 0, +n.y || 0]; }); let dmin = Infinity;
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) dmin = Math.min(dmin, Math.hypot(P[i][1] - P[j][1], P[i][2] - P[j][2]) || Infinity);
      const k = Math.max(.05, Math.min(.2, 15 / (isFinite(dmin) ? dmin : 100))), cx = P.reduce((a, p) => a + p[1], 0) / (P.length || 1), cy = P.reduce((a, p) => a + p[2], 0) / (P.length || 1);
      this.pos = new Map(P.map(([id, x, y]) => [id, new T.Vector3((x - cx) * k, 0, (y - cy) * k)])); this.centre = new T.Vector3();
      this.etendue = Math.max(20, ...[...this.pos.values()].map(v => v.length())) + 8;
      const N = 1400, g = new T.BufferGeometry(), a = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const u = Math.random() * 2 - 1, f = Math.random() * 6.283, r = 260 + Math.random() * 300, q = Math.sqrt(1 - u * u); a.set([r * q * Math.cos(f), Math.abs(r * u) * .9 + 10, r * q * Math.sin(f)], i * 3); }
      g.setAttribute('position', new T.BufferAttribute(a, 3)); S.add(new T.Points(g, new T.PointsMaterial({ color: 0x9cc3d8, size: 1.3, sizeAttenuation: true, transparent: true, opacity: .75, fog: false })));
      const gr = new T.GridHelper(this.etendue * 3, Math.round(this.etendue * 3 / 4), 0x1d3340, 0x14232c); gr.material.transparent = true; gr.material.opacity = .55; S.add(gr);
      const disque = new T.Mesh(new T.CircleGeometry(this.etendue * 1.6, 64), new T.MeshBasicMaterial({ color: 0x0d1820, transparent: true, opacity: .6 })); disque.rotation.x = -Math.PI / 2; disque.position.y = -.02; S.add(disque);
    }
    hauteur(id, L) { const n = this.sim.noeuds.get(id), C = RX.chemins.couchesDe(n), i = [...C].reverse().indexOf(L); return 1.1 + (i < 0 ? 0 : i) * ETAGE; }
    /* Vers où regarde la tour : vers l'extérieur du réseau, pour que la caméra voie le reste derrière elle. */
    face(id) { const p = this.pos.get(id), v = p.clone().sub(this.centre); v.y = 0; if (v.length() < .5) v.set(0, 0, 1); return v.normalize(); }
    cote(id) { return new this.T.Vector3(0, 1, 0).cross(this.face(id)).normalize(); }
    /* ---- une machine : une tour, un étage par couche ---- */
    tour(id) {
      const T = this.T, n = this.sim.noeuds.get(id), P = this.pos.get(id), G = new T.Group(), C = RX.chemins.couchesDe(n), sur = this.V.noeuds.has(id), g = RX.voyage.genre(n);
      G.position.copy(P); this.s.add(G); const etages = {};
      const socle = new T.Mesh(new T.BoxGeometry(LARGE + 1, .5, LARGE + 1), new T.MeshStandardMaterial({ color: 0x17242d, roughness: .7, metalness: .2 })); socle.position.y = .25; G.add(socle);
      for (const L of C) {
        const y = this.hauteur(id, L), c = new T.Color(COUL[L]), E = new T.Group(); E.position.y = y; G.add(E);
        const dalle = new T.Mesh(new T.BoxGeometry(LARGE, .14, LARGE), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .15, transparent: true, opacity: sur ? .16 : .07, depthWrite: false })); E.add(dalle);
        const bord = new T.LineSegments(new T.EdgesGeometry(dalle.geometry), new T.LineBasicMaterial({ color: c, transparent: true, opacity: sur ? .9 : .35 })); E.add(bord);
        const lab = etiquette(T, `${L} · ${NOMS[L]}`, { fs: 26, taille: .3, coul: COUL[L], fond: 'rgba(10,17,22,.7)' }); lab.position.set(0, .45, 0).add(this.face(id).multiplyScalar(LARGE / 2 + .2)).add(this.cote(id).multiplyScalar(-LARGE / 2 + lab.userData.w / 2)); lab.visible = sur; E.add(lab);
        etages[L] = { E, dalle, bord, lab, c };
      }
      const haut = this.hauteur(id, C[0]);
      /* Le puits central, où le paquet monte et descend. */
      const puits = new T.Mesh(new T.CylinderGeometry(.35, .35, haut + .4, 16, 1, true), new T.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: sur ? .07 : .03, depthWrite: false, side: T.DoubleSide })); puits.position.y = (haut + .4) / 2; G.add(puits);
      /* La frontière entre le programme (espace utilisateur) et le noyau. */
      let front = null; if (C.includes(7) && C.includes(4)) { const y = (this.hauteur(id, 7) + this.hauteur(id, 4)) / 2; front = new T.Mesh(new T.BoxGeometry(LARGE + .6, .04, LARGE + .6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .05, depthWrite: false })); front.position.y = y; G.add(front); const fb = new T.LineSegments(new T.EdgesGeometry(front.geometry), new T.LineDashedMaterial({ color: 0xdfe8ea, dashSize: .3, gapSize: .2, transparent: true, opacity: .4 })); fb.computeLineDistances(); fb.position.y = y; G.add(fb); front.userData.bord = fb; }
      /* L'appareil lui-même, au sommet. */
      const tete = this.appareil(g, n); tete.position.y = haut + .9; G.add(tete);
      const ip = (() => { if (!n.ifs) return ''; for (const f of n.ifs.values()) for (const a of f.addrs || []) if (a.ip && !a.ip.startsWith('127.') && a.ip !== '::1' && !a.ip.startsWith('fe80')) return a.ip; return ''; })();
      const nom = etiquette(T, n.nom + (ip ? '\n' + ip : ''), { fs: 34, gras: true, taille: .42, coul: sur ? '#e2eaec' : '#7f949d', bord: sur ? 'rgba(130,171,247,.6)' : null }); nom.position.y = haut + 3.6 + (g === 'pc' || g === 'serveur' ? .8 : 0); G.add(nom);
      this.tours.set(id, { G, etages, front, tete, haut, nom, sur });
    }
    appareil(g, n) {
      const T = this.T, G = new T.Group(), corps = new T.MeshStandardMaterial({ color: 0x23343f, roughness: .5, metalness: .4 }), led = c => new T.MeshBasicMaterial({ color: c });
      if (g === 'pc' || g === 'tel') {
        const ec = new T.Mesh(new T.BoxGeometry(g === 'tel' ? 1.1 : 3.4, g === 'tel' ? 2 : 2.1, .18), corps); ec.position.y = g === 'tel' ? 1 : 1.5; G.add(ec);
        const [c, x] = toile(512, 320); x.fillStyle = '#0f1b22'; x.fillRect(0, 0, 512, 320); x.fillStyle = '#57c9a8'; x.font = `600 34px ${MONO}`; x.fillText('>_', 24, 60);
        this.texEcran = this.texEcran || new Map(); const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; this.texEcran.set(n.id, [c, tx]);
        const vit = new T.Mesh(new T.PlaneGeometry(g === 'tel' ? .9 : 3.1, g === 'tel' ? 1.7 : 1.8), new T.MeshBasicMaterial({ map: tx })); vit.position.copy(this.face(n.id).multiplyScalar(.11)).setY(ec.position.y); G.add(vit); this.vitres = this.vitres || new Map(); this.vitres.set(n.id, vit);
        if (g === 'pc') { const pied = new T.Mesh(new T.BoxGeometry(.3, .5, .3), corps); pied.position.y = .25; G.add(pied); }
        vit.lookAt(vit.position.clone().add(this.face(n.id))); ec.lookAt(ec.position.clone().add(this.face(n.id)));
      } else if (g === 'serveur') { const b = new T.Mesh(new T.BoxGeometry(2, 2.8, 2), corps); b.position.y = 1.4; G.add(b); for (let i = 0; i < 4; i++) { const l = new T.Mesh(new T.BoxGeometry(1.5, .08, .05), led(0x57c9a8)); l.position.set(0, .5 + i * .6, 1.02); G.add(l); } }
      else if (g === 'routeur') { const b = new T.Mesh(new T.CylinderGeometry(1.6, 1.6, .9, 32), corps); b.position.y = .45; G.add(b); for (let i = 0; i < 4; i++) { const f = new T.Mesh(new T.ConeGeometry(.28, .7, 12), led(0x82abf7)); const a = i * Math.PI / 2; f.position.set(Math.cos(a) * 1, .98, Math.sin(a) * 1); f.rotation.z = -Math.PI / 2; f.rotation.y = -a; G.add(f); } }
      else if (g === 'switch' || g === 'hub') { const b = new T.Mesh(new T.BoxGeometry(4.2, .7, 2), corps); b.position.y = .35; G.add(b); for (let i = 0; i < 8; i++) { const l = new T.Mesh(new T.BoxGeometry(.28, .2, .05), led(g === 'hub' ? 0xe6a94f : 0x4fc5a2)); l.position.set(-1.6 + i * .46, .4, 1.02); G.add(l); } }
      else { const b = new T.Mesh(new T.BoxGeometry(2.6, 1, 1.6), corps); b.position.y = .5; G.add(b); for (const x of [-.8, .8]) { const a = new T.Mesh(new T.CylinderGeometry(.06, .06, 1.4), corps); a.position.set(x, 1.6, -.5); G.add(a); } }
      return G;
    }
    /* ---- un câble : une courbe qui descend au sol et rejoint l'autre tour ; le Wi-Fi, un arc en pointillés ---- */
    cable(l) {
      const T = this.T, A = this.pos.get(l.a.n.id), B = this.pos.get(l.b.n.id), sur = this.V.liens.includes(l.id), t = l.type || 'cuivre', ya = this.hauteur(l.a.n.id, 1) - .1, yb = this.hauteur(l.b.n.id, 1) - .1;
      const d = B.clone().sub(A).setY(0), D = d.length(), u = d.clone().normalize(), a0 = A.clone().add(u.clone().multiplyScalar(LARGE / 2 + .1)).setY(ya), b0 = B.clone().sub(u.clone().multiplyScalar(LARGE / 2 + .1)).setY(yb);
      let pts; if (t === 'wifi') { const m = a0.clone().lerp(b0, .5); m.y = Math.max(ya, yb) + 3 + D * .18; pts = [a0, a0.clone().lerp(m, .5).setY((a0.y + m.y) / 2 + D * .06), m, b0.clone().lerp(m, .5).setY((b0.y + m.y) / 2 + D * .06), b0]; }
      else pts = [a0, a0.clone().add(u.clone().multiplyScalar(1.2)).setY(.35), a0.clone().lerp(b0, .5).setY(.12), b0.clone().sub(u.clone().multiplyScalar(1.2)).setY(.35), b0];
      const courbe = new T.CatmullRomCurve3(pts), coul = t === 'fibre' ? 0x7fdcff : t === 'wifi' ? 0xa9bcff : 0xd08b52; let o;
      if (t === 'wifi') { const g = new T.BufferGeometry().setFromPoints(courbe.getPoints(80)); o = new T.Line(g, new T.LineDashedMaterial({ color: coul, dashSize: .5, gapSize: .35, transparent: true, opacity: sur ? .8 : .3 })); o.computeLineDistances(); }
      else o = new T.Mesh(new T.TubeGeometry(courbe, 64, t === 'fibre' ? .09 : .13, 8, false), new T.MeshStandardMaterial({ color: coul, emissive: coul, emissiveIntensity: t === 'fibre' ? .55 : .18, roughness: .45, metalness: t === 'fibre' ? 0 : .5, transparent: true, opacity: sur ? (t === 'fibre' ? .75 : .95) : .3 }));
      this.s.add(o); this.cables.set(l.id, { o, courbe, a: l.a.n.id, b: l.b.n.id, t, l });
    }
    /* ---- les pièces qu'on montre à l'intérieur d'une machine ---- */
    module(id, comp) {
      const k = id + '|' + comp; if (this.modules.has(k)) return this.modules.get(k);
      const T = this.T, n = this.sim.noeuds.get(id), P = this.pos.get(id), f = this.face(id), s = this.cote(id), V = this.V, prog = V.prog || 'programme', win = n && n.os === 'windows';
      const D = {
        shell: [7, s.clone().multiplyScalar(-4.4), win ? 'Invite de commandes' : 'Shell (bash)', 0xb99bee, 'lit votre ligne\nlance le programme'],
        processus: [7, s.clone().multiplyScalar(4.4), `Processus ${prog}`, 0xb99bee, `espace utilisateur\nPID ${1000 + (prog.length * 397) % 8000}`],
        appel: [7, f.clone().multiplyScalar(0), 'Appel système', 0xdfe8ea, 'programme → noyau'],
        file: [2, s.clone().multiplyScalar(-4.4), 'File d\'attente', 0xe6a94f, 'qdisc : chacun son tour'],
        pilote: [2, s.clone().multiplyScalar(4.4), 'Pilote de la carte', 0xe6a94f, `noyau ${win ? 'Windows' : 'Linux'}`],
        carte: [1, f.clone().multiplyScalar(4.2), 'Carte réseau', 0x4fc58a, 'DMA · préambule · CRC'],
        phy: [1, f.clone().multiplyScalar(4.2).add(s.clone().multiplyScalar(2.4)), 'PHY', 0xf0859b, 'bits ⇄ signal'],
        asic: [2, f.clone().multiplyScalar(4.2), 'Puce du switch (ASIC)', 0x4fc5a2, 'mémoire · table MAC'],
        ecran: [7, f.clone().multiplyScalar(0), 'Écran', 0xe2eaec, ''],
      }[comp]; if (!D) return null;
      const y = comp === 'appel' ? (this.hauteur(id, 7) + this.hauteur(id, 4)) / 2 : comp === 'ecran' ? (this.tours.get(id).haut + 2.4) : this.hauteur(id, D[0]) + .9;
      const G = new T.Group(); G.position.copy(P).add(D[1]).setY(y); this.s.add(G);
      if (comp !== 'appel' && comp !== 'ecran') {
        const b = new T.Mesh(comp === 'carte' ? new T.BoxGeometry(2.6, .14, 1.6) : new T.BoxGeometry(1.5, .9, 1.5), new T.MeshStandardMaterial({ color: comp === 'carte' ? 0x1f6b45 : 0x1a2a34, emissive: D[3], emissiveIntensity: .12, roughness: .5, metalness: .3 }));
        G.add(b); G.add(new T.LineSegments(new T.EdgesGeometry(b.geometry), new T.LineBasicMaterial({ color: D[3] })));
        if (comp === 'carte') { for (let i = 0; i < 3; i++) { const c = new T.Mesh(new T.BoxGeometry(.45, .12, .45), new T.MeshStandardMaterial({ color: 0x111111, metalness: .6, roughness: .3 })); c.position.set(-.8 + i * .7, .13, 0); G.add(c); } const o = new T.Mesh(new T.BoxGeometry(2.2, .05, .2), new T.MeshStandardMaterial({ color: 0xc99a2e, metalness: .9, roughness: .2 })); o.position.set(0, -.05, .8); G.add(o); }
        const p = new T.PointLight(D[3], 1.4, 7); p.position.y = 1; G.add(p);
        const lab = etiquette(T, D[2] + (D[4] ? '\n' + D[4] : ''), { fs: 28, taille: .32, bord: '#' + new T.Color(D[3]).getHexString(), gras: false }); lab.position.y = -(comp === 'carte' ? .55 : .95) - lab.userData.h / 2; lab.position.add(this.cote(id).multiplyScalar(-1.2)); G.add(lab);
      }
      if (comp === 'appel') { const lab = etiquette(T, '↑ espace utilisateur (programmes)\n↓ noyau (le système)', { fs: 26, taille: .32, bord: '#dfe8ea' }); lab.position.copy(s.clone().multiplyScalar((this.recul || 1) > 1 ? -LARGE / 2 + lab.userData.w / 2 : -LARGE / 2 - 1.8)); if ((this.recul || 1) > 1) lab.position.y -= .8; G.add(lab); }
      const m = { G, pos: G.position.clone().add(new T.Vector3(0, comp === 'carte' ? .7 : comp === 'appel' ? 0 : 1.1, 0)), comp }; G.visible = false; this.modules.set(k, m); return m;
    }

    /* ---- le paquet : des enveloppes emboîtées ---- */
    habiller(couches, vieilles) {
      const T = this.T, avant = new Map(this.coquilles.map(c => [c.k, c])), garder = []; couches = couches || [];
      couches.forEach((c, i) => {
        let q = avant.get(c.k); const w = 1 + i * .5, h = .62 + i * .34, d = .62 + i * .34;
        if (!q) {
          const coul = new T.Color(c.k === 'crc' ? '#d9a148' : COUL[c.L] || '#ffffff'), m = c.k === 'crc' ? new T.Mesh(new T.BoxGeometry(.26, .5, .5), new T.MeshStandardMaterial({ color: coul, emissive: coul, emissiveIntensity: .8 })) : new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: coul, emissive: coul, emissiveIntensity: i === 0 ? .9 : .35, transparent: true, opacity: i === 0 ? .78 : .2, depthWrite: i === 0 }));
          const ar = c.k === 'crc' ? null : new T.LineSegments(new T.EdgesGeometry(m.geometry), new T.LineBasicMaterial({ color: coul, transparent: true, opacity: .95 })); if (ar) m.add(ar);
          q = { k: c.k, m, coul, t: c.t, lab: null, neuf: !!vieilles }; this.paquet.add(m); m.scale.set(.01, .01, .01);
        } else if (q.t !== c.t) q.change = true;
        q.t = c.t; q.L = c.L; q.i = i; q.cible = c.k === 'crc' ? new T.Vector3(1, 1, 1) : new T.Vector3(w, h, d); garder.push(q); avant.delete(c.k);
      });
      /* La queue CRC se place derrière l'enveloppe Ethernet. */
      const eth = garder.find(q => q.k === 'eth'), crc = garder.find(q => q.k === 'crc'); if (crc && eth) crc.m.position.x = eth.cible.x / 2 + .2;
      for (const q of avant.values()) { q.sort = true; this.sortantes.push(q); }
      this.coquilles = garder.filter(q => q.k !== 'crc' || eth);
      /* Les étiquettes : une par enveloppe, empilées à côté du paquet. */
      for (const q of this.coquilles) { if (q.lab && (q.change || q.labT !== q.t)) { this.paquet.remove(q.lab); jeter(q.lab); q.lab = null; } if (!q.lab && q.k !== 'crc') { q.lab = etiquette(T, q.t, { fs: 26, taille: .27, pastille: '#' + q.coul.getHexString(), devant: true }); q.labT = q.t; this.paquet.add(q.lab); } q.change = false; }
      const L = this.coquilles.filter(q => q.lab), base = (L.length - 1) * .3; L.slice().reverse().forEach((q, i) => { const ext = this.coquilles.filter(c => c.k !== 'crc').pop(), w = ext ? ext.cible.x : 1, hh = ext && ext.cible.y ? ext.cible.y / 2 : .5; q.lab.userData.dx = w / 2 + .5 + q.lab.userData.w / 2; q.lab.userData.y0 = base - i * .42 + .55; q.lab.userData.yh = hh + .45 + (L.length - 1 - i) * .42; q.lab.position.set((this.coteLab || 1) * q.lab.userData.dx, q.lab.userData.y0, 0); });
    }
    /* ---- la caméra ---- */
    viser(pos, cible, ms) { this.anim = this.anim.filter(a => a.k !== 'oeil'); const p0 = this.cam.position.clone(), c0 = this.oeil.cible.clone(); this.anim.push({ k: 'oeil', d: calme() ? 1 : ms, t: performance.now(), f: x => { this.oeil.pos.lerpVectors(p0, pos, x); this.oeil.cible.lerpVectors(c0, cible, x); } }); this.libre = false; }
    plan(id, L, comp) {
      const T = this.T, P = this.pos.get(id), f = this.face(id), s = this.cote(id), y = this.hauteur(id, L || 1), cible = comp ? this.module(id, comp).pos.clone() : P.clone().setY(y + .9);
      const r = comp ? 10.5 : 13.5, pos = cible.clone().add(f.clone().multiplyScalar(r)).add(s.clone().multiplyScalar(comp === 'shell' || comp === 'file' ? -4.5 : 4.5)).add(new T.Vector3(0, comp ? 2.8 : 3.8, 0)); return [pos, cible];
    }
    ensemble() { const T = this.T, e = this.etendue; return [new T.Vector3(e * .25, e * 1.05 + 10, e * 1.25 + 10), new T.Vector3(0, 2, 0)]; }

    /* ---- jouer un plan ---- */
    jouer(p, prec, duree) {
      const T = this.T, v = p.vue || {}, id = p.node, now = performance.now(); this.sortantes = []; this.anim = this.anim.filter(a => a.k === 'oeil');
      for (const [k, t] of this.tours) { const ici = k === id; for (const L in t.etages) { const e = t.etages[L], actif = ici && +L === (v.L || 0) && v.type !== 'cable'; e.bord.material.opacity = actif ? 1 : t.sur ? .55 : .25; e.dalle.material.emissiveIntensity = actif ? .9 : .15; e.dalle.material.opacity = actif ? .4 : t.sur ? .16 : .07; } if (t.front) { const on = ici && v.comp === 'appel'; t.front.material.opacity = on ? .22 : .05; t.front.userData.bord.material.opacity = on ? 1 : .4; } }
      for (const m of this.modules.values()) m.G.visible = false; vider(this.effets);
      for (const c of this.cables.values()) { const on = v.type === 'cable' && (v.liens || [v.lien]).includes(c.l.id); if (c.o.material) c.o.material.emissiveIntensity = on ? 1.2 : c.t === 'fibre' ? .55 : .18; }
      /* La pièce montrée, et celles qui ont déjà servi sur cette machine. */
      if (v.type === 'composant' && v.comp) { const m = this.module(id, v.comp); if (m) m.G.visible = true; }
      if (v.type === 'signal') { const m = this.module(id, 'phy'); m.G.visible = true; const k = this.module(id, 'carte'); k.G.visible = true; }
      /* Le paquet */
      const dans = v.type !== 'cable' && p.couches && p.couches.length;
      let but = null; if (v.type === 'composant' && v.comp) but = this.module(id, v.comp).pos.clone(); else if (v.type === 'signal') but = this.module(id, 'phy').pos.clone(); else if (v.type === 'etage') but = this.pos.get(id).clone().setY(this.hauteur(id, v.L || 1) + .9);
      if (dans) {
        const vis = this.paquet.visible; this.habiller(p.couches, vis); this.paquet.visible = true; const p0 = vis ? this.paquet.position.clone() : but.clone().add(new T.Vector3(0, .01, 0)), mort = p.fin;
        this.anim.push({ d: duree * .7, t: now, f: x => { this.paquet.position.lerpVectors(p0, but, doux(x)); for (const q of this.coquilles) q.m.scale.lerp(q.cible, Math.min(1, .08 + x * .5)); for (const q of this.sortantes) { q.m.scale.multiplyScalar(1.025); q.m.material.opacity = Math.max(0, (q.m.material.opacity || .2) * (1 - x)); if (q.lab) q.lab.material.opacity = 1 - x; if (x >= 1 && q.m.parent) { this.paquet.remove(q.m); jeter(q.m); if (q.lab) { this.paquet.remove(q.lab); jeter(q.lab); } } } } });
        if (mort) this.anim.push({ d: duree, t: now + duree * .6, f: x => { for (const q of this.coquilles) { q.m.material.color.lerp(new T.Color(mort === 'ignore' ? 0x56656d : 0xb92f4a), x * .2); } this.paquet.scale.setScalar(1 - x * .55); } }); else this.paquet.scale.setScalar(1);
        vider(this.bits);
      } else if (v.type !== 'cable') { this.paquet.visible = false; vider(this.bits); }
      /* Sur le support : le paquet devient un train de bits */
      if (v.type === 'cable') this.voyage(p, duree);
      if (v.type === 'signal') this.signal(id, v, duree);
      /* Une table consultée : un panneau à côté de l'étage. */
      if (p.table && p.table.lignes.length) { const pn = panneau(T, p.table.titre, p.table.lignes.slice(0, 9), { cols: p.table.cols, coul: COUL[v.L || 3] }); const P = this.pos.get(id), s = this.cote(id); pn.position.copy(P).setY(this.hauteur(id, v.L || 3) + 2.2).add(s.clone().multiplyScalar(-LARGE / 2 - 3.6)).add(this.face(id).multiplyScalar(1)); this.effets.add(pn); }
      if (p.tty !== undefined && p.tty !== null) this.ecran(id, p.tty);
      /* Les anneaux qui marquent l'étage actif */
      if (v.type === 'etage' && v.L) { const r = new T.Mesh(new T.RingGeometry(2.6, 2.75, 48), new T.MeshBasicMaterial({ color: COUL[v.L], transparent: true, side: T.DoubleSide, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.copy(this.pos.get(id)).setY(this.hauteur(id, v.L) + .1); this.effets.add(r); this.anim.push({ d: 1400, t: now, boucle: true, f: x => { r.scale.setScalar(1 + x * .6); r.material.opacity = 1 - x; } }); }
      /* Où regarder */
      let cam; if (v.type === 'cable') cam = null; else if (v.type === 'composant') cam = this.plan(id, v.L, v.comp); else if (v.type === 'signal') cam = this.plan(id, 1, 'phy'); else cam = this.plan(id, v.L || 3);
      if (cam) this.viser(cam[0], cam[1], prec ? 1100 : 1600);
    }
    voyage(p, duree) {
      const T = this.T, v = p.vue, now = performance.now(); this.paquet.visible = false; vider(this.bits);
      const liens = (v.liens || [v.lien]).map(id => this.cables.get(id)).filter(Boolean); if (!liens.length) return;
      const bits = (this.V.bitsDe && this.V.bitsDe(p)) || '0101010101010101010101010101010101010101', N = Math.min(36, bits.length);
      const trains = liens.map(c => { const sens = c.a === p.node ? 1 : -1, g = new T.Group(); this.bits.add(g); const S = []; for (let i = 0; i < N; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: bitTex(T, bits[i]), transparent: true, depthWrite: false, color: c.t === 'fibre' ? 0xbff0ff : c.t === 'wifi' ? 0xd6ddff : 0xffffff })); s.scale.setScalar(.42); g.add(s); S.push(s); } const h = lueur(T, c.t === 'fibre' ? 0x7fdcff : 0xf0859b, 2.2); g.add(h); return { c, sens, S, h }; });
      const D = Math.max(900, duree * 1.6), perdu = v.perdu; this.train = trains[0];
      this.anim.push({ d: D, t: now, f: x => { for (const tr of trains) { const tete = perdu ? x * .55 : x; tr.S.forEach((s, i) => { let u = tete * (1 + N * .018) - i * .018; u = Math.max(0, Math.min(1, u)); s.visible = u > 0 && u < 1 || (x >= 1 && !perdu && i < 6); const q = tr.c.courbe.getPointAt(tr.sens > 0 ? u : 1 - u); s.position.copy(q).add(new T.Vector3(0, .45 + .12 * Math.sin(i * 1.7 + x * 20), 0)); if (perdu && x > .45) s.material.opacity = Math.max(0, 1 - (x - .45) * 3); }); tr.h.position.copy(tr.c.courbe.getPointAt(tr.sens > 0 ? Math.min(1, tete) : 1 - Math.min(1, tete))).add(new T.Vector3(0, .45, 0)); tr.h.material.opacity = perdu && x > .5 ? 1 - (x - .5) * 2 : 1; } } });
      /* La caméra suit la tête du train, un peu au-dessus et sur le côté. */
      const c0 = trains[0], T0 = c0.c.courbe, sens = c0.sens; this.anim = this.anim.filter(a => a.k !== 'oeil'); const p0 = this.cam.position.clone(), q0 = this.oeil.cible.clone();
      this.anim.push({ k: 'oeil', d: D, t: now, f: x => { const u = Math.min(1, x * (perdu ? .55 : 1)), a = T0.getPointAt(sens > 0 ? u : 1 - u), tg = T0.getTangentAt(sens > 0 ? u : 1 - u).multiplyScalar(sens), cote = new T.Vector3(0, 1, 0).cross(tg).normalize(), pos = a.clone().sub(tg.clone().multiplyScalar(9.5)).add(cote.multiplyScalar(5)).add(new T.Vector3(0, 5, 0)), k = Math.min(1, x * 3); this.oeil.pos.lerpVectors(p0, pos, doux(k)); this.oeil.cible.lerpVectors(q0, a, doux(k)); } });
    }
    signal(id, v, duree) {
      const T = this.T, c = this.cables.get(v.lien), now = performance.now(); if (!c) return; const sens = c.a === id ? 1 : -1, C = c.courbe;
      if (v.sup === 'wifi') { for (let i = 0; i < 4; i++) { const r = new T.Mesh(new T.TorusGeometry(1, .04, 8, 48), new T.MeshBasicMaterial({ color: 0xa9bcff, transparent: true })); r.position.copy(C.getPointAt(sens > 0 ? 0 : 1)); r.rotation.x = Math.PI / 2; this.effets.add(r); this.anim.push({ d: 1800, t: now + i * 450, boucle: true, f: x => { r.scale.setScalar(.3 + x * 5); r.material.opacity = (1 - x) * .9; } }); } return; }
      /* Une onde (cuivre : niveaux de tension ; fibre : éclats de lumière) qui sort de la carte et s'engage dans le câble. */
      const n = 90, g = new T.BufferGeometry(), a = new Float32Array(n * 3); g.setAttribute('position', new T.BufferAttribute(a, 3));
      const ligne = new T.Line(g, new T.LineBasicMaterial({ color: v.sup === 'fibre' ? 0xbff0ff : 0xffb38a })); this.effets.add(ligne);
      this.anim.push({ d: 2400, t: now, boucle: true, f: x => { for (let i = 0; i < n; i++) { const u = i / n * .35, q = C.getPointAt(sens > 0 ? u : 1 - u), ph = i * .7 - x * 40, niv = v.sup === 'fibre' ? (Math.sin(ph) > .3 ? .55 : 0) : [-.4, 0, .4][((Math.floor(ph / 3) % 3) + 3) % 3]; a.set([q.x, q.y + .55 + niv, q.z], i * 3); } g.attributes.position.needsUpdate = true; } });
    }
    ecran(id, txt) {
      const e = this.texEcran && this.texEcran.get(id); if (!e) return; const [c, tx] = e, g = c.getContext('2d'); g.fillStyle = '#0f1b22'; g.fillRect(0, 0, c.width, c.height); g.font = `500 21px ${MONO}`; g.fillStyle = '#d5e0e3';
      const L = [('$ ' + (this.V.cmd || '')).slice(0, 40), ...String(txt || '').split('\n').map(l => l.slice(0, 42))].slice(0, 12); L.forEach((l, i) => { g.fillStyle = i === 0 ? '#57c9a8' : '#d5e0e3'; g.fillText(l, 14, 30 + i * 24); }); tx.needsUpdate = true;
    }

    /* ---- la souris et le doigt : tourner autour de ce qu'on regarde, s'approcher ---- */
    _souris() {
      const c = this.r.domElement, P = new Map(); let d0 = 0;
      c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); });
      c.addEventListener('pointermove', e => { const p = P.get(e.pointerId); if (!p) return; if (P.size === 1) { this.az -= (e.clientX - p[0]) * .006; this.el = Math.max(-.6, Math.min(1.1, this.el + (e.clientY - p[1]) * .004)); this.libre = true; } else if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d0) this.zoom = Math.max(.35, Math.min(3, this.zoom * d0 / d)); d0 = d; } P.set(e.pointerId, [e.clientX, e.clientY]); });
      const fin = e => { P.delete(e.pointerId); d0 = 0; }; c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin);
      c.addEventListener('wheel', e => { e.preventDefault(); this.zoom = Math.max(.35, Math.min(3, this.zoom * (e.deltaY > 0 ? 1.1 : .9))); }, { passive: false });
      c.addEventListener('dblclick', () => { this.az = 0; this.el = 0; this.zoom = 1; });
    }
    taille() { const w = this.hote.clientWidth, h = this.hote.clientHeight; if (!w || !h) return; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 64 : 48; this.recul = w < h ? Math.min(1.45, .75 / Math.sqrt(w / h)) : 1;
      /* La carte du commentaire occupe la gauche (en bas sur téléphone) : on décale l'image pour que ce qu'on regarde reste à découvert. */
      if (w > 700) this.cam.setViewOffset(w, h, -Math.min(260, w * .16), h * .04, w, h); else this.cam.setViewOffset(w, h, 0, h * .2, w, h); this.cam.updateProjectionMatrix(); }
    image() {
      const T = this.T, now = performance.now();
      this.anim = this.anim.filter(a => { if (now < a.t) return true; let x = (now - a.t) / a.d; if (a.boucle) x = x % 1; else x = Math.min(1, x); a.f(x); return a.boucle || x < 1; });
      /* Position de l'œil : le plan voulu, tourné et rapproché à la main. */
      const off = this.oeil.pos.clone().sub(this.oeil.cible), r = off.length() * this.zoom * (this.recul || 1), az = Math.atan2(off.x, off.z) + this.az, el = Math.asin(Math.max(-.99, Math.min(.99, off.y / (off.length() || 1)))) + this.el;
      const ce = Math.max(-.2, Math.min(1.45, el)), but = this.oeil.cible.clone().add(new T.Vector3(Math.sin(az) * Math.cos(ce) * r, Math.sin(ce) * r, Math.cos(az) * Math.cos(ce) * r));
      if (!calme()) { const t = (now - this.t0) / 1000; but.x += Math.sin(t * .3) * .25; but.y += Math.sin(t * .23) * .15; }
      this.cam.position.lerp(but, .18); this.cam.lookAt(this.oeil.cible);
      for (const o of this.effets.children) if (o.userData.face) o.quaternion.copy(this.cam.quaternion);
      /* Le paquet se tourne toujours vers l'œil : ses étiquettes restent à sa droite, lisibles, de n'importe quel côté. */
      if (this.paquet.visible) { const t = (now - this.t0) / 1000, d = this.cam.position.clone().sub(this.paquet.position); this.paquet.rotation.y = Math.atan2(d.x, d.z) + Math.sin(t * .6) * .1; 
        /* Les étiquettes passent à gauche du paquet quand il est trop à droite de l'écran, pour ne jamais sortir du cadre. */
        this.paquet.updateMatrixWorld(); const v = this.paquet.position.clone().project(this.cam), c = this.coteLab || 1, n = c > 0 && v.x > .2 ? -1 : c < 0 && v.x < -.05 ? 1 : c;
        if (n !== c) this.coteLab = n; const haut = (this.recul || 1) > 1; /* écran en hauteur : les étiquettes s'empilent au-dessus du paquet */
        for (const q of this.coquilles) if (q.lab && q.lab.userData.dx) { q.lab.position.x = haut ? 0 : n * q.lab.userData.dx; q.lab.position.y = haut ? q.lab.userData.yh : q.lab.userData.y0; } }
      this.r.render(this.s, this.cam);
    }
    vueEnsemble() { const [p, c] = this.ensemble(); this.viser(p, c, 1500); }
    detruire() { this.mort = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.s.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); this.r.dispose(); this.r.forceContextLoss && this.r.forceContextLoss(); this.r.domElement.remove(); }
  }

  /* =====================================================================
     La fenêtre du voyage : la scène, et la carte qui commente chaque plan.
     ===================================================================== */
  RX.Voyage3D = class {
    constructor(sim, V, o = {}) {
      this.sim = sim; this.V = V; this.o = o; this.i = 0; this.auto = false; this.tout = !!(RX.prefs && RX.prefs.get('v3-tout', false));
      V.bitsDe = p => { const b = p && p.bytes; return b ? Array.from(b.slice(0, 6), x => x.toString(2).padStart(8, '0')).join('') : null; };
      const bt = (t, f, cl = '', titre) => el('button', { type: 'button', class: 'btn ' + cl, onclick: f, title: titre || null }, t);
      this.bPrec = bt('◀ Retour', () => this.aller(this.i - 1), '', 'Plan précédent (←)'); this.bSuite = bt('Continuer ▶', () => this.suivant(), 'fort', 'Continuer (Espace ou →)'); this.bAuto = bt('Lecture auto', () => this.basculer(), '', 'Avancer tout seul (A)');
      this.cTout = el('input', { type: 'checkbox', checked: this.tout, onchange: ev => { this.tout = ev.target.checked; if (RX.prefs) RX.prefs.set('v3-tout', this.tout); } });
      this.ou = el('p', { class: 'v3-ou' }); this.titre = el('h2', { class: 'v3-t', tabindex: '-1' }); this.texte = el('div', { class: 'v3-x', 'aria-live': 'polite' }); this.barre = el('div', { class: 'v3-av' }, el('i'));
      this.phases = el('ol', { class: 'v3-ph' }, V.phases.map(ph => el('li', {}, el('button', { type: 'button', onclick: () => this.aller(ph.plan) }, ph.nom))));
      this.carte = el('aside', { class: 'v3-carte' }, this.barre, this.ou, this.titre, this.texte, el('nav', { class: 'v3-nav' }, this.bPrec, this.bSuite, this.bAuto, el('label', { class: 'v3-tout', title: 'Sinon, ce qui a déjà été expliqué passe en accéléré' }, this.cTout, 'S\'arrêter partout')));
      this.scene = el('div', { class: 'v3-scene' });
      this.e = el('div', { class: 'v3d', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Voyage en 3D : ' + V.cmd },
        this.scene,
        el('header', { class: 'v3-haut' }, el('div', { class: 'v3-nom' }, el('b', {}, 'Voyage en 3D'), el('code', {}, V.cmd)), this.phases,
          el('div', { class: 'v3-out' }, bt('Vue d\'ensemble', () => this.s && this.s.vueEnsemble(), 'petit', 'Voir tout le réseau d\'en haut (V)'), bt('Fermer ✕', () => this.fermer(), 'petit', 'Revenir au labo (Échap)'))),
        el('p', { class: 'v3-aide' }, 'Glissez pour tourner autour, molette ou deux doigts pour vous approcher, double-clic pour revenir.'),
        this.carte);
      document.body.append(this.e); document.documentElement.classList.add('fige'); this.avant = document.activeElement; RX.voyageOuvert = this;
      this.clavier = ev => { if (ev.target.tagName === 'INPUT') return; if (ev.key === 'Escape') { ev.preventDefault(); this.fermer(); } else if (ev.key === 'ArrowRight' || (ev.key === ' ' && ev.target.tagName !== 'BUTTON') || ev.key === 'Enter' && ev.target.tagName !== 'BUTTON') { ev.preventDefault(); this.suivant(); } else if (ev.key === 'ArrowLeft') { ev.preventDefault(); this.aller(this.i - 1); } else if (ev.key === 'a' || ev.key === 'A') this.basculer(); else if (ev.key === 'v' || ev.key === 'V') this.s && this.s.vueEnsemble(); };
      this.e.addEventListener('keydown', this.clavier);
      if (RX.webgl()) { try { this.s = new Scene3D(this.scene, sim, V); } catch (e) { console.error(e); this.s = null; } }
      if (!this.s) this.scene.append(el('div', { class: 'v3-sans' }, el('p', {}, el('b', {}, 'Cet appareil n\'affiche pas la 3D.')), el('p', {}, 'Vous pouvez suivre tout le voyage en texte, plan par plan, avec les mêmes explications.')));
      if (this.s) { const [p, c] = this.s.ensemble(); this.s.oeil.pos.copy(p); this.s.oeil.cible.copy(c); this.s.cam.position.copy(p); }
      setTimeout(() => this.aller(0), this.s ? 700 : 0); this.bSuite.focus();
    }
    plan() { return this.V.plans[this.i]; }
    aller(i) {
      const P = this.V.plans; if (i < 0 || i >= P.length) return; const prec = this.i !== i ? P[this.i] : null; this.i = i; const p = P[i], n = this.sim.noeuds.get(p.node);
      clearTimeout(this.minut); const vite = !p.nouveau && !this.tout, duree = vite ? 650 : 1500;
      if (this.s) this.s.jouer(p, prec, duree);
      const L = p.vue && p.vue.L, ph = (p.phase && this.V.phases.find(x => x.k === p.phase)) || this.V.phases.filter(x => x.plan <= i).pop();
      this.barre.firstChild.style.width = ((i + 1) / P.length * 100).toFixed(1) + '%';
      RX.mettre(this.ou, el('span', {}, `${i + 1} / ${P.length}`), n ? el('span', {}, n.nom) : null, L && p.vue.type !== 'cable' ? el('span', { class: 'pastille', style: { '--c': `var(--c${L})` } }, `${L} · ${NOMS[L]}`) : p.vue && p.vue.type === 'cable' ? el('span', { class: 'pastille', style: { '--c': 'var(--c1)' } }, 'sur le support') : null, !p.nouveau ? el('span', { class: 'v3-deja' }, 'déjà vu, en accéléré') : null);
      this.titre.textContent = p.titre || '';
      const plus = [];
      if (p.champs && p.champs.length) plus.push(el('details', { class: 'v3-ch' }, el('summary', {}, 'Ce qu\'il y a dedans, champ par champ'), p.champs.map(c => el('div', { class: 'v3-cc', style: { '--c': `var(--c${c.L})` } }, el('b', {}, c.titre), el('dl', {}, c.champs.map(([a, b]) => [el('dt', {}, a), el('dd', {}, b)]))))));
      if (p.table && !this.s) plus.push(el('p', { class: 'v3-tb' }, p.table.titre + ' : ' + p.table.lignes.map(l => l.v.join(' · ') + (l.oui ? ' ←' : '')).join(' ; ')));
      if (p.tty) plus.push(el('pre', { class: 'v3-tty' }, p.tty));
      if (p.plus) plus.push(el('details', { class: 'v3-ex' }, el('summary', {}, 'Pour les curieux'), el('p', {}, p.plus)));
      RX.mettre(this.texte, p.texte ? el('p', {}, p.texte) : null, plus);
      this.phases.querySelectorAll('li').forEach((li, k) => li.classList.toggle('ici', this.V.phases[k] === ph));
      const lip = this.phases.querySelector('.ici'); if (lip) lip.scrollIntoView({ block: 'nearest', inline: 'center' });
      this.bPrec.disabled = i === 0; this.bSuite.textContent = i === P.length - 1 ? 'Terminer ✓' : 'Continuer ▶';
      this.carte.classList.toggle('vite', vite);
      /* Ce qui a déjà été expliqué passe tout seul ; la lecture auto laisse le temps de lire le reste. */
      if (i < P.length - 1 && (vite || this.auto)) this.minut = setTimeout(() => this.aller(this.i + 1), vite ? (this.auto ? 900 : 1100) : Math.min(14000, 2600 + (p.texte || '').length * 38));
    }
    suivant() { if (this.i >= this.V.plans.length - 1) { this.fermer(); return; } let k = this.i + 1; this.aller(k); }
    basculer() { this.auto = !this.auto; this.bAuto.setAttribute('aria-pressed', String(this.auto)); this.bAuto.textContent = this.auto ? '⏸ Pause' : 'Lecture auto'; if (this.auto) this.aller(this.i); else clearTimeout(this.minut); }
    fermer() { clearTimeout(this.minut); if (RX.voyageOuvert === this) RX.voyageOuvert = null; if (this.s) this.s.detruire(); this.e.remove(); document.documentElement.classList.remove('fige'); if (this.avant && this.avant.focus) this.avant.focus(); if (this.o.surFin) this.o.surFin(); }
  };

  /* Ouvrir le voyage de la dernière commande d'un labo. */
  RX.ouvrirVoyage = function (labo) {
    const sim = labo.sim, j = sim.journal, b0 = j.length ? j[0].i : 0; let d = -1;
    for (let k = j.length - 1; k >= 0; k--) if (j[k].k === 'cmd') { d = j[k].i; break; }
    if (d < 0) return false; const c = j[d - b0];
    /* La suite n'est peut-être pas encore calculée : on la calcule (sans l'animer), jusqu'à la nouvelle invite. */
    let g = 0; const fini = () => j.some(x => x.i > d && x.k === 'tty' && x.term === c.term && x.invite);
    while (!fini() && sim.occupe() && g++ < 40000 && sim.ji - d < 9000) sim.pas();
    const V = RX.voyage.construire(sim, d); if (!V) { if (RX.avis) RX.avis('Cette commande a déclenché trop d\'événements : son début n\'est plus dans la mémoire du simulateur. Relancez-la pour la suivre en 3D.', null, null, 6000); return false; }
    const L = labo.lect, joue = !L.pause; if (joue) L.basculer();
    new RX.Voyage3D(sim, V, { surFin: () => { if (joue && L.pause && !labo.mort) L.basculer(); } }); return true;
  };
})();

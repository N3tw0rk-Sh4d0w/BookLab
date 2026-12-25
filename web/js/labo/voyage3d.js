/* Le voyage en 3D : on suit le message comme si on était lui, d'une machine à l'autre.
   Chaque machine est une tour, un étage par couche (7 en haut, 1 en bas) ; entre la couche 7 et la couche 4,
   la frontière entre le programme et le noyau. Le message est un cube lumineux, emballé d'enveloppes (une par
   en-tête) qui se ferment à la descente et s'ouvrent à la montée ; sur le support, il devient une file de cases,
   une par bit (pleine pour 1, vide pour 0, posée haut ou bas comme le niveau du signal), groupées par octet.
   À côté, deux terminaux : celui où la commande a été tapée, et celui d'en face ; chaque ligne s'y affiche au plan
   où elle apparaît vraiment.
   Le récit (plans, commentaires) vient de RX.voyage : ce fichier ne fait que le mettre en scène.
   Deux scènes au choix : Scene3D (three.js, WebGL) et Scene2D (une toile 2D, qui marche partout). On passe de
   l'une à l'autre à la main, ou tout seul si la carte graphique manque, se perd ou peine trop. */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el;
  const COUL = { 7: '#b99bee', 4: '#82abf7', 3: '#4fc5a2', 2: '#e6a94f', 1: '#f0859b' };
  const NOMS = { 7: 'Application', 4: 'Transport', 3: 'Réseau', 2: 'Liaison', 1: 'Physique' };
  const FOND = 0x0a1116, ETAGE = 2.4, LARGE = 4.6, UN = '#f0859b';
  const POLICE = '"Red Hat Text", system-ui, sans-serif', MONO = 'Hack, ui-monospace, monospace';
  const calme = () => !!(globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const doux = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const rebond = t => { const c = 1.70158 * 1.525; return t < 1 ? 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2) : 1; };

  RX.webgl = () => { try { const c = document.createElement('canvas'); return !!(globalThis.THREE && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; } };

  /* ---------- dessins partagés par les deux scènes (toile 2D) ---------- */
  function toile(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
  function arrondi(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  /* Un bit : une case nette. Le 1 est plein (niveau haut), le 0 est vide (niveau bas), à la couleur de la couche 1. */
  function dessinBit(g, x, y, w, b) {
    const h = w * 1.25, un = b === '1'; g.save(); arrondi(g, x + w * .08, y + h * .08, w * .84, h * .84, w * .16);
    if (un) { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#ffc6d2'); gr.addColorStop(1, UN); g.fillStyle = gr; } else g.fillStyle = 'rgba(14,24,31,.94)';
    g.fill(); g.lineWidth = Math.max(1, w * .06); g.strokeStyle = un ? '#ffe3ea' : UN; g.stroke();
    g.fillStyle = un ? '#3a1220' : '#ffc6d2'; g.font = `700 ${Math.round(w * .55)}px ${MONO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b, x + w / 2, y + h / 2 + w * .04);
    g.restore(); return h;
  }
  /* Le cœur du message, en vue simple : un point blanc dans un halo qui respire. */
  function dessinNoyau(g, cx, cy, r, t) {
    g.save(); const k = 1 + Math.sin(t * 2.4) * .08, gr = g.createRadialGradient(cx, cy, 0, cx, cy, r * 2.4 * k); gr.addColorStop(0, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(cx - r * 3, cy - r * 3, r * 6, r * 6); g.fillStyle = '#fff'; arrondi(g, cx - r * .45, cy - r * .45, r * .9, r * .9, r * .15); g.fill(); g.restore();
  }
  /* Un panneau (une table) : titre, colonnes, lignes ; la ligne choisie en vert, la ligne qui manque en rose. */
  function dessinPanneau(g, x, y, W, titre, lignes, o = {}) {
    const k = W / 760, lh = 38 * k, cols = o.cols, n = lignes.length + (cols ? 1 : 0), H = (70 + 18) * k + n * lh;
    arrondi(g, x + 2 * k, y + 2 * k, W - 4 * k, H - 4 * k, 18 * k); g.fillStyle = 'rgba(12,22,30,.92)'; g.fill(); g.lineWidth = 3 * k; g.strokeStyle = o.coul || '#82abf7'; g.stroke();
    g.fillStyle = o.coul || '#82abf7'; g.font = `700 ${30 * k}px ${POLICE}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(titre, x + 24 * k, y + 38 * k);
    let yy = y + 70 * k + lh / 2; const X = cols ? cols.map((_, i) => x + 24 * k + i * (W - 48 * k) / cols.length) : [x + 24 * k];
    if (cols) { g.font = `600 ${22 * k}px ${POLICE}`; g.fillStyle = '#7f949d'; cols.forEach((t, i) => g.fillText(t, X[i], yy)); yy += lh; }
    for (const l of lignes) {
      const v = Array.isArray(l.v) ? l.v : [l.v || l];
      if (l.oui || l.manque) { g.fillStyle = l.manque ? 'rgba(240,133,155,.22)' : 'rgba(79,197,162,.22)'; arrondi(g, x + 12 * k, yy - lh / 2 + 3 * k, W - 24 * k, lh - 6 * k, 8 * k); g.fill(); }
      g.font = `${l.oui ? 700 : 400} ${24 * k}px ${MONO}`; g.fillStyle = l.manque ? '#f0859b' : l.oui ? '#e2eaec' : '#b6c6cc';
      v.forEach((t, i) => { let s = String(t); while (s.length > 2 && g.measureText(s).width > (W - 48 * k) / v.length - 12 * k) s = s.slice(0, -2) + '…'; g.fillText(s, X[i] || x + 24 * k, yy); }); yy += lh;
    }
    return H;
  }
  /* Les pièces qu'on montre dans une machine : [couche, nom, sous-titre, couleur], en clair ou en technique. */
  function piece(sim, V, id, comp, x) {
    const n = sim.noeuds.get(id), prog = V.prog || 'programme', win = n && n.os === 'windows', sys = win ? 'Windows' : 'Linux';
    let sup = 'cuivre'; for (const l of sim.liens.values()) if ((l.a.n.id === id || l.b.n.id === id) && l.type && sup !== 'wifi') sup = l.type;
    const borne = n && (n.interne || n.def && n.def.interne) && sup === 'wifi';
    return {
      shell: [7, win ? 'Invite de commandes' : x ? 'Shell (bash)' : 'Shell', 0xb99bee, x ? 'fork() · exec()' : 'lit votre ligne'],
      processus: [7, x ? `Processus ${prog}` : `Programme ${prog}`, 0xb99bee, x ? `espace utilisateur · PID ${1000 + (prog.length * 397) % 8000}` : 'en marche'],
      appel: [7, 'Appel système', 0xdfe8ea, 'programme → noyau'],
      file: [2, 'File d\'attente', 0xe6a94f, x ? 'qdisc' : 'chacun son tour'],
      pilote: [2, 'Pilote de la carte', 0xe6a94f, x ? `noyau ${sys} · anneau TX/RX` : `un morceau du noyau ${sys}`],
      carte: [1, sup === 'wifi' ? 'Carte Wi-Fi' : 'Carte réseau', 0x4fc58a, x ? (sup === 'wifi' ? 'DMA · 802.11 · chiffrement' : 'DMA · préambule · CRC') : 'prépare et vérifie'],
      phy: [1, x ? 'PHY' : sup === 'wifi' ? 'Radio' : 'Puce du signal', 0xf0859b, sup === 'wifi' ? 'bits ⇄ ondes' : sup === 'fibre' ? 'bits ⇄ lumière' : 'bits ⇄ électricité'],
      asic: [2, borne ? 'Borne Wi-Fi de la box' : x ? 'Puce du switch (ASIC)' : 'Cerveau du switch', 0x4fc5a2, borne ? 'ondes ⇄ câble' : x ? 'mémoire · table MAC' : 'sa table des prises'],
      ecran: [7, 'Écran', 0xe2eaec, ''],
    }[comp];
  }

  /* ---------- objets 3D faits de toile ---------- */
  let ANISO = 4;
  function texte3D(T, c) { const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = ANISO; return tx; }
  function etiquette(T, texte, o = {}) {
    /* Dessinée deux fois plus fine qu'affichée : le texte reste net quand on s'approche. */
    const Q = 2, fs = (o.fs || 30) * Q, pad = 14 * Q, [c0, g0] = toile(8, 8); g0.font = `${o.gras ? 700 : 500} ${fs}px ${o.mono ? MONO : POLICE}`;
    const L = String(texte).split('\n'), w = Math.ceil(Math.max(...L.map(l => g0.measureText(l).width))) + pad * 2 + (o.pastille ? fs : 0), h = L.length * fs * 1.25 + pad * 1.4;
    const [c, g] = toile(w, Math.ceil(h)); g.font = g0.font; g.textBaseline = 'middle';
    arrondi(g, Q, Q, w - 2 * Q, h - 2 * Q, 10 * Q); g.fillStyle = o.fond || 'rgba(10,17,22,.86)'; g.fill(); if (o.bord) { g.lineWidth = 3 * Q; g.strokeStyle = o.bord; g.stroke(); }
    if (o.pastille) { g.fillStyle = o.pastille; g.beginPath(); g.arc(pad + fs * .3, h / 2, fs * .26, 0, 7); g.fill(); }
    g.fillStyle = o.coul || '#e2eaec'; L.forEach((l, i) => g.fillText(l, pad + (o.pastille ? fs * .8 : 0), pad * .7 + fs * .62 + i * fs * 1.25));
    const s = new T.Sprite(new T.SpriteMaterial({ map: texte3D(T, c), transparent: true, depthWrite: false, depthTest: o.devant ? false : true }));
    const k = (o.taille || .5) / fs; s.scale.set(w * k, h * k, 1); if (o.devant) s.renderOrder = 10; s.userData.w = w * k; s.userData.h = h * k; return s;
  }
  function panneau(T, titre, lignes, o = {}) {
    const W = 1520, H = Math.ceil(((70 + 18) + (lignes.length + (o.cols ? 1 : 0)) * 38) * 2), [c, g] = toile(W, H); dessinPanneau(g, 0, 0, W, titre, lignes, o);
    const m = new T.Mesh(new T.PlaneGeometry(1, H / W), new T.MeshBasicMaterial({ map: texte3D(T, c), transparent: true, depthWrite: false, side: T.DoubleSide }));
    m.scale.setScalar(o.largeur || 6); m.userData.face = true; return m;
  }
  /* Textures partagées (jamais libérées avant la fin de la scène). */
  const PARTAGE = new Set();
  const garde = t => { PARTAGE.add(t); return t; };
  let halo = null, bitsT = {}, marqueT = {};
  function texHalo(T) { if (halo) return halo; const [c, g] = toile(128, 128), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return halo = garde(new T.CanvasTexture(c)); }
  const lueur = (T, coul, t) => { const s = new T.Sprite(new T.SpriteMaterial({ map: texHalo(T), color: coul, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); s.scale.setScalar(t); return s; };
  function texBit(T, b) { if (bitsT[b]) return bitsT[b]; const [c, g] = toile(128, 160); dessinBit(g, 0, 0, 128, b); return bitsT[b] = garde(texte3D(T, c)); }
  function texMarque(T, k) { if (marqueT[k]) return marqueT[k]; const [c, g] = toile(128, 128), coul = k === 'ok' ? '#4fc5a2' : k === 'gris' ? '#7f949d' : '#e8607e'; g.fillStyle = coul; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 14; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); if (k === 'ok') { g.moveTo(36, 66); g.lineTo(56, 86); g.lineTo(94, 44); } else { g.moveTo(42, 42); g.lineTo(86, 86); g.moveTo(86, 42); g.lineTo(42, 86); } g.stroke(); return marqueT[k] = garde(texte3D(T, c)); }
  /* Libérer la mémoire de la carte graphique (sauf les textures partagées). */
  const jeter = o => o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) { const m = x.material; if (m.map && !PARTAGE.has(m.map)) m.map.dispose(); m.dispose(); } });
  const vider = g => { for (const o of [...g.children]) { g.remove(o); jeter(o); } };
  const bitsDe = (p, n) => { const b = p && p.bytes; return b ? Array.from(b.slice(0, n), x => x.toString(2).padStart(8, '0')).join('') : '010101010101010101010101'.slice(0, n * 8); };

  /* =====================================================================
     La scène 3D
     ===================================================================== */
  class Scene3D {
    constructor(hote, sim, V, o = {}) {
      const T = this.T = globalThis.THREE; this.sim = sim; this.V = V; this.hote = hote; this.o = o; this.x = !!o.expert;
      this.r = new T.WebGLRenderer({ antialias: !o.leger, powerPreference: 'high-performance' }); this.dpr = Math.min(devicePixelRatio || 1, o.leger ? 1 : 2); this.r.setPixelRatio(this.dpr); try { ANISO = Math.min(8, this.r.capabilities.getMaxAnisotropy()) || 4; } catch (e) { ANISO = 4; } this.r.setClearColor(FOND, 1); this.r.outputColorSpace = T.SRGBColorSpace;
      hote.prepend(this.r.domElement); this.r.domElement.className = 'v3-toile';
      /* La carte graphique peut se perdre (téléphone mis en veille, pilote qui redémarre) : on passe alors à la vue simple. */
      this.r.domElement.addEventListener('webglcontextlost', ev => { ev.preventDefault(); if (!this.mort && this.o.panne) this.o.panne('perdu'); });
      const S = this.s = new T.Scene(); S.fog = new T.FogExp2(FOND, .0032);
      this.cam = new T.PerspectiveCamera(50, 1, .1, 1500);
      S.add(new T.HemisphereLight(0x9fc4ff, 0x0b1218, .9)); const d = new T.DirectionalLight(0xffffff, 1.1); d.position.set(30, 60, 40); S.add(d);
      this.monde(); this.tours = new Map(); this.cables = new Map(); this.modules = new Map();
      for (const id of this.ids) this.tour(id); for (const l of sim.liens.values()) if (this.pos.has(l.a.n.id) && this.pos.has(l.b.n.id)) this.cable(l);
      this.paquet = new T.Group(); this.paquet.visible = false; S.add(this.paquet); this.coquilles = []; this.sortantes = []; this.bits = new T.Group(); S.add(this.bits); this.effets = new T.Group(); S.add(this.effets);
      /* Le message doit se voir de loin : un halo qui traverse les étages, et une petite lumière qui éclaire ce qu'il touche. */
      this.K = 1.3; this.halo = lueur(T, 0xffffff, 3.6); this.halo.material.depthTest = false; this.halo.renderOrder = 2; this.paquet.add(this.halo); const pl = new T.PointLight(0xffffff, 1.3, 7); this.paquet.add(pl);
      this.oeil = { pos: new T.Vector3(0, 60, 80), cible: new T.Vector3() }; this.cam.position.copy(this.oeil.pos); this.zoom = 1; this.az = 0; this.el = 0; this.anim = []; this.t0 = performance.now(); this.mesure = { n: 0, t: 0, d: 0, etape: 0 };
      this._souris(); if (globalThis.ResizeObserver) { this.ro = new ResizeObserver(() => this.taille()); this.ro.observe(hote); } else { this.surTaille = () => this.taille(); addEventListener('resize', this.surTaille); } this.taille();
      const [p, c] = this.ensemble(); this.oeil.pos.copy(p); this.oeil.cible.copy(c); this.cam.position.copy(p);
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
      g.setAttribute('position', new T.BufferAttribute(a, 3)); const ciel = new T.Points(g, new T.PointsMaterial({ color: 0x9cc3d8, size: 1.3, sizeAttenuation: true, transparent: true, opacity: .75, fog: false })); ciel.renderOrder = -3; S.add(ciel);
      const gr = new T.GridHelper(this.etendue * 3, Math.round(this.etendue * 3 / 4), 0x1d3340, 0x14232c); gr.material.transparent = true; gr.material.opacity = .55; gr.material.depthWrite = false; gr.renderOrder = -2; S.add(gr);
      /* Le sol se dessine avant tout le reste : sinon, transparent, il assombrirait ce qui passe au-dessus. */
      const disque = new T.Mesh(new T.CircleGeometry(this.etendue * 1.6, 64), new T.MeshBasicMaterial({ color: 0x0d1820, transparent: true, opacity: .6, depthWrite: false })); disque.renderOrder = -3; disque.rotation.x = -Math.PI / 2; disque.position.y = -.02; S.add(disque);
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
        const lab = etiquette(T, `${L} · ${NOMS[L]}`, { fs: 26, taille: .3, coul: COUL[L], fond: 'rgba(10,17,22,.7)' }); lab.position.set(0, .45, 0).add(this.face(id).multiplyScalar(LARGE / 2 + .2)).add(this.cote(id).multiplyScalar(-LARGE / 2 + lab.userData.w / 2)); lab.visible = false; lab.renderOrder = 7; E.add(lab);
        etages[L] = { E, dalle, bord, lab, c };
      }
      const haut = this.hauteur(id, C[0]);
      const puits = new T.Mesh(new T.CylinderGeometry(.35, .35, haut + .4, 16, 1, true), new T.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: sur ? .07 : .03, depthWrite: false, side: T.DoubleSide })); puits.position.y = (haut + .4) / 2; G.add(puits);
      let front = null; if (C.includes(7) && C.includes(4)) { const y = (this.hauteur(id, 7) + this.hauteur(id, 4)) / 2; front = new T.Mesh(new T.BoxGeometry(LARGE + .6, .04, LARGE + .6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .05, depthWrite: false })); front.position.y = y; G.add(front); const fb = new T.LineSegments(new T.EdgesGeometry(front.geometry), new T.LineDashedMaterial({ color: 0xdfe8ea, dashSize: .3, gapSize: .2, transparent: true, opacity: .4 })); fb.computeLineDistances(); fb.position.y = y; G.add(fb); front.userData.bord = fb; }
      const tete = this.appareil(g, n); tete.position.y = haut + .9; G.add(tete);
      const ip = (() => { if (!n.ifs) return ''; for (const f of n.ifs.values()) for (const a of f.addrs || []) if (a.ip && !a.ip.startsWith('127.') && a.ip !== '::1' && !a.ip.startsWith('fe80')) return a.ip; return ''; })();
      const nom = etiquette(T, n.nom + (n.interne ? '\n(dans la box)' : '') + (ip ? '\n' + ip : ''), { fs: 34, gras: true, taille: .42, coul: sur ? '#e2eaec' : '#7f949d', bord: sur ? 'rgba(130,171,247,.6)' : null }); nom.position.y = haut + 3.6 + (g === 'pc' || g === 'serveur' ? .8 : 0); nom.renderOrder = 7; G.add(nom);
      this.tours.set(id, { G, etages, front, tete, haut, nom, sur });
    }
    appareil(g, n) {
      const T = this.T, G = new T.Group(), corps = new T.MeshStandardMaterial({ color: 0x23343f, roughness: .5, metalness: .4 }), led = c => new T.MeshBasicMaterial({ color: c });
      if (g === 'pc' || g === 'tel') {
        const ec = new T.Mesh(new T.BoxGeometry(g === 'tel' ? 1.1 : 3.4, g === 'tel' ? 2 : 2.1, .18), corps); ec.position.y = g === 'tel' ? 1 : 1.5; G.add(ec);
        const [c, x] = toile(1024, 640); x.fillStyle = '#0f1b22'; x.fillRect(0, 0, 1024, 640); x.fillStyle = '#57c9a8'; x.font = `600 68px ${MONO}`; x.fillText('>_', 48, 120);
        this.texEcran = this.texEcran || new Map(); const tx = texte3D(T, c); this.texEcran.set(n.id, [c, tx]);
        const vit = new T.Mesh(new T.PlaneGeometry(g === 'tel' ? .9 : 3.1, g === 'tel' ? 1.7 : 1.8), new T.MeshBasicMaterial({ map: tx })); vit.position.copy(this.face(n.id).multiplyScalar(.11)).setY(ec.position.y); G.add(vit);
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
      this.s.add(o); this.cables.set(l.id, { o, courbe, long: courbe.getLength(), a: l.a.n.id, b: l.b.n.id, t, l });
    }
    /* ---- les pièces qu'on montre à l'intérieur d'une machine ---- */
    module(id, comp) {
      const k = id + '|' + comp; if (this.modules.has(k)) return this.modules.get(k);
      const T = this.T, P = this.pos.get(id), f = this.face(id), s = this.cote(id), D = piece(this.sim, this.V, id, comp, this.x); if (!D) return null;
      const ou = { shell: s.clone().multiplyScalar(-4.4), processus: s.clone().multiplyScalar(4.4), appel: new T.Vector3(), file: s.clone().multiplyScalar(-4.4), pilote: s.clone().multiplyScalar(4.4), carte: f.clone().multiplyScalar(4.2), phy: f.clone().multiplyScalar(4.2).add(s.clone().multiplyScalar(2.4)), asic: f.clone().multiplyScalar(4.2), ecran: new T.Vector3() }[comp];
      const y = comp === 'appel' ? (this.hauteur(id, 7) + this.hauteur(id, 4)) / 2 : comp === 'ecran' ? (this.tours.get(id).haut + 2.4) : this.hauteur(id, D[0]) + .9;
      const G = new T.Group(); G.position.copy(P).add(ou).setY(y); this.s.add(G);
      if (comp !== 'appel' && comp !== 'ecran') {
        const b = new T.Mesh(comp === 'carte' ? new T.BoxGeometry(2.6, .14, 1.6) : new T.BoxGeometry(1.5, .9, 1.5), new T.MeshStandardMaterial({ color: comp === 'carte' ? 0x1f6b45 : 0x1a2a34, emissive: D[2], emissiveIntensity: .12, roughness: .5, metalness: .3 }));
        G.add(b); G.add(new T.LineSegments(new T.EdgesGeometry(b.geometry), new T.LineBasicMaterial({ color: D[2] })));
        if (comp === 'carte') { for (let i = 0; i < 3; i++) { const c = new T.Mesh(new T.BoxGeometry(.45, .12, .45), new T.MeshStandardMaterial({ color: 0x111111, metalness: .6, roughness: .3 })); c.position.set(-.8 + i * .7, .13, 0); G.add(c); } const o = new T.Mesh(new T.BoxGeometry(2.2, .05, .2), new T.MeshStandardMaterial({ color: 0xc99a2e, metalness: .9, roughness: .2 })); o.position.set(0, -.05, .8); G.add(o); }
        const p = new T.PointLight(D[2], 1.4, 7); p.position.y = 1; G.add(p);
        const lab = etiquette(T, D[1] + (D[3] ? '\n' + D[3] : ''), { fs: 28, taille: .32, bord: '#' + new T.Color(D[2]).getHexString(), gras: false }); lab.position.y = -(comp === 'carte' ? .55 : .95) - lab.userData.h / 2; lab.position.add(s.clone().multiplyScalar(-1.2)); G.add(lab);
      }
      if (comp === 'appel') { const lab = etiquette(T, '↑ espace des programmes\n↓ noyau (le système)', { fs: 26, taille: .32, bord: '#dfe8ea' }); lab.position.copy(s.clone().multiplyScalar((this.recul || 1) > 1 ? -LARGE / 2 + lab.userData.w / 2 : -LARGE / 2 - 1.8)); if ((this.recul || 1) > 1) lab.position.y -= .8; G.add(lab); }
      const m = { G, pos: G.position.clone().add(new T.Vector3(0, comp === 'carte' ? 1.5 : comp === 'appel' ? 0 : comp === 'ecran' ? 1.2 : 2, 0)), comp }; G.visible = false; this.modules.set(k, m); return m;
    }

    /* ---- le message : un cube lumineux, dans ses enveloppes ---- */
    habiller(couches, vieilles) {
      const T = this.T, avant = new Map(this.coquilles.map(c => [c.k, c])), garder = [], nouvelles = []; couches = couches || [];
      couches.forEach((c, i) => {
        let q = avant.get(c.k); const w = 1 + i * .5, h = .62 + i * .34, d = .62 + i * .34;
        if (!q) {
          const coul = new T.Color(c.k === 'crc' ? '#d9a148' : c.k === 'wifi' ? '#a9bcff' : COUL[c.L] || '#ffffff'), m = c.k === 'crc' ? new T.Mesh(new T.BoxGeometry(.26, .5, .5), new T.MeshStandardMaterial({ color: coul, emissive: coul, emissiveIntensity: .8 })) : new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: coul, emissive: coul, emissiveIntensity: i === 0 ? 1.1 : .35, transparent: true, opacity: i === 0 ? .96 : .15, depthWrite: i === 0 }));
          const ar = c.k === 'crc' ? null : new T.LineSegments(new T.EdgesGeometry(m.geometry), new T.LineBasicMaterial({ color: coul, transparent: true, opacity: .95 })); if (ar) m.add(ar);
          q = { k: c.k, m, coul, t: c.t, lab: null, neuf: !!vieilles }; m.renderOrder = 6 - i * .1; this.paquet.add(m); m.scale.set(.01, .01, .01); if (vieilles && c.k !== 'crc') nouvelles.push(q);
        } else if (q.t !== c.t) q.change = true;
        q.t = c.t; q.L = c.L; q.i = i; q.cible = c.k === 'crc' ? new T.Vector3(1, 1, 1) : new T.Vector3(w, h, d); garder.push(q); avant.delete(c.k);
      });
      const eth = garder.find(q => q.k === 'eth' || q.k === 'wifi'), crc = garder.find(q => q.k === 'crc'); if (crc && eth) crc.m.position.x = eth.cible.x / 2 + .2;
      for (const q of avant.values()) { q.sort = true; this.sortantes.push(q); }
      this.coquilles = garder.filter(q => q.k !== 'crc' || eth);
      for (const q of this.coquilles) { if (q.lab && (q.change || q.labT !== q.t)) { this.paquet.remove(q.lab); jeter(q.lab); q.lab = null; } if (!q.lab && q.k !== 'crc') { q.lab = etiquette(T, q.t, { fs: 26, taille: .27, pastille: '#' + q.coul.getHexString(), devant: true }); q.labT = q.t; this.paquet.add(q.lab); } q.change = false; }
      const L = this.coquilles.filter(q => q.lab), base = (L.length - 1) * .3, ext = this.coquilles.filter(c => c.k !== 'crc').pop(), w = ext ? ext.cible.x : 1, hh = ext ? ext.cible.y / 2 : .5;
      L.slice().reverse().forEach((q, i) => { q.lab.userData.dx = w / 2 + .5 + q.lab.userData.w / 2; q.lab.userData.y0 = base - i * .42 + .55; q.lab.userData.yh = hh + .45 + (L.length - 1 - i) * .42; q.lab.position.set((this.coteLab || 1) * q.lab.userData.dx, q.lab.userData.y0, 0); });
      return nouvelles;
    }
    /* ---- la caméra ---- */
    viser(pos, cible, ms) { this.anim = this.anim.filter(a => a.k !== 'oeil'); const p0 = this.cam.position.clone(), c0 = this.oeil.cible.clone(); this.anim.push({ k: 'oeil', d: calme() ? 1 : ms, t: performance.now(), f: x => { this.oeil.pos.lerpVectors(p0, pos, x); this.oeil.cible.lerpVectors(c0, cible, x); } }); }
    plan(id, L, comp) {
      const T = this.T, P = this.pos.get(id), f = this.face(id), s = this.cote(id), y = this.hauteur(id, L || 1), cible = comp ? this.module(id, comp).pos.clone() : P.clone().setY(y + .9);
      const r = comp ? 10.5 : 13.5, pos = cible.clone().add(f.clone().multiplyScalar(r)).add(s.clone().multiplyScalar(comp === 'shell' || comp === 'file' ? -4.5 : 4.5)).add(new T.Vector3(0, comp ? 2.8 : 3.8, 0)); return [pos, cible];
    }
    ensemble() { const T = this.T, e = this.etendue; return [new T.Vector3(e * .25, e * 1.05 + 10, e * 1.25 + 10), new T.Vector3(0, 2, 0)]; }

    /* ---- jouer un plan ---- */
    jouer(p, prec, duree) {
      const T = this.T, v = p.vue || {}, id = p.node, now = performance.now();
      /* Les enveloppes qui partaient encore (on a avancé avant la fin de leur animation) : on les retire tout de suite. */
      for (const q of this.sortantes) if (q.m.parent) { this.paquet.remove(q.m); jeter(q.m); if (q.lab) { this.paquet.remove(q.lab); jeter(q.lab); } } this.sortantes = []; this.anim = this.anim.filter(a => a.k === 'oeil');
      for (const [k, t] of this.tours) { const ici = k === id; for (const L in t.etages) { const e = t.etages[L], actif = ici && +L === (v.L || 0) && v.type !== 'cable'; e.lab.visible = ici && v.type !== 'cable'; e.bord.material.opacity = actif ? 1 : t.sur ? .55 : .25; e.dalle.material.emissiveIntensity = actif ? .9 : .15; e.dalle.material.opacity = actif ? .4 : t.sur ? .16 : .07; } t.nom.visible = !(ici && v.comp === 'ecran'); if (t.front) { const on = ici && v.comp === 'appel'; t.front.material.opacity = on ? .22 : .05; t.front.userData.bord.material.opacity = on ? 1 : .4; } }
      this.ici = v.type !== 'cable' ? this.tours.get(id) || null : null;
      for (const m of this.modules.values()) m.G.visible = false; vider(this.effets);
      for (const c of this.cables.values()) { const on = v.type === 'cable' && (v.liens || [v.lien]).includes(c.l.id); if (c.o.material) c.o.material.emissiveIntensity = on ? 1.2 : c.t === 'fibre' ? .55 : .18; }
      if (v.type === 'composant' && v.comp) { const m = this.module(id, v.comp); if (m) m.G.visible = true; }
      if (v.type === 'signal') { this.module(id, 'phy').G.visible = true; this.module(id, 'carte').G.visible = true; }
      if (p.effet === 'eclair') this.module(id, 'carte').G.visible = true;
      /* Le message */
      const dans = v.type !== 'cable' && p.couches && p.couches.length;
      let but = null; if (v.type === 'composant' && v.comp) but = this.module(id, v.comp).pos.clone(); else if (v.type === 'signal') but = this.module(id, 'phy').pos.clone(); else but = this.pos.get(id).clone().setY(this.hauteur(id, v.L || 1) + .9);
      if (dans) {
        const vis = this.paquet.visible, nouv = this.habiller(p.couches, vis); this.paquet.visible = true; const p0 = vis ? this.paquet.position.clone() : but.clone().add(new T.Vector3(0, .01, 0)), mort = p.fin;
        this.mourant = !!mort; this.halo.material.opacity = .5;
        this.anim.push({ d: duree * .7, t: now, f: x => { this.paquet.position.lerpVectors(p0, but, doux(x)); for (const q of this.coquilles) q.m.scale.lerp(q.cible, Math.min(1, .08 + x * .5)); for (const q of this.sortantes) { q.m.scale.multiplyScalar(1.025); q.m.position.y += .02; q.m.material.opacity = Math.max(0, (q.m.material.opacity || .2) * (1 - x)); if (q.lab) q.lab.material.opacity = 1 - x; if (x >= 1 && q.m.parent) { this.paquet.remove(q.m); jeter(q.m); if (q.lab) { this.paquet.remove(q.lab); jeter(q.lab); } } } } });
        /* Une enveloppe qui se ferme : un anneau de sa couleur s'élargit autour du message. */
        nouv.forEach((q, i) => this.anneau(but, q.coul, now + duree * .45 + i * 160, 2.6));
        if (mort) this.anim.push({ d: duree, t: now + duree * .6, f: x => { for (const q of this.coquilles) { q.m.material.color.lerp(new T.Color(mort === 'ignore' ? 0x56656d : 0xb92f4a), x * .2); } this.paquet.scale.setScalar(this.K * (1 - x * .55)); this.halo.material.opacity = .5 * (1 - x); } }); else this.paquet.scale.setScalar(this.K);
        vider(this.bits);
      } else if (v.type !== 'cable') { this.paquet.visible = false; vider(this.bits); }
      if (v.type === 'cable') this.voyage(p, duree);
      if (v.type === 'signal') this.signal(id, v, duree);
      if (p.table && p.table.lignes.length) { const pn = panneau(T, p.table.titre, p.table.lignes.slice(0, 9), { cols: p.table.cols, coul: COUL[v.L || 3] }); const P = this.pos.get(id), s = this.cote(id); pn.position.copy(P).setY(this.hauteur(id, v.L || 3) + 2.2).add(s.clone().multiplyScalar(-LARGE / 2 - 3.6)).add(this.face(id).multiplyScalar(1)); this.effets.add(pn); this.anim.push({ d: 500, t: now + 200, f: x => pn.scale.setScalar(6 * (.6 + .4 * rebond(x))) }); }
      if (v.type === 'etage' && v.L) { const r = new T.Mesh(new T.RingGeometry(2.6, 2.75, 48), new T.MeshBasicMaterial({ color: COUL[v.L], transparent: true, side: T.DoubleSide, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.copy(this.pos.get(id)).setY(this.hauteur(id, v.L) + .1); this.effets.add(r); this.anim.push({ d: 1400, t: now, boucle: true, f: x => { r.scale.setScalar(1 + x * .6); r.material.opacity = 1 - x; } }); }
      if (p.effet) this.effet(p, id, but, duree);
      let cam; if (v.type === 'cable') cam = null; else if (v.type === 'composant') cam = this.plan(id, v.L, v.comp); else if (v.type === 'signal') cam = this.plan(id, 1, 'phy'); else cam = this.plan(id, v.L || 3);
      if (cam) this.viser(cam[0], cam[1], prec ? 1100 : 1600);
    }
    /* Un anneau lumineux, toujours face à l'œil. */
    anneau(pos, coul, t, taille) { const T = this.T, r = new T.Mesh(new T.RingGeometry(.9, 1, 48), new T.MeshBasicMaterial({ color: coul, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, depthTest: false })); r.renderOrder = 9; r.userData.face = true; r.position.copy(pos); this.effets.add(r); this.anim.push({ d: 700, t, f: x => { r.scale.setScalar(.6 + x * taille); r.material.opacity = (1 - x) * .9; } }); }
    /* Les petites mises en scène : vérifié, refusé, interruption, frontière franchie, tampon, fête. */
    effet(p, id, but, duree) {
      const T = this.T, now = performance.now(), k = p.effet, haut = but.clone().add(new T.Vector3(0, 2.3, 0));
      if (k === 'ok' || k === 'non') { const s = new T.Sprite(new T.SpriteMaterial({ map: texMarque(T, k === 'ok' ? 'ok' : p.fin === 'ignore' ? 'gris' : 'non'), transparent: true, depthTest: false })); s.renderOrder = 13; s.position.copy(haut); s.scale.setScalar(.01); this.effets.add(s); const t0 = now + duree * .55; this.anim.push({ d: 450, t: t0, f: x => s.scale.setScalar(.55 * doux(x)) }); this.anim.push({ d: 600, t: t0 + 1700, f: x => { s.material.opacity = 1 - x; s.position.y = haut.y + x * .5; } }); }
      if (k === 'naissance') { this.anneau(but, new T.Color('#ffffff'), now + duree * .4, 3.2); this.anneau(but, new T.Color(COUL[7]), now + duree * .55, 2.2); }
      if (k === 'porte') { const t = this.tours.get(id); if (t && t.front) { const f = t.front; this.anim.push({ d: 900, t: now + duree * .3, f: x => { f.material.opacity = .05 + Math.sin(x * Math.PI) * .45; } }); } this.anneau(but, new T.Color('#dfe8ea'), now + duree * .5, 3); }
      /* L'interruption : une ligne droite de la carte au pilote, parcourue par une impulsion. */
      if (k === 'eclair') { const a = this.module(id, 'carte').pos.clone(), b = this.module(id, 'pilote').pos.clone(), N = 14, pts = []; for (let i = 0; i <= N; i++) pts.push(a.clone().lerp(b, i / N)); const g = new T.BufferGeometry().setFromPoints(pts), l = new T.Line(g, new T.LineBasicMaterial({ color: 0xffd27a, transparent: true })); g.setDrawRange(0, 0); this.effets.add(l); const h = lueur(T, 0xffd27a, 2); h.position.copy(a); this.effets.add(h); this.anim.push({ d: 500, t: now + duree * .4, f: x => { g.setDrawRange(0, Math.ceil(x * (N + 1))); h.position.copy(a.clone().lerp(b, x)); } }); this.anim.push({ d: 900, t: now + duree * .4 + 600, f: x => { l.material.opacity = 1 - x; h.material.opacity = 1 - x; } }); }
      /* Une valeur réécrite (le compteur de sauts, une adresse) : une étiquette qui glisse en place. */
      if (k === 'tampon' && p.tampon) { const s = etiquette(T, p.tampon, { fs: 34, gras: true, taille: .42, coul: '#ffd27a', bord: 'rgba(255,210,122,.8)', fond: 'rgba(24,18,8,.94)', mono: true, devant: true }); s.renderOrder = 13; s.material.opacity = 0; this.effets.add(s); const y0 = haut.y + .7; s.position.copy(haut); this.anim.push({ d: 550, t: now + duree * .5, f: x => { s.position.y = y0 - (y0 - haut.y) * doux(x); s.material.opacity = x; } }); }
      /* La fin : deux ondes calmes autour de l'écran, et une lueur verte. */
      if (k === 'fete') { const o = this.module(id, 'ecran').pos.clone(); this.anneau(o, new T.Color('#4fc5a2'), now + 300, 4.2); this.anneau(o, new T.Color('#ffffff'), now + 560, 2.8); const h = lueur(T, 0x4fc5a2, 7); h.position.copy(o); h.material.opacity = 0; this.effets.add(h); this.anim.push({ d: 1800, t: now + 300, f: x => { h.material.opacity = Math.sin(x * Math.PI) * .55; } }); }
    }
    /* Sur le support : le message devient une file de cases, une par bit, posées haut (1) ou bas (0) ; dessous, la trace
       du signal, en marches d'escalier. */
    voyage(p, duree) {
      const T = this.T, v = p.vue, now = performance.now(); this.paquet.visible = false; vider(this.bits);
      const liens = (v.liens || [v.lien]).map(id => this.cables.get(id)).filter(Boolean); if (!liens.length) return;
      const nb = 3, bits = bitsDe(p, nb), N = bits.length, D = Math.max(1400, duree * 1.9), perdu = v.perdu;
      const trains = liens.map(c => {
        const sens = c.a === p.node ? 1 : -1, g = new T.Group(), pas = .62 / c.long, ecart = .42 / c.long; this.bits.add(g); const S = [], off = [];
        for (let i = 0; i < N; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: texBit(T, bits[i]), transparent: true, depthWrite: false, color: c.t === 'fibre' ? 0xd8f6ff : 0xffffff })); s.scale.set(.44, .55, 1); s.renderOrder = 5; s.userData.bit = bits[i]; g.add(s); S.push(s); off.push(i * pas + Math.floor(i / 8) * ecart); }
        const tg = new T.BufferGeometry(), ta = new Float32Array(N * 6); tg.setAttribute('position', new T.BufferAttribute(ta, 3)); tg.setDrawRange(0, 0); const trace = new T.Line(tg, new T.LineBasicMaterial({ color: c.t === 'fibre' ? 0x7fdcff : c.t === 'wifi' ? 0xa9bcff : 0xf0859b, transparent: true, opacity: .8 })); trace.renderOrder = 4; g.add(trace);
        const O = []; for (let k = 0; k < nb && k * 8 < N; k++) { const val = p.bytes ? p.bytes[k] : 0, lab = etiquette(T, this.x ? `0x${val.toString(16).padStart(2, '0')}` : `octet ${k + 1}`, { fs: 24, gras: true, taille: .24, coul: '#dfe8ea', fond: 'rgba(0,0,0,0)', devant: true }); g.add(lab); O.push([lab, k * 8 + 3.5]); }
        const h = lueur(T, c.t === 'fibre' ? 0x7fdcff : c.t === 'wifi' ? 0xa9bcff : 0xf0859b, 2.2); g.add(h);
        return { c, sens, S, off, O, h, tg, ta, trace, pas, tot: off[N - 1] || 0 };
      });
      this.trains = trains;
      const posU = (tr, u) => tr.c.courbe.getPointAt(Math.max(0, Math.min(1, tr.sens > 0 ? u : 1 - u)));
      this.anim.push({ d: D + (perdu ? 0 : 700), t: now, boucle: !perdu, f: x0 => { const x = Math.min(1, x0 * (D + (perdu ? 0 : 700)) / D); for (const tr of trains) { const tete = (perdu ? x * .55 : x) * (1 + tr.tot), w = tr.c.t === 'wifi';
        const fondu = perdu && x > .45 ? Math.max(0, 1 - (x - .45) * 3) : 1; let k = 0;
        tr.S.forEach((s, i) => { const u = tete - tr.off[i]; s.visible = u > 0 && u < 1; if (!s.visible) return; const q = posU(tr, u), niv = s.userData.bit === '1' ? .42 : 0; s.position.copy(q).add(new T.Vector3(0, .5 + niv, 0)); s.material.opacity = fondu * (w ? .94 : 1);
          /* La trace : un palier sous chaque case, à sa hauteur ; d'une case à l'autre, une marche. */
          const a = posU(tr, u + tr.pas / 2), b = posU(tr, u - tr.pas / 2), y = .14 + niv; tr.ta.set([a.x, a.y + y, a.z, b.x, b.y + y, b.z], k * 6); k++; });
        tr.tg.setDrawRange(0, k * 2); tr.tg.attributes.position.needsUpdate = true; tr.trace.material.opacity = .8 * fondu;
        tr.O.forEach(([lab, m]) => { const u = tete - (tr.off[Math.floor(m)] || 0); lab.visible = u > 0 && u < 1 && !perdu; if (lab.visible) lab.position.copy(posU(tr, u)).add(new T.Vector3(0, 1.35, 0)); });
        tr.h.position.copy(posU(tr, Math.min(1, tete))).add(new T.Vector3(0, .5, 0)); tr.h.material.opacity = perdu && x > .5 ? 1 - (x - .5) * 2 : tete > 1 ? Math.max(0, 1 - (tete - 1) * 4) : 1; } } });
      /* Le Wi-Fi : des ondes partent de la tête du train. */
      if (liens[0].t === 'wifi') { const tr = trains[0]; for (let i = 0; i < 3; i++) { const r = new T.Mesh(new T.TorusGeometry(1, .03, 6, 40), new T.MeshBasicMaterial({ color: 0xa9bcff, transparent: true })); r.userData.face = true; this.effets.add(r); this.anim.push({ d: 1100, t: now + i * 360, boucle: true, f: x => { r.position.copy(tr.h.position); r.scale.setScalar(.3 + x * 2.6); r.material.opacity = (1 - x) * .7; } }); } }
      /* La caméra suit la tête du train, un peu au-dessus et sur le côté. */
      const c0 = trains[0], T0 = c0.c.courbe, sens = c0.sens; this.anim = this.anim.filter(a => a.k !== 'oeil'); const p0 = this.cam.position.clone(), q0 = this.oeil.cible.clone();
      this.anim.push({ k: 'oeil', d: D, t: now, f: x => { const u = Math.min(1, x * (perdu ? .55 : 1) * (1 + c0.tot) - c0.tot * .3), uu = Math.max(0, Math.min(1, u)), a = T0.getPointAt(sens > 0 ? uu : 1 - uu), tg = T0.getTangentAt(sens > 0 ? uu : 1 - uu).multiplyScalar(sens), cote = new T.Vector3(0, 1, 0).cross(tg).normalize(), pos = a.clone().sub(tg.clone().multiplyScalar(9.5)).add(cote.multiplyScalar(5)).add(new T.Vector3(0, 5, 0)), k = Math.min(1, x * 3); this.oeil.pos.lerpVectors(p0, pos, doux(k)); this.oeil.cible.lerpVectors(q0, a, doux(k)); } });
    }
    signal(id, v, duree) {
      const T = this.T, c = this.cables.get(v.lien), now = performance.now(); if (!c) return; const sens = c.a === id ? 1 : -1, C = c.courbe;
      if (v.sup === 'wifi') { for (let i = 0; i < 4; i++) { const r = new T.Mesh(new T.TorusGeometry(1, .04, 8, 48), new T.MeshBasicMaterial({ color: 0xa9bcff, transparent: true })); r.position.copy(C.getPointAt(sens > 0 ? 0 : 1)); r.rotation.x = Math.PI / 2; this.effets.add(r); this.anim.push({ d: 1800, t: now + i * 450, boucle: true, f: x => { r.scale.setScalar(.3 + x * 5); r.material.opacity = (1 - x) * .9; } }); } return; }
      const n = 90, g = new T.BufferGeometry(), a = new Float32Array(n * 3); g.setAttribute('position', new T.BufferAttribute(a, 3));
      const ligne = new T.Line(g, new T.LineBasicMaterial({ color: v.sup === 'fibre' ? 0xbff0ff : 0xffb38a })); this.effets.add(ligne);
      this.anim.push({ d: 2400, t: now, boucle: true, f: x => { for (let i = 0; i < n; i++) { const u = i / n * .35, q = C.getPointAt(sens > 0 ? u : 1 - u), ph = i * .7 - x * 40, niv = v.sup === 'fibre' ? (Math.sin(ph) > .3 ? .55 : 0) : [-.4, 0, .4][((Math.floor(ph / 3) % 3) + 3) % 3]; a.set([q.x, q.y + .55 + niv, q.z], i * 3); } g.attributes.position.needsUpdate = true; } });
    }
    ecranTexte(txt) { this.ecran(this.V.origine, txt); }
    ecran(id, txt) {
      const e = this.texEcran && this.texEcran.get(id); if (!e) return; const cle = String(txt); if (e[2] === cle) return; e[2] = cle; const [c, tx] = e, g = c.getContext('2d'); g.fillStyle = '#0f1b22'; g.fillRect(0, 0, c.width, c.height); g.font = `500 40px ${MONO}`; g.textBaseline = 'alphabetic';
      /* Les dernières lignes, comme un vrai terminal qui défile. */
      const C = String(txt || '').replace(/\n$/, '').split('\n').map(l => l.slice(0, 44)), L = [('$ ' + (this.V.cmd || '')).slice(0, 44), ...(txt ? C : [])], vus = L.slice(-12); vus.forEach((l, i) => { g.fillStyle = i === 0 && L.length <= 12 ? '#57c9a8' : '#d5e0e3'; g.fillText(l, 28, 62 + i * 48); }); tx.needsUpdate = true;
    }
    /* ---- la souris et le doigt : tourner autour de ce qu'on regarde, s'approcher ---- */
    _souris() {
      const c = this.r.domElement, P = new Map(); let d0 = 0;
      c.addEventListener('pointerdown', e => { try { c.setPointerCapture(e.pointerId); } catch (x) { } P.set(e.pointerId, [e.clientX, e.clientY]); });
      c.addEventListener('pointermove', e => { const p = P.get(e.pointerId); if (!p) return; if (P.size === 1) { this.az -= (e.clientX - p[0]) * .006; this.el = Math.max(-.6, Math.min(1.1, this.el + (e.clientY - p[1]) * .004)); } else if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d0) this.zoom = Math.max(.35, Math.min(3, this.zoom * d0 / d)); d0 = d; } P.set(e.pointerId, [e.clientX, e.clientY]); });
      const fin = e => { P.delete(e.pointerId); d0 = 0; }; c.addEventListener('pointerup', fin); c.addEventListener('pointercancel', fin);
      c.addEventListener('wheel', e => { e.preventDefault(); this.zoom = Math.max(.35, Math.min(3, this.zoom * (e.deltaY > 0 ? 1.1 : .9))); }, { passive: false });
      c.addEventListener('dblclick', () => { this.az = 0; this.el = 0; this.zoom = 1; });
    }
    taille() { const w = this.hote.clientWidth, h = this.hote.clientHeight; if (!w || !h) return; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 64 : 48; this.recul = w < h ? Math.min(1.45, .75 / Math.sqrt(w / h)) : 1;
      /* La carte du commentaire occupe la gauche (en bas sur téléphone) : on décale l'image pour que ce qu'on regarde reste à découvert. */
      const d = this.o.disp ? this.o.disp() : w > 700 ? 'large' : 'portrait', m = d !== 'portrait' && this.o.marges ? this.o.marges() : null;
      if (d !== 'portrait') this.cam.setViewOffset(w, h, m ? -(m[0] - m[1]) / 2 : -Math.min(260, w * .16), h * .04, w, h);
      else { const [a, b] = this.o.libre ? this.o.libre() : [0, h * .6]; this.cam.setViewOffset(w, h, 0, h / 2 - (a + b) / 2, w, h); } this.cam.updateProjectionMatrix(); }
    image() {
      const T = this.T, now = performance.now();
      /* Un appareil qui peine : on allège d'abord (moins de pixels), puis on propose la vue simple. */
      const M = this.mesure; if (M.t) { M.d += now - M.t; M.n++; } M.t = now;
      if (M.n === 90) { const moy = M.d / M.n; M.n = 0; M.d = 0; if (moy > 45 && M.etape === 0 && this.dpr > 1) { M.etape = 1; this.dpr = 1; this.r.setPixelRatio(1); this.taille(); } else if (moy > 90 && !RX.v3Force3D && this.o.panne) { this.o.panne('lent'); return; } }
      this.anim = this.anim.filter(a => { if (now < a.t) return true; let x = (now - a.t) / a.d; if (a.boucle) x = x % 1; else x = Math.min(1, x); a.f(x); return a.boucle || x < 1; });
      const off = this.oeil.pos.clone().sub(this.oeil.cible), r = off.length() * this.zoom * (this.recul || 1), az = Math.atan2(off.x, off.z) + this.az, el = Math.asin(Math.max(-.99, Math.min(.99, off.y / (off.length() || 1)))) + this.el;
      const ce = Math.max(-.2, Math.min(1.45, el)), but = this.oeil.cible.clone().add(new T.Vector3(Math.sin(az) * Math.cos(ce) * r, Math.sin(ce) * r, Math.cos(az) * Math.cos(ce) * r));
      if (!calme()) { const t = (now - this.t0) / 1000; but.x += Math.sin(t * .3) * .25; but.y += Math.sin(t * .23) * .15; }
      this.cam.position.lerp(but, .18); this.cam.lookAt(this.oeil.cible);
      for (const o of this.effets.children) if (o.userData.face) o.quaternion.copy(this.cam.quaternion);
      if (this.paquet.visible) {
        const t = (now - this.t0) / 1000, d = this.cam.position.clone().sub(this.paquet.position); this.paquet.rotation.y = Math.atan2(d.x, d.z) + Math.sin(t * .6) * .1;
        if (!this.mourant) this.halo.material.opacity = .42 + Math.sin(t * 2.2) * .12;
        /* Les étiquettes passent à gauche du message quand il est trop à droite de l'écran ; sur un écran en hauteur, elles s'empilent au-dessus. */
        /* (la limite tient compte des terminaux, à droite) */
        this.paquet.updateMatrixWorld(); const v = this.paquet.position.clone().project(this.cam), c = this.coteLab || 1, W = this.hote.clientWidth || 1, H = this.hote.clientHeight || 1, yp = (1 - v.y) / 2 * H, m = (this.o.marges ? this.o.marges(yp - 90, yp + 90) : null) || [0, 0];
        /* Le côté où il reste le plus de place entre la carte (à gauche) et les terminaux (à droite) ; on ne change qu'avec une vraie différence. */
        const dr = (1 - 2 * m[1] / W) - v.x, ga = v.x - (-1 + 2 * m[0] / W), lw = Math.max(0, ...this.coquilles.filter(q => q.lab && q.lab.userData.dx).map(q => q.lab.userData.dx + q.lab.userData.w / 2)) * this.K;
        const besoin = Math.abs(this.paquet.position.clone().add(new T.Vector3().setFromMatrixColumn(this.cam.matrixWorld, 0).multiplyScalar(lw)).project(this.cam).x - v.x);
        let n = c > 0 && ga > dr + .2 ? -1 : c < 0 && dr > ga + .2 ? 1 : c; if ((n > 0 ? dr : ga) < besoin && (n > 0 ? ga : dr) >= besoin) n = -n;
        /* Ni à droite ni à gauche : les étiquettes s'empilent au-dessus du message. */
        if (n !== c) this.coteLab = n; const haut = (this.recul || 1) > 1 || Math.max(dr, ga) < besoin;
        for (const q of this.coquilles) if (q.lab && q.lab.userData.dx) { q.lab.position.x = haut ? 0 : n * q.lab.userData.dx; q.lab.position.y = haut ? q.lab.userData.yh : q.lab.userData.y0; }
        /* Empilées au-dessus, elles passeraient devant le nom d'un étage : celui-là s'efface le temps du plan. */
        if (this.ici) { const y0 = this.paquet.position.y, top = y0 + (Math.max(0, ...this.coquilles.filter(q => q.lab).map(q => q.lab.userData.yh || 0)) + .4) * this.K, w = this._w || (this._w = new T.Vector3()); for (const L in this.ici.etages) { const lab = this.ici.etages[L].lab, y = lab.getWorldPosition(w).y; lab.visible = !(haut && y > y0 - .2 && y < top); } }
      }
      this.r.render(this.s, this.cam);
    }
    vueEnsemble() { const [p, c] = this.ensemble(); this.viser(p, c, 1500); }
    detruire() { this.mort = true; cancelAnimationFrame(this.raf); if (this.ro) this.ro.disconnect(); if (this.surTaille) removeEventListener('resize', this.surTaille); this.s.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map && !PARTAGE.has(o.material.map)) o.material.map.dispose(); o.material.dispose(); } }); for (const t of PARTAGE) t.dispose(); PARTAGE.clear(); halo = null; bitsT = {}; marqueT = {}; this.r.dispose(); this.r.forceContextLoss && this.r.forceContextLoss(); this.r.domElement.remove(); }
  }

  /* =====================================================================
     La vue simple : une toile 2D, sans carte graphique. Même récit, mêmes personnages.
     Une machine à la fois, vue en coupe (ses étages), le message à l'étage où il se trouve ;
     sur le support, deux machines et les bits qui courent de l'une à l'autre.
     ===================================================================== */
  class Scene2D {
    constructor(hote, sim, V, o = {}) {
      this.sim = sim; this.V = V; this.hote = hote; this.o = o; this.x = !!o.expert; this.p = null; this.t0 = performance.now();
      [this.c, this.g] = toile(10, 10); this.c.className = 'v3-toile v3-plat'; hote.prepend(this.c);
      if (globalThis.ResizeObserver) { this.ro = new ResizeObserver(() => this.taille()); this.ro.observe(hote); } else { this.surTaille = () => this.taille(); addEventListener('resize', this.surTaille); } this.taille();
      const boucle = () => { if (this.mort) return; this.raf = requestAnimationFrame(boucle); if (!document.hidden) this.image(); }; boucle();
    }
    taille() { const w = this.hote.clientWidth, h = this.hote.clientHeight; if (!w || !h) return; const k = Math.min(devicePixelRatio || 1, 2); this.c.width = w * k; this.c.height = h * k; this.c.style.width = w + 'px'; this.c.style.height = h + 'px'; this.k = k; this.w = w; this.h = h; }
    jouer(p, prec, duree) { this.prec = this.p; this.p = p; this.debut = performance.now(); this.duree = duree; }
    vueEnsemble() { }
    /* La zone libre : à droite de la carte (ordinateur), au-dessus d'elle (téléphone). */
    zone() { const w = this.w, h = this.h, dp = this.o.disp ? this.o.disp() : w > 700 ? 'large' : 'portrait'; if (dp === 'portrait') { const [a, b] = this.o.libre ? this.o.libre() : [96, h * .5]; return [10, a + 8, w - 20, Math.max(120, b - a - 16)]; } const m = this.o.marges ? this.o.marges() : null, g = m ? m[0] : Math.min(500, w * .36), d = m ? m[1] : 0, t = dp === 'paysage' && this.o.haut ? this.o.haut() + 6 : 70; return [g, t, Math.max(200, w - g - d - 20), h - t - 20]; }
    image() {
      const g = this.g, p = this.p, now = performance.now(); if (!this.w) return; g.setTransform(this.k, 0, 0, this.k, 0, 0); g.fillStyle = '#0a1116'; g.fillRect(0, 0, this.w, this.h);
      if (!p) return; const [X, Y, W, H] = this.zone(), v = p.vue || {}, x = Math.min(1, (now - this.debut) / (this.duree || 1));
      if (v.type === 'cable') this.support(p, X, Y, W, H, now); else this.machine(p, X, Y, W, H, x, now);
    }
    /* Une machine en coupe : un étage par couche, la frontière programme/noyau, la pièce qui travaille, le message. */
    machine(p, X, Y, W, H, x, now) {
      const g = this.g, n = this.sim.noeuds.get(p.node), C = RX.chemins.couchesDe(n), v = p.vue || {}, L = v.type === 'signal' ? 1 : v.L || (v.comp === 'appel' ? 7 : 3);
      const nl = (p.couches || []).filter(c => c.k !== 'crc').length, tw = Math.min(W * .42, 260), eh = Math.max(20, Math.min(64, (H - 50 - nl * 18) / C.length)), tx = X + 10, ty = Y + 40;
      g.font = `700 18px ${POLICE}`; g.fillStyle = '#e2eaec'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(n ? n.nom : '', tx, Y + 22);
      const yDe = {}; C.forEach((c, i) => { const y = ty + i * eh, on = c === L && v.comp !== 'appel'; yDe[c] = y + eh / 2; arrondi(g, tx, y + 3, tw, eh - 6, 8); g.fillStyle = on ? COUL[c] + '55' : COUL[c] + '18'; g.fill(); g.lineWidth = on ? 2.5 : 1; g.strokeStyle = COUL[c] + (on ? 'ff' : '88'); g.stroke(); g.font = `${on ? 700 : 500} 14px ${POLICE}`; g.fillStyle = COUL[c]; g.textBaseline = 'middle'; g.fillText(`${c} · ${NOMS[c]}`, tx + 12, y + eh / 2); });
      if (C.includes(7) && C.includes(4)) { const y = (yDe[7] + yDe[4]) / 2; g.setLineDash([6, 5]); g.strokeStyle = v.comp === 'appel' ? '#ffffff' : '#dfe8ea66'; g.lineWidth = v.comp === 'appel' ? 2.5 : 1; g.beginPath(); g.moveTo(tx - 6, y); g.lineTo(tx + tw + 6, y); g.stroke(); g.setLineDash([]); yDe.appel = y; }
      /* La pièce qui travaille, à droite de son étage. */
      const comp = v.type === 'signal' ? 'phy' : v.comp, D = comp && piece(this.sim, this.V, p.node, comp, this.x), ym = comp === 'appel' ? yDe.appel : comp === 'ecran' ? yDe[7] : yDe[L] || ty, px = tx + tw + 24;
      let bas = 0; if (D && comp !== 'ecran') { const t = D[1] + (D[3] ? ' · ' + D[3] : ''); g.font = `600 13px ${POLICE}`; const lw = g.measureText(t).width + 20; let qx = px, qy = ym; if (px + lw > X + W) { qx = tx; qy = ty + C.length * eh + 18; bas = 36; } arrondi(g, qx, qy - 15, lw, 30, 8); g.fillStyle = '#14222b'; g.fill(); g.strokeStyle = '#' + D[2].toString(16).padStart(6, '0'); g.lineWidth = 2; g.stroke(); g.fillStyle = '#e2eaec'; g.textBaseline = 'middle'; g.fillText(t, qx + 10, qy); }
      /* Le message : des rectangles emboîtés, le cœur au centre. */
      const cs = p.couches || [], mx = tx + tw / 2, my = (comp === 'appel' ? yDe.appel : yDe[L] || ty) + (D && comp !== 'ecran' ? 0 : 0);
      if (cs.length) { const pop = Math.min(1, x * 1.6); for (let i = cs.length - 1; i >= 0; i--) { const c = cs[i]; if (c.k === 'crc') continue; const w = 26 + i * 16, h = 22 + i * 10, s = i === cs.length - 1 ? rebond(pop) : 1; g.save(); g.translate(mx, my); g.scale(s, s); arrondi(g, -w / 2, -h / 2, w, h, 5); g.fillStyle = (c.k === 'wifi' ? '#a9bcff' : COUL[c.L] || '#fff') + (i === 0 ? 'dd' : '33'); g.fill(); g.strokeStyle = c.k === 'wifi' ? '#a9bcff' : COUL[c.L] || '#fff'; g.lineWidth = 1.5; g.stroke(); g.restore(); }
        dessinNoyau(g, mx, my, 10, (now - this.t0) / 1000);
        /* Les étiquettes des enveloppes, sous la coupe. */
        g.font = `500 12.5px ${POLICE}`; g.textBaseline = 'middle'; let ly = ty + C.length * eh + 16 + bas; for (const c of cs) { if (c.k === 'crc') continue; g.fillStyle = c.k === 'wifi' ? '#a9bcff' : COUL[c.L]; g.beginPath(); g.arc(tx + 6, ly, 4, 0, 7); g.fill(); g.fillStyle = '#d5e0e3'; let s = c.t; while (s.length > 3 && g.measureText(s).width > W - 30) s = s.slice(0, -2) + '…'; g.fillText(s, tx + 16, ly); ly += 18; } }
      /* La table consultée. */
      if (p.table && p.table.lignes.length) { const pw = Math.min(W - tw - 40, 380); if (pw > 180) dessinPanneau(g, px, Y + 40 + (D ? 50 : 0), pw, p.table.titre, p.table.lignes.slice(0, 7), { cols: p.table.cols, coul: COUL[L] }); }
      if (comp === 'ecran' && p.tty) { g.font = `500 12px ${MONO}`; g.fillStyle = '#0f1b22'; const lines = String(p.tty).split('\n').slice(0, 10); arrondi(g, px, ty, Math.min(W - tw - 40, 420), lines.length * 16 + 20, 8); g.fill(); g.fillStyle = '#d5e0e3'; g.textBaseline = 'top'; lines.forEach((l, i) => g.fillText(l.slice(0, 56), px + 10, ty + 10 + i * 16)); }
      /* Les marques : vérifié, refusé, tampon, éclair. */
      const ex = mx + 46, ey = my - 26, e = p.effet, apres = Math.min(1, Math.max(0, (x - .5) * 3));
      if ((e === 'ok' || e === 'non') && apres > 0) { g.save(); g.translate(ex, ey); g.scale(doux(apres), doux(apres)); g.fillStyle = e === 'ok' ? '#4fc5a2' : p.fin === 'ignore' ? '#7f949d' : '#e8607e'; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); if (e === 'ok') { g.moveTo(-6, 0); g.lineTo(-1, 5); g.lineTo(7, -5); } else { g.moveTo(-5, -5); g.lineTo(5, 5); g.moveTo(5, -5); g.lineTo(-5, 5); } g.stroke(); g.restore(); }
      if (e === 'tampon' && p.tampon && apres > 0) { g.save(); g.translate(ex + 30, ey - 14 * (1 - doux(apres))); g.globalAlpha = apres; g.font = `700 15px ${POLICE}`; const tw2 = g.measureText(p.tampon).width + 18; arrondi(g, -tw2 / 2, -14, tw2, 28, 6); g.fillStyle = '#28180ae6'; g.fill(); g.strokeStyle = '#ffd27a'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#ffd27a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.tampon, 0, 1); g.globalAlpha = 1; g.restore(); }
      if (e === 'eclair' && x > .3 && x < .9) { g.strokeStyle = '#ffe066'; g.lineWidth = 2.5; g.beginPath(); let yy = yDe[1] || my + 60; g.moveTo(mx + 30, yy); for (let i = 1; i <= 6; i++) { yy += ((yDe[2] || my) - (yDe[1] || my + 60)) / 6; g.lineTo(mx + 30 + (i % 2 ? 10 : -6), yy); } g.stroke(); }
    }
    /* Sur le support : deux machines, et les bits qui courent de l'une à l'autre. */
    support(p, X, Y, W, H, now) {
      const g = this.g, v = p.vue, de = this.sim.noeuds.get(v.de), vers = (v.vers || []).map(id => this.sim.noeuds.get(id)).filter(Boolean), y = Y + H * .55, xa = X + 70, xb = X + W - 70;
      const boite = (n, cx) => { g.fillStyle = '#17242d'; arrondi(g, cx - 50, y - 30, 100, 60, 10); g.fill(); g.strokeStyle = '#82abf788'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = '#e2eaec'; g.font = `700 14px ${POLICE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = n ? n.nom : '?'; while (s.length > 3 && g.measureText(s).width > 92) s = s.slice(0, -2) + '…'; g.fillText(s, cx, y); };
      boite(de, xa); boite(vers[0], xb); if (vers.length > 1) { g.fillStyle = '#b6c6cc'; g.font = `500 12px ${POLICE}`; g.textAlign = 'center'; g.fillText(`+ ${vers.length - 1} autre${vers.length > 2 ? 's' : ''}`, xb, y + 46); }
      const sup = v.sup || 'cuivre', t = (now - this.debut) / 1000;
      if (sup === 'wifi') { g.setLineDash([7, 6]); g.strokeStyle = '#a9bcff99'; } else g.strokeStyle = sup === 'fibre' ? '#7fdcff' : '#d08b52'; g.lineWidth = sup === 'wifi' ? 1.5 : 4; g.beginPath(); g.moveTo(xa + 52, y); if (sup === 'wifi') g.quadraticCurveTo((xa + xb) / 2, y - 80, xb - 52, y); else g.lineTo(xb - 52, y); g.stroke(); g.setLineDash([]);
      const bits = bitsDe(p, 3), D = Math.max(1.4, (this.duree || 1500) * 1.9 / 1000), L = xb - xa - 104, pas = 30, tot = bits.length * pas + 2 * 16, tt = v.perdu ? t : t % (D + .7), tete = Math.min(1, tt / D) * (L + tot) * (v.perdu ? .55 : 1);
      const trace = [];
      for (let i = 0; i < bits.length; i++) { const d = tete - i * pas - Math.floor(i / 8) * 16; if (d < 0 || d > L) continue; const u = d / L, bx = xa + 52 + d, by = sup === 'wifi' ? y - 160 * u * (1 - u) : y, niv = bits[i] === '1' ? 12 : 0; g.globalAlpha = v.perdu && u > .45 ? Math.max(0, 1 - (u - .45) * 4) : 1; dessinBit(g, bx - 11, by - 42 - niv, 22, bits[i]); trace.push([bx + pas / 2, by - 10 - niv], [bx - pas / 2, by - 10 - niv]); }
      if (trace.length) { g.strokeStyle = (sup === 'fibre' ? '#7fdcff' : sup === 'wifi' ? '#a9bcff' : UN) + 'cc'; g.lineWidth = 1.5; g.beginPath(); trace.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.stroke(); }
      g.font = `500 13px ${POLICE}`; g.fillStyle = '#7f949d'; g.textAlign = 'center'; g.fillText(`${p.bytes ? p.bytes.length : '?'} octets = ${p.bytes ? p.bytes.length * 8 : '?'} bits, à la file`, (xa + xb) / 2, y + 40);
      g.globalAlpha = 1;
    }
    detruire() { this.mort = true; cancelAnimationFrame(this.raf); if (this.ro) this.ro.disconnect(); if (this.surTaille) removeEventListener('resize', this.surTaille); this.c.remove(); }
  }

  /* ---------- les mots du glossaire, cliquables dans les commentaires ---------- */
  const LEXIQUE = [
    ['noyau', 'Le noyau', 'Le cœur du système d\'exploitation. Lui seul commande le matériel : la carte réseau, la mémoire, le processeur. Les programmes doivent lui demander.'],
    ['appel système', 'Appel système', 'La demande officielle d\'un programme au noyau : « envoie ceci », « lis cela ». C\'est la seule porte entre les deux.'],
    ['pilote', 'Le pilote', 'Le morceau du système écrit pour un modèle précis de matériel. Il sait parler à cette carte-là.'],
    ['interruption', 'Une interruption', 'Un signal électrique qui fait lâcher au processeur ce qu\'il faisait, pour s\'occuper d\'un appareil qui a besoin de lui.'],
    ['préambule', 'Le préambule', 'Une suite de 1 et de 0 alternés envoyée avant la trame, pour que le récepteur se cale sur le rythme des bits.'],
    ['code de contrôle', 'Le code de contrôle', 'Un nombre calculé à partir de tous les octets de la trame. Le récepteur refait le calcul : s\'il trouve autre chose, un bit s\'est abîmé.'],
    ['compteur de sauts', 'Le compteur de sauts', 'Un nombre dans l\'enveloppe IP, baissé de 1 par chaque routeur. À zéro, le paquet est détruit : il ne tournera jamais en rond pour toujours.'],
  ];
  let motsCache = null;
  function mots() {
    if (motsCache) return motsCache; const L = [], G = RX.LIVRE && RX.LIVRE.glossaire ? RX.LIVRE.glossaire.termes || [] : [], net = s => String(s || '').replace(/`/g, '');
    const echap = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const ajoute = (cle, t, d) => { try { L.push({ cle: cle.toLowerCase(), t, d: net(d), re: new RegExp(`(^|[^\\p{L}\\d])(${echap(cle)})(?![\\p{L}\\d])`, 'iu') }); } catch (e) { /* vieux navigateur : pas de mots cliquables */ } };
    for (const x of LEXIQUE) ajoute(x[0], x[1], x[2]);
    for (const x of G) { if (/^(couche|client|serveur|protocole|débit|cloud|box)$/i.test(x.t)) continue; ajoute(x.t, x.t, x.d); for (const a of String(x.aussi || '').split(/,\s*/)) if (a && a.length > 3 && !/^\//.test(a)) ajoute(a, x.t, x.d); }
    L.sort((a, b) => b.cle.length - a.cle.length); return motsCache = L;
  }

  /* Les lignes d'un terminal, une par une (un morceau d'écriture peut en contenir plusieurs). */
  const decoupe = L => (L || []).flatMap(l => (String(l.txt).match(/[^\n]*\n|[^\n]+$/g) || []).map(t => Object.assign({}, l, { txt: t })));

  /* =====================================================================
     La fenêtre du voyage : la scène, la carte qui commente chaque plan, et les deux terminaux.
     ===================================================================== */
  RX.Voyage3D = class {
    constructor(sim, V, o = {}) {
      this.sim = sim; this.V = V; this.o = o; this.x = !!o.expert; this.i = 0; this.auto = false; const P = RX.prefs; this.tout = !!(P && P.get('v3-tout', false)); this.motsVus = new Set();
      const bt = (t, f, cl = '', titre) => el('button', { type: 'button', class: 'btn ' + cl, onclick: f, title: titre || null }, t);
      this.bPrec = bt(['◀', el('span', { class: 'v3-lb' }, ' Retour')], () => this.aller(this.precedentDe(this.i)), '', 'Plan précédent (←)'); this.bPrec.setAttribute('aria-label', 'Retour'); this.bSuite = bt('Continuer ▶', () => this.suivant(), 'fort', 'Continuer (Espace ou →)'); this.bAuto = bt('Lecture auto', () => this.basculer(), '', 'Avancer tout seul (A)');
      this.cTout = el('input', { type: 'checkbox', checked: this.tout, onchange: ev => { this.tout = ev.target.checked; if (P) P.set('v3-tout', this.tout); } });
      this.ou = el('p', { class: 'v3-ou' }); this.trajet = el('p', { class: 'v3-tj', 'aria-label': 'Le trajet' }); this.titre = el('h2', { class: 'v3-t', tabindex: '-1' }); this.texte = el('div', { class: 'v3-x', 'aria-live': 'polite' }); this.barre = el('div', { class: 'v3-av' }, el('i'));
      this.phases = el('ol', { class: 'v3-ph' }, V.phases.map(ph => el('li', {}, el('button', { type: 'button', onclick: () => this.aller(ph.plan) }, ph.nom))));
      this.lig = el('div', { class: 'v3-lig', hidden: true, 'aria-live': 'polite' });
      /* Sur téléphone, la carte est un panneau qu'on replie (poignée), avec deux onglets : l'explication et les terminaux. */
      this.poignee = el('button', { type: 'button', class: 'v3-poignee', 'aria-expanded': 'true', 'aria-label': 'Replier ou déplier le commentaire', onclick: () => this.replier(!this.reduit) });
      this.oX = el('button', { type: 'button', role: 'tab', class: 'v3-o', 'aria-selected': 'true', onclick: () => this.onglet('x') }, 'Explication');
      this.nT = el('span', { class: 'v3-o-n', hidden: true }); this.oT = el('button', { type: 'button', role: 'tab', class: 'v3-o', 'aria-selected': 'false', onclick: () => this.onglet('t') }, 'Terminal', this.nT);
      this.ong = el('div', { class: 'v3-ong', role: 'tablist', 'aria-label': 'Ce que montre le panneau' }, this.oX, this.oT);
      this.nav = el('nav', { class: 'v3-nav' }, this.bPrec, this.bSuite, this.bAuto, el('label', { class: 'v3-tout', title: 'Sinon, ce qui a déjà été expliqué passe en accéléré' }, this.cTout, 'S\'arrêter partout'));
      this.carte = el('aside', { class: 'v3-carte' }, this.poignee, this.barre, this.ong, this.ou, this.trajet, this.titre, this.lig, this.texte, this.nav);
      this.scene = el('div', { class: 'v3-scene' }); this.bMode = bt('Vue simple', () => this.monter(this.mode === '3d' ? '2d' : '3d', true), 'petit v3-mode', 'Passer de la 3D à une vue simple, et inversement');
      this.aide = el('p', { class: 'v3-aide' }, 'Glissez pour tourner autour, molette ou deux doigts pour vous approcher, double-clic pour revenir.');
      /* Les deux terminaux : celui où la commande a été tapée, et celui d'en face. Chaque ligne y paraît au plan où elle s'affiche vraiment. */
      const org = sim.noeuds.get(V.origine), D = V.dest && V.dest.lignes && V.dest.lignes.length ? V.dest : null;
      this.nomS = org ? org.nom : 'votre machine'; this.nomD = D ? D.nom : ''; this.capture = !!D && D.mode === 'capture';
      this.lS = decoupe(V.ecran); this.lD = D ? decoupe(D.lignes) : [];
      this.vTerm = !(P && P.get('v3-terms', true) === false);
      this.tS = this.terminal('src', `Terminal de ${this.nomS}`, 'votre commande', null);
      this.tD = D ? this.terminal('dst', this.capture ? D.nom : `Terminal de ${D.nom}`, this.capture ? 'sa carte réseau, vue par tcpdump' : 'ce qui s\'y affiche', this.capture ? `Chez ${D.nom}, personne ne tape rien : le système répond tout seul. Voici ce qu'afficherait tcpdump, un outil qui écoute sa carte réseau.` : null) : null;
      /* Le terminal de départ accepte une nouvelle commande : Entrée, et son voyage remplace celui-ci. */
      this.sh = o.sh || null;
      if (o.lancer) {
        this.champ = el('input', { class: 'v3-term-c', type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', placeholder: innerWidth <= 700 ? 'nouvelle commande…' : 'une autre commande, puis Entrée', 'aria-label': `Taper une commande sur ${this.nomS} et la suivre en 3D` });
        this.champ.addEventListener('keydown', ev => this.touche(ev)); this.hi = -1;
        this.ligneC = el('label', { class: 'v3-term-l' }, el('span', { class: 'v3-inv' }, o.invite || '$ '), this.champ); this.tS.e.append(this.ligneC);
      }
      this.terms = el('div', { class: 'v3-terms', hidden: !this.vTerm }, this.tS.e, this.tD ? this.tD.e : null);
      /* L'essentiel : les moments clés seulement. D'office pour un long voyage ; un bandeau le propose dès le départ. */
      this.ess = !!(V.essentiel && V.plans.length > (innerWidth <= 700 || innerHeight <= 520 ? 30 : 60)); this.majListe();
      this.bEss = bt('L\'essentiel', () => this.basculerEss(), 'petit v3-bt', 'Ne garder que les moments clés du voyage (E)'); this.bEss.setAttribute('aria-pressed', String(this.ess)); this.bEss.hidden = !V.essentiel || V.essentiel.length >= V.plans.length;
      this.bTerm = bt('Terminaux', () => this.basculerTerms(), 'petit v3-bt', 'Afficher ou cacher les terminaux (T)'); this.bTerm.setAttribute('aria-pressed', String(this.vTerm));
      this.e = el('div', { class: 'v3d', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Voyage en 3D : ' + V.cmd },
        this.scene,
        el('header', { class: 'v3-haut' }, el('div', { class: 'v3-nom' }, el('b', {}, 'Voyage du message'), el('code', {}, V.cmd)), this.phases,
          el('div', { class: 'v3-out' }, bt('Vue d\'ensemble', () => this.s && this.s.vueEnsemble(), 'petit v3-ens', 'Voir tout le réseau d\'en haut (V)'), this.bEss, this.bTerm, this.bMode, this.bMenu = bt('⋯', () => this.menu ? this.fermerMenu() : this.ouvrirMenu(), 'petit v3-menu-b', 'Options et étapes du voyage'), this.bFermer = bt([el('span', { class: 'v3-lb' }, 'Fermer '), '✕'], () => this.fermer(), 'petit v3-fermer', 'Revenir au labo (Échap)'))),
        this.aide, this.terms, this.carte);
      /* Le trajet : les machines dans l'ordre où le message les traverse. */
      this.tj = []; this.tjDe = V.plans.map(p => { if (!this.tj.length || this.tj[this.tj.length - 1] !== p.node) this.tj.push(p.node); return this.tj.length - 1; });
      document.body.append(this.e); document.documentElement.classList.add('fige'); this.avant = document.activeElement; RX.voyageOuvert = this;
      this.clavier = ev => { if (ev.target.tagName === 'INPUT') return; if (this.menu && ev.key === 'Escape') { ev.preventDefault(); this.fermerMenu(); this.bMenu.focus(); return; } if (ev.key === 'Escape') { ev.preventDefault(); this.fermer(); } else if (ev.key === 'ArrowRight' || (ev.key === ' ' && ev.target.tagName !== 'BUTTON') || ev.key === 'Enter' && ev.target.tagName !== 'BUTTON') { ev.preventDefault(); this.suivant(); } else if (ev.key === 'ArrowLeft') { ev.preventDefault(); this.aller(this.precedentDe(this.i)); } else if (ev.key === 'a' || ev.key === 'A') this.basculer(); else if (ev.key === 'v' || ev.key === 'V') this.s && this.s.vueEnsemble(); else if (ev.key === 't' || ev.key === 'T') this.basculerTerms(); else if ((ev.key === 'e' || ev.key === 'E') && !this.bEss.hidden) this.basculerEss(); };
      this.e.addEventListener('keydown', this.clavier);
      /* Petit écran (téléphone, ou fenêtre basse) : la disposition compacte. En hauteur, le panneau est en bas ; en largeur, sur le côté.
         Les terminaux passent alors dans le panneau, sous l'onglet « Terminal ». */
      this.placer = () => {
        const w = this.e.clientWidth, h = this.e.clientHeight, c = w <= 700 || h <= 520, pa = c && w > h, d = !c ? 'large' : pa ? 'paysage' : 'portrait', avant = this.disp; this.disp = d;
        this.e.classList.toggle('compact', c); this.e.classList.toggle('paysage', pa); document.documentElement.classList.toggle('v3-compact', c); this.e.style.setProperty('--v3-haut', this.e.querySelector('.v3-haut').offsetHeight + 'px');
        if (c) { if (this.terms.parentNode !== this.carte) { this.carte.insertBefore(this.terms, this.ou); this.plier(this.tS, false); if (this.tD) this.plier(this.tD, true); } this.terms.hidden = false; }
        else { if (this.terms.parentNode !== this.e) { this.e.insertBefore(this.terms, this.carte); this.plier(this.tS, false); if (this.tD) this.plier(this.tD, false); } this.terms.hidden = !this.vTerm; if (this.menu) this.fermerMenu(); }
        this.majAuto(); if (this.champ) this.champ.placeholder = c ? 'nouvelle commande…' : 'une autre commande, puis Entrée';
        if (avant !== d) this.replier(c && !pa && !!(P && P.get('v3-replie', false)), true);
        if (this.s && this.s.taille) this.s.taille();
      };
      /* Glisser le panneau du doigt : vers la gauche pour avancer, vers la droite pour revenir ; la poignée, vers le bas pour replier. */
      this.carte.addEventListener('pointerdown', ev => { this.gl = ev.pointerType !== 'mouse' && this.disp !== 'large' ? { x: ev.clientX, y: ev.clientY, t: ev.target } : null; });
      this.carte.addEventListener('pointercancel', () => { this.gl = null; });
      this.carte.addEventListener('pointerup', ev => {
        const g = this.gl; this.gl = null; if (!g) return; const dx = ev.clientX - g.x, dy = ev.clientY - g.y;
        if (g.t.closest && g.t.closest('.v3-poignee')) { if (dy > 30) this.replier(true); else if (dy < -30) this.replier(false); return; }
        if (g.t.closest && g.t.closest('input, pre, .v3-ph')) return;
        if (Math.abs(dx) > 64 && Math.abs(dx) > 1.8 * Math.abs(dy)) { if (dx < 0) { if (this.i < this.V.plans.length - 1) this.aller(this.suivantDe(this.i)); } else if (this.precedentDe(this.i) >= 0) this.aller(this.precedentDe(this.i)); }
      });
      addEventListener('resize', this.placer); this.placer();
      const voulu = o.mode || (P && P.get('v3-mode', '3d') === '2d' ? '2d' : '3d'); this.monter(voulu);
      setTimeout(() => this.aller(0), this.mode === '3d' ? 700 : 0); this.bSuite.focus();
      /* La première fois sur téléphone : comment s'y retrouver. */
      if (this.disp !== 'large' && P && !P.get('v3-astuce-tel', false) && RX.avis) { P.set('v3-astuce-tel', true); setTimeout(() => RX.avis('Glissez le panneau vers la gauche pour avancer, vers la droite pour revenir. La poignée le replie ; ⋯ réunit les options.', null, null, 7000), 1200); }
    }
    /* Le panneau replié : juste le titre et les boutons, pour voir la scène en grand. */
    replier(oui, discret) {
      this.reduit = !!oui && this.disp === 'portrait'; this.carte.classList.toggle('reduit', this.reduit); this.poignee.setAttribute('aria-expanded', String(!this.reduit));
      if (!discret && RX.prefs) RX.prefs.set('v3-replie', this.reduit); this.recadrer(true);
    }
    onglet(k) {
      this.ongT = k === 't'; this.carte.classList.toggle('ong-t', this.ongT); this.oX.setAttribute('aria-selected', String(!this.ongT)); this.oT.setAttribute('aria-selected', String(this.ongT));
      if (this.ongT) { this.nT.hidden = true; if (this.reduit) this.replier(false); this.tS.pre.scrollTop = this.tS.pre.scrollHeight; } this.carte.scrollTop = 0;
    }
    /* La scène se recentre sur la place libre quand le panneau change vraiment de hauteur. */
    recadrer(force) { const t = this.carte.getBoundingClientRect().top; if (!force && Math.abs(t - (this.hautCarte || 0)) < 28) return; this.hautCarte = t; requestAnimationFrame(() => { if (this.s && this.s.taille) this.s.taille(); }); }
    /* La place libre pour la scène, en pixels depuis le haut : sous l'en-tête, au-dessus du panneau. */
    libre() { const r = this.e.getBoundingClientRect(), hd = this.e.querySelector('.v3-haut').getBoundingClientRect().bottom - r.top, st = this.carte.getBoundingClientRect().top - r.top; return [hd, Math.max(hd + 120, st)]; }
    majAuto() { this.bAuto.textContent = this.auto ? '⏸ Pause' : this.disp && this.disp !== 'large' ? '▶ Auto' : 'Lecture auto'; }
    /* Le menu ⋯ (téléphone) : l'affichage, et les étapes du voyage. */
    ouvrirMenu() {
      const P = RX.prefs, E = this.V.essentiel, p = this.V.plans[this.i] || {}, ici = (p.phase && this.V.phases.find(x => x.k === p.phase)) || this.V.phases.filter(x => x.plan <= this.i).pop();
      const item = (t, f, on, cl) => el('button', { type: 'button', role: on === undefined ? 'menuitem' : 'menuitemcheckbox', class: 'v3-mi' + (cl ? ' ' + cl : ''), 'aria-checked': on === undefined ? null : String(on), onclick: () => { this.fermerMenu(); f(); } }, t);
      this.menu = el('div', { class: 'v3-menu', role: 'menu', 'aria-label': 'Options du voyage' },
        el('p', { class: 'v3-mt' }, 'Affichage'),
        !this.bEss.hidden ? item(`L'essentiel (${E.length} étapes sur ${this.V.plans.length})`, () => this.basculerEss(), this.ess) : null,
        this.mode === '3d' ? item('Vue d\'ensemble du réseau', () => this.s && this.s.vueEnsemble()) : null,
        !this.bMode.hidden ? item(this.mode === '3d' ? 'Vue simple, sans 3D' : 'Revenir à la 3D', () => this.monter(this.mode === '3d' ? '2d' : '3d', true)) : null,
        item('S\'arrêter à chaque étape', () => { this.tout = !this.tout; this.cTout.checked = this.tout; if (P) P.set('v3-tout', this.tout); }, this.tout),
        el('p', { class: 'v3-mt' }, 'Aller à'), this.V.phases.map(ph => item(ph.nom, () => this.aller(ph.plan), undefined, ph === ici ? 'ici' : '')));
      this.e.append(this.menu); this.bMenu.setAttribute('aria-expanded', 'true');
      this.horsMenu = ev => { if (this.menu && !this.menu.contains(ev.target) && ev.target !== this.bMenu) this.fermerMenu(); }; setTimeout(() => addEventListener('pointerdown', this.horsMenu, true), 0);
      const f = this.menu.querySelector('.v3-mi'); if (f) f.focus();
    }
    fermerMenu() { if (!this.menu) return; this.menu.remove(); this.menu = null; this.bMenu.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', this.horsMenu, true); }
    /* Monter une scène : la 3D si l'appareil la permet, sinon (ou sur demande) la vue simple. */
    monter(mode, choix) {
      if (this.s) { this.s.detruire(); this.s = null; } if (mode === '3d' && !RX.webgl()) mode = '2d';
      const o = { expert: this.x, panne: raison => this.panne(raison), marges: (a, b) => this.marges(a, b), disp: () => this.disp || 'large', libre: () => this.libre(), haut: () => { const h = this.e.querySelector('.v3-haut'); return h ? h.offsetHeight : 86; } };
      if (mode === '3d') { try { this.s = new Scene3D(this.scene, this.sim, this.V, o); } catch (e) { console.error(e); this.s = null; mode = '2d'; } }
      if (!this.s) this.s = new Scene2D(this.scene, this.sim, this.V, o);
      this.mode = mode; this.e.classList.toggle('plat', mode === '2d'); this.bMode.textContent = mode === '3d' ? 'Vue simple' : 'Vue 3D'; this.bMode.hidden = mode === '2d' && !RX.webgl();
      if (choix && RX.prefs) RX.prefs.set('v3-mode', mode);
      if (choix || this.lance) { const p = this.V.plans[this.i]; if (p) this.s.jouer(p, null, 900); }
    }
    majListe() { this.liste = this.ess && this.V.essentiel ? this.V.essentiel : null; }
    suivantDe(i) { if (!this.liste) return i + 1; const k = this.liste.find(j => j > i); return k === undefined ? this.V.plans.length - 1 : k; }
    precedentDe(i) { if (!this.liste) return i - 1; let k = -1; for (const j of this.liste) if (j < i) k = j; return k; }
    basculerEss() {
      this.ess = !this.ess; this.majListe(); this.bEss.setAttribute('aria-pressed', String(this.ess));
      if (this.liste && !this.liste.includes(this.i)) { const k = this.liste.find(j => j >= this.i); this.aller(k === undefined ? this.liste[this.liste.length - 1] : k); } else this.aller(this.i);
      if (RX.avis) RX.avis(this.ess ? `L'essentiel : ${this.liste.length} moments clés sur ${this.V.plans.length} étapes.` : `Tout le voyage : ${this.V.plans.length} étapes.`, null, null, 3000);
    }
    /* La place prise à gauche (la carte) et à droite (les terminaux) : la scène se centre entre les deux. */
    /* (entre a et b, en pixels depuis le haut : seulement ce qui occupe vraiment cette bande-là) */
    marges(a, b) {
      if (this.disp === 'portrait') return null; const t = !this.terms.hidden && this.terms.parentNode === this.e ? this.terms : null, h0 = this.e.getBoundingClientRect().top;
      const dans = x => { if (a === undefined) return true; const r = x.getBoundingClientRect(); return r.bottom - h0 > a && r.top - h0 < b; };
      return [dans(this.carte) ? this.carte.offsetWidth + 26 : 0, t && dans(t) ? t.offsetWidth + 24 : 0];
    }
    terminal(q, titre, sous, note) {
      const T = { q, rendu: -2 }; T.pre = el('pre', { class: 'v3-term-p' });
      T.h = el('button', { type: 'button', class: 'v3-term-h', 'aria-expanded': 'true', onclick: () => this.plier(T, !T.e.classList.contains('plie')) }, el('b', {}, titre), el('span', {}, sous));
      T.e = el('section', { class: 'v3-term ' + q, 'aria-label': titre }, T.h, note ? el('p', { class: 'v3-term-n' }, note) : null, T.pre); return T;
    }
    plier(T, oui) { T.e.classList.toggle('plie', oui); T.h.setAttribute('aria-expanded', String(!oui)); if (!oui) T.pre.scrollTop = T.pre.scrollHeight; }
    basculerTerms() { this.vTerm = !this.vTerm; this.terms.hidden = !this.vTerm; this.bTerm.setAttribute('aria-pressed', String(this.vTerm)); if (RX.prefs) RX.prefs.set('v3-terms', this.vTerm); if (this.s && this.s.taille) this.s.taille(); }
    /* Un terminal au plan i : les lignes déjà affichées ; celles de ce plan-ci en surbrillance. */
    majTerm(T, L, i, neuf, tete, pied) {
      if (!T || T.rendu === i) return; T.rendu = i;
      RX.mettre(T.pre, tete, L.filter(l => l.n <= i).map(l => l.txt.trim() ? el('span', { class: 'v3-l' + (neuf(l) ? ' neuf' : ''), role: 'button', tabindex: '0', title: 'Pourquoi cette ligne ?', onclick: () => this.montrerLigne(l, T), onkeydown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); this.montrerLigne(l, T); } } }, l.txt) : l.txt), pied);
      T.pre.scrollTop = T.pre.scrollHeight;
    }
    /* « Pourquoi cette ligne ? » (labo/pourquoi.js), sans les boutons qui renvoient au lecteur du labo. */
    expliquer(l) {
      const texte = String(l.txt).replace(/\n$/, ''); if (!texte.trim() || !l.ex || !RX.pourquoi) return null; let d = null;
      try { if (RX.pourquoi.sait(l.ex, texte, this.sim)) d = RX.pourquoi(l.ex, { sim: this.sim }, texte); } catch (e) { d = null; }
      if (!d) return null; d.querySelectorAll('.pq-b').forEach(x => { if (x.querySelector('button')) x.remove(); }); d.querySelectorAll('.pq-p').forEach(x => { if (/Pas à pas/.test(x.textContent)) x.textContent = x.textContent.replace(/ ?Le Pas à pas le dessine à la fin de la commande\./, ''); });
      return d;
    }
    montrerLigne(l, T) {
      clearTimeout(this.minut); if (this.disp !== 'large') { this.onglet('x'); if (this.reduit) this.replier(false); } const d = this.expliquer(l), qui = T.q === 'src' ? `le terminal de ${this.nomS}` : this.capture ? `la capture chez ${this.nomD}` : `le terminal de ${this.nomD}`;
      RX.mettre(this.lig, el('div', { class: 'v3-lig-h' }, el('b', {}, `Une ligne dans ${qui}`), el('button', { type: 'button', class: 'v3-lig-x', 'aria-label': 'Fermer l\'explication', onclick: () => { this.lig.hidden = true; } }, '✕')),
        d || el('pre', { class: 'v3-tty' }, l.txt), d ? null : el('p', { class: 'v3-def' }, 'Pas d\'explication détaillée pour cette ligne-là.'),
        l.n !== this.i ? el('button', { type: 'button', class: 'btn petit', onclick: () => this.aller(l.n) }, `Revoir le moment où elle s'affiche (plan ${l.n + 1})`) : el('p', { class: 'v3-lig-ici' }, 'Elle s\'affiche à ce plan-ci.'));
      this.lig.hidden = false; this.carte.scrollTop = 0;
    }
    panne(raison) { if (this.mode !== '3d') return; setTimeout(() => { this.monter('2d'); if (RX.avis) RX.avis(raison === 'perdu' ? 'La carte graphique a lâché la 3D : la suite du voyage passe en vue simple.' : 'Cet appareil peine avec la 3D : la suite passe en vue simple. Le bouton « Vue 3D », en haut, la remet.', null, null, 6000); }, 0); }
    aller(i) {
      const P = this.V.plans; if (i < 0 || i >= P.length) return; const prec = this.i !== i ? P[this.i] : null; this.i = i; this.lance = true; const p = P[i], n = this.sim.noeuds.get(p.node);
      clearTimeout(this.minut); this.lig.hidden = true; const fin = i === P.length - 1, inv = this.o.invite || '$ ';
      /* Une ligne qui s'affiche mérite qu'on s'y arrête, même sur un plan déjà vu. */
      const avant = this.iPrec !== undefined && this.iPrec < i ? this.iPrec : i - 1, neuf = l => l.n > avant && l.n <= i; this.iPrec = i;
      const nS = this.lS.filter(l => neuf(l) && l.txt.trim()), nD = this.lD.filter(l => neuf(l) && l.txt.trim());
      const vite = !this.ess && !p.nouveau && !this.tout && !nS.length, duree = vite ? 650 : 1500;
      this.majTerm(this.tS, this.lS, i, neuf, [el('span', { class: 'v3-inv' }, inv), this.V.cmd + '\n'], fin ? (this.champ ? null : [el('span', { class: 'v3-inv' }, inv), el('span', { class: 'v3-curseur', 'aria-hidden': 'true' }, '▍')]) : el('span', { class: 'v3-curseur', 'aria-hidden': 'true' }, '▍'));
      if (this.tD) { this.majTerm(this.tD, this.lD, i, neuf, null, null); if (nD.length && this.disp !== 'large' && !nS.length && !this.ongT) { this.plier(this.tD, false); this.plier(this.tS, true); } else if (nS.length && this.disp !== 'large') { this.plier(this.tS, false); this.plier(this.tD, true); } }
      if (this.s) { this.s.jouer(p, prec, duree); if (this.s.ecranTexte) this.s.ecranTexte(this.lS.filter(l => l.n <= i).map(l => l.txt).join('')); }
      const L = p.vue && p.vue.L, ph = (p.phase && this.V.phases.find(x => x.k === p.phase)) || this.V.phases.filter(x => x.plan <= i).pop();
      const pos = this.liste ? this.liste.indexOf(i) : -1, nb = pos >= 0 ? this.liste.length : P.length, rang = pos >= 0 ? pos + 1 : i + 1;
      this.barre.firstChild.style.width = (rang / nb * 100).toFixed(1) + '%';
      const dt = (p.t || 0) - (P[0].t || 0);
      RX.mettre(this.ou, el('span', {}, `${rang} / ${nb}`), pos >= 0 ? el('span', { class: 'v3-mode-e' }, 'l\'essentiel') : null, n ? el('span', {}, n.nom) : null, L && p.vue.type !== 'cable' ? el('span', { class: 'pastille', style: { '--c': `var(--c${L})` } }, `${L} · ${NOMS[L]}`) : p.vue && p.vue.type === 'cable' ? el('span', { class: 'pastille', style: { '--c': 'var(--c1)' } }, p.vue.sup === 'wifi' ? 'dans l\'air' : p.vue.sup === 'fibre' ? 'dans la fibre' : 'sur le câble') : null, dt > 0 ? el('span', { class: 'v3-chrono', title: 'Le temps réel écoulé depuis Entrée, dans le réseau simulé' }, '⏱ ' + RX.voyage.ms(dt)) : null, !p.nouveau ? el('span', { class: 'v3-deja' }, 'déjà vu, en accéléré') : null);
      /* Le trajet, autour de la machine où l'on est. */
      const k = this.tjDe[i], a = Math.max(0, k - 3), b = Math.min(this.tj.length, k + 4), nomDe = id => (this.sim.noeuds.get(id) || {}).nom || id;
      RX.mettre(this.trajet, a > 0 ? el('span', { class: 'v3-tj-p' }, '…') : null, this.tj.slice(a, b).map((id, j) => [j ? el('span', { class: 'v3-tj-f', 'aria-hidden': 'true' }, '›') : null, el('span', { class: a + j === k ? 'ici' : a + j < k ? 'fait' : '' }, nomDe(id))]), b < this.tj.length ? el('span', { class: 'v3-tj-p' }, '…') : null);
      this.titre.textContent = p.titre || '';
      const plus = [];
      if (p.champs && p.champs.length) plus.push(el('details', { class: 'v3-ch' }, el('summary', {}, 'Ce qu\'il y a dedans, champ par champ'), p.champs.map(c => el('div', { class: 'v3-cc', style: { '--c': `var(--c${c.L})` } }, el('b', {}, c.titre), el('dl', {}, c.champs.map(([a, b]) => [el('dt', {}, a), el('dd', {}, b)]))))));
      if (p.table && this.mode === '2d' && this.w < 700) plus.push(el('p', { class: 'v3-tb' }, p.table.titre + ' : ' + p.table.lignes.map(l => l.v.join(' · ') + (l.oui ? ' ←' : '')).join(' ; ')));
      if (nS.length) { const der = Math.max(...nS.map(l => l.n)), ex = nS.filter(l => l.n === der).slice(0, 2).map(l => this.expliquer(l)).filter(Boolean); plus.unshift(el('div', { class: 'v3-ecr' }, el('p', { class: 'v3-ecr-t' }, nS.length > 1 ? `${nS.length} lignes s'affichent dans le terminal de ${this.nomS}` : `Une ligne s'affiche dans le terminal de ${this.nomS}`), ex.length ? ex : el('pre', { class: 'v3-tty' }, nS.map(l => l.txt).join('')), nS.length > 2 || !ex.length ? el('p', { class: 'v3-ecr-n' }, 'Touchez une ligne du terminal pour la faire expliquer.') : null)); }
      if (nD.length) plus.push(el('details', { class: 'v3-ex v3-ecr-d' }, el('summary', {}, this.capture ? `Chez ${this.nomD}, tcpdump note ${nD.length > 1 ? 'ces lignes' : 'cette ligne'}` : `Le terminal de ${this.nomD} affiche ${nD.length > 1 ? 'ces lignes' : 'cette ligne'}`), nD.map(l => this.expliquer(l) || el('pre', { class: 'v3-tty' }, l.txt))));
      if (p.tty && !this.vTerm) plus.push(el('pre', { class: 'v3-tty' }, p.tty));
      if (p.plus) plus.push(el('details', { class: 'v3-ex', open: this.x }, el('summary', {}, 'Pour les curieux'), el('p', {}, p.plus)));
      if (i === P.length - 1 && this.V.bilan && this.V.bilan.trames) { const B = this.V.bilan; plus.push(el('div', { class: 'v3-bilan' }, el('b', {}, 'Votre voyage'), el('ul', {}, el('li', {}, el('strong', {}, String(B.machines)), ` machine${B.machines > 1 ? 's' : ''}`), el('li', {}, el('strong', {}, String(B.trames)), ` passage${B.trames > 1 ? 's' : ''} sur un support`), el('li', {}, el('strong', {}, RX.voyage.ms(B.duree)), ' en vrai')), el('button', { type: 'button', class: 'btn petit', onclick: () => this.aller(0) }, '↺ Revoir depuis le début'))); }
      if (i === P.length - 1 && this.champ) plus.push(el('div', { class: 'v3-encore' }, el('p', {}, `À vous : tapez une autre commande dans le terminal de ${this.nomS}, et suivez-la à son tour.`), el('button', { type: 'button', class: 'btn petit', onclick: () => this.versChamp() }, 'Taper une commande')));
      /* Au départ d'un voyage un peu long : on signale le mode l'essentiel (ou on dit qu'il est en marche). */
      const E = this.V.essentiel, bandeau = i === 0 && E && P.length > 30 && E.length < P.length ? el('div', { class: 'v3-ess' },
        el('p', {}, this.ess ? `Ce voyage compte ${P.length} étapes. Vous suivez l'essentiel : ${E.length} moments clés, dont chaque ligne qui s'affiche à l'écran.` : `Ce voyage compte ${P.length} étapes. Pour aller droit aux moments clés, passez en mode « l'essentiel » : ${E.length} étapes, dont chaque ligne qui s'affiche à l'écran.`),
        el('button', { type: 'button', class: 'btn petit', onclick: () => this.basculerEss() }, this.ess ? 'Voir tout le voyage' : 'Voir l\'essentiel')) : null;
      RX.mettre(this.texte, bandeau, p.texte ? this.phrase(p.texte) : null, plus);
      this.phases.querySelectorAll('li').forEach((li, k2) => li.classList.toggle('ici', this.V.phases[k2] === ph));
      const lip = this.phases.querySelector('.ici'); if (lip && lip.scrollIntoView) lip.scrollIntoView({ block: 'nearest', inline: 'center' });
      this.bPrec.disabled = this.precedentDe(i) < 0; this.bAuto.disabled = i === P.length - 1 && !this.auto; this.bSuite.textContent = i === P.length - 1 ? 'Terminer ✓' : 'Continuer ▶';
      this.carte.classList.toggle('vite', vite);
      /* Téléphone : l'onglet « Terminal » signale les lignes qui viennent de s'afficher ; la scène suit la hauteur du panneau. */
      if (this.disp !== 'large') { if (nS.length && !this.ongT) { this.nT.textContent = '+' + nS.length; this.nT.hidden = false; } this.recadrer(); }
      if (i < P.length - 1 && (vite || this.auto)) this.minut = setTimeout(() => this.aller(this.suivantDe(this.i)), vite ? (this.auto ? 900 : 1100) : Math.min(14000, 2600 + (p.texte || '').length * 38));
    }
    get w() { return this.e.clientWidth; }
    /* Le commentaire, avec les mots du glossaire qu'on peut toucher pour avoir leur définition (une fois par voyage). */
    phrase(t) {
      const out = el('p', {}), def = el('p', { class: 'v3-def', hidden: true }); let reste = t, n = 0;
      while (reste && n < 3) {
        let best = null; for (const m of mots()) { if (this.motsVus.has(m.t)) continue; const r = m.re.exec(reste); if (r && (!best || r.index + r[1].length < best.i || r.index + r[1].length === best.i && r[2].length > best.l)) best = { i: r.index + r[1].length, l: r[2].length, m, mot: r[2] }; }
        if (!best) break; this.motsVus.add(best.m.t); n++;
        out.append(reste.slice(0, best.i)); const m = best.m;
        out.append(el('button', { type: 'button', class: 'v3-mot', title: 'Qu\'est-ce que c\'est ?', onclick: ev => { const b = ev.currentTarget, ouvert = !def.hidden && def.dataset.m === m.t; def.hidden = ouvert; def.dataset.m = m.t; RX.mettre(def, el('b', {}, m.t), ' : ', m.d); this.texte.querySelectorAll('.v3-mot').forEach(x => x.setAttribute('aria-expanded', 'false')); b.setAttribute('aria-expanded', String(!ouvert)); clearTimeout(this.minut); } }, best.mot));
        reste = reste.slice(best.i + best.l);
      }
      out.append(reste); return [out, def];
    }
    suivant() { if (this.i >= this.V.plans.length - 1) { this.fermer(); return; } this.aller(this.suivantDe(this.i)); }
    basculer() { this.auto = !this.auto; this.bAuto.setAttribute('aria-pressed', String(this.auto)); this.majAuto(); if (this.auto) this.aller(this.i); else clearTimeout(this.minut); }
    /* (garde : un autre voyage prend la place, le labo reste en pause) */
    fermer(garde) { clearTimeout(this.minut); this.fermerMenu(); document.documentElement.classList.remove('v3-compact'); removeEventListener('resize', this.placer); if (RX.voyageOuvert === this) RX.voyageOuvert = null; if (this.s) this.s.detruire(); this.e.remove(); if (garde) return; document.documentElement.classList.remove('fige'); if (this.avant && this.avant.focus) this.avant.focus(); if (this.o.surFin) this.o.surFin(); }
    versChamp() { if (!this.champ) return; clearTimeout(this.minut); if (this.disp !== 'large') this.onglet('t'); else if (!this.vTerm) this.basculerTerms(); if (this.disp !== 'large') { this.plier(this.tS, false); if (this.tD) this.plier(this.tD, true); } this.champ.focus(); this.champ.scrollIntoView({ block: 'nearest' }); }
    /* Le champ du terminal : Entrée lance, ↑ ↓ l'historique, Tab complète, Échap rend la main au voyage. */
    touche(ev) {
      const c = this.champ, H = (this.sh && this.sh.hist) || []; ev.stopPropagation();
      if (ev.key === 'Enter') { ev.preventDefault(); this.relancer(c.value); }
      else if (ev.key === 'Escape') { ev.preventDefault(); c.blur(); this.bSuite.focus(); }
      else if ((ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && H.length) { ev.preventDefault(); if (this.hi < 0) this.brouillon = c.value; this.hi = ev.key === 'ArrowUp' ? (this.hi < 0 ? H.length - 1 : Math.max(0, this.hi - 1)) : (this.hi < 0 ? -1 : this.hi + 1); if (this.hi >= H.length) this.hi = -1; c.value = this.hi < 0 ? this.brouillon || '' : H[this.hi]; }
      else if (ev.key === 'Tab' && !ev.shiftKey && c.value && this.sh && this.sh.completer) {
        ev.preventDefault(); let r; try { r = this.sh.completer(c.value.slice(0, c.selectionStart)); } catch (e) { return; } const { debut, choix } = r; if (!choix || !choix.length) return;
        let q = choix[0]; for (const x of choix) while (!x.startsWith(q)) q = q.slice(0, -1); if (choix.length === 1 && !/[/\\]$/.test(q)) q += ' ';
        if (q.length > debut.length) { const st = c.selectionStart, a = c.value.slice(0, st - debut.length) + q; c.value = a + c.value.slice(st); c.setSelectionRange(a.length, a.length); }
      }
    }
    relancer(v) {
      const cmd = String(v || '').trim(); if (!cmd || this.calcul || !this.o.lancer) return;
      if (/^(sudo\s+)?(nano|vim?|edit)\b/.test(cmd)) { if (RX.avis) RX.avis(`« ${cmd.split(/\s+/)[0] === 'sudo' ? cmd.split(/\s+/)[1] : cmd.split(/\s+/)[0]} » occupe tout l'écran : lancez-le dans le terminal du salon.`, null, null, 6000); return; }
      this.calcul = true; clearTimeout(this.minut); this.champ.readOnly = true; this.ligneC.classList.add('calcule');
      setTimeout(() => {
        let r; try { r = this.o.lancer(cmd); } catch (e) { console.error(e); r = { err: 'Cette commande n\'a pas pu être suivie.' }; }
        if (!r || r.err || !r.V || !r.V.plans.length) { this.calcul = false; this.champ.readOnly = false; this.ligneC.classList.remove('calcule'); this.champ.value = ''; this.champ.focus(); if (RX.avis) RX.avis((r && r.err) || 'Rien à suivre pour cette commande.', null, null, 6000); return; }
        const avant = this.avant; this.fermer(true);
        const n = new RX.Voyage3D(this.sim, r.V, Object.assign({}, this.o, { invite: r.invite || this.o.invite, mode: this.mode })); n.avant = avant;
        if (r.arrete && RX.avis) RX.avis(r.arrete === 'long' ? `« ${cmd} » ne s'arrête pas tout seul : il a été arrêté comme avec Ctrl+C au bout de 10 secondes.` : `« ${cmd} » attendait que vous tapiez quelque chose : il a été arrêté comme avec Ctrl+C. Pour dialoguer avec un programme, utilisez le terminal du salon.`, null, null, 8000);
      }, 30);
    }
  };

  /* Le voyage d'une commande du labo : on calcule (sans l'animer) la suite qui manque, jusqu'à la nouvelle invite. */
  const BORNE = 10000;
  function preparer(labo, quelle, borne) {
    const sim = labo.sim, j = sim.journal, b0 = j.length ? j[0].i : 0; let d = -1;
    if (quelle !== undefined && j[quelle - b0] && j[quelle - b0].k === 'cmd') d = quelle;
    else for (let k = j.length - 1; k >= 0; k--) if (j[k].k === 'cmd') { d = j[k].i; break; }
    if (d < 0) return null; const c = j[d - b0], t0 = sim.now; let g = 0, arrete = null;
    const fini = () => j.some(x => x.i > d && x.k === 'tty' && x.term === c.term && x.invite), calcule = lim => { while (!fini() && sim.occupe() && g++ < 40000 && sim.ji - d < 9000 && !(lim && sim.now - t0 >= lim)) sim.pas(); };
    calcule(borne);
    /* Depuis la 3D : une commande sans fin (ping) ou qui attend une saisie (python3) est arrêtée comme avec Ctrl+C. */
    if (borne && !fini()) { const T = termDe(labo, c.term); if (T && T.t.interrompre) { arrete = sim.now - t0 >= borne ? 'long' : 'attend'; T.t.interrompre(); g = 0; calcule(0); } }
    const V = RX.voyage.construire(sim, d, { expert: !!labo.expert });
    return V ? { V, c, arrete } : { err: 'Cette commande a déclenché trop d\'événements : son début n\'est plus dans la mémoire du simulateur. Relancez-la pour la suivre en 3D.' };
  }
  const termDe = (labo, term) => (labo.terms || []).find(x => x.t && x.t.sh && x.t.sh.id === term);
  const inviteDe = T => { try { return T && T.t.sh.invite ? T.t.sh.invite() : null; } catch (e) { return null; } };
  /* Une commande tapée dans la fenêtre 3D part dans le vrai terminal du labo (les TP la voient), puis on suit son voyage. */
  function lancerLabo(labo, term, cmd) {
    const T = termDe(labo, term), L = labo.lect; if (!T || labo.mort) return { err: 'Ce terminal n\'est plus ouvert.' };
    if (L.rattraper) L.rattraper();
    if (T.t.occupe) return { err: `Le terminal de ${T.t.n.nom} attend encore la fin de la commande précédente. Terminez-la dans le salon (Ctrl+C), puis revenez.` };
    const sim = labo.sim, j0 = sim.ji; T.t.lancer(cmd);
    const j = sim.journal; let d = -1; for (let k = j.length - 1; k >= 0 && j[k].i >= j0; k--) if (j[k].k === 'cmd' && j[k].term === term) d = j[k].i;
    if (d < 0) { if (L.rattraper) L.rattraper(); return { err: 'Rien à suivre pour cette commande.' }; }
    const r = preparer(labo, d, BORNE); if (L.rattraper) L.rattraper(); if (r) r.invite = inviteDe(T); return r;
  }
  /* Hors labo (la démonstration de l'accueil) : la commande tourne sur le shell donné. */
  RX.lancerPourVoyage = function (sim, id, sh, cmd) {
    const j0 = sim.ji, o = { tty: true, sh, max: BORNE }, t0 = sim.now; RX.executer(sim, id, cmd, o);
    const j = sim.journal; let d = -1; for (let k = j.length - 1; k >= 0 && j[k].i >= j0; k--) if (j[k].k === 'cmd') d = j[k].i;
    if (d < 0) return { err: 'Rien à suivre pour cette commande.' };
    const V = RX.voyage.construire(sim, d, {}); return V ? { V, invite: sh.invite(), arrete: o.arrete ? (sim.now - t0 >= BORNE ? 'long' : 'attend') : null } : { err: 'Cette commande n\'a pas pu être suivie.' };
  };
  /* Ouvrir le voyage de la dernière commande d'un labo. */
  RX.ouvrirVoyage = function (labo, quelle) {
    const r = preparer(labo, quelle); if (!r) return false; if (r.err) { if (RX.avis) RX.avis(r.err, null, null, 6000); return false; }
    const L = labo.lect, joue = !L.pause; if (joue) L.basculer();
    const T = termDe(labo, r.c.term), term = r.c.term;
    new RX.Voyage3D(labo.sim, r.V, { expert: !!labo.expert, invite: inviteDe(T), sh: T ? T.t.sh : null, lancer: T ? cmd => lancerLabo(labo, term, cmd) : null, surFin: () => { if (joue && L.pause && !labo.mort) L.basculer(); } }); return true;
  };
})();

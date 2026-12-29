/* Le Pas à pas : une commande racontée en images, étape par étape.
   En haut, le chemin avec les appareils dessinés et l'enveloppe qui voyage sur les câbles ;
   au milieu, l'intérieur de l'appareil (ses couches) et le paquet en poupées russes : chaque couche ajoute
   (à l'envoi) ou retire (à l'arrivée) son enveloppe ; en bas, ce qui se passe. Les boutons pour avancer restent en haut, immobiles.
   À la fin, la ligne qui s'affiche dans le terminal, reliée aux champs du paquet d'où elle vient. */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el, C = RX.chemins, sv = (t, a, ...c) => el('svg:' + t, a, ...c);
  const PASSIFS = new Set(['recue', 'ignore', 'arpmaj', 'jete']), CHAMPS = [[/bytes|octets/, 'Données'], [/^from|^From|^de /i, 'De'], [/seq/, 'Message'], [/ttl/i, 'TTL']], FINS = /^(ping-rep|ping-err|trace|enetunreach)$/, NOMS = { 7: 'Application', 4: 'Transport', 3: 'Réseau', 2: 'Liaison', 1: 'Physique' }, SILENCE = new Set(['tty', 'cmd']);

  /* ---------- Les appareils, dessinés (boîte 100 × 70) ---------- */
  const DESSINS = {
    pc: () => [sv('rect', { x: 18, y: 4, width: 64, height: 42, rx: 4, class: 'ap-corps' }), sv('rect', { x: 23, y: 9, width: 54, height: 32, rx: 2, class: 'ap-ecran' }), sv('text', { x: 28, y: 29, class: 'ap-invite' }, '>_'), sv('path', { d: 'M44 46v8h12v-8M36 56h28', class: 'ap-trait' }), sv('rect', { x: 26, y: 60, width: 48, height: 7, rx: 2, class: 'ap-corps' })],
    serveur: () => [0, 1].map(k => sv('g', { transform: `translate(${k ? 52 : 26} ${k ? 6 : 0})` }, sv('rect', { x: 0, y: 2, width: 24, height: 64, rx: 3, class: 'ap-corps' }), [12, 26, 40].map(y => sv('rect', { x: 4, y, width: 16, height: 8, rx: 1, class: 'ap-baie' })), sv('circle', { cx: 12, cy: 58, r: 2.2, class: 'ap-led' }))),
    routeur: () => [sv('path', { d: 'M30 34L24 8M70 34l6-26', class: 'ap-trait' }), sv('circle', { cx: 24, cy: 7, r: 2.5, class: 'ap-led' }), sv('circle', { cx: 76, cy: 7, r: 2.5, class: 'ap-led' }), sv('rect', { x: 12, y: 34, width: 76, height: 26, rx: 6, class: 'ap-corps' }), sv('path', { d: 'M36 44h12l-3-3M48 44l-3 3M64 51H52l3-3M52 51l3 3', class: 'ap-fleche' }), [20, 26].map(x => sv('circle', { cx: x, cy: 47, r: 1.8, class: 'ap-led' }))],
    switch: () => [sv('rect', { x: 4, y: 26, width: 92, height: 22, rx: 3, class: 'ap-corps' }), [0, 1, 2, 3, 4, 5, 6, 7].map(i => sv('rect', { x: 12 + i * 10, y: 33, width: 7, height: 6, rx: 1, class: 'ap-prise' })), [0, 1, 2, 3, 4, 5, 6, 7].map(i => sv('circle', { cx: 15.5 + i * 10, cy: 43, r: 1.2, class: 'ap-led' }))],
    hub: () => [sv('rect', { x: 10, y: 26, width: 80, height: 22, rx: 3, class: 'ap-corps' }), [0, 1, 2, 3, 4].map(i => sv('rect', { x: 18 + i * 13, y: 33, width: 8, height: 7, rx: 1, class: 'ap-prise' })), sv('text', { x: 50, y: 60, class: 'ap-mot' }, 'HUB')],
    box: () => [sv('rect', { x: 16, y: 30, width: 68, height: 30, rx: 10, class: 'ap-corps' }), sv('path', { d: 'M38 22a17 17 0 0 1 24 0M43 27a9 9 0 0 1 14 0', class: 'ap-trait' }), [36, 46, 56, 66].map(x => sv('circle', { cx: x, cy: 46, r: 2, class: 'ap-led' }))],
    tel: () => [sv('rect', { x: 36, y: 4, width: 28, height: 60, rx: 5, class: 'ap-corps' }), sv('rect', { x: 39, y: 10, width: 22, height: 44, rx: 1.5, class: 'ap-ecran' }), sv('circle', { cx: 50, cy: 59, r: 1.8, class: 'ap-led' })],
  };
  const genre = n => n.icone && DESSINS[n.icone] ? n.icone : DESSINS[n.type] ? n.type : n.routeur ? 'routeur' : 'pc';
  const dessin = (n, l = 100, cl = '') => sv('svg', { viewBox: '0 0 100 70', width: l, height: l * .7, class: 'ap ' + cl, 'aria-hidden': 'true' }, DESSINS[genre(n)]());
  const ipDe = n => { if (!n.ifs) return ''; for (const f of n.ifs.values()) for (const a of f.addrs || []) if (a.ip && !a.ip.startsWith('127.') && a.ip !== '::1' && !a.ip.startsWith('fe80')) return a.ip; return ''; };

  /* Qui porte cette adresse ? (pour écrire « 192.168.0.254 (Routeur 1) ») */
  const nomMac = (sim, m) => { if (m === RX.mac.BCAST) return 'tout le monde'; for (const n of sim.noeuds.values()) if (n.ifs) for (const f of n.ifs.values()) if (f.mac === m) return n.nom; return ''; };
  const nomIP = (sim, ip) => { const id = C.proprietaire(sim, ip), n = id && sim.noeuds.get(id); return n && n.nom !== ip ? n.nom : ''; };
  const qui = (v, n) => [el('code', {}, v), n ? el('small', {}, ' ' + n) : null];

  /* ---------- Le paquet en poupées russes ---------- */
  const boite = (L, titre, lignes, o = {}) => el('div', { class: 'pq-b' + (o.cl ? ' ' + o.cl : ''), style: { '--c': `var(--c${L})` } }, el('div', { class: 'pq-bt' }, el('b', {}, titre), o.note ? el('span', { class: 'pq-note' }, o.note) : null), lignes.length ? el('div', { class: 'pq-bc' }, lignes.map(x => el('div', { class: 'pq-champ' + (x[2] ? ' change' : '') }, el('span', {}, x[0]), el('span', {}, x[1])))) : null, o.dedans || null);
  const ch = (a, b, avant) => [a, avant != null && avant !== b ? [el('s', {}, String(avant)), ' → ', b] : b, avant != null && avant !== b];

  function poupees(sim, b, avant, L, n, ouvre) {
    const p = RX.codec.lire(b), q = avant ? RX.codec.lire(avant) : null, ferme = k => n.type === 'switch' && k > 2 ? 'ferme' : '';
    let c = null;
    /* de l'intérieur vers l'extérieur */
    if (p.arp) c = boite(3, p.arp.op === 1 ? 'ARP : une question' : 'ARP : une réponse', p.arp.op === 1 ? [['Question', [`Qui a l'adresse `, el('code', {}, p.arp.tpa), ' ?']], ['Répondre à', qui(`${p.arp.spa} (${p.arp.sha})`, nomIP(sim, p.arp.spa))]] : [['Réponse', [el('code', {}, p.arp.spa), ' est la carte ', el('code', {}, p.arp.sha)]]], { cl: ferme(3) });
    else if (p.ip) {
      const a = RX.codec.appli(p); let inner = null;
      if (p.icmp) { const i = p.icmp, nomI = RX.codec.nomICMP(i, p.ip.v === 6); const ping = i.type === 8 || i.type === 128 ? `« tu es là ? » n° ${i.seq}` : i.type === 0 || i.type === 129 ? `« oui, je suis là ! » n° ${i.seq}` : nomI; inner = boite(3, 'ICMP', [['Message', ping], ['Données', `${p.data ? p.data.length : 0} octets`]], { cl: 'icmp ' + ferme(3) }); }
      else {
        const d = p.data && p.data.length ? boite(7, a && a.k !== 'data' && a.k !== 'texte' ? a.k.toUpperCase() : 'Données', [['Contenu', a && a.k === 'http' ? a.m.split('\r\n')[0] : a && a.k === 'dns' ? RX.codec.resume(p).replace('DNS : ', '') : a && a.k === 'texte' ? a.m.slice(0, 60).replace(/\s+/g, ' ') : `${p.data.length} octets`]], { cl: ferme(7) }) : null;
        const l = p.tcp || p.udp, m = q && (q.tcp || q.udp); inner = l ? boite(4, p.tcp ? 'TCP' : 'UDP', [ch('Port source', l.sport, m && m.sport), ch('Port destination', l.dport, m && m.dport), p.tcp ? ['Drapeaux', RX.codec.nomFlags(p.tcp.flags)] : null].filter(Boolean), { dedans: d, cl: ferme(4) }) : d;
        if (L > 4 && d) return { c: d, couches: [7] };
        if (L === 4) return { c: inner, couches: [4, 7] };
      }
      if (L >= 4 && p.icmp) return { c: inner, couches: [3] };
      c = boite(3, p.ip.v === 6 ? 'IPv6' : 'IP', [ch('De', p.ip.src, q && q.ip && q.ip.src), ch('Vers', p.ip.dst, q && q.ip && q.ip.dst), ch('TTL', p.ip.ttl, q && q.ip && q.ip.ttl)].map(x => [x[0], [x[1], nomIP(sim, typeof x[1] === 'string' ? x[1] : '') ? el('small', {}, ' ' + nomIP(sim, x[1])) : null], x[2]]), { dedans: inner, cl: ferme(3) });
    }
    if (L >= 3 || !p.eth) return { c, couches: [3] };
    const e = boite(2, 'Ethernet', [ch('De la carte', p.eth.src, q && q.eth && q.eth.src), ch('Vers la carte', p.eth.dst === RX.mac.BCAST ? 'ff:ff:ff:ff:ff:ff' : p.eth.dst, q && q.eth && (q.eth.dst === RX.mac.BCAST ? 'ff:ff:ff:ff:ff:ff' : q.eth.dst))].map(x => [x[0], [x[1], el('small', {}, ' ' + (nomMac(sim, typeof x[1] === 'string' ? x[1] === 'ff:ff:ff:ff:ff:ff' ? RX.mac.BCAST : x[1] : '') || ''))], x[2]]), { dedans: c, note: n.type === 'switch' ? 'le switch ne lit que cette enveloppe' : null });
    e.append(el('div', { class: 'pq-crc' }, 'CRC'));
    return { c: e, couches: [2, 3] };
  }
  /* Les grandes phases d'une commande, reconnues au contenu des paquets : une frise pour ne jamais se perdre. */
  const PHASES = { arp: 'Trouver la carte réseau (ARP)', ndp: 'Trouver la carte réseau (NDP)', dhcp: 'Obtenir une adresse (DHCP)', dns: 'Trouver l\'adresse IP du nom (DNS)', q: 'La question (ICMP)', r: 'La réponse (ICMP)', sonde: 'Les sondes de traceroute', ttl: 'Un routeur prévient : TTL à 0 (ICMP)', err: 'Un message d\'erreur (ICMP)', syn: 'Ouvrir la connexion (TCP)', tls: 'Mettre en place le chiffrement (TLS)', http: 'Demander et recevoir la page (HTTP)', ssh: 'Dialoguer en chiffré (SSH)', donnees: 'Échanger les données', fin: 'Fermer la connexion (TCP)' };
  function phase(b) {
    let p; try { p = RX.codec.lire(b); } catch (er) { return null; }
    if (p.arp) return 'arp'; if (!p.ip) return null;
    if (p.icmp) { const t = p.icmp.type; return t === 8 || t === 128 ? 'q' : t === 0 || t === 129 ? 'r' : t >= 133 && t <= 137 ? 'ndp' : t === 11 || t === 3 && p.ip.v === 6 ? 'ttl' : 'err'; }
    const a = RX.codec.appli(p); if (a && PHASES[a.k]) return a.k;
    if (p.tcp) { const f = p.tcp.flags, port = n => p.tcp.sport === n || p.tcp.dport === n; return f.includes('S') ? 'syn' : f.includes('F') || f.includes('R') ? 'fin' : p.data && p.data.length ? (port(22) ? 'ssh' : 'donnees') : null; }
    if (p.udp) return p.udp.dport >= 33434 && p.udp.dport < 33600 ? 'sonde' : 'donnees';
    return null;
  }
  const bits = b => Array.from(b.slice(0, 14), x => x.toString(2).padStart(8, '0')).join(' ');

  RX.VueFilm = class {
    constructor(lect, o = {}) { this.l = lect; this.o = o; this.phases = []; this.phJ = new Map(); this.phI = {}; this.vus = new Map(); this.ecrans = new Map(); this.scene = el('div', { class: 'fl-scene' });
      /* Les boutons sont posés une fois pour toutes, au-dessus de l'image : ils ne bougent pas et ne sont jamais recréés
         quand l'étape change (un clic commencé sur « Pause » arrive toujours). Dans le labo, sa propre barre en tient lieu. */
      const bt = (t, f, cl = '') => el('button', { type: 'button', class: 'btn ' + cl, onclick: () => { f(); this._majBoutons(); } }, t);
      this.bJ = o.boutons === false ? null : bt('⏸ Pause', () => this.l.basculer(), 'fort fl-jouer');
      this.e = el('div', { class: 'film' }, this.bJ ? el('div', { class: 'fl-nav fl-fixe', role: 'group', 'aria-label': 'Avancer dans les étapes' }, bt('◀ Précédente', () => this.l.reculer()), this.bJ, bt('Suivante ▶', () => this.l.avancer())) : null, this.scene); this.raz(); this._majBoutons(); }
    raz() { clearTimeout(this.minuteur); clearTimeout(this.minFin); this.ecrans = new Map(); this.recap = false; this.chemin = []; this.prec = null; this.cmd = null; this.scene.replaceChildren(el('div', { class: 'fl-vide' }, el('p', {}, el('b', {}, 'Tapez une commande, puis Entrée.')), el('p', {}, 'Vous la verrez se dérouler ici, étape par étape : chaque appareil traversé, chaque enveloppe ajoutée ou ouverte, jusqu\'à la réponse qui s\'affiche dans votre terminal.'))); }
    nettoyer() { } placer() { }

    /* Le chemin à dessiner : le plus long trajet connu de la commande, en partant de la machine où on l'a tapée. */
    _chemin(e) {
      const sim = this.l.sim; let best = C.duTrajet(this.l, e), t = sim.trajets.get(e.jid), g = 0;
      while (t && t.parent && g++ < 4) { const u = sim.trajets.get(t.parent); if (!u || !u.de) break; const d = C.duTrajet(this.l, { jid: u.id, i: e.i, node: u.de }); if (d.length > best.length) best = d; t = u; }
      if (this.chemin.length >= best.length && best.every(x => this.chemin.includes(x))) return;
      if (this.cmd && best.includes(this.cmd) && best[0] !== this.cmd) best = [...best].reverse();
      if (this.chemin.length && !best.includes(this.chemin[0]) && this.chemin.every(x => !best.includes(x))) { this.chemin = best; return; }
      this.chemin = best.length >= this.chemin.length ? best : this.chemin;
    }

    _bande(e, g, duree) {
      const sim = this.l.sim, P = this.chemin, N = P.length, W = Math.max(N * (N > 5 ? 118 : 150), 450), x = i => W / N * (i + .5), ici = P.indexOf(e.node);
      const s = sv('svg', { viewBox: `0 0 ${W} 132`, class: 'fl-bande', role: 'img', 'aria-label': 'Le chemin : ' + P.map(id => (sim.noeuds.get(id) || {}).nom).join(', ') });
      for (let i = 0; i + 1 < N; i++) s.append(sv('line', { x1: x(i) + 40, y1: 52, x2: x(i + 1) - 40, y2: 52, class: 'fl-cable' + (e.k === 'tx' && ((P[i] === e.node && g.evs.some(v => v.vers === P[i + 1])) || (P[i + 1] === e.node && g.evs.some(v => v.vers === P[i]))) ? ' actif' : '') }));
      P.forEach((id, i) => { const n = sim.noeuds.get(id); if (!n) return; const d = dessin(n, 80, id === e.node ? 'ici' : id === this.cmd ? 'moi' : ''); d.setAttribute('x', x(i) - 40); d.setAttribute('y', 18); s.append(d, sv('text', { x: x(i), y: 88, class: 'fl-nom' + (id === e.node ? ' ici' : '') }, n.nom), sv('text', { x: x(i), y: 104, class: 'fl-ip' }, n.nom === ipDe(n) ? '' : ipDe(n)), id === this.cmd ? sv('text', { x: x(i), y: 122, class: 'fl-moi' }, 'vous êtes ici') : null); });
      /* L'enveloppe : posée sur l'appareil, ou en route sur le câble. */
      const L = Math.max(2, Math.min(e.L, 7)), env = sv('g', { class: 'fl-env', style: { '--c': `var(--c${e.k === 'tx' ? 1 : e.L})` } }, sv('rect', { x: -15, y: -10, width: 30, height: 20, rx: 3 }), sv('path', { d: 'M-15 -10l15 11 15-11' }));
      if (ici >= 0) {
        const v = e.k === 'tx' ? g.evs.map(z => P.indexOf(z.vers)).find(k => k >= 0 && Math.abs(k - ici) === 1) : undefined;
        const g0 = sv('g', { transform: `translate(${x(ici)} 12)` }, env); s.append(g0);
        if (v !== undefined && v >= 0) { const dx = x(v) - x(ici), perdu = e.k === 'perdu'; env.style.setProperty('--dx', dx * (perdu ? .5 : 1) + 'px'); env.classList.add('va'); env.style.animationDuration = Math.max(300, (duree || 0) * .92) + 'ms'; if (!duree || RX.W && RX.W.calme()) env.style.transform = `translate(${dx}px, 40px)`; }
        if (e.k === 'perdu' || e.k === 'jete' || e.k === 'ignore') env.classList.add('mort');
      }
      return el('div', { class: 'fl-haut' }, s, ici < 0 ? el('p', { class: 'fl-acote' }, `À côté du chemin : ${(sim.noeuds.get(e.node) || {}).nom} reçoit aussi une copie.`) : this.cmd && !P.includes(this.cmd) ? el('p', { class: 'fl-acote' }, `Pendant ce temps, ${(sim.noeuds.get(this.cmd) || {}).nom} attend : ce voyage-ci se fait sans lui, pour préparer sa réponse.`) : null);
    }

    _frise() {
      if (!this.phases || !this.phases.length) return null;
      return el('ol', { class: 'fl-phases', 'aria-label': 'Les phases de la commande' }, this.phases.map((k, i) => el('li', { class: k === this.phase ? 'actif' : '', 'aria-current': k === this.phase ? 'step' : null }, el('b', {}, i + 1), ' ', PHASES[k])));
    }
    _machine(e) {
      const n = this.l.sim.noeuds.get(e.node); if (!n) return el('div');
      const fl = e.dir === 'down' ? '↓' : e.dir === 'up' ? '↑' : '●', verbe = (RX.VERBES || {})[e.k] || '';
      return el('div', { class: 'fl-machine' }, el('div', { class: 'fl-mt' }, dessin(n, 74, 'ici'), el('div', {}, el('b', {}, n.nom), el('small', {}, ipDe(n) !== n.nom ? ipDe(n) : ''))),
        el('div', { class: 'fl-etages' }, C.couchesDe(n).map(L => el('div', { class: 'fl-etage' + (L === e.L ? ' actif' : ''), style: { '--c': `var(--c${L})` } }, el('b', {}, L), el('span', {}, NOMS[L]), L === e.L ? el('i', { class: 'fl-fl' }, fl, verbe ? ' ' + verbe : '') : null))),
        n.type === 'switch' ? el('p', { class: 'fl-note' }, 'Un switch n\'a que deux couches : il lit les adresses MAC, jamais les adresses IP.') : n.type === 'hub' ? el('p', { class: 'fl-note' }, 'Un hub n\'a qu\'une couche : il répète le signal, sans rien lire.') : null);
    }

    _paquet(e, g) {
      const sim = this.l.sim, n = sim.noeuds.get(e.node) || {};
      if (e.k === 'cmd') return el('div', { class: 'fl-paquet' }, el('p', { class: 'fl-pt' }, 'Vous tapez la commande, puis Entrée'), el('div', { class: 'fl-clavier' }, el('code', {}, e.cmd || ''), el('kbd', {}, 'Entrée ⏎')), el('p', { class: 'fl-pe' }, 'Le système lance le programme demandé. Il travaille en couche 7 : pour l\'instant, rien n\'est encore parti sur le réseau.'));
      const b = this.l.octets(e);
      if (e.k === 'tx' || e.k === 'perdu' || e.L === 1) {
        const v = g.evs.map(z => (sim.noeuds.get(z.vers) || {}).nom).filter(Boolean);
        return el('div', { class: 'fl-paquet' }, el('p', { class: 'fl-pt' }, e.k === 'perdu' ? 'Le signal se perd' : `Sur le câble${v.length ? ' vers ' + v.join(', ') : ''} : des bits`), b ? el('div', { class: 'fl-bits' + (e.k === 'perdu' ? ' mort' : '') }, el('span', {}, bits(b) + ' …')) : null, b ? el('p', { class: 'fl-pe' }, `La carte réseau transforme les ${b.length} octets de la trame en ${b.length * 8} bits, envoyés un par un sous forme de signal. Le câble ne sait rien des adresses : il transporte, c'est tout.`) : null);
      }
      if (!b) return el('div', { class: 'fl-paquet' }, el('p', { class: 'fl-pt' }, `Couche ${e.L} : ${NOMS[e.L] || ''}`), e.k === 'icmp' && e.dir === 'down' ? boite(3, 'ICMP', [['Message', '« tu es là ? »'], ['Données', '56 octets']], { cl: 'neuf' }) : el('p', { class: 'fl-pe' }, e.x || ''));
      const avant = e.bytes ? this.l.octetsAvant(e) : null, r = poupees(sim, b, avant, e.L, n);
      /* Une enveloppe qui vient d'être ajoutée (descente) ou ouverte (montée) */
      const pr = this.prec && this.prec.node === e.node && this.prec.jid === e.jid ? this.prec : null; let titre = `Le paquet, vu par ${n.nom || ''}`;
      if (pr && e.dir === 'down' && e.L < pr.L && r.c) { r.c.classList.add('neuf'); titre = `${n.nom} ajoute une enveloppe : couche ${e.L}`; }
      if (pr && e.dir === 'up' && e.L > pr.L && r.c) { titre = `${n.nom} ouvre l'enveloppe de la couche ${pr.L}`; r.c.classList.add('sort'); }
      if (e.k === 'relaie') titre = `${n.nom} fait suivre le paquet : le TTL baisse de 1`;
      return el('div', { class: 'fl-paquet' }, el('p', { class: 'fl-pt' }, titre), r.c, this._table(e));
    }

    _table(e) {
      const T = RX.tables, sim = this.l.sim; if (!T) return null; let v = null, t = '';
      if (e.k === 'route' && e.table) { v = T.routes(e.table, e.cible); t = 'Ce que la machine consulte : sa table de routage'; }
      else if (e.voisins) { v = T.voisins(sim, e.voisins, e.cible); t = 'Ce que la machine consulte : son cache ARP'; }
      else if (['cam', 'commute', 'inonde'].includes(e.k) && e.table) { v = T.cam(sim, e.table, e.mac); t = 'Ce que le switch consulte : sa table des adresses MAC'; }
      else if (e.k === 'nat' && e.nat) { v = T.nat(e.nat.filter(x => x.nat).slice(-5)); t = 'La table de traduction (NAT)'; }
      return v ? el('div', { class: 'fl-table' }, el('p', { class: 'fl-pt' }, t), v) : null;
    }

    _legende(e) {
      const sim = this.l.sim, n = sim.noeuds.get(e.node), L = this.l, j = sim.journal, b = j.length ? j[0].i : 0; let k = 0;
      for (let i = Math.max(L.debut, b); i <= e.i; i++) { const x = j[i - b]; if (x && !SILENCE.has(x.k) && !(x.k === 'tx' && j[i - b - 1] && j[i - b - 1].k === 'tx' && j[i - b - 1].node === x.node && j[i - b - 1].t === x.t)) k++; }
      return el('div', { class: 'fl-bas' }, el('div', { class: 'fl-lg' }, el('p', { class: 'fl-num' }, e.k === 'cmd' ? 'Départ' : `Étape ${k}`, n ? ` · ${n.nom}` : '', e.L ? el('span', { class: 'pastille', style: { '--c': `var(--c${e.L})` } }, `${e.L} · ${NOMS[e.L] || ''}`) : null), el('p', { class: 'fl-s' }, e.s || ''), this.o.expert && this.o.expert() && e.x ? el('p', { class: 'fl-x' }, e.x) : null));
    }
    _majBoutons() { if (this.bJ) this.bJ.textContent = this.l.pause ? '▶ Lecture' : '⏸ Pause'; }

    montrer({ g, duree }) {
      const e = g.e; if (e.k === 'lien' || e.k === 'config') return; if (e.k !== 'cmd' && !e.jid) return;
      clearTimeout(this.minuteur); const lo = g.evs[0].i, hi = g.evs[g.evs.length - 1].i;
      /* Un écran de fin attaché à cette étape (au premier passage, ou quand on revoit le voyage) */
      let att = null; for (const [k, d] of this.ecrans) if (k >= lo && k <= hi) att = d; if (e.k === 'cmd' && e.i !== this.cmdI) { this.ecrans.clear(); this.cmdI = e.i; this.aLigne = false; this.recap = false; this.choix = null; att = null; }
      if (e.k === 'cmd') { this.phases = []; this.phJ = new Map(); this.phI = {}; this.vus = new Map(); this.phase = null; }
      else { const b = this.l.octets(e), k = (b && phase(b)) || this.phJ.get(e.jid) || this.phase; if (k) { this.phJ.set(e.jid, k); this.phase = k; if (!this.phases.includes(k)) { this.phases.push(k); this.phI[k] = e.i; } } if (e.k !== 'cmd' && this.vus) this.vus.set(e.node, this.vus.get(e.node) || !PASSIFS.has(e.k)); }
      if (this.recap && this.minFin && e.k !== 'cmd') this._finDans(); if (e.k === 'cmd') { clearTimeout(this.minFin); this.minFin = null; }
      if (e.k === 'cmd') { this.cmd = e.node; this.term = e.term; this.chemin = []; const v = C.voisins(this.l.sim, e.node)[0]; this.chemin = v ? [e.node, v[0]] : [e.node]; }
      else this._chemin(e);
      RX.mettre(this.scene, this._frise(), this._bande(e, g, duree), el('div', { class: 'fl-corps' }, this._machine(e), this._paquet(e, g)), this._legende(e)); this._majBoutons();
      this.prec = { node: e.node, L: e.L, jid: e.jid };
      /* La ligne du terminal attendait la fin du voyage : on la montre une fois cette étape vue, et on la laisse le temps d'être lue. */
      if (att) { if (this.l.vitesse === 3) this._ecran(att); else if (duree > 0) { this.minuteur = setTimeout(() => this._ecran(att), duree); this.l.retenue = 5000; } else this.scene.querySelector('.fl-bas').append(el('div', { class: 'fl-nav' }, el('button', { type: 'button', class: 'btn fort', onclick: () => this._ecran(att) }, 'Voir la ligne dans le terminal ▶'))); }
    }

    /* La ligne affichée dans le terminal, et d'où vient chacun de ses morceaux. */
    tty(d) {
      if (d.invite) { if (this.cmd && d.term === this.term) { this.recap = true; this._finDans(); } return; } /* le résultat attend que tout soit fini, fermeture de connexion comprise */
      const ex = d.ex; if (!ex || !RX.pourquoi || !FINS.test(ex.k) || !RX.pourquoi.sait(ex, d.txt, this.l.sim)) return; this.aLigne = true;
      /* Le paquet n'a pas encore fini de monter dans la machine à l'écran : on attend sa dernière étape. */
      const sim = this.l.sim, j = sim.journal, b = j.length ? j[0].i : 0, apres = j.slice(Math.max(0, d.i + 1 - b)).filter(z => z.t <= d.t && z.jid && !SILENCE.has(z.k)).pop(); /* ce qui se passe encore au même instant */
      if (apres) { this.ecrans.set(apres.i, d); return; } const gr = this.l.groupe; if (gr) this.ecrans.set(gr.evs[gr.evs.length - 1].i, d);
      if (this.l.vitesse === 3) this._ecran(d); else { clearTimeout(this.minuteur); this.minuteur = setTimeout(() => this._ecran(d), 600); }
    }
    /* Le réseau s'est tu : la commande et tout ce qu'elle a déclenché sont finis. */
    calme() { if (!this.recap) return; clearTimeout(this.minuteur); clearTimeout(this.minFin); if (this.l.vitesse === 3) this._resultat(); else this.minuteur = setTimeout(() => this._resultat(), 900); }
    /* Au cas où le réseau ne se tairait jamais (trafic de fond) : le résultat vient quand même, après un moment sans rien. */
    _finDans() { clearTimeout(this.minFin); this.minFin = setTimeout(() => this._resultat(), this.l.vitesse === 3 ? 400 : 4000); }
    /* traceroute : quel appareil du chemin a fait tomber la sonde, et lesquels l'ont laissée passer. */
    _trace(ex, r) {
      const sim = this.l.sim, P = this.chemin, N = P.length, qui = C.proprietaire(sim, r.ip), k = P.indexOf(qui); if (N < 2 || k < 0) return null;
      const W = Math.max(N * (N > 5 ? 118 : 150), 450), x = i => W / N * (i + .5), s = sv('svg', { viewBox: `0 0 ${W} 108`, class: 'fl-bande', role: 'img', 'aria-label': `La sonde de TTL ${ex.ttl} s'arrête à ${(sim.noeuds.get(qui) || {}).nom}` });
      for (let i = 0; i + 1 < N; i++) s.append(sv('line', { x1: x(i) + 40, y1: 62, x2: x(i + 1) - 40, y2: 62, class: 'fl-cable' + (i < k ? ' fait' : '') }));
      let ttl = ex.ttl;
      P.forEach((id, i) => { const n = sim.noeuds.get(id); if (!n) return; const d = dessin(n, 80, i === k ? 'ici' : i > k ? 'loin' : ''); d.setAttribute('x', x(i) - 40); d.setAttribute('y', 28); s.append(d, sv('text', { x: x(i), y: 98, class: 'fl-nom' + (i === k ? ' ici' : '') }, n.nom));
        let t = '';
        if (i === 0) t = `part avec TTL ${ttl}`;
        else if (genre(n) === 'routeur' && i < k) { ttl--; t = `TTL ${ttl + 1} → ${ttl}`; }
        else if (i === k) t = ex.fin ? 'destination : répond' : `TTL 1 → 0 : répond`;
        if (t) s.append(sv('text', { x: x(i), y: 16, class: 'fl-ttl' + (i === k ? ' ici' : '') }, t)); });
      return el('div', { class: 'fl-haut' }, s, el('p', { class: 'fl-pe' }, ex.fin ? `La sonde n° ${ex.ttl} a eu assez de TTL pour arriver au bout : c'est ${(sim.noeuds.get(qui) || {}).nom} qui répond, le voyage est fini.` : `Chaque routeur baisse le TTL de 1. Celui qui le fait tomber à 0 jette la sonde et prévient l'expéditeur : c'est sa réponse qui donne cette ligne.`));
    }
    /* Les lignes écrites par la commande, reconstituées depuis le journal (un morceau peut finir une ligne commencée avant). */
    _lignes() {
      const sim = this.l.sim, j = sim.journal, b = j.length ? j[0].i : 0, c = j[this.l.debut - b]; if (!c || c.k !== 'cmd') return [];
      const L = []; let cur = null;
      for (let i = this.l.debut - b + 1; i < j.length; i++) { const e = j[i]; if (e.k === 'cmd' && e.term === c.term) break; if (e.k !== 'tty' || e.term !== c.term) continue; if (e.invite) break;
        String(e.txt || '').replace(/\x1b\[[\d;]*[A-Za-z]/g, '').split('\n').forEach((p, k) => { if (k === 0 && cur) { if (!cur.t) { cur.ex = e.ex; cur.i = e.i; } cur.t += p; } else { cur = { t: p, ex: e.ex, i: e.i }; L.push(cur); } }); }
      while (L.length && !L[L.length - 1].t.trim()) L.pop(); return L;
    }
    /* Une ligne découpée en morceaux numérotés, à la couleur de leur couche. */
    _morceaux(texte, ex) {
      let x = null; try { x = RX.pourquoi.analyser(ex, this.l.sim, texte); } catch (er) { x = null; } if (!x) return null;
      const seg = [], M = []; let k = 0;
      x.M.forEach(([m, c], i) => { const r = m instanceof RegExp ? m.exec(texte) : (z => z < 0 ? null : { index: z, 0: m })(texte.indexOf(m)); if (r && r[0] && !M.some(z => r.index < z.b && r.index + r[0].length > z.a)) M.push({ a: r.index, b: r.index + r[0].length, c, n: i + 1 }); });
      M.sort((p, q) => p.a - q.a); for (const m of M) { if (m.a > k) seg.push(texte.slice(k, m.a)); seg.push(el('span', { class: 'fl-seg', style: { '--c': `var(--c${m.c})` } }, texte.slice(m.a, m.b), el('sup', {}, m.n))); k = m.b; } if (k < texte.length) seg.push(texte.slice(k));
      return { x, M, seg };
    }
    /* Le paquet de la commande d'où vient une information : envoyé ou reçu par la machine, du bon genre. */
    _trouver(src) {
      const sim = this.l.sim, j = sim.journal, b = j.length ? j[0].i : 0, L = [];
      for (let i = Math.max(0, this.l.debut - b + 1); i < j.length; i++) { const e = j[i]; if (e.k === 'cmd' && e.node === this.cmd) break; if (!e.bytes || e.node !== this.cmd || e.k === 'tx') continue; const recu = e.k === 'recue' || e.dir === 'up'; if (recu !== (src.sens !== 'envoye')) continue; const k = phase(e.bytes); if (k !== src.paquet && !(src.paquet === 'syn' && k === 'syn')) continue; if (src.mot) { let p; try { p = RX.codec.resume(RX.codec.lire(e.bytes)); } catch (er) { p = ''; } if (!String(p).includes(src.mot)) continue; } L.push(e); }
      return src.sens === 'envoye' || src.paquet === 'http' || src.paquet === 'tls' ? L[0] : L[L.length - 1];
    }
    /* D'où vient la ligne : le paquet (en poupées, avec les mêmes numéros sur ses champs) ou la table lue par le système. */
    _source(x, ex, texte, M, prog) {
      const sim = this.l.sim, T = RX.tables, n = sim.noeuds.get(ex.node || this.cmd) || sim.noeuds.get(this.cmd), bt = (t, f) => el('button', { type: 'button', class: 'btn', onclick: f }, t);
      const S = (ex.sondes || []).filter(Boolean), jid = ex.k !== 'ligne' && (ex.jid || (S.length ? S[S.length - 1].jid : 0));
      let e = jid ? [...sim.journal].reverse().find(z => z.jid === jid && z.bytes) : x.src && x.src.paquet ? this._trouver(x.src) : null;
      if (e) {
        const r = poupees(sim, e.bytes, null, 2, sim.noeuds.get(e.node) || {}), envoye = x.src && x.src.sens === 'envoye';
        for (const m of M) { const t = texte.slice(m.a, m.b), lab = (CHAMPS.find(([re]) => re.test(t)) || [])[1]; if (!lab) continue; const c = [...r.c.querySelectorAll('.pq-champ')].find(z => z.firstChild.textContent === lab); if (c && !c.classList.contains('lie')) { c.classList.add('lie'); c.style.setProperty('--c', `var(--c${m.c})`); c.firstChild.append(el('sup', {}, m.n)); } }
        return el('div', { class: 'fl-recu' }, el('p', { class: 'fl-pt' }, envoye ? `D'où vient cette ligne : le paquet que ${prog} a envoyé` : `D'où vient cette ligne : le paquet que ${n ? n.nom : 'votre machine'} a reçu`), r.c, el('div', { class: 'fl-nav' }, bt('Revoir ce moment du voyage', () => { this.l.aller(Math.max(this.l.debut, e.i)); })));
      }
      const s = x.src; if (!s || !s.table || !n || !T) return x.src && x.src.paquet ? el('p', { class: 'fl-pe' }, `D'où vient cette ligne : ${RX.pourquoi.origine(x.src, sim, ex)}.`) : null;
      let v = null, titre = '';
      if (s.table === 'fichier') { const f = s.fichier.replace(/^~/, (n.sh && n.sh.env && n.sh.env.HOME) || '/root'), c = (n.fs && n.fs.lire(f)) || ''; v = el('pre', { class: 'fl-fichier' }, c.split('\n').map(l => el('span', { class: l.trim() && l.trim() === texte.trim() ? 'oui' : '' }, l + '\n'))); titre = `D'où vient cette ligne : le fichier ${s.fichier}, sur le disque de ${n.nom}`; }
      else if (s.table === 'cartes' && n.ifs) { v = T.cartes(n); titre = `D'où vient cette ligne : la liste des cartes réseau que le système de ${n.nom} tient à jour`; }
      else if (s.table === 'routes' && n.routesTriees) { v = T.routes(n.routesTriees(4)); titre = `D'où vient cette ligne : la table de routage de ${n.nom}`; }
      else if (s.table === 'voisins' && n.tableVoisins) { v = T.voisins(sim, n.tableVoisins(4)); titre = `D'où vient cette ligne : le cache ARP de ${n.nom}`; }
      else if (s.table === 'cachedns' && n.cacheDNS) { v = T.cachedns(sim, n); titre = `D'où vient cette ligne : le cache DNS de ${n.nom}`; }
      else if (s.table === 'prises' && n.ifs) { v = T.prises(n); titre = `D'où vient cette ligne : les ports et connexions de ${n.nom}`; }
      if (!v) return null;
      if (s.cle) { const row = [...v.querySelectorAll('tr')].find(r => r.textContent.includes(s.cle)); if (row) row.classList.add('oui'); }
      return el('div', { class: 'fl-table' }, el('p', { class: 'fl-pt' }, titre), v);
    }
    /* Tout ce qu'on sait d'une ligne : la ligne numérotée, chaque morceau expliqué, d'où elle vient. */
    _detail(texte, ex, prog, ecran = true, r = this._morceaux(texte, ex)) {
      if (!r) return null;
      return [ecran ? el('div', { class: 'fl-ecran' }, el('div', { class: 'fl-ecran-b' }, el('i'), el('i'), el('i')), el('pre', {}, r.seg)) : null,
        el('ol', { class: 'fl-pourquoi' }, r.x.M.map(([m, c, t], i) => r.M.some(z => z.n === i + 1) ? el('li', { style: { '--c': `var(--c${c})` } }, el('b', { class: 'fl-n' }, i + 1), el('span', {}, t)) : null)),
        (r.x.plus || []).map(p => el('p', { class: 'fl-pe' }, p)), this._source(r.x, ex, texte, r.M, prog)];
    }
    /* Une commande qui n'a rien envoyé sur le réseau : ce qui s'est passé dans la machine, en quatre temps. */
    _local(n, prog, cmd, kind, nl) {
      const QUOI = { cartes: 'la liste des cartes réseau', routes: 'la table de routage', voisins: 'le cache ARP', prises: 'la liste des ports et des connexions', fichier: 'un fichier sur le disque' }, win = n && n.os === 'windows';
      const pas = [['Vous', `tapez ${cmd} et Entrée`], [`Le programme ${prog}`, 'démarre (couche 7)'], [kind === 'fichier' ? 'Le disque' : win ? 'Le système Windows' : 'Le noyau Linux', kind ? `lui donne ${QUOI[kind]}` : 'lui répond'], ['Votre terminal', `affiche ${nl} ligne${nl > 1 ? 's' : ''}`]];
      return el('div', { class: 'fl-local' }, el('div', { class: 'fl-lpas' }, n ? el('div', { class: 'fl-lm' }, dessin(n, 64, 'ici'), el('small', {}, n.nom)) : null, pas.map(([a, b], i) => [i ? el('span', { class: 'fl-lfl', style: { '--d': i } }, '→') : null, el('div', { class: 'fl-lp', style: { '--d': i } }, el('b', { class: 'fl-n' }, i + 1), el('strong', {}, a), el('span', {}, b))])),
        el('p', { class: 'fl-pe' }, `Aucun paquet n'est sorti de ${n ? n.nom : 'la machine'} : tout ce que ${prog} affiche était déjà là, dans la mémoire du système${kind === 'fichier' ? ' ou sur son disque' : ''}. ${kind === 'fichier' ? `${prog} a simplement lu un fichier texte sur le disque : c'est là que le système range sa configuration.` : win ? `${prog} l'a demandé à Windows.` : `${prog} l'a demandé au noyau Linux par un canal interne (netlink, ou les fichiers de /proc).`} Cliquez sur une ligne pour voir d'où elle vient.`));
    }
    /* À la fin de toute commande : le résultat, ligne par ligne, et le voyage s'il y en a eu un. */
    _resultat() {
      clearTimeout(this.minFin); this.minFin = null;
      const sim = this.l.sim, j = sim.journal, c = j.find(z => z.i === this.l.debut); if (!c || c.k !== 'cmd') return;
      const L = this._lignes(), n = sim.noeuds.get(c.node), prog = (L.find(l => l.ex && l.ex.prog) || {}).ex ? L.find(l => l.ex && l.ex.prog).ex.prog : c.cmd.trim().split(/\s+/)[0];
      const X = L.map(l => l.ex && l.t.trim() && RX.pourquoi.sait(l.ex, l.t, sim)); let sel = this.choix != null && X[this.choix] ? this.choix : X.findIndex((x, i) => x && L[i].ex.k !== 'ligne' && FINS.test(L[i].ex.k)); if (sel < 0) sel = X.findIndex(x => x);
      const det = el('div', { class: 'fl-detail', 'aria-live': 'polite' }), lignes = [];
      const choisir = i => { this.choix = i; const r = this._morceaux(L[i].t, L[i].ex); lignes.forEach((d, k) => { if (!d) return; d.classList.toggle('sel', k === i); d.setAttribute('aria-pressed', String(k === i)); d.replaceChildren(el('b', { class: 'fl-li' }, '?'), ...(k === i && r ? r.seg : [L[k].t || ' '])); }); RX.mettre(det, el('p', { class: 'fl-pt' }, `Ligne ${i + 1}, morceau par morceau`), this._detail(L[i].t, L[i].ex, prog, false, r)); };
      const ecran = el('div', { class: 'fl-ecran fl-tout' }, el('div', { class: 'fl-ecran-b' }, el('i'), el('i'), el('i')), el('div', { class: 'fl-out' }, el('div', { class: 'fl-l fl-cmd' }, el('span', {}, '$ '), c.cmd), L.slice(0, 120).map((l, i) => { const d = X[i] ? el('button', { type: 'button', class: 'fl-l x', 'aria-pressed': 'false', onclick: () => choisir(i) }, el('b', { class: 'fl-li' }, '?'), l.t || ' ') : el('div', { class: 'fl-l' }, l.t || ' '); if (X[i]) lignes[i] = d; return d; }), L.length > 120 ? el('div', { class: 'fl-l' }, `… et ${L.length - 120} lignes de plus`) : null));
      const kind = RX.lignes ? RX.lignes.source({ prog, cmd: c.cmd }) : null, local = !this.phases.length;
      const vide = !L.length ? (RX.lignes && RX.lignes.vide({ prog, cmd: c.cmd }, sim)) || 'La commande n\'a rien affiché.' : null;
      RX.mettre(this.scene, el('div', { class: 'fl-term' }, el('p', { class: 'fl-pt fl-gros' }, 'Le résultat de ', el('code', {}, c.cmd), L.length ? ', ligne par ligne' : ''),
        local ? this._local(n, prog, c.cmd, kind, L.length) : null, ecran, vide ? el('p', { class: 'fl-pe' }, vide) : null,
        L.length && sel >= 0 ? el('p', { class: 'fl-pe' }, 'Les lignes marquées ', el('b', {}, '?'), ' sont expliquées : cliquez dessus.') : null, det,
        this.phases.length ? this._recapCorps() : null));
      if (sel >= 0) choisir(sel);
    }
    /* Le voyage complet, résumé en phases, avec de quoi revoir chacune. */
    _recapCorps() {
      const sim = this.l.sim, n = {}, bt = (t, f, cl = '') => el('button', { type: 'button', class: 'btn ' + cl, onclick: f }, t);
      for (const k of this.phJ.values()) n[k] = (n[k] || 0) + 1;
      const revoir = i => { this.l.aller(Math.max(this.l.debut, i)); if (this.l.pause) this.l.basculer(); };
      const vus = [...this.vus].filter(x => x[1]).map(x => sim.noeuds.get(x[0])).filter(Boolean), copies = [...this.vus].filter(x => !x[1]).map(x => (sim.noeuds.get(x[0]) || {}).nom).filter(Boolean);
      return el('div', { class: 'fl-voyage' }, el('p', { class: 'fl-pt fl-gros' }, 'Le voyage qu\'il a fallu pour l\'obtenir'),
        el('ol', { class: 'fl-recap' }, this.phases.map((k, i) => el('li', {}, el('b', { class: 'fl-n', style: { '--c': 'var(--encre)' } }, i + 1), el('span', {}, el('strong', {}, PHASES[k]), el('small', {}, ` ${n[k]} paquet${n[k] > 1 ? 's' : ''}`)), bt('Revoir', () => revoir(this.phI[k]))))),
        el('p', { class: 'fl-pt' }, `${vus.length} appareil${vus.length > 1 ? 's ont' : ' a'} travaillé pour cette commande`), el('div', { class: 'fl-vus' }, vus.map(m => el('figure', {}, dessin(m, 54), el('figcaption', {}, m.nom)))), copies.length ? el('p', { class: 'fl-pe' }, `Ont aussi reçu une copie, sans s'en servir : ${copies.join(', ')}. C'est le prix des messages « pour tout le monde » (ARP, DHCP).`) : null,
        el('p', { class: 'fl-pe' }, 'Le terminal n\'en montre que le résultat. Chaque appareil ci-dessus a pourtant lu, au moins, une enveloppe de chaque trame : la couche 2 pour un switch, jusqu\'à la couche 3 pour un routeur, toutes les couches pour les machines aux deux bouts.'),
        el('div', { class: 'fl-nav' }, bt('Revoir tout le voyage', () => revoir(this.l.debut), 'fort'), RX.ouvrirVoyage && sim.labo ? bt('Suivre en 3D, de l\'intérieur', () => RX.ouvrirVoyage(sim.labo, this.l.debut)) : null));
    }
    /* Pendant le voyage : la ligne qui vient d'apparaître (ping, traceroute), et d'où vient chacun de ses morceaux. */
    _ecran(d) {
      const ex = d.ex, sim = this.l.sim, texte = d.txt.replace(/\x1b\[[\d;]*m/g, '').replace(/\n$/, ''), prog = /^trace/.test(ex.k) ? 'traceroute' : 'ping', S = (ex.sondes || []).filter(Boolean);
      const det = this._detail(texte, ex, prog); if (!det) return;
      const bt = (t, f) => el('button', { type: 'button', class: 'btn', onclick: f }, t);
      RX.mettre(this.scene, el('div', { class: 'fl-term' }, el('p', { class: 'fl-pt' }, `Le paquet est arrivé : ${prog} écrit une ligne dans votre terminal`), ex.k === 'trace' && S.length ? this._trace(ex, S[S.length - 1]) : null, det,
        el('div', { class: 'fl-nav' }, bt('◀ Revoir la dernière étape', () => this.l.reculer()), ex.jq ? bt('Revoir tout le voyage de ce paquet', () => { const f = sim.journal.find(z => z.jid === ex.jq); if (f) { this.l.aller(Math.max(this.l.debut, f.i)); if (this.l.pause) this.l.basculer(); } }) : null)));
      this.prec = null;
    }
  };
})();

/* Animations : histoire d'Internet, modèle OSI, encapsulation, maison des réseaux. */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el, A = RX.anims, W = RX.W, sv = W.sv, U = RX.util;

  /* ---------- réseau centralisé contre réseau maillé ---------- */
  A.maille = e => {
    const PT = { a: [34, 130], b: [98, 46], c: [176, 28], d: [256, 48], e: [92, 138], f: [176, 130], g: [262, 134], h: [98, 220], i: [178, 234], j: [258, 214], z: [324, 130] }, K = Object.keys(PT), ETOILE = { f: [179, 131] }, BOUT = new Set(['a', 'z']);
    ['z', 'j', 'i', 'h', 'e', 'a', 'b', 'c', 'd', 'g'].forEach((k, i) => { ETOILE[k] = [179 + 146 * Math.cos(i * Math.PI / 5), 131 + 104 * Math.sin(i * Math.PI / 5)]; });
    const RES = [{ nom: 'Centralisé', PT: ETOILE, liens: K.filter(k => k !== 'f').map(k => ['f', k]) }, { nom: 'Maillé', PT, liens: [['a', 'b'], ['a', 'e'], ['a', 'h'], ['b', 'c'], ['b', 'e'], ['c', 'd'], ['c', 'f'], ['e', 'f'], ['e', 'h'], ['f', 'g'], ['f', 'i'], ['d', 'g'], ['g', 'j'], ['h', 'i'], ['i', 'j'], ['d', 'z'], ['g', 'z'], ['j', 'z']] }];
    let dit; const tous = [];
    for (const R of RES) {
      R.morts = new Set(); R.f = W.film(); const gl = sv('g'), gn = sv('g'), tr = sv('path', { class: 'gr-ch' }), pt = sv('circle', { r: 7, class: 'gr-pt', visibility: 'hidden' }); R.L = R.liens.map(([a, b]) => { const l = sv('line', { x1: R.PT[a][0], y1: R.PT[a][1], x2: R.PT[b][0], y2: R.PT[b][1], class: 'gr-l' }); gl.append(l); return [a, b, l]; }); R.N = {};
      for (const k of K) { const [x, y] = R.PT[k], bout = BOUT.has(k), g = sv('g', { class: 'gr-n' + (bout ? ' bout' : ''), transform: `translate(${x} ${y})` }, sv('circle', { r: 22, class: 'gr-zone' }), sv('circle', { r: bout ? 17 : R.nom === 'Centralisé' && k === 'f' ? 17 : 11, class: 'gr-r' }), bout ? W.txt(0, 5, k === 'a' ? 'A' : 'B') : null, sv('path', { d: 'M-6-6L6 6M6-6L-6 6', class: 'gr-x' })); if (!bout) W.cliq(g, `Point ${k}, réseau ${R.nom.toLowerCase()}`, () => { if (R.morts.has(k)) R.morts.delete(k); else R.morts.add(k); voir(R); }); gn.append(g); R.N[k] = g; }
      R.tr = tr; R.pt = pt; R.et = el('p', { class: 'gr-e' }); R.vue = el('figure', { class: 'gr' }, el('figcaption', {}, R.nom), W.svg(358, 262, `Réseau ${R.nom.toLowerCase()}`, gl, tr, gn, pt), R.et); tous.push(R.vue);
    }
    const voir = async R => { const c = W.chemin(R.liens, 'a', 'z', R.morts); for (const k of K) R.N[k].classList.toggle('mort', R.morts.has(k)); for (const [a, b, l] of R.L) l.classList.toggle('mort', R.morts.has(a) || R.morts.has(b)); R.tr.setAttribute('d', c ? W.ligne(c.map(k => R.PT[k])) : ''); R.et.className = 'gr-e ' + (c ? 'bon' : 'mal'); R.et.textContent = c ? 'A parle à B.' : 'A et B sont coupés.'; R.f.debut(); if (!c) { R.pt.setAttribute('visibility', 'hidden'); return; } R.pt.setAttribute('visibility', 'visible'); const P = c.map(k => R.PT[k]); await R.f.va(350 * c.length, x => { const [a, b] = W.surLigne(P, x); R.pt.setAttribute('cx', a); R.pt.setAttribute('cy', b); }); R.pt.setAttribute('visibility', 'hidden'); bilan(); };
    const bilan = () => { const [c, m] = RES.map(R => [!!W.chemin(R.liens, 'a', 'z', R.morts), R.morts.size]); if (!c[1] && !m[1]) dit('Cliquez sur un point pour le détruire.'); else if (!c[0] && m[0]) dit(`Au centre, une seule panne a suffi. Dans le réseau maillé, il reste un autre chemin malgré ${U.plural(m[1], 'point')} en moins.`); else if (!m[0] && c[0]) dit('Il a fallu beaucoup de dégâts pour couper le réseau maillé, alors que le réseau centralisé tient à un seul point.'); else dit(''); };
    const ch = () => { const L = K.filter(k => !BOUT.has(k) && !(RES[0].morts.has(k) && RES[1].morts.has(k))); if (!L.length) return; const k = L[W.hasard(0, L.length - 1)]; for (const R of RES) { R.morts.add(k); voir(R); } };
    dit = W.monter(e, 'Deux façons de relier A et B', [W.btn('Détruire un point au hasard', ch), W.btn('Tout réparer', () => { for (const R of RES) { R.morts.clear(); voir(R); } })], el('div', { class: 'gr-2' }, tous)); RES.forEach(voir); bilan(); return { detruire() { RES.forEach(R => R.f.detruire()); } };
  };

  /* ---------- internautes dans le monde (UIT) ---------- */
  A.croissance = e => {
    const D = [[1990, 3], [1995, 45], [2000, 413], [2005, 1000], [2010, 1980], [2015, 3100], [2020, 4600], [2023, 5400], [2025, 6000]], FAITS = { 1990: 'Tim Berners-Lee invente le web au CERN.', 1995: 'Les navigateurs affichent des images, le grand public arrive.', 2000: 'On se connecte surtout par le téléphone, avec un modem.', 2005: 'L\'ADSL s\'installe. Un milliard d\'internautes.', 2010: 'Le smartphone met Internet dans la poche.', 2015: 'Plus de la moitié des connexions viennent d\'un mobile.', 2020: 'Confinements : travail, école et famille passent par le réseau.', 2023: 'Deux personnes sur trois sont en ligne.', 2025: 'Presque trois personnes sur quatre.' };
    const L = 760, H = 320, g = 62, d = 104, h = 22, b = 36, X = a => g + (a - 1990) / 35 * (L - g - d), Y = v => H - b - v / 6000 * (H - h - b), P = D.map(([a, v]) => [X(a), Y(v)]), dire = v => v < 1000 ? v + ' millions' : (v / 1000).toFixed(1).replace('.', ',').replace(',0', '') + (v >= 2000 ? ' milliards' : ' milliard');
    const croix = sv('line', { y1: h, y2: H - b, class: 'gx-c', visibility: 'hidden' }), pts = P.map(p => sv('circle', { cx: p[0], cy: p[1], r: 4.5, class: 'gx-p' })); const svg = W.svg(L, H, 'Nombre d\'internautes dans le monde, de 1990 à 2025', [2000, 4000, 6000].map(v => [sv('line', { x1: g, x2: L - d, y1: Y(v), y2: Y(v), class: 'gx-g' }), W.txt(g - 10, Y(v) + 5, v / 1000 + ' Md', { 'text-anchor': 'end', class: 'gx-t' })]).flat(), sv('line', { x1: g, x2: L - d, y1: Y(0), y2: Y(0), class: 'gx-b' }), [1990, 2000, 2010, 2020].map(a => W.txt(X(a), H - 12, a, { class: 'gx-t' })), sv('path', { d: W.ligne(P) + `L${X(2025)} ${Y(0)}L${X(1990)} ${Y(0)}Z`, class: 'gx-a' }), sv('path', { d: W.ligne(P), class: 'gx-l' }), croix, pts, W.txt(X(2025) + 10, Y(6000) + 5, '6 milliards', { 'text-anchor': 'start', class: 'gx-f' }), sv('rect', { x: g, y: 0, width: L - g - d + 20, height: H, fill: 'transparent', class: 'gx-z' }));
    const montrer = i => { pts.forEach((p, k) => p.classList.toggle('ici', k === i)); croix.setAttribute('visibility', 'visible'); croix.setAttribute('x1', P[i][0]); croix.setAttribute('x2', P[i][0]); cour = i; dit([el('b', {}, `${D[i][0]} : ${dire(D[i][1])}. `), FAITS[D[i][0]]]); }; let cour = 8;
    const vise = ev => { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * L; let m = 0; P.forEach((p, i) => { if (Math.abs(p[0] - x) < Math.abs(P[m][0] - x)) m = i; }); montrer(m); }; svg.addEventListener('pointermove', vise); svg.addEventListener('pointerdown', vise); svg.setAttribute('tabindex', '0'); svg.addEventListener('keydown', ev => { const k = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (k) { ev.preventDefault(); montrer(Math.max(0, Math.min(8, cour + k))); } });
    const dit = W.monter(e, 'Internautes dans le monde', null, svg, el('details', { class: 'an-det' }, el('summary', {}, 'Voir les chiffres'), el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Année'), el('th', {}, 'Internautes'))), el('tbody', {}, D.map(([a, v]) => el('tr', {}, el('td', {}, a), el('td', {}, dire(v)))))), el('p', {}, 'Estimations de l\'Union internationale des télécommunications, arrondies.'))); montrer(8);
  };

  /* ---------- les sept couches ---------- */
  const OSI = [
    [7, 'Application', 'Les programmes qui ont quelque chose à se dire : navigateur, messagerie, jeu.', 'Un message', 'Navigateur, serveur web, proxy', 'http://, DNS, SSH', 'Ce que vous voulez dire.'],
    [6, 'Présentation', 'Mettre les données dans une forme commune, les compresser, les chiffrer.', '', 'L\'application s\'en charge', 'UTF-8, JPEG, TLS', 'La langue dans laquelle la lettre est écrite.'],
    [5, 'Session', 'Ouvrir, suivre et fermer une conversation.', '', 'L\'application s\'en charge', 'TLS, cookies', 'Le fil de la correspondance.'],
    [4, 'Transport', 'Gérer les connexions entre applications, et garantir que tout arrive.', 'Un segment', 'Aucun : tout se passe dans les deux machines', 'TCP, UDP. Adresse : le numéro de port', 'Le nom de la personne, dans la maison.'],
    [3, 'Réseau', 'Relier les réseaux entre eux, trouver un chemin.', 'Un paquet', 'Le routeur', 'IP. Adresse : 192.168.0.1', 'L\'adresse postale, valable dans le monde entier.'],
    [2, 'Liaison de données', 'Faire parler les machines d\'un même réseau local, et détecter les erreurs.', 'Une trame', 'Le switch', 'Ethernet, Wi-Fi. Adresse : 00:26:bb:16:21:84', 'Le facteur qui passe de porte en porte.'],
    [1, 'Physique', 'Transporter des 0 et des 1.', 'Des bits', 'Câbles, prises, ondes, hub', 'RJ45, fibre, Wi-Fi', 'La route.'],
  ];
  A.osi = e => {
    const det = el('div', { class: 'osi-d' }), B = OSI.map(c => el('button', { type: 'button', class: 'osi-c' + (c[0] === 5 || c[0] === 6 ? ' pale' : ''), style: { '--c': `var(--c${c[0] > 4 ? 7 : c[0]})` }, onclick: () => voir(c[0]) }, el('b', {}, c[0]), el('span', {}, c[1])));
    const voir = n => { const c = OSI.find(x => x[0] === n); B.forEach((b, i) => b.setAttribute('aria-pressed', String(OSI[i][0] === n))); det.style.setProperty('--c', `var(--c${n > 4 ? 7 : n})`); const l = (t, v) => v ? [el('dt', {}, t), el('dd', {}, v)] : null; RX.mettre(det, el('h4', {}, `Couche ${n} : ${c[1].toLowerCase()}`), el('p', {}, c[2]), el('dl', {}, l('Ce qu\'elle manipule', c[3]), l('Matériel', c[4]), l('On y croise', c[5]), l('Si c\'était la poste', c[6]))); };
    W.monter(e, 'Le modèle OSI', null, el('div', { class: 'osi' }, el('div', { class: 'osi-p' }, B), det)); voir(3);
  };

  /* ---------- ranger chaque chose dans sa couche (projet du chapitre 2) ---------- */
  const RANGER = [
    ['Le câble RJ45', 1, 'Un câble ne fait que transporter le signal : couche 1.'], ['La fibre optique', 1, 'De la lumière qui transporte des bits : couche 1.'], ['Le hub', 1, 'Le hub répète le signal sans le lire : couche 1.'], ['Les ondes du Wi-Fi', 1, 'Le support lui-même, ici l\'air : couche 1.'],
    ['L\'adresse MAC', 2, 'Elle identifie une carte sur le réseau local : couche 2.'], ['Le switch', 2, 'Il lit les adresses MAC pour choisir la bonne prise : couche 2.'], ['La trame Ethernet', 2, 'La trame, c\'est le message de la couche 2.'], ['Le CRC', 2, 'Le contrôle d\'erreur placé en fin de trame : couche 2.'],
    ['L\'adresse IP', 3, 'Elle identifie une machine dans le monde entier : couche 3.'], ['Le routeur', 3, 'Il relie les réseaux en lisant l\'adresse IP : couche 3.'], ['Le paquet', 3, 'Le message de la couche 3 s\'appelle un paquet (ou datagramme).'], ['Le TTL', 3, 'La durée de vie du paquet, dans l\'en-tête IP : couche 3.'],
    ['Le port 443', 4, 'Les ports désignent l\'application : couche 4.'], ['TCP', 4, 'Le protocole de transport fiable : couche 4.'], ['UDP', 4, 'Le transport sans garantie : couche 4.'], ['Le segment', 4, 'Le message de la couche 4 s\'appelle un segment.'],
    ['HTTP', 7, 'Le langage du Web, celui que parlent le navigateur et le serveur : couche 7.'], ['Le DNS', 7, 'Traduire un nom en adresse est un service applicatif : couche 7.'], ['Votre navigateur', 7, 'C\'est l\'application elle-même : couche 7.'], ['Un e-mail', 7, 'Le contenu que l\'utilisateur échange : couche 7.']];
  A.ranger = (e, d) => {
    const CO = [[7, 'Application'], [4, 'Transport'], [3, 'Réseau'], [2, 'Liaison'], [1, 'Physique']], N = 12;
    let file, k, bons, rate, dit; const carte = el('div', { class: 'rg-c', 'aria-live': 'polite' }), sc = el('span', { class: 'ex-s' }), suite = W.btn('Suivant', () => { k++; poser(); }, true);
    const B = CO.map(([n, t]) => el('button', { type: 'button', class: 'rg-b', style: { '--c': `var(--c${n})` }, onclick: () => choisir(n) }, el('b', {}, n), el('span', {}, t)));
    const score = () => { sc.textContent = `${bons} juste${bons > 1 ? 's' : ''} du premier coup sur ${Math.min(k + (file[k] && file[k].fait ? 1 : 0), N)}`; };
    const poser = () => {
      suite.hidden = true; B.forEach(b => { b.disabled = false; b.classList.remove('juste', 'faux'); });
      if (k >= N) { RX.mettre(carte, el('p', { class: 'rg-fin' }, bons === N ? 'Sans faute ! Chaque chose est à sa place.' : `${bons} sur ${N} du premier coup. ${bons >= N - 2 ? 'Très bien.' : 'Relisez les cartes d\'identité des couches, puis retentez votre chance.'}`), W.btn('Une nouvelle série', neuf, true)); B.forEach(b => { b.disabled = true; }); dit(''); return; }
      rate = false; RX.mettre(carte, el('small', {}, `${k + 1} / ${N}`), el('b', {}, file[k][0])); dit('À quelle couche appartient-il ?'); score();
    };
    const choisir = n => {
      const q = file[k]; if (!q || q.fait) return; const b = B[CO.findIndex(c => c[0] === n)];
      if (n === q[1]) { q.fait = true; if (!rate) { bons++; RX.defi(d && d.cle, bons); } b.classList.add('juste'); B.forEach(x => { x.disabled = true; }); dit((rate ? 'Oui. ' : 'Juste ! ') + q[2], 'bon'); score(); suite.hidden = false; suite.focus(); }
      else { rate = true; b.classList.add('faux'); b.disabled = true; dit('Non, pas celle-là. Essayez encore.', 'mal'); }
    };
    const neuf = () => { file = RANGER.map(x => Object.assign([...x], { h: Math.random() })).sort((a, b) => a.h - b.h).slice(0, N); k = 0; bons = 0; poser(); };
    dit = W.monter(e, 'Rangez chaque chose dans sa couche', [sc], el('div', { class: 'rg' }, carte, el('div', { class: 'rg-p', role: 'group', 'aria-label': 'Couches' }, B), el('div', { class: 'rg-s' }, suite)));
    neuf();
  };

  /* ---------- encapsulation ---------- */
  A.encaps = e => {
    const CO = [[7, 'Application'], [4, 'Transport'], [3, 'Réseau'], [2, 'Liaison'], [1, 'Physique']], TETE = { 4: ['TCP', 'port 80', 20], 3: ['IP', '203.0.113.6', 20], 2: ['Ethernet', 'MAC du voisin', 14] }, film = W.film(); let msg = 'Bonjour !', dit, n = -1;
    const DIRE = ['L\'application a un message à envoyer. Elle le confie à la couche d\'en dessous.', 'La couche 4 ajoute son en-tête : pour quelle application, de l\'autre côté ?', 'La couche 3 ajoute le sien : pour quelle machine, dans le monde entier ?', 'La couche 2 ajoute le sien devant, et un contrôle d\'erreur (CRC) derrière : pour quelle carte, sur ce câble ?', 'La couche 1 ne lit rien. Elle transforme tout en 0 et en 1, et les envoie.', 'À l\'arrivée, la carte reçoit des 0 et des 1.', 'La couche 2 vérifie le CRC et l\'adresse MAC, puis enlève son en-tête.', 'La couche 3 reconnaît son adresse IP et enlève son en-tête.', 'La couche 4 regarde le port : c\'est pour le serveur web. Elle enlève son en-tête.', 'L\'application reçoit le message, exactement comme il était parti.'];
    const bits = () => Array.from(U.utf8(msg), x => x.toString(2).padStart(8, '0')).join(' '), bloc = (c, t, s, cl = '') => el('span', { class: 'nc-b ' + cl, style: { '--c': `var(--c${c})` } }, el('b', {}, t), s ? el('small', {}, s) : null);
    const contenu = L => L === 1 ? el('span', { class: 'nc-bits' }, '1010101010 ' + bits()) : [2, 3, 4].filter(c => c >= L).map(c => bloc(c, TETE[c][0], TETE[c][1], c === L ? 'neuf' : '')).concat(bloc(7, msg || '(vide)', '', 'nc-m' + (L === 7 ? ' neuf' : '')), L === 2 ? bloc(2, 'CRC', '', 'neuf') : []);
    const taille = L => { const m = U.utf8(msg).length, t = m + (L <= 4 ? 20 : 0) + (L <= 3 ? 20 : 0) + (L <= 2 ? 18 : 0); return L === 1 ? W.num(t * 8) + ' bits' : t + ' octets'; };
    const col = (titre, rec) => { const R = CO.map(([L, nom]) => el('div', { class: 'nc-l', style: { '--c': `var(--c${L})` } }, el('div', { class: 'nc-n' }, el('b', {}, L), nom), el('div', { class: 'nc-p' }), el('div', { class: 'nc-t' }))); return { e: el('div', { class: 'nc-c' }, el('h4', {}, titre), R), R, rec }; }, G = col('Votre machine descend'), D = col('Le serveur remonte', true);
    const rang = (c, i) => c.rec ? 9 - i : i, voir = () => { for (const c of [G, D]) c.R.forEach((r, i) => { const k = rang(c, i), vu = n >= k, L = CO[i][0]; r.classList.toggle('vu', vu); r.classList.toggle('ici', n === k); RX.mettre(r.children[1], vu ? contenu(L) : null); r.children[2].textContent = vu ? taille(L) : ''; }); dit(n < 0 ? 'Écrivez un message, puis envoyez-le.' : DIRE[n]); };
    const jouer = async () => { film.debut(); n = -1; while (n < 9) { n++; voir(); await film.va(n === 4 ? 1500 : 1900); } }, pas = d => { film.debut(); n = Math.max(-1, Math.min(9, n + d)); voir(); };
    const ch = W.champ('Message', msg, v => { msg = v; voir(); }, { maxlength: 24 }); e.classList.add('an-l'); dit = W.monter(e, 'Un message traverse les couches', [ch, W.btn('Envoyer', jouer, true), W.btn('Étape précédente', () => pas(-1)), W.btn('Étape suivante', () => pas(1))], el('div', { class: 'nc' }, G.e, D.e)); n = 0; voir(); return film;
  };

  /* ---------- les réseaux, pièces d'une maison ---------- */
  A.pieces = e => {
    const P = { moi: [0, 110, 120, 110, 'Mon réseau'], fai: [120, 60, 130, 210, 'Mon fournisseur'], n1: [250, 0, 170, 110, 'Opérateur nord'], n2: [250, 110, 170, 110, 'Point d\'échange'], n3: [250, 220, 170, 110, 'Opérateur sud'], e1: [420, 0, 150, 165, 'Réseau européen'], e2: [420, 165, 150, 165, 'Hébergeur voisin'], sdz: [570, 110, 150, 110, 'Site du Zéro'] };
    const PO = [['moi', 'fai', 120, 165, 1], ['fai', 'n1', 250, 85, 1], ['fai', 'n2', 250, 165, 1], ['fai', 'n3', 250, 245, 1], ['n1', 'n2', 335, 110, 0], ['n2', 'n3', 335, 220, 0], ['n1', 'e1', 420, 55, 1], ['n2', 'e1', 420, 137, 1], ['n2', 'e2', 420, 193, 1], ['n3', 'e2', 420, 275, 1], ['e1', 'e2', 495, 165, 0], ['e1', 'sdz', 570, 137, 1], ['e2', 'sdz', 570, 193, 1]], morts = new Set(), film = W.film(); let dit, ancien = '';
    const tr = sv('path', { class: 'gr-ch' }), pt = sv('circle', { r: 8, class: 'gr-pt' }), gp = {}, svg = W.svg(720, 330, 'Plan des réseaux');
    for (const k in P) { const [x, y, l, h, nom] = P[k], bout = k === 'moi' || k === 'sdz', g = sv('g', { class: 'pc' + (bout ? ' bout' : '') }, sv('rect', { x: x + 2, y: y + 2, width: l - 4, height: h - 4 }), W.txt(x + l / 2, y + 26, nom), W.txt(x + l / 2, y + h - 14, 'en panne', { class: 'pc-k' })); if (!bout) W.cliq(g, nom, () => { if (morts.has(k)) morts.delete(k); else morts.add(k); voir(); }); gp[k] = g; svg.append(g); }
    for (const [, , x, y, v] of PO) svg.append(sv('rect', v ? { x: x - 4, y: y - 13, width: 8, height: 26, class: 'pc-p' } : { x: x - 13, y: y - 4, width: 26, height: 8, class: 'pc-p' })); svg.append(tr, pt); const mil = k => [P[k][0] + P[k][2] / 2, P[k][1] + P[k][3] / 2 + 4];
    const voir = async () => { for (const k in gp) gp[k].classList.toggle('mort', morts.has(k)); const c = W.chemin(PO, 'moi', 'sdz', morts); film.debut(); if (!c) { tr.setAttribute('d', ''); pt.setAttribute('visibility', 'hidden'); ancien = ''; dit(morts.has('fai') ? 'Votre fournisseur est votre seule porte vers l\'extérieur : s\'il tombe, plus rien.' : 'Plus aucun chemin. Cliquez sur un réseau en panne pour le réparer.', 'mal'); return; } const L = [mil('moi')]; for (let i = 1; i < c.length; i++) { const p = PO.find(q => (q[0] === c[i - 1] && q[1] === c[i]) || (q[1] === c[i - 1] && q[0] === c[i])); L.push([p[2], p[3]]); } L.push(mil('sdz')); tr.setAttribute('d', W.ligne(L)); const t = c.slice(1, -1).map(k => P[k][4].toLowerCase()).join(', puis '); dit([`Le message traverse ${c.length - 2} réseaux : `, t, '.', ancien && ancien !== t ? ' Le chemin a changé tout seul.' : '']); ancien = t; pt.setAttribute('visibility', 'visible'); await film.va(420 * L.length, x => { const [a, b] = W.surLigne(L, x); pt.setAttribute('cx', a); pt.setAttribute('cy', b); }); };
    dit = W.monter(e, 'Une maison dont les pièces sont des réseaux', [W.btn('Envoyer encore', () => voir()), W.btn('Tout réparer', () => { morts.clear(); voir(); })], svg, el('p', { class: 'an-leg' }, 'Les portes, entre deux pièces, ce sont les routeurs.')); voir(); return film;
  };
})();

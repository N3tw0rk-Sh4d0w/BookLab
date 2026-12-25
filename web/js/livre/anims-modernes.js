/* Animations des réseaux d'aujourd'hui : canaux Wi-Fi, connexion à une borne, calcul de Dijkstra (OSPF). */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el, A = RX.anims, W = RX.W, sv = W.sv, U = RX.util;

  /* ---------- les canaux Wi-Fi : où poser sa box ---------- */
  const groupes = (segs, k, f) => { const G = []; for (const s of segs) for (let i = 0; i + k <= s.length; i += k) { const c = s.slice(i, i + k), lo = f(c[0]) - 10, hi = f(c[c.length - 1]) + 10; G.push({ lab: k > 1 ? `${c[0]} à ${c[c.length - 1]}` : String(c[0]), lo, hi, p: c[0] }); } return G; };
  const pas = (a, b, d) => { const r = []; for (let x = a; x <= b; x += d) r.push(x); return r; };
  const BANDES = {
    '2,4': { de: 2398, a: 2486, larg: [20, 40], txt: 'portée longue, murs bien traversés, mais seulement trois canaux qui ne se chevauchent pas : 1, 6 et 11.',
      opts: w => w === 20 ? pas(1, 13, 1).map(n => ({ lab: String(n), lo: 2402 + 5 * (n - 1), hi: 2422 + 5 * (n - 1), p: n })) : pas(1, 9, 1).map(n => ({ lab: `${n} + ${n + 4}`, lo: 2402 + 5 * (n - 1), hi: 2442 + 5 * (n - 1), p: n })),
      voisins: [[20, 0, 'Box-7F21'], [20, 5, 'Imprimante'], [20, 5, 'Famille-Houngbo'], [20, 10, 'Café du coin'], [40, 2, 'Appart-3B']] },
    5: { de: 5160, a: 5845, larg: [20, 40, 80, 160], txt: 'beaucoup plus de place, de larges canaux, mais une portée plus courte. Les canaux 52 à 144 imposent à la box d\'écouter les radars météo et de leur céder la place (DFS).',
      opts: w => groupes([pas(36, 64, 4), pas(100, 144, 4), w === 20 ? pas(149, 165, 4) : pas(149, 161, 4)], w / 20, n => 5000 + 5 * n),
      voisins: [[80, 0, 'Box-7F21'], [40, 3, 'Famille-Houngbo'], [80, 3, 'Appart-3B'], [80, 5, 'Voisin du dessus']] },
    6: { de: 5925, a: 7125, larg: [20, 80, 160, 320], txt: 'une bande immense, réservée aux appareils récents (Wi-Fi 6E et 7) : presque personne, mais une portée courte, souvent limitée à la pièce.',
      opts: w => groupes([pas(1, 233, 4)], w / 20, n => 5950 + 5 * n),
      voisins: [[160, 0, 'Voisin-6E']] },
  };
  A.canaux = e => {
    const L = 760, H = 270, g = 30, base = 196, z = sv('g'), svg = W.svg(L, H, 'Canaux Wi-Fi', z); let b = '2,4', w = 20, i = 0, dit, gl;
    const nn = (B, l, k) => { const o = B.opts(l); return o[Math.min(k, o.length - 1)]; };
    const voir = () => {
      const B = BANDES[b], O = B.opts(w); i = Math.min(i, O.length - 1); const moi = O[i], X = f => g + (f - B.de) / (B.a - B.de) * (L - 2 * g), bosse = (lo, hi, h) => { const a = X(lo), c = X(hi), d = (c - a) * .18; return `M${a} ${base}C${a + d} ${base - h} ${c - d} ${base - h} ${c} ${base}Z`; };
      z.replaceChildren(); W.plus(z, sv('line', { x1: g, x2: L - g, y1: base, y2: base, class: 'gx-b' }));
      const nb = Math.round((B.a - B.de) / 140); for (let k = 0; k <= nb; k++) { const f = Math.round(B.de + k * (B.a - B.de) / nb); W.plus(z, sv('line', { x1: X(f), x2: X(f), y1: base, y2: base + 5, class: 'gx-b' }), W.txt(X(f), base + 21, String(f), { class: 'gx-t' })); }
      W.plus(z, W.txt(L / 2, base + 44, 'Fréquence, en MHz', { class: 'gx-t' }));
      let meme = [], bout = []; const V = B.voisins.map(([l, k, nom], j) => { const o = nn(B, l, k), x = !(o.hi <= moi.lo || o.lo >= moi.hi), m = x && (o.p === moi.p || (o.lo >= moi.lo && o.hi <= moi.hi) || (moi.lo >= o.lo && moi.hi <= o.hi)); if (x) (m ? meme : bout).push(nom); return [o, nom, j, x, m]; });
      V.forEach(([o, nom, j, x, m]) => W.plus(z, sv('path', { d: bosse(o.lo, o.hi, 58 + j * 19), class: 'wf-v' + (x ? (m ? ' meme' : ' bout') : '') }), W.txt((X(o.lo) + X(o.hi)) / 2, base - 64 - j * 19, nom, { class: 'gx-t wf-n' })));
      W.plus(z, sv('path', { d: bosse(moi.lo, moi.hi, 150), class: 'wf-m' }), W.txt((X(moi.lo) + X(moi.hi)) / 2, base - 158, 'Votre box', { class: 'gx-f' }), W.txt((X(moi.lo) + X(moi.hi)) / 2, 20, `canal ${moi.lab} · ${w} MHz`, { class: 'gx-t' }));
      const libres = Math.floor((B.a - B.de) / (w === 20 && b === '2,4' ? 25 : w));
      const t = bout.length ? `Votre box déborde sur ${bout.join(', ')} : leurs signaux se mélangent aux vôtres sans qu'aucun ne comprenne l'autre. C'est le pire cas, du bruit pur.` : meme.length ? `Vous êtes sur le même canal que ${meme.join(', ')}. Ce n'est pas si grave : vos box s'entendent et parlent chacune à leur tour. Mais vous partagez le temps d'antenne.` : `Personne d'autre sur ce canal : tout le temps d'antenne est pour vous.`;
      dit([el('b', {}, `${b} GHz : `), B.txt, ' ', t, w > 20 ? ` Un canal de ${w} MHz va plus vite qu'un de 20, mais il occupe plus de place : ${libres > 1 ? `on n'en loge que ${libres} environ` : 'il n\'y en a qu\'un'} dans la bande.` : ''], bout.length ? 'mal' : meme.length ? '' : 'bon');
    };
    const larg = el('span'), monteLarg = () => RX.mettre(larg, W.seg('Largeur', BANDES[b].larg.map(l => [l, l + ' MHz']), w, v => { w = v; i = 0; gl.champ.max = BANDES[b].opts(w).length - 1; gl.poser(0); voir(); }));
    gl = W.glisse('Canal', 0, BANDES[b].opts(w).length - 1, 0, v => { i = v; if (dit) voir(); const o = BANDES[b].opts(w)[v]; return o ? o.lab : ''; });
    dit = W.monter(e, 'Choisir un canal Wi-Fi', [W.seg('Bande', [['2,4', '2,4 GHz'], [5, '5 GHz'], [6, '6 GHz']], b, v => { b = v; w = BANDES[b].larg[0]; i = 0; monteLarg(); gl.champ.max = BANDES[b].opts(w).length - 1; gl.poser(0); voir(); }), larg], svg, el('div', { class: 'an-cmd' }, gl));
    monteLarg(); gl.maj(); voir();
  };

  /* ---------- se connecter à une borne, message par message ---------- */
  const ECHANGE = {
    wpa3: [
      ['b', 'Balise : « Je suis Sô, canal 36, WPA3 »', 'La box crie son nom dix fois par seconde. C\'est cette balise qui fait apparaître le réseau dans la liste de votre téléphone.', 'Il voit le nom du réseau et sa sécurité, comme tout le monde.'],
      ['t', 'Sondage : « Sô, tu es là ? »', 'Le téléphone n\'attend pas forcément la balise : il demande. Pour ne pas être pisté, il utilise ici une adresse MAC inventée, propre à ce réseau.', 'Il voit une adresse MAC… qui n\'est pas la vraie adresse du téléphone.'],
      ['b', 'Réponse : « Oui, voici mes capacités »', 'Débits possibles, largeurs de canal, Wi-Fi 6 ou 7 : chacun sait maintenant ce que l\'autre sait faire.', 'Rien d\'intéressant.'],
      ['t', 'SAE Commit : un nombre tiré du mot de passe', 'WPA3 commence par une poignée de main appelée SAE (ou « Dragonfly »). Chacun envoie un nombre calculé à partir du mot de passe et d\'un tirage au hasard. Le mot de passe, lui, ne voyage jamais.', 'Il enregistre ces nombres, mais ils ne lui servent à rien : impossible d\'essayer des mots de passe chez lui ensuite.', 1],
      ['b', 'SAE Commit : le nombre de la box', 'La box fait de même, avec son propre tirage.', 'Même chose : inexploitable.', 1],
      ['t', 'SAE Confirm : « J\'ai trouvé la même clé que toi »', 'Chacun combine ce qu\'il a reçu avec le mot de passe et obtient une clé. Si les deux connaissent le même mot de passe, ils trouvent la même clé, et ils le prouvent.', 'Rien. Et même si le mot de passe fuit un jour, les échanges enregistrés aujourd\'hui resteront illisibles.', 1],
      ['b', 'SAE Confirm : « Moi aussi »', 'Les deux ont prouvé qu\'ils connaissaient le mot de passe, sans jamais l\'écrire sur les ondes.', 'Rien.', 1],
      ['t', 'Association : « Je voudrais rejoindre le réseau »', 'Le téléphone demande sa place, comme on s\'inscrit à l\'accueil.', 'Il voit qu\'un appareil rejoint le réseau.'],
      ['b', 'Réponse : « Bienvenue, tu es le numéro 3 »', 'La box lui donne un numéro d\'association. Il reste à fabriquer les clés de chiffrement du trafic.', 'Rien d\'utile.'],
      ['b', 'Poignée de main 1/4 : un nombre au hasard (ANonce)', 'Les quatre messages EAPOL fabriquent, à partir de la clé SAE et de deux tirages au hasard, la clé qui chiffrera tout le trafic de ce téléphone.', 'Rien d\'utile en WPA3.', 2],
      ['t', 'Poignée de main 2/4 : un autre nombre (SNonce) et une signature', 'Le téléphone répond par son propre tirage, signé : la preuve qu\'il a bien la clé.', 'Rien d\'utile en WPA3.', 2],
      ['b', 'Poignée de main 3/4 : la clé de groupe, chiffrée', 'La box envoie la clé commune pour les messages adressés à tous (diffusion).', 'Elle est chiffrée.', 2],
      ['t', 'Poignée de main 4/4 : « Clés installées »', 'C\'est prêt : à partir d\'ici, tout ce qui passe entre les deux est chiffré.', 'À partir d\'ici, il ne voit plus que du bruit chiffré.', 2],
      ['t', 'DHCP : « Il me faut une adresse IP »', 'Le Wi-Fi est en place : maintenant, c\'est comme si un câble était branché. Le téléphone demande une adresse IP, exactement comme sur Ethernet.', 'Chiffré : il ne voit même pas que c\'est une demande DHCP.', 3],
      ['b', 'DHCP : « Prends 192.168.0.52 »', 'Adresse, masque, passerelle et serveur DNS : le téléphone est sur le réseau.', 'Chiffré.', 3],
    ],
  };
  ECHANGE.wpa2 = ECHANGE.wpa3.filter(m => m[4] !== 1).map(m => m.slice());
  ECHANGE.wpa2[0][1] = 'Balise : « Je suis Sô, canal 36, WPA2 »';
  ECHANGE.wpa2.splice(3, 0, ['t', 'Authentification : « Bonjour »', 'En WPA2, cette étape est une simple formalité héritée des années 2000. La vraie preuve du mot de passe se fera dans la poignée de main à quatre messages.', 'Rien.'], ['b', 'Authentification : « Bonjour »', 'Formalité.', 'Rien.']);
  ECHANGE.wpa2.forEach(m => { if (m[4] === 2) { m[2] = m[2].replace('la clé SAE', 'le mot de passe'); m[3] = /1\/4|2\/4/.test(m[1]) ? 'Danger : avec les messages 1 et 2 enregistrés, il peut rentrer chez lui et essayer des milliards de mots de passe sur sa carte graphique, sans que la box ne le sache. Un mot de passe court tombe en quelques minutes.' : m[3]; } });
  ECHANGE.ouvert = ECHANGE.wpa2.filter(m => m[4] !== 2).map(m => m.slice());
  ECHANGE.ouvert[0][1] = 'Balise : « Je suis Cafe-du-coin, ouvert »';
  ECHANGE.ouvert.forEach(m => { if (m[4] === 3) m[3] = 'Il lit tout : la demande DHCP, le nom de votre téléphone, puis chaque site visité sans HTTPS.'; });
  A.association = e => {
    const film = W.film(), L = 760, XT = 150, XB = 610, y0 = 64, dy = 27; let mode = 'wpa3', n = 0, dit; const z = sv('g'), svg = W.svg(L, 64 + 15 * dy + 16, 'Échange entre le téléphone et la borne', z), espion = el('p', { class: 'wf-esp' });
    const fond = () => { const M = ECHANGE[mode]; svg.setAttribute('viewBox', `0 0 ${L} ${y0 + M.length * dy + 16}`); z.replaceChildren(); W.plus(z, W.txt(XT, 22, 'Téléphone de Sèna', { class: 'gx-f' }), W.txt(XB, 22, mode === 'ouvert' ? 'Borne du café' : 'Box Sô', { class: 'gx-f' }), sv('line', { x1: XT, x2: XT, y1: 34, y2: y0 + M.length * dy, class: 'gx-b' }), sv('line', { x1: XB, x2: XB, y1: 34, y2: y0 + M.length * dy, class: 'gx-b' })); };
    const ligne = (m, k, x) => { const y = y0 + k * dy, de = m[0] === 't' ? XT : XB, a = m[0] === 't' ? XB : XT, c = de + (a - de) * x, cl = 'wf-f' + (m[4] ? ' e' + m[4] : ''); const chiffre = mode !== 'ouvert' && (m[4] === 3 || /4\/4/.test(m[1])); return sv('g', { class: 'wf-l' + (chiffre ? ' chiffre' : '') }, sv('line', { x1: de, x2: c, y1: y, y2: y, class: cl }), x === 1 ? sv('path', { d: m[0] === 't' ? `M${a - 9} ${y - 5}L${a} ${y}L${a - 9} ${y + 5}` : `M${a + 9} ${y - 5}L${a} ${y}L${a + 9} ${y + 5}`, class: cl }) : null, x === 1 ? W.txt((XT + XB) / 2, y - 6, (chiffre ? '🔒 ' : '') + m[1], { class: 'wf-tx' }) : null); };
    const montrer = k => { const m = ECHANGE[mode][k]; dit([el('b', {}, `${k + 1}/${ECHANGE[mode].length}. `), m[2]], /Danger/.test(m[3]) ? 'mal' : ''); RX.mettre(espion, el('b', {}, 'L\'espion à côté, avec une carte Wi-Fi qui écoute tout : '), m[3]); espion.className = 'wf-esp' + (/Danger|lit tout/.test(m[3]) ? ' mal' : ''); };
    const suivant = async () => { const M = ECHANGE[mode]; if (n >= M.length) return; const k = n++; film.debut(); const t = sv('g'); W.plus(z, t); await film.va(520, x => t.replaceChildren(ligne(M[k], k, x))); t.replaceChildren(ligne(M[k], k, 1)); montrer(k); if (n === M.length) dit([el('b', {}, 'Connecté. '), mode === 'wpa3' ? 'Avec WPA3, l\'espion a tout enregistré, et il n\'en tire rien.' : mode === 'wpa2' ? 'Avec WPA2, tout le trafic est chiffré… mais l\'espion repart avec de quoi attaquer le mot de passe chez lui. D\'où l\'intérêt d\'un mot de passe long, et de WPA3.' : 'Sur un réseau ouvert, rien n\'est chiffré par le Wi-Fi. Seuls HTTPS, ou un VPN, protègent ce que vous faites.'], mode === 'wpa3' ? 'bon' : 'mal'); };
    const tout = async () => { while (n < ECHANGE[mode].length) { const avant = n; await suivant(); if (n === avant) return; await film.va(350); } };
    const zero = () => { film.debut(); n = 0; fond(); dit('Appuyez sur « Message suivant » pour voir le premier échange.'); RX.mettre(espion, ''); espion.className = 'wf-esp'; };
    dit = W.monter(e, 'Se connecter à un réseau Wi-Fi', [W.seg('Sécurité', [['wpa3', 'WPA3'], ['wpa2', 'WPA2'], ['ouvert', 'Ouvert']], mode, v => { mode = v; zero(); }), W.btn('Message suivant', suivant, true), W.btn('Tout jouer', tout), W.btn('Recommencer', zero)], svg, espion); zero(); return film;
  };
  /* ---------- Dijkstra : comment un routeur OSPF calcule ses chemins ---------- */
  A.dijkstra = e => {
    const N = { cot: ['Cotonou', 110, 262], pno: ['Porto-Novo', 320, 262], abo: ['Abomey', 210, 150], pkou: ['Parakou', 440, 140], djg: ['Djougou', 590, 236], nati: ['Natitingou', 660, 62] };
    const E = [['cot', 'pno', 1], ['cot', 'abo', 4], ['pno', 'abo', 2], ['abo', 'pkou', 5], ['pno', 'pkou', 8], ['pkou', 'nati', 3], ['pkou', 'djg', 2], ['djg', 'nati', 2], ['pno', 'djg', 11]];
    let src = 'cot', panne = '', D, prec, fait, cur, dit; const z = sv('g'), svg = W.svg(760, 330, 'Six routeurs et le coût de chaque lien', z), tb = el('div', { class: 'dj-tb' });
    const liens = () => E.filter(l => `${l[0]}-${l[1]}` !== panne), inf = d => d === Infinity ? '∞' : String(d);
    const chemin = k => { const c = [k]; while (prec[c[0]]) c.unshift(prec[c[0]]); return c; };
    const dessiner = () => {
      z.replaceChildren();
      for (const [a, b, c] of E) { const A1 = N[a], B1 = N[b], mort = `${a}-${b}` === panne, arbre = (prec[b] === a && fait.has(b)) || (prec[a] === b && fait.has(a)); W.plus(z, sv('line', { x1: A1[1], y1: A1[2], x2: B1[1], y2: B1[2], class: 'dj-l' + (mort ? ' mort' : arbre ? ' arbre' : '') }), W.txt((A1[1] + B1[1]) / 2, (A1[2] + B1[2]) / 2 - 6, mort ? '✕' : String(c), { class: 'dj-c' + (mort ? ' mort' : '') })); }
      for (const k in N) { const [nom, x, y] = N[k], cl = k === cur ? ' cur' : fait.has(k) ? ' fait' : D[k] < Infinity ? ' front' : ''; W.plus(z, sv('circle', { cx: x, cy: y, r: 24, class: 'dj-n' + cl }), W.txt(x, y + 5, inf(D[k]), { class: 'dj-d' }), W.txt(x, y + 42, nom, { class: 'dj-nom' })); }
      RX.mettre(tb, el('table', { class: 'rt' }, el('thead', {}, el('tr', {}, ['Routeur', 'Distance', 'Chemin', 'Premier saut (ce que garde la table)'].map(t => el('th', {}, t)))), el('tbody', {}, Object.keys(N).filter(k => k !== src).map(k => { const c = D[k] < Infinity ? chemin(k) : null; return el('tr', { class: fait.has(k) ? 'oui' : D[k] < Infinity ? 'peut' : 'non' }, el('td', {}, N[k][0]), el('td', {}, inf(D[k]) + (fait.has(k) ? '' : D[k] < Infinity ? ' (provisoire)' : '')), el('td', {}, c ? c.map(x => N[x][0]).join(' → ') : '—'), el('td', {}, c && c.length > 1 ? N[c[1]][0] : '—')); }))));
    };
    const zero = () => { D = {}; prec = {}; fait = new Set(); cur = null; for (const k in N) D[k] = Infinity; D[src] = 0; dessiner(); dit(`Au départ, ${N[src][0]} ne connaît que lui-même : distance 0. Les autres sont à l'infini (∞). Il possède pourtant la carte complète, avec le coût de chaque lien : c'est la base de données d'OSPF. Appuyez sur « Étape suivante ».`); };
    const etape = () => {
      let u = null; for (const k in N) if (!fait.has(k) && D[k] < Infinity && (u === null || D[k] < D[u])) u = k;
      if (u === null) { cur = null; dessiner(); dit([el('b', {}, 'Terminé. '), `Les liens en couleur forment l'arbre des plus courts chemins, vu de ${N[src][0]}. Sa table de routage ne garde que la dernière colonne du tableau : pour chaque destination, à quel voisin passer le paquet.`]); return false; }
      fait.add(u); cur = u; const maj = [];
      for (const [a, b, c] of liens()) { const v = a === u ? b : b === u ? a : null; if (!v || fait.has(v)) continue; const nd = D[u] + c; if (nd < D[v]) { maj.push(`${N[v][0]} : ${inf(D[v])} → ${nd} (${D[u]} + ${c})`); D[v] = nd; prec[v] = u; } }
      dessiner(); dit([el('b', {}, u === src ? `On commence par ${N[u][0]} lui-même. ` : `${N[u][0]} est le plus proche des routeurs pas encore traités (${D[u]}) : sa distance est maintenant définitive. `), maj.length ? `On regarde ses voisins, et on garde ce qui raccourcit : ${maj.join(' ; ')}.` : 'Passer par lui ne raccourcit le chemin d\'aucun voisin.']); return true;
    };
    const tout = async () => { const f = W.film(); while (etape()) await f.va(W.calme() ? 0 : 700); };
    dit = W.monter(e, 'Le calcul de Dijkstra, pas à pas', [W.seg('Départ', [['cot', 'Cotonou'], ['pkou', 'Parakou'], ['nati', 'Natitingou']], src, v => { src = v; zero(); }), W.seg('Panne', [['', 'Aucune'], ['abo-pkou', 'Abomey–Parakou'], ['pkou-djg', 'Parakou–Djougou']], panne, v => { panne = v; zero(); }), W.btn('Étape suivante', etape, true), W.btn('Tout calculer', tout), W.btn('Recommencer', zero)], svg, tb); zero();
  };
  /* ---------- Contrôle de congestion : la fenêtre de TCP, tour après tour ---------- */
  A.congestion = e => {
    const L = 760, H = 300, X0 = 52, Y0 = 262, MAXT = 40, MAXW = 80, CAP = 64, px = t => X0 + t * (L - X0 - 20) / MAXT, py = w => Y0 - w * (Y0 - 40) / MAXW;
    let algo = 'reno', T, W1, seuil, wmax, tPerte, pts, evts, dit; const z = sv('g'), svg = W.svg(L, H, 'La fenêtre de congestion de TCP, tour après tour', z), bilan = el('p', { class: 'cg-bilan' });
    const dessiner = () => {
      z.replaceChildren();
      for (let w = 0; w <= MAXW; w += 20) W.plus(z, sv('line', { x1: X0, x2: L - 20, y1: py(w), y2: py(w), class: 'cg-grille' }), W.txt(X0 - 8, py(w) + 4, String(w), { class: 'cg-ax', 'text-anchor': 'end' }));
      for (let t = 0; t <= MAXT; t += 10) W.plus(z, W.txt(px(t), Y0 + 18, String(t), { class: 'cg-ax', 'text-anchor': 'middle' }));
      W.plus(z, W.txt(X0 - 40, 16, 'segments en vol (fenêtre de congestion)', { class: 'cg-ax', 'text-anchor': 'start' }), W.txt(L - 20, Y0 + 34, 'temps (en allers-retours)', { class: 'cg-ax', 'text-anchor': 'end' }));
      W.plus(z, sv('line', { x1: X0, x2: L - 20, y1: py(CAP), y2: py(CAP), class: 'cg-cap' }), W.txt(L - 24, py(CAP) + 16, 'capacité du chemin', { class: 'cg-lab cap', 'text-anchor': 'end' }));
      if (seuil < MAXW) W.plus(z, sv('line', { x1: X0, x2: L - 20, y1: py(seuil), y2: py(seuil), class: 'cg-seuil' }), W.txt(L - 24, py(seuil) + 16, `seuil (ssthresh) : ${Math.round(seuil)}`, { class: 'cg-lab', 'text-anchor': 'end' }));
      if (pts.length > 1) W.plus(z, sv('polyline', { points: pts.map(([t, w]) => `${px(t)},${py(Math.min(w, MAXW))}`).join(' '), class: 'cg-w' }));
      for (const [t, k] of evts) { const w = pts.find(p => p[0] === t); if (w) W.plus(z, W.txt(px(t), Math.max(32, py(Math.min(w[1], MAXW)) - 10), k === 'perte' ? '✕' : '⏱', { class: 'cg-ev ' + k })); }
      const [tn, wn] = pts[pts.length - 1]; W.plus(z, sv('circle', { cx: px(tn), cy: py(Math.min(wn, MAXW)), r: 5, class: 'cg-pt' }));
      const moy = pts.length > 1 ? pts.slice(1).reduce((a, p) => a + Math.min(p[1], CAP), 0) / (pts.length - 1) : 0;
      RX.mettre(bilan, pts.length > 1 ? [`Après ${T} allers-retours : fenêtre de `, el('b', {}, String(Math.round(W1))), ` segments. Le chemin a été utilisé à `, el('b', {}, Math.round(100 * moy / CAP) + ' %'), ' en moyenne.'] : ['La connexion vient de s\'ouvrir.']);
    };
    const zero = () => { T = 0; W1 = 10; seuil = Infinity; wmax = 0; tPerte = 0; pts = [[0, W1]]; evts = []; dessiner(); dit(`La connexion s'ouvre. TCP ne sait rien du chemin : ni son débit, ni s'il est encombré. Il commence prudemment, avec une fenêtre de 10 segments, soit environ 14 Ko envoyés avant d'attendre le premier accusé de réception. Algorithme choisi : ${algo === 'reno' ? 'Reno, le classique' : 'CUBIC, celui de Linux, Windows et macOS'}.`); };
    const perte = (auto) => { wmax = W1; if (algo === 'reno') { seuil = Math.max(2, W1 / 2); W1 = seuil; } else { seuil = Math.max(2, W1 * 0.7); W1 = seuil; } tPerte = T; evts.push([T, 'perte']); pts.push([T, W1]); return auto ? `Trop de segments en vol : la file d'attente d'un routeur déborde et un segment est perdu. L'émetteur le remarque grâce à trois accusés de réception en double. ` : 'Un segment se perd en route (un brouillage Wi-Fi, par exemple). '; };
    const tour = () => {
      if (T >= MAXT) { dit([el('b', {}, 'Fin de la démonstration. '), algo === 'reno' ? 'Voyez la scie : Reno monte doucement, se heurte à la capacité, coupe en deux, et recommence. En moyenne, il laisse une partie du chemin inutilisée. Essayez CUBIC pour comparer.' : 'CUBIC remonte vite juste après une perte, ralentit en approchant de l\'ancien maximum, puis accélère à nouveau pour sonder s\'il y a plus de place. Il remplit mieux les liens rapides et lointains.']); return false; }
      T++; let m;
      if (W1 < seuil) { const av = W1; W1 = Math.min(W1 * 2, seuil); m = `Démarrage lent (slow start) : chaque accusé de réception ajoute un segment à la fenêtre, donc elle double à chaque aller-retour : ${Math.round(av)} → ${Math.round(W1)}. Le nom est trompeur : c'est une croissance très rapide.`; }
      else if (algo === 'reno') { W1 += 1; m = `Évitement de congestion : au-dessus du seuil, Reno n'ajoute plus qu'un segment par aller-retour (${Math.round(W1)}). Il s'approche de la limite à petits pas.`; }
      else { const C = 0.4, K = Math.cbrt(wmax * 0.3 / C), t = (T - tPerte) / 4, v = C * Math.pow(t - K, 3) + wmax; const av = W1; W1 = Math.max(W1 + 0.5, v); m = t < K ? `CUBIC remonte vers l'ancien maximum (${Math.round(wmax)}) : vite au début, puis de plus en plus doucement (${Math.round(av)} → ${Math.round(W1)}).` : `CUBIC a dépassé l'ancien maximum sans perte : il accélère pour voir s'il y a plus de place (${Math.round(av)} → ${Math.round(W1)}).`; }
      pts.push([T, W1]);
      if (W1 > CAP + 2) m = perte(true) + (algo === 'reno' ? `Reno divise sa fenêtre par deux : ${Math.round(W1)}, et ce sera aussi le nouveau seuil.` : `CUBIC ne garde que 70 % de sa fenêtre (${Math.round(W1)}) et retient l'ancien maximum (${Math.round(wmax)}) pour y revenir vite.`);
      dessiner(); dit(m); return true;
    };
    const casser = () => { if (T >= MAXT) return; T++; const m = perte(false); pts[pts.length - 1][0] = T; evts[evts.length - 1][0] = T; dessiner(); dit(m + `TCP ne sait pas faire la différence avec un embouteillage : il réduit sa fenêtre quand même, à ${Math.round(W1)}. C'est pour ça que TCP classique est mal à l'aise sur un Wi-Fi ou une 4G qui perdent des paquets.`); };
    const minuterie = () => { if (T >= MAXT) return; T++; wmax = W1; seuil = Math.max(2, W1 / 2); W1 = 1; tPerte = T; evts.push([T, 'delai']); pts.push([T, W1]); dessiner(); dit(`Rien ne revient pendant longtemps : le délai de retransmission (RTO) expire. C'est le pire cas. TCP repart de 1 segment, en démarrage lent, avec un seuil fixé à ${Math.round(seuil)}.`); };
    const tout = async () => { const f = W.film(); while (tour()) await f.va(W.calme() ? 0 : 250); };
    dit = W.monter(e, 'Le contrôle de congestion de TCP', [W.seg('Algorithme', [['reno', 'Reno'], ['cubic', 'CUBIC']], algo, v => { algo = v; zero(); }), W.btn('Aller-retour suivant', tour, true), W.btn('Tout jouer', tout), W.btn('Perdre un segment', casser), W.btn('Délai dépassé', minuterie), W.btn('Recommencer', zero)], svg, bilan); zero();
  };
  /* ---------- TCP + TLS 1.3 contre QUIC : ouverture, perte, changement de réseau ---------- */
  A.quic = e => {
    /* Chaque message : [de ('c' ou 's'), départ en demi-allers-retours, texte, genre]. genre : 'ok' (normal), 'page' (données utiles), 'perdu', 'mort' (connexion cassée). */
    const SC = {
      ouverture: { titre: 'Ouvrir une connexion et demander une page', tcp: [['c', 0, 'SYN'], ['s', 1, 'SYN-ACK'], ['c', 2, 'ACK + ClientHello'], ['s', 3, 'ServerHello, certificat, Finished'], ['c', 4, 'Finished + GET /'], ['s', 5, 'la page', 'page']], quic: [['c', 0, 'Initial : ClientHello'], ['s', 1, 'ServerHello, certificat, Finished'], ['c', 2, 'Finished + GET /'], ['s', 3, 'la page', 'page']], fin: 'Avec TCP, il faut d\'abord ouvrir la connexion (un aller-retour), puis négocier le chiffrement (un deuxième), avant de demander la page (un troisième). QUIC fait les deux premiers en même temps : la page arrive un aller-retour plus tôt. Entre Cotonou et un serveur à Paris, c\'est environ 100 ms de gagnées sur chaque nouvelle connexion.' },
      perte: { titre: 'Trois fichiers en parallèle, et un paquet perdu', premier: true, tcp: [['c', 0, 'GET style.css, app.js, photo.jpg'], ['s', 1, 'style.css', 'perdu'], ['s', 1.7, 'app.js', 'attente'], ['s', 2.4, 'photo.jpg', 'attente'], ['c', 4, 'ACK en double : il manque un morceau'], ['s', 5, 'style.css, renvoyé', 'page']], quic: [['c', 0, 'GET sur les flux 0, 4 et 8'], ['s', 1, 'flux 0 : style.css', 'perdu'], ['s', 1.7, 'flux 4 : app.js', 'page'], ['s', 2.4, 'flux 8 : photo.jpg', 'page'], ['c', 4, 'ACK : il manque le flux 0'], ['s', 5, 'flux 0 : style.css, renvoyé', 'page']], fin: 'TCP ne connaît qu\'un seul flot d\'octets. Le morceau perdu bloque tout ce qui est arrivé derrière lui, même app.js et la photo, qui n\'ont rien à voir : c\'est le blocage en tête de file. QUIC transporte chaque fichier dans son propre flux : seule la feuille de style attend son renvoi, les deux autres sont déjà utilisables.' },
      migration: { titre: 'Le téléphone passe du Wi-Fi à la 4G', tcp: [['s', 0, 'vidéo (par le Wi-Fi)', 'page'], ['s', 2, 'vidéo… le Wi-Fi est coupé', 'mort'], ['c', 3, 'SYN (depuis la 4G)'], ['s', 4, 'SYN-ACK'], ['c', 5, 'ACK + ClientHello'], ['s', 6, 'ServerHello, certificat, Finished'], ['c', 7, 'Finished + GET, reprendre à 3,2 Mo'], ['s', 8, 'vidéo (par la 4G)', 'page']], quic: [['s', 0, 'vidéo (par le Wi-Fi)', 'page'], ['s', 2, 'vidéo… le Wi-Fi est coupé', 'mort'], ['c', 3, 'même identifiant de connexion, PATH_CHALLENGE'], ['s', 4, 'PATH_RESPONSE + la suite de la vidéo', 'page']], fin: 'Une connexion TCP est liée aux deux adresses IP. Quand le téléphone change d\'adresse, elle meurt : il faut tout rouvrir, chiffrement compris, puis redemander la suite. Une connexion QUIC est repérée par son identifiant, pas par les adresses. Le téléphone continue depuis sa nouvelle adresse ; le serveur vérifie juste qu\'il peut le joindre là (PATH_CHALLENGE), et la vidéo reprend après un seul aller-retour.' }
    };
    let sc = 'ouverture', dit; const film = W.film(), z = sv('g'), svg = W.svg(760, 400, 'TCP + TLS contre QUIC, sur une échelle de temps', z), Y = h => 64 + h * 32, COL = [[30, 'TCP + TLS 1.3', 60, 330], [400, 'QUIC', 430, 700]];
    const fleche = (g, [de, t, txt, genre], xc, xs, x) => {
      const [x1, x2] = de === 'c' ? [xc, xs] : [xs, xc], y1 = Y(t), y2 = Y(t + 1), cass = genre === 'perdu' || genre === 'mort', k = cass ? 0.55 : 1, xf = x1 + (x2 - x1) * k * x, yf = y1 + (y2 - y1) * k * x;
      W.plus(g, sv('line', { x1, y1, x2: xf, y2: yf, class: 'qu-f ' + (genre || 'ok') }));
      if (x >= 1) { if (cass) W.plus(g, W.txt(xf, yf + 5, '✕', { class: 'qu-x' })); else W.plus(g, sv('path', { d: `M${x2} ${y2} l${de === 'c' ? -9 : 9} -4 l0 8 z`, class: 'qu-p ' + (genre || 'ok') })); W.plus(g, W.txt((x1 + x2) / 2, (y1 + y2) / 2 - 6, txt, { class: 'qu-t' })); if (genre === 'attente') W.plus(g, W.txt(x2 + 8, y2 + 14, 'reçu, mais bloqué', { class: 'qu-b', 'text-anchor': 'start' })); }
    };
    const cadre = () => { z.replaceChildren(); for (const [x0, nom, xc, xs] of COL) { W.plus(z, W.txt((xc + xs) / 2, 22, nom, { class: 'qu-h' }), W.txt(xc, 44, 'Client', { class: 'qu-a' }), W.txt(xs, 44, 'Serveur', { class: 'qu-a' }), sv('line', { x1: xc, x2: xc, y1: 52, y2: 392, class: 'qu-v' }), sv('line', { x1: xs, x2: xs, y1: 52, y2: 392, class: 'qu-v' })); } for (let r = 0; r <= 5; r++) W.plus(z, W.txt(380, Y(2 * r) + 4, r + ' RTT', { class: 'qu-r' })); };
    const fini = (L, col, premier) => { const P = L.filter(m => m[3] === 'page'), f = premier ? P[0] : P[P.length - 1]; if (!f) return; const [, , xc] = col, y = Y(f[1] + 1), t = `${premier ? '1er fichier utilisable : ' : 'page : '}${String(Math.round((f[1] + 1) / 2 * 100) / 100).replace('.', ',')} RTT`, l = t.length * 6.6 + 14; W.plus(z, sv('rect', { x: xc + 8, y: y + 4, width: l, height: 20, rx: 4, class: 'qu-fin' }), W.txt(xc + 8 + l / 2, y + 18, t, { class: 'qu-ft' })); };
    const jouer = async () => {
      film.debut(); cadre(); const S = SC[sc], E = []; S.tcp.forEach(m => E.push([0, m])); S.quic.forEach(m => E.push([1, m])); E.sort((a, b) => a[1][1] - b[1][1] || a[0] - b[0]);
      dit(`${S.titre}. Le temps descend : chaque ligne horizontale vaut un demi-aller-retour (RTT). À gauche TCP avec TLS 1.3, à droite QUIC.`);
      for (const [i, m] of E) { const [, , xc, xs] = COL[i], g = sv('g'); z.append(g); await film.va(W.calme() ? 0 : 650, x => { g.replaceChildren(); fleche(g, m, xc, xs, x); }); }
      fini(S.tcp, COL[0], S.premier); fini(S.quic, COL[1], S.premier); dit([el('b', {}, 'Résultat. '), S.fin]);
    };
    dit = W.monter(e, 'TCP + TLS contre QUIC', [W.seg('Situation', [['ouverture', 'Ouvrir'], ['perte', 'Un paquet perdu'], ['migration', 'Wi-Fi → 4G']], sc, v => { sc = v; jouer(); }), W.btn('Rejouer', jouer, true)], svg); cadre(); jouer();
  };

  /* ---------- la poignée de main TLS 1.3, et ce qu'en voit un espion ---------- */
  A.tls = e => {
    /* [de, temps en demi-allers-retours, ce que savent les deux bouts, ce que lit l'espion, chiffré ?] */
    const SC = {
      http: { titre: 'Fifamè redemande son panier, en HTTP', m: [['c', 0, 'GET /panier, Cookie: session=00db14f5…', 'GET /panier HTTP/1.1 · Host: marche.reseau.fr · Cookie: session=00db14f55d1ce4a3', false], ['s', 1, '200 OK : {"articles":["gari"],"total":500}', 'HTTP/1.1 200 OK · {"articles":["gari"],"total":500}', false]],
        bouts: 'Un aller-retour et c\'est fini. Mais rien n\'est protégé : ni ce qui est demandé, ni ce qui est répondu, ni le cookie qui prouve qui est Fifamè.',
        espion: 'L\'espion lit tout : l\'adresse demandée, le cookie de session, le contenu du panier. En recopiant le cookie, il devient Fifamè aux yeux du site. Il pourrait aussi changer la réponse en route : rien ne permettrait de s\'en apercevoir.' },
      tls: { titre: 'La même chose en HTTPS (TLS 1.3)', m: [['c', 0, 'ClientHello : versions, suites, clé X25519 (moitié client)', 'ClientHello · SNI : marche.reseau.fr · ALPN : h2, http/1.1', false], ['s', 1, 'ServerHello : suite choisie, clé X25519 (moitié serveur)', 'ServerHello · TLS 1.3', false], ['s', 2, 'certificat, signature (CERT verify), Finished', '17 03 03 05 2a · 9f 3c e1 7a 0b 52 …  (1 322 octets)', true], ['c', 3, 'Finished, puis GET /panier, Cookie: …', '17 03 03 00 35 · 4d a1 08 fe c2 …  (58 octets) · 17 03 03 00 5b · e3 77 …', true], ['s', 4, '200 OK : {"articles":["gari"],"total":500}', '17 03 03 02 3e · 0c 91 5f b4 …  (582 octets)', true]],
        bouts: 'Un seul aller-retour avant de pouvoir parler HTTP. Chaque côté a envoyé une moitié d\'échange de clés : en les combinant, ils obtiennent le même secret, qui n\'a jamais circulé. Le serveur a prouvé qui il est en signant l\'échange avec la clé privée de son certificat.',
        espion: 'L\'espion voit les adresses IP, l\'heure et la taille des messages, et le nom du site dans le ClientHello (le SNI). Tout le reste est du bruit. Et s\'il modifie un seul octet, le contrôle d\'intégrité le détecte et la connexion est coupée.' },
    };
    let sc = 'http', vue = 'bouts', dit; const film = W.film(), z = sv('g'), svg = W.svg(760, 400, 'Une requête HTTP, puis HTTPS, vue par les deux bouts ou par un espion', z), XC = 90, XE = 380, XS = 670, Y = t => 72 + t * 62;
    const cadre = () => { z.replaceChildren(); W.plus(z, W.txt(XC, 24, 'Fifamè', { class: 'qu-h' }), W.txt(XC, 42, 'le client', { class: 'qu-a' }), W.txt(XS, 24, 'Allada', { class: 'qu-h' }), W.txt(XS, 42, 'marche.reseau.fr', { class: 'qu-a' }), sv('line', { x1: XC, x2: XC, y1: 52, y2: 392, class: 'qu-v' }), sv('line', { x1: XS, x2: XS, y1: 52, y2: 392, class: 'qu-v' }));
      if (vue === 'espion') W.plus(z, W.txt(XE, 24, 'L\'espion', { class: 'qu-h tl-e' }), W.txt(XE, 42, 'Wi-Fi, box, opérateur…', { class: 'qu-a' }), sv('line', { x1: XE, x2: XE, y1: 52, y2: 392, class: 'qu-v tl-ev' })); };
    const fleche = (g, [de, t, txt, vu, ch], x) => { const [x1, x2] = de === 'c' ? [XC, XS] : [XS, XC], y1 = Y(t), y2 = Y(t + 1), xf = x1 + (x2 - x1) * x, yf = y1 + (y2 - y1) * x;
      W.plus(g, sv('line', { x1, y1, x2: xf, y2: yf, class: 'qu-f ' + (ch ? 'page' : 'ok') }));
      if (x >= 1) { W.plus(g, sv('path', { d: `M${x2} ${y2} l${de === 'c' ? -9 : 9} -4 l0 8 z`, class: 'qu-p ' + (ch ? 'page' : 'ok') })); const yc = (y1 + y2) / 2, ym = yc - 7, rot = `rotate(${Math.atan2((de === 'c' ? 1 : -1) * (y2 - y1), XS - XC) * 180 / Math.PI} ${XE} ${yc})`; /* le texte suit la pente de la flèche */
        if (vue === 'espion') W.plus(g, W.txt(XE, ym, vu, { class: 'qu-t tl-s' + (ch ? ' tl-c' : ' tl-fuite'), transform: rot })); else W.plus(g, W.txt(XE, ym, (ch ? '🔒 ' : '') + txt, { class: 'qu-t', transform: rot })); } };
    const jouer = async () => { film.debut(); cadre(); const S = SC[sc];
      dit(`${S.titre}. Le temps descend. ${vue === 'espion' ? 'Au milieu, ce que lit quelqu\'un placé sur le chemin.' : 'Au-dessus de chaque flèche, ce que contient le message.'}${sc === 'tls' ? ' La connexion TCP est déjà ouverte.' : ''}`);
      for (const m of S.m) { const g = sv('g'); z.append(g); await film.va(W.calme() ? 0 : 700, x => { g.replaceChildren(); fleche(g, m, x); });
        if (sc === 'tls' && m[1] === 1) { const y = Y(2); W.plus(z, sv('line', { x1: XC, x2: XS, y1: y, y2: y, class: 'tl-k' }), W.txt(XE, y - 6, 'secret partagé : tout ce qui suit est chiffré', { class: 'qu-t tl-kt' })); } }
      dit([el('b', {}, 'Ce qu\'il faut voir. '), S[vue]]); };
    dit = W.monter(e, 'Ce que voit un espion', [W.seg('Protocole', [['http', 'HTTP'], ['tls', 'HTTPS']], sc, v => { sc = v; jouer(); }), W.seg('Regard', [['bouts', 'Les deux bouts'], ['espion', 'Un espion']], vue, v => { vue = v; jouer(); }), W.btn('Rejouer', jouer, true)], svg); cadre(); jouer();
  };

  /* ---------- la NAT : la table de traduction de la box (et celle de l'opérateur) ---------- */
  A.nat = e => {
    const film = W.film(), z = sv('g'), svg = W.svg(760, 312, 'Une maison, sa box et Internet', z), PUBLIC = '82.238.22.47', SITE = '217.70.184.38:80', AFI = '203.0.113.9';
    const N = { pc: [100, 70, 'PC de Sèna', '192.168.0.1'], tel: [100, 160, 'Téléphone', '192.168.0.2'], srv: [100, 250, 'Ouidah, serveur', '192.168.0.80'], box: [305, 160, 'Box', ''], cgn: [470, 160, 'Opérateur (CGNAT)', PUBLIC], web: [668, 80, 'Site de Bio', '217.70.184.38'], vis: [668, 245, 'Afi', AFI] };
    let dit, cg = false, porte = false, ici = null; const T = { box: [], cgn: [] }, tabs = el('div', { class: 'na-ts' });
    const pub = () => cg ? '100.64.0.47' : PUBLIC, a = (k, p) => (k === 'box' ? pub() : N[k][3]) + ':' + p;
    const raz = () => { T.box = porte ? [{ dedans: '192.168.0.80:80', dehors: pub() + ':80', vers: 'tout le monde', fixe: true }] : []; T.cgn = []; ici = null; };
    const tables = () => { tabs.replaceChildren(...['box', 'cgn'].filter(k => k === 'box' || cg).map(k => el('table', { class: 'na-t' }, el('caption', {}, k === 'box' ? 'Table de la box' : 'Table de l\'opérateur'), el('tr', {}, el('th', {}, 'Dedans'), el('th', {}, 'Dehors'), el('th', {}, 'Correspondant')), ...(T[k].length ? T[k].map((r, j) => el('tr', { class: (ici && ici[0] === k && ici[1] === j ? 'ici' : '') + (r.fixe ? ' fixe' : '') }, el('td', {}, r.dedans), el('td', {}, r.dehors), el('td', {}, r.fixe ? 'redirection (fixe)' : r.vers))) : [el('tr', {}, el('td', { colspan: 3, class: 'na-v' }, 'vide'))])))); };
    const boite = k => { const [x, y, nom, ip] = N[k], w = k === 'box' || k === 'cgn' ? 132 : 150; W.plus(z, sv('rect', { x: x - w / 2, y: y - 24, width: w, height: 48, rx: k === 'box' ? 10 : 6, class: 'na-n ' + k }), W.txt(x, y - 4, nom, { class: 'gx-f na-nt' }), W.txt(x, y + 14, k === 'box' ? pub() : ip, { class: 'gx-t na-ip' })); };
    const lien = (u, v) => W.plus(z, sv('line', { x1: N[u][0], y1: N[u][1], x2: N[v][0], y2: N[v][1], class: 'na-l' }));
    const dessiner = () => {
      z.replaceChildren(); W.plus(z, sv('rect', { x: 14, y: 26, width: 380, height: 276, rx: 14, class: 'na-z' }), W.txt(24, 18, 'La maison : 192.168.0.0/24, des adresses privées', { class: 'gx-t', 'text-anchor': 'start' }), sv('rect', { x: 584, y: 26, width: 168, height: 276, rx: 14, class: 'na-z i' }), W.txt(744, 18, 'Internet', { class: 'gx-t', 'text-anchor': 'end' }));
      for (const k of ['pc', 'tel', 'srv']) lien(k, 'box'); const sortie = cg ? 'cgn' : 'box'; if (cg) lien('box', 'cgn'); lien(sortie, 'web'); lien(sortie, 'vis');
      for (const k in N) if (k !== 'cgn' || cg) boite(k); if (porte) W.plus(z, W.txt(N.box[0], N.box[1] + 42, 'port 80 → Ouidah', { class: 'na-pf' })); tables();
    };
    const pq = sv('g', { class: 'na-p' }), pr = sv('rect', { y: -11, height: 22, rx: 5 }), pt = W.txt(0, 4, '', { class: 'na-pt' }); pq.append(pr, pt);
    let lp = 0; const etiq = t => { pt.textContent = t; const l = lp = t.length * 6.3 + 14; pr.setAttribute('x', -l / 2); pr.setAttribute('width', l); }, borne = x => Math.max(lp / 2 + 4, Math.min(756 - lp / 2, x));
    const va = async (u, v, t) => { etiq(t); pq.classList.remove('mort', 'neuf'); if (!pq.parentNode) z.append(pq); const [x1, y1] = N[u], [x2, y2] = N[v]; await film.va(W.calme() ? 0 : 900, x => pq.setAttribute('transform', `translate(${borne(x1 + (x2 - x1) * x)} ${y1 + (y2 - y1) * x})`)); };
    const pause = () => film.va(W.calme() ? 0 : 700, () => { }), neuf = t => { etiq(t); pq.classList.add('neuf'); return pause(); };
    const perdu = async (k, t) => { pq.classList.add('mort'); W.plus(z, W.txt(N[k][0], N[k][1] - 32, '✕ jeté', { class: 'na-x' })); dit(t, 'mal'); await pause(); };
    const libre = (k, ip, p) => { while (T[k].some(r => r.dehors === ip + ':' + p)) p++; return p; };
    const sortie = async (qui, port) => {
      film.debut(); ici = null; dessiner(); const src = a(qui, port); await va(qui, 'box', `${src} → ${SITE}`);
      const p = libre('box', pub(), port); T.box.push({ dedans: src, dehors: pub() + ':' + p, vers: SITE }); ici = ['box', T.box.length - 1]; tables();
      dit(p === port ? `La box remplace l'adresse privée ${N[qui][3]} par la sienne, ${pub()}, et note la correspondance dans sa table.` : `Le port ${port} est déjà pris dans la table par une autre machine : la box prend ${p} à la place. C'est grâce aux ports que des milliers de connexions tiennent derrière une seule adresse.`); await neuf(`${pub()}:${p} → ${SITE}`);
      let q = p, h = 'box'; if (cg) { await va('box', 'cgn', `${pub()}:${p} → ${SITE}`); q = libre('cgn', PUBLIC, 40000 + (p % 1000)); T.cgn.push({ dedans: `${pub()}:${p}`, dehors: `${PUBLIC}:${q}`, vers: SITE }); ici = ['cgn', T.cgn.length - 1]; tables(); dit(`Deuxième traduction, chez l'opérateur : 100.64.0.47 n'est pas une adresse publique. L'opérateur la remplace par ${PUBLIC}, qu'il partage entre des centaines de clients.`); await neuf(`${PUBLIC}:${q} → ${SITE}`); h = 'cgn'; }
      await va(h, 'web', `${PUBLIC}:${q} → ${SITE}`); dit(`Le site de Bio ne voit que ${PUBLIC}:${q}. Il répond à cette adresse.`); await pause();
      await va('web', h, `${SITE} → ${PUBLIC}:${q}`); if (cg) { ici = ['cgn', T.cgn.length - 1]; tables(); dit('L\'opérateur retrouve la ligne dans sa table, et rend le paquet à la box.'); await neuf(`${SITE} → ${pub()}:${p}`); await va('cgn', 'box', `${SITE} → ${pub()}:${p}`); }
      ici = ['box', T.box.findIndex(r => r.dehors === pub() + ':' + p)]; tables(); dit(`La box cherche ${pub()}:${p} dans sa table : c'est ${src}. Elle remet l'adresse d'origine et livre la réponse.`); await neuf(`${SITE} → ${src}`); await va('box', qui, `${SITE} → ${src}`);
      dit([el('b', {}, 'Réponse livrée. '), cg ? 'Deux tables, deux traductions, et ni Sèna ni Bio ne s\'en aperçoivent.' : 'Sèna n\'a rien remarqué. La ligne reste dans la table tant que la connexion vit, puis la box l\'oublie.']);
    };
    const entree = async () => {
      film.debut(); ici = null; dessiner(); const src = `${AFI}:40123`, dst = `${PUBLIC}:80`, h = cg ? 'cgn' : 'box'; await va('vis', h, `${src} → ${dst}`);
      if (cg) return perdu('cgn', 'Le paquet arrive chez l\'opérateur, à qui appartient 82.238.22.47. Sa table ne contient aucune ligne pour le port 80 : il jette le paquet. Votre redirection, sur la box, ne sera jamais consultée. C\'est la limite du CGNAT.');
      const j = T.box.findIndex(r => r.fixe); if (j < 0) return perdu('box', 'Aucune ligne de la table ne correspond : personne dans la maison n\'a rien demandé. La box ne sait pas à qui remettre ce paquet, elle le jette. C\'est pour ça qu\'on dit que la NAT « protège » : par accident.');
      ici = ['box', j]; tables(); dit('La redirection est dans la table : tout ce qui arrive sur le port 80 va chez Ouidah. La box change la destination.'); await neuf(`${src} → 192.168.0.80:80`); await va('box', 'srv', `${src} → 192.168.0.80:80`);
      dit('Ouidah répond. À l\'aller, la destination avait changé ; au retour, c\'est la source que la box doit remettre.'); await va('srv', 'box', `192.168.0.80:80 → ${src}`); await neuf(`${dst} → ${src}`); await va('box', 'vis', `${dst} → ${src}`);
      dit([el('b', {}, 'Le site répond. '), 'Afi croit parler à 82.238.22.47 : il ne saura jamais qu\'une autre machine se cache derrière.']);
    };
    const changer = () => { film.debut(); raz(); pq.remove(); dessiner(); };
    dit = W.monter(e, 'La table de traduction de la box', [W.btn('Sèna visite un site', () => sortie('pc', 51000), true), W.btn('Le téléphone aussi', () => sortie('tel', 51000)), W.btn('Afi visite votre site', entree), W.seg('Redirection du port 80', [[false, 'fermée'], [true, 'ouverte']], false, v => { porte = v; changer(); dit(v ? 'Une ligne fixe est ajoutée à la table : port 80 vers Ouidah.' : 'La redirection est retirée.'); }), W.seg('Opérateur', [[false, 'adresse publique'], [true, 'CGNAT']], false, v => { cg = v; changer(); dit(v ? 'La box n\'a plus qu\'une adresse partagée, 100.64.0.47. L\'opérateur traduit une seconde fois.' : 'La box a sa propre adresse publique.'); })], svg, tabs);
    raz(); dessiner(); dit('Faites sortir un paquet de la maison et regardez la table se remplir. Puis essayez dans l\'autre sens.');
  };
})();

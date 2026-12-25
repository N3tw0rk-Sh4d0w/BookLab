/* Animations : ports, décodeur de trames, arbre des noms. */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el, A = RX.anims, W = RX.W, sv = W.sv, U = RX.util;

  /* ---------- les ports, portes des applications ---------- */
  A.ports = e => {
    const CL = [['Navigateur', 43645, 80, 'demande une page'], ['Messagerie', 51202, 993, 'relève le courrier'], ['Terminal SSH', 38970, 22, 'ouvre une session']], SE = [['Serveur web', 80], ['Serveur de mail', 993], ['Serveur SSH', 22]], film = W.film(), z = sv('g'), svg = W.svg(760, 300, 'Deux machines et leurs ports', z), Y = [78, 150, 222]; let port = CL.map(c => c[1]), dit, ferme = false;
    const G = [], D = []; const boite = (x, t, ip) => z.append(sv('rect', { x, y: 34, width: 190, height: 236, rx: 10, class: 'po-m' }), W.txt(x + 95, 22, t, { class: 'gx-f' }), W.txt(x + 95, 291, ip, { class: 'gx-t' })); boite(10, 'Votre machine', '192.168.0.10'); boite(560, 'Le serveur', '203.0.113.6');
    CL.forEach((c, i) => { const p = W.txt(205, Y[i] + 5, port[i], { class: 'po-n' }), r = sv('rect', { x: 180, y: Y[i] - 14, width: 50, height: 28, rx: 4, class: 'po-p' }), g = sv('g', { class: 'po-a' }, sv('rect', { x: 22, y: Y[i] - 22, width: 148, height: 44, rx: 6 }), W.txt(96, Y[i] + 5, c[0])); W.cliq(g, `${c[0]} ${c[3]}`, () => aller(i)); z.append(g, r, p); G.push({ g, p, r }); }); SE.forEach((c, i) => { const r = sv('rect', { x: 530, y: Y[i] - 14, width: 50, height: 28, rx: 4, class: 'po-p ser' }), g = sv('g', { class: 'po-a fixe' }, sv('rect', { x: 590, y: Y[i] - 22, width: 148, height: 44, rx: 6 }), W.txt(664, Y[i] + 5, c[0])); z.append(g, r, W.txt(555, Y[i] + 5, c[1], { class: 'po-n' })); D.push({ g, r }); });
    const PB = () => { const g = sv('g', { class: 'po-k' }, sv('rect', { x: -62, y: -15, width: 124, height: 30, rx: 5 }), W.txt(0, 5, '')); z.append(g); return g; };
    const aller = async i => { film.debut(); z.querySelectorAll('.po-k').forEach(x => x.remove()); [...G, ...D].forEach(x => x.g.classList.remove('ici')); port[i] = W.hasard(32768, 60999); if (i === 0 && !aller.vu) { port[i] = 43645; aller.vu = true; } G[i].p.textContent = port[i]; G[i].g.classList.add('ici'); dit(`${CL[i][0]} ${CL[i][3]}. Le système lui prête un port libre, ${port[i]}, et la demande vise le port ${CL[i][2]}.`); const k = PB(), tx = k.lastChild, pl = (x, y) => k.setAttribute('transform', `translate(${x} ${y})`); tx.textContent = `${port[i]} → ${CL[i][2]}`; pl(300, Y[i]); await film.va(700); const mur = i === 0 && ferme; await film.va(1300, x => pl(300 + 162 * W.doux(x), Y[i])); if (mur) { k.classList.add('ko'); tx.textContent = `RST → ${port[i]}`; dit('Personne n\'écoute sur le port 80 : le serveur répond par un refus (RST). C\'est le « Connection refused » de curl.', 'mal'); await film.va(1300, x => pl(462 - 162 * W.doux(x), Y[i])); return; } D[i].g.classList.add('ici'); dit(`Le système du serveur lit le port ${CL[i][2]} : c'est pour « ${SE[i][0]} ».`); await film.va(1500); tx.textContent = `${CL[i][2]} → ${port[i]}`; dit(`La réponse échange les deux ports : elle part du ${CL[i][2]} et vise le ${port[i]}.`); await film.va(1500, x => pl(462 - 162 * W.doux(x), Y[i])); dit(`Votre machine lit le port ${port[i]} et remet la réponse à la bonne application : ${CL[i][0].toLowerCase()}. Sans les ports, elle ne saurait pas à qui la donner.`, 'bon'); k.remove(); };
    dit = W.monter(e, 'À qui remettre le message ?', [W.btn('Demander une page', () => aller(0), true), W.seg('Serveur web', [[false, 'Serveur web allumé'], [true, 'éteint']], false, v => { ferme = v; film.debut(); z.querySelectorAll('.po-k').forEach(x => x.remove()); D[0].g.classList.toggle('mort', v); D[0].r.classList.toggle('mort', v); dit(v ? 'Le port 80 est maintenant fermé. Redemandez une page.' : 'Le port 80 est de nouveau ouvert.'); })], svg); dit('Cliquez sur une application, à gauche.'); return film;
  };

  /* ---------- décodeur ---------- */
  const LIVRE = '00 50 56 b0 11 46 00 26 bb 16 21 84 08 00 45 00 00 40 97 ea 40 00 40 06 be 74 0a 08 3f e9 0a 04 90 64 ed d8 1f 90 d0 78 41 24 00 00 00 00 b0 02 ff ff 5e 92 00 00 02 04 05 b4 01 03 03 04 01 01 08 0a 4a 69 8a a3 00 00 00 00 04 02 00 00';
  /* Accepte les copies de Wireshark et de tcpdump -XX : on retire les positions en début de ligne et le texte en fin de ligne. */
  const octets = t => { const L = t.split(/\n/).map(l => l.trim()).filter(Boolean), pos = /^(0x)?[0-9a-f]{4,8}:?\s{1,}(?=[0-9a-f]{2})/i, off = L.length > 1 && L.every(l => pos.test(l)) && /^(0x)?0{4,8}/.test(L[0]); const h = L.map(l => { if (off || /^0x[0-9a-f]{4}:/i.test(l)) { l = l.replace(pos, ''); const m = l.match(/^(?:[0-9a-f]{2,4}\s{1,2})*[0-9a-f]{2,4}(?=\s{2,}|$)/i); if (m) l = m[0]; } return l; }).join(' ').replace(/0x/gi, '').replace(/[\s:,-]/g, ''); if (/[^0-9a-f]/i.test(h)) return { err: `« ${h.match(/[^0-9a-f]/i)[0]} » n'est pas un chiffre hexadécimal.` }; if (h.length % 2) return { err: 'Il manque un chiffre : les octets vont par deux.' }; return { b: Uint8Array.from(h.match(/../g) || [], x => parseInt(x, 16)) }; };
  A.decodeur = e => {
    const vue = new RX.VueTrame({}); let dit; const zone = el('textarea', { rows: 5, spellcheck: 'false', 'aria-label': 'Trame en hexadécimal', class: 'de-t' }, LIVRE);
    const voir = () => { const r = octets(zone.value); if (r.err) { dit(r.err, 'mal'); return; } let b = r.b; if (b.length < 14) { dit('Une trame Ethernet commence par 14 octets au moins : deux adresses MAC et un type.', 'mal'); return; } let note = ''; const ok = b.length >= 64 && RX.codec.crcOk(b); if (!ok) { b = RX.codec.sceller(b); note = ' Les cartes réseau retirent le CRC avant de donner la trame au système : nous l\'avons recalculé.'; } try { vue.afficher(b, null); const p = RX.codec.lire(b); dit([el('b', {}, RX.codec.resume(p) + '.'), note], 'bon'); } catch (x) { dit('Cette trame est coupée ou d\'un type que le décodeur ne connaît pas.', 'mal'); } };
    zone.addEventListener('input', voir); e.classList.add('an-l'); dit = W.monter(e, 'Décodeur de trames', [W.btn('La trame du livre', () => { zone.value = LIVRE; voir(); })], zone, el('div', { class: 'de-v' }, vue.e)); voir(); RX.decoderTexte = octets;
  };

  /* ---------- l'arbre des noms ---------- */
  A.arbredns = e => {
    const N = { '.': [400, 34, null, '.'], fr: [215, 112, '.', 'fr'], com: [468, 112, '.', 'com'], org: [612, 112, '.', 'org'], 'reseau.fr': [140, 194, 'fr', 'reseau'], 'google.fr': [310, 194, 'fr', 'google'], 'google.com': [468, 194, 'com', 'google'], 'wikipedia.org': [612, 194, 'org', 'wikipedia'], 'www.reseau.fr': [90, 280, 'reseau.fr', 'www'], 'ns.reseau.fr': [190, 280, 'reseau.fr', 'ns'], 'www.google.fr': [310, 280, 'google.fr', 'www'], 'www.google.com': [424, 280, 'google.com', 'www'], 'mail.google.com': [516, 280, 'google.com', 'mail'], 'fr.wikipedia.org': [612, 280, 'wikipedia.org', 'fr'] }, F = Object.keys(N).filter(k => N[k][1] === 280), film = W.film(); let sel = 'www.reseau.fr', dit;
    const z = sv('g'), svg = W.svg(760, 320, 'Arbre des noms de domaine', z), gn = {}, gl = {}; const nom = el('p', { class: 'ad-n' }), lst = el('ol', { class: 'cs-l' }); for (const k in N) if (N[k][2]) { const a = N[N[k][2]], b = N[k]; gl[k] = sv('path', { d: `M${a[0]} ${a[1]}C${a[0]} ${a[1] + 45} ${b[0]} ${b[1] - 45} ${b[0]} ${b[1]}`, class: 'ad-l' }); z.append(gl[k]); }
    for (const k in N) { const [x, y, , t] = N[k], l = Math.max(40, t.length * 9.5 + 20), g = sv('g', { class: 'ad-g', transform: `translate(${x} ${y})` }, sv('rect', { x: -l / 2, y: -16, width: l, height: 32, rx: k === '.' ? 16 : 6 }), W.txt(0, 5, t)); if (F.includes(k)) W.cliq(g, k, () => { film.debut(); sel = k; voir(); }); gn[k] = g; z.append(g); } [['racine', 34], ['extensions', 112], ['domaines', 194], ['machines', 280]].forEach(([t, y]) => z.append(W.txt(752, y + 5, t, { 'text-anchor': 'end', class: 'gx-t' })));
    const lignee = k => { const L = []; for (let x = k; x; x = N[x][2]) L.push(x); return L; }, propre = () => { for (const k in N) { gn[k].classList.remove('sur', 'ici'); if (gl[k]) gl[k].classList.remove('sur'); } z.querySelectorAll('.gr-pt').forEach(x => x.remove()); };
    const voir = () => { propre(); const L = lignee(sel); L.forEach(k => { gn[k].classList.add('sur'); if (gl[k]) gl[k].classList.add('sur'); }); RX.mettre(nom, 'De la machine à la racine : ', L.slice(0, -1).map((k, i) => el('b', { style: { '--c': `var(--c${[7, 4, 3][i]})` } }, N[k][3], i < L.length - 2 ? '.' : '')), el('b', { style: { '--c': 'var(--c1)' } }, '.')); lst.replaceChildren(); dit(`Le nom complet se lit de bas en haut : ${sel}. (avec le point final, qui est la racine).`); };
    const resoudre = async () => { film.debut(); voir(); propre(); const L = lignee(sel).reverse().slice(0, -1), dep = [400, 310], c = sv('circle', { r: 8, class: 'gr-pt', cx: dep[0], cy: dep[1] }); z.append(c); dit(`Votre serveur DNS ne connaît pas ${sel}. Il commence par la racine, et redescend l'arbre.`); for (let i = 0; i < L.length; i++) { const k = L[i], p = [N[k][0], N[k][1]], qui = k === '.' ? 'la racine' : k.includes('.') ? `le serveur de ${k}` : `le serveur de .${k}`; await film.va(900, x => { const t = W.doux(x); c.setAttribute('cx', dep[0] + (p[0] - dep[0]) * t); c.setAttribute('cy', dep[1] + (p[1] - dep[1]) * t); }); gn[k].classList.add('ici'); const der = i === L.length - 1, s = der ? null : L[i + 1]; lst.append(el('li', {}, `« Où est ${sel} ? » demandé à ${qui}. `, el('b', {}, der ? 'Il le sait, et donne l\'adresse IP.' : `${k === '.' ? 'Elle' : 'Il'} ne sait pas, mais indique le serveur de ${s.includes('.') ? s : '.' + s}.`))); await film.va(1000); await film.va(700, x => { const t = 1 - W.doux(x); c.setAttribute('cx', dep[0] + (p[0] - dep[0]) * t); c.setAttribute('cy', dep[1] + (p[1] - dep[1]) * t); }); gn[k].classList.remove('ici'); gn[k].classList.add('sur'); } c.remove(); gn[sel].classList.add('sur'); dit(`Trouvé. Votre serveur DNS garde la réponse en mémoire : la prochaine fois, il ne demandera rien à personne.`, 'bon'); };
    dit = W.monter(e, 'L\'arbre des noms', [W.btn('Résoudre ce nom', resoudre, true)], svg, nom, lst); voir(); return film;
  };

  /* ---------- le trajet d'un e-mail : le vrai, l'imposteur, le sosie (mêmes machines que le laboratoire « mail ») ---------- */
  A.courrier = e => {
    const P = { exp: [88, 62], srv: [215, 250], dns: [380, 62], mx: [545, 250], moi: [672, 62] }, LG = 128, HT = 46; /* en haut les appareils des personnes et le DNS, en bas les serveurs de courrier */
    const mxq = [{ f: 'srv', t: 'dns', l: 'MX de lagune.example ?', vide: true, li: 'Il demande d\'abord au DNS quel serveur reçoit le courrier de lagune.example…' }, { f: 'dns', t: 'srv', l: '10 mx.lagune.example', vide: true, li: '… c\'est mx.lagune.example : Grand-Popo.' }];
    const releve = [{ f: 'moi', t: 'mx', l: 'IMAP 993 · TLS', vide: true, li: 'Plus tard, le portable d\'Ablavi relève le courrier en IMAP, chiffré, avec son mot de passe.' }, { f: 'mx', t: 'moi', l: 'le message', li: 'Le message s\'affiche dans sa messagerie.' }];
    const SC = {
      vrai: { titre: 'Fifamè écrit à Ablavi', exp: ['Fifamè', 'son téléphone'], srv: ['Bohicon', 'mx1.reseau.fr'], pas: [
        { f: 'exp', t: 'srv', l: 'SMTP 587 · mot de passe', li: 'Le téléphone de Fifamè dépose le message chez Bohicon, le serveur de reseau.fr : port 587, chiffré, mot de passe exigé. C\'est la soumission.' },
        { tampon: 'signé reseau.fr', li: 'Bohicon signe le message avec la clé privée DKIM de reseau.fr.' }, ...mxq,
        { f: 'srv', t: 'mx', l: 'SMTP 25 · STARTTLS', li: 'Bohicon livre le message à Grand-Popo, de serveur à serveur, sur le port 25.' },
        { f: 'mx', t: 'dns', l: 'TXT de reseau.fr ?', vide: true, li: 'Grand-Popo lit dans le DNS ce que publie reseau.fr : sa règle SPF, sa clé DKIM, sa politique DMARC.' }, { f: 'dns', t: 'mx', l: 'mx -all · clé ed25519 · p=reject', vide: true },
        { tests: [['SPF', 'pass', 'bon', 'l\'adresse 203.0.113.3 est bien celle d\'un MX de reseau.fr'], ['DKIM', 'pass', 'bon', 'la signature correspond à la clé publiée'], ['DMARC', 'pass', 'bon', 'le From annonce reseau.fr, et c\'est bien reseau.fr qui a été vérifié']] }, ...releve],
        fin: ['Trois vérifications au vert : le message vient bien de reseau.fr, et personne ne l\'a modifié en route.', 'bon'] },
      faux: { titre: '07:35 : quelqu\'un se fait passer pour la banque', srv: ['Escroc', '192.0.2.66'], pas: [
        { tampon: 'From: banque.example', li: 'Une machine inconnue, 192.0.2.66, rédige un message et écrit « From: info@banque.example ». Rien ne l\'en empêche : ce n\'est qu\'une ligne de texte.' }, ...mxq,
        { f: 'srv', t: 'mx', l: 'SMTP 25', li: 'Elle se connecte directement à Grand-Popo.' },
        { f: 'mx', t: 'dns', l: 'TXT de banque.example ?', vide: true, li: 'Grand-Popo consulte ce que publie banque.example…' }, { f: 'dns', t: 'mx', l: 'ip4:203.0.113.7 -all · p=reject', vide: true },
        { tests: [['SPF', 'none', '', 'l\'enveloppe annonce courriel-gratuit.example, qui ne publie aucune règle'], ['DKIM', 'none', '', 'aucune signature de banque.example'], ['DMARC', 'fail', 'mal', 'rien ne prouve que le message vient de banque.example, qui demande p=reject']] },
        { refus: '550 : refusé (DMARC)', li: 'Grand-Popo refuse le message avant même de l\'accepter. Il n\'atteindra jamais la boîte d\'Ablavi.' }],
        fin: ['Refusé. Ablavi ne verra jamais ce message : seule une ligne du journal de Grand-Popo en garde la trace.', 'bon'] },
      sosie: { titre: '08:41 : le même, avec un domaine sosie', srv: ['Escroc', '192.0.2.66'], pas: [
        { tampon: 'signé banque-exemple.fr', li: 'Une heure plus tard, la même machine revient. L\'escroc a acheté banque-exemple.fr, un nom qui ressemble à celui de la banque. Il écrit en son nom et signe avec sa propre clé DKIM.' }, ...mxq,
        { f: 'srv', t: 'mx', l: 'SMTP 25 · STARTTLS', li: 'Il se connecte à Grand-Popo, proprement, en TLS.' },
        { f: 'mx', t: 'dns', l: 'TXT de banque-exemple.fr ?', vide: true, li: 'Grand-Popo consulte ce que publie banque-exemple.fr…' }, { f: 'dns', t: 'mx', l: 'ip4:192.0.2.66 -all · p=none', vide: true },
        { tests: [['SPF', 'pass', 'bon', '192.0.2.66 est autorisé… par l\'escroc lui-même'], ['DKIM', 'pass', 'bon', 'signé avec la clé que l\'escroc a publiée'], ['DMARC', 'pass', 'bon', 'le From annonce banque-exemple.fr, et c\'est bien ce domaine qui est vérifié']] }, ...releve],
        fin: ['Tout est au vert, et c\'est pourtant un faux. Les vérifications disent quel domaine a envoyé le message, pas si ce domaine est honnête : banque-exemple.fr n\'est pas banque.example.', 'mal'] },
    };
    let sc = 'vrai', dit; const film = W.film(), z = sv('g'), svg = W.svg(760, 350, 'Le trajet d\'un e-mail, de l\'expéditeur à la boîte de réception', z), lst = el('ol', { class: 'cs-l' }), N = {};
    const boite = (k, [a, b]) => { const [x, y] = P[k], g = sv('g', { class: 'ad-g', transform: `translate(${x} ${y})` }, sv('rect', { x: -LG / 2, y: -HT / 2, width: LG, height: HT, rx: k === 'dns' ? 23 : 7 }), W.txt(0, -3, a, { class: 'cr-n' }), W.txt(0, 14, b, { class: 'qu-a' })); N[k] = g; z.append(g); };
    const bord = (a, b) => { const [x1, y1] = P[a], [x2, y2] = P[b], dx = x2 - x1, dy = y2 - y1, k = Math.min(dx ? (LG / 2 + 4) / Math.abs(dx) : 9, dy ? (HT / 2 + 4) / Math.abs(dy) : 9); return [x1 + dx * k, y1 + dy * k, x2 - dx * k, y2 - dy * k]; };
    const enveloppe = () => sv('g', { class: 'cr-env' }, sv('rect', { x: -12, y: -8, width: 24, height: 16, rx: 2 }), sv('path', { d: 'M-12 -8 L0 2 L12 -8' }));
    const cadre = () => { z.replaceChildren(); const S = SC[sc]; if (S.exp) boite('exp', S.exp); boite('srv', S.srv); boite('dns', ['Kétou', 'le DNS']); boite('mx', ['Grand-Popo', 'mx.lagune.example']); boite('moi', ['Ablavi', 'son portable']); };
    const jouer = async () => { film.debut(); cadre(); lst.replaceChildren(); const S = SC[sc]; let env = null, ou = S.exp ? 'exp' : 'srv'; const vus = new Set();
      const poser = k => { if (!env) { env = enveloppe(); z.append(env); } const [x, y] = P[k]; env.setAttribute('transform', `translate(${x} ${y - HT / 2 - 14})`); };
      poser(ou); N[ou].classList.add('ici'); dit(S.titre + '.');
      for (const p of S.pas) {
        if (p.li) lst.append(el('li', {}, p.li));
        if (p.f) { let [x1, y1, x2, y2] = bord(p.f, p.t); const g = sv('g'), ret = vus.has(p.t + '>' + p.f), lg = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / lg, ny = (x2 - x1) / lg; vus.add(p.f + '>' + p.t); if (ret) { /* la réponse passe à côté de la question */ x1 += nx * 8; x2 += nx * 8; y1 += ny * 8; y2 += ny * 8; } z.append(g); N[p.f].classList.add('ici'); const jeton = p.vide ? sv('circle', { r: 5, class: 'cr-q' }) : env; if (p.vide) z.append(jeton);
          await film.va(W.calme() ? 0 : 900, x => { const t = W.doux(x), xx = x1 + (x2 - x1) * t, yy = y1 + (y2 - y1) * t; g.replaceChildren(sv('line', { x1, y1, x2: x1 + (x2 - x1) * x, y2: y1 + (y2 - y1) * x, class: 'qu-f ' + (p.vide ? '' : 'page') })); if (p.vide) { jeton.setAttribute('cx', xx); jeton.setAttribute('cy', yy); } else jeton.setAttribute('transform', `translate(${xx} ${yy - 12})`); });
          const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI, a = Math.abs(ang) > 90 ? ang + 180 : ang, cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, r = a * Math.PI / 180, sg = nx * -Math.sin(r) + ny * Math.cos(r), mx = cx, my = cy; /* l'étiquette se met du côté +n de sa flèche : la question et la réponse ne se chevauchent pas */ W.plus(g, W.txt(mx, my + (sg > 0 ? 16 : -7), p.l, { class: 'qu-t', transform: `rotate(${a} ${mx} ${my})` }));
          if (p.vide) jeton.remove(); else { ou = p.t; poser(ou); } N[p.f].classList.remove('ici'); N[p.f].classList.add('sur'); N[p.t].classList.add('ici'); await film.va(W.calme() ? 0 : 500); N[p.t].classList.remove('ici'); }
        if (p.tampon) { const [x, y] = P[ou]; W.plus(z, W.txt(x, y + HT / 2 + 22, p.tampon, { class: 'qu-t cr-tp' })); await film.va(W.calme() ? 0 : 900); }
        if (p.tests) { const [x, y] = P.mx; for (let i = 0; i < p.tests.length; i++) { const [n, r, c, pq] = p.tests[i]; W.plus(z, W.txt(x, y + HT / 2 + 20 + i * 18, `${n} : ${r}`, { class: 'cr-v ' + c })); lst.append(el('li', {}, el('b', {}, `${n} ${r}`), ' : ', pq, '.')); await film.va(W.calme() ? 0 : 650); } }
        if (p.refus) { const [x, y] = P.mx; W.plus(z, W.txt((x + P.srv[0]) / 2, y + 36, '✕ ' + p.refus, { class: 'cr-v mal' })); env.remove(); N.mx.classList.add('sur'); await film.va(W.calme() ? 0 : 600); }
      }
      dit(S.fin[0], S.fin[1]); };
    dit = W.monter(e, 'Le trajet d\'un e-mail', [W.seg('Message', [['vrai', 'Un vrai'], ['faux', 'Un imposteur'], ['sosie', 'Un sosie']], sc, v => { sc = v; jouer(); }), W.btn('Rejouer', jouer, true)], svg, lst); cadre(); jouer(); return film;
  };
  /* ---------- le pare-feu de Savalou : chaque paquet descend la chaîne input, la première règle qui lui correspond décide ---------- */
  A.parefeu = e => {
    const RG = [
      { t: 'ct state invalid drop', v: 'drop', ok: p => p.etat === 'invalid' },
      { t: 'ct state established,related accept', v: 'accept', ok: p => p.etat === 'established' || p.etat === 'related', etat: true },
      { t: 'iif "lo" accept', v: 'accept', ok: p => p.lo },
      { t: 'tcp dport { 80, 443 } accept', v: 'accept', ok: p => p.pr === 'tcp' && (p.port === 80 || p.port === 443) },
      { t: 'ip saddr 82.238.22.47 tcp dport 22 accept', v: 'accept', ok: p => p.src === '82.238.22.47' && p.port === 22 },
      { t: 'icmp type echo-request accept', v: 'accept', ok: p => p.pr === 'icmp' },
      { t: 'log prefix "nft-refus: "', v: 'log', ok: () => true },
    ];
    const PQ = [
      { qui: 'Un visiteur', src: '41.138.89.12', pr: 'tcp', port: 443, etat: 'new', lib: 'TCP → 443 · SYN', li: 'Quelqu\'un ouvre le site en HTTPS.' },
      { qui: 'Edem', src: '82.238.22.47', pr: 'tcp', port: 22, etat: 'new', lib: 'TCP → 22 · SYN', li: 'Edem se connecte en SSH depuis chez lui.' },
      { qui: 'Kétou (DNS)', src: '9.9.9.9', pr: 'udp', port: 41873, etat: 'established', lib: 'UDP 53 → 41873', li: 'La réponse à une question DNS que Savalou vient de poser. Le port 41873 n\'est ouvert par aucune règle.' },
      { qui: 'Inconnu', src: '198.51.100.23', pr: 'tcp', port: 22, etat: 'new', lib: 'TCP → 22 · SYN', li: 'Un robot essaie le port 22, comme sur des millions d\'autres adresses.' },
      { qui: 'Inconnu', src: '198.51.100.23', pr: 'tcp', port: 3306, etat: 'new', lib: 'TCP → 3306 · SYN', li: 'Puis le port de MySQL, au cas où.' },
    ];
    const SC = { etat: 'Avec la ligne « established »', sans: 'Sans elle' };
    const X0 = 230, LR = 330, Y0 = 46, H = 30; let sc = 'etat', dit;
    const film = W.film(), z = sv('g'), svg = W.svg(760, 340, 'La chaîne input de Savalou : les règles lues de haut en bas', z), lst = el('ol', { class: 'cs-l' });
    const regles = () => RG.filter(r => sc === 'etat' || !r.etat);
    const cadre = () => {
      z.replaceChildren(); const L = regles();
      W.plus(z, W.txt(X0 + LR / 2, 24, 'chain input · policy drop', { class: 'cr-n' }));
      L.forEach((r, i) => { const g = sv('g', { class: 'pf-r', transform: `translate(${X0} ${Y0 + i * H})` }, sv('rect', { width: LR, height: H - 4, rx: 4 }), W.txt(10, 17, r.t, { class: 'pf-t', 'text-anchor': 'start' })); r.g = g; z.append(g); });
      const yp = Y0 + L.length * H; const pol = sv('g', { class: 'pf-r pf-pol', transform: `translate(${X0} ${yp})` }, sv('rect', { width: LR, height: H - 4, rx: 4 }), W.txt(10, 17, 'policy drop : personne n\'a dit oui', { class: 'pf-t', 'text-anchor': 'start' })); z.append(pol); cadre.pol = pol; cadre.yp = yp;
      z.append(sv('g', { class: 'ad-g', transform: 'translate(672 150)' }, sv('rect', { x: -62, y: -40, width: 124, height: 80, rx: 8 }), W.txt(0, -6, 'Savalou', { class: 'cr-n' }), W.txt(0, 12, 'ses programmes', { class: 'qu-a' })));
    };
    const carte = p => sv('g', { class: 'pf-k' }, sv('rect', { x: -95, y: -24, width: 190, height: 48, rx: 6 }), W.txt(0, -5, `${p.qui} · ${p.src}`, { class: 'pf-t' }), W.txt(0, 13, p.lib, { class: 'qu-a' }));
    const jouer = async () => {
      film.debut(); cadre(); lst.replaceChildren(); const L = regles(); let n = 0;
      dit(sc === 'etat' ? 'Cinq paquets arrivent sur Savalou. Chacun descend la liste jusqu\'à la première règle qui lui correspond.' : 'Les mêmes paquets, sans la règle « ct state established,related accept ».');
      for (const p of PQ) {
        L.forEach(r => r.g.classList.remove('oui', 'non', 'vu', 'note')); cadre.pol.classList.remove('oui');
        const k = carte(p); z.append(k); const pose = (x, y) => k.setAttribute('transform', `translate(${x} ${y})`);
        lst.append(el('li', {}, el('b', {}, `${p.qui} (${p.src}), ${p.lib}`), ' : ', p.li));
        let y = 60; pose(110, y); await film.va(W.calme() ? 0 : 500); let fin = null;
        for (const r of L) { const ty = Y0 + L.indexOf(r) * H + 13; await film.va(W.calme() ? 0 : 260, x => { y = y + (ty - y) * W.doux(x); pose(110, y); }); r.g.classList.add('vu');
          if (!r.ok(p)) { r.g.classList.add('non'); await film.va(W.calme() ? 0 : 200); continue; }
          if (r.v === 'log') { r.g.classList.add('note'); lst.lastChild.append(' Noté dans le journal du noyau, puis on continue.'); await film.va(W.calme() ? 0 : 400); continue; }
          r.g.classList.add('oui'); fin = r; break; }
        if (!fin) { await film.va(W.calme() ? 0 : 260, x => { y = y + (cadre.yp + 13 - y) * W.doux(x); pose(110, y); }); cadre.pol.classList.add('oui'); }
        const ok = fin && fin.v === 'accept'; n += ok ? 1 : 0;
        lst.lastChild.append(' ', el('b', { class: ok ? 'bon' : 'mal' }, ok ? `Accepté par « ${fin.t} ».` : fin ? `Jeté par « ${fin.t} ».` : 'Aucune règle ne l\'accepte : la politique le jette, sans réponse.'));
        if (ok) await film.va(W.calme() ? 0 : 700, x => pose(110 + (560 - 110) * W.doux(x), y + (150 - y) * W.doux(x)));
        else { k.classList.add('jete'); await film.va(W.calme() ? 0 : 700, x => { pose(110, y + 30 * x); k.setAttribute('opacity', 1 - x); }); }
        await film.va(W.calme() ? 0 : 500); k.remove();
      }
      dit(sc === 'etat' ? `${n} paquets sur 5 entrent. La réponse du DNS passe alors qu'aucun port n'est ouvert pour elle : le noyau se souvient que Savalou a posé la question.` : `${n} paquets sur 5 seulement. La réponse du DNS est jetée : sans mémoire, le pare-feu ne sait pas qu'elle répond à une question de Savalou. Plus de DNS, plus de mises à jour, plus rien.`, sc === 'etat' ? 'bon' : 'mal');
    };
    dit = W.monter(e, 'Le pare-feu de Savalou', [W.seg('Règles', Object.entries(SC), sc, v => { sc = v; jouer(); }), W.btn('Rejouer', jouer, true)], svg, lst); cadre(); jouer(); return film;
  };
  /* ---------- le tunnel WireGuard : un paquet dans un paquet (mêmes machines que le laboratoire « vpn ») ---------- */
  A.tunnel = e => {
    const P = { edem: [70, 70], box: [225, 70], net: [380, 70], sav: [535, 70], lok: [690, 70] };
    const NOM = { edem: ['Edem', 'wg0 : 10.8.0.2'], box: ['Sô', 'la box (NAT)'], net: ['Internet', 'routeurs, curieux'], sav: ['Savalou', 'wg0 : 10.8.0.1'], lok: ['Lokossa', '10.0.0.2'] };
    const IN = [['int', 'IP 10.8.0.2 → 10.0.0.2'], ['int', 'TCP 51544 → 22 · SSH']];
    const ETAPES = [
      { ou: 'edem', c: IN, li: 'Edem tape ssh admin@10.0.0.2. Le paquet est ordinaire : il part de 10.8.0.2, son adresse dans le tunnel, vers Lokossa. La route de 10.0.0.0/24 mène à wg0.' },
      { ou: 'edem', c: [['ext', 'IP 192.168.0.50 → 203.0.113.20'], ['ext', 'UDP 52784 → 51820'], ['wg', 'WireGuard · données · compteur 7'], ['cache', 'chiffré'], ['cache', 'chiffré']], li: 'WireGuard chiffre le paquet entier, en-tête IP compris, et le glisse dans un datagramme UDP adressé à Savalou. Le paquet d\'origine devient la charge utile d\'un autre.' },
      { ou: 'box', c: [['ext nat', 'IP 82.238.22.47 → 203.0.113.20'], ['ext nat', 'UDP 57806 → 51820'], ['wg', 'WireGuard · données · compteur 7'], ['cache', 'chiffré'], ['cache', 'chiffré']], li: 'La box traduit l\'adresse et le port de départ, comme pour n\'importe quel datagramme UDP. Elle ne sait pas qu\'il y a un tunnel, et n\'a pas besoin de le savoir.' },
      { ou: 'net', c: [['ext', 'IP 82.238.22.47 → 203.0.113.20'], ['ext', 'UDP 57806 → 51820'], ['wg', 'WireGuard · données · compteur 7'], ['cache', '?'], ['cache', '?']], li: 'Sur Internet, un curieux voit qui parle à qui, quand, et combien. Il ne voit ni Lokossa, ni SSH, ni le port 22 : tout cela est à l\'intérieur, chiffré.' },
      { ou: 'sav', c: [['ext', 'IP 82.238.22.47 → 203.0.113.20'], ['ext', 'UDP 57806 → 51820'], ['wg', 'WireGuard · données · compteur 7'], ['int', 'IP 10.8.0.2 → 10.0.0.2'], ['int', 'TCP 51544 → 22 · SSH']], li: 'Savalou reconnaît la session, déchiffre, et vérifie que 10.8.0.2 fait bien partie des AllowedIPs de ce pair. Le compteur, lui, empêche de rejouer un vieux paquet.' },
      { ou: 'sav', c: IN, li: 'L\'emballage est jeté. Pour le noyau de Savalou, le paquet vient d\'arriver par la carte wg0, tout simplement.' },
      { ou: 'lok', c: [['int', 'IP 10.8.0.2 → 10.0.0.2'], ['int', 'TCP 51544 → 22 · SSH']], li: 'Savalou le fait suivre sur son réseau privé. Lokossa reçoit une connexion de 10.8.0.2 et répond à sa passerelle, Savalou, qui refera le chemin dans l\'autre sens.' },
    ];
    let dit; const film = W.film(), z = sv('g'), svg = W.svg(760, 330, 'Un paquet SSH emballé par WireGuard, de la maison d\'Edem jusqu\'à Lokossa', z), lst = el('ol', { class: 'cs-l' }), N = {};
    const cadre = () => {
      z.replaceChildren();
      z.append(sv('path', { d: `M${P.box[0] + 50} 70 L${P.sav[0] - 50} 70`, class: 'tu-tube' }));
      for (const k in P) { const [x, y] = P[k], g = sv('g', { class: 'ad-g', transform: `translate(${x} ${y})` }, sv('rect', { x: -56, y: -24, width: 112, height: 48, rx: k === 'net' ? 24 : 7 }), W.txt(0, -3, NOM[k][0], { class: 'cr-n' }), W.txt(0, 14, NOM[k][1], { class: 'qu-a' })); N[k] = g; z.append(g); }
      for (const [a, b] of [['edem', 'box'], ['net', 'sav'], ['sav', 'lok'], ['box', 'net']]) z.append(sv('line', { x1: P[a][0] + 56, y1: 70, x2: P[b][0] - 56, y2: 70, class: 'ad-l' }));
    };
    const pile = (c, x) => { const g = sv('g', { class: 'tu-p', transform: `translate(${x} 125)` }); c.forEach(([cl, t], i) => g.append(sv('g', { class: 'tu-c ' + cl, transform: `translate(0 ${i * 34})` }, sv('rect', { x: -130, width: 260, height: 30, rx: 4 }), W.txt(0, 20, cl.includes('cache') ? '🔒 ' + t : t, { class: 'tu-t' })))); return g; };
    const jouer = async () => {
      film.debut(); cadre(); lst.replaceChildren(); dit('Un paquet SSH part du portable d\'Edem vers Lokossa, qui n\'a pas d\'adresse publique.'); let pl = null;
      for (const s of ETAPES) {
        Object.values(N).forEach(g => g.classList.remove('ici')); N[s.ou].classList.add('ici');
        const x = Math.min(Math.max(P[s.ou][0], 140), 620), q = pile(s.c, x); if (pl) { pl.remove(); } z.append(q); pl = q; q.setAttribute('opacity', 0);
        await film.va(W.calme() ? 0 : 500, t => q.setAttribute('opacity', t)); lst.append(el('li', {}, s.li)); await film.va(W.calme() ? 0 : 1800);
      }
      Object.values(N).forEach(g => g.classList.remove('ici'));
      dit('Un paquet dans un paquet : l\'intérieur voyage chiffré, l\'extérieur n\'est qu\'une enveloppe UDP ordinaire entre deux adresses publiques.', 'bon');
    };
    dit = W.monter(e, 'Le tunnel, vu de près', [W.btn('Rejouer', jouer, true)], svg, lst); cadre(); jouer(); return film;
  };
  /* ---------- la file d'attente d'une ligne saturée (bufferbloat) ---------- */
  A.file = e => {
    const SC = { libre: 'rclone sans limite', limite: 'Avec --bwlimit' }, N = 12, X0 = 300, Q = 28, YQ = 150, MS = 20; /* une case = une trame = 20 ms d'attente sur la ligne */
    let sc = 'libre', dit; const film = W.film(), z = sv('g'), svg = W.svg(760, 300, 'La file d\'attente devant la ligne de 20 Mbit/s du bureau', z), lst = el('ol', { class: 'cs-l' });
    const boite = (x, y, n, s) => sv('g', { class: 'ad-g', transform: `translate(${x} ${y})` }, sv('rect', { x: -52, y: -22, width: 104, height: 44, rx: 7 }), W.txt(0, -3, n, { class: 'cr-n' }), W.txt(0, 14, s, { class: 'qu-a' }));
    let cases, compte;
    const cadre = () => {
      z.replaceChildren(); z.append(boite(70, 80, 'Akouvi', 'envoie des photos'), boite(70, 220, 'Codjo', 'un simple ping'), boite(200, YQ, 'Couffo', 'le routeur'), boite(700, YQ, 'Internet', ''));
      for (const [y] of [[80], [220]]) z.append(sv('line', { x1: 122, y1: y, x2: 150, y2: YQ + (y < YQ ? -10 : 10), class: 'ad-l' }));
      z.append(sv('rect', { x: X0 - 4, y: YQ - 20, width: N * Q + 8, height: 40, rx: 5, class: 'fi-q' }), W.txt(X0 + N * Q / 2, YQ - 30, 'la file d\'attente de la ligne', { class: 'qu-a' }), sv('line', { x1: X0 + N * Q + 4, y1: YQ, x2: 648, y2: YQ, class: 'fi-l' }), W.txt(610, YQ + 34, '20 Mbit/s', { class: 'qu-a' }));
      cases = []; for (let i = 0; i < N; i++) { const r = sv('rect', { x: X0 + (N - 1 - i) * Q, y: YQ - 14, width: Q - 4, height: 28, rx: 3, class: 'fi-c' }); cases.push(r); z.append(r); }
      compte = W.txt(X0 + N * Q / 2, YQ + 60, '', { class: 'cr-n' }); z.append(compte);
    };
    const peindre = f => cases.forEach((r, i) => { r.setAttribute('class', 'fi-c' + (f[i] === 'a' ? ' ak' : f[i] === 'p' ? ' pi' : '')); });
    const jouer = async () => {
      film.debut(); cadre(); lst.replaceChildren(); const f = []; let ping = -1, attente = 0, t = 0;
      dit(sc === 'libre' ? 'rclone envoie aussi vite que TCP le lui permet : plus vite que la ligne ne peut emporter.' : 'rclone est plafonné à 1 Mio/s, à peu près 8 Mbit/s : moins que ce que la ligne emporte.');
      lst.append(el('li', {}, sc === 'libre' ? 'Chaque trame d\'Akouvi entre dans la file. La ligne n\'en fait sortir qu\'une à la fois, à son rythme : la file se remplit.' : 'Les trames d\'Akouvi arrivent moins vite que la ligne ne les emporte : la file reste presque vide.'));
      for (let pas = 0; pas < 34; pas++) {
        t++; const entre = sc === 'libre' ? 2 : pas % 2 ? 1 : 0; for (let k = 0; k < entre && f.length < N; k++) f.push('a');
        if (pas === 14) { f.push('p'); ping = 0; lst.append(el('li', {}, 'Codjo envoie un ping. Il prend sa place au bout de la file, derrière les photos.')); if (f.length > N) f.splice(N - 1, 1); }
        peindre(f); await film.va(W.calme() ? 0 : 240);
        const sort = f.shift(); if (ping >= 0) { attente += MS; compte.textContent = `le ping de Codjo attend depuis ${attente} ms`; }
        if (sort === 'p') { ping = -1; lst.append(el('li', {}, el('b', { class: attente > 60 ? 'mal' : 'bon' }, `Le ping sort après ${attente} ms d'attente.`), attente > 60 ? ' Il n\'a rien de lourd : il a seulement attendu son tour derrière les photos. Un aller-retour en paie deux fois le prix si l\'autre sens est saturé aussi.' : ' La file était vide : il passe presque aussitôt.')); }
        peindre(f); await film.va(W.calme() ? 0 : 120);
      }
      dit(sc === 'libre' ? `Une ligne saturée a une file pleine, et tout le monde y attend. Rien n'est cassé ; chaque paquet est simplement en retard de ${attente} ms.` : 'La ligne n\'est plus jamais pleine : la file se vide entre deux trames, et le ping de Codjo passe sans attendre.', sc === 'libre' ? 'mal' : 'bon');
    };
    dit = W.monter(e, 'Attendre son tour', [W.seg('Envoi', Object.entries(SC), sc, v => { sc = v; jouer(); }), W.btn('Rejouer', jouer, true)], svg, lst); cadre(); jouer(); return film;
  };
  /* Deux serveurs DHCP répondent à Sèna : le faux, plus proche, gagne la course ; avec le DHCP snooping, le switch l'arrête à la prise. */
  A.snooping = e => {
    const SC = { libre: 'Sans protection', snoop: 'Avec DHCP snooping' }, P = { sena: [95, 150], sw: [330, 150], sota: [625, 66], inc: [625, 238] };
    let sc = 'libre', dit, sous; const film = W.film(), z = sv('g'), svg = W.svg(760, 300, 'Deux serveurs DHCP répondent à la demande de Sèna', z), lst = el('ol', { class: 'cs-l' });
    const boite = (k, n, t, l = 124) => { const [x, y] = P[k], s2 = W.txt(0, 14, t, { class: 'qu-a' }); z.append(sv('g', { class: 'ad-g', transform: `translate(${x} ${y})` }, sv('rect', { x: -l / 2, y: -24, width: l, height: 48, rx: 7 }), W.txt(0, -3, n, { class: 'cr-n' }), s2)); return s2; };
    const cadre = () => {
      z.replaceChildren();
      for (const [a, b] of [['sena', 'sw'], ['sw', 'sota'], ['sw', 'inc']]) z.append(sv('line', { x1: P[a][0], y1: P[a][1], x2: P[b][0], y2: P[b][1], class: 'ad-l' }));
      sous = boite('sena', 'Sèna', 'passerelle : ?', 156); boite('sw', 'Gbégamey', 'le switch', 132); boite('sota', 'Sota', 'le vrai serveur'); boite('inc', 'Inconnu', 'un faux serveur');
      z.append(W.txt(400, 106, sc === 'snoop' ? 'Fa0/1 · de confiance' : 'Fa0/1', { class: 'qu-a sn-port' + (sc === 'snoop' ? ' ok' : '') }), W.txt(350, 202, sc === 'snoop' ? 'Fa0/7 · ordinaire' : 'Fa0/7', { class: 'qu-a sn-port' }));
    };
    const pilule = (t, cl, ou) => { const g = sv('g', { class: 'sn-m ' + cl, transform: `translate(${ou[0]} ${ou[1]})` }), x = W.txt(0, 4, t, { class: 'sn-t' }); const l = Math.round(t.length * 7.4 + 24); g.append(sv('rect', { x: -l / 2, y: -12, width: l, height: 24, rx: 12 }), x); g.mot = x; z.append(g); return g; };
    const aller = (g, C, ms) => film.va(W.calme() ? 0 : ms, x => { const [a, b] = W.surLigne(C, W.doux(x)); g.setAttribute('transform', `translate(${a} ${b})`); });
    const li = (...c) => lst.append(el('li', {}, ...c)), fondre = g => film.va(W.calme() ? 0 : 350, x => g.setAttribute('opacity', 1 - x)).then(() => g.remove());
    const jouer = async () => {
      film.debut(); cadre(); lst.replaceChildren(); dit('Sèna ouvre son portable. Il n\'a pas encore d\'adresse : il la demande à tout le réseau.');
      const d1 = pilule('DHCPDISCOVER · à tous', 'di', P.sena); await aller(d1, [P.sena, P.sw], 900);
      const d2 = pilule('DHCPDISCOVER', 'di', P.sw); d1.mot.textContent = 'DHCPDISCOVER';
      li('C\'est une diffusion : le switch la copie sur toutes ses prises. Les deux serveurs l\'entendent.');
      await Promise.all([aller(d1, [P.sw, P.sota], 1200), aller(d2, [P.sw, P.inc], 700)]); d1.remove(); d2.remove();
      const fo = pilule('OFFER · passerelle 10.20.0.66', 'faux', P.inc);
      li('L\'inconnu est branché tout près et répond sans réfléchir. Sota, au bout d\'un câble plus long, répond un peu après.');
      if (sc === 'libre') {
        await aller(fo, [P.inc, P.sw, P.sena], 1300); await fondre(fo); sous.textContent = 'passerelle : 10.20.0.66'; sous.setAttribute('class', 'qu-a sn-mal');
        li(el('b', { class: 'mal' }, 'Sèna prend la première offre reçue.'), ' Rien ne la distingue d\'une vraie : même format, même port, seule l\'adresse de la passerelle change.');
        const vo = pilule('OFFER · passerelle 10.20.0.1', 'vrai', P.sota); await aller(vo, [P.sota, P.sw, P.sena], 1500);
        li('L\'offre de Sota arrive ensuite. Trop tard : Sèna a déjà choisi, et le dit à tout le réseau.'); await fondre(vo);
        dit('Désormais, tout ce que Sèna envoie vers Internet passe d\'abord par l\'inconnu, qui le relaie. Elle ne remarque rien.', 'mal');
      } else {
        await aller(fo, [P.inc, [514, 201]], 600); fo.classList.add('jete'); fo.mot.textContent = '✗ jetée à la prise Fa0/7'; { const r = fo.querySelector('rect'), l = Math.round(fo.mot.textContent.length * 7.8 + 24); r.setAttribute('x', -l / 2); r.setAttribute('width', l); }
        li('Le switch voit une réponse de serveur arriver par Fa0/7, une prise ordinaire. ', el('b', { class: 'bon' }, 'Il la jette'), ', et le note dans son journal.');
        const vo = pilule('OFFER · passerelle 10.20.0.1', 'vrai', P.sota); await aller(vo, [P.sota, P.sw, P.sena], 1500); await fondre(vo); sous.textContent = 'passerelle : 10.20.0.1'; sous.setAttribute('class', 'qu-a sn-bon');
        li('L\'offre de Sota arrive par Fa0/1, déclarée « de confiance » : elle passe. Au passage, le switch note quelle adresse Sèna a reçue, et sur quelle prise.');
        dit('Le faux serveur parle dans le vide. Le switch a gardé une trace utile : la table des liaisons, qui servira aussi contre les mensonges ARP.', 'bon');
      }
    };
    dit = W.monter(e, 'Deux serveurs répondent', [W.seg('Réseau', Object.entries(SC), sc, v => { sc = v; jouer(); }), W.btn('Rejouer', jouer, true)], svg, lst); cadre(); jouer(); return film;
  };
})();

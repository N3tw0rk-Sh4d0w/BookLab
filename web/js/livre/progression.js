/* Emporter sa progression d'un appareil à l'autre, sans compte et sans serveur.
   - un fichier (enregistrer / ouvrir), qui marche sans connexion ;
   - un QR code qui contient une adresse « …#/reprise/CODE » : l'appareil photo de l'autre téléphone l'ouvre,
     BookLab montre ce que contient le code et l'ajoute à la progression locale si on le demande.
   Le code voyage après le « # » de l'adresse : il n'est jamais envoyé au serveur. On ajoute, on n'efface jamais.
   La lecture et les labos voyagent aussi : la séance n'est terminée, ici comme là-bas, que si tout est vraiment fait. */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el, P = RX.prefs;

  /* Une petite fenêtre de dialogue, réutilisable. Échap ou un clic à côté la ferment. */
  RX.fenetre = (titre, ...contenu) => {
    const d = el('dialog', { class: 'dlg' }, el('div', { class: 'dlg-t' }, el('h2', {}, titre), el('button', { class: 'ib', 'aria-label': 'Fermer', onclick: () => d.close() }, '×')), el('div', { class: 'dlg-c' }, ...contenu));
    d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target === d) d.close(); });
    document.body.append(d); d.showModal(); return d;
  };

  const b64u = { enc: u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)) };
  const passer = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new T('deflate-raw'))).arrayBuffer());
  const chapitres = () => new Set((RX.LIVRE ? RX.LIVRE.parties : []).flatMap(p => p.chapitres.map(c => c.id)));

  /* Ce qui voyage : séances terminées (pour l'affichage), projets, TP, scores, et le détail de la lecture et des labos,
     sous une forme compacte (true = tout est fait ; sinon les secondes de lecture section par section, dans l'ordre
     de la séance, ou les numéros des commandes lancées) pour que le QR code reste lisible. */
  const seances = () => (RX.suivi ? RX.suivi.seances() : []), cmdsDe = k => { const [id, n] = k.split('#'), c = seances().find(x => x.id === id); return c && c.labos && c.labos[+n] ? c.labos[+n][1] : null; };
  const compacter = () => {
    const LE = P.get('lecture', {}), LB = P.get('labos', {}), e = {}, k = {};
    for (const c of seances()) { const T = LE[c.id]; if (!T) continue; const v = (c.mots || []).map(([s, m]) => Math.min(RX.suivi.requis(m), T[s] || 0)); if (!v.some(Boolean)) continue; e[c.id] = (c.mots || []).every(([s, m], i) => v[i] >= RX.suivi.requis(m)) ? true : v; }
    for (const [x, L] of Object.entries(LB)) { const C = cmdsDe(x); if (!C || !L.length) continue; k[x] = C.length && C.every((_, j) => L.includes(j)) ? true : L; }
    return { e, k };
  };
  const etat = () => { const { e, k } = compacter(); return { v: 1, l: Object.keys(P.get('lus', {})), p: Object.keys(P.get('projets', {})), t: Object.keys(P.get('tp', {})), d: P.get('defis', {}), e, k, r: P.get('dernier') || '' }; };
  const compter = e => { const l = e.l || [], c = new Set([...Object.keys(e.e || {}), ...Object.keys(e.k || {}).map(k => k.split('#')[0]), ...Object.keys(e.a || {})]); return { lus: l.length, projets: (e.p || []).length, tp: (e.t || []).length, commencees: [...c].filter(id => !l.includes(id)).length }; };
  const total = n => n.lus + n.projets + n.tp + (n.commencees || 0);
  const phrase = n => [n.lus ? RX.t('{n} {n:séance terminée|séances terminées}', { n: n.lus }) : '', n.projets ? RX.t('{n} {n:projet réussi|projets réussis}', { n: n.projets }) : '', n.tp ? RX.t('{n} {n:TP terminé|TP terminés}', { n: n.tp }) : '', n.commencees ? RX.t('{n} {n:séance commencée|séances commencées}', { n: n.commencees }) : ''].filter(Boolean).join(RX.t(', ')) || RX.t('rien de commencé pour l\'instant');

  /* Le code : « z » + JSON compressé (deflate) en base64 URL, ou « j » + JSON non compressé si le navigateur ne sait pas compresser. */
  const coder = async e => { const u = new TextEncoder().encode(JSON.stringify(e)); if (globalThis.CompressionStream) { try { return 'z' + b64u.enc(await passer(u, CompressionStream)); } catch (x) { /* on passe au code non compressé */ } } return 'j' + b64u.enc(u); };
  const decoder = async s => { let u = b64u.dec(s.slice(1)); if (s[0] === 'z') u = await passer(u, DecompressionStream); else if (s[0] !== 'j') throw new Error('code inconnu'); const e = JSON.parse(new TextDecoder().decode(u)); if (!e || e.v !== 1) throw new Error('version inconnue'); return e; };

  /* Ajoute sans rien effacer : ce qui est déjà fait le reste, un meilleur score remplace un moins bon. Rend ce qui est nouveau. */
  const fusionner = e => {
    const C = chapitres(), maintenant = Date.now(), ok = (k, id) => typeof id === 'string' && (k === 'tp' ? !RX.TP || RX.TP[id] : !C.size || C.has(id)), avant = new Set(Object.keys(P.get('lus', {})));
    const ajouter = (k, ids) => { const o = Object.assign({}, P.get(k, {})); let n = 0; for (const id of ids || []) if (ok(k, id) && !(id in o)) { o[id] = maintenant; n++; } if (n) P.set(k, o); return n; };
    const n = { projets: ajouter('projets', e.p), tp: ajouter('tp', e.t) }, touchees = new Set();
    const D = Object.assign({}, P.get('defis', {})); let nd = 0; for (const [k, v] of Object.entries(e.d || {})) if (typeof v === 'number' && !(D[k] >= v)) { D[k] = v; nd++; } if (nd) P.set('defis', D);
    /* Lecture : le plus long temps passé sur chaque section gagne. */
    const LE = Object.assign({}, P.get('lecture', {})); let nl = 0;
    for (const [id, v] of Object.entries(e.e || {})) { const c = seances().find(x => x.id === id); if (!c || !ok('lus', id)) continue; const m = Object.assign({}, LE[id] || {}); (c.mots || []).forEach(([s, w], i) => { const t = v === true ? RX.suivi.requis(w) : Array.isArray(v) && typeof v[i] === 'number' ? Math.min(RX.suivi.requis(w), v[i]) : 0; if (t > (m[s] || 0)) { m[s] = t; nl++; touchees.add(id); } }); LE[id] = m; }
    if (nl) P.set('lecture', LE);
    /* Labos : les commandes faites ici ou là-bas. */
    const LB = Object.assign({}, P.get('labos', {})); let nb = 0;
    for (const [k, v] of Object.entries(e.k || {})) { const cm = cmdsDe(k); if (!cm || !ok('lus', k.split('#')[0])) continue; const u = new Set(LB[k] || []), t = u.size; (v === true ? (cm.length ? cm.map((_, j) => j) : [-1]) : Array.isArray(v) ? v : []).forEach(x => { if (typeof x === 'number') u.add(x); }); if (u.size > t) { LB[k] = [...u]; nb++; touchees.add(k.split('#')[0]); } }
    if (nb) P.set('labos', LB);
    if (RX.suivi) RX.suivi.synchro(); const L = P.get('lus', {}); n.lus = Object.keys(L).filter(id => !avant.has(id)).length; n.commencees = [...touchees].filter(id => !L[id]).length;
    if (!P.get('dernier') && e.r && ok('lus', e.r)) P.set('dernier', e.r);
    return n;
  };

  const adresse = code => (location.protocol.startsWith('http') ? location.origin + location.pathname : RX.MARQUE.site) + '#/reprise/' + code;
  const enregistrer = () => { const j = JSON.stringify({ app: RX.MARQUE.nom, type: 'progression', date: new Date().toISOString(), etat: etat() }, null, 1), a = el('a', { href: URL.createObjectURL(new Blob([j], { type: 'application/json' })), download: `booklab-progression-${new Date().toISOString().slice(0, 10)}.json` }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  const ouvrir = fin => { const i = el('input', { type: 'file', accept: '.json,application/json', hidden: true }); i.addEventListener('change', () => { const f = i.files[0]; i.remove(); if (!f) return; f.text().then(t => { const o = JSON.parse(t); if (!o || o.type !== 'progression' || !o.etat) throw new Error(); const n = fusionner(o.etat); RX.avis(total(n) ? RX.t('Progression ajoutée : {p}.', { p: phrase(n) }) : RX.t('Rien de nouveau dans ce fichier : tout y était déjà.'), null, null, 6000); if (fin) fin(); }).catch(() => RX.avis(RX.t('Ce fichier n\'est pas une progression BookLab.'), null, null, 6000)); }); document.body.append(i); i.click(); };

  RX.progression = { etat, coder, decoder, fusionner, compter, phrase, enregistrer, ouvrir, adresse };

  /* La fenêtre « Votre progression ». */
  RX.panneauProgression = () => {
    const e = etat(), zone = el('div', { class: 'pg-qr' }, el('p', { class: 'pg-att' }, RX.t('Préparation du QR code…'))), lien = el('input', { class: 'pg-lien', readonly: true, 'aria-label': RX.t('Lien de votre progression') });
    const d = RX.fenetre(RX.t('Votre progression'),
      el('p', {}, RX.t('Sur cet appareil : {p}. Elle est gardée dans ce navigateur seulement : aucun compte, rien n\'est envoyé.', { p: phrase(compter(e)) })),
      el('h3', {}, RX.t('Vers un autre téléphone')), el('p', { class: 'pg-aide' }, RX.t('Visez ce code avec l\'appareil photo de l\'autre téléphone. BookLab s\'y ouvrira et proposera d\'ajouter votre progression.')), zone,
      el('p', { class: 'pg-copie' }, lien, el('button', { class: 'btn', onclick: () => { lien.select(); (navigator.clipboard ? navigator.clipboard.writeText(lien.value) : Promise.reject()).then(() => RX.avis(RX.t('Lien copié.'), null, null, 3000), () => document.execCommand && document.execCommand('copy')); } }, RX.t('Copier le lien'))),
      el('h3', {}, RX.t('Dans un fichier')), el('p', { class: 'pg-aide' }, RX.t('Pour garder une sauvegarde, ou passer par une clé USB. Marche aussi sans connexion.')),
      el('p', { class: 'pg-b' }, el('button', { class: 'btn fort', onclick: enregistrer }, RX.t('Enregistrer dans un fichier')), el('button', { class: 'btn', onclick: () => ouvrir(() => d.close()) }, RX.t('Ouvrir un fichier de progression'))));
    coder(e).then(code => { const u = adresse(code); lien.value = u; try { zone.innerHTML = RX.qrSVG(u, RX.t('QR code de votre progression')); } catch (x) { zone.replaceChildren(el('p', { class: 'pg-att' }, RX.t('Trop de données pour un QR code : utilisez le lien ou le fichier.'))); } });
  };

  /* La page « #/reprise/CODE », ouverte depuis un QR code ou un lien. */
  RX.pageReprise = (page, code, { pied }) => {
    const boite = el('div', { class: 'rp' }, el('h1', {}, RX.t('Reprendre une progression')), el('p', {}, RX.t('Lecture du code…')));
    RX.mettre(page, el('div', { class: 'prg' }, boite, pied()));
    decoder(code || '').then(e => {
      const n = compter(e);
      boite.replaceChildren(el('h1', {}, RX.t('Reprendre une progression')), el('p', {}, RX.t('Ce code vient d\'un autre appareil. Il contient : {p}.', { p: phrase(n) })),
        el('p', { class: 'pg-aide' }, RX.t('Sur cet appareil : {p}. Rien ne sera effacé : ce qui manque ici sera simplement ajouté.', { p: phrase(compter(etat())) })),
        el('p', { class: 'pg-b' }, el('button', { class: 'btn fort', onclick: () => { const m = fusionner(e); RX.avis(total(m) ? RX.t('Progression ajoutée : {p}.', { p: phrase(m) }) : RX.t('Rien de nouveau : tout était déjà sur cet appareil.'), null, null, 6000); location.replace('#/programme'); } }, RX.t('Ajouter à ma progression')), el('a', { class: 'btn', href: '#/' }, 'Annuler')));
    }).catch(() => boite.replaceChildren(el('h1', {}, RX.t('Reprendre une progression')), el('p', {}, RX.t('Ce lien est incomplet ou abîmé. Refaites le QR code sur l\'autre appareil, ou passez par un fichier.')), el('p', { class: 'pg-b' }, el('a', { class: 'btn', href: '#/' }, RX.t('Retour à l\'accueil')))));
  };
})();

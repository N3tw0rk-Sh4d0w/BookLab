/* Emporter sa progression d'un appareil à l'autre, sans compte et sans serveur.
   - un fichier (enregistrer / ouvrir), qui marche sans connexion ;
   - un QR code qui contient une adresse « …#/reprise/CODE » : l'appareil photo de l'autre téléphone l'ouvre,
     BookLab montre ce que contient le code et l'ajoute à la progression locale si on le demande.
   Le code voyage après le « # » de l'adresse : il n'est jamais envoyé au serveur. On ajoute, on n'efface jamais. */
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

  const etat = () => ({ v: 1, l: Object.keys(P.get('lus', {})), p: Object.keys(P.get('projets', {})), t: Object.keys(P.get('tp', {})), d: P.get('defis', {}), a: commencees(), r: P.get('dernier') || '' });
  /* Les séances commencées, sans celles déjà terminées (inutile d'alourdir le QR code). */
  function commencees() { const l = P.get('lus', {}), o = {}; for (const [id, v] of Object.entries(P.get('avance', {}))) if (!l[id] && v > 0) o[id] = Math.min(100, v); return o; }
  const compter = e => ({ lus: (e.l || []).length, projets: (e.p || []).length, tp: (e.t || []).length, commencees: Object.keys(e.a || {}).filter(id => !(e.l || []).includes(id)).length });
  const total = n => n.lus + n.projets + n.tp + (n.commencees || 0);
  const phrase = n => [n.lus ? `${n.lus} séance${n.lus > 1 ? 's' : ''} lue${n.lus > 1 ? 's' : ''}` : '', n.projets ? `${n.projets} projet${n.projets > 1 ? 's' : ''} réussi${n.projets > 1 ? 's' : ''}` : '', n.tp ? `${n.tp} TP terminé${n.tp > 1 ? 's' : ''}` : '', n.commencees ? `${n.commencees} séance${n.commencees > 1 ? 's' : ''} commencée${n.commencees > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ') || 'rien de terminé pour l\'instant';

  /* Le code : « z » + JSON compressé (deflate) en base64 URL, ou « j » + JSON non compressé si le navigateur ne sait pas compresser. */
  const coder = async e => { const u = new TextEncoder().encode(JSON.stringify(e)); if (globalThis.CompressionStream) { try { return 'z' + b64u.enc(await passer(u, CompressionStream)); } catch (x) { /* on passe au code non compressé */ } } return 'j' + b64u.enc(u); };
  const decoder = async s => { let u = b64u.dec(s.slice(1)); if (s[0] === 'z') u = await passer(u, DecompressionStream); else if (s[0] !== 'j') throw new Error('code inconnu'); const e = JSON.parse(new TextDecoder().decode(u)); if (!e || e.v !== 1) throw new Error('version inconnue'); return e; };

  /* Ajoute sans rien effacer : ce qui est déjà fait le reste, un meilleur score remplace un moins bon. Rend ce qui est nouveau. */
  const fusionner = e => {
    const C = chapitres(), maintenant = Date.now(), ok = (k, id) => typeof id === 'string' && (k === 'tp' ? !RX.TP || RX.TP[id] : !C.size || C.has(id));
    const ajouter = (k, ids) => { const o = Object.assign({}, P.get(k, {})); let n = 0; for (const id of ids || []) if (ok(k, id) && !(id in o)) { o[id] = maintenant; n++; } if (n) P.set(k, o); return n; };
    const n = { lus: ajouter('lus', e.l), projets: ajouter('projets', e.p), tp: ajouter('tp', e.t) };
    const D = Object.assign({}, P.get('defis', {})); let nd = 0; for (const [k, v] of Object.entries(e.d || {})) if (typeof v === 'number' && !(D[k] >= v)) { D[k] = v; nd++; } if (nd) P.set('defis', D);
    const A = Object.assign({}, P.get('avance', {})); n.commencees = 0; for (const [id, v] of Object.entries(e.a || {})) if (ok('lus', id) && typeof v === 'number' && v > 0 && !(A[id] >= v)) { A[id] = Math.min(100, Math.floor(v)); n.commencees++; } if (n.commencees) P.set('avance', A);
    if (!P.get('dernier') && e.r && ok('lus', e.r)) P.set('dernier', e.r);
    return n;
  };

  const adresse = code => (location.protocol.startsWith('http') ? location.origin + location.pathname : RX.MARQUE.site) + '#/reprise/' + code;
  const enregistrer = () => { const j = JSON.stringify({ app: RX.MARQUE.nom, type: 'progression', date: new Date().toISOString(), etat: etat() }, null, 1), a = el('a', { href: URL.createObjectURL(new Blob([j], { type: 'application/json' })), download: `booklab-progression-${new Date().toISOString().slice(0, 10)}.json` }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  const ouvrir = fin => { const i = el('input', { type: 'file', accept: '.json,application/json', hidden: true }); i.addEventListener('change', () => { const f = i.files[0]; i.remove(); if (!f) return; f.text().then(t => { const o = JSON.parse(t); if (!o || o.type !== 'progression' || !o.etat) throw new Error(); const n = fusionner(o.etat); RX.avis(total(n) ? `Progression ajoutée : ${phrase(n)}.` : 'Rien de nouveau dans ce fichier : tout y était déjà.', null, null, 6000); if (fin) fin(); }).catch(() => RX.avis('Ce fichier n\'est pas une progression BookLab.', null, null, 6000)); }); document.body.append(i); i.click(); };

  RX.progression = { etat, coder, decoder, fusionner, compter, phrase, enregistrer, ouvrir, adresse };

  /* La fenêtre « Votre progression ». */
  RX.panneauProgression = () => {
    const e = etat(), zone = el('div', { class: 'pg-qr' }, el('p', { class: 'pg-att' }, 'Préparation du QR code…')), lien = el('input', { class: 'pg-lien', readonly: true, 'aria-label': 'Lien de votre progression' });
    const d = RX.fenetre('Votre progression',
      el('p', {}, `Sur cet appareil : ${phrase(compter(e))}. Elle est gardée dans ce navigateur seulement : aucun compte, rien n'est envoyé.`),
      el('h3', {}, 'Vers un autre téléphone'), el('p', { class: 'pg-aide' }, 'Visez ce code avec l\'appareil photo de l\'autre téléphone. BookLab s\'y ouvrira et proposera d\'ajouter votre progression.'), zone,
      el('p', { class: 'pg-copie' }, lien, el('button', { class: 'btn', onclick: () => { lien.select(); (navigator.clipboard ? navigator.clipboard.writeText(lien.value) : Promise.reject()).then(() => RX.avis('Lien copié.', null, null, 3000), () => document.execCommand && document.execCommand('copy')); } }, 'Copier le lien')),
      el('h3', {}, 'Dans un fichier'), el('p', { class: 'pg-aide' }, 'Pour garder une sauvegarde, ou passer par une clé USB. Marche aussi sans connexion.'),
      el('p', { class: 'pg-b' }, el('button', { class: 'btn fort', onclick: enregistrer }, 'Enregistrer dans un fichier'), el('button', { class: 'btn', onclick: () => ouvrir(() => d.close()) }, 'Ouvrir un fichier de progression')));
    coder(e).then(code => { const u = adresse(code); lien.value = u; try { zone.innerHTML = RX.qrSVG(u, 'QR code de votre progression'); } catch (x) { zone.replaceChildren(el('p', { class: 'pg-att' }, 'Trop de données pour un QR code : utilisez le lien ou le fichier.')); } });
  };

  /* La page « #/reprise/CODE », ouverte depuis un QR code ou un lien. */
  RX.pageReprise = (page, code, { pied }) => {
    const boite = el('div', { class: 'rp' }, el('h1', {}, 'Reprendre une progression'), el('p', {}, 'Lecture du code…'));
    RX.mettre(page, el('div', { class: 'prg' }, boite, pied()));
    decoder(code || '').then(e => {
      const n = compter(e);
      boite.replaceChildren(el('h1', {}, 'Reprendre une progression'), el('p', {}, `Ce code vient d'un autre appareil. Il contient : ${phrase(n)}.`),
        el('p', { class: 'pg-aide' }, `Sur cet appareil : ${phrase(compter(etat()))}. Rien ne sera effacé : ce qui manque ici sera simplement ajouté.`),
        el('p', { class: 'pg-b' }, el('button', { class: 'btn fort', onclick: () => { const m = fusionner(e); RX.avis(total(m) ? `Progression ajoutée : ${phrase(m)}.` : 'Rien de nouveau : tout était déjà sur cet appareil.', null, null, 6000); location.replace('#/programme'); } }, 'Ajouter à ma progression'), el('a', { class: 'btn', href: '#/' }, 'Annuler')));
    }).catch(() => boite.replaceChildren(el('h1', {}, 'Reprendre une progression'), el('p', {}, 'Ce lien est incomplet ou abîmé. Refaites le QR code sur l\'autre appareil, ou passez par un fichier.'), el('p', { class: 'pg-b' }, el('a', { class: 'btn', href: '#/' }, 'Retour à l\'accueil'))));
  };
})();

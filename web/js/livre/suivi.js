/* Le suivi de la progression : ce qu'il faut vraiment avoir fait pour qu'une séance compte comme terminée.
   - La lecture : chaque section doit être restée assez longtemps à l'écran pour avoir pu être lue (environ
     8 mots par seconde, 4 s au moins, 4 min au plus). Faire défiler la page jusqu'en bas ne suffit pas.
   - Les activités : chaque labo (toutes les commandes proposées, lancées au moins une fois), le quiz (répondu
     jusqu'au bout), chaque TP de la séance et son projet.
   Le pourcentage d'une séance : moitié lecture, moitié activités (tout pour la lecture s'il n'y a pas d'activité).
   Il n'atteint 100 % que quand tout est fait ; « lus » (séances terminées) en est déduit, jamais coché à la main.
   Préférences : lecture { séance: { section: secondes } }, labos { « séance#n »: [numéros des commandes faites] }. */
(function () {
  'use strict';
  const RX = globalThis.RX, P = RX.prefs;
  const MOTS_PAR_S = 8, MIN = 4, MAX = 240;
  const requis = m => m > 0 ? Math.max(MIN, Math.min(MAX, Math.round(m / MOTS_PAR_S))) : 0;
  const norm = s => String(s).trim().replace(/\s+/g, ' ');
  const attr = s => s.replace(/&quot;/g, '"').replace(/&#x27;/g, '\'').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const seances = () => (RX.LIVRE ? RX.LIVRE.parties : []).flatMap(p => p.chapitres.filter(c => !c.avenir));
  const seance = id => seances().find(c => c.id === id);

  /* Les activités d'une séance, lues une fois pour toutes dans son HTML. */
  const memo = new Map();
  const activites = c => {
    if (memo.has(c.id)) return memo.get(c.id);
    const A = [], titres = [...c.html.matchAll(/<div data-labo="[^"]*"([^>]*)>/g)].map(m => (m[1].match(/data-titre="([^"]*)"/) || [])[1]);
    (c.labos || []).forEach(([, cmds], i) => A.push({ type: 'labo', k: c.id + '#' + i, n: i, cmds: cmds || [], t: titres[i] ? attr(titres[i]) : RX.t('Laboratoire {n}', { n: i + 1 }) }));
    if (/data-quiz /.test(c.html)) A.push({ type: 'quiz', cle: c.id + ':quiz', t: RX.t('Les questions de la séance') });
    for (const id of new Set([...c.html.matchAll(/data-tp="([\w-]+)"/g)].map(m => m[1]))) A.push({ type: 'tp', id, t: RX.TP && RX.TP[id] ? RX.TP[id].titre : id });
    if (c.projet) A.push({ type: 'projet', t: RX.t('Le projet de la séance') });
    memo.set(c.id, A); return A;
  };
  /* Les TP rattachés à une séance : ceux qu'elle contient et ceux que demande son projet. */
  const tpsDe = c => [...new Set([...activites(c).filter(a => a.type === 'tp').map(a => a.id), ...((c.projet && c.projet.tp) || '').split(',').filter(Boolean)])];

  const fait = (c, a) => {
    if (a.type === 'labo') { const L = P.get('labos', {})[a.k] || []; return a.cmds.length ? a.cmds.every((_, j) => L.includes(j)) : L.length > 0; }
    if (a.type === 'quiz') return P.get('defis', {})[a.cle] !== undefined;
    if (a.type === 'tp') return !!P.get('tp', {})[a.id];
    return !!P.get('projets', {})[c.id];
  };

  /* La lecture : la part du temps de lecture nécessaire déjà passée sur chaque section. T remplace le temps enregistré. */
  const lecture = (c, T) => {
    T = T || P.get('lecture', {})[c.id] || {}; let a = 0, b = 0; const reste = [];
    for (const [k, m] of c.mots || []) { const r = requis(m); if (!r) continue; const t = Math.min(r, T[k] || 0); a += t; b += r; if (t < r) reste.push(k); }
    return { part: b ? a / b : 1, reste };
  };

  const etat = (c, T) => {
    if (typeof c === 'string') c = seance(c); if (!c) return null;
    const L = lecture(c, T), A = activites(c).map(a => Object.assign({ ok: fait(c, a) }, a)), f = A.filter(a => a.ok).length;
    const v = A.length ? (L.part + f / A.length) / 2 : L.part, fini = L.part >= 1 && f === A.length;
    return { lecture: L.part, reste: L.reste, activites: A, faites: f, pct: fini ? 100 : Math.min(99, Math.floor(v * 100)), fini, commencee: L.part > 0 || f > 0 };
  };

  /* « lus » suit l'état réel : une séance y entre quand elle est terminée, et en sort si on la remet à zéro. */
  const synchro = () => {
    const l = P.get('lus', {}), n = {}; let chg = false;
    for (const c of seances()) if (etat(c).fini) { n[c.id] = l[c.id] || Date.now(); if (!l[c.id]) chg = true; }
    if (Object.keys(l).some(id => !n[id])) chg = true;
    if (chg) P.set('lus', n); return chg;
  };

  const noterLecture = (id, T) => {
    const c = seance(id); if (!c) return; const R = Object.fromEntries((c.mots || []).map(([k, m]) => [k, requis(m)]));
    const tout = Object.assign({}, P.get('lecture', {})), o = Object.assign({}, tout[id] || {}); let chg = false;
    for (const [k, s] of Object.entries(T)) { if (!(k in R)) continue; const v = Math.min(R[k], Math.round(s)); if (v > (o[k] || 0)) { o[k] = v; chg = true; } }
    if (chg) { tout[id] = o; P.set('lecture', tout); synchro(); }
  };

  /* Une commande tapée (ou lancée par un bouton) dans un labo du livre : on coche celles qui étaient proposées. */
  const commande = (k, noeud, ligne) => {
    const [id, i] = k.split('#'), c = seance(id), a = c && activites(c).find(x => x.k === k); if (!a) return;
    const tout = Object.assign({}, P.get('labos', {})), L = (tout[k] || []).slice(); let chg = false;
    if (!a.cmds.length) { if (!L.length) { L.push(-1); chg = true; } }
    else a.cmds.forEach(([n, cmd], j) => { if (n === noeud && norm(cmd) === norm(ligne) && !L.includes(j)) { L.push(j); chg = true; } });
    if (chg) { tout[k] = L; P.set('labos', tout); synchro(); }
  };

  /* Remettre à zéro : des séances choisies, ou tout le cours. Les réglages (thème, vitesse, réseaux du salon) restent. */
  const sans = (cle, garder) => { const o = P.get(cle, {}), n = {}; for (const [k, v] of Object.entries(o)) if (garder(k)) n[k] = v; P.set(cle, n); };
  const raz = ids => {
    const S = new Set(ids), tps = new Set(ids.flatMap(id => { const c = seance(id); return c ? tpsDe(c) : []; }));
    for (const cle of ['lecture', 'projets', 'lus', 'avance']) sans(cle, k => !S.has(k));
    sans('labos', k => !S.has(k.split('#')[0])); sans('defis', k => !S.has(k.split(':')[0])); sans('tp', k => !tps.has(k));
    if (S.has(P.get('dernier'))) P.set('dernier', ''); synchro();
  };
  const razTout = () => { for (const cle of ['lecture', 'labos', 'defis', 'tp', 'projets', 'lus', 'avance']) P.set(cle, {}); P.set('dernier', ''); };

  RX.suivi = { requis, activites, tpsDe, etat, lecture, synchro, noterLecture, commande, raz, razTout, seances };
})();

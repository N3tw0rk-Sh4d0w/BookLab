/* La langue de la page. Le français est la langue d'origine : partout, le texte français sert de clé de traduction.
   RX.t('Séance {n}', { n: 3 }) rend la phrase dans la langue choisie, ou le français s'il manque une traduction.
   Pluriel : {n:séance|séances} prend la première forme pour 0 et 1 en français, pour 1 seulement en anglais.
   Les dictionnaires sont dans js/langues/<code>.js (RX.TRAD.<code> = { 'texte français': 'traduction' }) ;
   une traduction peut aussi être une fonction (v => texte), pour une phrase qui change de forme.
   Où lire la langue : une page publiée la porte en elle (RX.LANGUE_PAGE, posé par outils/construire.py : une page
   par langue, fr à la racine, en/ et zh/ à côté) ; en travail (web/index.html), ?lang=en dans l'adresse, sinon la
   préférence « langue », sinon le français. */
(function () {
  'use strict';
  const RX = globalThis.RX = globalThis.RX || {};
  const LANGUES = RX.LANGUES = {
    fr: { nom: 'Français', court: 'FR', locale: 'fr-FR' },
    en: { nom: 'English', court: 'EN', locale: 'en-GB' },
    zh: { nom: '中文', court: '中文', locale: 'zh-CN' },
  };
  const web = typeof location !== 'undefined' && typeof document !== 'undefined';
  let L = RX.LANGUE_PAGE;
  if (!LANGUES[L]) {
    let q = null, p = null;
    if (web) { try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { /* adresse illisible */ } try { p = (JSON.parse(localStorage.getItem('rx-prefs')) || {}).langue; } catch (e) { /* stockage interdit */ } }
    L = LANGUES[q] ? q : LANGUES[p] ? p : 'fr';
    /* En travail, le contenu traduit est un fichier à part, chargé ici, avant celui du français (qui ne remplacera pas RX.LIVRE). */
    if (web && L !== 'fr' && document.currentScript && document.readyState === 'loading') document.write('<script src="js/livre/contenu-' + L + '.js"><\/script>');
  }
  RX.LANGUE = L;
  /* Le nom, la signature, les nouveautés… : marque.js est écrit en français, on le traduit une fois pour toutes. */
  const M = RX.MARQUE, D0 = (RX.TRAD || {})[L];
  if (M && D0 && L !== 'fr') { const t = s => D0[s] || s; for (const k of ['sujet', 'complet', 'signature', 'sousTitre', 'description']) M[k] = t(M[k]); M.accroche = M.accroche.map(t); M.nouveautes = M.nouveautes.map(t); M.auteur.role = t(M.auteur.role); }
  RX.locale = LANGUES[L].locale;
  if (web) document.documentElement.lang = L === 'zh' ? 'zh-Hans' : L;

  /* Le contenu du livre : chaque fichier contenu*.js appelle RX.poserLivre. Celui de la langue de la page gagne. */
  RX.LIVRES = RX.LIVRES || {};
  RX.poserLivre = (l, livre) => { livre.langue = l; RX.LIVRES[l] = livre; if (l === L || !RX.LIVRE || (RX.LIVRE.langue !== L && l === 'fr')) RX.LIVRE = livre; };

  const pluriel = (n, l) => l === 'fr' ? Math.abs(n) >= 2 : l === 'zh' ? false : Math.abs(n) !== 1;
  const manque = RX.tManque = new Set();
  RX.t = (s, v) => {
    let r = s;
    if (L !== 'fr') { const D = (RX.TRAD || {})[L] || {}; if (D[s]) r = D[s]; else manque.add(s); }
    if (typeof r === 'function') r = r(v || {});
    if (v) r = r.replace(/\{(\w+)(?::([^{}]*))?\}/g, (m, k, f) => { const x = v[k]; if (f === undefined) return x === undefined ? m : String(x); const [a, b = a] = f.split('|'); return pluriel(+x, L) ? b : a; });
    return r;
  };
  /* Une date lisible dans la langue de la page. */
  RX.date = (d, o = { day: 'numeric', month: 'long', year: 'numeric' }) => new Date(d + 'T12:00:00Z').toLocaleDateString(RX.locale, o);

  /* Le texte écrit en dur dans index.html : data-t traduit le texte, data-ta="aria-label,title,placeholder" ces attributs. */
  RX.traduirePage = racine => {
    if (L === 'fr' || !web) return;
    (racine || document).querySelectorAll('[data-t]').forEach(e => { e.textContent = RX.t(e.textContent.trim()); });
    (racine || document).querySelectorAll('[data-ta]').forEach(e => e.dataset.ta.split(',').forEach(a => { const v = e.getAttribute(a.trim()); if (v) e.setAttribute(a.trim(), RX.t(v)); }));
  };

  /* Changer de langue. Sur le site publié, chaque langue est une page (fr à la racine, en/, zh/) : on y va, en gardant
     l'endroit du livre (#…). Le fichier téléchargé, lui, ne contient qu'une langue : il ouvre le site dans l'autre.
     En travail, on recharge la page avec ?lang=. La progression ne bouge pas : elle est commune à toutes les langues. */
  RX.changerLangue = l => {
    if (!LANGUES[l] || l === L) return;
    if (RX.prefs) RX.prefs.set('langue', l); else try { const d = JSON.parse(localStorage.getItem('rx-prefs')) || {}; d.langue = l; localStorage.setItem('rx-prefs', JSON.stringify(d)); } catch (e) { /* tant pis */ }
    const ici = l === 'fr' ? '' : l + '/';
    if (RX.LANGUE_PAGE) {
      const racine = location.protocol === 'file:' ? (RX.MARQUE && RX.MARQUE.site) : new URL(RX.RACINE || './', location.href).href;
      location.href = racine + ici + location.hash;
    } else { const u = new URL(location.href); u.searchParams.set('lang', l); location.href = u.href; }
  };
})();

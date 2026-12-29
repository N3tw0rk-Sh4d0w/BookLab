/* La page d'accueil : ce qu'est l'application, pour qui, comment se passe le cours, un aperçu qui tourne tout seul,
   puis l'entrée dans le cours (séance par séance) ou dans le salon de simulation (accès libre au simulateur). */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el, P = RX.prefs;

  /* L'aperçu : un vrai réseau, une vraie commande, racontée par le Pas à pas. Personne ne tape : la démonstration
     écrit la commande elle-même, puis recommence. Elle s'arrête quand elle sort de l'écran. */
  function apercu(boite) {
    let sim, lect, film, term, fin = false, minuteur = null, visible = false, tour = 0, fini = 0;
    const CMDS = ['ping -c 1 192.168.1.2', 'traceroute -n 192.168.1.2'];
    const zoneT = el('div', { class: 'ap-term' }), zoneF = el('div', { class: 'ap-film' });
    boite.append(el('div', { class: 'ap-cadre' }, zoneT, zoneF));
    const taper = (t, cmd, k = 0) => { if (fin) return; if (k <= cmd.length) { t.champ.value = cmd.slice(0, k); minuteur = setTimeout(() => taper(t, cmd, k + 1), 70); } else { t.champ.value = ''; t.lancer(cmd); } };
    /* La démonstration recommence toute seule, sauf si on l'a mise en pause. */
    const relancer = ms => { clearTimeout(minuteur); if (!lect.pause) minuteur = setTimeout(lancer, ms); };
    const lancer = () => {
      if (fin) return; clearTimeout(minuteur); fini = 0; if (lect) lect.detruire();
      sim = RX.construire('simple'); lect = new RX.Lecteur(sim); lect.vitesse = 1; lect.lenteur = 1.6; lect.actif = visible;
      film = new RX.VueFilm(lect, { expert: () => false }); const n = sim.noeuds.get('a');
      term = new RX.Terminal(lect, n, {}); term.champ.readOnly = true; term.champ.tabIndex = -1; term.champ.setAttribute('aria-label', RX.t('Démonstration : la commande s\'écrit toute seule'));
      zoneT.replaceChildren(el('div', { class: 'ap-tt' }, el('span', {}, n.nom), el('small', {}, RX.t('démonstration'))), term.e); zoneF.replaceChildren(film.e);
      lect.sur((t, d) => { if (t === 'tty') { term.recevoir(d); film.tty(d); } else if (t === 'groupe') { if (fini) clearTimeout(minuteur); fini = 0; film.montrer(d); }
        else if (t === 'calme') { film.calme(); fini = fini || performance.now(); relancer(14000); }
        else if (t === 'etat') { film._majBoutons(); if (fini) relancer(performance.now() - fini < 200 ? 14000 : 400); } });
      const cmd = CMDS[tour++ % CMDS.length]; minuteur = setTimeout(() => taper(term, cmd), 900);
    };
    const io = new IntersectionObserver(L => { visible = L.some(x => x.isIntersecting); if (lect) { lect.actif = visible; if (visible) lect.reveiller(); } if (visible && !sim) lancer(); }, { threshold: .15 });
    io.observe(boite);
    return { detruire() { fin = true; clearTimeout(minuteur); io.disconnect(); if (lect) lect.detruire(); } };
  }

  /* La démonstration 3D : un vrai ping à travers un routeur, calculé en un instant, puis ouvert dans le voyage en 3D. */
  function demo3D() {
    try {
      const sim = RX.construire('routageok'), d = sim.ji, h = sim.noeuds.get('debian01'), sh = new RX.Shell(h);
      RX.executer(sim, 'debian01', 'ping -c 1 192.168.11.1', { tty: true, sh });
      const V = RX.voyage.construire(sim, d, {}); if (!V) throw new Error('voyage vide');
      new RX.Voyage3D(sim, V, { invite: sh.invite(), sh, lancer: cmd => RX.lancerPourVoyage(sim, 'debian01', sh, cmd) });
    } catch (e) { console.error(e); if (RX.avis) RX.avis(RX.t('La démonstration n\'a pas pu démarrer sur cet appareil. Le salon de simulation, lui, reste ouvert.'), null, null, 6000); }
  }

  RX.pageAccueil = function (page, { CH, LIVRE, garder, pied }) {
    const lus = P.get('lus', {}), pj = P.get('projets', {}), d = P.get('dernier'), c = d && CH.find(x => x.id === d), premier = CH[0];
    const nLus = Object.keys(lus).filter(k => CH.some(x => x.id === k)).length, nPj = Object.keys(pj).filter(k => CH.some(x => x.id === k)).length;
    const tout = LIVRE.parties.flatMap(p => p.chapitres), duree = S => { const m = S.reduce((a, x) => { if (x.minutes !== undefined) return a + x.minutes; const q = /(\d+)\s*(h|min)/.exec(x.duree || ''); return a + (q ? (q[2] === 'h' ? 60 : 1) * +q[1] : 0); }, 0); return m >= 60 ? RX.t('environ {h} h', { h: Math.round(m / 60) }) : RX.t('{m} min', { m }); };
    const btn = (h, t, cl = '') => el('a', { class: 'btn ' + cl, href: h }, t);
    const boite = el('div', { class: 'ld-apercu', role: 'region', 'aria-label': RX.t('Aperçu : une commande racontée pas à pas') });
    const carte = (ico, t, p) => el('article', { class: 'ld-carte' }, el('span', { class: 'ld-ico', 'aria-hidden': 'true' }, ico), el('h3', {}, t), el('p', {}, p));
    const etape = (n, t, p) => el('li', {}, el('b', { class: 'ld-n' }, n), el('div', {}, el('h3', {}, t), el('p', {}, p)));
    RX.mettre(page, el('div', { class: 'ld' },
      el('section', { class: 'ld-hero' },
        el('p', { class: 'ld-sur' }, el('b', {}, RX.t(RX.MARQUE.complet)), ' · ', RX.t(RX.MARQUE.signature)),
        el('div', { class: 'ld-titre' }, el('h1', {}, RX.t(RX.MARQUE.accroche[0]), el('br'), el('span', {}, RX.t(RX.MARQUE.accroche[1]))),
          /* L'icône en grand : même image que le logo de l'en-tête (déjà intégrée au fichier unique). */
          el('img', { class: 'ld-logo', src: (document.querySelector('.marque .logo') || {}).src || 'icons/icon.svg', alt: '', width: 168, height: 168 })),
        el('p', { class: 'ld-sous' }, RX.t(RX.MARQUE.sousTitre)),
        el('p', { class: 'ld-chapo' }, RX.t('Sur une vraie machine, '), el('code', {}, 'ping'), RX.t(' vous répond en une ligne. Ici, vous voyez tout le reste : le paquet qui se fabrique couche par couche, les câbles, les switchs, les routeurs qui le font suivre, la réponse qui revient… et pourquoi chaque ligne s\'affiche dans votre terminal. Et quand vous le voulez, vous suivez le message '), el('strong', {}, RX.t('en 3D')), RX.t(', de l\'intérieur des machines.')),
        el('p', { class: 'ld-b' }, c ? [btn('#/livre/' + c.id, RX.t('Reprendre le cours'), 'fort grand'), el('small', {}, RX.t('Vous en étiez à « {t} »', { t: c.titre }))] : btn(premier ? '#/livre/' + premier.id : '#/livre', RX.t('Commencer le cours'), 'fort grand'), btn('#/labo', RX.t('Entrer dans le salon de simulation'), 'grand'), btn('#/tp', Object.keys(P.get('tp', {})).length ? RX.t('Reprendre les TP') : RX.t('Commencer les TP'), 'grand')),
        el('p', { class: 'ld-mini' }, RX.t('Gratuit, sans inscription. Fonctionne sans connexion, sur ordinateur comme sur téléphone.'), RX.installable && RX.installable() ? [' ', el('button', { class: 'ld-lien', onclick: () => RX.installer() }, RX.t('Installer l\'application'))] : null, RX.nouveautes && RX.MARQUE.nouveautes ? [' · ', el('button', { class: 'ld-lien', onclick: () => RX.nouveautes() }, RX.t('Quoi de neuf ?'))] : null),
        nLus || nPj ? el('p', { class: 'ld-prog' }, [nLus ? RX.t('{n} {n:séance terminée|séances terminées} sur {t}', { n: nLus, t: CH.length }) : '', nPj ? RX.t(' · {n} {n:projet réussi|projets réussis} ★', { n: nPj }) : ''].join('')) : null),

      el('section', { class: 'ld-sec' }, el('h2', {}, RX.t('Un aperçu, sans rien toucher')), el('p', { class: 'ld-intro' }, RX.t('Une vraie commande, sur un vrai petit réseau simulé : regardez-la partir de l\'ordinateur, traverser le switch et le routeur, et revenir. À la fin, chaque morceau de la réponse est relié au paquet d\'où il vient.')), boite),

      el('section', { class: 'ld-sec ld-salon ld-3d' },
        el('div', {}, el('h2', {}, RX.t('Le voyage en 3D : vivez votre commande de l\'intérieur')),
          el('p', {}, RX.t('Après chaque commande, le bouton '), el('b', {}, RX.t('Suivre en 3D')), RX.t(' vous met à la place du message. Vous partez du clavier, vous traversez le programme, le système, la carte réseau, le câble ou les ondes, les switchs et les routeurs, jusqu\'à la machine d\'en face, puis vous revenez avec la réponse. À chaque arrêt, un commentaire clair dit ce qui se passe et pourquoi.')),
          el('p', {}, RX.t('À côté, votre terminal se remplit au moment exact où chaque ligne s\'affiche en vrai, et celui d\'en face montre ce qui arrive chez le destinataire. Vous voyez le routeur baisser le compteur de sauts de 64 à 63, puis ce même '), el('code', {}, 'ttl=63'), RX.t(' apparaître à l\'écran : la ligne n\'est plus un mystère, c\'est la trace d\'un voyage que vous avez suivi.')),
          el('p', {}, RX.t('Une commande longue ? Le mode '), el('b', {}, 'l\'essentiel'), RX.t(' ne garde que les moments clés. Pas de carte graphique ? Une vue simple prend le relais, sur tous les appareils. Et la commande suivante se tape sans quitter la 3D, dans le terminal de la fenêtre.')),
          el('p', { class: 'ld-b' }, el('button', { class: 'btn fort', onclick: demo3D }, RX.t('Voir la démonstration en 3D')), btn('#/labo', RX.t('L\'essayer dans le salon')))),
        el('ul', { class: 'ld-liste', 'aria-label': RX.t('Ce que montre le voyage en 3D') }, [RX.t('Chaque couche qui ferme, puis rouvre, son enveloppe'), RX.t('Les bits sur le support, un par un, avec leur signal'), RX.t('Les tables consultées en chemin : routage, voisins, switch'), RX.t('Votre terminal et celui d\'en face, au même rythme'), RX.t('Chaque ligne affichée, expliquée morceau par morceau')].map(t => el('li', {}, t)))),

      el('section', { class: 'ld-sec' }, el('h2', {}, RX.t('Pour qui ?')),
        el('div', { class: 'ld-cartes' },
          carte('◔', RX.t('Vous débutez'), RX.t('Aucun prérequis. On part de zéro : à quoi sert un réseau, ce qu\'est une adresse, comment un message trouve son chemin. Le ton reste simple, les schémas font le reste.')),
          carte('◑', RX.t('Vous étudiez'), RX.t('BTS, BUT, licence, préparation d\'une certification : tout le socle TCP/IP, des câbles jusqu\'au Web, avec des travaux pratiques corrigés automatiquement.')),
          carte('◕', RX.t('Vous êtes du métier'), RX.t('Technicien, développeur, administrateur : le mode Expert montre les octets, les en-têtes, les tables, et les commandes Linux et Windows de tous les jours.')),
          carte('●', RX.t('Vous êtes curieux'), RX.t('Vous voulez enfin comprendre ce qui se passe entre le moment où vous tapez une adresse et celui où la page s\'affiche. C\'est exactement le voyage qu\'on suit ici.')))),

      el('section', { class: 'ld-sec' }, el('h2', {}, RX.t('Comment se passe le cours')),
        el('ol', { class: 'ld-etapes' },
          etape(1, RX.t('Vous lisez'), RX.t('Une séance à la fois, dans l\'ordre. Chaque idée arrive avec un schéma qui se déroule étape par étape, à votre rythme.')),
          etape(2, RX.t('Vous pratiquez, au bon moment'), RX.t('Quand la théorie est en place, la séance vous donne la main : des questions, des schémas à manipuler, et un terminal pour taper vous-même les commandes. Pas avant.')),
          etape(3, RX.t('Vous validez'), RX.t('Chaque séance se termine par son projet : un quiz et des exercices vérifiés automatiquement. Une barre montre où vous en êtes : la séance n\'est terminée que lue en entier, sans vous presser, avec ses labos, ses questions et son projet faits. Chaque niveau finit par un projet plus costaud.'))),
        el('p', { class: 'ld-b' }, btn(c ? '#/livre/' + c.id : premier ? '#/livre/' + premier.id : '#/livre', c ? RX.t('Reprendre le cours') : RX.t('Commencer par la séance 1'), 'fort'))),

      el('section', { class: 'ld-sec ld-salon' },
        el('div', {}, el('h2', {}, RX.t('Le salon de simulation')), el('p', {}, RX.t('Envie de tester tout de suite, ou de revenir sur une notion ? Le salon de simulation est un espace libre : choisissez un réseau prêt à l\'emploi, ou construisez le vôtre, tapez vos commandes, et regardez-les se dérouler pas à pas.')),
          el('p', {}, RX.t('Les commandes essentielles y sont toutes racontées : '), ['ping', 'traceroute', 'ip', 'ifconfig', 'ss', 'netstat', 'arp', 'dig', 'host', 'nslookup', 'curl', 'wget', 'ssh', 'nc', 'telnet', 'dhclient', 'arping', 'tcpdump'].map((x, i) => [i ? ', ' : '', el('code', {}, x)]), RX.t(', et côté Windows '), ['ipconfig', 'tracert', 'arp -a', 'route print', 'netstat'].map((x, i) => [i ? ', ' : '', el('code', {}, x)]), '.'),
          el('p', { class: 'ld-b' }, btn('#/labo', RX.t('Entrer dans le salon'), 'fort'), btn('#/tp', RX.t('Voir les travaux pratiques')))),
        el('ul', { class: 'ld-liste', 'aria-label': RX.t('Ce que montre le salon') }, [RX.t('Le chemin dessiné, appareil par appareil'), RX.t('Chaque couche qui ajoute ou retire son enveloppe'), RX.t('Les tables consultées : routage, ARP, switch, NAT'), RX.t('La trame octet par octet, en mode Expert'), RX.t('Chaque ligne du terminal, expliquée et reliée à sa source'), RX.t('Et, sur demande, le voyage en 3D')].map(t => el('li', {}, t)))),

      el('section', { class: 'ld-sec' }, el('h2', {}, RX.t('Le parcours, de zéro à très bon')), el('p', { class: 'ld-intro' }, RX.t('{n} niveaux, {s} séances courtes. Vous commencez sans rien savoir ; à la fin, vous concevez, sécurisez et dépannez le réseau d\'une entreprise.', { n: LIVRE.parties.length, s: tout.length })),
        el('ol', { class: 'ld-niv' }, LIVRE.parties.map(p => { const S = p.chapitres, f = S.filter(x => lus[x.id]).length; return el('li', {}, el('span', { class: 'ld-nn' }, String(p.n)), el('div', {}, el('h3', {}, p.titre), el('p', { html: p.desc || '' }), el('small', {}, RX.t('{n} séances', { n: S.length }) + ` · ${duree(S)}` + (f ? RX.t(' · {f} {f:terminée|terminées}', { f }) : '') + (S.every(x => x.avenir) ? RX.t(' · à venir') : '')))); })),
        el('p', { class: 'ld-b' }, btn('#/programme', RX.t('Voir le programme détaillé')))),

      el('section', { class: 'ld-sec ld-inst' }, el('h2', {}, RX.t('À emporter partout')),
        el('p', {}, RX.t('BookLab s\'installe comme une application, sur ordinateur comme sur téléphone, et marche ensuite sans connexion. Il existe aussi en un seul fichier, à partager par clé USB ou par message. Votre progression vous suit d\'un appareil à l\'autre par un QR code, sans compte.')),
        el('p', { class: 'ld-b' }, el('button', { class: 'btn fort', onclick: () => RX.installer() }, location.protocol.startsWith('http') ? RX.t('Installer ou télécharger') : RX.t('Utiliser sans connexion')), el('button', { class: 'btn', onclick: () => RX.panneauProgression() }, RX.t('Transférer ma progression')))),
      el('section', { class: 'ld-sec ld-auteur' }, el('h2', {}, RX.t('Qui a fait BookLab ?')),
        el('p', {}, el('b', {}, RX.MARQUE.auteur.nom), ` (${RX.MARQUE.auteur.alias}). ` + RX.t(RX.MARQUE.auteur.role) + ' ' + RX.t('BookLab est gratuit, son code est libre, et le cours est partagé sous licence Creative Commons.')),
        el('p', { class: 'ld-b' }, btn('#/apropos', RX.t('À propos, licences et contact')), el('a', { class: 'btn', href: RX.MARQUE.auteur.contact, target: '_blank', rel: 'noopener' }, RX.t('Signaler une erreur')))),
      pied()));
    garder(apercu(boite));
  };
})();

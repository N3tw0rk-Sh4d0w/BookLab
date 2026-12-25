/* La page d'accueil : ce qu'est l'application, pour qui, comment se passe le cours, un aperçu qui tourne tout seul,
   puis l'entrée dans le cours (séance par séance) ou dans le salon de simulation (accès libre au simulateur). */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el, P = RX.prefs;

  /* L'aperçu : un vrai réseau, une vraie commande, racontée par le Pas à pas. Personne ne tape : la démonstration
     écrit la commande elle-même, puis recommence. Elle s'arrête quand elle sort de l'écran. */
  function apercu(boite) {
    let sim, lect, film, term, fin = false, minuteur = null, visible = false, tour = 0;
    const CMDS = ['ping -c 1 192.168.1.2', 'traceroute -n 192.168.1.2'];
    const zoneT = el('div', { class: 'ap-term' }), zoneF = el('div', { class: 'ap-film' });
    boite.append(el('div', { class: 'ap-cadre' }, zoneT, zoneF));
    const taper = (t, cmd, k = 0) => { if (fin) return; if (k <= cmd.length) { t.champ.value = cmd.slice(0, k); minuteur = setTimeout(() => taper(t, cmd, k + 1), 70); } else { t.champ.value = ''; t.lancer(cmd); } };
    const lancer = () => {
      if (fin) return; clearTimeout(minuteur); if (lect) lect.detruire();
      sim = RX.construire('simple'); lect = new RX.Lecteur(sim); lect.vitesse = 1; lect.lenteur = 1.6; lect.actif = visible;
      film = new RX.VueFilm(lect, { expert: () => false }); const n = sim.noeuds.get('a');
      term = new RX.Terminal(lect, n, {}); term.champ.readOnly = true; term.champ.tabIndex = -1; term.champ.setAttribute('aria-label', 'Démonstration : la commande s\'écrit toute seule');
      zoneT.replaceChildren(el('div', { class: 'ap-tt' }, el('span', {}, n.nom), el('small', {}, 'démonstration')), term.e); zoneF.replaceChildren(film.e);
      lect.sur((t, d) => { if (t === 'tty') { term.recevoir(d); film.tty(d); } else if (t === 'groupe') film.montrer(d); else if (t === 'calme') { film.calme(); clearTimeout(minuteur); minuteur = setTimeout(lancer, 14000); } });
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
    } catch (e) { console.error(e); if (RX.avis) RX.avis('La démonstration n\'a pas pu démarrer sur cet appareil. Le salon de simulation, lui, reste ouvert.', null, null, 6000); }
  }

  RX.pageAccueil = function (page, { CH, LIVRE, garder, pied }) {
    const lus = P.get('lus', {}), pj = P.get('projets', {}), d = P.get('dernier'), c = d && CH.find(x => x.id === d), premier = CH[0];
    const nLus = Object.keys(lus).filter(k => CH.some(x => x.id === k)).length, nPj = Object.keys(pj).filter(k => CH.some(x => x.id === k)).length;
    const tout = LIVRE.parties.flatMap(p => p.chapitres), duree = S => { const m = S.reduce((a, x) => { const q = /(\d+)\s*(h|min)/.exec(x.duree || ''); return a + (q ? (q[2] === 'h' ? 60 : 1) * +q[1] : 0); }, 0); return m >= 60 ? `environ ${Math.round(m / 60)} h` : `${m} min`; };
    const btn = (h, t, cl = '') => el('a', { class: 'btn ' + cl, href: h }, t);
    const boite = el('div', { class: 'ld-apercu', role: 'region', 'aria-label': 'Aperçu : une commande racontée pas à pas' });
    const carte = (ico, t, p) => el('article', { class: 'ld-carte' }, el('span', { class: 'ld-ico', 'aria-hidden': 'true' }, ico), el('h3', {}, t), el('p', {}, p));
    const etape = (n, t, p) => el('li', {}, el('b', { class: 'ld-n' }, n), el('div', {}, el('h3', {}, t), el('p', {}, p)));
    RX.mettre(page, el('div', { class: 'ld' },
      el('section', { class: 'ld-hero' },
        el('p', { class: 'ld-sur' }, el('b', {}, RX.MARQUE.complet), ' · ', RX.MARQUE.signature),
        el('div', { class: 'ld-titre' }, el('h1', {}, RX.MARQUE.accroche[0], el('br'), el('span', {}, RX.MARQUE.accroche[1])),
          /* L'icône en grand : même image que le logo de l'en-tête (déjà intégrée au fichier unique). */
          el('img', { class: 'ld-logo', src: (document.querySelector('.marque .logo') || {}).src || 'icons/icon.svg', alt: '', width: 168, height: 168 })),
        el('p', { class: 'ld-sous' }, RX.MARQUE.sousTitre),
        el('p', { class: 'ld-chapo' }, 'Sur une vraie machine, ', el('code', {}, 'ping'), ' vous répond en une ligne. Ici, vous voyez tout le reste : le paquet qui se fabrique couche par couche, les câbles, les switchs, les routeurs qui le font suivre, la réponse qui revient… et pourquoi chaque ligne s\'affiche dans votre terminal. Et quand vous le voulez, vous suivez le message ', el('strong', {}, 'en 3D'), ', de l\'intérieur des machines.'),
        el('p', { class: 'ld-b' }, c ? [btn('#/livre/' + c.id, 'Reprendre le cours', 'fort grand'), el('small', {}, `Vous en étiez à « ${c.titre} »`)] : btn(premier ? '#/livre/' + premier.id : '#/livre', 'Commencer le cours', 'fort grand'), btn('#/labo', 'Entrer dans le salon de simulation', 'grand'), btn('#/tp', Object.keys(P.get('tp', {})).length ? 'Reprendre les TP' : 'Commencer les TP', 'grand')),
        el('p', { class: 'ld-mini' }, 'Gratuit, sans inscription. Fonctionne sans connexion, sur ordinateur comme sur téléphone.', RX.installable && RX.installable() ? [' ', el('button', { class: 'ld-lien', onclick: () => RX.installer() }, 'Installer l\'application')] : null, RX.nouveautes && RX.MARQUE.nouveautes ? [' · ', el('button', { class: 'ld-lien', onclick: () => RX.nouveautes() }, 'Quoi de neuf ?')] : null),
        nLus || nPj ? el('p', { class: 'ld-prog' }, [nLus ? `${nLus} séance${nLus > 1 ? 's' : ''} terminée${nLus > 1 ? 's' : ''} sur ${CH.length}` : '', nPj ? ` · ${nPj} projet${nPj > 1 ? 's' : ''} réussi${nPj > 1 ? 's' : ''} ★` : ''].join('')) : null),

      el('section', { class: 'ld-sec' }, el('h2', {}, 'Un aperçu, sans rien toucher'), el('p', { class: 'ld-intro' }, 'Une vraie commande, sur un vrai petit réseau simulé : regardez-la partir de l\'ordinateur, traverser le switch et le routeur, et revenir. À la fin, chaque morceau de la réponse est relié au paquet d\'où il vient.'), boite),

      el('section', { class: 'ld-sec ld-salon ld-3d' },
        el('div', {}, el('h2', {}, 'Le voyage en 3D : vivez votre commande de l\'intérieur'),
          el('p', {}, 'Après chaque commande, le bouton ', el('b', {}, 'Suivre en 3D'), ' vous met à la place du message. Vous partez du clavier, vous traversez le programme, le système, la carte réseau, le câble ou les ondes, les switchs et les routeurs, jusqu\'à la machine d\'en face, puis vous revenez avec la réponse. À chaque arrêt, un commentaire clair dit ce qui se passe et pourquoi.'),
          el('p', {}, 'À côté, votre terminal se remplit au moment exact où chaque ligne s\'affiche en vrai, et celui d\'en face montre ce qui arrive chez le destinataire. Vous voyez le routeur baisser le compteur de sauts de 64 à 63, puis ce même ', el('code', {}, 'ttl=63'), ' apparaître à l\'écran : la ligne n\'est plus un mystère, c\'est la trace d\'un voyage que vous avez suivi.'),
          el('p', {}, 'Une commande longue ? Le mode ', el('b', {}, 'l\'essentiel'), ' ne garde que les moments clés. Pas de carte graphique ? Une vue simple prend le relais, sur tous les appareils. Et la commande suivante se tape sans quitter la 3D, dans le terminal de la fenêtre.'),
          el('p', { class: 'ld-b' }, el('button', { class: 'btn fort', onclick: demo3D }, 'Voir la démonstration en 3D'), btn('#/labo', 'L\'essayer dans le salon'))),
        el('ul', { class: 'ld-liste', 'aria-label': 'Ce que montre le voyage en 3D' }, ['Chaque couche qui ferme, puis rouvre, son enveloppe', 'Les bits sur le support, un par un, avec leur signal', 'Les tables consultées en chemin : routage, voisins, switch', 'Votre terminal et celui d\'en face, au même rythme', 'Chaque ligne affichée, expliquée morceau par morceau'].map(t => el('li', {}, t)))),

      el('section', { class: 'ld-sec' }, el('h2', {}, 'Pour qui ?'),
        el('div', { class: 'ld-cartes' },
          carte('◔', 'Vous débutez', 'Aucun prérequis. On part de zéro : à quoi sert un réseau, ce qu\'est une adresse, comment un message trouve son chemin. Le ton reste simple, les schémas font le reste.'),
          carte('◑', 'Vous étudiez', 'BTS, BUT, licence, préparation d\'une certification : tout le socle TCP/IP, des câbles jusqu\'au Web, avec des travaux pratiques corrigés automatiquement.'),
          carte('◕', 'Vous êtes du métier', 'Technicien, développeur, administrateur : le mode Expert montre les octets, les en-têtes, les tables, et les commandes Linux et Windows de tous les jours.'),
          carte('●', 'Vous êtes curieux', 'Vous voulez enfin comprendre ce qui se passe entre le moment où vous tapez une adresse et celui où la page s\'affiche. C\'est exactement le voyage qu\'on suit ici.'))),

      el('section', { class: 'ld-sec' }, el('h2', {}, 'Comment se passe le cours'),
        el('ol', { class: 'ld-etapes' },
          etape(1, 'Vous lisez', 'Une séance à la fois, dans l\'ordre. Chaque idée arrive avec un schéma qui se déroule étape par étape, à votre rythme.'),
          etape(2, 'Vous pratiquez, au bon moment', 'Quand la théorie est en place, la séance vous donne la main : des questions, des schémas à manipuler, et un terminal pour taper vous-même les commandes. Pas avant.'),
          etape(3, 'Vous validez', 'Chaque séance se termine par son projet : un quiz et des exercices vérifiés automatiquement. Une barre montre où vous en êtes : la séance n\'est terminée que lue en entier, sans vous presser, avec ses labos, ses questions et son projet faits. Chaque niveau finit par un projet plus costaud.')),
        el('p', { class: 'ld-b' }, btn(c ? '#/livre/' + c.id : premier ? '#/livre/' + premier.id : '#/livre', c ? 'Reprendre le cours' : 'Commencer par la séance 1', 'fort'))),

      el('section', { class: 'ld-sec ld-salon' },
        el('div', {}, el('h2', {}, 'Le salon de simulation'), el('p', {}, 'Envie de tester tout de suite, ou de revenir sur une notion ? Le salon de simulation est un espace libre : choisissez un réseau prêt à l\'emploi, ou construisez le vôtre, tapez vos commandes, et regardez-les se dérouler pas à pas.'),
          el('p', {}, 'Les commandes essentielles y sont toutes racontées : ', ['ping', 'traceroute', 'ip', 'ifconfig', 'ss', 'netstat', 'arp', 'dig', 'host', 'nslookup', 'curl', 'wget', 'ssh', 'nc', 'telnet', 'dhclient', 'arping', 'tcpdump'].map((x, i) => [i ? ', ' : '', el('code', {}, x)]), ', et côté Windows ', ['ipconfig', 'tracert', 'arp -a', 'route print', 'netstat'].map((x, i) => [i ? ', ' : '', el('code', {}, x)]), '.'),
          el('p', { class: 'ld-b' }, btn('#/labo', 'Entrer dans le salon', 'fort'), btn('#/tp', 'Voir les travaux pratiques'))),
        el('ul', { class: 'ld-liste', 'aria-label': 'Ce que montre le salon' }, ['Le chemin dessiné, appareil par appareil', 'Chaque couche qui ajoute ou retire son enveloppe', 'Les tables consultées : routage, ARP, switch, NAT', 'La trame octet par octet, en mode Expert', 'Chaque ligne du terminal, expliquée et reliée à sa source', 'Et, sur demande, le voyage en 3D'].map(t => el('li', {}, t)))),

      el('section', { class: 'ld-sec' }, el('h2', {}, 'Le parcours, de zéro à très bon'), el('p', { class: 'ld-intro' }, `${LIVRE.parties.length} niveaux, ${tout.length} séances courtes. Vous commencez sans rien savoir ; à la fin, vous concevez, sécurisez et dépannez le réseau d'une entreprise.`),
        el('ol', { class: 'ld-niv' }, LIVRE.parties.map(p => { const S = p.chapitres, f = S.filter(x => lus[x.id]).length; return el('li', {}, el('span', { class: 'ld-nn' }, String(p.n)), el('div', {}, el('h3', {}, p.titre), el('p', { html: p.desc || '' }), el('small', {}, `${S.length} séances · ${duree(S)}` + (f ? ` · ${f} terminée${f > 1 ? 's' : ''}` : '') + (S.every(x => x.avenir) ? ' · à venir' : '')))); })),
        el('p', { class: 'ld-b' }, btn('#/programme', 'Voir le programme détaillé'))),

      el('section', { class: 'ld-sec ld-inst' }, el('h2', {}, 'À emporter partout'),
        el('p', {}, 'BookLab s\'installe comme une application, sur ordinateur comme sur téléphone, et marche ensuite sans connexion. Il existe aussi en un seul fichier, à partager par clé USB ou par message. Votre progression vous suit d\'un appareil à l\'autre par un QR code, sans compte.'),
        el('p', { class: 'ld-b' }, el('button', { class: 'btn fort', onclick: () => RX.installer() }, location.protocol.startsWith('http') ? 'Installer ou télécharger' : 'Utiliser sans connexion'), el('button', { class: 'btn', onclick: () => RX.panneauProgression() }, 'Transférer ma progression'))),
      el('section', { class: 'ld-sec ld-auteur' }, el('h2', {}, 'Qui a fait BookLab ?'),
        el('p', {}, el('b', {}, RX.MARQUE.auteur.nom), ` (${RX.MARQUE.auteur.alias}). ${RX.MARQUE.auteur.role} BookLab est gratuit, son code est libre, et le cours est partagé sous licence Creative Commons.`),
        el('p', { class: 'ld-b' }, btn('#/apropos', 'À propos, licences et contact'), el('a', { class: 'btn', href: RX.MARQUE.auteur.contact, target: '_blank', rel: 'noopener' }, 'Signaler une erreur'))),
      pied()));
    garder(apercu(boite));
  };
})();

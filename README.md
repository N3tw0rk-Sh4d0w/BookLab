# BookLab — Réseaux TCP/IP

**Lisez. Tapez. Voyez.**

Un cours interactif pour comprendre les réseaux, couche par couche.

> Tapez une commande. Voyez ce qu'elle fait vraiment.

**Lire en ligne : [n3tw0rk-sh4d0w.github.io/BookLab](https://n3tw0rk-sh4d0w.github.io/BookLab/)** (installable sur ordinateur et téléphone, utilisable sans connexion).

Un cours complet sur les réseaux TCP/IP, en français, en anglais et en chinois, qui se lit comme un livre et se pratique comme un vrai système.
Quand vous tapez `ping`, `curl`, `dig`, `ssh`, `dhclient` ou `ipconfig`, vous voyez tout ce qu'une vraie machine vous cache :
le paquet qui se fabrique couche par couche, les câbles, les switchs, les routeurs et leurs tables, la réponse qui revient,
et pourquoi chaque ligne s'affiche dans votre terminal.

- **Pour qui ?** Les débutants (aucun prérequis), les étudiants (BTS, BUT, licence, certifications), les gens du métier
  (mode Expert : octets, en-têtes, tables) et les curieux.
- **Sans rien installer.** Une page web qui fonctionne hors ligne, sur ordinateur comme sur téléphone, et s'installe comme une application.
  Quand une nouvelle version sort, BookLab vous le dit dès que vous êtes connecté ; elle ne se télécharge que si vous
  choisissez « Mettre à jour ».
- **Rien ne sort de votre machine.** Les réseaux sont simulés dans la page.
- **Trois langues.** Français, anglais (*English*) et chinois (*中文*) : les séances, le salon, les TP, la 3D et chaque
  explication. La langue se choisit au premier lancement, puis à tout moment en haut de la page.

## Le voyage en 3D

Après n'importe quelle commande, le bouton **Suivre en 3D** vous met à la place du message. Vous partez du clavier,
vous traversez le programme, le système et la carte réseau, puis le câble ou les ondes, les switchs et les routeurs,
jusqu'à la machine d'en face. Ensuite vous revenez avec la réponse. Chaque machine est une tour à sept étages, un par
couche, et le message s'y emballe en descendant puis s'y déballe en remontant. À chaque arrêt, une carte dit ce qui
se passe et pourquoi, sans sigle laissé sans explication. Le détail technique est rangé dans « Pour les curieux ».

![Le routeur baisse le compteur de sauts de 64 à 63 pendant que le message le traverse](docs/images/voyage-3d-routeur.webp)

Pendant ce temps, deux terminaux suivent le même rythme. Le vôtre se remplit au moment exact où chaque ligne
s'afficherait en vrai. Celui d'en face montre ce qui arrive chez le destinataire. On voit le routeur passer le TTL
de 64 à 63, puis ce même `ttl=63` s'afficher dans votre terminal, avec l'explication de chaque morceau de la ligne.

![La réponse revient : la ligne de ping s'affiche, expliquée morceau par morceau, et le destinataire montre ce qu'il a reçu](docs/images/voyage-3d-reponse.webp)

- **Toutes les commandes**, pas une démonstration figée : `ping`, `curl`, `dig`, `ssh`, `dhclient`, `traceroute`, un client Python…
- **On tape sans quitter la 3D.** Le terminal de la fenêtre accepte une nouvelle commande : Entrée, et son voyage
  commence aussitôt. Dans le salon, elle part dans le vrai terminal du labo, et les TP la comptent.
- **Le mode l'essentiel** pour les longues commandes. Un `curl` compte plus de 800 étapes ; l'essentiel en garde une
  quarantaine : la résolution du nom, l'ouverture de la connexion, la page demandée et reçue, chaque ligne affichée.
  Il s'active seul sur les longs voyages, et un bouton (ou la touche E) rend tout le détail.
- **Partout** : à la souris, au doigt ou au clavier. Sur téléphone, la fenêtre se fait légère : une barre d'une ligne,
  un panneau qu'on replie pour voir la scène en grand, un onglet pour le terminal, et le doigt qui fait glisser
  le panneau pour avancer. Sans carte graphique, une vue simple en 2D raconte le même voyage.
- **Sur demande** : la touche Entrée garde le comportement habituel, la 3D ne s'ouvre que si vous la demandez.

Pour le voir tout de suite : sur la page d'accueil, **Voir la démonstration en 3D**.

## Ce qu'il y a dedans

| | |
|---|---|
| **Le cours** | Un parcours de 42 séances en 7 niveaux, des premiers pas au projet final (le réseau complet d'une PME) : réseau local et Wi-Fi, IPv4 et IPv6, VLAN, routage statique et OSPF, TCP, UDP et QUIC, DHCP, DNS et DNSSEC, Web, TLS, SSH, courrier, pare-feu (nftables), VPN (WireGuard), attaques et défenses, conteneurs, cloud, automatisation, et programmation réseau en Python. Chaque séance a ses objectifs, ses schémas pas à pas, sa pratique et son projet. Le plan complet : [contenu/programme.md](contenu/programme.md). |
| **Le salon de simulation** | Un bac à sable libre : 30 réseaux prêts à l'emploi (ou le vôtre), des terminaux Linux, Windows et Cisco, un petit Python pour écrire ses propres clients et serveurs, et six façons de regarder une commande (Pas à pas, Coupe, Réseau, Échelle, Trame, Récit). |
| **Les TP** | 64 travaux pratiques guidés, vérifiés automatiquement, jusqu'au grand projet final en neuf étapes. |
| **« Pourquoi cette ligne ? »** | Chaque ligne affichée par les commandes réseau courantes est expliquée et reliée à sa source : le paquet reçu, la table ou le fichier lu. |

Les commandes racontées : `ping`, `traceroute`, `ip` (addr, link, route, neigh), `ifconfig`, `route`, `arp`, `ss`, `netstat`,
`hostname`, `dig`, `host`, `nslookup`, `curl`, `wget`, `lynx`, `ssh`, `nc`, `telnet`, `dhclient`, `arping`, `ethtool`,
`tcpdump`, `nft`, `iptables`, `wg`, `vtysh`, `openssl`, `docker`, `ansible`, `python3`, `cat` sur les fichiers de configuration (resolv.conf, nftables.conf, named.conf et les zones, dnsmasq, Caddyfile, radvd.conf, wg0.conf…), la console des switchs, et côté Windows `ipconfig`, `ping`, `tracert`, `arp -a`,
`route print`, `netstat`, `nslookup`, `getmac`, `hostname`.

## Démarrer en 30 secondes

- **Pour lire :** ouvrez `dist/booklab-reseaux-tcpip.html` dans un navigateur (double-clic). C'est un seul fichier, à envoyer ou mettre sur une clé.
- **Pour travailler sur le projet :** ouvrez `web/index.html` (fichiers séparés, aucun outil nécessaire).
- **Pour l'installer comme une application :** publiez `dist/site/` sur un hébergement statique, ou essayez-le chez vous :

```sh
python3 outils/construire.py          # produit dist/
cd dist/site && python3 -m http.server 8000
# puis http://localhost:8000/ et le bouton « Installer »
```

Le détail (installation sur téléphone, mise en ligne, mises à jour) est dans le **[guide d'utilisation](docs/GUIDE.md)**.

## Pour les contributeurs

- Aucune dépendance : du HTML, du CSS et du JavaScript classique (pas de build, pas de Node). Python 3 sert seulement à construire `dist/`.
- Le plan du cours (niveaux, séances, objectifs, durées) est dans `contenu/programme.md` : c'est lui qui décide de l'ordre.
- Le texte de chaque séance est dans `contenu/chapitres/<id>.md`, avec un petit balisage (`@anim`, `@labo`, `@tp`, `@quiz`, `@projet`) décrit en tête de `outils/construire.py`.
- Les tests du moteur se lancent avec [gjs](https://gjs.guide/) : `gjs tests/moteur.js` (filtre possible : `gjs tests/moteur.js DNS -v`).
- Les choix techniques, les fichiers et la façon d'ajouter une commande, un réseau ou un TP : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- Les erreurs du livre d'origine et leurs corrections : [docs/ERRATA.md](docs/ERRATA.md).

```
contenu/chapitres/   le texte du cours (Markdown balisé)
web/                 l'application (index.html, css/, js/net moteur, js/shell commandes, js/labo simulation, js/livre pages)
outils/              construire.py (chapitres -> dist/), icones.py, extraire_pdf.py
tests/               tests du moteur, des TP, des explications et du contenu
docs/                architecture, guide d'utilisation, errata
dist/                produit par construire.py (non suivi par git)
```

## Licence et origine

Inspiré du cours « Apprenez le fonctionnement des réseaux TCP/IP » d'Éric Lalitte (elalitte) et Romain Guichard (Caelifer),
publié sur le Site du Zéro, devenu OpenClassrooms : on en garde le ton et la façon d'aborder les notions, mais le cours
est réécrit avec nos propres mots et largement étendu pour coller aux réseaux de 2026. `python3 outils/reprise.py` mesure,
séance par séance, ce qui reste repris mot pour mot de l'original (l'objectif : zéro).

Deux licences, détaillées dans [LICENSE](LICENSE) :

- **le cours** (textes, schémas, quiz, énoncés de TP) : [Creative Commons BY-NC-SA 2.0 France](https://creativecommons.org/licenses/by-nc-sa/2.0/fr/),
  comme le cours d'origine : partage libre, en citant les auteurs, sans but commercial, et sous la même licence ;
- **le code** (simulateur, terminal, application, outils) : MIT, © 2026 OGOUNCHI Nelson (Network Shadow).

La vue « Suivre en 3D » utilise [three.js](https://threejs.org) (licence MIT, © les auteurs de three.js).

Les photos viennent de Wikimedia Commons, sous licence libre (CC BY, CC BY-SA, CC0, domaine public) : chacune
porte sous elle le nom de son auteur, sa licence et le lien vers sa page. La liste est dans [contenu/photos.md](contenu/photos.md).

## Auteur

**OGOUNCHI Nelson**, alias **Network Shadow** : étudiant en systèmes embarqués et Internet des objets, passionné de réseaux
et de cybersécurité. [Profil GitHub](https://github.com/N3tw0rk-Sh4d0w).

Une erreur, une commande qui ne réagit pas comme sur une vraie machine, une idée ?
[Ouvrez un ticket](https://github.com/N3tw0rk-Sh4d0w/BookLab/issues) en précisant la séance, ce que vous avez tapé et ce
que vous attendiez.

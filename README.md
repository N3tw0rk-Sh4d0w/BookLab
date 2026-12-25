# BookLab — Réseaux TCP/IP

**Lisez. Tapez. Voyez.**

Un cours interactif pour comprendre les réseaux, couche par couche.

> Tapez une commande. Voyez ce qu'elle fait vraiment.

**Lire en ligne : [n3tw0rk-sh4d0w.github.io/BookLab](https://n3tw0rk-sh4d0w.github.io/BookLab/)** (installable sur ordinateur et téléphone, utilisable sans connexion).

Un cours complet sur les réseaux TCP/IP, en français, qui se lit comme un livre et se pratique comme un vrai système.
Quand vous tapez `ping`, `curl`, `dig`, `ssh`, `dhclient` ou `ipconfig`, vous voyez tout ce qu'une vraie machine vous cache :
le paquet qui se fabrique couche par couche, les câbles, les switchs, les routeurs et leurs tables, la réponse qui revient,
et pourquoi chaque ligne s'affiche dans votre terminal.

- **Pour qui ?** Les débutants (aucun prérequis), les étudiants (BTS, BUT, licence, certifications), les gens du métier
  (mode Expert : octets, en-têtes, tables) et les curieux.
- **Sans rien installer.** Une page web qui fonctionne hors ligne, sur ordinateur comme sur téléphone, et s'installe comme une application.
- **Rien ne sort de votre machine.** Les réseaux sont simulés dans la page.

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

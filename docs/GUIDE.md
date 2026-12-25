# Guide d'utilisation

Ce guide a deux parties. **Utiliser le cours** : pour vous qui apprenez. **Installer et publier** : pour vous qui voulez
le mettre sur votre ordinateur, votre téléphone ou en ligne pour d'autres.

---

## 1. Utiliser le cours

### La page d'accueil

Elle présente le cours et montre un aperçu : une vraie commande `ping` puis `traceroute`, jouée toute seule sur un
petit réseau, étape par étape. Vous n'avez rien à toucher. Deux portes s'ouvrent ensuite :

- **Commencer le cours** (ou **Reprendre le cours**, si vous avez déjà lu) : les chapitres, un par un, dans l'ordre.
- **Entrer dans le salon de simulation** : le bac à sable libre, pour essayer ce que vous voulez.

Plus bas, la section **Le voyage en 3D** présente la visite de l'intérieur décrite plus loin ; son bouton **Voir la
démonstration en 3D** l'ouvre tout de suite sur un ping qui traverse un routeur, sans avoir rien tapé. Le lien
**Quoi de neuf ?**, sous les boutons, liste les nouveautés de la dernière version.

Le menu du haut donne aussi accès à tout : **Cours**, **Salon de simulation**, **TP**, la recherche et le thème clair / sombre (◐).

### Le cours

- 42 séances en 7 niveaux, de zéro au projet final. La page **Programme** (lien en haut du sommaire, ou sur l'accueil) donne pour chacune ses objectifs, sa durée et sa pratique.
- Le sommaire (☰ sur téléphone) montre où vous en êtes : une séance terminée est cochée,
  un projet réussi gagne son étoile ★. En haut, trois liens : tout le programme, le glossaire, et « À propos »
  (l'auteur, les licences, comment signaler une erreur). Sur téléphone, un toucher à côté du menu le referme.
- Chaque idée arrive avec un schéma qui se déroule étape par étape. Vous avancez à votre rythme avec les boutons du schéma.
- Quand la théorie est en place, le chapitre vous donne la main : des questions, des schémas à manipuler, et un terminal
  pour taper vous-même les commandes. Pas avant.
- Chaque chapitre se termine par son **projet** : un quiz et des exercices vérifiés automatiquement.
- Le **glossaire** (lien en haut du sommaire, sur la page Programme et en bas de chaque page) définit plus de cent termes
  en une ou deux phrases, chacun avec un lien vers la séance qui l'explique. La recherche le fouille aussi.
- Une barre en haut de chaque séance montre où vous en êtes. La lecture compte pour moitié : chaque section compte quand
  elle est restée à l'écran le temps d'être lue (environ 8 mots par seconde), faire défiler la page ne suffit donc pas.
  Les activités font l'autre moitié : chaque labo (toutes ses commandes proposées), les questions, les TP et le projet.
  La séance n'est terminée (100 %) que quand tout est lu et fait. Touchez le pourcentage pour voir ce qui reste, avec un
  bouton « Y aller » pour chaque chose ; le même bilan est en bas de la séance. Le chiffre apparaît aussi dans le sommaire,
  et la page Programme donne le total par niveau et pour tout le cours.
- Remettre à zéro : « Recommencer cette séance à zéro » (en bas de la séance ou dans le bilan), « Remettre ce niveau à zéro »
  et « Tout remettre à zéro » (page Programme). BookLab demande confirmation et propose d'enregistrer d'abord la progression
  dans un fichier. Le thème et les réglages du salon de simulation ne sont pas touchés.
- Votre progression reste dans votre navigateur, sur cet appareil. Rien n'est envoyé nulle part.

### Le salon de simulation

C'est l'espace libre, comme un « bac à sable » de code : choisissez un réseau dans la liste en haut à gauche
(de « Deux machines, un câble » à « De chez vous jusqu'à Internet »), ou partez d'un laboratoire vide et construisez le vôtre.

**Le terminal (à gauche).** Il se comporte comme un vrai :

| Touche | Effet |
|---|---|
| Entrée | lance la commande |
| ↑ / ↓ | rappelle les commandes précédentes |
| Tab | complète le nom d'une commande ou d'un fichier |
| Ctrl+C | interrompt la commande en cours (un `ping` sans fin, par exemple) |
| Ctrl+L | efface l'écran |

- Les onglets en haut du terminal changent de machine. **+** ouvre un second terminal sur la même machine
  (pratique pour lancer `tcpdump` d'un côté et `ping` de l'autre). **Tables** affiche les tables de la machine
  (adresses, routes, ARP, ports ouverts).
- Les cartes **Essayez** proposent des commandes adaptées au réseau choisi : un clic les tape pour vous.
- Une commande vous échappe ? `man ping` ou `expliquer ping` affiche une aide en français.

**Les vues (à droite).** Une même commande, six façons de la regarder :

| Vue | Ce qu'elle montre |
|---|---|
| **Pas à pas** | Le récit en images : le chemin dessiné, l'appareil qui travaille, ses couches, le paquet en poupées russes, la table consultée. Puis le résultat de la commande, ligne par ligne. |
| **Coupe** | L'intérieur de chaque machine traversée, de l'application jusqu'au câble. |
| **Réseau** | Le plan du réseau, avec les paquets qui circulent. |
| **Échelle** | Le diagramme des échanges dans le temps (qui parle à qui, et quand). |
| **Trame** | Les octets réels de chaque trame, champ par champ. |
| **Récit** | L'histoire de la commande, en phrases. |

- Les boutons sous la vue : étape précédente (←), lecture / pause (Espace), étape suivante (→), aller à la fin,
  et la vitesse : **Lent**, **Normal**, **Rapide**, **Direct**.
- **Débutant / Expert** (en haut à droite) : le mode Expert ajoute les octets, les en-têtes et les détails techniques.
- ↻ remet le réseau dans son état de départ. ⛶ passe en plein écran (Échap pour sortir).

**« Pourquoi cette ligne ? »** Dans le terminal, une ligne marquée **?** peut être cliquée : son explication s'affiche
juste en dessous, morceau par morceau, avec sa source (le paquet reçu, la table ou le fichier lu) et un bouton
pour revoir ce moment du voyage.

À la fin d'une commande, la vue **Pas à pas** montre le **résultat ligne par ligne** : cliquez sur une ligne pour voir
d'où elle vient. Si la commande n'a envoyé aucun paquet (`ip a`, `ipconfig`, `cat /etc/resolv.conf`…), un petit schéma
montre ce qui s'est passé à l'intérieur de la machine.

### Suivre une commande en 3D

Sous le terminal, le bouton **Suivre en 3D** reprend la dernière commande tapée et vous la fait vivre de l'intérieur,
comme si vous étiez le message lui-même. Entrée garde son comportement habituel : la 3D ne s'ouvre que si vous la demandez.

- Le voyage commence au clavier : le shell lance le programme, le programme demande au noyau d'envoyer (l'appel
  système), puis chaque couche ajoute son en-tête. Vous voyez la carte réseau, puis le signal sur le câble, la fibre
  ou le Wi-Fi, le passage dans les switchs et les routeurs, l'arrivée chez le destinataire, sa réponse, et le retour
  jusqu'à la ligne affichée dans votre terminal.
- Votre message est le cube lumineux ; ses enveloppes (une par en-tête) se ferment à la descente et s'ouvrent à la
  montée. Sur le support, il devient une file de cases, une par bit : pleine pour un 1, vide pour un 0, posée haute ou
  basse comme le niveau du signal, avec la trace du signal dessous ; huit cases forment un octet. Une coche quand une
  vérification réussit, une impulsion de la carte au pilote pour l'interruption, une étiquette « 64 → 63 » quand un
  routeur baisse le compteur de sauts.
- Deux terminaux accompagnent le voyage (bouton **Terminaux**, ou la touche T) : le vôtre, où la commande a été tapée,
  et celui d'en face. Chaque ligne s'y affiche au moment où elle apparaît vraiment : la réponse d'un ping s'écrit
  quand la réponse revient à ping, et son `ttl=63` se lit juste après avoir vu le routeur baisser le compteur. La
  carte explique la ligne morceau par morceau ; toucher une ligne du terminal l'explique aussi, et propose de revoir
  le moment où elle s'est affichée. En face, quand personne n'a rien tapé, on voit ce que montrerait tcpdump sur sa
  carte réseau, trame par trame. Sur téléphone, les terminaux passent dans le panneau, sous l'onglet **Terminal**.
- **Taper une autre commande sans quitter la 3D** : la dernière ligne de votre terminal est un champ de saisie. Tapez
  une commande, Entrée, et son voyage remplace celui-ci (↑ et ↓ rappellent les commandes précédentes, Tab complète,
  Échap rend la main au voyage). Depuis le salon, la commande part dans le vrai terminal du labo : vous la retrouvez
  en fermant la 3D, et les TP la comptent. Une commande qui ne s'arrête pas d'elle-même (`ping` sans `-c`) est
  arrêtée comme avec Ctrl+C au bout de 10 secondes ; un programme qui attend qu'on lui parle (`python3`, `nc -l`) est
  arrêté aussitôt, et un éditeur (`nano`) reste réservé au terminal du salon. À la fin de chaque voyage, le bouton
  **Taper une commande** mène directement au champ.
- Les commentaires sont écrits pour qui débute : les noms techniques (sendto, DMA, CRC, OFDM…) sont rangés dans
  « Pour les curieux », ouvert d'office en mode Expert. Un mot souligné en pointillés se touche : sa définition
  s'affiche juste en dessous.
- Sur une liaison Wi-Fi, vous voyez la carte changer d'enveloppe : l'en-tête Ethernet devient un en-tête Wi-Fi à trois
  adresses (quatre entre deux bornes), puis le contenu est chiffré. La vue **Trame** montre aussi cette trame-là,
  telle qu'elle passe dans l'air.
- Le chronomètre (⏱) donne le temps réel écoulé depuis Entrée ; à la fin, le bilan du voyage : machines traversées,
  passages sur un support, durée réelle.
- Chaque image s'arrête avec son commentaire. **Continuer** (→, Espace ou Entrée) passe à la suivante, **Retour** (←)
  revient en arrière, **Lecture auto** (A) avance seul. La frise du haut saute directement à une phase (ARP, DNS, TCP…).
- Une étape déjà expliquée revient souvent (le même paquet repasse par la même carte) : elle défile alors en accéléré.
  Cochez **S'arrêter partout** pour qu'elle s'arrête quand même.
- Faites glisser pour tourner autour de la scène, molette ou deux doigts pour zoomer, double-clic pour revenir.
  **Vue d'ensemble** (V) montre tout le réseau d'un coup. Échap ferme.
- **Vue simple** (en haut) remplace la 3D par une vue à plat : une machine en coupe, ou deux machines et les bits
  entre elles. Elle marche sur tous les appareils. Elle prend le relais toute seule si la carte graphique manque, se
  perd ou peine trop ; le bouton **Vue 3D** revient à la 3D. Le choix est retenu.
- **L'essentiel** (bouton en haut, ou la touche E) : une commande comme `curl` compte plusieurs centaines d'étapes.
  L'essentiel n'en garde que les moments clés : le départ, le début de chaque phase (le nom à résoudre, la connexion à
  ouvrir, la page demandée…), le premier passage sur chaque support, l'arrivée chez le destinataire, le retour, chaque
  refus ou mise en attente, et chaque moment où une ligne s'affiche dans un terminal. Un `curl` passe ainsi de 807 à
  40 étapes, un ping à travers un routeur de 66 à 23. Il s'active de lui-même au-delà de 60 étapes ; un bandeau le
  signale au départ de tout voyage un peu long (plus de 30 étapes), avec le bouton pour passer de l'un à l'autre. Le
  compteur indique « 5 / 40 · l'essentiel ». Rien n'est perdu : la frise et **Voir tout le voyage** rendent le détail.
- **Sur téléphone** (et dans toute fenêtre basse), la fenêtre se fait compacte :
  - en haut, une seule ligne : la commande, **⋯** et **✕**. Le menu **⋯** réunit l'essentiel, la vue d'ensemble, la
    vue simple, « S'arrêter à chaque étape » et la liste des étapes où sauter ;
  - en bas, un panneau à deux onglets, **Explication** et **Terminal** (un petit nombre, sur l'onglet, signale les
    lignes qui viennent de s'afficher). Les boutons ◀, **Continuer** et **Auto** restent toujours visibles ;
  - faites glisser le panneau vers la gauche pour avancer, vers la droite pour revenir ; la poignée (ou un geste
    vers le bas) le replie, et il ne garde que le titre et les boutons : la scène prend presque tout l'écran ;
  - téléphone couché, le panneau passe sur le côté ;
  - le mode l'essentiel s'active dès 30 étapes, au lieu de 60 sur ordinateur.
- La fin du **Pas à pas** propose aussi « Suivre en 3D, de l'intérieur ».

### Les TP

Le menu **TP** liste 64 travaux pratiques guidés (adresses, routage, NAT, DHCP, DNS, serveur Web, pare-feu, VPN, conteneurs, cloud, programmation, pannes à réparer…), jusqu'au projet final : monter de bout en bout le réseau d'une PME.
Chaque étape dit ce qu'il faut obtenir ; l'application vérifie toute seule quand c'est réussi. Si vous bloquez,
le bouton « Montrer » joue la solution de l'étape.

---

## 2. Installer et publier

Le cours existe sous trois formes, produites à partir des mêmes fichiers.

| Forme | Pour qui | Où |
|---|---|---|
| Le fichier unique | lire tout de suite, l'envoyer, le mettre sur une clé | `dist/booklab-reseaux-tcpip.html` |
| Le site installable | le publier en ligne, l'installer comme une application | `dist/site/` |
| Les sources | modifier le cours | `web/index.html` |

### Ouvrir le fichier unique

Double-cliquez sur `dist/booklab-reseaux-tcpip.html`. Il s'ouvre dans votre navigateur, sans connexion, sans rien installer.
Tout est dedans (polices, images, simulateur). Navigateurs récents conseillés : Firefox, Chrome, Edge, Safari.

> En fichier local, le bouton « Installer » n'apparaît pas : les navigateurs ne l'autorisent que pour un site
> servi en `http(s)`. Voir ci-dessous.

### Construire `dist/`

Si le dossier `dist/` n'existe pas, ou après avoir modifié un chapitre :

```sh
python3 outils/construire.py
```

Il faut seulement Python 3 (rien à installer en plus). Le script produit `dist/booklab-reseaux-tcpip.html` et `dist/site/`.

### Essayer le site installable sur votre ordinateur

```sh
cd dist/site
python3 -m http.server 8000
```

Ouvrez http://localhost:8000/. Un bouton **Installer** apparaît en haut de la page (Chrome, Edge) : le cours devient
une application, avec son icône, et fonctionne ensuite sans connexion.

### Le mettre en ligne

`dist/site/` est un site statique : déposez son contenu tel quel sur n'importe quel hébergement
(GitHub Pages, Netlify, Cloudflare Pages, un serveur Apache ou Nginx…). Il doit être servi en **HTTPS**
(c'est le cas de tous ces hébergeurs), sinon l'installation et le mode hors ligne ne fonctionnent pas.

### L'installer sur un téléphone

Ouvrez l'adresse du site, puis :

- **Android (Chrome)** : bouton **Installer** dans la page, ou menu ⋮ → « Installer l'application ».
- **iPhone / iPad (Safari)** : bouton **Partager** → « Sur l'écran d'accueil ».

Après la première visite, le cours fonctionne même en mode avion.

### Les mises à jour

Quand vous publiez une nouvelle version, toute personne connectée qui ouvre le site la reçoit aussitôt : la page est
d'abord demandée au réseau, et la copie gardée ne sert que hors connexion (ou si le réseau met plus de 3 s à répondre).
C'est pour cela que le message « Recharger » se fait rare : ouvert avec une connexion, BookLab est déjà à jour.
Il n'apparaît que sur une page restée ouverte pendant la publication : « Une nouvelle version de BookLab est prête.
Recharger ». Rien n'est imposé en pleine lecture ou en plein TP. (La page le vérifie en comparant sa version à
`version.json`, ce qui évite d'annoncer une version qu'on a déjà.)

Après une mise à jour, la première ouverture le dit : « BookLab a été mis à jour (date). Nouveau : … », avec le bouton
**Voir les nouveautés**. Cette liste se modifie dans `web/js/livre/marque.js` (champ `nouveautes`) ; elle reste
consultable par le lien **Quoi de neuf ?** de la page d'accueil. Un premier visiteur ne voit pas ce message.

**L'icône de l'app installée.** Si l'icône change, l'adresse de chaque image d'icône change avec elle (elle porte
l'empreinte du dessin), et le manifeste est toujours demandé au réseau d'abord. Le navigateur voit donc la nouvelle icône
la prochaine fois qu'il vérifie l'app, sans rien réinstaller :

- **Android (Chrome)** et **ordinateur (Chrome, Edge)** : la vérification se fait à l'ouverture de l'app, au plus une
  fois par jour environ ; l'icône change dans les jours qui suivent. Chrome peut demander à l'utilisateur de confirmer
  le changement.
- **iPhone / iPad** : Safari garde l'icône prise au moment de l'ajout à l'écran d'accueil et ne la met jamais à jour.
  Pour voir la nouvelle, il faut supprimer l'app de l'écran d'accueil et l'ajouter de nouveau. Attention : sur iPhone,
  l'app installée a sa propre mémoire, effacée avec elle. Enregistrez d'abord votre progression dans un fichier
  (page « Tout le programme »), puis reprenez-la dans la nouvelle app.

### Vérifier que tout fonctionne (contributeurs)

```sh
python3 outils/construire.py   # reconstruit le contenu
gjs tests/moteur.js            # tests du moteur, des TP, des explications et du contenu
```

`gjs` est fourni par le paquet `gjs` (Debian / Ubuntu : `sudo apt install gjs`). Pour aller plus loin : [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Questions fréquentes

**Qui a fait BookLab ? Où signaler une erreur ?** OGOUNCHI Nelson (Network Shadow) ; tout est sur la page **À propos**
(lien en bas de chaque page). Les erreurs et les idées se signalent par un ticket sur
[le dépôt GitHub](https://github.com/N3tw0rk-Sh4d0w/BookLab/issues).

**J'ai tout fait défiler et ma séance n'est pas à 100 %.** C'est voulu : une section compte quand elle est restée
assez longtemps à l'écran pour être lue, et la séance attend aussi ses labos, ses questions, ses TP et son projet.
Touchez le pourcentage en haut de la séance : la liste dit ce qui manque.

**Ma progression a disparu.** Elle est gardée dans le navigateur, propre à chaque appareil et à chaque adresse :
le fichier local et le site en ligne ont chacun la leur. Vider les données du site l'efface.

**Comment passer ma progression sur un autre appareil ?** Sans compte : page **Programme** (ou bas de l'accueil),
« Sauvegarder ou transférer ma progression ». Visez le QR code avec l'appareil photo de l'autre téléphone, ou enregistrez
un fichier et ouvrez-le sur l'autre appareil. Rien n'est effacé : ce qui manque est ajouté. Le code voyage après le « # »
de l'adresse, il n'est jamais envoyé au serveur.

**Je ne trouve pas comment installer l'application.** Bouton **Installer** en haut à droite (ou « Installer ou télécharger »
en bas de l'accueil) : il indique le geste propre à votre navigateur et propose aussi le fichier unique d'environ 4 Mo.
Firefox sur ordinateur n'installe pas toujours les applications web : passez par Chrome, Edge ou Brave, ou prenez le fichier.

**J'ai le fichier téléchargé : comment savoir s'il est à jour ?** Sa date est écrite en bas de chaque page (« version du … »).
Quand il est ouvert avec une connexion, il demande au site, une fois par jour au plus, s'il existe une version plus récente,
et propose de la télécharger. Sans connexion, il ne demande rien. L'application installée, elle, se met à jour toute seule.

**Les commandes envoient-elles quelque chose sur mon réseau ?** Non. Tout est simulé dans la page : `ping 8.8.8.8`
ne quitte jamais votre navigateur.

**Une commande n'existe pas dans le terminal.** Tapez `help` pour la liste des commandes disponibles sur cette machine
(elle dépend du système : Linux, Windows ou routeur).

**Puis-je écrire mes propres programmes ?** Oui, en Python : `python3 fichier.py` sur une machine Linux du simulateur.
Ce n'est pas tout Python, mais la partie utile au réseau : fonctions, classes simples, f-strings, exceptions, `with`,
et les modules `socket`, `struct`, `select`, `threading`, `time`, `sys`, `os`, `json`, `random`, `ipaddress`, `binascii`,
`datetime` et `math`. Vos octets passent sur les câbles simulés comme ceux des autres commandes : le Pas à pas les montre.
La séance « Programmer le réseau » sert de point de départ.

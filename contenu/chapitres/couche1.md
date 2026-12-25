# Câbles, fibre et ondes

résumé: Comment un 0 et un 1 voyagent dans un fil de cuivre, dans un brin de verre ou dans l'air, quel câble choisir en 2026, et pourquoi la vitesse ne fait pas tout.

Bienvenue tout en bas de la pile, à la couche 1. Ici, on ne parle ni d'adresses, ni de sites web, ni de mots de passe. On parle de **courant**, de **lumière** et d'**ondes**. La couche 1 a un seul métier : faire passer des bits d'un bout à l'autre d'un support. Elle ne sait pas ce qu'ils veulent dire, et elle ne cherche pas à le savoir.

C'est un livreur qui ne lit jamais les colis. Et pourtant, s'il tombe en panne, tout s'arrête : la plus belle application du monde ne peut rien faire passer dans un câble débranché.

## Un bit, ça ressemble à quoi ?

Un ordinateur ne connaît que des 0 et des 1. Pour les envoyer, il faut les transformer en quelque chose de physique, qui voyage :

- dans un **fil de cuivre**, une tension électrique : par exemple, une tension haute pour 1, une tension basse pour 0 ;
- dans une **fibre optique**, de la lumière : un éclair pour 1, l'obscurité pour 0 (en simplifiant beaucoup) ;
- dans **l'air**, une onde radio, dont on modifie la hauteur, le décalage ou la force.

Celui qui reçoit doit relire le signal au bon moment. Les deux bouts se mettent d'accord sur un rythme, une **horloge** : « je regarde le fil toutes les milliardièmes de seconde ». Lire trop tôt ou trop tard, c'est lire le mauvais bit.

Le vrai ennemi, c'est le **bruit** : un moteur, un néon, un câble électrique voisin, un autre réseau Wi-Fi. Tout ce qui ajoute au signal de petites perturbations. Tant que le signal reste du bon côté du seuil de lecture, tout va bien ; s'il le franchit, un 0 devient un 1. Essayez.

@anim signal

Avec deux niveaux, on envoie un bit à chaque coup d'horloge. Avec quatre niveaux, on en envoie deux. Les réseaux rapides utilisent cette astuce à fond : le gigabit sur cuivre jongle avec cinq niveaux, le 10 gigabits avec seize. Le prix à payer est celui que montre l'animation : plus les niveaux sont serrés, moins il faut de bruit pour se tromper, et meilleur doit être le câble. Les cartes réseau ajoutent donc des **codes correcteurs** : quelques bits de plus, calculés à partir des autres, qui permettent de réparer une petite erreur à l'arrivée.

## Débit et latence : deux vitesses différentes

« Ma connexion est rapide. » Rapide comment ? En réseau, la vitesse a deux visages, et on les confond tout le temps.

- **Le débit** est la quantité de données qui passe chaque seconde : 100 Mbit/s, 1 Gbit/s. C'est la **largeur** de la route, le nombre de voies.
- **La latence** est le temps que met un bit pour aller d'un bout à l'autre. C'est la **longueur** de la route. Elle se mesure en millisecondes (ms).

Une autoroute à dix voies entre Cotonou et Paris aura un débit énorme, mais il faudra toujours des heures pour arriver. Pour télécharger un gros fichier, c'est le débit qui compte. Pour un jeu en ligne, un appel vidéo ou une page web faite de cent petits morceaux, c'est la latence.

La latence a une limite que personne ne battra : la vitesse de la lumière. Dans une fibre, la lumière parcourt environ **200 000 km par seconde**, soit 1 ms pour 200 km. Cotonou et Paris sont à près de 4 800 km à vol d'oiseau, et les câbles font des détours : un aller-retour entre les deux ne descendra jamais sous une cinquantaine de millisecondes, quelle que soit la qualité de votre abonnement.

| Le lien | Latence typique (aller-retour) |
|---|---|
| Câble dans la maison | moins de 1 ms |
| Wi-Fi dans la même pièce | 2 à 10 ms |
| Fibre, vers un serveur du même pays | 5 à 20 ms |
| 4G | 30 à 60 ms |
| 5G | 10 à 30 ms |
| Satellites en orbite basse (Starlink et ses concurrents) | 25 à 60 ms |
| Satellite géostationnaire, à 36 000 km | 600 ms et plus |

!! [Bits et octets] Les débits réseau se comptent en **bits** par seconde (Mbit/s, avec un petit b). Les fichiers se mesurent en **octets** (Mo, avec un grand O). Un octet, c'est 8 bits. Une fibre à 1 Gbit/s télécharge donc au mieux 125 Mo par seconde, et plutôt 110 une fois les en-têtes des messages comptés.

La commande `ping`, que vous connaissez déjà, mesure justement la latence. Et `ethtool` demande à la carte réseau à quelle vitesse elle s'est accordée avec l'appareil d'en face.

@labo maison vue=reseau node=moi titre="Vitesse du lien et latence"
moi: ethtool eth0 => à quelle vitesse la carte et la box se sont mises d'accord
moi: ping -c 3 192.168.0.254 => la latence jusqu'à la box : un saut, presque rien
moi: ping -c 3 www.reseau.fr => la latence jusqu'à un serveur sur Internet : bien plus

## Le cuivre : la paire torsadée

Le câble que vous branchez à l'arrière de la box ou d'un ordinateur s'appelle un **câble à paires torsadées**. On l'appelle souvent « câble Ethernet », du nom de la famille de normes qui l'utilise. Ouvrez-en un : huit petits fils, enroulés deux par deux.

@photo paires-torsadees | Un câble Ethernet dont on a retiré la gaine : quatre paires, chacune avec un fil de couleur et un fil blanc rayé de la même couleur

### Pourquoi torsader ?

Chaque paire transporte le même signal deux fois : une fois à l'endroit, une fois à l'envers. Le récepteur ne regarde pas chaque fil, mais la **différence** entre les deux. Si un parasite frappe le câble, il touche les deux fils de la même façon, puisqu'ils sont enroulés l'un autour de l'autre ; dans la différence, il disparaît. Poussez le parasite, puis séparez les fils pour voir ce qui arrive.

@anim paire

À 100 Mbit/s, deux paires suffisent : une pour parler, une pour écouter. À partir du gigabit, les **quatre paires** servent en même temps, dans les deux sens à la fois. Conséquence pratique : un câble dont un seul fil est abîmé ne tombe pas forcément en panne, il retombe à 100 Mbit/s. Si `ethtool` affiche `Speed: 100Mb/s` sur un équipement gigabit, changez d'abord le câble.

La longueur maximale d'un câble Ethernet en cuivre est de **100 mètres**. Au-delà, le signal est trop affaibli pour être relu.

@photo cable-dans-l-iss | Même à bord de la Station spatiale internationale, on tire des câbles Ethernet à la main

### Choisir un câble en 2026

Sur la gaine, imprimée en petit, vous trouvez la **catégorie** du câble. C'est elle qui dit jusqu'où il peut aller.

| Catégorie | Débit sur 100 m | Bon pour |
|---|---|---|
| Cat 5e | 1 Gbit/s (souvent 2,5 Gbit/s) | Le minimum aujourd'hui, suffisant pour la plupart des maisons |
| Cat 6 | 1 Gbit/s, 10 Gbit/s jusqu'à environ 55 m | Une installation neuve ordinaire |
| Cat 6A | 10 Gbit/s | Le bon choix pour câbler un logement ou un bureau neuf |
| Cat 7 | 10 Gbit/s | Peu utile : norme européenne, avec ses propres prises, sans avantage réel sur la 6A |
| Cat 8 | 25 ou 40 Gbit/s, sur 30 m seulement | Les centres de données, entre deux armoires voisines |

Les noms des normes suivent une logique : **débit**, **BASE**, puis le **support**. `1000BASE-T`, c'est 1000 Mbit/s sur paire torsadée (T pour _twisted pair_). `10GBASE-T`, c'est 10 Gbit/s. Entre les deux, `2.5GBASE-T` et `5GBASE-T` permettent d'aller plus vite sur les câbles déjà posés : c'est pour cela que les box fibre récentes ont des prises à 2,5 ou 10 Gbit/s.

### La prise RJ45

Au bout du câble, une prise en plastique transparent à huit contacts : la **RJ45**. Elle a un petit ergot qui clique quand on la branche, et qui casse quand on tire le câble au lieu d'appuyer dessus.

@photo prise-rj45 | Une prise RJ45 au bout de son câble : les huit contacts dorés à l'avant, l'ergot de plastique au-dessus

Le câble est souvent vendu tout fait, mais les installateurs le coupent à la longueur et posent la prise eux-mêmes. C'est un geste d'atelier qui s'apprend en une après-midi :

1. retirer la gaine sur deux ou trois centimètres, sans entailler les fils ;
2. détorsader les paires, puis ranger les huit fils dans un ordre précis. Le plus courant, nommé **T568B**, est : blanc-orange, orange, blanc-vert, bleu, blanc-bleu, vert, blanc-marron, marron ;
3. couper les fils bien droit, et les pousser jusqu'au fond de la prise ;
4. **sertir** : une pince écrase la prise, et chaque contact doré traverse l'isolant de son fil ;
5. tester, avec un petit boîtier qui allume les huit fils un par un, de chaque côté.

@photo fils-dans-l-ordre | Les huit fils détorsadés et rangés dans l'ordre, prêts à entrer dans la prise

@photo pince-a-sertir | La pince à sertir écrase la prise sur les fils

@photo testeur-de-cable | Le testeur : les voyants s'allument dans le même ordre aux deux bouts si les huit fils sont bien reliés

Peu importe l'ordre choisi, pourvu que ce soit le même aux deux bouts. Un fil inversé ne se voit pas à l'œil, et c'est exactement le genre de panne qui fait tomber un lien gigabit à 100 Mbit/s.

xx [Le « câble RJ45 »] On entend partout parler de « câble RJ45 ». C'est un abus de langage : RJ45 est le nom de la prise, pas du câble. Le câble, c'est la paire torsadée, et sa catégorie compte bien plus que la prise. Un câble de catégorie 5e et un câble de catégorie 6A ont exactement la même prise.

### Le câble qui apporte aussi le courant

Une caméra au plafond, une borne Wi-Fi dans un couloir, un téléphone de bureau : tirer un câble réseau ET un câble électrique jusqu'à eux, c'est deux fois plus de travail. Le **PoE** (_Power over Ethernet_) fait passer le courant dans les mêmes fils que les données.

| Norme | Puissance disponible | Exemples |
|---|---|---|
| PoE (802.3af) | 15 W | téléphone, petite caméra |
| PoE+ (802.3at) | 30 W | borne Wi-Fi, caméra motorisée |
| PoE++ (802.3bt) | 60 à 90 W | borne Wi-Fi 7, écran, éclairage, petit ordinateur |

Le switch qui fournit le courant vérifie d'abord, par une petite mesure, que l'appareil en face en veut bien. Brancher un ordinateur ordinaire sur une prise PoE ne l'abîme pas.

### Droit ou croisé ?

Dans un câble, un fil sert à émettre et un autre à recevoir. Il faut donc que l'émission d'un côté arrive sur la réception de l'autre. Autrefois, on devait choisir entre deux câblages : **droit** pour relier un ordinateur à un switch, **croisé** pour relier deux ordinateurs directement. Essayez les combinaisons.

@anim cables

ee [Aujourd'hui] Toutes les cartes réseau gigabit savent détecter le problème et échanger leurs paires toutes seules : c'est l'**auto-MDIX**. Vous pouvez relier n'importe quoi à n'importe quoi avec un câble droit, celui que vous trouverez dans le commerce.

### Un peu d'histoire : le câble coaxial

Avant la paire torsadée, les premiers réseaux Ethernet, dans les années 1980, utilisaient un **câble coaxial**, comme celui de l'antenne de télévision : un fil au centre, entouré d'une tresse métallique qui le protège. Toutes les machines se branchaient sur le même câble, qui courait d'un bureau à l'autre. Il fallait des bouchons à chaque bout, et si le câble était coupé n'importe où, plus personne ne parlait. Vous allez bientôt voir pourquoi.

@photo cable-coaxial | Des câbles coaxiaux dénudés en escalier : l'âme de cuivre au centre, l'isolant blanc, le blindage métallique, puis la gaine. Ceux-ci, épais, relient aujourd'hui des antennes

## La fibre optique

Une fibre optique est un fil de verre plus fin qu'un cheveu. La lumière y entre à un bout et rebondit sur les parois sans jamais en sortir, comme dans un toboggan aux murs parfaitement réfléchissants. Elle transporte de la lumière, pas du courant : les parasites électriques ne l'atteignent pas, elle ne s'affaiblit presque pas, et un seul brin peut porter des centaines de gigabits.

@photo fibres-fines | Douze fibres optiques, chacune avec son vernis de couleur, à côté d'un trombone. Le verre lui-même ne fait que 125 micromètres d'épaisseur

Il en existe deux grandes familles :

- **la fibre multimode**, au cœur plus large (50 micromètres) : la lumière peut y prendre plusieurs trajets, plus ou moins longs. Moins chère, elle sert sur quelques centaines de mètres, dans un bâtiment ou une salle de serveurs ;
- **la fibre monomode**, au cœur minuscule (9 micromètres) : un seul trajet possible. C'est elle qui relie les villes, les continents, et qui arrive chez vous.

Pourquoi le nombre de trajets compte-t-il ? Envoyez un éclair, et allongez la fibre.

@anim fibre

« Mode » veut dire trajet, pas couleur : dans les deux cas, on utilise une lumière infrarouge, invisible, d'une seule couleur.

@photo fibre-sortie-modes | La lumière à la sortie d'une fibre monomode (à gauche) forme une tache lisse et régulière. À la sortie d'une multimode (à droite), les trajets se mélangent en une tache granuleuse

Dans la pratique, une fibre ne voyage jamais nue : elle est protégée par une gaine, et terminée par des connecteurs qu'on enfiche comme une prise RJ45.

@photo fibre-jarretiere | Une jarretière optique, le cordon de fibre qu'on branche entre deux équipements. La gaine jaune signale une fibre monomode ; les capuchons noirs protègent les connecteurs de la poussière

@photo fibre-connecteur-sc | Deux connecteurs SC et le raccord qui les aligne. Le vert signale un polissage en biais (APC), celui des fibres qui arrivent dans les logements


xx [Ne regardez jamais dans une fibre] La lumière est invisible, mais elle est bien là, et un laser de fibre peut abîmer la rétine. Si un bout de fibre est débranché, on ne le regarde pas pour « voir s'il y a de la lumière » : on utilise un appareil de mesure, ou la caméra d'un téléphone, qui voit l'infrarouge.

### La fibre jusqu'à la maison

Quand on dit « avoir la fibre », on parle de **FTTH** (_Fiber To The Home_) : la fibre monomode arrive jusque dans le logement. Le plus souvent, elle est **partagée** : dans la rue, un petit boîtier passif, sans courant, divise la lumière d'une fibre en 32 ou 64, une par abonné. On appelle ce montage un **PON** (_Passive Optical Network_). Les normes les plus courantes :

| Norme | Débit partagé, descendant / montant | Où |
|---|---|---|
| GPON | 2,5 / 1,25 Gbit/s | La plupart des abonnements fibre |
| XGS-PON | 10 / 10 Gbit/s | Les offres récentes à plusieurs gigabits |
| 50G-PON | 50 Gbit/s | Les premiers réseaux, à partir de 2026 |

Le chemin de la fibre est fait de matériel bien concret. On creuse, ou on suit les fourreaux et les poteaux qui existent déjà ; dans la rue, des boîtiers étanches abritent les soudures entre les fibres ; au bout, une petite prise optique au mur du logement.

@photo fibre-travaux | Pose de fibre : une tranchée étroite dans la chaussée, et la gaine enroulée qui va y être couchée

@photo fibre-boitier-rue | Un boîtier d'épissure, fixé au mur d'une galerie. À l'intérieur, chaque fibre d'un câble est soudée à une fibre de l'autre

@photo fibre-prise-murale | La prise optique, dans le logement : c'est là qu'on branche la fibre qui va vers la box

Chez vous, la fibre arrive dans un boîtier qui transforme la lumière en signal électrique : l'**ONT** (_Optical Network Terminal_), parfois intégré à la box. Et à l'échelle de la planète, plus de 500 câbles sous-marins, totalisant plus d'un million de kilomètres de fibre, transportent la quasi-totalité du trafic entre les continents. Ils accostent sur toutes les côtes : à Marseille, à Lisbonne, à Mumbai, à Singapour, à Cotonou, à Lagos ou à Fortaleza.

ee [Le cuivre s'en va] Dans beaucoup de pays, l'ancien réseau téléphonique en cuivre, qui transportait l'ADSL, est en train d'être démonté. La fibre le remplace pour les maisons, et la 4G, la 5G ou le satellite là où la fibre n'arrive pas encore.

## Les ondes, vues de la couche 1

Le Wi-Fi, la 4G, la 5G, le Bluetooth, les satellites : tous transportent des bits dans l'air, sous forme d'ondes radio. Pour la couche 1, l'air a deux particularités :

- **il est partagé**. Tous ceux qui émettent sur la même fréquence, au même endroit, se gênent. Il faut donc des règles pour se répartir le temps de parole ;
- **il est capricieux**. Le signal faiblit avec la distance, les murs l'arrêtent, l'eau l'absorbe (le corps humain compris), les reflets le brouillent.

La séance suivante est entièrement consacrée au Wi-Fi, et le niveau 6 au réseau mobile.

## Relier plusieurs machines

Deux machines, un câble : facile. Mais pour en relier dix, cent, mille ? Il faut choisir une **topologie**, c'est-à-dire la forme du réseau.

- **Le bus** : un seul long câble, et toutes les machines branchées dessus. C'est le câble coaxial de tout à l'heure.
- **L'anneau** : chaque machine est reliée à la suivante, et la dernière à la première. Les messages font le tour.
- **L'étoile** : chaque machine a son propre câble, qui va jusqu'à un boîtier central.

Choisissez une topologie, envoyez un message, puis coupez un câble.

@anim topologies

Le verdict est sans appel : dans un bus ou un anneau, un seul câble coupé peut isoler tout le monde. Dans une étoile, seule la machine concernée est touchée. Toutes les installations d'aujourd'hui, de la maison au centre de données, sont des étoiles, ou des étoiles d'étoiles.

### Le hub, l'ancêtre

Au centre de l'étoile, il faut un boîtier. Le tout premier s'appelait le **hub** (ou concentrateur). Le hub ne lit rien : il reçoit un signal sur une prise et le **répète sur toutes les autres**. Si Sèna parle à Codjo, Afi reçoit tout aussi, et doit jeter ce qui ne la concerne pas.

@photo hub-ethernet | Un hub à cinq prises, comme on en vendait encore au début des années 2000. Le voyant COL, à côté des numéros de prise, s'allume à chaque collision

@labo hub vue=reseau titre="Le hub répète tout à tout le monde"
pc1: ping -c 1 192.168.0.2 => Sèna parle à Codjo… et Afi reçoit tout, elle aussi
pc3: ip -s link => Afi a bien reçu des trames qui ne lui étaient pas destinées

Un hub est un peu bête, mais il marche. Il a pourtant disparu des magasins, remplacé par le **switch**, qui sait lire les adresses et n'envoie chaque message qu'au bon destinataire. De l'extérieur, les deux se ressemblent comme deux gouttes d'eau. Vous comparerez les deux en vrai à l'atelier de fin de niveau.

@photo switch-24-ports | Un switch de vingt-quatre prises, fait pour être vissé dans une armoire. De l'extérieur, rien ne le distingue d'un hub

### Un seul câble pour tous : le CSMA/CD

Sur un bus, ou derrière un hub, tout le monde partage le même support. Si deux machines parlent en même temps, leurs signaux se mélangent : c'est une **collision**, et les deux messages sont perdus. L'Ethernet des débuts avait une règle pour s'en sortir, le **CSMA/CD** :

1. écouter avant de parler, et attendre que le câble soit libre ;
2. parler en continuant d'écouter ;
3. en cas de collision, se taire, puis attendre un temps tiré au hasard avant de recommencer. Plus il y a de collisions, plus le tirage se fait sur une durée longue.

Le hasard est la clé : si tout le monde recommençait au même instant, il y aurait collision à nouveau, à l'infini.

@anim csma

ee [Aujourd'hui] Avec un switch, chaque machine a son câble pour elle seule, et parle et écoute en même temps (c'est le **full duplex**). Il n'y a plus de collisions, et le CSMA/CD ne sert plus en filaire. Le Wi-Fi, lui, partage toujours l'air : il en utilise une variante, le CSMA/CA, que vous avez rencontrée à la séance précédente.

## Ce qu'il faut retenir

- La couche 1 transporte des bits, sous forme de courant, de lumière ou d'ondes. Elle ne sait rien de leur sens.
- Le débit est la largeur de la route, la latence sa longueur. La vitesse de la lumière fixe une latence minimale.
- La paire torsadée annule les parasites ; le gigabit et au-delà utilisent ses quatre paires ; 100 mètres au maximum.
- Pour un câblage neuf, la catégorie 6A permet le 10 Gbit/s. RJ45 est le nom de la prise, pas du câble. Le PoE apporte le courant par le même câble.
- La fibre transporte de la lumière : pas de parasites, des distances énormes. La fibre jusqu'à la maison est souvent partagée (PON).
- Le réseau en étoile a gagné. Le hub répète tout à tout le monde ; le switch l'a remplacé.

## Projet de la séance

La panne de couche 1 est la plus bête, et de loin la plus fréquente : un câble débranché, abîmé, ou une prise mal enfoncée. Le câble de ce petit réseau a été débranché ; menez l'enquête en partant du bas.

@tp cable

@quiz
? Votre ordinateur, branché sur une box gigabit, n'affiche plus que 100 Mbit/s dans `ethtool`. Que vérifier en premier ?
+ Le câble : une de ses quatre paires est sans doute abîmée
- L'adresse IP de l'ordinateur
- Le mot de passe Wi-Fi
= À 100 Mbit/s, deux paires suffisent ; le gigabit a besoin des quatre. Un fil abîmé fait retomber la vitesse.
? Votre connexion fibre fait 1 Gbit/s. Combien de temps faut-il, au mieux, pour télécharger un fichier de 1 000 Mo ?
- 1 seconde
+ Environ 8 secondes
- Environ 1 minute
= 1 000 Mo, c'est 8 000 Mbit. À 1 000 Mbit/s, il faut 8 secondes, un peu plus en pratique.
? Pourquoi un jeu en ligne peut-il « laguer » avec une connexion à 2 Gbit/s ?
- Le débit est trop élevé pour le jeu
+ Le jeu souffre d'une latence élevée, que le débit ne corrige pas
- Les jeux n'utilisent pas la fibre
= Le débit est la largeur de la route ; le jeu échange de petits messages et attend surtout qu'ils arrivent vite. C'est la latence qui compte.
? Pourquoi torsader les fils deux par deux ?
- Pour que le câble soit plus souple
- Pour que le signal aille plus vite
+ Pour que les deux fils captent le même parasite, qui s'annule ensuite
= Le récepteur ne lit que la différence entre les deux fils : un parasite commun disparaît.
? Trois machines sont reliées par un hub. Sèna parle à Codjo. Qui reçoit le signal ?
- Seulement Codjo
+ Codjo et Afi
- Personne, il faut un switch
= Le hub ne lit pas les adresses : il répète tout sur toutes ses prises.
? Sur un réseau en étoile, le câble d'une machine est coupé. Que se passe-t-il ?
+ Seule cette machine est isolée, les autres continuent
- Tout le réseau tombe
- Les autres machines ralentissent de moitié
= C'est la grande force de l'étoile, et la raison de son succès.

@projet titre="Le câble débranché" questions=5 tp=cable

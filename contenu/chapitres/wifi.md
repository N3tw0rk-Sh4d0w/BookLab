# Le Wi-Fi d'aujourd'hui

résumé: Des ondes, des canaux, des bornes qui crient leur nom dix fois par seconde, et une poignée de main pour prouver qu'on connaît le mot de passe sans jamais le dire.

Le Wi-Fi est un câble invisible. Vous ne le voyez pas, vous ne le branchez pas, et pourtant une bonne moitié du trafic d'Internet termine son voyage par lui. Même sur un téléphone, la plupart des données arrivent par le Wi-Fi plutôt que par la 4G ou la 5G.

Ce confort a un prix. Un câble vous appartient ; l'air, lui, est partagé avec toute la maison, avec les voisins, avec le café d'en bas, avec la télécommande de la voisine et parfois avec le micro-ondes. Cette séance vous apprend à lire ce qui se passe dans cet air, et à en tirer le meilleur.

## Le Wi-Fi, c'est de la radio

Votre box contient un petit émetteur radio, comme une station FM miniature. Au lieu d'émettre de la musique sur 100 MHz, elle émet des bits sur 2,4, 5 ou 6 **gigahertz**, c'est-à-dire des milliards d'oscillations par seconde. La partie Wi-Fi de la box s'appelle un **point d'accès**, ou une **borne**.

@photo routeur-wifi | Un routeur Wi-Fi, avec ses antennes. Derrière, les câbles Ethernet : la radio n'est qu'une des façons d'entrer dans le même réseau

Trois mots reviennent sans cesse :

- **le SSID**, le nom du réseau, celui qu'affiche votre téléphone : `Sô`, `Box-7F21`, `Cafe-du-coin` ;
- **le BSSID**, l'adresse MAC de la radio qui émet ce nom. Une box qui émet en 2,4 et en 5 GHz a deux radios, donc deux BSSID, pour un seul SSID ;
- **le canal**, la fréquence précise sur laquelle la borne émet.

Une différence fondamentale avec le câble : sur un canal donné, **une seule voix à la fois**. Si deux appareils émettent en même temps, leurs ondes se mélangent et personne ne comprend rien. Le Wi-Fi applique donc une règle de politesse : écouter avant de parler, et si quelqu'un parle déjà, attendre un petit temps tiré au hasard. Chaque trame reçue est aussitôt confirmée par un accusé de réception ; sans accusé, on recommence. On appelle cette règle **CSMA/CA** (_Collision Avoidance_ : on évite les collisions, faute de pouvoir les détecter en émettant).

ii [Pourquoi le Wi-Fi « rame » quand il y a du monde] Le débit d'une borne est partagé entre tous ceux qui l'utilisent, et chaque appareil lent (loin, vieux, derrière trois murs) monopolise l'antenne plus longtemps pour envoyer la même quantité de données. Un seul vieux téléphone au fond du jardin peut ralentir toute la maison.

## Six générations en vingt-cinq ans

Les normes Wi-Fi portent des noms barbares (802.11n, 802.11ax…). Depuis 2018, on leur donne aussi un numéro, bien plus simple à retenir.

| Génération | Norme | Arrivée | Bandes | Débit maximal théorique | Ce qu'elle a apporté |
|---|---|---|---|---|---|
| Wi-Fi 4 | 802.11n | 2009 | 2,4 et 5 GHz | 600 Mbit/s | Plusieurs antennes qui émettent en parallèle (MIMO) |
| Wi-Fi 5 | 802.11ac | 2014 | 5 GHz | 3,5 Gbit/s | Des canaux bien plus larges, jusqu'à 160 MHz |
| Wi-Fi 6 | 802.11ax | 2019 | 2,4 et 5 GHz | 9,6 Gbit/s | Servir plusieurs appareils dans la même seconde de parole (OFDMA), économiser la batterie |
| Wi-Fi 6E | 802.11ax | 2021 | + 6 GHz | 9,6 Gbit/s | Une toute nouvelle bande, presque vide |
| Wi-Fi 7 | 802.11be | 2024 | 2,4, 5 et 6 GHz | 46 Gbit/s | Canaux de 320 MHz, et plusieurs bandes utilisées en même temps (MLO) |

!! [Les débits sur la boîte] Les chiffres de ce tableau sont des maximums de laboratoire : toutes les antennes, le canal le plus large, l'appareil collé à la borne, personne d'autre autour. Dans la vraie vie, un téléphone en Wi-Fi 6 à quelques mètres de la box obtient plutôt 300 à 800 Mbit/s, et ce débit est partagé. Comparez les générations entre elles, pas avec votre abonnement.

Le progrès le plus important du Wi-Fi 6 n'est pas la vitesse, c'est l'**organisation**. Avant, la borne parlait à un appareil, puis à un autre, puis à un troisième. Avec l'OFDMA, elle découpe son canal en petites tranches et sert plusieurs appareils dans le même instant, comme un bus qui dépose plusieurs passagers au même arrêt au lieu de faire un aller-retour pour chacun. Dans une maison pleine d'objets connectés qui envoient de tout petits messages, la différence est énorme.

ee [En 2026] Le Wi-Fi 7 équipe désormais les box haut de gamme et les téléphones récents. Le suivant, 802.11bn, que l'on appellera sans doute Wi-Fi 8, est en cours de normalisation : son objectif n'est plus la vitesse, mais la **fiabilité**, avec moins de coupures et une latence plus régulière.

## Trois bandes et des canaux

Une **bande** est une plage de fréquences que la loi réserve au Wi-Fi et aux appareils de faible puissance. Chaque bande est découpée en **canaux**. Les trois bandes ont des caractères bien différents.

- **2,4 GHz, la vieille campagnarde.** Les ondes portent loin et traversent bien les murs. Mais la bande est étroite : 13 canaux en Europe, espacés de 5 MHz alors qu'un canal en occupe 20. Seuls les canaux **1, 6 et 11** ne se marchent pas dessus. En plus, elle est partagée avec le Bluetooth, les babyphones, et les fours à micro-ondes, qui chauffent l'eau justement autour de 2,45 GHz.
- **5 GHz, la citadine.** Beaucoup plus de canaux, assez pour en coller plusieurs ensemble et faire des canaux de 80 ou 160 MHz. La portée est plus courte et les murs l'arrêtent davantage. Sur une partie des canaux (de 52 à 144), la box doit vérifier qu'aucun radar météo n'émet, et lui céder la place s'il en apparaît un : c'est le **DFS**.
- **6 GHz, l'autoroute neuve.** Ouverte au Wi-Fi en 2020 et 2021, réservée aux appareils Wi-Fi 6E et 7, elle est encore peu fréquentée. Sa portée est courte : souvent la pièce où se trouve la borne, la pièce d'à côté au mieux. Tous les pays ne l'ont pas ouverte de la même manière : toute la bande aux États-Unis, seulement sa moitié basse en Europe.

Un canal plus **large** transporte plus de données, exactement comme une route à quatre voies écoule plus de voitures qu'une route à une voie. Mais il occupe plus de place, et il a donc plus de chances de déborder sur celui du voisin.

Deux situations très différentes peuvent se produire :

- **même canal que le voisin** : les deux box s'entendent, comprennent qu'elles sont en train de parler et attendent chacune leur tour. On partage le temps, mais proprement ;
- **canal qui chevauche à moitié** : les deux box ne se comprennent pas, chacune prend les ondes de l'autre pour du bruit. C'est le pire cas. Mieux vaut être pile sur le canal 6 avec trois voisins que sur le canal 4, à cheval entre eux.

À vous de jouer. Vous êtes dans un immeuble : choisissez une bande, une largeur et un canal pour votre box, et regardez qui vous gênez.

@anim canaux

Trois leçons à tirer de l'animation :

1. en 2,4 GHz, restez en 20 MHz, et sur 1, 6 ou 11 ;
2. en 5 GHz, un canal de 80 MHz est un bon compromis ; 160 MHz n'est raisonnable que si personne n'est autour ;
3. en 6 GHz, vous pouvez vous étaler : il y a de la place pour tout le monde.

## Lire les ondes depuis sa machine

Voici un appartement simulé. **Sèna** est un ordinateur portable connecté en Wi-Fi à la box **Sô**. **Afi**, la télévision, est branchée par câble. Une seconde borne, **Nokoué**, prolonge le Wi-Fi jusqu'à la chambre du fond, où **Codjo** attend, déconnecté. Les voisins, eux, émettent leurs propres réseaux.

@labo wifi vue=reseau node=sena titre="Un appartement en Wi-Fi"
sena: nmcli device wifi list => les réseaux que la carte entend autour d'elle
sena: iw dev wlan0 link => la liaison radio en détail : borne, fréquence, signal, débit
sena: nmcli => l'état de chaque carte réseau, et les adresses obtenues
codjo: nmcli => le portable de la chambre du fond n'est connecté à rien
sena: ping -c 2 192.168.0.254 => par les ondes, la box répond comme par un câble

`nmcli` est l'outil de **NetworkManager**, le service qui gère le réseau sur la plupart des distributions Linux de bureau. `iw` parle directement au pilote de la carte Wi-Fi, et en dit plus sur la radio.

Le chiffre le plus utile est la **puissance du signal**, mesurée en **dBm**. L'échelle est négative et trompeuse : plus le nombre est proche de zéro, meilleur est le signal. Et elle est logarithmique : chaque fois qu'on perd 3 dBm, la puissance reçue est divisée par deux.

| Signal | Ce que ça donne |
|---|---|
| -30 à -50 dBm | Excellent : vous êtes près de la borne |
| -50 à -67 dBm | Bon : visio et jeux sans souci |
| -67 à -75 dBm | Moyen : ça marche, mais le débit baisse vite |
| -75 à -85 dBm | Faible : coupures, pages lentes |
| sous -85 dBm | À peine utilisable |

La colonne `SIGNAL` de `nmcli` traduit ce chiffre en note sur 100, et les petites barres font la même chose que l'icône de votre téléphone.

### Et sur votre vraie machine ?

| Système | Lister les réseaux | Détail de la liaison |
|---|---|---|
| Linux | `nmcli device wifi list` | `iw dev wlan0 link` (le nom de la carte peut changer : `iw dev` le donne) |
| Windows | `netsh wlan show networks mode=bssid` | `netsh wlan show interfaces` |
| macOS | menu Wi-Fi en maintenant la touche Option | `system_profiler SPAirPortDataType` |
| Android | Réglages, Wi-Fi, puis le réseau connecté | des applications d'analyse Wi-Fi donnent les canaux |

## Se connecter : nom, mot de passe et poignée de main

Quand vous touchez « Sô » sur votre téléphone et tapez le mot de passe, une petite conversation s'engage, en une fraction de seconde :

1. la borne **annonce** son nom, environ dix fois par seconde, dans une **balise** (_beacon_) ;
2. le téléphone **s'identifie** et demande à rejoindre le réseau (l'**association**) ;
3. les deux **prouvent** qu'ils connaissent le même mot de passe, et en tirent des clés de chiffrement ;
4. le Wi-Fi est en place : pour le reste du réseau, c'est comme si un câble venait d'être branché. Le téléphone demande alors une adresse au DHCP, exactement comme sur Ethernet.

Le point clé est l'étape 3 : **le mot de passe ne circule jamais sur les ondes**. Chacun fait un calcul à partir du mot de passe et de nombres tirés au hasard, puis montre à l'autre qu'il obtient le bon résultat. Toute la différence entre WPA2 et WPA3 est dans la façon de faire ce calcul. Suivez l'échange message par message, et regardez ce que récupère un espion qui enregistre tout.

@anim association

### Les sécurités, de la pire à la meilleure

| Sécurité | Verdict |
|---|---|
| **Ouvert**, sans mot de passe | Rien n'est chiffré par le Wi-Fi. Seuls HTTPS et un VPN vous protègent. |
| **WEP** (1999) | Cassé depuis 2001 : quelques minutes suffisent. À fuir. |
| **WPA** (2003) | Une rustine sur WEP, abandonnée elle aussi. |
| **WPA2** (2004) | Encore très répandu. Solide avec un mot de passe long, mais un espion qui enregistre une connexion peut essayer des mots de passe chez lui, sans limite. |
| **WPA3** (2018) | La norme actuelle. La poignée de main **SAE** empêche les essais hors ligne, et un mot de passe découvert plus tard ne permet pas de déchiffrer le passé. Obligatoire en 6 GHz. |

Dans les cafés et les gares, une variante permet de chiffrer même un réseau sans mot de passe : **Enhanced Open** (ou OWE). Chacun obtient sa propre clé, et son voisin de table ne peut plus lire son trafic.

Dans les entreprises et les universités, on ne partage pas un mot de passe commun : chaque personne se connecte avec son propre identifiant (c'est **WPA3-Entreprise**, avec **802.1X**). Quand quelqu'un s'en va, on désactive son compte, sans changer le mot de passe de tout le monde. Le réseau **eduroam**, présent dans des milliers d'universités du monde entier, fonctionne ainsi.

xx [Le bouton WPS] Beaucoup de box ont un bouton ou un code PIN « WPS » pour connecter un appareil sans taper le mot de passe. Le mode PIN a une faille de conception qui permet de le deviner en quelques heures. Désactivez-le dans les réglages de la box.

### Votre téléphone change d'adresse

Pendant la phase de recherche, un téléphone crie régulièrement « Y a-t-il un réseau que je connais ? ». Pendant des années, il le faisait avec sa vraie adresse MAC, ce qui permettait aux centres commerciaux de suivre les visiteurs d'un magasin à l'autre. Aujourd'hui, Android, iOS et Windows utilisent une **adresse MAC inventée**, différente pour chaque réseau. Nous en reparlerons à la séance sur les adresses MAC.

## Plusieurs bornes : répéteur et mesh

Une seule box ne couvre pas toujours toute la maison. Deux solutions existent.

- **Le répéteur** capte le signal de la box et le réémet. Simple et bon marché, mais s'il n'a qu'une radio, il doit écouter puis répéter sur le même canal : le débit est divisé par deux, au minimum.
- **Le système maillé**, ou **mesh** : plusieurs bornes qui travaillent ensemble, sous **un seul nom de réseau**. Elles se parlent entre elles sur une radio dédiée (ou mieux, par un câble), et aident les appareils à passer de l'une à l'autre quand vous vous déplacez, grâce aux normes 802.11k, v et r. On appelle ce passage l'**itinérance** (_roaming_).

@photo borne-plafond | Une borne Wi-Fi fixée au plafond d'un bureau, reliée par un seul câble Ethernet. Souvent, ce câble lui apporte aussi le courant (PoE)

Dans l'appartement simulé, Nokoué est une borne mesh. Dans la liste des réseaux, vous avez vu trois fois « Sô » : deux BSSID pour la box (2,4 et 5 GHz) et un pour Nokoué. Quand Codjo se connectera, depuis le fond de l'appartement, il choisira de lui-même la radio qu'il entend le mieux.

ii [Le meilleur Wi-Fi est un câble] Ce qui ne bouge pas (télévision, console, ordinateur de bureau, borne mesh) gagne presque toujours à être câblé. Chaque appareil branché libère du temps d'antenne pour ceux qui ne peuvent pas l'être.

## Les bons réflexes

Votre immeuble est encombré ? Voici l'ordre dans lequel agir.

1. **Placez la box** en hauteur, au centre du logement, hors d'un placard et loin du micro-ondes et des gros objets métalliques. C'est gratuit, et c'est souvent ce qui change le plus.
2. **Regardez les canaux** utilisés autour de vous (`nmcli device wifi list`, ou une application d'analyse sur téléphone) avant de toucher aux réglages.
3. **En 2,4 GHz**, gardez 20 MHz, sur 1, 6 ou 11, celui qui a le moins de monde. Cette bande sert surtout aux objets connectés et aux pièces éloignées.
4. **Préférez 5 et 6 GHz** pour tout ce qui est proche de la borne.
5. **Activez WPA3** (ou WPA2/WPA3 si de vieux appareils l'exigent), avec un mot de passe long : une phrase de quatre ou cinq mots vaut mieux que huit caractères compliqués.
6. **Créez un réseau invités** pour les visiteurs et les objets connectés : ils auront Internet, sans voir vos ordinateurs. La séance sur les VLAN vous montrera comment c'est fait.
7. **Câblez** ce qui peut l'être.

## Ce qu'il faut retenir

- Le Wi-Fi est de la radio : sur un canal, une seule voix à la fois, et un temps d'antenne partagé entre tous.
- Un réseau, c'est un nom (SSID) porté par une ou plusieurs radios (BSSID), sur un canal, dans une bande.
- 2,4 GHz porte loin mais il est encombré (canaux 1, 6, 11) ; 5 GHz est rapide ; 6 GHz est vaste mais de courte portée.
- Le signal se mesure en dBm : -50 est très bon, -80 est faible.
- WPA3 protège le mot de passe même contre un espion qui enregistre tout. WEP, WPA et le code PIN WPS sont à proscrire.
- Un système mesh, c'est plusieurs bornes sous un seul nom, qui aident les appareils à passer de l'une à l'autre.

## Projet de la séance

Le portable de la chambre du fond n'a pas Internet. Lisez les ondes, trouvez le mot de passe, connectez-le, et découvrez à quelle borne il s'accroche.

@tp wifi

@quiz
? Votre téléphone affiche trois fois le même nom de réseau, « Sô », avec trois adresses de borne différentes. Que se passe-t-il ?
- Un pirate a copié le réseau deux fois
+ Plusieurs radios portent le même nom : la box en 2,4 et en 5 GHz, et peut-être une borne mesh
- Le téléphone a un bug d'affichage
= Un SSID peut être porté par plusieurs radios, chacune avec son propre BSSID. L'appareil choisit celle qu'il entend le mieux.
? En 2,4 GHz, votre voisin est sur le canal 1 et un autre sur le canal 6. Quel canal choisir ?
- Le canal 3, au milieu, pour ne gêner personne
+ Le canal 1, le 6 ou le 11 : partager un canal vaut mieux que chevaucher deux voisins
- Le canal 13, le plus loin possible, toujours
= Sur le même canal, les box s'entendent et parlent à tour de rôle. À cheval sur deux canaux, elles se brouillent sans se comprendre.
? `iw` affiche « signal: -78 dBm ». Qu'en pensez-vous ?
- Excellent, puisque le nombre est grand
+ C'est faible : il faut se rapprocher de la borne ou en ajouter une
- C'est la puissance d'émission de la carte
= L'échelle est négative : plus on est proche de 0, meilleur est le signal. -78 dBm donnera un débit faible et des coupures.
? Pourquoi WPA3 est-il plus sûr que WPA2 face à un espion qui enregistre la connexion ?
- WPA3 envoie le mot de passe chiffré, WPA2 en clair
+ Avec WPA3, ce qui est enregistré ne permet pas d'essayer des mots de passe chez soi
- WPA3 cache le nom du réseau
= En WPA2, la poignée de main enregistrée permet de tester des milliards de mots de passe hors ligne. La poignée de main SAE de WPA3 l'empêche. Dans les deux cas, le mot de passe lui-même ne circule jamais.
? Quel est le principal apport du Wi-Fi 6 ?
- Il double la portée de la box
+ La borne sert plusieurs appareils dans le même instant au lieu de les servir l'un après l'autre
- Il remplace les adresses MAC par des adresses IP
= Grâce à l'OFDMA, le Wi-Fi 6 gère beaucoup mieux une maison pleine d'appareils.

@projet titre="Le Wi-Fi de l'appartement" questions=4 tp=wifi

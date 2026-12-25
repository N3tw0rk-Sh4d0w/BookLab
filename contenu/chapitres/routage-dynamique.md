# Le routage dynamique

résumé: Comment les routeurs s'échangent leurs routes tout seuls : les deux grandes familles de protocoles, OSPF à l'intérieur d'un réseau, BGP entre les 75 000 réseaux d'Internet, et ce qui se passe quand un câble tombe.

À la séance précédente, vous avez écrit des routes à la main. Avec deux routeurs, c'était facile. Avec quatre, il fallait déjà une feuille de papier pour ne pas oublier un retour.

Maintenant, imaginez un opérateur qui couvre tout un pays, par exemple le Bénin. Il a des routeurs à Cotonou, Porto-Novo, Bohicon, Parakou, Djougou, Natitingou, Kandi… Une centaine de liaisons entre eux, en fibre ou en faisceau hertzien. Une nuit, une pelleteuse coupe la fibre entre Bohicon et Parakou. Qui se lève pour réécrire les routes de cinquante routeurs ? Et combien de temps le Nord du pays reste-t-il coupé en attendant ?

Personne ne se lève. Les routeurs s'en chargent eux-mêmes. Ils se parlent en permanence, se racontent ce qu'ils voient, remarquent qu'un voisin s'est tu, et recalculent leurs chemins. Le trafic repart par un autre côté, en moins d'une seconde quand c'est bien réglé. C'est le **routage dynamique**, et c'est ce que vous allez construire dans cette séance.

!! [Avant de commencer] Il faut être à l'aise avec la table de routage et la règle du préfixe le plus long, vues dans la séance [Le routage](#/livre/routage). Ici, on ne change pas la façon dont un routeur *utilise* sa table. On change la façon dont elle se *remplit*.

## Ce qu'on attend d'un protocole de routage

Un protocole de routage, c'est une conversation entre routeurs. Elle a trois buts :

1. **Découvrir** les réseaux qui existent, même ceux qui sont à dix routeurs d'ici.
2. **Choisir** le meilleur chemin vers chacun, selon un critère connu de tous.
3. **Réagir** quand quelque chose change : un lien qui tombe, un routeur qui redémarre, un nouveau réseau qu'on branche.

Le protocole ne transporte pas vos données. Il ne fait que remplir la table de routage. Ensuite, c'est le noyau qui fait passer les paquets, exactement comme avec des routes écrites à la main. Vous verrez d'ailleurs que les routes apprises s'affichent dans `ip route` comme les autres, avec juste une petite étiquette en plus.

ii [Statique ou dynamique, pas l'un contre l'autre] Les routes statiques n'ont pas disparu. Votre box a une route par défaut écrite une fois pour toutes, et c'est très bien : elle n'a qu'une seule sortie. Le routage dynamique devient utile dès qu'il y a **plusieurs chemins possibles** et que l'on veut que le réseau choisisse tout seul entre eux.

## Deux façons de se raconter le réseau

Il existe deux grandes familles de protocoles. Pour les comprendre, revenons à nos villes.

### Le vecteur de distance : « on m'a dit que… »

Dans la première famille, chaque routeur ne connaît que ses voisins directs. Toutes les trente secondes, il leur dit : « Voici les réseaux que je sais joindre, et à combien de sauts ». Le voisin ajoute 1 à chaque distance, garde la meilleure proposition pour chaque réseau, et répète à son tour à ses propres voisins.

C'est un peu comme demander son chemin au marché. « Natitingou ? Va voir le chauffeur là-bas, il dit que c'est à trois arrêts. » Vous ne voyez pas la carte. Vous faites confiance à ce qu'on vous raconte.

Le représentant le plus connu est **RIP** (*Routing Information Protocol*), un des plus vieux protocoles d'Internet. Il compte en **sauts** : un routeur traversé égale 1. Il est simple, il fonctionne, et il a deux gros défauts :

- **Il est lent à apprendre les mauvaises nouvelles.** Quand un réseau disparaît, les routeurs continuent un moment à se répéter la vieille rumeur, en augmentant le compte à chaque tour : 3 sauts, 4, 5… C'est le fameux problème du **comptage à l'infini**. RIP le coupe en décrétant que 16 sauts veut dire « injoignable ». Un réseau de RIP ne peut donc pas faire plus de 15 routeurs de large.
- **Il ne regarde pas les débits.** Pour RIP, un saut en fibre à 10 Gbit/s vaut un saut sur une vieille ligne à 2 Mbit/s. Il préférera toujours le chemin le plus court en nombre de routeurs, même s'il est cent fois plus lent.

On rencontre encore RIP dans de petits réseaux et dans les cours, mais on ne le choisit plus pour un réseau neuf.

### L'état des liens : « voici la carte »

Dans la deuxième famille, chaque routeur fait une chose différente. Il ne raconte pas ce qu'il *croit savoir* sur les réseaux lointains. Il annonce seulement ce qu'il *voit de ses propres yeux* : « Je suis le routeur de Parakou. J'ai un lien vers Bohicon, qui coûte 10. Un lien vers Djougou, qui coûte 2. Et le réseau 10.2.0.0/24 est branché chez moi. »

Cette petite annonce s'appelle un **LSA** (*Link State Advertisement*, annonce d'état de lien). Elle est recopiée de routeur en routeur jusqu'à ce que **tous** l'aient reçue. C'est l'**inondation** (*flooding*).

Au bout d'un moment, chaque routeur a la collection complète des annonces : la **base d'état des liens**, ou LSDB. Et avec toutes ces pièces, il peut dessiner la carte entière du réseau. Il n'a plus qu'à calculer, sur cette carte, le chemin le plus court vers chaque destination.

Le calcul utilise un algorithme publié en 1959 par le chercheur néerlandais Edsger Dijkstra. On l'appelle aussi **SPF** (*Shortest Path First*, le plus court chemin d'abord). Essayez-le vous-même avant d'aller plus loin.

@anim dijkstra

Regardez bien comment il avance. Il part de la ville de départ, avec une distance de 0. À chaque étape, il prend la ville **la plus proche qu'il n'a pas encore fixée**, il la fixe, et il regarde si passer par elle raccourcit le trajet vers ses voisines. Quand toutes les villes sont fixées, il a le meilleur chemin vers chacune.

Changez le départ, puis provoquez une panne. Remarquez la dernière colonne, « Premier saut ». C'est la seule chose qu'un routeur garde du calcul : pour aller à Natitingou, je passe le paquet à tel voisin. Le reste du trajet, c'est le problème des routeurs suivants, qui ont fait le même calcul sur la même carte. Le principe de la séance précédente tient toujours : chaque routeur prend une décision locale. Mais cette fois, tous la prennent avec la même carte en main.

cc [À vous] Dans l'animation, avec le départ à Cotonou et sans panne, quel est le chemin vers Parakou ? Il passe par Porto-Novo puis Abomey, pour un coût total de 1 + 2 + 5 = 8. Le lien direct Porto-Novo – Parakou coûte 8 à lui seul, ce qui ferait 9 en tout. Le chemin qui traverse plus de villes est donc le moins cher. RIP, qui compte les sauts, aurait choisi l'autre.

| | Vecteur de distance (RIP) | État des liens (OSPF, IS-IS) |
| Ce que chaque routeur connaît | Ses voisins et leurs « on-dit » | La carte entière |
| Ce qu'il envoie | Toute sa table, régulièrement | Ses propres liens, quand ils changent |
| Le critère | Le nombre de sauts | Un coût, souvent lié au débit |
| Réaction à une panne | Lente, parfois des dizaines de secondes | Rapide, souvent moins d'une seconde |
| Ce qu'il demande au routeur | Presque rien | Plus de mémoire et de calcul |

### À l'intérieur ou entre les réseaux

Une deuxième distinction compte autant que la première : **où** le protocole travaille.

- Un **IGP** (*Interior Gateway Protocol*) travaille à l'intérieur d'un réseau qui appartient à une seule organisation : une entreprise, un campus, un opérateur. Tout le monde se fait confiance, et on cherche simplement le chemin le plus rapide. OSPF, IS-IS et RIP sont des IGP.
- Un **EGP** (*Exterior Gateway Protocol*) travaille **entre** des organisations différentes, qui ne se font pas confiance et ont chacune leurs intérêts commerciaux. Aujourd'hui, il n'en reste qu'un : **BGP**.

Un réseau géré par une seule organisation, avec sa propre politique de routage, s'appelle un **système autonome** (AS). Internet, c'est plus de 75 000 systèmes autonomes reliés entre eux. À l'intérieur de chacun, un IGP. Entre eux, BGP.

## OSPF, le protocole des réseaux d'entreprise

**OSPF** (*Open Shortest Path First*) est le protocole à état des liens le plus répandu. Sa version actuelle pour IPv4, OSPFv2, est décrite dans le RFC 2328 de 1998. Il est ouvert, tous les constructeurs le parlent, et Linux le parle aussi grâce à **FRRouting**.

Le réseau de cette séance a trois sites : Cotonou, Parakou et Natitingou. Chacun a un PC et un routeur. Les trois routeurs, Ouémé, Okpara et Mékrou, sont reliés en triangle. Entre Cotonou et Parakou, et entre Parakou et Natitingou, il y a de la fibre à 1 Gbit/s. Entre Cotonou et Natitingou, il y a une vieille liaison à 10 Mbit/s. Elle est plus directe sur la carte, mais elle est cent fois plus lente.

@labo ospf vue=reseau node=r1 titre="Trois sites qui se parlent en OSPF"
r1: vtysh -c 'show ip ospf neighbor' => les voisins d'Ouémé : tous deux en Full
r1: vtysh -c 'show ip route' => la table vue par FRRouting, avec les routes apprises (O)
r1: ip route => la même chose, vue par le noyau : proto ospf
kossi: traceroute -n 10.3.0.10 => vers Natitingou : par Parakou, pas par le lien direct
r2: tcpdump -n -c 2 -i eth2 ospf => les Hello qui passent toutes les dix secondes
r1: vtysh -c 'show ip ospf database' => la base d'état des liens : une annonce par routeur

Prenez le temps de lire chaque sortie, ligne par ligne. Chacune a son explication quand vous cliquez dessus. Voici ce qui se passe derrière.

### Se trouver : les Hello

Dès qu'on active OSPF sur une interface, le routeur envoie un petit paquet **Hello** toutes les **10 secondes**. Il part vers l'adresse de multidiffusion **224.0.0.5**, qui veut dire « tous les routeurs OSPF de ce câble ». OSPF ne passe ni par TCP ni par UDP : il a son propre numéro de protocole IP, le **89**. Et ses paquets ont un TTL de 1, car ils ne doivent jamais franchir un routeur.

Le Hello contient l'identité du routeur, son *router-id*, et surtout la **liste des voisins qu'il entend déjà**. C'est ce qui permet la poignée de main :

| État | Ce que ça veut dire |
| Init | J'ai reçu un Hello de toi, mais tu ne me cites pas encore. |
| 2-Way | Tu me cites dans ton Hello : on s'entend tous les deux. |
| Exchange, Loading | On compare nos bases et on s'envoie les annonces qui manquent. |
| **Full** | Nos deux bases sont identiques. Tout va bien. |

Le *router-id* est un simple numéro sur 32 bits, écrit comme une adresse IPv4. Par défaut, FRRouting prend la plus grande adresse IPv4 du routeur, mais on peut le fixer avec `ospf router-id`. C'est une bonne habitude : sinon, il change quand on modifie une adresse.

xx [Deux routeurs restent bloqués en Init ou n'apparaissent jamais] Pour devenir voisins, deux routeurs doivent être d'accord sur plusieurs choses : le même réseau et le même masque sur le câble, les mêmes minuteries Hello et Dead, la même aire. Un masque en /24 d'un côté et en /25 de l'autre suffit à les empêcher de se parler. Regardez les Hello avec `tcpdump -v -i eth1 ospf` : vous verrez les valeurs de chacun.

### Partager la carte : les LSA

Une fois voisins, les routeurs s'envoient leurs annonces. Chaque LSA porte un **numéro de séquence**. Il commence à 0x80000001 et augmente à chaque nouvelle version. Quand un routeur reçoit une annonce, il compare ce numéro avec celle qu'il a déjà :

- si elle est plus récente, il la garde et la recopie à tous ses autres voisins ;
- si elle est identique ou plus ancienne, il l'ignore.

Grâce à ce numéro, l'inondation s'arrête toute seule, même dans un réseau plein de boucles. Et une vieille annonce qui traînerait ne peut pas écraser une nouvelle.

Dans `show ip ospf database`, vous voyez une ligne par routeur : qui a fait l'annonce (*ADV Router*), son âge en secondes, son numéro de séquence (*Seq#*) et le nombre de liens qu'elle décrit. Les trois routeurs ont exactement la même base. C'est le but.

### Choisir : le coût

OSPF ne compte pas les sauts. Chaque interface a un **coût**, et le meilleur chemin est celui dont la somme des coûts est la plus petite. Par défaut, le coût se calcule ainsi :

**coût = 100 Mbit/s ÷ débit de l'interface**, avec 1 au minimum.

Sur nos trois sites, la fibre à 1 Gbit/s coûte donc 1, et la liaison à 10 Mbit/s coûte 10. Pour aller de Cotonou à Natitingou, le chemin par Parakou coûte 1 + 1 = 2 et le lien direct coûte 10. OSPF passe par Parakou, et c'est ce que montrait le `traceroute`.

Dans `show ip route`, chaque route OSPF porte deux nombres entre crochets, par exemple `[110/3]`. Le 3 est le coût total. Le 110 est la **distance administrative** : le degré de confiance que FRRouting accorde à la source de la route. Plus il est bas, plus la source est crue. Quand deux sources proposent le même réseau avec le même préfixe, la plus crue gagne.

| Source de la route | Distance administrative dans FRRouting |
| Réseau branché directement | 0 |
| Route statique | 1 |
| BGP entre deux AS (eBGP) | 20 |
| OSPF | 110 |
| RIP | 120 |
| BGP à l'intérieur d'un AS (iBGP) | 200 |

ee [Le piège du débit de référence] Avec la formule par défaut, une interface à 1 Gbit/s et une à 100 Gbit/s ont le même coût : 1. Pour OSPF, elles se valent. Sur un réseau moderne, on relève donc le débit de référence sur **tous** les routeurs, par exemple avec `auto-cost reference-bandwidth 100000` (en Mbit/s, soit 100 Gbit/s). Il faut le faire partout : sinon chaque routeur calcule des coûts différents, et les chemins deviennent incohérents.

On peut aussi forcer le coût d'une interface à la main, avec `ip ospf cost`. C'est utile quand le débit ne dit pas tout : une liaison satellite rapide mais lointaine, une liaison facturée au volume, que l'on veut garder en secours.

### Réagir : quand un lien tombe

Il y a deux façons de découvrir une panne :

- **La carte réseau perd la porteuse.** Le câble est arraché, la fibre est coupée juste devant le routeur. Le noyau le voit tout de suite, OSPF retire le lien, publie une nouvelle annonce, et tout le monde recalcule. Le trafic repart en une fraction de seconde.
- **Le voisin se tait.** La panne est plus loin, ou le routeur d'en face est planté alors que le câble est toujours là. Rien ne bouge côté électrique. OSPF attend alors l'intervalle **Dead**, 40 secondes par défaut, soit quatre Hello manqués, avant de déclarer le voisin mort.

Quarante secondes, c'est une éternité pour un appel vidéo. On peut baisser les minuteries, mais chaque Hello en plus coûte un peu de travail. Les opérateurs utilisent donc un petit protocole à part, **BFD** (*Bidirectional Forwarding Detection*). Il ne fait qu'une chose : envoyer des battements de cœur très rapides, toutes les 50 ou 300 millisecondes. Dès qu'il en manque trois, il prévient OSPF. La panne est détectée en moins d'une seconde.

### Grandir : les aires

Dans un très grand réseau, chaque changement fait recalculer tous les routeurs, et la base devient énorme. OSPF découpe alors le réseau en **aires**. L'aire 0, la **dorsale**, est au centre, et toutes les autres s'y rattachent. Les routeurs à la frontière, les **ABR**, résument une aire pour les autres : « derrière moi, il y a 10.8.0.0/16 », sans le détail de chaque lien. Une panne dans une aire ne fait recalculer que cette aire.

Pour un réseau de quelques dizaines de routeurs, une seule aire 0 suffit. C'est ce que vous ferez ici.

### Les bonnes manières

Trois réglages font la différence entre un OSPF de TP et un OSPF de production :

- **`passive-interface`** : on annonce le réseau d'un site, mais on n'envoie pas de Hello sur le câble des PC. Sinon, n'importe quel portable branché là pourrait se faire passer pour un routeur et injecter de fausses routes.
- **L'authentification** : les routeurs signent leurs paquets avec une clé partagée. Un Hello non signé est ignoré.
- **`default-information originate`** : le routeur qui a la sortie vers Internet annonce lui-même la route par défaut aux autres. Personne n'a besoin de l'écrire à la main.

### FRRouting et vtysh

Sur Linux, le routage dynamique est assuré par **FRRouting**, souvent appelé FRR. C'est une suite de démons, un par protocole : `ospfd`, `ospf6d`, `bgpd`, `ripd`, `isisd`… On choisit ceux qui tournent dans le fichier `/etc/frr/daemons`. On les configure tous depuis un même terminal, **vtysh**.

vtysh imite la ligne de commande des routeurs de grandes marques. Si vous l'apprenez ici, vous saurez vous débrouiller sur la plupart des routeurs professionnels. Elle a des **modes** emboîtés, et l'invite vous dit toujours où vous êtes :

| Invite | Mode | Pour quoi faire |
| `oueme#` | Exécution | Regarder : les commandes `show` |
| `oueme(config)#` | Configuration | Changer les réglages généraux. On y entre avec `conf t`. |
| `oueme(config-router)#` | Protocole | Régler OSPF. On y entre avec `router ospf`. |
| `oueme(config-if)#` | Interface | Régler une carte, par exemple son coût. On y entre avec `interface eth2`. |

`exit` remonte d'un cran, `end` revient tout en haut. Les commandes s'abrègent tant qu'il n'y a pas d'ambiguïté : `sh ip ro` veut dire `show ip route`. Et tant que vous n'avez pas tapé `write`, vos changements disparaîtront au prochain redémarrage.

Voici la configuration complète d'Ouémé :

```
vtysh
conf t
router ospf
 ospf router-id 10.1.0.254
 network 10.1.0.0/24 area 0
 network 10.0.12.0/30 area 0
 network 10.0.13.0/30 area 0
 passive-interface eth0
end
write
```

La ligne `network` ne veut pas dire « annonce ce réseau ». Elle veut dire : « **active OSPF sur toutes mes interfaces dont l'adresse tombe dans ce préfixe**, et annonce leur réseau ». C'est pour ça qu'on écrit les petits réseaux /30 entre routeurs : c'est sur eux que les Hello doivent passer.

À vous de jouer. Le réseau est vierge : aucun routeur ne parle OSPF. Vous allez l'allumer site par site, regarder les voisins se trouver, puis couper un câble pour voir le réseau se réorganiser.

@tp ospf

ii [Ce que fait le simulateur] Le simulateur fait tourner un OSPF simplifié mais fidèle : vrais Hello toutes les 10 secondes, vraie inondation avec numéros de séquence, vrai calcul de Dijkstra, et un vrai démon mort au bout de 40 secondes de silence. Il simplifie l'élection du routeur désigné (DR) et ne gère qu'une seule aire. Les sorties de vtysh reprennent le format de FRRouting 10.

## IS-IS, le cousin des opérateurs

Si vous travaillez un jour chez un grand opérateur, vous croiserez peut-être **IS-IS** plutôt qu'OSPF. C'est aussi un protocole à état des liens, avec le même Dijkstra dedans. Il est né pour un autre modèle de réseau, celui de l'OSI, et n'utilise donc pas IP pour ses propres messages. Il passe directement dans les trames.

Ce détail en a fait le favori des très grands réseaux. Il transporte IPv4 et IPv6 dans un seul protocole, il est facile à étendre, et il sert de base aux techniques récentes comme le *segment routing*. Pour un réseau d'entreprise, OSPF reste le choix le plus courant.

## BGP, le protocole qui tient Internet

Changeons d'échelle. Votre opérateur a peut-être un très bon OSPF dans son réseau. Mais quand vous ouvrez une vidéo hébergée aux États-Unis, le paquet doit traverser d'autres opérateurs : un câble sous-marin, un transitaire européen, puis le réseau de l'hébergeur. Comment l'opérateur béninois sait-il que telle adresse se trouve « par là » ?

Grâce à **BGP** (*Border Gateway Protocol*). Sa version 4, décrite dans le RFC 4271, est le seul protocole de routage utilisé entre les systèmes autonomes d'Internet.

### Les systèmes autonomes

Chaque AS a un numéro, l'**ASN**, attribué par l'un des cinq registres régionaux : le RIPE NCC pour l'Europe, l'ARIN pour l'Amérique du Nord, l'APNIC pour l'Asie-Pacifique, le LACNIC pour l'Amérique latine, **AFRINIC** pour l'Afrique. Quelques numéros connus : 15169 pour Google, 13335 pour Cloudflare, 32934 pour Facebook. Au début, les ASN tenaient sur 16 bits. Ils sont passés à 32 bits quand les 65 536 premiers numéros sont venus à manquer, un peu comme les adresses IPv4.

Un AS annonce à ses voisins les blocs d'adresses qu'il possède : « 203.0.113.0/24, c'est chez moi ». Les voisins le répètent à leurs propres voisins, en ajoutant leur propre numéro au début. Une annonce arrive donc avec tout son voyage écrit dedans : l'**AS_PATH**.

```
203.0.113.0/24   AS_PATH : 3356 37090 64500
```

Ici, le réseau 203.0.113.0/24 appartient à l'AS 64500. Pour l'atteindre, on passe par l'AS 3356, puis par l'AS 37090. L'AS_PATH sert à deux choses. Il évite les boucles : un routeur qui voit son propre numéro dans le chemin jette l'annonce. Et il donne une idée de la distance : moins il y a d'AS à traverser, mieux c'est, en général.

### BGP est un vecteur de chemins, et un protocole de politique

BGP ressemble au vecteur de distance : chacun répète ce qu'il a entendu. Mais au lieu d'une simple distance, il transmet le chemin complet. On dit que c'est un protocole à **vecteur de chemins**.

Sa grande différence, c'est qu'il ne cherche pas le chemin le plus *rapide*. Il cherche le chemin que l'opérateur *préfère*, et les préférences sont souvent commerciales :

- Un **client** paie pour que l'on transporte son trafic. On préfère toujours lui envoyer les paquets directement.
- Un **pair** échange du trafic gratuitement avec nous, parce que ça arrange les deux. On passe par lui pour joindre ses clients, mais pas pour le reste d'Internet.
- Un **transitaire** est un fournisseur qu'on paie. On ne l'utilise que quand on n'a pas mieux.

Les opérateurs règlent tout cela avec des attributs : la *local preference* pour dire quelle sortie on préfère, le MED pour suggérer à un voisin par où entrer, les communautés pour étiqueter les routes. Le chemin choisi n'est donc pas forcément le plus court. Il est celui qui respecte les contrats.

Les pairs se rencontrent souvent dans des **points d'échange Internet** (IXP). Ce sont des salles où des dizaines d'opérateurs branchent leurs routeurs sur le même grand switch et échangent leur trafic local sans faire de détour par un autre pays. Il en existe plusieurs centaines dans le monde, de DE-CIX à Francfort et AMS-IX à Amsterdam jusqu'à IX.br au Brésil ou NAPAfrica en Afrique du Sud. Chaque IXP garde le trafic local au pays : il va plus vite et coûte moins cher.

@photo ixp-brassage-optique | Dans un point d'échange, à Amsterdam : des dizaines de fibres jaunes, chacune vers l'équipement d'un réseau membre

### Comment deux routeurs BGP se parlent

Deux routeurs BGP, des *pairs* ou *voisins*, ouvrent une simple **connexion TCP sur le port 179**. C'est une vraie différence avec OSPF, qui découvre ses voisins tout seul. En BGP, on écrit l'adresse de chaque voisin à la main, et l'on s'entend avec lui avant de brancher. Ensuite, ils échangent quatre sortes de messages :

| Message | Rôle |
| OPEN | « Bonjour, je suis l'AS 64500, voici mes capacités. » |
| UPDATE | « Voici de nouvelles routes », ou « celles-ci ne marchent plus ». |
| KEEPALIVE | « Je suis toujours là », toutes les 60 secondes par défaut. |
| NOTIFICATION | « Erreur, je ferme la session. » |

Après l'échange initial, plus rien ne circule à part les KEEPALIVE et les changements. On appelle **eBGP** une session entre deux AS différents, et **iBGP** une session entre deux routeurs du même AS, qui partagent ce qu'ils ont appris à la frontière.

La table BGP complète d'Internet est énorme. Elle a dépassé **un million de préfixes IPv4** en 2024, plus environ 200 000 en IPv6. Un routeur de cœur de réseau doit tous les garder en mémoire et choisir pour chacun.

### Quand BGP se trompe

BGP a été conçu quand tous les opérateurs se connaissaient. Par défaut, un routeur croit ce que ses voisins lui annoncent. Cette confiance a donné quelques pannes célèbres.

**Février 2008, YouTube disparaît.** Le gouvernement pakistanais ordonne de bloquer YouTube dans le pays. Un opérateur local veut le faire en annonçant un faux chemin vers les adresses de YouTube, pour aspirer le trafic et le jeter. Il annonce 208.65.153.0/24, alors que YouTube annonce un bloc plus large, un /22. Mais l'annonce fuit chez son transitaire, qui la répète au monde entier. Et vous connaissez la règle : **le préfixe le plus long gagne**. Pendant environ deux heures, une bonne partie d'Internet envoie le trafic de YouTube au Pakistan, où il est jeté.

**Octobre 2021, Facebook s'éteint.** Le 4 octobre, une commande de maintenance mal vérifiée coupe les liaisons du réseau interne de Facebook. Ses serveurs DNS, qui ne joignent plus le reste du réseau, retirent alors automatiquement leurs annonces BGP. En quelques minutes, plus aucun opérateur au monde ne sait comment atteindre facebook.com, Instagram ou WhatsApp. La panne dure environ six heures. Les outils internes passant eux aussi par ce réseau, les ingénieurs ont du mal à réparer à distance, et même à entrer dans certains bâtiments.

Pour limiter ces accidents, on a ajouté une couche de vérification : **RPKI**. Le propriétaire d'un bloc d'adresses signe un petit certificat, un **ROA**, qui dit « ce préfixe ne peut être annoncé que par tel AS, avec telle longueur maximale ». Les routeurs qui vérifient les ROA rejettent les annonces qui ne collent pas. Aujourd'hui, environ la moitié des préfixes d'Internet sont couverts par un ROA, et la plupart des grands opérateurs rejettent les annonces invalides. RPKI aurait bloqué la fuite de 2008. Il n'aurait rien changé en 2021, car Facebook s'était retiré tout seul.

!! [Ce que vous pouvez observer dès aujourd'hui] Des sites publics, appelés *looking glasses*, montrent la table BGP vue depuis un grand opérateur. Le site bgp.he.net, par exemple, permet de chercher un ASN ou une adresse IP et de voir qui annonce quoi. Cherchez l'adresse IP de votre propre connexion : vous trouverez le numéro d'AS de votre fournisseur d'accès et ses voisins.

ii [Pourquoi BGP n'est pas dans le simulateur] Le simulateur fait tourner OSPF, mais pas BGP. Monter une session BGP utile demande au moins deux AS, des politiques et des dizaines de préfixes. Vous apprendrez à le faire sur de vrais routeurs, avec le même `vtysh` que dans cette séance : `router bgp 64500`, puis `neighbor … remote-as …`. Tout ce que vous savez déjà sur les modes et les commandes `show` s'applique.

## Lequel choisir ?

| | Route statique | OSPF | BGP |
| Où | Une sortie unique, une petite agence | À l'intérieur d'un réseau : entreprise, campus, opérateur | Entre des réseaux qui appartiennent à des organisations différentes |
| Découvre ses voisins | Non | Oui, avec les Hello | Non, on les écrit à la main |
| Critère | Celui que vous avez écrit | Le coût, lié au débit | La politique, puis la longueur de l'AS_PATH |
| Réagit aux pannes | Non | Oui, en moins d'une seconde avec BFD | Oui, mais plus lentement |
| Taille raisonnable | Quelques routes | Des centaines de routeurs, plus avec des aires | Tout Internet |
| Transport | Aucun | Directement sur IP, protocole 89 | TCP, port 179 |

Dans la vraie vie, les trois cohabitent. Une entreprise a souvent un OSPF entre ses sites, une route par défaut statique ou annoncée par OSPF vers sa sortie Internet, et, si elle a deux fournisseurs d'accès, une session BGP avec chacun.

## Et IPv6 ?

Tout ce que vous avez vu existe aussi pour IPv6, mais pas toujours dans le même protocole :

- **OSPFv3** (RFC 5340) est la version d'OSPF pour IPv6. Le principe est identique : Hello, LSA, Dijkstra. Mais c'est un autre protocole, avec ses propres messages, qui parle entre adresses fe80 et utilise l'adresse de groupe ff02::5. Dans FRRouting, c'est un autre démon : `ospf6d`. Votre OSPF IPv4 ne s'occupe donc **pas** de vos routes IPv6.
- **IS-IS** transporte IPv4 et IPv6 dans le même protocole. C'est un des arguments des opérateurs qui l'ont choisi.
- **BGP** sait transporter plusieurs familles d'adresses dans la même session, grâce à ses extensions **multiprotocole** (MP-BGP). Une seule session peut annoncer à la fois des préfixes IPv4 et IPv6.

Ce détail donne lieu à un piège classique : un réseau double pile, en IPv4 et IPv6, où seul OSPFv2 tourne. Tout semble fonctionner. Puis un lien tombe, IPv4 se réorganise tout seul, et IPv6 reste coupé, parce que ses routes avaient été écrites à la main. Vous allez le provoquer vous-même dans le projet.

## Ce qu'il faut retenir

- Un protocole de routage **remplit la table** automatiquement. Il découvre les réseaux, choisit les meilleurs chemins et réagit aux pannes. Le transfert des paquets ne change pas.
- **Vecteur de distance** (RIP) : chacun répète ce qu'il a entendu, en comptant les sauts. C'est simple, mais lent à réagir et aveugle aux débits.
- **État des liens** (OSPF, IS-IS) : chacun annonce ses propres liens, tout le monde a la même carte, et chacun calcule le plus court chemin avec Dijkstra.
- OSPF : des **Hello** toutes les 10 s vers 224.0.0.5, en protocole IP 89. Les voisins passent par Init et 2-Way jusqu'à **Full**. Un voisin silencieux 40 s est déclaré mort.
- Le **coût** OSPF vaut 100 Mbit/s divisé par le débit. Relevez le débit de référence sur un réseau moderne. Les routes OSPF s'affichent `[110/coût]` dans vtysh et `proto ospf` dans `ip route`.
- **FRRouting** fait tourner les protocoles sous Linux. On le configure avec **vtysh**, en modes emboîtés, et on sauvegarde avec `write`.
- **BGP** relie les systèmes autonomes d'Internet. Il passe par TCP 179, transporte l'**AS_PATH** et choisit selon des **politiques**, pas selon la vitesse.
- BGP fait confiance par défaut. **RPKI** et les ROA vérifient qui a le droit d'annoncer quoi.
- En IPv6, il faut **OSPFv3**, ou IS-IS. OSPFv2 ne s'occupe que d'IPv4.

## Pour vérifier

@quiz
? Pourquoi RIP choisirait-il un mauvais chemin dans le réseau des trois sites ?
- Parce qu'il ne connaît pas IPv4
+ Parce qu'il compte les sauts : le lien direct à 10 Mbit/s fait 1 saut, contre 2 par la fibre
- Parce qu'il ne peut pas dépasser trois routeurs
= RIP ne regarde pas le débit. Pour lui, le lien direct de Cotonou à Natitingou est le meilleur, même s'il est cent fois plus lent que le détour par Parakou.
? Dans un protocole à état des liens, qu'est-ce qu'un routeur annonce aux autres ?
- Toute sa table de routage
+ Ses propres liens et leur coût
- La liste des PC de son réseau
= Chaque routeur décrit seulement ce qu'il voit directement. En réunissant les annonces de tous, chacun reconstruit la carte complète.
? Ouémé voit Okpara dans l'état Init et n'avance plus. Qu'est-ce que ça veut dire ?
- Okpara est éteint
+ Ouémé reçoit les Hello d'Okpara, mais Okpara ne cite pas Ouémé dans les siens
- Les deux bases sont déjà identiques
= Init, c'est une conversation à sens unique. Souvent, les Hello d'Ouémé ne sont pas acceptés de l'autre côté : un masque différent, des minuteries différentes, ou une interface passive.
? Avec le débit de référence par défaut, combien coûte une interface à 10 Gbit/s ? Et une à 1 Gbit/s ?
- 10 et 100
- 0,01 et 0,1
+ 1 et 1
= 100 Mbit/s divisé par 10 000 Mbit/s donne 0,01, arrondi au minimum de 1. Les deux interfaces coûtent donc 1, et OSPF ne voit pas la différence. C'est pour ça qu'on relève le débit de référence.
? En février 2008, pourquoi l'annonce pakistanaise a-t-elle gagné sur celle de YouTube ?
- Parce que le Pakistan avait un AS_PATH plus court
+ Parce que son préfixe, un /24, était plus précis que le /22 de YouTube
- Parce que BGP préfère les annonces les plus récentes
= La règle du préfixe le plus long s'applique à toute la table. Un /24 plus précis l'emporte sur le /22 qui le contient, quelle que soit sa source.
? Un réseau en double pile fait tourner OSPFv2. Un lien tombe. Que se passe-t-il ?
- IPv4 et IPv6 se réorganisent tous les deux
+ IPv4 se réorganise tout seul. IPv6 reste en panne s'il n'a pas son propre protocole, comme OSPFv3
- Les deux restent en panne jusqu'à la réparation
= OSPFv2 ne transporte que des routes IPv4. Pour IPv6, il faut OSPFv3, IS-IS, ou des routes écrites à la main… qui ne voient pas les pannes.

## Projet du niveau 2

Vous avez maintenant tout ce qu'il faut pour relier des réseaux comme un vrai administrateur : les adresses, les sous-réseaux, IPv6, ARP et NDP, les routes statiques et OSPF. Le projet réunit tout ça.

Une entreprise a trois agences, à Cotonou, Parakou et Natitingou. Les adresses sont déjà en place, en IPv4 et en IPv6. Vous allez faire circuler le trafic entre les trois sites dans les deux versions d'IP. IPv4 passera par OSPF, IPv6 par des routes écrites à la main. Puis vous couperez un câble pour voir la différence de comportement entre les deux.

@projet titre="Relier trois sites en IPv4 et en IPv6" questions=5 tp=ospf,trois-sites

# Les adresses IPv4

résumé: L'adresse qui permet de sortir de chez soi : comment elle est faite, comment son masque dit qui est votre voisin, quelles plages sont spéciales, et pourquoi il n'en reste presque plus.

Au niveau 1, vous avez appris à faire parler des machines branchées sur le même réseau local, grâce aux adresses MAC. C'est parfait pour la maison. Mais pour joindre un serveur au Japon, l'adresse MAC ne sert à rien. Elle ne dit pas **où** se trouve la carte : `3c:22:fb:10:00:01` peut être n'importe où sur la planète.

C'est un peu comme le numéro de série gravé sous votre téléphone. Il le désigne de façon unique, mais personne ne pourrait vous envoyer une lettre avec. Pour le courrier, il faut une adresse qui se lit du plus général au plus précis : un pays, une ville, un quartier, une rue, un numéro. C'est exactement ce que fait l'**adresse IP**, la vedette de la couche 3.

## Sortir de son réseau

La couche 3 a un métier : faire passer des messages **d'un réseau à un autre**, de proche en proche, jusqu'à destination. Internet n'est rien d'autre qu'un immense assemblage de réseaux reliés par des **routeurs**. Pour aller du réseau de votre maison à celui d'un hébergeur, on traverse plusieurs réseaux intermédiaires, comme on traverse plusieurs pièces pour aller du salon au jardin.

@anim pieces

Pour que ça marche, chaque adresse IP se coupe en deux morceaux :

- la **partie réseau**, qui dit dans quel réseau se trouve la machine (le quartier) ;
- la **partie machine**, qui dit quelle machine dans ce réseau (le numéro de la maison).

Les routeurs du monde n'ont pas besoin de connaître chaque machine : il leur suffit de savoir vers où envoyer chaque **réseau**. C'est ce qui permet à Internet de tenir avec des milliards d'appareils.

## À quoi ressemble une adresse IPv4

Une adresse **IPv4** (version 4 du protocole IP, en service depuis 1983) fait **32 bits**, soit **4 octets**. Pour la lire facilement, on écrit chaque octet en décimal, séparé par des points :

```
   192   .   168   .    1    .   10
11000000  10101000  00000001  00001010
```

Chaque nombre va donc de 0 à 255, comme tout octet. `192.168.1.10` est une adresse valide ; `192.168.1.300` ne l'est pas.

Avec 32 bits, on peut écrire 2³², soit environ **4,3 milliards** d'adresses. Ça paraissait énorme en 1981. Ça ne l'est plus du tout : nous y reviendrons.

## Le masque : où s'arrête la partie réseau

Rien, dans `192.168.1.10`, ne dit où finit la partie réseau. Il faut une seconde information : le **masque**. C'est lui aussi un nombre de 32 bits, qui commence par une suite de **1** (les bits de la partie réseau), suivie de **0** (les bits de la partie machine).

```
Adresse   192.168.1.10      11000000.10101000.00000001.00001010
Masque    255.255.255.0     11111111.11111111.11111111.00000000
                            └────── partie réseau ─────┘└machine┘
```

On peut écrire le masque de deux façons :

- en entier, comme une adresse : `255.255.255.0` ;
- en comptant ses 1 : `/24`. On écrit alors l'adresse et son masque ensemble : `192.168.1.10/24`. C'est la **notation CIDR**, la plus courante aujourd'hui.

Les 1 viennent toujours d'abord, sans trou. `255.0.255.0` n'est donc pas un masque. Faites glisser la frontière, et regardez l'adresse se couper en deux :

@anim masque ip=192.168.1.10 p=24

| Masque | CIDR | Partie machine | Machines possibles |
|---|---|---|---|
| 255.0.0.0 | /8 | 24 bits | 16 777 214 |
| 255.255.0.0 | /16 | 16 bits | 65 534 |
| 255.255.255.0 | /24 | 8 bits | 254 |
| 255.255.255.128 | /25 | 7 bits | 126 |
| 255.255.255.192 | /26 | 6 bits | 62 |
| 255.255.255.252 | /30 | 2 bits | 2 |
| 255.255.255.255 | /32 | 0 bit | une seule machine |

## Sommes-nous voisins ?

C'est la question que se pose une machine **avant chaque envoi** : la destination est-elle dans mon réseau ?

- **Oui** : elle lui parle directement, par le réseau local. Il lui faut l'adresse MAC du destinataire, qu'elle demande au besoin (c'est le protocole ARP, dans deux séances).
- **Non** : elle confie le paquet à sa **passerelle**, le routeur de son réseau, qui se chargera de le faire suivre.

Pour répondre, elle garde la partie réseau de sa propre adresse, puis celle de la destination, **avec son propre masque**, et compare. En binaire, « garder la partie réseau » est très simple : on fait un **ET** logique entre l'adresse et le masque. Un bit reste à 1 seulement si l'adresse **et** le masque ont 1 à cet endroit ; tout ce qui est sous les 0 du masque est effacé.

Prenons une machine, Koffi, d'adresse `192.168.1.10/24`.

| Destination | Partie réseau, avec le masque /24 | Verdict |
|---|---|---|
| `192.168.1.200` | `192.168.1.0` | même réseau : envoi direct |
| `192.168.2.5` | `192.168.2.0` | autre réseau : par la passerelle |
| `8.8.8.8` | `8.8.8.0` | autre réseau : par la passerelle |

Avec un masque qui tombe pile sur un octet (/8, /16, /24), c'est facile : on garde les octets entiers. Avec les autres, il faut passer par le binaire, ou laisser faire l'outil.

## La plage d'un réseau

Toutes les adresses qui ont la même partie réseau forment une **plage**. Dans chaque plage, deux adresses sont réservées :

- la **première**, avec toute la partie machine à 0 : c'est l'**adresse du réseau** lui-même. Elle sert à le désigner, dans les tables de routage par exemple ;
- la **dernière**, avec toute la partie machine à 1 : c'est l'**adresse de diffusion** (_broadcast_). Un paquet envoyé là est reçu par toutes les machines du réseau.

Les adresses entre les deux peuvent être données aux machines. Pour un réseau de partie machine de _n_ bits, cela fait 2ⁿ − 2 adresses utilisables.

Exemple avec `192.168.1.10/24` : réseau `192.168.1.0`, diffusion `192.168.1.255`, et 254 adresses utilisables, de `192.168.1.1` à `192.168.1.254`.

Les cas les plus intéressants sont ceux où la frontière coupe un octet en deux. Prenons `172.16.37.9/20` : les 20 premiers bits sont la partie réseau, soit deux octets entiers plus 4 bits du troisième. Le troisième octet, 37, s'écrit `0010 0101` : on garde `0010` et on met le reste à 0 pour le réseau (`0010 0000`, soit 32) ou à 1 pour la diffusion (`0010 1111`, soit 47). Résultat : de `172.16.32.0` à `172.16.47.255`, soit 4 094 machines.

Vérifiez avec l'outil, qui affiche cette fois toute la plage :

@anim masque ip=172.16.37.9 p=20 plage=1

ii [Deux exceptions utiles] Un **/31** n'a que deux adresses, et ne garde ni adresse de réseau ni adresse de diffusion : les deux servent, pour relier deux routeurs sans gaspillage. Un **/32** désigne une seule machine : on s'en sert dans les tables de routage et les règles de pare-feu.

### L'outil des administrateurs : ipcalc

Sur Linux, la commande `ipcalc` fait tous ces calculs, et montre le binaire à côté. Essayez-la, puis vérifiez à la main un ou deux résultats.

@labo deux vue=reseau node=koffi titre="Calculer une plage avec ipcalc"
koffi: ipcalc 192.168.1.10/24 => le cas simple : la frontière tombe sur un octet
koffi: ipcalc 172.16.37.9/20 => la frontière coupe le troisième octet
koffi: ipcalc 10.20.30.40 255.255.240.0 => avec le masque écrit en entier
koffi: ipcalc 10.0.0.1/31 => deux routeurs, deux adresses
koffi: ip -br a => l'adresse de Koffi et son masque, en notation CIDR

Sous Windows, `ipconfig` affiche l'adresse et le masque écrit en entier (« Masque de sous-réseau »). En PowerShell, `Get-NetIPAddress` les donne en notation CIDR (« PrefixLength »). Sur un téléphone, ils se trouvent dans les détails du réseau Wi-Fi.

## Des adresses pas comme les autres

Toutes les adresses ne se valent pas. Certaines plages sont réservées à des usages précis, et vous les croiserez souvent.

| Plage | Usage |
|---|---|
| `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` | **Adresses privées** (RFC 1918) : libres d'usage dans n'importe quel réseau local, jamais sur Internet |
| `127.0.0.0/8` | La **boucle locale** : `127.0.0.1`, c'est votre propre machine |
| `169.254.0.0/16` | Adresse de **secours**, que se donne une machine quand aucun serveur DHCP ne répond. Si vous en voyez une, le DHCP est en panne. |
| `100.64.0.0/10` | Réservée aux **opérateurs** pour le CGNAT : quand un opérateur partage une même adresse publique entre plusieurs abonnés |
| `224.0.0.0/4` | **Multicast** : un groupe de machines (télévision par Internet, découverte d'appareils) |
| `0.0.0.0` | « Aucune adresse », ou « toutes les adresses » selon le contexte. `0.0.0.0/0` désigne Internet tout entier, dans les tables de routage. |
| `255.255.255.255` | Diffusion à tout le réseau local, quelle que soit la plage |
| `192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24` | Réservées aux **exemples** de documentation. Les serveurs « publics » de ce cours les utilisent, pour ne viser aucune vraie machine. |

Toutes les autres sont des **adresses publiques** : elles sont uniques au monde, et routées sur Internet.

## La grande pénurie

4,3 milliards d'adresses, moins les plages réservées, pour plus de 5 milliards d'internautes et des dizaines de milliards d'appareils : le compte n'y est pas. Les adresses IPv4 sont distribuées par l'IANA à cinq registres régionaux, un par grande région du monde (l'**AFRINIC** pour l'Afrique, le RIPE pour l'Europe, l'APNIC pour l'Asie, l'ARIN pour l'Amérique du Nord, le LACNIC pour l'Amérique latine), qui les attribuent aux opérateurs et aux entreprises.

- En 2011, l'IANA a distribué ses tout derniers blocs.
- Entre 2011 et 2020, les registres régionaux sont tombés à court les uns après les autres. L'AFRINIC, le dernier à en avoir, ne distribue plus que de petits blocs, au compte-gouttes.
- Aujourd'hui, les adresses IPv4 s'achètent et se revendent entre entreprises, à plusieurs dizaines de dollars pièce.

Trois parades permettent de tenir :

1. les **adresses privées** et le **NAT**, qui font partager une seule adresse publique à toute une maison (niveau 3) ;
2. le **CGNAT**, qui fait partager une adresse publique à plusieurs abonnés, surtout sur les réseaux mobiles ;
3. et surtout **IPv6**, avec ses adresses de 128 bits, qui règle le problème pour de bon. Une séance entière lui est consacrée, juste après le découpage des réseaux.

## Ce qu'il faut retenir

- Une adresse IPv4 fait 32 bits, écrits en quatre octets décimaux : `192.168.1.10`.
- Le masque, en entier (`255.255.255.0`) ou en CIDR (`/24`), sépare la partie réseau de la partie machine.
- Pour savoir si une destination est voisine, la machine compare les parties réseau. Voisine : envoi direct. Sinon : passerelle.
- Dans une plage, la première adresse désigne le réseau, la dernière sert à la diffusion ; 2ⁿ − 2 adresses restent pour les machines.
- Adresses privées (10/8, 172.16/12, 192.168/16), boucle locale (127/8), secours (169.254/16), CGNAT (100.64/10) : à reconnaître au premier coup d'œil.
- Il n'y a plus d'adresses IPv4 neuves : NAT, CGNAT et IPv6 prennent le relais.

## Projet de la séance

Koffi et Ama sont branchés sur le même câble, et pourtant ils ne se parlent plus. Trouvez pourquoi avec `ipcalc`, et réparez.

@tp masque

@quiz
? Combien de bits compte une adresse IPv4 ?
- 8
+ 32
- 48
= Quatre octets de 8 bits. C'est l'adresse MAC qui en compte 48.
? Que veut dire /24 dans `192.168.1.10/24` ?
- Que la machine est la 24e du réseau
+ Que les 24 premiers bits forment la partie réseau
- Que le réseau contient 24 machines
= C'est le nombre de 1 du masque : 255.255.255.0.
? Koffi a l'adresse `192.168.1.10/24`. Pour joindre `192.168.2.5`, que fait-il ?
- Il envoie directement à la machine
+ Il confie le paquet à sa passerelle
- Il abandonne
= 192.168.2.0 n'est pas son réseau, 192.168.1.0. Il passe par le routeur.
? Quelle est l'adresse de diffusion du réseau `10.4.0.0/16` ?
- 10.4.0.255
+ 10.4.255.255
- 10.255.255.255
= En /16, la partie machine est formée des deux derniers octets. Tous à 1 : 255.255.
? Votre ordinateur a l'adresse `169.254.17.3`. Que s'est-il passé ?
- Il est connecté à Internet en direct
+ Aucun serveur DHCP n'a répondu, il s'est donné une adresse de secours
- Il est dans un réseau d'opérateur
= La plage 169.254.0.0/16 sert de dernier recours. Vérifiez le câble, le Wi-Fi ou la box.
? Combien de machines peut-on placer dans un réseau en /26 ?
- 64
+ 62
- 26
= Partie machine de 6 bits : 2⁶ = 64 adresses, moins celle du réseau et celle de diffusion.

@projet titre="Voisins ou pas voisins ?" questions=5 tp=masque

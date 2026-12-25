# Le routage

résumé: Comment un paquet trouve son chemin de réseau en réseau : la passerelle, la table de routage, la règle du préfixe le plus long, et vos premiers routeurs montés à la main.

Imaginez une lettre postée à Cotonou pour un village près de Natitingou. Le facteur qui la ramasse ne connaît pas la route jusqu'au village, et il n'en a pas besoin. Il sait une seule chose : « tout ce qui part vers le Nord, je le dépose au centre de tri ». Le centre de tri, lui, sait « Atacora, c'est le camion de Parakou ». À Parakou, quelqu'un sait quel taxi-brousse monte vers Natitingou. Et ainsi de suite, jusqu'à la boîte aux lettres.

Personne, dans cette chaîne, ne connaît le trajet complet. Chacun prend une **petite décision locale** : « à qui je passe cette lettre ? ». Et pourtant la lettre arrive.

Internet fonctionne exactement comme ça. Cette séance vous montre comment chaque machine prend cette décision, ce qu'il y a dans sa tête (la **table de routage**), et comment vous pouvez la modifier vous-même. À la fin, vous aurez relié deux réseaux, puis quatre, en écrivant les routes à la main.

!! [Avant de commencer] Cette séance s'appuie sur le masque et sur le calcul « même réseau ou pas » de la séance [Les adresses IPv4](#/livre/couche3). Si ce calcul vous semble encore flou, refaites son TP avant de continuer : tout le routage repose dessus.

## Le paquet IP, l'enveloppe qui voyage

Commençons par l'objet qui voyage. À la couche 3, le message s'appelle un **paquet** (on dit aussi « datagramme »). C'est une enveloppe : un en-tête, puis le contenu.

L'en-tête IPv4 fait au moins **20 octets**. Voici ses champs, dans l'ordre où ils passent sur le câble :

@bande Version:3 | Longueur d'en-tête:3 | DSCP / ECN:3 | Longueur totale:3 | Identification:3 | Drapeaux et décalage:3 | TTL:3 | Protocole:3 | Somme de contrôle:3 | IP source:3 | IP destination:3 | Données:4

Vous n'avez pas besoin de tout retenir. Voici ce que fait chaque champ, en une phrase :

| Champ | Taille | À quoi il sert |
| Version | 4 bits | 4 pour IPv4. Un routeur sait tout de suite quelle grammaire lire. |
| Longueur d'en-tête | 4 bits | La taille de l'en-tête, presque toujours 20 octets. |
| DSCP / ECN | 1 octet | La priorité du paquet (la voix passe avant un téléchargement), et un signal d'embouteillage. |
| Longueur totale | 2 octets | La taille du paquet entier, 65 535 octets au maximum. |
| Identification, drapeaux, décalage | 4 octets | Pour recoller un paquet trop gros qui a été coupé en morceaux en route. |
| **TTL** | 1 octet | La durée de vie : chaque routeur retire 1, et le paquet meurt à 0. |
| Protocole | 1 octet | Ce qu'il y a dedans : 1 pour ICMP, 6 pour TCP, 17 pour UDP. |
| Somme de contrôle | 2 octets | Pour vérifier que l'en-tête n'a pas été abîmé. |
| **IP source** | 4 octets | Qui envoie. |
| **IP destination** | 4 octets | À qui. C'est **le** champ qui sert au routage. |

Le **TTL** (*Time To Live*) mérite un mot. Si deux routeurs mal réglés se renvoient un paquet, il tournerait en rond pour toujours et finirait par saturer le réseau. Grâce au TTL, il meurt après quelques dizaines de sauts. Linux part de 64, Windows de 128. Vous ferez mourir des paquets exprès dans la séance suivante.

### L'enveloppe dans l'enveloppe

Le paquet IP ne voyage jamais nu sur un câble. Pour franchir un tronçon, il est glissé dans une **trame** de couche 2, avec des adresses MAC. Puis, sous la trame, il y a des bits sur un fil ou des ondes dans l'air. C'est l'**encapsulation** : chaque couche ajoute son en-tête autour de ce que lui donne la couche du dessus.

@anim encaps

Retenez bien ceci : **la trame change à chaque tronçon, le paquet reste le même**. Quand un routeur reçoit une trame, il jette l'enveloppe Ethernet, regarde le paquet, puis le glisse dans une **nouvelle** trame pour le tronçon suivant. Le paquet garde ses adresses IP d'un bout à l'autre. Seuls changent en route le TTL, qui baisse de 1, et la somme de contrôle, recalculée à cause du TTL.

ii La traduction d'adresses (NAT), que fait votre box, est l'exception : elle réécrit l'adresse source au passage. Vous la verrez au niveau 3. Pour l'instant, retenez la règle sans exception.

Ouvrez un vrai paquet. Cliquez sur la ligne du ping dans la liste : vous verrez la trame Ethernet, puis le paquet IP avec son TTL et son champ Protocole, puis le message ICMP dedans.

@labo maison vue=trame node=moi titre="Dans le ventre d'un paquet"
moi: ping -c 1 www.reseau.fr => un seul aller-retour, à ouvrir couche par couche

ii Wireshark, l'outil que tous les pros utilisent, présente les paquets exactement de cette façon : la liste en haut, les couches au milieu, les octets en bas. Si vous savez lire ce laboratoire, vous savez lire Wireshark.

## La grande question : direct, ou par un routeur ?

Chaque fois qu'une machine veut envoyer un paquet, elle se pose une seule question : **la destination est-elle sur mon réseau ?**

Pour répondre, elle fait le calcul que vous connaissez : un ET logique entre l'adresse de destination et son propre masque. Si le résultat est l'adresse de son réseau, la destination est une voisine.

- **Oui, c'est une voisine.** La machine lui parle directement. Elle demande sa MAC par ARP, puis lui envoie la trame.
- **Non, elle est ailleurs.** La machine cherche dans sa table de routage quel **routeur** doit s'en occuper. Elle demande la MAC de ce routeur par ARP, puis lui envoie la trame.

Voici le point que presque tout le monde rate au début. Dans le second cas, que met-on dans la trame et dans le paquet ? Prenons votre PC (192.168.0.50) qui écrit au serveur Web de reseau.fr (203.0.113.6), à travers la box (192.168.0.254) :

@bande MAC destination : la box:2 | MAC source : votre PC:2 | Type 0x0800:2 | IP source 192.168.0.50:3 | IP destination 203.0.113.6:3 | Données:7 | CRC:2

La **MAC** de destination est celle de la box, le prochain tronçon. L'**IP** de destination est celle du serveur, le but final. L'adresse IP de la box, 192.168.0.254, **n'apparaît nulle part** dans le paquet. Elle n'a servi qu'à une chose : demander sa MAC par ARP.

ee [Une erreur très répandue] « Le paquet est adressé au routeur. » Non : la **trame** est adressée au routeur, le **paquet** est adressé à la destination finale. Les deux adresses ne jouent pas le même rôle. La MAC dit « à qui je passe le colis maintenant », l'IP dit « pour qui est le colis ».

## La table de routage

Où la machine trouve-t-elle le nom du bon routeur ? Dans sa **table de routage**. C'est une liste de lignes qui disent toutes la même chose : « pour aller vers tel réseau, passe par tel routeur, en sortant par telle carte ».

Votre PC à la maison en a une, et elle est minuscule :

```
default via 192.168.0.254 dev eth0 proto dhcp
192.168.0.0/24 dev eth0 proto kernel scope link src 192.168.0.50
```

Deux lignes suffisent pour joindre le monde entier :

- **192.168.0.0/24 dev eth0** : le réseau de la maison est directement sur la carte eth0. Pas de routeur pour ces adresses-là : on leur parle en direct. Le noyau a ajouté cette ligne tout seul, dès que la carte a reçu son adresse (`proto kernel`).
- **default via 192.168.0.254** : pour **tout le reste**, on passe par la box. Cette ligne est arrivée par DHCP, avec l'adresse (`proto dhcp`).

Allez la voir. La commande `ip route get` est précieuse : elle demande au noyau quelle ligne il utiliserait pour une adresse précise, sans rien envoyer.

@labo maison vue=reseau node=moi titre="La table de routage de votre PC"
moi: ip route => toute la table : deux lignes
moi: ip route get 203.0.113.6 => pour le serveur Web : via la box
moi: ip route get 192.168.0.60 => pour une adresse de la maison : en direct

Sous Windows, la même table s'affiche de deux façons. `route print` est l'ancienne commande de cmd.exe, très bavarde. `Get-NetRoute` est sa version PowerShell, plus nette. Et `Test-NetConnection -TraceRoute` montre le chemin réellement suivi.

@labo maison vue=reseau node=win titre="La même table, vue par Windows"
win: route print => la version cmd.exe, avec ses deux tables IPv4 et IPv6
win: powershell Get-NetRoute -AddressFamily IPv4 => la version PowerShell
win: powershell Test-NetConnection www.reseau.fr -TraceRoute => et le chemin, routeur par routeur

ii Dans `route print`, Windows écrit « On-link » là où Linux écrit `scope link` : le réseau est directement sur la carte. Et la route par défaut s'écrit 0.0.0.0 avec le masque 0.0.0.0. C'est la même chose que `default` ou que `0.0.0.0/0`.

## Le préfixe le plus long gagne

Dans une vraie table, plusieurs lignes peuvent convenir à la même destination. Prenons la table d'un routeur d'entreprise :

| Réseau | Routeur suivant |
| 0.0.0.0/0 | 82.238.22.1 (le fournisseur d'accès) |
| 10.0.0.0/8 | 10.255.0.1 (le siège) |
| 10.20.0.0/16 | 10.255.0.2 (l'agence de Porto-Novo) |
| 10.20.5.0/24 | 10.255.0.3 (le labo de l'agence) |

Un paquet arrive pour **10.20.5.9**. Quatre lignes le contiennent : la route par défaut contient tout, et 10.20.5.9 est bien dans 10.0.0.0/8, dans 10.20.0.0/16 et dans 10.20.5.0/24. Laquelle choisir ?

La règle est simple : **on prend la ligne la plus précise**, celle dont le préfixe est le plus long. Ici, le /24. Le paquet part vers le labo. C'est la règle du **préfixe le plus long** (*longest prefix match*). L'ordre des lignes dans la table n'a aucune importance.

C'est logique : une route en /24 désigne 256 adresses, une route en /8 en désigne 16 millions. Celui qui a écrit la ligne précise en savait plus. On l'écoute.

cc [À vous] Avec la même table, où part un paquet pour 10.20.9.1 ? Pour 10.99.0.1 ? Pour 8.8.8.8 ? Réponses : 10.20.9.1 n'est pas dans 10.20.5.0/24, mais il est dans 10.20.0.0/16, donc il part vers l'agence. 10.99.0.1 n'est que dans 10.0.0.0/8 : il part vers le siège. 8.8.8.8 ne correspond qu'à la route par défaut : il part chez le fournisseur.

Essayez avec la table du routeur Ouémé, que vous allez retrouver plus bas. Tapez une destination : l'animation montre quelles lignes conviennent, et laquelle gagne.

@anim routes

Et si deux lignes ont exactement le même préfixe ? Alors on regarde la **métrique**, un coût : la plus petite gagne. C'est ce qui se passe quand un portable est branché par câble **et** en Wi-Fi. Il a deux routes par défaut, et la carte filaire a une métrique plus basse (100 contre 600 sous Linux), donc c'est elle qui sert. Si les coûts sont aussi égaux, certains routeurs répartissent le trafic entre les deux chemins : c'est l'**ECMP** (*Equal-Cost Multi-Path*), très utilisé dans les centres de données.

## La passerelle par défaut

Pourquoi votre PC n'a-t-il que deux lignes, alors qu'Internet compte des dizaines de milliers de réseaux ?

En 2026, la table de routage complète d'Internet dépasse **un million de préfixes IPv4**, et plus de **deux cent mille préfixes IPv6**. Votre PC n'a aucune raison de connaître tout ça. Il lui suffit de connaître sa porte de sortie. La route par défaut veut dire : « je ne sais pas, demande à la box ». La box dit la même chose à son fournisseur d'accès. Le fournisseur, lui, finit par parler à des routeurs qui connaissent vraiment tout.

Ces routeurs-là, au cœur d'Internet, n'ont **pas** de route par défaut. Ils ne peuvent pas « demander à quelqu'un d'autre » : ils sont le quelqu'un d'autre. Les spécialistes appellent cette zone la *default-free zone*, la zone sans route par défaut.

!! [La passerelle doit être une voisine] La passerelle est forcément sur un réseau où la machine est déjà branchée. C'est logique : pour lui passer la trame, il faut connaître sa MAC, donc pouvoir lui poser la question ARP en direct. Linux refuse d'ailleurs `ip route add default via 10.9.9.9` si 10.9.9.9 n'est sur aucune de ses cartes : « Nexthop has invalid gateway ».

## Un routeur, c'est quoi au juste ?

Un routeur est une machine qui a **plusieurs cartes réseau**, chacune branchée sur un réseau différent, et qui accepte de **faire passer** les paquets de l'une à l'autre. C'est tout. Un PC Linux avec deux cartes devient un routeur dès que vous activez un seul réglage : `net.ipv4.ip_forward=1`. Par défaut, une machine ordinaire jette les paquets qui ne lui sont pas destinés. C'est voulu : un PC n'a pas à servir de passage.

Votre box est un routeur, mais pas seulement. Dans le même boîtier, il y a souvent :

- un **routeur**, entre le réseau de la maison et celui du fournisseur ;
- un **switch** de quatre prises ;
- un **point d'accès Wi-Fi** ;
- un serveur **DHCP**, qui distribue les adresses ;
- un relais **DNS** ;
- un **NAT** et un pare-feu.

@photo routeur-console | Un routeur d'entreprise. Le câble bleu clair est un câble de console : on le branche quand le réseau ne répond plus, pour parler au routeur sans passer par le réseau

Les routeurs des opérateurs sont, eux, des machines spécialisées. Elles décident en quelques nanosecondes, grâce à des puces dédiées, et elles ont des centaines de ports à 100 ou 400 Gbit/s. Mais le principe est exactement le même que pour votre PC Linux.

Voici ce que fait un routeur, à chaque paquet :

1. Il reçoit la trame, vérifie son CRC, et en sort le paquet.
2. Il regarde l'IP de destination. Si c'est lui, il garde le paquet.
3. Sinon, il retire 1 au TTL. Si le TTL tombe à 0, il jette le paquet et prévient l'expéditeur par un message ICMP.
4. Il cherche la meilleure ligne dans sa table : le préfixe le plus long.
5. Il demande par ARP la MAC du routeur suivant, ou de la destination si elle est sur un de ses réseaux.
6. Il fabrique une nouvelle trame et l'envoie par la bonne carte.

Regardez un vrai routeur au travail. Le routeur Ouémé relie le réseau de Sèna et Codjo (192.168.0.0/24) à celui d'Afi et Yao (192.168.1.0/24).

@labo simple vue=reseau titre="Un routeur entre deux réseaux"
a: ping -c 2 192.168.1.1 => Sèna joint Afi, de l'autre côté du routeur
a: ip neigh => dans le cache de Sèna : la MAC du routeur, pas celle d'Afi
r1: ip route => Ouémé connaît ses deux réseaux sans qu'on lui ait rien dit
a: traceroute -n 192.168.1.1 => deux étapes : le routeur, puis Afi

Le cache ARP de Sèna est révélateur. Elle a parlé à Afi, mais elle ne connaît pas la MAC d'Afi, et elle n'en a jamais eu besoin. Elle ne connaît que celle d'Ouémé. Afi est sur un autre réseau : seul Ouémé lui parle en direct.

## Ajouter des routes à la main

Quand le noyau ne sait pas, c'est vous qui lui apprenez. La commande moderne, sous Linux, est `ip route`.

```
ip route add 10.0.0.0/24 via 192.168.0.253     # une route vers un réseau précis
ip route add default via 192.168.0.254         # la route par défaut
ip route replace default via 192.168.0.1       # remplacer celle qui existe
ip route del 10.0.0.0/24                       # en retirer une
```

ii L'ancienne commande `route add -net 10.0.0.0 netmask 255.255.255.0 gw 192.168.0.253` marche encore dans le simulateur, et vous la croiserez dans de vieux tutoriels. Elle fait partie du paquet net-tools, qui n'est plus installé par défaut sur les distributions récentes. Préférez `ip`.

Sous Windows, les équivalents sont `route add 10.0.0.0 mask 255.255.255.0 192.168.0.253` dans cmd.exe, et `New-NetRoute -DestinationPrefix 10.0.0.0/24 -NextHop 192.168.0.253 -InterfaceAlias Ethernet` dans PowerShell.

xx [Une route ajoutée à la main disparaît au redémarrage] `ip route add` modifie la table en mémoire, rien de plus. Pour qu'une route survive, il faut l'écrire dans la configuration du système. Avec NetworkManager : `nmcli connection modify "Connexion filaire 1" +ipv4.routes "10.0.0.0/24 192.168.0.253"`. Sur Ubuntu Server, dans le fichier netplan, sous `routes:` avec `to:` et `via:`. Avec systemd-networkd, dans une section `[Route]`. Sous Windows : `route -p add`.

### La règle d'or : l'aller, et le retour

Voici la cause numéro un des pannes de routage, chez les débutants comme chez les pros. Vous ajoutez une route, le paquet part bien, il arrive bien… et vous n'avez jamais de réponse.

Pourquoi ? Parce que la réponse est un **autre paquet**, qui fait le trajet inverse, et qui a besoin de **ses propres routes**. Le destinataire doit savoir comment joindre votre réseau. Chaque routeur sur le chemin du retour aussi. Rien n'oblige le retour à prendre le même chemin que l'aller, et souvent il ne le prend pas.

!! [À graver] Une communication a besoin d'une route **à l'aller** et d'une route **au retour**. Quand un ping ne revient pas, posez-vous toujours deux questions : « le paquet est-il arrivé ? » et « la machine d'en face sait-elle répondre ? ».

À vous de jouer. Trois machines Debian, deux réseaux, aucune route, et un PC qui n'est pas encore un routeur. Vous allez le transformer, en rencontrant chaque erreur l'une après l'autre.

@tp routage

## Résumer plusieurs réseaux en une ligne

Dans un réseau plus grand, les tables s'allongent. Une astuce permet de les garder courtes : **résumer** plusieurs réseaux voisins en un seul préfixe plus large. On dit aussi **agréger**.

Prenons 192.168.0.0/24 et 192.168.1.0/24. En binaire, leurs 23 premiers bits sont identiques. Seul le 24e change : 0 pour le premier, 1 pour le second.

```
192.168.0.0   11000000.10101000.0000000|0.00000000
192.168.1.0   11000000.10101000.0000000|1.00000000
              <------ 23 bits communs ----->
```

Une seule ligne, **192.168.0.0/23**, couvre donc les deux réseaux, de 192.168.0.0 à 192.168.1.255. Si les deux réseaux sont derrière le même routeur, une ligne suffit au lieu de deux. Internet tient grâce à ce principe : un opérateur annonce au reste du monde un gros bloc, pas chacun de ses milliers de petits réseaux.

Et si l'un des deux réseaux est en réalité ailleurs ? Aucun problème, grâce à la règle du préfixe le plus long. Une ligne plus précise en /24 passera toujours avant le résumé en /23.

Le réseau suivant compte quatre routeurs, Ouémé, Mono, Zou et Couffo, et une sortie vers Internet. Ici, les tables sont déjà écrites. Regardez celle de Fifamè : un /23 résume les réseaux de Kodjo et d'Akouvi.

@labo quatre vue=reseau titre="Quatre routeurs, des tables déjà écrites"
d: ip route => Fifamè : un /23 résume deux réseaux
r1: ip route => Ouémé : une route précise, puis une route par défaut
a: ip route get 10.0.0.1 => Kodjo a une route spéciale vers le réseau de Dossou
a: traceroute -n 10.0.1.2 => de Kodjo à Fifamè : deux routeurs traversés

Maintenant, vous effacez tout et vous recommencez. Toutes les routes ajoutées à la main ont disparu. Chaque routeur ne connaît plus que ses propres réseaux, et c'est à vous d'écrire le reste, ligne par ligne. Prenez une feuille et dessinez le schéma : c'est ce que font les ingénieurs réseau.

@tp quatre

ii Quatre routeurs, c'est déjà fastidieux à la main. Un opérateur en a des milliers, et des liens qui tombent en pleine nuit. C'est pour ça que les routeurs savent aussi **s'échanger leurs routes tout seuls**, avec des protocoles comme OSPF et BGP. Ce sera la séance [Le routage dynamique](#/livre/routage-dynamique).

## En IPv6, c'est pareil

Bonne nouvelle : tout ce que vous venez d'apprendre vaut pour IPv6. Même table, même règle du préfixe le plus long, même commande, avec juste `-6` :

```
ip -6 route
ip -6 route add 2001:db8:2::/64 via 2001:db8:1::1
```

Deux différences pratiques méritent d'être connues :

- la passerelle par défaut est presque toujours une adresse **fe80::**, locale au lien. La machine l'apprend toute seule, en écoutant les annonces du routeur, sans DHCP ;
- il n'y a pas d'ARP : la MAC du routeur s'obtient avec NDP, que vous verrez dans la séance suivante.

@labo ipv6 vue=reseau node=pc1 titre="La table IPv6"
pc1: ip -6 route => avant l'annonce : aucune route par défaut
pc1: rdisc6 eth0 => la machine sollicite le routeur, qui s'annonce
pc1: ip -6 route => une route par défaut est apparue, via une adresse fe80::

## Quand ça ne marche pas

Le message d'erreur vous dit souvent exactement où chercher. Voici les cas les plus fréquents :

| Ce que vous voyez | Ce que ça veut dire | Où chercher |
| `Network is unreachable` | Aucune ligne de **votre** table ne convient, pas même une route par défaut. | `ip route` sur votre machine |
| `Destination Host Unreachable`, envoyé par un routeur | La route est bonne jusqu'au dernier routeur, mais la machine finale ne répond pas à l'ARP. Elle est éteinte, ou son adresse est fausse. | La machine de destination |
| Rien du tout, puis « 100 % packet loss » | Le paquet part, mais rien ne revient. Il manque la route de retour, ou un pare-feu bloque. | La table de la destination, puis celles des routeurs du retour |
| `Time to live exceeded` | Le paquet tourne en rond entre deux routeurs. | Les routes par défaut qui se renvoient la balle |
| Ça marche vers certaines machines du réseau voisin, pas vers d'autres | Un masque faux : une machine croit que la destination est sa voisine et la cherche en direct. | `ip a` : vérifiez les masques |

`traceroute` vous montre jusqu'où va le paquet. La dernière ligne qui répond, c'est le dernier routeur qui a fait son travail. Le problème est juste après.

ii [Pour aller plus loin] Linux a en réalité plusieurs tables. `ip route show table local` montre celle de vos propres adresses, consultée en premier. Et `ip rule` permet de choisir une table selon la source du paquet. C'est le **routage par politique**, utilisé par les VPN pour faire passer un seul programme dans le tunnel, ou par les serveurs à deux fournisseurs d'accès.

## Ce qu'il faut retenir

- Chaque routeur prend une **décision locale** : à qui passer le paquet. Personne ne connaît le trajet complet.
- La **trame** change à chaque tronçon, le **paquet** garde ses adresses IP de bout en bout. Seul le TTL baisse.
- Une machine se demande d'abord : « destination sur mon réseau ? ». Si oui, elle parle en direct. Sinon, elle passe par un routeur.
- Dans la table de routage, la ligne la plus **précise** gagne : c'est la règle du **préfixe le plus long**. La métrique départage les égalités.
- La **route par défaut** (`default`, ou 0.0.0.0/0) dit : « pour tout le reste, demande à la passerelle ». La passerelle est forcément sur votre réseau.
- Une machine devient routeur avec `net.ipv4.ip_forward=1`. On ajoute une route avec `ip route add`.
- Une communication a besoin d'une route **à l'aller et au retour**.

@quiz
? Votre PC (192.168.0.50/24) envoie un paquet à 203.0.113.6, via la box 192.168.0.254. Quelle est l'adresse MAC de destination de la trame ?
- Celle du serveur 203.0.113.6
+ Celle de la box
- ff:ff:ff:ff:ff:ff, la diffusion
= La trame va jusqu'au prochain tronçon, la box. Le paquet, lui, garde l'adresse IP du serveur.
? Une table contient 0.0.0.0/0, 172.16.0.0/12 et 172.16.4.0/22. Quelle ligne sert pour 172.16.5.10 ?
- 0.0.0.0/0, la première écrite
- 172.16.0.0/12
+ 172.16.4.0/22
= Les trois contiennent l'adresse, et le /22 est le plus précis : 172.16.5.10 est bien entre 172.16.4.0 et 172.16.7.255.
? Que retire un routeur au paquet qu'il fait passer ?
+ 1 au TTL
- Son adresse IP source
- Son adresse IP destination
= Il ne touche pas aux adresses IP (sauf s'il fait du NAT). Il retire 1 au TTL et recalcule la somme de contrôle.
? Le ping part, arrive bien à la destination, mais vous n'avez aucune réponse. La cause la plus probable ?
- La destination n'a pas d'adresse MAC
+ La destination ou un routeur du retour ne connaît pas de route vers votre réseau
- Votre route par défaut est fausse
= Si le paquet est arrivé, l'aller marche. C'est le retour qu'il faut vérifier.
? Quel préfixe résume 10.8.0.0/24, 10.8.1.0/24, 10.8.2.0/24 et 10.8.3.0/24 ?
- 10.8.0.0/23
+ 10.8.0.0/22
- 10.8.0.0/16
= Quatre réseaux de 256 adresses, soit 1024 adresses : il faut libérer 2 bits de plus, donc /22, de 10.8.0.0 à 10.8.3.255.
? Pourquoi Linux refuse-t-il `ip route add default via 10.9.9.9` si 10.9.9.9 n'est sur aucun de ses réseaux ?
- Parce que 10.9.9.9 est une adresse privée
+ Parce qu'il ne pourrait pas demander sa MAC par ARP pour lui passer les trames
- Parce qu'une route par défaut existe déjà
= La passerelle doit être une voisine directe. Sinon, comment lui remettre la trame ?

@projet titre="Relier deux réseaux, puis quatre" questions=5 tp=routage,quatre

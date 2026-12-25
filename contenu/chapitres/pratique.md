# Atelier : la couche 2 sur votre machine

résumé: Les mains dans le cambouis : régler sa carte réseau sous Linux et sous Windows, écouter les trames qui passent, décoder une trame octet par octet, puis le projet du niveau, une colocation à remettre en ordre.

Six séances de théorie et de petits laboratoires : il est temps de tout rassembler. Cet atelier ne présente presque rien de nouveau. Il vous fait pratiquer, sur des machines simulées puis sur la vôtre, ce que vous savez déjà, jusqu'à ce que ça devienne un réflexe. À la fin, le projet du niveau vous attend.

## Votre carte réseau sous Linux

Tout passe par la commande `ip`, et en particulier par `ip link`, qui s'occupe de la couche 2. Voici ce qu'on lui demande le plus souvent :

| Pour… | Commande |
|---|---|
| lister les cartes, leur état et leur adresse MAC | `ip link` (ou `ip -br link`, en bref) |
| voir les compteurs de trames reçues, envoyées, en erreur | `ip -s link show eth0` |
| connaître la vitesse négociée et l'état du câble | `ethtool eth0` |
| éteindre ou rallumer une carte | `sudo ip link set eth0 down` puis `up` |
| changer l'adresse MAC | `sudo ip link set dev eth0 address 02:11:22:33:44:55` |
| changer la MTU | `sudo ip link set eth0 mtu 9000` |

Essayez-les sur Koffi, relié directement à Ama par un câble :

@labo deux vue=trame node=koffi titre="La carte réseau de Koffi"
koffi: ip -br link => la version courte : nom, état, adresse MAC
koffi: ethtool eth0 => vitesse, duplex, et câble détecté ou non
koffi: ip -s link show eth0 => les compteurs de la carte
koffi: sudo ip link set dev eth0 address 02:11:22:33:44:55 => une adresse inventée, choisie localement
koffi: ping -c 1 192.168.0.2 => dans la vue Trame, la nouvelle adresse est bien l'expéditeur
ama: ip neigh => Ama a appris la nouvelle adresse de Koffi

ii [eth0, enp3s0, wlp2s0…] Dans le simulateur, les cartes s'appellent `eth0` et `wlan0`, comme autrefois. Sur un Linux récent, vous verrez plutôt `enp3s0` (Ethernet, bus PCI 3, emplacement 0) ou `wlp2s0` (Wi-Fi). Ces noms décrivent l'emplacement de la carte, pour qu'ils ne changent pas d'un démarrage à l'autre. Remplacez simplement `eth0` par le nom que vous donne `ip link`.

!! [Les changements ne durent pas] Ce qu'on règle avec `ip` disparaît au redémarrage. Pour un réglage permanent, on passe par l'outil qui gère le réseau de la machine : NetworkManager (`nmcli`, ou les réglages graphiques) sur un ordinateur de bureau, `systemd-networkd` ou Netplan sur un serveur.

## Votre carte réseau sous Windows

Sous Windows, l'**invite de commandes** donne déjà beaucoup :

- `ipconfig /all` affiche, pour chaque carte, sa description, son **adresse physique** (l'adresse MAC, écrite avec des tirets), et l'état du DHCP ;
- `getmac` liste les adresses MAC de toutes les cartes, avec leur nom interne.

@labo maison vue=reseau node=win titre="Une machine Windows dans la maison"
win: ipconfig /all => la ligne « Adresse physique » donne l'adresse MAC
win: getmac => toutes les adresses MAC, d'un coup
win: arp -a => les adresses MAC des voisins que Windows connaît déjà

Dans **PowerShell**, l'outil moderne de Windows, les commandes s'appellent des _cmdlets_ et suivent toutes la forme verbe-nom : `Get-NetAdapter` liste les cartes avec leur adresse MAC, leur vitesse et leur état ; `Get-NetAdapterStatistics` donne les compteurs ; `Get-NetNeighbor` affiche les voisins connus. Vous les retrouverez au niveau suivant.

Pour changer l'adresse MAC sous Windows, passez par le **Gestionnaire de périphériques** : propriétés de la carte, onglet « Avancé », réglage « Adresse réseau » (ou « Network Address », selon le pilote). Pour le Wi-Fi, Windows propose directement des « adresses matérielles aléatoires » dans les paramètres de chaque réseau.

## Écouter les trames qui passent

`tcpdump` est le stéthoscope de l'administrateur réseau : il affiche, une par une, les trames que reçoit et envoie une carte. Ses options les plus utiles au niveau 1 :

| Option | Effet |
|---|---|
| `-e` | affiche les adresses MAC et le type de chaque trame |
| `-n` | n'essaie pas de traduire les adresses en noms (plus rapide, plus lisible) |
| `-c 10` | s'arrête après 10 trames |
| `-x` | montre le contenu, en hexadécimal |
| `arp`, `ether host 08:00:27:00:49:4d` | ne garde que l'ARP, ou que les trames d'une carte |

Sur un switch, une machine ne voit que ses propres trames, et les diffusions. Vérifiez-le : Afi écoute, pendant que Sèna parle à Codjo.

@labo switch vue=reseau node=pc3 titre="Ce que voit une machine sur un switch"
pc3: tcpdump -e -n & => Afi se met à écouter
pc1: ping -c 2 192.168.0.2 => Sèna parle à Codjo
pc3: ip -s link show eth0 => les compteurs d'Afi : très peu de trames reçues

Afi n'a vu passer que la question ARP de Sèna, envoyée à tout le monde. Le reste de la conversation ne l'a jamais atteinte : le switch ne lui a rien envoyé d'autre.

ii [Wireshark] Sur votre vraie machine, l'outil graphique **Wireshark** fait la même chose que tcpdump, avec une fenêtre où chaque trame se déplie champ par champ. Il est gratuit, pour Linux, Windows et macOS. Il ne s'utilise, bien sûr, que sur un réseau qui est le vôtre, ou avec l'accord de son responsable.

## Décoder une trame à la main

Voici, en hexadécimal, une trame qu'a vraiment envoyée Koffi, telle qu'elle est passée sur le câble (sans le préambule et sans le contrôle de fin) :

```
ff ff ff ff ff ff  08 00 27 00 49 4d  08 06
00 01 08 00 06 04 00 01  08 00 27 00 49 4d  c0 a8 00 01
00 00 00 00 00 00  c0 a8 00 02
```

Avec ce que vous savez, vous pouvez déjà lire la première ligne :

@bande ff:ff:ff:ff:ff:ff:2 | 08:00:27:00:49:4d:2 | 0806:2 | La suite : un message ARP:3

| Octets | Valeur | Ce que ça veut dire |
|---|---|---|
| 1 à 6 | `ff ff ff ff ff ff` | Destinataire : tout le monde. C'est une diffusion. |
| 7 à 12 | `08 00 27 00 49 4d` | Expéditeur : la carte de Koffi (OUI `08:00:27`, une machine virtuelle VirtualBox) |
| 13 et 14 | `08 06` | Type : ce qui suit est un message **ARP** |

Et la suite ? C'est le message ARP lui-même, que vous apprendrez à lire au niveau 2. Mais vous pouvez déjà y repérer des choses : l'adresse MAC de Koffi y apparaît une seconde fois, et les octets `c0 a8 00 01` et `c0 a8 00 02`, convertis en décimal, donnent `192.168.0.1` et `192.168.0.2`. Koffi demande à tout le réseau : « Qui a l'adresse 192.168.0.2 ? Répondez à 192.168.0.1. »

À votre tour. Ama (`08:00:27:00:68:8a`) répond à Koffi. Écrivez les 14 premiers octets de sa trame : destinataire, expéditeur, type.

ii [Solution] `08 00 27 00 49 4d` (Koffi, et lui seul : Ama connaît maintenant son adresse, la réponse n'est pas une diffusion), puis `08 00 27 00 68 8a` (Ama), puis `08 06` (encore de l'ARP). Vérifiez avec le laboratoire « La trame, octet par octet » de la séance sur la trame Ethernet, ou avec `tcpdump -e -n` sur Koffi.

## Exercices de fin de niveau

Cinq petits exercices pour vérifier que tout le niveau est en place. Cherchez avant de lire la solution.

**1. Conversions.** Écrivez 172 en binaire, puis `0xa8` en décimal.

ii [Solution] 172 = 128 + 32 + 8 + 4, soit `1010 1100`. Et `0xa8` = 10 × 16 + 8 = 168. Vous reconnaissez le début d'une adresse privée bien connue : 192.168…

**2. La bonne adresse.** Parmi `3c:22:fb:10:00:01`, `33:33:00:00:00:01` et `72:9e:01:aa:bc:12`, laquelle est une adresse de groupe, laquelle a été choisie localement, laquelle vient d'un fabricant ?

ii [Solution] `33:33:…` est une adresse de groupe (multicast IPv6) : le premier octet, 0x33, est impair. `72:…` a été choisie localement : son deuxième chiffre est un 2. `3c:22:fb:…` vient d'un fabricant : premier octet pair, deuxième chiffre ni 2, ni 6, ni a, ni e.

**3. Le switch amnésique.** Un switch vient de redémarrer. Kodjo envoie une trame à Akouvi, puis Akouvi répond. Combien de prises ont reçu la première trame ? Et la réponse ?

ii [Solution] La première part sur toutes les prises sauf celle de Kodjo, puisque le switch ne connaît pas encore Akouvi. La réponse ne part que vers Kodjo, que le switch vient d'apprendre.

**4. Le voisinage.** Votre box émet en 2,4 GHz sur le canal 3. Vos voisins sont sur 1, 6 et 11. Que conseillez-vous ?

ii [Solution] Passer sur 1, 6 ou 11, celui qui a le moins de monde. Sur le canal 3, la box chevauche à la fois les canaux 1 et 6 et se fait brouiller par les deux.

**5. La tempête.** Après un réaménagement, plus rien ne marche au bureau, et les voyants du switch clignotent sans arrêt. Quelle est la première chose à chercher ?

ii [Solution] Une boucle : un câble qui relie deux prises du même switch, ou deux switchs entre eux deux fois, sans spanning tree. Débranchez le dernier câble ajouté.

## Projet du niveau : la colocation

Quatre colocataires partagent un appartement, une box **Sô** et un switch **Ganhi** dans le salon. Ce soir, rien ne va : la console de Yao ne marche plus, Afiavi vient d'arriver et n'a pas le Wi-Fi, et quelqu'un a branché une caméra achetée en ligne dont personne ne connaît la provenance. À vous de remettre de l'ordre, avec tout ce que vous avez appris au niveau 1.

@tp coloc

@quiz
? Quelle commande Linux montre à quelle vitesse une carte s'est accordée avec le switch ?
- `ip route`
+ `ethtool eth0`
- `ip neigh`
= `ethtool` donne la vitesse, le duplex, et si un câble est détecté.
? Sur un switch, Afi lance `tcpdump`. Sèna et Codjo discutent. Que voit Afi ?
- Toute la conversation
+ Seulement les diffusions, comme la question ARP de départ
- Rien du tout
= Le switch n'envoie à Afi que ce qui lui est destiné, et les trames pour tout le monde.
? Dans une trame, les octets 13 et 14 valent `08 00`. Que transporte-t-elle ?
+ Un paquet IPv4
- Un message ARP
- Un paquet IPv6
= 0x0800 annonce IPv4, 0x0806 ARP, 0x86dd IPv6.
? Vous avez changé l'adresse MAC d'une machine Linux avec `ip link set`. Que se passe-t-il au redémarrage ?
- La nouvelle adresse est gardée pour toujours
+ La carte reprend son adresse d'origine
- La carte ne fonctionne plus
= Les réglages faits avec `ip` ne sont pas enregistrés. Pour les garder, on passe par NetworkManager ou la configuration du système.

@projet titre="La colocation" questions=4 tp=coloc

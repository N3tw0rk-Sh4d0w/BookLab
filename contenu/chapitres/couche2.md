# Les adresses MAC

résumé: Chaque carte réseau a un nom de 48 bits. Apprenez à le lire en binaire et en hexadécimal, à reconnaître son fabricant, et à comprendre pourquoi votre téléphone en change à chaque réseau Wi-Fi.

À la couche 1, un signal envoyé sur un hub ou dans l'air arrive chez tout le monde. C'est bien pour transporter, mais ça ne dit pas **à qui** le message est destiné. Imaginez une salle de classe où chaque élève reçoit tous les mots qui circulent : il faut au moins écrire le prénom du destinataire sur le papier plié.

C'est le premier travail de la couche 2 : donner un nom à chaque carte réseau, pour qu'elle sache si un message est pour elle. Ce nom s'appelle l'**adresse MAC** (_Media Access Control_), et il ne sert que sur le réseau local, entre appareils directement reliés.

## Une adresse par carte, pas par machine

L'adresse MAC appartient à la **carte réseau**, pas à l'ordinateur. Un portable a souvent une carte Wi-Fi, une carte Ethernet et une puce Bluetooth : trois adresses. Un serveur peut en avoir huit. Votre box en a une par prise et par radio.

À la fabrication, chaque carte reçoit une adresse inscrite dans sa puce, qu'on appelle parfois l'**adresse matérielle** ou l'adresse « gravée ». Elle mesure **48 bits**, soit **6 octets**, et s'écrit le plus souvent ainsi :

```
08:00:27:3a:9f:c1
```

Pour la lire, il faut d'abord savoir compter comme une machine. Rassurez-vous : c'est plus simple qu'il n'y paraît, et ça resservira tout au long du cours, pour les adresses IP et les masques.

## Compter comme un ordinateur

### Le binaire

Nous comptons en **base 10** : dix chiffres, de 0 à 9. Quand on dépasse 9, on ajoute une colonne à gauche, celle des dizaines, puis celle des centaines. Chaque colonne vaut dix fois la précédente.

Un ordinateur compte en **base 2** : deux chiffres seulement, 0 et 1, qu'on appelle des **bits**. Chaque colonne vaut **deux fois** la précédente : 1, 2, 4, 8, 16, 32, 64, 128… Pour lire un nombre binaire, on additionne les colonnes où il y a un 1.

```
  128  64  32  16   8   4   2   1
    0   0   1   0   1   1   0   1    =  32 + 8 + 4 + 1  =  45
```

Un groupe de 8 bits s'appelle un **octet**. Avec 8 colonnes, la plus grande valeur possible est 128 + 64 + 32 + 16 + 8 + 4 + 2 + 1 = **255**. Un octet va donc de 0 à 255, soit 256 valeurs. Retenez ces deux nombres, vous les croiserez partout.

Cliquez sur les cases pour allumer ou éteindre des bits, ou tapez un nombre et demandez le pas à pas : l'animation vous montre la méthode pour passer du décimal au binaire.

@anim binaire

La méthode du pas à pas, à retenir : on part de la plus grande colonne, 128. Si elle « rentre » dans le nombre, on met un 1 et on la retire ; sinon, on met un 0. On passe à la colonne suivante, et on recommence jusqu'à 1.

### L'hexadécimal

Le binaire est parfait pour les machines, mais pénible à lire : `00001000 00000000 00100111 00111010 10011111 11000001`, c'est l'adresse de tout à l'heure. On utilise donc une écriture plus compacte, la **base 16**, ou **hexadécimal**. Il lui faut seize chiffres : on prend 0 à 9, puis on continue avec les lettres a à f.

| Décimal | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Hexadécimal | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | a | b | c | d | e | f |
| Binaire | 0000 | 0001 | 0010 | 0011 | 0100 | 0101 | 0110 | 0111 | 1000 | 1001 | 1010 | 1011 | 1100 | 1101 | 1110 | 1111 |

Le grand intérêt de l'hexadécimal : **un chiffre hexadécimal correspond exactement à 4 bits**. Un octet s'écrit donc toujours avec deux chiffres hexadécimaux, de `00` à `ff`. Pour convertir, on coupe l'octet en deux moitiés de 4 bits et on lit chaque moitié dans le tableau :

```
  1001 1111   →   9  f   →   9f   →   9 × 16 + 15  =  159
```

ii [Repérer l'hexadécimal] Pour qu'on ne confonde pas `10` (dix) et `10` (seize), les programmeurs écrivent souvent `0x10` pour l'hexadécimal. Vous verrez aussi `0x0800` dans les trames, et `0x6` dans certains réglages.

## Lire une adresse MAC

Une adresse MAC, ce sont donc six octets, écrits en hexadécimal et séparés par des deux-points. Elle se coupe en deux moitiés :

- les **trois premiers octets** identifient le fabricant. On les appelle l'**OUI** (_Organizationally Unique Identifier_). L'organisme IEEE les attribue, contre paiement, à chaque fabricant : `08:00:27` est celui de VirtualBox, `b8:27:eb` celui de la Raspberry Pi Foundation, `00:00:0c` celui de Cisco. Les grands fabricants en possèdent des centaines ;
- les **trois derniers** sont un numéro de série, que le fabricant choisit pour que deux de ses cartes n'aient jamais la même adresse.

Selon le système, l'écriture change, mais l'adresse est la même :

| Système | Écriture |
|---|---|
| Linux, macOS | `08:00:27:3a:9f:c1` |
| Windows | `08-00-27-3A-9F-C1` |
| Matériel Cisco | `0800.273a.9fc1` |

Dans le premier octet se cachent deux bits spéciaux, les deux plus à droite :

- le dernier bit dit si l'adresse désigne **une seule carte** (0) ou **un groupe** (1) ;
- l'avant-dernier dit si l'adresse a été **donnée par le fabricant** (0) ou **choisie localement** (1), par un système, un administrateur ou un logiciel.

Astuce : si le **deuxième chiffre** d'une adresse est 2, 6, a ou e, l'adresse a été choisie localement. Vous allez voir que c'est très fréquent aujourd'hui.

Tapez une adresse, ou essayez les exemples :

@anim mac

## À un seul, à un groupe, à tout le monde

Une carte réseau reçoit beaucoup de trames qui ne la concernent pas. Elle regarde l'adresse de destination, et garde la trame seulement dans trois cas.

| Type | Destination | Qui la garde | Exemple |
|---|---|---|---|
| **Unicast** | l'adresse d'une seule carte | cette carte seulement | presque tout le trafic |
| **Multicast** | une adresse de groupe | les cartes inscrites à ce groupe | `01:00:5e:…` pour les groupes IPv4, `33:33:…` pour IPv6, `01:80:c2:00:00:00` pour le spanning tree |
| **Broadcast** | `ff:ff:ff:ff:ff:ff` | toutes les cartes du réseau local | « Qui a l'adresse IP 192.168.0.2 ? » (ARP), « Y a-t-il un serveur DHCP ? » |

L'adresse de **broadcast**, ou **diffusion**, est simplement l'adresse dont les 48 bits sont à 1. Elle sert quand on ne sait pas encore à qui parler, et elle s'arrête aux limites du réseau local : un routeur ne la fait jamais passer.

## Votre téléphone change d'adresse

L'adresse MAC était censée être unique et fixe. C'est justement le problème. Un téléphone qui cherche des réseaux Wi-Fi crie régulièrement son adresse MAC. Pendant des années, des boutiques, des gares et des centres commerciaux ont installé des capteurs pour suivre les visiteurs d'un rayon à l'autre, d'un jour à l'autre, grâce à cette adresse.

Depuis le début des années 2020, Android, iOS, Windows et la plupart des systèmes Linux utilisent donc des **adresses MAC aléatoires** :

- pendant la recherche de réseaux, l'adresse change très souvent ;
- pour chaque réseau Wi-Fi connu, le système invente une adresse **différente** et la garde, pour que la box reconnaisse l'appareil d'une visite à l'autre. Certains systèmes la renouvellent même régulièrement, toutes les 24 heures ou à chaque connexion.

Ces adresses sont « choisies localement » : leur deuxième chiffre est 2, 6, a ou e. Sur l'écran de votre box, dans la liste des appareils, vous trouverez sûrement des adresses comme `a6:3f:…` ou `da:91:…` sans fabricant connu : ce sont elles.

!! [Ce que ça change] Un contrôle parental ou une réservation d'adresse sur la box qui reposent sur l'adresse MAC peuvent cesser de marcher quand le téléphone en change. Dans les réglages Wi-Fi du téléphone, on peut, pour un réseau précis, revenir à l'adresse de l'appareil (option « adresse privée » sur iPhone, « MAC de l'appareil » sur Android).

xx [Le filtrage par adresse MAC] Certaines box proposent de n'accepter que des adresses MAC autorisées. Ce n'est pas une sécurité : les adresses voyagent en clair, n'importe qui peut en noter une et la copier sur sa propre carte d'une seule commande. Seul un bon mot de passe WPA3 protège votre Wi-Fi.

## En pratique

Voici trois machines, **Sèna**, **Codjo** et **Afi**, reliées par un switch. Regardez leurs adresses, puis changez celle de Sèna et vérifiez que Codjo voit la nouvelle.

@labo switch vue=trame node=pc1 titre="Lire et changer une adresse MAC"
pc1: ip link show eth0 => l'adresse de la carte, sur la ligne link/ether
pc1: ping -c 1 192.168.0.2 => Sèna parle à Codjo : dans la vue Trame, regardez les adresses de chaque trame
pc2: ip neigh => Codjo a retenu l'adresse MAC de Sèna
pc1: sudo ip link set dev eth0 address 02:42:ac:11:00:07 => on invente une adresse locale (deuxième chiffre : 2)
pc1: ping -c 1 192.168.0.3 => Sèna parle à Afi avec sa nouvelle adresse
pc3: ip neigh => Afi ne connaît que la nouvelle

Dans la vue **Trame**, chaque trame commence par deux adresses MAC : celle du destinataire, puis celle de l'émetteur. La toute première est envoyée à `ff:ff:ff:ff:ff:ff` : Sèna ne sait pas encore quelle carte porte l'adresse IP de Codjo, alors elle demande à tout le monde. C'est le protocole ARP, que vous étudierez au niveau 2.

### Et sur votre vraie machine ?

| Système | Voir ses adresses MAC | Changer une adresse |
|---|---|---|
| Linux | `ip link` | `sudo ip link set dev eth0 address 02:…` (perdu au redémarrage) ; avec NetworkManager, réglage « MAC clonée » de la connexion |
| Windows | `getmac` ou `ipconfig /all` (ligne « Adresse physique ») | Gestionnaire de périphériques, propriétés avancées de la carte, « Adresse réseau » ; pour le Wi-Fi, « adresses matérielles aléatoires » dans les paramètres |
| macOS | `ifconfig en0 ether` | réglage « adresse Wi-Fi privée » de chaque réseau |
| Android, iPhone | Réglages, À propos, ou les détails du réseau Wi-Fi | option « adresse privée » ou « MAC aléatoire » de chaque réseau |

Pour retrouver le fabricant d'une adresse, cherchez ses trois premiers octets dans la liste publique de l'IEEE, ou dans un site de recherche d'OUI.

## Ce qu'il faut retenir

- L'adresse MAC identifie une carte réseau sur le réseau local. Elle fait 48 bits, soit 6 octets.
- En binaire, chaque colonne vaut le double de la précédente ; un octet va de 0 à 255. Un chiffre hexadécimal vaut 4 bits, un octet s'écrit avec deux.
- Les trois premiers octets désignent le fabricant (l'OUI), les trois derniers sont un numéro de série.
- Unicast pour une carte, multicast pour un groupe, broadcast (`ff:ff:ff:ff:ff:ff`) pour tout le réseau local.
- Les téléphones et les ordinateurs utilisent des adresses aléatoires, différentes pour chaque réseau Wi-Fi : deuxième chiffre 2, 6, a ou e.
- Une adresse MAC se change d'une commande : ce n'est ni une preuve d'identité, ni une protection.

## Projet de la séance

Trouvez les adresses MAC de ce petit réseau, puis regardez-les voyager dans les trames, avec tcpdump.

@tp mac

@quiz
? Que vaut l'octet binaire 1100 0000 en décimal ?
- 96
+ 192
- 200
= 128 + 64 = 192. Vous reverrez souvent ce nombre dans les adresses IP.
? Combien d'octets compte une adresse MAC ?
- 4
+ 6
- 8
= 48 bits, écrits en six paires de chiffres hexadécimaux, comme 08:00:27:3a:9f:c1.
? Que désignent les trois premiers octets d'une adresse MAC donnée en usine ?
+ Le fabricant de la carte
- Le pays de la machine
- Le réseau IP
= C'est l'OUI, attribué à chaque fabricant par l'IEEE. Les trois octets suivants sont un numéro de série.
? Sur la liste de votre box, un téléphone apparaît avec l'adresse `da:91:4e:07:2b:10`. Qu'en déduisez-vous ?
- C'est un pirate
+ C'est une adresse aléatoire, choisie par le téléphone pour ce réseau
- La carte est en panne
= Le deuxième chiffre est un a : le bit « choisie localement » est à 1. C'est la protection de la vie privée du téléphone.
? Une trame est envoyée à `ff:ff:ff:ff:ff:ff`. Qui la lit ?
- Seulement la box
+ Toutes les cartes du réseau local
- Toutes les machines d'Internet
= C'est l'adresse de diffusion. Les routeurs ne la transmettent pas : elle reste dans le réseau local.
? Pourquoi le filtrage par adresse MAC ne protège-t-il pas un réseau Wi-Fi ?
- Parce que les adresses MAC sont trop longues
+ Parce qu'on peut lire une adresse autorisée et la copier sur sa carte
- Parce que le Wi-Fi n'utilise pas d'adresses MAC
= Les adresses circulent en clair, et se changent d'une commande. Seul le chiffrement WPA2 ou WPA3 protège.

@projet titre="Les adresses MAC en vrai" questions=5 tp=mac

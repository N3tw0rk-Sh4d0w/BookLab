# Les VLAN

résumé: Couper un switch en plusieurs réseaux qui s'ignorent, faire passer tous ces réseaux dans un seul câble grâce à une petite étiquette, et isoler enfin les invités et les objets connectés.

Une petite entreprise a une comptabilité, une équipe technique, une salle de réunion où passent des visiteurs, et une dizaine de caméras. Tout ce monde est branché sur les mêmes switchs. Problème : le portable d'un visiteur voit les ordinateurs de la comptabilité, et une caméra mal protégée peut servir de porte d'entrée vers tout le reste.

Première idée : acheter un switch par service, et tirer des câbles séparés. C'est cher, encombrant, et il faut tout recâbler chaque fois que quelqu'un change de bureau. La vraie solution tient en quatre lettres : **VLAN**, pour _Virtual LAN_, réseau local virtuel.

## Un switch, plusieurs réseaux

Un VLAN, c'est un morceau de switch qui se comporte comme un switch à part. On donne un **numéro** à chaque VLAN, de 1 à 4094, et on range chaque prise dans l'un d'eux. Les trames entrées par une prise du VLAN 10 ne ressortent **que** par des prises du VLAN 10. Même les trames de diffusion, envoyées à `ff:ff:ff:ff:ff:ff`, restent enfermées dans leur VLAN.

On dit que chaque VLAN est un **domaine de diffusion** : l'ensemble des machines qu'atteint une trame envoyée à tout le monde. Deux machines de VLAN différents ont beau être branchées sur le même switch, à deux prises l'une de l'autre, elles ne peuvent plus se parler directement.

Une prise rangée dans un seul VLAN s'appelle une **prise d'accès** (_access port_). La machine qui y est branchée ne sait même pas qu'un VLAN existe : elle envoie des trames tout à fait ordinaires, et c'est le switch qui sait à quel VLAN elles appartiennent. Sur un switch neuf, toutes les prises sont dans le **VLAN 1**.

Essayez sur le switch **Ganhi** : Sèna, Codjo et Afi s'y parlent librement. Mettez la prise d'Afi dans un autre VLAN, et regardez ce qui change.

@tp vlan

ii [Même réseau IP, et pourtant…] Dans ce TP, Afi garde la même adresse IP qu'avant, dans le même réseau `192.168.0.0/24`. Sèna pense donc pouvoir lui parler directement, et pose sa question ARP. Mais la question ne sort plus jamais du VLAN 1. En pratique, on donne aussi à chaque VLAN son propre réseau IP : c'est plus clair pour tout le monde, et indispensable dès qu'on veut les relier par un routeur.

## Plusieurs VLAN dans un seul câble

L'entreprise a deux étages, et un switch par étage. Au premier, Assiba (comptabilité) et Chabi (technique). Au second, Houéfa (comptabilité) et Sossa (technique). Faut-il un câble entre les étages pour chaque VLAN ? Ce serait vite intenable avec dix VLAN.

On utilise un seul câble, appelé **trunk** (on dit aussi « lien étiqueté »). Pour que le switch d'en face sache à quel VLAN appartient chaque trame, le switch qui l'envoie glisse dans la trame une **étiquette** de 4 octets, juste après les adresses MAC. Cette étiquette est définie par la norme **802.1Q**.

@bande Destinataire (MAC):2 | Expéditeur (MAC):2 | Étiquette 802.1Q, 4 octets:2 | Type:2 | Données:7 | Contrôle (FCS):2

| Morceau de l'étiquette | Taille | Contenu |
|---|---|---|
| Identifiant | 16 bits | toujours `0x8100` : « attention, une étiquette VLAN suit » |
| Priorité (PCP) | 3 bits | de 0 à 7, pour faire passer certaines trames avant les autres, la voix par exemple |
| DEI | 1 bit | « cette trame peut être jetée en premier en cas d'embouteillage » |
| Numéro de VLAN (VID) | 12 bits | de 1 à 4094 (0 et 4095 sont réservés) |

C'est ces 12 bits qui limitent le nombre de VLAN à 4094. Et c'est cette étiquette qui fait passer la taille maximale d'une trame de 1 518 à 1 522 octets.

L'étiquette ne vit que sur les trunks : le switch l'ajoute quand la trame part sur un trunk, et la retire quand elle ressort par une prise d'accès. Les machines ordinaires n'en voient jamais.

!! [Le VLAN natif] Sur un trunk, un VLAN peut passer sans étiquette : c'est le **VLAN natif**, le VLAN 1 par défaut. C'est pratique pour brancher un appareil qui ignore les VLAN, mais c'est aussi la source de la plupart des attaques sur les VLAN. Les administrateurs prudents choisissent comme VLAN natif un numéro qui ne sert à rien d'autre.

## Passer d'un VLAN à l'autre

Les VLAN séparent. Mais la comptabilité doit tout de même imprimer sur l'imprimante de la technique, et tout le monde doit sortir sur Internet. Pour passer d'un VLAN à l'autre, il faut sortir de la couche 2 et passer par un **routeur**, qui travaille à la couche 3, avec les adresses IP.

Le routeur n'a pas besoin d'une carte par VLAN. Il suffit de le relier au switch par un trunk, et de créer sur sa carte une **sous-interface** par VLAN : `eth0.10` pour le VLAN 10, `eth0.20` pour le VLAN 20. Chacune a son adresse IP, et sert de passerelle à son VLAN. Ce montage porte un nom amusant : le **routeur sur un bâton** (_router on a stick_), car tout entre et sort par le même câble.

Sous Linux, une sous-interface se crée en une ligne :

```
ip link add link eth0 name eth0.10 type vlan id 10
ip addr add 192.168.10.254/24 dev eth0.10
ip link set eth0.10 up
```

Dans les entreprises, on utilise plutôt des **switchs de niveau 3**, qui savent router eux-mêmes entre leurs VLAN, sans câble supplémentaire, à la vitesse d'un switch.

Voici le réseau des deux étages. **Ouando** et **Tokpa** sont les switchs, **Ouémé** le routeur, relié à Ouando par un trunk.

@labo vlan vue=reseau titre="Deux VLAN, deux switchs, un seul câble entre eux"
compta1: ping -c 1 192.168.10.2 => Assiba joint Houéfa : même VLAN, l'étiquette traverse le trunk
compta1: ping -c 1 192.168.20.2 => Assiba joint Sossa, de l'autre VLAN : le paquet passe par Ouémé
sw1: show vlan => la répartition des prises, et les trunks
r1: ip -br a => les sous-interfaces du routeur, une par VLAN
compta1: ip route => pour Assiba, Ouémé est simplement sa passerelle

Passez à la vue **Trame** pendant le second ping : sur le trunk, la trame qui monte vers Ouémé porte l'étiquette du VLAN 10, et celle qui redescend vers Sossa l'étiquette du VLAN 20. Un seul câble, deux réseaux.

## À la maison aussi

Vous n'avez pas besoin d'une entreprise pour profiter des VLAN. Les box et les routeurs Wi-Fi récents proposent :

- un **réseau invités** : un nom de Wi-Fi à part, qui donne accès à Internet sans voir vos ordinateurs, votre imprimante ou votre NAS ;
- parfois, un **réseau pour les objets connectés** (caméras, prises, ampoules), pour qu'un objet piraté ne puisse pas atteindre le reste de la maison.

Derrière, c'est le même principe : chaque nom de réseau Wi-Fi est associé à un VLAN, et le routeur interdit le passage de l'un à l'autre. Les bornes Wi-Fi professionnelles et les systèmes mesh reçoivent souvent tous ces VLAN par un seul câble, en trunk.

## Bien régler ses VLAN

Les VLAN isolent bien, à condition d'être réglés avec soin. Quelques attaques connues profitent des réglages par défaut : un attaquant qui se fait passer pour un switch afin d'obtenir un trunk, ou qui glisse deux étiquettes dans sa trame pour sauter dans un autre VLAN. Les parades sont simples :

1. mettre explicitement chaque prise d'utilisateur en mode accès, et désactiver la négociation automatique des trunks ;
2. ne pas utiliser le VLAN 1 pour les utilisateurs, et choisir un VLAN natif qui ne sert à rien d'autre ;
3. éteindre les prises qui ne servent pas, ou les ranger dans un VLAN vide.

### Et sur une vraie machine ?

| Système | Ce qu'on peut faire |
|---|---|
| Linux | `ip -d link show eth0.10` détaille une sous-interface ; `bridge vlan show` liste les VLAN d'un pont logiciel |
| Windows | propriétés avancées de la carte réseau, réglage « VLAN ID » (selon le pilote) |
| Switch administrable | `show vlan` (ou `show vlan brief` chez Cisco), et la configuration de chaque prise |
| Box ou routeur Wi-Fi | menu « réseau invités » ou « réseau pour objets connectés » |

## Ce qu'il faut retenir

- Un VLAN découpe un switch en plusieurs réseaux locaux qui s'ignorent, même pour les trames de diffusion.
- Une prise d'accès appartient à un seul VLAN ; la machine branchée n'en sait rien.
- Un trunk transporte plusieurs VLAN sur un câble, chaque trame portant une étiquette 802.1Q de 4 octets, avec un numéro de VLAN sur 12 bits.
- Pour passer d'un VLAN à l'autre, il faut un routeur : un routeur sur un bâton, ou un switch de niveau 3.
- Réseau invités et réseau des objets connectés : les VLAN protègent aussi la maison.

## Projet de la séance

Entre les deux étages, le trunk a été mal réglé : la comptabilité est coupée en deux. Trouvez la panne, réparez-la, puis suivez un paquet d'un VLAN à l'autre.

@tp trunk

@quiz
? Deux machines sont branchées sur le même switch, l'une dans le VLAN 10, l'autre dans le VLAN 20. Que se passe-t-il si l'une envoie une trame de diffusion ?
- L'autre la reçoit, puisque c'est une diffusion
+ L'autre ne la reçoit pas : la diffusion reste dans son VLAN
- Le switch la transforme en deux trames, une par VLAN
= Chaque VLAN est un domaine de diffusion séparé.
? À quoi sert l'étiquette 802.1Q ?
- À chiffrer la trame
+ À dire, sur un trunk, à quel VLAN appartient la trame
- À donner une adresse IP à la trame
= Elle n'existe que sur les trunks, entre switchs ou vers un routeur, et elle contient le numéro du VLAN.
? Combien de numéros de VLAN différents peut-on utiliser ?
- 256
+ 4094
- 65 536
= Le numéro tient sur 12 bits, soit 4096 valeurs, dont 0 et 4095 sont réservées.
? La comptabilité (VLAN 10) doit imprimer sur l'imprimante de la technique (VLAN 20). Que faut-il ?
- Mettre les deux VLAN sur le même trunk, et c'est tout
+ Un routeur, ou un switch de niveau 3, entre les deux VLAN
- Donner la même adresse MAC aux deux machines
= Le trunk transporte les VLAN sans les mélanger. Seul un routeur, à la couche 3, fait passer un paquet de l'un à l'autre.
? Pourquoi créer un réseau Wi-Fi à part pour les objets connectés ?
+ Pour qu'un objet piraté ne puisse pas atteindre les ordinateurs de la maison
- Pour que les objets aillent plus vite
- Parce que les objets ne comprennent pas le WPA3
= Isoler ce qui est le moins bien protégé limite les dégâts en cas de problème.

@projet titre="Deux VLAN, deux switchs, un seul câble" questions=4 tp=vlan,trunk

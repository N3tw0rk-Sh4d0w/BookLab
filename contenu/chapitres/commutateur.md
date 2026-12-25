# La trame Ethernet et le switch

résumé: L'enveloppe de la couche 2, champ par champ, et la petite boîte qui a remplacé le hub : un switch qui apprend tout seul qui est branché où.

Vous savez maintenant donner un nom à chaque carte réseau. Il reste à se mettre d'accord sur la forme du message : où écrire le destinataire, où écrire l'expéditeur, où mettre le contenu, et comment savoir s'il est arrivé intact. Cet accord s'appelle un **protocole**, et celui qui règne sur les câbles du monde entier s'appelle **Ethernet**.

Le message lui-même, à la couche 2, s'appelle une **trame**. Et l'appareil qui aiguille les trames d'un câble à l'autre s'appelle un **switch**, ou **commutateur** en français.

## La trame Ethernet

Une trame ressemble à une enveloppe : quelques champs fixes devant, le contenu au milieu, un contrôle à la fin.

@bande Destinataire (MAC):2 | Expéditeur (MAC):2 | Type:2 | Données, de 46 à 1500 octets:7 | Contrôle (FCS):2

| Champ | Taille | Rôle |
|---|---|---|
| Adresse MAC du destinataire | 6 octets | Pour qui est la trame |
| Adresse MAC de l'expéditeur | 6 octets | Qui l'envoie |
| Type (EtherType) | 2 octets | Ce que contiennent les données : `0x0800` pour IPv4, `0x86dd` pour IPv6, `0x0806` pour ARP |
| Données | 46 à 1 500 octets | Le contenu, fourni par la couche 3 |
| Contrôle, ou FCS | 4 octets | Un nombre calculé sur toute la trame, pour détecter les erreurs |

Pourquoi le **destinataire en premier** ? Parce qu'une carte réseau reçoit beaucoup de trames qui ne la concernent pas. En lisant les six premiers octets, elle sait déjà si elle doit garder la trame ou l'ignorer, sans perdre de temps à lire la suite.

Le champ **Type** est l'étiquette sur le colis : il dit à la machine qui reçoit à quel service de la couche 3 remettre le contenu. C'est grâce à lui qu'un même câble transporte à la fois de l'IPv4, de l'IPv6 et de l'ARP sans que personne ne s'emmêle.

### Le contrôle de fin

Un parasite sur le câble peut changer un bit en route. Pour s'en apercevoir, l'expéditeur fait un calcul sur tous les octets de la trame et met le résultat dans les 4 derniers octets. Ce calcul s'appelle un **CRC** (_Cyclic Redundancy Check_), et le champ qui le contient, le **FCS** (_Frame Check Sequence_). À l'arrivée, la carte refait le calcul : si elle ne trouve pas le même nombre, la trame est abîmée, et elle la **jette**, sans prévenir personne.

Le CRC est très fort pour détecter : il voit toutes les erreurs sur un ou deux bits, et presque toutes les autres. Mais il ne sait pas **réparer**. Si un morceau manque, c'est aux couches du dessus, et en particulier à TCP, de s'en rendre compte et de le redemander. Abîmez la trame vous-même :

@anim trame

### Petite et grande trame

Une trame Ethernet fait au minimum **64 octets** et au maximum **1 518 octets**, en-têtes et contrôle compris. Si les données sont trop courtes, la carte ajoute des zéros pour atteindre le minimum. Si elles sont trop longues, c'est à la couche 3 de les découper en morceaux.

Ce maximum de **1 500 octets de données** a un nom que vous croiserez souvent : la **MTU** (_Maximum Transmission Unit_). C'est le `mtu 1500` qu'affiche `ip link`.

ii [Deux exceptions] Une trame qui porte une étiquette de VLAN (séance suivante) gagne 4 octets et peut atteindre 1 522 octets. Et dans les centres de données ou les réseaux de stockage, on règle souvent les cartes pour accepter des « trames jumbo » de 9 000 octets, pour moins de travail par octet transporté.

Avant la trame, la carte envoie aussi 8 octets de **préambule** : une suite régulière de 1 et de 0 qui permet à la carte d'en face de caler son horloge, puis un octet qui annonce « la trame commence maintenant ». Les outils comme tcpdump ne les montrent pas, car la carte les retire dès la réception.

Regardez une vraie trame, octet par octet. **Koffi** envoie un ping à **Ama** : dans la vue Trame, survolez chaque champ.

@labo deux vue=trame titre="La trame, octet par octet"
koffi: ping -c 1 192.168.0.2 => survolez les champs pour voir leurs octets
koffi: tcpdump -e -n -c 4 & sleep 0.1; ping -c 1 192.168.0.2 => tcpdump -e affiche les adresses MAC et le type de chaque trame

Avec `tcpdump -e`, chaque ligne commence par l'adresse de l'expéditeur, puis celle du destinataire, puis le type : `ethertype ARP (0x0806)` ou `ethertype IPv4 (0x0800)`.

## Le switch, l'aiguilleur

Le hub de la séance sur la couche 1 répétait tout à tout le monde. Le **switch** lit l'adresse de destination de chaque trame, et ne l'envoie **que sur la prise où se trouve le destinataire**.

@photo switch-cables | Un switch et ses câbles. Chacun va vers une seule machine ; les couleurs n'ont aucun sens technique, elles aident seulement à s'y retrouver

Pour ça, il lui faut une table qui associe chaque adresse MAC à une prise. On l'appelle la **table d'adresses MAC**, ou **table CAM** (du nom de la mémoire spéciale qui la contient). Le plus remarquable, c'est que personne ne la remplit : le switch **apprend tout seul**.

### Comment il apprend

Le switch applique deux règles très simples à chaque trame qui arrive.

1. **Apprendre** : il regarde l'adresse de l'**expéditeur**, et note qu'elle se trouve derrière la prise par où la trame est entrée.
2. **Aiguiller** : il cherche l'adresse du **destinataire** dans sa table.
   - S'il la trouve, il envoie la trame sur cette prise seulement.
   - S'il ne la trouve pas, il l'envoie sur **toutes les autres prises**, comme un hub. On dit qu'il **inonde**. Le destinataire répondra forcément un jour, et sa réponse apprendra au switch où il se trouve.
   - Si c'est une trame de diffusion (`ff:ff:ff:ff:ff:ff`), il l'envoie aussi partout, par définition.

Prenons trois machines, **Sèna**, **Codjo** et **Afi**, branchées sur les prises 1, 2 et 3 d'un switch tout neuf, à la table vide.

| Étape | Trame | Le switch apprend | Il envoie la trame vers |
|---|---|---|---|
| 1 | Sèna → Codjo | Sèna est sur la prise 1 | les prises 2 et 3 (il ne connaît pas Codjo) |
| 2 | Codjo → Sèna | Codjo est sur la prise 2 | la prise 1 seulement |
| 3 | Sèna → Codjo | rien de nouveau | la prise 2 seulement |

Afi a donc reçu une seule trame qui ne la concernait pas, la toute première, et l'a jetée. Ensuite, plus rien.

!! [Inonder n'est pas diffuser] À l'étape 1, la trame part sur toutes les prises, mais son destinataire reste l'adresse de Codjo. Afi la reçoit, voit que ce n'est pas pour elle, et l'ignore. Une trame de diffusion, elle, est adressée à `ff:ff:ff:ff:ff:ff` et chaque carte la garde.

À vous : lancez un ping, puis regardez la table du switch, **Ganhi**. Videz-la, et recommencez.

@labo switch vue=reseau titre="Un switch qui apprend"
sw: show mac address-table => au départ, la table est vide
pc1: ping -c 1 192.168.0.2 => regardez les trames sur le plan : la première part partout
sw: show mac address-table => le switch a appris où sont Sèna et Codjo
pc1: ping -c 1 192.168.0.2 => cette fois, Afi ne reçoit plus rien
sw: clear mac address-table => on lui fait tout oublier

### Une mémoire qui s'efface

Une machine peut être débranchée, déplacée sur une autre prise, ou éteinte pour toujours. Le switch ne peut pas garder ses entrées éternellement. Chaque ligne de la table a donc une **durée de vie**, généralement **5 minutes** : si le switch ne voit plus de trame venant de cette adresse pendant ce temps, il l'oublie. Si la machine réapparaît, il la réapprendra au passage, comme au premier jour.

Et si une adresse apparaît soudain sur une autre prise, le switch met simplement sa table à jour : c'est ce qui se passe quand vous débranchez votre portable d'un bureau pour le rebrancher dans la salle de réunion.

### Ce que le switch a changé

Le switch n'a pas seulement amélioré le hub, il a changé la nature du réseau.

- **Plus de collisions.** Chaque machine a son câble pour elle seule, jusqu'au switch. Elle peut parler et écouter en même temps : c'est le **full duplex**. Le CSMA/CD de la séance sur la couche 1 ne sert plus à rien.
- **Le débit n'est plus partagé.** Sur un hub à 100 Mbit/s, toutes les machines se partageaient ces 100 Mbit/s. Sur un switch gigabit à 24 prises, chaque prise a son gigabit, dans chaque sens, en même temps que les autres.
- **Plus de discrétion.** Une machine ne reçoit plus le trafic des autres. Ce n'est pas une vraie sécurité (vous verrez des attaques qui trompent le switch), mais c'est déjà beaucoup mieux.

Le switch fait tout cela très vite. Le plus souvent, il reçoit la trame entière, vérifie son contrôle, puis la renvoie (_store and forward_). Certains switchs très rapides commencent même à la renvoyer dès qu'ils ont lu l'adresse du destinataire (_cut-through_), quelques centaines de nanosecondes après son arrivée.

ii [Le pont, cousin du switch] Vous croiserez le mot **pont** (_bridge_). Historiquement, c'était un switch à deux prises, qui reliait deux tronçons de réseau. Aujourd'hui, le mot désigne surtout le switch logiciel qui vit dans un ordinateur : c'est lui qui relie entre eux les conteneurs et les machines virtuelles. Vous le retrouverez au niveau 6.

### Deux familles de switchs

- Le **switch non administrable**, celui de la maison : une boîte avec des prises, sans réglage. Il apprend et aiguille, rien de plus. Ceux qui se vendent en 2026 ont souvent des prises à 2,5 Gbit/s, et parfois du PoE pour alimenter une caméra ou une borne Wi-Fi.
- Le **switch administrable**, celui des entreprises : on s'y connecte (en ligne de commande ou par une page web) pour régler chaque prise, créer des VLAN, limiter le nombre d'adresses par prise, surveiller le trafic. Celui du simulateur en est un, et vous l'administrerez dès la séance suivante.

@photo armoire-rangee | Dans une armoire d'entreprise, les switchs alternent avec des panneaux de brassage : les câbles des bureaux arrivent sur le panneau, et de courts cordons les relient au switch

xx [Remplir la table pour la faire déborder] Une table d'adresses a une taille limitée, quelques milliers ou dizaines de milliers de lignes. Un attaquant branché sur une prise peut envoyer des milliers de trames avec des adresses d'expéditeur inventées : la table se remplit, le switch ne trouve plus de place pour les vraies machines, et se met à inonder toutes leurs trames, comme un hub. La parade existe sur les switchs administrables : limiter le nombre d'adresses apprises sur chaque prise (_port security_).

### Et sur une vraie machine ?

Un ordinateur Linux peut lui-même faire switch : c'est le pont logiciel dont nous parlions. La commande `bridge fdb show` y affiche la table d'adresses apprises, et `ip -s link` les compteurs de trames de chaque carte. Sur un switch administrable du commerce, la commande ressemble à celle du simulateur : `show mac address-table` chez Cisco et chez beaucoup d'autres.

## Ce qu'il faut retenir

- Une trame Ethernet contient l'adresse du destinataire, celle de l'expéditeur, le type du contenu, les données, et un contrôle (CRC) qui détecte les erreurs sans les corriger.
- Les données font au plus 1 500 octets : c'est la MTU.
- Le switch apprend l'adresse de l'expéditeur de chaque trame, et n'envoie une trame qu'à la prise du destinataire. S'il ne le connaît pas, il inonde.
- Les entrées de sa table s'effacent après quelques minutes de silence.
- Avec un switch, chaque prise a son débit, en full duplex, sans collision.

## Projet de la séance

Regardez le switch remplir sa table trame après trame, puis comparez-le au hub : c'est le TP « Du hub au switch ».

@tp hub-switch

@quiz
? Pourquoi l'adresse du destinataire est-elle placée en premier dans la trame ?
+ Pour que chaque carte sache tout de suite si elle doit lire la suite
- Parce que c'est le champ le plus long
- Pour que le câble sache où aller
= Si l'adresse n'est pas la sienne, la carte ignore la trame sans perdre de temps.
? Une carte reçoit une trame dont le contrôle (CRC) est faux. Que fait-elle ?
- Elle la répare
- Elle demande à l'expéditeur de recommencer
+ Elle la jette sans rien dire
= Le CRC détecte, mais ne corrige pas. C'est TCP, en couche 4, qui s'apercevra qu'il manque quelque chose.
? Un switch tout neuf reçoit une trame de Sèna pour Codjo, qu'il ne connaît pas encore. Que fait-il ?
- Il la jette
+ Il note la prise de Sèna, et envoie la trame sur toutes les autres prises
- Il demande à Codjo où il se trouve
= Il apprend l'expéditeur et inonde, faute de mieux. La réponse de Codjo lui apprendra sa prise.
? Que contient le champ Type d'une trame qui transporte un paquet IPv6 ?
- 0x0800
+ 0x86dd
- 0x0806
= 0x0800 annonce IPv4, 0x0806 ARP, 0x86dd IPv6.
? Pourquoi n'y a-t-il plus de collisions sur un réseau à switchs ?
- Parce que les switchs sont plus rapides que les hubs
+ Parce que chaque machine a son propre câble jusqu'au switch et parle en full duplex
- Parce que les trames sont plus petites
= Plus personne ne partage le support : chaque lien est privé, dans les deux sens.

@projet titre="Le switch qui apprend" questions=4 tp=hub-switch

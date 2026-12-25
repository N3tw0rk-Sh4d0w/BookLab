# Attaques et défenses

résumé: Un réseau local fait confiance à tout ce qui est branché dessus. Voir trois attaques classiques à l'œuvre (balayage de ports, faux serveur DHCP, mensonges ARP), apprendre à les repérer dans les journaux et les tables, puis les bloquer sur le switch. Et comprendre ce qui protège vraiment : segmentation, 802.1X, « zéro confiance ».

Lundi matin, à la Calebasse, un espace de travail partagé du quartier de Cadjehoun, à Cotonou. Une quinzaine de personnes y louent un bureau ou une place à la journée : des graphistes, un cabinet comptable, deux développeurs, une association. Vous vous occupez du réseau, en plus du reste.

Trois petites choses arrivent coup sur coup. L'imprimante du couloir ne répond plus. Sèna, graphiste, trouve que « le Wi-Fi est bizarre » alors qu'elle est branchée en filaire, et son navigateur l'a mise en garde contre un certificat sur un site qu'elle visite tous les jours. Enfin Dogbo, le petit serveur de fichiers, a écrit dans son journal une série de lignes qui ne ressemblent à rien de connu.

Dans le couloir, sous la table de l'imprimante, vous trouvez son câble réseau débranché. À sa place, dans la même prise murale, un autre câble part vers un portable posé derrière une plante. Personne ne sait à qui il est.

Cette séance vous fait vivre la suite de bout en bout. Le portable inconnu agit tout seul dans le simulateur : vous ne lancez aucune attaque, vous les regardez se dérouler, comme on regarde un enregistrement de vidéosurveillance. Votre travail consiste à **constater, identifier, comprendre, puis bloquer**.

!! [Avant de commencer] Il faut avoir en tête le rôle d'[ARP](#/livre/arp-icmp), le déroulé d'une demande [DHCP](#/livre/dhcp), le fonctionnement d'un [switch](#/livre/commutateur) et de ses [VLAN](#/livre/vlan), et les bases d'un [pare-feu](#/livre/parefeu).

## Un réseau qui croit tout le monde

Quand Ethernet, ARP et DHCP ont été conçus, entre 1973 et 1993, les réseaux reliaient des machines d'universités et d'entreprises, dans des bâtiments fermés, entre gens qui se connaissaient. Personne n'a prévu qu'un inconnu puisse se brancher. Aucun de ces protocoles ne vérifie qui parle :

- une trame Ethernet porte une adresse MAC d'expéditeur, mais rien n'empêche d'en écrire une autre ;
- une réponse ARP dit « telle adresse IP, c'est ma carte », et la machine qui la reçoit la croit ;
- une réponse DHCP dit « prends cette adresse, et passe par telle passerelle », et le client obéit à la première qui arrive.

Ce n'est pas un défaut qu'on aurait oublié de corriger. C'est un choix de simplicité qui a rendu ces protocoles légers, rapides et universels. La contrepartie est simple : **sur un réseau local, quiconque a accès à une prise peut mentir**. La sécurité doit donc venir d'ailleurs : du switch, du chiffrement, et de l'idée qu'on ne fait pas confiance à une machine simplement parce qu'elle est « à l'intérieur ».

Pour juger une attaque, les gens de la sécurité posent trois questions. Que menace-t-elle ? La **confidentialité** (quelqu'un lit ce qu'il ne devrait pas), l'**intégrité** (quelqu'un modifie ce qui passe) ou la **disponibilité** (plus rien ne marche). Vous retrouverez ces trois mots à chaque section.

## Le balayage de ports

Commençons par ce que Dogbo a noté.

@labo calebasse vue=reseau node=dogbo titre="Le journal de Dogbo"
dogbo: sudo journalctl -k -n 20 => les derniers messages du noyau, dont ceux du pare-feu
dogbo: sudo nft list ruleset => la règle qui a écrit ces lignes, et son compteur
dogbo: sudo ss -tlnp => ce qui écoute vraiment sur Dogbo

Chaque ligne « nft-refus » est une tentative de connexion jetée par le pare-feu. Lisez les colonnes : la source est toujours `10.20.0.66`, la destination toujours Dogbo, et le port de destination (`DPT`) change à chaque ligne : 21 (FTP), 23 (telnet), 25 (SMTP), 110, 3306 (MySQL), 3389 (le bureau à distance de Windows), 5432 (PostgreSQL), 5900 (VNC)… le tout dans la même seconde. La dernière ligne reprend le port 21 : sans réponse, le programme a réessayé. (Les deux toutes premières lignes, vers le port 67, sont du bruit ordinaire : la demande DHCP d'un portable, envoyée à tout le réseau, que Dogbo jette aussi.) Aucun humain ne fait ça au clavier, et aucun programme normal non plus. C'est un **balayage de ports** (un *port scan*).

Le principe est simple : envoyer une demande de connexion TCP (un SYN) vers une série de ports et noter ce qui revient.

| Réponse | Ce que le curieux en déduit |
|---|---|
| SYN-ACK | **ouvert** : un programme écoute ici |
| RST | **fermé** : la machine existe, mais rien n'écoute |
| rien du tout | **filtré** : un pare-feu jette la demande en silence |

Le journal ne montre que les tentatives refusées. Celles qui ont réussi (les ports 22 et 80, ouverts aux machines de la Calebasse par la règle `ip saddr 10.20.0.0/24`) n'y apparaissent pas : elles ont été acceptées comme n'importe quelle connexion. Le curieux sait donc maintenant que Dogbo a un serveur SSH et un site Web. Il ne sait pas encore s'il pourra s'en servir.

Un balayage n'abîme rien. C'est du **repérage**, l'équivalent de quelqu'un qui fait le tour d'un immeuble en tournant chaque poignée. Mais c'est presque toujours la première étape de quelque chose d'autre, et c'est souvent le seul moment où l'intrus fait du bruit.

### Ce qui protège vraiment

On ne peut pas empêcher quelqu'un d'envoyer des SYN. On peut en revanche décider de ce qu'il trouvera.

- **Exposer moins.** `ss -tlnp` liste ce qui écoute. Chaque ligne est une porte. Un service dont personne ne se sert doit être arrêté, pas seulement filtré.
- **Filtrer par provenance.** Le pare-feu de Dogbo est bien écrit : tout est fermé sauf trois ports, et seulement pour le réseau de l'espace. Seulement voilà : l'intrus *est* dans ce réseau. Un pare-feu qui raisonne par adresse ne distingue pas une machine légitime d'une machine branchée sur la bonne prise.
- **Garder une trace, sans se noyer.** La règle de journalisation est limitée à 30 lignes par minute. Sans cette limite, un balayage de 65 535 ports remplirait le disque de journaux, et c'est l'attaque qui gagnerait.

ii Les outils de balayage sont en vente libre et servent tous les jours aux administrateurs pour vérifier leurs propres machines. Les utiliser sur un réseau qui n'est pas le vôtre, sans autorisation écrite, est en revanche un délit dans la plupart des pays : au Bénin, le Code du numérique (loi n° 2017-20) punit l'accès et le maintien frauduleux dans un système ; en France, c'est l'article 323-1 du Code pénal. La règle des professionnels est simple : pas de test sans un accord signé qui dit quoi, quand et jusqu'où.

## De l'adresse à la prise

Une adresse IP ne dit pas où est une machine. Pour la retrouver physiquement, on descend d'une couche à chaque étape : l'adresse IP mène à l'adresse MAC, et l'adresse MAC mène à une prise du switch.

@labo calebasse vue=reseau node=dogbo titre="Remonter jusqu'à la prise"
dogbo: ping -c 1 10.20.0.66 => Dogbo parle à l'inconnu, juste assez pour apprendre sa carte
dogbo: ip neigh => l'adresse MAC qui va avec 10.20.0.66
gbe: show mac address-table => la prise où le switch a vu cette carte

Le switch Gbégamey répond sans hésiter : la carte `ee:3c:91:5b:07:d2` est derrière la prise **Fa0/7**. D'après le plan de câblage, c'est la prise du couloir, celle de l'imprimante.

Deux détails méritent qu'on s'y arrête.

**L'adresse MAC ne vous apprend pas le fabricant.** D'habitude, les trois premiers octets désignent le constructeur de la carte. Mais ici le premier octet vaut `ee`, et son deuxième bit en partant de la droite est à 1 : c'est une adresse « administrée localement », inventée par le système. Les téléphones et les portables récents tirent au hasard une adresse différente pour chaque réseau, pour éviter qu'on les suive d'un café à l'autre. C'est une bonne chose pour la vie privée, et une gêne pour celui qui enquête : une adresse MAC n'est plus une plaque d'immatriculation.

**L'adresse 10.20.0.66 ne vient pas du DHCP.** Sota distribue les adresses de 10.20.0.100 à 10.20.0.149. Celle-ci a été choisie à la main, en dehors de la plage, pour ne pas laisser de trace dans les baux de Sota.

## Un faux serveur DHCP

Passons du côté de Sèna. Son portable a démarré ce matin, après l'arrivée de l'inconnu.

@labo calebasse vue=reseau node=sena titre="Ce que croit Sèna"
sena: ip route => la passerelle que Sèna a reçue ce matin
sena: cat /etc/resolv.conf => le serveur DNS qu'on lui a donné
sena: traceroute -n -I www.reseau.fr => le chemin réel vers Internet

La passerelle de Sèna n'est pas Sota (`10.20.0.1`), mais `10.20.0.66`. Son serveur DNS aussi. Et `traceroute` le confirme : le premier saut est l'inconnu, Sota n'arrive qu'en deuxième.

Que s'est-il passé ? Au démarrage, le portable de Sèna a crié son DHCPDISCOVER à tout le réseau. Deux serveurs l'ont entendu : Sota, le vrai, et un logiciel DHCP qui tourne sur l'inconnu. Le client prend **la première offre reçue**, et l'inconnu, branché à deux mètres et sans rien d'autre à faire, a répondu le premier.

@anim snooping

Depuis, tout ce que Sèna envoie vers Internet passe par l'inconnu, qui le relaie aussitôt vers Sota pour que rien ne paraisse anormal. C'est ce qu'on appelle une attaque de **l'homme du milieu**. Ce que l'intrus y gagne dépend de ce qui passe :

- les connexions non chiffrées (HTTP, un vieux protocole de messagerie, une imprimante administrée en telnet) se lisent comme une carte postale, et peuvent même être modifiées en route ;
- les connexions chiffrées (HTTPS, SSH, un VPN) restent illisibles. L'intrus voit qui parle à qui, quand et combien, mais pas le contenu ;
- le DNS est un cas à part : puisque c'est l'inconnu qui répond aux questions de Sèna, il pourrait répondre faux, et envoyer Sèna vers une autre machine que celle qu'elle croit joindre.

C'est là que [TLS](#/livre/tls) montre sa valeur. Un faux site ne peut pas présenter un certificat valide pour un nom qui n'est pas le sien. L'avertissement que Sèna a vu ce matin vient très probablement de là : une connexion chiffrée détournée, et un certificat qui ne collait pas. Cet avertissement, que tant de gens ont pris l'habitude de contourner, est souvent le seul signe visible d'une attaque de ce genre. Il ne faut **jamais** cliquer sur « continuer quand même » sur un réseau qu'on ne contrôle pas. Le [DNS chiffré et signé](#/livre/dns-securite) ferme le reste de la porte.

ii IPv6 a son équivalent : un faux routeur qui envoie des annonces (Router Advertisements) pour se faire passer pour la passerelle. Les switchs administrables ont une protection pour cela aussi, appelée RA Guard. Même si votre réseau « ne fait pas d'IPv6 », vos machines, elles, l'écoutent.

## Mentir sur ARP

Le faux serveur DHCP ne touche que les machines qui demandent une adresse pendant que l'intrus est là. Pour les autres, il existe un moyen plus direct, que vous avez déjà démonté au [niveau 3](#/livre/arp-icmp) : envoyer de fausses réponses ARP.

@labo calebasse vue=echelle node=sena titre="Deux sauts pour aller à côté"
sena: ping -c 3 10.20.0.10 => Sèna joint Dogbo, en apparence sans problème
sena: ip neigh => la carte que Sèna associe à chaque adresse
sena: traceroute -n -I 10.20.0.10 => le chemin jusqu'à une machine du même réseau

Le ping répond normalement. Pourtant `ip neigh` montre un problème que rien d'autre ne trahit : `10.20.0.10` (Dogbo) et `10.20.0.66` (l'inconnu) ont **la même adresse MAC**. Deux adresses IP sur une même carte, ça arrive (un serveur avec plusieurs adresses, par exemple). Mais pas quand l'une des deux est votre serveur de fichiers, que vous connaissez par cœur.

Toutes les deux secondes, l'inconnu envoie à Sèna un message ARP non sollicité : « 10.20.0.10, c'est moi, ee:3c:91:5b:07:d2 ». Le noyau de Sèna met son cache à jour, sans rien demander. Ses paquets pour Dogbo partent donc vers l'inconnu, qui les fait suivre.

Le `traceroute` le montre noir sur blanc : pour aller à Dogbo, qui est sur le même réseau, il y a **deux sauts au lieu d'un**. Le premier est l'inconnu, qui décrémente le TTL en relayant le paquet et se signale ainsi. Une machine voisine doit toujours être à un saut. Si elle est à deux, quelqu'un est au milieu.

Remarquez aussi ce que l'inconnu ne fait pas. Un Linux qui relaie un paquet vers le réseau d'où il vient envoie normalement une **redirection ICMP** à l'expéditeur (« passe directement par là, c'est plus court »). Cela suffirait à le trahir. Sur l'inconnu, ce réglage a été coupé (`net.ipv4.conf.all.send_redirects = 0`). Un intrus soigneux ne laisse pas son système parler à sa place.

## Bloquer sur le switch

Toutes ces attaques ont un point commun : elles passent par le switch. Et un switch administrable sait faire bien plus que commuter des trames. Ce qui suit est la configuration d'un switch Cisco, la plus répandue en entreprise ; les autres constructeurs (HPE Aruba, Juniper, Ubiquiti, Mikrotik…) ont les mêmes fonctions sous d'autres noms.

### Le DHCP snooping

L'idée tient en une phrase : **seules certaines prises ont le droit de répondre comme un serveur DHCP**. Toutes les prises sont considérées comme ordinaires (*untrusted*), sauf celles qu'on déclare de confiance, en général celle qui mène au vrai serveur. Une réponse DHCP (OFFER, ACK) qui arrive par une prise ordinaire est jetée.

Au passage, le switch lit les ACK qui passent et remplit une **table des liaisons** : telle carte a reçu telle adresse, sur telle prise, pour telle durée. Cette table servira à l'étape suivante.

@labo calebasse vue=reseau node=gbe titre="Le switch apprend à se méfier"
gbe: configure terminal => passer en mode configuration
gbe: ip dhcp snooping => allumer la fonction pour tout le switch…
gbe: ip dhcp snooping vlan 1 => … et l'appliquer au VLAN 1
gbe: interface Fa0/1 => la prise de Sota, le vrai serveur
gbe: ip dhcp snooping trust => elle seule pourra répondre aux demandes DHCP
gbe: end => revenir au mode normal
sena: sudo dhclient -v eth0 => Sèna redemande une adresse
sena: ip route => la passerelle, cette fois
gbe: show ip dhcp snooping binding => ce que le switch a noté au passage
gbe: show logging => et ce qu'il a jeté

Sèna reçoit cette fois une adresse de Sota (`10.20.0.100`), avec la bonne passerelle. Le journal du switch contient une ligne de ce genre :

```
%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT: DHCP_SNOOPING drop message on untrusted port, message type: DHCPOFFER, MAC sa: ee3c.915b.07d2
```

Elle a la forme de tous les messages d'un équipement Cisco : la fonction (`DHCP_SNOOPING`), une gravité de 0 à 7 (ici 5, une simple information) et un nom court, puis le texte. Les adresses MAC y sont écrites par groupes de quatre chiffres séparés de points.

Il faut les **deux** commandes générales. `ip dhcp snooping vlan 1` seul ne fait rien, `ip dhcp snooping` seul non plus. C'est un piège classique : on croit la protection active, `show ip dhcp snooping` dit le contraire.

!! [L'option 82] Sur un vrai Cisco, le snooping ajoute par défaut une information aux demandes DHCP qu'il voit passer (l'« option 82 », qui dit par quelle prise la demande est arrivée). Certains serveurs DHCP refusent alors de répondre, et plus personne n'obtient d'adresse. Si cela vous arrive juste après avoir activé le snooping, la commande `no ip dhcp snooping information option` est presque toujours la solution.

### L'inspection ARP

Le switch connaît maintenant le vrai couple « adresse IP, adresse MAC » de chaque machine qui a reçu son adresse par DHCP, et la prise où elle se trouve. Il peut donc vérifier chaque message ARP qui entre par une prise ordinaire : si l'expéditeur prétend être une adresse que la table ne lui attribue pas, le message est jeté. C'est l'**inspection ARP dynamique** (*Dynamic ARP Inspection*, DAI).

Restent les machines à adresse fixe, comme Sota et Dogbo : elles n'ont rien demandé au DHCP, donc la table ne les connaît pas. Leurs prises, qui sont dans le local technique, sont déclarées de confiance pour l'ARP.

@labo calebasse vue=reseau node=gbe titre="Vérifier chaque message ARP"
gbe: configure terminal => mode configuration
gbe: ip dhcp snooping => le snooping d'abord : sans lui, la table des liaisons reste vide
gbe: ip dhcp snooping vlan 1 => sur le VLAN 1
gbe: interface Fa0/1 => la prise de Sota…
gbe: ip dhcp snooping trust => … seul vrai serveur DHCP…
gbe: ip arp inspection trust => … et dont on ne vérifie pas l'ARP
gbe: interface Fa0/2 => la prise de Dogbo, adresse fixe
gbe: ip arp inspection trust => pas de vérification non plus
gbe: exit => revenir à la configuration générale
gbe: ip arp inspection vlan 1 => vérifier l'ARP de toutes les autres prises
gbe: end => fin
sena: sudo dhclient -v eth0 => Sèna obtient un bail que le switch voit passer
sena: sudo ip neigh flush all => Sèna oublie ce qu'on lui a fait croire
sena: ping -c 3 10.20.0.10 => elle reparle à Dogbo…
sena: ip neigh => … et retrouve sa vraie carte
gbe: show ip arp inspection => les messages vérifiés et ceux qui ont été jetés

L'ordre compte, et c'est le genre de chose qu'on apprend à ses dépens. Activez l'inspection ARP **avant** que les machines aient renouvelé leur bail, et la table est vide : le switch jette alors l'ARP de tout le monde, et le réseau entier s'arrête. Sur un réseau en service, on active le snooping, on attend que les baux se renouvellent (ou on les raccourcit la veille), on vérifie la table avec `show ip dhcp snooping binding`, et seulement ensuite on active l'inspection.

### La sécurité de port

Reste l'intrus lui-même, toujours branché. Le switch peut limiter une prise à certaines cartes réseau : c'est la **sécurité de port** (*port security*). Si une carte inconnue y parle, la prise est coupée, ou ses trames sont jetées, selon le réglage choisi.

L'imprimante a son adresse MAC sur une étiquette : `0080.773c.510a`. On la donne à la prise Fa0/7, et à elle seule.

@labo calebasse vue=reseau node=gbe titre="La prise de l'imprimante"
gbe: configure terminal => mode configuration
gbe: interface Fa0/7 => la prise du couloir
gbe: switchport port-security => refusé : la prise n'est pas encore déclarée « access »
gbe: switchport mode access => une prise pour une seule machine, pas un lien entre switchs
gbe: switchport port-security => cette fois, c'est accepté
gbe: switchport port-security mac-address 0080.773c.510a => l'imprimante, et personne d'autre
gbe: end => fin
sena: sleep 3 => laisser à l'inconnu le temps de se manifester
gbe: show port-security interface Fa0/7 => la prise et sa violation
gbe: show interfaces status => Fa0/7 est coupée
gbe: show logging => ce que le switch a écrit

À la première trame de l'inconnu, la prise passe en état **err-disabled** : elle est coupée, comme si le câble avait été arraché. Elle le restera jusqu'à ce qu'un administrateur la rallume (`shutdown`, puis `no shutdown`), une fois l'imprimante rebranchée.

Les trois réglages possibles en cas de violation :

| Réglage | Ce qui se passe | Quand le choisir |
|---|---|---|
| `shutdown` | la prise est coupée, il faut une intervention | par défaut ; une prise de couloir |
| `restrict` | les trames inconnues sont jetées et notées | un bureau où l'on préfère ne couper personne |
| `protect` | les trames inconnues sont jetées, sans rien noter | rarement : on perd la trace |

La sécurité de port a ses limites. Une adresse MAC se change en une commande : un intrus qui lit l'étiquette de l'imprimante peut la recopier. Elle protège contre l'erreur et contre le curieux pressé, pas contre quelqu'un de déterminé. Pour cela, il faut que la machine **prouve** qui elle est.

## Déni de service

La troisième question, la disponibilité, a ses propres attaques. Leur but n'est pas de lire ou de modifier, mais d'empêcher les autres de travailler.

**L'inondation de SYN.** Chaque SYN reçu oblige un serveur à garder une trace de la connexion à moitié ouverte, en attendant le dernier message de la poignée de main. Un attaquant qui envoie des milliers de SYN sans jamais terminer remplit cette file, et les vrais clients sont refusés. Linux se défend tout seul depuis longtemps grâce aux **cookies SYN** : quand la file déborde, il ne garde plus rien en mémoire et cache l'état de la connexion dans le numéro de séquence qu'il renvoie.

@labo calebasse vue=reseau node=dogbo titre="Les défenses du noyau"
dogbo: sysctl net.ipv4.tcp_syncookies net.ipv4.tcp_max_syn_backlog => les cookies SYN, et la taille de la file
dogbo: sysctl net.ipv4.conf.all.rp_filter => le contrôle des adresses source

**L'inondation de la table du switch.** Un switch mémorise quelques milliers d'adresses MAC. Envoyez-lui des trames avec des adresses inventées par dizaines de milliers, et sa table déborde : il ne sait plus où sont les machines et se met à tout recopier sur toutes les prises, comme un vieux hub. La sécurité de port, avec un maximum d'adresses par prise (`switchport port-security maximum 2`), arrête cela net.

**Le déni de service distribué (DDoS).** Des milliers de machines infectées, ou des serveurs mal configurés qu'on utilise comme amplificateurs, envoient tous ensemble vers la même cible. Là, aucune défense chez vous ne suffit : votre ligne est saturée **avant** que le moindre paquet n'atteigne votre pare-feu. C'est la file d'attente de la séance [Observer le réseau](#/livre/observer), en bien pire. La défense se fait en amont, chez l'opérateur ou chez un fournisseur spécialisé, qui absorbe le flot avec des capacités énormes et réparties sur toute la planète.

Votre part du travail est de ne pas servir d'arme aux autres :

- ne laissez aucun service qui répond à n'importe qui sur Internet par une réponse plus grosse que la question : résolveur DNS ouvert, vieux serveur NTP, memcached exposé ;
- sur un routeur de bordure, jetez les paquets qui sortent avec une adresse source qui n'est pas la vôtre. C'est le filtrage recommandé par le BCP 38. Le `rp_filter` du noyau Linux en fait une partie.

## Au-delà du switch

Le DHCP snooping, l'inspection ARP et la sécurité de port ferment les portes les plus connues. Les réseaux bien tenus vont plus loin, sur trois axes.

### Séparer

À la Calebasse, les portables des membres, le serveur de fichiers, l'imprimante et les caméras du hall sont tous sur le même réseau. Un seul intrus les voit tous. La **segmentation** consiste à les répartir dans des [VLAN](#/livre/vlan) différents, avec un [pare-feu](#/livre/parefeu) entre eux qui ne laisse passer que l'utile :

| VLAN | Qui | A le droit de joindre |
|---|---|---|
| 10 · membres | les portables | Internet, l'imprimante (port 9100), Dogbo (partage de fichiers) |
| 20 · serveurs | Dogbo | Internet pour ses mises à jour, rien d'autre |
| 30 · imprimantes | l'imprimante | personne ; elle ne fait que répondre |
| 40 · invités | le Wi-Fi des visiteurs | Internet seulement, et chaque appareil isolé des autres |

Un intrus branché dans le VLAN des invités ne voit plus que lui-même. Le balayage de Dogbo n'aurait rien trouvé.

### Exiger une preuve

**802.1X** fait pour une prise réseau ce qu'un badge fait pour une porte. Quand une machine se branche, la prise reste fermée : le switch ne laisse passer que les messages d'authentification. La machine présente une identité (un certificat, de préférence), le switch la transmet à un serveur d'authentification (RADIUS), et c'est lui qui décide d'ouvrir la prise, et même dans quel VLAN la placer.

| Rôle | Qui le joue ici |
|---|---|
| le demandeur | le portable, avec son certificat |
| l'authentificateur | le switch Gbégamey |
| le serveur d'authentification | un serveur RADIUS, FreeRADIUS par exemple |

Avec 802.1X, l'inconnu n'aurait jamais eu de réseau : pas de certificat, pas de prise. Les appareils incapables de s'authentifier, comme beaucoup d'imprimantes, sont reconnus à leur adresse MAC et rangés dans un VLAN à part, très fermé. C'est la même idée, en version entreprise, que le WPA3-Enterprise du Wi-Fi.

### Ne faire confiance à rien

Toute cette séance repose sur une observation : être branché sur le bon réseau ne prouve rien. Le modèle **zéro confiance** (*zero trust*) en tire la conclusion jusqu'au bout. Aucune machine n'est digne de confiance parce qu'elle est « à l'intérieur ». Chaque accès doit être authentifié et chiffré, comme s'il venait d'Internet :

- les sites internes sont en HTTPS, comme les sites publics ;
- on se connecte aux serveurs par [SSH](#/livre/ssh) avec des clés, jamais avec un mot de passe qui circule ;
- les accès sensibles passent par un tunnel par appareil, comme celui de la séance [VPN](#/livre/vpn) ;
- chaque appareil a sa propre identité, qu'on peut lui retirer le jour où il est perdu.

Sur un tel réseau, l'inconnu aurait pu mentir autant qu'il voulait sur ARP et DHCP : il n'aurait vu passer que du trafic chiffré, et n'aurait pu se connecter à rien.

ee Dans une entreprise, ce qui suit la découverte compte autant que la technique. On ne touche pas au portable inconnu : il appartient à quelqu'un, et il peut servir de preuve. On note les heures, on garde une copie des journaux (ceux du switch, de Dogbo, de Sota) sur une autre machine, et on prévient la personne responsable de la sécurité, ou la direction, en suivant la procédure prévue. Les journaux de tous les équipements sont d'ailleurs envoyés en permanence vers un serveur central, pour qu'un intrus qui efface les traces sur une machine ne puisse pas effacer les autres. Enfin, une fois l'incident clos, on se demande ce qui l'a rendu possible : ici, une prise ouverte dans un couloir où passe tout le monde.

cc Pour aller plus loin, quelques noms à chercher. **arpwatch** surveille les couples IP-MAC d'un réseau et envoie une alerte à chaque changement. **Suricata** et **Zeek** analysent le trafic en continu et reconnaissent les balayages, les faux serveurs et des milliers d'autres comportements. **IP Source Guard** complète le DHCP snooping en jetant les paquets IP dont l'adresse source ne correspond pas à la table des liaisons. **MACsec** (802.1AE) chiffre les trames entre une machine et son switch. Enfin, le jour où vous serez autorisé à tester un réseau, **nmap** est l'outil de référence pour voir ce qu'il expose, de l'intérieur comme de l'extérieur.

## À vous de jouer

L'inconnu est toujours là. Vous connaissez maintenant tous les gestes : à vous de les enchaîner, en vérifiant à chaque étape.

@tp attaques

## Ce qu'il faut retenir

- Ethernet, ARP et DHCP ne vérifient pas qui parle. Toute machine branchée sur une prise peut mentir.
- Un **balayage de ports** est du repérage. Il se voit dans les journaux du pare-feu : une source, beaucoup de ports, en peu de temps. On s'en protège en exposant moins.
- Pour retrouver une machine : adresse IP, puis adresse MAC (`ip neigh`), puis prise du switch (`show mac address-table`).
- Un **faux serveur DHCP** se trahit par une passerelle ou un DNS inattendus. Une **fausse réponse ARP**, par deux adresses IP qui partagent une carte, ou par un saut de trop pour joindre un voisin.
- Sur le switch : le **DHCP snooping** réserve les réponses DHCP aux prises de confiance et remplit une table des liaisons ; l'**inspection ARP** s'appuie sur cette table ; la **sécurité de port** limite les cartes admises sur une prise.
- La segmentation limite ce qu'un intrus peut voir, 802.1X l'empêche d'entrer, et le chiffrement partout (zéro confiance) rend ses mensonges inutiles.

## Projet

@quiz
? Le journal d'un serveur montre, en une seconde, des connexions refusées venant de la même adresse vers les ports 21, 23, 25, 110, 3306 et 3389. De quoi s'agit-il ?
- D'un serveur de messagerie mal configuré
+ D'un balayage de ports
- D'une panne de câble
= Une seule source, de nombreux ports différents, en très peu de temps : quelqu'un cherche ce qui est ouvert. C'est du repérage, souvent la première étape d'une attaque.
? Un port balayé ne renvoie rien du tout, ni SYN-ACK ni RST. Qu'en conclut celui qui balaie ?
- Que la machine est éteinte
- Que le port est ouvert, mais occupé
+ Qu'un pare-feu jette les demandes en silence
= Un port fermé répond par un RST. Le silence veut dire qu'un pare-feu a jeté la demande : le port est « filtré ».
? Sur un portable, ip neigh affiche la même adresse MAC pour 10.20.0.10 (le serveur) et pour 10.20.0.66, une machine inconnue. Que faut-il soupçonner ?
+ Une usurpation ARP : quelqu'un se fait passer pour le serveur
- Un conflit d'adresses IP sans gravité
- Un switch défectueux
= Deux adresses IP sur une même carte, dont celle d'un serveur connu : quelqu'un a envoyé de fausses réponses ARP pour recevoir à sa place ce qui est destiné au serveur.
? Vous activez ip arp inspection vlan 1 sur un réseau en service, avant tout le reste. Que risque-t-il de se passer ?
- Rien, l'inspection ne fait que surveiller
+ Le switch jette l'ARP de tout le monde, car sa table des liaisons est vide
- Seul l'intrus est bloqué
= L'inspection ARP vérifie les messages d'après la table remplie par le DHCP snooping. Sans snooping, ou avant que les baux soient renouvelés, cette table est vide, et plus personne ne peut parler.
? Pourquoi la sécurité de port, réglée sur l'adresse MAC d'une imprimante, ne suffit-elle pas contre un intrus décidé ?
- Parce qu'elle ne fonctionne qu'en Wi-Fi
+ Parce qu'une adresse MAC se change facilement, et peut être recopiée sur l'étiquette
- Parce que l'imprimante a plusieurs adresses MAC
= Une adresse MAC ne prouve rien : n'importe quel système permet de la modifier. Pour exiger une preuve d'identité, il faut 802.1X, avec un certificat.
? Une entreprise subit un déni de service distribué : sa ligne Internet est saturée. Pourquoi son propre pare-feu n'y peut-il rien ?
- Parce que les pare-feu ne connaissent pas l'UDP
+ Parce que la ligne est pleine avant que les paquets n'atteignent le pare-feu
- Parce que les paquets sont chiffrés
= Le pare-feu peut jeter des paquets, mais ils ont déjà occupé la ligne pour arriver jusqu'à lui. La défense doit se faire en amont, chez l'opérateur ou un fournisseur spécialisé.

@projet titre="Un intrus à la Calebasse" questions=6 tp=attaques

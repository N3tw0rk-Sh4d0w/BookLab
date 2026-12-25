# Glossaire

Les mots du réseau, en une ou deux phrases chacun. Chaque définition renvoie à la séance qui l'explique en détail, avec ses schémas et ses laboratoires.

**5G** · mobile
La cinquième génération de réseau mobile. Plus de débit et moins de latence que la 4G, et un cœur de réseau entièrement logiciel.

**Adresse IP** (adresse IPv4) · couche3
Le numéro qui identifie une interface sur un réseau IP, et qui permet de la joindre depuis un autre réseau. En IPv4, quatre nombres de 0 à 255, comme `192.168.1.20`.

**Adresse IPv6** · ipv6
Une adresse de 128 bits, écrite en groupes hexadécimaux séparés par des deux-points, comme `2001:db8::1`. Assez d'adresses pour ne plus jamais en manquer.

**Adresse MAC** · couche2
L'adresse d'une carte réseau sur son réseau local, sur 48 bits, écrite comme `3c:22:fb:7a:10:05`. Elle ne sert qu'entre voisins : elle ne traverse pas les routeurs.

**Adresse privée** · couche3
Une adresse réservée aux réseaux internes (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`). Elle n'est jamais routée sur Internet : pour sortir, il faut une traduction d'adresses.

**Agrégation de liens** (LACP) · boucles
Plusieurs câbles entre deux équipements, utilisés ensemble comme un seul lien plus large. Si l'un tombe, les autres continuent.

**AllowedIPs** · vpn
Dans WireGuard, la liste des adresses autorisées pour un pair. Elle sert deux fois : à filtrer ce qui entre par le tunnel, et à décider quels paquets y partent.

**Anycast** · cloud
La même adresse IP annoncée depuis plusieurs endroits du monde. Le routage mène chacun au site le plus proche. Les serveurs racine du DNS et les CDN en vivent.

**API** · automatiser
Une interface faite pour les programmes plutôt que pour les humains. On pilote un routeur ou un cloud en lui envoyant des requêtes, souvent en HTTPS avec du JSON.

**ARP** · arp-icmp
Le protocole qui trouve l'adresse MAC correspondant à une adresse IPv4 du même réseau. « Qui a 192.168.1.1 ? » crié à tous, et une seule réponse.

**Bail DHCP** · dhcp
La durée pendant laquelle une machine peut garder l'adresse que le serveur DHCP lui a prêtée. Elle le renouvelle avant la fin.

**BGP** · routage-dynamique
Le protocole par lequel les opérateurs s'annoncent les uns aux autres quels réseaux ils savent joindre. C'est lui qui tient Internet ensemble.

**Box** · maison
L'appareil fourni par l'opérateur. Il fait à la fois modem, routeur, switch, point d'accès Wi-Fi, serveur DHCP, relais DNS et traduction d'adresses.

**Broadcast** (diffusion) · couche2
Un message envoyé à toutes les machines du réseau local, vers l'adresse MAC `ff:ff:ff:ff:ff:ff`. ARP et DHCP s'en servent pour trouver quelqu'un qu'ils ne connaissent pas encore.

**Bufferbloat** · observer
Des files d'attente trop longues dans les routeurs et les box. Quand la ligne est pleine, chaque paquet attend son tour, et la latence grimpe pour tout le monde.

**Câble veth** · conteneurs
Une paire de cartes réseau virtuelles reliées comme les deux bouts d'un câble. Ce qui entre d'un côté sort de l'autre. C'est ainsi qu'un conteneur est branché à l'hôte.

**CDN** · cloud
Un réseau de serveurs de cache répartis dans le monde, qui gardent une copie des fichiers d'un site au plus près des visiteurs.

**Certificat** · tls
Un document qui lie une clé publique à un nom (`www.reseau.fr`), signé par une autorité de certification. Le navigateur le vérifie avant de faire confiance au site.

**CGNAT** · nat
Une traduction d'adresses faite par l'opérateur lui-même : plusieurs abonnés partagent une même adresse IPv4 publique. Courant sur les réseaux mobiles.

**CIDR** (notation /24) · couche3
La façon d'écrire un réseau avec le nombre de bits de sa partie réseau : `192.168.1.0/24` veut dire que les 24 premiers bits désignent le réseau.

**Clé publique, clé privée** · tls
Une paire de clés liées. Ce que l'une chiffre ou signe, seule l'autre le déchiffre ou le vérifie. La clé publique se distribue, la clé privée ne quitte jamais sa machine.

**Client** · application
Le programme qui prend l'initiative de la conversation : il se connecte à un serveur et lui demande quelque chose.

**Cloud** · cloud-bases
Des ressources informatiques louées en libre-service, par le réseau, mutualisées, élastiques et facturées à l'usage.

**Commutateur** (switch) · commutateur
L'équipement qui relie les machines d'un réseau local. Il apprend sur quelle prise se trouve chaque adresse MAC, et n'envoie chaque trame que là où elle doit aller.

**Conteneur** · conteneurs
Un programme isolé du reste du système par le noyau, avec son propre réseau, ses propres fichiers et ses propres processus, mais sans système d'exploitation à lui.

**Couche** · osi
Une étape du travail réseau, avec son rôle et ses protocoles. Chaque couche rend service à celle du dessus et s'appuie sur celle du dessous.

**Débit** · couche1
La quantité de données transmise par seconde, en bits par seconde (Mbit/s, Gbit/s). À ne pas confondre avec la latence.

**Déni de service** · attaques
Une attaque qui cherche à rendre un service indisponible, en le noyant sous les requêtes ou en épuisant ses ressources.

**DHCP** · dhcp
Le protocole qui donne automatiquement à une machine son adresse, son masque, sa passerelle et ses serveurs DNS quand elle arrive sur un réseau.

**DKIM, SPF, DMARC** · mail
Trois enregistrements DNS qui protègent un nom de domaine contre l'usurpation par courriel : qui a le droit d'envoyer, avec quelle signature, et que faire des messages suspects.

**DNS** · dns
L'annuaire d'Internet : il traduit un nom comme `www.reseau.fr` en adresse IP, en interrogeant une hiérarchie de serveurs, de la racine jusqu'au serveur du domaine.

**DNSSEC** · dns-securite
Des signatures ajoutées aux réponses DNS, pour qu'on puisse vérifier qu'elles viennent bien du propriétaire du domaine et n'ont pas été modifiées.

**DoH, DoT** · dns-securite
Le DNS chiffré, dans HTTPS (DoH) ou dans TLS (DoT). Personne sur le chemin ne peut plus lire les noms que vous demandez.

**Docker** · conteneurs
Un outil qui fabrique, lance et relie des conteneurs. Sous le capot, il utilise les espaces de noms, les câbles veth, un pont et des règles de traduction d'adresses.

**DSCP** · observer
Un champ de l'en-tête IP qui indique la priorité d'un paquet. Les routeurs qui pratiquent la qualité de service s'en servent pour faire passer la voix avant un téléchargement.

**Encapsulation** · osi
Chaque couche ajoute son propre en-tête aux données qu'elle reçoit, comme une enveloppe glissée dans une autre enveloppe. Le destinataire les ouvre dans l'ordre inverse.

**En-tête** · osi
Les informations ajoutées en tête des données par un protocole : adresses, numéros, longueur, somme de contrôle. Les équipements du chemin lisent les en-têtes, pas le contenu.

**Espace de noms réseau** (netns) · conteneurs
Une copie isolée de la pile réseau de Linux, avec ses propres cartes, adresses, routes et règles de pare-feu. La base de tous les conteneurs.

**Ethernet** · commutateur
La technologie des réseaux locaux filaires. Elle définit les câbles, les adresses MAC et le format des trames.

**Fibre optique** · couche1
Un fil de verre qui transporte la lumière. Elle porte des débits énormes sur des milliers de kilomètres, sans craindre les perturbations électriques.

**Gigue** · mobile
La variation de la latence d'un paquet à l'autre. Elle gêne surtout la voix et la vidéo en direct.

**Groupe de sécurité** · cloud
Le pare-feu d'une machine dans un cloud, appliqué par le fournisseur hors de la machine elle-même, sur sa prise virtuelle.

**HTTP** · web
Le protocole du Web : le navigateur envoie une requête (`GET /page`), le serveur répond avec un code (200, 404…), des en-têtes et le contenu.

**HTTP/3** · quic
La version de HTTP qui voyage sur QUIC, et donc sur UDP, au lieu de TCP.

**HTTPS** · tls
HTTP protégé par TLS : la conversation est chiffrée, et le navigateur vérifie l'identité du site grâce à son certificat.

**Hyperviseur** · cloud-bases
Le logiciel qui découpe un serveur physique en machines virtuelles, chacune avec ses processeurs, sa mémoire et ses cartes réseau.

**IaaS, PaaS, SaaS** · cloud-bases
Les trois grands niveaux de service du cloud : on loue des machines (IaaS), une plateforme où déposer son application (PaaS), ou un logiciel prêt à l'emploi (SaaS).

**ICMP** · arp-icmp
Le protocole des messages de service d'IP : réponses de ping, destination injoignable, durée de vie dépassée. C'est lui qui fait parler ping et traceroute.

**IMAP** · mail
Le protocole qui permet de lire son courrier resté sur le serveur, depuis plusieurs appareils à la fois.

**Interface** (carte réseau) · pratique
Le point de branchement d'une machine sur un réseau, physique (`eth0`, `wlan0`) ou virtuel (`wg0`, `lo`). Chaque interface a ses adresses.

**IPsec** · vpn
Une famille de protocoles qui chiffre et authentifie les paquets IP eux-mêmes. Très utilisée pour relier des sites d'entreprise.

**IXP** (point d'échange) · routage-dynamique
Un lieu où de nombreux opérateurs se branchent sur un même réseau pour échanger leur trafic directement, sans passer par un intermédiaire lointain.

**Kubernetes** · conteneurs
Un système qui fait tourner des conteneurs sur tout un groupe de machines, les redémarre s'ils tombent, et leur donne un réseau commun.

**Latence** · couche1
Le temps que met un paquet pour arriver, ou pour faire l'aller-retour. Elle dépend surtout de la distance et des files d'attente, pas du débit.

**Masque de sous-réseau** · couche3
Le nombre qui sépare, dans une adresse IP, la partie réseau de la partie machine : `255.255.255.0`, ou `/24` en notation CIDR.

**Mesh** (Wi-Fi maillé) · wifi
Plusieurs bornes Wi-Fi qui se relaient entre elles pour couvrir une grande maison ou un bureau, sous un seul nom de réseau.

**Métadonnées** (169.254.169.254) · cloud
L'adresse spéciale où une machine de cloud demande qui elle est : son nom, son adresse publique, ses clés.

**MTU** · vpn
La taille maximale d'un paquet sur un lien, 1 500 octets en Ethernet. Un tunnel ajoute ses propres en-têtes, et réduit donc la place disponible.

**Multicast** · couche2
Un message envoyé à un groupe de machines intéressées, plutôt qu'à une seule ou à toutes. IPv6 s'en sert à la place du broadcast.

**NAT** (traduction d'adresses) · nat
Le routeur remplace les adresses privées des paquets sortants par son adresse publique, et fait l'opération inverse pour les réponses.

**NDP** · arp-icmp
L'équivalent d'ARP en IPv6, porté par ICMPv6 : trouver ses voisins, ses routeurs, et vérifier qu'une adresse n'est pas déjà prise.

**nftables** · parefeu
L'outil actuel de Linux pour écrire les règles du pare-feu et de la traduction d'adresses, successeur d'iptables.

**Nom de domaine** · dns
Un nom lisible, comme `reseau.fr`, enregistré auprès d'un registre et rattaché à ses serveurs DNS.

**OSI** (modèle) · osi
Un découpage du travail réseau en sept couches, du câble jusqu'à l'application. Surtout utile pour se repérer et pour parler la même langue.

**OSPF** · routage-dynamique
Un protocole de routage d'entreprise : chaque routeur décrit ses liens aux autres, et chacun calcule le meilleur chemin vers chaque réseau.

**Paire torsadée** · couche1
Le câble réseau en cuivre habituel, avec ses huit fils torsadés deux par deux pour résister aux perturbations.

**Paquet** · routage
L'unité de données de la couche réseau : un en-tête IP, avec les adresses source et destination, suivi des données à transporter.

**Pare-feu** · parefeu
Un filtre qui décide, règle après règle, quels paquets ont le droit d'entrer, de sortir ou de traverser une machine.

**Pare-feu à états** · parefeu
Un pare-feu qui suit les connexions : une fois une conversation autorisée, il laisse passer ses réponses sans règle supplémentaire.

**Passerelle par défaut** · routage
Le routeur à qui une machine confie tout ce qui ne va pas sur son propre réseau. À la maison, c'est la box.

**Ping** · arp-icmp
L'outil qui envoie une demande d'écho ICMP et attend la réponse. Il dit si une machine répond, et en combien de temps.

**Point d'accès** (Wi-Fi) · wifi
L'équipement qui émet le réseau Wi-Fi et relie les appareils sans fil au réseau filaire.

**Poignée de main TCP** · couche4
Les trois messages (SYN, SYN-ACK, ACK) qui ouvrent une connexion TCP avant le premier octet utile.

**Pont** (bridge) · conteneurs
Un switch logiciel, dans le noyau Linux, qui relie plusieurs interfaces comme si elles étaient branchées sur le même réseau.

**Port** · couche4
Un numéro de 0 à 65 535 qui désigne un programme sur une machine. L'adresse IP mène à la machine, le port mène au bon programme : 443 pour HTTPS, 22 pour SSH.

**Protocole** · osi
Un ensemble de règles partagées : qui parle en premier, ce qu'on dit, dans quel format, et que faire en cas d'erreur.

**Proxy inverse** · web
Un serveur placé devant un ou plusieurs autres. Il reçoit les requêtes des visiteurs et les transmet au bon serveur, souvent en gérant le chiffrement au passage.

**QoS** (qualité de service) · observer
Traiter certains paquets en priorité, par exemple la voix avant les sauvegardes, en les classant puis en servant leurs files d'attente en premier.

**QUIC** · quic
Un protocole de transport moderne, construit sur UDP, qui chiffre tout et fusionne l'ouverture de connexion avec celle du chiffrement.

**Redirection de port** · nat
Une règle de la box qui envoie les connexions arrivant sur un port de son adresse publique vers une machine du réseau privé.

**Région, zone de disponibilité** · cloud-bases
Une région est un ensemble de centres de données dans une même zone géographique ; une zone est un de ces centres, avec son courant et son réseau à lui.

**Répartiteur de charge** · cloud
Un serveur qui distribue les visiteurs entre plusieurs serveurs identiques, et cesse d'envoyer du monde à ceux qui ne répondent plus.

**Résolveur** · dns
Le serveur DNS qui fait le travail de recherche pour vous : il interroge la racine, puis le domaine de premier niveau, puis le serveur du domaine, et garde les réponses en cache.

**Routage dynamique** · routage-dynamique
Des routeurs qui s'échangent automatiquement leurs routes, et qui trouvent un autre chemin quand un lien tombe.

**Routeur** · routage
L'équipement qui relie des réseaux différents et fait suivre chaque paquet vers le prochain saut, d'après sa table de routage.

**SD-WAN** · vpn
Des tunnels entre les sites d'une entreprise, sur plusieurs liens à la fois, avec un choix automatique du meilleur lien pour chaque type de trafic.

**Serverless** · cloud-bases
Un service de cloud où l'on dépose une simple fonction, lancée seulement quand un événement se produit. Il y a des serveurs, mais on ne les voit jamais.

**Serveur** · application
Le programme qui attend qu'on vienne lui parler, en écoutant sur un port. Par extension, la machine qui le fait tourner.

**SLAAC** · ipv6
La façon dont une machine IPv6 se fabrique elle-même une adresse, à partir du préfixe annoncé par le routeur, sans serveur DHCP.

**SMTP** · mail
Le protocole qui transporte le courrier électronique de serveur en serveur, jusqu'à la boîte du destinataire.

**Socket** · application
Pour un programme, la prise par laquelle il envoie et reçoit des données sur le réseau : une adresse, un port, un protocole.

**Sous-réseau** · decoupage
Une partie d'un réseau, découpée en allongeant le masque, pour séparer les services ou les étages et ne pas gaspiller d'adresses.

**Spanning tree** (STP) · boucles
Le protocole qui empêche les boucles entre switchs : il coupe logiquement les liens en trop, et les réactive si un lien actif tombe.

**SSH** · ssh
Le protocole d'accès à distance chiffré : un terminal sur une machine lointaine, des copies de fichiers, des tunnels.

**SSID** · wifi
Le nom d'un réseau Wi-Fi, celui que votre téléphone affiche dans la liste.

**Table de routage** · routage
La liste des réseaux qu'une machine sait joindre, et par où. Pour chaque paquet, la route au préfixe le plus long l'emporte.

**TCP** · couche4
Le transport fiable : connexion ouverte avant d'envoyer, accusés de réception, renvois en cas de perte, données remises dans l'ordre.

**tcpdump, Wireshark** · pratique
Des outils qui capturent les trames et les paquets qui passent par une interface, et les décodent couche par couche.

**TLS** · tls
Le protocole qui chiffre une conversation et vérifie l'identité du serveur. Le S de HTTPS.

**Trame** · commutateur
L'unité de données de la couche liaison : un en-tête Ethernet avec les adresses MAC, les données, et une somme de contrôle à la fin.

**Trunk** (802.1Q) · vlan
Un lien qui transporte plusieurs VLAN à la fois, chaque trame portant une étiquette avec le numéro de son VLAN.

**TTL** · arp-icmp
Dans un paquet IP, le nombre de routeurs qu'il peut encore traverser, diminué de un à chaque saut. Dans le DNS, la durée pendant laquelle une réponse peut rester en cache.

**Tunnel** · vpn
Un paquet transporté à l'intérieur d'un autre paquet, pour traverser un réseau comme s'il n'existait pas. Souvent chiffré.

**UDP** · couche4
Le transport minimal : un message envoyé, sans connexion, sans accusé de réception, sans renvoi. Rapide et simple, utilisé par le DNS, la voix, QUIC.

**Usurpation ARP** · attaques
Une machine qui répond aux questions ARP à la place d'une autre pour détourner son trafic. Les switchs administrables savent s'en protéger.

**VLAN** · vlan
Un réseau local virtuel : un même switch découpé en plusieurs réseaux séparés, comme s'il y avait plusieurs switchs.

**VPC** · cloud
Le réseau privé d'un client dans un cloud, avec ses plages d'adresses, ses sous-réseaux et ses routes, isolé de ceux des autres clients.

**VPN** · vpn
Un réseau privé prolongé à travers Internet par des tunnels chiffrés, pour un portable qui rejoint le bureau ou pour relier deux sites.

**Wi-Fi** · wifi
Le réseau local sans fil, par ondes radio, normalisé par l'IEEE sous le nom 802.11.

**WireGuard** · vpn
Un protocole de VPN moderne, simple et rapide, intégré à Linux, où chaque machine est reconnue à sa clé publique.

**WPA3** · wifi
La protection actuelle des réseaux Wi-Fi : chiffrement de chaque connexion et résistance aux attaques qui devinent le mot de passe hors ligne.

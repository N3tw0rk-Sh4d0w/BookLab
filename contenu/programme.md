# Le programme

Ce cours vous prend là où vous êtes, même à zéro, et vous emmène jusqu'à un très bon niveau : celui de quelqu'un qui conçoit, sécurise et dépanne un vrai réseau. Il est découpé en **niveaux**, et chaque niveau en **séances** courtes. Une séance, c'est une idée, expliquée, dessinée, puis pratiquée.

Comptez trois séances par semaine : en quatre mois, vous avez fait le tour. Chaque séance se termine par un petit projet vérifié automatiquement, et chaque niveau par un projet plus costaud qui reprend tout.

<!--
Format lu par outils/construire.py :
  ## Niveau N · Titre          un niveau ; la ligne « > … » qui suit le décrit
  ### Titre de la séance      une séance ; puis « id: … · durée: … », les objectifs en « - », « Pratique : … »
  « À construire : … »        note interne (ce qui manque au simulateur), jamais affichée
Une séance dont le fichier contenu/chapitres/id.md existe est publiée ; les autres sont annoncées « à venir ».
-->

## Niveau 0 · Premiers pas
> Aucun prérequis. Vous découvrez ce qu'est un réseau, d'où vient Internet, et vous apprivoisez le terminal.

### Bienvenue à bord
id: intro · durée: 20 min
- savoir comment ce cours fonctionne : séances, simulateur, projets
- lancer votre toute première commande réseau et la regarder voyager
Pratique : votre premier `ping`, vu de l'intérieur

### Le réseau de votre maison
id: maison · durée: 30 min
- reconnaître chaque appareil de votre réseau : box, Wi-Fi, téléphone, télé, objets connectés
- comprendre ce que fait vraiment la box (elle fait au moins cinq métiers)
- trouver l'adresse de votre machine, sous Linux comme sous Windows
Pratique : faire l'inventaire du réseau de la maison avec `ip a` et `ipconfig`

### D'ARPANET à votre poche
id: histoire · durée: 30 min
- raconter comment Internet est né, et pourquoi il ressemble à une toile
- savoir qui fait tourner Internet aujourd'hui : IETF, ICANN, registres, opérateurs, câbles sous-marins, points d'échange
Pratique : suivre le chemin d'un paquet vers l'autre bout du monde avec `traceroute`

### Parler en couches
id: osi · durée: 45 min
- comprendre ce qu'est un protocole
- ranger chaque chose dans sa couche : le modèle OSI et le modèle TCP/IP
- voir l'encapsulation : chaque couche ajoute son enveloppe
Pratique : regarder les enveloppes d'un vrai paquet, octet par octet

### Le terminal sans peur
id: terminal · durée: 40 min
- ouvrir un terminal sous Linux, macOS et Windows (PowerShell)
- lire une commande : programme, options, arguments ; s'aider de `man`, de Tab et de l'historique
- connaître les six commandes qui servent tous les jours : `ip`, `ping`, `ss`, `curl`, `dig`, `traceroute`
Pratique : une chasse au trésor dans le terminal
À construire : PowerShell (Get-NetIPConfiguration, Test-NetConnection, Resolve-DnsName)

## Niveau 1 · Le réseau local
> Tout ce qui se passe entre les appareils d'une même maison ou d'un même bureau : câbles, ondes, adresses MAC et switchs.

### Câbles, fibre et ondes
id: couche1 · durée: 60 min
- comprendre comment un 0 et un 1 voyagent dans un fil, une fibre ou dans l'air
- choisir un câble : catégories 5e à 8, débits de 1 à 10 Gbit/s, alimentation par le câble (PoE)
- savoir ce que sont la fibre jusqu'à la maison (FTTH) et le Wi-Fi, vus de la couche 1
- distinguer débit et latence
Pratique : un réseau sur un hub (l'ancêtre), puis le même sur un switch

### Le Wi-Fi d'aujourd'hui
id: wifi · durée: 60 min
- connaître les générations, du Wi-Fi 4 au Wi-Fi 7, et ce que chacune apporte
- comprendre les bandes 2,4, 5 et 6 GHz, les canaux et les interférences
- savoir comment un appareil se connecte et se protège : SSID, WPA2, WPA3
- comprendre les réseaux maillés (mesh) et le passage d'une borne à l'autre
Pratique : choisir les bons canaux dans un immeuble encombré
À construire : simulation radio (bornes, canaux, association, WPA3)

### Les adresses MAC
id: couche2 · durée: 45 min
- lire une adresse MAC et savoir qui l'a fabriquée
- distinguer envoi à un seul, à un groupe, et à tout le monde (unicast, multicast, broadcast)
- comprendre pourquoi votre téléphone change d'adresse MAC à chaque réseau Wi-Fi
Pratique : retrouver et changer l'adresse MAC d'une machine

### La trame Ethernet et le switch
id: commutateur · durée: 60 min
- lire une trame Ethernet champ par champ
- comprendre comment un switch apprend qui est branché où, et pourquoi il est si rapide
Pratique : regarder un switch remplir sa table, trame après trame

### Les VLAN
id: vlan · durée: 45 min
- couper un switch en plusieurs réseaux isolés
- comprendre l'étiquette 802.1Q, les ports d'accès et les liens « trunk »
- séparer les invités et les objets connectés du reste de la maison
Pratique : deux VLAN sur deux switchs, reliés par un seul câble

### Boucles et spanning tree
id: boucles · durée: 45 min
- comprendre la tempête de broadcast, et pourquoi une boucle peut tuer un réseau
- savoir comment le spanning tree (STP, RSTP) coupe les boucles tout seul
- regrouper deux câbles en un lien plus rapide (agrégation, LACP)
Pratique : créer une boucle, regarder le réseau s'effondrer, puis la réparer

### Atelier : la couche 2 sur votre machine
id: pratique · durée: 60 min
- voir et régler sa carte réseau sous Linux (`ip link`) et sous Windows
- écouter les trames qui passent (`tcpdump -e`)
- écrire une trame à la main
Pratique : du hub au switch, et les exercices de fin de niveau
Projet du niveau : le réseau d'une colocation, câblé, en Wi-Fi et séparé en VLAN

## Niveau 2 · D'un réseau à l'autre
> L'adresse IP, en version 4 et en version 6, le découpage des réseaux, et le routage qui fait tenir Internet.

### Les adresses IPv4
id: couche3 · durée: 60 min
- lire une adresse IPv4 et son masque, en notation classique et en notation CIDR (/24)
- savoir si deux machines sont sur le même réseau
- connaître les adresses privées, publiques et spéciales, y compris celles des opérateurs (CGNAT)
Pratique : calculer des plages d'adresses avec le décodeur

### Découper un réseau
id: decoupage · durée: 75 min
- découper une plage d'adresses en sous-réseaux de tailles différentes, sans chevauchement
- maîtriser une méthode rapide de tête
Pratique : un plan d'adressage pour une entreprise, et des exercices à l'infini

### IPv6 pour de vrai
id: ipv6 · durée: 75 min
- lire et abréger une adresse IPv6
- connaître les types d'adresses : globale, locale au lien, locale unique (ULA)
- comprendre comment une machine se donne une adresse toute seule (SLAAC) et pourquoi elle en change
- savoir où en est IPv6 en 2026, et comment il cohabite avec IPv4 (double pile)
Pratique : monter un réseau IPv6 et le faire parler

### Le routage
id: routage · durée: 75 min
- lire une table de routage, et trouver la route choisie (le préfixe le plus long gagne)
- comprendre le rôle de la passerelle par défaut
- ajouter des routes statiques avec `ip route`
Pratique : relier deux réseaux, puis quatre

### ARP, NDP et ICMP
id: arp-icmp · durée: 60 min
- comprendre comment on passe d'une adresse IP à une adresse MAC (ARP en IPv4, NDP en IPv6)
- lire les messages d'erreur du réseau : ICMP
- utiliser `ping`, `traceroute` et `mtr` pour comprendre un chemin
Pratique : écouter le voisin, puis faire mourir des paquets exprès

### Le routage dynamique
id: routage-dynamique · durée: 60 min
- comprendre pourquoi les grands réseaux ne se configurent pas à la main
- connaître OSPF, qui trouve le meilleur chemin dans un réseau
- comprendre BGP, qui relie les 75 000 réseaux d'Internet, et ce qui arrive quand il se trompe
Pratique : un routeur tombe, le réseau trouve un autre chemin
À construire : OSPF et BGP simplifiés dans le simulateur
Projet du niveau : relier trois sites en IPv4 et en IPv6

## Niveau 3 · Transport et applications
> Comment plusieurs applications partagent la même adresse, comment TCP, UDP et QUIC transportent les données, et comment une box partage sa connexion.

### Clients, serveurs et sockets
id: application · durée: 40 min
- comprendre le rôle d'un client et d'un serveur
- voir quels programmes écoutent sur une machine (`ss -tlnp`)
Pratique : se connecter à un serveur de deux façons différentes

### Ports, UDP et TCP
id: couche4 · durée: 75 min
- comprendre les ports, et pourquoi il en faut deux par conversation
- comparer UDP (rapide, sans garantie) et TCP (fiable)
- suivre une connexion TCP complète : poignée de main, données, acquittements, fermeture
- savoir comment TCP évite d'engorger le réseau (contrôle de congestion)
Pratique : une connexion TCP, de SYN à FIN

### QUIC et HTTP/3
id: quic · durée: 45 min
- comprendre ce qui ralentit TCP et TLS au démarrage
- découvrir QUIC, le transport du Web moderne, construit sur UDP
- savoir pourquoi une visio continue quand votre téléphone passe du Wi-Fi à la 5G
Pratique : comparer le chargement d'une page en HTTP/2 et en HTTP/3
À construire : QUIC et HTTP/3 dans le simulateur (curl --http3)

### NAT, CGNAT et ouverture de ports
id: nat · durée: 60 min
- comprendre comment une seule adresse publique sert toute une maison
- ouvrir un port vers une machine (redirection), et savoir quand ça ne marche pas (CGNAT)
- comprendre pourquoi IPv6 n'a pas besoin de NAT, et ce qui protège alors la maison
Pratique : une box sans NAT, puis avec, puis un serveur rendu joignable

### Le grand voyage
id: recap · durée: 90 min
- suivre une requête Web de la touche Entrée jusqu'à l'affichage, couche par couche
- appliquer une méthode de dépannage
Pratique : le grand voyage, puis cinq pannes à réparer
Projet du niveau : rendre un service accessible depuis Internet

## Niveau 4 · Les services d'Internet
> Les services sans lesquels rien ne fonctionne : adresses automatiques, noms de domaine, Web, chiffrement, accès à distance et courrier.

### DHCP
id: dhcp · durée: 45 min
- comprendre les quatre messages qui donnent une adresse à une machine
- mettre en place un serveur DHCP, et un relais entre deux réseaux
- savoir comment IPv6 fait autrement (SLAAC, DHCPv6)
Pratique : votre propre serveur DHCP

### DNS
id: dns · durée: 75 min
- comprendre l'arbre des noms de domaine et la résolution, de la racine à la réponse
- lire les enregistrements : A, AAAA, CNAME, MX, NS, TXT
- comprendre le cache et le TTL
- héberger sa propre zone
Pratique : devenir maître de reseau.fr

### DNS chiffré et signé
id: dns-securite · durée: 45 min
- comprendre pourquoi le DNS classique est bavard et falsifiable
- connaître DNS over HTTPS et DNS over TLS, et ce qu'ils changent
- comprendre DNSSEC : la chaîne de signatures depuis la racine
Pratique : voir une réponse DNS falsifiée, puis la même protégée
À construire : DoH, DoT et DNSSEC dans le simulateur

### Le Web et HTTP
id: web · durée: 75 min
- lire une requête et une réponse HTTP : méthodes, codes, en-têtes, cookies
- connaître HTTP/1.1, HTTP/2 et HTTP/3
- installer un serveur Web, plusieurs sites sur une même adresse, et un proxy inverse
Pratique : deux sites sur un seul serveur, puis une application derrière un proxy inverse

### TLS et les certificats
id: tls · durée: 60 min
- comprendre le chiffrement, la signature et la poignée de main TLS 1.3
- lire un certificat et sa chaîne de confiance
- obtenir un certificat gratuit et automatique (Let's Encrypt, ACME)
Pratique : passer un site en HTTPS, et lire ce que voit un espion avant et après

### SSH, l'accès à distance
id: ssh · durée: 45 min
- se connecter à une machine à distance et vérifier qui elle est
- se connecter par clé (ed25519) plutôt que par mot de passe
- faire passer une connexion dans un tunnel
Pratique : administrer un serveur sans jamais le toucher

### Le courrier électronique
id: mail · durée: 45 min
- suivre un e-mail de l'expéditeur au destinataire : SMTP, IMAP, MX
- comprendre comment on lutte contre l'usurpation : SPF, DKIM, DMARC
Pratique : lire les en-têtes d'un vrai message et repérer un faux
Projet du niveau : héberger reseau.fr en entier (DNS, Web en HTTPS, courrier)

## Niveau 5 · Sécuriser et dépanner
> Protéger un réseau, le relier à distance en sécurité, l'observer et le réparer avec méthode.

### Les pare-feu
id: parefeu · durée: 60 min
- comprendre le filtrage avec état
- écrire des règles avec nftables (et lire les anciennes règles iptables)
- appliquer une politique « tout fermé sauf… »
Pratique : protéger un serveur sans le rendre injoignable

### Les VPN
id: vpn · durée: 60 min
- comprendre ce qu'est un tunnel chiffré
- monter un VPN WireGuard entre deux sites
- connaître IPsec et les réseaux maillés privés
Pratique : relier le portable d'Edem au réseau privé de l'hébergeur, à travers le pare-feu

### Observer le réseau
id: observer · durée: 60 min
- capturer et filtrer le trafic avec tcpdump et Wireshark
- mesurer un chemin (`mtr`) et un débit (`iperf3`)
- lire les journaux d'un service
Pratique : trouver qui consomme toute la bande passante

### Attaques et défenses
id: attaques · durée: 60 min
- reconnaître les attaques classiques : usurpation ARP, faux serveur DHCP, falsification DNS, scan de ports, déni de service
- connaître les défenses : segmentation, 802.1X, protections des switchs, « zéro confiance »
Pratique : observer une attaque dans le simulateur, la repérer, puis la bloquer

### La méthode de dépannage
id: depannage · durée: 60 min
- dépanner couche par couche, sans paniquer
- utiliser la bonne commande à chaque étape
Pratique : dix pannes réelles, de la plus simple à la plus vicieuse
Projet du niveau : sécuriser le réseau d'une petite entreprise

## Niveau 6 · Les réseaux d'aujourd'hui
> Conteneurs, cloud, mobiles, automatisation et programmation : ce que vous croiserez dans un métier du réseau en 2026.

### Les réseaux des conteneurs
id: conteneurs · durée: 60 min
- comprendre les espaces de noms réseau et les câbles virtuels (veth)
- voir comment Docker relie ses conteneurs entre eux et à l'extérieur
- avoir une idée du réseau dans Kubernetes
Pratique : deux conteneurs, un pont, une porte vers l'extérieur
À construire : namespaces et bridge Linux dans le simulateur

### Le cloud, l'essentiel
id: cloud-bases · durée: 45 min
- savoir ce qu'on loue vraiment : IaaS, PaaS, SaaS et serverless, et qui répond de quoi
- choisir une région en mesurant, et lire une facture de cloud sans oublier le trafic sortant
- connaître les façons de relier une entreprise à son cloud
Pratique : mesurer cinq hébergements depuis Cotonou, puis rejoindre le réseau privé d'un cloud par WireGuard

### Le réseau dans le cloud
id: cloud · durée: 60 min
- comprendre les réseaux privés virtuels du cloud (VPC), leurs sous-réseaux et leurs groupes de sécurité
- connaître la répartition de charge, les CDN et l'anycast
Pratique : déployer une application sur deux zones derrière un répartiteur

### Mobiles et satellites
id: mobile · durée: 45 min
- comprendre comment fonctionnent la 4G et la 5G, et l'eSIM
- savoir ce que change un réseau de satellites en orbite basse
Pratique : comparer la latence d'une fibre, de la 5G et d'un satellite

### Automatiser le réseau
id: automatiser · durée: 60 min
- décrire un réseau dans des fichiers plutôt qu'à la main
- configurer plusieurs machines d'un coup, et piloter un équipement par son API
Pratique : déployer la même configuration sur dix machines

### Programmer le réseau
id: programmer · durée: 75 min
- écrire un client et un serveur avec les sockets, en Python
- fabriquer et décoder un paquet à la main
Pratique : votre propre petit serveur de discussion

### Projet final : le réseau d'une PME
id: projet-final · durée: 3 h
- concevoir un réseau complet, de la feuille blanche à la mise en service
- plan d'adressage IPv4 et IPv6, VLAN, routage, DHCP, DNS, Web en HTTPS, VPN, pare-feu, supervision
Pratique : le grand projet, vérifié étape par étape

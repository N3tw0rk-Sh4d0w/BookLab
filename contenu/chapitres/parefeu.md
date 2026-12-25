# Les pare-feu

résumé: Un serveur exposé à Internet reçoit des visites qu'il n'a pas demandées. Le pare-feu du noyau trie les paquets avant qu'ils n'atteignent les programmes : comment il se souvient des conversations, comment écrire ses règles avec nftables, et comment fermer la porte sans rester soi-même dehors.

Dans la séance sur SSH, Edem a loué **Savalou**, un petit serveur chez un hébergeur, et il a vu défiler dans le journal des dizaines de tentatives venues de machines inconnues. Depuis, Savalou n'accepte plus que les clés : le bruit continue, mais il ne mène plus nulle part.

Reste une question que la séance avait laissée de côté. Pourquoi n'importe qui, n'importe où, peut-il seulement frapper au port 22 de Savalou ? Edem est le seul à s'y connecter, et toujours depuis chez lui. Le site Web, lui, doit rester ouvert à tous. Entre les deux, il faut quelqu'un pour trier, avant même que sshd ou Apache ne voient passer quoi que ce soit. C'est le travail du **pare-feu**.

!! [Avant de commencer] Cette séance s'appuie sur [la couche transport](#/livre/couche4) (les ports, l'ouverture d'une connexion TCP), sur [le NAT](#/livre/nat), qui a présenté conntrack et iptables, et sur [SSH](#/livre/ssh), dont elle reprend le serveur.

## Ce que voit un pare-feu

Le mot vient du bâtiment : un mur coupe-feu empêche un incendie de passer d'une pièce à l'autre. En réseau, il désigne tout ce qui décide, paquet par paquet, de ce qui a le droit de passer.

Sous Linux, ce tri est fait par le noyau lui-même, au moment où un paquet arrive sur une carte ou s'apprête à en repartir. Le pare-feu ne lit pas le contenu des messages. Il regarde les en-têtes : la carte d'arrivée, les adresses IP de départ et d'arrivée, le protocole, les ports. Avec ces quelques informations, il prend l'une de trois décisions :

- **accepter** : le paquet continue sa route, vers le programme qui l'attend ou vers la carte de sortie ;
- **jeter** (*drop*) : le paquet disparaît sans un mot, et l'expéditeur attend une réponse qui ne viendra pas ;
- **refuser** (*reject*) : le paquet est jeté, et le noyau prévient l'expéditeur, avec un message ICMP ou un segment TCP RST. L'autre côté abandonne tout de suite.

Ces décisions sont rangées dans des **règles**, et les règles dans des **chaînes**. Une chaîne se lit de haut en bas : la **première** règle qui correspond au paquet décide. Si aucune ne correspond, c'est la **politique** de la chaîne qui s'applique, par défaut *accept*.

Un pare-feu sérieux renverse ce défaut. Sa politique est *drop*, et il n'accepte que ce qu'on a explicitement décidé d'ouvrir. C'est le principe du « tout fermé, sauf… » : on ne cherche pas à prévoir tous les dangers, on dresse la liste courte de ce qui est permis.

### Un pare-feu qui se souvient

Fermer tout ce qui arrive pose un problème immédiat. Quand Savalou demande à Kétou, le résolveur DNS, l'adresse d'un nom, la réponse revient d'Internet vers un port choisi au hasard, 41873 par exemple. Aucune règle ne peut ouvrir à l'avance un port qu'on ne connaît pas. Faut-il ouvrir tous les ports au-dessus de 1024 ? C'est ce qu'on faisait dans les années 1990, et c'était une passoire.

La solution s'appelle le **suivi des connexions**. Le noyau garde en mémoire chaque conversation qui passe par lui : qui a parlé à qui, sur quels ports, et où en est l'échange. Vous avez déjà rencontré cette mémoire dans la séance sur le NAT, sous le nom de **conntrack**. Le pare-feu s'en sert pour classer chaque paquet dans un **état** :

| État | Ce que c'est |
| new | le premier paquet d'une conversation que le noyau ne connaît pas encore |
| established | la suite d'une conversation déjà acceptée, dans un sens ou dans l'autre |
| related | un paquet lié à une conversation connue, sans en faire partie : un message d'erreur ICMP qui la concerne, par exemple |
| invalid | un paquet que le suivi ne sait rattacher à rien (un accusé de réception pour une connexion qui n'existe pas) |

Avec ces états, une seule règle suffit pour toutes les réponses : « ce qui est *established* ou *related* passe ». La réponse de Kétou passe parce que la question est partie de Savalou. Un paquet qui arrive de nulle part sur le port 41873, lui, est *new*, et la politique le jette. On parle de pare-feu **avec état** (*stateful*). L'idée a été popularisée au milieu des années 1990 par des pare-feu commerciaux, et c'est aujourd'hui la norme partout, de la box au cloud.

L'animation fait passer cinq paquets dans la chaîne d'entrée de Savalou, telle qu'Edem va l'écrire tout à l'heure. Regardez-les descendre la liste. Puis rejouez-la « sans » la ligne *established* : un seul paquet change de sort, et c'est celui qu'on attendait le moins.

@anim parefeu

## Savalou, porte ouverte

Commençons par regarder Savalou tel qu'il est. Pour jouer le rôle d'Internet, la carte compte une nouvelle machine, l'**Inconnu**, quelque part sur un autre réseau. Elle n'a rien de particulier, et c'est bien le problème : n'importe quelle machine du monde peut faire la même chose.

@labo parefeu vue=reseau node=robot titre="Ce que l'Inconnu peut atteindre"
robot: nc -z -v -w 3 savalou.reseau.fr 22 => le port 22 répond à la première machine venue
robot: nc -z -v -w 3 savalou.reseau.fr 80 => le site aussi, et cette fois c'est voulu
savalou: ss -tln => ce qui écoute sur Savalou, et sur quelle adresse
savalou: nft list ruleset => aucune règle : rien ne trie

`ss -tln` montre trois programmes en écoute. Apache sur le port 80, sshd sur le 22, tous les deux sur `0.0.0.0`, c'est-à-dire sur toutes les adresses de la machine. Et l'application du marché sur `127.0.0.1:8000` : elle n'accepte que les connexions venues de Savalou lui-même. Celle-là est déjà protégée, par la façon dont elle a été lancée. Le pare-feu s'occupera des deux autres.

`nft list ruleset` n'affiche rien du tout. Le noyau n'a aucune règle : tout ce qui arrive est remis aux programmes.

ii [nft, iptables : lequel ?] Linux en est à sa quatrième génération d'outils de pare-feu : ipfwadm, puis ipchains en 1999, puis iptables en 2001, et enfin **nftables**, entré dans le noyau en 2014. nftables est le système par défaut de Debian depuis 2019, et de toutes les distributions courantes aujourd'hui. La commande `iptables` existe toujours, parce que des milliers de scripts et de tutoriels l'utilisent. Mais sur une Debian 13, ce n'est plus qu'une façade : elle traduit ses règles et les écrit dans nftables.

Le laboratoire qui suit le montre. Une règle écrite avec l'ancienne commande apparaît aussitôt dans `nft list ruleset`, avec un avertissement.

@labo parefeu vue=coupe node=savalou titre="Une règle iptables, vue par nft"
savalou: iptables -A INPUT -p tcp --dport 3306 -j DROP => la vieille syntaxe : jeter ce qui vise le port 3306
savalou: iptables -L INPUT -n => iptables la relit à sa façon
savalou: nft list ruleset => et nft la montre telle qu'elle est vraiment rangée
savalou: iptables -D INPUT 1 => on l'efface : la suite se fait en nftables

Mélanger les deux sur une même machine marche, mais embrouille tout le monde, vous le premier. Choisissez l'un des deux et tenez-vous-y. Pour une installation neuve, c'est nftables.

## Tables, chaînes et crochets

nftables range tout en trois niveaux.

- Une **table** est un classeur. Elle porte une **famille**, qui dit quels paquets elle voit : `ip` pour IPv4, `ip6` pour IPv6, et surtout `inet`, qui voit les deux. Avec `inet`, une seule série de règles protège Savalou en IPv4 et en IPv6, ce qui évite d'oublier l'un des deux.
- Une **chaîne** est une liste de règles. Pour qu'elle voie passer des paquets, il faut l'accrocher à un endroit précis du trajet dans le noyau : un **crochet** (*hook*).
- Une **règle** associe des critères (« venant de… », « vers le port… ») à une décision.

Les crochets correspondent aux moments du trajet d'un paquet :

| Crochet | Quels paquets | Usage habituel |
| prerouting | tous ceux qui arrivent, avant le choix de la route | changer la destination (DNAT) |
| input | ceux qui sont destinés à la machine elle-même | protéger un serveur |
| forward | ceux qu'elle relaie d'une carte à l'autre | protéger un réseau derrière un routeur |
| output | ceux qu'elle émet elle-même | limiter ce qu'un serveur a le droit d'envoyer |
| postrouting | tous ceux qui partent, une fois la route choisie | changer la source (SNAT, masquerade) |

Pour Savalou, c'est le crochet **input** qui compte. Contrairement à iptables, nftables ne crée rien d'office : pas de table, pas de chaîne. On écrit soi-même ce dont on a besoin, et les noms sont libres. Une chaîne qui s'appelle `input` ne filtre rien tant qu'elle n'est pas accrochée à `hook input`.

## Fermer la porte… et rester dehors

Voici l'erreur que tout administrateur commet au moins une fois. Edem est pressé : il crée la chaîne d'entrée et lui donne tout de suite la politique *drop*, en se disant qu'il ajoutera les ouvertures ensuite.

@labo parefeu vue=echelle node=edem titre="Trop vite"
savalou: nft add table inet filter => un classeur pour IPv4 et IPv6
savalou: nft add chain inet filter input '{ type filter hook input priority filter; policy drop; }' => une chaîne accrochée à input, politique drop, et aucune règle
edem: ssh -o ConnectTimeout=5 admin@savalou.reseau.fr hostname => Edem ne passe plus
savalou: dig +short www.reseau.fr => et Savalou ne sait même plus résoudre un nom
savalou: nft flush ruleset => depuis la console de l'hébergeur : on efface tout

La chaîne est vide, donc tout tombe sur la politique, et la politique jette. La connexion SSH d'Edem n'aboutit pas. S'il avait été connecté au moment de taper la commande, sa session se serait figée net : même les paquets d'une connexion déjà ouverte sont jetés, puisque aucune règle ne dit de les garder.

Remarquez aussi le `dig`. Savalou envoie sa question, Kétou répond, et la réponse est jetée à l'arrivée. Un serveur sans DNS ne peut plus faire ses mises à jour, ni envoyer de courrier, ni vérifier un certificat. C'est exactement la situation de l'animation, quand vous avez retiré la ligne *established*.

Ici, Edem s'en sort grâce à la **console** de l'hébergeur, un terminal ouvert directement sur la machine, sans passer par le réseau. Tous les hébergeurs en proposent une, mais pas toujours dans de bonnes conditions, et sur une machine physique dans une salle lointaine, il faut parfois qu'un technicien se déplace. Quelques habitudes évitent d'en arriver là :

- écrire les ouvertures **avant** de passer la politique à *drop* ;
- garder une session SSH ouverte pendant les essais, et en tester une seconde avant de fermer la première ;
- vérifier un fichier de règles avec `nft -c` avant de le charger (nous y viendrons) ;
- pour les changements risqués à distance, programmer un retour en arrière automatique dans cinq minutes, et l'annuler une fois qu'on a vérifié que tout répond.

## Dans le bon ordre

Recommençons, posément. La politique reste sur *accept* le temps d'écrire les règles, et l'ordre des règles suit une logique simple : d'abord ce qui concerne le plus de paquets, ensuite les cas particuliers.

@labo parefeu vue=coupe node=savalou titre="Le pare-feu de Savalou, règle par règle"
savalou: nft add table inet filter => le classeur
savalou: nft add chain inet filter input '{ type filter hook input priority filter; policy accept; }' => la chaîne, encore ouverte
savalou: nft add rule inet filter input ct state established,related accept => 1. les réponses et les suites
savalou: nft add rule inet filter input iif lo accept => 2. la machine qui se parle à elle-même
savalou: nft add rule inet filter input tcp dport { 80, 443 } accept => 3. le site, pour tout le monde
savalou: nft add rule inet filter input ip saddr 82.238.22.47 tcp dport 22 accept => 4. SSH, pour la seule adresse d'Edem
savalou: nft add chain inet filter input '{ policy drop; }' => 5. seulement maintenant, on ferme le reste
edem: ssh admin@savalou.reseau.fr hostname => Edem entre
robot: nc -z -v -w 3 savalou.reseau.fr 22 => l'Inconnu attend pour rien
savalou: dig +short www.reseau.fr => le DNS marche : la réponse est « established »
savalou: nft -a list chain inet filter input => la chaîne, avec les numéros de règles
savalou: conntrack -L => la mémoire sur laquelle s'appuie la règle 1

Reprenons les choix un par un.

1. La règle des états vient en tête parce que c'est elle qui sert le plus. Presque tous les paquets qui arrivent sur un serveur appartiennent à une conversation déjà acceptée. Les placer en premier, c'est leur éviter de descendre toute la liste.
2. `lo` est la carte de bouclage. Beaucoup de programmes se parlent par 127.0.0.1, comme Apache et l'application du marché. Bloquer `lo` casse des choses d'une façon très difficile à comprendre.
3. Le site est ouvert à tous : c'est sa raison d'être.
4. SSH n'est ouvert qu'à `82.238.22.47`. Ce n'est pas l'adresse du portable d'Edem, qui est privée, mais celle de sa box : c'est sous elle que toute la maison sort sur Internet, grâce au NAT.
5. Tout le reste tombe sur la politique *drop*.

Dans la dernière sortie, `conntrack -L` montre la ligne de la connexion SSH d'Edem et celle de la question DNS de Savalou. Celle de l'Inconnu n'y est pas : un paquet jeté par le pare-feu ne laisse rien dans la mémoire des connexions.

`nft -a` affiche le numéro de chaque règle, son **handle**. C'est lui qui sert à retirer une règle précise : `nft delete rule inet filter input handle 7`. Pour en placer une ailleurs qu'à la fin, `nft insert rule` la met en tête, et `position 7` la place juste avant (avec *insert*) ou juste après (avec *add*) la règle n° 7.

### Jeter ou refuser ?

Face à l'Inconnu, Savalou se tait. `nc` attend trois secondes et abandonne sur « Connection timed out ». Avec `reject`, il aurait reçu tout de suite un refus, comme si personne n'écoutait sur le port.

Le silence a un petit avantage : un robot qui balaie Internet perd du temps à attendre, et ne sait même pas si la machine existe. Il a un vrai inconvénient : quand c'est vous qui cherchez pourquoi quelque chose ne marche pas, un délai d'attente ne dit rien, alors qu'un refus dit « quelqu'un a décidé de ne pas vous répondre ». L'usage courant : *drop* face à Internet, *reject* à l'intérieur d'un réseau qu'on administre, où les collègues méritent une réponse rapide.

!! [Ne jetez pas tout l'ICMP] On voit encore des pare-feu qui bloquent tout le protocole ICMP, « par sécurité ». C'est une erreur. ICMP transporte les messages d'erreur du réseau, et certains sont indispensables : quand un paquet est trop gros pour un lien, c'est un message ICMP qui demande à l'expéditeur de réduire la taille. Sans lui, certaines connexions se figent mystérieusement au milieu d'un transfert. La règle *related* laisse passer les erreurs qui concernent une connexion connue. Le ping (*echo-request*) peut être limité. Et en IPv6, les messages de voisinage (*nd-…*) sont aussi vitaux que l'ARP en IPv4.

## Un fichier, vérifié avant d'être chargé

Les règles tapées à la main vivent dans le noyau, et seulement là. Au prochain redémarrage de Savalou, elles auront disparu. La bonne méthode consiste à tout écrire dans un fichier, que le service **nftables** chargera à chaque démarrage : `/etc/nftables.conf`.

Edem a préparé le sien dans la console, sous le nom `parefeu.nft`. Il reprend les règles du laboratoire précédent et en ajoute quelques-unes. Avant de le mettre en service, il le fait relire par nft avec l'option `-c` (*check*) : nft lit tout, vérifie tout, et ne change rien.

@labo parefeu vue=coupe node=savalou titre="Relire, corriger, charger"
savalou: cat parefeu.nft => le pare-feu complet, avec ses commentaires
savalou: nft -c -f parefeu.nft => nft relit le fichier sans rien charger, et trouve une faute
savalou: sed -i 's/edm/edem/' parefeu.nft => on corrige le nom de la variable
savalou: nft -c -f parefeu.nft => plus rien à dire : le fichier est bon
savalou: cp parefeu.nft /etc/nftables.conf => à sa place, celle que lit le service
savalou: systemctl enable --now nftables => chargé maintenant, et à chaque démarrage
savalou: systemctl status nftables => le service a fait son travail
savalou: nft list ruleset => les règles en place, la variable remplacée par sa valeur

Quelques détails du fichier :

- `flush ruleset` en tête efface tout avant de recharger. Sans elle, recharger le fichier ajouterait une deuxième copie de chaque règle. Et comme nft applique un fichier d'un seul bloc, il n'y a pas d'instant où la machine se retrouve sans protection.
- `define edem = 82.238.22.47` crée une variable. Le jour où la box d'Edem change d'adresse, il n'y a qu'une ligne à modifier.
- `iifname "eth1" accept` fait confiance à tout le réseau privé de l'hébergeur, celui où se trouve Lokossa.
- `ct state invalid drop` jette d'emblée les paquets que le suivi ne comprend pas.
- La chaîne `forward` a une politique *drop* : Savalou n'est pas un routeur, il n'a rien à relayer.

Le plus important, c'est le message d'erreur. La faute est minuscule (`$edm` au lieu de `$edem`), mais nft refuse **tout le fichier**, montre la ligne et pointe le mot exact. Le noyau, pendant ce temps, n'a rien perdu : `-c` n'a rien touché. Sans cette vérification, `systemctl restart nftables` aurait échoué de la même façon, et Savalou serait resté avec ses anciennes règles, ce qui n'est pas grave. Mais d'autres erreurs passent la vérification, parce qu'elles sont parfaitement correctes pour nft : une adresse mal recopiée, une règle oubliée. Ce sont celles-là qui enferment dehors. `-c` vérifie la grammaire, pas vos intentions.

## Ce que le pare-feu a vu passer

Une politique *drop* est silencieuse, pour l'Inconnu comme pour l'administrateur. Pour savoir qui frappe à la porte, la dernière règle du fichier note les paquets dans le **journal du noyau** avant qu'ils ne tombent sur la politique. Elle ne décide rien : `log` écrit une ligne, puis la lecture continue.

@labo parefeu vue=coupe node=savalou titre="Qui a frappé ?"
savalou: sed -i 's/edm/edem/' parefeu.nft => la même correction que tout à l'heure
savalou: nft -f parefeu.nft => cette fois on charge directement
robot: nc -z -w 3 savalou.reseau.fr 22 => l'Inconnu essaie SSH
robot: nc -z -w 3 savalou.reseau.fr 3306 => puis MySQL
savalou: journalctl -k => ce que le noyau a noté
savalou: nft list chain inet filter input => les compteurs de la dernière règle ont bougé

Chaque ligne commence par le préfixe choisi, `nft-refus: `, ce qui permet de les retrouver avec `grep`. Viennent ensuite la carte d'arrivée (`IN=eth0`), les adresses, le protocole et les ports. Le drapeau `SYN` dit que c'était une tentative d'ouverture de connexion.

Le `limit rate 10/minute` placé avant `log` est une précaution : un robot insistant pourrait produire des milliers de lignes par minute et remplir le disque. Au-delà de dix par minute, les paquets sont toujours jetés, mais plus notés. Le compteur (`counter`), lui, compte tout. Pour savoir si une règle sert à quelque chose, c'est le premier endroit où regarder.

## Bannir une adresse

Supposons que l'Inconnu devienne pénible : il bombarde le site de requêtes. On pourrait ajouter une règle par adresse à bannir, mais la liste deviendrait vite illisible. nftables propose mieux : les **ensembles** (*sets*). Un ensemble est une liste nommée, qu'une seule règle consulte, et qu'on remplit ou vide à chaud sans toucher aux règles.

@labo parefeu vue=reseau node=savalou titre="Une liste noire"
savalou: sed -i 's/edm/edem/' parefeu.nft => on corrige
savalou: nft -f parefeu.nft => et on charge le pare-feu complet
savalou: nft add set inet filter bannis '{ type ipv4_addr; flags interval; }' => un ensemble d'adresses IPv4, réseaux entiers acceptés
savalou: nft insert rule inet filter input ip saddr @bannis drop => une règle, tout en haut, qui le consulte
savalou: nft add element inet filter bannis '{ 198.51.100.0/24 }' => tout le réseau de l'Inconnu
robot: curl -s -m 3 -o /dev/null -w '%{http_code}\n' http://savalou.reseau.fr/ => même le site ne lui répond plus
savalou: nft list set inet filter bannis => le contenu de la liste
savalou: nft delete element inet filter bannis '{ 198.51.100.0/24 }' => on le libère
robot: curl -s -m 3 -o /dev/null -w '%{http_code}\n' http://savalou.reseau.fr/ => le site lui répond de nouveau

La règle est **insérée** en tête, avant même celle des états : une adresse bannie perd aussi les connexions qu'elle avait déjà ouvertes. C'est exactement ce que fait **fail2ban**, mentionné dans la séance SSH. Il lit les journaux et, quand une adresse échoue trop souvent, il l'ajoute à un ensemble de ce genre pour un moment. Avec l'option `timeout`, un ensemble sait même faire expirer ses éléments tout seul.

## Le pare-feu d'un routeur

Tout ce qui précède protège une machine. Sur un routeur, comme la box d'une maison, l'enjeu est de protéger tout un réseau, et c'est le crochet **forward** qui travaille : il voit les paquets que la box fait passer d'une carte à l'autre. Le même langage sert aussi à la traduction d'adresses, dans des chaînes de type `nat`.

Voici la box de la séance sur le NAT, celle de Sèna. Ce que vous aviez écrit avec `iptables -t nat` s'écrit ainsi en nftables :

@labo nat vue=coupe node=box titre="Le NAT de la box, en nftables"
box: nft add table ip nat => une table pour la traduction, en IPv4 seulement
box: nft add chain ip nat postrouting '{ type nat hook postrouting priority srcnat; }' => accrochée au départ des paquets
box: nft add rule ip nat postrouting oifname eth1 masquerade => la maison sort sous l'adresse de la box
box: nft add chain ip nat prerouting '{ type nat hook prerouting priority dstnat; }' => accrochée à leur arrivée
box: nft add rule ip nat prerouting iifname eth1 tcp dport 80 dnat to 192.168.0.80 => le port 80 de la box mène à Ouidah
pc1: ping -c 1 217.70.184.38 => Sèna sort sur Internet
visiteur: curl -s http://82.238.22.47/ => et Bio voit le site d'Ouidah
box: nft list table ip nat => les deux chaînes, lisibles d'un coup d'œil

En IPv6, il n'y a plus de traduction, et la séance sur le NAT a montré ce que cela implique : sans pare-feu, chaque machine de la maison est joignable depuis Internet. Sur la box de la fin de cette même séance, quand l'opérateur fournit IPv6, quelques lignes dans une table `inet` règlent la question pour les deux versions d'IP à la fois :

@labo cgnat vue=coupe node=visiteur titre="La box de Sèna se protège, en IPv4 et en IPv6"
box: nft add table inet filter => une table pour les deux familles
box: nft add chain inet filter forward '{ type filter hook forward priority filter; policy drop; }' => ce que la box relaie : tout fermé par défaut
box: nft add rule inet filter forward ct state established,related accept => les réponses reviennent
box: nft add rule inet filter forward meta l4proto ipv6-icmp accept => ICMPv6, dont IPv6 ne peut pas se passer
box: nft add rule inet filter forward iifname eth0 accept => tout ce qui sort de la maison
box: nft add rule inet filter forward ip6 daddr 2001:db8:cafe::80 tcp dport 80 accept => une seule porte ouverte : le site d'Ouidah
visiteur: curl -s http://[2001:db8:cafe::80]/ => le site répond toujours
visiteur: nc -zv -w 2 2001:db8:cafe::80 22 => mais SSH ne répond plus

C'est, à peu de chose près, ce que contient le pare-feu de toutes les box du marché : la maison peut sortir, les réponses rentrent, et rien d'autre n'entre sans avoir été explicitement ouvert.

ee [Ce qui a changé depuis 2013] À l'époque, un pare-feu Linux s'écrivait avec iptables pour IPv4 et ip6tables pour IPv6 : deux jeux de règles à tenir en parallèle, et un oubli fréquent du second. nftables a réuni les deux dans la famille `inet`, ajouté les ensembles et les variables, et rendu le chargement atomique. Dans le même temps, la plupart des administrateurs ont cessé d'écrire leurs règles à la main : ufw sous Ubuntu, firewalld sous Fedora et Red Hat sont des outils plus simples qui écrivent des règles nftables pour vous. Et dans le cloud, les « groupes de sécurité » des hébergeurs jouent le même rôle, avant même que le paquet n'atteigne la machine. Ils suivent eux aussi les états des connexions.

cc [Aller plus loin] Filtrer ce qui **sort** (crochet output) est plus rare mais utile : un serveur Web n'a aucune raison d'ouvrir des connexions vers le port 25 du monde entier. S'il le fait, c'est sans doute qu'il a été piraté et qu'il envoie du spam. Les très gros débits, eux, se filtrent plus tôt encore : XDP et eBPF permettent de jeter un paquet dès sa sortie de la carte réseau, avant même que le noyau ne l'ait vraiment lu. C'est ainsi que se défendent les grands hébergeurs face aux attaques par saturation. Sous Windows, enfin, le pare-feu intégré (Pare-feu Windows Defender) se règle par l'interface graphique ou par PowerShell, avec `New-NetFirewallRule`, et repose sur les mêmes idées : profils, règles d'entrée et de sortie, états.

## À vous de jouer

Dans ce TP, vous refaites le travail d'Edem de bout en bout, sans fichier préparé, en commençant par l'état des lieux et en finissant par les règles enregistrées pour le prochain démarrage.

@tp parefeu

## Ce qu'il faut retenir

- Le pare-feu du noyau trie les paquets sur leurs en-têtes (cartes, adresses, protocole, ports) avant qu'ils n'atteignent les programmes. Il accepte, jette sans répondre (*drop*) ou refuse en prévenant (*reject*).
- Une chaîne se lit de haut en bas, la première règle qui correspond décide, et la politique s'applique quand aucune ne correspond. Un vrai pare-feu a une politique *drop* : tout est fermé, sauf ce qu'on ouvre.
- Grâce au suivi des connexions, une règle `ct state established,related accept` laisse passer toutes les réponses. Sans elle, une machine ne reçoit même plus les réponses à ses propres questions.
- nftables range ses règles dans des tables (famille `inet` pour IPv4 et IPv6 ensemble), puis des chaînes accrochées à un crochet : input pour une machine, forward pour un routeur, prerouting et postrouting pour le NAT.
- On ouvre avant de fermer, on garde une session de secours, et on vérifie avec `nft -c -f`. On enregistre dans `/etc/nftables.conf`, qui commence par `flush ruleset`, et on active le service nftables.
- `log` et `counter` disent ce que le pare-feu voit passer. Les ensembles (`@bannis`) se modifient à chaud.

## Projet

@quiz
? Savalou a une chaîne input avec la politique drop et une seule règle : « tcp dport { 80, 443 } accept ». Que se passe-t-il quand Savalou interroge un serveur DNS ?
- La question ne peut pas partir
+ La question part, mais la réponse est jetée à son arrivée
- Tout marche, puisque le DNS n'utilise pas TCP
= La chaîne input ne voit que ce qui arrive. La question sort sans encombre, puisque rien ne filtre ce qui part ; la réponse revient sur un port quelconque, que rien n'ouvre. Il manque la règle « ct state established,related accept ».
? Dans quel ordre Edem doit-il travailler, connecté en SSH à Savalou ?
- Passer la politique à drop, puis ajouter la règle qui ouvre SSH
+ Ajouter la règle qui ouvre SSH (et celle des réponses), puis passer la politique à drop
- L'ordre n'a pas d'importance, nft applique tout à la fin
= Les commandes nft tapées une à une s'appliquent tout de suite. La politique drop d'abord, et la session d'Edem se fige avant qu'il ait pu taper la suite. Seul un fichier chargé avec nft -f est appliqué d'un bloc.
? Le robot 198.51.100.23 essaie le port 22 de Savalou, qui le jette avec drop. Que voit le robot ?
- Un message « Connection refused »
- Un message ICMP « interdit par l'administrateur »
+ Rien : il attend jusqu'à abandonner
= drop jette sans répondre. reject aurait renvoyé un RST (TCP) ou un message ICMP, et le robot aurait abandonné aussitôt.
? Une règle « log prefix "nft-refus: " » est placée en tête de la chaîne input. Qu'est-ce qui change ?
- Plus aucun paquet n'entre, puisque log jette ce qu'il note
+ Tous les paquets qui arrivent sont notés, même ceux qui seront acceptés ensuite
- Rien, une règle log est toujours lue en dernier
= log ne décide rien : il note, et la lecture continue. En tête de chaîne, il note tout le trafic. Placé juste avant la politique, il ne note que ce qu'aucune règle n'a accepté.
? Edem veut protéger en même temps l'IPv4 et l'IPv6 de Savalou. Que doit-il utiliser ?
- Deux tables, ip et ip6, avec les mêmes règles recopiées
+ Une table de la famille inet
- Rien de spécial : IPv6 n'a pas besoin de pare-feu
= La famille inet voit les deux versions d'IP. On peut y mélanger des règles communes (ports, états) et des règles propres à l'une ou l'autre (ip saddr, ip6 saddr, icmpv6).
? Edem tape ses règles à la main, tout marche. Le lendemain, Savalou redémarre. Que reste-t-il de son pare-feu ?
- Tout : le noyau garde ses règles sur le disque
+ Rien, sauf si les règles ont été écrites dans /etc/nftables.conf et le service nftables activé
- Seulement la politique drop
= Les règles vivent dans la mémoire du noyau. C'est le service nftables qui recharge /etc/nftables.conf au démarrage, à condition d'avoir été activé avec systemctl enable.

@projet titre="Protéger Savalou sans s'enfermer dehors" questions=6 tp=parefeu

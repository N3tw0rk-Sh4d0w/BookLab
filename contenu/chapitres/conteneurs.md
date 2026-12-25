# Les réseaux des conteneurs

résumé: Un conteneur croit avoir sa propre carte réseau, sa propre adresse et ses propres routes. En réalité, c'est un processus de l'hôte enfermé dans un espace de noms réseau, relié au reste par un câble virtuel (veth) et un pont. Vous fabriquez tout cela à la main avec ip netns, puis vous retrouvez les mêmes pièces chez Docker : docker0, la traduction d'adresses, la publication de ports, le DNS intégré. Et un aperçu de Kubernetes.

Dossou développe le site du bureau. Sur son portable, tout marche. Sur Bohicon, le serveur, il ne veut plus rien installer à la main : le site, une petite API et leurs outils tournent chacun dans un **conteneur**. Une commande, et le site est en ligne ; une autre, et il disparaît sans laisser de trace.

Lancez un conteneur et regardez dedans : il a une carte `eth0`, une adresse en 172.17.0.2, une route par défaut, un `localhost` à lui. Il écoute sur le port 80, et pourtant le serveur Web de Bohicon pourrait écouter aussi sur le port 80 sans que personne ne se marche dessus. On dirait une petite machine.

Ce n'en est pas une. Il n'y a ni carte réseau en plus, ni second système, ni câble. Il y a trois mécanismes du noyau Linux, que vous allez assembler vous-même avant de laisser Docker le faire à votre place : l'**espace de noms réseau**, le **câble veth** et le **pont**. Plus une vieille connaissance, la traduction d'adresses.

!! [Avant de commencer] Cette séance réutilise beaucoup ce que vous savez déjà : le switch qui apprend les adresses MAC ([Le commutateur](#/livre/commutateur)), la traduction d'adresses ([NAT](#/livre/nat)) et les chaînes d'iptables ([Le pare-feu](#/livre/parefeu)). Si `MASQUERADE` ou `FORWARD` vous semblent flous, relisez ces passages d'abord.

## Un conteneur n'est pas une petite machine

Une machine virtuelle simule un ordinateur entier. Elle a son propre noyau, qui démarre, et ses cartes réseau sont émulées par l'hyperviseur. Un conteneur, lui, ne simule rien. C'est un groupe de processus ordinaires de l'hôte, qui tournent sur le même noyau. Le noyau leur montre simplement une version restreinte du monde.

Cette vue restreinte s'appelle un **espace de noms** (*namespace*). Linux en a plusieurs sortes : un pour la liste des processus (le conteneur ne voit que les siens), un pour les fichiers montés, un pour le nom de la machine, et ainsi de suite. Celui qui nous intéresse est l'espace de noms **réseau**. À ces vues s'ajoutent les *cgroups*, qui limitent la mémoire et le processeur.

Un espace de noms réseau possède en propre tout ce que vous avez appris à regarder depuis le début du cours :

| Il a les siens | Ce que ça change |
|---|---|
| Cartes réseau (y compris `lo`) | une carte appartient à un seul espace à la fois |
| Adresses IP | deux espaces peuvent porter la même adresse sans conflit |
| Table de routage | chacun sa route par défaut |
| Table ARP (voisins) | chacun apprend ses voisins |
| Règles de pare-feu | iptables et nftables sont propres à chaque espace |
| Ports en écoute | deux espaces peuvent écouter chacun sur le port 80 |
| Réglages `sysctl` réseau | `ip_forward` vaut ce qu'on veut, espace par espace |

Il partage en revanche le noyau, l'horloge et, si personne ne lui en donne un autre, le disque.

Au démarrage, toute la machine vit dans un seul espace, celui de l'hôte. Créer un espace de noms, c'est ouvrir une pièce vide à côté de la pièce principale.

## Une pièce vide : `ip netns`

La commande `ip netns` crée, liste et supprime les espaces de noms réseau. `ip netns exec NOM commande` lance une commande à l'intérieur, et `ip -n NOM …` est un raccourci pour les commandes `ip` elles-mêmes.

@labo conteneurs vue=reseau node=bohicon titre="Une pièce vide"
bohicon: ip netns add rouge => une pièce neuve, qui apparaît sur le schéma à côté de Bohicon
bohicon: ip netns => la liste des espaces nommés
bohicon: ip netns exec rouge ip a => vu de l'intérieur : une seule carte, lo, et elle est éteinte
bohicon: ip netns exec rouge ping -c 1 127.0.0.1 => même parler à soi-même est impossible
bohicon: ip -n rouge link set lo up => on allume lo
bohicon: ip netns exec rouge ping -c 1 127.0.0.1 => cette fois, ça répond
bohicon: ip netns exec rouge ip r => aucune route, donc aucune sortie
bohicon: ip netns exec rouge ss -tln => aucun port ouvert : le serveur SSH de Bohicon est invisible d'ici

La dernière ligne mérite un temps d'arrêt. Bohicon écoute sur le port 22, et pourtant `ss` n'affiche rien dans `rouge`. Les ports en écoute appartiennent à l'espace de noms : un programme lancé dans `rouge` pourrait écouter à son tour sur le port 22 sans que les deux se gênent.

C'est précisément ce que Docker exploite : dix conteneurs peuvent écouter chacun sur le port 80 de leur propre pièce.

ee [Dans le simulateur] Chaque espace de noms devient une machine sur le schéma, avec l'icône d'un cube, reliée à son hôte. Cliquez dessus pour ouvrir son terminal : c'est l'équivalent de `ip netns exec rouge bash`, que le simulateur ne joue pas tel quel. Sur un vrai Linux, `ip netns add` crée aussi un fichier dans `/run/netns/`, qui garde l'espace en vie même quand aucun processus n'y tourne.

## Un câble à deux bouts : veth

Une pièce sans porte ne sert à rien. Pour la relier, Linux fournit le **veth** (*virtual Ethernet*) : une paire de cartes réseau reliées l'une à l'autre comme les deux bouts d'un câble. Ce qui entre par un bout ressort par l'autre, sans délai, sans perte. On pose un bout dans la pièce, l'autre chez l'hôte.

@labo conteneurs vue=reseau node=bohicon titre="Un câble, deux bouts"
bohicon: ip netns add rouge => la pièce
bohicon: ip link add veth-r type veth peer name eth0 netns rouge => un câble : veth-r reste sur Bohicon, son autre bout s'appelle eth0 et part dans rouge
bohicon: ip link show veth-r => @if2 : l'autre bout est la carte numéro 2 de l'autre pièce ; link-netns dit laquelle
bohicon: ip -n rouge link show eth0 => et vu d'en face : eth0@if5, le chemin inverse
bohicon: ip addr add 10.0.0.1/24 dev veth-r => une adresse côté hôte
bohicon: ip link set veth-r up => on allume ce bout
bohicon: ip -n rouge addr add 10.0.0.2/24 dev eth0 => une adresse dans la pièce
bohicon: ip -n rouge link set eth0 up => et on allume l'autre bout
bohicon: ping -c 2 10.0.0.2 => Bohicon parle à la pièce, par le câble

Regardez `ip link show veth-r` juste après la création : la carte est marquée `NO-CARRIER`, état `DOWN`. Un câble veth n'a de « porteuse » que si ses **deux** bouts sont allumés. C'est la panne la plus fréquente quand on monte ces câbles à la main : un bout allumé, l'autre oublié.

Le suffixe `@if5` sert à retrouver les paires. Sur un serveur qui fait tourner trente conteneurs, `ip link` affiche trente cartes `veth…` aux noms illisibles. Pour savoir laquelle mène à quel conteneur, regardez le numéro après `@if` dans le conteneur, puis cherchez la carte de ce numéro sur l'hôte.

## Un switch dans le noyau : le pont

Un câble relie deux bouts, pas trois. Avec plusieurs pièces, il faut un point de rencontre : c'est le rôle du **pont** Linux (*bridge*). Un pont est un switch logiciel, exactement celui de la séance sur le commutateur. Il a des ports, il apprend quelle adresse MAC se trouve derrière quel port, et il diffuse ce qu'il ne sait pas encore où envoyer.

Une carte branchée sur un pont devient l'un de ses ports : on dit qu'elle a le pont pour **maître** (`master br0`). Elle perd alors son rôle de carte IP. Le pont lui-même, en revanche, peut avoir une adresse : c'est la carte par laquelle l'hôte se branche sur son propre switch, et c'est elle qui servira de passerelle aux pièces.

| Switch du bureau | Pont Linux |
|---|---|
| un boîtier avec des prises | `ip link add br0 type bridge` |
| un câble branché sur la prise 3 | `ip link set veth-r master br0` |
| la table MAC | `bridge fdb show br br0` |
| la liste des prises et leur état | `bridge link` |
| l'adresse d'administration du switch | l'adresse IP posée sur `br0` |

@labo conteneurs vue=reseau node=bohicon titre="Un switch dans le noyau"
bohicon: ip netns add rouge => première pièce
bohicon: ip netns add bleu => seconde pièce
bohicon: ip link add br0 type bridge => le switch
bohicon: ip addr add 10.0.0.1/24 dev br0 => l'hôte se branche dessus avec cette adresse
bohicon: ip link set br0 up => on l'allume
bohicon: ip link add veth-r type veth peer name eth0 netns rouge => le câble de rouge
bohicon: ip link add veth-b type veth peer name eth0 netns bleu => le câble de bleu
bohicon: ip link set veth-r master br0 => le bout hôte de rouge devient une prise du pont
bohicon: ip link set veth-b master br0 => pareil pour bleu
bohicon: ip link set veth-r up => on allume les bouts hôte
bohicon: ip link set veth-b up => (les bouts d'en face sont encore éteints)
bohicon: ip -n rouge addr add 10.0.0.2/24 dev eth0 => l'adresse de rouge
bohicon: ip -n rouge link set eth0 up => rouge allume son bout
bohicon: ip -n bleu addr add 10.0.0.3/24 dev eth0 => l'adresse de bleu
bohicon: ip -n bleu link set eth0 up => bleu aussi
bohicon: ip netns exec rouge ping -c 1 10.0.0.3 => rouge parle à bleu, à travers le pont
bohicon: bridge link => les deux prises, en état forwarding
bohicon: bridge fdb show br br0 => ce que le pont a appris : quelle MAC derrière quelle prise

Dans la vue « Réseau », suivez le ping. La requête ARP de `rouge` arrive au pont, qui la diffuse sur toutes ses prises, y compris vers Bohicon. La réponse de `bleu` revient, et le pont note au passage où se trouve chacun. Pas un octet n'est sorti de Bohicon.

## La porte vers l'extérieur

`rouge` parle à `bleu` et à l'hôte. Pour aller plus loin, il lui faut ce qu'il faut à n'importe quel réseau local : une passerelle, un routeur qui accepte de faire suivre les paquets, et une traduction d'adresses, puisque 10.0.0.2 n'existe pas sur Internet. Rien de nouveau : c'est le travail de la box depuis le niveau 3. Bohicon va simplement jouer la box de ses propres pièces.

1. Dans la pièce, une route par défaut vers l'hôte : `ip -n rouge route add default via 10.0.0.1`.
2. Sur l'hôte, le routage des paquets doit être actif : `net.ipv4.ip_forward = 1`.
3. Sur l'hôte, une règle `MASQUERADE` pour ce qui vient de 10.0.0.0/24 et ne repart pas vers les pièces.

Sur Bohicon, une surprise vous attend.

@labo conteneurs vue=reseau node=bohicon titre="La porte, et celui qui l'avait fermée"
bohicon: ip netns add rouge => la pièce
bohicon: ip link add veth-r type veth peer name eth0 netns rouge => un câble direct, sans pont, pour faire court
bohicon: ip addr add 10.0.0.1/24 dev veth-r => le bout hôte, futur passerelle
bohicon: ip link set veth-r up => allumé
bohicon: ip -n rouge addr add 10.0.0.2/24 dev eth0 => le bout de la pièce
bohicon: ip -n rouge link set eth0 up => allumé aussi
bohicon: ip -n rouge route add default via 10.0.0.1 => tout ce qui n'est pas local passe par Bohicon
bohicon: sysctl net.ipv4.ip_forward => déjà à 1 : Docker l'a activé en s'installant
bohicon: iptables -t nat -A POSTROUTING -s 10.0.0.0/24 -o eth0 -j MASQUERADE => la traduction d'adresses vers le bureau
bohicon: ip netns exec rouge ping -c 1 -W 2 9.9.9.9 => rien ne revient
bohicon: iptables -L FORWARD -v -n => la politique est DROP, et le compteur vient de bouger
bohicon: iptables -I DOCKER-USER -i veth-r -j ACCEPT => laisser sortir ce qui vient de la pièce
bohicon: iptables -I DOCKER-USER -o veth-r -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT => et laisser rentrer les réponses
bohicon: ip netns exec rouge ping -c 1 9.9.9.9 => la pièce sort sur Internet

xx [Docker est passé avant vous] En s'installant, Docker met la politique de la chaîne `FORWARD` à `DROP`. Il n'y laisse passer que ce qui concerne ses propres ponts. C'est un choix de sécurité raisonnable, mais il casse sans prévenir tout ce qui faisait suivre des paquets sur la machine : vos espaces de noms faits à la main, une machine virtuelle en pont, un routeur monté sur le même serveur. Docker prévoit une chaîne `DOCKER-USER`, parcourue avant ses propres règles, pour que vous y mettiez les vôtres. Ne les mettez pas directement dans `FORWARD` : Docker la réécrit à chaque redémarrage.

À ce stade, vous avez construit un conteneur réseau complet : une pièce, un câble, un switch, une passerelle, une traduction d'adresses. Docker ne fait rien de plus. Il le fait en une commande, avec des noms aléatoires, et il range tout derrière lui quand le conteneur s'arrête.

## Docker, à la loupe

Sur Bohicon, Docker est déjà installé. En s'installant, il a créé un pont, `docker0`, avec l'adresse 172.17.0.1/16, et la traduction d'adresses qui va avec. Lançons un serveur Web et cherchons ce qu'il a posé.

@labo conteneurs vue=reseau node=bohicon titre="Ce que Docker a posé"
bohicon: ip -br a => docker0 existe déjà, 172.17.0.1/16, et il est DOWN : aucune prise n'est branchée
bohicon: docker run -d --name web nginx => un conteneur nginx, en arrière-plan
bohicon: docker ps => il tourne
bohicon: ip -br link => une nouvelle carte veth… sur l'hôte, et docker0 passe UP
bohicon: bridge link => le bout hôte du câble est une prise de docker0
bohicon: docker exec web ip a => dans le conteneur : eth0, 172.17.0.2/16
bohicon: docker exec web ip r => la route par défaut passe par docker0
bohicon: docker exec web cat /etc/resolv.conf => une copie de celui de Bohicon
bohicon: iptables -t nat -S POSTROUTING => la traduction d'adresses pour tout 172.17.0.0/16
bohicon: ip netns => vide : Docker ne range pas ses pièces là où ip netns regarde

La dernière ligne trompe souvent. `ip netns` ne liste que les espaces enregistrés dans `/run/netns/`, et Docker range les siens ailleurs (dans `/var/run/docker/netns/`). Pour entrer dans le réseau d'un conteneur depuis l'hôte, on utilise `docker exec`, ou `nsenter` avec le numéro de son processus principal.

L'adresse MAC du conteneur, `02:42:ac:11:00:02`, n'est pas tirée au hasard dans les versions classiques de Docker. Le `02` dit « adresse administrée localement ». Les quatre derniers octets, `ac:11:00:02`, sont l'adresse IP écrite en hexadécimal : 172.17.0.2.

## Publier un port : `-p 8080:80`

Le conteneur `web` écoute sur son port 80, à l'adresse 172.17.0.2. Personne en dehors de Bohicon ne connaît cette adresse, et la traduction d'adresses ne fonctionne que dans un sens : elle laisse sortir, pas entrer. Pour qu'il soit joignable depuis le bureau, il faut le **publier**.

`docker run -p 8080:80` veut dire : « ce qui arrive sur le port 8080 de l'hôte, envoie-le au port 80 du conteneur ». C'est une redirection de port, exactement comme celle de la box du niveau 3, posée par Docker dans la table `nat` :

- dans `PREROUTING`, tout paquet adressé à l'une des adresses de Bohicon saute dans la chaîne `DOCKER` ;
- dans `DOCKER`, une règle `DNAT` remplace la destination 192.168.0.20:8080 par 172.17.0.2:80 ;
- dans la table `filter`, une règle de la chaîne `DOCKER` accepte ce trafic quand il traverse vers `docker0`.

@labo conteneurs vue=reseau node=bohicon titre="Une porte ouverte sur le bureau"
bohicon: docker run -d --name web -p 8080:80 nginx => un nginx publié sur le port 8080
bohicon: docker port web => le rappel de la publication
bohicon: iptables -t nat -S PREROUTING => ce qui est adressé à Bohicon passe par la chaîne DOCKER
bohicon: iptables -t nat -S DOCKER => la redirection elle-même
bohicon: iptables -S DOCKER => et l'autorisation de traverser
dossou: curl -s http://192.168.0.20:8080/ => Dossou ouvre le site depuis son portable
bohicon: docker logs web => nginx voit l'adresse de Dossou, pas celle de Bohicon
bohicon: ss -tlnp => docker-proxy écoute aussi sur le port 8080

Deux détails dans ce labo.

nginx voit la vraie adresse de Dossou. Le `DNAT` ne change que la destination, la source reste intacte. C'est pratique pour les journaux, et c'est une différence avec un relais applicatif.

Il y a aussi ce `docker-proxy` dans `ss`. Les règles `DNAT` ne s'appliquent qu'aux paquets qui *arrivent* sur Bohicon. Un `curl http://localhost:8080/` lancé sur Bohicon lui-même ne passe pas par `PREROUTING`. Docker lance donc un petit relais qui écoute vraiment sur le port, pour ces cas-là.

xx [Le pare-feu que Docker contourne] Vous avez mis un pare-feu sur Bohicon, qui refuse tout en entrée sauf SSH. Vous publiez `-p 8080:80`. Le site est joignable quand même, depuis tout le réseau. Le `DNAT` a lieu dans `PREROUTING`, **avant** la décision de routage : le paquet n'est plus « pour Bohicon », il est « pour 172.17.0.2 », et il passe par `FORWARD`, jamais par `INPUT`. Les règles d'entrée, celles d'ufw comprises, ne le voient pas. Si un service ne doit servir que la machine elle-même, publiez-le sur l'adresse de boucle : `-p 127.0.0.1:8080:80`. Pour filtrer ce qui est publié, mettez vos règles dans `DOCKER-USER`.

## Les réseaux que vous créez

Le pont `docker0` est le réseau par défaut, et il a deux défauts. Tous les conteneurs lancés sans précision s'y retrouvent ensemble. Et ils ne peuvent s'y joindre que par leur adresse IP, qui change d'un lancement à l'autre.

La pratique moderne est de créer un réseau par application, avec `docker network create`. Docker crée alors un nouveau pont, nommé `br-` suivi du début de son identifiant, dans un nouveau sous-réseau (172.18.0.0/16, puis 172.19…). Il y ajoute surtout un **DNS intégré** : dans ces réseaux, chaque conteneur est joignable par son nom.

Ce DNS répond à l'adresse `127.0.0.11`, dans chaque conteneur. Il connaît les noms des conteneurs du même réseau. Pour tout le reste, il transmet la question aux serveurs DNS de l'hôte.

@labo conteneurs vue=reseau node=bohicon titre="Des noms entre conteneurs"
bohicon: docker network create appli => un nouveau réseau, donc un nouveau pont
bohicon: docker network ls => bridge (docker0), host, none, et appli
bohicon: docker run -d --name api --network appli traefik/whoami => un petit service Web, branché sur appli
bohicon: docker run --rm --network appli alpine cat /etc/resolv.conf => le DNS du conteneur est 127.0.0.11
bohicon: docker run --rm --network appli alpine wget -qO- http://api/ => api est trouvé par son nom
bohicon: docker run --rm alpine wget -qO- http://api/ => sur le réseau par défaut, le nom est inconnu
bohicon: docker run --rm alpine ping -c 1 -W 1 172.18.0.2 => et même par l'adresse, le passage est fermé
bohicon: iptables -S DOCKER-ISOLATION-STAGE-2 => la règle qui sépare les réseaux

La réponse de `whoami` se lit comme une fiche d'identité. `Hostname` est le début de son identifiant, les lignes `IP` sont ses adresses, et `RemoteAddr` est l'adresse du conteneur jetable qui l'interroge, en 172.18.0.x : même pont, aucune traduction.

Les deux dernières lignes montrent l'isolement entre réseaux. Un conteneur du pont par défaut ne joint pas `api`, même en connaissant son adresse. Docker installe des chaînes `DOCKER-ISOLATION-STAGE-1` et `-2` qui jettent tout paquet entrant par un de ses ponts et sortant par un autre.

Ce découpage est votre premier outil de sécurité : la base de données n'est branchée que sur le réseau de l'API, et le serveur Web public ne la voit pas.

## Les autres modes : `host` et `none`

Deux réseaux existent d'office à côté de `bridge`.

**`--network host`** supprime la pièce : le conteneur partage l'espace de noms de l'hôte, ses cartes, ses adresses et ses ports. Il n'y a ni veth, ni pont, ni traduction, donc aucune perte de performance, mais aussi aucune séparation. Un nginx lancé ainsi écoute directement sur le port 80 de Bohicon, et `-p` n'a plus de sens. On le réserve aux outils qui doivent voir le vrai réseau, comme une sonde de supervision ou un serveur DHCP.

**`--network none`** donne une pièce sans porte : seulement `lo`. C'est utile pour un traitement qui n'a aucune raison de parler au réseau.

@labo conteneurs vue=reseau node=bohicon titre="Trois façons de brancher"
bohicon: docker run --rm alpine ip -br a => bridge : lo et eth0, dans sa propre pièce
bohicon: docker run --rm --network host alpine ip -br a => host : exactement les cartes de Bohicon
bohicon: docker run --rm --network none alpine ip -br a => none : lo, et rien d'autre

## Et Kubernetes ?

Quand les conteneurs se comptent par centaines, répartis sur des dizaines de serveurs, on confie leur placement à un orchestrateur. En 2026, c'est presque toujours **Kubernetes**. Son réseau repose sur les mêmes pièces que vous venez de manipuler, avec quelques idées en plus. Le simulateur ne le joue pas, mais vous le lirez sans peine.

- **Le pod.** Kubernetes ne place pas des conteneurs mais des *pods* : un ou plusieurs conteneurs qui partagent **un seul** espace de noms réseau, donc une adresse et un `localhost`. Deux conteneurs du même pod se parlent par `127.0.0.1`.
- **Une adresse par pod, et pas de traduction entre pods.** C'est la règle de base de Kubernetes : chaque pod a sa propre adresse, et tout pod peut joindre tout autre pod, sur n'importe quel serveur, sans NAT. C'est l'inverse du modèle de Docker, où chaque hôte cache ses conteneurs derrière sa propre adresse.
- **Le plugin réseau (CNI).** Kubernetes ne dit pas *comment* tenir cette promesse. Un plugin s'en charge : Flannel encapsule les paquets entre serveurs (VXLAN), Calico annonce les routes des pods en BGP (la séance [Routage dynamique](#/livre/routage-dynamique)), Cilium fait tout avec eBPF, des programmes chargés dans le noyau.
- **Le Service.** Les pods meurent et renaissent avec une nouvelle adresse. Un Service leur donne une adresse virtuelle stable (*ClusterIP*), qu'aucune carte ne porte : des règles de traduction, posées par kube-proxy avec iptables ou nftables, ou par eBPF, la remplacent à la volée par l'adresse d'un pod vivant. C'est le `DNAT` de Docker, en répartissant la charge.
- **Le DNS du cluster.** CoreDNS donne à chaque Service un nom du genre `api.boutique.svc.cluster.local`, comme le DNS intégré de Docker.
- **L'entrée.** Pour recevoir le trafic d'Internet, on place devant un répartiteur et un aiguilleur HTTP. L'objet historique s'appelle Ingress ; son successeur, la **Gateway API**, est aujourd'hui recommandé.
- **Les NetworkPolicy.** Par défaut, tout pod parle à tout pod. Une NetworkPolicy est un pare-feu entre pods, décrit par étiquettes : « seuls les pods `api` peuvent joindre les pods `base` sur le port 5432 ».

| Chez Docker | Chez Kubernetes |
|---|---|
| un conteneur, un espace de noms | un pod, un espace de noms pour plusieurs conteneurs |
| `docker0` et la traduction vers l'extérieur | le plugin CNI, sans traduction entre pods |
| `-p 8080:80` | un Service (NodePort ou LoadBalancer) |
| le DNS intégré, `127.0.0.11` | CoreDNS et les noms en `.svc.cluster.local` |
| des réseaux séparés par l'isolement | des NetworkPolicy |

cc Pour aller plus loin. **Podman** lance des conteneurs sans être root. Sans droit de créer de vraies cartes sur l'hôte, il passe par **pasta**, qui relaie le trafic du conteneur depuis l'espace utilisateur. Les **macvlan** et **ipvlan** donnent à un conteneur une adresse directement sur le réseau physique, sans pont ni traduction. Côté sécurité, gardez en tête que le noyau est partagé : un conteneur isole bien un réseau, beaucoup moins bien qu'une machine virtuelle face à une faille du noyau.

## Travaux pratiques

Le TP reprend toute la séance dans l'ordre. Vous fabriquez à la main deux conteneurs, un pont et une porte, puis vous retrouvez ces pièces chez Docker, jusqu'aux noms entre conteneurs.

@tp conteneurs

## Ce qu'il faut retenir

- Un conteneur est un groupe de processus de l'hôte, placé dans un **espace de noms réseau** : ses propres cartes, adresses, routes, voisins, ports et règles de pare-feu.
- Un **veth** est un câble à deux bouts, un dans la pièce, un sur l'hôte. Il n'a de porteuse que si les deux bouts sont allumés.
- Un **pont** Linux est un switch dans le noyau ; son adresse IP sert de passerelle aux conteneurs.
- Pour sortir, il faut une route par défaut, `ip_forward` et une traduction d'adresses. Docker pose tout cela, et met la politique de `FORWARD` à `DROP` : vos propres règles vont dans `DOCKER-USER`.
- `-p 8080:80` est un `DNAT` dans `PREROUTING`. Il passe par `FORWARD`, pas par `INPUT`, et contourne donc un pare-feu d'entrée. Pour un service local, publiez sur `127.0.0.1`.
- Créez un réseau par application : il apporte le DNS intégré (`127.0.0.11`) et l'isolement entre réseaux.
- Kubernetes donne une adresse à chaque pod, sans traduction entre pods. Les Services sont des adresses virtuelles traduites, et les NetworkPolicy filtrent entre pods.

## Projet

@quiz
? Deux conteneurs écoutent chacun sur le port 80, sur le même serveur. Pourquoi n'y a-t-il pas de conflit ?
- Docker change le port de l'un des deux en secret
+ Chacun écoute dans son propre espace de noms réseau, qui a ses propres ports
- Le noyau partage le port entre eux à tour de rôle
= Les ports en écoute appartiennent à l'espace de noms. Le conflit n'apparaît que si l'on publie les deux sur le même port de l'hôte.
? Vous venez de créer un câble veth. Le bout côté hôte est allumé, mais ip link l'affiche avec NO-CARRIER. Que manque-t-il ?
- Une adresse IP sur ce bout
+ Allumer l'autre bout, dans l'espace de noms
- Brancher le câble sur un pont
= Un veth n'a de porteuse que si ses deux bouts sont UP. Une adresse ou un pont n'y changent rien.
? Sur un serveur où Docker est installé, vos espaces de noms faits à la main joignent l'hôte mais pas Internet. La route par défaut et le MASQUERADE sont en place. Où regardez-vous ?
- Dans la table ARP du conteneur
+ Dans la chaîne FORWARD, que Docker a mise à DROP
- Dans /etc/resolv.conf
= Docker met la politique de FORWARD à DROP. iptables -L FORWARD -v -n montre le compteur qui grimpe. La correction se place dans DOCKER-USER.
? Un pare-feu sur l'hôte refuse tout en entrée sauf SSH. Vous lancez docker run -p 8080:80 nginx. Le site est-il joignable depuis le réseau ?
- Non, la chaîne INPUT le bloque
+ Oui : le DNAT a lieu avant le routage, et le paquet traverse FORWARD, pas INPUT
- Seulement depuis l'hôte lui-même
= C'est un piège classique. Publiez sur 127.0.0.1 si le service est local, et filtrez dans DOCKER-USER.
? Sur le réseau par défaut de Docker, un conteneur ne trouve pas l'autre par son nom. Que faites-vous ?
- Vous ajoutez le nom dans le /etc/hosts de l'hôte
+ Vous créez un réseau avec docker network create et vous y branchez les deux conteneurs
- Vous publiez les deux conteneurs avec -p
= Seuls les réseaux que vous créez ont le DNS intégré (127.0.0.11). Le pont par défaut ne connaît que les adresses.
? Pourquoi ip netns n'affiche-t-il pas les conteneurs Docker ?
- Parce que les conteneurs n'ont pas d'espace de noms réseau
+ Parce que Docker enregistre ses espaces de noms ailleurs que dans /run/netns
- Parce qu'il faut être root pour les voir
= Les espaces existent bien. Pour y entrer depuis l'hôte, on passe par docker exec, ou par nsenter avec le numéro du processus du conteneur.
? Dans Kubernetes, en quoi le réseau des pods diffère-t-il de celui de Docker sur un seul hôte ?
- Les pods n'ont pas d'adresse IP
- Chaque pod est caché derrière l'adresse de son serveur
+ Chaque pod a sa propre adresse, et tout pod joint tout autre pod sans traduction
= C'est la règle de base de Kubernetes. Le plugin CNI la met en œuvre, par encapsulation, par BGP ou avec eBPF.

@projet titre="Deux conteneurs, un pont, une porte" questions=7 tp=conteneurs

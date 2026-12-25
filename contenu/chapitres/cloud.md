# Le réseau dans le cloud

résumé: Dans un cloud, le réseau ne se câble pas, il se commande. Vous découvrez le réseau privé d'un projet (le VPC), ses sous-réseaux par zone, le routeur qui traduit les adresses, l'adresse flottante que personne ne porte, le service de métadonnées, les groupes de sécurité posés hors de la machine et le répartiteur de charge avec ses contrôles de santé. Puis vous perdez une zone, et la boutique tient. Pour finir, les CDN et l'anycast, qui rapprochent un site de ses visiteurs.

La boutique de Dossou a grandi. Le petit serveur du bureau ne suffit plus, et une coupure de courant à Cotonou ne doit plus mettre le site hors ligne. Dossou loue donc des machines chez un fournisseur de cloud : trois instances, dans deux centres de données différents, derrière une seule adresse publique.

Il n'a branché aucun câble. Il n'a même pas vu le bâtiment. Il a tapé des commandes, et une API a créé pour lui un réseau, des sous-réseaux, un routeur, des règles de pare-feu. Tout ce que vous avez appris depuis le début du cours est là, sous d'autres noms, et entièrement fait de logiciel.

Cette séance vous montre ces pièces une par une, dans un projet de cloud simulé. On le pilote avec le vrai client `openstack`. OpenStack est le logiciel libre qui fait tourner de nombreux clouds publics et privés. Ses idées sont celles de tous les grands fournisseurs, et un tableau vous donnera les noms qu'ils emploient.

!! [Avant de commencer] Les bases du cloud (ce qu'on loue, les régions, la facture) sont dans la séance précédente, [Le cloud, l'essentiel](#/livre/cloud-bases). Vous aurez aussi besoin de la traduction d'adresses ([NAT](#/livre/nat)), du pare-feu à états ([Le pare-feu](#/livre/parefeu)) et des ponts et câbles virtuels de [Les réseaux des conteneurs](#/livre/conteneurs). Le routage BGP ([Routage dynamique](#/livre/routage-dynamique)) reviendra à la fin, avec l'anycast.

## Un réseau qu'on commande

Chez un fournisseur de cloud, vos machines virtuelles tournent sur des milliers de serveurs physiques, reliés par un réseau physique que vous ne verrez jamais. Par-dessus, le fournisseur fabrique pour chaque client un réseau **virtuel**, isolé de celui des voisins. Vos paquets voyagent dans des tunnels (VXLAN ou Geneve) entre les serveurs physiques, exactement comme les paquets d'un VPN, et chaque serveur physique fait tourner un switch logiciel qui branche les cartes de ses machines virtuelles.

@photo datacenter-allee | Une allée de centre de données : de chaque côté, des armoires de serveurs et de switchs. Votre machine virtuelle tourne quelque part dans une salle comme celle-ci

Ce réseau, vous ne le câblez pas : vous le **décrivez** à une API, par un site Web, une ligne de commande ou un fichier (la séance [Automatiser le réseau](#/livre/automatiser) y reviendra). Le vocabulaire varie d'un fournisseur à l'autre, mais les pièces sont les mêmes.

| L'idée | Chez Amazon (AWS) | Chez Azure | Chez Google Cloud | Chez OpenStack |
|---|---|---|---|---|
| Une région du monde | Region | Region | Region | Region |
| Un centre de données à part dans la région | Availability Zone | Availability Zone | Zone | Availability zone |
| Votre réseau privé | VPC | VNet | VPC network | Network |
| Une plage d'adresses de ce réseau | Subnet | Subnet | Subnet | Subnet |
| La sortie vers Internet | Internet gateway, NAT gateway | NAT gateway | Cloud NAT | Router (passerelle externe) |
| Une adresse publique fixe | Elastic IP | Public IP | Static external IP | Floating IP |
| Le pare-feu d'une machine | Security group | Network security group | Firewall rules | Security group |
| Le répartiteur de charge | ALB, NLB | Load Balancer | Cloud Load Balancing | Octavia |

« VPC » (*Virtual Private Cloud*) est devenu le mot courant. C'est celui de cette séance.

@labo cloud vue=reseau node=dossou titre="L'inventaire, par l'API"
dossou: cat ~/.config/openstack/clouds.yaml => d'où le client sait à qui parler, et avec quels identifiants
dossou: openstack server list => les trois instances du projet
dossou: openstack network list => le réseau privé du projet, et le réseau public du fournisseur
dossou: openstack subnet list => deux sous-réseaux privés, un par zone
dossou: openstack availability zone list => les deux zones
dossou: openstack server list --long -c Name -c 'Availability Zone' => qui tourne où

Chaque commande `openstack` est en réalité une requête HTTPS vers l'API du fournisseur, qui répond en JSON. Le client met la réponse en tableau. Rien de ce que vous voyez ici ne passe par le réseau du projet : l'API est un service à part, que le fournisseur fait tourner pour tous ses clients.

## Le VPC, découpé en sous-réseaux

Le projet de Dossou a un réseau privé, `prive`, avec deux sous-réseaux :

- `prive-a`, 10.20.1.0/24, dans la zone A : le répartiteur `lb-1` (10.20.1.10) et le serveur `app-a` (10.20.1.21) ;
- `prive-b`, 10.20.2.0/24, dans la zone B : le serveur `app-b` (10.20.2.21).

Le choix des plages n'est pas anodin. Tout le VPC tient dans 10.20.0.0/16, une plage privée qui **ne chevauche** ni le réseau du bureau (192.168.0.0/24) ni celui d'un autre VPC. Le jour où Dossou reliera le bureau au cloud par un VPN, ou deux VPC entre eux, deux plages qui se recouvrent rendraient le routage impossible. Changer la plage d'un VPC en service est un chantier. Mieux vaut y penser au premier jour.

Dans chaque sous-réseau, la première adresse (.1) est la passerelle : la patte du **routeur du projet**, ici Okpara. Le fournisseur se réserve aussi quelques adresses pour ses propres services (Amazon en garde cinq par sous-réseau). Ne comptez donc pas sur les 254 adresses d'un /24.

On distingue souvent deux sortes de sous-réseaux :

| Sous-réseau public | Sous-réseau privé |
|---|---|
| ses machines peuvent recevoir une adresse publique | ses machines n'ont qu'une adresse privée |
| on y met ce qui doit être joint depuis Internet : le répartiteur, un serveur de rebond | on y met tout le reste : serveurs d'application, bases de données |
| sa route par défaut mène à la passerelle Internet | sa route par défaut mène à une traduction d'adresses, qui laisse sortir sans laisser entrer |

Dans le projet de Dossou, les deux sous-réseaux sortent par Okpara, qui traduit les adresses. Seul `lb-1` a une adresse publique.

## Entrer et sortir : la traduction d'adresses du routeur

Okpara est un routeur virtuel. Dans un vrai cloud, vous ne pouvez pas vous y connecter : c'est le fournisseur qui le fait tourner, et vous ne le pilotez que par l'API. Le simulateur, lui, vous laisse entrer dans les coulisses. Ce que vous y trouverez n'a rien d'exotique : des règles `iptables` comme celles de la séance sur la traduction d'adresses.

- **Pour sortir**, une règle `SNAT` remplace l'adresse privée par l'adresse publique du routeur, 198.51.100.20. C'est ce qui permet à `app-a` de faire ses mises à jour sans être joignable depuis Internet.
- **Pour entrer**, l'**adresse flottante** 198.51.100.30 est une traduction un pour un : tout ce qui arrive pour 198.51.100.30 est réécrit vers 10.20.1.10, et tout ce qui sort de 10.20.1.10 repart avec 198.51.100.30.

@labo cloud vue=reseau node=lb titre="Une adresse publique que personne ne porte"
lb: ip -br a => lb-1 n'a que son adresse privée, 10.20.1.10
lb: curl -s http://169.254.169.254/latest/meta-data/public-ipv4 => et pourtant, son adresse publique existe
okpara: ip -br a => la voici : sur la patte extérieure du routeur, en /32
okpara: iptables -t nat -S => la traduction un pour un, et la sortie de tout le VPC
appa: curl -sI http://www.reseau.fr/ => app-a, sans adresse publique, sort quand même

L'adresse flottante est portée par le routeur, qui répond pour elle aux requêtes ARP de l'extérieur. La machine, elle, ne la voit jamais. C'est une source d'étonnement classique : un logiciel qui affiche « mon adresse publique » en lisant ses cartes se trompera. Il doit la demander au service de métadonnées, ou à un site extérieur.

Le mot « flottante » vient de ce qu'on peut la **déplacer** : détacher 198.51.100.30 de `lb-1` et l'attacher à une autre instance, en une commande, sans que les visiteurs changent d'adresse. C'est une façon simple de remplacer une machine en panne.

## Une adresse pour parler de soi : 169.254.169.254

Une instance qui démarre ne sait presque rien d'elle-même : ni son nom, ni sa zone, ni la clé SSH à installer, ni son adresse publique. Elle le demande à une adresse spéciale, **169.254.169.254**, que tous les grands clouds utilisent. Le programme **cloud-init**, présent dans presque toutes les images, l'interroge au premier démarrage et configure la machine.

Cette adresse est dans la plage 169.254.0.0/16, celle des adresses « de lien local ». Aucune machine ne la porte. Dans le projet de Dossou, la requête part vers la passerelle par la route par défaut. Okpara l'intercepte avec une règle `REDIRECT` et la confie à un petit relais. Le relais reconnaît l'instance à son adresse source et répond pour elle.

@labo cloud vue=reseau node=appa titre="Ce que l'instance apprend sur elle-même"
appa: curl -s http://169.254.169.254/latest/meta-data/ => la liste de ce qu'on peut demander
appa: curl -s http://169.254.169.254/latest/meta-data/local-ipv4 => son adresse privée
appa: curl -s http://169.254.169.254/latest/meta-data/placement/availability-zone => sa zone
appa: curl -s http://169.254.169.254/openstack/latest/meta_data.json => la fiche complète, à la mode OpenStack
okpara: iptables -t nat -S PREROUTING => les règles qui détournent 169.254.169.254 vers le relais

xx [Une porte que les attaquants connaissent] Le service de métadonnées répond à n'importe quel programme de l'instance, sans mot de passe. Chez certains fournisseurs, il distribue aussi des **identifiants temporaires** qui donnent accès à d'autres services du compte. Si une application Web se laisse convaincre d'aller chercher une adresse fournie par un visiteur (une faille appelée SSRF), l'attaquant lui fait lire 169.254.169.254 et repart avec ces identifiants. C'est arrivé, à grande échelle. Les clouds ont réagi : chez Amazon, IMDSv2 exige d'abord un jeton obtenu par une requête `PUT`, que ces failles savent rarement envoyer. Activez cette protection quand elle existe, et ne donnez à une instance que les droits dont elle a besoin.

## Les groupes de sécurité : un pare-feu hors de la machine

Un **groupe de sécurité** est un pare-feu à états, comme `nftables`, avec trois différences qui changent tout.

1. **Il n'est pas dans la machine.** Le fournisseur l'applique sur la prise virtuelle de l'instance, dans le switch logiciel du serveur physique. Un paquet refusé n'arrive jamais jusqu'à elle : `tcpdump` lancé dans l'instance ne le voit pas, et `nft list ruleset` y est vide.
2. **Il n'a que des autorisations.** Pas de règle « refuser » : tout ce qui n'est pas autorisé est jeté. En entrée, rien n'est autorisé au départ. En sortie, tout l'est.
3. **Il peut viser un autre groupe** plutôt qu'une adresse. « Autoriser le port 80 depuis les membres du groupe `lb` » reste vrai quand on ajoute un deuxième répartiteur, ou quand une instance change d'adresse.

Dans le projet, `lb-1` porte le groupe `lb`, et les deux serveurs portent le groupe `app`. Aucun des deux n'autorise rien en entrée pour l'instant.

@labo cloud vue=reseau node=lb titre="Un pare-feu que la machine ne voit pas"
dossou: openstack security group list => les trois groupes du projet
dossou: openstack security group rule list app => seulement deux règles, en sortie
lb: curl -s -m 2 http://10.20.1.21/sante => lb-1 n'obtient rien d'app-a
appa: nft list ruleset => et pourtant, aucun pare-feu dans app-a
dossou: openstack security group rule create --protocol tcp --dst-port 80 --remote-group lb app => ouvrir le port 80 aux membres du groupe lb
lb: curl -s http://10.20.1.21/sante => cette fois, app-a répond

Dans la vue « Réseau », suivez le premier `curl`. Le paquet traverse le sous-réseau, arrive à la prise d'`app-a`, et disparaît là. Le simulateur vous dit qui l'a jeté. Dans un vrai cloud, personne ne vous le dirait : le symptôme serait un délai dépassé, sans plus. Les journaux de flux (*flow logs*), que les fournisseurs proposent en option, sont alors le seul moyen de le prouver.

Cela n'interdit pas d'avoir aussi un pare-feu dans la machine. Les deux se complètent : le groupe de sécurité protège même une instance mal configurée, et le pare-feu local reste en place si l'instance change de cloud.

ee [Et les ACL de sous-réseau ?] Certains fournisseurs ajoutent un second filtre, au niveau du sous-réseau : les ACL réseau d'Amazon, par exemple. Elles sont **sans état**, comme les toutes premières règles d'iptables : pour laisser passer une réponse, il faut une règle pour l'aller et une pour le retour, avec la plage des ports éphémères. On s'en sert rarement, pour un « jamais, quoi qu'il arrive » sur tout un sous-réseau.

## Le répartiteur de charge

Un **répartiteur de charge** (*load balancer*) reçoit les visiteurs à une seule adresse et distribue leurs requêtes entre plusieurs serveurs. Il apporte deux choses : la capacité (deux serveurs servent deux fois plus de monde) et surtout la **résistance aux pannes**, s'il sait reconnaître un serveur malade.

Le projet de Dossou utilise **HAProxy**, le répartiteur libre le plus répandu. Les répartiteurs gérés des fournisseurs reposent souvent sur lui, ou sur Envoy et nginx, sous le capot. Sa configuration tient en quelques lignes :

```
frontend boutique
	bind :80
	default_backend applis

backend applis
	balance roundrobin
	option httpchk GET /sante
	option forwardfor
	server app-a 10.20.1.21:80 check
	server app-b 10.20.2.21:80 check
```

- Le **frontend** dit où écouter : le port 80 de toutes les adresses.
- Le **backend** dit à qui transmettre, et comment choisir : `roundrobin`, chacun son tour. `leastconn` choisirait le moins occupé, `source` enverrait toujours le même visiteur au même serveur.
- `check` active les **contrôles de santé** : toutes les deux secondes, HAProxy demande `/sante` à chaque serveur. Après trois échecs d'affilée, le serveur sort de la rotation. Après deux succès, il y revient.
- `option forwardfor` ajoute l'en-tête `X-Forwarded-For`. Sans lui, les serveurs ne verraient que l'adresse de `lb-1`.

@labo cloud opt=pret vue=reseau node=dossou titre="Chacun son tour"
dossou: curl -s http://198.51.100.30/ => une première fois…
dossou: curl -s http://198.51.100.30/ => …et une seconde : l'autre serveur répond
lb: journalctl -u haproxy => le démarrage, puis une ligne par requête
appa: tail -n 4 /var/log/nginx/access.log => côté serveur : les contrôles de santé, et une requête venue de lb-1

Le journal d'`app-a` est instructif. Il ne voit jamais l'adresse de Dossou, seulement 10.20.1.10 : pour lui, le visiteur, c'est le répartiteur. La vraie adresse est dans l'en-tête `X-Forwarded-For`, que le format de journal par défaut de nginx n'affiche pas. Et toutes les deux secondes, une ligne `GET /sante` : les contrôles de santé tiennent le journal bien rempli.

Un répartiteur HTTP comme celui-ci travaille à la couche 7. Il lit chaque requête, peut aiguiller `/api` vers un groupe de serveurs et `/` vers un autre, et c'est souvent lui qui détient le certificat TLS. Un répartiteur de couche 4 se contente de transmettre des connexions TCP ou des datagrammes UDP sans les lire. Il est plus rapide, mais ne sait rien de HTTP.

## Perdre une zone

Une **zone de disponibilité** est un centre de données à part : son alimentation, son refroidissement, son réseau. Les zones d'une même région sont à quelques kilomètres les unes des autres, reliées par des fibres qui donnent moins de deux millisecondes d'aller-retour. Elles sont assez proches pour travailler ensemble, et assez loin pour ne pas tomber ensemble. Une **région** est un groupe de zones, dans une ville ou un pays.

Répartir une application sur deux zones, c'est accepter qu'une zone entière disparaisse : coupure de courant, fibre arrachée, erreur de configuration. Voyons ce qui se passe quand la zone A perd `app-a`.

@labo cloud opt=pret vue=reseau node=dossou titre="La zone A s'éteint"
dossou: openstack server stop app-a => on coupe app-a, comme une panne de courant
dossou: curl -s http://198.51.100.30/ => la boutique répond quand même, après un petit délai
lb: sleep 8 => le temps que les contrôles de santé constatent la panne
lb: journalctl -u haproxy -n 4 => la requête lente, puis app-a sort de la rotation
dossou: curl -s http://198.51.100.30/ => désormais, réponse immédiate par app-b
dossou: openstack server list -c Name -c Status => app-a est éteinte

La première requête a pris quatre secondes. HAProxy, qui ne savait pas encore qu'`app-a` était tombée, la lui a envoyée. Il a attendu la connexion deux secondes (`timeout connect 2s`), réessayé, puis, grâce à `option redispatch`, tenté sa dernière chance sur `app-b`. Sans cette option, le visiteur aurait reçu une erreur 503. Ensuite, les contrôles de santé ont retiré `app-a`, et plus personne ne l'attend.

Un défaut reste visible dans ce projet : `lb-1` est seul, dans la zone A. Si c'est lui qui tombe, tout tombe. Les répartiteurs gérés des fournisseurs règlent cela en tournant dans plusieurs zones à la fois. À la main, on double le répartiteur et on déplace l'adresse flottante vers le survivant, avec un outil comme keepalived. Et n'oubliez pas les données : deux serveurs d'application dans deux zones ne servent à rien si la base de données, elle, n'existe que dans une seule.

## Au plus près des visiteurs : CDN et anycast

Le projet de Dossou est dans une seule région. Un visiteur de Dakar ou de Paris traverse donc la moitié d'un continent, ou plus, pour chaque image. Deux techniques rapprochent le site de ses visiteurs.

Un **CDN** (*Content Delivery Network*) est un réseau de serveurs de cache répartis dans des centaines de villes, les points de présence. Le visiteur parle au plus proche, qui sert ce qu'il a déjà en cache et ne remonte vers le vrai serveur, l'**origine**, que pour le reste. L'origine dit ce qui peut être gardé, et combien de temps, avec l'en-tête `Cache-Control` vu dans la séance sur le Web. Le CDN termine aussi souvent le TLS, et encaisse les attaques par saturation avant qu'elles n'atteignent l'origine.

L'**anycast** est la technique qui envoie chaque visiteur au point de présence le plus proche. Le principe surprend la première fois : **la même adresse IP est annoncée depuis des dizaines d'endroits à la fois**, par BGP. Chaque routeur d'Internet choisit, comme toujours, le chemin qu'il préfère vers cette adresse, et c'est en général le plus proche. Il n'y a aucun aiguillage central : c'est le routage lui-même qui répartit le trafic.

| Qui s'en sert | Pourquoi |
|---|---|
| Les serveurs racine du DNS | treize noms, mais plus de 1 900 serveurs dans le monde, tous joignables par les mêmes adresses |
| Les résolveurs publics (9.9.9.9, 1.1.1.1, 8.8.8.8) | une adresse facile à retenir, servie près de chez vous |
| Les CDN | le visiteur arrive au point de présence le plus proche, sans détour |
| La protection contre les attaques | une attaque venue du monde entier se dilue sur tous les sites |

L'anycast convient très bien aux échanges courts, comme une question DNS en UDP. Pour une longue connexion TCP, il y a un risque : si les routes changent en cours de route, les paquets suivants arrivent à un autre site, qui ne connaît pas la connexion. Les CDN surveillent leurs annonces BGP de près pour que cela reste rare.

Ces techniques ont changé l'expérience des internautes, et d'abord de ceux qui vivent loin des grands centres de données. Les points d'échange (IXP) de Francfort, São Paulo, Mumbai, Lagos ou Nairobi, et ceux, plus jeunes, de beaucoup d'autres villes, accueillent des caches des grands fournisseurs de contenu. Une vidéo très regardée est alors servie depuis la ville voisine, au lieu de traverser un océan.

## Travaux pratiques

Dans le TP, vous partez d'un projet où rien ne passe : HAProxy n'est pas configuré, et les groupes de sécurité sont fermés. Vous écrivez la configuration, ouvrez juste ce qu'il faut, puis vous éteignez une zone pour vérifier que la boutique survit.

@tp cloud

## Ce qu'il faut retenir

- Dans un cloud, le réseau se commande par une API. Les pièces sont celles du cours : réseau privé (VPC), sous-réseaux, routeur, traduction d'adresses, pare-feu, répartiteur.
- Choisissez des plages privées qui ne chevauchent ni le bureau ni les autres VPC.
- Une adresse flottante (ou Elastic IP) est une traduction un pour un, portée par le routeur : l'instance ne la voit pas sur ses cartes.
- 169.254.169.254 est le service de métadonnées : l'instance y apprend qui elle est. Protégez-le contre les failles SSRF.
- Un groupe de sécurité est un pare-feu à états, fait seulement d'autorisations, appliqué **hors** de la machine. Une règle peut viser un autre groupe plutôt qu'une adresse.
- Un répartiteur ne protège des pannes que s'il contrôle la santé de ses serveurs. Répartissez serveurs, répartiteur et données sur plusieurs zones.
- Un CDN sert les visiteurs depuis un cache proche ; l'anycast les y envoie en annonçant la même adresse depuis partout.

## Projet

@quiz
? Une instance a l'adresse flottante 198.51.100.30. Pourtant, ip a ne la montre nulle part. Pourquoi ?
- L'instance est mal configurée
+ L'adresse est portée par le routeur du projet, qui la traduit vers l'adresse privée
- ip a n'affiche pas les adresses publiques
= L'adresse flottante est une traduction un pour un. Pour la connaître depuis l'instance, on interroge le service de métadonnées.
? Dossou ajoute un groupe de sécurité qui refuse tout en entrée. Il lance tcpdump dans l'instance pendant qu'un ami tente de s'y connecter. Que voit-il ?
- Les paquets de son ami, marqués comme refusés
+ Rien : le groupe de sécurité jette les paquets avant qu'ils n'atteignent l'instance
- Les paquets, puis un RST envoyé par l'instance
= Le groupe de sécurité est appliqué sur la prise virtuelle, hors de la machine. Un paquet refusé n'existe pas pour elle.
? Pourquoi autoriser le port 80 « depuis le groupe lb » plutôt que « depuis 10.20.1.10 » ?
- C'est plus rapide pour le fournisseur
+ La règle reste juste si l'on ajoute un répartiteur ou si son adresse change
- Les adresses privées sont interdites dans les règles
= Une règle qui vise un groupe suit ses membres, quelles que soient leurs adresses.
? Un des deux serveurs est éteint. Les contrôles de santé ne l'ont pas encore remarqué. Qu'est-ce qui évite au visiteur une erreur 503 ?
- Le balance roundrobin
+ L'option redispatch, qui tente la dernière chance sur un autre serveur
- L'option forwardfor
= Sans redispatch, HAProxy réessaie sur le même serveur mort, puis abandonne. forwardfor ne sert qu'à transmettre l'adresse du visiteur.
? Les journaux des serveurs d'application n'affichent que l'adresse du répartiteur. Comment retrouver celle des visiteurs ?
- Elle est perdue, on ne peut pas la retrouver
+ Dans l'en-tête X-Forwarded-For que le répartiteur ajoute (option forwardfor)
- En regardant la table ARP du répartiteur
= Pour les serveurs, le client, c'est le répartiteur. Il faut qu'il transmette l'adresse d'origine dans un en-tête, et que le format du journal l'affiche.
? Qu'est-ce que l'anycast ?
- Envoyer le même paquet à tous les serveurs d'un groupe
+ Annoncer la même adresse IP depuis plusieurs endroits, pour que le routage mène chacun au plus proche
- Un protocole de cache des CDN
= C'est le routage, BGP en tête, qui fait le travail. Les serveurs racine du DNS et les résolveurs publics en vivent.
? Pourquoi une application répartie sur deux zones peut-elle quand même tomber avec une seule zone ?
- Parce que deux zones partagent toujours le même courant
+ Parce qu'un élément n'existe qu'en un exemplaire : un répartiteur unique, ou une base de données dans une seule zone
- Parce que le DNS ne connaît qu'une zone
= La redondance se vérifie élément par élément. Le maillon unique est souvent le répartiteur ou les données.

@projet titre="Une application sur deux zones" questions=7 tp=cloud

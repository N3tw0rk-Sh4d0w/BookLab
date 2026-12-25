# NAT, CGNAT et ouverture de ports

résumé: Comment une seule adresse publique sert toute une maison, comment on ouvre une porte vers un serveur, pourquoi cette porte reste parfois fermée chez les opérateurs qui partagent leurs adresses, et ce qui protège la maison quand IPv6 rend le NAT inutile.

Comptez les appareils connectés chez Sèna, à Cotonou :
- deux ordinateurs et trois téléphones ;
- la télévision, la caméra de l'entrée et la console de son petit frère.

Ça fait huit machines qui parlent à Internet, souvent en même temps. Pourtant, son fournisseur d'accès ne lui a donné qu'**une seule** adresse IPv4 publique, et c'est la box, Sô, qui la porte. Comment huit machines se partagent-elles une adresse ? Et quand Sèna installera un petit serveur pour montrer ses photos à sa famille, comment quelqu'un de dehors pourra-t-il l'atteindre ?

La réponse tient en trois lettres : **NAT**, pour *Network Address Translation*, la traduction d'adresses. Votre box en fait des milliers par jour, sans un mot. Cette séance ouvre la boîte, et vous allez faire son travail à la main.

!! [Avant de commencer] Vous devez savoir ce qu'est une adresse privée (séance [Les adresses IPv4](#/livre/couche3)), et ce qu'est un port, avec la différence entre TCP et UDP (séance [Ports, UDP et TCP](#/livre/couche4)). Le NAT joue avec les deux.

## La grande pénurie d'adresses

Une adresse IPv4 tient sur 32 bits. Cela fait 2³², soit un peu moins de 4,3 milliards de combinaisons. Une bonne partie est en plus réservée : la multidiffusion, les adresses de test, la boucle locale, les blocs privés. Il en reste moins de 3,7 milliards d'utilisables.

En 1981, quand IPv4 est né, c'était immense : Internet reliait quelques centaines d'ordinateurs. Aujourd'hui, il y a plus de huit milliards d'humains, et bien plus encore d'objets connectés. Le calcul ne tombe pas juste.

Les adresses sont distribuées en cascade :
- l'IANA, l'organisme qui gère la réserve mondiale, donne de gros blocs à cinq registres régionaux ;
- ces registres les répartissent entre les opérateurs ;
- les opérateurs, enfin, les attribuent à leurs clients.

Le registre de l'Afrique s'appelle **AFRINIC**. En février 2011, l'IANA a donné ses tout derniers blocs. Puis les registres ont épuisé les leurs, un à un : l'Asie dès 2011, l'Europe et les Amériques ensuite. AFRINIC, arrivé plus tard sur Internet, a tenu plus longtemps. Il ne distribue plus aujourd'hui que des miettes, sous conditions strictes.

Une adresse IPv4 est devenue une marchandise. Elle se revend entre entreprises, autour de quelques dizaines de dollars pièce. Un opérateur qui a un million de clients ne peut pas acheter un million d'adresses.

ii [Deux solutions, deux époques] Pour la pénurie, il y a une vraie solution : **IPv6**, qui offre 2¹²⁸ adresses, plus qu'il n'en faudra jamais. Mais changer tout Internet prend des décennies. En attendant, on a inventé une rustine : les **adresses privées**, combinées au **NAT**. Prévue pour quelques années, cette rustine tient depuis trente ans.

### Les adresses privées

En 1996, la RFC 1918 met de côté trois blocs d'adresses que tout le monde peut utiliser chez soi, sans rien demander à personne :

| Bloc | Étendue | Où on le croise |
| --- | --- | --- |
| 10.0.0.0/8 | 10.0.0.0 à 10.255.255.255 | grandes entreprises, cloud, opérateurs |
| 172.16.0.0/12 | 172.16.0.0 à 172.31.255.255 | réseaux de conteneurs (Docker), entreprises |
| 192.168.0.0/16 | 192.168.0.0 à 192.168.255.255 | presque toutes les box |

Ces adresses ont deux propriétés. D'abord, chacun peut les réutiliser : la maison de Sèna et celle de son voisin ont toutes les deux un 192.168.0.1, sans conflit, car ces deux réseaux ne se voient pas. Ensuite, **elles ne circulent jamais sur Internet**. Aucun routeur d'Internet n'a de route vers 192.168.0.0/16. Un paquet adressé là est jeté au premier routeur d'opérateur.

Ce second point crée un problème, et vous allez le voir de vos yeux.

### Une box qui ne traduit pas

Voici le réseau de Sèna. Son PC a l'adresse privée 192.168.0.1. La box, Sô, a deux cartes : une côté maison (192.168.0.254), et une côté Internet, avec l'adresse publique 82.238.22.47. De l'autre côté d'Internet, Bio a une machine en 217.70.184.38. Dans ce réseau, la box route, mais elle ne traduit pas encore. Sèna essaie de joindre Bio :

@labo nat vue=coupe node=pc1 titre="Une box qui route sans traduire"
pc1: ping -c 1 -W 1 217.70.184.38 => la demande arrive chez Bio, mais la réponse se perd

Suivez le paquet dans la vue « Coupe ». La demande traverse la box et Internet, et arrive bien chez Bio. Bio répond poliment… à 192.168.0.1, l'adresse écrite comme expéditeur. Sa réponse part vers Niger, le routeur d'Internet. Niger cherche 192.168.0.1 dans sa table de routage et ne trouve rien. Il jette le paquet. Même s'il avait une route, laquelle choisir ? Il existe des millions de 192.168.0.1 dans le monde.

L'aller passe, le retour non. Il faut donc que les paquets quittent la maison avec une adresse **publique** comme expéditeur. Ce sera celle de la box.

## La traduction d'adresses, pas à pas

L'idée est simple. Quand un paquet sort de la maison, la box **efface l'adresse source privée et écrit la sienne** à la place. Bio voit arriver un paquet de 82.238.22.47, une adresse joignable, et il y répond. La réponse revient à la box. Celle-ci doit alors faire l'opération inverse : remettre la bonne adresse privée en destination, et livrer le paquet au bon appareil.

Mais comment la box sait-elle à qui rendre la réponse ? Huit appareils parlent en même temps, et toutes les réponses arrivent à la même adresse. Pour s'y retrouver, elle tient une **table de traduction** : pour chaque connexion qui sort, elle note qui l'a ouverte, et sous quel numéro elle l'a fait sortir. Ce numéro, c'est le **port**. La vraie astuce du NAT est là : il traduit l'adresse, et au besoin le port.

Prenons un exemple. Le PC de Sèna ouvre une connexion depuis son port 51000 vers le port 80 de Bio. La box la fait sortir sous 82.238.22.47:51000, et elle le note. Le téléphone ouvre au même moment une connexion, par hasard elle aussi depuis le port 51000. La box ne peut pas réutiliser 82.238.22.47:51000, car les deux réponses seraient indiscernables. Elle prend donc un autre port, 51001, et note aussi cette ligne. Quand une réponse revient vers 82.238.22.47:51001, la ligne correspondante dit « c'est le téléphone, port 51000 ».

Jouez avec la box. Faites sortir un paquet, puis un deuxième avec le même port, et regardez la table se remplir. Essayez aussi d'entrer depuis Internet, avec puis sans redirection. Gardez le réglage « Opérateur » pour plus tard dans la séance.

@anim nat

Une adresse et un port, cela fait 65 535 connexions possibles par protocole et par correspondant. C'est largement assez pour une maison, et même pour une petite entreprise.

ii [Un peu de vocabulaire] Le mot exact pour ce que fait une box est **NAPT** (*Network Address and Port Translation*), qu'on appelle aussi **PAT** ou « NAT dynamique ». Dans la pratique, tout le monde dit simplement « NAT ». Sous Linux, quand on change la source, on parle de **SNAT** (*source NAT*) ; **MASQUERADE** en est une variante qui prend automatiquement l'adresse de la carte de sortie. Quand on change la destination, c'est du **DNAT**. Vous lirez aussi bien « le NAT » que « la NAT » : les deux se disent.

### Faites le travail de la box

Sur Linux, le NAT est géré par le noyau, dans une partie appelée **netfilter**. La commande `iptables` lui donne des ordres. Une règle de traduction de source se place dans la table `nat`, au moment où le paquet va sortir : la chaîne `POSTROUTING`. Une seule ligne suffit pour transformer la box :

```
iptables -t nat -A POSTROUTING -o eth1 -j MASQUERADE
```

Lisez-la de gauche à droite : dans la table `nat` (`-t nat`), ajoute (`-A`) à la chaîne `POSTROUTING` une règle. Elle concerne tout paquet qui sort par la carte `eth1`, celle qui donne sur Internet (`-o eth1`). Ce paquet, il faut le « masquer » (`-j MASQUERADE`) derrière l'adresse de cette carte.

La table de traduction s'appelle **conntrack** (*connection tracking*, le suivi des connexions). La commande `conntrack -L` l'affiche. Essayez :

@labo nat vue=coupe node=box titre="La box traduit"
box: iptables -t nat -A POSTROUTING -o eth1 -j MASQUERADE => une règle, et la box partage son adresse
pc1: ping -c 1 217.70.184.38 => cette fois, la réponse revient
pc1: curl -s http://217.70.184.38/ => une page Web, par le même chemin
box: conntrack -L => la mémoire de la box : chaque ligne a un aller et un retour attendu
visiteur: tail -n 2 /var/log/apache2/access.log => chez Bio, qui est venu ? 82.238.22.47, jamais 192.168.0.1

Dans la vue « Coupe », regardez la couche 3 au passage de la box : l'adresse source change à l'aller, l'adresse de destination change au retour. Puis lisez la sortie de `conntrack -L`. Chaque ligne a deux moitiés :
- la première montre le paquet tel qu'il est parti : de 192.168.0.1 vers 217.70.184.38 ;
- la seconde montre la réponse attendue, qui doit revenir vers **82.238.22.47**.

Si la seconde moitié n'était que la première à l'envers, il n'y aurait pas eu de traduction. Ici, l'écart entre les deux, c'est le NAT.

Le journal du serveur de Bio le confirme : il n'a jamais vu l'adresse de Sèna. Pour lui, toutes les visites de la maison viennent de la box.

xx [Le routage doit être allumé] Une machine Linux ne relaie pas les paquets d'une carte à l'autre par défaut. Pour en faire une box ou un routeur, il faut aussi `sysctl -w net.ipv4.ip_forward=1`. Ici, Sô est déjà réglée en routeur. Sans ce réglage, votre règle MASQUERADE ne servirait à rien : aucun paquet ne passerait d'une carte à l'autre.

Combien de temps la box garde-t-elle une ligne ? Le nombre affiché juste après le protocole est un compte à rebours, en secondes.
- Pour une connexion TCP établie, Linux attend cinq jours d'inactivité par défaut.
- Pour UDP, qui n'a pas de connexion, il attend 30 secondes, ou deux minutes si des réponses sont passées.

Les box sont souvent plus pressées, car leur mémoire est petite. C'est pour cela qu'une session SSH inactive se coupe parfois toute seule au bout d'un moment : la box a oublié la ligne. Les programmes envoient donc des paquets « keepalive » de temps en temps, pour qu'elle reste en mémoire.

ee [Et avec nftables ?] Les distributions récentes utilisent nftables, le successeur d'iptables. La même règle s'y écrit `nft add rule ip nat postrouting oifname "eth1" masquerade`, après avoir créé la table et la chaîne. La séance sur les pare-feu vous montrera nftables en détail. La logique est la même : une règle, au moment de la sortie, qui masque la source.

## Ouvrir une porte : la redirection de port

Le NAT a un effet secondaire. Une ligne n'entre dans la table que lorsqu'un paquet **sort**. Un paquet qui arrive d'Internet sans avoir été demandé ne correspond à aucune ligne. La box ne sait pas à qui le remettre, et elle le refuse.

C'est souvent ce qu'on veut : personne dehors ne peut toucher la caméra de l'entrée. Mais Sèna a un serveur Web, Ouidah, en 192.168.0.80, et elle veut que sa famille puisse le visiter. Il faut donc ajouter à la main une ligne **permanente** dans la table : « tout ce qui arrive sur le port 80 de la box, donne-le à Ouidah, port 80 ».

Cette ligne-là change la **destination** : c'est du DNAT. Elle se place à l'arrivée du paquet, avant que la box ne choisisse sa route : la chaîne `PREROUTING`. Logique : la route dépend de la destination, donc il faut la changer avant.

```
iptables -t nat -A PREROUTING -i eth1 -p tcp --dport 80 -j DNAT --to-destination 192.168.0.80:80
```

Les box l'appellent selon leur marque « redirection de ports », « NAT/PAT », « serveurs virtuels », ou en anglais *port forwarding*. Derrière le joli formulaire, c'est exactement cette ligne.

@labo nat vue=echelle node=visiteur titre="Visiter le serveur de Sèna depuis Internet"
box: iptables -t nat -A POSTROUTING -o eth1 -j MASQUERADE => la box partage son adresse
visiteur: curl -m 3 http://82.238.22.47/ => rien n'est prévu pour le port 80 : la box refuse
box: iptables -t nat -A PREROUTING -i eth1 -p tcp --dport 80 -j DNAT --to-destination 192.168.0.80:80 => la porte s'ouvre vers Ouidah
visiteur: curl -s http://82.238.22.47/ => la page d'Ouidah, servie à travers la box
box: iptables -t nat -L -n -v => les règles, avec leurs compteurs
box: conntrack -L => la ligne de Bio : la destination a été traduite

Dans la dernière sortie, la ligne de Bio se lit à l'envers de celle de Sèna. L'aller visait 82.238.22.47, et la réponse attendue vient de 192.168.0.80. Cette fois, c'est la destination qui a été traduite.

Remarquez aussi les compteurs de `iptables -L -v`. Dans la table `nat`, seul le **premier** paquet de chaque connexion passe par les règles. Les suivants sont traduits d'office, d'après la ligne de conntrack. Le NAT décide une fois par connexion, pas une fois par paquet.

Maintenant, à vous : configurez la box de A à Z.

@tp nat

### Ce qu'une redirection ne fait pas

Une redirection a des limites qu'il faut connaître.

- **Un port, une machine.** Le port 80 de la box ne peut mener qu'à une seule machine. Si Sèna a deux serveurs Web, le second devra se contenter d'un autre port, par exemple 8080, ou passer par un « proxy inverse » qui trie les visites selon le nom du site (vous le verrez à la séance sur le Web).
- **Une adresse fixe pour la machine.** La règle vise 192.168.0.80. Si le serveur reçoit une autre adresse au prochain démarrage, la porte mène dans le vide. On réserve donc son adresse dans le serveur DHCP de la box.
- **La porte est ouverte à tout Internet.** Dans les minutes qui suivent l'ouverture, des robots viennent tester le port. Ils cherchent un mot de passe faible, un logiciel pas à jour. Le serveur doit être à jour et bien configuré.
- **Depuis la maison, l'adresse publique ne marche pas toujours.** Que se passe-t-il si Sèna tape 82.238.22.47 depuis son propre PC ? Le paquet monte à la box, qui doit le retraduire vers l'intérieur. Certaines box le font (on appelle ça le *hairpinning*, ou NAT loopback), d'autres non. On contourne le problème avec un nom DNS qui donne l'adresse privée à l'intérieur.

xx [La « DMZ » des box] Beaucoup de box proposent une option « DMZ » ou « hôte exposé ». Elle envoie à une seule machine **tout** ce qui arrive sans avoir été demandé, sur tous les ports. C'est très pratique pour un jeu capricieux, mais la machine devient alors aussi exposée que si elle était branchée directement sur Internet. N'activez cette option que pour un équipement conçu pour ça, et jamais pour un PC de tous les jours.

## Quand les deux côtés sont derrière un NAT

Une visio entre Sèna et sa cousine à Lyon pose un vrai casse-tête : chacune est derrière sa box. Aucune des deux ne peut « entrer » chez l'autre, puisque les deux box refusent ce qui n'a pas été demandé. Pourtant, la visio marche. Comment ?

Les applications utilisent un ensemble de techniques appelé **ICE** (RFC 8445), qui s'appuie sur deux types de serveurs :

1. **STUN** : chaque téléphone demande à un serveur sur Internet « sous quelle adresse et quel port tu me vois ? ». Il découvre ainsi sa propre traduction, par exemple 82.238.22.47:51001.
2. Les deux téléphones s'échangent ces adresses publiques par le serveur de l'application. Puis ils s'envoient des paquets UDP **en même temps**, l'un vers l'autre. Le paquet qui sort de chez Sèna crée une ligne dans sa box. Le paquet qui arrive de Lyon tombe alors sur cette ligne, et il passe. On appelle ça le « perçage de trou » (*hole punching*).
3. **TURN** : si ça échoue, les deux passent par un serveur relais, qui fait suivre tout le flux. Ça marche toujours, mais c'est plus lent et ça coûte de la bande passante.

Le perçage échoue avec les NAT les plus stricts, dits **symétriques**. Ceux-là choisissent un port de sortie différent pour chaque correspondant : l'adresse découverte grâce à STUN ne vaut alors que pour le serveur STUN lui-même. C'est ce que mesurent les consoles de jeu quand elles annoncent un « type de NAT » ouvert, modéré ou strict.

Il existe aussi des protocoles qui permettent à un programme de **demander lui-même** une redirection à la box : UPnP, NAT-PMP et son successeur PCP. Une console ou un logiciel de partage les utilise pour ouvrir ses ports tout seul. C'est pratique, mais un logiciel malveillant peut faire de même. Si personne n'en a besoin chez vous, désactivez UPnP dans la box.

## CGNAT : quand l'opérateur partage aussi

Les opérateurs ont le même problème que les maisons, en plus grand : trop de clients, pas assez d'adresses. Leur réponse est la même. Ils ne donnent plus d'adresse publique à chaque box, mais une adresse **partagée**, puis ils traduisent une seconde fois, dans leurs propres équipements. On appelle ça le **CGNAT** (*Carrier-Grade NAT*, le NAT « de qualité opérateur »), ou NAT444, puisque l'IPv4 est traduit deux fois.

Pour ces adresses intermédiaires, un bloc spécial a été réservé en 2012 par la RFC 6598 : **100.64.0.0/10**, de 100.64.0.0 à 100.127.255.255. Il n'est pas « privé » au sens de la RFC 1918, pour ne pas entrer en conflit avec les réseaux des maisons, mais il ne circule pas non plus sur Internet.

Ce partage est la règle sur les réseaux mobiles. Votre téléphone en 4G ou en 5G n'a presque jamais d'adresse IPv4 publique. Il est aussi de plus en plus courant sur la fibre et l'ADSL, surtout chez les nouveaux opérateurs.

Voici le réseau de Sèna, chez un opérateur qui fait du CGNAT :
- la box, Sô, n'a plus que l'adresse 100.64.0.47 ;
- Codjo, un autre client du même opérateur, est juste à côté, en 100.64.0.52 ;
- Sota, l'équipement de l'opérateur, porte l'adresse publique 82.238.22.47, qu'il partage entre tous les deux.

@labo cgnat vue=reseau node=box titre="Deux clients, une seule adresse"
box: ip -br a => côté opérateur, une adresse en 100.64 : ce n'est pas une adresse publique
pc1: curl -s http://217.70.184.38/ => Sèna sort : deux traductions, d'abord la box, puis Sota
voisin: curl -s http://217.70.184.38/ => Codjo, un autre client, sort aussi
visiteur: tail -n 2 /var/log/apache2/access.log => chez Bio : deux visites, la même adresse
cgn: conntrack -L => la table de l'opérateur : Sèna et Codjo, côte à côte

Dans le journal de Bio, Sèna et Codjo ont **la même adresse**. Rien ne permet de les distinguer, sinon le port source, que les serveurs Web ne notent presque jamais. Cela a des conséquences très concrètes :
- si Codjo se fait bannir d'un site pour avoir abusé, Sèna peut être bannie avec lui ;
- certains sites soupçonnent ce trafic partagé et multiplient les captchas ;
- pour retrouver un abonné à partir d'une adresse, l'opérateur doit connaître l'adresse, le port **et** l'heure exacte. C'est pour cela que la loi lui impose souvent de garder ces journaux.

Et surtout, il y a la redirection de port. Sèna peut écrire la règle DNAT sur sa box, sans erreur… et elle ne servira à rien. Les visiteurs d'Internet ne connaissent que 82.238.22.47, l'adresse de Sota. Leur paquet arrive chez l'opérateur, qui n'a aucune ligne pour lui, et il le refuse. La box ne le voit jamais passer.

Comment savoir si on est derrière un CGNAT ? Comparez deux adresses :
- celle que la box affiche dans sa page d'état, côté Internet ;
- celle que voient les sites. Un service comme ifconfig.me vous la donne, avec `curl ifconfig.me`.

Si les deux diffèrent, ou si celle de la box commence par 100.64 à 100.127 (parfois par 10.), vous êtes derrière un NAT d'opérateur.

Les solutions, de la plus simple à la plus technique :

1. **IPv6.** Si l'opérateur fournit IPv6, et c'est presque toujours le cas avec un CGNAT, chaque machine a une adresse publique, sans traduction. Le serveur est joignable directement, par tous les visiteurs qui ont eux aussi IPv6.
2. **Demander une adresse IPv4 publique** à l'opérateur. Certains l'offrent gratuitement sur simple demande, d'autres la facturent comme une option.
3. **Un tunnel vers une machine qui a une adresse publique** : une petite machine louée dans un centre de données, reliée à la maison par un VPN comme WireGuard. Les visiteurs arrivent sur la machine louée, qui fait suivre par le tunnel. C'est la méthode des services de « tunnel » clé en main. Vous la construirez à la séance sur les VPN.

ii [Un monde de plus en plus en IPv6] Certains opérateurs mobiles vont plus loin. Ils ne donnent **plus du tout** d'IPv4 aux téléphones, seulement de l'IPv6. Pour joindre les sites encore en IPv4 seul, leur réseau fait une traduction d'IPv6 vers IPv4 (**NAT64**, avec l'aide d'un DNS spécial, le **DNS64**). Les applications ne voient rien. D'autres opérateurs fixes font l'inverse : leurs box n'ont que de l'IPv6, et l'IPv4 voyage dans un tunnel jusqu'au CGNAT de l'opérateur (c'est le **DS-Lite**). Dans les deux cas, IPv4 devient un service de dépannage, porté par IPv6.

## IPv6 : plus de NAT, mais un pare-feu

En IPv6, chaque maison reçoit de son opérateur un bloc entier, souvent un /56 ou un /48. Cela représente des milliards de milliards d'adresses publiques. Chaque appareil a la sienne. Il n'y a donc plus aucune raison de traduire : le paquet qui sort du PC de Sèna porte sa vraie adresse, et la réponse revient directement à lui. Tout redevient simple, comme au début d'Internet.

Mais une question se pose aussitôt. Avec IPv4, la caméra de l'entrée était « protégée » par le NAT : personne ne pouvait l'atteindre sans redirection. En IPv6, elle a une adresse publique. N'importe qui peut-il lui parler ?

Regardez ce qui se passe quand l'opérateur de Sèna fournit IPv6 et que la box ne filtre rien :

@labo cgnat vue=coupe node=visiteur titre="IPv6 sans pare-feu : tout est ouvert"
visiteur: curl -s http://[2001:db8:cafe::80]/ => le site d'Ouidah, joint directement, sans aucune redirection
visiteur: nc -zv -w 2 2001:db8:cafe::80 22 => SSH aussi est ouvert à tout Internet
box: ip6tables -L -n => aucune règle IPv6 : tout passe

C'est le point clé de cette séance. **Le NAT n'a jamais été un pare-feu.** Il protégeait par accident, parce qu'il ne savait pas à qui remettre un paquet inattendu. Ce qui protège vraiment, c'est une règle claire : laisser passer les réponses aux demandes parties de la maison, et refuser le reste. C'est un **pare-feu à états** (*stateful*). Il utilise la même mémoire, conntrack, mais sans rien traduire.

Toutes les box sérieuses font exactement cela en IPv6. Écrit avec `ip6tables`, le frère d'`iptables` pour IPv6, cela donne cinq lignes, dans cet ordre :

```
ip6tables -A FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
ip6tables -A FORWARD -p ipv6-icmp -j ACCEPT
ip6tables -A FORWARD -i eth0 -j ACCEPT
ip6tables -A FORWARD -d 2001:db8:cafe::80 -p tcp --dport 80 -j ACCEPT
ip6tables -P FORWARD DROP
```

1. Les réponses aux connexions déjà connues passent (états ESTABLISHED et RELATED).
2. ICMPv6 passe. Ne le bloquez jamais en entier : IPv6 en a besoin, par exemple pour signaler qu'un paquet est trop gros (ce message s'appelle *Packet Too Big*).
3. Tout ce qui sort de la maison (entrée par `eth0`, la carte côté maison) passe.
4. Seul le port 80 d'Ouidah est ouvert depuis dehors. C'est l'équivalent IPv6 de la redirection : on ouvre, sans rien traduire.
5. Tout le reste est refusé, par la politique par défaut.

Faites tout le parcours, du CGNAT jusqu'au pare-feu IPv6 :

@tp cgnat

xx [iptables ne voit pas IPv6] `iptables` et `ip6tables` gèrent deux jeux de règles séparés. Une machine qui a les deux protocoles, mais qui n'est protégée que par `iptables`, est grande ouverte en IPv6. C'est une erreur classique sur les serveurs. nftables règle ce problème avec une famille `inet`, qui couvre les deux protocoles à la fois.

ee [Le NAT existe aussi en IPv6] Il existe des traductions IPv6 vers IPv6 (NAT66, NPTv6), utiles dans quelques cas très particuliers, comme un site relié à deux opérateurs. Pour une maison ou une entreprise ordinaire, c'est déconseillé. On perdrait tout ce qu'IPv6 apporte, pour une protection qu'un pare-feu donne mieux.

## Ce qu'il faut retenir

- Les adresses IPv4 manquent. Les maisons utilisent donc des **adresses privées** (10/8, 172.16/12, 192.168/16), qui ne circulent pas sur Internet.
- Le **NAT** de la box remplace l'adresse source privée par son adresse publique, et change le port si besoin. Il note chaque connexion dans une **table** (conntrack), pour rendre les réponses au bon appareil.
- Sous Linux : `iptables -t nat -A POSTROUTING -o eth1 -j MASQUERADE` pour partager une adresse, et `conntrack -L` pour lire la table.
- Une **redirection de port** (DNAT, chaîne PREROUTING) ouvre une porte vers une machine : un port, une machine, et une porte ouverte à tout Internet.
- Les applications traversent les NAT avec **STUN**, **TURN** et **ICE**. UPnP permet aux programmes d'ouvrir des ports tout seuls : à désactiver si on n'en a pas besoin.
- Avec un **CGNAT**, l'opérateur traduit une seconde fois, avec des adresses en **100.64.0.0/10**. Plusieurs clients partagent une adresse publique, et une redirection sur la box ne sert plus à rien.
- **IPv6** rend le NAT inutile : chaque machine a une adresse publique. Ce qui protège alors la maison, c'est un **pare-feu à états**, qui laisse passer les réponses et refuse le reste.
- Le NAT n'est pas un pare-feu. Il protège par accident, et seulement en IPv4.

## Pour vérifier

@quiz
? Le PC de Sèna (192.168.0.1) envoie un ping à un serveur d'Internet, à travers une box qui route sans traduire. Que se passe-t-il ?
- Le ping est refusé par la box
+ La demande arrive, mais la réponse, adressée à 192.168.0.1, est jetée par le premier routeur d'Internet
- Tout fonctionne, car la box connaît le PC
= Les adresses privées n'ont aucune route sur Internet. Sans traduction, l'aller passe et le retour se perd.
? Deux appareils de la maison ouvrent en même temps une connexion depuis le même port source, 51000. Comment la box s'en sort-elle ?
- Elle refuse la seconde connexion
+ Elle fait sortir la seconde sous un autre port, et note la correspondance dans sa table
- Elle mélange les réponses, et l'une des deux échoue
= C'est le rôle des ports dans le NAT : une seule adresse publique, mais des dizaines de milliers de ports pour distinguer les connexions.
? Dans quelle chaîne place-t-on une redirection de port (DNAT), et pourquoi ?
+ PREROUTING : la destination doit changer avant que la machine choisisse la route
- POSTROUTING : on connaît alors la carte de sortie
- INPUT : le paquet est destiné à la box
= La route dépend de la destination. Il faut donc la réécrire avant le choix de route. La traduction de source, elle, se fait en POSTROUTING.
? La box de Sèna affiche l'adresse 100.72.14.9 côté Internet, et une redirection du port 80 ne marche pas. Pourquoi ?
- La règle de redirection est mal écrite
- Le port 80 est interdit aux particuliers
+ L'opérateur fait du CGNAT : les visiteurs arrivent sur son équipement, qui n'a aucune ligne pour eux
= 100.64.0.0/10 est réservé au CGNAT. La seule adresse publique est celle de l'opérateur, et la box ne voit jamais les paquets des visiteurs.
? En IPv6, qu'est-ce qui empêche un inconnu de joindre la caméra de la maison ?
- Le NAT de la box, comme en IPv4
+ Le pare-feu à états de la box, qui ne laisse entrer que les réponses aux demandes sorties
- Rien, c'est impossible à protéger
= IPv6 n'a pas besoin de NAT, et le NAT n'a jamais été un pare-feu. La protection vient d'une règle explicite : réponses acceptées, le reste refusé.
? Une visio entre deux maisons derrière un NAT fonctionne. Comment les deux téléphones se trouvent-ils ?
- La box de chacun ouvre automatiquement tous les ports
+ Ils découvrent leur adresse publique grâce à un serveur STUN, puis s'envoient des paquets en même temps pour « percer » leur NAT, avec un relais TURN en dernier recours
- Ils passent toujours par le serveur de l'application
= C'est la méthode ICE, utilisée par toutes les applications de visio et par WebRTC dans les navigateurs.

@projet titre="Rendre un serveur joignable, avec ou sans CGNAT" questions=5 tp=nat,cgnat

# ARP, NDP et ICMP

résumé: Les petits protocoles sans qui IP ne marcherait pas : ARP et NDP, qui trouvent l'adresse MAC d'une adresse IP, et ICMP, qui rapporte les erreurs. Avec les outils qui s'en servent : ping, traceroute, mtr et tracepath.

Pendant la séance sur le routage, une phrase est revenue sans cesse : « la machine demande la MAC par ARP ». Et quand un paquet n'arrivait pas, un message apparaissait : `Destination Host Unreachable`, ou `Time to live exceeded`. Qui pose cette question ARP ? Qui écrit ces messages d'erreur ?

Ce sont trois petits protocoles discrets, qui travaillent dans l'ombre d'IP :

- **ARP**, qui trouve l'adresse MAC qui correspond à une adresse IPv4 ;
- **NDP**, qui fait la même chose en IPv6, et bien plus ;
- **ICMP**, le service de messagerie du réseau, qui prévient quand quelque chose se passe mal.

Vous ne les configurez presque jamais. Mais quand un réseau tombe en panne, ce sont eux qui vous disent pourquoi. Et `ping`, `traceroute` et `mtr`, les trois outils de diagnostic que tout le monde utilise, ne sont que des façons astucieuses de les faire parler.

## ARP : de l'adresse IP à l'adresse MAC

### Deux adresses, un seul envoi

Rappelez-vous les deux niveaux. Pour livrer une trame sur un réseau local, le switch a besoin d'une **adresse MAC**. Mais quand vous tapez `ping 192.168.0.2`, vous donnez une **adresse IP**. Entre les deux, il manque un traducteur.

Ce traducteur, c'est **ARP** (*Address Resolution Protocol*). Il ne sert qu'à une chose : répondre à la question « quelle est l'adresse MAC de la machine qui porte telle adresse IP, sur mon réseau ? ». ARP est né en 1982, et il n'a presque pas changé depuis.

### La question à tout le monde, la réponse à un seul

La machine qui cherche ne sait pas à qui s'adresser. Alors elle crie dans la pièce. Elle envoie une **requête ARP** à l'adresse MAC de diffusion, `ff:ff:ff:ff:ff:ff`. Le switch la recopie sur tous ses ports, et toutes les machines du réseau la reçoivent :

> « Qui a l'adresse 192.168.0.2 ? Répondez à 192.168.0.1, dont la carte est 08:00:27:3c:11:0a. »

Toutes les machines lisent la question. Celles qui ne portent pas 192.168.0.2 l'ignorent. Celle qui la porte répond, mais **seulement à celle qui a demandé**, directement à sa MAC, puisqu'elle la connaît désormais :

> « 192.168.0.2, c'est moi. Ma carte est 08:00:27:00:68:8a. »

Le message ARP voyage directement dans une trame Ethernet, avec le type `0x0806`. Il n'y a pas d'en-tête IP : ARP travaille juste en dessous. Il ne fait que 28 octets :

@bande Type de matériel : Ethernet:2 | Type de protocole : IPv4:2 | Longueurs des adresses : 6 et 4:2 | Opération : question ou réponse:2 | MAC de l'expéditeur:2 | IP de l'expéditeur:3 | MAC cherchée (vide):2 | IP cherchée:3

Regardez-le en vrai. Sèna (192.168.0.1) parle à Codjo (192.168.0.2), et `tcpdump` écoute pendant ce temps. Avant le ping, son cache ARP est vide. Après, il contient la carte de Codjo.

@labo simple vue=reseau node=a titre="Une question ARP, en vrai"
a: ip neigh => le cache ARP de Sèna : vide pour l'instant
a: tcpdump -n -c 2 arp & sleep 0.1; ping -c 1 192.168.0.2 => la question à tous, puis la réponse
a: ip neigh => la carte de Codjo est maintenant connue

### Le cache ARP

Poser la question à chaque paquet serait du gaspillage : le réseau serait noyé sous les diffusions. Alors chaque machine garde les réponses dans un **cache**, la table des voisins. Sous Linux, `ip neigh` l'affiche. Sous Windows, c'est `arp -a`, ou `Get-NetNeighbor` en PowerShell.

Chaque entrée a un état, et ces états racontent une histoire :

| État | Ce que ça veut dire |
| REACHABLE | Le voisin a été vu il y a peu. On lui fait confiance. |
| STALE | Pas de nouvelles depuis un moment (environ 30 secondes). On garde l'entrée, mais on vérifiera au prochain envoi. |
| DELAY, PROBE | Vérification en cours : on lui renvoie une question, directement à sa MAC. |
| INCOMPLETE | Question posée, pas encore de réponse. |
| FAILED | Trois questions, aucune réponse. La machine est absente. |
| PERMANENT | Entrée écrite à la main. Elle ne change jamais. |

Quand une entrée finit en **FAILED**, les paquets en attente sont jetés, et vous voyez apparaître `Destination Host Unreachable`. C'est la réponse à une énigme de la séance précédente : ce message veut dire « la route était bonne, mais personne n'a répondu à la question ARP au bout du chemin ».

### ARP gratuit et détection de doublon

Il existe une forme étrange d'ARP : la machine pose la question **sur sa propre adresse**. On l'appelle l'**ARP gratuit** (*gratuitous ARP*). Elle sert à deux choses :

- **annoncer** : « 192.168.0.50, c'est moi, mettez vos caches à jour ». C'est ce que fait un serveur de secours qui reprend l'adresse d'un serveur tombé en panne ;
- **vérifier** : avant d'utiliser une adresse, la machine demande si quelqu'un la porte déjà. Si quelqu'un répond, il y a un conflit d'adresses. Windows affiche alors « Conflit d'adresses IP détecté ».

L'outil `arping` pose des questions ARP à la main. Avec `-D`, il fait cette détection de doublon. La question part avec l'adresse 0.0.0.0, comme si la machine n'avait pas encore d'adresse.

@labo maison vue=reseau node=moi titre="Poser la question ARP à la main"
moi: arping -c 2 192.168.0.254 => la box répond, même si elle refusait les pings
moi: arping -D -c 1 192.168.0.51 => 192.168.0.51 est-elle déjà prise ? Oui : quelqu'un répond
moi: arping -D -c 1 192.168.0.77 => et 192.168.0.77 ? Personne : elle est libre

ii `arping` a un autre avantage : un pare-feu peut bloquer le ping, mais une machine ne peut pas refuser de répondre à ARP sans se couper du réseau. C'est l'outil idéal pour savoir si une machine est **vraiment** allumée sur votre réseau local.

## Un voyage complet, au ralenti

Vous avez maintenant toutes les pièces. Suivons un seul ping, de Sèna (192.168.0.1) à Yao (192.168.1.2), de l'autre côté du routeur Ouémé. Lancez-le dans la vue en coupe, puis lisez les étapes.

@labo simple vue=coupe node=a titre="Un ping entre deux réseaux, au ralenti"
a: ping -c 1 192.168.1.2 => à suivre étape par étape avec le texte ci-dessous
r1: ip neigh => Ouémé a appris deux cartes : celle de Sèna et celle de Yao

**1. Sèna décide.** 192.168.1.2 n'est pas sur son réseau : le ET avec son masque /24 donne 192.168.1.0, pas 192.168.0.0. Sa table de routage dit : passer par 192.168.0.254. Elle demande par ARP la MAC d'Ouémé, puis fabrique cette trame :

@bande MAC destination : Ouémé:2 | MAC source : Sèna:2 | Type IPv4:2 | IP source 192.168.0.1:3 | IP destination 192.168.1.2:3 | TTL 64:3 | Question ping:3 | CRC:2

**2. Le switch Ganhi livre.** Il lit la MAC de destination, trouve le port d'Ouémé dans sa table, et y envoie la trame. Il ne regarde pas l'adresse IP : ce n'est pas son travail.

**3. Ouémé route.** Il voit sa propre MAC en destination, donc il accepte la trame et l'ouvre. L'IP de destination n'est pas la sienne : il doit faire suivre. Il retire 1 au TTL (64 devient 63). Dans sa table, 192.168.1.0/24 est branché sur sa carte eth1. Il demande par ARP la MAC de Yao, puis fabrique une **nouvelle** trame :

@bande MAC destination : Yao:2 | MAC source : Ouémé (eth1):2 | Type IPv4:2 | IP source 192.168.0.1:3 | IP destination 192.168.1.2:3 | TTL 63:3 | Question ping:3 | CRC:2

Comparez les deux trames. Les MAC ont changé toutes les deux. Les IP n'ont pas bougé. Seul le TTL a baissé.

**4. Le switch Dantokpa livre** la trame à Yao.

**5. Yao répond.** La MAC est la sienne, l'IP aussi : le paquet est pour lui. Il le donne à ICMP, qui fabrique la réponse. Pour la renvoyer vers 192.168.0.1, qui n'est pas sur son réseau, Yao passe par sa passerelle, Ouémé. Il connaît déjà sa MAC : Ouémé l'a mise dans sa question ARP de l'étape 3, et Yao l'a retenue au passage. Toute l'histoire recommence, dans l'autre sens.

ii Retenez ce petit détail de l'étape 5 : quand une machine reçoit une question ARP qui lui est destinée, elle en profite pour noter l'adresse de celui qui demande. Cela évite une deuxième question pour la réponse.

## L'usurpateur : quand ARP se fait berner

ARP a été conçu en 1982, pour des réseaux où tout le monde se faisait confiance. Il a un défaut énorme : **il ne vérifie rien**. Une machine qui reçoit une réponse ARP la croit, même si elle n'a rien demandé, et même si la réponse est fausse.

Un attaquant branché sur le même réseau peut donc envoyer à Ama ce mensonge : « 192.168.0.3, c'est ma carte ». Ama met son cache à jour. Désormais, tout ce qu'elle envoie à Koffi part chez l'attaquant. S'il fait la même chose avec Koffi, il se place **au milieu** de leur conversation, sans qu'aucun des deux ne s'en aperçoive. C'est l'**empoisonnement de cache ARP**, la porte d'entrée de l'attaque de l'**homme du milieu** (*man in the middle*).

xx [Uniquement sur vos propres réseaux] Le TP qui suit se déroule dans un réseau simulé, pour comprendre l'attaque et savoir la reconnaître. Intercepter les communications d'autrui sur un vrai réseau est un délit, au Bénin comme en France et presque partout ailleurs, même « pour voir ».

@tp arp

### Se protéger, en 2026

La bonne nouvelle, c'est que cette attaque rapporte beaucoup moins qu'avant.

- **Le chiffrement est partout.** En 2026, la quasi-totalité du Web passe par HTTPS. L'attaquant voit passer les paquets, mais il ne peut ni les lire ni les modifier sans que le navigateur ne hurle. Il voit encore à qui vous parlez, mais plus ce que vous dites.
- **Les switchs d'entreprise vérifient.** La fonction *Dynamic ARP Inspection* compare chaque réponse ARP à la liste des adresses distribuées par le serveur DHCP. Les mensonges sont jetés à l'entrée du port.
- **Le Wi-Fi isole.** Sur un réseau public bien réglé, l'isolation des clients empêche les appareils de se parler entre eux.
- **Pour les machines critiques**, une entrée ARP fixe (`arp -s`, ou `ip neigh add … nud permanent`) ne peut pas être modifiée par un message.
- **Pour surveiller**, des outils comme `arpwatch` signalent toute MAC qui change pour une même adresse.

## NDP : ARP, version IPv6

IPv6 n'utilise pas ARP. Il le remplace par **NDP** (*Neighbor Discovery Protocol*), qui fait le même travail et plusieurs autres. NDP n'est pas un protocole à part : ce sont des messages **ICMPv6**, transportés dans des paquets IPv6.

| Message | Type ICMPv6 | Rôle |
| Sollicitation de routeur (RS) | 133 | « Y a-t-il un routeur ici ? » |
| Annonce de routeur (RA) | 134 | « Je suis le routeur, voici le préfixe du réseau. » C'est ce qui permet le SLAAC. |
| Sollicitation de voisin (NS) | 135 | « Qui a cette adresse IPv6 ? » L'équivalent de la question ARP. |
| Annonce de voisin (NA) | 136 | « C'est moi, voici ma MAC. » L'équivalent de la réponse ARP. |
| Redirection | 137 | « Pour cette destination, il y a un meilleur routeur. » |

La grande différence, c'est que la question n'est **pas diffusée à tout le monde**. IPv6 n'a pas de diffusion. La question part vers un groupe **multicast** fabriqué à partir des 24 derniers bits de l'adresse cherchée : l'adresse « multicast de nœud sollicité ». Pour chercher `2001:db8:1::a00:27ff:fe00:688a`, on écrit à `ff02::1:ff00:688a`. Seules les machines dont l'adresse finit par ces 24 bits écoutent ce groupe, c'est-à-dire presque toujours une seule. Les autres ne sont même pas dérangées.

NDP sert aussi à la **détection d'adresse dupliquée** (DAD). Avant d'utiliser une adresse qu'elle vient de se fabriquer, une machine envoie une sollicitation pour cette adresse. Si quelqu'un répond, elle en choisit une autre.

Les outils `rdisc6` et `ndisc6` posent ces questions à la main : `rdisc6` sollicite le routeur, `ndisc6` cherche un voisin. Ce sont l'équivalent IPv6 d'`arping`.

@labo ipv6 vue=coupe node=pc1 titre="NDP : chercher un voisin en IPv6"
pc1: ip -6 neigh => la table des voisins IPv6 : vide
pc1: rdisc6 eth0 => sollicitation du routeur (RS), et son annonce (RA) en retour
pc1: ndisc6 fe80::a00:27ff:fe00:a704 eth0 => sollicitation de voisin (NS) vers le routeur, et sa réponse (NA)
pc1: ip -6 neigh => le routeur est maintenant dans la table

!! [Les mêmes faiblesses qu'ARP] NDP ne vérifie pas plus les réponses qu'ARP. Un attaquant peut se faire passer pour un voisin, ou pire, pour le routeur, en envoyant de fausses annonces RA. Les switchs d'entreprise ont une protection dédiée, le *RA Guard*, qui n'autorise les annonces de routeur que sur le port du vrai routeur.

## ICMP : le service de messagerie du réseau

IP est un protocole « au mieux » : il essaie de livrer, mais il ne promet rien, et il ne prévient personne quand il échoue. Si un routeur jette un paquet, l'expéditeur attendrait sans fin. Il faut quelqu'un pour rapporter les problèmes. C'est le rôle d'**ICMP** (*Internet Control Message Protocol*).

ICMP voyage **dans** des paquets IP (le champ Protocole vaut 1). Mais on le range quand même dans la couche 3, parce qu'il est au service d'IP : il ne transporte pas les données d'une application.

Un message ICMP a deux champs principaux : un **type**, qui dit de quoi il s'agit, et un **code**, qui précise. Voici ceux qu'il faut connaître :

| Type | Code | Nom | Quand ? |
| 8 | 0 | Echo Request | La question de `ping`. |
| 0 | 0 | Echo Reply | Sa réponse. |
| 3 | 0 | Net Unreachable | Un routeur n'a aucune route vers ce réseau. |
| 3 | 1 | Host Unreachable | La route est bonne, mais la machine finale ne répond pas à ARP. |
| 3 | 3 | Port Unreachable | La machine est là, mais aucun programme n'écoute sur ce port UDP. |
| 3 | 4 | Fragmentation Needed | Paquet trop gros pour un lien, et interdiction de le découper. |
| 3 | 13 | Administratively Prohibited | Un pare-feu a refusé, et il le dit poliment. |
| 5 | 0 ou 1 | Redirect | « Il y a un meilleur routeur que moi pour cette destination. » |
| 11 | 0 | Time Exceeded | Le TTL est tombé à 0 en route. |

Un message d'erreur ICMP contient toujours le **début du paquet qui a posé problème** : son en-tête IP et ses 8 premiers octets. C'est ainsi que l'expéditeur sait quelle question a échoué. Et il y a une règle de politesse : on n'envoie **jamais** d'erreur ICMP à propos d'une autre erreur ICMP, sinon deux machines pourraient se renvoyer des erreurs à l'infini.

En IPv6, ICMPv6 reprend les mêmes idées avec d'autres numéros : 128 et 129 pour l'echo, 1 pour « destination injoignable », 2 pour « paquet trop gros », 3 pour « temps dépassé ».

Provoquez trois échecs différents, et lisez qui répond, et ce qu'il dit :

@labo simple vue=reseau node=a titre="Trois façons de ne pas arriver"
a: ping -c 1 192.168.1.99 => personne ne porte cette adresse : Host Unreachable
a: ping -c 1 8.8.8.8 => Ouémé n'a aucune route vers ce réseau : Net Unreachable
a: traceroute -n -q 1 192.168.1.1 => le TTL qui expire, puis un port fermé à l'arrivée

Remarquez la source des messages d'erreur : `From 192.168.0.254`. Ce n'est pas la destination qui répond, puisqu'elle est injoignable. C'est le routeur qui a constaté le problème.

### La redirection : « il y a plus court »

Un cas curieux. Akouvi (192.168.1.1) veut joindre Fifamè (10.0.1.2). Sa seule passerelle est Ouémé. Mais Ouémé, en regardant sa table, voit que le meilleur chemin passe par Zou, qui est **sur le même réseau qu'Akouvi**. Il fait suivre le premier paquet, puis il prévient Akouvi : « la prochaine fois, passe directement par Zou ». C'est un message **Redirect**, type 5.

@labo quatre vue=reseau node=b titre="« Il y a plus court ! »"
b: ping -c 2 10.0.1.2 => Ouémé fait suivre, puis envoie une redirection
b: ip route get 10.0.1.2 => Akouvi a retenu le conseil : elle passe maintenant par Zou

ii Un attaquant pourrait lui aussi envoyer de fausses redirections pour détourner le trafic. C'est pourquoi les serveurs les ignorent souvent (`net.ipv4.conf.all.accept_redirects=0`). Les routeurs, eux, ne les acceptent jamais.

## ping, en détail

`ping` envoie des Echo Request et attend les Echo Reply. C'est l'outil le plus simple du monde, et pourtant il dit beaucoup de choses quand on sait le lire.

```
64 bytes from 203.0.113.6: icmp_seq=1 ttl=60 time=19.8 ms
```

- **64 bytes** : la taille de la réponse, 56 octets de données plus 8 d'en-tête ICMP ;
- **icmp_seq=1** : le numéro de la question. Un trou dans la suite (1, 2, 4…) veut dire qu'une réponse s'est perdue ;
- **ttl=60** : le TTL restant **dans la réponse**. Le serveur est parti de 64, et la réponse a donc traversé 4 routeurs. Un TTL proche de 128 trahit souvent un Windows, proche de 255 un équipement réseau ;
- **time=19.8 ms** : le temps d'aller-retour.

Les options les plus utiles, qui diffèrent entre Linux et Windows :

| Pour… | Linux | Windows |
| Envoyer N questions | `-c N` | `-n N` |
| Choisir la taille des données | `-s 1400` | `-l 1400` |
| Choisir le TTL de départ | `-t 5` | `-i 5` |
| Interdire le découpage (bit DF) | `-M do` | `-f` |
| Attendre au plus N secondes la réponse | `-W N` | `-w` en millisecondes |
| Forcer IPv4 ou IPv6 | `-4`, `-6` | `-4`, `-6` |
| Ping sans fin | par défaut, Ctrl+C pour arrêter | `-t` |

ee [Un ping qui échoue ne prouve rien] Beaucoup de machines ne répondent pas au ping : Windows le bloque par défaut, et de nombreux serveurs et routeurs aussi. Une machine peut très bien fonctionner en ignorant vos pings. Pour savoir si un **service** répond, testez son port : `nc -zv serveur 443` sous Linux, `Test-NetConnection serveur -Port 443` sous Windows.

## traceroute, mtr et tracepath : voir le chemin

### L'astuce du TTL

`traceroute` détourne le TTL avec malice. Il envoie un premier paquet avec un TTL de 1. Le premier routeur le reçoit, retire 1, tombe à 0, jette le paquet et renvoie un message **Time Exceeded**… en signant de son adresse. Voilà le premier routeur démasqué. Puis traceroute recommence avec un TTL de 2, qui démasque le deuxième routeur. Et ainsi de suite, jusqu'à la destination.

Selon le système, la sonde n'est pas la même :

- sous **Linux**, `traceroute` envoie des paquets **UDP** vers des ports improbables (33434 et suivants). À l'arrivée, aucun programme n'écoute sur ces ports, et la destination répond « port injoignable » (type 3, code 3) : c'est le signal qu'on est arrivé ;
- sous **Windows**, `tracert` envoie des **Echo Request**, et l'arrivée est signalée par un Echo Reply. Sous Linux, l'option `-I` fait pareil ;
- quand un pare-feu bloque tout ça, `traceroute -T -p 443` sonde avec des débuts de connexion TCP vers le port du Web, qui passent presque partout.

Chaque étape est sondée trois fois, d'où les trois temps par ligne. Une étoile `*` veut dire « pas de réponse à cette sonde ». Une ligne de trois étoiles au milieu d'un chemin qui marche n'est **pas** une panne : ce routeur a simplement choisi de ne pas répondre aux sondes.

@labo maison vue=reseau node=moi titre="Faire mourir des paquets, pour voir le chemin"
moi: traceroute -n -q 1 www.reseau.fr => une sonde par étape : cinq étapes jusqu'au serveur
moi: ping -c 1 -t 3 www.reseau.fr => la même chose à la main : avec un TTL de 3, le paquet meurt au troisième routeur
moi: apt install -y mtr => mtr ne fait pas partie de l'installation de base
moi: mtr -r -n -c 5 www.reseau.fr => chaque étape, mesurée cinq fois : pertes et temps
moi: tracepath -n www.reseau.fr => sans droits d'administrateur, et avec la taille maximale des paquets (pmtu)

### mtr, l'outil des pros

`traceroute` prend une photo du chemin. **`mtr`** en fait un film : il sonde chaque étape en continu et tient des statistiques, les pertes (`Loss%`), et les temps moyen, meilleur et pire. C'est l'outil qu'on vous demandera de lancer quand vous signalerez une panne à un fournisseur d'accès. L'option `-r` produit un rapport, à copier-coller dans votre message.

Pour lire un rapport mtr, une seule règle : **une perte ne compte que si elle continue jusqu'à la fin**. Si l'étape 3 montre 40 % de pertes mais que les étapes 4, 5 et la destination n'en montrent aucune, le routeur 3 répond simplement moins vite aux sondes, parce qu'il a mieux à faire : router. Si la perte commence à l'étape 3 et se retrouve jusqu'à la destination, le problème est bien là.

### Lire un chemin comme un détective

- **Les temps qui montent** sont normaux : chaque étape est un peu plus loin. Un **saut brutal** (de 5 à 90 ms, par exemple) montre souvent un long câble, sous la mer ou vers un autre continent.
- **Le retour** ne prend pas forcément le même chemin. Les temps affichés sont des allers-retours, et une lenteur peut venir du chemin de retour, que traceroute ne montre pas.
- **Deux adresses qui alternent**, encore et encore, trahissent une **boucle de routage**.
- **Des étapes manquantes** : certains réseaux d'opérateurs (MPLS) cachent leurs routeurs internes. Le chemin semble plus court qu'il n'est.

À vous de provoquer une boucle, puis de la réparer :

@tp ttl

## Ne bloquez pas tout ICMP

Certains administrateurs, pour « sécuriser », bloquent tout ICMP sur leur pare-feu. C'est une erreur classique, et elle casse des choses de façon très sournoise.

Voici pourquoi. Quand un paquet trop gros arrive devant un lien plus petit (un tunnel VPN, par exemple), et que le bit DF interdit de le découper, le routeur le jette et renvoie un message **Fragmentation Needed** (type 3, code 4), avec la taille qui passe. L'expéditeur réduit alors ses paquets. Ce mécanisme s'appelle la **découverte de la MTU du chemin** (*Path MTU Discovery*). Bloquez ICMP, et l'expéditeur ne reçoit jamais le message. Il renvoie le même paquet trop gros, encore et encore.

Les symptômes sont typiques, et déroutants : le ping marche (ses paquets sont petits), la connexion s'ouvre, mais les pages Web restent à moitié blanches, ou une session SSH se fige dès qu'un écran un peu rempli s'affiche. On appelle ça un **trou noir de MTU**.

Vous pouvez chercher vous-même la taille maximale avec `ping -M do -s`. 1472 octets de données, plus 8 d'ICMP, plus 20 d'IP, font exactement 1500, la MTU d'Ethernet :

@labo maison vue=reseau node=moi titre="Chercher la taille maximale d'un paquet"
moi: ping -c 1 -M do -s 1472 www.reseau.fr => 1500 octets en tout : ça passe tout juste
moi: ping -c 1 -M do -s 1600 www.reseau.fr => trop gros, et interdit de découper : refusé avant même de partir

!! [En IPv6, ICMPv6 est vital] Sans ICMPv6, il n'y a plus de NDP, donc plus de voisins ni de routeur. Et comme les routeurs IPv6 ne découpent jamais les paquets, le message « Packet Too Big » est indispensable. Un pare-feu bien réglé peut **limiter** les pings, mais il laisse passer ICMP « destination injoignable », « temps dépassé » et « paquet trop gros ».

## Ce qu'il faut retenir

- **ARP** traduit une adresse IPv4 en adresse MAC : une question diffusée à tous, une réponse envoyée à un seul, et un cache pour s'en souvenir.
- `Destination Host Unreachable` veut dire : la question ARP est restée sans réponse au bout du chemin.
- ARP croit tout ce qu'on lui dit : c'est la porte de l'homme du milieu. Le chiffrement et les switchs qui vérifient sont les vraies défenses.
- **NDP** fait le travail d'ARP en IPv6, avec des messages ICMPv6 envoyés en multicast, et bien plus : annonces de routeur, détection de doublon.
- **ICMP** rapporte les erreurs : réseau ou machine injoignable, TTL expiré, paquet trop gros, redirection. Le message vient de celui qui a constaté le problème.
- `ping` teste l'aller-retour, `traceroute` révèle le chemin grâce au TTL, `mtr` mesure les pertes étape par étape, `tracepath` trouve la taille maximale des paquets.
- Bloquer tout ICMP crée des pannes sournoises. En IPv6, c'est carrément interdit.

@quiz
? À quelle adresse MAC est envoyée une question ARP ?
- À l'adresse MAC du routeur
+ À ff:ff:ff:ff:ff:ff, la diffusion
- À l'adresse MAC de la machine cherchée
= Personne ne connaît encore la MAC cherchée : c'est justement la question. Alors on demande à tout le monde.
? Un ping affiche `From 192.168.0.254 icmp_seq=1 Destination Host Unreachable`. Que s'est-il passé ?
- Votre machine n'a pas de route
+ Le routeur 192.168.0.254 a demandé la MAC de la destination par ARP, et personne n'a répondu
- La destination a refusé le ping
= Le routeur avait une route, mais au bout du chemin, la machine finale n'a pas répondu à la question ARP.
? Comment traceroute découvre-t-il le troisième routeur d'un chemin ?
- Il lui envoie un ping
- Il lit sa table de routage
+ Il envoie un paquet avec un TTL de 3, et ce routeur renvoie un message Time Exceeded
= Le paquet meurt au troisième routeur, qui signe son message d'erreur de son adresse.
? Un rapport mtr montre 60 % de pertes à l'étape 4, et 0 % aux étapes 5, 6 et à la destination. Que faut-il en conclure ?
+ Rien de grave : le routeur 4 répond moins vite aux sondes, mais il fait bien passer le trafic
- Le routeur 4 perd 60 % des paquets
- La destination est en panne
= Si le trafic qui traverse le routeur 4 arrive bien plus loin, le routeur fait son travail. Une vraie perte se poursuit jusqu'à la fin.
? En IPv6, à qui est envoyée une sollicitation de voisin (NS) ?
- À ff:ff:ff:ff:ff:ff, comme en ARP
+ À une adresse multicast fabriquée à partir de la fin de l'adresse cherchée
- Au routeur, qui la fait suivre
= IPv6 n'a pas de diffusion. Le groupe « multicast de nœud sollicité » n'est écouté que par les machines dont l'adresse finit pareil.
? Le ping vers un site marche, mais ses pages restent à moitié blanches. Le pare-feu bloque tout ICMP. Quelle est la cause probable ?
- Le DNS
+ Les messages « Fragmentation Needed » sont bloqués, et les gros paquets disparaissent dans un trou noir de MTU
- Le TTL est trop court
= Les petits paquets passent, les gros sont jetés en route, et l'expéditeur n'est jamais prévenu.

@projet titre="Les messagers du réseau" questions=5 tp=arp,ttl

# Ports, UDP et TCP

résumé: Comment plusieurs programmes partagent une seule adresse IP grâce aux ports, et les deux façons de transporter leurs données : UDP, rapide et sans promesse, et TCP, qui garantit tout et veille à ne pas engorger le réseau.

Prenez un immeuble de Cadjèhoun avec une seule adresse, « rue 12.345, maison 18 », et vingt appartements. Le facteur qui arrive avec un colis a besoin d'une information de plus : **le numéro de l'appartement**. Sans lui, il pose le colis dans le hall et chacun se dispute pour savoir à qui il est.

Votre ordinateur est cet immeuble. Il a une adresse IP, et des dizaines de programmes qui veulent recevoir du courrier en même temps : le navigateur avec ses onglets, la messagerie, la mise à jour du système, l'appel vidéo. La couche 3 amène le paquet jusqu'à la machine. Il faut ensuite le remettre au **bon programme**. C'est le travail de la **couche 4**, la couche transport, et de ses numéros d'appartement : les **ports**.

Cette séance est la plus dense du niveau. Vous allez voir les ports, puis les deux transporteurs d'Internet : **UDP**, qui dépose le colis et s'en va, et **TCP**, qui demande une signature, renvoie ce qui s'est perdu, et ralentit quand la route est encombrée.

!! [Avant de commencer] Vous devez savoir ce qu'est un client et un serveur, et ce que veut dire « un programme écoute ». C'est la séance [Clients, serveurs et sockets](#/livre/application).

## De machine à machine, puis de programme à programme

Rappelez-vous la séance sur le routage : IP amène un paquet d'**une machine à une autre**, sans rien promettre. Le paquet peut se perdre, arriver en double, ou arriver après celui qui est parti juste derrière lui. IP ne s'en occupe pas.

La couche transport ajoute ce qui manque, selon les besoins :

- **toujours**, elle remet les données au bon programme, grâce aux ports ;
- **si on le lui demande**, elle garantit que tout arrive, dans l'ordre, sans doublon, et sans noyer ni le destinataire ni le réseau.

Le premier service, tout le monde en a besoin. Le second a un prix : du temps et des échanges en plus. C'est pour ça qu'il existe deux protocoles de transport, et que chaque application choisit le sien.

## Les ports, numéros d'appartement

Un port est un simple nombre sur **16 bits**, donc entre 0 et 65 535. Il apparaît **deux fois** dans chaque paquet : le port source, celui du programme qui envoie, et le port destination, celui du programme qui doit recevoir.

Quand Sèna demande une page à Ouidah, son paquet porte :

| | Adresse IP | Port |
| Source | 192.168.0.10 (Sèna) | 52489 (son navigateur, port tiré au hasard) |
| Destination | 192.168.0.80 (Ouidah) | 80 (Apache) |

La réponse d'Ouidah porte les mêmes nombres, inversés. Le système de Sèna reçoit un paquet pour le port 52489, regarde à quel programme il a prêté ce port, et le lui remet.

@anim ports

### Qui prend quel numéro ?

Les 65 536 ports sont rangés en trois familles par l'**IANA**, l'organisme qui tient aussi les registres des adresses IP :

| Plage | Nom | Usage |
| 0 à 1023 | Ports bien connus | Les grands services historiques. Sous Linux, il faut des droits d'administrateur pour écouter dessus. |
| 1024 à 49 151 | Ports enregistrés | Les services moins universels : bases de données, jeux, logiciels d'entreprise. |
| 49 152 à 65 535 | Ports dynamiques | Prêtés aux clients, le temps d'une conversation. |

Dans la pratique, chaque système choisit sa propre plage pour les ports de départ des clients. Windows suit l'IANA. Linux prend de 32 768 à 60 999 : la commande `sysctl net.ipv4.ip_local_port_range` vous le confirmera.

Voici les ports que vous rencontrerez le plus. Inutile de tout apprendre d'un coup : vous les retiendrez à force de les croiser.

| Port | Transport | Service |
| 22 | TCP | SSH, l'accès à distance chiffré |
| 25, 587 | TCP | SMTP, l'envoi de courrier |
| 53 | UDP et TCP | DNS, les noms de domaine |
| 67, 68 | UDP | DHCP, la distribution d'adresses |
| 80 | TCP | HTTP, le Web en clair |
| 123 | UDP | NTP, l'heure exacte |
| 443 | TCP et UDP | HTTPS : en TCP pour HTTP/1.1 et HTTP/2, en UDP pour HTTP/3 |
| 993 | TCP | IMAP chiffré, la lecture du courrier |
| 3306, 5432 | TCP | Les bases de données MariaDB et PostgreSQL |
| 3389 | TCP | Le bureau à distance de Windows |
| 51820 | UDP | WireGuard, un VPN moderne |

Sous Linux, le fichier `/etc/services` contient la liste complète. C'est lui que lisent `ss` et `tcpdump` pour afficher « http » à la place de 80.

### Un port, ça se visite

Depuis Sèna, frappez à plusieurs portes d'Ouidah. Regardez dans la vue « Coupe » à quel étage chaque paquet est trié.

@labo serveur vue=coupe node=client titre="Une seule adresse, plusieurs programmes"
client: curl -sI http://192.168.0.80/ => le port 80 sans le dire : c'est la valeur par défaut d'http://
client: curl -sI http://192.168.0.80:80/ => la même chose, en écrivant le port
client: nc -w 1 192.168.0.80 22 => le port 22 se présente tout seul
client: nc -v 192.168.0.80 81 => le port 81 : personne n'y habite

Le serveur SSH se présente avant même qu'on lui parle : `SSH-2.0-OpenSSH_10.0p2`. C'est une bonne leçon. Déplacer un service sur un port inhabituel, 2222 au lieu de 22 par exemple, évite les robots les plus paresseux, mais ne cache rien : il suffit de frapper à la porte pour savoir qui habite là. Un port n'est **pas** une protection. Ce qui protège, c'est un service bien configuré et un pare-feu.

## Deux transporteurs

Les applications ont le choix entre deux protocoles de transport. Pour les comparer, pensez à deux façons de prévenir un ami.

**UDP, c'est le message vocal laissé sur un répondeur.** Vous parlez, vous raccrochez. Vous ne savez pas s'il l'écoutera, ni quand. Mais c'est immédiat, et si vous avez autre chose à dire, vous laissez un autre message.

**TCP, c'est l'appel téléphonique.** Il faut d'abord que l'ami décroche. Ensuite, vous vous assurez qu'il suit : « tu m'entends ? », « répète, ça a coupé ». Et à la fin, vous vous dites au revoir. C'est plus long, mais vous êtes sûr que tout est passé.

| | UDP | TCP |
| Avant d'envoyer | Rien : on envoie | Une poignée de main en trois messages |
| Si un paquet se perd | Perdu, tant pis | Renvoyé automatiquement |
| Ordre d'arrivée | Celui du réseau | Toujours l'ordre de départ |
| Unité | Des messages séparés (datagrammes) | Un flot continu d'octets |
| Taille de l'en-tête | 8 octets | 20 octets au minimum |
| Si le réseau est encombré | Ne fait rien | Ralentit |
| Exemples | DNS, DHCP, appels vidéo, jeux, QUIC | Web, courrier, SSH, transferts de fichiers |

## UDP, le minimum

UDP (*User Datagram Protocol*) tient en quatre champs. C'est tout.

@bande Port source:4 | Port destination:4 | Longueur:4 | Somme de contrôle:4 | Données:7

Les deux ports, la longueur du datagramme, et une somme de contrôle qui permet au destinataire de jeter un message abîmé en route. Pas de numéro de séquence, pas d'accusé de réception, pas de connexion.

Ce dépouillement n'est pas un défaut. C'est exactement ce que veulent certaines applications :

- **Les questions courtes.** Une requête DNS tient dans un seul paquet, la réponse aussi. Ouvrir une connexion TCP pour ça demanderait trois fois plus d'échanges. Si la réponse ne vient pas, le client repose simplement la question.
- **Le temps réel.** Dans un appel vidéo, une image qui arrive avec une demi-seconde de retard ne sert plus à rien. Mieux vaut la sauter et afficher la suivante. TCP, lui, bloquerait tout en attendant qu'elle soit renvoyée.
- **Les protocoles qui veulent faire mieux que TCP.** QUIC, le transport de HTTP/3, et WireGuard sont construits sur UDP. Ils ont leur propre façon de garantir la livraison. UDP leur sert juste à passer partout.

@labo maison vue=trame node=moi titre="Une question DNS : un paquet, une réponse"
moi: dig www.reseau.fr => ouvrez la trame : cherchez les 8 octets de l'en-tête UDP, port 53

Ouidah fait tourner un très vieux service de test, **echo**, sur le port 7. Il renvoie tout ce qu'il reçoit. Envoyez-lui un datagramme, puis essayez un port où personne n'écoute :

@labo serveur vue=echelle node=client titre="UDP : on envoie, et on verra bien"
client: echo coucou | nc -u -w 1 192.168.0.80 7 => un datagramme part, le même revient
client: echo coucou | nc -u -w 1 192.168.0.80 9 => port 9 : la machine répond par un message ICMP

Remarquez dans la vue « Échelle » : pas de poignée de main, pas d'au revoir. Un paquet part, un paquet revient. Sur le port 9, c'est la couche réseau qui répond, avec un message ICMP « port injoignable ». UDP n'a aucun moyen de dire « personne ici ».

ee [« UDP n'est pas fiable, donc il perd des paquets »] Non. UDP ne perd rien de plus que TCP : c'est le réseau qui perd des paquets, quel que soit le transport. La différence, c'est que TCP s'en aperçoit et les renvoie, alors qu'UDP laisse l'application se débrouiller. Sur un réseau local en bon état, UDP arrive presque toujours.

## TCP, la livraison garantie

TCP (*Transmission Control Protocol*) date de 1974, et sa description actuelle, le RFC 9293, de 2022. Il fait une promesse forte : **ce qui est envoyé d'un côté sort de l'autre, en entier, dans l'ordre, une seule fois**. Pour l'application, c'est comme écrire dans un tuyau : elle met des octets d'un côté, ils ressortent de l'autre.

Pour tenir cette promesse au-dessus d'un réseau qui ne promet rien, TCP numérote les octets, demande des accusés de réception et renvoie ce qui manque.

### L'en-tête TCP

@bande Port source:4 | Port destination:4 | Numéro de séquence:6 | Numéro d'acquittement:6 | Longueur d'en-tête:3 | Drapeaux:3 | Fenêtre:4 | Somme de contrôle:4 | Pointeur d'urgence:3 | Options:4 | Données:6

| Champ | À quoi il sert |
| Ports | Comme pour UDP : quel programme parle à quel programme. |
| **Numéro de séquence** | La position du premier octet de ce segment dans le flot. TCP compte les **octets**, pas les paquets. |
| **Numéro d'acquittement** | « J'ai tout reçu jusqu'ici, j'attends l'octet numéro… ». |
| Longueur d'en-tête | 20 octets, plus les options. |
| **Drapeaux** | Le rôle du segment : ouvrir, confirmer, fermer, couper… |
| **Fenêtre** | Combien d'octets le destinataire peut encore recevoir. |
| Somme de contrôle | Pour détecter un segment abîmé. |
| Options | La taille maximale des segments (MSS), l'agrandissement de la fenêtre, les accusés sélectifs… |

Les drapeaux sont six petits interrupteurs. Quatre comptent vraiment :

| Drapeau | Sens |
| **SYN** | « Je veux ouvrir une connexion. Mon numéro de départ est… » |
| **ACK** | « Le numéro d'acquittement de ce segment est valable. » Presque tous les segments l'ont. |
| **FIN** | « J'ai fini d'envoyer. » |
| **RST** | « Je coupe tout, tout de suite » ou « Cette connexion n'existe pas ». |
| PSH | « Remets ces données à l'application sans attendre. » |
| URG | Un vieux mécanisme de données urgentes, presque plus utilisé. |

### Ouvrir : la poignée de main en trois temps

Avant le moindre octet utile, client et serveur s'accordent. C'est la **poignée de main en trois temps** (*three-way handshake*) :

1. **SYN** : le client envoie « je veux parler, je numérote mes octets à partir de 2 846 011 ». Il annonce aussi sa taille maximale de segment, par exemple 1460 octets.
2. **SYN-ACK** : le serveur répond « d'accord, j'ai noté ton 2 846 011 (acquittement 2 846 012), et moi je pars de 917 334 ».
3. **ACK** : le client confirme « bien noté, j'attends ton octet 917 335 ».

Les numéros de départ sont **tirés au hasard**. Ce n'est pas un détail : si ces numéros étaient prévisibles, un attaquant pourrait fabriquer de faux segments qui s'inséreraient dans votre connexion. Avec des numéros aléatoires sur 32 bits, il devrait deviner parmi quatre milliards de possibilités.

@labo serveur vue=echelle node=client titre="Trois segments pour se dire bonjour"
client: nc -zv 192.168.0.80 80 => ouvrir une connexion, puis la fermer aussitôt, sans rien dire
client: nc -zv 192.168.0.80 81 => et sur un port fermé : un SYN, un RST, et c'est tout

Une poignée de main coûte **un aller-retour complet** avant de pouvoir envoyer quoi que ce soit. Avec un serveur sur un autre continent, à quelques milliers de kilomètres, c'est facilement 100 millisecondes. Si l'on ajoute ensuite la négociation du chiffrement, on arrive vite à plusieurs allers-retours avant la première image d'une page. Gardez ce chiffre en tête : il explique pourquoi on a inventé QUIC.

### Envoyer : séquences et accusés de réception

Une fois la connexion ouverte, chaque segment de données porte son numéro de séquence, et le destinataire répond par des **accusés de réception** (ACK). L'accusé dit toujours : « j'ai tout reçu jusqu'à tel octet, j'attends le suivant ». Un seul ACK peut donc confirmer plusieurs segments d'un coup.

Et si un segment se perd ? TCP a deux façons de s'en apercevoir :

- **Le délai dépassé.** À chaque envoi, l'émetteur lance un minuteur, le RTO. Il est calculé à partir du temps d'aller-retour mesuré, et jamais inférieur à 200 ms sous Linux. Si l'accusé ne vient pas à temps, il renvoie le segment et double le délai pour la fois suivante.
- **Les accusés en double.** Si le segment 3 se perd mais que les segments 4, 5 et 6 arrivent, le destinataire répète trois fois « j'attends toujours le 3 ». L'émetteur comprend sans attendre le minuteur, et renvoie le 3 aussitôt. C'est la **retransmission rapide**.

Avec l'option **SACK** (accusés sélectifs), négociée dans le SYN, le destinataire peut même préciser : « il me manque le 3, mais j'ai déjà 4 à 6 ». L'émetteur ne renvoie alors que ce qui manque.

### Fermer : les adieux

Chaque côté ferme **son propre sens** de la conversation. Celui qui a fini envoie un FIN, l'autre l'acquitte. Puis l'autre envoie son FIN quand il a fini à son tour, et le premier l'acquitte. Cela fait quatre segments, souvent trois, car le deuxième FIN voyage avec l'ACK du premier.

Celui qui a fermé en premier passe ensuite par l'état **TIME-WAIT**, où il reste 60 secondes sous Linux. Il garde la trace de la connexion au cas où un dernier segment arriverait en retard, pour qu'il ne soit pas pris pour un morceau d'une nouvelle conversation. C'est pour ça que vous voyez souvent des lignes TIME-WAIT dans `ss -tan`.

Il existe aussi une façon brutale de finir : le **RST**. Il coupe tout, sans adieux. Une machine l'envoie quand on frappe à un port fermé, ou quand un programme plante en pleine conversation.

| État | Ce qui se passe |
| LISTEN | Le serveur attend des clients. |
| SYN-SENT | Le client a envoyé son SYN et attend la réponse. |
| SYN-RECV | Le serveur a répondu SYN-ACK et attend le dernier ACK. |
| ESTAB | La connexion est ouverte : les données circulent. |
| FIN-WAIT-1, FIN-WAIT-2 | J'ai dit au revoir, j'attends la confirmation, puis l'au revoir de l'autre. |
| CLOSE-WAIT | L'autre a dit au revoir. Mon programme n'a pas encore fermé de son côté. |
| LAST-ACK | J'ai dit au revoir à mon tour, j'attends la dernière confirmation. |
| TIME-WAIT | C'est fini. J'attends un peu avant d'oublier la connexion. |

xx [Des centaines de CLOSE-WAIT sur un serveur] L'autre côté a fermé, mais votre programme ne ferme pas sa socket : c'est un bug de l'application, pas du réseau. Chaque CLOSE-WAIT occupe de la mémoire, et à force, le serveur ne peut plus accepter de clients. `ss -tanp state close-wait` vous dira quel programme est en cause. Le redémarrer soulage, mais seule une correction du code règle le problème.

### Une connexion complète

Ouvrez la vue « Trame » et cliquez sur chaque segment. Vous verrez les numéros de séquence avancer de la taille des données, et les acquittements suivre.

@labo serveur vue=trame node=client titre="Une connexion TCP, du SYN au dernier ACK"
client: curl http://192.168.0.80/ => une page Web : poignée de main, question, réponse, adieux
client: nc -v 192.168.0.80 81 => comparez avec un port fermé

Maintenant, à vous de la décortiquer pas à pas. Vous allez aussi parler HTTP à la main, puis abîmer le câble pour voir TCP réparer les dégâts.

@tp tcp

## Ne noyer ni le destinataire, ni le réseau

Garantir la livraison ne suffit pas. Si un serveur rapide envoie à pleine vitesse vers un téléphone lent, ou vers un réseau déjà encombré, tout le monde y perd. TCP freine donc dans deux situations différentes.

### Le contrôle de flux : ne pas noyer le destinataire

Chaque segment porte une **fenêtre de réception** : « il me reste de la place pour tant d'octets ». L'émetteur ne doit jamais avoir plus d'octets en vol, c'est-à-dire envoyés mais pas encore acquittés, que cette fenêtre. Si l'application du destinataire lit lentement, la fenêtre se réduit, jusqu'à zéro s'il le faut. L'émetteur attend alors qu'elle se rouvre.

Le champ ne fait que 16 bits, soit 64 Ko au maximum. C'est trop peu pour les liens modernes. Une option négociée dans le SYN, le *window scale*, permet de multiplier cette valeur, jusqu'à 1 Go.

### Le contrôle de congestion : ne pas noyer le réseau

Le destinataire peut avoir toute la place du monde, le réseau entre les deux, lui, a une capacité limitée. Et l'émetteur ne la connaît pas. Personne ne lui dit « la liaison satellite fait 20 Mbit/s et elle est déjà à moitié pleine ».

TCP la devine en tâtonnant. Il tient une deuxième fenêtre, la **fenêtre de congestion** (*cwnd*). Elle commence petite, grandit tant que tout se passe bien, et rapetisse dès qu'un paquet se perd. Car sur Internet, une perte veut presque toujours dire qu'une file d'attente de routeur a débordé quelque part.

Jouez avec cette fenêtre :

@anim congestion

Vous retrouvez les deux phases du contrôle de congestion :

- le **démarrage lent** (*slow start*). La fenêtre double à chaque aller-retour, jusqu'à un seuil. Le nom est trompeur : la croissance est très rapide ;
- l'**évitement de congestion**. Au-dessus du seuil, la fenêtre avance prudemment. À la première perte, elle recule.

**Reno**, l'algorithme historique, avance d'un segment par aller-retour et divise la fenêtre par deux à chaque perte. Sur les liens rapides et lointains, il remonte trop lentement. **CUBIC** suit une courbe en S : il remonte vite vers l'ancien maximum, ralentit en s'en approchant, puis accélère à nouveau. C'est l'algorithme par défaut de Linux depuis 2006, de Windows depuis 2017, et de macOS.

Un troisième, **BBR**, publié par Google en 2016, change d'approche. Au lieu d'attendre les pertes, il mesure en permanence le débit et le temps d'aller-retour, et envoie juste ce que le chemin peut absorber. Il est très efficace sur les réseaux qui perdent des paquets sans être encombrés, comme le Wi-Fi ou la 4G.

Sous Linux, vous pouvez voir ce que TCP sait de chaque connexion avec `ss -ti` :

@labo serveur vue=reseau node=client titre="Ce que TCP sait de ses connexions"
client: nc 192.168.0.80 7 & => une connexion qui reste ouverte, en arrière-plan
client: ss -tin => l'algorithme, le temps d'aller-retour, la fenêtre de congestion
client: sysctl net.ipv4.tcp_congestion_control => l'algorithme par défaut de la machine
client: sysctl net.ipv4.tcp_available_congestion_control => ceux qu'elle sait utiliser

ii [Le gonflement des files d'attente] Le contrôle de congestion compte sur les pertes pour savoir quand ralentir. Or beaucoup de box ont des files d'attente énormes : au lieu de jeter les paquets, elles les gardent en attendant. Résultat : quand quelqu'un envoie une grosse vidéo, la file se remplit, et chaque paquet attend des centaines de millisecondes. Votre jeu en ligne devient injouable alors que le débit est correct. On appelle ce problème le *bufferbloat*. Les remèdes s'appellent **fq_codel** et **CAKE**. Ce sont des gestionnaires de files d'attente qui gardent les files courtes et servent chaque conversation à tour de rôle. Linux les propose, et les bonnes box les activent.

## Ce que TCP ne sait pas faire

TCP fait tourner Internet depuis cinquante ans, mais il a trois faiblesses, devenues gênantes avec le Web moderne et les téléphones :

1. **L'attente au démarrage.** Une poignée de main TCP, puis une négociation de chiffrement : deux ou trois allers-retours avant la première donnée utile.
2. **Le blocage en tête de file.** TCP livre tout dans l'ordre. Si un segment se perd, tout ce qui arrive derrière attend, même des données qui n'ont rien à voir, comme l'image suivante d'une page.
3. **La connexion attachée aux adresses.** Une connexion est identifiée par deux adresses et deux ports. Quand votre téléphone passe du Wi-Fi à la 4G, son adresse change, et toutes ses connexions TCP meurent.

Pour corriger ces trois défauts sans attendre que les milliards d'appareils d'Internet changent leur TCP, des ingénieurs ont construit un nouveau transport au-dessus d'UDP : **QUIC**. C'est le sujet de la séance suivante.

## Ce qu'il faut retenir

- La couche transport remet les données au **bon programme**, grâce aux **ports** (16 bits, de 0 à 65 535). Chaque paquet porte un port source et un port destination.
- Les serveurs écoutent sur des ports connus (22, 53, 80, 443…). Les clients partent d'un port éphémère prêté par le système.
- **UDP** : 8 octets d'en-tête, pas de connexion, pas de garantie. Idéal pour les questions courtes (DNS), le temps réel (voix, vidéo, jeux), et comme base pour QUIC.
- **TCP** : une connexion ouverte par SYN, SYN-ACK, ACK, des octets numérotés, des accusés de réception, des renvois. Tout arrive, dans l'ordre, une seule fois.
- Une connexion se ferme par des FIN des deux côtés, et celui qui ferme le premier passe par TIME-WAIT. RST coupe brutalement.
- La **fenêtre de réception** protège le destinataire. La **fenêtre de congestion** protège le réseau : démarrage lent, puis prudence, et recul à chaque perte. CUBIC par défaut, BBR en alternative.
- `ss -tan` montre les états, `ss -ti` les détails internes, `nc -u` et `nc -zv` testent un port UDP ou TCP.

## Pour vérifier

@quiz
? Votre navigateur a trois onglets ouverts sur le même site. Comment le système distingue-t-il les réponses ?
- Grâce à l'adresse IP de chaque onglet
+ Chaque connexion a son propre port de départ, et les réponses reviennent vers ce port
- Il ne les distingue pas : c'est le navigateur qui trie
= Même adresse, même serveur, même port 80 ou 443 : seul le port éphémère du client change. Il suffit à rendre chaque conversation unique.
? Pourquoi un appel vidéo préfère-t-il UDP à TCP ?
- Parce qu'UDP perd moins de paquets
+ Parce qu'une image en retard ne sert plus à rien, et que TCP bloquerait tout pour la renvoyer
- Parce que TCP ne sait pas transporter de vidéo
= Dans le temps réel, mieux vaut sauter une image que de figer l'appel. UDP laisse l'application décider.
? Dans une poignée de main TCP, le client envoie SYN avec le numéro 5000. Que contient l'acquittement du SYN-ACK du serveur ?
- 5000
+ 5001
- Un nombre au hasard
= Le SYN compte pour un octet. Le serveur dit « j'attends l'octet suivant », soit 5001. Son propre numéro de séquence, lui, est tiré au hasard.
? Le destinataire répète trois fois le même accusé de réception. Que comprend l'émetteur ?
+ Un segment s'est perdu, alors que les suivants arrivent : il le renvoie tout de suite
- Le destinataire est en panne
- Il doit doubler sa fenêtre de congestion
= C'est la retransmission rapide : pas besoin d'attendre la fin du minuteur. La fenêtre de congestion, elle, va baisser.
? Que fait la fenêtre de congestion pendant le démarrage lent ?
- Elle grandit d'un segment par aller-retour
+ Elle double à chaque aller-retour
- Elle reste fixe en attendant une perte
= Chaque accusé de réception ajoute un segment, donc la fenêtre double à chaque tour. Au-dessus du seuil, elle ne prend plus qu'un segment par tour avec Reno.
? Un serveur accumule des centaines de connexions en CLOSE-WAIT. Où chercher ?
- Dans la table de routage
- Du côté des clients, qui ne ferment pas
+ Dans l'application du serveur, qui ne ferme pas ses sockets
= CLOSE-WAIT veut dire : l'autre a dit au revoir, et mon programme n'a pas encore raccroché.

@projet titre="Ports et connexions" questions=5 tp=tcp

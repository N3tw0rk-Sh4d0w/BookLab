# Clients, serveurs et sockets

résumé: Qui demande, qui répond : le client, le serveur, la prise réseau (socket) qui les relie, et les commandes pour voir qui écoute sur une machine.

Au maquis du coin, les rôles sont clairs. La serveuse attend dans la salle. Elle ne sait pas qui va entrer, ni quand, ni ce qu'on va lui commander. Elle est simplement **disponible**. Vous entrez, vous vous asseyez, vous commandez un riz-sauce arachide. Elle va en cuisine et vous rapporte l'assiette. Vous prenez l'initiative, elle répond.

Sur un réseau, presque toutes les conversations suivent ce schéma. Un programme attend, un autre vient lui demander quelque chose. Le premier s'appelle le **serveur**, le second le **client**. Cette séance est courte, mais elle pose le vocabulaire de tout le reste du niveau : écouter, se connecter, et la petite prise réseau, la **socket**, qui relie les deux.

## Deux rôles, pas deux sortes de machines

Le mot « serveur » désigne deux choses, et c'est source de confusion :

- un **programme** qui attend des demandes et y répond : Apache pour les pages Web, sshd pour l'accès à distance, un serveur de jeu ;
- par extension, la **machine** qui fait tourner ce genre de programme, souvent rangée dans une armoire chez un hébergeur.

Ce qui compte, c'est le premier sens. Une machine n'est pas serveur parce qu'elle est grosse ou qu'elle n'a pas d'écran. Elle l'est parce qu'un programme y **écoute**. Votre ordinateur portable devient un serveur dès que vous y lancez un partage de fichiers. Votre imprimante Wi-Fi est un serveur : elle attend qu'on lui envoie des documents. Votre télé connectée aussi, quand votre téléphone lui envoie une vidéo.

Le **client**, lui, est le programme qui prend l'initiative. Votre navigateur est un client Web. L'application de votre banque est un client qui parle à un serveur de la banque. Le jeu installé sur votre téléphone est un client du serveur de jeu.

Une même machine joue souvent les deux rôles en même temps. Un serveur Web qui va chercher des données dans une base de données est serveur pour vous, et client pour la base.

!! [Le bon réflexe] Quand quelque chose ne marche pas, posez-vous d'abord la question : **qui est le client, et qui est le serveur ?** Puis : le serveur écoute-t-il vraiment ? Le client sait-il où le trouver ? La moitié des pannes se règlent avec ces deux questions.

## Le serveur écoute

Pour qu'un client puisse le joindre, un serveur doit faire trois choses, toujours dans le même ordre :

1. Ouvrir une **socket**, c'est-à-dire une prise réseau fournie par le système d'exploitation.
2. L'**attacher** à une adresse IP et à un numéro de **port**. Le port, c'est le numéro de guichet : sur une même machine, Apache attend au guichet 80, sshd au guichet 22. Vous verrez les ports en détail à la séance suivante.
3. Se mettre **en écoute** : « je suis prêt, mettez les clients en file d'attente ».

Sous Linux, la commande pour voir qui écoute est **`ss`**, pour *socket statistics*. Retenez la combinaison `ss -tlnp`, que les administrateurs tapent sans réfléchir :

| Option | Sens |
| `-t` | les sockets TCP |
| `-l` | seulement celles qui écoutent (*listening*) |
| `-n` | des numéros, pas des noms : 22 plutôt que « ssh » |
| `-p` | le programme qui tient chaque socket (il faut être root pour voir ceux des autres) |

Ouidah est un petit serveur Debian. Sèna est un PC client, branché sur le même switch. Allez voir ce qui écoute sur Ouidah, puis venez frapper à sa porte depuis Sèna.

@labo serveur vue=reseau node=serveur titre="Qui écoute sur Ouidah ?"
serveur: ss -tlnp => cinq programmes en écoute, dont un seulement pour lui-même
client: curl -sI http://192.168.0.80/ => Sèna demande une page à Apache (port 80)
client: ss -tan => côté client : la connexion vient de se fermer
client: nc -zv 192.168.0.80 22 => frapper au port 22 : sshd répond
client: nc -zv 192.168.0.80 3306 => frapper au port 3306 : refusé, alors que MariaDB tourne

### 0.0.0.0, 127.0.0.1 : à qui le serveur ouvre sa porte

Regardez la colonne *Local Address* de `ss -tlnp`. Elle ne dit pas seulement le port. Elle dit aussi **sur quelle adresse** le programme écoute, et cela change tout :

| Adresse d'écoute | Qui peut se connecter |
| `0.0.0.0` | Tout le monde, par n'importe quelle carte réseau de la machine. En IPv6, on voit `[::]`. |
| `127.0.0.1` | Seulement la machine elle-même. En IPv6, `[::1]`. |
| `192.168.0.80` | Seulement les clients qui arrivent par cette adresse précise. |

La base de données MariaDB d'Ouidah écoute sur `127.0.0.1:3306`. Elle tourne bien, mais Sèna reçoit un refus. C'est voulu : la base ne sert qu'à Apache, sur la même machine. Personne d'autre n'a de raison de lui parler, donc on ne lui ouvre même pas la porte. C'est la première règle de sécurité d'un serveur : **n'écouter que là où c'est nécessaire**.

xx [« Connection refused » alors que le service tourne] C'est presque toujours ce cas : le service écoute sur 127.0.0.1, et vous essayez de le joindre depuis une autre machine. `ss -tlnp` le montre en un coup d'œil. Pour l'ouvrir au réseau, il faut changer l'adresse d'écoute dans sa configuration (pour MariaDB, la ligne `bind-address` du fichier `/etc/mysql/mariadb.conf.d/50-server.cnf`), puis le redémarrer. Et seulement si vous en avez vraiment besoin.

ee [« Le port est fermé, donc le service est arrêté »] Pas forcément. « Refusé » (*Connection refused*) veut dire que la machine a répondu, mais que personne n'écoute sur cette adresse et ce port. « Rien du tout » puis un délai dépassé (*timed out*) veut dire qu'aucune réponse n'est revenue : la machine est éteinte, la route est fausse, ou un pare-feu jette les paquets. Ce sont deux pannes différentes, qui ne se cherchent pas au même endroit.

## Le client se connecte

Côté client, il n'y a ni attachement ni écoute. Le client ouvre une socket et demande au système : « connecte-moi à 192.168.0.80, port 80 ». Le système choisit tout seul un **port de départ** libre, au hasard dans une grande plage, par exemple 52489. C'est un **port éphémère** : il ne vit que le temps de la conversation.

Une conversation est donc identifiée par quatre nombres : l'adresse et le port du client, l'adresse et le port du serveur. Cette combinaison est unique. C'est grâce à elle qu'Apache peut parler à mille clients à la fois sur le même port 80 sans jamais mélanger les réponses.

| | Client (Sèna) | Serveur (Ouidah) |
| Adresse | 192.168.0.10 | 192.168.0.80 |
| Port | 52489, tiré au hasard | 80, connu de tous |
| Qui commence | Lui | Jamais : il attend |

Dans `ss -tan`, une connexion passe par plusieurs **états**. Vous les verrez en détail avec TCP, mais trois reviennent tout le temps :

- **LISTEN** : un serveur attend des clients ;
- **ESTAB** (*established*) : une conversation est en cours ;
- **TIME-WAIT** : une conversation vient de se terminer. Le système garde sa trace un moment, au cas où un paquet en retard arriverait encore.

cc [À vous] Dans le labo, relancez `curl -sI http://192.168.0.80/` depuis Sèna, puis `ss -tan` deux fois de suite. Le port de départ change-t-il d'une connexion à l'autre ? Oui : à chaque nouvelle connexion, le système en tire un nouveau. C'est ce qui évite qu'un vieux paquet de la conversation précédente soit pris pour un morceau de la nouvelle.

## Fabriquez votre propre serveur

Pas besoin d'Apache pour comprendre. L'outil **`nc`** (*netcat*), surnommé « le couteau suisse du réseau », sait jouer les deux rôles. Avec `-l`, il devient serveur : il écoute sur le port de votre choix et affiche tout ce qu'il reçoit. Sans `-l`, il devient client : il se connecte et envoie ce que vous tapez.

@labo serveur vue=echelle node=serveur titre="Un serveur en une ligne"
serveur: nc -lv -p 5000 & => Ouidah écoute sur le port 5000 (en arrière-plan, avec &)
serveur: ss -tln => le port 5000 est apparu dans la liste
client: echo "Bonjour Ouidah, ici Sèna" | nc 192.168.0.80 5000 => Sèna se connecte et envoie une phrase
client: nc -zv 192.168.0.80 5001 => sur un port où personne n'écoute : refusé

Dans la vue « Échelle », regardez ce qui passe : trois paquets pour établir la connexion, la phrase, puis quelques paquets pour la fermer. Vous venez de faire, en deux commandes, ce que font tous les serveurs du monde. Ils écoutent, ils acceptent, ils lisent, ils répondent.

ii [Sous Windows] La commande historique est `netstat -ano`. Elle affiche les mêmes colonnes, avec en dernier le numéro du processus (PID). `tasklist /fi "pid eq 1076"` donne ensuite le nom du programme. En PowerShell, `Get-NetTCPConnection -State Listen` fait les deux d'un coup, et `Test-NetConnection 192.168.0.80 -Port 22` remplace `nc -zv`.

@labo maison vue=reseau node=win titre="Qui écoute sur un PC Windows ?"
win: netstat -ano => huit ports en écoute, sur un Windows tout juste installé
win: tasklist /fi "pid eq 812" => qui est le processus 812 ?
win: powershell Get-NetTCPConnection -State Listen => la même liste, en PowerShell

Vous êtes peut-être surpris : un PC de bureau tout neuf écoute déjà sur huit ports. Le 135 et les ports 49664 et suivants servent aux services internes de Windows. Le 445 est le partage de fichiers. C'est pour ça que le pare-feu de Windows bloque ces ports depuis Internet par défaut, et que les vers informatiques les plus célèbres, comme WannaCry en 2017, sont passés par là.

## La socket, vue du programmeur

Tout ce que vous venez de voir correspond à quelques fonctions, les mêmes dans presque tous les langages depuis les années 1980. On les appelle l'**API socket**.

| Côté serveur | Côté client | Ce que ça fait |
| `socket()` | `socket()` | Ouvrir une prise réseau |
| `bind()` | | L'attacher à une adresse et un port |
| `listen()` | | Se mettre en écoute (état LISTEN) |
| `accept()` | `connect()` | Attendre un client / appeler le serveur |
| `recv()`, `send()` | `recv()`, `send()` | Lire et écrire, dans les deux sens |
| `close()` | `close()` | Raccrocher |

Voici un serveur complet, en Python. Il fait exactement ce que faisait `nc -l` :

```
import socket
s = socket.socket()                 # une prise TCP
s.bind(("0.0.0.0", 5000))           # toutes les adresses, port 5000
s.listen()                          # LISTEN
client, adresse = s.accept()        # attend Sèna
print(adresse, client.recv(1024))   # affiche ce qu'elle envoie
client.close()
```

Vous n'avez pas besoin de programmer pour suivre ce cours. Mais retenez qu'il n'y a pas de magie : un navigateur, une application de messagerie, un serveur de jeu, tous font ces appels-là, et `ss` vous montre leur résultat. Vous y reviendrez dans [Programmer le réseau](#/livre/programmer), où vous écrirez vos propres outils.

## Au-delà du client-serveur

Le schéma client-serveur domine Internet, mais il a quelques variantes qu'il faut connaître.

**Le serveur est rarement une seule machine.** Quand vous ouvrez une grande plateforme de vidéo, « le serveur » est en réalité des milliers de machines. Un **répartiteur de charge** reçoit votre connexion et la passe à l'une d'elles. Un **CDN** (*Content Delivery Network*) garde des copies des vidéos et des images dans des centres de données proches de vous, parfois à Lagos, Accra ou Abidjan, pour qu'elles n'aient pas à traverser l'océan. Vu de votre navigateur, rien ne change : il parle à une adresse, et quelqu'un y écoute.

**Les applications parlent à des API.** L'application météo de votre téléphone ne télécharge pas de pages Web. Elle envoie de petites requêtes à une **API**, une porte d'entrée prévue pour les programmes, et reçoit des données brutes, souvent au format JSON. C'est toujours du client-serveur, en général par HTTPS.

**Le pair-à-pair** (*peer-to-peer*, P2P) mélange les rôles. Chaque participant est à la fois client et serveur. BitTorrent fonctionne ainsi : vous téléchargez des morceaux de fichiers chez les autres et vous en envoyez en même temps. Les appels vidéo aussi essaient de passer directement d'un téléphone à l'autre, grâce à une technique appelée **WebRTC**, pour gagner en rapidité. Un serveur ne sert alors qu'à les présenter l'un à l'autre au début.

ii [Le cas du serveur qui appelle] Il arrive qu'un serveur ait besoin de vous prévenir : un nouveau message, une notification. Mais votre téléphone n'écoute sur aucun port joignable depuis Internet, pour des raisons que vous verrez avec le NAT. La solution : c'est votre téléphone qui ouvre une connexion vers le serveur et la **garde ouverte**. Le serveur s'en sert pour pousser ses messages quand il veut. Les rôles du départ ne changent pas : c'est toujours le client qui a appelé.

## Telnet et SSH : deux clients, deux façons de parler

Pour finir, voici un client-serveur que vous utiliserez toute votre vie d'administrateur : l'accès à distance. Vous allez vous connecter à une machine de deux façons. D'abord avec **telnet**, un protocole de 1969 qui envoie tout en clair. Puis avec **SSH**, son remplaçant, qui chiffre tout. Un troisième ordinateur, sur le même réseau, écoute ce qui passe.

@tp ssh

Le serveur telnet et le serveur SSH font le même travail : ils donnent un terminal à distance. Mais un client telnet confie votre mot de passe à tout le réseau, alors que le client et le serveur SSH se mettent d'abord d'accord sur une clé secrète. Sur un réseau, **tout ce qui n'est pas chiffré peut être lu** par ceux qui sont sur le chemin. Vous retrouverez cette idée avec HTTPS, avec DNS chiffré et avec les VPN.

## Ce qu'il faut retenir

- Le **serveur** attend, le **client** prend l'initiative. Ce sont des rôles de programmes : une machine peut jouer les deux.
- Un serveur ouvre une **socket**, l'attache à une adresse et un port (`bind`), puis se met **en écoute** (`listen`).
- `ss -tlnp` (Linux) ou `netstat -ano` (Windows) montrent qui écoute, sur quelle adresse, sur quel port, et quel programme.
- **0.0.0.0** : ouvert à tous. **127.0.0.1** : seulement à la machine elle-même. N'écoutez que là où c'est nécessaire.
- Le client part d'un **port éphémère** tiré au hasard. Une conversation est identifiée par quatre nombres : deux adresses, deux ports.
- **Refusé**, c'est « personne n'écoute ici ». **Délai dépassé**, c'est « aucune réponse » : machine absente, route fausse ou pare-feu.
- `nc -l` fait un serveur en une ligne, `nc` un client, `nc -zv` un test de port.

## Pour vérifier

@quiz
? Qu'est-ce qui fait d'une machine un serveur ?
+ Un programme y attend des demandes : il est en écoute
- Elle est plus puissante qu'un ordinateur de bureau
- Elle n'a ni écran ni clavier
= N'importe quelle machine devient serveur dès qu'un service y écoute. Votre imprimante Wi-Fi en est un.
? `ss -tlnp` affiche `127.0.0.1:3306`. Qui peut se connecter à ce service ?
- Tout Internet
- Les machines du réseau local
+ Seulement la machine elle-même
= 127.0.0.1 est l'adresse de la machine pour elle-même. Les autres reçoivent « Connection refused ».
? Sèna se connecte deux fois de suite au port 80 d'Ouidah. Qu'est-ce qui change entre les deux connexions ?
- Le port du serveur
+ Le port de départ de Sèna, tiré au hasard
- L'adresse IP de Sèna
= Le serveur écoute toujours sur 80. Le client prend un nouveau port éphémère à chaque connexion.
? `nc -zv 10.0.0.5 22` répond « Connection refused ». Que pouvez-vous en conclure ?
+ La machine 10.0.0.5 a répondu, mais rien n'écoute sur le port 22 à cette adresse
- La machine est éteinte
- Un pare-feu jette vos paquets
= Pour refuser, il faut une machine allumée qui répond. Une machine éteinte ou un pare-feu qui jette donnent un délai dépassé.
? Dans un appel vidéo entre deux téléphones, à quoi sert surtout le serveur ?
- À faire passer toute la vidéo
+ À présenter les deux téléphones l'un à l'autre, puis la vidéo passe directement si possible
- À rien, tout est en pair-à-pair dès le départ
= C'est le principe de WebRTC. Quand le passage direct est impossible, un serveur intermédiaire relaie la vidéo.

@projet titre="Client et serveur" questions=4 tp=ssh

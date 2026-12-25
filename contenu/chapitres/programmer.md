# Programmer le réseau

résumé: Jusqu'ici, vous avez utilisé les programmes des autres : curl, dig, ssh, nc. Cette fois, vous écrivez les vôtres, en Python. Un serveur d'écho en quinze lignes, son client, une question DNS fabriquée octet par octet et envoyée en UDP, un en-tête IP décodé à la main, puis un petit salon de discussion où plusieurs personnes parlent en même temps. À chaque ligne de code correspond quelque chose de précis sur le réseau, et vous allez le voir passer.

Le mercredi après-midi, une salle du lycée de Porto-Novo devient l'atelier du club de code. Akossiwa l'anime. Elle a branché trois machines sur un petit switch qu'on a baptisé Ouando, comme le marché d'à côté : la sienne, celle de Sèdjro, et le portable de Mariam, qui passe par le Wi-Fi.

Sèdjro a posé la question qui fâche la semaine dernière : « On a fait des tcpdump, des ss, des nc. Mais quand j'ouvre WhatsApp, il n'y a pas de nc derrière. Comment un vrai programme parle au réseau ? »

Akossiwa a promis une réponse en code. Elle a préparé un dossier `reseau` avec six petits scripts. Aucun ne dépasse soixante lignes, et ensemble ils font le tour de ce qu'un programme peut demander au réseau.

!! [Avant de commencer] Il faut avoir en tête les ports et la différence entre UDP et TCP ([Ports, UDP et TCP](#/livre/couche4)), le format d'une question DNS ([Le DNS](#/livre/dns)) et le tableau des appels `socket()`, `bind()`, `listen()`… vu dans [Clients, serveurs et sockets](#/livre/application). Savoir programmer aide, mais ce n'est pas obligatoire : chaque script est commenté, et le simulateur explique chaque ligne qu'il affiche.

## Ce qu'un programme demande vraiment

Un programme ne fabrique presque jamais lui-même ses paquets. Il n'écrit pas d'en-tête Ethernet, il ne calcule pas de numéro de séquence TCP, il ne choisit pas la route. Tout cela, c'est le travail du **noyau**, le cœur du système d'exploitation. Le programme se contente de lui adresser des demandes, par des appels système :

- « Donne-moi une prise réseau, en TCP » : `socket()`.
- « Appelle 192.168.0.10, port 5000 » : `connect()`. Le noyau envoie le SYN, attend le SYN-ACK, répond ACK. Le programme, lui, attend simplement que l'appel se termine.
- « Envoie ces 15 octets » : `send()`. Le noyau les range dans un tampon, les découpe en segments, les numérote, les renvoie s'ils se perdent.
- « Donne-moi ce qui est arrivé » : `recv()`. Le noyau rend ce qu'il a reçu et remis dans l'ordre, sans les en-têtes.

C'est une division du travail très confortable. Le programme parle en octets et en adresses ; le noyau s'occupe des couches 2 à 4. C'est aussi pour ça que les mêmes appels existent en C, en Python, en Go, en Rust ou en JavaScript : ils sont tous des habillages de la même interface du système.

Python est le langage du club, et pas par hasard. Son module `socket` colle presque mot pour mot aux appels système, sans rien cacher. Une fois que vous l'avez compris en Python, vous le reconnaîtrez partout.

@labo prog vue=reseau node=akossiwa titre="Le dossier du club"
akossiwa: cd reseau => le dossier préparé par Akossiwa
akossiwa: ls => six scripts et un mode d'emploi
akossiwa: cat LISEZMOI => ce que fait chaque script
akossiwa: python3 --version => la version de Python installée

## Un serveur en quinze lignes

Commençons par le plus simple qui soit : un serveur qui renvoie à chaque client ce que le client lui a envoyé. C'est un **serveur d'écho**. Il ne sert à rien en lui-même, mais tous les serveurs du monde, du site web au serveur de jeu, ont la même charpente.

@labo prog vue=reseau node=akossiwa titre="Le serveur d'écho"
akossiwa: cd reseau => le dossier du club
akossiwa: cat echo_serveur.py => le code du serveur
akossiwa: python3 echo_serveur.py & => on le lance en arrière-plan, pour garder la main
akossiwa: ss -tlnp => le noyau confirme : python3 écoute sur le port 5000

Lisez le code de haut en bas, en pensant à ce que le noyau fait à chaque ligne.

`socket.socket(socket.AF_INET, socket.SOCK_STREAM)` demande une prise. `AF_INET` veut dire IPv4 (`AF_INET6` pour IPv6), `SOCK_STREAM` veut dire TCP (on verra `SOCK_DGRAM`, l'UDP, plus loin). À ce stade, rien ne part sur le réseau. Le noyau a seulement créé une structure vide, et Python garde son numéro : c'est le `fd=3` que vous lisez dans la sortie de `ss`, pour *file descriptor*. Sous Linux, une prise réseau est un fichier comme un autre, numéroté à la suite de l'entrée, de la sortie et de la sortie d'erreur (0, 1 et 2).

`bind(("", 5000))` attache la prise au port 5000. La chaîne vide veut dire « toutes les adresses de cette machine », ce que `ss` affiche `0.0.0.0`. Si Akossiwa avait écrit `"127.0.0.1"`, seul un programme de sa propre machine aurait pu se connecter. C'est un réglage de sécurité à part entière : beaucoup de bases de données exposées sur Internet l'ont été parce que quelqu'un avait laissé `0.0.0.0` là où `127.0.0.1` suffisait.

`listen()` fait passer la prise dans l'état LISTEN. Désormais, si un SYN arrive sur le port 5000, le noyau y répond tout seul par un SYN-ACK et termine la poignée de main, même si le programme est occupé ailleurs. Les connexions ainsi établies attendent dans une file. La colonne Send-Q de `ss` donne sa taille, ici 128, la valeur que Python choisit quand on ne précise rien.

`accept()` prend la première connexion de la file. S'il n'y en a pas, le programme s'endort jusqu'à ce qu'il en arrive une. C'est là qu'il attend en ce moment, sans consommer de processeur.

Retenez une chose qui surprend tout le monde au début : `accept()` **rend une nouvelle prise**. La prise d'écoute reste en écoute, prête pour le client suivant ; c'est la nouvelle, `conn`, qui sert à parler avec ce client-là. Un serveur qui a dix clients a onze prises ouvertes : une en LISTEN, dix en ESTAB.

## Le client, et ce qui passe dans le câble

Côté client, il y a moins de cérémonie. Pas de `bind()` : le noyau choisit un port source au hasard parmi les ports éphémères. Pas de `listen()` non plus. On se connecte, on parle, on raccroche.

@labo prog vue=reseau node=sedjro titre="Sèdjro appelle le serveur"
akossiwa: cd reseau => le dossier du club
akossiwa: python3 echo_serveur.py & => le serveur attend
sedjro: cat reseau/echo_client.py => le code du client
sedjro: echo "Bonjour du club" | python3 reseau/echo_client.py 192.168.0.10 => le message est tapé d'avance, grâce au tube
sedjro: ss -tn => la connexion est déjà fermée : rien à voir

Le client utilise `socket.create_connection()`, un raccourci qui fait le `socket()` puis le `connect()`, et qui sait essayer l'une après l'autre plusieurs adresses si un nom en a plusieurs (IPv6 puis IPv4, par exemple). Le `timeout=5` limite l'attente : sans lui, un client dont le serveur ne répond plus pourrait attendre très longtemps.

Ouvrez l'onglet Pas à pas. Vous y retrouvez, dans l'ordre :

1. la poignée de main TCP (SYN, SYN-ACK, ACK), déclenchée par `create_connection()` ;
2. un segment de 15 octets, le message, déclenché par `sendall()`, et le même segment qui revient ;
3. les FIN des deux côtés, quand le bloc `with` se termine et ferme la prise.

Pendant ce temps, dans le terminal d'Akossiwa, le serveur a écrit trois lignes : l'adresse et le port du client, les octets reçus, et « le client a raccroché ». Cette dernière ligne vient d'un détail du code qu'il faut connaître : quand l'autre côté a fermé, `recv()` rend une chaîne **vide**. C'est la seule façon de savoir que la conversation est finie. Un serveur qui oublie ce test tourne en boucle sur des lectures vides.

### Des octets, pas du texte

Regardez la ligne du serveur : `reçu 15 octets : b'Bonjour du club'`. Le petit `b` devant les guillemets dit que ce ne sont pas des caractères, mais des **octets** (le type `bytes` de Python). Le réseau ne transporte que des octets. Le texte, avec ses accents, ses emojis et ses alphabets, doit être **encodé** avant de partir, puis **décodé** à l'arrivée. Les deux côtés doivent bien sûr utiliser le même encodage, et en 2026 c'est presque toujours UTF-8.

@labo prog vue=reseau node=sedjro titre="Texte et octets"
sedjro: python3 -c 'print("é".encode("utf-8"), len("é"), len("é".encode()))' => un caractère, deux octets
akossiwa: cd reseau => le dossier du club
akossiwa: python3 echo_serveur.py & => le serveur attend
sedjro: python3 -c 'import socket; socket.create_connection(("192.168.0.10", 5000)).sendall("salut")' => l'erreur classique : envoyer du texte au lieu d'octets

Le « é » occupe deux octets en UTF-8 (`c3 a9`). Retenez-le quand vous découperez un message : une limite de 1024 octets peut tomber au milieu d'un caractère, et le décodage échouera sur un morceau incomplet. Le salon de discussion, plus loin, s'en protège en recollant les morceaux avant de décoder.

La seconde commande échoue avec `TypeError: a bytes-like object is required, not 'str'`. Python refuse de deviner l'encodage à votre place. Remarquez que la connexion, elle, a bien été établie : l'erreur arrive après, au moment d'envoyer. C'est la faute la plus fréquente des débutants, et la correction tient en un mot : `"salut".encode()`.

## Lire une erreur réseau

Un programme réseau échoue souvent, et pas parce qu'il est mal écrit : le serveur est éteint, le câble débranché, le port déjà pris. Python le dit par une **exception**, affichée sous forme de *traceback*. Ce pavé fait peur la première fois, pourtant il se lit en dix secondes si l'on sait où regarder.

@labo prog vue=reseau node=sedjro titre="Trois façons d'échouer"
sedjro: echo test | python3 reseau/echo_client.py 192.168.0.12 => le portable de Mariam ne fait pas tourner de serveur
sedjro: python3 -c 'import socket; socket.create_connection(("192.168.0.99", 5000), timeout=3)' => une adresse où il n'y a personne
akossiwa: python3 -c 'import socket; s = socket.socket(); s.bind(("", 80))' => un port réservé, sans être administrateur

Un traceback se lit **de bas en haut**. La dernière ligne donne le type d'erreur et son message ; c'est presque toujours la seule qui compte. Les lignes au-dessus racontent le chemin : quel fichier, quelle ligne, quelle fonction appelait quelle autre. Les lignes qui mentionnent `/usr/lib/python3.13/socket.py` viennent de la bibliothèque de Python elle-même. L'erreur n'est pas là ; elle a seulement été remontée depuis là. Cherchez la dernière ligne qui pointe vers **votre** fichier : c'est votre ligne fautive.

Chacune de ces trois erreurs raconte quelque chose de précis sur le réseau.

- **ConnectionRefusedError, errno 111.** Le portable de Mariam est bien allumé et joignable, mais rien n'écoute sur le port 5000. Son noyau a répondu au SYN par un **RST**, et vous le voyez dans le Pas à pas. C'est une bonne nouvelle pour le dépannage : la machine répond, le chemin fonctionne, il manque seulement le service.
- **TimeoutError.** Personne n'a répondu. Sèdjro a demandé l'adresse MAC de 192.168.0.99 par ARP, encore et encore, sans réponse. Au bout de trois secondes, le délai fixé par `timeout=3`, Python a abandonné. Un pare-feu qui jette les paquets sans rien dire produit exactement le même symptôme, et on ne peut pas faire la différence depuis le client.
- **PermissionError, errno 13.** Sous Linux, les ports en dessous de 1024 sont réservés à l'administrateur. Un serveur web qui veut le port 80 démarre donc en root, ou reçoit une autorisation particulière (`CAP_NET_BIND_SERVICE`), ou se cache derrière un autre programme. Le réseau n'y est pour rien : c'est le noyau local qui refuse.

Le numéro, `errno`, vient du noyau. Il est le même en C, en Go ou en Rust, et c'est lui qu'on cherche sur Internet quand le message est traduit dans une autre langue. Voici ceux que vous croiserez le plus.

| Erreur Python | errno | Ce qui s'est passé sur le réseau |
|---|---|---|
| ConnectionRefusedError | 111 | Le SYN a reçu un RST : la machine répond, le port est fermé |
| TimeoutError | 110 | Rien n'est revenu dans le délai : machine absente, ou pare-feu qui jette |
| OSError « No route to host » | 113 | ARP sans réponse sur le réseau local, ou ICMP « hôte injoignable » d'un routeur |
| OSError « Network is unreachable » | 101 | Pas de route du tout dans la table de routage |
| ConnectionResetError | 104 | L'autre côté a coupé brutalement une connexion établie (RST) |
| BrokenPipeError | 32 | On écrit sur une connexion que l'autre côté a déjà fermée |
| OSError « Address already in use » | 98 | Un autre programme écoute déjà sur ce port, ou la prise précédente est en TIME_WAIT |
| socket.gaierror | -2, -3 | Le nom n'a pas pu être résolu : c'est un problème DNS, pas TCP |

La ligne `Address already in use` mérite qu'on s'y arrête, parce qu'elle vous arrivera. Lancez deux fois le serveur d'écho, et la seconde copie se plaint. C'est normal : un seul programme peut écouter sur un port donné. Mais l'erreur arrive aussi quand on arrête un serveur et qu'on le relance aussitôt : les connexions qu'il vient de fermer restent un moment en TIME_WAIT, et le noyau refuse prudemment de réattribuer le port. L'option `SO_REUSEADDR`, que vous verrez dans le serveur de discussion, lève cette précaution pour les connexions en TIME_WAIT, et seulement pour elles. Presque tous les serveurs l'activent.

@labo prog vue=reseau node=akossiwa titre="Le port est déjà pris"
akossiwa: cd reseau => le dossier du club
akossiwa: python3 echo_serveur.py & => une première copie du serveur
akossiwa: python3 echo_serveur.py => une seconde copie, sur le même port

## TCP est un flux, pas une suite de messages

Voici le piège le plus vicieux de la programmation réseau, parce qu'il ne se voit pas en test et ne se déclare qu'en production. TCP transporte un **flux d'octets**, pas des messages. Si le client fait deux `send()` de 10 octets chacun, le serveur peut recevoir un seul `recv()` de 20 octets, ou trois `recv()` de 7, 7 et 6. TCP garantit l'ordre et l'intégrité, pas le découpage.

Sur le petit réseau du club, tout arrive d'un bloc et le problème ne se montre pas. Sur une liaison mobile chargée, avec des pertes et des retransmissions, il se montrera. Le programme doit donc toujours savoir où finit un message. Il y a deux façons classiques de le faire.

La première est un **séparateur**. Chaque message se termine par un caractère convenu, souvent le retour à la ligne. Le receveur accumule les octets et découpe à chaque `\n`. C'est ce que font HTTP/1.1 pour ses en-têtes, SMTP, et le salon de discussion du club :

```
lignes = (restes[s] + donnees.decode("utf-8")).split("\n")
restes[s] = lignes.pop()      # le dernier morceau n'est peut-être pas fini
```

La seconde est un **préfixe de longueur**. Chaque message commence par sa taille, sur un nombre fixe d'octets, et le receveur lit d'abord la taille, puis exactement ce nombre d'octets. C'est le choix de presque tous les protocoles binaires : TLS, HTTP/2, les messages de Kafka ou de gRPC.

```
import struct

def envoyer(s, message):
    s.sendall(struct.pack("!I", len(message)) + message)    # 4 octets de longueur, puis le message

def recevoir_tout(s, n):
    morceaux = b""
    while len(morceaux) < n:
        bout = s.recv(n - len(morceaux))
        if not bout:
            raise ConnectionError("connexion fermée au milieu d'un message")
        morceaux += bout
    return morceaux

def recevoir(s):
    (taille,) = struct.unpack("!I", recevoir_tout(s, 4))
    return recevoir_tout(s, taille)
```

Remarquez la boucle dans `recevoir_tout`. Un seul `recv(n)` peut rendre moins de `n` octets, même au milieu d'un message. C'est pour la même raison que l'envoi utilise `sendall()` et pas `send()` : `send()` peut n'envoyer qu'une partie et vous rendre le nombre d'octets réellement pris, à vous de renvoyer le reste. `sendall()` fait cette boucle pour vous.

UDP ne connaît pas ce problème, mais il en a d'autres. Chaque `sendto()` produit un datagramme, et chaque `recvfrom()` en rend exactement un, entier. En revanche, un datagramme peut se perdre, arriver en double ou dans le désordre, et personne ne vous préviendra.

## Une question DNS fabriquée à la main

Changeons d'échelle. Jusqu'ici, le message était du texte, et le noyau faisait tout le reste. Avec UDP, rien ne vous empêche de construire vous-même un protocole entier, octet par octet. C'est exactement ce que fait le script de Mariam : une question DNS, sans bibliothèque DNS, sans `dig`, avec seulement `socket` et `struct`.

@labo prog vue=reseau node=mariam titre="Le DNS sans dig"
mariam: cd reseau => le dossier, côté Mariam
mariam: cat dns_a_la_main.py => le script
mariam: python3 dns_a_la_main.py www.reseau.fr => une question, une réponse
mariam: python3 dns_a_la_main.py inexistant.reseau.fr => un nom qui n'existe pas

Le module `struct` est l'outil qui transforme des nombres en octets selon un format, et l'inverse. Le format commence ici par `!`, qui veut dire « ordre du réseau » : l'octet de poids fort d'abord (*big-endian*). Tous les protocoles d'Internet l'utilisent. Votre processeur, lui, range probablement les nombres dans l'autre sens. Sans le `!`, le nombre 1 partirait sous la forme `01 00` au lieu de `00 01`, et le serveur lirait 256. Les autres lettres disent la taille de chaque champ : `B` pour un octet, `H` pour deux, `I` pour quatre, `4s` pour quatre octets bruts.

L'en-tête DNS est fait de six nombres de 16 bits : `"!HHHHHH"`. Le premier est un **identifiant** tiré au hasard. Le résolveur le recopie dans sa réponse, et le script vérifie qu'il retrouve bien le sien. Ce n'est pas un détail : un identifiant prévisible permettrait à un tiers d'envoyer une fausse réponse qui serait acceptée. C'est pour cela que les vrais résolveurs tirent aussi le port source au hasard, ce que fait le noyau pour vous ici.

Le nom, lui, ne voyage pas avec ses points. Chaque morceau est précédé de sa longueur : `www.reseau.fr` devient `03 77 77 77 06 72 65 73 65 61 75 02 66 72 00`, soit 3 « www », 6 « reseau », 2 « fr » et un zéro final. Regardez la requête affichée par le script, vous la reconnaîtrez dans les octets.

Dans la réponse, le nom n'est pas répété : à sa place, deux octets qui commencent par `c0`. C'est un **pointeur**, une petite compression du DNS qui veut dire « même nom qu'à l'octet 12 », c'est-à-dire celui de la question. Le script le détecte avec `reponse[i] & 0xC0 == 0xC0`, et saute ces deux octets.

Pour le nom inexistant, la réponse arrive bien, mais avec le code retour 3 et zéro réponse. C'est **NXDOMAIN**, « ce nom n'existe pas ». C'est le même code que `dig` affichait dans le champ `status`, sauf que cette fois vous l'avez lu vous-même dans les quatre derniers bits du deuxième champ de l'en-tête.

!! [Dans la vraie vie] Écrire son propre client DNS est un excellent exercice et une mauvaise idée en production. Les bibliothèques sérieuses (dnspython, par exemple) gèrent la troncature et le repli sur TCP, EDNS, DNSSEC, les pointeurs en chaîne et cent cas tordus. Le script du club fait confiance au résolveur et lit la réponse sans précaution : un serveur malveillant pourrait l'envoyer lire hors du tableau. Vérifier chaque longueur avant de lire, c'est le premier réflexe d'un programme qui reçoit des données du réseau.

### Décoder un en-tête IP

Le dernier script fait le chemin inverse : il part d'octets déjà capturés, tels que `tcpdump -x` les affiche, et les découpe en champs. Akossiwa a recopié les vingt premiers octets d'un ping de Sèdjro vers sa machine.

@labo prog vue=reseau node=akossiwa titre="Un en-tête IP, champ par champ"
akossiwa: cd reseau => le dossier du club
akossiwa: cat entete_ip.py => le script
akossiwa: python3 entete_ip.py => les vingt octets, lus comme le noyau les lit

Le format `"!BBHHHBBH4s4s"` suit exactement le schéma de l'en-tête IPv4 que vous avez vu au [niveau 3](#/livre/couche3) : un octet qui mêle version et longueur d'en-tête, un octet de type de service, deux octets de longueur totale, et ainsi de suite jusqu'aux deux adresses de quatre octets. Quand un champ fait moins d'un octet, on le sort avec des opérations sur les bits : `v_ihl >> 4` garde les quatre bits de gauche (la version, 4), `v_ihl & 0x0F` ceux de droite (la longueur, 5 mots de 4 octets, soit 20).

La fin du script vérifie la **somme de contrôle**. On additionne tout l'en-tête par mots de 16 bits, en rabattant les retenues, et un en-tête intact donne `0xFFFF`. Changez un seul chiffre de la capture, et la somme devient fausse : c'est ce calcul qu'un routeur refait sur chaque paquet avant de le transmettre, et qu'il refait encore après avoir baissé le TTL.

## Plusieurs clients à la fois

Le serveur d'écho a un défaut gênant : il sert ses clients **un par un**. Pendant qu'il discute avec Sèdjro, la connexion de Mariam est acceptée par le noyau, mais elle attend dans la file sans que personne ne lui réponde. Pour un écho de quelques millisecondes, ce n'est pas grave. Pour un salon de discussion où chacun reste connecté une heure, c'est inutilisable.

Il existe trois grandes façons de servir plusieurs clients en même temps.

| Méthode | Le principe | Bon pour |
|---|---|---|
| Un fil (*thread*) par client | Chaque connexion a son propre fil d'exécution, qui peut attendre sans bloquer les autres | Peu de clients, code simple à lire |
| `select()` | Un seul programme demande au noyau : « lesquelles de ces prises ont quelque chose à lire ? », et ne traite que celles-là | Beaucoup de clients, peu de calcul |
| `asyncio` | Le même principe que `select()`, habillé pour qu'on écrive le code comme s'il était séquentiel (`async`, `await`) | Le choix moderne en Python, pour les serveurs comme pour les clients |

Le salon du club utilise les deux premières. Le serveur fait tout avec `select()`. Le client a besoin de deux choses en même temps, lire le clavier et écouter le salon : un fil s'occupe du réseau, le programme principal du clavier.

@labo prog vue=reseau node=akossiwa titre="Le salon du club"
akossiwa: cd reseau => le dossier du club
akossiwa: cat chat_serveur.py => le serveur, avec select()
akossiwa: python3 chat_serveur.py & => le salon ouvre sur le port 6000
mariam: sleep 60 | python3 reseau/chat_client.py 192.168.0.10 Mariam & => Mariam entre et reste connectée une minute
sedjro: echo "Bonjour tout le monde" | python3 reseau/chat_client.py 192.168.0.10 Sedjro => Sèdjro entre, dit bonjour, et repart
akossiwa: ss -tnp => qui est encore connecté, et à quel programme

Dans le terminal d'Akossiwa, le serveur raconte : deux connexions, deux noms, un départ. Dans celui de Mariam, le message de Sèdjro est arrivé, précédé de son nom entre crochets. Le `ss -tnp` final montre une seule connexion établie, celle de Mariam, tenue par le même processus python3 que la prise d'écoute, mais avec un autre numéro de fichier (`fd=4`). C'est la prise rendue par `accept()`.

Le cœur du serveur tient en une ligne :

```
lisibles, _, _ = select.select([serveur, *noms], [], [])
```

Le programme donne au noyau la liste de toutes ses prises, celle d'écoute plus celle de chaque participant, et s'endort. Le noyau le réveille dès qu'au moins une a quelque chose à lire : un nouveau client sur la prise d'écoute, un message sur une autre, ou une fermeture. Pas de fil, pas de verrou, un seul programme qui ne fait jamais rien d'autre qu'attendre ou répondre. Les gros serveurs (nginx, Node.js, Redis) reposent sur ce modèle, avec des variantes plus rapides de `select()` : `epoll` sous Linux, `kqueue` sous BSD et macOS.

Le salon a aussi ses limites, et c'est un bon exercice de les trouver. Il fait confiance au nom que donne chaque client, si bien que n'importe qui peut entrer sous le nom d'Akossiwa. Rien n'est chiffré : un `tcpdump` sur le Wi-Fi de Mariam montre tous les messages en clair. Enfin, si un client lent ne lit plus, `sendall()` finira par bloquer tout le salon pour lui. Un vrai service ajouterait TLS, une authentification et des envois non bloquants.

## Le Python du simulateur

Le Python qui tourne dans ce cours est une réimplémentation, faite pour le simulateur. Il imite Python 3.13 d'assez près pour que les scripts du club produisent, au caractère près, ce qu'ils produiraient sur une vraie machine, y compris les messages d'erreur. Mais il ne fait pas tout, et vous devez le savoir avant d'écrire vos propres scripts.

Ce qui marche : les types de base, les fonctions, les classes et les exceptions, les compréhensions, les f-strings, `with`, l'interpréteur interactif (tapez `python3` sans argument), et les modules `socket`, `struct`, `select`, `threading`, `json`, `time`, `sys`, `os`, `random`, `math`, `ipaddress`, `hashlib` (SHA-1), `base64`, ainsi que `python3 -m http.server` et `python3 -m json.tool`.

Ce qui manque : `asyncio`, les générateurs écrits avec `yield`, les entiers plus grands que 2⁵³, le module `ssl`, et toute bibliothèque qu'il faudrait installer avec `pip`. Les tracebacks n'affichent pas non plus les petits soulignements `^^^^` que Python 3.13 ajoute sous la partie fautive d'une ligne.

Si votre script a besoin de l'un de ces éléments, testez-le sur une vraie machine. Python est installé presque partout, et rien de ce que vous avez appris ici ne change.

### Un serveur web en une commande

Python est livré avec un petit serveur web, très pratique pour partager un dossier le temps d'un après-midi.

@labo prog vue=reseau node=akossiwa titre="Un serveur web de dépannage"
akossiwa: cd reseau => le dossier à partager
akossiwa: python3 -m http.server 8000 & => tout le dossier, servi sur le port 8000
sedjro: curl -s http://192.168.0.10:8000/ => la liste des fichiers, en HTML
sedjro: curl -sI http://192.168.0.10:8000/LISEZMOI => les en-têtes d'un fichier
sedjro: curl -s http://192.168.0.10:8000/secret.txt => un fichier qui n'existe pas

Chaque requête laisse une ligne dans le terminal d'Akossiwa, avec l'adresse du client et le code de réponse. Notez la version annoncée : `HTTP/1.0`. Ce serveur est volontairement minimal, il ferme la connexion après chaque réponse.

!! [Attention] `http.server` sert **tout** le dossier courant et ses sous-dossiers, à tout le réseau, sans mot de passe ni chiffrement. Sa propre documentation le déconseille en production. Utilisez-le sur un réseau que vous connaissez, coupez-le avec Ctrl+C dès que le transfert est fini, et ne le lancez jamais depuis votre dossier personnel, qui contient peut-être vos clés SSH.

## Pour aller plus loin

Les scripts du club n'utilisent que la bibliothèque standard, et c'est voulu : vous savez désormais ce qui se passe sous les outils. Dans la vraie vie, on écrit rarement une socket à la main, on s'appuie sur des bibliothèques qui ont déjà résolu les pièges.

- **Pour parler HTTP**, on utilise `requests` ou `httpx`. Ce dernier sait faire de l'HTTP/2 et de l'asynchrone. Un `httpx.get(url, timeout=5)` fait la résolution DNS, la connexion TCP, la poignée de main TLS, la requête et le décodage, en une ligne.
- **Pour servir beaucoup de clients**, on passe à `asyncio`, et à des cadres comme FastAPI (que vous avez croisé dans [Le Web](#/livre/web)) ou aiohttp.
- **Pour chiffrer**, le module `ssl` enveloppe une socket TCP dans TLS : `ssl.create_default_context().wrap_socket(s, server_hostname=nom)`. Il vérifie le certificat par défaut. Ne désactivez jamais cette vérification « pour tester » dans un code qui partira en production.
- **Pour piloter des équipements**, les administrateurs réseau utilisent Netmiko (SSH vers les routeurs et les switchs), NAPALM (une même interface pour plusieurs marques), ncclient pour NETCONF, et gNMI pour la télémétrie en continu. Ce sont les briques que des outils comme Ansible, vu dans [Automatiser le réseau](#/livre/automatiser), utilisent en coulisse.
- **Pour fabriquer des paquets de toutes pièces**, Scapy permet d'écrire n'importe quel en-tête, champ par champ. C'est un outil d'apprentissage et de test remarquable, à réserver à votre propre laboratoire : envoyer des paquets forgés sur un réseau qui n'est pas le vôtre peut le perturber, et c'est puni par la loi.

Quelques règles valent quel que soit le langage. Mettez toujours un délai d'attente (`timeout`), car un réseau qui ne répond pas ne vous préviendra pas. Considérez chaque octet reçu comme suspect : vérifiez les longueurs avant de lire, limitez la taille de ce que vous acceptez, n'exécutez jamais ce qui arrive. Écoutez sur `127.0.0.1` tant que vous n'avez pas besoin d'autre chose. Et fermez ce que vous ouvrez, de préférence avec `with`.

## Travaux pratiques

Akossiwa veut que chaque membre du club fasse le tour complet : un serveur, un client, une erreur comprise, un paquet construit à la main, et un vrai salon à plusieurs.

@tp programmer

## Ce qu'il faut retenir

- Un programme ne fabrique pas ses paquets. Il demande au noyau, par quelques appels (`socket`, `bind`, `listen`, `accept`, `connect`, `send`, `recv`, `close`), et le noyau fait le travail des couches 2 à 4.
- `accept()` rend une nouvelle prise pour chaque client ; la prise d'écoute reste en écoute. `recv()` qui rend une chaîne vide signifie que l'autre côté a fermé.
- Le réseau ne transporte que des octets. Le texte doit être encodé (UTF-8) avant l'envoi et décodé à l'arrivée, et un caractère peut occuper plusieurs octets.
- Une erreur réseau se lit par sa dernière ligne. Connexion refusée : un RST, la machine répond mais rien n'écoute. Délai dépassé : rien n'est revenu. Permission refusée : le noyau local refuse un port réservé.
- TCP est un flux : le découpage des envois n'est pas conservé. Il faut un séparateur ou un préfixe de longueur pour retrouver les messages.
- `struct` et le format `!` produisent les octets dans l'ordre du réseau, celui de tous les protocoles d'Internet.
- Pour servir plusieurs clients : un fil par client, `select()` ou `asyncio`. Les grands serveurs utilisent la deuxième famille.
- Toujours un délai d'attente, toujours vérifier ce qu'on reçoit, écouter sur `127.0.0.1` par défaut.

## Projet

@quiz
? Le serveur d'Akossiwa a trois clients connectés. Combien de prises TCP a-t-il ouvertes ?
- Une seule, partagée par tous les clients
- Trois, une par client
+ Quatre : la prise d'écoute, plus une par client
= accept() crée une nouvelle prise pour chaque client. La prise d'écoute reste en LISTEN pour accueillir les suivants.
? Le client de Sèdjro reçoit « ConnectionRefusedError: [Errno 111] » en appelant le portable de Mariam. Que peut-on en conclure ?
- Le portable de Mariam est éteint
+ Le portable répond, mais aucun programme n'écoute sur ce port
- Un routeur bloque le passage
= Le refus vient d'un RST envoyé par la machine elle-même. Une machine éteinte ou un pare-feu qui jette donneraient plutôt un délai dépassé.
? Sèdjro envoie « Bonjour » puis « ça va ? » avec deux sendall() successifs. Que peut recevoir le serveur ?
- Toujours deux recv() : « Bonjour », puis « ça va ? »
+ N'importe quel découpage : les deux messages collés, ou coupés ailleurs
- Seulement le premier message, le second étant perdu
= TCP garantit l'ordre et l'intégrité des octets, pas les limites entre les envois. Le protocole doit prévoir un séparateur ou un préfixe de longueur.
? Pourquoi le format de struct commence-t-il par « ! » dans le script DNS ?
- Pour signaler une donnée urgente
+ Pour écrire les nombres dans l'ordre du réseau, octet de poids fort d'abord
- Pour que Python vérifie la somme de contrôle
= Les protocoles d'Internet sont big-endian. Sans « ! », Python utiliserait l'ordre du processeur, souvent l'inverse, et le serveur lirait des nombres faux.
? Le script DNS reçoit une réponse avec le code retour 3 et zéro réponse. Qu'est-ce que cela signifie ?
- Le résolveur n'a pas répondu à temps
- La requête était mal formée
+ Le nom demandé n'existe pas (NXDOMAIN)
= Le code retour occupe les quatre derniers bits du champ des drapeaux. 0 veut dire « tout va bien », 3 « ce nom n'existe pas ».
? Akossiwa arrête son serveur avec Ctrl+C et le relance aussitôt. Il refuse de démarrer : « Address already in use ». Pourquoi ?
- Le Ctrl+C n'a pas vraiment arrêté le programme
+ Les connexions qu'il vient de fermer sont encore en TIME_WAIT, et le noyau protège le port
- Un autre élève a pris le port entre-temps
= L'option SO_REUSEADDR, activée avant bind(), permet de reprendre le port malgré les connexions en TIME_WAIT. Presque tous les serveurs l'activent.
? Mariam veut partager un dossier avec python3 -m http.server. Quelle précaution est la plus importante ?
- Choisir un port au-dessus de 8000
+ Le lancer depuis un dossier qui ne contient que ce qu'elle veut partager, et l'arrêter ensuite
- Ajouter « https:// » devant l'adresse
= http.server sert tout le dossier courant à tout le réseau, sans mot de passe ni chiffrement. Le lancer depuis son dossier personnel exposerait ses clés et ses documents.

@projet titre="Votre propre salon de discussion" questions=7 tp=programmer

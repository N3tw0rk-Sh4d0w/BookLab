# Parler en couches

résumé: Ce qu'est un protocole, pourquoi on découpe le réseau en couches, et comment chaque couche glisse le message dans sa propre enveloppe.

Envoyer une photo à un ami à l'autre bout du monde demande de résoudre une foule de problèmes à la fois. Transformer la photo en une suite de 0 et de 1. Trouver où se trouve l'ami. Choisir un chemin parmi des milliers. Faire passer les 0 et les 1 dans un câble, puis dans l'air, puis dans une fibre sous l'océan. Vérifier que rien ne s'est perdu en route. Et à l'arrivée, remettre la photo à la bonne application, pas au jeu qui tourne à côté.

Personne ne sait écrire un programme qui fasse tout ça d'un coup. Alors on fait comme partout ailleurs : on découpe le travail. C'est l'idée la plus importante de ce cours, et elle tient en un mot : les **couches**.

## Qu'est-ce qu'un protocole ?

Pensez à un appel téléphonique. Celui qui décroche dit « Allô ? ». L'autre se présente. On parle à tour de rôle, on fait répéter quand on n'a pas compris, on se dit au revoir avant de raccrocher. Personne ne vous a appris ces règles par écrit, mais tout le monde les suit, et c'est grâce à elles que la conversation fonctionne.

Un **protocole**, c'est exactement ça, en beaucoup plus strict : un ensemble de règles que deux machines s'engagent à respecter pour se comprendre. Un protocole dit :

- **qui parle en premier**, et ce qu'il doit dire ;
- **la forme exacte des messages** : quelle information se trouve à quel endroit, sur combien d'octets ;
- **quoi faire quand quelque chose va mal** : un message perdu, abîmé, ou qui n'arrive jamais.

Les machines n'improvisent pas. Si une règle n'est pas respectée à l'octet près, le message est ignoré. C'est pour ça que ces règles sont écrites noir sur blanc, dans les RFC dont nous avons parlé à la séance précédente.

## Pourquoi des couches ?

Plutôt qu'un énorme protocole qui ferait tout, on en empile plusieurs, chacun responsable d'**un seul problème**. Chacun se repose sur celui du dessous et rend service à celui du dessus, sans se soucier du reste.

Prenez une lettre. Vous écrivez le contenu, sans vous demander si elle voyagera en camion ou en avion. Vous mettez l'adresse sur l'enveloppe, sans savoir par quels centres de tri elle passera. Le centre de tri choisit la route, sans ouvrir l'enveloppe. Le chauffeur conduit, sans savoir ce qu'il transporte. Si demain la poste remplace ses camions par des trains, vous écrivez vos lettres exactement de la même façon.

En réseau, c'est pareil, et c'est ce qui a permis à Internet de traverser soixante ans sans s'effondrer :

- votre navigateur fonctionne pareil en Wi-Fi, par câble ou en 5G : seules les couches du bas changent ;
- le passage d'IPv4 à IPv6 ne demande de changer ni les câbles, ni les applications ;
- quand le Wi-Fi 7 arrive, il remplace le Wi-Fi 6 sans que TCP ni le Web ne s'en aperçoivent.

## Le modèle OSI : sept couches

Dans les années 1980, l'organisation internationale de normalisation (l'ISO) a décrit un découpage de référence en **sept couches** : le **modèle OSI**. On le numérote du bas vers le haut. Cliquez sur chaque couche pour voir son rôle.

@anim osi

En une phrase chacune :

| Couche | Nom | La question qu'elle règle | Ce que vous y croiserez en 2026 |
|---|---|---|---|
| 7 | Application | Que veut l'utilisateur ? | HTTP, DNS, SSH, le courrier électronique |
| 6 | Présentation | Sous quelle forme sont les données ? | Les formats de texte et d'images, la compression |
| 5 | Session | Comment tenir une conversation dans la durée ? | L'ouverture et la reprise des échanges |
| 4 | Transport | À quelle application, et est-ce que tout est arrivé ? | TCP, UDP, QUIC, les ports |
| 3 | Réseau | Comment aller d'un réseau à un autre ? | IPv4, IPv6, les routeurs |
| 2 | Liaison | Comment parler à mon voisin direct ? | Ethernet, Wi-Fi, les adresses MAC, les switchs |
| 1 | Physique | Comment faire passer des 0 et des 1 ? | Les câbles, la fibre, les ondes radio |

ii [Pour les retenir dans l'ordre] Du bas vers le haut : **P**our **L**e **R**éseau, **T**out **S**e **P**asse **A**utomatiquement. Physique, Liaison, Réseau, Transport, Session, Présentation, Application.

Les couches 1 à 4 s'occupent d'**acheminer** les messages : ce sont les couches « réseau », le cœur de ce cours. Les couches 5 à 7 s'occupent de ce que les messages **veulent dire**.

## Le modèle TCP/IP, celui qu'on utilise vraiment

Le modèle OSI est une référence, un vocabulaire commun. Mais Internet n'a pas été construit à partir de lui : TCP/IP existait déjà, avec son propre découpage, plus simple, en **quatre couches**.

| Modèle TCP/IP | Correspond dans OSI à | Exemples |
|---|---|---|
| Application | 5, 6 et 7 | HTTP, DNS, SSH, TLS |
| Transport | 4 | TCP, UDP, QUIC |
| Internet | 3 | IPv4, IPv6, ICMP |
| Accès au réseau | 1 et 2 | Ethernet, Wi-Fi, fibre |

Dans la vraie vie, tout le monde mélange les deux : on décrit les protocoles avec le modèle TCP/IP, mais on garde les **numéros** d'OSI pour se comprendre. Un administrateur parlera d'un « switch de niveau 2 », d'un « problème de couche 1 » (un câble débranché) ou d'un « répartiteur de charge de niveau 7 ». Ce cours fait pareil : les couches 1, 2, 3, 4 et 7, chacune avec sa couleur, la même partout.

!! Les modèles sont des cartes, pas le territoire. Certains protocoles modernes débordent des cases : QUIC, par exemple, fait à la fois le travail de transport et de chiffrement, et voyage au-dessus d'UDP. Ce n'est pas une erreur : le découpage sert à comprendre, pas à interdire.

## Deux règles d'or

Le découpage en couches ne fonctionne que si tout le monde respecte deux règles.

1. **Sur une même machine, une couche ne parle qu'à ses voisines du dessus et du dessous.** Le navigateur (couche 7) ne s'occupe jamais du câble : il confie son message à la couche 4, qui le confie à la couche 3, et ainsi de suite.
2. **D'une machine à l'autre, chaque couche ne parle qu'à la même couche en face.** La couche 4 de votre ordinateur s'adresse à la couche 4 du serveur ; la couche 3 à la couche 3. Pour se parler, chacune écrit dans **son propre en-tête**, que seule sa jumelle d'en face lira.

## L'encapsulation : des enveloppes dans des enveloppes

Voici comment ces deux règles fonctionnent ensemble. À l'envoi, le message **descend** les couches, et chacune ajoute devant lui son en-tête, comme une enveloppe glissée autour de la précédente :

1. l'application prépare ses données (une requête Web, par exemple) ;
2. la couche 4 ajoute un en-tête avec les **ports** : à quelle application c'est destiné ;
3. la couche 3 ajoute un en-tête avec les **adresses IP** : de quelle machine à quelle machine ;
4. la couche 2 ajoute un en-tête avec les **adresses MAC** : vers quel voisin direct, et une petite somme de contrôle à la fin, pour détecter les erreurs ;
5. la couche 1 transforme le tout en signal : électricité, lumière ou ondes.

À l'arrivée, le message **remonte** : chaque couche lit l'en-tête qui la concerne, l'enlève, et passe le reste à la couche du dessus. C'est la **décapsulation**.

@anim encaps

Chaque étape a son nom, et vous les entendrez souvent :

| Couche | Ce qu'on appelle le message |
|---|---|
| 7 | les données |
| 4 | un **segment** (TCP) ou un **datagramme** (UDP) |
| 3 | un **paquet** |
| 2 | une **trame** |
| 1 | des **bits** |

Et les appareils au milieu du chemin ? Ils n'ouvrent que les enveloppes dont ils ont besoin. Un **switch** lit l'enveloppe de la couche 2 pour choisir la bonne prise, et ne regarde pas plus loin. Un **routeur** ouvre jusqu'à la couche 3 pour choisir le prochain réseau, puis remet une nouvelle enveloppe de couche 2 pour le voisin suivant. Seules les deux machines aux extrémités ouvrent tout.

## Voir les enveloppes en vrai

Dans le simulateur, l'onglet **Trame** montre un vrai message, octet par octet, avec la couleur de chaque couche. Lancez le `ping`, puis cliquez sur une trame : vous verrez l'enveloppe de la couche 2 autour de celle de la couche 3, autour du message lui-même.

@labo deux vue=trame titre="Les enveloppes d'un vrai message"
koffi: ping -c 1 192.168.0.2 => une question, une réponse

Passez ensuite sur l'onglet **Pas à pas** et relancez la commande : vous verrez chaque couche ajouter son enveloppe sur la première machine, puis les retirer une à une sur la seconde.

## Ce qu'il faut retenir

- Un protocole est un ensemble de règles strictes pour que deux machines se comprennent.
- Le travail est découpé en couches : chacune règle un seul problème, et on peut en changer une sans toucher aux autres.
- Le modèle OSI a sept couches ; le modèle TCP/IP, celui d'Internet, en a quatre. On garde les numéros d'OSI pour parler.
- Sur une machine, une couche ne parle qu'à ses voisines ; d'une machine à l'autre, chaque couche ne parle qu'à sa jumelle, à travers son en-tête.
- À l'envoi, chaque couche ajoute son enveloppe (encapsulation) ; à l'arrivée, chacune retire la sienne (décapsulation).

## Projet de la séance

Première épreuve : ranger chaque chose dans sa couche. Vous en aurez besoin dans toutes les séances suivantes, alors autant que ce soit un réflexe.

@anim ranger

@quiz
? Qu'est-ce qu'un protocole ?
- Un programme qui accélère Internet
+ Un ensemble de règles que deux machines suivent pour se comprendre
- Un câble spécial pour relier deux réseaux
= Qui parle en premier, la forme exacte des messages, quoi faire en cas d'erreur : tout est écrit.
? Quel est le rôle de la couche 2 ?
- Relier des réseaux différents
+ Faire communiquer les appareils d'un même réseau local
- Choisir le bon programme sur la machine
= Relier des réseaux, c'est la couche 3. Choisir le programme, c'est la couche 4.
? Pourquoi est-ce si utile que les couches soient indépendantes ?
- Pour que les messages aillent plus vite
+ Pour pouvoir en remplacer une sans toucher aux autres
- Pour chiffrer les données
= Du Wi-Fi 6 au Wi-Fi 7, d'IPv4 à IPv6 : on change une couche, le reste ne bouge pas.
? À l'envoi d'un message, dans quel ordre traverse-t-on les couches ?
+ De la couche 7 vers la couche 1
- De la couche 1 vers la couche 7
- Dans n'importe quel ordre
= On descend à l'envoi, on remonte à la réception.
? Que fait chaque couche au message que lui confie la couche du dessus ?
- Elle le chiffre
+ Elle ajoute son propre en-tête autour, sans toucher au reste
- Elle le découpe en morceaux d'un octet
= Des enveloppes dans des enveloppes : à l'arrivée, chaque couche n'ouvre que la sienne.
? Jusqu'à quelle couche un routeur ouvre-t-il les enveloppes ?
- Jusqu'à la couche 2
+ Jusqu'à la couche 3
- Jusqu'à la couche 7
= Il lit l'adresse IP pour choisir le prochain réseau. Le contenu ne le regarde pas.

@projet titre="Chaque chose dans sa couche" questions=5 defis=ranger:10

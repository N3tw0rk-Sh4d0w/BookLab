# D'ARPANET à votre poche

résumé: Pourquoi Internet ressemble à une toile, comment il est né, et qui le fait tourner aujourd'hui.

Internet n'a pas de propriétaire. Il n'a pas de siège social, pas de grand ordinateur central, pas d'interrupteur général. Et pourtant, il fonctionne, jour et nuit, pour six milliards de personnes. Comment une chose aussi gigantesque peut-elle tenir debout sans chef ?

La réponse se trouve dans quelques idées très simples, nées il y a une soixantaine d'années. Remontons le temps.

## Le problème des années 1960

À l'époque, le grand réseau, c'est le téléphone. Quand vous appelez quelqu'un, des centraux téléphoniques réservent pour vous un fil continu, de bout en bout, pendant toute la durée de l'appel. On appelle ça la **commutation de circuits**. C'est simple et efficace pour la voix, mais cela pose deux problèmes :

- **tout passe par des centraux.** Si un central tombe en panne, ou s'il est détruit, toute une région est coupée ;
- **le fil réservé est souvent vide.** Pendant les silences, il ne transporte rien, et personne d'autre ne peut s'en servir.

Au même moment, les ordinateurs sont rares, énormes et hors de prix. Les chercheurs américains aimeraient utiliser à distance ceux des autres universités, et échanger leurs résultats. Il leur faut un autre genre de réseau.

## Deux idées qui changent tout

### Première idée : le maillage

Au début des années 1960, l'ingénieur Paul Baran propose de relier les machines **comme les fils d'un filet**, chacune à plusieurs voisines, sans centre. Si un point disparaît, les messages font un détour par un autre chemin.

Essayez vous-même : cliquez sur des points pour les détruire, dans le réseau centralisé puis dans le réseau maillé.

@anim maille

Le réseau centralisé s'écroule dès qu'on touche au centre. Le réseau maillé, lui, encaisse les pertes et trouve toujours un chemin, tant qu'il en reste un.

### Deuxième idée : les paquets

Baran, et indépendamment le Britannique Donald Davies (qui leur donne leur nom), proposent aussi de **découper chaque message en petits morceaux**, les **paquets**. Chaque paquet porte l'adresse du destinataire et voyage seul, de proche en proche. À l'arrivée, on les remet dans l'ordre.

Imaginez un déménagement. Avec un seul camion, il faut réserver la route du début à la fin. Avec plein de petites voitures numérotées, chacune prend la route la plus libre au moment où elle part, et si une rue est bouchée, les suivantes passent ailleurs. Et sur la même route, les voitures de plusieurs déménagements se mélangent sans se gêner : personne ne réserve rien.

| | Commutation de circuits (le téléphone d'antan) | Commutation de paquets (Internet) |
|---|---|---|
| Avant de parler | on réserve un chemin complet | on n'attend rien, on envoie |
| Le chemin | le même pour toute la conversation | chaque paquet peut prendre le sien |
| Si un point tombe | la communication est coupée | les paquets suivants font un détour |
| Les silences | gaspillent la ligne réservée | laissent la place aux paquets des autres |

Ces deux idées, le maillage et les paquets, sont toujours au cœur d'Internet. Tout le reste de ce cours en découle.

## ARPANET : quatre machines et un plantage

L'agence américaine de recherche pour la défense, l'ARPA, finance le premier réseau de ce type : **ARPANET**.

Le 29 octobre 1969, un étudiant de l'université de Californie à Los Angeles tente de se connecter à un ordinateur de l'institut de recherche de Stanford (SRI), à plus de 500 kilomètres de là. Il tape `L`, puis `O`… et le système plante. Le tout premier message d'Internet est donc « LO ». Une heure plus tard, la connexion fonctionne.

Ce ne sont pas les ordinateurs eux-mêmes qui forment le réseau. À côté de chacun, on installe une armoire de la taille d'un réfrigérateur, l'**IMP** (_Interface Message Processor_), chargée de découper, d'envoyer et d'aiguiller les paquets : le tout premier routeur.

@photo imp-arpanet | Le panneau d'un IMP, exposé aujourd'hui au Computer History Museum, en Californie

En décembre 1969, ARPANET relie **quatre machines**, dans quatre universités de l'ouest des États-Unis. Le réseau grandit vite, et en 1971 apparaît son application vedette : le courrier électronique, avec son fameux `@` pour séparer le nom de la personne de celui de sa machine.

## Le réseau des réseaux

Au début des années 1970, ARPANET n'est plus seul. Des réseaux par radio et par satellite apparaissent, et en France, l'équipe de Louis Pouzin construit **Cyclades**. Cyclades introduit une idée décisive : le réseau se contente de transporter des paquets indépendants, sans rien garantir, et ce sont **les machines aux deux bouts** qui vérifient que tout est bien arrivé. Un réseau simple au milieu, de l'intelligence aux extrémités.

Problème : tous ces réseaux sont incompatibles. En 1974, Vint Cerf et Bob Kahn, inspirés notamment par Cyclades, décrivent un langage commun pour les relier : ce sera **TCP/IP**. IP s'occupe d'acheminer les paquets d'un réseau à l'autre ; TCP, aux deux bouts, vérifie que rien ne manque et remet tout dans l'ordre.

Le **1er janvier 1983**, toutes les machines d'ARPANET passent à TCP/IP le même jour. C'est la date de naissance officielle d'**Internet**, littéralement « entre les réseaux ». La même année naît le **DNS**, l'annuaire qui permet d'écrire des noms plutôt que des numéros. Il est toujours là, et vous le rencontrerez au niveau 4.

ii Les protocoles que vous allez étudier sont pour beaucoup des contemporains de cette époque : IP, TCP, UDP, ARP, Ethernet et le DNS datent tous des années 1970 et 1980. Ils ont été améliorés, complétés, et certains ont un successeur, mais leurs idées n'ont pas bougé.

## Le Web arrive

En 1989, au CERN, près de Genève, Tim Berners-Lee cherche un moyen de partager des documents entre physiciens. Il invente trois choses : un format de page avec des liens (**HTML**), une façon de demander une page à un serveur (**HTTP**), et une adresse pour chaque page (l'**URL**). Le **Web** est né. En 1993, le CERN le met gratuitement à la disposition de tous, et le premier navigateur grand public capable d'afficher des images, Mosaic, sort la même année.

@photo next-cube | Un ordinateur NeXT, en forme de cube : c'est sur une machine de ce modèle que Tim Berners-Lee a écrit le premier serveur et le premier navigateur Web

À partir de là, Internet quitte les laboratoires. En 1995, le réseau devient commercial, les fournisseurs d'accès se multiplient, et le grand public arrive.

!! **Internet et le Web, ce n'est pas la même chose.** Internet, c'est le réseau qui transporte les paquets. Le Web n'est qu'une des applications qui l'utilisent, comme le courrier électronique, les appels vidéo, les jeux en ligne ou la messagerie de votre téléphone.

## Internet dans la poche

Depuis, Internet n'a pas changé de principe, mais il a changé de visage.

- **Le Wi-Fi** apparaît en 1997 ; aujourd'hui, la plupart des appareils n'ont même plus de prise pour un câble.
- **Le haut débit** remplace les modems qui sifflaient sur la ligne téléphonique : l'ADSL dans les années 2000, puis la **fibre**, qui transporte la lumière jusque dans les maisons.
- **Le smartphone**, à partir de 2007, met Internet dans toutes les poches. Dans une grande partie du monde, en Afrique, en Asie du Sud ou en Amérique latine, la plupart des gens découvrent Internet sur un téléphone, par le réseau mobile, sans jamais passer par un ordinateur.
- **La pénurie d'adresses.** En 2011, l'organisme qui distribue les adresses IPv4 donne ses derniers blocs : il n'y en a plus assez pour tout le monde. La relève, **IPv6**, se déploie depuis.
- **La vidéo et le cloud.** Les vidéos représentent aujourd'hui l'essentiel du trafic, et une grande partie de ce que vous utilisez tourne dans d'immenses centres de données.
- **Le chiffrement partout.** Il y a quinze ans, la plupart des pages circulaient en clair ; aujourd'hui, presque toutes sont chiffrées (HTTPS).
- **De nouveaux protocoles.** Le Web moderne utilise **HTTP/3** et **QUIC**, publiés en 2021 et 2022, conçus pour les téléphones qui passent sans cesse du Wi-Fi à la 4G ou à la 5G.
- **L'espace.** Des milliers de satellites en orbite basse apportent Internet là où aucun câble n'arrive.

@anim croissance

## Qui fait tourner Internet aujourd'hui ?

Personne ne possède Internet. Mais beaucoup d'acteurs le font vivre, chacun à sa place.

| Qui | Leur rôle |
|---|---|
| **Les réseaux** (opérateurs, hébergeurs, universités, grandes entreprises) | Plus de 75 000 réseaux indépendants, chacun avec ses propres règles, qui acceptent de s'échanger du trafic. Chacun est un **système autonome**. |
| **Les points d'échange** | Des bâtiments où des centaines de réseaux se branchent les uns aux autres pour échanger directement leur trafic : à Paris, Francfort ou Amsterdam, mais aussi à Lagos, Nairobi ou Johannesburg. |
| **Les câbles sous-marins** | Quelques centaines de câbles posés au fond des océans, qui transportent l'immense majorité du trafic entre les continents. Quand une ancre de bateau en arrache un, des pays entiers ralentissent. |
| **Les centres de données et les CDN** | Les serveurs des sites et des applications, et des copies des contenus populaires placées près de chez vous pour qu'ils arrivent plus vite. |
| **L'IETF** | Une communauté ouverte d'ingénieurs qui écrit les règles des protocoles, publiées dans des documents gratuits appelés **RFC**. N'importe qui peut participer. |
| **L'IEEE et le W3C** | Les règles d'Ethernet et du Wi-Fi pour le premier, celles du Web pour le second. |
| **L'ICANN, l'IANA et les cinq registres régionaux** | La distribution des adresses et des noms de domaine. Les adresses sont réparties par continent : **AFRINIC** pour l'Afrique, le RIPE NCC pour l'Europe et le Moyen-Orient, l'ARIN pour l'Amérique du Nord, l'APNIC pour l'Asie-Pacifique, le LACNIC pour l'Amérique latine. |

ii Environ six milliards de personnes utilisent Internet, soit à peu près trois humains sur quatre (estimation de l'Union internationale des télécommunications, 2025). Mais les écarts restent énormes : plus de neuf personnes sur dix dans les pays riches, environ une sur trois dans les pays les moins avancés. Et les machines connectées (caméras, capteurs, voitures, montres…) sont désormais bien plus nombreuses que les humains.

## Voir le monde depuis son terminal

Assez d'histoire : voyons Internet en vrai. La commande `traceroute` affiche les routeurs qu'un paquet traverse pour atteindre sa destination. Chaque ligne est une étape du voyage.

@labo maison vue=reseau node=moi titre="Les étapes d'un voyage"
moi: traceroute -n www.reseau.fr => chaque ligne est un routeur traversé

Lisez les lignes de haut en bas : d'abord la box, puis les routeurs de l'opérateur, puis ceux d'Internet, et enfin le serveur. Le temps affiché à droite augmente à chaque étape : c'est le temps d'un aller-retour jusqu'à ce routeur.

Sur votre propre machine, essayez `traceroute` sous Linux et macOS, ou `tracert` sous Windows, vers un site lointain. Vous verrez souvent dix à vingt étapes, et un grand saut de temps quand le paquet traverse un océan.

ii [La vitesse de la lumière, ça compte] Dans une fibre, la lumière parcourt environ 200 000 km par seconde. Entre Paris et New York, il y a près de 6 000 km : rien que l'aller prend donc au moins 30 millisecondes, et l'aller-retour au moins 60. Aucun abonnement, si cher soit-il, ne fera mieux. C'est pour ça que les grands services installent des serveurs sur tous les continents.

## Ce qu'il faut retenir

- Internet repose sur deux idées : un réseau **maillé**, sans centre, et des messages découpés en **paquets** qui voyagent chacun de leur côté.
- ARPANET (1969) en est l'ancêtre ; Internet naît le 1er janvier 1983, quand tous passent à TCP/IP.
- Le Web (1989-1993) n'est qu'une application d'Internet parmi d'autres.
- Internet est fait de dizaines de milliers de réseaux indépendants, reliés par des points d'échange et des câbles sous-marins.
- Les règles sont écrites ouvertement (RFC de l'IETF), les adresses et les noms sont distribués par l'ICANN et cinq registres régionaux, un par grande région du monde.

## Projet de la séance

Pas de piège ici, juste l'essentiel à retenir pour la suite.

@quiz
? Qu'apporte un réseau maillé par rapport à un réseau centralisé ?
+ Si un point tombe, les messages peuvent passer par un autre chemin
- Il demande moins de câbles
- Il n'a plus besoin de règles de communication
= Dans un filet, aucun point n'est indispensable : c'est ce qui rend Internet si robuste.
? Que veut dire « commutation de paquets » ?
- On réserve une ligne complète avant de parler
+ On découpe les messages en morceaux qui voyagent chacun de leur côté
- On compresse les messages pour qu'ils aillent plus vite
= Personne ne réserve rien : les paquets de tout le monde partagent les mêmes câbles.
? Que s'est-il passé le 1er janvier 1983 ?
- La première page Web a été mise en ligne
+ Toutes les machines d'ARPANET sont passées à TCP/IP
- Le premier smartphone est sorti
= C'est la naissance officielle d'Internet. Le Web arrive six ans plus tard.
? Quelle phrase est juste ?
- Internet et le Web sont deux noms pour la même chose
+ Le Web est une application qui utilise Internet, comme le courrier électronique ou les appels vidéo
- Le Web est plus ancien qu'Internet
= Internet transporte les paquets ; le Web n'est qu'une des choses qu'on fait avec.
? Qui écrit les règles des protocoles d'Internet, comme TCP ou HTTP ?
- Le gouvernement des États-Unis
- La société qui fabrique les routeurs
+ L'IETF, une communauté ouverte, dans des documents publics appelés RFC
= N'importe qui peut lire les RFC, et même participer à leur écriture.
? Pourquoi un aller-retour entre Paris et New York ne descend-il jamais sous 60 millisecondes environ ?
- Parce que les routeurs américains sont lents
+ Parce que même la lumière met du temps à parcourir 6 000 km de fibre
- Parce que les câbles sous-marins sont en cuivre
= Environ 200 000 km par seconde dans la fibre : 30 ms à l'aller, autant au retour, au minimum.
? Qui distribue les adresses IP aux opérateurs d'un continent ?
- L'IETF
+ Un registre régional, comme le RIPE NCC en Europe ou AFRINIC en Afrique
- Le W3C
= Les adresses sont réparties entre cinq registres régionaux, un par grande région du monde.

@projet titre="D'ARPANET à votre poche" questions=5

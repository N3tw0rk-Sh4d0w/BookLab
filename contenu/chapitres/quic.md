# QUIC et HTTP/3

résumé: Le transport du Web moderne : pourquoi on a construit QUIC par-dessus UDP, comment il gagne un aller-retour à chaque connexion, pourquoi un fichier perdu ne bloque plus les autres, et comment votre visio survit au passage du Wi-Fi à la 4G.

Vous êtes au maquis, connecté au Wi-Fi, en appel vidéo avec votre cousine à Lyon. L'addition réglée, vous montez sur un zémidjan. Trente mètres plus loin, le Wi-Fi du maquis ne porte plus, et le téléphone bascule sur la 4G. Il change donc d'adresse IP. Il y a dix ans, l'appel aurait coupé. Aujourd'hui, l'image se fige une demi-seconde, puis tout repart.

Ce petit miracle, et beaucoup d'autres, vient d'un protocole de transport arrivé récemment : **QUIC**. Il transporte aujourd'hui une grande partie du trafic de YouTube, de Google, de Facebook, d'Instagram, et environ un tiers des sites Web via **HTTP/3**. Votre navigateur s'en sert sans vous le dire. Cette séance vous montre ce qu'il change, et vous allez le voir passer dans le simulateur.

!! [Avant de commencer] Vous devez connaître la poignée de main de TCP, les accusés de réception et la fenêtre de congestion : c'est la séance [Ports, UDP et TCP](#/livre/couche4). La séance précédente se terminait sur les trois faiblesses de TCP. Celle-ci y répond.

## Ce qui ralentit le Web avec TCP

Rappelons les trois défauts, avec des chiffres. Avec un serveur situé sur un autre continent, un aller-retour (le **RTT**, pour *round-trip time*) prend souvent autour de 100 millisecondes. Ce temps est dicté par la distance et la vitesse de la lumière dans la fibre. Aucun progrès technique ne le fera beaucoup baisser.

1. **Trois allers-retours avant la page.** Il faut d'abord ouvrir la connexion TCP, puis négocier le chiffrement avec TLS 1.3, et enfin demander la page. Avec l'ancien TLS 1.2, c'était même quatre. Cela fait 300 ms d'attente pure, avant le premier octet utile.
2. **Le blocage en tête de file.** HTTP/2 fait passer plusieurs fichiers dans une seule connexion TCP. Mais TCP ne voit qu'un seul flot d'octets. Si un paquet se perd, tout ce qui est arrivé derrière attend son renvoi, même les fichiers qui n'ont rien à voir.
3. **Une connexion liée aux adresses.** TCP identifie une connexion par deux adresses et deux ports. Si l'une change, la connexion meurt.

Comparez les deux transports dans chacune de ces situations :

@anim quic

## Pourquoi construire sur UDP ?

La solution évidente aurait été de corriger TCP, ou d'inventer un nouveau protocole de transport, avec son propre numéro dans l'en-tête IP, à côté de TCP (6) et d'UDP (17). Les deux pistes se heurtent au même mur.

**Le réseau est « ossifié ».** Entre vous et un serveur, il y a des box qui font du NAT, des pare-feu d'entreprise, des boîtiers d'opérateur. Ces équipements connaissent TCP et UDP, et jettent souvent ce qu'ils ne connaissent pas. Un nouveau protocole de transport ne passerait presque nulle part. Et même une petite nouveauté dans TCP se fait parfois bloquer par un boîtier qui « corrige » les en-têtes qu'il ne comprend pas. Des protocoles comme SCTP, pourtant bien conçus, n'ont jamais percé sur Internet pour cette raison.

**TCP vit dans le noyau.** Pour changer TCP, il faut mettre à jour le système d'exploitation de milliards d'appareils, dont beaucoup ne sont jamais mis à jour.

QUIC contourne les deux obstacles. Il voyage dans des datagrammes **UDP**, qui passent presque partout. Et il est programmé **dans l'application**, le navigateur ou le serveur, qui se met à jour toutes les quelques semaines. Pour que les boîtiers du milieu ne puissent pas l'ossifier à son tour, QUIC chiffre presque tout, y compris ses propres numéros de paquets.

ii [Un peu d'histoire] Google a commencé à expérimenter QUIC en 2012, entre Chrome et ses serveurs. L'IETF, l'organisme qui normalise Internet, en a fait un standard ouvert, et l'a largement remanié au passage : QUIC version 1 est le RFC 9000, publié en mai 2021. HTTP/3, qui fait passer le Web par QUIC, a suivi en juin 2022 (RFC 9114).

## Ce que QUIC fait autrement

QUIC refait tout ce que fait TCP : connexions, numérotation, accusés de réception, renvois, contrôle de flux et de congestion. Mais il le refait en tenant compte de cinquante ans d'expérience.

### Le chiffrement fait partie du transport

Avec TCP, le chiffrement est une couche à part, TLS, qui ne commence qu'une fois la connexion ouverte. QUIC intègre TLS 1.3 directement dans sa poignée de main. Le tout premier paquet du client, appelé **Initial**, contient à la fois la demande de connexion et le ClientHello de TLS. Le serveur répond avec ses paramètres et son certificat. Au deuxième message du client, la connexion est ouverte, chiffrée, et la requête HTTP part avec. **Un aller-retour** au lieu de deux.

Il n'existe pas de QUIC en clair. Tout ce qui suit la poignée de main est chiffré, y compris les numéros de paquets et les accusés de réception. Un observateur sur le chemin ne voit que les adresses, les ports, et un **identifiant de connexion**.

Pour une connexion à un serveur déjà visité, QUIC peut même faire mieux : le **0-RTT**. Le client réutilise une clé de la fois précédente et envoie sa requête dès le premier paquet. Mais un espion pourrait enregistrer ce premier paquet et le rejouer plus tard. On réserve donc le 0-RTT aux demandes sans effet de bord, comme afficher une page, jamais pour payer ou envoyer un message.

### Des flux indépendants

Une connexion QUIC transporte de nombreux **flux** (*streams*) en parallèle, numérotés 0, 4, 8… Chaque flux a sa propre numérotation et livre ses données dans l'ordre. Mais les flux sont indépendants les uns des autres. Si un paquet du flux 0 se perd, les flux 4 et 8 continuent. HTTP/3 met chaque requête dans son propre flux. Une image perdue ne bloque plus la feuille de style.

### Une connexion qui suit l'appareil

Chaque connexion QUIC est repérée par des **identifiants de connexion** (*connection ID*), choisis par chacun des deux côtés et écrits dans chaque paquet. Le serveur ne regarde pas l'adresse IP d'où vient le paquet pour savoir à quelle conversation il appartient. Il regarde l'identifiant.

Quand votre téléphone passe du Wi-Fi à la 4G, il continue d'envoyer ses paquets avec le même identifiant, depuis sa nouvelle adresse. Le serveur vérifie qu'il peut vraiment le joindre là : il envoie un défi (PATH_CHALLENGE), et le téléphone le renvoie (PATH_RESPONSE). Puis la conversation continue. C'est la **migration de connexion**.

### Le contrôle de congestion, toujours

QUIC n'est pas un passe-droit pour inonder le réseau. Il applique les mêmes règles que TCP : démarrage lent, fenêtre de congestion, recul en cas de perte. Comme il vit dans l'application, chaque logiciel peut choisir son algorithme. Beaucoup utilisent CUBIC, et Google utilise BBR.

| | TCP + TLS 1.3 + HTTP/2 | QUIC + HTTP/3 |
| Transport | TCP, dans le noyau | QUIC, dans l'application, sur UDP |
| Avant la première requête | 2 allers-retours | 1, et même 0 pour un serveur déjà visité |
| Chiffrement | Facultatif, ajouté par TLS | Obligatoire et intégré |
| Un paquet perdu | Bloque toute la connexion | Ne bloque que son flux |
| Changement d'adresse | La connexion meurt | La connexion continue |
| Ce qu'un espion voit | En-tête TCP complet, puis TLS | Adresses, ports, identifiant de connexion |
| Port | TCP 443 | UDP 443 |

## HTTP/3 en vrai

Sur le petit Internet du simulateur, le site www.reseau.fr est servi en HTTPS par **Caddy**, un serveur Web moderne qui obtient seul ses certificats et parle les trois versions de HTTP. Il écoute à la fois en TCP sur le port 443, pour HTTP/1.1 et HTTP/2, et en UDP sur le port 443, pour HTTP/3.

Comment le navigateur sait-il qu'il peut essayer HTTP/3 ? Le serveur le lui dit. Lors d'une première visite en HTTP/2, chaque réponse contient un en-tête **Alt-Svc** : « je parle aussi h3, sur le port 443 ». Le navigateur le note, et tente QUIC la fois suivante. Un enregistrement DNS de type **HTTPS** peut aussi l'annoncer à l'avance, avant même la première connexion.

@labo maison vue=echelle node=moi titre="La même page, en HTTP/2 puis en HTTP/3"
moi: curl -sI https://www.reseau.fr/ => HTTP/2 sur TCP : regardez l'en-tête alt-svc
moi: curl -sI --http3 https://www.reseau.fr/ => HTTP/3 sur QUIC : plus de SYN, des datagrammes UDP
moi: curl -so /dev/null -w '%{http_version} %{time_appconnect} %{time_starttransfer}\n' https://www.reseau.fr/ => chronométrer HTTP/2
moi: curl -so /dev/null -w '%{http_version} %{time_appconnect} %{time_starttransfer}\n' --http3 https://www.reseau.fr/ => chronométrer HTTP/3

Comparez les deux chronomètres. `time_appconnect` marque la fin de la poignée de main, transport et chiffrement compris. `time_starttransfer` marque l'arrivée du premier octet de la page. En HTTP/3, chacun arrive un aller-retour plus tôt.

Ouvrez maintenant le premier paquet QUIC dans la vue « Trame ». Il fait exactement 1200 octets de données UDP. Ce n'est pas un hasard : le client gonfle son premier paquet pour deux raisons. Il vérifie que le chemin laisse passer des paquets de cette taille. Et il empêche un tricheur d'utiliser le serveur comme amplificateur, car un serveur QUIC n'a pas le droit de répondre plus de trois fois ce qu'il a reçu tant que le client n'a pas prouvé son adresse.

@labo maison vue=trame node=moi titre="Dans un paquet QUIC"
moi: curl -so /dev/null --http3 https://www.reseau.fr/ => cliquez sur le premier paquet : Initial, 1200 octets, et le nom du site en clair
www: ss -tulnp => Caddy écoute deux fois sur le port 443 : en TCP et en UDP
www: cat /etc/caddy/Caddyfile => toute la configuration du site tient en quelques lignes

xx [Le nom du site visible dans le premier paquet] Le paquet Initial est protégé avec une clé que n'importe qui peut calculer, car elle découle de l'identifiant de connexion écrit dans l'en-tête. Le ClientHello qu'il contient, avec le nom du site (le SNI), est donc lisible par votre fournisseur d'accès, exactement comme avec TLS sur TCP. L'extension **ECH** (*Encrypted Client Hello*), en cours de déploiement, chiffre ce nom pour de bon. Vous la retrouverez à la séance sur TLS.

## Quand QUIC ne passe pas

Tous les serveurs ne parlent pas HTTP/3. Et certains réseaux bloquent l'UDP, ou seulement le port UDP 443. C'est le cas de réseaux d'entreprise dont les pare-feu veulent inspecter le trafic, ou de vieux équipements. Les navigateurs ont donc tous un plan B. Ils tentent QUIC, et en même temps, ou juste après, une connexion TCP classique. Le premier qui aboutit gagne. L'utilisateur ne voit rien, sinon parfois un chargement un peu plus lent.

@labo maison vue=echelle node=moi titre="Pas de QUIC ? On passe par TCP"
moi: curl -sv --http3 -o /dev/null https://banque.example/ => la banque n'écoute pas en UDP : refus immédiat, puis TCP
moi: iptables -A OUTPUT -p udp --dport 443 -j DROP => un pare-feu bloque QUIC
moi: curl -so /dev/null -w '%{http_version}\n' --http3 https://www.reseau.fr/ => QUIC n'aboutit pas : la page arrive en HTTP/2

Deux échecs bien différents. Chez la banque, rien n'écoute sur le port UDP 443. La machine répond donc par un message ICMP « port injoignable », et curl passe aussitôt à TCP. Avec le pare-feu, les paquets disparaissent sans réponse. curl attend un moment, renvoie, puis renonce à QUIC.

Maintenant, faites la course vous-même, du premier `curl` jusqu'au pare-feu :

@tp quic

ii [Le revers de QUIC] QUIC demande un peu plus de calcul que TCP, car tout le travail fait par le noyau pour TCP se fait ici dans l'application, avec en plus le chiffrement. Les grands serveurs s'en accommodent. Et comme tout est chiffré, un administrateur ne peut plus observer finement ce qui passe, par exemple pour diagnostiquer une lenteur avec `tcpdump`. Certaines entreprises bloquent QUIC pour cette raison, et forcent ainsi le repli sur TCP.

## Ce qu'il faut retenir

- **QUIC** est un protocole de transport moderne, construit sur **UDP**, et programmé dans les applications. Il est standardisé depuis 2021 (RFC 9000).
- Il intègre **TLS 1.3** à sa poignée de main : la connexion est ouverte et chiffrée en **un aller-retour**, et même zéro pour un serveur déjà visité (0-RTT, réservé aux demandes sans risque).
- Il transporte plusieurs **flux** indépendants : une perte ne bloque que son flux, il n'y a plus de blocage en tête de file.
- Ses **identifiants de connexion** permettent de changer d'adresse IP sans couper : c'est la migration de connexion.
- Il garde le **contrôle de congestion** de TCP.
- **HTTP/3**, c'est HTTP au-dessus de QUIC, sur le port **UDP 443**. Le serveur l'annonce par l'en-tête **Alt-Svc** ou par le DNS (enregistrement HTTPS).
- Si l'UDP est bloqué, navigateurs et outils se rabattent sur **TCP** (HTTP/2 ou HTTP/1.1).
- `curl --http3`, `curl -w '%{http_version} %{time_starttransfer}\n'` et `ss -tulnp` permettent de tout vérifier.

## Pour vérifier

@quiz
? Pourquoi QUIC est-il construit sur UDP plutôt que comme un nouveau protocole à côté de TCP ?
- Parce qu'UDP est plus rapide que TCP
+ Parce que les box et pare-feu laissent passer UDP, alors qu'ils bloqueraient un protocole inconnu
- Parce qu'UDP garantit la livraison
= UDP sert juste de passeport à travers les équipements du chemin. Toute la fiabilité est faite par QUIC lui-même.
? Combien d'allers-retours faut-il, au minimum, avant le premier octet d'une page en HTTP/3, pour une première visite ?
- Trois
+ Deux : un pour ouvrir la connexion chiffrée, un pour la requête et sa réponse
- Zéro
= La poignée de main QUIC et TLS se fait en un aller-retour, et la requête part avec le dernier message. En HTTP/2 sur TCP, il en faut trois.
? En HTTP/2, une image se perd en route. Que subissent les autres fichiers de la même connexion ?
+ Ils attendent tous le renvoi de l'image, car TCP livre tout dans l'ordre
- Rien, ils sont dans des flux séparés
- Ils sont perdus aussi
= C'est le blocage en tête de file de TCP. En HTTP/3, chaque fichier a son flux QUIC : seul celui de l'image attend.
? Comment un serveur QUIC reconnaît-il une connexion après que le téléphone a changé d'adresse IP ?
- Il ne la reconnaît pas, il faut tout recommencer
- Grâce au port source, qui ne change jamais
+ Grâce à l'identifiant de connexion écrit dans chaque paquet
= Les adresses changent, l'identifiant reste. Le serveur vérifie juste qu'il peut joindre la nouvelle adresse.
? `curl --http3` affiche « HTTP/2 200 ». Que s'est-il sans doute passé ?
- Le serveur a menti
+ QUIC n'a pas abouti (UDP bloqué, ou serveur sans HTTP/3), et curl s'est rabattu sur TCP
- curl ne sait pas faire de HTTP/3
= Avec --http3, curl essaie QUIC puis se rabat sur TCP. Avec --http3-only, il aurait échoué.

@projet titre="La course HTTP/2 contre HTTP/3" questions=4 tp=quic

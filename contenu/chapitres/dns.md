# Le DNS

résumé: L'annuaire d'Internet. Comment un nom comme www.reseau.fr devient une adresse, de la racine jusqu'au serveur qui fait autorité. Les fiches d'une zone (A, AAAA, CNAME, MX, NS, TXT, CAA, HTTPS…), le cache et son TTL, puis votre propre zone, avec un serveur principal et un secondaire.

Au marché Dantokpa, personne ne demande le chemin du « stand numéro 4 172 ». On demande la boutique de tissus de Maman Rékya, et quelqu'un vous y conduit. Sur Internet, c'est pareil. Les machines se repèrent avec des numéros, mais vous, vous tapez un nom. Entre les deux, il y a un service discret qui fait la traduction des milliards de fois par jour : le **DNS**, pour *Domain Name System*.

Une seule page Web en demande souvent une dizaine, entre le site, ses images rangées ailleurs, ses polices et ses statistiques. Le jour où le DNS flanche, le câble va bien, le Wi-Fi va bien, et pourtant rien ne s'ouvre. Les administrateurs en ont fait une petite chanson : « Ce n'est pas le DNS. Ça ne peut pas être le DNS. Bon… c'était le DNS. »

!! [Avant de commencer] Vous devez savoir ce que sont UDP et TCP (séance [Ports, UDP et TCP](#/livre/couche4)), et comment votre machine reçoit l'adresse de son serveur DNS (séance [DHCP](#/livre/dhcp)).

## Avant le DNS, un seul fichier

Au début des années 1970, l'ancêtre d'Internet comptait quelques centaines de machines. Leurs noms tenaient dans un seul fichier texte, HOSTS.TXT, tenu à jour par le SRI, un institut de recherche californien. Chaque site le téléchargeait régulièrement. Pour ajouter une machine, on envoyait un courrier, et on attendait la prochaine version.

Ça ne pouvait pas durer : le fichier grossissait, les téléchargements saturaient le serveur, et deux personnes choisissaient parfois le même nom. En 1983, Paul Mockapetris propose une autre idée. Plus de fichier central : un **arbre** de noms, dont chaque branche est gérée par son propriétaire, sur ses propres serveurs. Les règles définitives paraissent en 1987, dans les RFC 1034 et 1035. Elles sont toujours en vigueur.

Le vieux fichier, lui, n'a pas disparu. Chaque machine en garde une version locale : **/etc/hosts** sous Linux et macOS, `C:\Windows\System32\drivers\etc\hosts` sous Windows. Le système le lit **avant** de poser la moindre question au DNS.

Avant d'aller voir les serveurs, regardons ce qui se passe dans votre propre PC quand un programme lui donne un nom :

@labo maison vue=coupe node=moi titre="Où votre PC cherche un nom"
moi: cat /etc/hosts => le vieux fichier, toujours lu en premier
moi: cat /etc/nsswitch.conf => l'ordre de recherche : fichiers, puis DNS
moi: cat /etc/resolv.conf => le serveur DNS à interroger, donné par la box
moi: getent hosts localhost => trouvé dans le fichier : aucun paquet ne part
moi: getent hosts www.reseau.fr => pas dans le fichier : il a fallu demander au DNS

ii [dig ou getent ?] `dig` interroge un serveur DNS directement : il ignore le fichier hosts. `getent hosts`, lui, passe par le même chemin que `ping`, `curl` ou votre navigateur. Si un programme « ne trouve pas » un nom alors que `dig` le trouve, regardez d'abord le fichier hosts : quelqu'un y a peut-être laissé une vieille ligne.

## Un arbre de noms

Un nom de domaine se lit **de droite à gauche**, du plus général au plus précis. Chaque morceau entre deux points s'appelle un **label**. Tout à droite, il y a un label invisible : la **racine**, notée par un simple point.

@bande www:7 | reseau:4 | fr:3 | . (la racine):1

- La **racine** connaît toutes les extensions.
- Les **extensions**, ou TLD (*Top Level Domains*), forment le premier étage. Il y a les extensions de pays (.bj, .fr, .sn, .ca), les extensions génériques (.com, .org, .net), et, depuis 2013, des centaines de nouvelles (.africa, .paris, .shop, .dev). On en compte environ 1 500.
- Viennent ensuite les **domaines** que chacun réserve : reseau.fr, wikipedia.org.
- Et enfin les noms que le propriétaire crée librement dans son domaine : www.reseau.fr, mail.reseau.fr, ou même test.labo.reseau.fr.

Un nom écrit en entier, jusqu'à la racine, s'appelle un **FQDN** (*Fully Qualified Domain Name*) : `www.reseau.fr.`, avec le point final. Votre navigateur le cache, mais il est toujours là. Dans les fichiers de configuration DNS, ce point compte énormément : vous verrez pourquoi plus loin.

Cliquez sur une machine, en bas de l'arbre, pour remonter son nom jusqu'à la racine :

@anim arbredns

Les majuscules ne comptent pas : WWW.Reseau.FR et www.reseau.fr sont le même nom. Un label ne dépasse pas 63 caractères, et un nom complet 253. Et les accents ? On peut réserver café.fr depuis 2003, mais le DNS lui-même ne connaît que les lettres sans accent, les chiffres et le tiret. Le nom voyage donc déguisé, sous une forme appelée *punycode* : `xn--caf-dma.fr`. Votre navigateur le déguise et le rhabille sans vous le dire.

### La délégation : chacun chez soi

Le DNS repose sur la **délégation**. Aucun serveur ne connaît tout l'arbre. Chacun connaît son étage, et sait à qui confier l'étage du dessous.

- Les serveurs **racine** ne savent pas où se trouve www.reseau.fr. Ils savent seulement quels serveurs gèrent .fr.
- Les serveurs du **.fr** ne connaissent pas www.reseau.fr non plus. Ils savent seulement quels serveurs gèrent reseau.fr.
- Les serveurs de **reseau.fr**, eux, connaissent la réponse. On dit qu'ils **font autorité** pour reseau.fr.

La partie de l'arbre dont un serveur a la charge s'appelle une **zone**. Le .fr délègue la zone reseau.fr à ses propriétaires, qui peuvent à leur tour déléguer labo.reseau.fr à quelqu'un d'autre.

Qui gère quoi, dans la vraie vie ?

| Rôle | Qui | Ce qu'il fait |
| --- | --- | --- |
| La racine | l'IANA, rattachée à l'ICANN | tient la liste des extensions et de leurs serveurs |
| Les serveurs racine | 12 organisations | 13 noms, de a.root-servers.net à m.root-servers.net, et plus de 1 900 copies réparties sur la planète |
| Un registre | l'Afnic pour .fr, Verisign pour .com, un registre national pour .bj | tient la liste des domaines de son extension |
| Un bureau d'enregistrement | les « registrars » : OVHcloud, Gandi, Namecheap… | vous loue un domaine et transmet vos serveurs DNS au registre |
| Vous | le titulaire | gérez votre zone, vous-même ou chez un hébergeur |

ii [13 noms, mais des centaines de serveurs] Pourquoi seulement 13 noms ? Pour que la liste tienne dans une seule petite réponse UDP, comme l'exigeaient les premières règles. Chacun de ces noms est en réalité servi par des dizaines de machines dans le monde, qui partagent la même adresse IP. Les routeurs envoient votre question à la plus proche : c'est l'**anycast**. Il y a sans doute une copie d'un serveur racine à quelques centaines de kilomètres de chez vous.

## La résolution, pas à pas

Une question DNS passe par plusieurs mains. Voici qui fait quoi dans notre laboratoire :

| Rôle | Dans le laboratoire | Ce qu'il fait |
| --- | --- | --- |
| Le client | Mon PC | pose une seule question et attend la réponse complète |
| Le relais | Sô, la box | garde les réponses récentes et transmet le reste |
| Le résolveur | Parakou, le DNS du fournisseur d'accès | fait tout le travail de recherche |
| Les serveurs qui font autorité | Abomey (racine), Porto-Novo (.fr), Djougou (reseau.fr) | répondent chacun pour leur étage |

Le client et le résolveur ne travaillent pas de la même façon :

- votre PC envoie une question **récursive** : « trouve-moi la réponse, peu importe comment ». Il l'envoie, puis attend ;
- le résolveur, lui, pose des questions **itératives** : il interroge la racine, qui le renvoie vers le .fr, qui le renvoie vers reseau.fr. Chaque serveur répond « je ne sais pas, mais va voir là-bas ». Cette réponse s'appelle un **renvoi** (*referral*).

Lancez la même question deux fois, et regardez la vue Échelle. La première fois, le résolveur fait tout le voyage. La deuxième fois, la box répond tout de suite : elle avait gardé la réponse. Enfin, `+trace` demande à dig de faire le voyage lui-même, étape par étape :

@labo maison vue=echelle node=moi titre="Le résolveur fait tout le travail"
moi: dig www.reseau.fr => première fois : racine, .fr, reseau.fr, puis retour
moi: dig www.reseau.fr => deuxième fois : la box répond de mémoire
moi: dig +trace www.reseau.fr => dig fait lui-même le voyage

Comparez les temps affichés à la ligne « Query time ». Le cache n'est pas un petit plus : c'est lui qui rend le DNS supportable. Sans lui, les serveurs racine recevraient chaque question de chaque internaute.

### À la main, de serveur en serveur

Faisons maintenant le travail du résolveur, une question après l'autre. L'option `+norec` dit au serveur : « ne cherche pas pour moi, réponds seulement avec ce que tu sais ». Commencez par la racine (198.41.0.4), puis suivez les renvois :

@labo maison vue=echelle node=moi titre="Trois serveurs, trois réponses"
moi: dig @198.41.0.4 www.reseau.fr +norec => la racine : « demandez au .fr »
moi: dig @194.0.9.1 www.reseau.fr +norec => le .fr : « demandez à ns1 ou ns2.reseau.fr »
moi: dig @203.0.113.1 www.reseau.fr +norec => ns1.reseau.fr : la réponse, avec le drapeau aa

Les deux premières réponses ont une section ANSWER vide. Ce qu'elles disent est rangé dans AUTHORITY : le nom des serveurs de l'étage suivant, sous forme d'enregistrements NS.

Juste en dessous, la section ADDITIONAL donne leur adresse. Elle évite un vrai casse-tête : pour joindre ns1.reseau.fr, il faudrait connaître son adresse, donc la demander… à ns1.reseau.fr. Ces adresses fournies d'avance s'appellent des **colles** (*glue records*), et le nom est bien trouvé.

Regardez enfin les drapeaux. Seule la troisième réponse porte **aa** (*authoritative answer*) : elle vient du serveur qui gère vraiment reseau.fr. Votre box et votre fournisseur ne mettent jamais ce drapeau, puisqu'ils répondent avec ce qu'ils ont en mémoire.

?? Pourquoi la racine répond-elle aussi vite, alors qu'elle reçoit les questions du monde entier ?

Parce qu'elle n'a presque rien à faire. Sa zone est minuscule, et elle ne cherche jamais rien pour personne. Et surtout, les résolveurs ne l'interrogent presque jamais : ils gardent en cache la liste des serveurs du .fr ou du .com pendant deux jours.

## Les fiches d'une zone

Une zone est un ensemble de fiches, les **enregistrements** (*resource records*, ou RR). Chaque fiche a un nom, une durée de vie (le TTL), une classe (presque toujours IN, pour Internet), un type et une donnée. Voici les types que vous croiserez tous les jours, avec ceux de reseau.fr :

| Type | Ce qu'il dit | Exemple dans reseau.fr |
| --- | --- | --- |
| A | l'adresse IPv4 d'un nom | www → 203.0.113.6 |
| AAAA | l'adresse IPv6 d'un nom | www → 2001:db8:113::6 |
| CNAME | « ce nom est un alias de tel autre » | blog → www.reseau.fr. |
| MX | les serveurs qui reçoivent le courrier, avec une priorité | 10 mx1.reseau.fr., 20 mx2.reseau.fr. |
| NS | les serveurs qui font autorité pour la zone | ns1.reseau.fr., ns2.reseau.fr. |
| SOA | la fiche d'identité de la zone | serveur principal, contact, numéro de série, minuteries |
| TXT | un texte libre | la règle SPF du courrier, des preuves de propriété |
| CAA | les autorités qui peuvent délivrer un certificat | 0 issue "letsencrypt.org" |
| HTTPS | comment joindre le site en HTTPS, versions de HTTP comprises | 1 . alpn="h3,h2" |
| PTR | le nom d'une adresse (recherche inverse) | 203.0.113.6 → www.reseau.fr. |

D'autres existent : **SRV** indique sur quelle machine et quel port trouver un service (la téléphonie SIP ou Matrix s'en servent), **DS**, **DNSKEY** et **RRSIG** servent à signer les zones (séance [DNS chiffré et signé](#/livre/dns-securite)).

Interrogez toutes les fiches de reseau.fr. `+short` ne garde que la donnée, ce qui est pratique pour lire vite ou dans un script :

@labo maison vue=coupe node=moi titre="Toutes les fiches de reseau.fr"
moi: dig +short NS reseau.fr => qui fait autorité
moi: dig +short MX reseau.fr => qui reçoit le courrier
moi: dig +short AAAA www.reseau.fr => l'adresse IPv6 du site
moi: dig +short blog.reseau.fr => un alias, puis l'adresse de son vrai nom
moi: dig +short TXT reseau.fr => la règle SPF
moi: dig +short TXT _dmarc.reseau.fr => la politique DMARC
moi: dig +short CAA reseau.fr => qui peut délivrer un certificat
moi: dig +short HTTPS www.reseau.fr => HTTP/3 annoncé avant même de se connecter
moi: dig SOA reseau.fr +short => la fiche d'identité de la zone
moi: dig -x 203.0.113.6 +short => de l'adresse vers le nom

Le MX surprend souvent : il donne un nom, pas une adresse. Le serveur qui vous écrit devra encore demander l'adresse de mx1.reseau.fr. Le chiffre devant est une priorité, et le plus petit gagne. mx2 n'est là que pour les jours où mx1 ne répond pas.

Le CNAME, lui, est jaloux. Un nom qui est un alias ne peut rien porter d'autre, ni MX ni TXT. C'est pour cela qu'on ne peut pas mettre de CNAME sur reseau.fr tout court : ce nom porte déjà le SOA et les NS. Beaucoup d'hébergeurs proposent un faux type maison pour contourner l'interdiction, qu'ils appellent ALIAS ou ANAME selon les cas.

Les TXT servent un peu à tout. Ceux de reseau.fr défendent le courrier contre les imposteurs (SPF, DMARC et une clé DKIM), et la séance sur le courrier leur est consacrée. Le jour où un service en ligne vous demandera d'« ajouter un TXT pour vérifier votre domaine », vous saurez où le mettre.

L'enregistrement HTTPS date de 2023. Il prévient le navigateur, avant même la connexion, que le site parle HTTP/3. Le navigateur tente alors QUIC directement, au lieu de passer d'abord par TCP (voir la séance [QUIC et HTTP/3](#/livre/quic)).

### La recherche inverse

Pour passer d'une adresse à un nom, le DNS utilise une astuce : l'adresse devient un nom, rangé sous un domaine spécial, **in-addr.arpa**. Les octets y sont écrits à l'envers, pour que le plus général soit à droite, comme dans tout nom de domaine. 203.0.113.6 devient `6.113.0.203.in-addr.arpa`, et la fiche qui y répond est de type **PTR**. En IPv6, le domaine s'appelle ip6.arpa, et l'adresse est découpée chiffre hexadécimal par chiffre hexadécimal : 32 labels !

Qui gère ces zones ? Pas le propriétaire du nom, mais celui de **l'adresse** : votre hébergeur ou votre fournisseur d'accès. Vous ne pouvez donc pas choisir librement le nom inverse de votre box, et c'est pour cela que traceroute affiche des noms comme client-47.fai.example. Les serveurs de courrier y tiennent : un expéditeur sans nom inverse cohérent est vite classé comme indésirable.

## Le cache et le TTL

Chaque fiche porte un **TTL** (*Time To Live*), en secondes. C'est la durée pendant laquelle un résolveur a le droit de la garder en mémoire sans redemander. Dans reseau.fr, il vaut 86 400 secondes, soit 24 heures.

Regardez-le diminuer. Interrogez le nom, attendez 30 secondes, recommencez : la box répond de sa mémoire, avec un TTL raccourci d'autant. Puis demandez un nom qui n'existe pas :

@labo maison vue=echelle node=moi titre="Le compte à rebours du cache"
moi: dig www.reseau.fr +noall +answer => la réponse fraîche, TTL complet
moi: sleep 30 => on attend 30 secondes
moi: dig www.reseau.fr +noall +answer => même réponse, 30 secondes de moins
moi: dig nexistepas.reseau.fr => NXDOMAIN, accompagné du SOA de la zone

Un « ce nom n'existe pas » est gardé en cache, lui aussi. C'est le **cache négatif**. Sa durée est donnée par le dernier nombre du SOA (86 400 s ici). Conséquence classique : vous tapez un nom avant de l'avoir créé, puis vous le créez, et votre résolveur continue d'affirmer qu'il n'existe pas.

Le cache n'est pas à un seul endroit. Il y en a à chaque étage : votre navigateur, votre système, votre box, le résolveur du fournisseur. Windows montre le sien avec `ipconfig /displaydns`. Notez que `nslookup` ne s'en sert pas : il interroge toujours le serveur directement. Pour remplir le cache de Windows, il faut passer par un programme ordinaire, comme ping :

@labo maison vue=coupe node=win titre="Le cache de Windows"
win: ping -n 1 www.reseau.fr => ping demande le nom au système, qui le garde
win: ipconfig /displaydns => le cache, avec le TTL restant
win: ipconfig /flushdns => tout oublier

ee [« La propagation DNS » n'existe pas] Après un changement, on entend souvent : « il faut attendre la propagation ». En réalité, rien ne se propage. Votre serveur connaît la nouvelle valeur à la seconde même. Ce sont les caches du monde entier qui gardent l'ancienne jusqu'à la fin de son TTL. La bonne méthode, avant de déménager un site : baisser le TTL à 300 secondes deux jours avant, déménager, puis le remonter.

Quelle valeur choisir ? Avec un TTL long, vos serveurs se reposent et vos visiteurs gagnent quelques millisecondes, mais une erreur reste en circulation longtemps. Avec un TTL court, vous corrigez vite, et vos serveurs répondent beaucoup plus souvent. En pratique, on voit de tout entre 5 minutes et une journée.

## Sur le fil : UDP, TCP, et la taille des réponses

Le DNS écoute sur le **port 53**, en UDP et en TCP.

- **UDP** pour presque tout : une question, une réponse, pas de connexion à ouvrir. Si la réponse ne revient pas, le client renvoie la question, un peu plus tard ou à un autre serveur.
- **TCP** quand la réponse est trop grosse. Le DNS d'origine limitait les réponses UDP à 512 octets. Une extension, **EDNS**, permet d'aller plus loin : depuis 2020, la valeur conseillée est de 1 232 octets, pour ne jamais fragmenter les paquets. Si la réponse dépasse, le serveur envoie une réponse tronquée avec le drapeau **tc**, et le client recommence en TCP.
- **TCP** encore pour recopier une zone entière d'un serveur à l'autre : le **transfert de zone**, ou AXFR.

Dans notre petit Internet, ns1.reseau.fr accepte de donner toute sa zone à n'importe qui. Essayez :

@labo maison vue=echelle node=moi titre="Toute la zone, d'un coup"
moi: dig AXFR reseau.fr @203.0.113.1 => toute la zone, par TCP

!! [Fermez cette porte] Un transfert de zone ouvert à tous offre la liste complète de vos machines, y compris celles que vous préféreriez discrètes (vpn, admin, sauvegarde…). Dans BIND, réservez-le à vos serveurs secondaires avec `allow-transfer { 203.0.113.2; };`.

## Héberger sa propre zone

À vous de tenir une zone. Le logiciel le plus répandu pour cela s'appelle **BIND** (*Berkeley Internet Name Domain*), maintenu par l'ISC depuis les années 1980. D'autres font le même travail : NSD et Knot DNS, très utilisés par les registres, ou PowerDNS, qui range ses zones dans une base de données.

Un serveur DNS peut faire deux métiers. Il peut **faire autorité**, c'est-à-dire répondre à tout Internet pour ses propres zones. Il peut aussi **résoudre**, c'est-à-dire chercher les réponses pour ses clients et les garder en mémoire, comme le font Unbound, Knot Resolver ou BIND. Mieux vaut séparer les deux. En particulier, un serveur qui fait autorité ne doit pas résoudre pour n'importe qui. Un résolveur ouvert à tous sert d'arme aux attaquants : ils lui envoient de petites questions avec une fausse adresse source, et il inonde la victime de grosses réponses. Dans BIND : `recursion no;` sur les serveurs qui font autorité.

### Déclarer la zone

Après `apt install bind9`, la configuration se trouve dans /etc/bind. On déclare chaque zone dans **named.conf.local** :

```
zone "reseau.fr" {
    type primary;
    file "/etc/bind/db.reseau.fr";
};
```

`primary` (autrefois `master`) dit que ce serveur détient la version de référence. Sur le serveur de secours, on écrit `type secondary;` (autrefois `slave`), suivi de `primaries { 192.168.0.1; };` : il recopie la zone depuis le principal.

### Écrire la zone

Le fichier de zone suit un format vieux de quarante ans, que tous les logiciels comprennent. Voici celui du laboratoire, commenté :

```
$TTL 604800                         ; durée de vie par défaut : 7 jours
@   IN  SOA  ns1.reseau.fr. admin.reseau.fr. (
             1        ; numéro de série
             604800   ; rafraîchissement : le secondaire vérifie tous les 7 jours
             86400    ; nouvel essai après un échec : 1 jour
             2419200  ; expiration : le secondaire abandonne après 28 jours sans nouvelles
             604800 ) ; durée du cache négatif
    IN  NS   ns1.reseau.fr.
    IN  NS   ns2.reseau.fr.
ns1 IN  A    192.168.0.1
ns2 IN  A    192.168.0.2
www IN  A    192.168.0.6
blog IN CNAME www
```

Ce fichier a ses pièges, et tout le monde y tombe au moins une fois :

- **Le @** veut dire « le nom de la zone elle-même » : reseau.fr.
- **Une ligne qui commence par un espace** reprend le nom de la ligne précédente. Les deux NS appartiennent donc à reseau.fr.
- **Le contact** s'écrit avec un point à la place du @ : admin.reseau.fr. veut dire admin@reseau.fr.
- **Le point final** décide de tout. Un nom qui finit par un point est complet. Un nom sans point final est complété avec le nom de la zone. `www` devient www.reseau.fr., très bien. Mais `ns1.reseau.fr`, sans le point, devient ns1.reseau.fr.reseau.fr. : l'erreur la plus fréquente de toute l'histoire du DNS.
- **Le numéro de série** doit augmenter à chaque modification. Sinon, le secondaire compare les numéros, croit sa copie à jour, et ne recopie rien. L'habitude est de l'écrire sous forme de date : 2026011201 pour la première version du 12 janvier 2026.

Avant de redémarrer, vérifiez toujours : `named-checkconf` relit la configuration, `named-checkzone reseau.fr /etc/bind/db.reseau.fr` relit la zone et donne le numéro de la ligne fautive. Ensuite, `systemctl restart bind9`, ou `rndc reload` pour recharger sans couper le service.

### Le serveur secondaire

Un domaine doit avoir au moins deux serveurs, si possible dans deux réseaux différents : si le seul serveur tombe, votre domaine disparaît d'Internet, courrier compris. Le secondaire se tient à jour tout seul :

1. au démarrage, puis à chaque intervalle de rafraîchissement, il demande le SOA du principal et compare les numéros de série ;
2. si le principal a un numéro plus grand, il recopie la zone (AXFR, par TCP) ;
3. pour ne pas attendre, le principal le prévient à chaque changement avec un petit message **NOTIFY**.

Au travail. Dans ce TP, Djougou devient ns1, Nikki devient ns2, et Sèna, le client, vérifie le résultat :

@tp dns

ii [Et sans serveur à soi ?] La plupart des propriétaires de domaine ne font pas tourner BIND. Ils remplissent leurs fiches dans l'interface de leur bureau d'enregistrement, ou chez un service spécialisé. Ce que vous venez d'apprendre reste vrai : les mêmes types, le même TTL, le même SOA, simplement présentés dans un formulaire.

## Qui voit vos questions ?

Toutes les questions que vous venez de poser ont voyagé **en clair**, en UDP. Votre fournisseur d'accès, le Wi-Fi du café, et tout appareil sur le chemin peuvent lire la liste des sites que vous visitez. Ils peuvent aussi y répondre à la place du vrai serveur : c'est ainsi que fonctionnent beaucoup de blocages de sites, et certaines attaques.

Vous pouvez choisir un autre résolveur que celui de votre fournisseur : 1.1.1.1 (Cloudflare), 8.8.8.8 (Google), 9.9.9.9 (Quad9), ou un résolveur que vous installez vous-même. Mais changer de résolveur ne chiffre rien. Pour cela, il existe **DoT** et **DoH**, et pour garantir qu'une réponse n'a pas été falsifiée, **DNSSEC**. Ce sont les sujets de la séance suivante.

## Ce qu'il faut retenir

- Le DNS traduit les noms en adresses. Le système lit d'abord /etc/hosts, puis interroge le serveur de /etc/resolv.conf.
- Les noms forment un arbre, lu de droite à gauche, depuis la racine. Chaque étage délègue l'étage du dessous.
- Votre machine pose une question récursive au résolveur. Le résolveur pose des questions itératives : racine, extension, puis serveurs qui font autorité (drapeau aa).
- Les fiches principales : A, AAAA, CNAME, MX, NS, SOA, TXT, PTR, et les récentes CAA et HTTPS.
- Chaque réponse est gardée en cache pendant son TTL. Les « délais de propagation » ne sont que des caches qui expirent.
- Une zone se décrit dans un fichier : attention au point final et au numéro de série.
- Un domaine sérieux a au moins deux serveurs. Le secondaire suit le principal grâce à NOTIFY et AXFR.

## Projet de la séance

Devenez maître de reseau.fr. Réussissez le TP, puis vérifiez que vous savez lire une zone et suivre une résolution.

@quiz
? Pour trouver www.reseau.fr, un résolveur qui ne sait encore rien interroge d'abord…
+ un serveur racine
- le serveur de reseau.fr
- le serveur du .fr
= La racine renvoie vers le .fr, le .fr renvoie vers reseau.fr, et reseau.fr donne la réponse.
? Dans la zone reseau.fr, vous écrivez « www IN CNAME serveur.reseau.fr », sans point final. Vers quel nom pointe l'alias ?
- serveur.reseau.fr
+ serveur.reseau.fr.reseau.fr
- Aucun : BIND refuse la ligne
= Sans point final, BIND complète le nom avec celui de la zone. La ligne est valide, mais l'alias pointe dans le vide.
? Vous avez changé l'adresse de www il y a une heure. Certains visiteurs arrivent encore sur l'ancien serveur. Pourquoi ?
+ Leur résolveur garde l'ancienne réponse jusqu'à la fin de son TTL
- La modification se propage lentement d'un serveur à l'autre
- Votre serveur DNS n'a pas encore relu la zone
= Rien ne se propage : les caches expirent. Avant un déménagement, baissez le TTL à l'avance.
? Une réponse DNS porte le drapeau aa. Que cela signifie-t-il ?
+ Elle vient d'un serveur qui fait autorité pour ce domaine
- Elle a été chiffrée
- Elle sort du cache de la box
= aa = authoritative answer. Les réponses d'un résolveur ou d'une box ne l'ont pas.
? Vous ajoutez une fiche dans la zone du principal et rechargez BIND, mais le secondaire ne la connaît toujours pas. Quel est l'oubli le plus probable ?
+ Le numéro de série n'a pas été augmenté
- Le TTL est trop long
- Le secondaire n'a pas de fichier hosts
= Le secondaire compare les numéros de série. Si celui du principal n'a pas augmenté, il garde sa copie.
? Quel enregistrement indique les serveurs qui reçoivent le courrier de reseau.fr ?
- NS
+ MX
- PTR
= MX pour le courrier, avec une priorité. NS désigne les serveurs DNS de la zone, PTR sert à la recherche inverse.

@projet titre="Maître de reseau.fr" questions=5 tp=dns

# TLS et les certificats

résumé: Comprendre ce que garantit le petit cadenas : le chiffrement, la signature, la poignée de main TLS 1.3 et la chaîne de certificats. Puis passer un vrai site en HTTPS avec Let's Encrypt, et regarder ce qu'un espion voit encore.

À la fin de la séance précédente, Fifamè faisait ses courses sur le petit marché d'Allada, et son numéro de session voyageait en clair. Le voisin qui partage le Wi-Fi du maquis, la box, l'opérateur, chacun de ces intermédiaires pouvait le lire, le recopier, et remplir le panier à sa place. Ou pire, changer le prix affiché.

Le Web a vécu ainsi pendant ses vingt premières années. Seules les banques et les pages de paiement chiffraient. Le reste passait en clair, et personne ne s'en inquiétait beaucoup. Puis tout a changé en quelques années : les révélations d'Edward Snowden en 2013 sur l'espionnage de masse, les navigateurs qui marquent « Non sécurisé » les sites en HTTP, et surtout l'arrivée de Let's Encrypt, qui distribue des certificats gratuits depuis 2015. Aujourd'hui, plus de neuf pages sur dix arrivent chiffrées.

Ce chiffrement porte un nom : **TLS**, pour *Transport Layer Security*. Il se glisse entre TCP et HTTP, et il ne sert pas qu'au Web : le courrier, le DNS chiffré, les applications mobiles, les objets connectés s'en servent aussi. Dans cette séance, vous allez voir comment deux machines qui ne se sont jamais parlé arrivent à se mettre d'accord sur un secret, sous les yeux de tout le monde, et comment l'une prouve à l'autre qui elle est.

!! [Avant de commencer] Il faut avoir suivi la séance [Le Web et HTTP](#/livre/web) : vous retrouverez Apache, le proxy inverse et l'application du petit marché.

## Ce que promet le cadenas

TLS rend trois services à la fois, et il vaut la peine de bien les distinguer, parce qu'on les confond souvent.

- La **confidentialité** : personne sur le chemin ne peut lire ce qui passe.
- L'**intégrité** : personne ne peut modifier un message en route sans que ça se voie.
- L'**authenticité** : vous êtes sûr de parler au vrai serveur, pas à quelqu'un qui se fait passer pour lui.

Le troisième point est le plus délicat, et c'est lui qui demande toute la machinerie des certificats. Un chiffrement parfait ne sert à rien si vous chiffrez pour la mauvaise personne. Imaginez un pirate installé sur le Wi-Fi du maquis qui répond à la place du marché : vous auriez un tunnel parfaitement chiffré… jusqu'à lui.

Avant d'entrer dans le détail, regardez la différence. L'animation montre la même requête en HTTP puis en HTTPS, vue par Fifamè et le serveur, ou par quelqu'un placé entre les deux :

@anim tls

ii [Un cadenas n'est pas un label de confiance] Le cadenas garantit que vous parlez bien au site dont le nom est dans la barre d'adresse, et que personne n'écoute. Il ne dit rien de l'honnêteté de ce site. Une page de hameçonnage à l'adresse `paiement-mobile-securise.com` peut très bien avoir un cadenas : elle a obtenu un certificat pour son propre nom, qui n'est pas celui de votre opérateur. Chrome a d'ailleurs remplacé le cadenas par une icône neutre en 2023, justement pour cette raison.

## Deux sortes de clés

Toute la cryptographie de TLS repose sur deux familles d'outils, qui ont chacune un défaut que l'autre corrige.

### Le chiffrement symétrique

C'est le plus ancien et le plus intuitif. Une même clé sert à chiffrer et à déchiffrer, comme un cadenas à code que les deux personnes connaissent. Les algorithmes actuels s'appellent **AES** et **ChaCha20**. Ils sont très rapides : un téléphone ordinaire chiffre plusieurs centaines de mégaoctets par seconde, souvent grâce à un circuit prévu pour ça dans le processeur.

Ces algorithmes ne se contentent plus de chiffrer. Les modes modernes, comme **GCM** pour AES ou **Poly1305** avec ChaCha20, ajoutent à chaque message une étiquette calculée avec la clé. Si un seul bit change en route, l'étiquette ne correspond plus et le message est rejeté. Voilà l'intégrité.

Le défaut saute aux yeux : il faut que les deux côtés connaissent la même clé. Comment Fifamè et le serveur d'Allada pourraient-ils en choisir une, alors que tout ce qu'ils se disent passe sous les yeux de l'espion ?

### Le chiffrement asymétrique

Ici, chacun possède une **paire de clés** liées par les mathématiques. La **clé publique** peut être donnée à tout le monde. La **clé privée** ne quitte jamais son propriétaire. Ce que l'une fait, seule l'autre peut le vérifier ou le défaire.

Cette paire permet deux choses très utiles.

La **signature**. Le propriétaire calcule une empreinte de son message (avec une fonction de hachage comme SHA-256), puis la transforme avec sa clé privée. N'importe qui, avec la clé publique, peut vérifier que la signature vient bien de lui et que le message n'a pas changé d'une virgule. C'est l'équivalent numérique d'un cachet qu'on ne peut pas imiter.

L'**échange de clés**. Chacun des deux côtés tire au hasard une paire de clés temporaire et envoie sa moitié publique à l'autre. En combinant sa propre clé privée avec la moitié publique reçue, chacun obtient le même nombre, que l'espion ne peut pas calculer : il lui manque les deux clés privées. C'est l'idée de Diffie et Hellman, publiée en 1976. TLS utilise aujourd'hui sa version sur courbe elliptique, **X25519**.

Le défaut de l'asymétrique, c'est sa lenteur : des centaines de fois plus lent que l'AES. Alors TLS fait comme tout le monde : il utilise l'asymétrique au début, pour se mettre d'accord sur une clé et prouver qui est qui, puis il passe au symétrique pour tout le reste.

cc [Et les ordinateurs quantiques ?] Un ordinateur quantique assez puissant saurait casser RSA et les courbes elliptiques. Il n'existe pas encore, mais un espion peut enregistrer aujourd'hui des conversations chiffrées et attendre de pouvoir les lire. Pour parer à ce « récolter maintenant, déchiffrer plus tard », les navigateurs et OpenSSL 3.5 combinent déjà X25519 avec **ML-KEM**, un algorithme conçu pour résister aux machines quantiques. Le nom de cet échange hybride, X25519MLKEM768, apparaît dans les connexions vers les grands sites depuis 2024. Le simulateur, lui, s'en tient à X25519.

## La poignée de main TLS 1.3

Voyons maintenant ces outils au travail. Avant le moindre octet de HTTP, le client et le serveur échangent quelques messages : c'est la **poignée de main** (*handshake*). Depuis TLS 1.3, normalisé en 2018, elle ne prend qu'un seul aller-retour.

@labo maison vue=trame node=moi titre="Une poignée de main TLS 1.3"
moi: curl -v https://www.reseau.fr/ => chaque ligne « TLSv1.3 » est un message de la poignée de main
moi: openssl s_client -connect www.reseau.fr:443 -brief < /dev/null => la même chose vue par OpenSSL, en résumé

Dans la sortie de curl, suivez les messages un par un.

**Client hello.** curl envoie, en clair, la liste des versions de TLS et des suites de chiffrement qu'il connaît, sa moitié publique de l'échange de clés, le nom du site qu'il veut joindre (l'extension **SNI**) et les versions de HTTP qu'il sait parler (l'extension **ALPN**). Il envoie sa clé dès ce premier message, en pariant que le serveur acceptera X25519. Le pari est presque toujours gagné, et c'est ce qui fait économiser un aller-retour.

**Server hello.** Le serveur choisit une suite et renvoie sa propre moitié d'échange de clés. À partir de là, les deux côtés calculent le même secret. Tout ce qui suit est chiffré.

**Encrypted Extensions, Certificate, CERT verify, Finished.** Toujours dans le même envoi, le serveur ajoute ses réglages, son certificat, puis une signature de toute la conversation faite avec sa clé privée. Ce dernier point est décisif. Un imposteur pourrait très bien présenter le certificat du vrai site, puisqu'il est public. Mais il ne pourrait pas produire cette signature sans la clé privée. Le message Finished, enfin, contient un résumé chiffré de tout l'échange : si quelqu'un avait modifié un seul message en route, les deux côtés ne tomberaient pas sur le même résumé.

**Finished côté client.** curl vérifie le certificat, la signature, le résumé, et conclut à son tour. Il peut envoyer sa requête HTTP dans la foulée.

ee [Pourquoi TLS 1.2 est encore toléré] TLS 1.2 (2008) demandait deux allers-retours, et il acceptait de vieilles méthodes : l'échange de clés par RSA, par exemple, où le client chiffrait le secret avec la clé du serveur. Si cette clé fuyait un jour, toutes les conversations enregistrées devenaient lisibles d'un coup. TLS 1.3 a supprimé tout ça et n'accepte que des échanges de clés éphémères, jetés après usage. On parle de **confidentialité persistante**. TLS 1.2 reste accepté parce que de vieux appareils ne savent rien d'autre, mais configuré proprement, il n'utilise plus que ces méthodes éphémères. TLS 1.0 et 1.1 sont interdits partout depuis 2021.

La version courte d'OpenSSL donne les mêmes informations en quelques lignes : la version (TLSv1.3), la suite (`TLS_AES_256_GCM_SHA384`, c'est-à-dire de l'AES avec une clé de 256 bits en mode GCM), la clé temporaire (X25519), et surtout `Verification: OK`. Le `< /dev/null` donne à OpenSSL une entrée vide : sans lui, il garderait la connexion ouverte en attendant que vous tapiez une requête.

## Le certificat : une clé publique avec un garant

Revenons au problème de l'authenticité. Le serveur a signé l'échange avec sa clé privée, et curl a vérifié la signature avec la clé publique reçue. Mais qui dit à curl que cette clé publique appartient bien à www.reseau.fr, et pas à un imposteur qui aurait fabriqué sa propre paire ?

C'est le rôle du **certificat**. Un certificat, c'est une clé publique, un nom, des dates de validité, le tout **signé** par une **autorité de certification** (*CA*) qui se porte garante du lien entre la clé et le nom. Le format s'appelle X.509 et date de 1988 ; il a été bricolé et étendu depuis, mais il est toujours là.

@labo maison vue=coupe node=moi titre="Lire un certificat"
moi: openssl s_client -connect www.reseau.fr:443 -showcerts < /dev/null => la chaîne complète, telle que le serveur l'envoie
moi: openssl s_client -connect www.reseau.fr:443 < /dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates -ext subjectAltName => l'essentiel du certificat du site
moi: openssl s_client -connect www.reseau.fr:443 < /dev/null 2>/dev/null | openssl x509 -noout -text => le certificat entier, traduit en clair

Dans le dernier affichage, repérez les morceaux qui comptent.

- **Subject** : le titulaire. Le champ CN (*Common Name*) a longtemps porté le nom du site.
- **X509v3 Subject Alternative Name** : la liste des noms couverts. C'est elle, et elle seule, que les navigateurs consultent aujourd'hui. Un certificat peut couvrir plusieurs noms, ou un joker comme `*.reseau.fr`, qui couvre `www.reseau.fr` mais pas `a.b.reseau.fr`.
- **Validity** : les dates de début et de fin.
- **Subject Public Key Info** : la clé publique, le cœur de l'affaire.
- **Issuer** et **Signature Value** : qui a signé, et la signature elle-même.
- **Basic Constraints : CA:FALSE** : ce certificat n'a pas le droit d'en signer d'autres. Sans cette ligne, le titulaire de n'importe quel certificat pourrait s'en fabriquer pour google.com.

### La chaîne de confiance

L'émetteur du certificat de www.reseau.fr s'appelle E6. Mais qui garantit E6 ? Regardez la sortie de `-showcerts` : le serveur a envoyé deux certificats. Le second est celui de E6, signé par **ISRG Root X2**. Et ISRG Root X2, lui, n'est envoyé par personne : il est déjà sur la machine de Fifamè.

Chaque système, chaque navigateur, garde une liste d'autorités **racines** en qui il a confiance d'office : le **magasin de confiance**. Sur Debian, c'est le paquet `ca-certificates`, qui reprend la liste de Mozilla, environ cent cinquante racines, rangées dans `/etc/ssl/certs/ca-certificates.crt`. Le simulateur, lui, n'en a gardé que deux. Windows, macOS, Android et Chrome tiennent chacun leur propre liste.

Vérifier un certificat, c'est remonter la chaîne : le certificat du site est signé par l'intermédiaire, l'intermédiaire par la racine, et la racine est dans le magasin. À chaque maillon, on vérifie la signature et les dates. Au bout, on vérifie que le nom demandé figure dans la liste du certificat du site. C'est exactement ce que veulent dire les lignes `depth=2`, `depth=1`, `depth=0` de `openssl s_client`.

Pourquoi un intermédiaire, plutôt que la racine directement ? Parce que la clé privée d'une racine est trop précieuse pour servir tous les jours. Elle dort dans un boîtier sécurisé, hors ligne, et ne sert qu'à signer quelques intermédiaires tous les deux ou trois ans. Si un intermédiaire était compromis, on pourrait le révoquer sans toucher aux milliards d'appareils qui font confiance à la racine.

xx [Quand une autorité trahit] En 2011, l'autorité néerlandaise DigiNotar a été piratée. Les intrus ont fabriqué plus de cinq cents faux certificats, dont un pour google.com, qui a servi à espionner des internautes iraniens. Tous les navigateurs ont retiré DigiNotar de leur magasin en quelques jours, et l'entreprise a fait faillite dans le mois. Depuis, chaque certificat émis doit être publié dans des registres publics, les journaux **Certificate Transparency**. N'importe qui peut y chercher les certificats émis pour son domaine (sur crt.sh, par exemple) et repérer celui qu'il n'a pas demandé.

## Quand la vérification échoue

Un certificat peut être refusé pour quelques raisons bien précises, et les outils les disent clairement, à condition de savoir les lire.

@labo maison vue=coupe node=moi titre="Un nom qui ne correspond pas"
moi: curl https://203.0.113.6/ => l'adresse IP à la place du nom : le certificat ne la couvre pas
moi: curl -v https://203.0.113.6/ => le détail : le certificat est valable, mais pour www.reseau.fr
moi: curl -k -s -o /dev/null -w "%{http_code}\n" https://203.0.113.6/ => -k fait taire la vérification

Voici les refus que vous croiserez le plus.

- **self-signed certificate** (erreur 18) : le certificat est signé par lui-même. Personne ne s'en porte garant. C'est le cas des certificats fabriqués à l'installation d'un serveur, ou des boîtiers (box, imprimantes, caméras) qu'on administre par une page Web.
- **unable to get local issuer certificate** (erreur 20) : la chaîne ne remonte à aucune racine connue. Très souvent, le serveur n'envoie que le certificat du site, sans l'intermédiaire. Les navigateurs s'en sortent parfois (ils gardent les intermédiaires en mémoire), curl et les applications non : le site « marche chez moi » et pas ailleurs.
- **certificate has expired** (erreur 10) : la date de fin est passée.
- **no alternative certificate subject name matches** : tout est bon, sauf le nom.

xx [curl -k et --no-check-certificate] Ces options désactivent la vérification. La connexion reste chiffrée, mais plus rien ne prouve qui est en face : un imposteur placé au milieu passerait sans difficulté. C'est utile pour un essai rapide sur votre propre machine, jamais dans un script qui tourne en production. Si vous vous surprenez à l'ajouter « pour que ça marche », c'est qu'il y a un vrai problème à régler.

### Une autorité maison

Sur un réseau interne, avec des machines que personne d'autre ne joindra, on n'a pas toujours besoin d'une autorité publique. On peut créer la sienne : une paire de clés et un certificat racine, qu'on installe ensuite dans le magasin de chaque machine. C'est ce que font les entreprises pour leurs serveurs internes.

@labo tls vue=coupe node=marche titre="Créer sa propre autorité"
marche: openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -noenc -keyout ca.key -out ca.crt -days 3650 -subj "/CN=Autorite du marche" => une racine : un certificat autosigné, avec CA:TRUE
marche: openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -noenc -keyout caisse.key -out caisse.csr -subj /CN=caisse.marche.lan -addext subjectAltName=DNS:caisse.marche.lan => une demande de certificat (CSR) pour la caisse
marche: openssl x509 -req -in caisse.csr -CA ca.crt -CAkey ca.key -days 365 -copy_extensions copy -out caisse.crt => l'autorité signe la demande
marche: openssl verify caisse.crt => refusé : cette autorité n'est pas dans le magasin
marche: cp ca.crt /usr/local/share/ca-certificates/marche.crt => déposer la racine
marche: update-ca-certificates => reconstruire le magasin
marche: openssl verify caisse.crt => accepté

La demande de certificat, le **CSR**, contient la clé publique et le nom voulu, signés par la clé privée correspondante. Elle peut voyager sans risque : la clé privée reste là où elle a été créée. C'est exactement ce qu'on envoie à une autorité publique.

!! L'option `-copy_extensions copy` n'est pas un détail. Par défaut, `openssl x509 -req` ne recopie pas les extensions de la demande, et le certificat sort sans liste subjectAltName. Les navigateurs le refuseront, même si le CN est le bon nom.

Le revers d'une autorité maison, c'est qu'il faut installer sa racine partout : sur chaque serveur, chaque poste, chaque téléphone, et parfois dans chaque navigateur, qui peut avoir son propre magasin. Et qui détient la clé `ca.key` peut fabriquer un certificat pour n'importe quel nom accepté par ces machines. Elle se garde aussi précieusement qu'une racine publique.

## Let's Encrypt et le protocole ACME

Pour un site public, il faut une autorité déjà présente dans tous les magasins du monde. Jusqu'en 2015, il fallait l'acheter : quelques dizaines d'euros par an et par nom, un formulaire, un courriel de confirmation, puis copier les fichiers à la main sur le serveur. Beaucoup de sites s'en passaient, et ceux qui payaient oubliaient régulièrement de renouveler.

**Let's Encrypt**, une autorité à but non lucratif, a tout changé : des certificats gratuits, délivrés en quelques secondes, par un programme, sans intervention humaine. Le protocole qui permet ce dialogue automatique s'appelle **ACME** (*Automatic Certificate Management Environment*, RFC 8555). D'autres autorités le parlent aussi aujourd'hui.

### Le défi : prouver qu'on contrôle le nom

Avant de signer un certificat pour marche.reseau.fr, l'autorité doit s'assurer que celui qui le demande contrôle bien ce nom. Elle lui lance un **défi**. Le plus courant, **HTTP-01**, se déroule ainsi :

1. le client ACME (certbot, le plus connu) demande un certificat pour marche.reseau.fr ;
2. l'autorité lui répond par un jeton aléatoire ;
3. certbot dépose ce jeton, accompagné d'une empreinte de sa clé de compte, à l'adresse `http://marche.reseau.fr/.well-known/acme-challenge/<jeton>` ;
4. l'autorité cherche marche.reseau.fr dans le DNS, va lire cette adresse depuis Internet, et vérifie le contenu ;
5. si tout correspond, elle signe le certificat.

Il existe deux autres défis. **DNS-01** demande de publier un enregistrement TXT dans la zone : c'est le seul qui permette un certificat joker, et le seul possible pour une machine qu'on ne peut pas joindre depuis Internet. **TLS-ALPN-01** se passe sur le port 443, pour ceux qui ne peuvent pas ouvrir le port 80.

Avant même le défi, l'autorité consulte un enregistrement DNS particulier, **CAA**, qui dit quelles autorités ont le droit de délivrer des certificats pour ce domaine. reseau.fr n'autorise que Let's Encrypt :

@labo tls vue=echelle node=marche titre="Quand l'autorité dit non"
marche: dig +short CAA reseau.fr => seule letsencrypt.org peut délivrer des certificats pour reseau.fr
marche: apt install certbot => le client ACME
marche: certbot certonly --webroot -w /var/www/html -d boutique.reseau.fr -m admin@reseau.fr --agree-tos -n => ce nom n'existe pas dans le DNS
marche: certbot certonly --webroot -w /var/www/html -d www.panne-dnssec.fr => une zone mal signée : l'autorité ne peut pas lire son CAA
marche: certbot certonly --webroot -w /var/www/html -d marche.reseau.fr => le nom existe, mais le proxy envoie le défi à l'application

Les trois refus ont chacun leur raison, et certbot les recopie mot pour mot depuis la réponse de l'autorité. Le premier vient du DNS : `boutique.reseau.fr` n'existe pas. Le deuxième aussi, d'une autre façon : le résolveur de l'autorité vérifie DNSSEC, la zone panne-dnssec.fr est mal signée, il répond SERVFAIL, et dans le doute l'autorité refuse.

Le troisième est le plus instructif. Le nom existe, le serveur répond, mais par une erreur 404. Rappelez-vous la séance précédente : sur Allada, Apache relaie tout vers l'application avec `ProxyPass /`. Le fichier déposé par certbot dans `/var/www/html` n'est donc jamais servi, la requête de l'autorité part chez uvicorn, qui ne la connaît pas. Deux solutions : ajouter `ProxyPass /.well-known/ !` avant la ligne générale, pour qu'Apache serve ce chemin lui-même, ou laisser certbot s'occuper d'Apache avec son module `--apache`. C'est ce que vous ferez dans le TP.

### Des certificats de plus en plus courts

Un certificat de Let's Encrypt dure 90 jours. Ce n'est pas une contrainte technique, c'est un choix. Une durée courte limite les dégâts si une clé fuit, et surtout, elle oblige à automatiser : personne ne renouvelle à la main tous les trois mois sans finir par oublier.

Le reste du secteur suit le même chemin. En 2025, les autorités et les navigateurs, réunis dans le CA/Browser Forum, ont voté un calendrier qui réduit la durée maximale de tous les certificats publics :

| À partir du | Durée maximale |
|---|---|
| 15 mars 2026 | 200 jours |
| 15 mars 2027 | 100 jours |
| 15 mars 2029 | 47 jours |

Let's Encrypt propose déjà, à qui le demande, des certificats de six jours, et a annoncé que ses certificats ordinaires passeraient à 45 jours d'ici 2028. Le message est clair : un certificat ne s'installe plus, il se renouvelle tout seul. Certbot installe pour cela un minuteur systemd, qui vérifie deux fois par jour s'il reste moins de trente jours, et `certbot renew --dry-run` permet de répéter l'opération pour s'assurer qu'elle marchera le jour venu.

## HSTS, et ce qui reste visible

Une fois le site en HTTPS, il reste une faiblesse : la toute première visite. Quand Fifamè tape `marche.reseau.fr` sans rien devant, son navigateur essaie d'abord en HTTP, reçoit la redirection 301 vers HTTPS, puis la suit. Cette première requête part en clair, et un pirate placé au milieu peut l'intercepter et garder Fifamè en HTTP, en relayant tout lui-même.

L'en-tête **HSTS** (*HTTP Strict Transport Security*) ferme cette porte. Un site qui répond `Strict-Transport-Security: max-age=31536000` ordonne au navigateur de ne plus jamais venir chez lui en HTTP pendant un an. Même si l'utilisateur tape http://, même s'il suit un vieux lien, le navigateur corrige tout seul avant d'envoyer quoi que ce soit. Et pour la toute première visite, les navigateurs embarquent une liste de sites déjà inscrits, la liste *preload*.

!! HSTS ne se retire pas facilement. Si vous l'activez puis que votre certificat expire, les visiteurs ne pourront plus du tout entrer : le navigateur refuse le passage en HTTP, et il refuse aussi d'ignorer l'erreur de certificat. Commencez par un `max-age` court, de quelques minutes, puis allongez quand le renouvellement automatique a fait ses preuves.

Et une fois tout cela en place, que voit encore l'espion ? Plus grand-chose, mais pas rien.

- Les **adresses IP** des deux bouts, forcément : il faut bien que les paquets arrivent.
- Le **nom du site**, dans le SNI du ClientHello, envoyé en clair. L'extension **ECH** (*Encrypted Client Hello*) le chiffre à son tour : Firefox et Chrome la connaissent déjà, mais encore peu de serveurs la proposent.
- La **question DNS** qui a précédé, sauf si elle est chiffrée elle aussi (voir la séance [Sécuriser le DNS](#/livre/dns-securite)).
- La **taille** et le **moment** des échanges. Ça paraît anodin, mais c'est assez pour deviner quelle vidéo quelqu'un regarde, ou sur quelle page d'un site il se trouve.

C'est beaucoup moins qu'en HTTP, où il voyait tout. Le contenu, les adresses précises des pages, les formulaires, les cookies : tout cela est désormais hors de sa portée.

@tp tls

## Ce qu'il faut retenir

TLS garantit trois choses : la confidentialité, l'intégrité et l'authenticité. Il combine un échange de clés éphémère (X25519, bientôt mêlé de ML-KEM) pour fabriquer un secret commun, une signature pour prouver l'identité du serveur, et un chiffrement symétrique rapide (AES-GCM ou ChaCha20) pour tout le reste. TLS 1.3 n'a besoin que d'un aller-retour avant les données.

Un certificat lie une clé publique à un nom, sous la signature d'une autorité. Le client remonte la chaîne jusqu'à une racine de son magasin de confiance, vérifie chaque signature, les dates, puis le nom dans la liste subjectAltName. Let's Encrypt et le protocole ACME délivrent ces certificats gratuitement, après un défi qui prouve le contrôle du nom, et les durées raccourcissent au point que seul le renouvellement automatique tient le rythme. HSTS empêche le retour au HTTP. L'espion, lui, ne voit plus que les adresses, le nom du site et le volume des échanges.

## Projet de la séance

@quiz
? Un pirate copie le certificat de marche.reseau.fr et l'installe sur son propre serveur. Que se passe-t-il quand Fifamè s'y connecte ?
- Rien ne la protège : le certificat est valide
+ La poignée de main échoue : le pirate n'a pas la clé privée et ne peut pas signer l'échange
- Le navigateur affiche un avertissement, mais la connexion marche
= Le certificat est public, n'importe qui peut le copier. Ce qui prouve l'identité, c'est la signature du message CERT verify, faite avec la clé privée qui ne quitte jamais le vrai serveur.
? Pourquoi TLS n'utilise-t-il pas le chiffrement asymétrique pour toute la conversation ?
- Parce qu'il est moins sûr que le symétrique
+ Parce qu'il est beaucoup trop lent
- Parce que la clé publique est connue de tous
= L'asymétrique sert au début, pour se mettre d'accord sur un secret et prouver qui est qui. Ensuite, AES ou ChaCha20 prennent le relais, des centaines de fois plus rapides.
? curl affiche « unable to get local issuer certificate » sur votre site, alors que votre navigateur ne dit rien. Quelle est la cause la plus probable ?
+ Le serveur n'envoie pas le certificat intermédiaire : il utilise cert.pem au lieu de fullchain.pem
- Le certificat a expiré
- Le nom du site ne correspond pas
= Le navigateur a souvent l'intermédiaire en mémoire, après l'avoir croisé sur un autre site. curl non. La chaîne envoyée par le serveur doit toujours être complète.
? Avant d'émettre un certificat, comment Let's Encrypt vérifie-t-il que vous contrôlez marche.reseau.fr ?
- Il vous envoie un courriel
- Il vérifie votre pièce d'identité
+ Il vous demande de publier un jeton, puis va le lire lui-même depuis Internet (sur le site, ou dans le DNS)
= C'est le défi ACME. Avec HTTP-01, le jeton est lu à l'adresse /.well-known/acme-challenge/ ; avec DNS-01, dans un enregistrement TXT.
? Que voit encore un espion sur le chemin d'une connexion HTTPS ?
- Rien du tout
- Les pages consultées et le contenu des formulaires
+ Les adresses IP, le nom du site (SNI) et la taille des échanges
= Le contenu et les adresses précises des pages sont chiffrés. Le nom du site reste lisible dans le ClientHello, sauf avec ECH.
? À quoi sert l'en-tête Strict-Transport-Security ?
- À chiffrer les cookies
+ À interdire au navigateur de revenir sur ce site en HTTP clair
- À renouveler le certificat automatiquement
= Sans HSTS, la première requête vers un site part en HTTP, et un pirate peut l'intercepter avant la redirection. Avec HSTS, le navigateur passe directement en HTTPS.

@projet titre="Le marché passe en HTTPS" questions=5 tp=tls

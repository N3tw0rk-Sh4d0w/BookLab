# Le Web et HTTP

résumé: Lire une conversation HTTP, comprendre les cookies et les trois versions du protocole, puis monter un serveur qui héberge plusieurs sites et une application derrière un proxy inverse.

Quand vous tapez une adresse dans votre navigateur, il se passe quelque chose de presque décevant. Le DNS donne une adresse IP, TCP ouvre une connexion, et le navigateur écrit… quelques lignes de texte. Le serveur lui répond de la même manière, en texte, avec la page au bout.

C'est tout ce qu'a inventé Tim Berners-Lee au CERN en 1990 : une façon simple de demander un document à une machine lointaine, et un langage, HTML, pour écrire ce document avec des liens vers d'autres. Trente-cinq ans plus tard, les paiements par mobile, les vidéos, les applications de banque et les tableaux de bord des entreprises passent presque tous par ce même échange. On l'a accéléré, chiffré et compressé, mais sur le fond il n'a pas bougé.

Dans cette séance, vous allez lire ces échanges, ligne par ligne. Puis vous passerez de l'autre côté : installer un serveur, lui faire héberger plusieurs sites, et cacher derrière lui une vraie application.

## Une conversation en texte

Commencez par écouter. Le site www.reseau.fr est hébergé chez un prestataire, sur Internet ; votre PC est à la maison, derrière la box. Avec l'option `-v`, curl affiche tout ce qu'il envoie et tout ce qu'il reçoit :

@labo maison vue=trame node=moi titre="HTTP en toutes lettres"
moi: curl -v http://www.reseau.fr/ => les lignes > partent vers le serveur, les lignes < en reviennent
moi: curl -I http://www.reseau.fr/cours => seulement l'en-tête de la réponse : une redirection
moi: curl -i http://www.reseau.fr/inconnu => une page qui n'existe pas

Regardez la vue Trame pendant le premier essai : la demande de curl tient dans un seul segment TCP. Vous pouvez la lire en clair dans les octets.

Une requête HTTP a toujours la même forme. D'abord une ligne qui dit quoi faire, sur quoi, et dans quelle version du protocole. Ensuite des en-têtes, un par ligne, sous la forme `Nom: valeur`. Puis une ligne vide, qui marque la fin des en-têtes. S'il y a des données à envoyer, elles viennent après.

```
GET /cours/ HTTP/1.1
Host: www.reseau.fr
User-Agent: curl/8.14.1
Accept: */*

```

La réponse suit le même moule. Une ligne d'état (la version, un code à trois chiffres, une courte phrase), des en-têtes, une ligne vide, puis le contenu, qu'on appelle le **corps**.

```
HTTP/1.1 200 OK
Server: Apache/2.4.65 (Debian)
Content-Length: 351
Content-Type: text/html

<html>…
```

Ce format tout en texte a un mérite immense : un humain peut le lire, l'écrire et le déboguer avec un simple terminal. Un administrateur qui se demande pourquoi un site renvoie une erreur commence presque toujours par un `curl -v`, exactement comme vous venez de le faire.

ii [Pourquoi la ligne vide ?] TCP livre un flot d'octets sans aucune séparation. Le serveur a besoin d'un repère pour savoir que la demande est complète : c'est la ligne vide. Pour le corps, qui peut contenir n'importe quoi, ce repère ne suffit plus. C'est l'en-tête `Content-Length` qui en annonce la taille exacte.

## Les méthodes : ce que vous demandez

Le premier mot de la requête est la **méthode**. GET est de loin la plus courante, mais il en existe une poignée d'autres. Elles donnent un sens à la demande : lire, créer, remplacer, supprimer.

| Méthode | Ce qu'elle veut dire | Exemple |
| GET | donne-moi cette ressource | afficher une page, une image |
| HEAD | comme GET, mais seulement les en-têtes | vérifier qu'un fichier existe, ou sa date |
| POST | voici des données, fais-en quelque chose | envoyer un formulaire, payer |
| PUT | range ceci à cette adresse, en remplaçant ce qui y était | déposer un fichier |
| PATCH | modifie une partie de cette ressource | changer seulement son numéro de téléphone |
| DELETE | supprime cette ressource | vider un panier |
| OPTIONS | qu'ai-je le droit de faire ici ? | les navigateurs s'en servent avant certaines requêtes |

Deux idées se cachent derrière ce tableau. GET et HEAD sont dites **sûres** : elles ne doivent rien changer sur le serveur. Un robot de moteur de recherche peut suivre tous les liens d'un site sans crainte, puisqu'un lien produit toujours un GET. Un site qui efface un article quand on visite `/supprimer?id=12` en GET finira mal, le jour où un robot passera par là. Ce n'est pas une blague : c'est arrivé.

La seconde idée, c'est qu'on peut rejouer certaines méthodes sans dégât. GET, PUT et DELETE donnent le même résultat si on les envoie deux fois. Le mot savant est « idempotentes ». POST, non : envoyer deux fois un formulaire de paiement, c'est payer deux fois. C'est pour cela que votre navigateur vous prévient si vous rechargez une page obtenue par un POST.

Un serveur qui héberge de simples fichiers n'accepte pas grand-chose. Demandez-lui :

@labo maison vue=coupe node=moi titre="Ce que le serveur accepte"
moi: curl -i -X OPTIONS http://www.reseau.fr/ => la liste des méthodes permises, dans l'en-tête Allow
moi: curl -i -X DELETE http://www.reseau.fr/ => refusé : 405

Heureusement. Un serveur Web qui laisserait n'importe qui effacer sa page d'accueil avec un DELETE aurait un sérieux problème.

## Les codes de réponse

Le nombre de la première ligne de réponse résume ce qui s'est passé. Il n'est pas choisi au hasard : son premier chiffre donne la famille.

| Famille | Sens | Les plus courants |
| 1xx | information, continuez | 101 : on change de protocole (WebSocket) |
| 2xx | succès | 200 OK, 201 créé, 204 réussi mais rien à renvoyer |
| 3xx | redirection, allez voir ailleurs | 301 et 308 définitif, 302 et 307 temporaire, 303 voir l'autre page, 304 votre copie est à jour |
| 4xx | erreur du client | 400 requête incomprise, 401 identifiez-vous, 403 interdit, 404 introuvable, 405 méthode refusée, 429 trop de requêtes |
| 5xx | erreur du serveur | 500 le programme a planté, 502 et 504 l'intermédiaire n'a pas eu de réponse, 503 indisponible |

Quand un site ne marche pas, ce premier chiffre vous dit de quel côté chercher. Un 4xx : c'est la demande qui pose problème (mauvaise adresse, pas les droits). Un 5xx : la demande était bonne, mais le serveur n'a pas su y répondre. Et si vous n'avez pas de code du tout, le problème est plus bas : DNS, routage, pare-feu. Toute la première moitié de ce cours sert à ce cas-là.

Revenez sur le premier labo. `/cours`, sans barre oblique à la fin, est un dossier : Apache répond 301 et indique dans `Location` la bonne adresse, `/cours/`. Le navigateur suit la redirection tout seul ; curl ne le fait que si vous ajoutez `-L`.

ee [401 ou 403 ?] La différence est subtile et souvent mal respectée. 401 veut dire « je ne sais pas qui vous êtes, identifiez-vous ». 403 veut dire « je sais qui vous êtes, et c'est non ».

## Les en-têtes

Les en-têtes transportent tout ce qui n'est ni la demande elle-même, ni le contenu. Il en existe des dizaines, mais une dizaine suffit pour lire l'essentiel des échanges.

| En-tête | Dans | Rôle |
| Host | la requête | le nom du site voulu (obligatoire depuis HTTP/1.1) |
| User-Agent | la requête | le logiciel qui demande |
| Accept | la requête | les formats que le client sait lire |
| Cookie | la requête | les cookies que le client renvoie |
| Content-Type | les deux | la nature du corps : text/html, application/json, image/png… |
| Content-Length | les deux | la taille du corps, en octets |
| Location | la réponse | où aller, en cas de redirection |
| Set-Cookie | la réponse | un cookie à garder |
| Cache-Control | la réponse | combien de temps on peut garder une copie |
| Server | la réponse | le logiciel du serveur |

Les noms d'en-têtes ne tiennent pas compte des majuscules : `Content-Type`, `content-type` et `CONTENT-TYPE`, c'est pareil. Certains serveurs écrivent tout en minuscules, et HTTP/2 l'impose même. Vous le verrez plus loin.

L'en-tête le plus important de la liste est sans doute `Host`. Au début du Web, un serveur hébergeait un seul site, et l'adresse IP suffisait à le désigner. Avec HTTP/1.1, le navigateur précise le nom du site qu'il veut, et une même machine peut en héberger des centaines. Sans `Host`, chaque petit site aurait besoin de sa propre adresse IPv4, et elles auraient manqué bien plus tôt.

Vérifiez vous-même : la machine 203.0.113.6 héberge deux sites. Demandez la même adresse IP, en changeant seulement l'en-tête :

@labo maison vue=coupe node=moi titre="Une adresse, deux sites"
moi: curl http://203.0.113.6/ => sans nom précis : le site principal
moi: curl -H "Host: blog.reseau.fr" http://203.0.113.6/ => même adresse, même port, autre site

## HTTP ne se souvient de rien

Voici un défaut de naissance de HTTP. Chaque requête est traitée comme si c'était la première. Le serveur ne garde aucun souvenir de la précédente, même si elle date d'une seconde et arrive par la même connexion. On dit que le protocole est **sans état**.

C'est très pratique pour le serveur, qui n'a rien à retenir et peut répondre à des millions de visiteurs. Mais c'est gênant dès qu'on veut un panier, un compte, une connexion qui dure. La solution date de 1994, chez Netscape : le **cookie**.

Le principe est simple. Dans une réponse, le serveur ajoute un en-tête `Set-Cookie: session=a8b0c045c037f9a5`. Le navigateur range cette étiquette et la renvoie, sans qu'on le lui demande, à chaque requête suivante vers le même site : `Cookie: session=a8b0c045c037f9a5`. Le serveur reconnaît le numéro, et retrouve ce qu'il sait de vous.

Pour le voir, il vous faut une vraie application. Sur Ganvié, le serveur de ce petit réseau, tourne « le petit marché », une boutique en ligne minuscule écrite en Python avec FastAPI. Elle n'écoute que sur la machine elle-même, à l'adresse 127.0.0.1, port 8000. Faites vos courses depuis Ganvié :

@labo web vue=coupe node=serveur titre="Le panier et le cookie"
serveur: curl http://127.0.0.1:8000/api/produits => la liste des produits, en JSON
serveur: curl -i -c biscuits.txt -d article=gari http://127.0.0.1:8000/panier => un POST : on ajoute du gari, et on garde les cookies reçus
serveur: curl http://127.0.0.1:8000/panier => sans cookie : un inconnu, panier vide
serveur: curl -b biscuits.txt http://127.0.0.1:8000/panier => avec le cookie : on vous reconnaît
serveur: cat biscuits.txt => ce que curl a rangé
serveur: curl -i -X DELETE -b biscuits.txt http://127.0.0.1:8000/panier => vider le panier : le serveur efface aussi le cookie

Plusieurs choses à remarquer dans ces réponses.

Après le POST, l'application ne renvoie pas de page : elle répond **303 See Other** avec `location: /`. C'est une habitude saine. Après un formulaire, on redirige vers une page normale, obtenue par GET. Si l'utilisateur recharge, il recharge la page, pas le formulaire, et ne commande pas deux fois.

Le cookie ne contient pas le panier, seulement un numéro tiré au hasard. Le panier, lui, reste sur le serveur. C'est la méthode habituelle : le client ne peut pas tricher sur le contenu ou le prix, il n'a qu'une clé. Mais cette clé vaut cher. Quelqu'un qui la vole peut se faire passer pour vous tant que la session dure, sans jamais connaître votre mot de passe. D'où les attributs qui accompagnent le cookie :

| Attribut | Ce qu'il impose au navigateur |
| HttpOnly | les scripts de la page ne peuvent pas lire ce cookie |
| Secure | ne l'envoyer qu'en HTTPS |
| SameSite=Lax | ne pas l'envoyer avec un formulaire posté depuis un autre site |
| Max-Age, Expires | sa durée de vie ; sans eux, il disparaît à la fermeture du navigateur |
| Path, Domain | à quelles adresses le renvoyer |

Notre petit marché oublie `Secure`, et pour cause : il ne parle pas encore HTTPS. En clair, le numéro de session traverse le réseau lisible par tous. Gardez ce défaut en tête jusqu'à la séance suivante.

ii [Et les bandeaux de cookies ?] Un cookie déposé par le site que vous visitez sert surtout à vous garder connecté. Ceux qui posent problème sont les cookies dits « tiers », déposés par des régies publicitaires présentes sur des milliers de sites : ils permettent de suivre une personne de site en site. Les lois sur les données personnelles (le RGPD en Europe, le Code du numérique au Bénin) exigent un consentement pour ce genre de pistage, d'où les fameux bandeaux. Les navigateurs, de leur côté, bloquent de plus en plus les cookies tiers par défaut.

Un dernier détail : les en-têtes de l'application sont tout en minuscules (`content-type`, `set-cookie`). Le serveur Python qui la fait tourner, uvicorn, les écrit ainsi. curl s'en moque, et vous savez maintenant pourquoi.

## Trois versions pour un même langage

Depuis 1997, le sens de HTTP n'a presque pas changé : des méthodes, des codes, des en-têtes. Ce qui a changé, c'est la façon de transporter tout cela. Les sites sont devenus lourds : une page d'actualité, c'est facilement cent fichiers (images, styles, scripts, polices). Chaque version a cherché à les livrer plus vite.

| Version | Année | Ce qu'elle apporte |
| HTTP/0.9 | 1991 | une ligne de demande, une page en réponse, rien d'autre |
| HTTP/1.0 | 1996 | des en-têtes, des codes de réponse, des images |
| HTTP/1.1 | 1997 | des connexions réutilisées, l'en-tête Host |
| HTTP/2 | 2015 | un format binaire, des dizaines de fichiers en parallèle dans une seule connexion |
| HTTP/3 | 2022 | la même chose sur QUIC, donc sur UDP |

**HTTP/1.1** garde la connexion TCP ouverte entre deux requêtes, ce qui évite de refaire la poignée de main à chaque image. Mais sur une connexion, les réponses passent une par une, dans l'ordre. Une grosse image bloque les petits fichiers derrière elle. Pour contourner le problème, les navigateurs ouvrent jusqu'à six connexions par site, en parallèle. Ça marche, mais c'est du bricolage.

**HTTP/2** découpe chaque échange en petites trames binaires numérotées, qu'on appelle des flux. Les trames de plusieurs fichiers s'entremêlent dans une seule connexion, et plus personne n'attend son tour. Les en-têtes, très répétitifs d'une requête à l'autre, sont compressés. Le sens ne change pas : curl vous réécrit le tout en texte, avec des noms d'en-têtes en minuscules, comme l'exige cette version. Il reste un défaut, hérité de TCP. Si un seul segment se perd, TCP retient tout ce qui suit jusqu'à la retransmission, et ce sont tous les flux qui attendent.

**HTTP/3** quitte donc TCP pour QUIC, que vous avez vu avec UDP. QUIC gère lui-même les pertes, flux par flux : une image abîmée ne retarde plus les autres. La poignée de main et le chiffrement se font ensemble, en un seul aller-retour. Et une connexion QUIC survit à un changement de réseau : quand votre téléphone passe du Wi-Fi à la 4G en sortant de chez vous, la vidéo continue.

Comment le navigateur sait-il qu'un site parle HTTP/3 ? Trois indices. Dans la négociation chiffrée, client et serveur s'accordent sur une version (on appelle ce mécanisme ALPN). Dans les réponses, l'en-tête `alt-svc` annonce : « je parle aussi h3, sur le port UDP 443 ». Et depuis peu, le DNS peut le dire avant même la première connexion, avec un enregistrement de type HTTPS.

@labo maison vue=trame node=moi titre="Trois versions de HTTP"
moi: curl -sI https://www.reseau.fr/ => HTTP/2, et l'annonce alt-svc
moi: curl --http3 -sI https://www.reseau.fr/ => la même chose, sur UDP
moi: dig +short www.reseau.fr HTTPS => le DNS le disait déjà
moi: curl -s -o /dev/null -w "%{http_version} %{time_connect} %{time_appconnect} %{time_total}\n" --http1.1 https://www.reseau.fr/ => TCP puis TLS : deux étapes
moi: curl -s -o /dev/null -w "%{http_version} %{time_connect} %{time_appconnect} %{time_total}\n" --http3 https://www.reseau.fr/ => QUIC : connexion et chiffrement d'un seul coup

Comparez les deux dernières lignes. En HTTP/1.1, le chiffrement (`time_appconnect`) arrive un aller-retour après la connexion TCP (`time_connect`). En HTTP/3, les deux temps sont identiques, et la page arrive nettement plus tôt. Sur un réseau mobile où chaque aller-retour coûte cent millisecondes ou plus, c'est la différence entre une page qui s'affiche et une page qui fait attendre.

cc HTTP/2 et HTTP/3 n'existent en pratique qu'avec du chiffrement : les navigateurs refusent de les parler en clair. Le serveur de reseau.fr répond donc en HTTP/1.1 sur le port 80, et en HTTP/2 ou HTTP/3 seulement en HTTPS. Les machines s'en accommodent très bien, et le chiffrement est devenu la norme de toute façon.

## Monter un serveur Web

Changeons de côté. Quelques grands serveurs Web se partagent l'essentiel d'Internet. **nginx**, rapide et économe, est aujourd'hui le plus répandu. **Apache**, le doyen (1995), reste partout, avec une configuration très riche et des milliers de modules. **Caddy**, plus récent, s'occupe tout seul de ses certificats HTTPS. Le serveur de reseau.fr fait d'ailleurs tourner les deux : Apache pour le port 80, Caddy pour HTTPS. Ici, vous allez utiliser Apache : ses fichiers sont lisibles et sa logique se retrouve ailleurs.

Le petit réseau qui suit a deux machines : Sèna, le client, et Ganvié, un serveur Debian tout neuf.

@labo web vue=coupe node=serveur titre="Votre serveur Web"
client: curl http://192.168.0.80/ => personne n'écoute sur le port 80 : refusé
serveur: apt install apache2 => l'installation démarre aussitôt le service
client: curl -i http://192.168.0.80/ => la page par défaut
serveur: ls /etc/apache2 => les fichiers de configuration
serveur: ls -l /etc/apache2/sites-enabled => des liens vers sites-available
serveur: cat /etc/apache2/sites-available/000-default.conf => le site par défaut
serveur: tail -n 2 /var/log/apache2/access.log => la visite de Sèna, notée

La configuration d'Apache sous Debian se range dans quelques fichiers et dossiers qu'il vaut la peine de connaître une fois pour toutes :

| Fichier ou dossier | Contenu |
| apache2.conf | les réglages généraux, et l'ordre de lecture des autres fichiers |
| ports.conf | les ports où Apache écoute (Listen 80) |
| mods-available, mods-enabled | les modules existants, et ceux qui sont activés |
| sites-available, sites-enabled | les sites décrits, et ceux qui sont en service |
| conf-available, conf-enabled | des réglages communs, sur le même principe |

Le couple available / enabled est une idée de Debian. On écrit un fichier dans le dossier `available`, et on l'active en créant un lien vers lui dans `enabled`. Apache ne lit que ce second dossier. Pour couper un site, on supprime le lien, et le fichier reste intact pour plus tard. Des commandes font le travail : `a2ensite` et `a2dissite` pour les sites, `a2enmod` et `a2dismod` pour les modules.

Aucune de ces commandes ne prend effet immédiatement. Apache lit sa configuration au démarrage, puis quand on le lui demande. On vérifie d'abord avec `apache2ctl -t`, puis on recharge avec `systemctl reload apache2`. Ce rechargement ne coupe personne : les visites en cours se terminent avec l'ancienne configuration.

Le dossier par défaut des pages est `/var/www/html`. Demander `http://192.168.0.80/cours/plan.html`, c'est demander le fichier `/var/www/html/cours/plan.html`. Si on demande un dossier, Apache cherche la page d'accueil indiquée par `DirectoryIndex`, en général `index.html`. S'il n'en trouve pas, il affiche la liste des fichiers (si l'option `Indexes` l'autorise) ou répond 403.

!! Apache tourne sous l'utilisateur `www-data`, qui n'a presque aucun droit sur la machine. C'est voulu : si un pirate prend un jour le contrôle du serveur Web, il ne se retrouve pas maître de tout le système. Pour la même raison, un fichier que `www-data` ne peut pas lire donne un 403, même s'il existe bel et bien.

## Plusieurs sites sur une adresse

Revenons à l'en-tête `Host`. Côté serveur, chaque site se décrit dans un bloc `<VirtualHost>`, un « hôte virtuel » :

```
<VirtualHost *:80>
    ServerName toto.com
    DocumentRoot /var/www/toto
</VirtualHost>
```

`*:80` : ce site répond sur toutes les adresses de la machine, port 80. `ServerName` donne son nom, et `ServerAlias` d'éventuels autres noms (www.toto.com, par exemple). `DocumentRoot` dit où sont ses pages.

À chaque requête, Apache compare l'en-tête `Host` aux noms de ses sites et choisit celui qui correspond. Si aucun ne correspond, ou si on l'appelle par son adresse IP, il prend le premier de la liste, par ordre alphabétique des fichiers. C'est pour cela que le site par défaut s'appelle `000-default.conf` : avec ses trois zéros, il passe devant tous les autres. `apache2ctl -S` affiche les sites qu'Apache connaît et l'ordre dans lequel il les considère.

Pour vous entraîner, hébergez deux sites sur Ganvié :

@tp apache

Remarquez l'étape du fichier `/etc/hosts` sur le client. Sans DNS pour ces deux noms, c'est le moyen le plus rapide de tester un site avant qu'il soit publié. Les développeurs s'en servent tous les jours.

## Le proxy inverse

Les pages que vous venez de servir étaient des fichiers posés sur le disque. Mais la plupart des sites d'aujourd'hui sont des programmes : ils fabriquent la page à chaque visite, à partir d'une base de données et de qui vous êtes. Ces programmes sont écrits en Python, en JavaScript (Node), en PHP, en Java, en Go… et chacun vient avec son propre petit serveur HTTP, comme uvicorn pour le petit marché.

On ne les expose presque jamais directement sur Internet. On les fait écouter en local, et on place devant eux un serveur Web solide, qui reçoit les visiteurs et leur transmet les demandes. C'est le **proxy inverse**, *reverse proxy* en anglais. « Inverse », parce qu'un proxy classique agit pour le compte des clients, alors que celui-ci représente les serveurs.

Ce montage a beaucoup d'avantages. Le serveur de devant s'occupe une seule fois de HTTPS, de la compression, des fichiers statiques et des journaux, pour toutes les applications à la fois. Il peut répartir les visiteurs entre plusieurs copies de l'application. Il absorbe les connexions lentes ou malveillantes, et l'application n'est jamais en contact direct avec Internet. Les services comme Cloudflare, qui protègent des millions de sites, ne sont rien d'autre que d'immenses proxys inverses répartis sur la planète.

Avec Apache, il faut deux modules : `proxy`, qui sait relayer, et `proxy_http`, qui sait le faire en HTTP. Puis deux lignes dans la description du site :

```
<VirtualHost *:80>
    ServerName marche.example
    ProxyPass / http://127.0.0.1:8000/
    ProxyPassReverse / http://127.0.0.1:8000/
</VirtualHost>
```

`ProxyPass` dit : tout ce qui commence par `/` ne se cherche pas sur le disque, mais auprès de l'application. `ProxyPassReverse` s'occupe du chemin du retour. Si l'application répond par une redirection vers `http://127.0.0.1:8000/quelquechose`, Apache réécrit l'adresse avec le nom public du site, sans quoi le visiteur recevrait une adresse qu'il ne peut pas joindre.

@labo web vue=coupe node=serveur titre="Apache devant le petit marché"
serveur: ss -tlnp => uvicorn écoute sur 127.0.0.1, port 8000
client: curl http://192.168.0.80:8000/ => injoignable depuis le réseau
serveur: apt install apache2 => le futur proxy
serveur: a2enmod proxy proxy_http => les deux modules du proxy
serveur: printf '<VirtualHost *:80>\n    ServerName marche.example\n    ProxyPass / http://127.0.0.1:8000/\n    ProxyPassReverse / http://127.0.0.1:8000/\n</VirtualHost>\n' > /etc/apache2/sites-available/marche.conf => la description du site
serveur: a2ensite marche => activer le site
serveur: systemctl reload apache2 => relire la configuration
client: echo "192.168.0.80 marche.example" >> /etc/hosts => le nom, sans DNS
client: curl -i http://marche.example/ => la boutique, à travers Apache
serveur: journalctl -u marche => l'application ne voit que 127.0.0.1
serveur: systemctl stop marche => l'application s'arrête…
client: curl -i http://marche.example/ => … Apache répond 503
serveur: tail -n 2 /var/log/apache2/error.log => et note pourquoi

Trois détails méritent l'arrêt.

Dans la réponse reçue par Sèna, l'en-tête `Server` dit `uvicorn`, pas Apache. Pourtant, c'est bien à Apache, sur le port 80, que la demande est arrivée. Quand il relaie une réponse, Apache garde les en-têtes `Server` et `Date` de l'application. Rien dans l'échange ne vous dit vraiment combien d'intermédiaires se trouvent entre vous et le programme qui a fabriqué la page.

Dans le journal de l'application, toutes les visites viennent de 127.0.0.1. Normal : pour elle, c'est Apache qui demande. Si elle a besoin de l'adresse du vrai visiteur, pour un journal ou une limite de requêtes, elle doit la lire dans l'en-tête `X-Forwarded-For`, qu'Apache ajoute en relayant. Et elle ne doit faire confiance à cet en-tête que s'il vient de son propre proxy, sans quoi n'importe qui pourrait s'inventer une adresse.

Quand l'application est arrêtée, le visiteur reçoit **503 Service Unavailable**. Apache, lui, va très bien. C'est un grand classique du dépannage : un 502 ou un 503 renvoyé par un proxy signifie presque toujours que le problème est derrière lui, dans l'application. C'est donc son journal à elle qu'il faut lire, ou celui d'Apache, qui dit qui n'a pas répondu.

ii [Avec nginx] Le même montage s'écrit en quelques lignes chez nginx, dans un bloc `server` : `server_name marche.example;` puis `location / { proxy_pass http://127.0.0.1:8000; }`. Les mots changent, l'idée reste la même.

À vous de tout monter, de l'installation jusqu'au panier :

@tp marche

## Et le chiffrement ?

Tout ce que vous avez vu dans cette séance passait en clair : les pages, les formulaires, et le numéro de session du petit marché. N'importe quel appareil sur le chemin pouvait les lire, et même les modifier, sans que personne s'en aperçoive. Le Web d'aujourd'hui ne fonctionne plus comme ça. Presque toutes les pages arrivent en HTTPS, c'est-à-dire en HTTP placé à l'intérieur d'un tunnel chiffré, TLS.

C'est le sujet de la [séance suivante](#/livre/tls) : comment ce tunnel se construit, ce qu'est un certificat, et comment en obtenir un gratuitement pour mettre Apache, et votre petit marché, à l'abri.

## Ce qu'il faut retenir

HTTP est une conversation en texte : une demande (méthode, chemin, en-têtes, éventuellement un corps), puis une réponse (code, en-têtes, corps). Le premier chiffre du code dit de quel côté chercher une panne. L'en-tête `Host` permet à une seule adresse IP d'héberger des centaines de sites. Le protocole ne se souvient de rien, et les cookies y remédient en confiant au client un numéro que le serveur sait reconnaître. Ce numéro vaut un mot de passe.

HTTP/2 a fait passer des dizaines de fichiers dans une seule connexion, et HTTP/3 a quitté TCP pour QUIC afin qu'une perte n'en bloque plus aucun. Côté serveur, un hôte virtuel par site, et devant les applications, un proxy inverse qui les protège et parle au monde à leur place.

## Projet de la séance

@quiz
? Comment Apache sait-il quel site afficher, quand plusieurs partagent la même adresse IP ?
- Grâce au port source du client
+ Grâce à l'en-tête Host envoyé par le client
- Grâce à l'adresse MAC du client
= C'est l'apport le plus utile de HTTP/1.1. Sans lui, chaque site aurait besoin de sa propre adresse IPv4.
? Un site vous répond 404. Que pouvez-vous en conclure ?
- Le réseau est coupé
+ Le réseau et le serveur fonctionnent, mais rien n'existe à cette adresse
- Le serveur est en panne
= Pour répondre 404, il faut que le DNS, le routage, TCP et le serveur aient tous fonctionné. Seul le chemin demandé est mauvais.
? Après un formulaire envoyé en POST, pourquoi répondre par une redirection 303 plutôt que par une page ?
- Pour aller plus vite
+ Pour qu'un rechargement de page ne renvoie pas le formulaire une seconde fois
- Parce que POST ne peut pas recevoir de page
= Le navigateur suit la redirection par un GET. Si l'utilisateur recharge, c'est ce GET qu'il refait, et la commande n'est pas passée deux fois.
? Que contient en général le cookie de session d'une boutique en ligne ?
- Le contenu du panier et les prix
- Le mot de passe de l'utilisateur
+ Un numéro tiré au hasard, qui permet au serveur de retrouver la session
= Le panier reste sur le serveur. Mais celui qui vole ce numéro peut se faire passer pour vous : d'où HttpOnly, Secure et HTTPS.
? Qu'apporte HTTP/3 par rapport à HTTP/2 ?
- Il chiffre enfin les échanges
+ Il passe sur QUIC, et une perte de paquet ne bloque plus tous les fichiers à la fois
- Il permet plusieurs sites par adresse IP
= HTTP/2 chiffrait déjà en pratique. Le gain de HTTP/3 vient du transport : QUIC traite les pertes flux par flux, et se connecte plus vite.
? Derrière un proxy inverse, une application répond 503 au visiteur. Où chercher d'abord ?
- Dans le DNS
- Dans la configuration du navigateur
+ Du côté de l'application : est-elle lancée, écoute-t-elle au bon endroit ?
= Le proxy fonctionne, puisqu'il a répondu. C'est celui qu'il devait joindre qui n'a pas répondu. Son journal d'erreurs le dit en toutes lettres.

@projet titre="Un serveur, des sites, une application" questions=5 tp=apache,marche

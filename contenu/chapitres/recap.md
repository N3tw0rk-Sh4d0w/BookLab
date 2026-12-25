# Le grand voyage

résumé: Tout le chemin d'une requête Web, de la touche Entrée jusqu'à la page affichée, couche par couche et machine par machine. Puis une méthode pour trouver une panne sans tâtonner, cinq pannes à réparer, et le projet du niveau : mettre un service en ligne.

Vous tapez `https://www.reseau.fr/` dans votre navigateur et vous appuyez sur Entrée. Moins d'un dixième de seconde plus tard, la page s'affiche. Entre les deux, votre machine a parlé à une dizaine d'autres. Elle a utilisé plus de protocoles que vous n'avez de doigts. Votre box a menti sur votre adresse, des routeurs ont relayé, des serveurs DNS ont été interrogés, un certificat a été vérifié… et rien de tout cela ne s'est vu.

Cette séance rassemble les trois premiers niveaux en un seul voyage. Vous allez le suivre étape par étape, dans le simulateur, en regardant chaque couche travailler. Ensuite, vous retournerez la question : quand la page **ne** s'affiche **pas**, par où commencer ? Vous apprendrez une méthode, et vous l'appliquerez à cinq pannes.

!! [Avant de commencer] Cette séance réutilise tout ce que vous avez vu depuis le début. Si une étape vous semble floue, le lien vers la séance d'origine est donné à chaque fois. N'hésitez pas à y retourner : c'est le bon moment.

## Le décor

Le réseau du voyage est celui de la séance [Le réseau de votre maison](#/livre/maison), en plus complet. Voici les machines qui vont jouer un rôle :

| Machine | Rôle | Adresse |
| --- | --- | --- |
| Mon PC | votre ordinateur, branché à la box | 192.168.0.50, reçue par DHCP |
| Sô | la box : routeur, NAT, relais DNS, serveur DHCP | 192.168.0.254 côté maison, 82.238.22.47 côté Internet |
| Ouémé | le routeur du fournisseur d'accès | 82.238.22.1 |
| Parakou | le serveur DNS du fournisseur d'accès | 82.238.0.53 |
| Niger | le cœur d'Internet, qui relie les opérateurs | 10.255.0.2 |
| Abomey | un serveur racine du DNS | 198.41.0.4 |
| Porto-Novo | le serveur DNS du .fr | 194.0.9.1 |
| Djougou | le serveur DNS de reseau.fr | 203.0.113.1 |
| Mono | le routeur de l'hébergeur | 203.0.113.254 |
| Ganvié | le serveur Web www.reseau.fr | 203.0.113.6 |

Commencez par regarder ce que votre PC sait déjà, avant même d'ouvrir le navigateur :

@labo maison vue=reseau node=moi titre="Ce que votre PC sait en se réveillant"
moi: ip -br a => son adresse, 192.168.0.50, donnée par la box
moi: ip r => sa passerelle : tout ce qui n'est pas local part vers 192.168.0.254
moi: cat /etc/resolv.conf => à qui poser les questions de noms : la box encore
moi: ip neigh => les voisins dont il connaît déjà l'adresse MAC

## Étape 0 : le réveil

Au démarrage, votre PC ne savait rien. Il a crié sur le réseau « y a-t-il un serveur DHCP ? ». La box lui a répondu avec quatre informations :
- une **adresse** ;
- un **masque**, qui dit jusqu'où va le réseau local ;
- une **passerelle**, par où sortir ;
- un **serveur DNS**, à qui poser les questions de noms.

En IPv6, le routeur annonce de lui-même son préfixe, et la machine se fabrique une adresse.

Ces trois choses (adresse, passerelle, DNS) sont les trois piliers. Si une seule manque, « Internet ne marche pas ». Gardez-les en tête : la méthode de dépannage commencera par elles. Les détails sont dans les séances [Les adresses IPv4](#/livre/couche3) et [IPv6 pour de vrai](#/livre/ipv6) ; la séance sur DHCP, au niveau suivant, montrera les quatre messages en détail.

## Étape 1 : du nom à l'adresse

Un paquet IP ne connaît pas les noms, seulement les adresses. Le navigateur doit donc d'abord traduire `www.reseau.fr` en adresse IP. C'est le travail du **DNS**. Il cherche dans l'ordre :

1. **Les caches.** Le navigateur a-t-il déjà la réponse ? Le système ? Le fichier `/etc/hosts` en a-t-il une ?
2. **Le résolveur** indiqué dans `/etc/resolv.conf`. Ici, c'est la box. Elle a un petit cache, et sinon elle relaie la question à Parakou, le résolveur du fournisseur d'accès.
3. Parakou ne connaît pas non plus la réponse. Il remonte alors l'arbre des noms. Il demande d'abord à un serveur **racine** (Abomey) : « qui gère .fr ? ». Puis au serveur du **.fr** (Porto-Novo) : « qui gère reseau.fr ? ». Enfin au serveur de **reseau.fr** (Djougou) : « quelle est l'adresse de www ? ».
4. La réponse, **203.0.113.6**, redescend la chaîne. Chacun la garde en cache pendant sa durée de vie (le TTL). La prochaine fois, ce sera presque instantané.

Tout cela passe par **UDP**, port 53 : une question, une réponse, sans connexion. La séance sur DNS, au niveau suivant, détaillera chaque message. Pour l'instant, observez la course :

@labo maison vue=echelle node=moi titre="Trouver l'adresse de www.reseau.fr"
moi: dig +trace www.reseau.fr => de la racine jusqu'au serveur de reseau.fr, comme le fait Parakou
moi: dig www.reseau.fr => la même question, par la box : regardez le temps de réponse
moi: dig www.reseau.fr => une seconde fois : la réponse sort du cache

ii [Le DNS a changé] Les navigateurs récents peuvent poser leurs questions DNS en **chiffré**, à l'intérieur d'une connexion HTTPS (DNS over HTTPS) ou TLS (DNS over TLS). Votre fournisseur d'accès ne voit plus alors quels noms vous cherchez. Le DNS sait aussi annoncer qu'un site parle HTTP/3, avec l'enregistrement HTTPS. Vous verrez tout cela dans la séance consacrée à la sécurité du DNS.

## Étape 2 : le premier saut

Le navigateur connaît maintenant l'adresse : 203.0.113.6. Il demande au système d'ouvrir une connexion. Le noyau se pose alors la question de la [séance sur le routage](#/livre/routage) : cette adresse est-elle dans mon réseau ?

Il applique le masque. 203.0.113.6 n'est pas dans 192.168.0.0/24. Le paquet doit donc partir vers la **passerelle**, 192.168.0.254. Le paquet IP garde comme destination 203.0.113.6 : c'est la **trame** Ethernet qui le porte jusqu'à la box.

Pour fabriquer cette trame, il faut l'adresse MAC de la box. Si le PC ne la connaît pas encore, il la demande par **ARP**, en diffusion : « qui a 192.168.0.254 ? ». La box répond avec sa MAC, et le PC la garde en mémoire (`ip neigh`). En IPv6, c'est NDP qui fait ce travail, sans diffusion (séance [ARP, NDP et ICMP](#/livre/arp-icmp)).

@labo maison vue=coupe node=moi titre="Où part le paquet ?"
moi: ip route get 203.0.113.6 => le noyau fait le calcul : via la box, par eth0
moi: ip neigh => l'adresse MAC de la box, déjà connue

## Étape 3 : la connexion et le chiffrement

L'adresse est trouvée, le chemin aussi. Le navigateur peut maintenant ouvrir sa connexion. Il le fait en plusieurs temps.

1. **TCP.** Le PC choisit un port éphémère, par exemple 46055, et envoie un **SYN** vers le port 443 du serveur. Le serveur répond **SYN-ACK**, et le PC confirme par un **ACK**. Cela fait un aller-retour (séance [Ports, UDP et TCP](#/livre/couche4)).
2. **TLS 1.3.** Le PC envoie un **ClientHello**. Il y annonce le nom du site (SNI) et les versions de HTTP qu'il parle (ALPN : h2 ou http/1.1). Le serveur répond avec son **certificat**, signé par une autorité que le PC connaît. Le PC vérifie trois choses : la signature, que le nom correspond bien à www.reseau.fr, et que la date est valide. Cela fait un deuxième aller-retour. À partir de là, tout est chiffré.
3. **La requête** part avec le troisième aller-retour.

Si le serveur parle HTTP/3, le navigateur peut faire les deux premiers temps en un seul, avec QUIC, sur UDP (séance [QUIC et HTTP/3](#/livre/quic)).

## Étape 4 : le chemin, routeur après routeur

Le premier paquet, le SYN, quitte le PC. Suivons-le.

- **Dans la box.** Sô reçoit la trame qui lui est adressée. Elle retire l'en-tête Ethernet et lit l'adresse IP de destination. Elle consulte sa table de routage : la route par défaut, vers Ouémé. Mais avant de faire sortir le paquet, elle applique son **NAT** : l'adresse source 192.168.0.50:46055 devient 82.238.22.47:46055, et la correspondance est notée dans sa table (séance [NAT, CGNAT et ouverture de ports](#/livre/nat)).
- **Chez chaque routeur.** Ouémé, puis Niger, puis Mono font le même travail. Ils décrémentent le **TTL**, cherchent la meilleure route (le préfixe le plus long), et fabriquent une **nouvelle trame** pour le lien suivant.
- **Ce qui change, ce qui reste.** Les adresses **MAC changent à chaque saut** : elles ne valent que sur un lien. Les adresses **IP restent les mêmes** de bout en bout, sauf à la box, qui les traduit.
- **Entre opérateurs.** Les routes sont échangées par **BGP**, et à l'intérieur de chaque opérateur par OSPF ou IS-IS (séance [Le routage dynamique](#/livre/routage-dynamique)).

Enfin, Mono livre le paquet sur le réseau de l'hébergeur, à Ganvié.

@labo maison vue=coupe node=moi titre="Le grand parcours"
moi: traceroute -n www.reseau.fr => les routeurs du chemin, un par un, grâce au TTL
moi: curl -s https://www.reseau.fr/ => tout le voyage : DNS, TCP, TLS, HTTP, et le retour
box: conntrack -L => la mémoire de la box : votre connexion, traduite

Dans la vue « Coupe », cliquez sur chaque étape du voyage. Vous verrez les couches s'empiler au départ et se défaire à l'arrivée. Vous verrez aussi les adresses MAC changer à chaque saut, et l'adresse IP source changer une seule fois, à la box.

## Étape 5 : la requête, la réponse, et tout le reste

Le serveur Web, Caddy, reçoit enfin la requête, déchiffrée par TLS :

```
GET / HTTP/2
Host: www.reseau.fr
User-Agent: curl/8.14.1
Accept: */*
```

Il cherche le fichier, et répond : un code **200**, des en-têtes (le type du contenu, sa taille, sa date), puis la page HTML. La réponse refait tout le chemin à l'envers. Mono, Niger et Ouémé la relaient. La box retrouve la ligne dans sa table, remet 192.168.0.50 en destination et livre la réponse au PC. TCP remet les morceaux dans l'ordre et accuse réception. TLS déchiffre, et le navigateur lit le HTML.

Ce n'est pas fini. Le HTML cite d'autres fichiers : une feuille de style, des scripts, des images, des polices. Chacun est une nouvelle requête. Une page ordinaire en demande souvent plusieurs dizaines, parfois vers d'autres serveurs, avec à chaque fois un nouveau DNS et une nouvelle connexion. HTTP/2 et HTTP/3 les font passer dans la même connexion quand c'est possible. Enfin, l'en-tête `alt-svc` prévient le navigateur que la prochaine fois, il pourra passer par HTTP/3.

Où passe le temps ? curl sait le chronométrer, étape par étape :

@labo maison vue=echelle node=moi titre="Chronométrer le voyage"
moi: curl -so /dev/null -w 'dns %{time_namelookup}\nconnexion %{time_connect}\nchiffrement %{time_appconnect}\npremier octet %{time_starttransfer}\ntotal %{time_total}\n' https://www.reseau.fr/ => chaque étape, en secondes depuis le départ
moi: curl -so /dev/null -w 'dns %{time_namelookup}\nconnexion %{time_connect}\nchiffrement %{time_appconnect}\npremier octet %{time_starttransfer}\ntotal %{time_total}\n' https://www.reseau.fr/ => la même chose : le DNS est déjà en cache

La première fois, la recherche DNS pèse lourd : il a fallu remonter jusqu'à la racine. La seconde fois, elle ne coûte presque rien. Restent la connexion, le chiffrement et la requête : trois allers-retours, que seule la distance fixe.

## Le voyage en un tableau

Chaque couche ajoute son en-tête au départ, et chaque couche le retire à l'arrivée. Voici qui fait quoi, et comment le voir :

| Couche | Ce qu'elle ajoute | Qui le lit | Pour l'observer |
| --- | --- | --- | --- |
| 7, application | la requête HTTP : méthode, chemin, Host | le serveur Web | `curl -v` |
| chiffrement | TLS : certificat, puis données chiffrées | le serveur, seul | `curl -v`, vue Trame |
| 4, transport | les ports, les numéros de séquence | les deux extrémités | `ss -tn`, `nc -zv` |
| 3, réseau | les adresses IP, le TTL | chaque routeur, et la box qui traduit | `ip route get`, `traceroute` |
| 2, liaison | les adresses MAC, le contrôle d'erreur | chaque équipement d'un même lien | `ip neigh`, `tcpdump -e` |
| 1, physique | des signaux : lumière, ondes, tensions | cartes et câbles | `ip -br link`, `iw` |

Faites maintenant le voyage vous-même, avec les questions qui vont avec :

@tp voyage

## La méthode de dépannage

Un jour, la page ne s'affichera pas. L'erreur classique est de tout essayer au hasard : redémarrer, changer un réglage, puis un autre… Le réseau se répare beaucoup mieux avec une méthode. Celle-ci suit les couches.

### Cinq règles

1. **Décrire le symptôme exactement.** Qui est touché : une machine, ou toutes ? Quel site : un seul, ou tous ? Depuis quand ? Qu'est-ce qui a changé juste avant ? « Internet ne marche pas » n'est pas un symptôme. « Depuis ce matin, aucun site ne s'ouvre sur le PC d'Ama, mais le téléphone marche » en est un.
2. **Monter les couches, de bas en haut.** Inutile d'accuser le DNS si le câble est débranché. Chaque couche s'appuie sur celle du dessous : vérifiez-les dans l'ordre.
3. **Couper au milieu pour aller vite.** Un `ping` vers une adresse IP d'Internet répond ? Alors les couches 1 à 3 vont bien, jusqu'à Internet : cherchez plus haut. Il ne répond pas ? Cherchez plus bas.
4. **Une seule modification à la fois**, et notez-la. Sinon, quand ça remarchera, vous ne saurez pas pourquoi, et vous aurez peut-être cassé autre chose.
5. **Lire le message d'erreur mot à mot.** Il dit presque toujours à quelle couche est le problème. Le tableau plus bas vous apprend à le lire.

### Les questions, dans l'ordre

| Question | Commande | Ce qu'on doit voir |
| --- | --- | --- |
| La carte est-elle branchée et active ? | `ip -br link` | `UP`, et `LOWER_UP` dans `ip link` |
| Ai-je une adresse ? | `ip -br a` | une adresse du réseau, pas 169.254.x.y |
| Ai-je une passerelle ? | `ip r` | une ligne `default via …` |
| La passerelle répond-elle ? | `ping -c 2 192.168.0.254` | des réponses |
| Internet répond-il, sans le DNS ? | `ping -c 2 203.0.113.6` | des réponses |
| Le DNS répond-il ? | `dig www.reseau.fr`, `cat /etc/resolv.conf` | `status: NOERROR` et une adresse |
| Le port du service est-il ouvert ? | `nc -zv www.reseau.fr 443` | `succeeded` |
| Le service répond-il bien ? | `curl -v https://www.reseau.fr/` | un code 200 |
| Côté serveur, tout est-il en place ? | `ss -tlnp`, `iptables -L -n -v`, les journaux | le programme écoute, rien ne bloque |

Une adresse en **169.254.x.y**, en IPv4, veut dire que la machine n'a reçu aucune réponse du serveur DHCP et qu'elle s'est attribué une adresse de secours. Le problème est donc en dessous, ou dans le serveur DHCP.

### Ce que dit le message d'erreur

| Message | Couche | Ce qu'il veut dire |
| --- | --- | --- |
| `Network is unreachable` | 3 | aucune route : pas de passerelle, ou un routeur qui n'en a pas |
| `No route to host`, `Destination Host Unreachable` | 2 ou 3 | personne ne répond à l'ARP : machine éteinte, mauvaise adresse, ou un routeur qui le signale |
| `Could not resolve host`, `Name or service not known` | DNS | le nom n'a pas été traduit : regardez `/etc/resolv.conf`, puis `dig` |
| `Connection refused` | 4 | la machine répond, mais rien n'écoute sur ce port (ou un pare-feu en REJECT) |
| `Connection timed out`, ou rien du tout | 3 ou 4 | les paquets disparaissent : pare-feu en DROP, machine éteinte, ou réponse qui ne sait pas revenir |
| `SSL certificate problem` | chiffrement | certificat expiré, mauvais nom, ou horloge de votre machine fausse |
| `404 Not Found` | 7 | tout le réseau marche, mais la page n'existe pas |
| `502 Bad Gateway` | 7 | un intermédiaire (proxy) n'arrive pas à joindre l'application derrière lui |

Une différence mérite qu'on la retienne par cœur : **refused** ou **timed out**.
- Un refus est une **réponse** : quelqu'un, au bout, a dit non. Le réseau fonctionne.
- Un délai dépassé est un **silence**. Quelque part, un paquet a été jeté, à l'aller ou au retour.

xx [Toujours penser au retour] Beaucoup de pannes ne touchent que le **retour**. La demande arrive, mais la réponse se perd : une mauvaise passerelle sur le serveur, une route manquante, un pare-feu qui ne laisse pas repasser. Vu du client, c'est un simple silence. Quand l'aller semble bon, demandez-vous toujours : « et la réponse, par où repart-elle ? ».

ee [Dans le simulateur, laissez-vous aider] Chaque ligne de chaque commande s'explique d'un clic. Et la commande `expliquer` décortique une ligne de commande avant même de la lancer. Les vues « Réseau », « Coupe » et « Échelle » montrent où un paquet s'est arrêté, et pourquoi. Sur une vraie machine, `tcpdump` jouera ce rôle : vous l'apprendrez à la séance « Observer le réseau ».

## Cinq pannes à réparer

À vous de jouer. Chaque réseau ci-dessous marchait hier, et quelqu'un y a changé une chose. Vous ne savez pas laquelle. Appliquez la méthode : décrivez, montez les couches, lisez les messages. L'aide de chaque panne ne donne qu'une piste, pas la réponse.

**Panne 1.** Ama n'arrive plus à ouvrir le site depuis son PC. Le reste de la maison va bien.

@tp panne1

**Panne 2.** Kossi ne joint plus Afiavi, de l'autre côté du routeur. Pourtant, il n'a « rien touché ».

@tp panne2

**Panne 3.** Le site hébergé derrière la box ne répond plus aux visiteurs d'Internet. Le serveur jure qu'il va bien.

@tp panne3

**Panne 4.** Sèna joint Codjo une fois sur deux, sans raison apparente.

@tp panne4

**Panne 5.** Le serveur répond au ping, mais le site reste muet. Apache tourne pourtant.

@tp panne5

## Projet du niveau : mettre un service en ligne

Vous connaissez maintenant tout le chemin. Il reste à le parcourir dans l'autre sens. Cette fois, c'est vous qui hébergez, et c'est Internet qui vient chez vous.

Le serveur Ouidah doit devenir joignable depuis Internet, en passant par la box. La bonne façon de faire est la même que pour dépanner : vérifier chaque étage avant de monter au suivant.
1. Le programme écoute-t-il, et sur quelles adresses ?
2. Le service marche-t-il depuis le réseau local ?
3. La box redirige-t-elle ?
4. Le service marche-t-il enfin depuis Internet ?

À la fin, vous ouvrirez aussi l'accès à distance, et vous tomberez dans un piège classique.

@tp joignable

## Ce qu'il faut retenir

- Une page Web, c'est d'abord une recherche **DNS** (des caches, puis le résolveur, puis l'arbre : racine, extension, domaine), en UDP sur le port 53.
- Ensuite, le **routage** : l'adresse n'est pas locale, donc le paquet part vers la passerelle. **ARP** (ou NDP) donne son adresse MAC.
- Puis la **connexion** : TCP (SYN, SYN-ACK, ACK), puis TLS 1.3 (certificat vérifié, nom du site en SNI), puis la requête. QUIC fait les deux premiers en un.
- À chaque saut, la **trame** change, les **MAC** aussi. Les adresses **IP** restent, sauf à la box, qui traduit la source avec le **NAT**.
- La réponse fait le chemin inverse. La page entraîne ensuite des dizaines d'autres requêtes.
- Pour dépanner : décrire le symptôme, **monter les couches** (carte, adresse, passerelle, Internet, DNS, port, service), une modification à la fois, et lire le message d'erreur.
- **Refused** est une réponse (rien n'écoute), **timed out** est un silence (un paquet a été jeté). Pensez toujours au chemin du **retour**.
- Pour mettre un service en ligne, on teste dans le même ordre : la machine, le réseau local, puis Internet.

## Pour vérifier

@quiz
? Le navigateur veut joindre 203.0.113.6, et votre PC est en 192.168.0.50/24. À quelle adresse MAC la trame est-elle envoyée ?
- À celle du serveur 203.0.113.6
+ À celle de la passerelle, la box
- À l'adresse de diffusion ff:ff:ff:ff:ff:ff
= La destination n'est pas dans le réseau local. Le paquet IP garde 203.0.113.6, mais la trame va à la passerelle. Les MAC ne valent que sur un lien.
? Entre votre PC et le serveur, qu'est-ce qui change à chaque routeur ?
+ Les adresses MAC de la trame, et le TTL
- Les adresses IP source et destination
- Le port de destination
= Chaque lien a sa propre trame. Les adresses IP restent les mêmes de bout en bout, sauf là où un NAT les traduit.
? `ping 203.0.113.6` répond, mais `curl https://www.reseau.fr/` affiche « Could not resolve host ». Où chercher ?
- Dans le câble
- Dans le pare-feu du serveur
+ Dans le DNS : /etc/resolv.conf, puis dig
= Le ping par adresse prouve que les couches 1 à 3 vont bien jusqu'au serveur. Seule la traduction du nom échoue.
? Quelle est la différence entre « Connection refused » et « Connection timed out » ?
+ Refused : la machine a répondu que rien n'écoute ; timed out : aucune réponse, un paquet a été jeté quelque part
- Aucune, ce sont deux façons de dire la même chose
- Refused vient du DNS, timed out du serveur Web
= Un refus est une réponse : le réseau marche. Un silence fait penser à un pare-feu en DROP, une machine éteinte, ou un retour qui se perd.
? Une machine affiche l'adresse 169.254.20.7. Qu'en déduire ?
- Elle est derrière un CGNAT
+ Elle n'a pas reçu de réponse du serveur DHCP et s'est donné une adresse de secours
- C'est une adresse publique normale
= 169.254.0.0/16 est la plage de secours (lien local). La panne est en dessous du DHCP : câble, Wi-Fi, ou le serveur DHCP lui-même.
? Le site hébergé derrière la box marche depuis la maison, mais pas depuis Internet. Quel est le bon ordre pour chercher ?
- Réinstaller le serveur Web, puis regarder la box
+ Vérifier la redirection sur la box, puis la passerelle du serveur (le chemin du retour), puis le pare-feu
- Changer le port du site
= Le service marche localement, donc le serveur va bien. Reste le chemin entre Internet et lui : la box à l'aller, et la route de la réponse au retour.

@projet titre="Mettre un service en ligne et le dépanner" questions=5 tp=joignable,voyage,panne1,panne2,panne3,panne4,panne5

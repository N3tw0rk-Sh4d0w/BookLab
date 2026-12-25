# Mobiles et satellites

résumé: Dans le monde, la plupart des gens vont sur Internet par un téléphone, pas par un câble. Vous suivez le chemin d'un paquet depuis un portable 5G : l'antenne, le tunnel caché vers le cœur de réseau, la SIM qui prouve l'abonnement, l'adresse partagée par l'opérateur. Puis vous montez à 550 km, et à 35 786 km, pour comprendre ce qu'un satellite change à la latence. Quatre accès, un même serveur, et des mesures pour départager.

Fifamè travaille à Cotonou, avec la fibre. Koffi fait la route entre Cotonou et Porto-Novo et vit sur la 5G de son portable. Sèna tient une boutique à Malanville, loin de toute fibre, et a posé sur son toit l'antenne plate d'une constellation en orbite basse. Ayaba, elle, gère un dispensaire en brousse, relié depuis dix ans par une parabole pointée vers un satellite géostationnaire.

Tous les quatre ouvrent la même page Web. Ils obtiennent tous une réponse, mais pas au même rythme. Pour Ayaba, chaque clic laisse un petit blanc, une demi-seconde à peu près, qu'aucun forfait plus cher ne fera disparaître.

Cette séance explique d'où viennent ces différences. Une partie tient à la technique : la radio, les tunnels, le partage des adresses. L'autre tient à la physique pure, la vitesse de la lumière, et celle-là ne se négocie pas.

!! [Avant de commencer] Vous aurez besoin de la traduction d'adresses ([NAT](#/livre/nat)) et d'IPv6 ([IPv6](#/livre/ipv6)). Le Wi-Fi ([Le Wi-Fi](#/livre/wifi)) vous a déjà montré la radio à petite échelle. Pour la fin, gardez en tête les allers-retours de TCP et de TLS ([La couche transport](#/livre/couche4), [QUIC](#/livre/quic)).

## Quatre chemins vers le même serveur

Le réseau de cette séance relie les quatre personnes au même Internet simulé, et au même serveur, www.reseau.fr. Seul change le premier tronçon, celui qu'on appelle l'**accès** : fibre jusqu'à la box pour Fifamè, radio jusqu'à l'antenne du quartier pour Koffi, radio vers l'espace pour Sèna et Ayaba.

Commencez par la mesure la plus simple, un ping depuis chacun.

@labo acces vue=reseau node=fifame titre="Le même ping, quatre accès"
fifame: ping -c 5 www.reseau.fr => par la fibre
koffi: ping -c 5 www.reseau.fr => par la 5G
sena: ping -c 5 www.reseau.fr => par un satellite en orbite basse
ayaba: ping -c 3 www.reseau.fr => par un satellite géostationnaire

Regardez deux chiffres sur la dernière ligne de chaque ping : la moyenne (`avg`) et l'écart (`mdev`). La fibre répond en 18 ms, toujours pareil. La 5G met un peu plus, et le temps bouge d'un paquet à l'autre. L'orbite basse tourne autour de 50 ms, avec des écarts plus marqués. Le géostationnaire dépasse la demi-seconde.

Ces deux chiffres mesurent deux choses distinctes. La **latence** est le temps d'un aller-retour. La **gigue** (*jitter*) est sa variation. Une visioconférence supporte assez bien 50 ms stables, beaucoup moins bien 30 ms qui sautent entre 10 et 80, car il faut alors retarder la lecture pour attendre les paquets en retard.

Et le débit ? Il ne figure pas dans ces mesures. On peut avoir 200 Mb/s et 600 ms de latence, ou 10 Mb/s et 15 ms. Les publicités parlent de débit ; pour une page Web, un appel ou un jeu, c'est souvent la latence qui compte.

## Le téléphone, l'antenne, le cœur de réseau

Un réseau mobile se découpe en trois morceaux.

Le **terminal**, d'abord : le téléphone, ou le modem d'un portable. Les normes l'appellent UE, pour *User Equipment*.

Le **réseau d'accès radio** ensuite, le RAN. Ce sont les antennes posées sur les pylônes et les toits. En 4G, chaque site s'appelle un eNodeB ; en 5G, un gNodeB, ou gNB. L'antenne n'est qu'une partie du site : au pied du pylône, une armoire fait le travail radio, et une fibre ou un faisceau hertzien (ces petites paraboles sur les pylônes) la relie au reste du réseau. Ce lien s'appelle la **collecte**, ou *backhaul*.

@photo antennes-5g | Le haut d'un pylône : les grands boîtiers plats sont les antennes ; les boîtiers à ailettes, plus petits, sont les radios qui les alimentent

Le **cœur de réseau**, enfin, dans quelques centres de données de l'opérateur. En 5G, il est fait de fonctions logicielles aux noms de trois lettres. On en retient trois :

| Fonction | Son rôle |
|---|---|
| AMF | accueille le téléphone quand il s'allume, l'authentifie, suit ses déplacements d'antenne en antenne |
| SMF | ouvre les sessions de données, choisit l'adresse IP, décide par où passeront les paquets |
| UPF | fait passer les paquets eux-mêmes, entre les antennes et Internet |

Les deux premières sont le **plan de contrôle** : elles discutent, décident, mais ne touchent pas à vos paquets. La troisième est le **plan usager** : elle transporte. Vous avez vu la même séparation dans les routeurs, entre le protocole de routage qui calcule et la table qui achemine. En 5G, elle est poussée jusqu'au bout : un opérateur peut poser une UPF près d'une grande ville pour raccourcir le trajet, sans déplacer le reste du cœur.

Dans le simulateur, l'antenne est dessinée comme un relais simple, et le routeur **Zou** joue à lui seul tout le cœur de réseau de l'opérateur. Le vrai découpage est plus fin, mais le trajet du paquet est le même : téléphone, antenne, cœur, Internet.

## Le tunnel que vous ne voyez pas

Lancez un `mtr` depuis Koffi.

@labo acces vue=reseau node=koffi titre="Le premier saut de Koffi"
koffi: ip -br a => une seule carte réseau, wwan0
koffi: ip route => tout part vers 100.78.12.33
koffi: mtr -r -c 3 www.reseau.fr => le premier saut est déjà le cœur de réseau

Le premier routeur qui répond est 100.78.12.33, chez l'opérateur. L'antenne n'apparaît pas, ni les kilomètres de collecte derrière elle. Ce n'est pas une simplification du simulateur : sur un vrai téléphone, c'est pareil.

La raison est un tunnel. Quand votre paquet arrive à l'antenne, elle ne le route pas : elle l'emballe dans un autre paquet, adressé à l'UPF, avec un petit en-tête qui dit à quel abonné il appartient. Ce protocole s'appelle **GTP-U** (*GPRS Tunnelling Protocol*, il date de la 2G), et il voyage sur UDP, port 2152.

@bande IP de l'antenne vers l'UPF:3 | UDP, port 2152:4 | GTP-U, numéro du tunnel (TEID):4 | IP de Koffi vers le serveur:3 | TCP:4 | La requête Web:7

Pour les routeurs de la collecte, il n'y a là qu'un paquet UDP entre deux machines de l'opérateur. Votre paquet est dedans, intact, et il n'en ressort qu'à l'UPF. D'où ce premier saut qui semble immédiat : du point de vue d'IP, le téléphone est branché directement sur le cœur de réseau, comme un ordinateur au bout d'un VPN.

Ce tunnel résout un vrai problème : la mobilité. Koffi roule. Toutes les quelques minutes, son téléphone passe d'une antenne à la suivante (un *handover*). Si l'adresse IP dépendait de l'antenne, chaque passage couperait ses connexions. Avec le tunnel, seule l'extrémité côté antenne change ; l'UPF garde l'adresse de Koffi et redirige le tunnel vers la nouvelle antenne. Les appels WhatsApp continuent, les téléchargements aussi.

## L'abonnement dans une puce : SIM et eSIM

Deux numéros identifient un téléphone sur le réseau, et on les confond souvent.

L'**IMEI** est le numéro de série de l'appareil, quinze chiffres gravés dans le modem. Il suit le téléphone, même si vous changez de SIM. C'est lui qu'on signale quand un téléphone est volé.

L'**IMSI** identifie l'abonné. Il est inscrit dans la SIM et commence par le code du pays (MCC : 208 pour la France, 262 pour l'Allemagne, 616 pour le Bénin) et celui de l'opérateur (MNC). C'est lui que le réseau facture.

La SIM contient aussi une clé secrète, partagée avec la base d'abonnés de l'opérateur, et que personne ne lit jamais, pas même le téléphone. Pour vérifier qui vous êtes, le réseau envoie un défi, un nombre au hasard. La SIM le mélange avec la clé et renvoie le résultat. Le réseau fait le même calcul de son côté et compare. La clé ne voyage pas. Le réseau, lui aussi, prouve qu'il connaît la clé : c'est ce qui empêche une fausse antenne de se faire passer pour l'opérateur en 4G et en 5G (la 2G, elle, n'avait pas cette protection dans l'autre sens, une raison de plus de l'éteindre).

La 5G cache même l'IMSI. Le téléphone le chiffre avec la clé publique de son opérateur avant de l'envoyer, si bien qu'une antenne espionne ne peut plus récolter les identités de tous les téléphones du quartier.

@photo carte-sim | Une carte SIM neuve, encore dans son support de la taille d'une carte bancaire. On détache la puce avec son petit cadre de plastique

L'**eSIM** reprend tout cela sans carte en plastique. La puce est soudée dans le téléphone, et l'abonnement (le « profil ») se télécharge depuis un serveur de l'opérateur, souvent en scannant un QR code. Une même puce peut garder plusieurs profils : celui du pays, celui d'un voyage, celui du travail. Pour l'opérateur, rien ne change, c'est toujours une SIM avec sa clé ; pour vous, plus besoin de passer en boutique.

!! [Votre numéro est une clé] Beaucoup de services envoient encore un code par SMS pour vous connecter. Quelqu'un qui obtient un double de votre SIM, en trompant une boutique avec une fausse pièce d'identité, reçoit ces codes à votre place. Deux protections simples : un code PIN sur la SIM, et, pour les comptes importants (banque, courriel, paiement mobile), une application d'authentification ou une clé d'accès plutôt que le SMS.

## Ce que dit le modem

Le portable de Koffi a un modem 5G intégré. Sous Linux, c'est le service **ModemManager** qui le pilote, et la commande `mmcli` permet de l'interroger.

@labo acces vue=reseau node=koffi titre="Interroger le modem"
koffi: mmcli -L => la liste des modems
koffi: mmcli -m 0 => tout ce que le modem sait de lui et de l'opérateur
koffi: mmcli -m 0 --signal-get => les vraies mesures radio
koffi: mmcli -b 0 => la session de données, et l'adresse reçue

Dans `mmcli -m 0`, trois lignes méritent qu'on s'y arrête.

`access tech: lte, 5gnr` : le téléphone utilise à la fois la 4G et la 5G. C'est le cas le plus courant en 2026, la 5G dite **non autonome** (NSA) : la 4G garde le contrôle, la signalisation, et la 5G apporte de la capacité en plus. La 5G **autonome** (SA), avec son propre cœur de réseau, se répand, mais tous les opérateurs n'y sont pas.

`state: connected` : enregistré sur le réseau et avec une session de données ouverte. Un téléphone peut être enregistré sans session : il reçoit les appels, pas Internet.

`signal quality: 74%` : un pourcentage que le modem calcule à sa façon. Pour savoir ce qui se passe vraiment, `--signal-get` donne les mesures dont se servent les techniciens.

| Mesure | Ce qu'elle dit | Bon | Moyen | Mauvais |
|---|---|---|---|---|
| RSRP | la puissance reçue de l'antenne | au-dessus de -80 dBm | -90 à -100 dBm | sous -110 dBm |
| RSRQ | la qualité, qui baisse quand l'antenne est chargée ou brouillée | au-dessus de -10 dB | -10 à -15 dB | sous -20 dB |
| SINR (s/n) | le signal comparé au bruit | au-dessus de 20 dB | 0 à 13 dB | sous 0 dB |

Avec -92 dBm et 14 dB, Koffi est dans un cas ordinaire : il capte correctement, sans plus. Un signal faible ne coupe pas forcément la connexion, il la ralentit : le modem passe à une modulation plus robuste, qui transporte moins de bits à chaque instant.

Enfin, `mmcli -b 0` montre la session de données, le *bearer*. On y trouve l'**APN**, le nom de la « porte » que le téléphone a demandée. « internet » est celle du grand public. Une entreprise peut obtenir son propre APN, qui mène ses téléphones directement dans son réseau privé, sans passer par Internet. Et on y trouve l'adresse.

## Une adresse partagée, et IPv6

L'adresse de Koffi est 100.78.12.34. Elle commence par 100.64 à 100.127 : c'est la plage 100.64.0.0/10, réservée à un usage précis, le **CGNAT** (*Carrier-Grade NAT*).

Ce n'est pas une adresse publique. L'opérateur n'a pas assez d'adresses IPv4 pour ses millions d'abonnés, alors il fait ce que fait votre box, à une autre échelle : des milliers de téléphones partagent une poignée d'adresses publiques, et le cœur de réseau traduit. La plage 100.64.0.0/10 a été créée exprès, pour ne pas entrer en conflit avec les 192.168 et 10.x des réseaux domestiques.

Les conséquences se sentent au quotidien.

- Impossible d'héberger un serveur sur un téléphone ou une box 4G : personne, dehors, ne peut ouvrir une connexion vers vous. Les applications qui en ont besoin passent par un relais.
- Vous partagez votre adresse publique avec des inconnus. Si l'un d'eux se fait bannir d'un site, ou déclenche trop de vérifications, vous en subissez les effets : les fameux « Êtes-vous un robot ? » qui se multiplient sur mobile.
- Une connexion inactive trop longtemps est oubliée par le CGNAT. Les applications de messagerie envoient régulièrement de petits paquets pour garder leur entrée dans la table.

IPv6 règle tout cela, et le mobile est l'endroit où il a le plus progressé. Beaucoup d'opérateurs donnent à chaque téléphone son propre préfixe /64. Certains, en Inde et aux États-Unis notamment, sont allés plus loin et ne donnent plus que de l'IPv6. Pour joindre les sites restés en IPv4 seulement, le téléphone fabrique une petite adresse IPv4 interne, traduit ses paquets en IPv6 (c'est le « CLAT », sur le téléphone), et l'opérateur les retraduit en IPv4 à la sortie (NAT64). L'ensemble s'appelle **464XLAT**. Les applications n'en voient rien.

## D'où vient la gigue

Sur une fibre, un paquet met toujours le même temps à passer, à quelques microsecondes près. Sur la radio, chaque paquet attend son tour.

L'antenne partage le temps et les fréquences entre tous les téléphones du secteur. Toutes les fractions de milliseconde, son ordonnanceur décide qui parle et sur quelles fréquences. Un téléphone qui veut envoyer doit d'abord le demander, puis attendre qu'on lui attribue une place. Si un bout de message arrive abîmé, la radio le renvoie elle-même, sans attendre TCP. Ajoutez un bus qui passe devant l'antenne, un changement d'antenne, une heure de pointe : chaque paquet a son histoire.

@labo acces vue=reseau node=koffi titre="Mesurer la gigue"
koffi: ping -c 20 www.reseau.fr => regardez mdev
fifame: ping -c 20 www.reseau.fr => le même, par la fibre

Le « 1 ms » de la 5G, souvent cité, existe dans la norme, pour des usages industriels très particuliers et des réseaux réglés pour cela. Sur un réseau grand public, comptez plutôt 20 à 40 ms vers un serveur proche en 5G, 30 à 60 ms en 4G. C'est bien, mais une fibre fait mieux, et surtout plus régulier.

## Les satellites : une question de distance

Un signal radio voyage à la vitesse de la lumière, environ 300 000 km par seconde. C'est très rapide, mais la distance jusqu'à certains satellites est telle que ce délai finit par compter.

Un satellite **géostationnaire** tourne à 35 786 km au-dessus de l'équateur. À cette altitude, il fait le tour de la Terre en exactement un jour : vu du sol, il ne bouge pas. C'est pour cela qu'une parabole fixe suffit, et qu'un seul satellite couvre un tiers de la planète. Mais faisons le compte pour un ping d'Ayaba :

- de la parabole au satellite : 35 786 km au minimum ;
- du satellite au téléport, la grande station au sol : autant ;
- puis la réponse refait le même trajet en sens inverse.

Cela fait au moins 143 000 km, soit 477 ms rien que pour la lumière. Le satellite n'est presque jamais à la verticale, les distances réelles sont un peu plus longues, et les équipements ajoutent leur temps de traitement : on arrive à 550 ou 650 ms. Aucune technologie ne fera mieux tant que le satellite sera à cette hauteur.

Un satellite en **orbite basse** (LEO, *Low Earth Orbit*) vole beaucoup plus près, autour de 550 km pour la plus grande constellation actuelle, 1 200 km pour d'autres. Le même calcul donne quelques millisecondes. En pratique, on mesure 25 à 60 ms, parce que le paquet doit encore rejoindre une station au sol, puis le point de présence de l'opérateur, puis Internet.

Le prix à payer, c'est le mouvement. À 550 km, un satellite file à 7,6 km par seconde et fait le tour de la Terre en 95 minutes. Il ne reste au-dessus de Sèna que quelques minutes. Il en faut donc des milliers pour qu'il y en ait toujours un en vue, et l'antenne de Sèna, une antenne plate à balayage électronique, sans moteur, passe de l'un à l'autre sans arrêt. Des mesures publiées montrent des sauts de latence réguliers, toutes les quinze secondes environ, au moment où le réseau réattribue les satellites. Ce sont ces changements, plus la radio partagée, qui font la gigue de Sèna.

@labo acces vue=reseau node=sena titre="Où se perd le temps"
fifame: mtr -r -c 3 www.reseau.fr => chaque saut ajoute quelques millisecondes
sena: mtr -r -c 3 www.reseau.fr => le bond se fait entre le terminal et la station au sol
ayaba: mtr -r -c 3 www.reseau.fr => une demi-seconde, d'un seul coup

Comparez les colonnes `Avg`. Chez Ayaba, le saut 1 (la parabole, juste à côté) répond en 0,2 ms, le saut 2 (le téléport Mékrou) en 500 ms. Tout se passe entre les deux, dans l'espace. Les routeurs suivants n'ajoutent presque rien. `mtr` est l'outil idéal pour ce genre de question : il ne dit pas seulement « c'est lent », il dit **où**.

| Accès | Distance du premier tronçon | Latence typique | Gigue | Remarque |
|---|---|---|---|---|
| Fibre | quelques kilomètres | 1 à 10 ms vers le FAI | presque nulle | la lumière y va à 200 000 km/s, plus lentement que dans le vide, mais le trajet est court |
| 5G, 4G | moins de 10 km jusqu'à l'antenne | 20 à 60 ms | moyenne | l'ordonnancement radio ajoute de l'attente |
| Satellite en orbite basse | 550 à 1 200 km, deux fois | 25 à 60 ms | moyenne à forte | les satellites défilent |
| Satellite géostationnaire | 35 786 km, deux fois | 550 à 650 ms | faible | rien à faire contre la physique |

Deux nouveautés changent encore le paysage. Les satellites récents se parlent entre eux par **laser** : un paquet peut sauter de satellite en satellite au-dessus d'un océan ou d'un désert, là où il n'y a pas de station au sol. Et des satellites commencent à parler **directement aux téléphones ordinaires**, sans antenne spéciale, pour des SMS d'abord, puis un peu de données. La norme 5G prévoit ces réseaux « non terrestres » depuis quelques années.

Partout dans le monde, de la brousse africaine aux villages de montagne d'Europe et au grand nord canadien, les constellations en orbite basse ont ouvert l'accès à des zones que ni la fibre ni les antennes mobiles n'atteignaient, avec des autorisations qui varient d'un pays à l'autre. Le géostationnaire n'a pas disparu pour autant : il reste utile pour la télévision, et pour des liaisons où quelques centaines de millisecondes ne gênent personne.

## Ce que la latence coûte à une page Web

Une demi-seconde par aller-retour, cela paraît supportable. Le problème, c'est qu'une page en demande plusieurs avant d'afficher quoi que ce soit.

@labo acces vue=reseau node=ayaba titre="Chronométrer une page"
ayaba: curl -s -o /dev/null -w '%{time_namelookup} %{time_connect} %{time_total}\n' http://www.reseau.fr/ => trois temps, en secondes
ayaba: curl -s -o /dev/null -w '%{time_namelookup} %{time_connect} %{time_total}\n' http://www.reseau.fr/ => une seconde fois, le nom est déjà connu
sena: curl -s -o /dev/null -w '%{time_namelookup} %{time_connect} %{time_total}\n' http://www.reseau.fr/ => la même page, en orbite basse

Le premier essai est le plus lent : le résolveur DNS doit encore chercher le nom, et chaque équipement du chemin découvre ses voisins. Au second, les trois nombres montent par marches régulières d'environ 0,53 s : un aller-retour pour la question DNS, un pour la poignée de main TCP, un pour la requête HTTP elle-même. En HTTPS, TLS 1.3 en ajoute un. Quatre allers-retours, plus de deux secondes, pour une page qui tient en quelques kilo-octets. Et une vraie page charge ensuite des images, des feuilles de style, des scripts, parfois depuis d'autres serveurs, chacun avec son DNS et sa connexion.

On comprend alors pourquoi chaque aller-retour économisé compte :

- **QUIC**, sous HTTP/3, fusionne la poignée de main du transport et celle du chiffrement : un aller-retour de moins. Pour un visiteur déjà venu, il peut même envoyer la requête dès le premier paquet.
- Un **cache DNS** proche évite de redemander l'adresse à chaque fois.
- Une **connexion gardée ouverte** sert pour plusieurs requêtes.

Il y a aussi un effet sur le débit. TCP n'envoie qu'une certaine quantité de données avant d'attendre un accusé de réception. Pour remplir un lien de 50 Mb/s quand l'accusé met 0,55 s à revenir, il faut que plus de 3 Mo soient en vol en permanence. Les systèmes modernes savent agrandir leur fenêtre, mais un vieux système ou un serveur mal réglé plafonne bien en dessous. Les opérateurs géostationnaires ont longtemps placé des boîtiers qui « coupent » les connexions TCP en deux pour accélérer, une astuce que le chiffrement de QUIC rend impossible. Ce choix fait encore débat.

## Travaux pratiques

Dans le TP, vous prenez les mesures vous-même, une personne après l'autre : la fibre comme référence, le modem de Koffi, l'orbite basse, la parabole. Pour finir, `mtr` désigne le tronçon où le temps se perd.

@tp acces

## Ce qu'il faut retenir

- Latence, gigue et débit sont trois mesures différentes. Pour l'interactif, la latence et la gigue comptent souvent plus que le débit.
- Un réseau mobile, c'est un terminal, des antennes (le RAN) et un cœur de réseau. Dans le cœur, le contrôle (AMF, SMF) est séparé du transport des paquets (UPF).
- Entre l'antenne et le cœur, vos paquets voyagent dans un tunnel GTP-U. C'est ce qui permet de changer d'antenne sans changer d'adresse, et c'est pour cela que traceroute ne montre pas l'antenne.
- L'IMEI identifie l'appareil, l'IMSI l'abonné. La SIM (ou l'eSIM) prouve l'abonnement par défi-réponse, sans jamais livrer sa clé.
- Une adresse en 100.64.0.0/10 signale un CGNAT : pas de serveur possible chez soi, une adresse publique partagée. IPv6, souvent avec 464XLAT, est la vraie sortie.
- Un satellite géostationnaire impose plus d'une demi-seconde par aller-retour, quoi qu'on fasse. L'orbite basse ramène la latence près de celle de la 4G, au prix d'une gigue due au défilement des satellites.
- Pour savoir où se perd le temps, `mtr` : le saut où la latence bondit désigne le tronçon coupable.

## Projet

@quiz
? Le ping de Koffi indique avg 33 ms et mdev 2 ms. Celui de Fifamè, avg 18 ms et mdev 0,2 ms. Que mesure mdev ?
- Le débit de la connexion
+ La variation du temps d'aller-retour d'un paquet à l'autre, autrement dit la gigue
- Le nombre de paquets perdus
= mdev est l'écart moyen autour de la moyenne. Une fibre est régulière ; la radio fait attendre chaque paquet plus ou moins longtemps.
? Pourquoi le premier saut d'un traceroute, sur un téléphone 5G, est-il déjà un routeur du cœur de réseau ?
- Parce que l'antenne refuse de répondre aux traceroute
+ Parce que l'antenne n'est pas un routeur IP pour vos paquets : elle les emballe dans un tunnel GTP-U jusqu'à l'UPF
- Parce que les téléphones n'ont pas de passerelle
= Pour IP, le téléphone est branché directement sur le cœur de réseau, comme au bout d'un VPN. L'antenne et la collecte sont cachées dans le tunnel.
? Koffi change de SIM mais garde son téléphone. Qu'est-ce qui reste identique ?
+ L'IMEI
- L'IMSI
- Le numéro de téléphone
= L'IMEI est le numéro de l'appareil. L'IMSI et le numéro de téléphone viennent avec l'abonnement, donc avec la SIM.
? Une box 4G reçoit l'adresse 100.71.4.9. Son propriétaire veut y héberger une caméra accessible de l'extérieur. Qu'est-ce qui coince ?
- L'adresse est en dehors des plages IPv4
+ C'est une adresse de CGNAT : elle n'est pas publique, et la traduction se fait chez l'opérateur, hors de sa portée
- Les box 4G n'ont pas de pare-feu
= 100.64.0.0/10 est réservée au CGNAT. Il faudrait une adresse IPv6 joignable, une option d'adresse publique chez l'opérateur, ou un relais.
? Pourquoi un satellite géostationnaire ne peut-il pas descendre sous 480 ms d'aller-retour ?
- Parce que ses émetteurs sont lents
- Parce que le soleil perturbe la liaison
+ Parce que le signal doit parcourir au moins 4 fois 35 786 km, et que la lumière n'y va pas plus vite que 300 000 km/s
= Montée, descente, et le même trajet pour la réponse : au moins 143 000 km. C'est la physique, pas l'équipement.
? D'où vient surtout la gigue d'une connexion en orbite basse ?
- De la distance, plus grande qu'en géostationnaire
+ Du défilement des satellites : l'antenne change régulièrement de satellite, et le trajet change avec
- Du chiffrement des paquets
= Un satellite à 550 km ne reste que quelques minutes en vue. À chaque changement, le trajet, donc le délai, change un peu.
? Chez Ayaba, curl affiche environ 0,53 s, 1,06 s et 1,59 s. Que représente chaque marche ?
- Trois tentatives de connexion, dont deux ont échoué
+ Un aller-retour chacune : la question DNS, la poignée de main TCP, puis la requête HTTP
- Le temps de téléchargement de trois morceaux de la page
= Chaque étape attend une réponse avant de passer à la suivante. Sur un lien à 530 ms, chaque aller-retour se voit à l'œil nu. QUIC en économise un.

@projet titre="Fibre, 5G ou satellite ?" questions=7 tp=acces

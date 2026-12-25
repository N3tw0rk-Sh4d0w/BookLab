# Observer le réseau

résumé: « Internet rame » n'est pas un diagnostic. Mesurer un délai et un débit, trouver où le retard apparaît, voir qui occupe la ligne, garder une capture pour Wireshark et lire le journal d'un service : la méthode pour passer d'une plainte à une cause.

Lundi, neuf heures, au bureau du marché. Codjo ouvre le logiciel de comptabilité en ligne et attend. La page finit par venir, mais chaque clic prend deux ou trois secondes. Afi, qui appelle un fournisseur en visio, a une image figée sur trois. Personne n'a rien changé depuis vendredi. Edem reçoit le même message de tout le monde : « Internet rame. »

La tentation est grande de redémarrer la box, puis le routeur, puis les postes, en espérant que ça passe. Parfois ça passe, d'ailleurs, et on ne saura jamais pourquoi. Cette séance prend l'autre chemin : **mesurer avant de toucher**. Chaque commande qui suit répond à une question précise, et la réponse dit où chercher ensuite.

Le bureau est petit. Trois postes (Codjo à la comptabilité, Afi aux ventes en ligne, Akouvi qui photographie les produits pour le site), un switch, et **Couffo**, un petit routeur Debian qui relie le tout à une ligne de 20 Mbit/s.

!! [Avant de commencer] Cette séance s'appuie sur [ping et traceroute](#/livre/arp-icmp), sur [TCP](#/livre/couche4) (fenêtres, accusés de réception), sur [le NAT](#/livre/nat) et sur [tcpdump](#/livre/pratique), que vous avez déjà croisé plusieurs fois.

## Lent, mais lent comment ?

« Lent » recouvre deux choses très différentes, qu'on confond tout le temps.

- Le **délai** (ou latence) : le temps que met un paquet pour faire l'aller-retour. Il se mesure en millisecondes, avec `ping`. C'est lui qui fait qu'une page Web hésite avant de s'afficher, qu'un appel vidéo décale les voix, qu'un jeu en ligne réagit en retard.
- Le **débit** : la quantité de données qui passe par seconde. Il se mesure en mégabits par seconde. C'est lui qui fait qu'un gros fichier met deux minutes ou vingt.

Une autoroute fait une bonne image. Le débit, c'est le nombre de voies ; le délai, c'est le temps de trajet d'une voiture. Ajouter des voies ne raccourcit pas le trajet. Et un bouchon à un péage allonge le trajet de tout le monde, même des voitures qui n'ont rien à voir avec ceux qui l'ont créé.

Une page Web demande des dizaines d'allers-retours (le DNS, la connexion TCP, la négociation TLS, puis chaque fichier). Elle souffre donc beaucoup plus d'un mauvais délai que d'un débit moyen. Un téléchargement, c'est l'inverse.

### Ce que voit Codjo

@labo bureau vue=echelle node=codjo titre="Chiffrer la lenteur"
codjo: ping -c 4 www.reseau.fr => un aller-retour vers un serveur sur Internet
codjo: ping -c 4 192.168.1.1 => le même vers Couffo, le routeur du bureau
codjo: mtr -r -c 5 -n www.reseau.fr => le délai, étape par étape
codjo: curl -so /dev/null -w 'DNS %{time_namelookup} s, connexion %{time_connect} s, premier octet %{time_starttransfer} s\n' https://www.reseau.fr/ => ce que ça donne pour une vraie page

Plus de 250 millisecondes pour joindre www.reseau.fr. Une ligne fixe en bon état donne une vingtaine de millisecondes pour un serveur aussi proche. Le chiffre ne dit pas encore pourquoi, mais il transforme « ça rame » en un fait qu'on peut comparer : avant, après, ailleurs.

Le ping vers Couffo répond en moins d'une milliseconde. Le réseau du bureau, câbles et switch compris, n'y est donc pour rien. Le problème est au-delà.

`mtr` combine `traceroute` et `ping` : il interroge chaque routeur du chemin plusieurs fois et fait la moyenne. On lit son rapport de haut en bas, en cherchant **la première ligne où le délai saute**. Ici, l'étape 1 (Couffo) est à 0,5 ms, l'étape 2 (le premier routeur du fournisseur d'accès) dépasse déjà 240 ms. Les étapes suivantes n'ajoutent presque rien. Tout le retard se prend donc entre Couffo et le fournisseur : sur la ligne du bureau.

Enfin, `curl -w` découpe le chargement d'une page. Avant même d'envoyer la requête, il faut une réponse DNS, puis l'ouverture de la connexion, puis la négociation TLS : à 250 ms l'aller-retour, plus d'une seconde s'est écoulée avant que le premier octet de la page n'arrive.

ii [Lire mtr sans se tromper] Un routeur au milieu du chemin qui affiche des pertes ou un délai énorme, alors que les suivants vont bien, n'est pas en cause. Les routeurs traitent les paquets qu'ils font suivre en priorité, et répondent aux sondes quand ils ont le temps, ou pas du tout. Seul compte ce qui se prolonge jusqu'à la dernière ligne. Une perte qui commence à l'étape 4 et se retrouve à toutes les étapes suivantes, elle, est bien réelle.

### Le même bureau, un jour normal

Pour savoir ce qui est anormal, il faut savoir à quoi ressemble la normale. Voici exactement les mêmes mesures, un matin où tout allait bien.

@labo bureau opt=calme vue=echelle node=codjo titre="Un matin sans histoire"
codjo: ping -c 4 www.reseau.fr => une vingtaine de millisecondes
codjo: mtr -r -c 5 -n www.reseau.fr => pas de saut : chaque étape ajoute quelques millisecondes
codjo: curl -so /dev/null -w 'DNS %{time_namelookup} s, connexion %{time_connect} s, premier octet %{time_starttransfer} s\n' https://www.reseau.fr/ => la page arrive en une fraction de seconde

Gardez ces chiffres dans un coin. Dans une vraie entreprise, on les note quelque part, ou mieux, un outil de supervision les mesure toutes les minutes et trace des courbes. Le jour où quelqu'un se plaint, on regarde la courbe et on sait depuis quand.

## Une file d'attente qui déborde

Ce lundi, la ligne n'est pas cassée : aucun paquet ne se perd. Mais quelque chose la remplit. Dès qu'on essaie d'envoyer par une ligne plus que ce qu'elle peut emporter, les paquets en trop font la queue dans la mémoire de l'équipement placé avant elle. Plus la file est longue, plus chaque paquet attend. Celui de Codjo n'a rien de spécial : il attend son tour, comme tout le monde.

@anim file

Le phénomène a un nom : le **bufferbloat**, littéralement la « mémoire tampon boursouflée ». Les fabricants de box et de modems ont longtemps mis des files d'attente très longues, pour ne jamais perdre de paquet. Mais TCP, qui cherche toujours à envoyer plus vite, ne ralentit qu'au moment où un paquet se perd. Avec une file immense, cette perte arrive très tard, et entre-temps la file reste pleine en permanence. Une seule machine qui envoie un gros fichier suffit alors à ajouter des centaines de millisecondes au trafic de tout le bureau.

Remarquez où la file se trouve : dans l'équipement de l'opérateur qui limite la ligne à 20 Mbit/s. C'est pour cela que le saut apparaît juste après Couffo dans `mtr`.

## Mesurer un débit

`ping` mesure le délai. Pour le débit, il faut envoyer beaucoup de données et chronométrer. Télécharger un gros fichier donne une idée, mais le résultat dépend aussi du serveur, du disque, du site. **iperf3** fait la mesure proprement : un serveur attend (`iperf3 -s`), un client lui envoie autant qu'il peut pendant dix secondes, et chacun compte ce qui est passé. Le serveur de www.reseau.fr fait tourner iperf3 en permanence, comme le font certains fournisseurs d'accès pour leurs clients.

@labo bureau vue=reseau node=codjo titre="iperf3, dans les deux sens"
codjo: iperf3 -c www.reseau.fr -t 5 => Codjo envoie : le sens montant
codjo: iperf3 -c www.reseau.fr -t 5 -R => le serveur envoie : le sens descendant
codjo: iperf3 -c www.reseau.fr -t 5 -u -b 5M => en UDP, à 5 Mbit/s
codjo: iperf3 -c www.reseau.fr -t 5 -u -b 30M => en UDP, plus que la ligne ne peut porter

Chaque ligne donne l'intervalle, ce qui a été transféré, et le débit. Attention aux unités, qui piègent tout le monde au moins une fois.

- **Transfer** est en octets, et iperf3 compte en base 1024 : `1.13 MBytes`, c'est 1,13 × 1 048 576 octets.
- **Bitrate** est en bits par seconde, en base 1000 : `9.49 Mbits/sec`, c'est 9 490 000 bits par seconde.
- Un octet fait 8 bits. Les fournisseurs d'accès annoncent toujours des bits (20 Mbit/s), les navigateurs et les logiciels de téléchargement affichent souvent des octets (2,4 Mo/s). C'est la même chose.

Le sens descendant donne presque 19 Mbit/s : la ligne de 20, moins la place des en-têtes Ethernet, IP et TCP. Le sens montant, lui, plafonne à la moitié. Quelqu'un d'autre envoie déjà, et TCP partage la ligne à peu près équitablement entre les connexions qui se la disputent. La colonne **Retr** compte les segments réémis : TCP les perd quand la file déborde, et c'est ainsi qu'il sait qu'il a atteint la limite.

À la fin, deux bilans : `sender`, ce que le client a confié à TCP, et `receiver`, ce qui est vraiment arrivé. C'est le second qui compte.

Les deux essais en UDP montrent une autre facette. À 5 Mbit/s, tout arrive. À 30 Mbit/s, plus d'un datagramme sur trois se perd : UDP n'a pas de contrôle de congestion, il envoie ce qu'on lui demande, et la ligne jette ce qu'elle ne peut pas porter. Pendant ce test, d'ailleurs, l'envoi qui occupait la ligne est presque étouffé : UDP ne laisse pas sa place.

!! [Une mesure qui dérange] Pendant dix secondes, un test iperf3 sature la ligne exprès. Tout le bureau en pâtit, et sur une ligne facturée au volume (en 4G, par exemple), il consomme vraiment des données. On ne lance pas un test de débit en pleine journée sur une ligne partagée sans prévenir, et jamais vers un serveur qu'on n'a pas le droit d'utiliser.

## Qui occupe la ligne ?

Le symptôme est clair : quelqu'un envoie beaucoup vers Internet. Couffo voit passer tout le trafic du bureau, c'est donc là qu'il faut regarder.

@labo bureau vue=reseau node=couffo titre="Les compteurs de Couffo"
couffo: ip -s link show eth1 => les compteurs de la carte qui donne sur la ligne
couffo: sleep 10 => on attend dix secondes…
couffo: ip -s link show eth1 => … et on recommence
couffo: iftop -t -s 5 -n -i eth1 => qui parle à qui, côté ligne
couffo: iftop -t -s 5 -n -i eth0 => et côté bureau
couffo: conntrack -L -p tcp => la table du NAT, connexion par connexion

Les compteurs de `ip -s link` ne font qu'augmenter depuis le démarrage. Un seul relevé ne dit rien, mais deux relevés à dix secondes d'écart donnent un débit : la différence de la ligne TX (bytes), multipliée par 8, divisée par 10. Faites le calcul, vous trouverez à peu près 19 Mbit/s qui sortent. La ligne est pleine dans le sens montant, presque vide dans l'autre. C'est exactement ce que font, en continu, les outils de supervision qui tracent des courbes de trafic.

`iftop` va plus loin : il écoute la carte comme tcpdump, mais au lieu d'afficher chaque paquet, il additionne par couple de machines et classe les couples du plus bavard au moins bavard. La flèche `=>` montre ce que la machine de gauche envoie, `<=` ce qu'elle reçoit.

Côté ligne, `eth1`, un seul couple occupe tout : 82.238.22.60, l'adresse publique du bureau, envoie près de 20 Mbit/s vers 203.0.113.30. Mais qui, dans le bureau ? Après le NAT, tous les postes portent la même adresse. Il faut écouter de l'autre côté de Couffo, sur `eth0`, où chaque poste a encore la sienne : **192.168.1.12**, le poste d'Akouvi.

`conntrack` confirme : une seule connexion TCP vers le port 443 de 203.0.113.30, partie de 192.168.1.12, et traduite par le NAT en 82.238.22.60.

ii [Sur un switch, on ne voit pas tout] Couffo voit tout parce qu'il est sur le chemin. Le poste de Codjo, lui, ne verrait rien du trafic d'Akouvi : un switch n'envoie à chaque port que ce qui lui est destiné. Pour observer le trafic des autres depuis une machine posée à côté, les switchs administrables proposent la **recopie de port** (*port mirroring*, ou *SPAN* chez Cisco) : tout ce qui passe par un port est recopié vers un autre, où l'on branche la machine d'écoute.

## Garder une trace

Les commandes précédentes répondent tout de suite, mais ne laissent rien derrière elles. Quand on veut étudier un problème à tête reposée, le montrer à un collègue ou le joindre à une demande de support, on **enregistre** la capture dans un fichier.

@labo bureau vue=coupe node=couffo titre="Une capture à emporter"
couffo: tcpdump -n -c 200 -i eth0 -w /root/bureau.pcap => 200 trames, écrites dans un fichier, rien à l'écran
couffo: ls -l /root/bureau.pcap => le fichier
couffo: file /root/bureau.pcap => son format
couffo: tcpdump -n -r /root/bureau.pcap -c 5 => le relire, avec l'heure de chaque trame
couffo: tcpdump -n -r /root/bureau.pcap not host 192.168.1.12 => tout ce qui ne concerne pas Akouvi : rien
couffo: wireshark /root/bureau.pcap => pour l'ouvrir dans le vrai Wireshark

Avec `-w`, tcpdump n'affiche plus les paquets : il les écrit tels quels, octet par octet, avec l'heure exacte de leur passage. Le fichier est au format **pcap**, celui que lisent tous les outils d'analyse. `tcpdump -r` le relit, en acceptant les mêmes filtres qu'en direct.

Dans le simulateur, `wireshark` remet le fichier à votre navigateur : c'est un vrai fichier pcap, que vous pouvez ouvrir dans **Wireshark** sur votre propre ordinateur. C'est la meilleure façon de découvrir l'outil, sur une capture dont vous connaissez déjà l'histoire.

Wireshark affiche les mêmes paquets que tcpdump, mais dans une fenêtre en trois parties : la liste des paquets, le détail de chaque en-tête champ par champ (comme la vue Trame de ce simulateur), et les octets bruts. Trois menus servent tout le temps :

- **Statistiques › Conversations** : le même classement qu'iftop, mais sur tout le fichier ;
- **Statistiques › Hiérarchie des protocoles** : quelle part du trafic est du DNS, du TLS, du HTTP… ;
- **Statistiques › Graphique d'E/S** : le débit au fil du temps, pour voir quand un problème commence.

Attention, Wireshark a deux sortes de filtres. Le **filtre de capture**, celui de tcpdump (`host 192.168.1.12 and port 443`), décide de ce qui est enregistré. Le **filtre d'affichage**, propre à Wireshark, a une autre syntaxe (`ip.addr == 192.168.1.12 && tcp.port == 443`) et ne fait que masquer des lignes d'un fichier déjà enregistré.

!! [Une capture contient des secrets] Un fichier pcap contient tout ce qui est passé : adresses, noms de sites, et en clair tout ce qui n'était pas chiffré (mots de passe de vieux protocoles, contenu de pages HTTP, courriers non chiffrés). On le traite comme un document confidentiel. Et on ne capture que sur un réseau dont on a la charge : écouter le trafic des autres sans autorisation est interdit presque partout.

## Du réseau au programme

On sait quelle machine envoie, et vers où. Il reste à savoir **quel programme**, et pourquoi. Direction le poste d'Akouvi.

@labo bureau vue=coupe node=akouvi titre="Sur le poste d'Akouvi"
akouvi: ss -tnp => la connexion vers 203.0.113.30, et le programme qui la tient
akouvi: ps aux => la ligne de commande complète de ce programme
akouvi: systemctl status sauvegarde-photos => c'est un service, lancé au démarrage
akouvi: journalctl -u sauvegarde-photos -n 6 => ce qu'il raconte dans le journal
akouvi: cat /etc/systemd/system/sauvegarde-photos.service => et comment il est réglé

`ss -tnp` montre la connexion et son programme : **rclone**, un outil qui synchronise des dossiers avec des stockages en ligne. La colonne **Send-Q** affiche plus d'un million d'octets : ce sont les données qu'rclone a déjà confiées à TCP et qui attendent de partir. Un tampon d'émission plein en permanence, c'est la signature d'un envoi limité par le réseau.

`ps aux` donne la ligne de commande, `systemctl status` montre un service lancé au démarrage du poste, à huit heures, et le journal raconte le reste. Toutes les minutes, rclone y écrit où il en est : un peu plus de 8 Gio envoyés sur 18, à 2,37 Mio/s. Multipliez par 8 : 19,9 Mbit/s, toute la ligne. En arrivant, Akouvi a vidé la carte mémoire de son appareil photo dans son dossier Photos : toute une campagne de photos de produits, 18 Gio. Le service s'est mis aussitôt à tout envoyer vers Dassa, le stockage en ligne du marché.

Rien n'est en panne et personne n'a mal fait. Le service fait exactement ce qu'on lui demande, à la vitesse maximale, parce que rien ne lui dit de faire autrement.

## Réparer sans priver personne

On pourrait arrêter le service. Les photos ne partiraient plus, et il faudrait penser à le relancer le soir. Mieux vaut le **plafonner**. rclone a une option pour cela, `--bwlimit`, que le fichier d'unité n'utilise pas.

@labo bureau vue=reseau node=akouvi titre="Plafonner rclone"
akouvi: sudo sed -i 's/--transfers 4/--transfers 4 --bwlimit 1M/' /etc/systemd/system/sauvegarde-photos.service => on ajoute le plafond à la ligne ExecStart
akouvi: sudo systemctl restart sauvegarde-photos => systemd prévient : il a toujours l'ancienne version en mémoire
akouvi: sudo systemctl daemon-reload => on lui fait relire les fichiers d'unité
akouvi: sudo systemctl restart sauvegarde-photos => cette fois, avec --bwlimit
akouvi: ps aux => la nouvelle ligne de commande
codjo: ping -c 4 www.reseau.fr => et chez Codjo ?
codjo: iperf3 -c www.reseau.fr -t 5 => la part qui reste aux autres

Le premier `restart` est un piège classique. systemd lit les fichiers d'unité une fois pour toutes et garde le résultat en mémoire. Modifier le fichier ne suffit pas : sans `daemon-reload`, il relance l'ancienne version, et vous cherchez pendant une heure pourquoi votre changement « ne marche pas ». Il a heureusement la politesse de le dire.

Encore un piège d'unités : pour rclone, `--bwlimit 1M` veut dire **1 Mio par seconde**, des octets donc, soit environ 8,4 Mbit/s. Ceux qui écrivent `--bwlimit 20M` en pensant à leurs 20 Mbit/s autorisent en réalité 168 Mbit/s, autant dire aucune limite.

Le ping de Codjo retombe à une vingtaine de millisecondes. La ligne n'est plus jamais pleine, la file d'attente se vide, et les photos continuent de partir à un peu moins de la moitié de la vitesse. Elles mettront deux heures de plus. Personne ne s'en apercevra.

Le test iperf3 de Codjo, lui, fait remonter le délai pendant qu'il tourne : pendant cinq secondes, c'est lui qui remplit la ligne. Une mesure de débit sature forcément ce qu'elle mesure.

### Donner la priorité : la qualité de service

Plafonner rclone partage la ligne plus équitablement. On peut aller plus loin et dire que certains paquets passent **avant** les autres : c'est la **qualité de service**, ou **QoS**. Un appel vocal supporte mal 200 ms d'attente, alors qu'une sauvegarde qui arrive deux secondes plus tard ne gêne personne.

La QoS se fait en deux temps. D'abord **classer** : reconnaître les paquets de la voix, de la visio ou de la caisse, d'après leurs ports, leurs adresses, ou le champ **DSCP** de l'en-tête IP, que vous avez croisé dans la séance [Le routage](#/livre/routage). Une valeur de DSCP, 46 (dite EF), signale par convention la voix. Ensuite **servir** : le routeur tient plusieurs files d'attente et vide la plus prioritaire en premier, en gardant une part pour les autres, pour qu'aucune ne meure de faim. Le Wi-Fi fait la même chose avec quatre catégories de trafic (WMM).

Une limite à connaître : la QoS n'agit que là où vous tenez la file d'attente, c'est-à-dire sur votre réseau, votre routeur, et les liens d'entreprise que vous louez. Sur Internet, les opérateurs ignorent le plus souvent les marques DSCP, ou les effacent. Et sur une petite ligne, un partage équitable comme fq_codel ou CAKE suffit souvent : il garde les files courtes, et la voix, qui envoie peu, passe naturellement devant.

ee [Ce qui a changé depuis 2013] Le mot bufferbloat date de 2010 ; en 2013, le problème était partout et sa solution commençait à peine à sortir des laboratoires. Les algorithmes de file d'attente CoDel puis fq_codel (2012-2014), et plus tard CAKE (intégré à Linux en 2018), gardent les files courtes et donnent sa chance à chaque conversation. fq_codel est la file par défaut de la plupart des distributions Linux, ce qu'affiche `ip link` (`qdisc fq_codel`), et les box récentes ont souvent une option « QoS » ou « SQM » qui fait la même chose. Du côté des outils, Wireshark est passé au format pcapng (plusieurs cartes et des commentaires dans un même fichier), et la supervision s'est généralisée : des collecteurs de flux (NetFlow, sFlow, IPFIX) aux tableaux de bord comme Grafana, en passant par les sondes eBPF qui observent le noyau sans le ralentir.

cc [Aller plus loin] Plutôt que de régler chaque programme, on peut régler le routeur une fois pour toutes. L'astuce : faire en sorte que la file se forme chez soi, là où on la maîtrise, en bridant légèrement la sortie de Couffo sous le débit de la ligne, avec un algorithme qui partage équitablement entre les postes : `tc qdisc replace dev eth1 root cake bandwidth 19mbit`. C'est ce que fait l'option SQM d'OpenWrt. rclone, de son côté, accepte un emploi du temps : `--bwlimit "08:00,1M 19:00,off"` le bride aux heures de bureau et le libère le soir. Enfin, `iperf3 -c … -P 4` lance quatre connexions en parallèle, ce qui aide à remplir une ligne très rapide ou très lointaine, où une seule connexion TCP n'y arrive pas toujours.

## À vous de jouer

Le TP reprend l'enquête depuis le début, au même lundi matin : chiffrer le symptôme, localiser le retard, mesurer, trouver la machine, puis le programme, et corriger sans rien casser.

@tp observer

## Ce qu'il faut retenir

- Le délai (ping, en millisecondes) et le débit (iperf3, en bits par seconde) sont deux mesures différentes. Une page Web souffre surtout du délai, un téléchargement surtout du débit.
- Dans `mtr`, on cherche la première étape où le délai saute et ne redescend plus. Un routeur isolé qui répond mal n'est pas en cause.
- Une ligne saturée remplit sa file d'attente, et tout le monde attend derrière : c'est le bufferbloat. Rien n'est cassé, mais tout est lent.
- iperf3 compte les octets en base 1024 et les débits en base 1000 ; un octet vaut 8 bits. Le bilan `receiver` est celui qui compte.
- Deux relevés de `ip -s link` donnent un débit ; `iftop` dit quel couple de machines l'occupe. Derrière un NAT, on écoute côté réseau local.
- `tcpdump -w` enregistre une capture au format pcap, `tcpdump -r` la relit, Wireshark l'analyse. Une capture contient des données sensibles.
- Du paquet au programme : `ss -tnp`, `ps`, `systemctl status`, `journalctl -u`. Après avoir modifié un fichier d'unité, `systemctl daemon-reload`.

## Projet

@quiz
? Le ping de Codjo vers le routeur du bureau donne 0,5 ms, celui vers www.reseau.fr 260 ms. Que peut-on en conclure ?
- Le serveur www.reseau.fr est surchargé
+ Le retard se prend au-delà du réseau local
- Le switch du bureau est défectueux
= Le réseau local, câbles et switch compris, est rapide. Le retard apparaît plus loin : mtr dira à quelle étape exactement.
? Dans un rapport de mtr, l'étape 3 affiche 40 % de pertes, mais les étapes 4, 5 et 6 (la destination) n'en ont aucune. Que faut-il en penser ?
- Le chemin perd 40 % des paquets
+ Le routeur de l'étape 3 répond mal aux sondes, mais fait suivre le trafic normalement
- La destination ment sur ses pertes
= Les routeurs font passer le trafic en priorité et répondent aux sondes quand ils ont le temps. Une perte qui ne se prolonge pas jusqu'à la destination ne concerne pas le trafic qui traverse.
? iperf3 affiche « 2.38 MBytes » transférés en une seconde. Quel débit cela fait-il, à peu près ?
- 2,38 Mbit/s
+ Environ 20 Mbit/s
- Environ 2 380 Mbit/s
= 2,38 Mio = 2,38 × 1 048 576 octets, soit environ 2,5 millions d'octets. Multipliés par 8 bits : environ 20 millions de bits, en une seconde.
? Sur le routeur, iftop côté Internet (eth1) ne montre qu'une adresse pour tout le bureau. Pourquoi ?
+ Le NAT a remplacé l'adresse de chaque poste par l'adresse publique du bureau
- iftop n'affiche qu'une ligne par carte
- Un seul poste du bureau utilise Internet
= Après le NAT, tous les paquets sortent avec l'adresse publique. Pour savoir quel poste parle, il faut écouter la carte côté bureau, ou lire la table conntrack.
? Un collègue modifie la ligne ExecStart d'un service, fait systemctl restart, et rien ne change. Que lui manque-t-il ?
- Un redémarrage de la machine
+ systemctl daemon-reload, pour que systemd relise le fichier
- systemctl enable, pour activer la nouvelle ligne
= systemd garde en mémoire la version du fichier qu'il a lue. Sans daemon-reload, restart relance l'ancienne commande (et systemctl status le signale).
? Pourquoi un seul gros envoi suffit-il à rendre lente la navigation de tout un bureau, même si personne d'autre n'envoie de gros fichiers ?
- Parce que TCP donne la priorité aux gros fichiers
+ Parce que la file d'attente de la ligne reste pleine, et que chaque petit paquet doit y attendre son tour
- Parce que le gros envoi provoque des erreurs sur le câble
= Les petits paquets (requêtes DNS, ouvertures de connexion, accusés de réception) passent par la même file que les gros. Quand elle est pleine, chacun y perd des centaines de millisecondes, et une page qui demande des dizaines d'allers-retours devient très lente.

@projet titre="Le bureau qui rame" questions=6 tp=observer

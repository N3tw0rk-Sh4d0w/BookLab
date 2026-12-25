# Le cloud, l'essentiel

résumé: Avant d'entrer dans le réseau d'un cloud, il faut savoir ce qu'on loue. Cette séance pose les bases : les cinq traits qui font un cloud, ce qu'on achète vraiment avec IaaS, PaaS, SaaS et le serverless, la frontière des responsabilités, les régions et ce que la distance coûte à vos utilisateurs, où qu'ils soient, la facture et ses pièges, puis les façons de relier une entreprise à son cloud. Vous mesurez cinq hébergements depuis la boutique de Dossou, et vous rejoignez le réseau privé d'un cloud par un tunnel.

La boutique de Dossou vend des pièces détachées de motos à Cotonou, et depuis deux ans, elle vend aussi en ligne. Le site tourne sur un vieux PC posé sous le comptoir. Il a tenu, avec quelques frayeurs : une coupure de courant un samedi matin, un disque qui a commencé à faire du bruit, et une soirée de promotion où le site a mis trente secondes à afficher chaque page.

Son neveu lui répète qu'il faut « passer au cloud ». Le comptable a entendu que « le cloud, c'est cher ». Un client informaticien lui a dit en riant que « le cloud, c'est juste l'ordinateur de quelqu'un d'autre ».

Les trois ont un peu raison. Cette séance démêle tout ça, sans jargon inutile, pour que vous puissiez conseiller Dossou, ou vous-même, avec des arguments plutôt qu'avec des slogans. La séance suivante, [Le réseau dans le cloud](#/livre/cloud), entrera ensuite dans les détails du réseau : VPC, sous-réseaux, groupes de sécurité, répartiteur de charge.

!! [Avant de commencer] Vous aurez besoin de la poignée de main TCP ([Ports, UDP et TCP](#/livre/couche4)) et de celle de TLS ([TLS et les certificats](#/livre/tls)), de la traduction d'adresses ([NAT, CGNAT et ouverture de ports](#/livre/nat)) et du tunnel WireGuard ([Les VPN](#/livre/vpn)). Les conteneurs de la séance précédente ([Les réseaux des conteneurs](#/livre/conteneurs)) reviendront au passage.

## L'ordinateur de quelqu'un d'autre ?

La blague du client est juste sur un point : un cloud, ce sont des ordinateurs bien réels, dans des bâtiments bien réels, branchés sur le courant et sur des câbles. Rien ne flotte dans le ciel. Mais louer une machine chez un hébergeur existe depuis les débuts du Web, et personne n'appelait ça du cloud. Ce qui a changé, c'est la **façon** de louer.

En 2011, l'institut de normalisation américain, le NIST, a proposé une définition qui sert encore de référence. Un service mérite le nom de cloud quand il a ces cinq traits :

1. **Vous vous servez vous-même, à la demande.** Une machine, un disque ou une base de données se créent en quelques secondes, depuis un site Web ou une commande, sans appeler personne ni signer de bon de commande.
2. **Tout passe par le réseau.** Vous gérez vos ressources et vous les utilisez à distance, avec des outils standards : un navigateur, un terminal, une API en HTTPS.
3. **Les ressources sont mutualisées.** Les mêmes serveurs physiques font tourner les machines de centaines de clients, isolées les unes des autres. Vous ne savez pas, et vous n'avez pas besoin de savoir, sur quel serveur précis tourne la vôtre.
4. **Ça grandit et ça rétrécit vite.** Dix machines de plus pour la soirée de promotion, puis retour à deux le lendemain. Vu du client, la capacité paraît sans limite.
5. **Tout est mesuré.** Chaque heure de calcul, chaque gigaoctet stocké, chaque gigaoctet qui sort est compté, et c'est ce qui est facturé. On paie ce qu'on consomme, comme l'eau ou l'électricité.

Le vieux PC de Dossou n'en coche aucun. Un serveur loué au mois chez un hébergeur classique en coche deux ou trois. Un vrai cloud les coche tous les cinq, et c'est le quatrième, l'élasticité, qui aurait sauvé la soirée de promotion.

### Ce qu'il y a sous le capot

Dans un centre de données de cloud, des milliers de serveurs physiques sont rangés dans des armoires, reliés par un réseau très rapide et très redondant. Sur chaque serveur tourne un **hyperviseur**, souvent KVM sous Linux. C'est lui qui découpe la machine physique en machines virtuelles, chacune avec ses processeurs, sa mémoire et ses cartes réseau virtuelles.

Les disques sont rarement dans le serveur lui-même. Ils sont sur des baies de stockage, et le disque de votre machine virtuelle voyage par le réseau. C'est pour cela qu'on peut arrêter une machine, la relancer sur un autre serveur physique, et retrouver ses fichiers intacts.

Par-dessus le tout, un logiciel d'orchestration reçoit les demandes des clients (« crée-moi une machine de 4 Go dans telle zone »), choisit un serveur qui a de la place, y lance la machine, branche ses cartes sur le bon réseau virtuel, et facture. OpenStack, que vous manipulerez dans la séance suivante, est un de ces logiciels, en libre. Les grands fournisseurs ont les leurs.

Les conteneurs de la séance précédente ont trouvé leur place dans ce paysage : beaucoup de services de cloud lancent vos conteneurs pour vous, sur des machines virtuelles qu'ils gèrent eux-mêmes.

## Ce qu'on loue vraiment

« Être dans le cloud » ne veut rien dire tant qu'on n'a pas précisé ce qu'on loue. On distingue d'habitude trois grands niveaux de service, plus un quatrième, plus récent. La différence entre eux tient en une question : **qu'est-ce qui reste à votre charge ?**

Prenez une comparaison qui parle à un vendeur de pièces de moto. Pour aller de Cotonou à Porto-Novo, vous pouvez acheter une moto, en louer une, prendre un taxi-moto, ou confier votre colis à un service de livraison.

- Acheter la moto, c'est le serveur sous le comptoir : tout est à vous, l'achat, l'entretien, l'essence, les pannes.
- **Louer une moto, c'est l'IaaS** (*Infrastructure as a Service*). Le loueur fournit l'engin en état de marche. Vous conduisez, vous choisissez la route, vous faites le plein, et si vous tombez, c'est votre affaire. Dans le cloud : on vous loue des machines virtuelles, des disques et un réseau. Le système d'exploitation, les mises à jour, le pare-feu de la machine et l'application sont à vous.
- **Prendre un taxi-moto, c'est le PaaS** (*Platform as a Service*). Vous dites où vous allez, le conducteur s'occupe du reste. Dans le cloud : vous déposez votre code ou votre conteneur, et la plateforme le fait tourner, gère les machines, les mises à jour du système, le passage à l'échelle. Vous ne voyez plus de serveur, seulement votre application.
- **Confier le colis à un livreur, c'est le SaaS** (*Software as a Service*). Vous ne vous déplacez pas du tout, vous utilisez un service fini. Dans le cloud : une messagerie, une suite bureautique, un logiciel de comptabilité ou de caisse, utilisés dans le navigateur. Vous ne gérez ni machine ni code, seulement vos comptes et vos données.

Le quatrième niveau s'appelle **serverless**, ou FaaS (*Function as a Service*). Vous écrivez une simple fonction, par exemple « quand une commande arrive, envoie un SMS au livreur », et le fournisseur la lance seulement quand l'événement se produit. Pas de commande, pas de machine allumée, pas de facture. Mille commandes d'un coup, mille exécutions en parallèle. Le nom est trompeur : il y a bien des serveurs, mais vous ne les voyez jamais. Le revers, c'est le **démarrage à froid** : une fonction qui n'a pas servi depuis un moment met un peu plus de temps à répondre la première fois.

Ces étiquettes ne sont pas des cases étanches. Une base de données « gérée », que le fournisseur installe, sauvegarde et met à jour pour vous, est quelque part entre l'IaaS et le PaaS. Un service Kubernetes géré aussi. Retenez surtout la question à poser devant chaque offre : qu'est-ce que je gère encore moi-même ?

## Qui répond de quoi

Cette question a un nom chez tous les fournisseurs : le **modèle de responsabilité partagée**. Le fournisseur répond de ce qu'il gère, vous répondez du reste. Le tableau montre où passe la frontière.

| Qui s'en occupe ? | Serveur chez vous | IaaS | PaaS | SaaS |
|---|---|---|---|---|
| Bâtiment, courant, climatisation | vous | fournisseur | fournisseur | fournisseur |
| Serveurs physiques, réseau physique | vous | fournisseur | fournisseur | fournisseur |
| Virtualisation | vous | fournisseur | fournisseur | fournisseur |
| Système d'exploitation, mises à jour | vous | **vous** | fournisseur | fournisseur |
| Réseau virtuel, pare-feu des machines | vous | **vous** | partagé | fournisseur |
| Application, son code, ses réglages | vous | **vous** | **vous** | fournisseur |
| Données | vous | **vous** | **vous** | **vous** |
| Comptes, mots de passe, droits d'accès | vous | **vous** | **vous** | **vous** |

Regardez les deux dernières lignes : elles ne changent jamais de colonne. Quel que soit le service, **vos données et vos accès restent votre affaire**. Si le mot de passe du compte d'administration fuit, si un employé parti garde ses accès, si quelqu'un efface une base sans sauvegarde, le fournisseur n'y peut rien et n'y est pour rien.

La plupart des incidents de sécurité dans le cloud ne viennent d'ailleurs pas d'une faille chez le fournisseur. Ils viennent d'un stockage de fichiers laissé ouvert à tout Internet, d'une clé d'accès oubliée dans du code publié, ou d'un compte sans double authentification. Les erreurs de réglage, pas les attaques savantes.

Pour Dossou, cela donne une liste très concrète, quel que soit son choix :

- activer la double authentification sur le compte du fournisseur, et ne pas utiliser le compte principal au quotidien ;
- donner à chacun des comptes nominatifs, avec seulement les droits nécessaires, et les fermer quand quelqu'un part ;
- garder des sauvegardes, dont une au moins **hors** de ce fournisseur : on ne met pas sa seule copie dans la maison qui peut brûler ;
- savoir où sont ses données, et qui peut les lire.

## Public, privé, hybride

Le cloud de Dossou sera sans doute **public** : un fournisseur loue ses ressources à n'importe quel client, qui les partage sans le savoir avec des milliers d'autres. C'est le cas le plus courant.

Une grande organisation peut aussi monter son propre cloud **privé** : mêmes principes (libre-service, API, élasticité, mesure), mais sur ses propres serveurs, pour ses seuls services. Une banque, un ministère, une université le font avec OpenStack ou Proxmox, par exemple. On garde la main sur tout, mais on garde aussi les factures d'électricité et l'équipe qui va avec.

Entre les deux, beaucoup d'entreprises sont **hybrides** : une partie chez elles, une partie dans un cloud public, reliées par le réseau. La caisse et les imprimantes restent au magasin, le site Web part dans le cloud. Et certaines sont **multicloud** : plusieurs fournisseurs à la fois, par prudence, pour le prix, ou parce que chaque service a été choisi séparément.

Une précaution vaut pour tous ces cas : pensez dès le départ à la sortie. Un service très spécifique à un fournisseur, avec ses outils maison, peut être très pratique, mais il rend le déménagement coûteux. C'est ce qu'on appelle l'**enfermement** chez un fournisseur. Les briques standards (machines Linux, conteneurs, bases de données libres) se déplacent beaucoup plus facilement.

### Où vont les données ?

Un cloud public a des centres de données dans certains pays et pas dans d'autres. Vos données sont donc stockées quelque part, et ce quelque part a des lois.

Chaque pays a ses règles. Dans l'Union européenne, le **RGPD** encadre les données personnelles et leur transfert hors de l'Union. Au Bénin, c'est le **Code du numérique**, sous le contrôle de l'**APDP**, l'Autorité de protection des données à caractère personnel. La plupart des pays ont aujourd'hui une loi comparable, avec son autorité de contrôle. Le fichier des clients de Dossou, avec noms, téléphones et adresses de livraison, est exactement ce genre de données. Avant de l'envoyer dans un centre de données à l'étranger, il faut savoir ce que la loi de son pays demande, et pouvoir le montrer. La santé, la banque et les administrations ont souvent des obligations plus strictes encore.

On parle de **souveraineté** des données quand on veut qu'elles restent sous le droit, et parfois sur le sol, d'un pays donné. C'est une des raisons pour lesquelles des centres de données et des clouds nationaux se développent un peu partout, en Europe comme en Afrique ou en Asie.

## Régions et zones : la géographie compte

Chaque grand fournisseur découpe le monde en **régions** : une région, c'est un ensemble de centres de données dans une même zone géographique, par exemple autour de Paris, de Johannesburg ou de la Virginie. Dans chaque région, il y a plusieurs **zones de disponibilité** : des centres de données séparés de quelques kilomètres, avec leur propre alimentation et leur propre réseau, pour qu'un incendie ou une inondation n'en frappe qu'un. La séance suivante vous fera perdre une zone, volontairement.

Quand on crée une machine, on choisit sa région. Ce choix a trois conséquences : la loi qui s'applique (on vient de le voir), le prix (il varie d'une région à l'autre), et surtout la **distance** entre vos utilisateurs et vos machines.

Les grands fournisseurs ont chacun plusieurs dizaines de régions, très inégalement réparties : beaucoup en Amérique du Nord, en Europe et en Asie, bien moins en Afrique, au Moyen-Orient ou en Amérique du Sud. Des hébergeurs nationaux et des clouds régionaux complètent la carte presque partout, et elle change vite. Le jour où vous choisissez, regardez la liste à jour. Et surtout, mesurez.

### Mesurer plutôt que regarder la carte

Sur une carte, la région la plus proche paraît évidente. Mais les paquets ne volent pas en ligne droite : ils suivent les câbles et les accords entre opérateurs. Depuis Lyon, une région à Paris ou à Francfort répond en une dizaine de millisecondes, et le choix est vite fait. Depuis une ville moins bien reliée, le trafic fait parfois de longs détours, et la région « voisine » n'est pas forcément la plus rapide.

La boutique de Dossou en donne un bon exemple. Sur une carte, Johannesburg paraît plus proche de Cotonou que Paris, et bien plus proche que la Virginie, sur la côte est des États-Unis. Mais une bonne partie du trafic d'Afrique de l'Ouest remonte encore par les câbles sous-marins jusqu'en Europe, au Portugal ou en France, avant de repartir ailleurs.

Le réseau simulé de cette séance reproduit cette situation avec des ordres de grandeur réalistes. Remplacez Cotonou par votre ville et les destinations par celles qui vous concernent : la méthode est la même. Depuis la boutique de Dossou, à Cotonou, cinq destinations : un hébergeur local, un point de présence de CDN à Lagos, et trois régions d'un même fournisseur de cloud, à Paris, Johannesburg et en Virginie. Tage, le routeur, représente l'arrivée des câbles à Lisbonne.

@labo regions vue=reseau node=dossou titre="Cinq hébergements, cinq distances"
dossou: ping -c 3 cotonou.hebergeur.example => un hébergeur de la ville
dossou: ping -c 3 lagos.cdn.example => la grande ville voisine
dossou: ping -c 3 paris.nuage.example => au bout des câbles sous-marins
dossou: ping -c 3 virginie.nuage.example => de l'autre côté de l'Atlantique
dossou: ping -c 3 johannesburg.nuage.example => sur le même continent, et pourtant
dossou: mtr -r -c 3 johannesburg.nuage.example => où passe le chemin

Notez les moyennes : environ 17 ms pour Cotonou, 27 ms pour Lagos, 100 ms pour Paris, 160 ms pour la Virginie, et 240 ms pour Johannesburg. `mtr` donne l'explication : au saut 4, Tage, à Lisbonne, on a déjà dépensé près de 80 ms. Le paquet pour l'Afrique du Sud est d'abord monté en Europe.

Ces chiffres ne sont pas une vérité universelle. Des câbles longent toute la côte africaine, de l'Europe jusqu'au Cap, et certains opérateurs les utilisent pour aller directement vers le sud. Chez eux, Johannesburg peut tomber bien en dessous des 240 ms. Tout dépend des accords entre opérateurs, qui changent. Le même phénomène existe partout : deux pays voisins dont les opérateurs ne s'échangent pas directement leur trafic se parlent parfois à travers un troisième. La seule mesure qui compte, c'est celle que vous faites depuis le réseau de vos vrais utilisateurs, avec leur opérateur, aujourd'hui.

### Pourquoi 100 ms de plus, ça se sent

Cent millisecondes, c'est un dixième de seconde. Pour un seul échange, personne ne le remarque. Mais une page Web demande plusieurs allers-retours avant d'afficher quoi que ce soit : la question DNS, la poignée de main TCP, celle de TLS, puis la requête elle-même. La séance [Mobiles et satellites](#/livre/mobile) chronométrera ce phénomène avec une liaison satellite, où il devient spectaculaire. Une vraie page charge ensuite des dizaines de fichiers.

Cinq allers-retours à 240 ms, c'est plus d'une seconde d'attente avant le premier pixel. À 27 ms, c'est à peine plus d'un dixième. C'est là qu'interviennent les **CDN** : des réseaux de serveurs de cache répartis dans le monde, qui gardent une copie des fichiers d'un site au plus près des visiteurs. La boutique peut vivre à Paris, et ses photos de pièces détachées être servies depuis Lagos.

@labo regions vue=reseau node=dossou titre="La même page, de près et de loin"
dossou: curl -s -o /dev/null -w '%{time_connect} %{time_total}\n' http://lagos.cdn.example/ => la copie du CDN, à Lagos
dossou: curl -s -o /dev/null -w '%{time_connect} %{time_total}\n' http://lagos.cdn.example/ => une seconde fois : le nom est déjà connu
dossou: curl -s -o /dev/null -w '%{time_connect} %{time_total}\n' http://paris.nuage.example/ => l'original, à Paris
dossou: curl -s -o /dev/null -w '%{time_connect} %{time_total}\n' http://paris.nuage.example/ => une seconde fois

Le premier nombre est le moment où la connexion TCP est établie, le second celui où la page est entièrement arrivée, tous deux comptés depuis le lancement de la commande. Le premier essai de chaque destination inclut la recherche DNS, d'où un temps plus long. Au second, l'écart entre les deux nombres donne l'aller-retour de la requête HTTP : trois centièmes de seconde depuis Lagos, un dixième depuis Paris. Sur une page de cinquante fichiers, l'écart se compte en secondes.

Un CDN ne règle pas tout. Il sert très bien ce qui ne change pas souvent : images, feuilles de style, scripts, vidéos. Le panier d'un client, le stock en temps réel ou le paiement doivent encore aller jusqu'au serveur d'origine. C'est pour cela que le choix de la région reste important, même avec un CDN.

## La facture, et ses pièges

« Le cloud, c'est cher », disait le comptable. « Le cloud, c'est moins cher », dit le neveu. Les deux peuvent être vrais, selon la façon dont on l'utilise.

Le principe est le **paiement à l'usage**. Une machine virtuelle se paie à l'heure, souvent à la seconde. Un disque se paie au gigaoctet par mois, qu'il soit plein ou vide. Une adresse IPv4 publique se paie aussi, de plus en plus, parce que les adresses IPv4 sont devenues rares. Les services gérés ont leur propre tarif, et le serverless se paie à l'exécution.

Trois façons d'acheter le calcul coexistent souvent :

- **À la demande** : on allume, on éteint, on paie le temps passé. Le plus souple et le plus cher à l'heure.
- **Avec engagement** : on promet d'utiliser une certaine quantité pendant un ou trois ans, en échange d'une forte remise. Intéressant pour ce qui tourne en permanence, comme le site de Dossou.
- **Les surplus** (*spot*, *preemptible*) : les machines inutilisées du fournisseur, à prix cassé, mais qu'il peut reprendre avec un très court préavis. Parfait pour des calculs qu'on peut interrompre, inutilisable pour un site marchand.

### Le piège de la sortie

Le poste que les débutants oublient presque toujours, c'est le **trafic sortant**. Chez la plupart des grands fournisseurs, faire entrer des données dans le cloud est gratuit, mais chaque gigaoctet qui en sort vers Internet est facturé, souvent entre 5 et 12 centimes de dollar le gigaoctet, après une petite franchise mensuelle. Le trafic entre deux régions, ou parfois entre deux zones, se paie aussi.

Faites le calcul pour la boutique. Une page produit avec ses photos pèse 2 Mo. Le site sert 30 000 pages par jour pendant les promotions. Cela fait 60 Go par jour, environ 1,8 To par mois. À 9 centimes le gigaoctet, c'est autour de 160 dollars par mois rien que pour la sortie, peut-être plus que les machines elles-mêmes. Avec un CDN, une grande partie de ces gigaoctets est servie depuis le cache, à un tarif souvent plus bas, et une grande partie ne sort même plus de la région d'origine.

Ce poste de la facture a aussi un effet moins visible : il rend le départ coûteux. Récupérer des téraoctets de données pour changer de fournisseur coûtait autrefois très cher. Depuis 2024, poussés notamment par la réglementation européenne, les plus grands fournisseurs ne facturent plus cette sortie à un client qui part définitivement, à condition d'en faire la demande. La sortie au quotidien, elle, reste payante.

### Trois réflexes contre les mauvaises surprises

1. **Une alerte de budget** dès le premier jour : un courriel quand la dépense du mois dépasse un seuil. Tous les fournisseurs le proposent, peu de débutants l'activent.
2. **Éteindre ce qui ne sert pas** : les machines de test oubliées, les disques détachés, les adresses publiques réservées et inutilisées continuent de coûter.
3. **Comparer sur une année**, pas sur un mois. Un serveur qui tourne en permanence, avec une charge régulière, revient souvent moins cher chez un hébergeur classique, ou même chez soi. Le cloud est imbattable quand la charge varie beaucoup, quand on démarre sans savoir combien de clients viendront, ou quand on n'a personne pour s'occuper des machines.

## Relier l'entreprise à son cloud

Dossou ne va pas tout mettre dans le cloud. La caisse, l'imprimante des bons de livraison et le petit serveur de fichiers restent à la boutique. Mais le site, dans le cloud, doit lire le stock, et la caisse doit savoir ce qui a été vendu en ligne. Il faut donc relier les deux mondes. Trois façons existent, de la plus simple à la plus lourde.

**Par Internet, en HTTPS.** Le site expose une API, la boutique l'appelle, tout est chiffré par TLS. C'est la solution la plus courante, et souvent la bonne. Mais il faut exposer l'API sur Internet, et donc la protéger sérieusement.

**Par un tunnel VPN.** Le réseau de la boutique et le réseau privé du cloud se rejoignent par un tunnel chiffré, IPsec ou WireGuard, qui passe par Internet. Les machines du cloud n'ont plus besoin d'adresse publique : elles restent dans leur plage privée, et on y accède par le tunnel comme si elles étaient au fond du magasin. Tous les fournisseurs proposent une passerelle VPN gérée. On peut aussi monter la sienne, sur une petite machine Linux, comme dans le TP.

**Par une interconnexion dédiée.** Une vraie liaison privée, louée à un opérateur, entre l'entreprise et un point de présence du fournisseur. Le trafic ne passe plus du tout par Internet : la latence est stable, le débit garanti, et le trafic sortant souvent moins cher. Chaque grand fournisseur a son offre, sous un nom commercial différent. Selon l'endroit où l'on est, le point de présence le plus proche est dans un centre de données de la même ville, ou à des centaines de kilomètres, et il faut alors louer la liaison jusque-là. C'est une affaire de banques, de grandes entreprises et d'opérateurs, rarement d'une boutique.

Dans les trois cas, une règle vaut de l'or : **les plages d'adresses ne doivent pas se chevaucher**. Si la boutique utilise 10.40.0.0/24 et que le réseau privé du cloud aussi, le tunnel ne saura pas de quel côté envoyer les paquets. Choisissez vos plages pour le cloud comme vous les choisiriez pour une nouvelle agence.

Dans le réseau simulé, la région de Paris héberge le réseau privé de Dossou. La passerelle du VPC attend un tunnel WireGuard. Derrière elle, app-1 garde le stock, avec une seule adresse : 10.40.0.20, une adresse privée.

@labo regions vue=reseau node=dossou titre="Un réseau privé, au bout du monde"
dossou: ping -c 1 -W 2 10.40.0.20 => une adresse privée, depuis Internet
paris: cat /etc/wireguard/wg0.conf => la passerelle attend un seul pair
paris: wg show => le tunnel est prêt, personne n'a encore appelé
dossou: cat /etc/wireguard/passerelle.pub => la clé publique de la passerelle, déjà sur le portable

Le ping échoue, et c'est voulu : la réponse « Destination Net Unreachable » vient du cœur d'Internet, qui ne sait pas où se trouve 10.40.0.0/24. Aucune machine sur Internet ne peut joindre app-1. Côté passerelle, la configuration ne connaît du portable de Dossou que sa clé publique et l'adresse qu'il aura dans le tunnel. Elle ne sait pas d'où il appellera : c'est la première poignée de main qui le lui apprendra, à travers la box de la boutique.

## Quand le cloud n'est pas la réponse

Le cloud est un outil, pas une destination. Quelques situations où il faut y regarder à deux fois :

- **La connexion est fragile.** Si toute l'activité dépend d'un service dans le cloud, une coupure d'Internet arrête tout. Des câbles sous-marins sont endommagés plusieurs fois par an quelque part dans le monde. En 2024, par exemple, des câbles ont été coupés en mer Rouge en février, puis au large de la Côte d'Ivoire en mars ; pendant des heures, parfois des jours, l'Internet de plusieurs pays a été très ralenti ou coupé. Un engin de chantier qui arrache une fibre dans la rue fait le même effet, à l'échelle d'un quartier. Une boutique qui garde une caisse capable de travailler hors ligne, et deux accès à Internet chez deux opérateurs différents, traverse ce genre de journée bien mieux.
- **La charge est stable et prévisible.** Un serveur qui tourne jour et nuit à la même cadence est souvent moins cher acheté ou loué au mois.
- **Les données ne doivent pas sortir.** La loi, un contrat ou la prudence peuvent imposer de garder certaines données dans le pays, ou dans les murs.
- **La latence compte plus que tout.** Une machine qui pilote un équipement industriel, ou un service temps réel pour des utilisateurs tous situés dans la même ville, gagne à être tout près d'eux.

Et à l'inverse, le cloud brille quand on démarre sans savoir combien de clients viendront, quand la charge fait des pics, quand on veut des copies dans plusieurs pays, ou simplement quand personne dans l'entreprise n'a envie de se réveiller la nuit parce qu'un disque a lâché.

Pour Dossou, la réponse la plus raisonnable est probablement hybride : le site et ses photos dans le cloud, derrière un CDN, dans la région que les mesures désignent ; la caisse et le stock de référence à la boutique, capables de tenir une journée sans Internet ; et un tunnel entre les deux.

## Travaux pratiques

Dans le TP, vous mesurez les cinq hébergements depuis la boutique, vous trouvez où se perd le temps vers Johannesburg, vous chronométrez la page servie par le CDN et par l'original, puis vous montez le tunnel WireGuard entre le portable de Dossou et le réseau privé du cloud, jusqu'à ouvrir la page interne d'app-1.

@tp cloud-bases

## Ce qu'il faut retenir

- Un cloud, ce sont de vrais serveurs, loués d'une façon particulière : en libre-service, par le réseau, mutualisés, élastiques et mesurés.
- IaaS : on loue des machines et on gère tout ce qui est dessus. PaaS : on dépose son application. SaaS : on utilise un service fini. Serverless : on dépose une fonction, lancée seulement quand il le faut.
- Quel que soit le modèle, les données et les accès restent votre responsabilité. La plupart des incidents viennent d'erreurs de réglage.
- Public, privé, hybride, multicloud : pensez dès le départ à la sortie, et préférez les briques standards quand c'est possible.
- Les données ont une adresse, et cette adresse a des lois : le RGPD en Europe, le Code du numérique au Bénin, et des règles comparables presque partout.
- Une région se choisit en mesurant depuis le réseau des utilisateurs : les paquets suivent les câbles, pas la carte.
- Le trafic sortant se paie, souvent cher. Un CDN rapproche le contenu des visiteurs et allège cette facture.
- Pour relier une entreprise à son cloud : HTTPS, tunnel VPN ou interconnexion dédiée. Jamais de plages d'adresses qui se chevauchent.
- Si tout dépend du cloud, la connexion à Internet devient le maillon critique : prévoyez un plan sans elle.

## Projet

@quiz
? Dossou loue une machine virtuelle et y installe lui-même Linux, nginx et sa boutique. De quel modèle s'agit-il ?
+ IaaS
- PaaS
- SaaS
= Le fournisseur fournit la machine, le disque et le réseau. Le système, le serveur Web et l'application sont à la charge de Dossou.
? Un employé quitte la boutique en gardant le mot de passe du compte du fournisseur de cloud. Qui est responsable de ce risque ?
- Le fournisseur, puisque c'est son service
+ Dossou : les comptes et les accès restent toujours à la charge du client
- Personne, le mot de passe expirera tout seul
= Dans le modèle de responsabilité partagée, la gestion des accès ne change jamais de côté. Comptes nominatifs, double authentification, fermeture des accès au départ.
? Depuis la boutique de Dossou, à Cotonou, Johannesburg répond en 240 ms et Paris en 100 ms. Quelle est l'explication la plus probable ?
- Les serveurs de Johannesburg sont plus lents
+ Le trafic remonte d'abord jusqu'en Europe par les câbles sous-marins, puis redescend vers l'Afrique du Sud
- Le ping est bloqué à Johannesburg
= mtr le montre : le temps se perd avant même de quitter l'Europe. Les paquets suivent les câbles et les accords entre opérateurs, pas la carte.
? Sur la facture du mois, quel poste les débutants oublient-ils le plus souvent ?
- Le trafic entrant dans le cloud
+ Le trafic sortant vers Internet
- Le nombre de commandes tapées
= L'entrée est en général gratuite, la sortie se paie au gigaoctet. Un site chargé en photos peut payer plus pour sa sortie que pour ses machines.
? Pourquoi le site de Dossou pourrait-il paraître plus rapide avec un CDN, même si son serveur reste à Paris ?
- Le CDN compresse les pages plus fort
+ Les images et les fichiers fixes sont servis depuis un cache proche des visiteurs, avec des allers-retours bien plus courts
- Le CDN supprime la recherche DNS
= Chaque aller-retour économisé compte, et une page en demande beaucoup. Le panier et le paiement, eux, vont toujours jusqu'à l'origine.
? La boutique utilise 10.40.0.0/24, et le réseau privé du cloud aussi. Que se passe-t-il quand on monte un tunnel entre les deux ?
- Rien de grave, le tunnel s'adapte
+ Les routes se contredisent : la machine ne sait pas de quel côté envoyer un paquet pour 10.40.0.20
- Le tunnel refuse de démarrer
= Le tunnel monte peut-être, mais le routage devient incohérent. On choisit les plages du cloud comme celles d'une nouvelle agence : sans chevauchement.
? Lequel de ces cas convient le mieux au cloud ?
- Un serveur qui tourne jour et nuit, toujours à la même charge, pendant cinq ans
+ Une boutique qui lance une grosse promotion et ne sait pas combien de clients viendront
- Des données que la loi oblige à garder dans les murs de l'entreprise
= L'élasticité est le point fort du cloud : dix machines pour la soirée, deux le lendemain, et on ne paie que ce qu'on a utilisé.

@projet titre="Choisir sa région, puis s'y relier" questions=7 tp=cloud-bases

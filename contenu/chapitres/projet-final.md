# Projet final : le réseau d'une PME

résumé: Une entreprise de Cotonou, dix-huit personnes, une agence à Dassa-Zoumè, et un réseau qui tient avec du scotch. Vous allez le refaire entièrement : le plan d'adressage, trois VLAN derrière un seul câble, le DHCP, un pare-feu qui refuse tout ce qui n'est pas écrit, un DNS interne, un intranet en HTTPS, le tunnel vers l'agence, IPv6, et une sonde qui surveille le tout. Chaque étape reprend une séance du cours ; ici, elles doivent toutes marcher ensemble.

Kanvô vend et installe des kits solaires. Le siège est à Cotonou, dans un immeuble de deux étages près du carrefour Saint-Michel : la comptabilité, les commerciaux, la gérante, une petite salle où les clients attendent leur devis. L'agence de Dassa-Zoumè, elle, a quatre personnes et un entrepôt.

Le réseau actuel, personne ne l'a vraiment conçu. Il s'est fait tout seul, à mesure des achats. Tout le monde est branché sur la box du fournisseur, sur un seul réseau. Le mot de passe du Wi-Fi est affiché dans la salle d'attente, ce qui veut dire que n'importe quel client assis là est sur le même réseau que le serveur de fichiers. Ce serveur, d'ailleurs, est un vieux PC posé sous le bureau de la comptable. Quant à l'agence, elle envoie ses bons de livraison par WhatsApp, faute de mieux.

Fifamè, la gérante, a fini par embaucher quelqu'un pour mettre de l'ordre : Yélian, qui a suivi un cours qui ressemble beaucoup à celui-ci. Il a déjà écrit le plan et acheté le matériel. Il lui reste à tout monter, et vous allez le faire avec lui.

!! [Avant de commencer] Cette séance s'appuie sur tout le reste. Les plus utiles : [Les VLAN](#/livre/vlan), [Le routage](#/livre/routage), [Le DHCP](#/livre/dhcp), [Le pare-feu](#/livre/parefeu) et [Le NAT](#/livre/nat), [Le DNS](#/livre/dns) et [Sécuriser le DNS](#/livre/dns-securite), [TLS](#/livre/tls), [Les VPN](#/livre/vpn), [IPv6](#/livre/ipv6) et [Programmer le réseau](#/livre/programmer). Prévoyez trois heures pour les travaux pratiques. Rien ne vous oblige à les faire d'une traite.

## La méthode, avant le premier câble

On a tous envie de commencer par le switch. C'est concret, ça clignote. Mais un réseau monté sans plan finit toujours comme celui de Kanvô : il marche, personne ne sait pourquoi, et la première panne coûte une journée.

Yélian a suivi une démarche que vous pourrez réutiliser telle quelle.

1. **Écouter les besoins.** Qui travaille où, avec quoi, sur quels services ? Qu'est-ce qui ne doit surtout pas tomber ? Qui a le droit d'aller où ? Chez Kanvô, les réponses tiennent sur une page : la comptabilité et les commerciaux ont besoin du serveur de fichiers et de l'intranet ; les clients de passage veulent Internet et rien d'autre ; l'agence doit voir le serveur comme si elle était au siège ; et Fifamè veut savoir que tout va bien sans avoir à demander.
2. **Écrire le plan.** Les réseaux, les adresses, les noms, les prises du switch, les règles de passage. Sur papier, ou plutôt dans un fichier texte, parce qu'il vivra aussi longtemps que le réseau.
3. **Monter couche par couche, en partant du bas.** Le switch, puis le routage, puis les adresses, le filtrage, les noms, les services. Chaque étape repose sur la précédente. Si le DNS ne répond pas, il ne sert à rien de chercher dans la zone tant que vous n'êtes pas sûr que le paquet arrive à Savè.
4. **Vérifier à chaque étape.** Un ping, un `dig`, un `curl`. On ne passe à la suite qu'une fois l'étape validée. C'est exactement la démarche de [Dépanner un réseau](#/livre/depannage), appliquée à l'envers : on construit dans l'ordre où l'on chercherait les pannes.
5. **Écrire la recette avant de commencer.** La liste de ce qui doit marcher, et de ce qui doit échouer. On y reviendra à la fin.

Une contrainte pèse sur tout le reste, comme dans beaucoup de pays : le courant. Les coupures arrivent, parfois plusieurs fois par semaine. Yélian a donc prévu un onduleur pour le switch, le routeur et le serveur, et il veut que tout redémarre seul, dans le bon état, quand le courant revient. Une configuration tapée à la main et jamais enregistrée ne survit pas à une coupure.

Voici le terrain le jour où Yélian commence. Le plan est déjà posé sur Zou, le futur routeur.

@labo pme vue=reseau node=zou titre="Le terrain, avant les travaux"
zou: cat /root/plan.txt => le plan de Yélian : réseaux, adresses, prises, règles
zou: ip -br a => eth1 est branchée vers le fournisseur, eth0 vers le switch n'a encore rien
missebo: show vlan => toutes les prises du switch sont encore dans le VLAN 1
mekrou: wg show => à l'agence, Mékrou appelle déjà le siège, sans réponse
senan: ping -c 1 -W 2 10.10.20.10 => l'agence ne joint pas le serveur

Mékrou, le routeur de l'agence, a été préparé à l'avance par Yélian, lors d'un passage à Dassa-Zoumè. Il envoie ses appels vers le siège toutes les vingt-cinq secondes, et personne ne décroche encore. C'est normal : le tunnel n'existe que d'un côté.

## Le plan d'adressage

Le plan commence par un choix qui paraît anodin : `10.10.0.0/16` pour le siège, plutôt que le `192.168.1.0/24` que toutes les box proposent.

La raison, c'est le tunnel. Quand un commercial de Kanvô travaillera depuis chez lui, sa box lui donnera très probablement une adresse en `192.168.1.x` ou `192.168.0.x`. Si le réseau du bureau utilise la même plage, son ordinateur ne saura plus distinguer « mon salon » de « le bureau », et le VPN ne marchera pas. En choisissant une plage moins courante, on évite ce conflit pour des années.

Ensuite vient la règle de lecture : **le troisième octet, c'est le numéro du VLAN**. Le VLAN 10 des bureaux a le réseau `10.10.10.0/24`, le VLAN 20 des serveurs a `10.10.20.0/24`, le VLAN 30 des invités `10.10.30.0/24`. Quand Yélian lira une adresse dans un journal dans deux ans, il saura d'un coup d'œil d'où venait le paquet.

Un `/24` pour quatorze personnes, c'est généreux : 254 adresses. C'est voulu. Les téléphones, les imprimantes, les caméras, les nouveaux employés finiront par arriver. Une plage trop juste oblige un jour à tout renuméroter, et renuméroter un réseau en service est l'une des pires corvées du métier.

L'agence a son propre réseau, `10.20.0.0/24`. Le choix n'est pas fait au hasard : tout le siège tient dans `10.10.0.0/16`, ce qui permet à Mékrou de n'avoir qu'**une seule** route vers le siège, quel que soit le nombre de VLAN qu'on y ajoutera. C'est le résumé de routes vu dans [Le routage](#/livre/routage). Le tunnel lui-même a son petit réseau, `10.99.0.0/24`, rangé à l'écart.

Pour IPv6, le fournisseur de Kanvô attribue un `/48`. C'est énorme : de quoi faire 65 536 réseaux de taille `/64`, la taille standard d'un réseau local IPv6. Yélian a pris la même convention qu'en IPv4 : le VLAN 10 reçoit `2001:db8:4b0:10::/64`, le VLAN 20 `2001:db8:4b0:20::/64`. Attention, en IPv6 ces chiffres sont en hexadécimal, et `10` y vaut seize. Peu importe : ici ce n'est pas un calcul, c'est une étiquette qui se lit pareil dans les deux versions.

!! [Adresses de documentation] Le préfixe `2001:db8::/32` est réservé à la documentation, comme `198.51.100.0/24` en IPv4. Ces adresses n'existent pas sur Internet, et c'est pour ça qu'on les utilise dans les livres. Dans un vrai projet, vous mettriez à la place le préfixe que votre fournisseur vous attribue, souvent par délégation automatique (DHCPv6-PD).

Les invités n'ont pas d'IPv6 pour l'instant. Ce n'est pas un oubli : Yélian veut d'abord un réseau qui tourne, et il ajoutera IPv6 aux invités quand le reste sera stable. Un plan peut, et même doit, noter ce qui est remis à plus tard.

Reste la répartition à l'intérieur de chaque réseau. Les équipements d'infrastructure prennent les premières adresses : Zou est `.1` partout. Les serveurs ont des adresses fixes basses, Savè est `10.10.20.10`. Le DHCP distribue à partir de `.100`. Rien de tout cela n'est imposé par une norme, mais une convention écrite et tenue vaut mieux que n'importe quelle convention.

## Trois VLAN sur un seul câble

Pourquoi découper ? Parce qu'aujourd'hui, le client qui attend son devis peut voir le serveur de fichiers. S'il a un ordinateur infecté, ce qui n'a rien d'exceptionnel, le serveur est à portée. Séparer les réseaux, c'est s'assurer que tout passage d'un groupe à l'autre traverse un routeur, et donc un pare-feu.

Trois groupes, trois VLAN :

- **10, les bureaux** : les postes du personnel. Ils ont le droit d'aller partout.
- **20, les serveurs** : Savè, et ce qui le rejoindra un jour. Ils servent, ils ne vont pas chercher.
- **30, les invités** : la borne Wi-Fi de la salle d'attente. Internet, et rien d'autre.

Missèbo, le switch, a huit prises. La première va à Zou et porte les trois VLAN à la fois : c'est un **trunk**, chaque trame y voyage avec son étiquette 802.1Q. Les prises 2, 3 et 4 sont en mode **access**, chacune dans un seul VLAN : le poste branché dessus ne voit jamais d'étiquette et n'a pas à savoir qu'elle existe. Les prises 5 à 8, libres pour l'instant, sont **éteintes**. Un visiteur qui trouverait un câble libre dans le couloir et le brancherait sur son portable n'atterrirait nulle part.

Côté Zou, une seule carte, `eth0`, reliée au trunk. On y crée une sous-interface par VLAN : `eth0.10`, `eth0.20`, `eth0.30`. Chacune reçoit son adresse de passerelle, et pour le noyau, ce sont trois cartes distinctes. On appelle ce montage le **routeur sur un bâton** (*router on a stick*). Il a deux faiblesses qu'il faut connaître. Tout le trafic entre VLAN passe deux fois par le même câble, à l'aller et au retour : avec un gigabit et dix-huit personnes, Kanvô a de la marge. Et Zou devient le point de passage obligé de tout : s'il tombe, plus personne ne se parle d'un VLAN à l'autre. On en reparlera à la fin.

@labo pme vue=reseau node=zou titre="Le premier VLAN"
missebo: configure terminal => on passe en mode configuration
missebo: vlan 20 => le VLAN des serveurs
missebo: interface Fa0/1 => la prise de Zou…
missebo: switchport mode trunk => … porte désormais les trames étiquetées
missebo: interface Fa0/3 => la prise de Savè…
missebo: switchport access vlan 20 => … entre dans le VLAN 20
missebo: end => retour au mode normal
missebo: show vlan => le VLAN 20 et ses prises
zou: ip link add link eth0 name eth0.20 type vlan id 20 => une sous-interface pour le VLAN 20
zou: ip addr add 10.10.20.1/24 dev eth0.20 => la passerelle des serveurs
zou: ip link set eth0.20 up => on l'allume
zou: ip -br a => eth0.20@eth0 : une carte virtuelle posée sur la vraie
save: ping -c 1 10.10.20.1 => Savè joint sa passerelle, à travers le trunk
zou: ip neigh => Zou a appris l'adresse MAC de Savè, sur eth0.20

Passez à la vue **Trame** pendant le ping : entre Missèbo et Zou, la trame porte l'étiquette 20 ; entre Missèbo et Savè, elle n'en porte pas. Le switch ajoute l'étiquette quand la trame part vers Zou, et la retire quand elle repart vers Savè.

### Pour que ça tienne après une coupure

Les commandes `ip` ne modifient que l'état du noyau en mémoire. Au prochain redémarrage, et chez Kanvô il y en aura, les sous-interfaces auront disparu. Il faut donc les écrire dans la configuration du système.

Sur une Debian récente, la manière la plus propre passe par systemd-networkd. Un petit fichier décrit chaque VLAN :

```
# /etc/systemd/network/eth0.10.netdev
[NetDev]
Name=eth0.10
Kind=vlan

[VLAN]
Id=10
```

Un autre les rattache à la carte physique :

```
# /etc/systemd/network/eth0.network
[Match]
Name=eth0

[Network]
VLAN=eth0.10
VLAN=eth0.20
VLAN=eth0.30
```

Et un dernier, par VLAN, donne les adresses :

```
# /etc/systemd/network/eth0.10.network
[Match]
Name=eth0.10

[Network]
Address=10.10.10.1/24
Address=2001:db8:4b0:10::1/64
```

Le routage, lui, se garde dans `/etc/sysctl.d/`, dans un fichier à vous, par exemple `90-routeur.conf`, avec les deux lignes `net.ipv4.ip_forward = 1` et `net.ipv6.conf.all.forwarding = 1`. Le simulateur ne redémarre jamais, c'est pourquoi les travaux pratiques s'en tiennent aux commandes `ip` ; mais sur une vraie machine, une étape n'est terminée qu'une fois écrite sur disque. Côté switch, c'est `write memory` qui joue ce rôle.

## Des adresses pour tout le monde

Il faut maintenant un serveur DHCP pour les bureaux et pour les invités. Les serveurs, eux, gardent leurs adresses fixes.

Pendant vingt ans, le choix par défaut sous Linux était le serveur DHCP de l'ISC, `isc-dhcp-server`. Son éditeur a arrêté de le maintenir fin 2022 et recommande son successeur, **Kea**, plus moderne, pilotable par une API, mais aussi plus lourd à mettre en place. Pour un réseau de la taille de Kanvô, Yélian a préféré **dnsmasq** : un seul petit fichier de configuration, et un programme qui tourne déjà sur des millions de box et de routeurs.

dnsmasq sait servir plusieurs réseaux à la fois. Quand une demande arrive, il regarde par quelle carte elle est entrée, et choisit la plage qui correspond au réseau de cette carte. Une demande reçue sur `eth0.10` tombe dans la plage `10.10.10.100` à `.199`, une demande reçue sur `eth0.30` dans la plage des invités. Rien à préciser de plus.

Mais les options doivent différer : la passerelle n'est pas la même, et surtout le serveur DNS non plus. Les bureaux interrogeront Savè, qui connaît les noms internes ; les invités, un résolveur public. Pour ça, dnsmasq utilise des **étiquettes**. `set:bureaux` dans la ligne de plage colle l'étiquette « bureaux » à chaque machine servie par cette plage ; `tag:bureaux` dans une ligne d'option la réserve aux machines qui la portent.

Deux lignes en tête du fichier méritent une explication. `port=0` coupe le serveur DNS intégré de dnsmasq. Par défaut, il en démarre un, et Yélian ne veut pas de deux serveurs de noms qui pourraient se contredire : les noms, c'est le métier de Savè. `dhcp-authoritative` dit à dnsmasq qu'il est le seul serveur DHCP de ces réseaux. Quand un portable revient d'un week-end avec un vieux bail que dnsmasq ne connaît pas, il lui répond tout de suite au lieu de le laisser attendre.

Les baux durent deux heures. Pour les bureaux, c'est un choix de prudence ; pour les invités, c'est une nécessité. Un client qui passe vingt minutes en salle d'attente ne doit pas garder son adresse toute la journée, sinon la plage finit par s'épuiser.

!! [Le Wi-Fi des invités] Mettre la borne dans un VLAN à part ne suffit pas. Il faut aussi l'**isolement des clients** sur la borne elle-même, pour que deux invités ne puissent pas se voir entre eux, et un vrai chiffrement : WPA3 de préférence, WPA2 au minimum. Un mot de passe affiché au mur reste un mot de passe : il chiffre ce qui passe dans l'air, même si tout le monde le connaît. Voyez [Le Wi-Fi](#/livre/wifi).

## Le pare-feu : tout ce qui n'est pas écrit est refusé

C'est le cœur du projet. Tout le découpage en VLAN ne vaut rien si Zou laisse tout passer d'un réseau à l'autre.

Avant d'écrire la moindre règle, Yélian a dressé la **matrice des flux** : pour chaque source, ce qu'elle a le droit d'atteindre.

| De ↓ vers → | Bureaux | Serveurs | Invités | Internet | Zou lui-même |
|---|---|---|---|---|---|
| Bureaux | oui | oui | oui | oui | SSH, DHCP, ping |
| Agence (tunnel) | oui | oui | oui | oui | SSH, ping |
| Serveurs | non | — | non | oui | ping |
| Invités | non | non | — | oui | DHCP, ping |
| Internet | non | non | non | — | WireGuard, ping |

Le pare-feu n'est que la traduction de ce tableau. Si une règle ne correspond à aucune case, elle n'a rien à faire là. Si une case n'a pas de règle, elle est refusée.

Le fichier `/etc/nftables.conf` commence par `flush ruleset`, qui efface tout ce qui existait. Le fichier décrit ainsi l'état complet du pare-feu, et non une modification de l'état précédent. Viennent ensuite quatre `define`, des noms pour les cartes. Écrire `$INVITES` plutôt que `"eth0.30"` rend les règles lisibles, et si la carte change de nom un jour, on ne la modifie qu'à un endroit.

La table `inet filtre` traite IPv4 et IPv6 d'un seul tenant. C'est l'un des grands progrès de nftables sur iptables, qui demandait deux jeux de règles séparés, avec le risque bien réel d'oublier le second. Elle a deux chaînes, toutes deux en `policy drop`.

La chaîne **input** concerne ce qui est destiné à Zou lui-même. Elle accepte d'abord les réponses aux connexions déjà ouvertes (`ct state established,related`) : c'est ce qui permet à Zou de recevoir les réponses à ses propres requêtes. Elle jette ce que le suivi de connexion juge incohérent (`invalid`), accepte la boucle locale et l'ICMP. Puis viennent les ouvertures précises : SSH depuis les bureaux et le tunnel seulement, le DHCP depuis les bureaux et les invités, WireGuard depuis Internet. Tout le reste est compté, noté dans le journal avec le préfixe `zou-entree-refusee`, et jeté.

Pourquoi accepter l'ICMP vers Zou ? Parce que couper le ping est une fausse sécurité. Ça gêne surtout le dépannage, et rejeter tous les messages ICMP casserait des choses utiles, comme la découverte du voisinage en IPv6, qui passe entièrement par ICMPv6.

La chaîne **forward** concerne ce qui traverse Zou d'un réseau à l'autre. Les bureaux et le tunnel peuvent aller partout. Les serveurs et les invités ne peuvent sortir que vers Internet, par `eth1`. Un invité qui tente de joindre Savè, même par un simple ping, est refusé et laisse une trace `zou-passage-refuse` dans le journal. Les messages d'erreur ICMP liés à une connexion autorisée, eux, passent quand même grâce au `related` : la découverte de la taille maximale des paquets continue de marcher.

Pourquoi les serveurs n'ont-ils pas le droit d'aller vers les bureaux ? Parce qu'un serveur n'initie presque jamais rien vers les postes. Il répond. Si Savè venait un jour à être compromis, il ne pourrait pas s'en prendre aux postes du personnel. Ses réponses, elles, repartent sans problème : elles appartiennent à des connexions ouvertes depuis les bureaux, et la première règle les laisse passer.

La seconde table, `ip nat`, ne contient qu'une règle : tout ce qui sort par `eth1` prend l'adresse publique de Zou (`masquerade`). Elle n'existe qu'en IPv4. En IPv6, chaque machine a une adresse publique, il n'y a pas de traduction, et c'est la chaîne forward, avec sa politique `drop`, qui empêche Internet d'entrer.

!! [Ne vous enfermez pas dehors] Un pare-feu en `policy drop` chargé à distance par SSH peut vous couper de la machine à la moindre erreur. Vérifiez toujours la syntaxe d'abord, avec `nft -c -f /etc/nftables.conf`. Si vous travaillez à distance, gardez une console locale à portée, ou programmez un retour en arrière automatique quelques minutes plus tard, que vous annulerez une fois la connexion vérifiée. Yélian est sur place, avec un clavier branché sur Zou : c'est la solution la plus sûre.

## Un DNS pour la maison

Taper `10.10.20.10` pour ouvrir l'intranet, personne ne le fera longtemps. Il faut des noms, et donc un domaine interne.

Le choix du nom a une histoire. Pendant des années, chacun inventait le sien : `.local`, `.lan`, `.corp`, `.home`. C'était fragile. `.local` est réservé au DNS multicast (mDNS) des imprimantes et des téléphones, et s'en servir pour un vrai DNS provoque des conflits curieux. Quant aux autres, rien ne garantissait qu'ils ne seraient pas un jour vendus comme vrais domaines. En 2024, l'ICANN a enfin tranché : **`.internal` est réservé aux réseaux privés** et n'existera jamais sur Internet. Kanvô aura donc `kanvo.internal`.

L'autre bonne option, c'est un sous-domaine d'un domaine que l'entreprise possède déjà, par exemple `int.kanvo.bj`. Elle a un avantage qu'on verra avec HTTPS. Mais elle suppose d'avoir acheté ce domaine, et Kanvô n'en a pas encore.

Savè, avec le logiciel BIND, va tenir **deux rôles**. Il fait **autorité** pour `kanvo.internal` : il en détient la zone, c'est lui qui connaît la réponse. Et il est **résolveur** pour le personnel : pour tout autre nom, il va chercher la réponse sur Internet, la vérifie, la garde en cache.

Le fichier `named.conf.options` règle ce second rôle. La ligne `acl personnel` définit une liste nommée : les bureaux, les serveurs, l'agence, le tunnel et le préfixe IPv6. Puis `allow-recursion { personnel; }` réserve la résolution à cette liste. C'est essentiel. Un résolveur ouvert à n'importe qui finit tôt ou tard par servir aux attaques par amplification : quelqu'un lui envoie de petites questions en se faisant passer pour sa victime, et le serveur noie la victime sous de grosses réponses. Voyez [Sécuriser le DNS](#/livre/dns-securite). Ici, le pare-feu protège déjà Savè d'Internet, mais une protection ne suffit jamais : on en met deux.

`forwarders { 9.9.9.9; }` fait passer les questions par un résolveur public plutôt que de partir de la racine à chaque fois. Et `dnssec-validation auto` fait vérifier par Savè les signatures DNSSEC de chaque réponse. Si quelqu'un, quelque part sur le chemin, falsifiait une réponse signée, les postes de Kanvô recevraient une erreur plutôt qu'une fausse adresse.

Le fichier de zone `db.kanvo.internal` contient les noms eux-mêmes. Le SOA en tête donne le numéro de série, qu'il faudra augmenter à chaque modification. La convention de la date suivie d'un compteur, `2026011201`, permet de savoir à quand remonte la dernière modification. Viennent ensuite le serveur de noms, les adresses de Savè en IPv4 (enregistrement A) et en IPv6 (AAAA), et la ligne la plus intéressante : `intranet IN CNAME save`. L'intranet n'a pas d'adresse à lui ; c'est un autre nom de Savè. Le jour où il déménagera sur une autre machine, on changera cette seule ligne, et tous les signets du personnel continueront de marcher.

Avant de relancer BIND, deux vérifications : `named-checkconf` pour la configuration, `named-checkzone` pour la zone. Un point-virgule oublié dans un fichier de BIND, et le serveur refuse de démarrer. Mieux vaut l'apprendre avant de l'avoir arrêté.

## L'intranet en HTTPS, même à l'intérieur

On entend parfois qu'à l'intérieur du réseau, HTTPS ne sert à rien. C'est faux, pour au moins trois raisons. Le Wi-Fi des bureaux transporte des mots de passe, et un réseau interne n'est pas un réseau de confiance. Les navigateurs marquent les pages HTTP comme « non sécurisées », ce qui apprend au personnel à ignorer les avertissements, la pire habitude qui soit. Enfin, de nombreuses fonctions modernes du Web (le presse-papiers, la caméra, les applications installables) ne marchent que sur une page HTTPS.

Le problème, c'est le certificat. Let's Encrypt et les autres autorités publiques ne signent que pour des noms qui existent sur Internet. `intranet.kanvo.internal` n'en est pas un, et n'en sera jamais un.

Deux solutions existent. La première : avoir un vrai domaine (le fameux `int.kanvo.bj`) et obtenir un certificat public par le défi DNS-01, qui prouve qu'on contrôle le domaine en publiant un enregistrement, sans que le serveur ait besoin d'être joignable depuis Internet. La seconde : avoir **sa propre autorité de certification**, et la faire reconnaître par les postes de l'entreprise.

Yélian prend la seconde, et Caddy la rend presque invisible. La ligne `tls internal` dans le Caddyfile suffit. Au premier démarrage, Caddy fabrique une autorité racine valable dix ans, une autorité intermédiaire valable sept jours, et signe avec elle un certificat de douze heures pour l'intranet. Il renouvelle tout cela seul, bien avant l'échéance. Des certificats aussi courts sont une protection en soi : une clé volée ne sert que quelques heures.

Reste à faire confiance à la racine. Sur un poste Debian ou Ubuntu, on copie son certificat dans `/usr/local/share/ca-certificates/` et on lance `update-ca-certificates`. Sous Windows, une stratégie de groupe l'installe sur tous les postes d'un domaine ; sur les téléphones, c'est l'outil de gestion des appareils (MDM) qui s'en charge. Firefox, qui a son propre magasin de certificats, peut être réglé pour lire celui du système.

!! [La clé de la racine] Toute machine qui fait confiance à la racine de Kanvô acceptera **n'importe quel** certificat signé par elle, pour n'importe quel nom, y compris celui de la banque de la gérante. La clé privée de cette racine est donc le secret le plus précieux du réseau. Elle ne doit jamais quitter Savè, et seul Caddy doit pouvoir la lire. Certaines autorités internes savent limiter leur racine à un domaine précis (les *name constraints* de X.509) ; quand l'outil le permet, c'est une très bonne précaution.

## L'agence, par un tunnel

Dassa-Zoumè est à deux cents kilomètres. Pas question de tirer un câble, ni de louer une liaison dédiée, hors de prix. Les deux sites ont chacun leur connexion Internet : on va construire un tunnel chiffré entre leurs deux routeurs, avec WireGuard, comme dans [Les VPN](#/livre/vpn).

C'est un VPN **de site à site**. Contrairement au VPN d'un salarié en déplacement, les postes de l'agence n'installent rien : leur passerelle, Mékrou, envoie dans le tunnel tout ce qui est destiné à `10.10.0.0/16`, et Zou fait de même dans l'autre sens pour `10.20.0.0/24`. Pour Sènan, à l'agence, Savè est simplement une machine joignable, un peu plus lointaine que les autres.

@labo pme vue=reseau node=mekrou titre="Un tunnel qui attend"
mekrou: cat /etc/wireguard/wg0.conf => la configuration de l'agence, préparée par Yélian
mekrou: wg show => des paquets envoyés, aucun reçu : personne ne répond au siège
mekrou: ip route => la route vers tout le siège passe déjà par wg0
senan: ping -c 1 -W 2 10.10.20.10 => le paquet entre dans le tunnel… et se perd

Regardez la configuration de Mékrou. `Endpoint` donne l'adresse publique de Zou : c'est Mékrou qui appelle. `PersistentKeepalive = 25` lui fait envoyer un petit paquet toutes les vingt-cinq secondes, pour que le tunnel reste ouvert même quand personne ne s'en sert, et que les box ou les pare-feu sur le chemin n'oublient pas l'association. Côté Zou, il n'y aura pas d'`Endpoint` : Zou apprendra l'adresse de Mékrou au premier paquet authentique qu'il recevra, et la suivra si elle change, par exemple après une coupure de la connexion de l'agence.

Les `AllowedIPs` jouent leur double rôle. À la sortie, ils disent quelles destinations envoyer dans le tunnel : `wg-quick` en tire automatiquement la route que vous venez de voir. À l'entrée, ils disent quelles adresses source accepter : Zou ne laissera entrer du tunnel que ce qui vient de `10.99.0.2` ou de `10.20.0.0/24`. Une machine de l'agence ne peut pas se faire passer pour un poste du siège.

Notez aussi ce que Mékrou **n'envoie pas** dans le tunnel : le reste d'Internet. Quand Sènan consulte un site, la requête sort directement par la connexion de l'agence. Ce partage (*split tunnel*) évite de faire passer tout le trafic de l'agence par Cotonou, ce qui chargerait la connexion du siège pour rien.

Dernier point : les clés. Chaque routeur a la sienne, et la clé privée ne quitte jamais sa machine. Seules les clés publiques s'échangent. Elles n'ont rien de secret, mais elles doivent être **authentiques** : si quelqu'un remplaçait la clé de Mékrou par la sienne pendant l'échange, c'est avec lui que Zou ouvrirait le tunnel. Yélian les a recopiées lui-même, sur place. À défaut, un coup de téléphone pour relire les derniers caractères suffit.

## IPv6 dans les bureaux

Les postes des bureaux vont recevoir une adresse IPv6, sans serveur DHCP. C'est le mécanisme SLAAC vu dans [IPv6](#/livre/ipv6) : Zou annonce régulièrement sur le VLAN 10 « je suis un routeur, et le préfixe de ce réseau est `2001:db8:4b0:10::/64` ». Chaque poste y ajoute 64 bits de son choix et se fabrique son adresse.

Sous Linux, c'est **radvd** qui envoie ces annonces. Son fichier dit sur quelle carte annoncer, quel préfixe, et deux drapeaux : `AdvOnLink` (les machines de ce préfixe sont voisines, elles se parlent directement) et `AdvAutonomous` (elles peuvent se fabriquer leur adresse seules). La ligne `RDNSS` ajoute à l'annonce l'adresse du serveur DNS, ici Savè en IPv6.

Pourquoi pas DHCPv6, plus proche de ce qu'on connaît en IPv4 ? Parce qu'Android, qui équipe la plupart des téléphones, ne l'a jamais accepté pour obtenir une adresse. SLAAC marche partout, alors on commence par lui.

Une remarque qui surprend souvent : avec SLAAC, les postes ont souvent **plusieurs** adresses IPv6. L'une, stable, sert à être joint ; d'autres, temporaires et changeantes, servent à sortir sur Internet sans être suivies d'un site à l'autre. C'est normal : sur un vrai poste, `ip -6 a` en affiche souvent deux ou trois.

Le pare-feu n'a besoin d'aucune modification. La table `inet` filtre déjà IPv6 comme IPv4, avec les mêmes règles. C'était tout l'intérêt de l'écrire ainsi.

## Surveiller : une sonde

Il y a une règle simple dans l'exploitation des réseaux : la première personne à apprendre une panne ne devrait jamais être le client, ni la gérante. Il faut que la machine le dise avant.

Yélian a écrit une petite sonde en Python, `/root/sonde.py`. Elle vérifie quatre choses : le DNS interne répond-il ? L'intranet accepte-t-il les connexions HTTPS ? L'agence est-elle joignable par le tunnel ? Internet répond-il ? Pour le DNS, elle fabrique elle-même sa question, octet par octet, exactement comme dans [Programmer le réseau](#/livre/programmer). Pour le reste, une simple connexion TCP suffit : si le port répond, le service est vivant.

Le plus important tient dans sa dernière ligne : `sys.exit(pannes)`. Le **code de sortie** est le nombre de services en panne. Zéro veut dire que tout va bien. C'est la convention de tout Unix, et c'est elle qui permet de brancher la sonde sur n'importe quoi.

@labo pme vue=reseau node=zou titre="La sonde, avant les travaux"
zou: cat /root/sonde.py => quatre vérifications, une ligne chacune
zou: python3 /root/sonde.py => avant les travaux, presque tout est en panne
zou: echo $? => le code de sortie : le nombre de pannes

Sur une vraie machine, on la ferait tourner toutes les cinq minutes avec un minuteur systemd, deux petits fichiers :

```
# /etc/systemd/system/sonde.service
[Unit]
Description=Sonde du réseau de Kanvô

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 /root/sonde.py
```

```
# /etc/systemd/system/sonde.timer
[Unit]
Description=Lancer la sonde toutes les cinq minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min

[Install]
WantedBy=timers.target
```

Après un `systemctl enable --now sonde.timer`, chaque passage laisse son résultat dans le journal (`journalctl -u sonde`). Il resterait à prévenir quelqu'un en cas d'échec : une ligne `OnFailure=` dans le service peut déclencher l'envoi d'un message.

Pour aller au-delà d'un script, les outils libres ne manquent pas. **Uptime Kuma** offre un tableau de bord tout prêt et envoie des alertes par mail, SMS ou messagerie. **Prometheus** avec son *blackbox exporter* fait la même chose à grande échelle, avec des graphiques dans Grafana. **LibreNMS** interroge les switchs et les routeurs par SNMP et dessine leur trafic. Une précaution vaut pour tous : une sonde placée au siège ne peut pas vous prévenir que le siège entier est tombé. Une deuxième, à l'agence, qui surveille le siège à travers le tunnel, couvre ce cas.

## La recette

Le mot vient du bâtiment : c'est la visite où l'on vérifie, liste en main, que l'ouvrage fait ce qui était prévu. Pour un réseau, la recette comporte deux colonnes, et la seconde est aussi importante que la première.

Ce qui **doit marcher** : un poste des bureaux obtient une adresse, résout `intranet.kanvo.internal`, ouvre l'intranet en HTTPS sans avertissement, sort sur Internet. Un téléphone invité obtient une adresse et sort sur Internet. Sènan, à l'agence, joint Savè et résout les noms internes. Comlan a une adresse IPv6 et joint Savè en IPv6. La sonde affiche quatre OK.

Ce qui **doit échouer** : un invité ne joint pas Savè, ni par ping ni par HTTPS. Un invité ne peut pas utiliser Savè comme résolveur. Personne, depuis Internet, n'ouvre une connexion SSH vers Zou. Une prise libre du switch ne donne accès à rien.

Les tests négatifs sont ceux qu'on oublie. Un pare-feu qui laisse tout passer réussit parfaitement tous les tests de la première colonne. C'est en vérifiant ce qui doit être refusé, et en retrouvant la trace du refus dans le journal (`journalctl -k`) et dans le compteur de la règle, qu'on sait qu'il fait son travail.

## Documenter, sauvegarder, tenir

Un réseau ne s'arrête pas le jour de la recette. Il vit, il change, et il faudra qu'un autre que Yélian puisse s'en occuper un jour, ne serait-ce que pendant ses congés.

**Le plan reste à jour.** Le fichier `/root/plan.txt` n'est pas un brouillon de chantier ; c'est le document de référence. Chaque nouvelle machine à adresse fixe, chaque nouvelle règle y entre. Un schéma, même dessiné à la main et photographié, complète utilement le texte.

**Les configurations vont dans Git.** Sur les machines Linux, l'outil `etckeeper` enregistre automatiquement `/etc` dans un dépôt à chaque modification : on peut toujours voir ce qui a changé, quand, et revenir en arrière. Mieux encore, on décrit tout le réseau dans un dépôt Ansible, comme dans [Automatiser le réseau](#/livre/automatiser). Le jour où Zou rend l'âme, une machine neuve et une commande suffisent à le recréer.

**Les sauvegardes suivent la règle 3-2-1.** Trois copies des données, sur deux supports différents, dont une hors du site. Pour Kanvô : les fichiers sur Savè, une copie chaque nuit vers un disque à l'agence, à travers le tunnel, et un disque externe que Fifamè emporte chez elle une fois par semaine. Une sauvegarde qu'on n'a jamais essayé de restaurer n'est qu'un espoir : Yélian prévoit un essai de restauration par trimestre.

**Les accès sont nommés.** Un compte par administrateur, des clés SSH plutôt que des mots de passe, et les quelques secrets partagés (le switch, la borne Wi-Fi) dans un gestionnaire de mots de passe. Et le numéro du support du fournisseur, avec la référence du contrat, quelque part où on le retrouvera pendant une panne.

## Ce qui manque encore

Le réseau de Kanvô est propre, mais il n'est pas complet, et il vaut mieux le savoir que le découvrir.

- **Zou est seul.** S'il tombe, tout s'arrête. Une seconde machine avec keepalived et le protocole VRRP pourrait reprendre son adresse en quelques secondes. Pour une PME, une machine de secours configurée et rangée dans un placard, plus les configurations dans Git, est souvent un compromis raisonnable.
- **Une seule connexion à Internet.** Une clé ou un routeur 4G en secours, avec une bascule automatique, garderait au moins l'agence et la messagerie en ligne pendant une panne du fournisseur.
- **Le Wi-Fi du personnel** mériterait WPA3-Entreprise : chaque employé se connecte avec ses propres identifiants, vérifiés par un serveur RADIUS (802.1X), et un départ ne demande plus de changer le mot de passe de tout le monde.
- **L'heure.** Les certificats, les journaux et l'authentification en dépendent. Un client NTP comme chrony doit tourner partout, et Zou peut servir l'heure aux autres.
- **Les mises à jour.** `unattended-upgrades` applique seul les correctifs de sécurité sur les Debian. Le micrologiciel du switch et de la borne doit être surveillé à la main.
- **Le plan de reprise.** Écrire, noir sur blanc, ce qu'on fait si Savè brûle, et en combien de temps on repart.

Aucune de ces lignes n'est urgente le premier jour. Toutes le deviendront un jour.

## Et maintenant ?

Si vous êtes arrivé jusqu'ici, vous savez des choses que beaucoup de gens qui travaillent dans l'informatique ignorent. Vous savez ce que contient une trame et pourquoi un switch la transmet où il la transmet. Vous savez lire une table de routage, suivre une poignée de main TCP, expliquer ce que fait une box quand elle traduit des adresses. Vous savez ce que vérifie un navigateur avant d'afficher un cadenas, et ce qu'un tunnel cache, ou ne cache pas. Et vous venez de monter, de bout en bout, le réseau d'une vraie petite entreprise.

La suite dépend de vous, mais quelques pistes ont fait leurs preuves.

**Montez un laboratoire.** Un vieux PC avec un hyperviseur, quelques machines virtuelles, ou des outils comme containerlab qui lancent des dizaines de routeurs virtuels sur un portable. Refaites Kanvô pour de vrai, cassez-le, réparez-le.

**Lisez les sources.** Les RFC, que vous avez croisées tout au long du cours, sont moins arides qu'on le dit, et elles sont la référence. La documentation de nftables, de BIND, de WireGuard est excellente.

**Regardez passer les paquets.** Wireshark sur votre propre machine, pendant une journée ordinaire, vous apprendra encore des choses. C'est ce que le simulateur a essayé de vous montrer à chaque commande.

**Visez une certification si votre métier l'exige.** Les grands constructeurs et les organismes du monde Linux en proposent à tous les niveaux. Elles ne remplacent pas la pratique, mais elles ouvrent des portes.

Et un jour, quelqu'un vous demandera pourquoi Internet est lent, pourquoi le Wi-Fi ne marche pas, ou comment relier deux bureaux. Vous saurez par où commencer.

## Travaux pratiques

Voici le chantier complet, en neuf étapes. Chacune reprend une section de cette séance, et chacune est vérifiée avant de passer à la suivante, comme Yélian l'a fait chez Kanvô.

@tp projet-final

## Ce qu'il faut retenir

- Un réseau se conçoit avant de se câbler : les besoins, le plan, puis la mise en œuvre couche par couche, en vérifiant chaque étape.
- Un bon plan d'adressage se lit : une plage peu courante pour éviter les conflits avec les VPN, un octet qui reprend le numéro du VLAN, des réseaux qui se résument en une route.
- Les VLAN séparent les groupes ; un routeur sur un bâton les relie par un seul câble, et son pare-feu décide de ce qui passe.
- Le pare-feu est la traduction d'une matrice des flux. Tout ce qui n'est pas écrit est refusé, et une table `inet` couvre IPv4 et IPv6 à la fois.
- Un DNS interne utilise `.internal` ou un sous-domaine possédé. Il ne résout que pour le personnel, et il vérifie DNSSEC.
- HTTPS a sa place à l'intérieur aussi. Une autorité interne aux certificats courts le permet, à condition de distribuer sa racine et de bien garder sa clé.
- Un tunnel de site à site relie deux réseaux entiers ; les AllowedIPs filtrent à l'entrée et routent à la sortie.
- Une sonde au code de sortie fiable, une recette qui vérifie aussi ce qui doit échouer, des configurations dans Git et des sauvegardes testées font durer un réseau.

## Projet

@quiz
? Pourquoi Yélian a-t-il choisi 10.10.0.0/16 plutôt que 192.168.1.0/24 pour le siège ?
- Parce que les adresses en 192.168 sont réservées aux box
+ Pour éviter un conflit avec le réseau de la box du salarié qui se connecte depuis chez lui par VPN
- Parce qu'un /24 ne peut pas contenir de VLAN
= La plupart des box utilisent 192.168.0.x ou 192.168.1.x. Si le bureau utilise la même plage, un poste connecté par VPN ne sait plus quelles adresses sont locales et lesquelles sont au bureau.
? Un client branche son portable sur la prise 6 de Missèbo, dans le couloir. Que se passe-t-il ?
- Il arrive dans le VLAN 1, celui par défaut
- Il arrive dans le VLAN des invités
+ Rien : la prise est éteinte
= Les prises inutilisées sont fermées avec shutdown. On les rallume une par une, au moment de brancher quelque chose, en les mettant dans le bon VLAN.
? Un téléphone invité essaie d'ouvrir https://intranet.kanvo.internal. Où sa tentative s'arrête-t-elle ?
- Sur le switch, qui refuse de passer du VLAN 30 au VLAN 20
+ Dans la chaîne forward de Zou, qui n'a aucune règle des invités vers les serveurs
- Sur Savè, dont Caddy refuse les invités
= Le switch ne relie jamais deux VLAN : tout passage d'un VLAN à l'autre traverse Zou. Sa chaîne forward, en policy drop, n'autorise les invités que vers eth1, Internet. Le refus laisse une ligne « zou-passage-refuse » dans le journal.
? Pourquoi le fichier de dnsmasq contient-il « port=0 » ?
- Pour que dnsmasq choisisse lui-même son port
+ Pour couper son serveur DNS intégré : les noms, c'est le travail de Savè
- Pour désactiver le DHCP sur les ports libres du switch
= Par défaut, dnsmasq démarre aussi un serveur DNS. Ici, Zou ne fait que le DHCP, et le DNS reste entre les mains d'un seul serveur, Savè.
? Savè accepte de résoudre les noms d'Internet pour le personnel, mais pas pour n'importe qui. Pourquoi cette restriction ?
- Pour économiser la connexion du siège
+ Un résolveur ouvert à tous peut servir à des attaques par amplification
- Parce que DNSSEC ne fonctionne qu'avec une acl
= En usurpant l'adresse d'une victime, un attaquant fait envoyer par le résolveur de grosses réponses à cette victime. allow-recursion { personnel; } limite le service aux réseaux de Kanvô.
? Comlan affiche une erreur de certificat sur l'intranet, alors que Caddy tourne bien. Quelle est la cause la plus probable ?
- Le certificat de douze heures a expiré
+ Comlan ne fait pas encore confiance à la racine de l'autorité interne de Caddy
- Les noms en .internal ne peuvent pas avoir de certificat
= Caddy renouvelle lui-même ses certificats bien avant l'échéance. Mais aucun poste ne connaît d'origine l'autorité qu'il a créée : il faut installer sa racine sur chacun (update-ca-certificates sous Debian).
? Sur Zou, la configuration WireGuard n'a pas de ligne Endpoint pour Mékrou. Comment Zou sait-il où envoyer ses paquets ?
- Il les envoie à l'adresse de diffusion d'Internet
- Il interroge le DNS pour trouver Mékrou
+ Il apprend l'adresse de Mékrou au premier paquet authentique reçu de lui, et la suit si elle change
= C'est Mékrou qui appelle, avec PersistentKeepalive pour garder le passage ouvert. WireGuard retient l'adresse d'où arrive le dernier paquet valide de chaque pair.

@projet titre="Le réseau de Kanvô" questions=7 tp=projet-final

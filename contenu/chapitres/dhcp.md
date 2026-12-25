# DHCP

résumé: Comment une machine qui ne sait rien obtient en une seconde son adresse, sa passerelle et son serveur DNS. Les quatre messages, le bail, votre propre serveur, le relais qui sert plusieurs réseaux, les pièges de sécurité, et la manière dont IPv6 s'en passe.

Vous entrez dans un maquis de Cotonou, vous demandez le mot de passe du Wi-Fi, et votre téléphone se connecte. Il n'a rien demandé, et pourtant il reçoit aussitôt une adresse IP, l'adresse de la passerelle, celle du serveur DNS. Il pourra s'en servir pendant quelques heures. Personne ne l'a configuré à la main.

Le protocole qui fait ce travail s'appelle **DHCP**, pour *Dynamic Host Configuration Protocol*. Il tourne dans votre box, dans le routeur du maquis, dans les serveurs des entreprises. Sans lui, chaque appareil devrait être réglé à la main, et deux appareils finiraient tôt ou tard avec la même adresse.

!! [Avant de commencer] Vous devez savoir ce que sont une adresse IP, un masque et une passerelle (séance [Les adresses IPv4](#/livre/couche3)), et ce qu'est UDP (séance [Ports, UDP et TCP](#/livre/couche4)). DHCP se sert de tout cela.

## Ce dont une machine a besoin

Pour parler sur un réseau IP, une machine doit connaître quatre choses :

| Information | Exemple | À quoi elle sert |
| --- | --- | --- |
| Son adresse | 192.168.0.50 | être joignable, signer ses paquets |
| Son masque | 255.255.255.0 (/24) | savoir qui est voisin direct et qui ne l'est pas |
| Sa passerelle | 192.168.0.254 | sortir du réseau local |
| Un serveur DNS | 192.168.0.254 | traduire les noms en adresses |

Un serveur DHCP peut en donner bien d'autres : un nom de domaine local, un serveur d'heure, l'adresse d'un serveur de démarrage pour les machines sans disque… Chaque information est une **option**, désignée par un numéro. La passerelle est l'option 3, le serveur DNS l'option 6.

ii [Un peu d'histoire] Avant DHCP, il y a eu RARP, puis BOOTP (1985), qui servait surtout à démarrer des stations sans disque. DHCP est né en 1993, en reprenant le format de BOOTP. C'est pour cela que ses messages contiennent encore des champs à l'allure ancienne, comme le nom de fichier de démarrage, que presque personne n'utilise.

## Les quatre messages

Le problème de départ est amusant : la machine veut une adresse, mais elle n'en a pas. Comment envoyer une question sans adresse source, à un serveur dont on ne connaît pas l'adresse ? Réponse : en criant à tout le monde. Le client envoie depuis l'adresse 0.0.0.0, vers l'adresse de diffusion 255.255.255.255. Tous les appareils du réseau local reçoivent le message. Seuls les serveurs DHCP y prêtent attention.

DHCP passe par **UDP** : le client parle depuis le port 68, le serveur écoute sur le port 67. Un échange complet compte quatre messages, qu'on retient souvent par leurs initiales, **DORA** :

1. **DISCOVER** (le client, à tout le monde) : « Y a-t-il un serveur DHCP ? Il me faut une adresse. » Le client y met son adresse MAC, et un numéro de transaction tiré au hasard, pour reconnaître les réponses.
2. **OFFER** (le serveur) : « Je te propose 192.168.0.50, avec cette passerelle et ce DNS, pour douze heures. »
3. **REQUEST** (le client, à tout le monde) : « J'accepte l'offre de 192.168.0.254. » Ce message part lui aussi en diffusion. S'il y avait plusieurs serveurs, les autres apprennent ainsi que leur offre est refusée, et la reprennent.
4. **ACK** (le serveur) : « C'est noté, 192.168.0.50 est à toi. » Le client configure alors sa carte.

Si l'adresse demandée n'est plus disponible, le serveur répond **NAK**, et le client recommence à zéro.

Regardez l'échange entre votre PC et la box, dans la vue « Échelle ». Ouvrez ensuite un des messages dans la vue « Trame » : vous y trouverez l'adresse proposée (le champ « votre adresse IP »), l'adresse MAC du client, et la liste des options.

@labo maison vue=echelle node=moi titre="Votre PC redemande une adresse"
moi: dhclient -r eth0 => rendre l'adresse : le message RELEASE
moi: dhclient -v eth0 => en demander une : DISCOVER, OFFER, REQUEST, ACK
moi: ip -br a => la nouvelle adresse est en place
box: journalctl -u dnsmasq => le même échange, vu par la box

Avant de se servir de l'adresse reçue, un client prudent vérifie que personne d'autre ne l'utilise : il envoie une requête ARP pour cette adresse. Si quelqu'un répond, il refuse l'adresse (message DECLINE) et recommence.

## Le bail

Une adresse DHCP n'est jamais donnée, elle est **prêtée**, pour une durée appelée le **bail**. Le serveur note dans un fichier qui a reçu quelle adresse, et jusqu'à quand. Le client, lui, surveille l'horloge :

- À la **moitié** du bail, il demande au serveur de le prolonger. C'est un simple REQUEST, envoyé directement au serveur, et non plus en diffusion. Le serveur répond ACK, et le compteur repart.
- Aux **sept huitièmes** du bail, si le serveur n'a toujours pas répondu, le client demande en diffusion à n'importe quel serveur.
- À la **fin** du bail, sans réponse, il abandonne l'adresse.

Quand une machine s'éteint proprement, elle peut rendre son adresse (RELEASE). La plupart ne le font pas, et l'adresse reste réservée jusqu'à la fin du bail.

Quelle durée choisir ? Une maison peut se permettre douze heures ou une journée : les appareils changent peu. Le Wi-Fi d'un aéroport, qui voit passer des milliers de visiteurs, préfère une heure ou moins, pour ne pas manquer d'adresses.

Regardez les baux du côté de la box, puis du côté de Windows :

@labo maison vue=reseau node=box titre="Les baux de la box"
box: cat /etc/dnsmasq.conf => la configuration DHCP de la box : une plage, une durée, une passerelle
box: cat /var/lib/misc/dnsmasq.leases => qui a reçu quoi, et jusqu'à quand
win: ipconfig /all => côté Windows : le serveur DHCP, le bail, le DNS
win: ipconfig /release => Windows rend son adresse
win: ipconfig /renew => et en redemande une

La box utilise ici **dnsmasq**, un petit programme qu'on retrouve dans une grande partie des box et des routeurs domestiques. Il fait à la fois le serveur DHCP et le relais DNS. Comme il connaît le nom de chaque machine à qui il prête une adresse, il sait aussi répondre aux questions DNS sur ces noms : depuis votre PC, `ping ama` fonctionne.

## Votre propre serveur DHCP

En entreprise, on installe souvent un serveur DHCP à part. Le plus connu sous Linux a longtemps été **isc-dhcp-server**, de l'organisation ISC. Sa configuration tient dans `/etc/dhcp/dhcpd.conf`, et se lit facilement :

```
default-lease-time 600;
max-lease-time 7200;
authoritative;

subnet 192.168.0.0 netmask 255.255.255.0 {
  range 192.168.0.100 192.168.0.200;
  option routers 192.168.0.254;
  option domain-name-servers 192.168.0.1;
}

host imprimante {
  hardware ethernet 08:00:27:aa:bb:cc;
  fixed-address 192.168.0.20;
}
```

- Les deux premières lignes fixent la durée des baux : dix minutes par défaut, deux heures au plus.
- `authoritative` dit que ce serveur est le seul responsable du réseau. S'il voit un client réclamer une adresse qui ne correspond à rien, il lui répond NAK tout de suite.
- Le bloc `subnet` décrit un réseau, avec la plage à distribuer et les options. Chaque ligne se termine par un point-virgule : un oubli, et le serveur refuse de démarrer.
- Le bloc `host` est une **réservation** : l'imprimante, reconnue à son adresse MAC, recevra toujours 192.168.0.20. C'est la bonne manière de donner une adresse fixe à un appareil, sans rien régler sur l'appareil lui-même.

Montez votre serveur, et regardez les quatre messages passer :

@tp dhcp

ee [isc-dhcp-server a pris sa retraite] ISC a arrêté de maintenir isc-dhcp-server fin 2022. Son successeur s'appelle **Kea**. Il se configure en JSON, garde ses baux dans un fichier ou une base de données, et se pilote par une API. Les messages qui circulent sur le réseau sont exactement les mêmes : ce que vous apprenez ici reste valable. Sur une petite installation, dnsmasq fait très bien l'affaire.

## Un serveur pour plusieurs réseaux : le relais

Le DISCOVER part en diffusion. Or un routeur ne fait **jamais** suivre une diffusion d'un réseau à l'autre : sinon, un seul cri ferait le tour de la terre. Un serveur DHCP ne sert donc que le réseau où il est branché.

Une entreprise qui a dix réseaux (un par étage, un pour le Wi-Fi des visiteurs, un pour les téléphones…) devrait-elle installer dix serveurs ? Non. Sur chaque routeur, on active un **relais DHCP** :

1. Le relais écoute les diffusions DHCP du réseau des clients.
2. Il écrit **sa propre adresse** sur ce réseau dans un champ du message, appelé **giaddr**, puis transmet le message au serveur, en unicast. Un message en unicast traverse les routeurs sans difficulté.
3. Le serveur lit giaddr. Il sait ainsi de quel réseau vient la demande, et pioche dans la bonne plage.
4. Il répond au relais, qui remet la réponse au client, sur son réseau.

Le serveur, lui, doit connaître ce réseau. Sinon, il se contente d'écrire dans son journal « unknown network segment », et ne répond pas.

@labo dhcp opt=relais vue=echelle node=pc2 titre="Le cri d'Akouvi s'arrête au routeur"
pc2: dhclient -v eth0 => Akouvi crie, mais Pendjari ne fait pas suivre les diffusions
r1: apt install isc-dhcp-relay => le relais s'installe, mais il ne connaît pas encore le serveur
r1: printf 'SERVERS="192.168.0.1"\nINTERFACES="eth0 eth1"\n' > /etc/default/isc-dhcp-relay => on lui donne le serveur, et les cartes où écouter
r1: systemctl restart isc-dhcp-relay => le relais démarre
pc2: dhclient -v eth0 => la demande atteint le serveur… qui ne répond pas
serveur: journalctl -u isc-dhcp-server => pourquoi : il ne connaît pas le réseau d'Akouvi

Terminez le travail : décrivez le second réseau au serveur, et Akouvi recevra son adresse.

@tp relais

Sur les routeurs Cisco et beaucoup d'autres, la commande qui active le relais s'appelle `ip helper-address`. Le principe est exactement le même.

## Quand personne ne répond

Si aucun serveur ne répond, le client réessaie plusieurs fois, en espaçant ses demandes. Puis il abandonne. Windows, macOS et beaucoup d'appareils se donnent alors une adresse de secours, tirée au hasard dans **169.254.0.0/16**. Elle permet de parler aux voisins directs, mais jamais de sortir du réseau, puisqu'il n'y a pas de passerelle.

Une adresse en 169.254 est donc un signal clair, qu'il faut savoir reconnaître en dépannage : **le DHCP n'a pas répondu**. Le problème est dans le câble, dans le Wi-Fi, ou dans le serveur DHCP lui-même.

## DHCP et la sécurité

DHCP a été conçu pour des réseaux où tout le monde se fait confiance. Il n'a aucune authentification : un client accepte la première offre qui arrive. Cela ouvre deux attaques classiques.

- **Le faux serveur DHCP.** Quelqu'un branche sur le réseau une machine qui répond plus vite que le vrai serveur. Il distribue de bonnes adresses, mais en se désignant lui-même comme passerelle, ou comme serveur DNS. Tout le trafic des victimes passe alors par lui. Cela arrive aussi par accident : un employé branche une vieille box à l'envers, et la moitié de l'étage reçoit des adresses fantaisistes.
- **L'épuisement.** Une machine envoie des milliers de DISCOVER, chacun avec une fausse adresse MAC. Le serveur prête toute sa plage, et les vrais clients n'ont plus rien.

xx [La parade : DHCP snooping] Les switchs d'entreprise savent filtrer DHCP. On leur indique les ports où se trouvent les vrais serveurs, et ils jettent toute réponse DHCP qui arrive par un autre port. Ils peuvent aussi limiter le nombre de demandes par port. Ils retiennent enfin quelle adresse a été donnée à quelle prise, ce qui sert ensuite à bloquer les usurpations d'adresse. Sur un réseau public, ne faites jamais confiance au réseau lui-même : c'est le chiffrement (HTTPS, VPN) qui vous protège.

## Et en IPv6 ?

IPv6 a pris une autre voie. Une machine IPv6 n'a pas besoin de serveur pour obtenir une adresse : c'est le **SLAAC** (*Stateless Address Autoconfiguration*), que vous avez vu à la séance [IPv6 pour de vrai](#/livre/ipv6). Le routeur annonce régulièrement le préfixe du réseau, par exemple 2001:db8:1::/64, et chaque machine fabrique elle-même la fin de son adresse.

L'annonce du routeur contient deux drapeaux qui disent s'il faut, en plus, demander quelque chose à un serveur **DHCPv6** :

| Drapeau M | Drapeau O | Ce que fait la machine |
| --- | --- | --- |
| 0 | 0 | SLAAC seul. Le serveur DNS est donné dans l'annonce elle-même (option RDNSS). |
| 0 | 1 | SLAAC pour l'adresse, DHCPv6 seulement pour les autres informations, comme le DNS. On parle de DHCPv6 « sans état ». |
| 1 | — | L'adresse vient d'un serveur DHCPv6, qui tient un registre des baux, comme en IPv4. |

DHCPv6 a ses propres ports (546 pour le client, 547 pour le serveur), et il remplace la diffusion par une adresse de multidiffusion réservée aux serveurs DHCP. Il sert aussi à autre chose de très important : la **délégation de préfixe**. C'est par elle que votre box demande à l'opérateur le bloc d'adresses de toute la maison, par exemple un /56, avant d'en annoncer un morceau sur chaque réseau.

@labo ipv6 vue=echelle node=pc1 titre="L'annonce du routeur, et ses drapeaux"
pc1: rdisc6 eth0 => « Stateful address conf. : No » : le drapeau M est à 0, pas de serveur DHCPv6 pour l'adresse
pc1: ip -6 a => l'adresse fabriquée par la machine elle-même, à partir du préfixe annoncé

Tous les systèmes ne suivent pas ces drapeaux de la même façon. Android, par exemple, ne prend pas son adresse auprès d'un serveur DHCPv6, et compte sur SLAAC. C'est pourquoi les réseaux IPv6 annoncent presque toujours leur préfixe pour SLAAC, même quand ils ont un serveur DHCPv6.

## Ce qu'il faut retenir

- DHCP donne à une machine son **adresse**, son **masque**, sa **passerelle** et son **serveur DNS**, plus d'autres options si besoin.
- Il passe par **UDP**, du port 68 (client) au port 67 (serveur), en **diffusion** tant que le client n'a pas d'adresse.
- Quatre messages : **DISCOVER**, **OFFER**, **REQUEST**, **ACK** (DORA). NAK refuse, RELEASE rend l'adresse.
- L'adresse est prêtée pour un **bail**. Le client le renouvelle à la moitié, directement auprès du serveur.
- Une **réservation** donne toujours la même adresse à une machine, reconnue par sa MAC.
- Un routeur ne transmet pas les diffusions : pour servir plusieurs réseaux, on installe un **relais**. Il écrit son adresse dans **giaddr**, et le serveur choisit la plage du bon réseau.
- Une adresse en **169.254** veut dire qu'aucun serveur DHCP n'a répondu.
- DHCP n'a pas d'authentification : faux serveurs et épuisement se combattent avec le **DHCP snooping** des switchs.
- En IPv6, la machine se fabrique son adresse avec **SLAAC**. **DHCPv6** sert selon les drapeaux M et O de l'annonce, et à la **délégation de préfixe** pour les box.

## Pour vérifier

@quiz
? Pourquoi le premier message DHCP part-il en diffusion, vers 255.255.255.255 ?
- Pour aller plus vite
+ Parce que le client n'a pas encore d'adresse et ne connaît pas celle du serveur
- Parce que DHCP utilise TCP
= Sans adresse ni serveur connu, il ne reste qu'à crier à tout le réseau. Le client envoie depuis 0.0.0.0, port 68, vers le port 67.
? Pourquoi le REQUEST est-il lui aussi envoyé en diffusion ?
- Par erreur dans le protocole
+ Pour que les autres serveurs sachent que leur offre n'a pas été retenue
- Parce que le client a perdu l'adresse du serveur
= S'il y a plusieurs serveurs, chacun voit le choix du client, et reprend son offre s'il n'a pas été choisi.
? Le bail d'une machine dure 12 heures. Quand demande-t-elle à le prolonger pour la première fois ?
- Au bout de 12 heures
+ Au bout de 6 heures, directement auprès de son serveur
- Toutes les minutes
= À la moitié du bail, en unicast. Elle ne passe à la diffusion qu'aux sept huitièmes, si son serveur ne répond pas.
? Un serveur DHCP doit servir un réseau situé derrière un routeur. Que faut-il ?
- Rien, le routeur transmet les DISCOVER
+ Un relais DHCP sur le routeur, et un bloc subnet pour ce réseau dans la configuration du serveur
- Un deuxième serveur DHCP sur ce réseau, obligatoirement
= Le relais transmet en unicast et écrit son adresse dans giaddr. Le serveur reconnaît le réseau à cette adresse, à condition de le connaître.
? Un PC Windows affiche l'adresse 169.254.31.8. Qu'en concluez-vous ?
+ Il n'a reçu aucune réponse DHCP
- Il est derrière un CGNAT
- Il a une adresse publique
= C'est l'adresse de secours qu'un système se donne quand personne ne répond à ses DISCOVER. Cherchez du côté du câble, du Wi-Fi ou du serveur DHCP.

@projet titre="Distribuer les adresses de deux réseaux" questions=4 tp=dhcp,relais

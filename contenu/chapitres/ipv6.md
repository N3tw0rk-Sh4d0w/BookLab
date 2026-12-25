# IPv6 pour de vrai

résumé: Des adresses de 128 bits, assez pour donner une adresse publique à chaque grain de sable : comment les lire, les abréger, comment une machine se fabrique la sienne toute seule, et où en est IPv6 en 2026.

IPv4 manque d'adresses depuis plus de dix ans. Les ingénieurs l'avaient vu venir : dès 1995, ils ont publié la version suivante, **IPv6**. (La version 5 a existé, pour un protocole expérimental de diffusion de voix et de vidéo, et le numéro était donc déjà pris.)

IPv6 n'est pas une simple rallonge d'IPv4. Il en profite pour faire le ménage : plus de diffusion, plus de NAT, une machine qui se configure toute seule. Il est probable que votre téléphone l'utilise en ce moment même, sans que vous l'ayez jamais remarqué.

## 128 bits

Une adresse IPv6 fait **128 bits**, quatre fois plus qu'une adresse IPv4. Cela donne 2¹²⁸ adresses, soit environ 3,4 × 10³⁸ : trois cent quarante milliards de milliards de milliards de milliards. De quoi donner des milliards d'adresses à chaque être humain, à chaque objet, et à chaque objet qui n'existe pas encore.

On l'écrit en **hexadécimal**, en huit groupes de 16 bits (quatre chiffres) séparés par des deux-points :

```
2001:0db8:0000:0000:0000:0000:0000:0080
```

### L'abréger

C'est long. Deux règles permettent de raccourcir l'écriture :

1. dans chaque groupe, on peut **supprimer les zéros de tête** : `0db8` devient `db8`, `0080` devient `80`, `0000` devient `0` ;
2. une seule fois dans l'adresse, une **suite de groupes à zéro** peut être remplacée par `::`.

```
2001:0db8:0000:0000:0000:0000:0000:0080
2001:db8:0:0:0:0:0:80        (règle 1)
2001:db8::80                 (règle 2)
```

Pourquoi une seule fois ? Parce qu'avec deux `::`, on ne saurait plus combien de zéros chacun remplace. Et quand il y a plusieurs suites de zéros, on abrège la plus longue (et la première, en cas d'égalité).

| Adresse complète | Abrégée |
|---|---|
| `fe80:0000:0000:0000:0a00:27ff:fe00:494d` | `fe80::a00:27ff:fe00:494d` |
| `2001:0db8:0001:0000:0000:0000:0000:0001` | `2001:db8:1::1` |
| `0000:0000:0000:0000:0000:0000:0000:0001` | `::1` |
| `2001:0db8:0000:0000:0001:0000:0000:0001` | `2001:db8::1:0:0:1` |

ii [Dans une adresse web] Les deux-points d'une adresse IPv6 se confondent avec celui qui annonce le port. Dans un navigateur ou avec curl, on met donc l'adresse entre crochets : `http://[2001:db8::80]:8080/`.

### Préfixe et masque

Comme en IPv4, une adresse IPv6 se coupe en partie réseau et partie machine, et on écrit la longueur de la partie réseau après une barre : `2001:db8:1::1/64`. Plus de masque écrit en entier, seulement la notation CIDR.

Et en IPv6, presque tous les réseaux locaux font **/64** : 64 bits pour le réseau, 64 bits pour la machine. Un seul réseau local contient donc 2⁶⁴ adresses, soit 18 milliards de milliards. Ça paraît absurde, et c'est voulu : avec autant de place, une machine peut choisir son adresse au hasard sans risque de collision.

Votre fournisseur d'accès ne vous donne pas un /64, mais un bloc plus large : souvent un **/56** (256 réseaux /64) ou un **/48** (65 536 réseaux). De quoi faire un réseau pour la maison, un pour les invités, un pour les objets connectés, sans compter.

## Les familles d'adresses

Une machine IPv6 a presque toujours **plusieurs adresses** en même temps. Il faut savoir les reconnaître :

| Préfixe | Nom | Usage |
|---|---|---|
| `2000::/3` (commencent par 2 ou 3) | **Globale** | Unique au monde, joignable sur Internet. L'équivalent d'une adresse publique. |
| `fe80::/10` | **Locale au lien** (_link-local_) | Toute carte IPv6 en a une, fabriquée seule au démarrage. Elle ne sert que sur le réseau local, et ne franchit jamais un routeur. |
| `fd00::/8` | **Locale unique** (ULA) | Pour un réseau interne qui ne doit pas être joint d'Internet. L'équivalent des adresses privées, mais tirées au hasard pour éviter les doublons. |
| `::1/128` | Boucle locale | Votre propre machine, comme `127.0.0.1` |
| `ff00::/8` | **Multicast** | Un groupe : `ff02::1` (toutes les machines du lien), `ff02::2` (tous les routeurs du lien) |
| `::/128` | Non spécifiée | « Pas encore d'adresse » |
| `2001:db8::/32` | Documentation | Réservée aux exemples. Celles de ce cours en font partie. |

!! [Plus de diffusion] IPv6 n'a **pas** d'adresse de diffusion. Ce qui était envoyé « à tout le monde » en IPv4 est désormais envoyé à un groupe multicast précis, qui ne dérange que les machines concernées. Le protocole ARP, qui criait « Qui a cette adresse ? » à tout le réseau, est remplacé par **NDP** : vous verrez à la séance « ARP, NDP et ICMP » comment il s'y prend.

## Une adresse sans rien demander : SLAAC

En IPv4, une machine qui arrive sur un réseau demande une adresse à un serveur DHCP. En IPv6, elle peut **se la fabriquer elle-même**. C'est l'**autoconfiguration sans état**, ou **SLAAC**. Voici comment ça se passe quand votre portable rejoint le Wi-Fi :

1. la carte se fabrique d'abord une adresse **locale au lien**, en `fe80::`. Elle vérifie que personne d'autre ne l'utilise (on appelle ça la détection d'adresse dupliquée) ;
2. avec cette adresse, elle crie au groupe de tous les routeurs, `ff02::2` : « Y a-t-il un routeur ici ? » ;
3. le routeur répond par une **annonce** (_Router Advertisement_) : « Je suis la passerelle, et le préfixe de ce réseau est `2001:db8:1::/64` » ;
4. la machine colle **64 bits de son choix** derrière ce préfixe. Elle a une adresse globale, et une passerelle. Terminé.

Les routeurs envoient aussi ces annonces d'eux-mêmes, régulièrement : une machine qui écoute patiemment finit par recevoir l'information sans rien demander.

### Comment choisir les 64 bits ?

Les premières versions fabriquaient la partie machine à partir de l'**adresse MAC** de la carte : on coupe la MAC en deux, on glisse `ff:fe` au milieu, et on inverse un bit. C'est la méthode **EUI-64**. Dans le simulateur, vous reconnaîtrez son `ff:fe` caractéristique : `fe80::a00:27ff:fe00:494d` vient de la MAC `08:00:27:00:49:4d`.

Problème : la partie machine devenait la même sur tous les réseaux, à la maison, au travail, au café. Un site web pouvait vous reconnaître partout. Les systèmes modernes ont donc abandonné cette méthode au profit de deux autres :

- une adresse **stable mais secrète**, tirée au hasard pour chaque réseau, qui ne change pas tant qu'on reste sur ce réseau ;
- des adresses **temporaires**, renouvelées régulièrement (souvent chaque jour), utilisées pour les connexions sortantes vers Internet.

C'est pour cela qu'un `ip -6 a` ou un `ipconfig` sur votre vraie machine montre souvent trois ou quatre adresses IPv6 à la fois.

ii [Et DHCPv6 ?] Il existe aussi un DHCP pour IPv6, que les entreprises utilisent pour garder la main sur les adresses distribuées. C'est l'annonce du routeur qui dit aux machines s'il faut l'utiliser. Android, par exemple, ne le prend en charge que partiellement : la plupart des réseaux grand public reposent donc sur SLAAC.

## À vous : un réseau IPv6

Voici un petit réseau tout en IPv6. **Kossi** et **Assiba** sont branchés sur le switch **Ganhi** ; le routeur **Ouémé** les relie au serveur **Ganvié**. Kossi n'a reçu aucune configuration.

@labo ipv6 vue=coupe node=pc1 titre="Une adresse sans rien demander"
pc1: ip -6 a => seule l'adresse locale au lien, en fe80, existe pour l'instant
pc1: rdisc6 eth0 => Kossi sollicite le routeur, qui lui donne le préfixe
pc1: ip -6 a => une adresse globale est apparue, construite sur le préfixe
pc1: ip -6 route => la passerelle est désignée par son adresse en fe80
pc1: ping -c 2 2001:db8:2::80 => et le serveur répond, en IPv6
pc2: ip -6 a => Assiba a entendu la même annonce et s'est configurée aussi

Cliquez sur les lignes de `rdisc6` : chacune est expliquée. Vous y verrez les drapeaux qui disent s'il faut, ou non, un serveur DHCPv6, et la durée de vie de l'adresse.

## IPv4 et IPv6 côte à côte

IPv6 ne remplace pas IPv4 d'un coup : les deux cohabitent, probablement pour encore longtemps. La méthode la plus répandue s'appelle la **double pile** (_dual stack_) : chaque machine a à la fois une adresse IPv4 et une ou plusieurs adresses IPv6, et utilise l'une ou l'autre selon ce que le destinataire comprend.

Quand vous ouvrez un site, votre machine demande au DNS ses deux adresses : l'enregistrement **A** (IPv4) et l'enregistrement **AAAA** (IPv6). Puis elle lance la course : elle tente IPv6, et si la réponse tarde de quelques dizaines de millisecondes, elle tente IPv4 en parallèle et garde le premier qui répond. Cette méthode s'appelle **Happy Eyeballs**, les « yeux heureux », et c'est elle qui fait qu'un réseau IPv6 mal réglé ne vous empêche pas de naviguer.

Certains réseaux vont plus loin et n'utilisent **que** IPv6, surtout chez les opérateurs mobiles. Pour joindre les sites encore en IPv4 seulement, l'opérateur traduit au passage : ce sont les techniques **NAT64**, **DNS64** et **464XLAT**. Votre téléphone s'en accommode sans rien vous demander.

### Où en est-on en 2026 ?

Selon les mesures publiées par Google, à peu près **la moitié** de ses utilisateurs dans le monde s'y connectent en IPv6. Les écarts entre pays sont énormes : plus de 70 % en France, en Allemagne ou en Inde, à peine quelques pour cent dans d'autres pays, dont beaucoup en Afrique, où le déploiement progresse surtout par les réseaux mobiles. Les grands sites (moteurs de recherche, réseaux sociaux, plateformes de vidéo) sont presque tous joignables en IPv6 depuis longtemps.

!! [Pas de NAT, donc un pare-feu] En IPv6, chaque appareil de la maison a une adresse globale, joignable en théorie depuis tout Internet. Ce qui protège vos appareils, ce n'est donc plus le NAT, mais le **pare-feu** de la box, qui bloque par défaut tout ce qui arrive de l'extérieur sans avoir été demandé. Toutes les box sérieuses le font. Vous apprendrez à écrire ces règles au niveau 5.

### Et sur votre vraie machine ?

| Système | Voir ses adresses IPv6 | Tester |
|---|---|---|
| Linux | `ip -6 a`, `ip -6 route` | `ping -6 google.com`, `curl -6 https://…` |
| Windows | `ipconfig` (« Adresse IPv6 », « Adresse IPv6 temporaire ») | `ping -6 google.com` |
| macOS | `ifconfig`, ou les détails du réseau | `ping6 google.com` |
| Tous | — | des sites de test d'IPv6 vous disent si votre connexion le gère |

## Ce qu'il faut retenir

- Une adresse IPv6 fait 128 bits, en huit groupes hexadécimaux. On supprime les zéros de tête, et une seule suite de groupes nuls devient `::`.
- Un réseau local fait presque toujours /64 ; une maison reçoit souvent un /56 ou un /48.
- Globale (2000::/3), locale au lien (fe80::/10), locale unique (fd00::/8), multicast (ff00::/8), boucle (::1) : une machine en a plusieurs à la fois.
- Pas de diffusion en IPv6 : du multicast, et NDP à la place d'ARP.
- Avec SLAAC, le routeur annonce un préfixe, et chaque machine se fabrique son adresse. Les systèmes modernes la tirent au hasard, et en changent régulièrement.
- IPv4 et IPv6 cohabitent (double pile, Happy Eyeballs). Sans NAT, c'est le pare-feu de la box qui protège la maison.

## Projet de la séance

Kossi n'a aucune configuration. Laissez-le se fabriquer une adresse, joignez le serveur en IPv6, et découvrez qui a remplacé ARP.

@tp ipv6

@quiz
? Comment abréger `2001:0db8:0000:0000:0000:0000:0000:0001` ?
- 2001:db8:0:1
+ 2001:db8::1
- 2001:db8::0::1
= On retire les zéros de tête, et on remplace la suite de groupes nuls par ::, une seule fois.
? Une machine a l'adresse `fe80::a00:27ff:fe00:494d`. Qu'en déduisez-vous ?
- Elle est joignable depuis Internet
+ C'est son adresse locale au lien, valable seulement sur son réseau local
- Elle n'a pas de carte réseau
= Toute carte IPv6 en a une en fe80. Elle ne franchit jamais un routeur.
? Comment une machine IPv6 obtient-elle son adresse globale avec SLAAC ?
- Elle la demande à un serveur DHCP
+ Le routeur annonce le préfixe, et la machine y ajoute 64 bits de son choix
- Elle prend l'adresse de la box
= C'est l'autoconfiguration sans état : aucun serveur ne tient la liste des adresses.
? Pourquoi les systèmes modernes n'utilisent-ils plus l'adresse MAC pour fabriquer leur adresse IPv6 ?
+ Parce qu'elle permettrait de reconnaître l'appareil sur tous les réseaux
- Parce que l'adresse MAC est trop courte
- Parce qu'IPv6 interdit les adresses MAC
= La partie machine aurait été la même partout. On la tire donc au hasard, et on en change régulièrement.
? En IPv6, qu'est-ce qui protège les appareils de la maison contre les connexions venues d'Internet ?
- Le NAT de la box
+ Le pare-feu de la box
- L'adresse en fe80
= Il n'y a plus de NAT en IPv6. La box bloque, par son pare-feu, tout ce qui arrive sans avoir été demandé.

@projet titre="Un réseau sans DHCP ni NAT" questions=4 tp=ipv6

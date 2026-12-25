# Les VPN

résumé: Un tunnel chiffré fait croire à deux machines éloignées qu'elles partagent le même réseau. Comment WireGuard emballe un paquet dans un autre, pourquoi une clé publique y remplace à la fois le mot de passe et la table de routage, et comment faire entrer le tunnel dans un pare-feu fermé.

Les sauvegardes du marché d'Edem dorment sur **Lokossa**, une machine louée chez le même hébergeur que Savalou. Lokossa n'a pas d'adresse publique. Elle vit sur un petit réseau privé, 10.0.0.0/24, que seul Savalou touche par sa deuxième carte. C'est voulu : une machine qu'Internet ne peut pas joindre est une machine qu'Internet ne peut pas attaquer.

Le jour où Edem veut récupérer un fichier de sauvegarde, il doit donc passer par Savalou. Se connecter en SSH à Savalou, puis de là à Lokossa, puis copier le fichier deux fois. Ça marche, mais c'est pénible, et chaque nouvel outil (une base de données, une interface Web d'administration) demande un nouveau détour.

Il voudrait plutôt que son portable, à la maison derrière la box Sô, se comporte **comme s'il était branché dans la salle de l'hébergeur**. Taper `ssh 10.0.0.2` et arriver chez Lokossa, directement. C'est exactement ce que fait un **VPN** (*Virtual Private Network*, réseau privé virtuel).

!! [Avant de commencer] Cette séance réutilise beaucoup de choses : [le routage](#/livre/routage) (une route, une passerelle), [le NAT](#/livre/nat) de la box, [UDP](#/livre/couche4), le principe des clés publiques vu avec [TLS](#/livre/tls) et [SSH](#/livre/ssh), et [le pare-feu](#/livre/parefeu) de Savalou.

## Un paquet dans un paquet

L'idée tient en une phrase : on prend un paquet IP entier, en-tête compris, on le chiffre, et on le glisse comme charge utile dans un autre paquet qui, lui, sait traverser Internet.

Le paquet d'Edem vers Lokossa porte une adresse privée, 10.0.0.2. Lâché tel quel sur Internet, il serait jeté par le premier routeur venu : personne là-bas ne sait où est « 10.0.0.2 », et des milliers de réseaux privés utilisent cette même adresse. Le paquet qui l'emballe, en revanche, va de la box d'Edem (82.238.22.47) à Savalou (203.0.113.20), deux adresses publiques que tous les routeurs connaissent. Savalou ouvre l'emballage, retrouve le paquet d'origine et le fait suivre sur son réseau privé.

On appelle ça un **tunnel**. Le mot est trompeur, car rien n'est creusé : il n'y a ni câble ni chemin réservé. Les paquets emballés empruntent les mêmes routes que tout le monde. C'est seulement, vu des deux bouts, comme si un fil reliait les deux machines.

@anim tunnel

Deux mots reviennent tout le temps. L'**encapsulation**, c'est l'emballage. Le **chiffrement** est ce qui rend l'emballage opaque. On peut avoir l'un sans l'autre : certains tunnels (GRE, VXLAN, qu'on retrouvera avec les conteneurs) emballent sans rien cacher, simplement pour transporter un réseau par-dessus un autre. Un VPN, au sens où on l'entend aujourd'hui, fait les deux.

### Ce que voit un curieux

Imaginez quelqu'un qui écoute le trafic quelque part entre la box d'Edem et Savalou : le fournisseur d'accès, un routeur en chemin, le Wi-Fi d'un hôtel. Il voit :

- l'adresse de la box et celle de Savalou ;
- le port UDP de destination (51820) ;
- la taille de chaque paquet et l'heure à laquelle il passe.

Il ne voit ni l'adresse de Lokossa, ni le protocole utilisé à l'intérieur, ni les ports, ni bien sûr le contenu. Pour lui, Edem parle à Savalou, et c'est tout.

ii [Un VPN ne rend pas invisible] Le chiffrement protège ce qui voyage dans le tunnel, pas ce qui se passe aux deux bouts. Savalou, lui, voit tout ce qui sort du tunnel. Retenez-le quand on vous vend un VPN « pour l'anonymat » : vous déplacez votre confiance de votre fournisseur d'accès vers la société qui gère le VPN. Ça peut être un bon choix (sur un Wi-Fi public, par exemple), mais c'est un choix, pas une cape d'invisibilité. Et les sites que vous visitez vous reconnaissent toujours par vos cookies et votre compte.

## IPsec, OpenVPN, WireGuard

Trois familles de VPN se partagent le terrain.

**IPsec** est le plus ancien et le plus normalisé. Il est né dans les années 1990 avec IPv6, puis a été adapté à IPv4. Il chiffre au niveau d'IP lui-même : ses paquets chiffrés portent leur propre numéro de protocole (ESP, le protocole 50), et les clés se négocient par un protocole à part, IKE, sur le port UDP 500. Les routeurs d'entreprise, les pare-feu du commerce et les clouds le parlent tous, ce qui en fait encore le choix habituel pour relier deux bâtiments ou un bureau à un cloud. Sa réputation, en revanche, est celle d'une usine à gaz : des dizaines d'options, des algorithmes à choisir des deux côtés, et des pannes dont les messages d'erreur ne disent presque rien.

**OpenVPN**, sorti en 2001, a pris l'autre chemin : un programme ordinaire, qui tourne hors du noyau et s'appuie sur TLS, le même chiffrement que HTTPS. Il passe partout, même en TCP sur le port 443 quand un réseau bloque tout le reste. Il a longtemps été le VPN des particuliers et des petites structures. Revers de la médaille : chaque paquet fait un aller-retour entre le noyau et le programme, ce qui coûte cher en processeur.

**WireGuard** est le dernier venu. Jason Donenfeld l'a présenté en 2016, et il est entré dans le noyau Linux en 2020 (version 5.6). Son principe : supprimer tous les choix. Une seule suite d'algorithmes, fixée une fois pour toutes (Curve25519 pour l'échange de clés, ChaCha20-Poly1305 pour chiffrer, BLAKE2s pour les empreintes, le tout assemblé selon le cadre Noise). Une configuration qui tient en dix lignes. Et un code assez court, environ 4 000 lignes, pour qu'une seule personne puisse le relire en entier, quand OpenVPN et les implémentations d'IPsec en comptent des centaines de milliers.

Si un jour une faille touche un de ses algorithmes, il n'y aura rien à négocier : on sortira une nouvelle version, et tout le monde changera. C'est un pari, assumé. C'est ce VPN que nous allons monter.

## Deux clés par machine

WireGuard n'a ni compte ni mot de passe. Chaque machine a une **paire de clés** : une privée, qu'elle garde, et une publique, qu'elle donne. Pour que deux machines se parlent, chacune doit connaître la clé publique de l'autre. C'est tout.

@labo vpn vue=coupe node=savalou titre="Fabriquer ses clés"
savalou: apt install wireguard-tools => le module WireGuard est déjà dans le noyau ; il manque les outils pour le régler, wg et wg-quick
savalou: wg genkey | tee /etc/wireguard/privatekey | wg pubkey | tee /etc/wireguard/publickey => une clé privée, enregistrée, puis la clé publique qu'on en déduit
savalou: ls -l /etc/wireguard => les deux fichiers ; la clé privée est lisible par tout le monde
savalou: chmod 600 /etc/wireguard/privatekey => seul root la lit désormais
savalou: cat /etc/wireguard/publickey => celle-là, on peut l'envoyer par courrier, la publier, l'écrire au tableau
edem: sudo apt install wireguard-tools => même chose côté Edem
edem: wg genkey | sudo tee /etc/wireguard/privatekey | wg pubkey | sudo tee /etc/wireguard/publickey => sa paire à lui

Une clé WireGuard fait 32 octets, écrits en base64 sur 44 caractères terminés par `=`. `wg genkey` les tire au hasard. `wg pubkey` calcule la clé publique à partir de la privée ; le calcul inverse est hors de portée, et c'est ce qui permet de publier l'une sans craindre pour l'autre.

La ligne `ls -l` montre un défaut classique : le fichier de clé privée a été créé avec les droits par défaut, lisible par n'importe quel compte de la machine. Sur un vrai Linux, `wg genkey` vous l'aurait d'ailleurs fait remarquer par un avertissement. La parade habituelle consiste à taper `umask 077` avant de fabriquer la clé, ou à corriger après coup avec `chmod 600`.

Chaque machine reconnaît donc ses pairs à leur clé, et rien d'autre. Pas de nom de machine, pas d'adresse. On verra que c'est ce qui rend WireGuard si tranquille quand le portable d'Edem change de réseau.

## Monter le tunnel

Les deux machines ont maintenant échangé leurs clés publiques, et chacune a écrit un petit fichier `/etc/wireguard/wg0.conf`. Celui de Savalou dit, en substance : « je suis 10.8.0.1, j'écoute sur le port 51820, et je connais un pair, dont voici la clé, à qui appartient 10.8.0.2 ». Celui d'Edem : « je suis 10.8.0.2, et mon pair se trouve à 203.0.113.20, port 51820 ; par lui passent 10.8.0.0/24 et 10.0.0.0/24 ».

Le réseau 10.8.0.0/24 est inventé pour l'occasion. C'est le réseau **du tunnel** : une adresse pour chaque bout. Il doit seulement ne pas croiser les réseaux qui existent déjà des deux côtés.

@labo vpn opt=pret vue=echelle node=edem titre="Le premier contact"
savalou: cat /etc/wireguard/wg0.conf => [Interface] décrit Savalou, [Peer] décrit Edem
edem: sudo cat /etc/wireguard/wg0.conf => la même chose, vue de l'autre bout
savalou: wg-quick up wg0 => chaque ligne [#] est une commande que wg-quick lance pour vous
edem: sudo wg-quick up wg0 => une carte, une adresse, et des routes
edem: ping -c 2 10.8.0.1 => à travers le tunnel
edem: sudo wg => l'état du tunnel, côté Edem
savalou: wg => et côté Savalou : il connaît maintenant l'adresse de la box
edem: ip route => deux routes passent par wg0

Regardez bien la vue Échelle au moment du premier ping. Avant même le paquet ICMP, deux messages WireGuard s'échangent : c'est la **poignée de main**. Edem envoie une initiation de 148 octets, Savalou répond par 92 octets, et ce court échange suffit aux deux côtés pour se prouver qu'ils détiennent bien les clés attendues et pour fabriquer une clé de session. Les données suivent aussitôt.

Cette poignée de main est refaite toutes les deux minutes environ tant que le tunnel sert, avec une clé de session toute neuve. Si quelqu'un réussissait un jour à voler une clé de session, il ne lirait que deux minutes de trafic.

### wg-quick, la carte et les routes

`wg-quick` n'est qu'un script de confort. Les lignes qui commencent par `[#]` montrent ce qu'il fait réellement :

1. `ip link add wg0 type wireguard` crée une carte réseau virtuelle. Elle n'a pas de câble ni d'adresse MAC ; tout ce qu'on lui confie part dans le tunnel.
2. `wg setconf` lui donne les clés, le port et les pairs (la partie du fichier que l'outil `wg` comprend).
3. `ip address add` lui donne l'adresse de la section [Interface].
4. `ip link set mtu 1420 up` la met en route, avec une taille maximale de paquet un peu plus petite que d'habitude. On y revient plus loin.
5. Pour chaque réseau listé dans `AllowedIPs` qui n'est pas déjà couvert par l'adresse de la carte, une route vers `wg0`.

La sortie de `wg` se lit ligne par ligne. La plus importante est `latest handshake`. Tant qu'elle n'apparaît pas, le tunnel n'est pas monté, quoi qu'en dise `ip link`. Et `endpoint` montre, côté Savalou, une adresse qu'on ne lui a jamais donnée : celle de la box d'Edem, avec le port choisi par le NAT. Savalou l'a apprise en recevant le premier paquet authentifié.

## AllowedIPs, l'idée maîtresse

Dans la configuration, une ligne fait presque tout le travail : `AllowedIPs`. Elle sert dans les deux sens.

**À l'envoi**, c'est une table de routage. Quand un paquet entre dans `wg0` vers 10.0.0.2, WireGuard cherche quel pair possède cette adresse dans ses AllowedIPs, et le chiffre pour lui. Avec un seul pair, la question paraît idiote. Avec dix (le portable d'Edem, celui de sa sœur, le bureau de Cotonou), c'est elle qui décide qui reçoit quoi.

**À la réception**, c'est un contrôle d'identité. Un paquet arrive, déchiffré avec la clé d'Edem ; WireGuard regarde son adresse source. Si elle ne fait pas partie des AllowedIPs d'Edem, le paquet est jeté. Edem ne peut donc pas se faire passer pour une autre machine du tunnel, même en trafiquant ses propres paquets.

Les auteurs de WireGuard appellent ça le **routage par clé** (*cryptokey routing*). Une adresse est liée à une clé, et une clé à une adresse.

@labo vpn opt=pret vue=echelle node=edem titre="Une adresse qui ne correspond plus"
savalou: wg-quick up wg0 => on remonte le tunnel
edem: sudo wg-quick up wg0 => des deux côtés
edem: ping -c 1 10.8.0.1 => tout va bien
savalou: wg set wg0 peer RXOyq88/JsUqfUeGUWl73hNISDgb/QwSQgM68TtNzqY= allowed-ips 10.8.0.99/32 => Savalou n'attribue plus 10.8.0.2 à la clé d'Edem
edem: ping -c 2 -W 1 10.8.0.1 => le tunnel tient, la clé est bonne, et pourtant
savalou: wg show wg0 allowed-ips => la clé d'Edem et ce qu'elle a le droit d'utiliser

Dans la vue Échelle, les paquets chiffrés arrivent bien à Savalou, qui les déchiffre… puis les jette, sans un mot. Rien dans `ping`, rien dans un journal. C'est déroutant les premières fois, mais c'est logique : le paquet porte la source 10.8.0.2, que la clé d'Edem n'a plus le droit d'utiliser.

Quand un tunnel est monté (handshake récent) mais que rien ne passe, la première chose à relire, ce sont les AllowedIPs des deux côtés.

## Ce qui passe sur le fil

Allons voir de plus près, avec tcpdump, ce qu'emporte le câble d'Edem, puis ce qui passe sur la carte du tunnel. Cette fois, on vise Lokossa elle-même, au-delà de Savalou.

@labo vpn opt=pret vue=trame node=edem titre="Deux captures, un seul ping"
savalou: sysctl -w net.ipv4.ip_forward=1 => Savalou accepte de relayer d'une carte à l'autre
savalou: wg-quick up wg0 => le tunnel côté hébergeur
edem: sudo wg-quick up wg0 => et côté maison
edem: sudo tcpdump -n -c 2 -i eth0 udp port 51820 & sleep 0.1; ping -c 1 10.0.0.2 => sur la vraie carte : de l'UDP, rien d'autre
edem: sudo tcpdump -n -c 2 -i wg0 & sleep 0.1; ping -c 1 10.0.0.2 => sur la carte du tunnel : le ping, en clair
edem: sudo tcpdump -n -X -c 1 -i eth0 udp port 51820 & sleep 0.1; ping -c 1 10.0.0.2 => le contenu, octet par octet : illisible
edem: ip link show wg0 => mtu 1420

Sur `eth0`, on ne voit qu'un datagramme UDP de 128 octets vers Savalou, et un autre qui revient. Sur `wg0`, on voit le ping ordinaire, de 10.8.0.2 à 10.0.0.2. C'est le même paquet, avant et après l'emballage.

Les 128 octets se comptent sans peine. Le paquet du ping fait 84 octets (20 d'en-tête IP, 8 d'ICMP, 56 de données). WireGuard le complète jusqu'au multiple de 16 suivant, 96, pour brouiller un peu les tailles. Il ajoute 16 octets d'en-tête (le type de message, le numéro de la session, un compteur) et 16 octets de signature qui prouvent que rien n'a été modifié en route. 96 + 16 + 16 = 128.

### Pourquoi 1420

Chaque paquet qui entre dans le tunnel en ressort plus gros : 32 octets de WireGuard, 8 d'UDP, et un nouvel en-tête IP, 20 octets en IPv4, 40 en IPv6. Au pire, 80 octets de plus. Or la plupart des liens d'Internet n'acceptent pas plus de 1500 octets par paquet. Un paquet de 1500 octets qui entrerait dans `wg0` donnerait un paquet emballé de 1580, trop gros pour passer.

wg-quick règle donc la carte du tunnel à 1500 − 80 = 1420. Les programmes qui l'utilisent fabriquent des paquets à cette taille, et l'emballage tient dans les 1500 du vrai réseau.

Sur certaines connexions (la fibre en PPPoE, la 4G, un autre tunnel en dessous), le vrai réseau n'offre même pas 1500 octets. Le symptôme est un grand classique : le ping passe, SSH se connecte, mais une page Web lourde ou un `scp` se fige au milieu. On baisse alors la ligne `MTU =` dans la section [Interface], à 1380 ou 1280, jusqu'à ce que ça passe.

### Le chemin du retour

Le ping vers Lokossa a demandé une ligne de plus que le ping vers Savalou : `ip_forward`. Sans elle, Savalou reçoit le paquet par `wg0`, voit qu'il est destiné à une autre machine, et le jette, comme toute machine qui n'est pas un routeur. Le TP vous fera constater la différence.

Il y a une deuxième condition, qui passe ici inaperçue : Lokossa doit savoir répondre. Elle reçoit un paquet de 10.8.0.2, une adresse qu'elle ne connaît pas, et envoie la réponse à sa passerelle. Il se trouve que sa passerelle est Savalou, qui sait que 10.8.0.0/24 est derrière `wg0`. Tout va bien.

Dans une entreprise où la passerelle du réseau privé serait un autre routeur, la réponse partirait vers ce routeur, qui n'aurait aucune idée de 10.8.0.0/24 et l'enverrait vers Internet. Deux solutions : ajouter sur ce routeur une route « 10.8.0.0/24 via la machine VPN », ou faire faire du NAT à la machine VPN, pour que les paquets semblent venir d'elle. La première est plus propre, la seconde ne demande rien à personne.

## Une clé de travers

Que se passe-t-il quand Savalou ne connaît pas la clé d'Edem ? On peut le simuler en retirant le pair.

@labo vpn opt=pret vue=echelle node=edem titre="Le port qui ne répond à personne"
savalou: wg-quick up wg0 => Savalou attend sur le port 51820
savalou: wg set wg0 peer RXOyq88/JsUqfUeGUWl73hNISDgb/QwSQgM68TtNzqY= remove => il oublie la clé d'Edem
edem: sudo wg-quick up wg0 => Edem, lui, n'a rien changé
edem: ping -c 2 -W 1 10.8.0.1 => aucune réponse
edem: sudo wg => pas de « latest handshake » : 148 octets envoyés, rien reçu
savalou: wg => plus de pair du tout
savalou: tcpdump -n -c 1 -i eth0 udp port 51820 => le message d'Edem arrive bien, toutes les cinq secondes

Savalou reçoit l'initiation, ne reconnaît pas la clé, et ne répond **rien**. Pas de message d'erreur, pas de « refusé ». Du point de vue d'Edem, c'est comme si Savalou n'existait pas. Côté Edem, WireGuard réessaie toutes les cinq secondes, puis abandonne au bout d'une minute et demie jusqu'au prochain paquet à envoyer.

Ce silence est voulu. Un robot qui balaye Internet à la recherche de ports ouverts n'obtient aucune réponse du port 51820, qu'il y ait un WireGuard derrière ou pas. Il ne peut même pas savoir qu'un VPN tourne là. Comparez avec SSH, qui annonce sa version à quiconque se connecte.

Pour le dépannage, retenez le symptôme : **« transfer: 0 B received » et pas de handshake**. Les causes probables, dans l'ordre : une clé publique mal recopiée (d'un côté ou de l'autre), un pare-feu qui bloque le port UDP, un `Endpoint` erroné. Le pare-feu, justement, nous attend.

## Le tunnel et le pare-feu

À la séance précédente, Savalou a reçu un pare-feu fermé par défaut. Remettons-le en place, et voyons ce qu'il pense du tunnel.

@labo vpn opt=pret vue=coupe node=savalou titre="Une porte pour le tunnel"
savalou: sed -i 's/edm/edem/' /root/parefeu.nft => la coquille de la séance précédente, corrigée
savalou: nft -f /root/parefeu.nft => le pare-feu de Savalou, politique drop
savalou: wg-quick up wg0 => le tunnel côté Savalou
edem: sudo wg-quick up wg0 => côté Edem
edem: ping -c 1 -W 2 10.8.0.1 => rien
savalou: journalctl -k -n 2 => le pare-feu a jeté un datagramme vers le port 51820
savalou: nft insert rule inet filter input udp dport 51820 accept => on ouvre le port de WireGuard, en tête de chaîne
edem: ping -c 4 10.8.0.1 => la poignée de main suivante passe ; les premiers paquets attendaient
edem: ssh -o ConnectTimeout=3 -o StrictHostKeyChecking=accept-new admin@10.8.0.1 hostname => SSH par le tunnel : rien ne répond
savalou: nft insert rule inet filter input iifname wg0 tcp dport ssh accept => SSH accepté, s'il arrive par wg0
edem: ssh -o StrictHostKeyChecking=accept-new admin@10.8.0.1 hostname => cette fois, ça passe (vue de Savalou par une nouvelle adresse, sa clé est retenue une seconde fois)
savalou: nft list chain inet filter input => les deux nouvelles règles en haut

Deux portes, et non une seule.

La première laisse entrer les datagrammes UDP vers 51820. Ouvrir ce port au monde entier n'a rien d'inquiétant, au contraire de l'ancien port SSH : WireGuard ne répond qu'aux clés qu'il connaît, et le robot de la séance précédente n'en tirerait rien.

La seconde est plus subtile. Une fois déchiffré, le paquet SSH d'Edem **repasse par le pare-feu**, comme s'il venait d'arriver par la carte `wg0`, avec pour source 10.8.0.2. Or la règle SSH existante n'accepte que 82.238.22.47, l'adresse de la box. Le paquet tombe sur la politique, et il est jeté. D'où la règle `iifname wg0 tcp dport ssh accept`.

C'est une bonne nouvelle : le pare-feu garde la main sur ce qui sort du tunnel. Un VPN n'est pas un passe-droit, et on peut décider, pour chaque pair, à quoi il a droit.

Pour aller jusqu'à Lokossa, il manque encore la chaîne **forward**, qui a la politique drop elle aussi : c'est la dernière étape du TP.

## D'autres formes de VPN

Le montage d'Edem est un **accès distant** : un portable qui rejoint un réseau. On peut aussi relier deux réseaux entiers, **de site à site**. Imaginez que le marché ouvre une annexe à Parakou, avec son propre réseau 192.168.20.0/24 et une petite machine Linux en guise de routeur. Sa configuration ressemblerait à ceci :

```
[Interface]
Address = 10.8.0.3/24
PrivateKey = (clé privée du routeur de Parakou)

[Peer]
PublicKey = (clé publique de Savalou)
Endpoint = savalou.reseau.fr:51820
AllowedIPs = 10.8.0.0/24, 10.0.0.0/24
PersistentKeepalive = 25
```

Et côté Savalou, un pair de plus, avec `AllowedIPs = 10.8.0.3/32, 192.168.20.0/24`. Toutes les machines de Parakou, qui ont pour passerelle ce routeur, atteignent Lokossa sans rien installer. C'est la même configuration que celle d'Edem, à une ligne près : ce qui change, c'est qu'un **réseau entier** se trouve derrière le pair.

### Keepalive : garder la porte entrouverte

La ligne `PersistentKeepalive = 25` est dans la configuration d'Edem depuis le début. Elle vient du NAT. La box Sô garde en mémoire chaque échange UDP qui passe par elle, mais seulement quelques dizaines de secondes. Passé ce délai sans paquet, elle oublie l'association, et un paquet que Savalou enverrait vers la box ne trouverait plus personne.

Tant qu'Edem parle le premier, aucun souci. Mais si Savalou devait joindre Edem de lui-même, il lui faudrait que le passage reste ouvert. D'où ce petit paquet vide, envoyé toutes les 25 secondes. Une machine qui a une adresse publique, comme Savalou, n'en a pas besoin.

### Un tunnel qui suit le portable

Fermez le capot du portable, prenez le train jusqu'à Cotonou, connectez-vous au Wi-Fi d'un café. L'adresse publique d'Edem a changé. Pour IPsec ou OpenVPN, c'est souvent une nouvelle connexion à négocier. WireGuard, lui, ne s'en soucie pas. Le prochain paquet authentifié qui arrive à Savalou porte une nouvelle adresse source, et Savalou met simplement à jour l'`endpoint` de ce pair. Une session SSH ouverte avant le départ peut survivre au voyage.

C'est encore une conséquence du routage par clé : Savalou reconnaît Edem à sa clé, pas à son adresse.

### Tout le trafic, ou seulement une partie ?

Le tunnel d'Edem ne transporte que ce qui va vers 10.8.0.0/24 et 10.0.0.0/24. Le reste (YouTube, la banque, les mises à jour) continue de passer directement par la box. C'est ce qu'on appelle un **tunnel partiel** (*split tunnel*).

Avec `AllowedIPs = 0.0.0.0/0, ::/0`, au contraire, **tout** passe par le tunnel : c'est ce que font les VPN commerciaux, et les VPN d'entreprise quand l'employeur veut que tout le trafic passe par son pare-feu. wg-quick doit alors ruser, puisque la route par défaut vers `wg0` emporterait aussi les paquets chiffrés destinés à Savalou eux-mêmes, et le tunnel se mordrait la queue. Il marque ses propres paquets et ajoute une deuxième table de routage, avec des règles (`ip rule`) qui choisissent la table selon la marque.

ii [Une limite du simulateur] Le simulateur ne gère pas encore ces règles de routage. Si vous essayez `AllowedIPs = 0.0.0.0/0` avec wg-quick, il refuse, et le dit. Sur un vrai Linux, ça fonctionne.

### Les réseaux maillés

Avec trois ou quatre machines, on gère les clés à la main. Avec cinquante portables, cela devient un métier. Des services comme **Tailscale**, **NetBird** ou **ZeroTier** (et **Headscale**, un serveur libre qui fait le travail de Tailscale chez soi) automatisent tout. Chaque machine se connecte avec le compte de l'entreprise, un serveur central distribue les clés publiques, et chaque machine monte un tunnel WireGuard **directement** vers chacune des autres : c'est un réseau **maillé** (*mesh*), sans serveur par lequel tout devrait passer.

Le plus astucieux est ailleurs : la plupart de ces machines sont derrière un NAT, parfois deux, et aucune ne peut joindre l'autre directement. Ces outils utilisent la technique vue avec le NAT, où les deux côtés envoient un paquet en même temps pour s'ouvrir mutuellement le passage. Et quand ça échoue, ils font transiter le trafic chiffré par un relais.

### Plusieurs liens, un seul réseau : le SD-WAN

Prenez maintenant une entreprise avec un siège et une dizaine d'agences. Chaque agence a une fibre, et une box 4G de secours chez un autre opérateur, parce qu'une seule ligne finit toujours par tomber un jour de clôture. Monter et surveiller à la main vingt tunnels sur deux liens chacun, c'est beaucoup.

Le **SD-WAN** (*software-defined WAN*) automatise ce travail. Un boîtier, ou une simple machine, est posé dans chaque site. Il monte des tunnels chiffrés (IPsec ou WireGuard) vers les autres sites, sur **tous** les liens disponibles à la fois. Il mesure en permanence la latence, la perte et la gigue de chacun. Puis il envoie chaque type de trafic sur le meilleur lien du moment, selon des règles écrites une seule fois, sur une console centrale : la visioconférence et la caisse sur le lien le plus stable, les sauvegardes sur le moins cher. Quand la fibre tombe, tout bascule sur la 4G en quelques secondes, sans que personne ne touche à rien.

Beaucoup d'entreprises ont ainsi remplacé de coûteuses liaisons louées par des accès Internet ordinaires, chez deux opérateurs différents. Les offres commerciales y ajoutent souvent des fonctions de sécurité assurées depuis le cloud ; on parle alors de **SASE**. Sous l'étiquette, rien de magique : des tunnels, des tables de routage, des mesures, et des règles de choix. Tout ce que vous connaissez déjà.

ee [Ce qui a changé depuis 2013] En 2013, un VPN d'entreprise voulait dire un boîtier IPsec ou OpenVPN, un logiciel client à installer et des réglages que personne ne comprenait. Les particuliers utilisaient encore souvent **PPTP**, un protocole de Microsoft dont le chiffrement était cassé depuis des années ; Apple l'a retiré de ses systèmes en 2016. Les révélations d'Edward Snowden, la même année 2013, ont lancé la mode des VPN grand public. WireGuard, entré dans Linux en 2020 puis adopté par Windows, macOS, Android et iOS, a tout simplifié : les VPN commerciaux l'utilisent presque tous, Cloudflare en a fait la base de son service WARP, et les réseaux maillés ont remplacé dans beaucoup d'entreprises le « VPN central » par lequel tout passait. On parle aussi de **zéro confiance** (*zero trust*) : au lieu de faire confiance à quiconque est « dans le réseau », on vérifie l'identité à chaque accès, machine par machine.

cc [Aller plus loin] Un tunnel WireGuard peut transporter IPv6 aussi bien qu'IPv4, et il peut lui-même voyager sur IPv6 : il suffit d'ajouter des adresses de l'autre famille dans `Address` et `AllowedIPs`. Une **clé partagée** (`PresharedKey`, fabriquée avec `wg genpsk`) ajoute une deuxième couche de secret, prévue pour le jour où les ordinateurs quantiques sauraient casser Curve25519. Pour démarrer le tunnel au boot, `systemctl enable wg-quick@wg0` suffit. Et les sections `PostUp` et `PreDown` du fichier permettent de lancer une commande (une règle de pare-feu, par exemple) à la montée et à la descente du tunnel.

## À vous de jouer

Le TP reprend tout dans l'ordre réel : Savalou monté à la main, pièce par pièce, pour voir le rôle de chaque commande ; Edem avec un fichier et wg-quick, comme on le fait d'habitude ; puis le relais vers Lokossa, et enfin le pare-feu, qu'il faut convaincre de laisser passer le tunnel sans rien ouvrir de plus.

@tp vpn

## Ce qu'il faut retenir

- Un VPN emballe des paquets IP entiers, chiffrés, dans d'autres paquets qui savent traverser Internet. Vu des deux bouts, c'est comme si un fil reliait les machines ; vu d'Internet, on ne voit que deux adresses publiques qui échangent de l'UDP.
- WireGuard identifie chaque machine par une paire de clés. La clé privée ne quitte jamais sa machine (`chmod 600`), la clé publique se recopie chez le pair.
- `AllowedIPs` sert à l'envoi (vers quel pair chiffrer un paquet) et à la réception (quelles adresses source ce pair a le droit d'utiliser). Un tunnel monté où rien ne passe, c'est souvent elle.
- `wg` montre l'état réel du tunnel : sans `latest handshake`, il n'est pas monté. WireGuard ne répond jamais à une clé inconnue, ce qui le rend invisible aux robots, mais rend aussi les erreurs silencieuses.
- La carte du tunnel a une MTU de 1420, pour que l'emballage tienne dans les 1500 octets du réseau.
- Pour atteindre les machines derrière le serveur VPN, il faut `ip_forward`, une route de retour, et un pare-feu qui laisse passer : le port UDP du tunnel en input, et ce qui sort du tunnel, en input comme en forward.
- `PersistentKeepalive` garde ouvert le passage dans un NAT. Un tunnel partiel ne transporte que les réseaux listés, un tunnel complet transporte tout.

## Projet

@quiz
? Un curieux écoute le trafic entre la box d'Edem et Savalou pendant qu'Edem se connecte en SSH à Lokossa par le tunnel. Que peut-il savoir ?
- Qu'Edem utilise SSH vers 10.0.0.2
+ Que la box et Savalou échangent des datagrammes UDP sur le port 51820, et leur taille
- Rien du tout, même pas les adresses
= Le paquet d'origine, adresses et ports compris, est chiffré dans la charge utile. L'emballage, lui, est un datagramme UDP ordinaire : ses adresses, son port et sa taille restent visibles, sinon il ne pourrait pas être acheminé.
? Le tunnel est monté (wg affiche un « latest handshake » récent) mais le ping vers 10.8.0.1 ne revient pas. Où chercher en premier ?
+ Dans les AllowedIPs des deux côtés
- Dans les clés publiques : l'une est forcément fausse
- Dans le port UDP, sûrement bloqué
= Une poignée de main réussie prouve que les clés sont bonnes et que le port est ouvert. Si les paquets arrivent mais sont jetés en silence, c'est en général que leur adresse source ne fait pas partie des AllowedIPs du pair, ou que la destination n'est attribuée à aucun pair.
? Savalou ne connaît pas la clé publique d'Edem. Que reçoit Edem quand il tente de monter le tunnel ?
- Un message « clé inconnue »
- Un message ICMP « port inaccessible »
+ Rien du tout
= WireGuard ne répond jamais à un message qu'il ne peut pas authentifier. C'est ce qui le rend invisible aux robots qui balaient Internet, et c'est aussi ce qui rend ce genre d'erreur muet : seule l'absence de « latest handshake » le trahit.
? Pourquoi wg-quick règle-t-il la carte wg0 sur une MTU de 1420 ?
- Parce que WireGuard ne sait pas chiffrer plus de 1420 octets
+ Pour que le paquet, une fois emballé (jusqu'à 80 octets de plus), tienne dans les 1500 octets du réseau
- Pour laisser de la place à l'en-tête TCP
= L'emballage ajoute 32 octets de WireGuard, 8 d'UDP et 20 ou 40 d'IP. Au pire 80 : 1500 − 80 = 1420.
? Edem atteint 10.8.0.1, mais pas Lokossa (10.0.0.2), qui est derrière Savalou. Le tunnel et les AllowedIPs sont corrects. Que manque-t-il sur Savalou ?
- Une deuxième carte WireGuard pour Lokossa
+ L'autorisation de relayer les paquets (ip_forward), et un pare-feu qui l'accepte dans la chaîne forward
- Rien, c'est Lokossa qui doit installer WireGuard
= Sorti du tunnel, le paquet vers 10.0.0.2 doit traverser Savalou comme un routeur. Il faut donc net.ipv4.ip_forward=1, une chaîne forward qui l'accepte, et que Lokossa sache renvoyer la réponse vers Savalou (ici, c'est sa passerelle).
? Pourquoi le portable d'Edem a-t-il « PersistentKeepalive = 25 » dans sa configuration, alors que Savalou n'en a pas besoin ?
- Pour renouveler les clés plus souvent
+ Parce qu'Edem est derrière un NAT, qui oublie un passage UDP resté trop longtemps sans trafic
- Pour que Savalou sache qu'Edem est toujours allumé
= La box ne garde l'association adresse-port que quelques dizaines de secondes. Un paquet vide toutes les 25 secondes la maintient ouverte, pour que Savalou puisse toujours joindre Edem. Savalou, qui a une adresse publique, n'a pas ce problème.

@projet titre="Un tunnel jusqu'aux sauvegardes" questions=6 tp=vpn

# La méthode de dépannage

résumé: Dépanner un vrai réseau, c'est mener une enquête : délimiter, chercher ce qui a changé, poser une hypothèse, la soumettre à un test qui peut dire non, réparer, vérifier, puis écrire. Avec les bons outils à chaque couche, les tests qui mentent, et dix pannes tirées de la vie réelle. Puis le projet du niveau : sécuriser le réseau de la Calebasse.

Au niveau 3, vous avez appris à monter les couches : la carte, l'adresse, la passerelle, Internet, le DNS, le port, le service. Cette échelle suffit pour un câble débranché ou un DNS mal écrit, et elle restera votre premier réflexe.

Seulement, les pannes de la vraie vie se présentent rarement aussi proprement. Elles arrivent avec une histoire, souvent fausse (« je n'ai rien touché »). Elles touchent une machine sur trois, le matin seulement, ou « depuis la coupure de courant ». Parfois deux petits défauts s'additionnent. Et il arrive qu'un test réussisse alors que tout est cassé, ce qui est bien pire qu'un test qui échoue.

Cette séance vous donne trois choses. D'abord une méthode qui tient même quand l'histoire est fausse. Ensuite, à chaque couche, l'outil qui **prouve** au lieu de suggérer. Enfin dix pannes, rangées de la plus simple à la plus sournoise. Le projet du niveau termine la séance : vous reprendrez le réseau de la Calebasse et vous le rendrez solide.

!! [Avant de commencer] Gardez sous la main le tableau des messages d'erreur de la séance [récapitulative](#/livre/recap). Vous aurez aussi besoin de `tcpdump` ([Observer le réseau](#/livre/observer)), de nftables ([Le pare-feu](#/livre/parefeu)) et des protections du switch ([Attaques et défenses](#/livre/attaques)).

## Une panne est une enquête

Un bon dépanneur ressemble moins à un mécanicien qu'à un enquêteur. Il ne commence pas par démonter le moteur : il écoute le témoin, va voir les lieux, puis cherche ce qui a changé. Voici le déroulé, que vous allez appliquer dix fois dans cette séance.

1. **Constater soi-même.** Ce qu'on vous raconte est un témoignage, pas un fait. Reproduisez le symptôme, sur la machine qui pose problème, avec une commande précise. Notez le message exact.
2. **Délimiter.** Qui est touché, et qui ne l'est pas ? Quoi exactement ? Depuis quand ? Cette étape élimine en deux minutes la moitié des suspects.
3. **Chercher ce qui a changé.** Un réseau qui marchait hier et ne marche plus aujourd'hui a subi un changement. Trouvez-le, et vous tenez souvent la cause.
4. **Formuler une hypothèse.** Une seule, précise : « la route par défaut a disparu », pas « c'est le réseau ».
5. **La soumettre à un test qui peut dire non.** Un bon test ne confirme pas ce que vous croyez : il pourrait vous donner tort. S'il ne le fait pas, l'hypothèse tient.
6. **Réparer la cause**, une seule modification à la fois.
7. **Vérifier depuis la place de l'utilisateur**, avec le test du début. Puis vérifier que la réparation tiendra au prochain redémarrage.
8. **Écrire ce qui s'est passé**, en quelques lignes, pour la prochaine fois.

Les étapes 2 et 3 sont celles que l'on saute, et ce sont elles qui font gagner le plus de temps.

## Délimiter avant de chercher

Le périmètre d'une panne en dit long. Avant de taper la moindre commande de diagnostic, posez les questions de ce tableau. Chaque réponse désigne un coupable probable.

| Ce que vous constatez | Où chercher en premier |
|---|---|
| Une seule machine est touchée, ses voisines vont bien | cette machine : sa configuration, son câble, sa prise sur le switch |
| Toutes les machines d'un même switch ou d'un même VLAN | le switch, le VLAN, la passerelle de ce réseau |
| Tout le monde, mais seulement vers Internet | le routeur, sa traduction d'adresses, la ligne, l'opérateur |
| Par l'adresse IP ça marche, par le nom non | le DNS |
| Un site s'ouvre, un autre non | ce site-là, ou l'enregistrement DNS de ce nom-là |
| Depuis l'intérieur oui, depuis Internet non | la redirection de port, le pare-feu d'entrée, le DNS public |
| Lent la première fois, rapide ensuite | le DNS (un serveur mort en tête de liste) |
| Une fois sur deux, sans logique apparente | deux équipements qui se disputent une adresse, ou deux chemins dont l'un est cassé |
| Depuis un redémarrage | un réglage fait à la main et jamais enregistré |
| Depuis un déménagement, ou un nouvel appareil | la prise, son VLAN, l'appareil qu'on vient de brancher |

Le geste le plus rentable de tout le dépannage est le suivant : **comparer avec une machine qui marche**. Si le poste d'Afi fonctionne et pas celui de Codjo, mettez leurs réglages côte à côte. La différence saute aux yeux bien plus vite qu'une erreur qu'on cherche dans le vide.

@labo bureau opt=calme vue=reseau node=codjo titre="Deux postes côte à côte"
codjo: ip -br a => l'adresse de Codjo
afi: ip -br a => celle d'Afi : même réseau, autre numéro
codjo: ip r => les routes de Codjo
afi: ip r => celles d'Afi : elles doivent se ressembler ligne à ligne
codjo: cat /etc/resolv.conf => à qui Codjo pose ses questions DNS
afi: cat /etc/resolv.conf => et Afi

Ici les deux postes sont sains, et leurs sorties ne diffèrent que par l'adresse. Retenez cette image : le jour où une ligne de plus, ou de moins, apparaîtra chez l'un des deux, vous l'aurez repérée en dix secondes.

## Qu'est-ce qui a changé ?

« Je n'ai rien touché. » C'est souvent vrai, et cela ne veut pas dire que rien n'a changé. Les réseaux changent tout seuls, ou par la main de quelqu'un d'autre :

- **une coupure de courant**, et les machines redémarrent avec ce qui est écrit sur leur disque, pas avec ce qui était en mémoire ;
- **un bail DHCP** qui se renouvelle et apporte de nouveaux réglages ;
- **une durée de vie qui expire** : un enregistrement DNS en cache, un certificat, une entrée ARP ;
- **une mise à jour** qui remplace un fichier de configuration ;
- **un collègue** qui « fait le ménage », branche sa borne Wi-Fi ou change de bureau ;
- **un script** trouvé sur un forum ou une clé USB, lancé « pour voir ».

Les journaux sont vos témoins les plus fiables, parce qu'ils ne se souviennent pas mal. `journalctl -k` montre les messages du noyau : une carte qui tombe, une adresse en double, un paquet refusé par le pare-feu. `journalctl -u ssh` (ou `dnsmasq`, ou `apache2`) raconte la vie d'un service. Et `uptime` répond à une question qu'on oublie toujours de poser : depuis quand cette machine tourne-t-elle ? Si la réponse est « 4 minutes », vous savez ce qui a changé.

xx [Le test qui répare] Certaines commandes de diagnostic modifient ce qu'elles regardent. Un `dhclient` redemande une adresse, un `systemctl restart` vide un cache, un `ip neigh flush` oublie les voisins. Si la panne disparaît après, vous ne saurez jamais quelle était la cause. Relevez l'état d'abord (`ip a`, `ip r`, `ip neigh`, le journal), agissez ensuite.

## Un test qui peut dire non

Supposons que Codjo n'a plus Internet et que vous soupçonnez le DNS. Si vous lancez `ping www.reseau.fr` et qu'il échoue, cela ne prouve rien : il échouerait aussi bien si la route avait disparu. Lancez plutôt `ping 203.0.113.6`. S'il répond, le routage va bien et votre hypothèse tient. S'il ne répond pas, elle tombe, et vous savez où chercher. Ce test-là pouvait vous donner tort, et c'est pour ça qu'il est utile.

Quelques commandes sont faites pour trancher ainsi.

`ip route get` pose au noyau la seule question qui compte : « ce paquet, par où le ferais-tu partir ? ». Lire la table de routage ne suffit pas toujours, car il faut savoir laquelle des lignes l'emporte. Le noyau, lui, le sait.

@labo bureau opt=calme vue=reseau node=codjo titre="Par où partirait ce paquet ?"
codjo: ip route get 203.0.113.6 => vers Internet : par la passerelle 192.168.1.1
codjo: ip route get 192.168.1.11 => vers un voisin : directement, sans passerelle
codjo: arping -c 2 192.168.1.1 => qui répond vraiment pour l'adresse de la passerelle ?
codjo: ip neigh => les cartes que Codjo connaît maintenant, avec leurs adresses MAC

`arping` ressemble à `ping`, mais il pose la question ARP : « qui a cette adresse IP ? ». Il affiche chaque réponse. Une seule adresse MAC, c'est normal. Deux adresses MAC différentes pour la même adresse IP, c'est un conflit, et vous le verrez dans l'une des pannes.

La technique la plus puissante consiste à **capturer des deux côtés**. Quand un paquet se perd dans une boîte (un routeur, un pare-feu), on écoute à l'entrée et à la sortie de cette boîte. Trois cas seulement sont possibles :

| Entrée | Sortie | Conclusion |
|---|---|---|
| le paquet passe | rien | la boîte le jette ou ne sait pas où l'envoyer : routage, `ip_forward`, pare-feu |
| le paquet passe | il passe, mais rien ne revient | le problème est plus loin, ou le paquet est sorti sous une adresse que personne ne sait joindre |
| le paquet passe | il passe, la réponse revient à la sortie, mais pas à l'entrée | la boîte bloque le retour : pare-feu à états, traduction d'adresses |

@labo bureau opt=calme vue=echelle node=couffo titre="Les deux bouts du fil"
codjo: ping -c 6 203.0.113.6 > /dev/null & => Codjo envoie des pings, en arrière-plan
couffo: sudo tcpdump -n -i eth0 -c 2 icmp => côté bureau : l'adresse privée de Codjo
couffo: sudo tcpdump -n -i eth1 -c 2 icmp => côté Internet : la même conversation, sous l'adresse publique de Couffo

Comparez les deux captures. À l'entrée, le ping vient de 192.168.1.10. À la sortie, il vient de 82.238.22.60 : Couffo a traduit l'adresse source, et la réponse fait le chemin inverse. Le jour où vous verrez sortir 192.168.1.10 tel quel sur eth1, vous saurez que la traduction d'adresses a disparu.

## Les tests qui mentent

Un test qui échoue vous met sur une piste. Un test qui réussit à tort vous en éloigne, et c'est bien plus dangereux. Voici ceux qui trompent le plus souvent.

**Le ping qui répond, mais pas la bonne machine.** `ping 192.168.1.1` dit seulement que *quelqu'un* porte cette adresse. Si un portable s'est attribué l'adresse du routeur, le ping répond très vite, et la connexion à Internet ne marche pas. Vérifiez **qui** a répondu : l'adresse MAC dans `ip neigh`, ou `arping`.

**L'ARP qui répond, et le ping qui ne revient pas.** Linux répond aux questions ARP pour toutes ses adresses, sur toutes ses cartes. Une machine branchée dans le mauvais VLAN peut donc obtenir la MAC du routeur, puis attendre en vain la réponse à son ping, partie par un autre chemin.

**Le cache.** Une réponse DNS, une entrée ARP, une page dans le navigateur : tout ce qui a été gardé en mémoire peut être périmé. `dig www.reseau.fr` interroge votre résolveur habituel, qui a peut-être une vieille réponse en réserve. `dig @9.9.9.9 www.reseau.fr` pose la même question à quelqu'un d'autre. Si les deux réponses diffèrent, le cache est votre suspect.

**« Chez moi, ça marche. »** Chez vous, ce n'est pas le même résolveur DNS, pas la même route, parfois pas la même version d'IP. `curl -4` et `curl -6` forcent l'une ou l'autre. Une machine qui passe en IPv6 quand l'autre passe en IPv4 ne fait pas le même chemin.

**Le ping qui passe, et le reste qui casse.** Un pare-feu peut laisser passer l'ICMP et jeter le TCP. Un lien peut transporter les petits paquets et perdre les gros (un problème de MTU). Testez avec le protocole et la taille qui vous intéressent vraiment : `nc -zv` pour un port, `curl` pour un site.

ee [Dans le simulateur] Les vues « Réseau » et « Échelle » montrent qui a répondu à quoi. Quand un ping réussit alors que rien d'autre ne marche, rejouez-le et regardez la machine qui renvoie la réponse : c'est souvent là que tout se dénoue.

## Les outils, couche par couche

Le tableau du niveau 3 posait des questions simples. Celui-ci ajoute les outils qui permettent de prouver, et ceux du switch, du pare-feu et des services.

| Couche | Ce que vous voulez savoir | Outil |
|---|---|---|
| 1 | La carte voit-elle un signal ? À quelle vitesse ? | `ip -br link`, `ethtool eth0` |
| 1-2 | Des trames perdues ou abîmées ? | `ip -s link show eth0` (colonnes `errors` et `dropped`) |
| 2 | Sur quelle prise est cette carte ? Dans quel VLAN ? Coupée ? | `show mac address-table`, `show vlan`, `show interfaces status` |
| 2-3 | Qui porte cette adresse IP ? Plusieurs cartes ? | `ip neigh`, `arping -c 2` |
| 3 | Quelle adresse, quelle route, laquelle gagne ? | `ip -br a`, `ip r`, `ip route get` |
| 3 | Jusqu'où va le paquet ? | `ping`, `traceroute -n`, `mtr` |
| 3 | Cette machine route-t-elle ? | `sysctl net.ipv4.ip_forward` |
| filtre | Qu'est-ce qui est jeté, et par quelle règle ? | `nft list ruleset` (les compteurs), `iptables -L -n -v`, `journalctl -k` |
| traduction | L'adresse est-elle traduite ? | `iptables -t nat -L -n -v`, `conntrack -L` |
| 4 | Qui écoute, et sur quelle adresse ? | `ss -tulnp` |
| 4 | Ce port est-il joignable d'ici ? | `nc -zv`, et `nmap` depuis l'extérieur |
| DNS | À qui je demande, et que répond-il ? | `cat /etc/resolv.conf`, `dig`, `dig @autre`, `dig +trace` |
| 7 | Que répond le service, et pourquoi ? | `curl -v`, `openssl s_client`, `journalctl -u service` |
| partout | Que se passe-t-il vraiment sur le fil ? | `tcpdump -n -i …`, des deux côtés |

Remarquez la colonne de `ss -tulnp` : `0.0.0.0:53` et `127.0.0.1:53` ne veulent pas dire la même chose. La première adresse écoute sur toutes les cartes, la seconde seulement sur la machine elle-même. Beaucoup de « ça marche en local, pas depuis le réseau » se lisent là.

## Réparer, vérifier, écrire

**Réparez la cause, pas le symptôme.** Si une borne Wi-Fi apportée de la maison distribue de fausses adresses, couper sa prise rend le service tout de suite. Mais la vraie réparation, c'est d'empêcher que cela recommence (le DHCP snooping), et d'expliquer au propriétaire de la borne ce qu'elle a causé.

**Vérifiez avec le test du début**, depuis la machine de l'utilisateur, pas depuis la vôtre. Une réparation que l'on n'a vérifiée que depuis le routeur n'est pas vérifiée.

**Faites durer la réparation.** Une commande tapée au clavier vit en mémoire. Au redémarrage suivant, elle s'efface, et la panne revient, souvent la nuit et souvent quand vous êtes loin. Pour chaque réglage, il y a un endroit où l'écrire :

| Réglage fait à la main | Ce qui le fait durer |
|---|---|
| `ip addr add`, `ip route add` | la configuration du réseau : `/etc/network/interfaces`, NetworkManager ou systemd-networkd |
| `sysctl -w` | une ligne dans `/etc/sysctl.conf` ou dans un fichier de `/etc/sysctl.d/` |
| `iptables …` | `iptables-save` dans `/etc/iptables/rules.v4`, relu par le paquet iptables-persistent |
| `nft …` | `/etc/nftables.conf`, et `systemctl enable nftables` |
| un service lancé à la main | `systemctl enable` |
| la configuration d'un switch | `write memory` (ou `copy running-config startup-config`) |

@labo bureau opt=calme vue=reseau node=couffo titre="Ce qui survivra à la prochaine coupure"
couffo: uptime => depuis quand Couffo tourne
couffo: sysctl net.ipv4.ip_forward => Couffo route-t-il, en ce moment ?
couffo: grep ip_forward /etc/sysctl.conf => et au prochain démarrage ?
couffo: sudo iptables-save -t nat => la traduction d'adresses, telle qu'on l'enregistrerait

**Écrivez.** Cinq lignes suffisent, dans un fichier partagé ou un cahier. Elles vous feront gagner une heure la prochaine fois, et elles aideront la personne qui vous remplacera.

```
Date      : 13 janvier, 9 h 40
Symptôme  : plus d'Internet au bureau, sauf sur Couffo
Cause     : ip_forward à 0 après la coupure de la nuit (réglé à la main en 2025, jamais enregistré)
Correction: sysctl -w, puis la ligne décommentée dans /etc/sysctl.conf
Pour que ça ne revienne pas : vérifier sysctl.conf après chaque changement sur Couffo
```

Ce compte rendu ne cherche pas de coupable. Il décrit ce qui s'est passé et ce qu'on change pour que ça ne se reproduise pas. Les équipes qui travaillent bien appellent ça un *post-mortem* sans reproche : si chacun craint d'être accusé, plus personne ne dit ce qu'il a touché, et toutes les enquêtes deviennent longues.

**Rangez et étiquetez les câbles.** C'est la même discipline, appliquée au matériel. Dans une armoire où personne n'a noté quel câble va où, retrouver la prise d'un bureau prend une heure, et on débranche parfois le mauvais. Dans une armoire rangée, chaque câble porte une étiquette, la même aux deux bouts, et le plan est scotché à l'intérieur de la porte.

@photo armoire-en-desordre | Une armoire que tout le monde a modifiée et que personne n'a documentée

@photo panneau-de-brassage | La même chose, câblée avec soin : les câbles sont regroupés en faisceaux et suivent tous le même chemin

cc Pour aller plus loin. **nftrace** suit un paquet règle par règle dans nftables : ajoutez `meta nftrace set 1` à une règle, puis lancez `nft monitor trace`. **dropwatch** et **pwru** disent où, dans le noyau Linux, un paquet a été jeté. Wireshark a un panneau « Expert Information » qui signale les retransmissions, les fenêtres pleines et les réponses sans question. Enfin, cherchez « PMTUD black hole » : c'est la panne où les petits paquets passent et les gros disparaissent, parce qu'un pare-feu jette les messages ICMP « Fragmentation needed ». C'est l'une des plus difficiles à diagnostiquer.

## Une semaine de pannes

Voici dix pannes. Elles sont toutes tirées de situations qui arrivent pour de vrai, dans de petits réseaux comme ceux du cours. Chacune a un objectif et une aide, et vous pouvez toujours afficher la solution. Essayez d'abord sans : délimitez, cherchez ce qui a changé, puis testez une hypothèse.

**Panne 6.** Lundi, au bureau du marché. Afi a voulu couper son Wi-Fi, s'est trompée de carte, puis l'a rallumée. La carte est revenue, et pourtant rien ne marche.

@tp panne6

**Panne 7.** La nuit dernière, une coupure de courant a fait redémarrer tout le bureau. Ce matin, personne n'a Internet, sauf Couffo, le routeur lui-même. Pensez à la question « depuis quand ? ».

@tp panne7

**Panne 8.** Hier soir, quelqu'un a « fait le ménage » dans le pare-feu de Couffo. Le routage marche, les paquets sortent. Mais rien ne revient. C'est le moment de capturer des deux côtés.

@tp panne8

**Panne 9.** Codjo ne se plaint pas d'une panne, mais d'une lenteur : chaque nouveau site met trois secondes à s'ouvrir, et ensuite tout va vite. Une seule machine, un symptôme qui ne touche que le premier accès : relisez le tableau du périmètre.

@tp panne9

**Panne 10.** Au maquis, cette fois. Un site a changé d'hébergeur hier soir. Partout ailleurs, il marche. Chez Sèna, il reste introuvable. Comparez deux résolveurs.

@tp panne10

**Panne 11.** Codjo a lancé un vieux script trouvé sur une clé USB. Il joint Couffo, il ne joint plus Internet. La table de routage dit tout, à condition de savoir laquelle de ses lignes l'emporte.

@tp panne11

**Panne 12.** Dans un autre bâtiment, celui des VLAN : Assiba, de la comptabilité, a changé de bureau. Même portable, même adresse, même câble. Plus rien ne marche. Ce que montre `ip neigh` est étrange, et c'est précisément un indice.

@tp panne12

**Panne 13.** Sur Savalou, le serveur loué d'Edem. Le pare-feu posé hier laisse bien entrer les visiteurs. Mais ce matin, le serveur ne sait plus rien demander lui-même, pas même un nom.

@tp panne13

**Panne 14.** À la Calebasse. Certains membres n'ont plus rien, d'autres vont très bien. Il n'y a aucun intrus cette fois, juste quelqu'un qui voulait rendre service.

@tp panne14

**Panne 15.** Retour au bureau. Afi a suivi un conseil trouvé sur un forum et a mis son poste « en adresse fixe ». Depuis, c'est Codjo qui n'a plus Internet. Et sa passerelle répond au ping, très vite même. Trop vite ?

@tp panne15

Si vous avez fait les dix, relisez vos notes. Vous verrez que trois questions ont suffi presque à chaque fois : qui est touché, qu'est-ce qui a changé, et qui a vraiment répondu.

## Projet du niveau : la Calebasse, pour de bon

Depuis l'histoire de l'intrus, la Calebasse vous a confié son réseau. Le gérant ne vous demande pas de tout refaire, il veut que ce qui s'est passé ne puisse plus se reproduire, et que rien d'autre ne traîne. C'est le travail que l'on fait en arrivant dans n'importe quelle petite entreprise, et il suit toujours le même ordre.

**Regarder de l'extérieur.** Qu'est-ce qu'un inconnu sur Internet voit de vous ? Vous allez le demander à `nmap`, depuis une machine qui vous appartient, hors de chez vous. Ce qu'il trouve est exactement ce que trouvent les robots qui balaient Internet jour et nuit.

**Regarder de l'intérieur.** Qu'est-ce qui écoute, sur quelle carte, et qu'est-ce qui filtre ? Un service qui n'a besoin que du réseau local ne doit pas écouter sur la carte tournée vers Internet. On le corrige à la source, dans sa configuration, avant même de penser au pare-feu.

**Fermer par défaut.** Un pare-feu « tout fermé sauf… », sur le routeur cette fois. Un routeur filtre deux choses : ce qui lui est destiné (la chaîne *input*) et ce qui le traverse (la chaîne *forward*). Les deux méritent une politique `drop`.

**Protéger les prises.** Ce que vous avez appris face à l'intrus, appliqué une bonne fois : DHCP snooping, inspection ARP, sécurité de port, et les prises inutilisées coupées.

**Tout faire durer, puis tout revérifier.** Chaque réglage enregistré, chaque utilisateur testé depuis sa place, et le regard extérieur rejoué à la fin.

xx [Un piège, nommé d'avance] Sur une Debian récente, `iptables` range ses règles dans nftables. Le fichier `/etc/nftables.conf` commence d'habitude par `flush ruleset`, qui vide tout nftables, y compris la traduction d'adresses posée avec iptables. Si vous chargez un pare-feu qui l'oublie, toute la Calebasse perd Internet d'un coup. Décrivez donc la traduction d'adresses dans le même fichier que le reste.

@tp securiser

Ce projet ne rend pas la Calebasse invulnérable. Il ferme ce qui était grand ouvert. La suite se ferait dans cet ordre :
- des clés SSH à la place des mots de passe, sur Sota comme sur Dogbo ;
- un VPN WireGuard pour les membres qui travaillent de chez eux, plutôt qu'une redirection de port ;
- des sauvegardes de Dogbo stockées hors des murs ;
- un VLAN pour les invités, séparé de celui des membres ;
- les mises à jour, et une surveillance qui prévient quand quelque chose change.

## Ce qu'il faut retenir

- Un dépannage est une enquête. Il faut d'abord **constater** soi-même, **délimiter** (qui, quoi, depuis quand), puis **chercher ce qui a changé** avant de chercher ce qui est cassé.
- Comparer avec une machine qui marche est souvent le chemin le plus court.
- Un bon test peut vous donner tort. `ip route get`, `arping`, `dig @autre` et une capture des deux côtés d'une boîte tranchent au lieu de suggérer.
- Méfiez-vous des tests qui réussissent : un ping peut être servi par la mauvaise machine, une réponse peut venir d'un cache, et un « chez moi ça marche » ne prend pas le même chemin.
- Relevez l'état avant d'agir, réparez la cause, vérifiez depuis la place de l'utilisateur.
- Ce qui est tapé au clavier s'efface au redémarrage : `sysctl.conf`, `nftables.conf` + `systemctl enable`, `write memory`.
- Écrivez cinq lignes après chaque panne, sans chercher de coupable.

## Projet

@quiz
? Toutes les machines d'un bureau ont perdu Internet depuis une coupure de courant. Le routeur, lui, navigue sans problème. Quelle cause est la plus probable ?
- Le câble de la ligne Internet s'est abîmé
+ Un réglage du routeur fait à la main, jamais enregistré, comme le routage des paquets (ip_forward)
- Le serveur DNS de l'opérateur est en panne
= Le routeur joint Internet : la ligne et le DNS vont bien. Ce qu'il ne fait plus, c'est transmettre les paquets des autres. Un symptôme qui apparaît après un redémarrage désigne presque toujours un réglage qui n'existait qu'en mémoire.
? Un poste ouvre chaque nouveau site avec trois secondes de retard, puis tout va vite. Les autres postes n'ont rien. Où regardez-vous d'abord ?
- Le câble du poste
+ La liste des serveurs DNS du poste, dans /etc/resolv.conf
- La table de routage du routeur
= Un seul poste touché : c'est sa configuration. Un retard au premier accès seulement : c'est ce qui ne sert qu'une fois par nom, la résolution DNS. Un serveur mort en tête de liste fait attendre chaque nouvelle question.
? Un poste a deux routes par défaut, l'une avec metric 100 vers le bon routeur, l'autre sans métrique vers une adresse qui n'existe plus. Que fait le noyau ?
- Il essaie les deux, à tour de rôle
- Il prend la plus récente
+ Il prend celle qui a la plus petite métrique, ici celle sans métrique (qui vaut 0)
= Une route sans métrique vaut 0, la plus petite possible. Tout part vers l'adresse disparue. ip route get le montre en une ligne.
? Codjo n'a plus Internet. Pourtant, son ping vers la passerelle 192.168.1.1 répond. arping -c 2 192.168.1.1 reçoit des réponses de deux adresses MAC différentes. Qu'en concluez-vous ?
- La passerelle a deux cartes, c'est normal
+ Une autre machine porte la même adresse que la passerelle, et c'est peut-être elle qui répond
- Le switch duplique les trames
= Deux cartes pour une seule adresse IP : c'est un conflit. Le ping répondait, mais pas forcément par le routeur. Il faut toujours vérifier qui a répondu.
? Vous capturez sur un routeur. Les pings du bureau arrivent bien sur sa carte côté bureau, et repartent sur sa carte côté Internet avec l'adresse source 192.168.1.10. Aucune réponse ne revient. Que manque-t-il ?
- Une route par défaut sur le poste
+ La traduction d'adresses (MASQUERADE) sur la carte côté Internet
- L'ouverture du port 80 dans le pare-feu
= Une adresse privée n'est joignable par personne sur Internet : la réponse ne peut pas revenir. Sans traduction, le paquet sort bien, mais rien ne revient.
? Vous voulez savoir ce qu'un inconnu sur Internet voit du réseau de la Calebasse. D'où lancez-vous nmap ?
- Depuis Sota, le routeur lui-même
- Depuis le poste de Sèna, dans l'espace
+ Depuis une machine à vous, située hors de la Calebasse
= Depuis l'intérieur, vous verriez ce que voit un membre, pas ce que voit Internet : le pare-feu ne traite pas de la même façon ce qui arrive par eth0 et ce qui arrive par eth1. Et n'analysez jamais un réseau qui n'est pas le vôtre sans autorisation.
? Le fichier /etc/nftables.conf du routeur commence par flush ruleset. Le NAT, lui, avait été posé avec iptables. Que se passe-t-il quand vous chargez ce fichier, s'il ne décrit pas la traduction d'adresses ?
- Rien : iptables et nftables sont indépendants
+ La règle MASQUERADE disparaît avec le reste, et le réseau perd Internet
- nft refuse de charger le fichier
= Sur une Debian récente, iptables range ses règles dans nftables. flush ruleset les efface donc aussi. Décrire le NAT dans le même fichier évite la surprise.

@projet titre="La Calebasse, pour de bon" questions=7 tp=securiser,panne6,panne7,panne8,panne9,panne10,panne11,panne12,panne13,panne14,panne15

# Boucles et spanning tree

résumé: Deux câbles entre deux switchs, et tout le réseau s'écroule en quelques secondes. Voici pourquoi, comment le spanning tree l'empêche, et comment faire travailler deux câbles ensemble sans danger.

Dans une entreprise, on aime la redondance : deux câbles entre deux switchs, c'est l'assurance que si l'un est arraché par un coup de chaise, l'autre prend le relais. Idée excellente. Sauf que si on branche ce second câble sans précaution, le réseau entier tombe en quelques secondes, et pas seulement chez ceux qui sont branchés sur ces deux switchs : chez tout le monde.

C'est l'un des accidents les plus célèbres des réseaux locaux. Il arrive aussi sans le vouloir : un stagiaire qui trouve un câble qui pend dans une salle de réunion et le branche dans la deuxième prise murale, « pour ranger ».

## Pourquoi une boucle tue un réseau

Rappelez-vous deux règles des séances précédentes :

- un switch envoie une trame de **diffusion** (ou une trame dont il ne connaît pas le destinataire) sur **toutes** ses autres prises ;
- une trame Ethernet n'a **aucune date de péremption**. Rien, dans son en-tête, ne compte combien de switchs elle a traversés.

Prenons deux switchs reliés par deux câbles. Une machine pose une question ARP, envoyée à tout le monde. Le premier switch la recopie sur ses deux câbles. Le second switch reçoit donc deux copies, et renvoie chacune… par l'autre câble, vers le premier switch. Qui les renvoie encore. Et ainsi de suite, sans fin, à la vitesse du câble.

En quelques millisecondes, les câbles sont saturés de copies de la même trame : c'est la **tempête de diffusion** (_broadcast storm_). Chaque machine du réseau reçoit ces trames par milliers et doit les examiner : les processeurs s'emballent. Les switchs, eux, voient l'adresse de l'expéditeur arriver tantôt par une prise, tantôt par l'autre, et réécrivent leur table sans arrêt. Plus rien ne passe.

Vous voulez voir ? Le simulateur est là pour ça : provoquez la tempête, arrêtez-la, puis empêchez-la.

@tp boucle

ii [Couche 2 contre couche 3] Un paquet IP, lui, porte un compteur, le TTL, que chaque routeur diminue de 1. Quand il atteint 0, le paquet meurt. Une boucle entre routeurs est donc un problème, mais pas une catastrophe : les paquets finissent par mourir. La trame Ethernet n'a pas cette protection, d'où la nécessité d'un mécanisme spécial.

## Le spanning tree

En 1985, Radia Perlman, ingénieure chez DEC, invente l'algorithme qui va sauver les réseaux locaux : le **spanning tree**, ou **arbre couvrant**. L'idée est simple : on garde tous les câbles branchés, mais les switchs se mettent d'accord pour en **bloquer** juste assez pour qu'il n'y ait plus aucune boucle. Il reste un seul chemin entre deux points quelconques : un arbre. Et si un câble actif tombe, on débloque un câble de secours. Elle en a même tiré un petit poème, _Algorhyme_, qui commence par « I think that I shall never see / a graph more lovely than a tree ».

Le protocole s'appelle **STP** (_Spanning Tree Protocol_, norme 802.1D). Les switchs échangent pour cela de petits messages, les **BPDU**, toutes les deux secondes, envoyés à une adresse de groupe réservée : `01:80:c2:00:00:00`. Voici comment ils construisent l'arbre :

1. **Élire une racine.** Chaque switch a un identifiant : une **priorité** (32 768 par défaut), suivie de son adresse MAC. Celui qui a le plus petit identifiant devient la **racine** de l'arbre. À priorité égale, c'est donc la plus petite adresse MAC qui gagne, souvent celle du switch le plus ancien.
2. **Trouver son meilleur chemin vers la racine.** Chaque autre switch calcule le coût pour atteindre la racine par chacune de ses prises. Le coût dépend du débit : plus un câble est rapide, moins il coûte. La prise du meilleur chemin s'appelle le **port racine**.
3. **Désigner un responsable par câble.** Sur chaque câble entre deux switchs, un seul des deux côtés est chargé de transmettre vers l'aval : le **port désigné**.
4. **Bloquer tout le reste.** Les prises qui ne sont ni racine, ni désignées passent à l'état **bloquant** : elles reçoivent encore les BPDU, pour surveiller, mais ne transmettent plus aucune trame.

Les câbles bloqués restent branchés, prêts à servir. Si un câble actif tombe, les BPDU cessent d'arriver par là, les switchs recalculent l'arbre, et une prise bloquée se rouvre. Après un tel changement, les switchs vident aussi leur table d'adresses : les chemins ont changé, ce qu'ils avaient appris n'est plus valable.

### À vous : un câble de secours

Trois switchs, **Ouando**, **Zongo** et **Tokpa**, sont reliés en ligne. Leurs spanning trees sont actifs. Branchez le câble qui ferme le triangle, regardez quelle prise est mise en réserve, puis provoquez une panne.

@tp stp

!! [Choisir sa racine] Laisser le hasard des adresses MAC choisir la racine, c'est risquer qu'un vieux petit switch, au fond d'un placard, devienne le centre du réseau, et que tout le trafic fasse un détour par lui. Les administrateurs fixent donc la priorité de leur switch principal (par exemple à 4096), pour qu'il soit toujours élu.

### Plus vite : RSTP et MSTP

Le spanning tree d'origine est prudent : après un changement, une prise passe par plusieurs états d'attente avant de transmettre. Il faut de **30 à 50 secondes** pour que le réseau reparte. C'est très long pour un appel vidéo.

- **RSTP** (_Rapid_ STP, norme 802.1w, 2001) fait la même chose en **moins d'une seconde**, grâce à des échanges directs entre voisins au lieu d'attendre des minuteries. C'est lui qui tourne sur la plupart des switchs aujourd'hui.
- **MSTP** (_Multiple_ STP, 802.1s) calcule plusieurs arbres, un par groupe de VLAN. Ainsi, un câble bloqué pour certains VLAN peut servir pour les autres, et aucun câble ne reste inutile.

### Les protections qui vont avec

Sur un switch administrable, on ajoute souvent :

- **les prises d'extrémité** (_edge port_, ou _PortFast_ chez Cisco) pour les prises des ordinateurs : elles passent tout de suite en mode transmission, sans attendre, puisqu'un ordinateur ne crée pas de boucle ;
- **la garde BPDU** (_BPDU guard_) sur ces mêmes prises : si un BPDU y arrive, c'est qu'un switch a été branché là où il ne devait pas, et la prise se coupe aussitôt ;
- **le contrôle des tempêtes** (_storm control_) : au-delà d'un certain nombre de trames de diffusion par seconde, le switch les jette.

## Deux câbles qui travaillent ensemble

Le spanning tree a un défaut : le câble de secours ne fait rien tant que tout va bien. On a payé deux câbles et deux prises, et on n'en utilise qu'un.

L'**agrégation de liens** résout ce problème. On regroupe plusieurs câbles parallèles, entre les deux mêmes appareils, en un seul **lien logique**. Pour le spanning tree comme pour les tables d'adresses, il n'y a plus qu'un seul câble, donc plus de boucle. Mais ce câble a le débit de tous les autres réunis, et si l'un d'eux tombe, le lien continue avec les autres. Le protocole qui négocie ce regroupement s'appelle **LACP** (norme 802.1AX, autrefois 802.3ad). Selon les marques, on parle d'_EtherChannel_, de _port-channel_, de _trunk_ (attention, rien à voir avec les VLAN !) ou de _bond_.

| Avec deux câbles de 1 Gbit/s | Spanning tree | Agrégation (LACP) |
|---|---|---|
| Câbles utilisés | un seul, l'autre attend | les deux |
| Débit total | 1 Gbit/s | 2 Gbit/s, à partager |
| Si un câble tombe | bascule, en moins d'une seconde avec RSTP | le lien continue, à 1 Gbit/s |

!! [Pas plus vite pour un seul téléchargement] Le switch répartit les flux sur les câbles en calculant un numéro à partir des adresses de chaque échange. Une même conversation passe toujours par le même câble, pour que ses trames restent dans l'ordre. Un seul gros téléchargement ne dépasse donc jamais le débit d'un câble ; c'est quand beaucoup de machines parlent en même temps que l'agrégation brille.

Sous Linux, deux cartes réseau se regroupent ainsi :

```
ip link add bond0 type bond mode 802.3ad
ip link set eth0 master bond0
ip link set eth1 master bond0
ip link set bond0 up
```

Beaucoup de NAS et de serveurs ont deux prises réseau justement pour cela.

## Et dans les grands réseaux ?

Les réseaux de bureaux et d'universités utilisent toujours RSTP ou MSTP. Mais dans les grands centres de données, on évite au maximum la couche 2 entre les switchs : chaque switch est aussi un routeur, et tous les chemins servent en même temps, grâce au routage, que vous verrez au niveau 2. Plus de boucle possible, plus de câble qui dort.

Chez vous, les systèmes Wi-Fi mesh savent souvent gérer seuls une borne reliée à la fois par câble et par radio. Mais un câble branché entre deux prises d'un même petit switch non administrable, qui n'a pas de spanning tree, suffit toujours à faire tomber la maison. Si tout s'arrête après avoir « rangé » des câbles, cherchez la boucle.

## Ce qu'il faut retenir

- Une boucle entre switchs fait tourner les trames de diffusion sans fin : c'est la tempête, et tout le réseau tombe.
- La trame Ethernet n'a pas de TTL ; le paquet IP en a un.
- Le spanning tree élit une racine (plus petit identifiant : priorité puis MAC), garde un seul chemin vers elle, et bloque le reste. Il débloque un câble de secours en cas de panne.
- RSTP fait la même chose en moins d'une seconde ; MSTP calcule un arbre par groupe de VLAN.
- L'agrégation de liens (LACP) fait travailler plusieurs câbles ensemble comme un seul, plus rapide et plus sûr.

## Projet de la séance

Vous avez provoqué une tempête, puis installé un câble de secours sans danger. Il reste à vérifier que tout est clair.

@quiz
? Pourquoi une boucle entre deux switchs fait-elle tomber tout le réseau ?
- Parce que les câbles chauffent
+ Parce que les trames de diffusion sont recopiées sans fin, et qu'aucun compteur ne les arrête
- Parce que les adresses MAC se mélangent dans les câbles
= Chaque switch renvoie la diffusion sur toutes ses prises, donc à l'autre, qui la renvoie… La trame Ethernet n'a pas de TTL pour mourir.
? Quel switch devient la racine du spanning tree ?
- Le plus rapide
- Le dernier allumé
+ Celui qui a le plus petit identifiant : priorité, puis adresse MAC
= À priorité égale, c'est la plus petite adresse MAC qui gagne. D'où l'intérêt de fixer la priorité du switch principal.
? Que fait une prise mise en état bloquant par le spanning tree ?
+ Elle écoute les messages du spanning tree, mais ne transmet aucune trame
- Elle se coupe électriquement
- Elle ne laisse passer que les diffusions
= Elle reste branchée et surveille. Si le chemin principal tombe, elle peut se rouvrir.
? Deux câbles de 1 Gbit/s sont agrégés avec LACP. Un seul ordinateur télécharge un gros fichier. À quelle vitesse au mieux ?
- 2 Gbit/s
+ 1 Gbit/s
- 500 Mbit/s
= Une même conversation passe par un seul câble pour garder l'ordre des trames. L'agrégation sert quand beaucoup de conversations ont lieu en même temps.
? Combien de temps met RSTP pour remettre le réseau en route après une panne de câble ?
- Entre 30 et 50 secondes
+ Moins d'une seconde
- Plusieurs minutes
= C'est le spanning tree d'origine qui mettait 30 à 50 secondes. RSTP négocie directement avec ses voisins.

@projet titre="Une boucle, et ce qui la rend inoffensive" questions=4 tp=boucle,stp

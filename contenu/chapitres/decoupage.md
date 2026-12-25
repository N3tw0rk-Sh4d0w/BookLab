# Découper un réseau

résumé: Votre entreprise reçoit un bloc d'adresses. À vous de le partager entre les services, sans gaspiller et sans que deux réseaux se marchent dessus, puis de faire tout ça de tête.

À la séance précédente, chaque réseau avait déjà son adresse et son masque. Dans la vraie vie, c'est vous qui les choisissez. Une entreprise reçoit (ou se réserve) un bloc, par exemple `10.0.0.0/21`, et doit le partager : un réseau pour la comptabilité, un pour l'atelier, un pour les invités, un pour les caméras… Souvenez-vous des VLAN : chacun aura besoin de son propre réseau IP.

Découper correctement, c'est respecter trois contraintes à la fois :

1. chaque sous-réseau doit être assez grand pour ses machines ;
2. deux sous-réseaux ne doivent **jamais se chevaucher** : une même adresse ne peut pas appartenir à deux réseaux ;
3. chaque sous-réseau doit **commencer au bon endroit**, sinon il n'existe tout simplement pas.

C'est la troisième qui fait trébucher tout le monde. Allons-y doucement.

## Combien d'adresses pour combien de machines ?

Un sous-réseau contient toujours une **puissance de 2** d'adresses : 4, 8, 16, 32, 64, 128, 256, 512… C'est le prix à payer pour que la frontière entre partie réseau et partie machine tombe sur un bit. Et il faut retirer deux adresses : celle du réseau et celle de diffusion. Pensez aussi au routeur, qui prend une adresse dans chaque réseau.

La méthode : pour _N_ machines, cherchez la plus petite puissance de 2 qui dépasse **N + 2**.

| Machines à placer (routeur compris) | Adresses nécessaires | Taille du bloc | Masque |
|---|---|---|---|
| jusqu'à 2 | 4 | 4 | /30 |
| jusqu'à 14 | 16 | 16 | /28 |
| jusqu'à 30 | 32 | 32 | /27 |
| jusqu'à 62 | 64 | 64 | /26 |
| jusqu'à 126 | 128 | 128 | /25 |
| jusqu'à 254 | 256 | 256 | /24 |
| jusqu'à 510 | 512 | 512 | /23 |
| jusqu'à 1 022 | 1 024 | 1 024 | /22 |

Le masque se déduit de la taille : un bloc de 2ⁿ adresses a une partie machine de _n_ bits, donc un masque de /(32 − _n_). 64 = 2⁶, donc /26.

!! [Prévoir large] Une entreprise grandit. Un réseau rempli à 95 % le jour de son installation sera plein dans six mois, et changer de plan d'adressage oblige à reconfigurer tout le monde. Prévoyez au moins un tiers de marge, et préférez un /24 qu'on ne remplira jamais à un /26 trop juste.

## La règle d'or : commencer au bon endroit

Un sous-réseau de taille _T_ commence **toujours à un multiple de _T_**, en comptant depuis le début de la plage.

Pourquoi ? Parce que l'adresse du réseau doit avoir toute sa partie machine à 0. Un bloc de 64 adresses (partie machine de 6 bits) ne peut donc commencer que là où les 6 derniers bits valent 0 : à .0, .64, .128 ou .192. `192.168.1.100/26` n'est pas une adresse de réseau : la machine qui calcule trouvera que le réseau de cette adresse commence en réalité à `192.168.1.64`.

| Taille | Départs possibles dans un octet |
|---|---|
| 128 (/25) | 0, 128 |
| 64 (/26) | 0, 64, 128, 192 |
| 32 (/27) | 0, 32, 64, 96, 128… |
| 16 (/28) | 0, 16, 32, 48… |

## La méthode : du plus grand au plus petit

Voici la méthode qui marche à tous les coups :

1. calculez la taille de bloc de chaque sous-réseau ;
2. **triez-les du plus grand au plus petit** ;
3. placez le premier au début de la plage, le suivant juste après, et ainsi de suite.

Le tri fait tout le travail : quand on place les gros blocs en premier, la fin de chaque bloc tombe forcément sur un multiple de la taille des suivants, plus petits. L'alignement est garanti, sans calcul.

Exemple. L'entreprise dispose de `10.0.0.0/21`, soit 2 048 adresses, de `10.0.0.0` à `10.0.7.255`. Il lui faut :

- l'atelier : 900 machines, donc un bloc de 1 024 (/22) ;
- les commerciaux : 200 machines, donc un bloc de 256 (/24) ;
- la direction : 20 machines, donc un bloc de 32 (/27).

On place dans l'ordre : l'atelier en `10.0.0.0/22` (jusqu'à `10.0.3.255`), les commerciaux juste après en `10.0.4.0/24`, la direction en `10.0.5.0/27`. Il reste de la place pour la suite, de `10.0.5.32` à `10.0.7.255`.

Faites glisser les réseaux, ajoutez-en, et regardez ce qui arrive quand on ne respecte pas la règle :

@anim decoupe base=10.0.0.0 p=21 jeux="Atelier:22:0,Commerciaux:24:1024,Direction:27:1280"

### Quand on place mal

Voici une autre entreprise, qui a reçu `192.168.164.0/23` et a placé ses réseaux dans l'ordre où on les lui a demandés : d'abord les commerciaux, puis la direction, puis les secrétaires. Résultat : les secrétaires, un bloc de 128, ont été posés à la suite de la direction, sur une adresse qui n'est pas un multiple de 128. Leur réseau réel déborde sur celui de quelqu'un d'autre.

@anim decoupe base=192.168.164.0 p=23 jeux="Commerciaux:24:0,Direction:28:256,Secrétaires:25:272" titre="Les secrétaires chevauchent quelqu'un"

Appuyez sur « Ranger du plus grand au plus petit » : tout rentre, sans chevauchement.

## Le faire de tête : le nombre magique

Avec un peu d'habitude, on n'a plus besoin du binaire. Le secret tient en un nombre, le **nombre magique** :

1. repérez **l'octet où tombe la frontière** du masque (pour un /20, c'est le troisième : `255.255.240.0`) ;
2. calculez **256 moins la valeur du masque dans cet octet** : 256 − 240 = **16**. C'est le nombre magique ;
3. dans cet octet, les réseaux commencent à tous les multiples du nombre magique : 0, 16, 32, 48, 64…

Pour trouver le réseau de `172.16.37.9/20`, on cherche dans quel bloc de 16 tombe 37 : entre 32 et 48. Le réseau est donc `172.16.32.0`, la diffusion `172.16.47.255` (le bloc suivant, moins un). Exactement ce que donnait le binaire, en deux secondes.

Deux cas faciles à retenir : quand la frontière tombe entre deux octets (/8, /16, /24), il n'y a rien à calculer ; et pour le dernier octet, le nombre magique est directement la taille du bloc (/26 : 256 − 192 = 64).

Essayez la méthode sur vos propres adresses :

@anim magique

## Exercices à volonté

Rien ne remplace l'entraînement. Choisissez un genre d'exercice ; les adresses sont tirées au hasard à chaque fois, et la correction détaille la méthode.

@anim exos

## Un vrai plan d'adressage

Dans une entreprise, le découpage n'est pas qu'un calcul : c'est un document que tout le monde consulte pendant des années. Quelques habitudes de professionnels :

- **une convention lisible** : par exemple `10.<site>.<VLAN>.0/24`. Le réseau `10.2.30.0/24` est alors, sans même ouvrir le document, celui du site 2, VLAN 30. On gaspille des adresses, mais en privé, on en a des millions ;
- **éviter `192.168.0.0/24` et `192.168.1.0/24`** au bureau : ce sont les réseaux de la plupart des box. Le jour où un salarié se connecte par VPN depuis chez lui, les deux réseaux portent la même adresse, et plus rien ne marche ;
- **des petits blocs pour relier les routeurs** : un /31 (ou un /30) par lien suffit ;
- **un tableau à jour**, ou mieux, un outil de gestion d'adresses (on parle d'IPAM, comme le logiciel libre NetBox), qui dit quel réseau sert à quoi et quelle adresse est donnée à qui.

| Réseau | VLAN | Usage | Passerelle |
|---|---|---|---|
| `10.1.10.0/24` | 10 | Comptabilité | `10.1.10.1` |
| `10.1.20.0/24` | 20 | Atelier | `10.1.20.1` |
| `10.1.30.0/24` | 30 | Invités (Wi-Fi) | `10.1.30.1` |
| `10.1.40.0/24` | 40 | Caméras et objets connectés | `10.1.40.1` |
| `10.1.99.0/24` | 99 | Administration des switchs et des bornes | `10.1.99.1` |
| `10.1.255.0/31` | — | Lien entre le routeur du site et celui du siège | — |

### Le chemin inverse : regrouper

Découper sert aussi à **regrouper**. Les réseaux `10.1.0.0/24`, `10.1.1.0/24`, `10.1.2.0/24` et `10.1.3.0/24` se suivent et forment ensemble un bloc aligné de 1 024 adresses : `10.1.0.0/22`. Un routeur éloigné n'a besoin que de cette seule ligne pour atteindre les quatre. C'est l'**agrégation de routes**, et c'est grâce à elle que les routeurs d'Internet n'ont « que » un million de lignes, et non des milliards. Vous en reparlerez à la séance sur le routage.

## Ce qu'il faut retenir

- Un sous-réseau contient une puissance de 2 d'adresses ; il en faut au moins N + 2 pour N machines.
- Un sous-réseau de taille T commence toujours à un multiple de T.
- La méthode sûre : trier du plus grand au plus petit, puis placer à la suite.
- Le nombre magique (256 moins l'octet du masque où tombe la frontière) donne les débuts de réseau sans passer par le binaire.
- Un bon plan d'adressage est lisible, laisse de la marge, et est documenté.

## Projet de la séance

Placez deux machines dans le bon sous-réseau, puis faites-en déménager une. Et entraînez-vous jusqu'à réussir huit exercices du premier coup.

@tp plan

@quiz
? Combien d'adresses faut-il réserver pour un réseau de 50 machines (routeur compris) ?
- 50
- 52
+ 64
= Il faut 52 adresses (50, plus le réseau et la diffusion). La puissance de 2 suivante est 64, soit un /26.
? `192.168.1.96/27` est-il une adresse de réseau valide ?
+ Oui, 96 est un multiple de 32
- Non, il faudrait 192.168.1.64
- Non, un /27 commence toujours à .0
= Un bloc de 32 commence à 0, 32, 64, 96, 128… 96 convient.
? Quel est le nombre magique d'un masque /21 ?
- 4
+ 8
- 21
= /21, c'est 255.255.248.0. La frontière tombe dans le troisième octet : 256 − 248 = 8.
? Dans quel réseau se trouve `10.0.77.5/21` ?
- 10.0.64.0/21
+ 10.0.72.0/21
- 10.0.77.0/21
= Les blocs de 8 du troisième octet : 64, 72, 80… 77 est entre 72 et 80.
? Pourquoi place-t-on les plus gros sous-réseaux en premier ?
- Parce qu'ils sont plus importants
+ Pour que chaque réseau suivant commence automatiquement sur un multiple de sa taille
- Pour économiser des adresses de diffusion
= Les gros blocs finissent toujours sur une frontière que les plus petits peuvent utiliser telle quelle.

@projet titre="Découper sans se marcher dessus" questions=4 tp=plan defis=exos:8

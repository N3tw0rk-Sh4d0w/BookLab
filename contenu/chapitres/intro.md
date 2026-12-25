# Bienvenue à bord

résumé: Ce que vous saurez faire à la fin du parcours, comment se déroule une séance, et votre toute première commande réseau.

Pendant que cette page s'affichait, votre appareil a discuté avec une bonne dizaine de machines. Il a demandé l'adresse d'un serveur à un annuaire, il a frappé à sa porte, il a négocié un code secret pour que personne ne lise la conversation, puis il a réclamé la page, morceau par morceau. Le tout en moins d'une seconde, sans que vous ne voyiez rien.

Ce cours sert à voir tout ça.

## Ce que vous allez apprendre

Au début, il vous suffit de savoir allumer un ordinateur. À la fin, vous saurez :

- expliquer ce qui se passe, étape par étape, entre le moment où vous appuyez sur Entrée et celui où la page apparaît ;
- installer et régler le réseau d'une maison ou d'une petite entreprise : câbles, Wi-Fi, adresses, VLAN ;
- faire tourner les services qui font vivre Internet : attribution des adresses, noms de domaine, sites Web en HTTPS, courrier ;
- protéger un réseau avec un pare-feu, le relier à un autre par un VPN, et repérer une attaque ;
- dépanner avec méthode, au lieu de redémarrer la box en croisant les doigts ;
- vous repérer dans les réseaux d'aujourd'hui : IPv6, Wi-Fi 7, HTTP/3, conteneurs, cloud.

Que vous visiez un métier (administrateur systèmes et réseaux, développeur, cybersécurité, cloud), un examen, ou simplement la fin des disputes familiales autour du Wi-Fi qui « ne marche pas », vous êtes au bon endroit.

## Comment se passe une séance

Le cours est un **parcours** : sept niveaux, du tout premier pas jusqu'au projet final, et dans chaque niveau des **séances** de 20 à 90 minutes. Elles se suivent dans l'ordre, chacune s'appuie sur les précédentes.

Une séance a toujours la même forme :

1. **En haut, les objectifs.** Ce que vous saurez faire en sortant. Pas de surprise.
2. **L'explication**, avec des schémas qui se déroulent pas à pas. Vous avancez à votre rythme, vous revenez en arrière quand vous voulez.
3. **La pratique**, quand vous avez de quoi pratiquer : un réseau simulé, avec de vrais terminaux, sur lequel vous tapez les commandes vous-même.
4. **Le projet de la séance** : des questions et des manipulations vérifiées automatiquement. Réussi, il vous donne une étoile dans le sommaire.

Chaque niveau se termine aussi par un projet plus costaud, qui reprend tout ce que vous venez d'apprendre.

ii [Le bon rythme] Trois séances par semaine, c'est idéal : assez pour ne pas oublier, assez peu pour digérer. À ce rythme, vous faites le tour en quatre mois environ. Rien ne vous empêche d'aller plus vite, mais une séance bien comprise vaut mieux que trois survolées.

## Le simulateur

Pour comprendre un réseau, il faut le voir fonctionner. Or sur une vraie machine, on ne voit presque rien : une commande, une ligne de réponse, c'est tout. Ici, chaque séance qui le demande contient un **réseau simulé** : des machines, des câbles, des switchs, des routeurs, une box, et un terminal pour chaque machine.

Ce n'est pas un dessin animé. Les machines fabriquent de vraies trames, octet par octet, et appliquent les vraies règles des protocoles. Si vous vous trompez d'adresse, le paquet se perd pour de vrai. Et comme tout se passe dans votre navigateur, rien ne sort de votre ordinateur : cassez tout ce que vous voulez, le bouton de remise à zéro est là pour ça.

Essayez tout de suite. Cliquez sur la commande proposée, ou tapez-la vous-même dans le terminal puis appuyez sur Entrée.

@labo deux vue=coupe titre="Votre premier réseau"
koffi: ping -c 1 192.168.0.2 => « Es-tu là ? », une seule fois

Ne cherchez pas à tout comprendre. Regardez simplement le message descendre à l'intérieur de la première machine, traverser le câble, puis remonter dans la seconde. Ensuite, la réponse fait le chemin inverse, et une ligne s'affiche dans le terminal.

Cette ligne, justement, elle a une histoire. Cliquez dessus quand elle porte la marque **?** : le simulateur vous explique chaque morceau, et d'où il vient. À la fin du parcours, vous n'en aurez plus besoin. Pour l'instant, profitez-en.

### Vous repérer dans le simulateur

- Les onglets à droite montrent la même commande sous des angles différents : **Pas à pas** raconte en images, **Coupe** montre l'intérieur des machines, **Réseau** le plan, **Échelle** la conversation dans le temps, **Trame** les octets, **Récit** les étapes en phrases.
- La barre de lecture ralentit, met en pause, avance ou recule d'un pas.
- Le réglage **Expert** ajoute les détails techniques. Laissez-le de côté au début.
- Chaque couche du réseau a sa couleur, la même partout dans le cours. Vous verrez bientôt ce qu'est une couche.

Et si l'envie vous prend de jouer librement, le **Salon de simulation** (dans le menu du haut) vous laisse choisir parmi une vingtaine de réseaux, sans consigne ni note.

## Les encadrés

Trois sortes d'encadrés reviennent tout au long du cours :

ii Un complément utile, un ordre de grandeur, une astuce.

!! Un piège classique, ou une erreur que tout le monde fait au moins une fois.

ee [Avant / aujourd'hui] Une technique qui a changé. On garde l'ancienne quand elle aide à comprendre, ou quand vous risquez encore de la croiser, et on montre ce qui l'a remplacée.

## Projet de la séance

Votre premier projet tient en quelques commandes, mais elles cachent beaucoup de choses. Le TP ci-dessous vous guide étape par étape. Chaque étape se valide toute seule dès que le réseau est vraiment dans l'état demandé : peu importe comment vous y arrivez.

@tp premiers-pas

@projet titre="Vos premiers pas" tp=premiers-pas

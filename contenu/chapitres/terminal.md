# Le terminal sans peur

résumé: Ouvrir un terminal, lire une commande, se faire aider, et connaître les six commandes réseau qui servent tous les jours.

Au cinéma, le terminal, c'est un écran noir couvert de texte vert qui défile, et quelqu'un qui tape à toute vitesse en murmurant « je suis dans le système ». En vrai, c'est beaucoup plus calme : vous écrivez une phrase, la machine vous répond. Une conversation, une ligne à la fois.

Pourquoi les gens du réseau l'aiment-ils autant, alors que tout existe en version avec des boutons ?

- **C'est précis.** Une commande dit exactement ce qu'elle fait, et sa réponse dit exactement ce qui se passe. Pas de petite roue qui tourne sans explication.
- **C'est partout pareil.** Un serveur dans un centre de données n'a ni écran ni souris ; un routeur ou un switch professionnel se règle souvent uniquement en ligne de commande. Le terminal est la seule fenêtre qui s'ouvre sur toutes les machines.
- **Ça se répète et ça s'automatise.** Une commande se copie, se partage dans un message, s'enregistre dans un script qui la rejouera sur cent machines.

Dans ce cours, vous allez taper beaucoup de commandes. Cette séance est là pour que vous le fassiez sans appréhension.

## Ouvrir un terminal

| Système | Comment l'ouvrir |
|---|---|
| Linux | Les touches Ctrl+Alt+T, ou l'application « Terminal » |
| macOS | L'application « Terminal », dans Applications puis Utilitaires |
| Windows | Clic droit sur le bouton Démarrer, puis « Terminal ». Il ouvre PowerShell ; l'ancienne « Invite de commandes » existe toujours |
| Ici | Rien à installer : chaque réseau simulé a un terminal par machine |

Les terminaux de Linux et de macOS se ressemblent beaucoup ; celui de Windows a ses propres commandes. Ce cours vous montre les deux à chaque fois que c'est utile, mais la plupart des serveurs et des équipements réseau tournent sous Linux, et c'est lui qui sert de référence.

## L'invite : la machine attend

Quand le terminal est prêt, il affiche une **invite**, puis un curseur qui clignote. Dans le simulateur, elle ressemble à ceci :

```
root@monpc:~#
```

Elle se lit de gauche à droite : vous êtes l'utilisateur `root`, sur la machine `monpc`, dans votre dossier personnel (`~`). Le `#` final indique que vous êtes **administrateur**. Un utilisateur ordinaire aurait un `$` à la place.

Sous Windows, l'invite indique plutôt le dossier où vous vous trouvez : `PS C:\Users\ama>` dans PowerShell.

!! Dans le simulateur, vous êtes administrateur partout, pour aller plus vite. Sur une vraie machine, on travaille en utilisateur ordinaire, et on ne demande les droits d'administrateur que pour la commande qui en a besoin, en la faisant précéder de `sudo` : `sudo ip link set eth0 up`. Une erreur tapée en administrateur peut couper le réseau de toute la machine.

## Anatomie d'une commande

Une commande, c'est une petite phrase avec une grammaire très stricte. Prenons celle-ci :

```
ping -c 3 192.168.0.254
```

| Morceau | Son nom | Son rôle |
|---|---|---|
| `ping` | le **programme** | ce que vous voulez lancer |
| `-c 3` | une **option**, avec sa valeur | une précision sur la façon de faire : ici, trois demandes seulement |
| `192.168.0.254` | un **argument** | sur quoi travailler : ici, l'adresse à interroger |

Quelques règles à connaître :

- **les espaces séparent les morceaux.** `ping -c3` et `ping -c 3` marchent tous les deux, mais `ping-c 3` est un programme qui n'existe pas ;
- **les options courtes** ont un tiret et une lettre (`-c`), **les longues** deux tirets et un mot (`--count`). Beaucoup de programmes acceptent les deux ;
- **sous Linux, les majuscules comptent** : `ping` marche, `Ping` non. Windows, lui, ne fait pas la différence, et beaucoup de ses options s'écrivent avec une barre oblique, comme `ipconfig /all` (d'autres gardent le tiret, comme `ping -n 3`).

## Se faire aider

Personne ne retient toutes les options de toutes les commandes. Les professionnels passent leur temps à vérifier, et ils ont pour ça quelques réflexes :

| Le réflexe | Ce qu'il fait |
|---|---|
| `man ping` | le manuel complet de la commande (touche `q` pour quitter) |
| `ping --help` ou `ping /?` sous Windows | un résumé rapide des options |
| La touche **Tab** | complète le nom d'une commande ou d'un fichier que vous avez commencé à taper |
| Les flèches **↑** et **↓** | rappellent vos commandes précédentes : inutile de tout retaper |
| **Ctrl+C** | interrompt la commande en cours, par exemple un `ping` qui ne s'arrête jamais |
| **Ctrl+L** | efface l'écran |

Le simulateur ajoute deux aides qui n'existent pas sur une vraie machine : `help`, qui liste les commandes disponibles, et `expliquer`, qui décortique une commande avant que vous la lanciez. Essayez `expliquer ping -c 3 192.168.0.254`.

## Les six commandes du quotidien

Vous allez les retrouver dans presque toutes les séances. Chacune répond à **une question** précise.

| La question | Linux et macOS | Windows |
|---|---|---|
| Quelle est mon adresse, et par où je sors ? | `ip a`, `ip route` | `ipconfig`, `route print` |
| Cette machine est-elle joignable ? | `ping` | `ping` |
| Par quel chemin passent mes paquets ? | `traceroute` | `tracert` |
| Quels programmes écoutent ou discutent sur le réseau ? | `ss` | `netstat` |
| Quelle adresse se cache derrière ce nom ? | `dig` (ou `host`) | `nslookup` |
| Que répond ce serveur Web ? | `curl` | `curl` |

Lancez-les une par une dans la maison simulée. Pour chaque ligne marquée **?**, cliquez : le simulateur vous dit ce qu'elle signifie et d'où elle vient. Gardez l'onglet **Pas à pas** ouvert pour voir ce que chaque commande fait réellement sur le réseau.

@labo maison vue=film node=moi titre="Six commandes, six questions"
moi: ip -br a => mon adresse
moi: ip route => ma porte de sortie
moi: ping -c 2 192.168.0.254 => la box est-elle là ?
moi: traceroute -n www.reseau.fr => par où passe-t-on ?
moi: dig www.reseau.fr => quelle adresse pour ce nom ?
moi: curl -I http://www.reseau.fr/ => que répond le serveur Web ?
www: ss -tlnp => qui écoute sur le serveur ?

Remarquez la différence : `ip a`, `ip route` et `ss` ne font sortir **aucun** paquet. Elles se contentent de lire ce que la machine sait déjà. `ping`, `traceroute`, `dig` et `curl`, elles, envoient des messages et attendent des réponses.

ee [Avant / aujourd'hui] Vous croiserez encore souvent `ifconfig`, `route`, `netstat` et `nslookup` sous Linux, dans de vieux tutoriels. Elles marchent, mais elles ne sont plus installées par défaut et en savent moins que leurs remplaçantes : `ip` pour les deux premières, `ss` pour `netstat`, `dig` pour `nslookup`. Sous Windows, PowerShell propose aussi ses propres commandes, plus longues mais très complètes, comme `Get-NetIPConfiguration` ou `Test-NetConnection`.

## Lire une erreur sans paniquer

Un message d'erreur n'est pas un échec : c'est un indice, souvent très précis. Les quatre plus courants disent chacun une chose différente.

| Le message | Ce qu'il veut dire | Où chercher |
|---|---|---|
| `Name or service not known` | le nom n'a pas pu être traduit en adresse | le nom est mal écrit, ou le serveur de noms ne répond pas |
| `Network is unreachable` | la machine ne sait même pas par où envoyer le paquet | pas d'adresse, ou pas de passerelle par défaut |
| `Connection refused` | la machine a été trouvée, elle a répondu… pour dire que personne n'écoute à cette porte | le programme serveur est arrêté, ou ce n'est pas le bon port |
| Pas de réponse, puis `timeout` | personne n'a répondu du tout | la machine est éteinte, le chemin est coupé, ou un pare-feu jette les paquets |

Retenez surtout la différence entre les deux derniers : un **refus** prouve que le réseau fonctionne jusqu'à la machine ; un **silence** ne prouve rien du tout. Vous verrez, au niveau 5, que cette nuance fait gagner des heures de dépannage.

## Ce qu'il faut retenir

- Le terminal est une conversation : vous tapez une commande, la machine répond.
- Une commande se compose d'un programme, d'options et d'arguments, séparés par des espaces.
- `man`, `--help`, Tab, les flèches et Ctrl+C sont vos meilleurs amis.
- Six commandes pour six questions : `ip`, `ping`, `traceroute`, `ss`, `dig`, `curl` (et leurs équivalents Windows).
- Un message d'erreur est un indice : « refused » et « timeout » ne disent pas du tout la même chose.

## Projet de la séance

Une chasse au trésor, pour finir le niveau 0 en beauté.

@tp terminal

@quiz
? Dans la commande `ping -c 3 192.168.0.254`, que représente `-c 3` ?
- Le programme
+ Une option et sa valeur
- L'adresse de destination
= -c précise combien de demandes envoyer. L'adresse est l'argument.
? Que signifie le `#` à la fin de l'invite `root@monpc:~#` ?
- Que la commande précédente a échoué
+ Que vous êtes administrateur
- Que vous êtes sous Windows
= Un utilisateur ordinaire a un $ à la place.
? Un `ping` ne s'arrête plus. Comment l'interrompre ?
- En tapant exit
+ Avec Ctrl+C
- En fermant le Wi-Fi
= Ctrl+C interrompt la commande en cours, sur Linux, macOS et Windows.
? `curl` affiche « Connection refused ». Qu'en déduisez-vous ?
+ La machine a été jointe, mais aucun programme n'écoute sur ce port
- Le câble est débranché
- Le nom du site est mal écrit
= Pour refuser, il faut bien que la machine ait reçu la demande : le chemin fonctionne.
? Quelle commande montre les programmes qui écoutent sur une machine Linux ?
- `ping`
- `dig`
+ `ss`
= ss -tlnp : les ports en écoute, et le programme derrière chacun.
? Laquelle de ces commandes ne fait sortir aucun paquet sur le réseau ?
+ `ip route`
- `traceroute`
- `curl`
= ip route lit simplement la table de routage que la machine garde en mémoire.

@projet titre="Le terminal sans peur" questions=5 tp=terminal

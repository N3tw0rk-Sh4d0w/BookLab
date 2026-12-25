# SSH, l'accès à distance

résumé: Prendre la main sur une machine qu'on ne verra jamais : vérifier qu'elle est bien celle qu'on croit, y entrer avec une clé plutôt qu'un mot de passe, fermer la porte aux robots, lire ce qu'ils laissent dans le journal, puis faire passer d'autres connexions dans le tunnel chiffré.

Edem s'occupe de la partie technique du petit marché. Jusqu'ici, l'application tournait sur Allada, un serveur partagé de l'hébergeur. Pour la nouvelle version, Edem a loué une machine à soi : **Savalou**, un petit serveur virtuel (on dit souvent VPS, *Virtual Private Server*) dans un centre de données. Quelques minutes après la commande, un courriel arrive : une adresse IP, un nom de compte, un mot de passe provisoire. Pas d'écran, pas de clavier, pas de bouton. Tout ce qu'Edem fera sur cette machine passera par le réseau, et presque tout passera par une seule commande : `ssh`.

Il n'en a pas toujours été ainsi. Dans les années 1980, on administrait les machines à distance avec telnet, rlogin ou rsh, qui envoyaient tout en clair, mot de passe compris. Vous l'avez vu dans la séance sur les applications : un simple tcpdump sur le bon câble, et le mot de passe s'affiche. En 1995, un chercheur de l'université de technologie d'Helsinki, Tatu Ylönen, découvre qu'un programme espion a récolté des milliers de mots de passe sur le réseau de son université. Il écrit dans la foulée un remplaçant chiffré, qu'il appelle *Secure Shell*. Quatre ans plus tard, les développeurs d'OpenBSD en tirent une version libre, **OpenSSH**. C'est elle qui tourne aujourd'hui sur la quasi-totalité des serveurs Linux, sur les routeurs, sur les Raspberry Pi, dans les conteneurs, et même sous Windows depuis 2018. Quand vous poussez du code sur une forge Git, c'est encore SSH qui travaille.

!! [Avant de commencer] Cette séance s'appuie sur [TLS et les certificats](#/livre/tls) : échange de clés, clé publique et clé privée, signature. SSH utilise exactement les mêmes briques, assemblées un peu autrement.

## Ce qui se passe quand vous tapez ssh

Une connexion SSH se construit en trois étages, l'un sur l'autre, au-dessus d'une connexion TCP vers le port 22.

1. **Le transport.** Les deux machines se mettent d'accord sur un secret, comme en TLS, et le serveur prouve son identité avec sa clé de machine. À la fin de cet étage, tout est chiffré.
2. **L'authentification.** C'est à vous de prouver qui vous êtes : avec un mot de passe, ou mieux avec une clé.
3. **La connexion.** Une fois entré, vous ouvrez des canaux à l'intérieur du tunnel : un shell, une commande, une copie de fichier, un tunnel vers un autre service. Plusieurs à la fois si besoin, dans la même connexion TCP.

L'option `-v` fait parler ssh à chaque étape. Le compte `admin` a pour mot de passe provisoire `motdepasse` :

@labo ssh vue=echelle node=edem titre="Une première connexion, en bavard"
edem: ssh -v admin@savalou.reseau.fr hostname => chaque ligne debug1 est une étape de la négociation ; répondez yes, puis donnez le mot de passe

Le début de la conversation se fait en clair. Chaque côté envoie une **bannière** : `SSH-2.0-OpenSSH_10.0p2 Debian-7`. Cette ligne dit la version du protocole, celle du logiciel, et même la distribution. N'importe qui peut la lire, en se connectant simplement au port 22 : c'est pour ça qu'on garde OpenSSH à jour, car une version trop vieille se repère de loin.

Vient ensuite l'échange de clés, avec deux messages `KEXINIT` où chacun liste ce qu'il sait faire. Puis le choix : `kex: algorithm: mlkem768x25519-sha256`. Ce nom un peu barbare cache une précaution très actuelle. X25519, vous le connaissez depuis la séance TLS. ML-KEM 768 est un algorithme dit **post-quantique**, normalisé par le NIST en 2024 : il résiste, autant qu'on sache, à un ordinateur quantique. SSH combine les deux, de sorte qu'il faudrait les casser tous les deux pour retrouver le secret. C'est le choix par défaut depuis OpenSSH 10.0, sorti en avril 2025.

cc [Pourquoi se protéger d'une machine qui n'existe pas encore ?] Personne ne sait construire aujourd'hui l'ordinateur quantique capable de casser X25519. Mais quelqu'un qui enregistre votre trafic chiffré peut le garder dix ans, et le déchiffrer le jour où cette machine existera. Les spécialistes appellent ça « récolter maintenant, déchiffrer plus tard ». Pour une session d'administration, où passent des mots de passe et des secrets de configuration, le risque est réel. Depuis OpenSSH 10.1, ssh affiche même un avertissement quand la connexion n'utilise pas un échange de clés post-quantique.

Dans la même réponse, le serveur envoie sa **clé de machine** : `Server host key: ssh-ed25519 SHA256:…`. Elle passe en clair, et ce n'est pas un problème, puisqu'une clé publique n'a rien de secret. Ce qui compte, c'est la question qu'elle pose : est-ce bien celle de Savalou ?

## Qui est au bout du fil ?

En TLS, la réponse vient d'une autorité de certification : le serveur présente un certificat, signé par quelqu'un que votre navigateur connaît déjà. En SSH, il n'y a en général personne pour se porter garant. La première fois que vous vous connectez à une machine, ssh vous le dit franchement :

```
The authenticity of host 'savalou.reseau.fr (203.0.113.20)' can't be established.
ED25519 key fingerprint is SHA256:uI25pEOopeste7j/VYA5VorlNF3hG3GdIbn9nhQ8FDE.
This key is not known by any other names.
Are you sure you want to continue connecting (yes/no/[fingerprint])?
```

Traduction : « je ne connais pas cette machine ; voici l'empreinte de sa clé ; c'est à vous de juger ». L'**empreinte** est un résumé de la clé (un hachage SHA-256, écrit en base64), assez court pour être comparé à l'œil. Où trouver la bonne valeur ? Pas dans le même canal, évidemment : quelqu'un qui intercepte votre connexion vous montrerait sa propre empreinte. Il faut une autre source. Chez un hébergeur, c'est en général la console Web du serveur, ou le journal de démarrage affiché dans le tableau de bord. Dans une entreprise, l'administrateur peut l'envoyer par un autre moyen.

@labo ssh vue=coupe node=edem titre="Vérifier l'empreinte, puis s'en souvenir"
savalou: ssh-keygen -l -f /etc/ssh/ssh_host_ed25519_key.pub => sur la machine elle-même (ici, la console de l'hébergeur) : l'empreinte de sa clé
edem: ssh admin@savalou.reseau.fr => comparez les deux empreintes avant de répondre yes ; puis exit
edem: cat ~/.ssh/known_hosts => ce que ssh a retenu

Une fois votre « yes » donné, la clé est rangée dans `~/.ssh/known_hosts`. Les fois suivantes, ssh la compare en silence. Ce principe a un nom : **TOFU**, pour *Trust On First Use*, la confiance au premier usage. Toute la sécurité repose sur ce premier contact. Si vous l'avez vérifié, un imposteur ne pourra plus jamais se glisser sans que ssh le remarque.

Le nom de la machine, dans `known_hosts`, ressemble à du charabia : `|1|qyod6Buq…=|a38OcqRz…=`. Debian active `HashKnownHosts`, qui remplace le nom par un hachage. Si un jour votre portable est volé, ce fichier ne donnera pas la liste des serveurs où vous avez accès. ssh, lui, refait le calcul à chaque connexion pour retrouver la bonne ligne.

### Quand la clé change

Imaginons qu'un matin, la clé ne soit plus la même. ssh refuse alors tout net, avec un message qu'on n'oublie pas :

@labo ssh vue=coupe node=edem titre="La clé de Savalou a changé"
edem: ssh -o StrictHostKeyChecking=accept-new admin@savalou.reseau.fr hostname => une première connexion, la clé est retenue (mot de passe : motdepasse)
savalou: rm /etc/ssh/ssh_host_ed25519_key /etc/ssh/ssh_host_ed25519_key.pub => on simule une réinstallation : la clé de machine disparaît…
savalou: ssh-keygen -A => … et une nouvelle est fabriquée
savalou: systemctl restart ssh => le serveur repart avec sa nouvelle identité
edem: ssh admin@savalou.reseau.fr => l'alerte
edem: ssh-keygen -R savalou.reseau.fr => une fois sûr que le changement est normal : oublier l'ancienne clé

Le message envisage deux explications, et il a raison de commencer par la pire. Soit quelqu'un s'est placé entre vous et le serveur, et vous présente sa propre clé. Soit le serveur a vraiment changé de clé : il a été réinstallé, ou l'hébergeur vous a attribué une nouvelle machine avec la même adresse. Ce second cas est de loin le plus fréquent, surtout dans le nuage, où les adresses IP passent d'un client à l'autre. Mais seul celui qui gère le serveur peut le confirmer.

xx [Le réflexe à ne pas avoir] Effacer la ligne de known_hosts dès que l'alerte apparaît, « pour que ça marche », c'est désactiver la seule protection que ssh vous offre. Vérifiez d'abord la nouvelle empreinte par une autre voie, exactement comme au premier jour. Et quand c'est vous qui réinstallez un serveur, prévenez ceux qui s'y connectent et donnez-leur la nouvelle empreinte.

Pour un grand parc de machines, comparer des empreintes à la main devient vite intenable. Deux solutions existent. La première publie l'empreinte dans le DNS (des enregistrements **SSHFP**), ce qui n'a de sens qu'avec une zone signée par DNSSEC. La seconde fonctionne comme en TLS : une autorité interne signe les clés des serveurs (des **certificats SSH**), et les clients n'ont plus qu'une seule clé à connaître, celle de l'autorité. Les grandes entreprises et les fournisseurs de nuage utilisent beaucoup cette méthode.

Pour récupérer la clé d'un serveur sans s'y connecter, il y a `ssh-keyscan savalou.reseau.fr`. Pratique pour préparer un fichier known_hosts dans un script, mais attention : ssh-keyscan récupère une clé, il ne prouve pas qu'elle est authentique. La vérification de l'empreinte reste à faire.

## Les clés plutôt que les mots de passe

Edem est entré avec un mot de passe. Ça marche, et le mot de passe a voyagé chiffré. Alors, où est le problème ? Il est du côté du serveur. Un serveur SSH visible sur Internet reçoit des tentatives de connexion en permanence, jour et nuit, de la part de robots qui essaient des comptes et des mots de passe courants. Vous en verrez des traces un peu plus loin. Un mot de passe peut être deviné, réutilisé ailleurs, aperçu par-dessus une épaule, ou tapé sur une fausse page. Une clé, non.

Le principe est celui de la séance TLS. Vous fabriquez une **paire de clés**. La clé **privée** reste sur votre ordinateur et n'en sort jamais. La clé **publique** est déposée sur le serveur. Pour vous connecter, ssh signe avec la clé privée une donnée propre à cette session, et le serveur vérifie la signature avec la clé publique. La clé privée ne voyage pas : il n'y a rien à intercepter, et une signature volée ne servirait à rien pour une autre session.

@labo ssh vue=coupe node=edem titre="Fabriquer une clé et la déposer"
edem: ssh-keygen -C edem@portable => Entrée pour garder le nom proposé, puis une phrase de passe (deux fois)
edem: cat ~/.ssh/id_ed25519.pub => la clé publique : une seule ligne, rien de secret
edem: ssh-copy-id admin@savalou.reseau.fr => répondez yes si on vous le demande, puis donnez le mot de passe une dernière fois
edem: ssh admin@savalou.reseau.fr => on vous demande maintenant la phrase de passe de la clé, plus le mot de passe ; puis exit
savalou: cat /home/admin/.ssh/authorized_keys => côté serveur : une ligne par clé autorisée à entrer dans le compte admin
savalou: ls -la /home/admin/.ssh => le dossier n'est lisible que par son propriétaire

Quelques mots sur ce qui vient de se passer.

**Le type de clé.** Sans option, ssh-keygen fabrique une clé **Ed25519**, le choix par défaut depuis OpenSSH 9.5. Elle est courte (la clé publique tient en 68 caractères), rapide et solide. RSA reste accepté partout, à condition de prendre au moins 3072 bits. Quant à DSA, il a été retiré d'OpenSSH 10 : trop faible. Si vous croisez un vieux tutoriel qui le conseille, passez votre chemin.

**La phrase de passe.** Elle chiffre la clé privée sur le disque. Si on vous vole le fichier, il ne servira à rien sans elle. On dit « phrase » plutôt que « mot » parce qu'elle peut être longue, et elle devrait l'être. Sur votre propre ordinateur, un petit programme appelé **ssh-agent** garde la clé déverrouillée pendant votre session : vous tapez la phrase une fois le matin, pas à chaque connexion. Une clé sans phrase de passe est acceptable pour un script automatique sur un serveur bien gardé, pas sur un portable qui voyage.

**Ce que ssh-copy-id a fait.** Rien de magique : il s'est connecté avec votre mot de passe, puis a fait exécuter sur le serveur `mkdir -p ~/.ssh`, `chmod 700 ~/.ssh` et l'ajout de votre clé publique au bout de `~/.ssh/authorized_keys`. Regardez dans la vue Pas à pas : c'est un canal « exec » ordinaire, comme quand vous tapez `ssh machine commande`.

Le fichier `authorized_keys` est la liste des clés qui ouvrent ce compte. Pour retirer un accès, on efface la ligne correspondante. Chaque ligne peut aussi commencer par des restrictions : `from="82.238.22.47"` pour n'accepter la clé que depuis une adresse, `command="…"` pour n'autoriser qu'une seule commande (pratique pour une sauvegarde automatique), `restrict` pour couper les tunnels et le reste. Et sshd est pointilleux sur les droits : si `~/.ssh` ou `authorized_keys` sont modifiables par quelqu'un d'autre que le propriétaire, il ignore les clés, au cas où un intrus aurait pu y ajouter la sienne.

ii [Des clés dans un objet] Les clés de type `ed25519-sk` vivent dans une clé de sécurité USB ou NFC (une clé FIDO2). La partie secrète ne sort jamais de l'objet, même pas vers votre ordinateur, et il faut toucher l'objet à chaque connexion. Un logiciel espion sur le portable ne peut donc pas la copier. Pour les comptes les plus sensibles, c'est aujourd'hui ce qu'on fait de mieux.

## Fermer la porte aux mots de passe

La clé fonctionne. Mais tant que le serveur accepte aussi les mots de passe, les robots peuvent continuer à essayer. Il faut maintenant dire à **sshd**, le serveur, de ne plus en accepter du tout. Ses réglages sont dans `/etc/ssh/sshd_config`. Ouvrez-le, et lisez bien la première ligne utile :

@labo ssh vue=coupe node=savalou titre="Où sshd lit ses réglages"
savalou: cat /etc/ssh/sshd_config => les lignes en # donnent les valeurs par défaut
savalou: ls /etc/ssh/sshd_config.d/ => le dossier des fichiers complémentaires
savalou: cat /etc/ssh/sshd_config.d/50-cloud-init.conf => déposé par l'image de l'hébergeur
savalou: sshd -T | grep -i -e passwordauth -e permitroot => ce que sshd applique vraiment

Deux règles expliquent presque tous les mystères de configuration de sshd. D'abord, `Include /etc/ssh/sshd_config.d/*.conf` est placé tout en haut : les fichiers de ce dossier sont lus **avant** le reste, dans l'ordre alphabétique. Ensuite, pour une même option, c'est la **première valeur lue qui gagne**. Les suivantes sont ignorées sans un mot.

Or l'image système de l'hébergeur a déposé `50-cloud-init.conf`, qui dit `PasswordAuthentication yes`. Si Edem ajoutait `PasswordAuthentication no` à la fin de sshd_config, rien ne changerait. C'est un piège classique sur les serveurs loués, et la commande `sshd -T` est là pour le déjouer : elle affiche les valeurs finales, après lecture de tous les fichiers. La bonne méthode consiste à créer son propre fichier dans le dossier, avec un nom qui passe devant les autres. Dans ce laboratoire, la clé d'Edem est déjà installée sur Savalou, comme à la fin de la partie précédente :

@labo ssh opt=cle vue=coupe node=savalou titre="Durcir sshd sans se mettre dehors"
savalou: echo 'PasswordAuthentication no' > /etc/ssh/sshd_config.d/00-durcir.conf => le fichier commence par 00 : il est lu en premier
savalou: echo 'PermitRootLogin no' >> /etc/ssh/sshd_config.d/00-durcir.conf => root ne peut plus se connecter du tout
savalou: sshd -t => vérifier la syntaxe avant d'appliquer
savalou: systemctl reload ssh => sshd relit sa configuration ; les sessions ouvertes ne sont pas coupées
savalou: sshd -T | grep -i -e passwordauth -e permitroot => la vérification
edem: ssh -o PubkeyAuthentication=no admin@savalou.reseau.fr => sans clé, plus moyen d'entrer
edem: ssh admin@savalou.reseau.fr hostname => avec la clé, tout va bien

Le refus tient en une ligne : `Permission denied (publickey).` Entre parenthèses, les méthodes que le serveur accepte encore. Il n'y en a plus qu'une.

xx [Ne sciez pas la branche] Modifier sshd sur une machine qu'on n'atteint que par SSH, c'est travailler sans filet. Trois habitudes évitent la catastrophe. Lancez `sshd -t` avant chaque redémarrage : une faute de frappe dans un nom d'option empêche sshd de démarrer, et vous resteriez dehors. Gardez une session ouverte pendant les essais, et testez dans une seconde fenêtre avant de fermer la première. Enfin, sachez où se trouve la console de secours de votre hébergeur, celle qui donne accès à la machine sans passer par le réseau.

Voici les options qu'on règle le plus souvent :

| Option | Effet | Ce qu'on choisit en général |
|---|---|---|
| `PasswordAuthentication` | accepter ou non les mots de passe | `no`, une fois les clés en place |
| `PermitRootLogin` | root peut-il entrer directement ? | `no` (par défaut : `prohibit-password`, clé seulement) |
| `PubkeyAuthentication` | accepter les clés | `yes` |
| `AllowUsers` | liste des comptes autorisés | les comptes des administrateurs, et personne d'autre |
| `MaxAuthTries` | essais par connexion avant de raccrocher | 3 à 6 |
| `AllowTcpForwarding` | autoriser les tunnels | `no` si personne n'en a besoin |
| `Port` | le port d'écoute | 22 ; le changer réduit le bruit, sans rien protéger de plus |

## Lire le journal

Savalou est en ligne depuis quelques heures seulement. Que s'est-il passé pendant ce temps sur son port 22 ? Le journal de sshd le dit. Sous Debian 13, il n'y a plus de fichier `/var/log/auth.log` par défaut : tout est dans le journal de systemd.

@labo ssh vue=coupe node=savalou titre="Ce que les robots laissent derrière eux"
savalou: journalctl -u ssh -n 25 => les dernières lignes du serveur SSH
savalou: journalctl -u ssh | grep 'Invalid user' => les comptes demandés qui n'existent pas
savalou: journalctl -u ssh | grep -c 'Failed password' => combien de mots de passe refusés

Chaque tentative laisse plusieurs lignes, toutes marquées du même numéro entre crochets. Depuis OpenSSH 9.8, chaque connexion est traitée par un processus séparé, `sshd-session`, et ce numéro est celui du processus. Il suffit de le suivre pour reconstituer l'histoire d'une connexion :

- `Invalid user oracle from 198.51.100.23` : quelqu'un a demandé un compte qui n'existe pas ici. Les noms essayés en disent long : `root`, `admin`, `ubuntu`, `test`, `oracle`, `postgres`, `pi`… ce sont les comptes qu'on trouve par défaut sur des systèmes ou des logiciels courants.
- `pam_unix(sshd:auth): authentication failure` : PAM, le système qui vérifie les mots de passe sous Linux, note l'échec et l'adresse d'origine (`rhost`).
- `Failed password for root from …` : refus. Pour `root`, le refus était de toute façon certain, puisque root n'a jamais eu le droit d'entrer par mot de passe.
- `Connection closed by … [preauth]` : le client raccroche avant d'avoir été authentifié.
- Une ligne `client sent invalid protocol identifier "GET / HTTP/1.1"` : un programme a parlé HTTP au port 22. Un scanner qui fait le tour des ports, sans doute.

Des dizaines de lignes de ce genre en quelques heures, c'est la norme pour n'importe quelle machine exposée sur Internet. Ce n'est pas une attaque ciblée contre Edem : ce sont des robots qui balaient toutes les adresses, en espérant tomber sur un mot de passe faible. Depuis que Savalou n'accepte plus que les clés, ce bruit est devenu sans danger. Il encombre le journal, mais il ne peut plus aboutir.

En face, une connexion réussie ressemble à ceci : `Accepted publickey for admin from 82.238.22.47 port 43075 ssh2: ED25519 SHA256:2oiZ…`. Le journal note l'empreinte de la clé utilisée. Quand plusieurs personnes partagent un compte, c'est ce qui permet de savoir qui est entré, et quand. Et si un jour une ligne « Accepted » vient d'une adresse que vous ne reconnaissez pas, c'est le moment de s'inquiéter sérieusement.

cc [Aller plus loin contre le bruit] Plusieurs outils lisent ces mêmes lignes pour réagir. **fail2ban** compte les échecs par adresse et, au-delà d'un seuil, ajoute une règle au pare-feu qui bannit l'adresse pour un moment. Depuis la version 9.8, sshd fait lui-même quelque chose d'approchant : l'option `PerSourcePenalties`, active par défaut, refuse pendant un temps les adresses qui échouent trop souvent. Enfin, le pare-feu peut n'ouvrir le port 22 qu'aux adresses de l'équipe : vous apprendrez à le faire dans la séance sur les pare-feu.

## Les tunnels

Une connexion SSH peut transporter autre chose qu'un shell. C'est l'une de ses fonctions les plus utiles, et la moins connue des débutants.

Sur Savalou, l'application du petit marché tourne derrière le port 8000, mais elle n'écoute que sur `127.0.0.1` : seule la machine elle-même peut lui parler. C'est voulu, car l'application n'a pas à être exposée directement sur Internet (dans la séance Web, c'était Apache qui la relayait). Pourtant, Edem aimerait l'essayer depuis son portable, sans rien ouvrir. Ici encore, la clé est déjà en place :

@labo ssh opt=cle vue=reseau node=edem titre="Un tunnel jusqu'à l'application"
edem: curl -s http://127.0.0.1:8000/api/produits => rien : sur le portable, personne n'écoute sur ce port
edem: ssh -f -N -L 8000:127.0.0.1:8000 admin@savalou.reseau.fr => le tunnel, en arrière-plan
edem: ss -tlnp => c'est ssh qui écoute maintenant sur 127.0.0.1:8000
edem: curl -s http://127.0.0.1:8000/api/produits => la liste des produits, venue de Savalou par le tunnel

Lisez `-L 8000:127.0.0.1:8000` de gauche à droite : « écoute sur mon port 8000 ; tout ce qui y arrive, envoie-le à Savalou, qui le livrera à **son** 127.0.0.1, port 8000 ». Le second `127.0.0.1` est interprété par le serveur, pas par votre machine : c'est la source de confusion numéro un avec les tunnels. `-N` dit à ssh de ne lancer aucune commande, et `-f` de passer en arrière-plan une fois connecté.

Dans la vue Pas à pas, suivez une requête. curl parle à ssh sur le portable ; ssh met la requête dans le canal chiffré ; sur Savalou, sshd l'en sort et ouvre une connexion vers 127.0.0.1:8000. L'application croit parler à la machine elle-même. Sur Internet, on ne voit qu'une connexion SSH de plus.

Le même principe existe en sens inverse avec `-R`, qui ouvre un port sur le serveur et le fait aboutir chez vous, par exemple pour montrer à un collègue une application qui tourne sur votre portable. Et `-D` transforme ssh en petit relais SOCKS, par lequel un navigateur peut faire passer toutes ses connexions. Ces possibilités sont puissantes, et elles permettent aussi de contourner les règles d'un réseau. Un administrateur peut les couper avec `AllowTcpForwarding no` : un tunnel ouvert sans le dire n'est pas une bonne idée au travail.

### Rebondir par un serveur

L'hébergeur a aussi installé **Lokossa** pour Edem : la machine des sauvegardes. Elle n'a qu'une adresse privée, `10.0.0.2`, sur un réseau qui ne la relie qu'à Savalou. Depuis Internet, impossible de la joindre. On ne peut l'atteindre qu'en passant par Savalou, qui joue le rôle de **bastion** : la seule porte d'entrée, bien gardée.

@labo ssh opt=cle vue=reseau node=edem titre="Atteindre Lokossa par Savalou"
edem: ssh admin@10.0.0.2 => une adresse privée : Internet ne sait pas l'acheminer
edem: ssh -J admin@savalou.reseau.fr admin@lokossa => deux connexions, l'une dans l'autre ; tapez hostname, puis exit
edem: ssh -J admin@savalou.reseau.fr admin@lokossa ls /var/backups/marche => une seule commande, sur Lokossa

Avec `-J` (*ProxyJump*), ssh se connecte d'abord à Savalou, puis lui demande d'ouvrir un canal vers Lokossa, port 22. Une seconde connexion SSH, complète, passe dans ce canal : vérification de la clé de Lokossa, authentification, chiffrement de bout en bout. Savalou relaie des octets qu'il ne peut pas lire. Remarquez aussi que le nom `lokossa` est traduit par Savalou, grâce à son fichier `/etc/hosts`, et pas par votre portable, qui n'en a jamais entendu parler.

À force de taper ces options, on finit par les écrire une fois pour toutes dans `~/.ssh/config` :

@labo ssh opt=cle vue=coupe node=edem titre="Des raccourcis dans ~/.ssh/config"
edem: mkdir -p ~/.ssh => le dossier, s'il n'existe pas encore
edem: printf 'Host savalou\n    HostName savalou.reseau.fr\n    User admin\n\nHost lokossa\n    User admin\n    ProxyJump savalou\n' >> ~/.ssh/config => deux blocs Host
edem: cat ~/.ssh/config => relisez
edem: ssh lokossa hostname => le rebond, le compte, le vrai nom : tout est déduit du fichier

Comme pour sshd, la première valeur trouvée gagne. On met donc les blocs les plus précis en haut, et un éventuel `Host *` pour les réglages communs tout en bas.

## Copier des fichiers

Pour envoyer un fichier sur le serveur, ou en rapatrier un, la commande la plus simple est `scp`. Elle s'écrit comme `cp`, avec `machine:` devant le chemin distant.

@labo ssh opt=cle vue=coupe node=edem titre="Envoyer et rapatrier"
edem: echo "Liste des fournisseurs de gari" > fournisseurs.txt => un petit fichier à envoyer
edem: scp fournisseurs.txt admin@savalou.reseau.fr: => vers le dossier personnel d'admin (rien après les deux-points)
edem: scp fournisseurs.txt admin@savalou.reseau.fr:/var/www/ => refusé : admin n'a pas le droit d'écrire là
edem: scp admin@savalou.reseau.fr:/etc/hostname . => dans l'autre sens : du serveur vers le portable

La commande imite l'ancien `rcp` des années 1980, mais l'intérieur a changé. Depuis OpenSSH 9.0, scp utilise le protocole **SFTP** sous le capot, plus sûr que l'ancien protocole de rcp. Pour des copies plus grosses ou répétées (sauvegarder un dossier chaque nuit, par exemple), on prend `rsync`, qui passe lui aussi par SSH et n'envoie que ce qui a changé. Et l'option majuscule `-P` de scp désigne le port, là où ssh utilise `-p` minuscule : une incohérence historique qui piège tout le monde au moins une fois.

## À vous de jouer

@tp cles

## Ce qu'il faut retenir

- SSH chiffre tout, dès le début, et sert à bien plus qu'à ouvrir un shell : commandes, copies, tunnels, rebonds.
- La clé de machine prouve l'identité du serveur. À la première connexion, on vérifie son empreinte par une autre voie ; ensuite, `known_hosts` s'en souvient. Une alerte « HAS CHANGED » se vérifie, elle ne s'efface pas à la légère.
- On se connecte avec une clé Ed25519 protégée par une phrase de passe. La clé privée ne quitte jamais votre machine ; la publique va dans `~/.ssh/authorized_keys` sur le serveur.
- Pour sshd, la première valeur lue gagne, et `sshd_config.d/` est lu en premier. `sshd -t` avant de redémarrer, `sshd -T` pour voir la vérité.
- Une fois les clés en place : `PasswordAuthentication no`, `PermitRootLogin no`. Le bruit des robots dans le journal devient alors inoffensif.
- `-L` fait venir chez vous un service qui n'écoute que sur le serveur ; `-J` traverse un bastion jusqu'à une machine privée.

## Projet

@quiz
? Edem se connecte pour la première fois à un nouveau serveur, et ssh affiche une empreinte. Que faire ?
- Répondre yes : la connexion est chiffrée, donc sûre
+ Comparer cette empreinte avec celle obtenue par un autre canal, par exemple la console de l'hébergeur
- Effacer ~/.ssh/known_hosts puis réessayer
= Le chiffrement ne sert à rien si l'on chiffre pour un imposteur. Seule une empreinte obtenue par une autre voie permet de savoir qu'on parle à la bonne machine.
? Quelle partie de la paire de clés part sur le serveur avec ssh-copy-id ?
+ La clé publique, ajoutée à ~/.ssh/authorized_keys
- La clé privée, pour que le serveur puisse vous reconnaître
- Les deux, dans des fichiers séparés
= La clé privée ne quitte jamais votre machine. Le serveur n'a besoin que de la publique pour vérifier vos signatures.
? Edem a ajouté « PasswordAuthentication no » à la fin de /etc/ssh/sshd_config, rechargé sshd, et les mots de passe marchent encore. Pourquoi ?
- Il fallait redémarrer la machine
+ Un fichier de sshd_config.d/, lu avant, dit « yes », et la première valeur lue gagne
- L'option ne s'applique qu'aux nouveaux comptes
= Include est en haut de sshd_config : les fichiers de sshd_config.d/ passent devant. sshd -T montre la valeur réellement appliquée.
? Dans le journal, des dizaines de lignes « Invalid user test from … » apparaissent chaque heure. Qu'est-ce que cela signifie ?
- Quelqu'un a volé le mot de passe d'Edem
+ Des robots essaient des comptes courants sur toutes les adresses d'Internet
- Le serveur DNS est mal configuré
= C'est le bruit de fond de toute machine exposée. Avec l'authentification par clé seulement, ces essais ne peuvent pas aboutir.
? Que fait ssh -L 8000:127.0.0.1:8000 admin@savalou.reseau.fr ?
+ Il écoute sur le port 8000 du portable et fait aboutir les connexions au port 8000 de Savalou lui-même
- Il ouvre le port 8000 de Savalou à tout Internet
- Il copie l'application de Savalou sur le portable
= Le second 127.0.0.1 est interprété par le serveur. Rien n'est ouvert sur Internet : tout passe dans la connexion SSH.
? Lokossa n'a qu'une adresse privée, joignable seulement depuis Savalou. Quelle commande permet d'y entrer depuis le portable ?
- ssh admin@10.0.0.2 -p 2222
+ ssh -J admin@savalou.reseau.fr admin@lokossa
- ssh -L 22:lokossa:22 admin@lokossa
= -J passe par Savalou : une première connexion jusqu'au bastion, puis une seconde, chiffrée de bout en bout, jusqu'à Lokossa.

@projet titre="Administrer Savalou sans le toucher" questions=5 tp=cles

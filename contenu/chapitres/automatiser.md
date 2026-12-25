# Automatiser le réseau

résumé: Configurer une machine à la main, c'est facile. En configurer dix sans en oublier, et pouvoir le refaire demain à l'identique, c'est un autre métier. Vous décrivez l'état voulu de vos serveurs dans des fichiers, vous les déployez avec Ansible sur dix machines à la fois, et vous découvrez ce qui se passe vraiment derrière : des connexions SSH, de petits programmes envoyés dans le tunnel, des réponses en JSON. Vous pilotez aussi un routeur par son API RESTCONF, sans jamais taper une ligne de sa console.

Houéfa administre les serveurs d'une société de services. Neuf machines dans la salle des serveurs du siège, une dixième dans l'agence de Natitingou, à l'autre bout du pays, et une seule personne pour tout faire.

Un lundi matin, un bulletin de sécurité tombe : il faut interdire la connexion SSH par mot de passe, partout. Sur une machine, cela prend deux minutes : ouvrir le fichier, changer une ligne, relancer le service. Sur dix, il faut répéter dix fois ces deux minutes sans se tromper une seule fois. Il faut aussi s'en souvenir le jour où une onzième machine arrivera, et pouvoir prouver à l'auditeur que c'est fait.

Houéfa ne veut plus travailler comme ça. Elle veut écrire une fois ce que doit être un serveur, et laisser un programme le rendre vrai partout.

!! [Avant de commencer] Vous aurez besoin de SSH et des clés ([SSH](#/livre/ssh)), parce qu'Ansible ne fait rien d'autre que s'en servir. Les API Web ([Le Web](#/livre/web)) et HTTPS ([TLS](#/livre/tls)) reviennent avec le routeur. La séance [Le réseau dans le cloud](#/livre/cloud) vous a déjà montré un réseau qu'on commande par une API.

## Le problème des machines faites à la main

Une machine configurée à la main finit toujours par devenir unique. On y a installé un paquet pour dépanner, modifié un fichier un soir de panne, oublié de reporter la correction sur la voisine. Au bout d'un an, deux serveurs censés être identiques ne le sont plus, et personne ne sait exactement en quoi. Les administrateurs ont un nom pour ces machines : des **flocons de neige**. Chacune est belle, mais aucune n'est pareille, et elles fondent dès qu'on les touche.

La réponse s'appelle l'**infrastructure décrite par du code** (*Infrastructure as Code*). On écrit dans des fichiers l'état voulu : « ce paquet est installé, ce fichier contient ceci, ce service tourne ». Un outil compare cet état à la réalité et corrige l'écart. Les fichiers sont rangés dans Git, comme le code d'une application : on sait qui a changé quoi, quand, et on peut revenir en arrière.

Deux façons d'écrire ces fichiers s'opposent souvent.

| Façon | On écrit… | Exemple |
|---|---|---|
| Impérative | les commandes à lancer, dans l'ordre | `apt install chrony`, puis `echo … >> /etc/motd` |
| Déclarative | le résultat attendu | « chrony est présent », « /etc/motd contient ce texte » |

La seconde est plus sûre. Un script qui ajoute une ligne à un fichier l'ajoute à chaque exécution : lancé deux fois, il l'écrit deux fois. Une description « cette ligne doit être présente » peut être appliquée cent fois sans dégât. On dit qu'elle est **idempotente**, et c'est la qualité principale qu'on attend d'un outil d'automatisation.

## Les outils du métier

Plusieurs outils se partagent le travail. Ils ne font pas tous la même chose.

| Outil | Ce qu'il fait | Comment il agit |
|---|---|---|
| Ansible | configure des machines qui existent déjà | sans agent : il se connecte en SSH depuis le poste de l'administrateur |
| Puppet, Chef, Salt | même rôle qu'Ansible | un agent installé sur chaque machine vient chercher sa configuration |
| Terraform, OpenTofu | crée les ressources elles-mêmes : machines virtuelles, réseaux, enregistrements DNS | par les API des fournisseurs de cloud |
| cloud-init | prépare une machine à son premier démarrage | lit les métadonnées du cloud (la séance précédente) |
| Nornir, Netmiko | automatisent des équipements réseau en Python | par SSH ou par leurs API |

Un enchaînement courant : Terraform crée dix machines virtuelles dans un cloud, puis Ansible les configure. Cette séance s'intéresse au second geste, avec Ansible, l'outil le plus répandu pour cela, et à la manière dont on parle aux équipements réseau modernes.

## Ansible en trois fichiers

Le poste de Houéfa contient un dossier `infra`. Tout le projet tient dedans.

@labo auto vue=reseau node=houefa titre="Le projet de Houéfa"
houefa: cd infra => le dossier du projet
houefa: ls => trois fichiers et un dossier
houefa: cat ansible.cfg => les réglages
houefa: cat hosts.ini => l'inventaire : les machines, rangées en groupes
houefa: ansible-inventory --graph => le même inventaire, vu par Ansible

Le premier fichier, `ansible.cfg`, règle Ansible pour ce dossier : quel inventaire lire, combien de machines traiter à la fois (`forks`), combien de temps attendre une machine silencieuse. Ansible le cherche dans le dossier courant, ce qui explique le `cd infra` du début.

Le deuxième, l'**inventaire**, liste les machines. Chaque ligne donne un nom, celui qu'on tapera dans les commandes, et l'adresse à laquelle la joindre (`ansible_host`). Les noms entre crochets sont des groupes : `siege` pour les neuf serveurs du siège, `nord` pour celui de Natitingou, et `serveurs`, un groupe fait des deux autres (`:children`). La section `[serveurs:vars]` donne une variable à tout le groupe : on se connecte en `root`. Dans une plus grande infrastructure, on se connecterait avec un compte dédié et on passerait administrateur avec `become`, mais le principe reste le même.

Le troisième, le **playbook**, décrit ce que doivent être les serveurs. On y vient juste après.

Il n'y a rien à installer sur les serveurs. Ansible n'a besoin que de deux choses chez eux : un serveur SSH qui accepte la clé de Houéfa, et Python. Les deux sont là sur presque toutes les distributions Linux.

## Ce qui se passe quand Ansible travaille

Première commande, la plus simple : demander à toutes les machines si Ansible peut travailler chez elles.

@labo auto vue=reseau node=houefa titre="Qui répond ?"
houefa: cd infra => le dossier du projet
houefa: ansible serveurs -m ping => le module ping, sur le groupe serveurs
houefa: ansible natitingou -m ping -vvv => avec les détails, pour une seule machine
houefa: ansible allada -m setup -a 'filter=ansible_default_ipv4' => ce qu'Ansible sait d'Allada

Neuf réponses « pong », et une erreur pour Natitingou. Avant de s'en occuper, regardez dans l'onglet Pas à pas ce qui a circulé sur le réseau, car le « ping » d'Ansible n'a rien à voir avec celui d'ICMP.

Pour chaque machine, Ansible a ouvert une connexion **SSH** complète : échange de clés, vérification de la clé du serveur dans `known_hosts`, authentification par la clé de Houéfa. Puis, dans ce tunnel, il a lancé `python3` sur le serveur et lui a envoyé un petit programme : le **module** `ping`, empaqueté avec ses arguments. Le module s'est exécuté sur le serveur et a répondu en JSON : `"ping": "pong"`. Ansible a lu la réponse et l'a affichée.

Toutes les tâches suivent ce schéma. Installer un paquet, écrire un fichier, relancer un service : à chaque fois, un module part dans le tunnel SSH, s'exécute sur la machine, et répond en JSON ce qu'il a fait. La connexion reste ouverte d'une tâche à l'autre (c'est le rôle de `ControlPersist`, que vous voyez dans la sortie de `-vvv`), pour ne pas refaire l'échange de clés à chaque fois.

Les machines ne sont pas traitées une par une : Ansible en prend cinq à la fois (`forks = 5`), puis les cinq suivantes. Les réponses s'affichent dans l'ordre où elles arrivent, pas forcément dans l'ordre de l'inventaire.

Quant à Natitingou, le message est clair : `connect to host 10.1.20.11 port 22: Network is unreachable`. Le routeur Sota n'a pas de route vers l'agence. Ansible le dit dans ses mots : la machine est **UNREACHABLE**, ce qui est différent d'une tâche ratée. Le problème n'est pas sur le serveur, il est sur le chemin.

## Piloter un équipement par son API

Pendant des années, on a configuré les routeurs et les switchs en tapant des commandes dans leur console, par Telnet puis par SSH. Pour les automatiser, on écrivait des scripts qui tapaient ces commandes à la place d'un humain et lisaient ce qui s'affichait à l'écran. Ça marchait, jusqu'au jour où une mise à jour changeait un mot dans l'affichage et cassait tous les scripts.

Les équipements récents offrent mieux : une **API**, qui échange des données structurées au lieu de texte pour humains. Trois protocoles dominent :

| Protocole | Transport | Format | Remarque |
|---|---|---|---|
| NETCONF | SSH, port 830 | XML | le plus ancien, très répandu chez les grands constructeurs |
| RESTCONF | HTTPS | JSON ou XML | les mêmes données que NETCONF, avec les méthodes du Web |
| gNMI | gRPC (sur HTTP/2) | Protobuf | conçu aussi pour la télémétrie en continu |

Tous trois décrivent les données avec le même langage, **YANG**. Un modèle YANG dit, par exemple, qu'une interface a un nom, une description, un état voulu (`enabled`), un état constaté (`oper-status`) et des adresses. L'IETF a publié des modèles communs, comme `ietf-interfaces`, que beaucoup de constructeurs proposent à côté des leurs. Le groupe OpenConfig, porté par de grands opérateurs, en publie d'autres.

Sota, le routeur de Houéfa, a une API RESTCONF. Interrogeons-la sur son interface eth2, celle qui mène à Natitingou.

@labo auto vue=reseau node=houefa titre="L'API du routeur"
houefa: curl -s https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 => sans identifiants
houefa: curl -s -u admin:sota-api-2026 https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 => avec
houefa: curl -s -u admin:sota-api-2026 -X PATCH -H 'Content-Type: application/yang-data+json' -d @/root/infra/api/eth2.json https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 -w '%{http_code}\n' => rallumer l'interface
houefa: curl -s -u admin:sota-api-2026 https://sota/restconf/data/ietf-interfaces:interfaces/interface=eth2 => vérifier
sota: journalctl -u restconf => ce que le routeur a noté

L'adresse se lit comme un chemin dans le modèle : `/restconf/data/` pour les données, `ietf-interfaces:interfaces` pour le conteneur des interfaces, `interface=eth2` pour l'entrée de la liste dont le nom est eth2.

La première réponse est un refus, `access-denied`, et le code HTTP 401. La deuxième décrit l'interface en JSON. Deux champs se ressemblent et ne disent pas la même chose : `enabled` est l'état **voulu** par l'administrateur, `oper-status` l'état **constaté**. Ici, quelqu'un a éteint eth2 : `"enabled": false`.

Pour la rallumer, on envoie avec la méthode **PATCH** un morceau de JSON qui ne contient que ce qui change. Il est rangé dans `api/eth2.json`, avec une description pour le prochain qui regardera. L'API répond **204 No Content** : c'est fait, et il n'y a rien à renvoyer. Les méthodes ont le même sens que dans toute API Web :

| Méthode | Effet |
|---|---|
| GET | lire |
| PATCH | modifier seulement les champs envoyés |
| PUT | remplacer toute l'entrée par ce qu'on envoie |
| POST | créer une entrée nouvelle |
| DELETE | supprimer |

!! [Les identifiants dans la commande] Taper un mot de passe dans une commande le laisse dans l'historique du shell et le montre aux autres utilisateurs de la machine (dans la liste des processus). C'est acceptable pour apprendre, pas en production. On met ces secrets dans un coffre, chiffré : `ansible-vault` pour Ansible, ou un gestionnaire de secrets dédié. Et l'API ne doit écouter que sur le réseau d'administration, jamais sur Internet.

## Le playbook : décrire l'état voulu

Natitingou répond de nouveau. Place au playbook.

@labo auto vue=reseau node=houefa titre="Le playbook"
houefa: cd infra => le dossier du projet
houefa: cat socle.yml => le socle commun des serveurs
houefa: ansible-playbook socle.yml -l siege => le déployer sur les neuf serveurs du siège

Le fichier est écrit en **YAML**, un format où l'indentation fait la structure. Un tiret commence un élément de liste ; `clé: valeur` range une valeur sous un nom ; tout ce qui est décalé de deux espaces de plus appartient à la ligne au-dessus. Ici, le playbook est une liste d'une seule **pièce** (*play*), qui associe le groupe `serveurs` à quatre tâches.

Chaque tâche a un nom, qui s'affichera pendant l'exécution, et un **module** avec ses paramètres :

- `apt` s'assure que les paquets chrony (l'horloge à l'heure, indispensable pour les journaux et les certificats) et prometheus-node-exporter (qui publie sur le port 9100 les mesures de la machine, charge, mémoire, trafic, qu'un serveur Prometheus vient relever) sont installés. S'ils le sont déjà, il ne fait rien.
- `copy` écrit le message d'accueil `/etc/motd`. Son contenu contient des **variables** entre doubles accolades : `{{ inventory_hostname }}`, le nom de la machine dans l'inventaire, et `{{ ansible_default_ipv4.address }}`, son adresse, tirée des **faits** récoltés au début. Le moteur Jinja les remplace machine par machine, si bien que chaque serveur reçoit son propre texte.
- `lineinfile` s'assure qu'une ligne précise est dans `sshd_config`, sans toucher au reste du fichier. L'expression `^#?PasswordAuthentication` trouve la ligne, commentée ou non, et la remplace.
- `service` vérifie que l'exporteur tourne et qu'il démarrera au prochain boot.

La tâche SSH a une ligne de plus : `notify: Relancer SSH`. Changer la configuration de SSH ne sert à rien tant que le service ne l'a pas relue. Mais le relancer à chaque passage serait inutile. Un **handler** règle ce dilemme : c'est une tâche mise de côté, jouée une seule fois à la fin, et seulement sur les machines où une tâche l'a prévenue parce qu'elle avait vraiment changé quelque chose.

La sortie suit le même plan : `TASK [Gathering Facts]`, la récolte des faits, puis une rubrique par tâche, avec une ligne par machine. **ok** veut dire « déjà conforme, rien touché ». **changed**, « j'ai modifié ». À la fin, `RUNNING HANDLER` relance SSH là où c'était nécessaire, puis `PLAY RECAP` fait le compte.

## Rejouer sans crainte

Relancer un script d'installation est souvent risqué. Relancer un playbook est normal : c'est même la façon de vérifier qu'il est bien écrit.

@labo auto vue=reseau node=houefa titre="La deuxième fois"
houefa: cd infra => le dossier du projet
houefa: ansible-playbook socle.yml -l siege => le premier passage modifie
houefa: ansible-playbook socle.yml -l siege => le second ne change rien
houefa: sed -i 's/Toute modification à la main sera écrasée./Les changements se font dans le dépôt infra./' socle.yml => changer une seule valeur
houefa: ansible-playbook socle.yml -l siege --diff => seule la tâche concernée bouge, et --diff montre quoi

Au deuxième passage, tout est **ok** et le bilan affiche `changed=0` partout. Le handler ne tourne pas : personne ne l'a prévenu. Chaque module a comparé l'état voulu à l'état réel et n'a rien trouvé à faire. `copy`, par exemple, calcule la somme SHA-1 du contenu voulu et la compare à celle du fichier en place.

Puis on change le texte de la variable `message`. Au passage suivant, une seule tâche est **changed**, sur toutes les machines, et l'option `--diff` montre la ligne retirée (`-`) et la ligne ajoutée (`+`). C'est ainsi qu'on travaille : on modifie le fichier, on relit la différence, on déploie.

Deux options valent d'être connues avant de toucher à de vraies machines :

- `--check` joue le playbook « à blanc » : chaque module dit ce qu'il ferait, sans le faire.
- `--limit` (ou `-l`) restreint l'exécution à une partie de l'inventaire : une machine pour essayer, puis toutes.

Le mode `--check` a ses limites. Essayez-le sur des serveurs neufs : la tâche `apt` annonce qu'elle installerait les paquets, mais ne les installe pas. Arrivé à la tâche `service`, Ansible cherche donc un service qui n'existe pas encore et échoue. Ce n'est pas un défaut du playbook, c'est une prédiction qui dépend d'une étape qui n'a pas eu lieu. On garde `--check` pour vérifier un changement sur des machines déjà en place.

@labo auto vue=reseau node=houefa titre="Les limites du mode à blanc"
houefa: cd infra => le dossier du projet
houefa: ansible-playbook socle.yml -l siege --check => sur des serveurs neufs, la dernière tâche échoue

## Les erreurs qu'on rencontre

Ansible vérifie tout le playbook avant d'agir. Une faute de frappe dans un module ou une indentation qui glisse, et rien n'est lancé : aucune machine n'est laissée à moitié configurée.

@labo auto vue=reseau node=houefa titre="Deux fautes, deux messages"
houefa: cd infra => le dossier du projet
houefa: sed -i 's/ansible.builtin.copy:/ansible.builtin.cpy:/' socle.yml => une faute de frappe dans un nom de module
houefa: ansible-playbook socle.yml => Ansible refuse de commencer
houefa: sed -i 's/ansible.builtin.cpy:/ansible.builtin.copy:/' socle.yml => on corrige
houefa: sed -i 's/^    - name: Écrire/  - name: Écrire/' socle.yml => une tâche décalée de deux espaces
houefa: ansible-playbook socle.yml => le YAML ne se lit plus

Dans les deux cas, Ansible indique le fichier, la ligne et la colonne, puis recopie le passage avec un `^` sous l'endroit fautif. Le vrai problème est parfois une ligne plus haut : une indentation se juge par rapport aux lignes voisines.

D'autres messages reviennent souvent :

| Message | Ce qu'il veut dire |
|---|---|
| `UNREACHABLE! … Connection timed out` ou `Network is unreachable` | la machine n'est pas joignable : réseau, pare-feu, machine éteinte |
| `UNREACHABLE! … Permission denied (publickey,password)` | SSH refuse la clé : elle n'est pas dans `authorized_keys`, ou le compte est mauvais |
| `UNREACHABLE! … Host key verification failed` | la clé de la machine n'est pas dans `known_hosts`, ou elle a changé. À vérifier avant toute chose |
| `FAILED! … No package matching 'x' is available` | le paquet n'existe pas sous ce nom |
| `'x' is undefined` | une variable utilisée entre accolades n'existe pas |

La troisième ligne mérite une remarque. On trouve souvent, sur Internet, le conseil de désactiver la vérification des clés (`host_key_checking = False`). Cela fait disparaître le message, mais aussi la protection qu'il assure : une machine qui se ferait passer pour un de vos serveurs recevrait sans broncher vos modules et vos fichiers. Mieux vaut remplir `known_hosts` proprement, par exemple avec `ssh-keyscan`, en vérifiant les empreintes.

## Plus loin : Git, la relecture, le pipeline

Un dossier `infra` sur le poste d'une seule personne, c'est un début. Une équipe va plus loin :

- Le dossier est un dépôt **Git**. Chaque changement passe par une demande de fusion (*merge request*) qu'un collègue relit, comme pour du code.
- Un **pipeline** d'intégration continue lance à chaque proposition des vérifications automatiques : `yamllint` pour la forme, `ansible-lint` pour les mauvaises pratiques, puis `ansible-playbook --check --diff` sur une machine de test.
- Les playbooks grossissent et se découpent en **rôles** (un rôle « serveur web », un rôle « supervision »), qu'on partage et qu'on réutilise. Les modules supplémentaires arrivent par **collections** (`ansible-galaxy`), par exemple pour piloter des équipements de tel constructeur.
- L'inventaire n'est plus tapé à la main, il est tiré d'une **source de vérité** : un outil comme NetBox, qui recense les machines, les adresses, les câbles et les baies.

Dans le monde des conteneurs, la même idée porte un autre nom, **GitOps** : l'état d'un cluster Kubernetes est décrit dans un dépôt Git, et un programme dans le cluster le fait correspondre en permanence au contenu du dépôt.

## Travaux pratiques

Dans le TP, vous reprenez la situation de Houéfa depuis le début : vérifier qui répond, réparer la liaison du nord par l'API du routeur, déployer le socle sur les dix serveurs, le rejouer, puis changer une valeur et redéployer.

@tp auto

## Ce qu'il faut retenir

- On décrit l'état voulu dans des fichiers, rangés dans Git. Un outil compare cet état à la réalité et corrige l'écart. Une description qu'on peut appliquer plusieurs fois sans dégât est idempotente.
- Ansible se passe d'agent : une connexion SSH par machine, un module Python envoyé dans le tunnel, une réponse en JSON. Il lui faut seulement SSH, une clé acceptée, et Python.
- Un projet Ansible tient en trois fichiers : `ansible.cfg` (les réglages), l'inventaire (les machines et leurs groupes), le playbook (les tâches).
- ok : déjà conforme ; changed : modifié ; UNREACHABLE : la connexion elle-même a échoué. Un handler ne tourne qu'à la fin, si une tâche l'a prévenu.
- `--check` joue à blanc, `--diff` montre les changements, `--limit` restreint aux machines choisies.
- Les équipements réseau modernes se pilotent par API (NETCONF, RESTCONF, gNMI), avec des données décrites en YANG. On lit avec GET, on modifie avec PATCH.
- Ne désactivez pas la vérification des clés SSH, et ne laissez pas traîner les mots de passe dans les commandes.

## Projet

@quiz
? Houéfa lance deux fois de suite le même playbook. La seconde fois, le bilan affiche changed=0 sur toutes les machines. Qu'est-ce que cela signifie ?
- Le second passage a échoué sans le dire
+ Les machines étaient déjà dans l'état décrit : aucun module n'a eu besoin d'agir
- Ansible n'a pas réussi à se connecter
= C'est le comportement attendu d'un playbook idempotent. Une connexion ratée se verrait dans la colonne unreachable.
? Que faut-il installer sur un serveur pour qu'Ansible puisse le gérer ?
- Un agent Ansible qui tourne en permanence
+ Rien de particulier : un serveur SSH qui accepte la clé, et Python
- Le paquet ansible
= Ansible travaille depuis le poste de l'administrateur. Il envoie ses modules par SSH et les fait exécuter par le Python de la machine.
? Le module command affiche toujours « CHANGED ». Pourquoi ?
- Parce qu'il modifie toujours la machine
+ Parce qu'il ne peut pas savoir si la commande lancée a modifié quelque chose
- Parce qu'il s'exécute en root
= Un module comme apt ou copy compare l'état voulu à l'état réel. Une commande quelconque, Ansible ne sait pas ce qu'elle fait : on préfère un module dédié dès qu'il existe.
? Une tâche modifie sshd_config et prévient le handler « Relancer SSH ». Sur quelles machines le handler tourne-t-il ?
- Sur toutes les machines du groupe, à chaque exécution
+ Seulement sur celles où la tâche a vraiment changé le fichier, une fois, à la fin de la pièce
- Juste après la tâche, sur toutes les machines
= Un handler est mis de côté et joué à la fin, seulement là où une tâche « changed » l'a prévenu. Au second passage, il ne tourne nulle part.
? Natitingou apparaît en UNREACHABLE. Par quoi commencer ?
- Corriger le playbook
+ Chercher pourquoi la machine n'est pas joignable : réseau, route, pare-feu, SSH
- Relancer avec --check
= UNREACHABLE veut dire que la connexion SSH a échoué. Le playbook n'y est pour rien. Ici, une interface du routeur était éteinte.
? Dans la réponse RESTCONF, une interface a "enabled": true et "oper-status": "down". Comment l'interpréter ?
- L'API se contredit
+ L'administrateur veut l'interface allumée, mais elle ne fonctionne pas : un câble débranché, par exemple
- L'interface est éteinte par l'administrateur
= enabled est l'état voulu, oper-status l'état constaté. Leur écart est justement ce qu'on cherche quand on dépanne.
? Pourquoi déconseille-t-on host_key_checking = False ?
- Parce que cela ralentit Ansible
+ Parce qu'Ansible enverrait alors ses fichiers et ses commandes à n'importe quelle machine qui se fait passer pour un serveur
- Parce que SSH refuse alors toute connexion
= La vérification de la clé de la machine protège contre l'usurpation. On remplit known_hosts proprement plutôt que de la couper.

@projet titre="La même configuration sur dix serveurs" questions=7 tp=auto

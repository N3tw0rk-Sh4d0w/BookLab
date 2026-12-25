# Le courrier électronique

résumé: Suivre un e-mail de bout en bout : le DNS qui désigne le bon serveur, le dialogue SMTP qu'on peut taper soi-même, la relève en IMAP, puis les trois contrôles, SPF, DKIM et DMARC, qui démasquent un imposteur. Presque toujours.

Ablavi habite Grand-Popo, entre la lagune et la mer. Elle a commandé trois pagnes au petit marché et attend la confirmation. Son adresse, ablavi@lagune.example, est hébergée par une petite messagerie locale dont le serveur porte le nom de la ville : **Grand-Popo**. Au marché, c'est Fifamè qui répond aux clients. Le courrier de reseau.fr passe par **Bohicon**, le serveur mx1.reseau.fr.

Entre les deux tourne un protocole qui a plus de quarante ans. En 1971, Ray Tomlinson, ingénieur chez BBN, envoie un message d'une machine de l'ARPANET à une autre. Il lui faut un signe pour séparer le nom de la personne de celui de la machine. Il prend l'@, que personne n'utilisait dans un nom. En 1982, Jon Postel décrit **SMTP** (*Simple Mail Transfer Protocol*) dans la RFC 821. Le réseau compte alors quelques centaines de machines, tenues par des universités et des laboratoires qui se connaissent. Personne ne prévoit de vérifier qui écrit. Un serveur annonce son nom, celui de l'expéditeur, celui du destinataire, et on le croit sur parole.

La première publicité envoyée en masse date pourtant de 1978 : un commercial de DEC invite quelques centaines de chercheurs de l'ARPANET à une démonstration, et se fait sévèrement réprimander. Aujourd'hui, une bonne partie du courrier qui circule est indésirable, et la plupart des escroqueries en ligne commencent par un message. Cette séance raconte aussi comment on a ajouté des contrôles, couche après couche, à un protocole qui n'en avait pas.

!! [Avant de commencer] Vous aurez besoin du [DNS](#/livre/dns) (les enregistrements MX et TXT) et de [TLS et les certificats](#/livre/tls) (STARTTLS, les signatures).

## Qui fait quoi

Un e-mail ne va presque jamais directement de l'expéditeur au destinataire. Il passe de main en main, comme un colis : on le dépose chez un transporteur, qui le remet au bureau de poste du destinataire, où celui-ci vient le chercher.

- Le **client de messagerie** sert à écrire et à lire : Thunderbird, l'application Mail du téléphone, un webmail. On l'appelle aussi MUA, pour *Mail User Agent*.
- Le client confie le message au **serveur d'envoi** de son domaine. C'est la **soumission**, avec un mot de passe, sur le port 587 ou 465.
- Le serveur d'envoi cherche dans le DNS qui reçoit le courrier du domaine du destinataire : l'enregistrement **MX** (*Mail eXchanger*). Il le contacte sur le port 25. C'est le **relais**, d'un serveur à l'autre. Ces serveurs s'appellent des MTA (*Mail Transfer Agent*) : Postfix, Exim, ou les logiciels maison des grands fournisseurs.
- Le serveur qui reçoit range le message dans la boîte du destinataire.
- Le destinataire le **relève** avec son client, en IMAP.

| Étape | Qui parle à qui | Protocole | Port |
| Soumission | le client à son serveur | SMTP, avec mot de passe | 587 (STARTTLS) ou 465 (TLS d'emblée) |
| Relais | un serveur à un autre | SMTP | 25 |
| Relève | le client à son serveur | IMAP | 993 (TLS d'emblée) |

Ici, Bohicon joue le serveur d'envoi du marché, et Grand-Popo reçoit pour Ablavi. L'animation suit un message de Fifamè jusqu'au portable d'Ablavi. Gardez les deux autres boutons pour plus tard.

@anim courrier

Le premier geste de Bohicon est donc une question au DNS :

@labo mail vue=reseau node=ablavi titre="Qui reçoit le courrier de qui ?"
ablavi: dig +short MX lagune.example => le serveur qui reçoit pour lagune.example, précédé de sa priorité
ablavi: dig +short MX reseau.fr => celui de reseau.fr
ablavi: dig +short A mx.lagune.example => l'adresse à contacter

Le nombre devant le nom est une **priorité**. Un domaine peut publier plusieurs MX : on essaie d'abord celui qui a le plus petit nombre, puis les suivants s'il ne répond pas. Les grandes messageries en publient plusieurs pour ne jamais rester sourdes. Un domaine sans MX n'est pas forcément muet : à défaut, on tente l'adresse de son enregistrement A. Celui qui ne veut recevoir aucun courrier publie un « MX nul », `0 .`, et les serveurs n'insistent plus.

## Parler SMTP à la main

SMTP est un dialogue en texte, lisible, qu'on peut taper soi-même. Le serveur commence toujours, par une ligne qui débute par 220. Ensuite, le client donne une commande à la fois et attend la réponse. Voici ce que Bohicon raconte à Grand-Popo quand Fifamè écrit à Ablavi. Les lignes qui commencent par un nombre sont celles du serveur :

```
220 mx.lagune.example ESMTP Postfix (Debian/GNU)
EHLO mx1.reseau.fr
250-mx.lagune.example
250-PIPELINING
(…)
250 CHUNKING
MAIL FROM:<fifame@reseau.fr>
250 2.1.0 Ok
RCPT TO:<ablavi@lagune.example>
250 2.1.5 Ok
DATA
354 End data with <CR><LF>.<CR><LF>
From: Fifame <fifame@reseau.fr>
To: Ablavi <ablavi@lagune.example>
Subject: Votre commande arrive

Bonjour Ablavi, ce message a ete tape lettre par lettre.
.
250 2.0.0 Ok: queued as 2C6D69174B
QUIT
221 2.0.0 Bye
```

À vous de prendre la place de Bohicon :

@labo mail vue=echelle node=mx1 titre="Une lettre tapée à la main"
mx1: nc -C mx.lagune.example 25 => tapez le dialogue ci-dessus, une ligne à la fois, en attendant chaque réponse du serveur
lagune: tail -n 18 /var/mail/ablavi => sur Grand-Popo : le message tel qu'il est rangé dans la boîte d'Ablavi

Le premier chiffre de chaque réponse suffit à suivre la conversation : 2, c'est d'accord ; 3, j'attends la suite ; 4, pas maintenant, réessayez plus tard ; 5, non, et inutile d'insister. Les trois nombres suivants (2.1.5, 5.7.1…) précisent la raison, pour les programmes. `EHLO` présente le client, et le serveur répond par la liste de ce qu'il sait faire. C'est la version « étendue » de SMTP, apparue au début des années 1990 : l'ancien `HELO` ne recevait qu'un bonjour.

Pas d'accents dans le texte tapé, et ce n'est pas de la paresse. SMTP est né avec l'ASCII. Un accent dans un en-tête doit être encodé (`=?UTF-8?Q?Fifam=C3=A8?=`), et c'est le travail des programmes de messagerie, pas le vôtre. Dans la boîte d'Ablavi, il manque aussi `Date:` et `Message-Id:`. Un vrai logiciel de messagerie les écrit toujours. Postfix ne complète que le courrier né sur sa propre machine, et ce message-ci arrivait de l'extérieur.

### L'enveloppe et la lettre

Regardez bien : l'adresse d'Ablavi apparaît deux fois. Une fois dans `RCPT TO`, une fois dans `To:`. Même chose pour celle de Fifamè. Ce n'est pas un doublon, ce sont deux choses différentes.

`MAIL FROM` et `RCPT TO` forment l'**enveloppe**. Les serveurs s'en servent pour acheminer le message, puis la jettent : arrivée à destination, l'enveloppe ne laisse qu'une trace, l'en-tête `Return-Path`. Tout ce qui suit `DATA` est la **lettre** : des en-têtes (`From:`, `To:`, `Subject:`), une ligne vide, puis le texte. C'est elle que votre messagerie affiche.

Rien n'oblige les deux à concorder, et c'est voulu. Quand vous mettez quelqu'un en copie cachée, son adresse figure dans l'enveloppe et nulle part dans la lettre. Une liste de diffusion garde le `From:` de l'auteur, mais met sa propre adresse dans l'enveloppe, pour recevoir les erreurs à sa place. Le revers est évident : le `From:` n'est qu'une ligne de texte, et n'importe qui peut y écrire n'importe quoi. Toute la fin de la séance tourne autour de ce problème.

ii [Pourquoi nc -C ?] SMTP termine chaque ligne par deux caractères, <CR><LF>, un héritage des téléscripteurs. Linux n'en envoie qu'un, <LF>, et pendant longtemps les serveurs l'ont toléré, chacun à sa façon. Fin 2023, des chercheurs ont montré que ces petites différences permettaient de cacher un second message, avec un faux expéditeur, à l'intérieur du premier. On a appelé ça la « contrebande SMTP » (*SMTP smuggling*). Depuis la version 3.9, Postfix ne reconnaît plus qu'une seule fin de message, la vraie : <CR><LF>.<CR><LF>. L'option `-C` fait envoyer à nc les deux caractères. Sans elle, votre point final ne termine rien et le serveur attend toujours. Essayez, pour voir.

## Ce que Postfix fait d'un message

Fifamè, bien sûr, n'écrit pas ses messages avec nc. Sur Bohicon, la commande `mail` suffit, et Postfix fait le reste :

@labo mail vue=reseau node=mx1 titre="Un message, vu par Postfix"
mx1: echo "Vos pagnes partent demain." | mail -s "Votre commande" ablavi@lagune.example => Fifamè écrit à Ablavi
mx1: journalctl -u postfix -u opendkim -n 10 => ce que Postfix et OpenDKIM ont fait du message
mx1: mailq => la file d'attente

Postfix n'est pas un programme, c'est une équipe. Wietse Venema l'a conçu ainsi en 1998, chez IBM, en réaction aux failles à répétition de Sendmail : plusieurs petits programmes, chacun avec le moins de droits possible.

- **pickup** ramasse le message que `mail` a déposé.
- **cleanup** le complète : il ajoute `Message-Id`, `Date`, et un `From:` avec le nom complet de Fifamè, pris dans la liste des comptes de la machine.
- **OpenDKIM** signe au passage. C'est un *milter*, un programme extérieur à qui Postfix montre chaque message.
- **qmgr**, le gestionnaire de file, range le message et le confie au bon livreur.
- **smtp** trouve le MX de lagune.example, ouvre la connexion, passe en TLS et livre.

Le code `46F9FA02EE` (le vôtre sera différent) est l'**identifiant de file** du message. Il relie toutes les lignes qui le concernent : `journalctl -u postfix | grep 46F9FA02EE` raconte son histoire entière. Regardez la fin de la ligne `status=sent` : « queued as 67CE349BD5 », c'est l'identifiant que Grand-Popo lui a donné. Quand deux administrateurs cherchent un message perdu, ce sont ces deux codes qu'ils échangent.

`delays=0.02/0.01/0.33/0.41` découpe le temps passé : avant la file, dans la file, pour établir la connexion (DNS, TCP, TLS), puis pour transmettre. Et le `status` dit comment ça s'est fini. `sent` : livré. `deferred` : l'autre serveur a répondu 4xx, ou n'a pas répondu du tout ; le message reste dans la file et Postfix réessaie, de plus en plus espacé, pendant cinq jours par défaut. `bounced` : refus définitif (5xx), et un avis de non-remise repart vers l'expéditeur. `mailq` montre la file : vide ici, puisque tout est parti.

## Relever son courrier

Le message dort maintenant dans un fichier de Grand-Popo, `/var/mail/ablavi`. Reste à le lire depuis le portable.

Il y a longtemps, on utilisait POP3 : le client téléchargeait tout et effaçait le serveur. Ça marche avec un seul ordinateur. Avec un téléphone et un portable, c'est l'enfer. IMAP, imaginé par Mark Crispin en 1986, laisse le courrier sur le serveur. Les clients ne font que regarder, ranger, marquer « lu », et tous voient la même chose. C'est ce que fait aujourd'hui presque toute messagerie.

@labo mail vue=coupe node=ablavi titre="Relever à la main"
ablavi: nc mx.lagune.example 143 => tapez « a LOGIN ablavi Lagune2026 » : Dovecot refuse, et dit pourquoi ; puis « b LOGOUT »
ablavi: openssl s_client -connect mx.lagune.example:993 -crlf -quiet => chiffré, cette fois : a LOGIN ablavi Lagune2026, b SELECT INBOX, c FETCH 1:* (FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)]), d LOGOUT
ablavi: curl -s imaps://mx.lagune.example/INBOX -u ablavi:Lagune2026 => curl parle IMAP aussi

En IMAP, chaque commande porte une étiquette choisie par le client : `a`, `b`, `c`, ou `A001`, peu importe. Les lignes qui commencent par `*` sont des informations, et la réponse finale reprend l'étiquette. Le client peut donc envoyer plusieurs commandes d'affilée sans se mélanger dans les réponses. `BODY.PEEK` lit sans toucher : sans `.PEEK`, le message serait marqué lu.

Sur le port 143, en clair, Dovecot a refusé le mot de passe. Mais relisez sa phrase : « If anyone was listening, the password was exposed ». Le refus arrive trop tard, le mot de passe a déjà traversé le réseau. La vraie protection, c'est un client réglé pour ne jamais rien envoyer hors de TLS.

ii [STARTTLS ou TLS d'emblée ?] Sur les ports 143 et 587, la connexion commence en clair, puis passe en TLS sur demande (STARTTLS). Quelqu'un placé sur le chemin peut effacer l'annonce STARTTLS de la réponse du serveur : un client trop arrangeant continue alors en clair. Depuis 2018 (RFC 8314), on recommande donc les ports où TLS commence immédiatement, 993 pour IMAP et 465 pour la soumission. Il existe aussi un successeur moderne à IMAP, JMAP (2019), qui parle JSON sur HTTPS. Peu de messageries l'utilisent encore, mais il gagne du terrain.

## Envoyer depuis chez soi

Ablavi veut répondre. Son portable doit passer par Grand-Popo, son serveur. Essayons de deux façons, avec swaks, le couteau suisse des administrateurs de courrier :

@labo mail vue=echelle node=ablavi titre="Déposer un message, avec ou sans mot de passe"
ablavi: swaks --to fifame@reseau.fr --server mx.lagune.example => sur le port 25, sans s'identifier
ablavi: swaks --to fifame@reseau.fr --from ablavi@lagune.example --server mx.lagune.example --port 587 --tls --auth PLAIN --auth-user ablavi --auth-password Lagune2026 => sur le port de soumission, chiffré, avec le mot de passe
ablavi: echo AGFibGF2aQBMYWd1bmUyMDI2 | base64 -d => ce que contenait la ligne AUTH PLAIN

Premier essai : `454 Relay access denied`. Sur le port 25, Grand-Popo accepte le courrier *pour* lagune.example, de n'importe qui. Il refuse de faire suivre ailleurs le courrier d'un inconnu. Dans les années 1990, beaucoup de serveurs relayaient pour tout le monde. On les appelait des **relais ouverts**, et les expéditeurs de spam en raffolaient. Aujourd'hui, un relais ouvert se retrouve sur toutes les listes noires en quelques heures.

Deuxième essai, sur le port 587. Les flèches de swaks changent après `STARTTLS` : `->` devient `~>`, tout est chiffré. Remarquez que le serveur n'annonce `AUTH` qu'une fois le tunnel en place. La ligne `AUTH PLAIN` ressemble à du charabia. Ce n'est que du base64, et la troisième commande le défait sans aucune clé : un octet nul, l'identifiant, un octet nul, le mot de passe. Encore une fois, c'est TLS qui protège, pas l'encodage.

ee [« Je vais héberger mon courrier à la maison »] Le serveur marchera, mais votre courrier n'arrivera nulle part. Beaucoup d'opérateurs bloquent le port 25 sortant des connexions de particuliers, parce que des ordinateurs infectés s'en servaient pour envoyer du spam. Et les grandes messageries se méfient des adresses résidentielles : elles figurent souvent sur des listes de blocage, et l'opérateur laisse rarement régler le DNS inverse. Un serveur de courrier vit chez un hébergeur, avec une adresse fixe dont le nom inverse correspond (vous avez vu `mx1.reseau.fr [203.0.113.3]` dans les en-têtes).

## Qui a le droit d'écrire au nom de reseau.fr ?

Le `From:` n'est qu'une ligne de texte, on l'a vu. Pour s'en protéger, on a ajouté trois mécanismes, entre 2006 et 2015. Tous publient leurs règles dans le DNS du domaine expéditeur. Le serveur qui reçoit les consulte.

@labo mail vue=coupe node=ablavi titre="Ce que reseau.fr publie"
ablavi: dig +short TXT reseau.fr => SPF : qui a le droit d'envoyer
ablavi: dig +short TXT 2026._domainkey.reseau.fr => DKIM : la clé publique, rangée sous le sélecteur « 2026 »
ablavi: dig +short TXT _dmarc.reseau.fr => DMARC : la règle à appliquer, et où envoyer les rapports

### SPF : la liste des machines autorisées

`v=spf1 mx -all` se lit de gauche à droite : les serveurs MX de reseau.fr ont le droit d'envoyer son courrier, et personne d'autre (`-all`). On peut aussi lister des adresses (`ip4:203.0.113.0/24`) ou inclure la liste d'un prestataire (`include:` suivi du domaine de l'entreprise qui envoie les lettres d'information). Avec `~all`, le refus devient une simple mise en garde.

SPF a deux faiblesses. Il vérifie le domaine de l'**enveloppe** (`MAIL FROM`), pas le `From:` que lit le destinataire. Et il casse dès qu'un message est transféré : si Ablavi fait suivre son courrier vers une autre messagerie, celle-ci verra arriver Grand-Popo, qui n'est pas un serveur de reseau.fr.

### DKIM : une signature dans le message

Bohicon signe chaque message sortant avec une clé privée, et la clé publique attend dans le DNS, sous `2026._domainkey.reseau.fr`. Le « 2026 » est le **sélecteur**. Il permet d'avoir plusieurs clés en même temps et d'en changer sans rien casser. Vous avez vu la signature dans la boîte d'Ablavi, dans l'en-tête `DKIM-Signature` :

- `d=reseau.fr` et `s=2026` disent où chercher la clé ;
- `h=From:To:Subject:Date:Message-Id` liste les en-têtes signés ;
- `bh=` est l'empreinte du texte du message ;
- `b=` est la signature elle-même.

Si quelqu'un modifie un seul mot du texte, ou le sujet, la vérification échoue. DKIM survit au transfert, tant que personne ne retouche le message. Les listes de diffusion qui ajoutent « [liste] » au sujet le cassent, elles.

### DMARC : relier tout ça au From

SPF et DKIM vérifient chacun *un* domaine, mais pas forcément celui que voit le lecteur. DMARC pose la question qui compte vraiment : SPF ou DKIM a-t-il réussi **pour le domaine du From** ? C'est ce qu'on appelle l'**alignement**. Il dit aussi quoi faire en cas d'échec : `p=none` (ne rien faire, juste observer), `p=quarantine` (ranger dans les indésirables) ou `p=reject` (refuser). Enfin, `rua=` donne une adresse où les messageries du monde entier envoient chaque jour un rapport : « voici les machines qui ont envoyé du courrier en votre nom ». C'est grâce à ces rapports qu'on découvre le vieux serveur oublié qui envoie encore des factures, avant de passer à `p=reject`.

Longtemps facultatifs, ces réglages sont devenus obligatoires pour qui envoie beaucoup : depuis février 2024, Gmail et Yahoo exigent SPF, DKIM et un enregistrement DMARC des expéditeurs qui leur envoient plus de 5 000 messages par jour, et Microsoft a suivi en 2025.

### Mettre la défense à l'épreuve

Grand-Popo applique ces règles. Vérifions-le depuis le portable d'Ablavi, en écrivant à Ablavi elle-même, mais au nom du marché. C'est un essai sur sa propre boîte, dans un réseau d'exercice ; ailleurs, sur la boîte de quelqu'un d'autre, ce serait une usurpation.

@labo mail vue=echelle node=ablavi titre="Se faire passer pour le marché… et échouer"
ablavi: swaks --to ablavi@lagune.example --from commandes@reseau.fr --server mx.lagune.example => une enveloppe au nom de reseau.fr, envoyée depuis une connexion de particulier
ablavi: swaks --to ablavi@lagune.example --server mx.lagune.example --header "From: Le petit marché <commandes@reseau.fr>" => l'enveloppe ne parle plus de reseau.fr : seul le From le prétend
lagune: journalctl -u postfix -u opendmarc -n 12 => sur Grand-Popo : les deux refus, vus de l'intérieur

Deux refus, à deux moments différents. Le premier tombe dès `RCPT TO`, avec le code 5.7.23 : l'enveloppe se réclame de reseau.fr, et SPF sait que 82.238.22.47 n'en fait pas partie. Le second passe SPF, puisque l'enveloppe parle d'un domaine qui ne publie rien. Il passe aussi `DATA`, mais une fois le message lu, OpenDMARC constate qu'aucune vérification ne concerne reseau.fr, dont la politique dit `p=reject`. Refusé, code 5.7.1.

Les deux refus se font pendant la conversation, et c'est important. L'expéditeur l'apprend tout de suite, et Grand-Popo n'a pas à renvoyer d'avis d'erreur à une adresse qui, de toute façon, était fausse.

cc [Une politique qui ne s'applique pas toute seule] `p=reject` est une demande, pas un ordre. C'est le serveur qui reçoit qui décide. OpenDMARC, réglé par défaut, se contente d'ajouter son verdict dans les en-têtes et laisse passer le message. L'administrateur de Grand-Popo a mis `RejectFailures true` dans `/etc/opendmarc.conf` pour qu'il refuse vraiment. Certaines grandes messageries, de leur côté, rangent dans les indésirables ce que la règle demandait de rejeter.

## Lire les en-têtes

Chaque serveur traversé ajoute une ligne `Received:` **au-dessus** des autres. Les en-têtes se lisent donc de bas en haut, dans l'ordre du voyage. Le message de Fifamè, tel que Grand-Popo l'a rangé, raconte ceci, en commençant par le bas :

```
Return-Path: <fifame@reseau.fr>                        ← l'enveloppe, notée à l'arrivée
Authentication-Results: mx.lagune.example; dmarc=pass (p=reject dis=none) header.from=reseau.fr
Authentication-Results: mx.lagune.example;
	dkim=pass (256-bit key; unprotected) header.d=reseau.fr (…)
Received-SPF: Pass (mailfrom) identity=mailfrom; client-ip=203.0.113.3; (…)
Received: from mx1.reseau.fr (mx1.reseau.fr [203.0.113.3])  ← Grand-Popo reçoit de Bohicon
	(using TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits) (…)
	by mx.lagune.example (Postfix) with ESMTPS id 67CE349BD5 (…)
DKIM-Signature: v=1; a=ed25519-sha256; c=relaxed/simple; d=reseau.fr; (…)
Received: by mx1.reseau.fr (Postfix, from userid 1001)  ← tout en bas : Fifamè dépose le message
From: Fifamè Hounkpè <fifame@reseau.fr>
```

Une règle vaut de l'or : ne croyez que ce que vos propres serveurs ont écrit. Les lignes du haut viennent de Grand-Popo, elles sont fiables. Tout ce qui est en dessous a pu être écrit par l'expéditeur, y compris de faux `Received:` pour brouiller les pistes. C'est pour ça que `Authentication-Results` commence par le nom du serveur qui a vérifié, `mx.lagune.example`. Une messagerie sérieuse efface les `Authentication-Results` qui arrivent tout faits de l'extérieur.

Ce matin, Ablavi a reçu deux messages de sa banque. Du moins, c'est ce qu'il semble :

@labo mail vue=coupe node=ablavi titre="La banque, deux fois"
ablavi: curl -s 'imaps://mx.lagune.example/INBOX;UID=1;SECTION=HEADER' -u ablavi:Lagune2026 => le relevé mensuel, arrivé à 06:58
ablavi: curl -s 'imaps://mx.lagune.example/INBOX;UID=2' -u ablavi:Lagune2026 => le message « urgent » de 08:41, en entier
lagune: journalctl -u postfix -u opendmarc | grep -i dmarc => sur Grand-Popo : les décisions de DMARC depuis ce matin

Le premier est le vrai. SPF, DKIM et DMARC disent `pass` pour banque.example, et le message vient de 203.0.113.7, dont le nom inverse est bien banque.example.

Le second dit `pass` partout lui aussi. Lisez la suite de chaque ligne : `header.from=banque-exemple.fr`. Le domaine n'est pas celui de la banque, il lui ressemble. Le reste confirme :

- le serveur expéditeur n'a pas de nom inverse (`unknown [192.0.2.66]`) ;
- le nom affiché, « Banque Exemple - Service Sécurité », est du texte libre, comme le reste ;
- `Reply-To` envoie les réponses vers une messagerie gratuite, qui n'a rien à voir avec une banque ;
- le texte presse (« dans les 24 heures »), menace (« suspension ») et donne un lien vers un site qui n'est pas celui de la banque.

Le journal de Grand-Popo raconte le début de l'histoire. À 07:35, la même machine, 192.0.2.66, a essayé avec `From: banque.example`. DMARC l'a refusée, et Ablavi n'en a jamais rien su. Une heure plus tard, l'escroc a changé de méthode : il a acheté un domaine sosie et l'a configuré proprement. Rejouez l'animation du début avec « Un imposteur », puis « Un sosie » : c'est exactement ce matin-là.

xx [Tout est « pass », et c'est un faux] SPF, DKIM et DMARC répondent à une seule question : quel domaine a envoyé ce message ? Jamais à celle-ci : ce domaine est-il honnête ? Un nom de domaine coûte quelques euros, et rien n'empêche un escroc de le configurer aussi bien qu'une banque. Contre le sosie, il reste le lecteur. Lisez l'adresse, pas le nom affiché. Comparez le domaine lettre par lettre. Méfiez-vous de l'urgence. Et ne suivez jamais le lien d'un message qui vous demande de « confirmer votre identité » : ouvrez vous-même le site ou l'application de la banque, comme d'habitude.

cc [Pour aller plus loin] Entre serveurs, STARTTLS est opportuniste : si l'autre ne l'annonce pas, ou si quelqu'un efface l'annonce, le message part en clair. **MTA-STS** (2018) permet à un domaine de publier, en HTTPS, « mes MX sont ceux-là, et TLS est obligatoire ». **DANE** fait la même chose dans le DNS, signé par DNSSEC. **ARC** (2019) permet aux listes de diffusion et aux redirections de noter ce qu'elles ont vérifié avant de modifier un message. **BIMI** affiche le logo d'une marque à côté de ses messages authentifiés, à condition que son DMARC soit en `quarantine` ou `reject`. Enfin, notre clé DKIM est de type Ed25519 (RFC 8463), courte et moderne. Tous les destinataires ne savent pas encore la vérifier : en pratique, on signe deux fois, avec une clé RSA de 2048 bits et une clé Ed25519.

## À vous de jouer

Au marché, l'application qui prend les commandes tourne sur Allada, et elle envoie elle-même les confirmations. Depuis quelques jours, certains clients ne les reçoivent plus. À vous de comprendre pourquoi, et de réparer sans affaiblir la protection de reseau.fr.

@tp courrier

## Ce qu'il faut retenir

- Un e-mail change de mains plusieurs fois : soumission avec mot de passe (587 ou 465), relais entre serveurs (25), relève en IMAP (993). Le MX du domaine désigne le serveur qui reçoit.
- SMTP est un dialogue en texte. L'enveloppe (`MAIL FROM`, `RCPT TO`) guide le transport, la lettre (`From:`, `To:`) est ce que lit le destinataire. Rien n'oblige les deux à concorder.
- Dans le journal de Postfix, l'identifiant de file relie toutes les étapes d'un message. `sent`, `deferred` ou `bounced` dit comment ça s'est terminé.
- SPF liste les machines autorisées à envoyer. DKIM signe le message. DMARC exige que l'un des deux réussisse pour le domaine du From, et dit quoi faire sinon.
- Les en-têtes se lisent de bas en haut, et on ne croit que ceux qu'ont écrits ses propres serveurs.
- Trois `pass` prouvent d'où vient un message, pas qu'il est honnête. Regardez toujours le domaine.

## Pour vérifier

@quiz
? Comment Bohicon sait-il à quel serveur porter un message pour ablavi@lagune.example ?
- Il lit l'en-tête To: du message, qui contient l'adresse IP du serveur
+ Il demande au DNS l'enregistrement MX de lagune.example
- Il envoie le message à tous les serveurs qu'il connaît
= Le MX désigne le ou les serveurs qui reçoivent le courrier d'un domaine, avec une priorité. Sans MX, on se rabat sur l'adresse du domaine lui-même.
? Un message a pour enveloppe MAIL FROM:<rebonds@envois.example> et pour en-tête From: info@banque.example. Quelle adresse Ablavi voit-elle comme expéditeur dans sa messagerie ?
+ info@banque.example
- rebonds@envois.example
- Les deux, l'une sous l'autre
= La messagerie affiche le From: de la lettre. L'enveloppe ne laisse qu'une trace discrète, l'en-tête Return-Path. C'est justement pour relier les contrôles au From: que DMARC existe.
? Dans le journal de Bohicon, un message porte « status=deferred (connect to mx.lagune.example[198.51.100.25]:25: Connection timed out) ». Que va faire Postfix ?
- Renvoyer immédiatement un avis de non-remise à l'expéditeur
+ Garder le message dans sa file et réessayer, de plus en plus espacé, pendant plusieurs jours
- Effacer le message
= deferred, c'est un échec temporaire. Postfix réessaie pendant cinq jours par défaut, et ne renvoie un avis à l'expéditeur qu'au bout de ce délai.
? Pourquoi Ablavi envoie-t-elle son courrier sur le port 587 (ou 465) plutôt que sur le port 25 ?
- Le port 25 est plus lent
+ La soumission exige son mot de passe et du TLS, alors que le port 25 sert entre serveurs, sans identification
- Le port 587 ne passe pas par le DNS
= Sur le port 25, Grand-Popo n'accepte que le courrier destiné à lagune.example. Pour envoyer ailleurs, il faut prouver qui l'on est, et beaucoup d'opérateurs bloquent de toute façon le 25 sortant des particuliers.
? reseau.fr publie « v=spf1 mx -all ». Allada (203.0.113.8), qui n'est pas un MX de reseau.fr, porte lui-même un message de commandes@reseau.fr jusqu'à Grand-Popo. Que répond SPF ?
- pass, puisque le message est bien signé par le marché
+ fail, puisque seuls les MX de reseau.fr ont le droit d'envoyer en son nom
- none, puisque SPF ne concerne que les particuliers
= -all veut dire « personne d'autre ». Il faut soit faire passer le courrier d'Allada par Bohicon, soit ajouter Allada à la règle SPF. La première solution est souvent la plus propre.
? Le message « urgent » d'Ablavi affiche SPF pass, DKIM pass et DMARC pass. Qu'est-ce que cela prouve ?
- Que le message vient bien de sa banque
+ Qu'il a bien été envoyé par le domaine banque-exemple.fr, et rien de plus
- Que le lien qu'il contient est sûr
= Les contrôles authentifient un domaine, pas une intention. N'importe qui peut acheter un domaine sosie et le configurer correctement : c'est l'adresse qu'il faut lire.

## Projet du niveau 4 : la boutique de reseau.fr

Ce niveau vous a fait traverser les services dont dépend tout ce qui se passe sur Internet : une adresse obtenue par DHCP, un nom traduit par le DNS, une page servie en HTTP, protégée par TLS, une machine administrée par SSH, un message porté par SMTP. Le projet les met bout à bout, comme un vrai lancement.

Le petit marché ouvre sa boutique en ligne lundi, à l'adresse boutique.reseau.fr. L'annonce partira par e-mail le matin même. D'ici là, il faut :

1. publier le nom dans la zone de reseau.fr, qui est signée ;
2. faire répondre le site à ce nouveau nom, en HTTPS, avec un certificat qui couvre les deux noms ;
3. envoyer l'annonce depuis Allada sans affaiblir SPF ni DMARC, et faire en sorte que les réponses arrivent quelque part ;
4. tout contrôler depuis l'extérieur, comme le ferait une cliente méfiante.

Cette fois, les consignes donnent l'objectif, pas les commandes. Les indices sont là si vous calez, et chaque étape renvoie à la séance où vous l'avez appris.

@tp lancement

@projet titre="Héberger reseau.fr de bout en bout" questions=5 tp=courrier,lancement

# DNS chiffré et signé

résumé: Le DNS d'origine parle en clair et croit tout ce qu'on lui dit. DNSSEC permet de vérifier qu'une réponse est authentique, de la racine jusqu'au domaine. DoT et DoH cachent vos questions aux curieux. Ce que chacun protège, et ce qu'il laisse passer.

Sèna s'installe au maquis, commande une Flag bien fraîche et se connecte au Wi-Fi. Son portable demande aussitôt une bonne dizaine de noms : sa messagerie, son réseau social, la météo, sa banque. Chaque question part en clair, dans un petit paquet UDP. Le gérant du maquis pourrait tout lire, s'il en avait envie. Le fournisseur d'accès aussi. Et ce n'est pas le plus grave.

Le plus grave, c'est que le DNS de 1987 n'a aucun moyen de vérifier une réponse. Il accepte la première qui arrive avec le bon numéro de question. Quand le DNS a été conçu, Internet reliait quelques universités qui se faisaient confiance. Personne n'imaginait qu'un jour quelqu'un aurait intérêt à mentir.

!! [Avant de commencer] Il faut avoir suivi la séance [DNS](#/livre/dns) : la délégation, les enregistrements, le résolveur. Un peu de [TLS](#/livre/tls) aide aussi, mais vous pouvez y revenir ensuite.

## Deux problèmes différents

On mélange souvent deux questions qui n'ont rien à voir.

La première est celle du **secret**. Qui peut lire la liste des noms que vous demandez ? Avec le DNS classique, tout le monde sur le chemin : le Wi-Fi, la box, le fournisseur, et n'importe quel routeur entre vous et le résolveur. Cette liste en dit long sur une personne. Une seule question vers le site d'un hôpital, d'une religion ou d'un parti politique suffit parfois.

La seconde est celle de l'**authenticité**. La réponse que vous recevez est-elle celle que le propriétaire du domaine a publiée ? Une fausse réponse peut envoyer votre navigateur vers un autre serveur que le bon. C'est ainsi que fonctionnent beaucoup de blocages de sites décidés par des États ou des opérateurs : leur résolveur répond simplement « ce nom n'existe pas », ou donne une autre adresse.

En 2008, le chercheur Dan Kaminsky a montré qu'on pouvait même empoisonner le cache d'un résolveur à distance, en quelques secondes. Tous les éditeurs de logiciels DNS ont corrigé leurs programmes en secret, puis le même jour. Les correctifs rendent l'attaque beaucoup plus difficile, sans la rendre impossible. Ils ont surtout convaincu tout le monde qu'il fallait une vraie solution.

Aujourd'hui, chaque problème a sa réponse. **DNSSEC** s'occupe de l'authenticité. **DoT** et **DoH** s'occupent du secret. Ils ne se remplacent pas : on peut avoir l'un sans l'autre.

Commencez par constater le problème. Sèna demande le même nom deux fois. La première question passe en clair, la seconde par TLS. tcpdump écoute sur sa carte, exactement comme pourrait le faire n'importe quel appareil sur le chemin :

@labo dnssec vue=echelle node=sena titre="Ce que voit un curieux"
sena: tcpdump -n -c 8 port 53 or port 853 & sleep 0.1; dig +short www.reseau.fr; dig +tls +short @9.9.9.9 www.reseau.fr => en clair sur le port 53, illisible sur le port 853

Sur la ligne du port 53, on lit « A? www.reseau.fr. », puis la réponse « A 203.0.113.6 ». Sur le port 853, on voit qu'une connexion s'ouvre vers 9.9.9.9, et puis plus rien de compréhensible.

## DNSSEC : signer les réponses

L'idée est la même que pour un document officiel. Le propriétaire de la zone signe chacune de ses fiches avec une **clé secrète**. Il publie la **clé publique** correspondante dans sa zone. N'importe qui peut alors vérifier la signature, mais personne d'autre ne peut en fabriquer une.

DNSSEC ajoute trois types d'enregistrements :

| Type | Où | Ce qu'il contient |
| --- | --- | --- |
| RRSIG | à côté de chaque ensemble de fiches | la signature, sa date de début et de fin, le numéro de la clé |
| DNSKEY | au sommet de la zone | la clé publique de la zone |
| DS | chez le parent | l'empreinte de la clé de la zone fille |

Il reste un problème évident. Si un menteur peut fabriquer une fausse réponse, il peut aussi fabriquer une fausse clé, et signer sa fausse réponse avec. Comment savoir que la clé de reseau.fr est la bonne ?

La réponse est l'enregistrement **DS**. C'est le .fr qui publie l'empreinte de la clé de reseau.fr, et le .fr signe cette empreinte avec sa propre clé. Pour croire la clé du .fr, on regarde l'empreinte publiée par la racine, signée par la racine. Et la clé de la racine ? Celle-là, on la connaît d'avance. Elle est écrite dans tous les logiciels qui valident, comme on apprend par cœur le numéro de téléphone d'un proche. C'est l'**ancre de confiance**.

On obtient une chaîne, de la racine jusqu'à la réponse :

1. la clé de la racine est connue d'avance ;
2. la racine signe l'empreinte de la clé du .fr ;
3. le .fr signe l'empreinte de la clé de reseau.fr ;
4. reseau.fr signe l'adresse de www.reseau.fr.

Si un seul maillon manque ou ne correspond pas, toute la chaîne tombe.

ii [La cérémonie de la clé] La clé secrète de la racine est gardée dans deux coffres, aux États-Unis, sur la côte est et sur la côte ouest. Plusieurs fois par an, une dizaine de personnes venues du monde entier, chacune avec sa carte à puce, se réunissent pour l'utiliser lors d'une « cérémonie » filmée et diffusée en direct. Sans un nombre minimum d'entre elles, impossible d'ouvrir le coffre. La clé actuelle date de 2017. Une nouvelle, créée en 2024, doit prendre le relais.

Voyons cela dans le laboratoire. Parakou, le résolveur du fournisseur, vérifie les signatures. Quand tout concorde, il met le drapeau **ad** dans sa réponse. Avec `+dnssec`, vous voyez en plus la signature elle-même. Ensuite, `delv` refait tout le travail sur la machine de Sèna, sans faire confiance au résolveur :

@labo dnssec vue=echelle node=sena titre="Une réponse signée, vérifiée deux fois"
sena: dig www.reseau.fr => le drapeau ad : Parakou a vérifié
sena: dig +dnssec www.reseau.fr => la réponse et sa signature RRSIG
sena: dig +dnssec DS reseau.fr => l'empreinte publiée par le .fr, signée par le .fr
sena: delv www.reseau.fr +vtrace => la chaîne vérifiée maillon par maillon

Regardez la vue Échelle pendant la première commande. Après avoir trouvé l'adresse, Parakou pose encore quelques questions : la clé de la racine, l'empreinte et la clé du .fr, puis celles de reseau.fr. C'est le prix de la vérification. Ces réponses restent en cache, comme les autres, et la fois suivante tout va très vite.

### Quand la chaîne casse

Un domaine signé mais mal entretenu devient injoignable. C'est le revers de DNSSEC. Le cas le plus courant : l'administrateur change la clé de sa zone et oublie de mettre à jour l'empreinte chez son registre. Le DS du parent ne correspond plus à aucune clé, et chaque résolveur qui valide refuse la réponse.

Le domaine panne-dnssec.fr du laboratoire est dans ce cas. Le résolveur répond SERVFAIL. L'option `+cd` (*checking disabled*) lui demande de ne pas vérifier, et la réponse arrive : la preuve que le problème vient des signatures, pas du serveur. `delv` désigne le maillon cassé :

@labo dnssec vue=echelle node=sena titre="Une signature qui ne correspond plus"
sena: dig www.panne-dnssec.fr => SERVFAIL : le résolveur refuse
sena: dig +cd www.panne-dnssec.fr => sans vérification, la réponse arrive
sena: delv www.panne-dnssec.fr => la clé ne correspond plus au DS du .fr

Ce n'est pas un cas d'école. En septembre 2021, Slack a été injoignable pendant plusieurs heures pour une partie de ses utilisateurs, après une activation de DNSSEC qui s'est mal passée. Retenez le réflexe : un SERVFAIL qui disparaît avec `+cd`, c'est presque toujours un problème de signatures.

!! [Ce que DNSSEC ne fait pas] DNSSEC ne chiffre rien : les questions et les réponses restent lisibles. Il ne protège pas non plus le dernier bout du chemin. Si Parakou vérifie la réponse, puis l'envoie en clair à la box, qui l'envoie en clair à Sèna, quelqu'un peut encore la modifier entre la box et Sèna. Pour être couvert jusqu'au bout, il faut que la machine vérifie elle-même (comme delv), ou que le chemin jusqu'au résolveur soit chiffré.

### Signer sa propre zone

Avec BIND, c'est devenu presque facile. Une ligne suffit dans la déclaration de la zone :

```
zone "reseau.fr" {
    type primary;
    file "/etc/bind/db.reseau.fr";
    dnssec-policy default;
};
```

BIND crée la clé, signe toutes les fiches, et refait les signatures avant qu'elles n'expirent. Il reste une étape que BIND ne peut pas faire pour vous : donner l'empreinte de votre clé à votre bureau d'enregistrement, qui la transmettra au registre. Sans DS chez le parent, votre zone est signée, mais personne ne peut le vérifier. Les résolveurs la traitent comme une zone non signée.

Où en est-on ? La racine est signée depuis 2010. Presque toutes les extensions le sont aussi, dont le .fr. Mais au niveau des domaines eux-mêmes, la signature reste minoritaire dans la plupart des pays. Du côté des résolveurs, la vérification est beaucoup plus répandue : les grands résolveurs publics et de nombreux fournisseurs d'accès valident systématiquement.

## DoT et DoH : chiffrer les questions

Pour le secret, l'idée est simple : faire passer le DNS dans un tunnel TLS, le même chiffrement que pour les sites en HTTPS.

**DoT** (*DNS over TLS*, 2016) ouvre une connexion TLS vers le résolveur, sur le port **853**, et y fait passer les questions DNS. Un observateur voit qu'une connexion part vers un résolveur, mais ne lit rien de ce qu'elle contient. Android l'utilise depuis 2018 sous le nom « DNS privé ».

**DoH** (*DNS over HTTPS*, 2018) va plus loin dans la discrétion. La question DNS est glissée dans une requête HTTPS ordinaire, sur le port **443**, vers une adresse comme `https://9.9.9.9/dns-query`. Vu de l'extérieur, c'est du trafic Web comme un autre. Firefox, Chrome, Edge, Windows 11 et iOS savent s'en servir.

Il existe aussi **DoQ**, le DNS sur QUIC (2022), qui évite la poignée de main de TCP et profite des avantages de QUIC.

Dans le laboratoire, Kétou est un résolveur public qui accepte les trois façons de poser une question. dig sait utiliser DoT et DoH, et curl peut chercher le nom d'un site par DoH avant de le visiter, comme un navigateur :

@labo dnssec vue=echelle node=sena titre="Le même nom, par trois chemins"
sena: dig @9.9.9.9 www.reseau.fr => en clair, port 53
sena: dig +tls @9.9.9.9 www.reseau.fr => dans un tunnel TLS, port 853
sena: dig +https @9.9.9.9 www.reseau.fr => dans une requête HTTPS, port 443
sena: curl --doh-url https://9.9.9.9/dns-query http://www.reseau.fr/ => curl trouve le site par DoH

Comparez les temps de réponse. Les versions chiffrées commencent par ouvrir une connexion TCP et négocier TLS, ce qui coûte quelques allers-retours. Une fois la connexion ouverte, on la garde pour les questions suivantes, et la différence s'efface.

### Ce que DoH change, en bien et en moins bien

DoH a fait des vagues. Il cache vos questions au Wi-Fi du maquis et à votre fournisseur, c'est son but. Mais il les cache aussi à l'administrateur du réseau de votre entreprise ou de votre école, qui s'en servait parfois pour bloquer des sites dangereux. Et quand un navigateur choisit lui-même son résolveur, les questions de millions de personnes se retrouvent chez quelques grandes entreprises. Le secret ne disparaît pas : il change de mains. Choisissez donc un résolveur dont vous acceptez la politique de confidentialité.

Gardez aussi en tête que le DNS n'est qu'une fuite parmi d'autres. Quand le navigateur ouvre ensuite la connexion HTTPS, il annonce le nom du site en clair dans son premier message (l'extension SNI, vue dans la séance [TLS](#/livre/tls)). Une extension récente, ECH (*Encrypted Client Hello*), chiffre ce dernier morceau. Elle commence à se répandre.

## Qui protège quoi

| Menace | DNS classique | DNSSEC | DoT / DoH |
| --- | --- | --- | --- |
| Lire vos questions sur le chemin | possible | possible | impossible jusqu'au résolveur |
| Modifier une réponse en route | possible | détecté (si quelqu'un vérifie) | impossible jusqu'au résolveur |
| Un résolveur qui ment | possible | détecté | possible |
| Le résolveur connaît vos questions | oui | oui | oui |

La dernière ligne compte. Quelle que soit la technique, le résolveur que vous utilisez voit tout. Le seul moyen d'y échapper est d'avoir votre propre résolveur, qui interroge lui-même la racine et les serveurs de chaque domaine. Mais ces serveurs-là voient alors arriver vos questions directement.

Mettez tout cela en pratique :

@tp dnssec

## Ce qu'il faut retenir

- Le DNS d'origine a deux faiblesses : tout le monde peut lire les questions, et personne ne peut vérifier les réponses.
- DNSSEC signe les fiches. La confiance descend de la racine (l'ancre de confiance) vers chaque zone, grâce aux empreintes DS publiées par les parents.
- Un résolveur qui valide met le drapeau ad sur les réponses vérifiées, et répond SERVFAIL si une signature ne correspond pas. `dig +cd` et `delv` aident à trouver le problème.
- DNSSEC ne chiffre rien. DoT (port 853), DoH (port 443) et DoQ chiffrent le trajet jusqu'au résolveur.
- Le résolveur choisi voit toujours vos questions : choisissez-le avec soin.

## Projet de la séance

Vérifiez une réponse signée, trouvez pourquoi un domaine est injoignable, puis cachez vos questions DNS.

@quiz
? Un résolveur qui valide répond SERVFAIL pour un domaine, mais `dig +cd` donne bien une adresse. Que faut-il soupçonner en premier ?
+ Un problème de signatures DNSSEC, par exemple un DS qui ne correspond plus à la clé
- Un serveur DNS en panne
- Un TTL trop court
= +cd désactive la vérification. Si la réponse arrive avec, le serveur fonctionne : c'est la chaîne de signatures qui casse.
? Qui publie l'enregistrement DS de reseau.fr ?
- reseau.fr lui-même
+ La zone parente, le .fr
- La racine
= Le DS est l'empreinte de la clé de l'enfant, publiée et signée par le parent. C'est ce qui relie les deux zones.
? DNSSEC empêche-t-il votre fournisseur d'accès de voir les noms que vous demandez ?
- Oui, les réponses sont chiffrées
+ Non, DNSSEC signe mais ne chiffre pas
= Pour le secret, il faut DoT, DoH ou DoQ.
? Sur quel port passe DNS over TLS ?
+ 853
- 53
- 443
= DoT utilise le port 853. DoH passe par le port 443, comme le Web.
? Avec DoH vers un résolveur public, qui peut encore connaître la liste des noms que vous demandez ?
- Personne
- Seulement votre fournisseur d'accès
+ Le résolveur public lui-même
= Le chiffrement protège le trajet. À l'arrivée, le résolveur lit forcément vos questions pour y répondre.

@projet titre="Un DNS digne de confiance" questions=4 tp=dnssec

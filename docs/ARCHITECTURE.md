# Architecture (décisions)
Vision (utilisateur) : taper une commande et VOIR ce qui se passe réellement, de ma machine au destinataire et retour,
y compris ce qu'on ne voit jamais en vrai (pile TCP/IP, tables, octets). Débutants ET experts. Tout hors-ligne.
Application web installable (PWA), en ligne et sans connexion, PC et téléphone.

Licence du livre : CC BY-NC-SA 2.0 => attribution Éric Lalitte (elalitte) + Romain Guichard (Caelifer), non commercial, même licence.
Le livre s'adresse au lecteur en « vous », l'interface aussi.

## Ouvrir
- `web/index.html` en double-clic (fichiers séparés, pratique pour travailler) ;
- `dist/booklab-reseaux-tcpip.html` : tout en un seul fichier (polices et photos incluses), à envoyer ou poser sur une clé ;
- `dist/site/` : le site à publier tel quel sur un hébergement statique (GitHub Pages, Netlify, Cloudflare Pages…).
  Application installable (PC, téléphone), lisible sans connexion après la première visite.
  Pour l'essayer sur sa machine : `cd dist/site && python3 -m http.server 8000`, puis http://localhost:8000/.

## Application installable (PWA)
- Le site = le fichier unique + `manifest.webmanifest` + `sw.js` + `icons/`, produit par construire.py.
- `web/sw.js` est le modèle du service worker : construire.py y met la VERSION (empreinte du contenu) et la liste des fichiers.
  Les pages du livre (une par langue, ~7 Mo) vivent dans un cache à part, `rx-pages`, que les versions successives du
  service worker gardent tel quel : on ouvre toujours la copie gardée, connecté ou non, et le livre ne se télécharge
  jamais de lui-même. Sans connexion, une page jamais lue (une autre langue) ouvre une page gardée plutôt qu'une erreur.
  Le cache de la version (`rx-VERSION`) ne garde que le manifeste et les icônes. Le manifeste : réseau d'abord (3 s au
  plus), parce que c'est lui que le navigateur relit pour mettre à jour l'icône et le nom de l'app installée. Icônes :
  cache d'abord ; leur adresse porte l'empreinte de l'image (`?v=…`), donc une icône redessinée change le manifeste.
  `version.json` n'est jamais intercepté.
- Mises à jour (installer.js) : connecté, la page lit `version.json` (quelques centaines d'octets) au lancement, au
  retour de connexion, quand on revient sur l'onglet et toutes les heures (pas plus d'une fois par quart d'heure). Si
  le site a plus récent : l'avis « Une nouvelle version de BookLab est disponible (6,9 Mo) » → **Voir** ouvre une
  fenêtre (dates, nouveautés dans la langue du lecteur, taille) avec **Mettre à jour** et **Plus tard**. Rien ne se
  télécharge avant « Mettre à jour » : la page récupère alors la nouvelle page (`cache: 'reload'`), vérifie qu'elle
  porte bien la nouvelle version, la range dans `rx-pages`, puis recharge. « Plus tard » (ou l'avis fermé) : la
  préférence `maj-plus-tard` fait taire l'avis 20 h pour cette version. « Chercher une mise à jour », dans la fenêtre
  des nouveautés, vérifie à la demande (RX.verifierMaj).
  Le fichier téléchargé (file://) lit le `version.json` du site (GitHub Pages autorise la lecture depuis ailleurs) ; ne
  pouvant se remplacer lui-même, il enregistre le nouveau fichier de sa langue dans les téléchargements.
  `version.json` : `version`, `date`, `fichier`, `taille`, `tailles` (par langue), `nouveautes` (par langue, tirées de
  marque.js et du dictionnaire).
  Passage depuis l'ancien système (une copie de la page dans le cache de chaque version, réseau d'abord) : le nouveau
  service worker reprend les pages gardées dans `rx-pages` ; une page trop ancienne pour connaître l'avis
  « Mettre à jour » (elle ne contient pas « rx-pages ») est remplacée une seule fois par celle du site.
- Après une mise à jour : la préférence `version-vue` garde la dernière version vue ; un lecteur qui revient (il a des
  préférences autres que le thème) voit « BookLab a été mis à jour » avec **Voir les nouveautés**, qui ouvre
  RX.nouveautes() (la liste `nouveautes` de marque.js, aussi derrière « Quoi de neuf ? » sur l'accueil).
- `web/js/livre/installer.js` : enregistrement (seulement en http(s) ET si la page a un manifeste, donc ni en file:// ni dans web/),
  avis (RX.avis), couleur de la barre selon le thème, bouton « Installer » (Chrome/Edge/Android ; consigne Partager sur iPhone).
- Icône : `python3 outils/icones.py` (un livre dont la couverture porte un B fait de sept couches ; la couche 1, en bas, sort du livre et devient le câble, terminé par une fiche RJ45). Fond sombre du thème (#10181e). Rendu des PNG par `rsvg-convert`. Le logo de l'en-tête (38 px) et la grande icône de l'accueil, à côté de l'accroche, sont la même image (`icons/icon.svg`).
- Aperçu d'un lien partagé (WhatsApp, Telegram, Facebook…) : `python3 outils/apercu.py` dessine `web/partage/apercu-<langue>.png`
  (1200 × 630, moins de 300 ko) ; `partage()` dans construire.py pose les balises `og:` en tête des pages du site
  seulement. Elles n'entrent pas dans l'empreinte de version : les changer ne propose pas de mise à jour aux lecteurs.
- La progression du lecteur reste dans localStorage (`rx-prefs`), propre à chaque appareil : `projets`, `tp`, `defis`,
  `lecture` (`{séance: {section: secondes}}`) et `labos` (`{« séance#n »: [numéros des commandes lancées]}`). `lus`
  (séances terminées) en est DÉDUIT par web/js/livre/suivi.js, jamais coché à la main ; l'ancien `avance` (défilement) n'est plus lu.
- Progression réelle (suivi.js) : construire.py compte les mots de chaque section (`mots: [[id-du-h2, n], …]`, « » avant
  le premier titre) ; une section est lue après max(4 s, min(240 s, mots / 8)) passés à l'écran (moitié de la zone visible
  ou 60 % de la section, onglet visible, compté chaque seconde). Activités : chaque @labo (toutes ses commandes proposées,
  sur la bonne machine, signalées par l'option `surCmd` du Labo), le quiz (répondu jusqu'au bout : clé « séance:quiz »
  dans `defis`), chaque @tp, le @projet. Pourcentage = (lecture + activités faites / activités) / 2 ; 100 % seulement si
  tout est fait. Remise à zéro : `RX.suivi.raz([ids])` (séance, niveau) et `RX.suivi.razTout()` ; tests/cas-suivi.js.

## Les langues (français d'origine, anglais, chinois ; fon, yoruba, mina plus tard)
- Le français est la langue d'origine et la clé de tout. `web/js/livre/langue.js` (chargé juste après marque.js et les
  dictionnaires) fixe RX.LANGUE : une page publiée la porte (RX.LANGUE_PAGE, posé par construire.py) ; en travail,
  `web/index.html?lang=en`, sinon la préférence `langue`, sinon `fr`. `RX.t('Séance {n}', { n })` rend le texte traduit
  ou le français ; pluriel `{n:séance|séances}` (fr : singulier pour 0 et 1 ; en : pour 1 ; zh : jamais) ; `RX.date(d)`.
  Dans les fichiers de l'application, `tr = RX.t`. Le texte fixe de index.html porte `data-t` (texte) ou
  `data-ta="aria-label,title,placeholder"` ; `RX.traduirePage()` le traduit. marque.js reste en français : langue.js le traduit.
- Interface : `web/js/langues/<code>.js` = `RX.TRAD.<code> = { "texte français": "traduction" }` (JSON pur, lu aussi par
  construire.py). `python3 outils/langues.py` liste ce qui manque ; `--completer` ajoute les clés manquantes (vides = le
  français s'affiche) ; `--nettoyer` retire les clés mortes. Les clés sont prises dans le code (littéraux passés à
  `RX.t('…')` ou `tr('…')`), dans marque.js et dans index.html : écrire un nouveau texte = l'écrire dans `tr('…')`.
- Cours : `contenu/<code>/programme.md`, `contenu/<code>/glossaire.md`, `contenu/<code>/chapitres/<id>.md`, même balisage
  que le français. Règles vérifiées par construire.py et tests/cas-langues.js : mêmes séances dans le même ordre ; dans
  une séance, autant de titres (##, ###, ####) que le français et dans le même ordre (ils reprennent ses ancres, donc les
  liens #/livre/ID/SECTION et la progression valent dans toutes les langues) ; mêmes activités au même endroit (@labo,
  @anim, @tp, @quiz, @projet), mêmes commandes dans les labos (seule l'explication après « => » se traduit), même nombre
  de questions, mêmes photos ; le glossaire a les mêmes termes dans le même ordre (il reprend leurs ancres). Les repères du
  format restent en français (« ## Niveau N · », « id: … · durée: … », « Pratique : », `résumé:`). La durée affichée se
  traduit, le temps compté (`minutes`) vient du français. Le chinois compte deux caractères pour un mot (temps de lecture).
- Une séance pas encore traduite garde le texte français, marquée `vo` : l'application l'annonce en tête (classe .vo) et met
  lang="fr" sur le corps. construire.py dit à la fin combien de séances sont traduites par langue.
- Construction : `web/js/livre/contenu.js` (fr), `contenu-en.js`, `contenu-zh.js` ; chacun appelle `RX.poserLivre(code, livre)`.
  Une page tout-en-un par langue : `dist/booklab-reseaux-tcpip.html`, `…-en.html`, `…-zh.html` (seuls le contenu et le
  dictionnaire de sa langue y sont). Le site : le français à la racine de `dist/site/`, l'anglais dans `en/`, le chinois dans
  `zh/` (RX.RACINE = '../'), un seul manifeste, un seul service worker, une seule version (empreinte de toutes les pages).
  Sur la page française du site, un petit script de l'en-tête renvoie vers en/ ou zh/ si c'est la langue choisie.
- Le choix de langue (sélecteur #langue de l'en-tête) : `RX.changerLangue(code)` garde la préférence et va à la page de
  cette langue en gardant l'adresse dans le livre (#…) ; le fichier téléchargé ouvre le site dans l'autre langue.
- Service worker : chaque page de langue a sa place dans `rx-pages` (clé = son chemin). La page ouverte demande à être gardée
  (`postMessage({ garder })`, depuis installer.js) ; « Mettre à jour » ne remplace que la page de sa langue. Les autres
  langues ne sont jamais téléchargées d'office.
- Textes écrits dans le code (simulateur, 3D, explications de lignes.js et pourquoi.js, aide des commandes, consignes des
  TP, animations, noms des réseaux, sorties des commandes) : `contenu/code/<dossier>/<fichier>.txt`, une entrée par texte :
  `§ <littéral tel qu'écrit dans le source, sans ses guillemets>`, puis `en …` et `zh …`. construire.py remplace chaque
  littéral dans la copie du JS de la page de cette langue (tous les littéraux identiques du fichier ; `§2 …` vise la 2e
  occurrence seulement). Un gabarit `…${x}…` garde ses `${…}` ; le texte français logé dans un `${… ? '…' : '…'}` se
  traduit dans l'entrée, et le tout doit rester du JS valide (pas d'apostrophe nue dans une chaîne '…' imbriquée). Les
  espaces au début et à la fin d'une traduction comptent. `python3 outils/textes_code.py [filtre]` : ce qui manque ;
  `--extraire js/x.js DEBUT NOMBRE [--tout]` puis `--fusionner js/x.js FICHIER` (lignes « N en … », « N zh … », « N - »
  pour laisser en français) ; `--arbre en DIR` construit une copie traduite de web/js, que l'on teste avec
  `RX_JS=DIR gjs tests/moteur.js` (sept échecs attendus : ceux qui vérifient un texte français, « Pourquoi » et « voyage »).
- Ce qui reste en français exprès, car c'est le monde simulé ou ce que lignes.js relit : fichiers de configuration,
  commentaires des zones DNS, pages web, courriers, commandes tapées dans les TP, LISEZMOI, noms de scripts ; sorties de
  Windows (cmd, PowerShell), console du switch, ligne dmesg d'IP en double, message de scp, « ERROR: la commande a
  échoué », message d'ospfd, tasklist. Dans lignes.js, ne jamais traduire les textes de recherche (premier élément des
  couples de M : en-têtes de colonnes) ni les clés comparées à la sortie ('série', 'Started', 'Certificate', 'Finished',
  'désactivée', 'connectée', 'bloquée', 'Host', 'Running on'…), ni les classes CSS 'démarré'/'arrêté', 'libre',
  'oui'/'non'/'vide'. Les vérifications des TP (tp.js) comparent des chaînes, pas le texte affiché.

## Principes
- Scripts JS classiques (pas d'ES modules) sur l'espace `RX` : marche en file://, sans build ni Node.
- Moteur à événements discrets, horloge virtuelle (ms), DÉTERMINISTE, synchrone. Les trames sont de VRAIS octets.
- Processus shell = générateurs ; `yield attente` où attente = fonction(reprendre). Pas de Promises dans le moteur.
- Le moteur émet un JOURNAL ({i,t,node,k,L,dir,jid,bytes,s,x,…}) ; l'UI ne fait que l'observer.
  s = phrase débutant, x = détail expert ; jid = trajet d'un datagramme de bout en bout.
- Le lecteur (labo/lecteur.js) rejoue le journal à vitesse humaine, et accélère seul quand le trafic explose.
- Couleur = couche OSI, partout (livre, coupe, octets, animations) : --c7 --c4 --c3 --c2 --c1.

## Fichiers
web/js/net/{util,codec,sim,kernel,tcp,services}.js  moteur ; services.js = DNS (résolveur, BIND, dnsmasq), DHCP, radvd, Apache, SSH…
                                                     et fichiers par défaut des paquets
web/js/net/{nft,wg,netns,ospf,quic,pki,dnssec,flux,secu,cloud}.js   nftables, WireGuard, espaces de noms et ponts, OSPF (FRR),
                                                     QUIC/HTTP3 et Caddy, certificats X.509, DNSSEC, gros transferts au débit,
                                                     protections d'un switch administrable, cloud (VPC, groupes de sécurité)
web/js/shell/{fs,shell,cmd-*,aide}.js                système de fichiers, shell, commandes Linux/Windows/Cisco, aide ;
                                                     cmd-{nft,wg,ns,docker,cloud,mobile,auto,frr,mail,mesure,secu,tls,ssh,ps}.js
web/js/shell/python{,-eval,-mod}.js                  le petit Python : analyse, exécution (générateurs), modules et commande python3
web/js/labo/*.js                                     laboratoire : réseaux prêts (topos), coupe, plan, échelle, trame, terminal, TP,
                                                     pourquoi.js (explication des lignes du terminal), lignes.js (règles par commande),
                                                     voyage.js + voyage3d.js (« Suivre en 3D »)
web/js/vendor/three.min.js                           three.js r159 (MIT, licence dans three-LICENSE), global THREE
docs/GUIDE.md, README.md                             guide d'utilisation et d'installation, présentation du projet
web/js/livre/widgets.js                              outils des animations (RX.W) et questions (RX.quiz)
web/js/livre/anims-{couches,cables,adresses,services}.js   les animations du livre (RX.anims[nom](élément, data-*))
web/js/livre/contenu.js                              PRODUIT par outils/construire.py, ne pas modifier
web/js/livre/app.js                                  pages, sommaire, recherche, progression, montage paresseux
web/js/livre/accueil.js                              page d'accueil (RX.pageAccueil) : concept, aperçu joué tout seul, parcours
web/js/livre/projet.js                               fiche « Projet du chapitre » (voir plus bas)
web/js/livre/marque.js                               nom, signature, sous-titre, adresse du site : SEULE source (lue aussi par construire.py)
web/js/livre/langue.js, web/js/langues/*.js          langue de la page, RX.t, dictionnaires de l'interface (voir « Les langues »)
outils/langues.py                                    textes de l'interface à traduire, langue par langue
contenu/en/, contenu/zh/                             le cours traduit (programme, glossaire, chapitres)
web/js/livre/qr.js                                   générateur de QR codes (RX.qr, RX.qrSVG), comparé à segno dans tests/cas-qr.js
web/js/livre/suivi.js                                progression réelle : lecture au temps passé, activités, pourcentage, remises à zéro
web/js/livre/progression.js                          RX.fenetre (dialogue), progression en fichier ou par QR code (#/reprise/CODE, fusion sans effacer)
.github/workflows/pages.yml                          à chaque envoi sur main : construire, tester, publier dist/site/ sur GitHub Pages
version.json (dist/site/)                            empreinte + date (aussi dans RX.VERSION), tailles et nouveautés par langue : lu par
                                                     l'avis de mise à jour (site installé comme fichier téléchargé)
contenu/programme.md                                 LE PLAN DU COURS : niveaux, séances (id, durée, objectifs, pratique), dans l'ordre
contenu/chapitres/<id>.md                            le texte d'une séance (balisage décrit en tête de construire.py) ; absent = « à venir »
contenu/photos.md                                    les photos du cours : id | File:nom sur Wikimedia Commons | recadrage facultatif
outils/photos.py                                     télécharge ces photos (licences libres seulement), recadre, enregistre web/img/ID.webp
                                                     (960 px) et écrit l'auteur, la licence et le lien dans web/img/credits.json
outils/reprise.py                                    part du texte reprise mot pour mot du PDF d'origine (objectif : 0 %)
outils/construire.py                                 chapitres -> contenu.js + dist/booklab-reseaux-tcpip.html + dist/site/
web/sw.js, web/js/livre/installer.js, outils/icones.py   application installable (voir plus haut)
docs/ERRATA.md                                       erreurs du livre d'origine et corrections
archive/                                             ancien prototype, conservé

## Le cours : un programme, pas une copie du PDF
- Le PDF du Site du Zéro n'est qu'une INSPIRATION (ton, façon d'aborder). Chaque séance est écrite avec nos mots, à jour
  pour 2026 (IPv6, Wi-Fi 6/7, QUIC, TLS 1.3, iproute2…), et `outils/reprise.py` doit rester proche de 0 % pour elle.
- contenu/glossaire.md : un terme par bloc, `**Terme** (autres noms) · id-de-séance`, puis la définition. construire.py
  (`glossaire()`) vérifie que la séance existe et qu'aucun terme n'est en double, trie, et range le tout dans `RX.LIVRE.glossaire`.
  La page `#/glossaire/ID` l'affiche ; la recherche l'indexe. C'est aussi la base des futurs glossaires traduits.
- contenu/programme.md : 7 niveaux, 42 séances. construire.py le lit (`programme()`), ordonne les séances, numérote,
  et publie les « à venir » (sans fichier) avec leurs objectifs : RX.LIVRE = { intro, parties: [{ n, titre, desc,
  chapitres: [{ id, n, titre, duree, objectifs, pratique, projetNiveau?, avenir? , html… }] }] }.
- Le titre d'une séance vient du programme ; le fichier n'apporte que « résumé: » et le corps.
- Une séance : objectifs (en haut, depuis le programme), explication, pratique (@labo, @anim, @tp), « Ce qu'il faut
  retenir », « Projet de la séance » (@quiz ≥ 4 questions, @tp, @projet).

## Parcours de l'application
- `#/` accueil (accueil.js) : explique le concept et le public, ne donne PAS le simulateur. L'aperçu est un vrai
  simulateur en lecture seule (Lecteur + VueFilm + Terminal sans saisie) qui tape `ping` puis `traceroute` sur `simple`,
  recommence 14 s après la fin, et se met en pause hors de l'écran (IntersectionObserver).
  La section « Le voyage en 3D » présente la 3D ; demo3D() construit `routageok`, y lance `ping -c 1 192.168.11.1`
  avec RX.executer(…, { tty: true, sh }) puis ouvre RX.Voyage3D directement, sans passer par un labo.
- `#/livre/…` le cours : les laboratoires, questions et schémas n'apparaissent qu'aux endroits où le chapitre les place.
- `#/labo/<réseau>` le salon de simulation : accès libre à tous les réseaux (RX.TOPOS), comme un bac à sable de code.
- `#/tp/<id>` les TP guidés.

## « Pourquoi cette ligne ? » (terminal)
- Toute sortie d'une commande vers le terminal est étiquetée par le shell (shell.js, `etiq`) :
  `{ k: 'ligne', prog, cmd, node, win }`, sauf si la commande a déjà joint ses propres données (`x.ln(texte, ex)`).
  Le shell les transmet dans l'événement tty (`e.ex`) ; le terminal rend la ligne cliquable (« ? ») et l'explique dessous.
- web/js/labo/pourquoi.js : EXPLIQUER[ex.k](ex, sim, texte) découpe la ligne en morceaux (texte ou RegExp, couche, phrase)
  et s'appuie sur le journal (relais = routeurs qui ont baissé le TTL, ARP, horaires) ; boutons « Revoir » = lecteur.aller().
  ping et traceroute ont leurs propres données (ping-rep, ping-err, trace…). Le paragraphe « D'où ça vient » vient de `src`.
- web/js/labo/lignes.js (RX.lignes) : `ex.k === 'ligne'`, les règles par programme `regles(progs, [[regex, (m, c) => …]])`
  pour ip, ifconfig, route, arp, ss, netstat, hostname, cat (fichiers réseau), curl, wget, lynx, dig, host, nslookup,
  dhclient, ssh, nc, telnet, arping, ethtool, tcpdump, ping, et côté Windows ipconfig, tracert, route print, getmac…
  Chaque règle rend `{ M, plus, src }` ; `src` dit d'où vient la ligne : `{ table: 'cartes'|'routes'|'voisins'|'prises'|'fichier' }`
  ou `{ paquet: 'dns'|'http'|'tls'|'dhcp'|'syn'|'arp'|…, sens: 'recu'|'envoye', mot }`. `RX.lignes.vide` explique une sortie vide.
- Ajouter une commande : ses règles dans lignes.js, puis la commande dans tests/cas-lignes.js (qui vérifie que CHAQUE ligne
  affichée a une explication, reconstituée ligne entière comme dans le terminal).

## « Suivre en 3D » (sur demande, bouton sous le terminal)
- Rien ne change quand on tape Entrée : la 3D s'ouvre seulement si le lecteur clique « Suivre en 3D ». Elle raconte
  la dernière commande tapée dans ce labo.
- web/js/labo/voyage.js, RX.voyage.construire(sim, indexCmd) : aucun DOM. Il relit sim.journal à partir de l'événement
  'cmd', garde ce qui descend de ce jid (sim.trajets), range les paquets un par un (les enfants, ARP par exemple,
  là où ils naissent) et écrit des « plans » : {cle, titre, texte, plus, champs, table, couches, vue, tty, phase, node}.
  Le Narrateur ajoute ce que le journal ne dit pas mais qui se passe vraiment : fork/exec du shell, appel système
  (sendto, connect, write…), file d'attente, pilote et anneau TX, carte (DMA, préambule, CRC), codage sur le support
  (MLT-3, PAM-5, laser, OFDM), propagation, interruption à l'arrivée. `nouveau` marque la première fois qu'une `cle`
  apparaît : les répétitions passent en accéléré, sauf si « S'arrêter partout » est coché (préférence v3-tout).
- Le texte principal de chaque plan se lit sans rien connaître ; les noms techniques vont dans `plus`. Le test
  cas-voyage.js refuse une liste de sigles (JARGON) dans les titres et les textes. `effet` demande une mise en scène
  (ok, non, eclair, porte, tampon, fete, naissance). V.bilan : machines, passages sur un support, durée réelle.
- Wi-Fi : web/js/net/codec.js, `RX.codec.radio(trameEthernet, o)` récrit la trame pour l'air (802.11, données QoS,
  3 adresses, 4 entre deux bornes, en-tête CCMP + sceau MIC si le réseau est protégé, FCS), `dissequerRadio(b)` en
  donne les champs, et `RX.radio(sim, evenementTx)` trouve le sens, la borne (BSSID dans sim.ondes ou n.def.wifi) et
  la protection. Le simulateur, lui, garde des trames Ethernet : c'est ce que voit un vrai système, la conversion
  se faisant dans la pile Wi-Fi. Le chiffrement est simulé (octets brouillés, pas d'AES). La vue Trame (details.js)
  montre la trame radio pour un événement tx sur un lien wifi.
- web/js/labo/voyage3d.js : Scene3D (three.js) dessine une tour par machine (un étage par couche, la frontière
  utilisateur/noyau), les câbles, les modules (shell, processus, appel système, file, pilote, carte, signal, ASIC,
  écran), le paquet en enveloppes imbriquées et les tables en panneaux. RX.Voyage3D est la fenêtre (frise des phases,
  carte de commentaire, trajet, chronomètre, bilan, mots du glossaire cliquables (RX.LIVRE.glossaire + LEXIQUE),
  ← →, Espace, A, V, Échap). Scene2D : la même interface (jouer, vueEnsemble, detruire) sur une toile 2D, pour les
  appareils sans WebGL, après une perte de contexte (webglcontextlost) ou une image trop lente (> 90 ms en moyenne,
  après un premier essai à 1 pixel par point) ; préférence v3-mode. Les bits sont des cases dessinées sur toile
  (dessinBit : pleine pour 1, vide pour 0), partagées par les deux scènes ; en 3D, posées à deux hauteurs avec la trace du
  signal. Netteté : textes et panneaux dessinés à 2×, densité de pixels jusqu'à 2, anisotropie maximale ; le sol et la
  grille se dessinent en premier (renderOrder) pour ne pas assombrir les objets transparents.
- Les terminaux du voyage : construire() rend V.ecran (les lignes du terminal de départ) et V.dest (la machine d'en
  face : la plus contactée, sinon la première qui répond ; mode 'terminal' si un terminal y a écrit quelque chose à
  cause de la commande, sinon 'capture' avec RX.ligneTcpdump). Chaque ligne porte n, le plan où elle s'affiche : le
  dernier plan déjà joué de son trajet (e.jid = sim.cause du tty), à défaut le dernier plan qui la précède ; n ne
  recule jamais. Voyage3D affiche les deux terminaux (à droite ; dans la carte sous 700 px) et explique les lignes
  avec RX.pourquoi, sans ses boutons qui pilotent le lecteur du labo. RX.executer(…, { tty: true }) écrit les sorties
  au journal comme un vrai terminal, pour les tests. RX.ouvrirVoyage(labo) calcule
  d'avance la fin de la commande (sim.pas() jusqu'à l'invite), met le lecteur en pause et le relance à la fermeture.
- Taper dans la 3D : Voyage3D reçoit o.lancer(cmd) (et o.sh pour l'historique et la complétion) et ajoute un champ au
  terminal de départ ; Entrée appelle o.lancer, qui rend { V, invite, arrete } ou { err }, puis la fenêtre se ferme
  sans rendre la main (fermer(true)) et un nouveau Voyage3D s'ouvre avec les mêmes options et le même mode. Dans le
  labo, lancerLabo passe par Terminal.lancer (le vrai terminal, donc les TP le voient), calcule la suite avec
  preparer(labo, d, 10000) puis rattrape le lecteur pour que le terminal du labo affiche tout. Hors labo (démonstration
  de l'accueil), RX.lancerPourVoyage passe par RX.executer(…, { max: 10000 }). Au-delà de 10 s simulées, ou si le
  programme attend une saisie, la commande est interrompue comme avec Ctrl+C (o.arrete, puis un avis).
- Disposition : Voyage3D.placer() choisit this.disp = 'large', 'portrait' (largeur ≤ 700 px) ou 'paysage' (hauteur
  ≤ 520 px et plus large que haute), et pose .compact / .paysage sur .v3d (le CSS ne dépend pas d'une media query).
  En compact : en-tête d'une ligne et menu ⋯ (ouvrirMenu), panneau à onglets (onglet), repliable (replier, préférence
  v3-replie), gestes sur le panneau (pointer events, touch-action: pan-y). Les scènes reçoivent o.disp() et o.libre()
  (la bande libre entre l'en-tête et le panneau) : Scene3D décale la caméra (setViewOffset) pour centrer cette bande,
  Scene2D y dessine ; recadrer() relance taille() quand le panneau change vraiment de hauteur.
- L'essentiel : voyage.js calcule aussi V.essentiel, la liste triée des plans à garder. Obligatoires : le premier, le
  dernier, le début de chaque phase et chaque plan où une ligne s'affiche. Le reste des places (au moins 12, 35 % du
  voyage, au plus 40) est réparti entre les phases selon la racine de leur taille, puis donné aux meilleurs scores :
  premier passage d'un genre d'étape, arrivée chez le destinataire, retour à l'origine, refus ou mise en attente,
  premier passage sur un support, table consultée. Voyage3D l'active d'office au-delà de 60 plans (bouton
  « L'essentiel », touche E, bandeau au départ au-delà de 30) ; Continuer, Retour et la lecture auto sautent alors
  d'un plan gardé au suivant, la frise reste libre.
- tests/cas-voyage.js : chaque commande « Essayez » de chaque réseau doit donner un récit propre (pas d'undefined,
  vues valides, câbles existants, enveloppes nommées).

## Le « Pas à pas » (vue par défaut du laboratoire)
- web/js/labo/film.js, RX.VueFilm : une commande racontée en images, du clavier jusqu'à la ligne du terminal. Ses boutons (Précédente, Pause, Suivante) sont créés une fois et posés au-dessus de `.fl-scene`, dont la hauteur change à chaque étape : ils ne bougent jamais. Dans le labo (`boutons: false`), la barre `.lb-cmds`, au-dessus de la scène et collante, en tient lieu.
  De haut en bas : la frise des phases (ARP, DNS, TCP, HTTP, TLS, SSH, DHCP, ICMP… reconnues au contenu des paquets,
  `phase(octets)`), le chemin avec les appareils dessinés (DESSINS) et l'enveloppe qui roule sur le câble, l'appareil
  et ses couches (l'étage actif), le paquet en poupées russes (`poupees`) avec les champs modifiés, la table consultée,
  la phrase de l'étape et les boutons Précédente / Pause / Suivante.
- En Pas à pas, le lecteur ralentit (`lecteur.lenteur = 2,4`) et la loupe du bas est masquée (elle répéterait le film).
- Écrans de fin : pour une ligne expliquée par pourquoi.js (ping, traceroute, erreurs), `_ecran` montre la ligne dans
  un terminal dessiné, ses morceaux numérotés, et les mêmes numéros sur les champs du paquet reçu (CHAMPS).
  traceroute ajoute un chemin où l'on voit quel routeur a fait tomber le TTL à 0. Pour les autres commandes,
  `_recap` (au signal « calme » du lecteur) : les phases, leur nombre de paquets, « Revoir » chacune, les appareils
  qui ont travaillé et ceux qui n'ont reçu qu'une copie.
- Le résultat (`_resultat`, au signal « calme » ou à l'invite qui suit la commande) : toutes les lignes de la sortie
  dans un terminal dessiné ; un clic sur une ligne la découpe et montre sa source (`_source` : le paquet en poupées avec
  « Revoir ce moment du voyage » via `_trouver`, ou la table / le fichier avec la ligne surlignée). Sans aucun paquet
  (`ip a`, `ipconfig`, `cat`…), `_local` dessine ce qui s'est passé dans la machine. Puis le récapitulatif des phases.
- La ligne arrive dans le journal avant la fin de la montée du paquet : l'écran est attaché à la dernière étape du
  même instant (`ecrans`), montré après elle, puis `lecteur.retenue` laisse 5 s pour le lire. Revoir le voyage le remontre.

## Projets de chapitre
- Chaque chapitre finit par « ## Projet du chapitre » : un mot d'introduction, le quiz, parfois un TP ou un exercice,
  puis `@projet titre="…" questions=N tp=a,b defis=anim:N` qui affiche la fiche de bilan (web/js/livre/projet.js).
- Réussites gardées dans prefs : `defis` (« chapitre:quiz » ou « chapitre:anim » -> meilleur score, via RX.defi),
  `tp` (TP réussis), `projets` (projets réussis : étoile dans le sommaire ; c'est une des activités de la séance, voir suivi.js).
- Un exercice qui compte pour un projet appelle `RX.defi(d.cle, score)` (d.cle est posé par construire.py) et a son libellé dans DEFIS (projet.js).
- tests/cas-contenu.js vérifie chaque fiche : TP existants, exercice présent et branché, quiz d'au moins 4 questions.

## Ajouter quelque chose
- un passage : écrire dans contenu/chapitres/, puis `python3 outils/construire.py` ;
- une animation : `A.nom = (e, d) => { … return film; }` dans un anims-*.js, puis `@anim nom clé=valeur` dans un chapitre ;
- un laboratoire : `@labo réseau vue=… node=… titre="…"` suivi de lignes `machine: commande => explication` ;
- une photo : une ligne dans contenu/photos.md, `python3 outils/photos.py`, regarder le résultat (recadrer au besoin, puis
  `python3 outils/photos.py ID`), et `@photo ID | légende` dans la séance. construire.py refuse une photo sans crédit,
  et range côte à côte (`div.phs`) les photos qui se suivent sans texte entre elles ;
- un réseau : RX.TOPOS dans labo/topos.js ; un TP : RX.TP dans labo/tp.js (chaque étape a sa solution, testée).

## Le simulateur, au-delà des bases
- **Python** (python.js, python-eval.js, python-mod.js ; `RX.python`, `RX.py`) : un sous-ensemble de Python dont l'interpréteur
  est fait de générateurs. `recv()`, `accept()`, `sleep()` ou `input()` rendent la main au simulateur, comme un programme
  endormi dans le noyau. Les sockets sont celles du noyau simulé (mêmes `ss`, mêmes trames). Comportements vérifiés contre
  un vrai Python 3.13 : UDP non connecté → délai dépassé, UDP connecté → ConnectionRefusedError. Tests : tests/cas-python.js.
- **Réseaux prêts** (labo/topos.js) : 29, dont `prog` (le club de code de Porto-Novo) et `pme` (Kanvô, le projet final :
  switch à VLAN, routeur Linux sans configuration, agence derrière WireGuard). `def.apres(sim)` joue des commandes après
  la construction (Mékrou monte son tunnel) ; `RX.construire` remet l'horloge à 0 et décale les horaires WireGuard en conséquence.
- **Services** : dnsmasq lit aussi `/etc/dnsmasq.d/*.conf`, connaît `set:`/`tag:`, `port=0`, `dhcp-authoritative` ;
  BIND connaît les `acl` et valide DNSSEC à travers ses forwarders ; radvd (`RX.confRadvd`) annonce préfixe et RDNSS ;
  Caddy `tls internal` crée sa propre autorité (`RX.caddyPKI` : racine 10 ans, intermédiaire 7 jours, feuille 12 h) ;
  nftables (nft.js) et iptables laissent passer la découverte de voisins IPv6 comme le noyau (états « untracked »).
- **Console des switchs** (cmd-win.js, `RX.Console`) : ses lignes sont étiquetées `prog: 'ios'` et expliquées comme les autres.
- **Fichiers expliqués** (lignes.js, `FICHIERS`) : `cat` d'un fichier de configuration explique chaque ligne ; la première
  entrée dont l'expression correspond au chemin gagne (d'où `unshift` pour les règles plus précises).
  Le shell joint aussi la ligne tapée avant expansion (`ex.brut`), pour expliquer par exemple `echo $?`.

## Vérifier
- `gjs tests/moteur.js [filtre] [-v]` : moteur, services, chaque TP joué avec sa solution, et tout ce que le livre cite
  (animations, réseaux, machines, liens, commandes des laboratoires). Relancer construire.py avant.
- Visuel : Firefox headless piloté par Marionette (voir l'historique des sessions) ; pas de Node ni de Playwright ici.

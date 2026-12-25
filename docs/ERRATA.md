# Erreurs et obsolescences relevées dans le PDF (relecture intégrale, pages = pages du PDF)
F = faute technique ; C = coquille/incohérence ; O = obsolète ; N = nuance nécessaire

## Partie 1
- p8 O chiffres Internet 2010 (1,8 Md) ; p9 carte Opte ancienne
- p12 N hub/couche 1, « proxy » matériel couche 7 ; couches 5-6 « on s'en fiche » (TLS…)
- p16 N 10BASE2 = 185 m réels (pas 200)
- p19 F « on n'utilise que 4 fils sur 8 » : 100BASE-TX oui, 1000BASE-T+ utilise les 8
- p19 F le « x » de 100BTx ne veut PAS dire « commuté » (TX = 2 paires, codage 4B5B)
- p19 N torsade : les deux fils captent le même bruit, annulé en différentiel
- p21-22 O câble croisé : auto-MDIX. (Le livre le dit DÉJÀ p22 : ne pas l'accuser du contraire.)
- p23 C légende « Un Switch » sous une photo de hub
- p23-24 F fibre : « 1000BF » n'existe pas (1000BASE-SX/LX…) ; multimode ≠ lumière blanche (laser VCSEL/LED 850 nm) ; dispersion MODALE (plusieurs trajets), pas chromatique
- p24 O « vous n'utilisez pas la fibre » -> FTTH
- p27 N collision : ordre de grandeur µs (slot time 51,2 µs, backoff exponentiel), pas secondes
- p35 F MAC « unique au monde » : modifiable, VM, MAC aléatoires (bit U/L) ; OUI 24 bits
- p39 F CRC « code de correction » -> détection ; « différent pour chaque message » -> collisions possibles
- p40 N « 18 octets d'en-tête » = 14 en-tête + 4 en-queue (FCS) ; 802.1Q => 1522 ; jumbo 9000
- p46 F « le switch n'a pas de MAC » : administrable/STP/BPDU oui
- p47 N table CAM pleine : effet = inondation (fail-open), parade port-security
- p52 F « failles VLAN hopping corrigées » : dépend de la config (DTP, double tag/VLAN natif)
- p53-57 O Windows XP, ifconfig -> ip ; p59 F « pas de solution » à la boucle -> STP/RSTP 802.1D/w
- p62 C accord « nouveau horizons »
## Partie 2
- p66 C « 4 chiffres décimaux » -> nombres ; p68 C point manquant 11111111.1111100000000000
- p69 F « nombre de machines = 2^n » -> nombre d'ADRESSES ; p70 N exceptions /31 (RFC 3021), /32
- p73 F « obligatoirement » RFC1918 ; N 100.64/10, 127/8, 169.254/16, 192.0.2/24…
- p78 C « 192.168.48./24 » ; p79 F « strictement inférieur » contredit la règle p78 (inférieur OU ÉGAL)
- p81 F tailles = PUISSANCES de 2, pas multiples de 2
- p95 O/N « passerelle de mon réseau = mon adresse » : convention XP ; aujourd'hui « on-link »/0.0.0.0
- p99 F « parcourt les routes une à une » -> PLUS LONG PRÉFIXE (avec 0.0.0.0/0 avant 10.0.0.0/24 p100, l'ordre naïf donnerait un résultat FAUX)
- p101 C 192.168.1.254/24 -> 192.168.1.0/24
- p116-117 F sans route : « connect: Network is unreachable », pas « Destination Host Unreachable » ; (192.168.1.1) C
- p117-119 N eth0:0 = alias, tcpdump écoute en fait eth0 ; même segment L2 => ICMP redirect possibles
- p118 C route add n'affiche pas la table (commande route -n oubliée) ; +3 errors incohérent
- p120 F réponse à travers un routeur => ttl=63 (pas 64) ; stats 192.168.10.254 -> 192.168.11.1 ; « réponses de Debian02 » -> Debian03
- p125 C « arp - a » ; p128 C @MAC 192.168.2.254 -> 192.168.1.254
- p130-134 C prompts debian201 au lieu de 202 pour l'attaquant ; p133 F -T u10000 = 10 000 µs = 100/s, pas 10/s
- p134 parade absente : DAI, entrées statiques, TLS ; rappel légal
- p139 N traceroute doublon : équilibrage ECMP, ou routeur qui ne décrémente pas
## Partie 3
- p142 O netstat -> ss ; p147 F ports « codés en décimal » -> 16 bits ; 65 536 par protocole ET par IP ; port 0 réservé
- p148 N ports éphémères IANA 49152-65535, Linux 32768-60999
- p149 F jeux en ligne surtout UDP ; O streaming = HTTP/TCP ou QUIC ; HTTP/3
- p150 F checksum UDP/TCP/IP = somme en complément à 1, PAS un CRC ; max 65 535
- p155 O 6 drapeaux -> 8 (+ECE, CWR ; NS retiré) ; en-tête TCP 20 à 60 octets
- p158 F Wireshark en root : déconseillé (groupe wireshark)
- p165 F épuisement « juin 2012 » : IANA 3 février 2011, RIPE 14 sept. 2012, dernier /22 25 nov. 2019
- p167 C « réponse de Google » -> Site du Zéro ; p170 C « la machine 2357 » -> 192.168.0.2
- p171 N limite 65 535 ports : par IP/port destination distincts
- p173 F port TCP fermé -> RST (ICMP port unreachable = UDP) ; box : souvent silence (DROP)
- p174 N NAT ≠ pare-feu ; p176 N reverse proxy/SNI
- p181 C requête : GET / HTTP/1.1 + Host ; p184 C 82.238.82.0 -> 82.238.22.0
- p182 vraie trame : 00:50:56:b0:11:46 <- 00:26:bb:16:21:84, 10.8.63.233:60888 -> 10.4.144.100:8080, SYN
- p187 F segment reçu par le serveur : port source 22385 (après NAT), pas 1337
## Partie 4
- p190 N renouvellement unicast à T1 (50 %), rebinding T2 (87,5 %)
- p191 O INTERFACES -> INTERFACESv4 ; F 7200 s = 2 h, PAS 5 jours (432000) ; F réservation .10 DANS la plage 10-100 ; O isc-dhcp fin de vie 2022 -> Kea
- p194 trailing dot ; p195 O ICANN indépendante du gouvernement US depuis le 1/10/2016
- p196 F le RIPE ne délègue pas .fr : c'est l'IANA -> AFNIC ; ~1900+ instances racine anycast
- p198 F « minimum » = TTL du cache négatif (RFC 2308) ; refresh/retry/expire mal décrits
- p199 F MX pointe vers un NOM, pas une IP ; F glue record = A placé dans la zone PARENTE
- p200 O master/slave -> primary/secondary, primaries{} ; p201 C PTR 4 -> mx2
- p204 O nginx/Apache 2026 ; p205 O php5 -> php8 ; p205+ O init.d -> systemctl
- p209 O Order/Allow -> Require ; /var/www/html ; fichiers *.conf ; a2ensite
- p213 C « &eacute » -> « &eacute; » + <meta charset="utf-8">
- p216 C ln -s vers toto.com alors que le fichier s'appelle www.toto.com ; p218 C 192.168.01
- p210-218 N droits sur /home/user (750) => 403
## Accusations FAUSSES de l'ancien prototype envers le livre (à ne pas reprendre)
- « le PDF affirme qu'une adresse en .0 est toujours un réseau » : le livre p72 dit l'inverse
- « le PDF laisse croire le câble croisé indispensable » : le livre p22 explique l'auto-MDIX

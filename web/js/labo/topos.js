/* RX.TOPOS : les réseaux prêts à l'emploi. Chaque réseau est une fonction rendant { noeuds, liens }.
   RX.construire(nom | définition) fabrique la simulation correspondante. Coordonnées dans un plan 1000 × 560. */
(function () {
  'use strict';
  const RX = globalThis.RX, T = RX.TOPOS = {};
  const pc = (id, nom, x, y, ip, gw, o = {}) => Object.assign({ id, nom, type: 'pc', x, y, ifs: { eth0: ip ? { ip } : {} }, routes: gw ? [['default', gw]] : [] }, o);
  const rt = (id, nom, x, y, ifs, routes = [], o = {}) => Object.assign({ id, nom, type: 'routeur', routeur: true, x, y, ifs: Object.fromEntries(Object.entries(ifs).map(([k, v]) => [k, { ip: v }])), routes }, o);
  const eq = (type, id, nom, x, y, o = {}) => Object.assign({ id, nom, type, x, y }, o);
  const html = (t, c) => `<html>\n<head><title>${t}</title></head>\n<body>\n<h1>${t}</h1>\n${c}\n</body>\n</html>\n`;
  const ZONE = `$TTL 86400
@       IN  SOA  ns1.reseau.fr. admin.reseau.fr. (
                 2026011201  ; numéro de série
                 21600       ; rafraîchissement
                 3600        ; nouvel essai
                 604800      ; expiration
                 86400 )     ; TTL négatif
        IN  NS   ns1.reseau.fr.
        IN  NS   ns2.reseau.fr.
        IN  MX   10 mx1.reseau.fr.
        IN  MX   20 mx2.reseau.fr.
        IN  TXT  "v=spf1 mx -all"
        IN  CAA  0 issue "letsencrypt.org"
_dmarc  IN  TXT  "v=DMARC1; p=reject; rua=mailto:dmarc@reseau.fr"
2026._domainkey IN TXT "v=DKIM1; k=ed25519; p=${RX.mail.pubDkim('reseau.fr')}"
ns1     IN  A    203.0.113.1
ns2     IN  A    203.0.113.2
mx1     IN  A    203.0.113.3
mx2     IN  A    203.0.113.4
tuto    IN  A    203.0.113.5
www     IN  A    203.0.113.6
www     IN  AAAA 2001:db8:113::6
www     IN  HTTPS 1 . alpn="h3,h2"
marche  IN  A    203.0.113.8
savalou IN  A    203.0.113.20
blog    IN  CNAME www
`;
  /* ---- LES NOMS DES APPAREILS : un seul endroit à modifier. [nom affiché, rôle affiché sous le nom, nom de machine (facultatif)]
     Les personnes (PC, téléphones) portent des prénoms du Bénin ; les routeurs, des noms de fleuves (ils font couler le trafic) ;
     les switchs et les hubs, des noms de marchés de Cotonou (tout le monde s'y croise) ; les serveurs, des noms de villes et de lieux.
     La box s'appelle Sô, comme la rivière qui traverse Ganvié avant de rejoindre le lac Nokoué. ---- */
  const NOMS = RX.NOMS = {
    deux: { koffi: ['Koffi'], ama: ['Ama'] },
    hub: { pc1: ['Sèna'], pc2: ['Codjo'], pc3: ['Afi'], hub: ['Dantokpa', 'hub'] },
    switch: { pc1: ['Sèna'], pc2: ['Codjo'], pc3: ['Afi'], sw: ['Ganhi', 'switch'] },
    boucle: { pc1: ['Yao'], pc2: ['Abla'], sw1: ['Missèbo', 'switch'], sw2: ['Gbégamey', 'switch'] },
    troissw: { st1: ['Kodjo'], st2: ['Akouvi'], st9: ['Dossou'], st11: ['Fifamè'], st12: ['Bio'], sw1: ['Ouando', 'switch'], sw5: ['Zongo', 'switch'], sw9: ['Tokpa', 'switch'] },
    vlan: { compta1: ['Assiba', 'comptabilité'], compta2: ['Houéfa', 'comptabilité'], tech1: ['Chabi', 'technique'], tech2: ['Sossa', 'technique'], sw1: ['Ouando', 'switch'], sw2: ['Tokpa', 'switch'], r1: ['Ouémé', 'routeur'] },
    routage: { debian01: ['Kossi'], debian02: ['Okpara', 'Debian à deux cartes'], debian03: ['Afiavi'] },
    routageok: { debian01: ['Kossi'], debian02: ['Couffo', 'routeur Debian'], debian03: ['Afiavi'] },
    simple: { a: ['Sèna'], a2: ['Codjo'], b: ['Afi'], b2: ['Yao'], sa: ['Ganhi', 'switch'], sb: ['Dantokpa', 'switch'], r1: ['Ouémé', 'routeur'] },
    quatre: { a: ['Kodjo'], b: ['Akouvi'], c: ['Dossou'], d: ['Fifamè'], r1: ['Ouémé', 'routeur'], r2: ['Mono', 'routeur'], r3: ['Zou', 'routeur'], r4: ['Couffo', 'routeur'], sa: ['Ganhi', 'switch'], sb: ['Dantokpa', 'switch'], sd: ['Missèbo', 'switch'], net: ['Ganvié', 'serveur sur Internet'] },
    ospf: { kossi: ['Kossi', 'PC du site de Cotonou'], ama: ['Ama', 'PC du site de Parakou'], yao: ['Yao', 'PC du site de Natitingou'], r1: ['Ouémé', 'routeur de Cotonou', 'oueme'], r2: ['Okpara', 'routeur de Parakou', 'okpara'], r3: ['Mékrou', 'routeur de Natitingou', 'mekrou'] },
    boucleroutage: { pc1: ['Yao'], pc2: ['Abla'], r1: ['Pendjari', 'routeur'], r2: ['Alibori', 'routeur'] },
    arp: { alice: ['Ama'], bob: ['Koffi'], pirate: ['Yogbo', 'le curieux'], sw: ['Ganhi', 'switch'] },
    serveur: { client: ['Sèna', 'client'], serveur: ['Ouidah', 'serveur'], sw: ['Ganhi', 'switch'] },
    maison: { moi: ['Mon PC', 'votre machine', 'monpc'], win: ['Ama', 'PC Windows'], tel: ['Yao', 'téléphone en Wi-Fi'], box: ['Sô', 'la box'], fai: ['Ouémé', 'routeur du fournisseur d\'accès'], dnsfai: ['Parakou', 'DNS du fournisseur d\'accès'], coeur: ['Niger', 'cœur d\'Internet'], racine: ['Abomey', 'serveur racine du DNS'], tldfr: ['Porto-Novo', 'serveur DNS du .fr'], heb: ['Mono', 'routeur de l\'hébergeur'], swheb: ['Dantokpa', 'switch de l\'hébergeur'], ns1: ['Djougou', 'ns1.reseau.fr'], www: ['Ganvié', 'www.reseau.fr'], banque: ['Kandi', 'banque.example'], swbox: ['Prises', 'switch de la box'] },
    ssh: { edem: ['Edem', 'portable, à la maison'], box: ['Sô', 'la box'], swbox: ['Prises', 'prises et Wi-Fi'], fai: ['Ouémé', 'routeur du fournisseur d\'accès'], dnsfai: ['Parakou', 'DNS du fournisseur d\'accès'], coeur: ['Niger', 'cœur d\'Internet'], racine: ['Abomey', 'serveur racine du DNS'], tldfr: ['Porto-Novo', 'serveur DNS du .fr'], heb: ['Mono', 'routeur de l\'hébergeur'], swheb: ['Dantokpa', 'switch de l\'hébergeur'], ns1: ['Djougou', 'ns1.reseau.fr'], www: ['Ganvié', 'www.reseau.fr'], banque: ['Kandi', 'banque.example'], quad: ['Kétou', 'résolveur public', 'dns'], savalou: ['Savalou', 'serveur loué (VPS)'], lokossa: ['Lokossa', 'serveur privé, sans adresse publique'] },
    mail: { ablavi: ['Ablavi', 'portable, à la maison'], box: ['Sô', 'la box'], swbox: ['Prises', 'prises et Wi-Fi'], fai: ['Ouémé', 'routeur du fournisseur d\'accès'], dnsfai: ['Parakou', 'DNS du fournisseur d\'accès'], coeur: ['Niger', 'cœur d\'Internet'], racine: ['Abomey', 'serveur racine du DNS'], tldfr: ['Porto-Novo', 'serveur DNS du .fr et du .example'], heb: ['Mono', 'routeur de l\'hébergeur'], swheb: ['Dantokpa', 'switch de l\'hébergeur'], ns1: ['Djougou', 'ns1.reseau.fr'], www: ['Ganvié', 'www.reseau.fr'], banque: ['Kandi', 'banque.example'], quad: ['Kétou', 'résolveur public', 'dns'], mx1: ['Bohicon', 'courrier de reseau.fr', 'mx1'], marche: ['Allada', 'le petit marché', 'marche'], lagune: ['Grand-Popo', 'messagerie d\'Ablavi', 'mx'] },
    tls: { client: ['Fifamè', 'cliente du marché'], box: ['Sô', 'la box'], swbox: ['Prises', 'switch de la box'], fai: ['Ouémé', 'routeur du fournisseur d\'accès'], dnsfai: ['Parakou', 'DNS du fournisseur d\'accès'], coeur: ['Niger', 'cœur d\'Internet'], racine: ['Abomey', 'serveur racine du DNS'], tldfr: ['Porto-Novo', 'serveur DNS du .fr et du .org'], heb: ['Mono', 'routeur de l\'hébergeur'], swheb: ['Dantokpa', 'switch de l\'hébergeur'], ns1: ['Djougou', 'ns1.reseau.fr'], www: ['Ganvié', 'www.reseau.fr'], banque: ['Kandi', 'banque.example'], quad: ['Kétou', 'résolveur public', 'dns'], marche: ['Allada', 'marche.reseau.fr', 'marche'], acme: ['Natitingou', 'autorité de certification (ACME)', 'acme'] },
    dnssec: { sena: ['Sèna', 'portable en Wi-Fi'], afi: ['Afi', 'téléphone en Wi-Fi'], box: ['Sô', 'la box du maquis'], swbox: ['Prises', 'prises et Wi-Fi'], fai: ['Ouémé', 'routeur du fournisseur d\'accès'], dnsfai: ['Parakou', 'DNS du fournisseur (valide DNSSEC)'], coeur: ['Niger', 'cœur d\'Internet'], racine: ['Abomey', 'serveur racine du DNS'], tldfr: ['Porto-Novo', 'serveur DNS du .fr'], heb: ['Mono', 'routeur de l\'hébergeur'], swheb: ['Dantokpa', 'switch de l\'hébergeur'], ns1: ['Djougou', 'ns1.reseau.fr'], www: ['Ganvié', 'www.reseau.fr'], banque: ['Kandi', 'banque.example'], quad: ['Kétou', 'résolveur public (DoT, DoH)', 'dns'] },
    nat: { pc1: ['Sèna'], web: ['Ouidah', 'serveur Web'], sw: ['Ganhi', 'switch'], box: ['Sô', 'la box'], fai: ['Niger', 'Internet'], visiteur: ['Bio', 'visiteur sur Internet'] },
    cgnat: { pc1: ['Sèna'], web: ['Ouidah', 'serveur Web'], sw: ['Ganhi', 'switch'], box: ['Sô', 'la box'], swop: ['Dantokpa', 'réseau de l\'opérateur'], voisin: ['Codjo', 'client du même opérateur'], cgn: ['Sota', 'CGNAT de l\'opérateur'], fai: ['Niger', 'Internet'], visiteur: ['Bio', 'visiteur sur Internet'] },
    dhcp: { serveur: ['Natitingou', 'serveur'], pc1: ['Kodjo'], pc2: ['Akouvi'], pc3: ['Dossou', 'PC Windows'], pc4: ['Fifamè'], sw: ['Ganhi', 'switch'], sw2: ['Tokpa', 'switch'], r1: ['Pendjari', 'routeur'] },
    dns: { ns1: ['Djougou', 'ns1'], ns2: ['Nikki', 'ns2'], www: ['Ganvié', 'www'], client: ['Sèna', 'client'], sw: ['Ganhi', 'switch'] },
    web: { client: ['Sèna', 'client'], serveur: ['Ganvié', 'serveur Web'], sw: ['Ganhi', 'switch'] },
    wifi: { sena: ['Sèna', 'portable en Wi-Fi'], codjo: ['Codjo', 'portable en Wi-Fi'], afi: ['Afi', 'télévision, par câble'], box: ['Sô', 'la box'], swbox: ['Prises', 'prises et Wi-Fi'], nokoue: ['Nokoué', 'borne Wi-Fi mesh'] },
    coloc: { kossi: ['Kossi', 'PC fixe, par câble'], yao: ['Yao', 'console de jeu'], afiavi: ['Afiavi', 'portable en Wi-Fi'], cam: ['Gbêto', 'caméra du salon'], ganhi: ['Ganhi', 'switch du salon'], box: ['Sô', 'la box'], swbox: ['Prises', 'prises et Wi-Fi'] },
    ipv6: { pc1: ['Kossi'], pc2: ['Assiba'], sw: ['Ganhi', 'switch'], r1: ['Ouémé', 'routeur'], srv: ['Ganvié', 'serveur'] },
  };
  NOMS.parefeu = Object.assign({}, NOMS.ssh, { robot: ['Inconnu', 'quelque part sur Internet', 'inconnu'] });
  NOMS.vpn = NOMS.parefeu;
  NOMS.auto = { houefa: ['Houéfa', 'l\'administratrice', 'houefa'], sota: ['Sota', 'routeur, avec son API', 'sota'], arzeke: ['Arzèkè', 'switch de la salle des serveurs'], natitingou: ['Natitingou', 'serveur de l\'agence du nord', 'natitingou'], allada: ['Allada', '', 'allada'], come: ['Comè', '', 'come'], dassa: ['Dassa', '', 'dassa'], ouidah: ['Ouidah', '', 'ouidah'], pobe: ['Pobè', '', 'pobe'], nikki: ['Nikki', '', 'nikki'], save: ['Savè', '', 'save'], kpomasse: ['Kpomassè', '', 'kpomasse'], aplahoue: ['Aplahoué', '', 'aplahoue'] };
  NOMS.acces = Object.assign({}, NOMS.ssh, { fifame: ['Fifamè', 'la fibre, à Cotonou', 'fifame'], koffi: ['Koffi', 'la 5G, sur son portable', 'koffi'], gnb: ['Antenne 5G', 'l\'antenne du quartier'], zou: ['Zou', 'cœur de réseau mobile (CGNAT)', 'zou'], sena: ['Sèna', 'à Malanville', 'sena'], antleo: ['Terminal LEO', 'antenne plate, sur le toit', 'terminal'], satleo: ['Satellite LEO', 'orbite basse, 550 km'], alibori: ['Alibori', 'station au sol et point de présence', 'alibori'], ayaba: ['Ayaba', 'dispensaire en brousse', 'ayaba'], antgeo: ['Parabole', 'tournée vers l\'équateur', 'parabole'], satgeo: ['Satellite GEO', 'géostationnaire, 35 786 km'], mekrou: ['Mékrou', 'téléport', 'mekrou'] });
  NOMS.cloud = Object.assign({}, NOMS.ssh, { dossou: ['Dossou', 'portable de l\'administrateur', 'dossou'], okpara: ['Okpara', 'routeur virtuel du projet', 'okpara'], swa: ['Sous-réseau A', '10.20.1.0/24'], swb: ['Sous-réseau B', '10.20.2.0/24'], lb: ['lb-1', 'répartiteur HAProxy', 'lb-1'], appa: ['app-a', 'serveur de l\'application', 'app-a'], appb: ['app-b', 'serveur de l\'application', 'app-b'] });
  NOMS.regions = Object.assign({}, NOMS.ssh, { dossou: ['Dossou', 'portable de la boutique', 'dossou'], akpakpa: ['Akpakpa', 'hébergeur local, à Cotonou', 'akpakpa'], lagos: ['Lagos', 'point de présence d\'un CDN', 'lagos'], tage: ['Tage', 'arrivée des câbles, Lisbonne'], paris: ['Paris', 'passerelle du VPC', 'passerelle'], app: ['app-1', 'instance privée', 'app-1'], jnb: ['Johannesburg', 'région afrique-sud', 'johannesburg'], vir: ['Virginie', 'région amerique-est', 'virginie'] });
  NOMS.pme = Object.assign({}, NOMS.ssh, { zou: ['Zou', 'routeur du siège', 'zou'], missebo: ['Missèbo', 'switch du siège'], comlan: ['Comlan', 'comptabilité, VLAN 10', 'comlan'], save: ['Savè', 'serveur : DNS et intranet', 'save'], invite: ['Invité', 'téléphone sur le Wi-Fi des invités', 'invite'], mekrou: ['Mékrou', 'routeur de l\'agence', 'mekrou'], senan: ['Sènan', 'vendeuse, agence de Dassa', 'senan'] });
  NOMS.prog = Object.assign({}, NOMS.ssh, { akossiwa: ['Akossiwa', 'anime le club de code', 'akossiwa'], sedjro: ['Sèdjro', 'élève du club', 'sedjro'], mariam: ['Mariam', 'élève, en Wi-Fi', 'mariam'], ouando: ['Ouando', 'switch de l\'atelier'] });
  NOMS.conteneurs = Object.assign({}, NOMS.ssh, { dossou: ['Dossou', 'portable du développeur', 'dossou'], bohicon: ['Bohicon', 'serveur du bureau, avec Docker', 'bohicon'] });
  NOMS.calebasse = Object.assign({}, NOMS.ssh, { sena: ['Sèna', 'graphiste, membre de l\'espace', 'sena'], dogbo: ['Dogbo', 'serveur de fichiers', 'dogbo'], inconnu: ['Inconnu', 'sur la prise de l\'imprimante', 'pc-7q2m'], borne: ['Borne Wi-Fi', 'apportée de la maison', 'borne'], dehors: ['Vu d\'Internet', 'à vous, louée ailleurs', 'controle'], gbe: ['Gbégamey', 'switch administrable'], sota: ['Sota', 'routeur de l\'espace', 'sota'] });
  NOMS.bureau = Object.assign({}, NOMS.ssh, { codjo: ['Codjo', 'comptabilité'], afi: ['Afi', 'ventes en ligne'], akouvi: ['Akouvi', 'photos des produits'], swb: ['Missèbo', 'switch du bureau'], couffo: ['Couffo', 'routeur Debian du bureau'], dassa: ['Dassa', 'stockage en ligne'] });
  NOMS.lancement = Object.assign({}, NOMS.mail, { acme: NOMS.tls.acme, marche: ['Allada', 'la boutique', 'marche'] });
  RX.nomMachine = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const nommer = (topo, def) => { const N = NOMS[topo]; if (N) for (const n of def.noeuds) { const x = N[n.id]; if (!x) continue; n.nom = x[0]; if (x[1]) n.role = x[1]; if (n.type !== 'switch' && n.type !== 'hub') n.hostname = x[2] || [RX.nomMachine(x[0])].find(h => /[a-z]/.test(h)) || n.id; } return def; };
  RX.ZONE_RESEAU = ZONE;
  /* Ce que trouve dans son journal n'importe quel serveur loué, quelques heures après sa mise en service : des robots qui essaient
     des comptes au hasard, un scanner, un curieux qui parle HTTP au port 22. Des lignes écrites d'avance : rien ne les rejoue. */
  /* la clé d'Edem, quand le laboratoire la fournit toute prête (opt=cle) */
  const CLE_EDEM = () => RX.ssh.lignePub(RX.ssh.cle('ed25519', 'edem-portable', 'edem@portable'));
  const bruitSsh = () => { const L = [[-7 * 3600, 0, 'Server listening on 0.0.0.0 port 22.'], [-7 * 3600, 0, 'Server listening on :: port 22.']]; let t = -6 * 3600, pid = 1180;
    const essai = (ip, port, u, valide) => { pid += 3 + (pid % 5); if (!valide) L.push([t, pid, `Invalid user ${u} from ${ip} port ${port}`], [t + 1, pid, 'pam_unix(sshd:auth): check pass; user unknown'], [t + 1, pid, `pam_unix(sshd:auth): authentication failure; logname= uid=0 euid=0 tty=ssh ruser= rhost=${ip}`]); else L.push([t + 1, pid, `pam_unix(sshd:auth): authentication failure; logname= uid=0 euid=0 tty=ssh ruser= rhost=${ip}  user=${u}`]); L.push([t + 3, pid, `Failed password for ${valide ? '' : 'invalid user '}${u} from ${ip} port ${port} ssh2`], [t + 3, pid, `Connection closed by ${valide ? 'authenticating user' : 'invalid user'} ${u} ${ip} port ${port} [preauth]`]); t += 7 + (port % 13); };
    ['root', 'admin', 'ubuntu', 'test', 'oracle', 'postgres', 'git', 'pi', 'user', 'root', 'deploy', 'admin'].forEach((u, i) => essai('198.51.100.23', 40112 + i * 37, u, u === 'root' || u === 'admin'));
    t = -2 * 3600; L.push([t, pid += 7, 'Connection closed by 198.51.100.77 port 52214 [preauth]']);
    t = -3000; pid += 5; L.push([t, pid, 'error: kex_exchange_identification: client sent invalid protocol identifier "GET / HTTP/1.1"'], [t, pid, 'banner exchange: Connection from 198.51.100.140 port 61022: invalid format']);
    t = -1500; ['support', 'root', 'ftpuser', 'admin'].forEach((u, i) => essai('198.51.100.201', 33010 + i * 211, u, u === 'root' || u === 'admin'));
    return L; };
  /* La boîte d'Ablavi chez lagune.example, avant que vous n'arriviez : un vrai message de sa banque, et un faux, venu d'un domaine
     qui ressemble à s'y méprendre. Le journal de Grand-Popo garde aussi la trace d'un faux plus grossier, refusé par DMARC. */
  const recu = (de, a, ip, helo, ptr, id, t, spf, dk, dm, texte) => { const M = RX.mail, d = M.dateMail({ date0: Date.UTC(2026, 0, 12, 9, 0, 0), now: 0 }, t * 1000).replace('+0000', '+0000 (UTC)'), m = M.lireMsg(texte); M.signer({ sim: { date0: Date.UTC(2026, 0, 12, 9, 0, 0), now: (t - 1) * 1000 } }, m, dk[0], dk[1], M.privDkim(dk[0]), 'relaxed/simple'); const b = M.entete(m, 'DKIM-Signature').match(/b=([A-Za-z0-9+/]{8})/)[1];
    m.E.unshift(['Return-Path', `<${de}>`], ['X-Original-To', a], ['Delivered-To', a], ['Authentication-Results', `mx.lagune.example; dmarc=pass (p=${dm} dis=none) header.from=${dk[0]}`], ['Authentication-Results', `mx.lagune.example;\n\tdkim=pass (256-bit key; unprotected) header.d=${dk[0]} header.i=@${dk[0]} header.a=ed25519-sha256 header.s=${dk[1]} header.b=${b};\n\tdkim-atps=neutral`], ['Received-SPF', `${spf} (mailfrom) identity=mailfrom; client-ip=${ip}; helo=${helo}; envelope-from=${de}; receiver=<UNKNOWN> `], ['Received', `from ${helo} (${ptr} [${ip}])\n\t(using TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits)\n\t key-exchange X25519 server-signature ECDSA (P-256) server-digest SHA256)\n\t(No client certificate requested)\n\tby mx.lagune.example (Postfix) with ESMTPS id ${id}\n\tfor <${a}>; ${d}`]);
    const j = M.dateMail({ date0: Date.UTC(2026, 0, 12, 9, 0, 0), now: 0 }, t * 1000).split(' '); return `From ${de}  ${j[0].replace(',', '')} ${j[2]} ${j[1].padStart(2)} ${j[4]} ${j[3]}\n${M.ecrireMsg(m).replace(/^From /gm, '>From ')}\n`; };
  const boiteAblavi = () => [
    recu('info@banque.example', 'ablavi@lagune.example', '203.0.113.7', 'banque.example', 'banque.example', '3A7F21C04B', -7306, 'Pass', ['banque.example', 'mail'], 'reject', `Received: by banque.example (Postfix, from userid 33)\n\tid 9E04B3A1D2; Mon, 12 Jan 2026 06:58:13 +0000 (UTC)\nFrom: Banque Exemple <info@banque.example>\nTo: ablavi@lagune.example\nSubject: Votre relevé de janvier est disponible\nDate: Mon, 12 Jan 2026 06:58:13 +0000 (UTC)\nMessage-Id: <20260112065813.9E04B3A1D2@banque.example>\nMIME-Version: 1.0\nContent-Type: text/plain; charset="UTF-8"\nContent-Transfer-Encoding: 8bit\n\nBonjour Ablavi,\n\nVotre relevé de compte de janvier est disponible dans votre espace client,\nsur https://www.banque.example.\n\nRappel : nous ne vous demandons jamais votre mot de passe, ni par courriel,\nni par téléphone.\n\nBanque Exemple\n`),
    recu('securite@banque-exemple.fr', 'ablavi@lagune.example', '192.0.2.66', 'mail.banque-exemple.fr', 'unknown', '5D2E8B7F01', -1088, 'Pass', ['banque-exemple.fr', 's1'], 'none', `From: "Banque Exemple - Service Sécurité" <securite@banque-exemple.fr>\nReply-To: assistance-banque@courriel-gratuit.example\nTo: ablavi@lagune.example\nSubject: [URGENT] Votre compte sera suspendu dans 24 heures\nDate: Mon, 12 Jan 2026 08:41:50 +0000\nMessage-Id: <1768207310.5512@mail.banque-exemple.fr>\nMIME-Version: 1.0\nContent-Type: text/plain; charset="UTF-8"\nContent-Transfer-Encoding: 8bit\n\nCher client,\n\nUne activité inhabituelle a été détectée sur votre compte. Pour éviter\nsa suspension, confirmez votre identité dans les 24 heures :\n\n    http://banque-exemple.fr/verification\n\nLe service sécurité\n`)];
  const journalLagune = () => { const J = [], P = (t, prog, pid, m) => J.push([t + J.length * 0.002, prog, pid, m]), /* 2 ms d'écart : l'ordre des lignes est gardé */ S = (t, ip, nom, helo, de, spf) => P(t, 'policyd-spf', 1936, `prepend Received-SPF: ${spf} (mailfrom) identity=mailfrom; client-ip=${ip}; helo=${helo}; envelope-from=${de}; receiver=<UNKNOWN> `);
    P(-25200, 'postfix/postfix-script', 812, 'starting the Postfix mail system'); P(-25200, 'postfix/master', 814, 'daemon started -- version 3.10.5, configuration /etc/postfix');
    const bon = (t, pid, ip, nom, helo, de, id, mid, d, taille) => { P(t, 'postfix/smtpd', pid, `connect from ${nom}[${ip}]`); P(t, 'postfix/smtpd', pid, `Anonymous TLS connection established from ${nom}[${ip}]: TLSv1.3 with cipher TLS_AES_256_GCM_SHA384 (256/256 bits) key-exchange X25519 server-signature ECDSA (P-256) server-digest SHA256`); S(t, ip, nom, helo, de, 'Pass'); P(t, 'postfix/smtpd', pid, `${id}: client=${nom}[${ip}]`); P(t, 'postfix/cleanup', pid + 6, `${id}: message-id=${mid}`); P(t, 'opendkim', 691, `${id}: DKIM verification successful`); P(t, 'opendmarc', 693, `${id}: ${d} pass`); P(t, 'postfix/qmgr', 816, `${id}: from=<${de}>, size=${taille}, nrcpt=1 (queue active)`); P(t, 'postfix/local', pid + 7, `${id}: to=<ablavi@lagune.example>, relay=local, delay=0.21, delays=0.15/0.01/0/0.05, dsn=2.0.0, status=sent (delivered to mailbox)`); P(t, 'postfix/qmgr', 816, `${id}: removed`); P(t + 1, 'postfix/smtpd', pid, `disconnect from ${nom}[${ip}] ehlo=2 starttls=1 mail=1 rcpt=1 data=1 quit=1 commands=7`); };
    bon(-7306, 1931, '203.0.113.7', 'banque.example', 'banque.example', 'info@banque.example', '3A7F21C04B', '<20260112065813.9E04B3A1D2@banque.example>', 'banque.example', 2216);
    P(-5091, 'postfix/smtpd', 2214, 'connect from unknown[192.0.2.66]'); S(-5091, '192.0.2.66', 'unknown', 'mail.banque-exemple.fr', 'envoi@courriel-gratuit.example', 'None'); P(-5091, 'postfix/smtpd', 2214, '7C1D2E3F40: client=unknown[192.0.2.66]'); P(-5090, 'postfix/cleanup', 2220, '7C1D2E3F40: message-id=<1768203309.4411@mail.banque-exemple.fr>'); P(-5090, 'opendmarc', 693, '7C1D2E3F40: banque.example fail'); P(-5090, 'postfix/cleanup', 2220, '7C1D2E3F40: milter-reject: END-OF-MESSAGE from unknown[192.0.2.66]: 5.7.1 rejected by DMARC policy for banque.example; from=<envoi@courriel-gratuit.example> to=<ablavi@lagune.example> proto=ESMTP helo=<mail.banque-exemple.fr>'); P(-5089, 'postfix/smtpd', 2214, 'disconnect from unknown[192.0.2.66] ehlo=1 mail=1 rcpt=1 data=0/1 quit=1 commands=4/5');
    P(-3602, 'postfix/smtpd', 2390, 'connect from unknown[192.0.2.140]'); P(-3601, 'postfix/smtpd', 2390, 'NOQUEUE: reject: RCPT from unknown[192.0.2.140]: 454 4.7.1 <essai@courriel-gratuit.example>: Relay access denied; from=<essai@lagune.example> to=<essai@courriel-gratuit.example> proto=ESMTP helo=<WIN-3K1L0Q2>'); P(-3600, 'postfix/smtpd', 2390, 'disconnect from unknown[192.0.2.140] ehlo=1 mail=1 rcpt=0/1 rset=1 quit=1 commands=4/5');
    bon(-1088, 2471, '192.0.2.66', 'unknown', 'mail.banque-exemple.fr', 'securite@banque-exemple.fr', '5D2E8B7F01', '<1768207310.5512@mail.banque-exemple.fr>', 'banque-exemple.fr', 2105);
    return J; };
  const serveurDNS = (z, o = {}) => ({ services: ['bind9'], fichiers: Object.assign({ '/etc/bind/named.conf.options': 'options {\n    directory "/var/cache/bind";\n' + (o.rec ? '    recursion yes;\n    allow-recursion { any; };\n' : '    recursion no;\n') + `    dnssec-validation ${o.valide ? 'auto' : 'no'};\n` + (o.dot ? '    listen-on port 53 { any; };\n    listen-on port 853 tls local-tls { any; };\n    listen-on port 443 tls local-tls http default { any; };\n' : '') + '};\n' + (o.dot ? `\ntls local-tls {\n    cert-file "/etc/bind/${o.dot}.crt";\n    key-file "/etc/bind/${o.dot}.key";\n};\n` : ''), '/etc/bind/named.conf.local': Object.keys(z).map(n => `zone "${n}" {\n    type master;\n    file "/etc/bind/db.${n === '.' ? 'racine' : n}";\n${(o.signe || []).includes(n) ? '    dnssec-policy default;\n' : ''}};\n`).join('') }, Object.fromEntries(Object.entries(z).map(([n, t]) => [`/etc/bind/db.${n === '.' ? 'racine' : n}`, t]))) });
  const soa = n => `$TTL 172800\n@ IN SOA ${n} hostmaster.${n} ( 2026011200 1800 900 604800 86400 )\n`;

  /* ---- un petit Internet complet : fournisseur d'accès, cœur, racine DNS, .fr, hébergeur ---- */
  function internet(dx = 0, o = {}) {
    const dsT = (n, g) => { const d = RX.dnssec.ds(n, g); return `${d.tag} 13 2 ${d.digest}`; }, CB = RX.pki.emettre(['banque.example', 'www.banque.example']);
    const i = {
      noeuds: [
        rt('fai', 'Routeur du FAI', 430 + dx, 260, { eth0: '82.238.22.1/24', eth1: '10.255.0.1/30', eth2: '82.238.0.1/24' }, [['default', '10.255.0.2']], { zone: 'Fournisseur d\'accès' }),
        Object.assign(pc('dnsfai', 'DNS du FAI', 430 + dx, 430, '82.238.0.53/24', '82.238.0.1', { type: 'serveur', zone: 'Fournisseur d\'accès' }), serveurDNS({}, { rec: true, valide: o.valide })),
        rt('coeur', 'Cœur d\'Internet', 600 + dx, 165, { eth0: '10.255.0.2/30', eth1: '10.255.1.1/30', eth2: '198.41.0.1/24', eth3: '194.0.9.254/24' }, [['82.238.0.0/16', '10.255.0.1'], ['203.0.113.0/24', '10.255.1.2'], ['198.51.100.0/24', '10.255.1.2']]),
        Object.assign(pc('racine', 'DNS racine', 560 + dx, 60, '198.41.0.4/24', '198.41.0.1', { type: 'serveur' }), serveurDNS({ '.': soa('a.root-servers.net.') + '. IN NS a.root-servers.net.\na.root-servers.net. IN A 198.41.0.4\nfr. IN NS d.nic.fr.\nfr. IN DS ' + dsT('fr.') + '\nd.nic.fr. IN A 194.0.9.1\nexample. IN NS d.nic.fr.\norg. IN NS d.nic.fr.\narpa. IN NS d.nic.fr.\n' }, { signe: ['.'] })),
        Object.assign(pc('tldfr', 'DNS du .fr', 700 + dx, 60, '194.0.9.1/24', '194.0.9.254', { type: 'serveur' }), serveurDNS({ fr: soa('d.nic.fr.') + '@ IN NS d.nic.fr.\nd.nic IN A 194.0.9.1\nnic IN NS d.nic\nreseau IN NS ns1.reseau\nreseau IN NS ns2.reseau\nreseau IN DS ' + dsT('reseau.fr.') + '\nns1.reseau IN A 203.0.113.1\nns2.reseau IN A 203.0.113.2\npanne-dnssec IN NS ns1.reseau\npanne-dnssec IN DS ' + dsT('panne-dnssec.fr.', 'ancienne') + '\nbanque-exemple IN A 192.0.2.66\nmail.banque-exemple IN A 192.0.2.66\nbanque-exemple IN TXT "v=spf1 ip4:192.0.2.66 -all"\n_dmarc.banque-exemple IN TXT "v=DMARC1; p=none"\ns1._domainkey.banque-exemple IN TXT "v=DKIM1; k=ed25519; p=' + RX.mail.pubDkim('banque-exemple.fr') + '"\n', example: soa('d.nic.fr.') + '@ IN NS d.nic.fr.\nbanque IN A 203.0.113.7\nwww.banque IN A 203.0.113.7\nbanque IN MX 10 banque\nbanque IN TXT "v=spf1 ip4:203.0.113.7 -all"\n_dmarc.banque IN TXT "v=DMARC1; p=reject; rua=mailto:dmarc@banque.example"\nmail._domainkey.banque IN TXT "v=DKIM1; k=ed25519; p=' + RX.mail.pubDkim('banque.example') + '"\nlagune IN MX 10 mx.lagune\nmx.lagune IN A 198.51.100.25\nlagune IN TXT "v=spf1 mx -all"\n_dmarc.lagune IN TXT "v=DMARC1; p=quarantine; rua=mailto:dmarc@lagune.example"\nlg1._domainkey.lagune IN TXT "v=DKIM1; k=ed25519; p=' + RX.mail.pubDkim('lagune.example') + '"\n' + (o.nuage || ''), org: soa('d.nic.fr.') + '@ IN NS d.nic.fr.\nletsencrypt IN A 192.0.2.10\nacme-v02.api.letsencrypt IN A 192.0.2.10\n', arpa: soa('d.nic.fr.') + '@ IN NS d.nic.fr.\n4.0.41.198.in-addr IN PTR a.root-servers.net.\n1.22.238.82.in-addr IN PTR passerelle.fai.example.\n47.22.238.82.in-addr IN PTR client-47.fai.example.\n2.0.255.10.in-addr IN PTR coeur-1.transit.example.\n2.1.255.10.in-addr IN PTR hebergeur-1.transit.example.\n6.113.0.203.in-addr IN PTR www.reseau.fr.\n3.113.0.203.in-addr IN PTR mx1.reseau.fr.\n7.113.0.203.in-addr IN PTR banque.example.\n8.113.0.203.in-addr IN PTR marche.reseau.fr.\n25.100.51.198.in-addr IN PTR mx.lagune.example.\n' }, { signe: ['fr'] })),
        rt('heb', 'Routeur hébergeur', 770 + dx, 260, { eth0: '10.255.1.2/30', eth1: '203.0.113.254/24' }, [['default', '10.255.1.1']], { zone: 'Hébergeur' }),
        eq('switch', 'swheb', 'Switch hébergeur', 770 + dx, 370, { ports: 6, zone: 'Hébergeur' }),
        Object.assign(pc('ns1', 'ns1.reseau.fr', 650 + dx, 480, '203.0.113.1/24', '203.0.113.254', { type: 'serveur', hostname: 'ns1', zone: 'Hébergeur' }), serveurDNS({ 'reseau.fr': ZONE, 'panne-dnssec.fr': soa('ns1.reseau.fr.') + '@ IN NS ns1.reseau.fr.\nwww IN A 203.0.113.6\n' }, { signe: ['reseau.fr', 'panne-dnssec.fr'] })),
        pc('www', 'www.reseau.fr', 780 + dx, 480, '203.0.113.6/24', '203.0.113.254', { type: 'serveur', hostname: 'www', zone: 'Hébergeur', services: ['apache2', 'ssh', 'echo', 'caddy'], fichiers: { '/etc/caddy/Caddyfile': '# Apache garde le port 80. Caddy sert le site en HTTPS :\n# HTTP/1.1 et HTTP/2 sur TCP 443, HTTP/3 (QUIC) sur UDP 443.\n{\n\tauto_https disable_redirects\n}\n\nwww.reseau.fr {\n\troot * /var/www/html\n\tfile_server\n}\n', '/var/www/html/index.html': html('Bienvenue sur reseau.fr', '<p>Si vous lisez cette page, votre requête a traversé votre box, votre fournisseur d\'accès, le cœur d\'Internet et le routeur de l\'hébergeur. Puis la réponse a fait tout le chemin inverse.</p>\n<p><a href="/cours/">Le cours</a></p>'), '/var/www/html/cours/index.html': html('Le cours', '<p>Couche par couche.</p>'), '/etc/apache2/sites-available/blog.conf': '<VirtualHost *:80>\n    ServerName blog.reseau.fr\n    DocumentRoot /var/www/blog\n</VirtualHost>\n', '/etc/apache2/sites-enabled/blog.conf': '<VirtualHost *:80>\n    ServerName blog.reseau.fr\n    DocumentRoot /var/www/blog\n</VirtualHost>\n', '/var/www/blog/index.html': html('Le blog', '<p>Même machine, même adresse IP, autre site : c\'est l\'en-tête Host qui fait la différence.</p>') } }),
        pc('banque', 'banque.example', 910 + dx, 480, '203.0.113.7/24', '203.0.113.254', { type: 'serveur', hostname: 'banque', zone: 'Hébergeur', services: ['apache2'], fichiers: { '/etc/apache2/sites-available/000-default.conf': '<VirtualHost *:80>\n    ServerName banque.example\n    ServerAlias www.banque.example\n    DocumentRoot /var/www/html\n</VirtualHost>\n', '/etc/apache2/sites-available/banque-ssl.conf': '<VirtualHost *:443>\n    ServerName banque.example\n    ServerAlias www.banque.example\n    DocumentRoot /var/www/html\n    SSLEngine on\n    SSLCertificateFile /etc/ssl/certs/banque.example.pem\n    SSLCertificateKeyFile /etc/ssl/private/banque.example.key\n</VirtualHost>\n', '/etc/ssl/certs/banque.example.pem': CB.chaine.map(RX.pki.pem).join(''), '/etc/ssl/private/banque.example.key': RX.pki.cleTexte(CB.cle), '/var/www/html/index.html': html('Banque Exemple', '<p>Solde : 1 337 euros. En HTTPS, personne d\'autre que vous ne peut lire ce nombre en route.</p>') }, liensFS: [['../sites-available/banque-ssl.conf', '/etc/apache2/sites-enabled/banque-ssl.conf'], ...['ssl.load', 'ssl.conf', 'socache_shmcb.load'].map(m => ['../mods-available/' + m, '/etc/apache2/mods-enabled/' + m])] }),

      ],
      liens: [['fai', 'eth1', 'coeur', 'eth0', { lat: 4, type: 'fibre', debit: 10000 }], ['fai', 'eth2', 'dnsfai', 'eth0', { lat: 0.5, debit: 1000 }], ['coeur', 'eth2', 'racine', 'eth0', { lat: 6, type: 'fibre', debit: 1000 }], ['coeur', 'eth3', 'tldfr', 'eth0', { lat: 3, type: 'fibre', debit: 1000 }], ['coeur', 'eth1', 'heb', 'eth0', { lat: 3, type: 'fibre', debit: 10000 }], ['heb', 'eth1', 'swheb', 'p1', { lat: 0.1, debit: 1000 }], ['swheb', 'p2', 'ns1', 'eth0', { debit: 1000 }], ['swheb', 'p3', 'www', 'eth0', { debit: 1000 }], ['swheb', 'p4', 'banque', 'eth0', { debit: 1000 }]],
    };
    if (o.public) { /* un résolveur public, qui valide DNSSEC et accepte DoT (853) et DoH (443) */
      i.noeuds.find(n => n.id === 'coeur').ifs.eth4 = { ip: '9.9.9.254/24' };
      const q = Object.assign(pc('quad', 'Résolveur public', 430 + dx, 110, '9.9.9.9/24', '9.9.9.254', { type: 'serveur', hostname: 'dns', zone: 'Résolveur public' }), serveurDNS({}, { rec: true, valide: true, dot: 'dns' }));
      const kq = RX.pki.pour('9.9.9.9'); Object.assign(q.fichiers, { '/etc/bind/dns.crt': kq.chaine.map(RX.pki.pem).join(''), '/etc/bind/dns.key': RX.pki.cleTexte(kq.cle) }); q.cert = '9.9.9.9';
      i.noeuds.push(q); i.liens.push(['coeur', 'eth4', 'quad', 'eth0', { lat: 3, type: 'fibre', debit: 1000 }]);
    }
    if (o.ssh) { /* un serveur loué chez l'hébergeur (VPS), et derrière lui un serveur privé qu'on n'atteint que par rebond */
      const sv = pc('savalou', 'savalou.reseau.fr', 1040 + dx, 480, '203.0.113.20/24', '203.0.113.254', { type: 'serveur', hostname: 'savalou', zone: 'Hébergeur', dns: ['9.9.9.9'], services: ['marche', 'ssh'], journalSsh: bruitSsh(), fichiers: Object.assign(o.cle ? { '/home/admin/.ssh/authorized_keys': CLE_EDEM() + '\n' } : {}, { '/etc/hosts': '127.0.0.1\tlocalhost\n127.0.1.1\tsavalou\n\n# Le réseau privé de l\'hébergeur\n10.0.0.2\tlokossa\n', '/etc/ssh/sshd_config.d/50-cloud-init.conf': 'PasswordAuthentication yes\n' }, RX.MARCHE) });
      sv.ifs.eth1 = { ip: '10.0.0.1/24' }; i.noeuds.push(sv, pc('lokossa', 'lokossa', 1040 + dx, 640, '10.0.0.2/24', '10.0.0.1', { type: 'serveur', hostname: 'lokossa', zone: 'Réseau privé de l\'hébergeur', services: ['ssh'], fichiers: Object.assign(o.cle ? { '/home/admin/.ssh/authorized_keys': CLE_EDEM() + '\n' } : {}, { '/var/backups/marche/LISEZMOI': 'Sauvegardes de la base du petit marché, une par nuit.\n', '/var/backups/marche/marche-2026-01-11.sql.gz': 'sauvegarde', '/var/backups/marche/marche-2026-01-12.sql.gz': 'sauvegarde' }) }));
      i.liens.push(['swheb', 'p6', 'savalou', 'eth0', { debit: 1000 }], ['savalou', 'eth1', 'lokossa', 'eth0', { debit: 1000 }]);
    }
    if (o.tls) { /* le serveur du petit marché chez l'hébergeur, et une autorité de certification ACME sur Internet */
      const VH = '<VirtualHost *:80>\n    ServerName marche.reseau.fr\n    ProxyPass / http://127.0.0.1:8000/\n    ProxyPassReverse / http://127.0.0.1:8000/\n</VirtualHost>\n';
      i.noeuds.push(pc('marche', 'marche.reseau.fr', 1040 + dx, 480, '203.0.113.8/24', '203.0.113.254', { type: 'serveur', hostname: 'marche', zone: 'Hébergeur', dns: ['9.9.9.9'], services: ['marche', 'apache2', 'ssh'], fichiers: Object.assign({ '/etc/apache2/sites-available/marche.conf': VH }, RX.MARCHE), liensFS: [['../sites-available/marche.conf', '/etc/apache2/sites-enabled/marche.conf'], ...['proxy.load', 'proxy.conf', 'proxy_http.load'].map(m => ['../mods-available/' + m, '/etc/apache2/mods-enabled/' + m])] }));
      i.liens.push(['swheb', 'p5', 'marche', 'eth0', { debit: 1000 }]);
      i.noeuds.find(n => n.id === 'coeur').ifs.eth5 = { ip: '192.0.2.254/24' };
      const ca = Object.assign(pc('acme', 'Autorité ACME', 880 + dx, 90, '192.0.2.10/24', '192.0.2.254', { type: 'serveur', hostname: 'acme', zone: 'Autorité de certification', dns: ['127.0.0.1'] }), serveurDNS({}, { rec: true, valide: true })); ca.services = ['bind9', 'acme'];
      i.noeuds.push(ca); i.liens.push(['coeur', 'eth5', 'acme', 'eth0', { lat: 40, type: 'fibre', debit: 1000 }]);
    }
    if (o.mail) { /* le courrier : Bohicon (mx1.reseau.fr) chez l'hébergeur, Allada (le marché) qui doit envoyer des confirmations de commande,
                     et Grand-Popo, le fournisseur de messagerie d'Ablavi (lagune.example), branché ailleurs sur Internet */
      i.noeuds.find(n => n.id === 'swheb').ports = 8; const co = i.noeuds.find(n => n.id === 'coeur'); co.ifs.eth6 = { ip: '198.51.100.254/24' }; co.routes = co.routes.filter(r => r[0] !== '198.51.100.0/24');
      i.noeuds.push(pc('mx1', 'mx1.reseau.fr', (o.tls ? 1170 : 1040) + dx, 480, '203.0.113.3/24', '203.0.113.254', { type: 'serveur', hostname: 'mx1', zone: 'Hébergeur', dns: ['9.9.9.9'], utilisateur: 'fifame', nomComplet: 'Fifamè Hounkpè', services: ['postfix', 'opendkim'], courrier: { nom: 'mx1.reseau.fr', domaine: 'reseau.fr', origine: 'reseau.fr', selecteur: '2026', dest: '$myhostname, reseau.fr, localhost.localdomain, localhost', tls: true, milters: [8891], alias: { commandes: 'fifame', dmarc: 'fifame' } } }));
      i.liens.push(['swheb', 'p7', 'mx1', 'eth0', { debit: 1000 }]);
      const ma = i.noeuds.find(n => n.id === 'marche'), cm = { nom: 'marche.reseau.fr', origine: 'marche.reseau.fr', interfaces: 'loopback-only', dest: '$myhostname, localhost' };
      if (ma) { ma.services.push('postfix'); ma.courrier = cm; }
      else { i.noeuds.push(pc('marche', 'marche.reseau.fr', 1170 + dx, 480, '203.0.113.8/24', '203.0.113.254', { type: 'serveur', hostname: 'marche', zone: 'Hébergeur', dns: ['9.9.9.9'], services: ['marche', 'postfix'], fichiers: Object.assign({}, RX.MARCHE), courrier: cm })); i.liens.push(['swheb', 'p5', 'marche', 'eth0', { debit: 1000 }]); }
      i.noeuds.push(pc('lagune', 'mx.lagune.example', (o.tls ? 1180 : 1010) + dx, 140, '198.51.100.25/24', '198.51.100.254', { type: 'serveur', hostname: 'mx', zone: 'Messagerie lagune.example', dns: ['9.9.9.9'], utilisateur: 'ablavi', nomComplet: 'Ablavi Mensah', mdp: 'Lagune2026', services: ['postfix', 'opendkim', 'opendmarc', 'dovecot'], courrier: { nom: 'mx.lagune.example', domaine: 'lagune.example', origine: 'lagune.example', selecteur: 'lg1', dest: '$myhostname, lagune.example, localhost', tls: true, sasl: true, spf: true, milters: [8891, 8893], boites: { ablavi: boiteAblavi() }, journal: journalLagune() } }));
      i.liens.push(['coeur', 'eth6', 'lagune', 'eth0', { lat: 8, type: 'fibre', debit: 1000 }]);
    }
    return i;
  }
  const box = (x, y, o = {}) => ({ id: 'box', nom: o.nom || 'Box', type: 'box', hostname: 'box', routeur: true, x, y, ifs: { eth0: { ip: '192.168.0.254/24' }, eth1: { ip: '82.238.22.47/24' } }, routes: [['default', '82.238.22.1']], dns: ['82.238.0.53'], services: ['dnsmasq'], fichiers: { '/etc/dnsmasq.conf': '# La box distribue des adresses et relaie les questions DNS\ninterface=eth0\ndomain=maison\ndhcp-range=192.168.0.50,192.168.0.150,12h\ndhcp-option=3,192.168.0.254\nserver=82.238.0.53\n' }, pare: [['iptables', '-t', 'nat', '-A', 'POSTROUTING', '-o', 'eth1', '-j', 'MASQUERADE'], ...(o.pare || [])] });

  T.deux = { titre: 'Deux machines, un câble', fn: () => ({ noeuds: [pc('koffi', 'Koffi', 250, 260, '192.168.0.1/24'), pc('ama', 'Ama', 750, 260, '192.168.0.2/24')], liens: [['koffi', 'eth0', 'ama', 'eth0']] }) };
  T.hub = { titre: 'Trois machines sur un hub', fn: () => ({ noeuds: [pc('pc1', 'PC1', 200, 140, '192.168.0.1/24'), pc('pc2', 'PC2', 800, 140, '192.168.0.2/24'), pc('pc3', 'PC3', 500, 470, '192.168.0.3/24'), eq('hub', 'hub', 'Hub', 500, 240, { ports: 5 })], liens: [['pc1', 'eth0', 'hub', 'p1'], ['pc2', 'eth0', 'hub', 'p2'], ['pc3', 'eth0', 'hub', 'p3']] }) };
  T.switch = { titre: 'Trois machines sur un switch', fn: () => ({ noeuds: [pc('pc1', 'PC1', 200, 140, '192.168.0.1/24'), pc('pc2', 'PC2', 800, 140, '192.168.0.2/24'), pc('pc3', 'PC3', 500, 470, '192.168.0.3/24'), eq('switch', 'sw', 'Switch', 500, 240, { ports: 5 })], liens: [['pc1', 'eth0', 'sw', 'p1'], ['pc2', 'eth0', 'sw', 'p2'], ['pc3', 'eth0', 'sw', 'p3']] }) };
  T.boucle = { titre: 'Deux switchs reliés deux fois', fn: () => ({ noeuds: [pc('pc1', 'PC1', 120, 260, '192.168.0.1/24'), pc('pc2', 'PC2', 880, 260, '192.168.0.2/24'), eq('switch', 'sw1', 'SW1', 370, 260, { ports: 5 }), eq('switch', 'sw2', 'SW2', 630, 260, { ports: 5 })], liens: [['pc1', 'eth0', 'sw1', 'p1'], ['pc2', 'eth0', 'sw2', 'p1'], ['sw1', 'p4', 'sw2', 'p4'], ['sw1', 'p5', 'sw2', 'p5', { courbe: 90 }]] }) };
  T.troissw = { titre: 'Trois switchs en ligne', fn: () => ({ noeuds: [pc('st1', 'Station 1', 110, 420, '192.168.0.1/24'), pc('st2', 'Station 2', 290, 470, '192.168.0.2/24'), pc('st9', 'Station 9', 500, 60, '192.168.0.9/24'), pc('st11', 'Station 11', 710, 470, '192.168.0.11/24'), pc('st12', 'Station 12', 890, 420, '192.168.0.12/24'), eq('switch', 'sw1', 'Switch 1', 230, 320, { ports: 6 }), eq('switch', 'sw5', 'Switch 5', 500, 190, { ports: 6 }), eq('switch', 'sw9', 'Switch 9', 770, 320, { ports: 6 })], liens: [['st1', 'eth0', 'sw1', 'p1'], ['st2', 'eth0', 'sw1', 'p2'], ['st9', 'eth0', 'sw5', 'p1'], ['st11', 'eth0', 'sw9', 'p1'], ['st12', 'eth0', 'sw9', 'p2'], ['sw1', 'p5', 'sw5', 'p5'], ['sw5', 'p6', 'sw9', 'p5'], ['sw1', 'p6', 'sw9', 'p6', { coupe: true }]] }) };
  T.vlan = { titre: 'Deux VLAN sur deux switchs', fn: () => ({ noeuds: [pc('compta1', 'Compta 1', 110, 120, '192.168.10.1/24', '192.168.10.254'), pc('tech1', 'Technique 1', 110, 420, '192.168.20.1/24', '192.168.20.254'), pc('compta2', 'Compta 2', 890, 120, '192.168.10.2/24', '192.168.10.254'), pc('tech2', 'Technique 2', 890, 420, '192.168.20.2/24', '192.168.20.254'), eq('switch', 'sw1', 'SW1', 340, 270, { ports: 6, stp: true, vlans: { p1: 10, p2: 20, p6: 'trunk', p5: 'trunk' } }), eq('switch', 'sw2', 'SW2', 660, 270, { ports: 6, stp: true, vlans: { p1: 10, p2: 20, p6: 'trunk' } }), { id: 'r1', nom: 'Routeur', hostname: 'routeur', type: 'routeur', routeur: true, x: 340, y: 480, ifs: { eth0: {}, 'eth0.10': { ip: '192.168.10.254/24' }, 'eth0.20': { ip: '192.168.20.254/24' } } }], liens: [['compta1', 'eth0', 'sw1', 'p1'], ['tech1', 'eth0', 'sw1', 'p2'], ['compta2', 'eth0', 'sw2', 'p1'], ['tech2', 'eth0', 'sw2', 'p2'], ['sw1', 'p6', 'sw2', 'p6'], ['r1', 'eth0', 'sw1', 'p5']] }) };
  const tproute = (regle) => ({ noeuds: [pc('debian01', 'debian01', 150, 260, '192.168.10.1/24', regle ? '192.168.10.254' : null), { id: 'debian02', nom: 'debian02', type: 'pc', routeur: !!regle, x: 500, y: 260, ifs: { eth0: { ip: '192.168.10.254/24' }, eth1: { ip: '192.168.11.254/24' } } }, pc('debian03', 'debian03', 850, 260, '192.168.11.1/24', regle ? '192.168.11.254' : null)], liens: [['debian01', 'eth0', 'debian02', 'eth0'], ['debian02', 'eth1', 'debian03', 'eth0']] });
  T.routage = { titre: 'Trois Debian, deux réseaux', fn: () => tproute(false) }; T.routageok = { titre: 'Deux réseaux et un routeur', fn: () => tproute(true) };
  T.simple = { titre: 'Deux réseaux et un routeur', fn: () => ({ noeuds: [pc('a', '192.168.0.1', 110, 130, '192.168.0.1/24', '192.168.0.254', { hostname: 'pc1' }), pc('a2', '192.168.0.2', 110, 400, '192.168.0.2/24', '192.168.0.254', { hostname: 'pc2' }), eq('switch', 'sa', 'SW-A', 290, 265, { ports: 4 }), rt('r1', 'Routeur 1', 500, 265, { eth0: '192.168.0.254/24', eth1: '192.168.1.254/24' }), eq('switch', 'sb', 'SW-B', 710, 265, { ports: 4 }), pc('b', '192.168.1.1', 890, 130, '192.168.1.1/24', '192.168.1.254', { hostname: 'pc3' }), pc('b2', '192.168.1.2', 890, 400, '192.168.1.2/24', '192.168.1.254', { hostname: 'pc4' })], liens: [['a', 'eth0', 'sa', 'p1'], ['a2', 'eth0', 'sa', 'p2'], ['r1', 'eth0', 'sa', 'p3'], ['r1', 'eth1', 'sb', 'p1'], ['b', 'eth0', 'sb', 'p2'], ['b2', 'eth0', 'sb', 'p3']] }) };
  /* Le schéma du livre (p. 98) : mêmes adresses, mêmes numéros de routeurs. « vide » : les routeurs ne connaissent que leurs voisins. */
  T.quatre = { titre: 'Quatre réseaux, quatre routeurs', fn: (o = {}) => { const r = b => o.vide ? [] : b, p = (n, x) => { n.routes.push(...r(x)); return n; }; return { noeuds: [p(pc('a', 'PC-A', 80, 330, '192.168.0.1/24', '192.168.0.254'), [['10.0.0.0/24', '192.168.0.253']]), eq('switch', 'sa', 'SW-A', 220, 230, { ports: 4 }), rt('r2', 'Routeur 2', 220, 80, { eth0: '192.168.0.253/24', eth1: '10.0.0.254/24' }, r([['default', '192.168.0.254']])), pc('c', 'PC-C', 420, 80, '10.0.0.1/24', '10.0.0.254'), rt('r1', 'Routeur 1', 385, 230, { eth0: '192.168.0.254/24', eth1: '192.168.1.254/24' }, r([['default', '192.168.1.253'], ['10.0.0.0/24', '192.168.0.253']])), eq('switch', 'sb', 'SW-B', 535, 230, { ports: 4 }), pc('b', 'PC-B', 535, 400, '192.168.1.1/24', '192.168.1.254'), rt('r3', 'Routeur 3', 685, 230, { eth0: '192.168.1.253/24', eth1: '10.0.1.253/24' }, r([['default', '10.0.1.254'], ['192.168.0.0/24', '192.168.1.254'], ['10.0.0.0/24', '192.168.1.254']])), eq('switch', 'sd', 'SW-D', 830, 230, { ports: 4 }), p(pc('d', 'PC-D', 830, 400, '10.0.1.2/24', '10.0.1.254'), [['192.168.0.0/23', '10.0.1.253'], ['10.0.0.0/24', '10.0.1.253']]), { id: 'r4', nom: 'Routeur 4', type: 'routeur', routeur: true, x: 830, y: 80, ifs: { eth0: { ip: '10.0.1.254/24' }, eth1: { ip: '82.238.22.47/24' } }, routes: [['default', '82.238.22.1'], ...r([['192.168.0.0/23', '10.0.1.253'], ['10.0.0.0/24', '10.0.1.253']])], pare: [['iptables', '-t', 'nat', '-A', 'POSTROUTING', '-o', 'eth1', '-j', 'MASQUERADE']] }, pc('net', 'Serveur sur Internet', 640, 80, '82.238.22.1/24', null, { type: 'serveur', services: ['apache2'] })], liens: [['a', 'eth0', 'sa', 'p1'], ['r1', 'eth0', 'sa', 'p2'], ['r2', 'eth0', 'sa', 'p3'], ['r2', 'eth1', 'c', 'eth0'], ['r1', 'eth1', 'sb', 'p1'], ['r3', 'eth0', 'sb', 'p2'], ['b', 'eth0', 'sb', 'p3'], ['r3', 'eth1', 'sd', 'p1'], ['r4', 'eth0', 'sd', 'p2'], ['d', 'eth0', 'sd', 'p3'], ['r4', 'eth1', 'net', 'eth0', { lat: 8, type: 'fibre' }]] }; } };
  /* Trois sites reliés en triangle. Le lien direct Cotonou–Natitingou est lent (10 Mbit/s, coût OSPF 10) : le chemin par Parakou (coût 1 + 1) est meilleur, tant qu'il existe. */
  /* Avec { v6: true }, chaque réseau reçoit aussi un préfixe IPv6 (projet du niveau 2) : 2001:db8:1::/64 à Cotonou, 2001:db8:12::/64 entre Cotonou et Parakou, etc. */
  T.ospf = { titre: 'Trois sites, trois routeurs', fn: (o = {}) => { const ospf = L => o.vide ? undefined : { reseaux: L }, d = (v4, v6) => o.v6 ? [v4, v6] : v4, h = (id, nom, x, y, n) => pc(id, nom, x, y, d(`10.${n}.0.10/24`, `2001:db8:${n}::10/64`), `10.${n}.0.254`, o.v6 ? { routes: [['default', `10.${n}.0.254`], ['default', `2001:db8:${n}::1`]] } : {}); return { noeuds: [
    h('kossi', 'Kossi', 90, 140, 1), h('ama', 'Ama', 890, 140, 2), h('yao', 'Yao', 490, 500, 3),
    rt('r1', 'Ouémé', 280, 140, { eth0: d('10.1.0.254/24', '2001:db8:1::1/64'), eth1: d('10.0.12.1/30', '2001:db8:12::1/64'), eth2: d('10.0.13.1/30', '2001:db8:13::1/64') }, [], { frr: 'ospf', ospf: ospf(['10.1.0.0/24', '10.0.12.0/30', '10.0.13.0/30']), zone: 'Cotonou' }),
    rt('r2', 'Okpara', 700, 140, { eth0: d('10.2.0.254/24', '2001:db8:2::1/64'), eth1: d('10.0.12.2/30', '2001:db8:12::2/64'), eth2: d('10.0.23.1/30', '2001:db8:23::2/64') }, [], { frr: 'ospf', ospf: ospf(['10.2.0.0/24', '10.0.12.0/30', '10.0.23.0/30']), zone: 'Parakou' }),
    rt('r3', 'Mékrou', 490, 360, { eth0: d('10.3.0.254/24', '2001:db8:3::1/64'), eth1: d('10.0.23.2/30', '2001:db8:23::3/64'), eth2: d('10.0.13.2/30', '2001:db8:13::3/64') }, [], { frr: 'ospf', ospf: ospf(['10.3.0.0/24', '10.0.23.0/30', '10.0.13.0/30']), zone: 'Natitingou' })],
    liens: [['kossi', 'eth0', 'r1', 'eth0', { debit: 1000 }], ['ama', 'eth0', 'r2', 'eth0', { debit: 1000 }], ['yao', 'eth0', 'r3', 'eth0', { debit: 1000 }], ['r1', 'eth1', 'r2', 'eth1', { type: 'fibre', debit: 1000, lat: 3 }], ['r2', 'eth2', 'r3', 'eth1', { type: 'fibre', debit: 1000, lat: 3 }], ['r1', 'eth2', 'r3', 'eth2', { debit: 10, lat: 8 }]] }; } };
  T.boucleroutage = { titre: 'Deux routeurs qui se renvoient la balle', fn: () => ({ noeuds: [pc('pc1', 'PC1', 130, 260, '192.168.0.1/24', '192.168.0.254'), rt('r1', 'R1', 420, 260, { eth0: '192.168.0.254/24', eth1: '10.0.0.1/30' }, [['default', '10.0.0.2']]), rt('r2', 'R2', 720, 260, { eth0: '10.0.0.2/30', eth1: '192.168.1.254/24' }, [['default', '10.0.0.1']]), pc('pc2', 'PC2', 900, 420, '192.168.1.1/24', '192.168.1.254')], liens: [['pc1', 'eth0', 'r1', 'eth0'], ['r1', 'eth1', 'r2', 'eth0', { lat: 1 }], ['r2', 'eth1', 'pc2', 'eth0']] }) };
  T.arp = { titre: 'Un réseau local et un curieux', fn: () => ({ noeuds: [pc('alice', 'Alice', 180, 130, '192.168.0.1/24', null, { services: ['telnetd', 'ssh'] }), pc('pirate', 'Pirate', 500, 470, '192.168.0.2/24', null, { hostname: 'pirate', paquets: ['arp-sk', 'dsniff'] }), pc('bob', 'Bob', 820, 130, '192.168.0.3/24', null, { services: ['telnetd', 'ssh', 'apache2'] }), eq('switch', 'sw', 'Switch', 500, 230, { ports: 5 })], liens: [['alice', 'eth0', 'sw', 'p1'], ['pirate', 'eth0', 'sw', 'p2'], ['bob', 'eth0', 'sw', 'p3']] }) };
  T.serveur = { titre: 'Un client et un serveur', fn: () => ({ noeuds: [pc('client', 'Client', 200, 250, '192.168.0.10/24', null, { hostname: 'client' }), pc('serveur', 'Serveur', 800, 250, '192.168.0.80/24', null, { type: 'serveur', hostname: 'serveur', services: ['apache2', 'ssh', 'telnetd', 'echo', 'mariadb'] }), eq('switch', 'sw', 'Switch', 500, 250, { ports: 4 })], liens: [['client', 'eth0', 'sw', 'p1', { lat: 5 }], ['serveur', 'eth0', 'sw', 'p2', { lat: 5 }]] }) };
  T.maison = { titre: 'De chez vous jusqu\'à Internet', fn: () => { const i = internet(); return { noeuds: [pc('moi', 'Mon PC', 70, 130, null, null, { hostname: 'monpc', dhcp: true }), pc('win', 'PC Windows', 70, 290, null, null, { hostname: 'pcwindows', os: 'windows', dhcp: true }), pc('tel', 'Téléphone', 70, 440, null, null, { hostname: 'telephone', icone: 'tel', dhcp: true }), box(270, 260), ...i.noeuds, eq('switch', 'swbox', 'Prises', 168, 260, { ports: 5, interne: true })], liens: [['moi', 'eth0', 'swbox', 'p1', { debit: 1000 }], ['win', 'eth0', 'swbox', 'p2', { debit: 1000 }], ['tel', 'eth0', 'swbox', 'p3', { type: 'wifi', lat: 1.5, debit: 300 }], ['box', 'eth0', 'swbox', 'p5', { lat: 0.05, debit: 1000 }], ['box', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 1000 }], ...i.liens] }; } };
  /* Un maquis avec Wi-Fi : un client, la box, le résolveur du fournisseur (qui valide DNSSEC) et un résolveur public (DoT, DoH). */
  T.tls = { titre: 'Le marché passe en HTTPS', fn: () => { const i = internet(0, { public: true, tls: true }); return { noeuds: [pc('client', 'Fifamè', 70, 200, null, null, { dhcp: true }), box(270, 260), ...i.noeuds, eq('switch', 'swbox', 'Prises', 168, 260, { ports: 5, interne: true })], liens: [['client', 'eth0', 'swbox', 'p1', { debit: 1000 }], ['box', 'eth0', 'swbox', 'p5', { lat: 0.05, debit: 1000 }], ['box', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 1000 }], ...i.liens] }; } };
  T.mail = { titre: 'Le courrier de reseau.fr', fn: () => { const i = internet(0, { public: true, mail: true }); return { noeuds: [pc('ablavi', 'Ablavi', 70, 200, null, null, { dhcp: true, utilisateur: 'ablavi', nomComplet: 'Ablavi Mensah', paquets: ['swaks'] }), box(270, 260), ...i.noeuds, eq('switch', 'swbox', 'Prises', 168, 260, { ports: 5, interne: true })], liens: [['ablavi', 'eth0', 'swbox', 'p1', { type: 'wifi', lat: 1.5, debit: 300 }], ['box', 'eth0', 'swbox', 'p5', { lat: 0.05, debit: 1000 }], ['box', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 1000 }], ...i.liens] }; } };
  /* projet du niveau 4 : le même petit Internet, avec l'autorité ACME et Allada en serveur Web */
  T.lancement = { titre: 'Le lancement de la boutique', fn: () => { const i = internet(0, { public: true, mail: true, tls: true }); return { noeuds: [pc('ablavi', 'Ablavi', 70, 200, null, null, { dhcp: true, utilisateur: 'ablavi', nomComplet: 'Ablavi Mensah', paquets: ['swaks'] }), box(270, 260), ...i.noeuds, eq('switch', 'swbox', 'Prises', 168, 260, { ports: 5, interne: true })], liens: [['ablavi', 'eth0', 'swbox', 'p1', { type: 'wifi', lat: 1.5, debit: 300 }], ['box', 'eth0', 'swbox', 'p5', { lat: 0.05, debit: 1000 }], ['box', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 1000 }], ...i.liens] }; } };
  T.ssh = { titre: 'Administrer un serveur à distance', fn: (o = {}) => { const i = internet(0, { public: true, ssh: true, cle: o.cle }); return { noeuds: [pc('edem', 'Edem', 70, 200, null, null, Object.assign({ dhcp: true, utilisateur: 'edem', nomComplet: 'Edem Agbéko' }, o.cle ? { clesSsh: [['/home/edem/.ssh/id_ed25519', { g: 'edem-portable', com: 'edem@portable' }]], fichiers: { '/home/edem/.ssh/known_hosts': ['savalou.reseau.fr', 'lokossa'].map(n => `${n} ${RX.ssh.lignePub(RX.ssh.cle('ed25519', `hote|${n.split('.')[0]}|ed25519|1`))}`).join('\n') + '\n' } } : {})), box(270, 260), ...i.noeuds, eq('switch', 'swbox', 'Prises', 168, 260, { ports: 5, interne: true })], liens: [['edem', 'eth0', 'swbox', 'p1', { type: 'wifi', lat: 1.5, debit: 300 }], ['box', 'eth0', 'swbox', 'p5', { lat: 0.05, debit: 1000 }], ['box', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 1000 }], ...i.liens] }; } };
  /* Les pare-feu : Savalou (la séance SSH, clé déjà posée) sert aussi le site, et un inconnu sonne à la porte. */
  const PAREFEU = `#!/usr/sbin/nft -f
# Le pare-feu de Savalou.
# Vérifier avant de charger : sudo nft -c -f parefeu.nft

flush ruleset

define edem = 82.238.22.47

table inet filter {
	chain input {
		type filter hook input priority filter; policy drop;

		ct state invalid drop
		ct state established,related accept
		iif lo accept

		# le site, pour tout le monde
		tcp dport { http, https } accept

		# SSH, seulement pour Edem
		ip saddr $edm tcp dport ssh accept

		# le réseau privé de l'hébergeur (Lokossa)
		iifname "eth1" accept

		# ping, sans rafales ; IPv6 a besoin de ses messages de voisinage
		icmp type echo-request limit rate 5/second accept
		icmpv6 type { nd-neighbor-solicit, nd-neighbor-advert, nd-router-advert, echo-request } accept

		# ce qui arrive ici sera jeté : on en note un peu
		counter limit rate 10/minute log prefix "nft-refus: "
	}
	chain forward {
		type filter hook forward priority filter; policy drop;
	}
	chain output {
		type filter hook output priority filter; policy accept;
	}
}
`;
  T.parefeu = { titre: 'Protéger Savalou', fn: () => {
    const t = T.ssh.fn({ cle: true }), sv = t.noeuds.find(n => n.id === 'savalou'), co = t.noeuds.find(n => n.id === 'coeur');
    sv.services = sv.services.concat('apache2'); sv.fichiers['/root/parefeu.nft'] = PAREFEU;
    co.ifs.eth6 = { ip: '198.51.100.254/24' }; co.routes = co.routes.filter(r => r[0] !== '198.51.100.0/24');
    t.noeuds.push(pc('robot', 'Inconnu', 1050, 60, '198.51.100.23/24', '198.51.100.254', { type: 'pc', hostname: 'scan-23', zone: 'Quelque part sur Internet', dns: ['9.9.9.9'] }));
    t.liens.push(['coeur', 'eth6', 'robot', 'eth0', { lat: 30, type: 'fibre', debit: 1000 }]);
    return t;
  } };
  /* Les VPN : le même décor ; avec opt=pret, WireGuard est installé et configuré des deux côtés. */
  T.vpn = { titre: 'Un tunnel jusqu\'au réseau privé', fn: (o = {}) => {
    const t = T.parefeu.fn(), sv = t.noeuds.find(n => n.id === 'savalou'), ed = t.noeuds.find(n => n.id === 'edem');
    if (o.pret || o.cles) {
      const sp = RX.wg.genkey('savalou|vpn'), ep = RX.wg.genkey('edem|vpn'); ed.fichiers = ed.fichiers || {};
      for (const n of [sv, ed]) n.paquets = (n.paquets || []).concat('wireguard-tools');
      for (const [n, k] of [[sv, sp], [ed, ep]]) { n.fichiers['/etc/wireguard/privatekey'] = k + '\n'; n.fichiers['/etc/wireguard/publickey'] = RX.wg.pubkey(k) + '\n'; }
    }
    if (o.pret) {
      const sp = RX.wg.genkey('savalou|vpn'), ep = RX.wg.genkey('edem|vpn');
      sv.fichiers['/etc/wireguard/wg0.conf'] = `[Interface]\n# Savalou, chez l'hébergeur\nAddress = 10.8.0.1/24\nListenPort = 51820\nPrivateKey = ${sp}\n\n[Peer]\n# le portable d'Edem\nPublicKey = ${RX.wg.pubkey(ep)}\nAllowedIPs = 10.8.0.2/32\n`;
      ed.fichiers['/etc/wireguard/wg0.conf'] = `[Interface]\n# le portable d'Edem\nAddress = 10.8.0.2/24\nPrivateKey = ${ep}\n\n[Peer]\n# Savalou\nPublicKey = ${RX.wg.pubkey(sp)}\nEndpoint = 203.0.113.20:51820\nAllowedIPs = 10.8.0.0/24, 10.0.0.0/24\nPersistentKeepalive = 25\n`;
    }
    return t;
  } };
  /* Observer le réseau : le bureau du marché, trois postes derrière Couffo (un routeur Debian), une ligne de 20 Mbit/s.
     Akouvi envoie ses photos vers Dassa, un stockage en ligne, et ce gros envoi remplit la file d'attente de la ligne. */
  const UNITE_PHOTOS = '[Unit]\nDescription=Copie des photos vers le stockage en ligne\nAfter=network-online.target\nWants=network-online.target\n\n[Service]\nUser=akouvi\nExecStart=/usr/bin/rclone sync /home/akouvi/Photos dassa:photos --transfers 4 --stats 1m --stats-one-line --stats-log-level NOTICE\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n';
  T.bureau = { titre: 'Le bureau qui rame', fn: (o = {}) => {
    const i = internet(0, { public: true }), www = i.noeuds.find(n => n.id === 'www'), sw = i.noeuds.find(n => n.id === 'swheb');
    www.services = www.services.concat('iperf3'); www.paquets = (www.paquets || []).concat('iperf3');
    const poste = (id, nom, y, ip, plus = {}) => pc(id, nom, 70, y, ip, '192.168.1.1', Object.assign({ hostname: id, utilisateur: id, dns: ['82.238.0.53'], paquets: ['mtr', 'iperf3'] }, plus));
    const ak = poste('akouvi', 'Akouvi', 420, '192.168.1.12/24', { services: o.calme ? [] : ['sauvegarde-photos'], paquets: ['mtr', 'iperf3', 'rclone'], fichiers: { '/etc/systemd/system/sauvegarde-photos.service': UNITE_PHOTOS, '/home/akouvi/.config/rclone/rclone.conf': '[dassa]\ntype = webdav\nurl = https://203.0.113.30/\nvendor = rclone\nuser = akouvi\npass = 6Kq3Zt0yWv2mHc9rBn1xLdE4uPa\n', '/home/akouvi/Photos/LISEZMOI': 'Les photos des produits du marché, avant leur mise en ligne.\n' } });
    const co = rt('couffo', 'Couffo', 290, 260, { eth0: '192.168.1.1/24', eth1: '82.238.22.60/24' }, [['default', '82.238.22.1']], { type: 'routeur', hostname: 'couffo', dns: ['82.238.0.53'], paquets: ['iftop', 'iperf3', 'mtr'], pare: [['iptables', '-t', 'nat', '-A', 'POSTROUTING', '-o', 'eth1', '-j', 'MASQUERADE']] });
    const da = pc('dassa', 'Dassa', 910, 620, '203.0.113.30/24', '203.0.113.254', { type: 'serveur', hostname: 'dassa', zone: 'Hébergeur', services: ['webdav'] });
    return { noeuds: [poste('codjo', 'Codjo', 100, '192.168.1.10/24'), poste('afi', 'Afi', 260, '192.168.1.11/24'), ak, eq('switch', 'swb', 'Switch', 175, 260, { ports: 5 }), co, ...i.noeuds, da],
      liens: [['codjo', 'eth0', 'swb', 'p1', { debit: 1000 }], ['afi', 'eth0', 'swb', 'p2', { debit: 1000 }], ['akouvi', 'eth0', 'swb', 'p3', { debit: 1000 }], ['couffo', 'eth0', 'swb', 'p5', { debit: 1000, lat: 0.05 }], ['couffo', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 20, tampon: 240 }], ['swheb', 'p5', 'dassa', 'eth0', { debit: 1000 }], ...i.liens] };
  } };
  /* Attaques et défenses : la Calebasse, un espace de travail partagé. Une machine inconnue a pris la prise de l'imprimante.
     Elle joue un scénario tout seul (service « intrus », shell/cmd-secu.js) ; le lecteur l'observe, la repère, la bloque sur le switch. */
  const NFT_DOGBO = `#!/usr/sbin/nft -f
# Le pare-feu de Dogbo, le serveur de fichiers de la Calebasse.

flush ruleset

table inet filter {
	chain input {
		type filter hook input priority filter; policy drop;

		ct state invalid drop
		ct state established,related accept
		iif lo accept

		# SSH et l'intranet, pour les machines de l'espace
		ip saddr 10.20.0.0/24 tcp dport { ssh, http, https } accept

		# ping, sans rafales
		icmp type echo-request limit rate 5/second accept

		# le reste est jeté ; on en garde une trace, sans noyer le journal
		counter limit rate 30/minute burst 20 packets log prefix "nft-refus: "
	}
	chain forward {
		type filter hook forward priority filter; policy drop;
	}
	chain output {
		type filter hook output priority filter; policy accept;
	}
}
`;
  /* Niveau 6 : quatre façons d'arriver sur Internet. La fibre, la 5G (avec un modem et le CGNAT de l'opérateur),
     un satellite en orbite basse et un satellite géostationnaire. Les liens radio ont de la gigue : leur délai varie d'un paquet à l'autre. */
  const MODEM = { fabricant: 'Quectel', modele: 'RM520N-GL', imei: '866123045678901', tech: 'lte, 5gnr', signal: 74, operateur: 'Lagune Mobile', mccmnc: '61699', apn: 'internet', ip: '100.78.12.34', p: 30, gw: '100.78.12.33', dns: '9.9.9.9', nr: { rsrp: -92, rsrq: -11, snr: 14 }, lte: { rssi: -61, rsrq: -9, rsrp: -88, snr: 12.2 } };
  T.acces = { titre: 'Fibre, 5G et satellites', fn: () => {
    const i = internet(330, { public: true }), co = i.noeuds.find(n => n.id === 'coeur'); Object.assign(co.ifs, { eth5: { ip: '102.180.12.1/24' }, eth6: { ip: '102.181.0.1/24' }, eth7: { ip: '102.182.0.1/24' } });
    const nat = d => [['iptables', '-t', 'nat', '-A', 'POSTROUTING', '-o', d, '-j', 'MASQUERADE']];
    return { noeuds: [
      pc('fifame', 'Fifamè', 70, 80, null, null, { dhcp: true, hostname: 'fifame', paquets: ['mtr'] }), box(330, 80), ...i.noeuds,
      pc('koffi', 'Koffi', 70, 250, null, null, { ifs: { wwan0: { ip: '100.78.12.34/30' } }, routes: [['default', '100.78.12.33']], dns: ['9.9.9.9'], hostname: 'koffi', modem: MODEM, paquets: ['modemmanager', 'mtr'] }),
      eq('switch', 'gnb', 'Antenne 5G', 210, 250, { ports: 3, icone: 'antenne' }),
      rt('zou', 'Zou', 360, 250, { eth0: '100.78.12.33/30', eth1: '102.180.12.7/24' }, [['default', '102.180.12.1']], { pare: nat('eth1'), zone: 'Opérateur mobile' }),
      pc('sena', 'Sèna', 70, 410, '192.168.1.20/24', '192.168.1.1', { dns: ['9.9.9.9'], hostname: 'sena', paquets: ['mtr'] }),
      rt('antleo', 'Terminal LEO', 200, 410, { eth0: '192.168.1.1/24', eth1: '100.64.0.2/24' }, [['default', '100.64.0.1']], { icone: 'parabole', pare: nat('eth1') }),
      eq('switch', 'satleo', 'Satellite LEO', 330, 375, { ports: 3, icone: 'satellite' }),
      rt('alibori', 'Alibori', 470, 410, { eth0: '100.64.0.1/24', eth1: '102.181.0.9/24' }, [['default', '102.181.0.1']], { pare: nat('eth1'), zone: 'Opérateur satellite' }),
      pc('ayaba', 'Ayaba', 70, 580, '192.168.2.20/24', '192.168.2.1', { dns: ['9.9.9.9'], hostname: 'ayaba', paquets: ['mtr'] }),
      rt('antgeo', 'Parabole', 200, 580, { eth0: '192.168.2.1/24', eth1: '100.65.0.2/24' }, [['default', '100.65.0.1']], { icone: 'parabole', pare: nat('eth1') }),
      eq('switch', 'satgeo', 'Satellite GEO', 330, 540, { ports: 3, icone: 'satellite' }),
      rt('mekrou', 'Mékrou', 470, 580, { eth0: '100.65.0.1/24', eth1: '102.182.0.30/24' }, [['default', '102.182.0.1']], { pare: nat('eth1'), zone: 'Opérateur satellite' }),
      eq('switch', 'swbox', 'Prises', 200, 80, { ports: 3, interne: true })],
    liens: [['fifame', 'eth0', 'swbox', 'p1', { debit: 1000, lat: 0.1 }], ['box', 'eth0', 'swbox', 'p3', { lat: 0.05, debit: 1000 }], ['box', 'eth1', 'fai', 'eth0', { lat: 1.5, type: 'fibre', debit: 1000 }], ...i.liens,
      /* la 5G : la radio jusqu'à l'antenne (le délai varie avec l'ordonnancement radio), puis la collecte jusqu'au cœur de réseau */
      ['koffi', 'wwan0', 'gnb', 'p1', { type: 'wifi', lat: 4, gigue: 6, debit: 300 }], ['gnb', 'p2', 'zou', 'eth0', { lat: 2, type: 'fibre', debit: 10000 }], ['zou', 'eth1', 'coeur', 'eth5', { lat: 3, type: 'fibre', debit: 10000 }],
      /* l'orbite basse : 550 km de montée, autant de descente vers la station au sol, puis la fibre jusqu'au point de présence */
      ['sena', 'eth0', 'antleo', 'eth0', { debit: 1000, lat: 0.1 }], ['antleo', 'eth1', 'satleo', 'p1', { type: 'wifi', lat: 7, gigue: 10, debit: 200 }], ['satleo', 'p2', 'alibori', 'eth0', { type: 'wifi', lat: 6, gigue: 4, debit: 1000 }], ['alibori', 'eth1', 'coeur', 'eth6', { lat: 4, type: 'fibre', debit: 10000 }],
      /* le géostationnaire : 35 786 km à la montée, autant à la descente, à la vitesse de la lumière */
      ['ayaba', 'eth0', 'antgeo', 'eth0', { debit: 1000, lat: 0.1 }], ['antgeo', 'eth1', 'satgeo', 'p1', { type: 'wifi', lat: 125, gigue: 3, debit: 50 }], ['satgeo', 'p2', 'mekrou', 'eth0', { type: 'wifi', lat: 125, gigue: 3, debit: 1000 }], ['mekrou', 'eth1', 'coeur', 'eth7', { lat: 6, type: 'fibre', debit: 10000 }]],
    apres: sim => { /* le lien radio d'un modem n'est pas de l'Ethernet : pas d'ARP. On pose les voisins une fois pour toutes. */ const k = sim.noeuds.get('koffi'), z = sim.noeuds.get('zou'); k.voisins.set('100.78.12.33', { mac: z.ifs.get('eth0').mac, dev: 'wwan0', etat: 'PERMANENT', t: 0 }); z.voisins.set('100.78.12.34', { mac: k.ifs.get('wwan0').mac, dev: 'eth0', etat: 'PERMANENT', t: 0 }); } };
  } };
  /* Niveau 6 : un projet dans un cloud, sur deux zones. Le routeur virtuel Okpara fait ce que fait le routeur d'un projet OpenStack :
     traduction d'adresses vers l'extérieur, adresse flottante (198.51.100.30 ↔ lb-1) et relais des métadonnées (169.254.169.254).
     Les groupes de sécurité et l'annuaire du projet sont posés après coup (apres), dans sim.cloud. */
  const HA_PRET = 'global\n\tlog /dev/log\tlocal0\n\ndefaults\n\tlog\tglobal\n\tmode\thttp\n\toption\thttplog\n\ttimeout connect 2s\n\ttimeout client  30s\n\ttimeout server  30s\n\tretries 2\n\toption redispatch\n\nfrontend boutique\n\tbind :80\n\tdefault_backend applis\n\nbackend applis\n\tbalance roundrobin\n\toption httpchk GET /sante\n\toption forwardfor\n\tserver app-a 10.20.1.21:80 check\n\tserver app-b 10.20.2.21:80 check\n';
  const PAGE_APP = (n, z) => `<!DOCTYPE html>\n<html>\n<head><title>La boutique</title></head>\n<body>\n<h1>La boutique</h1>\n<p>Page servie par ${n}, ${z}.</p>\n</body>\n</html>\n`;
  T.cloud = { titre: 'Une application sur deux zones', fn: (o = {}) => {
    const i = internet(160, { public: true }); i.noeuds.find(n => n.id === 'heb').ifs.eth2 = { ip: '198.51.100.1/24' };
    const app = (id, nom, x, y, ip, gw, z) => pc(id, nom, x, y, ip, gw, { type: 'serveur', hostname: nom, zone: z === 'zone-a' ? 'Zone A' : 'Zone B', dns: ['9.9.9.9'], services: ['nginx', 'ssh'], paquets: ['nginx'], fichiers: { '/usr/share/nginx/html/index.html': PAGE_APP(nom, z), '/usr/share/nginx/html/sante': 'ok\n', '/etc/hostname': nom + '\n' } });
    const NAT = [['iptables', '-t', 'nat', '-A', 'PREROUTING', '-d', '198.51.100.30/32', '-j', 'DNAT', '--to-destination', '10.20.1.10'], ['iptables', '-t', 'nat', '-A', 'PREROUTING', '-d', '169.254.169.254/32', '-i', 'eth1', '-p', 'tcp', '--dport', '80', '-j', 'REDIRECT', '--to-ports', '9697'], ['iptables', '-t', 'nat', '-A', 'PREROUTING', '-d', '169.254.169.254/32', '-i', 'eth2', '-p', 'tcp', '--dport', '80', '-j', 'REDIRECT', '--to-ports', '9697'], ['iptables', '-t', 'nat', '-A', 'POSTROUTING', '-s', '10.20.1.10/32', '-o', 'eth0', '-j', 'SNAT', '--to-source', '198.51.100.30'], ['iptables', '-t', 'nat', '-A', 'POSTROUTING', '-s', '10.20.0.0/16', '-o', 'eth0', '-j', 'SNAT', '--to-source', '198.51.100.20']];
    return { noeuds: [
      pc('dossou', 'Dossou', 70, 110, null, null, { dhcp: true, hostname: 'dossou', utilisateur: 'dossou', paquets: ['python3-openstackclient'], fichiers: { '/home/dossou/.config/openstack/clouds.yaml': 'clouds:\n  boutique:\n    auth:\n      auth_url: https://api.nuage.example:5000/v3\n      application_credential_id: "3f1c0a9e5d7b4c2e8a6f1b0d9c8e7a65"\n      application_credential_secret: "(caché)"\n    region_name: ouest-1\n    interface: public\n    identity_api_version: 3\n    auth_type: v3applicationcredential\n' } }),
      box(450, 260), ...i.noeuds, eq('switch', 'swbox', 'Prises', 330, 260, { ports: 5, interne: true }),
      rt('okpara', 'Okpara', 1310, 260, { eth0: '198.51.100.20/24', eth1: '10.20.1.1/24', eth2: '10.20.2.1/24' }, [['default', '198.51.100.1']], { services: ['metadata'], pare: NAT, zone: 'Projet « boutique »' }),
      eq('switch', 'swa', 'Sous-réseau A', 1260, 410, { ports: 6, zone: 'Zone A' }), eq('switch', 'swb', 'Sous-réseau B', 1520, 410, { ports: 6, zone: 'Zone B' }),
      pc('lb', 'lb-1', 1200, 540, '10.20.1.10/24', '10.20.1.1', { type: 'serveur', hostname: 'lb-1', zone: 'Zone A', dns: ['9.9.9.9'], services: o.pret ? ['ssh', 'haproxy'] : ['ssh'], paquets: ['haproxy'], fichiers: Object.assign({ '/etc/hostname': 'lb-1\n' }, o.pret ? { '/etc/haproxy/haproxy.cfg': HA_PRET } : {}) }),
      app('appa', 'app-a', 1330, 540, '10.20.1.21/24', '10.20.1.1', 'zone-a'), app('appb', 'app-b', 1520, 540, '10.20.2.21/24', '10.20.2.1', 'zone-b')],
    liens: [['dossou', 'eth0', 'swbox', 'p1', { type: 'wifi', lat: 1.5, debit: 300 }], ['box', 'eth0', 'swbox', 'p5', { lat: 0.05, debit: 1000 }], ['box', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 1000 }], ...i.liens,
      ['heb', 'eth2', 'okpara', 'eth0', { lat: 0.3, debit: 10000 }], ['okpara', 'eth1', 'swa', 'p1', { lat: 0.05, debit: 10000 }], ['okpara', 'eth2', 'swb', 'p1', { lat: 0.05, debit: 10000 }],
      ['swa', 'p2', 'lb', 'eth0', { lat: 0.05, debit: 10000 }], ['swa', 'p3', 'appa', 'eth0', { lat: 0.05, debit: 10000 }], ['swb', 'p2', 'appb', 'eth0', { lat: 0.05, debit: 10000 }]],
    apres: sim => { CLOUD(sim); if (o.pret) RX.cloud.ouvrir(sim); } };
  } };
  /* Niveau 6 : où mettre ses machines ? Une boutique à Cotonou, un hébergeur local, un point de présence de CDN à Lagos,
     et trois régions d'un même fournisseur (Paris, Johannesburg, Virginie) derrière Tage, l'arrivée des câbles à Lisbonne.
     Les délais sont des ordres de grandeur réalistes depuis Cotonou : environ 17 ms, 27 ms, 100 ms, 160 ms et 240 ms aller-retour.
     Johannesburg passe par l'Europe, comme une bonne partie du trafic de la région. Dans la région de Paris, la passerelle
     WireGuard du VPC attend le portable de Dossou ; derrière elle, app-1 n'a aucune adresse publique. */
  const PAGE_REG = (ou, quoi) => html('La boutique de Dossou', `<p>Page servie depuis ${ou}${quoi ? ', ' + quoi : ''}.</p>`);
  T.regions = { titre: 'Où mettre ses machines ?', fn: () => {
    const nuage = 'cotonou.hebergeur IN A 198.18.1.10\nlagos.cdn IN A 198.18.2.10\nparis.nuage IN A 198.18.3.10\njohannesburg.nuage IN A 198.18.4.10\nvirginie.nuage IN A 198.18.5.10\n';
    const i = internet(160, { public: true, nuage }), co = i.noeuds.find(n => n.id === 'coeur'), K = RX.wg, pk = K.genkey('passerelle|nuage'), dk = K.genkey('dossou|nuage');
    Object.assign(co.ifs, { eth5: { ip: '198.18.1.254/24' }, eth6: { ip: '198.18.2.254/24' }, eth7: { ip: '10.255.9.1/30' } }); co.routes.push(['198.18.3.0/24', '10.255.9.2'], ['198.18.4.0/24', '10.255.9.2'], ['198.18.5.0/24', '10.255.9.2']);
    const web = (id, nom, x, y, ip, ou, quoi, o = {}) => pc(id, nom, x, y, ip + '/24', ip.replace(/\d+$/, '254'), Object.assign({ type: 'serveur', hostname: nom.toLowerCase(), dns: ['9.9.9.9'], services: ['nginx', 'ssh'], paquets: ['nginx'], fichiers: { '/usr/share/nginx/html/index.html': PAGE_REG(ou, quoi) } }, o));
    return { noeuds: [
      pc('dossou', 'Dossou', 70, 110, null, null, { dhcp: true, hostname: 'dossou', utilisateur: 'dossou', paquets: ['mtr', 'wireguard-tools'],
        fichiers: { '/etc/wireguard/privatekey': dk + '\n', '/etc/wireguard/publickey': K.pubkey(dk) + '\n', '/etc/wireguard/passerelle.pub': K.pubkey(pk) + '\n' } }),
      box(450, 260), ...i.noeuds, eq('switch', 'swbox', 'Prises', 330, 260, { ports: 5, interne: true }),
      web('akpakpa', 'Akpakpa', 985, 55, '198.18.1.10', 'un hébergeur de Cotonou', '', { zone: 'Hébergeur local' }),
      web('lagos', 'Lagos', 1175, 55, '198.18.2.10', 'Lagos', 'copie gardée par le CDN', { zone: 'CDN' }),
      rt('tage', 'Tage', 1320, 200, { eth0: '10.255.9.2/30', eth1: '198.18.3.254/24', eth2: '198.18.4.254/24', eth3: '198.18.5.254/24' }, [['default', '10.255.9.1']], { zone: 'Câbles sous-marins' }),
      rt('paris', 'Paris', 1480, 75, { eth0: '198.18.3.10/24', eth1: '10.40.0.1/24' }, [['default', '198.18.3.254']], { hostname: 'passerelle', zone: 'Région europe-ouest', dns: ['9.9.9.9'], services: ['nginx', 'ssh'], paquets: ['nginx', 'wireguard-tools'],
        fichiers: { '/usr/share/nginx/html/index.html': PAGE_REG('Paris', 'région europe-ouest'), '/etc/wireguard/wg0.conf': `[Interface]\n# La passerelle du VPC, région europe-ouest\nAddress = 10.99.0.1/24\nListenPort = 51820\nPrivateKey = ${pk}\n\n[Peer]\n# Le portable de Dossou\nPublicKey = ${K.pubkey(dk)}\nAllowedIPs = 10.99.0.2/32\n` } }),
      pc('app', 'app-1', 1650, 75, '10.40.0.20/24', '10.40.0.1', { type: 'serveur', hostname: 'app-1', zone: 'Région europe-ouest', dns: ['9.9.9.9'], services: ['nginx', 'ssh'], paquets: ['nginx'], fichiers: { '/usr/share/nginx/html/index.html': html('Stock de la boutique', '<p>Inventaire interne. Cette instance n\'a pas d\'adresse publique : on n\'y arrive que par le tunnel.</p>') } }),
      web('jnb', 'Johannesburg', 1480, 300, '198.18.4.10', 'Johannesburg', 'région afrique-sud', { zone: 'Région afrique-sud' }),
      web('vir', 'Virginie', 1480, 470, '198.18.5.10', 'Virginie', 'région amerique-est', { zone: 'Région amerique-est' })],
    liens: [['dossou', 'eth0', 'swbox', 'p1', { type: 'wifi', lat: 1.5, debit: 300 }], ['box', 'eth0', 'swbox', 'p5', { lat: 0.05, debit: 1000 }], ['box', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 1000 }], ...i.liens,
      ['coeur', 'eth5', 'akpakpa', 'eth0', { lat: 1, type: 'fibre', debit: 10000 }], ['coeur', 'eth6', 'lagos', 'eth0', { lat: 6, type: 'fibre', debit: 10000 }],
      /* environ 6 000 km de câble le long de la côte jusqu'au Portugal, puis la terre ferme ou l'océan */
      ['coeur', 'eth7', 'tage', 'eth0', { lat: 32, type: 'fibre', debit: 10000 }], ['tage', 'eth1', 'paris', 'eth0', { lat: 12, type: 'fibre', debit: 10000 }], ['paris', 'eth1', 'app', 'eth0', { lat: 0.05, debit: 10000 }],
      ['tage', 'eth2', 'jnb', 'eth0', { lat: 80, type: 'fibre', debit: 10000 }], ['tage', 'eth3', 'vir', 'eth0', { lat: 40, type: 'fibre', debit: 10000 }]],
    apres: sim => { RX.executer(sim, 'paris', 'wg-quick up wg0'); } };
  } };
  /* L'annuaire du projet : ce que l'API connaît (réseaux, instances, groupes de sécurité, adresses flottantes). */
  const CLOUD = sim => {
    const u = () => RX.cloud.uuid(sim), J = 86400000, P = sim.cloud = { projetId: u().replace(/-/g, ''), userId: u().replace(/-/g, ''), imageId: u(), zones: ['zone-a', 'zone-b'], sg: new Map(), serveurs: new Map() };
    P.reseaux = [{ id: u(), nom: 'prive' }, { id: u(), nom: 'public', externe: true }];
    P.sousReseaux = [{ id: u(), nom: 'prive-a', reseau: 'prive', cidr: '10.20.1.0/24', zone: 'zone-a' }, { id: u(), nom: 'prive-b', reseau: 'prive', cidr: '10.20.2.0/24', zone: 'zone-b' }, { id: u(), nom: 'public-v4', reseau: 'public', cidr: '198.51.100.0/24' }];
    P.routeurs = [{ id: u(), nom: 'okpara', node: 'okpara' }];
    const sg = (nom, desc) => { const g = { id: u(), nom, desc, regles: [] }; for (const ether of ['IPv4', 'IPv6']) g.regles.push({ id: u(), sg: g.id, dir: 'egress', ether, proto: null, ports: null, ip: null, groupe: null, cree: '2026-01-10T14:00:31Z' }); P.sg.set(nom, g); return g; };
    const d = sg('default', 'Default security group'); for (const ether of ['IPv4', 'IPv6']) d.regles.push({ id: u(), sg: d.id, dir: 'ingress', ether, proto: null, ports: null, ip: null, groupe: 'default', cree: '2026-01-10T14:00:31Z' });
    sg('lb', 'Le répartiteur, exposé sur Internet'); sg('app', 'Les serveurs de l\'application');
    const inst = (nom, node, zone, ip, groupes, t, fip) => { const n = sim.noeuds.get(node), s = { id: u(), nom, node, zone, ips: { [zone === 'zone-a' ? 'prive-a' : 'prive-b']: ip }, sg: groupes, image: 'Debian 13', flavor: 's1.small', flavorId: 's1.small', etat: 'ACTIVE', cree: t, hote: u().replace(/-/g, '').slice(0, 24) + u().replace(/-/g, '').slice(0, 32), ec2: 'i-0000' + (0x2a + P.serveurs.size).toString(16).padStart(4, '0'), resa: 'r-' + u().slice(0, 8), port: u(), mac: n.ifs.get('eth0').mac, flottante: fip || null }; n.cloudSrv = s; P.serveurs.set(nom, s); return s; };
    inst('app-a', 'appa', 'zone-a', '10.20.1.21', ['app'], -2 * J + 3600000); inst('app-b', 'appb', 'zone-b', '10.20.2.21', ['app'], -2 * J + 3720000); inst('lb-1', 'lb', 'zone-a', '10.20.1.10', ['lb'], -2 * J + 3900000, '198.51.100.30');
    P.flottantes = [{ id: u(), ip: '198.51.100.30', fixe: '10.20.1.10', port: P.serveurs.get('lb-1').port, serveur: 'lb-1' }];
    /* l'adresse flottante est portée par la patte extérieure du routeur : c'est lui qui répond à l'ARP pour elle */
    sim.noeuds.get('okpara').adresseAjouter('eth0', '198.51.100.30', 32);
  };
  /* Niveau 6 : un serveur qui fait tourner des conteneurs. Les espaces de noms, câbles veth et ponts y naissent en direct. */
  /* Automatiser : Houéfa administre dix serveurs depuis son poste, avec Ansible. Sota route entre les trois réseaux
     et se pilote par une API RESTCONF. Au départ, la liaison vers l'agence de Natitingou est éteinte. */
  const CLE_HOUEFA = () => RX.ssh.lignePub(RX.ssh.cle('ed25519', 'houefa-admin', 'houefa@poste-admin'));
  const AUTO_CFG = `# La configuration d'Ansible pour ce dossier.\n[defaults]\ninventory = hosts.ini\n# cinq machines à la fois\nforks = 5\n# une machine muette pendant 10 secondes est déclarée injoignable\ntimeout = 10\n`;
  const AUTO_SOCLE = `---
# Le socle commun : ce que chaque serveur doit avoir, quel que soit son rôle.
- name: Socle commun des serveurs
  hosts: serveurs
  vars:
    message: "Serveur géré par Ansible. Toute modification à la main sera écrasée."

  tasks:
    - name: Installer chrony et l'exporteur de mesures
      ansible.builtin.apt:
        name:
          - chrony
          - prometheus-node-exporter
        state: present

    - name: Écrire le message d'accueil
      ansible.builtin.copy:
        dest: /etc/motd
        content: |
          {{ inventory_hostname }} ({{ ansible_default_ipv4.address }})
          {{ message }}

    - name: Interdire la connexion SSH par mot de passe
      ansible.builtin.lineinfile:
        path: /etc/ssh/sshd_config
        regexp: '^#?PasswordAuthentication'
        line: PasswordAuthentication no
      notify: Relancer SSH

    - name: Vérifier que l'exporteur tourne
      ansible.builtin.service:
        name: prometheus-node-exporter
        state: started
        enabled: true

  handlers:
    - name: Relancer SSH
      ansible.builtin.service:
        name: ssh
        state: restarted
`;
  const AUTO_ETH2 = `{
  "ietf-interfaces:interface": [
    {
      "name": "eth2",
      "description": "Liaison vers l'agence de Natitingou",
      "enabled": true
    }
  ]
}
`;
  T.auto = { titre: 'Dix serveurs, un fichier', fn: () => {
    const SRV = [['allada', 'Allada'], ['come', 'Comè'], ['dassa', 'Dassa'], ['ouidah', 'Ouidah'], ['pobe', 'Pobè'], ['nikki', 'Nikki'], ['save', 'Savè'], ['kpomasse', 'Kpomassè'], ['aplahoue', 'Aplahoué']], grille = (k) => [340 + 105 * k, 470]; /* en rang sous le switch : les câbles descendent, les étiquettes sont dessous, rien ne se croise */
    const srv = (id, nom, x, y, ip, gw, zone) => pc(id, nom, x, y, ip, gw, { type: 'serveur', hostname: id, zone, services: ['ssh'], fichiers: { '/root/.ssh/authorized_keys': CLE_HOUEFA() + '\n' } });
    return { noeuds: [
      pc('houefa', 'Houéfa', 90, 100, '10.1.0.10/24', '10.1.0.1', { hostname: 'houefa', paquets: ['ansible'], clesSsh: [['/root/.ssh/id_ed25519', { g: 'houefa-admin', com: 'houefa@poste-admin' }]], fichiers: { '/root/infra/ansible.cfg': AUTO_CFG, '/root/infra/hosts.ini': "# Les serveurs que gère Houéfa.\n# Un nom par ligne ; ansible_host dit où le joindre.\n\n[siege]\nallada      ansible_host=10.1.10.11\ncome        ansible_host=10.1.10.12\ndassa       ansible_host=10.1.10.13\nouidah      ansible_host=10.1.10.14\npobe        ansible_host=10.1.10.15\nnikki       ansible_host=10.1.10.16\nsave        ansible_host=10.1.10.17\nkpomasse    ansible_host=10.1.10.18\naplahoue    ansible_host=10.1.10.19\n\n[nord]\nnatitingou  ansible_host=10.1.20.11\n\n[serveurs:children]\nsiege\nnord\n\n[serveurs:vars]\nansible_user=root\n", '/root/infra/socle.yml': AUTO_SOCLE, '/root/infra/api/eth2.json': AUTO_ETH2, '/etc/hosts': "127.0.0.1\tlocalhost\n127.0.1.1\thouefa\n\n10.1.0.1\tsota\n10.1.10.11\tallada\n10.1.10.12\tcome\n10.1.10.13\tdassa\n10.1.10.14\touidah\n10.1.10.15\tpobe\n10.1.10.16\tnikki\n10.1.10.17\tsave\n10.1.10.18\tkpomasse\n10.1.10.19\taplahoue\n10.1.20.11\tnatitingou\n" } }),
      rt('sota', 'Sota', 330, 100, { eth0: '10.1.0.1/24', eth1: '10.1.10.1/24', eth2: '10.1.20.1/24' }, [], { hostname: 'sota', services: ['restconf'], fichiers: { '/etc/restconf/utilisateurs': 'admin:sota-api-2026\n' } }),
      eq('switch', 'arzeke', 'Arzèkè', 760, 275, { ports: 10, zone: 'Salle des serveurs, Cotonou' }),
      ...SRV.map(([id, nom], k) => srv(id, nom, ...grille(k), `10.1.10.${11 + k}/24`, '10.1.10.1', 'Salle des serveurs, Cotonou')),
      srv('natitingou', 'Natitingou', 110, 330, '10.1.20.11/24', '10.1.20.1', 'Agence du nord')],
    liens: [['houefa', 'eth0', 'sota', 'eth0', { debit: 1000 }], ['sota', 'eth1', 'arzeke', 'p10', { debit: 10000 }], ...SRV.map(([id], k) => [id, 'eth0', 'arzeke', 'p' + (k + 1), { debit: 1000 }]), ['sota', 'eth2', 'natitingou', 'eth0', { lat: 6, type: 'fibre', debit: 100 }]],
    apres: sim => { /* Houéfa s'est déjà connectée une fois à chaque serveur : leurs clés sont dans known_hosts. La liaison du nord est éteinte. */
      const h = sim.noeuds.get('houefa'), kh = [...SRV.map(([id], k) => [id, `10.1.10.${11 + k}`]), ['natitingou', '10.1.20.11']].map(([id, ip]) => { const p = (sim.noeuds.get(id).fs.lire('/etc/ssh/ssh_host_ed25519_key.pub') || '').trim().split(/\s+/); return p.length > 1 ? `${ip} ${p[0]} ${p[1]}` : ''; }).filter(Boolean);
      h.fs.poser('/root/.ssh/known_hosts', kh.join('\n') + '\n'); sim.noeuds.get('sota').ifUp('eth2', false); } };
  } };
  /* Programmer le réseau : le club de code d'Akossiwa. Les scripts Python parlent à la pile TCP/IP du simulateur
     (shell/python*.js) : chaque send() devient des segments qu'on suit dans le Pas à pas. */
  const PY = { echoS: "# Un serveur d'écho : il renvoie à chaque client ce que le client lui envoie.\nimport socket\n\nHOTE = \"\"      # \"\" veut dire : toutes les adresses de cette machine\nPORT = 5000\n\nserveur = socket.socket(socket.AF_INET, socket.SOCK_STREAM)\nserveur.bind((HOTE, PORT))\nserveur.listen()\nprint(f\"Serveur d'écho en attente sur le port {PORT}\")\n\nwhile True:\n    conn, (ip, port) = serveur.accept()\n    print(f\"Connexion de {ip}, port {port}\")\n    with conn:\n        while True:\n            donnees = conn.recv(1024)\n            if not donnees:\n                break\n            print(f\"  reçu {len(donnees)} octets : {donnees!r}\")\n            conn.sendall(donnees)\n    print(\"  le client a raccroché\")\n", echoC: "# Le client : une connexion, un message, une réponse.\nimport socket\nimport sys\n\nserveur = sys.argv[1] if len(sys.argv) > 1 else \"127.0.0.1\"\nPORT = 5000\n\nmessage = input(\"Votre message : \")\nwith socket.create_connection((serveur, PORT), timeout=5) as s:\n    s.sendall(message.encode(\"utf-8\"))\n    reponse = s.recv(1024)\nprint(\"Le serveur renvoie :\", reponse.decode(\"utf-8\"))\n", chatS: "# Un salon de discussion : un seul programme, plusieurs clients à la fois, grâce à select().\nimport select\nimport socket\n\nPORT = 6000\n\nserveur = socket.socket(socket.AF_INET, socket.SOCK_STREAM)\nserveur.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)\nserveur.bind((\"\", PORT))\nserveur.listen()\nprint(f\"Salon ouvert sur le port {PORT}\")\n\nnoms = {}       # socket -> nom du participant (None tant qu'il ne s'est pas présenté)\nrestes = {}     # socket -> morceau de ligne pas encore terminé\n\n\ndef diffuser(texte, sauf=None):\n    for s in noms:\n        if s is not sauf and noms[s]:\n            s.sendall(texte.encode(\"utf-8\"))\n\n\nwhile True:\n    lisibles, _, _ = select.select([serveur, *noms], [], [])\n    for s in lisibles:\n        if s is serveur:\n            conn, (ip, port) = serveur.accept()\n            noms[conn] = None\n            restes[conn] = \"\"\n            print(f\"Nouvelle connexion : {ip}:{port}\")\n            continue\n        donnees = s.recv(1024)\n        if not donnees:\n            nom = noms.pop(s)\n            restes.pop(s)\n            s.close()\n            print(f\"{nom} est parti\")\n            diffuser(f\"* {nom} a quitté le salon\\n\")\n            continue\n        lignes = (restes[s] + donnees.decode(\"utf-8\")).split(\"\\n\")\n        restes[s] = lignes.pop()\n        for ligne in lignes:\n            if noms[s] is None:\n                noms[s] = ligne.strip() or \"anonyme\"\n                print(f\"{noms[s]} entre dans le salon\")\n                diffuser(f\"* {noms[s]} entre dans le salon\\n\", sauf=s)\n            else:\n                diffuser(f\"[{noms[s]}] {ligne}\\n\", sauf=s)\n", chatC: "# Le client du salon. Deux choses en même temps : écouter le salon et lire le clavier.\n# Un fil (thread) s'occupe du réseau, le programme principal du clavier.\nimport socket\nimport sys\nimport threading\n\nserveur = sys.argv[1] if len(sys.argv) > 1 else \"127.0.0.1\"\nnom = sys.argv[2] if len(sys.argv) > 2 else input(\"Votre nom : \")\n\ns = socket.create_connection((serveur, 6000))\ns.sendall(f\"{nom}\\n\".encode(\"utf-8\"))\nprint(f\"Connecté au salon de {serveur}. Tapez vos messages ; Ctrl+D pour partir.\")\n\n\ndef ecouter():\n    while True:\n        donnees = s.recv(1024)\n        if not donnees:\n            print(\"Le serveur a fermé le salon.\")\n            break\n        print(donnees.decode(\"utf-8\"), end=\"\")\n\n\nthreading.Thread(target=ecouter, daemon=True).start()\n\ntry:\n    while True:\n        s.sendall((input() + \"\\n\").encode(\"utf-8\"))\nexcept (EOFError, KeyboardInterrupt):\n    pass\ns.close()\n", dns: "# Une question DNS fabriquée octet par octet, envoyée en UDP, et la réponse décodée à la main.\nimport random\nimport socket\nimport struct\nimport sys\n\nnom = sys.argv[1] if len(sys.argv) > 1 else \"www.reseau.fr\"\nRESOLVEUR = (\"9.9.9.9\", 53)\n\n# L'en-tête : 6 nombres de 16 bits. 0x0100 = bit RD : « cherchez pour moi ».\nident = random.randint(0, 0xFFFF)\nentete = struct.pack(\"!HHHHHH\", ident, 0x0100, 1, 0, 0, 0)\n\n# La question : chaque morceau du nom précédé de sa longueur, un zéro pour finir,\n# puis le type (1 = A, une adresse IPv4) et la classe (1 = IN, Internet).\nquestion = b\"\"\nfor etiquette in nom.split(\".\"):\n    question += bytes([len(etiquette)]) + etiquette.encode(\"ascii\")\nquestion += b\"\\x00\" + struct.pack(\"!HH\", 1, 1)\n\nrequete = entete + question\nprint(f\"Requête de {len(requete)} octets : {requete.hex(' ')}\")\n\ns = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)\ns.settimeout(3)\ns.sendto(requete, RESOLVEUR)\nreponse, expediteur = s.recvfrom(512)\nprint(f\"Réponse de {expediteur[0]} : {len(reponse)} octets\")\n\nrid, drapeaux, nq, nrep, nauto, nadd = struct.unpack(\"!HHHHHH\", reponse[:12])\nprint(f\"Identifiant {rid:#06x} (le nôtre : {ident:#06x}), code retour {drapeaux & 0xF}, {nrep} réponse(s)\")\n\ni = 12 + len(question)              # la question revient telle quelle : on la saute\nfor _ in range(nrep):\n    if reponse[i] & 0xC0 == 0xC0:   # nom compressé : 2 octets qui renvoient plus haut\n        i += 2\n    else:\n        while reponse[i]:\n            i += reponse[i] + 1\n        i += 1\n    rtype, rclasse, ttl, longueur = struct.unpack(\"!HHIH\", reponse[i:i + 10])\n    i += 10\n    donnee = reponse[i:i + longueur]\n    i += longueur\n    if rtype == 1:\n        print(f\"  A      {socket.inet_ntoa(donnee)}   (à garder {ttl} s)\")\n    else:\n        print(f\"  type {rtype}, {longueur} octets\")\n", ip: "# Les 20 premiers octets d'un paquet capturé par tcpdump -x, décodés champ par champ.\nimport socket\nimport struct\n\nCAPTURE = \"4500 0054 3a1c 4000 4001 7f27 c0a8 000b c0a8 000a\"\n\noctets = bytes.fromhex(CAPTURE)\n(v_ihl, tos, longueur, ident, drapeaux_frag,\n ttl, proto, somme, src, dst) = struct.unpack(\"!BBHHHBBH4s4s\", octets)\n\nprint(f\"Version            {v_ihl >> 4}\")\nprint(f\"Longueur d'en-tête {(v_ihl & 0x0F) * 4} octets\")\nprint(f\"Longueur totale    {longueur} octets\")\nprint(f\"Identifiant        {ident:#06x}\")\nprint(f\"Ne pas fragmenter  {'oui' if drapeaux_frag & 0x4000 else 'non'}\")\nprint(f\"TTL                {ttl}\")\nprint(f\"Protocole          {proto} ({ {1: 'ICMP', 6: 'TCP', 17: 'UDP'}.get(proto, '?') })\")\nprint(f\"Somme de contrôle  {somme:#06x}\")\nprint(f\"Source             {socket.inet_ntoa(src)}\")\nprint(f\"Destination        {socket.inet_ntoa(dst)}\")\n\n# La somme de contrôle se vérifie en additionnant tout l'en-tête par mots de 16 bits.\ntotal = sum(struct.unpack(\"!10H\", octets))\nwhile total > 0xFFFF:\n    total = (total & 0xFFFF) + (total >> 16)\nprint(\"Somme vérifiée :\", \"correcte\" if total == 0xFFFF else \"fausse\")\n" };
  /* Le projet final : Kanvô, un atelier de tissage. Le siège de Cotonou est câblé mais pas configuré ;
     l'agence de Dassa-Zoumè est prête, son tunnel attend le siège. */
  const PME = { plan: "Kanv\u00f4 : plan du r\u00e9seau (valid\u00e9 par Y\u00e9lian, janvier 2026)\n\nSi\u00e8ge, Cotonou : un switch (Miss\u00e8bo), un routeur Debian (Zou), trois VLAN.\n\n  VLAN  Nom       IPv4            IPv6                   Passerelle (Zou)\n  10    bureaux   10.10.10.0/24   2001:db8:4b0:10::/64   10.10.10.1  2001:db8:4b0:10::1\n  20    serveurs  10.10.20.0/24   2001:db8:4b0:20::/64   10.10.20.1  2001:db8:4b0:20::1\n  30    invites   10.10.30.0/24   pas d'IPv6 pour l'instant   10.10.30.1\n\nPr\u00e9fixe IPv6 attribu\u00e9 par le fournisseur : 2001:db8:4b0::/48\n\nAdresses fixes\n  Zou      82.238.22.70/24 c\u00f4t\u00e9 Internet, passerelle 82.238.22.1\n  Sav\u00e8     10.10.20.10  et  2001:db8:4b0:20::10  (DNS interne, intranet)\n  M\u00e9krou   198.51.100.40 c\u00f4t\u00e9 Internet, 10.20.0.1 c\u00f4t\u00e9 agence\n\nAgence, Dassa-Zoum\u00e8 : 10.20.0.0/24, routeur M\u00e9krou.\nTunnel WireGuard Zou <-> M\u00e9krou : 10.99.0.0/24 (Zou .1, M\u00e9krou .2), UDP 51820.\n\nDHCP, sur Zou : bureaux de .100 \u00e0 .199, invit\u00e9s de .100 \u00e0 .250 (baux de 2 h).\nDNS : bureaux et agence -> Sav\u00e8 ; invit\u00e9s -> 9.9.9.9.\nDomaine interne : kanvo.internal\n\nPrises de Miss\u00e8bo\n  Fa0/1  Zou (trunk : VLAN 10, 20 et 30)\n  Fa0/2  Comlan, comptabilit\u00e9 (VLAN 10)\n  Fa0/3  Sav\u00e8 (VLAN 20)\n  Fa0/4  borne Wi-Fi des invit\u00e9s (VLAN 30)\n  Fa0/5 \u00e0 Fa0/8  libres\n\nR\u00e8gles de passage\n  bureaux, agence  -> partout\n  serveurs         -> Internet seulement (mises \u00e0 jour, DNS)\n  invit\u00e9s          -> Internet seulement\n  Zou lui-m\u00eame     : SSH depuis les bureaux et l'agence, rien depuis Internet\n                     sauf WireGuard\n", sonde: "# La sonde de Kanv\u00f4 : chaque service essentiel r\u00e9pond-il ? Une ligne par service.\n# \u00c0 lancer \u00e0 la main, ou toutes les cinq minutes par un minuteur systemd.\n# Le code de sortie est le nombre de services en panne : 0 veut dire \u00ab tout va bien \u00bb.\nimport socket\nimport struct\nimport sys\nimport time\n\n\ndef question_dns(nom):\n    q = struct.pack(\"!HHHHHH\", 0x4B0, 0x0100, 1, 0, 0, 0)\n    for morceau in nom.split(\".\"):\n        q += bytes([len(morceau)]) + morceau.encode(\"ascii\")\n    return q + b\"\\x00\" + struct.pack(\"!HH\", 1, 1)\n\n\ndef dns(ip, nom):\n    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:\n        s.settimeout(2)\n        s.sendto(question_dns(nom), (ip, 53))\n        reponse, _ = s.recvfrom(512)\n    code = reponse[3] & 0x0F\n    if code != 0:\n        raise OSError(f\"le serveur r\u00e9pond, mais avec le code {code}\")\n\n\ndef tcp(ip, port):\n    with socket.create_connection((ip, port), timeout=2):\n        pass\n\n\nVERIFS = [\n    (\"DNS interne (Sav\u00e8)\", lambda: dns(\"10.10.20.10\", \"intranet.kanvo.internal\")),\n    (\"Intranet en HTTPS (Sav\u00e8)\", lambda: tcp(\"10.10.20.10\", 443)),\n    (\"Agence, par le tunnel\", lambda: tcp(\"10.20.0.1\", 22)),\n    (\"Internet (r\u00e9solveur public)\", lambda: dns(\"9.9.9.9\", \"www.reseau.fr\")),\n]\n\nprint(time.strftime(\"%Y-%m-%d %H:%M:%S\"), \" sonde de\", socket.gethostname())\npannes = 0\nfor nom, verifier in VERIFS:\n    debut = time.monotonic()\n    try:\n        verifier()\n        duree = (time.monotonic() - debut) * 1000\n        print(f\"  OK   {nom:<30} {duree:5.0f} ms\")\n    except TimeoutError:\n        pannes += 1\n        print(f\"  KO   {nom:<30} pas de r\u00e9ponse\")\n    except OSError as e:\n        pannes += 1\n        print(f\"  KO   {nom:<30} {e.strerror or e}\")\nprint(f\"{len(VERIFS) - pannes} sur {len(VERIFS)} en \u00e9tat de marche.\")\nsys.exit(pannes)\n", intranet: "<!DOCTYPE html>\n<html lang=\"fr\">\n<head><meta charset=\"utf-8\"><title>Intranet de Kanv\u00f4</title></head>\n<body>\n<h1>Intranet de Kanv\u00f4</h1>\n<p>Commandes de pagnes en cours, planning de l'atelier, stock de fils.</p>\n<p>R\u00e9serv\u00e9 au personnel du si\u00e8ge et de l'agence de Dassa-Zoum\u00e8.</p>\n</body>\n</html>\n" };
  T.pme = { titre: 'Kanvô : le réseau d\'une PME', fn: () => {
    const i = internet(0, { public: true }), co = i.noeuds.find(n => n.id === 'coeur'), K = RX.wg, zk = K.genkey('zou|kanvo'), mk = K.genkey('mekrou|kanvo');
    co.ifs.eth6 = { ip: '198.51.100.254/24' }; co.routes = co.routes.filter(r => r[0] !== '198.51.100.0/24');
    const siege = 'Siège, Cotonou', agence = 'Agence, Dassa-Zoumè';
    return { noeuds: [
      pc('comlan', 'Comlan', 60, 110, null, null, { dhcp: true, hostname: 'comlan', utilisateur: 'comlan', zone: siege }),
      pc('save', 'Savè', 60, 260, ['10.10.20.10/24', '2001:db8:4b0:20::10/64'], null, { type: 'serveur', hostname: 'save', zone: siege, dns: ['9.9.9.9'], routes: [['default', '10.10.20.1'], ['default', '2001:db8:4b0:20::1']], services: ['ssh'], fichiers: { '/var/www/intranet/index.html': PME.intranet } }),
      pc('invite', 'Invité', 60, 410, null, null, { dhcp: true, hostname: 'telephone-invite', zone: siege }),
      eq('switch', 'missebo', 'Missèbo', 185, 260, { ports: 8, zone: siege }),
      pc('zou', 'Zou', 300, 260, null, null, { type: 'routeur', hostname: 'zou', zone: siege, ifs: { eth0: {}, eth1: { ip: '82.238.22.70/24' } }, routes: [['default', '82.238.22.1']], dns: ['82.238.0.53'], services: ['ssh'], paquets: ['wireguard-tools', 'nftables'],
        fichiers: { '/root/plan.txt': PME.plan, '/root/sonde.py': PME.sonde, '/etc/wireguard/privatekey': zk + '\n', '/etc/wireguard/publickey': K.pubkey(zk) + '\n', '/etc/wireguard/mekrou.pub': K.pubkey(mk) + '\n' } }),
      ...i.noeuds,
      rt('mekrou', 'Mékrou', 875, 95, { eth0: '10.20.0.1/24', eth1: '198.51.100.40/24' }, [['default', '198.51.100.254']], { hostname: 'mekrou', zone: agence, dns: ['9.9.9.9'], services: ['ssh'], paquets: ['wireguard-tools'], pare: [['iptables', '-t', 'nat', '-A', 'POSTROUTING', '-o', 'eth1', '-j', 'MASQUERADE']],
        fichiers: { '/etc/wireguard/wg0.conf': `[Interface]\n# Mékrou, l'agence de Dassa-Zoumè\nAddress = 10.99.0.2/24\nPrivateKey = ${mk}\n\n[Peer]\n# Zou, le siège de Cotonou\nPublicKey = ${K.pubkey(zk)}\nEndpoint = 82.238.22.70:51820\nAllowedIPs = 10.99.0.0/24, 10.10.0.0/16\nPersistentKeepalive = 25\n` } }),
      pc('senan', 'Sènan', 1005, 95, '10.20.0.10/24', '10.20.0.1', { hostname: 'senan', utilisateur: 'senan', zone: agence, dns: ['10.10.20.10'] })],
    liens: [['zou', 'eth0', 'missebo', 'p1', { debit: 1000, lat: 0.2 }], ['comlan', 'eth0', 'missebo', 'p2', { debit: 1000, lat: 0.1 }], ['save', 'eth0', 'missebo', 'p3', { debit: 1000, lat: 0.1 }], ['invite', 'eth0', 'missebo', 'p4', { type: 'wifi', lat: 1.5, debit: 300 }], ['zou', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 500 }], ...i.liens, ['coeur', 'eth6', 'mekrou', 'eth1', { lat: 6, type: 'fibre', debit: 100 }], ['mekrou', 'eth0', 'senan', 'eth0', { debit: 1000, lat: 0.1 }]],
    apres: sim => { RX.executer(sim, 'mekrou', 'wg-quick up wg0'); } };
  } };
  T.prog = { titre: 'Le club de code', fn: () => {
    const i = internet(0, { public: true }), d = u => `/home/${u}/reseau/`;
    const eleve = (id, nom, y, ip, F) => pc(id, nom, 70, y, ip, '192.168.0.254', { hostname: id, utilisateur: id, dns: ['9.9.9.9'], zone: 'Atelier du club', fichiers: Object.fromEntries(F.map(([n, t]) => [d(id) + n, t])) });
    return { noeuds: [
      eleve('akossiwa', 'Akossiwa', 110, '192.168.0.10/24', [['LISEZMOI', "Les programmes du club de code.\n\n  echo_serveur.py   un serveur d'écho TCP (port 5000)\n  echo_client.py    son client\n  chat_serveur.py   un salon de discussion (port 6000)\n  chat_client.py    son client\n  dns_a_la_main.py  une question DNS fabriquée à la main\n  entete_ip.py      un en-tête IPv4 décodé champ par champ\n"], ['echo_serveur.py', PY.echoS], ['echo_client.py', PY.echoC], ['chat_serveur.py', PY.chatS], ['chat_client.py', PY.chatC], ['dns_a_la_main.py', PY.dns], ['entete_ip.py', PY.ip]]),
      eleve('sedjro', 'Sèdjro', 260, '192.168.0.11/24', [['echo_client.py', PY.echoC], ['chat_client.py', PY.chatC]]),
      eleve('mariam', 'Mariam', 410, '192.168.0.12/24', [['chat_client.py', PY.chatC], ['dns_a_la_main.py', PY.dns]]),
      eq('switch', 'ouando', 'Ouando', 175, 260, { ports: 5, zone: 'Atelier du club' }), box(270, 260), ...i.noeuds],
    liens: [['akossiwa', 'eth0', 'ouando', 'p1', { debit: 1000 }], ['sedjro', 'eth0', 'ouando', 'p2', { debit: 1000 }], ['mariam', 'eth0', 'ouando', 'p3', { type: 'wifi', lat: 1.5, debit: 300 }], ['box', 'eth0', 'ouando', 'p5', { lat: 0.05, debit: 1000 }], ['box', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 1000 }], ...i.liens] };
  } };
  T.conteneurs = { titre: 'Des conteneurs sur Bohicon', fn: () => { const i = internet(160, { public: true }); return { noeuds: [pc('dossou', 'Dossou', 70, 110, null, null, { dhcp: true, hostname: 'dossou', utilisateur: 'dossou' }), pc('bohicon', 'Bohicon', 230, 330, '192.168.0.20/24', '192.168.0.254', { type: 'serveur', hostname: 'bohicon', dns: ['192.168.0.254'], docker: true, services: ['ssh'] }), box(450, 260), ...i.noeuds, eq('switch', 'swbox', 'Prises', 330, 260, { ports: 5, interne: true })], liens: [['dossou', 'eth0', 'swbox', 'p1', { type: 'wifi', lat: 1.5, debit: 300 }], ['bohicon', 'eth0', 'swbox', 'p2', { debit: 1000 }], ['box', 'eth0', 'swbox', 'p5', { lat: 0.05, debit: 1000 }], ['box', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 1000 }], ...i.liens] }; } };
  T.calebasse = { titre: 'Un intrus à la Calebasse', fn: (o = {}) => {
    const i = internet(0, { public: true });
    const so = rt('sota', 'Sota', 300, 260, { eth0: '10.20.0.1/24', eth1: '82.238.22.61/24' }, [['default', '82.238.22.1']], { type: 'routeur', hostname: 'sota', dns: ['82.238.0.53'], services: ['dnsmasq'], fichiers: { '/etc/dnsmasq.conf': '# Sota distribue les adresses de la Calebasse et relaie le DNS\ninterface=eth0\ndomain=calebasse\ndhcp-range=10.20.0.100,10.20.0.149,12h\ndhcp-option=3,10.20.0.1\nserver=82.238.0.53\n' }, pare: [['iptables', '-t', 'nat', '-A', 'POSTROUTING', '-o', 'eth1', '-j', 'MASQUERADE']] });
    const db = pc('dogbo', 'Dogbo', 70, 270, '10.20.0.10/24', '10.20.0.1', { type: 'serveur', hostname: 'dogbo', dns: ['10.20.0.1'], services: ['ssh', 'apache2'], nftables: NFT_DOGBO });
    const se = pc('sena', 'Sèna', 70, 110, null, null, { dhcp: true, hostname: 'sena', utilisateur: 'sena', paquets: ['mtr'] });
    const ic = pc('inconnu', 'Inconnu', 110, 440, null, null, { hostname: 'pc-7q2m', dns: ['10.20.0.1'], ifs: { eth0: { ip: '10.20.0.66/24', mac: 'ee:3c:91:5b:07:d2' } }, routes: [['default', '10.20.0.1']], services: ['dnsmasq', 'intrus'], intrus: { cible: '10.20.0.10', usurpe: '10.20.0.10' },
      fichiers: { '/etc/dnsmasq.conf': 'interface=eth0\ndhcp-range=10.20.0.150,10.20.0.199,1h\ndhcp-option=3,10.20.0.66\ndhcp-option=6,10.20.0.66\nserver=10.20.0.1\n' } });
    /* variante « borne » : pas d'intrus, mais une borne Wi-Fi de maison branchée par un membre, avec son propre serveur DHCP */
    const bo = pc('borne', 'Borne Wi-Fi', 110, 440, null, null, { hostname: 'borne', icone: 'box', ifs: { eth0: { ip: '192.168.0.1/24', mac: 'b8:27:61:4a:0c:93' } }, services: ['dnsmasq'], fichiers: { '/etc/dnsmasq.conf': 'interface=eth0\ndhcp-range=192.168.0.100,192.168.0.199,12h\n' } }), x = o.borne ? bo : ic;
    if (o.projet) { /* le projet du niveau 5 : plus d'intrus, mais un routeur installé à la va-vite, et une machine de contrôle sur Internet */
      so.services = ['dnsmasq', 'ssh']; so.fichiers['/etc/dnsmasq.conf'] = '# Sota distribue les adresses de la Calebasse et relaie le DNS\n# (installé en 2023 en suivant un tutoriel ; « ça marche, on n\'y touche plus »)\ndomain=calebasse\ndhcp-range=10.20.0.100,10.20.0.149,12h\ndhcp-option=3,10.20.0.1\nserver=82.238.0.53\n';
      const co = i.noeuds.find(n => n.id === 'coeur'); co.ifs.eth6 = { ip: '198.51.100.254/24' }; co.routes = co.routes.filter(r => r[0] !== '198.51.100.0/24');
      return { noeuds: [se, db, eq('switch', 'gbe', 'Gbégamey', 190, 270, { ports: 8 }), so, ...i.noeuds, pc('dehors', 'Vu d\'Internet', 1010, 70, '198.51.100.23/24', '198.51.100.254', { type: 'pc', hostname: 'controle', zone: 'Quelque part sur Internet', dns: ['9.9.9.9'] })],
        liens: [['sota', 'eth0', 'gbe', 'p1', { debit: 1000, lat: 0.8 }], ['dogbo', 'eth0', 'gbe', 'p2', { debit: 1000, lat: 0.3 }], ['sena', 'eth0', 'gbe', 'p3', { debit: 1000, lat: 0.1 }], ['sota', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 100 }], ...i.liens, ['coeur', 'eth6', 'dehors', 'eth0', { lat: 30, type: 'fibre', debit: 1000 }]] };
    }
    return { noeuds: [se, db, x, eq('switch', 'gbe', 'Gbégamey', 190, 270, { ports: 8 }), so, ...i.noeuds],
      liens: [['sota', 'eth0', 'gbe', 'p1', { debit: 1000, lat: 0.8 }], ['dogbo', 'eth0', 'gbe', 'p2', { debit: 1000, lat: 0.3 }], ['sena', 'eth0', 'gbe', 'p3', { debit: 1000, lat: 0.1 }], [x.id, 'eth0', 'gbe', 'p7', { debit: 1000, lat: 0.05 }], ['sota', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 100 }], ...i.liens] };
  } };
  T.dnssec = { titre: 'Le Wi-Fi du maquis', fn: () => { const i = internet(0, { valide: true, public: true }), b = box(270, 260); b.fichiers['/etc/dnsmasq.conf'] += 'proxy-dnssec\n'; return { noeuds: [pc('sena', 'Sèna', 70, 160, null, null, { dhcp: true }), pc('afi', 'Afi', 70, 380, null, null, { dhcp: true }), b, ...i.noeuds, eq('switch', 'swbox', 'Prises', 168, 260, { ports: 5, interne: true })], liens: [['sena', 'eth0', 'swbox', 'p1', { type: 'wifi', lat: 1.5, debit: 300 }], ['afi', 'eth0', 'swbox', 'p2', { type: 'wifi', lat: 1.5, debit: 300 }], ['box', 'eth0', 'swbox', 'p5', { lat: 0.05, debit: 1000 }], ['box', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre', debit: 1000 }], ...i.liens] }; } };
  T.nat = { titre: 'Deux box face à face', fn: () => ({ noeuds: [pc('pc1', 'PC1', 110, 160, '192.168.0.1/24', '192.168.0.254'), pc('web', 'Serveur Web', 110, 400, '192.168.0.80/24', '192.168.0.254', { type: 'serveur', services: ['apache2', 'ssh'] }), eq('switch', 'sw', 'Switch', 270, 270, { ports: 5 }), { id: 'box', nom: 'Box', type: 'box', hostname: 'box', routeur: true, x: 440, y: 270, ifs: { eth0: { ip: '192.168.0.254/24' }, eth1: { ip: '82.238.22.47/24' } }, routes: [['default', '82.238.22.1']] }, rt('fai', 'Internet', 620, 270, { eth0: '82.238.22.1/24', eth1: '217.70.184.1/24' }), pc('visiteur', 'Visiteur', 850, 160, '217.70.184.38/24', '217.70.184.1', { type: 'pc', hostname: 'visiteur', services: ['apache2', 'ssh'] })], liens: [['pc1', 'eth0', 'sw', 'p1'], ['web', 'eth0', 'sw', 'p2'], ['box', 'eth0', 'sw', 'p5'], ['box', 'eth1', 'fai', 'eth0', { lat: 4, type: 'fibre' }], ['fai', 'eth1', 'visiteur', 'eth0', { lat: 4, type: 'fibre' }]] }) };
  /* Double NAT : la box n'a qu'une adresse partagée (100.64.0.0/10, RFC 6598) ; l'opérateur traduit une seconde fois. IPv6, lui, va de bout en bout. */
  T.cgnat = { titre: 'Derrière le CGNAT de l\'opérateur', fn: () => { const d = (v4, v6) => ({ routes: [['default', v4], ['default', v6]] }); return { noeuds: [pc('pc1', 'PC1', 90, 150, ['192.168.0.1/24', '2001:db8:cafe::1/64'], null, d('192.168.0.254', '2001:db8:cafe::fe')), pc('web', 'Serveur Web', 90, 390, ['192.168.0.80/24', '2001:db8:cafe::80/64'], null, Object.assign({ type: 'serveur', services: ['apache2', 'ssh'] }, d('192.168.0.254', '2001:db8:cafe::fe'))), eq('switch', 'sw', 'Switch', 220, 270, { ports: 5 }),
    { id: 'box', nom: 'Box', type: 'box', hostname: 'box', routeur: true, x: 350, y: 270, ifs: { eth0: { ip: ['192.168.0.254/24', '2001:db8:cafe::fe/64'] }, eth1: { ip: ['100.64.0.47/24', '2001:db8:22::47/64'] } }, routes: [['default', '100.64.0.1'], ['default', '2001:db8:22::1']], pare: [['iptables', '-t', 'nat', '-A', 'POSTROUTING', '-o', 'eth1', '-j', 'MASQUERADE']] },
    eq('switch', 'swop', 'Réseau opérateur', 480, 270, { ports: 5 }), pc('voisin', 'Voisin', 480, 440, ['100.64.0.52/24', '2001:db8:22::52/64'], null, Object.assign(d('100.64.0.1', '2001:db8:22::1'), { hostname: 'voisin' })),
    rt('cgn', 'CGNAT', 620, 270, { eth0: ['100.64.0.1/24', '2001:db8:22::1/64'], eth1: ['82.238.22.47/24', '2001:db8:ff::2/64'] }, [['default', '82.238.22.1'], ['default', '2001:db8:ff::1'], ['2001:db8:cafe::/64', '2001:db8:22::47']], { pare: [['iptables', '-t', 'nat', '-A', 'POSTROUTING', '-o', 'eth1', '-j', 'SNAT', '--to-source', '82.238.22.47']] }),
    rt('fai', 'Internet', 760, 270, { eth0: ['82.238.22.1/24', '2001:db8:ff::1/64'], eth1: ['217.70.184.1/24', '2001:db8:70::1/64'] }, [['2001:db8:22::/64', '2001:db8:ff::2'], ['2001:db8:cafe::/64', '2001:db8:ff::2']]),
    pc('visiteur', 'Visiteur', 890, 160, ['217.70.184.38/24', '2001:db8:70::38/64'], null, Object.assign({ services: ['apache2', 'ssh'] }, d('217.70.184.1', '2001:db8:70::1')))],
    liens: [['pc1', 'eth0', 'sw', 'p1'], ['web', 'eth0', 'sw', 'p2'], ['box', 'eth0', 'sw', 'p5'], ['box', 'eth1', 'swop', 'p1', { lat: 3, type: 'fibre' }], ['voisin', 'eth0', 'swop', 'p2', { lat: 3, type: 'fibre' }], ['cgn', 'eth0', 'swop', 'p5', { lat: 1, type: 'fibre' }], ['cgn', 'eth1', 'fai', 'eth0', { lat: 2, type: 'fibre' }], ['fai', 'eth1', 'visiteur', 'eth0', { lat: 4, type: 'fibre' }]] }; } };
  const CONF_DHCP_A = 'default-lease-time 600;\nmax-lease-time 7200;\nauthoritative;\n\n# Le réseau du serveur\nsubnet 192.168.0.0 netmask 255.255.255.0 {\n  range 192.168.0.100 192.168.0.200;\n  option routers 192.168.0.254;\n  option domain-name-servers 192.168.0.1;\n}\n';
  T.dhcp = { titre: 'Un réseau sans adresses', fn: (o = {}) => o.relais ? ({ noeuds: [pc('serveur', 'Serveur', 300, 90, '192.168.0.1/24', '192.168.0.254', { type: 'serveur', hostname: 'serveur', services: ['isc-dhcp-server'], fichiers: { '/etc/dhcp/dhcpd.conf': CONF_DHCP_A } }), pc('pc1', 'PC1', 120, 430, null), pc('pc3', 'PC3 Windows', 330, 460, null, null, { os: 'windows' }), eq('switch', 'sw', 'Switch', 300, 280, { ports: 6 }), rt('r1', 'Routeur', 500, 280, { eth0: '192.168.0.254/24', eth1: '192.168.1.254/24' }, [], { hostname: 'routeur' }), eq('switch', 'sw2', 'Switch', 700, 280, { ports: 6 }), pc('pc2', 'PC2', 680, 460, null), pc('pc4', 'PC4', 880, 430, null)], liens: [['serveur', 'eth0', 'sw', 'p1'], ['pc1', 'eth0', 'sw', 'p2'], ['pc3', 'eth0', 'sw', 'p3'], ['r1', 'eth0', 'sw', 'p6'], ['r1', 'eth1', 'sw2', 'p6'], ['pc2', 'eth0', 'sw2', 'p1'], ['pc4', 'eth0', 'sw2', 'p2']] })
    : ({ noeuds: [pc('serveur', 'Serveur', 500, 100, '192.168.0.1/24', null, { type: 'serveur' }), pc('pc1', 'PC1', 180, 430, null), pc('pc2', 'PC2', 500, 470, null), pc('pc3', 'PC3 Windows', 820, 430, null, null, { os: 'windows' }), eq('switch', 'sw', 'Switch', 500, 280, { ports: 6 })], liens: [['serveur', 'eth0', 'sw', 'p1'], ['pc1', 'eth0', 'sw', 'p2'], ['pc2', 'eth0', 'sw', 'p3'], ['pc3', 'eth0', 'sw', 'p4']] }) };
  T.dns = { titre: 'Monter le DNS de reseau.fr', fn: () => ({ noeuds: [pc('ns1', 'ns1', 250, 120, '192.168.0.1/24', null, { type: 'serveur', dns: ['192.168.0.1'] }), pc('ns2', 'ns2', 750, 120, '192.168.0.2/24', null, { type: 'serveur', dns: ['192.168.0.2'] }), pc('www', 'www', 800, 430, '192.168.0.6/24', null, { type: 'serveur', services: ['apache2'] }), pc('client', 'Client', 200, 430, '192.168.0.10/24', null, { hostname: 'client', dns: ['192.168.0.1'] }), eq('switch', 'sw', 'Switch', 500, 280, { ports: 6 })], liens: [['ns1', 'eth0', 'sw', 'p1'], ['ns2', 'eth0', 'sw', 'p2'], ['www', 'eth0', 'sw', 'p3'], ['client', 'eth0', 'sw', 'p4']] }) };
  T.web = { titre: 'Monter un serveur Web', fn: () => ({ noeuds: [pc('client', 'Client', 200, 250, '192.168.0.10/24', null, { hostname: 'client' }), pc('serveur', 'Serveur', 800, 250, '192.168.0.80/24', null, { type: 'serveur', hostname: 'serveur', services: ['marche'], fichiers: RX.MARCHE }), eq('switch', 'sw', 'Switch', 500, 250, { ports: 4 })], liens: [['client', 'eth0', 'sw', 'p1'], ['serveur', 'eth0', 'sw', 'p2']] }) };
  T.ipv6 = { titre: 'Un réseau IPv6', fn: () => ({ noeuds: [pc('pc1', 'PC1', 150, 130, null), pc('pc2', 'PC2', 150, 420, null), eq('switch', 'sw', 'Switch', 360, 270, { ports: 5 }), { id: 'r1', nom: 'Routeur', hostname: 'routeur', type: 'routeur', routeur: true, x: 590, y: 270, ifs: { eth0: { ip: '2001:db8:1::1/64' }, eth1: { ip: '2001:db8:2::1/64' } }, ra: { eth0: '2001:db8:1::/64' } }, pc('srv', 'Serveur', 850, 270, '2001:db8:2::80/64', '2001:db8:2::1', { type: 'serveur', hostname: 'serveur', services: ['apache2'] })], liens: [['pc1', 'eth0', 'sw', 'p1'], ['pc2', 'eth0', 'sw', 'p2'], ['r1', 'eth0', 'sw', 'p3'], ['r1', 'eth1', 'srv', 'eth0', { lat: 2 }]] }) };
  /* Un appartement en Wi-Fi : la box (borne intégrée, 2,4 et 5 GHz), une borne mesh dans le salon, et les réseaux des voisins (sim.ondes). */
  const MDP = 'akassa-2026', BOX5 = 'b8:27:eb:5e:6a:01', BOX24 = 'b8:27:eb:5e:6a:00', MESH = 'b8:27:eb:5e:6a:11';
  const ONDES = () => [
    { ssid: 'Sô', bssid: BOX5, ap: 'box', canal: 36, freq: 5180, centre: 5210, largeur: 80, norme: 'ax', debit: 1201, signal: -47, sec: 'WPA3', mdp: MDP },
    { ssid: 'Sô', bssid: BOX24, ap: 'box', canal: 6, freq: 2437, largeur: 20, norme: 'ax', debit: 229, signal: -40, sec: 'WPA2 WPA3', mdp: MDP },
    { ssid: 'Sô', bssid: MESH, ap: 'nokoue', canal: 100, freq: 5500, centre: 5530, largeur: 80, norme: 'ax', debit: 1201, signal: -71, sec: 'WPA3', mdp: MDP },
    { ssid: 'Box-7F21', bssid: '3c:90:66:12:7f:21', canal: 6, freq: 2437, largeur: 20, norme: 'n', debit: 130, signal: -62, sec: 'WPA2' },
    { ssid: 'DIRECT-7A-Imprimante', bssid: '86:2a:fd:00:7a:10', canal: 6, freq: 2437, largeur: 20, norme: 'n', debit: 72, signal: -58, sec: 'WPA2' },
    { ssid: 'Appart-3B', bssid: 'a4:3e:51:08:c3:3b', canal: 1, freq: 2412, largeur: 40, norme: 'n', debit: 270, signal: -70, sec: 'WPA2' },
    { ssid: 'Famille-Houngbo', bssid: 'f0:9f:c2:44:10:9a', canal: 36, freq: 5180, largeur: 80, norme: 'ac', debit: 866, signal: -68, sec: 'WPA2' },
    { ssid: 'Voisin-6E', bssid: '60:22:32:aa:6e:01', canal: 37, freq: 6135, largeur: 160, norme: 'be', debit: 2882, signal: -74, sec: 'WPA3' },
    { ssid: 'Cafe-du-coin', bssid: '00:1d:7e:52:aa:01', canal: 11, freq: 2462, largeur: 20, norme: 'n', debit: 65, signal: -79, sec: '--' },
    { ssid: '', bssid: '60:22:32:aa:6e:02', canal: 149, freq: 5745, largeur: 80, norme: 'ax', debit: 1201, signal: -81, sec: 'WPA2' }];
  const sf = (id, nom, x, y, bssid, o = {}) => Object.assign({ id, nom, type: 'pc', x, y, ifs: { wlan0: {} }, routes: [], wifi: { bssid, signaux: o.signaux } }, o);
  T.coloc = { titre: 'La colocation', fn: () => ({ ondes: ONDES(), noeuds: [
    pc('kossi', 'Kossi', 120, 170, null, null, { dhcp: true }), pc('yao', 'Yao', 120, 430, '192.168.0.20/24', '192.168.0.254'),
    pc('cam', 'Caméra', 420, 500, null, null, { hostname: 'camera', dhcp: true, ifs: { eth0: { mac: 'a6:3f:1c:52:9e:07' } } }),
    sf('afiavi', 'Afiavi', 880, 420, BOX5), eq('switch', 'ganhi', 'Ganhi', 360, 300, { ports: 6 }),
    box(760, 170), eq('switch', 'swbox', 'Prises', 620, 170, { ports: 6, interne: true })],
    liens: [['kossi', 'eth0', 'ganhi', 'p1'], ['yao', 'eth0', 'ganhi', 'p2', { coupe: true }], ['cam', 'eth0', 'ganhi', 'p3'], ['ganhi', 'p6', 'swbox', 'p2', { debit: 1000 }], ['afiavi', 'wlan0', 'swbox', 'p1', { type: 'wifi', lat: 2, debit: 1200, coupe: true }], ['box', 'eth0', 'swbox', 'p5', { lat: 0.1, debit: 1000 }]] }) };
  T.wifi = { titre: 'Un appartement en Wi-Fi', fn: () => ({ ondes: ONDES(), noeuds: [
    sf('sena', 'Sèna', 110, 110, BOX5, { dhcp: 'wlan0' }),
    sf('codjo', 'Codjo', 840, 110, MESH, { signaux: { [BOX5]: -79, [BOX24]: -66, [MESH]: -44, '3c:90:66:12:7f:21': -71, '86:2a:fd:00:7a:10': -75, 'a4:3e:51:08:c3:3b': -60, 'f0:9f:c2:44:10:9a': -83, '60:22:32:aa:6e:01': -65, '00:1d:7e:52:aa:01': -70, '60:22:32:aa:6e:02': -77 } }),
    pc('afi', 'Afi', 110, 430, null, null, { dhcp: true, icone: 'tele' }), box(390, 270), eq('switch', 'swbox', 'Prises', 250, 270, { ports: 6, interne: true }), eq('switch', 'nokoue', 'Nokoué', 640, 150, { ports: 4 })],
    liens: [['sena', 'wlan0', 'swbox', 'p1', { type: 'wifi', lat: 2, debit: 1200 }], ['afi', 'eth0', 'swbox', 'p2', { debit: 1000 }], ['nokoue', 'p1', 'swbox', 'p3', { type: 'wifi', lat: 1.5, debit: 2400, courbe: -40 }], ['codjo', 'wlan0', 'nokoue', 'p2', { type: 'wifi', lat: 2, debit: 1200, coupe: true }], ['box', 'eth0', 'swbox', 'p5', { lat: 0.1, debit: 1000 }]] }) };
  T.vide = { titre: 'Laboratoire vide', fn: () => ({ noeuds: [], liens: [] }) };

  /* Ce qui écoute sur un Windows 11 tout juste installé */
  RX.ECOUTES_WIN = [[135, 'svchost', 1076], [445, 'System', 4], [5040, 'svchost', 5612], [49664, 'lsass', 812], [49665, 'wininit', 640], [49666, 'svchost', 1544], [49667, 'svchost', 1832], [49668, 'spoolsv', 2716]];
  RX.poserNoeud = function (sim, n) {
    let h; if (n.type === 'hub') h = new RX.Hub(sim, n); else if (n.type === 'switch') h = new RX.Switch(sim, n); else { h = new RX.Hote(sim, n); h.x = n.x; h.y = n.y; if (n.ra) h.ra = n.ra; if (n.os === 'windows') for (const [p, prog, pid] of RX.ECOUTES_WIN) h.tcpEcouter(p, prog, null, { pid }); for (const r of n.pare || []) { RX.cmd.iptables({ a: r, h, err: s => { throw new Error(s); }, ln() { }, out() { } }); } if (n.nftables && RX.nftCharger) { h.fs.poser('/etc/nftables.conf', n.nftables); (h.actives || (h.actives = new Set())).add('nftables'); const r = RX.nftCharger(h, n.nftables); if (r.err) throw new Error(r.err); } if (n.docker && RX.docker) { h.installes.add('docker.io'); RX.docker.installer(h); } if (n.frr || n.ospf) { h.def = n; h.installes.add('frr'); RX.PAQUETS.frr(h); } if (n.ospf && RX.OSPF) h.ospf = new RX.OSPF(h, n.ospf); } h.x = n.x; h.y = n.y; h.zone = n.zone; h.icone = n.icone; h.interne = n.interne; h.def = n; return h;
  };
  RX.construire = function (def, o = {}) {
    if (typeof def === 'string') { if (!T[def]) throw new Error('réseau inconnu : ' + def); def = nommer(def, T[def].fn(o)); } const sim = new RX.Sim(o); if (def.ondes) sim.ondes = def.ondes; for (const n of def.noeuds) RX.poserNoeud(sim, n); for (const [a, ia, b, ib, x] of def.liens) { const l = sim.relier(a, ia, b, ib, x); if (x && x.courbe) l.courbe = x.courbe; if (x && x.coupe) { l.up = false; sim.recalculer(); } } if (def.apres) def.apres(sim);
    /* Les machines marquées dhcp ont déjà reçu leur adresse quand on arrive. */
    for (const n of def.noeuds) if (n.dhcp) { const h = sim.noeuds.get(n.id), d = typeof n.dhcp === 'string' ? n.dhcp : 'eth0'; h.lancer('dhclient', () => RX.dhclient(h, d, {})).dhcpDev = d; sim.courir(20000, () => !!h.ipDe(d)); } for (const h of sim.noeuds.values()) if (h.ospf) h.ospf.demarrer(); sim.courir(5000); const T0 = sim.now; for (const h of sim.noeuds.values()) if (h.ospf) h.ospf.decaler(T0); if (def.noeuds.some(n => n.dhcp)) for (const h of sim.noeuds.values()) { if (h.voisins) h.voisins.clear(); if (h.cam) h.cam.clear(); } sim.journal = []; /* ce que les noyaux ont noté pendant la mise en route a eu lieu juste avant votre arrivée */ for (const h of sim.noeuds.values()) for (const e of h.noyau || []) if (e && typeof e === 'object') e.t -= T0; /* un tunnel monté pendant la mise en route garde des heures cohérentes */ for (const h of sim.noeuds.values()) if (h.ifs) for (const f of h.ifs.values()) if (f.wg) for (const q of f.wg.peers) { if (q.init) q.init.t -= T0; if (q.session) q.session.t -= T0; if (typeof q.hs === 'number') q.hs -= T0; } sim.now = 0; for (const l of sim.liens.values()) if (l.libre) l.libre = { a: 0, b: 0 }; for (const h of sim.noeuds.values()) if (h.bail) for (const k in h.bail) h.bail[k].t = 0; for (const s of sim.noeuds.values()) if (s.services) for (const v of s.services.values()) { v.t0 = v.depuis || 0; if (v.reveil) v.reveil(); /* un service peut dire qu'il tournait déjà avant le début */ if (v.baux) for (const b of v.baux.values()) if (!b.offre) b.exp = b.exp; } sim.trajets.clear(); return sim;
  };
  /* Exécute une commande jusqu'au bout et rend le texte affiché (tests, vérification des TP). */
  RX.executer = function (sim, id, ligne, o = {}) { const h = sim.noeuds.get(id); let t = ''; const sh = o.sh || new RX.Shell(h); sh.ecrit = (s, ex) => { t += s; if (ex && o.ex) o.ex.push([s.trim(), ex, s]); /* o.tty : comme un vrai terminal du labo, chaque écriture va aussi au journal */ if (o.tty) sim.noter({ node: id, k: 'tty', L: 7, term: sh.id, txt: s, ex, jid: sim.cause }); }; const p = sh.lancer(ligne); if (p) { if (o.entree) for (const l of o.entree) sh.entree(l); if (o.eof) sh.finEntree(); const f = sim.now + (o.max || 600000); while (!p.fini && sim.file.length && sim.now < f) sim.pas(); if (!p.fini) { sh.interrompre(); o.arrete = true; } else { const g = sim.now + 100; while (sim.file.length && sim.file[0].t < g) sim.pas(); } } if (o.tty) sim.noter({ node: id, k: 'tty', L: 7, term: sh.id, invite: true, jid: 0 }); if (!o.sh) sh.ecrit = null; return t.replace(/\x1b\[[\d;]*[mJ]/g, ''); };
})();

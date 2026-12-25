/* Le voyage : une commande racontée de bout en bout, plan par plan, pour la vue 3D.
   On part du journal du moteur (ce qui s'est vraiment passé dans le réseau simulé) et on y ajoute ce que le journal
   ne note pas, mais qui arrive dans toute vraie machine : le shell qui lance le programme, l'appel système qui fait
   passer le message du programme au noyau, la file d'attente, le pilote, la carte réseau, le préambule, le CRC,
   le signal sur le support, l'interruption à l'arrivée…
   Un paquet est suivi de sa naissance à son arrivée avant de passer au suivant ; un paquet qu'il déclenche
   (la question ARP qui doit partir avant lui) est raconté à l'endroit où il le déclenche.
   Aucun accès au DOM ici : ce module se teste sans navigateur (tests/cas-voyage.js). */
(function () {
  'use strict';
  const RX = globalThis.RX, MAC = RX.mac;
  const PHASES = { cmd: 'Vous lancez la commande', arp: 'Trouver la carte réseau du voisin (ARP)', ndp: 'Trouver la carte réseau du voisin (NDP)', dhcp: 'Obtenir une adresse (DHCP)', dns: 'Trouver l\'adresse IP du nom (DNS)', q: 'La question (ping)', r: 'La réponse (ping)', sonde: 'Les sondes de traceroute', ttl: 'Un routeur prévient : le paquet a fait trop de sauts', err: 'Un message d\'erreur', syn: 'Ouvrir la connexion (TCP)', fin: 'Fermer la connexion (TCP)', ssh: 'La conversation chiffrée (SSH)', tls: 'La poignée de main chiffrée (TLS)', quic: 'QUIC : connexion et données chiffrées', http: 'La demande et la page (HTTP)', donnees: 'Les données', local: 'Dans la machine', sortie: 'Le résultat à l\'écran' };
  const NOMS = { 7: 'Application', 4: 'Transport', 3: 'Réseau', 2: 'Liaison', 1: 'Physique' };
  const SILENCE = new Set(['tty', 'lien', 'config']);

  /* ---------- petits outils ---------- */
  const lire = b => { try { return b ? RX.codec.lire(b) : null; } catch (e) { return null; } };
  const genre = n => !n ? 'pc' : n.type === 'switch' ? 'switch' : n.type === 'hub' ? 'hub' : n.type === 'box' || n.icone === 'box' ? 'box' : n.routeur || n.type === 'routeur' ? 'routeur' : n.type === 'serveur' ? 'serveur' : n.icone === 'tel' ? 'tel' : 'pc';
  const hote = n => !['switch', 'hub'].includes(genre(n));
  const noyau = n => n && n.os === 'windows' ? 'Windows' : 'Linux';
  const nomMac = (sim, m) => { if (m === MAC.BCAST) return 'tout le monde'; for (const n of sim.noeuds.values()) if (n.ifs) for (const f of n.ifs.values()) if (f.mac === m) return n.nom; return ''; };
  const nomIP = (sim, ip) => { const id = RX.chemins.proprietaire(sim, ip), n = id && sim.noeuds.get(id); return n && n.nom !== ip ? n.nom : ''; };
  const macAvec = (sim, m) => m === MAC.BCAST ? 'ff:ff:ff:ff:ff:ff (tout le monde)' : m + (nomMac(sim, m) ? ` (${nomMac(sim, m)})` : '');
  const ipAvec = (sim, ip) => ip + (nomIP(sim, ip) ? ` (${nomIP(sim, ip)})` : '');
  const programme = l => { const m = String(l || '').trim().replace(/^sudo\s+/, '').split(/\s+/)[0] || ''; return m.split('/').pop(); };
  const ms = t => t < 1 ? `${Math.round(t * 1000)} µs` : t < 1000 ? `${(Math.round(t * 100) / 100).toString().replace('.', ',')} ms` : `${(t / 1000).toFixed(2).replace('.', ',')} s`;

  /* La phase d'un paquet, reconnue à son contenu. */
  function phase(p) {
    if (!p) return null; if (p.arp) return 'arp'; if (!p.ip) return null;
    if (p.icmp) { const t = p.icmp.type; return t === 8 || t === 128 ? 'q' : t === 0 || t === 129 ? 'r' : t >= 133 && t <= 137 ? 'ndp' : t === 11 || (t === 3 && p.ip.v === 6) ? 'ttl' : 'err'; }
    const a = RX.codec.appli(p); if (a && PHASES[a.k] && a.k !== 'donnees') return a.k;
    if (p.tcp) { const f = p.tcp.flags; if (f.includes('S')) return 'syn'; if (f.includes('F') || f.includes('R')) return 'fin'; if (p.tcp.sport === 22 || p.tcp.dport === 22) return 'ssh'; return a && a.k === 'http' ? 'http' : 'donnees'; }
    if (p.udp) return p.udp.dport >= 33434 && p.udp.dport < 33600 ? 'sonde' : 'donnees';
    return null;
  }

  /* Le paquet tel qu'il faut le dessiner : ses enveloppes, de l'intérieur vers l'extérieur, avec leur étiquette.
     Deux façons de les nommer : en clair pour qui débute (avec les noms des machines), en technique pour qui s'y connaît. */
  const DRAPEAUX = f => f.includes('R') ? 'refus' : f.includes('S') && f.includes('A') ? 'd\'accord' : f.includes('S') ? 'on se parle ?' : f.includes('F') ? 'j\'ai fini' : f.includes('P') ? 'données' : 'bien reçu';
  function enveloppes(sim, p, jusque, x) {
    if (!p) return null; const c = [], qui = ip => { const n = nomIP(sim, ip); return n ? `${ip} (${n})` : ip; };
    if (p.arp) c.push({ k: 'arp', L: 3, r: 3.5, t: p.arp.op === 1 ? (x ? `ARP · qui a ${p.arp.tpa} ?` : `ARP · « Qui a ${p.arp.tpa} ? »`) : (x ? `ARP · ${p.arp.spa} est à ${p.arp.sha}` : `ARP · « ${p.arp.spa}, c'est moi${nomMac(sim, p.arp.sha) ? ' : ' + nomMac(sim, p.arp.sha) : ''} »`) });
    else if (p.ip) {
      if (p.icmp) { const i = p.icmp, t = i.type, q = t === 8 || t === 128, r = t === 0 || t === 129; c.push({ k: 'icmp', L: 3, r: 3.5, t: x ? `ICMP · ${RX.codec.nomICMP(i, p.ip.v === 6)}${i.seq !== undefined ? ' n° ' + i.seq : ''}` : q ? `Ping · « Es-tu là ? » n° ${i.seq}` : r ? `Ping · « Oui, je suis là ! » n° ${i.seq}` : `Message d'erreur · ${RX.codec.nomICMP(i, p.ip.v === 6)}` }); }
      else {
        const a = RX.codec.appli(p), d = p.data && p.data.length;
        if (d) c.push({ k: 'data', L: 7, r: 7, t: a && a.k === 'http' ? (x ? 'HTTP · ' : 'Message Web · ') + a.m.split('\r\n')[0].slice(0, 46) : a && a.k === 'dns' ? RX.codec.resume(p).slice(0, 52) : a && a.k === 'dhcp' ? RX.codec.resume(p).slice(0, 52) : a && a.k === 'tls' ? (x ? 'TLS · ' : 'Chiffré · ') + RX.codec.nomTLS(p.data) : a && a.k === 'quic' ? 'QUIC · données chiffrées' : x ? `Données · ${p.data.length} octets` : `Votre message · ${p.data.length} octets` });
        if (p.tcp) c.push({ k: 'l4', L: 4, r: 4, t: x ? `TCP · ${p.tcp.sport} → ${p.tcp.dport} · ${RX.codec.nomFlags(p.tcp.flags)}` : `TCP · port ${p.tcp.sport} → port ${p.tcp.dport} · « ${DRAPEAUX(p.tcp.flags)} »` });
        else if (p.udp) c.push({ k: 'l4', L: 4, r: 4, t: x ? `UDP · ${p.udp.sport} → ${p.udp.dport}` : `UDP · port ${p.udp.sport} → port ${p.udp.dport}` });
      }
      c.push({ k: 'ip', L: 3, r: 3, t: x ? `${p.ip.v === 6 ? 'IPv6' : 'IP'} · ${p.ip.src} → ${p.ip.dst} · TTL ${p.ip.ttl}` : `IP · ${qui(p.ip.src)} → ${qui(p.ip.dst)}`, ttl: p.ip.ttl });
    } else if (p.data) c.push({ k: 'data', L: 7, r: 7, t: `Données · ${p.data.length} octets` });
    if (p.eth) { const b = p.eth.dst === MAC.BCAST, ns = nomMac(sim, p.eth.src), nd = nomMac(sim, p.eth.dst); c.push({ k: 'eth', L: 2, r: 2, t: x ? `Ethernet · ${p.eth.src} → ${b ? 'tout le monde' : p.eth.dst}` : `Ethernet · carte ${ns ? 'de ' + ns : p.eth.src} → ${b ? 'toutes les cartes' : nd ? 'carte de ' + nd : p.eth.dst}` }); }
    /* `jusque` : la couche la plus basse déjà construite (descente) ou encore fermée (montée). */
    const garde = jusque == null ? c : c.filter(y => y.r >= jusque);
    return garde.length ? garde : null;
  }
  /* L'enveloppe Wi-Fi qui remplace l'enveloppe Ethernet dans l'air. */
  function enveloppeAir(sim, r, x) {
    const R = r.b.radio, b = r.b, m = o => MAC.str(b, o), nm = mac => mac === MAC.BCAST ? (x ? 'tout le monde' : 'tous') : nomMac(sim, mac) || (x ? mac : 'une carte'), borne = nomBorne(sim, r.borne);
    const t = x ? `802.11 · ${R.wds ? 'de borne à borne' : R.ds === 1 ? 'vers la borne ' + r.bssid : 'depuis la borne ' + r.bssid}${R.prot ? ' · chiffré' : ''}`
      : R.wds ? `Wi-Fi · de borne à borne${R.prot ? ' · chiffré' : ''}` : R.ds === 1 ? `Wi-Fi · ${nm(m(10))} → ${borne} → ${nm(m(16))}${R.prot ? ' · chiffré' : ''}` : `Wi-Fi · ${borne} → ${nm(m(4))}${R.prot ? ' · chiffré' : ''}`;
    return { k: 'wifi', L: 2, r: 2, t };
  }
  /* Le switch interne d'une box porte sa borne Wi-Fi : on parle alors de la box, par son nom. */
  const nomBorne = (sim, id) => { const n = id && sim.noeuds.get(id); if (!n) return 'la borne'; if (!(n.interne || (n.def && n.def.interne))) return n.nom; for (const l of sim.liens.values()) { const o = l.a.n === n ? l.b.n : l.b.n === n ? l.a.n : null; if (o && genre(o) === 'box') return 'la box ' + o.nom; } return 'la box'; };
  const versAir = (sim, couches, r, x) => r && couches ? couches.filter(c => c.k !== 'eth' && c.k !== 'crc').concat([enveloppeAir(sim, r, x), { k: 'crc', L: 2, r: 1.5, t: x ? 'FCS' : 'contrôle' }]) : couches;

  /* Les champs d'un en-tête, pour le panneau « Ce qu'il y a dedans ». */
  function champs(b, ids) {
    if (!b) return []; let d; try { d = RX.codec.dissequer(b); } catch (e) { return []; }
    const r = []; for (const c of d.couches) if (ids.includes(c.id)) r.push({ titre: c.nom, L: c.L, champs: c.champs.map(f => [f.n, f.v]) }); return r;
  }

  /* Les tables consultées, en lignes de texte simples (la vue 3D les dessine sur un panneau). */
  function table(sim, e) {
    if (e.k === 'route' && e.table) return { titre: 'Table de routage', cols: ['Destination', 'Passer par', 'Carte'], lignes: e.table.map(r => ({ v: [r.p === 0 ? 'par défaut' : `${r.dst}/${r.p}`, r.via || 'directement', r.dev], oui: !!r.hit })) };
    if (e.voisins) { const L = e.voisins.map(v => ({ v: [v.ip, v.mac || '…', nomMac(sim, v.mac) || ''], oui: v.ip === e.cible })); if (e.cible && !e.voisins.some(v => v.ip === e.cible)) L.push({ v: [e.cible, '?', 'absente'], manque: true }); return { titre: 'Cache ARP (les voisins connus)', cols: ['Adresse IP', 'Carte (MAC)', 'Machine'], lignes: L }; }
    if (['cam', 'commute', 'inonde'].includes(e.k) && e.table) return { titre: 'Table des adresses MAC du switch', cols: ['Carte (MAC)', 'Machine', 'Prise'], lignes: e.table.map(c => ({ v: [c.mac, nomMac(sim, c.mac) || '', c.port], oui: c.mac === e.mac })) };
    if (e.k === 'nat' && e.nat) return { titre: 'Table de traduction (NAT)', cols: ['Dedans', 'Dehors', 'Correspondant'], lignes: e.nat.filter(x => x.nat).slice(-5).map(n => ({ v: [n.dedans, n.dehors, n.vers], oui: true })) };
    return null;
  }

  /* =====================================================================
     Le narrateur : pour chaque étape du journal, un ou plusieurs plans.
     Un plan = ce que la caméra montre + le commentaire. `cle` sert à ne détailler qu'une fois ce qui se répète.
     Règle d'écriture : le texte principal se lit sans rien connaître (pas de sigle qui ne soit expliqué, pas de nom
     de fonction) ; les noms techniques vont dans `plus` (« Pour les curieux »). Les tests y veillent (cas-voyage.js).
     `effet` demande une petite mise en scène à la vue 3D : ok, non, eclair, porte, tampon, fete.
     ===================================================================== */
  function Narrateur(sim, V, x) {
    const vus = new Set(), nv = cle => { if (vus.has(cle)) return false; vus.add(cle); return true; };
    const nom = id => (sim.noeuds.get(id) || {}).nom || id;
    const plan = (o) => Object.assign({ nouveau: true, couches: null, vue: { type: 'etage' } }, o);
    const pid = p => 1000 + (p.length * 397) % 8000;

    /* ---- le départ : vous tapez, le shell lance ---- */
    this.cmd = (E) => {
      const n = sim.noeuds.get(E.node), g = genre(n), prog = programme(E.e.cmd), win = n && n.os === 'windows';
      if (g === 'switch') return [plan({ cle: 'cmd-switch', titre: 'Vous tapez dans la console du switch', texte: `Un switch qu'on peut configurer a son propre petit système. Sa console lit votre ligne, « ${E.e.cmd} », et s'en occupe elle-même : elle va lire, ou changer, ce que la puce du switch garde en mémoire.`, vue: { type: 'composant', comp: 'shell', L: 2 } })];
      return [plan({ cle: 'cmd', titre: 'Vous tapez la commande, puis Entrée', texte: `${n ? n.nom : 'La machine'} reçoit votre ligne : « ${E.e.cmd} ». La première à la lire, c'est ${win ? 'l\'invite de commandes' : 'le shell'}, le programme qui attend vos ordres dans le terminal. Elle repère le nom du programme à lancer, ${prog}, le cherche sur le disque et demande au système de le démarrer.`, plus: win ? `L'invite de commandes (cmd.exe) appelle CreateProcess() pour lancer ${prog}.exe.` : `Le shell, ici bash, fait un fork() puis un exec() : le système copie le shell, puis remplace la copie par ${prog}, trouvé dans /usr/bin.`, vue: { type: 'composant', comp: 'shell', L: 7 } }),
        plan({ cle: 'processus', titre: `Le programme ${prog} démarre`, texte: `Le système donne à ${prog} un peu de mémoire, un numéro, et le fait tourner. Une règle compte pour toute la suite : un programme n'a pas le droit de toucher la carte réseau. Pour envoyer quoi que ce soit, il devra le demander au noyau, le cœur du système, celui qui commande le matériel.`, plus: `${prog} devient un processus (PID ${pid(prog)}). Il vit dans l'« espace utilisateur », la zone où les programmes n'accèdent pas directement au matériel ; le noyau, lui, vit dans l'« espace noyau ».`, vue: { type: 'composant', comp: 'processus', L: 7 } })];
    };

    /* ---- l'appel système : le message passe du programme au noyau ---- */
    this.appel = (E, sorte) => {
      const n = sim.noeuds.get(E.node), prog = V.prog || 'le programme', win = n && n.os === 'windows', sys = noyau(n);
      const T = {
        icmp: [`${prog} passe la main au noyau`, `La question est prête. ${prog} la tend au noyau en franchissant la frontière en pointillés : en dessous, c'est le système. Un programme ne descend pas tout seul ; il fait une demande officielle, un « appel système », et le noyau prend le message en charge.`, `L'appel s'appelle sendto(). ${prog} a d'abord ouvert une prise réseau (un socket) de type ICMP. Le processeur passe alors du mode utilisateur au mode noyau (${sys}).`],
        connect: [`${prog} demande une connexion`, `Avant d'envoyer son message, ${prog} veut une ligne fiable avec le serveur. Il demande au noyau de l'ouvrir, puis attend, endormi : c'est le noyau qui va discuter avec l'autre machine à sa place.`, 'Appel système connect() sur une prise TCP (un socket). Le noyau va envoyer un premier segment SYN.'],
        ecrire: [`${prog} donne son message au noyau`, `Le message est prêt. ${prog} le confie au noyau : les octets sont recopiés de la mémoire du programme vers celle du système. À partir d'ici, ${prog} n'y touche plus.`, `Appel système ${win ? 'send()' : 'write()'} ; les octets vont dans le tampon d'envoi de la prise TCP.`],
        udp: [`${prog} confie son message au noyau`, `${prog} donne au noyau son message, l'adresse du destinataire et le numéro de sa porte (le port). Pas de connexion à ouvrir : on envoie, tout simplement.`, 'Appel système sendto() sur une prise UDP (un socket).'],
        brut: [`${prog} prépare tout lui-même`, `${prog} cherche une adresse IP pour cette machine : elle n'en a pas encore. Impossible de prendre le chemin habituel. Il fabrique donc lui-même la trame entière, et le noyau l'envoie telle quelle.`, 'Prise « brute » AF_PACKET : le programme écrit tous les en-têtes, jusqu\'à Ethernet.'],
      }[sorte];
      return T ? [plan({ cle: 'appel-' + sorte, titre: T[0], texte: T[1], plus: T[2], effet: 'porte', vue: { type: 'composant', comp: 'appel', L: 7 } })] : [];
    };

    /* ---- en bas de la pile, à l'émission : file, pilote, carte, signal, support ---- */
    this.emission = (E) => {
      const n = sim.noeuds.get(E.node), g = genre(n), l = E.lien, sup = l ? l.type || 'cuivre' : 'cuivre', P = [], dest = E.vers.map(id => sup === 'wifi' ? nomBorne(sim, id) : nom(id)).join(', ');
      const r = sup === 'wifi' && RX.radio ? RX.radio(sim, E.e) : null, b = r ? r.b : E.b, air = versAir(sim, E.couches, r, x), onde = r && r.onde;
      const vite = l ? `${l.debit >= 1000 ? (l.debit / 1000).toString().replace('.', ',') + ' Gbit/s' : l.debit + ' Mbit/s'}` : '';
      if (hote(n)) {
        if (nv('file|' + g)) P.push(plan({ cle: 'file', titre: 'Votre message fait la queue', texte: 'La trame est prête, au bord de la sortie. Elle entre dans une file d\'attente : quand beaucoup de paquets sortent en même temps, ils passent chacun leur tour. Ici, la file est vide : elle passe aussitôt.', plus: `Cette file s'appelle la qdisc (queueing discipline), sur la carte ${E.e.iface || ''}. Elle se règle avec la commande tc.`, vue: { type: 'composant', comp: 'file', L: 2 } }));
        if (nv('pilote|' + g)) P.push(plan({ cle: 'pilote', titre: 'Le pilote prévient la carte', texte: 'Le pilote est un petit morceau du système écrit pour ce modèle précis de carte réseau. Il dépose la trame dans une zone de mémoire que la carte sait lire, puis il lui fait signe : il y a du travail.', plus: 'Cette zone est l\'anneau d\'émission (TX ring), une liste circulaire de cases que la carte vide une à une.', vue: { type: 'composant', comp: 'pilote', L: 2 } }));
        if (r && nv('carte-air|' + r.sens)) P.push(plan({ cle: 'carte-air', titre: 'La carte Wi-Fi change d\'enveloppe', texte: `Surprise : le système a donné à la carte Wi-Fi une trame Ethernet, comme à n'importe quelle carte. Mais dans l'air, il faut une autre enveloppe. La carte retire l'en-tête Ethernet et met un en-tête Wi-Fi à trois adresses : ${nomBorne(sim, r.borne)}, qui va capter la trame, l'émetteur, et la vraie destination. ${r.protege ? 'Puis elle chiffre tout le contenu avec la clé du Wi-Fi : un voisin qui capte les ondes ne lira que du bruit.' : 'Ce Wi-Fi est ouvert : le contenu part en clair, lisible par tous.'} Enfin, comme sur un câble, un code de contrôle à la fin.`, plus: `En-tête 802.11${onde ? ` sur le réseau « ${onde.ssid} » (BSSID ${onde.bssid})` : ''}${r.protege ? `, chiffrement ${onde && onde.sec !== '--' ? onde.sec : 'WPA2'} (AES-CCMP), avec un en-tête de chiffrement et un sceau d'intégrité (MIC). Le simulateur brouille les octets pour le montrer, sans faire un vrai AES` : ''}. Devant, la puce radio ajoute un préambule radio. La vue Trame montre cette trame Wi-Fi champ par champ.`, champs: champs(b, ['wlan', 'ccmp']), couches: air, vue: { type: 'composant', comp: 'carte', L: 1 } }));
        else if (!r && nv('carte|' + g)) P.push(plan({ cle: 'carte', titre: 'La carte réseau prépare le départ', texte: 'La carte vient chercher la trame elle-même, dans la mémoire, sans déranger le processeur. Devant, elle ajoute un préambule : une suite de 1 et de 0 alternés, qui aide la machine d\'en face à se caler sur le rythme. Derrière, un code de contrôle de 4 octets calculé sur toute la trame : si un seul bit s\'abîme en route, l\'autre côté s\'en apercevra.', plus: 'Accès direct à la mémoire : DMA. Préambule : 7 octets 10101010, puis 10101011 (le délimiteur de début). Le code de contrôle est un CRC-32, dans le champ FCS.', champs: champs(b, ['fcs']), couches: (E.couches || []).concat([{ k: 'crc', L: 2, r: 1.5, t: x ? 'FCS' : 'contrôle' }]), vue: { type: 'composant', comp: 'carte', L: 1 } }));
      } else if (r && nv('borne-air|' + r.sens)) P.push(plan({ cle: 'borne-air', titre: r.sens === 'relais' ? `${nomBorne(sim, E.node)} relaie par les ondes` : `${nomBorne(sim, E.node)} récrit la trame pour l'air`, texte: r.sens === 'relais' ? `La trame repart en Wi-Fi vers une autre borne, ${dest}. Entre deux bornes, l'enveloppe Wi-Fi porte quatre adresses : la borne qui reçoit, celle qui émet, la vraie destination et la vraie source.${r.protege ? ' Le contenu est chiffré, comme toujours sur ce réseau.' : ''}` : `La trame doit partir en Wi-Fi vers ${dest}. La borne retire l'enveloppe Ethernet et met une enveloppe Wi-Fi : la destination, elle-même comme émettrice, et la source d'origine.${r.protege ? ` Puis elle chiffre le contenu avec la clé convenue avec ${dest} au moment de sa connexion.` : ''}`, plus: r.sens === 'relais' ? 'Trame 802.11 « To DS + From DS », dite à quatre adresses (WDS, utilisée par les systèmes mesh).' : 'Trame 802.11 « From DS » : adresse 1 = destination, adresse 2 = BSSID, adresse 3 = source.', champs: champs(b, ['wlan']), couches: air, vue: { type: 'composant', comp: 'asic', L: 2 } }));
      else if (g === 'switch' && nv('sortie-switch')) P.push(plan({ cle: 'sortie-switch', titre: `${nom(E.node)} renvoie la trame par la prise ${E.e.iface}`, texte: 'Le switch ne fabrique rien et ne modifie rien : il recopie la trame telle qu\'elle est arrivée, octet pour octet, vers la prise de sortie.', vue: { type: 'composant', comp: 'asic', L: 2 } }));
      else if (g === 'hub' && nv('sortie-hub')) P.push(plan({ cle: 'sortie-hub', titre: `${nom(E.node)} répète le signal`, texte: 'Le hub n\'a pas de mémoire et ne lit rien. Le signal électrique qui entre par une prise est amplifié, et ressort aussitôt par toutes les autres.', vue: { type: 'composant', comp: 'phy', L: 1 } }));
      const autres = onde ? (sim.ondes || []).filter(o => o.bssid !== onde.bssid && o.ssid !== onde.ssid).length : 0;
      const sig = {
        cuivre: l && l.debit <= 100 ? [`Sur ce câble en cuivre à ${vite}, chaque bit devient une petite variation de tension. Deux paires de fils travaillent : une pour envoyer, une pour recevoir. Les bits ne passent pas tels quels : ils sont regroupés et récrits pour que le signal ne reste jamais plat trop longtemps, sinon l'autre côté perdrait le rythme.`, '100BASE-TX : codage 4B5B (4 bits deviennent 5), puis MLT-3, qui envoie le signal sur trois niveaux de tension.']
          : [`Sur ce câble en cuivre à ${vite}, les quatre paires de fils travaillent en même temps, et dans les deux sens. À chaque instant, plusieurs bits partent d'un coup, codés en cinq niveaux de tension différents.`, '1000BASE-T : codage PAM-5 sur les 4 paires ; chaque côté retire de ce qu\'il entend l\'écho de ce qu\'il envoie lui-même.'],
        fibre: [`Ici, une fibre optique à ${vite}. Un minuscule laser s'allume et s'éteint des milliards de fois par seconde : allumé, c'est un 1 ; éteint, un 0. Cette lumière, invisible à l'œil, reste prisonnière du fil de verre en rebondissant sur ses parois.`, 'Lumière infrarouge (1310 ou 1550 nm). La réflexion totale garde la lumière dans le cœur de la fibre.'],
        wifi: [`Pas de câble : vos bits partent en ondes radio${onde ? `, sur le canal ${onde.canal}, à ${(onde.freq / 1000).toFixed(1).replace('.', ',')} GHz` : ''}. L'air est partagé par tous les appareils autour. Alors la carte écoute d'abord : si quelqu'un parle, elle attend. Si c'est libre, elle patiente encore un petit temps tiré au hasard, puis elle se lance. Ce tour de parole évite que deux appareils parlent ensemble et se brouillent.${autres ? ` Autour d'ici, ${autres} autres réseaux Wi-Fi utilisent aussi les ondes, chacun sur son canal, comme des stations de radio.` : ''}`, `Écouter avant de parler : CSMA/CA. Les bits sont répartis sur des centaines de petites fréquences voisines (OFDM)${onde ? `. Norme Wi-Fi 802.11${onde.norme}, canal de ${onde.largeur} MHz` : ''}.`],
      }[sup] || [`La puce physique transforme les bits en signal pour ce support (${sup}).`, ''];
      if (nv('signal|' + sup + '|' + (l ? l.debit : 0))) P.push(plan({ cle: 'signal', titre: sup === 'wifi' ? 'Vos bits deviennent des ondes radio' : sup === 'fibre' ? 'Vos bits deviennent de la lumière' : 'Vos bits deviennent de l\'électricité', texte: sig[0], plus: sig[1] || undefined, bits: true, couches: r ? air : undefined, vue: { type: 'signal', L: 1, lien: E.e.lien, sup } }));
      const tr = l ? b.length * 8 / (l.debit * 1000) : 0, vitesse = sup === 'wifi' ? 'à la vitesse de la lumière, 300 000 km par seconde' : 'à environ 200 000 km par seconde, les deux tiers de la vitesse de la lumière';
      const perdu = E.evs.every(y => y.perdue) || E.k === 'perdu', support = sup === 'wifi' ? 'dans l\'air' : sup === 'fibre' ? 'dans la fibre' : 'sur le câble';
      const intro = nv('bits-perso') ? ' Chaque case qui défile est un bit : pleine pour un 1, vide pour un 0, haute ou basse comme le signal. Huit cases font un octet.' : '';
      P.push(plan({ cle: 'cable|' + sup, titre: perdu ? 'Le signal se perd' : E.vers.length > 1 ? `Des copies partent vers ${dest}` : `En route vers ${dest}`, texte: (perdu ? E.e.s + ' ' : '') + (nv('propage|' + sup) ? `Le signal file ${vitesse}. Poser vos ${b.length} octets ${support} prend ${ms(tr)} ; ce lien ajoute ensuite ${ms(l ? l.lat : 0)} de délai${sup === 'wifi' ? ', surtout l\'attente de son tour pour parler' : ' (la distance et les équipements traversés)'}.` : `${b.length} octets, soit ${b.length * 8} bits, les uns derrière les autres.`) + (E.vers.length > 1 ? ` La même trame part sur ${E.vers.length} câbles à la fois.` : '') + (sup === 'wifi' && nv('wifi-ack') ? ` À l'arrivée, ${dest} renverra aussitôt un petit accusé de réception radio ; sans lui, l'émetteur aurait recommencé.` : '') + intro, bits: true, bytes: b, vue: { type: 'cable', lien: E.e.lien, liens: E.evs.map(y => y.lien).filter(Boolean), de: E.node, vers: E.vers, sup, perdu } }));
      return P;
    };

    /* ---- l'arrivée sur une machine : signal → bits → carte → interruption → noyau ---- */
    this.arrivee = (E) => {
      const n = sim.noeuds.get(E.node), g = genre(n), P = [], b = E.b, p = E.p, sup = E.supArrivee || 'cuivre', r = sup === 'wifi' && E.txArrivee && RX.radio ? RX.radio(sim, E.txArrivee) : null, air = versAir(sim, E.couches, r, x);
      if (g === 'switch') {
        if (r && nv('entree-borne')) P.push(plan({ cle: 'entree-borne', titre: `${nomBorne(sim, E.node)} capte la trame`, texte: `La borne capte les ondes et vérifie le code de contrôle. Tout va bien : elle renvoie aussitôt un petit accusé de réception radio.${r.protege ? ' Puis elle déchiffre le contenu,' : ' Puis elle'} retire l'enveloppe Wi-Fi et remet une enveloppe Ethernet ordinaire, pour la suite du voyage.`, plus: 'L\'accusé (ACK 802.11) part après une très courte pause, le SIFS (16 µs en 5 GHz), avant que quiconque puisse reprendre la parole.', effet: 'ok', couches: E.couches, vue: { type: 'composant', comp: 'asic', L: 2 } }));
        else if (!r && nv('entree-switch')) P.push(plan({ cle: 'entree-switch', titre: `La trame entre dans ${nom(E.node)}`, texte: `Le switch retransforme le signal en bits et range toute la trame dans sa mémoire. Il attend le dernier octet, puis refait le calcul du code de contrôle. Une trame abîmée s'arrête ici, sans aller plus loin.`, plus: 'Mode « stocker puis renvoyer » (store-and-forward) ; la puce physique (PHY) retire le préambule, puis le CRC est vérifié.', effet: 'ok', couches: E.couches, vue: { type: 'composant', comp: 'asic', L: 2 } }));
        return P;
      }
      if (nv('phy-in|' + sup)) P.push(plan({ cle: 'phy-in', titre: sup === 'wifi' ? 'L\'antenne capte les ondes' : sup === 'fibre' ? 'La lumière redevient des bits' : 'Le signal redevient des bits', texte: `${sup === 'wifi' ? `L'antenne de ${nom(E.node)} capte les ondes` : sup === 'fibre' ? `Un capteur de lumière de ${nom(E.node)} reçoit les éclats` : `La carte de ${nom(E.node)} reçoit le signal`}, et la puce retrouve les bits. Elle repère le préambule, se cale sur son rythme, puis le jette : il ne servait qu'à ça.`, plus: sup === 'fibre' ? 'Le capteur est une photodiode ; la puce physique (PHY) récupère l\'horloge dans le signal.' : 'La puce physique (PHY) récupère l\'horloge dans le signal grâce au préambule.', bits: true, couches: r ? air : undefined, vue: { type: 'composant', comp: 'phy', L: 1 } }));
      if (E.k === 'ignore' && E.L === 2) { P.push(plan({ cle: 'ignore', titre: `${nom(E.node)} : « pas pour moi »`, texte: `${E.e.s} C'est la carte elle-même qui compare l'adresse de destination à la sienne : la trame est jetée sans même déranger le processeur.`, effet: 'non', couches: r ? air : E.couches, vue: { type: 'composant', comp: 'carte', L: 1 }, fin: 'ignore' })); return P; }
      const bc = p && p.eth && p.eth.dst === MAC.BCAST;
      if (r && nv('carte-in-air')) P.push(plan({ cle: 'carte-in-air', titre: 'La carte Wi-Fi vérifie, remercie, déchiffre', texte: `La carte lit la première adresse : la trame est bien pour elle${bc ? ' (une trame pour tous)' : ''}. Elle vérifie le code de contrôle et renvoie tout de suite un accusé de réception radio.${r.protege ? ' Puis elle déchiffre le contenu et' : ' Puis elle'} retire l'enveloppe Wi-Fi : le système recevra une trame Ethernet, comme d'une carte ordinaire.`, plus: 'Pour Linux, une carte Wi-Fi se présente comme une carte Ethernet : la conversion 802.11 ⇄ Ethernet se fait dans la pile Wi-Fi (mac80211) ou dans la puce elle-même.', effet: 'ok', couches: E.couches, vue: { type: 'composant', comp: 'carte', L: 1 } }));
      else if (!r && nv('carte-in')) P.push(plan({ cle: 'carte-in', titre: 'La carte vérifie l\'adresse et le contrôle', texte: `La carte lit d'abord l'adresse de destination. ${bc ? 'C\'est l\'adresse « tout le monde » : elle garde la trame.' : 'C\'est la sienne : elle garde la trame.'} Puis elle refait le calcul du code de contrôle et le compare à celui qui est arrivé : identiques, rien ne s'est abîmé en route.`, plus: `Adresse de destination : ${p && p.eth ? p.eth.dst : '?'}. Le contrôle est un CRC-32 (champ FCS).`, effet: 'ok', champs: champs(b, ['fcs']), couches: (E.couches || []).concat([{ k: 'crc', L: 2, r: 1.5, t: x ? 'FCS' : 'contrôle' }]), vue: { type: 'composant', comp: 'carte', L: 1 } }));
      if (nv('irq')) P.push(plan({ cle: 'irq', titre: 'La carte réveille le processeur', texte: 'La carte dépose la trame dans la mémoire de la machine, puis envoie un signal électrique au processeur : une interruption. Il lâche ce qu\'il faisait, et le pilote récupère la trame pour la donner au noyau.', plus: 'Copie par DMA, puis IRQ (interrupt request). Quand les trames arrivent en rafale, Linux arrête les interruptions et va les chercher par paquets (NAPI).', effet: 'eclair', vue: { type: 'composant', comp: 'pilote', L: 2 } }));
      return P;
    };

    /* ---- chaque sorte d'étape du journal ---- */
    this.etape = (E) => {
      const n = sim.noeuds.get(E.node), g = genre(n), e = E.e, p = E.p, k = e.k, b = E.b, P = [], prog = V.prog;
      const base = (o) => { const q = plan(Object.assign({ cle: k + '|' + g + '|' + (e.dir || '') + '|' + (E.phase || ''), titre: e.s, texte: '', couches: E.couches, table: table(sim, e), vue: { type: 'etage', L: E.L } }, o)); q.plus = [e.x, o.plus].filter(Boolean).join(' ') || undefined; return q; };
      const T = (titre, texte, o) => P.push(base(Object.assign({ titre, texte }, o)));
      const f = p && p.tcp ? p.tcp.flags : '';
      switch (k) {
        case 'app':
          if (e.dir === 'up') T(`${n.nom} : le programme reçoit son message`, e.s + ' Le programme attendait, endormi. Le noyau le réveille et lui remet les données.', { plus: 'Le programme était bloqué dans un appel read() ou recv().' });
          else T(e.node === V.origine ? `${prog} écrit son message` : `${n.nom} : le programme répond`, e.s + (nv('app-down') ? ` Pour l'instant, ce n'est que du contenu : le programme ne sait rien des adresses, des câbles ou des routeurs. Ce sont les couches du dessous qui vont s'en occuper, chacune à son tour.` : ''), { champs: champs(b, ['http', 'dns', 'dhcp', 'data', 'tls']) });
          break;
        case 'seg': {
          const syn = f.includes('S'), vide = !(p && p.data && p.data.length);
          T(e.s, (nv('tcp-entete') ? 'TCP colle sur le message une étiquette d\'au moins 20 octets. On y trouve les deux numéros de porte, les ports, pour retrouver le bon programme de chaque côté, et des compteurs qui servent à remettre les morceaux dans l\'ordre et à dire ce qui est bien arrivé. ' : '') + (f.includes('R') ? 'Ici, c\'est un refus : « personne n\'écoute à cette porte ».' : syn && !f.includes('A') ? 'Ce premier message demande : « on peut se parler ? »' : syn ? 'La réponse du serveur : « d\'accord. Et toi, tu m\'entends ? »' : vide && f.includes('A') && !f.includes('F') ? 'Un simple « bien reçu ». Le noyau l\'envoie tout seul, le programme n\'en sait rien.' : f.includes('F') ? '« J\'ai fini de parler. »' : 'Les données du programme voyagent dans ce segment.'), { plus: `En-tête TCP : port source, port de destination, numéro de séquence, numéro d'acquittement, drapeaux (${f ? RX.codec.nomFlags(f) : 'aucun'}), fenêtre, somme de contrôle.`, champs: champs(b, ['tcp']), vue: { type: 'etage', L: 4 } });
          break;
        }
        case 'udp': T(e.s, (nv('udp-entete') ? 'UDP colle une toute petite étiquette de 8 octets : le port de départ, le port d\'arrivée, la longueur, et un contrôle. Pas de connexion, pas d\'accusé de réception : le message part, c\'est tout. ' : '') + (e.dir === 'up' ? '' : 'Le port d\'arrivée dit quel programme le recevra de l\'autre côté.'), { champs: champs(b, ['udp']), vue: { type: 'etage', L: 4 } }); break;
        case 'etat': T(e.s, nv('tcp-etat') ? 'TCP tient une fiche pour chaque connexion. Il ne fait confiance à rien : chaque étape doit être confirmée par l\'autre côté avant de passer à la suivante.' : '', { vue: { type: 'etage', L: 4 } }); break;
        case 'icmp':
          if (e.dir === 'down' && e.node === V.origine) T(`${prog} fabrique sa question`, `${e.s} La question est minuscule : quelques octets qui disent « es-tu là ? », un numéro pour la reconnaître au retour, et l'heure du départ, pour mesurer la durée du voyage. Pas de port, pas de connexion : ce message ira directement dans l'enveloppe IP.`, { plus: 'Message ICMP de type 8 (demande d\'écho), code 0 : somme de contrôle, identifiant, numéro de séquence, puis 56 octets de données. Il est encore dans la mémoire du programme.', champs: champs(b, ['icmp']), vue: { type: 'composant', comp: 'processus', L: 7 } });
          else if (e.dir === 'up' && p && p.icmp && (p.icmp.type === 8 || p.icmp.type === 128)) T(`${n.nom} répond, sans réveiller aucun programme`, `${e.s} C'est le noyau de ${n.nom} lui-même qui répond : aucun programme n'est dérangé. Il garde le même numéro et les mêmes données, change la question en réponse, et inverse les adresses.`, { plus: 'Le type passe de 8 (demande d\'écho) à 0 (réponse d\'écho) ; la somme de contrôle est recalculée.', vue: { type: 'etage', L: 3 } });
          else if (e.dir === 'up' && p && p.icmp && (p.icmp.type === 0 || p.icmp.type === 129)) T(`La réponse revient à ${prog}`, `${e.s} Le noyau reconnaît le numéro et rend la réponse à ${prog}, qui attendait. ${prog} relit l'heure de départ cachée dans le message et la compare à l'heure actuelle : voilà la durée de l'aller-retour, celle qu'il affiche.`, { plus: 'ping attendait dans recvmsg() ; le noyau a retrouvé sa prise grâce à l\'identifiant ICMP.', vue: { type: 'etage', L: 3 } });
          else T(e.s, '', { vue: { type: 'etage', L: 3 } });
          break;
        case 'route':
          if (e.table && !e.table.some(r => r.hit)) { T('Aucune route : le paquet ne partira pas', `${e.s} Le noyau ne devine jamais : sans ligne qui convient dans sa table, et sans route par défaut, il refuse d'envoyer. ${prog} reçoit une erreur, « Network is unreachable » (réseau injoignable), et l'affiche. Rien n'est parti.`, { vue: { type: 'etage', L: 3 }, fin: 'jete', effet: 'non' }); break; }
          T('Par où passer ? La table de routage', `${e.s}${nv('route') ? ' Le noyau ouvre sa table de routage : une liste de destinations avec, pour chacune, la sortie à prendre. Il garde la ligne la plus précise qui correspond. Elle dit par quelle carte sortir, et à qui confier le paquet : directement au destinataire, ou à un routeur qui le fera suivre.' : ''}`, { plus: 'Règle du « plus long préfixe » : /32 bat /24, qui bat /0 (la route par défaut).', vue: { type: 'etage', L: 3 } });
          if (E.ipNeuf) P.push(plan({ cle: 'ip-entete', titre: 'L\'enveloppe IP', texte: `La route est connue : IP met le message dans son enveloppe. Dessus, l'adresse de départ, l'adresse d'arrivée, et un compteur de sauts, le TTL, réglé à ${p && p.ip ? p.ip.ttl : 64}. Chaque routeur traversé lui retire 1 ; à zéro, le paquet est détruit. Ainsi, un paquet égaré ne tourne jamais en rond pour toujours.`, plus: 'En-tête IPv4 de 20 octets : version, longueur, identifiant, drapeaux, TTL (le compteur de sauts), protocole transporté, somme de contrôle de l\'en-tête, adresses source et destination.', champs: champs(b, ['ip', 'ip6']), couches: E.couchesIP, vue: { type: 'etage', L: 3 } }));
          break;
        case 'arpcache': T('À quelle carte remettre le paquet ?', `${e.s}${nv('arpcache') ? ' Sur le câble, on ne s\'adresse pas à une adresse IP mais à une carte réseau, par son adresse MAC, le numéro gravé dans chaque carte. Le noyau regarde dans son carnet des voisins s\'il connaît déjà la bonne carte.' : ''}`, { plus: 'Ce carnet est le cache ARP (commande ip neigh).', vue: { type: 'etage', L: 2 } }); break;
        case 'arp': T(e.s, nv('arp-' + (p && p.arp ? p.arp.op : 0)) ? (p && p.arp && p.arp.op === 1 ? `Alors on demande, à voix haute : « Qui a l'adresse ${p.arp.tpa} ? Répondez à ma carte. » Ce message ARP est glissé directement dans une trame adressée à tout le monde : toutes les machines du réseau local vont l'entendre.` : 'Seule la machine concernée répond, et cette fois directement à la carte qui a posé la question : plus besoin de crier.') : '', { plus: p && p.arp ? `Message ARP de 28 octets, opération ${p.arp.op} (${p.arp.op === 1 ? 'question' : 'réponse'}) ; trame Ethernet de type 0x0806${p.arp.op === 1 ? ' vers ff:ff:ff:ff:ff:ff' : ''}.` : undefined, champs: champs(b, ['arp']), vue: { type: 'etage', L: 3 } }); break;
        case 'trame': T('L\'enveloppe Ethernet', `${e.s}${nv('trame') ? ' Dernière enveloppe : Ethernet. Elle porte l\'adresse de la carte d\'arrivée, celle de la carte de départ, et le genre de ce qu\'il y a dedans. Elle ne sert que sur ce câble-ci : à chaque routeur, elle est jetée et refaite.' : ''}`, { plus: 'En-tête Ethernet II de 14 octets : MAC destination, MAC source, type (0x0800 = IPv4, 0x0806 = ARP, 0x86DD = IPv6).', champs: champs(b, ['eth']), vue: { type: 'etage', L: 2 } }); break;
        case 'recue': T(`${n.nom} ouvre l'enveloppe Ethernet`, `${e.s}${nv('recue') ? ` Le noyau lit le genre écrit sur l'enveloppe : il lui dit à qui passer le contenu. Ici, ${p && p.arp ? 'un message ARP' : 'un paquet IP : au tour de la couche 3'}.` : ''}`, { vue: { type: 'etage', L: 2 } }); break;
        case 'local': T(`${n.nom} : c'est bien pour moi`, `${e.s}${nv('local') ? ' IP vérifie que l\'adresse d\'arrivée est bien la sienne et que l\'enveloppe n\'est pas abîmée. Puis il regarde ce qu\'elle transporte, pour savoir à qui la remettre.' : ''}`, { plus: 'Champ Protocole de l\'en-tête IP : 1 = ICMP, 6 = TCP, 17 = UDP.', effet: 'ok', vue: { type: 'etage', L: 3 } }); break;
        case 'port': T(`Le port ${e.port || ''} : quel programme attend ?`, `${e.s}${nv('port') ? ' Le noyau cherche le programme qui écoute derrière ce numéro de porte, lui dépose les données et le réveille.' : ''}`, { plus: 'Le noyau cherche la prise (socket) liée à ce port.', vue: { type: 'etage', L: 4 } }); break;
        case 'relaie': T(`${n.nom} fait suivre le paquet`, `${e.s}${nv('relaie') ? ' Le paquet n\'est pas pour ce routeur : il le fait suivre. Au passage, il retire 1 au compteur de sauts (le TTL) et refait le contrôle de l\'enveloppe IP, puisqu\'il vient de la modifier. Les adresses IP, elles, ne changent pas.' : ''}`, { plus: 'Le compteur de sauts s\'appelle le TTL (time to live) ; la somme de contrôle de l\'en-tête IP est recalculée.', effet: 'tampon', tampon: p && p.ip ? `${p.ip.ttl + 1} → ${p.ip.ttl}` : '−1', vue: { type: 'etage', L: 3 } }); break;
        case 'cam': T(`${n.nom} apprend qui est branché où`, `${e.s}${nv('cam') ? ' Le switch lit l\'adresse de départ de chaque trame et retient la prise par laquelle elle est entrée. Il se fabrique ainsi, tout seul, le plan de qui est branché où.' : ''}`, { plus: 'C\'est la table des adresses MAC (table CAM), commande show mac address-table.', vue: { type: 'composant', comp: 'asic', L: 2 } }); break;
        case 'commute': T(`${n.nom} choisit une seule prise`, `${e.s}${nv('commute') ? ' Le switch cherche l\'adresse d\'arrivée dans sa table, en quelques milliardièmes de seconde. La trame ne sortira que par la bonne prise : les autres machines ne la verront jamais.' : ''}`, { plus: 'Une puce spécialisée (ASIC) et une mémoire très rapide (CAM) font la recherche.', vue: { type: 'composant', comp: 'asic', L: 2 } }); break;
        case 'inonde': T(`${n.nom} copie la trame partout`, `${e.s}${nv('inonde') ? ' Adresse inconnue, ou trame pour tout le monde : le switch la recopie sur toutes ses autres prises. Seule la bonne carte la gardera.' : ''}`, { vue: { type: 'composant', comp: 'asic', L: 2 } }); break;
        case 'hub': T(`${n.nom} répète tout`, e.s, { vue: { type: 'composant', comp: 'phy', L: 1 } }); break;
        case 'nat': T(`${n.nom} change l'adresse de départ`, `${e.s}${nv('nat') ? ' Les adresses privées (192.168…, 10…) ne sortent jamais sur Internet. La box remplace l\'adresse de départ par la sienne et note l\'échange dans un carnet : à la réponse, elle fera l\'inverse.' : ''}`, { plus: 'Traduction d\'adresses (NAT) ; la table garde l\'adresse et le port d\'origine.', effet: 'tampon', tampon: 'adresse changée', vue: { type: 'etage', L: 3 } }); break;
        case 'pare': T(`Le pare-feu de ${n.nom} décide`, `${e.s}${nv('pare') ? ' Le pare-feu compare le paquet à ses règles, une par une, dans l\'ordre. La première qui correspond décide : il passe, ou il est jeté.' : ''}`, { vue: { type: 'etage', L: 3 } }); break;
        case 'jete': case 'perdu': T(e.s, nv('jete-' + g) ? 'Le paquet s\'arrête ici. Personne n\'est forcément prévenu : c\'est à l\'expéditeur de remarquer qu\'aucune réponse ne revient.' : '', { fin: 'jete', effet: 'non' }); break;
        case 'arpfile': T(e.s, nv('arpfile') ? 'Pendant la question ARP, le paquet patientait dans une petite salle d\'attente du noyau. Maintenant que la carte du voisin est connue, il repart là où il s\'était arrêté.' : '', { vue: { type: 'etage', L: 2 } }); break;
        case 'arpmaj': T(e.s, nv('arpmaj') ? 'Le noyau note cette adresse dans son carnet des voisins pour quelques minutes : les prochains paquets n\'auront pas besoin de redemander.' : '', { vue: { type: 'etage', L: 2 } }); break;
        case 'arprecu': T(e.s, '', { vue: { type: 'etage', L: 3 } }); break;
        default: T(e.s || k, '', {});
      }
      return P;
    };
  }

  /* =====================================================================
     Construire le voyage d'une commande.
     ===================================================================== */
  function construire(sim, debut, o = {}) {
    const j = sim.journal, b0 = j.length ? j[0].i : 0, ev = i => j[i - b0], c = ev(debut);
    if (!c || c.k !== 'cmd') return null;
    const racine = jid => { let x = sim.trajets.get(jid), r = jid, g = 0; while (x && x.parent && g++ < 500) { r = x.parent; x = sim.trajets.get(r); } return r; };
    const V = { cmd: c.cmd, origine: c.node, prog: programme(c.cmd), term: c.term, plans: [], phases: [], sortie: [], noeuds: new Set([c.node]), liens: new Set(), voyages: 0 };
    /* Les événements de la commande : jusqu'à la nouvelle invite du terminal, et tout ce qui descend d'elle. */
    const mes = [], fils = new Map(), autres = []; let fin = false, n = 0;
    for (let i = debut + 1; i < b0 + j.length && n < (o.max || 6000); i++) {
      const e = ev(i); if (!e) continue;
      if (e.k === 'cmd' && e.term === c.term) break;
      if (e.k === 'tty' && e.term === c.term) { if (e.invite) fin = true; else if (!fin) V.sortie.push({ txt: e.txt, ex: e.ex, i: e.i, t: e.t, jid: e.jid }); continue; }
      /* Ce que la commande fait écrire dans un autre terminal (un serveur qui affiche ce qu'il reçoit, par exemple). */
      if (e.k === 'tty') { if (e.txt && e.jid && racine(e.jid) === c.jid) autres.push(e); continue; }
      if (SILENCE.has(e.k) || e.k === 'cmd' || !e.jid) continue;
      if (racine(e.jid) !== c.jid) continue;
      mes.push(e); n++;
    }
    V.complet = fin;
    /* Regrouper : des émissions simultanées d'un même appareil forment une seule étape (comme le lecteur). */
    const G = [];
    for (let k = 0; k < mes.length; k++) {
      const e = mes[k], g = { e, evs: [e] };
      if (e.k === 'tx' || e.k === 'perdu') while (mes[k + 1] && mes[k + 1].k === e.k && mes[k + 1].node === e.node && mes[k + 1].t === e.t && mes[k + 1].jid === e.jid) g.evs.push(mes[++k]);
      G.push(g);
    }
    /* Ordre du récit : un paquet à la fois, de sa naissance à son arrivée. Un paquet qu'il déclenche avant d'avoir fini
       (sa question ARP, par exemple) est raconté à l'endroit où il commence. */
    const parJ = new Map(); for (const g of G) { if (!parJ.has(g.e.jid)) parJ.set(g.e.jid, []); parJ.get(g.e.jid).push(g); }
    const descend = (k, a) => { let x = sim.trajets.get(k), g = 0; while (x && x.parent && g++ < 50) { if (x.parent === a) return true; x = sim.trajets.get(x.parent); } return false; };
    const ordre = [], fait = new Set(), J = [...parJ.keys()].sort((a, b) => parJ.get(a)[0].e.i - parJ.get(b)[0].e.i);
    const jouer = (jid, prof) => {
      if (fait.has(jid)) return; fait.add(jid); V.voyages++;
      for (const g of parJ.get(jid)) {
        if (prof < 6) for (const k of J) if (!fait.has(k) && parJ.get(k)[0].e.i < g.e.i && descend(k, jid)) jouer(k, prof + 1);
        ordre.push(g);
      }
    };
    for (const k of J) jouer(k, 0);

    /* Le récit, plan par plan. */
    const x = !!o.expert, N = new Narrateur(sim, V, x), plans = V.plans, ph = {};
    let premier = true;
    const pousser = (P, E) => { for (const q of P) { q.node = E ? E.node : V.origine; q.phase = E ? E.phase : 'cmd'; q.jid = E ? E.jid : 0; q.i = E ? E.e.i : c.i; q.t = E ? E.e.t : c.t; if (!q.couches && E) q.couches = E.couches;
      /* La première fois que le message existe : on présente au lecteur celui qu'il va suivre. */
      if (premier && q.couches && q.couches.length && q.vue.type !== 'cable') { premier = false; q.texte = (q.texte ? q.texte + ' ' : '') + 'Le cube lumineux qui vient d\'apparaître, c\'est ce message. Vous allez le suivre jusqu\'au bout.'; q.effet = q.effet || 'naissance'; }
      plans.push(q); } };
    const ajoutePhase = (k, idx) => { if (!k || ph[k] !== undefined) return; ph[k] = idx; V.phases.push({ k, nom: PHASES[k] || k, plan: idx }); };
    ajoutePhase('cmd', 0); pousser(N.cmd({ node: c.node, e: c }), null);
    const dejaAppel = new Set(), ipFait = new Set(), sortieJ = new Map(), arriveJ = new Set();
    let precApp = false, repondant = null; const vers = new Map();
    for (const g of ordre) {
      const e = g.e, node = sim.noeuds.get(e.node); if (!node) continue; V.noeuds.add(e.node);
      const bytes = e.bytes || (() => { for (const x of mes) if (x.jid === e.jid && x.bytes && x.i >= e.i) return x.bytes; for (let q = mes.length - 1; q >= 0; q--) if (mes[q].jid === e.jid && mes[q].bytes && mes[q].i <= e.i) return mes[q].bytes; return null; })();
      const p = lire(bytes), k = phase(p) || (e.k === 'app' ? 'donnees' : null);
      const E = { e, evs: g.evs, node: e.node, k: e.k, L: e.L, dir: e.dir, jid: e.jid, b: bytes, p, phase: k, vers: g.evs.map(x => x.vers).filter(Boolean) };
      /* À qui parle-t-on surtout ? On compte les paquets qui quittent la machine de départ, par adresse de destination. */
      if (e.k === 'tx' && e.node === V.origine && p && p.ip && !/^(255\.|22[4-9]\.|23\d\.|ff)/i.test(p.ip.dst)) vers.set(p.ip.dst, (vers.get(p.ip.dst) || 0) + 1);
      if (!repondant && e.k === 'recue' && e.node === V.origine && p && p.ip) repondant = p.ip.src;
      if (e.lien) { E.lien = sim.liens.get(e.lien); V.liens.add(e.lien); for (const v of E.vers) V.noeuds.add(v); }
      /* Les enveloppes visibles : à la descente, de la couche de l'étape vers le haut ; à la montée, ce qui n'est pas encore ouvert. */
      const sw = !hote(node);
      /* Né ici ? (pas reçu d'ailleurs) : alors c'est ici qu'IP écrit son en-tête, juste après le choix de la route. */
      if (e.k === 'route' && p && p.ip && !ipFait.has(e.jid) && hote(node) && e.dir !== 'up' && !mes.some(y => y.jid === e.jid && y.node === e.node && y.dir === 'up' && y.i < e.i)) { E.ipNeuf = true; E.couchesIP = enveloppes(sim, p, 3, x); }
      const jq = e.k === 'tx' || e.k === 'perdu' || sw ? null : e.dir === 'up' ? ({ recue: 2, ignore: 2, local: 3, nat: 3, pare: 3, jete: 2, arpmaj: 3.5 }[e.k] || (e.L === 3 ? 3.5 : e.L)) : e.k === 'route' ? (E.ipNeuf ? 3.5 : 3) : e.k === 'icmp' || e.k === 'arp' ? 3.5 : e.k === 'arpcache' || e.k === 'arpfile' || e.k === 'relaie' || e.k === 'nat' || e.k === 'pare' ? 3 : e.k === 'app' ? 7 : e.L === 1 ? null : e.L;
      E.couches = enveloppes(sim, p, jq, x); if (E.ipNeuf || e.k === 'relaie') ipFait.add(e.jid);
      /* Un message qui n'a jamais été mis en octets (pas de route, par exemple) : on le dessine quand même. */
      if (!p && (e.k === 'icmp' || mes.some(y => y.jid === e.jid && y.k === 'icmp'))) E.couches = [{ k: 'icmp', L: 3, r: 3.5, t: x ? 'ICMP · demande d\'écho' : 'Ping · « Es-tu là ? »' }];
      const debutPlans = plans.length;
      /* L'arrivée sur une machine : on montre d'abord le chemin du signal à travers la carte. */
      const cleA = e.jid + '@' + e.node;
      if (!arriveJ.has(cleA) && e.dir !== 'down' && (e.k === 'recue' || e.k === 'ignore' || ((e.k === 'cam' || e.k === 'commute' || e.k === 'inonde') && sw))) { arriveJ.add(cleA); const s = sortieJ.get(e.jid); E.supArrivee = s && s.l.type; E.txArrivee = s && s.e; pousser(N.arrivee(Object.assign({}, E, { couches: enveloppes(sim, p, null, x) })), E); }
      /* Le programme confie son message au noyau. */
      if (e.node === V.origine && e.dir === 'down' && hote(node)) {
        let sorte = null; const f = p && p.tcp ? p.tcp.flags : '';
        if (e.k === 'icmp' && (!p || p.icmp && (p.icmp.type === 8 || p.icmp.type === 128))) sorte = 'icmp';
        else if (e.k === 'seg' && f.includes('S') && !f.includes('A')) sorte = 'connect';
        else if (e.k === 'seg' && precApp) sorte = 'ecrire';
        else if (e.k === 'udp' && (V.prog === 'dhclient' || (p && p.ip && p.ip.src === '0.0.0.0'))) sorte = 'brut';
        else if (e.k === 'udp') sorte = 'udp';
        if (sorte && !dejaAppel.has(sorte + e.jid) && (sorte !== 'udp' && sorte !== 'icmp' || !dejaAppel.has(sorte))) { dejaAppel.add(sorte + e.jid); dejaAppel.add(sorte); E.appel = sorte; }
      }
      /* ping écrit lui-même son message ICMP, puis le confie au noyau : l'appel vient après. Pour TCP et UDP, il vient avant. */
      if (E.appel && E.appel !== 'icmp') pousser(N.appel(E, E.appel), E);
      precApp = e.k === 'app' && e.dir === 'down';
      if (e.k === 'tx' || e.k === 'perdu' && e.lien) { if (E.lien) sortieJ.set(e.jid, { l: E.lien, e }); pousser(N.emission(E), E); }
      else pousser(N.etape(E), E);
      if (E.appel === 'icmp') pousser(N.appel(E, 'icmp'), E);
      ajoutePhase(k, debutPlans);
    }
    /* Une commande qui ne sort pas de la machine : on montre ce qu'elle lit dans le noyau. */
    if (!mes.length) pousser(local(sim, V, c), null);
    /* Le résultat à l'écran. */
    const txt = V.sortie.map(x => x.txt).join('').replace(/\x1b\[[\d;]*[A-Za-z]/g, '').replace(/\s+$/, '');
    ajoutePhase('sortie', plans.length);
    /* Le bilan : combien de machines, de trames, et combien de temps a vraiment pris tout ce voyage. */
    const fin0 = mes.length ? Math.max(...mes.map(y => y.fin || y.t || 0)) : c.t, duree = Math.max(0, fin0 - c.t);
    V.bilan = { machines: V.noeuds.size, trames: plans.filter(q => q.vue.type === 'cable').length, paquets: V.voyages, duree };
    const temps = mes.length ? ` Tout ce voyage, que vous venez de suivre pas à pas, a duré en vrai ${ms(duree)}${duree < 1000 ? ' : moins qu\'un clignement d\'œil' : ''}.` : '';
    plans.push({ cle: 'sortie', nouveau: true, node: V.origine, phase: 'sortie', titre: txt ? 'Le résultat s\'affiche dans votre terminal' : 'La commande est terminée', texte: (txt ? `${V.prog} écrit ses lignes, et le terminal les affiche.` : `${V.prog} n'affiche rien : sous Linux, une commande qui réussit se tait souvent.`) + temps, tty: txt, effet: 'fete', vue: { type: 'composant', comp: 'ecran', L: 7 }, i: c.i, t: fin0 });
    /* Numéroter, et marquer les plans qui répètent quelque chose de déjà expliqué. */
    const deja = new Set();
    plans.forEach((x, i) => { x.n = i; if (x.titre && !(V.prog && x.titre.startsWith(V.prog + ' '))) x.titre = x.titre[0].toUpperCase() + x.titre.slice(1); /* sauf un nom de commande, qui garde sa minuscule */ if (x.nouveau !== false) { const cl = x.cle + '|' + (x.texte ? 't' : ''); x.nouveau = !deja.has(cl) || !!(x.table && x.table.lignes.length) && !deja.has(cl + '|table'); deja.add(cl); if (x.table) deja.add(cl + '|table'); } });
    V.machines = [...V.noeuds]; V.liens = [...V.liens];
    terminaux(sim, V, mes, autres, vers, repondant);
    V.essentiel = essentiel(V);
    return V;
  }

  /* =====================================================================
     Les deux terminaux du voyage : celui où vous avez tapé la commande, et, en face, celui du destinataire.
     Chaque ligne est rattachée au plan où elle s'affiche vraiment : celui où arrive le paquet qui l'a fait écrire.
     ===================================================================== */
  const sansCouleurs = t => String(t || '').replace(/\x1b\[[\d;]*[A-Za-z]/g, '');
  function quiA(sim, ip) { for (const n of sim.noeuds.values()) if (n.ifs) for (const f of n.ifs.values()) if ((f.addrs || []).some(a => a.ip === ip)) return n; return null; }
  function heure(sim, t) { const d = new Date((sim.date0 || 0) + t), d2 = v => String(v).padStart(2, '0'), f = ((t % 1000) + 1000) % 1000 / 1000; return `${d2(d.getUTCHours())}:${d2(d.getUTCMinutes())}:${d2(d.getUTCSeconds())}${f.toFixed(6).slice(1)}`; }
  function terminaux(sim, V, mes, autres, vers, repondant) {
    const P = V.plans.filter(q => q.cle !== 'sortie'), dernier = V.plans.length - 1;
    /* Le plan où une ligne apparaît : le dernier plan de son paquet déjà joué ; à défaut, le dernier plan qui la précède. */
    const plan = (i, jid, t) => { let best = null; for (const q of P) if (jid && q.jid === jid && (q.i <= i || q.t <= t) && (!best || q.n > best.n)) best = q;
      if (!best) for (const q of P) if (q.i < i && (!best || q.i > best.i || q.i === best.i && q.n > best.n)) best = q;
      return best ? best.n : 0; };
    const ranger = L => { let m = 0; for (const l of L) { l.n = Math.min(dernier, Math.max(m, l.n)); m = l.n; } return L; };
    V.ecran = ranger(V.sortie.filter(x => x.txt).map(x => ({ txt: sansCouleurs(x.txt), ex: x.ex, n: plan(x.i, x.jid, x.t) })));
    /* En face : la machine à qui la commande a surtout parlé, sinon la première qui a répondu. */
    let ip = null, max = 0; for (const [a, k] of vers) if (k > max) { max = k; ip = a; }
    let d = ip && quiA(sim, ip); if (!d || d.id === V.origine) d = repondant && quiA(sim, repondant);
    V.dest = null; if (!d || d.id === V.origine || !V.noeuds.has(d.id)) return;
    const sien = autres.filter(e => e.node === d.id);
    if (sien.length) { V.dest = { id: d.id, nom: d.nom, mode: 'terminal', lignes: ranger(sien.map(e => ({ txt: sansCouleurs(e.txt), ex: e.ex, n: plan(e.i, e.jid, e.t) }))) }; return; }
    /* Personne ne tape rien chez lui : on montre ce que verrait tcpdump sur sa carte, trame par trame. */
    if (!RX.ligneTcpdump) return; const L = [], vu = new Set();
    for (const e of mes.slice().sort((a, b) => a.i - b.i)) {
      if (e.node !== d.id || !e.bytes) continue; const entre = (e.k === 'recue' || e.k === 'ignore') && e.dir !== 'down', sort = e.k === 'tx';
      if (!entre && !sort) continue; const cle = (sort ? 'tx' : 'rx') + e.jid + '|' + e.i; if (vu.has(cle) || entre && vu.has('rx' + e.jid)) continue; vu.add(cle); if (entre) vu.add('rx' + e.jid);
      let t; try { t = RX.ligneTcpdump(e.bytes, { n: true }); } catch (x) { t = null; } if (!t) continue;
      const q = V.plans.find(x => x.i === e.i && x.node === d.id && x.cle !== 'sortie'); if (!q) continue;
      L.push({ txt: `${heure(sim, e.t || 0)} ${t}\n`, ex: { k: 'ligne', prog: 'tcpdump', cmd: 'tcpdump -n', node: d.id }, n: q.n, sens: sort ? 'part' : 'arrive' });
    }
    if (L.length) V.dest = { id: d.id, nom: d.nom, mode: 'capture', lignes: ranger(L) };
  }

  /* L'essentiel d'un long voyage : le départ et l'arrivée, le début de chaque phase et chaque plan où une ligne s'affiche
     à l'écran (toujours gardés) ; le reste des places est partagé entre les phases (DNS, connexion, page…), pour que
     chacune garde ses moments forts : l'arrivée chez le destinataire, le retour, une valeur réécrite par un routeur,
     le premier passage sur le support, la première explication de chaque chose. Une quarantaine de plans au plus. */
  function essentiel(V) {
    const P = V.plans, N = P.length, sc = new Array(N).fill(0), oblige = new Set([0, N - 1]), vus = new Set(), dest = V.dest && V.dest.id, une = c => !vus.has(c) && !!vus.add(c);
    for (const ph of V.phases) oblige.add(ph.plan);
    for (const l of V.ecran || []) if (String(l.txt).trim()) oblige.add(l.n);
    const G = new Map();
    P.forEach((p, i) => {
      const k = String(p.cle).split('|')[0], ph = p.phase || 'cmd', arrive = /^(local|port|app|icmp)/.test(k);
      if (!G.has(ph)) G.set(ph, []); G.get(ph).push(i);
      if (une(k)) sc[i] += 30; if (une(ph + '|' + k)) sc[i] += 10;
      if (p.node === dest && arrive && une('arrivee|' + ph)) sc[i] += 60;
      if (p.node === V.origine && arrive && i > 0 && P.slice(0, i).some(q => q.node !== V.origine) && une('retour|' + ph)) sc[i] += 40;
      if ((p.effet === 'tampon' || p.effet === 'non' || p.fin) && une('!' + k + '|' + p.node + '|' + ph)) sc[i] += 45;
      if (p.vue && p.vue.type === 'cable') sc[i] += une('support|' + ph) ? 40 : 3;
      if (p.table && p.table.lignes.length) sc[i] += 10;
      sc[i] -= i / N * 5;
    });
    const max = Math.min(N, Math.max(oblige.size, 12, Math.min(40, Math.round(N * .35)))), garde = new Set(oblige);
    const parSc = L => L.filter(i => !garde.has(i)).sort((a, b) => sc[b] - sc[a]);
    const poids = [...G.values()].map(L => Math.sqrt(L.length)), tot = poids.reduce((a, x) => a + x, 0) || 1, libres = max - garde.size;
    [...G.values()].forEach((L, j) => { for (const i of parSc(L).slice(0, Math.floor(libres * poids[j] / tot))) garde.add(i); });
    for (const i of parSc([...P.keys()])) { if (garde.size >= max) break; garde.add(i); }
    return [...garde].filter(i => i >= 0 && i < N).sort((a, b) => a - b);
  }

  /* Les commandes qui ne sortent pas de la machine : où vont-elles chercher leur réponse ? */
  const LOCALES = [
    [/^(ip\s+(-\w+\s+)*(r|ro|route)\b|route\b|netstat\s+-\w*r)/, 3, 'la table de routage', 'Elle demande au noyau sa table de routage : la liste des réseaux qu\'il sait joindre, et par où.'],
    [/^(ip\s+(-\w+\s+)*(n|neigh)\b|arp\b)/, 2, 'le cache ARP', 'Elle demande au noyau son carnet des voisins : les machines proches dont il connaît la carte réseau.'],
    [/^(ip\s+(-\w+\s+)*(a|addr|address|l|link)\b|ifconfig\b|ipconfig\b|iwconfig\b)/, 2, 'les cartes réseau', 'Elle demande au noyau la liste de ses cartes réseau, avec leurs adresses MAC et IP, et leur état.'],
    [/^(ss\b|netstat\b)/, 4, 'les prises ouvertes', 'Elle demande au noyau la liste des prises réseau ouvertes : quels programmes écoutent, derrière quels numéros de porte (les ports), et avec qui ils parlent.'],
    [/^(iptables|ip6tables|nft|ufw)\b/, 3, 'les règles du pare-feu', 'Elle lit ou change les règles du pare-feu, rangées dans le noyau.'],
    [/^show\s+mac/, 2, 'la table des adresses MAC', 'La console demande à la puce du switch ce qu\'elle a appris : quelle carte est derrière quelle prise.'],
  ];
  function local(sim, V, c) {
    const l = String(c.cmd || '').trim().replace(/^sudo\s+/, ''), m = LOCALES.find(x => x[0].test(l)), n = sim.noeuds.get(c.node), mod = /\b(add|del|delete|flush|replace|change|set|-A|-I|-D|-F)\b/.test(l);
    if (!m) return [{ cle: 'rien', nouveau: true, titre: 'Rien ne part sur le réseau', texte: `${V.prog} travaille sans le réseau : il lit des fichiers, calcule, écrit. Rien ne descend sous la couche 7, aucune trame ne quitte ${n ? n.nom : 'la machine'}.`, vue: { type: 'composant', comp: 'processus', L: 7 } }];
    return [
      { cle: 'appel-noyau', nouveau: true, titre: `${V.prog} interroge le noyau`, texte: `${m[3]} La question ne quitte pas la machine : elle passe directement du programme au noyau, par un appel système.`, plus: /^ip\b|^ss\b/.test(l) ? 'Le programme passe par Netlink, une prise spéciale du noyau qui ne sort jamais de la machine.' : /^(route|netstat|arp|ifconfig)\b/.test(l) ? 'Ce vieux programme lit des fichiers que le noyau fabrique à la volée, dans /proc/net.' : /^(iptables|ip6tables|nft|ufw)\b/.test(l) ? 'Les règles vivent dans Netfilter, la partie pare-feu du noyau Linux.' : undefined, effet: 'porte', vue: { type: 'composant', comp: 'appel', L: 7 } },
      { cle: 'table-noyau', nouveau: true, titre: mod ? `Le noyau modifie ${m[2]}` : `Le noyau lit ${m[2]}`, texte: mod ? `Le noyau change ${m[2]} tout de suite. Les prochains paquets en tiendront compte. Aucune trame n'est partie : c'est un réglage de la machine.` : `Le noyau recopie ${m[2]} vers le programme. Aucune trame ne part sur le câble : tout se passe dans la machine, couche ${m[1]}.`, vue: { type: 'etage', L: m[1] } },
    ];
  }

  RX.voyage = { construire, PHASES, NOMS, enveloppes, phase, genre, ms };
})();

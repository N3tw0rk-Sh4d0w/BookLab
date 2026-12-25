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
  const PHASES = { cmd: 'Vous lancez la commande', arp: 'Trouver la carte réseau du voisin (ARP)', ndp: 'Trouver la carte réseau du voisin (NDP)', dhcp: 'Obtenir une adresse (DHCP)', dns: 'Trouver l\'adresse IP du nom (DNS)', q: 'La question (ping)', r: 'La réponse (ping)', sonde: 'Les sondes de traceroute', ttl: 'Un routeur prévient : TTL à 0', err: 'Un message d\'erreur (ICMP)', syn: 'Ouvrir la connexion (TCP)', fin: 'Fermer la connexion (TCP)', ssh: 'La conversation chiffrée (SSH)', tls: 'La poignée de main chiffrée (TLS)', quic: 'QUIC : connexion et données chiffrées', http: 'La demande et la page (HTTP)', donnees: 'Les données', local: 'Dans la machine', sortie: 'Le résultat à l\'écran' };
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

  /* Le paquet tel qu'il faut le dessiner : ses enveloppes, de l'intérieur vers l'extérieur, avec leur étiquette. */
  function enveloppes(sim, p, jusque) {
    if (!p) return null; const c = [];
    if (p.arp) c.push({ k: 'arp', L: 3, r: 3.5, t: p.arp.op === 1 ? `ARP · qui a ${p.arp.tpa} ?` : `ARP · ${p.arp.spa} est à ${p.arp.sha}` });
    else if (p.ip) {
      if (p.icmp) { const i = p.icmp; c.push({ k: 'icmp', L: 3, r: 3.5, t: `ICMP · ${RX.codec.nomICMP(i, p.ip.v === 6)}${i.seq !== undefined ? ' n° ' + i.seq : ''}` }); }
      else {
        const a = RX.codec.appli(p), d = p.data && p.data.length;
        if (d) c.push({ k: 'data', L: 7, r: 7, t: a && a.k === 'http' ? 'HTTP · ' + a.m.split('\r\n')[0].slice(0, 46) : a && a.k === 'dns' ? RX.codec.resume(p).slice(0, 52) : a && a.k === 'dhcp' ? RX.codec.resume(p).slice(0, 52) : a && a.k === 'tls' ? 'TLS · ' + RX.codec.nomTLS(p.data) : a && a.k === 'quic' ? 'QUIC · données chiffrées' : `Données · ${p.data.length} octets` });
        if (p.tcp) c.push({ k: 'l4', L: 4, r: 4, t: `TCP · ${p.tcp.sport} → ${p.tcp.dport} · ${RX.codec.nomFlags(p.tcp.flags)}` });
        else if (p.udp) c.push({ k: 'l4', L: 4, r: 4, t: `UDP · ${p.udp.sport} → ${p.udp.dport}` });
      }
      c.push({ k: 'ip', L: 3, r: 3, t: `${p.ip.v === 6 ? 'IPv6' : 'IP'} · ${p.ip.src} → ${p.ip.dst} · TTL ${p.ip.ttl}`, ttl: p.ip.ttl });
    } else if (p.data) c.push({ k: 'data', L: 7, r: 7, t: `Données · ${p.data.length} octets` });
    if (p.eth) c.push({ k: 'eth', L: 2, r: 2, t: `Ethernet · ${p.eth.src} → ${p.eth.dst === MAC.BCAST ? 'tout le monde' : p.eth.dst}` });
    /* `jusque` : la couche la plus basse déjà construite (descente) ou encore fermée (montée). */
    const garde = jusque == null ? c : c.filter(x => x.r >= jusque);
    return garde.length ? garde : null;
  }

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
     ===================================================================== */
  function Narrateur(sim, V) {
    const vus = new Set(), nv = cle => { if (vus.has(cle)) return false; vus.add(cle); return true; };
    const nom = id => (sim.noeuds.get(id) || {}).nom || id;
    const plan = (o) => Object.assign({ nouveau: true, couches: null, vue: { type: 'etage' } }, o);

    /* ---- le départ : vous tapez, le shell lance ---- */
    this.cmd = (E) => {
      const n = sim.noeuds.get(E.node), g = genre(n), prog = programme(E.e.cmd), win = n && n.os === 'windows';
      if (g === 'switch') return [plan({ cle: 'cmd-switch', titre: 'Vous tapez dans la console du switch', texte: `Un switch administrable a un petit système à lui. Sa console lit votre ligne « ${E.e.cmd} » et la traite elle-même : elle va lire ou changer ce que la puce du switch a en mémoire.`, vue: { type: 'composant', comp: 'shell', L: 2 } })];
      return [plan({ cle: 'cmd', titre: 'Vous tapez la commande, puis Entrée', texte: `${n ? n.nom : 'La machine'} reçoit votre ligne : « ${E.e.cmd} ». C'est ${win ? 'l\'invite de commandes de Windows' : 'le shell (ici bash)'} qui la lit. Il comprend que vous voulez lancer le programme ${prog}, le trouve sur le disque${win ? '' : ' (dans /usr/bin)'} et demande au système de le démarrer.`, plus: 'Le shell fait un fork() puis un exec() : le système copie le shell, puis remplace la copie par le programme demandé.', vue: { type: 'composant', comp: 'shell', L: 7 } }),
        plan({ cle: 'processus', titre: `Le programme ${prog} démarre`, texte: `Le système crée un processus : le programme ${prog} en train de tourner, avec son propre numéro (PID) et sa propre mémoire. Il vit dans l'« espace utilisateur ». Là, il n'a pas le droit de toucher à la carte réseau : pour envoyer quoi que ce soit, il devra le demander au noyau, le cœur du système.`, vue: { type: 'composant', comp: 'processus', L: 7 } })];
    };

    /* ---- l'appel système : le message passe du programme au noyau ---- */
    this.appel = (E, sorte) => {
      const n = sim.noeuds.get(E.node), prog = V.prog || 'le programme', win = n && n.os === 'windows';
      const T = {
        icmp: [`${prog} confie sa question au noyau : sendto()`, `${prog} a ouvert une « prise » réseau (un socket) de type ICMP. Il appelle sendto() pour confier sa question au noyau. C'est un appel système : le processeur quitte le programme et passe dans le noyau ${noyau(n)}, qui a, lui, tous les droits sur la carte réseau.`],
        connect: [`${prog} demande une connexion : connect()`, `${prog} ouvre une prise TCP et appelle connect() avec l'adresse et le port du serveur. Le programme s'endort : c'est le noyau qui va ouvrir la connexion pour lui, en envoyant un premier segment SYN.`],
        ecrire: [`${prog} confie ses données au noyau : ${win ? 'send()' : 'write()'}`, `Le programme a fabriqué son message. Il appelle ${win ? 'send()' : 'write()'} : les octets sont recopiés de sa mémoire vers une mémoire du noyau (le tampon d'envoi de la prise). À partir d'ici, c'est le noyau qui travaille.`],
        udp: [`${prog} envoie un datagramme : sendto()`, `${prog} ouvre une prise UDP et appelle sendto() avec son message, l'adresse et le port du destinataire. Le message passe de l'espace du programme à celui du noyau.`],
        brut: [`${prog} parle directement à la carte réseau`, `${prog} n'a pas encore d'adresse IP : il ne peut pas passer par une prise ordinaire. Il ouvre une prise « brute » (AF_PACKET) et fabrique lui-même toute la trame, que le noyau envoie telle quelle.`],
      }[sorte];
      return T ? [plan({ cle: 'appel-' + sorte, titre: T[0], texte: T[1], plus: 'Un appel système est le seul passage autorisé entre un programme et le noyau. Sur Linux, l\'instruction syscall fait changer le processeur de mode.', vue: { type: 'composant', comp: 'appel', L: 7 } })] : [];
    };

    /* ---- en bas de la pile, à l'émission : file, pilote, carte, signal, support ---- */
    this.emission = (E) => {
      const n = sim.noeuds.get(E.node), g = genre(n), l = E.lien, sup = l ? l.type || 'cuivre' : 'cuivre', b = E.b, P = [], dest = E.vers.map(nom).join(', ');
      const vite = l ? `${l.debit >= 1000 ? (l.debit / 1000).toString().replace('.', ',') + ' Gbit/s' : l.debit + ' Mbit/s'}` : '';
      if (hote(n)) {
        if (nv('file|' + g)) P.push(plan({ cle: 'file', titre: 'La trame fait la queue', texte: `La trame est prête. Le noyau la pose dans la file d'attente de la carte ${E.e.iface || ''} (la « qdisc »). Quand beaucoup de paquets sortent en même temps, c'est ici qu'ils attendent leur tour. Pour l'instant la file est vide : elle passe tout de suite.`, vue: { type: 'composant', comp: 'file', L: 2 } }));
        if (nv('pilote|' + g)) P.push(plan({ cle: 'pilote', titre: 'Le pilote de la carte prend le relais', texte: 'Le pilote est le morceau du noyau écrit pour ce modèle précis de carte réseau. Il range la trame dans l\'« anneau d\'émission », une zone de mémoire que la carte sait lire, puis il prévient la carte : il y a du travail.', vue: { type: 'composant', comp: 'pilote', L: 2 } }));
        if (nv('carte|' + g)) P.push(plan({ cle: 'carte', titre: 'La carte réseau finit la trame', texte: `La carte va chercher la trame elle-même dans la mémoire, sans déranger le processeur (c'est le DMA). Devant, elle ajoute le préambule : 7 octets 10101010 puis 1 octet 10101011, qui permettront au récepteur de se caler sur son rythme. Derrière, elle calcule le CRC, 4 octets qui résument toute la trame : si un seul bit s'abîme en route, le récepteur le verra.`, champs: champs(b, ['fcs']), couches: (E.couches || []).concat([{ k: 'crc', L: 2, r: 1.5, t: 'CRC' }]), vue: { type: 'composant', comp: 'carte', L: 1 } }));
      } else if (g === 'switch' && nv('sortie-switch')) P.push(plan({ cle: 'sortie-switch', titre: `${nom(E.node)} renvoie la trame sur la prise ${E.e.iface}`, texte: 'Le switch ne fabrique rien : il recopie la trame telle qu\'elle est arrivée, octet pour octet, vers la prise de sortie. Les adresses ne changent pas, le CRC non plus.', vue: { type: 'composant', comp: 'asic', L: 2 } }));
      else if (g === 'hub' && nv('sortie-hub')) P.push(plan({ cle: 'sortie-hub', titre: `${nom(E.node)} répète le signal`, texte: 'Le hub n\'a pas de mémoire et ne lit rien. Le signal électrique qui entre par une prise est amplifié et ressort aussitôt par toutes les autres.', vue: { type: 'composant', comp: 'phy', L: 1 } }));
      const sig = {
        cuivre: l && l.debit <= 100 ? `Sur ce câble en cuivre à ${vite} (100BASE-TX), deux paires servent : une pour envoyer, une pour recevoir. Les bits sont regroupés par 4 et récrits sur 5 (codage 4B5B), puis envoyés en variations de tension sur trois niveaux (MLT-3).` : `Sur ce câble en cuivre à ${vite}, la puce physique (le PHY) change les bits en tensions électriques. En Gigabit (1000BASE-T), les quatre paires du câble travaillent en même temps, dans les deux sens, avec cinq niveaux de tension (PAM-5).`,
        fibre: `Ici, c'est une fibre optique à ${vite}. Un laser s'allume et s'éteint des milliards de fois par seconde : de la lumière infrarouge, invisible à l'œil. Elle reste prisonnière du cœur en verre en rebondissant sur sa gaine.`,
        wifi: `Ici, pas de câble : le Wi-Fi. La puce radio code les bits dans des ondes (plusieurs centaines de sous-porteuses, c'est l'OFDM), sur un canal à 2,4, 5 ou 6 GHz. Avant de parler, elle écoute : si le canal est libre, elle attend encore un temps au hasard, puis émet. Deux appareils qui parlent en même temps se brouilleraient : c'est ce tour de parole (CSMA/CA) qui l'évite.`,
      }[sup] || `La puce physique change les bits en signal pour le support (${sup}).`;
      if (nv('signal|' + sup + '|' + (l ? l.debit : 0))) P.push(plan({ cle: 'signal', titre: sup === 'wifi' ? 'Les bits deviennent des ondes radio' : sup === 'fibre' ? 'Les bits deviennent de la lumière' : 'Les bits deviennent un signal électrique', texte: sig, bits: true, vue: { type: 'signal', L: 1, lien: E.e.lien, sup } }));
      const tr = l ? b.length * 8 / (l.debit * 1000) : 0, vitesse = sup === 'wifi' ? 'à la vitesse de la lumière (300 000 km par seconde)' : 'à environ 200 000 km par seconde, les deux tiers de la vitesse de la lumière';
      const perdu = E.evs.every(x => x.perdue) || E.k === 'perdu';
      P.push(plan({ cle: 'cable|' + sup, titre: perdu ? 'Le signal se perd' : E.vers.length > 1 ? `Des copies partent vers ${dest}` : `En route vers ${dest}`, texte: (perdu ? E.e.s + ' ' : '') + (nv('propage|' + sup) ? `Le signal file ${vitesse}. Dans ce réseau, poser les ${b.length} octets sur ${sup === 'wifi' ? 'l\'air' : 'le support'} prend ${ms(tr)} ; ce lien ajoute ensuite ${ms(l ? l.lat : 0)} de délai${sup === 'wifi' ? ', surtout l\'attente de son tour sur le canal radio' : ' (la distance et les équipements traversés)'}. ` : '') + (E.vers.length > 1 ? `La même trame part sur ${E.vers.length} câbles à la fois.` : `${b.length} octets, soit ${b.length * 8} bits, à la suite.`) + (sup === 'wifi' && nv('wifi-ack') ? ' En Wi-Fi, chaque trame reçue est aussitôt confirmée par un petit accusé radio ; sans lui, l\'émetteur la renvoie.' : ''), bits: true, bytes: b, vue: { type: 'cable', lien: E.e.lien, liens: E.evs.map(x => x.lien).filter(Boolean), de: E.node, vers: E.vers, sup, perdu } }));
      return P;
    };

    /* ---- l'arrivée sur une machine : signal → bits → carte → interruption → noyau ---- */
    this.arrivee = (E) => {
      const n = sim.noeuds.get(E.node), g = genre(n), P = [], b = E.b, p = E.p, sup = E.supArrivee || 'cuivre';
      if (g === 'switch') {
        if (nv('entree-switch')) P.push(plan({ cle: 'entree-switch', titre: `Le signal entre dans ${nom(E.node)}`, texte: `Le PHY de la prise ${E.e.iface || ''} retransforme le signal en bits, repère le préambule et le retire. La trame entière est rangée dans la mémoire du switch : il attend d'avoir le dernier octet et vérifie le CRC avant de faire quoi que ce soit (c'est le mode « stocker puis renvoyer »). Une trame abîmée s'arrête ici.`, couches: E.couches, vue: { type: 'composant', comp: 'asic', L: 2 } }));
        return P;
      }
      if (nv('phy-in|' + sup)) P.push(plan({ cle: 'phy-in', titre: sup === 'wifi' ? 'L\'antenne capte les ondes' : sup === 'fibre' ? 'La lumière redevient des bits' : 'Le signal redevient des bits', texte: `${sup === 'wifi' ? 'La puce radio' : sup === 'fibre' ? 'Une photodiode reçoit les éclats de lumière, et la puce physique' : 'La puce physique'} de ${nom(E.node)} retrouve les bits dans le signal. Elle repère le préambule (10101010…), se cale sur son rythme, puis le jette : il ne servait qu'à ça.`, bits: true, vue: { type: 'composant', comp: 'phy', L: 1 } }));
      if (E.k === 'ignore' && E.L === 2) { P.push(plan({ cle: 'ignore', titre: `${nom(E.node)} : pas pour moi`, texte: `${E.e.s} C'est la carte réseau elle-même qui compare l'adresse de destination à la sienne : la trame est jetée sans que le processeur ne soit dérangé.`, couches: E.couches, vue: { type: 'composant', comp: 'carte', L: 1 }, fin: 'ignore' })); return P; }
      if (nv('carte-in')) P.push(plan({ cle: 'carte-in', titre: 'La carte vérifie l\'adresse et le CRC', texte: `La carte lit les 6 premiers octets : l'adresse de destination ${p && p.eth ? p.eth.dst === MAC.BCAST ? 'ff:ff:ff:ff:ff:ff, « tout le monde »' : p.eth.dst : ''}. ${p && p.eth && p.eth.dst === MAC.BCAST ? 'Une trame pour tout le monde est toujours gardée.' : 'C\'est la sienne : elle garde la trame.'} Puis elle recalcule le CRC sur tout ce qu'elle a reçu et le compare à celui qui est arrivé : identiques, la trame est intacte.`, champs: champs(b, ['fcs']), couches: (E.couches || []).concat([{ k: 'crc', L: 2, r: 1.5, t: 'CRC' }]), vue: { type: 'composant', comp: 'carte', L: 1 } }));
      if (nv('irq')) P.push(plan({ cle: 'irq', titre: 'Une interruption réveille le processeur', texte: 'La carte copie la trame dans la mémoire de la machine (DMA), puis lève une interruption : un signal électrique qui fait lâcher au processeur ce qu\'il faisait. Le pilote de la carte récupère la trame et la confie au noyau.', vue: { type: 'composant', comp: 'pilote', L: 2 } }));
      return P;
    };

    /* ---- chaque sorte d'étape du journal ---- */
    this.etape = (E) => {
      const n = sim.noeuds.get(E.node), g = genre(n), e = E.e, p = E.p, k = e.k, b = E.b, P = [];
      const base = (o) => plan(Object.assign({ cle: k + '|' + g + '|' + (e.dir || '') + '|' + (E.phase || ''), titre: e.s, texte: '', plus: e.x, couches: E.couches, table: table(sim, e), vue: { type: 'etage', L: E.L } }, o));
      const T = (titre, texte, o) => P.push(base(Object.assign({ titre, texte }, o)));
      switch (k) {
        case 'app':
          if (e.dir === 'up') T(`${n.nom} : le programme reçoit`, e.s + ' Le programme dormait, bloqué dans un appel read() ou recv() ; le noyau vient de le réveiller avec les données.');
          else T(e.node === V.origine ? `${V.prog} écrit son message` : `${n.nom} : le programme répond`, e.s + (nv('app-down') ? ' Ce message n\'est que du contenu : du texte, des octets. Il ne sait rien des adresses, des câbles, des routeurs. Tout cela, ce sont les couches du dessous qui vont s\'en charger.' : ''), { champs: champs(b, ['http', 'dns', 'dhcp', 'data', 'tls']) });
          break;
        case 'seg': {
          const f = p && p.tcp ? p.tcp.flags : '', syn = f.includes('S'), vide = !(p && p.data && p.data.length);
          T(e.s, (nv('tcp-entete') ? 'TCP ajoute son en-tête de 20 octets ou plus : le port source et le port de destination (pour retrouver le bon programme à l\'arrivée), un numéro de séquence (pour remettre les morceaux dans l\'ordre), un numéro d\'acquittement (pour dire ce qu\'on a bien reçu), des drapeaux et une fenêtre (combien on peut encore recevoir). ' : '') + (syn && !f.includes('A') ? 'Le drapeau SYN demande l\'ouverture d\'une connexion.' : syn ? 'SYN+ACK : le serveur accepte, et demande confirmation à son tour.' : vide && f.includes('A') && !f.includes('F') ? 'Un simple accusé de réception : le noyau l\'envoie tout seul, le programme n\'en sait rien.' : f.includes('F') ? 'Le drapeau FIN annonce : « je n\'ai plus rien à envoyer ».' : 'Les données du programme voyagent dans ce segment.'), { champs: champs(b, ['tcp']), vue: { type: 'etage', L: 4 } });
          break;
        }
        case 'udp': T(e.s, (nv('udp-entete') ? 'UDP ajoute un en-tête de 8 octets seulement : port source, port de destination, longueur et somme de contrôle. Pas de connexion, pas d\'accusé de réception : le message part, et c\'est tout. ' : '') + (e.dir === 'up' ? '' : 'Le port de destination dit quel programme doit le recevoir de l\'autre côté.'), { champs: champs(b, ['udp']), vue: { type: 'etage', L: 4 } }); break;
        case 'etat': T(e.s, nv('tcp-etat') ? 'TCP tient une fiche pour chaque connexion, avec son état. Il ne fait confiance à rien : chaque étape doit être confirmée par l\'autre côté avant de passer à la suivante.' : '', { vue: { type: 'etage', L: 4 } }); break;
        case 'icmp':
          if (e.dir === 'down' && e.node === V.origine) T(`${V.prog} fabrique sa question`, `${e.s} Le message ICMP tient en 8 octets d'en-tête : le type (8 = « demande d'écho »), un code, une somme de contrôle, un identifiant (qui dit à quel ping appartient la réponse) et un numéro d'ordre. Derrière viennent 56 octets de données ; ping y écrit l'heure de départ, pour calculer le temps du trajet au retour. ICMP ne passe pas par la couche 4 : il n'a ni port ni connexion, il sera posé directement dans IP. Tout cela se passe encore dans la mémoire du programme.`, { champs: champs(b, ['icmp']), vue: { type: 'composant', comp: 'processus', L: 7 } });
          else if (e.dir === 'up' && E.p && E.p.icmp && (E.p.icmp.type === 8 || E.p.icmp.type === 128)) T(`${n.nom} répond, sans réveiller aucun programme`, `${e.s} Le noyau garde les mêmes données et le même numéro, change le type 8 (question) en 0 (réponse), échange les adresses et recalcule la somme de contrôle.`, { vue: { type: 'etage', L: 3 } });
          else if (e.dir === 'up' && E.p && E.p.icmp && (E.p.icmp.type === 0 || E.p.icmp.type === 129)) T('La réponse revient à ping', `${e.s} Le noyau retrouve la prise de ping grâce à l'identifiant ICMP et y dépose la réponse. ping dormait dans un appel recvmsg() : il se réveille, lit l'heure de départ qu'il avait écrite dans les données, la compare à l'heure actuelle, et affiche le temps du voyage aller-retour.`, { vue: { type: 'etage', L: 3 } });
          else T(e.s, '', { vue: { type: 'etage', L: 3 } });
          break;
        case 'route':
          if (e.table && !e.table.some(r => r.hit)) { T('Aucune route : le paquet ne partira pas', `${e.s} Le noyau ne peut pas deviner : sans ligne qui convient, et sans route « par défaut », il refuse. L'appel système du programme échoue avec l'erreur « Network is unreachable » (réseau inaccessible), et c'est elle que le programme affiche. Rien n'est parti sur le câble.`, { vue: { type: 'etage', L: 3 }, fin: 'jete' }); break; }
          T('Par où passer ? La table de routage', `${e.s} ${nv('route') ? 'Le noyau parcourt sa table de routage et garde la ligne la plus précise qui contient l\'adresse de destination (le « plus long préfixe »). Elle donne deux choses : la carte par laquelle sortir, et à qui remettre le paquet (directement au destinataire, ou à un routeur).' : ''}`, { vue: { type: 'etage', L: 3 } });
          if (E.ipNeuf) P.push(plan({ cle: 'ip-entete', titre: 'IP écrit son en-tête', texte: `Maintenant que la sortie est connue, IP pose son en-tête de 20 octets autour du message : la version (4), la longueur, un TTL de ${p && p.ip ? p.ip.ttl : 64} (le nombre de routeurs que le paquet pourra encore traverser), le protocole qu'il transporte, l'adresse de départ, l'adresse d'arrivée, et une somme de contrôle de l'en-tête.`, champs: champs(b, ['ip', 'ip6']), couches: E.couchesIP, vue: { type: 'etage', L: 3 } }));
          break;
        case 'arpcache': T('À quelle carte remettre le paquet ?', `${e.s} ${nv('arpcache') ? 'Sur le câble, on ne s\'adresse pas à une adresse IP mais à une carte réseau, avec son adresse MAC. Le noyau regarde dans son cache ARP, la liste des voisins dont il connaît déjà la carte.' : ''}`, { vue: { type: 'etage', L: 2 } }); break;
        case 'arp': T(e.s, nv('arp-' + (p && p.arp ? p.arp.op : 0)) ? (p && p.arp && p.arp.op === 1 ? 'Le message ARP tient en 28 octets : « je suis telle IP, telle carte ; qui a cette IP ? ». Il ne passe pas par IP : il est mis directement dans une trame Ethernet, adressée à tout le monde. Toutes les machines du réseau local vont la recevoir.' : 'La réponse ARP part directement vers la carte de celui qui a posé la question : plus besoin de crier.') : '', { champs: champs(b, ['arp']), vue: { type: 'etage', L: 3 } }); break;
        case 'trame': T('La trame Ethernet', `${e.s} ${nv('trame') ? 'L\'en-tête Ethernet fait 14 octets : l\'adresse MAC de destination, l\'adresse MAC source, et le type de ce qu\'il y a dedans (0x0800 pour IPv4, 0x0806 pour ARP). Il ne sert que sur ce câble-ci : à chaque routeur, il sera jeté et refait.' : ''}`, { champs: champs(b, ['eth']), vue: { type: 'etage', L: 2 } }); break;
        case 'recue': T(`${n.nom} ouvre la trame`, `${e.s} ${nv('recue') ? 'Le noyau lit le champ Type de l\'en-tête Ethernet : il dit à qui passer le contenu. 0x0800, c\'est de l\'IPv4 : au tour de la couche 3. 0x0806, c\'est de l\'ARP.' : ''}`, { vue: { type: 'etage', L: 2 } }); break;
        case 'local': T(`${n.nom} : c'est bien pour moi`, `${e.s} ${nv('local') ? 'IP vérifie que l\'adresse de destination est l\'une des siennes et que la somme de contrôle de l\'en-tête est juste. Puis il lit le champ Protocole, qui dit à qui remettre le contenu : 1 pour ICMP, 6 pour TCP, 17 pour UDP.' : ''}`, { vue: { type: 'etage', L: 3 } }); break;
        case 'port': T(`Le port ${e.port || ''} : quel programme attend ?`, `${e.s} ${nv('port') ? 'Le noyau cherche la prise (socket) qui correspond au port de destination, y dépose les données, et réveille le programme qui attendait dessus.' : ''}`, { vue: { type: 'etage', L: 4 } }); break;
        case 'relaie': T(`${n.nom} fait suivre : le TTL baisse de 1`, `${e.s} ${nv('relaie') ? 'Le paquet n\'est pas pour ce routeur : il le fait suivre. Il baisse le TTL de 1 (à 0, le paquet serait détruit : impossible de tourner en rond sans fin) et recalcule la somme de contrôle de l\'en-tête IP, puisqu\'il vient de le modifier. Les adresses IP, elles, ne changent pas.' : ''}`, { vue: { type: 'etage', L: 3 } }); break;
        case 'cam': T(`${n.nom} apprend une adresse`, `${e.s} ${nv('cam') ? 'Le switch lit l\'adresse source de chaque trame qui entre et note la prise par laquelle elle est arrivée. Il se fabrique ainsi, tout seul, la carte de qui est branché où.' : ''}`, { vue: { type: 'composant', comp: 'asic', L: 2 } }); break;
        case 'commute': T(`${n.nom} choisit une seule prise`, `${e.s} ${nv('commute') ? 'La puce du switch (un circuit fait pour ça, l\'ASIC) cherche l\'adresse de destination dans sa table en quelques nanosecondes. La trame ne sortira que par cette prise : les autres machines ne la verront jamais.' : ''}`, { vue: { type: 'composant', comp: 'asic', L: 2 } }); break;
        case 'inonde': T(`${n.nom} copie la trame partout`, `${e.s} ${nv('inonde') ? 'Une adresse qu\'il ne connaît pas, ou une trame pour tout le monde : le switch la recopie sur toutes ses autres prises. Seule la bonne carte la gardera.' : ''}`, { vue: { type: 'composant', comp: 'asic', L: 2 } }); break;
        case 'hub': T(`${n.nom} répète tout`, e.s, { vue: { type: 'composant', comp: 'phy', L: 1 } }); break;
        case 'nat': T(`${n.nom} change l'adresse : la traduction (NAT)`, `${e.s} ${nv('nat') ? 'Les adresses privées (192.168…, 10…) ne sortent jamais sur Internet. La box remplace l\'adresse de départ par la sienne, note l\'échange dans sa table, et fera l\'inverse sur la réponse.' : ''}`, { vue: { type: 'etage', L: 3 } }); break;
        case 'pare': T(`Le pare-feu de ${n.nom} décide`, `${e.s} ${nv('pare') ? 'Le noyau passe le paquet devant ses règles, une par une, dans l\'ordre. La première qui correspond décide : laisser passer, ou jeter.' : ''}`, { vue: { type: 'etage', L: 3 } }); break;
        case 'jete': case 'perdu': T(e.s, nv('jete-' + g) ? 'Le paquet s\'arrête ici. Personne n\'est forcément prévenu : c\'est à l\'expéditeur de s\'apercevoir qu\'il n\'a pas de réponse.' : '', { fin: 'jete' }); break;
        case 'arpfile': T(e.s, nv('arpfile') ? 'Pendant la question ARP, le paquet attendait dans une petite file du noyau. Maintenant que la carte du voisin est connue, il repart là où il s\'était arrêté.' : '', { vue: { type: 'etage', L: 2 } }); break;
        case 'arpmaj': T(e.s, nv('arpmaj') ? 'Le noyau garde cette correspondance quelques minutes dans son cache ARP : les prochains paquets n\'auront pas besoin de redemander.' : '', { vue: { type: 'etage', L: 2 } }); break;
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
    const mes = [], fils = new Map(); let fin = false, n = 0;
    for (let i = debut + 1; i < b0 + j.length && n < (o.max || 6000); i++) {
      const e = ev(i); if (!e) continue;
      if (e.k === 'cmd' && e.term === c.term) break;
      if (e.k === 'tty' && e.term === c.term) { if (e.invite) fin = true; else if (!fin) V.sortie.push({ txt: e.txt, ex: e.ex }); continue; }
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
    const N = new Narrateur(sim, V), plans = V.plans, ph = {};
    const pousser = (P, E) => { for (const x of P) { x.node = E ? E.node : V.origine; x.phase = E ? E.phase : 'cmd'; x.jid = E ? E.jid : 0; x.i = E ? E.e.i : c.i; x.t = E ? E.e.t : c.t; if (!x.couches && E) x.couches = E.couches; plans.push(x); } };
    const ajoutePhase = (k, idx) => { if (!k || ph[k] !== undefined) return; ph[k] = idx; V.phases.push({ k, nom: PHASES[k] || k, plan: idx }); };
    ajoutePhase('cmd', 0); pousser(N.cmd({ node: c.node, e: c }), null);
    const dejaAppel = new Set(), ipFait = new Set(), sortieJ = new Map(), arriveJ = new Set();
    let precApp = false;
    for (const g of ordre) {
      const e = g.e, node = sim.noeuds.get(e.node); if (!node) continue; V.noeuds.add(e.node);
      const bytes = e.bytes || (() => { for (const x of mes) if (x.jid === e.jid && x.bytes && x.i >= e.i) return x.bytes; for (let q = mes.length - 1; q >= 0; q--) if (mes[q].jid === e.jid && mes[q].bytes && mes[q].i <= e.i) return mes[q].bytes; return null; })();
      const p = lire(bytes), k = phase(p) || (e.k === 'app' ? 'donnees' : null);
      const E = { e, evs: g.evs, node: e.node, k: e.k, L: e.L, dir: e.dir, jid: e.jid, b: bytes, p, phase: k, vers: g.evs.map(x => x.vers).filter(Boolean) };
      if (e.lien) { E.lien = sim.liens.get(e.lien); V.liens.add(e.lien); for (const v of E.vers) V.noeuds.add(v); }
      /* Les enveloppes visibles : à la descente, de la couche de l'étape vers le haut ; à la montée, ce qui n'est pas encore ouvert. */
      const sw = !hote(node);
      /* Né ici ? (pas reçu d'ailleurs) : alors c'est ici qu'IP écrit son en-tête, juste après le choix de la route. */
      if (e.k === 'route' && p && p.ip && !ipFait.has(e.jid) && hote(node) && e.dir !== 'up' && !mes.some(x => x.jid === e.jid && x.node === e.node && x.dir === 'up' && x.i < e.i)) { E.ipNeuf = true; E.couchesIP = enveloppes(sim, p, 3); }
      const jq = e.k === 'tx' || e.k === 'perdu' || sw ? null : e.dir === 'up' ? ({ recue: 2, ignore: 2, local: 3, nat: 3, pare: 3, jete: 2, arpmaj: 3.5 }[e.k] || (e.L === 3 ? 3.5 : e.L)) : e.k === 'route' ? (E.ipNeuf ? 3.5 : 3) : e.k === 'icmp' || e.k === 'arp' ? 3.5 : e.k === 'arpcache' || e.k === 'arpfile' || e.k === 'relaie' || e.k === 'nat' || e.k === 'pare' ? 3 : e.k === 'app' ? 7 : e.L === 1 ? null : e.L;
      E.couches = enveloppes(sim, p, jq); if (E.ipNeuf || e.k === 'relaie') ipFait.add(e.jid);
      /* Un message qui n'a jamais été mis en octets (pas de route, par exemple) : on le dessine quand même. */
      if (!p && (e.k === 'icmp' || mes.some(x => x.jid === e.jid && x.k === 'icmp'))) E.couches = [{ k: 'icmp', L: 3, r: 3.5, t: 'ICMP · demande d\'écho' }];
      const debutPlans = plans.length;
      /* L'arrivée sur une machine : on montre d'abord le chemin du signal à travers la carte. */
      const cleA = e.jid + '@' + e.node;
      if (!arriveJ.has(cleA) && e.dir !== 'down' && (e.k === 'recue' || e.k === 'ignore' || ((e.k === 'cam' || e.k === 'commute' || e.k === 'inonde') && sw))) { arriveJ.add(cleA); const s = sortieJ.get(e.jid); E.supArrivee = s && s.type; pousser(N.arrivee(Object.assign({}, E, { couches: enveloppes(sim, p, null) })), E); }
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
      if (e.k === 'tx' || e.k === 'perdu' && e.lien) { if (E.lien) sortieJ.set(e.jid, E.lien); pousser(N.emission(E), E); }
      else pousser(N.etape(E), E);
      if (E.appel === 'icmp') pousser(N.appel(E, 'icmp'), E);
      ajoutePhase(k, debutPlans);
    }
    /* Une commande qui ne sort pas de la machine : on montre ce qu'elle lit dans le noyau. */
    if (!mes.length) pousser(local(sim, V, c), null);
    /* Le résultat à l'écran. */
    const txt = V.sortie.map(x => x.txt).join('').replace(/\x1b\[[\d;]*[A-Za-z]/g, '').replace(/\s+$/, '');
    ajoutePhase('sortie', plans.length);
    plans.push({ cle: 'sortie', nouveau: true, node: V.origine, phase: 'sortie', titre: txt ? 'Le résultat s\'affiche dans votre terminal' : 'La commande est terminée', texte: txt ? `Le programme ${V.prog} écrit ses lignes. Le terminal les affiche. ${mes.length ? 'Tout ce que vous venez de suivre tient dans ces quelques lignes.' : ''}` : `${V.prog} n'affiche rien : sous Linux, une commande qui réussit se tait souvent.`, tty: txt, vue: { type: 'composant', comp: 'ecran', L: 7 }, i: c.i, t: c.t });
    /* Numéroter, et marquer les plans qui répètent quelque chose de déjà expliqué. */
    const deja = new Set();
    plans.forEach((x, i) => { x.n = i; if (x.nouveau !== false) { const cl = x.cle + '|' + (x.texte ? 't' : ''); x.nouveau = !deja.has(cl) || !!(x.table && x.table.lignes.length) && !deja.has(cl + '|table'); deja.add(cl); if (x.table) deja.add(cl + '|table'); } });
    V.machines = [...V.noeuds]; V.liens = [...V.liens];
    return V;
  }

  /* Les commandes qui ne sortent pas de la machine : où vont-elles chercher leur réponse ? */
  const LOCALES = [
    [/^(ip\s+(-\w+\s+)*(r|ro|route)\b|route\b|netstat\s+-\w*r)/, 3, 'la table de routage', 'Elle demande au noyau sa table de routage : la liste des réseaux qu\'il sait joindre, et par où.'],
    [/^(ip\s+(-\w+\s+)*(n|neigh)\b|arp\b)/, 2, 'le cache ARP', 'Elle demande au noyau son cache ARP : les voisins dont il connaît la carte réseau.'],
    [/^(ip\s+(-\w+\s+)*(a|addr|address|l|link)\b|ifconfig\b|ipconfig\b|iwconfig\b)/, 2, 'les cartes réseau', 'Elle demande au noyau la liste de ses cartes réseau, avec leurs adresses MAC et IP, et leur état.'],
    [/^(ss\b|netstat\b)/, 4, 'les prises ouvertes', 'Elle demande au noyau la liste des prises (sockets) ouvertes : quels programmes écoutent, sur quels ports, et avec qui ils parlent.'],
    [/^(iptables|ip6tables|nft|ufw)\b/, 3, 'les règles du pare-feu', 'Elle lit ou change les règles du pare-feu, rangées dans le noyau (Netfilter).'],
    [/^show\s+mac/, 2, 'la table des adresses MAC', 'La console demande à la puce du switch ce qu\'elle a appris : quelle carte est derrière quelle prise.'],
  ];
  function local(sim, V, c) {
    const l = String(c.cmd || '').trim().replace(/^sudo\s+/, ''), m = LOCALES.find(x => x[0].test(l)), n = sim.noeuds.get(c.node), mod = /\b(add|del|delete|flush|replace|change|set|-A|-I|-D|-F)\b/.test(l);
    if (!m) return [{ cle: 'rien', nouveau: true, titre: 'Rien ne part sur le réseau', texte: `${V.prog} travaille sans le réseau : il lit des fichiers, calcule, écrit. Rien ne descend sous la couche 7, aucune trame ne quitte ${n ? n.nom : 'la machine'}.`, vue: { type: 'composant', comp: 'processus', L: 7 } }];
    return [
      { cle: 'appel-noyau', nouveau: true, titre: `${V.prog} interroge le noyau`, texte: `${m[3]} ${/^ip\b|^ss\b/.test(l) ? 'Le programme passe par un canal spécial du noyau, Netlink : une prise qui ne sort jamais de la machine.' : /^(route|netstat|arp|ifconfig)\b/.test(l) ? 'Ce vieux programme lit des fichiers que le noyau fabrique à la volée, dans /proc/net.' : ''}`, vue: { type: 'composant', comp: 'appel', L: 7 } },
      { cle: 'table-noyau', nouveau: true, titre: mod ? `Le noyau modifie ${m[2]}` : `Le noyau lit ${m[2]}`, texte: mod ? `Le noyau change ${m[2]} tout de suite. Les prochains paquets en tiendront compte. Aucune trame n'est partie : c'est un réglage de la machine.` : `Le noyau recopie ${m[2]} vers le programme. Aucune trame ne part sur le câble : tout se passe dans la machine, couche ${m[1]}.`, vue: { type: 'etage', L: m[1] } },
    ];
  }

  RX.voyage = { construire, PHASES, NOMS, enveloppes, phase, genre };
})();

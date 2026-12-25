/* « Pourquoi cette ligne ? » : chaque ligne que le réseau fait apparaître dans le terminal (ping, traceroute…) arrive
   avec ses données (ex : paquet, TTL, horaires). Un clic sur la ligne l'explique morceau par morceau, en s'appuyant
   sur le journal de la simulation : routeurs traversés, ARP, temps d'aller-retour. On peut ensuite revoir le voyage. */
(function () {
  'use strict';
  const RX = globalThis.RX, el = RX.el;
  const ms = t => (Math.round(t * 1000) / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 3 });

  /* Ce que le journal sait d'un trajet (jid) : par où il est passé, qui l'a relayé, s'il a fallu un ARP. */
  const enquete = (sim, jid) => {
    const E = jid ? sim.journal.filter(e => e.jid === jid) : [], nom = id => (sim.noeuds.get(id) || { nom: id }).nom;
    const relais = E.filter(e => e.k === 'relaie').map(e => ({ nom: nom(e.node), ttl: +((/TTL (\d+)/.exec(e.x || '') || [])[1]) + 1 }));
    return { E, debut: E[0], de: E[0] && nom(E[0].node), relais, arp: E.some(e => e.k === 'arpcache' && e.hit === false), connu: E.length > 0 };
  };
  const qui = (sim, ip) => { for (const n of sim.noeuds.values()) if (n.ifs && [...n.ifs.values()].some(f => (f.addrs || []).some(a => a.ip === ip))) return n; return null; };
  const nomIP = (sim, ip) => { const n = qui(sim, ip); return n ? `${n.nom} (${ip})` : ip; };
  const systeme = n => !n ? null : n.os === 'windows' ? ['Windows', 128] : n.type === 'routeur' || n.type === 'switch' || n.routeur ? ['un routeur', 255] : ['Linux', 64];
  const liste = L => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' et ' + L[L.length - 1];

  /* Chaque explication : des morceaux de la ligne (texte exact, couche, phrase), puis des remarques et des boutons. */
  const EXPLIQUER = {
    'ping-tete'(ex, sim) {
      const ent = ex.v === 6 ? 48 : 28, M = [[`PING ${ex.nom}`, 7, 'La commande démarre et rappelle qui vous voulez interroger.']];
      if (ex.nom !== ex.dst) M.push([`(${ex.dst})`, 7, `Les paquets ne connaissent que les adresses : le nom ${ex.nom} a d'abord été traduit en ${ex.dst}${ex.via === 'hosts' ? ', grâce au fichier /etc/hosts' : ex.via === 'dns' ? ', en demandant au serveur DNS' : ex.via === 'cache' ? ' (la réponse était déjà en mémoire)' : ''}.`]);
      else M.push([`(${ex.dst})`, 3, 'Vous avez donné directement l\'adresse IP : pas besoin de traduction.']);
      M.push([`${ex.taille}(${ex.taille + ent})`, 3, `Chaque question transporte ${ex.taille} octets de données. Avec l'en-tête ICMP (8 octets) et l'en-tête IP (${ent - 8} octets), chaque paquet pèse ${ex.taille + ent} octets.`]);
      return { M, plus: ['Cette ligne s\'affiche avant même que la première question parte. La suite arrive au rythme des réponses : une question par seconde.'] };
    },
    'ping-rep'(ex, sim) {
      const q = enquete(sim, ex.jq), r = enquete(sim, ex.jid), n = qui(sim, ex.src), [os, ttl0g] = systeme(n) || ['', 0];
      const k = r.connu ? r.relais.length : null, ttl0 = k !== null ? ex.ttl + k : [64, 128, 255].find(x => x >= ex.ttl), hop = ttl0 - ex.ttl;
      const M = [
        [`${ex.taille} bytes`, 3, `La taille du message ICMP reçu : 8 octets d'en-tête et ${ex.taille - 8} octets de données, les mêmes que dans la question. La réponse renvoie tout à l'identique ; le paquet IP complet fait ${ex.taille + (ex.v === 6 ? 40 : 20)} octets.`],
        [`from ${ex.src}`, 3, ex.src === ex.dst ? `L'adresse source du paquet de réponse : c'est bien ${nomIP(sim, ex.src)}, la machine que vous avez interrogée, qui répond.` : `L'adresse source de la réponse : ${nomIP(sim, ex.src)}. Ce n'est pas l'adresse visée (${ex.dst}) : une machine répond à sa place, ou une traduction d'adresse (NAT) est passée par là.`],
        [`icmp_seq=${ex.seq}`, 3, `Le numéro de la question. ping numérote chaque « tu es là ? » pour reconnaître sa réponse : celle-ci répond à la question n° ${ex.seq}. Un numéro qui manque, c'est une question ou une réponse perdue.`],
        [`ttl=${ex.ttl}`, 3, (n ? `${n.nom} a envoyé sa réponse avec un TTL de ${ttl0}${ttl0 === ttl0g ? `, la valeur de départ habituelle pour ${os}` : ''}. ` : `La réponse est partie avec un TTL de ${ttl0} (valeur de départ habituelle). `) + (hop === 0 ? 'Aucun routeur sur le chemin du retour : le TTL arrive intact.' : r.connu && r.relais.length ? `Chaque routeur traversé au retour l'a baissé de 1 : ${liste(r.relais.map(x => x.nom))}. ${ttl0} − ${hop} = ${ex.ttl}.` : `${hop} routeur${hop > 1 ? 's l\'ont' : ' l\'a'} baissé de 1 en chemin : ${ttl0} − ${hop} = ${ex.ttl}.`)],
        [/time=\S+ ms/, 7, `Le temps d'aller-retour : la question est partie à t = ${ms(ex.t0)} ms, la réponse est arrivée à t = ${ms(ex.t1)} ms. Tout est compris : la descente dans les couches, les câbles, les switchs, les routeurs, et le temps de réponse de ${n ? n.nom : 'la machine'}.`]];
      const plus = []; if (q.arp || r.arp) plus.push(`Cette fois, il a d'abord fallu demander une adresse MAC (ARP)${q.arp ? '' : ' au retour'} : la question a attendu la réponse ARP avant de partir. C'est pour ça que le premier ping est souvent plus lent que les suivants.`);
      if (q.connu && r.connu) { const aller = [q.de, ...q.relais.map(x => x.nom), n && n.nom].filter(Boolean), retour = [r.de, ...r.relais.map(x => x.nom), q.de].filter(Boolean); plus.push(`Le chemin : à l'aller ${aller.join(' → ')} ; au retour ${retour.join(' → ')}.`); }
      return { M, plus, revoir: [['Revoir la question', ex.jq], ['Revoir la réponse', ex.jid]] };
    },
    'ping-err'(ex, sim) {
      const n = qui(sim, ex.src), moi = n && sim.journal.find(e => e.jid === ex.jq), lui = n ? n.nom : ex.src, q = enquete(sim, ex.jq), soi = moi && n && moi.node === n.id;
      const T = ex.type === 11 ? `Le TTL de votre paquet est tombé à 0 chez ${lui} : il a traversé trop de routeurs, sans doute une boucle de routage${q.relais.length > 3 ? ` (il est passé par ${q.relais.slice(0, 6).map(x => x.nom).join(', ')}…)` : ''}. ${lui} l'a détruit et vous prévient avec un message ICMP « Time exceeded » (type 11).`
        : ex.type === 5 ? `${lui} vous signale un meilleur chemin (ICMP « Redirect ») : la prochaine fois, passez directement par l'autre routeur. Votre paquet, lui, a bien été transmis.`
        : ex.type === 3 || ex.type === 1 ? ({ 0: `${lui} n'a aucune route vers ${ex.dst} : il ne sait pas où envoyer le paquet, alors il le jette et vous prévient (ICMP type 3, code 0, « réseau injoignable »).`,
          1: `${soi ? 'C\'est votre propre machine qui vous prévient' : `Ce n'est pas ${ex.dst} qui répond, c'est ${lui}`} : ${soi ? 'elle' : 'il'} devait remettre le paquet à ${ex.dst} sur ${soi ? 'son' : 'son propre'} réseau local, a demandé son adresse MAC (ARP) trois fois… et personne n'a répondu. La machine est éteinte, débranchée, ou l'adresse est fausse (ICMP « hôte injoignable »).`,
          3: `Le paquet est bien arrivé à ${lui}, mais aucun programme n'y attend ce genre de message (ICMP « port injoignable »).`,
          4: `Le paquet est trop gros pour la suite du chemin (MTU ${ex.mtu}) et il est marqué « ne pas fragmenter » : ${lui} le jette et vous indique la taille maximale.`,
          13: `Un pare-feu, chez ${lui}, a refusé votre paquet et a eu la politesse de vous prévenir (ICMP « filtré »).`, 10: `Un pare-feu, chez ${lui}, a refusé votre paquet (ICMP « interdit »).` }[ex.code] || `${lui} renvoie un message ICMP d'erreur (type ${ex.type}, code ${ex.code}).`) : `Message ICMP type ${ex.type}.`;
      return { M: [[`From ${ex.src}`, 3, `Ce message ne vient pas forcément de la machine visée : c'est l'adresse de celui qui signale le problème, ${nomIP(sim, ex.src)}.`], [`icmp_seq=${ex.seq}`, 3, `La question concernée : la n° ${ex.seq}. Le message d'erreur contient une copie du début de votre paquet, c'est ainsi que ping sait de quelle question il s'agit.`], [/(Destination|Time|Redirect|Frag|Packet).*$/, 3, T]], plus: [], revoir: [['Revoir le paquet', ex.jq], ['Revoir le message d\'erreur', ex.jid]] };
    },
    'ping-bilan'(ex) {
      const p = ex.env ? Math.round((1 - ex.recu / ex.env) * 100) : 0;
      return { M: [[/--- .* ---/, 7, 'Le bilan, affiché quand ping a fini (après -c questions) ou quand vous l\'arrêtez avec Ctrl+C.'], [/\d+ packets transmitted/, 3, `${ex.env} question${ex.env > 1 ? 's' : ''} envoyée${ex.env > 1 ? 's' : ''}…`], [/\d+ received/, 3, `… ${ex.recu} réponse${ex.recu > 1 ? 's' : ''} reçue${ex.recu > 1 ? 's' : ''}${ex.err ? `, et ${ex.err} message${ex.err > 1 ? 's' : ''} d'erreur ICMP` : ''}.`], [/\d+% packet loss/, 3, p ? `${p} % des questions sont restées sans réponse.` : 'Aucune perte : toutes les questions ont eu leur réponse.'], [/time \d+ms/, 7, `La durée totale de la commande (${ex.duree} ms), attente entre les questions comprise : une seconde par défaut.`]], plus: [] };
    },
    'ping-rtt'(ex) {
      return { M: [[/[\d.]+\/[\d.]+\/[\d.]+\/[\d.]+ ms/, 7, `Dans l'ordre : le temps d'aller-retour le plus court, la moyenne, le plus long, et l'écart moyen (mdev). Plus l'écart est grand, plus le délai varie d'une question à l'autre : c'est la « gigue », l'ennemie des appels vidéo.`]], plus: [] };
    },
    enetunreach(ex) {
      return { M: [[/Network is unreachable/, 3, `Votre machine n'a même pas essayé d'envoyer le paquet : aucune ligne de sa table de routage ne correspond à ${ex.dst}, et elle n'a pas de passerelle par défaut. Regardez sa table avec ip route.`]], plus: ['Aucun paquet n\'est sorti : l\'erreur vient de votre propre machine, avant même la couche 2.'], revoir: [['Revoir la décision', ex.jq]] };
    },
    'trace-tete'(ex) {
      return { M: [[/traceroute to \S+/, 7, 'La cible du voyage.'], [/\d+ hops max/, 3, `traceroute envoie des sondes de plus en plus « vivaces » : TTL 1, puis 2, puis 3… et s'arrête au plus tard à ${ex.max}. Chaque routeur qui fait tomber une sonde à 0 se dénonce : c'est ainsi qu'on découvre le chemin.`], [/60 byte packets/, 3, `Chaque sonde pèse 60 octets. Il y en a ${ex.q} par étape, pour mesurer trois fois le temps.`]], plus: [] };
    },
    trace(ex, sim) {
      const S = ex.sondes.filter(Boolean), r = S[0], n = r && qui(sim, r.ip), lui = n ? n.nom : r && r.ip;
      if (!r) return { M: [[/\*.*$/, 3, `Aucune réponse aux sondes de TTL ${ex.ttl} avant la fin de l'attente (5 secondes chacune). Le routeur à cette distance ne répond pas aux sondes, un pare-feu les bloque, ou le paquet s'est perdu en route.`]], plus: [] };
      const arrive = ex.fin && (r.ip === ex.dst || r.type === 0 || r.type === 3);
      const M = [[new RegExp('^\\s*' + ex.ttl + '\\b'), 3, `Étape ${ex.ttl} : des sondes envoyées avec un TTL de ${ex.ttl}, ${ex.ttl === 1 ? 'qui ne pouvaient franchir aucun routeur' : ex.ttl === 2 ? 'qui ne pouvaient franchir qu\'un seul routeur' : `qui ne pouvaient franchir que ${ex.ttl - 1} routeurs`}.`],
        [r.ip, 3, arrive ? `Cette fois, c'est la destination elle-même, ${nomIP(sim, r.ip)}, qui répond : la sonde est arrivée au bout. ${ex.icmp ? 'Elle répond à la question ICMP comme à un ping.' : 'Personne n\'y écoute le port UDP choisi, alors elle répond « port injoignable » : c\'est le signal de fin pour traceroute.'}` : `${nomIP(sim, r.ip)} est le ${ex.ttl === 1 ? 'premier' : ex.ttl + 'e'} routeur du chemin. Il a reçu la sonde avec un TTL de 1, l'a fait tomber à 0, l'a détruite, et s'est dénoncé avec un message ICMP « Time exceeded ». Son adresse est celle de la carte par laquelle la sonde est entrée chez lui.`],
        [/[\d.]+ ms.*$/, 7, `Un temps par sonde : l'aller-retour entre vous et ${lui}. ${S.length < ex.sondes.length ? 'Une étoile * marque une sonde restée sans réponse.' : 'Ils grandissent en général d\'une étape à la suivante, puisque le chemin s\'allonge.'}`]];
      return { M, plus: [], revoir: r.jid ? [['Revoir la réponse de ' + lui, r.jid]] : [] };
    },
  };

  /* Toutes les autres lignes : les règles par programme de labo/lignes.js */
  EXPLIQUER.ligne = (ex, sim, texte) => RX.lignes ? RX.lignes.expliquer(ex, sim, texte) : null;

  /* Revoir un trajet : on rembobine le lecteur jusqu'à son premier événement et on relance. */
  const revoir = (lect, jid) => { const e = lect.sim.journal.find(x => x.jid === jid); if (!e) return false; const L = lect.sim.labo; if (lect.vitesse === 3 && L && L.vitesse) L.vitesse(1); /* en « Direct », on ne verrait rien */ lect.aller(e.i); if (lect.pause) lect.basculer(); return true; };

  RX.pourquoi = function (ex, lect, texte) {
    const f = EXPLIQUER[ex.k]; if (!f) return null; let x; try { x = f(ex, lect.sim, texte); } catch (e) { console.error('pourquoi', ex.k, e); return null; } if (!x) return null;
    /* La ligne, découpée : chaque morceau expliqué prend la couleur de sa couche et un numéro. */
    const morceaux = [], vus = []; x.M.forEach(([m, c, t], i) => { const r = m instanceof RegExp ? m.exec(texte) : (k => k < 0 ? null : { index: k, 0: m })(texte.indexOf(m)); if (r && r[0] && !vus.some(([a, b]) => r.index < b && r.index + r[0].length > a)) { vus.push([r.index, r.index + r[0].length]); morceaux.push({ a: r.index, b: r.index + r[0].length, c, n: i + 1 }); } });
    morceaux.sort((p, q) => p.a - q.a); const ligne = []; let k = 0; for (const m of morceaux) { if (m.a > k) ligne.push(texte.slice(k, m.a)); ligne.push(el('span', { class: 'pq-m', style: { '--c': `var(--c${m.c})` } }, texte.slice(m.a, m.b), el('sup', {}, m.n))); k = m.b; } if (k < texte.length) ligne.push(texte.slice(k));
    const B = (x.revoir || []).filter(([, j]) => j && lect.sim.journal.some(e => e.jid === j)).map(([t, j]) => el('button', { type: 'button', class: 'btn', onclick: ev => { ev.stopPropagation(); revoir(lect, j); } }, t));
    return el('div', { class: 'tm-pq', role: 'region', 'aria-label': 'Pourquoi cette ligne ?', onclick: ev => ev.stopPropagation() },
      el('p', { class: 'pq-t' }, 'Pourquoi cette ligne ?'), el('div', { class: 'pq-l' }, ligne),
      el('ol', { class: 'pq-e' }, x.M.map(([m, c, t], i) => morceaux.some(z => z.n === i + 1) ? el('li', { value: i + 1, style: { '--c': `var(--c${c})` } }, t) : null)),
      (x.plus || []).map(p => el('p', { class: 'pq-p' }, p)), x.src ? el('p', { class: 'pq-p' }, 'D\'où ça vient : ', RX.pourquoi.origine(x.src, lect.sim, ex), '. Le Pas à pas le dessine à la fin de la commande.') : null, B.length ? el('div', { class: 'pq-b' }, B) : null);
  };
  RX.pourquoi.sait = (ex, texte, sim) => !!(ex && EXPLIQUER[ex.k]) && (ex.k !== 'ligne' || !!(RX.lignes && RX.lignes.sait(ex, texte, sim)));
  RX.pourquoi.analyser = (ex, sim, texte) => EXPLIQUER[ex.k](ex, sim, texte); /* sans affichage : pour les tests */
  /* D'où vient une information, en mots */
  const TABLES = { cartes: 'la liste des cartes réseau du noyau', routes: 'la table de routage du noyau', voisins: 'le cache ARP (la liste des voisins connus)', prises: 'la liste des ports ouverts et des connexions du noyau', cachedns: 'le cache DNS du système (les réponses gardées en mémoire jusqu\'à la fin de leur TTL)' };
  const PAQ = { dns: ['la réponse DNS', 'la question DNS'], http: ['la réponse HTTP', 'la requête HTTP'], tls: ['la négociation TLS', 'la négociation TLS'], dhcp: ['un message DHCP reçu', 'un message DHCP envoyé'], syn: ['la poignée de main TCP', 'la poignée de main TCP'], fin: ['la fermeture de la connexion TCP', 'la fermeture de la connexion TCP'], ssh: ['un message SSH du serveur', 'un message SSH'], arp: ['la réponse ARP', 'la question ARP'], q: ['la question ICMP', 'la question ICMP'], r: ['la réponse ICMP', 'la question ICMP'], err: ['un message d\'erreur ICMP', 'un message d\'erreur ICMP'], ttl: ['un message ICMP « délai dépassé »', 'une sonde'] };
  RX.pourquoi.origine = (src, sim, ex) => src.table === 'fichier' ? `le fichier ${src.fichier}` : src.table ? TABLES[src.table] : src.paquet ? (PAQ[src.paquet] || ['un paquet reçu', 'un paquet envoyé'])[src.sens === 'envoye' ? 1 : 0] : '';
})();

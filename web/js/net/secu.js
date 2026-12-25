/* Les protections d'un commutateur administrable, comme sur un Cisco Catalyst :
   - DHCP snooping : seules les prises « de confiance » ont le droit de répondre comme un serveur DHCP ;
     au passage, le switch note qui a reçu quelle adresse, sur quelle prise (la table des liaisons) ;
   - inspection ARP dynamique (DAI) : un message ARP venu d'une prise ordinaire doit correspondre à cette table ;
   - sécurité de port : une prise n'accepte que les cartes réseau qu'on lui a apprises, sinon elle se coupe.
   Les messages du journal reprennent mot pour mot ceux d'IOS : c'est eux que vous croiserez sur un vrai switch. */
(() => {
  const RX = globalThis.RX, K = RX.codec, MAC = RX.mac;
  const N = p => 'Fa0/' + p.slice(1), L = p => 'FastEthernet0/' + p.slice(1);
  const cisco = m => m.replace(/:/g, '').replace(/^(....)(....)(....)$/, '$1.$2.$3');
  const MOIS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], JOURS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const d2 = n => String(n).padStart(2, '0');
  /* « *Jan 12 09:03:41.217 » : l'étoile signale une horloge qui n'est pas réglée par NTP */
  const heure = sim => { const d = new Date((sim.date0 || 0) + sim.now); return `*${MOIS[d.getUTCMonth()]} ${d2(d.getUTCDate())} ${d2(d.getUTCHours())}:${d2(d.getUTCMinutes())}:${d2(d.getUTCSeconds())}.${String(d.getUTCMilliseconds()).padStart(3, '0')}`; };
  const courte = sim => { const d = new Date((sim.date0 || 0) + sim.now); return `${d2(d.getUTCHours())}:${d2(d.getUTCMinutes())}:${d2(d.getUTCSeconds())} UTC ${JOURS[d.getUTCDay()]} ${MOIS[d.getUTCMonth()]} ${d.getUTCDate()} ${d.getUTCFullYear()}`; };

  const S = RX.secu = {
    cisco, heure, N, L,
    etat(sw) { return sw.secu || (sw.secu = { snoop: false, snoopVlans: new Set(), daiVlans: new Set(), liaisons: new Map(), journal: [], dhcpJetes: 0, arp: { ok: 0, jetes: 0 } }); },
    port(sw, p) { const q = sw.ports[p]; return q.ps || (q.ps = { on: false, max: 1, statiques: new Set(), apprises: new Set(), sticky: false, violation: 'shutdown', compte: 0, derniere: null }); },
    noter(sw, txt) { S.etat(sw).journal.push(`${heure(sw.sim)}: ${txt}`); },
    snoopActif(sw, v) { const s = sw.secu; return !!(s && s.snoop && s.snoopVlans.has(v)); },
    /* Une liaison est-elle encore valable ? */
    liaisons(sw) { const s = S.etat(sw), now = sw.sim.now; for (const [m, b] of s.liaisons) if (b.exp <= now) s.liaisons.delete(m); return [...s.liaisons].map(([mac, b]) => Object.assign({ mac }, b)); },
    /* Une prise coupée pour faute : on oublie ce qu'elle a appris, comme le vrai switch */
    couper(sw, i, raison) { const q = sw.ports[i]; q.up = false; q.errdis = raison; for (const [k, e] of sw.cam) if (e.port === i) sw.cam.delete(k); },
    /* Rend false si la trame doit être jetée. Appelé pour chaque trame qui entre par la prise i. */
    filtrer(sw, i, f, v, dit) {
      const s = sw.secu, p = sw.ports[i], sim = sw.sim, src = f.eth.src;
      /* 1. sécurité de port : la carte qui parle est-elle connue de cette prise ? */
      if (p.ps && p.ps.on && !MAC.isGroup(src) && !p.ps.statiques.has(src) && !p.ps.apprises.has(src)) {
        const ps = p.ps;
        if (ps.statiques.size + ps.apprises.size < ps.max) ps.apprises.add(src);
        else {
          ps.compte++; ps.derniere = src;
          if (ps.violation === 'shutdown') {
            S.noter(sw, `%PM-4-ERR_DISABLE: psecure-violation error detected on ${N(i)}, putting ${N(i)} in err-disable state`);
            S.noter(sw, `%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${cisco(src)} on port ${L(i)}.`);
            S.noter(sw, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${L(i)}, changed state to down`);
            S.noter(sw, `%LINK-3-UPDOWN: Interface ${L(i)}, changed state to down`);
            S.couper(sw, i, 'psecure-violation');
            dit({ k: 'jete', s: `La carte ${src} n'est pas autorisée sur la prise ${N(i)}. ${sw.nom} coupe la prise entière : plus rien ne passe par là.`, x: `port-security : violation sur ${N(i)}, err-disabled` });
          } else {
            if (ps.violation === 'restrict') S.noter(sw, `%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${cisco(src)} on port ${L(i)}.`);
            dit({ k: 'jete', s: `La carte ${src} n'est pas autorisée sur la prise ${N(i)} : ${sw.nom} jette sa trame${ps.violation === 'restrict' ? ' et le note dans son journal' : ' sans rien dire'}.`, x: `port-security (${ps.violation}) : ${src} refusée` });
          }
          return false;
        }
      }
      if (!s) return true;
      /* 2. DHCP snooping : qui a le droit de jouer au serveur ? */
      if (S.snoopActif(sw, v) && f.ip && f.udp && (f.udp.sport === 67 || f.udp.dport === 67) && f.data && f.data.length >= 240) {
        const q = K.dhcp.decode(f.data), serveur = f.udp.sport === 67 && f.udp.dport === 68;
        if (serveur && !p.snoopConf) {
          s.dhcpJetes++;
          S.noter(sw, `%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT: DHCP_SNOOPING drop message on untrusted port, message type: DHCP${q.type || 'UNKNOWN'}, MAC sa: ${cisco(src)}`);
          dit({ k: 'jete', s: `Une réponse de serveur DHCP (DHCP${q.type}) arrive par la prise ${N(i)}, qui n'est pas « de confiance ». ${sw.nom} la jette : le faux serveur parle dans le vide.`, x: `DHCP snooping : DHCP${q.type} sur port non fiable ${N(i)}, jeté` });
          return false;
        }
        if (serveur && q.type === 'ACK') { const e = sw.cam.get(v + '|' + q.chaddr); if (e) s.liaisons.set(q.chaddr, { ip: q.yiaddr, vlan: v, port: e.port, exp: sim.now + (q.bail || 3600) * 1000, bail: q.bail || 3600 }); }
        if (serveur && q.type === 'NAK') s.liaisons.delete(q.chaddr);
        if (!serveur && q.type === 'RELEASE') s.liaisons.delete(q.chaddr);
      }
      /* 3. inspection ARP : l'expéditeur dit-il la vérité, d'après la table des liaisons ? */
      if (f.arp && s.daiVlans.has(v)) {
        if (p.arpConf) { s.arp.ok++; return true; }
        const a = f.arp, b = s.liaisons.get(a.sha), ok = b && b.ip === a.spa && b.port === i && b.vlan === v && b.exp > sim.now;
        if (!ok) {
          s.arp.jetes++;
          S.noter(sw, `%SW_DAI-4-DHCP_SNOOPING_DENY: 1 Invalid ARPs (${a.op === 2 ? 'Res' : 'Req'}) on ${N(i)}, vlan ${v}.([${cisco(a.sha)}/${a.spa}/${cisco(a.tha || '00:00:00:00:00:00')}/${a.tpa}/${courte(sim)}])`);
          dit({ k: 'jete', s: `Message ARP venu de ${N(i)} : « ${a.spa} est la carte ${a.sha} ». La table des liaisons ne dit pas ça. ${sw.nom} le jette.`, x: `DAI : ${a.spa}/${a.sha} absent des liaisons DHCP, jeté` });
          return false;
        }
        s.arp.ok++;
      }
      return true;
    },
  };
})();

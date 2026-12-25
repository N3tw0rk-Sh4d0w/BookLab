/* Séance « Attaques et défenses ».
   1. La console du switch apprend les protections de net/secu.js : ip dhcp snooping, ip arp inspection,
      switchport port-security, et les commandes show qui vont avec (dont show logging et show running-config).
   2. Le comportement scripté de la machine inconnue : il tourne tout seul, comme une scène qu'on regarde.
      Il n'y a là aucun outil à manier : le lecteur observe, repère, puis bloque. */
(() => {
  const RX = globalThis.RX, U = RX.util, S = RX.SERVICES, att = RX.att, SC = RX.secu;
  const N = p => 'Fa0/' + p.slice(1), L = p => 'FastEthernet0/' + p.slice(1);
  /* 0080.773c.510a, 00:80:77:3c:51:0a ou 00-80-77-3C-51-0A : la même carte */
  const lireMac = s => { const h = String(s || '').toLowerCase().replace(/[^0-9a-f]/g, ''); return h.length === 12 ? h.match(/../g).join(':') : null; };
  const vlans = s => { const r = new Set(); for (const b of String(s || '').split(',')) { const [a, z] = b.split('-').map(Number); if (!(a >= 1 && a <= 4094)) return null; for (let v = a; v <= (z || a); v++) r.add(v); } return r.size ? r : null; };
  const liste = set => { const t = [...set].sort((a, b) => a - b), o = []; for (let i = 0; i < t.length; i++) { let j = i; while (j + 1 < t.length && t[j + 1] === t[j] + 1) j++; o.push(j > i ? `${t[i]}-${t[j]}` : String(t[i])); i = j; } return o.join(','); };

  const C = RX.Console.prototype, avant = C.executer, compl = C.completer;
  C.executer = function (a) {
    const s = this.h, w0 = a.map(q => q.toLowerCase());
    /* « do show … » : lancer une commande du mode normal sans quitter la configuration */
    if (w0[0] === 'do' && this.mode !== 'exec') { const m = this.mode; this.mode = 'exec'; try { return this.executer(a.slice(1)); } finally { this.mode = m; } }
    const non = w0[0] === 'no', w = non ? w0.slice(1) : w0, A = non ? a.slice(1) : a, is = (i, m, n = 2) => w[i] && w[i].length >= Math.min(n, m.length) && m.startsWith(w[i]);
    const e = SC.etat.bind(null, s);
    /* « interface range Fa0/4 - 8 » (ou Fa0/4-8, Fa0/2 , Fa0/5 - 6) : la même commande sur plusieurs prises à la fois */
    if (this.plage && is(0, 'interface', 3)) this.plage = null;
    if ((this.mode === 'conf' || this.mode === 'if') && !non && is(0, 'interface', 3) && is(1, 'range', 1)) {
      const t = a.slice(2).join(' ').replace(/\s*-\s*/g, '-'), P = [];
      for (const b of t.split(/\s*,\s*/).filter(Boolean)) { const m = b.match(/(\d+)(?:-(\d+))?$/); if (!m) return '% Plage invalide (exemple : interface range Fa0/4 - 8)'; for (let i = +m[1]; i <= +(m[2] || m[1]); i++) { if (!s.ports['p' + i]) return `% Prise inconnue : Fa0/${i}`; P.push('p' + i); } }
      if (!P.length) return '% Plage invalide (exemple : interface range Fa0/4 - 8)';
      this.plage = P; this.sel = P[0]; this.mode = 'if'; return '';
    }
    if (this.mode === 'if' && this.plage && !['exit', 'end'].some(x => w0[0] && x.startsWith(w0[0]) && w0[0].length >= 2) && w0[0] !== 'do') {
      const P = this.plage, sorties = []; this.plage = null;
      try { for (const q of P) { this.sel = q; const r = this.executer(a); if (r && !sorties.includes(r)) sorties.push(r); if (this.mode !== 'if') break; } } finally { if (this.mode === 'if') { this.plage = P; this.sel = P[0]; } }
      return sorties.join('\n');
    }
    if (this.plage && this.mode === 'if' && ['exit', 'end'].some(x => w0[0] && x.startsWith(w0[0]) && w0[0].length >= 2)) this.plage = null;
    if (is(0, 'help') || w[0] === '?') return avant.call(this, a) + '\n\nProtections (en configuration) :\n  ip dhcp snooping            surveiller les réponses DHCP…\n  ip dhcp snooping vlan 1     … sur le VLAN 1\n  ip arp inspection vlan 1    vérifier chaque message ARP\n  interface Fa0/1, puis :\n    ip dhcp snooping trust    cette prise mène au vrai serveur DHCP\n    ip arp inspection trust   ne pas vérifier l\'ARP de cette prise\n    switchport mode access\n    switchport port-security                    n\'accepter que des cartes connues\n    switchport port-security mac-address 0080.773c.510a\n    switchport port-security maximum 1\n    switchport port-security violation shutdown\nPour voir :\n  show ip dhcp snooping [binding]   show ip arp inspection\n  show port-security [interface Fa0/7]   show logging   show running-config\n  do show …   (depuis le mode configuration)\nEnregistrer (sinon tout est perdu au redémarrage) :\n  write memory';
    /* « write memory » : sans lui, tout ce qui précède disparaît au prochain redémarrage du switch */
    if (this.mode === 'exec' && !non && ((is(0, 'write') && (!w[1] || is(1, 'memory', 3))) || (is(0, 'copy') && is(1, 'running-config', 3) && is(2, 'startup-config', 3)))) { s.sauve = { t: this.h.sim.now, snoop: !!(SC.etat(s).snoop) }; return w[0].startsWith('c') ? 'Destination filename [startup-config]? \nBuilding configuration...\n[OK]' : 'Building configuration...\n[OK]'; }
    /* ---------- mode normal : voir ---------- */
    if (this.mode === 'exec' && !non && is(0, 'show')) {
      if (is(1, 'ip') && is(2, 'dhcp') && is(3, 'snooping', 2)) {
        const st = e();
        if (is(4, 'binding', 1)) { const B = SC.liaisons(s); return `Adresse MAC          Adresse IP       Bail (s)  Type            VLAN  Prise\n-------------------  ---------------  --------  --------------  ----  -----\n${B.map(b => `${U.pad(b.mac, 20)} ${U.pad(b.ip, 16)} ${U.pad(Math.max(0, Math.round((b.exp - s.sim.now) / 1000)), 9)} ${U.pad('dhcp-snooping', 15)} ${U.pad(b.vlan, 5)} ${N(b.port)}`).join('\n')}${B.length ? '\n' : ''}Total : ${B.length}`; }
        const conf = s.ordre.filter(p => s.ports[p].snoopConf);
        return `DHCP snooping : ${st.snoop ? 'activé' : 'désactivé'}\nVLAN configurés : ${liste(st.snoopVlans) || 'aucun'}\nVLAN où il agit vraiment : ${st.snoop ? liste(st.snoopVlans) || 'aucun' : 'aucun (la commande générale « ip dhcp snooping » manque)'}\nPrises de confiance : ${conf.map(N).join(', ') || 'aucune'}\nRéponses de serveur jetées : ${st.dhcpJetes}`;
      }
      if (is(1, 'ip') && is(2, 'arp') && is(3, 'inspection', 2)) { const st = e(), conf = s.ordre.filter(p => s.ports[p].arpConf); return `Inspection ARP : ${st.daiVlans.size ? 'active sur le VLAN ' + liste(st.daiVlans) : 'inactive'}\nPrises de confiance : ${conf.map(N).join(', ') || 'aucune'}\nMessages ARP vérifiés et acceptés : ${st.arp.ok}\nMessages ARP jetés : ${st.arp.jetes}\nTable consultée : les liaisons du DHCP snooping (${SC.liaisons(s).length})${st.snoop ? '' : '\nAttention : le DHCP snooping est éteint, la table reste vide.'}`; }
      if (is(1, 'port-security', 6)) {
        const P = s.ordre.filter(p => s.ports[p].ps && s.ports[p].ps.on);
        if (is(2, 'interface', 3)) { const p = this.port(A[A.length - 1]); if (!p) return '% Prise inconnue'; const q = s.ports[p], ps = q.ps || {}; const n = ps.on ? ps.statiques.size + ps.apprises.size : 0; return `Sécurité de port : ${ps.on ? 'activée' : 'désactivée'}\nÉtat de la prise : ${q.errdis ? 'coupée pour faute (err-disabled)' : !q.up ? 'éteinte (shutdown)' : ps.on ? 'protégée' : 'ouverte'}\nEn cas de violation : ${ps.violation || 'shutdown'}\nAdresses autorisées au plus : ${ps.max || 1}\nAdresses connues : ${n}${ps.on ? ` (${ps.statiques.size} donnée${ps.statiques.size > 1 ? 's' : ''} à la main, ${ps.apprises.size} apprise${ps.apprises.size > 1 ? 's' : ''})` : ''}${ps.on && n ? '\n' + [...ps.statiques].map(m => `  ${m}  fixée`).concat([...ps.apprises].map(m => `  ${m}  ${ps.sticky ? 'apprise, gardée (sticky)' : 'apprise'}`)).join('\n') : ''}\nViolations : ${ps.compte || 0}${ps.derniere ? `\nDernière carte refusée : ${ps.derniere}` : ''}`; }
        return P.length ? `Prise   Max  Connues  Violations  Action\n-----   ---  -------  ----------  --------\n${P.map(p => { const ps = s.ports[p].ps; return `${U.pad(N(p), 7)} ${U.pad(ps.max, 4)} ${U.pad(ps.statiques.size + ps.apprises.size, 8)} ${U.pad(ps.compte, 11)} ${ps.violation}`; }).join('\n')}` : 'Aucune prise n\'a la sécurité de port.';
      }
      if (is(1, 'logging', 3)) { const J = e().journal; return J.length ? `Journal du switch (${J.length} message${J.length > 1 ? 's' : ''}) :\n${J.join('\n')}` : 'Journal du switch : vide.'; }
      if (is(1, 'interfaces', 3) && s.ordre.some(p => s.ports[p].errdis)) return `Prise    État           VLAN     Reçues   Émises\n${s.ordre.map(p => { const q = s.ports[p]; return `${U.pad(N(p), 8)} ${U.pad(q.errdis ? 'err-disabled' : !q.up ? 'désactivée' : q.lien && q.lien.up ? (q.bloque ? 'bloquée' : 'connectée') : 'libre', 14)} ${U.pad(q.mode === 'trunk' ? 'trunk' : q.vlan, 8)} ${U.pad(q.rx, 8)} ${q.tx}`; }).join('\n')}`;
      if (is(1, 'running-config', 3)) {
        const st = s.secu, o = [`hostname ${s.nom.replace(/\s/g, '')}`, '!'];
        if (st) { if (st.snoopVlans.size) o.push(`ip dhcp snooping vlan ${liste(st.snoopVlans)}`); if (st.snoop) o.push('ip dhcp snooping'); if (st.daiVlans.size) o.push(`ip arp inspection vlan ${liste(st.daiVlans)}`); if (st.snoop || st.daiVlans.size) o.push('!'); }
        for (const p of s.ordre) { const q = s.ports[p], ps = q.ps, l = [];
          if (q.mode === 'trunk') l.push(' switchport mode trunk'); else { if (q.vlan !== 1) l.push(` switchport access vlan ${q.vlan}`); if (q.modeExplicite) l.push(' switchport mode access'); }
          if (ps && ps.on) { l.push(' switchport port-security'); if (ps.max !== 1) l.push(` switchport port-security maximum ${ps.max}`); if (ps.violation !== 'shutdown') l.push(` switchport port-security violation ${ps.violation}`); if (ps.sticky) l.push(' switchport port-security mac-address sticky'); for (const m of ps.statiques) l.push(` switchport port-security mac-address ${SC.cisco(m)}`); if (ps.sticky) for (const m of ps.apprises) l.push(` switchport port-security mac-address sticky ${SC.cisco(m)}`); }
          if (q.snoopConf) l.push(' ip dhcp snooping trust'); if (q.arpConf) l.push(' ip arp inspection trust'); if (!q.up) l.push(' shutdown');
          o.push(`interface ${L(p)}`, ...l, '!'); }
        o.push('end'); return o.join('\n');
      }
      return avant.call(this, a);
    }
    /* ---------- configuration générale ---------- */
    if (this.mode === 'conf' && is(0, 'ip')) {
      const st = e();
      if (is(1, 'dhcp') && is(2, 'snooping', 2)) {
        if (!w[3]) { st.snoop = !non; return ''; }
        if (is(3, 'vlan')) { const v = vlans(A[4]); if (!v) return '% Numéro de VLAN entre 1 et 4094'; for (const x of v) non ? st.snoopVlans.delete(x) : st.snoopVlans.add(x); return ''; }
        if (is(3, 'information') && is(4, 'option')) { st.option82 = !non; return ''; }
        return '% Commande incomplète.';
      }
      if (is(1, 'arp') && is(2, 'inspection', 2) && is(3, 'vlan')) { const v = vlans(A[4]); if (!v) return '% Numéro de VLAN entre 1 et 4094'; for (const x of v) non ? st.daiVlans.delete(x) : st.daiVlans.add(x); return ''; }
      return '% Commande inconnue. Tapez help.';
    }
    /* ---------- configuration d'une prise ---------- */
    if (this.mode === 'if') {
      const p = s.ports[this.sel];
      if (is(0, 'ip') && is(1, 'dhcp') && is(2, 'snooping', 2) && is(3, 'trust')) { p.snoopConf = !non; return ''; }
      if (is(0, 'ip') && is(1, 'arp') && is(2, 'inspection', 2) && is(3, 'trust')) { p.arpConf = !non; return ''; }
      if (is(0, 'switchport', 2) && is(1, 'mode')) { p.modeExplicite = !non; return avant.call(this, a); }
      if (is(0, 'switchport', 2) && is(1, 'port-security', 6)) {
        const ps = SC.port(s, this.sel);
        if (!w[2]) { if (!non && !p.modeExplicite) return `Command rejected: ${L(this.sel)} is a dynamic port.\n(Une prise doit être déclarée « switchport mode access » avant de recevoir la sécurité de port.)`; ps.on = !non; if (non) ps.apprises.clear(); return ''; }
        if (is(2, 'maximum')) { const n = +A[3]; if (non) { ps.max = 1; return ''; } if (!(n >= 1 && n <= 132)) return '% Nombre entre 1 et 132'; ps.max = n; return ''; }
        if (is(2, 'violation')) { const v = ['shutdown', 'restrict', 'protect'].find(x => w[3] && x.startsWith(w[3])); if (non) { ps.violation = 'shutdown'; return ''; } if (!v) return '% violation shutdown | restrict | protect'; ps.violation = v; return ''; }
        if (is(2, 'mac-address', 3)) {
          if (is(3, 'sticky')) { const m = lireMac(A[4]); if (m) { non ? ps.apprises.delete(m) : ps.apprises.add(m); return ''; } ps.sticky = !non; return ''; }
          const m = lireMac(A[3]); if (!m) return '% Adresse MAC invalide (exemple : 0080.773c.510a)';
          if (non) { ps.statiques.delete(m); return ''; }
          if (ps.statiques.size + ps.apprises.size >= ps.max && !ps.statiques.has(m)) { if (ps.apprises.size) ps.apprises.delete([...ps.apprises][0]); else return `Total secure mac-addresses on interface ${L(this.sel)} has reached maximum limit.`; }
          ps.statiques.add(m); for (const [k, x] of s.cam) if (x.port === this.sel && k.split('|')[1] !== m) s.cam.delete(k); return '';
        }
        return '% Commande incomplète.';
      }
      if (is(0, 'shutdown', 3)) {
        const etait = p.up; if (non) { if (p.errdis) { p.errdis = null; if (p.ps) p.ps.apprises.clear(); } }
        const r = avant.call(this, a);
        if (non && !etait && p.up) { SC.noter(s, `%LINK-3-UPDOWN: Interface ${L(this.sel)}, changed state to ${p.lien && p.lien.up ? 'up' : 'down'}`); }
        if (!non && etait) SC.noter(s, `%LINK-5-CHANGED: Interface ${L(this.sel)}, changed state to administratively down`);
        return r;
      }
    }
    return avant.call(this, a);
  };
  const inv = C.invite; C.invite = function () { const t = inv.call(this); return this.plage && this.mode === 'if' ? t.replace('(config-if)#', '(config-if-range)#') : t; };
  C.completer = function (l) {
    const r = compl.call(this, l), m = r.debut;
    const plus = l.trim() === m ? { exec: ['write'], conf: ['ip', 'do'], if: ['ip', 'do'] }[this.mode] || [] : /^(do )?sh/.test(l) ? ['ip', 'dhcp', 'snooping', 'binding', 'arp', 'inspection', 'port-security', 'logging', 'running-config', 'interface'] : /^(no )?ip/.test(l) ? ['dhcp', 'snooping', 'vlan', 'trust', 'arp', 'inspection'] : /^(no )?sw/.test(l) ? ['port-security', 'mac-address', 'maximum', 'violation', 'shutdown', 'restrict', 'protect', 'sticky'] : [];
    return { debut: m, choix: [...new Set(r.choix.concat(plus.filter(c => c.startsWith(m))))] };
  };

  /* ================= la machine inconnue ================= */
  /* Ce qu'elle fait, tout seul, dès qu'elle est branchée :
     - son dnsmasq (configuré dans /etc/dnsmasq.conf) répond aux demandes DHCP en se donnant comme passerelle ;
     - toutes les 2 secondes, elle souffle à chacune de ses « clientes » un faux message ARP sur le serveur ;
     - toutes les 10 minutes, elle fait le tour des ports du serveur pour voir lesquels répondent.
     Elle relaie ce qu'elle reçoit (ip_forward) et se tait sur les redirections ICMP, qui la trahiraient. */
  const PORTS = [21, 22, 23, 25, 53, 80, 110, 135, 139, 143, 443, 445, 993, 995, 1433, 3306, 3389, 5432, 5900, 8080];
  const mentir = (h, f, T) => { const jid = h.sim.trajet('ARP', { de: h.id, dst: T.tpa }); h.noter(3, 'arp', `${h.nom} ment : il prétend que ${T.spa} est sa propre carte, ${T.sha}.`, `ARP reply ${T.spa} is-at ${T.sha} (faux)`, { jid, dir: 'down', arp: T, faux: true }); h._tx(f, { eth: { src: f.mac, dst: T.tha }, arp: T }, jid); };
  S.intrus = { desc: 'scénario du livre : la machine inconnue', exe: '/usr/local/bin/scenario', user: 'root', manuel: true, demarrer(h, srv) {
    const f = h.ifs.get('eth0'), sim = h.sim;
    h.sysctl['net.ipv4.ip_forward'] = 1; h.sysctl['net.ipv4.conf.all.send_redirects'] = 0;
    /* debut : le balayage d'abord (au branchement), ou les mensonges ARP d'abord (au réveil, après la mise en route du labo) */
    const victimes = new Map();
    const boucle = balayerDabord => { const p = h.lancer('scenario', function* () {
      if (balayerDabord) yield att.dormir(sim, 400); const o = (h.def && h.def.intrus) || {};
      for (let tour = 0; ; tour++) {
        if (o.cible && (balayerDabord || tour > 0)) { const K = []; for (const port of PORTS) { K.push(h.tcpConnecter(o.cible, port, 'scenario')); yield att.dormir(sim, 12); } yield att.dormir(sim, 1500); for (const k of K) k.couper(); }
        for (let n = 0; n < 300; n++) {
          /* chaque machine qui a pris un bail chez elle devient une cible, et le reste même si elle part ailleurs */
          const d = h.services.get('dnsmasq'); if (d && d.baux) for (const [ip, b] of d.baux) if (!b.offre) victimes.set(b.mac, ip);
          if (o.usurpe) for (const [mac, ip] of victimes) mentir(h, f, { op: 2, sha: f.mac, spa: o.usurpe, tha: mac, tpa: ip });
          yield att.dormir(sim, 2000);
        }
      }
    }); p.service = true; return p; };
    let p = boucle(true); srv.aFermer.push(() => p.tuer());
    /* RX.construire remet l'horloge à zéro après la mise en route : on repart du bon pied */
    srv.reveil = () => { p.tuer(); p = boucle(false); };
    return null;
  } };
})();

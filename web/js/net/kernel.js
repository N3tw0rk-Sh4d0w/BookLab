/* RX.Hote : le noyau d'une machine. Interfaces, ARP/NDP, routage, filtrage, NAT, ICMP, UDP.
   Chaque décision est racontée dans le journal (s = simple, x = expert). */
(function () {
  'use strict';
  const RX = globalThis.RX, U = RX.util, IP = RX.ip, MAC = RX.mac, K = RX.codec;
  const CHAINES = { filter: ['INPUT', 'FORWARD', 'OUTPUT'], nat: ['PREROUTING', 'INPUT', 'OUTPUT', 'POSTROUTING'] };

  class Hote {
    constructor(sim, c) {
      this.id = c.id; this.nom = c.nom || c.id; this.type = c.type || 'pc'; this.os = c.os || 'linux'; this.role = c.role || '';
      this.ifs = new Map(); this.rt = []; this.voisins = new Map(); this.procs = new Map(); this.taps = new Set(); this.bruts = new Set();
      this.udps = []; this.ecoutes = []; this.conns = new Map(); this.ct = []; this.frags = new Map(); this.idIP = 0; this.allume = true;
      this.sysctl = { 'net.ipv4.ip_forward': 0, 'net.ipv4.icmp_echo_ignore_all': 0, 'net.ipv4.icmp_echo_ignore_broadcasts': 1, 'net.ipv4.conf.all.accept_redirects': 1, 'net.ipv4.conf.all.send_redirects': 1, 'net.ipv4.ip_default_ttl': this.os === 'windows' ? 128 : 64, 'net.ipv4.conf.all.arp_accept': 0, 'net.ipv6.conf.all.forwarding': 0, 'net.ipv4.tcp_syn_retries': 6, 'net.ipv4.tcp_syncookies': 1, 'net.ipv4.tcp_max_syn_backlog': 512, 'net.ipv4.conf.all.rp_filter': 2, 'net.ipv4.tcp_congestion_control': 'cubic', 'net.ipv4.tcp_available_congestion_control': 'reno cubic bbr', 'net.ipv4.ip_local_port_range': '32768\t60999' };
      if (c.routeur) { this.sysctl['net.ipv4.ip_forward'] = 1; this.sysctl['net.ipv6.conf.all.forwarding'] = 1; }
      const jeu = () => { const j = {}; for (const t in CHAINES) { j[t] = {}; for (const n of CHAINES[t]) j[t][n] = { pol: 'ACCEPT', regles: [], pk: 0, oc: 0 }; } return j; }; this.pare = jeu(); this.pare6 = jeu(); /* iptables (IPv4) et ip6tables (IPv6) ont chacun leurs tables */
      sim.ajouter(this);
      this.ifs.set('lo', { nom: 'lo', mac: '00:00:00:00:00:00', up: true, mtu: 65536, addrs: [{ ip: '127.0.0.1', p: 8 }, { ip: '::1', p: 128 }], lien: null, rx: 0, tx: 0, rxo: 0, txo: 0 });
      this.ip6 = c.ip6 !== false;
      for (const n in c.ifs || {}) this.ajouterIf(n, c.ifs[n]);
      for (const r of c.routes || []) { const d = r[0] === 'default' ? { ip: IP.v(r[1]) === 6 ? '::' : '0.0.0.0', p: 0 } : IP.cidr(r[0]); this.routeAjouter({ dst: d.ip, p: d.p, via: r[1], dev: r[2] }); }
      if (RX.installerSysteme) RX.installerSysteme(this, c);
    }

    /* ---- petites choses ---- */
    noter(L, k, s, x, plus) { return this.sim.noter(Object.assign({ node: this.id, L, k, s, x }, plus)); }
    prise(i) { const f = this.ifs.get(i); return f && !f.parent ? f : f && f.parent ? null : undefined; }
    ajouterIf(nom, c = {}) {
      const f = { nom, mac: c.mac ? MAC.norm(c.mac) : this.sim.nouvelleMac(), up: c.up !== false, mtu: c.mtu || 1500, addrs: [], lien: null, promisc: false, rx: 0, tx: 0, rxo: 0, txo: 0 };
      f.macUsine = f.mac; const v = nom.match(/^(.+)\.(\d+)$/); if (v && this.ifs.has(v[1])) { f.parent = v[1]; f.vid = +v[2]; f.mac = this.ifs.get(v[1]).mac; }
      this.ifs.set(nom, f); if (f.up) this._ll(f);
      for (const a of [].concat(c.ip || [])) { const r = IP.cidr(a); this.adresseAjouter(nom, r.ip, r.p); }
      return f;
    }
    _ll(f) { if (f.llPorteuse && !this.lienOk(f)) return; /* un pont sans prise active attend sa porteuse */ if (this.ip6 && f.nom !== 'lo' && !f.wg && !f.addrs.some(a => IP.v(a.ip) === 6 && IP.isLL(a.ip))) this.adresseAjouter(f.nom, IP.eui64('fe80::', f.mac), 64, { portee: 'link' }); }
    lienOk(f) { if (f.nom === 'lo' || f.wg) return true; if (f.parent) f = this.ifs.get(f.parent); return !!(f.lien && f.lien.up); }
    adresseAjouter(nom, ip, p, plus) {
      const f = this.ifs.get(nom); if (!f || f.addrs.some(a => a.ip === ip)) return false;
      f.addrs.push(Object.assign({ ip, p }, plus)); if (f.up && nom !== 'lo' && p < IP.bits(ip)) this.rt.push({ dst: IP.net(ip, p), p, via: null, dev: nom, src: ip, proto: 'kernel', metric: IP.v(ip) === 6 ? 256 : 0 }); return true;
    }
    adresseRetirer(nom, ip) {
      const f = this.ifs.get(nom); if (!f) return false; const i = f.addrs.findIndex(a => a.ip === ip); if (i < 0) return false; const a = f.addrs[i]; f.addrs.splice(i, 1);
      this.rt = this.rt.filter(r => !(r.dev === nom && (r.src === ip || (r.via && IP.inNet(r.via, a.ip, a.p) && !f.addrs.some(b => IP.inNet(r.via, b.ip, b.p)))))); return true;
    }
    ifUp(nom, up) {
      const f = this.ifs.get(nom); if (!f || f.up === up) return; f.up = up;
      if (!up) { this.rt = this.rt.filter(r => r.dev !== nom); for (const [k, v] of this.voisins) if (v.dev === nom) this.voisins.delete(k); f.addrs = f.addrs.filter(a => IP.v(a.ip) === 4); }
      else { for (const a of f.addrs) if (a.p < IP.bits(a.ip)) this.rt.push({ dst: IP.net(a.ip, a.p), p: a.p, via: null, dev: nom, src: a.ip, proto: 'kernel', metric: 0 }); this._ll(f); }
      for (const g of this.ifs.values()) if (g.parent === nom) this.ifUp(g.nom, up);
      if (f.wg && RX.wg) { if (up) RX.wg.lever(this, f); else RX.wg.fermer(this, f); }
    }
    adresses(v) { const r = []; for (const f of this.ifs.values()) for (const a of f.addrs) if (!v || IP.v(a.ip) === v) r.push({ ip: a.ip, p: a.p, dev: f.nom }); return r; }
    ipDe(nom, v = 4) { const f = this.ifs.get(nom); const a = f && (f.addrs.find(a => IP.v(a.ip) === v && !IP.isLL(a.ip)) || f.addrs.find(a => IP.v(a.ip) === v)); return a ? a.ip : null; }
    ipPrincipale() { for (const f of this.ifs.values()) if (f.nom !== 'lo' && this.ipDe(f.nom)) return this.ipDe(f.nom); return null; }
    estLocale(ip) { return (IP.v(ip) === 4 && ip.startsWith('127.')) || this.adresses().some(a => a.ip === ip); }
    estDiffusion(ip, dev) { if (IP.v(ip) === 6) return false; if (ip === '255.255.255.255') return true; return this.adresses(4).some(a => (!dev || a.dev === dev) && a.p < 31 && IP.bcast(a.ip, a.p) === ip); }

    /* ---- table de routage ---- */
    routeAjouter(r) {
      if (!r.dev && r.via) { const d = this.route(r.via, { direct: true }); if (!d) return 'Nexthop has invalid gateway.'; r.dev = d.dev; }
      if (!r.dev || !this.ifs.has(r.dev)) return 'No such device';
      if (r.via && !this.adresses(IP.v(r.via)).some(a => a.dev === r.dev && IP.inNet(r.via, a.ip, a.p)) && !r.onlink) return 'Nexthop has invalid gateway.';
      if (this.estLocale(r.via || '')) return 'Nexthop has invalid gateway.';
      if (this.rt.some(q => q.dst === r.dst && q.p === r.p && (q.metric || 0) === (r.metric || 0) && IP.v(q.dst) === IP.v(r.dst))) return 'File exists';
      this.rt.push(Object.assign({ metric: 0, proto: 'static', via: null }, r)); return null;
    }
    routeRetirer(dst, p, via, dev) { const i = this.rt.findIndex(r => r.dst === dst && r.p === p && (!via || r.via === via) && (!dev || r.dev === dev)); if (i < 0) return false; this.rt.splice(i, 1); return true; }
    routesTriees(v = 4) { return this.rt.filter(r => IP.v(r.dst) === v).sort((a, b) => b.p - a.p || (a.metric || 0) - (b.metric || 0)); }
    route(dst, o = {}) {
      if (this.estLocale(dst) && !this.ifs.get('lo').up && (dst.startsWith('127.') || dst === '::1')) return null; if (this.estLocale(dst)) return { dev: 'lo', via: null, src: dst, locale: true, dst, p: IP.bits(dst) };
      for (const r of this.routesTriees(IP.v(dst))) {
        if (!IP.inNet(dst, r.dst, r.p) || (o.direct && r.via) || (o.dev && r.dev !== o.dev)) continue;
        const f = this.ifs.get(r.dev); if (!f || !f.up) continue;
        return { dev: r.dev, via: r.via, dst: r.dst, p: r.p, ligne: r, src: r.src || (r.via && !(IP.v(dst) === 6 && IP.isLL(r.via)) && (f.addrs.find(a => IP.v(a.ip) === IP.v(dst) && IP.inNet(r.via, a.ip, a.p)) || {}).ip) || this.ipDe(r.dev, IP.v(dst)) };
      }
      return null;
    }
    _direRoute(dst, r, jid) {
      const v = IP.v(dst), table = this.routesTriees(v).map(q => ({ dst: q.dst, p: q.p, via: q.via, dev: q.dev, hit: !!r && q === r.ligne, teste: IP.inNet(dst, q.dst, q.p) }));
      const par = r && (r.p === 0 ? 'la route par défaut' : `la ligne ${r.dst}/${r.p}`);
      this.noter(3, 'route', !r ? `Aucune ligne de la table de routage ne correspond à ${dst} : ${this.nom} ne sait pas où envoyer le paquet.`
        : r.via ? `Où est ${dst} ? Pas sur un réseau voisin. La table de routage répond : ${par}, donc passer par ${r.via}.` : `Où est ${dst} ? Sur le même réseau (${par}) : on peut lui parler directement par ${r.dev}.`,
      r ? `LPM : ${dst} → ${r.p === 0 ? 'default' : r.dst + '/' + r.p}${r.via ? ' via ' + r.via : ''} dev ${r.dev} src ${r.src}` : `ENETUNREACH : pas de route vers ${dst}`, { jid, cible: dst, table, via: r && r.via, dev: r && r.dev });
    }

    /* ================= ÉMISSION ================= */
    /* p = {ip:{src?,dst,ttl?,df?}, icmp|udp|tcp, data}. Rend null si parti, sinon un code d'erreur. */
    envoyer(p, o = {}) {
      const dst = p.ip.dst, jid = o.jid || this.sim.trajet(o.nom || '', { de: this.id, dst }); p.ip.ttl = p.ip.ttl || +this.sysctl['net.ipv4.ip_default_ttl'];
      if (dst === '255.255.255.255' || (IP.isMulti(dst) && o.dev)) {
        const dev = o.dev || [...this.ifs.values()].find(f => f.nom !== 'lo' && f.up).nom; p.ip.src = p.ip.src || (IP.v(dst) === 4 ? '0.0.0.0' : this.ipDe(dev, 6));
        this.noter(3, 'ip', `${dst === '255.255.255.255' ? 'Le paquet s\'adresse à tout le réseau local' : 'Le paquet s\'adresse à un groupe'} : inutile de chercher une route.`, `${p.ip.src} → ${dst}, TTL ${p.ip.ttl}`, { jid, dir: 'down', pk: p.ip });
        this._trame(p, this.ifs.get(dev), dst === '255.255.255.255' ? MAC.BCAST : IP.mcastMac(dst), jid); return null;
      }
      const r = o.dev && IP.isLL(dst) ? { dev: o.dev, via: null, src: this.ifs.get(o.dev).addrs.find(a => IP.isLL(a.ip) && IP.v(a.ip) === IP.v(dst)).ip, dst, p: 128 } : this.route(dst, { dev: o.dev });
      if (!r) { this._direRoute(dst, null, jid); return 'ENETUNREACH'; }
      p.ip.src = p.ip.src || r.src; const c = { p, jid, iif: null, oif: r.dev };
      if (r.locale) {
        this.noter(3, 'boucle', `${dst} est une adresse de ${this.nom} : le paquet ne sort pas, il passe par l'interface de bouclage lo.`, `${p.ip.src} → ${dst} dev lo`, { jid, dir: 'down', pk: p.ip });
        if (this._chaine('nat', 'OUTPUT', c) === 'DROP') return 'EPERM'; if (this._chaine('filter', 'OUTPUT', c) !== 'ACCEPT') return 'EPERM';
        const b = K.construire({ eth: { src: MAC.norm('0:0:0:0:0:0'), dst: '00:00:00:00:00:00' }, ...p }), lo = this.ifs.get('lo'); lo.tx++; lo.txo += b.length; this._tap('lo', b, jid, 'out');
        this.sim.dans(0.02, () => { if (!this.allume) return; lo.rx++; lo.rxo += b.length; this._ipEntree(K.lire(b), 'lo', jid); }, jid); return null;
      }
      this._direRoute(dst, r, jid);
      if (this.estDiffusion(dst)) { this._trame(p, this.ifs.get(r.dev), MAC.BCAST, jid); return null; }
      if (this._chaine('nat', 'OUTPUT', c) === 'DROP') return 'EPERM';
      if (p.ip.dst !== dst) { const r2 = this.route(p.ip.dst); if (!r2) return 'ENETUNREACH'; if (r2.locale) { const b = K.construire({ eth: { src: '00:00:00:00:00:00', dst: '00:00:00:00:00:00' }, ...p }); this.sim.dans(0.02, () => this._ipEntree(K.lire(b), 'lo', jid), jid); return null; } c.oif = r2.dev; Object.assign(r, r2); }
      if (this._chaine('filter', 'OUTPUT', c) !== 'ACCEPT') return 'EPERM';
      this._postroutage(c); { const f = this.ifs.get(r.dev); if (p.ip.df && f && (p.brut || K.segment(p)).length + (IP.v(dst) === 6 ? 40 : 20) > f.mtu) { this.noter(3, 'jete', `Paquet trop gros (${(p.brut || K.segment(p)).length + 20} octets) pour la carte ${f.nom} (${f.mtu} au maximum), et interdiction de le découper : le système refuse de l'envoyer.`, `MTU ${f.mtu} dépassée, DF=1 → EMSGSIZE`, { jid }); this.dernierMTU = f.mtu; return 'EMSGSIZE'; } } this._sortie(p, r, jid); return null;
    }
    _postroutage(c) { this._chaine('nat', 'POSTROUTING', c); }

    _sortie(p, r, jid, recu) {
      const f = this.ifs.get(r.dev);
      const seg = p.brut || K.segment(p), hl = IP.v(p.ip.src) === 6 ? 40 : 20;
      if (seg.length + hl > f.mtu) {
        if (p.ip.df || hl === 40) {
          this.noter(3, 'jete', `Paquet trop gros (${seg.length + hl} octets) pour ce lien (${f.mtu} au maximum), et interdiction de le découper : ${this.nom} le jette et prévient l'expéditeur.`, `MTU ${f.mtu} dépassée, DF=1 → ICMP 3/4`, { jid });
          if (recu) this._icmpErreur(hl === 40 ? 2 : 3, hl === 40 ? 0 : 4, recu, { mtu: f.mtu }); return;
        }
        const max = (f.mtu - 20) & ~7, n = Math.ceil(seg.length / max), id = p.ip.id || ++this.idIP, base = p.ip.off || 0, proto = p.ip.proto || (p.tcp ? 6 : p.udp ? 17 : 1);
        this.noter(3, 'frag', `${seg.length + 20} octets ne tiennent pas dans une trame (${f.mtu} au maximum) : le paquet est découpé en ${n} morceaux.`, `fragmentation : ${n} fragments de ${max} octets au plus, id ${id}`, { jid });
        for (let i = 0; i < n; i++) this._voisin({ ip: Object.assign({}, p.ip, { id, proto, off: base + i * max, mf: i < n - 1 || !!p.ip.mf }), brut: seg.slice(i * max, (i + 1) * max) }, f, r.via || p.ip.dst, jid, recu);
        return;
      }
      if (hl === 20 && !p.ip.id && !p.ip.df) p.ip.id = (this.idIP = (this.idIP + 1 + Math.floor(this.sim.hasard() * 30)) & 0xffff);
      this._voisin(p, f, r.via || p.ip.dst, jid, recu);
    }

    /* ---- ARP (IPv4) et NDP (IPv6) : trouver la MAC du prochain saut ---- */
    tableVoisins(v = 4) {
      const r = []; for (const [ip, e] of this.voisins) { if (IP.v(ip) !== v) continue; const age = this.sim.now - e.t; if ((e.etat === 'FAILED' && age > 60000) || (e.etat !== 'PERMANENT' && e.etat !== 'INCOMPLETE' && age > 300000)) { this.voisins.delete(ip); continue; } r.push({ ip, mac: e.mac, dev: e.dev, etat: e.etat === 'REACHABLE' && age > 30000 ? 'STALE' : e.etat }); } return r;
    }
    _voisin(p, f, ip, jid, recu) {
      if (f.wg) { RX.wg.sortie(this, p, f, jid, recu); return; } /* une carte WireGuard n'a pas de voisins : elle chiffre pour un pair */
      const t = this.tableVoisins(IP.v(ip)), e = this.voisins.get(ip), v6 = IP.v(ip) === 6, nom = v6 ? 'table des voisins' : 'cache ARP';
      const passe = p.ip.dst !== ip ? `la passerelle ${ip}` : ip;
      if (e && e.mac && e.dev === f.nom && e.etat !== 'FAILED') {
        this.noter(2, 'arpcache', `Quelle est la carte réseau de ${passe} ? Déjà connue : ${e.mac} (${nom}).`, `${nom} : ${ip} → ${e.mac} dev ${f.nom} ${(t.find(x => x.ip === ip) || {}).etat || ''}`, { jid, cible: ip, voisins: t, hit: true }); this._trame(p, f, e.mac, jid); return;
      }
      if (e && e.etat === 'INCOMPLETE') { e.file.push({ p, jid, recu }); return; }
      this.noter(2, 'arpcache', `Quelle est la carte réseau de ${passe} ? Inconnue pour l'instant. Le paquet attend, on va la demander.`, `${nom} : pas d'entrée pour ${ip} → INCOMPLETE, paquet mis en file`, { jid, cible: ip, voisins: t, hit: false });
      const n = { mac: null, dev: f.nom, etat: 'INCOMPLETE', t: this.sim.now, file: [{ p, jid, recu }], essais: 0 }; this.voisins.set(ip, n); this._demander(ip, n, jid);
    }
    _demander(ip, n, jid) {
      if (this.voisins.get(ip) !== n || n.etat !== 'INCOMPLETE') return; const f = this.ifs.get(n.dev), v6 = IP.v(ip) === 6;
      if (n.essais >= 3 || !f || !f.up) {
        n.etat = 'FAILED'; n.t = this.sim.now; const file = n.file; n.file = []; /* comme Linux, l'échec reste visible un moment (ip neigh : FAILED) */
        this.noter(2, 'arpechec', `Personne ne répond pour ${ip} après ${n.essais} demandes. La machine est éteinte, débranchée ou n'existe pas.`, `${v6 ? 'NDP' : 'ARP'} ${ip} : FAILED, ${file.length} paquet(s) abandonné(s)`, { jid, dir: 'up' });
        for (const q of file) if (!q.p.arp) this._icmpErreur(v6 ? 1 : 3, v6 ? 3 : 1, q.recu || q.p, { local: !q.recu, jid: q.jid }); return;
      }
      n.essais++; const j = this.sim.trajet(v6 ? 'NDP' : 'ARP', { de: this.id, dst: ip, parent: jid });
      if (v6) { const src = this.ipDe(f.nom, 6), b = IP.solicited(ip); this._trame({ ip: { src, dst: b, ttl: 255 }, icmp: { type: 135, code: 0 }, data: new Uint8Array([...IP.bytes(ip), 1, 1, ...MAC.bytes(f.mac)]) }, f, IP.mcastMac(b), j, { s: `${this.nom} demande : « Qui a l'adresse ${ip} ? »`, x: `NDP : sollicitation de voisin vers ${b}` }); }
      else { const spa = (f.addrs.find(a => IP.v(a.ip) === 4 && IP.inNet(ip, a.ip, a.p)) || f.addrs.find(a => IP.v(a.ip) === 4) || { ip: '0.0.0.0' }).ip; this.arpEnvoyer(f.nom, { op: 1, sha: f.mac, spa, tpa: ip }, MAC.BCAST, j, n.essais); }
      n.tic = this.sim.dans(1000, () => this._demander(ip, n, jid), jid);
    }
    arpEnvoyer(dev, a, dst, jid, essai) {
      const f = this.ifs.get(dev); jid = jid || this.sim.trajet('ARP', { de: this.id, dst: a.tpa });
      const s = a.op === 1 ? (a.spa === a.tpa ? `${this.nom} annonce à tous : « ${a.spa}, c'est moi. »` : `${this.nom} crie à tout le réseau : « Qui a l'adresse ${a.tpa} ? »${essai > 1 ? ` (essai n° ${essai})` : ''}`) : `${this.nom} répond : « ${a.spa}, c'est la carte ${a.sha}. »`;
      this.noter(3, 'arp', s, a.op === 1 ? `ARP request who-has ${a.tpa} tell ${a.spa}` : `ARP reply ${a.spa} is-at ${a.sha}`, { jid, dir: 'down', arp: a }); this._tx(f, { eth: { src: f.mac, dst: dst || MAC.BCAST }, arp: Object.assign({ tha: '00:00:00:00:00:00' }, a) }, jid);
    }
    /* Apprend un voisin. creer = false : on ne met à jour que ce qui existe déjà (réponse non sollicitée). */
    _apprendre(ip, mac, dev, creer, jid) {
      const e = this.voisins.get(ip); if (e && e.etat === 'PERMANENT') return; if (!e && !creer) return;
      if (e) this.sim.annuler(e.tic); const avant = e && e.mac; const file = e && e.file || []; this.voisins.set(ip, { mac, dev, etat: 'REACHABLE', t: this.sim.now, file: [] });
      if (avant !== mac) this.noter(2, 'arpmaj', avant ? `Attention, ${this.nom} remplace dans son cache : ${ip} n'est plus ${avant} mais ${mac}.` : `${this.nom} note dans son ${IP.v(ip) === 6 ? 'carnet de voisins' : 'cache ARP'} : ${ip} est la carte ${mac}.`, `${ip} lladdr ${mac} REACHABLE${avant ? ' (écrase ' + avant + ')' : ''}`, { jid, dir: 'up', voisins: this.tableVoisins(IP.v(ip)), cible: ip, hit: true });
      const f = this.ifs.get(dev); for (const q of file) { const c0 = this.sim.cause; this.sim.cause = q.jid; this.noter(2, 'arpfile', `Le paquet qui attendait pour ${ip} peut enfin partir.`, 'file d\'attente du voisin vidée', { jid: q.jid, dir: 'down' }); this._trame(q.p, f, mac, q.jid); this.sim.cause = c0; }
    }

    /* ---- couche 2 ---- */
    _trame(p, f, mac, jid, dit) {
      if (f.wg) { RX.wg.sortie(this, p, f, jid); return; }
      if (dit) this.noter(3, 'ndp', dit.s, dit.x, { jid, dir: 'down' }); this._tx(f, Object.assign({}, p, { eth: { src: f.mac, dst: mac } }), jid);
    }
    _tx(f, q, jid) {
      if (!f.up) return; let phys = f; if (f.parent) { phys = this.ifs.get(f.parent); q.vlan = { id: f.vid }; }
      const b = K.construire(q); for (const g of f === phys ? [f] : [f, phys]) { g.tx++; g.txo += b.length - 4; }
      this.noter(2, 'trame', `Le paquet est mis dans une trame : de ma carte ${f.mac} vers ${q.eth.dst === MAC.BCAST ? 'tout le monde (ff:ff:ff:ff:ff:ff)' : MAC.isGroup(q.eth.dst) ? 'le groupe ' + q.eth.dst : 'la carte ' + q.eth.dst}.`, `${K.resume(q.ip && !q.brut ? K.lire(b) : K.lire(b))}, ${b.length} octets, CRC calculé`, { jid, dir: 'down', bytes: b, iface: phys.nom });
      this._tap(phys.nom, b, jid, 'out'); if (f !== phys) this._tap(f.nom, K.desetiqueter(b), jid, 'out'); this.sim.emettre(this, phys.nom, b, jid);
    }
    /* Émission d'une trame fabriquée à la main. */
    trameBrute(dev, b, jid) { const f = this.ifs.get(dev); if (!f || !f.up) return false; f.tx++; this.noter(2, 'trame', 'Une trame fabriquée à la main part telle quelle.', K.resume(b), { jid, dir: 'down', bytes: b, iface: dev }); this._tap(dev, b, jid, 'out'); this.sim.emettre(this, dev, b, jid); return true; }
    _tap(dev, b, jid, sens) { for (const t of this.taps) if (t.dev === 'any' || t.dev === dev) t.fn(b, dev, sens, jid); }

    /* ================= RÉCEPTION ================= */
    recevoir(dev, b, jid) {
      let f = this.ifs.get(dev); if (!this.allume || !f || !f.up) return; const p = K.lire(b); f.rx++; f.rxo += b.length - 4;
      if (!K.crcOk(b)) { this.noter(2, 'jete', 'La trame est abîmée (contrôle incorrect) : elle est jetée sans prévenir personne.', 'CRC incorrect', { jid, dir: 'up', bytes: b, iface: dev }); return; }
      const d = p.eth.dst, moi = d === f.mac || d === MAC.BCAST || (MAC.isGroup(d) && this._groupe(f, d));
      if (moi || f.promisc) this._tap(dev, b, jid, 'in');
      if (!moi) { this.noter(2, 'ignore', `${this.nom} lit l'adresse ${d} : ce n'est pas la sienne, il ignore la trame${f.promisc ? ' (mais il l\'a lue : sa carte est en mode promiscuité)' : ''}.`, `MAC destination ${d} ≠ ${f.mac}${f.promisc ? ', promisc' : ''}`, { jid, dir: 'up', bytes: b, iface: dev }); return; }
      if (p.vlan) { const s = this.ifs.get(dev + '.' + p.vlan.id); if (!s || !s.up) { this.noter(2, 'ignore', `La trame porte l'étiquette du VLAN ${p.vlan.id}, que ${this.nom} ne connaît pas.`, 'pas de sous-interface ' + dev + '.' + p.vlan.id, { jid, dir: 'up', bytes: b, iface: dev }); return; } f = s; f.rx++; f.rxo += b.length - 4; this._tap(f.nom, K.desetiqueter(b), jid, 'in'); }
      this.noter(2, 'recue', d === MAC.BCAST ? `Trame pour tout le monde : ${this.nom} la lit aussi.` : MAC.isGroup(d) ? `Trame pour un groupe dont ${this.nom} fait partie.` : `C'est ma carte réseau (${d}) : ${this.nom} ouvre la trame.`, `${K.resume(p)}, CRC correct, type 0x${U.hex(p.eth.type, 4)}`, { jid, dir: 'up', bytes: b, iface: dev });
      if (p.arp) this._arpEntree(p, f, jid); else if (p.ip) { if (p.ip.v === 6 && !this.ip6) return; const e = this.voisins.get(p.ip.src); if (e && e.mac === p.eth.src && e.etat === 'REACHABLE') e.t = this.sim.now; this._ipEntree(p, f.nom, jid); }
    }
    _groupe(f, d) { if (d === '33:33:00:00:00:01' || d === '01:00:5e:00:00:01') return true; if (d === '01:00:5e:00:00:05') return !!(this.ospf && this.ospf.adr(f)); if (d === '33:33:00:00:00:02') return !!+this.sysctl['net.ipv6.conf.all.forwarding']; /* la carte physique écoute aussi pour ses sous-interfaces VLAN (eth0.10…) : la trame étiquetée arrive par elle */ return [...this.ifs.values()].some(x => (x === f || x.parent === f.nom) && x.addrs.some(a => IP.v(a.ip) === 6 && IP.mcastMac(IP.solicited(a.ip)) === d)); }
    _arpEntree(p, f, jid) {
      const a = p.arp, mien = f.addrs.some(x => x.ip === a.tpa) || (a.tpa !== '0.0.0.0' && this.estLocale(a.tpa));
      if (f.addrs.some(x => x.ip === a.spa) && a.sha !== f.mac) { this.conflit = { ip: a.spa, mac: a.sha }; this.noter(3, 'conflit', `Conflit : une autre machine (${a.sha}) prétend avoir mon adresse ${a.spa} !`, 'adresse IP en double sur le réseau', { jid, dir: 'up' }); return; }
      if (a.op === 1 && a.spa !== a.tpa) {
        if (!mien) { this.noter(3, 'ignore', `On cherche ${a.tpa}. Ce n'est pas moi : ${this.nom} ne répond pas.`, `who-has ${a.tpa} tell ${a.spa}`, { jid, dir: 'up', arp: a }); if (a.spa !== '0.0.0.0') this._apprendre(a.spa, a.sha, f.nom, false, jid); return; }
        this.noter(3, 'arprecu', `On cherche ${a.tpa}. C'est moi ! ${this.nom} prépare sa réponse.`, `who-has ${a.tpa} tell ${a.spa}`, { jid, dir: 'up', arp: a }); if (a.spa !== '0.0.0.0') this._apprendre(a.spa, a.sha, f.nom, true, jid);
        this.arpEnvoyer(f.nom, { op: 2, sha: f.mac, spa: a.tpa, tha: a.sha, tpa: a.spa }, a.sha, this.sim.trajet('ARP', { de: this.id, dst: a.spa, parent: jid }));
      } else {
        this.noter(3, 'arprecu', a.op === 2 ? `Réponse reçue : ${a.spa} est la carte ${a.sha}.` : `Annonce reçue : ${a.spa} dit être la carte ${a.sha}.`, `${a.op === 2 ? 'ARP reply' : 'ARP gratuit'} ${a.spa} is-at ${a.sha}`, { jid, dir: 'up', arp: a }); this._apprendre(a.spa, a.sha, f.nom, !!+this.sysctl['net.ipv4.conf.all.arp_accept'], jid);
        for (const w of [...this.bruts]) if (w.arp) w.arp(a, f.nom);
      }
    }
    _ipEntree(p, dev, jid) {
      let i = p.ip; const v6 = i.v === 6, c = { p, jid, iif: dev, oif: null };
      if (p.ipOk === false) { this.noter(3, 'jete', 'L\'en-tête IP est abîmé : paquet jeté.', 'somme de contrôle IP incorrecte', { jid, dir: 'up' }); return; }
      if (p.frag && dev !== 'lo' && this._ctActif()) { p = this._rassembler(p, jid); if (!p) return; c.p = p; i = p.ip; }
      if (dev !== 'lo' && this._chaine('nat', 'PREROUTING', c) === 'DROP') return; i = p.ip;
      const groupe = IP.isMulti(i.dst) || this.estDiffusion(i.dst, dev);
      if (dev === 'lo' || groupe || this.estLocale(i.dst) || (i.dst !== '0.0.0.0' && p.udp && p.udp.dport === 68)) {
        if (p.frag) { p = this._rassembler(p, jid); if (!p) return; c.p = p; }
        this.noter(3, 'local', groupe ? `Le paquet s'adresse à ${IP.isMulti(i.dst) ? 'un groupe' : 'tout le réseau'} (${i.dst}) : ${this.nom} le lit.` : `Destination ${i.dst} : c'est moi ! Le paquet est arrivé.`, `${i.src} → ${i.dst}, TTL ${i.ttl}, protocole ${i.proto}`, { jid, dir: 'up', pk: i });
        if (this._chaine('filter', 'INPUT', c) !== 'ACCEPT') return; this._livrer(p, dev, jid); return;
      }
      if (!+this.sysctl[v6 ? 'net.ipv6.conf.all.forwarding' : 'net.ipv4.ip_forward']) { this.noter(3, 'jete', `Ce paquet est pour ${i.dst}, pas pour moi, et ${this.nom} n'est pas un routeur : il le jette.`, 'ip_forward = 0 : pas de relais', { jid, dir: 'up', raison: 'forward' }); return; }
      if (i.ttl <= 1) { this.noter(3, 'jete', `Le paquet a traversé trop de routeurs : son TTL tombe à 0. ${this.nom} le détruit et prévient l'expéditeur.`, 'TTL expiré → ICMP 11/0', { jid, dir: 'up', raison: 'ttl' }); this._icmpErreur(v6 ? 3 : 11, 0, p, { iif: dev, jid }); return; }
      const r = this.route(i.dst); this._direRoute(i.dst, r, jid);
      if (!r) { this._icmpErreur(v6 ? 1 : 3, 0, p, { iif: dev, jid }); return; }
      if (r.dev === dev && !v6 && +this.sysctl['net.ipv4.conf.all.send_redirects'] && (this.ifs.get(dev).addrs.some(a => IP.v(a.ip) === 4 && IP.inNet(i.src, a.ip, a.p) && IP.inNet(r.via || i.dst, a.ip, a.p)))) this._icmpErreur(5, 1, p, { iif: dev, gw: r.via || i.dst, jid });
      c.oif = r.dev; if (this._chaine('filter', 'FORWARD', c) !== 'ACCEPT') return;
      const recu = { ip: Object.assign({}, i), icmp: p.icmp, tcp: p.tcp, udp: p.udp, data: p.data, brut: p.brut, iif: dev };
      const q = { ip: Object.assign({}, i, { ttl: i.ttl - 1 }), icmp: p.icmp, tcp: p.tcp, udp: p.udp, data: p.data, brut: p.frag ? p.brut : undefined }; c.p = q;
      this.noter(3, 'relaie', `${this.nom} fait suivre le paquet et baisse son TTL : ${i.ttl} devient ${i.ttl - 1}.`, `forward ${dev} → ${r.dev}, TTL ${i.ttl - 1}, somme de contrôle recalculée`, { jid, dir: 'down', pk: q.ip });
      this._postroutage(c); this._sortie(q, r, jid, recu);
    }
    _rassembler(p, jid) {
      const i = p.ip, k = i.src + i.dst + i.id + i.proto; let g = this.frags.get(k); if (!g || this.sim.now - g.t > 30000) { g = { t: this.sim.now, m: [], fin: -1 }; this.frags.set(k, g); }
      g.m.push({ o: i.off, d: p.brut }); if (!i.mf) g.fin = i.off + p.brut.length; g.m.sort((a, b) => a.o - b.o); let x = 0; for (const m of g.m) if (m.o <= x) x = Math.max(x, m.o + m.d.length);
      this.noter(3, 'frag', g.fin >= 0 && x >= g.fin ? 'Tous les morceaux sont là : le paquet est reconstitué.' : `Morceau reçu (octets ${i.off} à ${i.off + p.brut.length}) : ${this.nom} attend les autres.`, `réassemblage id ${i.id}, ${x} octets contigus`, { jid, dir: 'up' });
      if (g.fin < 0 || x < g.fin) return null; this.frags.delete(k); const t = new Uint8Array(g.fin); for (const m of g.m) t.set(m.d, m.o);
      const b = K.paquet({ ip: Object.assign({}, i, { off: 0, mf: false }), brut: t }); return Object.assign(K.lireIP(b, 0, b.length), { eth: p.eth });
    }
    _livrer(p, dev, jid) {
      const i = p.ip;
      for (const w of [...this.bruts]) if (w.ip) w.ip(p, dev, jid);
      if (p.icmp) this._icmpEntree(p, dev, jid);
      else if (p.udp) {
        const u = p.udp, s = this.udps.find(s => s.port === u.dport && (!s.ip || s.ip === i.dst || (s.ip !== i.dst && this.estDiffusion(i.dst))) && (!s.dev || s.dev === dev) && (!s.pair || (s.pair.ip === i.src && s.pair.port === u.sport)));
        if (!s) { if (this.estDiffusion(i.dst, dev) || IP.isMulti(i.dst)) { this.noter(4, 'jete', `Aucun programme de ${this.nom} n'écoute sur le port UDP ${u.dport}.`, 'diffusion : pas de réponse ICMP', { jid, dir: 'up' }); return; } this.noter(4, 'fermee', `Aucun programme n'écoute sur le port UDP ${u.dport} : ${this.nom} répond « port inaccessible ».`, `UDP ${u.dport} fermé → ICMP 3/3`, { jid, dir: 'up' }); this._icmpErreur(i.v === 6 ? 1 : 3, i.v === 6 ? 4 : 3, p, { iif: dev, jid }); return; }
        this.noter(4, 'port', `Port UDP ${u.dport} : c'est le programme ${s.prog} qui écoute. Les données lui sont remises.`, `${i.src}:${u.sport} → ${i.dst}:${u.dport}, ${p.data.length} octets`, { jid, dir: 'up', prog: s.prog, port: u.dport, sock: 'udp' });
        s._recu({ data: p.data, ip: i.src, port: u.sport, dst: i.dst, dev, jid, mac: p.eth && p.eth.src });
      } else if (p.tcp && this._tcpEntree) this._tcpEntree(p, dev, jid);
      else if (i.proto === 89 && this.ospf) this.ospf.recevoir(p, dev, jid);
    }

    /* ================= ICMP ================= */
    _icmpEntree(p, dev, jid) {
      const c = p.icmp, i = p.ip, v6 = i.v === 6; const nom = K.nomICMP(c, v6);
      if (v6 && c.type >= 133 && c.type <= 136) { this._ndp(p, dev, jid); return; }
      if (c.type === (v6 ? 128 : 8)) {
        if (+this.sysctl['net.ipv4.icmp_echo_ignore_all'] || (+this.sysctl['net.ipv4.icmp_echo_ignore_broadcasts'] && this.estDiffusion(i.dst, dev))) { this.noter(3, 'jete', `${this.nom} est réglé pour ne pas répondre à ce ping.`, 'icmp_echo_ignore', { jid, dir: 'up' }); return; }
        this.noter(3, 'icmp', `Un ping ! ${this.nom} le renvoie à ${i.src}. C'est le noyau qui répond, aucun programme n'est réveillé.`, `echo request id ${c.id} seq ${c.seq} → echo reply`, { jid, dir: 'up' });
        const j = this.sim.trajet('pong', { de: this.id, dst: i.src, parent: jid });
        this.envoyer({ ip: { src: this.estDiffusion(i.dst) || IP.isMulti(i.dst) ? undefined : i.dst, dst: i.src, ttl: 64 * (this.os === 'windows' ? 2 : 1) }, icmp: { type: v6 ? 129 : 0, code: 0, id: c.id, seq: c.seq }, data: p.data }, { jid: j, dev: IP.isLL(i.src) && v6 ? dev : undefined }); return;
      }
      this.noter(3, 'icmp', c.type === 0 || (v6 && c.type === 129) ? `La réponse au ping est revenue de ${i.src}.` : c.type === 5 && !v6 ? `${i.src} conseille : pour aller à ${c.inner ? c.inner.ip.dst : '?'}, passe plutôt par ${c.gw}.` : `${i.src} signale une erreur : ${nom.toLowerCase()}.`, `${v6 ? 'ICMPv6' : 'ICMP'} ${c.type}/${c.code}${c.seq !== undefined ? ' id ' + c.id + ' seq ' + c.seq : ''}`, { jid, dir: 'up' });
      if (c.type === 5 && !v6 && c.inner && +this.sysctl['net.ipv4.conf.all.accept_redirects'] && !+this.sysctl['net.ipv4.ip_forward']) { const d = c.inner.ip.dst; this.rt = this.rt.filter(r => r.proto !== 'redirect' || r.dst !== d); this.rt.push({ dst: d, p: 32, via: c.gw, dev, metric: 0, proto: 'redirect' }); }
      if (c.inner && c.inner.ip) { const q = c.inner;
        if (q.udp) { const s = this.udps.find(s => s.port === q.udp.sport); if (s) s._erreur({ type: c.type, code: c.code, de: i.src, jid }); }
        if (q.tcp && this._tcpErreur && c.type !== 5) this._tcpErreur(q, c, i.src); }
    }
    _icmpErreur(type, code, p, o = {}) {
      const i = p.ip, v6 = IP.v(i.src) === 6; if (p.icmp && !(v6 ? p.icmp.type >= 128 : p.icmp.type === 0 || p.icmp.type === 8)) return; if (i.off || i.src === '0.0.0.0' || this.estDiffusion(i.dst) || IP.isMulti(i.dst)) return;
      const src = o.iif && o.iif !== 'lo' ? this.ipDe(o.iif, v6 ? 6 : 4) : undefined, c = { type, code }; if (o.gw) c.gw = o.gw; if (o.mtu) c.mtu = o.mtu;
      const orig = K.paquet(p).slice(0, 548), msg = { ip: { src, dst: i.src, ttl: 64, tos: 192 }, icmp: c, data: orig };
      const nom = K.nomICMP(c, v6).toLowerCase(), j = this.sim.trajet('ICMP', { de: this.id, dst: i.src, parent: o.jid || this.sim.cause });
      this.noter(3, 'icmperr', o.local || this.estLocale(i.src) ? `${this.nom} se signale à lui-même l'échec : ${nom}.` : `${this.nom} prévient ${i.src} par un message ICMP : ${nom}.`, `ICMP${v6 ? 'v6' : ''} ${type}/${code} vers ${i.src}, avec le début du paquet d'origine`, { jid: j, dir: 'down' });
      this.envoyer(msg, { jid: j });
    }
    _ndp(p, dev, jid) {
      const c = p.icmp, d = p.data, f = this.ifs.get(dev), i = p.ip;
      if (c.type === 135) {
        const cible = IP.from(d, 0, 6); if (!f.addrs.some(a => a.ip === cible)) { this.noter(3, 'ignore', `On cherche ${cible}, ce n'est pas moi.`, 'NS ignorée', { jid, dir: 'up' }); return; }
        this.noter(3, 'arprecu', `On cherche ${cible}. C'est moi ! ${this.nom} répond.`, `sollicitation de voisin pour ${cible}`, { jid, dir: 'up' }); if (d.length >= 24) this._apprendre(i.src, MAC.str(d, 18), dev, true, jid);
        const n = this.voisins.get(i.src); if (n && n.mac) this._trame({ ip: { src: cible, dst: i.src, ttl: 255 }, icmp: { type: 136, code: 0, reste: [0x60, 0, 0, 0] }, data: new Uint8Array([...d.slice(0, 16), 2, 1, ...MAC.bytes(f.mac)]) }, f, n.mac, this.sim.trajet('NDP', { de: this.id, dst: i.src, parent: jid }), { s: `${this.nom} répond : « ${cible}, c'est la carte ${f.mac}. »`, x: 'annonce de voisin (NA)' });
      } else if (c.type === 136) { const cible = IP.from(d, 0, 6); this.noter(3, 'arprecu', `Réponse reçue : ${cible} est la carte ${MAC.str(d, 18)}.`, 'annonce de voisin (NA)', { jid, dir: 'up' }); this._apprendre(cible, MAC.str(d, 18), dev, false, jid); }
      else if (c.type === 133) { if (this.ra && this.ra[dev]) this.annoncerRA(dev, jid); }
      else if (c.type === 134) {
        if (+this.sysctl['net.ipv6.conf.all.forwarding']) return;
        for (let q = 8; q < d.length; q += (d[q + 1] * 8) || 8) if (d[q] === 3) { const pre = IP.from(d, q + 16, 6), a = IP.eui64(pre, f.mac); if (this.adresseAjouter(dev, a, d[q + 2], { dyn: true })) this.noter(3, 'slaac', `${this.nom} fabrique tout seul son adresse IPv6 : ${a}. Aucun serveur n'a été nécessaire.`, `SLAAC : préfixe ${pre}/${d[q + 2]} + identifiant EUI-64`, { jid, dir: 'up' }); if (!this.rt.some(r => r.dst === '::' && r.p === 0)) this.rt.push({ dst: '::', p: 0, via: i.src, dev, metric: 1024, proto: 'ra' }); }
      }
    }
    annoncerRA(dev, parent) { const f = this.ifs.get(dev), pre = IP.cidr(this.ra[dev]), src = f.addrs.find(a => IP.v(a.ip) === 6 && IP.isLL(a.ip)).ip; this._trame({ ip: { src, dst: 'ff02::1', ttl: 255 }, icmp: { type: 134, code: 0, reste: [64, 0, 7, 8] }, data: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 3, 4, pre.p, 0xc0, 0, 1, 0x51, 0x80, 0, 0, 0x38, 0x40, 0, 0, 0, 0, ...IP.bytes(pre.ip)]) }, f, '33:33:00:00:00:01', this.sim.trajet('RA', { de: this.id, parent }), { s: `${this.nom} annonce : « Ici, le préfixe est ${this.ra[dev]}, et la sortie, c'est moi. »`, x: 'annonce de routeur (RA)' }); }
    solliciterRA(dev) { const f = this.ifs.get(dev), l = f.addrs.find(a => IP.v(a.ip) === 6); if (l) this._trame({ ip: { src: l.ip, dst: 'ff02::2', ttl: 255 }, icmp: { type: 133, code: 0 }, data: new Uint8Array([1, 1, ...MAC.bytes(f.mac)]) }, f, '33:33:00:00:00:02', this.sim.trajet('RS', { de: this.id }), { s: `${this.nom} demande : « Y a-t-il un routeur IPv6 ici ? »`, x: 'sollicitation de routeur (RS) vers ff02::2' }); }

    /* ================= UDP ================= */
    udp(o = {}) {
      const h = this; if (o.port && h.udps.some(s => s.port === o.port && (!s.ip || !o.ip || s.ip === o.ip) && (!s.dev || s.dev === o.dev))) return null;
      const s = { port: o.port || h.portLibre('udp'), ip: o.ip || null, prog: o.prog || '?', pid: o.pid, dev: o.dev, file: [], attente: null, surMsg: o.surMsg, pair: null, proto: 'udp',
        envoyer(ip, port, data, m = {}) { const d = data instanceof Uint8Array ? data : U.utf8(data), jid = h.sim.trajet('UDP', { de: h.id, dst: ip, parent: m.parent === undefined ? h.sim.cause : m.parent }); if (m.s) h.noter(7, 'app', m.s, m.x || '', { jid, dir: 'down', prog: s.prog }); h.noter(4, 'udp', `Les données passent à UDP : port source ${s.port}, port destination ${port}. Pas de connexion, pas d'accusé de réception.`, `UDP ${s.port} → ${port}, ${d.length} octets`, { jid, dir: 'down', port: s.port }); return h.envoyer({ ip: { src: m.src || s.ip || undefined, dst: ip, ttl: m.ttl }, udp: { sport: s.port, dport: port }, data: d }, { jid, dev: m.dev || s.dev }); },
        _recu(m) { if (s.surMsg) { s.surMsg(m, s); return; } if (s.attente) { const a = s.attente; s.attente = null; a(m); } else s.file.push(m); }, _erreur(e) { s._recu({ err: e }); },
        lire: r => { if (s.file.length) { r(s.file.shift()); return () => { }; } s.attente = r; return () => { s.attente = null; }; }, fermer() { h.udps = h.udps.filter(x => x !== s); } };
      h.udps.push(s); return s;
    }
    portLibre(t) { const b = this.os === 'windows' ? 49152 : 32768, n = this.os === 'windows' ? 16384 : 28232; for (; ;) { const p = b + Math.floor(this.sim.hasard() * n); if (t === 'udp' ? !this.udps.some(s => s.port === p) : ![...this.conns.values()].some(c => c.lport === p) && !this.ecoutes.some(e => e.port === p)) return p; } }

    lancer(nom, gen, opt) { const p = new RX.Proc(this, nom, opt); return p.demarrer(gen(p)); }
    eteindre() { this.allume = false; for (const p of [...this.procs.values()]) p.tuer(); }
    /* Comme Linux : quand la porteuse change, on oublie les voisins appris (ou en cours de demande) sur cette carte. */
    surLien(i, up) { for (const [ip, e] of this.voisins) if (e.dev === i && e.etat !== 'PERMANENT') this.voisins.delete(ip); if (this.ospf) this.ospf.surLien(i, up); }

    /* ================= filtrage et NAT (netfilter) ================= */
    _ctActif() { if (RX.nft && RX.nft.actif(this)) return true; /* nftables partage le même suivi des connexions */ for (const P of [this.pare, this.pare6]) { const n = P.nat; for (const c in n) if (n[c].regles.length) return true; const f = P.filter; for (const c in f) if (f[c].regles && f[c].regles.some(r => r.etats)) return true; } return false; }
    _jeu(c) { return c.p.ip.v === 6 ? this.pare6 : this.pare; }
    _tuple(p) { const i = p.ip; if (p.tcp) return { pr: 'tcp', s: i.src, sp: p.tcp.sport, d: i.dst, dp: p.tcp.dport }; if (p.udp) return { pr: 'udp', s: i.src, sp: p.udp.sport, d: i.dst, dp: p.udp.dport }; if (p.icmp && p.icmp.id !== undefined) return { pr: 'icmp', s: i.src, sp: p.icmp.id, d: i.dst, dp: p.icmp.id }; return null; }
    _suivi(c) {
      if (c.suivi !== undefined) return c.suivi; const p = c.p; c.suivi = null; if (!this._ctActif()) return null;
      const eg = (a, b) => a.s === b.s && a.d === b.d && a.sp === b.sp && a.dp === b.dp, inv = t => ({ s: t.d, sp: t.dp, d: t.s, dp: t.sp }), t = this._tuple(p), now = this.sim.now; this.ct = this.ct.filter(e => e.exp > now);
      if (!t) {
        const q = p.icmp && p.icmp.inner, u = q && this._tuple(q); if (u) for (const e of this.ct) { if (e.pr !== u.pr) continue; if (eg(u, inv(e.r))) { c.suivi = { e, sens: 'lie', vers: 'o' }; break; } if (eg(u, inv(e.o))) { c.suivi = { e, sens: 'lie', vers: 'r' }; break; } } return c.suivi;
      }
      for (const e of this.ct) if (e.pr === t.pr) { if (eg(t, e.o)) { c.suivi = { e, sens: 'o' }; break; } if (eg(t, e.r)) { c.suivi = { e, sens: 'r' }; e.vu = true; break; } }
      if (!c.suivi) { const e = { pr: t.pr, o: { s: t.s, sp: t.sp, d: t.d, dp: t.dp }, r: inv(t), vu: false, neuf: true, exp: 0 }; this.ct.push(e); c.suivi = { e, sens: 'o', nouveau: true }; }
      const e = c.suivi.e, f = p.tcp && p.tcp.flags; if (f) e.tcp = f.includes('R') ? 'CLOSE' : f.includes('F') ? (e.tcp === 'FIN_WAIT' ? 'TIME_WAIT' : 'FIN_WAIT') : f.includes('S') ? (f.includes('A') ? 'SYN_RECV' : 'SYN_SENT') : e.tcp === 'SYN_RECV' || !e.tcp ? 'ESTABLISHED' : e.tcp;
      e.exp = now + (t.pr === 'tcp' ? (e.tcp === 'ESTABLISHED' ? 432000000 : 120000) : t.pr === 'udp' ? (e.vu ? 120000 : 30000) : 30000); return c.suivi;
    }
    _modifier(c, cote, ip, port, chaine) {
      const p = c.p, i = p.ip, av = i[cote], l = p.tcp || p.udp, k = cote === 'src' ? 'sport' : 'dport', avp = l ? l[k] : p.icmp && p.icmp.id; if (av === ip && (port === undefined || avp === port)) return;
      p.ip = Object.assign({}, i, { [cote]: ip }); if (l && port !== undefined) { const n = Object.assign({}, l, { [k]: port }); if (p.tcp) p.tcp = n; else p.udp = n; } else if (p.icmp && p.icmp.id !== undefined && port !== undefined) p.icmp = Object.assign({}, p.icmp, { id: port });
      const a = av + (avp !== undefined ? ':' + avp : ''), b = ip + (port !== undefined ? ':' + port : ''), type = cote === 'src' ? 'source' : 'destination', inter = cote === 'src' ? 'L\'expéditeur' : 'Le destinataire';
      this.noter(3, 'nat', `${this.nom} réécrit l'adresse ${type} : ${a} devient ${b}. ${inter} affiché n'est plus le même, et ${this.nom} s'en souvient.`, `NAT ${chaine} : ${a} → ${b}`, { jid: c.jid, nat: this.tableNat(), avant: a, apres: b, cote });
    }
    tableNat() { const now = this.sim.now; return this.ct.filter(e => e.exp > now).map(e => ({ pr: e.pr, dedans: e.o.s + ':' + e.o.sp, dehors: e.r.d + ':' + e.r.dp, vers: e.o.d + ':' + e.o.dp, reel: e.r.s + ':' + e.r.sp, nat: e.o.s !== e.r.d || e.o.sp !== e.r.dp || e.o.d !== e.r.s || e.o.dp !== e.r.sp, etat: e.tcp || (e.vu ? 'REPLIED' : 'UNREPLIED') })); }
    _interne(c, e) { /* Erreur ICMP liée à une connexion traduite : il faut aussi corriger le paquet cité à l'intérieur. */
      const p = c.p, q = p.icmp.inner, v = c.suivi.vers, w = v === 'o' ? e.o : e.r, z = v === 'o' ? e.r : e.o; const l = q.tcp || q.udp;
      q.ip = Object.assign({}, q.ip, { src: w.s, dst: w.d }); if (l) { l.sport = w.sp; l.dport = w.dp; } else if (q.icmp) q.icmp.id = w.sp; p.data = K.paquet(q); return { dst: w.s, src: p.ip.src === z.s ? w.d : p.ip.src };
    }
    /* iptables d'abord, puis les chaînes de nftables accrochées au même endroit : un paquet doit passer les deux */
    _chaine(table, nom, c) { let v = this._chaineIpt(table, nom, c); if (table === 'filter' && v === 'ACCEPT' && this.nft && RX.nft) v = RX.nft.filtrer(this, nom.toLowerCase(), c); /* un paquet jeté ne confirme pas sa ligne de suivi : comme dans Linux, elle disparaît avec lui */ if (table === 'filter' && v !== 'ACCEPT' && c.suivi && c.suivi.nouveau) { this.ct = this.ct.filter(e => e !== c.suivi.e); c.suivi = null; } return v; }
    _chaineIpt(table, nom, c) {
      const ch = this._jeu(c)[table][nom], p = c.p; const su = this._suivi(c);
      if (table === 'nat') {
        if (!su) return 'ACCEPT'; const e = su.e, av = nom === 'PREROUTING' || nom === 'OUTPUT', cote = av ? 'dst' : 'src';
        if (su.sens === 'lie') { if (av && !c.lie) { c.lie = this._interne(c, e); this._modifier(c, 'dst', c.lie.dst, undefined, 'ICMP lié'); } else if (!av && c.lie) this._modifier(c, 'src', c.lie.src, undefined, 'ICMP lié'); return 'ACCEPT'; }
        if (su.nouveau && e.neuf !== nom) {
          let r = ch.regles.length ? this._parcourir(table, nom, c) : { v: ch.pol }; if (!r.regle) { ch.pk++; ch.oc += p.ip.len || 60; if (RX.nft && this.nft && r.v !== 'DROP') { const q = RX.nft.nat(this, nom.toLowerCase(), c); if (q) r = q; } } if (r.v === 'DROP') return 'DROP'; const g = r.regle;
          if (g && (r.v === 'DNAT' || r.v === 'REDIRECT')) { e.r.s = r.v === 'DNAT' ? g.vers.ip || e.o.d : c.iif ? this.ipDe(c.iif, p.ip.v) : (p.ip.v === 6 ? '::1' : '127.0.0.1'); if (g.vers && g.vers.port) e.r.sp = g.vers.port; }
          if (g && (r.v === 'SNAT' || r.v === 'MASQUERADE')) { const pub = r.v === 'SNAT' ? g.vers.ip : this.ipDe(c.oif, p.ip.v); let port = g.vers && g.vers.port || e.r.dp; const pris = x => this.ct.some(z => z !== e && z.pr === e.pr && z.r.d === pub && z.r.dp === x && z.r.s === e.r.s && z.r.sp === e.r.sp); while (pris(port)) port = 1024 + (port + 1) % 64000; e.r.d = pub; e.r.dp = port; if (e.pr === 'icmp') e.r.sp = port; }
        }
        const t = su.sens === 'o' ? { src: e.r.d, sp: e.r.dp, dst: e.r.s, dp: e.r.sp } : { src: e.o.d, sp: e.o.dp, dst: e.o.s, dp: e.o.sp };
        this._modifier(c, cote, t[cote], e.pr === 'icmp' && av && su.sens === 'o' ? undefined : t[cote === 'src' ? 'sp' : 'dp'], nom); return 'ACCEPT';
      }
      ch.pk++; ch.oc += p.ip.len || 60; if (!ch.regles.length && ch.pol === 'ACCEPT') return 'ACCEPT';
      const r = this._parcourir(table, nom, c), ok = r.v === 'ACCEPT', n = r.regle ? `règle n° ${r.n}` : 'politique par défaut';
      this.noter(3, 'pare', ok ? `Pare-feu ${nom} : le paquet a le droit de passer (${n}).` : `Pare-feu ${nom} : paquet ${r.v === 'REJECT' ? 'refusé, l\'expéditeur est prévenu' : 'jeté en silence'} (${n}).`, `filter/${nom} → ${r.v} (${r.regle ? r.regle.texte || n : n})`, { jid: c.jid, verdict: r.v, chaine: nom, n: r.n });
      if (r.v === 'REJECT') { if (p.tcp && r.regle && r.regle.avec === 'tcp-reset' && this._tcpRst) this._tcpRst(p, c.jid); else this._icmpErreur(p.ip.v === 6 ? 1 : 3, p.ip.v === 6 ? 4 : { 'icmp-host-prohibited': 10, 'icmp-admin-prohibited': 13, 'icmp-host-unreachable': 1, 'icmp-net-unreachable': 0 }[r.regle && r.regle.avec] || 3, p, { iif: c.iif, jid: c.jid }); }
      return ok ? 'ACCEPT' : 'DROP';
    }
    _parcourir(table, nom, c) {
      const ch = this._jeu(c)[table][nom], p = c.p; let n = 0;
      for (const r of ch.regles) { n++; if (!this._colle(r, c)) continue; r.pk = (r.pk || 0) + 1; r.oc = (r.oc || 0) + (p.ip.len || 60); if (r.cible === 'LOG') { this.noter(3, 'log', `Pare-feu : paquet noté dans le journal (${r.prefixe || ''}${p.ip.src} → ${p.ip.dst}).`, 'cible LOG', { jid: c.jid }); (this.noyau = this.noyau || []).push({ t: this.sim.now, l: `${r.prefixe || ''}IN=${c.iif || ''} OUT=${c.oif || ''} SRC=${p.ip.src} DST=${p.ip.dst} PROTO=${p.tcp ? 'TCP' : p.udp ? 'UDP' : p.icmp ? 'ICMP' : '?'}${p.tcp || p.udp ? ` SPT=${(p.tcp || p.udp).sport} DPT=${(p.tcp || p.udp).dport}` : ''}` }); continue; } if (!r.cible) continue; if (r.cible === 'RETURN') break; if (this.pare[table][r.cible]) { const s = this._parcourir(table, r.cible, c); if (s.v !== 'RETURN') return s; continue; } return { v: r.cible, regle: r, n }; }
      return { v: ch.pol || 'RETURN', n: 0 };
    }
    _colle(r, c) {
      const p = c.p, i = p.ip, l = p.tcp || p.udp, t = (k, ok) => r.non && r.non[k] ? !ok : ok, pl = (a, x) => x >= a[0] && x <= a[1];
      if (r.proto && r.proto !== 'all' && !t('proto', (/^(ipv6-icmp|icmpv6)$/.test(r.proto) ? 'icmp' : r.proto) === (p.tcp ? 'tcp' : p.udp ? 'udp' : p.icmp ? 'icmp' : ''))) return false; if (r.src && !t('src', IP.inNet(i.src, r.src.ip, r.src.p))) return false; if (r.dst && !t('dst', IP.inNet(i.dst, r.dst.ip, r.dst.p))) return false;
      if (r.dstType && !t('dstType', r.dstType === 'LOCAL' ? this.estLocale(i.dst) : r.dstType === 'BROADCAST' ? this.estDiffusion(i.dst) : true)) return false; if (r.srcType && !t('srcType', r.srcType === 'LOCAL' ? this.estLocale(i.src) : true)) return false;
      if (r.iif && !t('iif', c.iif === r.iif)) return false; if (r.oif && !t('oif', c.oif === r.oif)) return false; if (r.sport && !(l && t('sport', r.sport.some(a => pl(a, l.sport))))) return false; if (r.dport && !(l && t('dport', r.dport.some(a => pl(a, l.dport))))) return false;
      if (r.icmp !== undefined && !(p.icmp && p.icmp.type === r.icmp)) return false; if (r.syn && !(p.tcp && p.tcp.flags === 'S')) return false;
      if (r.etats) { const s = this._suivi(c), nd = c.p && c.p.ip && c.p.ip.v === 6 && c.p.icmp && [130, 131, 132, 133, 134, 135, 136, 143].includes(c.p.icmp.type), e = nd ? 'UNTRACKED' : !s ? 'INVALID' : s.sens === 'lie' ? 'RELATED' : s.e.vu ? 'ESTABLISHED' : 'NEW'; if (!t('etats', r.etats.includes(e))) return false; } return true;
    }
  }
  RX.Hote = Hote;
})();

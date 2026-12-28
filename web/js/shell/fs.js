/* RX.FS : système de fichiers en mémoire. Les services y lisent vraiment leur configuration. */
(function () {
  'use strict';
  const RX = globalThis.RX;
  class FS {
    constructor(sim) { this.sim = sim; this.vigies = new Set(); this.n = new Map([['/', { t: 'd', m: '0755', o: 'root', d: 0 }]]); }
    static abs(cwd, p) { if (p === '~' || p.startsWith('~/')) p = '/root' + p.slice(1); const s = (p.startsWith('/') ? p : cwd + '/' + p).split('/'), o = []; for (const x of s) { if (!x || x === '.') continue; if (x === '..') o.pop(); else o.push(x); } return '/' + o.join('/'); }
    static parent(p) { return p.slice(0, p.lastIndexOf('/')) || '/'; }
    static base(p) { return p.slice(p.lastIndexOf('/') + 1); }
    /* Suit les liens symboliques ; dernier = false laisse le dernier maillon tel quel. */
    reel(p, dernier = true, g = 0) {
      if (g > 20) return p; const parts = p.split('/').filter(Boolean); let c = '';
      for (let i = 0; i < parts.length; i++) { c += '/' + parts[i]; const x = this.n.get(c); if (x && x.t === 'l' && (dernier || i < parts.length - 1)) return this.reel(FS.abs(FS.parent(c), [x.c].concat(parts.slice(i + 1)).join('/')), dernier, g + 1); } return c || '/';
    }
    noeud(p, suivre = true) { return this.n.get(this.reel(p, suivre)) || null; }
    existe(p) { return !!this.noeud(p); }
    estDossier(p) { const x = this.noeud(p); return !!x && x.t === 'd'; }
    lire(p) { const x = this.noeud(p); return x && x.t === 'f' ? (typeof x.c === 'function' ? x.c() : x.c) : null; }
    dossiers(p) { const r = this.reel(p); let c = ''; for (const x of r.split('/').filter(Boolean)) { c += '/' + x; if (!this.n.has(c)) this.n.set(c, { t: 'd', m: '0755', o: this.qui || 'root', d: this.sim.now }); } }
    ecrire(p, c, plus) { const r = this.reel(p), a = this.n.get(r); if (a && a.t === 'd') return 'Is a directory'; if (a && typeof a.c === 'function' && !plus) { if (a.w) { a.w(c); return null; } return 'Permission denied'; } if (!this.estDossier(FS.parent(r))) return 'No such file or directory'; this.n.set(r, Object.assign({ t: 'f', m: '0644', o: this.qui || 'root' }, a, { c, d: this.sim.now }, plus)); for (const f of [...this.vigies]) { this.vigies.delete(f); f(r); } return null; }
    poser(p, c, plus) { this.dossiers(FS.parent(p)); return this.ecrire(p, c, plus); }
    ajouter(p, c) { return this.poser(p, (this.lire(p) || '') + c); }
    lier(cible, p) { if (this.n.has(p)) return 'File exists'; this.n.set(p, { t: 'l', c: cible, m: '0777', o: 'root', d: this.sim.now }); return null; }
    lister(p) { const r = this.reel(p), pre = r === '/' ? '/' : r + '/', o = []; for (const k of this.n.keys()) if (k !== '/' && k.startsWith(pre) && k.indexOf('/', pre.length) < 0) o.push(k.slice(pre.length)); return o.sort((a, b) => a < b ? -1 : 1); }
    supprimer(p) { const r = this.reel(p, false), pre = r + '/'; for (const k of [...this.n.keys()]) if (k === r || k.startsWith(pre)) this.n.delete(k); }
    copier(a, b) { const r = this.reel(a), pre = r + '/'; for (const [k, v] of [...this.n]) if (k === r || k.startsWith(pre)) this.n.set(b + k.slice(r.length), Object.assign({}, v, { c: typeof v.c === 'function' ? v.c() : v.c, w: undefined, d: this.sim.now })); }
    taille(p) { const c = this.lire(p), x = this.noeud(p); return c === null ? 4096 : x && x.bin ? c.length : RX.util.utf8(c).length; }
  }
  RX.FS = FS;

  /* Installe un système de base sur une machine. */
  RX.installerSysteme = function (h, c) {
    const fs = h.fs = new FS(h.sim), P = (p, t, plus) => fs.poser(p, t, plus), f4 = x => x ? '1\n' : '0\n';
    for (const d of ['/root', '/etc', '/tmp', '/var/log', '/var/www', '/home/admin', '/usr/share', '/proc/sys/net/ipv4']) fs.dossiers(d);
    h.installes = new Set(['iproute2', 'net-tools', 'iputils-ping', 'traceroute', 'tcpdump', 'curl', 'wget', 'dnsutils', 'netcat', 'iptables', 'nano', 'telnet', 'openssh-client', 'nftables'].concat(c.paquets || [])); h.services = new Map(); h.cacheDNS = new Map();
    const nomH = c.hostname || [h.nom.toLowerCase().normalize('NFD').replace(/[^a-z0-9-]/g, '')].find(x => /[a-z]/.test(x)) || (h.id && String(h.id).toLowerCase()) || 'machine'; /* un nom traduit en chinois ne donne pas de lettres : on prend alors l'identifiant */
    fs.dossiers('/dev'); P('/dev/null', () => '', { w: () => { } });
    P('/etc/hostname', nomH + '\n'); if (RX.pki) { P('/etc/ssl/certs/ca-certificates.crt', RX.pki.magasinTexte()); fs.dossiers('/etc/ssl/private'); fs.dossiers('/usr/local/share/ca-certificates'); } P('/etc/hosts', `127.0.0.1\tlocalhost\n127.0.1.1\t${nomH}\n`); P('/etc/nsswitch.conf', '# Où chercher chaque sorte d\'information, et dans quel ordre\npasswd:         files\ngroup:          files\nhosts:          files dns\nnetworks:       files\n'); P('/etc/resolv.conf', (c.dns || []).map(d => 'nameserver ' + d + '\n').join('')); P('/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\n'); P('/etc/debian_version', '13.2\n');
    if (RX.PAQUETS && RX.PAQUETS.nftables) RX.PAQUETS.nftables(h); /* installé d'office sur Debian, service arrêté */
    P('/etc/passwd', 'root:x:0:0:root:/root:/bin/bash\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\nsshd:x:100:65534::/run/sshd:/usr/sbin/nologin\nadmin:x:1000:1000:Administrateur,,,:/home/admin:/bin/bash\n');
    P('/etc/shadow', ['root', 'admin'].map(u => `${u}:${RX.hacheMdp(c.mdp || 'motdepasse', u + nomH)}:20465:0:99999:7:::`).join('\n') + '\nwww-data:*:20465:0:99999:7:::\nsshd:!:20465::::::\n');
    P('/etc/services', '# port  service\nssh 22/tcp\ntelnet 23/tcp\nsmtp 25/tcp\ndomain 53/tcp\ndomain 53/udp\nbootps 67/udp\nbootpc 68/udp\nhttp 80/tcp\npop3 110/tcp\nimap2 143/tcp\nhttps 443/tcp\n');
    let i = '# Interfaces réseau de la machine\nauto lo\niface lo inet loopback\n'; for (const f of h.ifs.values()) { if (f.nom === 'lo') continue; const a = f.addrs.find(a => RX.ip.v(a.ip) === 4), g = h.rt.find(r => r.p === 0 && r.dev === f.nom && RX.ip.v(r.dst) === 4); i += `\nauto ${f.nom}\niface ${f.nom} inet ` + (a ? `static\n    address ${a.ip}/${a.p}\n${g ? '    gateway ' + g.via + '\n' : ''}` : 'dhcp\n'); } P('/etc/network/interfaces', i);
    const proc = (p, k) => P('/proc/sys/' + p, () => (h.sysctl[k] + '') + '\n', { w: v => { h.sysctl[k] = parseInt(v, 10) || 0; } });
    proc('net/ipv4/ip_forward', 'net.ipv4.ip_forward'); proc('net/ipv4/icmp_echo_ignore_all', 'net.ipv4.icmp_echo_ignore_all'); proc('net/ipv4/ip_default_ttl', 'net.ipv4.ip_default_ttl'); proc('net/ipv6/conf/all/forwarding', 'net.ipv6.conf.all.forwarding');
    P('/etc/sysctl.conf', `# net.ipv4.ip_forward=1 transforme la machine en routeur\n${h.sysctl['net.ipv4.ip_forward'] ? '' : '#'}net.ipv4.ip_forward=1\n`);
    for (const s of c.paquets || []) if (RX.PAQUETS && RX.PAQUETS[s]) RX.PAQUETS[s](h);
    for (const p in c.fichiers || {}) P(p, c.fichiers[p]);
    for (const [cible, lien] of c.liensFS || []) { fs.dossiers(RX.FS.parent(lien)); fs.lier(cible, lien); }
    for (const s of c.services || []) { if (!h.installes.has(s)) { h.installes.add(s); if (RX.PAQUETS && RX.PAQUETS[s]) RX.PAQUETS[s](h, c.fichiers); } const e = RX.demarrerService(h, s); if (e) throw new Error(`${h.nom} : ${s} ne démarre pas : ${e}`); }
  };
  /* Les mots de passe : /etc/shadow garde une empreinte salée ($y$ = yescrypt), jamais le mot de passe lui-même. */
  const B64C = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', enB64C = b => Array.from(b, x => B64C[x & 63]).join('');
  RX.hacheMdp = (mdp, graine) => { const sel = enB64C(RX.pki.octets(RX.pki.hache('sel|' + graine), 22)); return `$y$j9T$${sel}$${enB64C(RX.pki.octets(RX.pki.hache(sel + '|' + mdp), 43))}`; };
  RX.verifMdp = (h, u, mdp) => { const l = (h.fs.lire('/etc/shadow') || '').split('\n').find(l => l.split(':')[0] === u); if (!l) return false; const e = l.split(':')[1] || ''; if (!e.startsWith('$y$')) return false; const sel = e.split('$')[3]; return e === `$y$j9T$${sel}$${enB64C(RX.pki.octets(RX.pki.hache(sel + '|' + mdp), 43))}`; };
  RX.SERVICES = RX.SERVICES || {};
  RX.demarrerService = (h, n) => { const s = RX.SERVICES[n]; if (!s) return `Unit ${n}.service not found.`; const a = h.services.get(n); if (a && a.actif) return null; const r = { nom: n, actif: false, t0: h.sim.now, log: a ? a.log : [], aFermer: [] }; h.services.set(n, r); const e = s.demarrer(h, r); r.actif = !e; r.erreur = e || null; (e ? e.split('\n').filter(Boolean).map((l, i) => i ? l : 'échec : ' + l) : ['démarré']).forEach(l => r.log.push(l)); if (e) r.aFermer.forEach(f => f()); return e || null; };
  RX.arreterService = (h, n) => { const r = h.services.get(n); if (!r || !r.actif) return null; r.aFermer.forEach(f => f()); r.actif = false; r.log.push('arrêté'); return null; };
})();

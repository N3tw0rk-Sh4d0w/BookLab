/* Docker, version simulateur : ce que le moteur fait vraiment sur le réseau de l'hôte.
   Un conteneur = un espace de noms réseau (net/netns.js), un câble veth jusqu'au pont docker0 (ou br-…),
   une adresse tirée du sous-réseau, une route par défaut, et des règles iptables : MASQUERADE pour sortir,
   DNAT (chaîne DOCKER) pour les ports publiés. Les réseaux créés par l'utilisateur ont en plus un DNS
   intégré, en 127.0.0.11, qui connaît les noms des conteneurs. Les images existent déjà sur la machine :
   il n'y a pas de registre à joindre. */
(() => {
  const RX = globalThis.RX, C = RX.cmd, U = RX.util, IP = RX.ip, NS = RX.ns, att = RX.att, D = RX.codec.dns;
  const IMAGES = {
    nginx: { tag: 'latest', id: '4e1b6bae1e48', taille: '192MB', cree: '5 weeks ago', service: 'nginx', cmd: '/docker-entrypoint.sh nginx -g \'daemon off;\'', court: '"/docker-entrypoint.…"', expose: ['80/tcp'] },
    'traefik/whoami': { tag: 'latest', id: '9a4b2a3b6e46', taille: '6.65MB', cree: '7 months ago', service: 'whoami', cmd: '/whoami', court: '"/whoami"', expose: ['80/tcp'] },
    alpine: { tag: 'latest', id: 'aded1e1a5b37', taille: '7.83MB', cree: '6 weeks ago', cmd: '/bin/sh', court: '"/bin/sh"', expose: [] },
    debian: { tag: 'latest', id: 'b2ab9a7e2e2b', taille: '117MB', cree: '4 weeks ago', cmd: 'bash', court: '"bash"', expose: [] },
  };
  const ALIAS = { whoami: 'traefik/whoami', 'nginx:latest': 'nginx', 'nginx:1.27': 'nginx', 'alpine:latest': 'alpine', 'alpine:3.21': 'alpine', 'debian:latest': 'debian', 'debian:trixie': 'debian', 'traefik/whoami:latest': 'traefik/whoami' };
  const ADJ = ['amazing', 'brave', 'clever', 'eager', 'festive', 'gallant', 'happy', 'jolly', 'keen', 'loving', 'nifty', 'quirky', 'serene', 'vibrant', 'wizardly'], NOM = ['babbage', 'curie', 'dijkstra', 'hopper', 'kahn', 'lovelace', 'metcalfe', 'perlman', 'cerf', 'postel', 'ritchie', 'shannon', 'turing', 'wozniak', 'yonath'];
  const hexa = (h, n) => { let s = ''; for (let i = 0; i < n; i++) s += Math.floor(h.sim.hasard() * 16).toString(16); return s; };
  const ipt = (h, ...a) => C.iptables({ a: ['iptables', ...a], h, err: s => { throw new Error(s); }, ln() { }, out() { } });
  const depuis = (sim, t) => { const s = Math.max(1, Math.round((sim.now - t) / 1000)); return s < 60 ? `${s} second${s > 1 ? 's' : ''}` : s < 120 ? 'About a minute' : `${Math.floor(s / 60)} minutes`; };
  const image = n => { n = ALIAS[n] || n.replace(/:latest$/, ''); return IMAGES[n] ? n : null; };
  const macDe = ip => '02:42:' + ip.split('.').map(x => (+x).toString(16).padStart(2, '0')).join(':');

  const DK = RX.docker = {
    etat(h) { return h.docker; },
    installer(h) {
      if (h.docker) return h.docker; const d = h.docker = { reseaux: new Map(), cts: new Map(), n: 0 };
      d.reseaux.set('bridge', { nom: 'bridge', id: hexa(h, 64), driver: 'bridge', dev: 'docker0', sous: '172.17.0.0', p: 16, gw: '172.17.0.1', prochain: 2, dns: false });
      d.reseaux.set('host', { nom: 'host', id: hexa(h, 64), driver: 'host' }); d.reseaux.set('none', { nom: 'none', id: hexa(h, 64), driver: 'null' });
      h.sysctl['net.ipv4.ip_forward'] = 1;
      ipt(h, '-t', 'nat', '-N', 'DOCKER'); ipt(h, '-t', 'nat', '-A', 'PREROUTING', '-m', 'addrtype', '--dst-type', 'LOCAL', '-j', 'DOCKER'); ipt(h, '-t', 'nat', '-A', 'OUTPUT', '!', '-d', '127.0.0.0/8', '-m', 'addrtype', '--dst-type', 'LOCAL', '-j', 'DOCKER');
      ipt(h, '-N', 'DOCKER'); ipt(h, '-N', 'DOCKER-USER'); ipt(h, '-A', 'DOCKER-USER', '-j', 'RETURN'); ipt(h, '-N', 'DOCKER-ISOLATION-STAGE-1'); ipt(h, '-N', 'DOCKER-ISOLATION-STAGE-2'); ipt(h, '-A', 'DOCKER-ISOLATION-STAGE-1', '-j', 'RETURN'); ipt(h, '-A', 'DOCKER-ISOLATION-STAGE-2', '-j', 'RETURN'); ipt(h, '-P', 'FORWARD', 'DROP'); ipt(h, '-A', 'FORWARD', '-j', 'DOCKER-USER'); ipt(h, '-A', 'FORWARD', '-j', 'DOCKER-ISOLATION-STAGE-1');
      DK.pont(h, d.reseaux.get('bridge')); h.installes.add('docker.io'); return d;
    },
    /* le pont d'un réseau, ses adresses et ses règles */
    pont(h, r) {
      NS.pont(h, r.dev); const f = h.ifs.get(r.dev); f.mac = '02:42:' + hexa(h, 8).match(/../g).join(':'); f.llPorteuse = true; h.ifUp(r.dev, true); h.adresseAjouter(r.dev, r.gw, r.p);
      ipt(h, '-t', 'nat', '-A', 'POSTROUTING', '-s', `${r.sous}/${r.p}`, '!', '-o', r.dev, '-j', 'MASQUERADE');
      /* deux réseaux Docker ne se parlent pas : un paquet qui entre par un pont et sort par un autre est jeté */
      ipt(h, '-I', 'DOCKER-ISOLATION-STAGE-1', '1', '-i', r.dev, '!', '-o', r.dev, '-j', 'DOCKER-ISOLATION-STAGE-2'); ipt(h, '-I', 'DOCKER-ISOLATION-STAGE-2', '1', '-o', r.dev, '-j', 'DROP');
      ipt(h, '-A', 'FORWARD', '-o', r.dev, '-m', 'conntrack', '--ctstate', 'RELATED,ESTABLISHED', '-j', 'ACCEPT'); ipt(h, '-A', 'FORWARD', '-o', r.dev, '-j', 'DOCKER'); ipt(h, '-A', 'FORWARD', '-i', r.dev, '!', '-o', r.dev, '-j', 'ACCEPT'); ipt(h, '-A', 'FORWARD', '-i', r.dev, '-o', r.dev, '-j', 'ACCEPT');
    },
    creerReseau(h, nom, sous) {
      const d = DK.installer(h); if (d.reseaux.has(nom)) return { err: `Error response from daemon: network with name ${nom} already exists` };
      let c = sous ? IP.cidr(sous) : null; if (sous && !c) return { err: `invalid CIDR address: ${sous}` };
      if (!c) { let k = 18; while ([...d.reseaux.values()].some(r => r.sous === `172.${k}.0.0`)) k++; c = { ip: `172.${k}.0.0`, p: 16 }; }
      const id = hexa(h, 64), r = { nom, id, driver: 'bridge', dev: 'br-' + id.slice(0, 12), sous: IP.net(c.ip, c.p), p: c.p, gw: IP.s(IP.n(IP.net(c.ip, c.p)) + 1), prochain: 2, dns: true };
      d.reseaux.set(nom, r); DK.pont(h, r); return { r };
    },
    ct(h, cle) { const d = h.docker; if (!d || !cle) return null; if (d.cts.has(cle)) return d.cts.get(cle); return [...d.cts.values()].find(c => c.id.startsWith(cle)) || null; },
    /* brancher un conteneur sur un réseau : un câble veth, une adresse, la route */
    brancher(h, ct, r, alias = []) {
      const n = ct.node, k = ct.reseaux.size, dev = 'eth' + k, ip = IP.s(IP.n(r.sous) + r.prochain++), veth = 'veth' + hexa(h, 7);
      NS.veth(h, veth, dev, n); const f = n.ifs.get(dev); f.mac = f.macUsine = macDe(ip); NS.maitre(h, veth, r.dev); h.ifUp(veth, true); n.ifUp(dev, true); n.adresseAjouter(dev, ip, r.p); h._ll(h.ifs.get(r.dev)); h._ll(h.ifs.get(veth));
      if (!k) n.routeAjouter({ dst: '0.0.0.0', p: 0, via: r.gw, dev });
      ct.reseaux.set(r.nom, { ip, mac: f.mac, veth, dev, alias }); DK.hosts(ct); return ip;
    },
    hosts(ct) { const n = ct.node, L = ['127.0.0.1\tlocalhost', '::1\tlocalhost ip6-localhost ip6-loopback']; for (const x of ct.reseaux.values()) L.push(`${x.ip}\t${ct.id.slice(0, 12)}`); n.fs.ecrire('/etc/hosts', L.join('\n') + '\n'); },
    /* le DNS intégré des réseaux créés par l'utilisateur : il connaît les conteneurs du même réseau */
    dnsInterne(h, ct) {
      const n = ct.node, s = n.udp({ port: 53, ip: '127.0.0.11', prog: 'dockerd' }); if (!s) return;
      s.surMsg = m => { if (m.err) return; n.lancer('dockerd', function* () {
        const q = D.decode(m.data), Q = q.qd[0], nom = Q.name.replace(/\.$/, '').toLowerCase(), R = { id: q.id, qr: 1, rd: q.rd, ra: true, qd: q.qd, an: [], ns: [], ar: [], rcode: 0 };
        const mesRes = [...ct.reseaux.keys()].filter(k => h.docker.reseaux.get(k).dns); let trouve = null;
        for (const c of h.docker.cts.values()) if (c.etat === 'running') for (const [k, x] of c.reseaux) if (mesRes.includes(k) && (c.nom === nom || c.id.startsWith(nom) || x.alias.includes(nom))) trouve = trouve || x.ip;
        if (trouve || [...h.docker.cts.values()].some(c => c.nom === nom)) { n.noter(7, 'dns', `Le DNS intégré de Docker connaît « ${nom} » : ${trouve ? 'c\'est le conteneur ' + trouve : 'mais ce conteneur n\'est pas sur un réseau commun'}.`, `DNS intégré : ${nom} → ${trouve || 'NXDOMAIN'}`, { dir: 'up' }); if (trouve && Q.type === 'A') R.an.push({ name: Q.name, type: 'A', ttl: 600, data: trouve }); else if (!trouve) R.rcode = 3; }
        else { const amont = ((h.fs.lire('/etc/resolv.conf') || '').match(/^\s*nameserver\s+(\S+)/m) || [])[1] || '8.8.8.8'; n.noter(7, 'recurse', `Le DNS intégré de Docker ne connaît pas « ${nom} » : il transmet la question au serveur DNS de l'hôte, ${amont}.`, `forward vers ${amont}`, { dir: 'down' }); const r = yield* RX.requeteDNS(n, amont, Q.name, Q.type, { prog: 'dockerd' }); if (r.err) R.rcode = 2; else { R.an = r.an || []; R.rcode = r.rcode || 0; } }
        s.envoyer(m.ip, m.port, D.encode(R), { src: '127.0.0.11', s: `Le DNS intégré répond.`, x: `DNS réponse ${R.an.map(a => a.data).join(', ') || (R.rcode === 3 ? 'NXDOMAIN' : 'vide')}` });
      }); };
      ct.dns = s;
    },
    creer(h, o) {
      const d = DK.installer(h), img = image(o.image); if (!img) return { err: `Unable to find image '${o.image.includes(':') ? o.image : o.image + ':latest'}' locally\ndocker: Error response from daemon: pull access denied for ${o.image.split(':')[0]}, repository does not exist or may require 'docker login'.\n\nRun 'docker run --help' for more information` };
      const nom = o.nom || (() => { let x; do x = ADJ[Math.floor(h.sim.hasard() * ADJ.length)] + '_' + NOM[Math.floor(h.sim.hasard() * NOM.length)]; while (d.cts.has(x)); return x; })();
      if (d.cts.has(nom)) return { err: `docker: Error response from daemon: Conflict. The container name "/${nom}" is already in use by container "${d.cts.get(nom).id}". You have to remove (or rename) that container to be able to reuse that name.\n\nRun 'docker run --help' for more information` };
      const rn = o.reseau || 'bridge', r = d.reseaux.get(rn); if (!r) return { err: `docker: Error response from daemon: network ${rn} not found.\n\nRun 'docker run --help' for more information` };
      for (const p of o.ports) { const pris = [...d.cts.values()].some(c => c.etat === 'running' && c.ports.some(q => q.h === p.h && q.proto === p.proto)) || h.ecoutes.some(e => e.port === p.h); if (pris) return { err: `docker: Error response from daemon: failed to set up container networking: driver failed programming external connectivity on endpoint ${nom}: Bind for 0.0.0.0:${p.h} failed: port is already allocated\n\nRun 'docker run --help' for more information` }; }
      const id = hexa(h, 64), I = IMAGES[img], ct = { id, nom, image: img, cmd: o.cmd.length ? o.cmd.join(' ') : I.cmd, court: o.cmd.length ? `"${o.cmd.join(' ').slice(0, 19)}${o.cmd.join(' ').length > 19 ? '…' : ''}"` : I.court, cree: h.sim.now, debut: h.sim.now, etat: 'running', code: 0, ports: o.ports, reseaux: new Map(), log: [], env: o.env, hote: rn === 'host', rm: o.rm };
      d.cts.set(nom, ct);
      if (rn === 'host') { ct.node = h; ct.service = o.cmd.length ? null : I.service; if (ct.service) { h.installes.add(ct.service); const e = RX.demarrerService(h, ct.service); if (e) { d.cts.delete(nom); return { err: e }; } } return { ct }; }
      const n = ct.node = NS.creer(h, nom, { conteneur: true, cache: true, disquePropre: true, loUp: true, titre: nom, hostname: id.slice(0, 12), icone: 'conteneur', ip6: false, pres: r.dev ? h.sim.noeuds.get(`${h.id}~${r.dev}`) : null }); n.fs.ecrire('/etc/hostname', id.slice(0, 12) + '\n'); n.busybox = image(o.image) === 'alpine' || image(o.image) === 'traefik/whoami';
      if (rn !== 'none') { DK.brancher(h, ct, r, o.alias || []); n.fs.ecrire('/etc/resolv.conf', r.dns ? '# Generated by Docker Engine.\n# This file can be edited; Docker Engine will not make further changes once it\n# has been modified.\n\nnameserver 127.0.0.11\noptions ndots:0\n\n# Based on host file: \'/etc/resolv.conf\' (internal resolver)\n# ExtServers: [host(' + (((h.fs.lire('/etc/resolv.conf') || '').match(/^\s*nameserver\s+(\S+)/m) || [])[1] || '8.8.8.8') + ')]\n' : (h.fs.lire('/etc/resolv.conf') || '')); if (r.dns) DK.dnsInterne(h, ct); }
      const ip = ct.reseaux.size ? [...ct.reseaux.values()][0].ip : null;
      for (const p of o.ports) DK.publier(h, ct, p, ip, r);
      ct.service = o.cmd.length ? null : I.service; if (ct.service) { n.installes.add(ct.service); const e = RX.demarrerService(n, ct.service); if (e) ct.log.push(e); }
      NS.redessiner(h.sim); return { ct };
    },
    /* -p 8080:80 : une règle DNAT dans la chaîne DOCKER, une règle ACCEPT dans le filtre, et docker-proxy pour 127.0.0.1 */
    publier(h, ct, p, ip, r) {
      if (!ip) return; const loc = p.ip && p.ip !== '0.0.0.0' ? ['-d', p.ip + '/32'] : []; ipt(h, '-t', 'nat', '-A', 'DOCKER', ...loc, '!', '-i', r.dev, '-p', p.proto, '-m', p.proto, '--dport', String(p.h), '-j', 'DNAT', '--to-destination', `${ip}:${p.c}`);
      ipt(h, '-A', 'DOCKER', '-d', `${ip}/32`, '!', '-i', r.dev, '-o', r.dev, '-p', p.proto, '-m', p.proto, '--dport', String(p.c), '-j', 'ACCEPT');
      if (p.proto !== 'tcp') return; const e = h.tcpEcouter(p.h, 'docker-proxy', k => { h.lancer('docker-proxy', function* () { const c = h.tcpConnecter(ip, p.c, 'docker-proxy'); if (!(yield c.etablie())) { k.fermer(); return; } const relais = function* (a, b) { for (; ;) { const x = yield a.lire(); if (!x || !x.data) { b.fermer(); return; } b.envoyer(x.data, `docker-proxy relaie ${x.data.length} octets.`, 'relais docker-proxy'); } }; h.lancer('docker-proxy', () => relais(c, k)); yield* relais(k, c); }); }, { ip: loc.length ? p.ip : null });
      (ct.proxies = ct.proxies || []).push(e);
    },
    arreter(h, ct, code = 0) { if (ct.etat !== 'running') return; for (const s of ct.node === h ? (ct.service ? [ct.service] : []) : [...ct.node.services.keys()]) RX.arreterService(ct.node, s); for (const e of ct.proxies || []) if (e) e.fermer(); ct.proxies = []; ct.etat = 'exited'; ct.code = code; ct.fin = h.sim.now; DK.regles(h, ct, false); },
    demarrer(h, ct) { if (ct.etat === 'running') return; ct.etat = 'running'; ct.debut = h.sim.now; const r = [...ct.reseaux.values()][0], rs = h.docker.reseaux.get([...ct.reseaux.keys()][0]); for (const p of ct.ports) if (r) DK.publier(h, ct, p, r.ip, rs); if (ct.service) RX.demarrerService(ct.node, ct.service); },
    /* retirer les règles d'un conteneur arrêté */
    regles(h, ct) { for (const x of ct.reseaux.values()) for (const t of ['nat', 'filter']) for (const c of ['DOCKER']) { const T = h.pare[t][c]; if (T) T.regles = T.regles.filter(q => !(q.vers && q.vers.ip === x.ip) && !(q.dst && q.dst.ip === x.ip)); } },
    supprimer(h, ct) { DK.arreter(h, ct, 137); if (ct.node !== h) NS.detruire(h, ct.nom, true); h.docker.cts.delete(ct.nom); NS.redessiner(h.sim); },
  };

  /* lancer une commande dans un conteneur, sur le terminal de l'appelant */
  const dans = function* (x, n, mots, prog) {
    const ex = { k: 'ligne', prog: mots[0], cmd: mots.join(' '), node: n.id };
    const sh = new RX.Shell(n, { user: 'root', ecrit: (s, e) => x.out(s, e || ex) }); sh.cwd = '/';
    const p = sh.lancer(mots.map(m => /[\s'"$|;&<>]/.test(m) ? `'${m.replace(/'/g, `'\\''`)}'` : m).join(' ')); if (!p) return +sh.env['?'] || 0;
    const r = yield p.attendre(); return typeof r === 'number' ? r : +sh.env['?'] || 0;
  };
  const json = o => JSON.stringify(o, null, 4).replace(/^/gm, '');
  const lirePorts = (v) => { const m = String(v).match(/^(?:([\d.]+):)?(\d+):(\d+)(?:\/(tcp|udp))?$/); return m ? { ip: m[1] || '0.0.0.0', h: +m[2], c: +m[3], proto: m[4] || 'tcp' } : null; };

  C.docker = function* (x) {
    const h = x.h, a = x.a.slice(1), sous = a[0], ko = (m, c = 1) => { x.err(m.replace(/\n?$/, '\n')); return c; };
    const d = DK.installer(h);
    if (!sous || sous === '--help') { x.ln('Usage:  docker [OPTIONS] COMMAND\n\nCommon Commands:\n  run         Create and run a new container from an image\n  exec        Execute a command in a running container\n  ps          List containers\n  images      List images\n  pull        Download an image from a registry\n\nManagement Commands:\n  network     Manage networks\n\nCommands:\n  inspect     Return low-level information on Docker objects\n  logs        Fetch the logs of a container\n  port        List port mappings or a specific mapping for the container\n  rm          Remove one or more containers\n  start       Start one or more stopped containers\n  stop        Stop one or more running containers'); return 0; }
    if (sous === 'version') { x.ln('Client:\n Version:           26.1.5+dfsg1\n API version:       1.45\n\nServer:\n Engine:\n  Version:          26.1.5+dfsg1\n  API version:      1.45 (minimum version 1.24)'); return 0; }
    if (sous === 'images' || (sous === 'image' && a[1] === 'ls')) { x.ln('REPOSITORY       TAG       IMAGE ID       CREATED        SIZE'); for (const [k, i] of Object.entries(IMAGES)) x.ln(`${U.pad(k, 16)} ${U.pad(i.tag, 9)} ${U.pad(i.id, 14)} ${U.pad(i.cree, 14)} ${i.taille}`); return 0; }
    if (sous === 'pull') { const n = image(a[1] || ''); if (!n) return ko(`Error response from daemon: pull access denied for ${a[1]}, repository does not exist or may require 'docker login'`); x.ln(`Using default tag: latest\nlatest: Pulling from ${n.includes('/') ? n : 'library/' + n}\nDigest: sha256:${hexa(h, 64)}\nStatus: Image is up to date for ${n}:latest\ndocker.io/${n.includes('/') ? n : 'library/' + n}:latest`); return 0; }
    if (sous === 'ps') { const tous = a.includes('-a') || a.includes('--all'), q = a.includes('-q'); if (!q) x.ln('CONTAINER ID   IMAGE            COMMAND                  CREATED          STATUS                     PORTS                                     NAMES');
      for (const c of [...d.cts.values()].reverse()) { if (!tous && c.etat !== 'running') continue; if (q) { x.ln(c.id.slice(0, 12)); continue; } const st = c.etat === 'running' ? `Up ${depuis(x.sim, c.debut)}` : `Exited (${c.code}) ${depuis(x.sim, c.fin || c.cree)} ago`, P = c.etat === 'running' ? c.ports.map(p => `${p.ip}:${p.h}->${p.c}/${p.proto}`).concat(c.ports.length ? [] : IMAGES[c.image].expose).join(', ') : '';
        x.ln(`${c.id.slice(0, 12)}   ${U.pad(c.image, 16)} ${U.pad(c.court, 24)} ${U.pad(depuis(x.sim, c.cree) + ' ago', 16)} ${U.pad(st, 26)} ${U.pad(P, 41)} ${c.nom}`); } return 0; }
    if (sous === 'network') {
      const act = a[1];
      if (act === 'ls' || act === 'list') { x.ln('NETWORK ID     NAME      DRIVER    SCOPE'); for (const r of d.reseaux.values()) x.ln(`${r.id.slice(0, 12)}   ${U.pad(r.nom, 9)} ${U.pad(r.driver, 9)} local`); return 0; }
      if (act === 'create') { const i = a.indexOf('--subnet'), sb = i >= 0 ? a[i + 1] : (a.find(w => w.startsWith('--subnet=')) || '').slice(9) || null, nom = a.slice(2).filter((w, k, t) => w[0] !== '-' && t[k - 1] !== '--subnet' && t[k - 1] !== '-d' && t[k - 1] !== '--driver').pop(); if (!nom) return ko('"docker network create" requires exactly 1 argument.'); const r = DK.creerReseau(h, nom, sb); if (r.err) return ko(r.err); x.ln(r.r.id); NS.redessiner(x.sim); return 0; }
      if (act === 'inspect') { const r = d.reseaux.get(a[2]); if (!r) return ko(`Error response from daemon: network ${a[2]} not found`); const cts = {}; for (const c of d.cts.values()) { const z = c.reseaux.get(r.nom); if (z && c.etat === 'running') cts[c.id] = { Name: c.nom, MacAddress: z.mac, IPv4Address: `${z.ip}/${r.p}`, IPv6Address: '' }; }
        x.ln(json([{ Name: r.nom, Id: r.id, Scope: 'local', Driver: r.driver, IPAM: { Driver: 'default', Config: r.sous ? [{ Subnet: `${r.sous}/${r.p}`, Gateway: r.gw }] : [] }, Internal: false, Containers: cts, Options: r.dev === 'docker0' ? { 'com.docker.network.bridge.name': 'docker0', 'com.docker.network.bridge.enable_ip_masquerade': 'true' } : {} }])); return 0; }
      if (act === 'connect') { const r = d.reseaux.get(a[2]), c = DK.ct(h, a[3]); if (!r) return ko(`Error response from daemon: network ${a[2]} not found`); if (!c) return ko(`Error response from daemon: No such container: ${a[3]}`); if (c.reseaux.has(r.nom)) return ko(`Error response from daemon: endpoint with name ${c.nom} already exists in network ${r.nom}`); DK.brancher(h, c, r); if (r.dns && !c.dns) DK.dnsInterne(h, c); return 0; }
      if (act === 'rm') { const r = d.reseaux.get(a[2]); if (!r || ['bridge', 'host', 'none'].includes(r.nom)) return ko(`Error response from daemon: ${r ? `${r.nom} is a pre-defined network and cannot be removed` : `network ${a[2]} not found`}`); if ([...d.cts.values()].some(c => c.reseaux.has(r.nom))) return ko(`Error response from daemon: error while removing network: network ${r.nom} id ${r.id} has active endpoints`); NS.detruirePont(h, r.dev); d.reseaux.delete(r.nom); x.ln(r.nom); return 0; }
      return ko(`docker: '${act || ''}' is not a docker network command.\nSee 'docker network --help'`);
    }
    if (sous === 'run' || sous === 'create') {
      const o = { ports: [], cmd: [], env: [], rm: false, d: false }; let k = 1;
      for (; k < a.length; k++) { const w = a[k]; if (w[0] !== '-') break; const v = () => a[++k];
        if (w === '-d' || w === '--detach') o.d = true; else if (w === '--rm') o.rm = true; else if (/^-(it|ti|i|t)$/.test(w)) o.it = true; else if (w === '--name') o.nom = v(); else if (w.startsWith('--name=')) o.nom = w.slice(7);
        else if (w === '-p' || w === '--publish') { const p = lirePorts(v()); if (!p) return ko(`docker: invalid publish opts format: ${a[k]}`); o.ports.push(p); } else if (w === '--network' || w === '--net') o.reseau = v(); else if (w.startsWith('--network=')) o.reseau = w.slice(10); else if (w === '-e' || w === '--env') o.env.push(v()); else if (w === '--network-alias') (o.alias = o.alias || []).push(v()); else if (w === '-h' || w === '--hostname') v(); else return ko(`unknown flag: ${w}\nSee 'docker run --help'.`); }
      o.image = a[k]; if (!o.image) return ko('"docker run" requires at least 1 argument.'); o.cmd = a.slice(k + 1);
      if (o.it && !o.cmd.length && !IMAGES[image(o.image) || '']?.service) return ko('(un terminal interactif dans un conteneur n\'est pas simulé : donnez la commande à lancer, par exemple docker run --rm alpine ip a)');
      const r = DK.creer(h, o); if (r.err) return ko(r.err, 125); const ct = r.ct;
      if (o.cmd.length) { /* une commande : elle tourne, puis le conteneur s'arrête */
        const go = function* () { const c = yield* dans(x, ct.node, o.cmd); DK.arreter(h, ct, c); if (o.rm) DK.supprimer(h, ct); return c; };
        if (o.d) { x.ln(ct.id); const sx = Object.assign({}, x, { out: s => ct.log.push(...String(s).split('\n').filter(Boolean)) }); h.lancer('containerd-shim', function* () { const c = yield* dans(sx, ct.node, o.cmd); DK.arreter(h, ct, c); if (o.rm) DK.supprimer(h, ct); }); return 0; }
        return yield* go();
      }
      if (!ct.service) { DK.arreter(h, ct, 0); if (o.rm) DK.supprimer(h, ct); if (o.d) x.ln(ct.id); return 0; }
      if (o.d) { x.ln(ct.id); return 0; }
      for (const l of ct.node.services.get(ct.service).log) x.ln(l); x.ln('(le conteneur tourne au premier plan ; dans le simulateur, il continue en arrière-plan. Ajoutez -d la prochaine fois.)'); return 0;
    }
    if (sous === 'exec') { let k = 1; while (a[k] && a[k][0] === '-') k++; const c = DK.ct(h, a[k]); if (!c) return ko(`Error response from daemon: No such container: ${a[k]}`); if (c.etat !== 'running') return ko(`Error response from daemon: container ${c.id} is not running`); if (!a[k + 1]) return ko('"docker exec" requires at least 2 arguments.'); if (/^(ba|z|da)?sh$/.test(a[k + 1]) && a.length === k + 2) return ko('(un terminal interactif dans un conteneur n\'est pas simulé : donnez la commande, par exemple docker exec ' + c.nom + ' ip a)'); return yield* dans(x, c.node, a.slice(k + 1)); }
    if (sous === 'logs') { const c = DK.ct(h, a[a.length - 1]); if (!c) return ko(`Error response from daemon: No such container: ${a[a.length - 1]}`); const s = c.service && c.node.services.get(c.service); for (const l of (s ? s.log : []).concat(c.log)) if (l !== 'arrêté' && l !== 'démarré') x.ln(l); return 0; }
    if (sous === 'port') { const c = DK.ct(h, a[1]); if (!c) return ko(`Error: No such container: ${a[1]}`); for (const p of c.ports) x.ln(`${p.c}/${p.proto} -> ${p.ip}:${p.h}`); return 0; }
    if (sous === 'stop' || sous === 'start' || sous === 'restart' || sous === 'rm' || sous === 'kill') { const f = a.includes('-f') || a.includes('--force'); for (const n of a.slice(1).filter(w => w[0] !== '-')) { const c = DK.ct(h, n); if (!c) { ko(`Error response from daemon: No such container: ${n}`); continue; } if (sous === 'rm') { if (c.etat === 'running' && !f) { ko(`Error response from daemon: cannot remove container "/${c.nom}": container is running: stop the container before removing or force remove`); continue; } DK.supprimer(h, c); } else if (sous === 'stop' || sous === 'kill') DK.arreter(h, c, sous === 'kill' ? 137 : 0); else if (sous === 'start') DK.demarrer(h, c); else { DK.arreter(h, c, 0); DK.demarrer(h, c); } x.ln(n); } return 0; }
    if (sous === 'inspect') { const fi = a.indexOf('-f') >= 0 ? a.indexOf('-f') : a.indexOf('--format'), fmt = fi >= 0 ? a[fi + 1] : null, cle = a.slice(1).filter((w, k, t) => w[0] !== '-' && t[k - 1] !== '-f' && t[k - 1] !== '--format')[0], c = DK.ct(h, cle); if (!c) return ko(`Error: No such object: ${cle}`, 1);
      const R = {}; for (const [k, z] of c.reseaux) { const r = d.reseaux.get(k); R[k] = { Aliases: z.alias, MacAddress: z.mac, Gateway: r.gw, IPAddress: z.ip, IPPrefixLen: r.p, NetworkID: r.id }; } const b = c.reseaux.get('bridge');
      const o = { Id: c.id, Created: x.sim.date().toISOString(), Path: c.cmd.split(' ')[0], State: { Status: c.etat, Running: c.etat === 'running', ExitCode: c.code }, Name: '/' + c.nom, Config: { Hostname: c.id.slice(0, 12), Image: c.image, ExposedPorts: Object.fromEntries(IMAGES[c.image].expose.map(p => [p, {}])) }, HostConfig: { NetworkMode: c.hote ? 'host' : [...c.reseaux.keys()][0] || 'none', PortBindings: Object.fromEntries(c.ports.map(p => [`${p.c}/${p.proto}`, [{ HostIp: '', HostPort: String(p.h) }]])) }, NetworkSettings: { SandboxKey: `/var/run/docker/netns/${hexa(h, 12)}`, Ports: Object.fromEntries(c.ports.map(p => [`${p.c}/${p.proto}`, [{ HostIp: p.ip, HostPort: String(p.h) }]])), Gateway: b ? '172.17.0.1' : '', IPAddress: b ? b.ip : '', IPPrefixLen: b ? 16 : 0, MacAddress: b ? b.mac : '', Networks: R } };
      if (fmt) { let t = fmt.replace(/\{\{\s*range\s+\.NetworkSettings\.Networks\s*\}\}(.*?)\{\{\s*end\s*\}\}/g, (m, corps) => Object.values(R).map(z => corps.replace(/\{\{\s*\.(\w+)\s*\}\}/g, (q, k) => z[k] !== undefined ? z[k] : '')).join('')); t = t.replace(/\{\{\s*((?:\.\w+)+)\s*\}\}/g, (m, chemin) => { let v = o; for (const k of chemin.split('.').filter(Boolean)) v = v == null ? undefined : v[k]; return v === undefined ? '<no value>' : typeof v === 'object' ? JSON.stringify(v) : String(v); }); x.ln(t); return 0; }
      x.ln(json([o])); return 0; }
    return ko(`docker: '${sous}' is not a docker command.\nSee 'docker --help'`);
  };
  C.docker.paquet = 'docker.io';
  RX.PAQUETS['docker.io'] = h => { DK.installer(h); }; RX.PAQUETS.docker = RX.PAQUETS['docker.io'];
})();

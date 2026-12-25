/* Le client openstack (python-openstackclient) et la commande haproxy.
   openstack parle, en vrai, à l'API HTTPS du fournisseur. Ici il agit directement sur le projet décrit dans sim.cloud
   (net/cloud.js), avec les tableaux, les noms de champs et les messages d'erreur du vrai client. */
(() => {
  const RX = globalThis.RX, C = RX.cmd, U = RX.util, IP = RX.ip, CL = RX.cloud;
  /* les tableaux de cliff, la bibliothèque d'affichage du client */
  const tableau = (x, tetes, lignes) => {
    const w = tetes.map((t, i) => Math.max(t.length, ...lignes.map(l => String(l[i]).length))), sep = '+' + w.map(n => '-'.repeat(n + 2)).join('+') + '+';
    x.ln(sep); x.ln('| ' + tetes.map((t, i) => U.pad(t, w[i])).join(' | ') + ' |'); x.ln(sep); for (const l of lignes) x.ln('| ' + l.map((v, i) => U.pad(String(v), w[i])).join(' | ') + ' |'); x.ln(sep);
  };
  /* -c COLONNE (plusieurs fois), -f value|table */
  const sortie = (x, o, tetes, lignes, champs) => {
    let T = tetes, L = lignes; if (o.c.length) { const k = o.c.map(c => tetes.indexOf(c)).filter(i => i >= 0); if (!k.length) { x.err(`No recognized column names in [${o.c.map(c => `'${c}'`).join(', ')}]. Recognized columns are (${tetes.map(t => `'${t}'`).join(', ')}).\n`); return 2; } T = k.map(i => tetes[i]); L = lignes.map(l => k.map(i => l[i])); }
    if (o.f === 'value') { for (const l of L) x.ln(l.join(' ')); return 0; }
    if (champs) { tableau(x, ['Field', 'Value'], T.map((t, i) => [t, L[0][i]])); return 0; } tableau(x, T, L); return 0;
  };
  const lire = a => { const o = { c: [], f: 'table', long: false, r: [], v: {} }; for (let i = 0; i < a.length; i++) { const w = a[i]; if (w === '-c' || w === '--column') o.c.push(a[++i]); else if (w === '-f' || w === '--format') o.f = a[++i]; else if (w === '--long') o.long = true; else if (w.startsWith('--')) { const [k, v] = w.slice(2).split('='); if (v !== undefined) o.v[k] = v; else if (/^(ingress|egress|ethertype)$/.test(k)) o.v[k] = true; else o.v[k] = a[++i]; } else o.r.push(w); } return o; };
  const sgId = (P, n) => (P.sg.get(n) || [...P.sg.values()].find(g => g.id === n));
  const srvDe = (P, n) => P.serveurs.get(n) || [...P.serveurs.values()].find(s => s.id === n);
  const reseaux = (P, s) => Object.entries(s.ips).map(([r, ip]) => `${(P.sousReseaux.find(x => x.nom === r) || {}).reseau || r}=${ip}${s.flottante ? ', ' + s.flottante : ''}`).join('; ');
  const quand = (sim, t) => new Date(sim.date0 + t).toISOString().replace(/\.\d+Z$/, 'Z');
  const regleChamps = (P, r) => ({ created_at: r.cree, description: '', direction: r.dir, ether_type: r.ether, id: r.id, name: 'None', port_range_max: r.ports ? r.ports[1] : 'None', port_range_min: r.ports ? r.ports[0] : 'None', project_id: P.projetId, protocol: r.proto || 'None', remote_address_group_id: 'None', remote_group_id: r.groupe ? P.sg.get(r.groupe).id : 'None', remote_ip_prefix: r.groupe ? 'None' : r.ip || 'None', revision_number: 0, security_group_id: r.sg, tags: '[]', updated_at: r.cree });

  C.openstack = x => {
    const sim = x.sim, P = sim.cloud, a = x.a.slice(1), ko = (m, c = 1) => { x.err(m + '\n'); return c; };
    if (!a.length || a[0] === '--help' || a[0] === 'help') { x.ln('usage: openstack [--os-cloud <cloud-config-name>] <command> [<args>]\n\nQuelques commandes :\n  server list | show | start | stop | reboot\n  server add security group | server remove security group\n  network list   subnet list   router list   floating ip list\n  security group list   security group rule list | create | delete\n  availability zone list'); return 0; }
    if (!P) return ko('Missing value auth-url required for auth plugin password');
    const o = lire(a), r = o.r, mots = r.slice(0, 4).join(' ');
    /* ---------- instances ---------- */
    if (mots.startsWith('server list')) {
      const L = [...P.serveurs.values()].sort((p, q) => q.cree - p.cree); if (!o.long) return sortie(x, o, ['ID', 'Name', 'Status', 'Networks', 'Image', 'Flavor'], L.map(s => [s.id, s.nom, s.etat, reseaux(P, s), s.image, s.flavor]));
      return sortie(x, o, ['ID', 'Name', 'Status', 'Task State', 'Power State', 'Networks', 'Image Name', 'Image ID', 'Flavor', 'Availability Zone', 'Host', 'Properties'], L.map(s => [s.id, s.nom, s.etat, 'None', s.etat === 'ACTIVE' ? 'Running' : 'Shutdown', reseaux(P, s), s.image, P.imageId, s.flavor, s.zone, '', '']));
    }
    if (mots.startsWith('server show')) { const s = srvDe(P, r[2] || ''); if (!s) return ko(`No server with a name or ID of '${r[2] || ''}' exists.`); const F = { 'OS-DCF:diskConfig': 'MANUAL', 'OS-EXT-AZ:availability_zone': s.zone, 'OS-EXT-STS:power_state': s.etat === 'ACTIVE' ? 'Running' : 'Shutdown', 'OS-EXT-STS:task_state': 'None', 'OS-EXT-STS:vm_state': s.etat === 'ACTIVE' ? 'active' : 'stopped', 'OS-SRV-USG:launched_at': quand(sim, s.cree).replace('Z', '.000000'), accessIPv4: '', accessIPv6: '', addresses: reseaux(P, s), config_drive: '', created: quand(sim, s.cree), flavor: `${s.flavor} (${s.flavorId})`, hostId: s.hote, id: s.id, image: `${s.image} (${P.imageId})`, key_name: 'dossou', name: s.nom, progress: 0, project_id: P.projetId, properties: '', security_groups: s.sg.map(g => `name='${g}'`).join('\n'), status: s.etat, updated: quand(sim, s.maj || s.cree), user_id: P.userId, volumes_attached: '' }; const T = Object.keys(F); return sortie(x, o, T, [T.map(k => F[k])], true); }
    if (/^server (stop|start|reboot)/.test(mots)) {
      const act = r[1]; if (!r[2]) return ko(`usage: openstack server ${act} [-h] <server> [<server> ...]\nopenstack server ${act}: error: the following arguments are required: <server>`, 2);
      for (const n of r.slice(2)) { const s = srvDe(P, n); if (!s) return ko(`No server with a name or ID of '${n}' exists.`); const req = `req-${CL.uuid(sim)}`;
        if (act === 'stop') { if (s.etat !== 'ACTIVE') return ko(`Cannot 'stop' instance ${s.id} while it is in vm_state stopped (HTTP 409) (Request-ID: ${req})`); CL.eteindre(sim, s); }
        else if (act === 'start') { if (s.etat === 'ACTIVE') return ko(`Cannot 'start' instance ${s.id} while it is in vm_state active (HTTP 409) (Request-ID: ${req})`); CL.allumer(sim, s); }
        else { CL.eteindre(sim, s); CL.allumer(sim, s); }
        s.maj = sim.now; sim.noter({ node: s.node, L: 7, k: 'appli', s: { stop: `Le fournisseur éteint l'instance ${s.nom}, comme on coupe le courant d'une machine.`, start: `Le fournisseur rallume l'instance ${s.nom} : elle redémarre et relance ses services.`, reboot: `Le fournisseur redémarre l'instance ${s.nom}.` }[act], x: `API : server ${act} ${s.nom}` }); RX.ns && RX.ns.redessiner(sim); }
      return 0;
    }
    if (/^server (add|remove) security group/.test(mots)) { const s = srvDe(P, r[4] || ''), g = sgId(P, r[5] || ''); if (!s) return ko(`No server with a name or ID of '${r[4] || ''}' exists.`); if (!g) return ko(`No SecurityGroup found for ${r[5] || ''}`); if (r[1] === 'add') { if (!s.sg.includes(g.nom)) s.sg.push(g.nom); } else { if (!s.sg.includes(g.nom)) return ko(`Security group ${g.nom} not associated with the instance ${s.id} (HTTP 404)`); s.sg = s.sg.filter(n => n !== g.nom); } return 0; }
    /* ---------- réseaux ---------- */
    if (mots.startsWith('network list')) return sortie(x, o, ['ID', 'Name', 'Subnets'], P.reseaux.map(n => [n.id, n.nom, P.sousReseaux.filter(s => s.reseau === n.nom).map(s => s.id).join(', ')]));
    if (mots.startsWith('subnet list')) return sortie(x, o, ['ID', 'Name', 'Network', 'Subnet'], P.sousReseaux.map(s => [s.id, s.nom, P.reseaux.find(n => n.nom === s.reseau).id, s.cidr]));
    if (mots.startsWith('router list')) return sortie(x, o, ['ID', 'Name', 'Status', 'State', 'Project', 'Distributed', 'HA'], P.routeurs.map(t => [t.id, t.nom, 'ACTIVE', 'UP', P.projetId, 'False', 'False']));
    if (mots.startsWith('floating ip list')) return sortie(x, o, ['ID', 'Floating IP Address', 'Fixed IP Address', 'Port', 'Floating Network', 'Project'], P.flottantes.map(f => [f.id, f.ip, f.fixe || 'None', f.port || 'None', P.reseaux.find(n => n.externe).id, P.projetId]));
    if (mots.startsWith('availability zone list')) return sortie(x, o, ['Zone Name', 'Zone Status'], P.zones.map(z => [z, 'available']));
    /* ---------- groupes de sécurité ---------- */
    if (r[0] === 'security' && r[1] === 'group') {
      if (r[2] === 'list') return sortie(x, o, ['ID', 'Name', 'Description', 'Project', 'Tags'], [...P.sg.values()].map(g => [g.id, g.nom, g.desc, P.projetId, '[]']));
      if (r[2] === 'rule' && r[3] === 'list') { const L = r[4] ? [sgId(P, r[4])] : [...P.sg.values()]; if (!L[0]) return ko(`Error while executing command: No SecurityGroup found for ${r[4]}`); return sortie(x, o, ['ID', 'IP Protocol', 'Ethertype', 'IP Range', 'Port Range', 'Direction', 'Remote Security Group', 'Remote Address Group'], L.flatMap(g => g.regles).map(q => [q.id, q.proto || 'None', q.ether, q.groupe ? 'None' : q.ip || 'None', q.ports ? `${q.ports[0]}:${q.ports[1]}` : '', q.dir, q.groupe ? P.sg.get(q.groupe).id : 'None', 'None'])); }
      if (r[2] === 'rule' && r[3] === 'create') {
        const g = sgId(P, r[4] || ''); if (!r[4]) return ko('usage: openstack security group rule create [-h] [...] <group>\nopenstack security group rule create: error: the following arguments are required: <group>', 2); if (!g) return ko(`Error while executing command: No SecurityGroup found for ${r[4]}`);
        const v = o.v, pr = (v.protocol || 'tcp').toLowerCase(), proto = pr === 'any' ? null : pr; if (proto && !/^(tcp|udp|icmp)$/.test(proto)) return ko(`Error while executing command: BadRequestException: 400, Security group rule protocol ${proto} not supported. Only protocol values [None, 'ah', 'dccp', 'egp', 'esp', 'gre', 'icmp', ...] and integer representations [0 to 255] are supported.`);
        if (v['remote-ip'] && v['remote-group']) return ko('openstack security group rule create: error: argument --remote-group: not allowed with argument --remote-ip', 2);
        let ports = null; if (v['dst-port']) { const m = String(v['dst-port']).match(/^(\d+)(?::(\d+))?$/); if (!m) return ko(`openstack security group rule create: error: argument --dst-port: invalid value: '${v['dst-port']}'`, 2); ports = [+m[1], +(m[2] || m[1])]; if (!proto || proto === 'icmp') ports = null; }
        const rg = v['remote-group'] ? sgId(P, v['remote-group']) : null; if (v['remote-group'] && !rg) return ko(`Error while executing command: No SecurityGroup found for ${v['remote-group']}`);
        const ip = rg ? null : v['remote-ip'] || '0.0.0.0/0'; if (ip && !/^[\d.]+\/\d+$/.test(ip)) return ko(`Error while executing command: BadRequestException: 400, Invalid input for remote_ip_prefix. Reason: '${ip}' is not a valid IP subnet.`);
        const q = { id: CL.uuid(sim), sg: g.id, dir: v.egress ? 'egress' : 'ingress', ether: 'IPv4', proto, ports, ip, groupe: rg ? rg.nom : null, cree: quand(sim, sim.now) };
        const deja = g.regles.find(z => z.dir === q.dir && z.ether === q.ether && z.proto === q.proto && String(z.ports) === String(q.ports) && z.ip === q.ip && z.groupe === q.groupe); if (deja) return ko(`Error while executing command: ConflictException: 409, Security group rule already exists. Rule id is ${deja.id}.`);
        g.regles.push(q); sim.noter({ node: x.h.id, L: 7, k: 'appli', s: `L'API du fournisseur ajoute la règle au groupe « ${g.nom} ». Elle s'applique tout de suite, sur la prise virtuelle de chaque instance de ce groupe.`, x: `API : security group rule create ${g.nom}` });
        const F = regleChamps(P, q), T = Object.keys(F); return sortie(x, o, T, [T.map(k => F[k])], true);
      }
      if (r[2] === 'rule' && r[3] === 'delete') { if (!r[4]) return ko('usage: openstack security group rule delete [-h] <rule> [<rule> ...]', 2); for (const id of r.slice(4)) { const g = [...P.sg.values()].find(z => z.regles.some(q => q.id === id || q.id.startsWith(id) && id.length >= 8)); if (!g) return ko(`Failed to delete rule with ID '${id}': No SecurityGroupRule found for ${id}\n1 of 1 rules failed to delete.`); g.regles = g.regles.filter(q => !(q.id === id || q.id.startsWith(id) && id.length >= 8)); } return 0; }
    }
    return ko(`openstack: '${r.join(' ')}' is not an openstack command. See 'openstack --help'.`, 2);
  };
  C.openstack.paquet = 'python3-openstackclient';
  RX.PAQUETS = RX.PAQUETS || {}; RX.PAQUETS['python3-openstackclient'] = () => { };

  /* haproxy -c -f fichier, haproxy -v */
  C.haproxy = x => {
    const a = x.a.slice(1); if (a.includes('-v') || a.includes('-vv')) { x.ln('HAProxy version 3.0.11-1 2025/06/04 - https://haproxy.org/\nStatus: long-term supported branch - will stop receiving fixes around Q2 2029.\nKnown bugs: http://www.haproxy.org/bugs/bugs-3.0.11.html\nRunning on: Linux 6.12.48+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.48-1 x86_64'); return 0; }
    const i = a.indexOf('-f'); if (!a.includes('-c') || i < 0 || !a[i + 1]) { x.err('(dans le simulateur, haproxy se lance par systemctl start haproxy ; ici : haproxy -c -f /etc/haproxy/haproxy.cfg pour vérifier une configuration, haproxy -v pour la version)\n'); return 1; }
    const r = CL.verifier(x.h, x.fichier(a[i + 1])); if (r.code) x.err(r.txt + '\n'); else x.ln(r.txt); return r.code;
  };
  C.haproxy.paquet = 'haproxy';
})();

/* Espaces de noms réseau, câbles virtuels (veth) et ponts Linux : ce sur quoi reposent les conteneurs.
   Un espace de noms (netns) devient une machine du simulateur, posée à côté de son hôte : ses propres cartes,
   routes, voisins et pare-feu, mais le même disque que l'hôte (comme dans Linux).
   Un câble veth est un vrai lien du simulateur entre deux cartes. Un pont (bridge) est un switch interne,
   relié à l'hôte par sa carte br0 ; une carte « esclave » d'un pont lui cède son câble. */
(() => {
  const RX = globalThis.RX, IP = RX.ip;
  const LIEN = { lat: 0.01, debit: 10000, type: 'virtuel' };
  let nVeth = 0;
  const NS = RX.ns = {
    liste(h) { return h.netns || (h.netns = new Map()); },
    hoteDe(n) { return n.hoteParent || n; },
    /* le noyau tire au sort l'adresse MAC des cartes virtuelles, avec le bit « administrée localement » */
    macLocale(h) { const r = () => Math.floor(h.sim.hasard() * 256); return [(r() & 0xfc) | 0x02, r(), r(), r(), r(), r()].map(v => v.toString(16).padStart(2, '0')).join(':'); },
    redessiner(sim) { if (sim.surTopo) sim.surTopo(); },
    /* une place libre autour de l'hôte, pour l'afficher */
    /* une place libre pour l'afficher : autour de son pont s'il en a un, sinon autour de l'hôte ;
       loin des autres machines et des câbles, et dans le cadre déjà occupé par le réseau */
    place(h, c) {
      c = c || h; const sim = h.sim, N = [...sim.noeuds.values()].filter(n => n !== c && Number.isFinite(n.x)), xs = N.map(n => n.x).concat(c.x), ys = N.map(n => n.y).concat(c.y);
      const X0 = Math.min(...xs) - 10, X1 = Math.max(...xs) + 10, Y0 = Math.min(...ys) - 10, Y1 = Math.max(...ys) + 10, S = [...sim.liens.values()].filter(l => Number.isFinite(l.a.n.x) && Number.isFinite(l.b.n.x));
      const seg = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0; return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); };
      const loin = c !== h ? Math.atan2(c.y - h.y, c.x - h.x) : null; let best = null;
      for (const r of c === h ? [110, 150, 195] : [85, 125, 165]) {
        for (let i = 0; i < 16; i++) {
          const a = i * Math.PI / 8, p = { x: Math.round(c.x + r * Math.cos(a)), y: Math.round(c.y + r * Math.sin(a)) };
          let d = Math.min(...N.map(n => Math.hypot(n.x - p.x, n.y - p.y)), ...S.map(l => seg(p, l.a.n, l.b.n) + 30));
          if (p.x < X0 || p.x > X1 || p.y < Y0 || p.y > Y1) d -= 200; if (loin !== null) d += 12 * Math.cos(a - loin); d -= r / 10;
          if (!best || d > best.d) best = { x: p.x, y: p.y, d };
        }
        if (best.d >= 75) break;
      }
      return { x: best.x, y: best.y };
    },
    creer(h, nom, o = {}) {
      const L = o.cache ? (h.nsCaches || (h.nsCaches = new Map())) : NS.liste(h); if (L.has(nom)) return null; const sim = h.sim, id = `${h.id}~${nom}`, p = NS.place(h, o.pres);
      const n = RX.poserNoeud(sim, { id, nom: o.titre || nom, type: 'pc', icone: o.icone || 'conteneur', ip6: o.ip6 !== false, x: p.x, y: p.y, zone: o.zone, hostname: o.hostname || (h.fs ? (h.fs.lire('/etc/hostname') || h.id).trim() : h.id) });
      n.hoteParent = h; n.nsNom = nom; n.conteneur = !!o.conteneur;
      if (!o.disquePropre) { n.fs = h.fs; n.installes = h.installes; n.comptes = h.comptes; }
      n.ifs.get('lo').up = !!o.loUp; /* dans un espace neuf, même lo est éteinte */
      if (!o.loUp) n.rt = n.rt.filter(r => r.dev !== 'lo');
      L.set(nom, n); NS.redessiner(sim); return n;
    },
    detruire(h, nom, cache) {
      const L = cache ? (h.nsCaches || new Map()) : NS.liste(h), n = L.get(nom); if (!n) return false;
      for (const s of [...n.services.keys()]) RX.arreterService(n, s);
      for (const f of [...n.ifs.values()]) if (f.veth) { const q = NS.pair(n, f); if (q) { NS.retirerIf(q.n, q.i); } }
      L.delete(nom); h.sim.retirer(n.id); NS.redessiner(h.sim); return true;
    },
    retirerIf(n, nom) { const f = n.ifs.get(nom); if (!f) return; if (f.master) NS.sansMaitre(n, nom); const l = f.lien; if (l) n.sim.couper(l.id); n.ifUp(nom, false); n.rt = n.rt.filter(r => r.dev !== nom); n.ifs.delete(nom); },
    /* l'autre bout d'un câble veth (même s'il est passé par un pont) */
    pair(n, f) { if (!f.veth) return null; for (const m of n.sim.noeuds.values()) if (m.ifs) for (const g of m.ifs.values()) if (g !== f && g.veth && g.veth.id === f.veth.id) return { n: m, i: g.nom, f: g }; return null; },
    veth(h, a, b, cible) {
      const hb = cible || h; if (h.ifs.has(a) || hb.ifs.has(b) || (hb === h && a === b)) return 'RTNETLINK answers: File exists'; const id = ++nVeth;
      const fa = h.ajouterIf(a, { up: false, mac: NS.macLocale(h) }), fb = hb.ajouterIf(b, { up: false, mac: NS.macLocale(h) }); fa.veth = { id }; fb.veth = { id };
      h.sim.relier(h, a, hb, b, Object.assign({ id: `veth${id}` }, LIEN)); NS.redessiner(h.sim); return null;
    },
    /* ip link set X name Y : la carte change de nom, son câble et ses routes suivent */
    renommer(h, a, b) {
      const f = h.ifs.get(a); if (!f) return `Cannot find device "${a}"`; if (h.ifs.has(b)) return 'RTNETLINK answers: File exists'; if (f.up) return 'RTNETLINK answers: Device or resource busy';
      const L = [...h.ifs]; h.ifs.clear(); for (const [k, v] of L) h.ifs.set(k === a ? b : k, v); f.nom = b;
      for (const l of h.sim.liens.values()) for (const c of [l.a, l.b]) if (c.n === h && c.i === a) c.i = b;
      for (const r of h.rt) if (r.dev === a) r.dev = b; for (const v of h.voisins.values()) if (v.dev === a) v.dev = b; for (const g of h.ifs.values()) if (g.master === a) g.master = b; NS.redessiner(h.sim); return null;
    },
    /* le bout de câble qui touche la carte nom (si la carte est esclave d'un pont, c'est le port du pont) */
    bout(n, nom) { const f = n.ifs.get(nom); if (f.master) { const sw = n.sim.noeuds.get(n.ifs.get(f.master).pont), q = sw && sw.ports[f.port]; return q && q.lien ? { l: q.lien, cote: q.lien.a.n === sw && q.lien.a.i === f.port ? 'a' : 'b', sw } : null; } const l = f.lien; return l ? { l, cote: l.a.n === n && l.a.i === nom ? 'a' : 'b' } : null; },
    deplacer(h, nom, cible) {
      const f = h.ifs.get(nom); if (!f) return `Cannot find device "${nom}"`; if (cible.ifs.has(nom)) return 'RTNETLINK answers: File exists';
      if (!f.veth) return 'RTNETLINK answers: Invalid argument (seules les cartes veth se déplacent dans ce simulateur)';
      if (f.master) NS.sansMaitre(h, nom);
      const l = f.lien, autre = l ? (l.a.n === h && l.a.i === nom ? l.b : l.a) : null, opt = l ? { lat: l.lat, debit: l.debit, type: l.type } : LIEN;
      if (l) h.sim.couper(l.id); h.ifUp(nom, false); h.rt = h.rt.filter(r => r.dev !== nom); h.ifs.delete(nom);
      const g = cible.ajouterIf(nom, { mac: f.mac, up: false }); g.veth = f.veth;
      if (autre) h.sim.relier(autre.n, autre.i, cible, nom, Object.assign({ id: `veth${f.veth.id}` }, opt)); NS.redessiner(h.sim); return null;
    },
    pont(h, nom) {
      if (h.ifs.has(nom)) return 'RTNETLINK answers: File exists'; const sim = h.sim, id = `${h.id}~${nom}`, p = NS.place(h);
      const sw = RX.poserNoeud(sim, { id, nom, type: 'switch', ports: 16, x: p.x, y: p.y, interne: true }); sw.pontDe = h; sw.nomPont = nom; sw.hoteParent = h;
      const f = h.ajouterIf(nom, { up: false, mac: NS.macLocale(h) }); f.pont = id; sim.relier(h, nom, sw, 'p1', Object.assign({ id: `${id}-int` }, LIEN)); NS.redessiner(sim); return null;
    },
    maitre(h, nom, pont) {
      const f = h.ifs.get(nom), b = h.ifs.get(pont); if (!f) return `Cannot find device "${nom}"`; if (!b || !b.pont) return `Error: argument "${pont}" is wrong: Device does not exist`;
      if (f.pont) return 'Error: Device can not be enslaved to itself.'; if (f.master === pont) return null; if (f.master) NS.sansMaitre(h, nom);
      const sw = h.sim.noeuds.get(b.pont), port = sw.ordre.find(p => p !== 'p1' && !sw.ports[p].lien); if (!port) return 'RTNETLINK answers: No space left on device';
      const l = f.lien, autre = l ? (l.a.n === h && l.a.i === nom ? l.b : l.a) : null, opt = l ? { lat: l.lat, debit: l.debit, type: l.type } : LIEN;
      if (l) h.sim.couper(l.id); f.master = pont; f.port = port; f.addrs = f.addrs.filter(a => !IP.isLL || !IP.isLL(a.ip)); h.rt = h.rt.filter(r => r.dev !== nom);
      sw.ports[port].up = f.up; if (autre) h.sim.relier(sw, port, autre.n, autre.i, Object.assign({ id: f.veth ? `veth${f.veth.id}` : `${sw.id}.${port}` }, opt)); NS.redessiner(h.sim); return null;
    },
    sansMaitre(h, nom) {
      const f = h.ifs.get(nom); if (!f || !f.master) return null; const sw = h.sim.noeuds.get(h.ifs.get(f.master).pont), q = sw && sw.ports[f.port], l = q && q.lien;
      const autre = l ? (l.a.n === sw ? l.b : l.a) : null, opt = l ? { lat: l.lat, debit: l.debit, type: l.type } : LIEN;
      if (l) h.sim.couper(l.id); delete f.master; delete f.port; if (autre) h.sim.relier(h, nom, autre.n, autre.i, Object.assign({ id: f.veth ? `veth${f.veth.id}` : undefined }, opt)); if (f.up) h._ll(f); NS.redessiner(h.sim); return null;
    },
    detruirePont(h, nom) { const f = h.ifs.get(nom); for (const g of [...h.ifs.values()]) if (g.master === nom) NS.sansMaitre(h, g.nom); h.sim.retirer(f.pont); h.ifUp(nom, false); h.ifs.delete(nom); NS.redessiner(h.sim); },
  };

  /* La porteuse d'une carte veth dépend de l'autre bout ; celle d'une esclave, du port du pont ; celle d'un pont, de ses ports. */
  const H = RX.Hote.prototype, lienOk0 = H.lienOk, ifUp0 = H.ifUp;
  H.lienOk = function (f) {
    if (f && f.master) { const b = NS.bout(this, f.nom); if (!b || !b.l.up) return false; const o = b.cote === 'a' ? b.l.b : b.l.a, g = o.n.ifs && o.n.ifs.get(o.i); return !g || g.up; }
    if (f && f.pont) { const sw = this.sim.noeuds.get(f.pont); return !!sw && sw.ordre.some(p => p !== 'p1' && sw.ports[p].lien && sw.ports[p].up); }
    if (f && f.veth) { const l = f.lien; if (!l || !l.up) return false; const o = l.a.n === this && l.a.i === f.nom ? l.b : l.a, g = o.n.ifs ? o.n.ifs.get(o.i) : null, q = o.n.ports ? o.n.ports[o.i] : null; return g ? g.up : q ? q.up : true; }
    return lienOk0.call(this, f);
  };
  H.ifUp = function (nom, up) { const r = ifUp0.call(this, nom, up), f = this.ifs.get(nom); if (f && f.master) { const sw = this.sim.noeuds.get(this.ifs.get(f.master).pont); if (sw && sw.ports[f.port]) sw.ports[f.port].up = up; f.addrs = f.addrs.filter(a => !IP.isLL(a.ip)); this.rt = this.rt.filter(r => r.dev !== nom); } return r; };

  /* Une carte veth n'émet que si les deux bouts sont allumés : comme une prise sans porteuse. */
  const emettre0 = RX.Sim.prototype.emettre;
  RX.Sim.prototype.emettre = function (n, i, octets, jid, sens) {
    const p = n.prise && n.prise(i), l = p && p.lien;
    if (l && l.type === 'virtuel') { const o = l.a.n === n && l.a.i === i ? l.b : l.a, g = o.n.ifs ? o.n.ifs.get(o.i) : null, q = o.n.ports ? o.n.ports[o.i] : null; if ((g && !g.up) || (q && !q.up)) return; }
    return emettre0.call(this, n, i, octets, jid, sens);
  };
})();

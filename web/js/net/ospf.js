/* OSPF simplifié, tel que le fait FRRouting (le logiciel de routage des routeurs Linux).
   Ce qui est fidèle : les Hello toutes les 10 s vers 224.0.0.5 (protocole IP 89), le voisin qui passe de Init à 2-Way puis Full,
   la base de données des liens (une fiche par routeur, la « LSA routeur »), son inondation de proche en proche avec un numéro
   de séquence, le calcul de Dijkstra, le coût = 100 Mbit/s ÷ débit du lien, les routes « proto ospf » dans la table du noyau,
   la panne détectée tout de suite quand le câble tombe, ou au bout de 40 s de silence (dead interval).
   Ce qui est simplifié : une seule zone (area 0), pas d'élection de routeur désigné sur un réseau partagé (chaque voisin est
   relié directement), pas d'accusés de réception, et le contenu des paquets est codé en texte plutôt qu'en binaire. */
(function () {
  'use strict';
  const RX = globalThis.RX, U = RX.util, IP = RX.ip;
  const HELLO = 10000, DEAD = 40000, TOUS = '224.0.0.5', AIRE = '0.0.0.0';
  const TYPES = { 1: 'Hello', 2: 'Database Description', 3: 'LS-Request', 4: 'LS-Update', 5: 'LS-Ack' };

  class OSPF {
    constructor(h, c = {}) {
      this.h = h; this.ridFixe = c.rid || null; this.reseaux = []; this.passifs = new Set(c.passifs || []); this.couts = Object.assign({}, c.couts); this.orig = !!c.orig;
      this.vois = new Map(); this.lsdb = new Map(); this.seq = 0x80000000; this.nSpf = 0; this.tic = null; this.spfTic = null; this.depuis = new Map(); this.dernierSpf = null;
      for (const r of c.reseaux || []) { const [net, p] = r.split('/'); this.reseaux.push({ net, p: +p, aire: AIRE }); }  /* démarrage plus tard, une fois les câbles posés */
    }
    get rid() { if (this.ridFixe) return this.ridFixe; const L = this.h.adresses(4).filter(a => a.dev !== 'lo').map(a => a.ip).sort((a, b) => IP.n(b) - IP.n(a)); return L[0] || '0.0.0.0'; }
    ajouterReseau(t, aire = AIRE) { const [net, p] = t.split('/'); if (!IP.ok(net) || !(+p >= 0 && +p <= 32)) return 'Préfixe invalide'; if (this.reseaux.some(n => n.net === net && n.p === +p)) return null; this.reseaux.push({ net, p: +p, aire }); const dejaLa = !!this.tic; this.demarrer(); if (dejaLa) for (const f of this.actives()) if (this.parle(f) && f.addrs.some(a => IP.v(a.ip) === 4 && IP.inNet(a.ip, net, +p))) this.envoyerHello(f); return null; }
    retirerReseau(t) { const [net, p] = t.split('/'); const n = this.reseaux.length; this.reseaux = this.reseaux.filter(r => !(r.net === net && r.p === +p)); if (n !== this.reseaux.length) { this._nettoyer(); this.majLSA(); } }
    adr(f) { return f.addrs.find(a => IP.v(a.ip) === 4 && this.reseaux.some(n => IP.inNet(a.ip, n.net, n.p))); }
    actives() { return [...this.h.ifs.values()].filter(f => f.nom !== 'lo' && f.up && this.adr(f)); }
    parle(f) { return !this.passifs.has(f.nom) && this.h.lienOk(f); }
    cout(f) { if (this.couts[f.nom]) return this.couts[f.nom]; const d = (f.lien && f.lien.debit) || 1000; return Math.max(1, Math.floor(100 / d)); }

    demarrer() { if (!this.h.allume && this.h.allume !== undefined) return; if (!this.tic) this._hello(); this.majLSA(); }
    arreter() { if (this.tic) this.h.sim.annuler(this.tic); this.tic = null; for (const v of this.vois.values()) if (v.mort) this.h.sim.annuler(v.mort); this.vois.clear(); this.lsdb.clear(); this._installer([]); }
    _hello() {
      this.tic = null; if (!this.reseaux.length) return;
      for (const f of this.actives()) if (this.parle(f)) this.envoyerHello(f);
      this._nettoyer(); this.tic = this.h.sim.fond(HELLO, () => this._hello());
    }
    envoyerHello(f) { const a = this.adr(f); this._envoyer(f, TOUS, { t: 1, rid: this.rid, aire: AIRE, masque: IP.mask(a.p), hello: HELLO / 1000, dead: DEAD / 1000, prio: 1, vus: [...this.vois.values()].filter(v => v.dev === f.nom).map(v => v.rid) }, `${this.h.nom} envoie un Hello OSPF sur ${f.nom} : « Je suis ${this.rid}, qui est là ? »`); }
    _envoyer(f, dst, m, s) {
      const a = this.adr(f); if (!a) return; const jid = this.h.sim.trajet('OSPF ' + TYPES[m.t], { de: this.h.id, dst });
      this.h.noter(3, 'ospf', s, `OSPFv2 ${TYPES[m.t]}, routeur ${this.rid}, zone ${AIRE}`, { jid, dir: 'down' });
      this.h.envoyer({ ip: { src: a.ip, dst, ttl: 1, proto: 89, tos: 0xc0 }, data: U.utf8(JSON.stringify(m)) }, { jid, dev: f.nom });
    }
    /* Un voisin qui se tait depuis 40 s, ou dont le câble est tombé, n'est plus un voisin. */
    _nettoyer() { let ch = false; const now = this.h.sim.now; for (const [r, v] of this.vois) { const f = this.h.ifs.get(v.dev); if (!f || !this.adr(f) || !this.parle(f) || now - v.vu > DEAD) { this.vois.delete(r); if (v.mort) this.h.sim.annuler(v.mort); ch = true; this.h.noter(3, 'ospf', `${this.h.nom} perd son voisin OSPF ${r} : ${!f || !this.parle(f) ? 'le lien est tombé' : 'aucun Hello depuis 40 secondes'}.`, `voisin ${r} : Full → Down`, {}); } } if (ch) this.majLSA(); }
    surLien(dev, up) { if (up) { const f = this.h.ifs.get(dev); if (f && this.adr(f) && this.parle(f)) this.envoyerHello(f); } else { this.h.rt = this.h.rt.filter(r => !(r.proto === 'ospf' && r.dev === dev)); this._nettoyer(); } }  /* comme zebra : les routes qui passaient par un câble mort disparaissent sur-le-champ */

    recevoir(p, dev, jid) {
      const f = this.h.ifs.get(dev); if (!f || !this.adr(f) || this.passifs.has(dev)) return; let m; try { m = JSON.parse(U.text(p.data)); } catch (e) { return; } if (m.rid === this.rid) return;
      if (m.t === 1) {
        if (m.hello !== HELLO / 1000 || m.dead !== DEAD / 1000) { this.h.noter(3, 'ospf', `${this.h.nom} ignore le Hello de ${m.rid} : leurs minuteries ne sont pas réglées pareil.`, 'Hello : timers différents', { jid, dir: 'up' }); return; }
        if (m.masque !== IP.mask(this.adr(f).p)) { this.h.noter(3, 'ospf', `${this.h.nom} ignore le Hello de ${m.rid} : ils ne sont pas sur le même réseau (masques différents).`, 'Hello : masque différent', { jid, dir: 'up' }); return; }
        let v = this.vois.get(m.rid), nouveau = !v; if (!v) { v = { rid: m.rid, ip: p.ip.src, dev, etat: 'Init', depuis: this.h.sim.now, prio: m.prio }; this.vois.set(m.rid, v); }
        v.vu = this.h.sim.now; v.ip = p.ip.src; if (v.mort) this.h.sim.annuler(v.mort); v.mort = this.h.sim.fond(DEAD + 1, () => { v.mort = null; this._nettoyer(); }); /* chaque Hello remet à zéro le compte à rebours de 40 s */ const moi = (m.vus || []).includes(this.rid);
        if (!moi && v.etat === 'Full') { v.etat = 'Init'; this.majLSA(); }
        this.h.noter(3, 'ospf', moi ? `${this.h.nom} reçoit le Hello de ${m.rid}, qui le cite : ils se connaissent tous les deux.` : `${this.h.nom} découvre ${m.rid} sur ${dev}.`, `Hello de ${m.rid} : ${moi ? '2-Way' : 'Init'}`, { jid, dir: 'up' });
        if (moi && (v.etat === 'Init' || v.etat === '2-Way')) { v.etat = 'Loading'; v.depuis = this.h.sim.now; this.envoyerBase(v); }
        if (nouveau || !moi) this.envoyerHello(f);
      } else if (m.t === 4) {
        const v = this.vois.get(m.rid); let ch = false, monLSA = false;
        for (const l of m.lsas || []) {
          if (l.rid === this.rid) { if (l.seq > this.seq) { this.seq = l.seq; monLSA = true; } continue; }  /* une copie plus récente de ma propre fiche (après un redémarrage) : je la rends caduque */
          const c = this.lsdb.get(l.rid); if (c && c.seq >= l.seq) continue;
          this.lsdb.set(l.rid, Object.assign({}, l, { recu: this.h.sim.now })); ch = true; this._inonder([l], m.rid);
        }
        if (v && v.etat !== 'Full') { v.etat = 'Full'; v.depuis = this.h.sim.now; this.h.noter(3, 'ospf', `${this.h.nom} et ${m.rid} ont échangé leurs bases : ils sont voisins complets (Full).`, `voisin ${m.rid} : Full`, { jid, dir: 'up' }); this.majLSA(monLSA); }
        else if (monLSA) this.majLSA(true);
        if (ch) this._planifierSpf();
      }
    }
    envoyerBase(v) { const f = this.h.ifs.get(v.dev); this._envoyer(f, v.ip, { t: 4, rid: this.rid, lsas: [...this.lsdb.values()].map(l => this._net(l)) }, `${this.h.nom} envoie toute sa base de données des liens à ${v.rid}.`); }
    _net(l) { const { recu, ...r } = l; return r; }
    _inonder(lsas, sauf) { for (const v of this.vois.values()) if (v.etat === 'Full' && v.rid !== sauf) this._envoyer(this.h.ifs.get(v.dev), v.ip, { t: 4, rid: this.rid, lsas: lsas.map(l => this._net(l)) }, `${this.h.nom} fait suivre une mise à jour (LS-Update) à ${v.rid} : ${lsas.length > 1 ? lsas.length + ' fiches' : 'la fiche de ' + lsas[0].rid}.`); }
    /* Ma fiche : mes voisins complets avec le coût pour les joindre, et mes réseaux. */
    majLSA(forcer) {
      const liens = [], act = this.actives();
      for (const v of this.vois.values()) { const f = this.h.ifs.get(v.dev); if (v.etat === 'Full' && f) liens.push({ type: 'rtr', rid: v.rid, cout: this.cout(f) }); }
      for (const f of act) { const a = this.adr(f); liens.push({ type: 'stub', net: IP.net(a.ip, a.p), p: a.p, cout: this.cout(f) }); }
      const ext = this.orig && this.h.rt.some(r => r.p === 0 && IP.v(r.dst) === 4 && r.proto !== 'ospf') ? [{ net: '0.0.0.0', p: 0, cout: 10 }] : [];
      const anc = this.lsdb.get(this.rid), cle = JSON.stringify([liens, ext]);
      if (anc && !forcer && JSON.stringify([anc.liens, anc.ext]) === cle) return;
      const l = { rid: this.rid, seq: ++this.seq, liens, ext, recu: this.h.sim.now }; this.lsdb.set(this.rid, l); this._inonder([l]); this._planifierSpf();
    }
    _planifierSpf() { if (this.spfTic) return; this.spfTic = this.h.sim.dans(0, () => { this.spfTic = null; this.spf(); }); }
    /* Dijkstra : le plus court chemin vers chaque routeur, puis vers chaque réseau. Un lien ne compte que s'il est déclaré des deux côtés. */
    spf() {
      const moi = this.rid, D = new Map([[moi, 0]]), saut = new Map(), fait = new Set(), lien = (a, b) => { const l = this.lsdb.get(b); return l && l.liens.some(x => x.type === 'rtr' && x.rid === a); };
      for (; ;) {
        let u = null; for (const [r, d] of D) if (!fait.has(r) && (u === null || d < D.get(u) || (d === D.get(u) && IP.n(r) < IP.n(u)))) u = r; if (u === null) break; fait.add(u); const l = this.lsdb.get(u); if (!l) continue;
        for (const x of l.liens) if (x.type === 'rtr' && lien(u, x.rid)) { const nd = D.get(u) + x.cout; if (!D.has(x.rid) || nd < D.get(x.rid)) { D.set(x.rid, nd); saut.set(x.rid, u === moi ? x.rid : saut.get(u)); } }
      }
      const R = new Map(), miens = new Set(this.h.adresses(4).map(a => IP.net(a.ip, a.p) + '/' + a.p));
      for (const [r, d] of D) { if (r === moi) continue; const l = this.lsdb.get(r), v = this.vois.get(saut.get(r)); if (!l || !v) continue;
        for (const x of l.liens) if (x.type === 'stub') { const k = x.net + '/' + x.p, c = d + x.cout; if (miens.has(k)) continue; if (!R.has(k) || c < R.get(k).cout) R.set(k, { dst: x.net, p: x.p, via: v.ip, dev: v.dev, cout: c, par: r }); }
        for (const x of l.ext || []) { const k = '0.0.0.0/0', c = d + x.cout; if (this.h.rt.some(q => q.p === 0 && IP.v(q.dst) === 4 && q.proto !== 'ospf')) continue; if (!R.has(k) || c < R.get(k).cout) R.set(k, { dst: '0.0.0.0', p: 0, via: v.ip, dev: v.dev, cout: c, par: r, ext: true }); } }
      this.nSpf++; this.dernierSpf = this.h.sim.now; this._installer([...R.values()]);
      this.h.noter(3, 'ospf', `${this.h.nom} recalcule tous ses chemins (algorithme de Dijkstra) : ${R.size} réseau(x) appris par OSPF.`, `SPF n° ${this.nSpf} : ${D.size} routeur(s) joignable(s), ${R.size} route(s)`, {});
    }
    _installer(L) {
      const avant = new Map(this.h.rt.filter(r => r.proto === 'ospf').map(r => [`${r.dst}/${r.p}`, r]));
      this.h.rt = this.h.rt.filter(r => r.proto !== 'ospf');
      for (const r of L) { const k = `${r.dst}/${r.p}`, a = avant.get(k); if (!a || a.via !== r.via) this.depuis.set(k, this.h.sim.now); this.h.rt.push({ dst: r.dst, p: r.p, via: r.via, dev: r.dev, metric: 20, proto: 'ospf', cout: r.cout, ext: r.ext }); }
      for (const k of avant.keys()) if (!L.some(r => `${r.dst}/${r.p}` === k)) this.depuis.delete(k);
    }
    /* Le texte de la configuration, comme dans /etc/frr/frr.conf. */
    config() {
      const h = this.h, L = ['frr version 10.2', 'frr defaults traditional', `hostname ${(h.fs.lire('/etc/hostname') || h.id).trim()}`, 'log syslog informational', '!'];
      for (const n in this.couts) L.push(`interface ${n}`, ` ip ospf cost ${this.couts[n]}`, 'exit', '!');
      L.push('router ospf'); if (this.ridFixe) L.push(` ospf router-id ${this.ridFixe}`); for (const p of this.passifs) L.push(` passive-interface ${p}`); for (const n of this.reseaux) L.push(` network ${n.net}/${n.p} area ${n.aire}`); if (this.orig) L.push(' default-information originate'); L.push('exit', '!', 'end'); return L.join('\n');
    }
  }
  /* Après la construction du réseau, l'horloge repart de zéro : on recale les dates retenues. */
  OSPF.prototype.decaler = function (T) { for (const v of this.vois.values()) { v.vu -= T; v.depuis -= T; } for (const l of this.lsdb.values()) l.recu -= T; for (const [k, t] of this.depuis) this.depuis.set(k, t - T); if (this.dernierSpf !== null) this.dernierSpf -= T; };
  OSPF.TYPES = TYPES; OSPF.HELLO = HELLO; OSPF.DEAD = DEAD;
  RX.OSPF = OSPF;
  /* Donne OSPF à une machine (au premier « router ospf », ou dès la construction si le réseau le prévoit). */
  RX.ospfDe = (h, creer) => { if (!h.ospf && creer) h.ospf = new OSPF(h); return h.ospf || null; };
})();

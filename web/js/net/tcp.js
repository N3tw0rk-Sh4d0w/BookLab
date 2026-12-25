/* TCP : machine à états, segmentation, accusés, retransmission, fenêtre de congestion simplifiée. Étend RX.Hote. */
(function () {
  'use strict';
  const RX = globalThis.RX, U = RX.util, IP = RX.ip, K = RX.codec, H = RX.Hote.prototype;
  const M = 4294967296, add = (a, n) => (a + n) % M, dif = (a, b) => { let d = (a - b) % M; if (d > M / 2) d -= M; if (d < -M / 2) d += M; return d; };
  const cle = (lp, rip, rp, lip) => lip + ':' + lp + '-' + rip + ':' + rp;
  const ETAT = { SYN_SENT: 'attend la réponse du serveur', SYN_RECV: 'a reçu une demande, attend la confirmation', ESTABLISHED: 'connexion établie', FIN_WAIT1: 'a dit au revoir', FIN_WAIT2: 'son au revoir est confirmé, attend celui de l\'autre', CLOSE_WAIT: 'l\'autre a dit au revoir', LAST_ACK: 'a dit au revoir à son tour', TIME_WAIT: 'attend un peu avant d\'oublier la connexion', CLOSED: 'fermée' };

  class Conn {
    constructor(h, lip, lport, rip, rport, prog) {
      Object.assign(this, { h, lip, lport, rip, rport, prog, etat: 'CLOSED', mss: IP.v(rip) === 6 ? 1440 : 1460, cwnd: 10, rto: 1000, essais: 0, env: [], envN: 0, rx: [], rxN: 0, hors: new Map(), finRx: false, finTx: false, finEnvoye: false, err: null, proto: 'tcp', octetsTx: 0, octetsRx: 0, retrans: 0, retard: 0 });
      this.iss = Math.floor(h.sim.hasard() * M); this.una = this.nxt = this.iss; this.rcv = 0; this.attL = null; this.attE = null; this.attV = null; this.fil = h.sim.cause;
      h.conns.set(cle(lport, rip, rport, lip), this);
    }
    aller(e, jid) { if (this.etat === e) return; const a = this.etat; this.etat = e; this.h.noter(4, 'etat', `La connexion de ${this.h.nom} avec ${this.rip} change d'état : ${e} (${ETAT[e]}).`, `${this.lip}:${this.lport} ↔ ${this.rip}:${this.rport} : ${a} → ${e}`, { jid, conn: this.resume(), avant: a, etat: e }); if (e === 'ESTABLISHED') { if (this.attE) { const f = this.attE; this.attE = null; f(true); } } if (e === 'TIME_WAIT') this.expire = this.h.sim.now + 60000; if (e === 'CLOSED') this._oublier(); }
    resume() { return { lip: this.lip, lport: this.lport, rip: this.rip, rport: this.rport, etat: this.etat, prog: this.prog, cwnd: this.cwnd, una: this.una, nxt: this.nxt, rcv: this.rcv }; }
    _oublier() { this.h.sim.annuler(this.tic); this.h.sim.annuler(this.ticAck); this.h.conns.delete(cle(this.lport, this.rip, this.rport, this.lip)); }
    /* ---- émission ---- */
    _seg(flags, seq, data, o = {}) {
      const h = this.h, jid = h.sim.trajet('TCP ' + K.nomFlags(flags), { de: h.id, dst: this.rip, parent: h.sim.cause || this.fil });
      const t = { sport: this.lport, dport: this.rport, seq, ack: flags.includes('A') ? this.rcv : 0, flags, win: 64240 }; if (flags.includes('S')) { t.mss = this.mss; t.sackOk = true; t.wscale = 7; }
      const n = data ? data.length : 0, rs = (seq - this.iss + M) % M, ra = this.irs !== undefined ? (this.rcv - this.irs + M) % M : 0;
      const s = o.re ? `Aucun accusé de réception : ${h.nom} renvoie le segment.` : flags === 'S' ? `${h.nom} demande une connexion à ${this.rip}, port ${this.rport} : SYN.` : flags === 'SA' ? `${h.nom} accepte et demande confirmation : SYN+ACK.` : flags.includes('F') ? `${h.nom} a fini de parler : FIN.` : flags.includes('R') ? `${h.nom} coupe net la connexion : RST.` : n ? `TCP numérote et envoie ${n} octets (à partir du n° ${rs}).` : ra <= 1 ? `${h.nom} confirme : la connexion est ouverte des deux côtés. ACK.` : this.finRx ? `${h.nom} confirme la fin annoncée par l'autre : ACK.` : `${h.nom} confirme avoir tout reçu jusqu'au n° ${ra - 1} : ACK.`;
      h.noter(4, 'seg', s, `${K.nomFlags(flags)} seq=${rs} ack=${ra} len=${n} win=64240${t.mss ? ' mss=' + t.mss : ''}${o.re ? ' (retransmission, RTO ' + this.rto + ' ms)' : ''}`, { jid, dir: 'down', conn: this.resume(), flags, port: this.lport });
      if (flags.includes('A')) { this.retard = 0; h.sim.annuler(this.ticAck); this.ticAck = null; }
      return h.envoyer({ ip: { src: this.lip, dst: this.rip, df: true, id: (h.idIP = (h.idIP + 1) & 0xffff) }, tcp: t, data: data || undefined }, { jid, dev: this.dev });
    }
    _armer() { const s = this.h.sim; s.annuler(this.tic); this.tic = null; if (dif(this.nxt, this.una) > 0) this.tic = s.dans(this.rto, () => this._expirer()); }
    _expirer() {
      const max = this.etat === 'SYN_SENT' ? +this.h.sysctl['net.ipv4.tcp_syn_retries'] : this.etat === 'SYN_RECV' ? 5 : 8;
      if (++this.essais > max) { this.echouer('ETIMEDOUT'); return; } this.rto = Math.min(this.rto * 2, 60000); this.retrans++; this.cwnd = 1; this.recup = this.nxt;
      if (this.etat === 'SYN_SENT') this._seg('S', this.iss, null, { re: true }); else if (this.etat === 'SYN_RECV') this._seg('SA', this.iss, null, { re: true });
      else { const d = this.env[0]; if (d && dif(d.seq, this.nxt) < 0) { d.re = true; this._seg('PA', d.seq, d.data, { re: true }); } else if (this.finEnvoye) this._seg('FA', add(this.nxt, -1 + M), null, { re: true }); } this._armer();
    }
    ouvrir() { this.aller('SYN_SENT'); this.nxt = add(this.iss, 1); this.tSyn = this.h.sim.now; const e = this._seg('S', this.iss); if (e) { this.echouer(e === 'EPERM' ? 'ETIMEDOUT' : e); return; } this._armer(); }
    /* Dépose des données ; elles partent par segments de MSS octets au plus. */
    envoyer(d, s, x) {
      d = d instanceof Uint8Array ? d : U.utf8(d); if (this.finTx || !d.length) return; if (s) this.h.noter(7, 'app', s, x || '', { dir: 'down', prog: this.prog, conn: this.resume(), jid: this.h.sim.cause || this.fil });
      for (let i = 0; i < d.length; i += this.mss) { const p = d.slice(i, i + this.mss); this.env.push({ seq: add(this.iss, 1 + this.envN), data: p, psh: i + this.mss >= d.length }); this.envN += p.length; } this.octetsTx += d.length; this._pousser();
    }
    _pousser() {
      if (!['ESTABLISHED', 'CLOSE_WAIT', 'FIN_WAIT1', 'LAST_ACK'].includes(this.etat)) return; let vol = this.env.filter(e => e.parti).length;
      for (const e of this.env) { if (e.parti) continue; if (vol >= this.cwnd) break; e.parti = this.h.sim.now; vol++; this.nxt = add(e.seq, e.data.length); this._seg(e.psh ? 'PA' : 'A', e.seq, e.data); }
      if (this.finTx && !this.finEnvoye && this.env.every(e => e.parti)) { this.finEnvoye = true; const q = this.nxt; this.nxt = add(this.nxt, 1); this.aller(this.etat === 'CLOSE_WAIT' ? 'LAST_ACK' : 'FIN_WAIT1'); this._seg('FA', q); }
      if (!this.tic) this._armer();
    }
    fermer() { if (this.finTx || this.etat === 'CLOSED') return; if (this.etat === 'SYN_SENT') { this.echouer('FERME'); return; } this.finTx = true; this._pousser(); }
    couper() { if (this.etat === 'CLOSED') return; if (this.etat !== 'SYN_SENT') this._seg('RA', this.nxt); this.aller('CLOSED'); }
    echouer(e, jid) { if (this.etat === 'CLOSED') return; this.err = e; this.aller('CLOSED', jid); for (const k of ['attE', 'attL']) if (this[k]) { const f = this[k]; this[k] = null; f(k === 'attE' ? false : { err: e }); } }
    /* ---- attentes pour les programmes ---- */
    etablie() { return r => { if (this.etat === 'ESTABLISHED' || this.etat === 'CLOSE_WAIT') { r(true); return () => { }; } if (this.etat === 'CLOSED') { r(false); return () => { }; } this.attE = r; return () => { this.attE = null; }; }; }
    /* Rend {data}, {fin:true} ou {err}. */
    lire() { return r => { if (this.rxN) { r(this._prendre()); return () => { }; } if (this.finRx) { r({ fin: true }); return () => { }; } if (this.etat === 'CLOSED') { r({ err: this.err || 'ECONNRESET' }); return () => { }; } this.attL = r; return () => { this.attL = null; }; }; }
    _prendre() { const d = U.concat(...this.rx); this.rx = []; this.rxN = 0; return { data: d }; }
    _reveiller() { if (!this.attL) return; if (this.rxN) { const f = this.attL; this.attL = null; f(this._prendre()); } else if (this.finRx) { const f = this.attL; this.attL = null; f({ fin: true }); } }
    /* ---- réception ---- */
    segment(p, jid) {
      const t = p.tcp, f = t.flags, h = this.h;
      if (f.includes('R')) { if (this.etat === 'SYN_SENT' ? t.ack === this.nxt : true) { h.noter(4, 'rst', `${this.rip} refuse ou coupe la connexion (RST).`, 'RST reçu', { jid, dir: 'up' }); this.echouer(this.etat === 'SYN_SENT' ? 'ECONNREFUSED' : 'ECONNRESET', jid); } return; }
      if (this.etat === 'SYN_SENT') {
        if (f.includes('S') && f.includes('A') && t.ack === this.nxt) { this.irs = t.seq; this.rcv = add(t.seq, 1); this.una = t.ack; this.mss = Math.min(this.mss, t.mss || 536); h.sim.annuler(this.tic); this.tic = null; if (!this.essais) this._rtt(h.sim.now - this.tSyn); this.essais = 0; this._seg('A', this.nxt); this.aller('ESTABLISHED', jid); } return;
      }
      if (f === 'S' && this.etat === 'SYN_RECV') { this._seg('SA', this.iss, null, { re: true }); return; }
      if (f.includes('A')) {
        if (this.etat === 'SYN_RECV' && t.ack === this.nxt) { if (this.tSyn !== undefined) this._rtt(h.sim.now - this.tSyn); this.una = t.ack; h.sim.annuler(this.tic); this.tic = null; this.essais = 0; this.aller('ESTABLISHED', jid); if (this.surEtablie) this.surEtablie(this); }
        else if (dif(t.ack, this.una) > 0 && dif(t.ack, this.nxt) <= 0) {
          this.una = t.ack; this.essais = 0; let n = 0; while (this.env.length && this.env[0].parti && dif(add(this.env[0].seq, this.env[0].data.length), t.ack) <= 0) { const e = this.env.shift(); if (!e.re) this._rtt(h.sim.now - e.parti); n++; } if (n) this.cwnd = Math.min(this.cwnd + n, 256); this.dup = 0; if (this.srtt !== undefined) this.rto = Math.max(200, Math.round(this.srtt * 3));
          if (this.recup !== undefined) { if (dif(t.ack, this.recup) >= 0) this.recup = undefined; else if (this.env[0] && this.env[0].parti) { this.env[0].re = true; this.retrans++; this._seg('PA', this.env[0].seq, this.env[0].data, { re: true }); } } h.sim.annuler(this.tic); this.tic = null; this._armer();
          if (this.finEnvoye && t.ack === this.nxt) { if (this.etat === 'FIN_WAIT1') this.aller('FIN_WAIT2', jid); else if (this.etat === 'LAST_ACK') { this.aller('CLOSED', jid); return; } else if (this.etat === 'CLOSING') this.aller('TIME_WAIT', jid); } this._pousser();
        } else if (t.ack === this.una && this.env[0] && this.env[0].parti && !p.data.length && !f.includes('F')) { if (++this.dup === 3) { this.recup = this.nxt; this.cwnd = Math.max(2, this.cwnd >> 1); this.env[0].re = true; this.retrans++; this._seg('PA', this.env[0].seq, this.env[0].data, { re: true }); } }
      }
      const n = p.data.length; let fin = f.includes('F');
      if (n) {
        if (dif(t.seq, this.rcv) > 0) { this.hors.set(t.seq, { data: p.data, fin }); h.noter(4, 'desordre', `Un segment manque avant celui-ci : ${h.nom} le garde de côté et redemande la suite attendue.`, 'segment hors séquence, ACK dupliqué', { jid, dir: 'up' }); this._seg('A', this.nxt); return; }
        if (dif(t.seq, this.rcv) < 0) { this._seg('A', this.nxt); return; }
        this._garder(p.data); h.noter(4, 'port', `Port ${this.lport} : ${n} octets reçus dans l'ordre, remis à ${this.prog}.`, `seq=${(t.seq - this.irs + M) % M} len=${n}, ESTABLISHED`, { jid, dir: 'up', prog: this.prog, port: this.lport, sock: 'tcp', conn: this.resume() });
        while (this.hors.has(this.rcv)) { const s = this.hors.get(this.rcv); this.hors.delete(this.rcv); this._garder(s.data); fin = fin || s.fin; }
        if (!fin) { if (f.includes('P') || ++this.retard >= 2) this._seg('A', this.nxt); else if (!this.ticAck) this.ticAck = h.sim.dans(40, () => { this.ticAck = null; this._seg('A', this.nxt); }, jid); }
      } else if (fin && dif(t.seq, this.rcv) > 0) return;
      if (fin && !this.finRx) {
        this.finRx = true; this.rcv = add(this.rcv, 1); this._seg('A', this.nxt); h.noter(4, 'fin', `${this.rip} annonce qu'il n'a plus rien à dire (FIN).`, 'FIN reçu', { jid, dir: 'up' });
        if (this.etat === 'ESTABLISHED') this.aller('CLOSE_WAIT', jid); else if (this.etat === 'FIN_WAIT2') this.aller('TIME_WAIT', jid); else if (this.etat === 'FIN_WAIT1') this.aller('CLOSING', jid);
      } else if (fin && this.finRx) this._seg('A', this.nxt);
      if (n || fin) h.sim.dans(0.05, () => this._reveiller(), jid);
    }
    _garder(d) { this.rx.push(d); this.rxN += d.length; this.octetsRx += d.length; this.rcv = add(this.rcv, d.length); }
    _rtt(r) { this.srtt = this.srtt === undefined ? r : 0.875 * this.srtt + 0.125 * r; this.rto = Math.max(200, Math.round(this.srtt * 3)); }
  }
  ETAT.CLOSING = 'les deux disent au revoir en même temps';

  H.tcpConnecter = function (ip, port, prog, o = {}) {
    const r = this.route(ip, o.dev ? { dev: o.dev } : {}); const c = new Conn(this, o.src || (r ? r.src : '0.0.0.0'), o.sport || this.portLibre('tcp'), ip, port, prog); if (o.dev) c.dev = o.dev;
    if (!r) { this._direRoute(ip, null, this.sim.cause); c.echouer('ENETUNREACH'); return c; } c.ouvrir(); return c;
  };
  H.tcpEcouter = function (port, prog, surConn, o = {}) {
    if (this.ecoutes.some(e => e.port === port && (!e.ip || !o.ip || e.ip === o.ip))) return null; const e = { port, ip: o.ip || null, prog, pid: o.pid, surConn, proto: 'tcp', fermer: () => { this.ecoutes = this.ecoutes.filter(x => x !== e); } }; this.ecoutes.push(e); return e;
  };
  H.tcpConns = function () { for (const c of [...this.conns.values()]) if (c.etat === 'TIME_WAIT' && c.expire < this.sim.now) c._oublier(); return [...this.conns.values()]; };
  H._tcpEntree = function (p, dev, jid) {
    const t = p.tcp, i = p.ip, c = this.conns.get(cle(t.dport, i.src, t.sport, i.dst));
    if (c && !(c.etat === 'TIME_WAIT' && t.flags === 'S')) { c.segment(p, jid); return; } if (c) c._oublier();
    const e = this.ecoutes.find(e => e.port === t.dport && (!e.ip || e.ip === i.dst));
    if (e && t.flags === 'S') {
      this.noter(4, 'port', `Port TCP ${t.dport} ouvert : le programme ${e.prog} y attend des clients.`, `${i.src}:${t.sport} → ${i.dst}:${t.dport} SYN, socket en LISTEN`, { jid, dir: 'up', prog: e.prog, port: t.dport, sock: 'tcp' });
      const n = new Conn(this, i.dst, t.dport, i.src, t.sport, e.prog); n.serveur = true; n.irs = t.seq; n.rcv = add(t.seq, 1); n.mss = Math.min(n.mss, t.mss || 536); if (IP.isLL(i.src) && i.v === 6) n.dev = dev; n.nxt = add(n.iss, 1); n.tSyn = this.sim.now; n.surEtablie = x => e.surConn && e.surConn(x); n.aller('SYN_RECV', jid); n._seg('SA', n.iss); n._armer(); return;
    }
    if (t.flags.includes('R')) return;
    this.noter(4, 'fermee', `Aucun programme n'écoute sur le port TCP ${t.dport} : ${this.nom} refuse la connexion (RST).`, `TCP ${t.dport} fermé → RST`, { jid, dir: 'up' }); this._tcpRst(p, jid);
  };
  H._tcpRst = function (p, jid) { const t = p.tcp, j = this.sim.trajet('TCP RST', { de: this.id, dst: p.ip.src, parent: jid }), a = t.flags.includes('A'); this.envoyer({ ip: { src: p.ip.dst, dst: p.ip.src, df: true }, tcp: { sport: t.dport, dport: t.sport, seq: a ? t.ack : 0, ack: a ? 0 : add(t.seq, (p.data ? p.data.length : 0) + (t.flags.includes('S') ? 1 : 0)), flags: a ? 'R' : 'RA', win: 0 } }, { jid: j }); };
  H._tcpErreur = function (q, icmp, de) { const c = this.conns.get(cle(q.tcp.sport, q.ip.dst, q.tcp.dport, q.ip.src)); if (c && c.etat === 'SYN_SENT') { const code = icmp.code; if (icmp.type === 11) return; c.echouer(code === 3 ? 'ECONNREFUSED' : code === 0 ? 'ENETUNREACH' : 'EHOSTUNREACH'); } };
  RX.ERR = { ECONNREFUSED: 'Connection refused', ETIMEDOUT: 'Connection timed out', EHOSTUNREACH: 'No route to host', ENETUNREACH: 'Network is unreachable', ECONNRESET: 'Connection reset by peer', EPERM: 'Operation not permitted', FERME: 'Closed' };
  RX.Conn = Conn; RX.ETATS_TCP = ETAT;
})();

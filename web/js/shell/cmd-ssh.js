/* SSH, côté serveur (sshd) et côté client (ssh, scp, ssh-keygen, ssh-keyscan, ssh-copy-id), plus les comptes (passwd, useradd, adduser).
   Les formats sont les vrais : clés « AAAAC3NzaC1lZDI1NTE5… », empreintes SHA256:…, known_hosts haché « |1|… », fichier OPENSSH PRIVATE KEY,
   messages d'OpenSSH 10.0. Les calculs, eux, sont des jouets : rien ici ne protégerait une vraie machine.
   Sous le chiffrement, les deux bouts s'échangent des messages JSON, un par ligne : authentification, puis canaux (shell, commande, tunnel, fichiers). */
(function () {
  'use strict';
  const RX = globalThis.RX, U = RX.util, C = RX.cmd, S = RX.SERVICES, att = RX.att, PK = () => RX.pki, opts = RX.opts;
  const VERSION = 'OpenSSH_10.0p2 Debian-7', BANNIERE = 'SSH-2.0-' + VERSION, NOYAU = '6.12.57+deb13-amd64', NOYAU_V = '#1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05)';

  /* ---------- octets, base64, empreintes ---------- */
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const b64 = o => { let s = ''; for (let i = 0; i < o.length; i += 3) { const n = (o[i] << 16) | ((o[i + 1] || 0) << 8) | (o[i + 2] || 0); s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < o.length ? B64[n >> 6 & 63] : '=') + (i + 2 < o.length ? B64[n & 63] : '='); } return s; };
  const deb64 = s => { s = String(s).replace(/[^A-Za-z0-9+/]/g, ''); const o = []; for (let i = 0; i + 1 < s.length; i += 4) { const n = (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | ((B64.indexOf(s[i + 2]) & 63) << 6) | (B64.indexOf(s[i + 3]) & 63); o.push(n >> 16 & 255); if (i + 2 < s.length) o.push(n >> 8 & 255); if (i + 3 < s.length) o.push(n & 255); } return new Uint8Array(o); };
  const latin = b => { let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode.apply(null, Array.from(b.subarray ? b.subarray(i, i + 4096) : b.slice(i, i + 4096))); return s; };
  const delatin = s => Uint8Array.from(String(s), c => c.charCodeAt(0) & 255);
  const oct = (graine, n) => PK().octets(PK().hache(String(graine)), n);
  const h256 = b => { const s = typeof b === 'string' ? b : latin(b); return U.concat(...[0, 1, 2, 3].map(i => oct(i + '|' + s, 8))); };
  const chaine = s => { const b = typeof s === 'string' ? U.utf8(s) : s; return U.concat(U.u32(b.length), b); };
  const lireChaine = (b, o) => { const n = U.r32(b, o); return [b.slice(o + 4, o + 4 + n), o + 4 + n]; };
  const empreinte = blob => 'SHA256:' + b64(h256(blob)).replace(/=+$/, '');
  const hasard = (h, n) => { let s = ''; for (let i = 0; i < n; i++) s += Math.floor(h.sim.hasard() * 36).toString(36); return s; };

  /* ---------- les clés ---------- */
  const TYPES = { ed25519: { alg: 'ssh-ed25519', court: 'ED25519', bits: 256 }, ecdsa: { alg: 'ecdsa-sha2-nistp256', court: 'ECDSA', bits: 256 }, rsa: { alg: 'ssh-rsa', court: 'RSA', bits: 3072 } };
  const typeDeAlg = a => Object.keys(TYPES).find(t => TYPES[t].alg === a || (t === 'rsa' && /^rsa-sha2/.test(a)));
  const blobDe = (t, g, bits) => { const p = 'pub|' + g; if (t === 'ed25519') return U.concat(chaine('ssh-ed25519'), U.u32(32), oct(p, 32)); if (t === 'ecdsa') return U.concat(chaine('ecdsa-sha2-nistp256'), chaine('nistp256'), U.u32(65), [4], oct(p, 64)); const n = (bits || 3072) / 8, m = oct(p, n); m[0] |= 0x80; return U.concat(chaine('ssh-rsa'), U.u32(3), [1, 0, 1], U.u32(n + 1), [0], m); };
  const bitsDe = (t, blob) => t === 'rsa' ? (U.r32(blob, 4 + 7 + 4 + 3) - 1) * 8 : TYPES[t].bits;
  const cle = (t, g, com, bits) => { const blob = blobDe(t, g, bits); return { t, g, com: com || '', blob, b64: b64(blob), bits: bits || TYPES[t].bits }; };
  const lignePub = k => `${TYPES[k.t].alg} ${k.b64}${k.com ? ' ' + k.com : ''}`;
  /* « ssh-ed25519 AAAA… commentaire », éventuellement précédé d'options (authorized_keys) */
  const lirePub = l => { const m = String(l || '').trim().match(/(?:^|\s)(ssh-ed25519|ecdsa-sha2-nistp256|ssh-rsa)\s+(AAAA[A-Za-z0-9+/]+=*)(?:\s+(.*))?$/); if (!m) return null; const blob = deb64(m[2]), t = typeDeAlg(m[1]); return { t, blob, b64: m[2], com: (m[3] || '').trim(), bits: bitsDe(t, blob), alg: m[1] }; };
  const FIN_PRIV = '-----END OPENSSH PRIVATE KEY-----';
  /* Le vrai format « openssh-key-v1 » : chiffrement, kdf, clé publique en clair, puis la partie secrète (ici : de quoi refaire la clé). */
  const textePriv = (k, mdp, h) => {
    const sel = mdp ? oct('sel|' + k.g + mdp, 16) : null, chk = oct('chk|' + k.g, 4), corps = U.concat(chk, chk, chaine(JSON.stringify({ t: k.t, g: k.g, c: k.com, b: k.bits })));
    if (mdp) { const f = oct('kdf|' + latin(sel) + '|' + mdp, corps.length); for (let i = 0; i < corps.length; i++) corps[i] ^= f[i]; }
    const o = U.concat(U.utf8('openssh-key-v1'), [0], chaine(mdp ? 'aes256-ctr' : 'none'), chaine(mdp ? 'bcrypt' : 'none'), mdp ? chaine(U.concat(chaine(sel), U.u32(24))) : U.u32(0), U.u32(1), chaine(k.blob), chaine(corps));
    return '-----BEGIN OPENSSH PRIVATE KEY-----\n' + b64(o).match(/.{1,70}/g).join('\n') + '\n' + FIN_PRIV + '\n';
  };
  const lirePriv = txt => {
    const m = String(txt || '').match(/-----BEGIN OPENSSH PRIVATE KEY-----([\s\S]*?)-----END OPENSSH PRIVATE KEY-----/); if (!m) return null;
    try { const o = deb64(m[1]); if (U.text(o.slice(0, 14)) !== 'openssh-key-v1') return null; let p = 15, ci, kdf, ko, blob, corps; [ci, p] = lireChaine(o, p); [kdf, p] = lireChaine(o, p); [ko, p] = lireChaine(o, p); p += 4; [blob, p] = lireChaine(o, p); [corps] = lireChaine(o, p); const chiffre = U.text(ci) !== 'none', sel = chiffre ? lireChaine(ko, 0)[0] : null, t = typeDeAlg(U.text(lireChaine(blob, 0)[0]));
      const ouvrir = mdp => { const c = corps.slice(); if (chiffre) { const f = oct('kdf|' + latin(sel) + '|' + mdp, c.length); for (let i = 0; i < c.length; i++) c[i] ^= f[i]; } if (U.r32(c, 0) !== U.r32(c, 4)) return null; try { const j = JSON.parse(U.text(lireChaine(c, 8)[0])); return cle(j.t, j.g, j.c, j.b); } catch (e) { return null; } };
      return { t, blob, b64: b64(blob), chiffre, ouvrir, bits: bitsDe(t, blob) };
    } catch (e) { return null; }
  };
  /* L'« art aléatoire » d'OpenSSH (l'évêque ivre) : un dessin de l'empreinte, plus facile à comparer d'un coup d'œil. */
  const dessin = (k) => {
    const H = h256(k.blob), L = 17, Hh = 9, f = new Array(L * Hh).fill(0); let x = 8, y = 4; const S0 = y * L + x;
    for (const b of H) for (let s = 0; s < 4; s++) { const d = (b >> (s * 2)) & 3; x += d & 1 ? 1 : -1; y += d & 2 ? 1 : -1; x = Math.max(0, Math.min(L - 1, x)); y = Math.max(0, Math.min(Hh - 1, y)); f[y * L + x]++; }
    const sym = ' .o+=*BOX@%&#/^', tit = `[${TYPES[k.t].court} ${k.bits}]`, pied = '[SHA256]', bord = t => { const g = Math.floor((L - t.length) / 2); return '+' + '-'.repeat(g) + t + '-'.repeat(L - t.length - g) + '+'; };
    const l = [bord(tit)]; for (let j = 0; j < Hh; j++) { let s = '|'; for (let i = 0; i < L; i++) { const p = j * L + i; s += p === S0 ? 'S' : p === y * L + x ? 'E' : sym[Math.min(f[p], sym.length - 1)]; } l.push(s + '|'); } l.push(bord(pied)); return l.join('\n');
  };
  const signer = (blob, sid) => b64(oct('sig|' + latin(blob) + '|' + sid, 64));

  /* ---------- comptes ---------- */
  const compte = (h, u) => { const l = (h.fs.lire('/etc/passwd') || '').split('\n').find(l => l.split(':')[0] === u); if (!l) return null; const p = l.split(':'); return { u, uid: +p[2], gid: +p[3], gecos: p[4], home: p[5], shell: p[6] }; };
  const accueil = (h, u, de) => { h.derniere = h.derniere || {}; const d = h.derniere[u]; h.derniere[u] = { t: h.sim.now, de }; const n = (h.fs.lire('/etc/hostname') || '').trim(); return `Linux ${n} ${NOYAU} ${NOYAU_V} x86_64\n\nThe programs included with the Debian GNU/Linux system are free software;\nthe exact distribution terms for each program are described in the\nindividual files in /usr/share/doc/*/copyright.\n\nDebian GNU/Linux comes with ABSOLUTELY NO WARRANTY, to the extent\npermitted by applicable law.\n` + (d ? `Last login: ${new Date(h.sim.date0 + d.t).toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) ([\d:]+).*/, (m, j, dd, mo, a, hh) => `${j} ${mo} ${dd} ${hh} ${a}`)} from ${d.de}\n` : ''); };
  RX.sshAccueil = accueil;

  /* ---------- lire petit à petit une connexion (TCP, ou canal d'une autre connexion SSH) ---------- */
  class Lect {
    constructor(c) { this.c = c; this.b = new Uint8Array(0); }
    *remplir() { const r = yield this.c.lire(); if (!r || !r.data) return false; this.b = U.concat(this.b, r.data); return true; }
    *ligne() { for (; ;) { const i = this.b.indexOf(10); if (i >= 0) { const l = U.text(this.b.slice(0, i)).replace(/\r$/, ''); this.b = this.b.slice(i + 1); return l; } if (!(yield* this.remplir())) return null; } }
    *n(k) { while (this.b.length < k) if (!(yield* this.remplir())) return null; const o = this.b.slice(0, k); this.b = this.b.slice(k); return o; }
    *trame() { const l = yield* this.n(4); if (!l) return null; return yield* this.n(U.r32(l, 0)); }
  }
  class File {
    constructor() { this.q = []; this.w = null; this.fini = false; }
    pousser(m) { this.q.push(m); this._v(); } fin() { this.fini = true; this._v(); }
    _v() { if (this.w) { const f = this.w; this.w = null; f(); } }
    prendre() { return r => { const v = () => { if (this.q.length) { r(this.q.shift()); return true; } if (this.fini) { r(null); return true; } return false; }; if (v()) return () => { }; this.w = v; return () => { if (this.w === v) this.w = null; }; }; }
  }
  /* Un canal : il se manie comme une connexion TCP (envoyer, lire, fermer). */
  class Voie {
    constructor(mux, id) { this.mux = mux; this.id = id; this.d = new File(); this.ev = new File(); this.ferme = false; }
    lire() { const w = this.d.prendre(); return r => w(m => r(m ? { data: m } : {})); }
    evt() { return this.ev.prendre(); }
    envoyer(d, s, x) { if (this.ferme) return; const b = d instanceof Uint8Array ? d : U.utf8(String(d)); this.mux.env({ t: 'd', c: this.id, d: latin(b) }, s, x || `SSH_MSG_CHANNEL_DATA, canal ${this.id}, ${b.length} octets (chiffré)`); }
    eof() { if (!this.ferme) this.mux.env({ t: 'eof', c: this.id }, null, `SSH_MSG_CHANNEL_EOF, canal ${this.id}`); }
    fermer() { if (this.ferme) return; this.ferme = true; this.d.fin(); this.mux.env({ t: 'fin', c: this.id }, null, `SSH_MSG_CHANNEL_CLOSE, canal ${this.id}`); }
    couper() { this.fermer(); } etablie() { return att.maintenant(true); }
  }
  const NOMS_MSG = { auth: 'SSH_MSG_USERAUTH_REQUEST', pk_ok: 'SSH_MSG_USERAUTH_PK_OK', ok: 'SSH_MSG_USERAUTH_SUCCESS', echec: 'SSH_MSG_USERAUTH_FAILURE', ouvrir: 'SSH_MSG_CHANNEL_OPEN', ouvert: 'SSH_MSG_CHANNEL_OPEN_CONFIRMATION', refus: 'SSH_MSG_CHANNEL_OPEN_FAILURE', req: 'SSH_MSG_CHANNEL_REQUEST', statut: 'SSH_MSG_CHANNEL_REQUEST exit-status', deco: 'SSH_MSG_DISCONNECT', sftp: 'SFTP (dans le canal)' };
  class Mux {
    constructor(h, t) { this.h = h; this.t = t; this.voies = new Map(); this.ctrl = new File(); this.n = 0; this.mort = false; }
    env(m, s, x) { if (this.mort) return; this.t.envoyer(U.utf8(JSON.stringify(m) + '\n'), s, x || `${NOMS_MSG[m.t] || m.t}${m.m ? ' (' + m.m + ')' : ''}${m.type ? ' (' + m.type + ')' : ''}, chiffré`); }
    voie(id) { const v = new Voie(this, id === undefined ? this.n++ : id); this.voies.set(v.id, v); return v; }
    *pompe() {
      const L = new Lect(this.t);
      try { for (; ;) { const l = yield* L.ligne(); if (l === null) break; let m; try { m = JSON.parse(l); } catch (e) { continue; } const v = m.c !== undefined ? this.voies.get(m.c) : null;
        if (v && m.t === 'd') v.d.pousser(delatin(m.d)); else if (v && (m.t === 'eof' || m.t === 'fin')) { v.d.fin(); if (m.t === 'fin') { v.ev.fin(); if (!v.ferme) { v.ferme = true; this.env({ t: 'fin', c: v.id }, null, `SSH_MSG_CHANNEL_CLOSE, canal ${v.id}`); } } } else if (v && m.t !== 'ouvrir') v.ev.pousser(m); else this.ctrl.pousser(m); } }
      finally { this.mort = true; this.ctrl.fin(); for (const v of this.voies.values()) { v.ferme = true; v.d.fin(); v.ev.fin(); } }
    }
  }
  /* Les deux sens d'un tunnel, jusqu'à ce que l'un des bouts ferme. */
  const relais = function* (a, b, dits = []) { try { for (; ;) { const r = yield att.course(a.lire(), b.lire()); const [de, vers] = r.i ? [b, a] : [a, b]; if (!r.v || !r.v.data) return; vers.envoyer(r.v.data, dits[r.i] || null, `${r.v.data.length} octets relayés`); } } finally { a.fermer(); b.fermer(); } };

  /* ---------- sshd_config ---------- */
  const MOTS = 'port addressfamily listenaddress hostkey permitrootlogin passwordauthentication pubkeyauthentication kbdinteractiveauthentication challengeresponseauthentication usepam x11forwarding printmotd printlastlog acceptenv subsystem include maxauthtries maxsessions allowusers denyusers allowgroups denygroups allowtcpforwarding allowagentforwarding gatewayports permitemptypasswords logingracetime clientaliveinterval clientalivecountmax authorizedkeysfile strictmodes loglevel syslogfacility usedns banner match permittunnel permitopen tcpkeepalive compression kexalgorithms ciphers macs hostkeyalgorithms pubkeyacceptedalgorithms authenticationmethods forcecommand chrootdirectory maxstartups persourcepenalties x11uselocalhost permituserenvironment ignorerhosts hostbasedauthentication kerberosauthentication gssapiauthentication disableforwarding'.split(' ');
  const PLUSIEURS = ['port', 'listenaddress', 'hostkey', 'acceptenv', 'allowusers', 'denyusers', 'allowgroups', 'denygroups', 'subsystem'];
  const OUINON = ['passwordauthentication', 'pubkeyauthentication', 'kbdinteractiveauthentication', 'challengeresponseauthentication', 'usepam', 'x11forwarding', 'printmotd', 'printlastlog', 'allowagentforwarding', 'permitemptypasswords', 'strictmodes', 'usedns', 'tcpkeepalive', 'x11uselocalhost', 'ignorerhosts', 'hostbasedauthentication', 'kerberosauthentication', 'gssapiauthentication', 'disableforwarding'];
  const VALEURS = { permitrootlogin: ['yes', 'no', 'prohibit-password', 'without-password', 'forced-commands-only'], allowtcpforwarding: ['yes', 'no', 'all', 'local', 'remote'], gatewayports: ['yes', 'no', 'clientspecified'], loglevel: ['QUIET', 'FATAL', 'ERROR', 'INFO', 'VERBOSE', 'DEBUG', 'DEBUG1', 'DEBUG2', 'DEBUG3'] };
  const globListe = (h, motif) => { if (!/[*?]/.test(motif)) return h.fs.existe(motif) ? [motif] : []; const i = motif.lastIndexOf('/'), d = motif.slice(0, i), f = motif.slice(i + 1), re = new RegExp('^' + f.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'); return h.fs.estDossier(d) ? h.fs.lister(d).filter(x => re.test(x)).sort().map(x => d + '/' + x) : []; };
  const lireSshd = h => {
    const v = {}, err = [], ou = {}; let dansMatch = false;
    const lire = (f, prof) => { const t = h.fs.lire(f); if (t === null) { if (prof === 0) err.push(`${f}: No such file or directory`); return; } t.split('\n').forEach((l0, i) => {
      const l = l0.replace(/#.*/, '').trim(); if (!l) return; const m = l.match(/^(\S+?)(?:\s*=\s*|\s+)(.*)$/) || [l, l, '']; const k = m[1].toLowerCase(), val = m[2].trim();
      if (!MOTS.includes(k)) { err.push(`${f}: line ${i + 1}: Bad configuration option: ${m[1]}`); return; }
      if (!val) { err.push(`${f} line ${i + 1}: missing argument.`); return; }
      if (k === 'include') { for (const p of val.split(/\s+/)) for (const g of globListe(h, p[0] === '/' ? p : '/etc/ssh/' + p)) lire(g, prof + 1); return; }
      if (k === 'match') { dansMatch = true; return; } if (dansMatch) return;
      if (OUINON.includes(k) && !/^(yes|no)$/i.test(val)) { err.push(`${f} line ${i + 1}: unsupported option "${val}".`); return; }
      if (VALEURS[k] && !VALEURS[k].some(x => x.toLowerCase() === val.toLowerCase())) { err.push(`${f} line ${i + 1}: unsupported option "${val}".`); return; }
      if (PLUSIEURS.includes(k)) { (v[k] = v[k] || []).push(val); (ou[k] = ou[k] || []).push(`${f}:${i + 1}`); } else if (!(k in v)) { v[k] = val.toLowerCase() === 'yes' || val.toLowerCase() === 'no' ? val.toLowerCase() : val; ou[k] = `${f}:${i + 1}`; }
    }); };
    lire('/etc/ssh/sshd_config', 0);
    const g = (k, d) => v[k] !== undefined ? v[k] : d;
    return { v, ou, err, port: (v.port || ['22']).flatMap(p => p.split(/\s+/)).map(Number), root: g('permitrootlogin', 'prohibit-password').toLowerCase(), mdp: g('passwordauthentication', 'yes') === 'yes', cles: g('pubkeyauthentication', 'yes') === 'yes', max: +g('maxauthtries', '6'), tunnels: g('allowtcpforwarding', 'yes').toLowerCase() !== 'no' && g('disableforwarding', 'no') !== 'yes', permis: v.allowusers ? v.allowusers.join(' ').split(/\s+/) : null, refuses: v.denyusers ? v.denyusers.join(' ').split(/\s+/) : [], fichiersCles: g('authorizedkeysfile', '.ssh/authorized_keys .ssh/authorized_keys2').split(/\s+/), vides: g('permitemptypasswords', 'no') === 'yes' };
  };
  RX.lireSshd = lireSshd;

  /* ---------- clés de la machine ---------- */
  const FICH_HOTE = t => `/etc/ssh/ssh_host_${t}_key`;
  const genererHote = (h, types) => { const n = (h.fs.lire('/etc/hostname') || h.id).trim(), faits = []; h.gen = (h.gen || 0) + 1; for (const t of types || ['rsa', 'ecdsa', 'ed25519']) { if (h.fs.existe(FICH_HOTE(t))) continue; const k = cle(t, `hote|${h.id}|${t}|${h.gen}`, 'root@' + n); h.fs.poser(FICH_HOTE(t), textePriv(k)); h.fs.poser(FICH_HOTE(t) + '.pub', lignePub(k) + '\n'); faits.push(TYPES[t].court); } return faits; };
  const clesHote = (h, conf) => { const fic = conf && conf.v.hostkey ? conf.v.hostkey : ['rsa', 'ecdsa', 'ed25519'].map(FICH_HOTE), r = {}, manque = []; for (const f of fic) { const k = lirePriv(h.fs.lire(f)); if (k) r[TYPES[k.t].alg] = k; else manque.push(f); } return { r, manque }; };

  RX.PAQUETS.ssh = h => {
    const si = (p, t) => { if (!h.fs.existe(p)) h.fs.poser(p, t); };
    si('/etc/ssh/sshd_config', SSHD_CONFIG); h.fs.dossiers('/etc/ssh/sshd_config.d'); h.fs.dossiers('/run/sshd'); si('/etc/ssh/moduli', '# Groupes premiers pour l\'échange de clés Diffie-Hellman (diffie-hellman-group-exchange)\n'); genererHote(h);
  };
  const SSHD_CONFIG = `# Réglages du serveur SSH (sshd). Voir : man sshd_config
# Les lignes en commentaire donnent la valeur par défaut.
# Pour une même option, c'est la PREMIÈRE valeur lue qui gagne :
# les fichiers de sshd_config.d/ sont lus d'abord, à cause de la ligne Include.

Include /etc/ssh/sshd_config.d/*.conf

#Port 22
#ListenAddress 0.0.0.0
#ListenAddress ::

#HostKey /etc/ssh/ssh_host_rsa_key
#HostKey /etc/ssh/ssh_host_ecdsa_key
#HostKey /etc/ssh/ssh_host_ed25519_key

# Authentification :
#LoginGraceTime 2m
#PermitRootLogin prohibit-password
#MaxAuthTries 6
#MaxSessions 10

#PubkeyAuthentication yes
#AuthorizedKeysFile	.ssh/authorized_keys .ssh/authorized_keys2

#PasswordAuthentication yes
#PermitEmptyPasswords no

KbdInteractiveAuthentication no
UsePAM yes

#AllowTcpForwarding yes
#GatewayPorts no
X11Forwarding yes
PrintMotd no

AcceptEnv LANG LC_* COLORTERM NO_COLOR

Subsystem	sftp	/usr/lib/openssh/sftp-server
`;
  const SSH_CONFIG = `# Réglages par défaut du client ssh, pour tous les utilisateurs.
# Vos réglages personnels vont dans ~/.ssh/config (lu en premier : il gagne).
# Voir : man ssh_config

Include /etc/ssh/ssh_config.d/*.conf

Host *
#   StrictHostKeyChecking ask
#   IdentityFile ~/.ssh/id_rsa
#   IdentityFile ~/.ssh/id_ecdsa
#   IdentityFile ~/.ssh/id_ed25519
#   Port 22
    SendEnv LANG LC_* COLORTERM NO_COLOR
    HashKnownHosts yes
    GSSAPIAuthentication yes
`;
  /* Toutes les machines ont le client ; certaines ont un compte de plus (edem sur son portable). */
  const inst0 = RX.installerSysteme;
  RX.installerSysteme = function (h, c) {
    if (!h.def) h.def = c; inst0(h, c); if (!h.fs.existe('/etc/ssh/ssh_config')) h.fs.poser('/etc/ssh/ssh_config', SSH_CONFIG); h.fs.dossiers('/etc/ssh/ssh_config.d');
    const u = c.utilisateur; if (u && !compte(h, u)) { const n = (h.fs.lire('/etc/hostname') || '').trim(); h.fs.ajouter('/etc/passwd', `${u}:x:1001:1001:${c.nomComplet || u},,,:/home/${u}:/bin/bash\n`); h.fs.ajouter('/etc/shadow', `${u}:${RX.hacheMdp(c.mdp || 'motdepasse', u + n)}:20465:0:99999:7:::\n`); h.fs.dossiers('/home/' + u); }
    for (const [p, t] of c.clesSsh || []) { const k = cle('ed25519', t.g, t.com); h.fs.poser(p, textePriv(k, t.mdp)); h.fs.poser(p + '.pub', lignePub(k) + '\n'); const nd = h.fs.noeud(p); if (nd) nd.m = '0600'; }
    /* chacun est propriétaire de son dossier personnel */
    for (const [p, nd] of h.fs.n) { const m = p.match(/^\/home\/([^/]+)/); if (m && compte(h, m[1])) nd.o = m[1]; if (/\/\.ssh$/.test(p)) nd.m = '0700'; }
  };

  /* ---------- le serveur ---------- */
  const noter = (h, srv, prog, pid, msg) => srv.log.push(Object.assign(new String(msg), { t: h.sim.now, prog, pid }));
  const permisRoot = (conf, meth) => conf.root === 'yes' || ((conf.root === 'prohibit-password' || conf.root === 'without-password') && meth === 'publickey');
  const authServeur = function* (h, srv, ctx) {
    const conf = srv.conf, mux = ctx.mux, J = m => noter(h, srv, 'sshd-session', ctx.pid, m); let essais = 0, annonce = false, user = null;
    const methodes = () => [conf.cles && 'publickey', conf.mdp && 'password'].filter(Boolean).join(',');
    for (; ;) {
      const m = yield mux.ctrl.prendre(); if (!m) { J(`Connection closed by ${user ? (compte(h, user) ? 'authenticating user ' + user : 'invalid user ' + user) : ''} ${ctx.ip} port ${ctx.port} [preauth]`.replace('by  ', 'by ')); return null; }
      if (m.t !== 'auth') continue; user = m.u; const cpt = compte(h, user), refusU = conf.permis && !conf.permis.includes(user) || conf.refuses.includes(user);
      if (!cpt && !annonce) { annonce = true; J(`Invalid user ${user} from ${ctx.ip} port ${ctx.port}`); }
      if (cpt && refusU && !annonce) { annonce = true; J(`User ${user} from ${ctx.ip} not allowed because ${conf.permis && !conf.permis.includes(user) ? 'not listed in AllowUsers' : 'listed in DenyUsers'}`); }
      const echec = function* (compte1) { if (compte1) essais++; if (essais >= conf.max) { J(`error: maximum authentication attempts exceeded for ${cpt ? '' : 'invalid user '}${user} from ${ctx.ip} port ${ctx.port} ssh2 [preauth]`); J(`Disconnecting ${cpt ? 'authenticating' : 'invalid'} user ${user} ${ctx.ip} port ${ctx.port}: Too many authentication failures [preauth]`); mux.env({ t: 'deco', code: 2, raison: 'Too many authentication failures' }, `${h.nom} raccroche : trop d'essais ratés pour ${user}.`); return true; } mux.env({ t: 'echec', methodes: methodes() }, `${h.nom} refuse et rappelle les méthodes encore possibles : ${methodes()}.`); return false; };
      if (m.m === 'none') { if (yield* echec(false)) return null; continue; }
      if (m.m === 'publickey') {
        const pub = lirePub(`${m.alg} ${m.cle}`); let trouve = false;
        if (conf.cles && pub && cpt && !refusU && (user !== 'root' || conf.root !== 'no')) for (const f of conf.fichiersCles) { const p = f[0] === '/' ? f : cpt.home + '/' + f, t = h.fs.lire(p.replace(/%u/g, user).replace(/%h/g, cpt.home)); if (t && t.split('\n').some(l => !/^\s*#/.test(l) && (lirePub(l) || {}).b64 === pub.b64)) { trouve = true; break; } }
        if (!m.sig) { if (trouve) { mux.env({ t: 'pk_ok', alg: m.alg, cle: m.cle }, `${h.nom} connaît cette clé publique (elle est dans authorized_keys) : « prouvez que vous avez la clé privée qui va avec ».`); continue; } if (yield* echec(true)) return null; continue; }
        if (trouve && m.sig === signer(pub.blob, ctx.sid)) { J(`Accepted publickey for ${user} from ${ctx.ip} port ${ctx.port} ssh2: ${TYPES[pub.t].court} ${empreinte(pub.blob)}`); mux.env({ t: 'ok' }, `${h.nom} vérifie la signature avec la clé publique : elle est bonne. Bienvenue, ${user}.`); return user; }
        if (yield* echec(true)) return null; continue;
      }
      if (m.m === 'password') {
        if (!conf.mdp) { if (yield* echec(false)) return null; continue; }
        yield att.dormir(h.sim, 2);
        const bon = cpt && RX.verifMdp(h, user, m.mdp) && !refusU && (user !== 'root' || permisRoot(conf, 'password'));
        if (bon) { J(`Accepted password for ${user} from ${ctx.ip} port ${ctx.port} ssh2`); mux.env({ t: 'ok' }, `${h.nom} compare le mot de passe à l'empreinte de /etc/shadow : c'est le bon.`); return user; }
        if (cpt) J(`pam_unix(sshd:auth): authentication failure; logname= uid=0 euid=0 tty=ssh ruser= rhost=${ctx.ip}  user=${user}`); else { J('pam_unix(sshd:auth): check pass; user unknown'); J(`pam_unix(sshd:auth): authentication failure; logname= uid=0 euid=0 tty=ssh ruser= rhost=${ctx.ip}`); }
        yield att.dormir(h.sim, 2000); J(`Failed password for ${cpt ? '' : 'invalid user '}${user} from ${ctx.ip} port ${ctx.port} ssh2`);
        if (yield* echec(true)) return null; continue;
      }
      if (yield* echec(false)) return null;
    }
  };
  /* Une commande lancée à distance (ssh machine commande) : un shell sans invite, dont la sortie revient par le canal. */
  const execServeur = function* (h, v, user, cmd) {
    let tampon = '', prevu = false; const vide = () => { prevu = false; if (tampon) { const t = tampon; tampon = ''; v.envoyer(t, `${h.nom} renvoie ce qu'affiche la commande.`); } };
    const sh = new RX.Shell(h, { user, ecrit: s => { tampon += s; if (!prevu) { prevu = true; h.sim.dans(1, vide, h.sim.cause); } } }); sh.cwd = (compte(h, user) || {}).home || sh.cwd;
    const p = sh.lancer(cmd); let code = +sh.env['?'] || 0;
    if (p) { let ouvert = true; for (; ;) { const r = yield att.course(p.attendre(), ouvert ? v.lire() : () => () => { }); if (r.i === 0) { code = r.v; break; } if (r.v && r.v.data) sh.clavier.pousser(U.text(r.v.data)); else { ouvert = false; sh.clavier.fin(); } } }
    vide(); v.mux.env({ t: 'statut', c: v.id, code: code || 0 }, `La commande est finie sur ${h.nom} (code ${code || 0}).`); v.eof(); v.fermer();
  };
  const ecrivable = (user, p, cpt) => user === 'root' || p.startsWith('/tmp/') || (cpt && (p === cpt.home || p.startsWith(cpt.home + '/')));
  const sftpServeur = function* (h, v, user) {
    const cpt = compte(h, user), abs = p => RX.FS.abs(cpt ? cpt.home : '/', p || '.'), rep = (m, o) => v.mux.env(Object.assign({ t: 'sftp', c: v.id, n: m.n }, o), o.err ? `${h.nom} répond : ${o.err}.` : o.data !== undefined ? `${h.nom} envoie le contenu du fichier, chiffré.` : `${h.nom} confirme.`);
    for (; ;) { const m = yield v.evt(); if (!m) return; if (m.t !== 'sftp') continue;
      if (m.op === 'stat') { const p = abs(m.p); rep(m, h.fs.existe(p) ? { dossier: h.fs.estDossier(p), p } : { err: 'No such file or directory' }); }
      else if (m.op === 'get') { const p = abs(m.p); rep(m, h.fs.estDossier(p) ? { err: 'not a regular file' } : h.fs.existe(p) ? { data: h.fs.lire(p) } : { err: 'No such file or directory' }); }
      else if (m.op === 'put') { let p = abs(m.p); if (h.fs.estDossier(p)) p = p.replace(/\/$/, '') + '/' + m.nom; if (!h.fs.estDossier(RX.FS.parent(p))) rep(m, { err: 'No such file or directory', p }); else if (!ecrivable(user, p, cpt)) rep(m, { err: 'Permission denied', p }); else { h.fs.ecrire(p, m.data); const nd = h.fs.noeud(p); if (nd) nd.o = user; rep(m, { ok: true, p }); } }
      else if (m.op === 'fin') { v.fermer(); return; } }
  };
  const tunnelServeur = function* (h, srv, ctx, m) {
    const mux = ctx.mux, refus = r => mux.env({ t: 'refus', c: m.c, raison: r }, `${h.nom} ne peut pas ouvrir le tunnel vers ${m.hote}:${m.port} : ${r}.`);
    if (!srv.conf.tunnels) { noter(h, srv, 'sshd-session', ctx.pid, `refused local port forward: originator ${ctx.ip} port ${ctx.port}, target ${m.hote} port ${m.port}`); return refus('administratively prohibited: open failed'); }
    const a = yield* RX.nomVersIP(h, m.hote, 4, 'sshd'); if (a.err) return refus('connect failed: Name or service not known');
    const c = h.tcpConnecter(a.ip, m.port, 'sshd'); let ok; try { ok = yield att.max(h.sim, 10000, c.etablie()); } finally { if (!ok) c.couper(); }
    if (!ok) { noter(h, srv, 'sshd-session', ctx.pid, `error: connect_to ${m.hote} port ${m.port}: failed.`); return refus(`connect failed: ${RX.ERR[c.err] || 'Connection timed out'}`); }
    const v = mux.voie(m.c); mux.env({ t: 'ouvert', c: m.c }, `${h.nom} a ouvert la connexion vers ${m.hote}:${m.port} : le tunnel est prêt.`);
    yield* relais(v, c, [`${h.nom} sort les octets du tunnel et les envoie à ${m.hote}:${m.port}, comme s'ils venaient de lui.`, `${h.nom} remet la réponse de ${m.hote}:${m.port} dans le tunnel, chiffrée.`]);
  };
  const servir = function* (h, srv, c, pid) {
    const ctx = { ip: c.rip || '?', port: c.rport || 0, pid }, J = m => noter(h, srv, 'sshd-session', pid, m);
    c.envoyer(BANNIERE + '\r\n', `${h.nom} se présente : « je parle SSH version 2, logiciel ${VERSION} ».`, 'bannière SSH, en clair');
    const L = new Lect(c), b = yield* L.ligne(); if (b === null) { J(`Connection closed by ${ctx.ip} port ${ctx.port} [preauth]`); return; }
    if (!b.startsWith('SSH-')) { J(`error: kex_exchange_identification: client sent invalid protocol identifier "${b.slice(0, 40)}"`); J(`banner exchange: Connection from ${ctx.ip} port ${ctx.port}: invalid format`); c.envoyer('Invalid SSH identification string.\r\n'); c.fermer(); return; }
    const k0 = yield* L.trame(); if (!k0) { J(`Connection closed by ${ctx.ip} port ${ctx.port} [preauth]`); return; }
    const na = U.r32(k0, 0), algs = U.text(k0.slice(4, 4 + na)).split(','), partC = k0.slice(4 + na), keys = srv.cles, alg = algs.map(a => /^rsa-sha2/.test(a) ? 'ssh-rsa' : a).find(a => keys[a]);
    if (!alg) { J(`Unable to negotiate with ${ctx.ip} port ${ctx.port}: no matching host key type found. Their offer: ${algs.join(',')} [preauth]`); c.fermer(); return; }
    const partS = new Uint8Array(48); for (let i = 0; i < 48; i++) partS[i] = Math.floor(h.sim.hasard() * 256); const kb = keys[alg].blob;
    c.envoyer(U.concat(U.u32(4 + kb.length + 48), U.u32(kb.length), kb, partS), `${h.nom} envoie sa part du secret et sa clé publique de machine (${TYPES[keys[alg].t].court}), encore en clair : c'est elle que le client compare à son known_hosts.`, 'SSH_MSG_KEX_ECDH_REPLY, mlkem768x25519-sha256 + clé de machine');
    const k = U.r32(partC, 0) ^ U.r32(partS, 0), t = new RX.Canal(c, k, 1, false); t.b = L.b; ctx.sid = String(k);
    const mux = ctx.mux = new Mux(h, t), pompe = h.lancer('sshd-session', () => mux.pompe());
    try {
      const user = yield* authServeur(h, srv, ctx); if (!user) { c.fermer(); return; }
      const cpt = compte(h, user); J(`pam_unix(sshd:session): session opened for user ${user}(uid=${cpt.uid}) by ${user}(uid=0)`);
      for (; ;) { const m = yield mux.ctrl.prendre(); if (!m) break;
        if (m.t === 'ouvrir' && m.type === 'session') { const v = mux.voie(m.c); mux.env({ t: 'ouvert', c: m.c }, `${h.nom} accepte d'ouvrir un canal de session.`); h.lancer('sshd-session', function* () { const r = yield v.evt(); if (!r || r.t !== 'req') { v.fermer(); return; } if (r.type === 'shell') { yield* RX.sessionDistante(h, v, false, user, accueil(h, user, ctx.ip)); } else if (r.type === 'exec') yield* execServeur(h, v, user, r.cmd); else if (r.type === 'sftp') yield* sftpServeur(h, v, user); else v.fermer(); }); }
        else if (m.t === 'ouvrir' && m.type === 'tcpip') h.lancer('sshd-session', () => tunnelServeur(h, srv, ctx, m));
        else if (m.t === 'deco') { J(`Received disconnect from ${ctx.ip} port ${ctx.port}:11: disconnected by user`); break; } }
      J(`Disconnected from user ${user} ${ctx.ip} port ${ctx.port}`); J(`pam_unix(sshd:session): session closed for user ${user}`);
    } finally { c.fermer(); pompe.tuer(); }
  };
  S.ssh = {
    desc: 'OpenBSD Secure Shell server', exe: 'sshd: /usr/sbin/sshd [listener] 0 of 10-100 startups',
    demarrer(h, srv) {
      const conf = lireSshd(h); if (conf.err.length) return conf.err.join('\n') + (conf.err.some(e => /Bad configuration/.test(e)) ? `\n/etc/ssh/sshd_config: terminating, ${conf.err.filter(e => /Bad configuration/.test(e)).length} bad configuration options` : '');
      const { r: cles, manque } = clesHote(h, conf); if (!Object.keys(cles).length) return 'sshd: no hostkeys available -- exiting.';
      srv.conf = conf; srv.cles = cles; const pid = 600 + Math.floor(h.sim.hasard() * 200); srv.pid = pid;
      if (h.def && h.def.journalSsh && !h.journalSshPose) { h.journalSshPose = true; for (const [t, p, m] of h.def.journalSsh) srv.log.push(Object.assign(new String(m), { t: t * 1000, prog: p ? 'sshd-session' : 'sshd', pid: p || 431 })); } manque.forEach(f => noter(h, srv, 'sshd', pid, `Unable to load host key: ${f}`));
      for (const p of conf.port) { const e = h.tcpEcouter(p, 'sshd', c => { const q = h.lancer('sshd-session', pr => servir(h, srv, c, pr.pid)); q.service = true; }); if (!e) return `error: Bind to port ${p} on 0.0.0.0 failed: Address already in use.\nfatal: Cannot bind any address.`; srv.aFermer.push(() => e.fermer()); noter(h, srv, 'sshd', pid, `Server listening on 0.0.0.0 port ${p}.`); noter(h, srv, 'sshd', pid, `Server listening on :: port ${p}.`); }
      return null;
    },
    recharger(h, srv) { const conf = lireSshd(h); if (conf.err.length) return conf.err.join('\n'); const { r: cles } = clesHote(h, conf); const ports = conf.port.join(), avant = srv.conf.port.join(); if (ports !== avant) { RX.arreterService(h, 'ssh'); return RX.demarrerService(h, 'ssh'); } srv.conf = conf; srv.cles = cles; noter(h, srv, 'sshd', srv.pid, 'Received SIGHUP; restarting.'); conf.port.forEach(p => { noter(h, srv, 'sshd', srv.pid, `Server listening on 0.0.0.0 port ${p}.`); noter(h, srv, 'sshd', srv.pid, `Server listening on :: port ${p}.`); }); return null; },
  };
  RX.SERVICES.ssh = S.ssh;

  /* ---------- le client : réglages ---------- */
  const glob = (motif, s) => new RegExp('^' + motif.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(s);
  /* ~/.ssh/config puis /etc/ssh/ssh_config : pour chaque option, la première valeur trouvée gagne. */
  const confClient = (x, hote) => {
    const r = {}, lus = [], home = x.sh.env.HOME;
    for (const f of [home + '/.ssh/config', '/etc/ssh/ssh_config']) { const t = x.fs.lire(f); if (t === null) continue; lus.push(f); let actif = true; for (const l0 of t.split('\n')) { const l = l0.replace(/#.*/, '').trim(); if (!l) continue; const m = l.match(/^(\S+?)(?:\s*=\s*|\s+)(.*)$/); if (!m) continue; const k = m[1].toLowerCase(), v = m[2].trim(); if (k === 'host') { actif = v.split(/\s+/).some(p => p[0] === '!' ? false : glob(p, hote)) && !v.split(/\s+/).some(p => p[0] === '!' && glob(p.slice(1), hote)); continue; } if (k === 'match') { actif = /\ball\b/i.test(v); continue; } if (!actif || k === 'include') continue; if (k === 'identityfile' || k === 'localforward') (r[k] = r[k] || []).push(v); else if (!(k in r)) r[k] = v; } }
    return { r, lus };
  };
  const tilde = (x, p) => String(p).replace(/^~(?=\/|$)/, x.sh.env.HOME).replace(/%d/g, x.sh.env.HOME).replace(/%u/g, x.sh.user);
  const IDS = ['id_rsa', 'id_ecdsa', 'id_ecdsa_sk', 'id_ed25519', 'id_ed25519_sk'];

  /* known_hosts : « nom type clé », ou le nom haché « |1|sel|HMAC » (HashKnownHosts yes, la valeur de Debian) */
  const hmac = (sel, nom) => b64(oct('hmac|' + latin(sel) + '|' + nom, 20));
  const nomKH = (n, p) => p === 22 ? n.toLowerCase() : `[${n.toLowerCase()}]:${p}`;
  const chercherKH = (x, fich, nom) => { const t = x.fs.lire(fich) || '', o = []; t.split('\n').forEach((l, i) => { if (!l.trim() || l[0] === '#') return; const [n, a, k] = l.trim().split(/\s+/); let ok = false; if (n.startsWith('|1|')) { const [, , sel, hh] = n.split('|'); ok = hmac(deb64(sel), nom) === hh; } else ok = n.split(',').some(p => p.toLowerCase() === nom); if (ok) o.push({ ligne: i + 1, alg: a, b64: k, txt: l }); }); return o; };
  const ajouterKH = (x, fich, nom, alg, k, hache) => { const d = RX.FS.parent(fich); if (!x.fs.estDossier(d)) { x.fs.dossiers(d); x.fs.noeud(d).m = '0700'; } let n = nom; if (hache) { const sel = oct('sel|' + nom + '|' + x.sim.now + '|' + x.sim.hasard(), 20); n = `|1|${b64(sel)}|${hmac(sel, nom)}`; } x.fs.ajouter(fich, `${n} ${alg} ${k}\n`); };

  const lireLigne = function* (x, invite, muet) { if (invite) x.err(invite); if (muet) x.sh.muet = true; try { const l = yield* x.ent.ligne(); if (muet) x.err('\n'); return l; } finally { if (muet) x.sh.muet = false; } };

  /* ---------- le client : une connexion jusqu'à l'authentification ---------- */
  /* o : { hote, port, user, ids, v, strict, batch, kh, via, seulCle, pasMdp } → { mux, pompe, c, ip, nom } ou { code } */
  const connecter = function* (x, o) {
    const h = x.h, d = s => { if (o.v) x.err('debug1: ' + s + '\n'); }, nom = o.hote; let c, ip = o.hote;
    if (o.via) { const r = yield* o.via.ouvrirTcp(nom, o.port); if (r.refus) { x.err(`channel ${r.id}: open failed: ${r.refus}\nstdio forwarding failed\nConnection closed by UNKNOWN port 65535\n`); return { code: 255 }; } c = r.voie; d(`Connecting to ${nom} port ${o.port} through ${o.via.nom}.`); }
    else {
      const a = yield* RX.nomVersIP(h, nom, 4, 'ssh'); if (a.err) { x.err(`ssh: Could not resolve hostname ${nom.toLowerCase()}: ${a.err === 'PASDESERVEUR' || a.err === 'DNS' ? 'Temporary failure in name resolution' : 'Name or service not known'}\n`); return { code: 255 }; } ip = a.ip;
      d(`Connecting to ${nom} [${ip}] port ${o.port}.`); c = h.tcpConnecter(ip, o.port, 'ssh'); let ok; try { ok = yield att.max(x.sim, (o.delai || 20) * 1000, c.etablie()); } finally { if (!ok) c.couper(); }
      if (!ok) { x.err(`ssh: connect to host ${nom} port ${o.port}: ${RX.ERR[c.err] || 'Connection timed out'}\n`); return { code: 255 }; } d('Connection established.');
    }
    for (const f of o.ids) d(`identity file ${f} type ${x.fs.existe(f) ? ({ rsa: 0, ecdsa: 2, ed25519: 3 }[(lirePriv(x.fs.lire(f)) || {}).t] ?? -1) : -1}`);
    d(`Local version string ${BANNIERE}`);
    const L = new Lect(c); let b; for (; ;) { b = yield* L.ligne(); if (b === null || b.startsWith('SSH-')) break; }
    c.envoyer(BANNIERE + '\r\n', `${h.nom} se présente à son tour : « ${VERSION} ».`, 'bannière SSH, en clair');
    if (b === null) { x.err(`kex_exchange_identification: Connection closed by remote host\nConnection closed by ${ip} port ${o.port}\n`); c.fermer(); return { code: 255 }; }
    d(`Remote protocol version 2.0, remote software version ${b.slice(8)}`); d(`Authenticating to ${nom}:${o.port} as '${o.user}'`); d('SSH2_MSG_KEXINIT sent'); d('SSH2_MSG_KEXINIT received'); d('kex: algorithm: mlkem768x25519-sha256');
    const algs = U.utf8(o.algs || 'ssh-ed25519,ecdsa-sha2-nistp256,rsa-sha2-512,rsa-sha2-256'), partC = new Uint8Array(48); for (let i = 0; i < 48; i++) partC[i] = Math.floor(x.sim.hasard() * 256);
    c.envoyer(U.concat(U.u32(4 + algs.length + 48), U.u32(algs.length), algs, partC), `${h.nom} propose ses algorithmes et envoie sa part du secret : un échange de clés hybride (ML-KEM 768, résistant aux ordinateurs quantiques, plus X25519).`, 'SSH_MSG_KEX_ECDH_INIT, mlkem768x25519-sha256');
    const r = yield* L.trame(); if (!r) { x.err(`Connection closed by ${ip} port ${o.port}\n`); c.fermer(); return { code: 255 }; }
    const nb = U.r32(r, 0), blob = r.slice(4, 4 + nb), partS = r.slice(4 + nb), pub = lirePub(`${U.text(lireChaine(blob, 0)[0])} ${b64(blob)}`), fp = empreinte(blob), T = TYPES[pub.t];
    d(`kex: host key algorithm: ${pub.alg}`); d('kex: server->client cipher: chacha20-poly1305@openssh.com MAC: <implicit> compression: none'); d('kex: client->server cipher: chacha20-poly1305@openssh.com MAC: <implicit> compression: none'); d('expecting SSH2_MSG_KEX_ECDH_REPLY'); d('SSH2_MSG_KEX_ECDH_REPLY received'); d(`Server host key: ${pub.alg} ${fp}`);
    if (o.keyscan) { c.fermer(); return { pub, banniere: b }; }
    /* la clé de la machine est-elle celle qu'on connaît ? */
    const kn = nomKH(nom, o.port), vu = chercherKH(x, o.kh, kn).concat(chercherKH(x, '/etc/ssh/ssh_known_hosts', kn)), memeType = vu.filter(e => e.alg === pub.alg);
    if (memeType.some(e => e.b64 === pub.b64)) { const e = memeType.find(e => e.b64 === pub.b64); d(`Host '${kn}' is known and matches the ${T.court} host key.`); d(`Found key in ${o.kh}:${e.ligne}`); }
    else if (memeType.length) { const e = memeType[0]; x.err(`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nIT IS POSSIBLE THAT SOMEONE IS DOING SOMETHING NASTY!\nSomeone could be eavesdropping on you right now (man-in-the-middle attack)!\nIt is also possible that a host key has just been changed.\nThe fingerprint for the ${T.court} key sent by the remote host is\n${fp}.\nPlease contact your system administrator.\nAdd correct host key in ${o.kh} to get rid of this message.\nOffending ${T.court} key in ${o.kh}:${e.ligne}\n  remove with:\n  ssh-keygen -f '${o.kh}' -R '${kn}'\nHost key for ${kn} has changed and you have requested strict checking.\nHost key verification failed.\n`); c.fermer(); return { code: 255 }; }
    else {
      const ajoute = () => { ajouterKH(x, o.kh, kn, pub.alg, pub.b64, o.hache); x.err(`Warning: Permanently added '${kn}' (${T.court}) to the list of known hosts.\n`); };
      if (o.strict === 'yes' || (o.batch && o.strict !== 'no' && o.strict !== 'accept-new')) { x.err(`No ${T.court} host key is known for ${kn} and you have requested strict checking.\nHost key verification failed.\n`); c.fermer(); return { code: 255 }; }
      if (o.strict === 'no' || o.strict === 'accept-new') ajoute();
      else {
        x.err(`The authenticity of host '${kn} (${o.via ? '<no hostip for proxy command>' : ip})' can't be established.\n${T.court} key fingerprint is ${fp}.\nThis key is not known by any other names.\n`);
        let rep = yield* lireLigne(x, 'Are you sure you want to continue connecting (yes/no/[fingerprint])? ');
        for (; ;) { rep = (rep === null ? 'no' : rep).trim(); if (rep === 'yes' || rep === fp) break; if (rep === 'no') { x.err('Host key verification failed.\n'); c.fermer(); return { code: 255 }; } rep = yield* lireLigne(x, "Please type 'yes', 'no' or the fingerprint: "); }
        ajoute();
      }
    }
    d('SSH2_MSG_NEWKEYS sent'); d('SSH2_MSG_NEWKEYS received'); d('SSH2_MSG_SERVICE_ACCEPT received');
    const k = U.r32(partC, 0) ^ U.r32(partS, 0), t = new RX.Canal(c, k, 0, false); t.b = L.b; const sid = String(k);
    const mux = new Mux(h, t), pompe = h.lancer('ssh', () => mux.pompe()), fini = cd => { mux.mort = true; c.fermer(); pompe.tuer(); return { code: cd }; };
    const rep = function* () { const m = yield mux.ctrl.prendre(); if (m && m.t === 'deco') { x.err(`Received disconnect from ${ip} port ${o.port}:${m.code}: ${m.raison}\nDisconnected from ${ip} port ${o.port}\n`); return null; } return m; };
    /* l'authentification : d'abord « none », pour connaître les méthodes acceptées */
    mux.env({ t: 'auth', u: o.user, m: 'none' }, `${h.nom} demande : « je suis ${o.user}, comment puis-je prouver qui je suis ? »`);
    let m = yield* rep(); if (!m) return fini(255); if (m.t === 'ok') return { mux, pompe, c, ip, nom, sid };
    let meth = m.methodes || ''; d(`Authentications that can continue: ${meth}`);
    const reussi = (via) => { if (o.v) x.err(`Authenticated to ${nom} ([${ip}]:${o.port}) using "${via}".\n`); return { mux, pompe, c, ip, nom, sid, via }; };
    if (meth.includes('publickey') && !o.pasCles) {
      d('Next authentication method: publickey');
      for (const f of o.ids) {
        const txt = x.fs.lire(f), priv = txt && lirePriv(txt), p2 = !priv && x.fs.lire(f + '.pub') ? lirePub(x.fs.lire(f + '.pub')) : null; if (!priv && !p2) continue;
        const kp = priv || p2; d(`Offering public key: ${f} ${TYPES[kp.t].court} ${empreinte(kp.blob)}`);
        mux.env({ t: 'auth', u: o.user, m: 'publickey', alg: TYPES[kp.t].alg, cle: b64(kp.blob) }, `${h.nom} propose sa clé publique ${f.replace(/.*\//, '')} : « acceptez-vous cette clé pour ${o.user} ? »`);
        m = yield* rep(); if (!m) return fini(255); if (m.t !== 'pk_ok') { meth = m.methodes || meth; continue; }
        d(`Server accepts key: ${f} ${TYPES[kp.t].court} ${empreinte(kp.blob)}`); if (o.sonde) return Object.assign(fini(0), { connue: true });
        if (!priv) continue; let k2 = priv.chiffre ? null : priv.ouvrir('');
        for (let i = 0; priv.chiffre && !k2 && i < 3 && !o.batch; i++) { const pp = yield* lireLigne(x, `Enter passphrase for key '${f}': `, true); if (pp === null || pp === '') break; k2 = priv.ouvrir(pp); }
        if (!k2) continue;
        mux.env({ t: 'auth', u: o.user, m: 'publickey', alg: TYPES[kp.t].alg, cle: b64(kp.blob), sig: signer(kp.blob, sid) }, `${h.nom} signe le numéro de cette session avec sa clé privée. La clé privée, elle, ne quitte jamais ${h.nom}.`);
        m = yield* rep(); if (!m) return fini(255); if (m.t === 'ok') return reussi('publickey'); meth = m.methodes || meth;
      }
    }
    if (o.sonde) return Object.assign(fini(0), { connue: false, meth });
    if (meth.includes('password') && !o.batch && !o.pasMdp) {
      d('Next authentication method: password');
      for (let i = 0; i < 3; i++) {
        const mdp = yield* lireLigne(x, `${o.user}@${nom}'s password: `, true); if (mdp === null) return fini(255);
        mux.env({ t: 'auth', u: o.user, m: 'password', mdp }, `${h.nom} envoie le mot de passe. Il voyage dans le tunnel chiffré : personne ne peut le lire en route, mais le serveur, lui, le voit.`);
        m = yield* rep(); if (!m) return fini(255); if (m.t === 'ok') return reussi('password'); meth = m.methodes || meth; if (i < 2 && meth.includes('password')) x.err('Permission denied, please try again.\n');
        if (!meth.includes('password')) break;
      }
    }
    x.err(`${o.user}@${nom}: Permission denied (${meth}).\n`); return fini(255);
  };
  /* ouvrir un canal sur une connexion authentifiée */
  const ouvrir = function* (x, s, quoi) { const v = s.mux.voie(); s.mux.env(Object.assign({ t: 'ouvrir', c: v.id }, quoi), quoi.type === 'tcpip' ? `${x.h.nom} demande au serveur d'ouvrir une connexion vers ${quoi.hote}:${quoi.port} et de la faire passer dans le tunnel.` : `${x.h.nom} ouvre un canal pour une session.`); const r = yield v.evt(); if (!r || r.t !== 'ouvert') return { refus: r ? r.raison : 'connection lost', id: v.id }; return { voie: v }; };

  /* Lire la ligne de commande commune à ssh, scp, ssh-copy-id */
  const cible = (x, txt, o) => {
    const m = String(txt).match(/^(?:([^@]+)@)?(\[[^\]]+\]|[^:@]+)$/); if (!m) return null; const alias = m[2].replace(/^\[|\]$/g, ''), cf = confClient(x, alias), R = cf.r;
    const ids = o.i ? [].concat(o.i).map(f => tilde(x, f)) : R.identityfile ? R.identityfile.map(f => tilde(x, f)) : IDS.map(f => x.sh.env.HOME + '/.ssh/' + f);
    return { hote: R.hostname || alias, alias, user: m[1] || o.l || R.user || x.sh.user, port: +(o.p || R.port || 22), ids, strict: (o.so.stricthostkeychecking || R.stricthostkeychecking || 'ask').toLowerCase(), batch: /^yes$/i.test(o.so.batchmode || R.batchmode || ''), pasMdp: /^no$/i.test(o.so.passwordauthentication || R.passwordauthentication || '') || (o.so.preferredauthentications && !/password/.test(o.so.preferredauthentications)), pasCles: /^no$/i.test(o.so.pubkeyauthentication || R.pubkeyauthentication || '') || (o.so.preferredauthentications && !/publickey/.test(o.so.preferredauthentications)), saut: o.J || R.proxyjump, kh: tilde(x, o.so.userknownhostsfile || R.userknownhostsfile || '~/.ssh/known_hosts'), hache: /^yes$/i.test(R.hashknownhosts || ''), lus: cf.lus, lf: R.localforward || [], v: o.v, so: o.so || {}, delai: +(o.so.connecttimeout || R.connecttimeout || 0) || 0 };
  };
  const lireOpts = (a, avec) => { const o = { so: {}, L: [] }, r = []; for (let i = 1; i < a.length; i++) { const w = a[i]; if (r.length && !avec.multi) { r.push(w); continue; } if (w[0] === '-' && w.length > 1 && w !== '--') { for (let j = 1; j < w.length; j++) { const ch = w[j]; if (avec.val.includes(ch)) { const v = w.slice(j + 1) || a[++i]; if (ch === 'o') { const [k, ...vv] = v.split('='); o.so[k.toLowerCase()] = vv.join('=').trim(); } else if (ch === 'L') o.L.push(v); else if (ch === 'i') (o.i = o.i || []).push(v); else o[ch] = v; break; } o[ch] = (o[ch] || 0) + 1; } } else r.push(w); } return { o, r }; };

  /* -J saut1 : une première connexion SSH, dont on se sert comme d'un câble jusqu'à la cible */
  const viaSaut = function* (x, spec, o) {
    const c0 = cible(x, spec.split(',')[0], { so: o.so, v: o.v }); if (!c0) { x.err(`ssh: invalid jump host ${spec}\n`); return { code: 255 }; }
    if (o.v) x.err(`debug1: Setting implicit ProxyCommand from ProxyJump: ssh${o.v ? ' -v' : ''} -W '[%h]:%p' ${spec}\n`);
    const s = yield* connecter(x, Object.assign(c0, { saut: null })); if (!s.mux) return s;
    return { nom: c0.hote, s, *ouvrirTcp(n, p) { const r = yield* ouvrir(x, s, { type: 'tcpip', hote: n, port: p }); return r; } };
  };
  const session = function* (x, cb) {
    if (cb.saut) { const via = yield* viaSaut(x, cb.saut, cb); if (!via.ouvrirTcp) return via; const s = yield* connecter(x, Object.assign({}, cb, { via })); if (!s.mux) { via.s.c.fermer(); via.s.pompe.tuer(); return s; } s.saut = via; return s; }
    return yield* connecter(x, cb);
  };
  const clore = s => { if (!s || !s.mux) return; s.mux.env({ t: 'deco' }, 'Fin de la connexion : « au revoir ».', 'SSH_MSG_DISCONNECT'); s.mux.mort = true; s.c.fermer(); s.pompe.tuer(); if (s.saut) clore(s.saut.s); };

  /* La sortie d'un canal vers l'écran, et le clavier vers le canal. */
  const pont = function* (x, v, o = {}) { let ouvert = true; for (; ;) { const r = yield att.course(v.lire(), ouvert ? x.ent.morceau() : () => () => { }); if (r.i === 0) { if (r.v.data) x.out(U.text(r.v.data).replace(/\r/g, '')); else return; } else if (r.v.fin) { ouvert = false; if (o.eof) v.eof(); } else v.envoyer(r.v.s, o.dit || 'Ce que vous tapez part dans le tunnel, chiffré.'); } };
  /* -L [adresse:]port:hôte:port */
  const tunnelsLocaux = (x, s, specs) => { const fermer = []; for (const sp of specs) { const p = sp.replace(/\s+/, ':').split(':'); const [ad, lp, hh, hp] = p.length === 4 ? p : ['127.0.0.1', ...p]; const ip = ad === 'localhost' || !ad ? '127.0.0.1' : ad === '*' ? null : ad;
    const e = x.h.tcpEcouter(+lp, 'ssh', k => { x.h.lancer('ssh', function* () { const r = yield* ouvrir(x, s, { type: 'tcpip', hote: hh, port: +hp }); if (r.refus) { x.err(`channel ${r.id}: open failed: ${r.refus}\n`); k.couper(); return; } yield* relais(k, r.voie, [`ssh reçoit la connexion locale sur le port ${lp} et la fait entrer dans le tunnel chiffré.`, `La réponse sort du tunnel : ssh la remet au programme qui s'était connecté au port ${lp}.`]); }); }, { ip });
    if (!e) { x.err(`bind [${ip || '0.0.0.0'}]:${lp}: Address already in use\nchannel_setup_fwd_listener_tcpip: cannot listen to port: ${lp}\nCould not request local forwarding.\n`); continue; } fermer.push(() => e.fermer()); if (x.o && x.o.v) x.err(`debug1: Local connections to ${ip || '*'}:${lp} forwarded to remote address ${hh}:${hp}\n`); } return fermer; };

  /* ---------- ssh ---------- */
  C.ssh = function* (x) {
    const { o, r } = lireOpts(x.a, { val: 'pliLJoFDRWbcEemOQSw' });
    if (o.V) { x.err(`${VERSION}, OpenSSL 3.5.1 1 Jul 2025\n`); return 0; }
    if (!r[0]) { x.err('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]\n           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]\n           [-J destination] [-L address] [-l login_name] [-m mac_spec]\n           [-O ctl_cmd] [-o option] [-P tag] [-p port] [-R address]\n           [-S ctl_path] [-W host:port] [-w local_tun[:remote_tun]]\n           destination [command [argument ...]]\n'); return 255; }
    let dest = r[0]; const mu = dest.match(/^ssh:\/\/(?:([^@]+)@)?([^:/]+)(?::(\d+))?\/?$/); if (mu) { dest = (mu[1] ? mu[1] + '@' : '') + mu[2]; if (mu[3]) o.p = mu[3]; }
    const cb = cible(x, dest, o); if (!cb) { x.err(`ssh: Could not resolve hostname ${dest}: Name or service not known\n`); return 255; }
    if (o.v) { x.err(`${VERSION}, OpenSSL 3.5.1 1 Jul 2025\n`); for (const f of cb.lus) x.err(`debug1: Reading configuration data ${f}\n`); }
    const cmd = r.slice(1).join(' '); x.o = o;
    const s = yield* session(x, cb); if (!s.mux) return s.code;
    const L = o.L.concat(cb.lf), fermer = tunnelsLocaux(x, s, L);
    const garder = function* () { yield s.mux.ctrl.prendre(); };
    if (o.f) { const p = x.h.lancer('ssh', function* () { try { while (!s.mux.mort) { const m = yield s.mux.ctrl.prendre(); if (!m) break; } } finally { fermer.forEach(f => f()); clore(s); } }); p.args = x.a; return 0; }
    const sx = x.sh.avant; let v = null;
    try {
      if (o.N) { if (sx) sx.surInt = () => { s.mux.mort = true; s.c.fermer(); }; yield* garder(); return 0; }
      const rr = yield* ouvrir(x, s, { type: 'session' }); if (rr.refus) { x.err(`channel ${rr.id}: open failed: ${rr.refus}\n`); return 255; } v = rr.voie;
      if (cmd) { if (o.v) x.err(`debug1: Sending command: ${cmd}\n`); s.mux.env({ t: 'req', c: v.id, type: 'exec', cmd }, `${x.h.nom} demande l'exécution d'une seule commande : « ${cmd} ». Pas de shell, pas d'invite.`); let code = 0;
        const fin = h0 => { if (sx) sx.surInt = null; };
        if (sx) sx.surInt = () => v.fermer();
        let ouvert = x.ent !== x.sh.clavier; for (; ;) { const q = yield att.course(v.lire(), v.evt(), ouvert ? x.ent.morceau() : () => () => { }); if (q.i === 0) { if (q.v.data) x.out(U.text(q.v.data)); else break; } else if (q.i === 1) { if (!q.v) break; if (q.v.t === 'statut') code = q.v.code; } else if (q.v.fin) { ouvert = false; v.eof(); } else v.envoyer(q.v.s); }
        for (let i = 0; i < 3; i++) { const q = yield att.max(x.sim, 5, v.evt()); if (q && q.t === 'statut') { code = q.code; break; } if (!q) break; }
        fin(); return code; }
      if (o.v) x.err('debug1: Entering interactive session.\n');
      s.mux.env({ t: 'req', c: v.id, type: 'shell' }, `${x.h.nom} demande un terminal et un shell sur la machine distante.`);
      if (sx) sx.surInt = () => v.envoyer('\x03\n');
      yield* pont(x, v, { dit: 'Ce que vous tapez part dans le tunnel, chiffré. Même les touches une à une : personne en route ne sait ce que vous écrivez.' });
      x.err(`Connection to ${cb.hote} closed.\n`); return 0;
    } finally { if (sx) sx.surInt = null; fermer.forEach(f => f()); clore(s); }
  };

  /* ---------- scp (OpenSSH 9 et plus : le protocole SFTP sous le capot) ---------- */
  C.scp = function* (x) {
    const { o, r } = lireOpts(x.a, { val: 'PiolFJcS', multi: true }); if (o.P) o.p = o.P;
    if (r.length < 2) { x.err('usage: scp [-346ABCOpqRrsTv] [-c cipher] [-D sftp_server_path] [-F ssh_config]\n           [-i identity_file] [-J destination] [-l limit] [-o ssh_option]\n           [-P port] [-S program] [-X sftp_option] source ... target\n'); return 1; }
    const distant = s => { const m = s.match(/^(?:([^@/]+)@)?([^:/]+):(.*)$/); return m ? { u: m[1], h: m[2], p: m[3] } : null; };
    const dst = r[r.length - 1], src = r.slice(0, -1), D = distant(dst), Sd = src.map(distant);
    if (D && Sd.some(Boolean)) { x.err('scp: copie entre deux machines distantes : pas dans ce laboratoire.\n'); return 1; }
    const loin = D || Sd.find(Boolean); if (!loin) { for (const f of src) { const t = x.fs.lire(x.fichier(f)); if (t === null) { x.err(`cp: cannot stat '${f}': No such file or directory\n`); return 1; } x.fs.poser(x.fs.estDossier(x.fichier(dst)) ? x.fichier(dst) + '/' + f.replace(/.*\//, '') : x.fichier(dst), t); } return 0; }
    const cb = cible(x, (loin.u ? loin.u + '@' : '') + loin.h, o); const s = yield* session(x, cb); if (!s.mux) return s.code;
    let code = 0, n = 0;
    try {
      const rr = yield* ouvrir(x, s, { type: 'session' }); if (rr.refus) { x.err(`channel ${rr.id}: open failed: ${rr.refus}\n`); return 255; } const v = rr.voie;
      s.mux.env({ t: 'req', c: v.id, type: 'sftp' }, `${x.h.nom} demande le sous-système sftp : un petit protocole de fichiers, à l'intérieur du tunnel.`);
      const q = function* (m) { m.n = ++n; s.mux.env(Object.assign({ t: 'sftp', c: v.id }, m), m.op === 'put' ? `${x.h.nom} envoie le fichier ${m.nom} (${U.utf8(m.data).length} octets), chiffré.` : m.op === 'get' ? `${x.h.nom} demande le fichier ${m.p}.` : null); const rep = yield v.evt(); return rep || { err: 'Connection closed' }; };
      const barre = (nom, oct) => { if (x.tty && !o.q) x.out(`${U.pad(nom, 46)} 100% ${U.padL(oct < 1024 ? oct : (oct / 1024).toFixed(0) + 'KB', 5)} ${U.padL((Math.max(oct, 1) / 1024 / 0.05).toFixed(1) + 'KB/s', 10)}   00:00    \n`); };
      if (D) for (const f of src) { const p = x.fichier(f), t = x.fs.lire(p); if (t === null) { x.err(x.fs.estDossier(p) ? `scp: ${f}: not a regular file\n` : `scp: stat local "${f}": No such file or directory\n`); code = 1; continue; } const nom = f.replace(/.*\//, ''), rep = yield* q({ op: 'put', p: D.p || '.', nom, data: t }); if (rep.err) { x.err(`scp: dest open "${rep.p || D.p}": ${rep.err}\nscp: failed to upload file ${f} to ${D.p || '.'}\n`); code = 1; continue; } barre(nom, U.utf8(t).length); }
      else for (const S0 of Sd) { const rep = yield* q({ op: 'get', p: S0.p }); if (rep.err) { x.err(`scp: ${S0.p}: ${rep.err}\n`); code = 1; continue; } const nom = S0.p.replace(/.*\//, ''), p = x.fichier(dst), cibleP = x.fs.estDossier(p) ? p.replace(/\/$/, '') + '/' + nom : p; x.fs.poser(cibleP, rep.data); barre(nom, U.utf8(rep.data).length); }
      yield* q({ op: 'fin' });
    } finally { clore(s); }
    return code;
  };

  /* ---------- ssh-copy-id ---------- */
  C['ssh-copy-id'] = function* (x) {
    const { o, r } = lireOpts(x.a, { val: 'ipoF', multi: true }), P = '/usr/bin/ssh-copy-id';
    if (!r[0]) { x.err('Usage: /usr/bin/ssh-copy-id [-h|-?|-f|-n|-s|-x] [-i [identity_file]] [-t target_path] [-F ssh_config] [[-o ssh_option] ...] [-p port] [user@]hostname\n\t-f: force mode -- copy keys without trying to check if they are already installed\n\t-n: dry run    -- no keys are actually copied\n'); return 1; }
    const home = x.sh.env.HOME; let f = o.i ? tilde(x, [].concat(o.i)[0]) : null; if (f && !/\.pub$/.test(f)) f += '.pub';
    if (!f) { const l = x.fs.lister(home + '/.ssh').filter(n => /^id.*\.pub$/.test(n) && !/-cert\.pub$/.test(n)).map(n => home + '/.ssh/' + n); f = l.sort((a, b) => ((x.fs.noeud(b) || {}).d || 0) - ((x.fs.noeud(a) || {}).d || 0) || (a.includes('ed25519') ? -1 : 1))[0]; }
    const pub = f && lirePub(x.fs.lire(f)); if (!pub) { x.err(f ? `${P}: ERROR: failed to open ID file '${f.replace(/\.pub$/, '')}': No such file or directory\n` : `${P}: ERROR: No identities found\n`); return 1; }
    x.err(`${P}: INFO: Source of key(s) to be installed: "${f}"\n`);
    const cb = cible(x, r[0], o); if (!cb) return 1;
    if (!o.f) {
      x.err(`${P}: INFO: attempting to log in with the new key(s), to filter out any that are already installed\n`);
      const s0 = yield* session(x, Object.assign({}, cb, { ids: [f.replace(/\.pub$/, '')], sonde: true })); if (s0.code && !('connue' in s0)) return s0.code;
      if (s0.connue) { x.err(`\n${P}: WARNING: All keys were skipped because they already exist on the remote system.\n\t\t(if you think this is a mistake, you may want to use -f option)\n\n`); return 0; }
      x.err(`${P}: INFO: 1 key(s) remain to be installed -- if you are prompted now it is to install the new keys\n`);
    }
    if (o.n) { x.err(`=-=-=-=-=-=-=-=\nWould have added the following key(s):\n\n${lignePub(pub)}\n=-=-=-=-=-=-=-=\n`); return 0; }
    const s = yield* session(x, Object.assign({}, cb, { ids: cb.ids.filter(i => i !== f.replace(/\.pub$/, '')) })); if (!s.mux) return s.code;
    try {
      const rr = yield* ouvrir(x, s, { type: 'session' }); if (rr.refus) return 1; const v = rr.voie, cmd = 'mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys';
      s.mux.env({ t: 'req', c: v.id, type: 'exec', cmd }, `ssh-copy-id fait lancer sur le serveur : « ${cmd} ».`);
      v.envoyer(lignePub(pub) + '\n', 'La clé PUBLIQUE part vers le serveur. Elle n\'a rien de secret : elle sert seulement à vérifier vos signatures.'); v.eof();
      let code = 0; for (; ;) { const q = yield att.course(v.lire(), v.evt()); if (q.i === 0 && !(q.v && q.v.data)) break; if (q.i === 1) { if (!q.v) break; if (q.v.t === 'statut') code = q.v.code; } }
      if (code) { x.err(`${P}: ERROR: la commande a échoué sur le serveur (code ${code})\n`); return 1; }
      x.out(`\nNumber of key(s) added: 1\n\nNow try logging into the machine, with: "ssh ${cb.port !== 22 ? `-p '${cb.port}' ` : ''}'${r[0]}'"\nand check to make sure that only the key(s) you wanted were added.\n\n`);
    } finally { clore(s); }
    return 0;
  };

  /* ---------- ssh-keyscan ---------- */
  C['ssh-keyscan'] = function* (x) {
    const { o, r } = lireOpts(x.a, { val: 'ptT', multi: true }); if (!r.length) { x.err('usage: ssh-keyscan [-46cDHqv] [-f file] [-O option] [-p port] [-T timeout]\n                   [-t type] [host | addrlist namelist]\n'); return 1; }
    const types = String(o.t || 'rsa,ecdsa,ed25519').split(','), port = +(o.p || 22);
    for (const n of r) for (const t of types) { if (!TYPES[t]) { x.err(`unknown key type ${t}\n`); return 1; } const res = yield* connecter(x, { hote: n, port, user: x.sh.user, ids: [], keyscan: true, algs: TYPES[t].alg === 'ssh-rsa' ? 'rsa-sha2-512' : TYPES[t].alg }); if (!res.pub) continue; if (res.pub.t !== t) continue; x.err(`# ${n}:${port} ${res.banniere}\n`); let nm = nomKH(n, port); if (o.H) { const sel = oct('sel|' + n + x.sim.hasard(), 20); nm = `|1|${b64(sel)}|${hmac(sel, nm)}`; } x.ln(`${nm} ${res.pub.alg} ${res.pub.b64}`); }
    return 0;
  };

  /* ---------- ssh-keygen ---------- */
  C['ssh-keygen'] = function* (x) {
    const { o, r } = lireOpts(x.a, { val: 'tbfNCRFPZ', multi: true }), home = x.sh.env.HOME, kh = home + '/.ssh/known_hosts';
    if (o.A) { const f = genererHote(x.h); x.ln(f.length ? `ssh-keygen: generating new host keys: ${f.join(' ')} ` : ''); return 0; }
    if (o.R) { const fich = o.f ? x.fichier(tilde(x, o.f)) : kh, t = x.fs.lire(fich); if (t === null) { x.err(`Cannot stat ${fich}: No such file or directory\n`); return 255; } const nm = o.R.includes(':') && !o.R.startsWith('[') ? o.R : o.R, tr = chercherKH(x, fich, nm.toLowerCase()); if (!tr.length) { x.err(`Host ${o.R} not found in ${fich}\n`); return 0; } const garde = t.split('\n').filter((l, i) => !tr.some(e => e.ligne === i + 1)); x.fs.poser(fich + '.old', t); x.fs.poser(fich, garde.join('\n')); tr.forEach(e => x.ln(`# Host ${o.R} found: line ${e.ligne}`)); x.ln(`${fich} updated.\nOriginal contents retained as ${fich}.old`); return 0; }
    if (o.F) { const fich = o.f ? x.fichier(tilde(x, o.f)) : kh, tr = chercherKH(x, fich, o.F.toLowerCase()); if (!tr.length) return 1; tr.forEach(e => x.ln(`# Host ${o.F} found: line ${e.ligne} \n${e.txt}`)); return 0; }
    const lireFich = f => x.fs.lire(x.fichier(tilde(x, f)));
    if (o.l) { let f = o.f ? tilde(x, o.f) : null; if (!f) { f = yield* lireLigne(x, `Enter file in which the key is (${home}/.ssh/id_ed25519): `); f = f || home + '/.ssh/id_ed25519'; } const t = lireFich(f); if (t === null) { x.err(`${f}: No such file or directory\n`); return 255; } let L = t.split('\n').map(l => { const p = lirePub(l); return p ? [p, /^(ssh-|ecdsa-)/.test(l.trim()) ? p.com : l.trim().split(/\s+/)[0]] : null; }).filter(Boolean); if (!L.length) { const p = lirePriv(t) || lirePub(lireFich(f + '.pub')); if (p) L = [[p, (lirePub(lireFich(f + '.pub')) || {}).com || '']]; } if (!L.length) { x.err(`${f} is not a key file.\n`); return 255; } for (const [p, c] of L) { x.ln(`${p.bits} ${empreinte(p.blob)} ${c || 'no comment'} (${TYPES[p.t].court})`); if (o.v) x.ln(dessin(Object.assign({}, p))); } return 0; }
    if (o.y) { const f = tilde(x, o.f || home + '/.ssh/id_ed25519'), p = lirePriv(lireFich(f)); if (!p) { x.err(`Load key "${f}": invalid format\n`); return 255; } let k = p.chiffre ? null : p.ouvrir(''); if (p.chiffre) { const pp = yield* lireLigne(x, 'Enter passphrase: ', true); k = p.ouvrir(pp || ''); } if (!k) { x.err(`Load key "${f}": incorrect passphrase supplied to decrypt private key\n`); return 255; } x.ln(lignePub(k)); return 0; }
    if (o.p) { const f = tilde(x, o.f || home + '/.ssh/id_ed25519'), p = lirePriv(lireFich(f)); if (!p) { x.err(`Failed to load key ${f}: No such file or directory\n`); return 255; } let k = p.chiffre ? null : p.ouvrir(''); if (p.chiffre) { const pp = yield* lireLigne(x, 'Enter old passphrase: ', true); k = p.ouvrir(pp || ''); if (!k) { x.err(`Failed to load key ${f}: incorrect passphrase supplied to decrypt private key\n`); return 255; } } x.ln(`Key has comment '${k.com}'`); let n1 = o.N; if (n1 === undefined) { n1 = yield* lireLigne(x, 'Enter new passphrase (empty for no passphrase): ', true); const n2 = yield* lireLigne(x, 'Enter same passphrase again: ', true); if (n1 !== n2) { x.err('Pass phrases do not match.  Try again.\n'); return 255; } } x.fs.poser(x.fichier(f), textePriv(k, n1 || '')); x.ln('Your identification has been saved with the new passphrase.'); return 0; }
    const t = (o.t || 'ed25519').toLowerCase(); if (t === 'dsa') { x.err('unknown key type dsa\n'); return 1; } if (!TYPES[t]) { x.err(`unknown key type ${o.t}\n`); return 1; }
    const bits = t === 'rsa' ? +(o.b || 3072) : TYPES[t].bits; if (t === 'rsa' && bits < 1024) { x.err(`Invalid RSA key length: minimum is 1024 bits\n`); return 255; }
    if (!o.q) x.ln(`Generating public/private ${t} key pair.`);
    let f = o.f ? tilde(x, o.f) : null; const def = `${home}/.ssh/id_${t}`;
    if (!f) { f = yield* lireLigne(x, `Enter file in which to save the key (${def}): `); if (f === null) return 1; f = f.trim() ? tilde(x, f.trim()) : def; }
    f = x.fichier(f); const d = RX.FS.parent(f); if (!x.fs.estDossier(d)) { if (d === home + '/.ssh') { x.fs.dossiers(d); x.fs.noeud(d).m = '0700'; x.ln(`Created directory '${d}'.`); } else { x.err(`Saving key "${f}" failed: No such file or directory\n`); return 1; } }
    if (x.fs.existe(f)) { const rep = yield* lireLigne(x, `${f} already exists.\nOverwrite (y/n)? `); if (!/^y/i.test((rep || '').trim())) return 1; }
    let mdp = o.N; while (mdp === undefined) { const a = yield* lireLigne(x, `Enter passphrase for "${f}" (empty for no passphrase): `, true); if (a === null) return 1; const b = yield* lireLigne(x, 'Enter same passphrase again: ', true); if (a === b) mdp = a; else x.err('Passphrases do not match.  Try again.\n'); }
    const n = (x.fs.lire('/etc/hostname') || x.h.id).trim(), k = cle(t, `${x.h.id}|${f}|${x.sim.now}|${x.sim.hasard()}`, o.C !== undefined ? o.C : `${x.sh.user}@${n}`, bits);
    x.fs.poser(f, textePriv(k, mdp)); x.fs.poser(f + '.pub', lignePub(k) + '\n'); const nd = x.fs.noeud(f); if (nd) nd.m = '0600';
    if (!o.q) x.ln(`Your identification has been saved in ${f}\nYour public key has been saved in ${f}.pub\nThe key fingerprint is:\n${empreinte(k.blob)} ${k.com}\nThe key's randomart image is:\n${dessin(k)}`);
    return 0;
  };
  C['ssh-keygen'].paquet = 'openssh-client';

  /* ---------- sshd -t / -T ---------- */
  C.sshd = x => {
    const { o } = opts(x.a), c = lireSshd(x.h);
    if (c.err.length) { c.err.forEach(e => x.err(e + '\n')); const n = c.err.filter(e => /Bad configuration/.test(e)).length; if (n) x.err(`/etc/ssh/sshd_config: terminating, ${n} bad configuration options\n`); return 255; }
    const { r: cles } = clesHote(x.h, c); if (!Object.keys(cles).length) { x.err('sshd: no hostkeys available -- exiting.\n'); return 1; }
    if (o.T) { const v = c.v, g = (k, d) => v[k] !== undefined ? v[k] : d; const L = [...c.port.map(p => `port ${p}`), 'addressfamily any', ...c.port.flatMap(p => [`listenaddress [::]:${p}`, `listenaddress 0.0.0.0:${p}`]), `usepam ${g('usepam', 'no')}`, 'logingracetime 120', `maxauthtries ${c.max}`, 'maxsessions 10', `clientaliveinterval ${g('clientaliveinterval', '0')}`, 'clientalivecountmax 3', `permitrootlogin ${c.root === 'prohibit-password' ? 'without-password' : c.root}`, 'hostbasedauthentication no', `pubkeyauthentication ${c.cles ? 'yes' : 'no'}`, `passwordauthentication ${c.mdp ? 'yes' : 'no'}`, `kbdinteractiveauthentication ${g('kbdinteractiveauthentication', 'yes')}`, `printmotd ${g('printmotd', 'yes')}`, `x11forwarding ${g('x11forwarding', 'no')}`, 'strictmodes yes', `permitemptypasswords ${c.vides ? 'yes' : 'no'}`, 'gatewayports no', `allowtcpforwarding ${g('allowtcpforwarding', 'yes').toLowerCase()}`, `allowagentforwarding ${g('allowagentforwarding', 'yes')}`, 'kexalgorithms mlkem768x25519-sha256,sntrup761x25519-sha512,sntrup761x25519-sha512@openssh.com,curve25519-sha256,curve25519-sha256@libssh.org,ecdh-sha2-nistp256,ecdh-sha2-nistp384,ecdh-sha2-nistp521,diffie-hellman-group-exchange-sha256,diffie-hellman-group16-sha512,diffie-hellman-group18-sha512,diffie-hellman-group14-sha256', 'ciphers chacha20-poly1305@openssh.com,aes128-gcm@openssh.com,aes256-gcm@openssh.com,aes128-ctr,aes192-ctr,aes256-ctr', 'loglevel INFO', `authorizedkeysfile ${c.fichiersCles.join(' ')}`, ...(c.v.hostkey || ['rsa', 'ecdsa', 'ed25519'].map(FICH_HOTE)).map(f => `hostkey ${f}`), ...(c.permis ? [`allowusers ${c.permis.join(' ')}`] : []), ...(c.v.denyusers ? [`denyusers ${c.refuses.join(' ')}`] : []), ...(c.v.subsystem || []).map(s => `subsystem ${s.replace(/\s+/g, ' ')}`), 'maxstartups 10:30:100', 'permittunnel no', 'permitopen any']; L.forEach(l => x.ln(l)); }
    return 0;
  };
  C.sshd.paquet = 'ssh';

  /* ---------- comptes : passwd, useradd, adduser ---------- */
  const changerMdp = (h, u, mdp) => { const n = (h.fs.lire('/etc/hostname') || '').trim(), L = (h.fs.lire('/etc/shadow') || '').split('\n'); let vu = false; const o = L.map(l => { const p = l.split(':'); if (p[0] !== u) return l; vu = true; p[1] = RX.hacheMdp(mdp, u + n + '|' + h.sim.now); return p.join(':'); }); if (!vu) o.splice(o.length - (o[o.length - 1] === '' ? 1 : 0), 0, `${u}:${RX.hacheMdp(mdp, u + n)}:20465:0:99999:7:::`); h.fs.ecrire('/etc/shadow', o.join('\n')); };
  /* RX.verifMdp refait le sel à partir de la ligne de /etc/shadow : un nouveau sel ne la gêne pas. */
  const nouveauMdp = function* (x, u) {
    const a = yield* lireLigne(x, 'New password: ', true); if (a === null) return 1; const b = yield* lireLigne(x, 'Retype new password: ', true);
    if (a !== b) { x.err('Sorry, passwords do not match.\npasswd: Authentication token manipulation error\npasswd: password unchanged\n'); return 10; }
    if (!a) { x.err('No password has been supplied.\npasswd: Authentication token manipulation error\npasswd: password unchanged\n'); return 10; }
    changerMdp(x.h, u, a); x.ln('passwd: password updated successfully'); return 0;
  };
  C.passwd = function* (x) {
    const r = opts(x.a).r, moi = x.sh.user, u = r[0] || moi; if (!compte(x.h, u)) { x.err(`passwd: user '${u}' does not exist\n`); return 1; }
    if (moi !== 'root' && u !== moi) { x.err(`passwd: You may not view or modify password information for ${u}.\n`); return 1; }
    if (moi !== 'root') { x.ln(`Changing password for ${u}.`); const c = yield* lireLigne(x, 'Current password: ', true); if (c === null || !RX.verifMdp(x.h, u, c)) { x.err('passwd: Authentication token manipulation error\npasswd: password unchanged\n'); return 10; } }
    return yield* nouveauMdp(x, u);
  };
  const creerCompte = (x, u, o) => { const L = (x.fs.lire('/etc/passwd') || '').split('\n').filter(Boolean), uid = Math.max(999, ...L.map(l => +l.split(':')[2]).filter(n => n >= 1000 && n < 60000)) + 1; x.fs.ajouter('/etc/passwd', `${u}:x:${uid}:${uid}:${o.gecos || ''}:/home/${u}:${o.shell || '/bin/sh'}\n`); x.fs.ajouter('/etc/shadow', `${u}:!:20465:0:99999:7:::\n`); if (o.home) x.fs.dossiers('/home/' + u); return uid; };
  C.useradd = x => {
    const { o, r } = opts(x.a, 'sGcd'), u = r[0]; if (!u) { x.err('Usage: useradd [options] LOGIN\n\nOptions:\n  -m, --create-home             create the user\'s home directory\n  -s, --shell SHELL             login shell of the new account\n  -G, --groups GROUPS           list of supplementary groups of the new account\n'); return 2; }
    if (x.sh.user !== 'root') { x.err('useradd: Permission denied.\nuseradd: cannot lock /etc/passwd; try again later.\n'); return 1; }
    if (compte(x.h, u)) { x.err(`useradd: user '${u}' already exists\n`); return 9; } creerCompte(x, u, { shell: o.s, home: o.m || o['create-home'], gecos: o.c }); return 0;
  };
  C.adduser = function* (x) {
    const r = opts(x.a).r, u = r[0]; if (!u) { x.err('adduser: Only one or two names allowed.\n'); return 1; }
    if (x.sh.user !== 'root') { x.err('fatal: Only root may add a user or group to the system.\n'); return 1; }
    if (compte(x.h, u)) { x.err(`fatal: The user \`${u}' already exists.\n`); return 1; }
    const uid = creerCompte(x, u, { shell: '/bin/bash', home: true, gecos: ',,,' });
    x.ln(`info: Adding user \`${u}' ...\ninfo: Selecting UID/GID from range 1000 to 59999 ...\ninfo: Adding new group \`${u}' (${uid}) ...\ninfo: Adding new user \`${u}' (${uid}) with group \`${u} (${uid})' ...\ninfo: Creating home directory \`/home/${u}' ...\ninfo: Copying files from \`/etc/skel' ...`);
    for (let i = 0; i < 3; i++) { const c = yield* nouveauMdp(x, u); if (!c) break; if (i < 2) { const rep = yield* lireLigne(x, 'Try again? [y/N] '); if (!/^y/i.test((rep || '').trim())) break; } }
    x.ln(`Changing the user information for ${u}\nEnter the new value, or press ENTER for the default`); for (const q of ['Full Name', 'Room Number', 'Work Phone', 'Home Phone', 'Other']) { const l = yield* lireLigne(x, `\t${q} []: `); if (l === null) break; if (q === 'Full Name' && l.trim()) { const P = (x.fs.lire('/etc/passwd') || '').split('\n').map(z => z.startsWith(u + ':') ? z.replace(/:,,,:/, `:${l.trim()},,,:`) : z); x.fs.ecrire('/etc/passwd', P.join('\n')); } }
    yield* lireLigne(x, 'Is the information correct? [Y/n] '); x.ln(`info: Adding new user \`${u}' to supplemental / extra groups \`users' ...\ninfo: Adding user \`${u}' to group \`users' ...`); return 0;
  };
  C.id = x => { const u = opts(x.a).r[0] || x.sh.user, c = compte(x.h, u); if (!c) { x.err(`id: '${u}': no such user\n`); return 1; } x.ln(c.uid === 0 ? 'uid=0(root) gid=0(root) groups=0(root)' : `uid=${c.uid}(${u}) gid=${c.gid}(${u}) groups=${c.gid}(${u}),100(users)`); return 0; };
  C.uname = x => { const o = opts(x.a).o, n = (x.fs.lire('/etc/hostname') || '').trim(); x.ln(o.a ? `Linux ${n} ${NOYAU} ${NOYAU_V} x86_64 GNU/Linux` : o.r ? NOYAU : o.n ? n : 'Linux'); return 0; };
  for (const k of ['ssh', 'scp', 'ssh-keygen', 'ssh-keyscan', 'ssh-copy-id']) { RX.cmdWin[k] = C[k]; }

  /* Une connexion gardée ouverte, pour lancer plusieurs commandes (ce que fait Ansible avec ControlPersist).
     so : options -o en minuscules. Les messages d'erreur de ssh sont rendus dans err, comme ssh les écrirait. */
  const ouvrirSession = function* (x, dest, so = {}) {
    const msgs = [], x2 = Object.assign({}, x, { err: s => msgs.push(s), out: s => msgs.push(s), ln: s => msgs.push(s + '\n') }), o = { so: Object.assign({ batchmode: 'yes' }, so), L: [] };
    const cb = cible(x2, dest, o); if (!cb) return { code: 255, err: `ssh: Could not resolve hostname ${dest}: Name or service not known` };
    const s = yield* session(x2, cb); if (!s.mux) return { code: s.code, err: msgs.join('').trim().split('\n').filter(l => !/^Warning: Permanently added/.test(l)).join('\n') };
    return { s, cb, fermer: () => clore(s), exec: function* (cmd, stdin, dit) {
      const rr = yield* ouvrir(x2, s, { type: 'session' }); if (rr.refus) return { code: 255, err: rr.refus, out: '' }; const v = rr.voie;
      s.mux.env({ t: 'req', c: v.id, type: 'exec', cmd }, `${x.h.nom} demande l'exécution d'une commande : « ${cmd.length > 60 ? cmd.slice(0, 57) + '…' : cmd} ».`);
      if (stdin) v.envoyer(stdin, dit || 'Les données de la commande partent dans le tunnel, chiffrées.'); v.eof();
      let out = '', code = 0, fini = false;
      for (; ;) { const q = yield att.course(v.lire(), v.evt()); if (q.i === 0) { if (q.v.data) out += U.text(q.v.data); else break; } else { if (!q.v) break; if (q.v.t === 'statut') { code = q.v.code; fini = true; } } }
      for (let i = 0; i < 3 && !fini; i++) { const q = yield att.max(x.sim, 5, v.evt()); if (q && q.t === 'statut') { code = q.code; break; } if (!q) break; }
      return { code, out };
    } };
  };
  RX.ssh = { ouvrirSession, cle, lignePub, lirePub, lirePriv, textePriv, empreinte, dessin, lireSshd, genererHote, chercherKH, TYPES };
})();

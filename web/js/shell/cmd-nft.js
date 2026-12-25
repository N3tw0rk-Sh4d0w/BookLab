/* La commande nft (nftables 1.1, celle de Debian 13) et le service nftables, qui charge /etc/nftables.conf au démarrage.
   Le langage, les messages d'erreur et l'affichage de nft list sont ceux du vrai programme. Le moteur est dans net/nft.js. */
(function () {
  'use strict';
  const RX = globalThis.RX, C = RX.cmd, S = RX.SERVICES, N = RX.nft;
  const CONF = '#!/usr/sbin/nft -f\n\nflush ruleset\n\ntable inet filter {\n\tchain input {\n\t\ttype filter hook input priority filter;\n\t}\n\tchain forward {\n\t\ttype filter hook forward priority filter;\n\t}\n\tchain output {\n\t\ttype filter hook output priority filter;\n\t}\n}\n';
  RX.PAQUETS.nftables = h => { if (!h.fs.existe('/etc/nftables.conf')) h.fs.poser('/etc/nftables.conf', CONF); h.fs.dossiers('/etc/nftables.d'); };

  /* « flush ruleset » efface aussi ce qu'iptables (iptables-nft) a écrit */
  const viderIpt = (h, fam) => { for (const [f, P] of [['ip', h.pare], ['ip6', h.pare6]]) { if (fam !== true && fam !== f && fam !== 'inet') continue; for (const t in P) for (const c of Object.keys(P[t])) { if (P[t][c].pol === null) delete P[t][c]; else { P[t][c].regles = []; P[t][c].pol = 'ACCEPT'; } } } };
  /* Message d'erreur à la façon de nft : le texte, la ligne fautive, et des ^^^ sous le mot en cause */
  const erreur = (src, e, fichier) => { const t = e.tok, debut = t ? src.lastIndexOf('\n', t.p - 1) + 1 : 0, fin = src.indexOf('\n', debut), ligne = src.slice(debut, fin < 0 ? undefined : fin), col = t ? t.p - debut : 0, larg = t ? Math.max(1, Math.min(t.f, fin < 0 ? src.length : fin) - t.p) : 1, n = src.slice(0, debut).split('\n').length;
    const blanc = ligne.slice(0, col).replace(/[^\t]/g, ' '); return `${fichier ? `${fichier}:${n}:${col + 1}-${col + larg}: ` : ''}Error: ${e.message.replace(/^Error: /, '')}\n${ligne}\n${blanc}${'^'.repeat(larg)}\n`; };
  /* Charge un texte (ligne de commande ou fichier), d'un bloc : tout passe, ou rien ne change */
  const charger = (h, src, o = {}) => { const m = N.cloner(N.modele(h)); let out; try { const ops = N.analyser(src, {}); out = N.appliquer(m, ops, { a: o.a, s: o.s, lire: f => h.fs.lire(f), extra: N.depuisIptables(h) }); } catch (e) { if (!(e instanceof N.Err)) throw e; return { err: erreur(src, e, o.fichier) }; }
    if (!o.verifier) { const vide = m.videIpt; delete m.videIpt; /* les compteurs et les limites continuent là où ils en étaient */ h.nft = m; if (vide) viderIpt(h, vide); } return { out }; };
  RX.nftCharger = charger;

  C.nft = x => {
    const a = x.a.slice(1), o = {}; let f = null; const reste = [];
    for (let i = 0; i < a.length; i++) { const w = a[i];
      if (w === '-f' || w === '--file') { f = a[++i]; continue; } if (w === '-a' || w === '--handle') { o.a = true; continue; } if (w === '-c' || w === '--check') { o.verifier = true; continue; } if (w === '-s' || w === '--stateless') { o.s = true; continue; } if (w === '-n' || w === '--numeric' || w === '-nn' || w === '-y') continue;
      if (w === '-v' || w === '--version') { x.ln('nftables v1.1.3 (Commodore Bullwinkle #4)'); return 0; } if (w === '-j' || w === '--json') { x.err('Error: le laboratoire ne connaît pas encore la sortie JSON : essayez sans -j\n'); return 1; }
      if (w === '-h' || w === '--help') { x.ln('Usage: nft [ options ] [ cmds... ]\n\nOptions (general):\n  -h, --help                      Show this help\n  -v, --version                   Show version information\n  -c, --check                     Check commands validity without actually applying the changes.\n  -f, --file <filename>           Read input from <filename>\n\nOptions (ruleset list formatting):\n  -a, --handle                    Output rule handle.\n  -s, --stateless                 Omit stateful information of ruleset.'); return 0; }
      if (/^-[a-z]{2,}$/.test(w)) { for (const k of w.slice(1)) { if (k === 'a') o.a = true; else if (k === 'c') o.verifier = true; else if (k === 's') o.s = true; else if (k === 'f') f = a[++i]; } continue; }
      reste.push(w); }
    let src;
    if (f) { src = x.fs.lire(x.fichier(f)); if (src === null) { x.err(`Error: Could not process rule: No such file or directory\n  ${f}\n`); return 1; } }
    else { if (!reste.length) { x.err('Error: no command specified\n'); return 1; } src = reste.map(w => /\s/.test(w) && !/[{};]/.test(w) ? `"${w}"` : w).join(' '); }
    const r = charger(x.h, src, Object.assign(o, { fichier: f }));
    if (r.err) { x.err(r.err); return 1; }
    for (const l of r.out) x.ln(l); return 0;
  };

  S.nftables = { desc: 'nftables', exe: '/usr/sbin/nft -f /etc/nftables.conf', user: 'root', oneshot: true,
    demarrer(h, srv) { const t = h.fs.lire('/etc/nftables.conf'); if (t === null) return '/usr/sbin/nft: Error: Could not process rule: No such file or directory\n  /etc/nftables.conf'; const r = charger(h, t, { fichier: '/etc/nftables.conf' }); if (r.err) return r.err.trimEnd(); srv.aFermer.push(() => { h.nft = { tables: [], h: 1 }; }); return null; },
    recharger(h) { const t = h.fs.lire('/etc/nftables.conf') || ''; const r = charger(h, t, { fichier: '/etc/nftables.conf' }); return r.err ? r.err.trimEnd() : null; } };
})();

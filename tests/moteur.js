#!/usr/bin/gjs
/* Tests du moteur. Lancer : gjs tests/moteur.js */
const GLib = imports.gi.GLib, System = imports.system;
const R = GLib.path_get_dirname(GLib.path_get_dirname(GLib.canonicalize_filename(System.programInvocationName, null)));
const lire = globalThis.lire = p => new TextDecoder().decode(GLib.file_get_contents(R + '/' + p)[1]);
for (const f of ['net/util', 'net/codec', 'net/sim', 'net/secu', 'net/kernel','net/netns', 'net/nft', 'net/wg', 'net/flux', 'net/tcp', 'net/dnssec', 'net/pki', 'net/services', 'net/quic', 'net/cloud', 'net/ospf', 'shell/fs', 'shell/shell', 'shell/cmd-base', 'shell/cmd-net', 'shell/cmd-tls', 'shell/cmd-ssh', 'shell/cmd-mail', 'shell/cmd-nft', 'shell/cmd-wg', 'shell/cmd-mesure', 'shell/cmd-win', 'shell/cmd-secu','shell/cmd-ns','shell/cmd-docker', 'shell/cmd-cloud', 'shell/cmd-mobile', 'shell/cmd-auto', 'shell/python', 'shell/python-eval', 'shell/python-mod', 'shell/cmd-ps', 'shell/cmd-plus', 'shell/cmd-frr', 'shell/aide', 'labo/topos', 'labo/tp', 'labo/lignes', 'labo/pourquoi', 'labo/chemins', 'labo/voyage', 'labo/labo']) { const p = 'web/js/' + f + '.js'; if (GLib.file_test(R + '/' + p, GLib.FileTest.EXISTS)) (0, eval)(lire(p) + '\n//# sourceURL=' + p); }
RX.debug = true; const voir = globalThis.voir = ARGV.includes('-v'), seul = ARGV.find(a => a[0] !== '-'); let ok = 0, ko = 0;
globalThis.test = (nom, fn) => { if (seul && !nom.includes(seul)) return; try { fn(); ok++; } catch (e) { ko++; print(`ÉCHEC ${nom}\n   ${e.message}\n   ${(e.stack || '').split('\n').slice(0, 4).join('\n   ')}`); } };
globalThis.vrai = (c, m) => { if (!c) throw new Error(m || 'faux'); }; globalThis.dans = (t, ...m) => { for (const x of m) if (!(x instanceof RegExp ? x.test(t) : t.includes(x))) throw new Error(`attendu : ${x}\n--- obtenu ---\n${t}`); }; globalThis.pasdans = (t, m) => { if (t.includes(m)) throw new Error(`inattendu : ${m}\n--- obtenu ---\n${t}`); };
globalThis.ex = (s, n, l, o) => { const t = RX.executer(s, n, l, o); if (voir) print(`\n[${n}] ${l}\n${t}`); return t; };
for (const f of ['cas-reseau.js', 'cas-services.js', 'cas-tp.js', 'cas-python.js', 'cas-qr.js', 'cas-pourquoi.js', 'cas-lignes.js', 'cas-contenu.js', 'cas-suivi.js', 'cas-voyage.js']) if (GLib.file_test(R + '/tests/' + f, GLib.FileTest.EXISTS)) (0, eval)(lire('tests/' + f));
print(`${ok} réussis, ${ko} en échec`); System.exit(ko ? 1 : 0);

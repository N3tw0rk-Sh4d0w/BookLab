#!/usr/bin/gjs
/* Vérifie que chaque fichier JS d'un dossier se lit (syntaxe), sans l'exécuter. Lancer : gjs tests/syntaxe.js DOSSIER fichier.js… */
const GLib = imports.gi.GLib, System = imports.system; let ko = 0;
for (const f of ARGV.slice(1)) { try { new Function(new TextDecoder().decode(GLib.file_get_contents(ARGV[0] + '/' + f)[1])); } catch (e) { ko++; print(`${f} : ${e.message}`); } }
System.exit(ko ? 1 : 0);

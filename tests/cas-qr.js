/* Le générateur de QR codes (livre/qr.js), comparé à segno 1.6.6, bibliothèque Python de référence.
   segno ajoute un octet nul inutile après la marque de fin quand les données tombent juste sur un octet ; pour la comparaison,
   ce bourrage a été ramené à celui de la norme (ISO/IEC 18004, 7.4.10). Empreinte SHA-256 de la matrice, ligne par ligne. */
(0, eval)(lire('web/js/livre/qr.js'));
const GLibQR = imports.gi.GLib, empreinte = M => GLibQR.compute_checksum_for_string(GLibQR.ChecksumType.SHA256, M.map(l => l.map(x => x ? 1 : 0).join('')).join(''), -1);
[['BookLab', 3, 1, '2ed2d1a78205ee57ea33061914e21f9f1db1e0a001eebb0c1e8288396ce783f0'],
 ['https://n3tw0rk-sh4d0w.github.io/BookLab/#/reprise/z' + 'q'.repeat(180), 5, 11, '9c8586d50f1d4bb64a3b6f2361bdfba6a7cbf3196794b474af15d3fd488fc64c'],
 ['x'.repeat(1200), 6, 29, 'c0cc47a5215741b578f5b02ce19da3c5b73c183fcd17f7ab14cebd9d3a45e97d']].forEach(([s, m, v, h]) =>
  test(`QR code : ${s.length} caractères, version ${v}, masque ${m}, identique à segno`, () => { const q = RX.qr(s, m); vrai(q.version === v, `version ${q.version} au lieu de ${v}`); vrai(empreinte(q.modules) === h, 'matrice différente'); }));
test('QR code : masque choisi seul, dessin SVG avec sa marge', () => { const q = RX.qr('BookLab — Réseaux TCP/IP'); vrai(q.masque >= 0 && q.masque < 8); const s = RX.qrSVG('BookLab'); dans(s, 'viewBox="0 0 29 29"', '<path d="M'); });
test('QR code : trop de données refusées proprement', () => { let e = null; try { RX.qr('y'.repeat(3000)); } catch (x) { e = x; } vrai(e && /trop de données/.test(e.message)); });

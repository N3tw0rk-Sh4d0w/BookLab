/* RX.qr : un générateur de QR codes (norme ISO/IEC 18004), sans bibliothèque. Mode octets, correction d'erreur M,
   version choisie automatiquement (1 à 40), masque choisi par les pénalités de la norme.
   Sert à passer sa progression d'un appareil à l'autre : le QR code contient une adresse que l'appareil photo ouvre. */
(function () {
  'use strict';
  const RX = globalThis.RX = globalThis.RX || {};
  /* Niveau M : octets de correction par bloc, et nombre de blocs, pour les versions 1 à 40 (indice 0 inutilisé). */
  const ECC = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
  const BLOCS = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
  const FORMAT_M = 0;

  const modulesBruts = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; } return r; };
  const octetsDonnees = v => Math.floor(modulesBruts(v) / 8) - ECC[v] * BLOCS[v];

  /* Reed-Solomon sur GF(256), polynôme 0x11D. */
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 0xFF; };
  const diviseur = deg => { const r = new Array(deg).fill(0); r[deg - 1] = 1; let racine = 1; for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = mul(r[j], racine); if (j + 1 < deg) r[j] ^= r[j + 1]; } racine = mul(racine, 2); } return r; };
  const reste = (data, div) => { const r = new Array(div.length).fill(0); for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); } return r; };

  function coder(octets) {
    let v = 1; const longueur = v => 4 + (v <= 9 ? 8 : 16) + octets.length * 8;
    while (v <= 40 && longueur(v) > octetsDonnees(v) * 8) v++;
    if (v > 40) throw new Error('trop de données pour un QR code');
    /* Les bits : mode octets (0100), longueur, données, fin, bourrage. */
    const bits = []; const pousser = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    pousser(4, 4); pousser(octets.length, v <= 9 ? 8 : 16); for (const o of octets) pousser(o, 8);
    const cap = octetsDonnees(v) * 8; pousser(0, Math.min(4, cap - bits.length)); pousser(0, (8 - bits.length % 8) % 8);
    for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) pousser(p, 8);
    const donnees = []; for (let i = 0; i < bits.length; i += 8) donnees.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0));
    /* Découpage en blocs, correction, entrelacement. */
    const nb = BLOCS[v], le = ECC[v], brut = Math.floor(modulesBruts(v) / 8), courts = nb - brut % nb, lc = Math.floor(brut / nb), div = diviseur(le), B = [];
    for (let i = 0, k = 0; i < nb; i++) { const d = donnees.slice(k, k + lc - le + (i < courts ? 0 : 1)); k += d.length; const e = reste(d, div); if (i < courts) d.push(0); B.push(d.concat(e)); }
    const flux = []; for (let i = 0; i < B[0].length; i++) B.forEach((b, j) => { if (i !== lc - le || j >= courts) flux.push(b[i]); });
    return { v, flux };
  }

  function matrice(v, flux, force) {
    const n = v * 4 + 17, M = Array.from({ length: n }, () => new Array(n).fill(false)), F = Array.from({ length: n }, () => new Array(n).fill(false));
    const fixe = (x, y, s) => { M[y][x] = s; F[y][x] = true; };
    for (let i = 0; i < n; i++) { fixe(6, i, i % 2 === 0); fixe(i, 6, i % 2 === 0); }
    const reperes = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if (x >= 0 && x < n && y >= 0 && y < n) fixe(x, y, d !== 2 && d !== 4); } };
    reperes(3, 3); reperes(n - 4, 3); reperes(3, n - 4);
    if (v > 1) {
      const na = Math.floor(v / 7) + 2, pas = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2, pos = [6];
      for (let p = n - 7; pos.length < na; p -= pas) pos.splice(1, 0, p);
      pos.forEach((a, i) => pos.forEach((b, j) => { if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) fixe(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    }
    const format = masque => { const d = FORMAT_M << 3 | masque; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((d << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) fixe(8, i, bit(i)); fixe(8, 7, bit(6)); fixe(8, 8, bit(7)); fixe(7, 8, bit(8)); for (let i = 9; i < 15; i++) fixe(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) fixe(n - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) fixe(8, n - 15 + i, bit(i)); fixe(8, n - 8, true); };
    format(0);
    if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25); const b = v << 12 | r; for (let i = 0; i < 18; i++) { const s = ((b >>> i) & 1) === 1, a = n - 11 + i % 3, c = Math.floor(i / 3); fixe(a, c, s); fixe(c, a, s); } }
    /* Les données, en zigzag de deux colonnes, de droite à gauche. */
    let i = 0; for (let d = n - 1; d >= 1; d -= 2) { if (d === 6) d = 5; for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) { const x = d - j, haut = ((d + 1) & 2) === 0, y = haut ? n - 1 - k : k; if (!F[y][x] && i < flux.length * 8) { M[y][x] = ((flux[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; } } }
    const MASQUES = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0, (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0];
    const appliquer = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && MASQUES[m](x, y)) M[y][x] = !M[y][x]; };
    let meilleur = 0, min = Infinity;
    for (let m = 0; m < 8; m++) { if (force !== undefined && m !== force) continue; appliquer(m); format(m); const p = penalite(M, n); if (p < min) { min = p; meilleur = m; } appliquer(m); }
    appliquer(meilleur); format(meilleur);
    return { M, masque: meilleur };
  }

  /* Les quatre pénalités de la norme : longues suites, carrés 2×2, motifs qui ressemblent aux repères, équilibre clair/foncé. */
  function penalite(M, n) {
    let p = 0; const ligne = get => { let r = 0, c = null, l = 0; const motif = []; for (let i = 0; i < n; i++) { const s = get(i); if (s === c) l++; else { if (l >= 5) r += l - 2; c = s; l = 1; } motif.push(s ? 1 : 0); } if (l >= 5) r += l - 2;
      const t = motif.join(''), A = '10111010000', B = '00001011101'; for (let i = 0; i + 11 <= n; i++) { const s = t.substr(i, 11); if (s === A || s === B) r += 40; } return r; };
    for (let y = 0; y < n; y++) p += ligne(x => M[y][x]); for (let x = 0; x < n; x++) p += ligne(y => M[y][x]);
    let fonces = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (M[y][x]) fonces++; if (x < n - 1 && y < n - 1) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3; } }
    return p + Math.floor(Math.abs(fonces * 20 - n * n * 10) / (n * n)) * 10;
  }

  RX.qr = (texte, force) => { const o = Array.from(new TextEncoder().encode(texte)), { v, flux } = coder(o), { M, masque } = matrice(v, flux, force); return { version: v, masque, modules: M }; };
  /* Le dessin, en SVG : un chemin par ligne de modules foncés, avec la marge blanche de quatre modules. */
  RX.qrSVG = (texte, titre) => { const { modules: M } = RX.qr(texte), n = M.length, t = n + 8; let d = '';
    M.forEach((r, y) => r.forEach((s, x) => { if (s) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" shape-rendering="crispEdges" role="img" aria-label="${titre || 'QR code'}"><rect width="${t}" height="${t}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`; };
})();

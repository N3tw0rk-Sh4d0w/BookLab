/* « Pourquoi cette ligne ? » : les lignes de ping et traceroute portent leurs données, et l'explication tombe juste. */
(function () {
  const lignes = (s, n, cmd) => { const L = []; ex(s, n, cmd, { ex: L }); return L; };
  const phrases = (ex, s) => { const x = RX.pourquoi.analyser(ex, s); return x.M.map(m => m[2]).concat(x.plus).join(' | '); };
  test('Pourquoi : ping à travers deux routeurs, le TTL et le chemin sont expliqués', () => {
    const s = RX.construire('quatre', {}), L = lignes(s, 'a', 'ping -c 2 10.0.1.2'), k = L.map(l => l[1].k);
    dans(k.join(' '), 'ping-tete', 'ping-rep', 'ping-bilan', 'ping-rtt');
    const [t, r] = L.find(l => l[1].k === 'ping-rep'); vrai(/ttl=(\d+)/.test(t), t); const ttl = +/ttl=(\d+)/.exec(t)[1], p = phrases(r, s);
    dans(p, `TTL de 64`, `64 − ${64 - ttl} = ${ttl}`, 'Le chemin : à l\'aller Kodjo →', 'question n° 1'); vrai(r.jq && r.jid && r.t1 > r.t0, 'horaires et trajets');
    dans(phrases(L[0][1], s), '84 octets'); dans(phrases(L.find(l => l[1].k === 'ping-bilan')[1], s), '2 questions envoyées', 'Aucune perte');
  });
  test('Pourquoi : le premier ping explique l\'attente ARP', () => {
    const s = RX.construire('deux', {}), L = lignes(s, 'koffi', 'ping -c 2 192.168.0.2'), R = L.filter(l => l[1].k === 'ping-rep');
    dans(phrases(R[0][1], s), 'ARP', 'Aucun routeur'); pasdans(phrases(R[1][1], s), 'demander une adresse MAC');
  });
  test('Pourquoi : erreurs de ping (hôte injoignable, pas de route)', () => {
    const s = RX.construire('deux', {}); let L = lignes(s, 'koffi', 'ping -c 1 192.168.0.9'); const e = L.find(l => l[1].k === 'ping-err');
    vrai(e, 'ligne From … Destination Host Unreachable'); dans(phrases(e[1], s), 'C\'est votre propre machine qui vous prévient', 'ARP');
    L = lignes(s, 'koffi', 'ping -c 1 8.8.8.8'); vrai(L.some(l => l[1].k === 'enetunreach'), 'Network is unreachable'); dans(phrases(L.find(l => l[1].k === 'enetunreach')[1], s), 'ip route');
  });
  test('Pourquoi : traceroute, chaque étape nomme son routeur', () => {
    const s = RX.construire('quatre', {}), L = lignes(s, 'a', 'traceroute -n 10.0.1.2'), T = L.filter(l => l[1].k === 'trace');
    vrai(T.length >= 2, 'au moins deux étapes'); dans(phrases(T[0][1], s), 'premier routeur', 'Time exceeded'); dans(phrases(T[T.length - 1][1], s), 'la destination elle-même');
  });
})();

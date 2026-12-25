/* mmcli, le client de ModemManager : ce que le modem 4G/5G d'un portable dit de lui-même.
   Les valeurs viennent de la description de la machine (def.modem, voir T.acces dans labo/topos.js). */
(() => {
  const RX = globalThis.RX, C = RX.cmd, U = RX.util;
  /* les blocs de mmcli : un titre à gauche, des « clé: valeur » alignés à droite d'une barre */
  const blocs = (x, B) => {
    const g = Math.max(...B.map(b => b[0].length)), k = Math.max(...B.flatMap(b => b[1].map(l => l[0].length))), trait = '  ' + '-'.repeat(g + k + 8);
    for (const [t, L] of B) { x.ln(trait); L.forEach(([c, v], i) => x.ln(`  ${U.pad(i ? '' : t, g)} | ${' '.repeat(k - c.length)}${c}${c ? ':' : ' '} ${v}`)); }
  };
  C.mmcli = x => {
    const a = x.a.slice(1), M = x.h.def && x.h.def.modem, base = '/org/freedesktop/ModemManager1';
    if (!M) { if (a[0] === '-L' || a[0] === '--list-modems') { x.ln('No modems were found'); return 0; } x.err('error: couldn\'t find modem\n'); return 1; }
    if (!a.length || a[0] === '-h' || a[0] === '--help') { x.ln('Usage:\n  mmcli [OPTION…] - Control and monitor the ModemManager\n\n  -L, --list-modems      la liste des modems\n  -m, --modem=0          un modem (ajoutez --signal-get pour la qualité radio)\n  -b, --bearer=0         la connexion de données (le « bearer ») et son adresse'); return 0; }
    if (a[0] === '-L' || a[0] === '--list-modems') { x.ln(`    ${base}/Modem/0 [${M.fabricant}] ${M.modele}`); return 0; }
    const val = (o, l) => { const i = a.findIndex(w => w === o || w === l || w.startsWith(l + '=')); return i < 0 ? null : a[i].includes('=') ? a[i].split('=')[1] : a[i + 1]; };
    const m = val('-m', '--modem'), b = val('-b', '--bearer');
    if (b !== null) { if (!/^(0|any|\/org\/freedesktop\/ModemManager1\/Bearer\/0)$/.test(b)) { x.err(`error: couldn't find bearer at '${base}/Bearer/${b}'\n`); return 1; }
      blocs(x, [['General', [['path', `${base}/Bearer/0`], ['type', 'default']]], ['Status', [['connected', 'yes'], ['suspended', 'no'], ['multiplexed', 'yes'], ['interface', 'wwan0'], ['ip timeout', '20']]], ['Properties', [['apn', M.apn], ['roaming', 'allowed'], ['ip type', 'ipv4v6']]], ['IPv4 configuration', [['method', 'static'], ['address', M.ip], ['prefix', String(M.p)], ['gateway', M.gw], ['dns', M.dns], ['mtu', '1500']]], ['Statistics', [['duration', String(1834 + Math.round(x.sim.now / 1000))], ['bytes rx', String(48213977 + x.h.ifs.get('wwan0').rxo)], ['bytes tx', String(3120554 + x.h.ifs.get('wwan0').txo)], ['attempts', '1'], ['total-duration', String(1834 + Math.round(x.sim.now / 1000))]]]]); return 0; }
    if (m === null) { x.err('error: no actions specified\n'); return 1; }
    if (!/^(0|any|\/org\/freedesktop\/ModemManager1\/Modem\/0)$/.test(m)) { x.err(`error: couldn't find modem at '${base}/Modem/${m}'\n`); return 1; }
    if (a.includes('--signal-get')) { blocs(x, [['Refresh', [['rate', '5 seconds']]], ['5G', [['rsrp', `${M.nr.rsrp.toFixed(2)} dBm`], ['rsrq', `${M.nr.rsrq.toFixed(2)} dB`], ['s/n', `${M.nr.snr.toFixed(2)} dB`]]], ['LTE', [['rssi', `${M.lte.rssi.toFixed(2)} dBm`], ['rsrq', `${M.lte.rsrq.toFixed(2)} dB`], ['rsrp', `${M.lte.rsrp.toFixed(2)} dBm`], ['s/n', `${M.lte.snr.toFixed(2)} dB`]]]]); return 0; }
    blocs(x, [['General', [['path', `${base}/Modem/0`], ['device id', '7f6c3e2a9b1d4c8e0a5f6b7c8d9e0f1a2b3c4d5e']]], ['Hardware', [['manufacturer', M.fabricant], ['model', M.modele], ['firmware revision', 'RM520NGLAAR03A03M4G'], ['supported', 'gsm-umts, lte, 5gnr'], ['current', 'gsm-umts, lte, 5gnr'], ['equipment id', M.imei]]], ['System', [['device', '/sys/devices/pci0000:00/0000:00:1c.0/0000:03:00.0'], ['drivers', 'mhi-pci-generic'], ['plugin', 'quectel'], ['primary port', 'wwan0mbim0'], ['ports', 'wwan0 (net), wwan0mbim0 (mbim)']]], ['Status', [['state', 'connected'], ['power state', 'on'], ['access tech', M.tech], ['signal quality', `${M.signal}% (recent)`]]], ['Modes', [['supported', 'allowed: 3g, 4g, 5g; preferred: none'], ['current', 'allowed: 4g, 5g; preferred: 5g']]], ['3GPP', [['imei', M.imei], ['operator id', M.mccmnc], ['operator name', M.operateur], ['registration', 'home'], ['packet service state', 'attached']]], ['SIM', [['primary sim path', `${base}/SIM/0`], ['sim slot paths', `slot 1: ${base}/SIM/0 (active)`], ['', 'slot 2: none']]], ['Bearer', [['paths', `${base}/Bearer/0`]]]]);
    return 0;
  };
  C.mmcli.paquet = 'modemmanager'; RX.PAQUETS = RX.PAQUETS || {}; RX.PAQUETS.modemmanager = () => { };
})();

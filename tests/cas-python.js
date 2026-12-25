/* Le petit Python du simulateur (shell/python*.js), comparé au vrai : chaque cas a été exécuté par CPython 3.13.5,
   et sa sortie recopiée ici. Les lignes de soulignement (^^^, ~~~) de CPython ne sont pas reproduites : elles sont retirées des deux côtés. */
const CAS_PY = [
[
"print(7 // 2, -7 // 2, 7 % 3, -7 % 3, 2 ** 10, 2 ** -1, 10 / 4, 1e3, 0.1 + 0.2, round(2.5), round(3.5), round(3.14159, 2))\nprint(int(\"0x1f\", 16), int(\"  42 \"), float(\"1.5\"), abs(-3), divmod(17, 5), max([3, 9, 2]), min(4, 1, key=lambda v: -v), sum(range(101)))\nprint(True + True, 3 * \"ab\", [0] * 3, (1,) * 2, bool([]), bool(\"0\"), None is None, 5 & 3, 5 | 3, 5 ^ 3, ~5, 1 << 10, 1024 >> 3)",
"3 -4 1 2 1024 0.5 2.5 1000.0 0.30000000000000004 2 4 3.14\n31 42 1.5 3 (3, 2) 9 4 5050\n2 ababab [0, 0, 0] (1, 1) False True True 1 7 6 -6 1024 128\n"
],
[
"s = \"Le Réseau, c'est simple\"\nprint(s.upper(), s.lower(), s.split(), s.split(\",\", 1), s.replace(\"e\", \"E\", 2), s.find(\"R\"), s.count(\"e\"))\nprint(s[3:9], s[-6:], s[::2], s.startswith(\"Le\"), \"Rés\" in s, len(s), s.strip(\"Le\"), \"-\".join([\"a\", \"b\", \"c\"]))\nprint(\"abc\".center(9, \"*\"), \"7\".zfill(3), \"x\".ljust(4) + \"|\", \"a,b,,c\".split(\",\"), \"  x  \".strip() + \"|\", \"ligne1\\nligne2\".splitlines())\nprint(\"Titre de page\".title(), \"MOT\".isupper(), \"123\".isdigit(), \"a1\".isalnum(), \"abc\".partition(\"b\"), \"x.tar.gz\".rsplit(\".\", 1))",
"LE RÉSEAU, C'EST SIMPLE le réseau, c'est simple ['Le', 'Réseau,', \"c'est\", 'simple'] ['Le Réseau', \" c'est simple\"] LE RésEau, c'est simple 3 4\nRéseau simple L éeu 's ipe True True 23  Réseau, c'est simpl a-b-c\n***abc*** 007 x   | ['a', 'b', '', 'c'] x| ['ligne1', 'ligne2']\nTitre De Page True True True ('a', 'b', 'c') ['x.tar', 'gz']\n"
],
[
"x, nom, pi = 255, \"Afi\", 3.14159\nprint(f\"{x:08b} {x:#x} {x:>6} {x:<6}| {x:^7} {pi:.2f} {pi:10.3f} {nom!r} {nom:*^9} {1234567:,} {0.25:.0%} {x=}\")\nprint(\"{} + {} = {}\".format(1, 2, 3), \"{1}{0}\".format(\"a\", \"b\"), \"{nom} a {age} ans\".format(nom=\"Koffi\", age=30), \"%s=%d (%.1f%%)\" % (\"taux\", 3, 12.345))\nprint(format(3.5, \"e\"), format(42, \"x\"), f\"{'imbriqué':>{12}}\", f\"{3+4}\", f\"{{littéral}}\")",
"11111111 0xff    255 255   |   255   3.14      3.142 'Afi' ***Afi*** 1,234,567 25% x=255\n1 + 2 = 3 ba Koffi a 30 ans taux=3 (12.3%)\n3.500000e+00 2a     imbriqué 7 {littéral}\n"
],
[
"L = [5, 3, 8, 1]\nL.append(9); L.insert(0, 7); L.extend([2, 2]); L.remove(2)\nprint(L, L.pop(), L.pop(0), L.index(8), L.count(2), sorted(L), sorted(L, reverse=True), L[::-1])\nL.sort(key=lambda v: (v % 3, v)); print(L)\nd = {\"b\": 2, \"a\": 1}\nd[\"c\"] = 3; d.setdefault(\"a\", 9); d.update(z=26)\nprint(d, list(d), list(d.keys()), list(d.values()), list(d.items()), d.get(\"x\"), d.get(\"x\", 0), d.pop(\"b\"), \"a\" in d, len(d))\nprint({k: v * 2 for k, v in d.items() if v > 1}, [c for c in \"abc\"], {n % 3 for n in range(10)}, sum(n * n for n in range(4)))\ne = {1, 2, 3}; f = {2, 3, 4}\nprint(e | f, e & f, e - f, e ^ f, sorted(e), list(enumerate(\"ab\", 1)), list(zip(\"ab\", [1, 2, 3])), list(map(str, [1, 2])), list(filter(None, [0, 1, \"\", \"x\"])))",
"[5, 3, 8, 1, 9] 2 7 2 0 [1, 3, 5, 8, 9] [9, 8, 5, 3, 1] [9, 1, 8, 3, 5]\n[3, 9, 1, 5, 8]\n{'a': 1, 'c': 3, 'z': 26} ['b', 'a', 'c', 'z'] ['b', 'a', 'c', 'z'] [2, 1, 3, 26] [('b', 2), ('a', 1), ('c', 3), ('z', 26)] None 0 2 True 3\n{'c': 6, 'z': 52} ['a', 'b', 'c'] {0, 1, 2} 14\n{1, 2, 3, 4} {2, 3} {1} {1, 4} [1, 2, 3] [(1, 'a'), (2, 'b')] [('a', 1), ('b', 2)] ['1', '2'] [1, 'x']\n"
],
[
"a, *b, c = range(6)\nprint(a, b, c)\n(x, y), z = (1, 2), 3\nprint(x, y, z)\nfor i, (k, v) in enumerate({\"un\": 1, \"deux\": 2}.items()):\n    print(i, k, v)\nprint([i for i in range(10) if i % 2][:3], [[j for j in range(i)] for i in range(3)])\nn = 0\nwhile True:\n    n += 1\n    if n == 2:\n        continue\n    if n > 4:\n        break\n    print(\"tour\", n)\nelse:\n    print(\"jamais\")\nfor i in range(2):\n    pass\nelse:\n    print(\"fini sans break\")",
"0 [1, 2, 3, 4] 5\n1 2 3\n0 un 1\n1 deux 2\n[1, 3, 5] [[], [0], [0, 1]]\ntour 1\ntour 3\ntour 4\nfini sans break\n"
],
[
"class Animal:\n    espece = \"inconnue\"\n    def __init__(self, nom):\n        self.nom = nom\n    def parler(self):\n        return f\"{self.nom} fait {self.cri()}\"\n    def cri(self):\n        return \"...\"\n    def __repr__(self):\n        return f\"Animal({self.nom!r})\"\nclass Chien(Animal):\n    espece = \"chien\"\n    def __init__(self, nom, race):\n        super().__init__(nom)\n        self.race = race\n    def cri(self):\n        return \"ouaf\"\n    def __str__(self):\n        return f\"{self.nom} ({self.race})\"\nc = Chien(\"Rex\", \"berger\")\nprint(c.parler(), c.espece, Animal.espece, isinstance(c, Animal), type(c).__name__)\nprint(c, [c], repr(c), str(Animal(\"Mimi\")))\nprint(hasattr(c, \"race\"), getattr(c, \"age\", 0))",
"Rex fait ouaf chien inconnue True Chien\nRex (berger) [Animal('Rex')] Animal('Rex') Animal('Mimi')\nTrue 0\n"
],
[
"class ErreurProtocole(Exception):\n    pass\ndef lire(n):\n    if n < 0:\n        raise ErreurProtocole(f\"longueur négative : {n}\")\n    return n\ntry:\n    lire(-1)\nexcept ErreurProtocole as e:\n    print(\"attrapée :\", e, type(e).__name__, e.args)\ntry:\n    {}[\"x\"]\nexcept (KeyError, IndexError) as e:\n    print(\"clé :\", repr(e))\nfinally:\n    print(\"finally\")\ndef f():\n    try:\n        return \"try\"\n    finally:\n        print(\"le finally passe avant le return\")\nprint(f())\ntry:\n    int(\"douze\")\nexcept ValueError as e:\n    print(e)\ntry:\n    [1, 2][5]\nexcept IndexError as e:\n    print(e)\ntry:\n    a, b = [1, 2, 3]\nexcept ValueError as e:\n    print(e)\ntry:\n    None.send(b\"x\")\nexcept AttributeError as e:\n    print(e)\ntry:\n    \"a\" + 1\nexcept TypeError as e:\n    print(e)",
"attrapée : longueur négative : -1 ErreurProtocole ('longueur négative : -1',)\nclé : KeyError('x')\nfinally\nle finally passe avant le return\ntry\ninvalid literal for int() with base 10: 'douze'\nlist index out of range\ntoo many values to unpack (expected 2)\n'NoneType' object has no attribute 'send'\ncan only concatenate str (not \"int\") to str\n"
],
[
"compteur = 0\ndef incr():\n    global compteur\n    compteur += 1\ndef fabrique():\n    total = 0\n    def ajoute(n):\n        nonlocal total\n        total += n\n        return total\n    return ajoute\nincr(); incr()\nacc = fabrique(); acc(5)\nprint(compteur, acc(10))\ndef defauts(a, b=2, *reste, c=3, **opts):\n    return a, b, reste, c, opts\nprint(defauts(1), defauts(1, 5, 6, 7, c=0, d=4), defauts(*[1, 2], **{\"c\": 9}))\ncarre = lambda v: v * v\nprint(carre(7), sorted([\"bb\", \"a\", \"ccc\"], key=len), list(map(lambda t: t[1], [(1, \"x\"), (2, \"y\")])))",
"2 15\n(1, 2, (), 3, {}) (1, 5, (6, 7), 0, {'d': 4}) (1, 2, (), 9, {})\n49 ['a', 'bb', 'ccc'] ['x', 'y']\n"
],
[
"import struct\np = struct.pack(\"!BBH\", 4, 5, 0x1234)\nprint(p, p.hex(), len(p), struct.calcsize(\"!HHI\"), struct.calcsize(\"HI\"), struct.calcsize(\"<HI\"))\nprint(struct.unpack(\"!HH\", b\"\\x00\\x35\\x04\\x00\"), struct.unpack(\"<H\", b\"\\x35\\x00\"), struct.unpack(\"!i\", b\"\\xff\\xff\\xff\\xfe\"))\nprint(struct.pack(\"!4s\", b\"abcdef\"), struct.pack(\"!d\", 1.5).hex(), struct.unpack(\"!f\", struct.pack(\"!f\", 0.5)))\nb = bytes.fromhex(\"c0 a8 00 0b\")\nprint(b, list(b), b[0], b[1:3], b.hex(\":\"), int.from_bytes(b, \"big\"), (3232235531).to_bytes(4, \"big\"), bytes([65, 66]), b\"ab\" + b\"cd\", b\"x\" * 3)\nba = bytearray(b\"abc\"); ba[0] = 65; ba.append(100)\nprint(ba, bytes(ba), \"é\".encode(), \"é\".encode(\"utf-8\").decode(), b\"Bonjour\".decode(\"ascii\"), bytes(3))\ntry:\n    struct.pack(\"!H\", 70000)\nexcept struct.error as e:\n    print(\"struct.error :\", e)\ntry:\n    struct.unpack(\"!H\", b\"\\x00\")\nexcept struct.error as e:\n    print(\"struct.error :\", e)",
"b'\\x04\\x05\\x124' 04051234 4 8 8 6\n(53, 1024) (53,) (-2,)\nb'abcd' 3ff8000000000000 (0.5,)\nb'\\xc0\\xa8\\x00\\x0b' [192, 168, 0, 11] 192 b'\\xa8\\x00' c0:a8:00:0b 3232235531 b'\\xc0\\xa8\\x00\\x0b' b'AB' b'abcd' b'xxx'\nbytearray(b'Abcd') b'Abcd' b'\\xc3\\xa9' é Bonjour b'\\x00\\x00\\x00'\nstruct.error : 'H' format requires 0 <= number <= 65535\nstruct.error : unpack requires a buffer of 2 bytes\n"
],
[
"import json, ipaddress\nt = json.dumps({\"nom\": \"Sèna\", \"ports\": [22, 80], \"actif\": True, \"x\": None})\nprint(t)\nprint(json.dumps({\"b\": 1, \"a\": [1, 2]}, indent=2, sort_keys=True))\nprint(json.dumps(\"é\", ensure_ascii=False), json.loads('{\"a\": [1, 2.5, null, true, \"x\"]}'))\ntry:\n    json.loads(\"{'a': 1}\")\nexcept json.JSONDecodeError as e:\n    print(\"JSON :\", e)\nn = ipaddress.ip_network(\"10.1.10.0/24\")\na = ipaddress.ip_address(\"10.1.10.11\")\nprint(n, n.netmask, n.num_addresses, a in n, a + 5, n.broadcast_address, n.prefixlen, a.is_private, ipaddress.ip_address(\"8.8.8.8\").is_private)\nprint([str(s) for s in n.subnets(new_prefix=26)], ipaddress.ip_interface(\"192.168.1.5/24\").network)\ntry:\n    ipaddress.ip_network(\"192.168.1.5/24\")\nexcept ValueError as e:\n    print(e)",
"{\"nom\": \"S\\u00e8na\", \"ports\": [22, 80], \"actif\": true, \"x\": null}\n{\n  \"a\": [\n    1,\n    2\n  ],\n  \"b\": 1\n}\n\"é\" {'a': [1, 2.5, None, True, 'x']}\nJSON : Expecting property name enclosed in double quotes: line 1 column 2 (char 1)\n10.1.10.0/24 255.255.255.0 256 True 10.1.10.16 10.1.10.255 24 True False\n['10.1.10.0/26', '10.1.10.64/26', '10.1.10.128/26', '10.1.10.192/26'] 192.168.1.0/24\n192.168.1.5/24 has host bits set\n"
],
[
"import random\nrandom.seed(1)\nv = random.randint(1, 6)\nprint(1 <= v <= 6, len(random.sample(range(100), 5)))\nfrom math import sqrt, floor, pi\nprint(sqrt(16), floor(2.7), round(pi, 3))\nimport sys\nprint(sys.platform, len(sys.argv) >= 1, type(sys.version_info[0]))\nprint(isinstance(3, int), isinstance(True, int), isinstance(\"x\", (int, str)), type(3.0), type([]), type(None))\nprint(chr(65), ord(\"é\"), hex(255), bin(5), oct(8), int(\"101\", 2), str(b\"ab\"), repr(\"l'été\"), ascii(\"é\"))\nprint(list(range(10, 0, -3)), list(reversed([1, 2, 3])), any([0, 0, 1]), all([]), len({}), len(range(5)))",
"True 5\n4.0 2 3.142\nlinux True <class 'int'>\nTrue True True <class 'float'> <class 'list'> <class 'NoneType'>\nA 233 0xff 0b101 0o10 5 b'ab' \"l'été\" '\\xe9'\n[10, 7, 4, 1] [3, 2, 1] True True 0 5\n"
],
[
"def boucle(n):\n    return boucle(n + 1)\ntry:\n    boucle(0)\nexcept RecursionError as e:\n    print(\"récursion :\", e)\nprint(undefined_name)",
"récursion : maximum recursion depth exceeded\nTraceback (most recent call last):\n  File \"/root/t.py\", line 7, in <module>\n    print(undefined_name)\nNameError: name 'undefined_name' is not defined\n"
],
[
"x = 5\ndef f():\n    print(x)\n    x = 3\nf()",
"Traceback (most recent call last):\n  File \"/root/t.py\", line 5, in <module>\n    f()\n  File \"/root/t.py\", line 3, in f\n    print(x)\nUnboundLocalError: cannot access local variable 'x' where it is not associated with a value\n"
],
[
"def calcul(valeurs):\n    return sum(valeurs) / len(valeurs)\nprint(calcul([]))",
"Traceback (most recent call last):\n  File \"/root/t.py\", line 3, in <module>\n    print(calcul([]))\n  File \"/root/t.py\", line 2, in calcul\n    return sum(valeurs) / len(valeurs)\nZeroDivisionError: division by zero\n"
],
[
"for i in range(3):\nprint(i)",
"  File \"/root/t.py\", line 2\n    print(i)\nIndentationError: expected an indented block after 'for' statement on line 1\n"
],
[
"if x = 3:\n    pass",
"  File \"/root/t.py\", line 1\n    if x = 3:\nSyntaxError: invalid syntax. Maybe you meant '==' or ':=' instead of '='?\n"
],
[
"print(\"ouvert\"",
"  File \"/root/t.py\", line 1\n    print(\"ouvert\"\nSyntaxError: '(' was never closed\n"
],
[
"try:\n    1 / 0\nexcept ZeroDivisionError:\n    raise ValueError(\"pendant le traitement\")",
"Traceback (most recent call last):\n  File \"/root/t.py\", line 2, in <module>\n    1 / 0\nZeroDivisionError: division by zero\n\nDuring handling of the above exception, another exception occurred:\n\nTraceback (most recent call last):\n  File \"/root/t.py\", line 4, in <module>\n    raise ValueError(\"pendant le traitement\")\nValueError: pendant le traitement\n"
]
];
CAS_PY.forEach(([src, attendu], i) => test(`Python : cas ${i + 1} identique à CPython`, () => {
  const s = RX.construire('deux', {}); s.noeuds.get('koffi').fs.poser('/root/t.py', src + '\n');
  const t = ex(s, 'koffi', 'python3 /root/t.py').split('\n').filter(l => !/^\s*[\^~]+\s*$/.test(l)).join('\n');
  if (t.trim() !== attendu.trim()) throw new Error(`attendu :\n${attendu}\n--- obtenu ---\n${t}`); }));

test('Python : écho TCP entre deux machines, refus, et DNS fabriqué à la main', () => {
  const s = RX.construire('prog', {}); ex(s, 'akossiwa', 'cd reseau'); const sh = new RX.Shell(s.noeuds.get('akossiwa')); sh.cwd = '/home/akossiwa/reseau';
  dans(ex(s, 'akossiwa', 'python3 echo_serveur.py &', { sh }), "Serveur d'écho en attente sur le port 5000");
  dans(ex(s, 'sedjro', 'python3 reseau/echo_client.py 192.168.0.10', { entree: ['Salut'], eof: true }), 'Le serveur renvoie : Salut');
  dans(ex(s, 'akossiwa', 'ss -tlnp'), /0\.0\.0\.0:5000.*python3/);
  dans(ex(s, 'sedjro', 'python3 reseau/echo_client.py 192.168.0.12', { entree: ['x'], eof: true }), 'File "/usr/lib/python3.13/socket.py", line 849, in create_connection', 'ConnectionRefusedError: [Errno 111] Connection refused');
  dans(ex(s, 'mariam', 'python3 reseau/dns_a_la_main.py www.reseau.fr'), 'code retour 0, 1 réponse(s)', 'A      203.0.113.6');
  dans(ex(s, 'mariam', 'python3 reseau/dns_a_la_main.py personne.reseau.fr'), 'code retour 3, 0 réponse(s)');
});

test('Python : erreurs réseau classiques', () => {
  const s = RX.construire('prog', {}), h = s.noeuds.get('sedjro');
  h.fs.poser('/home/sedjro/a.py', 'import socket\ns = socket.socket()\ns.bind(("", 80))\n');
  dans(ex(s, 'sedjro', 'python3 a.py'), 'PermissionError: [Errno 13] Permission denied');
  h.fs.poser('/home/sedjro/b.py', 'import socket\ns = socket.create_connection(("192.168.0.10", 5000))\ns.sendall("texte")\n');
  h.fs.poser('/home/sedjro/c.py', 'import socket\nsocket.gethostbyname("inconnu.reseau.fr")\n');
  dans(ex(s, 'sedjro', 'python3 c.py'), 'socket.gaierror: [Errno -2] Name or service not known');
  h.fs.poser('/home/sedjro/d.py', 'import socket\ns = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)\ns.settimeout(1)\ns.sendto(b"x", ("192.168.0.10", 9999))\ns.recvfrom(100)\n');
  dans(ex(s, 'sedjro', 'python3 d.py'), 'TimeoutError: timed out'); /* sans connect(), Linux tait l'erreur ICMP */
  h.fs.poser('/home/sedjro/d2.py', 'import socket\ns = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)\ns.settimeout(1)\ns.connect(("192.168.0.10", 9999))\ns.send(b"x")\ns.recv(100)\n');
  dans(ex(s, 'sedjro', 'python3 d2.py'), 'ConnectionRefusedError: [Errno 111] Connection refused');
  h.fs.poser('/home/sedjro/e.py', 'import socket\ns = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)\ns.settimeout(0.5)\ns.sendto(b"x", ("203.0.113.99", 9999))\ns.recvfrom(100)\n');
  dans(ex(s, 'sedjro', 'python3 e.py'), 'TimeoutError: timed out');
  dans(ex(s, 'sedjro', 'python3 -c "print(sum(range(10)))"'), '45');
  dans(ex(s, 'sedjro', 'python3 inexistant.py'), "can't open file '/home/sedjro/inexistant.py': [Errno 2] No such file or directory");
  dans(ex(s, 'sedjro', 'echo \'print(6 * 7)\' | python3'), '42');
});

test('Python : serveur Web intégré (python3 -m http.server)', () => {
  const s = RX.construire('prog', {}); const sh = new RX.Shell(s.noeuds.get('akossiwa')); sh.cwd = '/home/akossiwa/reseau';
  dans(ex(s, 'akossiwa', 'python3 -m http.server 8000 &', { sh }), 'Serving HTTP on 0.0.0.0 port 8000 (http://0.0.0.0:8000/) ...');
  dans(ex(s, 'sedjro', 'curl -s http://192.168.0.10:8000/'), '<title>Directory listing for /</title>', 'echo_serveur.py');
  dans(ex(s, 'sedjro', 'curl -sI http://192.168.0.10:8000/LISEZMOI'), 'Server: SimpleHTTP/0.6 Python/3.13.5', 'HTTP/1.0 200 OK');
});

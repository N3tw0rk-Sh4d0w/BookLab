"""Télécharge les photos du cours depuis Wikimedia Commons et note leur crédit.

contenu/photos.md : une photo par ligne,  id | File:Nom du fichier sur Commons.jpg | recadrage (facultatif)
  le recadrage est « x0,y0,x1,y1 » en fractions de l'image (0 à 1), par exemple 0.1,0,0.9,0.8.
Pour chaque photo absente de web/img/, l'outil :
  - lit sur Commons l'auteur, la licence et l'adresse de la page du fichier ;
  - refuse tout ce qui n'est pas libre (CC BY, CC BY-SA, CC0, domaine public) ;
  - télécharge une version de 1600 px, recadre, réduit à 960 px de large, enregistre web/img/ID.webp ;
  - écrit le crédit dans web/img/credits.json, que construire.py affiche sous la photo.
Options : --tout (tout retélécharger), ID… (seulement ces photos).
Wikimedia limite les robots : une requête toutes les 3 secondes, et on attend quand l'API le demande."""
import io, json, os, re, sys, time, html, urllib.error, urllib.parse, urllib.request
from PIL import Image

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = R + '/web/img/'
UA = {'User-Agent': 'image-fetch/1.0 (educational use)'}
LIBRE = re.compile(r'^(CC BY(-SA)? [\d.]+( [A-Za-z-]+)?|CC0|Public domain|PD.*)$', re.I)
_t = [0.0]


def get(url, binaire=False):
    for k in range(8):
        att = 3 - (time.time() - _t[0])
        if att > 0: time.sleep(att)
        _t[0] = time.time()
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 503): time.sleep(int(e.headers.get('Retry-After') or 0) or 20 * (k + 1)); continue
            raise
        if binaire: return r
        j = json.loads(r)
        if 'error' in j: time.sleep(15 * (k + 1)); continue
        return j
    raise SystemExit('Commons ne répond pas : ' + url)


def texte(h):
    """Le champ « Artist » de Commons est du HTML : on garde le texte."""
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', h or ''))).strip()


def liste():
    L = []
    for l in open(R + '/contenu/photos.md'):
        l = l.strip()
        if not l or l.startswith('#'): continue
        p = [x.strip() for x in l.split('|')]
        if len(p) < 2 or not p[1].startswith('File:'): raise SystemExit('contenu/photos.md : ligne mal formée : ' + l)
        L.append((p[0], p[1], [float(v) for v in p[2].split(',')] if len(p) > 2 and p[2] else None))
    return L


def main():
    a = sys.argv[1:]; tout = '--tout' in a; seuls = {x for x in a if not x.startswith('--')}
    C = json.load(open(IMG + 'credits.json')) if os.path.exists(IMG + 'credits.json') else {}
    for i, f, cadre in liste():
        if seuls and i not in seuls: continue
        if not tout and not seuls and os.path.exists(IMG + i + '.webp') and i in C: continue
        q = get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(dict(action='query', format='json', titles=f, prop='imageinfo', iiprop='url|extmetadata|size', iiurlwidth=1600)))
        p = next(iter(q['query']['pages'].values()))
        if 'imageinfo' not in p: raise SystemExit(f'{i} : fichier introuvable sur Commons : {f}')
        ii = p['imageinfo'][0]; m = ii['extmetadata']; lic = texte(m.get('LicenseShortName', {}).get('value'))
        if not LIBRE.match(lic): raise SystemExit(f'{i} : licence refusée ({lic}) : {f}')
        im = Image.open(io.BytesIO(get(ii.get('thumburl') or ii['url'], True))).convert('RGB')
        if cadre: w, h = im.size; im = im.crop((round(cadre[0] * w), round(cadre[1] * h), round(cadre[2] * w), round(cadre[3] * h)))
        if im.width > 960: im = im.resize((960, round(im.height * 960 / im.width)), Image.LANCZOS)
        im.save(IMG + i + '.webp', 'WEBP', quality=74, method=6)
        C[i] = {'fichier': f[5:], 'auteur': texte(m.get('Artist', {}).get('value')) or 'auteur inconnu', 'licence': lic,
                'lien': texte(m.get('LicenseUrl', {}).get('value')), 'source': ii['descriptionurl']}
        print(f'{i:22} {os.path.getsize(IMG + i + ".webp") // 1024:4} ko  {lic:14} {C[i]["auteur"][:50]}', flush=True)
        json.dump(C, open(IMG + 'credits.json', 'w'), ensure_ascii=False, indent=1, sort_keys=True)


if __name__ == '__main__':
    main()

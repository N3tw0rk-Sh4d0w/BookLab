"""Dessine l'image de partage : celle que WhatsApp, Telegram, Facebook ou LinkedIn affichent sous un lien vers BookLab.
Une par langue : web/partage/apercu-fr.png, apercu-en.png, apercu-zh.png (1200 × 630, moins de 300 ko : WhatsApp ignore
les images trop lourdes). construire.py les copie dans le site et pose les balises og: qui y mènent.
Demande rsvg-convert et les polices Red Hat Text, Hack et WenQuanYi Micro Hei (pour le chinois).
À relancer seulement si l'on change l'image ou l'accroche : les fichiers produits sont gardés dans le projet."""
import html
import json
import os
import re
import subprocess

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = '#edf2f1'
GRIS = '#a3b3ba'
COUCHES = {   # du haut vers le bas : numéro, couleur, nom dans chaque langue
    7: ('#b99bee', dict(fr='Application', en='Application', zh='应用层')),
    4: ('#5b9df0', dict(fr='Transport', en='Transport', zh='传输层')),
    3: ('#4fd0a8', dict(fr='Réseau', en='Network', zh='网络层')),
    2: ('#e6a94f', dict(fr='Liaison', en='Data link', zh='链路层')),
    1: ('#e8728b', dict(fr='Physique', en='Physical', zh='物理层'))}


def marque():
    t = open(R + '/web/js/livre/marque.js').read()
    return json.loads(t[t.index('= {') + 2:t.rindex('}') + 1])


def trad(L):
    if L == 'fr':
        return {}
    t = open(f'{R}/web/js/langues/{L}.js').read()
    return json.loads(t[t.index('= {') + 2:t.rindex('}') + 1])


def texte(x, y, taille, t, couleur=T, gras=400, police="Red Hat Text, WenQuanYi Micro Hei", ancre='start'):
    return (f'<text x="{x}" y="{y}" font-family="{police}" font-size="{taille}" font-weight="{gras}" fill="{couleur}" '
            f'text-anchor="{ancre}" xml:space="preserve">{html.escape(t)}</text>')


def plaque(x, y, c, vive):
    """Une couche, vue en perspective : un losange et son épaisseur."""
    a, b, e = 135, 40, 10
    haut = f'M{x-a} {y} L{x} {y-b} L{x+a} {y} L{x} {y+b} Z'
    bord = f'M{x-a} {y} L{x} {y+b} L{x+a} {y} V{y+e} L{x} {y+b+e} L{x-a} {y+e} Z'
    o = .62 if vive else .2
    return (f'<path d="{bord}" fill="{c}" fill-opacity="{o*.6}" stroke="{c}" stroke-width="2"/>'
            f'<path d="{haut}" fill="{c}" fill-opacity="{o}" stroke="{c}" stroke-width="{4 if vive else 2}"/>')


def cube(x, y, h):
    """Le paquet, posé en (x, y)."""
    w, d = h * .87, h * .5
    return (f'<path d="M{x} {y} L{x-w} {y-d} V{y-d-h} L{x} {y-h} Z" fill="#3cb890"/>'
            f'<path d="M{x} {y} L{x+w} {y-d} V{y-d-h} L{x} {y-h} Z" fill="#2b9474"/>'
            f'<path d="M{x} {y-h} L{x-w} {y-d-h} L{x} {y-2*d-h} L{x+w} {y-d-h} Z" fill="#8cf3d2"/>')


def image(L):
    M, D = marque(), trad(L)
    tr = lambda t: D.get(t) or t
    ic = re.search(r'<g .*</g>', open(R + '/web/icons/icon.svg').read(), re.S)[0]
    s = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><defs><radialGradient id="l" cx="77%" cy="50%" r="48%">'
         '<stop offset="0" stop-color="#1f4a4a"/><stop offset="1" stop-color="#10181e"/></radialGradient></defs>'
         '<rect width="1200" height="630" fill="url(#l)"/>',
         f'<g transform="translate(46 44) scale(.24)">{ic}</g>',
         texte(180, 107, 58, M['nom'], gras=700), texte(182, 146, 28, tr(M['sujet']), GRIS)]
    a, b = map(tr, M['accroche'])
    if L == 'fr':
        lignes = [a, 'Voyez ce qu\'elle', 'fait vraiment.']
        assert ' '.join(lignes[1:]) == b, 'accroche changée : recouper les lignes'
    else:
        lignes = [a, b]
    y = 262 if len(lignes) == 3 else 292
    for i, t in enumerate(lignes):
        s.append(texte(60, y + 66 * i, 52, t, T if i == 0 else '#6fe3bf', 700))
    # le terminal
    s.append('<rect x="60" y="462" width="590" height="112" rx="14" fill="#0a1014" stroke="#34495a" stroke-width="2"/>')
    s.append(texte(84, 507, 25, '$ ping 192.168.11.1', T, 700, 'Hack'))
    s.append('<text x="84" y="547" font-family="Hack" font-size="25" fill="#a3b3ba" xml:space="preserve">64 bytes from … '
             '<tspan fill="#ffd479" font-weight="700">ttl=63</tspan></text>')
    # les couches, de bas en haut pour que chacune recouvre la précédente
    x = 825
    s.append(f'<path d="M{x+68} 555 C{x+130} 600 {x+220} 570 1210 598" fill="none" stroke="#e8728b" stroke-width="12"/>')
    for i, n in reversed(list(enumerate(COUCHES))):
        c, nom = COUCHES[n]
        y = 105 + 105 * i
        s.append(plaque(x, y, c, n == 3))
        s.append(texte(x + 150, y + 9, 26, f'{n} · {nom[L]}', c, 700))
        if n == 3:
            s.append(cube(x, y + 14, 46))
    s.append('</svg>')
    return ''.join(s)


os.makedirs(R + '/web/partage', exist_ok=True)
for L in ('fr', 'en', 'zh'):
    f = f'{R}/web/partage/apercu-{L}.png'
    subprocess.run(['rsvg-convert', '-w', '1200', '-h', '630', '-o', f], input=image(L).encode(), check=True)
    print(os.path.basename(f), os.path.getsize(f) // 1000, 'ko')
    assert os.path.getsize(f) < 300_000

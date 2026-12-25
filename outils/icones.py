"""Dessine l'icône de l'application : cinq strates, une par couche (7, 4, 3, 2, 1), aux couleurs du thème sombre,
de plus en plus larges vers le bas comme un paquet qu'on encapsule.
Produit web/icons/icon.svg, icon-192.png, icon-512.png, maskable-512.png et apple-touch-icon.png (180).
À relancer seulement si l'on change l'icône : les fichiers produits sont gardés dans le projet."""
import os
from PIL import Image, ImageDraw

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/web/icons/'
FOND = '#10181e'
COUL = ['#b99bee', '#82abf7', '#4fc5a2', '#e6a94f', '#f0859b']


def bandes(cote, zone):
    """Les cinq bandes (x0, y0, x1, y1) centrées dans un carré de `zone` (fraction du côté)."""
    w = cote * zone
    h = w / (5 + 4 * 0.42)                 # une bande, puis un espace de 0,42 bande
    x0 = (cote - w) / 2
    y = (cote - (5 * h + 4 * 0.42 * h)) / 2
    for i in range(5):                      # de plus en plus large vers le bas : chaque couche ajoute son en-tête
        m = w * (4 - i) * .09
        yield x0 + m, y, x0 + w - m, y + h
        y += h * 1.42


def png(cote, nom, zone, arrondi):
    k = 4                                   # suréchantillonnage, puis réduction : bords lisses
    im = Image.new('RGBA', (cote * k, cote * k), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, cote * k - 1, cote * k - 1), radius=cote * k * arrondi, fill=FOND)
    for c, (a, b, e, f) in zip(COUL, bandes(cote * k, zone)):
        d.rounded_rectangle((a, b, e, f), radius=(f - b) * .3, fill=c)
    im.resize((cote, cote), Image.LANCZOS).save(R + nom, optimize=True)


def svg():
    r = ''.join(f'<rect x="{a:.1f}" y="{b:.1f}" width="{e - a:.1f}" height="{f - b:.1f}" rx="{(f - b) * .3:.1f}" fill="{c}"/>'
                for c, (a, b, e, f) in zip(COUL, bandes(128, .62)))
    open(R + 'icon.svg', 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="{FOND}"/>{r}</svg>\n')


os.makedirs(R, exist_ok=True)
svg()
png(192, 'icon-192.png', .62, .22)
png(512, 'icon-512.png', .62, .22)
png(512, 'maskable-512.png', .5, 0)       # zone sûre : le système peut rogner en cercle
png(180, 'apple-touch-icon.png', .6, 0)  # iOS arrondit lui-même
print(sorted(os.listdir(R)))

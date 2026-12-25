"""Dessine l'icône de l'application : un livre fermé dont la couverture porte un B fait de sept couches,
une par couche du modèle OSI (7 en haut, 1 en bas). La couche du bas, la couche physique, sort du livre
et devient le câble, qui finit en fiche RJ45.
Produit web/icons/icon.svg, icon-192.png, icon-512.png, maskable-512.png et apple-touch-icon.png (180).
Les PNG sont rendus par rsvg-convert (paquet librsvg2-bin).
À relancer seulement si l'on change l'icône : les fichiers produits sont gardés dans le projet."""
import os
import subprocess

R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/web/icons/'
FOND = '#10181e'       # le fond sombre du thème
COUV = '#263845'       # couverture, un cran plus claire que le fond
PAGES = '#d9d2c0'
TIGE = '#ece6d6'
COUCHES = ['#b99bee', '#e391cf', '#82abf7', '#5bc3df', '#4fc5a2', '#e6a94f']   # couches 7 à 2
CABLE = '#e8728b'      # couche 1 : la barre du bas et le câble ont la même couleur
LONG = [86, 112, 86, 64, 98, 122]   # le dessin du B : deux ventres, une taille
GRAND = 1.1          # le dessin remplit presque tout le carré : l'icône se lit mieux en petit


def dessin():
    """Le dessin seul, dans un carré de 512 ; son centre visuel est vers (260, 263)."""
    s = [f'<rect x="106" y="336" width="198" height="13" rx="5" fill="{PAGES}"/>',
         f'<rect x="92" y="60" width="226" height="284" rx="22" fill="{COUV}"/>',
         '<rect x="128" y="60" width="7" height="284" fill="#34495a"/>',
         f'<rect x="150" y="96" width="18" height="216" rx="9" fill="{TIGE}"/>']
    y = 96
    for c, l in zip(COUCHES, LONG):
        s.append(f'<rect x="176" y="{y}" width="{l}" height="24" rx="12" fill="{c}"/>')
        y += 32
    # couche 1 : elle part de la tige, traverse la tranche du livre et descend jusqu'à la fiche
    s.append(f'<path d="M188 300 H318 C366 300 392 326 392 392" fill="none" stroke="{CABLE}" stroke-width="24" stroke-linecap="round"/>')
    s.append(f'<path d="M370 386 h44 l8 22 h-60 z" fill="{CABLE}"/>')
    s.append('<rect x="356" y="404" width="72" height="62" rx="8" fill="#e6ecef" stroke="#8fa1aa" stroke-width="4"/>')
    s.append('<rect x="370" y="414" width="44" height="12" rx="3" fill="#b8c6cd"/>')
    s += [f'<rect x="{366 + 7 * i}" y="444" width="3.5" height="17" rx="1" fill="#c99a2e"/>' for i in range(8)]
    return ''.join(s)


def svg(rx, zoom=GRAND):
    """Le fond (coins arrondis `rx`, sur 512) et le dessin, réduit de `zoom` autour du centre."""
    g = dessin()
    g = f'<g transform="translate(256 256) scale({zoom}) translate(-260 -263)">{g}</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="{rx}" fill="{FOND}"/>{g}</svg>\n'


def png(cote, nom, rx, zoom=GRAND):
    subprocess.run(['rsvg-convert', '-w', str(cote), '-h', str(cote), '-o', R + nom],
                   input=svg(rx, zoom).encode(), check=True)


os.makedirs(R, exist_ok=True)
open(R + 'icon.svg', 'w').write(svg(112))
png(192, 'icon-192.png', 112)
png(512, 'icon-512.png', 112)
png(512, 'maskable-512.png', 0, .82)       # zone sûre : le système peut rogner en cercle
png(180, 'apple-touch-icon.png', 0, 1.06)   # iOS arrondit lui-même
print(sorted(os.listdir(R)))

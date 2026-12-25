#!/usr/bin/env python3
"""Mesure, pour chaque séance, la part du texte reprise mot pour mot du PDF d'origine (suites de 8 mots ou plus).
Le PDF n'est qu'une inspiration : une séance réécrite doit rester sous quelques pour cent.  python3 outils/reprise.py [id…]"""
import re,glob,os,sys,unicodedata
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));N=8
def mots(s):
    s=unicodedata.normalize('NFKD',s.lower());return re.findall(r"[a-z0-9]+",''.join(c for c in s if not unicodedata.combining(c)))
src=mots(open(R+'/contenu/livre-brut.md').read());G={tuple(src[i:i+N]) for i in range(len(src)-N)};tot=cop=0
for f in sorted(glob.glob(R+'/contenu/chapitres/*.md')):
    i=os.path.basename(f)[:-3]
    if sys.argv[1:] and i not in sys.argv[1:]: continue
    t=re.sub(r'```.*?```','',open(f).read(),flags=re.S);t='\n'.join(l for l in t.split('\n') if not l.startswith('@'));w=mots(t);h=[0]*len(w)
    for k in range(len(w)-N):
        if tuple(w[k:k+N]) in G: h[k:k+N]=[1]*N
    c=sum(h);tot+=len(w);cop+=c;print(f"{i:20s} {len(w):6d} mots  {100*c/max(1,len(w)):5.1f} % repris")
print(f"{'TOTAL':20s} {tot:6d} mots  {100*cop/max(1,tot):5.1f} % repris")

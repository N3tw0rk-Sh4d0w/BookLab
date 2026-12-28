#!/usr/bin/env python3
"""Les traductions de l'interface : web/js/langues/<code>.js, un dictionnaire { 'texte français': 'traduction' }.
  python3 outils/langues.py              ce qui manque, langue par langue, et les clés qui ne servent plus
  python3 outils/langues.py --completer  ajoute les clés manquantes (valeur vide : le français s'affiche en attendant)
  python3 outils/langues.py --nettoyer   retire les clés qui ne servent plus
Les clés sont les textes passés à RX.t('…') ou tr('…') dans web/js (littéraux entre apostrophes), plus les textes de
web/js/livre/marque.js et ceux marqués data-t / data-ta dans web/index.html. Le contenu du cours, lui, se traduit
dans contenu/<code>/ (voir outils/construire.py)."""
import re,os,sys,json,glob,html
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANGUES=['en','zh']
def litteraux(s):
    """Les chaînes d'un source JS, avec leur position (commentaires et expressions régulières sautés)."""
    i=0;n=len(s);out=[]
    while i<n:
        c=s[i]
        if s.startswith('//',i): j=s.find('\n',i);i=n if j<0 else j;continue
        if s.startswith('/*',i): j=s.find('*/',i+2);i=n if j<0 else j+2;continue
        if c in '\'"`':
            j=i+1
            while j<n:
                if s[j]=='\\': j+=2;continue
                if c=='`' and s.startswith('${',j):
                    k=j+2;d=1
                    while k<n and d:
                        if s[k] in '\'"`':
                            q=s[k];k+=1
                            while k<n and s[k]!=q: k+=2 if s[k]=='\\' else 1
                        elif s[k]=='{': d+=1
                        elif s[k]=='}': d-=1
                        k+=1
                    j=k;continue
                if s[j]==c: break
                j+=1
            out.append((i,s[i:j+1]));i=j+1;continue
        if c=='/':
            a=s[:i].rstrip();p=a[-1:]
            if p=='' or p in '(,=:[!&|?{};+-*%<>~^' or a.endswith(('return','typeof')):
                j=i+1;cl=False
                while j<n and s[j]!='\n':
                    if s[j]=='\\': j+=2;continue
                    if s[j]=='[': cl=True
                    elif s[j]==']': cl=False
                    elif s[j]=='/' and not cl: break
                    j+=1
                i=j+1;continue
        i+=1
    return out
def js(l):
    """La valeur d'un littéral '…' ou "…" (échappements usuels)."""
    return json.loads('"'+l[1:-1].replace('\\\'',"'").replace('"','\\"').replace('\\\\"','\\"')+'"') if l[0]=="'" else json.loads(l)
def cles():
    K={}
    for f in sorted(glob.glob(R+'/web/js/**/*.js',recursive=True)):
        if '/vendor/' in f or '/langues/' in f or re.search(r'/contenu(-\w+)?\.js$',f): continue
        s=open(f).read();f_tr=re.compile(r'(?:\btr|RX\.t)\($' if re.search(r'\btr = RX\.t\b',s) else r'RX\.t\($')  # tr(…) : seulement là où tr = RX.t
        for i,l in litteraux(s):
            if l[0] in '\'"' and f_tr.search(s[max(0,i-6):i]): K.setdefault(js(l),os.path.relpath(f,R))
    t=open(R+'/web/js/livre/marque.js').read();M=json.loads(t[t.index('MARQUE = {')+9:t.rindex('}')+1])
    for k in ['sujet','complet','signature','sousTitre','description']: K.setdefault(M[k],'marque.js')
    for x in M['accroche']+M['nouveautes']+[M['auteur']['role']]: K.setdefault(x,'marque.js')
    h=open(R+'/web/index.html').read()
    for m in re.finditer(r'<(\w+)([^>]*)>([^<]*)(?=<)',h):
        if re.search(r'\bdata-t\b(?!a)',m[2]): K.setdefault(html.unescape(m[3].strip()),'index.html')
        a=re.search(r'data-ta="([^"]*)"',m[2])
        if a:
            for x in a[1].split(','):
                v=re.search(r'\b'+x.strip()+r'="([^"]*)"',m[2])
                if v: K.setdefault(html.unescape(v[1]),'index.html')
    for x in [re.search(r'<title>(.*?)</title>',h)[1],re.search(r'<meta name="description" content="([^"]*)"',h)[1],re.search(r'<noscript><p[^>]*>(.*?)</p>',h)[1]]: K.setdefault(html.unescape(x),'index.html')
    return K
def plat(k): return k.replace('\xa0',' ')
def lire(L):
    f=R+f'/web/js/langues/{L}.js'
    if not os.path.exists(f): return {}
    t=open(f).read();return json.loads(t[t.index('= {')+2:t.rindex('}')+1])
def ecrire(L,D,K):
    """Dans l'ordre des fichiers où les textes apparaissent : on traduit écran par écran."""
    ordre=list(K);D=dict(sorted(D.items(),key=lambda kv:ordre.index(kv[0]) if kv[0] in K else len(ordre)))
    nom={'en':'anglais','zh':'chinois (simplifié)'}.get(L,L)
    open(R+f'/web/js/langues/{L}.js','w').write(f'/* L\'interface en {nom}. Clé : le texte français, tel qu\'écrit dans le code. Tenu par outils/langues.py ;\n   une valeur vide = pas encore traduit (le français s\'affiche). Le contenu du cours est dans contenu/{L}/. */\n(globalThis.RX = globalThis.RX || {{}}).TRAD = RX.TRAD || {{}};\nRX.TRAD.{L} = '+json.dumps(D,ensure_ascii=False,indent=0)+';\n')
def main():
    K=cles();ok=True
    for L in LANGUES:
        D=lire(L);manque=[k for k in K if not D.get(k)];inutile=[k for k in D if k not in K]
        print(f'{L} : {len(K)-len(manque)}/{len(K)} textes traduits'+(f', {len(inutile)} clés inutilisées' if inutile else ''))
        for k in manque[:400 if '-v' in sys.argv else 8]: print('   manque :',K[k],'·',k[:100])
        if '--completer' in sys.argv:
            for k in manque: D.setdefault(k,'')
        if '--nettoyer' in sys.argv:
            for k in inutile: del D[k]
        if '--completer' in sys.argv or '--nettoyer' in sys.argv: ecrire(L,D,K)
        ok=ok and not manque
    sys.exit(0 if ok or '--completer' in sys.argv or '--nettoyer' in sys.argv else 1)
if __name__=='__main__': main()

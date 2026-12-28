"""Les textes écrits dans le code JavaScript (explications du terminal, consignes des TP, pages d'aide, animations…),
traduits sans toucher au code : contenu/code/<chemin>.txt donne, pour chaque littéral français d'un fichier de web/js,
sa traduction dans chaque langue. La construction remplace les littéraux dans la copie du fichier qu'elle met dans la
page de la langue ; le code lui-même reste en français, avec une seule logique pour toutes les langues.

Format d'un fichier contenu/code/labo/lignes.txt (pour web/js/labo/lignes.js) :

    § le littéral tel qu'il est écrit dans le source, sans ses guillemets
    en sa traduction anglaise
    zh sa traduction chinoise

Le littéral est recopié tel quel, échappements compris (\\' ou \\n restent écrits ainsi). Dans la traduction d'une
chaîne entre apostrophes ou guillemets, les apostrophes n'ont pas à être échappées. Dans celle d'un gabarit `…`,
les ${…} sont du code : on les garde, en traduisant seulement les textes qu'ils contiennent. Une traduction absente
laisse le français. Une ligne qui commence par # est un commentaire.

Un même littéral sert parfois à la fois de texte et de nom interne ('pilote' : un mot du lexique, et le nom d'un module).
« §2 pilote » ne vise alors que sa deuxième apparition dans le fichier."""
import re,os,json,glob,tempfile
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOSSIER=R+'/contenu/code'
# La liste numérotée de --extraire, relue par --fusionner : un brouillon, rangé hors du dépôt.
BROUILLON=lambda f: os.path.join(tempfile.gettempdir(),'booklab-textes-'+f.replace('/','_')+'.json')

def litteraux(s):
    """Les littéraux d'un source JS : (début, fin, guillemet, contenu brut). Commentaires et expressions régulières sautés."""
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
                            while k<n and s[k]!=q:
                                if q=='`' and s.startswith('${',k):
                                    e=k+2;dd=1
                                    while e<n and dd:
                                        if s[e]=='{': dd+=1
                                        elif s[e]=='}': dd-=1
                                        e+=1
                                    k=e;continue
                                k+=2 if s[k]=='\\' else 1
                        elif s[k]=='{': d+=1
                        elif s[k]=='}': d-=1
                        k+=1
                    j=k;continue
                if s[j]==c: break
                if c!='`' and s[j]=='\n': break
                j+=1
            out.append((i,j+1,c,s[i+1:j]));i=j+1;continue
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

def lire(f):
    """contenu/code/x.txt -> {littéral brut: {langue: traduction}}, dans l'ordre du fichier."""
    T={};k=None
    for n,l in enumerate(open(f,encoding='utf-8').read().split('\n'),1):
        if not l.strip() or l.startswith('#'): continue
        m=re.match(r'§(\d*) (.*)$',l)
        if m: k=(m[2],int(m[1])) if m[1] else m[2];T.setdefault(k,{});continue
        m=re.match(r'([a-z]{2}) (.*)$',l)
        if not m or k is None: raise SystemExit(f'{f}:{n} : ligne inattendue : {l[:60]}')
        T[k][m[1]]=m[2]
    return T

def fichiers():
    """{chemin dans web/ (js/labo/lignes.js): fichier de traductions}"""
    return {'js/'+os.path.relpath(f,DOSSIER)[:-4]+'.js':f for f in sorted(glob.glob(DOSSIER+'/**/*.txt',recursive=True))}

def _chaine(v):
    """Une traduction écrite pour une chaîne '…' ou "…" -> la chaîne elle-même (échappements \\n \\' \\" \\\\ \\uXXXX lus)."""
    out=[];i=0
    while i<len(v):
        if v[i]=='\\' and i+1<len(v):
            c=v[i+1]
            if c=='n': out.append('\n');i+=2;continue
            if c=='t': out.append('\t');i+=2;continue
            if c=='u' and re.match(r'[0-9a-fA-F]{4}',v[i+2:i+6]): out.append(chr(int(v[i+2:i+6],16)));i+=6;continue
            if c=='x' and re.match(r'[0-9a-fA-F]{2}',v[i+2:i+4]): out.append(chr(int(v[i+2:i+4],16)));i+=4;continue
            out.append(c);i+=2;continue
        out.append(v[i]);i+=1
    return ''.join(out)

def _gabarit(v):
    """Une traduction de gabarit : les accents graves du texte (hors ${…}) sont échappés."""
    out=[];i=0;d=0
    while i<len(v):
        if v[i]=='\\' and i+1<len(v): out.append(v[i:i+2]);i+=2;continue
        if d==0 and v.startswith('${',i): d=1;out.append('${');i+=2;continue
        if d:
            if v[i]=='{': d+=1
            elif v[i]=='}': d-=1
        elif v[i]=='`': out.append('\\`');i+=1;continue
        out.append(v[i]);i+=1
    return ''.join(out)

def traduire(src,T,L,nom=''):
    """Le source avec ses littéraux traduits dans la langue L. Rend (source, nombre de remplacements, clés inconnues)."""
    if not T: return src,0,[]
    vus=set();morceaux=[];p=0;n=0;rang={}
    for a,b,q,c in litteraux(src):
        rang[c]=rang.get(c,0)+1;k=(c,rang[c]);t=T.get(k)
        if t is None: k=c;t=T.get(c)
        if t is None: continue
        vus.add(k);v=t.get(L)
        if not v: continue
        if q=='`':
            lit='`'+_gabarit(v)+'`'
        else: lit=json.dumps(_chaine(v),ensure_ascii=False).replace('\u2028','\\u2028').replace('\u2029','\\u2029')
        morceaux.append(src[p:a]);morceaux.append(lit);p=b;n+=1
    morceaux.append(src[p:])
    return ''.join(morceaux),n,[k for k in T if k not in vus]

FR=re.compile(r"[àâçéèêëîïôûùœÀÂÇÉÈÊÎÔÛ]|\b(le|la|les|des|une|est|pas|pour|avec|dans|qui|que|sur|cette|ce|du|au|aux|il|elle|vous|on|sont|fait|ou|et|un|de)\b",re.I)
def francais(q,c):
    """Un littéral qui a l'air d'un texte français à lire (et pas d'un nom, d'une commande ou d'une clé)."""
    t=re.sub(r'\$\{[^}]*\}','',c) if q=='`' else c
    t=re.sub(r'<[^>]+>','',t)
    if len(t)<4 or not re.search(r'[a-zA-Zà-ÿ]{2}',t): return False
    if re.fullmatch(r'[A-ZÀ-Ý][a-zà-ÿ]{3,}[ :…]*',t.strip()): return True  # une étiquette d'un mot : Relier, Vitesse…
    if not re.search(r'\s',t.strip()) and not re.search(r'[àâçéèêëîïôûùœ]',t,re.I): return False
    return bool(FR.search(t))

def arbre(L,dest):
    """Copie web/js dans dest, avec les littéraux traduits dans la langue L (pour lancer les tests sur une traduction)."""
    import shutil
    shutil.rmtree(dest,ignore_errors=True);shutil.copytree(R+'/web/js',dest)
    for f,t in fichiers().items():
        s,_,_=traduire(open(R+'/web/'+f,encoding='utf-8').read(),lire(t),L,f)
        open(dest+'/'+f[3:],'w',encoding='utf-8').write(s)
    import subprocess
    r=subprocess.run(['gjs',R+'/tests/syntaxe.js',dest]+[f[3:] for f in fichiers()],capture_output=True,text=True)
    if r.returncode: raise SystemExit('Syntaxe cassée par une traduction ('+L+') :\n'+r.stdout)

def cles_interface():
    """Les textes déjà traduits par le dictionnaire de l'interface (RX.t) : pas besoin de les reprendre ici."""
    t=open(R+'/web/js/langues/en.js',encoding='utf-8').read();return set(json.loads(t[t.index('= {')+2:t.rindex('}')+1]))

def a_traduire(f,tout=False):
    """Les textes français de web/<f> qui n'ont pas encore d'entrée, dans l'ordre du source."""
    src=open(R+'/web/'+f,encoding='utf-8').read();F=fichiers();T=lire(F[f]) if f in F else {};K=cles_interface();out=[]
    for d,_,q,c in litteraux(src):
        # Un texte du dictionnaire de l'interface n'est déjà traduit que s'il passe par RX.t / tr ; écrit nu, il faut son entrée.
        par_t=(c in K or c.replace("\\'","'") in K) and re.search(r'(\btr|RX\.t|\bT|\bt)\(\s*$',src[max(0,d-12):d])
        if (francais(q,c) or tout and re.search(r'[a-zà-ÿ]{2}',c,re.I)) and c not in T and not any(isinstance(k,tuple) and k[0]==c for k in T) and c not in out and not par_t: out.append(c)
    return out

if __name__=='__main__':
    import sys
    a=sys.argv[1:]
    if a[:1]==['--arbre']: arbre(a[1],a[2]);raise SystemExit
    if a[:1]==['--extraire']:
        # --extraire js/labo/tp.js [début [nombre]] : les textes à traduire, numérotés ; la liste est gardée pour --fusionner
        tout='--tout' in a;a=[x for x in a if x!='--tout'];f=a[1];X=a_traduire(f,tout);d=int(a[2]) if len(a)>2 else 0;k=int(a[3]) if len(a)>3 else len(X)
        json.dump(X,open(BROUILLON(f),'w'),ensure_ascii=False)
        for i in range(d,min(len(X),d+k)): print(f'{i}: {X[i]}')
        print(f'({len(X)} textes)');raise SystemExit
    if a[:1]==['--fusionner']:
        # --fusionner js/labo/tp.js fichier : lignes « N en … », « N zh … », ou « N - » (texte à laisser tel quel)
        f=a[1];X=json.load(open(BROUILLON(f)));E={}
        for l in open(a[2],encoding='utf-8').read().split('\n'):
            if not l.strip(): continue
            m=re.match(r'(\d+) (en|zh|-) ?(.*)$',l)
            if not m: raise SystemExit('ligne inattendue : '+l[:70])
            E.setdefault(int(m[1]),{});
            if m[2]!='-': E[int(m[1])][m[2]]=m[3]
        F=fichiers();dest=F.get(f) or DOSSIER+'/'+f[3:-3]+'.txt';os.makedirs(os.path.dirname(dest),exist_ok=True)
        T=lire(dest) if os.path.exists(dest) else {}
        for i in sorted(E): T.setdefault(X[i],{}).update(E[i])
        with open(dest,'w',encoding='utf-8') as o:
            o.write(f'# Les textes de web/{f}, traduits (voir outils/textes_code.py).\n')
            for k,v in T.items():
                if '\n' in (k[0] if isinstance(k,tuple) else k): continue  # un texte sur plusieurs lignes ne s'écrit pas ici
                o.write('\n'+(f'§{k[1]} {k[0]}' if isinstance(k,tuple) else '§ '+k)+'\n'+''.join(f'{x} {v[x]}\n' for x in ('en','zh') if v.get(x)))
        print(f'{dest} : {len(E)} textes ajoutés, {len(T)} en tout');raise SystemExit
    voir='-v' in a;a=[x for x in a if x!='-v'];F=fichiers()
    cibles=sorted(glob.glob(R+'/web/js/**/*.js',recursive=True))
    tot={'en':0,'zh':0};reste=0
    for p in cibles:
        f='js/'+os.path.relpath(p,R+'/web/js')
        if '/vendor/' in f or '/langues/' in f or re.search(r'/contenu(-\w+)?\.js$',f): continue
        if a and not any(x in f for x in a): continue
        src=open(p,encoding='utf-8').read();T=lire(F[f]) if f in F else {}
        K=cles_interface();L=[(q,c) for _,_,q,c in litteraux(src) if francais(q,c) and c not in K and c.replace("\\'","'") not in K];vus=set();manque=[]
        for q,c in L:
            if c in vus: continue
            vus.add(c)
            if c not in T and not any(isinstance(k,tuple) and k[0]==c for k in T): manque.append(c)
        perimes=[k for k in T if (k[0] if isinstance(k,tuple) else k) not in {c for _,_,_,c in litteraux(src)}]
        if manque or perimes or voir:
            print(f'{f} : {len(vus)-len(manque)}/{len(vus)} textes traduits'+(f', {len(perimes)} traductions qui ne servent plus' if perimes else ''))
            if voir:
                for c in manque: print('   § '+c)
                for k in perimes: print('   périmé : '+k[:80])
        reste+=len(manque)
    print(f'{reste} textes du code encore en français seulement')

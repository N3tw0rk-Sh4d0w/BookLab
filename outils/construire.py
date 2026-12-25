#!/usr/bin/env python3
"""Construit le livre : contenu/chapitres/*.md -> web/js/livre/contenu.js, puis dist/reseaux-tcpip.html (tout en un seul fichier),
ainsi que dist/site/ : le même livre, installable et lisible sans connexion, à déposer sur un hébergement statique.
Balisage : # titre du chapitre ; « résumé: … » ; ## section ; ### sous-section ; ?? question ; ii info ; !! attention ; xx erreur ;
cc correction apportée au livre ; ee évolution depuis 2013 ; - ou 1. listes ; | tableau | ; ``` code ;
@photo ID | légende ; @bande texte:couche | texte:couche (trame dessinée) ; @anim nom clé=valeur ; @tp id ; @projet questions=N tp=a,b defis=anim:N (fiche de bilan du chapitre) ; @labo réseau clé=valeur (puis une ligne par commande : machine: commande => explication) ; @quiz (? + - =)."""
import re,os,json,html,base64,sys,glob,unicodedata,shlex,shutil,hashlib
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
esc=lambda s:html.escape(s,quote=False)
def ligne(s):
    codes=[]
    def c(m): codes.append('<code>'+esc(m[1])+'</code>');return f'\x00{len(codes)-1}\x00'
    s=re.sub(r'`([^`]+)`',c,s);s=esc(s)
    s=re.sub(r'\[([^\]]*)\]\((\S+?)\)',lambda m:(f'<a href="{m[2]}"'+('' if m[2].startswith('#') else ' rel="noopener" target="_blank"')+f'>{m[1].strip()}</a>') if m[1].strip() else '',s)
    s=re.sub(r'\*\*(.+?)\*\*',lambda m:'<strong>'+m[1].strip()+'</strong>',s);s=re.sub(r'(?<![\w/])_([^_]+?)_(?![\w/])',r'<em>\1</em>',s);s=re.sub(r'(?<![\w*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\w*])',r'<em>\1</em>',s)
    s=re.sub(r'(\d)\^(\d+)',r'\1<sup>\2</sup>',s);s=typo(s);s=re.sub(r'\x00(\d+)\x00',lambda m:codes[int(m[1])],s);return s
def typo(s): return re.sub(r'([Cc]ouche|[Cc]hapitre|[ÉEée]tape) (\d)','\\1\u00a0\\2',re.sub(r' ([?!;:»])','\u00a0\\1',s)).replace('« ','«\u00a0').replace("'",'\u2019')
def ident(s,vus):
    t=re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFD',s.lower()).encode('ascii','ignore').decode()).strip('-')[:50] or 's';b=t;k=2
    while t in vus: t=f'{b}-{k}';k+=1
    vus.add(t);return t
TITRE={'cc':'Corrigé','ee':'Et en 2026 ?'};CL={'ii':'info','!!':'att','xx':'err','cc':'corr','ee':'evo'}
def attrs(s): return ''.join(f' data-{k}="{html.escape(v)}"' for k,v in (x.split('=',1) if '=' in x else (x,'') for x in shlex.split(s)))
CREDITS=json.load(open(R+'/web/img/credits.json')) if os.path.exists(R+'/web/img/credits.json') else {}
def credit(d,x):
    """Le crédit affiché sous une photo. Les .jpg viennent du cours d'origine ; les .webp, de Wikimedia Commons (outils/photos.py)."""
    if x=='jpg': return '<small class="cr">Image : cours d\u2019origine d\u2019\u00c9. Lalitte et R. Guichard, CC BY-NC-SA 2.0</small>'
    c=CREDITS.get(d)
    if not c: raise SystemExit(f'photo {d} : crédit absent de web/img/credits.json (lancer outils/photos.py)')
    a=html.escape(c['auteur']);l=html.escape(re.sub(r'(?i)^public domain$','domaine public',c['licence']));s=html.escape(c['source'])
    if a=='auteur inconnu': a='auteur non indiqué'
    return f'<small class="cr">Photo : {a}, <a href="{html.escape(c["lien"] or s)}" target="_blank" rel="noopener license">{l}</a>, via <a href="{s}" target="_blank" rel="noopener">Wikimedia Commons</a></small>'
def chapitre(f):
    L=open(f).read().split('\n');C={'id':os.path.basename(f)[:-3],'n':0,'titre':'','resume':'','sections':[]};out=[];vus=set();i=0;refs={'photo':set(),'anim':set(),'tp':set(),'labo':set()}
    while i<len(L):
        t=L[i].rstrip()
        if not t: i+=1;continue
        def bloc():
            nonlocal i;b=[]
            while i<len(L) and L[i].strip(): b.append(L[i].rstrip());i+=1
            return b
        if t.startswith('```'):
            i+=1;b=[]
            while not L[i].startswith('```'): b.append(L[i]);i+=1
            i+=1;out.append('<pre><code>'+esc('\n'.join(b))+'</code></pre>');continue
        if t.startswith('# '): C['titre']=typo(t[2:].strip());i+=1;continue
        if t.startswith('résumé: '): C['resume']=typo(t[8:]);i+=1;continue
        m=re.match(r'^(#{2,4}) (.*)',t)
        if m:
            x=m[2].strip();d=ident(x,vus);h=len(m[1]);out.append(f'<h{h} id="{d}">{ligne(x)}</h{h}>')
            if h==2: C['sections'].append({'id':d,'titre':typo(x.replace('`','').replace('*',''))})
            i+=1;continue
        if t.startswith('@photo '):
            d,_,leg=t[7:].partition('|');d=d.strip();refs['photo'].add(d);x='webp' if os.path.exists(f'{R}/web/img/{d}.webp') else 'jpg'
            out.append(f'<figure class="ph"><img src="img/{d}.{x}" alt="{html.escape(leg.strip())}" loading="lazy"><figcaption>{ligne(leg.strip())}{credit(d,x)}</figcaption></figure>');i+=1;continue
        if t.startswith('@anim '):
            d,_,a=t[6:].partition(' ');refs['anim'].add(d);out.append(f'<div class="an" data-anim="{d}" data-cle="{C["id"]}:{d}"{attrs(a)}></div>');i+=1;continue
        if t.startswith('@bande '):
            out.append('<div class="bd" role="img" aria-label="'+html.escape(re.sub(r':\d\s*(\||$)',r', ',t[7:]).strip(' ,'))+'">'+''.join(f'<span class="b{q[2]}">{ligne(q[1])}</span>' for q in (re.match(r'^\s*(.*?):(\d)\s*$',x) for x in t[7:].split('|')))+'</div>');i+=1;continue
        if t.startswith('@tp '): d=t[4:].strip();refs['tp'].add(d);out.append(f'<div data-tp="{d}"></div>');i+=1;continue
        if t.startswith('@labo '):
            b=bloc();d,_,a=b[0][6:].partition(' ');refs['labo'].add(d);cm=[]
            for x in b[1:]:
                q=re.match(r'^([\w-]+): (.*?)(?: => (.*))?$',x);cm.append([q[1],q[2],q[3] or ''])
            op=(re.search(r'(?:^|\s)opt=(\S+)',a) or [None,''])[1];C.setdefault('labos',[]).append([d,cm,op]);out.append(f'<div data-labo="{d}"{attrs(a)}'+(f' data-cmds="{html.escape(json.dumps(cm,ensure_ascii=False))}"' if cm else '')+'></div>');continue
        if t.startswith('@quiz'):
            b=bloc()[1:];Q=[]
            for x in b:
                k,v=x[0],x[2:]
                if k=='?': Q.append({'q':ligne(v),'r':[],'e':''})
                elif k in '+-': Q[-1]['r'].append([ligne(v),k=='+'])
                elif k=='=': Q[-1]['e']=ligne(v)
                else: raise SystemExit(f'{f}: quiz mal écrit : {x}')
            for q in Q:
                if sum(r[1] for r in q['r'])!=1: raise SystemExit(f"{f}: une seule bonne réponse attendue : {q['q']}")
            out.append(f'<div data-quiz data-cle="{C["id"]}:quiz" data-n="{len(Q)}"><script type="application/json">'+json.dumps(Q,ensure_ascii=False).replace('</','<\\/')+'</script></div>');continue
        if t.startswith('@projet'): C['projet']=dict(x.split('=',1) for x in shlex.split(t[7:]));out.append(f'<div class="pj" data-projet data-chap="{C["id"]}"'+attrs(t[7:]).replace(' data-tp="',' data-tps="')+'></div>');i+=1;continue
        if t.startswith('@'): raise SystemExit(f'{f}:{i+1}: directive inconnue {t}')
        if t.startswith('[[img'): raise SystemExit(f'{f}:{i+1}: image non traitée {t}')
        if t[:3]=='?? ': b=bloc();out.append('<p class="question">'+ligne(' '.join(x[3:] if x.startswith('?? ') else x for x in b))+'</p>');continue
        k=t[:2]
        if k in CL and t[2:3]=='[': L[i]=t=k+' '+t[2:]  # « ii[Titre] » oublié sans espace : on le tolère
        if k in CL and t[2:3]==' ':
            P=[]
            while i<len(L) and L[i][:3]==k+' ': P.append(L[i][3:].rstrip());i+=1
            T=TITRE.get(k);m=re.match(r'^\[([^\]]+)\] (.*)',P[0])
            if m and not re.match(r'^\[[^\]]+\]\(',P[0]): T,P[0]=m[1],m[2]
            out.append(f'<aside class="enc {CL[k]}">'+(f'<b>{ligne(T)}</b>' if T else '')+''.join('<p>'+ligne(p)+'</p>' for p in P)+'</aside>');continue
        if t.startswith('|'):
            b=[x for x in bloc() if not re.match(r'^\s*\|[\s:|-]+\|\s*$',x)];L2=[[ligne(c.strip()) for c in x.strip().strip('|').split('|')] for x in b];tb='<table><thead><tr>'+''.join(f'<th>{c}</th>' for c in L2[0])+'</tr></thead><tbody>'+''.join('<tr>'+''.join(f'<td>{c}</td>' for c in r)+'</tr>' for r in L2[1:])+'</tbody></table>';out.append('<div class="tab">'+tb+'</div>');continue
        m=re.match(r'^(- |\d+\.\s+)',t)
        if m:
            o=m[1][0]!='-';tag='ol' if o else 'ul';X=[]
            while i<len(L) and L[i].strip():
                q=re.match(r'^(- |\d+\.\s+)(.*)',L[i])
                if q: X.append(q[2].rstrip())
                else: X[-1]+=' '+L[i].strip()
                i+=1
            d=int(re.match(r'\d+',t)[0]) if o else 1;out.append(f'<{tag}'+(f' start="{d}"' if d>1 else '')+'>'+''.join(f'<li>{ligne(x)}</li>' for x in X)+f'</{tag}>');continue
        b=[]  # un paragraphe s'arrête à la ligne vide, ou au début d'une liste écrite juste sous lui
        while i<len(L) and L[i].strip() and not (b and re.match(r'^(- |\d+\.\s+)',L[i])): b.append(L[i].rstrip());i+=1
        out.append('<p>'+ligne(' '.join(b))+'</p>')
    h='\n'.join(out)
    # Plusieurs photos qui se suivent : côte à côte (une galerie), plutôt qu'un long ruban d'images.
    h=re.sub(r'<figure class="ph">.*?</figure>(?:\n<figure class="ph">.*?</figure>)+',lambda m:f'<div class="phs" style="--n:{m.group(0).count("<figure")}">'+m.group(0)+'</div>',h)
    C['html']=h
    # La lecture, section par section (avant le premier titre : « »), en nombre de mots : l'application en tire le temps
    # qu'il faut au moins passer sur chaque section pour la compter comme lue. Les labos, quiz et animations n'y comptent pas.
    M=[];k=''
    for i,b in enumerate(re.split(r'(<h2 id="[^"]*")',h)):
        if b.startswith('<h2 id="'): k=b[8:-1];continue
        t=re.sub(r'<script.*?</script>|<[^>]+>',' ',b,flags=re.S);n=len(re.findall(r'\w+',html.unescape(t)))
        if n or i==0: M.append([k,n])
    C['mots']=M;return C,refs
def site(h):
    """dist/site/ : le même livre, prêt à publier sur un hébergement statique, installable et lisible sans connexion."""
    D=R+'/dist/site/';shutil.rmtree(D,ignore_errors=True);os.makedirs(D+'icons')
    I=['icon.svg','icon-192.png','icon-512.png','maskable-512.png','apple-touch-icon.png']
    for f in I: shutil.copy(R+'/web/icons/'+f,D+'icons/'+f)
    # Chaque adresse d'icône porte l'empreinte de son contenu : une icône redessinée change d'adresse, donc de manifeste,
    # et le navigateur qui compare le manifeste de l'app installée voit qu'il doit la remplacer.
    ic=lambda f:'icons/'+f+'?v='+hashlib.sha256(open(R+'/web/icons/'+f,'rb').read()).hexdigest()[:10]
    h=h.replace('</title>','</title>\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="'+ic('apple-touch-icon.png')+'">\n<meta name="theme-color" content="#fbfcfb">',1)
    MQ=marque()
    M={'id':'./','name':MQ['complet'],'short_name':MQ['nom'],'description':MQ['description'],
       'lang':'fr','dir':'ltr','start_url':'./','scope':'./','display':'standalone','background_color':'#eef1f0','theme_color':'#fbfcfb','categories':['education','books'],
       'icons':[{'src':ic('icon-192.png'),'sizes':'192x192','type':'image/png'},{'src':ic('icon-512.png'),'sizes':'512x512','type':'image/png'},{'src':ic('maskable-512.png'),'sizes':'512x512','type':'image/png','purpose':'maskable'},{'src':ic('icon.svg'),'sizes':'any','type':'image/svg+xml'}],
       'shortcuts':[{'name':'Le livre','url':'./#/livre'},{'name':'Le laboratoire','url':'./#/labo'},{'name':'Les travaux pratiques','url':'./#/tp'}]}
    m=json.dumps(M,ensure_ascii=False,indent=1)
    open(D+'index.html','w').write(h);open(D+'manifest.webmanifest','w').write(m)
    shutil.copy(R+'/dist/booklab-reseaux-tcpip.html',D+'booklab-reseaux-tcpip.html')  # le fichier unique, à télécharger depuis le site
    v=hashlib.sha256((h+m).encode()).hexdigest()[:12]
    F=['./','manifest.webmanifest']+[ic(f) for f in I]
    open(D+'sw.js','w').write(open(R+'/web/sw.js').read().replace('@VERSION@',v).replace('@FICHIERS@',json.dumps(F)))
    return v
def marque():
    """Nom, signature, sous-titre : web/js/livre/marque.js, seule source."""
    t=open(R+'/web/js/livre/marque.js').read();return json.loads(t[t.index('MARQUE = {')+9:t.rindex('}')+1])
def programme():
    """contenu/programme.md : niveaux et séances, dans l'ordre. Le seul endroit qui décide du plan du cours."""
    T=open(R+'/contenu/programme.md').read();T=re.sub(r'<!--.*?-->','',T,flags=re.S);intro=[];N=[];s=None
    for x in T.split('\n'):
        x=x.rstrip()
        if x.startswith('# ') or not x.strip(): continue
        m=re.match(r'^## Niveau (\d+) · (.+)$',x)
        if m: N.append({'n':int(m[1]),'titre':typo(m[2]),'desc':'','seances':[]});s=None;continue
        if x.startswith('## '): raise SystemExit('programme : niveau mal écrit : '+x)
        if not N: intro.append(ligne(x));continue
        if x.startswith('> '): N[-1]['desc']=ligne(x[2:]);continue
        if x.startswith('### '): s={'titre':typo(x[4:].strip()),'objectifs':[]};N[-1]['seances'].append(s);continue
        if s is None: raise SystemExit('programme : ligne hors séance : '+x)
        m=re.match(r'^id: ([\w-]+) · durée: (.+)$',x)
        if m: s['id'],s['duree']=m[1],typo(m[2]);continue
        if x.startswith('- '): s['objectifs'].append(ligne(x[2:]));continue
        m=re.match(r'^(Pratique|Projet du niveau|À construire) : (.*)$',x)
        if m: s[{'Pratique':'pratique','Projet du niveau':'projetNiveau','À construire':'_'}[m[1]]]=ligne(m[2]);continue
        raise SystemExit('programme : ligne inconnue : '+x)
    for n in N:
        for x in n['seances']:
            x.pop('_',None)
            if 'id' not in x: raise SystemExit('programme : séance sans id : '+x['titre'])
    return intro,N
def glossaire(ids):
    """contenu/glossaire.md -> [{id, t, aussi, s, d}] : un terme, ses autres noms, la séance qui l'explique, la définition."""
    f=R+'/contenu/glossaire.md'
    if not os.path.exists(f): return {'intro':'','termes':[]}
    blocs=re.split(r'\n\s*\n',open(f).read().strip());intro=[];T=[]
    plat=lambda s:''.join(c for c in unicodedata.normalize('NFD',s.lower()) if unicodedata.category(c)!='Mn')
    for b in blocs:
        if b.startswith('# '): continue
        m=re.match(r'\*\*(.+?)\*\*(?:\s*\((.+?)\))?\s*·\s*([a-z0-9-]+)\s*\n(.+)$',b,re.S)
        if not m:
            if T: raise SystemExit('contenu/glossaire.md : entrée mal formée : '+b[:60])
            intro.append(ligne(' '.join(b.split())));continue
        if m[3] not in ids: raise SystemExit(f'contenu/glossaire.md : {m[1]} renvoie à une séance inconnue : {m[3]}')
        T.append({'id':re.sub(r'[^a-z0-9]+','-',plat(m[1])).strip('-'),'t':m[1],'aussi':m[2] or '','s':m[3],'d':ligne(' '.join(m[4].split()))})
    T.sort(key=lambda x:plat(x['t']));vus=set()
    for x in T:
        if x['id'] in vus: raise SystemExit('contenu/glossaire.md : terme en double : '+x['t'])
        vus.add(x['id'])
    return {'intro':' '.join(intro),'termes':T}
def main():
    intro,NIV=programme();F={os.path.basename(f)[:-3]:f for f in glob.glob(R+'/contenu/chapitres/*.md')};CH=[];REF={};vus=set();k=0
    for niv in NIV:
        L2=[]
        for x in niv['seances']:
            k+=1;vus.add(x['id'])
            if x['id'] in F:
                c,r=chapitre(F[x['id']]);c.update(x);c['n']=k;CH.append(c);L2.append(c)
                for q in r: REF.setdefault(q,set()).update(r[q])
            else: L2.append(dict(x,n=k,avenir=True))
        niv['chapitres']=L2;del niv['seances']
    for f in F:
        if f not in vus: raise SystemExit(f'contenu/chapitres/{f}.md : séance absente de contenu/programme.md')
    for p in REF['photo']:
        if not any(os.path.exists(f'{R}/web/img/{p}.{x}') for x in ('webp','jpg')): raise SystemExit('photo absente : '+p)
    L={'intro':intro,'parties':NIV,'glossaire':glossaire({c['id'] for c in CH})}
    open(R+'/web/js/livre/contenu.js','w').write('/* Produit par outils/construire.py : modifier contenu/chapitres/ */\nRX.LIVRE = '+json.dumps(L,ensure_ascii=False).replace('\u2028','')+';\n')
    # fichier unique
    W=R+'/web/';h=open(W+'index.html').read();data=lambda p,t:f'data:{t};base64,'+base64.b64encode(open(p,'rb').read()).decode()
    def css(m):
        s=open(W+m[1]).read();return '<style>'+re.sub(r'url\(\.\./(polices/[^)]+)\)',lambda q:f"url({data(W+q[1],'font/woff2' if q[1].endswith('2') else 'font/otf')})",s)+'</style>'
    h=re.sub(r'<link rel="stylesheet" href="([^"]+)">',css,h);h=re.sub(r'<link rel="icon" href="([^"]+)"[^>]*>',lambda m:f'<link rel="icon" href="{data(W+m[1],"image/svg+xml")}">',h);h=re.sub(r'<img class="logo" src="([^"]+)"',lambda m:f'<img class="logo" src="{data(W+m[1],"image/svg+xml")}"',h)
    def js(m):
        s=open(W+m[1]).read()
        if 'contenu.js' in m[1]: s=re.sub(r'img/([\w-]+)\.(jpg|webp)',lambda q:data(f'{W}img/{q[1]}.{q[2]}','image/jpeg' if q[2]=='jpg' else 'image/webp'),s)
        return '<script>'+s.replace('</script','<\\/script')+'</script>'
    h=re.sub(r'<script src="([^"]+)"></script>',js,h)
    # La version : empreinte du contenu, et date de construction. Le fichier téléchargé la compare à version.json, publié avec le site.
    import datetime
    V={'version':hashlib.sha256(h.encode()).hexdigest()[:12],'date':datetime.datetime.now(datetime.timezone.utc).date().isoformat()}
    h=h.replace('<meta charset="utf-8">','<meta charset="utf-8">\n<script>(globalThis.RX = globalThis.RX || {}).VERSION = '+json.dumps(V)+';</script>',1)
    os.makedirs(R+'/dist',exist_ok=True);open(R+'/dist/booklab-reseaux-tcpip.html','w').write(h)
    site(h)
    V.update(fichier='booklab-reseaux-tcpip.html',taille=len(h.encode()));open(R+'/dist/site/version.json','w').write(json.dumps(V))
    print(f"{len(CH)} séances écrites sur {k} ({len(NIV)} niveaux), {sum(len(c['html']) for c in CH)//1000} ko, {len(REF['labo'])} réseaux, {len(REF['tp'])} TP, animations : {', '.join(sorted(REF['anim']))} ; dist {len(h)//1000} ko")
main()

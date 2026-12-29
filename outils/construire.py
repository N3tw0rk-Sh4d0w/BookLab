#!/usr/bin/env python3
"""Construit le livre : contenu/chapitres/*.md -> web/js/livre/contenu.js, puis dist/reseaux-tcpip.html (tout en un seul fichier),
ainsi que dist/site/ : le même livre, installable et lisible sans connexion, à déposer sur un hébergement statique.
Balisage : # titre du chapitre ; « résumé: … » ; ## section ; ### sous-section ; ?? question ; ii info ; !! attention ; xx erreur ;
cc correction apportée au livre ; ee évolution depuis 2013 ; - ou 1. listes ; | tableau | ; ``` code ;
@photo ID | légende ; @bande texte:couche | texte:couche (trame dessinée) ; @anim nom clé=valeur ; @tp id ; @projet questions=N tp=a,b defis=anim:N (fiche de bilan du chapitre) ; @labo réseau clé=valeur (puis une ligne par commande : machine: commande => explication) ; @quiz (? + - =)."""
import re,os,json,html,base64,sys,glob,unicodedata,shlex,shutil,hashlib
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import textes_code
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
esc=lambda s:html.escape(s,quote=False)
def ligne(s):
    codes=[]
    def c(m): codes.append('<code>'+esc(m[1])+'</code>');return f'\x00{len(codes)-1}\x00'
    s=re.sub(r'`([^`]+)`',c,s);s=esc(s)
    s=re.sub(r'\[([^\]]*)\]\((\S+?)\)',lambda m:(f'<a href="{m[2]}"'+('' if m[2].startswith('#') else ' rel="noopener" target="_blank"')+f'>{m[1].strip()}</a>') if m[1].strip() else '',s)
    s=re.sub(r'\*\*(.+?)\*\*',lambda m:'<strong>'+m[1].strip()+'</strong>',s);s=re.sub(r'(?<![\w/])_([^_]+?)_(?![\w/])',r'<em>\1</em>',s);s=re.sub(r'(?<![\w*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\w*])',r'<em>\1</em>',s)
    s=re.sub(r'(\d)\^(\d+)',r'\1<sup>\2</sup>',s);s=typo(s);s=re.sub(r'\x00(\d+)\x00',lambda m:codes[int(m[1])],s);return s
LANG='fr'  # la langue en cours de construction : fr, en, zh
def typo(s):
    if LANG=='zh': return s
    if LANG!='fr': return s.replace("'",'\u2019')
    return re.sub(r'([Cc]ouche|[Cc]hapitre|[ÉEée]tape) (\d)','\\1\u00a0\\2',re.sub(r' ([?!;:»])','\u00a0\\1',s)).replace('« ','«\u00a0').replace("'",'\u2019')
def ident(s,vus):
    t=re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFD',s.lower()).encode('ascii','ignore').decode()).strip('-')[:50] or 's';b=t;k=2
    while t in vus: t=f'{b}-{k}';k+=1
    vus.add(t);return t
TITRES={'fr':{'cc':'Corrigé','ee':'Et en 2026 ?'},'en':{'cc':'Corrected','ee':'And in 2026?'},'zh':{'cc':'更正','ee':'到了 2026 年呢？'}};CL={'ii':'info','!!':'att','xx':'err','cc':'corr','ee':'evo'}
def attrs(s): return ''.join(f' data-{k}="{html.escape(v)}"' for k,v in (x.split('=',1) if '=' in x else (x,'') for x in shlex.split(s)))
CREDITS=json.load(open(R+'/web/img/credits.json')) if os.path.exists(R+'/web/img/credits.json') else {}
def credit(d,x):
    """Le crédit affiché sous une photo. Les .jpg viennent du cours d'origine ; les .webp, de Wikimedia Commons (outils/photos.py)."""
    if x=='jpg': return '<small class="cr">'+{'fr':'Image : cours d\u2019origine d\u2019\u00c9. Lalitte et R. Guichard','en':'Image: original course by \u00c9. Lalitte and R. Guichard','zh':'图片：\u00c9. Lalitte 与 R. Guichard 的原版课程'}[LANG]+', CC BY-NC-SA 2.0</small>'
    c=CREDITS.get(d)
    if not c: raise SystemExit(f'photo {d} : crédit absent de web/img/credits.json (lancer outils/photos.py)')
    dp={'fr':'domaine public','en':'public domain','zh':'公有领域'}[LANG];inc={'fr':'auteur non indiqué','en':'author not stated','zh':'作者不详'}[LANG]
    a=html.escape(c['auteur']);l=html.escape(re.sub(r'(?i)^public domain$',dp,c['licence']));s=html.escape(c['source'])
    if a=='auteur inconnu': a=inc
    ph,via={'fr':('Photo : ',', via '),'en':('Photo: ',', via '),'zh':('照片：','，来自 ')}[LANG]
    return f'<small class="cr">{ph}{a}, <a href="{html.escape(c["lien"] or s)}" target="_blank" rel="noopener license">{l}</a>{via}<a href="{s}" target="_blank" rel="noopener">Wikimedia Commons</a></small>'
def chapitre(f,ids=None):
    """Une séance. ids : les ancres des titres de la version française, dans l'ordre ; une traduction les reprend telles
    quelles (même nombre de titres, dans le même ordre), pour que les liens et la progression valent dans toutes les langues."""
    L=open(f).read().split('\n');C={'id':os.path.basename(f)[:-3],'n':0,'titre':'','resume':'','sections':[],'ancres':[]};out=[];vus=set();i=0;refs={'photo':set(),'anim':set(),'tp':set(),'labo':set()}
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
            x=m[2].strip();h=len(m[1])
            if ids is None: d=ident(x,vus)
            elif len(C['ancres'])<len(ids): d=ids[len(C['ancres'])]
            else: raise SystemExit(f'{f}:{i+1}: plus de titres que dans la version française ({len(ids)})')
            C['ancres'].append(d);out.append(f'<h{h} id="{d}">{ligne(x)}</h{h}>')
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
            T=TITRES[LANG].get(k);m=re.match(r'^\[([^\]]+)\] (.*)',P[0])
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
    if ids is not None and len(C['ancres'])!=len(ids): raise SystemExit(f'{f} : {len(C["ancres"])} titres, la version française en a {len(ids)} (il faut les mêmes, dans le même ordre)')
    h='\n'.join(out)
    # Plusieurs photos qui se suivent : côte à côte (une galerie), plutôt qu'un long ruban d'images.
    h=re.sub(r'<figure class="ph">.*?</figure>(?:\n<figure class="ph">.*?</figure>)+',lambda m:f'<div class="phs" style="--n:{m.group(0).count("<figure")}">'+m.group(0)+'</div>',h)
    C['html']=h
    # La lecture, section par section (avant le premier titre : « »), en nombre de mots : l'application en tire le temps
    # qu'il faut au moins passer sur chaque section pour la compter comme lue. Les labos, quiz et animations n'y comptent pas.
    M=[];k=''
    for i,b in enumerate(re.split(r'(<h2 id="[^"]*")',h)):
        if b.startswith('<h2 id="'): k=b[8:-1];continue
        t=html.unescape(re.sub(r'<script.*?</script>|<[^>]+>',' ',b,flags=re.S));n=mots(t)
        if n or i==0: M.append([k,n])
    C['mots']=M;return C,refs
def mots(t):
    """Le nombre de mots d'un texte. Le chinois ne sépare pas ses mots : deux caractères comptent pour un mot, ce qui
    donne à peu près le même temps de lecture qu'en français."""
    cjk=len(re.findall(r'[\u3400-\u9fff\uf900-\ufaff]',t));return len(re.findall(r'\w+',re.sub(r'[\u3400-\u9fff\uf900-\ufaff]',' ',t)))+(cjk+1)//2
def marque():
    """Nom, signature, sous-titre : web/js/livre/marque.js, seule source."""
    t=open(R+'/web/js/livre/marque.js').read();return json.loads(t[t.index('MARQUE = {')+9:t.rindex('}')+1])
def programme(f):
    """contenu/programme.md : niveaux et séances, dans l'ordre. Le seul endroit qui décide du plan du cours.
    Une traduction (contenu/en/programme.md…) garde les repères du format (« ## Niveau N · », « id: … · durée: … »,
    « Pratique : ») et traduit le reste ; elle doit avoir les mêmes séances, dans le même ordre."""
    T=open(f).read();T=re.sub(r'<!--.*?-->','',T,flags=re.S);intro=[];N=[];s=None
    for x in T.split('\n'):
        x=x.rstrip()
        if x.startswith('# ') or not x.strip(): continue
        m=re.match(r'^## Niveau (\d+) · (.+)$',x)
        if m: N.append({'n':int(m[1]),'titre':typo(m[2]),'desc':'','seances':[]});s=None;continue
        if x.startswith('## '): raise SystemExit(f'{f} : niveau mal écrit : '+x)
        if not N: intro.append(ligne(x));continue
        if x.startswith('> '): N[-1]['desc']=ligne(x[2:]);continue
        if x.startswith('### '): s={'titre':typo(x[4:].strip()),'objectifs':[]};N[-1]['seances'].append(s);continue
        if s is None: raise SystemExit(f'{f} : ligne hors séance : '+x)
        m=re.match(r'^id: ([\w-]+) · durée: (.+)$',x)
        if m: s['id'],s['duree']=m[1],typo(m[2]);continue
        if x.startswith('- '): s['objectifs'].append(ligne(x[2:]));continue
        m=re.match(r'^(Pratique|Projet du niveau|À construire) : (.*)$',x)
        if m: s[{'Pratique':'pratique','Projet du niveau':'projetNiveau','À construire':'_'}[m[1]]]=ligne(m[2]);continue
        raise SystemExit(f'{f} : ligne inconnue : '+x)
    for n in N:
        for x in n['seances']:
            x.pop('_',None)
            if 'id' not in x: raise SystemExit(f'{f} : séance sans id : '+x['titre'])
    return intro,N
def minutes(d):
    """« 1 h 30 », « 45 min » -> minutes (lu sur la version française, la même pour toutes les langues)."""
    h=re.search(r'(\d+)\s*h',d);m=re.search(r'(\d+)\s*min',d);return (int(h[1])*60 if h else 0)+(int(m[1]) if m else 0)
def glossaire(f,ids,base=None):
    """Un glossaire -> {intro, termes: [{id, t, aussi, s, d}]} : un terme, ses autres noms, la séance qui l'explique, la définition.
    base : le glossaire français. Une traduction a les mêmes termes dans le même ordre, et reprend leurs ancres (#/glossaire/ID)."""
    if not os.path.exists(f): return {'intro':'','termes':[]}
    blocs=re.split(r'\n\s*\n',open(f).read().strip());intro=[];T=[]
    plat=lambda s:''.join(c for c in unicodedata.normalize('NFD',s.lower()) if unicodedata.category(c)!='Mn')
    for b in blocs:
        if b.startswith('# '): continue
        m=re.match(r'\*\*(.+?)\*\*(?:\s*\((.+?)\))?\s*·\s*([a-z0-9-]+)\s*\n(.+)$',b,re.S)
        if not m:
            if T: raise SystemExit(f'{f} : entrée mal formée : '+b[:60])
            intro.append(ligne(' '.join(b.split())));continue
        if m[3] not in ids: raise SystemExit(f'{f} : {m[1]} renvoie à une séance inconnue : {m[3]}')
        T.append({'id':re.sub(r'[^a-z0-9]+','-',plat(m[1])).strip('-'),'t':m[1],'aussi':m[2] or '','s':m[3],'d':ligne(' '.join(m[4].split()))})
    if base is not None:
        B=base['ordre']
        if len(B)!=len(T): raise SystemExit(f'{f} : {len(T)} termes, le glossaire français en a {len(B)}')
        for x,b in zip(T,B):
            if x['s']!=b['s']: raise SystemExit(f"{f} : « {x['t']} » ne correspond pas à « {b['t']} » (même ordre que le français)")
            x['id']=b['id']
    O=list(T);T=sorted(T,key=lambda x:plat(x['t']));vus=set()
    for x in T:
        if x['id'] in vus: raise SystemExit(f'{f} : terme en double : '+x['t'])
        vus.add(x['id'])
    return {'intro':' '.join(intro),'termes':T,'ordre':O}
LANGUES=['fr','en','zh']
def livre(L,FR=None):
    """Le livre dans une langue. Une séance qui n'est pas encore traduite garde le texte français, marquée vo (version
    originale) : l'application le dit au lecteur. Rend (livre, chapitres publiés, références, nombre de séances)."""
    global LANG;LANG=L;D=R+'/contenu'+('' if L=='fr' else '/'+L)
    pf=D+'/programme.md' if os.path.exists(D+'/programme.md') else R+'/contenu/programme.md'
    intro,NIV=programme(pf);F={os.path.basename(f)[:-3]:f for f in glob.glob(R+'/contenu/chapitres/*.md')};CH=[];REF={};vus=set();k=0
    if FR:
        a=[x['id'] for n in FR['livre']['parties'] for x in n['chapitres']];b=[x['id'] for n in NIV for x in n['seances']]
        if a!=b: raise SystemExit(f'{pf} : les séances ne sont pas les mêmes que dans contenu/programme.md, ou pas dans le même ordre')
        dur={x['id']:x['duree'] for n in FR['livre']['parties'] for x in n['chapitres']}
    for niv in NIV:
        L2=[]
        for x in niv['seances']:
            k+=1;vus.add(x['id']);x['minutes']=minutes(dur[x['id']] if FR else x['duree'])
            if x['id'] in F:
                t=D+'/chapitres/'+x['id']+'.md'
                if not FR: c,r=chapitre(F[x['id']])
                elif os.path.exists(t): c,r=chapitre(t,FR['ch'][x['id']]['ancres'])
                else: c=json.loads(json.dumps(FR['ch'][x['id']]));c['vo']=True;r={}
                c.update(x);c['n']=k;CH.append(c);L2.append(c)
                for q in r: REF.setdefault(q,set()).update(r[q])
            else: L2.append(dict(x,n=k,avenir=True))
        niv['chapitres']=L2;del niv['seances']
    for f in F:
        if f not in vus: raise SystemExit(f'contenu/chapitres/{f}.md : séance absente de contenu/programme.md')
    if FR:
        for f in glob.glob(D+'/chapitres/*.md'):
            if os.path.basename(f)[:-3] not in F: raise SystemExit(f'{f} : pas de séance française de ce nom')
    for p in REF.get('photo',()):
        if not any(os.path.exists(f'{R}/web/img/{p}.{x}') for x in ('webp','jpg')): raise SystemExit('photo absente : '+p)
    ids={c['id'] for c in CH}
    if not FR: G=glossaire(R+'/contenu/glossaire.md',ids)
    elif os.path.exists(D+'/glossaire.md'): G=glossaire(D+'/glossaire.md',ids,FR['glossaire'])
    else: G=dict(FR['glossaire'],vo=True)
    Lv={'intro':intro,'parties':NIV,'glossaire':{k:v for k,v in G.items() if k!='ordre'}}
    return {'livre':Lv,'ch':{c['id']:c for c in CH},'glossaire':G,'ref':REF,'k':k}
def trad(L):
    """Le dictionnaire de l'interface (web/js/langues/L.js), pour les quelques textes que la construction écrit elle-même."""
    f=R+f'/web/js/langues/{L}.js'
    if L=='fr' or not os.path.exists(f): return {}
    t=open(f).read();return json.loads(t[t.index('= {')+2:t.rindex('}')+1])
def page(L,racine):
    """La page tout-en-un d'une langue : index.html, ses styles, polices, scripts et photos intégrés."""
    W=R+'/web/';h=open(W+'index.html').read();TC=textes_code.fichiers();data=lambda p,t:f'data:{t};base64,'+base64.b64encode(open(p,'rb').read()).decode();D=trad(L)
    def css(m):
        s=open(W+m[1]).read();return '<style>'+re.sub(r'url\(\.\./(polices/[^)]+)\)',lambda q:f"url({data(W+q[1],'font/woff2' if q[1].endswith('2') else 'font/otf')})",s)+'</style>'
    h=re.sub(r'<link rel="stylesheet" href="([^"]+)">',css,h);h=re.sub(r'<link rel="icon" href="([^"]+)"[^>]*>',lambda m:f'<link rel="icon" href="{data(W+m[1],"image/svg+xml")}">',h);h=re.sub(r'<img class="logo" src="([^"]+)"',lambda m:f'<img class="logo" src="{data(W+m[1],"image/svg+xml")}"',h)
    def js(m):
        f=m[1]
        if f=='js/livre/contenu.js' and L!='fr': f=f'js/livre/contenu-{L}.js'
        q=re.match(r'js/langues/(\w+)\.js$',f)
        if q and q[1]!=L: return ''
        s=open(W+f).read()
        if L!='fr' and f in TC: s=textes_code.traduire(s,textes_code.lire(TC[f]),L,f)[0]
        if 'contenu' in f: s=re.sub(r'img/([\w-]+)\.(jpg|webp)',lambda q:data(f'{W}img/{q[1]}.{q[2]}','image/jpeg' if q[2]=='jpg' else 'image/webp'),s)
        return '<script>'+s.replace('</script','<\\/script')+'</script>'
    h=re.sub(r'<script src="([^"]+)"></script>\n?',js,h)
    if L!='fr':
        h=h.replace('<html lang="fr">',f'<html lang="{"zh-Hans" if L=="zh" else L}">',1)
        h=re.sub(r'<title>(.*?)</title>',lambda m:'<title>'+html.escape(D.get(html.unescape(m[1]),html.unescape(m[1])),quote=False)+'</title>',h,count=1)
        h=re.sub(r'<meta name="description" content="([^"]*)">',lambda m:'<meta name="description" content="'+html.escape(D.get(html.unescape(m[1]),html.unescape(m[1])))+'">',h,count=1)
        h=re.sub(r'(<noscript><p[^>]*>)(.*?)(</p></noscript>)',lambda m:m[1]+html.escape(D.get(html.unescape(m[2]),html.unescape(m[2])),quote=False)+m[3],h,count=1)
    return h
def fichier(L): return 'booklab-reseaux-tcpip'+('' if L=='fr' else '-'+L)+'.html'
def main():
    FR=livre('fr');P={'fr':FR}
    for L in LANGUES[1:]: P[L]=livre(L,FR)
    for L in LANGUES:
        n='contenu' if L=='fr' else 'contenu-'+L
        open(R+f'/web/js/livre/{n}.js','w').write(f'/* Produit par outils/construire.py : modifier contenu/{"" if L=="fr" else L+"/"}chapitres/ */\nRX.poserLivre({json.dumps(L)}, '+json.dumps(P[L]['livre'],ensure_ascii=False).replace('\u2028','')+');\n')
    # Une page par langue ; la version (empreinte et date) est commune à toutes : c'est le même BookLab.
    import datetime
    H={L:page(L,'' if L=='fr' else '../') for L in LANGUES}
    V={'version':hashlib.sha256(''.join(H[L] for L in LANGUES).encode()).hexdigest()[:12],'date':datetime.datetime.now(datetime.timezone.utc).date().isoformat()}
    def poser(h,L,racine): return h.replace('<meta charset="utf-8">','<meta charset="utf-8">\n<script>(globalThis.RX = globalThis.RX || {}).VERSION = '+json.dumps(V)+'; RX.LANGUE_PAGE = '+json.dumps(L)+'; RX.RACINE = '+json.dumps(racine)+'; RX.FICHIER = '+json.dumps(fichier(L))+';</script>',1)
    os.makedirs(R+'/dist',exist_ok=True)
    for L in LANGUES: open(R+'/dist/'+fichier(L),'w').write(poser(H[L],L,''))
    site({L:poser(H[L],L,'' if L=='fr' else '../') for L in LANGUES})
    # version.json : ce que l'application demande au site, connectée, pour savoir s'il existe plus récent qu'elle. Avec la
    # taille de chaque page (annoncée avant de télécharger) et les nouveautés dans chaque langue (montrées dans l'avis).
    NV=marque().get('nouveautes',[])
    V.update(fichier=fichier('fr'),taille=len(H['fr'].encode()),tailles={L:len(H[L].encode()) for L in LANGUES},
             nouveautes={L:[trad(L).get(t) or t for t in NV] for L in LANGUES})
    open(R+'/dist/site/version.json','w').write(json.dumps(V,ensure_ascii=False))
    CH=FR['ch'];REF=FR['ref']
    print(f"{len(CH)} séances écrites sur {FR['k']} ({len(FR['livre']['parties'])} niveaux), {sum(len(c['html']) for c in CH.values())//1000} ko, {len(REF['labo'])} réseaux, {len(REF['tp'])} TP, animations : {', '.join(sorted(REF['anim']))} ; dist {len(H['fr'])//1000} ko")
    for L in LANGUES[1:]:
        t=[c for c in P[L]['ch'].values() if not c.get('vo')];print(f"{L} : {len(t)} séances traduites sur {len(CH)}, glossaire {'traduit' if not P[L]['glossaire'].get('vo') else 'en français'}")
def partage(L,MQ):
    """Les balises og: d'une page du site : la carte (image, titre, phrase) que WhatsApp et les autres affichent sous un lien partagé.
    Posées tout en haut de la page, car ces robots n'en lisent que le début, et avec des adresses complètes, qu'ils exigent.
    L'adresse de l'image porte son empreinte : une image redessinée n'est pas confondue avec l'ancienne."""
    D=trad(L);t=lambda x:D.get(x) or x;S=MQ['site'];f=f'apercu-{L}.png'
    v=hashlib.sha256(open(R+'/web/partage/'+f,'rb').read()).hexdigest()[:10]
    B={'og:type':'website','og:site_name':MQ['nom'],'og:locale':{'fr':'fr_FR','en':'en_US','zh':'zh_CN'}[L],'og:url':S+('' if L=='fr' else L+'/'),
       'og:title':t(MQ['complet']),'og:description':('' if L=='zh' else ' ').join(map(t,MQ['accroche']+[MQ['sousTitre']])),
       'og:image':f'{S}partage/{f}?v={v}','og:image:type':'image/png','og:image:width':'1200','og:image:height':'630','og:image:alt':t(MQ['complet'])}
    return '\n'.join(f'<meta property="{k}" content="{html.escape(x)}">' for k,x in B.items())+'\n<meta name="twitter:card" content="summary_large_image">'
def site(H):
    """dist/site/ : le même livre, prêt à publier sur un hébergement statique, installable et lisible sans connexion.
    Le français à la racine, les autres langues dans en/, zh/ ; un seul manifeste et un seul service worker pour tout le site."""
    D=R+'/dist/site/';shutil.rmtree(D,ignore_errors=True);os.makedirs(D+'icons')
    I=['icon.svg','icon-192.png','icon-512.png','maskable-512.png','apple-touch-icon.png']
    for f in I: shutil.copy(R+'/web/icons/'+f,D+'icons/'+f)
    shutil.copytree(R+'/web/partage',D+'partage')  # les images de partage (outils/apercu.py)
    # Chaque adresse d'icône porte l'empreinte de son contenu : une icône redessinée change d'adresse, donc de manifeste,
    # et le navigateur qui compare le manifeste de l'app installée voit qu'il doit la remplacer.
    ic=lambda f:'icons/'+f+'?v='+hashlib.sha256(open(R+'/web/icons/'+f,'rb').read()).hexdigest()[:10]
    MQ=marque()
    M={'id':'./','name':MQ['complet'],'short_name':MQ['nom'],'description':MQ['description'],
       'lang':'fr','dir':'ltr','start_url':'./','scope':'./','display':'standalone','background_color':'#eef1f0','theme_color':'#fbfcfb','categories':['education','books'],
       'icons':[{'src':ic('icon-192.png'),'sizes':'192x192','type':'image/png'},{'src':ic('icon-512.png'),'sizes':'512x512','type':'image/png'},{'src':ic('maskable-512.png'),'sizes':'512x512','type':'image/png','purpose':'maskable'},{'src':ic('icon.svg'),'sizes':'any','type':'image/svg+xml'}],
       'shortcuts':[{'name':'Le livre','url':'./#/livre'},{'name':'Le laboratoire','url':'./#/labo'},{'name':'Les travaux pratiques','url':'./#/tp'}]}
    m=json.dumps(M,ensure_ascii=False,indent=1)
    for L,h in H.items():
        r='' if L=='fr' else '../'
        h=h.replace('</title>','</title>\n<link rel="manifest" href="'+r+'manifest.webmanifest">\n<link rel="apple-touch-icon" href="'+r+ic('apple-touch-icon.png')+'">\n<meta name="theme-color" content="#fbfcfb">',1)
        h=h.replace('</title>','</title>\n'+partage(L,MQ),1)
        os.makedirs(D+('' if L=='fr' else L+'/'),exist_ok=True);open(D+('' if L=='fr' else L+'/')+'index.html','w').write(h)
        shutil.copy(R+'/dist/'+fichier(L),D+fichier(L))  # le fichier unique, à télécharger depuis le site
    open(D+'manifest.webmanifest','w').write(m)
    v=hashlib.sha256((''.join(H.values())+m).encode()).hexdigest()[:12]
    F=['manifest.webmanifest']+[ic(f) for f in I]  # les pages : celle de la langue lue, demandée par la page elle-même (installer.js)
    open(D+'sw.js','w').write(open(R+'/web/sw.js').read().replace('@VERSION@',v).replace('@FICHIERS@',json.dumps(F)))
    return v
main()

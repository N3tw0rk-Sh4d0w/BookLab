import re,html,sys,os
from lxml import etree
from collections import defaultdict
src=open('x/livre.xml',encoding='utf8',errors='replace').read()
src=re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]','',src)
t=etree.fromstring(src.encode(),etree.XMLParser(recover=True,huge_tree=True))
fonts={}
out=[]
def inner(e):
    s=etree.tostring(e,encoding='unicode',with_tail=False)
    s=re.sub(r'^<text[^>]*>|</text>$','',s)
    s=re.sub(r'<a href="(http[^"]*)"[^>]*>(.*?)</a>',r'[\2](\1)',s)
    s=re.sub(r'</?a[^>]*>','',s)
    s=re.sub(r'(\s*)<b>(\s*)(.*?)(\s*)</b>',lambda m:(m[1]+m[2]+'**'+m[3]+'**'+m[4]) if m[3].strip() else m[0].replace('<b>','').replace('</b>',''),s)
    s=re.sub(r'<i>(\s*)(.*?)(\s*)</i>',r'\1_\2_\3',s)
    return html.unescape(re.sub(r'<[^>]+>','',s))
imgs_used={}
for pg in t.iter('page'):
    n=int(pg.get('number'))
    for f in pg.iter('fontspec'): fonts[f.get('id')]=(int(f.get('size')),f.get('family'),f.get('color'))
    if n<5: continue
    items=[]
    for e in pg:
        if e.tag=='text':
            top,left,w,h=[int(float(e.get(k))) for k in('top','left','width','height')]
            if top<70 or top>1215: continue
            if not ''.join(e.itertext()).strip(): continue
            items.append([top,left,w,h,'t',e.get('font'),e])
        elif e.tag=='image':
            top,left,w,h=[int(float(e.get(k))) for k in('top','left','width','height')]
            if w<5 or h<3 or (w<=30 and h<=30): continue
            kind='icon' if (w in(52,) ) and h<=52 else 'img'
            items.append([top,left,w,h,kind,os.path.basename(e.get('src')),None])
    items.sort(key=lambda i:(i[0],i[1]))
    # regroupe en lignes
    out.append(('page',n))
    lines=[];
    for it in items:
        if it[4]!='t': lines.append([it]);continue
        for L in lines[-6:]:
            if L[0][4]=='t' and abs((L[0][0]+L[0][3]/2)-(it[0]+it[3]/2))<7: L.append(it);break
        else: lines.append([it])
    for L in lines:
        L.sort(key=lambda i:i[1])
        if L[0][4]=='icon': continue
        if L[0][4]=='img': out.append(('img',L[0][5],L[0][2],L[0][3]));continue
        big=max(L,key=lambda i:fonts[i[5]][0]); sz,fam,col=fonts[big[5]]
        cols=[fonts[i[5]][2] for i in L]; c0=max(set(cols),key=cols.count)
        mono=all('Courier' in fonts[i[5]][1] for i in L)
        s='';prev=None
        for i in L:
            x=inner(i[6])
            if 'Courier' in fonts[i[5]][1] and not mono and x.strip(): x='`'+x.strip()+'`'
            if prev is not None:
                gap=i[1]-prev
                s+=('  |  ' if gap>14 else (' ' if gap>2 else ''))
            s+=x; prev=i[1]+i[2]
        s=s.strip() if not mono else s.rstrip()
        k='p'
        if sz>=29: k='h1'
        elif sz>=25: k='h2'
        elif sz>=20: k='h3'
        elif sz==17 and col=='#1877d5': k='h4'
        elif L[0][1]>=100 and L[0][1]<=110 and c0 in('#5d90b5','#7d9b0a','#da5e0f','#be0b0b','#145ac1'):
            k={'#5d90b5':'?','#145ac1':'?','#7d9b0a':'i','#da5e0f':'!','#be0b0b':'x'}[c0]
        elif mono: k='code'
        elif L[0][1] in range(94,101): k='li'
        out.append((k,s,L[0][0],L[0][1],prev))
# sortie
res=[];last=None
for o in out:
    if o[0]=='page': res.append(f'\n<<p{o[1]}>>');last=None if last is None else (last[0],-99,last[2]);continue
    if o[0]=='img': res.append(f'\n[[img {o[1]} {o[2]}x{o[3]}]]');last=None;continue
    k,s,top,left,right=o
    if k in('h1','h2','h3','h4'):
        s=re.sub(r'[*_]{2,}|^_|_$','',s).strip('*_ ')
        if last and last[0]==k and abs(top-last[1])<45: res[-1]+=' '+s
        else: res.append('\n'+{'h1':'# ','h2':'## ','h3':'### ','h4':'#### '}[k]+s)
        last=(k,top,right);continue
    if last and last[0]==k and k!='code':
        gap=top-last[1]; first=len(re.split(r'\s',s)[0])*7
        if k!='li' and (gap<20 or gap<0) and last[2]+first>835-(0): res[-1]+=' '+s;last=(k,top,right);continue
        if k=='li' and left>=94 and last[2]+first>835 : res[-1]+=' '+s;last=(k,top,right);continue
        if k in '?i!x' and gap<20: res[-1]+=' '+s;last=(k,top,right);continue
        sep='' if gap<20 or k=='li' else '\n'
    else: sep='\n'
    pre={'p':'','li':'- ','code':'    ','?':'?? ','i':'ii ','!':'!! ','x':'xx '}[k]
    res.append(sep+pre+s); last=(k,top,right)
open('livre.md','w').write('\n'.join(res))

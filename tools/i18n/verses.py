import json, re, urllib.request, os, time
R=json.load(open('refs.json')); BK=R['BK']
names=[b['n'] for b in BK]
TR={'es':'valera','pt':'almeida','ru':'synodal','fr':'ls1910'}
os.makedirs('gb',exist_ok=True)
def get(url,fn):
    p='gb/'+fn
    if not os.path.exists(p):
        for i in range(4):
            try:
                d=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 curl/8'}),timeout=30).read(); open(p,'wb').write(d); break
            except Exception as e: print('retry',url,e); time.sleep(2)
    return json.load(open(p))
def kjv(bi,c):
    d=json.load(open('../../www/bible/kjv/%s.json'%BK[bi]['c']))
    return d['chapters'][c-1]
def clean(s):
    s=re.sub(r'\s+',' ',s).strip()
    s=re.sub(r'\s+([,.])',r'\1',s)
    return s
def synps(c,v):
    if c<=8 or c>=148: return c,v
    if c in (9,10): return 9, v if c==9 else v+ (len(kjv(18,9)))  # approx
    if 11<=c<=113: return c-1,v
    if c==114: return 113,v
    if c==115: return 113,v+8
    if c==116: return (114,v) if v<=9 else (115,v-9)
    if 117<=c<=146: return c-1,v
    if c==147: return (146,v) if v<=11 else (147,v-11)
def books(l):
    d=get('https://api.getbible.net/v2/%s/books.json'%TR[l],'%s_books.json'%TR[l])
    out=[]
    for i in range(66):
        x=d[str(i+1)] if isinstance(d,dict) else d[i]
        out.append(clean(x['name']))
    return out
res={}
for l,tr in TR.items():
    bn=books(l); res[l]={'books':bn,'verses':{}}
    for ref in R['refs']:
        m=re.match(r'^(.+?) (\d+):(\d+)(?:-(\d+))?$',ref); name=m.group(1); c=int(m.group(2)); v1=int(m.group(3)); v2=int(m.group(4) or v1)
        bi=names.index('Psalms' if name=='Psalm' else name)
        cc=c; vs=list(range(v1,v2+1)); off=0
        if bi==18:
            if l=='ru':
                cc,_=synps(c,v1); vs=[synps(c,v)[1] for v in vs]
            ch=get('https://api.getbible.net/v2/%s/%d/%d.json'%(tr,bi+1,cc),'%s_%d_%d.json'%(tr,bi+1,cc))
            if l in('ru','fr') and c not in (9,10,114,115,116,147):
                off=len(ch['verses'])-len(kjv(bi,c))
                if off<0 or off>2: print('WARN off',l,ref,off); off=max(0,min(off,2))
        ch=get('https://api.getbible.net/v2/%s/%d/%d.json'%(tr,bi+1,cc),'%s_%d_%d.json'%(tr,bi+1,cc))
        V={x['verse']:clean(x['text']) for x in ch['verses']}
        vs=[v+off for v in vs]
        txt=' '.join(V.get(v,'') for v in vs).strip()
        lref='%s %d:%d%s'%(bn[bi],cc,vs[0],('-%d'%vs[-1]) if len(vs)>1 else '')
        res[l]['verses'][ref]=[lref,txt]
json.dump(res,open('verses_l10n.json','w'),ensure_ascii=False,indent=1)
for l in res:
    print('==',l, res[l]['books'][:3], res[l]['books'][18])
    for r,(a,b) in res[l]['verses'].items():
        if 'Ps' in r: print(r,'=>',a,'|',b[:90])

# Beyond check.py: the second answer equals the first; "at least N" is never too many and always comes with its scope; an exact number is right.   python3 -I check2.py <repo> <answers of ask.mjs>
import sys,re,json,subprocess,os,collections
repo=sys.argv[1]; A=json.load(open(sys.argv[2])); by={}; c=collections.Counter(); ex=[]
for x in A:
    k=(x['name']); n=[l for l in x['notes'] if l.startswith('calls of')]
    if x['r']==0: by[k]=n
    elif k in by: c['asked twice']+=1; c['second answer differs']+= by[k]!=n; (by[k]!=n and ex.append((k,by[k][0][:300],n[0][:300])))
key=lambda s:s.replace('_','').lower(); names={key(x['name']) for x in A}; at=collections.defaultdict(set)
for p in subprocess.run(['git','ls-files','-z','-c','-o','--exclude-standard'],cwd=repo,capture_output=True).stdout.decode().split('\0'):
    f=os.path.join(repo,p)
    if not p or os.path.islink(f) or not os.path.isfile(f): continue
    for i,l in enumerate(open(f,'rb').read().split(b'\n'),1):
        for m in re.finditer(rb'[A-Za-z0-9_]+',l):
            k=key(m[0].decode())
            if k in names: at[k].add(f'{p}:{i}')
for x in A:
    n=next((l for l in x['notes'] if l.startswith('calls of')),None)
    if not n or x['r']: continue
    m=re.search(r'the name also stands in the text in (at least )?(\d+) other places?(?:, written in another way in (\d+) of them)?',n); scope='only indexed files that the name leads to were searched' in n
    if not m: continue
    real=int(m[2])-int(m[3] or 0); rest=at[key(x['name'])]-set(x['listed'])
    c['at least' if m[1] else 'exact']+=1
    bad = real>len(rest) or (m[1] and not scope and not x['more']) or (not m[1] and (scope or real!=len(rest)))
    if bad: c['WRONG']+=1; ex.append((x['name'],n[:400],sorted(rest)[:6]))
print(os.path.basename(repo),dict(c)); [print('   ',e) for e in ex[:3]]

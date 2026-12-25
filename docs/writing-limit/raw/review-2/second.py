# An own calculation of the sizes, written from SPEC.md 5.1 to 5.5 (with the later corrections named in the reports), not from the code.
#   python3 -I second.py PROJECT DUMP.jsonl
import json, re, subprocess, sys, unicodedata
from collections import Counter
proj, dump = sys.argv[1:3]
def git(*a, inp=None): return subprocess.run(["git","-C",proj,*a],input=inp,stdout=subprocess.PIPE,check=True).stdout
# scripts without spaces, by block (enough for source code)
DENSE=[(0x2E80,0x2FD5),(0x3005,0x3007),(0x3021,0x302F),(0x3031,0x303F),(0x3041,0x309F),(0x30A0,0x30FF),(0x3105,0x312F),(0x3131,0x318E),(0x31A0,0x31FF),(0x3400,0x4DBF),(0x4E00,0x9FFF),(0xAC00,0xD7A3),(0x0E01,0x0E3A),(0x0E40,0x0E5B),(0x0E81,0x0EDF),(0x1000,0x109F),(0x1780,0x17F9),(0x1100,0x11FF),(0xF900,0xFAFF),(0xFF66,0xFF9F),(0x20000,0x323AF)]
dense=lambda c: ord(c)>=0xE00 and any(a<=ord(c)<=b for a,b in DENSE)
WS=set("\t\n\v\f\r \u00a0\u1680\u2028\u2029\u202f\u205f\u3000\ufeff")|{chr(c) for c in range(0x2000,0x200b)}
def word(c): return c in "_$" or unicodedata.category(c)[0] in "LMN"
def units(s):
    n=0; run=[]  # run: list of [isdense,len]
    def end():
        nonlocal run
        r=sum(-(-l//2) if d else -(-l//16) for d,l in run); run=[]; return r
    for c in s:
        if word(c):
            d=dense(c)
            if run and run[-1][0]==d: run[-1][1]+=1
            else: run.append([d,1])
        else:
            n+=end()
            if c not in WS: n+=1
    return n+end()
CODEEXT="ts tsx js jsx mjs cjs mts cts java kt kts swift c h cc cpp hpp cs go rs scala php css scss less dart zig proto".split()
HASH="rb sh bash zsh pl r ex exs yaml yml toml tf ps1".split()
def klass(p, existed):
    parts=p.split("/"); base=parts[-1]; dirs=parts[:-1]; ext=base.rsplit(".",1)[1] if "." in base else ""
    if set(dirs)&{"node_modules","vendor","third_party"}: return "vendored"
    if base in "package-lock.json npm-shrinkwrap.json yarn.lock pnpm-lock.yaml bun.lock bun.lockb Cargo.lock poetry.lock uv.lock Pipfile.lock go.sum Gemfile.lock composer.lock go.work.sum".split(): return "lock"
    if existed and (re.search(r"\.min\.(js|css)$|\.map$|\.snap$|\.pb\.go$|_pb2(_grpc)?\.py$|\.generated\.[A-Za-z0-9]+$",base) or set(dirs)&{"generated","__generated__","__snapshots__"}): return "generated"
    low=base.lower()
    if base!="CMakeLists.txt" and "." in base and low.rsplit(".",1)[1] in ("md","mdx","rst","txt","adoc"): return "docs"
    if "." not in base and re.match(r"(license|notice|copying|changelog|authors)",low): return "docs"
    if set(dirs)&{"test","tests","__tests__","spec","specs","e2e"} or re.search(r"\.(test|spec)\.[A-Za-z0-9]+$|_test\.(py|go|rb)$|Tests?\.(java|kt|cs)$",base) or re.match(r"test_.+\.py$",base) or base=="conftest.py": return "test"
    if ext in ("csv","tsv","jsonl","ndjson","svg","ipynb","xml") or set(dirs)&{"fixture","fixtures","testdata"}: return "data"
    if ext in ("json","yaml","yml","toml","ini","cfg","conf","properties","plist","env") or base in ("Dockerfile","Makefile",".gitignore",".gitattributes",".editorconfig","go.mod","go.work",".gitmodules","Pipfile") or re.match(r"\.[^/]+rc$",base) or re.match(r"requirements.*\.in$",base): return "config"
    return "code"
def pyopen(s):
    q=None;i=0
    while i<len(s):
        if q:
            j=s.find(q,i)
            if j<0: return q
            i=j+3;q=None
        elif s[i:i+3] in ('"""',"'''"): q=s[i:i+3]; i+=3
        elif s[i]=="#": return None
        elif s[i] in "\"'":
            e=s[i]; i+=1
            while i<len(s) and s[i]!=e: i+=2 if s[i]=="\\" else 1
            i+=1
        else: i+=1
    return q
def comments(p, lines):
    base=p.split("/")[-1]; ext=base.rsplit(".",1)[1] if "." in base else ""
    if ext in CODEEXT: mark,blocks="//",[("/*","*/")]
    elif ext in ("py","pyi"): mark,blocks="#",[('"""','"""'),("'''","'''")]
    elif ext in HASH or base in ("Dockerfile","Makefile","CMakeLists.txt"): mark,blocks="#",[]
    elif ext in ("sql","lua","hs","elm"): mark,blocks="--",[]
    elif ext in ("html","htm","vue","svelte","xml"): mark,blocks=None,[("<!--","-->")]
    else: return [False]*len(lines)
    out=[]; close=None; instr=False
    for i,l in enumerate(lines):
        s=l.strip(); r=None
        if (i==0 and s.startswith("#!")) or (not s and not close): out.append(False); continue
        while r is None:
            if close:
                j=s.find(close)
                if j<0: r=not instr; break
                s=s[j+len(close):].lstrip(); close=None
                if not s and not instr: r=True; break
            if not instr:
                if mark and s.startswith(mark): r=True; break
                b=next((b for b in blocks if s.startswith(b[0])),None)
                if b: s=s[len(b[0]):]; close=b[1]; continue
            close=pyopen(s) if ext in ("py","pyi") else None
            instr=close is not None; r=False
        out.append(r)
    return out
key=lambda l:"".join(c for c in l if c not in WS)
def text(b): return None if len(b)>5_000_000 or b"\0" in b[:8000] else b.decode("utf-8","replace")
def surplus(a,b):
    left=Counter(b); keep=[]
    for x in a:
        if left[x]>0: left[x]-=1; keep.append(False)
        else: keep.append(True)
    return keep
def runs(keys,flags):
    out=[];prev=False
    for i,f in enumerate(flags):
        if f:
            if not prev: out.append([])
            out[-1].append(i)
        prev=f
    return out
def says(ks): return re.sub(r",(?=[)\]}])","","".join(ks)).replace("'",'"')
def one(sha):
    raw=git("diff-tree","-r","-z","--raw","--no-abbrev","--no-renames",sha+"^",sha).split(b"\0")[:-1]
    per={}; ids=[]
    for i in range(0,len(raw),2):
        om,nm,oo,no,_=raw[i][1:].decode().split(" "); p=raw[i+1].decode("utf-8","replace")
        o=oo if om.startswith("100") else None; n=no if nm.startswith("100") else None
        if o or n: ids.append((p,o,n))
    want=[x for t in ids for x in t[1:] if x]; blob={}
    if want:
        out=git("cat-file","--batch",inp=("\n".join(want)+"\n").encode()); at=0
        for w in want:
            e=out.index(b"\n",at); size=int(out[at:e].split()[2]); blob[w]=out[e+1:e+1+size]; at=e+2+size
    for p,o,n in sorted(ids):
        if o and n and o==n: continue
        a=text(blob[o]) if o else None; b=text(blob[n]) if n else None
        if a is None and b is None: continue
        per.setdefault(klass(p,o is not None),[]).append((p,(a or "").split("\n") if a is not None else [],(b or "").split("\n") if b is not None else []))
    res={}; com=0
    for c,fs in per.items():
        def flat(side):
            r=[]
            for fi,f in enumerate(fs):
                cm=comments(f[0],f[side])
                for i,l in enumerate(f[side]):
                    if key(l): r.append((fi,key(l),l,cm[i]))
            return r
        A,B=flat(1),flat(2)
        ga=surplus([x[1] for x in A],[x[1] for x in B]); gb=surplus([x[1] for x in B],[x[1] for x in A])
        add=rem=0
        for fi in range(len(fs)):
            ia=[i for i,x in enumerate(A) if x[0]==fi]; ib=[i for i,x in enumerate(B) if x[0]==fi]
            ra=[[ia[j] for j in r] for r in runs(None,[ga[i] for i in ia])]; rb=[[ib[j] for j in r] for r in runs(None,[gb[i] for i in ib])]
            sa=[says([A[i][1] for i in r]) for r in ra]; sb=[says([B[i][1] for i in r]) for r in rb]
            for r,k in zip(rb,surplus(sb,sa)):
                if k:
                    for i in r:
                        u=units(B[i][2]); add+=u
                        if c=="code" and B[i][3]: com+=u
            for r,k in zip(ra,surplus(sa,sb)):
                if k: rem+=sum(units(A[i][2]) for i in r)
        res[c]=(add,rem)
    return res,com
same=n=0
for l in open(dump):
    d=json.loads(l); n+=1
    r,com=one(d["sha"])
    mine={c:v for c,v in r.items() if v!=(0,0)}
    theirs={c:(v["added"],v["removed"]) for c,v in d["size"].items() if c!="binary" and (v["added"] or v["removed"])}
    nc=r.get("code",(0,0))[0]-com
    cnt=nc+max(0,com-int(0.15*nc+0.5))+sum(d["charges"].values())
    if mine==theirs and com==d["comments"] and nc==d["code_nc"] and cnt==d["counted"]: same+=1
    else: print("DIFF",d["sha"][:10],d["title"][:50],mine,theirs,com,d["comments"],cnt,d["counted"])
print(proj.split("/")[-1],"commits",n,"same",same)

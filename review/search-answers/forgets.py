# Names defined in Ruby, Python, PHP or JS files that stand in one place of the indexed files, and are used in files that are not indexed (templates, Rake files).
# Asks each twice with the command line and compares the answers.   python3 -I forgets.py <cli.ts> <repo> <db> <how many>
import sys, os, re, subprocess, collections
cli, repo, db, n = sys.argv[1:4] + [int(sys.argv[4])]
IDX = {'ts','tsx','js','jsx','mjs','cjs','py','go','rs','java','kt','rb','php','cs','c','h','cpp','swift','scala','md','markdown','mdx','json','yaml','yml','toml','sql','sh','css','scss','html','txt','xml','rst','pyi','proto','graphql','gradle','mod','cfg','ini'}
ins, out, d = collections.Counter(), collections.defaultdict(list), {}
for p in subprocess.run(['git','ls-files','-z'],cwd=repo,capture_output=True).stdout.decode().split('\0'):
    f = os.path.join(repo,p)
    if not p or os.path.islink(f) or not os.path.isfile(f) or os.path.getsize(f) > 400000: continue
    b = open(f,'rb').read()
    if 0 in b: continue
    e = p.rsplit('/')[-1].rsplit('.',1); e = e[1].lower() if len(e) > 1 else ''
    for i, l in enumerate(b.split(b'\n'), 1):
        for w in re.findall(rb'[A-Za-z_]\w*', l):
            w = w.decode()
            if e in IDX: ins[w] += 1
            else: out[w].append(f'{p}:{i}')
        if e in ('rb','py','php','js') and '/spec/' not in p and 'test' not in p:
            m = re.match(rb'\s*(?:def|(?:public |static )*function)\s+(?:self\.)?([a-z]\w{6,})', l)
            if m: d[m[1].decode()] = f'{p}:{i}'
L = sorted(w for w in d if ins[w] == 1 and out[w]); print(len(L), 'such names')
for q in ('first','second'): 
    for w in L[:n] if q == 'first' else L[:n]:
        t = subprocess.run(['node','--no-warnings',cli,'--repo',repo,'--db',db,'pack',f'what calls {w}()?'],capture_output=True,text=True).stdout.split('\n')
        print(f'--- {q}: {w}, defined {d[w]}, used in {len(out[w])} places: {out[w][:3]}\n   ', next((l for l in t if l.startswith(('calls of','match:'))), '?')[:640])

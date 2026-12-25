# Names to ask about: words of the code files, half of them such that stand once, the rest from all.  python3 -I names.py <repo> <how many> <out.json>
import sys, re, json, subprocess, collections, random, os
repo, n, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]; random.seed(5)
CODE = {'py','js','ts','tsx','jsx','go','rs','java','kt','kts','cs','c','h','cc','cpp','hpp','rb','php','swift','scala'}
cnt, first = collections.Counter(), {}
for p in subprocess.run(['git','ls-files','-z'],cwd=repo,capture_output=True).stdout.decode().split('\0'):
    f = os.path.join(repo, p)
    if not p or os.path.islink(f) or not os.path.isfile(f): continue
    b = open(f,'rb').read()
    if 0 in b: continue
    for m in re.finditer(rb'[A-Za-z_][A-Za-z0-9_]{3,}', b):
        w = m[0].decode(); k = w.replace('_','').lower(); cnt[k] += 1
        if p.rsplit('.',1)[-1] in CODE and re.search('[a-z][A-Z]|[a-z]_[a-z]', w): first.setdefault(k, w)
once = sorted(w for k, w in first.items() if cnt[k] == 1); few = sorted(w for k, w in first.items() if cnt[k] > 1)
random.shuffle(once); random.shuffle(few); a = once[:n//2]; a += few[:n-len(a)]; random.shuffle(a); json.dump(a, open(out,'w')); print(os.path.basename(repo), 'names that stand once', len(once), 'more often', len(few), 'asked', len(a))

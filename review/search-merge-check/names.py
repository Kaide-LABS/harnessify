# 400 names: a third stand once, a third stand 2-4 times with one place in a file that is no code (template, page, text), the rest any.   python3 -I names.py <repo> <out.json>
import sys, re, json, subprocess, collections, random, os
repo, out = sys.argv[1:]; random.seed(2412); CODE = set('py js ts tsx jsx mjs go rs java kt cs c h cc cpp hpp rb php'.split())
n = collections.Counter(); first = {}; outside = set()
for p in subprocess.run(['git','ls-files','-z'], cwd=repo, capture_output=True).stdout.decode().split('\0'):
    f = os.path.join(repo, p)
    if not p or os.path.islink(f) or not os.path.isfile(f): continue
    code = p.rsplit('.', 1)[-1] in CODE
    for m in re.finditer(rb'[A-Za-z_][A-Za-z0-9_]{3,}', open(f, 'rb').read()):
        w = m[0].decode(); k = w.replace('_', '').lower(); n[k] += 1
        if not code: outside.add(k)
        elif len(k) > 3 and re.search('[a-z][A-Z]|[a-z]_[a-z]', w): first.setdefault(k, w)
a = [w for k, w in first.items() if n[k] == 1]; b = [w for k, w in first.items() if 2 <= n[k] <= 4 and k in outside]; [random.shuffle(l) for l in (a, b)]
pick = a[:134] + b[:133]; rest = sorted(set(first.values()) - set(pick)); pick += random.sample(rest, min(400 - len(pick), len(rest))); random.shuffle(pick)
json.dump(pick, open(out, 'w')); print(os.path.basename(repo), 'once', len(a[:134]), 'also outside the code', len(b[:133]), 'asked', len(pick))

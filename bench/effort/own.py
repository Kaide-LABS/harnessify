#!/usr/bin/env python3
"""Free: the project's own tests as they were before the fix, on the start state and on each result.
  own.py base [ID...]  -> which of them pass on the untouched start state, 3 times (docs/effort-test/own-base.json)
  own.py runs          -> for each run of runs.jsonl: which of those fail on the result (docs/effort-test/own.jsonl)"""
import sys, os, json, subprocess, shutil, re, time, glob
import xml.etree.ElementTree as ET
from screen import tree, git, run_tests, W, HERE, REPOS
ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = ROOT + '/docs/effort-test'
T = {t['id']: t for t in json.load(open(OUT + '/tasks.json'))}
def files(t):
    g = {'harnessify': r'^src/.*\.test\.ts$', 'kstack': r'^(src|bench)/.*\.test\.ts$'}[t['repo']]
    return [f for f in git(t['repo'], 'ls-tree', '-r', '--name-only', t['fix'] + '^').decode().split('\n') if re.search(g, f)]
def suite(d, fs, limit=1500):
    p = subprocess.run([sys.executable, HERE + '/sandbox.py', d, '--', 'timeout', '-k', '5', str(limit), 'node', '--no-warnings', '--test', '--test-concurrency=4', '--test-reporter=junit', *fs], capture_output=True)
    x = p.stdout.decode(errors='replace'); x = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]|&#x?[0-9a-fA-F]+;', '?', x[x.find('<?xml'):])
    if '</testsuites>' not in x: return None
    out = {}
    def walk(n, pre):
        for c in n:
            if c.tag == 'testsuite': walk(c, pre + c.get('name', '') + ' > ')
            elif c.tag == 'testcase' and c.find('skipped') is None:
                f = (c.get('file') or '').replace('/home/user/work/', ''); k = f'{f} :: {pre}{c.get("name", "")}'
                out[k] = out.get(k, True) and c.find('failure') is None and c.find('error') is None
    walk(ET.fromstring(x), ''); return out
def old_tests(t, d):
    """puts the old test files back, whatever the agent made of them"""
    for f in files(t):
        os.makedirs(os.path.dirname(f'{d}/{f}'), exist_ok=True); open(f'{d}/{f}', 'wb').write(git(t['repo'], 'show', f'{t["fix"]}^:{f}'))
def base(ids):
    p = OUT + '/own-base.json'
    for i in ids:
        t = T[i]; d = f'{W}/own/{i}'; tree(t['repo'], t['fix'] + '^', d); runs = []; t0 = time.time()
        for _ in range(3): runs.append(suite(d, files(t)))
        shutil.rmtree(d); s = round((time.time() - t0) / 3)
        good = sorted(k for k in runs[0] if all(r and r.get(k) for r in runs))
        B = json.load(open(p)) if os.path.exists(p) else {}
        B[i] = dict(files=len(files(t)), tests=len(runs[0]), good=len(good), seconds=s); json.dump(B, open(p, 'w'), indent=1); json.dump(good, open(f'{W}/own/{i}.good.json', 'w'))
        print(i, B[i], flush=True)
def runs():
    done = {json.loads(l)['id'] for l in open(OUT + '/own.jsonl')} if os.path.exists(OUT + '/own.jsonl') else set()
    for l in open(OUT + '/runs.jsonl'):
        r = json.loads(l)
        if r['id'] in done: continue
        t = T[r['task']]; good = set(json.load(open(f'{W}/own/{r["task"]}.good.json'))); d = f'{W}/own/run-{r["id"]}'
        shutil.rmtree(d, ignore_errors=True); subprocess.run(['cp', '-a', f'{W}/runs/{r["id"]}/work', d], check=True); old_tests(t, d)
        o = suite(d, files(t)) or {}; bad = {k for k in good if not o.get(k)}
        for _ in range(2):  # again, only the files with a failure, on their own
            if not bad: break
            o = suite(d, sorted({k.split(' :: ')[0] for k in bad})) or {}; bad = {k for k in bad if not o.get(k)}
        shutil.rmtree(d); open(OUT + '/own.jsonl', 'a').write(json.dumps(dict(id=r['id'], solved=r['solved'], own_failed=sorted(bad))) + '\n')
        print(r['id'], 'solved' if r['solved'] else 'FAILED', 'own tests failing:', len(bad), flush=True)
if __name__ == '__main__': os.makedirs(W + '/own', exist_ok=True); base(sys.argv[2:] or list(T)) if sys.argv[1] == 'base' else runs()

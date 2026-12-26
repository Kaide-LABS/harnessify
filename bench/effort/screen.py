#!/usr/bin/env python3
"""The draw. Population by rule, order by seed, then the tests before and after each fix, 5 times each side.
  screen.py order              -> prints the drawn order
  screen.py run REPO FROM TO   -> screens places FROM..TO of that order; results in $WORK/screen/"""
import subprocess, re, json, sys, os, random, shutil, time, hashlib
from concurrent.futures import ThreadPoolExecutor
import xml.etree.ElementTree as ET
HERE = os.path.dirname(os.path.abspath(__file__)); W = os.environ['WORK']; REPOS = '/home/user/'
SEED = 20261226
SUPPORT = re.compile(r'\.test\.(ts|js|mjs)$|testkit|fixture|golden|__snap')
CODE = re.compile(r'\.(ts|js|mjs)$')
def git(r, *a, **k): return subprocess.run(['git', '-C', REPOS + r, *a], capture_output=True, check=True, **k).stdout
def changed(r, h):
    out = []
    for l in git(r, 'show', '--numstat', '--format=', '--no-renames', h).decode().splitlines():
        a, d, f = l.split('\t')
        out.append((f, 0 if a == '-' else int(a) + int(d)))
    return out
def population(r):
    P = []
    for h in git(r, 'rev-list', '--no-merges', '--reverse', 'origin/main').decode().split():
        c = changed(r, h)
        src = [x for x in c if CODE.search(x[0]) and not SUPPORT.search(x[0])]
        tst = [x for x in c if re.search(r'\.test\.(ts|js|mjs)$', x[0])]
        n = sum(x[1] for x in src)
        if tst and 1 <= len(src) <= 4 and 4 <= n <= 150: P.append(h)
    return P
def order(r):
    P = population(r); random.Random(f'{SEED}-{r}').shuffle(P); return P
def modules(r, h):
    """the packages of that state, installed once per lock file"""
    try: lock = git(r, 'show', f'{h}:package-lock.json')
    except subprocess.CalledProcessError: return None
    d = f'{W}/modules/{hashlib.sha256(lock).hexdigest()[:12]}'
    if not os.path.exists(d + '/ok'):
        os.makedirs(d, exist_ok=True); open(d + '/package-lock.json', 'wb').write(lock)
        open(d + '/package.json', 'wb').write(git(r, 'show', f'{h}:package.json'))
        subprocess.run(['npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund'], cwd=d, check=True, capture_output=True); open(d + '/ok', 'w')
    return d + '/node_modules'
def tree(r, h, dst):
    """the state h as a folder with one single commit"""
    shutil.rmtree(dst, ignore_errors=True); os.makedirs(dst)
    subprocess.run(['tar', 'x', '-C', dst], input=git(r, 'archive', h), check=True)
    m = modules(r, h)
    e = {**os.environ, 'GIT_AUTHOR_NAME': 'dev', 'GIT_AUTHOR_EMAIL': 'dev@example.invalid', 'GIT_COMMITTER_NAME': 'dev', 'GIT_COMMITTER_EMAIL': 'dev@example.invalid',
         'GIT_AUTHOR_DATE': '2026-01-01T00:00:00Z', 'GIT_COMMITTER_DATE': '2026-01-01T00:00:00Z'}
    for c in (['init', '-q', '-b', 'main'], ['add', '-A'], ['commit', '-q', '--no-gpg-sign', '-m', 'State of the project']):
        subprocess.run(['git', '-C', dst, '-c', 'core.hooksPath=/dev/null', *c], check=True, env=e, capture_output=True)
    if m: subprocess.run(['cp', '-a', m, dst + '/node_modules'], check=True)
def overlay(r, h, dst):
    for f, _ in changed(r, h):
        if SUPPORT.search(f):
            p = f'{dst}/{f}'
            try: b = git(r, 'show', f'{h}:{f}')
            except subprocess.CalledProcessError:
                if os.path.exists(p): os.unlink(p)
                continue
            os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'wb').write(b)
def testfiles(r, h): return [f for f, _ in changed(r, h) if re.search(r'\.test\.(ts|js|mjs)$', f) and subprocess.run(['git', '-C', REPOS + r, 'cat-file', '-e', f'{h}:{f}'], capture_output=True).returncode == 0]
def run_tests(dst, files, limit=180):
    """-> (seconds, {name: ok}); None for the dict when over the time"""
    out = {}; t = time.time()
    for f in files:
        try: p = subprocess.run([sys.executable, HERE + '/sandbox.py', dst, '--', 'node', '--no-warnings', '--test', '--test-reporter=junit', f],
                           capture_output=True, timeout=max(5, limit - (time.time() - t)))
        except subprocess.TimeoutExpired: return time.time() - t, None
        x = p.stdout.decode(errors='replace'); x = x[x.find('<?xml'):]
        try: root = ET.fromstring(re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]|&#x?[0-9a-fA-F]+;', '?', x))
        except ET.ParseError as e: out[f + ' :: (no readable report)'] = False; continue
        def walk(n, pre):
            for c in n:
                if c.tag == 'testsuite': walk(c, pre + c.get('name', '') + ' > ')
                elif c.tag == 'testcase':
                    if c.find('skipped') is not None: continue
                    k = pre + c.get('name', ''); ok = c.find('failure') is None and c.find('error') is None
                    out[k] = out.get(k, True) and ok
        walk(root, f + ' :: ')
    return time.time() - t, out
def screen(r, i, h, n=5):
    res = dict(repo=r, place=i, h=h, subject=git(r, 'show', '-s', '--format=%s', h).decode().strip()); base = f'{W}/trees/{r}-{i}'
    try:
        files = testfiles(r, h); res['files'] = files
        for side in ('before', 'after'):
            runs = []; secs = []
            for k in range(n):
                d = f'{base}-{side}'
                tree(r, h + ('^' if side == 'before' else ''), d)
                if side == 'before': overlay(r, h, d)
                s, o = run_tests(d, files); secs.append(round(s, 1)); runs.append(o)
                shutil.rmtree(d, ignore_errors=True)
                if o is None: break
            res[side + '_s'] = secs
            if None in runs: res['out'] = 'over 3 minutes'; return res
            names = set().union(*runs)
            res[side] = {x: sum(o.get(x, False) for o in runs) for x in names}; res[side + '_seen'] = {x: sum(x in o for o in runs) for x in names}
            un = [x for x in names if res[side][x] not in (0, n) or res[side + '_seen'][x] != n]
            if un: res['out'] = f'unstable {side}: ' + '; '.join(un[:3])
        res['must'] = sorted(x for x, c in res['after'].items() if c == n)
        res['f2p'] = sorted(x for x in res['must'] if res['before'].get(x, 0) == 0)
        res['fail_after'] = sorted(x for x, c in res['after'].items() if c == 0)
        if not res['f2p'] and 'out' not in res: res['out'] = 'the tests pass before the fix'
    except Exception as e: res['out'] = 'error: ' + repr(e)[:300]
    finally:
        os.makedirs(W + '/screen', exist_ok=True); json.dump(res, open(f'{W}/screen/{r}-{i:02d}.json', 'w'), indent=1)
        print(r, i, h[:8], res.get('out', 'ok'), 'f2p', len(res.get('f2p', [])), 'must', len(res.get('must', [])), res.get('after_s'), flush=True)
    return res
if __name__ == '__main__':
    if sys.argv[1] == 'order':
        for r in ('harnessify', 'kstack'):
            O = order(r); print(r, 'population', len(O))
            for i, h in enumerate(O[:int(sys.argv[2])]): print(i, h[:10], git(r, 'show', '-s', '--format=%s', h).decode().strip()[:140])
    else:
        r, a, b = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); O = order(r)
        for h in O[a:b]: modules(r, h), modules(r, h + '^')
        with ThreadPoolExecutor(int(os.environ.get('PAR', 2))) as ex: list(ex.map(lambda i: screen(r, i, O[i]), range(a, min(b, len(O)))))

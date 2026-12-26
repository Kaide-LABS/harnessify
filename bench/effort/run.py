#!/usr/bin/env python3
"""The paid runs. run.py smoke | run.py repeat N | run.py high N | run.py check ID... (free, repeats the check only)
Every record is kept in $WORK/runs/ID/ at once; one line per run goes to docs/effort-test/runs.jsonl (numbers only)."""
import sys, os, json, time, random, shutil, subprocess, threading, re
from concurrent.futures import ThreadPoolExecutor
from screen import tree, overlay, run_tests, git, W, HERE
ROOT = os.path.dirname(os.path.dirname(HERE)); OUT = ROOT + '/docs/effort-test'
TASKS = json.load(open(OUT + '/tasks.json')); T = {t['id']: t for t in TASKS}
SOCK = os.environ['S'] + '/door/api.sock'
MODEL = 'claude-opus-5-6'; LEVEL = {'M': 'medium', 'L': 'low', 'H': 'high'}
CAP, LAST_START, EACH, WALL = 60.0, 54.0, 3.0, 3600
PRICE = dict(i=4, w5=5, w1=8, r=0.20, o=20)  # dollars per million tokens, list price of 2026-12-26
TOOLS = 'Bash,Read,Edit,Write,Glob,Grep'
LOG = OUT + '/runs.jsonl'; lock = threading.Lock(); checking = threading.Lock(); running = {}
def rows(): return [json.loads(l) for l in open(LOG)] if os.path.exists(LOG) else []
def spent(): return sum(r['usd'] for r in rows())
def may_start():
    """finished + everything now running at its limit + this one at its limit must stay within the cap"""
    s = spent(); return s <= LAST_START and s + EACH * (len(running) + 1) <= CAP
def command(level): return ['claude', '-p', '--model', MODEL, '--effort', level, '--max-budget-usd', '3', '--output-format', 'stream-json', '--verbose',
    '--tools', TOOLS, '--allowedTools', TOOLS, '--strict-mcp-config']
def read_record(d):
    use = {}; models = {}; efforts = set(); steps = set(); res = {}; ends = []; version = None
    for l in open(d + '/stream.jsonl', errors='replace'):
        try: e = json.loads(l)
        except ValueError: continue
        if e.get('type') == 'system' and e.get('subtype') == 'init': version = e.get('claude_code_version'); models[e.get('model')] = models.get(e.get('model'), 0)
        if e.get('type') == 'assistant':
            m = e['message']; steps.add(m['id']); models[m.get('model')] = models.get(m.get('model'), 0) + 1; use[m['id']] = m.get('usage', {})
        if e.get('type') == 'result': res = e; ends.append(e)
    for p, _, fs in os.walk(d + '/home/.claude/projects'):
        for f in fs:
            if f.endswith('.jsonl'):
                for l in open(os.path.join(p, f), errors='replace'):
                    try: e = json.loads(l)
                    except ValueError: continue
                    if e.get('type') == 'assistant' and e.get('effort'): efforts.add(str(e['effort']))
    mu = res.get('modelUsage', {})  # money and modelUsage run on over the whole session; usage and time are of one part each, so the parts are added
    u = {k: sum((e.get('usage') or {}).get(k) or 0 for e in ends) for k in ('input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens')}
    c = {k: sum(((e.get('usage') or {}).get('cache_creation') or {}).get(k) or 0 for e in ends) for k in ('ephemeral_5m_input_tokens', 'ephemeral_1h_input_tokens')}
    return dict(usd=res.get('total_cost_usd', 0) or 0, model_usd={k: v.get('costUSD') for k, v in mu.items()}, subtype=res.get('subtype'), is_error=res.get('is_error'),
        steps=len(steps), parts=len(ends), turns=sum(e.get('num_turns') or 0 for e in ends), inp=u.get('input_tokens', 0), w5=c.get('ephemeral_5m_input_tokens', 0), w1=c.get('ephemeral_1h_input_tokens', 0),
        wrote_cache=u.get('cache_creation_input_tokens', 0), read_cache=u.get('cache_read_input_tokens', 0), out=u.get('output_tokens', 0),
        minutes=round(sum(e.get('duration_ms') or 0 for e in ends) / 60000, 2), denials=len(res.get('permission_denials') or []), models=sorted(k for k in models if k), efforts=sorted(efforts), version=version)
def check(t, work, tries=3):
    """the hidden tests on a copy of the result; a test counts as failed when it fails in every one of 3 tries"""
    bad = None
    with checking:
        for k in range(tries):
            d = work + '-check'; shutil.rmtree(d, ignore_errors=True); subprocess.run(['cp', '-a', work, d], check=True)
            overlay(t['repo'], t['fix'], d); _, o = run_tests(d, t['files'], 400); shutil.rmtree(d, ignore_errors=True); o = o or {}
            b = {x for x in t['must'] if not o.get(x)}; bad = b if bad is None else bad & b
            if not bad: break
    return sorted(bad)
def one(tid, arm, rep, again=False):
    t = T[tid]; rid = f'{tid}-{arm}-{rep}' + ('-again' if again else ''); d = f'{W}/runs/{rid}'
    with lock:
        if any(r['id'] == rid for r in rows()): return next(r for r in rows() if r['id'] == rid)
    wait_for_limit()
    while True:
        with lock:
            if may_start(): running[rid] = 1; break
            if not running: print('CAP: not started', rid, flush=True); return None
            s = spent()
            if s > LAST_START: print('CAP: not started', rid, flush=True); return None
        time.sleep(5)
    try:
        os.makedirs(d + '/home'); tree(t['repo'], t['fix'] + '^', d + '/work'); t0 = time.time()
        p = None
        with open(d + '/stream.jsonl', 'w') as o, open(d + '/err.txt', 'w') as er:
            try: p = subprocess.run([sys.executable, HERE + '/sandbox.py', '--api', SOCK, '--keep', f'{d}/home=/tmp/home', d + '/work', '--', *command(LEVEL[arm])],
                                    input=t['request'].encode(), stdout=o, stderr=er, timeout=WALL)
            except subprocess.TimeoutExpired: pass
        r = dict(id=rid, task=tid, arm=arm, rep=rep, start=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(t0)), wall_min=round((time.time() - t0) / 60, 2), exit=p and p.returncode, **read_record(d))
        why = []
        if r['subtype'] not in ('success', 'error_max_budget_usd'): why.append(f'ended as {r["subtype"]}')
        elif r['is_error'] and r['subtype'] == 'success': why.append('error reported')
        if r['models'] != [MODEL] : why.append(f'models {r["models"]}')
        if r['efforts'] != [LEVEL[arm]]: why.append(f'efforts {r["efforts"]}')
        if not r['usd']: r['usd'] = EACH if why and r['steps'] else 0; r['usd_note'] = 'no total in the record: counted at its limit'
        r['valid'] = not why; r['why'] = why
        subprocess.run(['git', '-C', d + '/work', 'add', '-A'], capture_output=True)
        r['diff_lines'] = sum(int(a) + int(b) for a, b, _ in (l.split('\t', 2) for l in subprocess.run(['git', '-C', d + '/work', 'diff', '--cached', '--numstat', T0(d)], capture_output=True, text=True).stdout.splitlines()) if a != '-')
        open(d + '/diff.patch', 'wb').write(subprocess.run(['git', '-C', d + '/work', 'diff', '--cached', T0(d)], capture_output=True).stdout)
        r['failed'] = check(t, d + '/work'); r['solved'] = not r['failed']
    except BaseException as e:
        with lock: running.pop(rid, None)
        raise
    with lock:
        open(LOG, 'a').write(json.dumps(r) + '\n'); running.pop(rid, None)
        print(rid, 'solved' if r['solved'] else 'FAILED', f"${r['usd']:.3f}", 'steps', r['steps'], 'min', r['minutes'], 'out', r['out'], '' if r['valid'] else 'INVALID ' + '; '.join(r['why']), f'| total ${spent():.2f}', flush=True)
    if not r['valid'] and not again: return one(tid, arm, rep, True)
    return r
def T0(d): return subprocess.run(['git', '-C', d + '/work', 'rev-list', '--max-parents=0', 'HEAD'], capture_output=True, text=True).stdout.split()[0]
def final(tid, arm, rep):
    """the run that counts: the first valid one"""
    return next((r for r in rows() if r['task'] == tid and r['arm'] == arm and r['rep'] == rep and r['valid']), None)
def limits():
    """the newest usage-limit notice in any record: (highest share used, when it ends)"""
    new = None
    for p in __import__('glob').glob(W + '/runs/*/stream.jsonl'):
        for l in open(p, errors='replace'):
            if '"rate_limit_event"' in l:
                try: i = json.loads(l)['rate_limit_info']
                except (ValueError, KeyError): continue
                w = i.get('unifiedWindows') or {}; x = [(v.get('utilization') or 0, v.get('resetsAt') or 0, v.get('status')) for v in w.values()] or [(1 if i.get('status') == 'rejected' else 0, i.get('resetsAt') or 0, i.get('status'))]
                m = max((r for r in x if r[1] > time.time()), default=(0, 0, 'allowed')); at = os.path.getmtime(p)
                if new is None or at >= new[0]: new = (at, m)
    return new[1] if new else (0, 0, 'allowed')
def wait_for_limit():
    while True:
        share, until, status = limits()
        if share < 0.94 and status != 'rejected': return
        print(f'usage limit at {share:.2f}: waiting until', time.strftime('%H:%M', time.gmtime(until)), flush=True); time.sleep(min(600, max(5, until + 60 - time.time())))
def go(jobs):
    with ThreadPoolExecutor(3) as ex:
        for f in [ex.submit(one, *j) for j in jobs]:
            f.result()
def sequence(rep):
    g = random.Random(f'20261226-order-{rep}'); ids = [t['id'] for t in TASKS]; g.shuffle(ids); out = []
    for i in ids: p = ['M', 'L']; g.shuffle(p); out += [(i, a, rep) for a in p]
    return out
if __name__ == '__main__':
    os.makedirs(W + '/runs', exist_ok=True); c = sys.argv[1]
    if c == 'smoke': go([(sys.argv[2], a, 0) for a in 'ML'])
    if c == 'repeat': go(sequence(int(sys.argv[2])))
    if c == 'high': go([(i, 'H', int(sys.argv[2])) for i, a, _ in sequence(int(sys.argv[2])) if a == 'L' and (f := final(i, 'L', int(sys.argv[2]))) and not f['solved']])
    if c == 'recount':  # reads every record again; money, verdicts and checks stay as they are
        R = rows()
        for r in R: n = read_record(f'{W}/runs/{r["id"]}'); r.update({k: v for k, v in n.items() if k != 'usd'}); assert r.get('usd_note') or abs(n['usd'] - r['usd']) < 1e-9
        open(LOG, 'w').write(''.join(json.dumps(r) + '\n' for r in R))
    if c == 'check':
        for i in sys.argv[2:]: print(i, check(T[i.split('-')[0]], f'{W}/runs/{i}/work'))

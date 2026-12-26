#!/usr/bin/env python3
"""All numbers of the report, from docs/effort-test/runs.jsonl and own.jsonl. score.py [--json FILE]"""
import json, os, random, sys
OUT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) + '/docs/effort-test'
TASKS = [t['id'] for t in json.load(open(OUT + '/tasks.json'))]
ALL = [json.loads(l) for l in open(OUT + '/runs.jsonl')]
OWN = {(o := json.loads(l))['id']: o for l in open(OUT + '/own.jsonl')} if os.path.exists(OUT + '/own.jsonl') else {}
def best(t, a, k): return next((r for r in ALL if (r['task'], r['arm'], r['rep']) == (t, a, k) and r['valid']), None)
# pairs that count: M and L there, and H there where L failed
P = {}
for k in sorted({r['rep'] for r in ALL} - {0}):
    for t in TASKS:
        m, l, h = best(t, 'M', k), best(t, 'L', k), best(t, 'H', k)
        if m and l and (l['solved'] or h): P[t, k] = (m, l, None if l['solved'] else h)
KEYS = ('usd', 'out', 'wrote_cache', 'read_cache', 'steps', 'minutes')
def total(arm, rs):
    rs = [r for r in rs if r]; return {k: sum(r[k] for r in rs) for k in KEYS}
def arms(p):
    m, l, h = p; return {'M': ([m], m['solved']), 'L': ([l], l['solved']), 'ladder': ([l, h], l['solved'] or bool(h and h['solved']))}
def summary(keys):
    S = {}
    for a in ('M', 'L', 'ladder'):
        x = [arms(P[k])[a] for k in keys]; T = [total(a, r) for r, _ in x]; n = len(x); s = sum(ok for _, ok in x); usd = sum(t['usd'] for t in T)
        S[a] = dict(jobs=n, solved=s, usd=round(usd, 3), usd_job=round(usd / n, 3), usd_solved=round(usd / s, 3) if s else None, **{k: round(sum(t[k] for t in T) / n, 2) for k in KEYS[1:]})
    return S
def ratio(keys, a):
    S = summary(keys); return S[a]['usd'] / S[a]['solved'] / (S['M']['usd'] / S['M']['solved']) if S[a]['solved'] and S['M']['solved'] else None
def interval(a, n=10000):
    g = random.Random(20261226); by = {t: [k for k in P if k[0] == t] for t in TASKS}; ts = [t for t in TASKS if by[t]]; c = {}
    for t in ts:
        c[t] = [(sum(total(x, arms(P[k])[x][0])['usd'] for k in by[t]), sum(arms(P[k])[x][1] for k in by[t])) for x in (a, 'M')]
    v = []
    for _ in range(n):
        z = [c[g.choice(ts)] for _ in ts]; A, a1, M, m1 = (sum(q[i][j] for q in z) for i, j in ((0, 0), (0, 1), (1, 0), (1, 1)))
        if a1 and m1: v.append(A / a1 / (M / m1))
    v.sort(); return round(v[int(.025 * len(v))], 3), round(v[int(.975 * len(v))], 3)
R = {'pairs': len(P), 'table': summary(P)}
for a in ('L', 'ladder'): R[a + '_ratio'] = round(ratio(P, a), 3); R[a + '_interval'] = interval(a)
q, d = R['ladder_ratio'], R['table']['ladder']['solved'] - R['table']['M']['solved']
R['verdict'] = 'STOP' if q > .95 or d <= -3 else 'PASS' if q <= .70 and d >= 0 else 'NOT YET PROVEN'
R['by_task'] = {t: {a: [round(sum(total(a, arms(P[k])[a][0])['usd'] for k in P if k[0] == t) / max(1, sum(k[0] == t for k in P)), 3), sum(arms(P[k])[a][1] for k in P if k[0] == t)] for a in ('M', 'L', 'ladder')} for t in TASKS}
H = [p for p in P.values() if p[2]]
R['second_tries'] = dict(n=len(H), solved=sum(p[2]['solved'] for p in H), usd=round(sum(p[2]['usd'] for p in H), 3))
R['money'] = dict(all_sessions=round(sum(r['usd'] for r in ALL), 4), sessions=len(ALL), smoke=round(sum(r['usd'] for r in ALL if r['rep'] == 0), 4), invalid=[r['id'] for r in ALL if not r['valid']],
    by_list_price=round(sum((r['inp'] * 4 + r['w5'] * 5 + r['w1'] * 8 + r['read_cache'] * .2 + r['out'] * 20) / 1e6 for r in ALL), 4))
if OWN:
    al = lambda r: bool(OWN[r['id']]['own_failed'])
    for a, i in (('L', 1), ('M', 0)):
        x = [p[i] for p in P.values() if p[i]['id'] in OWN]
        R['own_tests_' + a] = dict(failed_and_told=sum(not r['solved'] and al(r) for r in x), failed_not_told=sum(not r['solved'] and not al(r) for r in x), good_and_alarm=sum(r['solved'] and al(r) for r in x), good_and_quiet=sum(r['solved'] and not al(r) for r in x))
    # only the project's own old tests set off the second try. For a false alarm no H run exists: its price is estimated, its result taken as good (kind to the ladder).
    mean = lambda v: sum(v) / len(v)
    up = mean([p[2]['usd'] for p in H]) / mean([p[0]['usd'] for p in H]) if H else 1.3
    usd = ok = tries = 0
    for (t, k), (m, l, h) in P.items():
        usd += l['usd']
        if al(l): tries += 1; usd += h['usd'] if h else m['usd'] * up; ok += h['solved'] if h else 1
        else: ok += l['solved']
    M = R['table']['M']; R['ladder_by_own_tests'] = dict(second_tries=tries, solved=ok, usd=round(usd, 3), usd_solved=round(usd / ok, 3), ratio=round(usd / ok / (M['usd'] / M['solved']), 3), estimated_H_over_M=round(up, 2))
print(json.dumps(R, indent=1))
if '--json' in sys.argv: json.dump(R, open(sys.argv[sys.argv.index('--json') + 1], 'w'), indent=1)

"""Second scorer, written from docs/TEST_PLAN.md 3.1 alone. Reads a question file and the output of dump.mjs.
found     = at least half the lines of a required range are in the pack
recall    = found / required, over all questions
precision = pack tokens (chars/4, newline counted) in or within 10 lines of a required range / all pack tokens
file@10   = a required file is among the first 10 HITS
Prints numbers and ids only.  python3 score.py QUESTIONS DUMP name=dir ... [--detail]"""
import json, random, sys
from collections import defaultdict
qf, df, *rest = sys.argv[1:]
detail = '--detail' in rest
roots = dict(a.split('=', 1) for a in rest if '=' in a)
Q = {q['id']: q for q in json.load(open(qf))['queries'] if q['repo'] in roots}
D = {d['id']: d for d in json.load(open(df))}
_l = {}
def lines(repo, p):
    if (repo, p) not in _l:
        try: _l[repo, p] = open(f'{roots[repo]}/{p}', encoding='utf8', errors='replace', newline='').read().split('\n')
        except OSError: _l[repo, p] = []
    return _l[repo, p]
def linecost(repo, p, n):
    L = lines(repo, p)
    return (len(L[n-1].rstrip('\r')) + 1) / 4 if 0 < n <= len(L) else .25
def measure(q, ranges):
    S = {(p, n) for p, a, b in ranges for n in range(a, b + 1)}
    found = [2 * sum((e['path'], n) in S for n in range(e['startLine'], e['endLine'] + 1)) >= e['endLine'] - e['startLine'] + 1 for e in q['expect']]
    near = {(e['path'], n) for e in q['expect'] for n in range(e['startLine'] - 10, e['endLine'] + 11)}
    cost = {x: linecost(q['repo'], *x) for x in S}
    return found, sum(c for x, c in cost.items() if x in near), sum(cost.values())
def fill(q, hits, budget):  # baselines: rank order, whole hits, until full; 24 tokens a heading and a line-number gutter
    out, used = [], 0
    for p, a, b in hits:
        b = min(b, len(lines(q['repo'], p)))
        if a < 1 or b < a: continue
        c = 24 + sum(linecost(q['repo'], p, n) + (len(str(n)) + 2) / 4 for n in range(a, b + 1))
        if used + c <= budget: used += c; out.append((p, a, b))
    return out
B = [2000, 4000, 8000, 16000]
pos = [i for i, q in Q.items() if q.get('expect') and q['kind'] != 'spec-artifact']; neg = [i for i, q in Q.items() if not q.get('expect')]
def table(engine):
    T = {}
    for i in pos:
        q, d = Q[i], D[i]
        packs = {b: d['packs'][str(b)]['r'] if engine == 'hfy' else fill(q, d[engine], b) for b in B}
        hits = d['hits'] if engine == 'hfy' else d[engine]
        T[i] = dict(m={b: measure(q, packs[b]) for b in B}, file=any(h[0] in {e['path'] for e in q['expect']} for h in hits[:10]))
    return T
def agg(T, ids):
    n = sum(len(Q[i]['expect']) for i in ids)
    rec = [100 * sum(sum(T[i]['m'][b][0]) for i in ids) / n for b in B]
    g, a = (sum(T[i]['m'][8000][k] for i in ids) for k in (1, 2))
    u = sorted(T[i]['m'][8000][2] for i in ids)
    return rec, 100 * g / max(a, 1e-9), 100 * sum(T[i]['file'] for i in ids) / len(ids), n, a / len(ids), u[len(u) // 2]
def show(name, T, ids):
    r, p, f, n, mean, med = agg(T, ids)
    w = f"{sum(D[i]['packs']['8000']['weak'] for i in ids)}/{len(ids)}" if name.startswith('hfy') or name[0] == ' ' else '-'
    print(f"| {name} | {len(ids)} | {n} | " + ' | '.join(f'{x:.1f}' for x in r) + f' | {p:.1f} | {f:.1f} | {med:.0f} ({mean:.0f}) | {w} |')
print('| | questions | ranges | recall @2k | @4k | @8k | @16k | precision @8k | file@10 | tokens @8k median (mean) | real questions flagged |\n|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|')
engines = ['hfy'] + [e for e in ('grep', 'lexical') if e in D[pos[0]]]
Ts = {e: table(e) for e in engines}
for e in engines: show(e, Ts[e], pos)
for f in (lambda i: Q[i]['repo'], lambda i: Q[i]['kind'], lambda i: 'treated as ' + (D[i]['intent'] or '?')):
    g = defaultdict(list)
    for i in pos: g[f(i)].append(i)
    for k in sorted(g): show(' ' + k, Ts['hfy'], g[k])
random.seed(1); bs = [agg(Ts['hfy'], random.choices(pos, k=len(pos))) for _ in range(10000)]
iv = lambda v: (lambda s: f'{s[249]:.1f} to {s[9749]:.1f}')(sorted(v))
print(f"\n95% bootstrap over questions: recall@8k {iv([b[0][2] for b in bs])}; precision@8k {iv([b[1] for b in bs])}; file@10 {iv([b[2] for b in bs])}")
if len(engines) > 1:
    bb = []
    for _ in range(10000):
        s = random.choices(pos, k=len(pos)); bb.append(sum(Ts['hfy'][i]['file'] - Ts['grep'][i]['file'] for i in s) * 100 / len(s))
    print('file@10 minus grep:', iv(bb))
pq = [Ts['hfy'][i]['m'][8000] for i in pos]
print(f"mean per question instead of pooled: recall@8k {100*sum(sum(m[0])/len(m[0]) for m in pq)/len(pq):.1f}, precision@8k {100*sum(m[1]/m[2] if m[2] else 0 for m in pq)/len(pq):.1f}")
if neg:
    fl = [i for i in neg if D[i]['packs']['8000']['weak']]
    print(f"not-found flagged {len(fl)}/{len(neg)}; not flagged: {', '.join(i for i in neg if i not in fl)}")
    for r in roots: s = [i for i in neg if Q[i]['repo'] == r]; print(f"  {r} {sum(i in fl for i in s)}/{len(s)}", end='')
    print(); print('  tokens in packs of not-found questions, mean:', round(sum(D[i]['packs']['8000']['used'] for i in neg) / len(neg)))
if detail:
    for i in pos: m = Ts['hfy'][i]['m'][8000]; print(i, D[i]['intent'], f"{sum(m[0])}/{len(m[0])}", f"precision {100*m[1]/max(m[2],1):.0f}", f"tokens {m[2]:.0f}", 'file@10' if Ts['hfy'][i]['file'] else '-', 'flagged' if D[i]['packs']['8000']['weak'] else '')

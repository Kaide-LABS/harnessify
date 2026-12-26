#!/usr/bin/env python3
"""Free trial on recorded sessions: (1) when could a guard between requests have acted? (2) how well do simple rules guess the output of a job beforehand?
  python3 estimators.py BENCH   (BENCH = bench/writing-limit of the branch test/writing-limit)"""
import sys, os, re, json, gzip, glob, math, itertools, statistics as st
B = sys.argv[1]; D = B + '/results/paid'
sys.argv = [sys.argv[0]]
R = {}
for f in glob.glob(D + '/run-*.json'):
    r = json.load(open(f)); m = {}
    for l in gzip.open(f"{D}/raw/{r['id']}.jsonl.gz", 'rt', encoding='utf8'):
        e = json.loads(l)
        if 'message' in e: m[e['message']] = m.get(e['message'], 0) + (len(e.get('text') or '') / 2.78 if 'text' in e else len(json.dumps(e.get('input'), ensure_ascii=False)) / 2.24 + 60)
    R[r['id']] = dict(task=r['task'], arm=r['arm'], rep=r['repeat'], out=r['tokens']['output'], cost=r['cost_usd'], steps=list(m.values()))
S = [r for r in R.values() if r['arm'] == 'S']
print('## 1. The steps of the 12 sessions with the plain sentence\n\nVisible tokens of each request in thousands (thinking is not in the transcript). A guard acts only between two requests.\n')
print('| session | requests | visible output of each request | largest request | left to write once 70 % is written |\n|---|---:|---|---:|---:|')
big = []; left = []
for r in sorted(S, key=lambda r: (r['task'], r['rep'])):
    s = r['steps']; t = sum(s); c = 0; rest = 0
    for x in s:
        c += x
        if c >= .7 * t: rest = t - c; break
    big.append(max(s) / t); left.append(rest / t)
    print(f"| {r['task']} {r['rep']} | {len(s)} | {', '.join(f'{x / 1000:.1f}' for x in s)} | {100 * max(s) / t:.0f} % | {100 * rest / t:.0f} % |")
print(f"\nMean: the largest request holds {100 * st.mean(big):.0f} % of what is visible; at the first moment a guard could see that 70 % is written, {100 * st.mean(left):.0f} % is left.")
print('\n## 2. Guessing the output of a job from its request (arm S, mean of two sessions)\n')
T = ['rooms', 'split', 'cron', 'dbcli', 'sheet', 'complete']; X = {}
for t in T:
    q = open(f'{B}/tasks/{t}/request.md', encoding='utf8').read(); words = len(q.split())
    X[t] = dict(words=words, sentences=len(re.findall(r'[.:;](\s|$)', q)), code=len(re.findall(r'`[^`]+`', q)), old=t in ('cron', 'dbcli', 'complete'), y=st.mean(r['out'] for r in S if r['task'] == t))
print('| job | words | sentences and clauses | names in code marks | existing code | output |\n|---|---:|---:|---:|---|---:|')
for t in T: x = X[t]; print(f"| {t} | {x['words']} | {x['sentences']} | {x['code']} | {'yes' if x['old'] else 'no'} | {x['y']:,.0f} |")
gm = lambda v: math.exp(st.mean(map(math.log, v)))
def ratio(k): return lambda tr, x: gm([X[a]['y'] / X[a][k] for a in tr]) * x[k]
def root(k): return lambda tr, x: gm([X[a]['y'] / X[a][k] ** .5 for a in tr]) * x[k] ** .5
C = {'always the same number (geometric mean)': lambda tr, x: gm([X[a]['y'] for a in tr]), 'in proportion to words': ratio('words'), 'root of words': root('words'), 'in proportion to clauses': ratio('sentences'), 'in proportion to code marks': ratio('code'),
     'same number, new and existing apart': lambda tr, x: gm([X[a]['y'] for a in tr if X[a]['old'] == x['old']])}
print('\nEach job guessed from the other five:\n\n| rule | typical factor of error | worst | guesses |\n|---|---:|---:|---|')
for n, f in C.items():
    e = {t: f([a for a in T if a != t], X[t]) / X[t]['y'] for t in T}; l = [abs(math.log(v)) for v in e.values()]
    print(f"| {n} | {math.exp((sum(v * v for v in l) / 6) ** .5):.2f} | {math.exp(max(l)):.2f} | {', '.join(f'{t} {v:.2f}' for t, v in e.items())} |")
y = [X[t]['y'] for t in T]; s = st.stdev(map(math.log, y)); print(f'\nSpread of the six jobs: factor {math.exp(s):.2f} (one standard deviation of the logarithm); two sessions of one job: factor {math.exp((st.mean((math.log(a["out"] / b["out"])) ** 2 for a in S for b in S if a["task"] == b["task"] and a["rep"] < b["rep"]) / 2) ** .5):.2f}.')

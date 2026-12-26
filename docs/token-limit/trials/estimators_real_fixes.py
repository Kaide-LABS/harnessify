#!/usr/bin/env python3
"""Free trial of the estimator on 12 real past fixes (first repeat of the effort test, NOT yet its result).
  python3 estimators_real_fixes.py RUNS_JSONL TASKS_JSON     (docs/effort-test/runs.jsonl and tasks.json of the branch test/effort)"""
import sys, json, math, statistics as st
R = [json.loads(l) for l in open(sys.argv[1])]; Q = {t['id']: len(t['request'].split()) for t in json.load(open(sys.argv[2]))}
g = lambda v: math.exp(st.mean(map(math.log, v)))
J = []
for t in sorted({r['task'] for r in R if r['rep'] == 1}):
    a = {r['arm']: r for r in R if r['task'] == t and r['rep'] == 1}
    if 'M' in a and 'L' in a: J.append((t, a['M'], a['L']))
print(f'## The first {len(J)} pairs of the effort test (Opus 5.6; one repeat of three)\n\n| fix | words | medium: cost | output | low: cost | output | solved, medium and low |\n|---|---:|---:|---:|---:|---:|---|')
for t, m, l in J: print(f"| {t} | {Q[t]} | {m['usd']:.2f} | {m['out']:,} | {l['usd']:.2f} | {l['out']:,} | {'yes' if m['solved'] else 'NO'}, {'yes' if l['solved'] else 'NO'} |")
c = sum(m['usd'] for _, m, _ in J)
print(f"\nLow against medium: money {100 * (sum(l['usd'] for *_, l in J) / c - 1):+.0f} %, output {100 * (sum(l['out'] for *_, l in J) / sum(m['out'] for _, m, _ in J) - 1):+.0f} %.")
print('Of the money at medium: ' + ', '.join(f'{n} {100 * sum(m[k] for _, m, _ in J) * p / 1e6 / c:.0f} %' for n, k, p in (('output', 'out', 20), ('cache writes', 'wrote_cache', 8), ('cache reads', 'read_cache', .2))) + '.')
y = [math.log(m['out']) for _, m, _ in J]; x = [math.log(Q[t]) for t, *_ in J]; mx, my = st.mean(x), st.mean(y)
print(f"\n## Guessing the output at medium\n\nSpread between jobs: factor {math.exp(st.stdev(y)):.2f}. Correlation of words with output: {sum((a - mx) * (b - my) for a, b in zip(x, y)) / math.sqrt(sum((a - mx) ** 2 for a in x) * sum((b - my) ** 2 for b in y)):.2f}.\n")
print('Each job guessed from the others:\n\n| rule | typical factor of error | worst |\n|---|---:|---:|')
def score(name, f):
    e = [abs(math.log(f(i) / J[i][1]['out'])) for i in range(len(J))]; print(f'| {name} | {math.exp(math.sqrt(st.mean(v * v for v in e))):.2f} | {math.exp(max(e)):.2f} |')
o = lambda i: [m['out'] for k, (_, m, _) in enumerate(J) if k != i]
score('median of the others', lambda i: st.median(o(i))); score('median of the same project', lambda i: st.median(m['out'] for k, (t, m, _) in enumerate(J) if k != i and t[0] == J[i][0][0]))
score('in proportion to words', lambda i: g([m['out'] / Q[t] for k, (t, m, _) in enumerate(J) if k != i]) * Q[J[i][0]])
print('\nShare of jobs that need more than a multiple of the median of the others: ' + ', '.join(f'{k} times {sum(m["out"] > k * st.median(o(i)) for i, (_, m, _) in enumerate(J))} of {len(J)}' for k in (.8, 1, 1.6, 2, 2.5)) + '.')

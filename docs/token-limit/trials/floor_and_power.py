#!/usr/bin/env python3
"""Free: (1) how much of the output could go at all? (2) what size of saving can the planned test show?
  python3 floor_and_power.py BENCH     (BENCH = bench/writing-limit of the branch test/writing-limit)"""
import sys, os, re, json, glob, gzip, math, random, statistics as st
B = sys.argv[1]; R = [json.load(open(f)) for f in glob.glob(B + '/results/paid/run-*.json')]; T = ['rooms', 'split', 'cron', 'dbcli', 'sheet', 'complete']; C = 2.27  # characters per token of code, measured
print('## 1. The final code against the shortest known solution (tokens, arm S, mean of two)\n\n| job | reference solution | final product code | final tests |\n|---|---:|---:|---:|'); a = []
for t in T:
    ref = sum(len(open(f, encoding='utf8').read()) for f in glob.glob(f'{B}/tasks/{t}/reference/**/*', recursive=True) if os.path.isfile(f)); p = q = 0
    for r in (1, 2):
        cur = ''
        for l in gzip.open(f'{B}/results/paid/raw/run-{t}-{r}-S.patch.gz', 'rt', encoding='utf8'):
            if l.startswith('+++'): cur = l
            elif l.startswith('+'):
                if 'test' in cur: q += len(l) - 1
                else: p += len(l) - 1
    a.append((ref / C, p / 2 / C, q / 2 / C)); print(f'| {t} | {a[-1][0]:,.0f} | {a[-1][1]:,.0f} | {a[-1][2]:,.0f} |')
print('| mean | ' + ' | '.join(f'{st.mean(x[i] for x in a):,.0f}' for i in range(3)) + ' |')
g = lambda t, k: [math.log(r['cost_usd']) for r in R if r['task'] == t and r['arm'] == k]
w = math.sqrt(st.mean((g(t, k)[0] - g(t, k)[1]) ** 2 for t in T for k in ('S', 'L', 'LS')) / 2); i = st.stdev(st.mean(g(t, 'L')) - st.mean(g(t, 'S')) for t in T)
print(f'\n## 2. Power\n\nSpread of the logarithm of the cost between two sessions of one job and arm: {w:.2f}. Spread of the effect of the old limit from job to job: {i:.2f} (this holds some of the first).\n')
print('Chance that 8 jobs with 2 repeats show the saving (one-sided t test over jobs, 5 %):\n\n| effect differs from job to job by | 5 % saved | 10 % | 15 % | 20 % | 25 % |\n|---|---:|---:|---:|---:|---:|'); random.seed(1)
def power(s, i, jobs=8, rep=2, n=8000):
    k = 0
    for _ in range(n):
        x = [math.log(1 - s) + random.gauss(0, i) + random.gauss(0, w * math.sqrt(2 / rep)) for _ in range(jobs)]; k += st.mean(x) / (st.stdev(x) / math.sqrt(jobs)) < -1.895
    return k / n
for v in (.05, .10, .17): print(f'| {v:.2f} | ' + ' | '.join(f'{100 * power(s, v):.0f} %' for s in (.05, .10, .15, .20, .25)) + ' |')

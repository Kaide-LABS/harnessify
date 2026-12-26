#!/usr/bin/env python3
"""Where the money of the first writing-limit test went. Free: reads only saved records.
  python3 where_the_money_went.py RESULTS_PAID [--samples DIR]
RESULTS_PAID is bench/writing-limit/results/paid of the branch test/writing-limit.
Exact, from the records: input, cache write, cache read, output, turns, dollars. Exact, from the transcripts: requests, characters of each kind.
Estimated: tokens of each kind = characters / the measured characters per token (RATE); thinking = output - everything visible."""
import sys, os, re, json, gzip, glob, statistics as st
P = dict(input=2, cache_write=4, cache_read=0.1, output=10)  # Sonnet 5.6, dollars per million, list price, one-hour cache
# characters per token, measured by sending the test's own text as input (see WHERE_THE_MONEY_WENT.md, "How it was counted")
RATE = dict(code=2.27, command=2.22, talk=2.78, result=2.45)
OVERHEAD = 60  # tokens around one tool call (names, tags, description): a guess, small
HERE = re.compile(r"<<-?\s*(['\"]?)(\w+)\1[^\n]*\n(.*?)\n\2\b", re.S)
TESTFILE = re.compile(r'(^|/)(tests?|__tests__)/|\.test\.|(^|/)test_|_test\.', re.I)
def split_bash(cmd):
    """(product code, test code, the rest) in characters: bodies of here-documents that go into a file are code"""
    prod = test = 0; rest = cmd
    for m in HERE.finditer(cmd):
        line = cmd[cmd.rfind('\n', 0, m.start()) + 1: cmd.find('\n', m.start())]
        body = m.group(3); to = re.search(r'>>?\s*([^\s<>&|;]+)', line)
        if to and to.group(1).startswith('/tmp'): to = None
        if not to and not re.search(r'write_text|writeFileSync|\.write\(', body): continue
        name = to.group(1) if to else ''
        if TESTFILE.search(name): test += len(body)
        else: prod += len(body)
        rest = rest.replace(body, '', 1)
    return prod, test, len(rest)
def kinds(path, samples=None):
    c = dict(code=0, tests=0, command=0, talk=0, result=0, calls=0, late_talk=0); msgs = []; last = 0
    for l in gzip.open(path, 'rt', encoding='utf8'):
        e = json.loads(l)
        if 'message' in e and (not msgs or msgs[-1] != e['message']) and e['message'] not in msgs: msgs.append(e['message'])
        if 'text' in e: c['talk'] += len(e['text']); last = len(e['text']); put(samples, 'talk', e['text'])
        if 'tool' in e:
            c['calls'] += 1; i = e['input'] or {}
            if e['tool'] == 'Bash':
                a, b, r = split_bash(i.get('command', '')); c['code'] += a; c['tests'] += b; c['command'] += r + len(i.get('description', ''))
                put(samples, 'command', i.get('command', ''))
            elif e['tool'] in ('Write', 'Edit', 'MultiEdit'):
                new = i.get('content') or i.get('new_string') or ''; old = i.get('old_string') or ''
                k = 'tests' if TESTFILE.search(i.get('file_path', '')) else 'code'; c[k] += len(new); c['command'] += len(old) + len(i.get('file_path', ''))
                put(samples, 'code', new)
            else: c['command'] += len(json.dumps(i))
        if 'result' in e:
            for r in (e['result'] if isinstance(e['result'], list) else [e['result']]):
                r = r or ''; m = re.search(r'… \((\d+) characters\)$', r); c['result'] += int(m.group(1)) if m else len(r); put(samples, 'result', r)
    c['last_talk'] = last; c['requests'] = len(msgs); return c
def put(s, k, t):
    if s is not None: s.setdefault(k, []).append(t)
def main():
    d = sys.argv[1]; samples = {} if '--samples' in sys.argv else None; R = []
    for f in sorted(glob.glob(d + '/run-*.json')):
        r = json.load(open(f)); c = kinds(f"{d}/raw/{r['id']}.jsonl.gz", samples); t = r['tokens']
        k = {x: c[x] / RATE['code' if x == 'tests' else x] for x in ('code', 'tests', 'command', 'talk', 'result')}
        k['command'] += c['calls'] * OVERHEAD
        seen = k['code'] + k['tests'] + k['command'] + k['talk']; k['thinking'] = t['output'] - seen
        R.append(dict(task=r['task'], arm=r['arm'], rep=r['repeat'], cost=r['cost_usd'], turns=r['turns'], requests=c['requests'], **t, **{'t_' + a: b for a, b in k.items()},
            size=r['measure']['code_nc'], checks=sum(x['pass'] for x in r['checks']) / len(r['checks']), chars=c, last_talk=c['last_talk'] / RATE['talk']))
    if samples is not None:
        out = sys.argv[sys.argv.index('--samples') + 1]; os.makedirs(out, exist_ok=True)
        for k, v in samples.items(): open(f'{out}/{k}.txt', 'w').write('\n'.join(v))
    m = lambda rows, k: st.mean(x[k] for x in rows)
    def dollars(rows): return {k: m(rows, k) * p / 1e6 for k, p in P.items()}
    def head(a, w): print('| ' + ' | '.join(a) + ' |\n|' + '|'.join(['---'] + ['---:'] * (len(a) - 1)) + '|')
    ARMS = ['S', 'L', 'LS']; by = lambda **q: [r for r in R if all(r[k] == v for k, v in q.items())]
    print('### Dollars a session, by arm (exact)\n'); head(['arm', 'cost', 'output', 'cache write', 'cache read', 'input', 'requests'], 1)
    for a in ARMS:
        x = by(arm=a); D = dollars(x); s = sum(D.values()); print(f"| {a} | {s:.3f} | " + ' | '.join(f"{D[k]:.3f} ({100 * D[k] / s:.0f} %)" for k in ('output', 'cache_write', 'cache_read', 'input')) + f" | {m(x, 'requests'):.1f} |")
    print('\n### What the output was, tokens a session (estimated split)\n'); head(['arm', 'output (exact)', 'product code', 'test code', 'commands and other tool input', 'talk', 'thinking (the rest)'], 1)
    for a in ARMS:
        x = by(arm=a); o = m(x, 'output'); print(f"| {a} | {o:,.0f} | " + ' | '.join(f"{m(x, 't_' + k):,.0f} ({100 * m(x, 't_' + k) / o:.0f} %)" for k in ('code', 'tests', 'command', 'talk', 'thinking')) + ' |')
    print('\n### By job and arm, mean of two sessions\n'); head(['job', 'arm', 'cost', 'requests', 'output', 'code', 'tests', 'commands', 'talk', 'thinking', 'cache write', 'cache read', 'tool results', 'checks'], 1)
    for t in ['split', 'cron', 'rooms', 'complete', 'sheet', 'dbcli']:
        for a in ARMS:
            x = by(task=t, arm=a); print(f"| {t} | {a} | {m(x, 'cost'):.3f} | {m(x, 'requests'):.1f} | " + ' | '.join(f"{m(x, k):,.0f}" for k in ('output', 't_code', 't_tests', 't_command', 't_talk', 't_thinking', 'cache_write', 'cache_read', 't_result')) + f" | {100 * m(x, 'checks'):.0f} % |")
    # what a token of output costs again: once written to the cache (all but the last message), then read by each later request
    S = by(arm='S'); print('\n### The most that can be saved (arm S)\n'); D = dollars(S); tot = sum(D.values()); carried = st.mean(min(r['output'], r['cache_write']) for r in S) * P['cache_write'] / 1e6
    head(['fall of', '10 %', '25 %', '50 %'], 1)
    def line(name, f): print(f'| {name} | ' + ' | '.join(f'{100 * f(q) / tot:.0f} %' for q in (.1, .25, .5)) + ' |')
    think = m(S, 't_thinking'); vis = lambda k: m(S, 't_' + k)
    line('output price alone', lambda q: q * D['output']); line('all output, and its way through the cache', lambda q: q * (D['output'] + carried))
    line('thinking', lambda q: q * think * 14 / 1e6); line('product code', lambda q: q * vis('code') * 14 / 1e6); line('test code', lambda q: q * vis('tests') * 14 / 1e6); line('talk', lambda q: q * vis('talk') * 12 / 1e6)
    line('requests, same tokens written', lambda q: q * D['cache_read'])
    line('tool results', lambda q: q * m(S, 't_result') * 4 / 1e6)
    print('\n### Spread between two sessions of the same job and arm\n')
    for k in ('cost', 'output', 'requests'):
        v = [abs(a[k] - b[k]) / ((a[k] + b[k]) / 2) / 2 ** .5 for t in {r['task'] for r in R} for arm in ARMS for a, b in [by(task=t, arm=arm)]]; print(f"- {k}: one session lies typically {100 * (st.mean(x * x for x in v)) ** .5:.0f} % (standard deviation) from the mean of its job and arm")
    xs = [r for r in R]; import math
    def corr(a, b):
        x = [math.log(max(1, r[a])) for r in xs]; y = [math.log(r[b]) for r in xs]; mx, my = st.mean(x), st.mean(y); return sum((i - mx) * (j - my) for i, j in zip(x, y)) / math.sqrt(sum((i - mx) ** 2 for i in x) * sum((j - my) ** 2 for j in y))
    print('- correlation of logarithms with cost, 36 sessions: ' + ', '.join(f"{k} {corr(k, 'cost'):.2f}" for k in ('output', 'requests', 'cache_write', 'cache_read', 'size')))
    if '--json' in sys.argv: json.dump(R, open(sys.argv[sys.argv.index('--json') + 1], 'w'), indent=1)
main()

# Independent scorer, written from docs/TEST_PLAN.md section 3.1 only.
#   python3 -I score.py dump.json snapsDir baselines.json
import json, sys, statistics as st
dump, snaps, basef = sys.argv[1:4]
D = json.load(open(dump)); Q = D['queries']; base = json.load(open(basef)); B = [2000, 4000, 8000, 16000]
cache = {}
def lines(repo, path):
    k = (repo, path)
    if k not in cache:
        t = open(f'{snaps}/{repo}/{path}', 'rb').read().decode('utf8', 'replace').replace('\r\n', '\n')
        cache[k] = (t[:-1] if t.endswith('\n') else t).split('\n')
    return cache[k]
def lineset(rs): return {(r['path'], l) for r in rs for l in range(r['start'], r['end'] + 1)}
def is_found(e, S):
    want = range(e['startLine'], e['endLine'] + 1)
    return 2 * sum((e['path'], l) in S for l in want) >= len(want)
def precision(q, S):
    near = {(e['path'], l) for e in q['expect'] for l in range(e['startLine'] - 10, e['endLine'] + 11)}
    good = tot = 0.0
    for (p, l) in S:
        L = lines(q['repo'], p); t = (len(L[l - 1]) + 1) / 4 if l <= len(L) else 0   # chars/4 incl. newline
        tot += t; good += t if (p, l) in near else 0
    return good, tot
def fill(q, hits, budget):
    out, used = [], 0
    for h in hits:
        L = lines(q['repo'], h['path']); e = min(h['end'], len(L))
        c = 14 + len('\n'.join(L[h['start'] - 1:e])) / 4
        if used + c <= budget: used += c; out.append({'path': h['path'], 'start': h['start'], 'end': e})
    return out, used
def files_at_hits(hits, k): return {h['path'] for h in hits[:k]}          # plan: k = 5,10,20 HITS
def files_distinct(hits, k): return set(list(dict.fromkeys(h['path'] for h in hits))[:k])  # author: k distinct FILES
def report(name, qs, packf, hitsf):
    r = []
    for b in B:
        f = n = 0; g = t = 0.0; used = []
        for q in qs:
            pk = packf(q, b); S = lineset(pk); f += sum(is_found(e, S) for e in q['expect']); n += len(q['expect'])
            a, c = precision(q, S); g += a; t += c; used.append(c)
        r.append((f, n, g / t if t else 0, st.median(used), max(used)))
    fr = {}
    for nm, fn in (('hits', files_at_hits), ('distinct', files_distinct)):
        fr[nm] = [sum(bool(fn(hitsf(q), k) & {e['path'] for e in q['expect']}) for q in qs) / len(qs) for k in (5, 10, 20)]
    print(f"{name:22} recall " + ' '.join(f"{f}/{n}={100*f/n:.1f}" for f, n, *_ in r) + " | prec@8k %.1f" % (100 * r[2][2]) +
          " | file@5/10/20 distinct-files " + '/'.join('%.1f' % (100 * x) for x in fr['distinct']) + " by-hits " + '/'.join('%.1f' % (100 * x) for x in fr['hits']) +
          " | pack tokens median/max " + ' '.join('%d/%d' % (m, M) for *_, m, M in r))
def bh(eng, q): return [{'path': h['path'], 'start': h['startLine'], 'end': h['endLine']} for h in base[eng][q['id']]]
for s in ('dev', 'heldout'):
    for code in (False, True):
        qs = [q for q in Q if q['set'] == s and not (code and q['kind'] == 'spec-artifact')]
        print(f"\n== {s} {'code-only' if code else 'all'} n={len(qs)}")
        for eng in ('grep', 'lexical'): report(eng, qs, lambda q, b: fill(q, bh(eng, q), b)[0], lambda q: bh(eng, q))
        for g in ('grep', 'nogrep'):
            report('hfy ' + g, qs, lambda q, b: q['packs'][g][str(b)]['items'], lambda q: q['hits_' + g])
            report('hfy ' + g + ' plain fill', qs, lambda q, b: fill(q, q['hits_' + g], b)[0], lambda q: q['hits_' + g][:20])
print('\nrendered pack size (chars/4 of what the model receives) vs budget, grep on')
for b in B:
    x = [q['packs']['grep'][str(b)]['rendered'] / 4 for q in Q]; u = [q['packs']['grep'][str(b)]['used'] for q in Q]; n=[len(q['packs']['grep'][str(b)]['items']) for q in Q]
    print(b, 'usedTokens median/max', st.median(u), max(u), 'rendered median/max', st.median(x), max(x), 'over budget:', sum(v > b for v in x), 'of', len(x), 'ranges median', st.median(n))

# Why was each required range missed? usage: python3 -I diagnose.py dump.json snapsDir [grep|nogrep] [-v]
import json, sys, collections
D = json.load(open(sys.argv[1])); snaps = sys.argv[2]; g = sys.argv[3] if len(sys.argv) > 3 else 'grep'; v = '-v' in sys.argv
def S(rs): return {(r['path'], l) for r in rs for l in range(r['start'], r['end'] + 1)}
def ok(e, s): return 2 * sum((e['path'], l) in s for l in range(e['startLine'], e['endLine'] + 1)) >= e['endLine'] - e['startLine'] + 1
def rank(e, hits):
    s = set()
    for i, h in enumerate(hits):
        if h['path'] == e['path']:
            s |= S([h])
            if ok(e, s): return i + 1
def nlines(repo, p, a, b):
    L = open(f'{snaps}/{repo}/{p}', 'rb').read().decode('utf8', 'replace').split('\n'); return '\n'.join(L[a-1:b])
def stop(q, hits, budget):
    """replays buildPack's loop; returns (number of hits looked at, reason it stopped)"""
    n = used = 0; got = []
    for i, h in enumerate(hits):
        if n >= 10: return i, 'cap of 10 ranges'
        if h['score'] < hits[0]['score'] * .2: return i, 'score ratio 0.2'
        if any(c['path'] == h['path'] and c['start'] <= h['start'] and h['end'] <= c['end'] for c in got): continue
        n += 1; got.append(h)
    return len(hits), 'list ended'
T = collections.defaultdict(collections.Counter); same = collections.Counter(); kinds = collections.Counter()
for q in D['queries']:
    P = q['packs'][g]['8000']['items']; s = S(P); code = q['kind'] != 'spec-artifact'
    for e in q['expect']:
        tot = (q['set'], 'code' if code else 'spec')
        if ok(e, s): T[tot]['FOUND'] += 1; continue
        H = q['hits40_' + g]; r = rank(e, H); n, why = stop(q, H, 8000); deep = rank(e, q['deep_' + g])
        if not any(ok(e, S([c])) for c in D['chunks'][q['repo']] if c['path'] == e['path']): c = 'no single chunk holds half of it' if any(c['path'] == e['path'] for c in D['chunks'][q['repo']]) else 'file not indexed'
        elif r is not None: c = ('in top 40, cut by ' + why) if r > n else 'in top 40, cut by budget/80-line trim'
        elif deep is not None: c = 'retrieved but ranked below 40'
        else: c = 'never retrieved by any channel'
        T[tot][c] += 1
        fp = any(i['path'] == e['path'] for i in P); same[(q['set'], 'right file in pack, wrong lines' if fp else 'file absent from pack')] += code
        if code: kinds[(q['set'], q['kind'])] += 1
        if v: print(q['id'], q['kind'], '|', q['query'][:70], '|', f"{e['path']}:{e['startLine']}-{e['endLine']}", '| rank40', r, 'deep', deep, '| stop', n, why, '|', c, '| samefile' if fp else '| nofile')
for k in sorted(T): print(k, sum(T[k].values()), dict(T[k]))
print('code-only misses:', dict(same)); print('code-only misses by query kind:', dict(kinds))

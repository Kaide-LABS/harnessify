# Small facts quoted in the review. usage: extra_counts.py dump.json
import json, sys
D = json.load(open(sys.argv[1])); Q = [q for q in D['queries'] if q['kind'] != 'spec-artifact']
def S(rs): return {(r['path'], l) for r in rs for l in range(r['start'], r['end'] + 1)}
def share(e, s): return sum((e['path'], l) in s for l in range(e['startLine'], e['endLine'] + 1)) / (e['endLine'] - e['startLine'] + 1)
for s in ('dev', 'heldout'):
    qs = [q for q in Q if q['set'] == s]; E = [(q, e) for q in qs for e in q['expect']]
    single = sum(any(share(e, S([c])) >= .5 for c in D['chunks'][q['repo']] if c['path'] == e['path']) for q, e in E)
    whole = sum(share(e, S(c for c in D['chunks'][q['repo']] if c['path'] == e['path'])) >= .5 for q, e in E)
    miss = [(q, e, share(e, S(q['packs']['grep']['8000']['items']))) for q, e in E]; miss = [m for m in miss if m[2] < .5]
    print(s, 'ranges', len(E), 'half covered by ONE chunk', single, 'by all chunks of the file together', whole, '| misses', len(miss), 'of which some lines are in the pack', sum(m[2] > 0 for m in miss),
          '| half covered by top-60 chunks whole', sum(share(e, S(q['hits_grep'])) >= .5 for q, e in E))
    en = [q for q in qs if q['kind'] == 'exact-name']
    print('   exact-name queries', len(en), 'answered', sum(share(e, S(q['packs']['grep']['8000']['items'])) >= .5 for q in en for e in q['expect']), 'of', sum(len(q['expect']) for q in en), 'ranges')
    n16 = sum(q['packs']['grep']['8000']['items'] == q['packs']['grep']['16000']['items'] for q in qs); print('   packs identical at 8k and 16k:', n16, 'of', len(qs))

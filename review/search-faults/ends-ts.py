# Ends of definitions against tree-sitter. python ends-ts.py <repo> < ends-dump output. "into next": the end lies on or after the first line of the next definition that is not inside this one.
import sys, json, collections
from oracle_langs import parser_for
repo = sys.argv[1]; S = collections.defaultdict(collections.Counter); ex = collections.defaultdict(list)
for l in sys.stdin:
    p, lang, syms = json.loads(l); b = open(f'{repo}/{p}', 'rb').read(); root = parser_for(p, lang).parse(b).root_node
    if root.has_error: S[lang]['files not parsed'] += 1; continue
    D = []; st = [root]
    while st:
        n = st.pop(); st.extend(n.children)
        if n.type == 'variable_declarator' and not any(c.type in ('arrow_function', 'function_expression') for c in n.children): continue
        if any(k in n.type for k in ('function', 'method', 'class', 'struct', 'interface', 'enum', 'trait', 'impl_item', 'object', 'module', 'variable_declarator', 'protocol')) and 'call' not in n.type and 'function_declarator' not in n.type and 'type' not in n.type and 'creation' not in n.type:
            nm = n.child_by_field_name('name') or n.child_by_field_name('type') or n.child_by_field_name('declarator')
            while nm is not None and nm.child_by_field_name('declarator') is not None: nm = nm.child_by_field_name('declarator')
            if nm is None: nm = next((c for c in n.children if 'identifier' in c.type), None)
            if nm is not None: D.append((nm.text.decode(errors='replace').split('<')[0].split('::')[-1], nm.start_point[0] + 1, n.end_point[0] + (1 if n.end_point[1] > 0 else 0), n.start_point[0] + 1))
    byname = collections.defaultdict(list); [byname[d[0]].append(d) for d in D]; used = set()
    for name, a, e in sorted(syms, key=lambda s: s[1]):
        c = [d for d in byname.get(name, []) if a <= d[1] <= a + 60 and d[1] not in used and d[1] <= max(e, a + 40)]
        if not c: S[lang]['not matched'] += 1; continue
        d = min(c, key=lambda d: (d[1], -d[2])); used.add(d[1]); S[lang]['compared'] += 1
        if e < d[2]: S[lang]['short'] += 1; ex[lang, 'short'].append((p, d[1], name, e, d[2]))
        elif e > d[2]:
            nxt = [x for x in D if x[3] > d[2]]; k = 'into next' if nxt and min(x[3] for x in nxt) <= e else 'late'
            S[lang][k] += 1; ex[lang, k].append((p, d[1], name, e, d[2]))
for l, c in S.items(): print(repo.split('/')[-1], l, dict(c))
for k, v in ex.items(): print('    ', *k, '; '.join('%s:%d %s ends %d, true %d' % x for x in v[:: max(1, len(v) // 4)][:4]))

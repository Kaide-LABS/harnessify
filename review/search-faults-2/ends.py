# Ends of definitions against tree-sitter, paired by the exact line. python -I ends.py <repo> < ends-dump output
# early / late by lines; "into next": the end reaches a later definition that is not inside this one. "marked" = END UNCERTAIN
import sys, json, collections, importlib
from tree_sitter import Language, Parser
E = {**dict.fromkeys(['js','jsx','mjs','cjs','tsx'], ('typescript','language_tsx')), **dict.fromkeys(['ts','mts','cts'], ('typescript','language_typescript')), 'py':('python','language'), 'go':('go','language'), 'rb':('ruby','language'), 'php':('php','language_php'), 'rs': ('rust','language'), 'java': ('java','language'), 'kt': ('kotlin','language'), 'kts': ('kotlin','language'), 'scala': ('scala','language'), 'swift': ('swift','language'), 'cs': ('c_sharp','language'), 'c': ('c','language'), **dict.fromkeys(['h','cc','cpp','hpp'], ('cpp','language'))}
N = {'jsx':'js','mjs':'js','cjs':'js','ts':'js','tsx':'js','mts':'js','cts':'js','kts':'kt','h':'c','cc':'c','cpp':'c','hpp':'c'}
KIND = ('function','method','class','struct','interface','enum','trait','impl_item','object','module','protocol','constructor','namespace','type_alias','singleton_method','type_declaration','type_spec','lexical_declaration','variable_declaration','assignment_expression','record','extension','type_definition')
NOT = ('call','invocation','creation','pattern','type_parameters','function_type','object_type','body','modifiers','argument','function_declarator','receiver','heritage','literal','reference')
P = {}; repo = sys.argv[1]; S = collections.defaultdict(collections.Counter); ex = collections.defaultdict(list)
for l in sys.stdin:
    p, syms = json.loads(l); ext = p.rsplit('.',1)[-1].lower(); g = E.get(ext)
    if g is None: continue
    if g not in P: P[g] = Parser(Language(getattr(importlib.import_module('tree_sitter_'+g[0]), g[1])()))
    b = open(f'{repo}/{p}','rb').read(); root = P[g].parse(b).root_node; s = S[N.get(ext, ext)]
    if root.has_error: s['files not parsed'] += 1; continue
    lines = b.decode(errors='replace').split('\n'); D = collections.defaultdict(list); starts = []; st = [root]
    while st:
        n = st.pop(); st.extend(n.children)
        if n.is_named and any(k in n.type for k in KIND) and not any(k in n.type for k in NOT):
            q = n
            if q.parent is not None and q.parent.type in ('type_declaration','export_statement','expression_statement','template_declaration','decorated_definition') and q.type != 'type_declaration': q = q.parent
            a, e = n.start_point[0] + 1, n.end_point[0] + (1 if n.end_point[1] > 0 else 0)
            if ';' == b[q.end_byte-1:q.end_byte].decode(errors='replace'): e = max(e, q.end_point[0] + 1)
            for k in range(a, min(a + 90, e) + 1): D[k].append((a, e))
            if n.type not in ('lexical_declaration','variable_declaration','assignment_expression'): starts.append((a, e))
    starts.sort()
    for name, a, e, u in syms:
        s['all'] += 1; s['marked'] += u
        # the smallest node that begins at this line or up to 90 lines before it (decorators), and whose text names it
        dec = [d for d in D.get(a, []) if d[0] < a and all(x.strip() == '' or x.strip()[0] in '@#[/*' or k < 1 for k, x in enumerate(lines[d[0]-1:a-1]))]; c = dec + [d for d in D.get(a, []) if d[0] == a]
        if not c: s['no partner'] += 1; continue
        s['compared'] += 1; ends = {d[1] for d in c}
        if e in ends: s['right'] += 1; s['marked though right'] += u; continue
        t = max(c, key=lambda d: d[1] - d[0])[1]
        k = 'early' if e < t else 'into next' if any(t < x[0] <= e for x in starts) else 'late'
        s[k] += 1; s[k + ', marked'] += u; ex[N.get(ext, ext), k + (' marked' if u else '')].append(f'{p}:{a} {name} ends {e}, true {t}')
for l, c in S.items(): print(repo.split('/')[-1], l, ', '.join(f'{k} {v}' for k, v in c.items() if v))
for k, v in ex.items(): print('    ', *k, len(v), '; '.join(v[::max(1, len(v)//3)][:3]))

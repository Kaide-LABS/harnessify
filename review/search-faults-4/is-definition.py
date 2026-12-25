# For each name that the tool says is defined at a place: does tree-sitter see a definition there?   python -I is-definition.py <folder> < output of once.mjs
# Prints how often, and each kind of place that is not the "name" of a definition, with examples.
import sys, json, os, collections, importlib
from tree_sitter import Language, Parser
L = {'scala':'scala','kt':'kotlin','kts':'kotlin','swift':'swift','java':'java','cs':'c_sharp','c':'c','h':'cpp','cc':'cpp','cpp':'cpp','hpp':'cpp','cxx':'cpp','py':'python','pyi':'python','js':'javascript','jsx':'javascript','mjs':'javascript','cjs':'javascript','ts':'typescript','mts':'typescript','cts':'typescript','tsx':'tsx','go':'go','rs':'rust','php':'php','rb':'ruby'}
C = {}
def parser(e):
    k = L[e]
    if k not in C:
        m = importlib.import_module('tree_sitter_' + ('typescript' if k == 'tsx' else k)); f = {'typescript':'language_typescript','tsx':'language_tsx','php':'language_php'}.get(k, 'language')
        C[k] = Parser(Language(getattr(m, f)()))
    return C[k]
repo = sys.argv[1]; T = {}; n = good = 0; bad = collections.defaultdict(list)
USE = ('call','extends','superclass','super_interfaces','base_list','base_class','type_list','argument','import','assert','return','annotation','invocation','creation','reference')
for l in sys.stdin:
    w, p, line = json.loads(l); n += 1; e = p.rsplit('.', 1)[-1].lower()
    if e not in L: bad['no parser for .' + e].append((w, p, line)); continue
    if p not in T: T[p] = parser(e).parse(open(f'{repo}/{p}', 'rb').read())
    hits = []; st = [T[p].root_node]
    while st:
        x = st.pop()
        if x.start_point[0] > line - 1 or x.end_point[0] < line - 1: continue
        if x.child_count == 0 and x.text.decode('utf8', 'replace').strip('$@`:?!=') == w: hits.append(x)
        st.extend(x.children)
    if not hits: bad['not a word of its own'].append((w, p, line)); continue
    x = hits[0]; chain = []; field = None; y = x
    for _ in range(4):
        u = y.parent
        if u is None: break
        f = next((u.field_name_for_child(i) for i, c in enumerate(u.children) if c == y), None); chain.append(f'{u.type}.{f}'); y = u
    first = chain[0] if chain else ''
    if first.endswith('.name') and not any(u in first for u in USE): good += 1
    else: bad[' < '.join(chain[:3])].append((w, p, line))
print(f'{os.path.basename(repo)}: {n} told "none found", {good} plain definitions, {n - good} to look at')
for k, v in sorted(bad.items(), key=lambda t: -len(t[1])): print(f'  {len(v):4} {k}   e.g. ' + '; '.join(f'{w} {p}:{l}' for w, p, l in v[:2]))

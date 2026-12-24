"""Compares the end line of every Python definition in the tool's symbol table with Python's own parser; for Go, with the first '}' in column 0. python3 ends.py REPO < symbols"""
import ast, json, sys, warnings
warnings.filterwarnings('ignore'); repo = sys.argv[1]; T = {}; bad = {}; n = {}; ex = {}
def truth(p):
    s = open(f'{repo}/{p}', encoding='utf8', errors='replace').read()
    if p.endswith('.py'):
        try: t = ast.parse(s)
        except Exception: return None
        return [(x.name, min([x.lineno] + [d.lineno for d in x.decorator_list]), x.lineno, x.end_lineno, type(x).__name__) for x in ast.walk(t) if isinstance(x, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))]
    import re
    L = s.split('\n'); out = []; raw = False
    for i, l in enumerate(L):
        m = re.match(r'func\s+(?:\([^)]*\)\s*)?(\w+)', l)
        if m: out.append((m[1], i+1, i+1, i+1 if l.rstrip().endswith('}') else next((j+1 for j in range(i+1, len(L)) if L[j].startswith('}')), len(L)), 'func'))
    return out
seen = set()
for l in sys.stdin:
    p, name, a, b = json.loads(l)
    if p not in T: T[p] = truth(p)
    if T[p] is None: continue
    m = [x for x in T[p] if x[0] == name and a <= x[2] and x[2] <= max(b, a + 80) and (p, name, x[2]) not in seen]
    if not m: continue
    x = min(m, key=lambda x: x[2] - a); seen.add((p, name, x[2])); k = x[4]
    n[k] = n.get(k, 0) + 1
    if b < x[3]: bad[k, 'cut short'] = bad.get((k, 'cut short'), 0) + 1; ex.setdefault((k, 'short'), []).append(f'{p}:{x[2]} ends {b}, true {x[3]}')
    elif b > x[3]: bad[k, 'too long'] = bad.get((k, 'too long'), 0) + 1
for p, v in T.items():
    for x in v or []:
        if (p, x[0], x[2]) not in seen: bad[x[4], 'not in table'] = bad.get((x[4], 'not in table'), 0) + 1
print(n, bad)
for k, v in ex.items(): print(' ', k, v[:: max(1, len(v)//4)][:5])

# Compares oracle-dump.mjs with tree-sitter, an independent parser. Files that tree-sitter cannot parse without an error are left out and counted.
# needs pip packages tree-sitter and tree-sitter-<language>; python oracle.py <repo> < dump     hidden = calls in code that the scanner blanked; leaked = "name(" in a string or comment that it took for code
import sys, json, collections
import importlib
from tree_sitter import Language, Parser
def get_parser(g):
    mod, fn = {'tsx': ('typescript', 'language_tsx'), 'typescript': ('typescript', 'language_typescript'), 'csharp': ('c_sharp', 'language'), 'php': ('php', 'language_php')}.get(g, (g, 'language'))
    return Parser(Language(getattr(importlib.import_module('tree_sitter_' + mod), fn)()))
repo = sys.argv[1]
G = {'js': 'tsx', 'py': 'python', 'go': 'go', 'rust': 'rust', 'java': 'java', 'swift': 'swift', 'cs': 'csharp', 'php': 'php', 'ruby': 'ruby', 'c': 'cpp'}
E = {'kt': 'kotlin', 'kts': 'kotlin', 'scala': 'scala', 'ts': 'typescript', 'mts': 'typescript', 'cts': 'typescript', 'c': 'c', 'h': 'cpp'}
P = {}
HOLE = ('interpolation', 'template_substitution', 'interpolated_expression', 'jsx_expression', 'interpolated_string_expression_hole', 'format_expression')
def val(x): return x() if callable(x) else x
def typ(n): return val(n.kind) if hasattr(n, 'kind') else val(n.type)
def spans(root):
    # paint text ranges, then holes over them, top down
    out = []; st = [root]
    while st:
        n = st.pop(); t = typ(n)
        text = ('comment' in t or t in ('string_content', 'string_fragment', 'template_string', 'raw_string_literal', 'char_literal', 'character', 'rune_literal', 'regex', 'regex_pattern', 'text', 'jsx_text', 'heredoc_body', 'heredoc', 'nowdoc', 'nowdoc_body', 'encapsed_string', 'string_value', 'text_interpolation', 'line_str_text', 'multi_line_str_text')
                or ('string' in t and not t.startswith('concatenated') and t not in ('string_type', 'template_literal_type', 'string_interpolation_hole'))) 
        hole = 'interpol' in t and 'string' not in t and t != 'text_interpolation' or t in HOLE
        if hole: out.append((val(n.start_byte), val(n.end_byte), 1))
        elif text: out.append((val(n.start_byte), val(n.end_byte), 0))
        k = val(n.child_count)
        for i in range(k - 1, -1, -1): st.append(n.child(i))
    return out
S = collections.defaultdict(lambda: [0, 0, 0, 0, 0]); bad = []
for l in sys.stdin:
    p, lang, at = json.loads(l)
    if not at: continue
    g = E.get(p.rsplit('.', 1)[-1].lower(), G.get(lang))
    if g not in P: P[g] = get_parser(g)
    b = open(f'{repo}/{p}', 'rb').read()
    try: tree = P[g].parse(b)
    except TypeError: tree = P[g].parse(b.decode())
    root = val(tree.root_node); s = S[lang]; s[0] += 1
    if val(root.has_error): s[1] += 1; continue
    mark = bytearray(b'\1') * len(b)
    for a, e, v in spans(root): mark[a:e] = bytes([v]) * (e - a)
    h = [x for x in at if mark[x[0]] and not x[2]]; k = [x for x in at if not mark[x[0]] and x[2]]
    s[2] += sum(1 for x in at if mark[x[0]]); s[3] += len(h); s[4] += len(k)
    if h or k: bad.append((len(h), len(k), p, [(b[:x[0]].count(b'\n') + 1, x[1]) for x in (h or k)[:3]]))
for k, s in S.items(): print(f'{repo.split("/")[-1]:12} {k:7} files {s[0]:5} (not parsed {s[1]}), calls {s[2]:7}, hidden {s[3]:5}, leaked {s[4]}')
for x in sorted(bad, reverse=True)[:6]: print('     hidden %d leaked %d %s %s' % x)
for x in sorted((x for x in bad if x[0] == 0), key=lambda x: -x[1])[:3]: print('     hidden %d leaked %d %s %s' % x)

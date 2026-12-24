# Independent list of call sites: every "name(" that tree-sitter parses as a call. python truth.py <repo> < oracle-dump output > truth.jsonl   ([path, line, name], or [path] for a file it cannot parse)
import sys, json, importlib
from tree_sitter import Language, Parser
from oracle_langs import parser_for
repo = sys.argv[1]
for l in sys.stdin:
    p, lang, at = json.loads(l)
    if not at: continue
    b = open(f'{repo}/{p}', 'rb').read(); root = parser_for(p, lang).parse(b).root_node
    if root.has_error: print(json.dumps([p])); continue
    opens = set(); st = [root]
    while st:
        n = st.pop()
        for c in n.children:
            if c.type in ('arguments', 'argument_list', 'value_arguments', 'call_suffix', 'token_tree') and ('call' in n.type or 'invocation' in n.type or 'creation' in n.type or 'new' in n.type or n.type in ('decorator', 'instance_expression')): opens.add(c.start_byte)
            st.append(c)
    line = 1; last = 0
    for o, name, _ in at:
        line += b.count(b'\n', last, o); last = o
        if o + len(name) in opens: print(json.dumps([p, line, name]))

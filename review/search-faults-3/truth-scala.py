# Scala: every place that runs a method, by tree-sitter: calls, and names of methods defined without parameters ("def x = 1"), also inside s"$x".   python -I truth-scala.py <repo> < paths
import sys, json
from tree_sitter import Language, Parser
import tree_sitter_scala
P = Parser(Language(tree_sitter_scala.language())); repo = sys.argv[1]; files = {}; bare = set(); other = set()
def walk(r):
    st = [r]
    while st:
        n = st.pop(); st.extend(n.children); yield n
for p in map(str.strip, sys.stdin):
    if not p.endswith('.scala'): continue
    r = P.parse(open(f'{repo}/{p}', 'rb').read()).root_node; files[p] = r
    for n in walk(r):
        if n.type in ('function_definition', 'function_declaration'):
            i = n.child_by_field_name('name'); has = any(c.type == 'parameters' for c in n.children); (other if has else bare).add(i.text.decode())
        elif n.type in ('val_definition', 'var_definition', 'val_declaration', 'var_declaration', 'parameter', 'class_parameter', 'val_enumerator', 'enumerator', 'binding', 'typed_pattern', 'capture_pattern', 'case_clause'):
            for c in ([n.child_by_field_name('pattern') or n.child_by_field_name('name')] if n.type != 'case_clause' else []):
                if c is not None: other.update(x.text.decode() for x in walk(c) if x.type == 'identifier')
only = bare - other   # a name that is a method without parameters and nothing else in the project
for p, r in files.items():
    for n in walk(r):
        if n.type != 'identifier': continue
        u = n.parent; name = n.text.decode()
        if u.type in ('function_definition', 'function_declaration') and u.child_by_field_name('name') == n: continue
        if u.type in ('import_declaration', 'package_identifier', 'namespace_selectors', 'arrow_renamed_identifier') or any(a.type in ('import_declaration',) for a in (u, u.parent or u)): continue
        if u.type == 'assignment_expression' and u.parent.type == 'arguments': continue  # a named argument
        call = u.type == 'call_expression' and u.child_by_field_name('function') == n or (u.type == 'field_expression' and u.child_by_field_name('field') == n and u.parent.type == 'call_expression' and u.parent.child_by_field_name('function') == u)
        if call: print(json.dumps([p, n.start_point[0] + 1, name, 'call']))
        elif name in only: print(json.dumps([p, n.start_point[0] + 1, name, 'in-string' if u.type in ('interpolated_string', 'interpolation') else 'bare']))

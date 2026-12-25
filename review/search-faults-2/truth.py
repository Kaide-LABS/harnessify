# Calls by an independent parser: Python's own for .py, tree-sitter for the rest. python -I truth.py <repo> < paths     prints [path, line, name, kind]; [path] if it can not be parsed; kind "lambda" = foo { ... } without brackets
import sys, json, ast, importlib, warnings
from tree_sitter import Language, Parser
warnings.simplefilter('ignore'); sys.setrecursionlimit(20000)
E = {**dict.fromkeys(['js','jsx','mjs','cjs','tsx'], ('typescript','language_tsx')), **dict.fromkeys(['ts','mts','cts'], ('typescript','language_typescript')), 'rs': ('rust','language'), 'java': ('java','language'), 'kt': ('kotlin','language'), 'kts': ('kotlin','language'), 'scala': ('scala','language'), 'swift': ('swift','language'), 'cs': ('c_sharp','language'), 'c': ('c','language'), **dict.fromkeys(['h','cc','cpp','hpp'], ('cpp','language'))}
P = {}; repo = sys.argv[1]
def put(*v): print(json.dumps(v))
IDS = ('identifier', 'simple_identifier', 'type_identifier', 'field_identifier', 'property_identifier', 'private_property_identifier')
def last_id(n):
    """The name that is called: the last identifier of the callee, not inside type arguments."""
    if n.type in IDS: return n
    if n.type == 'generic_name' or n.type in ('generic_function', 'generic_type', 'template_function', 'template_method', 'instantiation_expression'): return next((last_id(c) for c in n.children if c.is_named), None)
    if n.type in ('member_expression','field_access','field_expression','scoped_identifier','qualified_identifier','qualified_name','navigation_expression','navigation_suffix','member_access_expression','non_null_expression','scoped_type_identifier','conditional_access_expression','member_binding_expression','nested_identifier','user_type','stable_type_identifier','template_type'):
        return next((r for c in reversed(n.children) if c.is_named and c.type not in ('type_arguments','type_argument_list','template_argument_list') for r in [last_id(c)] if r is not None), None)
    return None
for p in sys.stdin:
    p = p.rstrip('\n'); ext = p.rsplit('.', 1)[-1].lower()
    try: b = open(f'{repo}/{p}', 'rb').read()
    except OSError: continue
    if ext == 'py':
        try: t = ast.parse(b)
        except (SyntaxError, ValueError, RecursionError): put(p); continue
        for n in ast.walk(t):
            if isinstance(n, ast.Call):
                f = n.func; name = f.id if isinstance(f, ast.Name) else f.attr if isinstance(f, ast.Attribute) else None
                if name: put(p, f.end_lineno, name, 'call')
        continue
    if ext not in E: continue
    if E[ext] not in P: P[E[ext]] = Parser(Language(getattr(importlib.import_module('tree_sitter_' + E[ext][0]), E[ext][1])()))
    root = P[E[ext]].parse(b).root_node
    if root.has_error: put(p); continue
    st = [root]
    while st:
        n = st.pop(); st.extend(n.children); t = n.type; f = None; kind = 'call'
        if t in ('call_expression', 'method_invocation', 'invocation_expression', 'constructor_expression'):
            f = n.child_by_field_name('function') or n.child_by_field_name('name') or n.children[0]
            tail = b[f.end_byte:n.end_byte].lstrip()[:1]
            if t == 'call_expression' and tail == b'{': kind = 'lambda'
            elif tail == b'`': kind = 'tagged'
            elif tail == b'[': continue  # a[1] in Swift, not a call
        elif t in ('new_expression', 'object_creation_expression', 'instance_expression'):
            f = n.child_by_field_name('constructor') or n.child_by_field_name('type') or next((c for c in n.children if c.is_named), None)
            if not any(c.type in ('arguments', 'argument_list') for c in n.children): kind = 'new'
        elif t == 'macro_invocation': f = n.child_by_field_name('macro'); kind = 'macro'
        elif t == 'token_tree':
            for a, c in zip(n.children, n.children[1:]):
                if a.type == 'identifier' and c.type == 'token_tree' and c.text[:1] == b'(' and a.end_byte == c.start_byte: put(p, a.start_point[0] + 1, a.text.decode(errors='replace'), 'call')
        elif t in ('jsx_opening_element', 'jsx_self_closing_element'):
            f = n.child_by_field_name('name'); kind = 'jsx'
            if f is not None and f.text[:1].islower(): f = None
        if f is not None:
            i = last_id(f)
            if i is not None: put(p, i.start_point[0] + 1, i.text.decode(errors='replace').lstrip('#'), kind)

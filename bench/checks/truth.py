# Every call in a project by tree-sitter, one line of JSON each: [path, line, name, kind]; [path] alone if a file has errors. For Ruby use truth-ruby.rb.   python -I truth.py <repo> > truth.jsonl
import sys, json, subprocess, importlib
from tree_sitter import Language, Parser
repo = sys.argv[1]
L = {'scala': 'scala', 'kt': 'kotlin', 'kts': 'kotlin', 'swift': 'swift', 'java': 'java', 'cs': 'c_sharp', 'c': 'c', 'h': 'c', 'cc': 'cpp', 'cpp': 'cpp', 'hpp': 'cpp', 'py': 'python', 'js': 'javascript', 'jsx': 'javascript', 'mjs': 'javascript', 'cjs': 'javascript', 'ts': 'typescript', 'mts': 'typescript', 'tsx': 'tsx', 'go': 'go', 'rs': 'rust', 'php': 'php'}
# node type -> the field that holds what is called (None: the first child)
CALL = {'call_expression': 'function', 'call': 'function', 'invocation_expression': 'function', 'method_invocation': 'name', 'object_creation_expression': 'type', 'new_expression': 'constructor', 'macro_invocation': 'macro', 'function_call_expression': 'function', 'member_call_expression': 'name', 'scoped_call_expression': 'name', 'nullsafe_member_call_expression': 'name', 'instance_expression': None, 'infix_expression': 'operator', 'jsx_opening_element': 'name', 'jsx_self_closing_element': 'name', 'decorator': None, 'generic_function': 'function', 'constructor_invocation': None}
PART = ('field', 'property', 'name', 'attribute', 'function', 'method', 'operand')
IDS = ('identifier', 'simple_identifier', 'field_identifier', 'property_identifier', 'type_identifier', 'name', 'namespace_identifier')
C = {}
def parser(e):
    k = L[e]
    if k not in C:
        m = importlib.import_module('tree_sitter_' + ('typescript' if k == 'tsx' else k)); f = {'typescript': 'language_typescript', 'tsx': 'language_tsx', 'php': 'language_php'}.get(k, 'language')
        C[k] = Parser(Language(getattr(m, f)()))
    return C[k]
def last(x):  # the last name of "a.b::c<T>"
    while x is not None and x.type not in IDS:
        if x.type in ('type_arguments', 'template_argument_list', 'arguments', 'string'): return None
        y = next((c for f in PART if (c := x.child_by_field_name(f)) is not None), None)
        if y is None:
            named = [c for c in x.named_children if c.type not in ('type_arguments', 'template_argument_list', 'type_argument_list', 'arguments', 'value_arguments', 'call_suffix', 'argument_list', 'comment')]
            y = named[-1] if named else None
        x = y
    return x
for p in subprocess.run(['git', 'ls-files', '-z'], cwd=repo, capture_output=True, check=True).stdout.decode().split('\0'):
    e = p.rsplit('.', 1)[-1].lower()
    if e not in L: continue
    try: b = open(f'{repo}/{p}', 'rb').read()
    except OSError: continue
    if len(b) > 400_000: continue
    t = parser(e).parse(b)
    if t.root_node.has_error: print(json.dumps([p]))
    st = [t.root_node]
    while st:
        x = st.pop(); st.extend(x.children)
        if x.type not in CALL or not x.is_named: continue
        f = CALL[x.type]; y = x.child_by_field_name(f) if f else None
        n = last(y if y is not None else (x.named_children[0] if x.named_children else None))
        if n is not None: print(json.dumps([p, n.start_point[0] + 1, n.text.decode('utf8', 'replace'), {'infix_expression': 'infix', 'decorator': 'attr', 'macro_invocation': 'macro'}.get(x.type, 'jsx' if 'jsx' in x.type else 'call')]))

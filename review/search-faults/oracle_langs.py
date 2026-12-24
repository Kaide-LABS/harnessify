import importlib
from tree_sitter import Language, Parser
G = {'js': 'tsx', 'py': 'python', 'go': 'go', 'rust': 'rust', 'java': 'java', 'swift': 'swift', 'cs': 'csharp', 'php': 'php', 'ruby': 'ruby', 'c': 'cpp'}
E = {'kt': 'kotlin', 'kts': 'kotlin', 'scala': 'scala', 'ts': 'typescript', 'mts': 'typescript', 'cts': 'typescript', 'c': 'c', 'h': 'cpp'}
P = {}
def parser_for(path, lang):
    g = E.get(path.rsplit('.', 1)[-1].lower(), G.get(lang))
    if g not in P:
        mod, fn = {'tsx': ('typescript', 'language_tsx'), 'typescript': ('typescript', 'language_typescript'), 'csharp': ('c_sharp', 'language'), 'php': ('php', 'language_php')}.get(g, (g, 'language'))
        P[g] = Parser(Language(getattr(importlib.import_module('tree_sitter_' + mod), fn)()))
    return P[g]

"""Fails if any text to be pushed holds hidden-set text. python3 leakcheck.py HIDDEN.json BASE  (run in the repository; reads the diff BASE..HEAD, commit messages and staged changes)
Looks for: 4-word runs of a question, answer or note; key ranges written as path:start-end; key paths near an id of that question; the pass phrase (env HIDDEN_PASS)."""
import json, os, re, subprocess, sys
g = lambda *a: subprocess.run(['git', *a], capture_output=True, text=True, errors='replace').stdout
base = sys.argv[2]
added = lambda t: '\n'.join(l[1:] for l in t.split('\n') if l.startswith('+') and not l.startswith('+++'))
text = added(g('diff', f'{base}..HEAD')) + '\n' + g('log', '--format=%B', f'{base}..HEAD') + '\n' + added(g('diff', '--cached')) + '\n' + '\n'.join(added(g('show', c, '--format=')) for c in g('rev-list', f'{base}..HEAD').split())
norm = lambda s: re.findall(r'[a-z0-9_]+', s.lower())
have = norm(text); grams = {tuple(have[i:i+4]) for i in range(len(have) - 3)}
bad = []
for q in json.load(open(sys.argv[1]))['queries']:
    for f in ('query', 'answer', 'note'):
        w = norm(q.get(f) or '')
        for i in range(len(w) - 3):
            if tuple(w[i:i+4]) in grams: bad.append((q['id'], f, i))
    for n, e in enumerate(q['expect']):
        if re.search(re.escape(e['path']) + r'\D{1,30}' + str(e['startLine']) + r'\b', text) or f"{e['startLine']}-{e['endLine']}" in text: bad.append((q['id'], 'range', n))
    for l in text.split('\n'):
        if q['id'] in l and any(e['path'] in l or e['path'].split('/')[-1] in l for e in q['expect']): bad.append((q['id'], 'path', l.count('')))
p = os.environ.get('HIDDEN_PASS')
if p and p in text: bad.append(('-', 'PASS PHRASE', 0))
print('LEAK' if bad else 'clean', bad[:20], f'({len(have)} words checked)'); sys.exit(bool(bad))

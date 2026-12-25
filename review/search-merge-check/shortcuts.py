# Names in odd files: is the place named, or does the answer say what it did not look at?   python3 -I shortcuts.py <src dir> <empty work folder>
import sys, os, subprocess, re, itertools, json
from concurrent.futures import ThreadPoolExecutor
src, W = sys.argv[1:]; pad = b'x = 1\n'
NAMES = {'target_fn': 'target-fn', 'getDisplayField': 'get-display-field', 'x_y_zed': 'x-y-zed', '$target_fn': None, 'größe_fn': 'größe-fn', 'имя_функции': 'имя-функции', '数据_fn': '数据-fn', 'a2b_c3D': None, 'target__fn': None}
enc = lambda t, e: t.encode(e)
FORMS = {
 'plain': lambda n, h: enc(f'x {n}(1)\n', 'utf8'),
 'hyphens': lambda n, h: h and enc(f'<{h} a="1">\n', 'utf8'),
 'hyphens after \\n': lambda n, h: h and enc(f's = "a\\n{h}"\n', 'utf8'),
 'hyphens inside more hyphens': lambda n, h: h and enc(f'data-{h}-x\n', 'utf8'),
 'hyphens, one stray zero byte': lambda n, h: h and enc(f'ab\0c\n<{h}>\n', 'utf8'),
 'hyphens, UTF-16 LE': lambda n, h: h and b'\xff\xfe' + enc(f'<{h}>\n', 'utf-16-le'),
 'UTF-16 LE with mark': lambda n, h: b'\xff\xfe' + enc(f'x {n}(1)\n', 'utf-16-le'),
 'UTF-16 BE with mark': lambda n, h: b'\xfe\xff' + enc(f'x {n}(1)\n', 'utf-16-be'),
 'UTF-16 LE without mark': lambda n, h: enc(f'x {n}(1)\n', 'utf-16-le'),
 'stray zero byte elsewhere': lambda n, h: enc(f'ab\0c\nx {n}(1)\n', 'utf8'),
 'zero byte right after the name': lambda n, h: enc(f'x {n}\0(1)\n', 'utf8'),
 'zero byte before the name': lambda n, h: enc(f'q\0{n}(1)\n', 'utf8'),
 'line of 3 MB': lambda n, h: b'ab ' * 1000000 + enc(f' {n}(1) ', 'utf8') + b'cd ' * 9 + b'\n',
 'line of 3 MB, zero byte': lambda n, h: b'ab ' * 1000000 + enc(f' {n}(1) ', 'utf8') + b'\0\n',
 'after \\n in a string': lambda n, h: enc(f's = "a\\n{n}(1)"\n', 'utf8'),
 'after 20 MB of files with zero bytes': lambda n, h: b'\0' + b'ab ' * 1400000 + enc(f' {n}(1)\n', 'utf8'),
}
def one(job):
    i, (name, form, ext) = job; body = FORMS[form](name, NAMES[name])
    if not body: return None
    d = f'{W}/{i}'; os.makedirs(d); subprocess.run(['git', 'init', '-q', d]); n = name
    head = f'<?php\nfunction {n[1:]}() {{ {n} = 1; }}\n' if n[0] == '$' else f'def {n}(x):\n    return x\n'
    if n[0] == '$': head = f'<?php\n{n} = function() {{}};\n'
    open(f'{d}/a.' + ('php' if n[0] == '$' else 'py'), 'w', encoding='utf8').write(head); open(f'{d}/use.{ext}', 'wb').write(body)
    if form.startswith('after 20 MB'):
        for j in range(6): open(f'{d}/b{j}.bin', 'wb').write(b'\0' + b'zz ' * 1300000)
    out = []
    for r in (0, 1):
        t = subprocess.run(['node', '--no-warnings', f'{src}/cli.ts', '--repo', d, 'pack', f'what calls {n}()?'], capture_output=True, timeout=100).stdout.decode('utf8', 'replace')
        out.append(next((l for l in t.split('\n') if l.startswith('calls of')), 'no word about callers'))
    a = out[0]; told = f'use.{ext}' in a
    claim = 'none found' in a or 'one place only' in a or ('only indexed files' not in a and 'found' not in a and 'no word' not in a)
    v = 'named' if told else 'HIDDEN' if claim else 'not claimed'
    if out[1] != a: v += ', SECOND ANSWER DIFFERS'
    subprocess.run(['rm', '-rf', d]); return v, name, form, ext, a
jobs = list(enumerate(itertools.product(NAMES, FORMS, ('erb', 'py', 'dat')))); jobs = [j for j in jobs if not (j[1][1].startswith(('line of', 'after 20')) and (j[1][2] == 'py' or j[1][0] not in ('target_fn', 'größe_fn', 'имя_функции')))]
with ThreadPoolExecutor(2) as ex: R = [r for r in ex.map(one, jobs) if r]
import collections; print(len(R), 'cases', dict(collections.Counter(r[0] for r in R)))
for r in R:
    if r[0] != 'named': print(' | '.join(r)[:330])

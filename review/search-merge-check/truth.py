# Every sentence against a plain search of all files that git does not ignore. A place that the answer neither lists nor admits is an error.   python3 -I truth.py <repo> <answers.json>
import sys, re, json, subprocess, os, collections
repo, A = sys.argv[1], json.load(open(sys.argv[2])); key = lambda s: s.replace('_', '').lower(); K = {key(x['name']) for x in A}; at = collections.defaultdict(set); times = collections.Counter(); kind = {}
files = sorted({p for p in subprocess.run(['git','ls-files','-z','-c','-o','--exclude-standard'], cwd=repo, capture_output=True).stdout.decode().split('\0') if p})
for p in files:
    f = os.path.join(repo, p)
    if os.path.islink(f) or not os.path.isfile(f): continue
    b = open(f, 'rb').read(); base = p.rsplit('/', 1)[-1].lower()
    # what the answers may leave out if they say so, by my own rules
    if re.search(r'secret|credential|passw|private|token|(^|[._-])(key|keys|local|auth)([._-]|$)|^\.', base) or '/.' in '/' + p: kind[p] = 'look like secret'
    elif re.match(rb'PK\x03\x04|\x1f\x8b|BZh|\xfd7zXZ|\x28\xb5\x2f\xfd|%PDF', b) or b[257:262] == b'ustar': kind[p] = 'packed file'
    elif re.match(rb'\x7fELF|MZ|\0asm|\xca\xfe\xba\xbe|!<arch>|[\xce\xcf]\xfa\xed\xfe', b) and 0 in b: kind[p] = 'librar'
    for i, l in enumerate(b.split(b'\n'), 1):
        for m in re.finditer(rb'[A-Za-z0-9_]+', l):
            k = key(m[0].decode())
            if k in K: at[k].add(f'{p}:{i}'); times[k] += 1
c = collections.Counter(); bad = collections.defaultdict(list); one = {}
for x in A:
    n = x['note']
    if x['r']:
        c['asked twice'] += 1
        if n != one[x['name']]: bad['second answer differs'].append((x['name'], one[x['name']], n))
        continue
    one[x['name']] = n
    if n is None: c['no word about callers'] += 1; continue
    W = at[key(x['name'])]; no = lambda w: bad[w].append((x['name'], n[:350], sorted(W)[:5])); listed = set(x['listed']); ment = {m['at'] for m in x['mentions']}
    said = lambda p: kind.get(p.rsplit(':', 1)[0], '?') in n or (kind.get(p.rsplit(':', 1)[0]) == 'look like secret' and 'looks like a secret' in n)
    admitted = lambda p: any(u.startswith(p.rsplit(':', 1)[0] + ' (') for u in x['unseen']) or (p not in listed | ment and said(p))
    m = re.search(r'none found outside (.*):(\d+), the only place of the name in the (\d+) files?', n)
    if m:
        c['none found'] += 1
        o = {p for p in W if p != f'{m[1]}:{m[2]}'}
        if o and all(map(said, o)): c['   of these: it stands in a file that the same answer says was not opened'] += 1; print('   set aside:', x['name'], sorted(o)[:2])
        elif W != {f'{m[1]}:{m[2]}'} or times[key(x['name'])] != 1: no('NONE FOUND is false')
        if int(m[3]) != len(files): no('number of files')
        continue
    if 'in one place only' in n:
        c['one place only'] += 1
        if len({p for p in W if not admitted(p)}) > 1 or 'also stands in the text in' in n: no('ONE PLACE ONLY is false')
    f = re.search(r'^calls of \S+: (\d+) found', n)
    if f:
        c['calls found'] += 1
        if int(f[1]) > len(W) and int(f[1]) > sum(times[key(x['name'])] for _ in [0]): no('more calls than places')
        if not set(x['calls']) <= W: no('a call where the name does not stand')
        continue
    c['no certain call'] += 1; scope = 'only indexed files that the name leads to were searched' in n
    m = re.search(r'the name also stands in the text in (at least )?(\d+) other places?(?:, written in another way in (\d+) of them)?', n)
    if m:
        real = int(m[2]) - int(m[3] or 0); rest = W - listed; c['at least N' if m[1] else 'exactly N'] += 1
        if real > len(rest): no('NUMBER TOO HIGH')
        if m[1] and not scope and 'was not searched' not in n and 'there may be more' not in n: no('AT LEAST without its scope')
        if not m[1] and real != len([p for p in rest if not admitted(p)]): no('exact number is wrong')
    if not scope and not re.search('at least|there may be more|was not searched', n):
        hid = [p for p in W - listed - ment if not admitted(p)]
        if hid: no('A PLACE IS HIDDEN')
ms = sorted(x['ms'] for x in A); print(os.path.basename(repo), len(files), 'files', len(one), 'names', dict(c), f'median {ms[len(ms)//2]:.0f} ms, slowest {ms[-1]:.0f} ms')
for w, l in bad.items(): print(f'   {w}: {len(l)}'); [print('      ', y) for y in l[:3]]

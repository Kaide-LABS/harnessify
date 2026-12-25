# Checks every sentence of the answers of ask.mjs from the bytes of the files, with Python and git alone.   python3 -I check.py <repo> <now.json> [main.json]
import sys, os, re, json, subprocess, collections
repo = sys.argv[1]; now = json.load(open(sys.argv[2])); old = {x['name']: x for x in json.load(open(sys.argv[3]))} if len(sys.argv) > 3 else {}
git = lambda *a: [p for p in subprocess.run(['git','ls-files','-z',*a],cwd=repo,capture_output=True,check=True).stdout.decode().split('\0') if p]
files = sorted(set(git('-c','-o','--exclude-standard'))); ignored = [p for p in git('-o','-i','--exclude-standard','--directory') if not p.startswith('.hfy')]
key = lambda s: s.replace('_','').lower(); names = {key(x['name']) for x in now}; at = collections.defaultdict(dict); times = collections.Counter(); lines = {}
packed = media = 0
for p in files:
    f = os.path.join(repo, p)
    if os.path.islink(f) or not os.path.isfile(f): continue
    b = open(f,'rb').read()
    if re.match(rb'PK\x03\x04|\x1f[\x8b\x9d]|BZh|\x28\xb5\x2f\xfd|\x04\x22\x4d\x18|\xfd7zXZ|7z\xbc\xaf|%PDF', b) or re.search(r'\.(br|lzma|deb|rpm|dmg)$', p): packed += 1; continue
    if 0 in b and re.search(r'(^|[._-])keys?[._-]|secret|token|private|passw', p.rsplit('/',1)[-1].lower()): continue  # the tool names these as names that look like secrets, not as pictures
    if 0 in b and re.match(rb'\x89PNG|\xff\xd8\xff|GIF8|RIFF|OggS|ID3|wOF[F2]|\0\x01\0\0\0|OTTO|....ftyp', b, re.S): media += 1; continue
    for i, l in enumerate(b.split(b'\n'), 1):
        for m in re.finditer(rb'[A-Za-z0-9_]+', l):
            k = key(m[0].decode())
            if k in names: at[k][f'{p}:{i}'] = l.decode('utf8','replace'); times[k] += 1
bad = collections.defaultdict(list); c = collections.Counter()
for x in now:
    k = key(x['name']); W = at[k]; note = next((n for n in x['notes'] if n.startswith('calls of ')), None)
    if note is None: c['no word about callers'] += 1; continue
    def no(what): bad[what].append((x['r'], x['name'], note[:420]))
    if x.get('error'): no('error')
    m = re.search(r'none found outside (.*):(\d+), the only place of the name in the (\d+) files? that git does not ignore(.*)', note)
    if m:
        c['none found'] += 1; shown = re.search(r'^That line(, which the index lists as a definition)?: (.*)$', note, re.M); pl = f'{m[1]}:{m[2]}'; s = m[4]
        if int(m[3]) != len(files): no('number of files')
        if list(W) != [pl] or times[k] != 1: no('only place')
        sq = lambda t: re.sub(r'\W','',t,flags=re.A)
        if not shown or (sq(shown[2]) not in sq(W.get(pl,'')) and 'removed by hfy' not in shown[2]): no('shown line')
        if shown and len(x['name']) < 100 and key(x['name']) not in key(re.sub(r'[^\w]','',shown[2])): no('shown line lacks the name')
        g = re.search(r'(\d+) packed', s); 
        if int(g[1] if g else 0) != packed: no('packed')
        g = re.search(r'(\d+) pictures?, sound', s)
        if int(g[1] if g else 0) != media: no('pictures')
        if bool(ignored) != ('git ignores, so not looked at' in s): no('ignored')
        continue
    f = re.search(r'^calls of \S+: (\d+) found, (all shown|shown|(\d+) shown, (\d+) NOT shown)', note)
    inside = lambda p: any(a == p.rsplit(':',1)[0] and s <= int(p.rsplit(':',1)[1]) <= e for a, s, e in x['items'])
    if f:
        c['calls'] += 1; have = sum(map(inside, x['calls']))
        if int(f[1]) != len(x['calls']) or have != (int(f[3]) if f[3] else int(f[1])): no('number of calls or shown')
    else: c['no certain call'] += 1
    for p in set(x['listed'] + x['mentions']):
        if p not in W and x['unseen'] is not None and not any(o in note for o in ('?',)): c['place where the exact name does not stand (other spelling)'] += 1; break
    m = re.search(r'the name also stands in the text in (at least )?(\d+) other places?', note)
    if m and not m[1]:
        rest = set(W) - set(x['listed']); 
        if len(rest) > int(m[2]): 
            inn = {p.rsplit(':',1)[0] for p in x['mentions']}; more = [p for p in rest if p.rsplit(':',1)[0] in inn and p not in x['mentions']]
            no('stands in N other places: more in the very files that are named' if more else 'stands in N other places: more in files outside the index')
    if 'seen in one place only' in note:
        c['seen in one place only'] += 1
        if m: no('"one place only" beside "also stands in N other places"')
        elif len(W) > 1: no('"one place only", but it stands elsewhere in plain text')
    for t in re.findall(r'calls in tests, not shown: ([^;\n]*)', note):
        if not x['test']: no('tests')
    if k and x['name'] in old and x['r'] == 0:
        o = old[x['name']]; c['calls of main'] += len(o['calls']) + len(o['own']) + len(o['test']); lost = [p for p in o['calls'] + o['own'] + o['test'] if p not in x['calls'] + x['own'] + x['test']]
        # in tests: only looked for if there are no others; the number of files is told
        lost = [p for p in lost if not (p in o['test'])]
        if lost: bad['call of main that is not a call now'].append((x['r'], x['name'], [(p, W.get(p,'')[:110]) for p in lost[:2]], note[:200]))
print(os.path.basename(repo), len(files), 'files', dict(c)); 
for w, l in bad.items(): print(f'   NOT TRUE: {w}: {len(l)}'); [print('      ', y) for y in l[:2]]

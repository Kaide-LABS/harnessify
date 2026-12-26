# Is every "none found" true word for word? By Python and git alone, from the bytes: the number of files, the packed, ignored and missing ones that are named, that the name
# stands exactly once in all files that git does not ignore and that are not named as left out, at the place that is given, and that the line shown is that line.
# With a list of calls (truth.py) also: is there a call of the name at any other place?   python3 -I strong-true.py <repo> <json of says.mjs or once.mjs> [truth.jsonl]
# Which names look like secrets is asked of the tool.
import sys, os, re, json, subprocess, collections
repo, out = sys.argv[1:3]; none = [x for x in json.load(open(out)) if x['kind'] == 'none']
git = lambda *a: [p for p in subprocess.run(['git', 'ls-files', '-z', *a], cwd=repo, capture_output=True, check=True).stdout.decode().split('\0') if p]
files = sorted(set(git('-c', '-o', '--exclude-standard'))); ignored = [p for p in git('-o', '-i', '--exclude-standard', '--directory') if not p.startswith('.hfy')]
PACKED = re.compile(rb'PK\x03\x04|\x1f[\x8b\x9d]|BZh[1-9]1AY|\xfd7zXZ|7z\xbc\xaf|\x28\xb5\x2f\xfd|\x04\x22\x4d\x18|Rar!|MSCF\0|%PDF'); names = {x['name'].replace('_', '').lower() for x in none}
MEDIA = re.compile(rb'\x89PNG|\xff\xd8\xff|GIF8|RIFF|OggS|ID3|\xff\xfb|wOF[F2]|\0\x01\0\0\0|OTTO|....ftyp', re.S)
secret = json.loads(subprocess.run(['node', '--no-warnings', '--input-type=module', '-e', 'import { looksSecret } from "' + os.path.abspath(os.path.dirname(__file__) + '/../../src/files.ts') + '"; import { isIndexable } from "' + os.path.abspath(os.path.dirname(__file__) + '/../../src/files.ts') + '"; import { readFileSync } from "node:fs"; console.log(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).filter((p) => looksSecret(p) && !isIndexable(p))))'], input=json.dumps(files).encode(), capture_output=True, check=True).stdout)
secret = {p for p in secret if not os.path.islink(os.path.join(repo, p))}
packed, media, empty, seen = [], [], [], collections.defaultdict(list)
for p in files:
    f = os.path.join(repo, p)
    if os.path.islink(f): continue
    if os.path.isdir(f): empty.append(p); continue
    if p in secret: continue
    b = open(f, 'rb').read()
    if PACKED.match(b): packed.append(p); continue
    if 0 in b and MEDIA.match(b): media.append(p); continue
    for m in re.finditer(rb'[A-Za-z0-9_]+', b):
        k = m[0].replace(b'_', b'').lower().decode()
        if k in names: a = b.rfind(b'\n', 0, m.start()) + 1; seen[k].append((p, b.count(b'\n', 0, a) + 1, b[a:].split(b'\n', 1)[0].decode('utf8', 'replace')))
calls = collections.defaultdict(list)
if len(sys.argv) > 3:
    for l in open(sys.argv[3]):
        r = json.loads(l)
        if len(r) > 1: calls[r[2].replace('_', '').lower()].append((r[0], r[1]))
elsewhere = here = 0
bad = []
for x in none:
    s, k = x['t'].split('\n')[0], x['name'].replace('_', '').lower()
    n = re.search(r'none found outside (.*):(\d+), the only place of the name in the (\d+) files? that git does not ignore', s); line = re.search(r'^That line(?:, which the index lists as a definition)?: (.*)$', x['t'], re.M)
    ok = n and line and int(n[3]) == len(files) and len(seen[k]) == 1 and seen[k][0][:2] == (n[1], int(n[2])) and (line[1].startswith('[removed by hfy guard') or re.sub(r'\W', '', line[1], flags=re.A) in re.sub(r'\W', '', seen[k][0][2], flags=re.A))
    if n: other = [c for c in calls[k] if c != (n[1], int(n[2]))]; elsewhere += bool(other); here += bool(calls[k]) and not other
    ok = ok and all((bool(l) == (w in s)) for l, w in ((packed, 'not opened: '), (media, 'not searched'), (secret, 'like a secret was not looked at: ' if len(secret) == 1 else 'like secrets were not looked at: '), (ignored, 'git ignores, so not looked at: '), (empty, 'not checked out: ')))
    if packed: ok = ok and f'{len(packed)} packed' in s
    if media: ok = ok and re.search(rf'; {len(media)} pictures?, ', s)
    if not ok: bad.append((x['name'], seen[k][:3], s))
print(f'{os.path.basename(repo)}: {len(files)} files, {len(packed)} packed, {len(media)} pictures and the like, {len(ignored)} ignored; "none found" said {len(none)} times, not true word for word: {len(bad)}; a call elsewhere: {elsewhere}; the place itself is a call: {here}', *bad[:4], sep='\n   ' if bad else '')

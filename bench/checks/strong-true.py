# Is every "none found" true word for word? By Python and git alone, from the bytes: the number of files, the packed, ignored and missing ones that are named, and that the name
# stands exactly once in all files that git does not ignore and that are not named as left out.   python3 -I strong-true.py <repo> <json of says.mjs>
import sys, os, re, json, subprocess, collections
repo, out = sys.argv[1:3]; none = [x for x in json.load(open(out)) if x['kind'] == 'none']
git = lambda *a: [p for p in subprocess.run(['git', 'ls-files', '-z', *a], cwd=repo, capture_output=True, check=True).stdout.decode().split('\0') if p]
files = sorted(set(git('-c', '-o', '--exclude-standard'))); ignored = [p for p in git('-o', '-i', '--exclude-standard', '--directory') if not p.startswith('.hfy')]
PACKED = re.compile(rb'PK\x03\x04|\x1f[\x8b\x9d]|BZh[1-9]1AY|\xfd7zXZ|7z\xbc\xaf|\x28\xb5\x2f\xfd|\x04\x22\x4d\x18|Rar!|MSCF\0|%PDF'); names = {x['name'].replace('_', '').lower() for x in none}
MEDIA = re.compile(rb'\x89PNG|\xff\xd8\xff|GIF8|RIFF|OggS|ID3|\xff\xfb|wOF[F2]|\0\x01\0\0\0|OTTO|....ftyp', re.S)
packed, media, empty, seen = [], [], [], collections.defaultdict(list)
for p in files:
    f = os.path.join(repo, p)
    if os.path.islink(f): continue
    if os.path.isdir(f): empty.append(p); continue
    b = open(f, 'rb').read()
    if PACKED.match(b): packed.append(p); continue
    if 0 in b and MEDIA.match(b): media.append(p); continue
    for w in re.findall(rb'[A-Za-z0-9_]+', b):
        k = w.replace(b'_', b'').lower().decode()
        if k in names: seen[k].append(p)
bad = []
for x in none:
    s, k = x['t'].split('\n')[0], x['name'].replace('_', '').lower()
    n = re.search(r'none found in the (\d+) files? that git does not ignore', s)
    ok = n and int(n[1]) == len(files) and len(seen[k]) == 1 and f'definition, {seen[k][0]}:' in x['t']
    ok = ok and all((bool(l) == (w in s)) for l, w in ((packed, 'not opened: '), (media, 'not searched'), (ignored, 'git ignores, so not looked at: '), (empty, 'not checked out: ')))
    if packed: ok = ok and f'{len(packed)} packed' in s
    if media: ok = ok and re.search(rf'; {len(media)} pictures?, ', s)
    if not ok: bad.append((x['name'], seen[k][:3], s))
print(f'{os.path.basename(repo)}: {len(files)} files, {len(packed)} packed, {len(media)} pictures and the like, {len(ignored)} ignored; "none found" said {len(none)} times, not true word for word: {len(bad)}', *bad[:4], sep='\n   ' if bad else '')

# An independent look at the names that are told "none found": how often does each stand, as a whole word, in ANY file of the folder except .git? By Python, from the bytes; upper and
# lower case and "_" do not count, as in the tool. Prints the names that stand more than once.   python3 -I stands-once.py <repo> <json of both-directions.mjs>
import sys, os, re, json, collections
repo, out = sys.argv[1:3]; d = json.load(open(out)); names = {n.replace('_', '').lower(): n for l in d['lang'].values() for n in l.get('noneN', [])}
seen = collections.defaultdict(list); files = 0
for root, dirs, fs in os.walk(repo):
    dirs[:] = [x for x in dirs if x != '.git']
    for f in fs:
        p = os.path.join(root, f)
        if not os.path.isfile(p): continue
        files += 1
        for w in re.findall(rb'[A-Za-z0-9_]+', open(p, 'rb').read()):
            for k in {w, w[1:]} if w[:1] in b'abfnrtv0' else {w}:  # "\nname" in a string
                k = k.replace(b'_', b'').lower().decode()
                if k in names and (k == w.replace(b'_', b'').lower().decode()): seen[k].append(os.path.relpath(p, repo))
bad = {names[k]: v[:3] for k, v in seen.items() if len(v) != 1}; none = [names[k] for k in names if k not in seen]
print(f'{os.path.basename(repo)}: {files} files, {len(names)} names told "none found"; stand more than once: {len(bad)} {list(bad.items())[:5]}; not seen: {none[:5]}')

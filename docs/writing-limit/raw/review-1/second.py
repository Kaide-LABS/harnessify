"""A second calculation of the size of a change, written from the text of SPEC.md section 5. It uses nothing of src/limit.
python3 -I second.py REPO N  -> one JSON line per non-merge commit: class sizes, code and comment units, class of each file,
and `diff`: units of the lines git's own diff calls added, matched per class as a multiset (no re-wrap rule)."""
import json, subprocess, sys, unicodedata
from collections import Counter

SPACE = set("\t\n\v\f\r \u00a0\u1680\u2028\u2029\u202f\u205f\u3000\ufeff") | {chr(c) for c in range(0x2000, 0x200B)}
DENSE = ("CJK", "HIRAGANA", "KATAKANA", "HANGUL", "THAI", "LAO", "KHMER", "MYANMAR")

def units(s):
    n = i = 0
    while i < len(s):
        c = s[i]
        if c in SPACE: i += 1; continue
        if not (c in "_$" or unicodedata.category(c)[0] in "LMN"): n += 1; i += 1; continue
        size, dense = 0, None
        while i < len(s) and (s[i] in "_$" or unicodedata.category(s[i])[0] in "LMN"):
            d = ord(s[i]) > 0xE00 and unicodedata.name(s[i], "").startswith(DENSE)
            if d != dense and dense is not None: n += -(-size // (2 if dense else 16)); size = 0
            dense = d; size += 1; i += 1
        n += -(-size // (2 if dense else 16))
    return n

key = lambda l: "".join(c for c in l if c not in SPACE) if not l.isascii() else "".join(l.split()).replace("\x1c", "\x1c")

LOCKS = "package-lock.json npm-shrinkwrap.json yarn.lock pnpm-lock.yaml bun.lock bun.lockb Cargo.lock poetry.lock uv.lock Pipfile.lock go.sum go.work.sum Gemfile.lock composer.lock".split()
def cls(path, existed):
    parts = path.split("/"); name = parts[-1]; dirs = set(parts[:-1]); low = name.lower()
    ext = "." + name.rsplit(".", 1)[1] if "." in name else ""
    if dirs & {"node_modules", "vendor", "third_party"}: return "vendored"
    if name in LOCKS: return "lock"
    if existed and (name.endswith((".min.js", ".min.css", ".map", ".snap", ".pb.go", "_pb2.py", "_pb2_grpc.py")) or ".generated." in name and ext[1:].isalnum() and name.endswith(".generated" + ext) or dirs & {"generated", "__generated__", "__snapshots__"}): return "generated"
    if ext.lower() in (".md", ".mdx", ".rst", ".txt", ".adoc") or low.startswith(("license", "notice", "copying", "changelog", "authors")): return "docs"
    stem = name.split(".")
    if dirs & {"test", "tests", "__tests__", "spec", "specs", "e2e"} or len(stem) > 2 and stem[-2] in ("test", "spec") or ext == ".py" and name.startswith("test_") and name != "test_.py" or name == "conftest.py" or name.endswith(("_test.py", "_test.go", "_test.rb", "Test.java", "Tests.java", "Test.kt", "Tests.kt", "Test.cs", "Tests.cs")): return "test"
    if ext in (".csv", ".tsv", ".jsonl", ".ndjson", ".svg", ".ipynb", ".xml") or dirs & {"fixture", "fixtures", "testdata"}: return "data"
    if ext in (".json", ".yml", ".yaml", ".toml", ".ini", ".cfg", ".conf", ".properties", ".plist", ".env") or name in ("Dockerfile", "Makefile", ".gitignore", ".gitattributes", ".editorconfig", "go.mod", "go.work", ".gitmodules", "Pipfile") or name.startswith(".") and name.endswith("rc") and len(name) > 3 or name.startswith("requirements") and name.endswith(".in"): return "config"
    return "code"

C = "ts tsx js jsx mjs cjs mts cts java kt kts swift c h cc cpp hpp cs go rs scala php css scss less dart zig proto".split()
H = "rb sh bash zsh pl r ex exs yaml yml toml tf ps1".split()
def comments(path, lines):
    name = path.rsplit("/", 1)[-1]; e = name.rsplit(".", 1)[1] if "." in name else ""
    if e in C: line, blocks = "//", [("/*", "*/")]
    elif e in ("py", "pyi"): return pycomments(lines)
    elif e in H or name in ("Dockerfile", "Makefile"): line, blocks = "#", []
    elif e in ("sql", "lua", "hs", "elm"): line, blocks = "--", []
    elif e in ("html", "htm", "vue", "svelte", "xml"): line, blocks = None, [("<!--", "-->")]
    else: return [False] * len(lines)
    out, close = [], None
    for i, l in enumerate(lines):
        r, state = l.strip(), None
        if i == 0 and r.startswith("#!"): out.append(False); continue
        while state is None:
            if close:
                at = r.find(close)
                if at < 0: state = True
                else:
                    r = r[at + len(close):].strip(); close = None
                    if not r: state = True
            elif line and r.startswith(line): state = True
            else:
                for a, b in blocks:
                    if r.startswith(a): r = r[len(a):]; close = b; break
                else: state = False
        out.append(state)
    return out
def pycomments(lines):
    """Character by character: a line is comment when nothing on it lies outside `#` comments and string blocks that began a statement line."""
    out, q, doc = [], None, False
    for n, l in enumerate(lines):
        code, seen, i = False, False, 0
        if q and not doc: code = True
        if q: seen = True
        while i < len(l):
            if q:
                e = l.find(q, i)
                if e < 0: i = len(l)
                else: i = e + 3; q = None
                continue
            if l[i].isspace(): i += 1; continue
            if l[i] == "#":
                if n == 0 and l.strip().startswith("#!"): code = True
                seen = True; break
            if l[i:i+3] in ('"""', "'''"):
                q = l[i:i+3]; doc = not code; seen = True; i += 3; continue
            code = True
            if l[i] in "\"'":
                c = l[i]; i += 1
                while i < len(l) and l[i] != c: i += 2 if l[i] == "\\" else 1
            i += 1
        out.append(seen and not code)
    return out

def surplus(files, a, b):
    """Lines of side a beyond those of side b; the last occurrences are surplus. files: (path, old lines, new lines)"""
    have = Counter(k for f in files for k in f[3 + b] if k); out = []
    for f in files:
        runs, cur = [], None
        for i, k in enumerate(f[3 + a]):
            if not k: continue
            if have[k] > 0: have[k] -= 1; cur = None
            else:
                if cur is None: cur = []; runs.append(cur)
                cur.append(i)
        out.append(runs)
    return out
def flat(f, side, run):
    s = "".join(f[3 + side][i] for i in run)
    return "".join(c for i, c in enumerate(s) if not (c == "," and s[i+1:i+2] in (")", "]", "}") and s[i+1:i+2])).replace("'", '"')
def tally(files):
    new, old = surplus(files, 1, 0), surplus(files, 0, 1); add, rewrapped = [], 0
    for f, come, gone in zip(files, new, old):
        spare = Counter(flat(f, 0, r) for r in gone)
        com = comments(f[0], f[2]) if come else []
        for r in come:
            s = flat(f, 1, r)
            if spare[s] > 0: spare[s] -= 1; rewrapped += sum(units(f[2][i]) for i in r); continue
            add += [(units(f[2][i]), com[i], f[0], i + 1) for i in r]
    return add, rewrapped

def main(repo, n):
    git = lambda *a: subprocess.run(["git", "-C", repo, *a], capture_output=True, check=True).stdout
    cat = subprocess.Popen(["git", "-C", repo, "cat-file", "--batch"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
    def blob(mode, oid):
        if not mode.startswith("100"): return None
        cat.stdin.write(oid.encode() + b"\n"); cat.stdin.flush()
        size = int(cat.stdout.readline().split()[2]); d = cat.stdout.read(size + 1)[:-1]
        return d
    for row in git("rev-list", "--no-merges", "--parents", "-n", n, "HEAD").decode().splitlines():
        sha, *parents = row.split()
        base = parents[0] if parents else git("hash-object", "-t", "tree", "--stdin", "-w" if False else "--stdin").decode().strip() if False else (parents[0] if parents else "4b825dc642cb6eb9a060e54bf8d69288fbee4904")
        r = git("diff-tree", "-r", "-z", "--raw", "--no-abbrev", "--no-renames", base, sha).split(b"\0")
        by, classes, binary = {}, {}, 0
        for meta, p in zip(r[::2], r[1::2]):
            om, nm, oo, no, _ = meta.decode()[1:].split(); path = p.decode("utf8", "replace")
            old, now = blob(om, oo), blob(nm, no)
            t = [None if b is None else (None if len(b) > 5_000_000 or b"\0" in b[:8000] else b.decode("utf8", "replace")) for b in (old, now)]
            if now is not None and t[1] is None: binary += 1
            if t == [None, None] or t[0] == t[1]: continue
            c = classes[path] = cls(path, old is not None)
            ls = [[] if x is None else x.split("\n") for x in t]
            by.setdefault(c, []).append((path, ls[0], ls[1], [key(l) for l in ls[0]], [key(l) for l in ls[1]]))
        out = {"sha": sha[:10], "size": {}, "classes": classes, "binary": binary}
        for c, files in by.items():
            files.sort(key=lambda f: f[0]); add, rw = tally(files)
            out["size"][c] = sum(a[0] for a in add)
            if c == "code": out.update(nc=sum(a[0] for a in add if not a[1]), com=sum(a[0] for a in add if a[1]), rewrapped=rw)
        plus, minus, path, hunk = Counter(), Counter(), "", False
        for l in git("show", "--format=", "-U0", "--no-renames", "--no-color", "--no-ext-diff", "--no-textconv", sha).decode("utf8", "replace").split("\n"):
            if l.startswith("diff --git "): hunk = False
            elif l.startswith("@@"): hunk = True
            elif not hunk and l[:4] in ("+++ ", "--- ") and not l.endswith(" /dev/null"): path = l[6:].rstrip("\t")
            elif hunk and l[:1] in ("+", "-") and classes.get(path) == "code": (plus if l[0] == "+" else minus)[key(l[1:])] += 1; UN.setdefault(key(l[1:]), units(l[1:]))
        out["diff"] = sum(UN[k] * v for k, v in (plus - minus).items())
        print(json.dumps(out))
UN = {}
main(sys.argv[1], sys.argv[2])

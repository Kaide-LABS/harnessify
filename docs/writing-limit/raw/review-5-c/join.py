# The steps of the join, in order. Run in a work tree of join/writing-limit-1-4 with a merge that stopped: python3 join.py main|five
import re, subprocess, sys
show = lambda r, f: subprocess.run(["git", "show", f"{r}:{f}"], capture_output=True, text=True, check=True).stdout
def write(f, t): open(f, "w").write(t)
def once(t, a, b): assert t.count(a) == 1, (t.count(a), a[:60]); return t.replace(a, b)
W = ".github/workflows/test.yml"
def jobs(t):
    head, body = t.split("jobs:\n", 1); parts = re.split(r"(?m)^(?=  (?:#|[a-z]))", body); out = []; hold = ""
    for p in parts:
        if not p: continue
        if p.lstrip().startswith("#"): hold += p
        else: out.append((p.strip().split(":")[0], hold + p)); hold = ""
    return head + "jobs:\n", out
if sys.argv[1] == "main":
    head, a = jobs(show("HEAD", W)); _, b = jobs(show("origin/main", W)); have = {n for n, _ in a}
    write(W, head + "".join(p.rstrip("\n") + "\n" for _, p in a + [x for x in b if x[0] not in have]))
    p = show("origin/main", "package.json"); write("package.json", once(p, '"hfy": "src/cli.ts", ', '"hfy": "src/cli.ts", "hfy-limit": "src/limit/cli.ts", '))
else:
    head, a = jobs(show("HEAD", W)); b = dict(jobs(show("ecf2cbb", W))[1]); new = dict(a); new.update(b)
    order = [n for n, _ in a] + [n for n in b if n not in dict(a)]
    write(W, head + "".join(new[n].rstrip("\n") + "\n" for n in order))
    r = open("README.md").read()
    r = re.sub(r"<<<<<<< [^\n]*\n## The retrieval core\n=======\n(.*?)## The retrieval core \(branch[^\n]*\n>>>>>>> [^\n]*\n", lambda m: m[1] + "## The retrieval core\n", r, flags=re.S); assert "<<<<" not in r; write("README.md", r)
    # two rounds of fixes used the same folder name
    for f in ("damage.mjs", "damage.txt"):
        d = "docs/writing-limit/raw/fixes-5/"; write(d + f, show("HEAD", d + f)); n = f.replace("damage", "damage-phase-5"); write(d + n, show("ecf2cbb", d + f))
    t = open("src/limit/tree.ts").read()
    m = re.search(r"<<<<<<< [^\n]*\nexport \{ GIT_TIME \};\n=======\n(.*?)>>>>>>> [^\n]*\n", t, re.S); five = m[1]
    five = five[:five.index("const programs = new Map")] + five[five.index("/** Set by a hook"):]
    t = t.replace(m[0], five); assert "<<<<" not in t
    t = once(t, "import { GIT_TIME, program, within }", "import { GIT_TIME, program, within }"); t = t.replace("GIT_MS", "GIT_TIME.ms"); write("src/limit/tree.ts", t)
    # The copy that Claude Code runs needs the shared way to start git too.
    c = open("src/limit/copy.ts").read()
    c = once(c, '''.sort().map((f) => [f, readFileSync(join(dir, f), "utf8")]);''', '''.sort().map((f): [string, string] => [f, readFileSync(join(dir, f), "utf8")]).concat([["git.ts", readFileSync(join(dir, "..", "git.ts"), "utf8")]]);''')
    c = once(c, '''  const all = sources(HERE);
  process.removeAllListeners("warning"); // Node calls this way of taking types out "experimental"; that is not for the person
  if (all.length === 0) throw''', '''  if (existsSync(join(HERE, ORIGIN))) throw''')
    c = once(c, '''switch on with src/limit/cli.ts of the repository");\n''', '''switch on with src/limit/cli.ts of the repository");\n  const all = sources(HERE);\n  process.removeAllListeners("warning"); // Node calls this way of taking types out "experimental"; that is not for the person\n''')
    c = once(c, r'''/(["'])(\.\/[a-z]+)\.ts\1/g, "$1$2.mjs$1"''', r'''/(["'])\.\.?(\/[a-z]+)\.ts\1/g, "$1.$2.mjs$1"''')
    c = once(c, '"findings", "hook"', '"findings", "git", "hook"'); write("src/limit/copy.ts", c)
    # Two tests make a repository of their own and need that file there.
    for f in ("claude", "switch"):
        f = f"src/limit/{f}.test.ts"; write(f, once(open(f).read(), 'cpSync(join(ROOT, "src/limit"), join(source, "src/limit"), { recursive: true });', 'for (const f of ["src/limit", "src/git.ts"]) cpSync(join(ROOT, f), join(source, f), { recursive: true });'))

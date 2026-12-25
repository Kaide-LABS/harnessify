# Damages the code in small ways, one at a time, and runs the tests that should notice: the seven that the third review found unnoticed, as far as the code is still there, and new
# ones for the fourth round.   python3 damage4.py <checkout> <work dir> <numbers, or "all">
import sys, os, shutil, subprocess, re
co, work, which = sys.argv[1:4]
M = [
 ("lexer.ts", "if (this.tooDeep === deep) this.failed.add(at);", "", "review: a string without an end is tried again"),
 ("callers.ts", r"/^\s*(?::(?!:)|=(?![=~>])|;|,|$)/", "/^/", "review: any name after val or const counts as defined"),
 ("callers.ts", "if (kind === \"comment\") return false;", "", "review: elements in comments count as doubtful places"),
 ("files.ts", "return { ignored: answer !== 1, warning", "return { ignored: answer === 0, warning", "review: fetch serves a file that git gives no answer about"),
 ("index.ts", 'SCHEMA_VERSION = "11"', 'SCHEMA_VERSION = "10"', "review: an index of the version before is not rebuilt"),
 ("words.ts", 'if (ix.listed === null) unseen.push', 'if (false) unseen.push', "an index that was not brought up to date is trusted"),
 ("words.ts", "ix.listed.filter((p) => !indexed.has(p) &&", "ix.listed.filter((p) => false &&", "files outside the index are not looked at"),
 ("words.ts", "else for (const p of ignored)", "else for (const p of [] as string[])", "ignored files are not named"),
 ("words.ts", "escaped = buf[i] === 92 ? i + 1 : -1", "escaped = -1", "a letter after a backslash belongs to the word"),
 ("words.ts", "o.mtime !== st.mtimeMs || o.ctime !== st.ctimeMs", "false", "a file outside the index that changes but keeps its size is not read again"),
 ("words.ts", 'if (PACKED.test(start))', 'if (false)', "a packed file counts as looked at"),
 ("words.ts", '.replace(/\\p{M}{32,}/gu, " ")', "", "very long runs of accents are sorted"),
 ("words.ts", "more.push(base, `get${base}`, `set${base}`, `is${base}`);", "", "getName and name are different names"),
 ("callers.ts", "seen === 1 && !more && mentions.length", "seen >= 1 && !more && mentions.length", "a name that is used beside its definition gets 'none found'"),
 ("callers.ts", r"/^\s*(?:\.|::)/.test(after) || ", "", "'def x.go' defines x"),
 ("callers.ts", "if (scalaBlock(path", "if (false && scalaBlock(path", "Scala: 'name:' is no call"),
 ("files.ts", "paths.length === 0 && ignoredByParent(repoDir) ? IGNORED_WHOLE", "false ? IGNORED_WHOLE", "a folder that the repository around it ignores is trusted"),
 ("files.ts", "return top === \"\" || !existsSync(top) || realpathSync(top) !== own;", "return false;", "a damaged repository inside another one is not noticed"),
 ("files.ts", "return { ignored: secret, warning", "return { ignored: false, warning", "fetch prints secrets where nothing says what is private"),
]
for k in range(len(M)) if which == "all" else map(int, which.split(",")):
    f, a, b, what = M[k]; d = f"{work}/m{k}"; shutil.rmtree(d, ignore_errors=True); shutil.copytree(co, d, ignore=shutil.ignore_patterns(".git", "docs")); p = f"{d}/src/{f}"; s = open(p).read()
    if s.count(a) < 1: print(f"{k:2} NOT APPLIED {what}", flush=True); continue
    open(p, "w").write(s.replace(a, b, 1)); hit = None
    for t in ["faults4", "faults3", "faults2"]:
        r = subprocess.run(["node", "--no-warnings", "--test", "--test-reporter=tap", f"src/{t}.test.ts"], cwd=d, capture_output=True, text=True); bad = re.findall(r"^not ok \d+ - (.*)$", r.stdout, re.M)
        if bad: hit = f"{t}: {bad[0][:90]}"; break
    print(f"{k:2} {'noticed    ' if hit else 'NOT NOTICED'} {what}{'  <- ' + hit if hit else ''}", flush=True); shutil.rmtree(d)

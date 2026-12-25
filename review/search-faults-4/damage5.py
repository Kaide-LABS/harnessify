# Small damages of my own, one at a time.   python3 damage5.py <checkout> <work dir> <numbers>
import sys, os, shutil, subprocess, re
co, work, which = sys.argv[1:4]
M = [
 ("words.ts", 'if (st.isDirectory()) return void (readdirSync(`${ix.repoDir}/${path}`).length > 0 && unseen.push(`${path} (a folder that is not searched)`));', 'if (st.isDirectory()) return;', "a repository inside is not named"),
 ("words.ts", '|| !holds(asWords(o.words), spellings)) return;', '|| !holds(asWords(o.words), spellings) || true) return;', "a name in a file outside the index is passed over"),
 ("words.ts", 'f.size !== w.size || f.mtime !== w.mtime || f.ctime !== w.ctime', 'false', "old words of an indexed file that changed are used"),
 ("words.ts", 'if (ignored === null) unseen.push("files that git ignores (it did not list them)");\n  else', 'if (ignored !== null)', "git does not list what it ignores: not said"),
 ("words.ts", 'else if (ix.warning !== "") unseen.push', 'else if (false) unseen.push', "files left out for their names are not said"),
 ("words.ts", 'h >>> 0 > WIDE || i > end ? h >>> 0 : 2', 'h >>> 0', "a hash of 0 or 1 is not set aside"),
 ("words.ts", 'if (size > LARGEST) return { words: null, why: "too large" };', '', "very large files are read"),
 ("words.ts", 'return n >= MOST ? null :', 'return', "a file with too many words counts as read"),
 ("words.ts", '.replace(/\\p{Cf}/gu, "")', '', "characters that can not be seen split a name"),
 ("words.ts", 'more.push(/.attribute$/.test(key) ? key.slice(0, -9) : `${key}attribute`)', 'more.push(key)', "C#: [Box] is not BoxAttribute"),
 ("words.ts", 'unseen.push(`${path} (a link to something that is not searched)`)', 'void 0', "a link to something not searched is not named"),
 ("callers.ts", '(/^[^a-z]*$/.test(name) || ', '(', "C: a macro in capitals counts as a definition"),
 ("callers.ts", "if (known.has(at({ path, line }))) continue;", "", "known places are listed twice"),
 ("callers.ts", "if (kind === \"string\" && lang === \"kotlin\" && m[0].startsWith(\"$\"))", "if (false)", "$name in a string is not listed"),
 ("callers.ts", "unseen.push(...e.unseen);", "", "what was not looked at is not passed on"),
 ("callers.ts", "const only = own !== undefined && seen === 1 && !more &&", "const only = own !== undefined && seen === 1 &&", "a search that was cut short counts as whole"),
 ("files.ts", "why === NO_REPOSITORY && files.length === all.length ? \"\" : why", "why === NO_REPOSITORY ? \"\" : why", "no warning where secrets were left out without a repository"),
 ("files.ts", "else if (e.name !== \".git\" && e.name !== \".hfy\") res.push(`${p}/`);", "", "without a repository, node_modules is not named"),
 ("files.ts", "if (it.sure && it.paths?.includes(path) === true && !answersForAnother(repoDir))", "if (it.sure && it.paths?.includes(path) === true)", "fetch trusts the answer for another repository"),
 ("callers.ts", "if (lines.size === 0 && !inText.has(path) && spellings[0]?.sure === true) unseen.push", "if (false) unseen.push", "text that is not clear is not named"),
]
for k in map(int, which.split(",")):
    f, a, b, what = M[k]; d = f"{work}/d{k}"; shutil.rmtree(d, ignore_errors=True); shutil.copytree(co, d, ignore=shutil.ignore_patterns(".git", "docs")); p = f"{d}/src/{f}"; s = open(p).read()
    if s.count(a) < 1: print(f"{k:2} NOT APPLIED {what}", flush=True); continue
    open(p, "w").write(s.replace(a, b, 1)); hit = None
    for t in ["faults4", "faults3", "faults2", "faults", "hfy", "bugs"]:
        r = subprocess.run(["node", "--no-warnings", "--test", "--test-reporter=tap", f"src/{t}.test.ts"], cwd=d, capture_output=True, text=True); bad = re.findall(r"^not ok \d+ - (.*)$", r.stdout, re.M)
        if bad: hit = f"{t}: {bad[0][:80]}"; break
    print(f"{k:2} {'noticed    ' if hit else 'NOT NOTICED'} {what}{'  <- ' + hit if hit else ''}", flush=True); shutil.rmtree(d)

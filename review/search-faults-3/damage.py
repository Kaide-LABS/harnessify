# Damages the code in small ways, one at a time, and runs the tests until one fails.   python3 damage.py <checkout> <work dir> <numbers, or "all">
import sys, os, shutil, subprocess, re
co, work, which = sys.argv[1:4]
M = [
 ("lexer.ts", "(?<!#)#{1,MARKS}(?=\")", "#+(?=\")", "Swift: the run of # may start anywhere again"),
 ("lexer.ts", "(?<![$@])[$@]{1,MARKS}(?=\")", "[$@]+(?=\")", "C#: the run of $ may start anywhere again"),
 ("lexer.ts", "const STEPS_PER_CHAR = 16;", "const STEPS_PER_CHAR = 1e9;", "no limit on work"),
 ("lexer.ts", "      this.spend(end - l + 1);\n", "", "here-document lines are not counted as work"),
 ("lexer.ts", "if (this.tooDeep === deep) this.failed.add(at);", "", "a string without an end is tried again"),
 ("callers.ts", "if (!certain && !kinds.has(\"call\")) loose.push", "if (!certain && open && !kinds.has(\"call\")) loose.push", "loose places only in Ruby, Kotlin, Swift, Scala"),
 ("callers.ts", "/^\\s*(?::(?!:)|=(?![=~>])|;|,|$|by\\b|in\\b|of\\b)/", "/^/", "any name after val/const counts as defined"),
 ("callers.ts", "if (lang === \"rust\" && /^\\s*pub\\b[^;=]*\\buse\\s/.test(line)) return true;", "", "Rust pub use is no import"),
 ("callers.ts", "&& !/\\?\\s*$/.test(lineAt(-1) ?? \"\")", "", "a name before ':' after a line that ends in '?' counts as a key"),
 ("callers.ts", "if (kind === \"comment\") return false;", "", "elements in comments count as doubts"),
 ("callers.ts", "if (all) out.push(`every indexed", "if (true) out.push(`every indexed", "says that every file was read even if not"),
 ("callers.ts", "if (word !== null && !textBetween(from + word.index))", "if (word !== null)", "text between a word and the name is ignored"),
 ("files.ts", "if (r.error !== undefined || r.status !== 0) return none;", "if (r.error !== undefined) return none;", "git's exit code is ignored"),
 ("files.ts", "if (out !== \"\" && !out.endsWith(\"\\0\")) return none; // cut off", "", "a list that is cut off is accepted"),
 ("files.ts", "sure: !/^(?:warning|error|fatal):/m.test(r.stderr.toString(\"utf8\"))", "sure: true", "git's warnings are ignored"),
 ("files.ts", "if (paths.some((p) => p.startsWith(\"/\") || p.startsWith(\"../\"))) return none;", "", "paths outside are accepted"),
 ("files.ts", "return { ignored: silent && looksSecret(path), silent };", "return { ignored: false, silent };", "fetch prints secrets when git is silent"),
 ("files.ts", "return { ignored: answer !== 0 ||", "return { ignored: answer === 0 &&", "fetch: git gave no answer, so serve"),
 ("fetch.ts", "if (ignored) return silent ? SECRET : IGNORED;", "if (ignored && !silent) return IGNORED;", "fetch serves secrets of a silent repository"),
 ("pack.ts", "warning: ix.gitSilent ? GIT_SILENT : \"\"", "warning: \"\"", "no warning in packs"),
 ("safe-read.ts", "return this.inside(real) ? relative(this.root as string, real) : null;", "return relative(this.root ?? this.repoDir, real);", "links may lead outside"),
 ("chunker.ts", "if (/^\\s*>/.test(c)) last = i;", "", "types that end in '>' lose the last line"),
 ("chunker.ts", "if (lang === \"c\" && lastCode === def && TYPE_IN_USE.test(first)) return { end, sure: !limited };", "", "C parameters are marked END UNCERTAIN again"),
 ("index.ts", "SCHEMA_VERSION = \"10\"", "SCHEMA_VERSION = \"9\"", "an index of the version before is not rebuilt"),
 ("index.ts", "      if (this.generation() !== generation) {", "      if (false) {", "two updates at once are not noticed"),
]
order = ["lexer", "ranking", "hfy", "bugs", "faults3", "faults", "faults2", "runs", "bench"]
for k in range(len(M)) if which == "all" else map(int, which.split(",")):
    f, a, b, what = M[k]; d = f"{work}/m{k}"; shutil.rmtree(d, ignore_errors=True); shutil.copytree(co, d, ignore=shutil.ignore_patterns(".git")); p = f"{d}/src/{f}"; s = open(p).read()
    if s.count(a) < 1: print(f"{k:2} NOT APPLIED {what}", flush=True); continue
    open(p, "w").write(s.replace(a, b, 1)); hit = None
    for t in order:
        r = subprocess.run(["node", "--no-warnings", "--test", "--test-reporter=tap", f"src/{t}.test.ts"], cwd=d, capture_output=True, text=True); bad = [x for x in re.findall(r"^not ok \d+ - (.*)$", r.stdout, re.M) if "finding 16: an unreadable file" not in x]
        if bad: hit = f"{t}: {bad[0][:90]}"; break
    print(f"{k:2} {'noticed    ' if hit else 'NOT NOTICED'} {what}{'  <- ' + hit if hit else ''}", flush=True); shutil.rmtree(d)

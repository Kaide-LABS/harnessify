# Review of the search fixes

Reviewed: `fix/search-faults` at `c04d6dd`, against `main` at `c1e1351`. The branch was not changed, no model or paid service was called, and the sealed file was not opened. Scripts and raw results: `review/search-faults/`.

## Summary

- **The branch is a large improvement, but two new faults should be fixed before it is merged.** Both come from the new scanner, `src/lexer.ts`.
- **Blocker 1: a file of 121 bytes stops the tool.** `hfy index`, `update` and `pack` then run without end. The old code indexes the same file in 0.1 seconds.
- **Blocker 2: the tool can still say "none found; every indexed code file that holds the name was read" when there is a call.** In PHP this is common: a `?>` inside a string hides the rest of the file. The old code finds these calls.
- **Apart from that, caller lists are now very good.** Counted with a real parser on 16 repositories, the tool finds or counts 99.2 percent of call sites. The old code found 60.9 percent.
- **The report is honest.** Every accuracy figure I repeated is identical, all speed marks I ran pass, and I found no tuning to the questions. Its claims are too strong in three places: "every one is fixed", "one odd character can not hide the rest of a file", and whole definitions, which were only checked for Python and Go.
- **Index safety holds.** Updates, crashes, parallel use and the move from the old index all worked.

## New findings

All are CONFIRMED unless marked. "Old code" is `c1e1351`.

### Blockers

**1. BLOCKER. A tiny file makes hfy run without end.** `src/lexer.ts`, `string()` and `code()`.
- Reproduce: `bash review/search-faults/hang.sh <checkout>`. The file is `` `${ `` repeated 40 times. I stopped it after 20 seconds.
- An embedded piece of code that never closes is scanned again at each level of nesting, so the time multiplies with every level: 15 ms at 60 bytes, 807 ms at 90 bytes, over 8 s at 10 KB. The same happens with Python f-strings and C# `$"{`.
- `pack` updates first, so one such file makes the whole repository unusable. The update also holds the write lock while it runs.
- Real code did not trigger it: 307 MB from 22 repositories scanned at normal speed. But a cloned repository can contain anything, which is the same threat as in old finding 5.
- Other never-closed openings are quadratic. At 100 KB, `/*` takes 1.8 s, nested `/*` in Rust 4.7 s, `r#"` 7.7 s and `=/[` 5.5 s (`lexer-time.mjs`).
- **Fix:** remember that a kind of opening has no end in the rest of the file, and limit the total work per file. When the limit is reached, treat the file as plain text and say so.

**2. BLOCKER. "None found" is still said when there is a call, now with more certainty than before.**
- Reproduce: `SRC=<checkout>/src bash review/search-faults/false-none.sh`. All 11 samples are found by the old code. The new code says "none found; every indexed code file that holds the name was read" for 10 of them.
- **PHP is the main case.** `?>` in a string or regular expression is taken for the end of the PHP code (`lex()`, the search for `?>`). Everything up to the next `<?` is lost.
  - WordPress: 5,292 of 176,408 names followed by a bracket are hidden (3.0 percent). Laravel: 2,427 of 223,613 (1.1 percent).
  - "what calls setBoundaries()?" on WordPress says none. There are two calls, in `PHPMailer.php` at lines 3138 and 3407.
  - Definitions run on as well: `wpautop` ends at line 6479 instead of 605.
- **One odd quote can turn the rest of a file inside out**, because every later quote is then read the wrong way round:

| language | cause | how often in real code |
|---|---|---|
| Ruby | `?'`, `%w[don't]`, a regular expression with `#{...}` | rails, half of its files: 510 of 53,750 hidden |
| Rust | `b'"'` | 1 file of 946, which lost 348 of its 778 calls |
| JavaScript | a regular expression after `if (...)`, a back quote in JSX text | not seen in about 358,000 |

- **Fix:** end PHP code only at a `?>` outside strings and block comments. Then add one guard for every language: if the raw text holds `name(` at a place the tool does not count, list those places in the answer and do not say "none found".

### Important

**3. IMPORTANT. In C, C++, C# and Java, some calls are taken for declarations.** `src/callers.ts`, `TYPE_BEFORE`.
- A line such as `ok && f(n)`, `n * f(n)`, `? f(1)` or `: f(1)` looks to the rule like "type, then name".
- Real cases: `CreateTraceJsonReader` in Newtonsoft.Json (`JsonSerializer.cs:824`), and `zbtIndexBucketBytes` in redis (`zset_btree.c:1787`).
- It is rare: 5 of 1,695 names in Newtonsoft.Json get a false "none found", and none of 900 in redis. The guard in finding 2 would cover it too.

**4. IMPORTANT. Some definitions are cut short and still reported as "1 found, shown", without CUT.** Reproduce: `definitions.sh`.
- Ruby methods with `rescue` or `ensure` stop before that part. On half of rails, 2,782 of 45,447 definitions end too early, and this is the pattern in the ones I opened. The old code had 6,267, so this is better but not fixed.
- TypeScript classes and functions whose `<...>` runs over several lines stop at the `>`. In excalidraw 23 of 3,155 definitions end too early, and the ones I opened have this cause.
- C# classes with `#pragma` lines among their base classes return one line. The old code gave the whole class for this sample.

**5. IMPORTANT. The refusal of ignored files is off, without a word, when git does not work.** Reproduce: `access.sh`, cases 3 and 4.
- If the repository belongs to another user, git refuses to answer ("dubious ownership"). This is common in containers. If git is not installed, the effect is the same.
- `fetch .env` then prints the secret, and `pack` indexes and prints an ignored `secret.yaml`.
- The old code served these files as well, so this is not a step back. The report describes the refusal without this limit.
- **Fix:** if there is a `.git` but git gives no answer, refuse, or at least print a warning.

**6. IMPORTANT. One long line makes a caller question very slow.** Reproduce: `pipeline-time.mjs`.
- A 378 KB one-line file that uses the name throughout takes 24 s. The old code took 0.07 s. At 100 KB it is 2.3 s against 0.03 s.
- Each use looks at the whole line before it. A real one-line file, jQuery's minified build, takes 0.2 s, so ordinary bundles are fine.
- **Fix:** look only at the last few hundred characters before the name.

### Minor

- **7. The path refusal affects Mac users outside the default setup.** With a temporary folder behind a symlink, as on macOS, 4 tests that otherwise pass now fail, and the bench scripts stop. `--db` or `HFY_DB` below a linked home folder is also refused. The default path, repositories opened through a link, and worktrees all work. Simulated on Linux; real macOS was not tested. Simple fix: resolve a path outside the repository that the user gave, and refuse links only inside the repository.
- **8. "Found" counts include some declarations**, such as methods in Go and TypeScript interfaces (`caddy/modules.go:59`). On caddy that is 102 on top of 8,521 real calls.
- **9. "which middleware calls the view" is answered as "what calls view?".** 1 of my 20 new plain questions was taken over; the old code took 4.
- **10. `pack --no-update` still shows a file that was indexed before git began to ignore it.** A file excluded only by a nested repository's `.git/info/exclude` is served by `fetch`.
- **11. Evidence ids from before the move to the new index are lost.** `fetch` says "no pack has evidence". That is honest, but the report does not mention it. Running the old version on the new index rebuilds it in the old format.
- **12. Calls of names such as `with` are missed** even in the form `with(`, which the answer says was looked up. The answer does not claim to be complete.
- **SUSPECTED. On a Mac, `.GIT/config` may pass the check for `.git`**, because the file system ignores case. This is older code, and I could not test it here.

## The nine checks

### 1. Are the findings fixed?

I ran `faults.test.ts` on the old code: 45 of 46 tests fail there, as reported. All 113 tests pass on the new code.

| finding | verdict |
|---|---|
| 1. Plain questions taken over | **Fixed.** 0 of the earlier 20, 1 of my 20 new ones. Caller questions recognised: 22 of 28 new wordings, before 17. |
| 2. Strings that hide code | **Fixed for JavaScript, TypeScript, Python, Go, Java and C#. Not for PHP and Ruby**, with a rare case in Rust. See blocker 2. |
| 3. Incomplete caller lists | **Fixed**, except for the false "none found" in findings 2 and 3. |
| 4. Definitions cut short | **Fixed for Python and Go, mostly for the others.** See finding 4. |
| 5. Symlinked index | **Fixed.** I found no way round it. |
| 6. Verdict removed | **Done.** |
| 7. Minor points | **Fixed**, with the limits in findings 5 and 10. No way round the named pipe refusal found. |
| 8. Reads without a transaction | **Fixed.** |

### 2. The scanner

- **Against tree-sitter on real code** (`scanner-vs-parser.txt`), leaving out files it could not parse: no error at all on JavaScript, TypeScript, Python, Go, Java, C#, Kotlin and Swift. One hidden call in C and three in Scala. PHP, Ruby and Rust are in blocker 2.
- About half of the C and C++ files could not be parsed by tree-sitter, so those languages are less well tested.
- **On 116 hard samples** 33 are wrong. Most of these are rare forms (`lexer-cases.txt`).
- **Can one error spoil the rest of a file?** Yes, see blocker 2.
- **Is it linear?** Yes on real code, about 34 MB per second. No on hostile input, see blocker 1.

### 3. Caller lists

"True" is every call that tree-sitter finds outside tests. Up to 300 names per repository, 16 repositories.

| | names | call sites | found or counted | false "none found" |
|---|---:|---:|---:|---:|
| old code | 4,562 | 40,464 | 60.9% | 65 |
| this branch | 4,560 | 35,467 | **99.2%** | **8** |

- The two versions draw slightly different names, because their symbol tables differ.
- On larger samples of the new code, false "none found": caddy 0 of 1,137 names, django 1 of 3,875, laravel 9 of 3,000, rails 15 of 3,000.
- The numbers "found" and "shown" matched the pack in every case.

### 4. Definitions

- Python and Go reproduce exactly: no Python definition is cut short on django or mizan.
- In the other languages far fewer are cut short than before. PHP in Laravel fell from 2,196 to 19, and C# from 1,732 to 3.
- Definitions that run into the next one are rare, but new in WordPress: 21 in PHP, before 0.

### 5. Refusals

Worktrees and repositories opened through a link work, and so do the odd spellings of `.env` that I tried. The gaps are in findings 5, 7 and 10.

### 6. Very common names

- **In normal use it is rare.** For 508 names spread evenly over vscode, the median is 42 ms and 99 percent finish within 430 ms. The slowest took 779 ms, and none took over a second.
- Only names such as `constructor`, `create`, `dispose` and `register` take 1.1 to 1.5 s. On django nothing took over 272 ms.
- **A simple honest limit already exists.** `MAX_FILES` is 3,000. With 1,000 instead, all but one of the names I tried took under 0.9 s. The answer then says how many files were searched, for example "searched 300 of 2210 code files that hold the name, so there may be more". I would leave it as it is, because a true count is worth a second.

### 7. Updates, processes and crashes

- 26 rounds of random edits: no difference from a clean rebuild in the index or in 156 packs. 1,209 fetches, no wrong text, nothing unchanged called stale.
- Four packs at once on an old index all answered, and the result equals a clean build.
- Five builds stopped with `kill -9` were all sound after the next update.
- Two updates and three packs during a change of 600 files gave the same index as a clean rebuild.

### 8. The numbers in the report

| | result |
|---|---|
| dev and practice, both versions, with the lines per question | identical |
| `calls`, `ends`, `hijack` | identical |
| stale check: 105 of 105 changed pointers flagged, 3 of 581 falsely stale | identical |

| speed | report | mine |
|---|---:|---:|
| build caddy / django / vscode, s | 0.88 / 3.64 / 10.8 | 0.81 / 3.49 / 9.8 |
| pack p50 caddy / vscode, ms | 22.5 / 43.7 | 18.8 / 34.0 |
| slowest pack, vscode, ms | 1,887 | 1,471 |
| build slope / latency slope | 0.93 / 0.20 | 0.92 / 0.17 |

I found no tuning. There are no repository names or question texts in `src/`, the rule shaped by a practice question is gone, and the practice score fell because of it. The caller patterns also do better on my new wordings.

### 9. Older faults, not blocking

- If git gives no answer, ignored files are indexed (finding 5).
- Ruby methods with `rescue` or `ensure` are cut short (finding 4).
- If cited text is edited and its old text is pasted lower in the file, `fetch` answers MOVED. The report names this.
- A repository can ship a forged index that steers the ranking. The report names this too.

## Limits of this review

- tree-sitter is a second opinion, not the truth. Files it could not parse were left out.
- The scanner check covered every second file of rails and every third of vscode. A run over 3,000 WordPress names hit my time limit, so WordPress is judged on 300.
- Windows, real macOS and power loss were not tested.
- I did not repeat the old code's speed figures.

## What must change before the merge

1. Give the scanner a limit, so that no file can make it run without end.
2. Read `?>` inside PHP strings correctly, and never say "none found" while the raw text holds `name(` at places the tool did not count. List those places instead.

Findings 3 and 6 are small changes in the same code and worth doing at the same time.

MERGE VERDICT: NO

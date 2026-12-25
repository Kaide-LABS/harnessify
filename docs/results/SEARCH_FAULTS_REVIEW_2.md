# Second review of the search fixes

Reviewed: `fix/search-faults`, last code commit `a3510d6`, against `main` at `c1e1351` and the first review's `c04d6dd` ("before"). The branch was not changed. No model or paid service was called, and no held-out set was opened. Scripts and raw results: `review/search-faults-2/`.

## Summary

- **Not yet ready to merge, but close.** Three things must change. Each is in one small place.
- **1. One file can still block the tool for minutes.** A 390 KB C# or Swift file made of one repeated character takes about 6 minutes. `main` needs 0.2 seconds. The answer does not name the file.
- **2. "None found" is still said about calls that exist, if they are written without brackets.** That is normal in Ruby, Kotlin, Swift and Scala. The first review did not notice this, so the author was never told. `main` makes this mistake far less often.
- **3. If git's list of files is damaged, `.env` is printed without a warning.** This is rare, and `main` does it too, but the new protection was meant to stop it.
- **The PHP fault is fixed, and well.** In 195,000 PHP calls from six projects I found no false "none found".
- **Nothing got worse in quality or speed since the first review.** Scores are identical, updates and crashes are safe, links do not lead outside, and the merge has no conflicts.
- **The report is honest, with two claims that are too strong:** that no file can hang the tool, and that "none found" is never said when a possible call exists.

## Blockers

**1. BLOCKER, CONFIRMED. A run of one character still takes quadratic time.** Reproduce: `runs-of-one-character.sh <checkout>`.

| time of `hfy index` | 50 KB | 100 KB | 390 KB |
|---|---:|---:|---:|
| C#, only `$` | 3.5 s | 18 s | **351 s** |
| Swift, only `#` | 3.4 s | 15 s | **366 s** |
| C#, only `"` | 0.5 s | 1.4 s | 18 s |
| `main`, all three | | 0.2 s | 0.2 s |

- Three files were measured at the same time, so one alone may be somewhat faster. C# `@` grows the same way.
- **Cause:** the patterns in `stops`, `[$@]+(?=")` and `#+(?=")`, start again at every character of the run. The string patterns `(\$*)("{3,})` and `(#*)("""|")` do the same. This work is done inside the pattern, so the limit on work never sees it.
- **The file is not named**, because the limit is never reached. By the code, other processes wait 60 seconds for the lock and then fail; I did not run that.
- For Swift this is new since `c04d6dd`. For C# `$` it was there before, but about six times faster.
- **Fix:** limit the length of these runs, or start a match only where the character before is a different one.

**2. BLOCKER, CONFIRMED. "None found; every indexed code file that holds the name was read" is said about calls without brackets.** Reproduce: `small-cases.sh`, `no-brackets.mjs`. This was already so in `c04d6dd`; the first review only counted calls with brackets.

- Real example, nowinandroid: "calls of setContent: none found; ... uses without a call (passed on, assigned, or a type): 49 found". They include plain calls such as `setContent { NiaCatalog() }`.
- I asked 519 names that are only called this way, in seven projects:

| | says there is no call | shows a real call all the same |
|---|---:|---:|
| `main` | 44 | 364 |
| before | 336 | 386 |
| this branch | **356** | 397 |

- **In its favour:** the evidence is slightly better than on `main`, and most places are shown. But the sentence is false, and it says that everything was read.
- Over all 52,570 called names of 26 projects, 1,106 get this false sentence. Jekyll is hit hardest: 255 of 764 names.
- **The same happens with brackets in three forms.** These are rare in real code, 8 names in 52,570:
  - Go and Kotlin type arguments with a star: `errors.AsType[*Error](err)` in gin, `NewStack[*T](...)` in hugo. Listed as "uses without a call".
  - Kotlin `private var x by mutableLongStateOf(0L)`. Called a **definition**. A small sample gets the false sentence; in the real project other calls were found.
  - A call after the word `type` in a string with code, `"#{node.body.type} #{compact_identifier_name(node)}"` in rubocop. Also called a definition.
- **Fix:** do not say "none found" while the name stands in code in a place that is not certainly a definition or an import. Say "no certain call" there, as the branch already does for comments. Read `*` in type arguments, and do not count a `by` or `.type` line as a definition.

**3. BLOCKER by the owner's rule on leaked secrets, CONFIRMED, already on `main`. If git answers one question and not the other, secrets are printed without a warning.** Reproduce: `git-half.sh`.

- `gitIsSilent` asks `git rev-parse`, but the files come from `git ls-files`. With a damaged `.git/index` the first works and the second fails.
- Then `fetch .env` prints the file, `pack` shows an ignored `secret.yaml`, and no answer warns. An index of zero bytes, which a power loss can leave, is enough. So is an index written by a newer git.
- Damage of this kind is rare. I list it as a blocker because the result is a printed `.env`, which finding 5 was meant to stop.
- **Fix:** treat git as silent if `ls-files` fails.

## Important

**4. IMPORTANT, CONFIRMED, already on `main`. Many well-known secret files are not recognised when git gives no answer.** Reproduce: `secrets.sh`.
- With "dubious ownership", 40 of 83 names are printed, with the warning. The author says openly that ordinary names can be shown.
- These are not ordinary names, though: `.envrc`, `.vault_pass`, `vault.yml`, `.dockerconfigjson`, `kubeconfig`, `service-account.json`, `.my.cnf`, `.s3cfg`, `rclone.conf`, `apikey.txt`, `terraform.tfstate.backup`, `appsettings.Production.json`, `config/database.yml`, `wp-config.php`.
- A longer list helps. Refusing every file that starts with a dot would be simpler.

## Minor

- **5. CONFIRMED, new. In C, END UNCERTAIN is neither rare nor right.** On curl 1,192 of 4,401 definitions carry it (27 percent), and 1,160 of those ends are correct. The cause is probably `#if` branches that leave a file's brackets unbalanced. In all other languages but Scala (9 percent) and Kotlin (2 percent) it is below 3 percent.
- **6. CONFIRMED, new. The guard only sees `name(` without a space.** If page text in JSX holds a back quote, a later `<TargetBox />` or `target_fn (1)` is missed and "none found" is said.
- **7. CONFIRMED, partly older. TypeScript types that end in `>` on a line of its own** lose that last line (68 of 3,608 in preact, before 192).
- **8. CONFIRMED, older. Equal scores are ordered by position in the index.** One of 72 packs differed between an updated index and a clean one. The same happens on `main`.
- **9. CONFIRMED. One of the 48 tests said to fail on the old code passes here**: "functions inside functions, thousands of levels deep". It depends on the speed of the machine.

## The seven checks

**1. Hanging.** 116 hostile samples for the scanner and 132 for index and questions, all languages. Apart from the five samples of blocker 1, the slowest takes 0.6 s at 384 KB in the scanner and 1.0 s in a question. Time grows in step with size, and memory stays below 180 MB. A sweep over 16,000 runs of one or two characters found growth only for `$`, `@` and `#`. A file that reaches the limit is named in answers about callers. No file in 26 real projects reached it.

**2. False "none found".** Every called name of 26 projects, checked with the parsers of PHP, Ruby, Go and Python themselves and with tree-sitter for the rest.

| | before | now |
|---|---:|---:|
| false for calls with brackets, 21 projects, 26,169 names | 207 | 39 |
| the same, 26 projects, 52,570 names | not run | 48 |
| calls that the scanner takes for text, of 1.4 million | not run | 5 |

- Of the 48, 16 are mistakes of my parser. Most others are the forms in blocker 2, macros such as `vec![...]`, or names such as `__` that the tool does not accept as a question.
- **PHP: 0** in symfony, yii2, cakephp, composer, CodeIgniter4 and commonmark, apart from `__` and `__d`. Before: 85 in five of them.
- **The lists are short enough.** The sentence about callers has about 90 characters at the median, up to 700 at the 95th percentile, and 1,854 at most. Doubtful places are listed with what they were taken for, except in blocker 2 and finding 6.

**3. Findings 3 to 7 and 9.**

| finding | verdict |
|---|---|
| 3. Calls taken for declarations | **Fixed.** What is left is listed. |
| 4. Definitions cut short | **Fixed**, see check 4. |
| 5. Git gives no answer | **Partly.** Works for another owner, a damaged HEAD, a broken config and a lost worktree. See blocker 3 and finding 4. |
| 6. Long lines | **Fixed.** At most 1.0 s for a hostile line of 380 KB. |
| 7. Links | **Fixed.** 36 odd paths, links swapped in after a citation, and 9 ways to redirect the index: nothing was read or written outside. |
| 9. "Calls the view" | **Fixed.** 1 of my 20 new plain questions is taken over, before 9. |

**4. Definitions**, wrong ends against tree-sitter, some of them the parser's own.

| | compared | before | now |
|---|---:|---:|---:|
| PHP (symfony, CodeIgniter4) | 55,685 | 40 | 1 |
| Ruby (rubocop, jekyll) | 10,853 | 247 | 0 |
| C# (Polly, Dapper) | 5,436 | 53 | 33, of which 30 are marked |
| TypeScript, JavaScript (preact, vite) | 7,445 | 285 | 138 |
| Kotlin (okhttp, koin, nowinandroid) | 8,437 | 270 | 270, of which 118 are marked |
| C (curl) | 4,401 | 118 | 135 |

Python and Go had no wrong end. Java, Rust and Swift did not change.

**5. Quality.**
- **Dev score:** 52.6 recall, 25.7 precision, 87.0 file recall at 10. Identical before and after.
- **Practice score:** 58.7 recall, 22.0 precision, 93.8 file recall at 10. Identical before and after, so the author's expectation was right. `main` has 60.9, 23.4 and 93.8. That small loss dates from the first round and was known then.
- **Same evidence:** identical on nowinandroid and okhttp. On vite 234 of 250 questions agree, on yii2 234, on Polly 212, on rubocop 141. The differences I looked at follow from corrected ends of definitions and corrected caller lists.
- **Updates:** 74 rounds of random edits on six projects gave the same index as a clean rebuild every time. No wrong text was served. On caddy all 94 changed pointers were flagged and none of 705 unchanged ones.
- **Crashes:** 8 builds stopped with `kill -9`, all sound after an update. Four packs at once on an index of `c04d6dd` or `main`: all agree, and the result equals a clean build. Older evidence ids are lost, as the author says.

**6. Speed**, versions taken in turn, nothing else running.

| | express | mizan | caddy | django | symfony | vscode |
|---|---:|---:|---:|---:|---:|---:|
| build, `main`, s | 0.12 | 0.60 | 0.57 | 3.2 | 10.5 | 31.6 |
| build before / now, s | 0.17 / 0.17 | 0.60 / 0.59 | 0.95 / 0.97 | 3.6 / 3.7 | 15.2 / 15.8 | 44.0 / 41.2 |
| peak memory before / now, MB | 91 / 91 | 130 / 132 | 130 / 130 | 180 / 182 | 409 / 442 | 604 / 614 |
| pack p50 before / now, ms | 9.5 / 8.8 | 21.6 / 20.9 | 19.4 / 19.1 | 21.2 / 23.4 | not run | 41.0 / 39.5 |

- No change since the first review beyond normal variation. Medians of five builds, means of two for symfony and vscode. Pack times are the mean of two runs of 200 questions.
- Against `main` a build takes up to 1.7 times as long. That comes from the first round.

**7. Tests and merge.**
- On `c04d6dd` 47 of the 52 new tests fail; the author says 48 (finding 9).
- Neither of the two changed tests was weakened. One now demands more, the other follows from the fix for links.
- All 165 tests pass. In my work folder one failed because another user could not read that folder; it passes elsewhere. The strict type check is clean. GitHub Actions succeeded for `a3510d6`: 164 passed, 1 skipped.
- **Trial merge:** no conflict with `main`, with `feat/check-skills` (`4b33a02`), or with both. After each merge with `feat/check-skills`, 206 of 209 tests pass, 2 are skipped, the type check is clean, and the one failure is again my folder.

## Not checked

- Windows, a real Mac, and power loss.
- Pack speed on `main`: its own script stops with an error here.
- The held-out sets. The author's own measurements were not repeated line by line; I used other projects and scripts.
- The vscode copy is not the commit the author used, so its figures compare only with each other.
- In C and C++, 306 of curl's files and 36 of fmt's could not be parsed by tree-sitter, so these languages are tested less.
- Only a few of the differing answers and wrong ends were read by hand.

## What must change before the merge

1. C# and Swift files with long runs of `$`, `@`, `"` or `#` must be read in time that grows with their size.
2. "None found" must not be said while the name stands in code as a possible call: without brackets (Ruby, Kotlin, Swift, Scala), with `*` in type arguments, after Kotlin `by`, or after the word `type` in a string with code.
3. If `git ls-files` fails, the tool must behave as it does when git gives no answer: refuse secrets and warn.

MERGE VERDICT: NO

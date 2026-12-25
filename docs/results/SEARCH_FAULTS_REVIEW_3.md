# Third review of the search fixes

Reviewed: `fix/search-faults`, last code commit `02f556c` ("now"), against `a3510d6` ("before") and `main` at `c1e1351`. The branch was not changed. No model or paid service was called. Nothing marked hidden or sealed was opened; from the practice set only totals are given. Scripts and raw results: `review/search-faults-3/`.

## Summary

- **Not ready to merge. One thing must change: the answer still denies calls that exist, in Scala.**
- Someone asks "what calls `NotManaged`?" in lila, the public code of lichess. The answer is "none found; every indexed code file that holds the name was read". There are calls, and they are ordinary code. In three Scala projects this happened for **36 names**. `main` denies one of the 36. So this is a false statement presented as certain, and a step back from `main`.
- **It is limited to Scala.** In 17 projects in other languages I found no false "none found". The cause is known and the fix is small.
- **The hang is fixed.** No hostile file made the time grow faster than its size.
- **Secrets are far safer than on `main`**, which prints an ignored `.env` even when git works. One gap is left, and `main` has it too.
- **Nothing else broke:** scores, crash safety, links, updates and speed are as before, and all tests pass.

## Blocker

**1. BLOCKER, CONFIRMED. "None found" is said about real calls in Scala.** Reproduce: `samples.mjs`, `main-says.sh`, `deny.mjs`, `denied-on.mjs`.

| project | "none found" said about a called name | of these false now | false before | denied by `main` |
|---|---:|---:|---:|---:|
| lila | 37 | **27** | 27 | 1 |
| gatling | 8 | **7** | 7 | 0 |
| pekko-actor | 58 | **2** | 2 | 0 |

There are three causes:

- **A name with a colon and a block**, `NotManaged:` or `updateSession: prev =>`. This is the usual way to pass a block in Scala 3, and gives 25 of the 36. `isCertain` in `callers.ts` takes `name:` at the start of a line for a key. The place is shown, but as "uses without a call (passed on, assigned, or a type)", and the answer does not say that it can be a call.
- **`$name` inside `s"..."`**, as in `s"... $fullPathMsg"`. This gives the other 11. In Scala this runs the method. The tool reads `${name}` as code but `$name` as plain text, and the sentence does not mention the place. One can argue that this is the accepted gap, "a function named only inside a string". I do not think so: that gap is about names written as text, such as a PHP callback. Without these 11, the 25 remain, and they alone are a blocker.
- **A name on the line after `import A.{b, c}`** is taken for part of the import list. I found this in a small sample, not in the projects.

**Fix:** in Scala, do not treat `name:` as a key; treat `$name` in a string as code; let an import list end where its bracket closes.

## Important

**2. IMPORTANT, CONFIRMED, already on `main`. A damaged repository inside another one that ignores it prints its secrets without a warning.** Reproduce: `secrets.sh`.
- If the inner `.git/HEAD` is empty, git skips that repository and answers for the outer one. The tool then takes the folder for "ignored as a whole" and lists everything. `fetch .env` prints the file, and a pack shows `secrets.json`.
- This is one of the cases you named, "answers for another folder". It is not a blocker by your rule on `main`, because `main` does the same.
- **Fix:** together with the open point below.

**3. The open point: a folder that a parent repository ignores as a whole, and a folder without a repository. Acceptable to merge, but the first should be fixed next.** CONFIRMED: both print secrets without a warning, as on `main`.
- **Ignored by the parent:** somebody did say that this folder is private, and even a `.gitignore` inside it is not followed. Refusing secret names and warning, as the tool already does when git is silent, would close this and finding 2.
- **No repository:** nobody has marked anything as private, so there is no rule to break. The same check would still be sensible, because a pack shows `secrets.json` without being asked for it.

**4. IMPORTANT, CONFIRMED, better than `main`. When git is silent, some clear secret names still get through, with the warning.** Of 69 new names I tried, 50 are printed by `fetch`. Most are ordinary settings files, which the author says openly. These are not: `AuthKey_ABC.p8`, `privkey.txt`, `keystore.properties`, `recovery-codes.txt`, `wallet.dat`, `logins.json`.

## Minor

- **5. CONFIRMED in small samples, not seen in the projects. Other false "none found":**
  - Ruby `bar(` / `target_fn:,` / `)`, the short hash form on a line of its own. `main` shows the place without a denial.
  - Ruby calls without brackets after a here-document that holds the line `__END__`.
  - Kotlin `private val init by target_fn(1)` and `private val function by ...`. `main` too.
  - JavaScript `target_fn(1) : {` after a line that ends in `?`. `main` too.
  - Kotlin `"$name"` for a property that runs code.
  - C `static inline_it NAME(x)` without a semicolon. `main` does not name the place.
- **6. CONFIRMED. Finding 6 is fixed only for the forms it lists.** Where page text is misread, `new TargetBox;`, `createElement(TargetBox)` and a bracket on the next line are still missed.
- **7. CONFIRMED. Seven of my 25 small damages were not noticed by the tests**, see check 5. The weightiest: nothing tests that `fetch` refuses a file when git gives no answer about it, or that an index of the version before is rebuilt.
- **8. CONFIRMED, older. Questions about callers are slower than on `main`**, see check 4.

## The checks

**1a. Time grows with size: fixed.**
- About 279,000 hostile samples in 15 kinds of file: every run of one and two characters, about half of all runs of three, and repeated, nested and almost closed pieces. The slowest of those measured at full size took 0.7 s at 380 KB. Four times the size took about four to six times as long.
- 327 files full of the name that is asked for: the slowest question took 1.1 s, the slowest `fetch` 1.1 s, always in step with size. 278 more did not fit into the time I gave them.

**1b. "None found".** 20 projects the author did not use, about 65,000 called names, compared with tree-sitter and the parsers of PHP, Ruby, Go and Python: laravel, redis, Newtonsoft.Json, mastodon, gatling, lila, sidekiq, puma, activerecord, fluentd, thor, SQLAlchemy, tokio, expo-modules-core, React Native, RxJS, Capacitor, Exposed, pekko-actor and Prometheus.
- False: the 36 of the blocker. 17 more in tokio are mistakes of the parser, which takes definitions inside macros for calls.
- 120 small samples: 15 real calls are denied or not named, 76 before, 9 on `main`.

**1c. Secrets.** 34 ways for git to fail, be cut off, be missing, warn or answer for another folder.
- **Printed now in 4:** findings 2 and 3 (three cases), and a made-up git that answers "yes" to everything and says nothing. Before: 16. On `main`: all 34, because its `fetch` never asks git.
- Every failure of `git ls-files` itself is caught, with a warning. A list cut exactly between two names gives no warning, but prints nothing.

**2. Findings 4 to 7, and the rest.**

| finding | verdict |
|---|---|
| 4. Secret names | **Mostly fixed**, see finding 4 above. |
| 5. END UNCERTAIN in C | **Fixed** in my samples. On redis nothing was marked wrongly before either. |
| 6. Guard | **Fixed for the forms it lists**, see finding 6 above. |
| 7. Types that end in `>` | **Fixed.** Definitions that end too early: 101 in effect, before 147; 0 in RxJS, before 3. |

- **Same evidence before and after:** 744 of 750 questions on tokio, fluentd and Newtonsoft.Json. The six are questions about callers.
- **Crashes:** 20 builds and updates were hit with `kill -9`, 12 of them before they had finished. All 20 were sound after one update.
- **Older index:** four packs at once on an index of `a3510d6` or `main` agree and equal a clean build. An index of any other format is rebuilt.
- **Links:** 21 odd paths, links swapped in after a citation, and 4 ways to redirect the index. Nothing was read or written outside. `main` writes outside.
- **Random edits:** 16 rounds on two projects, same index as a clean rebuild, no wrong text served.

**3. Scores, code only, at 8k.** Before and now are identical, question by question.

| | recall | precision | file recall at 10 |
|---|---:|---:|---:|
| dev, `main` | 52.6 | 25.5 | 87.0 |
| dev, before and now | 52.6 | 25.7 | 87.0 |
| practice, `main` | 60.9 | 23.4 | 93.8 |
| practice, before and now | 58.7 | 22.0 | 93.8 |

The small loss in practice against `main` dates from the first round and is known.

**4. Speed and memory**, nothing else running, versions in turn. Build: median of three. Packs: 150 questions, mean of two runs.

| | express | caddy | django | lila |
|---|---:|---:|---:|---:|
| build, `main` / before / now, s | 0.14 / 0.18 / 0.18 | 0.72 / 0.96 / 0.97 | 3.2 / 4.0 / 4.1 | 6.5 / 7.1 / 7.2 |
| peak memory of a build, MB | 88 / 89 / 91 | 127 / 131 / 130 | 175 / 182 / 182 | 287 / 291 / 290 |
| pack p50, ms | 11 / 13 / 13 | 22 / 25 / 24 | 24 / 30 / 32 | 24 / 26 / 27 |
| caller questions p50, ms | 12 / 15 / 14 | 23 / 55 / 56 | 29 / 89 / 93 | 26 / 44 / 43 |
| slowest pack, ms | 34 / 59 / 63 | 76 / 202 / 195 | 80 / 1025 / 1060 | 103 / 224 / 230 |
| fetch p50, ms | 0.2 / 8.7 / 4.8 | 0.2 / 10 / 5.8 | 0.2 / 16 / 8.6 | 0.2 / 14 / 8.0 |

- This round made nothing slower, and `fetch` about twice as fast.
- Against `main` a caller question takes up to three times as long, because every file with the name is now read. `fetch` is slower because it asks git. Answering 150 questions on django in one process needs about 610 MB, on `main` about 225 MB. I judge all this acceptable.

**5. Tests.**
- **All 222 pass**, none skipped, and GitHub Actions succeeded for `02f556c`. In my work folder one test failed at first, because another user could not read that folder; it passes elsewhere. The strict type check is clean.
- **On `a3510d6` 51 of the 57 new tests fail**, as the author says. The other 6 are named as guards.
- **No test was weakened.** The one changed test follows from the stricter rule for "none found", and still demands that the place is shown.
- **25 small damages: 18 noticed, 7 not.** Not noticed:
  - `fetch` serves a file when git gives no answer about it
  - the index format number is not raised
  - any name after `val` or `const` counts as defined
  - a name before `:` after a line that ends in `?` counts as a key
  - elements in comments are counted as doubtful places
  - two parts of the limit on work are removed

**6. Trial merges, not pushed.**

| with | conflict | tests |
|---|---|---|
| `main` | none; `main` is already part of the branch | as above |
| `feat/check-skills` (`b5f9a7f`) | none | 293 pass, 2 skipped, none fail |
| `feat/writing-limit` (`77541f8`) | **one, in `README.md`**, a heading; both sides can be kept | 275 pass, none fail |

Those two branches also conflict with each other, in `package.json` and `.github/workflows/test.yml`. This branch has no part in that.

## Not checked

- Windows, a real Mac, power loss, and vscode (django and lila were the large projects).
- Half of the runs of three characters, and longer runs.
- 719 files of React Native, 408 of redis and 149 of other projects could not be read by the parser. Files in Swift were few (Capacitor and expo-modules-core).
- In Scala I only counted methods without brackets whose name means nothing else in the project, so the real number of false answers is probably higher.
- The author's own measurements were not repeated line by line.

## What must change before the merge

1. In Scala, "none found" must not be said about `name:` with a block, `$name` in a string, or a name after a one-line import list. Add a test for each.

Worth doing in the same step, but not required: finding 2 with the open point (refuse secret names and warn in a folder that a parent ignores), and a test for the refusal when git gives no answer.

MERGE VERDICT: NO

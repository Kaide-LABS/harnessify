# Search: useful answers and safe git

Branch `fix/search-answers`, from `cfab648` ("before", the code of `09bcb30`) to `0952c81` (last code commit, "now"). Raw results: `docs/results/search-answers-raw/`.

## Summary

- **"None found" is said again where people work.** In 8 projects with an installed or ignored folder it was never said. Now it is said for 880 of 2,745 names that nothing calls. In 12 fresh clones: 1,122 of 4,076, before 308.
- **False "none found" about a called name: 0**, on the 12 projects (12,629 called names) and on the third review's scripts.
- **I also fixed the blocker of the fourth review**, which arrived while I worked. It was in the code I started from, and this change would have made it show more often. See "The blocker".
- **Answers are shorter:** the longest has 1,888 characters instead of 4,017. The median fell only from 196 to 179. No certain call is lost.
- **git is started by its full path, from outside the project, with a time limit.** The search tests now also run on Windows, where they found three faults. All are fixed.
- **One limit is not fully kept.** A single question on the command line takes 33 to 66 ms longer in projects with packed files, if the answer is now "none found".

## 1. "None found" with its scope

> calls of alignCompareContents: none found in the 1005 files that git does not ignore; 3 packed files were not opened: gradle-wrapper.jar; 2 pictures, sounds or fonts were not searched; git ignores, so not looked at: build/

A second line names the definition, and says that calls that do not write the name can not be seen.

- **The number** is what `git ls-files -co --exclude-standard` lists, so tracked files in ignored or generated folders are in it, and they are read.
- **Also named:** pictures, sounds and fonts, and submodules that are not checked out. Both were passed over without a word before.
- **At most three names of each kind** are given, then "and 2 more".
- **Still the weaker answer:** files that are missing, not readable or above 5 MB, repositories inside, links that lead out, secret names that were left out, and an index that is not up to date. Also if git fails or warns when it is asked what it ignores.
- **Without a repository** nothing says what is ignored, so a `node_modules/` there still weakens the answer.

| "none found", names that nothing calls | names | fresh, before | fresh, now | installed, before | installed, now |
|---|---:|---:|---:|---:|---:|
| arrow | 940 | 0 | 671 | 0 | 671 |
| http4s | 652 | 0 | 143 | - | - |
| clap | 324 | 115 | 115 | 0 | 115 |
| swift-composable-architecture | 280 | 73 | 73 | - | - |
| serilog | 339 | 49 | 49 | 0 | 49 |
| click | 108 | 24 | 24 | 0 | 24 |
| devise | 109 | 21 | 21 | - | - |
| guice | 234 | 11 | 11 | 0 | 11 |
| vuejs/core | 730 | 10 | 10 | 0 | 10 |
| jq | 290 | 5 | 5 | - | - |
| cobra, guzzle | 70 | 0 | 0 | 0 | 0 |

- **Installed:** real packages for core, click and guzzle, without running their scripts. For the other five I put copies of the project's own code into a folder that git ignores, which is the hardest case.
- **In cobra, guzzle and core it stays rare**, because the names also stand in comments, README files or imports. That rule was not changed.
- **True word for word:** `bench/checks/strong-true.py` checks every such sentence with Python and git alone: the number of files, what is named as left out, and that the name stands once. 2,002 sentences, none wrong.

## The blocker of the fourth review

For `class NotFound extends RuntimeException {` the tool said that this line *defines* `RuntimeException`. The same happened with `throws`, `friend class X;`, `class X;`, Swift's `extension X` and others.

- **Fixed for all forms in the review's table**, and for one more: a C++ base class on a line of its own.
- **The review's 23 names:** none is called a definition now. Its 79 small samples: 9 are still told "none found", before 21.
- **What it costs:** in 21 projects, 28 names lost "none found", all of them such uses. The 3,199 that a parser confirms as definitions all kept it.
- **The 9 left** write the name in another way: `_Box__name` in Python, `%5F` in a link, a name inside a PDF or base64, and the like. PDF files now count as packed and are named.
- **If `fix/search-faults` gets its own fix**, the merge will conflict in `definesHere` in `callers.ts`. Keep either one, with both sets of tests.

I left findings 2, 3 and 8 of that review alone: stored words are never removed, one file can stop the index, and the index can grow large.

## 2. Shorter answers

Characters, over 16,705 names in 12 projects:

| | median before | now | 95 % before | now | longest before | now |
|---|---:|---:|---:|---:|---:|---:|
| all | 196 | 179 | 857 | 653 | 4,017 | 1,888 |
| calls were found | 90 | 90 | 626 | 386 | 1,377 | 959 |
| "no certain call" | 507 | 435 | 1,318 | 931 | 4,017 | 1,888 |
| "none found" | 381 | 436 | 437 | 479 | 478 | 522 |

| median / longest | before | now |
|---|---:|---:|
| arrow | 494 / 4,017 | 351 / 1,888 |
| swift-composable-architecture | 354 / 2,516 | 243 / 1,557 |
| http4s | 284 / 2,469 | 241 / 1,260 |
| guice | 100 / 2,299 | 100 / 1,243 |
| serilog | 177 / 2,168 | 159 / 1,156 |
| vuejs/core | 224 / 2,064 | 181 / 1,156 |

- **How:** at most 8 places are named in all, the rest are counted. Lines of one file stand together (`a.ts:3,7`). Certain calls in tests come before uncertain places. There is one sentence of caution.
- **Nothing certain is lost:** for all names the number of certain calls is the same as before.
- **"None found" is a little longer**, because it says more. Most of what remains elsewhere is long paths.
- **Not shortened further:** "every indexed code file that holds the name was read (3)". The fourth review would drop it, but older tests ask for it.

## 3. Safe git

- **One helper, `src/git.ts`.** It finds git once, skips any git inside the project, and stops it after 60 seconds. After that it is not asked again in the same folder. A monitor (`core.fsmonitor`) that a project sets for itself is not started either.
- **A failure never means "nothing is ignored".** It leads to the warning and the weaker answer.
- **Planted programs** (`exe`, `com`, `cmd` and `bat` on Windows) in the project, in a subfolder and in `node_modules/.bin` are never started. The test first shows that they do run when git is started by its bare name.
- **Found by the Windows tests, and fixed:**
  - `.hfy/.gitignore` was written through a link that led nowhere, so a project could make the tool create a file outside.
  - A healthy repository inside another one was taken for damaged if its path had a short name (`RUNNER~1`).
  - `bench/build32.ts` did not accept `D:\...`.
- **10 tests are skipped on Windows**, most because they need a shell script as git, named pipes or `setpriv`.

**Joining with `feat/writing-limit`.** I tried it at `53d225f`, and did not push it. The only conflict is the known heading in `README.md`. Then:

1. In `src/limit/tree.ts`, delete `within`, `programs`, `program` and `GIT_TIME`. Add `import { GIT_TIME, program, within } from "../git.ts";` and `export { GIT_TIME };`. Remove the imports that are no longer used.
2. In `src/limit/measure.test.ts`, the test "R-X1 to R-X3" forbids imports from outside `src/limit`. Allow `../git.ts` there.

With that, all 71 tests of the writing limit and its type check pass.

## Measurements

- **Dev score:** identical for every question, with and without a git repository. Recall at 8k is 52.6.
- **Same evidence as before:** 500 of 500 questions on clap and vuejs/core.
- **Build time and memory:** no difference beyond the noise, on express, caddy, django and lila.
- **Many questions in one process:** as before. Mean for a caller question on django 97.7 and 77.7 ms before, 106.4 and 76.6 now; on lila 49.2 and 48.9 before, 50.5 and 47.4 now.
- **One question per process**, whole command, median:

| | before | now |
|---|---:|---:|
| arrow | 269 ms | 302 ms |
| http4s | 265 ms | 310 ms |
| django | 406 ms | 472 ms |
| clap | 257 ms | 268 ms |
| django, names with calls | 352 ms | 375 ms |
| vuejs/core, installed | 283 ms | 271 ms |

In the first three the search used to stop at the first packed file. Now it looks at all files, and asks git once more. The times per process were taken before the fix of the blocker, which only adds a few patterns.

- **Secrets:** the third review's cases give the same result as before.

## Tests

- **249 pass here**, none skipped, and the strict type check is clean. 10 tests are new, in `src/answers.test.ts`.
- **GitHub Actions** for `0952c81`: succeeded on Linux and Windows.
- **One earlier run failed on Linux** (`db9fd53`): the older time test for hostile files measured a factor of 19 where 18 is allowed. The scanner is the same as before, and here its time grows in step with size. I did not change the test, so it can fail again on a slow machine.
- **25 small damages: 22 noticed.** One of the other three can only show on Windows. The other two are second lines of defence.

**Tests changed because of decision 1:**

| file | what changed |
|---|---|
| `faults2.test.ts`, "guard for blocker 2" | the sentence is now "none found in the 2 files of this folder" |
| `faults3.test.ts`, "'none found' is still said ..." | the same |
| `ranking.test.ts`, "a name that is defined but never called ..." | the same, 1 file |
| `faults4.test.ts`, the pattern `NONE` | the new sentence |
| `faults4.test.ts`, "what was not looked at is named" | the cases "git ignores a file" and "a packed file" moved to `answers.test.ts`, where the wanted answer is "none found" with both named |

Other test files changed only in how they build paths, for Windows.

## Open

- **Packed data without a known mark** counts as looked at, for example base64 or packed parts inside a program file.
- **A git in a repository around the project** (the project is a submodule) is not refused if that folder is on the PATH. The writing limit has the same rule.
- **The index format is now 12**, so every index is built again once.
- **Not tried:** a real Mac, vscode, and speed on Windows.

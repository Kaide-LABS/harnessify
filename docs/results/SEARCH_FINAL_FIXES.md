# Search: fixes after the final review

Branch `fix/search-answers`, from `f51470e` ("before") to `f8d7d9a` (last code commit, "now"). Raw results: `docs/results/search-final-fixes-raw/`. `labels/v1` was not opened.

## Summary

- **The blocker is fixed.** All files are searched even if one can not be, and "seen in one place only" is never said beside other places. The first and the second question give the same answer.
- **Findings 2 to 7 and 9 are fixed**, each with a test, and so are the six unnoticed damages that the review called worth a test.
- **The review's `check.py` finds no false sentence on 14 projects.** It still prints one line, which is a false alarm that the review itself explains (`TesT` in junit5).
- **274 tests pass, 1 is skipped** (Windows only). The strict type check is clean. GitHub Actions passed on Linux and Windows on `f8d7d9a`.
- **Not reached or not clean:** 100 MB of unknown binary files still take 3 s once, the first caller question in phpmyadmin 3.3 s and in kubernetes 6.3 s. The build is only slightly faster.

## What changed

| finding | now |
|---|---|
| 1, blocker | Every file is looked at. What could not be is named: large files, and now also packed, secret and ignored ones, which only "none found" named before. |
| 2, numbers | Each line of a file outside the index counts. Where only indexed files were searched, the answer says "at least N" and "only indexed files that the name leads to were searched, so it may stand in others". |
| 3, slow each time | The index also keeps pairs of words joined by a hyphen. So a translation file that holds "get", "display" and "field" somewhere is no longer read for `getDisplayField`. |
| 4, slow first time | tar files (also `.gem`) count as packed. Programs and libraries are named and not read. Other files with zero bytes have a limit of 20 MB in all; what is over it is named. |
| 5, git | `GIT_ALLOW_PROTOCOL=none`. |
| 6, kill during the wipe | A mark is stored in the same transaction. The next update finishes the wipe. |
| 7, Windows | The real paths are compared in one form. The test on Windows tried the network form and the folder link. |
| 9 | "submodules that are not checked out, or files replaced by an empty folder". |

Found on the way, and fixed:
- An indexed file that disappeared after the update was counted as read, and nothing was said.
- A place with another spelling ("target-fn" for `target_fn`) was called the name itself. Now the answer says how many are "written in another way".
- With `--db x`, every file whose name starts with "x" was taken for the index and skipped.

**The index format is now 13**, so each index is built again once.

## The table test

`src/truth.test.ts` crosses 25 sets of things that can not be looked at (14 kinds: alone, in pairs, all) with 15 kinds of places where the name can stand, and asks each twice. It adds three cases without git.

- Each sentence is compared with a plain search of the files.
- **A sentence that the test does not know fails it.** So a new sentence needs its own check.
- Not in the table, but in other tests: git that does not say what it ignores, a question without an update, and too many files.

I took back each fix alone, and made the review's damages again: 24 changes, all noticed. In the first run two were not, so I added tests for them. The Windows fix is not among the 24.

## Proof

| check | result |
|---|---|
| `check.py`, 14 projects, 400 names each, 150 of them asked twice | "none found" 1,808 times, wrong 0; no other false sentence |
| second answer against the first, 2,100 questions | 0 differ |
| 95 forem helpers that are used in templates | a template is named for 88, both times; the other 7 also stand in indexed files, which are named, and the answer says that other files were not searched |
| certain calls and shown lines against "before", 13 projects | identical |
| certain calls of `main`, 13 projects, 5,204 names | 8,148 calls, none lost |
| dev score, with and without git | identical for every question; recall 52.6 at 8k |
| secrets script | same, but for one line, see below |
| git attack script | nothing started, but for finding 8 (submodule), which is old and not part of this job |

- **`check.py` does not judge numbers with "at least".** My script `bench/checks/second-answer.py` does: none is too high, and each comes with the sentence about its scope.
- **No certain call lost:** 250 lines that `main` counts are not certain calls now. They are definitions, declarations, strings, comments and patterns, as in the review, and all are still named. I did not compare kubernetes with `main`.
- **The one line in the secrets script:** the weaker answer now also names what git ignores, such as `.env`, as "none found" already did. Only the name is shown, never the content.

## Time

Whole command, median in ms, nothing else running. `main` / before / now. phpmyadmin was asked for `testTableInfo`, one of its slow names.

| | sinatra | forem | phpmyadmin | kubernetes |
|---|---:|---:|---:|---:|
| build | 251 / 347 / 321 | 4,221 / 5,260 / 5,158 | 1,360 / 1,737 / 1,715 | 23,206 / 29,501 / 27,794 |
| first caller question | 157 / 229 / 238 | 275 / 9,743 / **1,499** | 259 / 5,994 / 3,255 | 612 / 6,563 / 6,266 |
| later, name that stands once | 158 / 213 / 228 | 283 / 418 / 464 | 256 / 3,216 / **342** | 630 / 1,143 / 1,248 |
| later, name with calls | 153 / 201 / 204 | 265 / 344 / 351 | 234 / 302 / 297 | 639 / 767 / 813 |
| other question | 162 / 202 / 198 | 263 / 320 / 308 | 228 / 273 / 277 | 604 / 713 / 760 |

- **Goals met:** under 2 s for the first question on forem, and at most twice `main` for later questions on phpmyadmin. Of 400 caller questions there in one process, only the one that builds the words took more than 0.2 s.
- **Kubernetes is just under twice `main`** for a name that stands once.
- **Slower than before:** a name that stands once takes 15 to 105 ms more on sinatra, forem and kubernetes. That is the price of looking at everything.
- **Build:** 20 to 28 percent slower than `main`, before 25 to 38. I made one simple change, blanking out comments line by line. The rest is spread over the code scanner, with nothing simple left.

## Limits

- **A name inside a tar or a program is no longer found.** The answer names the file as not opened or not searched.
- **Where git does not say what is private** and a file has the name of a secret, files outside the index are still not read. The answer says "every file outside the index". Reading them would store words of files that may be private.
- **Projects with files above 5 MB** (such as forem) still never get "none found".
- **Not tried:** a real Mac, speed on Windows.

## Tests whose wanted sentence changed

None was removed. `answers.test.ts`: the submodule sentence, and an indexed file that is gone is now named. `faults.test.ts` and `faults3.test.ts`: "code files that the name leads to" instead of "that hold the name", and the new sentence about the scope.

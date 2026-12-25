# Writing limit, phases 1 to 4: last check before the merge

Reviewed: `feat/writing-limit-3-4` at `f4c1b46` (code `634c771`), only the change in `src/limit/tree.ts` since `e2fde66`. Scripts and raw results: [raw/review-5/](raw/review-5/).

## Summary

**C1 is closed, and the joined code works. One blocker is left, D1:** if main already holds the same code as the branch, for example after a squashed pull request, part of the task's own code counts nothing. The fault is older than this change, but no report names it, and FIXES_REVIEW_1_4_C.md says the opposite. One honest sentence in the README and a corrected report would be enough; the code can stay.

## Blocker

**D1. Own code is free in a file to which both sides had added the same code. CONFIRMED** with the command itself.

The first part of a branch is squashed into main. A new task on that branch merges main, or rebases onto it, and adds to the same file:

| Added by both sides before | The task adds | True size | Given |
|---|---|---:|---:|
| 5 functions | 40 other functions | 2,120 | 1,990 |
| 20 functions | 40 other functions | 2,120 | 1,600 |
| 60 functions | 40 other functions | 2,120 | **1,080** |
| 50 lines | the same 50 lines once more | 400 | **0** |

- **How large:** at most the lines both sides had added to that file. With ordinary functions about half of the own code is free (short lines such as `}`), with copied code all of it.
- **Where it is right:** in another file, and when main took the first part by a merge commit.
- **Not new:** `3c0ea62` and `e2fde66` give the same sizes.
- **Untrue text:** FIXES_REVIEW_1_4_C.md says that lines are free "only if the task takes them out of a merged file", and that "code that both sides had added" is charged. The tests check this only for a second copy in another file.
- **Cause:** `credited` counts all that main added as brought in, also what the branch had already.

## What I checked

| | Result |
|---|---|
| **C1**, 12 kinds of moves, uncommitted and committed, after merge, pull, both rebases, a merge not yet committed and one with a conflict | 144 of 144 right |
| The same after a squash (known limit) | 24 results, as named: merged code counts as own |
| **Own code after a merge**, 132 tasks in three languages | 72 right, 60 too small, explained below |
| Without a merge, 330 commits of 6 projects against `e2fde66` | 330 the same |
| Speed after a merge of 6,000 files | 1.0 s, before 1.0 s. With every file renamed: 6.8 s, before 6.3 s |
| Tests and type check on Linux | All pass. One search test fails in a private folder, because it needs one that other users can read; elsewhere it passes |
| Online jobs on `634c771` and `f4c1b46` | All pass, also on Windows |

**The 60 that are too small:**
- **48: the task takes merged code out** (rewrites, deletes or replaces it). Up to 49% of the own code was free. The README names this, and code that was there before the task is treated the same.
- **6: an old file is written anew,** with no merged code in it. This is how the counter always works.
- **6: D1.**

## Ten small damages

Four were noticed, six not. **One of the six changes a size:** if a merged line can be taken twice (`brought.set` in `credited`), 460 units become 328. It deserves a test. Two others changed nothing in four tasks I tried. I did not measure the last three: other indentation, binary files, files too large to read.

## The joined state

- **Commit `2dd265f4203c51be5f4002db6811e3b0e4689a3e`** on `review/writing-limit-1-4-d-joined`, a real merge of `origin/main` (`4f6ef91`) and `f4c1b46`. The expected steps were enough.
- **Online: all four jobs pass**, on Linux and Windows. On Windows 172 limit tests pass and 12 are skipped.
- **Here:** the type check passes, and 457 of 459 tests. One is skipped, and one is the search test above.
- **Same sizes** as the reviewed branch: 80 of 80 ordinary commits.
- **`src/git.ts` keeps every protection** of the deleted copies, from reading both. I planted a false git in the project in eight ways, and none was started. It is better in one point: a folder named `git` on the PATH is now passed over; before, it was an error.

The joined state has D1 too.

## Must change before merging

1. Name D1 in the README and correct the two sentences in FIXES_REVIEW_1_4_C.md, or fix it in `credited`. I have not tried a fix.

Nothing calls the tool by itself yet, so the harm today is small. By the rules of this check it is still a blocker.

## Not checked

macOS, real agents, my own cases on Windows, conflicts in real projects.

MERGE VERDICT: NO

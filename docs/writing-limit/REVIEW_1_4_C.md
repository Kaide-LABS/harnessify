# Writing limit, phases 1 to 4: short check before the merge

Reviewed: `feat/writing-limit-3-4`, code at `e2fde66`, only what changed in `src/` since `3c0ea62`. Scripts and raw results: [raw/review-4/](raw/review-4/).

## Summary

**N1 and N2 are closed, but N6 is only partly closed, and that is a blocker.** If the task renames a file that a merge brought in, and does it with plain `mv`, the whole file is charged to the task until the change is staged or committed. The last line then says that merged code is not in the size, which is untrue. A trial fix of one line closes this case.

Moving a part of such a file into a new file gives the same wrong charge, also after a commit. My fix does not cover that.

## Blocker

**C1. Merged code that the task moves is charged to the task. CONFIRMED** with the command itself, after `git merge` and after `git pull` without rebase.

| After the merge, the task | True size | Given |
|---|---:|---:|
| renames a merged file with `git mv` | 160 | 160 |
| renames it with plain `mv` and commits | 160 | 160 |
| **renames it with plain `mv`, not staged** | 160 | **1,760**, sent back |
| **moves half of a merged file to a new file**, committed or not | 0 | **800**, sent back |

- **Untrue text:** in both cases `close` says "What a merge brought in from commits that were there at the start is not in this size". The whole excess is exactly that code.
- **Not named:** FIXES_REVIEW_3.md calls N6 solved, and "What is left" has neither case. The second one is in the raw results of the last review (1,604, wanted about 4), but not in its text.
- **Not new:** `3c0ea62` gave the same sizes. After a rebase, or a pull with rebase, all is right.
- **Cause of the first:** `credit()` in `tree.ts` asks git's index whether a file is still there. After a plain `mv` the old name is still in the index.
- **Fix of the first:** also ask the disk ([diff](raw/review-4/trial-fix-plain-rename.diff)). With it the plain rename is right, 55 tests in three test files and the type check pass. It needs a test with plain `mv`.
- **Cause of the second:** what others added to a file counts as known only as far as that same file still shows it. Fix it, or name it in the README and change the last line. I have not tried a fix.

## What I checked

| | Result |
|---|---|
| **N1**, the review's 15 package cases | 15 right |
| **N1**, real merges that write nothing | 166 merges of 7 projects not in the report (cobra, fastify, fzf, hyperfine, requests, toml, werkzeug), made again by git: **658 of 658 results are 0**. Another 94 attempts ended in a conflict and were left out |
| Tasks that do write something | 48 tasks: 44 right, 4 too large (all C1), none too small. With the trial fix 46 are right |
| Ordinary commits against `3c0ea62` | 416 commits of 8 projects, played as tasks, half of them uncommitted: 416 the same in size, findings and notes |
| **N2** | It closes in all the review's cases |
| `src/limit/stranded.ts` | It only looks. Its one write is the lock in the record folder. In ten cases nothing outside the records was changed or deleted |
| Hangs | Lines of up to a million characters take under 0.1 s. A pipe in place of a git file ends after 60 s |
| Tests | All 222 pass on Linux, and the type check |
| Online jobs | All pass on `e2fde66` and `08a6897`. On Windows 162 tests pass and 11 are skipped |
| Fifteen small damages | 12 noticed, 3 not (below) |

## The comparison over all files

- **Without a merge it does nothing:** it runs only after the branch has moved to, or taken in, commits that were there at the start.
- **It can hide some own code, but not cheaply. CONFIRMED, not a blocker.** After `git merge -s ours` of a large old branch, lines that also stand there, such as `}` or `return null;`, are free. My 1,980 units of own code then counted 1,140; before this round they counted 1,980. Deleting a merged file has the same effect. The branch must be older than the task, and lines of one's own stay charged. One sentence in the README is enough.

## Smaller

**Three damages no test notices. CONFIRMED;** the code itself is right in all three:
- After a merge, a package named in one list of packages would also be free in another list of the same name (`deps.ts`). This one deserves a test, because it guards a size.
- A relative link to a deleted folder would be read from the wrong place (`stranded.ts`). My own case for it passes.
- Every command, not only `close`, would look for a lost folder (`task.ts`).

## Must change before merging

1. The plain rename of C1: the one-line fix, with a test.
2. The moved part of C1: a fix, or a sentence in the README and a last line that stays true.

If you would rather merge now: nothing calls the tool by itself yet, so the harm until phase 5 is small. By the rules set for this check it is still a blocker.

## Not checked

- The trial fix on Windows and against the full suite.
- My own cases on Windows; there I only read the results of the online jobs.
- Merges with conflicts in real projects, macOS, real agents.

MERGE VERDICT: NO

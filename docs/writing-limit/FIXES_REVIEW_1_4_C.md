# Writing limit: fixes after the short check

## Summary

**The blocker C1 is closed, in both cases.** Code that a merge brought in is no longer charged to the task when the task renames it with plain `mv`, or moves a part of it to another file. The last line of `close` is now true in both cases, so I left it as it was.

All 232 tests pass, 10 of them new, and so does the type check. The online jobs are green on Linux and Windows on the last code commit, `634c771`.

## What changed

- **Plain rename:** I reproduced it (1,760 instead of 160). The review's one-line fix was not enough: a file or folder replaced by a link still looked as if it were there. The code now also checks for links. The tests cover files, folders, links, and names that change only in upper and lower case, each after `git merge` and after `git pull` without rebase.
- **Moved part:** what others added to a file, and the file no longer shows, now counts as moved away. That is how it already worked after a rebase. Both fixes together add 13 lines to `tree.ts`.
- **README:** one sentence says when lines may be free: after a merge with `ours`, or after deleting merged files or parts of them. A test checks both the sentence and what it says.
- **The three damages:** each is noticed by a test now, also the package named in another list.

## Does own code become free?

Not in ordinary work: without a merge nothing changed. After a merge, lines are free only if the task takes them out of a merged file. Before, that needed the whole file to be deleted. The same code written a second time is charged, and so is code that both sides had added.

> **Correction, 25 December 2026.** Two sentences above were not true for this version: that lines are free "only if the task takes them out of a merged file", and that code "that both sides had added" is charged. In a file to which both sides had added the same code before, for example after a squashed pull request, part of the task's new code was free too (D1 in the last check). The tests had tried only a second copy in another file. It is repaired since: [FIXES_REVIEW_1_4_D.md](FIXES_REVIEW_1_4_D.md).

## Evidence

| Check | Result |
|---|---|
| The review's 48 written tasks | 48 right (44 before) |
| The review's 658 merges that write nothing, the same ones | 658 are 0, and none is stopped by a finding |
| 416 ordinary commits against `3c0ea62` | 416 the same |
| The review's other scripts (moved part, hiding, `close`, long lines) | as wanted; nothing outside the records was changed |
| Damages to the changed lines | 10 of 12 noticed |
| Trial merge with `feat/writing-limit-5` | no conflict; not pushed, and the joined code was not tested |

**The two damages not noticed** remove checks that only save reading: one for large folders of others, one for files on another branch. I found no case where they change a size.

## Good to know

- **Removed tests:** if the task takes merged tests out of a file and keeps the file, it is now asked about them once. Before, it was not. After a rebase it always was.
- **Links** are tested on Linux only, because making them on Windows needs special rights.
- **Not checked:** macOS, real agents, and merges with conflicts in real projects.

Scripts and raw results: [raw/fixes-4/](raw/fixes-4/).

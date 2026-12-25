# Writing limit, phases 1 to 4: check of the repair of D1

Checked: `6f6096c`, only `credited` and `united` in `src/limit/tree.ts`, and the join `43205bc`. Linux, git 2.43.

## Summary

**D1 is closed for everyone who uses git's usual conflict style, but not for people who have set `merge.conflictStyle = diff3`.** For them it is back after every merge or rebase with a conflict in the shared file. That setting is common, and no text names the gap. The repair is one setting in one line; I tried it. The join itself is clean.

## Blocker

**With `diff3`, own code is still free. CONFIRMED**, set in the person's own git settings or in the project's.

- Both sides had added 20 functions before, then each added more at the same place, and the task keeps both and adds 40 functions: true size 920, **given 700**. That is the size from before the repair.
- **Cause:** `git merge-file` reads this setting. With it git does not shorten a conflict, so the shared code stands in the result twice and counts as brought in. `zdiff3` is right.
- **Repair:** in `united`, `[["merge.conflictStyle", "merge"]]` in place of `[]`. All conflict cases then give the same as without the setting. It needs a test.

## Should be fixed, not a blocker

- **A zero byte late in a file stops the check. CONFIRMED.** We take a file as text if its first 8,000 bytes hold none; without its blanks the byte moves forward, and git refuses ("Cannot merge binary files"). Before the repair a size came out. Repair: `/[\s\0]+/g` in `key`. With both repairs all 189 tests of the limit pass.
- **The check now needs a temporary folder it can write to.** If it is full, missing or closed, the check ends with one clear sentence and exit code 2, where it gave a size before.

## What I checked

| | Result |
|---|---|
| The review's table | 8 of 8 right, and its own script again: 30 of 30 right |
| 36 more tasks: merge, rebase, conflicts, no last line end, Windows line ends, large and binary files | 24 right. 8 are the known one unit too many. 2 take merged code out, as the README names. 1 is the zero byte. 1, where main had changed the shared code and the task takes main's form, gives 860 of 920 |
| The same with `diff3` | 10 more too small: the blocker |
| 15 settings and attributes of a hostile project (merge, diff and filter programs, an alias, a pager) | None ran, same size. A conflict style that git does not know ends the check with one sentence, also with the repair; before, a size came out |
| Git fails, is killed, or waits 3 s | One sentence and exit code 2, or the right size. A git that never ends is stopped after 60 s, from reading |
| The copies | Always removed when git fails. Only the person can open their folder (rights 700). They stay if our own program is killed at that moment |
| Many files | 100 files 1.0 s, 1,000 files 6.8 s. One file of 100,000 unordered lines 2.3 s |

## The join

`43205bc` has the parents `4f6ef91` and `55b43dc`. Against git's own merge it differs only in `README.md` (one conflict), in the shared `src/git.ts` in place of the copies in `tree.ts`, and in the test that allows this import. The type check passes and **all four online jobs are green**, Windows too. It has the same blocker.

MERGE VERDICT: NO

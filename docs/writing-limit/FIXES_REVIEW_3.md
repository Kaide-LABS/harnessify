# Writing limit: fixes after the third review

## Summary

**The blocker is closed, and N2 to N7 are done.** Packages that others added are no longer charged to the task after a merge, a rebase or a pull, and the task's own packages are.

- **Replay:** I played 432 real merges as tasks that write nothing. All 1,740 results are 0. Before the fix, 181 of them were not.
- **Tests:** all 222 pass, 25 of them new, and so does the type check. The online jobs pass on Linux and Windows on the last code commit, `e2fde66`.
- **Phase 5:** a trial merge with `feat/writing-limit-5` (at `8d1319a`) had no conflict. I did not push it.
- **Cost:** the code grew by 1,659 units (3.6 %, 79 lines).
- **Still open:** squashed merges and picked commits still count as the task's own, as before. The full list is under "What is left".

## The findings

| | Now |
|---|---|
| **N1** blocker | Each version of a list of packages is read whole. A package is new only if no version names it. |
| **N2** close | It closes in all five cases of the review, and also after the limit was switched off or when the shell stands in the deleted folder. For a deleted folder the size is "not measured", with the reason. |
| **N3** imports | `@/a-test`, `src/a-test`, `#a-test` and `from . import tests` are charged. The README names the languages where such imports are not seen: Rust, Go, Java, C#, Swift, PHP. |
| **N4** removed tests | `/a/.test(x)` no longer makes up for a removed test. `Deno.test(`, `QUnit.test(` and `t.test(` still count as tests; the review's diff would have lost them. |
| **N5** `f(); // TODO(name)` | It is only a note, in a file of any language. |
| **N6** renamed files | Solved by a comparison over all files, not only by the sentence. The three cases that gave 1,760 now give 160. The last line also names the merge. |
| **N7** secret files | All seven names of the review are skipped, and ten more. |
| Three damages | Each is noticed by a test now. |

**The review's fix for N1 was not enough.** I found two more ways to the same fault, and both are closed:
- One side had moved the list to another folder.
- A file was already changed at the start, and `git pull --autostash` or `git merge --autostash` brought in the work of others. This charged their code too, not only their packages.

**Why N6 is not just the sentence:** sizes were already compared over all files. Only the changes of others to a file that is gone were left out. Putting them in took a few lines, and moved lists of packages needed the same.

The code for refusing writes was not moved.

## Evidence

| Check | Result |
|---|---|
| Merges from the whole history of 16 projects | 284 merges, 1,136 results: 27 wrong before, **0** now |
| Merges where both sides changed a list of packages | 151 merges, 604 results: 154 wrong before, **0** now. In 86 a list could not be read before, now in none |
| The review's table of packages, five kinds of list | 15 of 15 right |
| The review's 27 cases with code of others | the wrong ones about packages and renames are right; the others are unchanged |
| Second review's calculation, 16 projects | 1,600 of 1,600 commits agree |
| First review's calculation, 5 projects | 1,200 of 1,200 agree |
| Random kills in `start` and `close` | 96 commands killed, nothing lost or doubled |
| Hostile settings | same results as in the review |
| Small damages to this round's changes, with the review's three | 36 of 36 noticed |

- Each merge was played four ways: merged, merged the other way round, rebased, and pulled. Three merges are in both samples.
- **Damages:** five of the 36 were not noticed at first. I then added tests for them.
- **New tests:** 19 of the 25 fail on the code before. The other six guard things that were already right.

**False alarms** on the same 16 projects, before → after:

| Sent back because of | 1,600 single commits | 426 larger tasks |
|---|---:|---:|
| `always` (unfinished code) | 0 → 0 | 1 → 1 |
| `once` (tests removed or skipped, not implemented) | 17 → 17 | 27 → 26 |

- No single commit has another size or another finding than before.
- The one `always` is right: an added line in an example of clap says `unimplemented!`.

## For the job on phase 5

- **Deleted folder:** the hook returns at once when the folder is gone, so the end of a session does not close that task. `close` itself now can.
- **Switched off by a setting:** the hook also returns before it closes anything. `hfy-limit off` closes open tasks first and is not affected.
- **Checks before a write** need no change. The old side of a file now carries the versions of the list with it.
- **The joined code:** the type check passes, and 244 of 259 tests; 14 are skipped, most of them because they need Claude Code. The one failure is the old search test that needs a folder other users can read. My work folder was closed to them, as in the review.

## What is left

- **Squashed merges and picked commits** count as the task's own. The message says not to cut such code.
- **A list of packages that the task itself renames** counts as a new list, so a package added to it is not charged. That is the old rule for new lists. The last line still shows `new-dependency`.
- **A rebase, and then renaming a file that the branch had added before the task:** that file counts as new.
- **Python imports over several lines** are not seen: `from . import (` with `tests` on the next line.
- **Smaller points of the review not touched:** `counted_paths` under a large `vendor/`, product folders named `venv`, and a stash from before the start.

## Not checked

- Merges with conflicts, or changed by hand, are not in the replay: there "writes nothing" cannot be known. The tests and the review's cases cover a few.
- The replays, kills and hostile settings ran on Linux only.
- The joined code on Windows, and with Claude Code itself.
- macOS, a real power cut, real agents.

Scripts and raw results: [raw/fixes-3/](raw/fixes-3/).

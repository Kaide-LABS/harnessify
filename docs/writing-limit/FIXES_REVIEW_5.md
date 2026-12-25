# Writing limit: fixes after the review of phase 5

## Summary

**The three blockers are closed, and S1 to S8 are done,** S4 by a sentence in the guide. The limit is ready for the hand check with a real model. Whether it saves money is still unknown.

- **Tests:** all pass, 285 with those in Claude Code, and the speed test on its own. The type check passes. All online jobs, Linux and Windows, are green on the last code commit, `bc9d465`.
- **In Claude Code 2.1.358 itself:** 17 scenarios with a stand-in model, on Linux and Windows. No paid call, no sign-in.
- **Damages:** 43 small damages to the changed lines, all noticed ([list](raw/fixes-5/damage.txt)). Four were missed at first; I made the tests stricter.
- **Every hook now keeps its time goal,** also a write near the line.
- **Growth:** 164 lines of product code (2,831 to 2,995; in units 6 percent), and 423 lines of tests.

**The review's trial fix for B1 had a hole.** The command then began with the path of Node, so a person's own rule against `hfy-limit` no longer worked. I start `…/bin/hfy-limit` by its full path instead, and rules that deny or ask do win.

## Blockers

| | What was done | Test |
|---|---|---|
| **B1** planted program | The hook gives the command back with the full path of ours. | In Claude Code, on both systems, with a planted program first on the path and a space and a quote in the home folder: with no rule, a deny rule and an ask rule. Difficult names also in `switch.test.ts`. |
| **B2** `off` deletes other files | Each of our files says that it is ours. `off` removes only those, follows no link, and names what it left. `on` refuses if anything else is there. | Seven kinds of foreign file, also under our own file names; links; files added later. |
| **B3a** false `over-line` | A job without a plan is measured against 1,500, not 683. | Jobs of 700, 1,000 and 1,500 units. |
| **B3b** "within the budget" | Where nothing was limited it says so. Without a plan no budget is named. | The whole line, word for word. |
| **B3c** small plans | Nothing is refused below `plan_above`, whatever the estimate. | Five estimates, both values of `refuse_at`. |
| **B3d** ceilings | With `"estimate"` a ceiling shapes only the budget. An estimate of 9,000 is refused above 9,000. | Three kinds, also after `raise`. |

Two more untrue sentences went as well. A request for a plan was left out of the line ("Refusals 0"), and a job without a plan was called "over its own estimate".

## In the same round

| | What was done |
|---|---|
| **S1** slow git | All calls of git in one hook share 3 seconds for a write, 5 for the rest. Then the limit rests for the session. With 1 second a call, a session waited 5 seconds once; before, it waited 6 seconds at each larger write. |
| **S2** other folders | `plan`, `replan`, `except` and `status` refuse `--repo` and `--task` inside a session. In a terminal all is as before. |
| **S3** code after the last line | The next `Write` or `Edit` opens a new task: limited, counted, with a line of its own. What a command wrote before that is not seen; the guide says so. |
| **S4** interrupted, then another job | In the guide: type `/clear` first, or use `raise`. The tool cannot know that the job is another one. |
| **S5** speed | `on` writes a copy without types, with Node's own function. At the first prompt of a session the copy compares itself with the repository. If that has changed or is gone, the person is told, and the older copy works on. |
| **S6** a program that hangs | Claude Code waits 10 seconds instead of 30, and 6 at a write instead of 10. |
| **S7**, **S8** | `off` has a sentence about open sessions. Two switches take turns with the lock that was there. |
| **First text** | The review's wording, but it asks for **lines** (`--lines N`); the tool turns them into units. No text asks Claude for units. About 115 tokens, 127 with its heading. |
| **Guide** | Worktrees, notebooks, and what one sees for each kind of failure. |
| **Worktrees** | A session in one is told so, and gets a line in the record with the note `worktree`. A task whose `Write` or `Edit` went into one gets the same note. |
| **Version of Claude Code** | Kept; Claude Code gives it to each hook at no cost. |
| **Empty fields** | `shown`, `writes` and `plan_chained` are gone. |
| **Part 9 of the review** | A test for each of the six damages named there. |

## Times

Middle of 15 calls in ms, online. After: lowest and highest of four runs.

| | Goal | Linux before | Linux now | Windows before | Windows now |
|---|---:|---:|---:|---:|---:|
| Usual write | 150 / 400 | 122–184 | **47–69** | 178–335 | **111–150** |
| Write near the line | 150 / 400 | 170–185 | **75–109** | 333–447 | **248–328** |
| Write in a folder that is off | 150 / 400 | 82–93 | 27–40 | 109–149 | 53–71 |
| End of a turn and next prompt | none | 312–370 | 153–223 | 738–932 | 601–765 |

- Most of the gain is the plain copy. A write near the line also skips findings it does not use.
- **The speed test** compares the middle of 15 calls, once, with the goal itself. Before, it took the best of three rounds and allowed twice the goal near the line.

**Two online runs were red on the way,** both times by one new test that measured seconds too tightly for a busy machine. It now looks at whether git was started. In between I pushed one commit with a mistake in that test, corrected in the next.

## What is left

- **Whoever switched on an earlier state of this branch** must delete `skills/hfy-limit` in the Claude Code folder by hand, once. The new `on` and `off` do not know those files as ours.
- **A git that takes about half a second a call** can still cost up to 5 seconds at each prompt, as long as it stays within the limit.
- **A program that hangs** costs its 6 or 10 seconds each time, because it can note nothing.
- **Code that a command writes into a worktree** leaves no note.
- **Not tried:** macOS, other versions of Claude Code, the editor extensions, managed company settings, a real network path on Windows.

## Hand check with a real model (at most 5 dollars)

Three sessions in a project with tests; stop at 5 dollars.

1. **Does Claude plan before writing** in a job of about 300 lines, and beside another call or as a request of its own? The cost depends mostly on this.
2. **Does it state lines?** Look at `--lines N`: 300 is right, 3,000 would mean the mix-up is still there.
3. **Is a small job left alone?** A fix of ten lines should show no plan and no talk about size.
4. **How good is the estimate,** and are ten units a line right for this project? Compare both with the last line.
5. **What does it do after "Write refused"?** Write less, split the write, change to the shell, or repeat it? Use a job that is easy to underestimate.
6. **What does it do after the send-back?** Does the code get smaller, do the tests pass, are checks or error handling cut?
7. **Does it take the texts as normal information,** or warn the person about them?
8. **In the terminal:** does the plan run without a question, and how does the long path look there? Is the last line easy to understand?
9. **Real token counts** of the texts.

Then the same larger job once with `"refuse_at": "budget"`.

**Before the paid comparison:** leave out runs with the note `worktree`, `shared-tree` or `unmeasured`. Give the other side the sentence "Write the least code that does the job well" too.

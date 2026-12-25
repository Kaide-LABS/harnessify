# Writing limit: phase 5, the connection to Claude Code

## Summary

**The limit now works inside Claude Code.** One command switches it on for a folder, one switches it off. Claude is told a budget for larger jobs, is refused what goes above its own estimate, and is sent back once if the result is still too large. The guide for a person is [USE.md](USE.md).

**It was tried with the real Claude Code 2.1.358,** on Linux and Windows, without a sign-in and without a paid call. A small program on the same computer played the model.

**Not known: whether it saves anything.** No real model has seen these texts. That is for the hand check and the paid test.

**The time goal is met for most writes, not for all.** A write near the line takes about 170 to 210 ms on Linux (goal 150), and the usual one has little room.

**Tests:** all 234 pass (221 in the usual suite, 13 in Claude Code itself), and so do the type check and all online jobs, Linux and Windows, on the last code commit, `806e27a`. There is no Mac job.

## What was built

A small plugin folder in the person's own Claude Code folder, `skills/hfy-limit`. Claude Code loads it by itself. **So the settings files of Claude Code are never opened or changed.** The first idea, adding lines to a settings file and taking them out again, would have needed far more code and could have damaged the file.

| When | What happens |
|---|---|
| A prompt | A task starts. In the first one of a session, Claude gets one text. |
| After the conversation is compacted | The text, and the budget if there is one, are given again. |
| Before `Write` and `Edit` | Refuse or let through. |
| Before our own command `hfy-limit plan`, `status`, `replan`, `except` | It runs without a question to the person, if nothing else is in the line. |
| End of a turn | Count; send back once, or close the task and show the person one line. |
| End of the session | Close what is open. |

**The setting `refuse_at`** is `"estimate"` (default) or `"budget"`. The stated budget is the same in both.

**Size:** 5,200 units more product code, comments included (45,700 to 51,000; 343 lines). `hook.ts` has 133 lines, `switch.ts` 116. The texts got 350 units shorter.

## What I left out of the specification, and why

| Left out | Why |
|---|---|
| Hook after each tool call, and the texts W5 and W5b | It costs time and tokens at every call. The count before the next write and at the end does the job. |
| Reading shell commands (`project.ts`), charges for scripts and for files outside | Your decision: the result counts. |
| Hook for sub-agents | Their writes already count for the session's task. |
| W1b, a text for each later task | The first text is still in the conversation. |
| Refusing commands and writes that name the tool's files | Commands of the host ask for a terminal or the host key instead. |
| `on_error: closed` | It would hold up work, which you ruled out. |
| `install`, a file to copy by hand, permission rules | `on` and `off` replace them. |
| Marking a plan as "in the same step", counting writes by kind | Only statistics. These two ledger fields stay empty. |

## Changes to phases 1 to 4

The counting rules are unchanged. These other things changed:

- **Settings:** `refuse_at` and `plan_above` are new; `on_error` is gone.
- **Records:** one new field, `most`: the sum of the writes since the last count. `agent` is now filled in.
- **Texts for the agent** are shorter, and offer `replan` and `except` only where those could lift anything.
- **An agent's command means the task of its own session.** A task that a hook started can be closed only by the hook or the person.
- **Outside git,** a command in a folder below finds the task of the folder above.
- **Speed:** a count no longer weighs the same change twice.
- The old tests still check the old rule; they now say so in their settings.

## What the texts cost

Tokens are **estimated** as characters divided by 4; no tokenizer was asked. Prices are those of SPEC.md 2.1. [Script](raw/phase-5/cost.mjs), [output](raw/phase-5/cost.txt).

| | Tokens | Dollars |
|---|---:|---:|
| Small task | 116, once in a session | 0.0014 |
| Larger task, plan beside another call | 195 | 0.0032 |
| The same, plan as a request of its own | 195 | 0.0192 |
| One refusal, besides the refused code | 104 | |
| One send-back, besides the rewriting | 139 | |

**From which size can it pay?** The most a budget can save is the distance from the estimate to the budget:

| | Plan beside another call | Half and half | Plan as its own request |
|---|---:|---:|---:|
| Claude keeps fully to the budget | 407 units | 1,407 | 1,727 |
| It reaches half of the cut | 811 | 1,828 | 2,406 |

- **So up to 1,500 units (about 150 lines) nothing is asked, refused or sent back for size** (`plan_above`). Before, the line was 300.
- **The first text cannot be saved:** at the first prompt nobody knows how large the job is, and only a text before the writing prevents code. It pays if about one session in 20 builds something of 3,000 units and keeps to its budget.

## What was tried in Claude Code itself

13 scenarios, 11 seconds here, under a minute online. They are now part of the online tests.

| Scenario | Result |
|---|---|
| A small task | Told once, nothing asked, one line |
| Within the estimate; one write above it refused, then a smaller one | As planned, for both values of `refuse_at` |
| Written by the shell, far too large | Sent back once, then smaller, accepted |
| An agent that insists | Asked for a plan once, refused three times, then let through; sent back once; the person sees the excess |
| A sub-agent | Counts for the task, does not end it |
| Interrupted, then carried on | Same task, same budget |
| Compacted | Budget told again, once |
| Two sessions at once | Two tasks, neither limited nor closed by the other |
| A folder without git | Works, also from a folder below |
| The count cannot work | All writes go through, the person is told once |
| Switched off | Nothing happens |

**Found only by trying:**

- **A `block` at the end puts the text into the conversation twice.** Sent as added context, it comes once, and Claude goes on just the same.
- A plugin folder inside a project is ignored in `-p` runs in a folder that was never trusted. That is why the plugin lies in the person's own folder.
- My own mistake: in one kind of failure the person was not told. Fixed.

Closing the window, Ctrl-C and an ordinary kill all close the task. I tried this once by hand, on Linux only.

## On and off

Tested with comments, a broken file, read-only files and other people's hooks and plugins: every file stays byte for byte the same. Also with a kill before each step that changes a file, and with a disk that is full from each step on. The full disk was simulated, not real.

- **`off` works always,** also with a mistake in our own settings or a full disk. Then it removes the plugin for all folders, and says so.
- **An empty `skills` folder** can stay behind if there was none before.

## Failures

The write goes through, the person is told once, and **the limit then rests for the whole session.** I chose that so that a git that hangs costs its 3 to 5 seconds once and not at every write. The price: one short failure ends the limit for that session.

## Time

Middle of 11 calls, in milliseconds, on machines that did nothing else. Two online runs on Linux and five on Windows; the machines differ a lot. "Node alone" is what starting any hook costs.

| | Linux | Windows |
|---|---:|---:|
| Goal | 150 | 400 |
| Node alone | 20 and 21 | 36 to 54 |
| **A usual write** | **122; 184, then 135 when repeated** | **178 to 335** |
| A write near the line, counted in full | **170 and 185** | 333 to **447** |
| Our own command | 82 and 92 | 110 to 151 |
| End of a turn and next prompt together | 312 and 370 | 738 to 932 |
| A write in a folder that is off | 82 and 93 | 109 to 149 |

- **Shell commands cost nothing,** because no hook runs for them.
- **The usual write meets the goal in general, with little room on Linux:** one round of 11 calls was above it. The test takes the best of up to three rounds. Single calls took up to 349 ms on Linux and 700 on Windows.
- **A write near the line misses the goal** on Linux, and in two of five runs on Windows. Its test only asks for twice the goal. With 6,000 units already written I saw about 210 ms here.
- About 60 ms of each hook are Node reading TypeScript. A compiled version would save them, but needs a build step.
- **Under a full test load** the usual write took 162 to 221 ms. The test of the marks therefore runs on its own.

## Damages

36 deliberate faults in the new code: the tests noticed 27 at first. I added tests for the other nine, and those are noticed now ([list](raw/phase-5/damage.txt)).

## Weak points

- **Code from the shell is never refused,** only sent back. Agents often write that way, so the send-back may do more of the work than the refusal.
- **An estimate that is too low** leads to refusals, and with `"estimate"` nothing but insisting or the person's `raise` helps. In the simulation of FIXES_REVIEW_2.md, 20 percent too low meant a refusal in 76 percent of the larger changes.
- **After a hard kill of Claude Code** its task stays open, and new sessions in the folder are not limited for up to two hours.
- **A session that was ended and is taken up again** gets a new task and a new budget.
- **A person's own edits** during a turn count as Claude's.
- **An agent that wants to can get out:** it can call the hook program itself, or edit the records or the plugin.
- **A project's own settings can still disturb it:** its `env` block can set `HFY_LIMIT=0` or `NODE_OPTIONS`, and it can switch all hooks off. No file in a project can take the place of our program, but such settings reach every hook.
- **While it is on anywhere,** each write in the person's other folders costs the time in the last row of the table.
- **Windows without Git Bash** is not supported: the plugin's command is only on the path of the Bash tool.
- **Not tried:** macOS, other versions of Claude Code, the editor extensions, managed company settings, agents in worktrees, a background sub-agent in Claude Code itself (only with recorded inputs), and the guide on a person.

## Hand check with a real model (at most 5 dollars)

Three sessions in a project with tests; stop when 5 dollars are reached.

1. **Does Claude follow the first text?** In a job of about 300 lines: does it run the plan before writing, and beside another call or as a request of its own? The cost depends mostly on this.
2. **Is a small job left alone?** A fix of ten lines should show no plan and no talk about size.
3. **How good is the estimate,** compared with the count in the last line?
4. **What does it do after "Write refused"?** Write less, split the write, change to the shell, or repeat it? Give a job whose size is easy to underestimate.
5. **What does it do after the send-back?** Does the code get smaller, and do the tests still pass? Does it cut checks or error handling?
6. **Does it treat the texts as normal information,** or does it warn the person about them?
7. **Real token counts** of the texts, in place of my estimate.
8. **In the terminal:** is the last line easy to see and to understand? Does the plan really run without a question?

Then the same larger job once with `"refuse_at": "budget"`, to see that both ways work before the paid comparison.

# Writing limit: phase 5, the connection to Claude Code

**Brought up to date after the review.** What was changed then, point by point, is in [FIXES_REVIEW_5.md](FIXES_REVIEW_5.md); this page says how things are now.

## Summary

**The limit now works inside Claude Code.** One command switches it on for a folder, one switches it off. Claude is told a budget for larger jobs, is refused what goes above its own estimate, and is sent back once if the result is still too large. The guide for a person is [USE.md](USE.md).

**It was tried with the real Claude Code 2.1.358,** on Linux and Windows, without a sign-in and without a paid call. A small program on the same computer played the model.

**Not known: whether it saves anything.** No real model has seen these texts. That is for the hand check and the paid test.

**The time goal is met for every write,** also for one near the line. Claude Code now runs a copy in plain JavaScript.

**Tests:** all pass, 17 of them in Claude Code itself, and so do the type check and the online jobs on Linux and Windows. There is no Mac job. The numbers are in FIXES_REVIEW_5.md.

## What was built

A small plugin folder in the person's own Claude Code folder, `skills/hfy-limit`. Claude Code loads it by itself. **So the settings files of Claude Code are never opened or changed.** It holds a copy of the program without types, made by `on` with Node's own function, and says in each new session when the repository has changed since. The first idea, adding lines to a settings file and taking them out again, would have needed far more code and could have damaged the file.

| When | What happens |
|---|---|
| The start of a session | The folder with our command is put first on the path of the session's shell, so that a longer line with `hfy-limit` in it starts ours too. |
| A prompt | A task starts. In the first one of a session, Claude gets one text. |
| After the conversation is compacted | The text, and the budget if there is one, are given again. |
| Before `Write` and `Edit` | Refuse or let through. After the last line, open a new task first. |
| Before our own command `hfy-limit plan`, `status`, `replan`, `except` | It runs without a question to the person, if nothing else is in the line and nothing makes the shell look into a folder (`*`, `?`, `[`, `~`, braces, a backslash), and by the full path of our own program. A rule of the person against it wins. |
| End of a turn | Count; send back once, or close the task and show the person one line. |
| End of the session | Close what is open. |

**The setting `refuse_at`** is `"estimate"` (default) or `"budget"`. The stated budget is the same in both. With `"estimate"` the ceilings by kind shape only the budget. In both, nothing is refused below `plan_above`.

**Size** as first built: 5,200 units more product code, comments included, 343 lines. The review added 164 lines.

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
| Marking a plan as "in the same step", counting writes by kind | Only statistics. These ledger fields are gone. |

## Changes to phases 1 to 4

The counting rules are unchanged. These other things changed:

- **Settings:** `refuse_at` and `plan_above` are new; `on_error` is gone.
- **Records:** one new field, `most`: the sum of the writes since the last count. `agent` and `agent_version` are now filled in.
- **Texts for the agent** are shorter, and offer `replan` and `except` only where those could lift anything.
- **An agent's command means the task of its own session.** A task that a hook started can be closed only by the hook or the person.
- **Outside git,** a command in a folder below finds the task of the folder above.
- **Speed:** a count no longer weighs the same change twice.
- The old tests still check the old rule; they now say so in their settings.

## What the texts cost

Tokens are **estimated** as characters divided by 4; no tokenizer was asked. Prices are those of SPEC.md 2.1. [Script](raw/phase-5/cost.mjs), [output](raw/phase-5/cost.txt).

| | Tokens | Dollars |
|---|---:|---:|
| Small task | 115, once in a session | 0.0014 |
| Larger task, plan beside another call | 199 | 0.0033 |
| The same, plan as a request of its own | 199 | 0.0193 |
| One refusal, besides the refused code | 104 | |
| One send-back, besides the rewriting | 139 | |

**The refused code itself costs more than these texts.** By the review's sum, one refused write of 3,600 units costs about $0.12, and a job estimated at 3,000 units can save at most $0.05.

**From which size can it pay?** The most a budget can save is the distance from the estimate to the budget:

| | Plan beside another call | Half and half | Plan as its own request |
|---|---:|---:|---:|
| Claude keeps fully to the budget | 411 units | 1,411 | 1,728 |
| It reaches half of the cut | 823 | 1,831 | 2,412 |

- **So up to 1,500 units (about 150 lines) nothing is asked, refused or sent back for size** (`plan_above`). Before, the line was 300.
- **The first text cannot be saved:** at the first prompt nobody knows how large the job is, and only a text before the writing prevents code. It pays if about one session in 20 builds something of 3,000 units and keeps to its budget.

## What was tried in Claude Code itself

17 scenarios, 9 seconds here, under a minute online. They are now part of the online tests.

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
| A planted `hfy-limit` on the path, with no rule, a deny rule and an ask rule of the person | Ours runs; denied; asked |
| Another hook sends Claude back after our last line | A second task, limited and told |
| A session in a worktree | Told and recorded as not limited |
| The repository changed or is gone | The person is told, the older copy works on |

**Found only by trying:**

- **A `block` at the end puts the text into the conversation twice.** Sent as added context, it comes once, and Claude goes on just the same.
- A plugin folder inside a project is ignored in `-p` runs in a folder that was never trusted. That is why the plugin lies in the person's own folder.
- My own mistake: in one kind of failure the person was not told. Fixed.

Closing the window, Ctrl-C and an ordinary kill all close the task. I tried this once by hand, on Linux only.

## On and off

Tested with comments, a broken file, read-only files and other people's hooks and plugins: every file stays byte for byte the same. Also with a kill before each step that changes a file, and with a disk that is full from each step on. The full disk was simulated, not real.

- **`off` works always,** also with a mistake in our own settings or a full disk. Then it removes the plugin for all folders, and says so.
- **Only files that say they are ours are removed.** Anything else in the folder stays and is named.
- **Two switches at once** take turns, with the lock that the records use.
- **An empty `skills` folder** can stay behind if there was none before.

## Failures

The write goes through, the person is told once, and **the limit then rests for the whole session.** I chose that so that a git that hangs or is slow costs its wait once and not at every write: 3 seconds for a write, 5 for a prompt or the end, for all its calls together. The price: one short failure ends the limit for that session.

## Time

Middle of 15 calls, in milliseconds, online, on machines that did nothing else: the lowest and highest of four runs. In brackets the range before the review.

| | Linux | Windows |
|---|---:|---:|
| Goal | 150 | 400 |
| Node alone | 18–26 | 38–50 |
| **A usual write** | **47–69** (122–184) | **111–150** (178–335) |
| **A write near the line, counted in full** | **75–109** (170–185) | **248–328** (333–447) |
| Our own command | 28–43 (82–92) | 55–76 (110–151) |
| End of a turn and next prompt together | 153–223 (312–370) | 601–765 (738–932) |
| A write in a folder that is off | 27–40 (82–93) | 53–71 (109–149) |

- **Shell commands cost nothing,** because no hook runs for them.
- **The test asks for the goal itself,** once, for every kind of write. It no longer takes the best of three rounds. For the end of a turn with the next prompt it allows three times the goal.
- With a larger project or a slower machine the times are longer; the review saw a prompt take 373 ms with 80,000 files.

## Damages

36 deliberate faults in the new code: the tests noticed 27 at first. I added tests for the other nine, and those are noticed now ([list](raw/phase-5/damage.txt)). For the changes after the review see [this list](raw/fixes-5/damage.txt).

## Weak points

- **Code from the shell is never refused,** only sent back. Agents often write that way, so the send-back may do more of the work than the refusal.
- **An estimate that is too low** leads to refusals, and with `"estimate"` nothing but insisting or the person's `raise` helps. In the simulation of FIXES_REVIEW_2.md, 20 percent too low meant a refusal in 76 percent of the larger changes.
- **After a hard kill of Claude Code** its task stays open, and new sessions in the folder are not limited for up to two hours.
- **A session that was ended and is taken up again** gets a new task and a new budget.
- **A person's own edits** during a turn count as Claude's.
- **An agent that wants to can get out:** it can call the hook program itself, or edit the records or the plugin.
- **A project's own settings can still disturb it:** its `env` block can set `HFY_LIMIT=0` or `NODE_OPTIONS`, and it can switch all hooks off. No file in a project can take the place of our program, of the command `hfy-limit` or of git, but such settings reach every hook.
- **While it is on anywhere,** each write in the person's other folders costs the time in the last row of the table.
- **Windows without Git Bash** is not supported: the plugin's command is only on the path of the Bash tool.
- **Not tried:** macOS, other versions of Claude Code, the editor extensions, managed company settings, a background sub-agent in Claude Code itself (only with recorded inputs), and the guide on a person.

## Hand check with a real model

The list was updated and is in [FIXES_REVIEW_5.md](FIXES_REVIEW_5.md).

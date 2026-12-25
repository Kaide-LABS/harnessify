# Writing limit, phase 5: review of the connection to Claude Code

Reviewed: `feat/writing-limit-5`, code at `806e27a`, on top of `3c0ea62`. Tried with Claude Code 2.1.358 itself, in empty homes, with a listener on the same computer as the model. No paid call. Scripts and raw results: [raw/review-5/](raw/review-5/).

## Summary

**Not ready to merge yet. Three blockers are left, all with small fixes.** The plan itself is sound: no settings file of Claude Code is touched, nothing loops, and a failure lets the work go on.

1. **A project can have its own program run without a question.** Claude is told to run `hfy-limit`. If the project's own `node_modules/.bin` is on the path, a program of that name there is run instead, and our connection answers "allowed" for the person.
2. **`off` can delete a folder that is not ours,** if the person already has something of their own called `hfy-limit` among their skills.
3. **The person is told things that are not true,** in ordinary jobs: "within the budget" for 7,000 units where nothing was limited, and a finding "over-line" in a job that is within its line. The guide also promises that small jobs are never refused, and they can be.

I tried fixes for all three, about 20 changed lines together with some smaller points ([diff](raw/review-5/trial-fixes.diff)). They are a proposal and need tests.

**Does it save money? Still unknown.** One refused write can cost more than the budget can save in that job (part 4). Only the paid comparison can answer this.

## Blockers

**B1. A planted `hfy-limit` runs without a question. CONFIRMED** on Linux and Windows.

- **Cause:** Claude Code puts our folder at the *end* of the path. The hook looks only at the words of the command, not at which program they start.
- **When:** the project's `node_modules/.bin` is on the path. That is so when Claude Code is started by an npm script, and for people who set it up that way. Any installed package may bring a command of that name; I checked that npm links it even with install scripts switched off.
- BUILD_5.md says no file in a project can take the place of our program. That is true for the hook program and git, not for this command.
- **Fix:** the hook hands back the command with the full path of our program (`updatedInput`). Tried on both systems: the planted program no longer runs.

**B2. `off` deletes somebody else's folder. CONFIRMED.**

- With a person's own `skills/hfy-limit/SKILL.md`, `on` rightly refuses. `off` then removes the whole folder and says "Nothing of it is left".
- It is rare, but it is a lost file, and `off` is what one types after `on` has failed.
- **Fix:** `off` makes the same check as `on`. If there is something else in the folder it should say so; my trial leaves the folder alone but still prints the old sentence.

**B3. Untrue statements in ordinary use. CONFIRMED.**

| The person reads | The truth | Fix |
|---|---|---|
| `1,000 units (no plan needed up to 1,500): within the budget. … Findings: over-line` | Nothing is over a line. It comes for every job without a plan between 684 and 1,500 units: an old line of 683 is still used | One line in `weighing()` |
| `7,000 units of code (no plan needed up to 1,500): within the budget` | There was no budget: a second session was open | Say "Nothing was limited" |
| USE.md: small jobs, up to about 150 lines, "are only counted" | A job planned at 500 units is refused above **525**. Without a plan it would be free up to 1,500. So the honest agent is worse off | Refuse line never below `plan_above` |
| USE.md, README: refused is what is above Claude's own estimate | A feature is refused above 6,000 whatever the estimate, a fix above 1,500. Planned 9,000: refused at 8,500 | Raise the ceilings in this mode, or say it in the guide |

## Should be fixed

| | Finding | Smallest fix |
|---|---|---|
| **S1** CONFIRMED | **A slow git holds up every write.** At 1 s for each git call, a write near the line waits 6 s. At 2.5 s it waits 10 s, *each time*, and the end of a turn up to 23 s. The rest after a failure does not start, because Claude Code stops our program before it can note anything. A git that hangs fully is handled well (5 s, once) | One deadline for all git calls of a hook. Tried: 5 s once, then rest |
| **S2** CONFIRMED (Linux) | **The command that needs no question reaches other folders.** `hfy-limit plan --units 300 --repo /other --task theirs` planned another folder's task. `status --repo` reads its sizes. On Windows a path with backslashes does bring a question. A path like `//server/share` would not, and might contact that server (SUSPECTED) | Refuse `--repo` and `--task` inside a session. Tried |
| **S3** CONFIRMED | **Code written after our last line is not seen.** If a stop hook of someone else sends Claude back, ours has already closed the task. I had 6,000 more units written: not limited, not counted, and the person had read "1,000 units" | Open a new task when a write comes after closing, or name it in the guide |
| **S4** CONFIRMED | **Interrupted, then a different job:** the new job inherits the old plan and is refused by it | Say it in the guide; or start anew if the prompt comes long after |
| **S5** CONFIRMED | **The speed goal is not kept on Linux online.** The branch's own test failed on its last commit (172, 168, 165 ms; goal 150) and again on mine. So the online job is red by chance | See part 7 |
| **S6** CONFIRMED | **If our program itself hangs,** a prompt waits 30 s, a write 10 s, the end of a turn 30 s, every time | Lower 30 to about 10 once S1 is done |
| **S7** CONFIRMED | **After `off` for the last folder, sessions still open** show a failed hook with the advice "run /plugin to reinstall". The limit has really ended | One sentence in the reply of `off`: start open sessions anew |
| **S8** SUSPECTED | **Two switches at the same moment** could lose one: the settings are read and written without a lock. It did not happen in 60 tries | Use the lock that is there |

## 1. On and off

- **Good:** no other file changed, also with `skills` as a link into another repository, and with a folder reached by a link. `off` really ends the limit in running sessions, also when the settings cannot be written (simulated).
- **`on`** does nothing for sessions already open, as the guide says.

## 2. When something fails

In every case but the last the writes went through. The first two rows and the last were made by damaging a copy.

| What | What the person sees |
|---|---|
| Repository moved, or our program crashes | In the terminal "hook failed" for each hook. In `-p` runs nothing |
| Node gone | In a `-p` run once: "gave no usable answer, so it didn't check this action" |
| Records damaged, or git hangs | Our own line, once |
| Killed hard | The next session is not limited, and says why |
| Our program would end with code 2 | **The prompt is blocked.** I found no way for this to happen today; a test should keep it so |

The guide says one always sees "the size count did not run". That is not so in the first two rows.

## 3. Tasks and sessions

- **As planned:** resume, fork, `/clear`, a prompt during a turn, a sub-agent in the background, and fifty questions in a row (one text, no lines).
- **No endless loop.** With another hook that always sends back, ours came once; Claude Code ended the rest by itself.
- **Worktrees:** an agent or a session in a worktree is not limited at all, and nobody is told. This matters for the comparison.
- **Plan mode:** our own command did not run without a question there.
- **Sub-agents** do not get the first text. They first meet the limit as a refusal, which explains itself.
- **Records do not slow things down much:** a prompt took 138 ms with 1 record and 246 with 3,000. With 80,000 files in the project it took 373 ms.

## 4. Texts and cost

- **The figures are right as estimates.** The first text adds 508 characters to the first request, about 127 tokens with its heading, against 116 stated. No tool and no skill is added.
- **What the table leaves out is the refused code.** At the prices of SPEC.md, a job estimated at 3,000 units can save at most $0.05. If one write of 3,600 units is refused, it costs about $0.12.
- **The first text invites a costly mistake.** It speaks of lines, then asks for N. An agent that states 300 lines as `--units 300` gets a budget of 300 and is refused above 450. In my run a 3,000 unit job was refused three times and sent back.
- **No text gives a reason to leave out tests or checks.**
- **Taken for an injection?** SUSPECTED: it is an unknown command in a text that does not say who put it there. Claude also sees refusals under the heading "hook error". Only a real model can tell.

Better words for the first text:

> The person you work for measures the code each request adds, with hfy-limit. If a request needs more than about 150 lines of non-test code, run `hfy-limit plan --units N --kind K` before writing, beside other tool calls. N is your estimate, about 10 units a line; K is fix, feature, refactor or new. The reply states the budget. Error handling, input checks, security, accessibility and tests are never to be cut for size. Write the least code that does the job well.

**Is 1,500 the right line?** It fits the stated costs: the plan pays from 407 to 1,727 units if the budget is fully kept. With refusals counted, 2,000 to 3,000 would be safer. I would keep 1,500 until the hand check.

**How much of an ordinary week sees more than the first text?** I could not measure a developer's week. Two hints:
- **Ten public projects** (last review): 77 of 900 commits were above 300 units, so at most 9 percent could pass 1,500.
- **This repository,** written in large steps with agents: 21 of 62 commits (34 percent).

My guess is one job in ten or fewer for most people.

## 5. Refusals

- **Right:** `Write`, `Edit`, `replace_all`, new files made by `Edit`, moved files, and files outside. Nothing was refused below the number Claude had been told.
- **Notebooks** are neither refused nor counted. The guide should say so.

## 6. Safety

- **The command line rule itself holds.** 23,111 random lines that it lets through started nothing else in bash. Its weakness is B1 and S2. A deny rule of the person wins over ours.
- **Records:** only the owner can read them. A copy of an uncommitted file with a secret was there during the task and gone after it. Which secret files are copied was a point of the last review.

## 7. Time

Middle of 11 calls in ms, on quiet machines:

| | Linux online | Windows online (two machines) | Plain JavaScript: Linux | Plain JavaScript: Windows |
|---|---:|---:|---:|---:|
| Usual write | 137 | 179, 231 | **58** | 112, 140 |
| Write near the line | 188 | 346, 474 | 108 | 265, 346 |
| Write in a folder that is off | 89 | 112, 141 | 33 | 55, 65 |
| Prompt | 161 | 322, 423 | 83 | 262, 330 |
| End of a turn | 176 | 411, 536 | 95 | 349, 443 |

- **The simplest way to the goal is plain JavaScript, not a compiled program.** Node can take the types out itself. `on` could write these files when it is called: roughly ten lines, no build tool.
- **The price:** after an update of the repository, `on` must be typed again. One joined file, or Node's own cache, adds almost nothing more.
- **Against the goal (150 on Linux, 400 on Windows):** a write near the line misses it on Linux and on the slower Windows machine. The usual write on Linux kept it in this run and missed it in the two of S5. With plain JavaScript every write keeps it.

## 8. What could go

- **`replan` and `except`** can lift nothing in the usual mode. They matter only for `"refuse_at": "budget"`. Together they are about 1,500 units. If the comparison picks the estimate, drop them and the second mode.
- **`after_refusals: "ask"`** with its text, and the fields that stay empty: `shown`, `writes`, `agent_version`, `chained`.
- `hook.ts` and `switch.ts` are short and clear; I would leave them.

## 9. Tests

- **233 of 234 tests pass here,** the 13 in Claude Code among them, and so does the type check. One search test passes only in a folder that other users can read, as in the last review. The one left is the speed test: I left it to the online machine, where it failed (S5). That job stops there, so the full suite did not run online on Linux for my branch. All other online jobs pass.
- **40 new small damages: 17 noticed, 23 not** ([list](raw/review-5/results/damage.txt)). BUILD_5.md found 36 of 36 after adding tests; mine are different ones. These deserve a test:
  - `Edit` has no hook at all;
  - `replace_all` is weighed as one replacement;
  - a failing hook blocks, or has no time limit;
  - `enabled` for all folders is forgotten by `off`;
  - a quote in a path breaks the command;
  - a prompt whose count fails is not reported.
- **With my trial fixes,** three tests fail. One holds the old wording, two the old line. The other tests of the limit pass.

## 10. Ready for real models?

**Hand check: yes, once B1 to B3 are fixed.** Watch above all whether N is stated in units or in lines, and what Claude does after a refusal.

**Paid comparison: after the hand check.** These would make it unfair:

- **The sentence "Write the least code…"** is in our text. The other side needs it too, or one measures the sentence.
- **Runs that were not limited:** two sessions in one folder, a session in a worktree, or a failed hook. Look at each record and drop runs marked `shared-tree` or `unmeasured`, or with an entry in `errors.log`. Use a new folder and a new state folder each time, and check that the first text was there.
- **Jobs that are too small** show only the cost of the first text. Jobs above 6,000 units, or fixes above 1,500, test the ceiling and not the estimate.
- **Cost must include** refused writes, the extra turn of the send-back and sub-agents. Quality must be checked by hidden tests.
- **Note the version of Claude Code by hand;** the record leaves it empty.

## Not checked

- Real models, real token counts, macOS, the editor extensions, managed company settings, other versions.
- A disk that is really full, and an old Node.
- An update of the repository during a session. I only moved it away.
- Hostile projects on Windows beyond B1 and S2. On Windows the fixes ran in Claude Code, but not through the test suite.
- The slow git was made with a small program that waits; I did not find a real repository that slow.

## Must change before merging

1. **B1:** run our own program by its full path.
2. **B2:** `off` leaves a folder that is not ours.
3. **B3:** the two lines and the two promises in the guide.

I would do S1 and S2 in the same round; each is a few lines and tried. Each fix needs a test.

MERGE VERDICT: NO

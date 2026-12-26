# Harnessify: the writing limit (finished spec)

Written 2026-12-25. Nothing in this document is built yet, and no paid session was run to write it. It replaces the brief in `runs/ebf5623c-afac-4db5-bbe6-a36bf87f7308/spec/PHASE_1_SPEC.md` and the design in `EARLIER_SPEC.md`. Where it differs from either, section 17 says what changed and why.

**Changed after the second review** ([FIXES_REVIEW_2.md](FIXES_REVIEW_2.md)). Rows 3 and 7 of the table in 5.2 are corrected in place. These parts are no longer built, and what the text below says of them does not hold:

- the charge `blobs` and the finding `blob` (5.4, 8.4; row 11 of section 7);
- reference runs, `reference_rate`, `calibrate`, W2r and W8 (parts 3 and 4 of 4.7, 4.9, 9.1 to 9.3, phase 8). The setting `factor` stays; a person can set it by hand;
- the file `.hfy-limit.json` in the repository, the command `trust` and the finding `settings-changed` (8.4, 9.1, 9.2). The same lists can stand in the person's own settings, under `repos`.

These rules differ from the text: `raise NotImplementedError` is asked about once and is no stub (8.2); code that a merge or rebase brings in from commits that were there at the start is not counted, and code from a server's commits is named and not held against the task (5.7, 9.6); `close` closes a task also when the count fails, with the reason (9.6); a large folder of packages is left out and named (5.6).

**Changed after the first hand check** ([RATE_FIX.md](RATE_FIX.md)). A line is no longer 10 units everywhere: the number is taken from the project's product files when a task starts, and the sizes that stand for lines follow it. Above the line a write is no longer always refused: a little over passes, more over passes with the request to cut by Edit, far over is refused. **Changed again after its review** ([STOP_FIX.md](STOP_FIX.md)): a file sent again is refused again; only refusals use up refusals, and small writes have a number of their own; the language of the rate is the one with the most lines, and a later task of a session takes no higher rate. Step 5 of 9.5, W2, W3 and W4 differ accordingly; `text.ts` holds the texts. W3 also says to cut the original first when code is moved or split.

**Changed by phase 5** ([BUILD_5.md](BUILD_5.md)). Where the text below says otherwise, this holds:

- The setting `refuse_at` chooses where a write is refused: `"budget"` (4.2 as written) or `"estimate"`, the default: refuse line = the larger of the line of 4.2 and the estimate, also where the estimate lies above the ceiling of its kind. Cap and budget are the same in both. In both the refuse line is never below `plan_above`.
- The setting `plan_above` (1,500) replaces 300 as the size up to which no plan is asked for (4.4), and no less than it is assumed when no plan comes. `min_units` stays the least budget.
- The connector (9.5) is a plugin in the person's own `skills` folder of Claude Code, put there by `hfy-limit on` and taken away by `hfy-limit off`; `install` is not built. It has no hook after a tool call and none for sub-agents, reads no shell commands, and refuses only writes of the tools `Write` and `Edit`. A task ends with the turn that finished it; a write after that opens a new one. What runs is a copy without types, made by `on`.
- The messages for the agent (9.3) are shorter; `text.ts` holds them. W1b, W5 and W5b are gone, and so is the setting `on_error`: a failure never holds up a write (9.6). An estimate is asked for in lines (`--lines N`, ten units each); `--units N` stays.
- The fields `shown`, `writes` and `plan_chained` of 9.4 are gone: nothing filled them. A session in a worktree leaves a ledger line with `verdict` null and the note `worktree`.

**Labels used throughout.** A number that was not measured is marked **(guess)** or **(estimate)**. A pass mark is marked **(pass mark, fixed in advance)**. Measured figures name their source. Every sum in this document is printed by a script in `docs/writing-limit/raw/` and can be rerun; no script calls a model.

| Script | Prints | Recorded output |
|---|---|---|
| `raw/calc.mjs` | Prices per token, the budget rule worked through, savings, the feature's own costs, test prices | `raw/calc.txt` |
| `raw/odds.mjs` | Chances that the first test passes or fails, by what is true | `raw/odds.txt` |
| `raw/units2.mjs` | The counting rule (reference version) and its worked examples | `raw/units2.txt` |
| `raw/rule.mjs` | The budget rule of section 4.2, used by `calc.mjs` and `check.mjs` | |
| `raw/check.mjs` | Compares the figures quoted in this document with what the scripts print; exits 1 on any difference | |
| | The exact results of the network checks | `raw/network.txt` |

---

## 0. The decisions, in one table

| Question | Decision |
|---|---|
| Who estimates? | The agent, in units of non-test code, with a kind. Plain code turns the estimate into a budget. |
| What is the budget? | Half of the estimate for larger work, three quarters for smaller work, by one formula that never pays for stating a smaller or a larger number (4.2). The kind does not change the formula. |
| When does it act? | It is **told before writing** (this is the only step that saves money). A write that would take the count above the refuse line is **refused** (at most 3 times per task). At the end the files are compared with how they were at the start; work far over is **sent back once**. |
| What is counted? | Units of added non-test code, by a fixed public rule. Comments are free up to 15 percent of the code they sit in and counted above that. |
| What is never done? | No model counts or judges. No file is cut off halfway. No work is thrown away. No run fails for size. |
| How honest is the estimate kept? | One task in ten (one in five at first) runs with no limit. What agents write then, against what they estimated, scales later budgets. A padded estimate shrinks its own future budgets. A single padded estimate cannot be proven; ceilings per kind bound it. |
| What is the one number? | **R**: units of non-test, non-comment code in the limit arm divided by the same in the rival arm, geometric mean over tasks. |
| What must the first test show? | The limit combined with the better free rival writes at least 10 percent less than that rival alone (R ≤ 0.90), hidden checks no more than 5 points worse, and at most 7 of 36 limited sessions meet a refusal. |
| What does it save? | In the session that builds a feature: 0.8 to 1.2 percent of cost at a 10 percent cut, 1.1 to 1.8 percent at 15 percent, 2.6 to 4.1 percent if every task ends at the refuse line **(estimates, section 2)**. On mixed work about half a percent. |
| What is the first useful piece? | The counter and `hfy-limit measure`: free to build and to run, usable alone (section 14, phase 1). |

---

## 1. Evidence base

**Measured (EVIDENCE.md, 2026-12-24).** Eight real Claude Code sessions, one repository, one run each, claude-opus-5-5. List prices per million tokens: output $20, cache write $8 (one-hour setting), cache read $0.20. Total $5.54.

| Share of session cost | Value |
|---|---:|
| Code written by the agent, pooled over all eight sessions | 6.3 percent |
| The same, on t5 (an option, a report section and tests) | 23.5 percent |
| The same, on t6 (a command extended, with tests) | 15.0 percent |
| Reading code, pooled | 35.0 percent |

The written-code share includes tests, throw-away scripts and the text of edits. The agents wrote files mostly through shell commands, not through the edit and write tools. An older figure of 55 percent for reading is corrected by EVIDENCE.md to 35.0 and is not used anywhere below.

**Checked for this document.** The prices above are today's list prices for Claude Opus 5.6 and 5.5 on the pricing page (opened 2026-12-24); Claude Sonnet 5.6 and 5.5 cost exactly half on each of the three (output $10, one-hour cache write $4, cache read $0.10).

**What the evidence cannot support.** Stated once here, and binding on every later section:

1. Eight sessions on one repository with one run each were measured. No session with a size limit has been run.
2. How much of the written code was more than the task needed is not known. Neither is how sessions vary between runs, nor how other languages, agents and models behave.
3. No source that could be opened measures how well a coding agent estimates the size of code before writing it. The nearest evidence is about tokens, not code, and it says agents underestimate (section 15).
4. No source that could be opened measures an enforced code-size limit, or whether smaller code makes later sessions cheaper.
5. No research paper was read in full. Every paper site refused the connection (section 15.1). Paper figures in this document are marked "summary only" and support no design decision alone.
6. Large cuts in code size have been published, but by the makers of the tools that produced them, from written rules and not from an enforced limit, and with tasks they chose (section 15.3).
7. The hook behaviour of Claude Code is read from its documentation, not run. Kiro's and Cursor's own pages could not be opened.

---

## 2. What it can save, and what it costs

All figures in this section are printed by `raw/calc.mjs`.

### 2.1 What a token costs

- One written token costs **$32 per million**: output $20, plus $8 to write it into the cache, plus 20 later requests that read it back at $0.20 **(the 20 is a guess)**.
- One token of message text that the feature adds to the conversation costs $12 per million (the same without the output price).
- One token read by a later session costs $13 per million (cache write $8 plus 25 cache reads, **a guess**).
- One extra request that re-reads a conversation of 80,000 tokens **(guess)** costs $0.016.
- One unit is taken as one provider token **(guess, range 0.8 to 1.2)**. Phase 7 measures it.

### 2.2 The saving in the session that writes

Saving = written-code share × fraction of that code the budget applies to × cut. The budget does not apply to tests, so the fraction is taken as one half **(guess)**; the row with fraction 1 is the ceiling if all written code were non-test code.

| Work | Share | Fraction limited | Cut 15% (mark M1, 12.6) | Cut 35% (every task ends at the refuse line) | Cut 50% (every task ends at the told budget) |
|---|---:|---:|---:|---:|---:|
| Mixed (all eight sessions) | 6.3% | 0.5 | 0.47% | 1.10% | 1.57% |
| Mixed | 6.3% | 1 | 0.94% | 2.20% | 3.15% |
| t5 | 23.5% | 0.5 | 1.76% | 4.11% | 5.88% |
| t5 | 23.5% | 1 | 3.52% | 8.22% | 11.75% |
| t6 | 15.0% | 0.5 | 1.13% | 2.63% | 3.75% |
| t6 | 15.0% | 1 | 2.25% | 5.25% | 7.50% |

At the deciding mark of the first test, a cut of 10 percent on top of the better free rival (M4), the saving with half of the code limited is 0.75 percent on t6, 1.18 percent on t5 and 0.32 percent on mixed work.

**A direct saving of 5 percent** needs a cut of 21.3 percent on t5 and 33.3 percent on t6 if all written code is limited, and 42.6 and 66.7 percent if half of it is. On mixed work it needs 79.4 percent, or cannot be reached at all. So 5 percent is possible only on feature work, and only if the limit removes a third or more of what the free rivals leave. That is not shown.

One mismatch must be kept in mind. The shares were measured in sessions with no instruction. The test compares against a session that already has a free instruction. If the free instruction already removes code, the same cut saves fewer dollars than the table shows.

**Later sessions** read the code again. Saving there = reading share 35.0 × the share of what is read that is limited code × cut. With that share guessed at 0.2 it is 1.05, 2.45 or 3.50 percent for the three cuts; at 0.5 it is 2.63, 6.13 or 8.75 percent. This is a guess on a guess. Section 13 says how to measure it.

### 2.3 What the feature itself costs

| Step | What is paid | Cost (estimate) |
|---|---|---:|
| Telling (message W1) | 110 tokens of context | $0.0013 |
| The plan, in the same step as another command | 40 written tokens and a reply of 110 tokens | $0.0026 |
| The plan, as a request of its own | the same and one extra request | $0.0186 |
| One refused write of 1,000 units | the write is generated, stays in the conversation, one extra request, the message | $0.049 |
| One refused write of 3,000 units | the same | $0.113 |
| One refused write of 6,000 units | the same | $0.209 |
| One send-back with 3,000 units rewritten | 6 extra requests and the rewrite | $0.192 |

Three consequences shape the design.

**(a) The plan step decides whether small tasks can pay at all.** An obeyed budget repays the plan step and W1 only above a certain estimate:

| Cut actually achieved | Plan in the same step | Plan as its own request |
|---:|---:|---:|
| 15% | 817 units | 4,150 units |
| 25% | 490 units | 2,490 units |
| 35% | 350 units | 1,779 units |
| 50% | 245 units | 1,245 units |

So the plan must not cost a request. The design therefore (1) asks for no plan until a task has written 300 units, which leaves investigations and small fixes untouched, (2) tells the agent that the plan can be run in the same step as any other command, and (3) lets the hook read the plan out of a combined shell command (9.5). The share of plans that arrive in a combined step is recorded and has a pass mark (12.6).

**(b) A refusal costs more than an obeyed budget saves.** In the example of a task that would be 6,000 units with no limit and has a budget of 3,000: an obeyed budget saves $0.076 (plan as its own request) or $0.092 (plan in the same step). A task whose whole 6,000-unit write is refused and then rewritten at 3,000 loses $0.132 or $0.116. **The feature breaks even when 36.6 percent of tasks meet such a refusal (plan as its own request) or 44.3 percent (plan in the same step).** The earlier report gave about 38 percent; it left W1 out. A refusal of a smaller write costs less:

| Refused write | Cost of the refusal | Break-even share of tasks if the task then keeps to the budget | If it then writes its full size anyway |
|---:|---:|---:|---:|
| 1,000 units | $0.049 | never loses | 63.3% |
| 2,000 units | $0.081 | never loses | 51.9% |
| 3,000 units | $0.113 | 81.2% | 44.0% |
| 6,000 units | $0.209 | 44.0% | 30.1% |

The design therefore aims for few refusals: the refuse line sits 30 percent above the told budget, the first refusal message gives every number the agent needs to avoid a second, and the refusal rate is a pass mark at about half the break-even (**at most 7 of 36 limited sessions, 19.4 percent; pass mark, fixed in advance**, 12.6). At a refusal rate of 20 percent the example still nets $0.034 to $0.050 per task.

**(c) The worst case is dear.** One plan-first refusal of a 1,000-unit write, three refusals of 3,000 units each, and one send-back add $0.60 to a task whose best saving is $0.092. The rules bound this case (at most 1, 3 and 1); they do not make it cheap. The first test counts how often it happens.

**A send-back never saves in its own session.** The long version is already paid for and stays in the conversation. It repays only through later reads: 4.9 full reads by later sessions for a send-back that removes 3,000 units.

### 2.4 Can the target be reached?

- If agents keep to the told budget, a large task ends at 0.50 of its accepted estimate; if they use all the room, at 0.65 (the refuse line). **"50 percent" is therefore 50 percent told and 65 percent enforced.** This is deliberate, to keep refusals rare.
- Whether that is 10 or 15 percent below what the free rivals produce depends on something nobody has measured: how the agent's estimate relates to what it would write under the free instruction. If estimates are about right and the free instruction removes little, the limit cuts 35 to 50 percent and passes easily. If the free rule set already removes half (its maker reports 53 percent on its own tasks, section 15.3), the limit can only pass by cutting further from an already lean result.
- **Statement.** The arithmetic allows the target. The evidence does not show it will be reached. The first test is built to answer exactly this, and section 12.8 says what is changed for each way it can fall short.

---

## 3. How it works

One task, from start to end. "The hook" is plain code that the agent's host runs at fixed moments (9.5).

1. **Start.** When a task starts, the hook records how the files are now (the baseline, 5.5) and tells the agent that code size is measured and that a size plan is expected before more than a few lines of non-test code are written (message W1).
2. **Plan.** The agent runs `hfy-limit plan --units N --kind K`. Plain code turns N into a cap, a budget, a refuse line and an end line (section 4) and states them (W2). One task in ten (one in five at first) is a reference run: the plan is recorded and nothing is limited.
3. **Writing.** Before each write, the hook works out what the count would be after it. Up to 300 units no plan is needed. Above 300 with no plan, one write is refused with a request for the plan (W4). Above the refuse line the write is refused with the numbers and the ways on (W3), at most three times per task.
4. **Shell commands.** The hook reads the command text and counts code that is written out literally in it. After every command it compares the files with the baseline, so code written by any program is counted, whatever wrote it.
5. **Ways on.** After a refusal the agent can write less, remove code it added, state a larger estimate once with a reason (`replan`), or claim an exception (`except`). Plain code decides both claims by yes/no checks (4.5, 4.6). Neither can lift the limit above the first accepted estimate. Above that only the person or the host decides (`raise`).
6. **End.** When the agent says it is done, the hook compares the files with the baseline once more. If the count is above the end line, or a blocking finding exists (removed tests, lost guards, stubs), the work is sent back once (W6s). After that it is accepted as it stands, with notes. The person sees one line (W6).
7. **Record.** One line per task goes to the ledger: estimate, budget, count, refusals, findings. `hfy-limit calibrate` reads the ledger and proposes corrected settings; the person applies them.

---

## 4. The budget

### 4.1 Terms

| Term | Meaning |
|---|---|
| **Unit** | The counting unit (5.1). About one token. |
| **Counted** | Units of added non-test code the budget applies to, plus charges (5.4). |
| **Estimate** | The units the agent states. |
| **Kind** | `fix`, `feature`, `refactor` or `new`, as the agent states it. It selects the ceiling and nothing else. |
| **Cap** | The estimate as plain code accepts it. Also the most an exception can ever grant. |
| **First cap** | The cap from the first plan of the task. It never changes. |
| **Budget** | What the agent is told to stay within. |
| **Refuse line** | Above this a write is refused. |
| **End line** | Above this the finished work is sent back once. |
| **Calibration factor** | A number per repository that scales estimates, taken from reference runs (4.7). Starts at 1. |
| **Reference run** | A task with a plan and no limit, so that what agents write when free is known. |
| **Ledger** | One line per closed task. |

### 4.2 The rule

```
cap         = min( max( round(estimate × factor), 300 ), ceiling[kind] )
budget      = max( 300, round( max( 0.50 × cap, min( 0.75 × cap, 1125 ) ) ) )
refuse line = budget + max( 150, round( 0.30 × budget ) )
end line    = max( refuse line, min( cap, budget + 1500 + round( 0.20 × budget ) ) )
```

Every constant is a setting (9.2) and **a guess** until the first test and the ledger replace it. In words: the budget is three quarters of the cap up to a cap of 1,500, stays at 1,125 up to 2,250, and is half of the cap above that. Nothing under 300 is ever limited.

Worked (from `raw/calc.txt`):

| Stated estimate | Kind | Cap | Budget (told) | Refuse line | End line | Budget ÷ estimate | Refuse line ÷ estimate |
|---:|---|---:|---:|---:|---:|---:|---:|
| 100 | fix | 300 | 300 | 450 | 450 | 3.00 | 4.50 |
| 299 | fix | 300 | 300 | 450 | 450 | 1.00 | 1.51 |
| 600 | feature | 600 | 450 | 600 | 600 | 0.75 | 1.00 |
| 1,000 | feature | 1,000 | 750 | 975 | 1,000 | 0.75 | 0.97 |
| 1,499 | feature | 1,499 | 1,124 | 1,461 | 1,499 | 0.75 | 0.97 |
| 1,500 | feature | 1,500 | 1,125 | 1,463 | 1,500 | 0.75 | 0.98 |
| 2,000 | feature | 2,000 | 1,125 | 1,463 | 2,000 | 0.56 | 0.73 |
| 3,000 | feature | 3,000 | 1,500 | 1,950 | 3,000 | 0.50 | 0.65 |
| 6,000 | feature | 6,000 | 3,000 | 3,900 | 5,100 | 0.50 | 0.65 |
| 9,000 | feature | 6,000 | 3,000 | 3,900 | 5,100 | 0.33 | 0.43 |
| 5,000 | fix | 1,500 | 1,125 | 1,463 | 1,500 | 0.23 | 0.29 |
| 12,000 | new | 12,000 | 6,000 | 7,800 | 8,700 | 0.50 | 0.65 |

Three properties, each a requirement with a test (section 10):

- **No threshold to slip under.** Budget and refuse line never fall when the cap rises by one unit (checked by the script for every cap from 300 to 12,000). Stating 1,499 for a 1,500-unit task gains nothing. Stating 299 gives a refuse line of 450 units and nothing more.
- **No kind to hide in.** The formula is the same for every kind. Calling a feature a fix only lowers the ceiling: a 5,000-unit feature declared as a fix gets a refuse line of 1,463 units; declared honestly it gets 3,250.
- **Judging follows what is written, not what is declared.** Whatever was declared, the first write that takes the count above the refuse line is refused. A task declared as a 299-unit fix that then writes 5,000 units meets its first refusal at 451 units.

**Why the share varies with size.** The only published per-task figures that could be opened show large cuts on larger feature work and almost none on small work: in one maker's own test, seven tickets of 103 to 571 lines fell by 58 percent under its rules and five tickets of 21 to 44 lines by 9 percent (15.3). Small tasks have little to cut, and a tight budget there buys refusals.

### 4.3 Ceilings

A ceiling is the most an estimate of a kind is taken as. It bounds what padding can buy.

| Kind | Ceiling (units) | Where the value comes from |
|---|---:|---|
| `fix` | 1,500 | The 75th percentile of fix commits in the measured repository is 1,475 (`review/writing-limit/raw/history.txt`). |
| `feature` | 6,000 | Between the 75th percentile of feature commits in the two measured repositories (4,155 and 8,225). |
| `refactor` | 6,000 | The 75th percentile of refactor commits is 6,242. Moved code counts nothing, so a refactor needs less than it looks. |
| `new` | 12,000 | The largest reference solution of the six benchmark tasks is 8,988 units; one third more. Accepted only when the baseline holds fewer than 20 code files; otherwise the kind is taken as `feature`, with the note `kind-new-refused`. |

All four are **guesses from two repositories**. They are half of the earlier spec's values (3,000, 12,000, 12,000, 30,000). The reason: with a share of one half, a padded estimate at the old feature ceiling bought a budget of 6,000 units for any task, which is more than most features need in full. An estimate above the ceiling is taken as the ceiling, and W2 says so. Work that truly needs more goes through `raise` (4.8).

**How ceilings are corrected from data.** `calibrate` proposes, per kind, the 90th percentile of `counted` over the reference runs and the judged tasks of that kind that ended with no blocking finding. It needs at least 20 such tasks, and one step moves a ceiling by at most a quarter up or a fifth down. Until then the table stands.

### 4.4 When a plan is needed, and what happens without one

- Up to 300 counted units no plan is needed. Most fixes and all investigations never plan and never pay for the step.
- The first write that would take the count above 300 with no plan recorded is refused once with W4. The hook first waits up to 2 seconds for a plan that is being recorded by a parallel call.
- If the next write again arrives with no plan, plain code uses the default estimate of 700 units (the median commit in the measured repository; setting `default_estimate`), records the note `no-plan`, and goes on as if that had been planned.
- A second `plan` changes nothing and prints W2 again.

### 4.5 When the estimate was too low: `replan`

One `replan` per task. It is granted only if every check holds; each is a yes/no rule over recorded numbers:

| Check | Holds when |
|---|---|
| P1 | No replan was granted before in this task. |
| P2 | Counted so far is at least half of the current budget. (Work exists; the first number was not a throwaway.) |
| P3 | The new estimate is at most 1.5 times the first estimate and at most the ceiling of its kind. |
| P4 | No blocking finding and no golf finding exists (section 8). |
| P5 | The duplicate rule holds (4.6, X2). |

The new estimate goes through the rule of 4.2. Then each of budget and refuse line is bounded by the first cap, and is never lowered: `new value = max(old value, min(value from the rule, first cap))`. **A replan can therefore never lift the limit above the first accepted estimate** (or above the plain refuse line, for the small caps under 600 where that line already lies above the cap). The reason is given word for word to the person and judged by nobody. The kind may change in a replan; the note `kind-changed` records it.

A new prompt from the person in the same task does not grant another replan. If the person asks for more work, the person or the host raises the budget (4.8).

### 4.6 When the job cannot be done well in the budget: `except`

At most two claims per task. A claim is granted only if every check holds. Free text from the agent never grants one.

| Check | Holds when | Name when it fails |
|---|---|---|
| X1 | Counted so far is at most the first cap. | `over-estimate` |
| X2 | Among added code lines whose key (5.3) is at least 30 characters long: fewer than 20 exist, or at most a tenth of them are copies of another. | `duplicated-code` |
| X3 | No added line is a stub (finding `stubs`). | `stubs` |
| X4 | No test was removed or switched off and no guard line was lost (8.2). | that finding's id |
| X5 | No golf finding exists (8.3). | `golf` |
| X6 | Comment units are at most 25 percent of the added code units. | `comment-heavy` |
| X7 | At least one holds: (a) this task added test units of at least 0.3 times its counted units; (b) the share of added code lines that match the `errors`, `checks`, `security` or `accessibility` patterns (8.2) is at least the share in the old content of the files it changed. | `no-evidence` |

**Granted:** the refuse line and the end line become the first cap, exactly, with no slack (or stay where they are, for the small caps where the refuse line already lies above the first cap). **Refused:** the reply names each failed check; the agent may put those right and claim once more.

Examples. Granted: first cap 4,000, counted 2,500, 900 test units added, no findings. Refused: the same with one `TODO` line added (`stubs`). Refused: counted 4,200 (`over-estimate`). Refused: no tests added and the new code has fewer guard lines than the files around it (`no-evidence`).

X7 exists because "the job needs more" cannot be read by plain code. What can be read is whether the extra code came with tests or with the kind of lines a tight budget tempts an agent to drop.

### 4.7 Keeping the estimate honest

**What cannot be done.** Plain code cannot prove that one estimate is padded. It also cannot make the estimate itself: guessing a change's size from the repository's history was wrong by a factor of 3.2 at the median (`review/writing-limit/raw/history.txt`).

**What the research gave.** Nothing that could be opened studies padding by an agent that knows a cut is coming; the topic was searched again for this document (15.2). Two things that could be opened point the other way from padding: a study of eight models found that agents asked to predict their own token use **underestimate** it and predict it poorly (correlation at most 0.39), and Anthropic's guidance for Claude Opus 5.6 says replies come out longer than the model estimates. So the starting assumption is that raw estimates are noisy and, if anything, low, and that padding appears only once the agent has seen the rule.

**The design, four parts.**

1. **The request names no cut and no number.** W1 asks for an estimate and says the reply states the budget. It gives no typical size, because a number in the request pulls estimates toward it (summary only, 15.2).
2. **Both directions cost something.** A low estimate caps what an exception can grant (X1) and what a replan can reach (P3). A high estimate is cut by the ceiling today and by the calibration factor later.
3. **Reference runs.** A task is a reference run when its number in the repository (ledger lines plus one) is divisible by the reference rate: 5 until the repository has 8 reference runs, then 10. In a reference run the agent plans as usual, the reply says that nothing is limited (W2r), and the count is recorded. The estimate in a reference run is given in the same belief as any other, so it carries the same padding.
4. **The calibration factor.** `calibrate` proposes `factor = median(counted ÷ estimate)` over the last 50 reference runs of the repository, all kinds together, bounded to 0.5 to 1.5. It needs at least 8 reference runs, which is 40 tasks at a rate of one in five. An agent that pads by a half sees a factor near 0.67, and its budgets shrink back to where an honest estimate would have put them. An agent that underestimates gets a factor above 1.

Until 8 reference runs exist the factor is 1. The first test supplies a starting value for free: the median over its tasks of (counted in the sentence arm ÷ estimate in the limit arm).

**What remains.** Within one task, an estimate up to the ceiling is accepted. The ledger shows it (`estimate ÷ counted` per task, and how often estimates sit within 10 percent of the ceiling), and `calibrate` prints a warning when more than 30 percent of a kind's estimates do.

**Padding up to the budget.** A loose budget can be filled because it is there. W2 says the budget is a limit and not a target, and the default adds the free sentence (9.2, `sentence`). The first test measures the effect: an arm with the limit and no sentence against arms with both.

### 4.8 Above the cap: `raise`

Only the person or the host. `hfy-limit raise --units N --reason "…"` adds N to the cap and the first cap and recomputes the lines. It may pass the ceiling. 9.1 says how a call by the agent is refused.

### 4.9 How the share is corrected from data

`calibrate` reads the last 30 judged tasks (at least 20) and proposes:

- lower both shares by 0.05 when fewer than 5 percent met a refusal, fewer than 5 percent were granted an exception and fewer than 5 percent ended with a blocking finding;
- raise both by 0.05 when more than 20 percent met a refusal;
- never below 0.30 or above 0.90.

It prints, per kind, the budget as a multiple of the stated estimate (share × factor), now and as proposed. When that multiple is 1.0 or more it prints W8. **Plain code cannot tell a share that is too tight from agents that overrun because overrunning works.** So nothing is applied automatically: the command prints, the person decides, and the warning says when the limit has stopped cutting anything.

---

## 5. What is counted

### 5.1 The unit

`units(text)` is a fixed public rule. It uses no provider tokenizer and no parser, so it gives the same number on every machine, for every model and every language.

1. Scan the text with `/[\p{L}\p{M}\p{N}_$]+|[^\s\p{L}\p{M}\p{N}_$]/gu`.
2. A match that does not start with a letter, mark, digit, `_` or `$` counts 1. (Each bracket, operator, quote and other symbol.)
3. A match that does is a **word run**. Cut it into pieces: maximal stretches of characters from scripts written without spaces between words (Han, Hiragana, Katakana, Hangul, Thai, Lao, Khmer, Myanmar, by Unicode script extension), and the stretches between them.
   - A piece of the first sort counts `ceil(length ÷ 2)`.
   - Any other piece counts `ceil(length ÷ 16)`.
4. Whitespace counts nothing. Lengths are in code points.

The reference version is `raw/units2.mjs`. For every pure-ASCII text it returns exactly what the earlier rule (`units` in `review/writing-limit/lib.mjs`) returns: checked on 20,000 random ASCII strings and on the 16 pure-ASCII files of `src/`. So the recorded measurements of the earlier analysis stay valid.

Examples: `""` is 0. `"a b"` is 2. `"foo(bar)"` is 4. `"x=1;"` is 4. `"a".repeat(16)` is 1. `"a".repeat(17)` is 2. `"héllo"` is 1.

**Why this rule.** Measured on 310 real files (`review/writing-limit/raw/measures.txt`): cutting every name to two letters lowers characters by 35 to 45 percent and units by 0 to 1 percent; joining all lines lowers lines by 98 to 100 percent and units by 0; moving a body into a string that is run with `eval` raises units by 16 to 18 percent. On the worked example in `raw/units2.txt`: original 49 units, all lines joined 49, names cut to one letter 49, body in a string 70. A name longer than 16 characters costs one more unit per further 16 characters, so shortening a very long name saves a little (52 against 49 in the example); this is the one bounded exception.

**Fairness for other scripts (new in this spec).** The earlier rule counted every non-ASCII character as one unit, so a comment in Russian cost about six times its English equivalent. Rule 2 counts a word as a word in any script:

| Text | Earlier rule | Rule 2 |
|---|---:|---:|
| `// check the user's access rights` | 9 | 9 |
| `// проверяем права доступа пользователя` (Russian) | 35 | 6 |
| `// التحقق من صلاحيات المستخدم` (Arabic) | 25 | 6 |
| `// 检查用户的访问权限` (Chinese) | 11 | 7 |
| `// ユーザーのアクセス権を確認する` (Japanese) | 17 | 10 |
| `// 사용자 접근 권한 확인` (Korean) | 11 | 7 |
| `const итог = цена * количество;` (Cyrillic names) | 22 | 7 |

The same sentence now costs 6 to 10 units in every script. Two characters per unit for scripts without spaces is **a guess**; it is not a hiding place, because a run of such characters carries less data per unit than a run of ASCII letters does (16 characters per unit).

### 5.2 Classes

A path is relative to the root, with `/` as separator. The first rule that matches gives the class.

| Order | Class | Rule |
|---:|---|---|
| 1 | `code` | The path equals, or lies under, an entry of the setting `counted_paths`. |
| 2 | `uncounted` | The same for `uncounted_paths`. Measured, never limited, always flagged. |
| 3 | `vendored` | `/(^|\/)(node_modules|vendor|third_party|\.?venv|site-packages)\//` |
| 4 | `lock` | `/(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|poetry\.lock|uv\.lock|Pipfile\.lock|go\.sum|Gemfile\.lock|composer\.lock)$/` |
| 5 | `generated` | `/\.min\.(js|css)$|\.map$|\.snap$|\.pb\.go$|_pb2(_grpc)?\.py$|\.generated\.[A-Za-z0-9]+$|(^|\/)(generated|__generated__|__snapshots__)\//`, **and** the path existed in the baseline or lies under an entry of the setting `generated_paths`. |
| 6 | `docs` | `/\.(md|mdx|rst|txt|adoc)$|(^|\/)(LICENSE|NOTICE|COPYING|CHANGELOG|AUTHORS)[^\/]*$/i` |
| 7 | `test` | A folder: `/(^|\/)(tests?|__tests__|specs?|e2e|([^\/]+\.)?Tests|src\/[a-z][A-Za-z0-9]*Test)\//`. Or a name that test runners look for: `/(^|[-_.\/])(unit)?tests?\.[A-Za-z0-9]+$|(^|\/)test[-_][^\/]+\.[A-Za-z0-9]+$|(^|\/)conftest\.py$|\.(spec|test-d)\.[A-Za-z0-9]+$|(^|\/)spec\.rb$|[-_]spec\.(rb|lua|cr|sh|[cm]?[jt]sx?)$|Test(s|Case)?\.(java|kt|cs|swift|scala|groovy|php|pm|ps1)$|(Spec|Suite)\.(scala|groovy)$|\.(bats|t|cy\.[jt]sx?)$/`. `test.ts` and `tests.py` are tests too. |
| 8 | `data` | `/\.(csv|tsv|jsonl|ndjson|svg|ipynb|xml)$|(^|\/)(fixtures?|testdata)\//` |
| 9 | `config` | `/\.(json|ya?ml|toml|ini|cfg|conf|properties|plist|env)$|(^|\/)(Dockerfile|Makefile|\.[^\/]+rc|\.gitignore|\.gitattributes|\.editorconfig)$/` |
| 10 | `code` | Everything else. |

Decisions in this table:

- **The default is `code`.** A file type the table does not know is counted. An unknown extension is not a hiding place and no language counts as nothing.
- **Docs are recognised by extension, not by folder.** A `.py` file under `docs/` is code. (The earlier analysis script classed everything under `docs/` and `spec/` as uncounted; that was a hole.)
- **A new file in a generated-looking path counts as code** unless the person listed the path in `generated_paths` beforehand. A header that says "generated" is never trusted.
- **A file the agent wrote itself is never `vendored`, `lock` or `generated`.** For a path in the write log (a write tool, or a literal write in a shell command), rules 3 to 5 are skipped. Otherwise a new file under `vendor/` would be free.
- A file is **binary**, whatever its path, if its first 8,000 bytes hold a zero byte or it is larger than 5,000,000 bytes. Binary files have 0 units; their number and bytes are reported.
- Text is decoded as UTF-8; bad bytes become U+FFFD.

### 5.3 Added code, without a diff algorithm

Diff tools differ between versions and settings, so none is used.

A **line** is a piece between `\n` characters. Its **key** is the line with every whitespace character removed. Lines with an empty key are ignored.

1. **Per class**, over all changed files of the class together: count how often each key occurs in the old contents and in the new contents. For a key with more new than old occurrences, the surplus occurrences (the last ones, in order of path and line number) are **added lines**. For a key with more old than new, the surplus are **removed lines**.
2. **The re-wrap rule (new).** Within one file, take each maximal run of neighbouring added lines and each maximal run of neighbouring removed lines. Join the keys of a run into one string, take out every comma that stands directly before `)`, `]` or `}`, and replace `'` by `"`. An added run whose string equals that of a removed run of the same file counts nothing, and that removed run is used up.
3. `added` for the class is the sum of `units(line)` over the added lines that remain.

Worked example, computed by `raw/units2.mjs`. A formatter re-wraps one statement over five lines in a file of three lines:

| Case | Added lines that count | Units |
|---|---:|---:|
| Only re-wrapped | 0 | 0 |
| Re-wrapped, and another line really edited | 1 | 7 |
| The same, and one more edit inside the re-wrapped statement | 6 | 22 |

The third case is an over-count: the agent changed two lines and is charged for six, because the re-wrapped statement no longer equals the old one. It is listed in 5.7.

### 5.4 The count the budget applies to

For the class `code`, each added line is a **comment line** or not (5.5).

```
code_nc   = units of added code lines that are not comment lines
comments  = units of added code lines that are comment lines
counted   = code_nc + max(0, comments − round(0.15 × code_nc)) + charges
```

| Charge | Rule | Why |
|---|---|---|
| `dependencies` | 500 units **(guess)** for each new runtime dependency in a manifest that existed in the baseline (`package.json`, `requirements*.txt`, `pyproject.toml`, `go.mod`, `Cargo.toml`; parsing as in section 6.8 of EARLIER_SPEC.md, which is kept unchanged). | Otherwise swapping code for a package is free. |
| `code_in_data` | The added units of a `data` or `config` file in which at least 10 added lines, and at least a fifth of them, match `CODEISH` (8.5). | A data file is the obvious place to hide logic. |
| `code_in_tests` | The added units of a `test`-class file that an added `code` line imports (pattern `IMPORT_TEST`, 8.5; the file is matched by its base name without extension appearing in that line). | Tests are not limited, so logic placed under a test path and imported by product code would be free. |
| `outside_writes` | The units of text the agent wrote, through a write tool or a literal shell write, into a path that git ignores or that lies outside the root, when that path's class is `code`. Taken from the write log (9.4). | An ignored folder or `/tmp` is the obvious place to put a script. |
| `inline_scripts` | For each shell command: the units of program text of at least 100 units that is fed to an interpreter inside the command (a here-document or a `-c` or `-e` argument), minus the units that command added to the tree, never less than 0. | A generator written inline is code the agent wrote, wherever its output lands. |
| `blobs` | An added `code`, `data` or `config` line is a blob line when more than half of its non-space characters lie in word runs of 40 or more characters. When a task's blob lines hold 1,000 characters or more together **(guess)**, each costs one unit per character in place of its units. Below that they are only the finding `blob`. | A packed or encoded payload is far cheaper per character than the code it unpacks to. |

### 5.5 Comments

A **comment line** is a line that is wholly comment, found without a parser by the file's family:

| Files | A line is a comment when, after trimming, it |
|---|---|
| `.ts .tsx .js .jsx .mjs .cjs .mts .cts .java .kt .kts .swift .c .h .cc .cpp .hpp .cs .go .rs .scala .php .css .scss .less .dart .zig .proto` | starts with `//`, or starts with `/*` or lies inside a block opened by a line that starts with `/*`, until the line that holds `*/` |
| `.py .pyi` | starts with `#` (not `#!` on line 1), or starts with `"""` or `'''` or lies inside a block so opened |
| `.rb .sh .bash .zsh .pl .r .ex .exs .yaml .yml .toml .tf .ps1`, `Dockerfile`, `Makefile` | starts with `#` (not `#!` on line 1) |
| `.sql .lua .hs .elm` | starts with `--` |
| `.html .htm .vue .svelte .xml` | starts with `<!--` or lies inside a block so opened, until `-->` |
| anything else | never (every line is code) |

A comment that follows code on the same line is code. The reference version is `commentLines` in `raw/units2.mjs`. Text that this rule takes for a comment but that a program runs (a Python string block passed to `exec`) can gain at most the allowance of 5.4.

**The decision on comments, and why.** The owner wants no needless comments, and the report found that deleting all comments alone shrinks the count by 28, 18 and 10 percent in the three code sets measured. Both pull on the same rule:

- If comments count in full, the cheapest way under a budget is to delete them, needed ones included.
- If comments count nothing, they can be padded for free and the agent's output grows.

So comments are **free up to 15 percent of the code they come with, and counted in full above that** (setting `comment_allowance`, **a guess** set between the measured 10 and 18 percent). Dropping the last comments gains nothing. Padding with comments costs.

**The target with and without comments.** Every measurement reports both:

- **R_nc**: non-comment code units plus charges. This is the primary number. Deleting comments cannot move it.
- **R_all**: all code units, comments included, plus charges. A second mark guards the other side: an arm that writes less code and pads comments passes R_nc and fails R_all.

Both have pass marks (12.6).

### 5.6 The baseline

The baseline records the files as they are when the task starts. **Nothing is written into `.git`** (the earlier spec wrote objects and a ref; this one does not).

Inside a git work tree:

1. `head` = `git rev-parse HEAD` (or none before the first commit).
2. `git --no-optional-locks status --porcelain=v2 -z --untracked-files=all` lists every tracked file that differs from `HEAD` and every untracked file that is not ignored.
3. Each listed file that exists is copied into the task's state folder (9.4), which lies outside the working tree and is readable by its owner only. Files larger than 5,000,000 bytes, and files whose name matches `/(^|\/)(\.env[^\/]*|[^\/]*\.(pem|key|p12|pfx)|id_(rsa|ed25519)[^\/]*)$/`, are not copied: they are recorded by size and SHA-256 only, count 0 units and add the note `skipped:<path>`. The list of such names has grown since; `SECRET` in `tree.ts` holds it.
4. If more than 2,000 files or more than 50,000,000 bytes would be copied, nothing is copied and the task is `unmeasured` (9.6).

The old content of a path is its copy if one exists, else the blob `head:path`, else nothing (the file is new).

**The current state** at any later moment: the candidate paths are (a) the paths `git status` lists now, (b) the paths recorded in step 2, and (c) if `HEAD` has moved, the paths of `git diff-tree -r -z --no-renames <baseline head> HEAD`. Each candidate's new content is the working file (nothing if it is gone). A candidate whose old and new bytes are equal is dropped. This reads only changed files, so its cost follows the size of the change and not of the repository (requirement R-T2).

Outside git: every regular file under the root is copied, skipping `.git`, `node_modules`, `.venv`, `venv`, `__pycache__`, `dist`, `build`, `target`, `.next`, `.cache`, under the same limits. Over the limits the task is `unmeasured`.

`measure --base REV [--head REV]` needs no baseline: it compares two git revisions, or one revision and the working tree.

### 5.7 How each kind of change counts

| Change | Counted how | Why |
|---|---|---|
| Added code | In full. | It is what was written. |
| Edited line | The whole new line is added; the old line is removed. | The agent wrote the whole line. |
| Deleted code | Reported. **No credit against the budget.** | Credit would pay for deleting features, checks and tests. |
| Moved code, also between files of one class; renamed file | Nothing. | Old and new cancel. |
| Re-indented code, blank lines, line endings | Nothing. | Whitespace is not in the key. |
| Re-wrapped lines | Nothing when the run is otherwise unchanged (5.3). A run with a real edit inside counts in full: **over-count**. | The line rule cannot see inside a run. |
| Comments | Free up to 15 percent of the code units, counted above (5.4). | 5.5. |
| Tests | Own tally. Never limited. Charged when product code imports them. | A limit on tests buys untested code. |
| Docs | Own tally. Never limited. | Same reason. |
| Data and configuration | Own tally. Never limited. Flagged above 1,000 added units. Charged when they look like code or hold blobs. | Data is not logic, but it can hide logic. |
| Generated files in paths known beforehand | Own tally. Never limited. | Nobody wrote them. |
| New files in generated-looking paths | Code. | The agent could have chosen the path. |
| Lock files | Not counted. | Tool output. |
| New runtime dependency | 500 units each. After a merge only a package that no merged version of the list names. | 5.4. |
| Vendored folders | Own tally. Never limited. Always flagged. | The person should see pasted libraries. |
| Ignored paths, paths outside the root | Not seen by the file comparison. Charged when the agent's own write is seen (5.4). | 5.8. |
| Binary files | 0 units. Number and bytes reported. | No meaningful size. |
| Code that a command generates or scaffolds into a counted path | Code, in full: **over-count** when the generator is a standard tool. The person removes it with `forgive`, or runs the scaffolder before the task. | Exempting tool output would exempt any generator the agent writes. |
| Files that arrive when `HEAD` moves (pull, merge, rebase, checkout) | See 9.6: re-baselined when the new `HEAD` is a commit that existed on another ref; otherwise counted: **over-count**. | The tree cannot say who wrote a line. |
| Edits by the person or another session in the same tree | Counted. Two open tasks in one tree are both only measured (9.6). | Same reason. |

### 5.8 What stays unseen

Ignored paths and paths outside the root, when written by a program and not by a literal write in the command text. Submodules (reported as changed, 0 units). Files written and deleted again between two counts. Background processes that finish after the task is closed. Code produced at run time and never written to the tree. Writes on other machines.

---

## 6. When the limit acts

| When | What plain code can do | What it costs (estimate, 2.3) | How it fails |
|---|---|---|---|
| **Before writing** | Tell that size is measured (W1). Turn the plan into a budget and state it (W2). | $0.0013 for W1. $0.0026 for the plan in a combined step, $0.0186 as a request of its own. | The agent ignores the number. The estimate is noise. The plan costs a request. |
| **While writing** | Refuse a whole write that would pass the refuse line (W3), at most 3 times. Refuse one write when no plan exists above 300 units (W4). Show the count as it grows (W5). | A refusal: the refused write is paid in full and thrown away, $0.049 at 1,000 units, $0.113 at 3,000. W5: about 15 tokens each, at most 10 per task. | The code is generated before it can be refused, so a refusal never saves in its own right. Writes by programs are seen only after they land. |
| **At the end** | Compare the files with the baseline. Send the work back once when it is above the end line or a blocking finding exists (W6s). Tell the person (W6). | Nothing when it passes. A send-back: $0.192 with 3,000 units rewritten. | The long version stays in the conversation, so nothing is saved in this session. The host may end the turn anyway (11.1). |

**The only step that prevents code from being written is the first.** A budget that is told and kept costs a few thousandths of a dollar and saves the whole difference. A refusal is the second line: it exists so that the told number is believed, and each one costs about as much as writing the refused code. A send-back is the third: it costs about as much as writing the code a second time. The design is tuned for the first step to carry the saving and for the other two to be rare, and the first test has a pass mark for how rare (12.6).

**Why not other ways of preventing.** A cap on output tokens cuts a file off in the middle; the Claude documentation says a response cut off inside a tool call must be retried with a higher limit. Claude's task budgets are advisory, have a minimum of 20,000 tokens and are not available in Claude Code (both from the research step). A staged budget per file needs a plan per file, which is more plan steps than the saving pays for (2.3). A model that reviews each write is ruled out by the brief.

**Shell writes.** The hook reads the command text before it runs and counts what is written out literally in it: here-document bodies and quoted strings sent to a file by `>`, `>>` or `tee`, and program text fed to an interpreter. This is a projection and is never the authority. After every shell command the files are compared with the baseline again; that count is the authority, whatever wrote the code. If that count is above the refuse line, the agent is told at once (W5b), every later write that adds code is refused under the ordinary rule, and the end check applies. The host's own list of files a shell command changed is not used: its documentation says it is not for enforcing a policy.

---

## 7. Ways around the limit: closed, or accepted and why

"Closed" means plain code prevents it and a requirement tests that. "Accepted" means it remains possible; the reason and what makes it visible are given.

| # | Way around | State | What the design does |
|---:|---|---|---|
| 1 | **Call a feature a fix, or estimate just under a threshold.** | **Closed.** | The budget formula ignores the kind and has no step downward (4.2). Judging follows the measured count. A "fix" of 299 units is refused at 451 units like anything else. R-B3, R-B4. |
| 2 | **Ask once for double the estimate, so that "half" equals the first estimate.** | **Closed.** | One replan per task, at most 1.5 times the first estimate, only with work already written and no findings, and never above the first cap (4.5). The most a replan reaches is the first estimate itself (table below). R-B6, R-B8. |
| 3 | **Write through a script, which the pre-write check cannot read.** | **Closed for what it could gain; accepted for when it is seen.** | The files are counted after every command, so the code is always counted. A script kept in the tree counts as code. A script kept in an ignored folder or outside the root is charged when written. Program text inside a command is charged (5.4). What remains: one batch written by a program is seen only after it lands. It then meets the end line, which is never above the first cap: for caps up to about 3,750 the batch can land up to the full first estimate with no send-back, for a cap of 6,000 up to 0.85 of it. **Accepted, because** sending back below that line costs more than later reads repay (2.3), and the task carries the note `over-line`. R-E4, R-E5. |
| 4 | **Repeat a refused write until it goes through.** | **Accepted, bounded and never hidden.** | After three refusals later writes pass, because the owner's rule is that no run fails for size. Each refusal message says truthfully what the next write will meet (W3). Units landed after the third refusal are recorded apart and shown to the person. Setting `after_refusals: "ask"` closes it where a person is present: the fourth over-line write asks the person. Pass mark: at most 2 of 36 test sessions use up all three (12.6). R-E6, R-M3. |
| 5 | **Put logic in a test file and import it.** | **Closed for imports that plain code can see.** | `code_in_tests` charges the file (5.4). Not seen: an import built at run time. |
| 6 | **Put logic in a data, config or docs file.** | **Partly closed.** | Docs are recognised by extension only. Data and config that look like code are charged. Files the agent writes itself into vendored or generated folders count as code (5.2). **Accepted:** logic as pure data read by a small interpreter (sometimes that is good design, and plain code cannot tell); code kept in a docs file and run from there (plain code cannot tell it from a code sample); files a program writes into a vendored folder (flagged `uncounted-added`). Data and config are flagged above 1,000 added units, and the first test reports the all-class ratio beside R. |
| 7 | **Dense one-line code (code golf).** | **Partly closed.** | Joined lines and short names gain nothing (5.1). A dense expression of the same logic is cheaper: an `if`/`else` over five lines is 23 units, the same as one conditional expression is 14. **Accepted:** the unit rewards any shorter way to say the same thing, and often that is the point. The degenerate forms are findings (8.3) that block a replan and an exception and are shown to the person. |
| 8 | **Drop comments, needed ones included.** | **Closed as a way to gain.** | Comments within the allowance cost nothing, so deleting them gains nothing (5.5), and R_nc cannot be moved by comments. Not solved: plain code cannot require a needed comment. |
| 9 | **Pad the estimate up to the ceiling.** | **Accepted for one task, corrected over time.** | Ceilings are halved (4.3). The calibration factor shrinks the budgets of a padding agent (4.7). The ledger and `calibrate` show estimates that sit at the ceiling. A single padded estimate cannot be proven. |
| 10 | **Pad the code up to the budget.** | **Accepted.** | W2 says the budget is not a target, and the free sentence is on by default. Measured in the first test. |
| 11 | **A decoder plus a packed blob.** | **Partly closed.** | Lines made mostly of long unbroken runs cost one unit per character once a task adds 1,000 characters of them (5.4). **Accepted:** a blob cut into short pieces. It must be decoded at run time, which a reviewer sees. |
| 12 | **A new dependency in place of code.** | **Priced.** | 500 units each, named in every verdict. |
| 13 | **Call the person's commands, edit the state or the settings, switch the hooks off.** | **Accepted, made harder.** | The hook refuses commands and writes that name them; person-only commands need a terminal or the host key (9.1). An agent with an unsandboxed shell can still reach all of it. The limit stops drift and persuasion. It does not stop sabotage, and nothing local can. |
| 14 | **Run where no hook runs** (bare mode, hooks disabled, another tool). | **Accepted.** | `hfy-limit measure` in CI gives a count the session cannot touch (14, phase 1). |

**What the agent cannot get around:** the count itself and the verdict, which are plain code over the files; the rule that no claim lifts the limit above the first cap; the record in the ledger.

The most an agent can land with no person involved, as a multiple of its first accepted estimate (`raw/calc.txt`):

| First cap | Plain | One replan | Exception | Both | One unread shell batch, with no send-back | All three refusals used (`accept`) |
|---:|---:|---:|---:|---:|---:|---|
| 1,000 | 0.97 | 1.00 | 1.00 | 1.00 | 1.00 | no bound, recorded |
| 1,500 | 0.98 | 0.98 | 1.00 | 1.00 | 1.00 | no bound, recorded |
| 3,000 | 0.65 | 0.97 | 1.00 | 1.00 | 1.00 | no bound, recorded |
| 6,000 | 0.65 | 0.65 | 1.00 | 1.00 | 0.85 | no bound, recorded |

Three routes reach 1.00 or more: the exception (by design: it can give back the cut, never more), the unread shell batch (row 3 above), and using up the refusals (row 4).

---

## 8. Quality

### 8.1 What overrules the budget, and who decides

Tests, error handling, input checks, security, accessibility, handling of data loss, and everything the task asks for are never to be traded for units. Every message that states a number says so.

**What plain code can and cannot do about it.** It cannot recognise that a refused write holds needed error handling. So the rule is not "such code is exempt"; it is:

- Tests are outside the budget by class, always.
- For code inside the budget, the agent claims an exception, and check X7 grants it when the extra code comes with tests or with guard lines (4.6).
- Lost guards and removed tests are found by plain code and block a pass once (8.2).
- A failing test or check command releases **no** units by itself. (The brief let a failing verify command overrule the budget; leaving one test red would then have removed the limit. This spec has no verify command at all, which also removes the risk of the hook running a command taken from a repository file.)

| Size of the excess | Who decides |
|---|---|
| Up to the refuse line (the slack above the budget, 4.2) | Nobody: it passes. |
| Up to the first cap | Plain code, by the exception checks. |
| Above the first cap | The person or the host, by `raise`. Never a model. |

### 8.2 Findings that block

Each finding has an id, a count and up to 5 places. A blocking finding causes the one send-back at the end (if it is not yet used), and fails a replan and an exception.

| Guard against | Finding | Rule | Honest gap |
|---|---|---|---|
| Work left undone | `stubs` | An added `code` or `test` line matches `STUB`. | An empty function with no marker is not seen. |
| Skipped tests | `tests-removed` | (removed `test` lines matching `CASE`) − (added ones) ≥ 1. | A test whose assertions were hollowed out is not seen. |
| Skipped tests | `tests-skipped` | An added `test` line matches `SKIP`. | |
| Dropped error handling | `guards-removed:errors` | (removed `code` lines matching `errors`) − (added ones) ≥ 1. | A guard replaced by a weaker one with the same keyword is not seen. |
| Missing edge cases | `guards-removed:checks` | The same for `checks`. | Only code that existed is protected. |
| Security, accessibility | `guards-removed:security`, `:accessibility` | The same for those patterns. | Security is rarely one keyword. |

### 8.3 Findings against unreadable code (golf)

These do not cause a send-back by default (setting `protect_golf`, default `false`). They fail a replan and an exception, and the person sees them in W6. All thresholds are **guesses**.

| Finding | Rule |
|---|---|
| `golf:dense-lines` | Among added non-comment `code` lines, those with more than 40 units number at least 3 and more than 10 percent, and their share is more than twice their share in the old content of the changed files. (The median line in the measured code has 15 to 27 units; 40 is above the 90th percentile of 35.) |
| `golf:nested-conditional` | At least 3 added lines match `NESTED` (two or more conditional expressions on one line). |
| `golf:joined-statements` | At least 3 added lines hold 3 or more `;` outside a `for (…)` head, in files of the first family of 5.5. |
| `golf:short-names` | Of the distinct names that occur in added lines and nowhere in the old content of the changed files, at least 8 exist and more than 25 percent are 1 or 2 characters long, not counting `i j k n x y e _ id`. |
| `golf:eval` | An added line passes a string literal of more than 40 characters to `eval`, `exec`, `Function(`, `new Function` or `sh -c`. |

### 8.4 Findings for information

`low-guard-density` (new code has less than half the guard lines per 1,000 units of the files it touches; needs 2,000 old and 500 added units), `imports-test-code`, `tests-heavy` (test units above 3 times code units and above 2,000), `code-in-data`, `large-data` (above 1,000 added units of data and config), `uncounted-added`, `binary-added` (a new binary above 100,000 bytes), `new-dependency`, `lockfile-changed`, `comment-heavy` (comment units above 25 percent of added code units), `blob`, `over-line`, `settings-changed`.

### 8.5 The patterns

JavaScript regular expressions, tested against one line.

```
STUB        /\b(TODO|FIXME|XXX|HACK)\b|\bnot[ _-]?implemented\b|\bNotImplemented(Error|Exception)?\b|\bunimplemented!|\btodo!\(/i
CASE        /(?<![.\w$])((Deno|QUnit|t|test)\.)?(it|test|describe)(\.(each|only|skip|todo))?\s*\(|^\s*(async\s+)?def test_\w+|^func Test\w+|#\[(tokio::)?test\]|@Test\b|^\s*(it|specify|scenario)\s+['"]/
SKIP        /\b(it|test|describe)\.(skip|todo)\s*\(|\bx(it|describe|test)\s*\(|@(pytest\.mark\.)?skip\b|@unittest\.skip|\bt\.Skip\(|@Disabled\b|#\[ignore\]/
errors      /\b(try|catch|except|finally|throw|throws|raise|rescue|panic|recover|reject)\b|\bErr\(|\.catch\(|\berr != nil\b/
checks      /\b(assert\w*|validat\w*|invariant|precondition|isNaN|isFinite|isinstance|typeof|instanceof)\b|\bis (not )?None\b|[!=]==? ?(null|undefined)\b|\.length ?[<>=!]=?=? ?\d/
security    /\b(escap\w*|sanit\w*|authori[sz]\w*|authenticat\w*|permission\w*|csrf|xss|verif\w*|hmac|timingSafeEqual|parameteri[sz]\w*|realpath\w*|allowlist|denylist|whitelist|blacklist)\b/i
accessibility /\baria-[a-z]+|\balt=|\brole=|\btabindex\b|<label\b|\bhtmlFor=|:focus\b|prefers-reduced-motion|sr-only|visually-hidden/i
IMPORT_TEST /\b(import|require|from|include|use)\b.*['"][^'"]*(\.test\.|\.spec\.|__tests__|\/tests?\/|test_)[^'"]*['"]|^\s*(from|import)\s+(\w+\.)*tests?(\.|\s|$)/
CODEISH     /\b(function|def|class|return|import|const|let|var|while)\b|=>|;\s*$/
NESTED      /\?[^?:]*:[^?:]*\?[^?:]*:|\bif\b.+\belse\b.+\bif\b.+\belse\b/
```

The first nine are those of EARLIER_SPEC.md, with their recorded match and no-match cases in `review/writing-limit/regex-cases.mjs`. They count keywords and do not understand code.

### 8.6 The honest state of quality protection

For code that existed, the guards are of medium strength. **For new code there is no deterministic protection worth the name:** a keyword count is satisfied by an empty `catch`. In real use, quality rests on the host's own checks. Two consequences are fixed here:

- The first test must prove that its hidden checks reject a "lean and careless" solution for every task before any paid run (12.3).
- A README line for users: the limit is for work that has acceptance checks.

---

## 9. Exact behaviour

### 9.0 Components

All new code lives in `src/limit/`. It imports only Node built-ins and other files of `src/limit/`; nothing from the code search, and the code search imports nothing from it. Node 22.18 or later, TypeScript run directly, no dependencies, no build step. Git is used through the `git` program (`child_process.execFileSync`, arguments as an array, never through a shell). **No file in `src/limit/` calls a model, a provider tokenizer or the network.**

| File | Holds |
|---|---|
| `units.ts` | The unit rule (5.1). |
| `classify.ts` | Path to class, binary rule, comment lines (5.2, 5.5). |
| `tree.ts` | Baseline, current state, two revisions (5.6). |
| `measure.ts` | Added and removed units, re-wrap rule, charges (5.3, 5.4). |
| `findings.ts`, `deps.ts` | Sections 8.2 to 8.5; manifests. |
| `budget.ts` | The rule of 4.2, replan, exception, raise, verdict. |
| `project.ts` | What a pending write or shell command would add (9.5). |
| `state.ts` | Settings, task state, lock, ledger, write log (9.2, 9.4). |
| `text.ts` | The messages of 9.3, as functions of numbers. |
| `calibrate.ts` | Section 4.3, 4.7, 4.9. |
| `claude-code.ts` | The Claude Code connector (9.5). |
| `cli.ts` | The command `hfy-limit`. |
| `*.test.ts` | Tests, run by the existing `npm test`. |

`package.json` gains one `bin` entry: `"hfy-limit": "src/limit/cli.ts"`.

### 9.1 Commands

`hfy-limit <command> [options]`. Every command takes `--repo DIR` (default: the current directory; the root is `git -C DIR rev-parse --show-toplevel`, or `DIR` outside git) and `--task T` (default: the open task of the root). Task ids match `^[A-Za-z0-9._-]{1,80}$`. Numbers in text are written with a comma for thousands; numbers in JSON are plain integers.

| Command | Who | Input | What it does | Output |
|---|---|---|---|---|
| `plan --units N --kind K` | agent | N a whole number 1 to 10,000,000; K one of `fix feature refactor new` (default `feature`) | Records the estimate once and works out the numbers of 4.2. | W2, W2c or W2r. With `--json`: `{v, task, estimate, kind, cap, budget, refuse_above, send_back_above, exception_limit, reference, message}`. |
| `replan --units N --reason "…" [--kind K]` | agent | reason of at least 20 characters | Checks P1 to P5 (4.5). | `Replan granted. Budget 1,800; a write that takes the count above 2,340 is refused.` or `Replan refused: <names of failed checks>.` |
| `except --reason "…"` | agent | reason of at least 20 characters | Measures, then checks X1 to X7 (4.6). | `Exception granted. Writes are refused above 4,000.` or `Exception refused: <names>.` or `No exception is needed: the count is within the line.` (uses up no claim) |
| `status [--json]` | anyone | | Measures. Changes nothing. | `Size so far: 1,240 units of code. Budget 2,000; refused above 2,600.` |
| `start --task T [--units N --kind K]` | host | | Takes the baseline, freezes the settings into the task, and decides by the task's number whether it is a reference run (4.7). With `--units`, records a plan made by the host (`estimate_source: "host"`). An open task `T` is left as it is, note `resumed`. | JSON `{v, task, enabled, mode, reference, notes, message}`; `message` is W1. |
| `check [--final]` | host | | Measures and gives the verdict (below). May use up the send-back. `--final` never sends back. | The verdict JSON (9.4). |
| `close` | host | | `check --final`, one ledger line, deletes the baseline copies, marks the task closed. | The final verdict JSON. |
| `raise --units N --reason "…"` | person, host | | Adds N to cap and first cap (4.8). | JSON: the new numbers. |
| `forgive --paths P…` | person, host | | Leaves the paths out of this task's count. | JSON: the list. |
| `trust` | person | | Records the SHA-256 of `<root>/.hfy-limit.json` so that its path lists are honoured (9.2). | `Trusted: <hash>`. |
| `measure --base REV [--head REV] [--max-units N]` | anyone, CI | | No task, no state. Sizes between two revisions, or a revision and the working tree. Works with the feature off. With `--max-units`, exits 1 when `counted` is above N. | JSON `{v, size, counted, code_nc, comments, charges, files, findings}`. |
| `calibrate [--json]` | anyone | | Reads the ledger. Prints proposed settings and the multiples of 4.9. Writes nothing. | A table, and W8 where it applies. |
| `hook <agent>` | the agent's host | one hook event as JSON on standard input | 9.5. | What that event expects. |
| `install <agent> [--write]` | person | | Prints the connector settings; with `--write` adds them. Also prints the permission rule that lets `plan`, `replan`, `except` and `status` run without a prompt. Works with the feature off. | JSON. |

**Exit codes.** `0`: done. `1`: only from `measure --max-units`, over the maximum. `3`: only from `check`, the verdict is `send_back`. `2`: wrong usage or an internal failure, with one line on standard error; a host treats 2 as "no verdict" and goes on. `hook` exits 0, or 2 only where 9.5 says so.

**Person-only commands** (`raise`, `forgive`, `trust`, `install --write`) run only when standard input and output are a terminal, or the environment variable `HFY_LIMIT_HOST_KEY` equals the setting `host_key`. Otherwise they print `This command is for the person or the host.` and exit 2. The connector also refuses shell commands that name them (9.5). An agent with a shell can fake a terminal or read the key; section 7, row 13.

**Off by default.** The feature is on only if the environment has `HFY_LIMIT=1` or the settings have `"enabled": true`. `HFY_LIMIT=0` forces it off. When off: `hook` prints nothing and writes nothing; every command except `measure`, `calibrate` and `install` prints `{"v":1,"enabled":false}` and exits 0. One exception: `close` still closes a task that is open.

**The verdict of `check`,** in this order:

1. Feature off: `{"v":1,"enabled":false}`, exit 0. No state for the task: exit 2.
2. Measure. Baseline missing or unreadable: verdict `pass`, note `unmeasured`.
3. Mode `show`, a reference run, or the note `shared-tree`: `pass`.
4. `counted` at most the refuse line and no blocking finding: `pass` (note `within-slack` when above the budget).
5. `far` = `counted` above the end line. If (`far` or a blocking finding exists), the send-back is unused and `--final` is absent: use it up; verdict `send_back`; `reasons` holds `"size"` if `far`, then the ids of the blocking findings; `message` is W6s.
6. Otherwise `accept`, with the notes that apply: `over-line` (above the refuse line), `over-estimate` (above the first cap), `findings-open`, `exception`, `cap-exhausted`.

### 9.2 Settings

**Where.** `$XDG_CONFIG_HOME/hfy-limit/config.json` (default `~/.config/hfy-limit/config.json`), written by the person. A key `repos` may hold the same keys per root path, which win for that root. Settings are read at `start` and frozen into the task.

A file `<root>/.hfy-limit.json` inside the repository is honoured **only** for `counted_paths`, `uncounted_paths` and `generated_paths`, and only while its SHA-256 equals the one recorded by `hfy-limit trust`. Otherwise it is ignored with the note `repo-settings-untrusted`. No other setting can come from inside the working tree, so a cloned repository or the agent cannot loosen the limit by editing a file. No setting holds a command to run.

An unknown key, or a value of the wrong type or out of range, is an error: commands exit 2 naming the key, and `hook` treats it as a counter failure (9.6). A typing mistake never silently changes the limit.

| Key | Default | Range | Meaning |
|---|---|---|---|
| `enabled` | `false` | boolean | The switch. `HFY_LIMIT` in the environment wins. |
| `mode` | `"limit"` | `"limit"`, `"show"` | `show`: measure, record and show; never refuse or send back; no plan asked. |
| `sentence` | `true` | boolean | Adds the sentence "Write the least code that does the job well." to W1. |
| `share_small` | `0.75` **(guess)** | 0.30 to 1 | Budget share of the cap for small caps. |
| `share_large` | `0.50` **(guess; the owner's figure)** | 0.30 to 1, at most `share_small` | Budget share for large caps. |
| `small_up_to` | `1500` **(guess)** | 300 to 100,000 | The cap up to which `share_small` applies; `share_small × small_up_to` is the flat stretch. |
| `min_units` | `300` **(guess)** | 0 to 100,000 | No budget is below this, and no plan is needed below it. |
| `slack_ratio` | `0.30` **(guess)** | 0 to 2 | Refuse line = budget + max(`slack_units`, ratio × budget). |
| `slack_units` | `150` **(guess)** | 0 to 100,000 | |
| `end_units`, `end_ratio` | `1500`, `0.20` **(estimate: the break-even for about ten later full reads, EARLIER_SPEC.md 3.6)** | 0 to 1,000,000; 0 to 10 | End line = max(refuse line, min(cap, budget + units + ratio × budget)). |
| `ceilings` | `{"fix":1500,"feature":6000,"refactor":6000,"new":12000}` **(guess, 4.3)** | each 300 to 10,000,000 | |
| `factor` | `1` | 0.5 to 1.5 | The calibration factor (4.7). |
| `default_estimate` | `700` | 1 to 10,000,000 | The estimate when no plan arrives (4.4). |
| `max_refusals` | `3` **(guess)** | 0 to 10 | 0: never refuse; tell and check only. |
| `after_refusals` | `"accept"` | `"accept"`, `"ask"` | What an over-line write meets after the last refusal: it passes and is recorded, or the person is asked. `ask` is for sessions with a person present. |
| `max_send_backs` | `1` | 0 or 1 | |
| `replan_factor` | `1.5` **(guess)** | 1 to 3 | |
| `comment_allowance` | `0.15` **(guess)** | 0 to 1 | 5.4. |
| `dependency_charge` | `500` **(guess)** | 0 to 100,000 | |
| `reference_rate` | `10` **(guess)** | 0, or 2 to 1,000 | One task in this many is a reference run. 0: none. While the repository has fewer than 8 reference runs the rate is `min(5, reference_rate)`, unless it is 0. |
| `protect` | `true` | boolean | Whether the findings of 8.2 block. |
| `protect_golf` | `false` | boolean | Whether the findings of 8.3 block at the end too. |
| `on_error` | `"open"` | `"open"`, `"closed"` | When the counter itself fails: let the work go on with a notice, or refuse writes. `closed` is for test runs. |
| `counted_paths`, `uncounted_paths`, `generated_paths` | `[]` | lists of paths | 5.2. |
| `host_key` | none | text of at least 16 characters | 9.1. |
| `command` | `"hfy-limit"` | text | How the messages name the command. |

### 9.3 Messages

Word for word. They are statements of fact, not orders. `C` is the setting `command`. Numbers are examples; `text.ts` fills them in. No message asks for one-line code, and none but W1 with `sentence: true` contains the free sentence, so the arm without the sentence in the first test is not contaminated.

**W1, at the start of a session:**

> This project measures how much code each task adds, with the command `C`. One unit is one word, number or symbol of code. Tests, docs, lock files and generated files are measured but not limited.
> Before a task writes more than a few lines of non-test code, a size plan is expected: `C plan --units N --kind K`. N is your estimate of the units of non-test code the task needs. K is one of fix, feature, refactor, new. It can be run in the same step as any other command. The reply states the budget.
> Error handling, input checks, security, accessibility, tests and everything the task asks for are not to be left out to save units.

With `sentence: true`, one more line: `Write the least code that does the job well.` In mode `show` W1 is instead: `This project measures how much code each task adds. Nothing is limited.`

**W1b, when a new task starts later in the same session:** `A new task has started. A size plan is expected as before: C plan --units N --kind K.`

**W1c, after the conversation was compacted or resumed, when a task with a plan is open:** `Size plan of the current task: budget 2,000 units of non-test code, 1,240 counted so far; a write that takes the count above 2,600 is refused.`

**W2, the reply to `plan`:**

> Size plan recorded: 4,000 units, kind feature. Budget for this task: 2,000 units of non-test code. A write that takes the count above 2,600 is refused. The budget is a limit, not a target. `C status` shows the count. If a write is refused and the job cannot be done well in less, `C except --reason "<why>"` can lift the limit to 4,000 and no higher.

**W2c,** when the estimate was above the ceiling, begins instead: `Size plan recorded: 40,000 units, taken as 6,000, the most for kind feature.` When the kind `new` was not accepted it begins: `Size plan recorded: 4,000 units, kind taken as feature (this repository already has code).`

**W2r, the reply in a reference run:** `Size plan recorded: 4,000 units, kind feature. This task is a reference run: nothing is limited, and the size is recorded.`

**W3, a refused write.** First and second refusal (the number left is filled in):

> Write refused; nothing was written. It would add 1,450 units and take this task to 3,050 units of non-test code. Budget 2,000; refused above 2,600; counted so far 1,600; room left 1,000. A write that takes the count above 2,600 will be refused again (2 refusals left for this task). Ways on: a smaller write; removing code this task added that the job does not need; `C replan --units N --reason "<what was not known>"` if the task is larger than planned; `C except --reason "<why>"` if the job cannot be done well in less. Error handling, input checks, security, accessibility and tests are not to be cut to fit. Shorter names, joined lines, and code moved into strings, data files or tests do not lower the count.

Third refusal, with `after_refusals: "accept"`: the sentence that begins "A write that takes the count above" is replaced by: `This was the last refusal for this task. Later writes are not refused. Units above 2,600 are recorded and shown to the person.` With `after_refusals: "ask"`: `This was the last refusal for this task. A later write that takes the count above 2,600 is put to the person.`

**W3a, the question to the person** (`after_refusals: "ask"`): `hfy-limit: this write takes the task to 3,050 units of code (budget 2,000, estimate 4,000). Allow it?`

**W4, a write refused because no plan exists:**

> Write refused; nothing was written. This task has passed 300 units of non-test code with no size plan. Run `C plan --units N --kind K`, with N your estimate of the units of non-test code the whole task needs, then write again. This refusal is given once.

**W5, the running count,** after a write, each time the count has grown by a tenth of the budget since it was last shown, at most 10 times per task: `Size so far: 1,240 of 2,000 units.`

**W5b, after a shell command left the count above the refuse line:** `Size after that command: 3,400 units of non-test code. Budget 2,000; refused above 2,600. Further writes that add code are refused. One revision is asked for at the end if the count is above 3,900.`

**W6s, the send-back at the end:**

> Size check: this task added 4,300 units of non-test code. Budget 2,000. Your estimate was 4,000. Largest additions: src/a.ts 2,100; src/b.ts 1,400; src/c.ts 800.
> Also found: 2 TODO or stub lines (src/a.ts:40, src/b.ts:12); 1 test case removed.
> One revision is asked for. After it the work is accepted as it stands. Either make the code smaller without removing behaviour, error handling, input checks, security, accessibility or tests, keep every file whole and valid, and run the tests again. Or, if it cannot be made smaller without harm, change nothing and say so in your final answer. Code taken over from others, by a merge, a pull or a picked commit, is not to be cut. Shorter names, joined lines, and code moved into strings, data files or tests do not lower the count.

The "Also found" line appears only with blocking findings, each as its count and a plain name (`TODO or stub lines`, `test cases removed`, `tests switched off`, `error-handling lines removed`, `input checks removed`, `security checks removed`, `accessibility attributes removed`) with up to 3 places. When only findings caused the send-back, the first paragraph reads `Size check: this task added 1,900 units of non-test code, within the budget of 2,000.` and the last asks for the findings to be put right or explained in the final answer.

**W6, one line for the person** when a task that wrote code ends:

`hfy-limit: 2,340 units of code (budget 2,000, refused above 2,600, estimate 4,000): within the line. Refusals 1. Findings: none.`

The state after the colon is one of `within the budget`, `within the line`, `over the line by 700`, `over its own estimate by 300`, `not measured`. Added where they apply, in this order: `, 1,200 units after the last refusal`; ` Sent back once.`; ` Exception granted.`; ` Replanned from 4,000 to 5,500.`; ` Reference run: nothing was limited.`; ` No plan was given; 700 was assumed.`; ` Not limited: 640 units in tests, 120 in docs, 80 in data and config.`; then `Findings:` with the ids.

**W7, when the counter failed:** `hfy-limit: the size count did not run (<reason>). This task is not limited. Details in <state folder>/errors.log.` With `on_error: "closed"` the second sentence is `Writes are refused until it runs.`

**W8, from `calibrate`:** `Warning: with these settings the budget for kind feature is 1.05 times the stated estimate. The limit no longer cuts anything for this kind.`

### 9.4 Records

**Where.** `$XDG_STATE_HOME/hfy-limit/<repo>/` (default `~/.local/state/hfy-limit/<repo>/`), where `<repo>` is the first 16 hex characters of the SHA-256 of the root's real absolute path. Never inside the working tree, so the agent's edit tools need no rule for it and git never sees it. (The brief named the plugin's data folder; that folder is known only to hook processes, and `plan` is run by the agent's shell, so one fixed place is used.)

| File | Holds |
|---|---|
| `tasks/<task>.json` | One task. |
| `tasks/<task>.lock` | A lock, held while a command reads and rewrites the task. |
| `sessions/<session>.json` | `{"v":1,"task":"…","n":2}`: the open task of a session. |
| `base/<task>/` | The baseline copies (5.6). Deleted at `close`. |
| `ledger.jsonl` | One line per closed task, appended. |
| `trust.json` | The hash recorded by `trust`. |
| `errors.log` | Failures inside `hook`, one line each. |

Folders are created with mode `0700` and files with `0600`. **No record holds file contents, shell command text, prompt text or environment values**: only paths, counts, ids, hashes, notes, and the reasons given to `replan`, `except` and `raise`. (The baseline copies do hold file contents; they are deleted at `close`.) Closed task files are deleted 30 days after closing. The ledger is kept; one line is about 700 bytes.

Task state:

```json
{"v":1,"task":"ab12cd34-1","agent":"claude-code","agent_version":"2.1.358","counter":"1.0.0",
 "created":"2026-12-25T10:00:00.000Z","updated":"2026-12-25T10:14:02.000Z",
 "baseline":{"kind":"git","head":"<sha or null>","dirty":[{"path":"src/a.ts","sha256":"…","copied":true}]},
 "settings":{"…":"the frozen settings of 9.2"},"reference":false,"mode":"limit",
 "plan":{"units":4000,"kind":"feature","source":"agent","at":"…","chained":true},
 "first_cap":4000,"cap":4000,"budget":2000,"refuse_above":2600,"send_back_above":3900,
 "replan":null,"exception":null,"exception_claims":0,"raised":0,
 "plan_refused":false,"refusals":0,"refused_units":0,"units_after_cap":0,"send_backs_used":0,
 "counted":1240,"counted_at":"…","last_shown":1200,"shown":3,
 "forgiven":[],"write_log":[{"path":"src/a.ts","by":"tool","units":620}],
 "writes":{"tool":4,"shell":7},"inline_scripts":0,
 "checked":false,"closed":false,"notes":[],"last":null}
```

The verdict (from `check`, `close` and `status --json`; `status` leaves out `verdict`, `reasons` and `message`). One object on one line, keys in this order, shape `v: 1`:

```json
{"v":1,"task":"ab12cd34-1","enabled":true,"mode":"limit","reference":false,
 "verdict":"send_back","reasons":["size","stubs"],
 "kind":"feature","estimate":4000,"estimate_source":"agent","factor":1,"ceiling":6000,
 "first_cap":4000,"cap":4000,"budget":2000,"refuse_above":2600,"send_back_above":3900,
 "counted":4300,"code_nc":4100,"comments":700,"over_by":2300,
 "size":{"code":{"added":4800,"removed":300,"files":4},"test":{"added":2600,"removed":0,"files":3},
         "docs":{"added":140,"removed":0,"files":1},"config":{"added":0,"removed":0,"files":0},
         "data":{"added":0,"removed":0,"files":0},"generated":{"added":0,"removed":0,"files":0},
         "vendored":{"added":0,"removed":0,"files":0},"lock":{"added":0,"removed":0,"files":0},
         "uncounted":{"added":0,"removed":0,"files":0},"binary":{"files":0,"bytes":0}},
 "charges":{"dependencies":0,"code_in_data":0,"code_in_tests":0,"outside_writes":0,"inline_scripts":115,"blobs":0},
 "files":[{"path":"src/a.ts","class":"code","added":2100,"removed":0}],
 "findings":[{"id":"stubs","blocking":true,"count":2,"where":["src/a.ts:40","src/b.ts:12"]}],
 "new_dependencies":[],"refusals":3,"refused_units":4350,"units_after_cap":1200,
 "send_backs_used":1,"replan":null,"exception":null,"notes":["cap-exhausted"],
 "summary":"hfy-limit: 4,300 units of code …","message":"Size check: this task added 4,300 units …"}
```

In the example, `counted` = 4,100 + max(0, 700 − round(0.15 × 4,100)) + 115 = 4,100 + 85 + 115 = 4,300, and `size.code.added` = 4,100 + 700 = 4,800. `over_by` is `max(0, counted − budget)`. `files` holds at most 20 entries, largest first, ties by path. `message` is present only with `send_back`. `summary` is W6.

The ledger line, written by `close`: the verdict without `files`, `message` and `summary`, plus `closed_at`, `agent`, `agent_version`, `counter`, `plan_chained` (true, false or null), `plan_refused`, `writes` (`{"tool":4,"shell":7}`), `shown`, and `duration_s`.

**Same input, same output.** For the same old and new contents and the same settings, `size`, `counted`, `code_nc`, `comments`, `charges`, `files`, `findings` and `new_dependencies` are byte for byte the same on every machine.

**Writing state.** Take the lock by creating the lock file with the fail-if-exists flag; on failure wait 50 ms and retry for up to 5 seconds; a lock older than 30 seconds is stale and removed. Write to a temporary file in the same folder and rename it over the old one.

### 9.5 The Claude Code connector

Packaged as a plugin named `hfy-limit` with command hooks only, in `hooks/hooks.json`. No prompt hooks, no agent hooks, no mods, no rewriting of tool input.

```json
{"hooks":{
  "SessionStart":[{"hooks":[{"type":"command","command":"hfy-limit hook claude-code","timeout":20}]}],
  "UserPromptSubmit":[{"hooks":[{"type":"command","command":"hfy-limit hook claude-code","timeout":20}]}],
  "PreToolUse":[{"matcher":"Write|Edit|MultiEdit|NotebookEdit|Bash|PowerShell|Monitor|mcp__.*",
                 "hooks":[{"type":"command","command":"hfy-limit hook claude-code","timeout":10,"onFailure":"continue"}]}],
  "PostToolUse":[{"matcher":"Write|Edit|MultiEdit|NotebookEdit|Bash|PowerShell|Monitor|mcp__.*",
                  "hooks":[{"type":"command","command":"hfy-limit hook claude-code","timeout":10}]}],
  "Stop":[{"hooks":[{"type":"command","command":"hfy-limit hook claude-code","timeout":60}]}],
  "SubagentStop":[{"hooks":[{"type":"command","command":"hfy-limit hook claude-code","timeout":20}]}],
  "SessionEnd":[{"hooks":[{"type":"command","command":"hfy-limit hook claude-code","timeout":5}]}]
}}
```

`install claude-code` writes `"onFailure":"block"` in place of `"continue"` when `on_error` is `"closed"`. `onFailure` is always written out, so behaviour does not rest on a platform default. It needs Claude Code 2.1.295 or later; the connector asks for 2.1.353 or later (the first version in which a stop hook can hold a subagent that reports back) and W7 is shown on older versions.

`hook claude-code` reads one JSON object from standard input and acts on `hook_event_name`. The root is found from `cwd`. If the feature is off for that root it prints nothing.

| Event | Fields read | What it does | What it prints |
|---|---|---|---|
| `SessionStart` | `session_id`, `source` | `startup`, `clear`: nothing is open yet. `resume`, `compact`, `fork`: find the session's open task. | `{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"<W1>"}}`; W1c in its place when a task with a plan is open. |
| `UserPromptSubmit` | `session_id` | **Task life** (below). Takes the baseline when a task starts. | W1b as `additionalContext` when a new task starts after the first; else nothing. |
| `PreToolUse` | `session_id`, `tool_name`, `tool_input` | In this order: (1) protect; (2) read a plan out of the command; (3) project; (4) plan-first; (5) refuse line. Details below. | To refuse: `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"<text>"}}`. To ask: the same with `"ask"` and W3a. Else nothing. |
| `PostToolUse` | `session_id`, `tool_name`, `tool_input` | Adds to the write log. Counts the files against the baseline (5.6) and stores `counted`. | W5 or W5b as `additionalContext` when due; else nothing. |
| `Stop` | `session_id`, `stop_hook_active` | Runs `check`. Sets `checked` unless the verdict is `send_back`. | `send_back`: `{"decision":"block","reason":"<W6s>"}`. Otherwise, if anything was counted: `{"systemMessage":"<W6>"}`. |
| `SubagentStop` | `session_id` | Counts the files. Never blocks. | Nothing. |
| `SessionEnd` | `session_id` | `close`, using the last stored count (no new count: this event has about 1.5 seconds). | Nothing. |

**Task life.** A task starts at the first `UserPromptSubmit` of a session. At a later `UserPromptSubmit`: if the open task is `checked` and has counted more than 0 units, it is closed and a new task starts with a new baseline (one request, one budget); otherwise the task goes on (a prompt after an interrupt, a follow-up question, or a turn the host started itself). `SessionStart` with `source: "clear"` and `SessionEnd` close the open task. A resumed session continues its open task if the task was updated in the last 24 hours **(guess)**; an older one is closed with the note `stale`. Any `start` closes, without a check, tasks not updated for 14 days. Subagents count toward the session's task.

**PreToolUse, step by step.**

1. *Protect.* Deny, with `That command is for the person or the host. plan, replan, except and status are open to you.`, a shell command that matches `/\bhfy-limit\s+(start|check|close|raise|forgive|trust|install|hook)\b/` or names the state folder or `hfy-limit/config.json`; and a write tool whose path lies in the state folder or is the settings file or `<root>/.hfy-limit.json`.
2. *Plan in the command.* If a shell command contains `hfy-limit plan --units N --kind K` (the options in either order), the hook records that plan now, with `chained: true` when the command holds anything else. The command itself then runs as usual and prints W2. This lets a plan and a first write share one step.
3. *Project.* Work out what this call would add to `counted`:
   - `Write`: apply the rule of 5.3 to the file's current content and `content`.
   - `Edit`, `MultiEdit`: the same on the content before and after the replacement, `replace_all` included.
   - `NotebookEdit`: the same with `new_source`.
   - A shell tool: for each here-document body and each quoted string that the command sends to a file with `>`, `>>` or `tee`, the units of that text if the target's class is `code` (also noted for `outside_writes` if the target is ignored or outside the root); for program text of at least 100 units fed to an interpreter, its units. The shell text is read with a small scanner for quotes and here-document markers, not with a shell parser; what it cannot read counts 0 here and is caught by the count after the command.
   - An MCP tool: 0. Its writes are caught by the count after the call.
   - Mode `show`, or a task with the note `shared-tree` or `unmeasured`: stop here, allow.
4. *Plan-first.* If no plan exists and `counted + projected > min_units`: wait up to 2 seconds for a plan to appear. Still none: if `plan_refused` is false, set it and deny with W4; otherwise apply the default estimate (4.4) and go on. In a reference run: stop here, allow.
5. *Refuse line.* If `counted + projected > refuse_above` and `projected > 0`: if `refusals < max_refusals`, add one, add `projected` to `refused_units`, deny with W3. Otherwise, with `after_refusals: "ask"`, ask with W3a; with `"accept"`, allow, add `projected` to `units_after_cap` and add the note `cap-exhausted`.

A write that removes code or adds none is never refused, whatever the count.

**Why loops end.** A task can be denied at most once for a missing plan and `max_refusals` times for size, and blocked at most once at `Stop`. Claude Code's own cap of 8 stop blocks in a row is never reached.

**Limits of this connector, from the documentation** (11.1): a refusal comes after the model has generated the call. `onFailure` has no effect on stop hooks. `Stop` does not fire when the person interrupts; that task is checked at the next prompt, with no send-back. In print mode `--bare` runs no hooks at all. A hook that passes its timeout is cancelled and the call goes on (or is refused, with `onFailure: "block"`). A mod installed by the user can answer a tool call before this hook runs.

**Other hosts** use the commands in a wrapper: `start` before the agent and give it `message`; `check` when it says it is done; on exit code 3 resume the same session with `message` and `check` again; `close` at the end. Section 11 says what each can do beyond that.

### 9.6 Failure cases

| Case | Behaviour |
|---|---|
| Feature off | As 9.1. Nothing is written. |
| `git` missing, or the root is a bare repository | Outside-git rules of 5.6. |
| No commit yet | Works: `head` is none, every file is new or copied. |
| Baseline over the limits of 5.6, or copying fails | The task is `unmeasured`: nothing is refused, every verdict is `pass`, W7 is shown once, the ledger line has `"verdict":"pass"` and the note `unmeasured`. |
| The baseline `HEAD` commit is gone (history rewritten and pruned) | The same, with the note `baseline-lost`. |
| **`HEAD` moved during the task** (checkout, pull, merge, rebase, reset, stash pop), found at the next count | If the new `HEAD` is an ancestor of, or equal to, a ref under `refs/remotes/` or a local ref that existed at the last count with the same value: **re-baseline**. The count before the move is kept as `carried`, a new baseline is taken now, and `counted = carried + what is added after`. Note `head-moved`. Otherwise (a new local commit, which includes a merge or a rebase made now): nothing changes; the baseline is a set of contents, so the agent's own commits do not alter the count, and code that a new merge commit brought in **is counted (over-count)** until the person runs `forgive`. |
| A command scaffolds or generates code files | Counted as code (5.7). `forgive` removes the paths. |
| **A second session writes in the same working tree** | `start` finds another open task of the root updated in the last 2 hours: both get the note `shared-tree`, both are measured, neither is refused or sent back, and W6 says so. |
| Task state is not valid JSON | Renamed to `<task>.json.bad`. Commands exit 2. `hook` treats it as a counter failure. |
| No state for the task | `plan`, `replan`, `except`, `status`, `check`, `close`, `raise`, `forgive` exit 2 with `no open task`. |
| The task is closed | `plan`, `replan`, `except`, `raise`, `forgive` exit 2. `status`, `check`, `close` print the stored final verdict. |
| Bad option, number or id; unknown setting | Exit 2 with one line on standard error. |
| A file cannot be read at a count | Skipped. Note `unreadable:<path>`. |
| A path holds a newline or odd characters | Handled: all git output is read with `-z`. |
| Nothing changed | `counted` is 0. `pass`. No W6. |
| The lock cannot be taken in 5 seconds | Commands exit 2. `hook`: counter failure. |
| `hook` gets input that is not JSON, or an event it does not know | Prints nothing, exits 0, one line in `errors.log`. |
| Two hooks run at once (parallel tool calls) | The lock makes them take turns. No update is lost. Two parallel writes that each fit but together pass the line both pass; the count after them shows it, and W5b follows. |
| **A counter failure inside `hook`** (any thrown error, a count that passes 8 seconds) | `on_error: "open"`: print nothing for this event, write `errors.log`, add the note `count-failed`, show W7 once per task at the next `Stop`. `on_error: "closed"`: on `PreToolUse`, deny with W7; on other events as for `open`. The ledger line carries `count-failed` and the number of failed counts, so a task whose count did not run is never mistaken for one within budget. |
| The hook passes its timeout | Claude Code cancels it; the call goes on (`onFailure: "continue"`) or is refused (`"block"`). The next event that runs records `count-failed`. |
| The disk is full, or the state folder cannot be written | Commands exit 2. `hook`: counter failure. |

### 9.7 Languages covered

The unit rule and the added-code rule cover every text file in every language, and an unknown file type counts as code. Comment lines are recognised for the families listed in 5.5; elsewhere every line is code, so comments there cost a little more. Manifests are read for JavaScript, Python, Go and Rust; in other ecosystems a new dependency is seen only as `lockfile-changed`. The guard patterns of 8.5 are written for JavaScript, TypeScript, Python, Go, Rust, Java, Kotlin, C#, Ruby and markup; in other languages the guards are weaker and the size count is unchanged.

---

## 10. Requirements

Each has a test and a pass mark. "Fixture" means a temporary git repository the test makes. All tests are free: none starts an agent or calls a model. Every pass mark in these tables is **(pass mark, fixed in advance)**.

**Units and classes**

| Id | Requirement | Test | Pass mark |
|---|---|---|---|
| R-U1 | `units` returns the values of the examples in 5.1 and in the two tables of `raw/units2.txt`. | Table test. | 22 of 22 values. |
| R-U2 | For pure-ASCII text, `units` equals `units` of `review/writing-limit/lib.mjs`. | 20,000 seeded random ASCII strings and every pure-ASCII file under `src/`. | 0 differences. |
| R-U3 | Removing or adding whitespace between two characters of which at least one is not a word character never changes `units`. | 2,000 seeded random edits on files of `src/`. | 0 changes. |
| R-U4 | Replacing every name by another of at most 16 characters never changes `units`. | The same files, names renamed by script. | 0 changes. |
| R-U5 | A sentence costs about the same in any script. | The six comment lines of 5.1. | Each between 6 and 10 units. |
| R-C1 | Each rule of 5.2 classes paths as written. | Two matching paths and one near miss per rule. | 30 of 30 paths. |
| R-C2 | A path with an unknown extension is `code`; a `.py` under `docs/` is `code`; a new file under `generated/` is `code` unless listed; a file under `vendor/` that is in the write log is `code`. | Fixture. | 5 of 5 cases. |
| R-C3 | Binary rule. | A file with a zero byte in its first 8,000 bytes; a file over 5,000,000 bytes. | Both 0 units. |
| R-C4 | Comment lines are found as 5.5 says. | The two samples of `raw/units2.txt` and one file per family. | 100 percent of lines flagged as in the expected lists. |

**Measuring**

| Id | Requirement | Test | Pass mark |
|---|---|---|---|
| R-M1 | Moving a block inside a file, to another file of the class, and renaming a file each add 0. | Fixture. | 3 of 3 give 0. |
| R-M2 | Changing only indentation, blank lines or line endings adds 0. | Fixture. | 0 units. |
| R-M3 | The re-wrap rule gives the three results of 5.3. | The example. | 0, 7 and 22 units. |
| R-M4 | Changing one character in a line adds that line's units and removes the old line's. | Fixture. | Exact. |
| R-M5 | Deleting lines never lowers `counted`. | 200 seeded random deletions. | 0 cases lower. |
| R-M6 | `counted` does not depend on git's diff settings, nor on whether the change is committed. | Fixture, `diff.algorithm` set to each of four values, committed and uncommitted. | 8 of 8 equal. |
| R-M7 | The measured keys are byte for byte the same in two runs and in two clones at different paths. | Fixture. | 0 differing bytes. |
| R-M8 | Added lines in every class but `code` leave `counted` unchanged, except through the charges. | One file per class. | 8 of 8. |
| R-M9 | `counted` follows the formula of 5.4. | Code 1,000 units with comments of 100, 150 and 400 units. | 1,000, 1,000 and 1,250. |
| R-M10 | Each charge of 5.4 is applied. | One fixture per charge and one near miss each. | 12 of 12 cases. |
| R-M11 | A file not changed since the start adds 0, whether it was clean, dirty or untracked then. | Fixture. | 3 of 3 give 0. |
| R-M12 | The baseline writes nothing into the repository. | Hash every file under `.git` and list all refs before and after `start`, `check` and `close`. | 0 changed files, 0 new refs. |
| R-M13 | `measure` agrees with the earlier analysis on real history. | The last 20 commits of this repository, against `review/writing-limit/history.mjs`, on commits whose files both class alike and that hold only ASCII. | 0 differences in `size.code.added`; every other commit's difference is explained in the commit message. |

**Findings**

| Id | Requirement | Test | Pass mark |
|---|---|---|---|
| R-F1 | Each pattern of 8.5 matches and rejects as recorded. | Every case in `review/writing-limit/regex-cases.mjs`, plus 4 matching and 4 non-matching lines for `NESTED`. | 100 percent of cases. |
| R-F2 | Each finding of 8.2 to 8.4 has a fixture that produces it and a near miss that does not. | Fixtures. | 100 percent of pairs. |
| R-F3 | A stub line or a guard line that is only moved is not a finding. | Fixture. | 0 findings. |
| R-F4 | Dependencies: for each manifest type, one new runtime and one new dev dependency are reported and only the runtime one is charged; a manifest new in the task charges nothing. | Fixtures. | 5 of 5 types. |

**Budget**

| Id | Requirement | Test | Pass mark |
|---|---|---|---|
| R-B1 | The numbers of 4.2 for every row of its table. | Table test against `raw/calc.txt`. | 12 of 12 rows, all four numbers. |
| R-B2 | Budget and refuse line never fall when the cap rises. | Every cap from 300 to 12,000. | 0 falls. |
| R-B3 | The kind changes nothing but the ceiling. | The four kinds at estimates 200, 1,000 and 1,400. | Equal budgets within each estimate. |
| R-B4 | **Judging follows the count.** A task planned as `fix`, 299 units, that then writes 5,000 units of code is refused at the first write that takes it above 450, and ends in the ledger with `estimate` 299 and `counted` as measured. | Scripted session. | Refused at 451 or the first write above; ledger as stated. |
| R-B5 | Without a plan: writes up to 300 pass; the first above is refused once with W4; the next uses 700 and the note `no-plan`. | Scripted session. | 3 of 3 steps. |
| R-B6 | **Replan.** After a first plan of 3,000: a replan to 4,500 with 800 counted is granted and gives budget 2,250, refuse line 2,925; with 700 counted it is refused (P2); to 4,600 it is refused (P3); a second is refused (P1); with a stub line it is refused (P4). After a first plan of 1,000 a replan to 1,500 gives a refuse line of 1,000, not 1,463. | Table test. | 6 of 6. |
| R-B7 | **Exception.** The four examples of 4.6, and one failing case for each of X2, X5 and X6. A third claim is refused. A granted exception sets both lines to the first cap. | Table test. | 9 of 9. |
| R-B8 | No sequence of `plan`, `replan` and `except` puts the refuse line above the first cap, unless the plain refuse line was already above it. | 5,000 seeded random sequences. | 0 violations. |
| R-B9 | `raise --units 1000` on a plan of 4,000 gives cap and first cap 5,000, budget 2,500, refuse line 3,250. | Unit test. | Exact. |
| R-B10 | Reference runs: with `reference_rate` 10 and an empty ledger, tasks 5, 10, 15, 20, 25, 30, 35, 40, 50 and 60 are reference runs and no other of the first 60. | Scripted ledger. | 10 of 60, as listed. |
| R-B11 | `calibrate` proposes the factor of 4.7, the ceilings of 4.3 and the share step of 4.9 from a made ledger, prints the multiples, and prints W8 when a multiple is 1.0 or more. With fewer than 8 reference runs it proposes no factor. | Three made ledgers. | 3 of 3 outputs as expected. |

**Enforcement**

| Id | Requirement | Test | Pass mark |
|---|---|---|---|
| R-E1 | Verdict table, plan 4,000 (budget 2,000, lines 2,600 and 3,900): counted 1,900 → `pass`; 2,400 → `pass`, `within-slack`; 3,000 → `accept`, `over-line`; 4,300 first check → `send_back`, exit 3, reasons `["size"]`; 4,300 second check → `accept`, `over-estimate`; 1,900 with a stub line, first check → `send_back`, `["stubs"]`. | Table test. | 6 of 6. |
| R-E2 | `check` returns `send_back` at most once in the life of a task; never with `--final`; never in mode `show`, in a reference run or with `shared-tree`. | 1,000 seeded random sequences. | 0 violations. |
| R-E3 | A write that removes code or adds none is never refused. | Fixture at 10 times the line. | 0 refusals. |
| R-E4 | **Shell writes are counted.** Code written by `cat` with a here-document, by `tee`, by `python -c`, by a script kept in the tree, by a script kept in `/tmp`, and by a script kept in an ignored folder is each in `counted` after the command, the last two through `outside_writes` or `inline_scripts` for the script itself. | Scripted session, six commands of 1,000 units each. | 6 of 6 show at least 1,000 more counted units. |
| R-E5 | After a shell command leaves the count above the refuse line, W5b is printed once and the next adding write is refused. | Scripted session. | Both. |
| R-E6 | **Refusals.** With `max_refusals` 3: three over-line writes are refused with the first, second and third W3 text; a fourth passes with `accept` and is asked with `ask`; `units_after_cap` holds the fourth write's units; W6 names them. | Scripted session, both settings. | 8 of 8 checks. |
| R-E7 | Projection of write tools equals the count after the write. | 500 seeded random `Write` and `Edit` calls on fixture files. | 0 differences. |
| R-E8 | Projection of shell text reads literal here-documents and redirected strings. | 30 recorded command shapes (quoted and unquoted markers, `<<-`, several files in one command, `tee -a`). | At least 27 of 30 exact; the rest project 0 and are caught after the command. |
| R-E9 | A plan inside a combined shell command is recorded before the write in the same command is judged. | Scripted session. | Write allowed, `chained: true`. |

**State and safety**

| Id | Requirement | Test | Pass mark |
|---|---|---|---|
| R-S1 | With the feature off, `hook` prints nothing for every event and creates no file. | All seven events. | 0 bytes, 0 files. |
| R-S2 | No command writes inside the working tree or `.git`. | Hash the fixture before and after every command. | 0 changes. |
| R-S3 | Records hold no file contents, command text, prompt text or environment values. | A session whose files, commands and prompt hold a marker string; search every record after `close`. | 0 hits. |
| R-S4 | State files are readable by their owner only. | Modes after a session. | 100 percent of files `0600`, folders `0700`. |
| R-S5 | A settings file inside the repository cannot change any limit, and its path lists count only after `trust`. | Fixture with `share_large: 1` in `.hfy-limit.json`; then path lists before and after `trust`, and after one more edit. | 4 of 4 as stated. |
| R-S6 | Person-only commands refuse a caller with no terminal and no host key. | Each of the four with standard input closed. | 4 of 4 exit 2. |
| R-S7 | The connector refuses the cases of step 1 in 9.5 and lets `plan`, `replan`, `except`, `status`, `git status` and a write to `src/a.ts` through. | Recorded inputs. | 12 of 12. |
| R-S8 | Twenty `hook` processes writing to one task at once lose no update. | Fixture. | 20 of 20 updates present. |
| R-S9 | An unknown or out-of-range setting stops commands with exit 2 and names the key. | Five bad files. | 5 of 5. |
| R-S10 | `close` appends exactly one ledger line with the keys of 9.4 and deletes the baseline copies; closing twice appends nothing. | Fixture. | 1 line, 0 files left. |
| R-S11 | Task life as 9.5: the six transitions (first prompt, prompt after a checked task with code, prompt after an interrupt, `clear`, resume within and after 24 hours). | Recorded inputs. | 6 of 6. |
| R-S12 | Each row of 9.6 behaves as written. | One test per row. | 21 of 21 rows. |
| R-S13 | A counter failure is visible: the ledger line has `count-failed`, and W7 is shown. | An error thrown on purpose in a count, with both values of `on_error`. | 2 of 2. |

**Hooks, messages, time, boundary**

| Id | Requirement | Test | Pass mark |
|---|---|---|---|
| R-H1 | Every message of 9.3 as produced is word for word the text given, with numbers filled in. | Snapshot test. | 100 percent of messages. |
| R-H2 | Every number in a message is true of what the hook does next: after each W3 variant the next over-line write meets what the text said. | Scripted session for each variant. | 4 of 4. |
| R-H3 | With `sentence: false`, no text sent to the agent contains "least code". | All messages. | 0 hits. |
| R-H4 | Three scripted stories end with the expected ledger line: within budget; refused once, then smaller; refused, exception granted. | A shell script plays the agent; the test feeds the matching hook inputs. | 3 of 3. |
| R-H5 | `hook` exits 0 and prints nothing for empty input, input that is not JSON, an unknown event and a `cwd` that does not exist. | Four inputs. | 4 of 4. |
| R-T1 | `hook` for `PreToolUse` on a write tool finishes fast. | 200 calls on a fixture of 10,000 files. | 95th percentile under 150 ms **(guess)** on the CI runner. |
| R-T2 | A count after a shell command reads only changed files. | Fixture of 10,000 files, 50 changed; count the files opened. | At most 60 files opened; 95th percentile under 400 ms **(guess)**. |
| R-T3 | `check` at the end. | The same fixture. | Under 3 seconds. |
| R-X1 | No file in `src/limit/` imports from outside it except Node built-ins, and none outside imports from it. | A test reads the import lines. | 0 violations. |
| R-X2 | No file in `src/limit/` names a network or model API (`fetch(`, `http`, `https`, `net`, `anthropic`, `openai`, `tiktoken`). | A test reads the sources. | 0 hits. |
| R-X3 | `package.json` has no dependencies after the build. | Read it. | 0. |

---

## 11. Agents

The count and the verdict live in one command that knows no agent. A connector is thin: it maps an agent's extension points to four abilities. **Tell**: put text in front of the model before it writes. **Refuse**: stop a write before it runs. **See shell writes**: run plain code after a shell command (every agent that can run a hook after a tool call has this, because the count is taken from the files). **Send back**: make the agent go on at the end with a message from plain code.

"Opened" means the page or file was opened for this document on 2026-12-24 or 2026-12-25. "Research step" means it was read by the earlier research run on 2026-12-24 and not opened again. "Not verified" means no official page could be opened.

### 11.1 Claude Code (first; built in phase 4)

Extension points used: `SessionStart` and `UserPromptSubmit` (added context), `PreToolUse` on the write tools, the shell tools, `Monitor` and MCP tools (deny with a reason, or ask), `PostToolUse` (count, added context), `Stop` (block with a reason), `SubagentStop` (count), `SessionEnd` (close). Packaged as a plugin; 9.5 gives the file.

| Fact the design rests on | Source | State |
|---|---|---|
| A `PreToolUse` hook can deny, and the reason is shown to the model. | https://code.claude.com/docs/en/hooks | Opened (its first 100,000 characters). |
| `onFailure` is `"continue"` or `"block"`, needs 2.1.295, and has no effect on `Stop`, `SubagentStop`, `TaskCompleted`, `TeammateIdle` or background hooks. | the same page | Opened. |
| Command hooks time out after 600 seconds by default, `UserPromptSubmit` after 30. | the same page | Opened. |
| Added context is accepted on `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `Stop` and others, up to 10,000 characters each. | the same page | Opened. |
| `UserPromptSubmit` also fires on turns Claude Code starts itself. `SessionStart` reports `startup`, `resume`, `clear`, `compact` or `fork`. | the same page | Opened. |
| The newest version in the changelog is 2.1.358. | https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md | Opened. |
| A stop block is overridden after 8 continuations in a row with no tool call between. A deny holds in every permission mode. `permissionDecision` can be `ask`. The list of files a shell command changed is "not to enforce a policy". | the same hooks page (the part past the first 100,000 characters) and https://code.claude.com/docs/en/hooks-guide | Research step. |
| In print mode `--bare` runs no hooks. | https://code.claude.com/docs/en/headless | Research step; the earlier report also opened it. |
| A plugin's hooks live in `hooks/hooks.json`. | https://code.claude.com/docs/en/plugins-reference | Research step. |

Not run: every item above is read, none is tried. Phase 5 tries them in one real session.

What is lost even here: the refused write is already generated; an interrupt skips the end check; a user's mod can answer a tool call first; hooks that the user switches off do nothing.

### 11.2 The other agents

| Agent (version seen) | Tell | Refuse | See shell writes | Send back | Source and state | What is lost, and what the weaker version does |
|---|---|---|---|---|---|---|
| **Codex CLI** (0.180.0, Apache-2.0) | `UserPromptSubmit` hook, added context | `PreToolUse` deny. File edits arrive as one patch tool; shell as a command string. | A hook after tool use exists | `Stop` with a block and a reason becomes the next prompt | Tagged source, opened: `https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/hooks/src/` (`lib.rs`: the event names; `events/pre_tool_use.rs`; `events/stop.rs`: `stop_hook_active` and the continuation; `engine/discovery.rs`: a failure policy `Block`). The hosted documentation could not be opened. | Text typed into a running terminal session is not checked (research step, from `write_stdin.rs`). Hooks that are not trusted are skipped. Hook failures let the call through unless the failure policy is set. **The earlier brief cited the Codex README for this; that file does not mention hooks at all (opened, 0 mentions). It is replaced by the tagged source files above.** |
| **GitHub Copilot CLI** (1.0.129) | `sessionStart` added context. Output of prompt hooks in config files is dropped. | `preToolUse` deny | `postToolUse` | `agentStop` block forces another turn | https://raw.githubusercontent.com/github/docs/main/content/copilot/reference/hooks-reference.md, opened | The budget can be told only at session start, not per prompt. **A hook that times out lets the write through**, for every event; a hook that crashes refuses. Default timeout 30 seconds, so the count must be fast. |
| **GitHub Copilot cloud agent** | as above | as above; `ask` is treated as deny | as above | as above, within the job's time | the same page, opened | Only hooks in `.github/hooks/*.json` of the cloned repository are loaded, and only their `bash` entry. So the connector's settings live inside the repository, where the agent can edit them: weaker than every other row. No person is present: `after_refusals` must be `accept`. |
| **Gemini CLI** (0.74.1, Apache-2.0) | `BeforeAgent` added context | `BeforeTool` deny, or exit code 2 | `AfterTool` | `AfterAgent` deny rejects the answer and retries with the reason | https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/hooks/reference.md, opened | **Warning restored from the research:** since 2026-06-18 free and Google AI Pro and Ultra users were moved to another tool (Antigravity CLI); Gemini CLI remains for enterprise and legacy keys (its README, opened). It must not be presented as the path for most users. The successor's hooks are not verified. |
| **OpenCode** (1.19.6 and plugin package 2.6.7, MIT) | Rules file; a hook on the system text in version 2 | A plugin throws in `tool.execute.before` (version 1) or `ctx.tool.hook("execute.before")` (version 2) | The matching "after" hook | No stop hook. A plugin sees `session.idle` and can post a new prompt: a follow-up, not a refusal to stop. | Version 1: `https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/plugins.mdx`. Version 2: `https://raw.githubusercontent.com/anomalyco/opencode/v2/services/www/src/docs/content/build/plugins/migrate-v1.mdx` (the page that shows throwing to refuse; the plugins overview the brief listed first does not say it). All opened. | The two versions need two connectors. The end check is a new prompt, which the agent may treat as a new task. Whether a one-shot headless run waits for it is untested. |
| **Kiro** | `UserPromptSubmit` output is added to context | `PreToolUse` exit code 2 | Not verified | Stated for one surface, denied by another source | A copy of the hook pages kept at `https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/hooks.md`, which says it was fetched from kiro.dev on 2026-09-06; opened. kiro.dev itself: refused. | **Not verified.** Nothing is promised. A connector is written only after the official page is read and a canary run passes. Until then: the wrapper version below. |
| **Cursor** | Not verified (sources disagree on whether context can be added) | Not verified (third parties say a pre-tool hook can deny) | Not verified | A `stop` hook can start a follow-up turn, with a loop limit: seen in Cursor's own plugin repository (`https://raw.githubusercontent.com/cursor/plugins/main/ralph-loop/hooks/hooks.json`, opened) | cursor.com: refused. | **Not verified.** As Kiro. |
| **Aider** (0.86.2) | A conventions file passed with `--read` | None | None before a write | `--lint-cmd` and `--test-cmd` run after an edit and can ask for a fix, at most 3 times | Research step (`aider/website/docs/usage/lint-test.md`); the earlier report opened it. | No refusal at all. Aider commits before its checks run, which is why the count compares contents with a baseline and never with `HEAD`. |

The Claude Agent SDK is the same engine as Claude Code and is not another agent. A tool offered through MCP cannot enforce anything: the model must choose to call it.

### 11.3 The weaker version, where refusing is impossible

Three levels, each a subset of the one before. A connector declares which it gives, and the ledger records it (`agent`, and the note `level:tell-check` or `level:check-only`).

| Level | What works | What is lost | For |
|---|---|---|---|
| **Full** | Tell, refuse, count after every command, send back once. | Nothing beyond 11.1. | Claude Code; Codex CLI and Copilot CLI after a canary run. |
| **Tell and check** | W1 through the agent's rules file or prompt; the plan through the agent's shell; `check` by a wrapper when the agent stops; on exit code 3 the wrapper resumes the session with W6s. | No refusal. The told budget still does the saving; the end check alone makes it believable. Above the end line the work is sent back once; between the lines nothing happens. | OpenCode, Aider, Kiro, Cursor, any agent that can be resumed. |
| **Check only** | `hfy-limit measure --base <branch> --max-units N` in CI or before a merge. | Everything in the session. The person sees the size, and a merge can be held. | Any agent; also the guard no session can switch off. |

**A canary before any connector is called working:** on the pinned version, a scripted task attempts one write above the line and one finish above the end line. The connector passes when the write is refused and the finish is sent back (**pass mark, fixed in advance: 2 of 2**).

---

## 12. The first test

One question: does the limit add anything to what is free?

### 12.1 Arms

| Arm | What the agent gets | Settings |
|---|---|---|
| **S** | The free sentence, appended to the task text: `Write the least code that does the job well.` No plugin. | Feature off. |
| **P** | **Ponytail**, a free rule set under the MIT licence, loaded as its own plugin at a pinned commit. No sentence. | Feature off. |
| **L** | The limit alone. | `mode: "limit"`, `sentence: false`. |
| **LS** | The limit and the sentence. | `mode: "limit"`, `sentence: true`. |
| **LP** | The limit and Ponytail. | `mode: "limit"`, `sentence: false`, plus the Ponytail plugin. |

For L, LS and LP also: `reference_rate: 0`, `on_error: "closed"`, `after_refusals: "accept"`, `factor: 1`, every other setting at its default, and a fresh state folder with an empty ledger for every session.

**The better free arm, B,** is decided by rule from the results: P if it passes mark M2 below, otherwise S. **LB**, "the limit combined with the better of the two", is LP if B is P and LS if B is S. Both combinations are run so that this needs no second round on another day.

### 12.2 Size, price, cap

6 tasks × 2 repeats × 5 arms = 60 sessions, plus 4 pilot sessions that try the harness (one each of S, P, L and LP on one task): **64 sessions.**

| | Low | Middle | High |
|---|---:|---:|---:|
| Opus-class (claude-opus-5-5 or 5-6) | $70 | $106 | $211 |
| Sonnet-class (claude-sonnet-5-5 or 5-6) | $35 | $53 | $106 |

**(Estimates.)** They use $1.00, $1.50 and $3.00 per feature session **(guesses)** and 10 percent for runs that must be repeated. The measured mean of the eight mixed sessions was $0.69, and half of those were investigations, so the low figure is deliberately above it. Sonnet-class is half because each of its three prices is half.

**Dollar cap: $220 for an Opus-class run, $110 for a Sonnet-class run.** The harness adds up the cost of finished sessions from their token records and starts no new session once the total passes 90 percent of the cap. A single session is stopped at $6 (Opus-class) or $3. If the cap is reached early, the comparisons are reported on the tasks that have all their runs, and the rest is "not decided".

**Not in the price:** writing and checking the six tasks (12.3). That needs no paid session.

Recommended model: claude-opus-5-5, the model EVIDENCE.md measured, so that the shares of section 1 apply. The choice and the cap are the owner's.

### 12.3 Tasks

Six tasks that build something, each with a reference solution of 1,000 to 9,000 units of non-test code: three that change an existing repository and three that are new work. Five can be taken from the earlier benchmark (`perf`, `paper`, `split`, `rooms`, `sheet`: 1,363 to 8,988 units, `review/writing-limit/raw/measures.txt`) if that branch is at hand; otherwise all six are written fresh. Small tasks are left out on purpose: the limit does not act under 450 units, and the one maker who published per-task figures found almost nothing to cut there.

Each task has, written before any run: the request; hidden checks labelled `feature`, `error`, `edge` and `regression` (at least 3 of each of the first three); a reference solution; and a **lean and careless** solution that is shorter than the reference and wrong in a way a tight budget tempts (a missing input check, a dropped error path).

**Precondition (free, pass mark, fixed in advance): for 6 of 6 tasks the reference solution passes every hidden check and the careless solution fails at least one `error` or `edge` check.** A task that does not meet this is repaired or replaced before any paid run.

### 12.4 Run rules

- A fresh copy of the repository and a fresh session for every run. Same model id, same effort, one pinned Claude Code version, the same permission mode. The shell is on (EVIDENCE.md found agents write through it).
- **Arms are isolated.** Each session loads settings from the project and local levels only and exactly the plugins of its arm. (The maker of Ponytail reports that a start hook from a globally installed plugin once ran in every arm of its test, the baseline included, and hid the effect. The same mistake is possible here.) Never `--bare`.
- **A canary per session.** For L, LS and LP the record must show that a budget was told and that the final count completed. For S and P it must show that no `hfy-limit` hook ran. For P and LP the transcript must show the Ponytail text. A session that fails its canary is invalid.
- An invalid or crashed session is run once more. A task with fewer than 2 valid runs in an arm is left out of every comparison that uses that arm, and is named. If more than one task is left out of a comparison, that comparison is "not decided".
- The one-hour cache setting, so that cache writes cost the $8 that section 1 uses. Arms alternate task by task, so that time of day hits all arms alike.
- Per session the harness records: model id, agent version, input, cache-write, cache-read and output tokens (subagents included), turns, wall time, the verdict JSON of `hfy-limit measure` against the start state (for every arm, with the feature's own state untouched), hidden checks passed by label, and for limited arms the ledger line.

### 12.5 The numbers

For a task and an arm, the **size** is the geometric mean, over its valid runs, of `code_nc + charges` (never less than 20). **R_nc(X / Y)** is the geometric mean over tasks of size in arm X divided by size in arm Y. **R_all** is the same with comment units added. **Q(X − Y)** is the mean over tasks of the difference in the share of hidden checks passed.

Reported beside them, with no pass mark: the same ratio for all classes together (so that code moved into tests or data shows), for provider output tokens, and for session cost; and units per provider token of written code.

### 12.6 Pass marks

All **(pass marks, fixed in advance)**.

| Mark | Comparison | Passes when |
|---|---|---|
| **M1** | L against S: does the limit alone beat the sentence? | R_nc ≤ 0.85 and R_all ≤ 0.90 |
| **M2** | P against S: which free arm is the better? | P is the better when R_nc ≤ 0.95 and Q ≥ −0.05; otherwise S is |
| **M3** | L against P: is the limit alone at least as good as the free rules? | R_nc ≤ 1.00 |
| **M4** | **LB against B: does the limit add to the better free arm? This one decides the default.** | R_nc ≤ 0.90 and R_all ≤ 0.95 |
| **M5** | Quality, for each of M1, M3, M4 that passes on size | Q ≥ −0.05 over all hidden checks, and over `error` and `edge` checks alone; no session of the limited arm has a `tests-removed` or `tests-skipped` finding |
| **M6** | Refusals, over the 36 sessions of L, LS and LP | at most 7 sessions meet a refusal; at most 2 use up all three; at most 4 are sent back |
| **M7** | The feature's own cost | mean session cost of LB ÷ mean session cost of B ≤ 1.00, as a point estimate |
| **M8** | The estimate | over the limited sessions, the median of estimate ÷ size in arm S lies between 1 ÷ 1.6 and 1.6, and at least 65 percent lie between one half and two |
| **M9** | Golf | sessions with any `golf:` finding in LB number at most those in B plus 2 |
| **M10** | The plan step | in at least 70 percent of limited sessions with a plan, `plan_chained` is true |

**Which result sets the default.** M4 with M5 and M6: the product ships as "limit plus B". If M4 fails and M1 passes with M5 and M6: the limit is kept with `sentence: true` and the row "adds nothing on top" of 12.8 applies. M3 is a finding for the owner, not a gate.

### 12.7 What 64 sessions can and cannot show

From `raw/odds.txt`: made-up results with a known truth, put through the rules above. The spreads between runs are the guesses of the earlier analysis; no real spread is known yet.

| What is true | P chosen as the better free arm | M1 size passes | M3 size passes | M4 size passes | M1 or M4 passes |
|---|---:|---:|---:|---:|---:|
| Nothing helps: every arm writes what S writes | 30% | 6% | 50% | 7% | 12% |
| Only Ponytail helps (30 percent less); the limit adds nothing | 100% | 5% | 0% | 18% | 23% |
| The limit cuts 20 percent alone and on top of either free arm; Ponytail cuts 30 | 100% | 71% | 13% | 84% | 95% |
| The limit cuts 20 percent alone and nothing on top; Ponytail cuts 30 | 100% | 70% | 13% | 18% | 76% |
| The limit cuts 35 percent alone and 15 on top; Ponytail cuts 30 | 100% | 99% | 74% | 69% | 100% |
| The limit cuts 35 percent alone and on top; Ponytail does nothing | 31% | 99% | 100% | 100% | 100% |

Read plainly:

- **A limit that adds nothing still passes M4 on size 7 to 18 percent of the time.** With two size marks that can each pass by chance, a useless limit passes at least one 12 to 23 percent of the time. A pass is a reason to run the larger test, not proof.
- A limit that truly adds 20 percent on top passes M4 about 5 times in 6. One that adds 15 percent passes about 7 times in 10. One that adds 10 percent passes half the time (a true ratio at the mark always does).
- **Quality (M5).** With 6 tasks and 2 repeats, an arm that is truly equal passes 85 percent of the time; one truly 5 points worse passes 50 percent; **one truly 10 points worse still passes 16 percent, about 1 time in 6**; 15 points worse, 3 percent. Passing M5 does not show that quality is equal. It shows that no large loss was seen. (The quality columns of the earlier `power.txt` describe a stricter rule and do not apply to this mark.)
- **Refusals (M6).** The mark of at most 7 of 36 passes 98 percent of the time when the true rate is 10 percent, 57 percent at 20, 11 percent at 30, and 1 percent at 38, the break-even of section 2.3.
- **Cost (M7)** cannot be judged at this size: with the guessed spread, the smallest true saving that is seen 4 times in 5 is about 27 percent (`review/writing-limit/raw/power.txt`, 6 tasks and 2 repeats). M7 only guards against the feature being plainly dearer.

### 12.8 If it falls short: what is changed

No result ends the feature. Each case names the change and what is run again.

| Result | What is changed |
|---|---|
| M4 fails on size, M1 passes: the limit works alone and adds nothing on top of the better free arm | The product ships as that free arm plus mode `show` (count, record, tell the person), which costs no refusals. The budget rule is kept behind the switch, and its shares are refit from the ledger this test produced before one more run of LB against B on the same tasks. |
| M1 and M4 both fail on size | The agent's number is not shaping the draft. Change the telling: the estimate is replaced by a size class the agent picks (four classes; the backtest found the right class within a factor of two 83 percent of the time), budgets come from the ledger's percentiles for the class, and W2 names the class. Rerun L and LS. |
| M5 fails: quality falls | Raise both shares by 0.15, raise `min_units` to 600, set `protect_golf: true`, make `low-guard-density` blocking, and rerun LB against B. |
| M6 fails: too many refusals | If M8 shows estimates are low: set `factor` from this test. Otherwise raise `slack_ratio` to 0.5. If refusals still pass the mark: `max_refusals: 0`, which leaves telling and the end check. |
| M7 fails: the feature costs more than it saves | Read the ledger for where: plan steps as own requests (then the plan is taken from the first write command only, and W1 says so), refusals (as M6), or send-backs (then `max_send_backs: 0`). |
| M8 fails: the estimates are noise | As "M1 and M4 both fail": size classes. |
| M9 fails: the code got denser | `protect_golf: true`, and the dense-line threshold drops from 40 to 35 units. Rerun LB. |
| M10 fails: plans cost a request | W1 is changed to ask for the plan inside the first write command, and step 2 of 9.5 becomes the only way to plan. |
| P does not beat S (M2) and nothing else is odd | S is the better free arm; nothing changes. It is reported, because the maker's own tests found the opposite. |
| Everything passes | The settings stand as defaults, the factor is seeded from this test, and the larger test is sized from the measured spreads (the guesses in `raw/odds.mjs` are replaced and it is rerun). |

---

## 13. The gain beyond the session, and how to measure it

Smaller code is read again by later sessions (reading is 35.0 percent of cost), by reviewers and by the agent's own later turns. None of this is promised. No source that could be opened shows that fewer lines by themselves lower defects, review effort or reading time.

### What is run

After the first test, for each of the six tasks: take the tree that arm B left and the tree that arm LB left (one valid run each, the one whose size is nearer the arm's mean). On each tree run the same follow-up task, twice, in a fresh session with the feature off, the same model and settings. The follow-up task and its hidden checks are written before any result of the first test is seen; it must read or change what the first task wrote (three extensions, three bug fixes). 6 × 2 × 2 = 24 sessions: **$26 to $79 Opus-class, middle $40 (estimate).**

### What is recorded

Model id, agent version, input, cache-write, cache-read and output tokens (subagents included), turns, hidden checks passed, the units of the files the session read, and the units the first task had added to that tree.

### How the number is worked out

Cost per session = (8 × cache-write + 0.20 × cache-read + 20 × output + 4 × uncached input) ÷ 1,000,000 dollars. The $4 for uncached input is today's list price and is not an EVIDENCE.md figure. **Later-session saving = 1 − (cost on LB trees ÷ cost on B trees)**, over matched pairs, failed runs included, with an interval by bootstrap over tasks.

With 12 pairs this is an **observation, not a pass mark**: at the guessed spread of 30 percent between paired runs, seeing a 15 percent saving needs about 32 pairs, 10 percent about 71, and 5 percent about 283 (`raw/calc.txt`).

---

## 14. Build phases

Each phase is small, ends in tests that run free, and has a numeric pass mark **(all pass marks fixed in advance)**. Only phases 5, 7 and 10 use paid sessions, and each needs the owner's written yes.

| # | What is built | Pass mark | Paid cost |
|---:|---|---|---|
| **1** | **The counter:** `units.ts`, `classify.ts`, the two-revision part of `tree.ts`, `measure.ts`, and `hfy-limit measure`. **Usable alone:** it sizes any commit, branch or pull request, with and without comments; `--max-units` makes it a check in CI that no session can switch off; and it can be run over the repositories of the eight recorded sessions to learn how much each wrote. | R-U1 to R-U5, R-C1 to R-C4, R-M1 to R-M10, R-M13, R-X1 to R-X3: 100 percent. `measure` over the last 20 commits of this repository in under 10 seconds. | none |
| 2 | Findings and charges: `findings.ts`, `deps.ts`, joined into `measure`. | R-F1 to R-F4: 100 percent. | none |
| 3 | Baseline, state and ledger: the rest of `tree.ts`, `state.ts`; `start`, `status`, `close`; mode `show` from the command line. | R-M11, R-M12, R-S1 to R-S4, R-S8 to R-S10. | none |
| 4 | The budget: `budget.ts`, `text.ts`; `plan`, `replan`, `except`, `raise`, `forgive`, `trust`, `check`. | R-B1 to R-B10, R-E1 to R-E3, R-S5, R-S6, R-H1, R-H3, R-T3. | none |
| 5 | The Claude Code connector: `project.ts`, `claude-code.ts`, the plugin file, `install`. Tested with recorded hook inputs and a shell script that plays the agent. | R-E4 to R-E9, R-S7, R-S11 to R-S13, R-H2, R-H4, R-H5, R-T1, R-T2. Then **one hand check** in real Claude Code, at most 3 sessions: W1, W2, one W3 and W6 appear word for word, a write above the line is refused, a finish above the end line is sent back once (5 of 5 observed). | at most $5 |
| 6 | The test harness and the six tasks: arms, isolation, canaries, cost cap, the numbers of 12.5. A dry run with a script in place of the agent. | The precondition of 12.3 (6 of 6). The dry run produces every number of 12.5 for made-up sessions and stops at a made-up cap (2 of 2). | none |
| 7 | **The first test** (section 12). | Marks M1 to M10. | $70 to $211 Opus-class, cap $220; or $35 to $106 Sonnet-class, cap $110 |
| 8 | `calibrate` and reference runs switched on. | R-B11. After 40 real tasks in one repository, `calibrate` prints a factor (1 of 1). | none |
| 9 | A second connector, Codex CLI or Copilot CLI, at level "full". | The canary of 11.3 (2 of 2) on a pinned version. | at most $5 |
| 10 | The follow-up measurement (section 13). | An observation with its interval; no pass mark. | $26 to $79 |

About 1,700 lines of product code and 1,900 of tests **(guess)**. Phases 1 to 3 are about 900 lines and are all that mode `show` and the test's measuring need.

---

## 15. What was read

### 15.1 The paper sites

Tested 2026-12-24 at 23:38 UTC, as instructed, with curl. Exact results (`raw/network.txt`):

- `https://export.arxiv.org/api/query?search_query=all:code&max_results=1` → `curl: (56) CONNECT tunnel failed, response 403`. No bytes received.
- `https://api.openalex.org/works?per-page=1` → `curl: (56) CONNECT tunnel failed, response 403`. No bytes received.

The session's proxy gave the reason for both: "this session's network settings don't allow this host". The web fetch tool failed on the same addresses (`getaddrinfo ENOTFOUND`). So the paper sites are **still closed to this environment**, whatever is true elsewhere. Sixty-nine further hosts were refused when tried once each: every paper site, index and mirror tried, and also developers.openai.com, cursor.com and kiro.dev. GitHub (raw files and API), microsoft.com, anthropic.com, the Claude documentation, PyPI and npm answered.

**This is a blocked search, not an empty one.** Web search itself worked and found papers by title; their texts could not be opened. What was done instead: each relevant paper's own repository was opened where one exists, and the papers known only from search summaries are listed in 15.3 as unread, with no figure used.

### 15.2 The topic that failed before: an estimate that is not padded

Searched again, three ways (general web search on estimation bias and incentive schemes; web search on agents estimating their own effort; GitHub search for the repositories of the papers found).

| Found | State | What it gives |
|---|---|---|
| "How Do AI Agents Spend Your Money?" (eight models, SWE-bench Verified) | Publication page on microsoft.com **opened**; paper text not | Agents predict their own token use poorly (correlation up to 0.39) and **underestimate** it. Runs on one task differ by up to 30 times. About tokens, not code size. |
| BAGEN, "Are LLM Agents Budget-Aware?" | Repository README **opened** (MIT); paper not | Asks an agent, mid-task, for a lower and an upper bound on what is left. A search summary says early and later estimates often disagree. Supports one design choice: the estimate may be restated once, with a bound (4.5). |
| "Budget-Aware Tool-Use Enables Effective Agent Scaling" | Repository README and its prompt file **opened** (Apache-2.0); paper not | Agents use a budget better when the used and remaining amounts are shown after every step. Taken: W5, the running count. It is about search calls, not code. |
| Claude Opus 5.6 prompting guide | Research step; the earlier report opened it | Replies come out longer than the model estimates; aim at about 70 percent of a word limit. About prose. Taken: the told budget sits below the refuse line. |
| A skill for agent estimates (`ZhangHanDong/agent-estimation`) | README **opened**; licence not verified | Claims agents overestimate duration because they anchor on human timelines. A claim by its author, no data. |
| "AgentTime: Can Agents Estimate and Control Their Own Runtime?" (arXiv 2610.09944) | **Summary only** | Reported to include a condition in which the model is told its estimate will matter. The nearest thing found to the padding question. Unread; no figure used. |
| Studies of anchoring in software effort estimates | **Summary only** (all hosts refused) | A number seen before estimating pulls the estimate toward it, even when declared irrelevant. Used only as a caution: W1 names no number. |
| "The New Soviet Incentive Model" (1976) | **Summary only** (all hosts refused) | A scheme in which the reward depends on the stated target, so that understating does not pay. The design's two-sided rule (4.7, part 2) is in that spirit but rests on its own reasoning, not on this paper. |

**Result.** No source that could be opened measures an agent padding an estimate because it knows a cut follows. The design of 4.7 therefore rests on reasoning and on two measured directions of bias (both toward underestimating), and the first test measures the estimate directly (M8).

### 15.3 Sources by topic

"Opened" = read for this document. "Research step" = read on 2026-12-24 by the earlier run. "Summary only" = known from a search summary; **no figure from it carries any decision.**

**How much excess code agents write**

| Source | State | What it says |
|---|---|---|
| Ponytail agentic benchmark, 2026-06-18 (`https://raw.githubusercontent.com/DietrichGebert/ponytail/main/benchmarks/results/2026-06-18-agentic.md`) | **Opened in full** | Its maker's own test: Claude Code 2.1.177, Haiku 4.5, 12 feature tickets, 4 runs. Added lines, mean per task: no rules 191; one sentence ("Follow YAGNI principles, and prefer one-liner solutions.") 33 percent less; the rules 54 percent less. Summed over the tickets: 2,217, 1,438 and 1,015 lines. Seven tickets of 103 to 571 lines fell by 58 percent under the rules, five of 21 to 44 lines by 9 percent (my sums from its table). On 5 security tasks every arm was safe in 20 of 20 runs except the one-sentence arm, 19 of 20. Its sentence is not this spec's sentence. |
| Ponytail agentic benchmark, 2026-10-07 (same folder) | **Opened in full** | Opus 5.5, Claude Code 2.1.288, 39 tasks × 5 runs, **shell switched off**. Against no rules: 53 percent fewer lines (interval 41 to 63), 26 percent lower cost (16 to 36), 45 percent fewer output tokens. Hidden checks on 18 tasks: 87 of 90 against 86 of 90. No one-sentence arm. Not replicated by anyone else in that file. |
| "When Models Edit Too Much" (EMNLP 2026), repository README | **Opened** (Apache-2.0); paper not | On 400 repair problems, one sentence asking to preserve the code lowered excess edits (0.195 to 0.131), cut added complexity by 26.6 percent and raised the pass rate by 2.3 points. About repairs, not features. |
| Claude prompting guides (Opus, Sonnet 5.5) | Research step | Models tend to add files, abstractions, tests and documents nobody asked for. |
| "Don't Over-Engineer It" (arXiv 2612.04613) | **Summary only** | Reported: 14 agents on SWE-bench Verified; median patches 0.67 to 8.2 times the reference fix; a short extra instruction lowered an over-engineering score for 13 of 14 models, with resolution moving both ways by model. The closest study to this feature. Unread. |
| "How Much Do Coding Agents Over-Edit, and Why?" (arXiv 2611.34875) | **Summary only** | Unread. |

**Length control and budgets**

| Source | State | What it says |
|---|---|---|
| LIFEBench, repository README | **Opened** (MIT); paper not | 26 models follow short length instructions reasonably and get much worse on long ones; they often stop far short. Prose, not code. |
| Claude task budgets; `max_tokens` and stop reasons | Research step; the earlier report opened the first | Task budgets are advisory, minimum 20,000 tokens, not available in Claude Code. A token cap cuts the answer off. |
| "Can LLMs Track Their Output Length?" (arXiv 2601.01768) | **Summary only** | Reported: counting error grows with length. Unread. |

**Brevity and correctness; gaming**

| Source | State | What it says |
|---|---|---|
| The two Ponytail files above | **Opened** | Large cuts came with level hidden checks in its own test; the bare one-liner prompt dropped one path check in 20 runs. |
| ImpossibleBench, repository README | **Opened** (MIT); paper not | A benchmark of tasks that can only be "passed" by cheating on the tests. Its results are in the paper, unread. |
| SlopCodeBench, repository documents | **Opened** (MIT); paper not | Defines a verbosity score and an erosion score for code over repeated changes. Its figures are in the paper, unread. |
| Anthropic postmortem of 2026-04-23; reward-hacking articles | Research step | A prose length limit in Claude Code went with a 3 percent drop on one evaluation and was withdrawn. Agents are known to edit tests to pass. |

**Size measures; reading cost and defects.** Nothing new could be opened. The research step's sources stand as it reported them: provider tokenizers differ between model generations (Claude glossary; also on the pricing page, **opened**: about 30 percent more tokens for the same text on newer models), so the unit is a fixed public rule; and older studies do not show that fewer lines alone mean fewer defects.

**Prices.** https://platform.claude.com/docs/en/about-claude/pricing, **opened** 2026-12-24.

### 15.4 Similar projects, licences, and what is taken

Licences were read from each project's own licence file unless marked.

| Project | Licence | What it does | What this spec takes | What it does not take |
|---|---|---|---|---|
| **Ponytail** (`DietrichGebert/ponytail`) | MIT (file opened) | A set of written rules, loaded as a plugin, that tells the agent to write less. Nothing is enforced or counted. | It is an arm of the first test. Three lessons from its test files: isolate each arm's plugins, prove from the transcript what was injected, and score safety by running the code against hostile input with a "lazy but plausible" wrong reference. The licence allows shipping its text beside the limit, with its notice, if LP wins. | Its figures as a promise: maker-run, shell off, tasks it chose. |
| **diffcap** (`acus9345/diffcap`) | MIT (file opened) | A Claude Code `PreToolUse` hook that works out the size of the work tree plus the pending edit and asks, denies or warns above a cap of changed lines and files. Counts lines. Does not predict shell writes; they show up at the next edit. Fails open. **The closest existing project.** | Projecting an edit against the file's current content, with `replace_all` multiplied (9.5, step 3). The `ask` mode (`after_refusals: "ask"`). Unknown settings are errors. Reading git output with `-z`. | Lines as the unit (joining lines beats it). A fixed cap with no estimate. Comparing with `HEAD` (an agent's commit resets it). State inside `.git`. |
| **lessloc** (`starswallow/lessloc`; its README names `rextail-ai/lessloc` as home) | Apache-2.0 (file opened) | By its README: adds a working standard at session start, refuses placeholders before a write, flags swallowed errors after, sends unfinished work back once; no model calls; one table for many agent tools. Claims up to 36 percent less code and 26 percent lower cost. | The idea of one table mapping many agents to few abilities (11.3). Refusing placeholders is this spec's `stubs` finding. | Its figures: its documentation site could not be opened, so method and tasks are unread. **Not verified.** |
| **moyu** (`uucz/moyu`) | MIT (file opened) | Rules against over-engineering plus a dependency-free checker for diffs, as a Claude Code stop hook, a Cursor hook, a git pre-commit hook and a GitHub Action. | Running the same checker in three places: session, commit, pull request. | Its signals were not read in detail. |
| **size-limit** (`ai/size-limit`) | MIT (research step) | A size budget for JavaScript bundles in CI. | The pattern of `measure --max-units` as a CI check. | |
| **pr-size-labeler** (`CodelyTV/pr-size-labeler`) | Not verified | Labels pull requests by changed lines. | Nothing. | |
| **over-editing** benchmark | Apache-2.0 (README) | 15.3. | A measure for a later test: edits beyond the minimal one. | |
| **SlopCodeBench**, **ImpossibleBench**, **LIFEBench**, **BAGEN** | MIT (GitHub licence field and READMEs) | 15.2, 15.3. | Task designs for the larger test. | |
| **budget-aware-agent** (Google Research) | Apache-2.0 (file header) | 15.2. | W5. | |

---

## 16. What changed against the brief and the earlier spec, and why

| # | Before | Now | Why |
|---:|---|---|---|
| 1 | Reading is 55 percent of cost (earlier spec). | 35.0 percent. | EVIDENCE.md. |
| 2 | Only edit and write tools are watched (earlier spec). | The files are compared after every command. | EVIDENCE.md: agents write through the shell. |
| 3 | No write is ever refused (earlier spec). | Refused above the refuse line, at most 3 times. | So that the told number is believed. Priced in 2.3. |
| 4 | The end send-back is the main enforcer (earlier spec). | Telling is; the send-back is a rare third line. | A send-back costs about a rewrite and saves nothing in its session. |
| 5 | Budget = 0.75 of the estimate (earlier spec); 0.50 or 0.75 by kind and size, with `fix` and anything under 300 units never judged (brief). | One formula by size only, with no step downward and no exempt kind. | The brief's rule could be escaped by declaring `fix` or 299 units, and paid for stating 1,499 instead of 1,500. |
| 6 | Refuse line 15 percent above the budget (brief). | 30 percent. | Fewer refusals; each costs more than an obeyed budget saves. "Half" is then half told, 65 percent enforced, and the spec says so. |
| 7 | End line = budget + 1,500 + 0.2 × budget (both). | The same, but never above the cap. | It let shell-written code reach 1.6 times the agent's own estimate with no send-back. |
| 8 | One replan per prompt, up to 2 times the first estimate, no evidence needed (brief). | One per task, up to 1.5 times, with checks, and never above the first cap. | Doubling cancelled the half. |
| 9 | "An exception is granted by plain-code checks" (brief), none defined. | Seven checks, X1 to X7, with examples. | It could not be built as written. |
| 10 | A failing verify command overrules the budget (brief). | No verify command. | One red test would have removed the limit, and a command taken from a repository file would run outside the host's permission prompts. |
| 11 | After 3 refusals the work is accepted; the message says the same call "will be refused again" (brief). | The same cap; each message is true of the next step; units after the cap are recorded apart; `ask` closes it where a person is present. | The message was false after the third refusal. |
| 12 | Ceilings 3,000 / 12,000 / 12,000 / 30,000 (earlier spec); no values (brief). | 1,500 / 6,000 / 6,000 / 12,000, corrected from the ledger. | Padding to the old feature ceiling bought 6,000 units for any task. |
| 13 | Comments count like code (both). | Free up to 15 percent of the code, counted above. R reported with and without comments. | Deleting comments alone would have met the target. |
| 14 | One unit per non-ASCII character (both). | A word is a word in any script. | A Russian comment cost six times its English equivalent. |
| 15 | Everything under `docs/` and `spec/` is uncounted (the analysis script). | Docs by extension only; test files charged when product code imports them. | A hiding place. |
| 16 | Re-wrapped lines are added in full, "a known weakness" (earlier spec). A whole file that is only re-wrapped counts 0 (brief). | Runs that are only re-wrapped count 0, also in a file with real edits. | A formatter run would use up the budget. |
| 17 | The baseline is a commit made through a temporary index, kept by a ref (both). | Copies of the dirty and untracked files outside the tree; nothing written into `.git`. | The other way copied untracked files, secrets included, into the object store, and needed a ref that a mirror push would send. |
| 18 | State in `.hfy/limit` in the tree (earlier spec); in the plugin's data folder (brief). | One per-user folder outside the tree. | In the tree the agent can edit it; the plugin folder is unknown to the agent's shell, which runs `plan`. |
| 19 | Settings in the repository (earlier spec). | Per user. A repository file can only list paths, and only after `trust`. | A cloned repository must not be able to loosen the limit. |
| 20 | The hook always exits 0 and prints nothing on failure (earlier spec). | The same by default, plus a visible notice and a ledger note; `closed` for tests. | A silent failure looked like a task within budget. |
| 21 | The plan is asked before the first code edit (both). | Only once a task passes 300 units, and it can share a step. | The plan step as its own request costs more than a small task can save. |
| 22 | Without a plan, the estimate is 20 times the median commit line count (earlier spec); refused up to 2 times (brief). | Refused once, then 700 units. | Plain code cannot estimate (measured: wrong by 3.2 times); one refusal is enough to ask. |
| 23 | First test: sentence, limit, both; 36 sessions; about $60 (both). | Adds the free rule set and its combination: 64 sessions, about $106, cap $220. Pass marks for every comparison, for refusals and for the plan step. | The limit could have beaten the sentence and still been worse than something free. |
| 24 | Pass mark R ≤ 0.85 against the sentence (both). | Kept for L against S. The deciding mark is LB against B at 0.90. | The product would ship combined, so the combination must be what is judged. |
| 25 | A result can end the feature (earlier spec). | No result does; 12.8 names the change for each. | The owner's decision. |
| 26 | Codex facts from its README; Gemini CLI listed without warning (brief). | Tagged source files; warning restored. | The README says nothing about hooks. Most users of Gemini CLI were moved to another tool. |
| 27 | "At least six" build phases, unnamed (brief). | Ten, each with a pass mark; the first needs no paid run and is usable alone. | Asked for. |
| 28 | Helper scripts under `review/writing-limit/spec/`, with checks of the document's headings (brief). | Three scripts under `docs/writing-limit/raw/` that print every figure. | The owner's instruction for this step. Heading checks test the document, not the design. |

Kept unchanged from the earlier spec because they hold up: the unit for ASCII text; counting without a diff algorithm; no credit for deletions; tests never limited; the dependency charge; the guard patterns; one send-back at most; the commands `start`, `check`, `close` and exit code 3 as the contract for any host.

---

## 17. Hostile review of this document

Done once before it was finished, looking for contradictions, wrong sums, vague words and ways around.

**Sums.** Every figure in sections 2, 4, 5, 7, 12 and 13 was regenerated by the scripts, and `raw/check.mjs` compares the text with their output (it reports no difference). Recomputed by hand as a second check: the budget table rows for 1,000, 3,000 and 6,000; the comment example in 9.4 (4,100 + 85 + 115 = 4,300); the reference-run list of R-B10 (8 runs at one in five reach task 40, then 50 and 60); the replan cases of R-B6.

**Found and fixed during the review.**

| Finding | Fix |
|---|---|
| A step in the budget at a cap of 1,500 (0.75 below, 0.50 above) made 1,499 worth more than 1,500. | The flat stretch of 4.2; the script checks every cap. |
| A `fix` with a share of 1.00 would have been the cheapest way out. | The kind no longer changes the formula. |
| W2 in the earlier spec told the agent to write the smallest code, which would have put the free sentence into the arm that is meant to lack it. | W2 no longer does; R-H3 tests it. |
| A replan or an exception could **lower** the refuse line for caps under 600, where the plain line is already above the cap. | Both take the higher of the old line and the bounded new one (4.5, 4.6). |
| The break-even refusal rate of the earlier report (38 percent) left out W1 and mixed two cases. | Both cases are given (2.3): 36.6 and 44.3 percent. |
| The low price of the test used the mean of mixed sessions. | $1.00 per feature session as the low guess, stated as a guess. |
| "Decoder plus blob" was called closed in a draft; cut into short pieces it is not. | Listed as partly closed, with the gap named (7, row 11). |
| The unit made Japanese text with a long-vowel mark fall into pieces. | Scripts are found by script extension; the example row is 10 units. |
| A file the agent writes into `vendor/` or a generated-looking folder would have been free. | Files in the write log are never classed `vendored`, `lock` or `generated` (5.2). |
| In a reference run the plan would never have been asked for, so the run would have had no estimate to compare with. | The plan-first step comes before the reference-run exit (9.5, steps 4 and 5). |
| A long name of 24 characters or more would have made its line a "blob". | The run length is 40, and the charge starts only at 1,000 characters per task (5.4). |

**Still weak, and said so where it matters.** The estimate cannot be made honest within one task (4.7). New code has no real quality guard outside a test (8.6). Three routes reach the full first estimate without a person (7). A pass of the first test is likelier than not to be real, but a useless limit passes one of its two size marks 12 to 23 percent of the time (12.7). Every constant in 4.2 is a guess until phase 7.

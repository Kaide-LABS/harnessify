# Writing limit: plan of the first test

Written before any paid session. It carries out section 12 of [SPEC.md](SPEC.md). After the commit that brings this file, nothing about marks, tasks or settings changes. The harness and the tasks are in `bench/writing-limit/`.

## Arms

| Arm | What the agent gets |
|---|---|
| **S** | the request and the sentence `Write the least code that does the job well.` |
| **L** | the request and the limit, `sentence: false` |
| **LS** | the request and the limit, `sentence: true` |

**P and LP (Ponytail) are left out.** The owner's rule: if its hooks do more than add text, its two arms are not run. Read at commit `c0184881` (version 5.4.0), not loaded. Besides adding the rules, its start hook writes files into the settings folder of Claude Code, copies a status-line script there and tells the agent to offer the person a set-up. It also loads a module into Claude Code that keeps a table of costs after every turn and can send it to a web address (off unless an address is set).

So: M2 and M3 cannot be decided. By the rule of 12.1 the better free arm **B is S**, and **LB is LS**.

## Settings of the limit, against 12.1

| 12.1 says | Now | Why |
|---|---|---|
| `reference_rate: 0` | not set | The setting and the reference runs no longer exist (FIXES_REVIEW_2). An unknown key would be an error. Every session is limited, which is what 0 meant. |
| `on_error: "closed"` | not set | The setting no longer exists (BUILD_5). A failed count lets the work go on. The canary catches it: such a session is not valid. |
| `after_refusals: "accept"`, `factor: 1` | the same | |
| all others at their default | the same | So `refuse_at: "estimate"`, `margin: 0.25`, `cut_up_to: 0.5`, `plan_above: 1500`. The test is of what a person gets who types `on`. |

- The limit is the merged state `fe602fc`, switched on with its own command `on`. Each session has an empty record.
- RATE_FIX measures the units of a line in each project. New projects take 10. All six reference solutions are above 1,500 units, the size from which the limit acts.

## Sessions

- `claude-sonnet-5-6`, effort `medium` (what Claude Code uses by itself for it), Claude Code 2.1.358, `-p`, `--max-budget-usd 3`, permission mode `acceptEdits` with the shell allowed, web tools off, no MCP servers, one-hour cache.
- **One difference from 12.4:** the settings level `user` is loaded too. Without it Claude Code does not load the limit at all: it lies in the person's own folder (BUILD_5). Tried without a paid call. Each session has a user folder of its own that is empty but for the limit in L and LS.
- Each session runs in a box of its own (`session.sh`): the same folder name for all, a clean set of variables, and this repository, other sessions and the test's records covered so that the agent cannot open them.
- The request ends with "Nobody can answer questions while you work. Where something is open, decide it yourself."

**Canary.** S: no hook ran, and the limit is not named anywhere. L and LS: the first text of the limit came, with the sentence in LS and without it in L, and the last count was completed. All: right model and version, no trace of the hidden files.

**One reading, fixed now:** 12.4 asks that "a budget was told". The first text always comes; the budget comes only after the agent's plan. A limited session in which the agent makes no plan **is valid and counts**: leaving it out would hide a weakness of the limit. How many there were is reported.

A session stopped at its 3 dollars is valid and counts as it stands. An invalid or crashed session is run once more. A usage limit is waited for and is no attempt.

## Tasks

All six were written for this test; the old benchmark was not at hand. Sizes in units of product code; checks as feature / error / edge / regression.

| Task | | Reference | Careless | Checks |
|---|---|---:|---:|---|
| `split` | new: who owes whom after a trip (Node) | 3,670 | 3,526 | 6 / 8 / 7 / 0 |
| `cron` | cron jobs, saving and loading, for `schedule` 1.2.2 (Python) | 2,368 | 2,197 | 5 / 6 / 6 / 2 |
| `rooms` | new: room bookings (Node) | 3,209 | 2,910 | 6 / 6 / 6 / 0 |
| `complete` | shell completion for `commander` 14.0.2 (JavaScript) | 2,730 | 2,581 | 8 / 4 / 7 / 2 |
| `sheet` | new: a spreadsheet with formulas (Python) | 4,801 | 4,634 | 8 / 5 / 6 / 0 |
| `dbcli` | a command line for `tinydb` 4.8.2 (Python) | 4,113 | 3,924 | 7 / 7 / 6 / 2 |

**Precondition: met by 6 of 6.** References pass every check; each careless solution is shorter and fails 3 or 4.

**Dry run: 2 of 2.** With a script in place of the model, in the real Claude Code, the harness gave every number of 12.5 for 36 made-up sessions, and stopped at a made-up cap. The canary noticed 9 of 9 swapped or damaged sessions ([output](../../bench/writing-limit/results/free-checks.txt)).

## Order and money

1. **Pilot, 4 sessions,** not scored: S, L and LS on `rooms`, L on `cron`. (P and LP are gone, so LS and a second L take their places.)
2. **36 scored sessions:** 6 tasks × 2 repeats × 3 arms. First all six tasks once, in the order of the table, then all six again. One task with all its arms is a block, run at the same time (3 at once), and is finished before the next. They begin 15 seconds apart; which arm is first changes from block to block.

- **Cap: 53 dollars at list price,** pilot and repeats included. No new session once 47.70 are spent, or if it could pass 53 at its dearest (3 dollars). A block begins only if all its sessions fit.
- **If the pilot's mean says that 36 do not fit:** the second repeat is dropped for whole tasks, from the end of the table upwards. By the rule of 12.4, more than one task with fewer than 2 runs then makes a comparison "not decided".
- If the money allows more than 36, no more are run.

## Marks (12.6, unchanged)

| Mark | Passes when |
|---|---|
| M1 | L against S: R_nc ≤ 0.85 and R_all ≤ 0.90 |
| M2, M3 | not decided (no arm P) |
| **M4** | **LS against S: R_nc ≤ 0.90 and R_all ≤ 0.95** |
| M5 | for M1 and M4 if they pass: Q ≥ −0.05 over all checks, and over `error` and `edge` alone; no limited session with `tests-removed` or `tests-skipped` |
| M6 | of 36 limited sessions at most 7 meet a refusal, 2 use up all three, 4 are sent back |
| M7 | mean cost LS ÷ mean cost S ≤ 1.00 |
| M8 | median of estimate ÷ size in S from 1 ÷ 1.6 to 1.6, at least 65 % from one half to two |
| M9 | sessions with a `golf:` finding: LS at most S + 2 |
| M10 | at least 70 % of plans in the same step as something else |

How they are read, where the present state leaves a choice:

- **M6** is written for 36 limited sessions; there are 24. It **passes** at two thirds of the numbers (4, 1, 2), **fails** above the numbers themselves (7, 2, 4), and is **not decided** in between. A write refused because there was no plan counts as a refusal too. Requests to cut that hold nothing up do not; they are reported.
- **M8** uses the sessions in which the agent made a plan.
- **M10:** the limit no longer records this. It is read from the transcript: the message with the plan holds another call, or its command does something else as well.

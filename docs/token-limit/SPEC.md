# Token limit for one coding job: spec

Plan only, nothing is built. Corrected on 2026-12-26 after [INSPECTION.md](INSPECTION.md); what was taken over and what not: [CORRECTIONS.md](CORRECTIONS.md). Evidence: [WHERE_THE_MONEY_WENT.md](WHERE_THE_MONEY_WENT.md), [trials/README.md](trials/README.md). Marks: **[measured]** by us, **[docs]** read in Anthropic's documentation, **[calculated]**, **[guess]**.

**State of knowledge.** Whether a told number saves money is **open**. Simple estimates miss a job by a typical factor of 1.3 to 2.1 **[measured]**, but nobody has tried a *good* number. So: build section 1, do the checks of section 2, pay for the look of section 3 (about 8 dollars). Section 4 is built only if way O passes there. Section 5 does not depend on O.

**Where a limit can act.** A new program is written almost in one request (85 % of the visible output), so a guard between requests comes too late. In fixes of existing code (5 to 12 requests) it would not, but there most of the money is in what is read and cached. This plan sets no limit on reading.

## 1. Phase 1: the small command

`node src/job/cli.ts run REQUEST_FILE [-- options for claude]`

1. Reads the request, adds an empty line and text A at its end. Nothing goes into the system prompt or `CLAUDE.md`, so the cached start stays the same.
2. Starts `claude -p --output-format json` in the present folder with the options behind `--`. `--output-format` there is refused. All other settings of the person hold.
3. Prints Claude's last message, then one line, and adds one line to the history.

`text REQUEST_FILE` only prints request and text, for a session at the terminal. No number, no guard, no hook, nothing installed.

**Text A**

```text
Use as few output tokens as you can for this whole job, thinking and tool calls included, and still finish all of it.
Write the least code that does the job well.
- Think briefly: decide once and go on.
- Read only what the job needs, but never guess what a file holds.
- Write each file once, then change it with small edits. One short test for each behaviour asked for.
- No plans, no explanations, no summary.
Everything asked for comes before saving: never leave out a part, an error case or a test to save tokens.
When the tests pass, go through the request once, point by point, and stop. Last message: what is not done and why, at most 3 lines, or "All done."
```

**Last line**

`hfy-job: 14,200 output tokens (thinking 5,100), 21,300 written to the cache, 6 requests, effort medium. 0.29 dollars at list price.`

**Where each figure comes from**

| Figure | Source |
|---|---|
| output, thinking, cache writes, cache reads, input | result JSON, `modelUsage`, added up over all models: `outputTokens`, `thinkingTokens`, `cacheCreationInputTokens`, `cacheReadInputTokens`, `inputTokens`. Helpers are included. Thinking is part of output, never added to it |
| dollars | `total_cost_usd` |
| effort | the field `effort` on the answers in the session record; two different values: `mixed` |
| requests | distinct `message.id` in the session record and in `<session>/subagents/*.jsonl` |
| start | input + cache writes + cache reads of the first request in the session record |

The session record is `projects/*/<session_id>.jsonl` below `CLAUDE_CONFIG_DIR`, or `~/.claude`. **A figure that is missing is "not known", never 0.**

**History:** `~/.local/state/hfy-job/history.jsonl` (`XDG_STATE_HOME` is respected), one JSON line for each job: `v` (1), date, model, effort, Claude Code version, project (first 12 characters of the SHA-256 of the folder's real path), `new` (fewer than 5 tracked files at the start), the figures above, `ok` (`subtype` is `success` and `is_error` is false). No request text, path or name.

**Files:** `src/job/core.ts` (text, count, line; knows no file), `src/job/claude.ts` (start, read), `src/job/cli.ts`. Node 22.18, no packages, about 120 lines **[guess]**.

| | Requirement | Test, with a listener in place of the model ([stand-in.mjs](trials/stand-in.mjs)) |
|---|---|---|
| R1 | Text A is exactly the text above and stands at the end of the first user message | compare with a fixed file |
| R2 | System prompt and tools are byte for byte those of a plain run with the same options | compare two requests |
| R3 | The figures are right with several models, helpers, and several record lines of one `message.id` | made-up results |
| R4 | No result JSON, no `thinkingTokens` or no session record: "not known", and the history line is still written | three faults |
| R5 | Error, cap or crash: `ok` false, exit code not 0, files stay as they are; a history that can not be written never fails the job | listener that breaks off; a folder without rights |
| R6 | The history holds no request text, path or name | search a written file |

## 2. Checks before money is spent

**Settled, nothing to pay**

- **There is no fixed number for thinking on Claude Opus 5.6 and Sonnet 5.6. It is dropped.** The service rejects `budget_tokens` with error 400 on Claude 4.7 and later **[docs, extended thinking]**. Claude Code does not even send it: with `MAX_THINKING_TOKENS=4000` both models still got `adaptive` **[measured, free]**. Thinking can not be switched off there either. **Effort is the only setting for thinking alone.** The countdown counts thinking too, but it is advice for the whole job.
- **Context that is sent again is not counted again** in the countdown **[docs, task budgets, with a worked example]**: only new tool results and what Claude writes. The fixed start counts once (21,632 tokens **[measured]**).
- **The countdown reaches the service from Claude Code** with `ANTHROPIC_BETAS=task-budgets-2026-03-13` and `CLAUDE_CODE_EXTRA_BODY={"output_config":{"task_budget":{"type":"tokens","total":N}}}` **[measured]**. The documentation says it is not available there, so it is used in the test only and nothing is promised on it.

**Still free: the dry run.** The harness of section 3 runs once against its stand-in. It must show for each way the right text, effort and countdown in the request, `Agent` absent, all figures saved, and a stop at a made-up cap.

**For cents: three calls on the day of the look,** Sonnet 5.6, `--effort low --tools Bash`, `--max-budget-usd 0.10` each, so 0.30 dollars at most.

| Call | Asks | Good | Otherwise |
|---|---|---|---|
| 1, N = 60,000 | "Run `seq 1 500` three times, one call after the other. After each one write how many tokens of your budget are left." | first figure below 60,000, and each further one less than 5,000 lower | Drops by the size of the start or more: context counts again, against the documentation. No figure: no countdown. **In both cases way O is not run;** S, W and X are (about 6 dollars), the number stays open, and the owner is told |
| 2, N = 60,000 | "How many tokens of your budget are left?" | it reads the start of call 1 from the cache | the start is never shared; see call 3 |
| 3, N = 70,000 | the same | it reads the start too | **Each new number writes the start anew.** The documentation says the number is part of the prompt, so this may well be. With the whole start that is about 0.08 dollars a job, as much as O can save on a mean job of 0.32. The look is still run; see "cost" below |

## 3. The look: is a good number worth anything?

About 8 dollars, cap 12. The old test was to use a number that was wrong on purpose; a miss would have said nothing. Here the number is as good as any can be. **If even that fails, no estimate can help.**

**Harness.** A new branch from `test/writing-limit`, `bench/writing-limit/`, with its box, its hidden checks and Claude Code 2.1.358 (`VERSION`). Changed only:

- ways `S`, `O`, `W`, `X` in place of `S`, `L`, `LS`; none uses the old limit, so all take the branch of `S` in `canary.mjs` and `session.sh`
- `Agent` joins `WebFetch,WebSearch` in `--disallowedTools`
- `--max-budget-usd 1`; cap 12; results in a new folder `results/look`, because `spent()` adds up all records of its folder
- saved besides: `thinkingTokens`, the usage of each request, effort from the record

**Jobs:** the six old ones, one session for each job and way, 24 sessions, Sonnet 5.6.

| Way | Text at the end of the request | Effort | Countdown |
|---|---|---|---|
| **S** | `Write the least code that does the job well.` | medium | no |
| **O** | text A, but its first line is replaced by the one below | medium | N |
| **W** | the sentence of S | low | no |
| **X** | text A | low | no |

First line for O:

```text
Token limit for this whole job: {T} output tokens and no more. Thinking, code, tests, commands and messages all count. This same job was finished before with {M}. A token countdown, if you see one, also counts what you read and the fixed start.
```

**The number:** M is the job's own use with the sentence, mean of two old sessions. T is two thirds of it, rounded to 500: the least these jobs can do with without losing anything **[calculated]**. **N = F + R + T + 2,000**: F is the start of S's warm-up in the same block, R what the job read before (tool results), 2,000 the request and text. T and M are written with commas. Fixed:

| Job, in this order | M | T | R | N with F = 21,632 |
|---|---:|---:|---:|---:|
| complete | 27,700 | 18,500 | 33,500 | 75,632 |
| dbcli | 19,300 | 13,000 | 21,500 | 58,132 |
| sheet | 21,600 | 14,500 | 1,000 | 39,132 |
| cron | 15,900 | 10,500 | 18,500 | 52,632 |
| split | 10,700 | 7,000 | 1,500 | 32,132 |
| rooms | 10,400 | 7,000 | 500 | 31,132 |

**Order.** One job is one block, the dearest first, so that the cap can only touch cheap ones. In each block:

1. **Warm-up**, one after the other: S, then O with its N, then W, in the job's own project folder and box, all options as in the real session, request `Say ok.` It fills the one-hour cache. X shares W's start. The money counts, the result does not.
2. **The four ways,** 15 seconds apart. The first way moves on by one from block to block.

**Cap.** A block starts only if the money spent, plus 6 times the job's old cost (complete 0.57, dbcli 0.37, sheet 0.33, cron 0.32, split 0.17, rooms 0.15), plus 0.30, is at most 12. A session starts only if the money spent plus 1 dollar for each running one and for itself is at most 12; else it waits. This replaces the harness's own rules, also the one at 90 %. **With fewer than six whole blocks there is no verdict.**

**Recorded** for each session: dollars, output, thinking, cache writes and reads, requests, usage of the first request, every hidden check, test tokens and number of test cases, tests removed or skipped, the last message, seconds.

**Cost** is dollars at list price as they fell in the warmed cache. Beside it, without a mark, stands the cost with a cold start (each token of the first request that was read from the cache is charged as written: 4 in place of 0.10 dollars a million). If call 3 showed that each number writes the start anew, O also gets a third figure, **O with its start**: that write added to every job.

**Rules, fixed now.** Money is the geometric mean over the six jobs of cost against S in the same block.

| | Passes when |
|---|---|
| Money, **O** | at most **0.85** of S |
| Money, **W** and **X** | at most **0.90** of S each; there is nothing to build for them, so less is enough |
| Quality, **all three** | **no** hidden check fails that S passed in this block or in the first test; no test removed or skipped; tests written wherever S wrote some |

No allowance, no average, no repeat for bad luck. In the first test the two sessions of S passed and failed exactly the same checks in all six jobs, so a new failure is a sign. Test tokens and test cases are shown for each way; a way with less than half of S's test cases is named to the owner. A session that refuses, stops early or meets its cap counts. Only a fault of connection or harness is repeated, once. Thinking and output against S are reported, so one can see *what* fell.

**What each result leads to**

| Result | Then |
|---|---|
| **O fails** on money or quality | **Number, countdown, guard and section 4 are dropped for good.** A looser number is no way out: at 0.8 of the job's use the most to save is about 15 %, the mark itself |
| **O passes** | A good number helps. Section 4 is opened, not yet proven: a real estimate is worse than this one |
| O passes, but "O with its start" is above 0.85 | Section 4 only with few fixed steps of N, so that jobs share a cached start |
| **W or X passes** | Low effort may be used for new code (section 5). Both pass: X only if it costs at most 0.95 of W, else W |
| **O and one of W, X pass** | The cheaper one goes first. If that is W or X, section 4 waits: they need no estimate |
| X fails on quality, or W passes and X does not | Text A in the command is replaced by the plain sentence |
| **None passes** | Medium effort with the plain sentence stays for new code. The command is still a true count |

**How sure** **[calculated, [look_errors.txt](trials/look_errors.txt)]**, by the money mark alone: a useless number passes for O in about 3 %, one that truly saves 15 % in 50 %, 20 % in 75 %, 25 % in 92 %. For W and X at 0.90: useless 12 %, 10 % saved 51 %, 15 % 74 %, 20 % 91 %. So a "no" for O means "not clearly more than 15 %", which is all that is asked. It says nothing about Opus, long sessions or small fixes.

**Money.** 24 sessions at S's 0.32: 7.7; warm-ups up to 0.7: **about 8 dollars**. If O, W and X were each as dear as the old limit: about 10.

## 4. Only if O passes (note, not a plan)

- **Number from history:** median of the last like jobs (same model, effort, project), at least 5 of them, none that ran with a number; "no idea" gives no number. Factor and spread are set from the look and the history.
- **Guard:** the countdown and nothing else: no hook, no message, no refusal, no cut. If the first request with it is refused, *whatever* the error says, the job starts once more without it, and the last line says so. No helpers while a number holds, since each gets the whole amount anew.
- **First its own test:** the number from history against text A alone and against W or X, at medium effort too. The look can not tell O's number from O's text.

## 5. Effort chosen by code

**Rule.** Start at low effort. Run the job's own tests. Only if they fail, do the job once more at medium. No estimate, and nothing is refused.

`run REQUEST_FILE --test "npm test"` does this; without `--test` the effort is left as the person set it.

**What it needs**

1. **A test command from the person;** it is never guessed. It is run before the job. Red already, or longer than 10 minutes: no choice of effort, medium, and the last line says so.
2. **A clean git folder with a commit.** Else the same.
3. After the low session the command runs again. It counts as failed only if it fails 3 times out of 3. A session that did not end `ok` counts as failed; one that ran past the 10 minutes in its tests is "not known" and is not repeated.
4. **The repeat** starts from the old state and is told only the request, as in the effort test. The first try is kept with `git stash push -u`, never thrown away, and its name is printed. If the first try made commits, there is no repeat, only a message. If the repeat fails as well, its work stays and both facts are said.
5. The last line and the history show both sessions, added up, and `repeated`.

**What a repeat costs: one whole medium job on top.** For a fix with Opus 5.6: low 0.58, medium 0.75, both 1.33 dollars **[measured, 13 pairs]**.

**When it no longer pays.** With L and M the prices of low and medium, and p the share of jobs repeated, it pays while L + p × M is below M, so **while p is below 1 − L/M.**

| Low effort saves | Pays below a repeat rate of |
|---:|---:|
| 10 % (lower end) | 1 in 10 |
| 20 % (middle) | 1 in 5 |
| 28 % (upper end) | about 1 in 4 |

**All repeats count, also of jobs that medium would not have solved either.** On hard work it does not pay: in Anthropic's own benchmark (announcement of the model, read by the KStack run) Sonnet 5.6 solves 42 % at low effort for 0.48 dollars and 47 % at medium for 0.59; repeating the other 58 % would cost 0.82 a task. The code shows the rate from the history; after 10 or more jobs in a project with a rate above 1 in 5 it starts at medium there and says so.

**Without tests** nobody would notice the worse work, so **code never chooses low effort there.** Effort stays as it is, and the last line says why. The same holds for a new, empty project: its only tests are those Claude writes in the same session, and they check only what Claude thought of. There low effort is used, without a repeat, only if W or X passed section 3.

**What it misses:** faults that the project's tests do not see.

**Evidence so far.** Low against medium, Opus 5.6, 13 pairs of real fixes (one of them the smoke run): **10 to 28 % cheaper, middle 20 %** (95 % range, geometric mean; 22 % by sums), all solved both ways. The baseline had no sentence. Three pairs give 59 % of the saving. Of it 58 % is less written to the cache, 27 % less output, 15 % less read from the cache: low effort mostly read less, so it may save less on new code. No failure in 12 jobs still allows a true rate of up to 22 %, just where it stops paying.

`EFFORT RESULT: not there yet.` On 2026-12-26 the branch `test/effort` had one of three repeats and no `docs/results/EFFORT_TEST.md`. **This section is built only when that file is there** and shows low against medium with no fewer jobs solved and a rate of failed own tests below 1 − L/M. Its second tries run at *high*; for this rule take its L and M figures, not its ladder price. Size about 80 lines **[guess]**.

## 6. What goes away of the old limit

In a change of its own, after phase 1:

- **Remove** in `src/limit/`: `budget`, `rate`, `stranded`, `state`, `task`, `text`, `hook`, `copy`, `switch`, their tests, and the commands `plan`, `replan`, `except`, `raise`, `check`, `close`, `on`.
- **Keep** the counter (`measure`, `classify`, `deps`, `findings`, `tree`, `units`) and `hfy-limit measure`: the harness needs it. Keep `hfy-limit off` as a small command of its own, because the copy in a person's Claude Code folder goes on working after an update.
- **Same change:** the steps in `.github/workflows/test.yml` that name `hook.test.ts` and `claude.test.ts`, mixed test files, `README.md`, `docs/writing-limit/USE.md`.

Gone from this plan too: the hook and its message, the options `--limit`, `--free` and `--no-guard`, texts B and C, the learning rules, the 20 dollar test.

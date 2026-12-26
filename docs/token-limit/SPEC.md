# Token limit for one coding job: spec

Plan only. Nothing of this is built. Evidence: [WHERE_THE_MONEY_WENT.md](WHERE_THE_MONEY_WENT.md), [trials/README.md](trials/README.md), and the KStack run in `runs/9908364f-c716-4597-8b47-32dae8e9aab6/`. Marks for sources: **[measured]** by us, **[docs]** opened, **[extract]** a paper known only from a search extract.

## 1. Verdict

**It is not shown that a hard token limit beats the sentence "Write the least code that does the job well.", and the evidence leans against it. Lower effort is the stronger lever.** Four reasons:

1. **The number can not be known beforehand.** On 18 recorded jobs simple rules miss by a typical factor of 1.3 to 2.1 **[measured]**. The whole saving in reach is a third of the output. A number that wrong asks nothing of one job and too much of the next.
2. **Between requests there is nothing left to guard.** One request holds 85 % of the visible output. When a hook can first see that 70 % is written, 11 % is left **[measured]**.
3. **Being told a budget has not been shown to help.** In a study with a placebo the budget message did nothing more than an unrelated sentence, and an enforced cap cost 20 points of solved tasks (arXiv 2611.21614 **[extract]**, open models). Anthropic warns that a clearly too small budget leads to refusals and cut-down work **[docs]**.
4. **Lower effort needs no estimate.** First repeat of the effort test, 12 real fixes, Opus 5.6: low against medium 23 % less money, all 12 solved both ways **[measured, not finished]**. Anthropic's own figure for Sonnet 5.6: 19 % cheaper, but 42 against 47 % of tasks solved **[docs]**.

One thing speaks for a last cheap try: the API has a **real countdown that the model sees while it writes**, thinking included. The documentation says it is not available in Claude Code, but two documented variables switch it on (section 5). It is the only thing found that acts inside a request.

**So:** build phase 1 (small), test once with a stop after about 4 dollars, and drop the number for good if it fails.

## 2. The first sketch, judged

| Point | | Decision |
|---|---|---|
| 1 One number, thinking included | keep | It must be output: output with its way through the cache is three quarters of the cost |
| Limits for files read and lines written | **drop** | Reading is near zero in new projects and must not be guessed at in old ones; the line limit is what failed |
| No explanations, stop when tests pass | keep | Talk is only 3 % of the output, but this costs nothing |
| 2 Number from finished jobs, lean end | change | Median of like jobs times 0.8, told openly. Below that the lean end is just wrong for half of the jobs |
| 3 Warning at 70 %, stop at 100 % | change | Too late by reason 2. In its place the countdown, and one message at 100 % |
| 4 Finished work never refused | keep | The old limit's refusals made the model leave parts out |
| 5 Everything checked off | change | Only what is **not** done is listed: a line for each point costs output |

## 3. The prompt texts

Plain code appends the text to the end of the person's message, after an empty line. There it breaks no cache: tools and system prompt come before it and stay the same. Never put it into the system prompt or `CLAUDE.md`.

**Text A, no number** (small jobs, or "no idea"):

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

**Text B, middle jobs:** as A, but the first line is replaced and one line is added behind "Everything asked for …":

```text
Token limit for this whole job: {T} output tokens and no more. Thinking, code, tests, commands and messages all count. Similar finished jobs used about {M}.
```
```text
If the limit and the request clash, the request wins: finish it, and say so in the last message.
```

**Text C, large jobs** (T above 20,000): as B, with this line after "- Write each file once …":

```text
- Work in parts: finish and test one part before you start the next.
```

With the guard on, B and C get one more last line: `A token countdown, if you see one, also counts what you read; it is wider than this limit.`

`{T}` and `{M}` are written with commas and rounded to 500. **Why so:** the first line of A follows Anthropic's own wording for Sonnet 5.6, which cut output by about 10 % at low effort together with a second prompt **[docs]**. Thinking stands first because it is the largest piece that can shrink (39 % of the output). The old limit's messages allowed leaving parts out, and the model did; here that is forbidden twice.

## 4. The estimator

```ts
type Job = { model: string; effort: string; project: string; output: number; free: boolean; ok: boolean };
type Estimate = { known: false; why: string } | { known: true; M: number; T: number; E: number };
function estimate(jobs: readonly Job[], model: string, effort: string, project: string): Estimate;
```

1. Take the last 20 jobs with the same model, effort and project that were `free` (ran without a number) and `ok` (ended by themselves).
2. **"No idea", no number,** if there are fewer than 5 (with 5, the true median lies between the lowest and highest with a chance of 94 %), or if the highest quarter begins above 3 times the lowest quarter (then a number fits hardly any job).
3. M = median. If M is below 6,000: no number, text A (all output of such a job costs 6 cents on Sonnet; a fifth less is one cent).
4. **T = 0.8 M**, the number told. A third less is the most the recorded jobs could give without losing anything; 0.8 lies about half way.
5. **E = 1.25 M**, where the countdown ends. At 1.6 M only one of the six old jobs would meet it and the guard would hardly be tested; at M half of all jobs would. Anthropic advises to begin far higher, at the 99th percentile **[docs]**: safe, and it saves nothing. So 1.25 is a risk taken on purpose, for the test only; the marks for quality watch it

- **Signals:** only the finished jobs. Length of the request, clauses and code marks were tried and gain nothing that holds on real fixes (correlation 0.23). The model is never asked.
- **Cold start and new project:** no idea, no number. A person may give one: `--limit N` sets T = N, M = N / 0.8, E = 1.25 M.
- **No number that only falls:** only free jobs count, because a limited job may have shrunk to fit. **One job in 5 stays free,** by a counter, so 25 jobs bring 5 new ones. If 2 of the last 10 limited jobs were not ok or reported something not done, back to "no idea" until 5 newer free jobs exist. A new model or effort starts from nothing.
- **Likely error: a factor of 1.7 up or down** for a single job, at worst near 3 (12 real fixes, each guessed from the others).

## 5. The guard

| | Rule | Number and reason |
|---|---|---|
| G1 | **Countdown.** Start Claude Code with `ANTHROPIC_BETAS=task-budgets-2026-03-13` (added to a value that is there) and `CLAUDE_CODE_EXTRA_BODY={"output_config":{"task_budget":{"type":"tokens","total":N}}}` (joined with one that is there) | N = F + R + E. **F**, the fixed start, counts too: 21,632 tokens gone at the first word **[measured]**. It is the input, cache writes and cache reads of the first request of the last job here; unknown F, no countdown. **R**, reading: 2,000 in a folder with fewer than 5 tracked files (measured 340 to 1,570), else 25,000 (mean of three jobs 24,000). The service demands N of at least 20,000 |
| G2 | **No helpers** while a number holds: `--disallowedTools Agent` | A helper gets the whole countdown anew **[measured]**. With "no idea" helpers stay allowed |
| G3 | **One message** when the count reaches T, by a `PostToolBatch` hook as `additionalContext` | One, because 85 % falls into one request. Each further one would be read again in every later request |
| G4 | **Nothing else is ever refused, cut or undone.** No `deny`, no `continue: false`, no `CLAUDE_CODE_MAX_OUTPUT_TOKENS`, no blocked stop | These end a job without a last test, or cut a file in the middle |
| G5 | **Any fault lets the work go on;** the hook has 5 seconds. The last line then says "limit not held: reason" | A guard must not cost more than it saves |

Message of G3, a statement and not a command, as the hook documentation advises:

```text
Job count: {U} output tokens so far, thinking included; the limit is {T}. What is left of the job is what was asked for and not done yet, and its test. Nothing new beyond that is needed.
```

**Counting.** From `transcript_path` and `<session>/subagents/*.jsonl`: the largest `usage.output_tokens` for each `message.id`, added up. It holds thinking. Read it at `PostToolBatch`, where it was complete in every trial, never at `PreToolUse`. At the end the count of the result JSON (`modelUsage`) is what is recorded.

**If the service refuses the countdown** (an error that names `task_budget`), the job is started once more without it; the refused call cost nothing.

**What can not be held.** The countdown is advice: the model may pass it, and nobody stops it. One long answer can pass any number. A second session starts from zero. "Hard limit" is therefore not a true name; the person sees "limit" and the real use beside it.

**Other providers** (read, not tried): Codex CLI has a token budget for a "goal" that asks the model to wrap up; Copilot CLI a soft cap in credits; Gemini CLI and OpenCode caps on turns or steps. Texts and estimator work with all of them, G1 only with Anthropic's API.

## 6. The command, and what the person sees

`node src/job/cli.ts run REQUEST_FILE [--limit N | --free] [--no-guard] [-- options for claude]` reads the request, picks text and number, starts `claude -p --output-format json` with the hook in `--settings` for this session only, prints Claude's last message and then one line:

`hfy-job: 14,200 output tokens (thinking 5,100), limit 12,500, similar jobs about 16,000. 0.29 dollars at list price.`

With no number: `… no limit: only 3 finished jobs to compare with.` `text REQUEST_FILE` only prints the text, for a session at the terminal: there is no countdown and no message there, because one number would hold for the whole session and not for a job.

**Off:** do not use the command. Nothing is installed and no settings file is touched. `--free` runs one job without a number and records it.

**History:** `~/.local/state/hfy-job/history.jsonl`: date, model, effort, project as a hash, output, thinking, dollars, F, T, free, ok. No request text, no path, no code.

## 7. How it can go wrong, one cheap guard each

| Failure | Guard | What it misses |
|---|---|---|
| Tests skipped or removed | After the job, compare added and removed lines of test files with the start commit: removed test files, new `skip`, `todo`, `only`, `xfail`, `{ skip: …}`. A line for the person; not a refusal | Tests that check nothing |
| Parts left out | The text forbids it; what is not done must be said, and then the job is not `ok` | A silent omission. Only the hidden checks of the test see it |
| Work hidden in helpers | G2; the count includes helpers | Programs that call a model themselves |
| Too little reading, then wrong code | Reading is not limited, and R gives it room | Shows only in failing tests |
| Moved to a second session | The history shows two jobs of one project within an hour as "continued?" and counts neither as free | Another folder or computer |

## 8. What stays of the old limit

Remove, in a change of its own: `budget`, `rate`, `stranded`, `state`, `task`, `text`, `hook`, `copy` and `switch` in `src/limit/`, their tests, and the commands `plan`, `replan`, `except`, `raise`, `check`, `close`, `on`. **Keep** the counter (`measure`, `classify`, `deps`, `findings`, `tree`, `units`) and `hfy-limit measure`: the test needs it. Keep `hfy-limit off` as a small command of its own, because the copy in a person's Claude Code folder goes on working after an update. In the same change: the steps in `.github/workflows/test.yml` that name `hook.test.ts` and `claude.test.ts`, mixed test files, `README.md`, `USE.md`.

## 9. Lower effort

Open: `test/effort` is still running (`docs/results/EFFORT_TEST.md` did not exist on 2026-12-26). Enter its result here before phase 2 is paid for. **If low effort holds its quality there, it is the better way:** no estimate, no guard, one option. Phase 1 can then be used with `-- --effort low`.

`EFFORT RESULT: not entered yet.`

## 10. Build phases

| Phase | What | Useful alone, because | Size (guess) |
|---|---|---|---|
| 1 | `text`, `run` with `--limit`/`--free`, last line, history. Texts A, B, C | every job gets a true count, and a history begins | 150 lines |
| 2 | The guard (section 5), `estimate()`, the test harness | the question can be answered | 150 lines and the harness |
| 3 | The paid test (section 12) | yes or no | none |
| 4 | Number from the history (section 4), **only if the test passes** | the number fits the project | 60 lines |

Node 22.18, TypeScript run directly, no packages. `src/job/core.ts` (texts, estimate, count, decision) knows no file and no host; `src/job/claude.ts` knows Claude Code; `src/job/hook.ts` is the hook; `src/job/cli.ts` the command. Tests use a listener in place of the model, as [trials/stand-in.mjs](trials/stand-in.mjs) does.

## 11. Requirements

| | Requirement | Test | Phase |
|---|---|---|---|
| R1 | Texts are exactly those of section 3; no number, no `{` left in text A | compare with fixed files | 1 |
| R2 | The text stands at the end of the first user message; system prompt and tools are byte for byte those of a plain run with the same options | read the request at the listener | 1 |
| R3 | The last line shows the output of `modelUsage`, helpers included; a missing count is "not known", never 0 | made-up results, one broken | 1 |
| R4 | The history holds no request text, path or name | look for them in a written file | 1 |
| R5 | An error or a cap ends as not `ok` and with a non-zero exit code; the files stay | listener that breaks off | 1 |
| R6 | N = F + R + E reaches the service with its beta header; values already in both variables survive | listener | 2 |
| R7 | No known F, "no idea" or `--no-guard`: no countdown, and helpers allowed | listener | 2 |
| R8 | G3 comes once, at the first batch at or above T; not one token below | listener at T−1, T, and 3 T | 2 |
| R9 | At 10 T writes, edits, reads, commands and the last message still pass | listener | 2 |
| R10 | Several lines of one `message.id` count once; helpers count | made-up transcript | 2 |
| R11 | Hook that crashes, hangs or meets a broken transcript: work goes on, and the last line says so | three faults | 2 |
| R12 | Refused countdown: one new start without it | listener answers 400 | 2 |
| R13 | `estimate`: 4 jobs none, 5 jobs a number, spread above 3 none, M 5,999 none; limited jobs never move M; 2 bad of 10 gives none; another model or effort gives none | table of cases | 2 |
| R14 | Nothing is written to Claude Code's settings folders except its own records | compare before and after | 2 |
| R15 | Every fifth job is free | 25 made-up jobs | 4 |
| R16 | The harness takes T and E from the fixed table, refuses a job whose own use went into its number, and stops at a made-up cap | dry run | 2 |

Before phase 3, once for each Claude Code version: one paid call of under a cent asks "how many tokens are left?" with N = 50,000. The answer must be a number between 1 and 50,000 (a call without the budget must answer that it sees none). If not, there is no guard arm.

## 12. The paid test

Sonnet 5.6, effort `medium` set openly in all ways, Claude Code 2.1.358, the harness of `test/writing-limit` (a box for each session, one-hour cache, `--max-budget-usd 1`), `Agent` and web tools off everywhere. It must also save **`thinkingTokens`** and the usage of each request.

**Jobs.** The six old ones: `rooms`, `split`, `cron`, `dbcli`, `sheet`, `complete`. Two new ones, small changes in existing code: `h1` and `k6` of `test/effort` (the fix with the least output of each repository; requests and hidden tests exist; that Sonnet can solve them is not known, and does not matter, since all ways meet the same job).

**Four ways.** **N** nothing. **S** the plain sentence. **P** strict prompt alone. **G** strict prompt with guard. On `h1` and `k6` there is no history for Sonnet, so the rule says "no idea": P is text A, and G would be the same thing and is not run. P is judged on 8 jobs, G on 6.

**The number never comes from the job itself:** M is the median of the other five old jobs (arm S of the first test). This table is fixed:

| Job | It used (S) | M from the others | T told | E | Used ÷ T |
|---|---:|---:|---:|---:|---:|
| rooms | 10,410 | 19,330 | 15,500 | 24,000 | 0.67 |
| split | 10,722 | 19,330 | 15,500 | 24,000 | 0.69 |
| cron | 15,908 | 19,330 | 15,500 | 24,000 | 1.03 |
| dbcli | 19,330 | 15,908 | 12,500 | 20,000 | 1.55 |
| sheet | 21,600 | 15,908 | 12,500 | 20,000 | 1.73 |
| complete | 27,700 | 15,908 | 12,500 | 20,000 | 2.22 |

It shows the weakness openly: for two jobs the number asks for nothing, for three it asks for more than can be given. If the model does what it can (never below two thirds of its use), **the most to expect is about 13 %, mean over these six jobs.** The three lower jobs are also reported by themselves.

**Order.** Blocks: one job, one repeat, all its ways at the same time, 15 seconds apart, the first way changing from block to block. **First look:** `rooms`, `sheet`, `complete`, one repeat, 12 sessions, about 4 dollars. They count for the whole. Then the other five jobs, then the second repeat of all: 60 sessions.

**Stop after the first look if**
- the cheaper of P and G costs more than 0.95 of S (mean of the logarithms), or
- both P and G have a failed `feature` check that S passed in the same block, in 2 of 3 blocks.

An arm that does the second alone is dropped, and the rest goes on.

**Marks at the end**

| | Passes when |
|---|---|
| Money | cost against S at most 0.90, and the one-sided 95 % bound (t over jobs, logarithms) below 1.00 |
| Quality | hidden checks at most 5 points below S **and** failed `feature` checks, the asked-for parts, at most 1 more than S in all; no tests removed or skipped |
| Guard | G passes both, and is neither dearer nor worse than P. Else the guard is dropped |
| Sentence | N against S is reported, without a mark: is the sentence worth anything? |

If neither P nor G passes, the plain sentence stays, and phase 4 is not built. Missing the money mark means "not shown". A session that refuses, stops early or meets its dollar cap is valid and counts. Only faults outside the model (connection, harness) are repeated, once, and listed. For each G session: did the countdown reach the service, did the message come? If the message came in fewer than 3 of 12, the message is "not tested".

**Money.** Planned: 48 sessions on old jobs (N 0.40 guessed, S 0.32, P 0.32, G 0.32) 16.3; 12 on the new ones at 0.25 (guess) 3.0; smoke 0.6: **about 20 dollars.** Dear case, P and G as dear as the old limit: **about 23.** Hard cap **30**: a block starts only if what is spent plus 1 dollar for each of its sessions stays within it.

**What it can show** (calculated, [trials/test_errors.txt](trials/test_errors.txt); it assumes that a saving differs from job to job by 10 %, which nobody has measured): a true saving of 20 % passes the money mark in 95 % of cases for P and 85 % for G; **15 %: 74 and 62 %; 10 %: 41 and 33 %.** So it shows savings of about 16 to 19 % and more reliably, and the limit is expected to give at most 13. **So this is a test for "clearly useful or not", with the first look as its real gate. A miss proves little about small savings, and savings that small are not worth a guard.** No saving at all passes in 3 %. The first look stops a useless limit in about half of the cases and a good one (15 %) in 7 %. One ruined session in 16 can hide within the 5 points; so the lowest result of each way is printed too. It says nothing about Opus, long sessions or work with helpers.

**Recommended fifth way, only with the owner's yes:** **W**, the plain sentence at `--effort low`, 16 sessions, about 4 dollars more, same cap. It is the rival that matters. If W passes and is cheaper than P and G, use W and stop work on the limit.

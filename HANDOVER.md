# Handover: `hfy cost` (2026-12-25)

Branch `handover/cost`, from `main` (4f6ef91). Stopped on request before the work was finished.

## The task, in full

> Public repository Kaide-LABS/harnessify. Create the branch feat/hfy-cost from main and build ONLY phase 1 of docs/scout-spec/SPEC.md (it lies on the branch plan/scout-spec): the command `hfy cost`, which reads an agent's own session records and says where the money goes, with the free replays R0 to R3. Read sections 1, 7.1, 8.2, 9, 10.1, 10.3 to 10.7, 11.1, 11.2 and 12 of the spec first, and its script raw/arithmetic.py. It calls no model, sends nothing, and only reads the session records.
>
> Points beyond the spec:
> 1. Claude Code writes several lines for one answer with the same message id: count each message once, with the LAST usage, and once over all files, because a resumed or forked session repeats older messages. Sub-agents have their own files. Models without a known price are listed, never guessed. Prices are data with a date (list prices in the spec; Haiku 5.5 costs five times as much beyond 100,000 tokens).
> 2. Memory and speed: files up to several hundred MB, read as a stream; 1,000 requests in under 60 seconds, 400 files in a few minutes on a laptop with at most 4 processes.
> 3. Besides the shares of the spec, report these for the owner's wider goal, each for all work and without the largest session, and for each model: (a) cost by kind of step: looking (search, read, listing), running tests and commands, editing and writing code, talking and thinking, with the cost of storing the result and of carrying it to the end of the conversation; (b) the number of steps of the leading model that only look or only run something, in rows of two or more: what a cheap helper with a fresh context and a report of 150 words would have replaced, at Haiku 5.5 prices including the helper's own cost, storing priced; (c) the output tokens that are code against notes against thinking, as far as the records tell, and what it would save if a cheap model typed the code from notes of 20, 35 and 50 percent of its length; (d) every pause after which the conversation was stored again: its length, and what keeping it alive with a cheap read each 55 minutes would have cost instead. Each is a paper replay with a bad, likely and good case, the assumptions printed beside it, no double counting, and one combined figure.
> 4. Output: a short plain-English summary a non-technical person understands, and --json. Neither contains prompts, answers, code, file names, project names or paths: only numbers, and random labels for projects. A test proves this.
> 5. The whole tool must also run as one command from a fresh clone without installing packages, because the owner will run it on their own computer (Windows, Node 22 or newer): say exactly how in docs/COST.md.
>
> Tests: made-up session records with sums worked out by hand, broken and cut-off lines, unknown fields, empty files, clocks going backwards, Windows line ends; ten damages of your own that the tests must notice; compare with a second independent small script (Python) on made-up records: every figure equal. Never use real session records of this machine or commit any. All online jobs green on Linux and Windows. Do not touch other features; package.json gets one entry `hfy cost` under the present command `hfy` in src/cli.ts.
>
> Rules: no pull request, no merge, no force-push. No paid call. No personal names, addresses or private details. Do not open the branch labels/v1. Small, readable code; no new dependency.
>
> Report: docs/results/HFY_COST_BUILD.md, at most one page of short plain English: what it does, how checked, how to run it, what is a guess. Commit and push it LAST and alone after the online jobs of the last code commit are green, because its arrival signals that the job is done.
>
> End every commit message with:
> Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>

The stop instruction that ended the work: commit everything, also unfinished work, with this file, push to `handover/cost`, and end.

## Done

- `src/cost/`: the tool, in plain JavaScript (`run.js` is the entry; rules in `records.js`, `walk.js`, `replays.js`, `owner.js`, `report.js`; `text.js` is the summary; `watch.js`; `prices.json`).
- `hfy cost` in `src/cli.ts`; script `cost` in `package.json`. No dependency added.
- R1 to R3, the three settings, items (a) to (d), the combined figure, `--json`, `--watch`.
- `src/cost.test.ts` with made-up records from `src/cost.fixtures.ts`: hand-worked sums, edge cases, privacy.
- `bench/cost_damage.mjs`: ten damages; all ten were noticed.
- `docs/COST.md` (how to run), `docs/COST_RULES.md` (the exact rules behind each figure).
- Last full `npm test`: 287 tests, 286 passed, 1 skipped, 0 failed (Linux). After it, one small change in `main.js` (`--watch` now honours `--prices`); tests not run again.
- Run on Node 22.0.0: text and `--json` output started correctly.
- Speed, made-up data, this machine: 374 MB in 0.7 s; 400 files (785 MB) in 2.9 s; 514 MB with 200,000 requests in 8 s at 736 MB peak memory. One process.

## Left

1. **The Python comparison is unfinished.** `bench/cost_check.py` (755 lines, not "small") was being written by a separate agent from `docs/COST_RULES.md` only, and was stopped while working. It parses and imports only `json, math, os, re, sys, datetime, statistics`. I have not run it or read it through, and its agreement with the tool is unknown. Its last message: it had just found a bug of its own (a chain that starts with a copied request took the owner file's project instead of its own); whether that is fixed is unknown. It reported no list of rule problems before stopping.
   - Usage: `python3 bench/cost_check.py DIR --compare TOOL.json`.
   - Made-up records: `madeUp(dir, seed)` from `src/cost.fixtures.ts`; try many seeds.
   - Where they differ, decide from the rules whether the script, the tool or the rules are wrong. Consider shrinking the script.
2. Add a test that runs the comparison (`python3` on Linux, `python` on Windows).
3. `docs/COST.md` already says `npm test` includes the Python comparison. That is **not true yet**: do item 2 or remove the words.
4. `docs/COST.md` tells the owner to clone `feat/hfy-cost`. That branch has **not been pushed**; this work is on `handover/cost`.
5. Push `feat/hfy-cost` and get the online jobs green on Linux and Windows. Nothing has run online or on Windows. (The Windows job runs `src/*.test.ts`, which includes the new tests.)
6. Then, last and alone: `docs/results/HFY_COST_BUILD.md`. It does not exist on purpose, because its arrival signals that the job is done.

## Found out

- `cli.ts` needs Node 22.18 or newer (type stripping), so the tool is plain JavaScript and `node src/cost/run.js` works on any Node 22.
- A "run only if this is the main file" check can silently do nothing on Windows or behind a linked folder; hence the separate `run.js`.
- R0 (match 45 / 38 / 17 percent and $1,041) cannot be checked without the owner's records. No real session records were read or committed.
- The spec gives prices for Opus 5.6, Sonnet 5.6, Haiku 5.5 and Fable 5.2 only. Other models, Opus 5.5 among them, are listed as not counted; `--prices FILE` adds them. This may matter for R0.
- The record format is not documented; it is read from knowledge of it and has not been tried against a real file.

## Choices that are mine, not the spec's (please check)

- R2: a run of 3 or more look steps must bring in 4,000 tokens **in total**, not per request.
- "Job boundary", "clean work folder", "check command known" and "easy job" are stand-ins read from messages, edits, `git commit` and test commands.
- "Code" is what edit tools write (old and new text); thinking is what remains of the output tokens after code and notes at 4 characters a token.
- The values of the bad, likely and good cases are chosen numbers.
- Replay R1 is left out of the combined figure, because it is another answer to the same pauses as (d).
- `--all` was added so the owner can read every project from a fresh clone.

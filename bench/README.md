# Swarm benchmark

Measures whether the build swarm (`build.parallel.enabled`, off by default) meets the owner's objective, against the same build with the swarm off:

| Objective | Threshold |
|---|---|
| Wall time | swarm <= 75% of sequential |
| Tokens | swarm <= 115% of sequential |
| Defects | zero extra defects |

**Status: never run with real providers.** The cloud environment this was written in has only one usable provider, and the swarm needs two different ones; see `docs/bench/CAPABILITIES.md`. Everything below works with fake providers; the real mode is written but has not been run.

## Layout

- `tasks/<id>/`: five tiny tasks (`wordcount`, `slug`, `csv2json`, `dateparse`, `lru`). Each has `task.json` (the goal given to OSA, the two parts, a token budget used only for the spend estimate), `fixture/` (the starting repository), `reference/` (a known-good solution, used by fake mode and to prove the checks are right), and `acceptance.mjs` (8 to 10 named checks; `node acceptance.mjs <repoDir>` prints JSON). Every task is two independent modules with their own tests, so the spec can declare one `Files:` line per part.
- `tasks-large/<id>/`: larger tasks in the same format, kept out of the default run. `exprlang` (an expression language: lexer and parser for part A, evaluator and built-ins for part B; about 410 lines of reference source, 37 acceptance checks) runs only when named: `node bench/run.ts --tasks exprlang`. A real build of it takes much longer than the 60 minute default `--timeout-min` may allow, so set that explicitly (for example `--timeout-min 180`).
- `lib/`: the harness. `measure.ts` reads a run's record, `table.ts` builds the results table, `compare.ts` applies the thresholds, `fake.ts` and `real.ts` are the two executors, `runner.ts` ties them together, `results.ts` saves and resumes the results files.
- `run.ts`: the runner. `report.ts`: prints the comparison from a saved `results.json`.
- `lib/bench.test.ts`, `lib/resume.test.ts`: tests with fake measurement records and the fake executor (part of `npm test`). `resume.test.ts` includes a SIGKILL of a running benchmark.

## Running

```
node bench/run.ts                          # fake mode: no model, synthetic numbers; checks the harness
node bench/run.ts --fake-profile defect    # fake profiles: typical, token-heavy, defect, no-engage
node bench/report.ts bench/results/fake/results.json

# real providers (spends money)
node bench/run.ts --mode real --providers codex-cli,claude-code                   # prints the estimate, then refuses
node bench/run.ts --mode real --providers codex-cli,claude-code --confirm-spend --repeats 3
node bench/run.ts --mode real --providers codex-cli,claude-code --confirm-spend --proof   # smallest task, once
```

Options: `--resume` (see below), `--tasks a,b`, `--repeats N` (1 to 20, default 1), `--out DIR` (default `bench/results/<mode>/`, git-ignored), `--seed`, `--usd-per-mtok N` (the price used in the estimate; the default is a placeholder, not a quote), `--timeout-min N` (per OSA build, default 60). Exit code: 0 on an overall PASS with every run finished and none errored, 1 otherwise, 2 on a refused or invalid start.

For each task and repeat the runner builds the sequential variant, then the swarm variant (interleaved, so machine load spreads over both). Real mode builds in a fresh temporary git repository per run, kept afterwards so the result can be inspected. The only difference between the two configs is `build.parallel.enabled`.

## Saving results, and resuming

Runs can take hours, so `results.json` and `results.md` in `--out` are rewritten after **every** run, whether it succeeded or failed. Each file is written to a temporary file in the same folder, flushed, and renamed over the old one, so a kill or a power cut leaves the previous complete file or the new complete file, never half of one. `results.json` is written first and is the record `--resume` reads; `results.md` may be one run behind it if the process dies between the two renames, and is rewritten on the next start.

A report with fewer runs than planned is **partial** and says so. `results.md` opens with `PARTIAL REPORT: N of M runs done`, the threshold lines are labelled `so far PASS` or `so far FAIL`, and the last line is `OVERALL NOT FINAL: N of M runs done` instead of a verdict. `results.json` has `status: { complete, runs_done, runs_planned }` and the `settings` of the run. `node bench/report.ts <results.json>` prints the same partial text and exits 1.

```
node bench/run.ts --out DIR ...            # stopped or killed after some runs
node bench/run.ts --out DIR ... --resume   # same options: does only the runs that are not recorded
```

`--resume` reads the finished runs in `--out/results.json`, keeps them as they are, and runs only the missing ones. Rules:

- The settings must match what was recorded: mode, providers, seats, model, tasks (and so `--proof`), repeats, `--timeout-min`, `--research`, `--premortem`, `--overlap-review`, `--part-reviewers`, and in fake mode `--fake-profile` and `--seed`. If any differ, it exits 2 and names them. Nothing is written. A file written before this feature has no settings and cannot be resumed.
- A run that ended in an error is a finished run. It is kept as failed and is **not** redone. To redo it, use a new `--out` (or accept the failure in the report).
- A run that was in progress when the process died was never recorded, so it runs again. In real mode its build folder is left in the temporary directory.
- With no `results.json` in `--out`, `--resume` starts from the beginning.
- Real mode still needs `--confirm-spend`. The estimate it prints is for the whole plan, not only the runs left; the line starting `--resume:` says how many are left.
- Without `--resume`, a start whose `--out` holds a partial report is refused (exit 2), so it cannot bury unfinished work. A complete report in `--out` is replaced once the first new run finishes, as before.
- Do not run two benchmarks into one `--out`.

## Runs that ended in an error

A run that ended in an error (a build that exited non-zero, a missing measurement record) still has whatever numbers could be read, and those numbers are still counted: medians, ratios and extra defects are computed exactly as before. They are no longer presented as ordinary timings:

- In the runs table, the build wall, total wall and tokens of an errored run read `12.3 (error)`; the `error` column has the cause.
- In the comparison, a column `errored runs seq/swarm` gives the count per task, and a `WARNING` line gives the totals per variant.
- The `OVERALL` line, partial or final, ends with `(WITH ERRORED RUNS: sequential N, swarm M)`. The verdict word is not changed, but a `PASS` with errored runs exits 1.

## What is measured, and from where

- **Wall time**: `wall_ms` of the `build` stage in `.osa/runs/<id>/measurements.json`. The earlier stages (intake, research, spec) are the same for both variants and are left out of the comparison (they are in the table as "total wall").
- **Tokens**: the measurement record has no token counts. They come from the run's `token_breakdown` event (scope `run`) in `events.jsonl`: the providers' reported input + output + cache-creation tokens (cache reads are left out), else OSA's own estimate (characters / 4). The table says which. Sequential and swarm must use the same source to be comparable; mixed sources should be treated with suspicion.
- **Turns**: entries of the turn ledger in the record.
- **Parts overlapped**: true when two builder turns of one phase overlap in time in the record. It is how the harness knows the swarm really ran; a swarm run where it is false did not use the swarm, and the report says INCONCLUSIVE rather than PASS.
- **Tests passing**: `node --test` in the built repository. **Acceptance checks**: the task's `acceptance.mjs`.
- **Extra defects**: acceptance checks that fail in the swarm run and pass, by name, in the sequential run of the same task and repeat.
- **Several repeats**: per variant the median is used; overall ratios sum the per-task medians.

Verdicts per threshold are `PASS`, `FAIL` or `NO DATA` (a missing number is never a pass). The overall verdict is `PASS` only when all three pass and the swarm engaged on every task; `FAIL` if any threshold fails; otherwise `INCONCLUSIVE`.

## Caveats that matter for reading real results

- **Fake mode proves nothing about the swarm.** Its times and tokens are synthetic. It runs the real reader, acceptance and test code on a reference solution. It does not drive the OSA pipeline; driving the pipeline with fake provider CLIs is already covered by `src/osa/parallel-pipeline.test.ts`.
- **The gate.** The swarm refuses to run without a parallel-parts gate record for the exact build. Nothing outside tests writes one. Real mode writes a benchmark-only record to a temporary file named by `OSA_PARALLEL_GATE` (never `~/.osa`), claiming three passing runs that did not happen. Treat swarm results as results for an unreviewed switch.
- **Small tasks.** These tasks take minutes, so the review turn and swarm overhead weigh heavily; the 75% objective may be missed on them even if it holds on real phases. `docs/osa/DEFAULT_CHANGES.md` gives the paper bound: at most 75% when W >= 0.5R + 2O.
- **Sample size.** `docs/osa/MEASURING.md` asks for at least 3 repeats, same models, same starting commit and CLI versions. One run per variant is a smoke test, not evidence.
- **Defects are only what the acceptance checks see.** A defect no check names is not counted (`MEASURING.md` lists the other defect sources, which are not collected here).
- **Cost.** The estimate is a guess from per-task budgets (about 100k to 170k sequential tokens per task) and excludes retries and the stages before the build.

# Measuring Harnessify runs

Every Harnessify run writes a local measurement record. This page says what it holds, what it cannot show, and how to compare two versions of Harnessify fairly.

## Where the record lives

`.osa/runs/<osa-run-id>/measurements.json`, next to `build-turns.json` and `events.jsonl`. The `.osa/` directory is local and is never committed, so the record creates no commits and does not enter the project's history. It holds no prompt text, no secret values and no test output.

Writes are atomic (temporary file, fsync, rename). Two Harnessify processes on the same run id are not coordinated: the last writer wins. An existing record that cannot be parsed is never overwritten; the recorder turns itself off for that run and reports one warning.

## Fields

- `osa_run_id`, `created_at`, `updated_at`: identity and timestamps (ISO-8601 UTC).
- `sessions`: one entry per Harnessify process that opened the record, with `kind` `new`, `from_draft`, `from_spec` or `resume_build`. A record whose first session is not the kind you expect (for example it began as `resume_build`) is incomplete and is left out of before/after comparisons.
- `environment`: platform, CPU architecture, Node version, git version, Harnessify version and CPU count.
- `seats`: the two executor providers, their models, and the builder and reviewer models from config (model names only).
- `osa_process`: the flags. Parallel parts are off. The process level itself is in `process_level` below. `per_phase_full_suite` is `true` when Harnessify ran its own per-phase test gate for the run (Phase 3), and `false` for a run with no gate, such as one that started before Harnessify ran test commands.
- `starting_commit`: the full HEAD commit id read when the run started, or absent in records written before Phase 2. Use it for "same starting commit" in the comparison below.
- `stages`: wall time of each pipeline stage (`intake`, `research`, `spec`, `gate`, `baseline`, `build`, `application`, `summary`), with `outcome` `ok` or `stopped`. `baseline` is the one test run on the starting commit, after approval and before the first phase; it is absent when no baseline runs.
- `phases`: one span per phase dispatch, with the dispatch's own wall time (`dispatch_wall_ms`), the whole phase's wall time (`wall_ms`, which includes step 14), `ok`, `exit_code` and `resumed`.
- `turns`: one entry per provider attempt, taken from the build-turn ledger: phase, turn index, slot, role, provider, state, a known failure kind (anything else is stored as `null`), and wall time.
- `osa_suite_runs`: Harnessify's own test-command runs (kind `baseline` or `phase`, result, duration, tested commit, `stale`). A `phase` entry is one run on one code state, before a review or at acceptance. An entry is marked `stale: true` once the code state it tested is no longer the phase's current one (a commit that changed anything outside `runs/` came after it); only the flag changes, and `suite-runs.json` stays append-only, with staleness computed from git. This is a mirror. The authority for any acceptance decision is `.osa/runs/<id>/suite-runs.json`, and no decision code reads this record. Output is never in either file; it is kept only as a local tail under `.osa/runs/<id>/suite-output/`.
- `spec_sizes`: optional. One `{ phase, bytes }` entry per phase spec: phase 1 from the spec stage and each reviewer-written spec at its check. Bytes only, never text; records written before Phase 4 do not have it. It is for the before/after comparison of spec length and nothing reads it for a decision.
- `process_level`: optional. `{ level, classified, source }`, where `level` is `light` or `full`, `classified` is what the classifier said, and `source` is `classifier`, `config`, `flag` or `gate`. Records written before Phase 5 do not have it, and their runs were full. Light and full runs must not be compared with each other in a before/after comparison: compare runs at the same `process_level`.
- `agent_test_reports`: whether each turn left a self-report file: `present`, `absent` or `unreadable`.
- `agent_reported_test_runs`: the runs an agent said it made, labelled `source: "agent-reported"`, with scope, result and duration only.
- `not_observable`: the list below, always present.

## What cannot be observed

These four statements are written into every record, exactly as the code states them:

1. "How many test runs agents make inside their provider sessions, and their results: only the agents' own optional reports are available (agent_reported_test_runs), and OSA does not verify them."
2. "How a turn's wall time divides between waiting for the model and running tools or commands inside the provider."
3. "Time a provider spends queued or rate-limited on its own side."
4. "Work done before this measurement record existed (runs started by an older OSA version) and time between OSA processes (for example while a run waited to be carried on)."

## Agent self-reports are never evidence

An agent may write an optional self-report of its test runs. Harnessify keeps only the enum values (scope, result) and the duration as a number. Nothing else from the file reaches the record, and a missing, oversized or invalid report never changes a turn's outcome. A self-report is labelled as the agent's own and is never treated as proof that tests passed. Acceptance decisions must never read `agent_reported_test_runs`.

## A write failure is a warning, never a failure

If the record cannot be written, Harnessify reports one warning ("Harnessify could not write this run's measurement record ...; the build itself was not affected."), emits one `measurements_write_failed` event, and the build completes as it would otherwise. Later writes are still attempted, because the in-memory record stays complete.

## The fair before/after comparison

Speed claims for Harnessify must come from measured numbers produced this way. Running the comparison with real providers is not part of this work, and no speed claim is made until it has been run.

- **Same task**: the same prompt, the same `--file` inputs, and the same answers and acceptances.
- **Same models**: the same provider pair, seat models, builder and reviewer models, and the same provider CLI versions. Compare `seats` and `environment` between records and discard pairs that differ.
- **Same starting commit**: a clean checkout of one recorded commit for every run. Do not compare runs that started on different commits.
- **Repeated runs**: at least 3 runs per variant on the same machine, interleaved A/B/A/B to spread machine load. Report the median and the range of the turn, phase, stage and total wall times.
- **Defects found as well as speed**: a variant that is faster but finds fewer defects is not an improvement. Count each of these per run. Each count names its source; `src/osa/measuring-doc.test.ts` checks every artifact and field named here against the file that writes it.
  1. continuity retries and verdicts. Retries: `turn_index` above 0 for each `slot_index` in `build-turns.json` (`.osa/runs/<osa-run-id>/build-turns.json`). Verdicts: the `continuity_verdict` field of the run's JSON output (written by `src/cli/run.ts`). Harnessify stores no verdict in any file: not in the handoff record, `build-turns.json`, the event log or the driver log. A verdict can therefore only be counted from saved run output, and the handoff record is not its source;
  2. reviewer-reported problems: the `status`, `work_done` and `open_questions` fields of the reviewer's handoff record in `.osa/runs/<phase-run-id>/handoff/` (schema in `src/domain/relay.ts`);
  3. Harnessify test-command failures: entries of `osa_suite_runs` in `measurements.json` (`.osa/runs/<osa-run-id>/measurements.json`), with the durable store `suite-runs.json` (`.osa/runs/<osa-run-id>/suite-runs.json`) as the authority. Count only entries with `kind: "phase"` that are not stale and whose `result` is not `passed`. Baseline runs (`kind: "baseline"`) are reported separately and are not counted as defects in the build, and a stale entry describes code that was changed afterwards;
  4. application-check met and unmet: `runs/<osa-run-id>/application/evidence.json` (written by `src/agents/application.ts`) and the `application_check` event in `events.jsonl` (written by `src/osa/events.ts`);
  5. **Not yet defined.** No post-run check is defined in the repository, so this measure has no source and produces no count, and the check must be fixed before a comparison starts. When it is defined, it is to read the run's git history from `starting_commit` (a field of the measurement record, `src/osa/measurements.ts`) to HEAD. No new artifact is named for it;
  6. escaped defects: defects found by a person after the run. Harnessify writes nothing for this measure: no file or field holds it. A person counts it by hand, from one date fixed before the comparison starts, and records that date with the comparison notes.

## Reading a record

Use `MeasurementRecord` (`src/osa/measurements.ts`) to parse a record. A record that does not match the schema is not compared, and a later Harnessify run that finds such a file leaves it unchanged and does not measure that run. A change to `NOT_OBSERVABLE` or to the schema therefore needs a schema version step; see `docs/osa/DEFAULT_CHANGES.md`.

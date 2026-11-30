# Handoff from phase 1

Outcome: completed.

## Turns
- turn 0 executor/claude-code: completed
- turn 1 executor/claude-code: completed, continuity CONTINUED
- turn 2 reviewer/opencode-cli: completed, continuity CONTINUED

## Work done
- executor/claude-code: Implemented Part A of Phase 1 (measurement). Added measurementsPath and agentTestReportPath to src/util/paths.ts; added the measurements_write_failed event name at the end of OSA_EVENT_NAMES; added src/osa/measurements.ts with the MeasurementRecord schema, NOT_OBSERVABLE, turnsFromLedger, parseAgentTestReport, readAgentTestReport and the fail-soft MeasurementRecorder, including the size and file-type checks for agent reports, null failure kinds outside the known list, sanitised ledger wall times, and immutability of suite-run entries except the stale flag. Added src/osa/measurements.test.ts with 14 passing tests. Ran the measurements, paths and turn-ledger tests (all passing), npm run typecheck (clean) and the boundary scan (0 violations). Committed as d4dbd09. Part B (pipeline wiring, prompt self-report paragraph, e2e and doc tests, docs) and the full suite were not run in this turn.
- executor/claude-code: Implemented Part B of Phase 1 (measurement), commit f905abf. src/osa/pipeline.ts: OsaDeps.measurements seam; the recorder opens right after the event sink with the session kind taken from the options; environment (platform, Node, git version, OSA version from package.json, CPU count) and seats are set; stage spans for intake, research, spec, gate, build, application and summary; phase hooks record the phase start, dispatch end, ledger turns, agent self-reports and phase end; a stage still open at the end is ended as stopped; the wrapper flushes the recorder with a 5 second bound on both the normal and exception paths; a write failure adds one warning and emits measurements_write_failed. src/dispatch/prompt.ts and run-loop.ts: optional testReportAbsPath paragraph, omitted when absent, and the per-attempt report path from agentTestReportPath. New tests: src/osa/measurements-e2e.test.ts (5 tests: full record with the agent self-report labelled separately, marker search for prompt, secret and test output, directory obstacle, always-failing write, resume adding a session), a case in src/dispatch/prompt.test.ts, and src/osa/measuring-doc.test.ts (AC5, AC35, artifact names for defect measures, and a check that only the pipeline imports the measurement module). New docs: docs/osa/MEASURING.md, docs/osa/DEFAULT_CHANGES.md; README gained a Measurements section. Verification: npm run typecheck clean; node src/cli/main.ts doctor --boundary reports 0 violations; the full suite was run in three chunks with node --test --test-concurrency=4 covering all 176 test files: 1649 tests, 1633 pass, 0 fail, 16 skipped. Not done from the spec's Implications and Red-team sections: S4 starting_commit field and test; R2 bounded flush has no warning on timeout and no hung-write test; R4 rejection of changed fields in recordSuiteRun has no test; R5 schema fixture test; S1 to S3 end-to-end checks; S5 names four artifacts, the fifth and sixth defect measures have no artifact yet.
- reviewer/opencode-cli: Reviewed Phase 1 (commits d4dbd09, d359f73, f905abf) against PHASE_1_SPEC.md. Verified: npm run typecheck exit 0; node --test on src/osa/measurements.test.ts, src/osa/measuring-doc.test.ts and src/dispatch/prompt.test.ts: 46 pass, 0 fail; src/osa/measurements-e2e.test.ts: 5 pass, 0 fail; doctor --boundary: 170 files, 0 violations. Part A and Part B interfaces, tests 1-12, e2e tests 1-4, prompt paragraph, docs and README pointer are present and match the spec; R1, R3, R6 and S6 are implemented and tested. Flags (not overruled): S4 starting_commit absent from the record; R2 flush is bounded at 5 s but gives no warning on timeout and has no test; R4 unit test covers only a changed result, not tested_commit, duration_ms, kind or phase; R5 has no Phase 1 fixture test; S3 git ls-files/status check absent; S2 symlink case not tested; S5 fifth defect measure has no artifact. Also noted: closeMeasurements runs after the report object is built, so a warning pushed during the final flush may not reach the report. Wrote runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/spec/PHASE_2_SPEC.md (B1a: config tests section, test command detection, pin file, approval through the gate, safe runner with scrubbed env, opt-in whole-tree kill, no stall window, suite-runs.json store, baseline run, drift checks, legacy-run behaviour), which also carries the Phase 1 flags as required items. Committed as 8ee7a46.

## Files changed
- README.md
- docs/osa/DEFAULT_CHANGES.md
- docs/osa/MEASURING.md
- runs/272b62c6-506b-42cb-9177-9f308e1f6254/baby-prd.md
- runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/spec/PHASE_2_SPEC.md
- src/dispatch/prompt.test.ts
- src/dispatch/prompt.ts
- src/dispatch/run-loop.ts
- src/osa/events.ts
- src/osa/measurements-e2e.test.ts
- src/osa/measurements.test.ts
- src/osa/measurements.ts
- src/osa/measuring-doc.test.ts
- src/osa/pipeline.ts
- src/util/paths.ts

## Commits
- Add the per-run measurement record
- chore: capture a dispatched turn's uncommitted working-tree changes
- Wire the measurement record into the pipeline and add the test self-report prompt
- Add the Phase 2 spec: test command detection, approval, safe runner and baseline run

## Next steps recorded by the agents
- Part B: wire MeasurementRecorder into src/osa/pipeline.ts, add the optional testReportAbsPath paragraph to src/dispatch/prompt.ts and src/dispatch/run-loop.ts, and write the e2e and doc tests.
- Write docs/osa/MEASURING.md, docs/osa/DEFAULT_CHANGES.md and the README pointer.
- Run the full test suite (npm test), which takes 12 to 20 minutes, before Phase 1 is accepted.
- Add the boundary check that no decision code reads measurements.json (red-team R3) and the schema fixture test for later schema changes (R5).
- Add starting_commit (40 lowercase hex, HEAD at run start) to MeasurementRecord and a fake-provider e2e test that it equals the HEAD read before the run (S4).
- Add a unit test that recordSuiteRun rejects a change to result, tested_commit, duration_ms, kind or phase and leaves the stored entry unchanged (R4).
- Emit the measurement warning when a flush times out, and add an e2e test with a never-settling write that run returns ok within a bound with one warning (R2).
- Add a schema fixture test for records written by the Phase 1 schema, to be kept when the schema changes (R5).
- Add checks for an oversized self-report (memory stays flat), a FIFO and a directory self-report (returns within 5 seconds), and git ls-files and git status showing no .osa path after a fake-provider build (S1 to S3).
- Define the fixed post-run defect check before any comparison, so defect measures 5 and 6 in docs/osa/MEASURING.md have an artifact (Phase 3 fills osa_suite_runs).
- Phase 2 Part A: tests config section, src/osa/test-command.ts, src/osa/test-runner.ts, killTree option in runProcess, testCommandEnv, event names, measurement starting_commit and baseline stage, and the Part A unit tests.
- Phase 2 Part B: pipeline wiring (pin before TL;DR, approval after locked gate, baseline, drift after each phase, starting_commit, flush-timeout warning), test-command-e2e tests, carried-over S3/S4/R2 tests, docs.
- Run typecheck, the full suite once and doctor --boundary at the end of Phase 2 Part B.

## Open questions
- src/util/paths.ts and src/osa/events.ts are stored with CRLF line endings on disk (sha256 856a3c4e... and dd7284a5...), while their committed blobs hash to the values in the prior record (7718e3... and 622c793f...); both hashes are listed in artifacts_read for each file.
- The fixed post-run defect check (defect measure 5 in docs/osa/MEASURING.md) is still undefined; Phase 2 keeps it documented as not yet defined.

## Warnings
- chat log: credential-shaped content detected in phase 1 turn 2 (reviewer/opencode-cli, response entry). The log was written verbatim -- nothing was redacted, masked, or altered.

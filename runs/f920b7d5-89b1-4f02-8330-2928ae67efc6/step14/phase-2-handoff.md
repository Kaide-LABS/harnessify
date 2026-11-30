# Handoff from phase 2

Outcome: completed.

## Turns
- turn 0 executor/claude-code: completed
- turn 1 executor/claude-code: completed, continuity CONTINUED
- turn 2 reviewer/opencode-cli: completed, continuity CONTINUED

## Work done
- executor/claude-code: Implemented Part A of Phase 2 in commit ced885e. Added the optional tests config section (command, timeoutMs 10 s to 4 h with a 30 min default, baseline, detect) with defaults; the opt-in killTree option to runProcess (POSIX process group, Windows taskkill /T) and currentRunCancelled; testCommandEnv in safe-env.ts; testCommandPath, suiteRunsPath and suiteOutputPath in paths.ts; the four test_command and test_suite event names appended to OSA_EVENT_NAMES. New src/osa/test-command.ts: resolveTestCommand (config, package.json test script with npm, pnpm and yarn by lockfile, pytest, go, cargo; none, unknown and placeholder handling; never throws), createPin, readPin and writePin (a corrupt file throws and is kept), approvePin, checkTestCommandDrift (each kind recorded once, pinned argv never changed), describeTestCommand. New src/osa/test-runner.ts: runTestSuite (approval and argv checks before any spawn, HEAD read before the spawn, killTree on, no activity option, output tail of 16 KiB to a local log, cancel and timeout mapping, changed-path count outside .osa), readSuiteRuns and an append-only store that is never rewritten when it does not parse. measurements.ts: starting_commit (optional), setStartingCommit, the baseline stage. The SUITE_RESULTS enum moved to new src/osa/suite-results.ts so the runner does not import the measurement module. Tests: src/osa/test-command.test.ts (config, detection, AC13, pin, approval, drift, TL;DR lines), src/osa/test-runner.test.ts (AC14 unit, result mapping, corrupt store, AC16, AC17 timeout and cancel tree kill, AC18, output cap), src/osa/measurements-compat.test.ts (literal Phase 1 record, starting_commit, R4). Verification: npm run typecheck clean; the 31 tests of the new and measuring-doc files pass; exec, exec-activity, exec-longlived, exec-tree-kill, paths, osa-config, config-file and measurement suites pass; doctor --boundary reports 0 violations. Deviations from the spec: createPin takes the OSA run id as its first argument; runTestSuite returns { entry, changedPaths } instead of a bare entry; on Windows a missing program is detected by a PATH lookup before spawning, because the cmd.exe relaunch exits 1 there, so the 9009 mapping alone would record it as failed. Part A test 13 (spawn options without killTree) has no new spy test: the existing exec suite passes unchanged and covers the default path. The loadScale fixture named in the spec does not exist in this repository, so fixed short windows are used. Not run: the full suite (Part B runs it at the end). Part B work is not started.
- executor/claude-code: Implemented Part B of Phase 2 in commit c9838a3. src/osa/pipeline.ts: the test command is pinned after the spec gate is written and before the approval TL;DR, and the TL;DR shows it through the new testCommandLines input in src/osa/tldr.ts. On resume the saved pin is read; a missing pin gives one warning that the run predates the test command, and an unreadable pin gives one warning and is left unchanged. The pin is approved only after runGate returns locked. The baseline stage runs once, only when the pin is approved, has an argv and baseline is enabled, and no baseline entry exists in suite-runs.json: it runs a drift check, calls runTestSuite with kind baseline, mirrors the entry through recordSuiteRun, emits test_suite_run, and adds one warning for a result other than passed. Drift is checked after each phase in afterPhase through a fail-soft helper that emits test_command_changed and adds one warning per new drift. The starting commit is set from the HEAD read at run start. The final measurement flush is bounded by OsaDeps.measurements.flushWaitMs (default 5000 ms) and adds one timeout warning when it expires; the warnings array is shared with the report so warnings pushed during the flush reach it. New src/osa/test-command-e2e.test.ts has 14 fake-provider tests: unapproved, cancelled and unattended-refused gates; approved baseline with suite-runs.json and measurement mirror; failed baseline warning; baseline disabled; drift reported once with the pinned argv unchanged; no markers gives none; package.json plus go.mod gives unknown; legacy run without a pin; unreadable saved pin; starting commit; no .osa path committed; never-settling flush. src/osa/measuring-doc.test.ts gained a Phase 2 assertion and allows the new e2e file to import the measurement schema. Docs: DEFAULT_CHANGES.md has a Phase 2 section with 8 entries including tests.timeoutMs and the baseline run; MEASURING.md documents starting_commit, the baseline stage and suite-runs.json as the authority; README.md has the tests keys and one paragraph. Verification: npm run typecheck clean; node src/cli/main.ts doctor --boundary reports 0 violations (a dist build-stamp warning is printed because dist is not built). The full suite was run in three foreground chunks covering all 180 test files: 1690 tests, 1674 pass, 0 fail, 16 skipped. Not met: the git-status half of S3. Measurement and suite writers commit nothing under .osa/, but .osa/ is untracked and not git-ignored in a target repository, so git status lists it; the test asserts only git ls-files. Project memory (src/memory/derive.ts) commits .osa/memory by existing design, so the S3 test runs with memory disabled.
- reviewer/opencode-cli: Reviewed Phase 2 (commits ced885e and c9838a3) against PHASE_2_SPEC.md. Verified: npm run typecheck exit 0; node --test on src/osa/test-command.test.ts, test-runner.test.ts, measurements-compat.test.ts, measuring-doc.test.ts, measurements.test.ts and the tldr tests: 52 pass, 0 fail; src/osa/test-command-e2e.test.ts: 14 pass, 0 fail; doctor --boundary: 173 files, 0 violations. Present and matching the spec: tests config section, detection, pin file, approval only after a locked gate, runner with argv, scrubbed env, killTree and no activity option, suite-runs.json store, baseline stage, drift after each phase, legacy and unreadable-pin behaviour, starting_commit, R4 and R5 tests, symlink self-report case, flush-timeout warning, docs and README. Flags (not overruled): runTestSuite returns changedPaths but the pipeline ignores it, so the edge-case warning for files changed by the test command is missing; Part A test 13 (killTree off by default keeps spawn options) has no test; S3 git status half not met (.osa/ untracked and not ignored in target repos), test asserts only git ls-files; R2 test checks one warning but not the elapsed time bound; suite-output logs holding test output are not git-ignored, so an agent's git add -A could commit them. The on-disk hashes of src/osa/pipeline.ts, src/osa/tldr.ts and README.md differ from the prior record only by CRLF line endings; the committed blobs match the prior record's hashes, and both are listed. Wrote runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/spec/PHASE_3_SPEC.md (B1b: injected suite gate callback in run-loop before the reviewer and at acceptance, code-state equality ignoring runs/, reuse and staleness, one fix turn from the existing retry budget with a purpose field in the ledger, TESTS_NOT_PASSED exit code 26, reviewer suite paragraph, Tests lines in phase notes and summary, targeted-testing template wording, suite-output .gitignore) carrying the Phase 2 flags as required items. Committed as db4f6ac.

## Files changed
- README.md
- docs/osa/DEFAULT_CHANGES.md
- docs/osa/MEASURING.md
- runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/spec/PHASE_3_SPEC.md
- src/domain/osa-config.ts
- src/osa/events.ts
- src/osa/measurements-compat.test.ts
- src/osa/measurements.ts
- src/osa/measuring-doc.test.ts
- src/osa/pipeline.ts
- src/osa/suite-results.ts
- src/osa/test-command-e2e.test.ts
- src/osa/test-command.test.ts
- src/osa/test-command.ts
- src/osa/test-runner.test.ts
- src/osa/test-runner.ts
- src/osa/tldr.ts
- src/util/exec.ts
- src/util/paths.ts
- src/util/safe-env.ts

## Commits
- Add the test command detection, pin, approval, safe runner and suite-run store
- Wire the test command into the pipeline: approval, baseline run, drift checks and the starting commit
- Add the Phase 3 spec: one test-suite run per code state before review, fix turn and acceptance on the exact commit

## Next steps recorded by the agents
- Part B: add tldr.ts testCommandLines, wire the detect-and-pin step, approval after runGate locked, the baseline stage with its drift check, afterPhase drift warnings, setStartingCommit from the HEAD read at run start, the flush-timeout warning and the flushWaitMs dependency in pipeline.ts.
- Part B: resume handling for runs without a test-command.json (legacy, no pin, no baseline) and for unparseable pins (one warning, file not overwritten).
- Part B: write src/osa/test-command-e2e.test.ts (AC14, AC12 baseline, AC15, none and unknown, AC34 legacy, S4 starting_commit, S3 no .osa path in git status, R2 bounded flush).
- Part B: mirror each suite-run entry into the measurement record through recordSuiteRun without the extra fields, and emit test_suite_run.
- Part B: add a DEFAULT_CHANGES.md Phase 2 section that mentions tests.timeoutMs and the baseline run, update MEASURING.md and the README tests section, and extend measuring-doc.test.ts.
- Part B: run npm run typecheck, the full suite once with npm test, and node src/cli/main.ts doctor --boundary.
- Phase 3: run the pinned suite once per phase code state before the reviewer turn, record each attempt through recordSuiteRun, and accept a phase only on a passed entry for the exact commit, using suite-runs.json as the authority.
- Decide whether target repositories should git-ignore .osa/ (currently untracked and shown by git status); that is a new default and is listed as out of scope in the baby PRD, so it needs an explicit decision.
- Decide whether project memory should keep committing .osa/memory into target repositories (existing behaviour in src/memory/derive.ts).
- Define the fixed post-run defect check so measure 5 in docs/osa/MEASURING.md has an artifact.
- Decide the spec-stage behaviour when writing the test command pin fails: writePin currently throws and is not fail-soft.
- Phase 3 Part A: suite gate types and RunDispatchDeps/DriveDispatchDeps.suiteGate, src/osa/suite-gate.ts (sameCodeState, createSuiteGate, baseline label), ledger purpose field, run-loop before_review and acceptance calls with the fix turn, reviewer suite paragraph, TESTS_NOT_PASSED, suite-output .gitignore, killTree-default test, and the Part A tests.
- Phase 3 Part B: pipeline wiring of the gate, changed-paths warnings for baseline and phase runs, Tests lines in step 14 and the summary, targeted-testing wording in spec.ts, prompt.ts and initialExecutorContext, phase3 e2e tests including resume after TESTS_NOT_PASSED, plain writePin failure message, R2 elapsed-time assertion, docs.
- Run typecheck, the full suite once and doctor --boundary at the end of Phase 3 Part B.

## Open questions
- On Windows, a command missing from PATH makes the cmd.exe relaunch exit 1 on this machine, not 9009 as the spec's mapping assumes. Part A handles missing programs with a PATH lookup before spawning. The 9009 rule is kept as written and has not been observed on this machine.
- Should .osa/ be ignored by target repositories? The Phase 2 S3 git-status check cannot pass until this is decided.
- Should project memory stop committing .osa/memory into target repositories?
- Should target repositories ignore .osa/ as a whole? Phase 2's S3 git-status check cannot pass until this is decided; the PRD lists keeping OSA files out of the target's history as out of scope.
- Should project memory keep committing .osa/memory into target repositories (existing behaviour in src/memory/derive.ts)?
- The fixed post-run defect check (defect measure 5 in docs/osa/MEASURING.md) is still undefined.

## Warnings
- chat log: credential-shaped content detected in phase 2 turn 2 (reviewer/opencode-cli, response entry). The log was written verbatim -- nothing was redacted, masked, or altered.

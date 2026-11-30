# Handoff from phase 3

Outcome: NOT completed (exit 11).

## Turns
- turn 2 executor/claude-code: blocked

## Work done
- executor/claude-code: Part A of Phase 3 is partly implemented and committed as 70bbd11. Done: src/dispatch/suite-gate-types.ts (SuiteVerdict, PhaseSuiteGate, BaselineLabel); suiteGate on RunDispatchDeps and DriveDispatchDeps, forwarded to every phase by driver-loop.ts; src/osa/suite-gate.ts (sameCodeState, createSuiteGate with reuse of a pass for the same code state, runs/-only commits treated as the same code, staleness mirrored into the measurement record, store-unreadable handling, baseline label, one changed-paths warning); the suite-output/.gitignore written by runTestSuite before the first log; the optional purpose field on turn-ledger entries; TESTS_NOT_PASSED = 26 in ExitCode; the reviewer suite paragraph in prompt.ts; in run-loop.ts the before_review and acceptance calls, one bounded fix turn for the last executor slot, and RunResult.tests. Tests passing: src/osa/suite-gate.test.ts (6: code state, no command, reuse and stale marking, non-pass re-run only by a fresh gate, unreadable store leaves bytes unchanged, baseline labels); four new tests in src/dispatch/run-loop.test.ts (gate order and reviewer paragraph, one fix turn with purpose fix and FIX NOTICE, TESTS_NOT_PASSED after the fix with no reviewer turn, acceptance failure with no fix turn); the suite-output .gitignore test in src/osa/test-runner.test.ts. Verification: npm run typecheck clean; node src/cli/main.ts doctor --boundary reports 0 violations; 165 tests in dispatch prompt, turn-ledger, driver-loop, driver-hooks, run-loop-resume, run-loop-monitor, turn-resume, osa test-command, test-command-e2e, measurements, measurements-compat and util exec and paths pass. Not done from Part A: test 7 at run-loop level (a real timeout, a cancel and a missing program each ending in TESTS_NOT_PASSED with work kept; only the classification is covered, at gate level); test 8 (no fix turn when the last executor slot already used its continuity retry); test 9 (a spy with no gate showing no suite call and an unchanged reviewer prompt); the Phase 2 carry-over test 13 (killTree off by default keeps spawn options) in the src/util exec tests. Part B and the Phase 3 docs are not started. The full suite was not run.
- executor/claude-code: Resumed after the earlier turn. Part A code from commit 70bbd11 is unchanged (suite gate types and module, run-loop before_review and acceptance calls, one fix turn, TESTS_NOT_PASSED 26, ledger purpose field, reviewer suite paragraph, suite-output .gitignore). This turn added one test in src/dispatch/run-loop.test.ts (Part A test 9): a run without a suiteGate has no suite paragraph in the reviewer prompt and no tests field in the result. It passes, typecheck is clean, and it is committed as ddc603c. Still not done from Part A: test 7 at run-loop level (real timeout, cancel and missing program each ending in TESTS_NOT_PASSED with work kept); test 8 (no fix turn when the last executor slot already used its continuity retry); the Phase 2 carry-over test that killTree is off by default (it is only observable through POSIX process groups, and the boundary rules keep child_process out of tests, so no test was written). Part B and the Phase 3 docs are not started. The full suite was not run.

## Files changed
- runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/step14/executor-context.md
- runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/step14/phase-3-handoff.md
- runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/step14/phase-3-summary.md
- runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/summary.md
- src/dispatch/driver-loop.ts
- src/dispatch/prompt.ts
- src/dispatch/run-loop.test.ts
- src/dispatch/run-loop.ts
- src/dispatch/suite-gate-types.ts
- src/dispatch/turn-ledger.ts
- src/domain/errors.ts
- src/osa/suite-gate.test.ts
- src/osa/suite-gate.ts
- src/osa/test-runner.test.ts
- src/osa/test-runner.ts

## Commits
- Add the per-phase test-suite gate to the run loop: one suite run per code state before review, acceptance on the exact commit
- chore: step 14 handoff for phase 3 of OSA run f920b7d5-89b1-4f02-8330-2928ae67efc6
- chore: run summary for OSA run f920b7d5-89b1-4f02-8330-2928ae67efc6
- Test that a run without a suite gate adds no suite paragraph to the reviewer prompt and no tests field to the result

## Next steps recorded by the agents
- Part A: add the run-loop test for a timeout, a cancel and a missing program, each ending in TESTS_NOT_PASSED with all commits and uncommitted files kept (Part A test 7).
- Part A: add the run-loop test that a failing suite gets no fix turn when the last executor slot already used its continuity retry (Part A test 8).
- Part A: add the no-gate spy test (no suite call, reviewer prompt has no suite paragraph) (Part A test 9).
- Part A: add the Phase 2 carry-over test that killTree is off by default and the spawn options are unchanged, in the src/util exec tests.
- Part B: wire the gate in src/osa/pipeline.ts (build it from the approved pin, pass it through deps.drive, feed RunResult.tests into step 14 and the summary, emit the changed-paths warning for the baseline run).
- Part B: targeted-testing wording in src/osa/spec.ts, src/dispatch/prompt.ts protocol text and initialExecutorContext in src/osa/step14.ts, with the template test.
- Part B: src/osa/phase3-e2e.test.ts (tests 1 to 9 of Part B), writePin plain failure message with its test, R2 elapsed-time assertion, Phase 3 sections in DEFAULT_CHANGES.md, MEASURING.md and README.
- Run npm run typecheck, the full suite once and node src/cli/main.ts doctor --boundary at the end of Part B.
- Part A: run-loop test for a timeout, a cancel and a missing program each ending in TESTS_NOT_PASSED with all work kept (test 7).
- Part A: run-loop test that no fix turn is dispatched when the last executor slot already used its continuity retry (test 8).
- Part A: a killTree-off-by-default test, with a way to observe spawn options that respects the boundary rules.
- Part B: pipeline wiring of the gate, including SuiteGate.warnings and the baseline changed-paths warning; Tests lines in step 14 and the summary; targeted-testing wording in spec.ts, prompt.ts and initialExecutorContext; src/osa/phase3-e2e.test.ts; writePin plain failure message; R2 elapsed-time assertion; Phase 3 docs.

## Open questions
- The one-fix-per-phase rule is checked against the ledger, so it survives a resume, but the continuity-retry check that gates the fix turn is held in memory only. A resumed phase cannot tell whether its last executor slot already used its continuity retry. Should that be recorded in the ledger?
- SuiteGate.warnings (the changed-paths warning) is not yet read by any caller; Part B's pipeline wiring must include it in the run warnings.
- The check that the last executor slot already used its continuity retry is held in memory, so a resumed phase cannot see it. Should it be recorded in the ledger?
- SuiteGate.warnings is not yet read by any caller.

## Problems
- turn reported status "blocked"

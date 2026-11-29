# Handoff from phase 1

Outcome: completed.

## Turns
- turn 0 executor/opencode-cli: completed
- turn 1 executor/claude-code: completed, continuity CONTINUED
- turn 2 reviewer/opencode-cli: completed, continuity CONTINUED

## Work done
- executor/opencode-cli: Part A of Phase 1 implemented and committed (a13bc6a). A.1: ActivityEvent/ProcessStop/TurnMonitor types, RawInvocationResult.stop, TurnRequest.monitor, RunConfig turn_timeout_ms default 7200000 and optional turn_stall_ms. A.2: src/domain/turn-limits.ts. A.3: ProvidersConfig turnTimeoutMs default 7200000 plus turnStallMs default 600000; DriveConfig turn_timeout_ms default 7200000 plus turn_stall_ms; buildPhaseRunConfig exported and threads turn_stall_ms; pipeline passes turnStallMs; driver.test.ts default assertion updated to 7200000. A.4: src/util/process-tree.ts (ps / PowerShell Get-CimInstance through runProcess, descendantsOf, isPidAlive). A.5: runProcess activity watchdog (spawnMonitored: stall/ceiling, non-overlapping probe rounds, detached POSIX spawn, taskkill /T /F or process-group kill, tracked-PID kill, drain timer, cmd.exe relaunch keeping startedAt with viaCmdShim, cancel scope); non-monitored path unchanged. A.6: failure kinds stalled/ceiling, formatDuration, ACTIVITY_KIND_LABELS, describeStop, classifyFailure first check, labelFailure adds stop to details. A.7: src/dispatch/activity.ts (commit, file-change, session-log, process-tree probes, sessionLogTargets, encodeClaudeProjectDir, defaultActivityProbes). A.8: runTurn passes activity when req.monitor is set (activityProbesFn injectable); run-loop resolves limits via resolveTurnLimits, applies RunDispatchDeps.monitorOverride, sets timeoutMs to the ceiling and monitor on every TurnRequest; network retry unchanged. A.9 tests: fake-provider-kit.test.ts, exec-activity.test.ts (AC1-AC6 plus non-monitored regression), process-tree.test.ts, activity.test.ts, failure-kind.test.ts additions, turn-limits.test.ts (AC7, AC8, clamping, buildPhaseRunConfig threading). npm run check passed (typecheck, 1440 tests with 0 failures and 15 skipped, boundary scan). package.json unchanged; no new non-test file imports node:child_process. Deviations from the literal spec: (1) the Windows PowerShell process-table script also filters out conhost.exe, because Windows attaches a conhost.exe child to every console process and counting it made every provider look permanently busy (verified on this machine); (2) a probe round in which any fingerprint probe only took its first baseline does not decide a stall, because otherwise a first round slower than the stall window (PowerShell) stopped a process that was changing files (observed in the AC2 test); (3) the ceiling timer re-arms if it fires before now()-startedAt reaches the ceiling (Windows timer granularity reported 2499 ms for a 2500 ms ceiling); (4) killTrackedPids never kills process.pid; (5) the kit adds fakeEnv() (drops NODE_TEST_CONTEXT, which otherwise makes a child node swallow its stdout under the test runner) and loadScale()/measureLoad(), which stretch the 400 ms stall window, ceilings and fake durations by a factor of 1 to 5 only when node start-up or a process-table snapshot is slow (factor 1 on an idle machine), because under the full parallel suite the exact windows produced false results. The staged runs/1d2e8c4f-.../step14 and summary.md files present before this turn were not part of this commit and remain staged.
- executor/claude-code: Part B of Phase 1 done and committed (abbe89b). Added src/dispatch/turn-monitor.test.ts (runTurn with a fake claude-code adapter, real temp repo and real commit, file-change and session-log probes: AC1 stalled message with last sign of life and ISO time, AC2 ceiling not before 2500 ms with files kept, AC3 session log under CLAUDE_CONFIG_DIR ends in MissingHandoffError, AC4 commits, AC5 silent child with the real process-tree probe, AC6 ceiling message naming process output, and a commit-then-silent case showing no rollback). Added src/dispatch/run-loop-monitor.test.ts (stalled first turn gives ExitCode.TURN_TIMEOUT, problems[0] matches /stalled/, sleepFn never called, one provider invocation, HEAD unchanged; turn_stall_ms from RunConfig reaches TurnRequest.monitor and activity.stallMs). Added src/util/exec-tree-kill.test.ts (cross-platform grandchild kill plus a Windows cmd.exe .cmd shim test; no provider or grandchild PID survives). Added src/util/exec-activity-edge.test.ts (slow probe, throwing and error probes with at most 3 errors listed, stall above ceiling both through resolveTurnLimits clamping and directly, exit during a round with no unhandled rejection, non-overlapping rounds, cancel scope abort, process-table listing error, own PID in trackedPids never killed, opencode win32 without LOCALAPPDATA). README.md: config line now shows turnTimeoutMs 7200000 and turnStallMs 600000, plus a Build-turn monitoring subsection (ceiling meaning, signs of life, non-build calls unchanged, worst-case 2 h per turn and 6 h per phase with advice to lower turnTimeoutMs, example messages, tree kill, known limitations including helper children, the 2000-file cap, leftover .git/index.lock and best-effort session-log paths). src/util/exec.ts: on POSIX a monitored child's process group is now killed with SIGKILL when OSA receives SIGINT/SIGTERM/SIGHUP or exits (Implications S4); the hooks are removed on settle. Verification: npm run typecheck passes; package.json unchanged; exec.ts is still the only non-test file importing node:child_process for the new code. The targeted new and Part A monitor test files pass when run on their own (exec-activity, exec-activity-edge, exec-tree-kill, turn-monitor, run-loop-monitor, exec). Two full npm run check runs on this machine (CPU at 100 percent from unrelated processes, a pre-existing preflight test took 80 s) finished with 1434 tests passing, 15 skipped and process-spawning tests timing out at their 20000 ms limit, in the first run 8 of Part A and Part B monitor tests plus one pre-existing preflight test, in the second 11 of them (turn-monitor, run-loop-monitor and the exec-activity AC1 to AC3 tests); no assertion failed in any of them. To lower cost, the turn-monitor and run-loop-monitor tests drop the PowerShell process-table probe except AC5, and the tree-kill tests use unscaled 5000 ms windows. The full-suite check has therefore not been seen green on this loaded machine after Part B.
- reviewer/opencode-cli: Reviewed Phase 1 (commits a13bc6a, 74d37ee, abbe89b) against PHASE_1_SPEC.md. Config, RunConfig/DriveConfig, turn-limits, failure-kind (formatDuration, describeStop, classifyFailure first check, labelFailure stop detail), turn.ts activity wiring, run-loop monitorOverride and resolveTurnLimits threading, pipeline turn_stall_ms, process-tree, activity probes, exec.ts watchdog/tree kill and README section match the spec. Only exec.ts imports node:child_process (other hits are comments). npm run typecheck passes. Unit tests turn-limits, failure-kind, activity, process-tree, driver: 65 pass, 1 skipped. Sequential run (--test-concurrency=1) of exec-activity, turn-monitor, run-loop-monitor, exec-tree-kill: 17 of 18 pass; turn-monitor AC3 (runTurn session-log growth) failed once and passed when re-run alone, so it is flaky. Flags (not overruled): AC3 runTurn test flaky; Implications S6 not implemented; S1 only guards OSA's own PID; S3 covered by README limitation only; S4 POSIX group kill untested; spec-text deviations conhost.exe exclusion and no stall decision on a baseline round; full npm run check not seen green on this machine. Wrote and committed runs/1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7/spec/PHASE_2_SPEC.md (durable turn ledger, session ids before spawn, SESSION_SUPPORT constant from installed help, claude/opencode argv, OpenCode rejected-create fallback, README, and Part B items carrying the Phase 1 findings: AC3 flake, S6, S1, S4 test, full-suite run) in commit 6c83480.

## Files changed
- README.md
- runs/1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7/spec/PHASE_2_SPEC.md
- runs/1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7/step14/executor-context.md
- runs/1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7/step14/phase-1-handoff.md
- runs/1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7/step14/phase-1-summary.md
- runs/1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7/summary.md
- src/dispatch/activity.test.ts
- src/dispatch/activity.ts
- src/dispatch/driver-loop.ts
- src/dispatch/failure-kind.test.ts
- src/dispatch/failure-kind.ts
- src/dispatch/fake-provider-kit.test.ts
- src/dispatch/run-loop-monitor.test.ts
- src/dispatch/run-loop.ts
- src/dispatch/turn-monitor.test.ts
- src/dispatch/turn.ts
- src/domain/driver.test.ts
- src/domain/driver.ts
- src/domain/osa-config.ts
- src/domain/run.ts
- src/domain/turn-limits.test.ts
- src/domain/turn-limits.ts
- src/osa/pipeline.ts
- src/util/exec-activity-edge.test.ts
- src/util/exec-activity.test.ts
- src/util/exec-tree-kill.test.ts
- src/util/exec.ts
- src/util/process-tree.test.ts
- src/util/process-tree.ts

## Commits
- feat: activity-based stall detection for build turns
- chore: capture a dispatched turn's uncommitted working-tree changes
- test: build-turn monitoring end to end; docs for turnStallMs/turnTimeoutMs; kill the provider group when OSA exits
- spec: phase 2 blueprint for durable build-turn session ids

## Next steps recorded by the agents
- Part B: src/dispatch/turn-monitor.test.ts through runTurn (B.1), src/dispatch/run-loop-monitor.test.ts through runDispatch (B.2), src/util/exec-tree-kill.test.ts cross-platform and Windows cmd-shim tree kill (B.3), edge cases B.4 (slow/throwing/error probes, stall >= ceiling, exit during round, cancel scope, list error, opencode win32 without LOCALAPPDATA).
- Part B: README.md config block and Build-turn monitoring subsection (B.5), including the known limitations (long-lived helper child, 2000-file cap, possible leftover .git/index.lock) and the worst-case cost note from Implications S3/S5.
- Implications S4 (kill the detached POSIX provider group when OSA itself receives SIGINT/SIGTERM) and S6 (say in the stall message or details that no session log was found) are not implemented yet.
- Reuse measureLoad()/loadScale() and fakeEnv() from src/dispatch/fake-provider-kit.test.ts in Part B tests that spawn fake providers.
- Re-run npm run check on a machine that is not CPU-saturated and confirm the 20000 ms process-spawning tests pass in the full parallel suite.
- Implications S6 (stall message saying that no session log was found) is not implemented: it conflicts with the Part A requirement that sessionLogProbe returns a stable absent fingerprint without an error.
- Implications S1 is only covered for OSA's own PID: killTrackedPids kills any tracked PID that is still alive, and only processTreeProbe supplies descendants of the provider.
- Implications S3 test with a held .git/index.lock is not written; the leftover-lock limitation is documented in the README instead.
- The POSIX SIGINT/SIGTERM group kill (S4) is untested on this Windows machine; a POSIX-only test that signals a parent running a monitored fake is still to be written.
- Phase 2 Part A: implement PHASE_2_SPEC.md sections A.1 to A.9.
- Phase 2 Part B: implement sections B.1 to B.6, including the carried Phase 1 findings in B.5.
- Run npm run check on a machine that is not CPU-saturated and confirm the full suite is green.

## Open questions
- The conhost.exe exclusion and the no-stall-on-baseline-round rule go beyond the literal spec text; the reviewer should confirm they are acceptable.
- Test windows are stretched by loadScale() (factor 1 to 5) on a loaded machine; the reviewer should confirm this is acceptable against AC23's injected-window wording.
- Is the conhost.exe exclusion and the no-stall-on-baseline-round rule from Part A acceptable against the literal spec text?
- Test windows are stretched by loadScale() (factor 1 to 5); is that acceptable against AC23's injected-window wording, given that process-spawning tests still time out at 20000 ms under heavy machine load?
- Whether the installed OpenCode help confirms that run --session creates a missing session (2.x wording); PHASE_2_SPEC.md A.1 makes OpenCode 'none' otherwise.
- Whether the conhost.exe exclusion and the no-stall-on-baseline-round rule are accepted as deviations from the literal Phase 1 spec text (Phase 2 spec records them as accepted).

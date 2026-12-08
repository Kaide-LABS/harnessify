# Handoff from phase 2

Outcome: completed.

## Turns
- turn 0 executor/opencode-cli: completed
- turn 1 executor/claude-code: completed, continuity CONTINUED
- turn 2 reviewer/opencode-cli: completed, continuity CONTINUED

## Work done
- executor/opencode-cli: Part A of Phase 2 implemented and committed (efa15f4). A.1: ran only --help/--version of the installed CLIs: claude 2.1.211 lists --session-id <uuid> and -r/--resume; opencode v2.1.1 'opencode run --help' says '--session, -s string  Session ID to continue, or to create if it does not exist' (2.x wording, so caller-chosen); codex-cli 0.160.0 shows 'resume' by id (own ids only); agy 1.5.19 shows '--conversation  Resume a previous conversation by ID'; copilot not installed on this machine. A.2: src/domain/session.ts (SESSION_SUPPORT_KINDS, SessionSupport, TurnSession, newSessionId with rejection-sampled ses_ ids, isValidSessionId). A.3: src/adapters/session-support.ts (claude-code and opencode-cli caller-chosen, codex/copilot/antigravity none, verbatim evidence, header with verification date and versions). A.4: TurnRequest.session; RunConfig and DriveConfig ledger_run_id (z.uuid().optional()); buildPhaseRunConfig threads it; pipeline passes ledger_run_id: runId; buildTurnsPath in src/util/paths.ts. A.5: src/dispatch/turn-ledger.ts (TURN_STATES, TurnLedgerEntry, BuildTurnLedger, readTurnLedger, upsertTurnLedgerEntry with tmp+fsync+rename, POSIX dir fsync, Windows rename retry 5x50ms, per-path write chain, corrupt file never overwritten) and new LedgerError in src/domain/errors.ts (exit code INTERNAL, code LEDGER). A.6: claude-code argv --session-id/--resume and opencode argv --session from SESSION_SUPPORT; sessionRejected detail on 'No conversation found with session ID' (claude, stderr or stdout) and 'session not found' (opencode, error event or stderr); argv unchanged without a session. A.7: dispatchOneAttempt generates the session (sessionIdFn injectable via RunDispatchDeps), reads head_before, writes the started ledger entry before runTurn (a write failure throws LedgerError and nothing spawns), puts session on the TurnRequest, and updates the entry after the turn (completed/stopped/failed, commits from the reconciled record or commitsBetween, failure_kind, ended_at; a thrown error updates to failed and is rethrown); slotIndex threaded to all four call sites; runTurn passes sessionId to the probes. A.8: ActivityProbeInput.sessionId; claude-code target narrows to projects/<enc>/<id>.jsonl when enc <= 200 chars. A.9 tests: session.test.ts, session-support.test.ts, turn-ledger.test.ts (round trip, in-place replace, 20 concurrent upserts, corrupt file kept with LedgerError, unwritable directory, session refinements, no .tmp left), claude-code/opencode-cli argv and sessionRejected tests, activity.test.ts narrowing test. Verification on this machine: npm run typecheck passes; node --test --test-concurrency=4 over src/dispatch/*.test.ts: 244 tests, 243 pass, 1 skipped, 0 fail; the same over every other test file: 1239 tests, 1225 pass, 14 skipped, 0 fail; doctor --boundary: 163 files scanned, 0 violations; package.json unchanged; turn-ledger.ts imports only node:fs/promises, node:path, node:crypto and zod. The ledger session refinement currently requires id null exactly when support is none; Part B relaxes it for the OpenCode rejected-create re-run (B.2).
- executor/claude-code: Part B of Phase 2 done and committed (1209cf8, c766191, 79652e8). B.1: src/dispatch/session-ledger.test.ts runs runDispatch with real adapters' argv and recording runProcess functions: AC9 (claude-code uuid in the ledger, state started, before runProcess is called; argv has --session-id <uuid>), AC10 (opencode ses_ id; argv has --session <id>), AC11 for codex, copilot and antigravity (ledger session none/null/none, no TurnRequest.session, no session flag, sessionIdFn never called), a three-slot phase (three completed entries with their commits, reviewer has its own session id, ledger_run_id puts the file under that id and nothing under the phase run id, session id appears at most once in the chat log and not in the hand-over record), a stalled turn (entry stopped, failure_kind stalled, the commit made before the stall listed), a spawn that throws (entry visible as started inside the spawn, failed afterwards, error propagates), and an unwritable ledger path (LedgerError, runProcess never called). B.2: runTurnLoop re-dispatches a slot once without a session when an opencode-cli create-mode turn reports details.sessionRejected and left HEAD and the working tree unchanged (run-loop.ts rejectedCreateMadeNoWork, DispatchOneAttemptInput.noSession); the refused entry is failed/session_rejected, the re-run has its own turn_index and session {caller-chosen, null, none}, later retries of that slot also run without a session, the next slot tries a session again; a refusal after file changes is not retried. The TurnLedgerSession refinement now only requires id null when support is none (mode none exactly when id is null is kept); turn-ledger.test.ts covers it. B.3: two runDispatch calls with the same ledger_run_id append to one ledger and keep a pre-existing entry and the first phase's entries untouched. B.4: README 'Build-turn sessions' subsection with the ledger description and the provider table from SESSION_SUPPORT evidence. B.5: S6 - ActivityProbe.summary?(), ProcessStop.notes (at most 3, only present when non-empty), describeStop appends ' Notes: ...', sessionLogProbe reports 'no provider session log was found (<first target>)' when every sampled round was absent; S1 - killTrackedPids only kills PIDs from a probe marked by trustTrackedPids (the process-tree probe, which also drops OSA's own PID); a hostile probe returning process.pid and an unrelated child kills neither (tests in exec-activity-edge.test.ts); S4 - POSIX-only SIGTERM test added (skipped on this Windows machine, so it has not been run); AC3 flake - the runTurn session-log test now uses the narrowed <session-id>.jsonl target and a stall window of at least three measured node start-up times (measureLoad now also returns bootMs), passed 3 of 3 sequential runs. Verification on this machine: npx tsc passes; doctor --boundary 163 files, 0 violations; package.json unchanged; no new non-test file imports node:child_process. A single node --test run of all of src with --test-concurrency=2 hit my 580 s limit (exit 124) after 1089 passing tests and 2 failures in src/osa/step14.test.ts and src/osa/summary.test.ts; step14.test.ts passes alone (11 of 11). I then ran the whole suite in three foreground chunks with --test-concurrency=2: src/dispatch+util+adapters+domain 531 tests, 527 pass, 4 skipped, 0 fail; src/osa+cli+verify+ports+mcp 495 tests, 489 pass, 6 skipped, 0 fail; src/agents+code-index+features+memory+research+setup+trim 260 tests, 259 pass, 1 skipped, 0 fail. npm run check itself was not run as one command.
- reviewer/opencode-cli: Reviewed Phase 2 (commits efa15f4, 1209cf8, c766191, 79652e8) against PHASE_2_SPEC.md using the diff and the prior turn's artifacts. Read all 12 files the prior turn wrote, plus session.ts, session-support.ts, the adapter argv changes, turn.ts, paths.ts, driver.ts, driver-loop.ts, pipeline.ts and errors.ts. Verification on this machine: npx tsc passes. session, session-support, claude-code, opencode-cli, turn-ledger, activity, session-ledger, turn-limits and failure-kind tests: 88 tests, 87 pass, 1 skipped. run-loop, run-loop-monitor, turn-monitor, exec-activity-edge and driver tests at --test-concurrency=2: 94 tests, 93 pass, 1 skipped. doctor --boundary: 163 files, 0 violations. package.json unchanged. No new non-test file imports node:child_process (the other matches are pre-existing comments). The ledger is written durably before the spawn, the argv carries the recorded id, codex/copilot/antigravity use the fallback, and the README table matches SESSION_SUPPORT. Findings flagged in PHASE_3_SPEC.md (not overruled): R1, a ledger 'completed' entry is written before the continuity verdict, so it does not prove the slot was accepted. R2, a dead slotNoSession spread on the first dispatch of each slot. R3, npm run check was not run as one command, and the POSIX S4 test has never run. R4, the rejected-create retry requires a clean working tree, which would never hold on resume. Wrote and committed runs/1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7/spec/PHASE_3_SPEC.md (commit 75ed467). It covers the read-only resume-safety check, the turn plan from the ledger with continuity re-verification, resume mode in runTurnLoop with reopen and new-session notes, the reopen-refused fallback, the no-discard rewind target, driver and pipeline threading, pre-change discovery from hand-over records, osa_build session_id, end-to-end tests for AC12-AC19, README changes and the carried findings.

## Files changed
- README.md
- runs/1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7/spec/PHASE_3_SPEC.md
- src/adapters/claude-code.test.ts
- src/adapters/claude-code.ts
- src/adapters/opencode-cli.test.ts
- src/adapters/opencode-cli.ts
- src/adapters/session-support.test.ts
- src/adapters/session-support.ts
- src/dispatch/activity.test.ts
- src/dispatch/activity.ts
- src/dispatch/driver-loop.ts
- src/dispatch/failure-kind.ts
- src/dispatch/fake-provider-kit.test.ts
- src/dispatch/run-loop.ts
- src/dispatch/session-ledger.test.ts
- src/dispatch/turn-ledger.test.ts
- src/dispatch/turn-ledger.ts
- src/dispatch/turn-monitor.test.ts
- src/dispatch/turn.ts
- src/domain/driver.ts
- src/domain/errors.ts
- src/domain/run.ts
- src/domain/session.test.ts
- src/domain/session.ts
- src/osa/pipeline.ts
- src/util/exec-activity-edge.test.ts
- src/util/exec.ts
- src/util/paths.ts

## Commits
- feat: record build-turn session ids in a durable ledger before spawn
- feat: re-run an OpenCode turn without a session when a created id is refused; test session ids end to end
- feat: note a missing session log in a stall message; only the process-tree probe's PIDs are killed at a stop; make the session-log runTurn test independent of start-up time; POSIX SIGTERM group-kill test
- docs: build-turn sessions, the turn ledger and the per-provider session support table
- spec: phase 3 blueprint for resuming a build at its unfinished turn

## Next steps recorded by the agents
- Part B.1: src/dispatch/session-ledger.test.ts through runDispatch (AC9, AC10, AC11, three-slot phase, ledger_run_id placement, stalled entry, crash simulation, ledger write failure means no spawn).
- Part B.2: OpenCode rejected-create re-dispatch without a session, failure_kind session_rejected, and relaxing the TurnLedgerSession refinement to allow support caller-chosen with id null and mode none for that case.
- Part B.3 edge cases, B.4 README 'Build-turn sessions' subsection using the SESSION_SUPPORT evidence strings, B.5 carried Phase 1 findings (AC3 flake, S6 notes, S1 tracked PIDs, S4 POSIX test, full suite run).
- Phase 3: resume at the earliest unfinished slot using the latest non-completed ledger entry of that slot, reopening the recorded session with the reopen flag and the cut-off note.
- Run the POSIX-only SIGTERM group-kill test in exec-activity-edge.test.ts on a Linux or macOS machine.
- Run npm run check as one command on a machine that is not saturated.
- Phase 3 Part A: implement PHASE_3_SPEC.md sections A.1 to A.7 (git helpers, resume-safety, turn-resume planner from the ledger, run-loop resume mode, driver/pipeline threading, tests).
- Phase 3 Part B: implement sections B.1 to B.6 (pre-change discovery, osa_build session_id, end-to-end tests for AC12-AC19, README, full-suite run).
- Run npm run check as one foreground command on a machine that is not saturated.
- Run the POSIX-only S4 SIGTERM group-kill test in src/util/exec-activity-edge.test.ts on Linux or macOS.

## Open questions
- codex-cli 0.160.0 and agy 1.5.19 help show resume-by-id flags (codex 'resume', agy '--conversation') but no flag to create a new session under a caller-chosen id; both are recorded as none per the spec. Copilot was not installed on the verifying machine, so its entry is 'not installed' and none.
- For an ok outcome whose record status is blocked or halted, the ledger entry is 'failed' with failure_kind set to the record status ('blocked'/'halted'), since there is no error object to take a failure kind from.
- src/osa/step14.test.ts (trim_applied) and src/osa/summary.test.ts failed once during a single full-suite run at concurrency 2 and passed in the chunked runs; they were not touched by this phase and look load-related.
- The S1 guard trusts only probes marked by trustTrackedPids, not a fresh ancestry check at stop time; a leftover grandchild that escaped the process group on POSIX is still killed only if the process-tree probe listed it in its last snapshot.
- The full npm run check was not run as one command in this review either; only the targeted Phase 2 and monitor/run-loop/driver test files, the typecheck and the boundary scan were run.
- PHASE_3_SPEC.md has the resumed phase reuse the interrupted phase's run_id and continue its turn indices; the Phase 3 executors should confirm this does not conflict with any per-run_id check outside run-loop.ts (for example step 14's gatherPhaseFacts).

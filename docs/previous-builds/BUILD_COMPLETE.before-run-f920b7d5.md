# Build complete: activity-based build-turn monitoring and exact-turn resume

OSA run `1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7`, branch `feat/continue-where-stopped`. Three phases of three planned. This record was written by the Phase 3 reviewer on 2026-11-29 after checking the Phase 3 executors' diff (b3270a9, c0aecbc, cd81b6c, 91d89f5) against `runs/1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7/spec/PHASE_3_SPEC.md` and the locked PRD (`runs/1d2e8c4f-49f0-4571-9ee1-cdc98ba538d7/baby-prd.md`).

## What was built

| Phase | What it delivers | Commits |
|---|---|---|
| 1. Active monitoring | A build turn is stopped only after a stall window with no sign of life (`providers.turnStallMs`, default 600000 ms) or at the hard ceiling (`providers.turnTimeoutMs`, now the ceiling for build turns, default 7200000 ms). Signs of life: output, repository file changes, new commits, provider session-log growth, live descendant processes. Stall and ceiling messages name the last sign of life. Whole-tree kill on Windows (`taskkill /T /F`, including the `cmd.exe` shim) and POSIX (process group). | a13bc6a, 74d37ee, abbe89b |
| 2. Session ids before spawn | `.osa/runs/<run-id>/build-turns.json`, written and fsynced before each provider process starts. `claude-code` gets `--session-id <uuid>` (`--resume <id>` to reopen), `opencode-cli` gets `--session <id>`. `codex-cli`, `copilot-cli` and `antigravity-cli` are recorded as `none` (`SESSION_SUPPORT` in `src/adapters/session-support.ts`, checked against installed `--help`) and use the new-session fallback. | efa15f4, 1209cf8, c766191, 79652e8 |
| 3. Exact-turn resume | `osa_build` on an interrupted or errored build carries on at the unfinished turn: finished turns are reused (record completed, commit still on the branch, continuity CONTINUED), the unfinished turn reopens its recorded conversation with a fixed cut-off note, or runs in a new session with a note saying why. Runs from before the ledger resume from their hand-over records; `osa_build` takes an optional `session_id`. A read-only safety check (`src/osa/resume-safety.ts`) refuses and changes nothing on a merge, rebase, cherry-pick, revert or bisect in progress, `index.lock`, unmerged files, a detached or unborn HEAD, a required commit gone from the branch, or a missing work tree. A cancelled run stays final. | b3270a9, c0aecbc, cd81b6c, 91d89f5 |

Docs: README sections on `turnStallMs`/`turnTimeoutMs`, "Build-turn sessions" (with the provider table) and "Resuming a build at the unfinished turn".

## Acceptance criteria

| AC | Evidence |
|---|---|
| 1–8, 21, 23 | Phase 1 tests (`exec-activity*`, `turn-monitor`, `run-loop-monitor`, `turn-limits`, `failure-kind`), re-run in this review: pass (one POSIX-only test skipped on Windows). |
| 9–11 | `src/dispatch/session-ledger.test.ts`, `session-support.test.ts`, adapter argv tests: 12 of 12 pass when run alone. |
| 12, 13, 17 | `src/dispatch/run-loop-resume.test.ts`; `src/osa/turn-resume-e2e.test.ts` (stalled phase resumed at slot 1 with `--resume <recorded uuid>` and the note, slot 0 not dispatched again, cut-off commit and loose file kept, no reset or checkout in the reflog). |
| 14 | `run-loop-resume.test.ts` reopen-refused case: only that turn re-runs in a new session with the "could not be reopened" note. |
| 15, 16 | `turn-resume.test.ts` records cases, `build-resume.test.ts`, e2e pre-ledger and `session_id` cases. |
| 18 | `src/osa/resume-safety.test.ts`; e2e merge, `index.lock` and rewritten-history cases (no provider call, repository unchanged). |
| 19 | `classifyErroredBuild` unchanged; e2e cancelled-with-ledger case. |
| 20 | `src/verify/*.test.ts`, `domain/independence.test.ts`, `dispatch/record.test.ts`, `dispatch/acceptance*.test.ts`, `osa/pipeline.test.ts`, `osa/step14.test.ts`, `osa/summary.test.ts`: pass. |
| 22 | Typecheck passes; boundary scan 165 files, 0 violations; `package.json` unchanged since before Phase 1. The full suite was not run as one `npm run check` command (see below). |

## Verification run in this review (Windows, CPU at about 85% from other processes)

- `npx tsc -p tsconfig.json`: exit 0.
- `node src/cli/main.ts doctor --boundary`: 165 files scanned, 0 violations.
- Phase 3 unit and integration files (`turn-resume`, `resume-safety`, `build-resume`, `run-loop-resume`, `driver-loop`), concurrency 1: 67 of 67 pass.
- `src/osa/turn-resume-e2e.test.ts` and `src/mcp/tools/osa.test.ts`, concurrency 1: 56 of 56 pass (360 s).
- `run-loop`, `run-loop-monitor` and all `src/verify` tests, concurrency 2: 141 of 141 pass.
- `prompt`, `record`, `plan`, `turn-monitor`, `exec-activity-edge`, concurrency 2: 70 pass, 1 skipped (POSIX-only).
- `independence`, `acceptance`, `acceptance-osa`, `pipeline`, `step14`, `summary`, concurrency 2: 53 of 53 pass.
- No new non-test import of `node:child_process`; the only `resetSoft`/`resetHard` calls on the resumed slot target `resumeBaseline`.

## Open findings (flagged, not overruled)

1. **Continuity failure of a resumed attempt can still remove cut-off work.** When the resumed attempt fails the continuity check, `runTurnLoop` hard-resets to `resumeBaseline` (as PHASE_3_SPEC §A.5 step 6 specifies). Uncommitted edits to tracked files and loose untracked files that the cut-off turn left, and that the resumed attempt then committed, are no longer in the working tree after that `git reset --hard`. Their content stays reachable only through the failed attempt's commit in the reflog. The committed work of the cut-off turn is kept. A follow-up could soft-reset there, or stash the baseline state first.
2. **Timing-sensitive test.** `session-ledger.test.ts` "two phases of one drive append to one ledger" took 19.3 s alone against a 20 s limit and timed out in a run alongside other files. Under the same load, two more session-ledger cases timed out. Run alone, the file passed 11 tests with this one cancelled; a later run alone passed all 12. Splitting or shortening that test would remove the flake without raising the limit.
3. `npm run check` has not been run as one command in any phase on an unloaded machine. The POSIX-only SIGTERM group-kill test in `src/util/exec-activity-edge.test.ts` has never run (Windows only).
4. With a held `.git/index.lock`, the pipeline's own earlier `git add` fails before the safety check runs, so the person sees git's message rather than the safety check's sentence. The repository is still unchanged.
5. The safety check runs only on the turn-level path. A phase with no ledger entries and no hand-over records still takes the old phase-level soft reset with no safety check (accepted in the spec).
6. A finished turn whose commit was reset away, with no later attempt in the ledger, is planned as unfinished in a new session rather than refused.

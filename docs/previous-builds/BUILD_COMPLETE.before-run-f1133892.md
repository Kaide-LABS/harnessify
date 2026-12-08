# Build complete: harnessify terminal CLI (OSA run e310d865-90dc-4a00-a7ef-a56c16337712)

Branch `feat/harnessify-cli`. Phase 2 was the last phase in the plan (PHASE_2_SPEC.md: "This phase completes the request"). This file is the Phase 2 reviewer's record. It reports findings and does not overrule the spec or the executors.

## What was built

| Request item | Where | Status |
|---|---|---|
| (1) `harnessify` bin next to `osa`, same flow and flags | `package.json` bin, `src/cli/main.ts`, `src/cli/harnessify/route.ts` | done (Phase 1) |
| (2) `watch` / `status` with `--json`, DONE/FAILED line, exit codes | `src/cli/harnessify/{index,run-store,tailer,render}.ts` | done (Phase 1); a cancelled run gives FAILED and exit 1 (Phase 2) |
| (3) optional desktop notification, no new dependency | `src/cli/harnessify/notify.ts`, `--notify`, `notify` config key | done for `watch` and the foreground goal run (Phase 2) |
| (4) `resume` / `cancel` | `src/cli/harnessify/control.ts`, `index.ts`, foreground wrapper in `main.ts` | done, with the limits listed below (Phase 2) |
| (5) start-of-run summary with opt-in and caveat warnings | `plan-summary.ts`, `provider-notes.ts`, hook in `src/osa/pipeline.ts` | done; roles listed since Phase 2 (F1) |
| (6) kiro-cli terms note, adapter unchanged | `plan-summary.ts` Kiro block | done; `src/adapters/kiro-cli.ts` unchanged |

Phase 2 commits under review: `a862544` (Part A: resume, cancel, foreground records, routing, status precedence) and `e22fe26` (Part B: notifier, `notify` key, role lines, README).

## Phase 1 findings, as resolved in Phase 2

- F1 (roles missing from the summary): fixed. `summarizePlan(seats, roles)` adds `role <name>: ...` lines, and the opt-in, `note:` and Kiro lines cover seats and roles together. The pipeline hook passes `resolvedRoles.seats`.
- F2 (verb-shaped commands starting a build): fixed. A verb, a run id and any number of `-` words are routed; an unknown or repeated flag returns 2. `route.test.ts` checks `watch abc --yes`, `cancel abc --yes` and others, and the commit message names the expectation change.
- F3 (no final state for terminal runs): fixed. `runForeground` writes `cli-run.json` before the pipeline and `cli-result.json` after it. The run store reads either final state, and the later `finished_at` wins.
- F4 (shrink warning on every poll): fixed. The warning prints once until the file grows past the saved offset.
- F5 (two existing osa test expectations edited in Phase 1, and `src/osa/pipeline.ts` outside the declared paths): still open. Phase 2 edited no test outside `src/cli/harnessify/` and changed only the summary hook in `pipeline.ts` (3 lines). The person has to decide whether to accept the Phase 1 edits under AC3 and AC20.

## How it was checked (this turn)

- `node --test src/cli/harnessify/*.test.ts`: 77 tests, 77 pass, 0 fail.
- `npx tsc --noEmit -p .`: exit 0.
- OSA's own full test run on `e22fe26`: passed (1661.8 s), as reported to this turn.
- `git diff --stat 688b72d HEAD -- package.json src/mcp src/adapters src/cli/run.ts`: only `package.json` changed, by the `harnessify` bin line from Phase 1. No dependency entries changed. `src/mcp/**`, `src/adapters/**` (including `kiro-cli.ts`) and `src/cli/run.ts` are unchanged (AC12, AC17, AC18, AC19).
- Phase 2 diff (`26cb3e1..e22fe26`): code changes stay in the declared paths: `src/cli/harnessify/**`, `src/cli/main.ts`, `src/osa/pipeline.ts` (hook only), `src/domain/osa-config.ts`, `src/util/config-file.ts`, `README.md`. The other changed files are OSA's own step 14 files under `runs/`.
- Read and checked against the spec: `control.ts` (exclusive `wx` create, a `node` name check before a forced kill, `taskkill /PID <pid> /T /F` and SIGTERM then SIGKILL as argument arrays through `runProcess` with `noShellFallback`), `notify.ts` (constant PowerShell and AppleScript strings, title and body only in env or argv, `withoutCredentials`, 10 s race, never throws), the run-store precedence, and the `main.ts` wrapper.

## Acceptance criteria

| AC | Evidence | Verdict |
|---|---|---|
| AC1 | `parity.test.ts` (Phase 1); passes | met |
| AC2 | `route.test.ts` bin check | met |
| AC3 | existing osa tests pass in OSA's full run; Phase 1 edited two expectations (F5) | for the person |
| AC4-AC9 | `watch-status.test.ts`, `watch-e2e.test.ts`, `route.test.ts`, `resume-cancel.test.ts` | met |
| AC10 | `notify.test.ts` covers a **watched** run only | partly met (see G1) |
| AC11 | `notify.test.ts`: `--notify` and `notifyConfig` on `watch` each call once | partly met (see G1) |
| AC12 | no dependency change in `package.json` | met |
| AC13 | `resume-cancel.test.ts` (fake resume, `--accept-risky` passed through) | met |
| AC14 | `resume-cancel.test.ts` (fake cancel, later `status --json` is `cancelled`) | met |
| AC15 | `parity.test.ts` order check for seats; role lines come from the same hook, before the first stage call | met for seats; roles not covered by a test of the order (G2) |
| AC16 | `plan-summary.test.ts` (kiro-cli as a role or a seat; no Kiro text otherwise) | met |
| AC17-AC19 | diff check above | met |
| AC20 | Phase 2 stays in the declared paths; Phase 1 deviations are F5 | for the person |
| AC21 | typecheck exit 0; OSA's full test run passed | met |
| AC22 | all harnessify tests inject fakes (exec, kill, notifier, resume, cancel, run folders under `os.tmpdir()`) | met |

## Findings from this review (flagged, not changed)

- G1 (AC10, AC11). The spec asked `notify.test.ts` to show that a fake **foreground** run calls the notifier zero times with no flag or config and exactly once with `--notify`. `main()` has no notifier injection point, so the foreground path (`main.ts`, after `cli-result.json` is written) is not tested. The watch path and `sendNotification` are tested. The prior executor recorded the same gap.
- G2 (AC15). `parity.test.ts` was not extended to configure roles. The role lines are covered by the pure `summarizePlan` test only.
- G3. No test covers a non-boolean `notify` value becoming false with one warning (`src/util/config-file.ts`). The code does this; the spec listed it as a test case.
- G4. `main.ts` strips `--notify` from every argv that is not a verb command, including subcommands such as `osa run --config x --notify` and `osa doctor --notify`. There it is dropped silently instead of being rejected as an unknown flag.
- G5. `plan-summary.test.ts` contains a U+FEFF character in the middle of the file, before the first Phase 2 test. Several Phase 1 files (`parity.test.ts`, `provider-notes.ts`, `provider-notes.test.ts`, `watch-e2e.test.ts`, `watch-status.test.ts`) also contain U+FEFF. The tests still run.
- G6. `defaultResume` (the real carry-on through `startOsaBuild`) and `realCancelDeps` are only reached through fakes in tests. This follows the spec's fakes-only rule. No test runs them end to end.

## Known limits (documented in the README)

- `resume` works only for runs planned through MCP (`plan-request.json`). Runs started from the command line are refused with a message. This leaves a gap against "a run started from the terminal can be resumed"; the spec marked it as a risky assumption for the person.
- `cancel` works only for runs started from a terminal on this machine (`cli-run.json`, same host). Runs started through MCP are stopped with `osa_cancel`.
- While a resumed MCP run builds, `watch` in another terminal sees the earlier `mcp-result.json` until the job writes a new one.
- The liveness probes and the Kiro model listing run before the start-of-run summary, because they decide the plan.
- typecheck always shows `not recorded` (no run file records it); the review verdict shown is `report.review.level`.

## Decisions left to the person

1. F5: accept or revert the Phase 1 edits to `src/osa/spec-reply.test.ts` and `src/osa/plain-choices.test.ts`, and the `src/osa/pipeline.ts` hook outside the originally declared paths.
2. Whether a command-line carry-on is wanted so `resume` covers terminal-started runs.
3. Whether G1-G4 should be closed with a notifier seam in `main()`, a roles case in `parity.test.ts`, a config-loader test, and a narrower `--notify` strip.

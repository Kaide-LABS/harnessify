# Build complete: OSA-faster (run f920b7d5-89b1-4f02-8330-2928ae67efc6)

This is the completion record for the seven-phase build that makes OSA faster without weakening its checks. It was written by the Phase 7 reviewer after checking the Phase 7 diff (953ef62..eec2ada) against `runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/spec/PHASE_7_SPEC.md`.

## What was built, by phase

| Phase | Work | Main files |
|---|---|---|
| 1. Measurement | Local `measurements.json` with turn and phase wall times, OSA suite results, agent self-reports labelled separately, and a list of what cannot be observed. Writing it never fails the build. Fair before/after method documented. | `src/osa/measurements*.ts`, `docs/osa/MEASURING.md`, `docs/osa/DEFAULT_CHANGES.md` |
| 2. B1a: test command | Command taken from config or detected from project files (never from model text), shown at approval, pinned and hashed, run through `runProcess` with a scrubbed environment, a total timeout with process-tree kill, no stall window, and a baseline run. | `src/osa/test-runner.ts`, `src/osa/test-command*.ts` |
| 3. B1b: per-commit gate | OSA runs the full suite once per code state before each reviewer turn. `runs/`-only commits do not count as code changes. Every attempt is kept, and a phase is accepted only on a pass for the commit being accepted. One bounded fix turn, then exit 26 with all work kept. Agents are told to run targeted tests. | `src/dispatch/run-loop.ts`, `suite-runs.json` |
| 4. B3: shorter specs | Spec and reviewer prompts ask for behaviour, interfaces, constraints, edge cases and tests. A deterministic AC mapping check runs at the spec stage and on each reviewer-written spec (exit 27). | `src/osa/spec.ts`, AC mapping check |
| 5. B2: process level | Light or full classifier (light must be earned; any doubt gives full). Shown before approval, overridable, acknowledgement recorded. Light caps research and phases, and runs one executor plus one reviewer. A light phase that touches a risky area stops with exit 28. | `src/osa/process-level.ts`, `src/osa/light-risk-check.ts` |
| 6. B4a: worktree safety and the decision | `build.parallel` config (off, limit 2), a worktree registry recorded before creation, junction-safe removal (sentinel test), and `docs/osa/PARALLEL_PARTS.md` with **Decision: NO-GO**. Also the carry-on routes for the light risk stop, the gate level switch, and a deterministic source cap. | `src/verify/worktree.ts`, `src/dispatch/worktree-registry.ts` |
| 7. B4b under NO-GO | The parallel-parts line at approval and a tested sequential fallback. Phase 6 carry-overs: the risk-stop message names `osa_build`, gate-switch warnings, gate limits taken from config, a refused `git worktree add` is recorded, tracked links are left to git. Legacy-run end-to-end tests (AC34), a dependency-key test, and the final checks. | `src/osa/pipeline.ts`, `src/osa/legacy-run-e2e.test.ts`, `src/osa/parallel-fallback-pipeline.test.ts`, `src/osa/gate-switch-warnings.test.ts` |

Parallel execution itself (AC29 to AC31 and AC33 as positive tests) was **not shipped**. The PRD allows this when per-part exact-turn resume cannot be shown to hold: parallel execution is then not enabled, and a design note explains why. The reasons are in `docs/osa/PARALLEL_PARTS.md` section 4. `build.parallel.enabled: true` shows one line at approval and gives one warning, and the build runs exactly as with the setting off. No build creates a worktree, a part branch or `worktrees.json`.

## Acceptance criteria status

- AC1 to AC27: delivered in Phases 1 to 5, with Phase 6 and 7 carry-overs for AC23 and AC25.
- AC28: off by default, limit 2. With `enabled: true` the build is sequential and the line is shown at approval (`parallel-fallback-pipeline.test.ts`).
- AC29, AC30, AC31, AC33: not enabled under NO-GO. The design note covers integration, overlap, failure handling and the resume obstacle.
- AC32: sentinel junction tests in `src/verify/worktree.test.ts` (unchanged, passing).
- AC34: `src/osa/legacy-run-e2e.test.ts` covers a saved legacy run, an interrupted legacy run resumed at its cut-off slot, and a Phase 5 record.
- AC35: `docs/osa/DEFAULT_CHANGES.md`, Phases 1 to 7.
- AC36: `git diff ffd4781^..HEAD -- src/adapters/ package.json` is empty.
- AC37: typecheck and boundary scan pass. The full suite was run by the Phase 7 executor in seven foreground chunks covering all 204 test files: 1856 pass, 0 fail, 18 skipped.
- AC38: `src/verify/dependency-keys.test.ts` checks that the dependencies are exactly `@modelcontextprotocol/sdk` and `zod`.

## Checks run by the reviewer (this turn)

- `npm run typecheck`: no errors.
- `node src/cli/main.ts doctor --boundary`: 183 files scanned, 0 violations.
- Phase 7 test files (`parallel-fallback-pipeline`, `gate-switch-warnings`, `light-risk-check`, `osa-gate-level`, `worktree`, `dependency-keys`, `legacy-run-e2e`, `parallel-parts-doc`): 42 tests, 41 pass, 0 fail, 1 skipped.
- The adapter test files and `package.json` are unchanged since before the run's first commit.
- The reviewer did not re-run the full suite in one pass.

## Known limits and open items

1. Carry-over 6 test (a), a tracked symlink left to `git worktree remove`, is skipped on this Windows machine: symlink creation fails with EPERM and `core.symlinks` is false. The tracked-link path has not been run on a passing machine. Even where it runs, the test checks that the worktree is removed, not that OSA skipped that link before calling git.
2. The edge case "`git ls-files` fails during removal, so the entry is kept and no link is removed" is implemented but has no test.
3. The no-declared-paths warning for a light run is added to the run warnings after the approval gate, before the first phase. It is not shown in the approval TL;DR itself.
4. The approval TL;DR still shows the level decided at the start after a gate switch (out of scope by the spec).
5. The legacy state in the AC34 tests is made by running the current code and then deleting the newer state files. It was not written by a pre-change binary.
6. No speed claim is made. The before/after comparison with real providers (`docs/osa/MEASURING.md`) has not been run, as the PRD scopes it out.
7. Parallel parts can be reconsidered only after a per-part ledger, resume planner, handoff path and continuity base are designed and tested (`PARALLEL_PARTS.md` section 4).

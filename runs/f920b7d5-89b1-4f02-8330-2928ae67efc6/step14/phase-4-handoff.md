# Handoff from phase 4

Outcome: NOT completed (exit 11).

## Turns
- turn 2 executor/claude-code: failed
- turn 3 executor/claude-code: blocked

## Work done
- executor/claude-code: Read the Phase 4 spec, the baby PRD and the context file. Found src/osa/test-runner.ts and src/osa/test-runner.test.ts staged but not committed by an earlier attempt: they implement Phase 3 carry-over 1 (npm launched through node and npm-cli.js on Windows). Ran src/osa/test-runner.test.ts: 8 of 9 tests passed and the file failed, so nothing was committed. No Phase 4 Part A or Part B code was written this turn: criteria-map.ts, the spec-stage check, prompt wording, the reviewer-time check, the ledger purpose field and the docs are all not started.
- executor/claude-code: Part A (partial) committed in two commits. (1) src/osa/criteria-map.ts and src/osa/criteria-map.test.ts: parseMappingSection and checkCoverage, criterionIds; 12 tests pass. (2) Spec stage: runSpecStage runs checkCoverage after assertTwoParts and retries once with the unmapped IDs named; SpecStageInput and ArchitectureDecisionInput take acceptanceCriteria (criteriaCount is its length) and totalPhases; runArchitectureDecision rechecks coverage only when the decision revised context or spec; buildSpecPrompt lists AC<n>: text under ACCEPTANCE CRITERIA (IDs) and carries the shorter-spec and mapping wording; the non-final branch of buildArtifactProductionInstructions adds the same wording, final branch unchanged. Fixtures updated: FAKE_SPEC_REPLY gains mapping sections; spec, agents and phase3-e2e test inputs gain acceptanceCriteria. Tests: spec.test.ts, agents.test.ts, prompt-related and spec-consuming e2e files (127 tests) pass; npm run typecheck clean; doctor --boundary reports 0 violations. src/osa/test-runner.test.ts passes 15/15 on this run; the Windows npm-command cases (fake tool.cmd, real npm test) were not verified this turn. Not done: all of Part B (reviewer-time specCheck callback, corrective attempt, AC_MAPPING_INCOMPLETE 27, ledger purpose spec_fix, spec_sizes measurements, pipeline wiring, legacy-run warning, run-loop and driver tests); carry-overs 2 (continuity budget from the ledger) and 3 (cut-off fix turn on resume); docs (DEFAULT_CHANGES.md Phase 4, README, MEASURING.md). The full suite was not run this turn.

## Files changed
- runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/step14/executor-context.md
- runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/step14/phase-4-handoff.md
- runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/step14/phase-4-summary.md
- runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/summary.md
- src/agents/agents.test.ts
- src/dispatch/prompt.ts
- src/osa/criteria-map.test.ts
- src/osa/criteria-map.ts
- src/osa/fixtures.test.ts
- src/osa/phase3-e2e.test.ts
- src/osa/pipeline.ts
- src/osa/spec.test.ts
- src/osa/spec.ts
- src/osa/test-runner.test.ts
- src/osa/test-runner.ts

## Commits
- chore: capture a dispatched turn's uncommitted working-tree changes
- chore: step 14 handoff for phase 4 of OSA run f920b7d5-89b1-4f02-8330-2928ae67efc6
- chore: run summary for OSA run f920b7d5-89b1-4f02-8330-2928ae67efc6
- Add the acceptance-criterion mapping parser and coverage check
- Check that every acceptance criterion is mapped to a phase in the spec stage

## Next steps recorded by the agents
- Find which test in src/osa/test-runner.test.ts fails (the npm test cases are the likely ones) and fix the Windows launch in npmLaunch, or revert the staged change, before committing carry-over 1.
- Implement Part A: src/osa/criteria-map.ts with its tests, spec.ts prompt and stage check, prompt.ts reviewer wording, and the AC27 template tests.
- Implement Part B: the reviewer-time check, corrective attempt, AC_MAPPING_INCOMPLETE 27, ledger purpose spec_fix, carry-overs 2 and 3, pipeline wiring, and the docs.
- Run npm run typecheck, the full suite once, and node src/cli/main.ts doctor --boundary at the end.
- Verify carry-over 1's Windows tests exist and pass: fake tool.cmd resolved through PATH, and a real npm test with scripts.test set to node --version (Windows only, skipped when npm is absent).
- Implement Part B: src/dispatch/spec-check-types.ts, RunDispatchDeps.specCheck and DriveDispatchDeps.specCheck forwarding, the reviewer-time check and single corrective attempt in run-loop.ts, AC_MAPPING_INCOMPLETE = 27 in src/domain/errors.ts with its plainStop sentence in pipeline.ts, and the Part B tests listed in PHASE_4_SPEC.md.
- Implement carry-over 2 (continuity-retry budget derived from the ledger) and carry-over 3 (cut-off fix turn resumed exactly), with their tests.
- Add spec_sizes to measurements.json (bytes only) and the legacy-run warning when context.md has no mapping section.
- Write docs: docs/osa/DEFAULT_CHANGES.md Phase 4 entries, README paragraph, docs/osa/MEASURING.md spec_sizes.
- Consider the spec's stated rule that context.md must list every criterion at least once in the spec stage; checkCoverage currently enforces coverage by phase specs and later context phases only.

## Open questions
- Should the staged src/osa/test-runner.ts change be kept as carry-over 1 if the npm tests cannot pass on this machine?
- The staged runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/summary.md was staged before this turn; it is not part of this turn's work.
- The spec calls for criteriaCount in SpecStageInput; this turn passes acceptanceCriteria and derives the count, which needs a decision if the interface must match the spec literally.

## Problems
- turn reported status "blocked"

## Warnings
- Turn 1 of phase 4 (executor/claude-code): the provider could not find its earlier conversation 96999a54-13f9-467e-b115-9543b460c343, so the turn ran again in a new session (279422f0-ed72-4d0f-9610-06fe8ba44dcd). The old id is kept in the build-turn ledger (attempt 2 of .osa/runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/build-turns.json); to try it again, call osa_build with it as session_id.

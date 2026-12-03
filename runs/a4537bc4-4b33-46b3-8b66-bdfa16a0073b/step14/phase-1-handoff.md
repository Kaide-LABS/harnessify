# Handoff from phase 1

Outcome: NOT completed (exit 26).

## Turns
- turn 0 executor/claude-code: completed
- turn 5 executor/claude-code: completed, continuity CONTINUED

## Work done
- executor/claude-code: Part A committed. Added src/dispatch/phase-shape.ts; shape-driven wording in the spec author, architecture rewrite, spec merge and reviewer next-phase prompts; assertPartCount (level-2 Part A/B headings outside code fences rejected for one-part specs); planPartSplit returns sequential on the not-independent line; sole-builder assignment and one-builder context lines for light phases; reviewer assignment paragraph; optional next_phase_single_part and next_phase_files_required on RunConfig and DriveConfig, set by the pipeline. Added unit tests and FAKE_LIGHT_SPEC_REPLY. fakeModel now answers a one-builder spec prompt with that reply when no spec is given. legacy-run-e2e light test uses the one-part reply. parallel-fallback-pipeline now asserts next_phase_files_required on the parallel-on configs and compares the rest unchanged. Verification: npm run typecheck passed; evals tsc passed; boundary scan 0 violations. Spec, spec-merge, prompt, part-split, run-loop, builder-slot-prompts, legacy-run-e2e and parallel-fallback-pipeline tests passed after the final edits to them. A wider dispatch/domain/pipeline set ran before the last test fixes: 849 of 852 passed; two failures were fixed as described above, and the third, turn-resume-parts 'four parts: two finished, two cut off at different turns', timed out at its 20 s limit there and again when run alone. parallel-off-baseline failed in an earlier run as the spec expects and was not re-recorded. evals/sw5 tests were not run. The full suite was not run.
- executor/claude-code: Part B committed. Pipeline tests: light run with parallel off and on (sole builder assigned the whole phase, reviewer told no part is unassigned); sequential with one warning for overlap, two Files lines, an unreadable path and the not-independent line; Files reply decides parallel through the pipeline; recorded start/end order shows 2 overlapping builders then 1 review; spec-stage and spec-merge cases in spec.test.ts and spec-swarm-pipeline.test.ts. Parallel-off golden re-recorded (light scenario uses the one-part reply) and its diff inspected: reviewer and light builder/reviewer prompt changes, values from the one-part fixture (spec and gate hashes, code index hits and chunk counts, executor context notes) and token figures; the test passes 4/4; one earlier recording attempt of the light section failed the two-capture determinism check and did not recur. evals/sw5: one builder turn per part, kill/resume at part A turn 0, estimates and docs updated; evals tsc passes and 25/25 tests pass. run.test.ts hand-over records carry their turn index; install-command.ts loads redact.ts with a dynamic import and withholds the output tail if it cannot load; record.ts unchanged. README Parallel parts section and DEFAULT_CHANGES.md updated; parallel-parts-doc.test.ts passes. Branch review: read the 87e35db diff of the non-test src files, including the F2/F3 changes (plan, parts-run, parts-index, parts-swarm, parallel-phase, parallel-decision, turn-resume, run-loop, prompt, turn-rules-lines, pipeline, domain); no finding that breaks the primary objective or a safety constraint was found, so no fix came from the review. A run of 23 dispatch and osa test files covering those commits passed 522/522, including the turn-resume-parts four-parts test that timed out in the Part A turn. parallel-pipeline, spec, spec-swarm-pipeline, run.test, import-graph and install-command tests passed. npm run typecheck passed; boundary scan 218 files, 0 violations. The full suite was not run.

## Files changed
- README.md
- docs/osa/DEFAULT_CHANGES.md
- evals/sw5/COST_ESTIMATE.md
- evals/sw5/README.md
- evals/sw5/cli.test.ts
- evals/sw5/compare.ts
- evals/sw5/estimate.ts
- evals/sw5/gate.test.ts
- evals/sw5/gate.ts
- evals/sw5/lib.ts
- runs/4a0c367c-9b87-4db1-8547-9cfdaf252e62/baby-prd.md
- runs/a4537bc4-4b33-46b3-8b66-bdfa16a0073b/step14/executor-context.md
- runs/a4537bc4-4b33-46b3-8b66-bdfa16a0073b/step14/phase-1-handoff.md
- runs/a4537bc4-4b33-46b3-8b66-bdfa16a0073b/step14/phase-1-summary.md
- runs/a4537bc4-4b33-46b3-8b66-bdfa16a0073b/summary.md
- src/cli/run.test.ts
- src/dispatch/builder-slot-prompts.test.ts
- src/dispatch/driver-loop.ts
- src/dispatch/install-command.test.ts
- src/dispatch/install-command.ts
- src/dispatch/part-split.test.ts
- src/dispatch/part-split.ts
- src/dispatch/phase-shape.ts
- src/dispatch/prompt.test.ts
- src/dispatch/prompt.ts
- src/dispatch/run-loop.ts
- src/dispatch/turn-rules-lines.ts
- src/domain/driver.ts
- src/domain/run.ts
- src/osa/fixtures.test.ts
- src/osa/legacy-run-e2e.test.ts
- src/osa/parallel-fallback-pipeline.test.ts
- src/osa/parallel-off-baseline.golden.json
- src/osa/parallel-off-baseline.test.ts
- src/osa/parallel-pipeline.test.ts
- src/osa/pipeline.ts
- src/osa/spec-merge.test.ts
- src/osa/spec-merge.ts
- src/osa/spec-swarm-pipeline.test.ts
- src/osa/spec-swarm-stage.ts
- src/osa/spec.test.ts
- src/osa/spec.ts
- src/osa/step14.ts

## Commits
- Match the phase spec part shape and Files declarations to the builder turns a build runs
- chore: capture a dispatched turn's uncommitted working-tree changes
- chore: step 14 handoff for phase 1 of OSA run a4537bc4-4b33-46b3-8b66-bdfa16a0073b
- chore: run summary for OSA run a4537bc4-4b33-46b3-8b66-bdfa16a0073b
- Give run test hand-over records their turn index; load install output masking only when needed
- Add pipeline tests for light runs, Files declarations and overlapping part builds
- Re-record the parallel-off golden for the part-shape prompt changes
- Move the SW5 gate and comparison harness to one builder turn per part, killing at part A's turn 0
- Document the part-shape rule, build.parallel.secondPass, changed defaults and when parts build sequentially

## Next steps recorded by the agents
- Part B: pipeline tests for AC4 and AC6-AC9.
- Part B: re-record the parallel-off golden (the light scenario now gets FAKE_LIGHT_SPEC_REPLY from fakeModel by default).
- Part B: evals/sw5 update, run.test.ts and import-graph fixes, documentation, branch review.
- Check the turn-resume-parts four-parts timeout; it was not compared against the commit before this turn.
- Reviewer: review the whole diff from 87e35db and record it (AC19).
- A person must re-run the swarm gate on the new build before real use of parallel parts.

## Open questions
- The shape field on the spec stage, rewrite, merge and spec swarm inputs is optional and defaults to two parts without Files; the pipeline always passes it. Alternative not taken: a required field.
- The not-independent line also matches when written as a list item or with emphasis anywhere around it. Alternative not taken: only whitespace and wrapping emphasis.
- For a light phase the context file's commit rule line (which mentions an earlier agent) is swapped as well as the two-agent line. Alternative not taken: swap only TWO_AGENT_RULE_LINE.
- The reviewer assignment paragraph says 'builders' rather than 'builder turns', because builder-slot-prompts.test.ts asserts the reviewer prompt never says 'builder turns'.
- A standalone run or drive config with process_level light and no next_phase fields asks the next spec for two parts, per the spec's rule that absence means two parts.
- With parallel parts enabled but refused at build time, phase RunConfigs now carry next_phase_files_required, so they differ from the parallel-off configs by that field.
- Out of scope, reported only: evals/sw5/compare.ts uses a token pass bar of 120% while the request's objective says 115%.
- Out of scope, reported only: docs/osa/PARALLEL_PARTS.md still records the NO-GO decision; its test requires that line, so it was left unchanged and the README now calls it the original design record.
- README and DEFAULT_CHANGES.md state the corrected slot rule from the authoritative assumption correction and do not quote the request's original sentence. Alternative not taken: quote it beside the rule.
- Audit findings F4 to F14 were not examined or fixed.
- The existing parallel-pipeline test still has its 2 s start-time assertion; the new recorded-order assertions were added beside it.
- The fake reviewer in parallel-pipeline.test.ts now lists only the phase files that exist, so a one-builder phase can be reviewed.

## Problems
- Phase 1: the test command did not pass at 49c56ddfe4ce (failed, pre-existing). The run stopped as unverified; all work is kept and it can be carried on.

## Warnings
- chat log: credential-shaped content detected in phase 1 turn 5 (executor/claude-code, prompt entry). The log was written verbatim -- nothing was redacted, masked, or altered.

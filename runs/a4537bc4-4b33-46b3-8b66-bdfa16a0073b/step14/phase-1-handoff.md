# Handoff from phase 1

Outcome: NOT completed (exit 1).

## Turns
- turn 0 executor/claude-code: completed
- turn 1 executor/claude-code: failed
- turn 2 executor/claude-code: failed
- turn 3 executor/claude-code: failed
- turn 4 executor/claude-code: failed

## Work done
- executor/claude-code: Part A committed. Added src/dispatch/phase-shape.ts; shape-driven wording in the spec author, architecture rewrite, spec merge and reviewer next-phase prompts; assertPartCount (level-2 Part A/B headings outside code fences rejected for one-part specs); planPartSplit returns sequential on the not-independent line; sole-builder assignment and one-builder context lines for light phases; reviewer assignment paragraph; optional next_phase_single_part and next_phase_files_required on RunConfig and DriveConfig, set by the pipeline. Added unit tests and FAKE_LIGHT_SPEC_REPLY. fakeModel now answers a one-builder spec prompt with that reply when no spec is given. legacy-run-e2e light test uses the one-part reply. parallel-fallback-pipeline now asserts next_phase_files_required on the parallel-on configs and compares the rest unchanged. Verification: npm run typecheck passed; evals tsc passed; boundary scan 0 violations. Spec, spec-merge, prompt, part-split, run-loop, builder-slot-prompts, legacy-run-e2e and parallel-fallback-pipeline tests passed after the final edits to them. A wider dispatch/domain/pipeline set ran before the last test fixes: 849 of 852 passed; two failures were fixed as described above, and the third, turn-resume-parts 'four parts: two finished, two cut off at different turns', timed out at its 20 s limit there and again when run alone. parallel-off-baseline failed in an earlier run as the spec expects and was not re-recorded. evals/sw5 tests were not run. The full suite was not run.

## Files changed
- runs/4a0c367c-9b87-4db1-8547-9cfdaf252e62/baby-prd.md
- src/dispatch/builder-slot-prompts.test.ts
- src/dispatch/driver-loop.ts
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
- src/osa/pipeline.ts
- src/osa/spec-merge.test.ts
- src/osa/spec-merge.ts
- src/osa/spec-swarm-stage.ts
- src/osa/spec.test.ts
- src/osa/spec.ts
- src/osa/step14.ts

## Commits
- Match the phase spec part shape and Files declarations to the builder turns a build runs
- chore: capture a dispatched turn's uncommitted working-tree changes

## Next steps recorded by the agents
- Part B: pipeline tests for AC4 and AC6-AC9.
- Part B: re-record the parallel-off golden (the light scenario now gets FAKE_LIGHT_SPEC_REPLY from fakeModel by default).
- Part B: evals/sw5 update, run.test.ts and import-graph fixes, documentation, branch review.
- Check the turn-resume-parts four-parts timeout; it was not compared against the commit before this turn.

## Open questions
- The shape field on the spec stage, rewrite, merge and spec swarm inputs is optional and defaults to two parts without Files; the pipeline always passes it. Alternative not taken: a required field.
- The not-independent line also matches when written as a list item or with emphasis anywhere around it. Alternative not taken: only whitespace and wrapping emphasis.
- For a light phase the context file's commit rule line (which mentions an earlier agent) is swapped as well as the two-agent line. Alternative not taken: swap only TWO_AGENT_RULE_LINE.
- The reviewer assignment paragraph says 'builders' rather than 'builder turns', because builder-slot-prompts.test.ts asserts the reviewer prompt never says 'builder turns'.
- A standalone run or drive config with process_level light and no next_phase fields asks the next spec for two parts, per the spec's rule that absence means two parts.
- With parallel parts enabled but refused at build time, phase RunConfigs now carry next_phase_files_required, so they differ from the parallel-off configs by that field.

## Problems
- claude-code: The AI provider could not be reached (a network drop or a provider-side outage). It usually clears within minutes.

## Warnings
- chat log: credential-shaped content detected in phase 1 turn 0 (executor/claude-code, response entry). The log was written verbatim -- nothing was redacted, masked, or altered.
- Turn 1 (executor/claude-code) could not reach its provider (a network drop or a provider-side outage); waiting 30s, then running it again.
- Turn 2 (executor/claude-code) could not reach its provider (a network drop or a provider-side outage); waiting 90s, then running it again.
- Turn 3 (executor/claude-code) could not reach its provider (a network drop or a provider-side outage); waiting 180s, then running it again.

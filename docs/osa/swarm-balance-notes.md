# Swarm: balancing the parts and the cost of the integration check

Notes from the `build.parallel.overlapReview` work (2026-12-08). Nothing here changes behaviour. Two questions were looked at: can the spec be made to give the faster provider the larger part (`build.parallel.balanceParts`), and can the final integration check run on a cheaper model.

## 1. `build.parallel.balanceParts`: not implemented, and why

### What was read

- `src/osa/parallel-decision.ts`: the parts decision runs AFTER the spec exists. `decideParallel` reads the finished spec (`specMd`), the part declarations and `partProviders`. It never influences how the spec splits the work.
- `src/dispatch/plan.ts` (`planTurnSequence` with `part_plan`) and `src/dispatch/parts-run.ts` (`partTurnPlan`): who builds which part is fixed by the seats alone. Part A's first turn is seat `0 mod n`, Part B's is seat `1 mod n` (n = building seats). So "A is built by `executor_providers[0]`" is known before the spec is written.
- `src/osa/spec.ts` (`FILES_DECLARATION_RULES`, the shape lines near 443) and `src/osa/spec-merge.ts` (line ~102): the spec author of phase 1 is told the shape (`PhaseShape`: parts, `requireFiles`) and writes the `## Part A` / `## Part B` sections with their `Files:` lines.
- `src/dispatch/phase-shape.ts` (`nextPhasePartLines`) and `buildArtifactProductionInstructions` in `src/dispatch/prompt.ts`: for every later phase the spec is written by the REVIEWER turn of the previous phase, with the same shape passed through `RunConfig.next_phase_files_required` / `next_phase_single_part` (`src/domain/run.ts`, `src/domain/driver.ts`, `src/dispatch/driver-loop.ts`, `src/osa/pipeline.ts`).
- Timing that already exists: `.osa/runs/<run>/build-turns.json` (`started_at`, `ended_at`, `provider`, `archetype`, `state`, `part` per attempt) and `measurements.json`. No new store would be needed.

### Why it was not forced

1. **Two authors, nine files.** The part split is written by the spec step for phase 1 and by the previous phase's reviewer for every later phase. A hint has to reach both, which means a new field next to `next_phase_files_required` in `RunConfig`, the driver config, `driver-loop.ts`, `run-loop.ts`, `pipeline.ts`, `spec.ts`, `spec-merge.ts` and the swarm spec stage. That is a schema change in two persisted configs, not a prompt line.
2. **Turn time is not speed.** A turn's duration depends on how much it was asked to do. Giving the "fast" provider the larger part makes its next turns longer, so the next measurement says it is slow, and the hint flips. Using the raw ledger would oscillate.
3. **No data on a fresh repository.** The first phase of a first run has no history; the second phase in the same run has only the first phase's two part turns, one per provider, on parts of unequal size.

### The smallest design that would work

- Record a size next to each builder turn that the ledger can already derive from git (lines or files changed between `head_before` and `head_after`), and compute per provider a rate (changed lines per minute of turn time) from completed executor turns only, over the repository's history. Add it to `measurements.json`, not a new store.
- Use a rate only with at least three completed turns for each of the two providers and a ratio of at least 1.25. Otherwise add nothing and emit an event that says there was too little timing data.
- Carry one sentence, built once per phase by the pipeline, in a single new optional field (`next_phase_balance_hint`, mirroring `next_phase_files_required`), read in `nextPhasePartLines` and in the phase-1 spec prompt: "Part A is built by <provider>, which has been about R times faster here; make Part A the larger part."
- Keep `parallel-decision.ts` as it is: it only checks the result.

## 2. Can the final integration check use a cheaper or faster model?

- What the config already allows: ONE reviewer model for every reviewer turn, set by `roles.reviewer.model` or `providers.reviewerModel` (expanded to `reviewer_model` in `RunConfig`, read in `planTurnSequence`). It applies to the early reviews of `build.parallel.overlapReview` and to the combined review alike, and the reviewer seat can be on another provider than the builders (`roles.reviewer.provider`).
- What is missing: a model (or role) of its own for the combined review. There is no `build.parallel` key or role for it, and `planTurnSequence` has one reviewer slot with one model.
- The combined review is also the turn that writes the NEXT phase's spec, so a model weak enough to be cheap for the integration check would also write the spec. Splitting those two jobs into two turns is a design change.
- Not measured: whether a smaller model catches interface mismatches between parts as well as the full reviewer does. That needs a benchmark with seeded integration defects before any default is chosen.

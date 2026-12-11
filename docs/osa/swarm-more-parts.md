# Swarm: more than two parts, and why the two-part swarm is only 13% faster

Branch `feat/swarm-more-parts`. Nothing here was run with a real provider. Section 4 is a paper analysis and is not implemented.

## 1. What changes

`build.parallel.maxParts` goes from "1 to 2" to "1 to 5". The default stays 2, so a config that does not set it builds exactly as before (`maxParts: 2` output, prompts and tests are unchanged, and `src/osa/parallel-off-baseline.test.ts` is not touched).

Why 5. Going from n to n+1 balanced parts shortens the build by T/(n(n+1)) of one builder's total work T: 2 to 3 saves 17%, 4 to 5 saves 5%. Every extra part adds a fixed cost (section 3) and a seam: the contract between parts has n(n-1)/2 pairs, so 5 parts have 10 and the spec author has to name every shared name for each. Five is where the gain per part (5% of T) is about the size of the cost per part and the contract is still something one author can write. The limit is one constant (`MAX_PARTS` in `src/domain/part-limits.ts`) and the part letters A to E, so raising it later is a one-line change plus a test.

### Where the code assumed two parts

| Place | Assumption | Change |
|---|---|---|
| `src/domain/osa-config.ts` `maxParts` | `max(2)` | up to `MAX_PARTS` (5); default 2 |
| `src/dispatch/turn-ledger.ts`, `src/dispatch/turn-resume-parts.ts` | part name pattern `p<phase>-[a-d]` (found by the 5-part test: part E's ledger was refused) | `[a-e]` |
| `src/dispatch/parts-index.ts` | letters A to D, `MAX_PARTS` 4 | letters A to E, 5 (constant moved to `src/domain/part-limits.ts`) |
| `src/domain/run.ts` `part_plan.letter_index` | `max(3)` | `MAX_PARTS - 1` |
| `src/dispatch/phase-shape.ts` | `parts: 1 \| 2`, "the two parts", "Part A / Part B" in the rules | `maxParts` on the shape; the rules say "the parts"; extra rules for 3 or more |
| `src/osa/spec.ts`, `src/osa/spec-merge.ts` | the spec must have exactly A and B, "second agent" | with `maxParts` above 2: A and B are required, further letters are allowed in order up to `maxParts`, never for its own sake |
| `RunConfig.next_phase_*` plumbing (`run.ts`, `driver.ts`, `driver-loop.ts`, `run-loop.ts`, `pipeline.ts`) | the next phase's spec has 1 or 2 parts | new optional `next_phase_max_parts`, threaded like `next_phase_files_required` |
| `src/dispatch/part-split.ts` | "beyond Part D"; the overlap reason names the first pair only | letters to E; the reason names every overlapping pair |
| `src/osa/parallel-decision.ts` `queueReason` | any queue at all refuses the whole phase | refuses only when fewer than 2 parts could start at once; otherwise it builds in parts and returns a warning naming the parts that wait |
| `src/dispatch/prompt.ts` sequential assignment | first builder = Part A, second = Part B | with more than 2 parts in a sequentially built spec, the first builder takes the first half of the parts and the second the rest (Part C would otherwise belong to nobody) |
| `src/dispatch/parts-combine.ts` | merge of the parts' tips in one `git merge` | already N-ary. With 3 or more tips git uses the octopus strategy; checked on git 2.56: on a conflict it fails with "Should not be doing an octopus" and restores the tree itself, so no code change. Tested with 3 branches (parts B and C edit one file): nothing is left staged, `MERGE_HEAD` is absent, the base is unchanged |
| `src/dispatch/seam-check.ts` | checks every part already | unchanged; covered by tests with 3 and 5 parts |
| `src/dispatch/turn-resume-parts.ts`, `parts-swarm.ts`, `parts-run.ts`, `part-reviewer.ts`, `part-early-review.ts` | loops over the parts, bounded by `MAX_PARTS` | no code change beyond the constant; covered by tests |
| Prompts that say "the other part" (part reviewer, early review, spec author text) | singular | not changed: with 3 or more parts the part reviewer and builder prompts still say "the other part" where "the other parts" is meant. The wording is only imprecise; each prompt already limits the agent to its own files |

### Provider limits

Part turns run on the two seats' providers, round robin: part A on seat 0, B on seat 1, C on seat 0, and so on (`partTurnPlan`). The scheduler gives each provider `providers.pool` `maxConcurrent` slots (default 1). Parts that cannot get a slot wait in the scheduler queue; nothing exceeds a limit.

Before, any wait made the whole phase sequential. Now the phase is built in parts when at least two parts can start at once, and the run says so when more parts are planned than can run together, once per run and in an event:

> Phase 1 has 5 parts but only 2 can run at once (claude-code: 1 slot, codex-cli: 1 slot, from providers.pool maxConcurrent). Parts C, D and E start when an earlier turn ends. Raise maxConcurrent for a building provider to run more at once.

A plan-time warning says the same when `maxParts` is above the slots of the two building providers. For exactly two parts nothing changes: two parts that need one single-slot provider are still built one after another, with the old reason.

### The planner

The spec author is told it may write 2 to `maxParts` parts and must write the fewest that fit: add a part only when it has its own files and its own tests, can be built without the others' code, and is about as large as the others. A part made to use up a free slot costs a worktree, a builder and a reviewer for nothing, and a third part carved out of work that belongs together turns into a contract problem. The existing rules stay: one `Files:` line per part, no path of one part inside another's, no shared files, a contract section naming every shared name. A spec that does not split cleanly says `Parts are not independent.` and is built in sequence.

## 2. What can go wrong

| Risk | What happens | Guard |
|---|---|---|
| Parts queue for a slot | no overlap for the waiting parts; time saved is smaller than the part count suggests | warning at plan time and per phase; refused when fewer than 2 could start |
| Two parts change the same file | octopus merge cannot resolve it | declared files are compared for every pair before the build, and every part's actual changes against its own declared files before the merge; the merge is refused and the tree is left as it was |
| A part fails or is stopped | the other parts finish and are kept; nothing merges | existing: one retry of a failed part, `resumable` only when no part failed |
| Kill in the middle | each part resumes from its own ledger | existing exact-turn resume per part; tested with 3 parts |
| Spec has a part for its own sake | tokens and a seam for no time saved | planner rule above; the part count is the author's, the decision still refuses overlaps and shared files |
| Sequential fallback for a spec with 3 or more parts | the two builders must cover every part | assignment split described above |
| A gate record was made for 2 parts | the gate checks the build stamp, not the part count | unchanged; note for the person who installs the gate |
| Resource use | 5 worktrees, 5 installs, 5 provider sessions | limits above; `installCommand` runs once per part |

## 3. Cost of one extra part, on paper

Time. Balanced parts: the builder phase takes T/n, so the n-th part saves T/(n(n-1)) of T over n-1 parts (3 parts: 17%, 5 parts: 5%). Parts are rarely balanced, so the real gain is smaller, and a part that waits for a slot saves nothing.

Fixed cost per part, whatever its size:
- One worktree created through a single serial gate (`serializeWorktrees`): seconds each.
- `installCommand` (for example `npm ci`) in each worktree before its builder starts, when set: tens of seconds to minutes, and it competes for CPU and network with the other parts.
- One cold provider session per builder turn that reads the whole spec, the baby PRD, the context file and the contract.
- With `partReviewers`, one more reviewer turn with the same reading.
- Combine: one more branch in the merge and about 8 git calls in the part checks; negligible against a turn.

Tokens. The two-part benchmark used 114.5% of the sequential tokens. The sequential build has 2 builder turns and 1 review; the swarm has 2 builder turns, 2 part reviewers and a short seam turn. If the extra 14.5% is split over the 2 parts, one more part costs roughly 7% of the sequential total (a builder and a reviewer that each re-read the shared context). That is a guess from one data point and needs a measurement.

Review work. The combined review and the suite run once on the merge whatever the part count, so they do not grow. The risk grows: each extra part adds up to n-1 seams for the contract to cover.

## 4. Why the two-part swarm is only 13% faster (not implemented)

Source: the benchmark in the task (87% of the sequential build time, 114.5% tokens, two parts, about 400 lines, kiro-cli on both seats, part reviewers on), the code, and `bench/README.md`. `bench/README.md` says the harness had never run with real providers, and this repository holds no run record of that benchmark (`runs/` holds only specs). So the ranking below comes from the code and the paper bound in `docs/osa/DEFAULT_CHANGES.md` ("at most 75% when W >= 0.5R + 2O"), not from timestamps. Each cause says how to confirm it from `build-turns.json` (`started_at`, `ended_at` per turn, `part`) and `measurements.json`.

1. **Everything after the slower builder is still in series.** The critical path is: slower builder, then that part's reviewer (it cannot start before the builder ends, so only the first finisher's review overlaps), then the merge, commit and combine-record seal, then the full suite on the merge, then the short model turn that writes the next phase's spec and hand-over record, then step 14. The sequential build has a suite and a review too, so this tail is common to both and dilutes the saving: with a tail of C and builder times of W each, the ratio is (W + C) / (2W + C), which is 87% when C is about 5.5 W. `build.reviewDuringSuite` does not apply to a combined review ("A combined review of parallel parts is not changed: it keeps running the suite first"), so the suite and the narrowed turn run one after the other even though the narrowed turn does not read the suite result. Fix: run the suite on the merge beside the narrowed (or seam) turn for the combined review, using the existing rerun rule if the turn changes code; and start the last part's reviewer on the commits already made while its builder finishes its tests. Confirm: gap between the last builder's `ended_at` and the phase's end, split by turn.
2. **The wall time is the slower part, not the average.** The spec author puts "the core implementation in Part A and what depends on it in Part B" (`FILES_DECLARATION_RULES`), and nothing asks for equal size, so one part is longer. With a 60/40 split the best case for the builder phase is 60% of the sequential builder time, not 50%. `docs/osa/swarm-balance-notes.md` describes the hint that was not built. Fix: ask the planner for parts of about equal size (expected files and test lines) and record each part's changed lines and turn time in `measurements.json`; with at least 3 completed turns per provider, give the larger part to the faster one, as in the balance note. More parts help only when they are also balanced. Confirm: compare each part's builder duration and changed lines.
3. **Each part pays a cold start, and the parts start in series.** Worktrees are created one at a time through one gate, `installCommand` (when set) runs in every worktree before its builder, and each builder is a new session that reads the whole spec, PRD, context and contract. That repeated reading is also where the extra 14.5% tokens come from. Fix: create the worktrees while the first part's prompt is built, reuse one warm dependency copy (hardlink or copy-on-write copy of the installed `node_modules` instead of one install per worktree), and give a part builder its own `## Part X` section, the contract and its files instead of the whole spec. Confirm: time from the parts' start to each builder's first turn `started_at`, and the token count of the first turn per part against the sequential first turn.

Not ranked, because the code cannot show it: provider-side throttling when two sessions of the same provider run at once (both seats were kiro-cli, so the two parts and the part reviewers share one provider's limit), and idle waits in a stalled turn. The freeze fixed in this branch (section 5) turns a rare 2 hour wait into 30 minutes at most, which matters for the mean time but not for the typical run.

## 5. The freeze (fixed in this branch)

Cause: `processTreeProbe` (`src/dispatch/activity.ts`) returned `busy` on every poll while the provider had any running descendant, and `busy` is credited as activity, so the stall clock was reset on every round. A child that only sits there (a test watcher, a dev server, an open prompt, a helper server the provider started) kept the turn alive until `providers.turnTimeoutMs` (2 hours). The message "Last sign of life: running child process (3 running child process(es))" is that.

Rule now: a child is a sign of life only when it shows progress (a descendant that was not there before, a descendant just ended (a command finished; without this a child that waited longer than the stall window would get the turn stopped in the round right after it ended), or at least 5% of one core and at least 1 s of CPU over the last 2 minutes, or since the last progress if that is shorter). Children without progress are idle. With idle children and no other sign of life, the stall window is 3 times `providers.turnStallMs` (30 minutes by default). Why this rule: a test run, a build or an install uses CPU or starts commands, so it is never idle by this test; a watcher or a server waiting for input uses about 0%. The extra window covers honest waits (a download, a sleep) that use no CPU, and 3 windows keeps the hang to 30 minutes against 120. Where the platform gives no CPU figure, children count as busy as before. Details and tests: `src/dispatch/activity-idle-children.test.ts`. Not verified: that the 3 children in the benchmark run were idle processes; the run record is not in the repository.

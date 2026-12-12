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

## 6. Speed work (`feat/swarm-speed`): paper estimates and risks, written before the code

Nothing here was run with a real provider. Every saving below is an estimate from the code and from the model in section 4, not a measurement. Each change adds event fields so a benchmark can replace the estimate with a number (section 6.6).

### 6.0 The yardstick

Section 4 models the benchmark as (W + C) / (2W + C) = 87%, where W is one builder's time and C the part that is the same in both runs, which gives C of about 5.5 W. Reaching 75% on that model needs the parallel run to be 0.9 W shorter than it was. W is not in the repository (no run record), so savings are given in W and in seconds under a stated assumption: W of 3 to 5 minutes for about 400 lines, a suite S of 20 to 90 s, and the model turn that writes the next spec, N, of 1.5 to 4 minutes (a cold session writing about 15 KB).

| Change | Setting (default) | Paper saving | Where it goes wrong |
|---|---|---|---|
| 1. Suite beside the narrowed turn | `build.parallel.tailOverlap` (on) | min(S, N), which is S here: 0.1 to 0.5 W, about 0.3 W | A suite failure is found after the turn, not before it (6.1) |
| 2. Parts of similar size | `build.parallel.similarSizedParts` (on) | up to 0.2 W for a 60/40 split, expected 0.1 W; 0 for a spec that was already balanced | The planner contorts a split, or a part grows a seam (6.2) |
| 3a. Worktrees made concurrently | `build.parallel.concurrentWorktrees` (on) | (n-1) x 0.3 to 3 s: 0.01 W | A registry race (6.3) |
| 3b. One install, copied | `build.parallel.sharedInstall` (on) | 0.3 x I x (n-1) minus one copy, for an install I of 30 to 90 s and n=2: about 10 s, 0.04 W; 0 with no `installCommand` | A copied `node_modules` that is not the installed one (6.3) |
| 3c. A builder reads its own part | `build.parallel.partSpecFocus` (off) | tokens: other parts' sections are about 30% of an 8 to 15 KB spec, so 1 to 1.5k tokens of a builder turn that costs well over 100k: under 1%, time about 0 | A builder skips something it needed (6.4) |

The sum of the expected savings is about 0.45 W against the 0.9 W the yardstick asks for. These three causes, fixed as approved, are not expected to reach 75% on their own, and 3c will not move the 114.5% tokens at all (the extra 14.5 points are the part reviewers, the seam turn and the cold sessions, which this branch does not touch). The remaining tail is the narrowed turn itself (N, 0.4 to 0.8 W) and the last part's reviewer; both are model turns and stay in series after the builders. 3c is off by default for that reason: a risk with no saving worth the risk.

### 6.1 Suite beside the narrowed turn

Before: builders, part reviewers, merge, seam checks (the last of them the full suite on the merge), then the narrowed turn that only writes the next phase's spec. After a pass of the three cheap checks (no open part-reviewer problem, every part inside its declared files, contract names present), the suite and the narrowed turn start together on the merge commit. The turn is told the suite is running and that Harnessify applies its result; it was already forbidden to read or change code and to run the suite.

Kept as before: nothing is accepted without a suite result for the code at the end. The reviewDuringSuite rules are reused: the suite result is read after the turn; a turn that changed anything but its artifact (committed or loose) makes the suite run again on the new HEAD before acceptance (`combined_review_suite_rerun`); cancel stops both; a continuity retry resets the tree and restarts the suite beside the retry. Nothing changes when a cheap check fails, when `seamCheck` is `"model"`, when the part reviewers did not all complete, or when there is no approved test command (then the suite check fails as before and the model seam check runs).

Risk, the one real difference. When the suite fails on the merge, the old order was: failed seam check, then the model seam check with one fix turn, then the phase could pass in the same run. Now the narrowed turn has already run and committed the next spec. The fix turn runs, the suite runs again, and the phase stops as not accepted in this run, like `build.reviewDuringSuite` (all work kept). A resume then finds that a combined-review attempt committed and is refused with the existing message, so a person decides. Cost of that path: a person's time, in the share of phases whose merged suite fails after every part reviewer and every cheap check passed. I guess that is a few percent; it is not measured. A flaky suite used to send the phase to the model seam check; now it is carried on with the suite gate's flaky warning, as in the sequential path. Set `tailOverlap: false` to get the old order back.

Resume after a kill in the concurrent tail: the combined-review attempt is the unit, as before. A kill before the turn committed gives a fresh attempt (new run id, new ledger) that runs the tail again; a kill after it committed is refused. Tested with fake providers.

### 6.2 Parts of similar size

The spec author and the reviewer that writes the next spec get one more rule: estimate each part as the number of files plus the lines of code and tests it needs, and when the largest part is more than about 1.3 times the smallest, move a whole file, function or test group from the larger to the smaller part, but only when that keeps each part's own files and tests and adds nothing to the contract. When it cannot be done without a shared file, a new name in the contract, or a part with nothing of its own, keep the uneven split (or the existing `Parts are not independent.` line); never add a part or invent work to even them out.

Recorded: the new event `parts_balance` holds, per part, the files and lines changed on its branch from the base (`git diff --numstat`), its wall time from start to end, its setup time (start to its first builder turn), its reviewer time, the largest-to-smallest ratio of lines and of time, and `imbalance_ms` = longest part minus the mean part, which is what perfect balance would have saved at most.

Risk: the model is asked to estimate, so the rule may do nothing, or may tilt the split toward a worse seam. The record shows which. The cost is two lines of prompt text, the same tokens on every spec.

### 6.3 Cold start

Concurrent worktrees. Parts started after the first waited for the gate that creates every worktree one at a time (the gate protects the registry, which is read and written without a lock). Now `git worktree add`, the slow step, runs outside the gate and only the registry reads and writes inside it, so part k no longer waits k-1 checkouts. Creating worktrees earlier is not possible: the base is the previous phase's step 14 commit, which does not exist until that phase ends. Risk: two `git worktree add` calls at once in one repository (git does this safely, with a lock per ref and per worktree directory; tested with 5 real worktrees at once). The saving is small (about 1 s per part on a repository of a few thousand files) and is only measurable with the new `part_setup` event.

Shared install. The first part to reach the install step runs `installCommand`; when it succeeds and left exactly one new ignored path, `node_modules`, in an npm project (pnpm, yarn and bun run the command in every part), the directory is copied once to a side folder under the worktree root, and each other part copies it into its own worktree (into `.osa/` first, then renamed into place) and writes the same install marker instead of installing. Anything else runs the command in every worktree as before: another program, any new path besides `node_modules`, a changed tracked file, a different base commit, a failed or missing copy. The side folder is removed when the parts run ends. Risk: a package that wrote an absolute path into `node_modules` (a native build output, for example) runs from a different folder; a bad copy then looks like a code failure in a builder. Guards: the whitelist above, a count check of the top-level entries and of `node_modules/.package-lock.json` after the copy, and the fallback to a real install on any mismatch. `part_setup` records `install: "ran" | "copied" | "fallback"` and the reason.

Builder reads its own part (off by default). A builder may not be given a different spec file: every turn must list the spec's own path in `artifacts_read` with its real hash (`assertLooprArtifactsReferenced`), so a trimmed copy would either fail that check or need it weakened. What can be done is a prompt line giving the line ranges of the shared sections, its own part and the contract, naming the other parts' sections as not needed unless the contract leaves out something the builder must use. That keeps the declared files of every part and the whole contract in view. The event `part_spec_focus` records the bytes shown against the bytes skipped.

### 6.4 What is not done

- The last part's reviewer is not started before its builder has finished (the first draft of the fix list in section 4 suggested it). A reviewer must read committed work, and a builder still testing may commit again; starting early would review code that then changes.
- The suite is not started on a merge of the builders' tips beside the last reviewer. It would need a throwaway worktree with its own install and a second rule for what happens when the reviewer then changes code. The saving would be about S again, on top of change 1 only when the reviewer is slower than the suite.
- `balanceParts` (a faster provider takes the larger part) stays as `swarm-balance-notes.md` left it.

### 6.5 Tests

All with fake providers, fake suite gates or fake install commands; no real model runs.

| Change | File |
|---|---|
| 1, the run loop (overlap proved by each side waiting for the other, rerun, suite failure and fix, cancel then a fresh attempt) | `src/dispatch/tail-overlap.test.ts` |
| 1, the phase (when it applies, the events, a real kill during the concurrent tail and the resume, a kill after the turn committed) | `src/osa/tail-overlap-resume.test.ts` |
| 2 | `src/osa/similar-parts.test.ts`, `src/dispatch/part-balance.test.ts` |
| 3a, 3b, 3c and `part_setup` | `src/dispatch/parts-setup.test.ts`, `src/dispatch/install-share.test.ts`, `src/dispatch/spec-focus.test.ts` |

Existing tests changed only for the new events and the new run-config key (`parallel-phase.test.ts`, `install-command.test.ts`, `parallel-fallback-pipeline.test.ts`). `src/osa/parallel-off-baseline.test.ts` is unchanged and passes.

### 6.6 How a later benchmark reads the effect

All in `.osa/runs/<run>/events.jsonl`:

| Question | Events and fields |
|---|---|
| Did the tail get shorter? | `parallel_tail`: `parts_end_to_review_end_ms`, `combine_ms`, `seam_cheap_ms`, `review_ms`; `tail_overlap_done`: `suite_ms`, `turn_ms`, `overlap_ms`, `suite_result`, `rerun` |
| Is the slowest part the problem? | `parts_balance`: per part lines, wall, setup and reviewer ms; `lines_ratio`, `wall_ratio`, `imbalance_ms` |
| What does a part's cold start cost? | `part_setup`: `worktree_ms`, `install` (`ran` / `copied` / `fallback` / `none`), `install_ms`, `setup_ms`; `install_step` as before |
| Do spec excerpts matter? | `part_spec_focus`: `spec_bytes`, `shown_bytes`, `skipped_parts` |

## 7. The hand-over note in code (`feat/code-handover`): paper analysis, written before the code

Nothing here was run with a real provider. A benchmark of the swarm on a larger task gave a parallel build time of 79.5% of the sequential one (target 75% or less). With the default `seamCheck: "deterministic"`, the cheap seam checks are made in code, but after them a narrow model turn still runs to write the next phase's spec (or `BUILD_COMPLETE.md` in the last phase) and the turn's hand-over record, and everything waits for it. This section sorts what that turn writes into what code can state and what needs a model, and estimates the seconds.

### 7.1 What the narrow turn writes today

Source: `buildReviewerPrompt` with `seamCheck.verified` (`src/dispatch/prompt.ts`), `runTurn` (`src/dispatch/turn.ts`), `reconcileHandoffRecord` (`src/dispatch/record.ts`).

| Item | Who decides it today | Sort |
|---|---|---|
| `run_id`, `phase`, `turn_index`, `role` | replaced by Harnessify from the turn request (`groundTurnIdentity`) | (a) facts |
| `repo` (branch, `head_before`, `head_after`, `commits`) | replaced from git (`reconcileHandoffRecord`) | (a) |
| `spec_ref` | replaced with the hash Harnessify took | (a) |
| `artifacts_read` | the model lists paths; Harnessify re-hashes them at `head_before` and drops any path that does not exist there. Every turn must list `baby_prd.md`, `context.md` and the spec (`assertLooprArtifactsReferenced`), and the next turn's check C5 needs every path the combine record wrote, with its hash | (a): the paths are the three required ones plus the combine record's files |
| `artifacts_written` | the model lists paths; hashes are re-made from disk. The next artifact must be in it (`assertNextPhaseSpecProduced`) | (a): the paths the turn changed, from git |
| `provider`, `model_tier`, `started_at`, `completed_at` | copied by the model from the prompt or its clock | (a): the seat's provider and tier, and the turn's own clock |
| `status`, `halt` | the model; here always `completed` and `null` (the narrowed turn is told it is not a review and cannot block on code) | (a): `completed` is provable when the facts below hold and the artifact is committed |
| `work_done` (up to 4000 characters) | the model, told to say that Harnessify did the seam check and that it changed no code | (a): built from the files changed per part, the commits, the part reviewers' outcomes, the seam check results, the suite status, and the parts' own recorded notes. No sentence of it needs judgment |
| `next_steps`, `open_questions` | the model | (a): the parts' own recorded `next_steps` and `open_questions` and the part reviewers' open findings, merged, de-duplicated, clipped |
| The commit of the artifact | the model runs `git add` and `git commit` with a neutral message (Harnessify's leftover capture commits it if the model does not) | (a): a Harnessify commit with a fixed neutral message |
| The next phase's spec, `PHASE_<N+1>_SPEC.md` (non-final phase) | the model: behaviour, interfaces, constraints, edge cases, tests, the acceptance-criteria mapping, the part split and `Files:` lines, the contract between parts | (b) judgment. Nothing in the repository writes it earlier: `assertNextPhaseSpecProduced` requires the file to be touched by this turn's own commits, so a spec that existed beforehand is refused |
| `BUILD_COMPLETE.md` (final phase): "this build's completion record" | the model | (a) as a record of facts: what was built per part, the files and commits, the checks made, what the parts left open. The marker's job is its existence (the driver reads only that); the summary for the user is made by step 14 and the summary stage, not by this turn |

Nothing else is written. The turn also costs a cold provider session, the reading of the spec, the baby PRD, the context file and the combine record, and a prompt of the protocol text (the 18 record fields and the commit rules).

Result of the sort:

- Non-final phase: (a) is the whole record and the commit; (b) is the next spec only. The model turn stays, but it no longer writes, validates or repairs a record, reads no protocol text about one, and is told what Harnessify already wrote.
- Final phase: everything is (a). There is no (b), so the turn is not run. The fallback is the turn as it is today.
- A model-written record is never "better" than the facts: its narrative is a restatement of what the turn did, which for this turn is a file write and a commit.

### 7.2 Estimated seconds

Assumptions (the repository holds no run record, so these are from section 6.0, not measured): a model turn that writes about 15 KB of spec, N_n = 90 to 240 s in total (cold session, reading, writing, committing); of that, the record, its protocol text, and the commit cost 15 to 30 s (2 to 3 KB of JSON in 18 fields, one tool call each for the write and the commit, and the reading of about 4 KB of protocol text). A last-phase turn that writes a short completion record: N_f = 45 to 90 s. A rejected record gets one repair re-ask, which is a whole second turn: assumed in 2 to 5% of turns (the code carries four fixes for live-run record faults), so about 2 to 8 s expected per turn. Suite S = 20 to 90 s, as in 6.0.

| Change | Without `tailOverlap` (no test command, or off) | With `tailOverlap` (the default when a test command is pinned) |
|---|---|---|
| Record and commit in code, non-final phase | saves 15 to 30 s plus about 5 s expected repair, so 20 to 35 s per phase | the tail is max(S, N). N_n is above S in most of the range, so the same 20 to 35 s, less when S is the larger (then 0) |
| Turn dropped, final phase | saves N_f: 45 to 90 s | saves max(0, N_f - S) plus about 2 s of code time: 0 to 70 s. At the middle of both ranges (N_f 65 s, S 55 s) it is about 8 s; with a 20 s suite it is about 45 s |
| Code time that is added | facts from git: about 8 `git` calls and a few file reads, 0.1 to 1 s; the commit about 0.1 s; measured in the new event | the same |

What it can reach. For a build of P phases, the saving is about (P - 1) x a + b, with a = 20 to 35 s and b as in the table. To go from 79.5% to 75% the parallel build must be 4.5 points of the sequential time shorter: 54 s when the sequential build takes 20 minutes, 108 s when it takes 40. Worked for P = 3 with a = 27 and b = 8 to 45: 62 to 99 s. That is 5.2 to 8.3 points on a 20-minute sequential build (the target is reached) and 2.6 to 4.1 points on a 40-minute one (it is not). So the estimate is that this change alone gets a small build to the target and only part of the way for a large one, and that it counts only the part of the turn that is not already hidden behind the suite. The numbers that decide it (the sequential time, P, and S against N) are not in the repository; the benchmark events in 7.5 give them.

What it cannot do: the next spec is still a model turn in every phase but the last, so the tail of a non-final phase stays N_n minus about a quarter. Writing the next spec while the parts are still being built is the larger saving (up to N_n minus S per phase) but it reads a spec before the code it follows exists, and it is not done here; see 7.6.

### 7.3 Rules the code follows

- Code states only what it can prove from git, the ledger or the part records. It does not infer. A fact it cannot establish makes it fall back to the model turn exactly as it is today, with the event `handover_fallback` and the reason.
- Every check stays: the record is validated by the same schema (R1 to R3), reconciled against git, checked for the three required reads and the next artifact (`assertLooprArtifactsReferenced`, `assertNextPhaseSpecProduced`), the commits for neutrality (`assertNeutralCommits`), and continued from the combine record (`verifyContinuation`, C1 to C5). The code path goes through `runTurn`'s own steps for all of that. Only the spawn and the reading of the draft are replaced.
- Text from commit messages and part notes is data. It is cut to one line, stripped of control characters, redacted, clipped, and only then joined. The joined text is redacted again by the same `redactHandoffText` that every record goes through.
- `build.parallel.handover: "model"` gives today's turn: the same prompt, the same record, no new check and no new step. A test compares it with the recorded text of today's prompt and record.

### 7.4 Where it runs

The facts are read in `runParallelPhase` right after the seam checks pass, before the review is started. If the phase is the last: the review is run with a plan for no model turn (`handover.mode "code"`), and the run loop writes the artifact, commits it, and takes the rest through `runTurn`. If not: the review is run with the plan for a smaller turn (`handover.mode "record"`): the provider is asked to write the next spec only, and `runTurn` builds the record from the facts when the provider's process has ended. The suite beside the turn (`tailOverlap`) is started and applied exactly as before.

### 7.5 What was built, and how a later benchmark reads it

`src/dispatch/handover.ts` (facts, record draft, `BUILD_COMPLETE.md`, the code-made turn), `src/dispatch/code-turn.ts` (the seam into `runTurn`), `buildHandoverSpecPrompt` in `src/dispatch/prompt.ts`, `finishTurn` split out of `runTurn` in `src/dispatch/turn.ts` (the steps after the provider are one path for a model-written and a code-made record), the plan in `runTurnLoop`, and the wiring in `runParallelPhase`. Setting: `build.parallel.handover` (`"code"` when absent, or `"model"`).

| Question | Events (`events.jsonl`) |
|---|---|
| How many seconds are spent in code? | `handover_done`: `code_ms` = `facts_ms` plus, when the whole turn was done in code, `turn_ms`. `handover_facts`: `facts_ms`, `mode`, parts, commits, files |
| Did a model turn run, and how long? | `handover_turn`: `kind` (`code`, `spec_only`, `model`), `model_turn`, `turn_ms`, `prompt_chars` (0 for `code`). Also in `"model"` mode (kind `model`), so the two settings can be compared |
| Did the code give up? | `handover_fallback`: `stage` (`facts` or `write`), `reason`; `handover_done.fallback` |
| Did the tail get shorter? | `parallel_tail.parts_end_to_review_end_ms` and `tail_overlap_done` as before |

Tests (fake providers, real git, real combine, real run loop; nothing calls a model): `src/osa/handover-code.test.ts` (today's turn against the recorded prompt and record, both phases; the code-made turn in the last phase and the spec-only turn; the same validators; a spec that was not written; a turn that also changed code; a part record that cannot be read; a commit refused by a `commit-msg` hook; a kill before and after the code-made commit and a kill during the spec turn, each with its resume; hostile text in a commit subject, a note, a file name), `src/dispatch/handover.test.ts` (text from outside, the draft record, the 4000-character limit, the refusal for too many files, the smaller prompt, the setting). `src/osa/tail-overlap-resume.test.ts` changed in one line (the narrowed turn's prompt wording). `src/osa/parallel-off-baseline.test.ts` is unchanged and passes.

### 7.6 What is not done, and what is not verified

- The next spec is still written by a model after the merge. Writing it while the parts are still being built would hide most of N_n behind the builders (up to N_n minus S per phase), but it needs the spec author to name what the parts will produce before they exist, so it changes what the spec says, not only when it is written. It is the larger saving and a separate decision.
- The saving is estimated, not measured; no real provider was run.
- The code-made turn writes no chat-log entry and takes no provider slot, and its record carries the reviewer seat's provider name without a model having run.
- The `parallel` pipeline wiring (`config.build.parallel.handover` to `runParallelPhase`) is covered by the type checker and the setting's own test, not by a full pipeline run with part reviewers.

## 8. Splitting a phase when the spec writes the interface down (`feat/interface-split`): paper analysis, written before the code

Nothing here was run with a real provider. In the gap test (18 specs: 3 tasks, 6 runs each) 13 specs said "Parts are not independent.": t7notes 6 of 6, t8jobs 6 of 6, t6markup 1 of 6. The usual reason is that Part B imports a module Part A creates. This section finds where independence is decided, says what "the interface is written down" must mean so that code can check it, and what is promised to each builder. The setting is `build.parallel.interfaceSplit`, default `false`.

### 8.1 Where independence is decided today

The 13 refusals are not made by code. In every one of the 13 specs the model wrote the line `Parts are not independent.` and a `Reason:` itself, and the code respects that line (`planPartSplit`: "A spec that says ... on its own line is sequential whatever it declares"; `fixableDeclarationProblem` asks the author again only when the line has no reason). So there are two places to change: what the planner is told it may do, and what the code accepts when the planner does split.

| Place | What it does | File |
|---|---|---|
| Planner prompt | `FILES_DECLARATION_RULES`: (a) independent parts, each with one `Files:` line, names they share in the contract; (b) otherwise `Parts are not independent.` plus a `Reason:`, "ONLY when one part truly needs the other's code or both must change the same file". The same lines go to the Phase 1 spec author (`buildSpecPrompt`), the spec merge, the spec swarm, and the reviewer that writes each next spec (`nextPhasePartLines`) | `src/dispatch/phase-shape.ts` |
| Shape and plumbing | `PhaseShape` carries `requireFiles`, `maxParts`, `balanced` into those prompts; `next_phase_*` keys carry the same to the later phases' run config | `phase-shape.ts`, `src/domain/run.ts`, `src/domain/driver.ts`, `driver-loop.ts`, `run-loop.ts`, `pipeline.ts` |
| Reading the declaration | `planPartSplit`: the not-independent line, one `Files:` line per part, no shared file (manifest, lockfile, tsconfig, `runs/`, `.osa/`), no overlap between any two parts (`overlappingPairs`: same file, or one inside the other's folder, case ignored) | `src/dispatch/part-split.ts` |
| One re-ask | `fixableDeclarationProblem` and `reaskDeclaration`: a fixable problem (missing or repeated `Files:`, overlap, shared file, no contract section) is sent back to the author once | `part-split.ts`, `src/osa/spec.ts` |
| The decision | `decideParallel`: setting, gate, light level, a phase already started sequentially, `planPartSplit`, contract section present, slots, submodules, worktree root, `maxParts`, suite gate, token cap. The first failing check gives the reason; `parallel_decided` records it | `src/osa/parallel-decision.ts`, `pipeline.ts` |
| After the build | `checkParts` (each part changed only its declared files), then the combine, then `runSeamChecks`: part reviewers, part files, the contract's backticked `export ...` names found by `git grep -w` in the merge, and the suite. Any failed check runs the model seam check, which may fix once (`fixTurnUsed`) | `src/dispatch/parts-combine.ts`, `src/dispatch/seam-check.ts`, `src/osa/parallel-phase.ts` |

There is no function called `splitIsAccepted`; `planPartSplit` plus `decideParallel` is that rule. There is no schema for the interface: the contract is free text, and the only part of it code reads is a backticked declaration that begins with `export function`, `const`, `class` and so on (`contractNamesOf`). Such a name passes when the word occurs anywhere in the merged tree, so a renamed export still passes while the consumer's import carries the old name.

### 8.2 What "the interface is written down" means, so that code can check it

A split with an interface is accepted only when every cross-part dependency is written as an interface block, inside the existing `## Contract between parts` section (so every prompt and check that already points at the contract still points at it). One block is one providing part, one file and one or more consuming parts:

```
### Interface: Part A provides to Part B
Provider: Part A
Consumer: Part B
File: src/store.js
Relies on: signature only
Exports:
- `export function load(filePath: string): Promise<{ nextId: number, notes: Note[] }>` throws: rejects with CorruptNotesError when the file is not valid notes JSON; rejects with the file system error otherwise
```

The code refuses the split, with a plain reason naming the block and the line, when any of these holds. Each one is a function of the text alone.

1. **The block is incomplete.** No `Provider:`, `Consumer:` or `File:` line, no export line, or an export line without a `throws:` clause (`throws: none` is a complete answer; an empty one is not).
2. **The providing or consuming part is not a declared part**, or they are the same part.
3. **The file is not the provider's**: it must be one of the paths on the provider's `Files:` line or inside one of its folders, and not a shared file. This is also what makes "two parts claim the same file" visible in an interface: a file owned by one part cannot be the interface file of another.
4. **The file's language cannot be checked afterwards.** Only `.js .mjs .cjs .jsx .ts .mts .cts .tsx` files are accepted, because the seam check reads their exports and imports in code (8.4). Anything else is refused rather than promised and left unchecked.
5. **An export is not a complete signature.** It must be one backticked declaration that starts with `export` and one of `function`, `class`, `const`, `let`, `var`, `interface`, `type`, `enum`, followed by the name. A function needs a parenthesised parameter list in which every parameter has a type, and a return type. A `const`, `let` or `var` needs a type. A `class`, `interface` or `enum` needs its members in braces (an empty body is accepted only for a class that `extends` something, such as an error class), and each member method needs the same parameter and return types as a function. A `type` needs its definition. A default export is refused (consumers could not be checked by name).
6. **A type or an error clause says nothing**: `any`, `unknown` alone, `object`, `Object`, `Function`, `{}`, `*`; a `throws:` of only "various", "errors", "exceptions", "maybe", "?".
7. **The text defers or trails off**: "etc", "and so on", "as needed", "TBD", "TODO", "see Part A", "as described", "as above", "similar to", "or similar", "something like", a bare `...`. An interface that points elsewhere for its content is not written down.
8. **The same name is declared twice** for one file.
9. **The block does not promise signature only.** `Relies on:` must say `signature only`. Any other value (for example "the pause, resume and cancel transitions that Part A implements") means the consumer depends on behaviour that is not in the signature, so it cannot be built against the signature alone. The planner states this; code can only check that it said it. The prompt defines it: the consumer's code and tests must pass against a fake that returns anything the signature allows.
10. **The graph has a cycle.** The edges are provider to consumer over all blocks. A to B and B to A, and any longer loop (A to B to C to A), are refused with the loop named. A chain A to B to C is accepted, and so is one provider with two consumers.

What a vague interface looks like, as examples that are refused: `load(filePath)` with no types and no `throws:`; `save(filePath, data: any): any`; "the usual add, remove and mark functions, etc."; `throws: see Part A`; `Relies on: the transitions Part A implements`. The model sees the same list in the prompt, so a refusal costs the one re-ask that `fixableDeclarationProblem` already allows, and then the phase builds in sequence as today.

What the text check cannot see: that a dependency is missing from the blocks. A consumer that imports something the spec never listed is found after the build (8.4), and a lie in `Relies on:` is found only if the suite then fails. Both are named in 8.6.

### 8.3 What each builder is told

Both texts are added to the builder prompt of a part's worktree only when the setting is on and that part has a block. They are derived from the blocks, not written by the model, so they say the same thing to both sides.

The consuming part's builder is told:
- the provider part, the file and every name with its signature and errors are a promise;
- the provider's code is being built at the same time in another worktree and is NOT in this worktree;
- build against exactly those signatures: import only the declared names from that file, with named imports (no namespace import, no whole-module `require`), and depend on nothing the signature does not say;
- for its own tests, write a stub or fake that satisfies exactly those signatures. Put it under the part's own files. Do not create or edit the provider's file: it is not this part's file and a change to it makes the combine refuse the part. If the module's path has to exist for a test to run, a temporary stub there is allowed to run the test, but it must be deleted before the part's commit;
- if the promise is wrong or incomplete, build what it says and write the problem in `open_questions`.

The providing part's builder is told:
- these names are promised to the named parts, which are being built right now against exactly this text;
- export exactly these names from exactly this file with exactly these signatures (inputs, outputs, errors). Do not rename, remove or move one, and do not change a parameter or a return shape. More exports are allowed, and nobody may depend on them;
- if it cannot provide one as written, stop at that name and write it in `open_questions` instead of changing it.

The reviewer of a part is not changed: its paragraph already says every name, signature and export of the part must match the spec's `## Contract between parts` section, and the interface blocks are inside it. The model seam check is handed the broken promises in its note (8.4). The planner prompt gets rule (c), the format and the refusals above, and keeps rule (b) for the cases it names: the consumer's tests assert the provider's behaviour, a cycle, one file changed by both parts, or an interface that cannot be written with types.

### 8.4 What the combine and the seam check verify afterwards

After the parts are merged, with the setting on, the code reads the merged tree (never a model) and checks, for the parts the spec declares:
1. **Every declared export exists.** For each block, the provider file must exist in the merge and export each declared name (`export function|class|const|...`, `export { a as b }`, `export * as x`, and for CommonJS `exports.x =` and `module.exports = { ... }`). A name that is missing is a mismatch, with the exports the file does have in the detail (a rename shows as one missing and one extra name). A file with `export *` from another module or a `module.exports` that is not an object literal cannot be listed; a name not found there is recorded as "not checked", never as a mismatch.
2. **Consumers import only declared names.** Every file a part has in the merge is scanned for imports (`import ... from`, `export ... from`, `import()`, `require()`) whose relative path resolves to a file of another part. Each such import must be in a block from that part's provider, for that file, and every imported name must be one the block declares. A namespace import, a whole-module `require` or a dynamic import counts as importing every name and is a mismatch. An import of another part's file with no block at all is a mismatch too (an undeclared dependency). This also applies when the spec declared no interface: a cross-part import in "independent" parts is a seam defect, and today nothing finds it.
3. **The suite passes on the merge**, by the existing suite check (it is the last one and runs only when the others passed).

A mismatch is a seam defect and goes through the path that exists: the deterministic seam check fails (a new check named `interface`, between `contract` and `suite`), and the model seam check runs with the mismatches in its note. That turn may fix a problem at a seam (`seamCheckParagraph`), and the suite runs again on whatever it changes; if the suite then fails, the one executor fix turn that already exists runs (`fixTurnUsed`). The check is also made when `seamCheck` is `"model"` or part reviewers are off, so that the event exists on every path; there the mismatch list is added to the review note.

After the review, the same check runs on the new HEAD, so the record shows whether the repair removed the mismatch. A mismatch that is still there is a warning on the result and is in the event; it does not stop the phase by itself (the suite and the review decide that, as before).

### 8.5 Events, for a benchmark

All in `.osa/runs/<run>/events.jsonl`, and only with the setting on:

| Event | Fields | Question it answers |
|---|---|---|
| `interface_split` | `phase`, `accepted`, `parts`, `interfaces`, `exports`, `reason` | Sent for a phase that declared at least one interface, or whose split was refused because of its interface. Splits that needed an interface = the accepted ones; interfaces and names declared; why a refused one was refused |
| `interface_mismatch` | `phase`, `kind` (`missing_file`, `missing_export`, `undeclared_name`, `undeclared_dependency`), `provider_part`, `consumer_parts`, `file`, `names`, `detail`, `resumed` | How often a promise breaks, and which one. One per broken promise; `resumed` is true when the check ran again after a stop |
| `interface_split_done` | `phase`, `interfaces`, `exports`, `mismatches`, `repair_turns`, `seam_turn_told`, `fix_turn_used`, `mismatches_after`, `not_checked`, `check_error`, `ok` | Sent once per phase built in parts with the setting on, also when nothing broke. Mismatches found, repair turns spent, and whether the repair worked |

`repair_turns` is 0 for a phase with no mismatch. With a mismatch it is 1 for the review turn that was handed the list (`seam_turn_told`; that turn may fix at the seam, and it is one turn whether or not it also had other work), plus 1 when the executor fix turn after a failing suite ran (`fix_turn_used`). It cannot tell a fix turn spent on the mismatch from one spent on something else; the mismatch list and `mismatches_after` (null when there was nothing to recheck or the review did not pass) show which it was in practice. `check_error` is set when the check could not be made (the spec's blocks no longer read, or git failed): the phase goes on and the seam check records the check as not checked.

### 8.6 Risks, and what this does not do

| Risk | Why | Guard or what remains |
|---|---|---|
| The consumer's tests need the provider's behaviour | A consumer that is a command line over a store is usually tested through the real store | `Relies on: signature only` is refused otherwise. The gap-test specs are written that way (8.7), so the planner must change how it tests the consumer for a split to be offered. If it does not, it says `Parts are not independent.` as today |
| A fake that is wrong | Both parts pass their own tests against different ideas of the interface; only the merged suite sees it | The seam check finds names and imports, not behaviour. A suite with no test through both parts passes. Not solved here. A phase that ends with a test of both parts together is the planner's job |
| A temporary stub left in the consumer's worktree | A stub at the provider's path would be committed | The combine refuses a part that changed a file outside its declared files, and the consumer's prompt says to delete it; the cost is a stopped phase with every part kept |
| `package.json` | 10 of the 13 gap-test specs have a part create `package.json`, which no part may name | Unchanged; 8.7 shows it is the larger blocker |
| Only JS and TS | The checks read `export` and `import` statements | Other languages are refused at the interface, so they build as today |
| The imports are read with regular expressions | A syntax the scanner misses is "not found", never a false mismatch for a name that is there; a name it reads wrongly is the one risk of a false mismatch | A false mismatch costs one seam turn, which finds nothing to fix |
| Dependent parts start together | A part that waits for nothing runs while the provider is unfinished | That is the point. The cost is one more promise per pair, and the part's own tests against a fake |

### 8.7 The 13 refused specs, on paper

Read from `/workspaces/jobs/gap-test.tgz` (`run1/specs`). Nothing was run. For each spec, four questions: does the spec already give the information a block needs (names, parameter and return types, errors, file, consumer); does a part create or name `package.json` (a shared file, so the split is refused before the interface is looked at, and a file outside the part's declaration fails the combine); do the consumer's tests assert the provider's behaviour rather than its signature (then `Relies on: signature only` would be untrue); do both parts change one file.

| Spec | Interface information in the spec | A part makes `package.json` | Consumer's tests need the real provider | Same file in both parts |
|---|---|---|---|---|
| t6markup-1 | parse's name and the document shape: yes | no | yes: the `render(parse(text))` checks are acceptance criteria | no |
| t7notes-1 | store: names, types, errors: yes | yes (A) | yes: the CLI tests read the notes file | no |
| t7notes-2 | readState, writeState: yes (types in prose) | yes (A, off the Files line) | yes | no |
| t7notes-3 | store: typed signatures: yes | no | yes (CLI test "imports only ../src/cli.js" and reads fixture files) | no |
| t7notes-4 | store: yes | yes (A) | yes | no |
| t7notes-5 | store: yes | yes (A, on its Files line) | yes | no |
| t7notes-6 | store: yes | yes (A) | yes | no |
| t8jobs-1 | the `Job` class and transition table: yes | yes (A, off the Files line) | yes: Part B is only the pause, resume and cancel tests | no |
| t8jobs-2 | yes | yes (A, off the Files line) | yes | no |
| t8jobs-3 | yes | yes (A) | yes | no |
| t8jobs-4 | yes | no (a precondition neither part owns) | yes | no |
| t8jobs-5 | yes | yes (A) | yes | yes: Part B edits `src/job.js` |
| t8jobs-6 | yes | yes (A) | yes | no |

Result, as written: **0 of 13** would split with the new rule. Every one fails at least one of the last three columns. Ten fail two or more; t6markup-1, t7notes-3 and t8jobs-4 fail only the consumer-tests column. The information a block needs is in 13 of 13; that part of the problem is solved. The specs are not refused for lack of an interface. They are refused because the consumer's tests are written against the real provider, and (in 10 of the 13) because Part A creates `package.json`.

What would have to change in the spec for a split, per group:
- t7notes (6) and t6markup-1 (1): the consumer's tests must use a fake of the provider, and no part may name `package.json` (the existing prompt already says to use `.mjs` instead). Those 7 are the ceiling of what this change can unlock: one provider, one consumer, no shared file, a signature that is fully typed in the spec.
- t8jobs (6): Part B is only the tests of Part A's `Job` methods, so its work is the provider's behaviour and no stub can stand in for it. t8jobs-5 also changes one file in both parts. These 6 stay sequential under the rule, and should: a split here has nothing to build in parallel.

So the paper ceiling is 7 of 13 (54%), and the expected number is lower, because it needs the planner to do two things it did not do in 6 runs of each of these tasks: keep `package.json` out of the parts, and test the consumer against a fake. I would guess 2 to 4 of the 7, but that is a guess, not an estimate: no planner was run with the new prompt. The measure that replaces the guess is `interface_split` over a repeat of the gap test with `interfaceSplit: true`. The larger lever for these tasks is `package.json` (10 of 13), and it is not touched here.

### 8.8 What was built, and what was not verified

Built, all behind `build.parallel.interfaceSplit` (default `false`): `src/dispatch/part-interfaces.ts` (the blocks, the refusals of 8.2, the builders' paragraph), `src/dispatch/interface-check.ts` (8.4), the planner rule in `phase-shape.ts` (`shape.interfaces`, carried to every phase as `next_phase_interfaces`), `decideParallel` (`interfaceSplit`, `interfaceRefused`), the one re-ask (`fixableInterfaceProblem`), the `interface` seam check, the check, the events and the repair note in `parallel-phase.ts`, and the part label that carries the brief to the builder. With the setting off no key, prompt or branch changes: `src/osa/interface-split-off.test.ts` against `interface-split-off.golden.json`, recorded on the commit before the setting existed.

Tests, all with fake providers: `part-interfaces.test.ts` (each refusal), `interface-check.test.ts` (scanners, and the merged tree of a real commit), `interface-split-decision.test.ts` (the decision for the nine fixtures, the spec stage and its one re-ask, the run-config key), `interface-split-prompts.test.ts` (`runParts`: three dependent parts all in flight at once, each builder's paragraph), `interface-split-phase.test.ts` (real worktrees and combine: kept, a chain of three, a renamed export with its repair, a repair that fails, an undeclared name and dependency, every review path, a kill and a resume, a cancel, the setting off), `interface-split-pipeline.test.ts` (the whole pipeline with a fake provider: accepted, a broken promise, a vague interface refused, the setting false or absent, parallel off).

Not verified:
- No real provider was run, so nothing shows that a builder writes a usable stub, keeps its promise, or deletes a temporary stub before committing. A stub left at the provider's path is committed by a careless builder and the combine then refuses the part; the phase stops with every part kept.
- The export and import scan reads text with regular expressions, not syntax. A pattern it does not know (a computed `module.exports` key, a generated export) is not found; for a name that is declared this can give a false `missing_export`, which costs one seam turn that finds nothing to fix. A file that re-exports everything is reported as not checked.
- The spec author may never write an interface block, so the effect on the 13 refused specs is the paper figure of 8.7 and not a measurement.
- The interface is the names and types, not behaviour. Two parts that pass their own tests against different ideas of what a name does are found only by a suite that tests both together.
- Languages other than JavaScript and TypeScript are refused at the interface, not checked.
- The repair turn count is by construction (8.5), not by what the turn did.

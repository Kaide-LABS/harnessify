# What OSA got done before it stopped

## In short
- OSA's side-by-side build mode will stop doing each half of the work twice, so each half is normally built once, at the same time, followed by one review.
- It will only run side by side when two builders can really work at once; otherwise it builds one step at a time and says why.
- Build plans will now say which files each half owns, or say the halves cannot be separated, so the mode can actually switch on.
- Practice runs with stand-in AI will show the behaviour and safety checks work, with a written estimate of the time saved.
- The real speed, cost and defect targets are not proven until someone runs a real comparison.

## It did not finish
The build stopped before it was finished.

## Stage by stage

### Stage 1 (did not complete)
#### What was built

**This stage did not complete.** It stopped partway, and the record points to the AI service being unreachable (a network drop or provider outage).

Before that, the first of two portions was finished and saved. In side-by-side mode, each half is now normally built once instead of twice. The system also has a new way of judging whether two builders can really work at the same time.

#### What was decided

- A second building pass happens by default only when work is blocked, to avoid repeating effort.
- Very small "light" pieces keep their single builder, because the new plan format doesn't apply to them.
- The reviewer now also checks records of earlier attempts, so earlier builders are still counted.
- Some older tests keep the two-pass setting, to avoid rewriting each one.

#### What is uncertain

- The second portion remains: getting build plans to say which half owns what (needed for the mode to switch on), full practice runs, the time-saved estimate and written guidance.
- Five tests fail both with and without this change; they were left alone.
- Some tests failed or timed out under heavy load but passed when rerun separately. One related set of practice tests was not run.
- Three of the project's success checks are unverified.
- Real speed, cost and defect targets remain unproven.

## Tests
- Stage 1: unverified (the stage stopped before OSA could run the tests).

## Choices made for you
- (you confirmed this risky one) The 75% wall time, 115% token and zero-extra-missed-defect targets cannot be measured with fake providers. This build delivers the turn counts, overlap tests and paper estimate, and reports the three targets as unverified until a real comparison is run.
- (you confirmed this risky one) A 'medium real task' means two independent parts of about 5 to 10 minutes of builder work each in a real repository with dependencies. The paper estimate states the break-even condition (builder turn at least half the review time plus twice the swarm overhead) and says where the 75% target would not be met.
- (you confirmed this risky one) The changed build stamp makes the existing real gate record invalid, so the swarm will not engage until the gate is run again. Running the real gate and installing the new build are left to the person.
- (you confirmed this risky one) The gate and comparison harness under evals/sw5 is updated only as far as one turn per part requires (expected turn counts, fake builders, kill and resume point). Its kill and resume check must still prove exact-turn resume, and the audit's harness improvements are not built.
- (you confirmed this risky one) Part letter index picks from the seats allowed to build, wrapping around when there are fewer seats than parts. Extra pool providers outside the pair do not receive first turns; pool settings only change how many turns a provider can run at once.
- (you confirmed this risky one) When a first turn ends blocked, the second slot goes to the other building seat (the same seat if there is only one) and may wait for that seat to be free. If the second turn is also blocked, the part stops as it does today.
- (you confirmed this risky one) Dropping the routine second turn also drops its implicit check of the first turn's work. The single combined review and test-suite gate are relied on to catch defects, and no replacement pass is added.
- (you confirmed this risky one) A resumed part follows the turn plan it started with. If the saved state cannot show that plan, including parts started by an older build with two planned turns, resume refuses without changing anything rather than guessing.
- (you confirmed this risky one) Whether the parts would queue is judged from the first-turn seat assignment and configured limits only. Possible provider fallback, rate limits or a blocked second turn do not count as available concurrency.
- (you confirmed this risky one) Phase specs keep the Part A and Part B headings in both cases. The current instruction that Part B holds work depending on Part A applies only when the parts are declared not independent.
- (you confirmed this risky one) 'Phase spec prompts' covers the first-phase prompt, the architecture rewrite, the spec merge and any instruction for writing the next phase's spec. The prompt change applies even with parallel building switched off, so the golden is re-recorded once for it.
- (you confirmed this risky one) Once specs carry `Files:` lines, the swarm can engage in real runs and reach the known unfixed faults F5 to F8 (parts that cannot be resumed, install output in commits, leftover worktrees, late dirty-tree refusal). The setting stays off by default, and turning it on is not advised until those are fixed.
- (you confirmed this risky one, from the spec) `docs/swarm-audit.md` is not in this worktree, so fix-plan steps 1-3 as quoted in the original request are treated as the whole scope.
- (you confirmed this risky one, from the spec) The 75% wall time, 115% token and zero-extra-missed-defect targets cannot be measured with fake providers. They are reported as unverified until a person runs a real comparison.
- (you confirmed this risky one, from the spec) A "medium real task" means two independent parts of about 5 to 10 minutes of builder work each in a real repository with dependencies. The 75% target is not met when a builder turn is shorter than half the review time plus twice the swarm overhead.
- (you confirmed this risky one, from the spec) A part whose single turn is not blocked has no second pass and therefore no builder-to-builder continuity check. C1-C5 still run wherever a predecessor record exists, and the combine checks, combined review and suite gate are relied on to catch defects. No replacement pass is added.
- (you confirmed this risky one, from the spec) Part letter index picks from the seats allowed to build, wrapping when there are fewer seats than parts. Extra pool providers outside the pair get no first turn.
- (you confirmed this risky one, from the spec) A blocked first turn gets its second slot on the other building seat (the same seat if there is only one) and may wait for it. A blocked second turn stops the part.
- (you confirmed this risky one, from the spec) Each part's turn plan (secondPass and planned providers) is stored in parts.json and a resume follows it. A stopped or interrupted part without it, or with different providers, refuses the whole phase before any part starts. An older OSA build cannot read the new parts.json.
- (you confirmed this risky one, from the spec) Queueing is judged only from first-turn seats and scheduler limits. Fallback, rate limits and a blocked second turn do not count as available concurrency.
- (you confirmed this risky one, from the spec) A resumed in-parts phase is checked again with the new slot rule. If it would now queue, it stops with every part kept.
- (you confirmed this risky one, from the spec) The new build stamp invalidates the existing real gate record, so the swarm does not engage until the person runs the gate again and installs the build.
- (you confirmed this risky one, from the spec) The golden diff may also change values derived mechanically from prompt length, such as estimated token counts. Any other difference counts as a failure.
- (you confirmed this risky one, from the spec) The `evals/sw5` harness changes only as far as one turn per part requires. Its kill point moves to part A's turn 0, and it must still prove exact-turn resume.
- (you confirmed this risky one, from the spec) Once specs carry `Files:` lines, real runs can reach the unfixed audit faults F5 to F8. The setting stays off by default, and turning it on is not advised until they are fixed.
- (you confirmed this risky one, from the spec) "Phase spec prompts" means the spec author prompt, the architecture rewrite, the spec merge and the reviewer's next-phase spec instructions. The change applies with parallel building off, so the golden is re-recorded once.
- **Limited scope and unproven targets:** The audit document was missing, so only fix steps 1–3 from your request are covered. The speed, usage-cost and missed-mistake goals stay unverified until someone runs a real comparison. The speed goal is aimed at two independent pieces of about 5–10 minutes each, and isn't met when pieces are very short.
- **One pass per part by default:** A second builder steps in only if the first gets stuck, and a second block stops that part. This drops a builder-to-builder cross-check, relying on the remaining checks and review to catch mistakes. You can require two passes, or none extra, in the settings file only.
- **When parts run side by side:** This depends on enough builder slots being free for first attempts, and is checked again when resuming. If parts would have to wait, it stops and keeps their work. Extra builders beyond the working pair get no first turn.
- **Resuming and older versions:** A resumed run sticks to its original plan. It refuses to start if an unfinished part has no saved plan or the builders have changed. Older versions of the tool cannot read the new saved progress.
- **Action needed from you:** Parallel building will not engage until you rerun the approval check and install the new version.
- **Keep parallel building off for now:** It stays off by default. New planning notes about which files each part touches could expose four known, unfixed faults in real runs, so don't turn it on until they are fixed.
- **Changes even when it's off:** The instructions used to write plans change too, so the saved comparison examples are re-recorded once. If a plan doesn't properly say whether its parts are independent, you only get a warning at build time, and only with parallel building on.
- **Reuses the existing build process:** After an independent review, the original design was kept instead of creating a separate way to run parts, which would have needed its safety and resume checks proven all over again.

## How it was checked
- Research: 15 official documentation source(s), 0 academic paper(s) and 3 existing project(s) were consulted.
- A second, different AI checked the research against its sources.
- Every build stage was written by one AI and reviewed by a different one, and every change was recorded in git.

## What to look at
- Light run: research cut to 3 of 5 free items (process.light.maxResearchItems).
- Light run: research cut to 3 of 10 documentation targets (process.light.maxDocsTargets).
- 15 research claim(s) were not confirmed by the independent check.
- OSA could not tell whether tests were failing before the build (timed_out).
- An earlier build had left "BUILD_COMPLETE.md" in the repository; it was moved to "docs/previous-builds/BUILD_COMPLETE.before-run-f1133892.md" (and committed) so this build could start.

## For engineers (technical detail)

_Everything above is written for non-engineers; this is the raw detail behind it._

- `Phase 1's own runDispatch() call did not complete successfully: claude-code: The AI provider could not be reached (a network drop or a provider-side outage). It usually clears within minutes..`
- `decision: [risky] 'docs/swarm-audit.md' is not in this worktree, so fix-plan steps 1-3 as quoted in the original request are treated as the whole scope.`
- `decision: [risky] The 75% wall time, 115% token and zero-extra-missed-defect targets cannot be measured with fake providers. They are reported as unverified until a person runs a real comparison.`
- `decision: [risky] A "medium real task" means two independent parts of about 5 to 10 minutes of builder work each in a real repository with dependencies. The 75% target is not met when a builder turn is shorter than half the review time plus twice the swarm overhead.`
- `decision: [risky] A part whose single turn is not blocked has no second pass and therefore no builder-to-builder continuity check. C1-C5 still run wherever a predecessor record exists, and the combine checks, combined review and suite gate are relied on to catch defects. No replacement pass is added.`
- `decision: [risky] Part letter index picks from the seats allowed to build, wrapping when there are fewer seats than parts. Extra pool providers outside the pair get no first turn.`
- `decision: [risky] A blocked first turn gets its second slot on the other building seat (the same seat if there is only one) and may wait for it. A blocked second turn stops the part.`
- `decision: [risky] Each part's turn plan (secondPass and planned providers) is stored in parts.json and a resume follows it. A stopped or interrupted part without it, or with different providers, refuses the whole phase before any part starts. An older OSA build cannot read the new parts.json.`
- `decision: [risky] Queueing is judged only from first-turn seats and scheduler limits. Fallback, rate limits and a blocked second turn do not count as available concurrency.`
- `decision: [risky] A resumed in-parts phase is checked again with the new slot rule. If it would now queue, it stops with every part kept.`
- `decision: [risky] The new build stamp invalidates the existing real gate record, so the swarm does not engage until the person runs the gate again and installs the build.`
- `decision: [risky] The golden diff may also change values derived mechanically from prompt length, such as estimated token counts. Any other difference counts as a failure.`
- `decision: [risky] The 'evals/sw5' harness changes only as far as one turn per part requires. Its kill point moves to part A's turn 0, and it must still prove exact-turn resume.`
- `decision: [risky] Once specs carry 'Files:' lines, real runs can reach the unfixed audit faults F5 to F8. The setting stays off by default, and turning it on is not advised until they are fixed.`
- `decision: [risky] "Phase spec prompts" means the spec author prompt, the architecture rewrite, the spec merge and the reviewer's next-phase spec instructions. The change applies with parallel building off, so the golden is re-recorded once.`
- `decision: [safe] With 'secondPass' "always", each part runs two turns in letter-based seat order (Part B starts on the second seat). With "never", a blocked part stops.`
- `decision: [safe] The slot check moves after the file-split check, so a spec without 'Files:' lines reports that reason first.`
- `decision: [safe] A missing or invalid declaration produces only the existing build-time warning (parallel on). The spec stage never fails or warns for it.`
- `decision: [safe] The new setting and changed default behaviour are recorded in 'docs/osa/DEFAULT_CHANGES.md'.`
- `decision: [defaulted] The not-independent statement is the line 'Parts: not independent - <reason>', with no 'Files:' line in either part.`
- `decision: [defaulted] 'secondPass' is set in the config file only, with no CLI flag.`
- `decision: Architecture: kept the original plan after an independent review -- A dedicated part runner would create a second turn-running path and a new ledger record kind. C1-C5, hashing, read-attestation, commit-neutrality and exact-turn resume would then have to be proven again on that path, while the planned optional input to 'planTurnSequence' reuses it and derives the conditional slot from the durable previous record. Gang reservation adds slot-release failure modes and buys nothing here: 'runParts' builds a fresh in-memory scheduler from the per-provider 'limits' ('src/dispatch/parts-swa`
- `tokens (estimated): 615661 total -- file_exploration 47%, research_input 24%, handoffs 2%, spec_prd 16%, tool_output 2%, model_output 9%`

# What OSA got done before it stopped

## In short
- OSA's side-by-side build mode will stop doing each half of the work twice, so each half is normally built once, at the same time, followed by one review.
- It will only run side by side when two builders can really work at once; otherwise it builds one step at a time and says why.
- Build plans will now say which files each half owns, or say the halves cannot be separated, so the mode can actually switch on.
- Practice runs with stand-in AI will show the behaviour and safety checks work, with a written estimate of the time saved.
- The real speed, cost and defect targets are not proven until someone runs a real comparison.

## It did not finish
The project's tests did not pass for a finished stage, even after one fix attempt, so the build stopped with its tests unverified. All work is kept and the build can be carried on.

## Stage by stage

### Stage 1 (did not complete)
#### What was built

**The stage did not complete.** The final test run ran out of time, so whether everything passes is unconfirmed. The work so far is saved and can be continued.

The first half of the plan is written:
- Each half of a job is now normally built once, with a second attempt only under certain conditions.
- Side-by-side building now depends on whether the AI services have room to work at once.
- A refused restart now explains what blocked each affected half.

Many targeted checks passed.

#### What was decided

- The second attempt defaults to happening only when blocked, to avoid doing work twice.
- Very small halves keep their single simple builder, because the new planning step does not fit them.
- Work from earlier sessions counts when choosing a reviewer, so authorship is not overlooked.
- Some existing tests were adjusted to fit the new behaviour or correct faulty test data.

#### What is uncertain

- The second half is not started. It includes getting build plans to say which files each half owns, complete practice runs and documentation.
- Some tests timed out or failed once under heavy load, then passed when rerun.
- Two interruptions occurred because an AI service could not be reached.
- Time savings, cost and defect targets remain unproven.

## Tests
- Stage 1: did not pass at 5832731138bd (timed_out (cannot tell)).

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
- **Scope and proof:** The audit document was missing, so only the first three fix steps in your request are covered. The speed, usage-cost and no-extra-missed-bugs targets stay unproven until someone runs a real comparison. The speed target assumes two independent pieces of about 5 to 10 minutes each, and isn't met if building is very short compared with review and coordination.
- **Fewer checks for speed:** A piece that finishes first time gets no second builder looking over it, unless you set it to always take two turns in the settings file. Later combined checks and tests are relied on to catch mistakes. A piece blocked once gets one more try, and stops if blocked again.
- **Who builds and when:** Only builders allowed in the pair get first turns. If pieces would have to wait in line, they aren't run side by side, even when resuming; saved work is kept.
- **Resuming old work:** Interrupted side-by-side work won't resume if its saved plan is missing or the builders have changed, and nothing in that stage starts. Older versions of the tool can't read the new saved plans.
- **Action needed from you:** Side-by-side building won't switch on until you re-run the approval check and install the new version.
- **Known risk:** Real runs can now hit other known, unfixed faults. The feature stays off by default, and you shouldn't turn it on until those are fixed.
- **Planning changes even when off:** The instructions for writing plans change even with side-by-side building off. Plans must say when work can't be split; a missing or faulty statement only causes a warning at building time.
- **Design choice:** The original plan was kept after an independent review, reusing the existing way of running work so its safety checks don't need proving a second time. The new behaviour will be written down in the project's record of changed defaults.

## How it was checked
- Research: 15 official documentation source(s), 0 academic paper(s) and 3 existing project(s) were consulted.
- A second, different AI checked the research against its sources.
- Every build stage was written by one AI and reviewed by a different one, and every change was recorded in git.

## What to look at
- This run was carried on from its saved spec: intake, research and spec were not repeated.
- The build was carried on at turn 1 of phase 1: phases 1 to 0 and 1 finished turn(s) of phase 1 were kept, and nothing was reset. 2 commit(s) since the turn first started are counted as its work: OSA's record of where each attempt stopped shows they are the turn's own. The unfinished turn reopened its earlier conversation.
- phase 1: Turn 2 (executor/claude-code) could not reach its provider (a network drop or a provider-side outage); waiting 30s, then running it again.
- phase 1: Turn 3 (executor/claude-code) could not reach its provider (a network drop or a provider-side outage); waiting 90s, then running it again.

## For engineers (technical detail)

_Everything above is written for non-engineers; this is the raw detail behind it._

- `Phase 1's own runDispatch() call did not complete successfully: Phase 1: the test command did not pass at 5832731138bd (timed_out, cannot tell). The run stopped as unverified; all work is kept and it can be carried on..`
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
- `tokens (estimated): 162243 total -- file_exploration 59%, research_input 0%, handoffs 18%, spec_prd 8%, tool_output 11%, model_output 5%`

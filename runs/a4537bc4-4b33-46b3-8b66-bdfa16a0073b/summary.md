# What OSA got done before it stopped

## In short
- OSA's plan for each build step will list only the pieces that will really be built, so none is left undone and then marked as failed.
- The option to build two independent pieces at the same time will be able to switch on in a real run; when it cannot, OSA says why and builds one after the other.
- Two older failing checks get fixed, the written guides get updated, and all recent work on this branch gets reviewed.
- You will know it works when the named checks pass using stand-in AI services; whether it is actually faster is measured later in a real comparison.

## It did not finish
The project's tests did not pass for a finished stage, even after one fix attempt, so the build stopped with its tests unverified. All work is kept and the build can be carried on.

## Stage by stage

### Stage 1 (did not complete)
#### What was built
- Build plans for small, one-piece steps now list just that one piece, so no unbuilt second piece should be left over.
- Added automated checks, including one showing two pieces being built at the same time, using stand-in AI services.
- Updated the written guides and the speed-comparison tool, and addressed older test problems.

#### What was decided
- When the system isn't told a step is small, it assumes two pieces, following the stated rule.
- Older review findings (numbered 4 to 14) were left unexamined and unfixed.
- An older design record still advising against the two-at-once option was kept, because a check requires that wording.
- The recent-change review looked for serious problems only against the main goal and safety limits; it found none.

#### What is uncertain
- **This stage did not complete.** The overall test command failed, and the failure was labelled as already existing. The work is saved and can be resumed.
- The complete set of tests was never run by the builders. One check timed out once, then passed in a later run.
- Someone must re-run the safety trial for building two pieces at once before real use.
- The speed tool's passing mark (120%) differs from your stated 115%. Please check which you want.
- A saved chat record may contain a password or access key, left unhidden. Please check it.
- Whether this is faster has not been measured.

## Tests
- Stage 1: did not pass at 49c56ddfe4ce (failed (pre-existing)).

## Choices made for you
- (you confirmed this risky one) The builder turn count follows the process level of the phase: a light phase has one builder turn and gets one part; a full phase has two builder turns, or two swarm parts, and gets Part A and Part B. Light runs still never build in parallel, as the current code decides.
- (you confirmed this risky one) The mechanical spec check becomes count-aware: a newly authored single-builder spec that still splits into Part A and Part B is rejected with the same handling a missing part gets today. This does not apply to `Files:` declarations, which only ever warn.
- (you confirmed this risky one) If the process level changes after a spec is written (a level chosen at approval, or a light phase resumed before full phases), the spec is not redone. The builder and reviewer prompts follow the turns actually run and assign every part in the spec, so a single builder gets both Part A and Part B. Two builders given a one-part spec are each assigned the whole phase.
- (you confirmed this risky one) 'The build may run parts in parallel' means build.parallel.enabled is true and the phase is not light. Later refusals, such as slot limits, a token cap or a closed gate, still apply at build time and fall back to two sequential builder turns for Part A and Part B.
- (you confirmed this risky one) Provider seat assignment and slot limits are not changed. The swarm engages only where the existing configuration lets both parts' first builder turns run at once.
- (you confirmed this risky one) Parallel parts stay off by default. Because the gate record is tied to the build stamp, a person must re-run the swarm gate on the new build before real use; this run does not run paid real-provider gates or comparisons.
- (you confirmed this risky one) Once the swarm can engage, real runs can reach the known unfixed faults among F4-F14, such as parts that cannot be resumed or leftover worktrees. These stay unfixed in this run.
- (you confirmed this risky one) Review findings in the diff from 87e35db that break this request's objective or safety constraints are fixed in this run; findings that belong to out-of-scope items are only reported.
- (you confirmed this risky one, from the spec) A light run's spec stage now rejects a Part A / Part B reply, so the golden's `light` scenario needs a one-part scripted reply. Its golden diff therefore also holds values derived from that fixture's spec text (such as spec hashes), which reads AC10 slightly more widely than "prompt length".
- (you confirmed this risky one, from the spec) The request says that "on two providers with one slot each, or the same provider without a pool, the parts build sequentially with a reason". At planning time `parallel-decision.ts` and its test let two different one-slot providers run in parallel. Behaviour is left unchanged; the docs quote the request's sentence, state the code's rule beside it, and the conflict is reported for a person to settle.
- (you confirmed this risky one, from the spec) A spec containing the line `Parts are not independent.` builds sequentially even if it also has `Files:` lines.
- (you confirmed this risky one, from the spec) A next-phase spec's part count follows the level of the phase it describes. It gets the new prompt wording but no new mechanical part check, because next-phase specs have none today.
- (you confirmed this risky one, from the spec) The whole-branch review from 87e35db is done by the Part B agent (which fixes qualifying findings) and again by the reviewer, who records it in the phase artifact and hand-over record.
- **Short one-person jobs must now be planned as a single piece (risky):** a two-part plan is rejected, as is a newly written one-builder plan containing either part heading. One saved comparison example changes more than just instruction length, a slightly looser reading of the agreed test.
- **Running parts side by side needs your decision (risky):** your request implies two different services limited to one job each should take turns, but the tool lets them run together. I left that as is, noted both rules in the guide and flagged the conflict.
- **When work is split (risky):** a plan stating the parts are not independent runs them one after another, even if it lists separate files for each. Plans for a following stage are sized to that stage and get the new wording, but no new automatic check of the split.
- **Extra review (risky):** all changes since an earlier set point are checked twice, first by one builder, who fixes problems that qualify, then by a reviewer, who records the result for handover.
- **Single-builder instructions:** the builder is given a one-person working rule instead of the two-person one, while the saved background notes stay unchanged.
- **Protecting private information:** if the tool that hides sensitive details cannot load, the closing lines of installation messages are withheld, so you may see less when troubleshooting.
- **Older settings still work:** if the new settings are missing, work is treated as two parts and plans need not list files for each.
- **Original design kept after independent review:** this avoids re-proving that interrupted work resumes reliably. The catch is that a plan's number of parts may not match a later change in effort level, though all parts should still be assigned to a builder.

## How it was checked
- Research: 21 official documentation source(s), 0 academic paper(s) and 0 existing project(s) were consulted.
- A second, different AI checked the research against its sources.
- Every build stage was written by one AI and reviewed by a different one, and every change was recorded in git.

## What to look at
- This run was carried on from its saved spec: intake, research and spec were not repeated.
- The build was carried on at turn 2 of phase 1: phases 1 to 0 and 1 finished turn(s) of phase 1 were kept, and nothing was reset. 2 commit(s) since the turn first started are counted as its work: OSA's record of where each attempt stopped shows they are the turn's own. The unfinished turn reopened its earlier conversation.
- phase 1: chat log: credential-shaped content detected in phase 1 turn 5 (executor/claude-code, prompt entry). The log was written verbatim -- nothing was redacted, masked, or altered.

## For engineers (technical detail)

_Everything above is written for non-engineers; this is the raw detail behind it._

- `Phase 1's own runDispatch() call did not complete successfully: Phase 1: the test command did not pass at 49c56ddfe4ce (failed, pre-existing). The run stopped as unverified; all work is kept and it can be carried on..`
- `decision: [risky] A light run's spec stage now rejects a Part A / Part B reply, so the golden's 'light' scenario needs a one-part scripted reply. Its golden diff therefore also holds values derived from that fixture's spec text (such as spec hashes), which reads AC10 slightly more widely than "prompt length".`
- `decision: [risky] The request says that "on two providers with one slot each, or the same provider without a pool, the parts build sequentially with a reason". At planning time 'parallel-decision.ts' and its test let two different one-slot providers run in parallel. Behaviour is left unchanged; the docs quote the request's sentence, state the code's rule beside it, and the conflict is reported for a person to settle.`
- `decision: [risky] A spec containing the line 'Parts are not independent.' builds sequentially even if it also has 'Files:' lines.`
- `decision: [risky] A next-phase spec's part count follows the level of the phase it describes. It gets the new prompt wording but no new mechanical part check, because next-phase specs have none today.`
- `decision: [risky] The whole-branch review from 87e35db is done by the Part B agent (which fixes qualifying findings) and again by the reviewer, who records it in the phase artifact and hand-over record.`
- `decision: [safe] A newly authored single-builder spec is rejected if it has either a '## Part A' or a '## Part B' heading.`
- `decision: [safe] For a sole builder, the context file's two-agent turn rule line is swapped for a one-builder line when the prompt is built. The stored context file is unchanged.`
- `decision: [safe] If the redaction module cannot be loaded lazily, the install step withholds its output tail.`
- `decision: [safe] New RunConfig and DriveConfig fields are optional, and their absence means two parts with no 'Files:' requirement.`
- `decision: [defaulted] The shared part-shape rule lives in a new module, 'src/dispatch/phase-shape.ts'.`
- `decision: Architecture: kept the original plan after an independent review -- Alternative 1 contradicts the locked PRD: spec prompts would never ask for Part A and Part B (AC2) or be told how many parts the build will run. It also adds a partitioner as a new path to a parallel build, so resume, ledger and continuity guarantees would need proving again. Alternative 2 adds saved run state, with compatibility and continuity risk, when the planned pure function plus prompts that follow the turns actually run already handles later level changes. The trade-off accepted is that a spec can have a diff`
- `tokens (estimated): 144849 total -- file_exploration 68%, research_input 0%, handoffs 11%, spec_prd 8%, tool_output 0%, model_output 12%`

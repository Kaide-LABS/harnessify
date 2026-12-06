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

**This stage did not complete.** The work is saved and can be resumed, but its changes are not verified.

- Build plans are now written to match the pieces that will really be built.
- New checks cover building two independent pieces at once, and falling back to one at a time with a stated reason.
- The written guides and the speed-comparison tooling were updated.

#### What was decided

- Small jobs get a single builder responsible for everything, so nothing is left unassigned.
- If a plan says its pieces depend on each other, they are built one after the other, for safety.
- One set of expected test results was re-recorded because the instructions to the AI deliberately changed.

#### What is uncertain

- The run stopped because the project's tests were already failing at the point recorded. The full set was not run during this work.
- One check timed out earlier but passed in a later run.
- The agents' review of recent work found no serious problems. It does not clearly cover everything, and some earlier audit findings were not examined.
- Someone must re-run the safety gate before using two-at-once building for real.
- The speed comparison tool allows 120% on its token (AI usage) measure; your request said 115%.
- Actual speed gains are unmeasured.

## Tests
- Stage 1: did not pass at 950afe0c2848 (failed (pre-existing)).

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
- **Small jobs aren't split in two (some risk):** a lightweight run now refuses a two-part plan, and one expected test example changes in slightly more than the request strictly allowed. A one-builder plan split into parts is also refused, and that builder is told it is working alone.
- **A disagreement for you to settle:** the request says that with two different AI services, each handling one task at a time, the parts should be built one after the other. The product currently lets them run side by side. This was left unchanged, and the documents will show both rules.
- **When work isn't done side by side:** if a plan says its parts depend on each other, they are built one at a time, even if it lists separate files for each.
- **Plans for later stages are checked less:** how many parts they have follows that stage's effort level, but nothing new automatically checks that they got it right.
- **Changing effort level midway:** an existing plan may then have a different number of parts than the new level suggests. All parts still get assigned to a builder; the original design was kept to avoid new risks when resuming work.
- **Extra review (some risk):** all changes since an agreed earlier point are reviewed twice. The first reviewer also fixes problems that qualify, and the second records the review.
- **Protecting secrets:** if the tool that hides sensitive information can't load during installation, the final lines of the install messages are withheld rather than shown unfiltered.
- **Older settings still work:** if the new settings are missing, work is planned as two parts, without requiring a list of files for each.

## How it was checked
- Research: 21 official documentation source(s), 0 academic paper(s) and 0 existing project(s) were consulted.
- A second, different AI checked the research against its sources.
- Every build stage was written by one AI and reviewed by a different one, and every change was recorded in git.

## What to look at
- This run was carried on from its saved spec: intake, research and spec were not repeated.
- A person accepted 2 commit(s) as the work of the cut-off turn 3 of phase 1, because OSA could not show they were its own (OSA has no record of an attempt of this turn (the run was recorded before OSA kept turn records)): 1ae03c8 Fix three stale tests after the part-shape and one-turn-per-part changes; SW5 token bar 115%; 950afe0 Deflake parts-limits.test: the fallback test's ledger poll, the token-cap slot race. They were accepted by naming HEAD 950afe0c28481a178933679c1030d9d8400a6908; the turn's record, checks and reviewer diff start at 49c56ddfe4ce16137647a66f119e98237f50f4a8.
- The build was carried on at turn 3 of phase 1: phases 1 to 0 and 2 finished turn(s) of phase 1 were kept, and nothing was reset. 4 commit(s) since the turn first started are counted as its work. The unfinished turn ran in a new session: the turn had not started.

## For engineers (technical detail)

_Everything above is written for non-engineers; this is the raw detail behind it._

- `Phase 1's own runDispatch() call did not complete successfully: Phase 1: the test command did not pass at 950afe0c2848 (failed, pre-existing). The run stopped as unverified; all work is kept and it can be carried on..`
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
- `tokens (estimated): 4079 total -- file_exploration 0%, research_input 0%, handoffs 62%, spec_prd 20%, tool_output 0%, model_output 18%`

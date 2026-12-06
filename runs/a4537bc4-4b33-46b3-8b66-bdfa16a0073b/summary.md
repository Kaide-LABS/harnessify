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
- The agents did not record what they built in this stage in plain terms.

#### What was decided
- 9 change(s) were saved to the project's history.

#### What is uncertain
- This stage did NOT finish.
- Phase 1: the test command did not pass at 5cecea38ab01 (timed_out, pre-existing). The run stopped as unverified; all work is kept and it can be carried on.
- Open question: The shape field on the spec stage, rewrite, merge and spec swarm inputs is optional and defaults to two parts without Files; the pipeline always passes it. Alternative not taken: a required field.
- Open question: The not-independent line also matches when written as a list item or with emphasis anywhere around it. Alternative not taken: only whitespace and wrapping emphasis.
- Open question: For a light phase the context file's commit rule line (which mentions an earlier agent) is swapped as well as the two-agent line. Alternative not taken: swap only TWO_AGENT_RULE_LINE.
- An open question was recorded (see "For engineers").
- Open question: A standalone run or drive config with process_level light and no next_phase fields asks the next spec for two parts, per the spec's rule that absence means two parts.
- Open question: With parallel parts enabled but refused at build time, phase RunConfigs now carry next_phase_files_required, so they differ from the parallel-off configs by that field.
- An open question was recorded (see "For engineers").
- An open question was recorded (see "For engineers").
- An open question was recorded (see "For engineers").
- Open question: Audit findings F4 to F14 were not examined or fixed.
- Open question: The existing parallel-pipeline test still has its 2 s start-time assertion; the new recorded-order assertions were added beside it.
- An open question was recorded (see "For engineers").

## Tests
- Stage 1: did not pass at 5cecea38ab01 (timed_out (pre-existing)).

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
- 11 technical decision(s) were made while writing the spec; they are listed under "For engineers" at the end.

## How it was checked
- Research: 21 official documentation source(s), 0 academic paper(s) and 0 existing project(s) were consulted.
- A second, different AI checked the research against its sources.
- Every build stage was written by one AI and reviewed by a different one, and every change was recorded in git.

## What to look at
- This run was carried on from its saved spec: intake, research and spec were not repeated.
- A person accepted 3 commit(s) as the work of the cut-off turn 3 of phase 1, because OSA could not show they were its own (OSA has no record of an attempt of this turn (the run was recorded before OSA kept turn records)): 1ae03c8 Fix three stale tests after the part-shape and one-turn-per-part changes; SW5 token bar 115%; 950afe0 Deflake parts-limits.test: the fallback test's ledger poll, the token-cap slot race; 5cecea3 Fix a slot race in the parts-limits abort test: either part may win the shared slot. They were accepted by naming HEAD 5cecea38ab01101a6d7d16526fd96a19d7fb9c07; the turn's record, checks and reviewer diff start at 49c56ddfe4ce16137647a66f119e98237f50f4a8.
- The build was carried on at turn 3 of phase 1: phases 1 to 0 and 2 finished turn(s) of phase 1 were kept, and nothing was reset. 7 commit(s) since the turn first started are counted as its work. The unfinished turn ran in a new session: the turn had not started.

## For engineers (technical detail)

_Everything above is written for non-engineers; this is the raw detail behind it._

- `Phase 1's own runDispatch() call did not complete successfully: Phase 1: the test command did not pass at 5cecea38ab01 (timed_out, pre-existing). The run stopped as unverified; all work is kept and it can be carried on..`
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
- `tokens (estimated): 3346 total -- file_exploration 0%, research_input 0%, handoffs 75%, spec_prd 25%, tool_output 0%, model_output 0%`

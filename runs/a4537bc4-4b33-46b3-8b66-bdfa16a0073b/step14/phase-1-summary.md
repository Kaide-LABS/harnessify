# Stage 1 (final)

## What was built
- The agents did not record what they built in this stage in plain terms.

## What was decided
- 9 change(s) were saved to the project's history.

## What is uncertain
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

Tests: did not pass at 5cecea38ab01 (timed_out (pre-existing)).

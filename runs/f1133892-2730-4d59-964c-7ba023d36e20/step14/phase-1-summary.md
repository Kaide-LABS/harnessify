# Stage 1 (final)

## What was built

**The stage did not complete.** The final test run ran out of time, so whether everything passes is unconfirmed. The work so far is saved and can be continued.

The first half of the plan is written:
- Each half of a job is now normally built once, with a second attempt only under certain conditions.
- Side-by-side building now depends on whether the AI services have room to work at once.
- A refused restart now explains what blocked each affected half.

Many targeted checks passed.

## What was decided

- The second attempt defaults to happening only when blocked, to avoid doing work twice.
- Very small halves keep their single simple builder, because the new planning step does not fit them.
- Work from earlier sessions counts when choosing a reviewer, so authorship is not overlooked.
- Some existing tests were adjusted to fit the new behaviour or correct faulty test data.

## What is uncertain

- The second half is not started. It includes getting build plans to say which files each half owns, complete practice runs and documentation.
- Some tests timed out or failed once under heavy load, then passed when rerun.
- Two interruptions occurred because an AI service could not be reached.
- Time savings, cost and defect targets remain unproven.

Tests: did not pass at 5832731138bd (timed_out (cannot tell)).

# Stage 4

## What was built

OSA can now check that every one of the project's goals is assigned to a stage of the plan. When OSA writes the plan, it runs this check. If any goals are missing, it tries once more and names the ones it missed. The plan-writing instructions now also ask for shorter plans. The related tests and safety checks passed.

## What was decided

- **One extra try** when goals are missing, to fix gaps without looping.
- **Recheck only when the plan changes,** to avoid wasted work.
- **OSA receives the full list of goals rather than just how many there are.** It needs the list to name what is missing.

## What is uncertain

**This stage did not finish. It stopped and reported that it was stuck.**

- **Not started:** about half the planned work, including:
  - a second check that runs at review time
  - a clear stop message when goals stay missing
  - recording how long plans are
  - a warning for older runs
  - two leftover fixes from earlier stages
  - the written guides
- **Windows fix unconfirmed:** a fix for running tests on Windows failed once and passed later. Its Windows-specific cases were never confirmed. You need to decide whether to keep it.
- **Not run:** the full test suite.
- **Needs your call:** two small points where the work differs from the original plan.

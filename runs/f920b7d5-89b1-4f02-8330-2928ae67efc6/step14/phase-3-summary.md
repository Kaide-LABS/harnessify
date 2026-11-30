# Stage 3

## What was built

This stage was only partly built. OSA can now run the full set of tests once for each version of the code before the reviewer looks at the work. If that version has already passed, OSA reuses the earlier result instead of running the tests again. When tests fail, the agent gets one chance to fix them. If they still fail, the run stops with a clear "tests did not pass" result, and the reviewer is not called. The reviewer is also told the test result. The new checks for this work pass.

## What was decided

- **One fix attempt per stage:** keeps runs from dragging on.
- **Reuse a pass when the code hasn't changed:** saves time.
- **Changes to run records alone count as "no change":** they don't affect the software.
- **One check was skipped:** the project's safety rules made it impossible to write.

## What is uncertain

- **This stage did not finish.** The agent stopped and reported it was blocked.
- **The second half was not started:** connecting this to real builds, telling agents to run only the tests related to their changes, and updating the guides. My reading is that real builds don't use this yet.
- Two planned tests are missing, and the full set of tests was never run.
- **Needs a decision from you:** after a paused run restarts, OSA may allow one extra fix attempt.
- One warning OSA creates isn't shown to anyone yet.

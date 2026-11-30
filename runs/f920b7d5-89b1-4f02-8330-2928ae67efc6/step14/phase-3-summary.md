# Stage 3

## What was built
This stage is **not finished**. It stopped partway, and the second attempt reported that it was blocked.

About half of the first part was built and saved. When an agent finishes its work, OSA now runs the full set of tests once before a reviewer looks at it, and it doesn't rerun them if the code hasn't changed. The reviewer is told the result. If the tests fail, the agent gets one chance to fix the problem. If it still fails, the run stops with a clear "tests did not pass" result. The new checks written for this work pass, and the basic quality checks are clean.

## What was decided
- Only one fix attempt is allowed per stage, so failures can't loop forever.
- Each version of the code gets one test run, which avoids repeating work.
- Work is kept when tests fail, so nothing is lost.

## What is uncertain
- Several planned checks are missing, including what happens on a timeout, a cancel or a missing program.
- The second part hasn't been started. That part connects this feature to the main build process, updates the instructions so agents only test what they changed, and adds the documentation.
- The full set of tests was never run.
- If an interrupted stage is resumed, the system may forget whether a retry was already used. This needs a decision.

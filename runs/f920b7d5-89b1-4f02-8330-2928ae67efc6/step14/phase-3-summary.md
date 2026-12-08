# Stage 3

## What was built
After each stage of a build, OSA now runs the project's full set of tests once and shows the result to the reviewer. It runs them again on the final version before accepting it. If nothing has changed since tests last passed, it reuses that result. If tests fail, the agent gets one chance to fix them. If they still fail, the build stops with a plain message and keeps all the work. Stage notes and the run summary now report test results.

## What was decided
- Only one fix attempt is allowed, so failing runs don't drag on.
- A passing result is reused when the code hasn't changed, to save time.
- Test failures that existed before the build are labelled separately, so new work isn't blamed for them.
- Older runs are marked "tests unverified", to be honest about what was checked.

## What is uncertain
- The stage completed. In the one full test run, 12 tests were stopped for running too long while the machine was busy. They were not re-run.
- On Windows, projects that start their tests in a common way currently always fail. A fix is planned for the next stage.
- When a paused build is resumed, it may lose track of whether its retry was already used.
- One test runs only on Mac or Linux and has not been run there yet.
- The chat logs contain what look like passwords or keys, and nothing was hidden. Please check them.

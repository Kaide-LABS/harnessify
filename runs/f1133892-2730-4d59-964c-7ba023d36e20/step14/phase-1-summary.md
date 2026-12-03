# Stage 1 (final)

## What was built

**This stage did not complete.** It stopped partway, and the record points to the AI service being unreachable (a network drop or provider outage).

Before that, the first of two portions was finished and saved. In side-by-side mode, each half is now normally built once instead of twice. The system also has a new way of judging whether two builders can really work at the same time.

## What was decided

- A second building pass happens by default only when work is blocked, to avoid repeating effort.
- Very small "light" pieces keep their single builder, because the new plan format doesn't apply to them.
- The reviewer now also checks records of earlier attempts, so earlier builders are still counted.
- Some older tests keep the two-pass setting, to avoid rewriting each one.

## What is uncertain

- The second portion remains: getting build plans to say which half owns what (needed for the mode to switch on), full practice runs, the time-saved estimate and written guidance.
- Five tests fail both with and without this change; they were left alone.
- Some tests failed or timed out under heavy load but passed when rerun separately. One related set of practice tests was not run.
- Three of the project's success checks are unverified.
- Real speed, cost and defect targets remain unproven.

Tests: unverified (the stage stopped before OSA could run the tests).

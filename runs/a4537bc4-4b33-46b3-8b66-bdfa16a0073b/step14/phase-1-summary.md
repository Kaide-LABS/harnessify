# Stage 1 (final)

## What was built

**This stage did not complete.** The work is saved and can be resumed, but its changes are not verified.

- Build plans are now written to match the pieces that will really be built.
- New checks cover building two independent pieces at once, and falling back to one at a time with a stated reason.
- The written guides and the speed-comparison tooling were updated.

## What was decided

- Small jobs get a single builder responsible for everything, so nothing is left unassigned.
- If a plan says its pieces depend on each other, they are built one after the other, for safety.
- One set of expected test results was re-recorded because the instructions to the AI deliberately changed.

## What is uncertain

- The run stopped because the project's tests were already failing at the point recorded. The full set was not run during this work.
- One check timed out earlier but passed in a later run.
- The agents' review of recent work found no serious problems. It does not clearly cover everything, and some earlier audit findings were not examined.
- Someone must re-run the safety gate before using two-at-once building for real.
- The speed comparison tool allows 120% on its token (AI usage) measure; your request said 115%.
- Actual speed gains are unmeasured.

Tests: did not pass at 950afe0c2848 (failed (pre-existing)).

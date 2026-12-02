# Stage 2 (final)

## What was built
This stage did not finish. The final automatic check of the whole project failed, and the records don't show why. All the work is saved, and the run can be picked up again.

Several things were added in this stage. You can now resume a paused run or cancel one that is running. You can ask for a desktop pop-up when a run ends, either each time or as a standing setting. At the start of a run, the summary now also lists which role each assistant plays. The user guide was updated to match.

## What was decided
- Stopping a run uses the project's own safe way of starting and stopping programs. The method named in the plan would have broken the project's safety rules.
- A notification setting that isn't a clear yes or no counts as "off", so nothing pops up unexpectedly.
- Resume only works for runs that were planned through the AI assistant route. That was the scope that was asked for.

## What is uncertain
- The full test check failed, and the cause is unknown.
- No test covers the pop-up for runs started directly. Only pop-ups for runs you are following live are tested.
- A few smaller gaps remain in the tests.
- You need to decide whether to keep some test edits made in the previous stage.
- You need to decide whether resuming runs started from the plain terminal should be added.

I assumed "you" means the person who asked for this project.

Tests: did not pass at 480d6c324aa7 (failed (cannot tell)).

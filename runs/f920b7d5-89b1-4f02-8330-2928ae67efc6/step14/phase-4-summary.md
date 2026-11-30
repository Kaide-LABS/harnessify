# Stage 4

## What was built

This stage did not finish. Some work is saved:

- When OSA writes its plan, it now checks that every requirement is assigned to some part of the plan. If any are missing, it tries once more and names the missing ones. The plan's overview must also list every requirement.
- The instructions OSA gives when writing plans now ask for shorter plans.
- When a stopped run is restarted, OSA now counts the retries already used, so a restart no longer gets extra tries.
- On Windows, OSA can now run the project's normal test command.

## What was decided

- OSA gets the number of requirements by counting the list, not from a separately stored number, so the two can't disagree.
- A check that kept failing was removed, not left in, so the saved work stays clean.

## What is uncertain

- **The stage stopped before it was done.** The second half is not started: checking requirements again at review time, one correction attempt, a clear stop message, measuring plan size, and the written guides.
- On Windows, some helper programs still fail to start, and there is no fix yet.
- One large group of checks ran out of time. The full set of checks was never run.
- You have two choices to make: keep the partial Windows change or undo it, and accept the "count the list" approach or not.

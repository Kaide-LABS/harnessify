# Stage 7 (final)

## What was built
This stage finished the project's last round of fixes and checks.
- If someone turns on the option to build parts at the same time, OSA now says plainly, when they approve, that it will still build one part at a time.
- When a small task runs into a risky area and stops, the message now tells you exactly how to restart it with the full process.
- OSA now warns about two more situations when a task is switched to the lighter process.
- Cleanup after a build is more careful, and it never deletes files when setup fails.
- New tests confirm that older saved or interrupted builds still pick up where they left off.
- Every automatic check passed, and a final completion record was written.

## What was decided
- Building parts at the same time stays off and unused, because there was not enough evidence that it is safe.
- A task that goes over the size limit still uses the lighter process, with a warning, so work isn't blocked.

## What is uncertain
- The stage is complete.
- No speed improvement has been measured with real use yet. Don't claim the builds are faster until that is done.
- One cleanup test could not run on this computer, and one unusual failure case has no test.
- A warning may repeat every time a stopped build is restarted.
- The conversation logs may contain passwords or keys, saved without hiding them. Please have them checked.

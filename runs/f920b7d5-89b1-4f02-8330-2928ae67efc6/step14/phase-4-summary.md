# Stage 4

## What was built
The stage was completed. OSA now checks that every requirement in a project plan is assigned to a stage of the build. It checks once when the plan is first written and again before each later stage starts. If a requirement is missing, OSA gets one chance to fix the plan. If it's still missing after that, the build stops and explains why. OSA also records how long each stage's instructions are, so you can see whether they are getting shorter. Running tests on Windows now works reliably, and the guides were updated.

## What was decided
- **Only one chance to fix a plan:** this stops the build from going round in circles.
- **Retries count across restarts:** a build that is stopped and started again does not get extra tries.
- **The Windows fix was kept narrow:** this avoids touching how other tools are started.

## What is uncertain
- **Possible secret in a log:** something that looks like a password or key was saved word for word in a conversation log. Please check it. I assumed it may be real.
- **Final check incomplete:** the builder ran all the tests in three groups and they passed, but the reviewer did not rerun them all.
- **Small gaps:** a few tests and one guide entry are missing. They are scheduled for the next stage.
- **This project doesn't use the new check:** it started before the check existed.

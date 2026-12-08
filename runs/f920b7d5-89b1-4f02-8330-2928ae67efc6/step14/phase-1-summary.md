# Stage 1

## What was built

OSA now keeps a timing record for every build. It notes how long each step takes, which helpers did the work, and basic facts about the computer. Agents can now also send their own short report of the tests they ran. Those reports are stored separately from OSA's own results. New guides explain how to read the numbers. All checks passed, with no failures across more than 1,600 tests.

## What was decided

- If saving the numbers fails, the build carries on with a warning, so measuring never breaks a build.
- Saving is capped at five seconds, so a stuck save can't hold up a build.
- Agents' reports are kept apart from OSA's results because they are unchecked.
- The numbers are only recorded and don't change how OSA behaves, so they stay neutral.

## What is uncertain

- This stage finished, but some planned safeguards are missing. Builds don't yet record which version of the code they started from. A save that runs out of time gives no warning. Several edge cases have no tests.
- One of the measures for spotting problems after a build hasn't been defined yet.
- A warning raised at the very end of a build may not show up in the final report.
- **Needs your attention:** the reviewer's chat log may contain a password or key. It was saved unedited. Please check it and remove anything sensitive.

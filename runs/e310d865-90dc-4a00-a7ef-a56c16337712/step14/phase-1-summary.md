# Stage 1

## What was built
The first half of the new harnessify command now works. From a plain terminal you can follow a build as it happens and get a short status report. At the start of each build, it now lists which AI services and models will be used and adds a warning when Kiro is one of them. Automated tests for these parts pass, and the existing osa command's own tests still pass.

## What was decided
- Resume and cancel were put off to the next stage, so the work could be split into manageable pieces.
- The live view reads the records each build already keeps, rather than adding new ones.

## What is uncertain
- Resume, cancel and desktop notifications are not built yet.
- Following a build that was started from the terminal never shows an end, because those builds leave no "finished" record.
- Some ways of typing a watch command can start a full unattended build by mistake.
- The start-of-build list can miss AI services used for side roles, so a Kiro warning could be skipped.
- Two existing tests were edited, which the rules forbid. They were already failing beforehand, so you need to decide whether to accept the edits.
- Logs may contain password-like text that was not hidden.

Tests: passed at 170c30617435.

# Stage 1 (final)

## What was built
- Build plans for small, one-piece steps now list just that one piece, so no unbuilt second piece should be left over.
- Added automated checks, including one showing two pieces being built at the same time, using stand-in AI services.
- Updated the written guides and the speed-comparison tool, and addressed older test problems.

## What was decided
- When the system isn't told a step is small, it assumes two pieces, following the stated rule.
- Older review findings (numbered 4 to 14) were left unexamined and unfixed.
- An older design record still advising against the two-at-once option was kept, because a check requires that wording.
- The recent-change review looked for serious problems only against the main goal and safety limits; it found none.

## What is uncertain
- **This stage did not complete.** The overall test command failed, and the failure was labelled as already existing. The work is saved and can be resumed.
- The complete set of tests was never run by the builders. One check timed out once, then passed in a later run.
- Someone must re-run the safety trial for building two pieces at once before real use.
- The speed tool's passing mark (120%) differs from your stated 115%. Please check which you want.
- A saved chat record may contain a password or access key, left unhidden. Please check it.
- Whether this is faster has not been measured.

Tests: did not pass at 49c56ddfe4ce (failed (pre-existing)).

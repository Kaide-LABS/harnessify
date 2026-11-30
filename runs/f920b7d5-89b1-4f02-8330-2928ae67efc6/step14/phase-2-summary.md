# Stage 2

## What was built
OSA now works out how to run a project's automated checks. It shows that method on the approval screen and uses it only after you approve. Before any changes are made, it runs every check once to record a starting point and saves the results on your computer. It warns you if the way the checks run changes partway through, and it stops check runs that take too long. This stage finished, and its own checks passed: 1,674 passed, none failed and 16 were skipped.

## What was decided
- **Time limit:** each check run stops after 30 minutes by default, which covers most projects.
- **Unclear setups:** when a project's setup is unclear, OSA doesn't guess, so it never runs the wrong thing.
- **Windows:** OSA first confirms the program exists, because Windows reports missing programs in a misleading way.

## What is uncertain
- OSA's working files show up as new files in your project, and saved check logs could be stored in the project's history by accident. **You need to decide** whether to hide them.
- **You need to decide** whether OSA's project notes should keep being saved into the project's history.
- A few planned warnings and tests are still missing. They have been moved to the next stage.
- Nobody has decided what OSA should do if saving the approved method fails.
- Something that looks like a password or access key was saved unchanged in a review log. Please check it.

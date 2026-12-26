# The list of names, after the second review

Branch `feat/adapt`, final code commit `c274474`; `main` (`9035a99`) is merged in without conflict. Made-up data only, no real AI model.

**Before:** a name with a bullet or number in front, in quotes, with a comma behind, several in a line, with the other apostrophe or an unseen sign was not hidden, though the number looked right.
**After:** all are hidden, the line as written and each name in it. `on`, `read` and `status` show the first five names as understood, only in your own terminal (not in a pipe, a file or Claude Code). 5,000 names stay quick. Empty lines no longer slow `sizes`; `forget project` no longer says the record stays.

**Tests:** the new tests of hiding and showing fail on the old code (the PowerShell ones were not run on it). Types clean. Full suite here in two parts: 541 and 726 tests, one red in each: a wrong line in my new test (fixed; that file then 51 pass) and a 10-second speed test under load (passed alone). Online: 36 jobs green, with the list in Windows PowerShell 5.1 and 7. `scout` and `check-skills` on macOS did **not run**: GitHub gave no machine.

**Known limits:** `Winter, Zoë` without quotes hides `Winter` and `Zoë` singly, so also the word "winter", but not `Zoë Winter`. Behind a comma, `Inc.`, `GmbH`, `Dr` and the like are no name of their own. A name another program wrote as `?` is not noticed.

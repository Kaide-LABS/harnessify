# Review of better choosing: merge it, with the repair made here

**Better for ordinary use, with this repair.** As it was delivered (`b7100a8`) it was no clear gain, and worse for how-it-works questions. The reason was not the model: hfy's own check threw away right picks.

| set 3, all 40 questions, places / precision, % | old search | as delivered | **repaired** |
|---|---:|---:|---:|
| all 40 | 66.4 / 53.9 | 65.9 / 62.7 | **74.5 / 65.3** |
| 30 plain | 55.4 / 46.0 | 54.8 / 55.9 | **66.3 / 59.8** |
| how-it-works (6) | 92.9 / 67.4 | 57.1 / 64.4 | **85.7 / 67.4** |
| cross-file (22) | 48.4 / 43.9 | 53.9 / 55.1 | **62.5 / 58.9** |
| of the listed places, picked | 84 | 78 | **94** |

The last column is the **same stored answers of the model**, sent again through the real code without a paid call. Before the repair this replay gave all 120 stored answers exactly. Repaired against old, 95% of draws: places 0 to +17 points, precision +3 to +19. With the same repair the old search gets 68.2 / 53.7. Answers are 7% longer (661 tokens, before 619); price and time of a question do not change.

**Limits:** the fault was found on set 3 and measured on it, by the questions of the author of the change. The rule was not tuned (one version tried), but a new set by another author has to confirm the size of the gain. How-it-works is still one place of 14 below the old search in each round; navidrome (59 against 64) and directus (76 against 82) are below it too.

## Blockers, both repaired in `347a510`, each with a test that fails without it

1. **Right picks were thrown away.** The model is now told to pick whole functions. A function is often shown in two pieces with a blank line between them, and a pick over both was refused as a whole, without a word. Old search: 8 of 482 picks in three stored rounds; new: **25 of 224, in 23 of 60 questions**. Now a pick counts if its first and last line were shown, in the file it names, and its anchor stands there. Lines between two pieces that were not shown can come with it (at most 120 lines in all, as before).
2. **An answer of a megabyte in very many parts stopped hfy for 18 seconds.** Only a broken or hostile program does that. Now read at once.

What the model is told and what the list holds are unchanged: every prompt in the replay held the same list as in the paid run.

## What I tried

- **Figures:** scored again, the same to the last digit. Rules pushed 21:30:50, answers 21:33:12, code 21:25:15 and unchanged since, questions 21:29:37. Old and new had the same runner, budget and projects; the old had one round, the new two. Fair, except that one author wrote both change and questions, as the report says.
- **Keys:** the validator passes; 12 plain and direct questions read against the code of all six projects: all right.
- **Made to fit?** No project or question in the code. The instruction asks for "the number or default", as many questions of set 3 do; sensible in general.
- **175 made-up questions with odd, wrong and hostile picks** on three projects, one with Windows line ends: every line live, none twice, none outside a file, none from an ignored file, never over the budget; asked again, the same answer came from the store without a call.
- Empty, broken or nested answers and a failing model: the plain search answers. The old form of an answer still works. Answers stored by the old version: one new call, then kept.
- **directus (4,848 files):** plain code 269 ms, before 274; prompt 62 to 67 KB, before 65.
- **Orders in a project's text:** each line has its number, so none can look like the end of the data; the words of the model are never printed. No weaker than before.

## Tests

Full suite on `347a510`, four parts side by side: 1,621 tests, 1,556 passed, 65 skipped (other systems, or Claude Code itself; those run online). Three of them were red at first only because I had put a made-up API key into the environment; without it they pass.
Type check clean. **Online** on `347a510`: 40 of 41 jobs green, among them all of Linux and Windows and the search on macOS; `layer` on macOS: got no machine (20 minutes waited). No paid call was made and `labels/v1` was not opened.

## Fix later

- `FIND_CHOOSE.md` blames the model for the lost places. That is wrong, see blocker 1; its figures are right for `b7100a8`.
- The instruction says that all below the line is data, but its last sentence stands below it too.
- Three added lines can show a password that stands beside a pick in the same file. Picked lines were always shown as they are; this happens a little more often now.
- A pick that ends one line behind what was shown is still refused as a whole. Refused picks are counted nowhere; a number in `--verbose` would have shown this fault.

**To merge: `347a51027de55e31d25350662957a94123e9ef79`** on `review/find-choose`; what follows it is only this page. Main is still `ae8f82a`, which is in it.

MERGE VERDICT: YES

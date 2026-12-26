# Review of the second look: do not merge it; main is better as it is now

**The repair that is already on main brings more than the second look, and costs no extra call.** On the questions of another author main now finds 70.9% of the places at 63.4% precision. The second look, tested without that repair, had 68.0 / 55.6.

## The replay: the stored first answers through the real code, no paid call

The old code gave all 160 stored answers again exactly, with the same lists. The repair changes no prompt, so it can be replayed in full.

| set 4, places / precision, % | main before all this `ae8f82a` | find-choose as tested | **with the repair = main now** |
|---|---:|---:|---:|
| rounds | 1 | 3 | 3 |
| **all 40** (125 places) | 62.4 / 53.1 | 63.7 / 62.3 | **70.9 / 63.4** |
| 30 plain | 53.7 / 46.0 | 55.4 / 55.6 | **63.9 / 57.2** |
| – 12 how-it-works | 75.9 / 50.8 | 71.3 / 60.9 | **83.9 / 61.2** |
| – 17 cross-file | 43.5 / 42.8 | 48.4 / 51.7 | **55.4 / 54.4** |
| – 13, projects no model knows | 65.0 / 42.3 | 69.2 / 53.9 | **73.3 / 53.9** |
| tokens of an answer, all / plain | 679 / 785 | 593 / 672 | 689 / 785 |

- **Chance (95% of 5,000 draws):** main now: places 61 to 80, precision 54 to 73. Against `ae8f82a`: places +3.4 to +14.3, precision +3.6 to +16.3. Against find-choose as tested: +3.4 to +11.7, −1.3 to +4.2. Unknown projects against `ae8f82a`: places −1.8 to +19.5, not certain.
- Rounds: 67.2 / 63.4 (the stored find-choose round), 75.2 / 65.0 and 70.4 / 61.8 (first answers of the second look: same code, same prompts). **The repair is confirmed;** it changed 35 of 93 answers.

## Is the second look worth it with the repair? No

- **The second prompt stays the same byte for byte in 37 of 62 answers.** There it finds 81 instead of 77 of 106 places (0 to +9 points; all four in two questions of one project), and precision falls from 57.1 to 50.5% (−3 to −10).
- **In the other 25** main now misses 35 places; a second look would show at most 7 of them. Whether it would pick them nobody can tell. So of all 250 places it brings **1.6 points for certain, 4.4 at the very most**.
- **Price:** 144 more tokens in each of the 37 answers, 21 of them useful; 18 of the 21 answers that grew brought no new place. That is **1,330 extra tokens for the leading model per place gained**, more than a whole further answer (about 800). Also 0.6 seconds, and 0.14 cent on top of 0.63.
- **For ordinary use a little worse than main as it is now.** It could pay only if a missing place costs the leading model clearly more than one further question; that was not measured. I built no switch: code that nobody turns on is only a burden.
- Of 64 places that main still misses in these answers, 46 were not on the first list. That list is the place to work on.

## Blockers

1. **Not worth its price.** This decides the verdict.
2. **Added lines could push a first pick out of the answer:** joined to a long pick, the range no longer fitted the budget. The documents say that none is taken away. It happened in none of the 80 stored answers. Repaired in `5bf5647`, with a test that fails without it.

## What I tried

- **Figures:** scored again, the same to the last digit. Code 22:11:13, questions 22:13:37, rules 22:13:39 (commit times), code unchanged since. Same runner and budget for all, but two rounds of the new code against one of the old. Fair, but all without the repair.
- **Keys:** the validator passes; 12 plain questions of all eight projects read against the code, of long ranges only the beginning and end: no fault.
- **373 made-up second looks,** also with Windows line ends: empty, broken, 3 MB, 100,000 parts, invented lines and paths, ignored files, a file changed between the looks. Every line live, none twice, never over the budget, nothing ignored; the store gave the same answers again.
- **A program that hangs, dies or writes 8 MB:** the first picks stand, after 4.1 seconds; with only 2.5 seconds left, after 2.5.
- **Documents:** `SECOND_LOOK.md` is right for what it tested; its advice to merge is overtaken by the repair.

## Tests

1,628 tests in four parts side by side: 1,564 passed, 64 skipped (other systems, or Claude Code itself). 14 of the passed were red at first: 13 with my own folder for temporary files, one time limit under load; in the usual folder, file by file, they pass. Type check clean. Online tests not waited for, as the verdict is NO. No paid call; `labels/v1` not opened.

## Fix later, only if it is taken up again

- If the second look fails once, the answer is kept without it until the code changes.
- A program of your own that starts slowly loses 4 seconds and one call at each question.
- On the command line its time comes on top of the 45 seconds for the first two questions.

**To merge: nothing;** main stays at `9db57cf`. The second look, joined with main and repaired, is kept in `5bf5647` on `review/second-look`.

MAIN NOW ON SET 4: 70.9% places, 63.4% precision
MERGE VERDICT: NO

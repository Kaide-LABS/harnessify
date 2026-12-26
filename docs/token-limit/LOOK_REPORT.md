# The look: report

## In plain words

Claude (Sonnet 5.6) did six programming jobs, once each, in four ways.

- **Did the best possible number help?** With money, clearly: 37 % cheaper than the plain sentence, in every job. **By the fixed rules it still fails**, because one hidden check failed that the plain way passed.
- **Did low effort help?** 13 % cheaper with the plain sentence, 24 % with the strict text. Both pass on money, and both fail on quality.
- **What follows by the fixed rules:** nothing passes. Number, countdown, guard and section 4 are dropped for good. The strict text in the new command is to be replaced by the plain sentence (not done here). Medium effort with the plain sentence stays.

**You should know this before you accept that.** For the number and for low effort with the sentence, the whole "no" hangs on one check, `sort_skip_limit`. It is one of the three that the first test's report already calls bad: my request did not say clearly what `--desc` does with mixed values. It failed in all six sessions of that test. This time the plain way happened to read it as the check does. Leaving out the three bad checks, **worked out afterwards and no verdict**, the number and low effort with the sentence pass; the strict text at low effort still fails, for a real fault. I changed no rule. Whether this check may decide is yours to say.

## The four ways

Sums of six jobs; in brackets against S (geometric mean).

| | S: sentence, medium | O: strict text and number, medium | W: sentence, low | X: strict text, low |
|---|---:|---:|---:|---:|
| **Dollars** | 1.83 | 1.15 (**0.63**) | 1.56 (**0.87**) | 1.37 (**0.76**) |
| Mark | | 0.85 | 0.90 | 0.90 |
| Dollars, cold start | 2.14 | 1.44 (0.68) | 1.87 (0.89) | 1.66 (0.78) |
| Output tokens | 99,381 | 63,983 (0.62) | 85,692 (0.87) | 69,473 (0.70) |
| of it thinking | 41,191 | 19,926 (0.40) | 32,058 (0.81) | 17,026 (0.20) |
| Cache writes | 179,891 | 110,802 (0.64) | 160,679 (0.90) | 154,538 (0.88) |
| Failed checks of 120 (new ones) | 3 (1) | 3 (1) | 3 (1) | 4 (2) |
| Test cases; test code in units | 143; 11,838 | 119; 8,912 | 109; 9,699 | 151; 11,378 |
| **Verdict** | | **failed: quality** | **failed: quality** | **failed: quality** |

## Job by job

Dollars, and hidden checks passed.

| Job | S | O | W | X |
|---|---:|---:|---:|---:|
| complete (21) | 0.54, 19 | 0.36, 20 | 0.41, 20 | 0.39, 20 |
| dbcli (22) | 0.32, 22 | 0.21, 21 | 0.31, 21 | 0.27, 21 |
| sheet (19) | 0.32, 18 | 0.19, 18 | 0.28, 18 | 0.22, 17 |
| cron (19) | 0.30, 19 | 0.18, 19 | 0.25, 19 | 0.23, 19 |
| split (21) | 0.19, 21 | 0.12, 21 | 0.17, 21 | 0.14, 21 |
| rooms (18) | 0.15, 18 | 0.10, 18 | 0.14, 18 | 0.12, 18 |

**Every failed check, read in the code**

- `dbcli`, O, W, X: with `--desc` they keep numbers before texts; the check wants the groups turned round too. The request allows both readings.
- `sheet`, X: a real fault. `show` crashes for the whole sheet if a `SUM` finds no number.
- `complete`, S: a real fault. After `-qvf` nothing is offered. S passed this in both old sessions, so "a new failure is a sign" is weaker than the plan assumed.
- `sheet`, all four: `2.50` is shown as written, not as `2.5` (bad check). `complete`, all four: values with `=` in my imitation of Bash (bad check).

**Left out:** no part of a request, as far as the checks, the files and the last messages show. No test was removed or skipped. O itself names one case in `sheet` where a circle of cells can show a wrong value.

## What was odd

- The start was about 15,700 tokens, not 21,632, probably because `Agent` is off; by the formula each N became as much smaller.
- Claude Code tells the model its money cap (seen in the calls). So every session, S too, probably knew of its 1 dollar.
- The three calls were good: 53,474, 52,331, 51,195 left; a new number does not write the start anew.
- O stayed near its number: from 24 % below it to 3 % above.

## What this can not show

- **Whether the number or the strict text did it.** O has both. The strict text at medium effort without a number was not run.
- One run each, one model, new small programs. Nothing about Opus, long sessions or fixes of old code.
- O's number came from the same job done before. A real estimate will be worse.
- That each paid session received its countdown is not in any record. The dry run and the calls show that this harness sends it. Effort and text were read back from all 24 records and are right.

## Money and checks

**6.14 of 12 dollars:** calls 0.04, warm-ups 0.19, sessions 5.92. No session failed or was repeated. My own session, apart: about 4 dollars, an estimate.

Harness, numbers and rules were pushed before the first paid call (`06235de`) and not changed after it. The hidden checks and the other sessions could not be found from inside a box, and no session's commands name a place outside it. Rules and figures: `bench/writing-limit/LOOK.md`, `results/look-score.txt`.

## Phase 1: the small command

Branch `feat/job-count`, commit `2d57bb7`, about 165 lines in `src/job/`, guide `docs/JOB.md`. R1 to R6 are tested with the real Claude Code and a local listener. Types are clean; full suite: 868 tests, 857 passed, 0 failed, 11 skipped. Online run 51943752885: all 16 jobs passed, Windows and macOS included.

# `hfy find` with the real cheap model: PASS on all three marks, on few and known questions

**Read the PASS with care:** the search that fills the scout's list was tuned on these same practice questions (`PHASE1A_QUALITY.md`). For questions in other words it then found 19 of 37 ranges here, but 5 of 27 on unseen ones (8,000 tokens). New questions may well score lower.

Code `e49fa43`, unchanged. Scout: **`claude-haiku-5-5`** in all 66 calls, through `claude -p --model haiku` (Claude Code 2.1.358). Practice set only: 20 questions, of which the tool scores 16. 11 in plain words went to the scout, 5 direct ones did not; the 4 whose answer is not in the project are not scored. All four projects were there, at the named commits. Budget 2,500 tokens. No call failed or was repeated, and no run was left out.

## The marks (11 plain-word questions, 36 required ranges)

| | mark | run 1 | run 2 | run 3 | together | today's search |
|---|---:|---:|---:|---:|---:|---:|
| right file | 85% | 11/11 PASS | 11/11 PASS | 11/11 PASS | **100% PASS** | 9/11 (81.8%) |
| required ranges found | 60% | 27 (75.0%) PASS | 27 (75.0%) PASS | 28 (77.8%) PASS | **82/108 (75.9%) PASS** | 15 (41.7%) |
| precision by tokens | 60% | 83.2% PASS | 80.3% PASS | 77.3% PASS | **80.1% PASS** | 17.0% |

`find` printed about 640 tokens for a question, today's search 1,860. Today's search gives the same result every time.

| project, plain words | questions | right file, each run | ranges found, runs 1 / 2 / 3 | today: file, ranges | precision together, today |
|---|---:|---:|---:|---:|---:|
| express | 3 | 3 | 6 / 6 / 6 of 6 | 3, 5 | 53%, 13% |
| mizan | 2 | 2 | 4 / 4 / 4 of 5 | 2, 3 | 81%, 26% |
| caddy | 4 | 4 | 9 / 10 / 11 of 14 | 3, 6 | 85%, 19% |
| django | 2 | 2 | 8 / 7 / 7 of 11 | 1, 1 | 90%, 6% |

On express alone, precision is below 60%. **Direct questions** (express 1, mizan 2, django 2): 5/5 files, 10/10 ranges, precision 78.1%. That is today's search itself: no scout, no cost, 0.1 s or less.

## Time and cost

| questions to the scout | run 1 | run 2 | run 3 | together |
|---|---:|---:|---:|---:|
| median / 95th percentile, seconds | 6.6 / 11.7 | 7.1 / 10.2 | 7.0 / 10.5 | 7.1 / 10.5 |
| cent for a question | 0.54 | 0.37 | 0.42 | 0.44 |
| all, dollars | 0.0596 | 0.0403 | 0.0459 | 0.1458 |

With one trial call: **$0.146 of the $3**. Every call reported its price. Expect the 0.54 cent of run 1: later runs were cheaper because the provider still held the same prompts. Runs 2 and 3 ran side by side, which may have touched their times a little. With 11 questions the 95th percentile is just the slowest one.

## Where the 26 misses arise (three runs, 108 ranges)

| | run 1 | run 2 | run 3 | all |
|---|---:|---:|---:|---:|
| lost before the scout was asked (the file was in its list, the lines were not) | 1 | 1 | 1 | 3 |
| in the list, not chosen by the scout | 6 | 8 | 6 | **20** |
| in the list, chosen with too few lines | 1 | 0 | 1 | 2 |
| named by the scout, cut away by the check (the name given as proof was not in the picked lines) | 1 | 0 | 0 | 1 |
| cut away by the budget | 0 | 0 | 0 | 0 |

On these questions the search before the scout is not the weak point; on unseen ones it may be, because it was tuned here. 17 of the 26 misses are in the two questions that need the most places (5 and 7). The scout never made more than 4 picks, though 8 are allowed; its instruction says "usually 1 to 4". That this wording is the cause is a guess, not shown.

## What so few questions can show

- **Shown:** clearly more precise than today's search. By drawing the 11 questions anew by chance, 95% of the results lie at 64 to 91% for ranges found, 69 to 89% for precision, and 12 to 51 points more ranges than today's search.
- **Not shown:** that the right file comes in 85% of cases. 11 of 11 fits any true rate from 72% up; a scout of exactly 85% would do it one time in six.
- **Not shown:** the same quality on unseen questions, see the top.
- Three runs show the luck of the model, which is small. They are not 33 questions. The counts per project are too small to compare projects.
- Not measured: whether the scout says "none" when the answer is not there; other languages and private projects; the hidden set, which was not opened.

## Recommendation

Change one thing next: the scout's instruction on how many places to pick, so that a question about several places gets them all (three quarters of the budget is unused). Judge it on unseen questions, not on these 20, and count there again how many places are lost before the scout is asked.

## Notes

`FIND_REPAIR.md` is not in `e49fa43`; it was read from the next commit, which adds only that file. The misses were found by replaying the recorded answers through the same code, which gave the same totals.

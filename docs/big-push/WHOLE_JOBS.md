# Whole jobs with and without the search

**Verdict: SAVES, by the marks fixed beforehand, but on only two jobs.** A job done right cost **$0.40 with the search and $0.50 without: 20% less** (the mark was 15%), and all results were right on both sides. With two more jobs that could be compared only once, it is 13% less, which would be UNCLEAR.

Claude (Opus 5.6) got the same real tasks in other people's projects with and without our search. Checks it could not see judged the results.

| job | rounds | without | with | change | right (without / with) | time without / with |
|---|---|---|---|---|---|---|
| calendar: add two small features | 2 | $0.48 | $0.43 | -11% | 2 of 2 / 2 of 2 | 62 s / 67 s |
| lease: a question about the code | 2 | $0.52 | $0.37 | -29% | 2 of 2 / 2 of 2 | 19 s / 33 s |
| **counted together** | | **$0.50** | **$0.40** | **-20%** (range -29% to -11%) | 4 of 4 / 4 of 4 | 41 s / 50 s |
| kanban: repair a fault | 1, not counted | $0.62 | $0.34 | -45% | 1 of 1 / 1 of 1 | 367 s / 76 s |
| brackets: one repair in many places | 1, not counted | $1.00 | $1.21 | +21% | 1 of 1 / 1 of 1 | 324 s / 485 s |

Dollars are for one run, without a chance discount that some runs got from earlier ones; as really paid, the change is -19%. Claude used the search in every run, though the task never mentioned it.

**Where the money goes** (cents for one run, counted jobs)

| | without | with |
|---|---|---|
| fixed start: Claude Code's instructions, tools, project notes | 14.6 | 15.1 |
| Claude's own searching and reading | 25.3 | 7.6 |
| the search, with the cheap model that helps it | 0 | 8.5 |
| changes, tests, thinking, text | 9.8 | 8.5 |

**Why was brackets dearer with the search?** Mostly not because of the search, which cost about 2 cents there. The service keeps a conversation at a low price for five minutes. That ran out before the last step, most likely during a long test run, and the conversation was paid for again: about $0.38. Without that, the run would have cost about $0.84, less than the other side. It can happen on either side, so the measured figure stays. Both runs hit our limit of $0.90 for one run, with the repairs complete.

**What would save most**
1. A shorter fixed start: 15 of 40 cents with the search. Half of it would save about 19%, but most of it belongs to Claude Code, not to us.
2. Less searching by Claude after the search has answered: at most 7.6 cents a run, also about 19%. Some of that reading is needed.
3. No pause of over five minutes in long jobs: $0.38 in the one run where it happened.

**How sure is this?** Not very. All four counted pairs were cheaper with the search, by 5% to 34%, but both jobs are small, and one job like brackets can turn the picture. The range only shows how far the two jobs lie apart. Two of the six planned jobs were never run.

**What went wrong.** A usage limit of the service cut off round 2. Calendar and lease were repeated. In kanban only the run without the search was cut off, just before its last answer; by the rules that pair does not count, and the money no longer allowed a repeat. Counting it would have favoured the search (-25% over three jobs).

**Money spent:** $7.04 of $8, everything included. Another pair could have passed the limit, so the test stopped there. Rules, records, scripts: [whole-jobs-raw](whole-jobs-raw/RULES.md).

TEST FINISHED: YES

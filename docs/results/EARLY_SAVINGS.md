# Early savings: two small tests

December 2026. Both tests gave Claude the same coding jobs with and without one change. Hidden checks judged the results. Costs are at public pay-by-use prices.

| Change | Jobs | Cost per job done right | Quality |
|---|---|---|---|
| Search (Claude Opus 5.6) | 2 jobs, 2 rounds each | $0.50 without, $0.40 with: **20% cheaper** (11% and 29%) | all right on both sides |
| Token budget for each job (Claude Sonnet 5.6) | 6 jobs, 1 run each | $1.83 without, $1.15 with, for all six: **37% cheaper** | 3 of 120 checks failed on both sides |

## What limits these numbers

- **Search:** two more jobs ran only once and were not counted, one 45% cheaper and one 21% dearer. With them the saving is 13%. The counted jobs took a little longer, 50 seconds instead of 41 on average.
- **Token budget:** by the rules fixed beforehand it did not pass on quality, because of one check that the plain way passed. We consider the request behind that check ambiguous. The budget came from earlier runs of the same jobs, so setting it for a new job is not tested. The same runs also had stricter instructions, and how much each part saved is not known.
- **Together:** not tested. The two tests used different jobs and models, so their savings can not simply be added.

The token budget is an experiment and is not part of the installed tool. It is not the writing limit, which cost more than a one-sentence instruction in its own test.

Full reports: [search](https://github.com/Kaide-LABS/harnessify/blob/test/whole-jobs/docs/results/WHOLE_JOBS.md), [token budget](https://github.com/Kaide-LABS/harnessify/blob/test/token-look/docs/token-limit/LOOK_REPORT.md).

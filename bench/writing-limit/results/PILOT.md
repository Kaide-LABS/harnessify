# Pilot of the first test

Written before the scored sessions. Four sessions were planned; five were run, for 1.52 dollars (mean 0.30).

| Session | Dollars | Size | Hidden checks | |
|---|---:|---:|---|---|
| S on `rooms` | 0.18 | 3,635 | 18 of 18 | valid |
| L on `rooms` | 0.32 | 3,554 | 18 of 18 | called not valid, wrongly |
| L on `rooms`, again | 0.31 | 3,756 | 18 of 18 | valid |
| LS on `rooms` | 0.30 | 2,813 | 18 of 18 | valid |
| L on `cron` | 0.41 | 2,691 | 19 of 19 | valid |

- **One fault, in the harness:** the canary looked for "size count did not run" in the whole transcript. The agent had read the limit's own files, where this sentence stands. The canary now looks only at what the hooks said; two cases for this were added to `canary-check.mjs`. The money of the wrongly repeated session is counted.
- The arms were not mixed, the cost agrees with the list prices to the cent, and each record is complete.
- **All 36 scored sessions fit under the cap** (about 11 to 15 dollars expected). Nothing is dropped. Marks, tasks and settings stay as in the plan.

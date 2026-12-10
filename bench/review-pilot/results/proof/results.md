| | baseline | adversarial |
|---|---|---|
| Planted bugs caught (of 1) | 0 | 1 |
|   by fixing it / by reporting it / both | 0 / 0 / 0 | 0 / 0 / 1 |
| False alarms on clean tasks (of 0) | 0 | 0 |
| Median wall time per review (s) | n/a | 39 |
| Median credits per review (kiro metering) | n/a | 1.22 |
| Median final context size (tokens, from kiro's % of window) | n/a | 25519 |
| Median estimated tokens (prompt + stream chars / 4) | n/a | 20997 |
| Bug kinds missed | none | none |
| Reviews that looked at hidden files (excluded as no data) | 0 | 0 |

Catch rate: baseline 0/1, adversarial 1/1. Fisher exact two-sided p = 1.000 (reviews treated as independent, which the repeats of one task are not).

| Task | Kind | Result | baseline | adversarial |
|---|---|---|---|---|
| shipping | boundary / off-by-one | caught | 0 of 1 | 1 of 1 |

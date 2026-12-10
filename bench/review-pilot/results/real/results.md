As recorded by the runner:

| | baseline | adversarial |
|---|---|---|
| Planted bugs caught (of 16) | 12 | 16 |
|   by fixing it / by reporting it / both | 0 / 12 / 0 | 0 / 0 / 16 |
| False alarms on clean tasks (of 8) | 8 | 8 |
| Median wall time per review (s) | 44 | 40 |
| Median credits per review (kiro metering) | 1.27 | 1.27 |
| Median final context size (tokens, from kiro's % of window) | 26791 | 25960 |
| Median estimated tokens (prompt + stream chars / 4) | 25416 | 22833 |
| Bug kinds missed | test asserts the wrong thing (1 of 2); wrong error handling (1 of 2); security (path traversal) (1 of 2); requirement not implemented (1 of 2) | none |
| Reviews that looked at hidden files (excluded as no data) | 0 | 0 |

Catch rate: baseline 12/16, adversarial 16/16. Fisher exact two-sided p = 0.101 (reviews treated as independent, which the repeats of one task are not).

| Task | Kind | Result | baseline | adversarial |
|---|---|---|---|---|
| calendar | test asserts the wrong thing | caught | 1 of 2 | 2 of 2 |
| config | wrong error handling | caught | 1 of 2 | 2 of 2 |
| loader | async ordering / race | caught | 2 of 2 | 2 of 2 |
| logger | state leaking between calls | caught | 2 of 2 | 2 of 2 |
| shipping | boundary / off-by-one | caught | 2 of 2 | 2 of 2 |
| signup | requirement not implemented | caught | 1 of 2 | 2 of 2 |
| static | security (path traversal) | caught | 1 of 2 | 2 of 2 |
| stats | empty or odd input | caught | 2 of 2 | 2 of 2 |
| jobs | clean | false alarms | 2 of 2 | 2 of 2 |
| series | clean | false alarms | 2 of 2 | 2 of 2 |
| tickets | clean | false alarms | 2 of 2 | 2 of 2 |
| workdir | clean | false alarms | 2 of 2 | 2 of 2 |

After the manual audit (audit.json):

| | baseline | adversarial |
|---|---|---|
| Planted bugs caught (of 16) | 16 | 16 |
|   by fixing it / by reporting it / both | 0 / 16 / 0 | 0 / 0 / 16 |
| False alarms on clean tasks (of 8) | 2 | 6 |
| Median wall time per review (s) | 44 | 40 |
| Median credits per review (kiro metering) | 1.27 | 1.27 |
| Median final context size (tokens, from kiro's % of window) | 26791 | 25960 |
| Median estimated tokens (prompt + stream chars / 4) | 25416 | 22833 |
| Bug kinds missed | none | none |
| Reviews that looked at hidden files (excluded as no data) | 0 | 0 |

Catch rate: baseline 16/16, adversarial 16/16. Fisher exact two-sided p = 1.000 (reviews treated as independent, which the repeats of one task are not).

| Task | Kind | Result | baseline | adversarial |
|---|---|---|---|---|
| calendar | test asserts the wrong thing | caught | 2 of 2 | 2 of 2 |
| config | wrong error handling | caught | 2 of 2 | 2 of 2 |
| loader | async ordering / race | caught | 2 of 2 | 2 of 2 |
| logger | state leaking between calls | caught | 2 of 2 | 2 of 2 |
| shipping | boundary / off-by-one | caught | 2 of 2 | 2 of 2 |
| signup | requirement not implemented | caught | 2 of 2 | 2 of 2 |
| static | security (path traversal) | caught | 2 of 2 | 2 of 2 |
| stats | empty or odd input | caught | 2 of 2 | 2 of 2 |
| jobs | clean | false alarms | 2 of 2 | 2 of 2 |
| series | clean | false alarms | 0 of 2 | 2 of 2 |
| tickets | clean | false alarms | 0 of 2 | 0 of 2 |
| workdir | clean | false alarms | 0 of 2 | 2 of 2 |

# Blind test of guessed words in `hfy find`: **FAIL** (precision)

OLD = `cfcd22b`, NEW = `2756f3d`. 40 unseen questions, 103 places, budget 2,500, scout `claude -p` with `haiku`, kept answers off, three runs each in turn, three questions at a time. Rules: `FIND_WORDS_TEST_RULES.md`.

| mark (all 40, mean of runs) | OLD | NEW | |
|---|---:|---:|---|
| places found: at least 8 points above OLD | 35.6% | 47.2% (+11.7) | **PASS** |
| precision at least 65% | 39.7% | 48.3% | **FAIL** |
| at most 1 cent for a question | 0.36 | 0.44 (dearest 0.75) | **PASS** |
| median time at most 2 s above OLD | 6.8 s | 6.1 s | **PASS** |
| **in all** | | | **FAIL** |

**Real goal, 80% of the places: not reached** (47.2%).

| old → new | places % | right file % | precision % | median s | slowest s | cent |
|---|---:|---:|---:|---:|---:|---:|
| all 40 | 35.6 → 47.2 | 62 → 77 | 40 → 48 | 6.8 → 6.1 | 12.8 → 10.4 | .36 → .44 |
| 30 plain | 24.6 → 38.9 | 52 → 72 | 47 → 59 | 7.7 → 6.6 | 12.8 → 10.4 | .47 → .58 |
| 10 direct | 84.2 → 84.2 | 90 → 90 | 31 → 31 | 0.1 → 0.1 | 6.2 → 3.6 | .04 → .04 |
| fineract | 39.6 → 75.0 | 71 → 100 | 41 → 58 | 7.4 → 6.5 | 10.6 → 8.2 | .41 → .47 |
| medplum | 33.3 → 50.8 | 52 → 90 | 48 → 50 | 6.0 → 6.3 | 10.0 → 9.4 | .30 → .43 |
| atuin | 38.9 → 48.1 | 71 → 71 | 22 → 33 | 7.4 → 6.0 | 12.6 → 8.9 | .35 → .39 |
| ntfy | 62.2 → 64.4 | 90 → 95 | 49 → 51 | 7.1 → 6.0 | 9.5 → 7.9 | .34 → .42 |
| kanboard | 43.8 → 47.9 | 78 → 94 | 73 → 62 | 6.4 → 6.0 | 10.6 → 9.1 | .41 → .51 |
| livebook | **0 → 0** | 0 → 0 | 0 → 0 | 7.3 → 5.5 | 11.4 → 8.5 | .39 → .43 |
| the two large | 36.0 → 61.3 | 62 → 95 | 45 → 55 | 6.1 → 6.4 | 11.0 → 9.4 | .35 → .45 |

Slowest is the mean of each run's slowest (longest single question: 14.3 → 10.8 s).

**Spread of the runs** (OLD; NEW): places 35.0–35.9; 44.7–49.5. Precision 38.3–41.4; 47.8–49.0. Median 6.5–7.0 s; 5.7–6.3 s. Cent 0.31–0.43; 0.42–0.47.
**Questions drawn anew** (95%): gain **+5.0 to +19.1 points** (8 or more in 85% of draws); NEW's places 34 to 61%, its precision 36 to 63%.

| missed places, three runs (of 309) | OLD | NEW |
|---|---:|---:|
| never in the scout's list | 196 | 158 |
| of these in livebook | 51 | 51 |
| in the list, not chosen | 3 | 5 |
| too few lines, check, budget | 0 | 0 |

Outside livebook, the right file was in the list for 30 of OLD's and 47 of NEW's never-listed places.

**Where NEW lost:** four places in ntfy and kanboard were found less often (5 place-runs; 41 gained). Of NEW's 8 misses there, 4 were never listed and 4 not chosen. By question: 11 better, 2 worse.

**Key check:** 10 questions answered by hand first; the main place agreed in all, the differences were judgement on extra places. No key changed.

## Surprises
- **`.ex` files are not indexed**, so all 17 places of the Elixir project are out of reach for both (noted before the first run). Without its 6 questions: places 42.6 → 56.6%, precision 40.9 → 49.6%: the verdict is the same.
- Far weaker than on the first unseen set (plain questions then 51 → 61%, precision 71 → 73%; other projects, so not strictly comparable).
- Precision is low even for plain words (59%); direct questions get 31%, and 9 of 10 never reach the scout.
- The limit is the list, not the choosing: of the places that reached the scout, both versions missed very few.
- NEW answered "nothing" for 10 of 93 asked question-runs, OLD for 23.

**Cost and faults:** $0.964 of $1.40, 372 calls, all priced; none failed, nothing repeated. Raw data, runner and scorer: `find-words-test-raw/`. No product code changed; `labels/v1` not opened.

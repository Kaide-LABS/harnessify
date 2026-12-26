# `hfy find` on questions nobody tuned it on: NEW passes all three marks, two of them narrowly; OLD fails two

**NEW replaces OLD** by the rule fixed beforehand (`FIND_NEW_RULES.md`): more places found, precision above 60%. On the practice questions NEW found 88% of the places; here it finds 61%.

NEW = code `b0c4662`, OLD = `e49fa43`, TODAY = the search without a scout; 2,500 tokens each. Scout: **`claude-haiku-5-5`** in all 420 calls of the runs. Six unseen public projects. Three runs each (old, new, new, old, then one more of each side by side); all are counted, none was repeated.

## The marks (30 plain-word questions, 90 required ranges)

| | mark | NEW, runs 1 / 2 / 3 | **NEW together** | OLD, runs 1 / 2 / 3 | **OLD together** | TODAY |
|---|---:|---:|---:|---:|---:|---:|
| right file | 85% | 83.3 / 86.7 / 90.0 | **86.7% PASS** | 76.7 / 83.3 / 83.3 | **81.1% FAIL** | 60.0% |
| required ranges found | 60% | 60.0 / 62.2 / 62.2 | **61.5% PASS** (166/270) | 44.4 / 54.4 / 53.3 | **50.7% FAIL** (137/270) | 5.6% (5/90) |
| precision by tokens | 60% | 72.9 / 73.4 / 72.2 | **72.8% PASS** | 70.8 / 81.6 / 62.3 | **71.0% PASS** | 3.0% |

**Chance** (questions drawn anew, middle 95%): NEW finds 51 to 71% of the ranges, precision 61 to 83%, right file 74 to 97%. NEW minus OLD: 4 to 18 points more ranges, so that gain is shown. That NEW truly lies above the marks for ranges and right file is **not** shown.

| plain words, all runs | questions | ranges found: NEW | OLD | TODAY | precision: NEW | OLD |
|---|---:|---:|---:|---:|---:|---:|
| 1 place | 10 | 70% | 70% | 20% | 73% | 81% |
| 2 or 3 places | 10 | 51% | 44% | 0% | 57% | 53% |
| 4 or more | 10 | 65% | 51% | 6% | 81% | 79% |
| fd (Rust) | 5 | 63% | 46% | 6% | 71% | 72% |
| sqlite-utils (Python) | 5 | 86% | 83% | 17% | 75% | 86% |
| jsoup (Java) | 5 | 75% | 54% | 0% | 83% | 64% |
| miniflux (Go) | 5 | 73% | 55% | 0% | 82% | 86% |
| lobsters (Ruby) | 5 | 58% | 58% | 13% | 66% | 69% |
| **actual (TypeScript, 4,964 files)** | 5 | **10%** | 8% | 0% | 35% | 35% |

In the largest project the search nearly always fails; without it NEW finds 70%. One project does not show that size is the cause.

**Direct questions** (6, 13 ranges): NEW 82%, OLD 77%, TODAY 85%; precision about 45% each way. Five never reach the scout; one of these gets none of its places in any run.

**Answer not in the project** (4 questions, 3 runs): "nothing fits" is said rightly by NEW in 9 of 12, by OLD in 11 of 12, by TODAY never. Too few to tell NEW from OLD. The other way round, both ways wrongly chose nothing for the same 3 of the 30 questions in every run, all in actual.

## Time and cost

| plain words | NEW | OLD |
|---|---:|---:|
| median / 95th percentile, seconds (runs 1 and 2) | 8.8 / 14.3 | 7.1 / 10.3 |
| cent for a question | 0.45 | 0.46 |
| tokens printed (TODAY: 1,906) | 530 | 447 |

**$0.937 of the $2**, everything counted; every call reported its price. Repeated prompts were cheaper for the later runs. The third runs are left out of the times because they ran side by side.

## Where the 104 misses of NEW arise (three runs)

| | NEW | OLD |
|---|---:|---:|
| **lost before the scout was asked** | **81** | 85 |
| in the list, not chosen | 17 | 34 |
| chosen with too few lines | 6 | 9 |
| cut away by the check | 0 | 3 |
| cut away by the budget | 0 | 0 |
| the scout's answer could not be used (one question) | 0 | 2 |

The new wording halved what the scout passes over. Now the list is the weak point: of what reaches it, NEW finds 88%. Of the 81 lost ranges:

- 59 lie in a file of which other parts were in the list.
- 71 are not among the hits of the word search at all, so a longer list alone would not help.
- For 62 the name of the code was never offered to the scout in its first call, the one that asks for names.

## What this does not show

- Thirty questions by one author, who also wrote the keys. Runs show the luck of the model; they are not more questions.
- Five questions for a project are too few to compare projects or languages. Private projects were not tested.
- No key is plainly wrong in the ranges that NEW missed at least twice, so there is no second table. The other keys were not read again.
- The misses were found by replaying the recorded answers; the replay gave the same counts as the runs.

## Recommendation

Take NEW, and next improve the first call: let the scout also name words and functions that such code would probably use, and look these up in the whole project, not only among names from files that the word search found. Judge it on fresh questions; these 40 are now known.

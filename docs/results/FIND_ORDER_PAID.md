# Paid test of the new search order: both marks missed

**Both marks are missed.** Right places **57.3%** (118 of 206; the mark needed 124), precision **45.8%** (mark 50%). Before: 54.4% and 35.9%. Money: **$0.407** of $0.60 ($0.400 test, $0.007 trial question).

**Likeliest reason:** the list got better, but Haiku picked only **78%** of the right places on it; the report reckoned 93%. With 93% it would have been about 65%. Places that the old list held too were picked in 91% of cases, places new on the list in 55%; among the first ten pieces 95%, further down 58%. So the places won are the harder ones and mostly stand low. Precision misses because plain questions stay at 41%. (This reason was looked for after the run.)

| | before (1 round) | round 1 | round 2 | both |
|---|---:|---:|---:|---:|
| **all 40**: places / precision, % | 54.4 / 35.9 | 56.3 / 45.5 | 58.3 / 46.1 | **57.3 / 45.8** |
| the 34 like for like (no livebook) | 54.7 / 35.7 | 55.8 / 46.3 | 59.3 / 47.8 | 57.6 / 47.0 |
| 30 plain | 45.2 / 37.3 | 48.8 / 40.2 | 51.2 / 41.0 | 50.0 / 40.6 |
| 10 direct (no model) | 94.7 / 32.2 | 89.5 / 95.2 | 89.5 / 95.2 | 89.5 / 95.2 |
| right places on the list / picked of these, plain, % | 49 / 93 | 62 / 79 | 67 / 77 | 64 / 78 |
| lines a question, mean / share inside the needed ranges | 72 / 23% | 62 / 27% | 63 / 28% | 63 / 27% |
| cents a question | 0.44 | 0.50 | 0.50 | 0.50 |
| seconds, median / slowest | 2.7 / 4.5 | 2.6 / 4.4 | 2.7 / 3.4 | 2.7 / 4.4 |

Precision also counts lines within 10 of a needed range, so it is higher than the share inside.

**Places / precision, before → both rounds, %**
- **Project:** fineract 56/39 → 63/51, medplum 52/36 → 50/47, atuin 44/18 → 53/34, ntfy 67/46 → 80/52, kanboard 56/43 → 47/57, livebook 53/38 → 56/39.
- **Kind:** cross-file 46/36 → 51/38, how-it-works 50/49 → 50/59, callers 100/94 → same, exact name 75/13 → 50/100 (4 questions), settings 50/30 → 100/35 and call path 0/0 → 0/0 (1 question each).

## Where the 88 missing places were lost (both rounds)

- **Not on the list: 60.** Example: which finished commands are left out of a history. The words of the question stand everywhere in that project.
- **On the list, not picked: 24**, 11 of them in two questions. Example: retries of an outgoing message. Haiku took the similar retry code of another part, in both rounds. Another: it took the rule that limits requests, but not the line with its usual number.
- **Direct questions: 4**, the same two places in both rounds, not shown.

## What this proves, and what not

- **Set 2 is not fresh.** Three of its projects (medplum, ntfy, kanboard) were used to develop the new order. The other three were held back, but the finished order had already been scored on them. The short direct answers were made and checked with its direct questions. Its results also led to this work. So the figures are, if anything, too kind; a miss here counts more than a pass would have.
- **Chance is large.** The rounds differ by 1.9 points in places and 0.6 in precision (10 places changed). With the questions drawn anew: places 45 to 70%, precision 37 to 56%. Of such draws 15% meet both marks.
- **Better precision is shown on this set:** +9.9 points (2.5 to 17.5), mostly from the direct questions. **More places are not shown:** +2.9 (−2.9 to 9.0). Before was one round only.

## Proposed, not built

1. **Keep the new order** (it is on main): much shorter direct answers, no sign of fewer places.
2. **Do not start the test on whole jobs** ($5 to 8) and **do not double the list**: their conditions (these marks; Haiku picks at least 88%) are not met.
3. **Work on the choosing:** show pieces of one file together, and ask for the lines for each part of the question. Try it on other questions, then judge it once on **new** ones.

**Checks:** rules pushed before the first paid call (`37916d0`); code `baaeff3`, unchanged. All 80 answers came, none failed technically, none was asked again, every call had a price, no thinking. Rules, runner, scorer, raw data: `find-order-paid-raw/`. `labels/v1` not opened.

MARKS: MISSED

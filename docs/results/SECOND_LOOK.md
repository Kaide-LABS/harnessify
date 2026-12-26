# The second look: both marks met, but the two older versions meet them on these questions too

**Right places 68.0%** (170 of 250; mark 60%), **precision 55.6%** (mark 50%), on 40 questions by another author. That is 6.4 points more places than `feat/find-choose`, which chance alone can explain (−0.8 to 14.7). On the very same answers **the second look adds 3.2 points of places (0.8 to 6.0) and costs 6.7 points of precision (3.9 to 9.3)**; about a fifth of the text it adds belongs to the answer. The other half of the lead comes from the first answers, where the code is the same: most likely luck.

| places / precision, % | `main`, 1 round | find-choose, 1 round | **new, 2 rounds** | new without second look |
|---|---:|---:|---:|---:|
| **all 40** (125 places) | 62.4 / 53.1 | 61.6 / 62.3 | **68.0 / 55.6** (69/56, 67/55) | 64.8 / 62.2 |
| 30 plain | 53.7 / 46.0 | 52.6 / 55.5 | 60.5 / 49.0 | 56.8 / 55.7 |
| – 13, projects no model knows | 65.0 / 42.3 | 60.0 / 50.4 | 80.0 / 49.1 | 73.8 / 55.5 |
| – 17, known projects | 45.5 / 48.6 | 47.3 / 59.7 | 46.4 / 48.9 | 44.5 / 55.9 |
| – 12 how-it-works | 75.9 / 50.8 | 69.0 / 60.7 | 74.1 / 51.9 | 72.4 / 60.9 |
| – 17 cross-file | 43.5 / 42.8 | 46.8 / 52.7 | 54.0 / 46.4 | 49.2 / 51.2 |
| 10 direct | 90.0 / 99.2 | 90.0 / 100 | 91.7 / 100 | 90.0 / 100 |
| tokens / lines of an answer | 679 / 71 | 575 / 62 | 712 / 79 | 602 / 66 |
| cents, all / plain | 0.50 / 0.64 | 0.49 / 0.63 | 0.60 / 0.77 | |
| seconds, plain: median / slowest | 2.7 / 3.9 | 2.7 / 4.6 | 3.3 / 5.1 | |

- **Projects, places %, find-choose → new:** *unknown* aspen 78 → 81, omini 46 → 88, clash 64 → 79; *known* traccar 93 → 89, plausible 47 → 40, freshrss 53 → 53, dunst 40 → 45, kuma 83 → 88. Much of the lead is omini.
- **Where a model was asked:** 75% of the right places were on the list, 74% of these were picked. Only the second look showed 9 more; all 9 were picked.
- **95% ranges:** places 57 to 79, precision 47 to 65; new minus `main`: places −2.3 to 14.6, precision −5.4 to 9.8.

## A and B apart (used sets, same first answers)

- **A, the second look** (101 answers): 157 → 169 of 274 places, none lost; precision 2 to 4 points lower; how-it-works in sets 1 and 2: 79 → 88%. **Kept.**
- **B, the new instruction** (41 questions): places 61.1 → 59.3% (−11.8 to 7.1), precision 63.7 → 70.4% (−3.7 to 19.2), how-it-works 79 → 70%. **Both:** 64.8 / 63.3%; A alone there: 67.6 / 59.8%. **B dropped.**
- **Also dropped:** letting the scout take picks away (91 → 85 of 166 places; now it only adds), and the definitions of names used in the picks (right places shown 74 → 77%, pieces of the same files 80%).
- The second look is left out if nothing or eight ranges are picked, or the files hold nothing new (never here). If it fails or takes over 4 seconds, the first picks stand.

## What this proves, and what not

- **Proved:** both marks, once, by rules pushed before the first paid call, with an author who knew nothing of the change. The limits of price and time hold.
- **Not proved:** that it beats find-choose. The plain questions alone miss the precision mark (49.0%).
- Unknown projects: +20 points (2.9 to 38.4) from 13 questions; the second look accounts for 6 of them. Projects that no model knows did not score worse.
- Only their author checked the keys. I checked form and lines, and changed or dropped no question.

## Advice

1. **Merge after review if missing places hurt more than extra lines:** some 140 tokens more in a plain answer for 3 to 4 points of places. If not, merge find-choose alone; its precision is the best of the three.
2. **The test on whole jobs makes sense now:** only it shows whether more places or fewer lines save more. Sets of 40 questions can not separate such small steps, so I would not tune further on them.

**Money:** trying out $0.866, final test $0.885 (new $0.482, find-choose $0.197, `main` $0.199, trial $0.007), together **$1.75 of $2.00**. Every call had a price; no question was repeated. The rest did not surely pay another round of an old version.

**Tests:** full suite here 1,625: 1,560 passed, 65 skipped, none failed. 5 of 6 new tests fail without the change. Type check clean. **Online** (run 52016205568 and two more): all 43 jobs green on Linux, Windows and macOS.

**To review: `623587a0529645c6794eb2979f219a6025ab7ad7`** on `feat/second-look`; later commits hold only documents. Material: `second-look-raw/`; questions: `labels/find-new-4`. `labels/v1` not opened.

MARKS: MET
BETTER THAN BEFORE: UNCLEAR

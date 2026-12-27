# Better choosing: both marks met, but the old search meets them on these questions too

> **Corrected later:** the places lost here were not lost by Haiku. hfy's own check refused right picks that ran over a blank line between two pieces: 25 of 224 (`FIND_CHOOSE_REVIEW.md`, blocker 1, repaired in `347a510`). The figures below are right for `b7100a8`, the code before that repair; with it the same stored answers give 74.5% / 65.3%.

**Both marks are met on 40 new questions:** right places **65.9%** (145 of 220; mark 60%), precision **62.7%** (mark 50%). **But the search as it was before scores 66.4% and 53.9% on the same questions.** So passing is mostly due to easier questions than set 2, not to this change. What the change seems to bring is fewer lines that do not belong; more places it does not show.

| final test, set 3 | old (1 round) | new, round 1 | round 2 | **new, both** |
|---|---:|---:|---:|---:|
| **all 40**: places / precision, % | 66.4 / 53.9 | 64.5 / 60.7 | 67.3 / 64.7 | **65.9 / 62.7** |
| 30 plain | 55.4 / 46.0 | 53.0 / 53.5 | 56.6 / 58.3 | 54.8 / 55.9 |
| 10 direct (no model) | 100 / 100 | 100 / 100 | 100 / 100 | 100 / 100 |
| right places on the list / picked of these, plain, % | 66 / 84 | 69 / 77 | 72 / 78 | 70 / 78 |
| tokens / lines of an answer, mean | 619 / 66 | 584 / 63 | 585 / 64 | 584 / 63 |
| cents a question: all / plain | 0.49 / 0.65 | 0.49 / 0.66 | 0.49 / 0.65 | 0.49 / 0.66 |
| seconds, median / slowest | 2.4 / 4.5 | 2.5 / 4.6 | 2.5 / 2.9 | 2.5 / 4.6 |

**Old → new, places / precision, %.** paperless 84/74 → 76/82, navidrome 64/45 → 57/50, vaultwarden 75/53 → 83/64, bookstack 47/53 → 59/47, jellyfin 40/35 → 57/61, directus 82/69 → 62/72. Cross-file 48/44 → 54/55, **how-it-works 93/67 → 57/64** (6 questions), settings 50/78 → 100/65 and call path 33/8 → 33/41 (1 each), exact names and callers 100/100 → same.

**Chance** (questions drawn anew, 95%): places 55 to 76%, precision 54 to 73%; 86% of the draws meet both marks. New minus old: places −0.5 points (−9.7 to 8.8), precision +8.9 (−2.5 to 19.0): neither is certain from this test alone.

## What was changed (code `b7100a8`)

- The pieces of one file stand together, and pieces that touch are one. Haiku names the parts of the question and picks lines for each; the question stands once more behind the code.
- Plain code adds three lines before and after a pick of at most 20 lines, and takes a pick whose anchor stands just above it.
- The list: a long piece must be a little better than a short one; a path is paid for once in each file. Same 70,000 bytes.

**On the used sets** (54 plain questions, same first answers, new picks recounted with the final rules): places 55 → 61% (gain −0.4 to 12.9), **precision 46 → 56% (2.3 to 16.7)**. The change was tuned on them.

## What did not help, or was not separated

- The first version: precision +13, but 7 places fewer of 84, because Haiku picked slivers. Asking for whole blocks and adding lines won them back.
- Adding the definitions of names that good pieces use, neighbours of good pieces, more weight for good files: no clear gain. A larger list (85,000 bytes): 1 to 2 points, not taken.
- Grouping, parts and the repeated question were only tried together, to save money. Which of them does the work is not known.

## What this proves, and what not

- **Proved:** the marks, once, by rules pushed before the first paid call. Speed and price are unchanged.
- **Not proved:** that the change finds more. The aim was that Haiku picks more of the listed places. It picks 78%, the old search 84% here: **not reached** (with the repair named above: 94%).
- **The same author built the change and wrote the questions**, knowing what Haiku is now told to look for. That can favour the new search, also against the old one. The questions are easier than set 2, where the old search found 57%.

## Advice

1. **Merge after review:** precision rose on all three sets, by 7 to 10 points, at the same price. A small gain, not a leap.
2. **Before the test on whole jobs**, look at how-it-works questions, where four of six lost places. Set 3 is used up now: it can not be a test again.
3. Set the next marks against the old search on the same questions, written by another author.

**Money:** trying out $0.626 of $0.70, final test $0.595 of $0.80 (new $0.393, old $0.194, trial question $0.007), together **$1.22** of $1.50. Every call had a price; none was refused or repeated. One answer in round 2 could not be used ("no valid range") and counts as it is.

**Tests:** full suite here 1,619: 1,553 passed, 65 skipped, 1 failed, because it held the old edges of short picks; corrected, then all search tests passed again. 8 new tests fail on the old code. Type check clean. **Online**, run 52010900612 and two more on `b7100a8`: 42 of 43 jobs green, Linux and Windows all; `scout` on macOS: got no machine (20 minutes waited).

**To review: `b7100a8ce6236878322f0d8156bc5b2011c5f16e`** on `feat/find-choose`; later commits hold only documents. Rules, runner, answers, scores: `find-choose-raw/`. Questions: `labels/find-new-3`. `labels/v1` not opened.

MARKS: MET

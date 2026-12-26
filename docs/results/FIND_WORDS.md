# `hfy find`: the scout guesses the words of the code

**To be tested: code `2756f3d379348b068bb99b7f88dee04d446582b8`** on `feat/find-words` (`cfcd22b` with `feat/find-fast` merged in). The 30 plain-word questions of `labels/find-new` now get 68 of 90 needed places instead of 51, a little faster and for 14% more money. These questions were known when this was built; only fresh ones can confirm it.

## How it works now

- **One richer first call, no third one.** The scout gets the question and the names as before, and returns names and up to 10 guessed words ("merge", "retention"). It is told to answer without thinking first.
- **Plain code** keeps what of the words stands in the code (letters, digits and `_` only) and searches it as text.
- **Places of their own:** the list for the second call is today's list (40 pieces, 56,000 characters), then at most 10 pieces and 14,000 characters for the words. A wrong guess pushes nothing out; without words the list is as before. The guarantee is for the list: more pieces can still distract the choice.
- **Names:** if a file has more names than fit in the 10,000 characters, those in the pieces that were found come first. The room itself did not grow.
- Words are kept with the answer, so the same question stays free; answers kept earlier stay good.

## Old against new (same 30 questions, one run each, in turn, real Haiku, budget 2,500)

| | places in the list | found | right file | precision | median / slowest | cent |
|---|---:|---:|---:|---:|---:|---:|
| old, all 30 (90 places) | 59 | 51 (57%) | 26 | 70.7% | 8.7 / 15.0 s | 0.50 |
| **new, all 30** | **74** | **68 (76%)** | **29** | **80.5%** | **7.4 / 13.0 s** | **0.57** |
| old, held back: jsoup, lobsters (32) | 21 | 19 | 9 of 10 | 71.2% | 8.9 / 13.9 s | 0.51 |
| **new, held back** | **29** | **26** | **10 of 10** | **81.8%** | **6.4 / 13.0 s** | **0.56** |
| old, large project: actual (13) | 2 | 1 | 2 of 5 | 35.2% | 7.8 / 10.3 s | 0.50 |
| **new, large project** | **7** | **6** | **4 of 5** | **77.0%** | **7.1 / 10.8 s** | **0.61** |

- 13 questions gained places, 2 lost one each. With the questions drawn anew, the gain is 9 to 29 points (middle 95%).
- The 4 questions without an answer: both ways rightly chose nothing, 4 of 4.
- In Django (11 substitute questions, 36 places) only the list was measured: 27 before, 34 now.

**Limits.** One run each; the old way found 54 to 56 in the earlier test's three runs, so 51 is on its low side. Five questions for a project are few. The held-back projects were not tuned on, but the study that led here had looked at all six. Three questions ran side by side, for both ways. In the large project 7 of 13 places are still missed. More pieces also mean that a kept answer is asked again a little more often.

## Tried on 31 practice questions (94 places in the list; old 65)

| first call | places | median |
|---|---:|---:|
| words in a call of their own beside the old names call: question only / + languages and folders / + 120 frequent name words | 79 / 79 / 75 | 1.3 / 2.0 / 1.5 s, beside the 2.5 s |
| names and words in one call, with thinking | 83 | 4.0 s |
| the same without thinking, 2 runs | 79, 78 | 1.6 s (old 2.5 s) |
| **+ names of found pieces first, + 10 places of their own (kept)** | **81** | **1.6 s** |

- **Dropped:** thinking (about 4 places more for 2.4 s); a description of the project (no gain); three calls in a row (not run: it adds at least 1.3 s, and words from a call of their own were no better); each word searched for itself (67 to 79); only rare words (79 to 83, no gain); 3, 5 or 7 words (78, 82, 82).
- **Sharing one list of 40** between names, words and question: 78, but with the words of another question 65, against 68 without words. With places of their own: 81, and 68. 8, 12, 16 or 20 such places: 80, 81, 82, 83.
- About 60 combinations were compared, so small differences mean nothing.

**Money:** $0.565 of the $0.60: $0.200 for 249 first calls in the trials, $0.365 for the runs above. A question costs 0.07 cent more. Every answer is in `find-words-raw/`.

## Tests

`words.test.ts` holds the promises with made-up scouts (wrong, empty, late, hostile, hidden files, secrets, cache, `--json`). Full suite here: 961 passed, 0 failed, 38 skipped; types clean. The suite ran on `c502001`, the last commit that changes the product; `2756f3d` changes one test only.

**Online:** [run 51959546197](https://github.com/Kaide-LABS/harnessify/actions/runs/51959546197) on `2756f3d` is green in all jobs, Mac and Windows too. The run before it, on `c502001`, was red on Windows: a test from `feat/find-fast` left a helper standing in a folder that was to be deleted. That test is repaired here; `feat/find-fast` itself still has the fault.

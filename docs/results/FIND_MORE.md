# `hfy find`: the scout picks more places

**To be judged: code `b0c4662`** on `feat/find-more`, made from `e49fa43`. The new wording is kept: on the practice questions it finds 88% of the needed places, the old one 75%. Two questions make up 14 of the 19 places gained, and the wording was chosen on these same questions, so unseen ones may gain less.

## The wording (one rule of the scout's instruction; the checks behind it are unchanged)

- **Old:** "Usually 1 to 4 picks, never more than 8, the most important first."
- **New:** "A question about one place gets one pick; one about several steps, callers or sides gets a pick for each, up to 8. The most important first." and a line "Before you answer, go through all pieces once more for a part of the question that has no pick yet." About 45 tokens more for a question.

## Every run (11 plain-word practice questions, 36 places, budget 2,500, real Haiku)

| run | places found | precision, tokens | cost |
|---|---:|---:|---:|
| old, 1 / 2 | 29 / 28 | 86.2% / 77.8% | $0.060 / $0.049 |
| **new (A)**, 1 / 2 | 33 / 32 | 76.9% / 72.5% | $0.056 / $0.052 |
| B, 1 / 2: "One pick for each such place: one if ..., up to 8 if ..." | 31 / 30 | 78.5% / 79.7% | $0.054 / $0.046 |
| C, 1 / 2: "First split the question into its places ... Keep each pick tight" | 29 / 31 | 78.7% / 82.2% | $0.055 / $0.050 |
| old, 3 / 4, after A was chosen, with the repairs | 26 / 25 | 85.7% / 81.8% | $0.050 / $0.041 |
| **new (A)**, 3 / 4, the same | 31 / 31 | 74.6% / 80.7% | $0.043 / $0.037 |
| **old, all four** | **108/144 (75.0%)** | **82.7%** | |
| **new, all four** | **127/144 (88.2%)** | **75.9%** | |

Each run of the new wording found more than each run of the old one; by luck alone that happens one time in 70 (runs 3 and 4, made after the choice: 62 against 51). The runs repeat the same 11 questions, so this says nothing about other questions. The right file came 11 of 11 times in every run, and no call failed. Printed ranges for a question: 3.6 instead of 2.6, at most 8 instead of 4 (runs 3 and 4). Median time in runs 3 and 4: 8.0 and 8.4 s, old 7.6 and 7.8 s; slowest question 14.3 s, old 10.7 s.

**One place, one pick?** Two practice questions have one place, and plain code answers them without the scout. Sent to the scout all the same, twice each: old 4 of 4 times one pick, new 3 of 4 and once two; the right place each time. The 4 questions whose answer is not there got no pick, with both wordings. Cost $0.077.

**Money:** 12 runs and these 2 checks, $0.67 of the $1. One start of the checks failed before any call.

## The three repairs (each new test fails on `e49fa43`)

| | before | after |
|---|---|---|
| 1. `password: "` and 150,000 times `\"`, above the piece that is sent | 26 s here | 0.05 s |
| 2. `... with password: Winter2024! fail` typed as the question | sent and kept as typed | `password: [removed] fail`, in the prompt, the search and the layer |
| 3. The seven forms of the review | 7 sent | 0 sent |

- **Repair 1 is not a limit on the length, on purpose.** Behind a text that is passed over as too long, its closing sign would count as an opening one, and a password after it would be sent. Quoted texts are now read in one pass instead. 600,000 random lines gave the same result as the old pattern.
- **Repair 2 takes one word or one quoted text**, not the rest of the line as in settings files: the rest is the question.
- **What the scout needs still arrives:** in all files of the four projects (1.4 million lines) 4 lines differ from before, all of them passwords in tests. The prompts of the 15 practice questions that reach the scout, those without an answer included, are the same letter for letter with the old wording.

## Tests

Types of both folders pass. Full suite here, in three parts: 908, 871 pass, 0 fail, 37 skipped; the 6 scout tests that start Claude Code itself were run separately and pass. Online, run 51947501421 on `b0c4662`: **not finished when this was written**, most of its 16 jobs still waited for a machine.

## Known limits

- Precision fell by about 7 points. It stays above 60% in every run, but a question about one place may now and then get a second range.
- Still sent (all in `docs/FIND.md`): `key: ...` outside settings files, or shorter than 8 signs or without a digit; a call of the new forms that goes over several lines; `IDENTIFIED BY` without quotes; `the password is ...` in a sentence, also in the question.
- In a typed question, a password of several words without quotes loses only its first word.
- A label with a digit behind `key:` in a settings file (`key: v1-cache-node`) is hidden from the scout.
- Not measured: unseen questions, other languages, private projects. `hidden.json.enc` and `labels/find-new` were not opened.

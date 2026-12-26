# `hfy find`: the way to 80%

**In short.** The right place is mostly among the first 200 candidates, but too far down for the short list Haiku gets. Plain code can order better, with no new model and at almost the same price. With that and a list twice as long I reckon with **about 77% of the places on projects like those of the last blind test, 86% on the first set**, and a precision of 65 to 75%. **80% is possible, not safe:** in my judgement one chance in three after steps 1 and 2, a little under one in two with step 3. No model was called: "on the list" is measured, "found" is reckoned.

Basis: 60 used plain questions, 174 places, 12 projects, the scout's stored first answers, code of `feat/elixir`. The split by project was pushed before any trial, and the order was frozen before the held-back half was scored, once. All 105 lists that could be compared matched the real runs.

## 1. What limits it

| plain questions: % of places among the first N candidates | 10 | 25 | 50 | 100 | 200 | real list today |
|---|---:|---:|---:|---:|---:|---:|
| question's own words only | 9 | 20 | 28 | 35 | 42 | |
| **with stored names and guessed words** | 33 | 55 | 65 | 76 | **84** | **64** |
| set 1 / set 2 (last blind test) | 44 / 21 | 72 / 36 | 82 / 46 | 93 / 57 | 96 / 71 | 82 / 45 |
| their file is there | 69 | 79 | 86 | 93 | 96 | |

- **Real list by project:** fd 94, lobsters 94, sqlite-utils 92, jsoup 88, miniflux 71, fineract 69, ntfy 67, actual 54, kanboard 45, medplum 43, atuin 33, livebook 22. By kind: how-it-works 69, cross-file 63.
- **Ceiling today:** Haiku picks 92 to 95% of what is listed. So today's list ends at about 53% on set 2, Elixir and short direct answers included.
- **"Right file, then its best functions" is worse:** the best 20 files hold 90% of the places, but it takes 12 pieces of each (240) to list 83%.
- **29 of 174 places are not in the first 200.** Some words agree, but it ranks too low: 16 (2 of them one call away). Badly cut, such as defaults at the head of a file or the nameless rest of a function: 8. Elixir, guessed while it was not read: 6. All are in indexed files; most are short (6 to 13 lines).
- **Arguable answers:** I count 17 of 174. Without them the figures move by 0 to 3 points. The keys are not the problem.
- **Precision follows the list:** 77% (set 1: 88%) if every place was listed, 2% if none was. Direct questions pull it down (31%): if one names something, the answer is filled up with word hits.

## 2. What was tried

| places on the list, % | development: size as today / double | held back: as today / double |
|---|---:|---:|
| today's order | 66.7 / 77.4 | 62.5 / 73.2 |
| ranks of the three searches added, not dealt out in turn | 75.1 / 82.0 | 62.8 / 75.1 |
| five views instead of three | 79.7 / 84.3 | 68.2 / 79.7 |
| **the same, pieces cut and named anew** | **84.7 / 90.4** | **72.0 / 82.4** |
| gain, questions drawn anew, middle 95% | 10 to 27 / 4 to 24 | 2 to 18 / 3 to 17 |

Trust the held-back gain (about 9 points), not the development one (18 / 13).

| not taken | result (development part, size as today, against 84.7) |
|---|---|
| static code vectors (potion-code, 32 MB) | 82.8; largest project (7,840 files) in 9 s |
| MiniLM vectors (23 MB) | 85.1; about 5 to 7 min for that project. Held back, looked at after the freeze, without fineract: 72 → 78, double 82 → 84, mostly livebook, where the guesses were blind |
| bge-small, granite-small (34, 52 MB) | alone no better than MiniLM on three projects; 3 to 4 times slower |
| small re-ranker (91 MB) | much worse: first 25 pieces 85 → 39 on two projects; 3 to 5 s a question |
| commit words, word pairs of the project, calls, three guesses at once | −2 to +2, within chance |

The guessed words are the engine: without the first call the list holds 30% (with MiniLM 46%). Outside evidence agrees: in "Embeddings vs. Grep" (arXiv 2611.20455) names guessed by a model gave word search +0.11 to +0.19 nDCG, vectors +0.03 to +0.07. **No paper could be opened from here; such figures come from search extracts.** `sources.md` says what each source measured and how far it was checked.

## 3. The plan

| | 1. Order and cut better | 2. List twice as long | 3. Second look, only if a part is missing |
|---|---|---|---|
| built | `feat/elixir` joined; heads of files in blocks of 14 lines; pieces know their class and function; five views; short answers to direct questions | 140,000 characters; less indentation and fewer line numbers (21% of what is sent) | the scout says what has no answer and gives new words; the next 100 pieces are shown |
| **measured** | list, held back 62.5 → 72.0. Direct precision, set 2: 32 → 95% (places 18 → 17 of 19; set 1: 11 → 10 of 13) | list, held back 72.0 → 82.4 | **no gain measured**; on set 2 the list could rise from 78 to 86 at most |
| reckoned, set 2 | 67% found, 73% precise | 77% found, 75% precise | at most 83% found |
| cent a question (now 0.44) | 0.6 | 1.0 (plain: 1.4) | about 0.5 more |
| seconds (now 6) | same | about 2 more, uncertain | 5 to 8 more when used |
| once, 500 / 10,000 files | under 0.1 s / 1.5 s; no money | nothing | nothing |
| stored | same SQLite file, word index 44 MB at 7,840 files | nothing | new words, with the answer |
| stop if | list gains under 5 points on new questions | Haiku picks under 88% of the listed places, or precision under 65% | under a third of the missing places come back |

- **Speed of the search itself:** 14 to 29 ms at 600 files, 0.3 s at 7,840. **Hard limit:** above 100,000 tokens (some 200,000 characters) Haiku costs five times as much.
- **Privacy:** no new receiver. Step 2 sends twice as much code for a question, step 3 up to four times; secrets are removed as now. `hfy scout on` must name the new amounts.
- **Windows:** nothing to install. Vectors would need a native library and a download, so they stay in reserve for languages where guesses fail.
- **Summaries written once by the cheap model: not yet a step.** Not testable without paid calls; no plain comparison found. Reckoned price $0.05 for 600 files, $1.70 for 10,000; unchanged code is never paid for twice. But **all code goes to the provider once**. A $1 trial on kanboard and medplum decides; it must add 5 points to the double list.

**Savings.** Doubling costs about 0.6 cent for a plain question, as much as the strong model pays to read 1,500 tokens. It pays if it spares one opened file. Reading was 35% of the cost in eight recorded sessions; only that part can shrink.

**The goal.** Keep 80% of the places, but report two figures beside it: questions with every place listed (set 2: 28% today, 64% after step 2), which is close to "enough to do the job", and with at least one (76%, 94%). Only a test on whole jobs shows money saved.

## 4. The next blind test

- **First, about $0.40:** steps 1 and 2 once on set 2, to see whether Haiku still picks 95% from a double list. If not, stay with step 1.
- **Questions:** 80 new ones (60 plain, 20 direct), 12 unused projects, one in Elixir, three with over 3,000 files. The writer has not seen this plan; a second person answers every fourth before seeing the key.
- **Runs:** present version against steps 1 and 2, twice each. More questions beat more runs: three runs differed by 5 points, questions drawn anew by 27.
- **Marks, fixed now:** 10 points more places than the present version; precision 65%; at most 1.2 cent a question; median at most 3 s more. Reported apart: the 80%.
- **Price:** 320 question-runs, about **$2.50**, stop at $4. **My reckoning:** 74% of the places (64 to 83), precision 68% (58 to 76), 1.0 cent, 8 s.

## 5. The five weakest points

1. **Nobody has seen Haiku choose from 140,000 characters.** If it picks 85% instead of 95%, set 2 gives 70%, not 77%. Money and time beyond 63,000 characters are a straight line drawn past the measured range.
2. **Few, used questions.** The held-back 82% could be 70 to 92. The guessing prompt was tuned on set 1, and the study I read before the split covers three held-back projects.
3. **The guesses answer old name lists.** New pieces change what the first call sees, for better or worse.
4. **atuin stays at 33 to 40%.** "History", "command" and "sync" stand everywhere in it, so words single nothing out. I have no cure, and new projects may be like it.
5. **The short direct answer has no held-back test** and loses one place in each set.

*Scripts and numbers: `docs/plans/find-80-raw`. `labels/v1` was not opened; no product code changed.*

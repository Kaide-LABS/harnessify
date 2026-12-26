# `hfy find`: critique of the plan to 80%

**In short.** The plan is honest work and its step 1 should be built. But 77% is its best case, not its middle: I reckon **72% on projects like set 2 (63 to 79)**, 70% on new ones (58 to 80), and one chance in eight of 80%, not one in three. And it starts at the wrong end: the laptop waits 12 to 22 s, mostly for thinking and starting, and the strong model searched ten times anyway. Speed first; then Haiku chooses from an outline in one session, not from a list twice as long. No model was called; my figures are reckoned from the plan's.

## 1. What is wrong, over-counted or missing

| weak point of the plan | my reading |
|---|---|
| 1. Haiku on 140,000 characters | The gravest, and worse than said. The 95% was measured on places that ranked high. The added half ranks low by its words, so it looks weak to Haiku too. I take 80 to 85% there: −3 points. |
| 2. Few, used questions | Right. And half of set 2 (medplum, ntfy, kanboard) are development projects, where the order gained 13 points against 9 held back: −2. |
| 3. Guesses answer old lists | The smallest. For Elixir it is a gain (livebook was guessed blind). |
| 4. atuin | Real; no ordering of words cures it. Only a model that sees code and then searches again can. |
| 5. Direct answers | Small (19 places) and a good trade. Hold it back in the next test. |

- **One free check** (stored runs of set 2, 223 picks): 31% of the picks come from the first fifth of the list, 38% from the last (the places of the guessed words), 31% from the three fifths between. Haiku reads to the end, but a longer list adds mostly middle. A check by the rank of the right places was not possible: the keys are not in the repository.
- **Time is not counted.** "Now 6 s, 2 more" is Linux. Time hardly follows the list's size (r = 0.20 in `money.txt`); it follows the thinking. And the plain search took 1.3 to 3.2 s on 647 files against 14 to 29 ms in the plan, a hundred times more and unexplained: measure it with `--verbose` and `--no-update` (free).
- **The strong model's ten searches are missing.** 80% of the places saves nothing if the answer is not trusted. The answer does not say what was searched and what found no place, so searching again is reasonable. No mark of the next test counts it.
- **Step 3 carries the 80% and has no measurement**, and it costs a third start: 5 to 8 s.

## 2. A bolder design: one session, outline first

One `claude -p` stays open for three short turns. hfy plays the tool, so the scout still has none.

1. As today: question and names in, names and guessed words out.
2. **Outline.** The files that hold the first 200 pieces (their file is there for 96% of the places), one line a piece: path, enclosing names, first line, best matching line; pieces under 8 lines whole. About 35,000 characters. Haiku names the pieces to open and, if a part of the question has no candidate, up to five new words.
3. The opened pieces whole (at most 40, about 50,000 characters), with the hits of the new words. Haiku picks the lines.

**Why here.** Haiku chooses well (95%) and plain code ranks badly; this moves the cut from rank 100 past rank 200 and sends less code than the plan. The new words are guessed after seeing real code, as in the strong model's ten searches: the only hope for atuin.

| by arithmetic | |
|---|---|
| places, set 2 | 84% outlined × 90% opened × 95% picked = 72% of plain, plus a third to a half of the rest by new words: **78% in all (68 to 86)**, about two chances in five of 80% |
| cent | 90,000 new characters 0.82, repeated ones a tenth, three short answers: **about 1.1** |
| seconds, the laptop | one start 2.3 (hidden behind the search), search 1.3 to 3.2, three turns without thinking about 6: **8 to 10** (today 12 to 22); Linux 6 to 7 |
| may break | two choices lose twice; a one-line outline says little of nameless pieces; long files swell the outline |
| proves it wrong | set 2 once, turns 2 and 3 on stored guesses, **about $0.40**: dead if Haiku opens under 85% of the outlined places |

So no simple design is *clearly* past 80%. This one has the best chance and is faster.

**Second: a map written once** (a line a piece, by Haiku, at indexing). It puts plain words beside the code and costs nothing a question, but all code leaves once. Only if projects like atuin stay under 50%: a $1 trial on atuin and livebook, not on kanboard and medplum.

**What the strong model knows:** `hfy find "…" --words a,b,c` gives its own words and skips turn 1 (1.8 s). And the answer ends with one line: words searched, files outlined, what found no place. That, more than a higher percentage, can stop the ten searches.

## 3. Speed

- **Thinking (5 to 11 s).** The prompt says "answer at once" (`find.ts:93`) and is not obeyed. Switch it off by a setting, not by words (`MAX_THINKING_TOKENS=0` for the child; check that `--verbose` then shows 0). Picking from a list is recognising: I expect 0 to 3 points lost; if more, allow some 200 tokens.
- **Two starts (4.6 s).** One process for all turns (`--input-format stream-json`; not tried here), started when `hfy find` starts. The one start left hides behind the plain search. No cost in quality. With an API key there is no start at all. No background service.

## 4. What to build

| | build | test before, price | go on if |
|---|---|---|---|
| **1** | thinking off; one process, started early; find the 1.3 to 3.2 s | set 2 once without thinking, **$0.35** | places at most 2 points lower; laptop median under 8 s |
| **2** | the plan's step 1 (order, cut, short direct answers) and the closing line with `--words` | six whole jobs twice, **about $5** | the strong model's own searches fall from ten to three or fewer |
| **3** | outline and open, **or** the list twice as long: whichever wins | both on set 2 once, **$0.80** | outline unless it finds 3 points fewer; then the plan's blind test, $2.50, with the laptop's seconds and the searches as marks |
| **not** | the plan's step 3 as a third call; both outline and double list; vectors and re-ranker; the map, until step 3 has failed on projects like atuin | | |

**Recommendation: speed first.** It is certain and costs 35 cents to check. A tool that answers in 8 s is used; at 20 s the strong model is right to search by itself.

*`labels/v1` not opened; no product code changed.*

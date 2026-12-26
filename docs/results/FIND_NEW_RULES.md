# Rules for the test of `hfy find` on unseen questions, fixed before any paid call

Written after a free dry run with a stand-in scout (tool, six indexes and scoring work; the question file passes its validator) and before the first call to a real model.

**Compared**, all with a budget of 2,500 tokens: OLD = code `e49fa43`; NEW = code `b0c4662`; TODAY = the search without a scout, scored beside both by `bench/find.ts`. Questions: `evals/find-new/questions.json` of branch `labels/find-new`, unchanged: 30 in plain words, 6 direct, 4 whose answer is not in the project. Scout: `claude -p --model haiku`, no other model.

**Marks**, for the plain-word questions that go to the scout, all runs of a way together, and each run shown too:

| | mark |
|---|---:|
| right file (at least one required file is shown) | 85% |
| required ranges found (at least half the lines shown) | 60% |
| precision by tokens (inside a required range or within 10 lines of one) | 60% |

**NEW replaces OLD** if it finds more ranges over all runs together and its precision stays at 60% or more.

**Which question is what** is told by its kind in the question file: `exact-name` and `callers` are direct, the rest is in plain words. In the dry run all 30 plain-word questions reached the scout, and so did 1 of the 6 direct ones. The tool's own "plain words" row counts by path and so holds 31; the marks here are counted on the 30, and direct questions are reported apart.

**Order and money:** old, new, new, old. A third pair (new, old) only if what is spent by then plus its caps stays under $1.95. Caps: $0.40 for the 36 questions and $0.06 for the 4 without an answer, each run; at most $0.05 for checking that the model answers. A call without a reported price counts as the most it can have cost. No run is repeated or left out because of its result. If a call fails, the question counts as the tool answered it.

**A plainly wrong key** is neither repaired nor dropped. It counts, and is named by its id in a second table worked out afterwards.

**No answer in the project:** right means that the scout was used and no range is shown.

**Misses of NEW**, for each required range not found, the first that is true:

1. lost before the scout was asked: the pieces in its list hold less than half of the range (counted apart: the file was in the list, or not);
2. in the list, not chosen: no pick touches the range;
3. chosen with too few lines: the picks as the scout gave them hold less than half of it;
4. cut away by the check of the picks;
5. cut away by the budget.

Ranges of a question whose call failed are counted apart.

**Chance:** the 30 questions are drawn anew 10,000 times, runs averaged; the middle 95% is reported, also for the difference between NEW and OLD on the same draws.

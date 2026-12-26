# Blind test of `hfy find` with guessed words: rules, fixed before any search is run

Written before the first run of the search and before the first call to a model. Nothing here is changed after results are seen.

## Compared
- **OLD** = `cfcd22b` (main). **NEW** = `2756f3d379348b068bb99b7f88dee04d446582b8`. No product code is changed.
- Questions and keys: `evals/find-new-2` of `origin/labels/find-new-2`, sha256 as in `docs/results/FIND_NEW_2_SET.md` (checked, both match). 40 questions: 30 plain, 10 direct (kinds `exact-name`, `callers`). 103 required ranges. Six projects at the commits named there.
- Budget 2,500 tokens. Scout: `claude -p` with `haiku` (no `config.json`). Kept answers off: every question of every run gets an empty layer of its own. Indexes are built beforehand, one set for each version.

## Marks (set by the owner's side; not to be changed)
NEW goes in if **all** hold, on all 40 questions together, mean of the runs:

| mark | how it is counted here |
|---|---|
| places found at least 8 percentage points above OLD | found ranges / 103, mean of the runs |
| precision at least 65% | tokens shown inside a required range or within 10 lines of one / all tokens shown, over all questions of a run; mean of the runs |
| at most 1 cent for a question | NEW: price of a run / 40, mean of the runs (the dearest single question is shown too) |
| median time at most 2 seconds above OLD | median over the 40 questions of the time of `find`, for each run; mean of the runs |

Real goal, reported apart and not a mark: 80% of the places found.

## What counts
- **Found** (a place): at least half the lines of a required range are shown (`isFound`, `bench/score.ts`).
- **Right file**: at least one required file of the question is shown.
- A question that does not reach the scout counts with what the tool prints then.
- **In the list, not chosen**: the range is not found, and the pieces sent to the scout hold at least half of its lines. **Never in the list**: they hold less than half (a question that never reaches the scout included). Ranges chosen but lost later (too few lines, check, budget) are counted apart.
- **Range of the gain**: the 40 questions drawn anew 10,000 times, runs averaged; middle 95%.

## Running
- A runner after `bench/find.ts` of `origin/test/find-new` (same calls of `find`, same scoring functions). It differs only in that it runs three questions at a time, each in one of three processes, and keeps what is needed for the counts.
- Order: old, new, old, new, old, new; one run after another. Three questions at a time at most, the same for both. Questions in the order of the file.
- **Money:** at most $1.40 of Haiku in all, counted call by call. A call without a reported price counts as the most it can have cost. The third pair runs only if the money spent so far plus 1.15 times the dearer of the first two pairs is at most $1.40; otherwise it is dropped for both.
- No run and no question is repeated because of its result. If a call fails technically (the program errs, ends or gives no answer in time), the question is asked once more, the second answer counts, and both are reported. An answer that came but can not be used is not such a failure.

## Key check before the first run
Every fourth question in the order of the file (4th, 8th, ... 40th: 10 questions) is answered by hand in the project with ordinary tools before its key is read, then compared. A key is changed only for a plain error (wrong lines), never because of a search result; any change is named and pushed before the first run.

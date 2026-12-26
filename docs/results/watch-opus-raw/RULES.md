# Watching Opus pick and search: rules, fixed before the first paid call

- **Study only.** Nothing under `src` changes. Search code: this checkout; `src/scout`, `src/index.ts` and `bench` are the same as at `baaeff3`, the code of the stored rounds.
- **Questions:** the 30 plain ones of `labels/find-new-2`, six projects at their fixed commits. 84 places; 32 were not on the list of round 1, 27 on neither list.
- **Model:** `claude-opus-5-6` through Claude Code. No other paid call.

## Part 1, the same list (`run.mjs pick`), one round

- Opus gets the texts of **round 1** (round 2 had other lists, as Haiku's own first answer differs from round to round). `lists.mjs` built them again from the stored first answers: in all 60 stored questions the pieces and the final ranges are the same as the stored ones; sizes and sums (sha256) are in `lists.json`.
- Haiku got the list as the second message of a conversation: first the question for names, its own answer, then the list. Opus gets the same three texts. `sent.jsonl` is what left Claude Code in the dry run: the same bytes in all 30.
- The answer goes through hfy's own check, cutting (2,500 tokens) and, if it is not usable, hfy's own one repeat.
- **What differs:** thinking can not be switched off for Opus, so it thinks at effort "medium", the effort that Haiku's calls had too; Haiku did not think. Claude Code's own frame around the texts names another model and is a little shorter for Opus. The answer, thinking included, may be 16,000 tokens long. The calls do not store the text for later (cheaper); hfy's time limit is not applied.

## Part 2, free search (`run.mjs free`), once each

- Only the tools Read, Grep and Glob, in a folder with nothing but the project (no history). The view of the disk holds no checkout of hfy, no questions, no keys, no lists and no records of other conversations; the tools also refuse paths outside the folder.
- It answers with at most 8 ranges of at most 120 lines, by the same words about what belongs as in hfy's instruction. No cutting to 2,500 tokens; the tokens are reported.
- Limit for one search: $0.35, which Opus sees. If it is used up, Opus is told once to answer from what it has seen; that is part of the search, not a repeat.
- **Order** (`order.json`): first the 15 questions with a place on neither list, then the 2 with a place that one list missed, then the 13 others; whole projects within each group. If money is left after all 30: plain questions of `labels/find-new`.

## Money

At most $12.00 for all calls, trial included; the runner stops at $11.70. Before a call it sets aside the most the call can cost (part 1: two bytes for a token, plus the longest answer; part 2: $0.80, which is the limit, one last turn that passes it and the closing answer). A call without a price keeps the full amount. If another call is still running it waits; if none is, it stops. What was not asked is named.

## Repeats

Only a technical failure (the call itself ended in an error) is asked once more, and named. No repeat because of a result. If the runner breaks off, only questions without a stored answer are asked.

## Judging

`score.mjs`: `isFound` and `precisionOf` of `bench/score.ts`, all places in one sum. With the stored round in place of Opus it gives the old figures (48.8% and 40.2%). Ranges: questions drawn anew, both sides of a question together.

- **PICKER** holds if Opus takes at least 10 points more of the listed places than Haiku in round 1 (same text) and the 95% range is above 0.
- **LIST** holds if the free search finds at least 10 points more places than Opus with the list, on the same questions, and the range is above 0.
- Both: `BOTH`. Neither: `UNCLEAR`.

## Before the paid run

With a stand-in, no money: a full run of both parts; dear calls (stopped by itself at $11.34) and calls without a price ($11.20); calls that fail now and then (asked once more). Then one paid trial of each part on questions of our own about hfy itself. If it shows that the runner does not work, only the runner is repaired.

## Added after the 30 questions, before the first paid call on set 1

All 30 were answered for $6.89, so the rest goes to plain questions of `labels/find-new` (`SET=1`; five a project), counted apart from set 2 and not part of the verdict:

- `sqlite-utils`, `miniflux`, `jsoup` (the projects of that set on which the order of the list was *not* built): one round of hfy as it is (Haiku, as nothing is stored there for the new order), then Opus on the same texts, then Opus free.
- `actual`, last: hfy with Haiku and the free search, if the money reaches.
- Two more paid calls of Haiku for each question, about 0.7 cent; the ledger and the limit of $11.70 are the same.

**Runner repaired once, after set 1:** in one question of `miniflux` Haiku's first answer had not been usable and hfy had asked it again, so two texts came before the list; the runner knew only one and stopped before any paid call. It now lays down both. The empty row was taken out and that question was asked for the first time.

**Added at $10.43:** `lobsters` (Ruby, a language not yet in the base): hfy with Haiku and the free search, five questions. After that the rest is too small for another whole project and is not spent.

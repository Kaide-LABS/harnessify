# The writing limit: first test

## In plain words

**The limit does not save money. Leave it off.** Claude (Sonnet 5.6) did six programming jobs, twice each, in three ways: with one free sentence ("Write the least code that does the job well."), with the limit, and with both.

| Mean of 12 sessions | Free sentence | Limit | Limit and sentence |
|---|---:|---:|---:|
| Cost of a session | $0.32 | $0.41 | $0.43 |
| Hidden checks passed | 97.6 % | 93.6 % | 88.3 % |
| Code written, against the sentence | | 4 % more | 7 % less |

- **Does it make Claude write less than the free sentence?** Alone, no. With the sentence, 7 % less, but only because parts of the job were missing. In sessions that delivered as much as the sentence did, the code was no smaller (8 % and 3 % larger; worked out afterwards).
- **Less than the free rules (Ponytail)?** Not tested, see below.
- **Is the work as good?** No. In 4 of 24 limited sessions Claude's complete first draft was refused as too large. All four times it then **left out things the request asked for**, such as a whole command. It said so openly. With the sentence alone nothing was left out.
- **Cheaper or dearer?** Dearer: 27 % with the limit, 35 % with both.
- **What to switch on now?** Only the free sentence. It was not compared with no instruction at all, so its own worth is not shown.

**Why.** Claude's estimate was about the size it writes anyway, and all 24 sessions ended above the budget (about half of it). What the limit did was refuse finished work or send it back, and both cost money.

**By the table of 12.8** (M1 and M4 both fail on size): change how the limit is told, with four size classes in place of a number, then test L and LS again. For M6 and M7 it names fewer refusals and no send-backs. I would first remove the advice to "leave parts out" from its messages: Claude followed it.

## The marks

| Mark | Result | |
|---|---|---|
| M1 limit against sentence, size | 1.04 (≤ 0.85); with comments 1.03 (≤ 0.90) | **failed** |
| M2, M3 Ponytail | arm not run | not decided |
| **M4 both against sentence, size** | 0.93 (≤ 0.90); with comments 0.92 (≤ 0.95) | **failed** |
| M5 quality | asked only if M1 or M4 passes. Limit −0.04: would have passed. Both −0.09: would have failed (≥ −0.05) | not asked |
| M6 refusals, 24 sessions | 4 refused, 0 used all up, **8 sent back** (at most 4) | **failed** |
| M7 cost, both ÷ sentence | 1.35 (≤ 1.00) | **failed** |
| M8 estimate ÷ size | median 0.91; 100 % within a factor of two | passed |
| M9 dense code | 5 sessions against 3 (at most 2 more) | passed |
| M10 plan in the same step | 24 of 24 | passed |

Without a mark (limit, both): written tokens +31 %, +33 %; all files with tests +7 %, −1 %.

## Money

**$15.36 of 53** at list price for the tested sessions: pilot $1.52 (5 sessions), scored $13.84 (36, all valid, none repeated). My own work: about $10, an estimate.

## What went wrong

- **Ponytail (P, LP) was left out** by your rule. Its hooks also write files into Claude Code's settings folder, and it loads a module that keeps a cost table.
- **Three hidden checks are bad.** Two rest on unclear sentences of mine, one on how I imitate Bash. They failed in all three ways alike, so they do not shift the comparison, and stayed as they were.
- **My harness:** one pilot session was wrongly called invalid and repeated. A filter damaged some saved transcripts; they were written again from the originals. The pilot note was committed a minute after the scored runs began, and sessions 19 to 36 were pushed only at the end.
- **A fault in the limit, not repaired:** it does not notice tests switched off with `{ skip: "…" }` in Node. One session did that for the parts it left out.
- **Code written by the shell is never refused,** only sent back, so what the limit does depends partly on chance.

Checked by hand: seven sessions, the odd ones first. Rebuilt from the saved files, all gave the same size and checks.

## What this test cannot show

- **It is small.** A limit that really saves 10 % would miss M4 about half the time. The 7 % could be chance, and so could part of the loss of quality: nearly all of it comes from two of six tasks (`split`, `rooms`).
- **Cost:** by the spec only about 27 % or more is seen reliably, so 27 and 35 % are near the edge. But the limit was dearer in 11 of 12 task comparisons.
- It holds for this model at medium effort and jobs of 2,400 to 4,800 units. Most checks passed in every way, so small losses would not show.

**Not tried:** Ponytail; no instruction at all; Opus; `refuse_at: "budget"`; small jobs; whether later sessions gain from smaller code.

Plan: [TEST_PLAN_1.md](TEST_PLAN_1.md). Numbers: `bench/writing-limit/results/score.txt`; records and transcripts in `results/paid/`.

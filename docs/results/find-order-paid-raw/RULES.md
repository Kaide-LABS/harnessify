# Paid test of the new order of the search: rules, fixed before its first paid call

- **Code:** `baaeff3` (branch `review/find-order`), unchanged. **Model:** the cheap one that `hfy find` asks by itself (Haiku through Claude Code, no thinking). No other paid call.
- **Questions:** set 2, all 40 of `labels/find-new-2`, **two rounds**, budget 2,500, three at a time, a fresh layer for every question (kept answers off), indexes built beforehand, the projects at the commits of the set.
- **Scoring:** `isFound` and `precisionOf` of `bench/score.ts`, as in `find-fast-test-raw`. Before: `find-fast-test-raw/fast-1.jsonl`, one round: 54.4% and 35.9%.

## The marks (the owner's; they do not move)

Over both rounds together, on all 40 questions: **right places at least 60% and precision at least 50%.** Both must hold.

- **How the rounds are joined:** all in one sum. Places: found in round 1 plus found in round 2, of 2 × 103 = 206; so at least 124. Precision: tokens that belong in both rounds, of all tokens given in both rounds. No mean of means, no better round, no place counted as found because one of the two rounds had it. The unrounded figure is compared.
- **Judged once**, on all 40. The 34 questions without livebook (the like-for-like set of the test before) are reported beside it and decide nothing.

## Money

- At most $0.60 for all real calls, the trial included, by the reported costs. The runner stops at **$0.58**: before each call it sets aside the most that the call can cost (all input at the double price for storing, 8,000 tokens for Claude Code itself, twice 4,000 tokens of answer) and refuses the call if that would pass $0.58. A call without a price keeps the full amount. After one refusal nothing more is asked.
- **Order:** round 1 whole, then round 2; in each, whole projects: fineract, medplum, atuin, ntfy, kanboard, livebook.
- **If the money does not reach:** a project counts only if it is finished in both rounds; the others are named. The marks are for all 40 questions in both rounds, so in that case they are **not** met, whatever the figures say.
- The provider may count the first request of a question in round 2 cheaper, because it saw the same text in round 1. So cents are given for each round; round 1 is the honest price.

## Repeats

- Only a technical failure of the scout (the call itself ended in an error) is asked once more, and named. The second answer counts, also if it fails again: then what `hfy find` shows without the scout.
- An answer that came but could not be used ("no valid range", "no usable answer") is the model's own result and is not asked again.
- If the runner itself breaks off, only questions without a stored answer are asked.
- No repeat because of a result, no second variant, nothing tuned on this set.

## Before the paid run

- With a stand-in for the model, without money: a full run of 80; a run with dear calls and one with calls without a price (both stopped by themselves, at $0.576 and $0.574); a run in which the program dies now and then (asked once more, named). The scorer gives 54.37% and 35.92% for the stored round, as before, and 100% for the key itself.
- Then one paid trial question on hfy's own code, outside the set. If it shows that the runner does not work, only the runner is repaired.

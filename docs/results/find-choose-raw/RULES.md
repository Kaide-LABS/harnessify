# Final test of the better choosing: rules, fixed before its first paid call

- **Code:** `b7100a8` (branch `feat/find-choose`), frozen. Beside it, and deciding nothing: `ae8f82a` (main before the change). **Model:** the cheap one that `hfy find` asks by itself (Haiku through Claude Code, no thinking). No other paid call.
- **Questions:** set 3, all 40 of `labels/find-new-3`, pushed before the search ran on any of its projects. New code **two rounds**, old code **one round**, budget 2,500, three at a time, a fresh layer for every question (kept answers off), indexes built beforehand, the projects at the commits of the set.
- **Scoring:** `isFound` and `precisionOf` of `bench/score.ts`, as in `find-order-paid-raw`.

## The marks (the owner's; they do not move)

Over both rounds of the new code together, on all 40 questions: **right places at least 60% and precision at least 50%.** Both must hold.

- **How the rounds are joined:** all in one sum. Places: found in round 1 plus found in round 2, of 2 × 110 = 220; so at least 132. Precision: tokens that belong in both rounds, of all tokens given in both rounds. No mean of means, no better round, no place counted as found because one of the two rounds had it. The unrounded figure is compared.
- **Judged once**, on all 40. Kinds, projects, the list and the old code are reported beside it and decide nothing.

## Money

- At most $0.80 for this test, trial question included, and $1.50 with the trying out ($0.626), by the reported costs. The runner has three parts that can not use each other's money: trial $0.02, new code $0.52, old code $0.24; and it stops at $1.48 in all. Before each call it sets aside the most that the call can cost (all input at the double price for storing, 8,000 tokens for Claude Code itself, twice 4,000 tokens of answer) and refuses the call if that would pass a limit. A call without a price keeps the full amount. After one refusal nothing more of that part is asked.
- **Order:** new round 1 whole, new round 2, then the old code; in each, whole projects: paperless, navidrome, vaultwarden, bookstack, jellyfin, directus.
- **If the money does not reach:** a project counts only if it is finished in both rounds; the others are named, and the marks are then **not** met, whatever the figures say. An old round that is not whole is not compared.
- The provider may count text cheaper that it saw shortly before. So cents are given for each round; round 1 of the new code is the honest price.

## Repeats

- Only a technical failure of the scout (the call itself ended in an error) is asked once more, and named. The second answer counts, also if it fails again: then what `hfy find` shows without the scout.
- An answer that came but could not be used ("no valid range", "no usable answer") is the model's own result and is not asked again.
- If the runner itself breaks off, only questions without a stored answer are asked.
- No repeat because of a result, no second variant, nothing tuned afterwards.

## Before the paid run

- With a stand-in for the model, without money, on set 2 and not on the new questions: a full run of the new and the old code; a run with calls so dear that it stops by itself; a run with calls without a price. The scorer gives 100% for a key itself.
- Then one paid trial question on hfy's own code, outside the set. If it shows that the runner does not work, only the runner is repaired.

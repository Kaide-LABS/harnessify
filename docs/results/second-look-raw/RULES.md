# Final test of the second look: rules, fixed before its first paid call

- **Versions:** the new code `623587a0529645c6794eb2979f219a6025ab7ad7` (branch `feat/second-look`), frozen; `choose` = `b7100a8` (`feat/find-choose`); `main` = `ae8f82a`. **Model:** only the cheap one that `hfy find` asks by itself (Haiku through Claude Code, no thinking).
- **Questions:** all 40 of `labels/find-new-4`, written by a helper that knew nothing of the change, and pushed before the search ran on any of its projects. Budget 2,500, three at a time, a fresh layer for every question, indexes built beforehand, each version with an index of its own.
- **Scoring:** `isFound` and `precisionOf` of `bench/score.ts`, as in the tests before.
- **Projects that no model knows:** those marked so in the README of the set: `aspen`, `omini`, `clash` (made after September 2026).

## The marks (the owner's; they do not move)

1. **Over both rounds of the new code together, on all 40 questions: right places at least 60% and precision at least 50%.** Both must hold, unrounded. All in one sum: places found in round 1 plus those found in round 2, of twice the places; tokens that belong, of all tokens given. No mean of means, no better round. A round that is not finished means MISSED.
2. **Beside it, whether the new code finds more places than `choose`,** all rounds of each in one sum. Range: the 40 questions drawn anew 5,000 times, all rounds and versions of a question together. `YES` if the 95% range of the difference lies above 0; `NO` if the new code does not find more; otherwise `UNCLEAR`.

Judged once. Kinds, projects, `main`, the list and "new, first" (the same answers of the new code counted without the second look, free) are reported and decide nothing.

## Money

- At most $1.10 for this test, trial question included, by reported costs; with the trying out ($0.8658) at most $1.98. Parts: trial $0.02, new $0.56, `choose` $0.25, `main` $0.25. Before each call the most it can cost is set aside, and the call is refused if that would pass a limit. A call without a price keeps the full amount. After one refusal nothing more of that part is asked.
- **Order:** new round 1, new round 2, `choose` round 1, `main` round 1. A second round of `choose` follows only if what is left of the $1.10 is at least 1.3 times what its first round cost, and after that one of `main` by the same rule. A round that is not whole is not counted.

## Repeats

- Only a technical failure of the scout (the call itself ended in an error) is asked once more, and named; the second answer counts. A second look that fails is not repeated: that the first picks stand then is what the code does.
- An answer that could not be used is the model's own result. If the runner breaks off, only questions without a stored answer are asked. No repeat because of a result, no second variant, nothing tuned afterwards.

## Before the paid run

With a stand-in, without money, on set 2: all three versions; calls so dear that the runner stops by itself; calls without a price. Then one paid trial question on hfy's own code. If it shows that the runner does not work, only the runner is repaired.

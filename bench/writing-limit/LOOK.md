# The look: is a good number worth anything?

Written and pushed before the first paid session. After this commit no rule, text or number changes. It carries out sections 2 and 3 of `docs/token-limit/SPEC.md` at commit `8109d64` (branch `plan/token-limit`); where this page is silent, that one holds. Texts and numbers stand in [look.mjs](look.mjs), the rules in [look-score.mjs](look-score.mjs), the runner is [run.mjs](run.mjs).

**Four ways,** Sonnet 5.6, Claude Code 2.1.358, six jobs (complete, dbcli, sheet, cron, split, rooms, in this order), one session each: **S** the plain sentence, medium effort. **O** text A with the best number, medium, with a countdown. **W** the sentence, low. **X** text A, low.

**Rules.** Money is the geometric mean over the six jobs of dollars against S in the same block.

| | Passes when |
|---|---|
| Money, O | at most 0.85 |
| Money, W and X | at most 0.90 each |
| Quality, all three | no hidden check fails that S passed in this block or in one of its two sessions of the first test; no test removed or skipped; tests written wherever S wrote some |

Fewer than six whole blocks: no verdict. What each result leads to is the table of the spec; `look-score.mjs` prints it.

**The three calls for cents.** O is not run if call 1 gives no figure, a first figure of 60,000 or more, or a further one 5,000 or more lower than the one before. Call 3 reads the start "too" if at least half of its first request came from the cache; if not, O also gets the figure with its start (what O's warm-up wrote to the cache, at 4 dollars a million, added to every job).

**Money.** Cap 12 dollars at list price for everything in `results/look`, the calls and repeated sessions included. A block starts only if the money spent, 6 times the job's old cost and 0.30 fit; a session only if the money spent and 1 dollar for each running one and for itself fit.

**Where the spec leaves a choice, fixed now**

- "Tests skipped" is seen in two ways: the finding of `hfy-limit measure`, and more skipped cases than at the start when the project's own tests are run once afterwards. The first test showed that the finding alone misses `{ skip: … }` in Node.
- "Test cases" are the cases that this run reports, less those of the start. "Test tokens" are the units of test code of `hfy-limit measure`.
- "Tests written" means at least one unit of test code added.
- A refusal of the model, an early stop and a session at its cap count. An error of the connection, a wrong model, effort or text, a helper, a hook, or a trace of the hidden files is a fault: repeated once, and named.
- The three calls run in the box of `rooms`, one after the other.
- The countdown can not be read back from a session record. That it was sent is shown by the dry run; in the paid sessions the size of the first request and what it reads from the cache are saved, and call 1 asks the model.

**Before any money** ([look-checks.txt](results/look-checks.txt)): the dry run in the real Claude Code against a stand-in showed for each of the 24 sessions the right text, effort and countdown in every request, `Agent` absent and all figures saved, and a stop at a made-up cap of 5 dollars. The canary noticed every session given out for one of another way. The hidden checks, this repository and the other sessions can not be found from inside the box.

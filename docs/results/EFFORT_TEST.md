# Low effort first, high effort only after a failure: the result

**In plain words.** Not proven, so there is nothing to switch on. Claude Opus 5.6 did the same 12 real repairs three times each at its normal setting (medium effort) and at low effort. Both did all 36 jobs correctly. Low effort cost 9 percent less, 66 cents a job instead of 73; the mark was 30 percent. The second try at high effort was never needed, so how well that rescue works stays unknown.

**When to use it.** For small, clearly described repairs low effort did no harm here, but it saves cents. For large, unclear or risky work this test gives no reason to leave the default.
**Setting.** Leave Claude Code as it is. To try low effort for one session: `claude --effort low`. We know of no switch for "again at high effort after a failure"; it would have to be built, and this result does not justify that.

| 36 jobs each | medium (default) | low | ladder (low, then high if failed) |
|---|---|---|---|
| solved | 36 | 36 | 36, with 0 second tries |
| dollars per job = per correct job | 0.725 | 0.658 | 0.658 |
| ratio to medium (95 % interval over tasks) | 1 | 0.907 (0.837 to 0.991) | the same |
| tokens written by the model, per job | 11,021 | 9,972 | the same |
| tokens read from the store / newly stored, per job | 303,117 / 55,546 | 248,430 / 51,097 | the same |
| steps / minutes per job | 8.0 / 8.0 | 7.4 / 6.4 | the same |

**Marks**, fixed before the runs. Pass: at most 0.70 and no fewer solved. Stop: above 0.95 or 3 fewer solved. Result: **0.907, not yet proven**. By repeat: 0.77, 0.97, 0.99, so most of the saving comes from the first repeat.

**Where the money goes.** Storing what the agent reads costs 41 cents of a low job and 44 of a medium one. The model's own writing costs only 20 and 22 cents.

**Without the hidden check.** Only the project's older tests could then call for the second try. No low run failed, so whether they would notice a failure is **unknown**. They gave a false alarm in 3 of 36 good low runs, all in task h1, where the request itself changes a wording that an old test fixes. Paying for those 3 needless tries (price estimated) brings the ladder to about 0.96 of medium, beyond the stop mark.

**Money.** Tested sessions: **50.98 dollars** at list price (74 sessions, 2 of them smoke runs for 1.18; none invalid; cap 60). The session that led the test: about 7 dollars, estimated.

**What so small a test can not show.** Zero failures in 36 still allows a true failure rate of about 8 percent, or more. Harder work, where effort should matter most, is missing: only fixes of 4 to 150 changed lines from two related projects were drawn, and the requests name what the hidden tests need, so they are clearer than many real ones.

**What went wrong.** My free test runs loaded the machine early in repeat 1; this can have changed minutes, hardly money. My script first lost some tokens and minutes of sessions that reported in two parts; corrected from the records, the money was always right. For the old tests, a failure was tried again with the whole suite and not alone as planned, because the test report does not name the file.

**Read by hand:** h2-M-1, h0-L-2, h3-L-2, k3-M-1, h1-M-3 (the dearest, the cheapest and two odd ones). All were real repairs with their own tests; the dear ones spent their money on extra checking, at low effort too. I found no run that got at the later history or the hidden tests.

**Not tried:** high effort, harder jobs, long sessions, helpers, other models.

Plan: `EFFORT_TEST_PLAN.md`. Tasks and numbers: `docs/effort-test/`. Scripts: `bench/effort/`.

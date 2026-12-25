# Second review of `hfy cost` (branch `feat/hfy-cost`, commit 5dc031f)

All five blockers of the first review are gone. I found no new one. Made-up records, list prices.

## Blockers

None. The five old ones, with my own records:

| old fault | what I got now |
|---|---|
| Pictures counted by data length | three screenshot reads, then 50 requests: helper (likely) -$0.015; with text results of the same size -$0.013 |
| Helper removes a break | two test runs at 200,000 tokens: -$0.38 ten seconds apart, -$0.77 two hours apart |
| Failed typing tries free | 10,000 tokens of code: -$0.035 / $0.093 / $0.206 (bad / likely / good), equal to my hand sums |
| "Easy" carried over | "fix the typo", then a password migration, no commit: $0.33 of $0.74; the migration is not counted |
| Wrong label on model switches | now "restarts would still save" $0.00; not switching $0.70 (the switches cost $0.72) |

## Fix later

- CONFIRMED: the unpriced limit (5%) looks at all work only. Largest session priced, the rest 97% on an unpriced model: the "without largest" column still prints shares (99.4%) and R1 says "not met". The "NOT counted" line does show.
- CONFIRMED: no test notices if the R1 pass mark uses the free note instead of the paid one, or if the shortening marker in a record is ignored (most shortenings are also seen by size).
- CONFIRMED: a negative total reads "might save -7.6%". Say "might cost more".
- SUSPECTED (real record format not looked at): any other text the agent itself writes as a user record, such as a background task notice, counts as your message. It would start a "job" and could change "easy".
- Known and unchanged: a very long command of repeated "git " or "node " is slow.

## Checked

- Full suite, first run (machine load about 9): `# tests 758`, `# pass 727`, `# fail 1`, `# skipped 30`. The failure was a time limit in `src/runs.test.ts` (1250 ms). That file and `src/adapt` are the same as on `main`. Alone: 3 tests, 3 pass. Second full run: `# tests 758`, `# pass 728`, `# fail 0`, `# skipped 30`.
- Cost tests alone: `# tests 33`, `# pass 33`, `# fail 0`, `# skipped 0` (Python comparison ran).
- `bench/cost_damage.mjs`: 26 of 26 noticed. My 8 damages: 6 noticed (3 only by the Python comparison), 2 missed (above).
- By hand, equal: one answer in three lines, resumed file, sub-agent, Haiku either side of 100,000, unknown model, broken lines, change of model, pauses under and over an hour, both storing times, total $1.3604; shortening and restart after a break (-$0.38; $1.25 free note, -$0.43 paid).
- 200 new made-up sets: Python differs in 0; no planted word in text or JSON; bad ≤ likely ≤ good in every replay; "together" at most 23% of cost.
- Hostile session, project, tool, model and file names and wrong options: nothing shown. Folder unchanged; `strace`: no network, no write, delete or rename. A pipe closed early prints nothing.
- Windows line ends give the same JSON; the Python comparison reads a `cost.json` with byte-order mark and Windows line ends.
- 403 MB, 150,000 requests, with pictures: 7.1 s, 492 MB.
- Online, last code commit `ee5892a`: the "unit tests" run shows "failure", but every job that got a machine passed; the macOS job was cancelled without one. The repair report says this correctly.

## Not checked

No real records, so R0 (the check against the earlier $1,041 look) is still open: do it first. No Windows or macOS machine. Type check. `--watch` beyond one line. `--since` by hand. Whether fast-mode requests are dearer than the price file says. Whether the time-limit test also fails on `main` under load. No paid tool was started.

All savings remain sums on paper with chosen bad, likely and good values.

MERGE VERDICT: YES

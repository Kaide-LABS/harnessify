# The paid proofs P1, P2 and P3: how to run them

**Know this first**
- **P2 will probably miss its mark for price and time**, a tenth above today's. By stored prices I expect about a fifth more for the contents (and a third wait), and about 40% more for the doubled list. P2 can be left out; P3 does not need it.
- **P1 will be close:** I expect 4,400 to 4,900 tokens fewer; 4,000 are asked for.
- In P3, Claude runs commands as your user without asking. Use an account with nothing private in it.

**You need** Linux, Node 22.18 or newer, git, bash, python3, `script`, `pkill`, 3 GB, and a signed-in `claude`. Use an ordinary terminal: inside an AI tool `--pay` is refused.

```bash
git fetch origin && git worktree add --detach ../hfy-test origin/build/proof-kit && cd ../hfy-test
git merge -m test origin/build/lean origin/build/job-check origin/build/contents
W=$HOME/hfy-push; P="node --no-warnings bench/push/push.mjs"
$P prepare --work $W      # free, about 5 minutes
$P p1 --work $W --pay
$P p2 --work $W --pay     # may be left out
$P p3 --work $W --pay
$P report --work $W --pay # free
```

Without `--pay` a stand-in answers and nothing is paid. **To stop,** press Ctrl-C once and wait. **To go on,** also after a usage limit or a crash, type the same line again; finished runs are not paid again. Keep `$W`: the ledger is in it.

| | what runs | most it may cost | passed if |
|---|---|---|---|
| P1 | 8 starts, with and without lean | $0.50 | at least 4,000 tokens fewer each time, no warning about the entries |
| P2 | contents against the doubled list on the used set 4, then the better one against today's search on 40 new questions | $0.60 + $1.20 | at least 3 points more places, picks at most 3 points less right, time and price at most a tenth more |
| P3 | 2 new jobs, 2 rounds, 4 arms: 16 runs, three at a time | $5.40 | **lean:** right as often as today's search, at most two requests more, not dearer. **`--check`:** right as often as plain Claude Code at low effort and as search + lean, and a tenth cheaper than both for a job done right |

**Together $7.70; nothing starts that could pass $7.80.** Each run has $0.60 set aside and Claude Code is told to stop at $0.50. A last request can go over that, so the total can end slightly higher. These are list prices; a subscription pays with its usage limit.

**Stop rules in the code** are those of the plan. If lean saves under 4,000 tokens, P3 runs without it. I added one: P2 ends after half of the new questions if the price is over by 30%.

**Changed from the plan:** P1 asks Sonnet, not Opus. Claude Code 2.1.358 sends both the same tool descriptions, and eight cold starts with Opus could cost about $0.65.

**Tried, all free:** 24 tests of the limits and stop rules; P1, P2 and P3 on the real projects with stand-ins; P1 and one job of P3 with the real Claude Code and a made-up service. Versions: lean `78d7b2c`, job-check `d41a8ef`, contents `a6adf7c` (later commits there are only reports and guides).

**Not certain**
- No real sign-in was used. If that fails, it shows at the first start of P1.
- What a job costs is an estimate. If runs average over $0.32, the money ends before the 16th, and P3 is not passed.
- Two jobs can sink an idea, not prove it. One author wrote questions, keys and checks.
- Online tests of the last code commit, 20 minutes after the push: all Linux parts green, none failed, but 15 Windows and 3 macOS parts were not finished, most still without a machine. They do not run the tests of `bench/push`; those ran here, on Linux.
- Runs are not walled off. One that comes upon a hidden check or another run counts as wrong and is named.

READY TO RUN: YES

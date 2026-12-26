# A faster `hfy find`: nothing passed, the old way stays

**The practice questions could not be used.** They are only on `labels/v1`, which this job must not open. So no change could be kept by the agreed marks (`FIND_FAST_MARKS.md`, pushed before the first paid run). I measured on 11 substitute questions with 36 places instead, written from Django's source before any run. **There too, nothing passed all four marks.** The scout is asked exactly as in `b0c4662`.

**Final code commit: `8144e06`.** New in it: a line that shows the time, and one needless wait less.

## Where the time goes (old way, 77 questions in 7 runs, in the cloud)

| | share of the time | for a call, median |
|---|---:|---|
| the model | 84% | names about 2.2 s, picks about 4.6 s; **84% of the tokens written are thinking** |
| the program's start and end | 15% | 0.6 s; about 0.4 s of it is Claude Code's own side traffic (telemetry, settings from the net) |
| plain code | 1 to 2% | 0.1 s for a question, and 0.1 s to start hfy; the first index of Django took 2.5 s |

## Every run (old and new in turn; 36 places, right file of 11; cost in dollars)

E = effort low, for names (n) or picks (p). Q = side traffic off. S = short system prompt of our own. D = "answer at once", for names or picks.

| run | way | places | right file | precision | median / slowest, s | cost |
|---|---|---:|---:|---:|---:|---:|
| 1 | old | 25 | 11 | 85.7% | 8.1 / 10.0 | 0.049 |
| 1 | En Ep | 25 | 10 | 81.6% | 5.8 / 10.1 | 0.045 |
| 2 | old | 26 | 11 | 86.0% | 7.7 / 11.0 | 0.040 |
| 2 | En Ep Q | 24 | 10 | 90.3% | 5.5 / 9.7 | 0.049 |
| 2 | En Ep Q Dn Dp | 23 | 10 | 83.3% | 3.5 / 8.1 | 0.047 |
| 3 | old | 26 | 11 | 82.6% | 8.5 / 11.2 | 0.036 |
| 3 | En Ep Q S Dn Dp | 22 | 10 | 92.6% | 3.4 / 6.2 | 0.047 |
| 3 | Q S | 27 | 11 | 88.6% | 6.5 / 7.3 | 0.048 |
| 3, 4, 5 | Ep Q S Dp | 26, 24, 22 | 11, 11, 10 | 95.4, 87.7, 91.5% | 5.2, 5.0, 5.2 / 6.7 | 0.111 |
| 4, 5 | old | 29, 24 | 11, 10 | 87.1, 81.5% | 7.8, 8.4 / 10.3 | 0.077 |
| 4, 5 | Ep Q S Dn Dp | 23, 20 | 11, 11 | 89.4, 86.6% | 4.7, 5.4 / 7.6 | 0.066 |
| 6, 7 | old | 25, 25 | 11, 10 | 82.6, 84.9% | 8.3, 8.4 / 10.6 | 0.078 |
| 6, 7 | **Q S Dn** | 26, 25 | 11, 11 | 85.2, 85.5% | 5.7, 6.3 / 8.7 | 0.082 |
| 6, 7 | Q S Dn Dp | 23, 24 | 10, 11 | 75.7, 88.6% | 5.6, 4.8 / 8.9 | 0.064 |

- **Nearest: Q S Dn.** 51 of 72 places against 50, no file lost more often, but only 30% faster. Ready as `find-fast-raw/nearest-candidate.patch`, not applied. It was the last of several tries, so partly luck perhaps.
- **Low effort costs places:** En lost a right file in 4 of 4 runs (the old way in 2 of 7); Ep with Q S Dp found 72 places against 79. Ways that had failed after one run were not run again.
- **One call instead of two:** without the names 14 of the 36 places reach the scout, with them about 30. Dropped without paying; names and picks in one answer or side by side fail for the same reason.
- **Q alone** also changes Claude Code's own system prompt a little, so it had to pass too. **Not tried:** a shorter answer format (only about 160 of 1,000 written tokens are the answer).

## Kept

- `hfy find ... --verbose` ends with one line about the time and the calls; `--json` holds it as `time`. Otherwise nothing is printed.
- A whole answer no longer waits for something the scout's program left behind: 6 s before in the test, under 1 s now, on Windows too. Whether this happens on the laptop is not known.
- **`claude.cmd` through `cmd.exe` is not the cause:** 62 and 95 ms, the program itself 64 and 87 ms (online Windows, two runs, a small test program). Unchanged.

## Tests

Types pass. Suite here, in three parts: 912, 873 pass, 38 skipped, 1 failed only while the parts ran side by side (`measure ... under 10 seconds`); alone it passes. The Claude Code tests pass. After it only a test was changed. Online, run 51959201362 on `8144e06`: 15 of 16 jobs green, among them the scout on Windows and macOS. The 16th, `check-skills` on macOS, never got a machine from GitHub (twice); it was started again and had no result when this was written. This change does not touch its code.

**Money:** $0.84 of $1, all Haiku 5.5, everything counted.

## Not known

- **The laptop.** Nothing here explains 17 to 23 s. Run there `hfy find "a new question" --verbose`: a large *start and end* points to the virus scanner or the network, a large *model* to the provider, three calls to an unusable answer.
- **The practice questions.** Someone who may open them can apply the patch and run `bench/find.ts` twice, in turn with the old way. The present wording was tuned on them, so even a pass says little about new questions.
- **Other projects.** Django only; I wrote the questions and tried the changes myself. From run 2 on, three questions ran at a time, old and new alike.

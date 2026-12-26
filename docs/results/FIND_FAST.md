# A faster `hfy find` with the cheap model: the mark is met, narrowly, and precision fell

**In short.** In the cloud a question now takes 2.6 s instead of 6.2 (median). It finds 54.7% of the right places against 56.6% before: 1.9 points fewer, 2 were allowed. The price is not in the mark: **precision fell from 50% to 36%**, because without thinking Haiku picks more generously (4.5 ranges for a question, not 2.7).

Branch `feat/find-fast-2`; the name `feat/find-fast` belonged to an older job and was left alone. Code tested with money: `4bb014d`. Final code: `b90e683`, which only repairs an old fault (several programs opening a new index at once got "database is locked"); stored model answers give the same results with it.

## What was built

- **Thinking off.** `MAX_THINKING_TOKENS=0` does nothing with Haiku 5.5, and `CLAUDE_CODE_DISABLE_THINKING` only leaves the field out, which means "think" (398 thinking tokens in a real call). What works is `thinking: disabled` in the request, through `CLAUDE_CODE_EXTRA_BODY`: **0 thinking tokens in all 61 calls** of the test. Seen with real calls: Claude Code 2.1.358; by the request alone: 2.1.200, 2.1.300, 2.1.352. The person's own variables stay as they are.
- **One process** for both turns, started once last time's index says that the model is needed. If it dies or can not do it: two calls as before.
- **Plain search:** git starts 3 times, not up to 10; folders are looked up once; the code without types is kept in the package's own folder.
- **Server:** git is not asked again where the project lies; an answer of the cheap model ends with the time line.

## Before and after (set 2, each question once; before = mean of three stored rounds with thinking)

| | 34 questions, like for like | all 40 |
|---|---:|---:|
| right places | 56.6 → **54.7%** (−1.9) | 47.3 → 54.4% (+7.1) |
| precision | 49.6 → **35.7%** | 48.3 → 35.9% |
| cents a question | 0.44 → 0.45 | 0.44 → 0.44 |
| seconds, median / slowest | 6.2 → 2.6 / 10.4 → 4.5 | 6.1 → 2.7 / 10.4 → 4.5 |
| first turn / second turn, s | 1.7 → 1.3 / 4.6 → 1.1 | 1.6 → 1.3 / 4.5 → 1.2 |
| start (waiting for the program), first / second, s | not stored → 0.34 / 0.03 | same |
| thinking tokens | not stored → 0 | same |

- **Mark: met** on both, as the rules set before the run ask. The gain on all 40 is not from speed: hfy reads Elixir since then, so livebook went from 0 to 53%.
- **Other changes on main play no part in the 34:** the stored model answers give the same lists and results in 102 of 102 cases.
- **Chance is larger than the difference.** One stored round differs from the other two by −4.7 to +4.1 points; drawing the questions anew gives −8.4 to +3.5. One round can not show that nothing was lost. fineract fell most (75 → 56%, 16 places).
- No variant was run: the mark is met, and Haiku 5.5 takes no limit of 200 thinking tokens.

## What each part saved

| | seconds |
|---|---|
| thinking off, with the second start gone (cloud, second turn) | about 3.4 |
| one start, begun early (online Windows, a stand-in that needs 1 s to start) | whole question 2.7 → 1.4, the plain part included |
| plain search (online Windows, 670 files) | 0.50–0.55 → 0.37 |
| server, a question by name (online Windows) | 0.16 → 0.075 |

Why the laptop's plain search is slow is only inferred: the same steps, on a slower machine. What is left is mostly searching and loading Node. The first turn's text counts again in the second at a tenth of the price; the cost of a question did not change.

**Money:** $0.19 of $0.35, all by reported costs: $0.014 for 7 trial calls, $0.178 for the test.

## Not shown

- **The laptop.** The mark of 8 s there is not measured. In an ordinary terminal, in the project where `hfy scout on` was typed, with a new question each time:

  ```
  npm install -g --allow-remote=root https://github.com/Kaide-LABS/harnessify/archive/refs/heads/feat/find-fast-2.tar.gz
  hfy find "how is a session renewed before it runs out" --verbose
  ```

- Whether an AI searches again more often now that answers hold more lines that are not needed. **Look at that before merging.**

**Online:** run 51992138614 on `b90e683`: 36 of 37 jobs green, Linux and Windows all; `check-skills` on macOS: got no machine. Raw data, rules and scorer: `find-fast-test-raw/`. `labels/v1` not opened.

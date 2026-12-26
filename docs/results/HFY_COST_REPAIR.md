# `hfy cost`: repair after the review

All five blockers and all "Fix later" points are repaired, and `main` is merged in. Every figure comes from made-up records at list prices. Last code commit: `ee5892a`.

## The five blockers (likely case unless said)

| fault, and the made-up case | before | after |
|---|---:|---:|
| Pictures counted by data length. Helper on three screenshot reads, then 50 requests | $0.772 of $0.801 | $0.004, as for text results |
| Helper credited with a break. Two test runs 2 hours apart (10 seconds apart) | $0.795 (-$0.375) | -$0.773 (-$0.378) |
| Notes of failed typing tries free. 10,000 tokens of code, bad / likely / good | $0.036 / $0.115 / $0.207 | -$0.033 / $0.093 / $0.144 |
| "Easy" carried over. "fix the typo", then a password migration | $0.586 of $0.586 | $0.322 |
| Wrong label. Two model switches costing $0.72 | "saved if you had never switched": $0.00 | "restarts would still save": $0.00; not switching: $0.70 |

PDF and other base64 blocks had the picture fault too. One more case turned up after the first repair: a tool server's file with no media type (400,000 characters: 100,002 tokens before, 1,602 now).

## The other points

- Shortening after a break now stores the old conversation again first: the review's "$1.21 saved" is a loss of $0.38 in the same kind of case.
- Helper and typing no longer both save the same code. No restart is charged on an already shortened request.
- A very long unbroken message no longer stalls the run. A price file with a byte-order mark is read.
- With more than 5% of tokens on models without a price, no shares or pass marks are given.
- "Asked N times" now says the model was called; a re-store within the hour is no longer a "break"; "do not switch model" is a range.
- Also charged now: the helper's own pauses and first-time storing, the extra request after a failed try, keep-saved reads in breaks that cost nothing, redoing the cheap explorer's work, and (in a second figure) a restart note written by the model.
- A tool result counted twice is now noticed by a test.

## Checked

- Full suite: 758 tests, 728 passed, 30 skipped, none failed. Types clean for `src/limit` and the cost files.
- 26 deliberate damages, all noticed. The Python script, changed from the rules, differs on none of 600 made-up sets.
- Online jobs for `ee5892a`: all Linux and Windows jobs green. The macOS job never got a machine.

## What is still a guess

- All savings are sums on paper, with equal quality assumed. The bad, likely and good values are chosen numbers.
- Chosen here: a model-written note is 4,000 tokens; the cheap explorer's work is redone 50%, 25% or 10% of the time; the unpriced limit is 5%.
- An unreadable picture or other file is 1,600 tokens. All pictures use the rule for Claude 4.7 and later.
- A PDF is 1,500 tokens for each visible page: the least it can be, and it may be two to three times that.
- The helper's redone share of a second test run is taken to wait again. So one pause now comes out dearer than none; I kept the less kind value.

## What was not checked

- No real record was read, so the check against the earlier $1,041 look is still open. **Do that first.**
- Speed was not measured again. A very long shell command made of repeated "git " or "node " is still slow (100,000 characters: 5 s).
- `--since` is not compared with Python, which has no such option.
- Whether the Python comparison ran or was skipped in the Windows job (its log needs a sign-in).
- "Easy" still judges only your words.

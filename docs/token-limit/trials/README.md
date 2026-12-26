# What was tried, and what came out

Claude Code 2.1.358, 2026-12-26. Free trials ran the real program against a local listener ([stand-in.mjs](stand-in.mjs)); nothing was sent to a model. Seven tiny paid calls (Sonnet 5.6, about 0.06 dollars together) checked what only the service can answer. [estimators.py](estimators.py) uses the recorded sessions, output in [estimators.txt](estimators.txt).

## The main find: a real countdown exists, inside the model's own service

| Tried | Result |
|---|---|
| `claude -p --task-budget 40000` against the listener | each request of the main conversation carries `output_config.task_budget = {type: tokens, total: 40000}` and the beta header for it |
| the same with 5,000, paid | refused: `task_budget.total must be at least 20,000 tokens for this model` |
| with 20,000 and 60,000, nearly empty prompt, paid, asked "how many tokens are left?" | 18,644 and 58,644. Without the option: "No, I don't see a token budget" |
| with 60,000 and Claude Code's normal start of 21,632 tokens, paid | **38,259 left at the start: the fixed start counts** |
| in a helper (`Agent`) | **the helper's requests carry no budget** |
| `CLAUDE_CODE_EXTRA_BODY` with `task_budget` alone | the field is sent, the beta header is not |
| **the same with `ANTHROPIC_BETAS=task-budgets-2026-03-13`** | both are sent, **also by helpers**; paid check with 50,000: "48,646 tokens are left" |

**The last row is the way to use:** both variables are in Claude Code's documentation, and `ANTHROPIC_BETAS` is described there as the way to "opt into an Anthropic API beta before Claude Code adds native support", also with a subscription. A helper gets the whole amount anew for itself.

`--task-budget` is **not in `claude --help`, and Anthropic's page on task budgets says they "aren't available in Claude Code"**. The program describes it as "API-side task budget in tokens". It may vanish in any version. The page calls the budget advisory: the service does not stop the model at it, and one that is clearly too small can cause "refusal-like behavior".

## A fixed number for thinking (added with the corrections, free)

| Set, model Sonnet 5.6 unless named | `thinking` in the request |
|---|---|
| nothing | `adaptive` |
| `MAX_THINKING_TOKENS=4000`, also with Opus 5.6, also with `CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING=1` | `adaptive`: the number is dropped |
| `MAX_THINKING_TOKENS=0` | `adaptive` |
| `CLAUDE_CODE_EXTRA_BODY={"thinking":{"type":"enabled","budget_tokens":4000}}` | the number is sent; by the API documentation the service answers it with error 400 |

`--effort low` arrives as `output_config.effort`, and the session record names it in `effort` on each answer. [look_errors.py](look_errors.py) works out how often the 8 dollar look decides wrongly ([output](look_errors.txt)).

## What a hook can see and do

| Question | Result |
|---|---|
| Is usage in the session record during a run? | Yes, `usage.output_tokens` for each request, with `output_tokens_details.thinking_tokens`. One request stands there once for each content block: count each message id once |
| How late? | At `PostToolUse`, `PostToolBatch` and `Stop` it was complete in every trial. At `PreToolUse` it was sometimes missing: do not rely on it |
| Inside a request? | No. Nothing is written until the answer is complete |
| Where does a warning go? | `additionalContext` is appended behind the tool result, at the end of the conversation. The cache before it stays valid |
| Can a hook end the turn? | Yes, `{"continue": false}` after a tool call. Work already on disk stays; there is no last answer and no last test |
| Can hooks be given to one session only? | Yes, with `--settings '{"hooks": …}'`. Nothing is installed |
| Can it forbid helpers? | Yes, `deny` for `Agent` at `PreToolUse` |
| Cap on one answer? | `CLAUDE_CODE_MAX_OUTPUT_TOKENS=4000` is sent as `max_tokens`. It cuts in the middle of a file |

## Why a guard between requests comes too late on these jobs

In the 12 sessions with the plain sentence one request holds 85 % of the visible output on average: the model writes the whole program and its tests in one go. At the first moment a hook could see that 70 % is written, 11 % is left. A guard made of hooks can stop a long tail. It can not make the big answer smaller.

## Guessing a job's tokens from its request

Leaving out each of the six jobs in turn: rules on words, clauses or code marks miss by a typical factor of 1.31 to 1.47, always saying the same number by 1.54. Six jobs of similar length are far too few to choose between these rules, and trying several and naming the best flatters it. What holds: **the error is as large as the saving that is wanted.** Two sessions of one job differ by a factor of only 1.05.

[estimators_real_fixes.py](estimators_real_fixes.py) repeats this on the 12 real fixes of the effort test (its first repeat only; [output](estimators_real_fixes.txt)). There the length of the request says next to nothing (correlation 0.23), the median of the other jobs misses by a typical factor of 1.74 and at worst 2.81, and the median of the same project does no better (2.11).

[test_errors.py](test_errors.py) works out how often the planned test decides wrongly ([output](test_errors.txt)).

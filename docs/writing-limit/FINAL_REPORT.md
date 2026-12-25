# Final report: the writing limit

2026-12-25. The finished specification is `docs/writing-limit/SPEC.md`. Nothing was built and no paid session was run.

## One page for the owner

**How it works.** Before the agent writes more than a few lines, it says how much code the task needs. Plain code turns that into a budget: half of the estimate for larger work, three quarters for smaller work. The agent is told the budget first. A write that would go about 30 percent over is refused, with the numbers, at most three times. At the end the files are compared with how they were at the start, so code written by any route is counted; work far over is sent back once. No model counts or judges, and no work is thrown away.

**What it saves (estimates).** On feature work: 0.8 to 1.2 percent of a session's cost if the limit removes 10 percent more code than the best free instruction, 1.1 to 1.8 percent at 15 percent, 2.6 to 4.1 percent if every task ends at the limit. On mixed work about half a percent. Five percent needs a third or more of the code gone; nothing shows that yet. Only *telling* the budget saves. A refusal costs more than a kept budget saves, and above about 37 to 44 percent of tasks with a refusal the feature loses money. The test fails it above 7 in 36.

**What could go wrong.**

- Something free may already do the job. The free rule set Ponytail reports half the code gone in its maker's own test. The limit must add to that.
- The agent can pad its estimate. One padded estimate cannot be proven; lower ceilings bound it, and one task in ten runs unlimited to correct later budgets.
- New code has only weak quality protection outside a test.
- Three ways around remain, each recorded and shown: after three refusals the next write passes; one batch written by a script is seen only after it lands; an exception can give back the cut, never more than the agent's first estimate.
- The first test is small. A useless limit passes a size mark by luck 1 time in 8 to 1 in 4. A quality loss of 10 points slips through 1 time in 6.

**Papers.** The paper sites did not answer: both test addresses gave `curl: (56) CONNECT tunnel failed, response 403`. This environment's network settings still refuse arXiv, OpenAlex and 69 other hosts. **No paper was read in full.** Read instead: both Ponytail test reports, the documents of diffcap and lessloc, the own repositories of five papers, one publication page, and the hook documents of five agents. The topic that failed before, an estimate that is not padded, was searched again: nothing that could be opened measures it; the nearest findings say agents *under*estimate.

**Decisions only you can make**

| # | Decision | Recommendation |
|---:|---|---|
| 1 | Build phase 1, the counter? Free, useful alone. | Yes, now. |
| 2 | First test: 64 sessions, about $106 Opus-class (range $70 to $211) or $53 Sonnet-class. | claude-opus-5-5, cap $220, after phases 1 to 6. |
| 3 | After three refusals the next write passes. Accept? | Yes when unattended; ask the person when one is present. |
| 4 | Comments free up to 15 percent of the code, counted above. | Yes. |
| 5 | Ceilings halved: 1,500 fix, 6,000 feature, 12,000 new. | Yes; corrected from data. |
| 6 | Open the paper sites and three documentation sites? | Yes. The most relevant paper is unread. |
| 7 | If Ponytail wins, ship its rules beside the limit (MIT)? | Yes, with its notice. |
| 8 | Keep the feature off by default until a larger test? | Yes. |

## What the specification settles

1. **Exact behaviour.** 14 commands, every setting, every message word for word, record formats, the Claude Code hook file, 21 failure cases, and 70 numbered requirements, each with a free test and a numeric pass mark.
2. **The red team's holes.** Naming a feature a fix, or estimating just under a threshold: closed (the budget ignores the kind and never rewards a smaller number). Doubling the estimate: closed (one restated estimate, at most 1.5 times, never above the first). Writing through a script: counted after every command and the script itself charged; the timing gap is accepted, with the reason. The five other tricks each have a row in section 7.
3. **Ceilings, correction, exceptions.** Values per kind, correction from the ledger, and seven yes/no checks for an exception. Free text never grants one.
4. **What is counted.** A fixed public unit; the target with and without comments, a pass mark on both. A comment in Russian, Arabic, Chinese, Japanese or Korean now costs about what its English equivalent does (before: up to six times).
5. **Own costs.** Plan step, refusals and send-back are priced; no plan is asked below 300 units; the refusal rate is a pass mark.
6. **Agents.** Claude Code first. Documents opened for Codex, OpenCode, Gemini CLI and Copilot; Kiro and Cursor marked not verified. Corrected: the Codex source, the Gemini CLI warning, and that a Copilot hook that times out lets the write through. Two weaker levels where refusing is impossible.
7. **The first test.** The sentence, Ponytail, the limit, and the limit with each. Ten pass marks with their odds, the price range, the cap, and the change for each shortfall.
8. **Build phases.** Ten, each with a pass mark; three use paid sessions. Similar projects with licences and what is taken: Ponytail, diffcap, moyu (MIT), lessloc (Apache-2.0).

**Changed against the brief** (28 points, section 16): the budget formula; "half" is half told and 65 percent enforced; no verify command; nothing written into `.git`; state and settings outside the working tree; the test grew from 36 to 64 sessions.

**Checked.** Every figure is printed by a script in `docs/writing-limit/raw/`; `raw/check.mjs` finds no difference between document and scripts. The hostile review fixed eleven faults (section 17).

**Not done.** No hook was run in a real agent. Every constant in the budget rule is a guess until the first test.

# Final report: scout, index layer, short conversations and easy jobs

2026-12-25. The specification is `SPEC.md`; the sums are in `raw/arithmetic.py`. Nothing was built and no paid test was started.

## Page 1: in plain words

**The short answer.** Half is not in reach as an average. On what is known, the likely saving is about a quarter. Half is in reach on two kinds of work: long conversations that are today paid for twice, and batches of easy jobs.

**How it works, in one example.** A developer works for ninety minutes with the strong model, then goes to lunch. The conversation has grown to 180,000 tokens. Today, the first message after lunch pays to store all of it again: $1.44. With this design, plain code sees that, holds the message once and says what it will cost. The developer starts a fresh conversation, which is handed a short note: the job, the developer's own words, what changed, and keys to the code that was used. That costs 25 cents. When the strong model needs code, it asks one command. Plain code answers from the existing index where it can. Where it cannot, a cheap model guesses the right names and picks the lines, plain code checks every line against the file, and the strong model gets the exact code with a key. The next job in the list is a small one with tests. It runs on the cheap model for about 10 cents with its check; on the strong model it would have cost a dollar. If the check fails, the strong model does it.

**What it may save** (estimates by arithmetic, not results):

| | Bad | Likely | Good |
|---|---:|---:|---:|
| Against your recorded work | 6% | 24% | 48% |
| The same without the one very large session | 4% | 19% | 41% |
| Against a strong agent that never changes model | 5% | 21% | 45% |

By part, likely case: short conversations 14 points, easy jobs 11, the scout 3. They overlap, so together they give 24.

**Is half reachable?** Not as an average. The target of 35 to 40 percent needs about half of your bill to lie in easy jobs. Half is reachable where a long conversation would be stored again (about 76 percent saved on that stretch) and on batches of easy jobs with tests (54 percent likely). It is not reachable on short, hard questions.

**Your idea, tested.** The layer and the cheap scout are kept, but they are the smallest part of the money. The evidence says the cost is in storing and re-reading conversations, not in finding code. So the order changed: short conversations first, easy jobs second, the scout third. Three points where the evidence disagrees: the scout should not be called for small questions (it costs more than it saves below about 4,000 tokens of reading); a store of answers cannot match a reworded question safely, so it matches exactly or not at all; and the strong model gets only checked code, never the cheap model's words.

**What could go wrong.**

- **The strong model reads for itself anyway.** It did in the pilot. If it does so half the time, the scout loses money.
- **A restart loses something that mattered.** Never tested. The note quotes your own messages word for word to limit this.
- **An easy job passes its check and is wrong.** This is the real risk of the cheap path. The test stops the part if it happens more than twice in 30.
- **Good habits may do as well as the tool.** Four free steps exist today (below). In the bad case the tool is worse than a careful person.
- **Claude Code already does part of it.** It shortens a long idle conversation before its cache runs out. Your recordings may be older than that.
- **Almost every input is a guess.** 12 of 14. The two that are not come from an estimate that could not be recomputed here.

**The first test.** First three free replays of your recordings, with a small tool that is useful by itself (`hfy cost`: where the money goes). Then one paid test of restarts: $90, capped at $120. Then easy jobs ($40, cap $60) and the scout ($30, cap $40). These tests can show cost and can stop a part; they are too small to prove "no worse".

**Papers.** None was read. The paper sites are blocked in this environment (`CONNECT tunnel failed, response 403`). All 13 papers were found through web search and are known only from quoted snippets; two project pages were opened. Each use is marked, and no number rests on a paper.

**Decisions only you can make.**

| # | Decision | Recommendation |
|---|---|---|
| 1 | Use the free steps today: cheap explorer file, lower shortening point, fresh conversation per job, no change of model in a long conversation | **Yes** |
| 2 | Build `hfy cost` and run it on your 372 recordings yourself | **Yes.** Free; every later decision needs it |
| 3 | May the tool hold a message or a change of model once, when it would cost over 25 cents? | **Yes** |
| 4 | Pay for the restart test ($90)? | **Yes, if the replay shows 15 percent or more** |
| 5 | Pay for the easy-jobs test ($40)? | **Yes, if 15 percent or more of cost lies in easy jobs** |
| 6 | Build the scout? | **Last, and only if its replay and its test pass.** It is the weakest part on paper |
| 7 | Allow the paper sites and repeat the reading | **Yes** |
| 8 | Keep "half" as the goal? | **For the two kinds of work. Plan with a quarter for the average** |

## Page 2: for the engineer

**The run.** One KStack run, spec-only, full research, `--yes`. Run id `fab7a3ae-5cf0-45a9-8a85-4f05792c59d9`. 58 minutes 36 seconds, finished OK, **$40.58 at list price** (stop line $75). Its files are in `runs/`; details in `raw/run_record.txt`.

| Stage (from KStack's event record) | Model | Calls | Ran? |
|---|---|---:|---|
| Plan (intake), spec, architecture decision, implication | claude-fable-5-2 | 5 | yes |
| Research: 15 documentation items, 12 topics | claude-sonnet-5-6 | 34 | yes; 199 documentation pages |
| Academic search (arXiv, OpenAlex) | — | 16 queries | **ran, returned 0: sites blocked.** The run reports "no papers found"; that is wrong |
| GitHub lookup | claude-sonnet-5-6 | 10 queries | partly: rate limited, 3 repositories read |
| Cross-check of the research | claude-opus-5-6 | 1 | yes: 59 claims, 7 contradicted, 3 unsupported, 9 not verifiable |
| Lateral architecture | claude-opus-5-6 | 2 | yes: 2 alternatives, plan kept |
| Red team | claude-opus-5-6 | 2 | yes: 14 findings, 2 critical |
| Spec discussion | — | — | off, as configured |

| Model | Responses | Output tokens | Read from cache | Stored (1 hour) | Cost |
|---|---:|---:|---:|---:|---:|
| claude-sonnet-5-6 | 384 | 619,188 | 22,286,176 | 3,447,535 | $22.21 |
| claude-fable-5-2 | 13 | 79,074 | 1,200,239 | 380,813 | $9.50 |
| claude-opus-5-6 | 16 | 54,154 | 2,516,826 | 910,505 | $8.87 |

No seat refused its model. The probe before the run was answered by `claude-fable-5-2` ($0.19). KStack's own count is 3.05 million tokens; it does not see cache reads. Beside the run, three helper sessions of this session read documentation and searched for the papers; their cost is not in the figure above.

**The spec was written by this session, not by KStack.** The brief was input. Taken from it: the stricter baseline without changes of model, the built-in idle shortening, a guard against a lagging index, the cap on a cheap run at 95,000 tokens, hand-worked checks of the script. Not followed, with reasons in section 15: keys by symbol and operation, a store inside the repository, showing the scout's words, a gate on file reads, pushing code unasked, admitting easy jobs only with an existing failing test.

**Hostile reading** (section 16) found 14 faults. The worst: the restart sums left out the agent's fixed 30,000-token start. The example's restart cost rose from 1.4 to 25 cents, the threshold for holding a message from 40,000 to 80,000 tokens, and the saving on a long stretch fell from 88 to 76 percent.

**Not done or not verified.** No paper opened. The recordings are not in the repository, so no replay was run and the shares of the evidence were taken as given. Prices and caching rules of other providers were not verified; thresholds are for Anthropic's list prices. For other agents only extension points read in their own repositories are named; Copilot CLI, Cursor and Kiro are not named as supported. Branch `labels/v1` was not opened; no hidden question is quoted. No pull request, no merge, nothing pushed to kstack. The three commits KStack made itself during the run carry its own messages.

# Final report: can a finished coding job cost 75 percent less?

2026-12-25. Details: `PLAN.md`, `BRAINSTORM.md`, the cost model in `raw/`. Nothing was built, no paid test was started. Every saving below is a paper estimate, not a result.

## Page 1: in plain words

**The answer.** Not on all your work. 75 percent is in reach only on long conversations (120 requests and more), and only if a fresh conversation started from a note loses nothing, which nobody has proven. On all work the estimate is 14 percent in a bad case, 46 likely, 57 good; the scout spec's own sum says 24 likely, so plan with **a quarter to under a half**. Short, hard jobs stay near 15 to 30 percent. The floor is the strong model's own thinking and writing and the text it must really see.

**How it works, one example.** You fix a bug over an afternoon. Today the conversation grows to 200,000 tokens, every step reads all of it again, a lunch break makes you pay 1.60 dollars to store it again, and a change of model does the same. With the design, the strong model asks cheap readers where things are and gets the exact lines, copied by plain code. Meanwhile plain code keeps a note: files changed, your rules word for word, decisions, the state of the tests. When a part of the job is done, or after lunch, a fresh conversation starts from that note: about 15 cents instead of 1.60, and each later step reads 40,000 tokens, not 200,000.

**The five strongest ideas** (likely case, alone, percent of the bill; they overlap):
1. Short conversations from a running note: 30 (20 without your one very large session).
2. Never change the model inside a conversation: 10. Mostly your habit; free.
3. Cheap first where a check exists: a whole easy job on the cheap model, or the strong model at low effort with a second try at high effort when tests fail. 11 by the scout spec; the provider's own figures show 41 percent on tasks with tests.
4. A smaller, stable start of each request: 8 (to be confirmed; our earlier test said 0.2).
5. The cheap reader with exact lines: 4 to 9. Your principle is the smallest of the five in money. It is kept because what it finds is the memory the note is built from. Warning: the provider's own test of cheap helpers under a strong model found 32 percent less cost and about 4 points fewer tasks passed.

Two settings alone (shorten conversations at 100,000 tokens; no change of model) give about 27 percent with nothing built.

**Hash map and binary.** They do not make the model's text shorter; binary text costs more tokens than words. They help through identity: a finding stays valid while the hashes of its files hold, so it can be reused after a restart without a model, and plain code can prove that copied lines are current. Binary codes for searching save time, not money: searching is under 6 percent of the new bill.

**Caching.** It is where the money is: storing a token costs as much as reading it 40 times. Worth doing: no change of model, restart instead of storing again after a pause, the same start for every session. Not worth doing: keeping a store alive as a rule, choosing the store time per conversation, batch prices for live work.

**Knowledge graph.** Only for one part: as links between the keys the index already has, feeding the note. About 2 points likely; no separate product (below).

**What could go wrong.** The note loses the one thing that mattered (then the whole design is worth about 14 percent). The strong model reads again for itself, as in our pilot. Cheap helpers lower the results. The savings are partly your habits, and the provider's own automatic shortening may already take some. All figures come from models built by the same hand that proposes the design.

**The first test.** Free: replay your 372 recorded files under each idea (2 to 3 days of building, no model). Then, paid: the hand-over test, three ways of running 12 real past fixes, 180 dollars expected, cap 250. Before it, a 15 dollar trial run.

**Your decisions.**

| Decision | Recommendation |
|---|---|
| Use the two settings and the no-change rule today | Yes |
| Build and run the free replay on your recordings | Yes; everything else waits for it |
| Keep 75 percent as the goal | Only for long conversations; plan with a third for the average |
| Pay for the hand-over test (180 dollars) and the effort test (40) | Yes, after the replay; the effort test first, it is cheaper and better founded |
| Pay 1,000 dollars or more to prove "no worse" properly (125 paired tasks) | Not yet |
| Cutting test output, edits by line number, the cheap model typing code | No; the research speaks against all three |
| Allow the paper sites and the OpenAI and Google documentation in this environment | Yes; no paper could be opened today |

## Page 2: for the engineer

**The run.** One KStack run, spec only, full level, `runs/07f30e14-90e2-4433-9988-97e1a75281e8/`, finished OK in 53 minutes. From its event record:

| Stage | Model | Calls | Result |
|---|---|---|---|
| Plan, spec, architecture decision, implication | claude-fable-5-2 | 6 | 20 assumptions (8 risky), 7 added requirements |
| Research, 24 topics, 107 documentation sources | claude-sonnet-5-6 | 26 | done |
| Academic search | none | 16 queries | all failed (sites blocked); the run says "no papers found", which is wrong |
| GitHub lookup | claude-sonnet-5-6 | 8 queries | 31 found, 3 inspected by description only; Delegent's files were refused to it |
| Cross-check | claude-opus-5-6 | 1 | 55 claims: 3 contradicted, 2 unsupported, 9 not verifiable |
| Second architecture | claude-opus-5-6 | 2 | 2 alternatives, plan kept |
| Red team | claude-opus-5-6 | 2 | 14 findings, 1 critical |

Spec discussion off. No seat refused its model; the probe was answered by claude-fable-5-2. Cost at list price from the session records: Sonnet 18.19, Fable 11.97 (its price assumed twice Opus), Opus 7.69, Haiku 0.02: **37.87 dollars**, a lower bound, under the limit of 75. Not in it: helper sessions of this session for documentation, papers and source reading.

**Papers.** `export.arxiv.org` and `api.openalex.org` answered curl with a refused tunnel (HTTP 403), as did every mirror. No paper was opened here. 2611.33098 was read in full on the owner's side; here its README, reproduction notes and source were read. All other papers in EVIDENCE.md are known from search extracts only; no pass mark rests on them. Opened in full: Anthropic's and Claude Code's documentation. Not opened: OpenAI's and Google's.

**Delegent.** Take the idea of the instruction (ours: `INSTRUCTION_DRAFT.md`) and the agent's own helper setting; take no code. Its relay is not needed: Claude Code sets the helper model itself, but the built-in helper runs on the leader's model and a definition can be overridden per call, so the model must be forced. Why only 31 percent with a Claude leader: it already works in 18 turns, and helpers took it to 13; the saving follows the turns. Its cost formula has no price for storing and never counts the helpers; with both priced the model gives 27 percent on such tasks and 42 on long ones. Your work is long conversations, where its method is the smaller lever (15 to 19 points) and restarting the larger. Its results speak against the cheap model typing code: its helper edited files in 9 of 50 tasks although told not to. Table and six answers: `BRAINSTORM.md` section 5, `PLAN.md` section 10.

## Knowledge graph

Only for one part (`PLAN.md` section 13). A map of the code by plain code: yes, but small (+0.5 points likely) and largely present in `hfy`; add "which tests touch this". A map made by a model: no; no line of the bill falls, and it costs upkeep. A memory graph of the work: yes, as the records of the running note (+1.5 likely), stored as links between existing keys in the present tables, made by code from events, never guessed. Together +0.4 / +2.1 / +1.4 points (bad / likely / good). Makers report up to 44 percent less money on architecture questions in large repositories; one independent test found 127 percent more tokens when the graph was incomplete. Reuse ideas only. Test: a free count in the replay; drop it under 3 percent.

**The scout spec** (`plan/scout-spec`) arrived during the work and was read after the brainstorm. We agree on the order (conversations first, scout last) and on exact matching. It is right that only checked code should reach the strong model. It adds easy jobs on the cheap model, now part of this plan. For 75 it would need restarts that do not wait for a person and the cheap-first path widened; its own good case is 48 (`PLAN.md` section 7).

**Not done.** No replay: the recordings are not in the repository. The three commits KStack made itself carry its own messages. The corrected restart rule is in `PLAN.md`; `BRAINSTORM.md` keeps the first form as written before the run. `labels/v1` was not opened; nothing was pushed to kstack; no pull request.

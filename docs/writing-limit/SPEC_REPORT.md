# Report: the KStack run for the writing limit

Run `ebf5623c-afac-4db5-bbe6-a36bf87f7308`, 2026-12-24. The files are in `runs/ebf5623c-afac-4db5-bbe6-a36bf87f7308/`. Nothing was built.

**What went wrong, first**

1. **The result is a brief for a spec, not a finished spec.** KStack treated "write a spec" as the thing to be built. Its `PHASE_1_SPEC.md` fixes the main design decisions, then tells two agents to write the real document, `docs/writing-limit/SPEC.md`. That file does not exist. Question 8 (exact behaviour) is mostly a list of what must be written, and several weaknesses are listed as "SPEC.md must solve this" and not solved. You cannot build the feature from it yet.
2. **The paper search found nothing, because it was blocked.** This environment's network settings refuse arXiv and OpenAlex. All 13 paper searches failed. KStack's report calls this "a valid result, not a failure"; that is wrong, and KStack's own second-model check says so too. No research paper was read in full.
3. **One of the 12 research topics failed:** how to get an estimate that is not padded. After two attempts it still had no source. This is the heart of question 1.
4. **GitHub projects were searched but only partly read.** The search found 65 and picked 3, but could not open the README of any of them. The web research read other projects directly.

Everything else ran, and Fable wrote both the plan and the spec.

---

## One page for the owner

**How the feature would work.** Before writing code, the agent says how much code the task needs. Plain code gives it a budget: half of that for larger features, three quarters for smaller ones. The agent is told the budget before it starts. If a single write would go clearly over, it is refused with a reason, at most three times per task. At the end plain code compares the files with how they were at the start, so code written through shell commands counts too. The work can be sent back once. No model does any counting or judging, and work is never thrown away for being too big.

**What is better than in the earlier spec**

- It is built on your new measurements (reading is 35 percent of cost, not 55).
- It sees code written through the shell, which is how the agents mostly wrote.
- It can refuse an oversized write. The earlier design only sent work back at the end.
- It says clearly that only *telling the budget first* saves money. A refusal comes after the code was generated and paid for.
- One task in ten runs without a limit, so the budget can be corrected from real data.
- If the first test disappoints, it says what is changed. Nothing ends the feature.

**How much it can save.** Directly, in the session that writes the code:

| Work | At the target | If all non-test code were halved |
|---|---:|---:|
| Building a feature (your sessions t6 and t5) | 1.1 to 1.8 percent | 3.8 to 5.9 percent |
| Mixed work (all eight sessions) | 0.5 percent | 1.6 percent |
| Investigations, tiny fixes | nothing | nothing |

These assume half the written code is non-test code, which is a guess. Later sessions that read the smaller code might save 1 to 3.5 percent more (also a guess). Nobody has measured that.

**The target number.** The limit must produce at least **15 percent less code than the free sentence** "write the least code that does the job well", with hidden checks no more than 5 points worse. The sums are right. Whether the target can be reached is **not shown**: it needs 15 percent of spare code left *after* the sentence has done its work, and there is no evidence for that yet.

**The first test.** 36 sessions: six feature tasks, three ways (the sentence, the limit, both), twice each. **About $60 with an Opus-class model (range $27 to $119), about $30 with a Sonnet-class one.** All estimates. Preparing the six tasks is not included.

**Decisions only you can make, riskiest first**

1. **How to get the finished spec.** I recommend a second step in which Fable writes `SPEC.md` from this brief, with the corrections listed below. KStack cannot continue from a finished spec by itself, so this needs a new instruction from you.
2. **Open the network first?** Allow `arxiv.org`, `export.arxiv.org` and `api.openalex.org`, plus `developers.openai.com`, `cursor.com` and `kiro.dev`. The most relevant papers and the pages for three agents are still unread. I recommend yes.
3. **Compare against a stronger free rival?** In a published test by its own maker, a free set of written rules (Ponytail, MIT licence) produced about 29 percent less code than one sentence did. If the limit is tested only against the sentence, it could win and still be worse than something free. I recommend adding it as a fourth way (about $20 more, estimate).
4. **What a pass means for quality.** With so few runs, a limit that is really 10 points worse would still pass the quality mark about 1 time in 6 (my estimate). Is that acceptable for a first test?
5. **Do comments count towards the target?** In your own repositories, only deleting comments shrinks the count by 10 to 28 percent. The target could be met without writing any less real code.
6. **Approve the first test, the model and a dollar cap.** Not yet: the counter has to be built first.

---

## Which stages ran

| Stage | Ran? | Result |
|---|---|---|
| Plan | Yes | 24 acceptance criteria, 17 assumptions (8 marked risky) |
| Official documentation | Yes | 16 of 16 targets. Kiro's and Cursor's own pages were blocked, so both are "not verified" |
| Research topics | 11 of 12 | `honest-estimate-mechanisms` failed twice: no source |
| Academic papers | **Failed** | 13 queries, 0 papers, both sources blocked |
| GitHub projects | Partly | 10 queries, 65 found, 3 picked, no README opened |
| Cross-check by a second model | Yes | 57 claims checked: 9 contradicted, 3 unsupported, 6 not verifiable. The spec takes up the main corrections |
| Alternative architecture | Yes | 2 proposals; the plan was kept, with reasons |
| Consequences review | Yes | 14 extra requirements |
| Red team | Yes | 11 findings: 3 critical, 6 high, 2 medium |

**Sources.** 387 different links across all research files. KStack counts 195 as documentation sources and passed 59 to the spec. KStack also removed 11 lines that its filter took for instructions aimed at an AI; some were apparently ordinary install steps.

## Which model did which job

Checked in the session records themselves, not only in the settings. No other model appears in the 41 recorded sessions.

| Model | Jobs | Sessions |
|---|---|---:|
| `claude-fable-5-2` | plan, **spec**, architecture decision, consequences review | 4 |
| `claude-sonnet-5-6` | 31 research calls (28 items, 3 of them repeat attempts), GitHub summary | 32 |
| `claude-opus-5-6` | cross-check, alternative architecture, red team | 5 |

No seat had to be replaced.

## Tokens, cost, time

| Model | Output | Cache write (1 hour) | Cache read | List price |
|---|---:|---:|---:|---:|
| Fable 5.2 | 95,622 | 436,036 | 1,426,229 | $11.09 |
| Sonnet 5.6 | 527,124 | 2,306,933 | 14,089,637 | $15.91 |
| Opus 5.6 | 52,839 | 851,293 | 1,428,525 | $8.15 |
| **Total** | **675,585** | **3,594,262** | **16,944,391** | **$35.15** |

KStack does not record cost. I worked it out from the token records and list prices; the same method matched a small test call exactly. The total is a **lower bound**: the 297 web searches and 1,336 page fetches also use a small helper model that these records leave out. The searches alone would add about $3 at the list price for search.

**Time:** 58 minutes 37 seconds (intake 2.4, research 38.6, spec and reviews 17.6). One start, no restart.

**Setup notes.** KStack cuts attachments at 40,000 characters, so I also attached the cut-off parts of `EARLIER_SPEC.md` and `TEST_PLAN.md`. I set `maxItems` to 12 (the default is 8). `NODE_USE_ENV_PROXY=1` was needed for GitHub access. KStack's code was not changed.

---

## My own findings on the spec

These are mine, not KStack's, unless marked (red team).

### Does it contradict EVIDENCE.md?

No figure does. 6.3, 23.5, 15.0 and 35.0 percent and the three prices are quoted correctly, and the 55 percent figure is barred. One mismatch of meaning: your percentages come from sessions with no instruction, while the target is measured against the *sentence*. If the sentence already removes code, the same target saves fewer dollars than the table shows.

### Do the sums hold?

I recomputed the fixed figures in the brief (prices per token, savings, cuts needed, timing costs, reads to repay, test prices, later-session savings). They are correct. What they leave out matters more:

- **A 5 percent direct saving is out of reach at the target.** It needs 21 percent less code of every kind on t5 and 33 percent on t6. If only non-test code is limited, it needs 43 and 67 percent.
- **"Told and obeyed" is priced as free, but it is not.** Stating the estimate costs at least one extra request, about $0.016 at the brief's own guess. A 50 percent cut only pays that back on tasks of about 1,000 units or more.
- **One refusal eats more than one success.** At the 6,000-token example, an obeyed budget saves about $0.08 after that cost; a refused write loses about $0.13. If more than about 38 percent of tasks meet a refusal, the feature costs more than it saves in the session.
- **The worst case is dear.** Two plan refusals, three write refusals and a send-back add roughly $1.20 to a task whose best saving is $0.10.
- **"50 percent" is really 57.5 percent**, because of the 15 percent slack.
- **The low test price ($27) is not a price for feature work.** It uses the average of all eight sessions, half of which were investigations.
- **Odds of the first test**, simulated with the guessed spreads in `raw/power.txt`:

| True situation | Chance of a pass |
|---|---:|
| Limit adds nothing beyond the sentence, one limit arm | 7% |
| Same, at least one of the two limit arms | 12% |
| Limit truly cuts 20 percent more, one arm | 71% |
| Quality truly equal | 83% |
| Quality truly 5 points worse | 50% |
| Quality truly 10 points worse | 16% |

### How an agent could still get around the limit

| Way | Found by | State in the brief |
|---|---|---|
| Call the task a `fix`, or say "299 units": neither is ever judged | red team, critical | Must be solved in SPEC.md |
| Ask once for a new estimate at double: the "half" budget then equals the first estimate | red team, critical | Must be solved |
| Write through a script. The end check acts only far above the budget: at an estimate of 1,500 it allows 2,400 | red team, critical | Must be stated |
| Repeat a refused write; the fourth try goes through | red team, high | Must be stated |
| Put logic in a test, docs or data path and import it | consequences review | Must be solved or listed |
| **Write dense expressions.** The same logic as `if/else` is 19 units, as a one-line `? :` it is 10. The count resists joined lines and short names, but still rewards code golf | me, run with `units` in `lib.mjs` | Not covered. The density guard (over 60 units a line) would not see it |
| **Drop comments, needed ones included.** That alone cuts the count by 28, 18 and 10 percent in the three code sets measured | me, from `raw/measures.txt` | Not covered. The first two would pass the target |
| **Pad up to the ceiling.** The new brief depends on ceilings per kind but gives no values | me | Gap. The earlier spec had 12,000 for a feature |

One fairness problem: a comment in a non-Latin script costs far more than in English. A short Russian comment is 23 units, its English equivalent 6.

### Do the cited sources support the claims?

I opened 15 of the sources that matter most in the brief and its research.

| Source | Supports what is claimed? |
|---|---|
| Claude Code hooks reference | Yes: a refusal comes after the call is composed; `onFailure` has no effect on stop hooks; the end block is overridden after 8 in a row; the shell change list is "not to enforce a policy" |
| Claude Code headless page | Yes: `--bare` skips hooks |
| Claude Code plugins reference | Yes: there is a data folder that survives updates |
| Claude pricing | Yes: all prices; Sonnet is half of Opus |
| Claude task budgets | Yes: advisory only, minimum 20,000 tokens |
| Claude Opus 5.6 guide | Yes, but about prose: aim for 70 percent of a word limit |
| Claude Sonnet 5.5 guide | Yes: it adds tests, documents and small files nobody asked for |
| Gemini CLI hooks | Yes. But the research says most consumer users were moved to another tool and advises against presenting it as the consumer path; the brief drops that warning |
| GitHub Copilot hooks | Yes. One gap: a hook that *times out* lets the write through |
| Aider lint and test page | Yes: checks run only after an edit |
| OpenCode plugin pages | Yes: a plugin can stop a call by raising an error. The first page listed is only an overview |
| **Codex README** | **No.** It says nothing about hooks. The right sources are the tagged source files in the research report (I opened `hooks.rs` at 0.180.0, which does show the failure setting) |
| Ponytail, June test (Haiku 4.5) | Numbers correct: added up over 12 tasks, no rules 2,217 lines, one sentence 1,438, the rules 1,015. Its sentence is not your sentence, and the maker ran the test |
| Ponytail, October test (Opus 5.5) | Numbers correct: 53 percent less code and 26 percent lower cost than no rules, hidden checks level (87 against 86 of 90). Shell access was off, unlike your sessions |
| diffcap | Yes: refuses oversized edits in Claude Code, counts lines, does not predict shell writes. The closest existing project |

**Not checkable from here:** arXiv, Cursor, Kiro and OpenAI's documentation site. The research labels its claims from them as uncertain, and the brief keeps them out or marks them "not verified".

**An important omission:** the brief does not name Ponytail, diffcap or lessloc, although its own research found them. Ponytail's results are the strongest evidence in the whole run on both sides: large cuts are possible, and they came from written rules, not from an enforced limit. Its June test also shows where: seven larger tasks fell by 58 percent, five small ones by 9 percent. That supports aiming the limit at larger feature work.

### Which questions were answered?

| Question | State |
|---|---|
| 1. Estimate and budget | Mostly. Shares, correction from data and re-estimates are decided. Padding is only contained; ceilings have no values; the research for it failed |
| 2. Enforcers | Mostly. What counts, when it acts and the costs are decided. The three critical red-team holes are open |
| 3. Quality | Partly. Guards are named with thresholds. The checks that grant an exception are **not defined** |
| 4. Where the gain is | Method answered: the same follow-up task on both results. No evidence for its size |
| 5. One number | Answered, with correct sums. The comment problem is open |
| 6. Fair comparison | Mostly. Price, marks and changes are there. The combined arm has no pass mark of its own (red team), and the stronger free rival is missing |
| 7. Agents | Partly. Claude Code is clear. For the others the table is ordered but not filled in |
| 8. Exact behaviour | **Not answered.** Command names are listed. Inputs, outputs, message texts, record formats and numbered requirements are not written |

Also missing: the build phases (the brief only asks for "at least six"), the table of similar projects with licences, and the comparison with the earlier spec's guesses.

### What the next step should fix

1. Write the actual `SPEC.md`, questions 7 and 8 above all.
2. Decide the red team's three critical points; do not only describe them.
3. Report R twice, with and without comments, and add a guard against dense expressions.
4. Give the ceilings values, and repeat the failed research topic.
5. Add the free rule set as an arm, and a pass mark for the combined arm.
6. Add the cost of the plan step and the 38 percent refusal line to the arithmetic, and make the refusal rate a pass mark.
7. Replace the Codex link and restore the Gemini warning.

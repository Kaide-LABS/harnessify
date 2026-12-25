# Final report: the redone search and start-up spec

2026-12-25. The specification is `docs/search-spec/SPEC.md`. The sums are in `raw/arithmetic.py`. Nothing was built, no paid run was started, and no other AI session was used.

## Page 1: in plain words

**The short answer.** Most of the saving that is within reach is one setting, and it needs no product. Part A is worth building as a small tool. Part B is not worth building on what we know, and the spec says so with numbers.

**How Part A works.** Harnessify looks at what the agent loads when a session starts, and at the records of past sessions to see what was ever used. Connected apps, tool servers and skills that a project has not used in its last 20 sessions are switched off for that project. One line tells the agent what is off and the one command that asks for it back. An item that is asked for once stays on for good. Every change can be undone with one command.

**How Part B would work.** With the first message of a job, Harnessify would add a short list of places to look: file, line range, and the name defined there. No code, and nothing is blocked. The hope is that the agent opens those ranges and not whole files.

**What it saves.** On sessions like the eight measured:

| | Against the agent as shipped | Against the agent with unused connected apps switched off by hand |
|---|---:|---:|
| Part A | about 14% (from 5% more cost to 23% less) | about 2% **worse** (a careful person does slightly better) |
| Part B | about 1% (from 5% more cost to 12% less) | about 1% |
| Both | about 15% | about nothing |

These are estimates by arithmetic, not results. The one measured fact under them: lists from connected apps cost 15.9% of those sessions, and no task used them.

**What could go wrong.**

- **A needed tool is switched off.** The agent then has to ask for it, which costs one extra step, or in an unattended job up to a whole repeated run. If this happens in more than 5 sessions in 100, Harnessify stops applying the profile by itself.
- **Part A may be unable to act where you work.** In cloud sessions the connected apps are delivered by the host, and the documentation says no local setting removes them. Then only your account's own settings help. This is the first thing to check, and the check is free.
- **Changing things in mid-session costs more than it saves.** One such change can cost two thirds of a session. So Harnessify changes nothing while a session runs.
- **Part B may raise the bill.** In the closest test I could read, a map given to the agent at the start cut its searching by 82% and left the cost unchanged; a second round cost 9 to 17% more.
- **The evidence is thin.** Eight sessions, one agent, one repository.

**Papers.** The paper sites did **not** answer. Both test addresses were refused by this environment's network settings: `curl: (56) CONNECT tunnel failed, response 403`. The same happened for arXiv itself, its mirrors, the conference sites and the other agents' documentation. So no paper was read at its source. I read what was reachable elsewhere: 17 study reports, project pages and engineering posts (among them the Stacklit agent tests, the SuperCoder index test, the CodeScaleBench report, a language-server against grep study, two Microsoft Research pages and three Anthropic posts), and 14 pages of official documentation. Eight papers were seen only as a search summary or through their project page; they are listed as not opened and nothing rests on them. The most important of them is "Context Has a Price" (arXiv 2611.22238).

**Decisions only you can make.**

| # | Decision | My recommendation |
|---|---|---|
| 1 | Switch off unused connected apps by hand, today? | **Yes.** It is free and is most of the saving |
| 2 | Build Part A? | **Yes, phase A1 first.** It needs no paid run and reports what is loaded, what is never used and what that costs. Go on only if it predicts 5% or more |
| 3 | Build Part B? | **No, not now.** Run the free replay (B0). Build only if it shows 10% or more; I put that chance at one in four |
| 4 | Pay for the tests? | Part A test: **yes, after A1 and A2**, about $24, capped at $35. Part B test ($56, cap $75): **only** if the replay passes |
| 5 | May Harnessify change your agent's settings? | **Only when you run the apply command**, and only two documented settings. It installs no hooks; you paste those yourself |
| 6 | Allow the paper sites and repeat the reading? | **Yes**, before any work on Part B: `arxiv.org`, `export.arxiv.org`, `api.openalex.org`, `aclanthology.org`, `openreview.net`, `developers.openai.com` |
| 7 | What is search for, from now on? | **Quality, not cost.** Keep the exact "who calls this" and "show this definition" lookups. Stop tuning the rest |

## Page 2: for the engineer

**What the agents already do, so the spec does not build it.** Claude Code defers tool definitions by default, loads skill bodies on demand, reports unused skills (`/skill-doctor`) and the cost share of each tool server (`/usage`). Codex defers tools when the model supports it. What remains loaded is tool names and server instructions; that remainder is the 15.9%.

**Shared with the recommender, built once:** the inventory of what the host loads (`src/adapt/inventory.ts` on `feat/check-skills`), the record format, the count of use and non-use, the "configured, never called" rule, the ledger with undo, and one session-start hook. Part A only narrows what is already installed; adding anything stays the recommender's job.

**Arithmetic** (`raw/arithmetic_output.txt`):

- Part A: best 22.6%, likely 14.3%, worst −4.8%. It saves nothing once 16% of sessions each waste a whole run on a missing item.
- Part B: best 12.1%, likely 1.0%, worst −4.6%. At likely coverage a pointer can touch 7.5 points of cost, so no behaviour of the agent reaches the 10% gate.
- Both parts act on separate cost classes, so they add: likely 15.4% against the plain agent, −0.7% against the hand-set rival.
- One cache rewrite at 60,000 tokens costs $0.47: the likely Part A saving of 4.7 sessions.

**Order of work.** A1 scan, count and replay (free). A2 plan, apply, undo, the way back (free). A3 the launcher for unattended jobs (free). A4 paid test, 38 runs. B0 replay with today's code (free). B1 to B3 only if B0 passes. A1 and B0 can run side by side; neither needs the other.

**Present code.** The index, the exact lookups and `fetch` stay unchanged. `hfy pack` is frozen. Dropped from the plan: the outline, the hook that rewrites the agent's commands, the MCP server, the cheap-model scouts, the plain-question ranking work and the 60% goal. No source file is deleted.

**Not verified, each with a free check named in the spec:**

- which kind of session produced the eight recordings;
- the field names and the folder of Claude Code's session records;
- the exact output form of its prompt hook;
- everything about Codex beyond two source files, and all of OpenCode, Kiro and Cursor.

**Not done.** The replay figures (3.6%, 8.5%, 19.4%) were taken as given; the recordings are not in the repository, so I could not re-run them. Branch `labels/v1` was not opened. No pull request was made.

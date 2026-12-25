# Baby PRD -- Cutting the cost per correctly finished coding-agent job with a cheap scout model, a lasting key-addressed index layer, short conversations and routing of easy jobs, under real prompt-caching prices

## TL;DR
- A written plan (nothing is built) for making a finished coding job cost at least half as much as the strong AI model working alone, with results no worse. The honest in-between goal is 35 to 40 percent.
- The idea under test: a cheap model does the finding and reading and saves checked notes in a shared lookup store; the strong model takes only what it needs from it; long conversations restart from a short note; easy jobs go to the cheap model with a check.
- Each part is tested against the supplied evidence and outside research. Where the evidence disagrees the plan says so plainly, and looks hard for a version that works before giving a part up.
- You will know it holds on paper because a small script recomputes a bad, likely and good saving for each part and for all together, and the plan says whether half is reachable, on which kind of work, and what must be true.
- It ends with the cheapest way to prove it: free replays of recorded sessions first, then one small paid test per part with a pass mark, stop line, price and cap, and small build steps of which the first is useful alone.

## Scope
narrow

## Baby PRD

### Problem
A strong model working as a coding agent is costly mostly because of how conversations are stored and read again. In 372 recorded work files, storing new text in the cache is 45 percent of cost, reading the stored conversation again 38, and writing 17; all reading and searching of code is only about 22. Earlier Harnessify ideas (outlines, pointer lists, switching off tools) saved under 3 percent, a cheap-scout pilot ranged from 3 percent dearer to 8.9 percent cheaper and lost a fact in one of three answers, and the present index answers plain-word questions poorly (17 of 72). The owner proposes one design with three linked savings: a cheap model that is always the scout and writes checked entries into a lasting, key-addressed index layer that the strong model reads by key; short conversations restarted from a small note plus keys; and whole easy jobs given to the cheaper model with a check. What is missing is a spec that tests each part against EVIDENCE.md and research, says plainly where the evidence disagrees, finds the version that works where a part looks weak, works out by script whether a cut of at least half in cost per correctly finished job (honest intermediate target 35 to 40 percent) is reachable with results no worse, and sets out exact behaviour, the cheapest proof and small build phases. This is a spec only.

### Users / who it's for
The owner of Harnessify, who decides what to build and which paid tests to fund and needs a plain verdict on each part. The engineers who would build the layer, the scout, the restart and the routing from the spec without further questions. In the end, people and teams who run coding agents (Claude Code first, then other agents) and pay per token.

### In scope
- A written spec only, stored with the other files of docs/scout-spec
- A test of each part of the owner's idea against EVIDENCE.md and research, with a plain statement wherever the evidence disagrees, and for each weak part a hard search for the version that works before giving it up
- THE LAYER: what a key is and what an entry is; a comparison of content hashes, symbol ids, questions in a normal form, and tasks as keys; how the strong model knows which keys exist without a long list in its prompt; how a plain-word question is matched to an entry given that a hash map finds only exact keys
- THE LAYER: what is stored (pointers with line ranges and hashes, or also the scout's words); how an entry is proved fresh when code changes and dropped when not; who may write; how a wrong or planted entry is caught; the time complexity of each operation
- THE SCOUT: when it is called, with what, what it must return and in how many steps; how its answer is checked by plain code before the strong model sees it; what happens when it is wrong or finds nothing; how the strong model comes to use it INSTEAD of reading for itself, given that in an earlier pilot it read again
- CACHING: for each part what is stored once, stored again and read again; how the layer's results enter the strong model's conversation without making it store or carry more than they save; when a call to the scout costs more than it saves; the break-even as a formula and as a rule that plain code can apply
- SHORT CONVERSATIONS: when to restart, what the note contains, what is lost, how a lost detail is found again, how it is offered in agents that do not allow it, and how storing a long conversation again after a change of model or a long pause is avoided
- EASY JOBS: how a whole job is judged easy, what checks it, when it goes up to the strong model, and what a failed attempt costs
- THE NUMBER: one main objective, cost per correctly finished job against the plain strong agent; a bad, likely and good case for each part and all together, worked out on paper by script, with nothing counted twice and the assumptions named; whether half is reachable, on which kind of work, and what must be true
- THE CHEAPEST PROOF: free replays of recorded sessions first, then one small paid test per part, riskiest assumption first, each with a pass mark, a stop line, sample size, a price and a cap
- Fair rivals in the proof: the plain strong agent; the plain cheap agent; the agent's own built-in helper on a cheap model; a person who simply starts a fresh conversation for each job
- EXACT BEHAVIOUR: commands, connection to Claude Code first, then other agents by their documented extension points, inputs, outputs, records, limits, failure cases, privacy of what is stored, secrets, and hostile repositories
- What of the present search is kept, changed or removed
- Small build phases, each with a measured pass mark, the first of them useful alone
- Deterministic code doing whatever it can do exactly, cheaply and fast, with the existing Harnessify index (names, definitions, callers, exact line ranges, hashes) as the base and the scout filling its gap, above all plain-word questions about behaviour
- Research with sources on: separate exploring agents and cheaper models as explorers; routing and escalation between models for coding; shared or lasting memory and notes for agents and how they go stale; caches of answers and their false hits
- Research with sources on: prompt caching rules and prices of the main providers today; shortening of conversations and what it loses; what current agents already do by themselves (built-in explorers, compaction, memory) so that nothing is rebuilt; open projects with the same aim and their licences
- Checking the list prices given in EVIDENCE.md
- Reading the papers of EVIDENCE.md section F in full where possible, and saying so where not

### Out of scope
- Building any part of the layer, the scout, the restart or the routing: this is a spec only
- Changing any file under src/ or the present index code
- Starting any paid model run or paid test; the spec only plans them
- Opening the hidden test set on branch labels/v1
- Rebuilding anything current agents already do by themselves (built-in explorers, compaction, memory, deferred tool loading, prompt caching management)
- Installing hooks or changing the settings of any agent on the owner's machine
- Opening a pull request or merging any branch
- Re-opening Part A of the earlier spec (switching off unused connectors) except where its numbers are needed to avoid counting a saving twice

### Acceptance criteria
1. A spec file exists under docs/scout-spec, and the change set of the run touches no file outside docs/scout-spec (in particular no file under src/)
2. The spec gives a separate verdict for each part of the owner's idea: cheap model always the scout; the hash-map-like lasting index layer; the strong model picking by key; deterministic code with the Harnessify index as base; any model and provider; short conversations; easy jobs to the cheaper model with a check
3. Each verdict cites at least one lettered item of EVIDENCE.md and at least one research source, and every place where the evidence disagrees with the owner's idea is stated in a plain sentence that names the disagreeing evidence
4. For every part judged weak as proposed, the spec describes at least one changed version that was examined before the part was given up, and says whether that version is kept
5. The spec defines a key and an entry, and contains a comparison of content hashes, symbol ids, questions in a normal form, and tasks as key kinds, with a stated choice
6. The spec states how the strong model knows which keys exist without a long list in its prompt, and gives the size in tokens of whatever does enter its prompt for that purpose
7. The spec states how a plain-word question is matched to an entry given that a hash map finds only exact keys, and what happens on a near match and on no match
8. The spec states what is stored in an entry (pointers with line ranges and hashes, or also the scout's words) and gives the reason from evidence
9. The spec states how an entry is proved fresh when code changes and how it is dropped when not, who may write an entry, and how a wrong or planted entry is caught
10. The spec gives the time complexity of each layer operation (at least lookup, write, freshness check, drop, and question match)
11. The spec states when the scout is called, with what input, what it must return (exact format), and in how many steps
12. The spec states how the scout's answer is checked by plain code before the strong model sees it, and what happens when the scout is wrong and when it finds nothing
13. The spec states the mechanism by which the strong model uses the scout INSTEAD of reading for itself, refers to the earlier pilot in which it read again, and names the measurement that would show reading again
14. The caching section contains, for each part, what is stored once, what is stored again and what is read again, with token and dollar figures at the checked list prices
15. The spec states how the layer's results enter the strong model's conversation without making it store or carry more than they save, and addresses the finding (2611.22238) that retrieved code raised cost with caching
16. The spec gives the break-even of a scout call as a formula and as a rule that plain code can apply, and states when a scout call costs more than it saves
17. The spec states when to restart a conversation, what the note contains, what is lost, how a lost detail is found again, and how the restart is offered in agents that do not allow it
18. The spec states how storing a long conversation again after a change of model or a long pause is avoided, with reference to the 13.5 and 5.5 percent shares in EVIDENCE.md A
19. The spec states how a whole job is judged easy, what checks it, when it goes up to the strong model, and what a failed attempt costs, and addresses the evidence that handing work to cheaper models raised cost in some settings (2610.15093, 2610.34241)
20. The spec names exactly one main objective: cost per correctly finished job against the plain strong agent, and defines how a job counts as correctly finished and what no worse means as a fixed margin
21. A script is committed that prints a bad, likely and good case for each part and for all together; running it again reproduces the committed output file exactly
22. The spec explains how the combined figure avoids counting any saving twice, and every assumption used by the script is named in the spec
23. The spec says whether a cut of at least half is reachable, on which kind of work, and what must be true, and gives the same statement for the 35 to 40 percent intermediate target, with figures shown with and without the one session that is 41 percent of the recorded cost
24. The proof plan lists free replays of recorded sessions before any paid test, and then one small paid test per part ordered riskiest assumption first
25. Each paid test has a pass mark, a stop line, a sample size, a price and a cap, all fixed in the spec
26. The proof plan includes all four rivals: the plain strong agent; the plain cheap agent; the agent's own built-in helper on a cheap model; a person who simply starts a fresh conversation for each job
27. The exact-behaviour section lists commands with their inputs, outputs, records, limits and failure cases
28. The spec describes the connection to Claude Code first and then to other agents, each by an extension point named in that agent's documentation, and marks any extension point that was not verified
29. The spec states the privacy of what is stored, how secrets are kept out of entries, records and scout prompts, and how hostile repositories (planted instructions, planted entries, symlinks) are handled
30. The spec contains a list of what of the present search is kept, changed or removed
31. The spec lists small build phases, each with a measured pass mark, and states what the first phase delivers when used alone
32. The research section has sources for each of the eight named topics: exploring agents and cheaper explorers; routing and escalation; lasting memory and staleness; answer caches and false hits; prompt caching rules and prices; shortening conversations; what current agents already do; open projects and their licences
33. For each paper of EVIDENCE.md section F the spec says whether it was read in full, read as abstract only, or not opened, and every other source carries the same mark
34. The prices in EVIDENCE.md are compared with the providers' own price pages, with the date of the check, and each difference found is stated; the caching rules and prices of the main providers today are tabled
35. The spec lists what current agents already do by themselves (built-in explorers, compaction, memory) with the consequence that it is not rebuilt, and lists open projects with the same aim with the licence of each
36. The design section shows how the layer, scout, restart and routing work with any model and provider, naming for each provider-specific feature used the fallback where it is absent

### Constraints
- Spec only: nothing is built
- A cheap model (Claude Haiku 5.5, or any cheaper model of any provider) is ALWAYS the scout; it does the finding and reading
- The index layer works like a hash map: a key leads directly to a compact, checked entry; entries stay and are used again by later turns, sessions and agents
- The strong model (for example Claude Opus) picks what it needs from the layer by key and does not carry whole files and searches along in its own conversation
- Deterministic code does whatever it can do exactly, cheaply and fast; the existing Harnessify index (names, definitions, callers, exact line ranges, hashes) is the base and the scout fills the gap it has
- It must work with any model and provider
- Target: cost of a finished coding job cut by at least half against the same strong agent working alone, with results no worse; honest intermediate target 35 to 40 percent
- Do not just accept the owner's idea: test each part against EVIDENCE.md and research and say plainly where the evidence disagrees; where a part looks weak, look hard for the version that works before giving it up
- Connection to Claude Code first, then other agents by their documented extension points
- Proof order: free replays of recorded sessions first, then one small paid test per part, riskiest assumption first
- Prices to use and check, in dollars per million tokens: Claude Opus 5.6 input 4, output 20, cached read 0.20, stored for an hour 8; Claude Sonnet 5.6 2, 10, 0.10, 4; Claude Haiku 5.5 0.10, 0.50, 0.01, 0.20 up to 100,000 tokens of prompt and five times as much beyond
- The number is worked out on paper, by script, with nothing counted twice and the assumptions named
- Research claims carry sources; papers known only from abstracts are read in full if possible, and the spec says so if not

### Research plan
- Topic: Cutting the cost per correctly finished coding-agent job with a cheap scout model, a lasting key-addressed index layer, short conversations and routing of easy jobs, under real prompt-caching prices
- Time range: last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters]
- Items:
  1. explorer-subagents-cheap-models | Separate exploring agents and cheaper models as explorers | What do FastContext, CodeNib, CodeGrep, 2608.29675 and similar work measure when a separate or cheaper explorer finds code for a strong coding agent: return format (pointers or prose), precision needed before it helps, effect on total cost with caching, and how often the main agent reads again? | modules: academic-papers, general-web, github-debug
  2. routing-and-escalation | Routing and escalation between models for coding | How are whole coding jobs judged easy before the run, what checks catch a failed cheap attempt, what does small-model-first then escalation save or cost per success (2611.24324, CodeRescue, 2610.34241, TurnCost), and in which settings does handing down raise cost? | modules: academic-papers, general-web
  3. agent-memory-staleness | Shared or lasting memory and notes for agents, and how they go stale | How do agent memory stores and shared notes key, validate and expire entries, what staleness and drift failures are reported, and which freshness proofs (content hashes, recompute when inputs change) work for code? | modules: academic-papers, general-web, github-debug
  4. answer-caches-false-hits | Caches of answers, question matching and false hits | What false-hit rates do semantic and normal-form answer caches show, how are plain-word questions mapped to exact keys or code names (query rewriting, name guessing by a cheap model), and what thresholds or checks keep false hits low? | modules: academic-papers, general-web, stackoverflow
  5. prompt-caching-rules-prices | Prompt caching rules and prices of the main providers today | For Anthropic, OpenAI, Google, Amazon Bedrock and at least one cheaper provider: current list prices, cache write and read prices, lifetimes, minimum sizes, what breaks a cached prefix (model change, tool list, pause), and whether the prices in EVIDENCE.md are right. | modules: general-web
  6. retrieval-cost-under-caching | Why fewer tokens is not lower cost | What do 2611.22238, TurnCost, Frames, 2607.12161 and 2610.19292 show about retrieved context, removal of old tool output, number of turns and model changes under caching, and which break-even formulas do they give that the spec can reuse or must correct? | modules: academic-papers, general-web
  7. conversation-shortening-loss | Shortening of conversations and what it loses | What do studies and vendor reports say about compaction, summaries, hand-off notes and fresh-conversation restarts: cost effect under caching, which details are lost, how often the agent must find them again, and at what size a restart pays? | modules: academic-papers, general-web
  8. built-in-agent-features | What current agents already do by themselves | What do Claude Code, Codex CLI, Gemini CLI, OpenCode, Kiro and Cursor already provide for exploring (built-in explorer helpers and their model), compaction, clearing, memory and model switching, and what are their defaults, so that nothing is rebuilt? | modules: general-web, github-debug
  9. extension-points | Documented extension points for connecting the layer | Which documented hooks, subagent definitions, MCP features, settings and command-line flags in Claude Code and the other agents let plain code add context, replace or steer file reading, start a fresh conversation with a note, and choose the model per job? | modules: general-web, github-debug
  10. getting-the-agent-to-use-it | How a strong model comes to use a helper instead of reading for itself | What evidence exists on tool offering forms (2608.11386), unprompted tool use rates, maps and pointers given at start (Stacklit, CodeScaleBench, LSP against grep studies), and closed or restricted tool sets, and which form stops reading again without losing quality? | modules: academic-papers, general-web, github-debug
  11. entry-safety-hostile-repos | Wrong or planted entries, secrets and hostile repositories | What attacks and defences are documented for poisoned agent memory, planted instructions in repositories and shared caches, and how should a written entry be verified, attributed, confined to its repository and kept free of secrets? | modules: academic-papers, general-web
  12. open-projects-licences | Open projects with the same aim and their licences | Which public projects offer a code index, context layer, scout or memory for coding agents with a cost aim (for example Aider repo map, Agentless, LocAgent, Stacklit, token-savior, context-mode, codebase-memory-mcp), what did they measure, and under which licence is each? | modules: github-debug, general-web
- Official docs to read:
  - Claude Code
  - Anthropic Claude API
  - Claude Agent SDK
  - Model Context Protocol
  - OpenAI API
  - OpenAI Codex CLI
  - Google Gemini API
  - Gemini CLI
  - Amazon Bedrock
  - OpenCode
  - Kiro CLI
  - Cursor
  - Aider
  - SQLite FTS5
  - DeepSeek API
- Academic searches:
  - FastContext exploring subagent paths line ranges coding agent token reduction
  - CodeNib index Haiku file localization cost recompute rows inputs change
  - cheap model explorer code localization hit rate fewer tokens coding agent
  - CodeGrep retrieval precision threshold coding agent tokens
  - retrieved code context raises cost prompt caching coding agent tool output pruning
  - TurnCost coding agent cost turns cache read delegation break-even
  - prompt cache write share of input spending agentic coding Frames
  - model switching cache cost downgrade upgrade pays back coding agent
  - small model first then large model escalation code generation cost
  - CodeRescue cheap retry versus escalation recovery cost
  - delegating subtasks to small open models Opus parent cost per success
  - fewer tokens is not lower cost LLM agents caching
  - tool interface design steps tokens coding agent
  - agent memory staleness invalidation long-term memory code repositories
  - semantic cache false positives LLM answer cache
  - context compaction summarization information loss coding agents
- Prior-art searches:
  - aider repo map
  - Agentless localization repair
  - LocAgent code localization graph
  - stacklit agent benchmark codebase map
  - token-savior MCP code index
  - context-mode MCP context saving
  - codebase-memory-mcp
  - code graph vs grep agent benchmark
  - LLM model router escalation coding open source
  - claude code subagent explore haiku cost

## Assumptions
- [risky] None of the 33 links in the prompt was opened at intake and nothing about their content is guessed. The research stage tries each; any that cannot be reached is listed as not opened and no conclusion rests on it.
- [risky] The README says arxiv.org, export.arxiv.org and api.openalex.org were blocked by the network settings. If they are still blocked, the papers of EVIDENCE.md section F cannot be read in full; the spec then says so for each paper and treats their figures as abstract-level claims.
- [risky] The paper numbers and figures in EVIDENCE.md section F are taken as given by the owner's side; a figure that cannot be confirmed at its source is marked unconfirmed and is not the only support for any verdict.
- [risky] No model is called for cost and no paid run is started while writing the spec. The free replays are specified (inputs, script, pass mark) but run only if the recorded sessions are reachable from this environment; otherwise the spec says they were not run.
- [risky] The 372 recorded work files behind EVIDENCE.md section A are not in the repository, so its cost shares are taken as given and cannot be recomputed here.
- [risky] A finished coding job means one task carried to its completion check (hidden tests pass, or the answer key is met). Its cost counts every model, every attempt, the scout, failed cheap attempts and escalations, at list price including cache writes and reads.
- [risky] Results no worse is fixed as a margin before any test, taken from the existing test plan: lower one-sided 95 percent bound of the correctness difference at least minus 0.10, and no more serious errors than the plain strong agent.
- [risky] The plain strong agent used as the baseline is Claude Code as shipped with Claude Opus 5.6 and default settings, including its built-in helper; the same strong model is used with and without the design.
- [risky] Costs are per token at list price. People on a subscription with usage limits are treated in a separate note, since their saving is in usage and not in dollars.
- [risky] The layer is specified as tables in the existing local SQLite index under .hfy/ of the repository, not as a separate service, so that it shares the index's hashes, locks and ignore rules.
- [risky] Entries, notes and records stay on the local machine by default and are not shared between machines or sent anywhere except as part of a prompt to the chosen model provider; sharing between people is left out of the first phases.
- [risky area] Scout calls to any provider need that provider's key. The spec requires keys to be read from the environment or the agent's own sign-in, never written to entries, records, logs or the repository.
- [risky area] Files that git ignores and files that look like secrets are never read by the scout and never stored in an entry, following the present index's rule.
- [risky] Harnessify installs no hooks and changes no agent settings by itself; the spec has the person paste or approve them, as the earlier spec ruled.
- [risky] The earlier search spec's conclusions (search is for quality, not cost; cheap-model scouts dropped from the plan) are treated as evidence to weigh, not as binding; this spec may reverse them where it gives reasons and numbers.
- [risky] Any cheaper model of any provider may serve as scout only after passing a qualification test that the spec defines (valid pointers, hit rate, price); the spec does not name a second scout model as approved.
- [risky] Paid tests are sized in the range of the earlier plans: tens of dollars per test and about 100 dollars in total unless the arithmetic shows a larger sample is needed, in which case the spec states the larger price and why.
- [risky] The saving from switching off unused connectors (Part A of the earlier spec) is not counted towards this target; it is assumed already applied to the baseline, so that the comparison is against a carefully set plain agent.
- [safe] The spec is written to docs/scout-spec/SPEC.md, with a short plain-words report in docs/scout-spec/FINAL_REPORT.md and a line added to docs/scout-spec/README.md, following the layout of the earlier search spec.
- [safe] The script for THE NUMBER is a small Python file at docs/scout-spec/raw/arithmetic.py with its output saved beside it, as in the earlier spec; it uses no model and no network.
- [safe] Two attached files (EARLIER_SEARCH_SPEC.md and TEST_PLAN.md) arrived cut off in the prompt; their full text is read from docs/scout-spec in the repository.
- [safe] The arithmetic uses Claude Opus 5.6 as the strong model and Claude Haiku 5.5 as the scout at the list prices of EVIDENCE.md after checking them; a cheaper scout of another provider is shown as a variation.
- [safe] The other agents covered after Claude Code are Codex CLI, Gemini CLI, OpenCode, Kiro and Cursor; any whose documentation cannot be reached is marked not verified.
- [safe] Every figure in the spec carries one of the labels of the earlier spec: measured, model, guess, or pass mark.
- [safe] The hidden test set on branch labels/v1 stays unopened, and new questions are proposed for any test that needs unseen ones, since the 24 hidden questions have been used.
- [safe] The spec is written in plain English in the style of the earlier specs, with a first page for the owner (verdict table, decisions only the owner can make) and the detail after it.
- [safe] Work is committed on a working branch without a pull request or merge; the owner decides what happens to it.
- [safe] Kinds of work are separated at least into investigation or question answering, bug fix or change in an existing codebase, and new builds, because the evidence shows the retrieval share differs strongly between them.

## Recommended questions
- (none)

## Original request (authoritative)

The person's own words, unedited. Where anything above differs from this, this request wins.

> Write a spec that cuts the cost of a finished coding job by at least half against the same strong agent working alone, with results no worse. Honest intermediate target: 35 to 40 percent.
>
> The owner's idea, which is the starting point:
> - A cheap model (Claude Haiku 5.5, or any cheaper model of any provider) is ALWAYS the scout. It does the finding and reading.
> - It writes what it finds into an index layer that works like a hash map: a key leads directly to a compact, checked entry. Entries stay and are used again by later turns, sessions and agents.
> - The strong model (for example Claude Opus) picks what it needs from that layer by key. It does not carry whole files and searches along in its own conversation.
> - Deterministic code does whatever it can do exactly, cheaply and fast: the existing Harnessify index (names, definitions, callers, exact line ranges, hashes) is the base, the scout fills the gap it has, above all plain-word questions about behaviour.
> - It must work with any model and provider.
> Two further savings belong to the same design, because the layer makes them possible:
> - Short conversations: when a conversation grows large, start a fresh one that needs only a small note plus keys into the layer. Avoid storing a long conversation again after a change of model or a long pause.
> - Whole easy jobs given to the cheaper model with a check, and the strong model only where it is needed.
>
> Do not just accept this. Test each part against EVIDENCE.md and research, and say plainly where the evidence disagrees. The owner wants it to work: where a part looks weak, look hard for the version that works before giving it up.
>
> The spec must answer:
> 1. THE LAYER. What is a key, and what is an entry? Compare content hashes, symbol ids, questions in a normal form, tasks. How does the strong model know which keys exist without a long list in its prompt? How is a plain-word question matched to an entry, given that a hash map finds only exact keys? What is stored: pointers with line ranges and hashes, or also the scout's words? How is an entry proved fresh when code changes, and dropped when not? Who may write, how is a wrong or planted entry caught? What is the time complexity of each operation?
> 2. THE SCOUT. When is it called, with what, what must it return, and in how many steps? How is its answer checked by plain code before the strong model sees it? What happens when it is wrong or finds nothing? How does the strong model come to use it INSTEAD of reading for itself? In an earlier pilot it read again.
> 3. CACHING. Prompt caching decides the cost. Show for each part what is stored once, stored again, and read again, and how the layer's results enter the strong model's conversation without making it store or carry more than they save. When does a call to the scout cost more than it saves? Give the break-even as a formula and as a rule that plain code can apply.
> 4. SHORT CONVERSATIONS. When to restart, what the note contains, what is lost, how a lost detail is found again, and how it is offered in agents that do not allow it.
> 5. EASY JOBS. How is a whole job judged easy, what checks it, when does it go up to the strong model, and what does a failed attempt cost?
> 6. THE NUMBER. One main objective: cost per correctly finished job against the plain strong agent. Work out on paper, by script, a bad, likely and good case for each part and all together, with nothing counted twice and the assumptions named. Say whether half is reachable, on which kind of work, and what must be true.
> 7. THE CHEAPEST PROOF. Free replays of recorded sessions first, then one small paid test per part, riskiest assumption first, each with a pass mark, a stop line, sample size, a price and a cap. Fair rivals: the plain strong agent; the plain cheap agent; the agent's own built-in helper on a cheap model; a person who simply starts a fresh conversation for each job.
> 8. EXACT BEHAVIOUR: commands, connection to Claude Code first, then other agents by their documented extension points, inputs, outputs, records, limits, failure cases, privacy of what is stored, secrets, and hostile repositories. What of the present search is kept, changed or removed. Small build phases, each with a measured pass mark, the first of them useful alone.
>
> Research must cover, with sources: separate exploring agents and cheaper models as explorers; routing and escalation between models for coding; shared or lasting memory and notes for agents, and how they go stale; caches of answers and their false hits; prompt caching rules and prices of the main providers today; shortening of conversations and what it loses; what current agents already do by themselves (built-in explorers, compaction, memory), so that nothing is rebuilt; open projects with the same aim and their licences. This is a spec only.

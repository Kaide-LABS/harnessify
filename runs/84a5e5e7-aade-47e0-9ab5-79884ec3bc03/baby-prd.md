# Baby PRD -- Whether and how deterministic code retrieval can lower the finished-task cost of AI coding agents on existing codebases, and how agents are brought to use it instead of reading for themselves

## TL;DR
- A written plan (no code) for making Harnessify's code lookup lower the bill for work an AI coding agent finishes on an existing codebase, with answers that are no worse.
- The plan first checks the owner's belief against the newest measurements and says plainly where they disagree. For example, reading is about 35 percent of cost, not 55, and agents in the measured sessions read by printing whole files through the shell.
- It picks one main thing to build out of five candidates, says what is dropped, and explains how an agent is brought to use it instead of reading the code again for itself.
- It names one target number, shows the arithmetic for whether that number can be reached, and puts a cheap, priced experiment first that can stop the project.
- You will know it works as a plan if every one of the five questions has a direct answer with numbers, sources and a pass mark for each small build step.

## Scope
narrow

## Baby PRD

### Problem
Harnessify's code search was built to make an AI coding agent's finished work cheaper, but nothing so far shows that it does. The newest measurements (EVIDENCE.md, eight Claude Code sessions on one Python repository) put code and text read through tools at 35.0 percent of cost, not the earlier 55. All reading went through shell commands, and about 80 percent of the text read came from commands that printed whole files. No search was a plain-language question. The fixed start (22.6 percent) and unused connected-app tool lists (15.9 percent) together cost more than reading. In an earlier pilot, agents handed evidence read the code again anyway, and whether an agent stops reading for itself when given the right code is not known. The older documents (SAVINGS_ESTIMATE.md, REDESIGN_PLAN.md, TEST_PLAN.md) were written before the correction and still carry the 55 percent figure, the plain-word-question focus and the 60-percent-of-cost goal. A single spec is needed that tests the owner's premise against this evidence, chooses one road, sets one honest target with the arithmetic shown, and puts a cheap experiment that can stop the project before any large build.

### Users / who it's for
The owner of Harnessify, who decides whether to fund the build and the first experiment; the engineers or agents who will build from the spec; and, in the end, people who run AI coding agents (Claude Code and others, on any model or provider) on existing codebases and pay for them by the token or by subscription limit.

### In scope
- A spec document only: no product code, no experiment run, no model or paid service called to produce it
- Reading every attached file, EVIDENCE.md first, and treating EVIDENCE.md as the winner wherever it disagrees with an older document
- Testing the owner's premise (an agent spends much of its cost finding and reading code; plain deterministic code with no model in the main path can hand it the right code exactly, cheaply and fast; no dependence on one model or provider) against the evidence, and stating plainly where the evidence disagrees
- Question 1: comparing on evidence and expected saving at least (a) better search ranking including plain-word questions, (b) replacing whole-file reads with an outline plus only the needed parts, exact and expandable, (c) one call that returns a complete evidence pack built by following calls, imports, tests and settings through the code, (d) trim [OSA: truncated, the planner wrote 556 characters]
- Question 2: how the agent comes to use the tool INSTEAD of reading for itself, covering how the tool is offered, what it must guarantee so that an agent can trust it, whether the agent's own reading tools are changed, wrapped or limited, and how this works across different agents
- Question 3: the primary objective as ONE number, measured on finished tasks against the plain agent with quality held equal, with the arithmetic from the evidence worked out on paper showing whether the design can reach it, before any code is written
- Question 4: the cheapest experiment that could prove the design wrong, the result that stops the project, a price estimate, its place first before any large build, and a task set that is not tuned on and then used as proof
- Question 5: exact behaviour, covering inputs, outputs, limits, algorithms with their cost (Big O), freshness when files change, what is said when nothing is found, languages covered, secrets and planted instructions in code, and how each part is tested
- Saying what in the repository is reused where it earns its place and what is to be deleted
- Research with sources on: how current coding agents retrieve code and why (search on demand against an index); published measurements of retrieval's effect on finished tasks and cost; tree-sitter, repository maps, code graphs, language servers and trigram indexes; context compression and its harm; prompt caching rules and how changing the context  [OSA: truncated, the planner wrote 453 characters]
- Build phases that are small, each with a measured pass mark

### Out of scope
- Writing, changing or deleting any product code, tests, benchmarks or CI files (the spec says what to delete; it deletes nothing)
- Running the first experiment or any other paid or model-calling run
- Writing new task sets, questions or answer keys
- Editing the older documents in docs/search-spec or docs/results
- Promising the old goal of finished work at 60 percent of the cost unless the spec's arithmetic supports it
- Any design that depends on one model or one provider, or that puts a model in the main retrieval path
- Work on new (greenfield) projects, where earlier measurements found little reading to save
- The writing-limit idea on branch plan/writing-limit, beyond what the attached SAVINGS_ESTIMATE.md already says about it

### Acceptance criteria
1. A single spec file exists at docs/search-spec/SPEC.md and no file outside docs/search-spec is added, changed or deleted by this work
2. The spec has five sections that can each be matched by heading to one of the five questions in the request, and each gives a direct answer and does not defer it
3. The spec contains a section that lists each part of the owner's premise and marks it as supported, contradicted or untested by the evidence, with the EVIDENCE.md figure cited for each
4. Every cost-share figure the spec relies on matches EVIDENCE.md (reading 35.0 percent pooled, fixed start 22.6, connected-app lists 15.9), and every place where an older document's figure (such as 55 percent reading) is overridden is named
5. The spec states the three reading-behaviour findings from EVIDENCE.md (all reading through shell commands with dedicated read and search tools never used; about 80 percent of text read from whole-file printing commands; no plain-language search) and says for each candidate design whether it would have been called at all under that behaviour
6. A comparison table covers options (a) to (e) and any added idea, with a column for evidence and a column for expected saving as a number or range, each labelled measured, model or guess
7. Exactly one option is named as the main road, and each other option is marked as dropped, deferred or kept as a supporting part with a reason
8. The spec states how the tool is offered to the agent, lists the guarantees it makes (each written as a checkable property), and says explicitly whether the agent's own reading tools are changed, wrapped, limited or left alone
9. The spec names at least two different agent harnesses, at least one of which does not run a Claude model, and states for each the mechanism by which the tool is offered and reading is redirected, marking which mechanisms are verified from that harness's official documentation and which are unproven
10. The primary objective is one number with a stated definition (what is divided by what, over which tasks, at which prices, against which baseline) and a stated quality condition that must hold for it to count
11. The arithmetic for that number is shown step by step from EVIDENCE.md figures, can be recomputed by hand from the figures in the spec, and ends in a stated verdict on whether the design can reach the target
12. The spec either does not promise finished work at 60 percent of the cost, or shows arithmetic whose result is at or below 0.60 of baseline cost
13. The first build phase in the spec is an experiment, placed before any phase of more than a few hundred lines of code, with a price estimate in dollars, the number of runs, and a numeric result that stops the project
14. The experiment's task set is stated to be separate from every set already used for tuning or measurement (the eight sessions t1 to t8, practice, dev, the sealed 24 questions), and the spec states a rule that keeps tuning tasks and proof tasks apart
15. For every command or tool the spec defines, it gives inputs, outputs, size limits and the exact text returned when nothing is found
16. Every algorithm and data structure named has a stated Big O cost for build, update and query
17. The spec states how freshness is kept when files change and what the tool returns for stale or moved evidence
18. The spec lists which languages are covered and what happens for a language that is not
19. The spec states the behaviour for secrets (including files git ignores) and for planted instructions in code, and a test for each
20. Every behaviour in the exact-behaviour section has a named test or measurement with a pass mark
21. Each existing file in src/ and bench/ is listed with a verdict of keep, change or delete
22. Every research topic named in the request has at least one cited source with a link or full reference, and each open project listed has its licence stated
23. Every build phase has a size estimate and a numeric pass mark fixed before the phase runs
24. Every number in the spec that is not a measurement is labelled as an estimate, model or guess

### Constraints
- Spec only: no code is written and nothing is built
- EVIDENCE.md is read first and wins wherever it disagrees with an older document
- The premise is to be tested, not accepted; disagreement with the evidence must be stated plainly
- No model in the main retrieval path; plain deterministic code
- Must not depend on one model or provider
- The one-number objective is measured on finished tasks against the plain agent with quality held equal
- The 60-percent-of-cost goal is not to be promised unless the arithmetic supports it
- The arithmetic is done on paper from the evidence before any code is written
- The disproving experiment comes first, before any large build, with a price estimate and a stop result
- A task set must not be tuned on and then used as proof
- Reuse what exists in the repository where it earns its place, and say what to delete
- Research claims carry sources; open projects carry licences
- Build phases are small, each with a measured pass mark
- Costs in the evidence are at list price per million tokens: cache write $8 (one-hour setting), cache read $0.20, output $20
- The evidence is eight single-run sessions on one Python repository with one model and one harness, and the spec must carry that limit into every conclusion drawn from it

### Research plan
- Topic: Whether and how deterministic code retrieval can lower the finished-task cost of AI coding agents on existing codebases, and how agents are brought to use it instead of reading for themselves
- Time range: 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters]
- Items:
  1. agent-retrieval-practice | How current coding agents retrieve code, and why | Which shipping coding agents (Claude Code, Codex CLI, Cursor, Aider, Cline, OpenCode, Kiro, Sourcegraph Amp and Cody) use on-demand search with grep and file reads, which use a prebuilt index or embeddings, what reasons their makers give, and what that implies for a bolt-on index? | modules: general-web, github-debug
  2. retrieval-effect-on-finished-tasks | Published measurements of retrieval's effect on finished tasks and cost | What do published studies and benchmarks report about how retrieval quality, oracle context or repository maps change task success, token use and dollar cost on finished coding tasks, and how large are the effects compared with the 35 percent reading share measured here? | modules: academic-papers, general-web
  3. outline-and-partial-reads | Tree-sitter outlines and reading only the needed parts of a file | How do tree-sitter parsing, queries and incremental re-parsing work and what do they cost (time, memory, binary size, Node bindings or WASM, licence per grammar), and what measured token savings and failure cases exist for tools that return a file outline plus expandable exact ranges in place of whole files? | modules: general-web, github-debug, academic-papers
  4. repository-maps | Repository maps | How are repository maps built and ranked (for example Aider's graph-ranked map), how large are they in tokens at different repository sizes, where do they sit in the prompt, and what measured effect do they have on success and cost? | modules: general-web, github-debug, academic-papers
  5. code-graphs-and-evidence-packs | Code graphs and one-call evidence packs | What do call, import, test and settings graphs (SCIP, LSIF, stack graphs, graph-based agent tools) cost to build and query, how exact are they without type information, and is there published evidence that following graph edges from a question yields a complete evidence pack, given that the attached review found only 2 of 14 missed ranges one call away? | modules: academic-papers, general-web, github-debug
  6. language-servers | Language servers as a retrieval source for agents | What do language servers give an agent (definitions, references, symbols) that name matching cannot, what are their start-up time, memory, per-language set-up and failure modes, and how do projects that expose them to agents report cost and correctness? | modules: general-web, github-debug, stackoverflow
  7. trigram-and-fulltext-indexes | Trigram and full-text indexes for code search | How do trigram indexes (Russ Cox's design, Zoekt, GitHub code search) and SQLite FTS5 including its trigram tokenizer answer regular-expression and substring searches, at what Big O and index size, and would they beat git grep or ripgrep on repositories from 10 thousand to several million lines for the name-and-alternation patterns agents actually use? | modules: general-web, github-debug, stackoverflow
  8. context-compression-and-harm | Context compression, tool-output trimming and their harm | What do published measurements say about trimming, de-duplicating, masking or summarising tool output and compacting context: how much cost they save, when they lower task success, and which forms (exact elision with expansion, observation masking, prompt compression by a model) are safest? | modules: academic-papers, general-web
  9. prompt-caching-and-fixed-overhead | Prompt caching rules, context changes and the fixed part of a session | For each major provider, what are the prompt caching rules (prices, lifetimes, breakpoints, minimum sizes, what invalidates a prefix, how tool-list or connected-app changes affect it), what does Claude Code do by default, and which fixed-overhead levers (deferred tool loading, shorter tool lists, warm starts, cache lifetime) are settings rather than a product? | modules: general-web, github-debug
  10. agent-behaviour-with-evidence | How agents behave when handed evidence | What published or documented evidence exists on whether agents trust supplied context or re-read and re-verify it, what raises or lowers adoption of a new tool over built-in habits (tool descriptions, instructions files, output guarantees, completeness statements), and how large the run-to-run spread in agent cost is? | modules: academic-papers, general-web, github-debug
  11. offering-and-redirecting-across-agents | Offering a tool and redirecting an agent's own reading across harnesses | Which mechanisms exist in each harness to offer a tool and to change, wrap or limit built-in reading (MCP servers, shell commands on the path, hooks that rewrite or block tool calls, permission rules, instruction files such as AGENTS.md, skills), what each adds to the fixed prompt, and how secrets and planted instructions in returned text are handled? | modules: general-web, github-debug, stackoverflow
  12. open-projects-and-licences | Open projects that attempt the same, with licences | Which open projects aim to cut agent reading cost (repository maps, code-graph servers, symbol-level read tools, output-trimming proxies, repository packers, semantic code search servers), what do they claim or measure on finished tasks, what can be reused, and under which licence is each? | modules: github-debug, general-web
- Official docs to read:
  - Claude Code
  - Anthropic Messages API prompt caching
  - Anthropic API pricing
  - Model Context Protocol
  - OpenAI API prompt caching
  - OpenAI Codex CLI
  - Google Gemini API context caching
  - Amazon Bedrock prompt caching
  - OpenCode
  - Kiro CLI
  - Cursor
  - Aider
  - AGENTS.md
  - tree-sitter
  - Language Server Protocol
  - SCIP
  - Zoekt
  - ripgrep
  - git grep and git ls-files
  - SQLite FTS5
  - Node.js node:sqlite
  - Serena
  - codebase-memory-mcp
  - universal-ctags
- Academic searches:
  - retrieval quality effect on repository-level coding agent task success and cost SWE-bench
  - oracle context versus retrieved context SWE-bench localization ablation
  - agentless localization repository-level program repair cost
  - repository map code graph LLM agent repository-level code generation evaluation
  - code knowledge graph retrieval for LLM software engineering agents
  - observation masking versus LLM summarization context management coding agents cost
  - prompt compression harm downstream task accuracy LLM
  - tool output truncation effect on agent performance
  - LLM agents ignore or re-verify provided context trust in retrieved evidence
  - token cost breakdown of LLM coding agent trajectories file reading share
  - context length degradation long context LLM coding agents
  - retrieval-augmented code generation benchmark repository level
- Prior-art searches:
  - aider repo map tree-sitter pagerank
  - MCP server code symbols outline read symbol body language server agent
  - tree-sitter file outline expand range tool for coding agents
  - code graph MCP server call graph callers callees
  - token reduction proxy CLI output coding agent
  - Claude Code hook rewrite Bash cat to outline
  - trigram index code search regex zoekt
  - repository packer context for LLM tree-sitter compress
  - semantic code search MCP server claude code index
  - SWE-bench localization retrieval baseline BM25 repository

## Assumptions
- [risky] Other files already in the repository (PLAN.md, README.md, docs/results, src, bench) may be read to ground the spec, but files the documents mention that are not in this checkout (the eight session transcripts, review/ scripts, evals/ question sets, branch plan/writing-limit) are not guessed at; the spec uses only the figures reported about them and says so.
- [risky] The current branch's src is at index schema version 7 and has no src/lexer.ts or src/faults.test.ts, so the fixes in SEARCH_FAULTS_REPORT.md (branch fix/search-faults, schema version 8) are not merged here. The spec treats the fixed code as the intended base and names merging that branch as a precondition of any build.
- [risky] 'No model in the main path' is read as: the call the agent makes is answered by code alone, so the cheap-model scout step of the earlier `hfy ask` design cannot be the main road; a model may appear only in an optional side path or in offline testing, if at all.
- [risky] The ONE number is expressed as a cost ratio: all-in cost per finished task with Harnessify divided by the plain agent's cost on the same tasks, at list price, pooled as a geometric mean over tasks. Its target value comes from the spec's arithmetic and is not set at intake.
- [risky] 'The plain agent' means the same harness, model and settings as shipped, without Harnessify, with no tool taken away. Because the 15.9 percent connected-app text is a setting, the number is reported both with that text present in both arms and with it removed from both arms.
- [risky] 'Quality held equal' means non-inferiority on answer keys or hidden tests written before any run and graded without knowing the arm, with the allowed margin fixed in the spec before the experiment.
- [risky] Arithmetic uses the list prices in EVIDENCE.md (cache write $8 at the one-hour setting, cache read $0.20, output $20 per million tokens). Research checks the provider's current price and caching pages, and the spec states any difference and its effect on the result.
- [risky] 'Across different agents' is taken to mean at least Claude Code plus the other harnesses the attached plans name (OpenCode, Kiro CLI, Codex CLI) and at least one non-Claude model. Since all evidence comes from Claude Code alone, behaviour elsewhere is marked unproven in the spec.
- [risky] The existing stack (TypeScript on Node with the built-in SQLite and FTS5, no added dependencies so far) is the default base. Any new dependency the spec proposes, such as tree-sitter grammars, must be justified with its licence, size and a measured reason.
- [risky] The spec is added on the current branch (plan/search-spec) as a new file; no other branch is changed and no history is rewritten.
- [risky] If the arithmetic shows the chosen road cannot reach a worthwhile target, the spec may recommend a smaller goal or stopping, and may point to free settings changes (cache lifetime, connected-app lists) as worth more than the product; this is treated as a valid outcome of 'test the premise'.
- [safe] The spec is delivered as one Markdown file at docs/search-spec/SPEC.md, beside the attached documents, with its sources listed inside it.
- [safe] The attached files are the seven documents in docs/search-spec (EVIDENCE, SAVINGS_ESTIMATE, REDESIGN_PLAN, TEST_PLAN, PHASE1A_FINAL_REVIEW, SEARCH_FAULTS_REPORT and the request itself); REDESIGN_PLAN and TEST_PLAN arrived in two parts each and are read as whole documents.
- [safe] The first experiment is designed and priced in the spec but not run; nothing is spent without the owner's explicit approval, and the spec proposes a hard spending cap.
- [safe] The task sets already used (the eight sessions t1 to t8, the practice and dev questions, the sealed 24 questions) count as tuning material. Proof tasks are new, written before any run, and kept away from whoever tunes the design.
- [safe] Languages the spec must take a position on are those already tested or handled in the repository's documents: Python, JavaScript and TypeScript, and Go as measured, with Rust, Java, C and C++, C#, PHP, Ruby, Kotlin, Scala and Swift stated as covered, partly covered or not covered.
- [safe] The spec follows the house style of the attached documents: plain English, every non-measured number labelled as estimate, model or guess, and pass marks fixed before a phase runs.
- [safe] The private repository named in the evidence (mizan) and the public test repositories are not checked out or inspected for this work. Statements about them rest on the attached documents.

## Recommended questions
- (none)

## Original request (authoritative)

The person's own words, unedited. Where anything above differs from this, this request wins.

> Write a spec that makes Harnessify's code retrieval actually cut the cost of finished work done by an AI coding agent on an existing codebase, with answers no worse.
>
> The owner's premise: an agent spends much of its cost finding and reading code. Plain, deterministic code (no model in the main path) should be able to hand it the right code, exactly and cheaply, and fast through good algorithms and data structures. It must not depend on one model or provider. The owner is convinced the premise is right and that the open question is how to make it work. Do not just accept this: test the premise against the evidence and say plainly where the evidence disagrees.
>
> Read every attached file, EVIDENCE.md first: it holds the newest measurements, and where it disagrees with an older document it wins.
>
> The spec must answer:
> 1. What is the right thing to build? Compare at least these on evidence and expected saving, and any better idea research finds: (a) better search ranking, including plain-word questions; (b) replacing whole-file reads with an outline plus only the needed parts, exact and expandable; (c) one call that returns a complete evidence pack for a question, built by following calls, imports, tests and settings through the code; (d) trimming or de-duplicating what tools return, whatever the agent asks; (e) taking work out of the fixed part of each session. Choose one main road and say what is dropped.
> 2. How does the agent come to use it INSTEAD of reading for itself? In an earlier pilot, agents given evidence read the code again anyway. This is the most important unknown. Cover how the tool is offered, what it must guarantee so that an agent can trust it, whether the agent's own reading tools are changed, wrapped or limited, and how this works across different agents.
> 3. What is the primary objective as ONE number, measured on finished tasks against the plain agent, with quality held equal? Work out on paper from the evidence whether the design can reach it, with the arithmetic shown, before any code is written. Do not promise the old goal of finished work at 60 percent of the cost unless the arithmetic supports it.
> 4. What is the cheapest experiment that could prove the design wrong, and what result stops the project? It must come first, before any large build, with a price estimate. A task set must not be tuned on and then used as proof.
> 5. Exact behaviour: inputs, outputs, limits, algorithms with their cost (Big O), freshness when files change, what is said when nothing is found, languages covered, secrets and planted instructions in code, and how each part is tested.
>
> Reuse what exists in the repository where it earns its place, and say what to delete. Research must cover, with sources: how current coding agents retrieve code and why (search on demand against an index); published measurements of retrieval's effect on finished tasks and cost; tree-sitter, repository maps, code graphs, language servers and trigram indexes; context compression and its harm; prompt caching rules and how changing the context affects cost; how agents behave when handed evidence; and open projects that attempt the same, with licences. Build phases must be small, each with a measured pass mark. This is a spec only.

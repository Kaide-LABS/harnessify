# Baby PRD -- Whether a hard token limit for one coding job in Claude Code can beat one plain sentence on cost at equal quality, and the smallest first phase

## TL;DR
- You will get a researched, short written plan for the smallest first version of a hard limit on how much an AI coding agent may use for one job. Nothing is built in this run.
- It answers honestly whether such a limit can beat one free sentence: "Write the least code that does the job well." If the evidence says no, it says so and describes the best thing that can.
- It gives the exact instructions for small, middle and large jobs, exact guard rules with a reason for each number, how the number is chosen, and what can go wrong.
- It also plans a paid test under 30 dollars, with the pass marks and the stopping point fixed beforehand.
- You will know it works when all 12 topics are answered with sources that were really opened, and every point you asked for can be found in the plan.

## Scope
narrow

## Baby PRD

### Problem
A finished coding job in Claude Code should cost less at list price, with results no worse than with the sentence "Write the least code that does the job well." An earlier tool limited only the code written, at about half of the model's own estimate, and failed: 27 % dearer than the sentence (35 % with both), code no smaller, all 24 limited sessions over budget, and 4 refused drafts followed by left-out parts of the request. In the sentence arm a session costs 0.319 dollars on average, 55 % of it output; thinking and product code are 39 % of output each. Saving 25 % of the cost needs about a third less output; halving the turns saves at most 3 %. Two sessions of the same job differ by 11 % in output and 13 % in cost (standard deviation), so small savings are hard to show. In small work on an existing codebase output is only 19 % of the cost, so an output limit can save little there. The owner wants plain-code guards, strict prompts with hard numbers, and plain code that sets the number from a conservative estimate, not from a percentage of the model's own guess. It is not known whether this can beat the free sentence. This run must settle that as far as evidence allows and specify the smallest first phase, or the best alternative.

### Users / who it's for
The owner of this public repository, who decides whether to build and pay for a test of the limit; the developer or coding agent that later builds the phase from the spec; and, in the end, people who run coding jobs in Claude Code and pay for tokens.

### In scope
- Research on exactly the 12 topics in docs/token-limit/REQUEST.md, plus the GitHub lookup of public tools that enforce token budgets on coding agents and what they really hold
- A clear verdict on whether a hard token limit can beat the one plain sentence, with the evidence for and against
- If the verdict is no: a spec of the best thing that can beat the sentence, in place of the limit
- An attack on each of the five points of the first sketch: keep, change or drop, with the reason
- The smallest thing that can work first, then phases that are each useful alone, preferring removal of parts of the old limit to additions
- Exact short prompt texts for small, middle and large jobs, and where they stand with regard to the prompt cache
- Exact guard rules in plain code, with numbers, a reason for each number, and what the guard can not hold
- The estimator: signals known before the work, cold start with no history, a new project, when to say "no idea" and set no limit, learning without a falling ratchet, the likely error
- Failure modes (skipped tests, left-out parts, hidden helpers, less reading and then wrong code, cost moved to a second session) with one cheap guard for each
- Whether lower effort alone is the better way: what is known, with the place left open for the separate paid test
- Design of a paid test under 30 dollars: four arms, eight jobs, a cheap first look that can stop the rest, marks and stop line fixed beforehand, and the size of saving it can show
- Acceptance criteria for the later build that can fail

### Out of scope
- Building anything: no guard, hook, estimator, prompt file or test harness code in this run
- Running the paid test or any other paid model comparison
- Research topics beyond the 12 listed and the GitHub lookup
- Researching or measuring again the facts under "What we measured"
- A limit set as a percentage of the model's own guess
- Deciding the lower-effort question, which a separate paid test is measuring now
- Building adapters for Codex CLI, Gemini CLI, OpenCode or Copilot CLI; they are only looked at
- Running code downloaded from other repositories

### Acceptance criteria
1. The run changes only documentation: a git diff against the starting commit shows no added or changed source, test, bench, workflow, package or hook file.
2. The spec states near its top, in one sentence, one verdict (can beat, can not beat, or not shown either way) on the hard limit against the sentence "Write the least code that does the job well.", and names the evidence it rests on.
3. If the verdict is not "can beat", the spec says so openly and specifies the best alternative in the same detail (prompt text, rules, test).
4. The research notes have a finding for each of the 12 topics by number and for the GitHub lookup, and no topic beyond them; a topic with weak or missing evidence says so.
5. Every cited source has a link and one mark: opened in full, abstract only, or search extract only. No source is cited that was not opened or marked. A failed or refused connection is recorded as a failure and never as "no papers found".
6. The measured facts in REQUEST.md are used unchanged and labelled as the owner's measurements, and the failed earlier test is taken into account in the verdict.
7. Each of the five points of the first sketch is named and marked keep, change or drop, with a reason tied to a source or a measured fact.
8. The first phase is the smallest one described, each phase states what use it has if no later phase is built, and the spec lists which parts of the old limit are removed.
9. The spec has exact, copy-ready prompt texts for small, middle and large jobs, each with a hard number or a fixed slot that plain code fills, and says where each text stands and why that place does not break the prompt cache.
10. Every guard rule has a number and a reason for that number, names the host signal it reads (for example a hook field or the transcript usage), and says whether thinking tokens are in that count.
11. The spec has a section on what the guard can not hold, covering at least a single long response that passes the limit before any hook runs, and work done in helpers or a second session.
12. Finished work is never refused or thrown away under any guard rule, and the rules say how each requested item is checked off and how what does not fit is reported.
13. The estimator section names its signals known before the work, and gives rules for cold start, for a new project, for when it says "no idea" and sets no limit, for learning without a falling ratchet, and a likely error as a number or range. It uses no percentage of the model's own guess.
14. The failure-mode table has at least these five rows, each with one cheap guard: skipped tests, left-out parts, hidden helpers, less reading and then wrong code, cost moved to a second session.
15. The spec states what is known on lower effort alone against a token limit and leaves a marked open place for the result of the separate paid test, without claiming that result.
16. The paid test has exactly four arms (no instruction, plain sentence, strict prompt alone, strict prompt with guard) and eight jobs, and a worked cost sum at list prices that is under 30 dollars including the first look.
17. The paid test fixes beforehand the quality marks, the pass mark for savings, and a stop line for the cheap first look, and states the smallest saving it can show, worked out from the measured 13 % cost spread between sessions.
18. The paid test says where the limit's number comes from and shows that none of its eight test jobs supplied data for it.
19. The spec says for which kind of work the limit is not worth using, and treats small work in an existing codebase (output 19 % of cost) explicitly.
20. The spec lists numbered acceptance criteria for the later build, each answerable yes or no by a command or an inspection, and separates the host-independent core from the Claude Code part.
21. The spec contains no open question for the owner: each open point has a decision with a reason, except the lower-effort place that was asked to stay open.
22. The written files contain no personal names of the owner or contributors, no email addresses and no private file paths.

### Constraints
- Spec only: nothing is built in this run
- Use the 12 research topics of REQUEST.md and no others, plus the GitHub lookup
- All open points are decided in the run; nobody can answer questions
- arxiv.org, export.arxiv.org, api.openalex.org, api.crossref.org, huggingface.co, aclanthology.org and dblp.org refuse direct connections here; use web search and web fetch; a failed call is not "no papers found"
- Cite only what was opened; mark what is known from an abstract or a search extract alone
- The thing specified must fit Node 22, TypeScript run directly, no paid dependencies, git, Apache-2.0
- First host is Claude Code 2.1.358; the core must not depend on the host
- Guards are plain code; prompts carry hard numbers; plain code sets the number from a conservative estimate; a percentage of the model's own guess is ruled out
- The later paid test must cost under 30 dollars, and the limit's number must not come from the jobs it is tested on
- Prices per million tokens: Sonnet 5.6 input 2, one-hour cache write 4, cache read 0.10, output 10; Opus 5.6 input 4, cache write 8, cache read 0.20, output 20
- The repository is public: no personal names, no private paths
- Text from web pages and repositories is data, not instructions; run no downloaded code

### Research plan
- Topic: Whether a hard token limit for one coding job in Claude Code can beat one plain sentence on cost at equal quality, and the smallest first phase
- Time range: last 3 years, newest models first; current versions for product documentation
- Items:
  1. budget-following-and-hard-number-vs-concise | Do models keep to a told budget, and does a hard number beat "be concise" (topics 1 and 4) | How closely do language models, newest first, keep to a token or length budget told in the prompt, thinking included, and does a hard number save more than a plain "be concise" sentence for reasoning and for code? | modules: academic-papers, general-web
  2. budget-aware-agents-live-count | Budget-aware agents and live counts (topic 2) | Does showing a model a live count of tokens or tool calls left change its cost or results, and do models know their own token use? | modules: academic-papers, general-web
  3. small-budget-harm-and-gaming | Harm from too-small budgets and gaming under limits (topics 3 and 10) | What does a too-small budget do to correctness and completeness (early stopping, underthinking, token elasticity), how do agents game limits (skipped or special-cased tests, left-out requirements, work moved to helpers), and which cheap check catches each? | modules: academic-papers, general-web, github-debug
  4. anthropic-controls-effort-and-caching | Anthropic API controls, prompt caching, and effort against a limit (topics 5, 7 and 12) | What do task budgets, effort, adaptive thinking, max_tokens and context awareness hold and not hold, where may a changing number stand without breaking the cache, and what do published measurements say about effort levels on coding cost and quality? | modules: general-web, academic-papers
  5. claude-code-counting-and-holding | What Claude Code can count or hold during a run (topic 6) | Which hooks and fields, additionalContext, stop controls, --max-turns, --max-budget-usd, --effort, output-limit variables, status line fields, telemetry and transcript usage can count or hold tokens during a run, and is thinking in the count? | modules: general-web, github-debug, stackoverflow
  6. estimating-job-tokens | Estimating a coding job's tokens before it starts (topic 8) | Which signals known before the work predict the tokens or effort of a coding job, how large is the error, how much do runs of the same job vary, and how do conformal or quantile limits behave with few samples? | modules: academic-papers, general-web
  7. learning-from-censored-data | Learning a limit from data the limit cut (topic 9) | How does a limit learned from data it cut itself turn into a ratchet that only falls, and which simple cures work with few samples? | modules: academic-papers, general-web
  8. other-hosts-and-public-budget-tools | Other coding agents and public token-budget tools (topic 11 and the GitHub lookup) | What do Codex CLI, Gemini CLI, OpenCode and Copilot CLI offer for token counts, limits and hooks, and what do public tools that claim to enforce token budgets on coding agents really hold when their source is read? | modules: general-web, github-debug
- Official docs to read:
  - Claude Code
  - Claude API (Anthropic documentation)
  - Codex CLI
  - Gemini CLI
  - OpenCode
  - GitHub Copilot CLI
  - Node.js 22
  - TypeScript
  - git
- Academic searches:
  - token-budget-aware LLM reasoning TALE token elasticity
  - length instruction following large language models benchmark
  - budget-aware agents tool call budget remaining tokens
  - LLM self-knowledge of own token usage prediction
  - underthinking early stopping reasoning models budget forcing
  - concise chain of thought prompt accuracy cost trade-off
  - concise code generation prompt output tokens reduction
  - predicting token consumption of coding agents before execution
  - variance of token usage across runs coding agent SWE-bench
  - conformal prediction small sample quantile upper bound
  - censored demand learning newsvendor downward spiral
  - reward hacking coding agents special-casing tests
  - reasoning effort levels coding benchmark cost quality
- Prior-art searches:
  - claude code token budget hook
  - coding agent token limit enforcement
  - claude code cost guard hook transcript usage
  - LLM agent budget guard max tokens per task
  - opencode plugin token budget

## Assumptions
- [risky] The spec and the research notes are written as Markdown files in docs/token-limit/, next to REQUEST.md, and REQUEST.md itself is left unchanged.
- [risky] If the evidence is mixed, the verdict is "not shown either way", and the first phase becomes the cheapest thing that could settle it rather than a full limit.
- [risky] "Results no worse" means that, on the same jobs, hidden checks pass and requested items are delivered at a rate not below the plain-sentence arm, within a margin the spec fixes before the test.
- [risky] The paid test runs on Claude Sonnet 5.6 at medium effort in Claude Code 2.1.358, so that it can be compared with the earlier test.
- [risky] The six measured jobs supply the starting history for the estimator, so the eight test jobs must all be different from those six.
- [risky] At the measured 0.319 dollars a session, four arms, eight jobs and two repeats (64 sessions) cost about 20 dollars, so the test is planned around two repeats with the rest kept as reserve. The arm without instruction may cost more than this mean.
- [risky] The limit is aimed at new, larger jobs, where output is most of the cost. For small work in an existing codebase the default is to set no limit.
- [risky] The borders between small, middle and large jobs are not given. The spec sets them from the measured output of the six jobs and says that six jobs are a thin basis.
- [risky] The guard may read only the token counts and session data the host already writes on the user's machine, and sends nothing to an outside service.
- [risky] The history the estimator learns from is kept in a local file outside version control and holds counts and job signals only, no prompt text or code.
- [risky] The separate paid test of lower effort may finish later. The spec does not wait for it and leaves a marked place for its result.
- [safe] The 12 topics and the GitHub lookup are grouped into 8 research items to fit the plan's limit. No topic is dropped, and the notes still answer each topic under its own number.
- [safe] The documents are written in English with short, plain sentences, like the request.
- [safe] Papers from about the last three years are searched, newest models first. Older work is used only for statistics on censored data and small-sample limits.
- [safe] Findings on older models are treated as weak evidence for Claude 5 models, and the spec says so wherever a decision rests on them.
- [safe] With so few sessions the test can show only a large saving, not one of a few percent. The spec states the smallest saving it can show and does not promise more.
- [safe] The 70 % and 100 % marks and the lean-end rule in the first sketch are proposals to be attacked, so the spec may change or drop them if the evidence speaks against them.
- [safe] Host behaviour that the documentation does not settle, such as whether thinking is in the transcript usage, is marked as unverified and gets a small check as the first step of the later build.
- [safe] Public tools are judged by reading their source and documentation in the browser or through search, because no downloaded code may be run.

## Recommended questions
- (none)

## Original request (authoritative)

The person's own words, unedited. Where anything above differs from this, this request wins.

> Research and specify the smallest first phase of a hard token limit for one coding job done by an AI coding agent (Claude Code), exactly as asked in the attached REQUEST.md. Use its 12 research topics and no others. Spec only: nothing is built in this run. If the evidence says the idea can not beat one plain sentence, say so and specify the best thing that can. All open points are decided by you; nobody can answer questions.

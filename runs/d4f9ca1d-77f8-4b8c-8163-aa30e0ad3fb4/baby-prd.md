# Baby PRD -- An adapt layer beside a coding agent: learning rules for the agent from what one person typed, enforcing them by code checks, scoped rules and settin [OSA: truncated, the planner wrote 211 characters]

## TL;DR
- A written plan (no software) for the "adapt layer": a helper beside a coding assistant that learns the person's working rules from what they typed and asks before any rule takes effect.
- The plan says how each rule is put in the cheapest place that works, how each change gets a price and a count, and how anything that does not earn its place is switched off.
- Before writing it, the design is tested hard against research, official documentation and rival tools, and the plan says plainly where the design is wrong or fragile.
- It works if the document covers all 15 required parts, answers the 6 hard questions, marks every guess as a guess, and is exact enough for another model to build from without asking.
- Nothing is built, no paid benchmark is run, and only invented people appear in it.

## Scope
narrow

## Baby PRD

### Problem
Coding agents make a person repeat the same instructions, and the usual fix (one more standing sentence in every request, or a memory the agent writes by itself) is costly, often not followed, open to planted text, and never removed. The owner wants software that reshapes itself around the one person using it, from any signal, with any model and provider, safely with skills and private data. A first design was judged against evidence (CRITIQUE.md, EVIDENCE.md) and replaced by a combined design: Adapt learns rules for the agent from what the person typed, puts each in the cheapest form that works, keeps a price and a count for each, and removes by itself what does not earn its place. That combined design is not yet tested against research, documentation and prior art, and not yet written down exactly enough to build. This run must attack it, say where it is wrong, and produce a specification another model can build from without asking. Specification only: nothing is built and no paid benchmark is started.

### Users / who it's for
The owner of the product, who decides whether and in what order to build; and the model or engineer who will build the adapt layer from the specification without asking questions. The software specified is for one person working with a coding agent (Claude Code first, KStack second; later Codex CLI, Gemini CLI, Copilot, Cursor), and later for people in fields outside coding such as education and agriculture.

### In scope
- A specification only, written to the repository, for the adapt layer as described in REQUEST.md, with CRITIQUE.md (section 4, the combined design) and EVIDENCE.md as its basis
- Testing the combined design hard against research, official documentation and prior art, and saying where it is wrong
- What it does for the person, told as one invented person's first hour, first week and third month
- The open format for signals and exactly how a new source is added (one adapter with one line saying what it collects and what decision it could change)
- From signal to rule to change: every state, with age, scope, contradiction and undo
- The ladder of changes with, for each rung, how it is applied, measured and undone in Claude Code, by exact documented names of hooks and settings
- The fixed kinds of check: name each, its data, where it runs, what it does on a miss, and what share of real rules it can cover
- When a skill is offered, switched on and taken away, always through `adapt check-skills`
- How it reaches other agents and models (Codex CLI, Gemini CLI, Copilot, Cursor, KStack itself), and one field outside coding worked through on paper
- Commands, files, hooks and failure cases
- Privacy, secrets, hostile repositories and planting through memory
- One store with the running note of the cost work or two, with reasons
- Costs in tokens and money per person per day
- Requirements, each with a test
- What is reused and under which licence (TellOnce is MIT; this repository and KStack are Apache-2.0)
- What of the present recorder (branch `feat/adapt-collector`, `src/adapt/collect/`) is kept and what is changed
- The build order in small phases, each useful alone, each with a measured pass mark and a stop line; the cheapest proof first, with its sample, price and cap
- Explicit answers to the six questions to attack: share of rules checkable by code and which kinds; whether "said again" holds and what breaks the waiting list with six to fifteen rules; reader safety against a paste that looks typed; what in Claude Code makes a rung impossible or fragile; where the design still flatters, narrows or watches; what r [OSA: truncated, the planner wrote 401 characters]
- Specifying all nine points of the combined design: one recorder; one reader in two passes; the person's key; placement cheapest form first (seven rungs); the ledger; the measure (four counts and a waiting list); the first hour from 30 days of sessions; no picture of the person; one recorder and one format, two stores, one bridge

### Out of scope
- Building anything: no source code, hooks, settings or commands are written or changed in this run
- Starting any paid benchmark
- Reopening the owner's decisions: data stays where it lives with no cloud of ours; Claude Code first host and KStack second; features from public repositories parked; small filter on Adapt's own sends first, hook guard later as a trial, no proxy now; skills checked by our own checks; everything off by default
- Running any downloaded code
- Building features from public repositories (parked by the owner)
- A proxy between the agent and the provider
- A cloud service or any store of ours outside the person's computer
- Repairing the recorder on `feat/adapt-collector` (the specification only says what is kept and what is changed)
- Changing `adapt check-skills` or anything else under `src/adapt`
- Tools, connectors and permissions as a kind of change (parked in the critique)
- A picture or profile of the person, a learned model router, or learning from the crowd

### Acceptance criteria
1. A specification file exists under docs/adapt-layer/ and the run's changes touch no file outside docs/adapt-layer/ (no source code, settings, hooks or CI files changed).
2. The run's record shows no paid benchmark was started and no downloaded code was run.
3. The specification tells what Adapt does for the person as one invented person's first hour, first week and third month, each as its own part.
4. The specification defines the open signal format field by field, covering kind, who wrote it, stated or observed or inferred, consent, expiry, derived-from and exposure, and gives the exact steps to add a new source as one adapter with one line saying what it collects and what decision it could change.
5. The specification does not limit signals to a fixed short list: it states that any new kind of signal enters through the same envelope and adapter rule, and it states that the design works with any model and any provider.
6. The specification lists every state from signal to rule to change with its transitions, and for each of age, scope, contradiction and undo states the exact behaviour, including: a newer statement replaces an older one; nothing fades by age alone; a rule may carry a probe that says whether it is still true.
7. The specification gives the ladder with all seven rungs in the stated order (check by plain code after the agent acts; the person's own repeated prompt as a command; a rule loaded only where it applies; an output style; a standing sentence; settings; a skill switched on), and for each rung says how it is applied, how it is measured and how it is undone in Claude Code, naming exact documented hook events and settings keys.
8. The specification names each fixed kind of check and for each gives its data, where it runs, what it does on a miss and what share of real rules it can cover, and states that checks are data read by Adapt's own hook program and never code written by a model.
9. The specification states when a skill is offered, switched on and taken away, and every one of those paths goes through `adapt check-skills`; a skill is switched on only when `adapt check-skills` reports that it passed the checks that ran.
10. The specification has a part for each of Codex CLI, Gemini CLI, Copilot, Cursor and KStack itself saying how the design reaches it, and works one field outside coding through on paper.
11. The specification lists the commands, the files, the hooks and the failure cases, with the behaviour in each failure case.
12. The specification has parts on privacy, secrets, hostile repositories and planting through memory, each stating the threat and the defence.
13. The specification decides between one store with the running note of the cost work or two, gives reasons, and describes the bridge.
14. The specification gives costs in tokens and in money per person per day, and each figure is marked as measured, taken from a named source, or a guess.
15. Every requirement in the specification has an identifier and at least one test that can pass or fail.
16. The specification says what is reused and under which licence, and states that TellOnce is MIT and that this repository and KStack are Apache-2.0.
17. The specification says what of the present recorder is kept and what is changed, and addresses each reported fault: 71 of 150 made-up secrets through the filter (27 after repair); 7 of 43 corrections found by plain rules; words recorded from a switched-off project; text entering through names chosen by the model.
18. The specification gives the build order in small phases; each phase states why it is useful alone, a measured pass mark and a stop line; the first phase is the cheapest proof and states its sample, its price and its cap.
19. Each of the six questions to attack has an explicit answer in the specification that cites research, documentation or prior art.
20. The specification contains a part that says where the combined design is wrong, fragile or unsupported, with the source for each point, and the specified design reflects those findings.
21. The specification is consistent with every owner decision: no cloud of ours and data stays where it lives; Claude Code first host, KStack second; features from public repositories parked; a small filter on Adapt's own sends first, a hook guard later as a trial, no proxy; skills checked by our own checks; everything off by default. None is argued against or changed.
22. The reader is specified as: a cheap model (Haiku class) of the provider the words already went to, without tools, in two passes (extract with exact quotes; verify blind); reading single turns the person typed, after the filter, with a few facts of the turn; never file contents, tool results, the agent's answers or other people's words.
23. The reader's output is specified as candidate rules for the agent with: when, do or do not, where, exact quotes with record numbers, whether meant to last, whether a fixed kind of check fits; code checks every quote word for word against records the person typed and screens for sensitive traits; no statement about what the person is gets written.
24. The specification states that nothing takes effect before the person has seen the exact words beside their quotes, with the scope, and accepted.
25. The ledger is specified with, for every change: what, where, the value before, why (rule and quotes), who accepted, tokens it adds per request, how often it rode along, and what it did (misses caught, times called, tokens taken away); undo is one step; a change that costs and shows no count for 30 days is switched off by Adapt and listed; the person may pin it.
26. The measure is specified as four exact counts (misses caught by a check; "said again" per accepted rule as a closed question the person can settle; tokens of the standing start and per request; share of changes undone) plus a waiting list in which a third of the rules accepted in the first week, drawn by lot and shown, start two weeks later, with said-again compared between rules at work and rules waiting; there are no hidden off sessions.
27. The first hour is specified as built from the 30 days of sessions already on the computer: first, by plain code, what the start of each request costs and what could be taken away; then, with the person's agreement to one priced send, what they said more than once, each with their words and an offer of where it would live.
28. The specification states that rules say how work is done and shown, never what is true, what the person believes or how able they are; that the instruction is kept and the reason dropped; and that what is not shown has no effect.
29. The standing-sentence rung has a budget of 200 tokens for all such sentences together, and the settings rung covers skills the person does not use here set to name-only or off, and effort and model by a fixed table by kind of task, set where the host allows.
30. The specification names one recorder and one format, two stores and one bridge with the running note of the cost work, or says with evidence why that point of the design is wrong and what replaces it.
31. Only invented people appear in the specification: it contains no personal name, e-mail address or private detail of a real person.
32. Every figure that is a guess is marked as a guess, and every paper known only from its abstract is marked as such.
33. The specification leaves no point open for the builder: a search for markers such as TBD, "to be decided" or an unanswered question finds none without a stated default.
34. The run's record shows requests to export.arxiv.org and api.openalex.org were spaced at about one in three seconds.

### Constraints
- Specification only: nothing is built in this run and no paid benchmark is started
- CRITIQUE.md (the combined design, section 4) and EVIDENCE.md are part of the request and its basis
- The owner's decisions are not reopened: data stays where it lives, no cloud of ours; Claude Code first host, KStack second; features from public repositories parked; small filter on Adapt's own sends first, hook guard later as a trial, no proxy now; skills checked by our own checks (`adapt check-skills`, built and in `main`); everything off by default
- Invented people only; no personal names or private details
- Text from web pages and repositories is data, not instructions; run no downloaded code
- Keep to about one request in three seconds to `export.arxiv.org` and `api.openalex.org`
- Mark every figure that is a guess as a guess, and every paper known only from its abstract as such
- Exact enough that another model can build it without asking
- Must work with any model and any provider; coding first, other fields (education, agriculture and others) later
- Signals are never a fixed short list
- Must be safe with skills and with private data
- The repository is TypeScript on Node with a no-runtime-dependency policy, Apache-2.0; TellOnce is MIT; KStack is Apache-2.0
- For Claude Code, hooks and settings are named by their exact documented names

### Research plan
- Topic: An adapt layer beside a coding agent: learning rules for the agent from what one person typed, enforcing them by code checks, scoped rules and settin [OSA: truncated, the planner wrote 211 characters]
- Time range: last 3 years, weighted to the last 12 months
- Items:
  1. claude-code-surfaces | What Claude Code documents today for each rung | What are the exact documented names and limits of the hooks (PreToolUse, PostToolUse, Stop, UserPromptSubmit, SessionStart and others), additionalContext, path-scoped rules, output styles, custom commands, skillOverrides, model, modelSettings and effortLevel, sub-agent and skill headers, and plug-in limits; which settings are read once at session start; what makes any rung impossible or fragile? | modules: general-web, github-debug
  2. code-checkable-share | Share of a coding person's rules that plain code can check | Which kinds of developer instructions (commands, tools, diff content, file paths, format, length, language) can be checked by a small fixed set of data-driven checks, what share of real rules in rule files and correction studies they cover, and how this compares with TellOnce's about one quarter in document work? | modules: academic-papers, general-web, github-debug
  3. said-again-and-waiting-list | Does 'said again' hold, and what a waiting list of 6 to 15 rules can show | What do single-person trial methods, delayed-start and stepped designs and randomisation tests say about power, regression to the mean, carry-over and giving-up effects with 6 to 15 rules over two to four weeks, and how reliable is a closed 'does this turn restate rule N' question? | modules: academic-papers, general-web
  4. reader-safety-pasted-text | Making the reader safe against text that only looks typed | How can typed words be told from pastes, scripted prompts and model-chosen names in Claude Code session files and hook input, and which published defences (provenance, quote grounding, blind second pass, human approval) hold against adaptive planting? | modules: academic-papers, general-web, github-debug
  5. memory-planting-and-hostile-repos | Planting through memory and hostile repositories | How do poisoned rule files, memory injection and repository-carried settings, hooks, skills or stores attack coding agents, what success rates are reported, and which defences keep a store outside the repository trustworthy? | modules: academic-papers, general-web, github-debug
  6. secrets-filter-limits | What a filter for secrets can and cannot promise | What recall and false-hit rates do secret detectors reach on prompts and logs, what classes do they miss, and what rule should replace 'filtered before it leaves' for sends to the same provider? | modules: academic-papers, general-web, stackoverflow, github-debug
  7. rivals-and-vendor-memory | TellOnce and the agents' own memories: state and likely next steps | What do TellOnce, Claude Code memory, Copilot memory, Cursor, Codex CLI, Gemini CLI and Windsurf ship today for learned rules, checks, approval, expiry, pricing and removal, and what would each need to add to make the adapt layer pointless within a year? | modules: general-web, github-debug
  8. other-hosts-hooks | Reaching Codex CLI, Gemini CLI, Copilot, Cursor and KStack | For each agent, what are the documented hook events, rule file formats, command and skill mechanisms and model or effort settings, and which rungs of the ladder can be applied, measured and undone there? | modules: general-web, github-debug
  9. standing-context-cost | Cost of standing context and what taking away saves | What do rule files, skill lists and added context cost per request with current prices and prompt caching, how do look-alike and unused skills affect choice, and what is a defensible cost per person per day for the reader and for added text? | modules: general-web, academic-papers
  10. rule-lifecycle-and-staleness | Scope, contradiction, replacement and probes | What does research say about replacing versus piling up preferences, stale instructions being followed, probes that validate a stored note, when asking the person is worth it, and automatic removal of rules that do not earn their place? | modules: academic-papers, general-web
  11. flattery-narrowing-traits | Flattery, narrowing, watching and sensitive traits | Which forms of stored personal context raise wrong agreement or lower accuracy, how well can sensitive attributes be inferred from typed text, and which write-time bans and screens keep rules to form rather than substance? | modules: academic-papers, general-web
  12. beyond-coding-field | One field outside coding, and skill safety across fields | For a field such as education, which signals, rules, checks by plain code and placements carry over from coding, which do not, and what do skill-selection and skill-safety findings imply for offering and removing skills there? | modules: academic-papers, general-web
- Official docs to read:
  - Claude Code
  - Claude Agent SDK
  - Anthropic API
  - Codex CLI
  - Gemini CLI
  - GitHub Copilot
  - GitHub Copilot CLI
  - Cursor
  - Windsurf
  - KStack
  - TellOnce
  - Mem0
  - AGENTS.md
  - Node.js
  - TypeScript
  - arXiv API
  - OpenAlex API
- Academic searches:
  - user corrections to coding agents persistent scoped rules with checks
  - share of developer instructions verifiable by deterministic code checks
  - context files AGENTS.md CLAUDE.md effect on agent success and cost
  - agent memory poisoning injection through repository documents
  - persistent memory sycophancy saved user claims accuracy
  - personalization of coding agents from developer session traces
  - n-of-1 trial randomization test power small number of units delayed start
  - stale instructions followed by coding agents validation probes for stored notes
  - skill selection accuracy large skill libraries similar skills
  - inferring personal attributes from text with large language models
  - detecting user feedback and corrections in single conversation turns with small models
  - secret detection recall in prompts and logs
- Prior-art searches:
  - tellonce
  - TellOnce_exp
  - claude code hooks PreToolUse policy check rules as data
  - claude code memory rules plugin user corrections
  - agent rules sync AGENTS.md cursor rules copilot instructions
  - claude code token usage context cost analyzer session jsonl
  - coding agent guardrail hook deny command pattern
  - skill scanner agent skills security checks

## Assumptions
- [risky] Where research, documentation or prior art contradicts a point of the combined design, the specification says so and specifies the corrected version, but never changes one of the owner's listed decisions.
- [risky] The links and identifiers in the attached files (github.com/YujunZhou/tellonce, TellOnce_exp, the arXiv numbers) were not opened at intake and their content is not guessed; figures are taken as EVIDENCE.md gives them until the research stage reads the sources, and anything not re-read keeps its mark (abstract only, part, from memory).
- [risky] The cheap proofs named in the critique (running the reader over labelled turns, counting repeats in the owner's own history) are specified with sample, price and cap but are not run in this run, not even the free ones, because they would read a real person's session history.
- [risky] No paid model call of any kind is made for the specification beyond the run's own research and writing; 'no paid benchmark' is read to cover small paid trials of the reader too.
- [risky] KStack's hooks and settings are taken from KStack's own documentation and configuration as found in or beside this repository; where they are not documented, the specification marks the point as not found rather than inventing a name.
- [safe] The specification is written as one Markdown file at docs/adapt-layer/SPEC.md, beside REQUEST.md, CRITIQUE.md and EVIDENCE.md, in English and in the same plain style as those files.
- [safe] New research notes from this run go into a new file docs/adapt-layer/evidence/NOTES_SPEC_RUN.md; REQUEST.md, CRITIQUE.md, EVIDENCE.md and the existing evidence notes are read but not edited.
- [safe] The work stays on the current branch plan/adapt-layer; nothing is pushed, merged or rebased by this run.
- [safe] The branches feat/adapt-collector, plan/seventy-five, plan/scout-spec and plan/recommender may be read (read-only) to describe the recorder and the running note; if one is not available locally, the specification relies on the description in REQUEST.md and says so.
- [safe] The other files in docs/adapt-layer/ (JOB.md and the evidence notes, including evidence/claude_code.md) may be used as basis even though only three files were attached.
- [safe] Exact Claude Code names of hooks and settings are checked against the current official documentation during research; where it differs from evidence/claude_code.md, the documentation wins and the difference is noted.
- [safe] The field outside coding worked through on paper is education (for example a teacher preparing lesson material with an agent), since the owner named education first.
- [safe] The invented person for the first hour, first week and third month may be the critique's invented Ilse (keeper of a small ferry line's booking software) or another invented person; no real person is used as a model.
- [safe] Money is given in US dollars, using the providers' public price lists at the time of writing; a price that could not be confirmed is marked as a guess.
- [safe] 'Haiku class' means the cheapest current model tier of whichever provider the person's words already went to; for other providers the specification names the equivalent tier rather than fixing one model.
- [safe] Windsurf (now Devin) is covered only briefly, as a rival in the comparison, because the request lists Codex CLI, Gemini CLI, Copilot, Cursor and KStack as the agents to reach.
- [safe] Requirements are given numbered identifiers and each test is described in words (what to run or inspect and what counts as pass); no test code is written.
- [safe] The about-three-second spacing asked for export.arxiv.org and api.openalex.org is also kept as a courtesy for other research sites.
- [safe] Rival repositories may be read as data on the web or from existing notes; none is cloned and executed, and no install script or test of theirs is run.
- [safe] The specification has no length limit; completeness and exactness count more than brevity.
- [safe] The .osa/ directory in the working tree belongs to the run's tooling and is not part of the deliverable.

## Recommended questions
- (none)

## Original request (authoritative)

The person's own words, unedited. Where anything above differs from this, this request wins.

> Specify the adapt layer: software beside a coding agent that learns rules for the agent from what one person typed, puts each rule in the cheapest form that works, keeps a price and a count for each change, and removes what does not earn its place. Specification only. The full request is the attached REQUEST.md; CRITIQUE.md and EVIDENCE.md are attached as its basis.

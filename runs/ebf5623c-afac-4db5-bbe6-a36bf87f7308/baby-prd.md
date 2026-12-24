# Baby PRD -- An enforced, deterministic limit on how much code an AI coding agent writes: evidence for excess code, estimate honesty, counting measures, preventio [OSA: truncated, the planner wrote 266 characters]

## TL;DR
- A written design (no product code) for a Harnessify feature that makes an AI coding agent write clearly less code for the same finished result, held to a budget by plain code rather than by polite requests.
- The agent first says how much code the task needs, is given a share of that (about half) and is kept to it by checks that no model can argue with, while tests, error handling and safety are never traded away.
- The design says how to stop extra code before it is written, where the saving is largest, and how to prove the limit beats one free sentence in the prompt ("write the least code that does the job well").
- You will know it works because the spec gives one headline number with the arithmetic behind it, a cheap first test with its price and pass mark, and small build steps that each have a measured pass mark.
- It says plainly what the evidence cannot yet promise: so far only eight sessions on one project were measured, and none with a limit switched on.

## Scope
narrow

## Baby PRD

### Problem
AI coding agents may write more code than a task needs. Extra code costs tokens when written, is carried along in the conversation, and is read again by later sessions and reviewers. A request in the prompt to write less is free but nothing makes it stick. The owner has decided to build an enforced writing limit for Harnessify: the agent estimates the tokens of code a task needs, is told to use only a share of that (about 50 percent), and deterministic enforcers, not a model, hold it to the budget, with no loss of quality and no needless comments. An earlier spec exists but was made without web research, relied on a reading share of 55 percent that EVIDENCE.md corrects to 35.0 percent, sends work back at the end (which costs as much as writing it), and watched only the edit and write tools although the measured agents wrote files mostly through shell commands. A new spec is needed that says how to make the feature work as well as it can, where its gain is largest, and how to show honestly what it does.

### Users / who it's for
The owner of Harnessify, who decides on each build phase and each paid test; the engineer or coding agent who will build from the spec with no other context; and, later, people who run AI coding agents (Claude Code first, then others) and want smaller code for the same result.

### In scope
- A spec only, for a feature of Harnessify that makes an AI coding agent write clearly less code for the same finished result, enforced by plain code and not by asking nicely
- The owner's idea as the starting point: before the agent writes code it estimates how many tokens of code the task needs, it is then told to use only a share of that (about 50 percent), and deterministic enforcers, not a model, hold it to the budget
- The goal of less code and fewer tokens without losing quality, and no needless comments
- The feature must work with any model and any provider, and be usable on its own, without the code search
- Reading every attached file, EVIDENCE.md first; where EVIDENCE.md disagrees with an older document, EVIDENCE.md wins
- Using what is good in EARLIER_SPEC.md, checking its guesses against research, and improving or replacing what is weak, without simply restating it
- Question 1, the estimate and the budget: how to get an honest estimate that is not padded given that agents learn the rule after one use; whether the share should be 50 percent or vary with the kind and size of the task and how it is set from data; what happens when the estimate is far off or the task grows; taking into account that plain code cannot predict the size of a change from history
- Question 2, the enforcers: what is counted (tokens, characters, syntax units) so that joining lines or shortening names does not help; how edits, deletions, moved code, generated files, tests and comments count; when the limit acts (before writing, while writing, at the end); a hard look at ways that prevent the extra code from being written at al [OSA: truncated, the planner wrote 419 characters]
- Question 3, quality: how to prevent code golf, dropped error handling, missing edge cases, skipped tests and unreadable code; what always overrules the budget; when the agent may exceed it and who decides
- Question 4, where the gain is beyond the session itself: smaller code that later sessions read again, less review, less thinking, explanations and rewriting; and how a saving that reaches later sessions could be measured
- Question 5, the primary objective as ONE number, with quality held equal, and the arithmetic on paper that shows whether the design can reach it
- Question 6, the fair comparison against the free single sentence in the prompt ("write the least code that does the job well"): the enforced limit must beat that sentence or be combined with it; the cheapest first test with its price, the pass mark, and what is changed, not dropped, if it falls short
- Question 7, how it connects to agents: Claude Code first, then others, using their official extension points as documented today, and what is lost where an agent offers none
- Question 8, exact behaviour: commands, inputs, outputs, settings, messages, records, failure cases, languages covered, and how each part is tested
- Research with sources on: published measurements of how much excess code language models write; length control and budgets for language models and whether models can estimate their own output length; effects of brevity instructions and token limits on correctness; reward gaming under such limits; measures of code size and complexity that resist tr [OSA: truncated, the planner wrote 540 characters]
- Build phases that are small, each with a measured pass mark, the first of them usable alone
- Plain statements of where the evidence limits what may be promised
- An enforcer design that accounts for the EVIDENCE.md finding that agents wrote files mostly through shell commands (a cat with an inline document) and not through the dedicated edit and write tools

### Out of scope
- Writing any product code for the feature (this is a spec only)
- Arguing whether the feature should be built: the owner has decided that it goes ahead, also if the direct saving is only about 5 percent
- Running any paid model session, benchmark or test; the spec only prices and defines them
- Changes to the code search, or any dependence of the feature on the code search
- Editing or deleting EVIDENCE.md, EARLIER_SPEC.md, TEST_PLAN.md, BENCH_VERSUS_README.md or the existing files under review/writing-limit/
- Building connectors for any agent; the spec describes them from official documentation only
- A stop rule that ends the feature when the first test falls short; the spec says what is changed instead

### Acceptance criteria
1. A single spec file exists at docs/writing-limit/SPEC.md and the change adds no file under src/
2. The spec has a clearly headed section for each of the eight required questions, findable by its heading
3. No section of the spec argues whether the feature should be built, and no test outcome in the spec leads to dropping the feature; every shortfall names what is changed instead
4. The spec cites the EVIDENCE.md figures as its base (written code 6.3 percent pooled, 23.5 percent on t5, 15.0 percent on t6; reading 35.0 percent; prices cache write $8, cache read $0.20, output $20 per million tokens) and nowhere relies on the 55 percent reading figure
5. The spec states the primary objective as exactly one number with the condition under which quality counts as held equal, and shows step-by-step arithmetic from the EVIDENCE.md figures that ends in an explicit statement of whether the design can reach it
6. The estimate section states how padding is handled once the agent knows the rule, whether the share is fixed at 50 percent or varies by kind and size of task, the procedure that sets the share from recorded data, and the behaviour when the estimate is far off and when the task grows
7. The counting rule is defined exactly enough to implement, and the spec shows that joining lines and shortening names do not lower the count
8. The spec has an explicit rule for how each of these counts: edits, deletions, moved code, generated files, tests, comments
9. The spec compares the limit acting before writing, while writing and at the end, with a stated cost for each, and includes at least one mechanism that prevents extra code from being written at all, with its cost set beside the cost of sending work back at the end
10. The enforcer design covers code written through shell commands (such as a cat with an inline document), not only the edit and write tools, and says what remains unseen
11. The spec lists what the agent can get around and what it cannot
12. The quality section names what always overrules the budget, when the agent may exceed it, and who decides, and gives a concrete guard for each of: code golf, dropped error handling, missing edge cases, skipped tests, unreadable code
13. The spec defines a method to measure the saving that reaches later sessions: what is run, what is recorded and how the number is worked out
14. The first test includes an arm with the single sentence "write the least code that does the job well", and the spec gives that test's price in dollars, a numeric pass mark fixed in advance, and the change made if the limit does not beat the sentence
15. The Claude Code connection names the exact extension points used and cites the official documentation with a link and the date it was read
16. At least two other agents are covered, each with a cited official documentation link and read date, and for each the spec says what is lost where no extension point exists
17. Each of the eight research topics in the request has at least one cited source with a link, and each open project with a similar aim is listed with its licence
18. The spec lists the guesses of EARLIER_SPEC.md that were checked against research and says for each whether it was kept, changed or replaced, with the reason
19. Every number that is not measured is marked as a guess or an estimate, and every pass mark is marked as fixed in advance
20. A section states plainly what the evidence cannot support, including that eight sessions on one repository with one run each were measured and that no session with a size limit has been run
21. The exact-behaviour section gives commands with inputs and outputs, settings with defaults, message texts word for word, record formats, failure cases and the languages covered, and each part has a named test or requirement that can be checked yes or no
22. Every build phase has a numeric pass mark, and the first phase is described as usable alone without the later ones
23. The design calls no model and no provider tokenizer in its counting or verdict, and imports nothing from the code search
24. After the work, git shows the attached files (EVIDENCE.md, EARLIER_SPEC.md, TEST_PLAN.md, BENCH_VERSUS_README.md and the existing review/writing-limit files) unchanged

### Constraints
- Spec only: no product code is written
- The feature goes ahead by the owner's decision, also if the direct saving is only about 5 percent; the spec is not spent on whether to do it
- Enforcement is by deterministic plain code, not by a model and not by asking nicely
- Must work with any model and any provider
- Must be usable on its own, without the code search
- EVIDENCE.md is read first and wins wherever it disagrees with an older document
- EARLIER_SPEC.md is used, checked against research and improved or replaced, not restated
- The enforced limit must beat the free single sentence in the prompt, or be combined with it
- A shortfall in the first test changes the design; it does not drop the feature
- Agent connections use official extension points as documented today (2026-12-24), Claude Code first, then others
- Research claims carry sources; open projects carry their licences
- Build phases are small, each with a measured pass mark, the first usable alone
- The spec says plainly where the evidence limits what may be promised
- No needless comments is part of the goal the feature serves

### Research plan
- Topic: An enforced, deterministic limit on how much code an AI coding agent writes: evidence for excess code, estimate honesty, counting measures, preventio [OSA: truncated, the planner wrote 266 characters]
- Time range: 2022 to December 2026 for lan [OSA: truncated, the planner wrote 159 characters]
- Items:
  1. excess-code-measurements | Published measurements of how much excess code language models write | How much more code do language models and coding agents write than a task needs (patch size against human patches, duplication, verbosity, needless comments, over-engineering), by task kind and size, and what does that imply for a 50 percent share? | modules: academic-papers, general-web
  2. length-control-and-self-estimates | Length control, token budgets and self-estimates of output length | Can language models follow a stated length or token budget, and can they estimate their own output length before writing? How large is the error, does it show a bias, and what does this imply for an agent-stated estimate? | modules: academic-papers, general-web
  3. brevity-and-correctness | Effects of brevity instructions and token limits on correctness | What happens to correctness, error handling and edge-case coverage when models are told to be brief or are given hard token limits? Is there a dose at which quality falls, and how does a single brevity sentence compare with a numeric budget? | modules: academic-papers, general-web
  4. reward-gaming-under-limits | Reward gaming and specification gaming under limits and metrics | How do coding agents game measurable targets (deleting or weakening tests, special-casing, hiding work, tampering with checkers)? Which deterministic guards have been shown to hold and which have not? | modules: academic-papers, general-web, github-debug
  5. honest-estimate-mechanisms | Ways to get an estimate that is not padded | Which mechanisms from software estimation, mechanism design and scoring rules reduce padding when the estimator knows a cut is coming (separate estimator, penalties on both sides, calibration from a ledger, size classes, staged budgets)? How can the share be set and updated from recorded data? | modules: academic-papers, general-web, stackoverflow
  6. trick-resistant-size-measures | Measures of code size and complexity that resist tricks | Which measures (lexical tokens, syntax-tree nodes, Halstead volume, cyclomatic and cognitive complexity, normalised token counts) resist joined lines, short names and code hidden in strings, across languages and without a provider tokenizer? What do they cost to compute, and how well do they track provider tokens? | modules: academic-papers, general-web, github-debug
  7. size-reading-cost-and-defects | Effect of code size on later reading cost and defects | What is the measured relation between code size and defects, review effort and comprehension time, and between context length and agent cost or accuracy? How can a later-session saving be measured with a follow-up task? | modules: academic-papers, general-web
  8. claude-code-extension-points | Claude Code hooks and extension points as documented today | Exactly what can each hook (UserPromptSubmit, PreToolUse, PostToolUse, Stop, SubagentStop, SessionStart, SessionEnd and any newer ones) see, block, rewrite or add to context? Can PreToolUse inspect and refuse Bash commands that write files, including inline documents? What are the limits in print mode, on timeouts, with subagents and with plugins? | modules: general-web, github-debug
  9. other-agents-extension-points | Hooks and extension points in other current coding agents | What do Codex CLI, OpenCode, Kiro, Gemini CLI, Cursor, GitHub Copilot's agent and Aider officially offer to tell before writing, refuse a write, see shell writes and send work back at the end? What is lost in each where no such point exists? | modules: general-web, github-debug
  10. prevent-before-written | Ways to stop extra code before or while it is written | Which mechanisms stop excess code at or before the write (refusing an oversized write before it runs, per-write caps, staged budgets per file, plan-then-write gates, provider output limits)? What does each cost in tokens and failure modes compared with a send-back at the end? | modules: general-web, github-debug, stackoverflow
  11. similar-open-projects | Open projects with a similar aim, with licences | Which open projects limit or measure the amount of code an agent or contributor adds (diff-size guards, agent hook kits, anti-bloat linters, size budgets in CI)? How do they count and enforce, and under which licences? | modules: github-debug, general-web
  12. prices-caching-and-test-design | Current prices, prompt caching rules and cheap test design | What are today's list prices and caching rules for the models to be tested? What is the cheapest test design (tasks, arms, repeats) that can tell the enforced limit from the one-sentence arm at a stated pass mark? | modules: general-web, academic-papers
- Official docs to read:
  - Claude Code
  - Claude Agent SDK
  - Anthropic API
  - OpenAI Codex CLI
  - OpenCode
  - Kiro CLI
  - Gemini CLI
  - Cursor
  - GitHub Copilot coding agent
  - Aider
  - Model Context Protocol
  - AGENTS.md
  - Git
  - Node.js
  - TypeScript
  - tree-sitter
- Academic searches:
  - LLM generated code verbosity excess code compared to human patches
  - AI coding assistant code duplication churn empirical study
  - language model output length control token budget instruction following
  - can large language models predict their own output length
  - concise prompt brevity instruction effect on code correctness
  - token budget constraint reasoning accuracy trade-off
  - specification gaming reward hacking coding agents test tampering
  - Goodhart's law code metrics gaming lines of code
  - code size defect density empirical relationship
  - cognitive complexity versus cyclomatic complexity code comprehension experiment
  - context length effect on LLM agent accuracy and cost repository tasks
  - software size estimation bias padding anchoring effort estimates
  - SWE-bench patch size agent versus human reference
- Prior-art searches:
  - claude code hooks limit diff size
  - PreToolUse hook block large write
  - agent code budget enforcer
  - token budget hook coding agent
  - diff size limit github action
  - pull request size guard
  - opencode plugin tool.execute.before example
  - codex cli hooks stop notify
  - AI code bloat linter
  - language agnostic token count code size tool

## Assumptions
- [risky] No paid model session, benchmark or test is run while writing the spec; it rests on the attached measurements, web research and free scripts, and every paid step it proposes waits for the owner's written yes.
- [risky] The ONE primary number is chosen by the spec after research. The default candidate is the ratio of counted code added by the limit arm to that added by the one-sentence arm, with hidden checks no lower; the dollar saving per session and per later session is derived from it by arithmetic, because the earlier power figures show that a cost change of a few percent cannot be seen directly at an affordable sample size.
- [risky] "Tokens of code" may be counted by a fixed public rule that is the same on every machine, rather than by any provider's tokenizer, because the feature must work with any model and any provider; the spec tests this choice against the research and may replace the earlier unit rule.
- [risky] The first test is priced for both a Sonnet-class and an Opus-class model at today's list prices (EVIDENCE.md used claude-opus-5-5, the earlier spec used claude-sonnet-5-5); the spec recommends one and leaves the choice of model and dollar cap to the owner.
- [risky] Documents named in the attachments but not attached (PLAN.md, docs/REDESIGN_PLAN.md on another branch, the kstack and mizan repositories, the kstack bench/versus branch) are not required reading and may not be reachable; the spec does not depend on them, and the first test is designed so that its tasks can be written fresh if that branch is unavailable.
- [risky] Tests are measured but not limited by the budget, and comments are counted like code so that needless comments cost budget; these start as the earlier spec's choices and the spec confirms or changes them after research.
- [risky] Quality is treated as held equal when hidden checks passed (including error and edge-case checks) are not lower than in the one-sentence arm within a margin the spec fixes in advance.
- [risky] Because EVIDENCE.md shows the written-code share is large only where a feature is really built, the spec may aim the limit mainly at feature-building tasks and leave investigations and very small changes unjudged.
- [safe] The new spec is written to docs/writing-limit/SPEC.md, beside the attached files; the earlier spec is left in place and not edited.
- [safe] The "other agents" covered after Claude Code are at least Codex CLI, OpenCode and Kiro (those named in the earlier spec), with Gemini CLI, Cursor, GitHub Copilot's agent and Aider added where official documentation of extension points exists.
- [safe] The feature keeps the project's existing stack as the earlier spec describes it: Node 22.18 or later, TypeScript run directly, no dependencies, git through the git program, in its own folder that imports nothing from the code search.
- [safe] The feature stays off by default and is a separate switch, as in the earlier spec.
- [safe] The measurements already recorded under review/writing-limit/raw (history backtest, measure comparison, power simulation) are taken as given and not rerun, except where the spec needs new arithmetic at the EVIDENCE.md prices; such arithmetic may be added as small rerunnable scripts under review/writing-limit/ that call no model.
- [safe] Where a source or an agent's official documentation cannot be opened at research time, the claim is marked as not verified rather than filled in from memory.
- [safe] The spec keeps the plain-English style and labels of the attached documents: unmeasured numbers marked as guess or estimate, pass marks fixed in advance, and a one-page summary for the owner at the top.
- [safe] The spec is left as a file in the working tree of the current branch; no push, pull request or change to CI is made as part of this work.
- [safe] The attachments are complete: the cut-off parts of EARLIER_SPEC.md and TEST_PLAN.md are supplied by the continuation files and by the copies in the repository, and docs/writing-limit/REQUEST.md holds the same text as the prompt.

## Recommended questions
- (none)

## Original request (authoritative)

The person's own words, unedited. Where anything above differs from this, this request wins.

> Write a spec for a feature of Harnessify that makes an AI coding agent write clearly less code for the same finished result, enforced by plain code and not by asking nicely.
>
> The owner's idea: before the agent writes code, it estimates how many tokens of code the task needs. It is then told to use only a share of that, about 50 percent. Deterministic enforcers, not a model, hold it to the budget. The goal is less code and fewer tokens without losing quality, and no needless comments. It must work with any model and any provider, and be usable on its own, without the code search.
>
> The owner has DECIDED that this feature goes ahead, also if the direct saving is only about 5 percent. Do not spend the spec on whether to do it. Spend it on how to make it work as well as it can, where its gain is largest, and how to show honestly what it does. Say plainly where the evidence limits what may be promised.
>
> Read every attached file, EVIDENCE.md first: it holds the newest measurements, and where it disagrees with an older document it wins. EARLIER_SPEC.md is a careful earlier design made without web research. Use what is good in it, check its guesses against research, and improve or replace what is weak. Do not simply restate it.
>
> The spec must answer:
> 1. The estimate and the budget. How to get an honest estimate that is not padded, given that agents learn the rule after one use. Whether the share should be 50 percent or vary with the kind and size of the task, and how it is set from data. What happens when the estimate is far off, or the task grows. The earlier spec found that plain code cannot predict the size of a change from history.
> 2. The enforcers. What is counted (tokens, characters, syntax units), so that joining lines or shortening names does not help; how edits, deletions, moved code, generated files, tests and comments count. When the limit acts: before writing, while writing, at the end. The earlier spec sends work back at the end, which costs as much as writing it. Look hard for ways that prevent the extra code from being written at all, and compare their cost. What the agent can and cannot get around.
> 3. Quality. How to prevent code golf, dropped error handling, missing edge cases, skipped tests and unreadable code. What always overrules the budget. When the agent may exceed it, and who decides.
> 4. Where the gain is. Beyond the session itself: smaller code that later sessions read again, less review, less thinking, explanations and rewriting. The earlier spec says a saving that reaches later sessions may be larger than the direct one: work out how it could be measured.
> 5. The primary objective as ONE number, with quality held equal, and the arithmetic on paper that shows whether the design can reach it.
> 6. The fair comparison. A single sentence in the prompt ("write the least code that does the job well") is free. The enforced limit must beat that sentence, or be combined with it. Give the cheapest first test with its price, the pass mark, and what is changed, not dropped, if it falls short.
> 7. How it connects to agents: Claude Code first, then others, using their official extension points as documented today, and what is lost where an agent offers none.
> 8. Exact behaviour: commands, inputs, outputs, settings, messages, records, failure cases, languages covered, and how each part is tested.
>
> Research must cover, with sources: published measurements of how much excess code language models write; length control and budgets for language models, and whether models can estimate their own output length; effects of brevity instructions and token limits on correctness; reward gaming under such limits; measures of code size and complexity that resist tricks; the effect of code size on later reading cost and defects; official documentation of hooks and extension points in current coding agents; and open projects with a similar aim, with licences. Build phases must be small, each with a measured pass mark, the first of them usable alone. This is a spec only.

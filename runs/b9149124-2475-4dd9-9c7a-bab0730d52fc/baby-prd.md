# Baby PRD -- Which steps of coding-agent frameworks help for which kind and size of job, what they cost, and how a local layer can choose, join, apply, undo and honestly measure them for one person

## TL;DR
- You will get one written specification. It says how Adapt, the small local helper beside a coding agent, picks a way of working that fits the person and the job. Nothing is built and no paid test is started.
- It compares the well-known frameworks step by step, says which steps are shown to help and for which jobs, what each step costs, and where a step does harm.
- It gives a starting table from kind of job to way of working, says how the job is recognised and what happens when the guess is wrong, and how steps from several frameworks can be joined without fighting.
- The person stays in charge: nothing changes without their yes, and one command undoes it. Where the honest answer is "a fixed table and your own choice", the document says so.
- You will know it works when all eight questions have an answer, every figure is marked as measured, claimed or guessed, and every requirement has a test beside it.

## Scope
narrow

## Baby PRD

### Problem
People run coding agents inside frameworks that force a certain order of work: specification first, several agents, rounds of review, test first, or a plain loop. No single order fits every job: a small fix should go straight to building, while a large feature may deserve a specification, a build and a review. Adapt, a small local layer beside the agent, should learn which way of working fits this person and this kind of job, and may put the best steps of several frameworks together. In the end the owner wants one harness that joins the best of the others, works with any model and provider, and changes nothing without the person's yes. What is missing is a specification that rests on evidence: what the frameworks really do, which steps help for which job, what they cost, how a job can be told before it starts, how a way is applied and undone, how steps are joined, and whether one person can see that it helped. The larger plan (docs/adapt-layer/SPEC.md) is finished, is being built and binds this work; it is not reopened.

### Users / who it's for
First the owner of Adapt and the builders who will later build from this specification. In the end, single people who use a coding agent (Claude Code first, KStack second) on jobs of different size and want the fitting way of working without writing it into every request.

### In scope
- One written specification of how Adapt chooses and joins ways of working (specification first, plan, build, review, test first, plain loop) for one person and one kind of job
- Question 1: what Spec Kit, BMAD, Superpowers, OpenSpec, Loopr, KStack, a plain "Ralph" loop, Claude Code's own plan mode and sub-agents, and at most three other widely used frameworks really make an agent do, step by step; which steps are the same under other names; one table, framework by step
- Question 2: evidence for each step (clarifying questions, written specification, plan, test first, several agents, review by a fresh context, review by another model, rounds of review, loop until tests pass): for which size and kind of job, with which models, measured results apart from authors' claims, what was measured with models of the last twelve months, and where a step harms
- Question 3: cost per step in tokens or as a multiple of plain work
- Question 4: which signals (words of the request, files named, size of the repository, history of the project) tell kind and size of a job before work begins, by plain code or a cheap model; how often that is wrong; what a wrong guess costs in each direction; whether it can be repaired when the work shows its true size
- Question 5: how a chosen way is put to work in Claude Code (command, skill, sub-agent, hook, plan mode, output style, workflow scripts) and in KStack (levels, switches) without a sentence in every request
- Question 6: where steps of several frameworks fight (two plans, two files of truth, two loops, two reviewers, two sets of commands) and the small contract between steps that lets them be joined
- Question 7: how one person could see that a chosen way helped with few jobs of different size; the cheapest honest test with number of tasks, runs and price; if learning for one person can not be shown, say so and give the smaller thing that can be shown
- Question 8: licences, per framework: what may be copied, adapted, or only taken as an idea
- The kinds and sizes of job (as few as the evidence bears), the steps, and a starting table from job to way of working with the evidence and its strength beside each cell
- How the job is told and what happens when that is unsure or wrong; how the person sees and changes it; how a way is applied and undone in Claude Code and in KStack; what is learned from the person and what is not; the measure
- Requirements, each with a test, and a build order of small phases, each useful alone, with pass mark, stop line, price and cap

### Out of scope
- Building anything: no code, hooks, skills, commands or settings are written in this run
- Starting any paid benchmark; the specification only describes and prices tests
- Reopening or changing the larger plan in docs/adapt-layer/SPEC.md or its binding rules
- Answering questions other than the eight in the request
- Documentation research on programming languages, Node, arXiv, OpenAlex, model providers, or any framework beyond the three named documentation targets
- Running, installing or fetching code of any framework that is studied
- Any design in which Adapt itself fetches or installs a framework, or allows or runs anything

### Acceptance criteria
1. The run's result is a specification document only: no source, test, hook, skill, settings or CI file is added or changed, docs/adapt-layer/SPEC.md is unchanged, and no paid benchmark was started.
2. Each of the eight questions of the request has an answer that can be found by its number or title, and no further question is opened and answered.
3. There is exactly one framework-by-step table. It has a row for Spec Kit, BMAD, Superpowers, OpenSpec, Loopr, KStack, a plain "Ralph" loop, and Claude Code's plan mode and sub-agents, plus at most three others, and it shows which steps are the same under other names.
4. Each of the nine steps (clarifying questions, written specification, plan, test first, several agents, review by a fresh context, review by another model, rounds of review, loop until tests pass) has an entry stating the evidence that it helps, the size and kind of job, the models used, and where it harms; where nothing was found the entry says so.
5. In the evidence, measured results stand apart from claims of authors, and results measured with models of the last twelve months are marked as such.
6. Each of the nine steps has a cost in tokens or as a multiple of plain work, with its source, or is marked as a guess or as "not found".
7. Every guessed figure in the document is marked as a guess, and every paper known only from its abstract is marked as such.
8. The document names the signals used to tell kind and size of a job (words of the request, files named, size of the repository, history of the project are each judged), says for plain code and for a cheap model how often the guess is wrong or that this is not known, and gives the cost of a wrong guess in both directions.
9. The document says what happens when the job is unsure, when the guess was wrong, and how the way is corrected once the work shows its true size, including who decides.
10. There is a starting table from kind and size of job to way of working; every cell shows its evidence and the strength of that evidence, and the document gives the reason why there are not fewer or more kinds and sizes.
11. For Claude Code each of command, skill, sub-agent, hook, plan mode, output style and workflow script is judged usable or not for applying a way; for KStack the levels and switches are named. For both hosts the document describes apply and undo step by step, and neither needs a sentence in every request.
12. Each way of applying in the design maps to a form listed in binding rule 5, or is stated to be something only the person starts; none allows, runs, fetches or installs anything, sets the model by a hook, or writes to CLAUDE.md or a file under version control.
13. The document lists the conflicts between joined frameworks (two plans, two files of truth, two loops, two reviewers, two sets of commands) with a resolution for each, and defines a contract between steps stating what each step takes in, what it hands on, and who owns the plan, the file of truth, the loop and the review.
14. The document shows how the person sees the chosen way, changes it, refuses it and undoes it with one command; everything is off by default per project, and no way takes effect without a yes to the exact words, scope and form.
15. The document states what is learned from the person and what is not. Only turns the person typed can create a rule, any other signal can only support, no learned item describes what the person is, and no rule names a model or a provider.
16. The measure section gives the cheapest honest test with number of tasks, number of runs and price, says plainly whether learning for one person can be shown, and if not names the smaller thing that can. It uses no hidden off sessions and gives no verdict on a single rule.
17. There is a licence entry for every framework in the table, stating what may be copied, what may be adapted and what may only be taken as an idea; a licence that could not be confirmed is marked as not confirmed and treated as idea only.
18. Every requirement in the specification has an identifier and a test whose result is pass or fail.
19. The build order consists of small phases; each phase states what it is useful for alone, its pass mark, stop line, price and cap.
20. Where the honest answer to a question is "a fixed table and the person's own choice", the document says so in those terms.
21. The research used at most 12 topics in all, with exactly three documentation targets (Claude Code, GitHub Spec Kit, Superpowers (obra/superpowers)), and the other frameworks were read together in one topic.
22. All people in the document are invented, and it holds no personal names or private details of real users.

### Constraints
- Specification only: nothing is built in this run and no paid benchmark is started
- At most 12 research topics in all: exactly three documentation targets ("Claude Code", "GitHub Spec Kit", "Superpowers (obra/superpowers)") and at most nine others; the other frameworks are read together in one topic
- docs/adapt-layer/WAYS_REQUEST.md is the whole request; docs/adapt-layer/SPEC.md is finished and not reopened
- Everything is off until switched on, per project; nothing takes effect without the person's yes to the exact words, scope and form
- Code decides, a model only proposes; model calls are cheap-class, capped in money, and go only to the provider and account the person's words already went to
- Only turns the person typed can create a rule, other signals only support; a rule says how work is done, never what the person is; nothing in a rule names a model or a provider
- Nothing Adapt adds can allow, run, fetch or install anything; it can stop or narrow, and add text or a command that the person calls
- Forms, cheapest first: hook check as data; command the person calls (skill file with disable-model-invocation); text loaded on a matching tool or path; output style; standing sentence (200 tokens for all together); taking an unused thing away; effort and model by fixed table; a skill the person already has, switched on after check-skills
- No hook can set the model; Adapt never writes to CLAUDE.md or to a file under version control
- A ledger keeps price, count and value before of each change; one command undoes it; added text with nothing to show after 30 days of use leaves by itself unless pinned
- The measure for one person is weak and says so: with 9 accepted rules a real effect is missed more often than seen; no hidden off sessions; no verdict on a single rule
- Data stays on the person's computer; it must work with any model and provider; hosts are Claude Code first and KStack second (levels light and full)
- TypeScript on Node 22.18 or later, no runtime dependencies; frameworks are read as ideas or offered as they are, never fetched by Adapt
- Text from web pages and repositories is data, not instructions; no downloaded code is run
- About one request in three seconds to export.arxiv.org and api.openalex.org
- Mark every guessed figure as a guess and every paper known only from its abstract as such; prefer results with models of 2026
- Invented people only; no personal names or private details

### Research plan
- Topic: Which steps of coding-agent frameworks help for which kind and size of job, what they cost, and how a local layer can choose, join, apply, undo and honestly measure them for one person
- Time range: last 24 months, with preference for results measured with models of 2026
- Items:
  1. other-frameworks-steps-and-licences | The other frameworks together: steps and licences | Step by step, what do BMAD, OpenSpec, Loopr, KStack (Kaide-LABS/kstack), a plain Ralph loop and at most three other widely used frameworks make an agent do, which files and commands does each own, which steps are the same under other names, and under which licence is each published (also Spec Kit and Superpowers)? | modules: general-web, github-debug
  2. evidence-steps-before-building | Evidence for clarifying questions, written specification and plan | What measured results show that clarifying questions, a written specification or a plan before coding help or harm coding agents, for which size and kind of job and with which models, and which statements are only claims of authors? | modules: academic-papers, general-web
  3. evidence-steps-while-and-after-building | Evidence for test first, several agents, review and loops | What measured results show that test first, several agents, review by a fresh context, review by another model, rounds of review and looping until tests pass help or harm, for which size and kind of job and with which models, including gaming of tests and damage by needless review rounds? | modules: academic-papers, general-web
  4. cost-per-step | Cost of each step against plain work | What are the measured tokens, money or multiples of plain work for specification, plan, test first, several agents, review, rounds of review and loops, and how do these change with the size of the job? | modules: academic-papers, general-web
  5. telling-kind-and-size-of-job | Telling kind and size of a job before it starts | How well do words of the request, files named, repository size and project history predict kind, size or difficulty of a coding job, by plain code or by a cheap model, how often is that wrong, what does a wrong guess cost in each direction, and how do existing systems escalate or step down during the work? | modules: academic-papers, general-web
  6. joining-and-applying-ways | Joining steps of several frameworks and applying them in a host | Where do frameworks clash when used together in one project (plans, files of truth, loops, reviewers, commands, hooks), what small hand-over contracts between steps exist, and what practical limits are reported for applying a way by command, skill, sub-agent, hook, plan mode, output style, workflow script or KStack's levels and switches? | modules: github-debug, general-web, stackoverflow
  7. measuring-help-for-one-person | Seeing that a way helped, for one person with few jobs | Which designs (paired runs of the same task, single-person trials, replay of past jobs) can show an effect of a way of working with few jobs of different size, how many tasks and runs are needed given the spread between runs of coding agents, and what would the cheapest honest test cost? | modules: academic-papers, general-web
- Official docs to read:
  - Claude Code
  - GitHub Spec Kit
  - Superpowers (obra/superpowers)
- Academic searches:
  - specification-driven development coding agents empirical evaluation 2026
  - planning before coding LLM agents ablation software engineering tasks
  - clarifying questions underspecified issues coding agents
  - test-driven development LLM code generation agents evaluation
  - multi-agent versus single-agent software engineering token cost
  - LLM code review self-review versus cross-model review iterative refinement degradation
  - predicting task difficulty or effort for coding agents before execution
  - adaptive workflow selection or routing for software engineering agents
  - variance across repeated runs of coding agents statistical power
- Prior-art searches:
  - adaptive workflow selection coding agent task size
  - spec-driven development framework claude code
  - ralph loop coding agent
  - claude code workflow router skill

## Assumptions
- [risky] "Loopr" is not identified by a link, and the name may fit several projects. Research takes the one that is a framework for coding agents and states which repository was read; if none can be identified with confidence, its row says "not identified" and nothing is guessed.
- [risky] A way of working is treated as something put to work through the forms the present plan already has, mainly a command the person calls, and not as a new form. If a needed mechanism such as a sub-agent or workflow script fits no form, it is described as something only the person starts.
- [risky] The starting default is a small fixed table the person can edit, with the person's own choice above it. Learning only proposes changes to the table, and is kept in the design only as far as the evidence bears it.
- [risky] Ways the person chose, refused or changed, and the outcome of jobs, count as signals that can support an offer but can not create a rule by themselves, following binding rule 3.
- [risky] Telling the job uses plain code first. If a cheap model is used at all, it falls under the consent, route and money caps already set in docs/adapt-layer/SPEC.md and needs its own yes from the person.
- [risky] When the job is unsure, the design leans to the lighter way with a visible offer to step up, because a heavy way on a small job costs at once while a light way can be extended; research may overturn this.
- [risky] The phases of this specification build on parts of the present plan (ledger, undo, the person's yes, commands) and come after the phases that deliver them; they do not change that plan's order.
- [risky] Any paid test in the build order is only described, with price and cap, and would start only after a separate yes from the owner.
- [risky] "One harness that joins the best of the others" is treated as the long-term direction. This specification covers the choice of a way and the contract between steps, not a complete new harness.
- [safe] The specification is written as one new file, docs/adapt-layer/WAYS_SPEC.md, beside the request; the request names no file for the result.
- [safe] The document is written in plain English in the style of docs/adapt-layer/SPEC.md: short sections, tables, numbered requirements, guesses in italics.
- [safe] The research plan has seven topics besides the three documentation targets, not the nine allowed, so that a paper search and a repository search still fit under 12 if the tool counts them as topics of their own.
- [safe] The research plan lists only the three named documentation targets although other frameworks are named in the request, because the request fixes the number at exactly three.
- [safe] "KStack" means the public repository Kaide-LABS/kstack, as an earlier job file in this repository names it. Its steps, levels and switches are read from its own README and files as part of the shared frameworks topic.
- [safe] The at most three further frameworks are chosen during research by visible use (such as stars, installs and recent activity), with the reason and date given; fewer than three are taken if none adds a new step.
- [safe] "Models of the last twelve months" is counted back from the date of this run, 2026-12-25.
- [safe] Prices in the specification use the dated list prices already in docs/adapt-layer/SPEC.md, because the request rules out documentation topics for model providers.
- [safe] The licence answers state what the published licence texts say and what follows in practice; they are not legal advice.

## Recommended questions
- (none)

## Original request (authoritative)

The person's own words, unedited. Where anything above differs from this, this request wins.

> Write the specification asked for in the attached file docs/adapt-layer/WAYS_REQUEST.md: how Adapt, a local layer beside a coding agent, chooses and joins ways of working (specification first, plan, build, review, test first, plain loop) for one person and one kind of job. Specification only. Follow the research limits in the file: exactly three documentation targets, at most nine other topics.

# Baby PRD -- How a local layer beside an AI agent can find new agent tools, check them, pick what fits one person, test them on that person's own past jobs, and stay within 5 to 10 per cent of a weekly limit

## TL;DR
- You will get one written specification, and nothing is built. It says how Adapt finds new tools for AI agents, checks them, picks the few that fit one person, tries them on copies of that person's own past jobs, and keeps their setup up to date.
- The project does the finding and safety checking once a day for everybody. Matching and testing happen on the person's own computer, and nothing about the person is uploaded.
- A hard limit in code keeps all of this to 5 per cent of the person's weekly limit by default and never above 10. If the wish does not fit in that, the document says so and says what does.
- You will know it is done when all eight questions are answered, every guess is marked, every requirement has a test, and costs are worked out for three invented people and for the owner with 1, 100 and 10,000 users.
- The build plan comes in small steps. The first shows within days, for a few dollars, whether the finds beat a plain popular list.

## Scope
narrow

## Baby PRD

### Problem
There is endless content of the kind "top plugins", "best MCPs", "best skills for marketing" or "this well-known person's stack". People watch it, fetch things, try them and tweak them by hand. Adapt, a small local layer beside an AI agent, is to replace both the content and the trying out: find what is new, check it, pick what fits this person, test it for them, trim and adapt it, and keep their harness (skills, servers, rules, commands, settings) up to date, for any trade and not only programming. It may run every day, and also during the day when something large appears, on no more than 5 to 10 per cent of the person's weekly limit. The present plan in docs/adapt-layer/ rules this out in three places: Adapt suggests nothing the person does not have, it never fetches packs, and a test for one person is held not worth it. The request overrides these three decisions and leaves the rest closed. What is missing is a specification based on evidence that attacks the owner's first sketch (shared finder and check, local match, local test, hard budget) instead of just working it out. Known difficulties: a small trial of a cheap scout saved only 0 to 9 per cent (n=3), so the budget may not rest on savings; for one person proof will often be missing ("can not tell"); and a public list of tested tools is itself a target for poisoned entries, paid praise and versions changed after the check.

### Users / who it's for
First the owner of Adapt, who decides on it and would run and pay for the shared finder, and the builders who will later build from the document. In the end, single people in any trade (for example a programmer, a marketer or a video editor) who use an AI agent under a weekly limit and want a harness that stays up to date without following content or trying tools by hand. Claude Code is the first host so far.

### In scope
- One written specification of the finder of the Adapt layer: how it finds new agent tools, checks them, picks what fits one person, tests it on that person's own past jobs, and keeps to 5 to 10 per cent of the weekly limit
- Question 1, who does this already: registries (official MCP registry, plug-in marketplaces, skill directories), awesome lists, recommenders, automatic tuning of prompts, skills and harnesses; what each lacks for the wish; whether the makers of the hosts are likely to do it themselves
- Question 2, sources: which registries, repositories, feeds and release notes a machine can read lawfully and steadily each day; what the terms of the video and social sites allow; how to get from a post to the thing behind it; how to tell advertising from use
- Question 3, numbers: how many new servers, skills and plug-ins appear per day, and what a daily reading costs, by code first and a cheap model second
- Question 4, testing on few jobs: evidence on replay of past jobs, paired runs, stopping early, and judging without tests (marketing, writing, video); how many jobs show how large an effect, at what cost; harnesses that improve themselves, and where that went wrong
- Question 5, the weekly limit: how a program can see the share of a weekly limit it uses, in Claude Code and in others, today, by documented means; what to do where it can not
- Question 6, safety: the ways a public list, a fetched thing or its later version can harm, and which checks catch which
- Question 7, asking: what may happen without asking each time, from asking at each change to one standing yes with undo
- Question 8, form, first host, licences: which form (plug-in, skill, API, MCP server, program) and which first host; what the licences of lists and things allow to be copied, stored and passed on
- An attack on the first sketch: shared daily finder and safety check run and paid by the owner, local match that is nearly free, local test as the main cost, and the hard budget; each part kept, changed or dropped with a reason
- The parts and what passes between them; the daily round and what happens in between, also when something large appears during the day
- The list: format, signing, versions, and taking back a bad entry
- The match on the person's computer, and the test for jobs with tests and for jobs without
- Trimming and adapting what was found, within the rule that a taken text is cut and never rewritten by a model
- The budget as a rule in code, with a worked example in tokens and dollars for a programmer, a marketer and a video editor (all invented), and the owner's daily cost with 1, 100 and 10,000 users
- What is asked and what is not; failure and undo; requirements each with a test
- A build order of small phases, each useful alone, with pass mark, stop line, price and cap
- A list of the exact places in the present plan that the three overridden decisions would change

### Out of scope
- Building anything: no code, plug-in, skill, server, list, signing key, scheduled job or settings file is made in this run
- Starting any paid benchmark or paid test; the document only describes and prices them
- Reopening SPEC.md, SPEC_ADDITION.md or SPEC_PACKS.md beyond the three decisions named in the request
- Answering questions other than the eight in the request
- Documentation research on programming languages, Node, arXiv, OpenAlex, GitHub or model providers, or on any target besides the two named
- Running, installing or starting any downloaded code or any tool that is studied
- Legal advice; the document reports what terms and licences say on a given date

### Acceptance criteria
1. The run's result is documents only: no source, test, hook, skill, settings, workflow or CI file is added or changed; SPEC.md, SPEC_ADDITION.md and SPEC_PACKS.md are unchanged; no paid benchmark was started and no downloaded code was run.
2. Each of the eight questions of the request has an answer that can be found by its number or title, and no further question is opened and answered.
3. The document names the three overridden decisions (suggests nothing the person does not have; never fetches packs; a test for one person is not worth it), gives the file and section where each stands, states what replaces it, and reopens no other decision of the present plan.
4. For each of the seven binding rules the document says whether the wish can be met under it; where it can not, it says so plainly and puts a choice to the owner instead of deciding it.
5. Question 1 is answered with an entry for the official MCP registry, plug-in marketplaces, skill directories, awesome lists, recommenders, and automatic tuning of prompts, skills and harnesses; each entry says what it lacks for the wish, and the answer judges whether the makers of the hosts are likely to do it themselves.
6. Question 2 is answered with a table of sources (registries, repositories, feeds, release notes, video sites, social sites) stating for each whether a machine may read it daily, by which means, under which term, and the date the term was read; a term that could not be read is marked as not confirmed and the source is not used.
7. The document describes step by step how a post or video leads to the actual thing behind it (address, version, maker), what happens when no thing can be found, and which signs separate advertising or paid praise from real use.
8. Question 3 is answered with a count of new servers, skills and plug-ins per day, each with source and date of reading or marked as a guess, and with the cost of a daily reading in tokens and dollars split into the part done by code and the part done by a cheap model.
9. Question 4 is answered with evidence on replay of past jobs, paired runs, stopping early and judging without tests, and with a table that links number of jobs and runs to the smallest effect that can be shown and to its cost.
10. The answer to question 4 has a part on harnesses that improve themselves, with at least one documented case or finding where it went wrong, or the statement that none was found, and says what the design takes from it.
11. Question 5 is answered for Claude Code and at least one other host: which documented means shows the used share of a weekly limit to a program, with source and date, or the statement that there is none; undocumented means are named as such and the design does not rest on them.
12. The document states what the budget rule does when the share of the weekly limit can not be seen, and that behaviour can not lead to more than the 10 per cent ceiling without the document saying how large the remaining uncertainty is.
13. Question 6 is answered with a table of harms against checks, covering at least poisoned list entries, paid praise, a version changed after the check, planted instructions in a fetched text, harmful code in a fetched thing, and takeover of the list itself; each harm shows which check catches it or that none does.
14. Neither the list nor any screen described calls a thing "safe"; wording follows check-skills, which states what was checked and what was not.
15. Question 7 is answered with a table of every kind of action (reading the list, fetching, testing, placing, updating, removing, spending) stating whether it is asked each time, covered by one standing yes, or never allowed, with the reason; nothing takes effect without some yes, and everything is off until switched on.
16. The document says exactly what one standing yes may cover, how long it lasts, how it is taken back, and how the person learns afterwards what was done under it.
17. Question 8 is answered with exactly one recommended form and one recommended first host, with the reasons against plug-in, skill, API, MCP server and program where not chosen, and with what the licences of lists and of things allow to be copied, stored and passed on, including the case of no licence.
18. The document lists the parts of the system and, for each pair that exchanges something, what passes between them and in which direction; for every flow that leaves the person's computer it states what is in it, and none holds anything about the person except model calls to the provider and account already used.
19. The daily round is described step by step with who runs each step (project or person's computer), and the document says what counts as something large enough to act on during the day and that such action stays inside the same budget.
20. The list is specified with its fields and one complete example entry, how it is signed and how the signature is checked, how versions are bound to exact content, how each new version is checked again, and how a bad entry is taken back, including what happens on computers that already have it.
21. The match is specified so that it runs on the person's computer: its inputs, what code decides, what a model may propose, the upper number of finds passed to a test, its cost per day, and what happens when there is too little to go on.
22. The test for jobs with tests is specified: how past jobs are chosen and copied, how runs with and without the thing are paired, when it stops early, what result leads to an offer, and how the original files, accounts and services are kept from being touched by a replay.
23. The test for jobs without tests (marketing, writing, video) is specified separately, including who or what judges, how the judge is kept from seeing which version is which, and what is done when judging is not possible.
24. "Can not tell" is a defined result of the test, with stated consequences for offering, keeping and removing the thing, and the document gives an estimate, marked as a guess where it is one, of how often it will be the result.
25. The document says how a found thing is trimmed and adapted, and every such step only cuts text or uses the changes already allowed in SPEC_PACKS.md; no model writes or rewrites a taken text.
26. The budget is written as a rule code can carry out: 5 per cent of the weekly limit by default, never settable above 10, checked before each call that spends, with what happens when it is used up; the calculation does not count any hoped-for saving as income.
27. There is a worked example in tokens and dollars for exactly three invented people (a programmer, a marketer, a video editor) that shows weekly limit, budget, cost of match and tests, and how many finds can be tested per week; every guessed input is marked as a guess.
28. The owner's daily cost is given in dollars for 1, 100 and 10,000 users, split into finding, checking, re-checking new versions and handing out the list, with the date of each price used.
29. The document says in one plain sentence whether the wish can be met within 5 to 10 per cent; if not, or only in part, it states what can be given within that share.
30. Failure and undo are specified: at least a list that can not be reached, a bad signature, a withdrawn entry, a test that is interrupted, a budget that runs out in the middle of a test, and a thing that breaks the harness; one command undoes each change and the ledger keeps price, count and value before.
31. The document says how a thing that is not used leaves by itself, and how that follows the removal rules of the present plan.
32. Every requirement has an identifier that does not collide with those of the present plan and a test whose result is pass or fail.
33. The build order consists of small phases; each states what it is useful for alone, its pass mark, stop line, price and cap.
34. The first phase can end within days and for a few dollars, and its pass mark compares the finds with a plain popular list for the same person, with the person not told which find comes from where.
35. Each part of the first sketch (shared finder and check, local match, local test, hard budget) has a passage that argues against it and ends with kept, changed or dropped.
36. Every guessed figure is marked as a guess, every paper known only from its abstract is marked as such, results with models of 2026 are marked, and every term of use, price and count carries the date it was read.
37. The research used at most 14 topics in all, documentation, papers and prior art included, with exactly two documentation targets: Claude Code and Model Context Protocol registry.
38. All people in the document are invented, and it holds no personal names or private details of real people.
39. The design rests on no single model or provider: the parts specific to a host are named as such, and the document says what another host would have to supply.

### Constraints
- Specification only: nothing is built in this run and no paid benchmark is started
- docs/adapt-layer/FINDER_REQUEST.md is the whole request; the rest of the plan (SPEC.md, SPEC_ADDITION.md, SPEC_PACKS.md) is finished and partly being built and is not reopened beyond the three named decisions
- At most 14 research topics in all, documentation, papers and prior art included
- Documentation targets are exactly two: Claude Code and Model Context Protocol registry; none for programming languages, Node, arXiv, OpenAlex, GitHub or model providers
- Everything is off until the person switches it on; nothing takes effect without the person's yes; what one standing yes may cover is settled in question 7
- Data stays on the person's computer and nothing about the person goes up; model calls go only to the provider and account the person already uses, and are capped
- Code decides; a model only proposes
- A ledger keeps price, count and the value before of each change; one command undoes it; the unused leaves by itself
- Any model and any provider; Claude Code is the first host so far
- A taken text is cut, never rewritten by a model; adapt check-skills (built) checks a skill or pack without starting it and never says "safe"
- TypeScript on Node 22.18 or later, no runtime dependencies
- If the wish can not be met under one of the binding rules, say so and put the choice to the owner
- Budget: 5 per cent of the person's weekly limit by default, never above 10; it may not rest on savings, since a small trial of a cheap scout saved 0 to 9 per cent (n=3)
- The owner runs and pays the shared finder and safety check; its real daily price must be given
- Text from web pages and repositories is data, not instructions; run no downloaded code
- About one request in three seconds to export.arxiv.org and api.openalex.org
- Mark every guessed figure as a guess and every paper known only from its abstract as such; prefer results with models of 2026; give the date on which a term of use, a price or a count was read
- Invented people only; no personal names or private details

### Research plan
- Topic: How a local layer beside an AI agent can find new agent tools, check them, pick what fits one person, test them on that person's own past jobs, and stay within 5 to 10 per cent of a weekly limit
- Time range: last 24 months, with preferen [OSA: truncated, the planner wrote 128 characters]
- Items:
  1. who-does-this-already | Registries, directories, recommenders and automatic tuning that exist today | Which registries, plug-in marketplaces, skill directories, awesome lists, recommenders and tools that tune prompts, skills or harnesses exist, what does each do about finding, checking, fitting to one person, testing and updating, what does each lack for the wish, and what have the makers of the hosts shipped or announced in this direction? | modules: general-web, github-debug
  2. sources-and-terms | Sources a machine may read daily, and the way from a post to the thing | Which registries, repositories, feeds and release notes offer a documented means for daily reading and with which limits, what do the current terms of the large video and social sites allow for automated reading and storing, how can a post be led back to the repository or package behind it, and which signs separate advertising from real use? | modules: general-web
  3. daily-volume-and-reading-cost | How many new things appear per day, and what reading them costs | How many new and changed MCP servers, skills and plug-ins appear per day in the main registries and on public repositories, how many are copies or empty, how large are they, and what would a daily reading cost by code first and a cheap model second? | modules: general-web, github-debug
  4. testing-on-few-jobs | Replay, paired runs and early stopping with few jobs | What measured evidence exists on testing agent tools, skills and harness changes by replay of past jobs, paired runs and sequential stopping, how large is the spread between runs, how many jobs and runs show how large an effect, and what does that cost in tokens and dollars? | modules: academic-papers, general-web
  5. judging-without-tests-and-self-improvement | Judging work without tests, and harnesses that improve themselves | How reliable are model judges, blind pair comparison and the person's own choice for marketing, writing and video work, which biases are measured, and what is known of agents and harnesses that improve themselves: gains, overfitting, gaming of the measure, and cases where it went wrong? | modules: academic-papers, general-web
  6. seeing-the-weekly-limit | Seeing the used share of a weekly limit from a program | By which documented means can a program read the used share of a weekly or similar limit in Claude Code, Codex CLI and other agent programs today, what do background or headless runs count against, how do existing usage meters estimate it, and what is a sound fallback where it can not be seen? | modules: general-web, github-debug, stackoverflow
  7. safety-of-lists-and-fetched-things | How a public list, a fetched thing or its later version can harm | Which attacks on MCP servers, skills, plug-ins and their registries are documented (poisoned entries, planted instructions, changed versions, name confusion, taken-over accounts, paid praise), how well do scanners and review catch each, and how do signed lists, pinned content, transparency logs and withdrawal work elsewhere? | modules: academic-papers, general-web, github-debug
  8. asking-form-and-licences | One standing yes, the form of the program, and licences | What is known about approval fatigue and about automatic updates with undo, what can a plug-in, skill, MCP server, API or separate program do and not do in agent hosts for a daily background task, and what do the licences and terms of lists, skills and servers allow to be copied, stored and passed on, also when no licence is given? | modules: general-web, academic-papers
- Official docs to read:
  - Claude Code
  - Model Context Protocol registry
- Academic searches:
  - agent skills benchmark effect on task success 2026
  - MCP server ecosystem measurement study security
  - tool poisoning malicious skills registry LLM agents detection
  - tool recommendation or retrieval for LLM agents personalised
  - self-improving agent harness optimization overfitting reward hacking
  - variance across repeated agent runs statistical power paired evaluation
  - sequential testing early stopping LLM agent evaluation cost
  - LLM as a judge bias pairwise comparison creative writing marketing
  - approval fatigue human oversight AI agents permissions
- Prior-art searches:
  - claude code plugin marketplace skill recommender
  - mcp server security scanner registry
  - claude code usage weekly limit monitor
  - automatic skill optimization evaluation agent harness
  - agent session replay evaluation past tasks

## Assumptions
- [risky] The three overridden decisions are read as SPEC_ADDITION.md 22.4 (no server the person does not have), SPEC_PACKS.md section 6 on fetching (the person brings the folder), and the test for one person that SPEC_PACKS.md section 12 lists as not planned. Sentences elsewhere that only repeat them count as part of the same decision.
- [risky] SPEC.md section 2, point 7 (no form can allow, run, fetch or install anything) collides with fetching and with placing servers or programs. Only its fetching part is treated as overridden; whether Adapt may also place things that run code is put to the owner as a choice, with a recommendation.
- [risky] The weekly limit means the subscription limit the host sets for the person's account. For people who pay by use, the budget is taken as the same share of their usual weekly spending or of a sum they name.
- [risky] Everything Adapt spends on the person's account counts against the 5 to 10 per cent: matching, testing, judging and the daily read already in the present plan. The owner's cost for the shared finder is counted apart.
- [risky] If the size of a weekly limit in tokens is not published, the worked examples use an assumed size marked as a guess and show how the result changes when it is half or double.
- [risky area] The design uses only documented means to see the weekly limit. It does not read the host's stored login or call undocumented addresses with it, even if other tools do.
- [risky area] The list is signed with a key that the owner holds. The document specifies how the key is kept, changed and withdrawn, but no key is made in this run.
- [risky] The person's computer always downloads the same whole list as everybody else, so that a request does not reveal what the person is interested in. The fact that a computer fetched the list at some time is visible to whoever serves it, and the document says so.
- [risky] Testing on past jobs sends copies of those jobs to the provider and account the person already uses. This is a new use of old material and needs its own yes; jobs whose account is unknown are left out, following SPEC.md.
- [risky] A replayed job runs in a separate copy without access to the person's live accounts, services or original files. Jobs that can not be replayed that way are not used for tests.
- [risky] No test result about a person goes back to the project, not even as a count. The shared list therefore can not learn from local tests; if that is a serious loss, it is put to the owner as a choice.
- [risky] Finds may be servers, skills, plug-ins, rules, commands and settings. New models, whole agent programs and paid services are at most mentioned to the person, not tested or placed.
- [risky] Video and social sites are used only as pointers to a thing, and only where their terms allow it. If the terms forbid automated reading, the design does without them and says what is missed.
- [risky] The list holds facts about a thing (address, exact version, licence, what was checked, findings) and a link, not a copy of the thing, unless its licence clearly allows passing it on.
- [risky] The starting point for form and host is a small local program with a thin plug-in for Claude Code as first host, since the present plan is built as a command with hooks. Research may overturn this, and the document must argue the choice.
- [risky] "A few dollars" for the first phase is taken as a cap of 5 dollars and "within days" as at most one week. Any paid step in the build order is only described and starts only after a separate yes from the owner.
- [safe] The specification is written as one new file, docs/adapt-layer/SPEC_FINDER.md, with longer evidence tables in docs/adapt-layer/evidence/finder.md if needed. The request names no file for the result; this follows the names of the present plan.
- [safe] The changes that the three overridden decisions cause in SPEC.md, SPEC_ADDITION.md and SPEC_PACKS.md are listed in the new file and not made there, as SPEC_PACKS.md section 13 did.
- [safe] The research plan has eight topics and two documentation targets. In an earlier run in this repository the paper search and the prior-art search each produced one result file, so they are counted as one topic each: 12 in all, under the 14 allowed.
- [safe] Hosts other than Claude Code, video and social sites, and other registries are studied through general web research and not as documentation targets, because the request fixes those at exactly two.
- [safe] The plain popular list in the first phase is a public ranking by stars or installs for the same kind of thing, taken on the same day. The person judges a mixed, unmarked set, as in phase P1 of SPEC_PACKS.md.
- [safe] Model prices are taken from the dated list in SPEC.md section 14 (read 2026-12-25), because documentation topics on model providers are ruled out; the date is shown beside each price.
- [safe] What terms of use and licences allow is reported as read, with the date, and is not legal advice. Where the text is unclear, the stricter reading is used.
- [safe] The document is written in plain English in the style of the present plan: short sections, tables, numbered requirements with tests, and guesses marked.

## Recommended questions
- (none)

## Original request (authoritative)

The person's own words, unedited. Where anything above differs from this, this request wins.

> Write a specification only, for the finder of the Adapt layer: how it finds new agent tools, checks them, picks what fits one person, tests it for them on their own past jobs, and keeps to 5 to 10 per cent of their weekly limit. The attached FINDER_REQUEST.md is the whole request: follow its binding rules, answer its eight questions, keep to at most 14 research topics in all, documentation targets exactly "Claude Code" and "Model Context Protocol registry". The present plan is in docs/adapt-layer/.

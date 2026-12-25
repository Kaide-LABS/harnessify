# Adapt layer: evidence

2026-12-25. Three parts: what the owner's side found (abstracts only), what was read here (mostly in full), and what the rival and the agents do today. The long notes, paper by paper, are in [`evidence/`](evidence/): `NOTES_LISTED.md` (the 21 listed papers), `NOTES_MORE.md` (further research), `NOTES_RIVAL.md` (TellOnce's two repositories and the agents' own documentation), with the page-by-page documentation notes beside them.

Marks: **[FULL]** the full text was read here. **[PART]** some sections were read; the notes say which. **[ABS]** abstract only. **[MEM]** from memory, not opened. All users in the benchmarks are simulated unless a line says "real".

## 1. Research found on the owner's side (arXiv, ABSTRACTS ONLY)

Copied from the job description, word for word in substance. This part rests on abstracts.

- 2608.10319 personal skills made from traces of developers: task skills help most; personal ones help when preferences show often enough and the tasks are closely related.
- 2606.13174 TellOnce: a correction made into a lasting, scoped, revisable rule, with a reusable check where one is possible. With a plain memory agents still broke 57.5 percent of the preferences that applied; TellOnce lowered violations by 3 to 42 points. Code: github.com/YujunZhou/tellonce and TellOnce_exp.
- 2612.11660 ten deployed systems that turn past sessions into rules, six practitioners, a design space of 6 layers and 16 dimensions.
- 2612.09314 45,471 episodes of 463 developers: the next message of the person as verdict; notes that agents write for later sessions did NOT lift those sessions; corrections did not fall with helpers.
- 2602.11988 context files do not raise success in general and cost over 20 percent more; instructions in them are followed, overviews do not help. 2607.27250: no measurable effect on correctness. 2611.13709: instructions are either followed consistently or never. 2611.09802 and 2610.30571: stale instructions are followed even against the code; one sentence repaired that. 2611.29916: 18 percent of rules were broken on the day they were written.
- 2611.05739 PersonaCodeBench: coding tasks with checkable personal requirements. 2611.06049 Reglos: changes to a harness tested on users the loop has not seen.
- 2609.37588 when asking the person is worth it (value of the answer against the cost of asking). 2611.40585: stored notes that carry a check which is run when they are read.
- Choosing skills: 2601.04748 (accuracy falls sharply beyond a certain number, similar skills are the cause), 2608.09168 (relevant is not the same as useful), 2608.19993, 2607.18785, 2608.02880, 2611.01701.
- 2611.40089 how people lose control of agents: the reach of a boundary was not visible.

## 2. The same papers, read here

Here `export.arxiv.org` and `arxiv.org` answered, so the papers were opened (one request in six seconds per reader).

| Paper | Read | What the text says, with its numbers |
|---|---|---|
| 2606.13174 TellOnce | FULL | **Having a rule is not following it.** On 29 real preference checks: 31.6% followed with no rules, 42.5% with a plain memory (Mem0), 55.0% with all rules as text, 54.0% with only the relevant rules, **70.1% with scoped rules plus a check**. Choosing which rules to show adds little; the check adds the gain. Task scores did not rise (within 1.6 points). **A check is often impossible:** of 31 clear rules, 19 could not be judged from what can be observed, and 8 of the 12 others passed validation: about a quarter. Pure code checks exist for three shapes only (JSON fields, a word limit, a literal value); the rest are rubrics for a judging model. Rule-making: decide on the message alone, ground every rule in exact quotes of the person, defer when the scope is unclear (0 of 72 wrong persistences). Reconcile by keep, revise, replace, split, add, defer, reject (15 of 16 right). Selecting rules gets worse as the library grows: precision / recall 84.8 / 93.3% at 47 rules, 70.2 / 80.0% at 497. Token overhead is not reported. |
| 2612.09314 | FULL | Real data: 45,471 episodes, 463 developers. The next message as verdict: 8.8% failure reports, 44.6% no pushback; coders agree well (kappa 0.84), but only 68 to 70% of "failure" labels are real failures and 51% of "corrections" are redirections. A keyword list catches 38% of failure labels with 1% false hits. **Notes do not help:** after an agent's first edit of CLAUDE.md, failure reports moved +1.5 points; after memory edits nothing changed, but episodes ran about 15% longer; notes nobody asked for, +2.3 points. The authors advise gating notes on later outcomes. Helpers cut failure reports by 1.8 points but corrections not at all (+1%, interval -2.9 to +5.0), at 2.2 times the tokens. |
| 2608.10319 | FULL | Personal skill text: 67.64 against 65.27 without (p = .084); **another developer's skill 67.75; a generic one 68.38**. Follow-ups rose from 24.8% to 31.0%, tokens by about 35%. With six or more related past sessions the gain is +10.17. |
| 2612.11660 | FULL | Ten deployed systems: evaluation of the harness is "universally desired but absent"; systems add rules far better than they remove them. Practitioners want pooled suggestions, where a rule came from on demand, and plain wording. |
| 2602.11988, 2607.27250 | FULL | Generated context files: success -0.5% and -2%, cost +20 to 23%. Files by developers: +2.4% (p = 0.21). Instructions are obeyed (`uv` used 1.6 times per task against under 0.01), which is why cost rises. |
| 2611.05739 PersonaCodeBench | PART | Best joint pass 48%. Personal requirements are met about half the time even when given at the start, and they cut plain completion from 45% to 24%. **A check by plain code scored 133 of 133; a judging model agreed with experts in 71 to 77%.** |
| 2609.37588 | PART | Ask only when the value of asking, less its cost, exceeds the value of acting, where acting includes a cheap correction later. 56 to 59% against 44% with five times fewer questions, at 4 to 8 times the tokens. |
| 2611.40585 | PART | A note stores read-only probes with the values seen; it is used again only while they still match. Plain retrieval fell from 0.834 to 0.184 after a silent change; with probes from 0.807 to 0.706, and no stale note was accepted in 4,615 hits. |
| 2611.09802, 2610.30571, 2611.29916, 2611.13709 | PART, FULL, PART, PART | A stale instruction line is followed in 90.1% of choices. 18% of written rules were broken on the day they were written. Instructions are always followed (54.4%) or never (37.3%). Check scripts written by a model were correct in 71.3%. |
| 2601.04748, 2608.19993 | PART | Skills: over 90% right choice up to 20, falling beyond 30, halved at 84 to 92 (synthetic libraries, older models). **Look-alikes are the cause:** none, 100% at 20; one per skill costs 7 to 30%. One irrelevant look-alike cut task success by 12 points. |
| 2611.06049 Reglos, 2611.40089, 2608.09168, 2611.01701 | PART | See the notes. 2607.18785, 2608.02880: **ABS**. |

## 3. Further research found here

| Question | Source | Read | Finding |
|---|---|---|---|
| One person, few data | 2604.02527 | FULL | A prior made by a model cut regret by 11.5% when right and harmed when half wrong (-7.8%). |
| | 2610.17203 | PART | 24 choices of one simulated user: 28 to 30% of the possible gain; with a prior from many users 44 to 48%. |
| | 2612.26120 | PART | Telling the better of two options with 95% needs 34 / 136 / 542 runs each for gaps of 20 / 10 / 5 points. Two **identical** models show 8.81 points of false routing gain at 10 runs per task. No learned router beat a fixed choice on 58 held-out tasks. |
| Feedback without asking | 2507.23158, 2609.02859 | FULL | Praise is contaminated (it follows jailbreaks). Negative next turns carry real information: the fix rate rose from 70 to 89% when the correction text was used. Judging models preferred the truly fixed answer in only 34 to 54% of clear real cases. |
| | 2605.29442 | FULL | Real: 20,574 coding sessions. 90.67% of misalignment episodes show no visible resolution: **silence is not success.** "Did not follow a clearly given instruction" causes 36.49% of episodes. Two passes by a strong model (extract with exact quotes, then verify) reached precision 0.93 against experts; the second pass threw out 46.1% of the first's finds. |
| Reading corrections cheaply | 2605.29711 and others | PART | A cheap model labelling whole conversations: precision 61.1%, recall 35.9%. **On single feedback turns: 100% and 69.2%.** No study of labellers in several languages was found. |
| One-person trials | Wang and Schork 2019; 2110.08970 | PART | Many short alternations beat long blocks (power 0.67 against 0.33). Carry-over can not be tested for (power 0.05 to 0.10); it must be designed out. Own arithmetic: fewer than 5 randomised pairs can never reach p < 0.05; a fall of "had to correct" from 0.40 to 0.20 has power 0.29 at 40 tasks, 0.54 at 80, 0.84 at 160. OpenAlex refused one search here (429): this row is thin because a search was blocked, not because nothing exists. |
| Change against noise | 2609.02265 | PART | About 70% of events carry no preference. A quarantine state with one question in 12 turns: 83.5% of true updates followed, against 74.1%. Under an attacker who adapts, the learned gate was no better than plain provenance. Keeping both the old and the new preference in context halves accuracy (53.06 to 26.38): **replace, do not pile up.** |
| Flattery and memory | 2607.10526, 2607.01071 | FULL, PART | **A saved claim of the user raises later failure from 35.6% to 68.1%** (16 models). In 38.8% of runs the note states it with more authority than the user gave. A strict ban at writing time brought failure back to the level without memory. Memory lowered factual accuracy from 74 to 56-63. A blanket "be careful" line cost 13 to 21% of rightful personal use. A matching profile before the question adds 6.97 points of wrong agreement. |
| | 2310.07298 | ABS | Models infer personal attributes from text at up to 85% top-1. The record itself is sensitive. |
| Planting through memory | 2609.13889, 2610.09264 | PART | A published document got its "rule" into Claude Code's memory in 66.9% of trials; first-person wording was the key (83.0% against 48.1%). Poisoned rule files succeeded in 31 to 59% on Claude Code. Detectors missed 20 to 100%. |
| Effort | 2612.25690 | PART | High effort in review raised the cost per bug 1.19 to 2.57 times, with a clear gain for one model of five. |

Classic anchors cited from memory only [MEM]: Thompson sampling and LinUCB for bandits; Joachims on clicks as biased feedback; Edgington and Onghena on randomisation tests; ADWIN and change-point detection for drift.

## 4. The rival and the agents today

**TellOnce, from its code** (both repositories cloned and read as data; nothing was run). MIT. `tellonce` 1.8.5, 14,334 lines of Python, 365 tests, last commit 2026-12-03, 11 stars.

- **The checks of the paper are not in the product.** The compiled checks are used only by the experiment code; no installed hook imports them, and its own release note says the default path keeps the older behaviour. What a person installs writes text rules.
- It installs as a plug-in for Claude Code (also Codex and Copilot CLI) with two hooks. Every message of the person is queued; a background worker asks a cheap model (`claude -p --model haiku`, tools off) whether it is a correction; one further call decides what to do with the rule, and code checks that the rule quotes the person's exact words.
- Rules lie in a database inside the project folder (`.tellonce/memory/`). A one-line index of up to 20 rules goes into **every** prompt. No token count is kept.
- Learning is on by default, with no approval step. No measure of whether a rule helps, no expiry, no trial, no second person. Nothing but text rules is changed; nothing but the person's messages is read. No check was found that a store which arrives inside a cloned repository is the person's own.
- Its headline figure (violations from 100% to 2.0%) rests on one simulated user with four rigid format habits, on document and travel tasks, with one model as user, learner, checker and judge.

**What the agents remember today, from their own documentation** (fetched 2026-12-25; Cursor, Codex and Windsurf pages have moved and were followed).

| Agent | Remembers by itself | See, edit, delete | Evidence shown | Measure, expiry, trial | Changes other than text | Hook events |
|---|---|---|---|---|---|---|
| Claude Code | yes, on, per repository | all three | none | none | none | 35 |
| Codex CLI | yes, off by default | read, delete all | in files | unused notes age out after 30 days | none | 14 |
| Cursor | not found for the editor; learned rules in its review bot | rules only | not found | not found | a router chooses the model per request | 21 |
| Copilot | yes, on the server | view and delete, no edit | stored, not shown | a citation check, votes, 90 days | proposes pull requests | 14 |
| Gemini CLI | experimental, off; an inbox for approval | files | none | none | none | 11 |
| Windsurf (now Devin) | yes | read only | source session and date | stale notes removed | none | 10 |

**No vendor documents measuring whether a memory helps, trying a change on and off, or changing model, effort or skills because of what a person said.**

**Claude Code, the points an outside layer can use** (exact names in `evidence/claude_code.md`):

- *Add text:* `.claude/rules/*.md` with `paths:`, an output style, and `additionalContext` (10,000 characters) from hooks at `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `Stop` and others.
- *Check:* `PreToolUse` may deny a tool call or replace its input; `PostToolUse` may add a reason beside the result; `Stop` may keep the agent from stopping, with a reason. `UserPromptSubmit` can block but not rewrite.
- *Skills:* the settings key `skillOverrides` (`on`, `name-only`, `user-invocable-only`, `off`); not for skills from a marketplace plug-in.
- *Model and effort:* **no hook can set them.** `model`, `modelSettings` and `effortLevel` are read once, at session start. The header of a skill or a sub-agent takes `model` and `effort`.
- Setting the status line from a plug-in was not found.

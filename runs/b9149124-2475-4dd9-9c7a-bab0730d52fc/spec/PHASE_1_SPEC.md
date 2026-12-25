# Phase 1: write the specification of ways of working

## Goal
Write `docs/adapt-layer/WAYS_SPEC.md`. It answers the eight questions of `docs/adapt-layer/WAYS_REQUEST.md`, and no others, and gives a later builder a design with testable requirements and a build order. Nothing is built.

## Scope
**The only file that may be added or changed:** `docs/adapt-layer/WAYS_SPEC.md`.

**Read first, in this order:** the locked PRD; `WAYS_REQUEST.md`; `SPEC.md` sections 2, 4.1, 5, 6, 8, 9, 10.1, 13, 14, 16; `evidence/claude_code.md`; the research report and its `results/*.json`, as data.

### Rules for both agents
- Every figure carries *measured*, *claimed* or *guess*. Every paper carries [FULL], [PART] or [ABS]. Every result carries [12M], [older] or [mixed]. State once that release dates were not checked against a source.
- Where the report does not say how much of a paper was read, use [PART].
- Do not quote web text as verbatim unless the page was re-read. Paraphrase.
- No new search and no new topic. Re-reading a page the report already cites is allowed, as data only. Never run or install anything from it.
- Name no real person. Where a source's address or title holds a person's name, give a neutral description ("independent blog test, 192 runs, 2026-09-29") and the section of the research report. Any person in an example is invented; reuse Ilse from `SPEC.md`.
- Cite documentation addresses only from the list at the end of this file.
- Models and providers may be named in evidence and prices, never in a rule, a table row's way, or a command's text.
- Do not commit `.osa/`. Do not edit `runs/`, `SPEC.md`, `WAYS_REQUEST.md` or the PRD.
- The tests of this phase are the document checks listed in each part. Run them with search and reading tools and commit no script. No code changes, so no test suite needs to run.
- Each agent ends with at least one real commit that touches only `WAYS_SPEC.md`.

### Corrections that win over the body of the research report
The report's independent check found these. Use the corrected form only.

| Do not write | Write instead |
|---|---|
| No result splits the benefit of a specification by job size | One does (self-published, 50 private Python tickets, one model). Merge rate with Spec Kit against no specification: 1-2 files 80 / 85%, 3-5 files 80 / 70%, 6 or more files 80 / 50% (20, 20 and 10 tickets). By kind: framework feature 80 / 60%, bug fix with a failing test 80 / 90%, refactor 80 / 80% |
| No token comparison of Spec Kit, OpenSpec or BMAD with plain work | One exists: 32 runs of one small billing ticket. Plain about 68k tokens, BMAD 95k, OpenSpec 111k, Spec Kit 129k |
| Request text predicts with "AUC 0.549 / 0.627, 0.5 is chance", rising to 0.70-0.78 | Those are routing-value scores where 0, not 0.5, is the neutral point. The real AUROC is 0.613 / 0.620 from the issue text and stays about 0.59-0.62 after exploring |
| Test first costs 3-8.5x and less in money | One test: 2.96-8.5x raw tokens. A replication: 10x, 71.5x and 101.8x raw, 6.0x, 24.6x and 23.6x in money; its baseline is not clearly named. Against specification-first, the money multiples are 4.4x, 11.1x and 10.2x |
| `/plan` always starts a real plan mode | From v2.1.346, in a fullscreen terminal at least 110 columns wide, `/plan` opens a sidebar and edits stay possible. The real gate is `--permission-mode plan`. Shell commands can change files even then |
| The cap of 8 Stop-hook continuations bounds a loop | The count resets at each tool call. A loop needs its own limit of rounds or money |
| Claude Code always keeps `settings.local.json` out of git | Only when it wrote the file itself first. Adapt checks every file it writes, this one too |
| Spec Kit was measured only once | The 32-run test and a single-run test against plain prompting exist too |
| At equal cost several agents never lead | On ordinary tasks one agent scores the same or higher. In long runs on hard tasks several agents can end higher |
| Missing context only costs tokens | Success fell from 76.5% to 19.4% (missing) and 27.8% (ambiguous) |
| GSD Core: 12,599 stars, MIT, as fact | "not confirmed" |
| The 500-task Superpowers run (1.56M to 2.18M tokens) | Leave it out |

### Section plan of `WAYS_SPEC.md`
| § | Title | Part |
|---|---|---|
| 1 | In one page, and where each question is answered | B |
| 2 | Rules that bind, and words | A |
| 3 | What the frameworks do (Question 1) | A |
| 4 | Evidence for each step (Question 2) | A |
| 5 | What each step costs (Question 3) | A |
| 6 | Kinds and sizes of job, and the starting table | A |
| 7 | Telling the job before it starts (Question 4) | A |
| 8 | Joining steps: conflicts and contract (Question 6) | B |
| 9 | Putting a way to work and undoing it (Question 5) | B |
| 10 | What the person sees, changes and refuses | B |
| 11 | What is learned and what is not | B |
| 12 | Seeing that it helped (Question 7) | B |
| 13 | Licences (Question 8) | A |
| 14 | Requirements, each with a test | B |
| 15 | Build order | B |
| 16 | What remains unknown, sources, and how this file was checked | B |

---

## Part A (first agent)

**Deliverable:** `WAYS_SPEC.md` with a title, a dated status line ("specification only, nothing here is built"), and sections 2 to 7 and 13 complete. Do not leave empty headings or placeholders for Part B.

### A1. Section 2: rules and words
- Restate the ten binding rules of `WAYS_REQUEST.md` briefly and faithfully, and say that `SPEC.md` wins in a conflict.
- Name the eight forms by number, as in `SPEC.md` section 6, so that later sections can refer to them.
- Define: step, way, job, row, hint, recheck, owner, job file, hand-over.

### A2. Section 3: framework by step (Question 1)
**Exactly one framework-by-step table in the whole document.**
- **Rows (11):** Spec Kit, BMAD, Superpowers, OpenSpec, Loopr, KStack, plain "Ralph" loop, Claude Code plan mode and sub-agents, GSD Core, gstack, Compound Engineering.
- **Columns:** the nine steps.
- **Cell:** one of *mandatory*, *default*, *optional*, *absent*, *not stated*, *not confirmed*, plus the framework's own name for the step. Same steps under other names are therefore read down a column. Below the table, one sentence per step lists the names that mean the same.
- **Second list, not a second framework-by-step table:** per framework, the version or date read, the files it owns and its command prefix. Section 8 needs this.

Row facts that must be right:
- **Spec Kit 1.5.1:** clarify is optional (up to 5 questions); specification, plan and tasks present; tests optional unless requested; several agents only as parallel marks; no fresh-context or other-model review found; analyze and converge repeat against the specification, not against tests.
- **Superpowers 7.1.0:** test first mandatory with exceptions by permission; fresh reviewers; at most 5 fix rounds per task; no other-provider review found; a session-start hook adds standing text.
- **BMAD 7.3.0:** review at levels none, low, medium and high; one fix pass; order of tests not stated.
- **OpenSpec 2.4.2:** every cell "not confirmed" unless re-read. State that its command names changed at 2.0.0 and that its own pages disagree.
- **Loopr:** every cell "not identified". State what was read (the NOTICE of Kaide-LABS/kstack), that it names LOOPR as KStack's first stage, that no step list was found, and that other projects share the name. Fill in nothing by inference.
- **KStack 0.5.0:** intake, locked PRD, research, specification, second architecture, implication, red team (off by default), build, review.
- **Plain Ralph loop:** one item per fresh context, runs that item's tests, updates its plan, commits. The plug-in variant repeats in the same session and has no iteration limit by default. Say that it is a variant.
- **Claude Code:** plan mode with the `/plan` correction above; sub-agents start with a fresh context unless forked; the host itself may now choose to explore or plan.
- **The three additions:** state the reason (visible use) and the date read. GSD Core's use figure is "not confirmed".

### A3. Section 4: evidence per step (Question 2)
One entry for each of the nine steps with these fixed fields: **Measured** · **Claimed by authors** · **Size and kind of job** · **Models and recency** · **Where it harms** · **Strength** · **Verdict for the table**. Where nothing was found, the field says "not found". Measured and claimed never share a sentence.

| Step | Must be covered | Verdict |
|---|---|---|
| Clarifying questions | arXiv 2603.26233: 70.8% full issue, 54.8% vague, 61.2 to 69.4% when allowed to ask; the setup that failed with a second model. 2604.09408: agents ask badly. 2610.18090 with the correction. Simulated users throughout | Ask only when the goal or a constraint is missing and the repository can not answer. At most 3 (*guess*) |
| Written specification | the size split above; 2609.21190: a supplied correct specification helps, a self-written one does not; 2604.05278; the pull-request study that found no link to defects | Only for larger work with behaviour to decide. The person checks it before it counts as truth |
| Plan | 2609.20804 measures a running plan, not an approved one: helps a small model, about neutral for stronger ones. 2604.12147: a poor plan is worse than none. Plan mode itself: not found | Larger work only; shown and easy to drop. Keep "approved plan" and "running to-do list" apart |
| Test first | no controlled comparison on recent frontier models found; 2602.07900: no gain from asking for tests; 2603.17973: more regressions with one small model; tests supplied by a person are a different thing (2510.23761); the 192-run Superpowers test: test-first behaviour achieved on tiny tasks, better output on 1 of 7 | Never a default |
| Several agents | 2610.10263: short tasks unchanged or worse (83 to 59% in one host); 2611.33893 with the correction; 2612.28759 | Never a default; the person starts it for long, separable work |
| Review by a fresh context | 2603.12123: F1 28.6 against 24.6%, 30 artifacts, only 10 of them code, confounded by language; 2607.06065: weaker writers gain most | Once, for larger work |
| Review by another model | 2607.21656: 71.6 to 89.7% one way, 91.4 down to 82.8% the other way; 2610.01471: no significant difference from a same-model fresh review | Never a default |
| Rounds of review | 2603.16244: more false findings; 2607.21656: 2.6 to 11.2% of tasks had passing work broken by review; 2609.32616 [ABS] | One round |
| Loop until tests pass | 2612.02313: easy failures fixed within two rounds, 77% of hard ones not after ten; gaming of visible tests in 2510.20270, 2605.21384 and 2606.28430 | Only started by the person, with a limit on rounds and money and a way to say "this can not be met" |

- Say that 2603.12123, 2603.16244 and 2610.01471 appear to share one test bed and do not count as three independent results.
- Say that Superpowers and Spec Kit results are for whole frameworks and do not isolate a step.
- The Codex-host Superpowers benchmark (42 issues, solve rate lower on two of three models) may be cited, with its host named.

### A4. Section 5: cost per step (Question 3)
One table with the nine steps as rows. Columns: multiple or tokens, unit (raw tokens, money or time), what it was measured on, model, mark, source.

| Step | Figures to use |
|---|---|
| Clarifying questions | 0.78x to 1.94x money on one model, 0.64x to 1.19x on another (computed from 2603.26233) |
| Specification | 1.4x to 1.9x tokens for BMAD, OpenSpec and Spec Kit on one small ticket; about 1.4x money per merged ticket; about 9x in one single-run test |
| Plan | plan mode "not found"; running plan 0.68x to 4.5x money, dearest for the weakest model |
| Test first | the corrected ranges above |
| Several agents | 1.41x to 3.31x tokens in one study, 0.9x to 5.2x money in another; the vendor's 7x is claimed and only for agent teams in plan mode |
| Fresh review | 1.6x to 1.7x money, on small puzzles |
| Other-model review | 1.7x and 2.3x money, same puzzles |
| Rounds | two rounds 1.30x and four rounds 1.64x of one round, open models |
| Loop | "not found"; name the proxies as proxies |

State three limits:
- These multiples are not to be multiplied together.
- How overhead changes with job size is not known.
- Raw tokens overstate money, because cache reads are cheap.

### A5. Section 6: kinds, sizes and the starting table
**Three ways**

| Way | Steps |
|---|---|
| `direct` | the agent builds and runs the project's existing checks. Adapt adds nothing |
| `plan` | up to 3 questions if something is missing; a short plan; the person's yes; build; existing checks |
| `spec` | up to 3 questions; written specification with a plan in the same file; the person's yes; build; existing checks; one review by a fresh context, when the person calls it |

**Starting table:** three rows and one state. Every cell shows the way, its evidence and the strength.

| Row | Sign | Starting way | Evidence and strength |
|---|---|---|---|
| Small, any kind | 1 or 2 files expected | `direct` | size split 80 / 85%; the 32-run ticket, where the runs on the detailed ticket all passed the hidden tests, with or without a framework; 1.33x cost on tiny tasks. *Fair to weak* |
| Larger, result known (bug, refactor, migration) | 3 or more files; right and wrong can be checked | `plan` | bug 80 / 90% and refactor 80 / 80% give no reason for a specification; the plan itself is weakly supported. *Weak* |
| Larger, behaviour to decide (feature) | 3 or more files; the person must say what is right | `spec` | feature 80 / 60%, 6 or more files 80 / 50%, few tickets, self-published. *Weak* |
| Unsure | anything else | `direct`, with an offer to step up | no measurement; *guess* |

- Give the reason for not fewer rows: size and kind each change the result in the only split found. Give the reason for not more: 10 to 20 tickets a cell, size and kind never crossed, no evidence for finer sizes, and none for very long jobs.
- Say what the table does not cover: questions, reading and writing text get no way.
- Say in these terms that the honest answer here is **"a fixed table and the person's own choice"**.
- Beside the table, list the steps that are never a default and what the person can type to start each. For the loop, `/goal <condition> or stop after N turns`, noting that it judges only from the conversation.

### A6. Section 7: telling the job (Question 4)
- **Judge each signal:**

| Signal | Judgement |
|---|---|
| Words of the request | explicit wishes ("just fix", "plan first", "no spec") decide; other words are weak |
| Files named | shows where the job is, not that it is small |
| Size of the repository | not used: it hardly varies within one project, and the high figure in 2608.18280 may only recognise the repository |
| History of the project | no study found; support only |

- **How often wrong:** plain code "not known"; cheap model "not known". The nearest figure is another task, spotting vague issues: accuracy 0.63 for an older cheap model and 0.89 for a stronger one. Do not turn an AUC into an error rate. No cheap-model call in the first build.
- **The plain-code guess,** as an ordered decision table:
  1. the person's explicit words win;
  2. kind words (fix, bug, failing / refactor, rename, migrate / add, support, new);
  3. size signs (number of files named; "everywhere", "all"; several demands; "typo", "one line");
  4. anything else is *unsure*.

  The word lists are data and English at first; other languages give *unsure*. The guess runs in the hook on the typed text and stores no words.
- **When a job begins:** at the first prompt after a start or `/clear`, or when a way command is typed. Say that a second job inside one conversation is missed.
- **Recheck:** count distinct files and changed lines from this session's own `Edit` and `Write` calls, keeping keyed fingerprints only until the session ends. Thresholds: 3 files or 100 lines (*guess*, sources named). Files changed through the shell are not seen; say so.
- **Cost of a wrong guess, both ways:** too light (the size split for 6 or more files; model-routing studies, by analogy only) and too heavy (1.4x to 1.9x tokens on a small ticket with no gain; the 80 / 85% cell).
- **Unsure, wrong, and repair:** start `direct`. On crossing a threshold, show one line once per job. The person decides whether to go on, step up or step down. Never switch, restart or escalate automatically, because early failure signals within a task are near chance (2610.05572, 2610.35971). Stepping up writes the job file from what is known and keeps the edits. Stepping down drops the steps that remain.

### A7. Section 13: licences (Question 8)
One entry per framework in the table: licence, where read, what may be copied, adapted, or taken only as an idea.
- **MIT (Spec Kit, Superpowers, BMAD, OpenSpec, gstack, Compound Engineering):** copy and adapt with the notice kept. BMAD's names are trademarks.
- **KStack:** Apache-2.0, keep licence and NOTICE and state changes; names and logos excluded; versions before 2026-12-07 were MIT.
- **GSD Core:** not confirmed, idea only.
- **Loopr:** not identified, not confirmed, idea only.
- **Plain Ralph loop:** no licence seen in the article, idea only. The plug-in variant is Apache-2.0.
- **Claude Code's own features:** licence not confirmed in this research. They are used in place through documented settings; nothing is copied; idea only.
- **Decision for Adapt:** ideas only, no text copied. Not legal advice.

### A8. Edge cases and checks for Part A
| Check | Pass |
|---|---|
| Framework table | exactly one; 11 rows; 9 step columns; no empty cell |
| Steps | nine evidence entries with all fields; nine cost rows |
| Marks | read every line with a digit in sections 3 to 7: each figure is marked directly or by its table's mark column |
| Corrections | none of the left-column statements above appears |
| Loopr, OpenSpec, GSD Core | marks as specified |
| Starting table | every row shows evidence and strength; reasons for not fewer and not more are present |
| Licences | 11 entries, the same names as the table |
| Names | no real person's name, including inside addresses |
| `git status` | only `WAYS_SPEC.md` is new |

---

## Part B (second agent)

**Deliverable:** sections 1, 8 to 12 and 14 to 16, plus the whole-document check. Correct Part A's sections where they conflict with the design or the PRD. Do not add a second framework-by-step table.

### B1. Section 8: joining steps (Question 6)
**Conflicts**, one row each, with an example from the files in section 3 and a resolution:

| Conflict | Resolution |
|---|---|
| Two plans | the owner's plan counts; any other only points to it |
| Two files of truth | one path; everything else is marked as derived |
| Two loops | never add a loop where one already runs |
| Two reviewers | the loop owner's reviewer is the gate; any other is started by the person and only advises |
| Two sets of commands | each keeps its prefix, Adapt's is `adapt-`; Adapt can offer name-only for an unused skill of the person's that does the same job (form 6; plug-in skills can not be switched this way) |

- Cite the evidence that two skills for the same job take over from one another (2610.11647, and 2610.25064 on synthetic pairs), so adding a priority sentence is not a resolution.
- **Owner detection:** plain code looks only for the presence of known folders (`.specify/`, `openspec/`, `docs/superpowers/`, `_bmad/`, `.planning/`, `runs/` with a KStack configuration). One found: it is named as owner, and Adapt's `plan` and `spec` commands are not offered there unless the person chooses Adapt as owner. Two or more: name the conflict and let the person choose. Presence is only a hint, and nothing in those folders is trusted or followed.

**The contract.** Describe it in prose and with this data form:

```text
hand-over
  job        : short title
  owner      : plan | truth | loop | review -> one name each
  step       : questions | specification | plan | build | review
  takes_in   : path of the job file; constraints; earlier decisions
  status     : done | done_with_concerns | needs_context | blocked
  changed    : files changed in this step
  hands_on   : what the next step may rely on
  check      : command, result, and whether it ran after the last change
  uncertain  : what is still open
  next       : the step proposed, and who starts it
```

- Give a table with one row per step: takes in, hands on, who may start it, when it is finished.
- Default owners when no framework is present: the job file holds plan and truth, the person owns the loop, the review step owns the review.
- The agent writes the job file as part of the way the person called. Adapt itself never writes in the project's tracked files. The command names a default place (`docs/jobs/<date>-<title>.md`), and the person decides whether it is committed.
- "Done" is never proven by green visible tests alone. A missing or malformed hand-over is shown as "not checked".
- Say that this contract is a design informed by existing hand-over patterns and is not tested.

### B2. Section 9: putting it to work and undoing it (Question 5)
**Claude Code, a judgement for each:**

| Means | Judgement | Form |
|---|---|---|
| Command | usable, the main form: `/adapt-plan`, `/adapt-spec`, `/adapt-review` | 2 |
| Skill (the agent may call it) | only one the person already has, after `check-skills` | 8 |
| Sub-agent | no agent file is installed; one fresh reviewer is asked for inside `/adapt-review`, which the person typed | person starts it |
| Hook | usable for the hint and the recheck line, shown to the person only; optionally `ask` before the edit that crosses the threshold | 1 |
| Plan mode | not set by Adapt; the person starts it with `--permission-mode plan`. Give the `/plan` caveat | person starts it |
| Output style | not used for a way: one slot only, it shapes answers and does not reach fresh sub-agents | 4, not used |
| Workflow script | not installed: many agents and no question during the run | person starts it |

- **Standing sentence (form 5):** may be offered to a person who wants less typing. It counts within the 200 tokens, is not a default, and its weak evidence is on the offer.
- **Command files:** as form 2 of `SPEC.md`. The header holds only the name, a description and `disable-model-invocation: true`. No tool permissions, model, fork, hooks or shell lines. Give the exact proposed words of all three commands (at most 1,200 characters each), so that a builder and a person can read them. They name no model or provider. `/adapt-review` asks for one reviewer, findings only, no second round, and no change to passing work without a failing check or the person's yes.
- **Project boundary:** the files lie in the personal folder. The hook at `UserPromptExpansion` refuses them, with one line, in a project where ways are not switched on.
- **Apply, step by step:** `adapt ways on` in a terminal; the table and detected owner are shown; for each piece the exact words, scope, form and price, with a yes for each and no "accept all"; name clash and version check; write with the value before in the ledger; confirm at the next start.
- **Undo, step by step:** `adapt ways off` removes everything this feature added in the project, restores the values before, and removes command files no other project uses. If a place no longer holds what Adapt wrote, it shows the difference and writes nothing. Text already in an open conversation stays until that ends; say so. The person's job files and anything a framework wrote are not touched.
- **Failure cases:** hooks off (commands still work, no hints, and the project boundary can not be enforced; say so); a settings file that is tracked or not ignored (no write); an older host version; a command that can not be called on the installed version (reported early in 2026; tested in WP2).

**KStack:**
- Name the levels `light` and `full` and what each runs. Name the switches: `level.lightRisk`, `premortem.mode`, `agents.redTeam`, `agents.reviewer.style`, `spec.discussion.enabled`, `research.enabled`, `trim.enabled`, `build.parallel.enabled`, `build.testScope`.
- Map: `direct` means do not start KStack, `plan` is `--level light`, `spec` is `--level full`. State that `light` is refused for secrets, destructive migrations and CI or release configuration, and stops when it touches a risky area.
- **Apply:** `adapt ways --for kstack` shows the exact flag, or the `level` argument of `osa_build`. The person types it once per run. A person who wants a standing choice puts it in their own configuration; the exact key for that is "not confirmed". Adapt never writes that file.
- **Undo:** leave out the flag or remove the line. `adapt ways off` ends the display. This is something only the person starts.
- Adapt's hook does not run inside sessions KStack starts, so there is no hint and no recheck there.

State for both hosts that no sentence in every request is needed. Close with a table: every means used → form number or "only the person starts it" → what it can not do (allow, run, fetch, install, set a model, write to `CLAUDE.md` or a tracked file).

### B3. Section 10: what the person sees
- Tell one short story with Ilse: a small fix, then a feature, then a small job that turns out larger.
- **Commands:**

| Command | Does | Inside a host's session |
|---|---|---|
| `adapt ways` | shows table, owner, evidence, prices, counts | runs, read only |
| `adapt ways on` / `off` | apply / undo everything of this feature here | refused |
| `adapt ways set ROW WAY` | change a row, after a screen with the new words | refused |
| `adapt ways quiet` | no more hints; commands stay | refused |

- Give the exact wording of the hint, the unsure hint and the recheck line. At most one hint and one recheck line per job. Ignoring a line is a refusal for that job and nothing is asked again.
- **Refuse:** ignore the line, type another command, or simply say so. The person's word in the turn wins.
- Off by default per project. A way switched on in one project does nothing in another.

### B4. Section 11: what is learned
- **Can lead to an offer to change a row:** only turns the person typed, through the reader, quote rules and key of `SPEC.md`. An example is "for new screens I always want a spec first".
- **Can only support:** ways called, refused or changed; guessed row against true size; whether checks passed. They are shown as counts beside the row and never start an offer.
- **Never learned or shown:** skill, speed, care, mood, working hours, or any statement of what the person is. No rule names a model or a provider.
- State the honest answer: with one person's few jobs this is mostly **"a fixed table and the person's own choice"**.

### B5. Section 12: the measure (Question 7)
- **Plain answer first:** that a way raised success can not be shown for one person with few jobs, nor can learning of a table for one person be shown.
- **Why, briefly:** runs of one task commonly differ about twofold in tokens (2604.22750). With pass or fail, at least 6 differing pairs all in one direction are needed. With 12 pairs a gain of about 25 points is seen in about 8% of cases (*calculated on guessed inputs*).
- **The smaller thing that can be shown, at no price:** whether the step really happened, tokens and money per job, how often the guessed row was wrong, and ways kept, changed or undone. This is a description, not an effect.
- **The cheapest honest test:** a paired replay of 12 past jobs with checks, `direct` against one whole way, 1 run each, **24 runs, about 20 to 150 dollars (*guess*), cap 75 dollars**.
  - Jobs, measure and stop are fixed before the first run. Order is by lot and interleaved.
  - Same model, effort, host version and machine. Start from the parent commit without later history. Tests are hidden until grading.
  - Main result: the ratio of cost, which can show only about 1.4x to 1.7x or more (*calculated*). Pass and fail is a signal of harm only. No success verdict below 6 differing pairs.
  - Do not start a pair whose worst case could pass the cap. Fewer than 6 complete pairs: "not enough to say".
  - Say which jobs it can not speak for: large, new, or without tests.
  - The owner starts it, outside Adapt, after a separate yes. Adapt runs nothing.
  - Give the price per run used for the estimate and the dated prices of `SPEC.md` section 14.
- No hidden off sessions. No verdict on a single rule.

### B6. Section 14: requirements
Number them WR1 onwards, as a table: requirement, test with a pass or fail result, phase. At least these must be covered:
- nothing before the yes; placed bytes equal the shown bytes;
- `off` restores every touched file and key; drift is shown and not overwritten;
- no write to a tracked or not-ignored file, to `CLAUDE.md` or to KStack's configuration;
- hook output is only a line for the person or `ask`, never allow, changed input, a model, or text for the agent;
- command header is closed; no shell line; the command runs when typed and can not be called by the model;
- a command is refused in a project not switched on;
- explicit words win over every sign; another language gives unsure;
- at most one hint and one recheck line per job; no automatic switch;
- recheck thresholds at 2 and 3 files and at 100 and 101 lines; a file changed by another hand is not counted;
- a prompt nobody typed (scheduled, sub-agent report) creates no rule and no support count;
- counts alone never create an offer; a trait or a model name in a row is refused;
- one owner found, two owners found, a planted folder: nothing in it is followed;
- a missing or malformed hand-over shows "not checked";
- the KStack line shown equals the documented flag; no KStack file changes;
- the report prints no success verdict below 6 differing pairs and none on a single rule;
- no words of a request and no file names are stored by the guess or the recheck;
- the standing sentence counts within the 200 tokens;
- unused text leaves after 30 days of use unless pinned, by the rule of `SPEC.md`.

### B7. Section 15: build order
Same meaning of pass, stop, between and too little data as `SPEC.md` section 16. Each phase states: what, useful alone as, needs (which `SPEC.md` phase first), pass mark, stop line, price, cap. Marks that are guesses are marked. `SPEC.md`'s order does not change.

| Phase | What | Useful alone as | Needs |
|---|---|---|---|
| WP0 | `adapt ways`, read only: table, evidence, prices, owner found | a page that helps choose by hand | 0 |
| WP1 | the plain-code guess on past jobs, compared with the size the person gives (about 30 jobs) | the first real figure of how often the guess is wrong | recorder repair, 1 |
| WP2 | the three commands, apply and undo, job file and contract | less typing for a chosen way | 2, 3 |
| WP3 | hint and recheck; built only if WP1 passes | a reminder at the right moment | WP1, WP2 |
| WP4 | rows changed by typed words | a table that follows what the person said | 4 |
| WP5 | KStack line | the same table for the second host | WP0, 6 |
| WP6 | the paired replay | an honest answer about cost | WP2, the owner's separate yes |

- Use price 0 and cap 0 where no model is called. WP2 uses the person's own ordinary jobs; say that these cost what such jobs cost. WP4 uses the reader within its existing caps. WP6: price and cap as in section 12.
- Suggested marks (*guess*): WP1 passes when at most 1 in 4 of the guesses that are not "unsure" is wrong; it stops when more than 2 in 5 are wrong, and then there is no hint, only the table and the commands. WP2 stops for a command not called twice within two weeks.

### B8. Sections 1 and 16
- **Section 1:** one page in plain words: what it does, what it is not, the three ways, and an index table with exactly eight rows (question, short answer, section). Use the words "a fixed table and the person's own choice" where that is the answer (Questions 4 and 7 at least).
- **Section 16:** what remains unknown; the list of sources with marks and dates; the run record (12 topics: the three documentation targets by name, seven items with all other frameworks in one of them, one paper search, one repository search; no paid benchmark; nothing built); and the result of each document check with its date. Do not claim a check that was not made.

### B9. Edge cases and checks for Part B
| Check | Pass |
|---|---|
| Consistency | ways, rows, thresholds, commands and prices are the same everywhere |
| Forms | every means in section 9 has a form number or "only the person starts it" |
| Against `SPEC.md` | no sentence contradicts its sections 2, 5, 6 or 13 |
| Requirements | every WR number is unique, has a test and a phase that exists; every "must" in sections 7 to 12 has a WR |
| Phases | seven rows, no empty field |
| Questions | eight answers can be found by number; no ninth question |
| Contract | every step has takes in, hands on, starter and finish; four owners named |
| Marks, names | the Part A checks repeated on the whole file |
| Addresses | every documentation address is on the list below |
| Diff against the branch point | build agents changed only `WAYS_SPEC.md`; `SPEC.md` is byte for byte the same |

---

## Acceptance-criteria mapping
| Criterion | Where satisfied | Part |
|---|---|---|
| AC1 | Scope; final diff check | A, B |
| AC2 | Section 1 index; numbered titles | B |
| AC3 | Section 3 | A |
| AC4 | Section 4 | A |
| AC5 | Section 4 fields and recency marks | A |
| AC6 | Section 5 | A |
| AC7 | Rules for both agents; marks checks | A, B |
| AC8 | Section 7 | A |
| AC9 | Section 7, with wording in section 10 | A, B |
| AC10 | Section 6 | A |
| AC11 | Section 9 | B |
| AC12 | Section 9 closing table | B |
| AC13 | Section 8 | B |
| AC14 | Sections 9 and 10 | B |
| AC15 | Section 11 | B |
| AC16 | Section 12 | B |
| AC17 | Section 13 | A |
| AC18 | Section 14 | B |
| AC19 | Section 15 | B |
| AC20 | Sections 1, 6, 11 and 12 | A, B |
| AC21 | Section 16 run record; no new topics | B |
| AC22 | Rules for both agents; names checks | A, B |

## Documentation sources
- https://code.claude.com/docs/en/skills
- https://code.claude.com/docs/en/hooks
- https://code.claude.com/docs/en/hooks-guide
- https://code.claude.com/docs/en/permission-modes
- https://code.claude.com/docs/en/sub-agents
- https://code.claude.com/docs/en/output-styles
- https://code.claude.com/docs/en/workflows
- https://code.claude.com/docs/en/settings
- https://code.claude.com/docs/en/goal
- https://code.claude.com/docs/en/code-review-local
- https://code.claude.com/docs/en/costs
- https://code.claude.com/docs/en/best-practices
- https://code.claude.com/docs/en/changelog
- https://github.github.com/spec-kit/
- https://github.github.com/spec-kit/reference/agentic-sdd.html
- https://github.github.com/spec-kit/integrations/claude.html
- https://github.github.com/spec-kit/extensions/overview.html
- https://github.com/obra/superpowers
- https://raw.githubusercontent.com/obra/superpowers/main/RELEASE-NOTES.md
- https://raw.githubusercontent.com/obra/superpowers/main/skills/brainstorming/SKILL.md
- https://raw.githubusercontent.com/obra/superpowers/main/skills/writing-plans/SKILL.md
- https://raw.githubusercontent.com/obra/superpowers/main/skills/subagent-driven-development/SKILL.md
- https://raw.githubusercontent.com/obra/superpowers/main/skills/test-driven-development/SKILL.md
- https://docs.bmad-method.org/start/how-bmad-works/
- https://docs.bmad-method.org/build/autonomous-development-loops/
- https://docs.bmad-method.org/build/build-a-change/
- https://raw.githubusercontent.com/Fission-AI/OpenSpec/main/docs/commands.md
- https://raw.githubusercontent.com/Fission-AI/OpenSpec/main/docs/supported-tools.md
- https://raw.githubusercontent.com/open-gsd/gsd-core/main/docs/COMMANDS.md

The address of gstack's documentation holds a person's name. Cite it as "gstack skills document, research report, section on the other frameworks".

## Out of scope for this phase
- Any code, test, hook, skill, command, settings or CI file, and any script for the document checks
- Starting a benchmark, a paid model call, or the replay of section 12
- Changing `SPEC.md`, its rules, its phases or its order
- New research topics or searches, and questions beyond the eight
- Installing, running or fetching any framework
- A complete new harness: this specification covers the choice of a way and the contract between steps

## Spec assumptions

Gaps found while writing this spec were resolved as follows (nobody was asked):

- [safe] The whole project is one phase: the result is one Markdown file, `docs/adapt-layer/WAYS_SPEC.md`. Part A writes the evidence half and Part B the design half.
- [safe] The document checks are recorded in a short last section of `WAYS_SPEC.md`, not in a second file, so the run adds exactly one document.
- [risky] The research used 12 topics (3 documentation targets, 7 items, 1 paper search, 1 repository search), so the limit is reached. Build agents open no new topic and run no search. They may only re-open a page already cited in the research report to check a figure, and must mark anything they could not re-check.
- [risky] Loopr is written as "not identified". KStack's NOTICE names LOOPR as its own first stage, but no list of LOOPR's steps was found. The lead is stated, no step is filled in, and the licence entry is "not confirmed, idea only".
- [risky] The OpenSpec row uses only what survives in the research files. Its steps, commands and files are marked "not confirmed" unless a cited page is re-read and confirms them.
- [defaulted] The three extra frameworks are GSD Core, gstack and Compound Engineering, chosen for visible use on 2026-12-25. GSD Core's star count and licence were not confirmed, so its licence entry is "idea only".
- [risky] The starting table has three kinds of job (small; larger with a known result; larger with behaviour to decide) plus "unsure". The only measured split by size and kind is one self-published benchmark with 10 to 20 tickets a cell, which does not bear a finer table.
- [risky] There are three ways: `direct` (nothing added), `plan`, and `spec` (specification, build, one review). Test first, several agents, review by another model and open loops are never a default.
- [risky] A way takes effect only when the person types its command. Adapt's guess produces at most one line to the person and no text to the agent, because no listed form covers text loaded by the words of a request.
- [risky] `adapt-plan`, `adapt-spec` and `adapt-review` lie in the personal skill folder, as form 2 of `docs/adapt-layer/SPEC.md` does. They are therefore visible in every project, and the hook refuses them where ways are not switched on.
- [risky] The review step asks for one sub-agent with a fresh context from inside a command the person typed. This counts as something the person starts. Its price is on the offer screen and in the command's text.
- [risky] The first build has no cheap-model classifier. Its error rate for this use is unknown and nothing found suggests it would beat a table plus the person's choice.
- [defaulted] The recheck thresholds are 3 distinct files (from the benchmark's size bins) or 100 changed lines (BMAD's own figure, a claim). Both are marked as guesses and can be edited.
- [risky] For KStack, Adapt only shows the flag or configuration line and never writes KStack's configuration, because that file is often under version control, as it is in this repository.
- [defaulted] The honest test is 12 past jobs, 2 arms, 1 run each (24 runs), about 20 to 150 dollars (guess), cap 75 dollars. It is started by the owner outside Adapt. Fewer than 6 complete pairs gives "not enough to say".
- [safe] Requirements are numbered WR1, WR2 and so on, and phases WP0 to WP6, so they can not be confused with R1 to R38 and phases 0 to 7 of `SPEC.md`.
- [safe] Sources whose address or title holds a person's name are cited by a neutral description and their section in the run's research report, because the document may hold no personal names.
- [defaulted] "Models of the last twelve months" means released on or after 2025-12-25. The research did not verify release dates, and the document says so beside the mark.

## Implications

Second-order consequences found by an independent review of this spec. This section only adds to the spec; the locked PRD is unchanged.

### Additional acceptance criteria

S1. Section 9 of WAYS_SPEC.md states what happens when the shared text of a command file changes (edited in another project, or by a new Adapt version): in every other project where ways are on, the command is refused with one line until the person has accepted the new exact words there. Section 14 has a WR whose test uses two projects and one changed command text. _(security: The three command files lie once in the personal folder and serve every project. If the person edits the words of `/adapt-plan` while accepting it in one project, or a later Adapt version changes them, every other project where ways are on gets words nobody accepted there. That breaks the rule of a yes to the exact words and scope.)_
S2. Section 9 of WAYS_SPEC.md says that `UserPromptExpansion` must be waited for, names this as an addition to SPEC.md section 13.2 with a time mark and timeout, and says that a crash or timeout of the hook lets the command run. Section 14 has a WR that tests both the refusal and the crash case. _(security: The project boundary rests on `UserPromptExpansion` blocking a command, but SPEC.md 13.2 runs that event in the background only to count calls. A background hook can not refuse. A crashed or timed-out hook lets the command run in a project where ways are off.)_
S3. Section 14 of WAYS_SPEC.md has a WR stating that, from a shell started by the host, only the bare read-only `adapt ways` runs, while `adapt ways on`, `off`, `set`, `quiet` and any unknown word after `ways` are refused by the command and denied by the hook. It has a pass or fail test for each. The document names this as an addition to the closed list in SPEC.md 5.3. _(security: SPEC.md 5.3 lets only a closed list of commands run inside a host session and denies `adapt` with any other word. `adapt ways` must run there while `adapt ways on`, `off`, `set` and `quiet` must not. A guard that looks only at the first word either blocks the read-only page or lets the agent switch ways on.)_
S4. The exact words of `/adapt-plan` and `/adapt-spec` printed in section 9 of WAYS_SPEC.md tell the agent not to stage or commit the job file unless the person asks, and not to write secrets or credentials into it. Section 9 or 10 says plainly that the file is inside the project and can be committed by accident. _(data: The job file holds the person's wishes, constraints and decisions, and its default place `docs/jobs/` is inside the project. An agent that stages everything will commit it, and private words or secrets then reach a shared repository although the person never decided that.)_
S5. WAYS_SPEC.md lists every place where this feature stores data, whether it holds typed words, and how long it is kept. It states that `adapt forget` covers all of them that belong to Adapt, and that job files are not reached and must be deleted by the person. Section 14 has a WR with a marker-word test for `forget`. _(data: Changed table rows carry quotes of typed turns, and job files carry the person's words. SPEC.md 5.6 promises that `adapt forget` deletes typed words from every file that can hold them. A new store that is not named there would silently break that promise.)_
S6. WAYS_SPEC.md states the removal rule for each piece it adds: command files follow the rule for commands in SPEC.md 5.5 (never removed for cost, offered for removal once after 60 days of use without a call). The standing sentence follows the 30-day rule, with a statement of what counts as 'something to show' for it, or that nothing can and it leaves unless pinned. The matching WR tests both cases. _(maintenance: 'Unused text leaves after 30 days' reads as if it covers the way commands. SPEC.md 5.5 exempts commands and only offers them for removal after 60 days of use. A standing sentence about ways has no paired check, so 'something to show' may never occur and it would always vanish. Builders would have to guess for both.)_
S7. Section 10 of WAYS_SPEC.md states for the hint and for the recheck line at which hook event each appears, whether the agent is already working by then, and the exact steps to act on it (stop the turn or let it finish, what to type, whether the request must be typed again, and what happens to edits already made). _(user-impact: The hint is computed when the request is sent, so the agent may already be building in `direct` when the person reads that a plan or specification would fit. Without instructions the person pays for work they then stop, or ignores the hint because acting on it means typing the request again.)_
S8. The WP1 row or its text in section 15 of WAYS_SPEC.md gives a minimum number of guesses that are not 'unsure', below which the result is 'too little data'. It also requires reporting the share of 'unsure', the errors in each direction, and the error of always guessing the most common row, and WP3 is built only if the guess beats that last figure. _(user-impact: WP1 counts errors only among guesses that are not 'unsure'. A guesser that says 'unsure' for 27 of 30 jobs can pass on three guesses, and one that always says 'small' can pass if most jobs are small. The hint would then be built on a figure that shows nothing.)_
S9. Section 12 of WAYS_SPEC.md states the average price per run up to which all 24 runs fit under the 75 dollar cap (about 3.13 dollars) and up to which 6 complete pairs fit (6.25 dollars). It says that the test is not started, or is stopped after the first pair, when the expected price per run makes 6 complete pairs impossible. _(cost: The replay is estimated at 20 to 150 dollars with a cap of 75. All 24 runs fit only up to about 3.13 dollars a run, and even 6 complete pairs fit only up to 6.25. In the upper half of the estimate the owner can spend most of the cap and get a truncated test or 'not enough to say'.)_
S10. Section 12 of WAYS_SPEC.md states who answers the questions and gives the yes during a replay run, that these answers are fixed in writing before the first run, that knowing the outcome can favour the heavier way, and that the person's own time is a cost not included in the dollar price. _(user-impact: The ways `plan` and `spec` stop for questions and for the person's yes. In a replay of past jobs the person must answer again and already knows how the job ended, so their answers favour the way under test and cost their time. If nobody answers, the way tested is not the way specified.)_

### Explicitly out of scope

- Adapt does not refresh the evidence, prices, framework versions, licences or owner folder names in the ways table, and does not detect that they are out of date. They are a dated snapshot, `adapt ways` shows that date beside them, and renewing them is manual work for the owner. _(maintenance)_

## Red-team findings

Weaknesses found by an adversarial review of this spec before it is built. This section only adds to the spec; the locked PRD is unchanged.

### Additional acceptance criteria

R1. Section 12 of WAYS_SPEC.md names, for each fact it shows per job, whether it comes from host events Adapt saw itself or from the agent's hand-over. Anything known only from the hand-over is shown as "reported by the agent, not checked". Section 14 has a WR whose test uses a well-formed hand-over claiming a passing check that no recorded event supports, and passes only if the claim is not shown or counted as passed. _(high, self-reported-proof: Section 12 promises to show at no price "whether the step really happened", and section 11 counts "whether checks passed". The only named source is the hand-over block, whose `status` and `check` fields the agent writes. An agent that skipped the review or never ran the tests can write `done` and a passing result. Only a missing or malformed block is shown as "not checked", so a well-formed false one is displayed as fact.)_
R2. Section 8 of WAYS_SPEC.md states that a yes written in a job file never counts as the person's yes, and that a job file not created in the current conversation is named to the person and confirmed before any step uses it. The printed words of `/adapt-plan`, `/adapt-spec` and `/adapt-review` carry this wherever they read a job file. The document says plainly that this is an instruction to the agent and is not enforced by code. _(high, forged-or-foreign-job-file: The job file is the "file of truth" and each step takes its path as input. It lies in `docs/jobs/` inside the project, so a colleague's commit, a pulled branch or an earlier agent can supply one. The contract does not say how a step knows who wrote the file or whether the person approved it. A planted file with "approved" and extra constraints would be built from as truth. The planted-folder requirement covers framework folders only, not Adapt's own job files.)_
R3. Section 9 of WAYS_SPEC.md has a list that separates what code enforces from what is only asked of the agent. The yes before building, the limit of 3 questions, the single reviewer, "findings only" and "no second round" each appear in it on the correct side. No sentence elsewhere in the document calls an item on the "only asked" side guaranteed, prevented or impossible. _(high, unenforced-yes-inside-a-way: The ways `plan` and `spec` contain "the person's yes" before building, and `/adapt-review` promises "findings only" and one reviewer. All of this is only text in a skill file of at most 1,200 characters. No hook stops an edit before the yes or stops the reviewer from editing. A literal writer will present these as guarantees, so the owner will believe there is a gate where there is only a request the agent can ignore.)_
R4. Section 6 of WAYS_SPEC.md states beside the starting table that none of Adapt's own ways `direct`, `plan` and `spec` has been measured, that the size split measured the whole of Spec Kit, and that 2609.21190 found no help from a specification the model wrote for itself. The table or its note gives the number of tickets for every merge rate it cites, not only percentages. _(high, evidence-transferred-to-untested-way: The starting table supports `spec` with merge rates of the whole Spec Kit framework. Adapt's `spec` is a different thing: a short command and one file the agent writes itself. The spec's own evidence (2609.21190) says a self-written specification does not help. The 80 / 50% cell is 10 tickets, so 8 against 5, and 3-5 files is about 16 against 14 of 20. Percentages with "weak" beside them still read as support for Adapt's own way.)_
R5. Section 7 of WAYS_SPEC.md has a table of at least ten invented requests, each with exactly one resulting row or "unsure". It covers a kind word with no size sign, contradictory size signs, two kind words, one named file and nothing else (not "small" on that sign alone), a negated wish, and a wish found only in pasted or quoted text (which does not count as an explicit wish). Section 14 has a WR that uses these requests as test cases. _(high, undefined-guess-outcomes: The ordered guess does not give one result for ordinary input. "Fix the login bug" has a kind word and no size sign, yet a row needs both. "Fix the typo everywhere" has signs for both sizes. Section 7 says files named do not show that a job is small, but step 3 uses their number as a size sign. "Do not just fix it" or a pasted issue saying "no spec" hits the explicit-wish rule, which wins over everything. Builders will take the first match and the hint will be confidently wrong.)_
R6. Section 7 of WAYS_SPEC.md states, for each of `direct`, `plan` and `spec`, whether the recheck line can appear and at what point. It says that the job file is not counted, that several small jobs in one conversation can trigger the line falsely, and how a job that proves smaller than its way is noticed, or plainly that Adapt does not notice it and only the person can step down. A WR tests the job-file case and one case per way. _(medium, recheck-one-way-and-noisy: The recheck fires at 3 files or 100 lines but is never tied to the way in use. In a `plan` or `spec` job 3 files is expected, so the line is noise, and the job file itself can count as a changed file. Because a second job in one conversation is missed, three small fixes add up to "larger than guessed". In the other direction nothing fires: a heavy way on a job that ends at one file is never pointed out, although AC9 asks for correction once the true size shows.)_
R7. Section 8 or 10 of WAYS_SPEC.md gives the exact hint text when a framework is the owner, when two are found, and when the person chose Adapt as owner. No hint names an Adapt command that is not placed and accepted in that project. The document says that a found folder may be unused, how the person overrides the owner with one command, where that choice is stored, and that `adapt ways off` removes it. A WR tests an unused framework folder. _(medium, stale-owner-folder: Owner detection looks "only for the presence of known folders". An abandoned `openspec/` folder or one trial of Spec Kit makes that framework the owner, and Adapt's `plan` and `spec` commands are "not offered there". The hint still names the command for the row's way, so it can point to a command that is not installed or is refused. The spec does not say what the hint shows then, or where the person's choice of owner is kept and how it is undone.)_
R8. Section 9 of WAYS_SPEC.md prints the exact proposed words of the standing sentence and its token count. The words let the agent only propose a way in one line and wait for the person, and never start a plan, specification, review, sub-agent or loop by itself. The offer text says that the sentence is sent with every request in that project and that whether the agent obeys it is not enforced. _(high, unspecified-standing-sentence: Exact words are demanded for the three commands, the hint and the recheck line, but not for the form 5 standing sentence. It is the only piece of this feature that reaches the agent on every request. A builder will write the easy version, such as "for larger jobs, write a specification first". That is the automatic routing the architecture rejected: the agent picks the heavy way by itself, with no hint, no typed command and no yes for that job.)_
R9. For every figure marked *calculated* in section 12 of WAYS_SPEC.md, the document prints the inputs, the assumed spread or share of differing pairs, the threshold and the method, so that a reader can recompute it from the page alone. Recomputing from those inputs gives the printed figure within rounding. A figure that can not be reproduced this way is marked *guess* and not *calculated*. _(medium, uncheckable-calculated-figures: Section 12 must print "about 8% of cases", "1.4x to 1.7x" and "20 to 150 dollars" as calculated or guessed. The spec gives no method and no inputs, and the agents are told to commit no script. The agent will copy the numbers and label them *calculated*. The owner then decides on up to 75 dollars from figures nobody in the run recomputed, and the marks check passes because a mark is present.)_
R10. Every figure marked *measured* in sections 4 to 6 of WAYS_SPEC.md names its source and can be found, with the same value, model and unit, in this run's research report or `results/*.json`, or is shown as computed from values found there. Section 16 records this comparison, the number of figures compared, and each one that could not be found. Such a figure is marked "not confirmed" and not *measured*. _(high, figures-copied-without-source-check: Nearly every figure for sections 4 and 5 is already typed into the phase spec, with no source location for many of them (1.41x to 3.31x, 0.9x to 5.2x, 1.6x to 1.7x, 0.68x to 4.5x). The easiest build copies them and attaches the nearest paper number. The Part A checks ask only whether a mark is present, never whether the source says it. A transcription error or wrong attribution would pass every check and appear as *measured*.)_
R11. Section 16 of WAYS_SPEC.md records the change check by commit: it names the commit the build started from and states that every build commit after it changes only `docs/adapt-layer/WAYS_SPEC.md`. It lists untracked paths that existed before the build, such as `.osa/`, as present and untouched and not as a pass of "only WAYS_SPEC.md is new". Comparing the build commits confirms this, and `.osa/` is neither committed nor deleted. _(medium, impossible-diff-check: The Part A check passes when `git status` shows "only `WAYS_SPEC.md` is new", but `.osa/` and the run's `spec/` folder are already untracked before the build starts. The check can not pass honestly. A literal agent will delete or commit those paths to make it pass, or record a false pass. "Diff against the branch point" has the same flaw, since earlier commits on this branch already added other files.)_
R12. The WP1 text in section 15 of WAYS_SPEC.md states that the person gives the row for each past job before the guess is shown. Where the record allows it, WP1 also reports how often the guess and the person's label each disagree with the number of files the job really changed. The text says which of these comparisons decides the pass mark, and that jobs without a file count are reported separately. _(medium, anchored-truth-in-wp1: WP1 decides whether the hint is built by comparing the guess with "the size the person gives" for about 30 past jobs. If the screen shows the guess first, the person tends to agree and the error rate looks low. The label is also an opinion from memory, while the table defines its rows by number of files. A guess can therefore pass at 1 in 4 wrong while disagreeing with the files the jobs really changed.)_

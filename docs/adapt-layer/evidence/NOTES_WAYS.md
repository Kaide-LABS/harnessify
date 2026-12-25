# Notes: what the frameworks make an agent do

2026-12-25. Put together by Claude Opus 5.6 from the research of KStack run `b9149124-2475-4dd9-9c7a-bab0730d52fc` (its files in `runs/`, item `other-frameworks-steps-and-licences` and the two documentation items). Read from documentation and repositories, not tried. Versions: Spec Kit 1.5.1, Superpowers 7.1.0, OpenSpec 2.4.2, BMAD 7.3.0, KStack 0.5.0; GSD Core, gstack and Compound Engineering from their main branches.

**M** always, **D** by default, **O** if wanted, **-** none found, **?** not stated in the pages read. In brackets the framework's own name.

| | Asking | Specification | Plan | Test first | Several agents | Review, fresh context | Other model | Rounds | Loop |
|---|---|---|---|---|---|---|---|---|---|
| Spec Kit | O (clarify, up to 5) | M (spec.md) | M (plan, tasks) | O | - | - | - | O (analyze) | O (converge: against the specification, not tests) |
| Superpowers | D (brainstorming) | by size | D (writing-plans) | M | D (one per task) | D | - (only a stronger one) | up to 5 | per task |
| OpenSpec | O (explore) | M (proposal, delta specs) | M (design, tasks) | - | - | O, suggested | - | - | - |
| BMAD | O (Clarify) | by size (tickets) | by size | ? | O | by level | O | one mending | - |
| GSD Core | D (discuss) | D (CONTEXT) | D (with a checker) | O (`--tdd`) | D (waves) | D | O (gsd-review) | up to 3 | - |
| gstack | D (office-hours) | D (design doc) | D (autoplan) | ? | ? | ? | O | ? | O (build-check) |
| Compound Engineering | D (ce-brainstorm) | D | D (ce-plan) | ? | O | O | for building, not review | ? | - |
| KStack | up to 3, only for a broad request | M (locked PRD, specification) | M (phases) | ? | D (second architecture, implication), O (parallel build) | M (reviewer seat) | O | one reviewer turn a phase | - |
| Loopr | the forerunner of KStack by its NOTICE; no list of its own steps was found | | | | | | | | |
| Plain "Ralph" loop | before it, by hand | specs/ | fix_plan.md | ? | for searching | - | - | - | M, without end |
| Claude Code itself | the agent decides | - | O (`/plan`) | - | the agent decides | O (`/code-review`) | - | - | O (`/goal`) |

**What each owns** (files it writes): Spec Kit `.specify/`, `specs/`; Superpowers `docs/superpowers/`, `.superpowers/`; OpenSpec `openspec/`; BMAD `_bmad/`, `_bmad-output/`, rules in `AGENTS.md`; GSD `.planning/`; gstack `~/.gstack/`, hooks in the user's settings; Compound `docs/plans/`, `docs/solutions/`; KStack `runs/`, `.osa/`; Ralph `fix_plan.md`, `specs/`.

**How they choose by size.** BMAD: 100 lines or fewer goes straight to building, more than five files suggests the full way (its authors' figures, not measured). Superpowers: three sizes, judged by the model. KStack: a classifier, `light` only on positive evidence. GSD: the person calls `/gsd-fast` or `/gsd-quick`.

**The benchmark by size** (Uvik Software, page read here 2026-12-25; 50 tickets from real Python work, one model, five engineers, a blind reviewer; each specification was read and corrected by an engineer). Share accepted without a rewrite:

| Files touched | Tickets | Spec Kit | Kiro | BMAD | OpenSpec | None |
|---|---|---|---|---|---|---|
| 1 to 2 | 20 | 80 | 85 | 85 | 85 | 85 |
| 3 to 5 | 20 | 80 | 80 | 80 | 85 | 70 |
| 6 or more | 10 | 80 | 80 | 80 | 80 | 50 |

Bug fix with a failing test 80 to 90 against 90; new feature 80 to 90 against 60; refactoring 80 against 80; data work 80 to 90 against 60; writing tests 70 to 80 against 70. Cost for each accepted ticket $2.35 to $4.23 against $2.43. Its own noise band is 10 points. Self-published by a firm that sells such work; never repeated by others. The run's cross-check found the table by size, which the run's own report had missed.

**Licences.** MIT: Spec Kit, Superpowers, OpenSpec, BMAD (its names are trademarks), GSD Core, gstack, Compound Engineering. Apache-2.0: KStack, the `ralph-loop` plug-in. The plain Ralph article: no licence seen, idea only. MIT and Apache text may be copied and changed when the notice goes with it; names and logos not. Adapt copies nothing.

**Two frameworks at once.** No measurement of joined frameworks was found. Two skills for the same job: use of the intended one fell by 19.9 points (Claude Code, arXiv 2610.11647 [PART]); a sentence saying which comes first did not cure it in a made-up test (2610.25064 [PART]). Bridges exist between Spec Kit or OpenSpec and Superpowers; they too give each thing one owner. That is their authors' account.

**Opened again here**, because the run reads pages through a tool that summarises them: arXiv 2603.26233, 2609.21190, 2607.21656, 2610.10263, 2604.05278, 2609.20804, 2603.12123, 2607.06065. The numbers quoted from them in section 23.2 stand in their text. Corrected against the run: one look by the same session scored 27.1%, not 24.6% (2603.12123, present version). Added: the gain from a correct specification by size of job (2609.21190, its appendix table by files touched; run 0 against 6, and 2 for the self-written one).

**Tried here** (Claude Code 2.1.356): a command with `disable-model-invocation: true` runs when typed, takes the rest of the line as its request, and adds nothing measurable to other requests (6 tokens between two folders of different name). Older reports say that such commands could not be called.

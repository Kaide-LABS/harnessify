# Adapt layer: signal catalogue

Annex 1 of `docs/RECOMMENDER_DESIGN.md`. Design only; nothing here is built.

"Adapt" is a working name for the adapt layer. A **signal** is any fact, in any form, that could say something about a person, their work or the result of a change.

## How to read the tables

**Kind**

- **S** stated: the person said it, on purpose, to Adapt or to the host.
- **O** observed: plain code counted or read it. No model was involved.
- **I** inferred: a model or a rule guessed it from other signals.

**Evidence tags** (how sure I am that the source exists as described)

- `[doc]` read in Claude Code's own documentation on 2026-12-24 (`code.claude.com/docs/en/hooks`, `/memory`).
- `[kstack]` read in KStack's code or docs at commit `729d347`, mostly through `docs/adaptation-signals.md`.
- `[hfy]` read in this repository's code.
- `[mem]` from my own general knowledge. **Not checked.** Treat as a lead.
- `[?]` could not check from this session. `developers.openai.com`, `opencode.ai` and `kiro.dev` were blocked by this session's network settings.

**Rank.** Value against effort and risk, for the product as designed:

- **A** in the first build.
- **B** soon after: good value, modest work or risk.
- **C** later, and only with its own consent step.
- **D** not by default, or never. The reason is given.

**Stale after** is a guess in every row. It sets the default half-life of anything learned from the signal.

---

## 1. Identity and role

| Signal | Where it comes from, how collected | Kind | Reliable? | Sensitive? | Stale after | What it could change | Exists today? | Rank |
|---|---|---|---|---|---|---|---|---|
| Role in the person's own words ("data analyst who writes some Python") | Adapt's own short set-up questions | S | high | medium | 1 year | depth of explanations, which skills are offered, defaults | no; must be asked | A |
| Job title and job description | pasted by the person; later a profile import (LinkedIn export, HR page) `[mem]` | S | medium: titles are vague, descriptions are written by others | medium-high: employer text | 1 year | task-type priors, catalogue shortlist | no | B (pasted), D (scraped) |
| Fields the person works in (coding, teaching, writing) | set-up question; later seen in task types | S then O | high | low | 1 year | which catalogue families apply at all | no | A |
| Seniority or years of experience | set-up question only | S | medium (self-rating) | medium | 1 year | how much is explained, how much is automated | no | B |
| Spoken and written languages | set-up; language of prompts (plain code can detect script and language) | S, O | high | low. **Nationality or ethnicity must never be derived from it.** | years | language of explanations and proposals | prompts exist `[doc]` | A |
| Time zone and locale | operating system | O | high | low | months | timing of proposals | yes, on the device | B |
| Team, employer, organisation | git remote host and organisation name; managed settings present `[doc]` | O | medium | high (employer) | months | which sources are allowed at all; policy | yes | B, as a switch only |
| Accessibility needs | stated only | S | high | **high (health-related)** | years | output format, verbosity, colour, pacing | no | C, stated only, never inferred |
| Age, gender, health, ethnicity, religion, politics, union, sexuality, finances | none | none | none | special categories | none | nothing | no | **D: never collected, never inferred** |
| Account identity (who is at the keyboard) | operating-system user, host account, an explicit `adapt who` choice | O, S | medium: accounts are shared | medium | per session | which profile is loaded | partly | A |

## 2. Current work and its context

| Signal | Where it comes from, how collected | Kind | Reliable? | Sensitive? | Stale after | What it could change | Exists today? | Rank |
|---|---|---|---|---|---|---|---|---|
| Which project | working directory in every Claude Code hook input (`cwd`) `[doc]`; git root | O | high | medium (a path can name a client) | per session | which project scope of the profile applies | yes | A |
| Branch, uncommitted changes, recent commits | `git status`, `git log` | O | high | medium | hours | current-task claims; when not to interrupt | yes | A |
| Languages, frameworks, package manager | manifest files (`package.json`, `pyproject.toml`, `go.mod`), file extensions | O | high | low | weeks | skills and rules offered; test commands | yes | A |
| Files touched in a session | Claude Code `PostToolUse` input (tool name and input) `[doc]`; `FileChanged` hook `[doc]`; git diff | O | high | medium (paths) | days | path-scoped rules; "you keep editing X by hand" | yes | A (paths hashed or bucketed) |
| The task in the person's words | first prompt of a session (`UserPromptSubmit.prompt`) `[doc]`; session title `[doc]`; KStack locked requirements page `[kstack]` | S (stated to the host) | high | **high: free text** | hours | task type, shortlist | yes | A, after the local filter |
| Linked ticket or issue | branch name pattern, commit message, MCP server for a tracker `[mem]` | O | medium | high (other people's text) | days | context to load; deadline | partly | C |
| Deadlines and meetings | calendar API with OAuth (Google, Microsoft) `[mem]` | O | high | **high: third parties, private life** | hours | timing only: do not propose before a deadline | not without a connector | C, counts and times only, never titles |
| Phase of the project (new, growing, maintenance) | age of repository, commit rate, ratio of new files to edits | I (rule) | medium | low | months | process level, test strictness | derivable | B |
| What the person is reading (docs, web pages) | browser history, extension | O | low | **very high** | hours | nothing that justifies it | no | **D** |
| What the agent searched for | Harnessify stores every pack question in `.hfy/index.db`, table `packs(query, created, budget, nofound, weak)` `[hfy]`; KStack `research_item_done` events `[kstack]` | O | high | medium (query text) | days | recurring topics become skills or pinned context | yes | B |
| Education host: course, unit, assignment in hand | the web app's own database | O | high | medium; high for children | days | what help is offered | host-specific | C (later field) |

## 3. Language, tone and wishes in prompts

| Signal | Where it comes from, how collected | Kind | Reliable? | Sensitive? | Stale after | What it could change | Exists today? | Rank |
|---|---|---|---|---|---|---|---|---|
| Instructions the person repeats ("no comments", "use pnpm", "keep it short") | `UserPromptSubmit.prompt` `[doc]`; found first by exact and near-exact repeat in code, then by a cheap model | S (to the host), read by I | high when repeated in 3 or more sessions | high: free text | 90 days | **a standing rule**. The best first loop | yes | **A** |
| Corrections of the agent ("no, I meant", "undo that", "not like that") | prompt that follows an agent turn; cheap model labels it; `Interrupt` hook with `source: user` `[doc]` | O plus I | medium (labelling is a guess) | high | 90 days | rule, prompt template, model choice; also the proof number | yes | **A** |
| Prompt length and structure (one line, or a full brief with acceptance criteria) | character and line counts in code | O | high | low | 90 days | whether to offer a plan step, a template, clarifying questions | yes | A |
| Wanted answer style (short or long, code first, with or without explanation) | follow-ups such as "shorter", "explain"; output-style setting `[mem]` | I | medium | low | 90 days | answer-style rule | yes | A |
| Vocabulary and level of the words used | cheap model reading prompts | I | low-medium | medium: close to a judgement of ability | 180 days | depth of explanation | yes | B, only as "explain more or less about topic X" |
| How things are referred to (exact paths, or loose descriptions) | pattern match in code | O | high | low | 180 days | whether a code-search tool (Harnessify) is worth offering | yes | B |
| Stated constraints ("never push", "ask before deleting") | prompts; existing rules files | S | high | low | 1 year | permission rules, hooks | yes | A |
| Mood, frustration, stress | tone of prompts | I | **low** | **very high; inferring emotion at work or in education is restricted by the EU AI Act** `[mem]` | none | nothing | derivable | **D: not inferred.** Only the behaviour is counted (a re-ask, an interrupt) |
| Text the person pasted into a prompt | Claude Code can mark it with `<pasted_content>` lines in the hook's `prompt` field in some sessions `[doc]` | O | high as "pasted", low as "the person's view" | high: often someone else's words | hours | current-work context only | yes | A, tagged as third-party and never used as evidence about the person |

## 4. Tools, skills, models and apps relied on or ignored

| Signal | Where it comes from, how collected | Kind | Reliable? | Sensitive? | Stale after | What it could change | Exists today? | Rank |
|---|---|---|---|---|---|---|---|---|
| Tool calls by name, with success or failure | Claude Code `PostToolUse`, `PostToolUseFailure` `[doc]`; transcript `tool_use` blocks `[kstack]`; Codex `--json` stream `item.completed` `[kstack]` | O | high | low (names only) | 60 days | tool defaults, permission rules | yes | A |
| Shell commands run, by program name | `PreToolUse` input for the Bash tool `[doc]` | O | high | medium (arguments can hold secrets: keep the program name only) | 60 days | allow-list for read-only commands; test and lint commands in rules | yes | A |
| Permission prompts, and what was answered | `PermissionRequest` hook `[doc]`. `PermissionDenied` fires only for the automatic classifier, **not** when a person says no in the dialog `[doc]`, so a human "no" must be worked out from what follows | O | medium | low | 60 days | allow-list proposals; permission mode | yes | A |
| Skills and commands used, and installed but never used | skill and plugin folders `[doc]`; `UserPromptExpansion` and `PreSkillShellCommand` hooks `[doc]`; transcript | O | high | low | 90 days | offer, remove or rewrite a skill | yes | A |
| Model and effort in use, and switches in a session | hook fields `model`, `effort` `[doc]`; `PostModelSwitch` with `from_model`, `to_model` `[doc]`; KStack `seats_resolved` with `auto: true/false` `[kstack]` | O | high | low | 60 days | default model and effort per kind of task | yes | A (record), B (change) |
| MCP servers configured, and which are called | `.mcp.json`, `~/.claude.json` `[kstack, from docs]`; tool names in transcripts | O | high | medium (server names show which services are used) | 90 days | remove dead servers (they cost context); suggest missing ones | yes | B |
| Rules files that actually load | `InstructionsLoaded` hook, with the file and the reason `[doc]` | O | high | low | per session | detect rules that never load, or are too long | yes | A |
| Host settings chosen on purpose against defaults | settings files `[doc]`; KStack `feature_state.source` (config or default) `[kstack]`; `ConfigChange` hook `[doc]` | O | high | low | 180 days | do not undo a deliberate choice; learn preferences | yes | A |
| Other AI tools installed | presence of `~/.codex`, `~/.kiro`, the OpenCode data folder `[kstack]` | O | high | low | months | which host adapters to offer | yes | B |
| Editor, terminal, shell, operating system | environment variables, process tree | O | high | low | months | key bindings, formats, install commands | yes | B |
| Apps used outside the host (chat, mail, documents) | operating-system activity APIs | O | medium | **very high** | none | nothing that justifies it | no | **D** |

## 5. Types of task, and how they change

| Signal | Where it comes from, how collected | Kind | Reliable? | Sensitive? | Stale after | What it could change | Exists today? | Rank |
|---|---|---|---|---|---|---|---|---|
| Type of each task (fix, build, refactor, explain, review, write, analyse data, plan) | cheap model on the first prompt of a session, with a fixed list of types; a keyword rule as a cross-check | I | medium | low once reduced to a label | 30 days | shortlist; per-type defaults (model, plan step, test scope) | derivable | A |
| Mix of types over time, and shifts ("more review than last month") | counts over the labels above | O over I | medium | low | 30 days | re-rank the catalogue; retire rules that no longer fit | derivable | B |
| Size of task (turns, files, minutes) | session counts | O | high | low | 30 days | process level (KStack light or full), plan step | yes `[doc]` `[kstack]` | A |
| Risk of task | KStack `process_level_decided` with its signal ids, and any override by the person `[kstack]` | O | high | low | per task | review strictness | yes in KStack | B |
| Domain inside the field (web front end, data pipeline, infrastructure) | manifest files, paths | O | medium | low | 90 days | skills and documentation targets | derivable | B |

## 6. Outcomes

| Signal | Where it comes from, how collected | Kind | Reliable? | Sensitive? | Stale after | What it could change | Exists today? | Rank |
|---|---|---|---|---|---|---|---|---|
| The person stopped the agent mid-turn | `Interrupt` hook, `source: user` (needs Claude Code v2.1.335 or later) `[doc]` | O | high | low | used at once | proof number; trigger | yes | **A** |
| An agent edit was kept, changed by hand, or reverted | git: diff of the agent's edit against the next commit; `git revert`; file restored. Checkpoint or rewind events in the host `[?]` | O | medium-high | low | used at once | proof guardrail; evidence for or against a change | derivable from git | **A** |
| Tests passed after the work | KStack runs the suite itself on a known commit and records the result, new against old failures, flakiness `[kstack]`. In Claude Code only what the agent ran is visible (Bash tool result) | O | high in KStack, medium elsewhere | low | used at once | test-scope setting; guardrail | yes | A (KStack), B (others) |
| Session abandoned (ended with no commit and no closing step) | `SessionEnd` reason `[doc]` plus git state | I (rule) | low-medium: people stop for lunch | low | used at once | weak evidence; never used alone | derivable | B |
| The same request asked again | near-duplicate prompts in one session or the next, by code | O | medium | medium | used at once | proof number; trigger for a rule or a different model | derivable | A |
| Commit survives 7 days without revert or heavy rewrite | git, checked later | O | medium-high | low | n/a | **the outcome guardrail** | derivable | A |
| Pull request merged, and review comments on it | GitHub or GitLab API | O | high | **high: other people's words** | n/a | outcome measure; conventions | needs a connector | C, counts only |
| CI result | CI API or commit status | O | high | low | n/a | outcome guardrail | needs a connector | B |
| KStack: assumptions accepted or corrected at the approval step | `assumption_accepted`, `assumption_corrected` events `[kstack]`. Runs with `--yes` are not human decisions and must be left out | O | high | high (the person's words) | 90 days | standing constraint in KStack plans | yes | **A for the KStack host** |
| KStack: final check met or unmet; fix turns; pre-mortem counts | `application_check`, turn ledger, `premortem_check` `[kstack]` | O | medium-high | low | n/a | guardrails for any KStack change | yes | B |
| Cost and time per task | tokens: `message.usage` in the Claude Code transcript, Codex `turn.completed.usage` `[kstack]`; KStack token figures are estimates (characters / 4) `[kstack]` | O | medium | low | n/a | model and effort routing; guardrail | yes | A |
| The person's own verdict | one question a week, or a thumb on a session | S | high but rare | low | n/a | calibrates everything else | must be asked | A |
| Education host: mark, rubric feedback, completion | the app's database | O | high | high; children's data rules may apply | n/a | outcome measure in that field | host-specific | C |

## 7. Rhythm and sequence

| Signal | Where it comes from, how collected | Kind | Reliable? | Sensitive? | Stale after | What it could change | Exists today? | Rank |
|---|---|---|---|---|---|---|---|---|
| When sessions start and end, and how long they are | `SessionStart`, `SessionEnd` `[doc]` | O | high | medium: working hours are a monitoring matter in employment | 60 days | **timing of proposals only** | yes | A, kept local, never exported |
| Natural pauses (session start, after a commit, after `/clear`) | `SessionStart` matcher (`startup`, `clear`, `resume`) `[doc]`; git hook | O | high | low | per session | when a proposal may be shown | yes | A |
| Habitual sequences (always asks for a plan first; always runs tests after an edit; always the same three opening commands) | n-gram counts over tool and prompt-type sequences, by code | O | medium | low | 60 days | a command, a hook or a template that does the sequence | derivable | B |
| Context pressure (compactions per session) | `PreCompact`, `PostCompact` `[doc]` | O | high | low | 30 days | offer code search (Harnessify), shorter rules, sub-agents | yes | B |
| Parallel sessions and switching | several live session ids | O | medium | low | 30 days | worktree set-up, notifications | derivable | C |
| Gaps between prompts (thinking, or away) | timestamps | O | low as a signal of anything | medium | none | nothing reliable | yes | D for inference; used only to split sessions |

## 8. Skill level, and where the person gets stuck

**Caution for the whole family.** A general score of a person's ability is a sensitive judgement, and in employment or education it can become a regulated one. Adapt stores only topic-level observations ("asked what a rebase is, four times"). It never stores a grade and never shows this family to anyone but the person.

| Signal | Where it comes from, how collected | Kind | Reliable? | Sensitive? | Stale after | What it could change | Exists today? | Rank |
|---|---|---|---|---|---|---|---|---|
| Topics the person asks to have explained | cheap model labels "explain" prompts with a topic | I | medium | medium-high | 90 days | more explanation on that topic; a skill or a reference | derivable | B |
| The same error class again and again | `PostToolUseFailure` grouped by tool and error pattern `[doc]`; test names in KStack `failed_tests` `[kstack]` | O | medium-high | low | 60 days | a rule ("in this repo, run X before Y"), a hook, a fix to the set-up | yes | **A** |
| Loops: the agent tries the same thing three times | repeated tool inputs in one session | O | high | low | used at once | model or effort change; a rule; proof number | yes | A |
| Steps that always take long | timestamps per step; KStack stage wall times `[kstack]` | O | medium | low | 60 days | where to automate | yes | B |
| Things done by hand that the host can do | manual edits after agent edits (git), commands typed outside the host | O | low-medium | medium | 60 days | teach or automate | partly | C |
| Self-rated confidence per area | set-up question, editable any time | S | medium | medium | 1 year | depth of explanation | no | B |

## 9. The state of the project itself

| Signal | Where it comes from, how collected | Kind | Reliable? | Sensitive? | Stale after | What it could change | Exists today? | Rank |
|---|---|---|---|---|---|---|---|---|
| Tests exist, and how to run them | manifest scripts; KStack pins the test command from config and repo files, never from model text `[kstack]` | O | high | low | weeks | test rules, test scope | yes | A |
| Lint, format and type-check set-up | config files | O | high | low | weeks | rules ("run the formatter"), hooks | yes | A |
| Rules files present, their size and age (`CLAUDE.md`, `AGENTS.md`, `.claude/rules/`, `.kiro/steering/`) | file system. Claude Code reads `AGENTS.md` when no `CLAUDE.md` is present `[doc]`; Kiro loads steering files and `AGENTS.md` `[kstack]`; Codex loads its global `AGENTS.md` `[kstack]` | O | high | low | weeks | propose, shorten or split rules; where Adapt may write | yes | A |
| Size and shape of the repository | file counts; Harnessify index tables `files`, `chunks`, `symbols` `[hfy]` | O | high | low | weeks | whether code search pays; process level | yes | B |
| Conventions already in the code (naming, commit style) | git log subjects; linters | O | medium | low (but commit text may be other people's) | months | rules that match the house style | yes | B |
| How many people work on it | count of distinct git authors. **A count only, never names** | O | high | medium | months | personal against shared rules; whether Adapt may write shared files at all | yes | A |
| Dependency age and known problems | lock files, audit tools | O | high | low | weeks | maintenance proposals | yes | C (drifts into a different product) |
| Education host: syllabus, rubric | the app | O | high | low | a term | what "done well" means there | host-specific | C |

## 10. What is absent

Absence is computed, never collected: a rule runs over the events and the host's capability list and reports what never happened. It is the cheapest family and one of the most useful. Its weakness is that "never used" can mean "does not know it exists" or "does not want it".

| Signal | How it is computed | Kind | Reliable? | Sensitive? | Stale after | What it could change | Rank |
|---|---|---|---|---|---|---|---|
| A host feature never used in N sessions (plan mode, a sub-agent, a skill that is installed) | capability list of the host minus what the events show | O | high as a fact, low as a wish | low | 30 days | **one** offer to try it, then silence if declined | A |
| No rules file at all | file check | O | high | low | weeks | first rule proposals have somewhere to go | A |
| Tests never run in a session that changed code | no test command among the Bash calls | O | medium | low | 30 days | rule or hook | B |
| No acceptance criteria ever stated | prompt structure counts | O | medium | low | 60 days | a prompt template; KStack intake questions | B |
| A stated role with none of its expected tasks (a "reviewer" who never reviews here) | profile against task mix | I | low | low | 60 days | ask; do not assume | C |
| A change was applied and nothing changed | trial result | O | high | low | n/a | remove the change | A |
| No signal at all from a source that used to produce some | event counts by source | O | high | low | days | health warning: a hook is broken, or the person has moved to another tool | A |

## 11. What the person says outright

| Signal | Where it comes from | Kind | Reliable? | Sensitive? | Stale after | What it could change | Rank |
|---|---|---|---|---|---|---|---|
| Set-up answers (five questions at most) | Adapt | S | high | medium | 1 year | everything, as the top layer of the profile | A |
| "Remember that ..." or "from now on ..." said to the host | prompt pattern, by code | S | high | medium | 1 year | a rule, straight away, with one confirmation | A |
| Edits to the profile ("this is wrong", "this only applies to project X") | Adapt's profile page or command | S | highest | medium | until changed | removes or narrows a claim, and everything that depends on it | A |
| The answer to a proposal (yes, edited, no, never, later), with an optional reason | Adapt | S | high | low | 90 days for "no", none for "never" | ranking, cooling-off, category mute | A |
| A request to Adapt ("make it stop asking me about X", "I want faster answers") | Adapt command or a prompt to the host | S | high | low | 180 days | a targeted search of the catalogue | B |
| The host's own memory of the person | Claude Code auto memory: `~/.claude/projects/<project>/memory/MEMORY.md` with typed notes (`user`, `feedback`, `project`, `reference`) `[doc]` | I (the host's model wrote it) | medium | high | unknown | seed for the profile. **Treated as inferred, not stated**, because a model wrote it | B, read-only, with consent |
| Goals ("I want to learn Rust", "I want fewer review comments") | set-up or later | S | high | low | 180 days | what counts as benefit for this person | B |

## 12. How the person reacts to Adapt itself

These are the recommender's own outcome signals. They carry a trap: they are produced under Adapt's influence, so they must not be read as fresh evidence about the person's tastes (design document, section 3).

| Signal | Kind | What it changes | Rank |
|---|---|---|---|
| Proposal shown, and what happened (accepted, edited, declined, ignored, undone later) | O | ranking, cooling-off | A |
| Time from apply to undo | O | a fast undo is a strong "no" | A |
| Result of an on/off trial for a change | O | keep or remove | A |
| Profile page opened, claims corrected | O | which inferences are bad; interpreter quality | A |
| Adapt switched off, or a source switched off | O | the strongest negative signal there is; ask why, once | A |

## 13. Cost, limits and resources

| Signal | Where it comes from | Kind | Reliable? | Sensitive? | Stale after | What it could change | Rank |
|---|---|---|---|---|---|---|---|
| Tokens and cost per session | transcript `usage` `[kstack]`; `~/.claude/stats-cache.json` (layout not checked) `[?]`; OpenTelemetry export, which the hooks page says exists but I did not read `[?]` | O | medium-high | low | n/a | model and effort routing; guardrail | A |
| Rate-limit and quota hits | KStack `failure_kind: rate_limit` `[kstack]`; `StopFailure` hook `[doc, name only]` | O | high | low | 30 days | cheaper model for routine steps; time of day | B |
| Plan or subscription tier | stated, or seen in model availability | S, O | medium | medium (financial hint) | months | what can be proposed at all | B, stated only |
| Size of the context window in use | hook field `context_window` `[doc]` | O | high | low | per session | how much Adapt may inject | A |
| Tolerance for waiting | interrupts on long turns; stated | I | low | low | 60 days | effort level | C |

## 14. People and organisations around the person

High value in theory, and the family with the most text written by other people. Everything here is rank C or D.

| Signal | Where it comes from | Kind | Sensitive? | What it could change | Rank |
|---|---|---|---|---|---|
| Review comments the person receives again and again | code-host API | O | high: third-party words | a rule ("reviewers here ask for X") | C: store the topic label and a count, not the text or the name |
| Team conventions written down | shared rules files, contribution guides | O | low | align personal rules with them | B (they are project state) |
| Organisation policy | managed settings. Claude Code has `allowManagedHooksOnly`, which blocks user, project and plugin hooks `[doc]` | O | low | **whether Adapt may run at all** | A, as a gate |
| Messages from colleagues (chat, mail) | connectors | O | very high | nothing that justifies it | **D** |
| What teammates' profiles say | other Adapt users | none | very high | nothing | **D: no profile is ever shared between people** |

## 15. Other fields (to test that the core is not built around coding)

| Signal | Field | Where it comes from | Kind | Sensitive? | What it could change | Rank |
|---|---|---|---|---|---|---|
| Reading level the person chooses | education | setting in the app | S | medium | length and wording of explanations | C |
| Which hints are opened before answering | education | app events | O | medium; children's rules | hint style, pacing | C |
| Errors by concept | education | marked answers | O | high: a record of ability | what is practised next | C, with the cautions of family 8 |
| House style of earlier documents | writing | documents the person selects | O | medium | style rules | C |
| Edits made to AI drafts | writing | diff of draft against final | O | medium | style rules. The same loop as "repeated corrections" in coding | C |
| Queries rerun with small changes | data analysis | notebook or query history | O | medium | saved templates | C |

The same shapes recur in every field: something stated, a correction, an outcome, an absence. That is the reason to believe one format can hold them all (Annex 2).

---

## Ranking, in one list

By value against effort and risk, for one person, with coding as the first field.

1. **Repeated instructions and corrections in prompts** (family 3). The person wrote them, they repeat, and the change they justify, a rule, is the safest one.
2. **Outcome events from plain code**: interrupt, re-ask, edit reverted, repeated tool failure (families 6 and 8). Cheap, reliable, and needed for the proof anyway.
3. **What the person states outright**, and their answers to proposals (families 11 and 12). Rare but the most trustworthy.
4. **Project state** (family 9). Free, deterministic, not about the person at all, and so nearly risk-free.
5. **Tool, skill, model and permission use**, and what is absent (families 4 and 10).
6. **Task type and size** (family 5). Needs the cheap model; useful mainly to scope the others.
7. **Stated identity and role** (family 1). The owner's examples put this high. I put it lower: a job title predicts less about what will help than three weeks of behaviour does. It earns its place on day one, when there is no behaviour yet, and for a person in a field where behaviour is thin.
8. **Rhythm** (family 7), for timing only.
9. **Cost and limits** (family 13), as guardrails more than as signals.
10. **Other people's words and outside apps** (families 2 in part, 14). High risk; needs connectors; only after the proof.

Never, whatever the value: special categories, mood, reading of other apps, shared profiles.

## What each host really exposes

| Host | Live events | Stored history | Where Adapt could write a change | How sure |
|---|---|---|---|---|
| **Claude Code** | Hooks, with JSON on stdin: `SessionStart`, `UserPromptSubmit` (with the prompt text), `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PermissionRequest`, `Interrupt`, `InstructionsLoaded`, `ConfigChange`, `PostModelSwitch`, `PreCompact`, `Stop`, `SessionEnd` and others. Common fields: `session_id`, `prompt_id`, `transcript_path`, `cwd`, `permission_mode`, `effort`, `model`. Command hooks can run in the background (`async: true`). A `SessionStart` hook can add text to the session (`additionalContext`, at most 10,000 characters). | Transcripts as JSONL under `~/.claude/projects/<project>/<session>.jsonl`, plain text, deleted after `cleanupPeriodDays` (30 by default). `history.jsonl`. Auto memory files. | Settings files, `CLAUDE.md`, `.claude/rules/*.md` (may be scoped to paths), skills, sub-agents, hooks, MCP config; or text added at session start by a hook. | `[doc]` for hooks and memory, read 2026-12-24. Transcript shape `[kstack]`. `history.jsonl` field names `[?]`. |
| **KStack** | None that a second program can subscribe to. `run_finished` is declared and never emitted; payloads are untyped; there is no sequence number (whole-repo review, E-5 and section 6.3). | `events.jsonl`, `measurements.json`, turn ledger, suite runs, `process-level.json`, global memory database. The raw chat log is write-only by design and must stay unread. | `harnessify.config.json` keys; text KStack puts into its own prompts. Rules in the person's `~/.claude` do **not** reach KStack build turns, because KStack shuts them out on purpose. | `[kstack]`. Caveats from the review: `parallel_parts` is always recorded as false; token figures are estimates; a resumed finished run writes memory twice. No real run folder was available to read. |
| **Harnessify** | None. | `.hfy/index.db`: every pack question with its budget, whether it was flagged weak or not found, and the evidence served. | Budget and patience per project. Very little else to adapt. | `[hfy]`. Retrieval pass marks are not met yet (`docs/results/PHASE1A_QUALITY.md`). |
| **Codex CLI** | A `--json` stream with `turn.completed` (usage) and `item.completed` items. Hooks: `[?]`. | Session files under `~/.codex/sessions/YYYY/MM/DD/*.jsonl`; line format `[?]`. | `~/.codex/config.toml`; `AGENTS.md`. | Paths and stream `[kstack]`; the rest `[?]`. |
| **OpenCode** | A plugin system with event hooks, I believe `[mem]`. | SQLite `opencode.db` in its data folder; table layout `[?]`. | `opencode.json`, `AGENTS.md` `[mem]`. | Paths `[kstack]`; the rest `[?]`. |
| **Kiro** | Headless `stream-json` output with a `runFinished` event. Agent hooks, I believe `[mem]`. | Session store: place and format unknown. | `.kiro/steering/*.md`, `AGENTS.md`. Kiro's pricing page is reported to forbid third-party automation harnesses (KStack README); check the terms before touching it. | `[kstack]` and `[?]`. |
| **An IDE (VS Code family)** | Extension API: open files, diagnostics, terminal, tasks, git `[mem]`. Another extension's chat is not readable `[mem]`. | Workspace state. | Settings, tasks, snippets. | `[mem]` only. |
| **git** | Client hooks (`post-commit`, `post-checkout`). | The whole history and the reflog. | Nothing (Adapt should not write here). | Certain. |
| **A calendar** | Push notifications or polling, with OAuth `[mem]`. | Events. | Nothing. | `[mem]`. |
| **A web app (a later host)** | Whatever its own server logs. First-party, so the app decides. | Its database. | Its own settings and prompts. | By construction. |

**What this means for the first build.** Only Claude Code offers, today and with documentation I could read, both a live feed of what the person does and a clean way to switch a change on and off per session. KStack has the best outcome signals but too few runs for one person (its own inventory estimates about ten comparable runs a quarter). Harnessify has almost nothing to adapt. The design document draws the consequence.

## Could not check

- Codex, OpenCode and Kiro documentation (blocked hosts). Every claim about their hooks, session formats and settings beyond what KStack's code shows.
- Claude Code: the fields of `history.jsonl` and `stats-cache.json`; the OpenTelemetry export; whether a checkpoint or rewind produces an event; the exact input of `PermissionRequest` after the person answers.
- Whether a Claude subscription may be used by a background job that calls a cheap model through the host. This matters for running cost and must be read in the provider's terms.
- Any real `.osa/` run folder, any real transcript. All formats here come from code, schemas and documentation, not from sample files.
- Everything marked `[mem]`.

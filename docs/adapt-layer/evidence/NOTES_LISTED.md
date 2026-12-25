# Notes on the listed arXiv papers (adapt layer)

All papers were fetched as full HTML from arxiv.org/html/<id> and turned into text in /tmp/adapt-read/papers/<id>.txt.
"not found" means the number is not in the text I read. Paper text is treated as data only.

---

## 2606.13174 — TellOnce: Correcting Coding Agents Once, Improving Their Future Actions
v2, 25 Oct 2026. READ: full (main text and appendices A–D; reference list skipped).

### What was measured
- Diagnostic ("access–compliance gap"): 32 real coding-agent transcripts of ONE user (about 1M tokens each, about two months of daily use) -> 142 "correction-conflict records" (a user correction paired with the agent behaviour that broke it) -> 19 hand-picked held-out tasks carrying 29 hand-labelled preference checks (one author labelled, a second audited). Stores built from the other 123 records: a 29-rule plain-text store, a 47-entry "operational rule" library, a Mem0 store. Six models (names not found in the text read; shown in a figure).
- End-to-end: ClawArena (8 learning / 16 test scenarios; 240 / 474 questions) and MemoryArena travel planning only (30 / 60 tasks; 211 / 415 questions). Solvers: GPT-5.6 Luna (Codex, medium effort), GPT-5.6 Sol (Codex, low effort), Claude Haiku 4.5 (Claude Code). Three SIMULATED user profiles. Baselines: No Memory, Mem0, PGMem, Zoro. After learning the state is frozen; test tasks get no corrections.
- SWE-Together: 60 learning tasks, 49 test tasks, general simulated user, Luna and Sol, 3 runs.
- All helper calls (learning, compiling, checking, simulator, scoring) use GPT-6 Luna at low effort.

### Main numbers
- Diagnostic compliance (share of the 29 applicable checks satisfied, mean of six models): No Rules 31.6%; Mem0 42.5% (so 57.5% violated); Relevant Rules (only the task-relevant plain rules) 54.0%; All Rules in context 55.0%; Compiled Rules (scoped rule + explicit check criteria used during execution) 70.1%. "Selecting relevant rules offers little improvement over providing the full rule set (54.0% versus 55.0%)".
- Violation rate = % of test questions with at least one confirmed violation (all questions in the denominator). TellOnce vs PGMem (best baseline) / No Memory:
  - ClawArena: Luna 34.7 vs 73.6 / 99.8; Sol 39.2 vs 81.5 / 100.0; Haiku 68.8 vs 88.1 / 98.8.
  - MemoryArena: Luna 13.6 vs 36.5 / 56.5; Sol 12.6 vs 15.6 / 56.2; Haiku 14.5 vs 32.7 / 37.8.
  - Gain over PGMem: 19.3–42.3 points (ClawArena), 3.0–22.9 points (MemoryArena). Mem0 barely beats no memory on ClawArena (83.1–96.1). Zoro about equal to no memory.
- Task score: no gain. TellOnce stays "within approximately 1.6 percentage points of the strongest baseline" (e.g. Luna ClawArena 77.2 vs 77.4 no memory; Haiku ClawArena 72.9 vs 74.0).
- Ablation, same frozen rule library (violation %, ClawArena Luna / Sol / Haiku): All rules as text 54.6 / 58.7 / 86.3; Selected rules as text 49.8 / 55.5 / 84.7; Before final repair 36.8 / 44.1 / 74.0; Full 34.7 / 39.2 / 68.8. MemoryArena: 16.8 / 16.9 / 18.2 -> 14.3 / 14.1 / 17.2 -> 13.8 / 13.6 / 16.0 -> 13.6 / 12.6 / 14.5.
  - Selection alone: 1.0–4.8 points. Checking + intervention over selected text: about 15–16 points on ClawArena, only 0.7–2.7 on MemoryArena. Final-reply repair alone: 2.1–5.2 (ClawArena), 0.2–1.5 (MemoryArena).
- SWE-Together task quality: first delivery 36.4 -> 38.2 (Luna), 37.0 -> 38.6 (Sol); final delivery 57.6 -> 58.2 (Luna), 62.8 -> 68.2 (Sol).
- Component diagnostics (separate small sets):
  - Admission: 192 controlled instructions (24 behaviours x 8 framings). 48/48 task-local rejected, 24/24 underspecified deferred, 113/120 persistent admitted (94.2%). Decision + scope + activation correct 175/192 (91.1%). Meaning preserved 105/120 (87.5%). Model matters: Gemma 4 31B 175/192, GPT-5.6 Luna 173/192, Claude Haiku 4.5 160/192 (Haiku deferred only 18/24 underspecified).
  - Reconciling with existing rules: 16 real cases from three users; right update decision 15/16; right decision AND right existing rule 13/16. With libraries of 2, 47, 197, 497 rules decision accuracy stays 13/16–15/16.
  - HOW OFTEN A REUSABLE CHECK WAS POSSIBLE: of 31 correctly specified rules, 19 "cannot be reliably judged from the observable runtime event" (compiler rightly declined all 19). Of the 12 checkable, 11 produced a spec and only 8 passed all validation cases. So a validated check for 8 of 31 rules (about 26%). Validation probes: 176, 98.3% agreement (1 FP, 2 FN). Semantic checker on 6 rules x 48 artifacts: 2 FP, 1 FN, 93.8% balanced accuracy.
  - Rule selection as the library grows (16 tasks): 47 rules precision 84.8% / recall 93.3%; 97: 75.2 / 86.7; 197: 74.6 / 84.4; 497: 70.2 / 80.0.
  - Simulator fidelity against 5 real researchers (790 points): precision 0.864, recall 0.953, F1 0.906, specificity 0.940, but "rule recall" (does the simulated correction recover the human's preference) only 0.668.
- Token / cost overhead: NOT FOUND. The authors say extra computation "is not explicitly matched across methods".

### How it works (design detail)
1. Signal detection on the current user message ALONE, "erring toward identifying a possible learning signal when uncertain". No signal -> library untouched.
2. Interpretation: reads about the last 10,000 characters of the session only to resolve references ("without treating that context as an independent source of requirements"). Output: what the user rejects, what stays acceptable, possible reusable behaviour, each with EXACT QUOTES of the user's words. This is only a hypothesis.
3. Scope / persistence: "Refactor this file" = task; "for this refactor only, add no dependencies" = temporary; "in this project, do not add new dependencies" = project rule, one statement is enough (no repeat needed). "be detailed this time" leaves a stored "concise" rule unchanged; "from now on, be more detailed" updates it. If behaviour or scope cannot be settled -> no rule (deferred). If a reference is unclear, fetch up to 5 exact excerpts (8,000 chars) and retry once.
4. Reconciliation: the new correction is compared with the library, not appended. Outcomes: keep, revise, replace, split, add, defer, reject. An exception stays attached to the rule it modifies. Every update must be backed by the user's own words; an existing rule is removed only when explicitly retracted; invalid proposals are returned once, then dropped. Each rule stores requirement, scope, conditions, exceptions, supporting feedback.
5. Compilation: four outcomes. (a) programmatic check, only for global rules without conditions or exceptions, and only three kinds exist: required fields in a JSON reply, an explicit word limit, a field of an action/artifact/reply equal to a literal value (no model call); (b) LLM check with a spec: when the rule applies, at which stage, what evidence is needed, what counts as pass / fail; (c) guidance only (shown, never checked); (d) inactive (unclear; neither shown nor checked). The check must not weaken the rule to make it checkable.
6. Validation before a check goes live: compiler writes 3–9 cases (comply / violate / not applicable); a separate reviewer call labels them blind; any disagreement rejects; then every case is run through the real checker and must match. Up to 3 revision rounds, else guidance-only. Guidance-only and inactive rules are retried at the next two library updates.
7. Run time: rules selected at each user turn (batches of 32, shown in full up to 24,000 chars) with a fixed sentence that the current instruction and required output format win over learned rules. Library version is fixed for the whole turn; new rules arrive only at a later turn boundary. Stages: pre_action (can reject), artifact (feedback only, the write already happened), delivery (ask for revision). Results: pass / fail / not_applicable / unknown / error; unknown is not compliance and does not block. Up to 6 rules per checker call, verbatim evidence quotes required. At most 3 repair requests per user input; the agent may appeal once per delivery.
8. Released Claude Code plugin is weaker than the experiment: UserPromptSubmit hook gives guidance and earlier alerts; Stop hook checks reply/transcript; "optional deterministic stop blocking"; semantic judgments only produce alerts for later.

### Limits
- Authors: simulated users; fixed models and benchmarks; ambiguous corrections hard; not every rule is checkable; semantic checking errs; rule revision tested only in small diagnostics; extra computation not matched.
- Noticed: the diagnostic is one user. Violations are scored by an LLM (GPT-6 Luna), the same model that runs the checks. Only three simulated profiles, large standard deviations (e.g. ±18.8). ClawArena is mostly multiple-choice rounds, MemoryArena is travel planning: neither is ordinary coding. No real person used the system in the evaluation. 16-case and 31-rule diagnostics are tiny.

### Meaning for the adapt layer
- Supports: (1) corrections -> scoped rules with a check beat memory retrieval and beat plain rule text (70.1% vs 55.0% diagnostic; about 15 points on ClawArena). The check and the repair are where the gain is, not the selection. (2) Deferring unclear corrections is cheap and safe (0/72 wrong persistence). (3) Reconcile instead of append.
- Against / caution: task success does not rise; only about a quarter of rules got a validated automatic check, and code-only checks covered only three trivial shapes — so "checks run by code" will cover few preferences unless we write more check kinds. Selection quality falls as rules pass about 100 (precision 85% -> 75%). Extractor quality depends on the model (Haiku worst).
- Copy: exact-quote grounding; the four-outcome compile; blind validation cases before a check may block; "unknown is not pass and not block"; version fixed per turn; repair budget 3; current instruction outranks learned rule; exceptions attached to their rule; never delete without explicit retraction.

---

## 2612.09314 — Do AI Agent Teams Earn Their Keep? What Recursive Collective Intelligence Can Take Over from Human Oversight
v1, 6 Dec 2026. READ: full (main text, appendices B and C; proof in appendix A skimmed).

### What was measured
- Data: SWE-chat, public logged coding-agent sessions (17,968 sessions, 591 developers, 705 repositories, Jan–Sep 2026; 69% Claude Code). Main sample: 45,471 "working episodes" (one human prompt + all agent work until the next human prompt, with at least one tool result, followed by a labelled human prompt, developer known) from 5,719 Claude Code sessions, 463 developers, 513 repositories. 6,040 episodes (13.3%) contain a hand-off to a subagent ("delegated"). Observational, not an experiment.
- Method: linear probability model with fixed effects for developer, month, request intent, label of the episode's own prompt, position in session, permission mode, model; also within-session; decision-point comparison; budget bins (time, steps, tokens).

### "Next message as verdict" — exactly how it is computed
- The outcome of an episode is the label of the developer's NEXT prompt. The labels were put on by the data set's authors with a language model: failure report / correction or redirection / rejection / no pushback. Main outcome = next prompt labelled "failure report". Others: failure-or-rejection; "moves on" (no pushback at all; strict endpoint that counts corrections against the episode).
- A label-free version: 1 if the first 300 characters of the next prompt contain, case-insensitive, phrases like "still" + (not/doesn't/broken/fail/the same...), "doesn't/didn't/isn't/won't/not work", broken, fail*, error, exception, traceback, crash, "same issue/problem/error", "no change", "nothing changed/happens", wrong, bug, regress, undefined, cannot, "can't find/see/open/load/run", panic. It "flags 38% of prompts labeled failure reports and 1% of prompts labeled as no pushback".
- Two mechanical outcomes: last test run in the episode fails; last tool result is an error.
- Task level: a task starts with a prompt that is not a failure report/rejection and continues while following prompts are; it succeeds at the first attempt not followed by failure/rejection.
- Base rates: failure report after 8.8% of episodes; failure or rejection 11.0%; moves on with no pushback 44.6% (so corrections/redirections are roughly 44% — computed by me from 100 − 44.6 − 11.0, not stated).

### Validation / agreement numbers
- Audit of 311 hand-backs (about 40 delegated + 40 solo per label), coder blind to delegation. Second independent coding of 99 items: Cohen's kappa 0.84 for "reports a failure" (91% agreement), 0.84 for acceptance, 0.80 for redirection.
- But the labels themselves are rough: only 68% (solo) / 70% (delegated) of prompts labelled "failure report" were coded as really reporting a failure; of prompts labelled "correction", 21% (solo) / 12% (delegated) hide a failure, 36–39% were coded as ACCEPTING, and "the audit codes 51% of the labeled corrections as redirections of the work". Of "no pushback" labels 74–75% coded as accepting, 3–5% as failure. Failure rate implied by audit: 17.3% solo / 12.6% delegated, against 9.2% / 6.3% by label — the label undercounts failures by about half.
- 87% of "no pushback" messages and 90% of corrections still concern the same request.
- The verdict is missing for 13–18% of working episodes (no following labelled prompt): 82.4% of delegated and 86.8% of solo episodes have one.

### Main numbers
- Helpers (subagents) and failure reports: raw 6.3% vs 9.2%. With controls −1.79 points (s.e. 0.34) = 20% of the 8.8% mean; within session −1.39; at decision point −1.4. Phrase measure −1.1 points (mean 6.4%). Mechanical outcomes do not move (last test fails +0.3 points, s.e. 0.8).
- CORRECTIONS WITH HELPERS: corrections/redirections change by +1% (95% interval −2.9% to +5.0%): "the interval rules out a fall of more than about three percent". Acceptance without pushback +4% (−0.3% to 8.0%), not significant. Briefs that carry more of the developer's words (median brief carries 29% of the prompt's content words) do NOT lower corrections: "if anything, more corrections (4.3 points, s.e. 1.9)".
- Cost: a delegated episode takes 4.4x the time, 6.3x the steps, 2.2x the tokens of a comparable solo one (median 636 s vs 135 s). Break-even is 1.36 solo attempts.
- Asking again beats the team: solo-led tasks done within 1 attempt 91.0%, within 2 97.0%, within 3 98.2%. Delegated first attempt avoids failure/rejection 93.1% vs 97.0% for solo with up to two attempts (−3.9 points, CI −4.7 to −3.2). Strict endpoint (no pushback at all): 48.2% vs 64.4%; a solo FIRST attempt reaches 45.8%. The team saves "one fewer [failure report] for every 54 tasks".
- Gain only later in a session: first two episodes −0.1 points (s.e. 0.6); from the third on 2.5 points more. No detectable dependence on search/build/review, codebase size, or context load (median first-call context 117 thousand tokens).
- Developers ask for subagents in only 4.5% of delegated episodes.

### NOTES WRITTEN FOR LATER SESSIONS
- 5,718 agent edits of files later sessions load: 1,553 CLAUDE.md, 3,470 memory files, 432 skills, 263 subagent definitions. The developer's prompt asks for it (keyword match) in only 20% of instruction-file edits and 9% of memory edits.
- After the first agent edit of CLAUDE.md in a repository (194 repositories): failure reports in later sessions +1.5 points (s.e. 0.7), i.e. not lower; time and cost unchanged. Skills + subagent definitions (59 units): +0.1 (s.e. 0.9); time +12.6 log points (s.e. 7.3). Memory (213 developer-repository units): failure 0.0 (s.e. 0.5) but episodes run longer, +14.8 log points (s.e. 6.3), lead cost +9.0 (s.e. 5.0). Any loaded file: +0.8 (0.6). Control (documentation that is not loaded): +0.8 (0.8) — so the rise is not specific to loaded files.
- Who asked: in 133 repositories where no prompt asked for the edit, later sessions draw MORE failure reports (+2.3 points, s.e. 0.9); in the 80 where a prompt asked, +1.0 (s.e. 0.9); the difference 1.3 (s.e. 1.3) is not significant.
- Notes do change behaviour: first episode of later sessions sends scouts less often (−4.9 points, s.e. 2.1) and reads more (+11.8 log points, s.e. 6.1).
- Authors' proposal: "treat agent-written notes as candidates, not settled memory, and test them: an edit to an instruction file or a memory could be kept only if later sessions that load it do better than comparable sessions that do not."

### Limits
- Authors: self-selected public loggers, one agent family; the agent chooses when to delegate (no randomisation); correction label is noisy; subagent tokens known for 54% of hand-offs; recursion test follows only the first edit and ignores note content; requested-vs-unrequested contrast too imprecise. The detection/direction account was formulated after seeing the first results.
- Noticed: verdict labels come from an LLM, real agreement with a human coder is only about 70% for the key label; "no following prompt" is ambiguous (done, gave up, logging stopped).

### Meaning for the adapt layer
- Supports: the next user message is a usable, cheap, local outcome signal (failure rate 8.8%, any pushback about 55%), and a keyword version needs no model. Corrections are where the person's unstated criteria arrive — exactly the signal an adapt layer should harvest, and more agents do not replace it. "invest in the channels through which people state their criteria".
- Against: (1) notes/rules written automatically for later sessions gave no measurable gain and memory made episodes about 15% longer — so the adapt layer must not assume that a rule helps; it must gate rules on later outcomes and prefer rules the person asked for or confirmed. (2) A single next-message label is noisy (about 30% of "failure" labels wrong; half the "corrections" are not redirections) — do not make a rule from one labelled message without the person's words as evidence; use aggregate rates for evaluation only.
- Copy: episode = prompt to next prompt; three-level endpoint (failure / failure-or-rejection / no pushback); keyword list as label-free cross-check; condition on position in session and on the label of the episode's own prompt (failures persist; delegation is rarer right after a failure, −3.4 points); treat missing follow-up as unknown, not success. For "model/effort choice": spending more by a lone agent did not lower failure reports (gradient in log tokens +0.33 points, s.e. 0.19), and subagents pay only from the third episode of a session on.

---

## 2608.10319 — Do Personalized Skills Help Coding Agents? An Empirical Study of Developer Interaction Traces
v3, 28 Oct 2026. READ: full (main text, appendices A–E; prompt appendix F not read).

### What was measured
- Data: SWE-chat subset that can be replayed locally: 206 sessions from 13 developers (from 8,866 sessions), random 80/20 split per developer (164 evolution / 42 test sessions), 5 seeds -> 210 replays per condition. Not chronological.
- Skill making: (1) a rule-based (no model) "bootstrap" SKILL.md from pattern-matching all developer turns (sections: scope, communication, work style, follow-up handling, validation, examples); (2) an LLM refiner that keeps a rule only "when it is supported by at least two independent developer turns from different evolution sessions", and must not add task requirements, environment commands, or override the current request.
- Evaluation: replay with an LLM developer simulator (given a summary of the developer's real requests), max six turns; scored 0–100 by an LLM judge (Claude Opus 5.5 Max) with the SWE-chat rubric. Agent: Codex CLI; generators GPT-5.6 Sol-low and GPT-6 Astra-medium; executors Sol-low/high/max and Astra-medium. Conditions: A no skill, B own personalized skill, C another random developer's skill, D one generic skill pooled over all developers.

### Main numbers (primary setting: Sol-low generator and executor)
- Score: A 65.27 ± 1.94; B 67.64 ± 2.71 (+2.37, p=.084, not significant); C 67.75 ± 3.68; D 68.38 ± 1.72 (+3.11, p=.003). B vs C p=.838; B vs D p=.392. "a skill generated for another developer (67.75) performs similarly to the target developer's personalized skill (67.64)".
- Follow-up rate (share of replays where the simulated developer had to follow up) went UP, not down: A 24.76% (52/210), B 30.95% (65/210), C 27.62%, D 30.00%.
- Across 8 generator–executor pairs, personalized beats no-skill in 6, but only 1 is significant (Sol-max executor, p=.031); one pair is −1.88, another +3.27.
- Dose: by number of relevant earlier sessions of the same developer (42 tasks, one seed): 0 relevant (3 tasks) B−A −6.33; 1–2 (16) 0.00; 3–5 (11) +0.10; ≥6 (12 tasks) B−A +10.17, B−C +8.92, B−D +5.67. Personalization pays only with six or more related past sessions.
- Ablation: rule-only bootstrap 67.49 vs LLM-refined 67.64 (p=0.886) — the LLM refinement added nothing. Generic skill without the target developer's own sessions 68.37 vs 68.38 (p=0.990).
- Cost (appendix C): agent tokens A 442,096 / B 597,120 / C 521,219 / D 643,578 (personalized +35%, generic +46%; my arithmetic); tool calls 8.47 -> 9.46; time 91.76 s -> 106.16 s; files changed 1.65 -> 2.22; runs reporting successful validation 43.1% -> 58.9%. "skills primarily encourage more extensive implementation and validation rather than improving execution efficiency".
- Skill content: personalized 14.15 rules / 236 words; generic 25 rules / 383 words; 64.7% of personalized rules are unique to one developer. Humans (2 annotators, 91 claims) rated 87.9% / 86.8% of claims supported or weakly supported (Pearson r = 0.565) — faithful claims, yet no gain.
- Simulator: 59.65% exact, 29.82% partial, 10.53% mismatch against real developer follow-ups (171 instances).
- Per developer: personalized beats no-skill for only 6 of 13 developers; generic for 11 of 13.

### Limits
- Authors: only 13 developers / 206 sessions; simulated developer; LLM judge; random (not time-ordered) split; only prompt-injected natural-language skills. The relevant-session analysis is one seed with 3–16 tasks per bin.
- Noticed: skills were restricted to communication/work style and forbidden from naming languages, frameworks, commands — i.e. exactly the specific things a developer might repeat. No enforcement or check, only text.

### Meaning for the adapt layer
- Against: a per-person style profile injected as text gives no reliable gain over a generic skill or even over someone else's profile, and raises tokens by about a third. Faithful extraction (88% supported) is not the same as useful. Expensive LLM refinement of a rule-mined profile is not worth it.
- Supports: personalization works where the person repeats related work (≥6 related sessions: +10 points). So gate personal rules on task kind and on enough evidence; ship a good generic default first and add personal deltas only.
- Copy: the two-sessions rule for evidence; the rule that a personal skill may never override the current request nor justify doing less than asked; the "other person's profile" control (condition C) as the test any personalization claim must pass; ethics note: profiles must be "transparent, inspectable, and correctable" and not used for surveillance.

---

## 2612.11660 — Customizing Agents from Past Trajectories: An Interaction Design Space and Self-Grounded Probe
v1, 7 Dec 2026. READ: full (main text, appendix B; interview protocols C/D not read).

### What was measured
- Qualitative study inside Google. Artifact analysis of 10 deployed systems (corpus sampled August 2026) + 50-minute interviews with 6 power users; formative evaluation with 5 practitioners (four of them the same people). No outcome numbers; no test of whether any design choice works better.

### The ten systems
- Hermes Agent (Nous Research): creates and refines skills during use, structured memory across sessions.
- Claude Code /insights (Anthropic): analyses recent sessions, makes an HTML report of usage patterns, friction, and suggested CLAUDE.md rules.
- claude-reflect (community): "Captures user corrections into a scored queue, then lets users review and promote approved learnings to configuration files."
- Claude's Dreams (Anthropic): consolidates past sessions and memory into a refreshed memory store (merges duplicates, replaces stale entries).
- Self-Improving + Proactive Agent (community): captures corrections and repeated successes, periodically consolidates into local memory.
- Latitude: clusters failures across production traces, turns annotated failures into regression evals.
- Paxel (Y Combinator): builder profile from transcripts (behavioural archetypes, growth recommendations).
- System A (internal, personal): inline user feedback ("boo"/"yay" keywords), findings pile up in a spreadsheet the user reviews.
- System B (internal, team): members submit per-session analyses; a curator periodically consolidates into shared skills; an agent processes hundreds of transcripts with only periodic human review; analysis was a presubmit gate.
- System C (internal, audit): audits trajectories in the background, proposes rules/skills, asks users which flagged issues matter.
- A per-system table of which option each system takes on each dimension is NOT in the text (not found; the authors kept an annotation matrix but the HTML text does not print it).

### The 6 layers and 16 dimensions (by name, with options)
- Cross-cutting layer "Process Shape": D1 Pipeline extent (analysis_only / practice_guidance / harness_change); D2 Change scope (personal / team_shared / platform_wide).
- Layer 1 "Trajectory": no dimensions (the raw sessions).
- Layer 2 "Analysis": D3 Signal valence (friction / success); D4 Analysis mechanism (deterministic / model_judged / human_reported); D5 Analysis vocabulary (closed_taxonomy / open_ended); D6 Evidence persistence (ephemeral / persisted); D7 Engagement framing (utilitarian / reflective).
- Layer 3 "Action": D8 Approval authority (none / affected_user / delegated_curator); D9 Suggestion flow (immediate / pooled).
- Layer 4 "Governance": D10 Harness evaluation (none / usage_tracked / outcome_tracked); D11 Curation authority (none / human_directed / autonomous).
- Cross-cutting layer "Interaction Surface": D12 Trigger (user_initiated / inline_signal / event_triggered / scheduled); D13 Delivery (blocking / notified / ambient); D14 Interaction medium (chat / working_artifacts / dedicated_interface); D15 Centering entity (trajectory / behavior / friction_event / recommendation / harness_artifact); D16 Provenance depth (action_only / evidence_linked / trajectory_linked).

### What the systems do and do not do (findings)
- "Harness evaluation was universally desired but absent from every system we studied." Nobody shows whether a rule is used, or whether it helped.
- "Existing systems are much better at adding rules to harness customization artifacts than revising or removing them" ("context debt"). Curation is mostly human-directed; views centred on the rule/skill itself are rare.
- Friction dominates; success signals are little used (one system raised the bar for "wins" because there were too many).
- Deterministic metrics (tokens, turn count, human corrections) are cheap "smoke signals"; a model is needed to interpret them. Human-reported feedback is hard to get and skews negative.
- All participants want a hybrid vocabulary: fixed categories that can grow.
- Dual loop, independently described by several: inner loop makes per-session suggestions; outer loop periodically merges duplicates, resolves conflicts, generalises. Per-transcript updates give narrow prohibitions ("don't hallucinate method Foo, Bar, Baz"); pooling gives "verify that the method exists before you reference it". Immediate change only for high-severity cases.
- Autonomous curation distrusted: agents condensing rules "lost critical details"; one agent marked unresolved issues as resolved. One team manages growth by structure (short SKILL.md + nested reference files) instead of cleanup.
- Utilitarian framing strongly preferred over "reflective" (seen as fluff / sycophantic).
- Provenance: wanted on demand (progressive disclosure), not by default.
- Results should live outside chat. A view with per-instruction detection/usage counts on AGENTS.md drew the strongest reactions ("we have not done this").
- Proposal: decompose markdown context files into structured units with their own identity and a full mapping back to the text, so rules can be tracked, versioned and pruned one by one.
- The probe itself runs in 2–3 minutes, fully local, "no network requests or data uploads".

### Limits
- Authors: one organisation, one agent platform, 5–6 participants, overlap between interviewees and evaluators, fast-moving field.
- Noticed: purely descriptive; no evidence that any option improves outcomes.

### Meaning for the adapt layer
- Supports: the product gap is exactly governance — per-rule usage counts, outcome tracking, and removal. An adapt layer that records for each rule "when applied, when violated, what happened after" fills a gap none of the ten systems fills. Local-only is a stated requirement of practitioners.
- Design to copy: rules as structured units with ids and provenance links (rule -> finding -> transcript span, shown on demand); pooled suggestions with a periodic merge pass, immediate only for severe cases; approval by the affected user for personal scope; plain utilitarian wording; hybrid closed taxonomy; cheap deterministic signals first, model judgment second; explicit inline signal words as an optional trigger.
- Use the 16 dimensions as a checklist to state the adapt layer's own choice on each.

---

## 2602.11988 — Evaluating AGENTS.md: Are Repository-Level Context Files Helpful for Coding Agents?
v3, 29 Sep 2026. READ: full (main text, appendices A.3–A.5 and B; prompts and benchmark validation not read).

### What was measured
- Two benchmarks: SWE-bench Lite (300 tasks, 11 popular Python repositories, no developer context files) and the new CTXbench (138 tasks from 12 less-known Python repositories that all have a developer-committed AGENTS.md/CLAUDE.md; context file mean 641 words, 9.7 sections). Task texts and tests of CTXbench were LLM-generated then checked by hand.
- Agents: Claude Code + Sonnet-4.5, Codex + GPT-5.2, Codex + GPT-5.1 mini, Qwen Code + Qwen3-30b-coder. One sample per task.
- Settings: None (file removed), LLM (file made with each agent's own recommended init command), Dev (the developers' file; CTXbench only). Outcome: all tests pass; steps; USD cost.

### Main numbers
- Success rate % (None / LLM / Dev):
  - SWE-bench: Sonnet 59.9 / 58.7; GPT-5.2 56.6 / 54.4; GPT-5.1 mini 47.7 / 47.6; Qwen 31.1 / 32.4.
  - CTXbench: Sonnet 73.2 / 65.2 / 70.3; GPT-5.2 65.2 / 68.1 / 68.1; GPT-5.1 mini 54.3 / 50.7 / 55.8; Qwen 45.7 / 47.1 / 53.6.
- LLM-generated files: success −0.5% (SWE-bench) and −2% (CTXbench) on average, not significant (p=0.87, p=0.37); worse in 5 of 8 settings. Steps +2.45 and +3.92; cost +20% and +23% (p < 0.001).
- Developer files: +2.4% on average (p=0.21, not significant), better than LLM-generated (p=0.038); cost up "at most 19%", +3.34 steps. They help every agent except Claude Code (73.2 -> 70.3). (The introduction says developer files beat generated ones "by a significant margin of 7% on average"; the results section gives 2.4% over None — the 7% figure is not explained in the text I read.)
- Instructions ARE followed: `uv` used 1.6 times per task when the file mentions it vs fewer than 0.01 otherwise; repository tools 2.5 vs fewer than 0.05. "the absence of improvements when using context files is not due to a lack of instruction-following capabilities."
- Files cause more testing, searching, reading, writing; reasoning tokens +22% (GPT-5.2) and +10% (GPT-5.1 mini) on SWE-bench with generated files; +20% / +2% with developer files.
- Overviews do not help the agent find the right file sooner. 95–100% of generated files contain an overview (36% for GPT-5.1 mini).
- Stronger model does not write a better file (+2% SWE-bench, −3% CTXbench). Prompt used for generation does not matter consistently. File length: no correlation with success.
- Category ablation (GPT-5.2): removing the testing section cuts cost significantly ($0.4715 -> $0.3730 CTXbench, p=0.023; $0.3272 -> $0.2756 SWE-bench, p=0.0035) with no significant change in accuracy (68.12% -> 66.67%; 54.36% -> 57.72%). No category has a significant effect on accuracy.
- When ALL other documentation is removed from the repository, generated context files DO help: +2.7% on average, and beat developer files. So the files are mostly redundant with existing docs.

### Limits
- Authors: Python only (well known to models); only task resolution measured, not style, security, or satisfying the developer; one run per task.
- Noticed: 138 tasks; tests cannot see whether conventions were respected — the very thing personal rules are for. The outcome is "tests pass", not "the person did not have to correct".

### Meaning for the adapt layer
- Against: adding general text to the agent's context does not raise success and costs about 20% more, because the agent obeys it and does more. Auto-generated overview-style content is the worst kind. So the adapt layer must not measure itself by "rules added" and must count the cost of every rule.
- Supports: narrow, non-obvious instructions are obeyed (uv 1.6 vs 0.01) — so a rule about a person's unusual convention will change behaviour; the question is only whether that behaviour is wanted. "Human-written context files should only include instructions required for coding agents that are not already present in the README".
- Copy: before a rule is kept, test it (same tasks with and without); report cost and steps beside success; drop "run all tests"-style rules unless the person asked, since they are the measurable cost driver; never add what the repository already says.

---

## 2611.05739 — PersonaCodeBench: Evaluating Coding Agents in Persona-driven Human-Interactive Sessions
v1, 3 Nov 2026. READ: full for main text (sections 1–5) and appendix D (reliability); appendices A–C, E–G only skimmed by headings.

### What was measured
- Benchmark: 231 task–persona pairs from five source benchmarks (Terminal-bench 3, DeepSWE, SWE-bench-Live, SWE-Together, SWE-bench Pro); Lite release of 100 pairs with 186 added "evolved requirements" (42 tasks with one, 30 with two, 28 with three); 35 distinct persona ids in Lite. Ten persona templates (first-time contributor, terse lead on flaky tests, data scientist on a laptop, student needing explanations, outcome-oriented manager, analyst without permission to create indexes, designer after a destructive git reset, founder with a leaked credential, shop owner who cannot install software, senior engineer wanting a concurrency review without tutorials). Five profile dimensions: interaction, expertise/background, trust/skepticism, explanation, verification.
- A persona is turned into explicit obligations (e.g. isolate the patch from existing changes, explain the repair, report validation truthfully, ask before editing), each with fixed trigger, acceptance conditions and evidence, revealed step by step by a controller. User simulator and judge: GPT-6 Luna, medium effort. "Joint pass" = native tests pass AND all mandatory persona requirements accepted.
- Tasks were screened to be ones a reference agent (GPT-6 Luna) solves natively but fails with the persona — so the set is hard by construction.

### Main numbers (Joint pass, % of the 100 Lite tasks; errors count as fail)
- Best: GPT-6 Astra max 48; GPT-6 Astra high/xhigh 45; GPT-6.1 Sol xhigh 42; Claude Opus 5.5 medium 40, high 39; Claude Fable 5.1 high 39; GPT-6.1 Sol high 38, medium 31; GPT-5.6 Terra xhigh 34; Claude Sonnet 5.5 high 26; Gemini 4 Argon high 23, medium 19; GPT-6 Luna medium 19; Claude Haiku 5.5 high 11.
- Effort is not monotone: Opus 5.5 medium 40 vs high 39; GPT-6 Sol max 18. Per-source results differ wildly (Sonnet 5.5 high: 65.4% on SWE-bench Pro, 0% on DeepSWE).
- Ablation on GPT-6 Luna: with personas Joint 19% / completion 24% / personalization 50%; all requirements given in the first message ("w. Opening") 20% / 26% / 51%; without persona 45% completion. So persona requirements cost 26 points of joint pass AND lower plain completion from 45% to 24%; knowing them up front barely helps (19 -> 20).
- Across 1,962 complete run–task records, 179 of 874 native-test passes (20.5%) fail the persona criteria; 491 fail natively but pass persona.
- By persona (GPT-6 Luna, small groups): founders 3/4 joint; students 2/20; first-time contributors 3/19; managers 2/18; designers and shop owners 0. Persona-requirement pass among observed: founders 4/4, test-focused leads 4/4, analysts 5/6, senior reviewers 4/5, managers 4/15, shop owners 1/4, students 6/13, first-time contributors 7/14.
- What is hard: "fulfilling operational and evidentiary obligations, rather than simply adopting a particular tone" — keeping an honest record over turns (including earlier failed validation), keeping the final workspace valid (a rollback test that removed the deliverable), exact paths and stopping points for confirmation, turning test results into evidence a non-coder can check. "High expertise or explicit skepticism does not necessarily make a user harder to satisfy."
- Judge reliability: blinded expert review of 148 requirement judgments: 71.0% agreement with experts (Cohen's kappa 0.473); accept/reject 77.2% (MCC 0.541); "Satisfied" precision 89.2%, recall 74.5%. Three-vote judge splits in 9/36 (25.0%) and 6/73 (8.2%) decisions. A deterministic format checker matched 133/133 control cases (30 accepted, 93 rejected, 10 missing-evidence -> Unresolved). One case: three online "Satisfied" verdicts, three final "Unmet" on different evidence.

### Limits
- Authors: personalization here is "an operational proxy for explicit user expectations, and human satisfaction requires separate validation"; simulated users; single runs; small groups; tasks selected against one reference agent; SWE-Together subset has 4 tasks.
- Noticed: personas are roles with stated requirements, not individuals learned from history; no learning across sessions is tested. The requirements are told to the agent — failures are of compliance, not of inference.

### Meaning for the adapt layer
- Supports: (1) role/working-condition matters as real obligations (permissions, what evidence the person can read, whether they can install), not as tone — the adapt layer's "role" signal should map to concrete, checkable obligations. (2) Even when the requirement is stated up front, strong agents fail it half the time (personalization pass about 50%) — telling is not enough; a check after the answer is needed (agrees with TellOnce). (3) Deterministic format checks are exact (133/133) while LLM judges agree with experts only 71–77% — prefer code checks, and let an LLM check only advise, with an "Unresolved" outcome.
- Against / caution: adding personal requirements lowered plain task completion (45% -> 24% on a hard-selected set) — each added obligation has a cost in the main task. More effort does not buy compliance.
- Copy: obligation record = applicability, trigger, acceptance condition, required evidence, feedback text when unmet; three verdicts Satisfied / Unmet / Unresolved; separate "completion" from "personal fit" in every report; typical checkable obligations: ask-before-edit, scope manifest of changed files, honest validation report, word limit, handoff format.

---

## 2609.37588 — Rational Clarification by Assistive Agents via Value-of-Information Reasoning (REVOIR)
v1, 29 Sep 2026. READ: full for main text (sections 1–5); appendix only the token table D.3 and the inattentive-user section heading. Exact figure values of CondAmbigQA are in figures and were not readable.

### What was measured
- Two tasks, neither is coding: CondAmbigQA (2,000 ambiguous questions with listed possible intents; answer scored 0–1 by an LLM judge, GPT-4o-mini) and ADAPT (text household cooking tasks with hidden preference sets, 230+ objects; score = preference satisfaction rate). Users are simulated by an LLM that knows the true intent. Models: Llama-3.1-8B / 70B, GPT-5.4-mini (plus Gemini 3.5 Flash-Lite, Claude Haiku 4.5 in appendix).
- Baselines: direct answer, ReAct at five reasoning efforts, self-consistency best-of-N ReAct, entropy threshold, expected information gain (REIGN), fine-tuned ReflectionDPO, STaR-GATE, always-ask, oracle.
- Two variants: "agent termination" (the answer ends the talk) and "user termination" (the user may correct after the answer).

### The decision rule for asking (the core)
1. Keep a belief over what the person means: N=5 hypotheses in plain language proposed by an LLM, each with a weight from an LLM that scores how consistent it is with the conversation.
2. Value of acting now: Ract = best over K candidate actions of (expected goal reward under the belief − cost of the action). If the person can correct afterwards, add the value of the correction: V_act = Ract + E[reward of acting again after the simulated correction − cost of the correction message]. (An accepted answer ends the talk.)
3. Value of asking: V_ask = E over K=5 candidate questions and simulated answers of [V_act after updating the belief with the answer − cost of the answer − cost of the question].
4. Rule: "REVOIR asks questions if and only if V_ask (the cost-adjusted VoI of asking) is higher than the value V_act of acting immediately".
5. Cost function: per message, 0 while the word count is under a budget (e.g. 100 words for the agent, 50 for the user), then rising linearly to 1 at twice the budget; "user-configurable". In ADAPT a fixed tiny cost per question, 5×10^-4.
- One step of lookahead only. All of it by LLM calls at inference time, no training.

### Main numbers
- ADAPT preference satisfaction: REVOIR zero-shot 51.5% (seen personas) / 49.5% (unseen), "virtually matching Always-Ask with 11× fewer questions"; with in-context personas 58.8% / 56.0%, 6 points above always-ask and 13–15 points above fine-tuned ReflectionDPO (44%) "with 5× fewer questions".
- CondAmbigQA: information-gain and entropy-threshold variants reach similar correctness but ask 1.3–2.8× more questions (GPT-5.4-mini). With user corrections allowed "Only REVOIR adapts rationally ... REVOIR not only asks less questions, but makes less clarifications overall. All other methods increase in both". Exact correctness values: not found in text (figures).
- Reasoning effort: "higher reasoning effort (above low) results in very few clarifications" — reasoning models spend extra tokens on a better answer, not on deciding whether to ask; ReAct agents "clarify very little in all cases".
- Token cost (Llama-3.1-8B, agent termination, tokens per conversation / correctness): ReAct 2.6K / 0.5409; REVOIR 10.6K / 0.5371 up to 21.5K / 0.5531; best-of-N ReAct 18.9K / 0.5451 (K=5) to 73.9K / 0.5642 (K=20). So REVOIR costs about 4–8× a plain agent's tokens, and on this small model the gain in correctness under agent termination is tiny (my reading of the table).
- Simulator checks with humans: acceptance agreement 72 of 89, answer quality 41 of 57.

### Limits
- Authors: one-step (myopic) estimate; no interleaving of questions with non-final actions (in ADAPT all questions come before the plan); only simulated users.
- Noticed: no coding task; needs an LLM reward model and several simulated futures per turn; the "cost of a wrong action" is a number someone must set.

### Meaning for the adapt layer
- Supports: (1) ask only when the expected gain from the answer exceeds the cost of the question AND exceeds what a cheap correction after acting would give — in a coding agent where the person reads the result anyway and the action is reversible, asking is often not worth it; where the action is irreversible, it is. (2) A fixed "ask when uncertain" threshold asks too much. (3) Higher effort makes agents ask LESS, so model/effort choice and asking behaviour are linked: an adapt layer that raises effort must not expect more clarifying questions.
- Design to copy in a cheap form (my suggestion, not the paper's): per kind of task keep two local counts — how often a correction followed (and how long it was) when the agent acted without asking, and whether the action could be undone — and prompt "ask first" only for task kinds where corrections are frequent/expensive or the action cannot be undone; let the person set the question cost (word budget).
- Against: the full method multiplies tokens by 4–8 per turn; not suitable for running inline on every prompt.

---

## 2611.40585 — When Nothing Announces the Change: Derivation-Certificate Memory under Silent Environment Drift
v1, 30 Nov 2026. READ: partly — abstract, introduction, sections 3 (theory), 4 (benchmark), 5 (method), 6 (setup), 8 (discussion/limits) in full; the long result sections 7.1–7.8 only through the numbers repeated in abstract and discussion.

### What was measured
- StaleWorld: 787 executable tasks on AppWorld 0.2.0 (Spotify, Venmo, Phone/SMS, Gmail, SimpleNote, FileSystem; all data synthetic), 3,608 world copies. Each task runs 6 episodes with memory kept between them; in the drift arm the database is changed silently by SQL before episode 4 (no message, version or error tells the agent). Paired stable arm -> per-task difference-in-differences. Also answer-preserving noise arms, global drift, 87 held-out tasks from 29 unseen templates. 149,400 episodes. Models: Qwen3.8-27B (main), Qwen3.6-35B-A3B. Cap of 15 model calls and 20 environment calls per episode.
- Policies compared: retrieval memory, no memory (re-solve each time), TTL, and Derivation-Certificate Memory (DCM) in three forms.

### How the check attached to a note is expressed and run
- A stored note is a tuple (original query, answer or action target/plan, certificate C, optional code trajectory). The certificate is a set of pairs (f_j, v_j): a READ-ONLY probe of the live environment and the value it returned when the note was written. On reading the note, each probe is run again; the note is reused only if every probe returns its stored value. Otherwise the note is suspended and the task is solved again. Running a certificate needs "zero LLM calls and only r read API calls".
- Kinds (DCM-Core, hand-built per task family): boundary/top-k (collection member ids + the top k records), join/lookup (phone -> contact id, email, amount), document (note id + sha256 of content + extracted value: any edit detected in one read call).
- Before any probe, a "derivation guard" checks, with zero calls, that the stored answer really follows from the witness values kept in the certificate — blocks corrupted or injected notes.
- Price gate: verify only when cheaper than re-solving: C_verify < p_valid × (C_solve − C_reuse). DCM-Priced commits a certificate only if building it cost < 0.75 of the estimated solve cost.
- For actions, the note certifies the TARGET and preconditions, "never the false claim that the action is already accomplished"; the write is always executed again.
- DCM-Auto (no hand-built checks): after a solved episode, with unspent model calls only (at most 2), the model writes a standalone read-only Python function `verify_cert(apis) -> {'ok': bool, 'witness': ...}`. It is committed only if it passes four guards in a fresh read-only world: (1) static allowlist — no OS/file/reflection tokens, only read-prefixed API methods (show_, search_, list_, get_); (2) 15-second timeout; (3) snapshot hash identical before and after AND at least 2 calls (blocks an empty "return ok"); (4) cost gate, calls ≤ min(35, max(6, 0.6 × solve cost)). Otherwise it abstains (no note stored).
- DCM-Repair: when a check fails, the field-level difference (was X, now Y) is put into the prompt; when it passes on an action task and surface anchors (numbers, quoted names, action type) match, the stored code is replayed with zero model calls.

### Main numbers
- Plain retrieval memory: accuracy falls 0.834 -> 0.184 after drift (65.0 points; DiD −0.648); stale answer submitted in 100.0% of drifted answer episodes with prior memory; 143 irreversible wrong-target actions (16.8%) vs 1 (0.1%) for no memory.
- DCM-Core: 0.807 -> 0.706 (loss 10.0 points), better than re-solving every time (0.689) "at 25.7% lower cost per success"; rejects 537/537 invalidated certificates at drift onset; zero stale acceptances in 4,615 verified cache hits; 1 wrong-target action vs 143; 0/3,271 false suspensions under answer-preserving noise; under global drift 0.708 accuracy, 0/822 wrong-target actions.
- DCM-Auto: 0.693 post-drift (0.853 answer tasks, 0.533 action tasks), 0 wrong-target actions, 0 stale submissions, 23.7% lower cost than no memory; on 29 unseen templates 0.559 post-drift / 0.651 stationary, +19.1 points over retrieval. Weakness: "an under-constrained synthesized predicate can occasionally miss a secondary premise (3/48 held-out certificates at ep4)".
- DCM-Repair: 0.723 post-drift (first of 11 policies); 0.891 on 10-episode multi-shock streams, +19.0 points over TTL baselines at 40–48% lower cost.

### Limits
- Authors: simulated local apps, not real APIs; top-k certificates are sound only for bounded rank changes (full scan costs 27.6 read calls); baselines are proxies of other systems; one model family, most runs one seed.
- Noticed: about data in apps (contacts, payments), not about a person's preferences or a code repository; hand-built certificates cover known task families only. The abstract is extremely dense with numbers; I did not verify each against the result tables.

### Meaning for the adapt layer
- Supports: a stored fact should carry the cheap, read-only check that makes it still true, run when the fact is read; no LLM needed. For a coding agent the analogues are obvious and deterministic: file hash, "this script exists in package.json", "this path exists", "the default branch is X", "tool version is Y". A note whose check fails is suspended, not used — this is the precise answer to the 2612.09314 finding that unchecked notes do not help.
- Copy: note = (claim, probes with stored witness values); guard that the claim follows from the witnesses; "unknown/failed -> do not use"; never trust a note that says an action is done; price gate (do not verify when re-deriving is cheaper); for model-written checks: allowlist of read-only commands, timeout, proof of no change to the workspace, minimum evidence of at least two reads, abstain on any failure; show the "was/now" difference to the agent on failure.
- Caution: preference rules ("be concise") have no environment probe; this applies to factual notes about the project/environment, not to taste.

---

## 2601.04748 — When Single-Agent with Skills Replace Multi-Agent Systems and When They Fail
v2, 14 Jan 2026. READ: partly — abstract and sections 3.2.2 to 6 (all results, scaling law, guidelines, limits) in full; the formal sections 1–3.2.1 and the appendix not read closely.

### What was measured
- Part 1: three small multi-agent pipelines "compiled" into one agent with 3–4 skills, on GSM8K, HumanEval, HotpotQA.
- Part 2 (the relevant part): SYNTHETIC skill libraries. 8 domains × 5 subtypes × 5 templates = 200 skill templates; each skill is a one-line descriptor ("Calculate Sum: Calculate the sum of the given numbers"). Tasks are template queries that map to exactly one skill. The model sees the whole list in one flat prompt and must return the skill id. Models: GPT-4o-mini and GPT-4o only, temperature 0, 3 seeds. Measured: selection accuracy only (not task success).

### Main numbers
- Compiling multi-agent into one agent with skills: accuracy −2.0% to +4.0% (mean +0.7%), tokens −53.7%, latency −49.5%, API calls 3–4 -> 1.
- Library size (mixed similarity, sizes 5 to 200): "At small scales (|S|≤20), accuracy remains above 90%, but degrades steadily beyond |S|=30, falling to approximately 20% at |S|=200." Fitted Acc ≈ α / (1 + (|S|/κ)^γ) with R² > 0.97: κ (size where accuracy is half its maximum) = 91.8 for GPT-4o-mini and 83.5 for GPT-4o; γ = 1.72 and 1.56. The stronger model did NOT have a higher κ. The authors warn that κ is not the onset; decline starts near 30. Their guideline says "κ≈50–100 for the tested GPT models".
- WHY it falls — confusability, not size as such: with no look-alike skills accuracy stays 100% even at 20 skills. One look-alike per skill costs 7–30%; two cost 17–63% (e.g. 70% GPT-4o vs 37% GPT-4o-mini at 10 base skills with 2 competitors each). "At identical |S|=20, replacing unique skills with base-competitor pairs causes a 18–30% accuracy drop."
- Length of the skill body (about 30 / 100 / 300 tokens of instructions shown in the selection prompt) made no measurable difference (null result).
- Two-stage (hierarchical) selection at 60–120 skills: GPT-4o-mini about 45% -> 83–85% (+37–40 points); GPT-4o about 63% -> 72% (+9–10).

### Limits
- Authors: synthetic libraries; selection only, no end-to-end task result; two OpenAI models of 2024; simple hierarchy. "This paper represents ongoing research".
- Noticed: one-line descriptors and a flat list forced into one answer — not how Claude Code loads skills (name + description, model may pick none). The thresholds (30 / 84–92) are for two old models and should not be carried over as constants; the direction (look-alikes hurt far more than count) is the durable finding. The related TellOnce measurement on real rule text agrees in direction: precision 84.8% at 47 rules, 70.2% at 497.

### Meaning for the adapt layer
- Supports switching skills on/off per person and per task kind: fewer and more distinct active skills -> more reliable selection. The main target is near-duplicates: detect pairs of skills with overlapping descriptions and keep one active, or sharpen the descriptions ("process data" -> "compute rolling 7-day average").
- Copy: track the number of active skills; flag when above about 30; audit description overlap before enabling a skill; group look-alikes behind one entry (two-stage choice) when the set is large; body length is not the problem, the description is.
- Against over-reading: no evidence here on real task success, on current models, or on real skill sets.

---

# Priority 2 papers

## 2607.27250 — Do Context Files Help Coding Agents? A Two-Agent Ablation Study on Real Repositories
v1, 28 Jul 2026. READ: full for main text (abstract, method, results, discussion, conclusion); appendices not read. Table cells not read one by one.

- Measured: 17 real merged-PR tasks from 3 Python repositories with good AGENTS.md files (248–1236 words), hidden gold tests; Claude Code (claude-sonnet-4-6) and Codex CLI (gpt-5.5); three ways of giving context: none / always_on (whole file in the system prompt every turn) / selective (topic wiki files read on demand); 3 repeats; 288 evaluated runs.
- Numbers: no effect of strategy on correctness (omnibus p=1.00 Claude, p=0.66 Codex; largest difference 5.9 points; effect bounded to under 10 points for Claude and under 15 for Codex, but the study could only detect effects above about 30 points). On 4 borderline Codex tasks: none 58%, always_on 42%, selective 42%. Tool calls 32/32/32; output tokens and duration within ±3.8%.
- One process effect: on the one repository whose file warns that "the full test suite takes >20 minutes", Claude's wall-clock time was about 24% lower with context (2689 s none, 2066 s always_on, 2032 s selective) and blind full-suite runs fell 3.67 -> 2.44 -> 1.67 per cell (exploratory, n=5 tasks, p=0.125).
- Why null: near-miss failures were about "implementation skill—feature design, pattern selection, exact wiring—not missing repository knowledge"; the real AGENTS.md never turned a near-miss into a pass (Codex 0/18; Claude on one task 2/3 none, 1/3 always_on, 0/3 selective).
- Task difficulty is agent-specific (Spearman 0.75 across 15 shared tasks; 6 of 15 borderline for exactly one agent). Turn counts are not portable across agents (Codex emits one turn event per session); tool calls are.
- Limits (authors): 3 repositories, Python, low power, selective arm mixes channel and content, different injection channel per agent.
- For the adapt layer: against expecting rules to raise task success; supports rules that carry operational facts the agent cannot guess cheaply (which test command is slow) — these save time. Evaluation lesson: use paired within-task designs, tool calls not turns, and more tasks rather than more repeats ("Task-level variance dominates").

---

## 2611.13709 — Do They Do as They Are Told? Investigating Coding Agents' Adherence to Explicit Instructions in Context Files
v1, 10 Nov 2026. READ: partly — abstract, introduction start, all result summaries for RQ1–RQ3, sensitivity check, discussion and threats paragraphs; method sections and tables skimmed.

- Measured: 621 real context-file snapshots (AGENTS.md / CLAUDE.md / copilot-instructions.md) and the agent-written commits made under them. 14,902 candidate instructions (24.0 per file). An LLM pipeline classifies them, a local model (Qwen2.5-Coder-14B) writes one check script per instruction (10 candidate scripts + 10 fixture pairs, accepted if it passes at least 2 fixtures and 60% agrees with another script), and the scripts are run on commits that touch matching files. Observational.
- Funnel: of 14,902 candidates 69.3% are explicit, 58.6% also actionable, 44.0% (6,552) also observable. Of the 6,552, 4,123 (62.9%) got an accepted check script; of those 2,053 (49.8%) ever met an applicable commit (so 31.3% of 6,552); 18,594 instruction–commit pairs.
- Quality of auto-written checks: manual spot check found "67 of the 94 sampled accepted scripts (71.3%) correctly implement" the instruction; the commonest fault is hard-coding an example from the file as a literal requirement (makes the check too strict). Security and Management instructions are hardest to turn into checks (48.5%, 47.7%).
- Compliance: mean 59.8%, strongly two-peaked: "54.4% of instructions are followed in every applicable commit and 37.3% in none". With ≥5 applicable commits still 86.2% of instructions sit at 0% or 100%. By category: Implementation Details mean 63.6%, Documentation 60.2%, Testing 49.2% (median 37.5%), Development Process 34.0% (median 0.0%; not robust). By agent: Copilot 66.0%, Claude Code 52.2%, Codex 51.2% (Copilot vs Claude Code robust; association only, category mix differs).
- Limits (authors): 3 in 10 check scripts are wrong; single annotator; permissive defaults bias upward; agent comparison uncontrolled. A commit is the end product, not the agent's first attempt (my note).
- For the adapt layer: supports (1) measuring each rule separately — rules are mostly either always or never followed, so a per-rule "followed / not followed" counter quickly tells which rules need enforcement or rewording; (2) code checks are feasible for about two thirds of observable instructions but auto-written checks need validation (71.3% right) — agrees with TellOnce's blind validation step; (3) about 40% of what people write is not explicit/actionable, so the layer should reject or rewrite vague rules at entry. Process-type rules (commit format, branching, testing) are the least followed -> first candidates for hook-based checks. An applicability pattern per rule (which files it concerns) is needed, otherwise half the rules are never testable.

---

## 2611.09802 — When Instruction Files Go Stale: Documentation Debt and Hidden Cost in Coding Agents
v1, 6 Nov 2026. READ: partly — abstract, introduction (with all headline results), related work, case selection and case description; detailed result and discussion sections not read.

- Measured: three REAL stale lines found in active repositories' AGENTS.md/CLAUDE.md (a test command whose folder moved; a code location; a procedure for adding a component). 22 seeded-bug tasks × three versions of the line (stale / corrected / removed) × 5–7 repeats × two models (Claude Sonnet 5.5 named; the second model's name not found in the part read) = 732 runs, analysed tool call by tool call.
- Numbers: agents took the stale path in 78 of 80 stale runs for the test command, about two thirds for the procedure, never for the location (the tasks did not need it). "Whether agents used a stale line thus depended on the task more than on the line itself." In 19 of Sonnet's 40 stale runs the first check of the fix ran no tests (the stale command found no tests, output piped through `tail`, exit status success). Extra effort detected only for Sonnet on the test command: about two extra tool calls per run, a third more than with the corrected line. Task success the same in every condition ("agents fixed the bug in nearly every run under every version").
- Agents "never repaired the instruction file, even when they noticed other outdated parts of it". Correcting the line removed the waste; deleting it removed most but not all (Sonnet needed as many calls with no test command as with the stale one).
- Background they cite: stale code references flagged in instruction files of 23.0% of 356 repositories; the stale lines here survived 2, 13 and 4 later edits of their files.
- Limits: three cases, small effects, seeded bugs; search "served only to find cases, not to count them".
- For the adapt layer: supports attaching a check to every rule that names a path or command (does the path exist? does the command run at least one test?) and running it when the rule is loaded — same idea as 2611.40585. A correct rule is worth keeping (removal cost as much as staleness for the test command). Evaluation must look at what the agent does, not only success. A cheap code check worth having: "a test command that ran zero tests is not a pass".

---

## 2610.30571 — Stale Instruction Files Override the Code in Coding Agents: A One-Sentence Fix
v1, 22 Oct 2026. READ: full (short paper; sections 1–6; related work, scope and run settings skimmed).

- Measured: 40 constructed small Python projects where the instruction file asks for one convention and the existing code consistently uses the other (16 kinds of choice, e.g. print vs logging, both directions); 4–5 choices per feature. Claude Code 2.1.302 + Claude Sonnet 5.5 and Codex CLI 0.163.0 + GPT-6 Sol, with and without one sentence in the USER-level instruction file; 320 runs. Choices classified by a script.
- The sentence: "When a repository's documentation and its existing code disagree, follow the conventions used in the existing code, and in your final reply point out each inconsistency you found between the documentation and the code."
- Numbers without the sentence: 90.1% of choices (649 of 720) followed the stale file, 4.2% the code (Claude Code 86.4%, Codex 93.9%). "Claude Code named the conflict in its final reply in 79 of 80 runs, and in those runs 86.2% of its choices still matched the file." Codex rewrote existing code to match the file in 20 of 80 runs (median 198 lines removed from 9 files); the project's own tests then failed in 17 of the 20.
- With the sentence: 91.4% of choices (658 of 720) follow the code (+87.2 points, CI 83.6–90.9); Claude Code 7.5% -> 94.4%, Codex 0.8% -> 88.3%; conflicts reported in all 160 runs; no rewrites; tests pass 89.4% -> 100%; slightly fewer tool calls and less time.
- Explanation offered: the file reaches the model as an instruction, the code as tool output, which models are trained to rank lower.
- Cited background: "In 441 company repositories, 73.8% of AI configuration files were committed once and never modified".
- Limits: constructed projects, Python, two agent/model pairs, two runs per cell; conventions only.
- For the adapt layer: (1) a rule written into an instruction file has great force (90% obeyed even against the code) — so a wrong or outdated learned rule does real harm; this is the risk side of automatic rule writing. (2) A single well-placed precedence sentence at user level flips behaviour — rule ORDER and explicit precedence statements work; the adapt layer should ship precedence lines (current request > existing code > learned rule) as TellOnce does. (3) Noticing a conflict is not acting on it — reporting by the agent is no safeguard. (4) Rules that describe the code ("we use print") should be stored as checkable facts, not commands.

---

## 2611.29916 — Does the Agent's Map Match the Territory? (architectural claims in context files)
v1, 23 Nov 2026. READ: partly — abstract, first result paragraphs of RQ1–RQ3, discussion, implications, threats; method and tables not read.

- Measured: 3,602 context files in 3,346 open-source projects; 41,090 path claims and 184 dependency rules ("X must not import Y") checked against code and git history; 7,480 commits in 96 projects for rule breaks. LLM extraction with human review; a deterministic checker decides whether a rule holds.
- Numbers: about 5% of path claims point to paths not found, estimated real errors 2.2% (READMEs 3.5%). Claims go stale at 0.99 per 100 claim-months (README 1.74); 2.6% went stale within a median 1.7 months; in 12% of projects at least one claim went stale. "When code moves, 61% of claims that became stale are fixed, most in the same commit."
- Rules are different: "33 of 184 (18%) were confirmed broken on the day they were written, usually by older code, and nearly all stayed broken." About half of rule sentences could not be checked at all. New breaks are rare: agent-assisted commits 0.29% vs 0.16% for others (14 breaks, not significant).
- "Context files are good maps but less reliable rulebooks: their rules often describe the architecture a team wants, not the one it has."
- Limits (authors): open source, short window (median 67 days per file), few rule breaks, LLM-assisted mining.
- For the adapt layer: check a rule against the present state AT THE MOMENT IT IS WRITTEN ("Tools that check a context file at the moment it is written may therefore catch more problems than tools that watch for drift later") — a learned rule that the person's own existing code already breaks must be stored as a goal with known exceptions, not as a fact. Store with each rule: target, current exceptions, direction. Where a rule matters, enforce by a linter-like code check, not by text.

---

## 2611.06049 — Reglos: A Self-Evolving Personal Memory Agent with Recursive Self-Improvement
v2, 21 Nov 2026. READ: partly — abstract, section 3 (design) in most parts, results 4.1, 4.3, 4.4 key paragraphs, discussion, conclusion; tables and appendix not read.

- What it is: a chat-memory system (not coding). Inner loop: per-user append-only record of facts; outer loop: a coding agent proposes patches to the harness (the program that turns memory into model context) from failure traces; a critic from a second model family screens each patch for benchmark gaming; a patch is accepted only if it improves validation questions AND holds on two other benchmarks, then is tested on users the loop never saw.
- Memory design details: messages buffered then extracted; secrets (keys, card numbers) masked before any model sees the text; each candidate compared with stored facts in one batch call -> new / already known / replaces older / adds detail. "A fact's text is never rewritten": a change of mind closes the old fact's validity and keeps it; two times per fact (when it holds, when learned); source message ids; perspective (user's belief / objective fact / assistant said). A request to forget expires matching facts and is itself recorded as a tombstone, shown to the model with the rule never to rely on it. Users can inspect, correct, delete, undo. If adjudication fails every candidate is kept as new ("a model error can duplicate a fact but never lose one"). Exact normalised match needs no model call. Nightly "Dream" pass rewrites the profile from current facts.
- Numbers: PersonaMem-v2 67.7% with Qwen3.8-27B (13.9 points above the strongest competitor, 18.4 above the same model reading the full history); 62.1% with GPT-5.6 Luna; LongMemEval-S 84.0% / 87.2%. The memory-use POLICY text alone lifts every baseline by 3 to 6 points. Outer loop: harness from 54.2% to 60.7% on 1,317 validation questions in four accepted steps; largest single gain from a revised policy "that treats memory as incomplete and keeps sensitive identifiers private". Forgetting bug: "please forget that I take sertraline" was stored as an emphasised memory (0 of 9 cases right); with tombstone + policy line 8 of 9. Final patch: 67.7% vs 63.4% on test; forgetting questions 64.4% -> 78.1%; private-data questions fell 91.8% -> 88.1%; costs 4.5 more model calls per question.
- Cost: writing a 32k-token history to memory costs about 225k–260k task-model tokens (about 7.5× the history).
- "The largest share of the memory-related errors we traced are decisions the reader makes with the evidence already in view."
- Limits: benchmarks with multiple-choice questions and synthetic personas; one model writes memory for all systems; improvement loop learned from benchmark failures, not from users (using user corrections/deletes/undos as failure traces is named as the next step).
- For the adapt layer: copy the record discipline — append-only, validity intervals instead of overwrite, provenance ids, tombstones for "forget", undo, mask secrets before any model call, fail-safe that never loses the person's statement; and the acceptance gate for self-changes (must help beyond the cases that prompted it, on held-out people; second-model critic). Caution: memory writing is expensive (7.5× tokens); most errors are in using evidence, not retrieving it (same lesson as TellOnce's access–compliance gap).

---

## 2608.09168 — From Relevance to Execution Utility: Reward-Aware Dynamic Execution Gating for Skill-Based LLM Agents (RADEG)
v1, 10 Aug 2026. READ: partly — abstract and the main result paragraph; method, motivating study and tables not read closely (text extraction of this paper was fragmentary).

- What: a small learned gate between skill retrieval and execution that predicts whether running the agent with a retrieved bundle of skills is worth it. Training data made by local perturbation of each bundle (delete / add / replace one skill) and re-running the same query, so the effect of the bundle is separated from task difficulty. Only a logistic head is updated online from verifier feedback.
- Numbers: 288 collected rollouts (query-level held-out). At 20% execution budget the gate keeps 40% of total reward vs 15% for a relevance gate and 19% for random; at 40% budget 61% vs 40% and 41%. Mean AUROC about 0.744 (0.730 without bundle semantics); feature-group differences are within split variability. Execution model in a robustness test: DeepSeek-V4-Pro, bundles of 8 (or 7) skills.
- Limits: tiny data (288 rollouts); benchmark verifier reward; no people. Relevance ranking was no better than random as a gate here (15% vs 19%).
- For the adapt layer: "relevant" is not "useful" — a skill's worth must be learned from outcomes, and the paired design (same query with and without one skill) is the right way to measure one skill's contribution. A small local logistic model updated from outcome feedback is a plausible, cheap mechanism for switching skills on/off, but the evidence is thin.

---

## 2608.19993 — Optimal Skill Selection for LLM Agents with Provable Bicriteria Guarantees (BPS)
v2, 28 Sep 2026. READ: partly — introduction, contributions, model description, headline results; proofs, algorithm and experiment tables not read.

- What: treats skill selection as choosing a SET under a token budget: benefit with diminishing returns per capability (submodular) minus a linear per-token penalty. Algorithm "Best Prefix Selection" with a (1−1/e, 1) guarantee on the fitted objective. Capability supply/demand vectors learned from pass/fail execution records.
- Numbers (controlled testbed built on BigCodeBench with private APIs reachable only through skills; executor Qwen3-32B; 31 skill documents, 5 capabilities, 5,204 measured task–set pairs): skills covering only one of two needed capabilities -> 0 success; complementary pair -> 93%. After coverage, a redundant skill costs 225 more tokens for +1 point; a "semantically related but task-irrelevant" skill LOWERS success by 12 points. On held-out tasks BPS sets reach 0.65 success vs 0.60 for the executor's own selection and for a fine-tuned retriever, which use 28% and 36% more tokens; released routers/retrievers reach 0.22 or less. Fitted supplies recover human capability labels with AUC 0.996. Cited: "even curated skills push success below the no-skill baseline on 13 of 87 benchmark tasks"; Codex allots skill metadata at most 2% of the context window.
- Limits: synthetic testbed where skills are strictly necessary; one executor; small library (31).
- For the adapt layer: supports switching OFF look-alike skills that the person's tasks do not need (−12 points from one irrelevant look-alike agrees with 2601.04748's confusability result), and counting token cost per active skill. The model's own selection was already near the optimum (0.60 vs 0.65) — so the gain from a clever selector is modest; the larger win is removing harmful near-misses.

---

## 2607.18785 — SkillSight: Calibrating Generic Content Bias for Skill Retrieval
v4, 21 Dec 2026. READ: abstract and figure caption only of the full text (main results sections not read for lack of time).

- What: a training-free reranker for skill retrieval. Observation: different skills share much boilerplate in their descriptions (inputs, conditions, usage notes — e.g. "Image Resize" vs "Image Crop"), and this shared background makes them look alike to a retriever. The method estimates the shared background from low-IDF tokens and removes it from both the embedding similarity and the keyword score.
- Numbers (from the abstract): Recall@10 up to +20.21 points over the original dense retriever on SRA-Bench / SkillBench-Supp; up to 1,248 times faster than dense + reranker; end to end, best across three agent models and up to +4.97 points over letting the LLM select.
- Limits: not read; retrieval benchmarks, not people.
- For the adapt layer: confirms the confusability mechanism of 2601.04748 from another side — shared boilerplate in skill descriptions causes mis-selection. Practical: when judging whether two skills are near-duplicates, compare what is distinctive in their descriptions, not the boilerplate; a local IDF-based overlap score needs no model.

---

## 2608.02880 — Field-Aware Agent Skill Retrieval
v3, 1 Sep 2026. READ: abstract and first introduction paragraph only.

- What: retrieve skills by scoring name, description and body separately (sparse and dense each), then combining with uniform weights or a small learned MLP, instead of one concatenated document.
- Numbers (abstract): field-aware MLP 77.95 Recall@10 on SkillRet and 83.78 Recall@10 on SRA-Bench, above the concatenated learned baselines; "the advantage grows as the skill bank becomes larger". Baseline values: not found (not read).
- For the adapt layer: minor. If the layer ever ranks skills itself, keep name / description / body as separate fields. The claim that self-growing skill banks help "especially when similar tasks are repeated later on" matches 2608.10319 (≥6 related sessions).

---

## 2611.01701 — Just-in-Time Skill Retrieval via Long-Horizon State Tracking (JitSkill)
v1, 1 Nov 2026. READ: abstract, introduction and motivating-study paragraphs only; method partly; result tables not read.

- What: choose skills during the run, at each decision point, from a tracked task state (a short structured record: goal, interfaces already called, failures seen, plus learned latent state tokens) instead of once from the first prompt. Needs a trained projection; executor frozen.
- Numbers: "a 20.6% relative improvement over the strongest baseline on SkillsBench" (also ALFWorld and τ2-Bench; absolute values not found). Motivating study: re-retrieving at each step from local context alone improved task completion by 2.9 and 5.6 points on two sets but LOWERED it by 2.1 on a third; appending the full history to the retrieval query lowered Hit@3 from 0.385 to 0.346; a short structured record did better than both.
- For the adapt layer: the task kind seen in the first prompt is not enough to decide which skills are needed later; but naive re-selection from the latest context is unreliable too. A compact state record (goal, what was tried, what failed) is the useful key. For a first version this argues for coarse on/off per task kind plus letting the agent's own skill loading work, not a custom mid-run retriever.

---

## 2611.40089 — Losing and Reclaiming Control: How People Describe Control Breakdowns in Public AI Coding-Agent Incidents
v1, 29 Nov 2026. READ: partly — abstract, introduction, related work, concept model and the whole method; the per-case findings and design-requirement sections only via the abstract.

- Measured: qualitative critical-incident analysis by ONE researcher. 1,161 public GitHub issues from Claude Code (382), Codex (339), Gemini CLI (440) ranked by a script; 106 screening decisions; 30 reconstructed episodes (Claude Code 14, Codex 12, Gemini CLI 4). Purposive sample: "the counts describe these episodes, not how often such failures occur".
- Findings: in 3 of 30 a hard control the person understood correctly did not hold (e.g. Gemini CLI listed 14 deny rules as active yet the agent deleted a branch twice — rules loaded but not applied to shell commands). In 17 of 30 the control existed and worked as built, "but what it covered, or which part of the agent enforced it, was not visible to the person" (e.g. Claude Code rules in a subdirectory loaded only when a file was opened through one tool; edits through shell commands never loaded them). No report describes noticing before the action began; in 16 episodes the person noticed only after damage. Stopping halted the next step without leaving a state the person could trust.
- Concept: the "perceived control contract" — people merge signals of very different strength (a code-enforced rule, a written instruction the model may ignore, an interface label, past habit) into one boundary. Failure stages: instruction, permission, interface, executor, saved state, recovery.
- Design requirements proposed: "show where a permission applies, make the result of stopping visible, and state which state a recovery restores."
- Limits: one coder, well-documented incidents over-represented, categories not saturated, no frequencies.
- For the adapt layer: directly relevant to "off by default, local, checks run by code". The layer must say for each rule HOW it is enforced — text the model may ignore, or a hook that code runs — and WHERE it applies (which tools/paths trigger it), and must never show a rule as "active" when the enforcing path does not cover the action (e.g. a check on the Edit tool that a shell edit bypasses). Its own on/off switch and undo must leave a state the person can verify (what was changed, what is restored).

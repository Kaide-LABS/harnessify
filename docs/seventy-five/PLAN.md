# Seventy-five percent: the plan

Written 2026-12-25. Nothing is built and nothing here is measured on real work. Numbers marked MODEL come from `raw/model.py` (output: `raw/model_output.txt`), a paper model of synthetic conversations tuned to EVIDENCE.md section A; it prices every token where it is stored, read again or written, and includes the cheap model's bill, failed hand-overs, extra steps after a restart and pauses. Numbers marked RUN come from the KStack run in `runs/07f30e14-90e2-4433-9988-97e1a75281e8/` (section 11). Papers: only search extracts could be read here, except Delegent (see FINAL_REPORT.md).

## 1. The answer in short

- **75 percent on all work is not reachable with this design.** After the research the design is smaller (section 11), and MODEL gives 14 / 46 / 57 percent in a bad / likely / good case on all work and 7 / 39 / 52 without the largest session. Before the research the full list of parts gave 20 / 54 / 69.
- **50 percent is at the edge of the likely case** and needs either the parts the research left "not yet proven" to pay after all, or the one lever outside the design that has a measured figure: a lower effort setting with a second try at high effort when the tests fail (the provider's own figures: 0.17 against 0.29 dollars per task at an equal or better pass rate, section 11).
- **75 percent is reachable only on long conversations** (120 requests and more: 76 percent in the good case with all parts, 62 likely), and only if a restart from a note loses nothing. That is not proven anywhere; published results are mixed.
- In the bad case some parts cost money, the cheap reader among them.
- About half of the likely saving needs **no building at all**: two settings (section 3, rivals).
- The cheap reader, the owner's fixed principle, is worth 4 to 9 points on the bill by itself, and the provider's own test of exactly this set-up (a strong leader with Haiku 5.5 helpers, 134 coding tasks) found 32 percent less cost per attempt WITH about 4 points fewer tasks passed. So the principle can not be taken as safe: it must be shown here that exact lines copied by code keep the results equal. Its lasting worth is as the memory that short conversations restart from.

## 2. The combined design

One sentence: **the strong model works in short conversations that start from a small stable start, a note and exact lines; everything long-lived lives outside, in the index, kept by code and the cheap model.**

| Part | What it is | Who does it |
|---|---|---|
| A. One model per conversation | a change of model inside a conversation is asked about or refused; the other model starts as a helper from the note | a hook (Claude Code: `PreModelSwitch`) |
| B. Short conversations | (how: headless, a new call from the note; in the interactive agent, compaction at 100,000 with the note handed to the summary by the `PreCompact` hook, or the user's `/clear` after which the `SessionStart` hook puts the note in; no hook can end a conversation by itself) restart at the end of a sub-task, after a long pause, between planning and building, when more than `(K - 1) x S / (H - S)` requests remain, with K = store price / read price of the model and store time in use (40 for Opus 5.6 with the one hour store, 25 with five minutes), S = note plus text to find again, H = the conversation without the fixed start; never when S is not smaller than H. The first form in BRAINSTORM.md (`40 x S / C`) was too eager; the run corrected it | code decides, from the price table |
| C. The running note | files touched with hashes, decisions and the user's rules word for word, state of the checks, evidence ids; written all along from the stream of events, always from the original record and never from the previous note; the full record stays searchable and the note says so in one line. At most 10,000 characters if it enters through the `SessionStart` hook | code for everything exact; the cheap model only for the few sentences of narrative |
| D. Output of checks cut. NOT YET PROVEN, not in the first building | (hook: `PostToolUse` may replace a tool's output before the model sees it) pass is one line; failure is names, first message and an id for the full log | code; a cheap checker where code can not tell |
| E. Cheap readers | helpers on the cheap model through the agent's own helper setting, no relay (Claude Code: the helper model variable with its forcing variable, forks off; a definition with `model: haiku` alone can be overridden by the leader per call); 150 words back; the cited lines copied by code with id, path, range, hash | cheap model and code |
| F. The index as hash map | findings by key = the normalised question alone (the run's red team showed that a key that contains the file hashes can not be looked up by someone who has only the question); the file hashes are stored with the finding and it is valid while they hold; exact key first, similar key only as a candidate | code |
| G. Ids. No bytes twice: NOT YET PROVEN. Edits by id: LEFT OUT of the first building | (hook: `PreToolUse` may refuse a read and its reason is shown to the model) the same bytes never sent twice in a conversation; edits point to id and line range and are refused if the hash changed | code |
| H. Small stable start, and a checker for silent breaks | fewer tools by name, nothing that changes in the start; per request: tokens read from store against tokens that should have been | settings and code |
| I. Several steps in one turn | asked for in the instruction; the pack tool takes several questions | instruction |
| K. Easy jobs and effort, cheap first (from the scout spec and the run) | a whole job with a check runs first on the cheap model, or on the strong model at low effort, in its own conversation; when the check fails it goes up | code decides by rule; the check protects the result |
| J. Cheap model types. LEFT OUT | only blocks of about 1,200 tokens and more, or the same change at many places written once as a script; checked by tests | cheap model, code |

It works with any provider because nothing depends on one provider's cache marks: the start is kept stable, text is only appended, and rule B reads the price table. Where storing is free the rule restarts sooner.

## 3. What each part adds (MODEL)

Parts added one after another; each acts on what the earlier ones left, so nothing is counted twice. Percent of money saved, all work / without the largest session. First the full list of parts as it stood before the research, then the smaller design after it.

| After adding | Bad | Likely | Good |
|---|---|---|---|
| A one model per conversation | 6 / 7 | 11 / 10 | 12 / 11 |
| B + C short conversations from a running note | 13 / 6 | 35 / 26 | 41 / 31 |
| D output of checks cut by code | 17 / 10 | 40 / 32 | 46 / 39 |
| E + F cheap readers, exact lines, no bytes twice | 12 / 5 | 44 / 37 | 55 / 48 |
| D with a cheap checker | 14 / 7 | 46 / 40 | 57 / 51 |
| G edits by id | 15 / 8 | 48 / 41 | 59 / 53 |
| J cheap model types large blocks | 14 / 7 | 48 / 41 | 59 / 53 |
| I several steps in one turn | 15 / 8 | 48 / 42 | 60 / 54 |
| H smaller fixed start | 20 / 14 | 54 / 49 | 66 / 62 |
| five minute store price where there are no pauses | 20 / 14 | 54 / 49 | 69 / 66 |

Each part alone, likely case: A 10; B + C 30 (20 without the largest session); D by code 7; E 7; cheap checker 9; G 1.4; I 6.5; H 8; J 0.8; the cheap model typing every edit minus 0.1.

**The design after the research** (parts D, G and J and the cheap checker left out; section 11 says why):

| After adding | Bad | Likely | Good |
|---|---|---|---|
| A one model per conversation | 6 / 7 | 11 / 10 | 12 / 11 |
| B + C short conversations from a running note | 13 / 6 | 35 / 26 | 41 / 31 |
| E + F cheap readers, exact lines | 8 / 0 | 39 / 31 | 49 / 41 |
| I several steps in one turn | 9 / 1 | 40 / 32 | 50 / 42 |
| H smaller fixed start | 14 / 7 | 46 / 39 | 57 / 52 |

In the bad case the cheap reader LOWERS the saving (17 to 12): reports that are not believed are paid for twice. The cheap model's own bill is 2 to 6 percent of the new bill in every case; it reads 400 to 550 million tokens for it. So tokens rise while money falls; tokens of the strong model fall by about half.

**Rivals that need little or no building (likely case):**

| Rival | Saving |
|---|---|
| The agent's own compaction set to 100,000 tokens instead of the default near 367,000 (one setting) | 22 / 12 |
| That setting plus no change of model | 27 / 19 |
| A person who starts a fresh conversation from a note | 30 / 20 |
| Delegent's method alone (cheap model reads and checks) | 15 / 19 |
| The agent's built-in helper | no saving expected: it runs on the leader's model unless set otherwise (documentation) |
| The plain cheap agent | not modelled: 40 times cheaper per token; whether it finishes the job is the question. Delegent's small models alone solved almost nothing; Haiku 5.5 alone is untested here |

The whole design must beat the second row by a clear margin to be worth building. In the model it does: 54 against 27.

What differs from the owner's earlier paper model (EVIDENCE B: up to 83 / 79): this model charges for the hand-over itself (each one is a request of the strong model), for notes, finding again, failures and the fixed start on every request, and it finds that typing is worth almost nothing, because an ordinary edit is a few hundred tokens. Both are models. The free replay (phase 0) decides.

## 4. Where 75 is reachable and where not

With all parts of the first list; after the research each figure is about 8 to 12 points lower.

| Kind of work | Share of the plain bill (MODEL) | Bad / likely / good |
|---|---|---|
| Conversations of 2 to 14 requests (questions, small fixes) | 7 | 10 / 38 / 60 |
| 15 to 39 | 12 | 8 / 37 / 59 |
| 40 to 119 | 23 | 4 / 44 / 63 |
| 120 to 999 | 23 | 28 / 62 / 76 |
| 1,000 and more | 36 | 32 / 63 / 73 |

- **Reachable:** long sessions with many sub-tasks, pauses and changes of model; review of a given change (PAPER 2612.02273: 45 to 83 percent on code review); work where one finding is reused many times.
- **Not reachable:** short jobs. Their bill is the fixed start, the text the strong model must really see, and its own thinking. Published results for a Claude leader on such tasks are 13 to 31 percent.
- **Not reachable for a user who never changes model and never pauses:** 11 to 20 points of the saving are this owner's habits.

## 5. What must be true

1. After a restart the strong model does not read again more than about 2,500 tokens per restart on average and jobs finish as before. If not, B falls to the bad case and the design to about 25 percent. **This is the riskiest assumption and is tested first.**
2. Most of the 13.5 points from changes of model are avoidable (chosen, not forced by the provider).
3. A Claude leader believes a report with exact lines and does not read the files again (our pilot says it does read again; Delegent's leader took 13 turns instead of 18), AND results stay equal (the provider's own test with Haiku 5.5 helpers lost about 4 points).
4. The fixed start really weighs about a tenth of the bill (MODEL) and not 0.2 percent (our own test of switching off tools). To be settled from the records.
5. Prices keep their shape: storing 25 to 40 times a read, the cheap model 40 times cheaper. A provider that makes storing free removes about a third of the saving and of the problem.

## 6. What can be reused

| From | What | Licence | Duty |
|---|---|---|---|
| This repository | `hfy pack` and `hfy fetch` (exact lines, OK / MOVED / STALE, ids, hashes); the hooks of the writing limit | Apache-2.0, own | none |
| KStack | reading Claude Code's session records with usage per message (`src/osa/tokens.ts`); output trimming (`src/trim/`); roles and models per seat | Apache-2.0, own | none |
| castorini/delegent | the idea of the instruction and of the helper setting; no code now; the relay only if a non-Claude helper is wanted later | Apache-2.0 with NOTICE | if code is taken: licence text, NOTICE, statement of changes |
| Claude Code | helper definitions with `model: haiku`, `PreModelSwitch` and `PreCompact` hooks, the compaction window setting, cost per run in its JSON output | product, documented settings | none |
| CACHELINT (PAPER 2610.34817), TurnCost tool (PAPER 2610.15093) | a checker for cache breaks; a re-scorer of recorded runs | not checked: could not be opened | check before use |
| CodeRankEmbed, 137M parameters | plain-word search without a model call, if speed is wanted | MIT (from its model card, search extract) | keep notice |

## 7. What changes in what exists

- **The search (`hfy`):** nothing in the ranking. New: a `findings` table (key, answer, evidence ids, file hashes, source, status) read by `pack` before ranking; `pack` accepts several questions; `fetch` answers "you hold E17" when told which ids the conversation holds, and returns only the changed part after an edit. The plain-word gap (17 of 72) is left to the cheap reader, whose answers enter the table.
- **The writing limit:** stays as it is and stays off by default. MODEL: code written is 4 percent of the bill; a limit on it can save at most a point or two. Its hooks are the place to add the one-model rule and, if it is ever built, the one-line form of passed checks.
- **The scout spec (`plan/scout-spec`, `docs/scout-spec/`):** its FINAL_REPORT.md and SPEC.md arrived at 10:00 UTC on 2026-12-25 and were read after BRAINSTORM.md was committed and after the KStack run here.

  *Where we agree.* The money is in storing and reading conversations again, not in finding code, so short conversations come first and the scout last (it gives the scout 3 points likely; this model 4 to 8). Findings are matched by the exact normal form of the question or not at all. Nothing already in a conversation is edited. The same free settings are the rivals in every test. Its restart rules count the fixed start and extra requests and are more careful than the first rule here; they should be taken as they are.

  *Where it is stricter and right.* Only checked code reaches the strong model, never the scout's words. The provider's own result (4 points fewer passed with Haiku helpers) and the risk of instructions planted in comments speak for that. Part E here changes accordingly: pointers and exact lines, with at most one line of the reader's words per pointer, and the paid test compares both forms if money allows.

  *Where we differ.* (1) Its likely figure is 24 percent, this plan's 46 (39 without the largest session). The gap is not explained by one input. That spec lets only 60 percent of useful restarts happen, because a person must agree to each; put into this model (two restarts in five refused and made 40,000 tokens later) that costs only 2 points. The rest comes from how the sums are built: that spec scales the owner's earlier paper estimate of the restart gain by adoption and loss and subtracts what the agent's own idle shortening may already save; this model prices requests one by one and also counts the smaller fixed start and several steps per turn (7 points together), which that spec leaves out. Neither is a measurement, and the two together give the honest range for the likely case: a quarter to under a half. The free replay settles it. (2) It has a part this plan lacked: whole easy jobs on the cheap model, with a check and one short review by the strong model (11 points likely, 26 good). That is the same family as the effort setting of section 11: try cheap first, go up when the check fails. It is the only part in either document that can move the average, and it belongs in the combined design as part K. (3) Its free step "a helper file named Explore with `model: haiku`" is not enough: the leader can override a definition per call; the forcing variable is needed.

  *What must change in that spec for 75 percent.* Its own good case is 48, so no wording change reaches 75; these would move it furthest: (a) restarts that do not wait for a person: a driver for unattended work, and for the interactive agent the agent's own compaction at 100,000 tokens fed with the note, so that adoption goes from 0.6 towards 1; (b) the easy-jobs path widened into a ladder (low effort, then high effort; cheap model, then strong), wherever a check exists; (c) the share of money in jobs with a check measured first, because that share, not the scout, sets the ceiling; (d) the helper model forced by setting; (e) the index's findings used as the note's memory with the full record searchable, which is where the layer earns its place. Even so 75 stays limited to long conversations and to batches of easy jobs with tests, the same two kinds of work that spec names for 50.

## 8. Build order

Each phase is useful alone, has a pass mark fixed now and a stop line.

| Phase | What | Size | Pass mark | Stop line |
|---|---|---|---|---|
| 0 | Free replay over the recorded work files (section 9) | 2 to 3 days, no model | the replay, with the bad-case costs for notes and finding again, shows 35 percent or more on all work AND 25 or more without the largest session | under 20 without the largest session: give up 75, restate the goal as what the replay shows |
| 1 | Settings only: compaction window 100,000; a hook that asks before a change of model; helper files on the cheap model with the instruction | 1 day | first paid test passed (section 9); on the owner's real work two weeks cost at least 20 percent less per finished job than the two weeks before, no more jobs redone | the paid test shows the leader reading again after reports in more than half of the hand-overs: rewrite the instruction once, then stop E |
| 2 | Only if phase 0 shows 3 percent or more for it: passed checks as one line (failures untouched); no bytes twice | 3 to 5 days | stored tokens from commands and repeated reads down by half in a replay of new records; no hidden failure in 200 cut outputs | a hidden failure that code can not exclude; published tests of output cutting mostly found higher cost |
| 3 | The running note and restart by rule | 1 to 2 weeks | blind test of restarts (section 9): jobs finished equal, re-reading after restart 2,500 tokens or less on average; then 10 more points than phase 1 on real work | re-reading above 8,000 tokens or any lost constraint that changed a result in 20 restarts: keep the 100,000 setting and stop |
| 4 | Findings in the index (with the scout spec) | by that spec | a finding from an earlier session is used without a model call in at least 20 percent of jobs; none stale | under 5 percent after a month |
| 5 | Smaller fixed start; the replay figure for old text stored again without a known reason | 1 week | 5 points together on real work | under 2 |
| 6 | Cheap model types large blocks; edits by id | not planned; reopened only if phases 1 to 5 end above 55 percent and code written is then above 10 percent of what is left | tests pass at first try in 80 percent | else never built |

## 9. Proofs: free first, then the smallest paid tests

The exact form of the replay and of paid test 1 (data shapes, scenarios, validity of a run, pass marks, stop lines, and 14 further conditions from the red team) is the run's spec, `runs/07f30e14-90e2-4433-9988-97e1a75281e8/spec/PHASE_1_SPEC.md`; where this section and that spec differ, the spec holds. The marks were fixed on 2026-12-25 before any replay or paid run; they were chosen after the owner's bill shares were known, so a replay that passes on the same records is not an independent confirmation.

**Free replay (phase 0), riskiest first.** Input: the 372 work files (they stay with the owner; the script reads usage per request and never prints content). Output: one table per question.
1. Restart by the rule: for each conversation, the bill if it had restarted by rule B with a note of 5,000 and 8,000 tokens and 3 and 6 requests of finding again; against compaction at 100,000.
2. Changes of model: how many, at what size of conversation, chosen or automatic.
3. Pauses: each priced three ways (store again, keep alive, restart).
4. Bytes sent twice: share of read tokens whose content hash was already in the conversation.
5. Output of commands: share of stored tokens; failures a filter would have hidden.
6. The fixed start: tokens and money per request; why 0.2 percent and 11 percent disagree.
7. Requests per job and how many steps already share a turn.

**Paid test 1: the hand-over without a relay (expected 180 dollars, cap 250, 5 per run).** Arms: (a) plain Opus 5.6 with the helper tool denied; (b) Opus 5.6 with the instruction and helpers on its own model; (c) the same with helpers forced onto Haiku 5.5, read-only. Same effort (medium), same store time, same fixed start, one pinned client version. Tasks: 12 real past fixes drawn by a fixed seed from this repository and KStack, the tests of the fix as the check; never `labels/v1`. 3 repeats: 108 runs, plus 24 single runs for two rivals (plain Haiku 5.5; the stock agent with its built-in helper), plus a smoke run of 3 tasks that is not scored. Money from the agent's own per-model totals, checked against the per-request records. Pass (all): money per correctly finished run of (c) at most 0.75 of (a), the upper bound of a paired bootstrap interval below 1.00, (c) solves no fewer of 36, no false citation reaches an edit, helpers start in at least 29 of 36 runs, the leader reads cited files again in at most half of the hand-overs. Stop: above 0.95, or 3 runs fewer solved. Between: "not yet proven". The cheap model is credited only with the difference between (c) and (b). My expectation, stated beforehand: between 0.70 and 0.90, so "not yet proven" is the likeliest outcome on short tasks; the test is still worth its price because it shows whether a Claude leader hands over at all and whether results suffer, which the provider's own figures say they may. Honest limit: 36 runs per arm show only large differences and can not prove "no worse"; that needs 125 pairs for a margin of 10 points and about 500 for 5.

**Paid test 1b: effort, the rival outside the design (about 40 dollars, cap 60).** The same 12 tasks, 3 repeats, two arms beside (a): Opus 5.6 at low effort; and low effort with a second run at high effort when the tests of the task fail. Pass: the second arm costs at most 0.70 of (a) per correctly finished run and solves no fewer. If it passes it is a setting, not a product, and it lowers what the rest of the design must still deliver.

**Paid test 2: restart from the note (about 60 dollars, cap 100).** 20 points taken from real long conversations where a sub-task ended. Each is continued twice with Opus 5.6: with the whole conversation, and from the note alone. A judge on another model, blind to which is which, and the tests say whether the next sub-task was finished equally. Counted: tokens read again in the first five requests. Pass as in phase 3. This test comes before any building of phase 3: the notes for it are made by hand with the planned form.

**Paid test 3: the whole against the rivals (about 300 to 500 dollars, cap 600), only after phases 1 to 3.** 6 long jobs of 150 requests and more with pauses, 2 repeats. Arms: plain Opus 5.6; plain Haiku 5.5; Opus with its own compaction at 100,000 and no change of model; a person's method (fresh conversation per sub-task from a hand note); Delegent's method (instruction and cheap helpers only); the design. Pass for the 75 claim on long work: the design at most 30 percent of plain Opus per finished job (5 points of slack), jobs finished equal. Pass for 50: at most 50 percent and at least 15 points better than the settings-only rival.

## 10. Delegent

Source read as text at commit aff89e46 (cloned outside this repository, nothing installed or run). The full table and the six answers are in BRAINSTORM.md section 5; in short:
1. **Take the idea, not the code.** The instruction (in our own words: `INSTRUCTION_DRAFT.md`) and the use of the agent's own helper setting. Leave the relay, the ledger's cost formula (no price for storing, helpers' cost never counted, only the leader's rows) and the loose quote check (word overlap of a third, advisory); ours copies exact lines by code.
2. **Why only 31 percent with a Claude leader:** it already works in 18 turns; helpers took it to 13. MODEL prices its method with a Claude leader at 31 percent without the price for storing, 30 with it, 27 with Haiku's bill; on long work 43, and 74 only if turns fell as with the GPT leader. Pricing the storing barely changes its result; the number of turns decides.
3. **Which is closer to the owner's work:** the long conversations. There its method is the smaller lever (15 to 19 points) and restarting the larger (30).
4. **For and against the owner's additions:** nothing against the index, code before a model, or restarts (not tested there). Against the cheap model typing: its instruction keeps all edits with the leader, the small models alone solve almost nothing, and the 2B helper edited files in 9 of 50 tasks although told not to. Here "helpers do not edit" is enforced by the helper's tool list.
5. **No relay is needed**; paid test 1 is the test.
6. Licence duty arises only if code is copied: licence text, NOTICE, statement of changes.

## 11. What the KStack run added

Run `07f30e14-90e2-4433-9988-97e1a75281e8`, spec only, full level: 24 research topics, 107 documentation sources, an independent check (55 claims, 3 contradicted, 2 unsupported, 9 not verifiable), a second architecture (kept the planned one), 7 added requirements from the implication review and 14 from the red team (1 critical, 10 high). Everything it found about papers is from search extracts, because the paper sites were refused; its own academic search stage reported "no papers found", which is wrong and was flagged by its own check.

What changed in this plan because of it:

| Part | Verdict of the run | Why | Change here |
|---|---|---|---|
| A one model per conversation | keep | each model has its own store (documentation, opened) | none; size comes from the replay |
| B + C short conversations from a note | not yet proven | FOR, opened: the provider's own test of one long session cost 0.729 dollars without compaction, 0.272 with compaction at 150,000 tokens, 0.082 at 90,000 and 0.075 at 50,000. AGAINST, extracts: lowering Claude Code's compaction point made 13 of 15 tasks dearer in one study; summaries by a small model lost up to 20 points in another; a note alone answered 22 to 35 percent of questions about the earlier work, and 81 to 94 percent when the full record stayed searchable with one line telling the agent to search it | the note is written by code where exact, always from the original record, and the record stays searchable (table in section 2); the restart formula was corrected |
| D output of checks cut | not yet proven | output is already capped by the agent; one tool's change log lists five releases in which filters hid real errors (opened); most independent tests found higher cost per solved task (extracts) | out of the first building; only passed checks as one line, and only if the replay shows 3 percent |
| E cheap readers | not yet proven | AGAINST, opened: the provider's own figures, Opus 5.5 with Haiku 5.5 helpers on 134 coding tasks: 32 percent less cost per attempt, about 4 points fewer passed, no better than a lower effort setting; its guidance for this model family says not to hand verification to helpers. FOR: where work is larger than one context, a third less at the same score | the cheap checker is dropped; the reader stays and is tested first, with "no worse" measured; helper model must be forced by setting |
| G ids | not yet proven / leave out | edits by line or hash need a new tool; published savings are the authors' own; extracts report 8 to 38 percent higher cost and damaged files when lines shift | edits by id left out |
| H small stable start | keep | measured sizes of tool definitions are small; one study: 16,581 against 829 fixed tokens with success within 5 points | kept equal in all test arms |
| J cheap model types | leave out | no opened source shows it pays; MODEL under 1 point | left out |
| A fork as reader instead of a note | not better | a fork runs on the leader's model at the leader's price | not used |
| The provider's own compaction and context editing | useful rival | compaction can be set as low as 50,000 tokens on the API; editing old tool results breaks the store and added 73 percent on a short run | "own compaction at 100,000" stays the rival to beat |
| Effort | new, outside the design | provider's own figures on one benchmark, Opus 5.5: low 87.4 percent solved at 0.11 dollars, medium 92.8 at 0.21, high 95.3 at 0.29; low with a second try at high about 97 at 0.17. Needs a check that detects failure | paid test 1b |
| The untouched part | named | the strong model's own writing and thinking: one of its output tokens costs as much as 100 tokens read from store. If that floor is above 25 percent of the bill, 75 percent is impossible on that work; the replay prints it | stop line in phase 0 |

**Cost of the run.** Priced from the session records at list prices: Sonnet 5.6 18.19 dollars (274 requests), Fable 5.2 11.97 (19), Opus 5.6 7.69 (14), Haiku 5.5 0.02 (4, the agent's own background calls): 37.87 dollars in all, under the limit of 75. Two cautions: Fable's price is not in EVIDENCE.md and was taken as twice Opus, which fitted the one probe call within 2 percent; and the research says output counts in session records can be placeholders, so the figure is a lower bound.

## 12. Read once as a hostile reader

What a hostile reader said, and what was changed.

1. *"54 percent comes from a model its author tuned; the likely case is a guess."* True. Repair: the model's totals are nowhere used as a promise; phase 0 replaces them with the records before anything is built, and its pass mark uses the bad-case costs for notes.
2. *"Your first paid test can not tell you much."* The first draft had one pass mark and no middle. Repaired with the run's spec: pass at 0.75, stop above 0.95, "not yet proven" between, the cheap model credited only against the arm with helpers on the strong model, and my expectation written down beforehand (0.70 to 0.90).
3. *"Twelve tasks can not show that results are no worse."* True. With 36 runs per arm a fall from 90 to 80 percent solved can not be told from chance. Repair: the plan says so; a quality claim worth the name needs about 100 paired tasks, 1,000 dollars or more, and is the owner's decision (FINAL_REPORT.md).
4. *"Before and after on the owner's real work is not a test."* True; it is kept as a sign only, and no claim rests on it.
5. *"Nobody can restart a conversation of the interactive agent from outside."* Checked in the documentation: correct, a hook can not. Repaired in the table of section 2: the automatic path is the agent's own compaction at 100,000 with the note given to the summary; the full restart needs one keypress of the user, or the headless mode.
6. *"Refusing a change of model does not stop the automatic ones."* Checked: the hook sees only switches that the user or a client asks for. If phase 0 shows that most of the 13.5 points are automatic fallbacks, part A is worth far less; the replay item was added for that reason.
7. *"The saving is this owner's habits."* 11 to 20 points are (changes of model, pauses). It is reported apart in section 4.
8. *"The cheap reader, the fixed principle, is worth 7 points; why build an index for it?"* Because the note and the reuse across sessions are made of its records; alone it does not pay for much. If phase 3 fails, phase 4 should be reconsidered, and the plan says so in its stop lines.
9. *"Tokens rise."* Yes: the cheap model reads several hundred million tokens. Money is the score; both are reported.
10. *"After the research your own design no longer reaches 50 in the likely case, and you still call 50 likely."* Repaired in section 1: 50 is at the edge, 46 likely on all work and 39 without the largest session, and the plan now names what would have to go right.
11. *"The best-measured saving in your whole document is a setting of the provider (effort), not your design."* True, and it is now paid test 1b and a decision for the owner. It needs tests that detect failure, so it covers only work that has such tests.

## 13. Knowledge graph (the owner's question of 2026-12-25)

Asked in `OWNER_QUESTION_KNOWLEDGE_GRAPH.md`, which appeared on this branch during the work. No second KStack run was made for it; the tools were looked up by web search and their READMEs (opened where marked). MODEL figures: `raw/graph_points.py`, on top of the design after the research, nothing counted twice.

**Answer: only for one part.** A graph is worth building as links between the keys the index already has, and its money is in the note for restarts, not in finding code. As a separate product: no.

| Kind | Which cost it can lower | Points on top, bad / likely / good (all work) | Verdict |
|---|---|---|---|
| 1. Map of the code by plain code (calls, imports, tests, definitions) | steps of the leading model on "who calls this, what breaks": one answer instead of several reads | +0.4 / +0.5 / +0.6 | Yes, small, and mostly there already: `hfy` answers "what calls X" and "what does X do" from its index. Add "which tests touch this" and "what is affected", from the same tables. Low ceiling because in this design the reading is already with the cheap model, where a faster search saves almost no money |
| 2. Map made by a model (ideas, decisions, links between documents) | none that the bill shows | 0 or below (its building and upkeep are not even in the sum) | No. If ever, kept apart and marked as a model's guess, as the owner's earlier reading advised |
| 3. Memory graph of the work (jobs, decisions, files changed, what replaced what) | the size of the conversation and storing again, by making restarts lose less: fewer requests to find things again | +0.0 / +1.5 / +0.8 | Yes, as the running note's records, not as a graph database. Its real worth is larger than the points: the difference between the bad and the likely case of short conversations (13 against 35 percent) is the quality of the note, and this is what the note is made of |

Both together: +0.4 / +2.1 / +1.4 points. A graph does not lower typing, and it lowers storing again after a pause only through the note.

- **Cost and harm.** Kind 1 costs nothing to build beyond the index and is refreshed with it (only changed files). A wrong or old link in kind 1 sends the model to the wrong place once; the file hash shows it is stale. Kind 3 costs code and a few cheap-model sentences per sub-task. A wrong link there ("this decision replaced that one") is worse: a restarted conversation acts on it. So decisions are stored word for word with their source, and links are made by code from events (this commit changed these files), not guessed.
- **Fit with the hash map.** Yes: a link is a row (from key, kind, to key, hash at the time). Evidence, finding, decision and job records exist or are planned; "calls", "tests", "changed by", "decided in", "replaced by" are five kinds of link between them. No graph engine is needed; the present SQLite tables carry it.
- **Evidence for.** One maker's own test with a strong Claude model on one architecture question in each of 7 repositories: 88 percent fewer tool calls, 62 percent fewer tokens, 44 percent less money, from about even on a small repository to 78 percent on a large one (README opened; measured by the makers). Another maker: 10 times fewer tokens and 2.1 times fewer tool calls against reading file by file, with answer quality 0.83 against 0.92 (own preprint; quality from a search extract). A code-and-test graph cut regressions from 6.1 to 1.8 percent with a small model (extract).
- **Evidence against.** An independent test of one of these tools: all tasks solved in both arms, 127 percent MORE tokens with the graph, because the graph was wrong or incomplete on half the tasks and the agent searched again (extract). A large controlled study: graph and embedding tools help small models most; stronger ones usually find the code with plain search (extract). Earlier research graphs raised cost per task (extracts). Memory graphs: one maker's own paper has the graph variant 1.5 points better at about twice the tokens; plain files did as well or better in two other reports (extracts). Graphify's 71.5 times compares with reading every file and is about 1 on a small library by its own example.
- **Reuse or build.** Build the links here; take ideas only. codebase-memory-mcp (MIT, C, active this month), codegraph (MIT, Rust and Node, has "impact" and "affected" commands; the closest model for kind 1), CodeNib (Apache-2.0, Python, preview), Graphify (licence not confirmed here; code by plain code, documents by a model), Understand-Anything (MIT; model-made summaries; its README carries a hidden instruction aimed at AI agents, a reason not to feed such sources to a model unchecked), Graphiti (Apache-2.0, Python; a memory graph built by a model, the opposite of what is advised here). None is in TypeScript on SQLite, and none should be a required part.
- **The cheapest test.** Free, inside phase 0: from the recorded work, count how often the strong model's next reads after an edit are the callers or the tests of what it edited, and how many requests such chains take. Drop kind 1 beyond what `hfy` has if these chains are under 3 percent of the bill. Kind 3 is tested by paid test 2 (restart from the note, 60 dollars): drop it if the note with links does no better than the note without.

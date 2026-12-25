# Seventy-five percent: the plan

Written 2026-12-25. Nothing is built and nothing here is measured on real work. Numbers marked MODEL come from `raw/model.py` (output: `raw/model_output.txt`), a paper model of synthetic conversations tuned to EVIDENCE.md section A; it prices every token where it is stored, read again or written, and includes the cheap model's bill, failed hand-overs, extra steps after a restart and pauses. Numbers marked RUN come from the KStack run in `runs/07f30e14-90e2-4433-9988-97e1a75281e8/` (section 11). Papers: only search extracts could be read here, except Delegent (see FINAL_REPORT.md).

## 1. The answer in short

- **50 percent is likely reachable** on the owner's kind of work. MODEL: 54 percent on all work, 49 without the largest session.
- **75 percent is not reachable on all work without luck.** MODEL good case: 69 on all work, 66 without the largest session. It is reachable on long conversations (120 requests and more: 76 in the good case, 62 likely) if the restart from a note loses nothing.
- In the bad case (notes that lose things, helpers that are not believed) the whole design saves 20 percent, 14 without the largest session, and some parts cost money.
- About half of the likely saving needs **no building at all**: two settings (section 3, rivals).
- The cheap reader, the owner's fixed principle, is necessary for the last third of the saving and is not sufficient for the first two thirds. On the bill it is worth 7 to 9 points alone. What it is needed for: it is what makes short conversations safe, because findings kept by key and hash are the memory that a restart reads from.

## 2. The combined design

One sentence: **the strong model works in short conversations that start from a small stable start, a note and exact lines; everything long-lived lives outside, in the index, kept by code and the cheap model.**

| Part | What it is | Who does it |
|---|---|---|
| A. One model per conversation | a change of model inside a conversation is asked about or refused; the other model starts as a helper from the note | a hook (Claude Code: `PreModelSwitch`) |
| B. Short conversations | restart at the end of a sub-task, after a long pause, between planning and building, when more than `store price / read price x (note + text to find again) / conversation size` requests remain (40 x ... at Opus 5.6 prices) | code decides, from the price table |
| C. The running note | files touched with hashes, decisions as short records, state of the checks, evidence ids; written all along from the stream of events, not at the end | code; the cheap model for the parts that need words |
| D. Output of checks cut | pass is one line; failure is names, first message and an id for the full log | code; a cheap checker where code can not tell |
| E. Cheap readers | helpers on the cheap model through the agent's own helper setting, no relay; 150 words back; the cited lines copied by code with id, path, range, hash | cheap model and code |
| F. The index as hash map | findings by key (normalised question, hashes of files); a finding is valid while the hashes hold; exact key first, similar key only as a candidate | code |
| G. Ids | the same bytes never sent twice in a conversation; edits point to id and line range and are refused if the hash changed | code |
| H. Small stable start, and a checker for silent breaks | fewer tools by name, nothing that changes in the start; per request: tokens read from store against tokens that should have been | settings and code |
| I. Several steps in one turn | asked for in the instruction; the pack tool takes several questions | instruction |
| J. Cheap model types | only blocks of about 1,200 tokens and more, or the same change at many places written once as a script; checked by tests | cheap model, code |

It works with any provider because nothing depends on one provider's cache marks: the start is kept stable, text is only appended, and rule B reads the price table. Where storing is free the rule restarts sooner.

## 3. What each part adds (MODEL)

Parts added one after another; each acts on what the earlier ones left, so nothing is counted twice. Percent of money saved, all work / without the largest session.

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
3. A Claude leader believes a report with exact lines and does not read the files again (our pilot says it does read again; Delegent's leader took 13 turns instead of 18).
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
- **The writing limit:** stays as it is and stays off by default. MODEL: code written is 4 percent of the bill; a limit on it can save at most a point or two. Its hooks are the place to add the one-model rule and the cut of command output.
- **The scout spec (`plan/scout-spec`):** its FINAL_REPORT.md and SPEC.md had not arrived when this was written (checked twice on 2026-12-25; the branch held REQUEST.md, EVIDENCE.md, TEST_PLAN.md and earlier reports, which were not read in detail). What that spec must hold for this plan, whatever it says: (1) the scout is the agent's own helper on the cheap model, no relay; (2) findings are stored by key and hash and survive the conversation, because the restart reads from them; (3) its pass mark counts requests of the strong model and money with storing priced, not tokens found; (4) its 50 percent goal can not come from reading alone (EVIDENCE B; MODEL: 7 to 15 points) and needs parts A and B beside it.

## 8. Build order

Each phase is useful alone, has a pass mark fixed now and a stop line.

| Phase | What | Size | Pass mark | Stop line |
|---|---|---|---|---|
| 0 | Free replay over the recorded work files (section 9) | 2 to 3 days, no model | the replay, with the bad-case costs for notes and finding again, shows 35 percent or more on all work AND 25 or more without the largest session | under 20 without the largest session: give up 75, restate the goal as what the replay shows |
| 1 | Settings only: compaction window 100,000; a hook that asks before a change of model; helper files on the cheap model with the instruction | 1 day | first paid test passed (section 9); on the owner's real work two weeks cost at least 20 percent less per finished job than the two weeks before, no more jobs redone | the paid test shows the leader reading again after reports in more than half of the hand-overs: rewrite the instruction once, then stop E |
| 2 | Output of checks cut by code; ids so that no bytes are sent twice | 3 to 5 days | stored tokens from commands and repeated reads down by half in a replay of new records; no hidden failure in 200 cut outputs | a hidden failure that code can not exclude |
| 3 | The running note and restart by rule | 1 to 2 weeks | blind test of restarts (section 9): jobs finished equal, re-reading after restart 2,500 tokens or less on average; then 10 more points than phase 1 on real work | re-reading above 8,000 tokens or any lost constraint that changed a result in 20 restarts: keep the 100,000 setting and stop |
| 4 | Findings in the index (with the scout spec) | by that spec | a finding from an earlier session is used without a model call in at least 20 percent of jobs; none stale | under 5 percent after a month |
| 5 | Edits by id; smaller fixed start; checker for silent breaks | 1 week | 5 points together on real work | under 2 |
| 6 | Cheap model types large blocks | only if phases 1 to 5 end above 55 percent and code written is then above 10 percent of what is left | tests pass at first try in 80 percent | else never built |

## 9. Proofs: free first, then the smallest paid tests

**Free replay (phase 0), riskiest first.** Input: the 372 work files (they stay with the owner; the script reads usage per request and never prints content). Output: one table per question.
1. Restart by the rule: for each conversation, the bill if it had restarted by rule B with a note of 5,000 and 8,000 tokens and 3 and 6 requests of finding again; against compaction at 100,000.
2. Changes of model: how many, at what size of conversation, chosen or automatic.
3. Pauses: each priced three ways (store again, keep alive, restart).
4. Bytes sent twice: share of read tokens whose content hash was already in the conversation.
5. Output of commands: share of stored tokens; failures a filter would have hidden.
6. The fixed start: tokens and money per request; why 0.2 percent and 11 percent disagree.
7. Requests per job and how many steps already share a turn.

**Paid test 1: the hand-over without a relay (about 15 dollars to try, about 150 in full, cap 250).** Arms: (a) plain Opus 5.6; (b) Opus 5.6 with the instruction and helpers on its own model; (c) the same with helpers on Haiku 5.5, read-only. Tasks: 12 real past fixes from this repository and KStack, the code before the fix, the tests of the fix as the check; never the hidden set `labels/v1`. 3 repeats: 108 runs. Cost from the agent's own record of each run (storing priced, helpers included, per model). Pass: (c) costs at most 75 percent of (a) in the paired median, solves no fewer, no invented fact in an edit. Also read from it: requests of the leader, share of reports followed by the leader reading the same file. Honest limit: 12 tasks show only large effects; a difference under about 20 percent will not be told from noise.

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

(filled in after the run; see below)

## 12. Read once as a hostile reader

(filled in after the run; see below)

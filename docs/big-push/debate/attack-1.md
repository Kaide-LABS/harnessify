# Round 2: attack on ideas 0, 2, 3

`0.3` = ideas-0, idea 3; ideas-1 is mine. `S:n` = RESEARCH_savings.md, line n. Token sizes are estimates.

## Attacks that hit many ideas

1. **A green test is not "done right".** Calendar *adds features*: old tests can pass with nothing added. Lease is a *question*: no test. Neither counted job has a shown PASS signal for 0.4, 0.6, 2.4, 2.6 or 3.B1. Even benchmark tests overrate success (S:1289).
2. **A new Opus helper has its own start.** It reads no parent cache, gets 5 minutes even on a subscription and may load CLAUDE.md and git status (S:204, 206).
3. **The 15.1 cents is probably not all storing** (inferred: it is per run, so later re-reads are in it). Warm caches cannot remove those.

| Idea | Strongest attack | Verdict |
|---|---|---|
| 0.1 sketch / 3.A1 Opus brings words | `words` already exists and replaces Haiku's first call (`server.ts:19`, FIND.md). That call also *chooses names*, lost with it. 3.A1's "+11" assumes all 46 unlisted places appear. That Opus guesses better is untested. | wounded |
| 0.2 cached project map | 90,000 map tokens plus code and question reach about 100,000, where price is five times higher (S:117). Dearer before question four, which short jobs rarely reach. Goal A forbids more cost. | dead |
| 0.3 Haiku at reception | Each new helper starts cold, so follow-ups re-read code. Delegation cannot be enforced (SCOUT_BUILD). A 10,000-token start (S:114, illustrative) costs about 5c plus re-reads, not 3c: nearer 36% than 43%. | wounded |
| 0.4 one letter | Answer priced at 2,000 tokens (4c), but changes and thinking cost 8.5–9.8c today, and thinking stays on. At 8.5c: 16.5c, **67%, not 76%**; at p=0.7 about 50%, not 59%. Attack 1. | wounded |
| 0.5 keep warm, forget when cold | Subscribers' main cache already lasts an hour (S:204). One run, cause only "most likely". `/clear` loses context. Nothing on counted jobs. | wounded |
| 0.6 four Haikus | Alike errors pass; no check on either counted job; Haiku trails far on hard coding (S:1293). | dead |
| 2.1 tests as signpost | "71 → 82" assumes all 46 get listed. Links from *found* code reached only 20 of 87 (GROK_BUILD); this starts from weaker evidence. Free to check. | stands (small) |
| 2.2 two scouts | The 95%/58% table predates grouping by file. Two calls both pick, risking precision (63). The kept-open program answers in turn. Same as my 1.1: one win, not two. | wounded |
| 2.3 code before the question | Assumes 16.1c becomes 2c. Injected lines are still stored and re-read; "some of that reading is needed" (WHOLE_JOBS). 3.B3 prices the same hook at 3% sure, 22% at most. | wounded |
| 2.4 Haiku boss, Opus surgeon | **The surgeon's own start is missing** from 1.5+3+8.5. Add 2–5c: 64–70%, not 74%, before fallbacks. The cheap-reader test: 3 right against 6 (PLAN.md). Attack 1. | wounded |
| 2.5 branch from one start | (15.1+0.6+0.6)/3 gives branches two and three almost no re-reads (attack 3): under 40%, I guess below 36%. Needs three independent jobs waiting, in one folder. "68% with 2.3" inherits 2.3's error. | wounded |
| 2.6 patch blind | Opus pays output for invented code, then Haiku rewrites it, so the cheap model writes the final patch. 8.5c assumes blind work costs what informed work does. Unwritten rules stay unseen. | dead |
| 3.A2 commit words | RepoMem **lost 13.1** on its short-history group (RESEARCH_scout:1472), and also used issues and summaries. Same as my 1.2. | stands as free test, 0–4 |
| 3.B1 low effort, escalate | Opus 5.5 figures, assuming a perfect failure signal (S:1283). Users can set effort without us. Headless only. Attack 1. | wounded |
| 3.B2 deny unused tools | MCP tools are deferred by default (S:385), so little weight may remain. Denying a whole tool without tool search invalidates cache (S:208). `adapt` already does half. "Half the start" is unsupported. | wounded |
| 3.B3 search before asked | Allowed (10,000 characters, S:26). Every typed message would send code to Haiku. Sure gain only 3%. | stands (small) |
| 3.M `??` without Opus | Lines are not an answer: 98% compares unlike results, which FIXED forbids. `hfy find` already does it. | dead as a saving |

## What survives

- **Free tests:** 2.1, 3.A2, and whether Opus's words (0.1/3.A1) beat Haiku's.
- **Small and honest:** 3.B3.
- **Only large lever:** leaving the big start (0.3, 0.4, 2.4, my 1.6). These are **one saving counted four times**. None shows 75% at equal quality.

## Two together

- **0.3 + resuming the same helper:** follow-ups could reread its warm cache (S:115), easing 0.3's cold starts within the cache time.
- **0.4 + 3.B1:** one letter at low effort, then a normal session. Output dominates the letter, so effort bites there.
- **What 0.4 still lacks:** require a test in the answer that fails before the change and passes after. Plain code can verify that. A wrong test can pass a wrong patch, so hidden checks must judge the trial.
- **2.1 + 3.A2:** both add people's words to the list. Replay them together and count shared places once.

## A gap in all four lists

The best-measured lead for A, a one-line contents list Haiku opens from (places in view 71.5 → 85.6%; set 2 70.2 → 81.5%; OPEN_RETRIEVAL), was banned as obvious. Its test against a doubled list (about $0.60) should precede new scout ideas. "In view" is not yet "found".

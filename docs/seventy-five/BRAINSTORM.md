# Seventy-five percent: brainstorm

Written 2026-12-25, before the KStack run and before reading the scout spec on `plan/scout-spec`. Nothing here is measured on real work. Numbers marked MODEL come from `raw/model.py` (synthetic conversations tuned to EVIDENCE.md section A); numbers marked DOC were read in the provider's documentation today; numbers marked PAPER come from papers, and for all of them except Delegent only search extracts could be read, because the paper sites are blocked in this environment (see the end).

## The owner's principle and my rules

**Principle (fixed).** A cheap model does all the reading and gives the strong model only what it needs to know, whenever they work. What it finds goes into an index layer that works like a hash map; the strong model picks from there. Any model, any provider.

**My rules.**
1. Count money per correctly finished job. Tokens are reported, never used as the score (PAPER 2607.12161: 38 percent fewer tokens, 6.8 percent higher bill).
2. A token is paid for three times: when it is stored, each time it is read again, and when it is written. Every idea must say which of the three it removes.
3. Plain code does what it can do exactly. A model is called only where code can not decide.
4. The cheap model's own bill, failed hand-overs and extra steps are always in the sum.
5. Nothing is counted twice. Parts are applied one after another to what the earlier parts left.
6. If the plain answer is best, it wins.

## What the prices say before any idea

DOC, confirmed: Opus 5.6 input 4, output 20, read from store 0.20, store for 5 minutes 5, store for one hour 8 dollars per million tokens. Haiku 5.5 is 40 times cheaper on every line (0.10 / 0.50 / 0.01 / 0.125 / 0.20), five times dearer beyond 100,000 tokens in one request.

- Storing a token for an hour costs as much as reading it again 40 times. In a conversation under about 80 turns the storing is the larger cost; beyond that the reading again is.
- What the strong model writes costs 20 and is then stored at 8: 28 per million in effect.
- One request of the strong model at 100,000 tokens costs 2 cents before it does anything. The same 2 cents buy 200,000 fresh tokens of reading on Haiku. So a helper pays for itself as soon as it removes ONE request of the strong model. This is the same result as PAPER 2610.15093 (the number of turns explains 84 percent of cost; hand over only if turns are removed).
- Measured here with one tiny call: the fixed start of a headless Claude Code call is 26,319 tokens, of which 9,338 had to be stored anew and 16,981 were read from a store shared with other sessions.

## 1. The bill in parts that do not overlap

Shares are the plain strong agent in MODEL, close to EVIDENCE.md A (deviation: the model has more reading in the first 50,000 tokens and less beyond 100,000, which makes restarting look worse than in the records).

| Part | Share | Lowest possible cost | What stops you |
|---|---|---|---|
| Fixed start (system text, tools, rules), read on every request | 11 | about 2: a start of 5,000 tokens | the agent's own tools and rules; the provider's minimum |
| New text stored (results of reading, commands, the model's own writing) | 21 | about 5: only findings and exact lines the model uses | nobody knows beforehand which lines it needs |
| Stored again after a change of model | 13 | 0 | habit, automatic fallback, plan modes that switch |
| Stored again after a pause over an hour | 7 | near 0: a note of 5,000 tokens | a note loses things |
| Stored again after 5 to 60 minutes | 2.5 | 0 with the one hour store | the one hour price is 60 percent higher |
| Old text read again, first 50,000 tokens | 5 | 2 | each request reads all of it |
| Old text read again, 50,000 to 100,000 | 9 | 0 | restart costs a note and some finding again |
| Old text read again, beyond 100,000 | 15 | 0 | the same |
| Thinking | 6 | 4 | it is the product; cut it and quality falls |
| Code written | 4 | 2 | small edits are already short |
| Other writing (tool calls, explanations) | 7 | 3 | verbose habits, repeated old text in edits |
| Failed attempts and checks | inside the rows above | half | test output is long; loops repeat |

Read this way, about 22 points are pure waste with no quality at stake (storing again), about 24 are the price of long conversations, about 21 are text the strong model mostly did not need, and 17 are its real work. The floor of a perfect design is about 20 to 25 percent of today's bill. **75 percent is therefore at the edge of what is possible at all, not a comfortable goal.**

## 2. Ideas, part by part

For each part: DEFAULT, BANNED (three more obvious ones I do not allow myself), then survivors. Each survivor: INVARIANT, PROOF, FLOOR, RISK, FIRST CHECK.

### 2.1 Stored again (22 points)

DEFAULT: keep the store alive with pings. BANNED: buy the one hour store everywhere; tell the user to work faster; compact earlier.

**S1. One model per conversation.** A change of model inside a conversation is refused or asked about; the other model is started as a helper from a note. Axis: who holds the state. DOC: Claude Code has a `PreModelSwitch` hook that can deny or ask, and names `/model`, plan modes that switch, automatic fallback and a skill's `model:` as switches.
INVARIANT: the user can still get the other model's answer. PROOF: count of requests whose stored-read is zero right after a change of model, before and after. FLOOR: fallback forced by the provider can not be refused. RISK: the helper lacks context and the user switches anyway. FIRST CHECK: free, from the 372 records: how many of the 13.5 points come from switches the user chose and how many from automatic ones. MODEL: 10 points alone.

**S2. A pause ends the conversation; a note starts the next.** After a long pause nothing is stored again; a new conversation starts from the note (S3). Keeping alive is NOT the default: one read per hour costs a fortieth of storing again (DOC: a read renews the store at no extra charge; `max_tokens: 0` is the documented way to warm it), so it wins only for pauses of 2 to about 7 hours on a conversation of 100,000 tokens (MODEL pause table), and PAPER 2612.25352 found pings cost 6.5 times the storing they prevented in one real workspace. Claude Code gives no timer hook; a scheduled `/loop` is the only built-in way and sends the whole context each time.
INVARIANT: no fact lost that the next step needs. PROOF: tokens stored again after pauses per week. FLOOR: the note and what must be found again, about 14 cents against 80. RISK: a poor note makes the strong model read everything again. FIRST CHECK: free replay: price every pause in the records three ways.

### 2.2 Old text read again (29 points)

DEFAULT: compact at the limit. BANNED: a bigger summary; outlines instead of files (failed here: 2.8 percent); a pointer list at the start (failed: 1.9).

**S3. Short conversations by rule, not by limit ("key frame").** Borrowed from video coding: a key frame, then small changes, then a new key frame before the chain gets long. Restart when the reading you would carry costs more than the restart: with C tokens of conversation, a note of n tokens and r tokens to find again, restart if more than `40 x (n + r) / C` requests remain (40 is store price over read price; it is computed from the price table, so it holds for any provider). At C = 70,000, n = 5,000, r = 10,000 that is 9 requests. So the right moment is far earlier than 100,000 tokens, and it is at the end of a sub-task, not at a token count.
The note is not written by the strong model at the end. It is kept all along, outside the conversation, by code and the cheap model from the stream of events: files touched with hashes, decisions as records (D-ids), the state of the checks, evidence ids. This is a database's log written ahead. Restart then costs no strong tokens and can happen at any moment, also after a crash or a pause.
INVARIANT: same result of the job; after a restart the strong model re-reads no more than r tokens. PROOF: tokens fetched again in the first five requests after a restart; jobs finished. FLOOR: fixed start plus note on every request; MODEL: 30 points alone on all work, 20 without the largest session. RISK: the note omits the one constraint that mattered; this is the best known failure of compaction. FIRST CHECK: free replay on the records with the rule; then 10 real restarts judged blind.

**S4. Plan in one conversation, build in the next.** Borrowed from compilers (front end, back end). The first conversation explores and ends with a work order; the second starts with only the work order and the exact lines. PAPER 2610.29870 places the one useful intervention just before the first edit. This is S3 with a boundary that costs nothing. FIRST CHECK: with S3.

### 2.3 New text stored (21 points) and the reading (about 22 of the whole bill)

DEFAULT: the cheap model reads and reports. BANNED: summaries of files; embeddings; a bigger index.

**S5. The cheap reader with exact lines (the principle itself).** A helper on Haiku 5.5 with its own fresh conversation reads; a report of at most 150 words returns; code copies the exact lines the report cites, with id, path, range and hash, so the strong model need not trust the cheap one. Findings go into the index under a key (normalised question, hashes of the files they rest on), so the next question, session or helper gets them without any model.
INVARIANT: no fewer jobs right; no invented fact reaches an edit. PROOF: requests of the strong model per job; share of reports the strong model checked by reading again. FLOOR: MODEL: only 7 points alone and 4 to 8 on top of S1 to S3, because short reports save storing but each hand-over is itself a request. PAPER: 13 percent on issue solving (2612.02273), 31 percent for a Claude leader (Delegent). RISK: the strong model reads again for itself (our pilot: 3.7, 8.9, minus 3 percent). FIRST CHECK: section 5, question 5.

**S6. Never the same bytes twice.** Every piece of evidence has an id from its content hash. A second read of unchanged text returns one line ("you hold E17"); a read after an edit returns only the changed part (video coding again). Code only.
INVARIANT: the model can always ask for the full text. PROOF: free count in the records: share of read tokens whose content was already in the same conversation. FLOOR: that share. RISK: the text was compacted away and the model no longer holds it; the id must then expand. FIRST CHECK: that count.

**S7. Output of checks cut by code, then by the cheap model.** A passed check is one line. A failed one is the failing names, the first message and an id for the full log. Only if code can not tell, a cheap helper runs it and reports failures.
INVARIANT: every failure is still named. PROOF: tokens of command output stored per job. FLOOR: MODEL 7 points by code, 9 with the helper, not additive. RISK: the cut line was the clue. FIRST CHECK: free: apply the filter to the command outputs in the records and count failures it would have hidden.

### 2.4 Requests (the hidden part: every request reads everything again)

DEFAULT: fewer tool calls. BANNED: a planner agent; a router; a task list.

**S8. Several steps in one turn.** The instruction asks for independent reads and checks in one answer; the pack tool answers several questions in one call. MODEL: 6 points alone, under 1 on top of the helpers (same steps). PAPER: a Claude leader already works this way (18 turns against 84).
**S9. A smaller fixed start for the strong model.** Tools it never uses removed by name, stable order, no changing text in the start (DOC: `--exclude-dynamic-system-prompt-sections`, `--tools`). MODEL: 8 points alone for 30,000 down to 16,000. This contradicts the 0.2 percent found here for switching off unused tools; the difference must be explained from the records before building. PAPER 2609.20804: shell only is much cheaper for strong models.
**N1. Answers offered before they are asked.** Borrowed from processors (prefetch). While the strong model writes, code and the cheap model prepare the likely next answers (callers of the function just edited, the tests of that file) and offer them as one line each with an id. Not the text: PAPER 2611.22238 found that pushing retrieved code in raised cost 33 to 42 percent. PROOF: share of offers picked. RISK: the menu becomes noise. FIRST CHECK: replay: how often is the next read after an edit a caller or a test of it.

### 2.5 Writing (17 points)

DEFAULT: the cheap model types. BANNED: shorter answers by instruction; lower effort; a diff format.

**S10. Edits by evidence id.** "Replace lines 12 to 18 of E17 with ..."; code checks the hash and refuses if the text changed. The old text is not written again. MODEL: 1.4 points. Small, cheap, exact.
**S11. Brain and hand, only for large blocks.** MODEL: letting the cheap model type every edit saves nothing (minus 0.1): an edit is a few hundred tokens, and the note, the reading of the result and the failures eat it. It pays only for blocks of about 1,200 tokens and more (new files, tests, the same change at many places): 0.8 points. PAPER 2610.34241: weak typists cost more per success. Better than a typist where it applies: the strong model writes the rule once as a small script and code applies it at N places.
**The shorthand** is adopted as the form of the notes (signature, types, one-line rules, example in and out, ids), not as a saving of its own.

### Killed

- **Binary text shown to a model.** Hex or base64 costs more tokens than words. An id like E17 costs 2 to 3 tokens and is the only "binary" a model should see.
- **Binary codes compared by bit distance (SECRET) as a money saver.** They save search time. The search is done by code or by Haiku, which together are under 6 percent of the new bill in MODEL. No released model was found. It stays as an option for speed and for work without a provider.
- **"Question already answered" by similarity alone.** PAPER: false hits are common (wrong answers at usual thresholds; up to 99 percent false positives in one report). Kept only as: exact key first, similar key as a candidate, hashes of the files must match, and the cheap model says yes or no.
- **Keep-alive as the default**, **choosing the store time per conversation** (EVIDENCE C: 2.5 to 4.2 percent with hindsight), **the cheap model typing every edit**, **a relay between agent and provider** (not needed, section 5), **a local 2B helper**, **rewriting the code base smaller** (another product), **batch prices for agent turns** (DOC: half price, but each turn may wait a day; good only for one-shot work such as building the index or a nightly review).

## 3. Caching

| | Anthropic (DOC, opened) | OpenAI (search extracts only) | Google (search extracts only) |
|---|---|---|---|
| How | marks in the request, or automatic | automatic | automatic; explicit stores on older models |
| Storing | 1.25 times input for 5 minutes, 2 times for an hour | free on older models; newest reported 1.25 times (30 minutes) and 2.5 times (12 hours) | free now; 1.25 times announced for January 2027 |
| Reading | 0.05 times input (Opus, Sonnet 5.6), 0.1 (Haiku) | about 0.1 | 0.1 to 0.05 |
| What renews | any read, at the read price | not verified | not guaranteed; explicit stores charge by the hour |
| Smallest | 512 tokens on current models | 1,024 | 2,048 to 6,144 |
| Batch | half price, adds to caching | about half | half |

What breaks an Anthropic store (DOC): another model (each has its own store), a change in tools or system text, a change of thinking settings (messages only), fast mode. Effort changes keep the store on current models. A helper has its own start and does not read the leader's store; a fork does. Claude Code stores the main conversation for an hour only on a subscription within plan use and for 5 minutes on an API key; helpers always 5 minutes; settings exist for both. Compaction by default happens near 367,000 tokens on the large-window models: the default itself builds the expensive long conversations.

Order of the caching ideas by money: no change of model (S1) > restart instead of storing again (S2, S3) > one stable start shared by sessions and helpers (S9; PAPER 2612.25352: 59 percent of store spending came from starts that were broken or sent to the wrong place) > output of search and tests kept out (S5, S7) > several steps in one turn (S8) > a checker for silent breaks (**S12**: code compares, per request, tokens read from store with tokens that should have been; PAPER 2610.34817 found such faults common and silent; cost: one script over the logs) > keep-alive for predicted short pauses > store time per conversation > batch.

Any-provider rule: the design never depends on Anthropic's marks. It keeps the start stable, appends only, and reads the price table for the restart rule. Where storing is free (older OpenAI models), restarts are cheaper still and S1 matters less.

## 4. Hash map and binary: what they really bring

They do not make the model's text shorter. They bring four things, all through identity, not through compression: (1) a finding stays valid exactly as long as the hashes of its files hold, so it can be reused across sessions without a model (the note of S3 is made of such records); (2) the same bytes are never sent twice (S6); (3) edits can point instead of repeating (S10); (4) the start of a request can be checked byte for byte (S12). Inverted index, line jumps, top-k and "only changed files again" are already built here and are what makes the exact lines free. The plain-word gap (17 of 72) is closed by the cheap reader at a fraction of a cent per question, not by binary codes.

## 5. Delegent (castorini/delegent, commit aff89e46, Apache-2.0): the six questions

The source was cloned outside this repository and read as text; nothing was installed or run.

**1 and 2. Mechanisms.**

| Mechanism | What it does | Proof that it helps | Verdict | Here already | Effort | Licence duty |
|---|---|---|---|---|---|---|
| The instruction (about 150 words) | leader edits; helpers investigate and verify; parallel, in the foreground; reports of 150 words; no task list; "reports can be wrong" | minus 40 percent with the strong model as its own helper (GPT leader) | TAKE as idea, own words (`INSTRUCTION_DRAFT.md`) | no | hours | none for an idea |
| Helper model through the agent's own settings (`CLAUDE_CODE_SUBAGENT_MODEL`, the Haiku default) | all helpers and background calls go to the small model | minus 45 to 49 without the instruction, with lost tasks for the 2B model | TAKE as idea, with Haiku 5.5 and an agent definition `model: haiku` | KStack sets models per role | hours | none |
| Relay (`relay.py`) | a local server that sends requests by model name to a local model or the provider | needed only for non-Claude helpers and GPT leaders | LEAVE for now; unsupported by the provider, no sign-in on the attached port, no fallback | no | days | licence, NOTICE, statement of changes if code is taken |
| Evidence check (`delegate.py`) | for search answers: looks for each cited line in the cited document by word overlap (a third of the words), appends found or not found; blocks nothing | not measured apart | IMPROVE: ours copies the exact lines by code and refuses stale ones | `hfy fetch` (OK / MOVED / STALE) | built | none |
| Ledger (`ledger.py`) | one row per call; cost = uncached input + cached input + output; only the leader | none; no price for storing, helper cost never computed | LEAVE the formula; TAKE the idea of a row per call | KStack counts tokens only | 1 day | none |
| Install (`install.py`) | writes settings, a start hook and a marked block in the user's rules file; backup; uninstall | none | TAKE as idea for an installer later | no | 2 days | as relay if copied |
| Helper context control | clears old tool output, restarts from saved notes at overflow | none | idea already in S3 | no | 0 | none |

**3. Why a Claude leader gains only 31 percent.** Alone it needs 18 turns (the GPT leader 84) because it plans and does several steps per turn. Delegent saves by removing leader turns; 18 to 13 is 28 percent fewer, and the saving is 31. There was little reading-again to remove. What would change it: longer work (their own figures: relative cost 0.62 under 25 calls, 0.26 over 200), and the parts Delegent does not have. MODEL, their method with a Claude leader under Anthropic prices: short task 31 percent without the price for storing, 30 with it, 27 with Haiku's bill; long task 43 with the same cut of turns, 74 only if turns fall as with the GPT leader. So pricing the storing barely moves their result; the number of turns decides. Whose work is closer: the owner's money is in long conversations (one session 41 percent; a fifth of the bill is reading beyond 100,000 tokens), which a benchmark of 18-turn tasks does not show. But the long conversations are expensive for a reason Delegent does not touch (carrying and storing again), so for the owner's bill its method is the smaller lever (MODEL 7 to 9 points) and restarting the larger (30).

**4. What the owner's design adds, and what Delegent's results say.** A lasting index by key and hash: neither for nor against (helpers there start from nothing each time; nothing kept). Code answering before a model: for, weakly (their check is advisory and loose; exact lines are stricter). Short conversations restarted from a note: not tested there; their own curve (more saving on longer work) says long work is where money is. The cheap model typing: AGAINST. Their instruction keeps every edit with the leader; the small models alone solve almost nothing (5 and 0 of 30); the 2B helper lost 7 of 29 tasks without the instruction; and it edited files in 9 of 50 tasks although told not to, which nothing in the code prevents. With MODEL's result (no saving on ordinary edits) the typist stays out of the first design, except for large mechanical blocks checked by tests.

**5. No relay needed: the cheapest first test.** DOC: a helper's model is set by an agent definition (`model: haiku`), by `CLAUDE_CODE_SUBAGENT_MODEL`, or inherited. The built-in Explore helper is NOT on Haiku; it inherits the leader's model, so "Claude Code already does this" is false by default. Test: three arms on the same tasks, headless: (a) plain Opus 5.6; (b) Opus 5.6 with our instruction and default helpers (they inherit Opus); (c) Opus 5.6 with our instruction and Haiku 5.5 helpers, read-only. Cost taken from the agent's own record per run, which prices storing and includes helpers per model. Tasks: 12 real past fixes from this repository and KStack with the tests of the fix as the check (never `labels/v1`), 3 repeats, 108 runs, about 1 to 2 dollars each: about 150 dollars, cap 250. Pass mark, set now: arm (c) costs at most 75 percent of (a) in the paired median, solves no fewer, and no invented fact reaches an edit. A smoke run first: 3 tasks, 1 repeat, about 15 dollars. Expectation, stated before: 15 to 30 percent, because these tasks are short. It tests the hand-over, not the 75.

**6.** Our own instruction is in `INSTRUCTION_DRAFT.md`.

## 6. Hostile reading, then the order

Attacks that hit:
- "Restart from a note is compaction with a new name, and compaction loses the plot." True for a note written at the end by the model that is about to forget. The answer is the running log (S3) and a measured count of re-reading after restart. If that count is high, S3 fails and the whole design falls back to about 25 percent. This is the riskiest assumption.
- "Thirteen points from model changes is one user's habit." Likely. It is real money for this owner and nothing for a user who never switches. Reported separately everywhere.
- "The synthetic model is tuned by its author." Yes. Its worth is the mechanics (every token priced where it lands), not the totals. The free replay on the real records replaces it.
- "Hand-over papers show cost going up." They do where the helper returns code or where turns do not fall. S5 returns findings and is judged by requests of the strong model.
- "The fixed start finding contradicts your own evidence G." Open; first replay item.

Order by money saved per amount of building (MODEL, likely case, all work; not additive across rows):

| # | Part | Alone | Building | Proof first |
|---|---|---|---|---|
| 1 | S1 one model per conversation | 10 | a hook and a habit | free replay |
| 2 | S3 + S2 + S4 short conversations from a running note | 30 | medium: the log, the rule, the restart | free replay, then 10 blind restarts |
| 3 | S7 output of checks cut by code | 7 | small | free replay |
| 4 | S9 smaller, stable start; S12 checker | 8 | small | free replay |
| 5 | S5 cheap reader, no relay | 7 | small: instruction and agent file; index later | paid, 15 then 150 dollars |
| 6 | S6, S10 ids: no bytes twice, edits by id | 1 to 5 | small | free count |
| 7 | S8 several steps in one turn | under 1 after 5 | in the instruction | with 5 |
| 8 | S11 typist for large blocks | under 1 | medium | last, if at all |

Together (MODEL): bad 20, likely 54, good 69 percent of money on all work; 14, 49, 66 without the largest session; 76 in the good case on conversations of 120 requests and more. **My answer before the research: 50 percent is likely reachable; 75 is reachable only on long work and only if the restart loses nothing; on short jobs it is not.**

## 7. Open questions for the run

1. Does a running note written by code and a cheap model keep what a strong model needs after a restart? What is the measured re-reading after restart in any published system?
2. Is there evidence on restart rules by price, not by token limit?
3. Why does the fixed start weigh 11 percent in the model and 0.2 in our own test?
4. What makes a Claude leader hand over instead of reading again for itself?
5. Is there a better design than a running note: for example a fork that reads the leader's store?
6. What is missing: a part of the bill no idea here touches is the strong model's own thinking and the text it must really see (together about 40 percent of what is left).

## Sources and what could be opened

Opened in full: Anthropic's pages on prompt caching, prices and rate limits; Claude Code's pages on prompt caching, helpers, model settings, costs, the command line and hooks; Delegent's source, README and reproduction notes. Not opened (hosts blocked: arxiv.org, export.arxiv.org, api.openalex.org, api.semanticscholar.org and every mirror tried; also the OpenAI and Google documentation hosts): all papers. For 2611.33098 the owner's side read the paper in full; for the others only search extracts of abstracts were seen, and every PAPER number above is from such an extract. One measured call was made here (the fixed start).

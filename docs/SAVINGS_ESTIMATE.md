# Harnessify: the savings estimate, redone with the Phase 0b figures

Written 2026-12-24. Arithmetic and reasoning only. No model was called, no product code was written, and no other branch was changed.

Script: `review/savings/estimate.mjs`. Its output: `review/savings/raw/numbers.txt`. Every table below comes from that output.

A number marked **(measured)** comes from the Phase 0b table or from earlier results. A number marked **(model)** is arithmetic on top of guesses. A number marked **(guess)** is a guess.

---

## One page for the owner

**How much could this save?**

| If the search... | Saving on the cost of a session like the eight measured | Likely range |
|---|---:|---:|
| works as it does today | about 7 percent | from 4 percent *more* cost to 19 percent less |
| reaches the marks set for it | about 13 percent | from 2 percent more cost to 27 percent less |
| were perfect, and the agent trusted it fully | about 37 percent | 20 to 45 percent |

All three rows are **(model)**. The median session measured cost $0.72 at list price, so 13 percent is about 9 cents a session.

On longer sessions (30 to 100 requests) the middle figures are a little higher if the agent keeps reading at the same rate (14 to 19 percent at the marks), and lower if reading tails off after the start, as I expect (8 to 14 percent). The ranges stay as wide.

**On what kind of work?** Work that investigates or changes an existing codebase. Investigation gains most (about 15 percent at the marks), changes less (about 11). On new projects the earlier figure still stands: there is little reading to save.

**Was the earlier estimate right?** In between.

- Its evidence was wrong for this kind of work. It assumed reading is 5 to 17 percent of the cost. On an existing codebase it is about 42 to 53 percent, three to five times more.
- Its conclusion, a saving of 5 to 15 percent, is still about right for a search that reaches its marks. The limit has moved. It is no longer "there is little reading to save". It is now "the search finds part of what is needed, and the agent reads for itself anyway".
- Its judgement that the 60 percent goal should not be promised still holds. But the ceiling is much higher than it implied: a perfect search could save 35 to 45 percent.

**Is the original goal still possible?** The goal was finished work at 60 percent of the cost, a saving of 40 percent. Only a perfect and fully trusted search gets there, and then only just. A search at its marks did not reach 40 percent in any of the 729 combinations I tried on mixed work. An honest goal is: **cost at most 85 percent of the baseline on investigation work in an existing codebase, with answers no worse.** That is worth having, but it is a modest product, not the one in `PLAN.md`.

**Is it worth going on?** Yes, for one more cheap step, and not yet for more. One unknown decides nearly everything: when the agent is handed the right code, does it stop reading for itself? In the one pilot that looked, it did not. If that holds, no search saves anything, however good. That question can be answered for about $20 to $30, and should be answered before the name-guessing test is paid for.

**Three things I found that you should know.**

1. **A quarter of the measured cost is a cache setting, not work.** The costs in the table only add up if cache writes were priced at the one-hour rate ($8 per million tokens), not the five-minute rate ($5). Claude Code picks the one-hour rate by default on a subscription. At the five-minute rate the same eight sessions cost $4.18 and not $5.54, which is 24.5 percent less **(measured)**. That is more than the search at its marks is expected to save. On a subscription this is not real money. For anyone who pays by the token it is one setting.
2. **The reading share is a little overstated.** In 7 of the 8 sessions the "generation" share is smaller than the billed output tokens alone must have cost. Corrected, the median reading share is about 48 to 51 percent, not 55. The gate of 45 percent is met, but only just, and not with certainty.
3. **Writing less code is a small lever here.** Halving the code an agent writes would save about 1 to 3 percent on work like these eight sessions **(guess, the code share is not measured)**. That is small.

**What to do next, in order.**

1. Free: set the cache lifetime to match how the sessions are really used and paid for, and re-price the baseline.
2. Free: run one more script over the eight transcripts that already exist (section 6.3). It replaces four of my guesses with measurements.
3. About $20 to $30: give the agent perfect evidence on the same eight tasks and see what it saves, with its own tools left on and with them taken away. Under 15 percent with tools on: stop working on search for the sake of saving. Over 25 percent: go on to the name-guessing test.
4. Only then: the name-guessing test, in its smaller version.

---

## 0. What went in

- The Phase 0b table as given in the task: eight sessions on `Kaide-LABS/mizan`, Claude Code, default tools, `claude-opus-5-5`. The transcripts are not in the repository and I did not see them.
- `docs/REDESIGN_PLAN.md` (branch `plan/redesign`) and `docs/TEST_PLAN.md` (branch `plan/fair-test`), read in full or in the parts that bear on cost.
- List prices per million tokens as written in `docs/REDESIGN_PLAN.md` 1.9: input $4, output $20, cache write $5 (five minutes), cache read $0.20. The one-hour cache write is twice the input price, so $8. I did not open the provider's price page today. The fit in 1.1 shows these are the prices the table was computed with.
- Claude Code's public documentation on prompt caching, read today, for two facts used below: which cache lifetime is the default, and when two sessions share a cached prefix.
- I did not read or touch branch `plan/writing-limit`.

---

## 1. Do the figures agree?

### 1.1 Cost against tokens: yes, at the one-hour price

Cost = cache write × price + cache read × $0.20 + output × $20.

| | reported | at $5 write | at $8 write |
|---|---:|---:|---:|
| t1 | 0.871 | 0.648 | 0.871 |
| t2 | 0.658 | 0.505 | 0.658 |
| t3 | 0.783 | 0.579 | 0.783 |
| t4 | 0.845 | 0.629 | 0.845 |
| t5 | 0.845 | 0.676 | 0.844 |
| t6 | 0.627 | 0.479 | 0.627 |
| t7 | 0.403 | 0.282 | 0.403 |
| t8 | 0.507 | 0.384 | 0.507 |
| total | 5.539 | 4.183 | 5.537 |

- A free fit of three prices to the eight rows gives $7.99, $0.201 and $20.05. So the table was priced at **$8 for cache writes**. Every row then agrees to a tenth of a cent.
- The earlier plan's cost table (2.1) used $5. Its "2,000 tokens read once" costs $0.016 here, not $0.010.
- No room is left for plain uncached input: under about 150 tokens a session.
- By billing line: cache writes 65 percent of the money, output 19, cache reads 16. **Two thirds of the cost is text entering the context for the first time.** Re-reading, which the earlier plan called "very cheap", is indeed cheap.

Why $8: Claude Code asks for the one-hour cache on a subscription within the plan's usage, and for the five-minute cache when billed by API key or usage credits (documented; setting `promptCacheTtl`, or `CLAUDE_CODE_PROMPT_CACHE_TTL`). So "cost at list price" for these sessions is about 24 percent above what the same sessions would be billed on an API key with default settings.

### 1.2 Sums: yes

Total $5.539 (stated 5.54). Median retrieval share 55.3. Shares add to 0.998 to 1.000 in every row. There is no class for the user's prompt, which the test plan had. It is small and must be inside one of the four.

### 1.3 Generation share: does not fit

Output tokens are billed at $20 per million. That alone sets a floor under the generation share.

| | reported generation | floor from billed output | short by |
|---|---:|---:|---:|
| t1 | 9.3 | 16.5 | 7.2 |
| t2 | 17.1 | 24.4 | 7.3 |
| t3 | 6.3 | 16.6 | 10.3 |
| t4 | 11.1 | 18.3 | 7.2 |
| t5 | 28.0 | 26.4 | 0 |
| t6 | 17.9 | 19.4 | 1.5 |
| t7 | 7.3 | 10.7 | 3.4 |
| t8 | 17.5 | 18.2 | 0.7 |

- In 7 of 8 sessions the reported share is below the floor. The median floor is 18.3 percent, against 14.1 reported.
- The likely cause **(guess)**: thinking is billed as output, but most of it is not in the transcript as text, so "characters divided by 4" cannot see it. The even scaling then handed that cost to the other classes.
- The investigations are hit hardest. They are also the sessions with the highest reading shares.

### 1.4 Cache reads: do not fit a cold start

If the first request of a session read nothing from cache, all later requests together cannot read more than (requests − 1) × everything ever written.

| | cache read | (n − 1) × cache write | ratio |
|---|---:|---:|---:|
| t1 | 657,602 | 818,631 | 0.80 |
| t2 | 454,062 | 457,443 | 0.99 |
| t3 | 548,185 | 611,181 | 0.90 |
| t4 | 572,442 | 719,070 | 0.80 |
| t5 | 861,826 | 897,376 | 0.96 |
| t6 | 562,859 | 539,407 | **1.04** |
| t7 | 179,034 | 162,128 | **1.10** |
| t8 | 442,412 | 407,490 | **1.09** |

- Three sessions break the bound. Two more keep it only if nearly everything was written at the first request, which cannot be true of a session that reads files step by step.
- Two explanations. Either the first request read part of the fixed prompt from a cache left warm by an earlier job (the documentation says sessions in the same folder can share that prefix), or some requests are missing from the "requests" column.
- The fixed share says the same thing. If the whole fixed share had been written cold, it implies 15,200 to 28,400 fixed tokens (median 19,100). The stated first request carried 23,600 to 32,400. Six of eight are below that range.
- What follows: these sessions probably started partly warm, so a truly cold session costs more than was billed, by up to about $0.07 **(model)**. And the fixed share in the table is of what was billed, not of a cold start.

### 1.5 How much could the scaling move the shares?

The scale factor was 1.9 to 3.6, far outside the 0.7 to 1.4 that `docs/TEST_PLAN.md` 1.3 allowed before a session is flagged. So the split is an estimate, and by the plan's own rule all eight sessions are flagged.

| Correction | median reading share | range | investigations | changes |
|---|---:|---:|---:|---:|
| as reported | 55.3 | 27 to 70 | 61 | 45 |
| S1: generation raised to the billed floor | 50.7 | 27 to 62 | 56 | 44 |
| S2: S1, plus output coming back in as input (guess: 60 percent of it) | 47.6 | 25 to 59 | 53 | 41 |
| S2, and reading text really 0.75 × as dense as assumed (guess) | 42.2 | 21 to 54 | 48 | 36 |
| S2, and reading text really 1.33 × as dense (guess) | 52.6 | 30 to 63 | 58 | 46 |

- S1 is not a guess. It is the smallest correction the billing allows.
- Code is denser in tokens than prose **(from general knowledge, not measured here)**, so if the even scaling is wrong, it more likely understates reading than overstates it. That pulls against the generation correction.
- The outer limit: if one class were off by the full 1.9 times against the others, 55.3 would become 42 or 67.

**My range for the true median reading share: 42 to 53 percent, most likely 48 to 51.** Investigations 48 to 58, changes 36 to 46. Single sessions run from about 25 to 60.

Against the plan's gate of 45 percent: passed on the reported figure, on the line after correction. It is three to five times the 5 to 17 percent that the earlier plan rested on. That finding is safe. The second digit is not.

---

## 2. A cost model, and the saving to expect

### 2.1 The model

A session is N requests. Each request reads the whole context so far from cache, then writes what is new.

| Part | Tokens | Paid |
|---|---|---|
| Fixed prompt and tools | F | written once at $8, then read at $0.20 on each later request |
| Reading | per reading request, the tool result | written once at $8, then read at $0.20 on each later request |
| Writing | output of every request | $20 once; the part that stays in context is then written and re-read like any input |
| A request | | reads the whole context at $0.20, and emits some output |

What single things cost in a session like the eight:

| Event | Cost |
|---|---:|
| one more request at 60,000 tokens of context | $0.018 |
| 1,000 tokens read, in a session with 6 requests still to come | $0.0092 |
| the same with 50 requests still to come | $0.018 |
| today's pack of 1,900 tokens | $0.0175 |
| the fixed prompt (28,000 tokens), cold | $0.224 |
| the fixed prompt, warm | $0.0056 |

- **A round trip costs as much as about 2,000 tokens of reading.** The earlier plan said this and it still holds.
- **In short sessions a token of reading costs almost only its first write.** Re-reading doubles it only after about 40 further requests.

**With the search**, for each question the agent has (which costs `kb` requests and `kb × tr` tokens without it):

- tokens become: pack + (1 − c × d) × the baseline reading
- requests become: 1 + (1 − c × d) × the baseline requests

`c` is coverage: the share of the needed code that the search finds. `d` is displacement: the share of the covered reading that the agent then really skips. A miss (1 − c) makes the agent read anyway. So does distrust (1 − d). In both cases the pack and its round trip are paid on top. The search's own cost is counted: a cheap-model call of $0.0004 per question, and tool descriptions added to every request.

**Calibration.** Two profiles, set to the corrected shares (S2) of the eight sessions:

| | cost | fixed | reading | generation | cache write | cache read | output |
|---|---:|---:|---:|---:|---:|---:|---:|
| model, investigation, 11 requests | $0.877 | 24 | 53 | 21 | 76,900 | 574,800 | 7,400 |
| measured, investigations (median) | $0.814 | 22 | 53 | 22 | 69,900 | 560,300 | 7,500 |
| model, change, 11 requests | $0.628 | 34 | 41 | 22 | 53,700 | 459,100 | 5,300 |
| measured, changes (median) | $0.567 | 30 | 41 | 24 | 44,900 | 502,600 | 5,300 |

The model runs 8 to 11 percent dear. Savings are ratios, so this matters little.

### 2.2 The inputs that are guesses

| Input | Low | Middle | High | Basis |
|---|---:|---:|---:|---|
| True reading share, against S2 | −8 points | S2 | +6 points | section 1.5 |
| Coverage `c`, search as today | 0.24 | 0.40 | 0.60 | **measured**: plain words, all questions; 0.60 is a mix rich in code names (guess) |
| Coverage `c`, search at its marks | 0.55 | 0.65 | 0.78 | pass mark M1 of the earlier plan, and its "right names" result |
| Displacement `d` | 0.3 | 0.6 | 0.85 | **guess.** The pilot's "the strong model re-read everything" says the low end is real |
| Displacement `d`, perfect search | 0.7 | 0.9 | 1.0 | guess |
| Pack per question, today | 1,900 | 1,900 | 1,900 | **measured** |
| Pack per question, at marks | 4,000 | 3,200 | 2,500 | the earlier plan's cap and its measured 3,221 |
| Perfect pack, as a share of what the agent reads itself | 45% | 30% | 20% | guess: the agent reads whole files and grep lists |
| Baseline requests per question `kb` | 3 | 4 | 6 | guess |
| Tool description tokens added | 1,500 | 300 | 0 | 300 is the earlier plan's cap; 0 is a command run through the shell |
| Output staying in context | | 60% | | guess |
| Fixed prompt | | 28,000, 30 percent of it warm | | section 1.4 |
| Compaction in long sessions | | at 170,000 tokens | | guess |

"Perfect" means: finds everything, and hands over only the needed lines. Even then the agent must read those lines, so reading does not fall to zero.

### 2.3 The saving

Percent of the session's total cost. Mixed work is half investigation and half change, like the eight. "Likely range" is the 10th to 90th percentile over all 729 combinations of low, middle and high. "All" is the worst and the best combination. All **(model)**.

| Search | Requests | Middle | Likely range | All combinations | Requests saved (middle) |
|---|---:|---:|---:|---:|---:|
| as today | 11 | 6.8 | −3.8 to 19.1 | −10 to 29 | none |
| as today | 30 | 10.4 | −4.4 to 23.3 | −13 to 35 | 1% |
| as today | 60 | 6.8 | −5.2 to 20.5 | −14 to 33 | none |
| as today | 100 | 6.8 | −4.5 to 20.6 | −14 to 33 | none |
| at its marks | 11 | 13.2 | −1.7 to 26.7 | −12 to 38 | 9% |
| at its marks | 30 | 18.7 | −1.9 to 34.4 | −15 to 46 | 11% |
| at its marks | 60 | 13.9 | −2.8 to 32.7 | −14 to 44 | 10% |
| at its marks | 100 | 15.9 | −2.0 to 31.7 | −15 to 43 | 10% |
| perfect | 11 | 36.9 | 19.8 to 45.2 | 14 to 52 | 43% |
| perfect | 30 | 47.4 | 26.9 to 55.5 | 19 to 63 | 44% |
| perfect | 60 | 47.7 | 25.6 to 57.8 | 19 to 64 | 44% |
| perfect | 100 | 44.3 | 25.0 to 56.1 | 19 to 62 | 43% |

By kind of work, middle values:

| Search | Requests | Investigation | Change |
|---|---:|---:|---:|
| as today | 11 | 7.9 | 5.6 |
| at its marks | 11 | 15.3 | 11.2 |
| at its marks | 30 | 22.6 | 14.8 |
| perfect | 11 | 41.5 | 32.3 |
| perfect | 30 | 53.1 | 41.8 |

**Longer sessions depend on a thing nobody has measured: whether the agent keeps reading at the same rate.** No session here is longer than 17 requests, so every long row is extrapolation. Middle values, mixed work:

| Shape of the long session | Search | 30 | 60 | 100 |
|---|---|---:|---:|---:|
| reading rate constant, compaction at 170,000 tokens | today | 10.4 | 6.8 | 6.8 |
| | marks | 18.7 | 13.9 | 15.9 |
| | perfect | 47.4 | 47.7 | 44.3 |
| reading rate constant, no compaction (a very large window) | today | 8.5 | 9.5 | 10.2 |
| | marks | 17.0 | 19.5 | 21.4 |
| | perfect | 46.4 | 52.4 | 56.8 |
| reading halves after request 12, compaction at 170,000 | today | 6.5 | 5.6 | 3.7 |
| | marks | 12.6 | 11.0 | 7.5 |
| | perfect | 34.6 | 32.0 | 27.5 |
| reading halves after request 12, no compaction | today | 6.5 | 6.7 | 7.0 |
| | marks | 12.6 | 13.1 | 13.9 |
| | perfect | 34.6 | 35.5 | 37.5 |

- The jumps between 30, 60 and 100 in the rows with compaction come from where the compaction happens to fall. Read them as "about the same", not as a trend.
- I expect reading to tail off in real long sessions **(guess)**: an agent learns the code early, then edits and tests. So I trust the "halves" rows more. Then **longer sessions do not save a larger share than short ones.** They save more dollars, because they cost more.
- At the five-minute cache price, and with a cold start, the figures move by about one point (in the script's output, 2e).

### 2.4 Which assumption moves it most

One input moved from low to high, the others at their middle. Points of saving, mixed work.

| Input | today, 11 | marks, 11 | marks, 60 | perfect, 11 |
|---|---:|---:|---:|---:|
| **Displacement `d`: does the agent skip its own reading?** | −0.9 to 13.0 | **1.0 to 23.2** | 0.2 to 28.5 | 25.0 to 42.8 |
| Coverage `c`: how much the search finds | 0.7 to 14.2 | 9.5 to 18.0 | 10.4 to 21.9 | fixed at 1 |
| Requests per question in the baseline | 4.0 to 9.4 | 9.7 to 16.8 | 10.1 to 20.5 | 35.7 to 38.1 |
| True reading share | 4.1 to 8.7 | 9.2 to 16.2 | 12.5 to 15.5 | 33.2 to 39.7 |
| Pack size, or the needed share | none | 11.5 to 14.7 | 12.6 to 15.1 | 30.2 to 41.4 |
| Tool description tokens | 5.5 to 7.1 | 12.0 to 13.6 | 13.8 to 14.0 | 35.8 to 37.2 |

- **Displacement moves the result by 22 points. Coverage moves it by 8 or 9.** Everything else moves it by 7 or less.
- Displacement is a guess with no measurement behind it, apart from one pilot that points to the low end.
- The uncertainty in the reading share, which section 1 spends so long on, is only the third or fourth item. The Phase 0b result is good enough for the decision.
- Break-even: the search costs more than it saves when c × d is under about 0.13 (today's pack) or 0.18 (the larger pack at the marks). Today's search on plain-word questions has c = 0.24. With d at 0.6 that is 0.14: on the line.

### 2.5 Against what is already known

- The pilot found 0 to 9 percent saved with a cheap reader (n = 3). The model's "today" row says about 7, likely −4 to 19. They agree, for what three runs are worth.
- Today's search saves **no round trips** at the middle values: one call per question, plus the agent's own reading for the three quarters it did not find or did not trust, comes to as many requests as before.

---

## 3. The most any reading aid can save, and the goal

### 3.1 The ceiling

| Bound | 11 requests | 30 | 60 | 100 |
|---|---:|---:|---:|---:|
| Absolute: all reading and all reading requests vanish. Impossible, since the agent must see the code | 54 to 64 | 67 to 76 | 72 to 79 | 73 to 79 |
| Practical: a perfect search, fully trusted, one call per question, only the needed lines; needed lines are 45% of what the agent reads itself | 36 | 47 | 46 | 45 |
| ... needed lines are 30% | 43 | 54 | 56 | 53 |
| ... needed lines are 20% | 47 | 59 | 61 | 59 |

All **(model)**, mixed work, reading rate constant. If reading tails off in long sessions, the middle practical row falls to about 28 to 38 in the long columns.

So the most a reading aid can save on sessions like the eight is **about 35 to 47 percent**, and on longer sessions somewhere between 28 and 60 depending on a shape nobody has measured.

### 3.2 Is 60 percent of the cost still possible?

I read the goal as `docs/TEST_PLAN.md` 7.3 states it: cost of the layer at most 0.60 of the baseline, a saving of 40 percent. (If it ever meant a saving of 60 percent, that is above even the absolute bound for short sessions.)

| | Combinations out of 729 that save 40 percent or more |
|---|---:|
| perfect search, mixed work, 11 requests | 192 |
| perfect search, investigation only, 11 requests | 333 |
| perfect search, mixed work, 30 to 100 requests (reading rate constant) | 414 to 441 |
| search at its marks, mixed work, 11 requests | **0** |
| search at its marks, investigation only, 11 requests | 8 |
| search at its marks, mixed work, 60 requests | 21 |

- **With a perfect search it is possible but not likely on short sessions, and about even on long investigations.** With a search at its marks it is not reachable. No real search is perfect.
- The earlier plan was too gloomy about the ceiling and right about the promise. The 40 percent saving is not ruled out by arithmetic any more, as it was at a reading share of 10 percent. It is ruled out by what a search can do.

Two gates in `docs/TEST_PLAN.md` follow from the old goal and should be reset **by the owner, before they are run**, as that plan itself requires:

- Phase 3 asks that perfect evidence cost at most 50 percent of the baseline. The model puts perfect evidence at about 53 to 63 percent of the baseline. As written, the gate would probably stop the project for a reason that is already known. A mark that fits the honest goal is 70 percent **(my proposal)**.
- The main pass mark of 0.60 falls back, by that plan's own rule for a reading share in the 25 to 45 band, to 0.80. The corrected share is on the edge of that band. At the marks, a saving of 20 percent is reached by about a quarter of the combinations (187 of 729 mixed, 243 for investigation). So 0.80 is a stretch, not an expectation.

### 3.3 An honest goal that is still worth having

**Cost at most 0.85 of the baseline on investigation work in an existing codebase, with the upper bound under 0.95, and answers no worse.** For change work, 0.90. Half the combinations at the marks reach a 10 percent saving (404 of 729), so even this is not safe.

Is that worth having? At the measured prices, 15 percent of an investigation is about 12 cents. For one person it is small change. For a team that runs thousands of such sessions it is real. It does not carry a product alone.

**Time.** A request is one wait for the model. Requests saved, as a share of all requests **(model)**:

| Search | Investigation | Change |
|---|---:|---:|
| as today | −11 to 7, middle −1 | −6 to 5, middle 0 |
| at its marks | −5 to 25, middle 11 | −3 to 15, middle 7 |
| perfect | 37 to 62, middle 53 | 22 to 38, middle 33 |

- Wall time per request was not in the figures, so I cannot turn this into seconds. As a share it is at most what the table shows, and the cheap-model step inside the search takes back 1 to 3 seconds per question (the earlier plan's estimate).
- So at the marks the time gain is about a tenth. The earlier plan's claim of "speed" is true of the search call itself (25 ms against a grep loop). It is not yet true of the session.

**Quality.** Nothing here measures it. Two things to hold in mind:

- For: complete caller lists and whole definitions are things an agent with grep gets wrong quietly. That could raise quality at equal cost, and may be the better reason to build the name lookups.
- Against: a pack with 40 percent of the needed code and 18 percent precision can make an agent stop early and answer from part of the evidence. The cost model counts that as a saving. It is a loss. Any cost result must be read beside correctness, as `docs/TEST_PLAN.md` 7.3 already demands.

---

## 4. Writing less

**The share that is output.** From billed tokens, so this is firm:

| | output cost as a share of the session |
|---|---|
| investigations | 17, 24, 17, 18: median 17.5 percent |
| changes | 26, 19, 11, 18: median 18.8 percent |
| all eight | median 18.3 percent; about 23 with the cost of output staying in the context (guess) |

**The share that is code is not measured.** The table does not split output into thinking, prose, tool calls and code. My **guess**: 0 to 5 percent of output on investigations, which end in a written report, and 15 to 40 percent on changes. The transcripts can settle this for free (6.3).

A token of code costs $20 as output, then $8 to enter the context, then $0.20 on each later request. That is 1.4 times its output price in a short session and 1.7 in a long one.

| Kind of work | Code as a share of cost | Saved by halving the code |
|---|---:|---:|
| investigation, 11 requests | 0 to 1.3 | 0 to 0.6 |
| change, 11 requests | 4 to 11 | 2 to 5.5 |
| change, 60 requests | 5 to 13 | 2.4 to 6.4 |
| the eight as a mix | 2 to 6 | **1 to 3** |

All **(guess)**, because the code share is a guess.

**Said plainly: on work like this, it is small.** About 1 to 3 percent of cost, and at most about 6 percent on long change sessions. It is smaller than the uncertainty in every other number in this document.

**Later reading.** Code that was never written is never read again. 1,000 tokens of code left unwritten save $0.020 once, and $0.0092 each time a later session would have read them in full. After about two such reads, the reading side is the larger half. That is the better argument for the limit, since reading is where the money is. But it is slow, and a limit on each change only slows the growth of the codebase. It does not shrink what is there. I cannot put a figure on it without knowing how often written code is read again.

Three cautions for the spec on `plan/writing-limit`, which I have not read:

- These eight tasks are small changes to an existing codebase. On new projects, where the older runs found reading at only 5 to 17 percent, output is a much larger share and a writing limit could matter more. Nothing here measures that.
- A limit can cost thinking. Thinking is billed at the same $20, and is already most of the output.
- Its case may be better made on quality and ease of review than on cost.

---

## 5. The fixed part

Fixed cost was 24 to 37 percent of what was billed. Nearly all of it is the first write: 28,000 tokens at $8 is $0.224, against $0.006 for each later request.

### 5.1 What can be done about it

| Lever | Size | Who can pull it | Note |
|---|---|---|---|
| **Cache lifetime: five minutes, not one hour** | **24.5 percent of total cost on these eight (measured)**; 20 to 30 per session | a setting in the harness | Lowers the price of every write, reading included. Right for jobs that run without pauses. Wrong for a person who steps away: one expiry at 60,000 tokens costs $0.29 to rebuild, against about $0.16 a session for the dearer rate. On a subscription within plan usage it changes no bill |
| **Start warm** | up to $0.22 a session, about 30 percent of a median one | how jobs are scheduled | The fixed prompt is shared between sessions in the same folder when the tool list is the same. Run jobs one after another within the cache lifetime and do not change tools or servers between them. These eight seem to have had part of this already (1.4), so less is left |
| **A shorter tool list** | $0.010 per 1,000 tokens removed in a cold short session, $0.028 in a 100-request one. Removing 8,000 tokens (guess at what could go) is about 11 percent of a median session | harness settings | Not something a bolt-on does; it is configuration |
| **Do not add to it** | a helper with 1,500 tokens of tool descriptions costs 2.1 percent of a median session, a sixth of what the search is expected to save | the layer itself | The earlier plan's cap of 300 tokens is right. A plain command run through the shell adds nothing |
| **Fewer requests** | $0.018 each, 2.5 percent of a median session | the layer, by answering in one call | Already counted in section 2. At the marks it is worth 1 to 2 points |
| **Fewer, longer sessions** | negative | | Eight short warm sessions cost $4.80 in the model; the same work as one long session costs $6.20 to $7.83, because the growing context is re-read. Short and warm is the cheaper shape |

All figures in the "size" column are arithmetic on list prices, except where marked.

**Can a bolt-on layer do anything about the fixed part? Very little.** It can avoid adding to it, and it can save a few requests. The large items are settings and scheduling. They cost nothing to try, and they are worth more than the search at its marks. But they are advice, not a product.

### 5.2 Which of the three is the best target

| Target | Share of cost | What can realistically be removed | By what |
|---|---:|---:|---|
| Reading | 42 to 53 | about 13 (−2 to 27) at the marks; ceiling 35 to 47 | a product: the search |
| Fixed, and the price of writes | 24 to 37 fixed; writes are 65 of the bill | about 24 from the cache lifetime where it applies; some more from a warm start and a shorter tool list | settings, no product |
| Writing code | 2 to 6 | 1 to 3 | a limit on the agent |

- **Reading is the best target for a product.** It is the largest share, and the only one where a bolt-on layer changes what happens. This reverses the earlier plan's first objection.
- **The settings come first**, because they are free and because they change the baseline against which everything else is measured. The share saved by the search barely moves with them (2.3), but the dollars do.
- **Writing is the weakest target on this kind of work.**

---

## 6. What this does to the earlier plan

### 6.1 Verdict on the earlier estimate

| Claim in `docs/REDESIGN_PLAN.md` | Now |
|---|---|
| Reading is 5 to 17 percent of cost, somewhat more on existing code | **Wrong for existing code.** 42 to 53 percent |
| Saving of 4 to 14 percent, from share × 0.7 × the share of searches where the pack is enough | **About right in its result, for a different reason.** Its own formula with the measured share gives 14 to 33. The model here gives 13 at the marks, because it also counts the pack, the round trip, and the agent that reads anyway |
| The 60 mark is not reachable through search | **Still right as a promise.** But a perfect search now gets close, which it could not at a share of 10 percent |
| Fixed overhead of about 30,000 tokens is out of the search's reach | **Right**, and it is mostly a matter of settings |
| Cached re-reading is very cheap | **Right, and it misses the point.** The first write is the cost, at $8 and not $5 |
| "The agent reads anyway" is the largest open risk | **Right, and now shown by arithmetic** to be the largest single input |
| Phase 0 can end the whole line of work | It did not. It passed, narrowly after correction |

### 6.2 Is the name-guessing test still worth its price?

**Yes in itself, but not as the next step.**

- For it: reading is large, so finding the right code now matters. The test moves coverage from 0.24 on plain-word questions towards 0.55 or more. In the model that is worth about 8 points of saving.
- Against doing it now: it measures coverage only. Displacement is worth 22 points and has not been measured at all. If the agent re-reads what it is given, no gain in coverage is worth anything, and the $30 to $60 for the smaller version (the earlier plan's figures, API and question writing together) would be spent on the second-order question.
- Also against doing it now: the test is about plain-word questions. An agent in the middle of its work mostly searches for names it has just seen **(guess)**, and for those the search already finds 88 percent. The eight transcripts can show the real mix for free. The earlier plan itself listed this as a reason to stop at its step 2.

### 6.3 The order of steps

| # | Step | Cost | Changes from the earlier plan |
|---|---|---|---|
| 1 | Check how the sessions are billed and set the cache lifetime to match. Re-price the baseline | free | new |
| 2 | **Re-cut the eight transcripts** with one more script. See below | free | new. Stands where "run Phase 0" stood |
| 3 | **Ceiling run on the same eight tasks.** See below | about $20 to $30 at list price, on the subscription **(estimate)** | moved up: this is Phase 3 of `docs/TEST_PLAN.md`, cut down, and now before the name test |
| 4 | The three changes that need no test (explicit lookups, no verdict, the names footer) | as planned | unchanged. They can go on beside steps 2 and 3 |
| 5 | The name-guessing test, smaller version | $30 to $60 **(the earlier plan's estimate)** | only if step 3 shows a saving of 25 percent or more with tools on, and step 2 shows that plain-word questions are a real part of what agents ask |
| 6 | Build `hfy ask`, or the fallback, by the table in the earlier plan's 1.4 | as planned | unchanged |

**Step 2, the free one.** From the eight transcripts, with no model:

- cache read and cache write of the first request of each session. Settles warm or cold (1.4).
- usage per request, and output split into thinking, text, tool calls and code. Settles the generation share (1.3) and the code share (section 4).
- tokens read against tokens in the lines the agent later cited or edited. Gives the "needed share" of 2.2.
- reading requests per question. Gives `kb`.
- the agent's own search patterns, sorted into code names and plain words. Says how much of the plain-word problem is real.
- the token count of the tool results as the provider reports them, per class, if the harness logs it. That removes the "characters divided by 4" scaling.

This replaces four of the six guessed inputs. It does not touch displacement.

**Step 3, the cheapest measurement that would change the decision most.**

- For each of the eight tasks, build a perfect pack by code: the lines the baseline session read and then cited or edited, taken from its transcript. One strong-model session checks the eight keys.
- Run each task with that pack twice: once with the agent's own tools left on, once with them taken away (arms O and X of `docs/TEST_PLAN.md`). Two repeats each, and one more baseline run per task to see the noise. That is 40 runs at $0.40 to $0.70, so about $20 to $30 **(estimate)**.
- It measures two things together that nothing else has: the real ceiling, and whether the agent re-reads.

| Result, saving against the baseline | Meaning | Then |
|---|---|---|
| tools on: 25 percent or more, answers no worse | the agent uses what it is given; the ceiling is real | step 5 |
| tools on: under 15 percent; tools off: 25 or more | the saving comes from taking tools away, not from better search | the product is a closed pack; the name test matters only for filling it |
| both under 15 percent | even perfect evidence saves little | stop working on search for saving. Keep the name lookups for exactness |
| between | unclear at n = 8 | step 4 only; decide again with more tasks |

These marks are my proposal. They should be fixed by the owner before the run.

Eight tasks and two repeats will show an effect of 25 percent and will not separate 10 from 15 **(guess; the run-to-run spread is not known)**. The keys come from what the baseline run itself found, which flatters the pack a little. For a ceiling that is the right direction to err.

---

## 7. What is weak in this estimate

- **One repository, one model, one harness, eight short sessions.** Everything about 30 to 100 requests is extrapolation.
- **Displacement, the largest input, is a guess.** So is the number of requests per question, and the share of what an agent reads that it needed.
- **The reading share rests on a split that had to be scaled by 1.9 to 3.6** and that fails one check against billing (1.3). I corrected it by the smallest amount the billing allows. The true figure could be 5 points either side.
- **The model treats every request as an average.** Real sessions read at the start and write at the end. The "reading halves" rows are a crude stand-in.
- **The grid's "likely range" treats the six inputs as independent and equally likely at low, middle and high.** It is a way to show width, not a probability.
- **Prices are from the earlier plan's table,** confirmed only by the fit to the Phase 0b costs. The cache settings and the sharing of prefixes between sessions are from the harness's documentation, not from these sessions' logs.
- **Quality is not in the model at all.**

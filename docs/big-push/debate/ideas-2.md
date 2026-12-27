# Ideas 2: what if the opposite of our design is right?

**The figure that decides goal B:** a job costs 50 cents without the search, 39.7 with it. 75% off means 12.5. The fixed start alone costs 15.1 (WHOLE_JOBS). **While Opus pays a full start for each job, 75% is impossible, even if all else were free.** Only ideas 4 and 6 come near.

The 39.7 cents: start 15.1, Opus searching and reading 7.6, our search 8.5, changes and thinking 8.5.

Goal A: of about 220 places 156 are found, **46 are never listed (20.9 points)**, 18 are listed but not picked (8.2 points) (RESEARCH_scout:1274, 1532).

Nothing here was run. "Most" is arithmetic, not a forecast.

## Banned: what everybody would have

1. Give the scout more: longer list, contents page, meaning model, voting.
2. Opus plans, a cheap model writes; or lower effort. *(Turned round in 4.)*
3. Shorten what Opus reads.

## A: the scout

### 1. Tests know the way
**Ours:** tests count 0.35 and prose 0.3 of code (`search.ts:44`).
**Opposite:** they are the best *signpost*: test titles, documents and error messages use the asker's everyday words.

**In a job:** "What happens when a lease runs out?" Plain code first searches only tests, documents and messages, takes the 20 best and collects the project names in them, rare ones first. The code defining those names becomes a sixth view in the order. Tests themselves stay marked down.

- **Attacks:** the 46 never listed. **Most:** all listed, 55% picked (the rate for new places, FIND_ORDER_PAID): 71 → 82. My guess: 1 to 3 points. No model call, same list size.
- **May fail:** linked pieces reached only 20 of 87 missed places (GROK_BUILD). Those started from found code, these start from the question.
- **Kill, free:** rebuild the lists of used sets 1 to 4. Dead if fewer than 10 of the 46 come on, net of places pushed off.
- **Files:** `src/scout/order.ts`, `src/search.ts`, `src/index.ts`.

### 2. Two short-sighted scouts
**Ours:** one Haiku sees everything.
**Opposite:** nobody does. This is no vote: no piece is read twice.

**In a job:** the list is dealt like cards, file by file, to two scouts. Each reads 35,000 bytes, at the same time, and may pick nothing. Plain code joins the picks, at most 8.

- **Attacks:** the 18 not picked. Haiku picked 95% of the right places among the first ten pieces, 58% further down (FIND_ORDER_PAID). Now twice as many stand near the top.
- **Most:** 8.2 points, 71 → 79. My guess: 2 to 4. Only the instructions are paid twice, about 0.02 cent.
- **May fail:** late pieces may simply be harder; that table is older than grouping by file. Precision may fall.
- **Kill, about 35 cents:** repeat only the second call on sets 3 and 4. Dead if fewer than 5 misses are won or precision falls by over 3 points.
- **Files:** `src/scout/find.ts`, `src/scout/talk.ts`, `src/scout/layer.ts`.

## B: the whole job

### 3. The answer comes before the question
**Ours:** Opus decides to search, asks, waits, reads, searches again.
**Opposite:** the code is there when it wakes.

**In a job:** the person presses Enter. A `UserPromptSubmit` hook gives the request to `find`; the checked lines go in beside it (at most 10,000 characters). Opus's first request can already be the answer. `find` stays for gaps. Plain code skips messages like "yes, go on".

- **Attacks:** 7.6 + 8.5 = 16.1 cents. **Most:** about 2 remain: 39.7 → 25.7, **49% below 50**.
- **May fail:** "add two small features" names no place. Wrong lines are paid for in every message. Opus may check everything again.
- **Kill, about 5 cents:** give the requests of the six planned jobs to `find`. Dead if at least half of the needed places come back in fewer than three.
- **Files:** `src/scout/hook.ts`, `src/scout/install.ts`, `src/scout/find.ts`.

### 4. Haiku is the boss, Opus is the tool
**Ours:** the dear model leads, the cheap one serves.
**Opposite:** the cheap one sits where start, waiting and re-reading are paid. Unlike banned idea 2, **Opus writes the code**, Haiku runs the errands.

**In a job:** `hfy job run` starts Claude Code with Haiku. It searches and collects exact lines, checked by plain code. It calls the helper `surgeon` (Opus, short prompt of its own) with the original request and those lines. The surgeon returns the change, or "I lack X". Plain code runs the tests. After two failures, or without any tests, the job goes to Opus as today.

- **Attacks:** start, reading and search: 31.2 cents. Haiku's tokens cost 1/40 of Opus's, cache reads 1/20.
- **Most:** Haiku 1.5, Opus reading 6,000 tokens 3, its work 8.5 = 13 cents, **74% below 50**. If one job in five falls back: 21 cents, 58%.
- **May fail:** the biggest danger to quality. Our only cheap-reader test gave 3 right of 12 against 6 (`PLAN.md:38`). Passing tests do not prove a job right.
- **Kill, about 60 cents:** the lease question four times. Dead if two packages lack a needed place. Then ten jobs with hidden checks, about $5, also **against Opus alone at low effort**.
- **Files:** `src/scout/texts.ts`, `src/scout/install.ts`, `src/job/main.ts`, `src/job/claude.ts`.

### 5. Never start fresh
**Common advice:** a clean conversation for each job.
**Opposite:** one start, many branches.

**In a job:** `hfy job run a.md b.md c.md` opens one trunk: start and project notes, no work. Each job branches from it (`--resume … --fork-session`) and drags no other job's history along. They run while the trunk is warm: 5 minutes with an API key, usually 1 hour on a subscription.

Today, sessions in a row share the start only if git status is unchanged (RESEARCH_savings:215), and the first finished job changes it. A branch should keep the trunk's old status.

- **Attacks:** the start, 15.1 cents; reading it costs 1/25 of storing it. **Most:** three jobs, (15.1 + 0.6 + 0.6) / 3 = 5.4 each: 39.7 → 30, **40% below 50**. With idea 3 about 16 cents, 68%.
- **May fail:** people often have one job, not three. Branches must be told what changed. Whoever stays in one conversation gains little.
- **Kill, about 25 cents:** one trunk, one changed file, three tiny branches. Dead if most of the start is stored again.
- **Files:** `src/job/main.ts`, `src/job/claude.ts`, `src/job/core.ts`.

### 6. Operate blindfolded (the mad one)
**Everybody:** find, read, change.
**Opposite:** change, then find.

**In a job:** Opus gets the request and one page of file and function names, no tools, a short prompt. It writes the patch *as if* it knew the code, marking guesses: `ASSUME: leases have an expiry field`. The invented code is the search query: plain code finds the real lines that resemble it. Haiku fits the patch and lists false assumptions. Only those, with the real lines, go back to Opus, once. Tests decide; a failure goes the normal way.

- **Attacks:** start, reading and search, 31.2 cents. **Most:** prompt 1, Haiku 1, Opus's work 8.5 = 10.5 cents, **79% below 50, the only one past 75%**; a second round adds about 2.
- **May fail:** probably. A patch can fit and still break an unwritten rule. Useless for questions.
- **Kill, about $1:** 20 past commits of public projects; Opus sees only message and names. Dead if under 70% of the changed places are listed, or over half of the patches need rewriting.
- **Files:** new `src/job/blind.ts`; `src/job/main.ts`, `src/scout/find.ts`, `src/scout/order.ts`.

## Order

1 (free), 5 (least danger to quality), 3, 4 (the serious way towards 75%), 2, 6.

**My guess:** 3 and 5 together give 40 to 55% on small jobs in a row. 75% needs 4 or 6 at unchanged quality, which nothing in `in/` shows. Percentages must not be added. All rest on two small jobs.

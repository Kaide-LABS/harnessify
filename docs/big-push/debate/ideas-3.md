# Round 1, ideas 3: what a tired engineer would do in one afternoon

**Honest headline.** On the two measured jobs, 75% means 12.4 cents against 49.7 without search. The fixed start alone is 14.6 to 15.1 cents (WHOLE_JOBS). **While Opus runs the job with that start, I see no route to 75%.** My bet for the most per hour of work is B1 (effort). The price effects below are reckoned, not measured.

## Banned: what everybody would have

1. Give the work to a cheaper model.
2. Squeeze tool output and old history.
3. Search harder: longer list, embeddings, contents-then-open.

## A. Find more

### A1. Let Opus bring the words, and drop Haiku's first call
**In a job.** Claude's `find` call must carry 5 to 10 guessed code names; Opus knows framework habits. If enough occur in the code, plain code builds the list and Haiku only picks.

**Attacks.** Places never listed: 46 of about 220 (RESEARCH_scout, "Summaries and guessed questions", calculated). Older test: 60 of 88 misses were unlisted (FIND_ORDER_PAID). Words matter: places listed were 23% without a model and 74% with Haiku's guesses (OPEN_RETRIEVAL).

**Most it can win.** All 46 listed and picked at 55%: +25 places, **about +11 points**. Cost: about 60 Opus output tokens (+0.12 cent) minus one Haiku call. Time: about 1.3 s less (FIND_FAST, first turn).

**Why it might fail.** Opus has not seen the project, so its guesses may equal Haiku's. PLUGIN_FIND: Claude already puts guessed names in questions, and plain code then answers without the scout. New words can push right places off the list. Without Haiku's names call the list may get worse.

**Kill it.** Free: add each missed place's true identifiers as words; if under 10 of 46 enter the list, stop. Then paid, about $0.50: Opus words for one used set, list length fixed, against today.

**Files.** `src/mcp/server.ts`, `src/scout/find.ts`.

### A2. Search what people wrote in git, not only the code
**In a job.** The index gives each file its commit subjects. "Why are retries capped?" matches "cap retry storm", though the code says `maxAttempts`. Matching files get extra list places; lines still come from disk. Commit text stays on the computer and is not sent to Haiku.

**Attacks.** The same 46 never-listed places.

**Most it can win.** Arithmetic ceiling +11 points as above. Realistic is 0 to 4: the nearest study added 4.9 and 3.1 points of file accuracy on bug reports, and **lost 13.1** on its short-history group (RepoMem, in RESEARCH_scout, "Git co-change").

**Why it might fail.** Messages like "fix" say nothing. Shallow clones have no history. Big commits tag everything.

**Kill it.** Free, on used sets with full clones: fewer than 10 of the 46 recovered means stop. Skip commits touching over 30 files.

**Files.** `src/git.ts`, `src/index.ts`, `src/search.ts`.

## B. Cheaper per job done right

### B1. Turn the effort down, turn it up only when the check fails
This turns ban 1 round: same model, less of it.

**In a job.** `hfy job run` starts Opus at low effort. Plain code runs the project's test command. Green: done. Red: a second run at medium, told what failed. With no check command, it stays at medium.

**Attacks.** The whole bill, including requests and reading, not only the 8.5 of 40 cents for changes and thinking (WHOLE_JOBS).

**Most it can win.** Anthropic's Opus 5.5 figures (RESEARCH_savings, "Strong model plans"): low $1.84 with 63.0% passing, medium $4.78 with 72.1%. Rerunning every low failure: 1.84 + 0.37 × 4.78 = $3.61, **24% less**. Their own escalation calculation gives about 23% against medium ("Choosing the model by difficulty").

**Why it might fail.** A weak test passes bad work: worse results sold as savings. Failed jobs are dear to rerun. Not measured on Opus 5.6. Interactive users get no escalation.

**Kill it.** Paid, about $4: four jobs with hidden checks, low and medium, two runs each. Any low result that passes the visible test but fails the hidden one kills "test as judge". Under 20% cheaper also kills it.

**Files.** `src/job/claude.ts`, `src/job/core.ts`, `docs/JOB.md`.

### B2. Throw out what Claude carries and never uses
**In a job.** `hfy on lean` reads the person's own session records, lists tools and connected servers not used in 30 days, shows what they weigh, and after a yes writes bare deny rules. `hfy off lean` restores.

**Attacks.** Fixed start, 15.1 of 40 cents, 38% (WHOLE_JOBS).

**Most it can win.** Half the start: **19%** (WHOLE_JOBS). Users with several servers carry more: one log had a median 52,000 starting tokens with four (RESEARCH_savings, "Where the money goes"). `adapt servers` and `adapt start --numbers` already do half of this.

**Why it might fail.** Newer Claude Code has a shorter prompt and can defer tool definitions, so little may be left. Most of the start belongs to Claude Code. A rare tool is missed just when needed.

**Kill it.** Free, one hour: `/context` before and after, on a clean setup and an everyday one. Under 3,000 tokens saved: stop.

**Files.** `src/setup/features.ts`, `src/setup/main.ts`, `src/adapt/`.

### B3. Answer before Claude asks
**In a job.** A UserPromptSubmit hook runs `find` on a prompt about this project. The lines arrive with it, saving the request that asks.

**Attacks.** The "search and cheap model" 8.5 cents and Claude's own 7.6 (WHOLE_JOBS). Haiku itself is about 0.5 cent a question (FIND_CHOOSE), so most of the 8.5 seems to be Opus.

**Most it can win.** The sure part is one request: about 35,000 cached tokens (0.7 cent) plus the call's text (0.3), **about 3%**. If it also ended all of Claude's own searching: (1 + 7.6) / 40 = **22%**.

**Why it might fail.** A prompt is a worse question than one Claude writes. Claude may search anyway. Irrelevant lines are paid for on every later request. Typed prompts (redacted) now go to Haiku without Claude choosing to ask; same provider, but the switch-on text must say so.

**Kill it.** Free first: split the 8.5 cents from the run records; if it is not mostly Opus's request and reading, lower the hope. Free too: run `find` on the four job texts and see whether the lines Claude later edited are there. Then about $2 for paired runs.

**Files.** `src/scout/hook.ts`, `src/scout/install.ts`, `bin/scout-hook.mjs`.

## The mad one

### M. Do not wake Opus at all
**In a job.** The person types `?? where do we decide a lease is late`. The hook runs `find`, shows the exact lines and **blocks the prompt**. No Opus request, no 15-cent start. If the lines are not enough, they send the question again without `??`.

**Attacks.** Everything, on look-it-up questions.

**Most it can win.** Lease cost 37 cents with search; the scout is about 0.5: **about 98% on that kind of job**, and seconds instead of 33.

**Why it might fail.** Code without explanation is not equal work. The scout finds 71 of 100 places. If they then ask Opus, the scout was paid twice. `hfy find` in a terminal already exists.

**Kill it.** Free: check that a blocked prompt can show 60 lines readably. Then on 10 real questions, the person marks "enough" or "asked Claude anyway". Under 5 enough: stop.

**Files.** `src/scout/hook.ts`, `src/scout/install.ts`.

## One afternoon idea I rejected
"Just buy the one-hour cache" for long test pauses ($0.38 of $1.21 in brackets). One-hour writes cost $8 against $5 per million. It pays only if the tokens rewritten after pauses exceed 60% of all other tokens written. On short jobs it loses; subscribers already get one hour.

## One afternoon
Run the free checks of B2 and A1. Then pay for B1. Even if B1 and B2 both deliver their best on top of today's 20%, the total is about 1 − 0.8 × 0.76 × 0.81 = **51%**, probably less because they overlap. That is not 75%.

# Ideas 0: why must the biggest cost exist at all?

**One job with the search costs 39.7 cents** (WHOLE_JOBS.md): fixed start 15.1, search 8.5, Opus's own reading 7.6, changes and thinking 8.5. Without the search: 49.7. The owner's 75% means **12.4 cents**. The start alone is dearer.

**Banned, because everybody has them**
1. Trim the start. *Turned round in 3.*
2. Opus plans, a cheap model writes. *Turned round in 6.*
3. A longer list, a contents page or embeddings for the scout. *Turned round in 2.*

c = cents; "guess" = not measured. Idea 4 contains idea 3.

## A: the scout

### 1. The asker guesses the words
**Why does the first Haiku call exist?** To guess code words, though Opus, who asks, knows more about code.

**In a job:** Opus calls `find` and must also send a sketch: 3 lines of code it expects to exist. Plain code searches the sketch's words. Haiku only chooses. (`words` exists today, but is optional.)

- **Attacks:** places never listed, 46 of about 64 misses (RESEARCH_scout, "Several views"). Guessing grows with the model: right places listed 23% with none, 53% with Qwen 4B, 74% with Haiku (OPEN_RETRIEVAL).
- **Most it can win:** half of the 46 listed (guess), 55% of those picked = 13 of 220 places, **+6 points**. Cost is level: 40 Opus tokens, 0.08c, for a call of 0.11c. About 1.2 s saved (one stored answer, `find-choose-raw/new-1.jsonl`).
- **May fail:** Haiku sees the project's real names, Opus does not.
- **Kill check:** one Opus call with 30 used questions, no code shown, under 30c (guess); the lists are then free. Dead if they hold fewer right places than Haiku's.
- **Files:** `src/mcp/server.ts`, `src/scout/find.ts`, `order.ts`.

### 2. The scout who already knows the house
**Why does a list exist?** Because every question meets a scout who has never seen the project. Reading again from the cache costs a tenth.

**In a job:** at the first question Haiku gets a map: every path and name, up to 90,000 tokens, unranked. Each question forks from that conversation. Haiku names up to 25 entries; plain code opens them beside the 30,000 best-ranked bytes; Haiku picks lines.

- **Attacks:** the same 46 places, by removing the ranking that hides them.
- **Most it can win:** all 46 in view, 55% picked = **82%** (RESEARCH_scout). Overlaps idea 1.
- **Cost:** 1.1c once, then about 0.35c a question (guess) against 0.66c today. **It pays only from the fourth question while the cache lives.**
- **May fail:** a name says little; large projects do not fit; above 100,000 tokens the price is five times higher. More names go to the same provider: tell users. Whether forks of `claude -p` share the cache is untested.
- **Kill check, free:** on used sets 3 and 4, count unlisted places with a telling name, and projects that fit. Dead under 25 of 46.
- **Files:** `src/scout/talk.ts`, `back.ts`, `find.ts`; new `map.ts`.

## B: the whole job

### 3. Haiku at reception, Opus in a bare room
**Why does Opus pay for Claude Code's start?** Only because it sits in the main chair.

**In a job:** `hfy on` sets the project's main model to Haiku, after asking. It carries all instructions and tools at 1/40 of the price and only calls the helper `worker`: Opus, short prompt, five tools. A hook replaces Haiku's wording with the user's exact words and the project's rules. Opus does all the thinking and writing.

- **Attacks:** the start, 38% of the job.
- **Most it can win:** Haiku's shell under 1c, Opus's own start about 3c (guess: 4,000 tokens). 39.7 → 28.5c, **43% below no search**.
- **May fail:** Haiku answers itself instead of delegating. In long sessions the start is paid once, so the gain shrinks. The documentation's one example of a helper's start is 9,890 tokens (illustrative).
- **Kill check:** one trivial job, about 15c; read the cost per model. Dead if Opus's start exceeds 10,000 tokens or Haiku fails to delegate.
- **Files:** `src/scout/install.ts`, `texts.ts`, `hook.ts`; `src/setup/features.ts`.

### 4. One letter, one answer
**Why is there a loop?**
**In a job:** before Opus wakes, plain code and the scout gather the request, the found code, nearby tests and the check command. Opus gets **one letter** and one tool, `submit`: all edits, or "I lack X". Plain code applies them, runs the check and ends on PASS without asking Opus again. On failure only the error lines go back. After two failures the worker of idea 3 takes over.

- **Attacks:** search, reading and changes, 62% of the job, plus the start.
- **Most it can win:** letter of 10,000 tokens 5c, answer of 2,000 tokens 4c, scout 1.3c, repairs 1.2c, shell 0.5c (sizes are guesses) = **12c, 76% below 49.7c**.
- **Honestly:** if a share p succeeds, cost = 12 + (1 − p) × 28.5. p = 0.7: 59% less. p = 0.5: 47% less.
- **May fail:** at 71% found, a job needing four places has them all in 25% of cases (0.71⁴, if independent). So goal A decides goal B. Without tests there is no PASS, and the loop must stay. `submit` bypasses the usual edit prompts, so it must ask and be undoable.
- **Kill check:** calendar and kanban by hand: letter from today's `find`, one Opus answer, hidden checks; under $1. Dead if neither passes within two letters.
- **Files:** new `src/job/letter.ts`, `submit.ts`; `src/mcp/server.ts`, `src/job/core.ts`, `src/scout/run.ts`.

### 5. Never go cold by accident, forget when cold
**Why is a conversation ever stored twice?**
**In a job:** a hook wraps long commands. After four minutes they return "still running, ask again", and that small request keeps the cache alive. Between jobs, once the cache is dead, everything must be stored again anyway: the cheapest moment to forget. hfy holds the next message and offers `/clear`; a start hook puts back a short written state.

- **Attacks:** $0.38 of $1.21 in brackets = 31% (WHOLE_JOBS); in one user's log, idle expiry was 43% of stored tokens (RESEARCH_savings, #94177).
- **Most it can win:** a beat costs about 1.5c against 38c: brackets falls about **30%**. **On the two counted jobs: nothing.**
- **May fail:** subscribers' main conversations keep their cache for an hour, so beats help only API-key users and helpers.- **Kill check, free:** `hfy cost --all --json` on the owner's records. Dead if pauses cause under 5% of spending.
- **Files:** `src/scout/run.ts`, `hook.ts`; `src/cost/watch.js`.

## The mad one

### 6. Four cheap strangers, and a judge who reads only the quarrel
**Why does Opus read what nobody disputes?**

**In a job:** four Haikus each do the whole job in separate git worktrees, each with different pieces from the scout. Plain code checks and compares all four. Opus, in its bare room, sees only the request, the spots where they differ and the failing lines, and decides those. If all four fail, idea 3 does the job.

- **Attacks:** everything Opus does.
- **Most it can win:** four runs 8c, judge 4.5c (guesses) = 12.5c, **75% less**. If 40% need rescue: 24c, 52% less.
- **May fail, probably does:** wrong answers can agree as strongly as right ones (RESEARCH_scout, "Knowing when an answer is weak"). Unanimous error would be sold as a saving, so without a real check this must not run. Haiku helpers cost Anthropic 4.2 points of passes.
- **Kill check:** four Haikus each on calendar and kanban, about 30c. Dead if all four are wrong alike once, or none is right on either job.
- **Files:** new `src/job/four.ts`, `quarrel.ts`; `src/scout/run.ts`.

## My order
**3 first:** cheap to test, needs no better scout. **Then 1**, because 4 depends on it. **Then 4**, the most believable road to 75%, and only for jobs with a check.
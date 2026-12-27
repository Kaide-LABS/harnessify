# Ideas, round 1

**The arithmetic for B.** A 75% saving on a $0.50 job means $0.125. The fixed start alone is $0.146 (WHOLE_JOBS). With no searching or reading at all, start plus changes is $0.244, about 50% saved. So 75% needs a different shape of request (idea 6). The money figures rest on two small jobs.

**The three ideas everybody would have (banned):** a better retrieval model (embeddings, reranker); a cheaper model for the work; trimming or summarising context.

## A: find more

### 1. Two triage desks
*Hospitals: split the queue, so nobody waits at the back.*

**In a job:** hfy deals the usual 70,000 bytes, by whole files, alternately into two halves: ranks 1, 3, 5… and 2, 4, 6…. Two Haiku calls run at once, each with the question and one half. Plain code interleaves their picks, part by part.

**Attacks:** listed but not picked, 24 of 88 misses. Haiku took 95% of listed places among the first ten pieces, 58% further down (FIND_ORDER_PAID, an older run). That figure mixes rank and position; here every piece sits higher.

**Most it can win:** 24 of 206 places, 12 points on that run; about 8 of today's 29 misses, if split alike.

**Why it might fail:**
- A desk with no right answer picks something anyway, and precision drops below 63.
- The one kept-open Claude Code program answers in turn, so a second start costs time.
- The cause may be weak evidence, not position.

**Cheapest kill (paid, about $0.30):** send used questions with the file order reversed. If picking barely depends on position, drop it.

**Files:** `src/scout/find.ts`, `src/scout/talk.ts`.

### 2. The patient's chart
*Medicine and libraries: read the history; see what was borrowed before.*

**In a job:**
1. At indexing, plain code attaches each commit message's words to the functions that commit changed.
2. When Claude edits a function after a question, a local table notes "these words led here". A lookup table, not training.
3. Both become a sixth ranking view, so an everyday question can match a commit that used the same words.

**Attacks:** not on the list, 60 of 88 misses (FIND_ORDER_PAID); 46 of 125 were not ranked at all (OPEN_RETRIEVAL). Nothing new leaves the computer.

**Most it can win:** 68% of misses, about 20 of today's 29 points. My guess: 2 to 5. The nearest outside figure is +5 (RepoMem), but it also used summaries and linked issues (RESEARCH_scout).

**Why it might fail:**
- "fix bug" messages and huge commits add noise.
- ZIP downloads and shallow clones lack history.
- The edit table only helps repeat users.

**Cheapest kill (free):** add the commit view alone and replay stored question sets, same bytes, only commits older than each snapshot. Under +2 points of places in view: drop.

**Files:** `src/git.ts`, `src/index.ts`, `src/search.ts`, `src/scout/order.ts`.

### 3. The linker
*Compilers: after choosing code, resolve its symbols.*

**In a job:** Haiku picks as today. Plain code scans the picked lines for constants, settings and defaults defined elsewhere (`MAX_RETRIES`, `config.limit`). A name with exactly one definition gets that line attached. No model call; it never follows calls.

**Attacks:** "took the rule but not the line with the usual number" (FIND_ORDER_PAID). In a related test, linked pieces reached 20 of 87 missed places (GROK_BUILD).

**Most it can win:** that 23%, about 7 of 29 points; realistically 1 to 3. Definitions gained nothing when added *before* picking (OPEN_RETRIEVAL); after picking is untested.

**Why it might fail:** every unwanted line lowers precision.

**Cheapest kill (free):** replay stored picks with the lines attached. Drop it if precision falls over 2 points or places rise under 2.

**Files:** `src/scout/find.ts` (after `checked()`), `src/callers.ts`.

## B: cost per job done right

### 4. The andon cord
*Factory logistics: never let the line go cold while waiting.*

**In a job:** tests run through `hfy scout check`. After about 4 minutes it returns "still running, ask again", while the tests go on. Claude makes a tiny request, which refreshes the cache, and repeats until the verdict.

**Attacks:** the expired 5-minute cache: $0.38 of a $1.21 run, 31% (WHOLE_JOBS).

**Most it can win:** a heartbeat re-reading, say, 100,000 tokens costs $0.02, against $0.38 to rewrite: about 28% on that job. Nothing on short jobs or with a 1-hour cache.

**Why it might fail:**
- A person pausing to think is untouched.
- Claude may not call again in time.
- The heartbeat must reach the main conversation, not only the checker helper.

**Cheapest kill (free):** in stored session records, price gaps over 5 minutes caused by a running command. Under 5% of spend: drop.

**Files:** `src/scout/run.ts`, `src/scout/texts.ts`, `src/scout/hook.ts`.

### 5. The sterile tray
*Surgery and compilers: prepare one identical tray and reuse it.*

**In a job:** `hfy on warm` makes every session's start byte-identical: it drops the git snapshot (`includeGitInstructions: false`), fixes the tool list and, on API keys, asks for the 1-hour cache. The next job within the hour reads the start at $0.20 per million instead of writing it at $5 to $8 (RESEARCH_savings).

**Attacks:** fixed start, 15.1 of 39.7 cents.

**Most it can win:** if it is all cold write today, about 14.5 cents, 37%. But plain Claude Code warmed the same way gains too. Against that baseline our saving is about 30%, not the 50% it looks like against a cold one.

**Why it might fail:**
- Jobs over an hour apart.
- The start may already be partly warm.
- An unused 1-hour write costs extra.
- Without the snapshot Claude may run `git status`.

**Cheapest kill (paid, about $0.15):** two tiny jobs with a commit between; read `cache_creation`. If the second already reads most of the start, there is nothing to win.

**Files:** `src/setup/features.ts`, `src/scout/install.ts`.

### 6. Mad: the job is one request
*Compilers: do everything ahead of time, then run once.*

**In a job:**
1. The user types `hfy job run`.
2. Plain code and Haiku gather the places, callers, tests and project notes.
3. One `claude -p` call on **Opus 5.6**, tiny system prompt, no tools, answers or returns a patch.
4. Plain code applies the patch in a copy and runs the tests. Green: done. Red, or "I need to see X": an ordinary session starts, with the failure.

**Attacks:** nearly everything: fixed start, repeated reads, round trips.

**Most it can win:** if the shot costs C, succeeds with probability p and falls back to a $0.50 job, the saving is p − C/0.50. At C = $0.08 (8k tokens in, 2k out, list price), 75% needs p ≥ 0.91, 50% needs p ≥ 0.66. At C = $0.14, 75% is impossible. Questions fare best: lease cost $0.52 and might cost $0.06, **88% less**, if right.

**Why it might fail:**
- One missing piece sinks the shot, and we find only 71%.
- No test catches a confident wrong answer to a question. That is a worse result sold as a saving, so questions need paired checking first.
- Weak tests pass bad patches.
- It is a command beside Claude Code, not the normal chat.

**Cheapest kill (free):** for 30 past commits in the test projects, ask `hfy find` with the message, budget 8,000. If under 70% show *every* changed place, p will hardly reach 0.66: drop it for changes. Then (paid, about $0.60) run the four whole-job tasks once each.

**Files:** `src/job/main.ts`, `src/job/core.ts`, `src/job/claude.ts`, `src/pack.ts`.

## Order to try
Free kills of 2, 3, 4 and 6 first. Only 6 has an arithmetic path to 75%. I ran none of these checks.

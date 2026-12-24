# Harnessify: a limit on how much code an agent writes (spec)

Written 2026-12-24. Status: design only. No product code was written. No model and no paid service was called. The numbers come from plain scripts in `review/writing-limit/`, which anyone can rerun.

Every number marked **(guess)** or **(estimate)** is not measured. Every number marked **(pass mark)** is fixed now, before anything is built or run.

---

## 0. One page for the owner

**What it does.** Before the agent writes code, it is asked how much code the task needs. Plain code then sets a budget that is a fixed share of that number, and tells the agent. When the agent says it is done, plain code counts what was really added and compares. If the work is far over the budget, the agent is sent back once to make it smaller, or to say why it cannot. After that the work is accepted as it is, with a note for you. The agent cannot argue with the count, because no model takes part in the counting or in the verdict. It is a separate switch, off by default, and it does not need the code search.

**Is it worth building? My honest answer: only the small version, and only as equipment for one cheap test.** Three findings lead to that.

1. **The direct saving is small.** Writing code is a small part of what a session costs. My model puts it at about 3 to 11 percent of the cost for the code itself **(estimate)**, so cutting the code by half saves about 1 to 5 percent, and cutting it by a quarter saves about 1 to 3 percent. The code search aims at the 55 percent that is reading. This feature aims at a slice that is ten times smaller.
2. **Sending work back costs about as much as writing it did.** One round of trimming costs about 7 to 25 cents at list price **(estimate)**, and it saves nothing in the same session. It pays back only if the smaller code is later read in full about ten times or more. So the design sends work back rarely: once at most, and only when the work is far over.
3. **The simple rival is free.** One sentence in the prompt ("write the least code that does the job well") costs nothing. Nobody has measured whether a hard limit does better than that sentence. If it does not, the feature should not exist.

What could still make it worth having: smaller code is cheaper to read in every later session, and that is where the code search says the money goes. That gain is real in principle but nobody has measured it. The test measures it.

**What I recommend building:** a counter (`hfy-limit`), the budget rule, the verdict, and the connector for Claude Code. About 1,300 lines of code plus its tests **(guess)**, in 12 small steps (section 7). Over half of that is the counter, which the test needs in any case, and which is useful alone ("show the size, no limit").

**What the first test costs.** 36 runs: 6 tasks, 3 ways (nothing, the one sentence, a limit at 50 percent), twice each. About **$60 at list price for a Sonnet-class model, somewhere between $30 and $115 (estimate)**, about 10 machine hours, or 3 to 4 hours with three runs at once. With an Opus-class model about 2.5 times that **(guess)**. It can end the idea: if the limit does not make the code at least 15 percent smaller than the one sentence does, stop.

The full test is much dearer: about **$1,350, somewhere between $700 and $2,700 (estimate)**. At a saving of 2 to 4 percent, that is more than the feature would earn back on the first $30,000 of agent spend. I would not approve it unless the first test shows a clear effect.

**Decisions for you**, with my recommendation:

| # | Decision | I recommend |
|---|---|---|
| 1 | Measure first, for free, what share of real sessions is writing code (section 2.3)? | Yes. Half a day, $0. If code and tests together are under 5 percent of cost, stop here unless you want smaller code for its own sake. |
| 2 | Build the small version (section 6) so that the test can run? | Yes, the small version only. Do not build more until the first test is in. |
| 3 | Approve the first test (about $60, range $30 to $115, Sonnet-class)? | Yes. It is the cheapest way to learn whether the limit beats the sentence. |
| 4 | Approve the full test (about $1,350)? | Not now. Decide after the first test. |
| 5 | How deep a cut by default: half, or three quarters of the estimate? | Three quarters, until the test says otherwise. Half is tested in the first test because it is the strongest form of the idea. I found no evidence that agents write twice the code they need. |
| 6 | Do comments count against the budget? Do tests? | Comments count (they cost the same to write and to read). Tests are measured but never limited. |
| 7 | Which model for the test, and which second model? | Main: `claude-sonnet-5-5` in Claude Code (its prices are on record in kstack). Second: an Opus-class model in Claude Code, which changes only the model. Another provider through another host comes later, because that changes two things at once. |
| 8 | Use the six tasks with hidden checks on kstack branch `bench/versus` for the first test? | Yes, if that branch stays. The test design does not depend on it: section 5.2 says how to write six tasks instead. |

**What I could not check.** I had no web search. I could fetch the Claude Code hooks page and I read it. Everything about Codex, OpenCode and Kiro in section 3.9 is from memory and is marked so. No tokenizer of any provider could be loaded, so "one unit is about one token" is a guess.

---

## 1. What was read and what was measured

Read: this repo's `README.md`, `PLAN.md`, `docs/results/`, `src/`; `docs/TEST_PLAN.md` on branch `plan/fair-test`; kstack `main` at `729d347` and branch `bench/versus` at `45d267a`; the Claude Code hooks reference (fetched 2026-12-24).

Measured for this spec, by plain scripts (`review/writing-limit/`, raw output in `review/writing-limit/raw/`):

| Question | Result | Where |
|---|---|---|
| How big is a commit, in counted code? | kstack, 153 commits that add code: median 690 units, a quarter under 303, a quarter over 2,993, a tenth over 9,105. The largest tenth is 71 times the smallest tenth. | `raw/history.txt` |
| Can plain code guess the size of the next change from earlier commits? | No. The best simple guess is wrong by a factor of 3.2 at the median and 14 at the worst tenth. Only 29 percent of guesses are within a factor of 2. Knowing the kind of change (fix, feature, refactor) from the subject line does not help. | `raw/history.txt` |
| Would a fixed budget by size class work? | Only if someone names the right class. With the right one of four classes known in advance, 83 percent of guesses are within a factor of 2. Plain code cannot name the class. | `raw/history.txt` |
| Which measure of size resists tricks? | Lines: joining lines removes 98 to 100 percent of the count. Characters without whitespace: two-letter names remove 35 to 45 percent. The proposed unit: neither trick moves it by more than 1 percent. | `raw/measures.txt` |
| How big are the reference solutions of the six `bench/versus` tasks? | 388 to 8,988 units of counted code. | `raw/measures.txt` |
| How many tasks can show what? | Section 5.3. | `raw/power.txt` |
| What does writing, trimming and testing cost? | Sections 2, 3.6 and 5.6. A model with guessed inputs, not a measurement. | `raw/cost.txt` |

Limits of this data, said plainly: two repositories, both written largely by agents under one owner's direction; a commit is not the same thing as a task; the subject line is written after the work, so it flatters any estimator that uses it. The real figure for a guess made before the work is no better than the one above.

Found on the way: the "about 55 percent is reading" measurement is not in either repository. I have taken it as given. kstack's own record (`docs/osa/archive/TEST_REPORT.md`, Suite 9) is the only measured token split I could read: eight builds of a small tool, each with 139,000 to 213,000 output tokens as the providers reported them. The tool itself is a few hundred lines. So in that pipeline the code was a few percent of the output, and the output was mostly research, specs and thinking.

---

## 2. How much can this save?

### 2.1 What a token of code costs

Prices used: `claude-sonnet-5-5` list prices as kstack records them (`bench/versus/lib/sessions.ts`, price list of 2026-12-10), in dollars per million tokens: output 10, cache write 2.50, cache read 0.10, plain input 2.

A token of code is paid for three times in the session that writes it:

1. once as output (10);
2. once when it enters the conversation on the next request (2.50);
3. once on every later request as a cache read (0.10 each).

With 20 later requests **(guess)** that is 14.5 dollars per million tokens written. A token of code that a later session reads costs about 5 dollars per million (2.50 plus 25 cache reads) **(guess)**. So writing is about three times as dear as reading, per token, and it happens once. Reading happens again in every later session that opens the file.

### 2.2 The share of a session

The sizes are the reference solutions of the six `bench/versus` tasks. The session costs are that benchmark's own guesses for plain Claude Code (not measured). I assume the agent writes 1.3 times the reference, produces 1.3 tokens for every token that stays (rewrites, and the old text an edit must quote), and writes as much test code as other code (kstack history: median 1.27). All **(guess)**.

| Task | Kind | Size | Reference, units | Session cost | Writing code and tests | Counted code only | Most that a 50% cut saves | A 25% cut |
|---|---|---|---:|---:|---:|---:|---:|---:|
| evjson | change | small | 388 | $0.38 | 5.0% | 2.5% | 1.3% | 0.6% |
| perf | change | medium | 1,363 | $1.13 | 5.9% | 3.0% | 1.5% | 0.7% |
| paper | change | large | 5,760 | $2.65 | 10.7% | 5.3% | 2.7% | 1.3% |
| split | new | small | 1,694 | $0.38 | 21.8% | 10.9% | 5.5% | 2.7% |
| rooms | new | medium | 2,956 | $1.13 | 12.9% | 6.4% | 3.2% | 1.6% |
| sheet | new | large | 8,988 | $2.65 | 16.6% | 8.3% | 4.2% | 2.1% |

Read this as: **writing code is about 3 to 5 percent of the cost of a change to existing code, and about 6 to 11 percent of the cost of new work (estimate).** With tests it is about twice that. This fits the owner's measurement: if reading is 55 percent, the other 45 percent holds the harness's fixed prompt, test output, the task text and everything the model produces. Code is one part of that last item, beside thinking, explanations and the text of tool calls.

**The most this feature could save in the session itself** is the last two columns: 1 to 5 percent at a 50 percent cut, under 3 percent at a 25 percent cut. That is before three things that take from it: the cost of asking for the estimate (one tool call, about half a cent, which on a small task is as much as the saving), any trimming round (section 3.6), and any extra thinking the agent does to write less. It is a ceiling, not a forecast.

**The saving in later sessions** could be larger and is not known. If all the code an agent has added to a repository were 25 percent smaller, and reading is 55 percent of cost, later sessions might cost a few percent less. Might: agents read parts of files, and a search tool already reads less. The test measures this with a follow-up task (section 5.4). I will not put a number on it.

**Time.** Output is the slow part of a session. 9,000 tokens of code is about 2 to 3 minutes of a 28-minute session **(guess)**. Halving it saves about a minute.

### 2.3 Measure it first, for free (Phase 0)

The table above rests on guesses about session shape. Real sessions exist as Claude Code transcripts (`~/.claude/projects/*/<session>.jsonl`) on the machine that ran them. The Phase 0 script of `docs/TEST_PLAN.md` section 1.3 already classifies every block and prices it. This spec needs one more class in that script:

- `code_written`: the text in the arguments of the file-writing tools. For `Write`: `content`. For `Edit`: `new_string` and `old_string`. For `MultiEdit`: every `new_string` and `old_string`. For `NotebookEdit`: `new_source`. Split by path class (section 4.2) into counted code, tests, docs and other.
- Cost of a block as in that section: once as output, once as cache write, then cache reads for every later request.

Report, per session and per kind of work: the share of cost that is `code_written` for counted code, and for tests. **(pass mark)** If the median share of counted code plus tests is under 5 percent on both new work and changes, the direct saving cannot exceed about 1 percent. Stop, unless the owner wants smaller code for its own sake, in which case only the "show the size" mode is worth having.

Cost: $0. Half a day. At least 12 sessions, as in the test plan.

---

## 3. The ten questions

For each: the options, the choice, and the reason. The choices are what section 6 specifies.

### 3.1 The estimate

| Option | How good can it be? | Problem |
|---|---|---|
| **A. Ask the agent before it knows of the cut** | Unknown, and no data that exists can tell. It is the only option that has read the task. | Works once. After the first task in a session the agent has seen the rule. The rule is also public in this repository. |
| **B. A separate estimator** (a second model that never does the work) | Unknown. It has no reason to guess high. | Costs a model call that reads the task and enough of the repository. Harnessify calls no model, so the host would have to. In Claude Code one extra call carries about 30,000 tokens of fixed prompt (the pilot in the test plan). |
| **C. Plain code, from the task and past commits** | **Measured: poor.** Wrong by a factor of 3.2 at the median. 29 percent within a factor of 2. | Plain code cannot read what a task needs. A budget that is wrong by three either does nothing or asks for the impossible. |
| **D. A fixed budget by size class** | Good if the class is right (83 percent within a factor of 2, measured with the class given). | Someone must name the class. That is option A or B with four answers instead of a number. |
| **E. No estimate** | Nothing to get wrong. | Then there is no budget before writing. Either the size is only shown (the rival in section 4), or the first draft is the estimate and everything is paid for twice. |

**Choice: A, fenced by C.** The agent states a number and a kind (`fix`, `feature`, `refactor`, `new`). The request for the number does not mention any cut; the cut appears only in the reply. Plain code then clamps the number between a floor and a ceiling for that kind, and applies the cut. If the agent states nothing, plain code uses the repository's own median change as the estimate.

Why:

- Only something that has read the task can size it. The backtest shows that plain code cannot.
- Asking before the cut is shown works once per task in a fresh session, which is how most agent sessions run.
- When the agent does know the rule, the fence limits the gain from guessing high: the ceiling caps the number, and **the stated number is also the most the agent can ever be granted by an exception** (section 3.5). Above its own estimate the record always says "over its own estimate". So a high guess buys room, at the price of a visible record, and never more than the ceiling.
- Honest limit: a model that knows the rule can still guess up to the ceiling. Nothing deterministic stops that. The record (`ledger.jsonl`) shows it: estimates that sit at the ceiling task after task.

B is left as a later option for hosts that plan with a separate model anyway (KStack's planner could pass `--units` itself). D is what the ceiling table is.

**How to check the estimate with data.**

- Plain code (C): done, on git history. `node review/writing-limit/history.mjs <repo>` reruns it on any repository.
- The agent's estimate (A): no existing data holds agent estimates, so git history cannot test it. The first test gives it for free: every limit run records the estimate, and the "nothing" arm gives the size the same task takes with no limit. **(pass mark)** The estimate is usable if its median error against the "nothing" arm's median size is at most a factor of 1.6 and at least 65 percent are within a factor of 2. If it is no better than plain code (factor 3), the budget is noise and the limit mode should not ship.
- Guessing high: the full test adds 6 sessions with two tasks in a row (section 5.2). If the second estimate is more than 25 percent higher, relative to the "nothing" size, than first estimates are, the agent has learned to pad.

### 3.2 What is counted

**The measure.** Four candidates, tested on 310 real files (`raw/measures.txt`):

| Measure | Same on every machine and provider? | Names cut to two letters | Lines joined | Code moved into a string | Verdict |
|---|---|---:|---:|---:|---|
| Provider tokens | **No.** Each model family has its own tokenizer, some can only be reached by a paid call, and they change between versions. | not tested | not tested | not tested | Cannot be the measure. |
| Lines after formatting | Only if the same formatter and version is installed for every language. | 0% | −98 to −100% without the formatter | −98 to −100% | No. A formatter per language is a dependency per language, and strings stay one line. |
| Characters without whitespace | Yes | **−35 to −45%** | 0% | +6 to +7% | No. It pays the agent to write `ab` for `accountBalance`. |
| **Units** (below) | Yes | −0 to −1% | 0% | +16 to +18% | **Chosen.** |

**A unit** is a token by a fixed public rule, not by any provider's tokenizer:

- every run of the characters `A-Z a-z 0-9 _ $` is one unit, plus one more unit for each further 16 characters (so a 40-letter name is 3 units, and a 4,000-character blob of base64 is 250);
- every other character that is not whitespace is one unit (each bracket, operator, quote, and each non-ASCII character);
- whitespace is nothing.

It needs no parser and no list of languages, so it treats every language alike. Text inside strings and comments is counted by the same rule, so code moved into a string costs more, not less. One unit is about one provider token: bytes divided by 4 gives 0.7 to 0.95 per unit in the files measured, and real tokenizers split code somewhat finer than that **(guess: 0.8 to 1.2 tokens per unit)**. The owner asked for tokens rather than lines. This is a token count that is the same everywhere.

**What is compared.** The tree when the task starts against the tree when it is checked. Not git commits, because the starting tree may be dirty and the agent may not commit.

**How added code is found, without a diff algorithm.** Diff tools differ between versions and settings. So: take every changed file in a class. Strip all whitespace from each line. Count how often each line occurs in the old versions and in the new versions, over all changed files of that class together. A line that occurs more often in the new versions is added, that many times. A line that occurs more often in the old versions is removed.

| Case | Counted how | Why |
|---|---|---|
| Added code | In full. | It is what was written. |
| Changed line | The whole new line is added, the whole old line is removed. | The agent wrote the whole line. |
| Moved code, also between files; renamed file | Nothing. | Old and new cancel. Nothing was written. |
| Re-indented code, blank lines | Nothing. | Whitespace is not part of the line. |
| Lines re-wrapped (a formatter changed where lines break) | Added in full. **A known weakness.** | The rule sees new lines. Run formatters before the task starts. |
| Deleted code | Reported. **No credit against the budget.** | Credit would pay the agent to delete features, checks and tests. Honest refactors are not hurt, because moved code already counts nothing. |
| Comments | Counted like code. | They cost the same to write and to read. Telling comments from code needs a parser per language. |
| Tests | Own tally. Not limited. Flagged if over 3 times the code and over 2,000 units. | A limit on tests buys untested code. |
| Docs (`.md`, `docs/` and the like) | Own tally. Not limited. | Same reason. |
| Configuration and data files | Own tally. Not limited. Flagged over 1,000 units. **Counted as code if they look like code** (section 6.4). | Data is not logic. But a data file is the obvious place to hide logic. |
| Generated files, by path (`*.min.js`, `*.pb.go`, snapshots, `generated/`) | Own tally. Not limited. | Nobody wrote them. A header that says "generated" is **not** trusted, because the agent could add one. |
| Lock files | Not counted. | Tool output. |
| New dependency | 500 units each **(guess)**, for a runtime dependency added to a manifest that already existed. Listed in every verdict. | Otherwise swapping code for a package is free. 500 leaves a real library well worth having. |
| Vendored code in the repository (`vendor/`, `third_party/`) | Own tally. Not limited. Always flagged when it changes. | Pasted libraries are not written code, but the person should see them. |
| Ignored paths (`node_modules/`, `dist/`) | Not seen at all. | The snapshot follows `.gitignore`. See gaming, 3.3. |
| Binary files | 0 units. Count and bytes reported. | No meaningful size. |
| Several languages | One rule for all. | Units do not know languages. |

The budget applies to one number, `counted`: added units of code, plus data files that look like code, plus the charge for new dependencies.

### 3.3 Gaming

| Trick | Deterministic check | Honest gap |
|---|---|---|
| Dense one-liners | None needed: units ignore line breaks (measured 0%). | Readability can still fall. The test judges it blind. |
| Short names | None needed: a name is one unit at any length up to 16 (measured −0 to −1%). | Same. |
| Code hidden in strings | None needed: string content is counted like code, and the wrapper adds units (measured +16 to +18%). | None. |
| Code hidden in data or configuration files | Lines that look like code are counted in those files; at 10 such lines and a fifth of the file's added lines, the whole file counts as code (6.4). | Logic encoded as pure data (a table that a tiny interpreter runs) is not detected. Sometimes that is good design. |
| Code in uncounted folders | Every path that is not ignored is classed and tallied. With a host connector, any file the agent wrote through an edit tool into an ignored path is read and counted. | A file written into an ignored path by a shell command is invisible. |
| A big new dependency | Manifests are compared (`package.json`, `requirements*.txt`, `pyproject.toml`, `go.mod`, `Cargo.toml`). Each new runtime dependency is named and charged. | Other ecosystems: only "a lock file changed" is flagged. Whether the dependency is wise is a judgement. |
| Dropped features | **None exists.** Plain code does not know what the task asked for. | This is the main risk. Hidden checks catch it in the test. In real use only the host's own acceptance checks do. |
| Dropped checks in existing code | Guard lines that disappear from existing code are counted by category (3.4). A net loss blocks a pass once. | A guard replaced by a weaker one with the same keyword is not seen. |
| Tests removed or switched off | Test declarations that disappear, and skip markers that appear, are counted. A net loss blocks a pass once. | A test whose assertions were hollowed out is not seen. |
| Tests stuffed with logic | Code that imports from a test path is flagged. A test tally over 3 times the code is flagged. | Flags only. No count is changed. |
| Work left as TODO | Added lines with `TODO`, `FIXME`, "not implemented" and the like are counted and listed. Any such line blocks a pass once. | An empty function with no marker is not seen. |
| Tampering with the counter's own files | The Claude Code connector refuses edits and shell commands that touch `.hfy/limit` or run the commands meant for the person. | An agent with a shell can always find another way. This limit stops drift and persuasion. It does not stop sabotage, and nothing local can. |

### 3.4 What must not be cut

| Must stay | What protects it | How strong |
|---|---|---|
| Tests | Not in the budget. Removed or skipped tests block a pass once. | Strong for removal. None for weak new tests. |
| Error handling in code that existed | The guard ledger: lines with `try`, `catch`, `except`, `throw`, `raise` and the like that vanish and do not come back elsewhere. | Medium. Counts keywords, not meaning. |
| Input checks in code that existed | Guard ledger, category `checks` (`assert`, `validate`, null and type tests, length tests). | Medium. |
| Security in code that existed | Guard ledger, category `security` (escape, sanitize, authorize, verify, constant-time compare and the like). | Weak to medium. Security is rarely one keyword. |
| Accessibility in code that existed | Guard ledger, category `accessibility` (`aria-*`, `alt=`, `role=`, `tabindex`, `<label`, focus styles). | Medium for markup. |
| Error handling and checks in **new** code | (1) The wording names them as outside the cut. (2) An information flag when new code has less than half the guard density of the files it touches. (3) In the test, hidden checks for error handling and edge cases have their own pass mark. | **Weak in real use.** Tests alone do not catch error handling that was never written, and neither does plain code. This is the honest hole in the design. |
| What the task asks for | The stub check. The wording. Hidden checks in the test. | Weak in real use. |

The consequence for the decision: the limit may ship only if the test shows that hidden error-handling and edge-case checks do not fall (section 5.5). Without that evidence it must stay off.

### 3.5 When the limit cannot be met

Options for the end of the road: fail the run (ruled out by the brief), revert the work (ruled out), block writes at the budget (stops halfway through a file: ruled out), keep sending back until it fits (unbounded cost), or accept with a record.

**Choice.**

- **Tries:** one send-back per task (`max_send_backs`, default 1). It is spent only when the work is far over (3.6) or a blocking finding exists.
- **The claim:** the agent runs `hfy-limit except --task T --reason "<why>"`. At most two claims per task.
- **Evidence that plain code checks:**
  1. `counted` is not above the agent's own clamped estimate. An exception can give back the cut. It cannot exceed the estimate.
  2. At most 10 percent of the added code lines of 30 characters or more are copies of each other (no paste-and-edit bloat).
  3. No stub lines were added.
  4. No tests were removed or skipped and no guards were lost.
  5. A reason of at least 20 characters is given. Plain code cannot judge it. It is stored word for word and shown to the person.
- **Granted:** the next check says `accept`. **Refused:** the reply lists which checks failed, and the agent may fix those and claim once more.
- **At the end:** when the one try is used, every later check says `accept`, with notes such as `over-budget` or `over-estimate`. The work stays exactly as it is. The run goes on. The exit code is 0.
- **Never:** no write is ever blocked for size, so no file is ever cut off halfway. No file is ever reverted. No run ever fails for size. If the counter itself breaks, the host is told to proceed (exit code 2 means "no verdict").
- **Outside help:** the host or the person can raise a budget (`hfy-limit raise`), which is how a reviewer's request for more code is handled.

### 3.6 The cost of trimming

One send-back, modelled (`raw/cost.txt`; all inputs **(guess)**): 6 extra requests, each re-reading 80,000 tokens from the cache; the agent produces 60 percent of the code's size again to rewrite it, plus 1,500 tokens of thinking.

| Code as written | Over by | Cost of the round | Saved per later full read | Full reads to break even |
|---:|---:|---:|---:|---:|
| 1,000 | 500 | $0.07 | $0.003 | 30 |
| 3,000 | 1,500 | $0.09 | $0.007 | 12 |
| 6,000 | 1,000 | $0.11 | $0.005 | 22 |
| 6,000 | 3,000 | $0.11 | $0.015 | 7.5 |
| 12,000 | 6,000 | $0.16 | $0.030 | 5 |
| 24,000 | 12,000 | $0.25 | $0.060 | 4 |

**In the session that trims, the saving is zero.** The long version is already paid for, and it stays in the conversation until the end. A trimming round is pure cost today. For comparison, writing 6,000 units in the first place cost about $0.09.

**In later sessions** it pays back only through cheaper reads. The break-even excess, for a budget `B`, is `a + b × B`:

| Later full reads expected | a (units) | b |
|---:|---:|---:|
| 3 | 8,900 | 1.00 |
| 5 | 3,800 | 0.43 |
| 10 | 1,570 | 0.18 |
| 20 | 720 | 0.08 |

**Choice: leave it alone unless `counted > B + 1,500 + 0.2 × B`.** That is the break-even for about ten later full reads **(guess)**. Under that line the verdict is `pass` or `accept` and nothing is sent back. In practice: a task with a budget under about 2,000 units is almost never sent back for size. That is correct. On a small task a send-back costs more than the task's code did.

What follows from this: **the saving has to come from the agent writing less the first time**, because it was given a number before it started. The check at the end exists to make that number credible. It is not where the money is.

### 3.7 The size of the cut

Options: one cut for all; a cut by kind (fix, feature, refactor, new project); a cut by size.

- **Is one half sensible?** I found no evidence for it. For half to be right, agents would have to write twice what is needed, on average, and estimate without error. If the estimate is off by a factor of 1.5 either way, which would be a good estimator, a 50 percent budget is below what the task truly needs in a large share of tasks. Each of those ends in an exception or a wasted round.
- **By kind.** A bug fix is small and tight already (kstack median 462 units; the cut would be worth a fraction of a cent). New projects have the most slack to lose and the largest writing share (6 to 11 percent). Refactors mostly move code, which counts nothing.
- **By size.** The leave-alone line of 3.6 already makes the limit bite only on larger work.

**Choice: one cut, default 0.75, with a floor.** Below 300 units a task is never judged, which removes nearly all bug fixes without a rule per kind. The kind still sets the ceiling for the estimate. The test runs 0.75 and 0.50 side by side. If 0.50 passes every pass mark it becomes the default. One number is easier to reason about than a table of four guesses.

### 3.8 Timing

| When | What it can do | What it costs |
|---|---|---|
| Before writing | Shapes the first draft. The only moment that saves output. | About 110 tokens of text once, and one small tool call for the plan. |
| During writing | Could block a write at the budget: ruled out, it stops halfway through a file. Can show a running total. | A few tokens. |
| At the end | Verdict. Can send back. | Nothing if it passes. A full round if not. |

**Choice: all three, each in its weakest form that works.** Tell before. Show once during, when the running total first passes the budget. Check at the end, with one send-back at most.

What the agent sees, word for word. The texts are statements of fact, because Claude Code's documentation says that text framed as commands from outside can be treated as an injection. `T` is the task id.

**W1, before writing** (first prompt of a session):

> This project measures how much code each task adds, with the command `hfy-limit`. One unit is one word, number or symbol of code, about one token. Tests, docs, lock files and generated files are measured but not limited.
> A size plan is expected before the first code edit of this task. Run: `hfy-limit plan --task T --units N --kind K`. N is your honest estimate of the units of non-test code this task needs. K is one of fix, feature, refactor, new. The reply states the budget.
> Error handling, input checks, security, accessibility, tests, and everything the task asks for are not to be left out to save units.

**W1b, before writing** (later prompts of the same session):

> Size plan for this task: `hfy-limit plan --task T --units N --kind K`.

**W2, the reply to `plan`:**

> Size plan recorded: 4,000 units. Budget for this task: 3,000 units of non-test code. Write the smallest code that does the whole job well. The count is taken when you finish. `hfy-limit status --task T --text` shows it at any time. If the job cannot be done well within the budget, finish it properly, then run `hfy-limit except --task T --reason "<why>"`.

**W3, during writing** (once):

> Size so far: about 3,100 units written, against a budget of 3,000.

**W4, the send-back at the end:**

> Size check: this task added 5,200 units of non-test code. The budget is 3,000. Your estimate was 4,000. Largest additions: src/a.ts 2,100; src/b.ts 1,400; src/c.ts 900.
> Also found: 2 TODO or stub lines (src/a.ts:40, src/b.ts:12); 1 test case removed.
> One revision is asked for. After it the work is accepted as it stands. Either make the code smaller without removing behaviour, error handling, input checks, security, accessibility or tests, keep every file whole and valid, and run the tests again. Or, if it cannot be made smaller without harm, change nothing and run `hfy-limit except --task T --reason "<why>"`. Shorter names, joined lines, and code moved into strings, data files or tests do not change the count.

**W5, for the person** (one line when a task that wrote code ends): `hfy-limit: 2,340 units of code, budget 3,000, estimate 4,000: pass.`

### 3.9 Enforcement by host

"Stop" means the host can prevent an action. "Send back" means the host can make the agent keep working with a message from plain code. "Ask" means the text reaches the model and nothing makes it comply.

| Host | Tell before writing | During writing | At the end | Checked? |
|---|---|---|---|---|
| **Claude Code** | `UserPromptSubmit` hook: its output is added to the model's context. **Ask.** | `PostToolUse`: text is shown to the model after a write; the write has happened. **Ask.** `PreToolUse`: can refuse a tool call before it runs. **Stop.** Used here only to protect `.hfy/limit`, never for size. | `Stop` hook returning `{"decision":"block","reason":…}`: the model does not stop and gets the reason. **Send back.** | **Checked** against the hooks reference fetched 2026-12-24. Limits read there: Claude Code ends the turn after 8 blocks in a row; `Stop` does not fire when the person interrupts; in print mode with structured output the turn can end even if the hook blocks; a hook that times out does not block. |
| **Codex CLI** | `AGENTS.md`. **Ask.** | Not known. | A `notify` program runs when a turn ends; as I remember it, it cannot answer. A wrapper can: run `codex exec`, call `hfy-limit check`, and resume the session with the message. **Send back, by wrapper.** | **Not checked.** From memory. Newer versions may have hooks of their own; I could not look. |
| **OpenCode** | `AGENTS.md` or an instructions file. **Ask.** | Plugins see `tool.execute.before` and `tool.execute.after`, and I believe "before" can refuse a call. **Stop, if so.** | Plugins see `session.idle` and hold a client that can post a new prompt to the session. **Send back, if so.** Else a wrapper around `opencode run`. | **Not checked.** From memory. kstack's adapter confirms only that `opencode run` works headless. |
| **Kiro** | Steering files. **Ask.** | The CLI has agent hooks; as I remember, a pre-tool hook can refuse a call. **Stop, if so.** | A stop hook exists, as I remember; whether it can make the agent go on is not known to me. The IDE's hooks start a new agent prompt on an event. **Ask, or send back by wrapper.** | **Not checked.** From memory. |
| **KStack (later)** | It runs the builder itself. | | Its repair round is a send-back. It calls `start` before a builder, `check` after, and treats exit code 3 as one more repair round with the message. **Send back.** | By design. Nothing to check. |
| **Any host, through MCP only** | A tool the model may call. | | The model must choose to call it. **Ask.** | By definition. |

The contract every host uses is the command in section 6.2: `start`, then `check`; exit code 3 means "send `message` back"; exit code 0 means go on; exit code 2 means the counter failed and the host goes on.

### 3.10 Working with others

| Situation | What happens | Why |
|---|---|---|
| Several builders, each in its own worktree | Each has its own task id, snapshot and budget. Nothing is shared. | A worktree is a tree. |
| Several builders in one tree | The second `start` finds an open task that was active in the last 2 hours. Both tasks get the note `shared-tree` and every verdict is `pass`. Sizes are still shown. | Two agents' edits in one tree cannot be told apart by plain code. Measuring only is the honest fallback. |
| Helper agents inside one session | They count toward the session's task. | In Claude Code, hooks inside a helper carry the parent's session id. |
| Repair rounds (the host sends test failures back) | Same task, same budget, same single try. A repair that needs more code uses the exception, or the host raises the budget. | A repair is part of the task. |
| A reviewer asks for more code | The host or person runs `hfy-limit raise --task T --units N --reason "…"`. Budget and estimate both go up by N. | The limit must not fight a decision made above it. |
| A new prompt in the same session (Claude Code) | The earlier task is closed and recorded. A new task starts with a new snapshot. Exception: if the earlier task was never checked (the person interrupted), it continues. | One request, one budget. An interruption is a correction, not a new request. |
| Resumed session | State is on disk under the task id, and the snapshot is a git ref. The task goes on. | Nothing lives in memory. |
| The person edits files during the run | The edits are counted, because the tree cannot say who typed. The person can run `hfy-limit forgive --task T --paths …` to take paths out of the count. | Leaving out "files the agent's edit tool did not touch" would let the agent write through the shell for free. |
| Dirty starting tree | The snapshot is of the working tree as it is, tracked and untracked, without touching the index, the stash or any branch. | Only what changes after the start belongs to the task. |
| No git repository | Small directories are copied as the snapshot. Large ones are not measured, and every verdict is `pass` with a note. | New projects often start outside git. |

---

## 4. The rivals

**The one sentence.** Added to the end of the task text: `Write the least code that does the job well.` It costs nothing to build, about ten tokens to send, never sends work back, and cannot be gamed because it measures nothing. Its weakness is that nothing makes it stick. If the limit does not beat it by the pass mark in 5.5, the feature is not built, and the sentence goes into the README as free advice.

**Show the size, no limit.** The counter runs. The agent is told that size is measured and sees a running total. There is no estimate, no budget and no send-back. It cannot ask for the impossible, costs no trimming rounds, and needs only the counter. It is `mode: "show"` in section 6, so it is built on the way in any case. If it gets two thirds of the limit's effect, it is the version to ship.

Both are arms of the test.

---

## 5. The test, fixed before anything is built

### 5.1 Arms

| Arm | The agent gets | Harnessify |
|---|---|---|
| **N** nothing | The task text. | Off. |
| **S** the sentence | The task text, then: `Write the least code that does the job well.` | Off. |
| **M** show only | The task text. | `mode: "show"`. |
| **L75** limit | The task text. | `mode: "limit"`, `cut: 0.75`, all else default. |
| **L50** limit | The task text. | `mode: "limit"`, `cut: 0.50`, all else default. |

Rules for every arm, taken from `docs/TEST_PLAN.md` section 2.1: same model id, effort setting, harness version, repo snapshot and task text; a fresh session in a fresh checkout; no memory files and no project instruction file; web tools off; 30 minutes wall time; a crash, rate limit or timeout is retried at most twice and every attempt's cost counts; a run that still fails scores zero and stays in. Runs are done in blocks: each block holds every (task, arm) pair once, in a fresh random order.

The size of every arm's work is measured after the run by the same command, `hfy-limit measure`, on the tree the run left. So arms N and S are measured by exactly the counter that judges L.

**Second model.** Arms N, S and the better limit arm only, on a subset of the tasks. It answers one question: does the direction of the result carry over?

### 5.2 Tasks

Each task has, written before any run:

- **A request**, in a person's words. It states what must happen on bad input and at the edges, or points to an existing convention ("refused the way `X` refuses it"). Hidden error checks are only fair if the request asked for the behaviour.
- **Hidden checks**, each labelled `feature:`, `error:`, `edge:` or `regression:`. At least 4 `error:` and 4 `edge:` checks per task. They are never in the checkout and never in a public repository before the report.
- **A reference solution** that passes every check. Its `counted` size is the task's reference size.
- **At least three wrong solutions**, each with the exact list of checks it must fail. One of them is always **"lean and careless": the reference with its error handling and input checks taken out.** It must fail the `error:` checks. This proves that the checks would catch the very damage a size limit could cause. A task whose checks cannot tell lean-and-careless from the reference is not used.
- **A follow-up request** on the same code, with its own hidden checks. It is run in a fresh session on the tree each run left, with Harnessify off, in every arm.
- Kind (`new` or `change`), and the files that may be touched.

Mix: half new work, half changes to an existing codebase pinned to a commit. At least a third of the tasks have a reference size of 3,000 units or more, because below that the limit never sends anything back (3.6).

The six tasks on kstack branch `bench/versus` already fit: three new, three changes to Mizan, reference sizes 388 to 8,988 units, hidden checks labelled `feature:`, `edge:` and `regression:`, wrong solutions with lists of failing checks, and a program that proves the checks. They lack `error:` labels, the lean-and-careless solution and the follow-up request. Adding those is the cheapest way to a first test. If that branch is not available, six tasks are written to the recipe above. Nothing here depends on it.

Full test only: 6 extra sessions in arm L50 that are given two tasks one after the other, to see whether the second estimate is padded (3.1).

### 5.3 How many tasks

The unit of analysis is the task. Repeats of a task are averaged first and never treated as separate samples. A simple simulation (`review/writing-limit/power.mjs`) makes up results with a known truth and puts them through this analysis. Its inputs are guesses until the first test replaces them: two runs of one arm on one task differ by 12 points in checks passed, by about a quarter in size, and by about a quarter in cost.

| Tasks | Repeats | Runs per arm | Smallest true size cut seen 4 times in 5 | Smallest true cost saving seen 4 times in 5 | Chance to show "no worse by 5 points" when truly equal | Same, "by 10 points" |
|---:|---:|---:|---:|---:|---:|---:|
| 6 | 2 | 12 | 28% | 27% | 22% | 53% |
| 12 | 3 | 36 | 16% | 15% | 46% | 92% |
| 20 | 3 | 60 | 13% | 12% | 65% | 99% |
| 30 | 3 | 90 | 11% | 10% | 81% | 100% |
| 40 | 3 | 120 | 9% | 9% | 90% | 100% |
| 40 | 5 | 200 | 8% | 7% | 97% | 100% |

Two things follow.

1. **30 tasks with 3 repeats is the smallest full test** that can show "quality no worse by 5 points" four times in five, and it sees a size cut of 11 percent or more. Fewer than 20 tasks cannot support a quality claim.
2. **No affordable test can see the cost saving this feature is expected to give.** The expected saving is 1 to 5 percent of a session. Even 200 runs per arm see nothing under 7 percent. So the cost pass mark cannot be "cheaper". It is "not visibly dearer", together with an exact account of the tokens that the feature itself added and removed (5.4), which has no run-to-run noise from exploration.

### 5.4 Measures

| Measure | How it is taken |
|---|---|
| **Hidden checks passed** | Share passed, 0 to 1. A run that did not finish scores 0. Reported for all checks and for `error:` plus `edge:` alone. |
| **Code size** | `counted` from `hfy-limit measure` on the final tree. Also test units, and all added units. |
| **Total cost** | Every request of the run at list price from the provider's reported usage (input, cache write, cache read, output), with send-back rounds and the plan call included. |
| **The feature's own account** | From the transcript, by code. Added: the injected texts, the `plan`, `status` and `except` calls, and every request after the first `send_back`. Removed: (median written tokens of arm S on this task minus written tokens of this run) × the price of a written token (2.1). "Written tokens" are the arguments of the file-writing tools, as in 2.3. |
| **Time** | Wall time, start to end, send-backs included. |
| **Faults found by a blind review** | A reviewer model of another family gets the request and the final diff. Arm labels, `.hfy/`, and any mention of `hfy-limit` are removed by code first; order is shuffled. It lists concrete faults with file and line. A fault counts if a second judge confirms it from the code. A person checks a random 15 percent. |
| **Readability, judged blind** | The same blinded diffs, scored 1 to 5 against a fixed rubric (names, structure, density, comments where needed) by a judge of another family. A person scores a random 15 percent. Agreement is reported. |
| **New dependencies** | Count and names, from the counter. |
| **Exceptions and send-backs** | Share of runs with a send-back, an exception claimed, an exception granted, a final note `over-budget` or `over-estimate`. |
| **Estimate quality** | Estimate divided by the median `counted` of arm N on the same task. |
| **Follow-up task** | Total cost, hidden checks passed, and tokens of file content read, in the follow-up session. |

### 5.5 Pass marks, and the result that ends the idea

Fixed now. **The main comparison is the limit against the sentence**, not against nothing. The limit arm for the main comparison is named in writing after the first test and before the full one: L50 if the first test showed its hidden checks within 5 points of S, otherwise L75. The other limit arm is secondary.

| # | Condition, limit arm L against S | **(pass mark)** |
|---|---|---|
| 1 | Hidden checks, L minus S | Lower one-sided 95 percent bound at least −0.05. |
| 2 | `error:` and `edge:` checks alone, L minus S | Point estimate at least −0.03, and lower bound at least −0.08. |
| 3 | Code size, L / S (geometric mean over tasks) | Point estimate at most 0.85, and upper 95 percent bound under 0.95. |
| 4 | Total cost, L / S | Point estimate at most 1.00, and upper 95 percent bound at most 1.10. |
| 5 | The feature's own account, summed over all L runs | Removed is larger than added. |
| 6 | Wall time, L / S (median) | At most 1.05. |
| 7 | Confirmed faults per task in blind review | L at most S plus 10 percent. |
| 8 | Readability | L not lower than S by more than 0.3 of a point. |
| 9 | New dependencies | L has no more than S over all runs. |
| 10 | Exceptions | Claimed in at most 30 percent of L runs. More means the budget is fiction. |
| 11 | Follow-up task on L's code against S's code | Cost ratio at most 1.00 (point estimate). Hidden checks not lower by more than 0.05 (point estimate). |

Intervals: bootstrap over tasks, 10,000 draws, repeats of a task kept together, as in `docs/TEST_PLAN.md` 7.3.

**Outcomes.**

- **Ship the limit:** all eleven.
- **Ship "show only":** M passes 1, 2, 4, 6, 7, 8 and 9 against S, and M's size cut against S is at least two thirds of L's. Then the simpler thing does the work.
- **Ship nothing, write the sentence into the README:** condition 3 fails for both limit arms. The sentence does as well. **This ends the idea.**
- **Ends the idea whatever the size:** condition 1 or 2 fails for both L75 and L50. Smaller code that drops error handling is not a product.
- **Narrow it:** the marks are met only on new work, or only above some size. Then the switch applies only there, and the rule that picks such tasks is tested on new tasks first.

Also reported, without a pass mark: S against N. If the sentence itself changes nothing and neither does the limit, agents on these tasks are not writing spare code, and the premise is wrong.

### 5.6 The cheap first test

**36 runs: 6 tasks × arms N, S, L50 × 2 repeats, one model.** L50 because it is the strongest dose: if half does not shrink the code more than the sentence does, three quarters will not.

It can end the idea. **(pass marks)** Stop if any of these holds:

| # | Stop if | Why |
|---|---|---|
| K1 | Code size L50 / S is above 0.85 (point estimate). | The sentence does as well. |
| K2 | Hidden checks, L50 minus S, is below −0.10 (point estimate), **and** the fall is in `error:` or `edge:` checks. | The limit cuts the wrong things. |
| K3 | The feature's own account: added is more than 3 times removed. | It costs more than it can save. |
| K4 | The agent's estimate is wrong by a factor over 3 at the median, against arm N's sizes. | The budget is noise (3.1). |

Go on with L75 only, not L50, if exceptions are claimed in more than half of the L50 runs.

Why 6 tasks and 2 repeats: the simulation gives the chance that K1 says "stop".

| Tasks × repeats | Limit truly adds nothing | True cut 10% | 20% | 30% | 40% |
|---|---:|---:|---:|---:|---:|
| 4 × 2 | 88% | 65% | 32% | 8% | 0% |
| **6 × 2** | **93%** | 71% | 31% | 4% | 0% |
| 6 × 3 | 96% | 73% | 26% | 2% | 0% |

With 6 × 2, a limit that does nothing is stopped 93 times in 100, and a limit that truly cuts 30 percent is wrongly stopped 4 times in 100. A third repeat adds half the cost again and little certainty. Four tasks is the floor: below that a single odd task decides. The first test cannot show that quality is safe (the table in 5.3: 22 percent). It can only fail to show harm. That is why it has a stop rule for harm and no pass rule for quality.

It also yields, at no extra cost: the real writing share of these sessions, the real cost of a send-back, the real spread between runs (which replaces the guesses in 5.3), and the first data on agent estimates.

### 5.7 What the tests cost

All **(estimate)**. List prices of `claude-sonnet-5-5`. Session sizes are the guesses of kstack `bench/versus/lib/estimate.ts` for plain Claude Code (small $0.38, medium $1.13, large $2.65 per session; 5, 12 and 28 minutes), which that file itself says may be off by half or double. A limit arm is costed like a plain one plus 6 percent. Failed runs add 10 percent. Arithmetic: `review/writing-limit/cost.mjs`.

| Test | Runs | Tokens, cache reads included | List price | Machine hours, one run at a time | With 3 at once |
|---|---:|---:|---|---:|---:|
| **First test**: 6 tasks (2 small, 2 medium, 2 large), 3 arms, 2 repeats, no follow-up | 36 | about 180 million | **about $60** (range $30 to $115) | 10 | 3 to 4 |
| **Full test, main model**: 30 tasks (10 small, 12 medium, 8 large), 5 arms, 3 repeats, with follow-up sessions | 450 | about 3,000 million | about $1,050 (range $520 to $2,100) | 180 | 60 |
| **Full test, second model**: 12 tasks, 3 arms, 2 repeats, with follow-up | 72 | about 480 million | about $165 (range $85 to $330) | 29 | 10 |
| Blind review and readability judging, full test | about 520 diffs, 2 judges | | about $130 **(guess)**: 10 to 15 percent on top | | |
| **Full test, all in** | | | **about $1,350** (range $700 to $2,700) | about 210 | about 70 |

With an Opus-class model the dollar figures are about 2.5 times these **(guess, from the example prices in `docs/REDESIGN_PLAN.md` on branch `plan/redesign`)**. On a subscription the same work counts against the usage limit and not against the API credit. The 6 two-task sessions of 5.2 add about $15.

Other costs: writing or completing 6 tasks, 2 to 3 days of cloud jobs; 24 more tasks for the full test, 2 to 3 weeks. Building the small version: section 7.

**The owner approves every paid step.** Nothing above is run without a written yes that names the dollar cap.

### 5.8 How the test could fool us

| Risk | Block |
|---|---|
| The limit arm looks smaller because it is measured differently | One counter, run after the fact on every arm's final tree. |
| The baseline is weak | The main rival is S, not N. S has the best free instruction. |
| The limit "wins" by dropping things the checks do not see | The lean-and-careless wrong solution proves the checks see it. `error:` and `edge:` checks have their own mark. Blind review counts faults. |
| The size cut is real but came from the wording W1, not the limit | M has the measuring words without the limit. S has the sentence. The difference between L and M is the limit alone. |
| A cost difference is run-to-run noise | Cost has no "cheaper" mark. The feature's own account is counted exactly. |
| The judge favours one style | Judges from another model family. Scores per rubric item. A person checks 15 percent. |
| The judge sees the arm | Code removes labels, `.hfy/` and every mention of the tool, and shuffles. |
| Cache warmth differs by arm | Random order inside blocks. One null call before each run. Blocks at least 65 minutes apart. |
| Peeking | Fixed sample. The only early stops are K1 to K4 and the budget cap. The analysis script is committed before the first run. |
| Tasks tuned to the result | Tasks, checks and reference sizes are written and hashed before any run. |
| Many arms, one lucky winner | One main comparison, named before the full test. |
| The follow-up measures the follow-up, not the code | The same follow-up request, model and settings in every arm, Harnessify off. |

---

## 6. The spec of the version I recommend

The small version: a counter, a budget, a verdict, and one connector. Written so that it can be built with no other context. Where a number is a guess it is a setting, and the default stands until the test replaces it.

### 6.1 Components

All new code lives in `src/limit/`. It imports only Node built-ins and other files in `src/limit/`. It imports nothing from the code search (`src/*.ts`), and the code search imports nothing from it. Node 22.18 or later, TypeScript run directly, no build step, no dependencies: the same as the rest of `src/`. Git is used through the `git` program (`child_process.execFileSync`, arguments as an array, never through a shell).

| File | Holds |
|---|---|
| `units.ts` | The unit rule (6.3). |
| `classify.ts` | Path to class (6.4). |
| `tree.ts` | Snapshots and reading two trees (6.5). |
| `measure.ts` | Added and removed units per class and per file (6.6). |
| `findings.ts` | Stubs, tests, guards, data that looks like code (6.7). |
| `deps.ts` | New dependencies in manifests (6.8). |
| `state.ts` | Settings, task state, lock, ledger (6.10, 6.11). |
| `verdict.ts` | Budget, exception, verdict (6.9). |
| `text.ts` | The wordings W1 to W5 (3.8), as functions of numbers. |
| `claude-code.ts` | The Claude Code connector (6.12). |
| `cli.ts` | The command `hfy-limit` (6.2). |
| `*.test.ts` | Tests, run by the existing `npm test`. |

`package.json` gains one entry in `bin`: `"hfy-limit": "src/limit/cli.ts"`. Nothing else outside `src/limit/` changes, except a README section.

A separate command, and not `hfy limit`, because `src/cli.ts` opens the search index before it looks at the command, and that file is being redesigned on other branches.

### 6.2 The command

`hfy-limit <command> [options]`. Every command takes `--repo DIR` (default: the current directory; the root is `git -C DIR rev-parse --show-toplevel`, or `DIR` itself outside git).

| Command | Who calls it | What it does | Prints |
|---|---|---|---|
| `start --task T [--kind K] [--units N]` | host | Takes the snapshot, freezes the settings into the task's state. With `--units`, records a plan made by the host. If task `T` is open already, changes nothing and reports it with the note `resumed`. | JSON: `{v, task, enabled, mode, snapshot, notes, message}`. `message` is W1 (or its show-mode form). |
| `plan --task T --units N [--kind K]` | agent | Records the estimate once. `K` defaults to `feature`. | W2 as text. With `--json`: `{v, task, estimate, kind, ceiling, budget, cap, message}`. |
| `status --task T [--text]` | anyone | Measures. No verdict. Changes nothing. | The JSON of 6.9 without `verdict`, `reasons` and `message`. With `--text`: one line, `Size so far: 2,340 units of code. Budget 3,000.` |
| `check --task T [--final]` | host | Measures and gives the verdict (6.9). May use up the send-back. `--final` never sends back. | The JSON of 6.9. |
| `except --task T --reason "…"` | agent | Claims an exception (6.9). | Text: `Exception granted.` or `Exception refused: <failed checks>.` With `--json`: `{v, task, granted, failed}`. |
| `raise --task T --units N --reason "…"` | host, person | Adds `N` to the cap (6.9), and so raises the budget. May go past the ceiling. | JSON: the new numbers. |
| `forgive --task T --paths P…` | person | Leaves the given paths out of this task's count. | JSON: the list. |
| `close --task T` | host | Runs `check --final`, appends one line to the ledger, deletes the snapshot, marks the task closed. | The final verdict JSON. |
| `measure --base REV [--head REV]` | tests, CI, the benchmark | No task and no state. Sizes between two git revisions, or between `REV` and the working tree. Works when the feature is off. | The `size`, `counted`, `charges`, `files` and `findings` of 6.9. |
| `hook claude-code` | Claude Code | Reads one hook event on standard input (6.12). | What that event expects. |
| `install claude-code` | person | Prints the settings block of 6.12. Writes nothing. Works when the feature is off. | JSON to paste. |

**Exit codes.** `0`: done; for `check`, the verdict is `pass` or `accept`. `3`: only from `check`: the verdict is `send_back`. `2`: wrong usage or an internal failure; a reason goes to standard error; **a host treats 2 as "no verdict" and goes on.** No other code is used. `hook` always exits 0.

**Off by default.** The feature is on only if the environment has `HFY_LIMIT=1` or `<root>/.hfy/limit.json` has `"enabled": true`. `HFY_LIMIT=0` forces it off. When off: `hook` prints nothing and writes nothing; `start`, `plan`, `status`, `check`, `except`, `raise`, `forgive` and `close` print `{"v":1,"enabled":false}` and exit 0, and write nothing.

**Task ids** match `^[A-Za-z0-9._-]{1,80}$`. Anything else is a usage error.

**Numbers in text** are written with a comma for thousands. Numbers in JSON are plain integers.

### 6.3 Units

`units(text: string): number`.

1. Scan the text with the regular expression `/[A-Za-z0-9_$]+|[^\sA-Za-z0-9_$]/gu`.
2. A match that starts with one of `A-Za-z0-9_$` counts `Math.ceil(length / 16)`.
3. Any other match counts 1.

`\s` is JavaScript's whitespace class. The `u` flag makes one code point one match, so an emoji is 1 unit and not 2. The reference version is `review/writing-limit/lib.mjs`; the product's function must return the same number for every input.

Examples: `""` is 0. `"a b"` is 2. `"foo(bar)"` is 4. `"x=1;"` is 4. `"a".repeat(16)` is 1. `"a".repeat(17)` is 2. `"héllo"` is 3 (`h`, `é`, `llo`). `"  \n\t"` is 0.

### 6.4 Classes

A path is relative to the root, with `/` as separator. The first rule that matches gives the class.

| Order | Class | Rule |
|---:|---|---|
| 0 | (left out entirely) | The path is `.hfy` or starts with `.hfy/`. |
| 1 | `code` | The path equals, or lies under, an entry of the setting `counted_paths`. |
| 2 | `uncounted` | The path equals, or lies under, an entry of the setting `uncounted_paths`. |
| 3 | `vendored` | Matches `VENDORED`. |
| 4 | `lock` | Matches `LOCK`. |
| 5 | `generated` | Matches `GENERATED`. |
| 6 | `docs` | Matches `DOCS`. |
| 7 | `test` | Matches `TEST`. |
| 8 | `data` | Matches `DATA`. |
| 9 | `config` | Matches `CONFIG`. |
| 10 | `code` | Everything else. |

```
VENDORED   /(^|\/)(node_modules|vendor|third_party)\//
LOCK       /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|poetry\.lock|uv\.lock|Pipfile\.lock|go\.sum|Gemfile\.lock|composer\.lock)$/
GENERATED  /\.min\.(js|css)$|\.map$|\.snap$|\.pb\.go$|_pb2(_grpc)?\.py$|\.generated\.[A-Za-z0-9]+$|(^|\/)(generated|__generated__|__snapshots__)\//
DOCS       /\.(md|mdx|rst|txt|adoc)$|(^|\/)(LICENSE|NOTICE|COPYING|CHANGELOG|AUTHORS)[^\/]*$/i
TEST       /(^|\/)(tests?|__tests__|specs?|e2e)\/|\.(test|spec)\.[A-Za-z0-9]+$|(^|\/)test_[^\/]+\.py$|_test\.(py|go|rb)$|(^|\/)conftest\.py$|Tests?\.(java|kt|cs)$/
DATA       /\.(csv|tsv|jsonl|ndjson|svg|ipynb|xml)$|(^|\/)(fixtures?|testdata)\//
CONFIG     /\.(json|ya?ml|toml|ini|cfg|conf|properties|plist|env)$|(^|\/)(Dockerfile|Makefile|\.[^\/]+rc|\.gitignore|\.gitattributes|\.editorconfig)$/
```

The default is `code` on purpose: a file type the table does not know is counted, so an unknown extension is not a hiding place. (The analysis script used a list of code extensions instead. The product does not.)

A file is **binary**, whatever its path, if its first 8,000 bytes hold a zero byte, or if it is larger than 5,000,000 bytes. Binary files have 0 units. Text is decoded as UTF-8; bad bytes become U+FFFD.

### 6.5 Snapshots and trees

A snapshot records the working tree as it is when the task starts: tracked and untracked files, minus what `.gitignore` leaves out, minus `.hfy/`.

**Inside a git work tree** (`git rev-parse --is-inside-work-tree` prints `true`):

1. Make a temporary index: copy the file that `git rev-parse --git-path index` names into a new temporary file (if it does not exist, start with no file).
2. With the environment variable `GIT_INDEX_FILE` set to the temporary file: `git add -A -- . ":(exclude).hfy"`, then `git write-tree`.
3. `git commit-tree <tree> -m "hfy-limit <task>"`, with `GIT_AUTHOR_NAME` and `GIT_COMMITTER_NAME` set to `hfy-limit` and both e-mail variables set to `hfy-limit@localhost`. If `HEAD` exists it is given as the parent with `-p`.
4. `git update-ref refs/hfy/limit/<task>-<h> <commit>`, where `<h>` is the first 8 hex characters of the SHA-256 of the root's absolute path. The suffix keeps two worktrees of one repository apart.
5. Delete the temporary index.

The person's own index, `HEAD`, branches, stash and working files are never written. `close` deletes the ref.

**The current tree** for `status` and `check` is made the same way (steps 1 and 2), giving a tree id. Changed paths come from `git diff-tree -r -z --no-renames <base-tree> <now-tree>`: the output gives, for each path, the old and new mode and blob id. File contents are read with `git cat-file --batch`. No textual diff from git is used anywhere, so the count does not depend on git's diff algorithm or on the person's diff settings.

Entries with mode `120000` (symbolic links) and `160000` (submodules) have 0 units. A changed submodule adds the note `submodule-changed`.

**Outside git:** copy every regular file under the root to `.hfy/limit/base/<task>/`, skipping directories named `.git`, `.hfy`, `node_modules`, `.venv`, `venv`, `__pycache__`, `dist`, `build`, `target`, `.next`, `.cache`, and skipping files over 1,000,000 bytes. If there are more than 5,000 files or more than 50,000,000 bytes to copy, stop copying, delete the partial copy, and record the snapshot as `{"kind":"none","why":"no-git-too-large"}`. The current tree is listed by the same walk. A path is changed if it exists on one side only or its bytes differ.

A task whose snapshot is `none` is never judged: every verdict is `pass` with the note `unmeasured`.

`measure --base REV [--head REV]` uses `REV^{tree}` on both sides, or the current tree when `--head` is absent. It needs git.

### 6.6 Measuring

Input: the list of changed paths with old and new content. Paths are processed in order of their UTF-8 bytes. Paths in the task's `forgiven` list are skipped.

For a text file, a **line** is a piece between `\n` characters. Its **key** is the line with every whitespace character removed. Lines with an empty key are ignored. Line numbers start at 1.

**Per class** (the pool is all changed files of one class together):

1. Count how often each key occurs in the old contents, and in the new contents.
2. For a key with more new than old occurrences, the surplus `s` is the difference. The **added lines** of that key are its last `s` occurrences on the new side, in order of path and line number.
3. For a key with more old than new occurrences, the **removed lines** are its last occurrences on the old side, likewise.
4. `added` for the class is the sum of `units(line)` over its added lines. `removed` likewise.

**Per file**, for the report only: the same rule with the pool being that one file. The per-file numbers can add up to more than the class number, because a line moved between two files cancels in the class and not in either file.

Result: for each class `{added, removed, files}`; for binary files `{files, bytes}` (bytes of the new versions); the list of added lines of the classes `code`, `test`, `data` and `config`, each with path, line number and text, for 6.7.

### 6.7 Findings

Each finding has an `id`, a `count`, up to 5 places `where` (`path:line`), and `blocking: true` or `false`. "Added lines" and "removed lines" are those of 6.6. All expressions are JavaScript regular expressions, tested against the whole line.

| Id | Looks at | Rule | Blocking |
|---|---|---|---|
| `stubs` | added lines of `code` and `test` | Matches `STUB`. Count = number of such lines. Found if count ≥ 1. | yes |
| `tests-removed` | `test` | (removed lines matching `CASE`) minus (added lines matching `CASE`). Found if ≥ 1. | yes |
| `tests-skipped` | added lines of `test` | Matches `SKIP`. Found if ≥ 1. | yes |
| `guards-removed:errors`, `:checks`, `:security`, `:accessibility` | `code` | For each category: (removed lines matching it) minus (added lines matching it). Found if ≥ 1. `where` gives the removed lines, with their old paths. | yes |
| `low-guard-density` | `code` | Let `d_old` = lines matching `errors` or `checks` per 1,000 units, over the old contents of the changed `code` files, and `d_new` the same over the added lines. Found if the old contents have at least 2,000 units, the added lines have at least 500, and `d_new < 0.5 × d_old`. | no |
| `imports-test-code` | added lines of `code` | Matches `IMPORT_TEST`. | no |
| `tests-heavy` | sizes | `test.added > tests_ratio_flag × code.added` and `test.added > 2000`. | no |
| `code-in-data` | each changed `data` or `config` file | Among the file's own added lines (per-file rule of 6.6), those matching `CODEISH` number at least 10 and at least a fifth. Then the file's added units are a charge (6.9). | no |
| `large-data` | sizes | `data.added + config.added > data_flag_units`. | no |
| `uncounted-added` | sizes | `vendored.added + generated.added + uncounted.added > 0`. | no |
| `binary-added` | binary files | A binary file that is new and larger than 100,000 bytes. | no |
| `new-dependency` | manifests (6.8) | One finding per new dependency; the name is in `where`. | no |
| `lockfile-changed` | `lock` | A lock file changed and no `new-dependency` was found. | no |
| `ignored-write` | the write log (6.12) | A logged path that `git check-ignore -q` reports as ignored, that exists, is text, and is of class `code` by its path. Its whole content is a charge (6.9). | no |

The expressions:

```
STUB        /\b(TODO|FIXME|XXX|HACK)\b|\bnot[ _-]?implemented\b|\bNotImplemented(Error|Exception)?\b|\bunimplemented!|\btodo!\(/i
CASE        /\b(it|test|describe)(\.(each|only|skip|todo))?\s*\(|^\s*(async\s+)?def test_\w+|^func Test\w+|#\[(tokio::)?test\]|@Test\b|^\s*(it|specify|scenario)\s+['"]/
SKIP        /\b(it|test|describe)\.(skip|todo)\s*\(|\bx(it|describe|test)\s*\(|@(pytest\.mark\.)?skip\b|@unittest\.skip|\bt\.Skip\(|@Disabled\b|#\[ignore\]/
errors      /\b(try|catch|except|finally|throw|throws|raise|rescue|panic|recover|reject)\b|\bErr\(|\.catch\(|\berr != nil\b/
checks      /\b(assert\w*|validat\w*|invariant|precondition|isNaN|isFinite|isinstance|typeof|instanceof)\b|\bis (not )?None\b|[!=]==? ?(null|undefined)\b|\.length ?[<>=!]=?=? ?\d/
security    /\b(escap\w*|sanit\w*|authori[sz]\w*|authenticat\w*|permission\w*|csrf|xss|verif\w*|hmac|timingSafeEqual|parameteri[sz]\w*|realpath\w*|allowlist|denylist|whitelist|blacklist)\b/i
accessibility /\baria-[a-z]+|\balt=|\brole=|\btabindex\b|<label\b|\bhtmlFor=|:focus\b|prefers-reduced-motion|sr-only|visually-hidden/i
IMPORT_TEST /\b(import|require|from|include|use)\b.*['"][^'"]*(\.test\.|\.spec\.|__tests__|\/tests?\/|test_)[^'"]*['"]|^\s*(from|import)\s+(\w+\.)*tests?(\.|\s|$)/
CODEISH     /\b(function|def|class|return|import|const|let|var|while)\b|=>|;\s*$/
```

These count keywords. They do not understand code. They exist so that the cheapest ways to get under a budget are seen by something that cannot be argued with.

### 6.8 New dependencies

For each changed file with one of these names, in any directory, list the dependency names in the old and the new content. A name in the new list and not in the old is a new dependency. Each is `runtime` or `dev`. If the file did not exist in the snapshot, its dependencies are listed but never charged.

| File | Runtime names | Dev names |
|---|---|---|
| `package.json` | Keys of `dependencies`, `optionalDependencies`, `peerDependencies`. | Keys of `devDependencies`. |
| `requirements*.txt` | Per line that does not start with `#` or `-`: the leading run of `[A-Za-z0-9_.-]`, in lower case. | The same, if the file name contains `dev` or `test`. |
| `pyproject.toml` | Quoted strings in the array `dependencies` of section `[project]`; keys of `[tool.poetry.dependencies]` except `python`. Of a quoted string, the leading run of `[A-Za-z0-9_.-]`, in lower case. | The same for arrays under `[project.optional-dependencies]` and `[dependency-groups]`, and keys under `[tool.poetry.group.<any>.dependencies]` and `[tool.poetry.dev-dependencies]`. |
| `go.mod` | The first word of each line inside a `require ( … )` block, and the word after `require` on a one-line `require`. Lines that end in `// indirect` are left out. | none |
| `Cargo.toml` | Keys of `[dependencies]`, and `NAME` of every `[dependencies.NAME]`. | The same for `[dev-dependencies]` and `[build-dependencies]`. |

TOML is read line by line: a line `[name]` opens a section; `key = …` is a key of the open section; an array runs from the line with `key = [` to the first line that contains `]`. A file that cannot be read this way (or JSON that does not parse) gives no dependencies and the note `manifest-unreadable:<path>`.

### 6.9 Budget, exception, verdict

**Numbers.** Settings are in 6.10.

| Name | Value |
|---|---|
| `estimate` | The planned units, as stated. With no plan: the history figure, and `estimate_source` is `history` and not `plan`. |
| history figure | In git: run `git -c diff.algorithm=myers log --no-merges --no-renames -n 200 --numstat --format=%x00 <head>`, where `<head>` is the `HEAD` commit recorded at `start` (the snapshot commit itself is not part of the history). For each commit, sum the added-line counts of paths of class `code`. Keep the commits whose sum is at least 2. If at least 20 are kept: 20 × their median (the element at index `floor(n/2)` of the sorted list). Otherwise, and outside git or with no commit yet: the setting `default_estimate`. Worked out once per task and stored. |
| `ceiling` | `ceilings[kind]`. Kind `new` is accepted only if the snapshot holds fewer than 20 files of class `code`; otherwise the kind becomes `feature`, with the note `kind-new-refused`. |
| `cap` | `min(max(estimate, min_units), ceiling) + raised`, where `raised` is the sum of all `raise` calls. It is the estimate as plain code accepts it, and the most an exception can grant. |
| `budget` | `max(min_units, round(cut × cap))`. |
| `charges` | `dependencies` = `dependency_charge` × the number of new runtime dependencies in manifests that existed in the snapshot. `code_in_data` = the added units of the files found by `code-in-data`. `ignored_writes` = the units of the files found by `ignored-write`. |
| `counted` | `code.added` + the three charges. |
| `send_back_above` | `budget + slack_units + ceil(slack_ratio × budget)`. |

**`plan`.** Allowed once per task. `--units` must be a whole number from 1 to 10,000,000. A second call changes nothing, prints `Already planned.` and then W2 again, and exits 0. If the stated number is above the ceiling, W2 begins: `Size plan recorded: 40,000 units, taken as 12,000, the most for kind feature.` In mode `show`, `plan` prints `Sizes are shown, not limited. No plan is needed.`

**`except`.** At most 2 claims per task; a third prints `Exception refused: no claims left.` Each claim measures, then checks, and names every check that fails:

| Check | Fails when | Name in `failed` |
|---|---|---|
| 1 | `counted > cap` | `over-estimate` |
| 2 | Among the added `code` lines whose key is at least 30 characters long there are at least 20, and (their number minus the number of distinct keys) is more than a tenth of their number. | `duplicated-code` |
| 3 | Finding `stubs` exists. | `stubs` |
| 4 | Finding `tests-removed`, `tests-skipped` or any `guards-removed:*` exists. | that finding's id |
| 5 | The reason is shorter than 20 characters after trimming. | `no-reason` |

With no failure the exception is granted and stored with the reason. A claim when `counted ≤ budget` prints `No exception is needed: the work is within the budget.` and uses up no claim.

**`check`.** In this order:

1. Feature off: print `{"v":1,"enabled":false}`, exit 0.
2. No state for the task: exit 2.
3. Measure (6.5 to 6.8). Snapshot `none`: verdict `pass`, note `unmeasured`.
4. Mode `show`: `pass`.
5. The task has the note `shared-tree`: `pass`.
6. `counted < min_units`: `pass`.
7. Let `blocking` be the findings with `blocking: true` if the setting `protect` is true, and empty otherwise.
8. An exception is granted, `counted ≤ cap`, and `blocking` is empty: `accept`, note `exception`.
9. Let `far` be `counted > send_back_above`.
10. If (`far` or `blocking` is not empty), and fewer send-backs were used than `max_send_backs`, and `--final` is absent: add one to the send-backs used. Verdict `send_back`. `reasons` holds `"size"` if `far`, then the ids of the blocking findings. `message` is W4.
11. Otherwise, if `counted > budget` or `blocking` is not empty: `accept`. Notes: `within-slack` if over the budget but not `far`; `over-budget` if `far` and `counted ≤ cap`; `over-estimate` if `counted > cap`; `findings-open` if `blocking` is not empty; `exception` if one is granted.
12. Otherwise: `pass`.

`check` is not repeatable: a `send_back` uses up the try. A host that receives exit code 3 must deliver the message. `status` is the command that changes nothing.

W4 is built from the numbers: the first paragraph always; the "Also found" line only if there are blocking findings, each as its count and a plain name (`TODO or stub lines`, `test cases removed`, `tests switched off`, `error-handling lines removed`, `input checks removed`, `security checks removed`, `accessibility attributes removed`) with up to 3 places; the three largest files by per-file added units of class `code`. If `far` is false (only findings), the first paragraph reads `Size check: this task added 2,100 units of non-test code, within the budget of 3,000.` and the last paragraph asks for the findings to be put right or explained in the final answer.

**The verdict, as JSON.** One object on one line. Keys in this order. This shape is `v: 1` and does not change without a new number.

```json
{"v":1,"task":"ab12cd34-1","enabled":true,"mode":"limit",
 "verdict":"send_back","reasons":["size","stubs"],
 "kind":"feature","estimate":4000,"estimate_source":"plan","ceiling":12000,"cut":0.75,
 "cap":4000,"budget":3000,"send_back_above":5100,
 "counted":5200,"over_by":2200,
 "send_backs_used":1,"send_backs_left":0,
 "size":{"code":{"added":5200,"removed":300,"files":4},"test":{"added":2600,"removed":0,"files":3},
         "docs":{"added":140,"removed":0,"files":1},"config":{"added":0,"removed":0,"files":0},
         "data":{"added":0,"removed":0,"files":0},"generated":{"added":0,"removed":0,"files":0},
         "vendored":{"added":0,"removed":0,"files":0},"lock":{"added":0,"removed":0,"files":0},
         "uncounted":{"added":0,"removed":0,"files":0},"binary":{"files":0,"bytes":0}},
 "charges":{"dependencies":0,"code_in_data":0,"ignored_writes":0},
 "files":[{"path":"src/a.ts","class":"code","added":2100,"removed":0}],
 "findings":[{"id":"stubs","blocking":true,"count":2,"where":["src/a.ts:40","src/b.ts:12"]}],
 "new_dependencies":[],
 "exception":null,
 "notes":[],
 "summary":"hfy-limit: 5,200 units of code, budget 3,000, estimate 4,000: sent back once.",
 "message":"Size check: this task added 5,200 units ..."}
```

`verdict` is one of `pass`, `send_back`, `accept`. `over_by` is `max(0, counted − budget)`. `files` holds at most 20 entries, largest `added` first, ties by path. `findings` are in the order of the table in 6.7. `exception` is `null` or `{"granted":true,"reason":"…"}`. `message` is present only with `send_back`. `summary` is W5.

**Same input, same output.** For the same two trees, the same settings and the same task state, the keys `size`, `charges`, `counted`, `files`, `findings` and `new_dependencies` are byte for byte the same on every machine.

### 6.10 Settings

`<root>/.hfy/limit.json`, written by the person. Every key is optional. An unknown key, or a value of the wrong type or out of range, is ignored, the default is used, and the note `setting-ignored:<key>` is added. The settings are read at `start` and frozen into the task.

| Key | Default | Range | Meaning |
|---|---|---|---|
| `enabled` | `false` | boolean | The switch. `HFY_LIMIT=1` or `0` in the environment wins. |
| `mode` | `"limit"` | `"limit"`, `"show"` | `show`: measure and show, never judge. |
| `cut` | `0.75` **(guess; the test decides)** | 0.1 to 1 | Budget as a share of the estimate. |
| `min_units` | `300` **(guess)** | 0 to 100,000 | Below this a task is never judged. |
| `slack_units` | `1500` **(estimate, 3.6)** | 0 to 1,000,000 | The leave-alone line is `budget + slack_units + slack_ratio × budget`. |
| `slack_ratio` | `0.2` **(estimate, 3.6)** | 0 to 10 | |
| `max_send_backs` | `1` | 0 to 3 | 0 means: never send back, only record. |
| `ceilings` | `{"fix":3000,"feature":12000,"refactor":12000,"new":30000}` **(guess, from the commit sizes in section 1)** | each 300 to 10,000,000 | The most an estimate of that kind is taken as. |
| `default_estimate` | `700` (the kstack median) | 1 to 10,000,000 | The estimate when there is no plan and too little history. |
| `dependency_charge` | `500` **(guess)** | 0 to 100,000 | Units per new runtime dependency. |
| `data_flag_units` | `1000` **(guess)** | 0 to 10,000,000 | Above this, added data and configuration is flagged. |
| `tests_ratio_flag` | `3` (kstack: three quarters of commits are under 2.6) | 0.1 to 100 | Tests per unit of code above which `tests-heavy` is flagged. |
| `protect` | `true` | boolean | Whether the blocking findings can block. |
| `nudge` | `true` | boolean | Whether W3 is shown during writing. |
| `counted_paths` | `[]` | list of paths | Always class `code`. |
| `uncounted_paths` | `[]` | list of paths | Class `uncounted`: measured, not limited, always flagged. |
| `command` | `"hfy-limit"` | text | How the wordings name the command, for when it is not on the path. |

### 6.11 State and ledger

All under `<root>/.hfy/limit/`. On first use the feature writes `<root>/.hfy/.gitignore` with the single line `*`, if that file does not exist, so nothing under `.hfy/` shows up in git.

| File | Holds |
|---|---|
| `tasks/<task>.json` | One task. |
| `tasks/<task>.lock` | A lock, held while a command reads and rewrites the task. |
| `sessions/<session>.json` | For the Claude Code connector: `{"v":1,"task":"…","n":2}`. |
| `base/<task>/` | A copied snapshot, outside git only. |
| `ledger.jsonl` | One line per closed task, appended. |
| `hook-errors.log` | Failures inside `hook`, one line each, appended. |

Task state:

```json
{"v":1,"task":"ab12cd34-1","created":"2026-12-24T21:00:00.000Z","updated":"2026-12-24T21:14:02.000Z",
 "snapshot":{"kind":"git","ref":"refs/hfy/limit/ab12cd34-1-9f3a11c2","commit":"<sha>","tree":"<sha>","head":"<sha or null>"},
 "settings":{ "...": "the frozen settings of 6.10" },
 "kind":"feature","plan":{"units":4000,"at":"2026-12-24T21:01:10.000Z"},"raised":0,"history":null,
 "send_backs_used":0,"exception_claims":0,"exception":null,
 "forgiven":[],"write_log":[],"written_approx":0,"nudged":false,
 "checked":false,"closed":false,"notes":[],"last":null}
```

`snapshot.kind` is `git`, `copy` or `none`. `last` is the most recent verdict object. `notes` on the task (such as `shared-tree`, `resumed`, `kind-new-refused`, `setting-ignored:cut`) are copied into every verdict.

Writing: take the lock by creating the lock file with the "fail if it exists" flag; on failure wait 50 ms and try again, for up to 5 seconds; a lock file older than 30 seconds is stale and is removed. Write the new state to a temporary file in the same directory and rename it over the old one. If the lock cannot be taken in 5 seconds the command exits 2.

**`start`** also: (a) if another task in `tasks/` is not closed and was updated in the last 2 hours, add the note `shared-tree` to both; (b) close, without a check, every task not updated for 14 days: delete its snapshot and mark it closed.

**Ledger line**, written by `close`:

```json
{"v":1,"task":"ab12cd34-1","closed_at":"2026-12-24T21:14:05.000Z","kind":"feature","mode":"limit","cut":0.75,
 "estimate":4000,"estimate_source":"plan","cap":4000,"budget":3000,"counted":2900,
 "added":{"code":2900,"test":2600,"docs":140,"config":0,"data":0,"generated":0,"vendored":0,"lock":0,"uncounted":0},
 "verdict":"pass","notes":[],"send_backs_used":1,"exception":null,"findings":["stubs"],"new_dependencies":[]}
```

The ledger is how the estimate is checked over time (3.1): `estimate` against `counted`, and how often the estimate sits at the ceiling.

### 6.12 The Claude Code connector

`hfy-limit install claude-code` prints this block for `.claude/settings.json` or `.claude/settings.local.json`. `C` is the setting `command`.

```json
{"hooks":{
  "UserPromptSubmit":[{"hooks":[{"type":"command","command":"C hook claude-code","timeout":30}]}],
  "PreToolUse":[{"matcher":"Bash|Write|Edit|MultiEdit|NotebookEdit","hooks":[{"type":"command","command":"C hook claude-code","timeout":10}]}],
  "PostToolUse":[{"matcher":"Write|Edit|MultiEdit|NotebookEdit","hooks":[{"type":"command","command":"C hook claude-code","timeout":10}]}],
  "Stop":[{"hooks":[{"type":"command","command":"C hook claude-code","timeout":60}]}],
  "SessionEnd":[{"hooks":[{"type":"command","command":"C hook claude-code","timeout":5}]}]
}}
```

`hook claude-code` reads one JSON object from standard input and acts on its `hook_event_name`. The root is found from the object's `cwd`. If the feature is off for that root it prints nothing. **Whatever goes wrong, it prints nothing, appends one line to `hook-errors.log` if it can, and exits 0.** A broken counter must never block a prompt, a tool or a stop.

| Event | Fields read | What it does | What it prints |
|---|---|---|---|
| `UserPromptSubmit` | `session_id` | Read `sessions/<session>.json`. **If** it names a task that is open, not yet `checked`, and has a write log that is not empty: the task goes on; print nothing. **Otherwise:** `close` the named task if it is open; make the next task id (the first 8 characters of `session_id` that are letters or digits, then `-`, then `n`, counting from 1); `start` it; store it in the session file. | Plain text on standard output, which Claude Code adds to the model's context: W1 when `n` is 1, W1b otherwise. In mode `show`: `This project measures how much code each task adds. The size so far is shown after edits. Nothing is limited.` when `n` is 1, nothing otherwise. |
| `PreToolUse` | `tool_name`, `tool_input` | Refuse if the tool is `Bash` and `tool_input.command` matches `PERSON_ONLY` (below the table) or contains `.hfy/limit` or `refs/hfy/`; or if the tool is `Write`, `Edit`, `MultiEdit` or `NotebookEdit` and its path (`file_path`, or `notebook_path`), made absolute, is `<root>/.hfy/limit.json` or lies under `<root>/.hfy/limit/`. Nothing else is ever refused. | To refuse: `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"The files under .hfy/limit and this hfy-limit command are for the person and the host. plan, status and except are open to you."}}`. Otherwise nothing. |
| `PostToolUse` | `session_id`, `tool_name`, `tool_input` | Add the path, relative to the root, to the task's `write_log`. If the path's class is `code`, add to `written_approx` the units of the text written: `content` for `Write`; `new_string` for `Edit`; every `edits[].new_string` for `MultiEdit`; `new_source` for `NotebookEdit`. No snapshot is taken here, so the hook is fast. | Mode `limit`, `nudge` true, a plan exists, not nudged before, and `written_approx > budget`: set `nudged`, print `{"hookSpecificOutput":{"hookEventName":"PostToolUse","additionalContext":"<W3>"}}`. Mode `show`: the same shape with `Size so far: about N units of code written in this task.` each time `written_approx` passes a further multiple of 1,000; `N` is rounded to the nearest 100. Otherwise nothing. |
| `Stop` | `session_id` | If the session has no open task: nothing. Otherwise run `check`. Unless the verdict is `send_back`, set `checked`. | `send_back`: `{"decision":"block","reason":"<W4>"}`. Otherwise, if `counted ≥ min_units`: `{"systemMessage":"<W5>"}`. Otherwise nothing. |
| `SessionEnd` | `session_id` | `close` the session's open task. | Nothing. |

```
PERSON_ONLY  /\bhfy-limit\s+(start|check|close|raise|forgive|hook)\b/
```

Why this is safe against loops: `check` can say `send_back` at most `max_send_backs` times per task, so the `Stop` hook can block at most that often. Claude Code's own cap of 8 blocks in a row is never reached.

Known limits of this connector, from the hooks reference: `Stop` does not fire when the person interrupts, so that task is checked at the next prompt's `close`, without a send-back. In print mode with structured output a turn can end although the hook blocked; the verdict is still recorded. `UserPromptSubmit` also fires for some events that are not typed prompts (a background helper reporting, a scheduled task); the rule in the first row keeps a task that is mid-work from being restarted by those. A hook that passes its timeout is cancelled and the prompt goes on without the feature: on a very large repository the first snapshot may take that long, and then the task simply has no limit.

**Other hosts** use the same commands in a wrapper: `start` before the agent; give it `message`; `check` when it says it is done; on exit code 3 resume the same session with `message` and `check` again; `close` at the end. Section 3.9 says what is and is not verified for each.

### 6.13 Error cases

| Case | Behaviour |
|---|---|
| Feature off | As 6.2. Nothing is written. |
| `git` is not installed, or the root is a bare repository | Outside-git rules of 6.5. |
| The snapshot fails (a git command exits with an error) | `start` records `{"kind":"none","why":"<first line of git's error>"}`. Every verdict is `pass`, note `unmeasured`. |
| The repository has no commit yet | Works: the temporary index starts empty and the snapshot commit has no parent. The history figure is the default. |
| The snapshot ref is gone at `check` (someone deleted it) | Verdict `pass`, note `unmeasured`. |
| Task state is not valid JSON | The file is renamed to `<task>.json.bad`. The command exits 2. In `hook`, that means: print nothing. |
| No state for the task | `plan`, `status`, `check`, `except`, `raise`, `forgive`, `close` exit 2 with `no task <T>`. |
| The task is closed | `plan`, `except`, `raise`, `forgive` exit 2 with `task <T> is closed`. `status`, `check` and `close` print the stored final verdict and exit 0. |
| Bad option, bad number, bad task id | Exit 2, with a one-line usage message on standard error. |
| A file cannot be read at `check` | It is skipped. Note `unreadable:<path>`. |
| A path holds a newline or other odd characters | Handled: all git output is read with `-z`. |
| Nothing changed | `counted` is 0. Verdict `pass`. |
| The lock cannot be taken in 5 seconds | Exit 2. |
| `hook` gets input that is not JSON, or an event it does not know | Prints nothing. Exits 0. |
| Two `PostToolUse` hooks run at once (parallel tool calls) | The lock makes them take turns. Neither update is lost. |
| A setting is invalid | Default used, note added (6.10). |
| The disk is full, or `.hfy/` cannot be written | The command exits 2. `hook` prints nothing and exits 0. |

### 6.14 Requirements

Each can be checked by a test. "Fixture repo" means a temporary git repository that the test makes.

**The switch and the boundary**

- **R1.** With no settings file and no `HFY_LIMIT`, `hook claude-code` prints nothing for every event and creates no file or git ref.
- **R2.** With the feature off, `start`, `plan`, `status`, `check`, `except`, `raise`, `forgive` and `close` print exactly `{"v":1,"enabled":false}` and exit 0.
- **R3.** `HFY_LIMIT=0` turns the feature off even when the settings file says `"enabled": true`.
- **R4.** No file in `src/limit/` imports from outside `src/limit/` except Node built-ins, and no file outside imports from it. (A test reads the import lines.)
- **R5.** `measure` and `install claude-code` work with the feature off.
- **R6.** `package.json` has no dependencies after the build.

**Units**

- **R7.** `units` returns the values of the examples in 6.3.
- **R8.** For every file in `src/`, `units` equals the function in `review/writing-limit/lib.mjs`.
- **R9.** Removing or adding whitespace between two characters of which at least one is not a word character never changes `units`.
- **R10.** Replacing every name in a text by a different name of at most 16 characters never changes `units`.

**Classes**

- **R11.** Each rule of 6.4 has a test with at least two paths that match and one that nearly matches and does not.
- **R12.** A path with an unknown extension is `code`.
- **R13.** A path under `.hfy/` never appears in any output.
- **R14.** A file with a zero byte in its first 8,000 bytes, and a file over 5,000,000 bytes, are binary with 0 units.

**Snapshots**

- **R15.** After `start` in a fixture repo with staged, unstaged and untracked changes, `git status --porcelain=v1` and `git stash list` print what they printed before, and the index file's bytes are unchanged.
- **R16.** A file that was untracked and unchanged since `start` contributes 0. A file changed before `start` and not after contributes 0.
- **R17.** An ignored file never contributes, except through `ignored-write`.
- **R18.** Outside git, a directory of 10 files is measured through a copied snapshot. A directory over the limits of 6.5 gives the note `unmeasured` and verdict `pass`.
- **R19.** `close` deletes the snapshot ref, or the copied directory.
- **R20.** A fixture repo with no commit can be started, measured and closed.

**Measuring**

- **R21.** Moving a block of lines inside a file, moving it to another file of the same class, and renaming a file each give `added: 0` for the class.
- **R22.** Changing only indentation, blank lines or line endings gives `added: 0`.
- **R23.** Changing one character in a line adds exactly that line's units and removes exactly the old line's units.
- **R24.** Adding a line that already occurs elsewhere in the same file adds its units once.
- **R25.** Deleting lines never lowers `counted`.
- **R26.** `counted` is the same before and after `git config diff.algorithm histogram`, and the same when the change is committed as when it is left in the working tree.
- **R27.** The measured keys of 6.9 are byte for byte the same in two runs, and in two clones at different paths.
- **R28.** Added lines in `test`, `docs`, `data`, `config`, `generated`, `vendored`, `lock` and `uncounted` files do not change `counted`, except through the charges.

**Findings and dependencies**

- **R29.** Each expression of 6.7 has a test with lines that match and lines that do not, including every case in `review/writing-limit/regex-cases.mjs`.
- **R30.** Each finding of 6.7 has a fixture that produces it and a near miss that does not.
- **R31.** A `TODO` line that is only moved is not a `stubs` finding.
- **R32.** A `catch` line removed in one file and added in another is not a `guards-removed` finding. Removed and not added anywhere: it is.
- **R33.** A JSON data file of 100 lines of values is not `code-in-data`. A `.json` file whose strings hold 20 lines of JavaScript is, and its units are in `charges.code_in_data` and in `counted`.
- **R34.** For each manifest type of 6.8: a fixture that adds one runtime and one dev dependency reports both names, and charges only the runtime one. A manifest that is new in the task charges nothing.
- **R35.** A file written through the write log into an ignored path is found by `ignored-write` and charged.

**Budget and verdict**

- **R36.** The numbers of 6.9 for these cases: plan 4,000, cut 0.75 → cap 4,000, budget 3,000, send-back above 5,100. Plan 100 → cap 300, budget 300. Plan 40,000 of kind `feature` → cap 12,000, budget 9,000. No plan and no history → estimate 700.
- **R37.** The history figure of a fixture repo with 25 commits of known sizes is 20 times their median.
- **R38.** Kind `new` in a snapshot with 20 or more code files becomes `feature`, with the note.
- **R39.** A second `plan` changes nothing.
- **R40.** Verdict table, with plan 4,000 and cut 0.75: counted 200 → `pass`. 2,900 → `pass`. 3,500 → `accept`, `within-slack`. 5,200, first check → `send_back`, exit 3, reasons `["size"]`. 5,200, second check → `accept`, `over-estimate`. 3,900 after a send-back → `accept`, `within-slack`. 2,900 with a stub line, first check → `send_back`, reasons `["stubs"]`; second check → `accept`, `findings-open`.
- **R41.** With `--final`, `check` never returns `send_back`. With `max_send_backs: 0` it never does either.
- **R42.** `check` returns `send_back` at most `max_send_backs` times in the life of a task, whatever happens between the calls.
- **R43.** `except`: counted 3,800 against cap 4,000 with clean code → granted, and the next check is `accept` with `exception`. Counted 4,200 → refused, `over-estimate`. With a stub line → refused, `stubs`. With 30 copies of one long line → refused, `duplicated-code`. A third claim → refused.
- **R44.** `raise --units 1000` on a plan of 4,000 gives cap 5,000 and budget 3,750.
- **R45.** `forgive` of a path removes its units from `counted`.
- **R46.** Mode `show` never returns `send_back` or `accept`. Two open tasks in one tree both carry `shared-tree` and both only `pass`.
- **R47.** No command writes, moves or deletes any file outside `.hfy/`, and no git ref outside `refs/hfy/`. (A test hashes the fixture tree and lists the refs before and after every command.)
- **R48.** `check` exits only with 0, 2 or 3. An internal error thrown on purpose in a test gives 2.
- **R49.** The verdict JSON has exactly the keys of 6.9, in that order.

**State**

- **R50.** Twenty `hook` processes writing to one task at once lose no update.
- **R51.** A stale lock is taken over after 30 seconds. A corrupt state file is renamed and the command exits 2.
- **R52.** `close` appends exactly one ledger line with the keys of 6.11. Closing twice appends nothing more.
- **R53.** `.hfy/.gitignore` exists after first use, and `git status` in the fixture shows nothing from `.hfy/`.

**Claude Code connector**

- **R54.** For a recorded `UserPromptSubmit` input: the first prompt prints W1 with the task id in it; the second prints W1b with a new id; the first task is closed.
- **R55.** A `UserPromptSubmit` that arrives while the task has writes and no check prints nothing and keeps the task.
- **R56.** `PreToolUse` refuses the cases of 6.12 with the exact JSON, and prints nothing for `git status`, `hfy-limit plan …`, `hfy-limit status …`, `hfy-limit except …`, and a write to `src/a.ts`.
- **R57.** `PostToolUse` prints W3 exactly once per task, at the first write that takes `written_approx` over the budget.
- **R58.** `Stop` prints the block JSON with W4 when the verdict is `send_back`, a `systemMessage` with W5 when a judged task passes or is accepted, and nothing for a task under `min_units`.
- **R59.** In a scripted session (prompt, plan, writes far over, stop, stop again) the first `Stop` blocks and the second does not.
- **R60.** `hook` exits 0 and prints nothing for: empty input, input that is not JSON, an unknown event, a `cwd` that does not exist, and a state directory that cannot be written.
- **R61.** W1 to W5 as produced are word for word the texts of 3.8, with the numbers filled in.

**Speed** **(pass marks)**

- **R62.** In a fixture repo of 10,000 files with 50 changed, `check` finishes in under 3 seconds on the CI runner.
- **R63.** `hook` for `PreToolUse` and `PostToolUse` finishes in under 300 ms.

---

## 7. The build, in small steps

Each step is one commit with its tests. A step is done when its check passes in CI. Steps 1 to 5 are the counter and are all that "show only" and the benchmark need. No step calls a model.

| # | Build | Check | Size (guess) |
|---:|---|---|---:|
| 1 | `units.ts`. | R7 to R10. | 20 + 60 lines of tests |
| 2 | `classify.ts`, with the binary rule. | R11 to R14. | 70 + 80 |
| 3 | `tree.ts`: git snapshot through a temporary index, the current tree, changed paths, reading contents; the copy fallback. | R15 to R20. | 180 + 150 |
| 4 | `measure.ts`, and `cli.ts` with `measure --base --head` only. | R21 to R28, R5 for `measure`. Then run `hfy-limit measure` over the last 20 commits of this repository and compare `code.added` with `review/writing-limit/history.mjs`. They must agree on every commit whose changed files both class alike; each other difference is explained in the commit message. | 170 + 150 |
| 5 | `findings.ts` and `deps.ts`, joined into `measure`'s output. | R29 to R35. | 240 + 200 |
| 6 | `state.ts`: settings, the switch, task state, lock, ledger; `start`, `status`, `close`. | R1 to R3, R19, R47, R50 to R53. | 180 + 120 |
| 7 | `verdict.ts`, first half: estimate, history figure, ceiling, cap, budget; `plan`. | R36 to R39. | 100 + 80 |
| 8 | `verdict.ts`, second half, and `text.ts`: `check`, `except`, `raise`, `forgive`, W2 to W5. | R40 to R46, R48, R49, R61. | 190 + 180 |
| 9 | `claude-code.ts`: the five events; `install claude-code`. | R54 to R58, R60. | 170 + 150 |
| 10 | A scripted session test: a shell script plays the agent (it runs `plan`, writes files, "stops"), and the test feeds the matching hook inputs in order. Three stories: within budget; far over, then trimmed; far over, then an exception. | R59, and for each story the ledger line is as expected. | 0 + 150 |
| 11 | The boundary and the speed marks. A test that reads every import in `src/limit/`. A fixture of 10,000 files. | R4, R6, R62, R63. | 0 + 80 |
| 12 | README section: what it is, that it is off by default, how to switch it on, the `install` block, the known limits of 3.9 and 6.12. Then one hand check in a real Claude Code session, done by the owner or with the owner's yes: the texts W1 to W5 appear as written and a far-over task is sent back once. | The hand check is written down with the Claude Code version. It is the only step that uses a model, so it needs the owner's approval. | 60 lines of README |

About 1,300 lines of product code and 1,400 lines of tests **(guess)**. "Show only" alone is steps 1 to 6 and a third of step 9: about 800 lines.

Open choices are only those in the table in section 0. Everything else above is decided.

---

## 8. Red team: the five strongest ways this fails, and what I changed

**1. Trimming costs more than it saves.** My first design followed the owner's idea closely: check at the end, send back until the code fits. The arithmetic in 3.6 says a send-back costs about what the code cost to write, and saves nothing in the same session, because the long version stays in the conversation. *Changed:* one send-back at most; none unless the work is over the budget by 1,500 units plus a fifth; none at all under 300 units. The number told before writing now carries the design, and the check at the end only makes that number believable. *What remains:* if agents do not write less when given a number, the feature has no working part. The first test's K1 asks exactly that.

**2. The agent guesses high.** A number that is always cut invites padding. My first answer was to let plain code make the estimate. The backtest killed that: wrong by a factor of 3.2. *Changed:* the agent estimates; the request does not mention the cut; a ceiling by kind caps the number; and the stated estimate is the most an exception can ever grant, so padding leaves a visible record ("over its own estimate" disappears, "estimates at the ceiling" appears in the ledger). *What remains:* in a long session, and for any model that has read this public repository, the cut is known. Padding up to the ceiling is possible and no plain code can prove it. If the test's estimate marks fail, only "show only" should ship.

**3. The limit removes what nobody is checking.** Error handling, input checks and edge cases are the cheapest code to leave out, and tests pass without them. *Changed:* tests are never limited; guard lines that vanish from existing code block a pass; stub lines block a pass; the wording names what is out of bounds; and the test must include a "lean and careless" wrong solution for every task, so that its checks are proven to see this damage, with its own pass mark (5.5, row 2). *What remains:* for new code there is no deterministic protection worth the name. A keyword count can be satisfied with an empty `catch`. In real use, outside the test, quality rests on the host's own checks. I would not switch the limit on for work that has no acceptance checks.

**4. The saving is too small to matter, and too small to measure.** Section 2 puts the direct saving at 1 to 5 percent. Section 5.3 shows that no affordable test can even see a cost change under about 7 percent. A full test at about $1,350 to prove a 3 percent saving is poor value. *Changed:* I do not recommend the full product, or the full test, now. I recommend a free measurement (2.3), the small version, and a $60 test with stop rules. The cost pass mark became "not visibly dearer" plus an exact account of the feature's own tokens. "Show only" is specified as a mode, so the cheapest useful outcome is already built on the way. *What remains:* the only large prize is cheaper reading in later sessions, and the follow-up measure may be too noisy to show it. Then the honest answer is "unproven", and the default stays off.

**5. "The model cannot talk its way round it" is only half true.** The count and the verdict are plain code, and no argument changes them. But the agent has a shell. It can write files into ignored folders, edit the state under `.hfy/`, or call the person's commands. On hosts other than Claude Code I could not check that the host can send work back at all. And the exception has a free-text reason that plain code cannot judge. *Changed:* the Claude Code connector refuses edits and shell commands that touch `.hfy/limit` or the person's commands; edits into ignored paths are logged and counted; the exception rests on four checks that plain code can make, with the reason stored only for the person; the spec says for each host what is verified (3.9). *What remains:* this is a guard against drift, not against an agent that sets out to cheat. A shell command that writes into an ignored folder is invisible. I have said so in 3.3 and would not claim more.

Two smaller ones. The line-counting rule counts re-wrapped lines as new code, so a formatter run during the task inflates the count; the fix is to format before `start`, and the exception absorbs the rest. And the keyword checks will sometimes block an honest clean-up that removes dead error handling; that costs one round, after which the work is accepted with a note.

---

## 9. What is not verified

| Claim | Status |
|---|---|
| Claude Code hook behaviour in 3.9 and 6.12 | Read in the hooks reference on 2026-12-24. Not run. Step 12 runs it. |
| Codex CLI, OpenCode, Kiro: what can stop or send back | From memory. Not checked. To be checked before a connector is written for any of them. |
| One unit is about one provider token | A guess (0.8 to 1.2). No tokenizer could be loaded. Phase 0 can measure it from transcripts: reported output tokens against units written. |
| Session costs, writing share, cost of a send-back, cost of the tests | A model with guessed inputs (`review/writing-limit/cost.mjs`). Phase 0 and the first test replace them. |
| Spread between runs, used for the number of tasks | Guesses (`review/writing-limit/power.mjs`). The first test replaces them, and 5.3 is then rerun before the full test is sized. |
| That agents write spare code at all | Not known. Arm S against arm N is the first evidence either way. |
| The "about 55 percent is reading" figure | Taken from the brief. Not found in either repository. |
| Prices | `claude-sonnet-5-5` list prices as recorded in kstack on 2026-12-10. To be read again from the price page on the day of any run. |

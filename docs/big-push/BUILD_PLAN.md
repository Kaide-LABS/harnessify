# Build plan of the big push

**Verdict.** The debate ranked the wrong thing first. START_SIZE shows that most of the fixed start is tool descriptions, and that an ordinary settings file removes them in the normal chat, with Claude Code's own instructions kept. That is the smallest certain gain and is built first; the "bare room" loses its reason. Honest expectation for **a small job**: 15% (low) to 40% (high) less than plain Claude Code, most likely about 27%; today's measured figure is 20% on two jobs, 13% on four. For **a long chat**: 2% to 10%, because there the start is only re-read at the cheap price and the growing conversation is what costs. Chance of 30 / 50 / 75%: small job about 45% / 10% / 2%; long chat about 5% / 1% / none. Nothing was run; no paid call was made.

## 1. Critique

**The arithmetic, corrected.** Opus 5.6 per million tokens: write $5 (five-minute cache, API key) or $8 (one hour, subscription), re-read $0.20. A start of T thousand tokens in a job of n requests costs T × (0.5 or 0.8) + T × 0.02 × (n − 1) cents. WHOLE_JOBS' 15.1c fits 19,300 tokens written at $5 (9.7c) plus about 13 re-reads (5.0c); so I take n = 14.

| removed from the start | cold, $5 | cold, $8 | start already warm from an earlier session |
|---|---:|---:|---:|
| 13 rare tools (−4,869 tokens) | 3.7c | 5.2c | 1.4c |
| all but five tools (−12,205) | 9.3c | 12.9c | 3.4c |
| own short prompt on top of four tools (−2,703) | 2.1c | 2.9c | 0.8c |

Of a 39.7c job the 13 tools are 3 to 13%: today's 20% becomes 23 to 30%. In a long chat every request re-reads the start: the 13 tools save 0.10c per request, all-but-five 0.24c, of a request costing about 3 to 5c (my estimate: 80,000 to 150,000 tokens re-read, plus new text). That is 2 to 3%, at most 8%.

**Where the four debaters are wrong.**
- All four called "drop unused tools" dead or wounded ("3,000 tokens, 4%"). Measured: 4,900 to 12,200 tokens. It is also the only idea that works in the normal chat, which is the product.
- The bare room ("start 15c → 3c") credits the short prompt with what the tools do. Replacing Claude Code's instructions buys 2,700 tokens, about 2c, and loses the tool and safety guidance. Not worth it.
- The letter ("5c") is counted once. It is re-read in every later request: about 10,000 tokens × 13 = 2.6c more. The "19c, 62%" sums are really 22 to 24c before any failure.
- Low effort: final-0's "24.6c if all pass" takes 15c out of a job whose changes, tests and thinking cost 8.5c. Honest: 0 to 4c, and only what beats plain low effort is ours.
- All assume a cold start. Someone working job after job inside the cache time already reads the tools at $0.20; their gain is the right-hand column.

**Counted twice, or resting on too little.** Bare room, letter, trunk and low effort spend the same 15.1c. Contents, Opus's words, signposts and two desks win the same 46 never-listed places. The 20% is two small jobs; the 86% "in view" is on used questions and is not "found". START_SIZE is one headless run each; the interactive chat may already hold back more tools.

**What all of them missed.**
1. A denied tool disappears from Claude's list, so Claude can not know it was there. Without a note, `/loop` or a notebook edit fails strangely.
2. The list must be the same in every project. The cache matches the exact start; a list tuned per project makes each project a cold start and can cost more than it saves.
3. `ToolSearch` must never be turned off: it is how tools held back, our own search among them, are loaded.
4. Claude Code 2.1.356 has no Grep or Glob tool, though the debaters' tool lists name Grep.
5. A check that runs over five minutes makes the continued conversation cold again (brackets, $0.38).

**The best idea nobody had: a free meter of harm.** The note that tells Claude which tools are off also tells it to answer with one fixed sentence when one is needed. That sentence lands in the person's own session records, where `hfy lean status` counts it: no paid call, nothing leaves the computer. So whether turning tools off hurts is measured on real use, for every user, and a tool missed twice is offered back. The same records show the first request's size before and after, so the saving each person sees is their own.

## 2. Build jobs

Start 1, 2 and 3 now, side by side; 4 and 5 as soon as two are done. Each job touches only the files it owns. Everything stays off after install; "recommended" means named in the README as worth switching on.

**The lean list (jobs 1 and 2 hold the same copy; job 5 tests that they are equal):** CronCreate, CronDelete, CronList, EnterWorktree, ExitWorktree, Monitor, NotebookEdit, PushNotification, RemoteTrigger, ReportFindings, ScheduleWakeup, SendMessage, Workflow.
**Never turned off by us:** Read, Edit, Write, Bash and its helpers, Agent/Task (the scout needs them), ToolSearch, Skill, the to-do, plan and question tools, WebFetch, WebSearch, every tool of a connected server.

### Job 1: `build/lean`

- **User sees:** `hfy on lean`, `hfy off lean`, `hfy lean status`, `hfy lean allow <tool>`; one more line in `hfy features`.
- **Behaviour.** For the folder you are in. `on` shows the plan and asks, then adds the list as whole-tool `permissions.deny` entries and one SessionStart hook to `.claude/settings.local.json`. A tool stays on if the person's own records, of all projects, show a call to it in the last 30 days, if their settings already allow or deny it, or (NotebookEdit) if git knows a `.ipynb` file. The hook prints about 60 tokens: the tools that are off, and "if the request needs one, say exactly: `Harnessify lean has switched off <tool>. Type: hfy lean allow <tool>, then start a new session.`" A second hook says the same when the person's message starts with `/loop` or `/code-review` or names a workflow.
- **Failure.** A settings file that is not valid, or that changed meanwhile: nothing is written, and it says why. Unknown version of Claude Code: a warning only. Open sessions keep the old list; it says so.
- **Undo.** `off` removes only the entries and the hook it added and still finds, from a record kept outside the project; what the person or the scout added stays. `hfy remove` does the same everywhere.
- **Owns:** `src/lean/**`, `bin/lean-hook.mjs`, `docs/LEAN.md`, one object in `src/setup/features.ts`, the lean lines of README and `docs/INSTALL.md`.
- **Free acceptance.** on then off gives back the file byte for byte, also with the scout on, in either order, with CRLF, a byte-order mark, or no file before. The keep rules hold on made-up records. Nothing on the never-list can be denied. `status` counts the sentence in made-up records. The hook prints under 400 characters and works from a path with spaces. Windows and Linux.
- **Paid proof before it is recommended:** P1 and P3.

### Job 2: `build/job-check`

- **User sees:** `hfy job run request.md --check "npm test"` and `--lean`.
- **Behaviour.** Without `--check` nothing changes. With it, and unless the person gave an effort after `--`: the check runs once before (red before is reported, and it is still used), Claude starts at low effort, then plain code runs the check. Green: done; the line says "check passed at low". Red: the same conversation is continued once at medium (`--resume`) with the last 4,000 bytes of the check; then the check again. Still red: error code, "the check still fails", files stay as they are. `--lean` passes the lean list as tools not allowed, for this run only; no file is written. The final line counts both parts.
- **Failure.** Check command not found: refused before Claude starts. The check has a time limit (default 10 minutes); over 4 minutes the line warns that the conversation was probably paid again.
- **Undo.** Nothing is kept beyond the history line, which gains "check: passed at low / at medium / failed".
- **Owns:** `src/job/**`, `docs/JOB.md`.
- **Free acceptance,** with a fake `claude`: the options of both calls; one continuation at most; error codes; the person's own `--effort` wins; refused commands; the count joins both parts; Windows too.
- **Paid proof:** P3. An option, never automatic, until it beats plain low effort.

### Job 3: `build/contents`

- **User sees:** nothing by default. Two settings of the scout: `contents` (off) and `list` (1 or 2, default 1).
- **Behaviour.** `contents` on: Haiku gets 50,000 bytes of code instead of today's list plus up to 250 one-line entries (file, line, name, kind; never code), and may name up to 8 to open. Only then a third call shows them and asks for the final picks; if it names none, there is no third call. `list` 2 doubles today's list and nothing else. Both on is refused.
- **Failure.** If the third call fails, is late or answers nonsense, the second call's picks are returned as today, never an error. The whole time limit stays. FIND.md says that more names go to the same provider.
- **Owns:** `src/scout/find.ts`, new `src/scout/contents.ts`, `src/scout/texts.ts`, their tests, `docs/FIND.md`.
- **Free acceptance,** with a fake Haiku: byte limits; no entry for a place already shown as code; at most 8 opened; fall back on each failure; off gives exactly today's requests; price and time of each call are logged.
- **Paid proof:** P2. Off until it passes.

### Job 4: `build/proof-kit`

- **User sees:** nothing; it is the test bench.
- **Builds:** two new small jobs in other people's projects (not calendar, lease, kanban, brackets), each with a visible check command and a hidden check, expected under $0.50 plain; 40 new questions on at least six projects outside sets 1 to 4, right places fixed before any run; one runner for P1 to P3 with a limit of $0.60 a run, a ledger of money, and the stop rules in code.
- **Owns:** `bench/push/**`, `docs/big-push/PROOF.md`.
- **Free acceptance:** a dry run with a fake `claude` and a fake Haiku; the runner stops at each limit; hidden checks fail on the untouched project and pass on a hand-made solution.

### Job 5: `build/user-walk`

- **User sees:** nothing. One script does section 3 on Windows and Linux in CI.
- **Owns:** `test/walk/**`, `.github/workflows/walk.yml`.
- **Free acceptance:** each of the ten trials runs and fails when its fault is planted.

## Paid proofs: $7.70 in all, hard stop at $7.80

| | what | runs | rival to beat | pass mark | price |
|---|---|---|---|---|---|
| **P1** | size of the first request with lean on: through `settings.local.json`, through `--lean`, with the search on, and two interactive starts read from the records | 8 | the same without lean | at least 4,000 tokens fewer each time; no warning from Claude Code about the entries | $0.50 |
| **P2** | contents and doubled list on used set 4, **for choosing only**; then the better one on the 40 new questions | 2 arms, then 2 arms | each other on set 4 (contents must lead the list twice as long by 2 points to be chosen); today's scout on the new questions | places found up 3 points or more, precision down 3 at most, time and price at most a tenth above today's | $0.60 + $1.20 |
| **P3** | the two new jobs, two rounds, four arms: search (today); search + lean; plain Claude Code at low effort; search + lean + `--check` | 16 | lean: today's arm. `--check`: **plain Claude Code at low effort** | lean: right as often, at most two requests more on average, not dearer. `--check`: right as often as both rivals, and cost per job done right 10% below plain low effort and below search + lean | $5.40 |

**Stop rules.** P1 first: under 4,000 tokens, lean stays a mere option and P3 drops that arm. P2 stops after set 4 if Haiku opens under half of the places that only the contents show and the doubled list picks under 70% of its places. P3: after round 1, an arm wrong on a hidden check, or dearer than its rival on both jobs, is not run again; a run cut off voids its pair. Nothing already used may carry a claim.

**What these can show.** They can sink an idea, not prove one: four right of four still allows many failures. What passes is published with its figures and number of runs, and `hfy lean status` goes on counting.

**Off until proven:** contents and the doubled list; `--check` with low effort; any lean list longer than the 13. **Recommended after P1 and P3:** lean with the 13.

**Not worth building:** a replaced system prompt (bare room); the all-or-nothing letter; a Haiku shell around Opus; found code sent before every typed message; two desks, trunk, heartbeat; walking along calls or imports; a meaning model, for now; a local model as scout; lists tuned per project. Signposts and Opus's words need a free replay, not a job.

## 3. Testing what exists, as an ordinary user meets it

No paid call: a temporary home folder, a fake `claude` on the path that records its options and prints stored answers, a fake Haiku through `baseUrl`. Each on Windows and Linux.

| # | likely break | how to try |
|---|---|---|
| 1 | The install fails: Node too old or 23.0 to 23.4, npm's rule for remote addresses | install the packed archive with each Node and npm; a clear sentence, then `hfy features` |
| 2 | After an update or a change of Node, plugin and hooks name a path that is gone; the search is silently missing | switch on, move Node and the package; `hfy features` must say broken, `on` must repair |
| 3 | A user folder with spaces or letters such as ü breaks plugin, hook or recorder | the whole walk in such a home folder; Claude Code's own free list of plugins must show the search |
| 4 | Windows: only `claude.cmd` exists, so `hfy job` can not start | only a fake `claude.cmd` on the path; a plain sentence, not a bare error |
| 5 | `scout on` or `adapt start` damages a settings file with CRLF, a byte-order mark or the person's own hooks | on then off; the file comes back byte for byte |
| 6 | `hfy find` without a key, offline, or with a slow service hangs or prints an error | fake Haiku that is silent, answers 429 or nonsense; the plain search in time, with the reason |
| 7 | The index meets no git, a submodule, a link in a circle, a huge file, UTF-16, or lines moved since | a made-up project with all of these; `find` prints only current lines |
| 8 | `hfy job` with Ctrl-C, a UTF-16 request, a request starting `/word`, a broken answer | fake `claude` for each; check line, error code, history |
| 9 | `adapt`: the recorder goes on after `npm uninstall`; `check-skills` with odd skill names or none | uninstall with npm alone, then the clean-up from INSTALL.md; a made-up skills folder |
| 10 | `hfy remove --data` leaves something, or removes something of the person's | list the home folder before install and after remove; only what INSTALL.md names may differ; the person's file beside ours stays |

READY TO BUILD: YES

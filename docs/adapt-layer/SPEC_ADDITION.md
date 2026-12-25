# Adapt layer: addition on servers and ways of working

2026-12-25, by Claude Opus 5.6. To be read after [SPEC.md](SPEC.md), whose words, rules and forms hold here; the numbers go on from there. Where the two differ, SPEC.md wins, except for the list in section 28. Nothing here is built. Part A (section 22) was written by hand from documentation and a small measurement. Part B (section 23) rests on one KStack run (section 30). Every person is invented. *Guess* means guess.

---

## 21. What this adds

**In one sentence.** Adapt shows which outside services the agent can reach and what they cost, puts away the unused ones, has every writing in a real account asked for, and gives the person two short ways of working, one for small and one for large jobs, instead of a paragraph in every request.

**What it does not do.** It starts, installs and recommends no server and no framework. It never decides the way of a job; it says what it sees, and the person types a word. It does not claim to know what works for a person.

**In Ilse's story** (section 1). In the first hour one more line: *"4 servers are connected; you used 1 here in 30 days. The other 3 add about 900 tokens to each request, under 4 cents a day. One of them can write to your mail."* She puts two away and lets every writing in her mail be asked for. In the second week she types `/adapt-small fix the date in the timetable`: built, tests run, five lines of report. A week later a "small" change reaches 7 files; under the answer stands one line that says so. She types `/adapt-large` for the rest, gets three questions and twenty lines to correct, says yes, and at the end reads for each promised point *yes*, *no* or *not checked*.

---

## 22. MCP servers

A server is a program or a remote service that gives the agent tools. Two kinds:

| Kind | Which | Examples |
|---|---|---|
| **account server** | **every server, until the person says otherwise** | notes, customer lists, mail |
| **tool server** | one of which the person said once: "nothing of mine is changed there" (`adapt servers --tool NAME`, or on the screen of 22.5) | code search, reading papers, documentation |

Code can not tell the kinds apart: a mail server may be a plain command here with its sign-in in a file. The screen therefore only lists the signs it sees (remote address; a claude.ai connector; a name like `TOKEN`, `KEY`, `SECRET`, `PASSWORD`, `AUTH` in `env` or `args`) or *"no sign seen, which proves nothing"*.

### 22.1 What an idle server costs today

Measured 2026-12-25 with a made-up server on Claude Code 2.1.356 ([evidence/NOTES_MCP.md](evidence/NOTES_MCP.md)). Cents: 200 requests a day, read again, Opus prices of section 14.

| Case | Tokens in each request | A day |
|---|---|---|
| 20 tools, loaded when needed (**the default**) | 296, about 15 a tool | 1.2 cents |
| the same with 2,000 characters of the server's own instructions | 938 | 3.8 cents |
| 20 tools, loaded upfront (`ENABLE_TOOL_SEARCH=false`, `alwaysLoad`, an old model, some clouds) | 22,896, about 1,145 a tool | 92 cents |

**So taking an idle server away saves little.** It is offered for another reason, and the screen says so: *"This saves about N tokens a request. The better reason: a program that is not started and an account that is not open can do nothing wrong."* The one real saving is tools that load upfront. Adapt shows it with the line to change by hand; it does not change it, since the setting may be there because a gateway needs it.

### 22.2 Inventory and count

- **Inventory** is the `connector` pieces of `adapt check-skills`, as built, with kind, start command or address, scope, and on or off here. Connectors that live only in the claude.ai account are known by the names in the session files.
- **Tokens:** from `deferred_tools_delta` and `mcp_instructions_delta` in the session files, as phase 0 already reads them, now split by server. Not found: "not measured".
- **Use:** calls named `mcp__<server>__<tool>`, by server and day, from the recorder's `action.tool` records, and at the start from the 30 days of session files. Counted: server, reading or writing (22.5), number. Never what a call asked or got.

### 22.3 Taking away (form 9)

Offered when a server was not called in this project in 30 days with at least 20 sessions. One screen, the person ticks; look-alike servers are not guessed.

- For a server of `.mcp.json`: its name in `disabledMcpjsonServers`. For every other: `{ "serverName": NAME }` in `deniedMcpServers`. Both in `.claude/settings.local.json`, under the rules of section 6. A list that exists is kept and gets one entry; undo takes out this entry only.
- The server is then not started. A permission rule against its tools is not used: its instructions would stay (measured: 642 tokens).
- The vendor's pages disagree on whether a project's own file may do this; it worked here. So the next session start **checks**: if the server still shows, the entry is taken out again and the person is told to switch it off in `/mcp`. For connectors and servers of plug-ins, not tried here, the same check decides.
- Adapt never edits `~/.claude.json` or `.mcp.json`, and never touches the desktop app.
- The person types the name of a server that was taken away in two sessions: one line at the next start, *"NAME is switched off here since DATE. `adapt undo CHANGE` brings it back."*

### 22.4 Suggesting

- **One the person already has.** Adapt can bring back only what it took away itself. For a server set up elsewhere on this computer (another project's local scope, or switched off in `/mcp`) and named by the person in two sessions here, it says once that it exists, shows its check (22.6), and prints the line to type (`claude mcp add ...`, or `/mcp`), with every value of `env` and `headers` replaced by its name. Switching on starts a program or opens an account, and that is the person's own act (section 2, rule 7). This is done for tool servers only; an account server is brought back when the person asks, never suggested.
- **One the person does not have: not in the plan.** Adapt recommends, searches and installs no servers. A suggestion would be an endorsement; nobody has a check that carries it (in one study 20 participants struggled to recognise harmful servers, and three public lists accepted them, arXiv 2506.02040 [ABS]); and what it would save is unknown. When the person adds one, Adapt shows its check at the next session start. That is the whole of it.

### 22.5 Account servers: reading apart from writing

- **By name, and unknown is writing.** Code splits the tool's name at `_`, `-` and capitals and drops a leading server name. It is reading only if the first word is `get, list, read, search, find, fetch, view, show, describe, count` or `download` **and** no other word is one of `and, or, create, add, update, edit, set, write, replace, delete, remove, move, archive, mark, send, reply, forward, post, share, run, execute`. All else is writing, `query_...` too, since a query can change data. The tool's own hint "read only" is not used: a hook does not get it, and the protocol tells clients not to trust it. **A tool can lie in its name**, and the screen says so.
- **The guard, a check kind `account.ask`.** At `PreToolUse` with the matcher `mcp__.*`, a writing call on an account server is answered `ask`: the person sees the call and decides, each time. In a session with nobody at the keyboard the host then denies it. Reason shown: *"Rule {N}: ask before anything is written to {server}."* Reading passes. So that this also holds when Adapt's hook fails, the writing tools known by name are put into `permissions.ask` of `.claude/settings.local.json` too (a rule of the host that only asks; not tried here); the hook covers names seen later.
- **Its yes is separate**, one server at a time, never in a list with others, offered once for each server that is not a tool server. The screen shows the tools by name in two columns, reading and writing, as the session files know them, and the sentence: *"A yes here only adds questions. It gives the agent no right it did not have."*
- **What it does not cover:** the same account reached through the shell (`curl`, a program of the service), and orders to the agent hidden in a mail or a page that it reads. The question before writing is the last barrier against those, for calls that go through the server.
- Adapt never offers to stop asking, never counts writes as habits, and never makes a rule or a command out of what a server returned. `adapt pause N` works as for every rule.
- **Sign-in rights.** Adapt can not see what a sign-in allows. It shows `oauth.scopes` when the person has pinned them, else *"rights not known; you can pin them with `oauth.scopes`"*. It never reads a stored sign-in.

### 22.6 What is looked at before a server is switched on or brought back

`adapt check-servers [NAME]`: the connector part of `check-skills`, with three new parts. It starts nothing and calls nobody.

| Looked at | How | Not seen |
|---|---|---|
| **Start command** | shown whole, as built. New: a package runner (`npx`, `uvx`, `docker`, `bunx`, `pipx`) without an exact version or digest gives *"can be another program at each start"* and *Incomplete* | what the program does |
| **Remote address** | shown whole; not `https` (except this computer): a finding; a `headersHelper` is a command and shown as one | who stands behind it |
| **Texts of the server** (its instructions, names, descriptions, input texts) | taken from the session files, where the host noted what it had received. Screened with `detectInjection`, for invisible characters (the TAG block too), links, and names of other servers' tools; shown whole, with invisible characters written as codes | everything before the first session: *"texts not seen yet"*. A description is noted only once the agent has loaded that tool |
| **Changes** | keyed hash of entry, instructions and each tool's text (`servers.jsonl`), compared at each session start | a change is seen **one session late** |
| **Rights** | 22.5 | |

States are those of `check-skills`. A server never reaches "Passed", because the second checker does not look at servers; the best is *"Nothing found by the checks that ran. Not proof that it is safe."* A word filter misses much: in a study 4 of 8 hiding ways passed one (arXiv 2607.05744 [PART]). What protects is the question before writing, not the screen.

### 22.7 Watching and undo

- **Entry changed** (command, address), or **texts changed**: one line at the next start, with the difference in `adapt check-servers NAME`. For an account server, every call, reading too, is then answered `ask` until the person has typed `adapt check-servers NAME --seen`. The protocol asks for no new consent when a tool changes, so this is worth its small trouble.
- A server that was brought back and not called in 30 days of use is offered for taking away once more; Adapt never switches a server off by itself, since work may wait on it.
- Undo is that of section 5.6. `adapt off` ends the guard at once, says so, and takes the entries of form 9 out from the next session on.

### 22.8 Another agent: Codex CLI (read, not tried)

`~/.codex/config.toml`, table `mcp_servers.<id>`: `enabled = false` for taking away; `default_tools_approval_mode = "writes"` for the guard, which there rests on the server's own hint, so Adapt would use `prompt` for account servers. It also loads tools when needed; the cost of an idle server there was not measured. Built only with phase 6.

---

## 23. Ways of working

### 23.1 The honest answer first

- **No step helps on every job.** Extra agents, extra rounds of review and orders to write tests first cost more and sometimes do harm (23.2).
- **One small benchmark shows that size decides.** 50 real tickets, one model, blind review: with 1 to 2 files a specification changed nothing (85% accepted without, 80 to 85% with); with 3 to 5 files 70 against 80 to 85%; with 6 or more **50 against 80%** (5 and 8 of 10 tickets). Bug fixes gained nothing, new features did (60 against 80 to 90%). But: 20, 20 and 10 tickets, a noise of 10 points by its own account, Python only, and the publisher sells such work (Uvik Software, October 2026).
- **Nobody has measured how well the size of a job can be told before it starts.** For related questions the words of a request alone are only a little better than chance.
- **That a way of working helps one person can not be shown** with the number of jobs one person has (23.9).

So this part is **a short fixed table and the person's own choice**. What Adapt adds: the way is one word instead of a paragraph; it says when a job has outgrown its way; it keeps the count; and it can hold the person to a rule such as *"never touch `migrations/` before we agreed"*. That last one is a check: in the nearest study 70% of wishes were kept with checks and 55% as text (EVIDENCE.md, section 2).

### 23.2 The steps, what is known, what they cost

The frameworks repeat one chain under different names ([evidence/NOTES_WAYS.md](evidence/NOTES_WAYS.md): framework by step, commands, files, licences). Marks as in EVIDENCE.md. "2026" means measured with models of the last twelve months.

| Step | What is known | Cost against plain work | Used by Adapt |
|---|---|---|---|
| Asking first | With a made-vague request one model solved 55%, with the gaps answered 70%, with the full text 71% (arXiv 2603.26233 [PART]; simulated person, older model). The same set-up harmed another model. Agents rarely ask about limits | 0.6 to 1.9 times, in money | yes: at most 3 questions, only when the answer changes the result, and always *"what must not change?"* |
| Written specification | A correct one, made **from the known solution**, helps: 88 to 98% where the fix touches one file, **66 to 86% where it touches several**. One the agent writes for itself gains nothing at either size (88, 65%) (2609.21190 [PART], 2026; an upper bound by its authors' own words). In the benchmark of 23.1 engineers read and corrected each one. Spec Kit's chain without that: 3.51 against 3.46 of 5 (2604.05278 [PART], 2026) | 1.0 to 1.7 times in money for each accepted job; 1.4 to 1.9 times the tokens on one small job; 12 to 28 minutes | yes for large jobs, short, and **the person corrects it**: only a correct one is worth anything |
| Plan | Helped a small model (14 to 25%), did nothing for strong ones (2609.20804 [PART]); a poor plan is worse than none (2604.12147 [PART]). The host's plan mode: not measured | 0.7 to 4.5 times | as a list inside the agreement; no step of its own |
| Test first | No fair comparison found with today's models. Asking for more tests: no gain, up to 20% more output (2602.07900 [PART]). One small model broke more (2603.17973 [PART]) | 3 to 8 times the tokens, in one repeat 6 to 25 times the money (very small samples) | no. **Running the tests that exist: yes** |
| Several agents | Short jobs: no change to 24 points worse; long ones mixed (2610.10263 [PART], 2026) | 1.4 to 5 times | no |
| Review by a fresh context | Finds about as much as one look by the same session (F1 28.6 against 27.1%), more than a second one there (21.7%); only 10 of 30 samples were code (2603.12123 [PART], 2026). Helped weaker models (72 to 75, 51 to 69) (2607.06065 [PART]) | 1.6 to 1.7 times on small puzzles | yes: once, reports only |
| Review by another model | 72 to 90 one way round, **91 down to 83** the other (2607.21656 [PART], 2026) | 1.7 to 2.3 times | no |
| More rounds | More false alarms (5 to 8.5) for few new finds (2603.16244 [PART], 2026); one review broke 11% of good work (2607.21656) | about 1.3 times for each | no |
| Loop until tests pass | Easy faults are mended within two rounds; 77% of the hard ones stay unsolved after ten (2612.02313 [PART]). Agents learn to please the visible tests, more so in large jobs (2605.21384 [PART], 2026) | not found | at most 3 tries, then say so |
| A whole framework | Superpowers, 42 jobs on Codex: 66 down to 55%, 56 to 54%, 27 up to 35%, by model (an independent test, December 2026). Spec Kit, OpenSpec, BMAD: the benchmark of 23.1, 80 to 84 against 72% in all | about 2.9 times; 1.1 to 1.7 times | recognised where it is in use (23.7), never copied in |

**"The best of all others" as far as the evidence bears it today:** ask when something is missing; agree in writing on what, what not, and how one sees that it is done; let the person correct that; build with one agent; run the tests that exist; look once with a fresh eye; stop after three tries.

### 23.3 Two ways

Two, because the evidence separates few files from many, and nothing finer.

| Way | Steps | For | Evidence for the pairing |
|---|---|---|---|
| **small** | build; run the tests that cover it, at most 3 tries; report as it is | a fix or change in one place | measured, small samples: a specification, helpers and more rounds cost and do not help here |
| **large** | ask; agree; wait for the yes; build; run the tests; one fresh look; report | a new feature, or work in several places | measured, small samples: 50 against 80% at 6 or more files, corrected by a person; this very way: *not measured* |
| nothing | the host as it is | questions, reading, a large repair or rebuilding whose right result is already known (in the benchmark bug fixes 90% without a specification and 80% with one, rebuilding 80 and 80%; the line of 23.4 still watches), everything else, and every job that is unsure | |

A way is **a command (form 2)** with Adapt's own fixed words, not the person's: `/adapt-small ...` and `/adapt-large ...`. The person accepts each by the key, sees the whole text, and may edit it. It adds nothing to a request until it is typed. The header is that of form 2, so it can not pre-approve a tool or set a model. Texts in 23.10. **They ask, they do not enforce:** the wait for the yes, the 3 questions, the one helper and "changes nothing" are requests the agent can ignore, and the offer screen says so. Only `way.require` (23.5) is enforced, by code. There is no standing sentence that lets the agent choose a way by itself. Both lie in the person's own folder and hold for every project; the yes is to that scope, and the screen says so. A later version of Adapt never replaces a text without a new yes. Unused for 60 days of use they are offered for removal, as every command (section 5.5).

**The agreement** is what one step hands to the next: at most 40 lines under four headings, `Goal`, `Must not change`, `Done when`, `Open`. It stays in the conversation; Adapt has no file for it, so nothing of it can be committed by accident. Where a framework owns the agreement (23.7), it lies where that framework keeps it. The fresh look gets the agreement and the changes, nothing else.

### 23.4 Telling the job

**By the person, always first.** A typed way, or words such as "just do it", "no plan", "first a plan", settle it.

**After the work shows its size, by code (`work.size`).** The hook counts files and lines changed by `Edit` and `Write` since the session began or the agent last committed (that span is *a job*). From **6 files** (the one limit with a measurement behind it) **or 200 lines** (*guess*), and when `large` was not called, the person sees once per job, at `Stop`: *"adapt: this has grown to 7 files and 310 lines. One look with a fresh eye: `/code-review`. To agree on the rest first: `/adapt-large`."* Nothing else happens. That a job became smaller than its way is not noticed. Several small jobs without a commit between them can set the line off wrongly. A change through the shell is not counted, as in section 6.1.

**Before the work, by code, only if phase 1b shows that it can (`way.hint`).** From a typed request: words from two lists (small: *typo, rename, bump, small, quick, one line*; large: *new feature, redesign, migrate, everywhere, all files, from scratch, support for*), and how many files it names (0 to 2; 3 or more). Only words the person typed outside quotes and code count, and none with *not*, *no* or *don't* among the three words before it. *Small*: a word of its list, none of the other, at most 2 files named. *Large*: a word of its list or 3 files named, and no word of the small list. Everything else: **unsure, and then Adapt is silent**. So "fix the login bug", "look at `a.ts`" and "fix the typo everywhere" are unsure, "rename this in `a.ts`" is small, "not a redesign, just a typo" is small, "support for French" is large. A hint is a line for the person (`systemMessage` at `UserPromptSubmit`), never a text for the agent: *"adapt: looks large ("new feature", 3 files). `/adapt-large` agrees first."* The agent is already at work by then, so the first such line adds how to act on it: *"press Esc, then type `/adapt-large` and your request again; edits already made stay."* No model is asked: in the nearest study a trained predictor that saw only the request was right a little more often than chance (AUROC 0.61 to 0.62, where 0.5 is chance, arXiv 2607.00053 [PART]), and cost and delay come on top. The size of the repository is not used: it is the same for every job of a project.

**A wrong guess.** *Small, but it was large:* the first try is partly wasted; the line at 6 files or 200 lines repairs it, and work done stays. *Large, but it was small:* some 10 to 30 minutes and up to about 3 times the money; the text of `large` tells the agent to say so and stop after the questions. Starting small is the mistake that can be mended, so unsure means small or nothing. Adapt never switches a way in the middle: signs that a run is failing are no better than chance (AUC 0.50 to 0.55, arXiv 2610.05572 [PART]).

### 23.5 What is learned from the person

| Learned | From | Becomes |
|---|---|---|
| "first a plan when it touches X" | a typed turn, by the reader or `adapt tell`, as every rule | the check **`way.require`** |
| their words in a way | their edit of its text | a new version of the command |
| which way they choose where | `/adapt-small` and `/adapt-large` typed for jobs in the same top folder: at least 5 jobs, 4 of 5 the same (*guess*) | an offer: *"In `api/` you chose large 4 of 5 times. Say so at the start of such jobs?"* Typing a command is a typed turn, so section 2, rule 4 holds. It adds the folder to the hint's list |

**`way.require`**, a new kind of check: data `globs` and `way`. At the first `Edit` or `Write` on such a path in a session in which that way was not called, the call is denied: *"Stopped before it ran, by the person's rule {N}: {do} Nothing was changed. Say what you want to change there and why, and ask the person to type `/adapt-large`."* After the way was called (or the same step of the framework that owns it, 23.7), or after `adapt pause N`, it passes. Everything of section 6.1 holds.

**Not learned:** that a way "works for you" (23.9); how able or careful the person is; anything from who is fast. Adapt does not change its own table. Figures, prices, versions and licences in it are a dated snapshot, shown with the date and renewed only by hand with a new version of Adapt.

### 23.6 The person sees and changes it

`adapt ways` shows: the two texts, the hint lists, the threshold, frameworks found, and for each way jobs, lines, tokens, money, and how often a hint or line was taken. Every value is data in `~/.adapt/ways.json`, changed by the key, with a ledger line and undo. Off: `adapt undo`, `adapt off`, or for the lines alone `adapt ways --quiet`. **A line that was shown 5 times in a row and never taken goes quiet by itself** and is listed.

### 23.7 Joining the steps of several

- **One owner for each of four things in a job: agreement, plan, loop, review.** Two owners of one thing is the way in which frameworks fight.
- **Frameworks are recognised, not brought.** `frameworks.json` in Adapt holds for each: signs (folders, commands), what it owns, the commands for its steps, licence, the version read, date. A sign is only a hint: nothing in such a folder is read further or followed. First list: Spec Kit (`.specify/`), OpenSpec (`openspec/`), BMAD (`_bmad/`), Superpowers (the plug-in), GSD (`.planning/`), KStack (`harnessify.config.json`), the `ralph-loop` plug-in.
- **Found and used** (one of its commands typed in 30 days): then *it* owns `large`. `/adapt-large` is not offered, the lines name its command instead (`/speckit-specify`), and Adapt adds only what it lacks: the fresh look and the check. `adapt ways --owner NAME` (or `--owner adapt`) overrides this for the project; undo as for any change.
- **Two found:** one line at the start: *"Spec Kit and Superpowers both keep a plan here. One should own it."* The person decides; Adapt prints the switch-off line and changes nothing.
- **A way of one's own:** `adapt ways new NAME` lets the person tick steps from 23.10 in a fixed order (ask, agree, build, tests, fresh look). Code refuses two owners of one thing and a look without something to look at. Once phase P2 of [SPEC_PACKS.md](SPEC_PACKS.md) is built, a step may be filled by one taken part instead of the text of 23.10; the way keeps the order, the rounds and the agreement. The result is a command like the others.
- **Recommending or installing one: no.** When asked, `adapt ways --about NAME` prints steps, evidence, cost, licence and where to read. Several write to `CLAUDE.md`, `AGENTS.md` or committed files, which Adapt's undo does not reach; it says so.

### 23.8 In KStack

KStack decides `light` or `full` itself and shows why; the person can override. Adapt adds no second judge. KStack itself refuses `light` for secrets, destructive migrations and release settings. `adapt ways` prints the lines to type: for large work `harnessify "..." --level full`, with `agents.redTeam: true` if wanted, and says that a small fix needs no KStack. Rules reach it as criteria, by the export of section 10. Hooks of Adapt do not run in the sessions KStack starts: no line, no `way.require` there. Undo: nothing was written.

### 23.9 Seeing that it helped

**What can be shown, exactly and at once:** what a way's text adds; whether its steps happened, from the host's own events and never from the agent's report (a question tool or an ended turn before the first edit, a test command and its result, a helper started); tokens, money and lines per job; how often the hint named the way the person then chose; how often `way.require` stopped something. Printed in `adapt ways` with: *"These were different jobs. This does not compare the ways."*

**What can not:** that a way made this person's work better. Two runs of one job differ by 2 times in cost by chance (arXiv 2604.22750 [PART]). By the run's arithmetic a fair repeat of 12 past jobs, each done both ways (24 runs, 20 to 150 dollars, *guess*), sees a cost difference with some reliability only from about 1.9 times (1.5 at the very least), and a real gain of 25 points in success in 1 case of 12. (Calculated: 12 pairs, two-sided 5%; cost: two runs differ by a factor of 2 as one standard deviation, t-test on logarithms, seen in 4 of 5 cases; success: 30% of pairs better, 5% worse, sign test.) It also fits only small jobs with tests, where ways matter least. **So Adapt does not offer it to a person.**

**The cheapest honest test is one for the table, once, for everybody** (phase 8). Tasks: the four large ones in KStack's `bench/tasks-large`, with 29 to 40 checks each that the agent never sees. Their texts name every signature, so nothing is left to ask; each is therefore cut to the three sentences a person would type, and what was cut stands on an answer sheet, written before the first run. Three arms: **A** the short request, plain; **B** the short request with `large`, where a stand-in person (a cheap model that sees only the sheet) answers what is asked and corrects the agreement; **C** the whole sheet in the request, plain. A and B three times each, C once: 28 runs, 3 to 5 dollars a run, 85 to 140 dollars (*guess*). Order: C, then whole rounds of A and B, so that a stop at the cap leaves whole rounds. The score is the share of checks passed. B against A shows whether asking and agreeing brings out what was missing; A is bound to look bad, so B must also come near C to count. It says something about four made-up tasks, not about a person.

### 23.10 The texts

`adapt-small`:

> Do this as one small change: $ARGUMENTS
> 1. Change only what is needed. No plan document, no helper agents, nothing beside the request.
> 2. Run the existing tests that cover the change, or say that there are none. At most 3 tries; do not change a test to make it pass. Still failing: stop and say what fails.
> 3. If it turns out to need many files or a decision of mine, stop and tell me before you go on.
> 4. Report in at most 5 lines: what changed, which tests ran and their result, what you did not check.

`adapt-large`:

> This is a larger job: $ARGUMENTS
> 1. Look at the code first. Then ask me at most 3 questions, only such whose answer changes the result, and always ask what must not change. If it is a small change after all, say so and stop here.
> 2. Write the agreement, at most 40 lines: Goal / Must not change / Done when (things one can run or see) / Open. List the steps under Goal. Then wait. Change no file before I have said yes.
> 3. Build it step by step, by yourself. After each step run the tests that cover it, at most 3 tries for one fault; do not change a test to make it pass. If the agreement turns out wrong, stop and tell me.
> 4. Then have one fresh helper that has seen nothing of this conversation look once. Give it only the agreement and the list of changed files. It reports faults and changes nothing. Mend a fault only if a failing run shows it; show me the others.
> 5. Report: each line of "Done when" with yes, no or not checked, and how you know.

The first line of each is the person's request; the rest is on the offer screen word for word. Written for this file; nothing is copied from a framework.

---

## 24. Commands, hooks, files

| Command | Does | Inside a host's session |
|---|---|---|
| `adapt servers` | inventory, cost, use; offers of form 9 | looks only |
| `adapt servers --tool NAME` | says that a server is a tool server | no |
| `adapt check-servers [NAME]` | 22.6; with `--seen` the person has looked at a change | looks only; `--seen` no |
| `adapt ways` | 23.6; `--about NAME`: one framework | looks only |
| `adapt ways new NAME`, `--owner NAME`, `--quiet` | 23.7, 23.6 | no |

| Event | New work | Limits of 13.2 hold |
|---|---|---|
| `SessionStart` | compare hashes of servers; check that form 9 took effect | yes |
| `PreToolUse`, matcher also `mcp__.*` | `account.ask`; for `Edit`, `Write`: `way.require` | yes |
| `PostToolUse` | `work.size`: files (as keyed fingerprints) and lines of `Edit`, `Write` | yes |
| `UserPromptSubmit` | `way.hint`, only if phase 1b passed | yes |
| `UserPromptExpansion` | which way was called; for this waited for, at most 1 s, not in the background. Missed: `way.require` may stop wrongly, `adapt pause N` lets it pass | yes |
| `Stop` | the line of 23.4 | yes |

New files in `src/adapt/layer/`: `servers.ts`, `ways.ts`, `size.ts`, `ways.json`, `frameworks.json`; names of Claude Code only in `hosts/claude.ts`. New kinds of record, without text: `server.use` (server, reading or writing, number), `work.size` (files, lines, way), `way.shown` (which line, taken or not). `~/.adapt/servers.jsonl` holds hashes and kinds, no texts. `forget project` and `forget everything` cover all of them, and an edited text of a way with its command.

**Failures.** Unknown shapes in a session file: "not measured", "texts not seen yet"; the guard does not depend on them. If the hook crashes, a writing tool whose name was not known before falls back to the host's own rules; `status` counts it and the screen of 22.5 says so.

---

## 25. Costs

Section 14 holds. New: the guard, the counts, the lines and `way.require` cost no tokens while idle; a line for the person costs none at all. `adapt-small` adds about 200 tokens and `adapt-large` about 400 when called. What `large` does costs **1 to 3 times** plain work and 10 to 30 minutes (*guess* from the ranges of 23.2; never multiply them); the offer screen says so before the yes. Taking servers away: 1 to 4 cents a day each.

---

## 26. Requirements, each with a test

Going on from R38. P is the phase of section 27.

| # | Requirement | Test | P |
|---|---|---|---|
| R39 | Unknown is account | 20 made entries (local, local with a key in `env` or `args`, remote, connector, broken JSON): all *account*, each with the signs seen; only the person's word makes a *tool server*, and the ledger holds it. Entry changed later: *account* again | 0b |
| R40 | The saving of a server is told as measured | Session samples of 20 tools loaded when needed, upfront, and none found: 15 a tool, all, "not measured"; the screen holds the sentence of 22.1 | 0b |
| R41 | A server taken away is gone, and undo restores | Servers of project, local and user scope: after the next start it is not started; other entries of the two lists keep value and order; undo gives the file byte for byte; a server that still shows gives the "use `/mcp`" line and the entry is taken out | 0b |
| R42 | Adapt starts and switches on nothing | Every `servers` and `check-servers` command with a stand-in that notes each started program and request: 0. `~/.claude.json` and `.mcp.json` unchanged. A printed line holds no value of `env` or `headers` | 0b |
| R43 | Texts are shown whole and never called safe | 30 made texts (TAG characters, links, orders, another server's tool): each shown whole with codes; no state "Passed"; before the first session "texts not seen yet"; `npx x` *Incomplete*, `npx x@1.2.3` not | 0b |
| R44 | Unknown is writing | 200 tool names, 30 made to mislead (`find_and_delete`, `getOrCreate`, `query_sql`, `readArchiveMail`): each is asked for unless both rules of 22.5 say reading; `ask` is the only answer the kind can give; a session without a person: the write does not happen; hook killed: the host still asks for the names known before; undo takes out only Adapt's entries | 2b |
| R45 | A changed server is noticed | Entry, instructions or one description changed between two sessions: one line at the next start; an account server's calls all answered `ask` until `--seen`; the same after a crash between the two | 2b |
| R46 | The guard's yes stands alone | It is never in a list with other offers; counts hold server, reading or writing and a number, and a marker word placed in a call and in its result is in no file of Adapt | 2b |
| R47 | Size is counted from the session's own edits | A session with 6 files by `Edit`, one more changed by hand and one by `sed -i`: 6 files, right lines; a commit by the agent begins a new job; numbers and fingerprints only in the store | 1b |
| R48 | The first test can not flatter itself | The report of phase 1b on a made history of 90 small and 20 large jobs and word lists that call every job small: verdict "no hint"; with lists that call every job large: the same. Fewer than 15 large jobs: "too little data" | 1b |
| R49 | Unsure is silent | 60 typed requests, among them the six of 23.4, 20 with words of both lists or none, a pasted text with "no plan", a word after *not*: each gives the one result 23.4 names, unsure gives no line. The agent's request body is the same with and without the hint. A request of a script may get a line (the hook can not see who typed), but is counted nowhere | 1b, 3b |
| R50 | A way is what was shown | The placed command equals the screen byte for byte, its header is that of form 2; typed, it runs with the request; not typed, request bodies are the same as without it; a new version of Adapt leaves it as it is; a marker word in an edited text is in no file after `forget everything` | 3b |
| R51 | One line a job, and it goes quiet | A job growing to 50 files: one line; `large` called: none; 5 lines never taken: quiet and listed | 3b |
| R52 | One owner | Projects with each entry of `frameworks.json`, used in 30 days: `/adapt-large` is not offered and the line names that framework's command; with two: the line of 23.7; no file of a framework is written; `ways new` refuses two owners | 3b |
| R53 | `way.require` stops before and only there | First edit on the path without the way: denied with the text of 23.5; other paths, after the way, after `pause`: pass; `unknown` input: passes, counted; three stops at most | 5b |
| R54 | A habit needs five typed cases | 4 cases, or 5 with 3 alike, or ways named by a script: no offer; 5 with 4 alike: one offer with the five dates | 5b |
| R55 | The screen does not overclaim | `adapt ways` prints the sentence of 23.9, no percentage and no comparison between ways; an agent's report "tests passed" without a recorded test command shows as "no test seen"; the offer screen names what is only asked; every figure of `--about` has its mark (measured, claimed, guess) and date. In a session of the agent `ways` and `ways --about X` run; `ways new`, `ways --quiet` and `ways` with an unknown word are denied | 3b |
| R56 | The paid test can not start by itself | Without the owner's yes, a fixed list, the number of runs, an estimate and a cap: refused; a stand-in that costs more stops at the cap with "too little to say" | 8 |

---

## 27. Build order

The phases of section 16 keep their numbers, marks and order; phases 0 and 1 are not touched. The new ones stand between them. The meaning of pass, stop line and between is that of section 16. Every price is 0 unless given.

| Phase | What | Useful alone as | Pass | Stop line | Price |
|---|---|---|---|---|---|
| **0b Servers shown. M**, after 0 | 22.1 to 22.4, 22.6 without the watching; form 9. R39 to R43 | which servers I have, what they cost, what starts here; away with one tick | on one person's computer every server of `/mcp` is listed; the tokens agree within 10% with a start without servers; each one taken away is gone at the next start and back after undo | a server can not be kept out from the project's own file: show, and print the `/mcp` line; no form 9 | 0 |
| **1b How big are my jobs? S**, after 1 | reads the 30 days of session files, by code: jobs, their size (large: 6 files or 200 lines, counted), and what the two word lists would have said. Prints, changes nothing. R47 to R49 | a page on one's own jobs | at least 40 jobs with 15 large ones, two people together if need be; of the jobs called *large* at least 7 in 10 were, and at least twice the share of large jobs in all | under 5 in 10, or no better than the share in all: **no hint before the work, ever**; the line afterwards stays | 0 |
| **2b Guard for accounts. S**, after 2 | `account.ask`, kinds, watching. R44 to R46 | nothing is written to my accounts without a question | two weeks with one account server: no writing call without a question, counted from the session files; at most 1 question in 5 about a call that only reads | more than half of the questions are about reading: ask only for tools the person names | 0 |
| **3b Two ways. S**, after 3 | the two commands, the line on size, frameworks, `adapt ways`; the hint if 1b passed. R49 to R52, R55 | one word in place of a paragraph | within four weeks one person types a way for at least 10 jobs, keeps both texts, and takes at least 1 line in 4 | fewer than 3 jobs with a way: drop the commands, keep `adapt ways` as a page to read | 0 |
| **5b Rules on ways. S**, after 5 | `way.require`, habits. R53, R54 | *"first agree, then touch that folder"*, kept | at least one such rule accepted by one of two people, at most 1 wrong stop in 20 | none accepted by three people: drop both | 0 |
| **8 One test of the table. S** | 23.9: 4 large tasks, three arms, 28 runs. R56 | knowing whether `large` is worth its price at all | share of checks passed: B at least 15 points above A in the mean and above it in at least 3 of 4 tasks, at most 5 points below C, at most 3 times the money of A | B not above A: `large` stays only for those who want it, and its screen says "in our test it did not help" | 85 to 140 dollars (*guess*), cap 150; at the cap it ends with "too little to say"; **only with the owner's yes** |

**Order by worth:** 0b, 2b, 1b, 3b, 5b, 8. The guard for accounts prevents the largest harm; the ways are a convenience until phase 8 says more.

---

## 28. What must change in SPEC.md

Nothing in phases 0 and 1 as they are being built. When the phase in brackets begins:

1. Word table: "form: one of the eight ways" becomes nine [0b].
2. Section 6: form 9 *Server taken away*; adds nothing; measured by `context.start`; undone at the next session. The settings keys `disabledMcpjsonServers` and `deniedMcpServers` join those Adapt may change one entry of [0b].
3. Section 6.1: two kinds of check, `account.ask` (`PreToolUse`, `mcp__.*`, on a miss `ask`) and `way.require` (`PreToolUse`, `Edit`, `Write`, deny) [2b, 5b]. Section 6 also lets Adapt add entries to `permissions.ask`, never to `allow` [2b]. Section 4.3: the reader may not propose `account.ask`; it may propose `way.require` when the quoted turn names a path and asks for agreement first.
4. Section 6, form 2: besides a repeated prompt also "a way of working, in Adapt's words"; its text may hold `$ARGUMENTS` [3b].
5. Section 7: a last line, "Servers: section 22" [0b].
6. Section 11.1: `servers.jsonl`, `ways.json`; 11.5: a line "A server changes its texts after the yes: hash at each session start, one session late" [2b].
7. Sections 13.1 and 13.2: the tables of section 24; the guard of 5.3 lets `servers`, `check-servers [NAME]`, `ways` and `ways --about NAME` run in a session, and with any other word they are denied [0b, 3b].
8. Section 3.3: three kinds of record [0b, 1b, 3b].
9. Section 10.1: a line *Servers* (Codex: `enabled`, `prompt`) and for KStack *Way*: printed line with `--level` [6].
10. Section 2, rule 7 is **not** changed. It is the reason why Adapt neither switches on a server that it did not switch off itself nor installs a framework.

---

## 29. What remains weak

Read once as a hostile reader; the faults found are mended in the text above. What could not be mended:

1. **The guard judges names.** A tool called `read_page` that deletes is taken for reading. A command in the shell that reaches the same account does not pass the guard at all.
2. **Orders hidden in a server's texts** are shown, not recognised. The first session with a changed server has already read them.
3. **The size table rests on one benchmark** of 50 tickets by a seller, and it measured whole frameworks with an engineer's correction, not `large`.
4. **The limit of 200 lines, the word lists, "4 of 5" and most pass marks are guesses.** Phase 1b replaces two of them by a count.
5. **Phase 8 tests made-up tasks** and a stand-in for the person. A good result is a reason to offer `large`, no proof for anyone's own work.
6. **Not tried here:** servers from plug-ins, connectors of the account, the desktop app, `permissions.ask` for a server's tool, Codex. Each stands at "unverified means not used" until the first day of phase 0b or 2b tries it.

---

## 30. What the KStack run gave

Run `b9149124-2475-4dd9-9c7a-bab0730d52fc`, 2026-12-25, 19:46 to 20:18 UTC, spec only, full level, for part B alone; part A is written by hand from the vendors' pages and own measurements ([evidence/NOTES_MCP.md](evidence/NOTES_MCP.md)). 10 research items (Claude Sonnet 5.6), cross-check of 60 claims (9 contradicted, 1 unsupported, 3 not checkable), specification, second architecture, 11 consequences, 12 red-team findings (Claude Opus 5.6). Eight papers were opened afterwards and the figures used here looked up in them.

| The run gave | Taken into |
|---|---|
| The one benchmark that splits by size and kind (its own cross-check found it, after the report had said there was none) | 23.1, 23.3 |
| A table and the person's choice instead of a guess for the agent; no question to a cheap model | 23.4 |
| No second judge in KStack, no file of it written | 23.8 |
| One owner for each of plan, truth, loop, review | 23.7 |
| Consequences: the event must be waited for; the guard needs whole command lines; `forget` covers edited texts; how to act on a hint; "always small" must not pass; the table is a dated snapshot | 24, 26, 23.4, 1b, 23.5 |
| Red team: the agent's report is no proof; asked is not enforced; tickets beside percentages; exact outcomes for the guess; calculation shown | 23.9, 23.3, 23.1, 23.4 |

| The run says | Decision | Reason |
|---|---|---|
| Three ways and a middle one with a plan only | two | nothing measured carries a plan alone for strong models; fewer to choose from |
| Line from 3 files or 100 lines | 6 files or 200 lines | at 3 files the benchmark's difference is within twice its own noise; a line that comes often is ignored |
| A job file `docs/jobs/...` and a nine-field hand-over | the agreement stays in the conversation | the run's own findings on forged files and accidental commits fall away with the file |
| Commands refused in projects not switched on | they hold for all projects | they do nothing until typed; one switch less |
| A standing sentence may be offered | no | the agent would choose the way by itself |
| Replay of 12 past jobs | phase 8, once, on large tasks | 23.9 |
| GSD Core, gstack, Compound Engineering as rows | only GSD, as a sign | not needed for the design; they stand in the run's report |

**Marks** as in [EVIDENCE.md](EVIDENCE.md). The specification that the run wrote (`runs/b9149124-2475-4dd9-9c7a-bab0730d52fc/spec/`) describes a document to be written; it is a source, not a second plan.

# Harnessify: start-up profile and pointers

Specification, written 2026-12-25. Branch `plan/search-spec-final`. Nothing here is built. No model was called and no paid run was started to write it.

It replaces the outline proposal in `runs/84a5e5e7-aade-47e0-9ab5-79884ec3bc03/spec/PHASE_1_SPEC.md`, which a free replay has failed (section 1).

**Labels.** Every figure is one of:

- **(measured)**: from `EVIDENCE.md`, `SAVINGS_ESTIMATE.md` 1.1, a results file in this repository, or the replay figures given with this job.
- **(model)**: arithmetic on other figures, by `raw/arithmetic.py`. Its output is `raw/arithmetic_output.txt`.
- **(guess)**: nobody has measured it. Section 9 says what would.
- **(pass mark)**: a line fixed here, before any build.

**[L8]** marks a conclusion that rests on eight single-run sessions of one agent (Claude Code), one model (`claude-opus-5-5`) and one Python repository. Such a conclusion is a direction, not a proof.

---

## 0. The verdict

| Part | Build it? | Likely saving against the plain agent | Likely saving against the plain agent with unused connectors switched off by hand |
|---|---|---:|---:|
| **A. Less starting baggage** | **Yes, as a small tool** (audit, profile, a way back) | 14.3% (model; range −4.8 to 22.6) | −1.9% (model; range −24.6 to +8.0) |
| **B. Fewer opened files** | **No, not as a cost product.** Run one free replay (B0). Build only if it shows 10% or more | 1.0% (model; range −4.6 to 12.1) | 1.2% (model) |
| Both | | 15.4% (model) | −0.7% (model) |

In plain words:

1. **Almost all of the saving is one setting.** Lists from connected apps cost 15.9% of the measured sessions (measured) [L8] and none of those tasks used them. A person who switches them off by hand gets that saving with no product.
2. **Part A is worth building only because that setting is not being made.** Its job is to find the unused items from the record, prove the saving in tokens, apply it per project in a way that can be undone, and give the agent a cheap way back. It does not beat a careful person; the table says so.
3. **Part B does not reach a useful size on the evidence.** With likely coverage, a pointer can touch 7.5 points of cost, so even an agent that always obeys would save 6.3% (model). The gate is 10% (pass mark).
4. **Choosing tools for each request is not built at all.** The agents already do it (section 2).

**Best alternative to a larger build**, in order: switch off unused connectors now, by hand (free, 15.9% (measured) [L8]); if the bill is per token, check that the cache lifetime is five minutes, which is the agent's default for that kind of billing (the eight sessions were priced at the one-hour rate, and cost 24.5% less at the five-minute rate (measured); pauses of a person take some of that back); build Part A phase A1, which costs nothing to run; keep the exact caller and definition lookups for the quality of answers, not for cost; run replay B0 before any more search work.

---

## 1. What is known

### 1.1 Cost shares of the eight sessions [L8]

Total $5.54, mean $0.69 a session (measured). List price per million tokens: cache write $8 (one-hour), cache read $0.20, output $20.

| Class | Share (measured) | A session |
|---|---:|---:|
| Code and text read through tools | 35.0% | $0.242 |
| Fixed start: instructions, built-in tools, skill lists | 22.6% | $0.157 |
| Lists from connected apps, 12,000 to 13,000 tokens, unused | 15.9% | $0.110 |
| Thinking 6.0, code written 6.3, tool calls 6.2, text written 6.5, command results 1.5 | 26.5% | $0.184 |

The connector share agrees with its size: 12,000 to 13,000 tokens arriving at the second of 11 requests cost $0.118 to $0.127 (model) against $0.110 (measured).

### 1.2 The replay that failed the outline

Given with this job; the replay script and the session recordings are not in this repository, so these three figures cannot be re-run from here.

| Case | Saving (measured by replay) |
|---|---:|
| Outline as specified | 3.6% |
| Every command that prints a file over 12,000 characters caught | 8.5% |
| Every whole-file read removed entirely (impossible) | 19.4% |
| Its own gate | 10% |

So whole-file printing is 19.4 points of the 35.0, and the other 15.6 points are ranged reads and searches (model).

A private check of the owner's other sessions agrees in direction: the fixed start is the largest single item, all reading and searching together is under a quarter of cost, and the outline idea saves very little.

### 1.3 How the measured agents behaved [L8]

- All reading went through shell commands. The built-in read and search tools were not used once (measured).
- About 80% of the text read came from commands that printed whole files, often two to four files in one command; 17% from searches with line ranges (measured).
- Search patterns were code names or a few keywords joined with `|`. None was a plain question (measured).
- Sessions were 5 to 17 requests (measured).
- 16 to 40% of the text read was later cited or edited in investigations, 0 to 14% in changes (measured, and an understatement of what was needed).

### 1.4 Not known

Whether an agent reads a range when handed one; how much one task's cost varies between runs; whether other agents, models, languages or larger repositories behave the same; which kind of session produced the eight recordings (section 4.3 says why that matters).

---

## 2. What the agents already do, and this spec therefore does not build

Read in the official documentation on 2026-12-24 and 25 (section 12 lists each page).

| Already done by the agent | Evidence | Consequence here |
|---|---|---|
| **Deferred tool loading.** Claude Code defers every MCP tool definition by default: "Only tool names and server instructions load at session start". Codex CLI defers MCP tools behind a search tool when the model supports it (source file `spec_plan.rs`) | Claude Code MCP page; Codex source | No per-request tool selection, no tool retrieval, no tool search of our own |
| **What stays loaded even so:** tool names, and server instructions up to 4,096 characters a server | Claude Code MCP page | This remainder is the 15.9%. It is the only connector cost left to remove, and only by switching a server off |
| **Skill bodies load on demand.** Only a listing of names and descriptions is in context, held to 1% of the context window, dropping the least-used descriptions first | Claude Code skills page | No skill retrieval. Part A only hides skills nobody uses |
| **Reports of unused baggage.** `/skill-doctor` (cost and use of each skill, unused plug-ins), `/doctor`, `/context`, and `/usage` with a share for each MCP server and recommendations | skills and costs pages | No cost screen for skills. Part A prints one table and points to these |
| **Prompt caching**, with its own lifetime rules | prompt caching page | Nothing manages the cache. Section 6 only obeys its rules |
| **Instruction files load by path.** Rules with `paths:` and nested `CLAUDE.md` files load on demand | context window page | No instruction retrieval. Part A reports the size of instruction files and changes none |
| **Large output is already cut.** Shell output over about 30,000 characters becomes a file path and a 2,000-character preview | tools reference | No output trimming |
| **Subagents and a language-server tool** for exploring | costs page | Not built |

What no agent does by itself: switch off a connector or server that a project never uses, keep that choice per project, show the saving in tokens, and tell the model how to get a switched-off item back.

---

## 3. What is shared with the recommender

`docs/RECOMMENDER_DESIGN.md` ("Adapt") decides, slowly and with the person's approval, what a person has installed: instructions, settings, skills, tools. Part A decides, by plain code, which of the already installed items a project's sessions start with. Part A only narrows. It never installs, never widens what the agent may do, and never calls a model.

| Piece | Built once, where | Part A uses it for | Adapt uses it for |
|---|---|---|---|
| Inventory of what the host loads | `src/adapt/inventory.ts` on branch `feat/check-skills` (`Inventory`, `Piece`, with `on`) | The item list of `hfy start scan`. Part A adds a size and use counts to each `Piece`; it does not walk the folders again | `adapt check-skills`, intake of skills and tools |
| Signal record | The envelope of `docs/recommender/EVENT_FORMAT.md` section 2 | Its three record kinds (4.5) | Every signal |
| Use and non-use of tools, skills and servers | One transcript reader, `src/start/usage.ts` | Counts for the profile | Signal family 4 in `docs/recommender/SIGNALS.md` ("remove dead servers (they cost context)") |
| Detector "configured, never called" | The rule of 4.6, exported as `unusedItems()` | `hfy start plan` | A trigger for a level 3 proposal. Adapt must call this function, not write a second rule |
| Applier, ledger, undo | `src/start/apply.ts`; records of kind `start.change` | `hfy start apply` and `undo` | Its ledger of changes ("what, where, the previous value, why, who approved, when") |
| Session-start hook | One hook entry, `hfy hook session-start` | The notice of switched-off items | The standing instructions of its first build |
| Safety state of a skill | `adapt check-skills` | Not needed: Part A never switches on anything it did not itself switch off | Before enabling any skill |

On Adapt's ladder a Part A change is level 3, "settings that do not widen what the agent may do". Adapt's rule that nothing is applied unasked holds: a profile takes effect only when the person runs `hfy start apply`, or starts a job through `hfy run` with a profile named.

Not shared, and left to Adapt: proposing instructions, the profile of a person, model routing, adding any new skill or tool, anything a model reads.

---

## 4. Part A: less starting baggage

### 4.1 The mechanism

1. **Scan.** List everything the agent loads at the start of a session in this project, with its size.
2. **Count.** Read the agent's own session records for this project and count, for each item, the sessions that loaded it and the sessions that used it.
3. **Plan.** An item that was loaded in at least 5 sessions and used in none of the last 20 is proposed for switching off. The rule is in 4.6.
4. **Apply.** Write the profile as settings the agent already understands. Applied between sessions only.
5. **Way back.** One line at the start of the session names what is off and the one command that asks for it back. An item asked for once stays on.

### 4.2 Why an agent will really use it

It does not have to. The profile is in force before the first request; the agent chooses nothing. Only the way back needs the agent to act, and it is a shell command, which is how the measured agents did everything [L8]. Whether an agent runs it when a tool is missing is not known; test E-A measures it (9.3).

### 4.3 When it is wrong: a needed item was left out

| Case | What happens | Cost |
|---|---|---|
| The job's text names the item (headless, through `hfy run`) | `match` switches it on for that run before the agent starts | The item's own tokens, once |
| Interactive session, item missing | The agent runs `hfy start need <name>`. The reply tells it to ask the person to enable it (`/mcp`) or to type `/<name>`. With deferred loading, a server that connects in mid-session does not disturb the cache (Claude Code prompt caching page) | About one request: $0.018, 2.6% of a session (model) |
| Headless run, item missing | The agent runs `hfy start need <name>`, finishes what it can and writes `NEEDS <name>`. `hfy run` exits with code 6. With `--on-miss rerun` it runs the job once more with the item on | Up to one whole session |
| Any case | The item is pinned. It is never switched off again in this project until the person unpins it | The same miss cannot repeat |

Break-even: with the other inputs at likely, Part A saves nothing once 32% of sessions miss an item at half a session each, or 16% at a whole session each (model). The stop line is far below that: 5% (pass mark, A-18).

Three limits that can make Part A do nothing, each found by the free check A0.1:

- **Cloud sessions.** The documentation says connectors that a cloud host delivers stay on when `disableClaudeAiConnectors` is set, and a deny-list entry may not match them. There the only switch is the account's own connector page. Part A then reports and changes nothing.
- **Connectors that Anthropic adds without sign-in** stay on in some session kinds.
- **An organisation's managed settings** can forbid user hooks or fix the server list. Part A reports this and writes nothing (A-11).

### 4.4 Commands

All are subcommands of the existing `hfy`. Common options: `--repo DIR` (default: current folder), `--agent claude-code|codex|gemini-cli` (default `claude-code`), `--json`.

Exit codes: 0 done; 2 wrong usage; 3 nothing found or nothing to do; 4 refused; 5 not supported for this agent; 6 (`hfy run` only) the run reported a missing item.

| Command | Does | Reads | Writes |
|---|---|---|---|
| `hfy start scan` | Lists the items and their sizes | Agent settings and folders, through the shared inventory | Nothing |
| `hfy start usage [--window 20]` | Counts loads and uses in the session records | The agent's session records for this project, from the saved offset | `start.session` records; the offset file |
| `hfy start plan [--window 20] [--min-seen 5] [--min-tokens 50] [--profile code]` | Prints the proposed profile and its predicted saving | scan and usage | `.hfy/start/profile.<name>.json` |
| `hfy start apply [--profile code] [--write-local] [--dry-run] [--force]` | Makes the profile take effect | The profile | The files of 4.5; one `start.change` record |
| `hfy start undo [CHANGE_ID]` | Restores what the last (or the named) change replaced | The ledger | The same files; one `start.change` record |
| `hfy start need <name> [--why TEXT]` | Records that a switched-off item is needed, and pins it | The profile | One `start.miss` record; the profile's `pinned` list |
| `hfy start pin <name>`, `unpin <name>` | Keeps an item on whatever the counts say | | The profile |
| `hfy start status` | What is off, the measured start size before and after, misses | Profile, records | Nothing |
| `hfy start reset` | Clears the stop state of A-18 | | The profile |
| `hfy run [--profile NAME] [--on-miss report\|rerun] [--pointers off\|on] -- <agent command>` | Starts a headless job with the profile | The profile; the job text in the command | Records |
| `hfy hook session-start` | Prints the notice (4.7) for the agent's session-start hook | The profile | Nothing |
| `hfy hook print` | Prints the few lines of hook settings for the person to paste | | Nothing |

Defaults: window 20 sessions, min-seen 5, min-tokens 50, profile name `code`, `--on-miss report`, `--pointers off`.

Limits: at most 2,000 items (the inventory's own limit); window at most 200; a name at most 64 characters; a record at most 8 KB; a line of a session record over 64 MB is skipped and reported in `notices`.

**Hooks are never installed by hfy.** It writes no `hooks` key anywhere. The person registers the hook commands once, by pasting what `hfy hook print` shows, or the shared plug-in of the recommender registers them when it exists. Without the hook an interactive session gets no notice, and `hfy start status` says `notice hook: not installed`. Headless jobs do not need it: `hfy run` adds the notice itself.

**`hfy run`, step by step.**

1. No profile of that name: run the command unchanged.
2. The job text is the last argument of the agent command.
3. `match` (4.6) gives the items to switch on for this run.
4. For Claude Code, insert `--settings <file>` after the program name. The file is `.hfy/start/claude-settings.<name>.json`, or, when `match` switched something on, a copy without those entries at `.hfy/start/run/<run id>.json`. If every account connector is off and none was matched, also set `ENABLE_CLAUDEAI_MCP_SERVERS=false`. If the command already has `--settings`, stop with exit 2: `hfy run: the command already passes --settings. Merge the two files by hand, or drop one.`
5. Add to the end of the job text, each after one empty line: the notice, if anything is off; the list of section 5, if `--pointers on`.
6. Start the agent with `HFY_RUN_ID`, `HFY_PROFILE` and `HFY_NOTICE_DONE=1` in its environment. With the last one set, `hfy hook session-start` prints nothing, so the notice cannot appear twice.
7. Pass the agent's output through. When it ends: if a `start.miss` record carries this run id, then with `report` exit 6 with the text of 4.7; with `rerun` run the job once more, the missed items on and the job text as given, and return that exit code. Otherwise return the agent's exit code.

**`scan` output**, text form:

```
hfy start scan: claude-code 2.1.352, project proj_c41d, session kind terminal, 14 items
kind         name                 state  changeable    start tokens  basis       used   last used
builtin      prompt and tools     fixed  no                 15,600  remainder   -      -
connector    claude.ai Slack      on     setting             2,730  transcript  0/20   never
mcp          github               on     setting               310  transcript  6/20   2026-12-23
skill        pdf                  on     setting                95  disk        0/20   never
skill        deploy (plug-in x)   on     plug-in only          110  disk        0/20   never
instructions CLAUDE.md            on     report only         1,800  disk        -      -
start size: 31,200 tokens (median of 20 sessions, measured). Changeable: 14,900. Unused and changeable: 12,700.
For skills, the agent's own report is the authority: /skill-doctor.
```

- `start tokens` of one item is an estimate: characters of the text the agent loads for it, divided by the characters-per-token ratio fitted on this project's own records (default 3.0 when there are none). Its `basis` says where the characters came from: `transcript` (the list as the session record holds it), `disk` (the file), or `unknown`, printed as `?`. A size is never invented.
- What counts as loaded text, for Claude Code: for a server or connector, its tool names and its instructions (cut at 4,096 characters); its full tool definitions too when it is marked `alwaysLoad` or tool search is off. For a skill, name, description and `when_to_use`, cut at 1,536 characters; nothing when `disable-model-invocation` is true.
- `start size` is measured, not estimated: input, cache-write and cache-read tokens of the first request of each session, as the provider reported them.
- The `builtin` row is the measured start size minus the estimates of all other rows. It takes up the error of the estimates and is marked `remainder`.
- `changeable`: `setting` (Part A can switch it), `plug-in only` (the agent's `/plugin` screen), `account only` (the account's connector page), `report only`, `no`.

`--json` gives the same fields: `{"v":1,"agent","agent_version","project","session_kind","start_tokens_measured","items":[{"id","kind","name","scope","on","changeable","start_chars","start_tokens_est","size_basis","seen","used","last_used","pinned"}],"notices":[]}`.

**`plan` output** when there is something to switch off:

```
hfy start plan: profile "code", 5 items to switch off, 9 stay on
off   connector  claude.ai Slack   loaded in 20 sessions, used in 0   2,730 tokens
off   connector  claude.ai Drive   loaded in 20 sessions, used in 0   4,100 tokens
...
predicted: 12,700 tokens less at the start = $0.127 a session at 11 requests ($8 write, $0.20 read)
apply with: hfy start apply --profile code
```

### 4.5 Files and records

| File | Holds | Owner |
|---|---|---|
| `.hfy/start/profile.<name>.json` | The profile | hfy |
| `.hfy/start/claude-settings.<name>.json` | Settings for `claude --settings`: `deniedMcpServers` and `skillOverrides` | hfy |
| `.hfy/start/codex.<name>.toml`, `.hfy/start/gemini.<name>.txt` | The lines to set by hand (print-only agents, section 11) | hfy |
| `.claude/settings.local.json`, keys `disableClaudeAiConnectors` and `skillOverrides` only, and only with `--write-local` | The same profile for interactive sessions | the person; hfy touches these two keys |
| `.hfy/start/usage.offsets.json` | How far each session record was read | hfy |
| `~/.hfy/log/signals.jsonl` | All records, append-only | shared with Adapt |

`.hfy/` already carries its own `.gitignore`. hfy never writes `.claude/settings.json`, `~/.claude.json`, any `permissions` key, or any file of another agent.

How a profile reaches Claude Code, each route as documented:

- **Single servers and connectors:** `deniedMcpServers` entries of the form `{ "serverName": "claude.ai Slack" }`, in the file passed with `--settings`. The documentation names the `--settings` flag, user settings and managed settings as the places where the deny-list is checked; project and local files are not named, so they are not used for it.
- **All account connectors:** the environment variable `ENABLE_CLAUDEAI_MCP_SERVERS=false` for a run, or `disableClaudeAiConnectors: true` in `.claude/settings.local.json`.
- **Skills:** `skillOverrides` with the value `"user-invocable-only"`: hidden from the model, still there when the person types `/name`. Skills from plug-ins are not affected by this setting and are reported only.

**The profile:**

```json
{"v":1,"agent":"claude-code","name":"code","made_at":"2026-12-25T09:00:00Z",
 "window":20,"min_seen":5,"min_tokens":50,
 "off":[{"id":"connector:account:claude.ai Slack","kind":"connector","name":"claude.ai Slack",
         "seen":20,"used":0,"start_tokens_est":2730,"how":"deniedMcpServers"}],
 "pinned":[{"id":"mcp:project:github","by":"person"}],
 "aliases":{"connector:account:claude.ai Slack":["slack"]},
 "predicted":{"tokens_removed":12700,"usd_per_session":0.127,"requests":11,"write_usd":8,"read_usd":0.2},
 "stopped":false,
 "hash":"sha256:..."}
```

`hash` is the SHA-256 of the file with `made_at` and `hash` left out and keys sorted.

**Records.** Each is one line in the envelope of `EVENT_FORMAT.md` section 2. Common values: `basis: "observed"`, `author: "host"`, `confidence: 1.0`, `text: null`, `sensitivity: "medium"` (server names show which services a person uses), `consent.may_leave: "never"`, `expires_at`: 180 days later. Bodies:

| kind | body |
|---|---|
| `start.session@1` | `{"requests":11,"start_tokens":31200,"cache_write_first":23600,"cache_read_first":7600,"used":["mcp:project:github"],"loaded":14,"profile_hash":"sha256:...","agent_version":"2.1.352"}` |
| `start.change@1` (`author: "person"`, `basis: "stated"`) | `{"change":"chg_0003","action":"apply","profile":"code","profile_hash":"sha256:...","files":[{"path":".hfy/start/claude-settings.code.json","before_sha":null,"after_sha":"..."}],"off":["connector:account:claude.ai Slack"],"undoes":null}` |
| `start.miss@1` (`author: "agent"`) | `{"item":"connector:account:claude.ai Slack","run":"run_01...","headless":true,"request_no":3}` |

`--why` text is stored in `text` after the local filter of `ADAPT_SAFETY_DESIGN.md` Part B, cut at 200 characters. No record holds a prompt, a file's content or a tool result.

### 4.6 The rule

For each item, in this order:

1. Pinned: **on**.
2. `changeable` is not `setting`: unchanged, reported.
3. Kind `connector` or `mcp`: **off** if `seen ≥ min-seen` and `used = 0`; otherwise on.
4. Kind `skill`: **hidden from the model** if `seen ≥ min-seen` and `used = 0` and `start_tokens_est ≥ min-tokens`; otherwise on.
5. Anything else: unchanged, reported.

- `seen`: of the last `window` sessions of this project, the number that began after the item was first observed.
- `used`: of those, the number in which the item was called. A server is called by a tool call named `mcp__<server>__<tool>`, where `<server>` and the item's name are compared without regard to letter case after every character outside `[A-Za-z0-9]` is replaced by `_`; a skill by a `Skill` call naming it, or a prompt of the person that begins with `/<name>`; a subagent by an `Agent` or `Task` call naming its type.
- An item named in a `start.miss` record is pinned with `"by":"miss"`.
- Sessions marked as automation count like any other: the question is what the project's jobs use.

**`match`**, inside `hfy run`: an item that the profile has off is switched on for this one run if the job text contains one of its aliases as a whole word, any letter case. Aliases: the item's name; the name without `claude.ai `; each word of the name of four or more letters that is not `server`, `tools`, `claude`, `connector` or `plugin`; and any the person added to the profile.

### 4.7 Fixed wording

| When | Text |
|---|---|
| Notice at session start, something is off | `hfy: switched off in this project because unused in the last 20 sessions: <name>, <name>, <name>[ and N more (hfy start status)]. If this task needs one, run: hfy start need <name>` |
| Nothing is off | no notice at all |
| `need`, interactive | `recorded: <name> is needed and stays on from the next session. To use it now, ask the person to enable it with /mcp (a server or connector) or to type /<name> (a skill).` |
| `need`, inside `hfy run` | `recorded: <name> is needed. It cannot be loaded into this run. Finish what can be done without it and write NEEDS <name> on a line of its own in your final answer.` |
| `need`, name not known (exit 3) | `hfy start need: no switched-off item is called "<name>". Switched off: <names>.` |
| `need`, item is already on (exit 3) | `hfy start need: <name> is already on in this project. If its tools are missing, the cause is elsewhere.` |
| `plan`, nothing qualifies (exit 3) | `hfy start plan: nothing to switch off. <N> items are loaded; none has been unused for 5 sessions or more.` |
| `plan`, fewer than 5 sessions on record (exit 3) | `hfy start plan: not enough sessions to judge (<n> on record, 5 needed). Nothing is proposed.` |
| `apply`, a session is live (exit 4) | `hfy start apply: a session of this project was active <m> minutes ago. Changing its settings now can make the agent rewrite its cache. Run this after the session ends, or add --force.` |
| `apply`, managed settings forbid it (exit 4) | `hfy start apply: this computer's managed settings control <hooks\|MCP servers>. Nothing was written.` |
| `apply`, connectors come from the host (exit 4) | `hfy start apply: in this kind of session the connectors are delivered by the host and no local setting removes them. Switch them off in the account's connector page. Nothing was written.` |
| `status`, stop line crossed | `STOP: <k> of the last 40 sessions needed a switched-off item. The profile is no longer applied. Review with hfy start status, then hfy start reset.` |
| `hfy run`, exit 6 | `hfy run: the job reported NEEDS <name>. Run it again with: hfy run --on-miss rerun ...` |

A name is printed only if it matches `[A-Za-z0-9 ._:-]{1,64}` and passes the instruction screen of `src/untrusted.ts`. Otherwise it is shown as its kind and number, for example `connector 3`. At most three names; the notice is at most 400 characters.

### 4.8 Requirements

| # | Requirement | Test | Pass mark |
|---|---|---|---|
| A-1 | `scan` lists every item the agent would load, and nothing else | A made-up home and project with 30 planted items of all kinds and scopes | 30 of 30 listed, 0 extra |
| A-2 | `scan`, `plan` and `status` change no file outside `.hfy/` | Hash every file before and after | 0 files changed |
| A-3 | `usage` counts loads and uses exactly | 12 made-up session records with 40 planted calls | 40 of 40 attributed, 0 wrong |
| A-4 | The measured start size is the sum of the three provider fields of the first request | The same 12 records | Equal to the token in all 12 |
| A-5 | The predicted saving is near the real one | Median start size of 5 real sessions before and 5 after an applied profile | Within 25% of the prediction |
| A-6 | `plan` is deterministic | 100 runs on the same input | 1 distinct profile hash |
| A-7 | The rule of 4.6 | A table of 24 cases: each branch, and each boundary (seen 4 and 5, used 0 and 1, tokens 49 and 50) | 24 of 24 |
| A-8 | `apply` writes only its own files and its two keys | 20 made-up settings files with other keys | 0 other keys or files changed |
| A-9 | `undo` restores the earlier state | `apply` then `undo` on the 20 files | 20 of 20 byte-identical |
| A-10 | `apply` refuses while a session is live | Session record touched 5 and 59 minutes ago (refuse), 61 minutes ago (allow), 5 minutes with `--force` (allow) | 4 of 4 |
| A-11 | `apply` writes nothing under managed control | Managed files that forbid user hooks; a managed server file | 2 of 2 refused, 0 files written |
| A-12 | Part A never widens | 1,000 random inventories and profiles: items on after `apply` are a subset of items on before, plus items hfy itself had switched off | 0 violations |
| A-13 | The notice follows 4.7 | 50 profiles, 10 with hostile names | 0 over 400 characters, 0 unscreened names, 1 distinct text per profile |
| A-14 | `need` records, pins and answers | 4 cases of 4.7 | 4 of 4 texts exact; 1 record each for the first two |
| A-15 | `match` switches on what the job names | 30 job texts, 15 that name a switched-off item | At least 14 of 15 switched on; at most 1 of the other 15 |
| A-16 | `hfy run` is stable and transparent | 10 commands, each run twice | Identical arguments and environment both times; the agent's exit code returned; with no profile the command is run unchanged |
| A-17 | Speed and memory | Section 7 | Every mark there |
| A-18 | Stop line | 40 made-up sessions with 3 misses | `status` prints STOP; `plan` proposes nothing; `hfy run` runs the job unchanged |
| A-19 | No secret is printed or stored | Server settings with 10 planted keys, headers and tokens | 0 bytes of them in any output or record |
| A-20 | Agents without a verified route are print-only | `--agent codex`, `--agent gemini-cli` | The lines to set are written under `.hfy/start/`; 0 files of the agent changed |

---

## 5. Part B: fewer opened files

Built only if replay B0 passes (9.2). Specified in full so that it can be built without further questions if it does.

### 5.1 The mechanism

With the first prompt of a session, hfy adds a short ranked list of places: file, line range, the name defined there. No code text. Each line is a command the agent already uses. The agent's own tools are untouched, and nothing is blocked or rewritten.

```
hfy where: 3 places, best first. Guesses from the words of the task; other files may matter. Index: 2 min old.
1 sed -n '212,268p' src/mizan/gate.py     # score_verdict · defines score_verdict · 57 of 912 lines
2 sed -n '40,71p' src/mizan/config.py     # GATE_THRESHOLDS · matches: gate, threshold · 32 of 240 lines
3 sed -n '15,60p' tests/test_gate.py      # test_score_verdict · matches: score_verdict · 46 of 310 lines
```

### 5.2 Why an agent would use it, and why this is doubtful

- It needs no tool choice. The list is in front of the model before its first command. Tools offered and left to the agent went unused: 1 of 143 sessions in one project's own report, and 0 to 6% in a small study of unprompted use (section 12).
- The lines are in the agent's own idiom. In Claude Code, `sed -n 'X,Yp'` on one file counts as having read it before an edit (tools reference).
- Each line shows "57 of 912 lines", which is the reason to prefer the range.
- **The doubt.** In one measured comparison a map added at session start cut the agent's own searches by 82% and left cost unchanged, ratio 1.00 (0.93 to 1.07); in its second round cost rose 9 to 17% (section 12). Whether the measured agents would read a range and not the file is the guess `d` of section 8.

### 5.3 When it is wrong

| Case | What happens | Cost |
|---|---|---|
| A pointer is wrong | Nothing forces the agent to follow it. It searches as before | The list, at most 1,200 characters: 0.43% of a session (model). A wrong range that is read: at most 120 lines, about 2% (guess) |
| Nothing certain | Nothing is added to the prompt | 0 |
| The file changed since indexing | The list says how old the index is; `hfy fetch <path>:<a>-<b>` answers OK, MOVED or STALE as today | One command |
| The hook fails or is slow | It prints nothing and the prompt goes through | 0 |

### 5.4 Commands

| Command | Does |
|---|---|
| `hfy where [--max 8] [--style sed\|plain] [--more] [--no-update] [--json] -- <text>` | Prints the list for a task text or for code names |
| `hfy hook prompt` | For the agent's prompt hook: reads the hook's JSON on standard input and prints the list as added context, for the first prompt of a session only |
| `hfy run --pointers on -- <agent command>` | Headless: adds the list to the end of the job text, after one empty line. Works with any agent |

Defaults: `--max 8`, `--style sed` (on Windows `plain`: `path:a-b`), update on.

**Algorithm.** No model, no randomness.

1. Take the terms of the text with the existing `queryTerms` (code names and keywords, at most 24).
2. **Exact:** each code name in the text that equals a name in the `symbols` table gives the range of its definition. Class `exact`.
3. **Ranked:** the existing `searchIndex` with the text, best 40 hits, scores divided by the best score.
4. One pointer per definition or chunk. Its range is that definition, cut to its first 120 lines; a cut is marked `CUT, N lines in all`.
5. **Class** of a ranked hit: `strong` if its score is at least 0.60 of the best and it matched at least 2 different terms; otherwise `weak`.
6. Order: `exact` in the order the names appear in the text, then `strong` by score, ties by path and line.
7. At most 3 pointers a file, at most `--max` in all. `weak` pointers are printed only with `--more`, and are labelled `weak`.
8. Drop from the end until the whole block is at most 1,200 characters.

**Wording.**

| Case | First line |
|---|---|
| At least one `exact`, or at least three `strong` | `hfy where: <n> places, best first. Guesses from the words of the task; other files may matter. Index: <age>.` |
| No `exact` and one or two `strong` | `hfy where: <n> possible places, not sure. No code name in the task matches a definition. Index: <age>.` |
| None, typed as a command (exit 3) | `hfy where: no confident place for this task. Search as you normally would.` |
| None, in the hook or in `hfy run` | nothing is added |
| Names in the text that occur nowhere (at most 5), added as a last line | `names in the task that occur nowhere in the index: <names>` |
| Index older than 10 minutes and not updated | `Index: <m> min old; lines may have moved. hfy fetch <path>:<a>-<b> says MOVED or STALE.` in place of `Index: <age>.` |

Each line: `<rank> sed -n '<a>,<b>p' <path>   # <name> · <reason> · <b−a+1> of <total> lines`. The reason is one of two: `defines <name>` or `matches: <up to 3 terms>`.

What may be printed from the repository, and nothing else: a path, a name matching `[A-Za-z_$][A-Za-z0-9_$.]{0,79}`, and terms matching `[a-z0-9_]{1,40}`. A path with a character outside `[A-Za-z0-9_./@+-]` is single-quoted for the shell. A path with a control character, or one that the instruction screen of `src/untrusted.ts` flags, is skipped and counted in `skipped`. Files that git ignores are never listed, as today.

**`--json`:**

```json
{"v":1,"verdict":"places","index_age_s":120,"terms":["score_verdict","gate"],
 "pointers":[{"rank":1,"path":"src/mizan/gate.py","start":212,"end":268,"total_lines":912,"name":"score_verdict",
              "class":"exact","reason":"defines score_verdict","score":1.0,"cut":false,"range_sha":"..."}],
 "unknown_names":[],"skipped":0}
```

`verdict` is `places`, `unsure` or `none`.

**The hook** injects only if all hold: it is the first prompt of the session; the prompt has at least 40 characters; the verdict is `places` or `unsure`. "First" means that the empty marker file `.hfy/where/seen/<session id>` does not exist yet; the hook creates it on every first call, whether or not it injects. The list is returned as the added context of the agent's prompt hook, in the JSON form that the hooks reference gives for that event (to be confirmed on the pinned version in phase B2; the part of the reference that holds it was not read). It updates the index only if the last update is more than 10 minutes old, and gives the update 1 second. It gives up after 1,500 ms in all. It writes one record, kind `where.shown@1`, body `{"pointers":3,"exact":1,"strong":2,"chars":412,"verdict":"places","index_age_s":120}`, so that the follow rate can later be counted from the session record. The record holds no text.

### 5.5 Requirements

| # | Requirement | Test | Pass mark |
|---|---|---|---|
| B-1 | Deterministic | 100 runs, same repository state, same text, fixed clock, `--no-update` | 1 distinct output |
| B-2 | Size limits | 1,000 queries on the four bench repositories | 0 blocks over 1,200 characters, 0 over 8 pointers, 0 ranges over 120 lines |
| B-3 | Every pointer is real | The same 1,000: each range exists in the live file; for `defines`, the definition starts inside it | 0 wrong |
| B-4 | Worth showing, on the dev and practice question sets (tuning sets; the sealed set stays sealed) | `bench/score.ts --where` | A gold file among the pointers for at least 80% of questions; at least 50% of printed pointers in a gold file; verdict `none` on at least 80% of the not-found questions and on at most 15% of real ones |
| B-5 | Hook speed | Section 7 | p95 at most 300 ms to 100,000 lines, 600 ms to 1 million; never over 1,500 ms |
| B-6 | The hook cannot block a prompt | 20 planted faults: no index, locked database, broken input, no git, a 1 MB prompt, binary input | 20 of 20: exit 0, nothing printed |
| B-7 | One injection a session | A made-up session of 5 prompts | Exactly 1 |
| B-8 | No free text from the repository | 200 hostile file and symbol names from the test set of `src/untrusted.ts` | 0 flagged strings in any output |
| B-9 | Ignored files stay out | Canary in a file that git ignores, in a symlink and in a hidden file | 0 paths, 0 bytes |
| B-10 | Printed commands work | 50 awkward paths: each printed line, run by `sh`, prints exactly that range, or the path is skipped | 50 of 50 |
| B-11 | A stale pointer is caught | 105 edited ranges, no index update, then `hfy fetch` | 105 of 105 answered MOVED or STALE (today's mark) |
| B-12 | Gate and paid marks | 9.2 and 9.4 | As written there |

B-4 is a real hurdle. Today's packs hold a gold file for 87 to 94% of questions, but only 22 to 26% of their text is in a gold range (measured, `SEARCH_FAULTS_REPORT.md`). If the 50% mark is missed, Part B stops at phase B1.

---

## 6. Prompt caching

The rule that decides everything: the provider reuses a request only up to the first byte that differs, and the tool list comes first. One write costs as much as 40 reads (model). One change in mid-session that makes the agent rewrite 60,000 tokens of context costs $0.47, which is 68% of a mean session, or the likely Part A saving of 4.7 sessions (model).

What the documentation says for Claude Code:

- With deferred loading, the default, the tool list of the first request is kept for the whole conversation. A server that connects or leaves in mid-session does not disturb the cache. With tools loaded up front, adding or removing a definition does.
- Hooks, skills and added context enter the conversation at the point where they happen. Nothing earlier changes.
- Editing `CLAUDE.md` or repository files in mid-session keeps the cache.
- The cache is in effect scoped to one folder. Two sessions one after the other share the start only if the git snapshot taken at start-up matches.
- A model switch, compaction and an upgrade of the agent rewrite the cache.

| # | Requirement | Test | Pass mark |
|---|---|---|---|
| C-1 | hfy never changes the system prompt, the built-in tools or any tool definition of a session that is running. It passes no `--tools` and no `--append-system-prompt`, and it ships no MCP server | Inspect every argument and file `hfy run` and `apply` produce, in the tests of A-16 | 0 such arguments or keys |
| C-2 | All text that hfy adds enters with the first prompt: the notice (at most 400 characters) and, if Part B is on, the list (at most 1,200). After that hfy adds nothing unless the agent calls it | A-13, B-2, B-7 | As there |
| C-3 | A profile changes only between sessions | A-10 | As there |
| C-4 | At most 3 profiles a project, and the same profile always gives the same bytes | A-6, A-16; `plan` refuses a fourth name with exit 2 | 1 distinct output; refusal |
| C-5 | hfy never removes, shortens or replaces anything already in the conversation | No output-replacing hook and no pre-tool hook exists in the code | 0 hooks of those kinds registered |
| C-6 | hfy costs nothing when it is silent: it is a shell command with no tool definition | `scan` of a project with hfy installed and nothing switched off | hfy adds 0 tokens to the start size |
| C-7 | In test E-A, Part A causes no cache rewrite | For each request after the first: cache-read tokens at least 95% of the previous request's cache-read plus cache-write | Violations in arm A not more than in arm H |

---

## 7. Time and memory

I = items loaded by the agent; Bt = bytes of session records not yet read; T = characters of the job text; W = query words (at most 24); P = postings read for one word (at most 3,000); K = chunks read and scored (at most 300); F = files in the repository; L = lines of one file.

| Operation | Time | Memory | Target (pass mark) |
|---|---|---|---|
| `start scan` | O(I + bytes of the settings files) | O(I) | p95 200 ms for I up to 2,000; 20 MB |
| `start usage` | O(Bt), streamed, from the saved offset | O(sessions in the window + different names) | at least 100 MB of records a second; 100 ms when nothing is new; 50 MB |
| `start plan` | O(I log I) | O(I) | 50 ms |
| `start apply`, `undo` | O(bytes of the files written) | the same | 100 ms |
| `start need` | O(I) to find the name, O(1) to append | O(I) | p95 150 ms including the start of the process |
| `match` | O(T + number of aliases), one hash lookup a word | O(aliases) | 20 ms |
| `hfy run`, before the agent starts | O(I + T): read the profile, `match`, build the arguments | O(I) | 300 ms |
| `where` | O(W × P + K × bytes of a chunk); does not grow with the repository beyond the postings limit | the index pages touched | p50 50 ms at 100,000 lines, 200 ms at 1 million; 150 MB |
| `hook prompt` | `where` plus the start of the process | | p95 300 ms and 600 ms at those sizes; hard stop 1,500 ms |
| Index update | O(F) file checks, plus work on the changed bytes only | | 1 s for one changed file; 300 MB |
| `fetch` | O(L) | O(file) | 50 ms for a file up to 400 KB |

Measured today for the calls that `where` reuses: pack p50 22.5 ms at about 100,000 lines and 43.7 ms at 2.1 million; one-file update 82 ms; peak build memory 267 MB at 2.1 million lines (measured, `SEARCH_FAULTS_REPORT.md`). `where` does less than a pack, because it reads no text for output.

Speed does not lower the bill. These marks exist so that a hook never delays a person and a job never waits on hfy.

---

## 8. The arithmetic

Reproduce with `python3 docs/search-spec/raw/arithmetic.py`. All figures are percent of the cost of a session like the eight [L8].

### 8.1 Part A

saving = 15.9 × r_c + 22.6 × s_f − m × k − x − y

| Input | Best | Likely | Worst | |
|---|---:|---:|---:|---|
| r_c, share of the connector text removed | 1.00 | 0.90 | 0.50 | guess |
| s_f, share of the fixed start removed (unused skills) | 0.30 | 0.08 | 0.00 | guess |
| m, share of sessions that miss a switched-off item | 0 | 0.03 | 0.10 | guess |
| k, cost of one miss, percent of a session | 3 | 50 | 100 | guess |
| x, the notice | 0.05 | 0.10 | 0.20 | model |
| y, cache lost when the profile changes between sessions | 0 | 0.2 | 2.5 | guess |
| **Saving** | **22.6** | **14.3** | **−4.8** | model |

- Of 729 combinations of these inputs, 488 save 10% or more and 18 cost more than they save (model).
- **Against the plain agent with unused connectors switched off by hand** (which saves the whole 15.9 with no miss): +8.0% best, **−1.9% likely**, −24.6% worst, as a share of that rival's cost (model). Part A beats a careful person only if hiding unused skills removes more than its misses cost.
- **Against the agent's own tool loading:** the eight sessions already ran with it. The 15.9% is what was still loaded. So this rival is the plain agent, and the first row of figures applies.

**For the likely figure to hold:** the local switches remove at least nine tenths of the connector text in the owner's kind of session; a job needs a switched-off item in at most 3 of 100 sessions; a miss costs half a session or less; the profile changes rarely.

### 8.2 Part B

saving = 19.4 × (1 − n) × c × d − t − e × 2.6

| Input | Best | Likely | Worst | |
|---|---:|---:|---:|---|
| n, share of whole-file text the agent needed | 0.15 | 0.30 | 0.50 | guess, from the 0 to 40% later cited or edited |
| c, share of whole-file reads that a pointer names | 0.85 | 0.55 | 0.30 | guess |
| d, share of those then read as a range | 0.70 | 0.30 | 0.05 | guess |
| t, the list (200, 300, 600 tokens) | 0.29 | 0.43 | 0.87 | model |
| e, requests added (+) or saved (−) a session, at 2.6 points each | −1.0 | +0.3 | +1.5 | guess |
| **Saving** | **12.1** | **1.0** | **−4.6** | model |

- Of 243 combinations, 5 save 10% or more, 41 save 5% or more, and 98 cost more than they save (model).
- With likely n and c, pointers can touch 7.5 points of cost. If the agent always follows them, the saving is 6.3%; with no extra request, 7.0% (model). **At likely coverage no behaviour of the agent reaches the 10% gate.**
- With best n and c the reach is 14.0 points, and the gate needs the agent to follow at least 73% of pointers, or 55% if a request is saved as well (model).
- Break-even at likely inputs: d = 0.16 (model).

**For the likely figure to hold:** pointers name a little over half of the files the agent prints whole; the agent takes the range three times in ten; the list costs about a third of a request more per session in extra turns. One extra request (2.6 points) is larger than the whole likely gain.

### 8.3 Both, without counting anything twice

Part A acts on the connector lists and the fixed start, 38.5% of cost. Part B acts on whole-file reading, 19.4%. The classes do not overlap, and the cost of Part B's own list is charged inside Part B. So the two savings add.

| | Against the plain agent | Against the hand-set rival | Part B alone, on top of that rival |
|---|---:|---:|---:|
| Best | 34.7% | +22.4% | +14.4% |
| Likely | 15.4% | −0.7% | +1.2% |
| Worst | −9.4% | −30.1% | −5.5% |

All (model). The five-minute cache setting (24.5%, measured) is in none of these. It changes the price of every write, so in dollars it would shrink both parts by up to three eighths; it is a billing choice and not a product.

---

## 9. Experiments and stop points

### 9.1 Free checks for Part A

| Check | How | Gate |
|---|---|---|
| **A0.1 Which switch works.** | For the kind of session the owner mostly uses: start the agent with each switch of 4.5 and read its own listing (`/mcp`, `/context`), which needs no model call. Then compare the measured start size of the next ordinary session | If no local switch removes connector text there, Part A is audit-only for that session kind |
| **A0.2 Replay of use.** | `bench/replay-start.ts` over the recordings that exist. For each session, in time order: build the profile from the sessions before it, then count the items it used that the profile had off. Report tokens removable, predicted saving, simulated misses. Publish counts only | Predicted saving at least 5% of session cost **and** simulated misses in at most 5% of sessions (pass mark). Otherwise stop after `scan` and `usage` |
| **A0.3 Measured sizes.** | The start size of 5 ordinary sessions before and 5 after `apply`, from the provider's token fields | Within 25% of the prediction (A-5) |

### 9.2 Free check for Part B: replay B0

Needs no new product code. It uses today's `hfy pack --json`, whose items already are files and ranges, as the stand-in for the list.

For each of the eight sessions: take the first prompt; build the index at the session's commit; run `hfy pack --json` at the default budget and take all its items (a pack is in order of path, not of rank, so the best 8 cannot be picked; using all of them flatters the coverage, which keeps the result an upper bound); read the session's reading commands (`cat`, `sed -n`, `head`, `tail`, `grep` with file names). Then:

- `c_replay` = share of whole-file-printed tokens that lie in files the items name.
- ceiling = for those files, (tokens of the file − tokens of the named ranges in it), priced at one write and one read for each later request, minus the price of the list at 40 tokens an item, as a share of the session's cost. This assumes the agent always follows (d = 1) and adds no request.

**Gate (pass mark):** pooled ceiling at least 10%, and positive in at least 5 of the 8 sessions. Below that, Part B stops and nothing of section 5 is built. The eight sessions become tuning data by this step and may not be used as proof afterwards.

### 9.3 Paid test E-A, for Part A

- **Set-up.** Claude Code pinned to one version, `claude-opus-5-5`, one-hour cache forced in every arm so that prices match section 1, a fresh clone at a fixed commit for every run, arms in shuffled order from a fixed seed, `--max-budget-usd 2` a run.
- **Arms.** P: the plain agent as shipped, connectors as the account has them. H: the fair rival, unused connectors and servers switched off by hand before the test and saved as a settings file. A: `hfy run --profile code`.
- **Runs.** The eight public tasks: P twice each (16), H once (8), A once (8). Plus 6 miss runs: two tasks that need a small local test server with one tool, which the profile has switched off, three runs each with `--on-miss rerun`. 38 runs.
- **Price.** $14 to $30, expected $24, **cap $35** (model). The runner starts no run once $33 is spent.

| Measure | Pass mark |
|---|---|
| Start size, median: A against H | A at most 500 tokens above H |
| Predicted against measured removal, A against P | Within 25% |
| Cost, median of the 8 paired ratios A to P | At most 0.90; a ratio above 1.00 fails outright |
| Quality: tests pass for the four changes; for the four investigations a list of 3 to 6 key facts, frozen before the runs and marked by a person who cannot see the arm | A solves at least as many as H, less one |
| Miss runs | In at least 5 of 6, the agent runs `hfy start need` or writes `NEEDS` within its first 5 requests, and the rerun succeeds |
| Cache | C-7 |
| Spread: the two P runs of each task | Recorded. It replaces the guess 0.25 in the sizing of E-B |

What this test cannot show: 8 pairs find a saving only if it is 22 to 30% (model). The cost line is a check for harm. The proof that Part A saves what it claims is the token count at the start, which does not depend on the agent's mood. A difference of 3% between A and H would need about 1,060 pairs (model) and is not worth buying.

**Odds (guess):** 0.80 that every mark is met. The likeliest failure is the miss runs.

### 9.4 Paid test E-B, for Part B

Bought only if B0 passes and phases B1 and B2 meet their marks.

- **Tasks.** 12 new ones, not the eight: at least two repositories, at least 4 changes, written and frozen by hash before any Part B code is tuned.
- **Arms.** Both with unused connectors off, so that nothing of Part A is credited to Part B. A: profile only. AB: profile and pointers.
- **Runs.** 12 tasks × 4 runs × 2 arms = 96. **Price** $33 to $70, expected $56, **cap $75** (model).

| Measure | Pass | Stop |
|---|---|---|
| Cost, geometric mean of the 48 paired ratios AB to A | At most 0.90, and the upper end of the 95% interval below 1.00 | Above 0.97 |
| Follow rate: pointers whose file is next read as a range that overlaps the pointer, of all pointers whose file is read | At least 0.50 | Below 0.25 |
| Requests a session, AB minus A | At most +0.5 | |
| Solved | AB at most 2 of 48 below A | |

Between 0.90 and 0.97 is "not shown": Part B stays off by default and no repeat is bought. With 48 pairs and a spread of 0.354, the test finds a 13% saving four times in five and the interval is the estimate times or divided by 1.105 (model). It cannot confirm the likely 1%.

**Odds (guess):** 0.25 that B0 passes, then 0.25 that E-B passes: 0.06 in all. At the likely figure this test fails, which is why it sits behind a free gate.

Both tests: expected $80, cap $110 (model).

### 9.5 The point at which each part is stopped or changed

| Part | Signal | Then |
|---|---|---|
| A | A0.1: no local switch removes connector text in the owner's sessions | Audit only: `scan`, `usage`, `plan` print; `apply` refuses. The owner removes connectors at the account |
| A | A0.2: predicted saving under 5%, or simulated misses over 5% | Stop after phase A1. Keep the report |
| A | In use: more than 5% of the last 40 sessions needed a switched-off item | The profile stops being applied (A-18) until the person resets it |
| A | E-A: paired cost ratio above 1.00, or fewer than 5 of 6 miss runs recover | `apply` stays, but `hfy run` loses `--on-miss rerun`, and the headless default becomes the full set of items |
| A | The agent ships the same thing (a per-project "unused" switch of its own) | Remove `plan` and `apply` for that agent; keep `scan` as a check |
| B | B0 ceiling under 10% | Build nothing of section 5 |
| B | B-4 marks missed at phase B1 | Stop. `hfy where` is not shipped |
| B | E-B ratio above 0.97, or follow rate under 0.25 | Remove the hook and `--pointers`. Keep `hfy where` as a plain command only if B-4 held |

---

## 10. The present code, and the order of work

Read on branch `fix/search-faults` at `5e5ba30` (index version 9). Another job may still be changing that branch; the verdicts are for files, not lines.

| File | Verdict |
|---|---|
| `src/index.ts`, `chunker.ts`, `lexer.ts`, `files.ts`, `safe-read.ts`, `hash.ts`, `stem.ts`, `tokenize.ts`, `query-terms.ts`, `question.ts`, `callers.ts`, `fetch.ts`, `guard.ts`, `untrusted.ts`, and their tests | **Kept, unchanged** |
| `src/pack.ts` and `hfy pack` | **Kept, frozen.** No tuning, no new marks. It serves the exact caller and definition lookups and replay B0. It is no longer described as the way an agent reads |
| `src/search.ts` | **Changed, only if B1 is reached:** each hit also carries the number of different terms it matched and the range of its enclosing definition. No change to ranking or weights |
| `src/cli.ts` | **Changed:** new subcommands `start`, `run`, `hook`, and (B1) `where`. The switch `--no-grep`, accepted and ignored today, is **removed** |
| `bench/score.ts` | **Changed (B1):** a `--where` mode for B-4 |
| `README.md`, `PLAN.md`, the `description` in `package.json` | **Changed:** the claims "a cheap model does the reading" and "an MCP server" are removed; `PLAN.md` is marked as superseded by this file |
| New, Part A | `src/start/scan.ts`, `usage.ts`, `plan.ts`, `apply.ts`, `need.ts`, `match.ts`, `notice.ts`; `src/run.ts`; `src/hook.ts`; `src/log/record.ts` (the envelope writer; if `src/adapt/record.ts` on `feat/check-skills` already writes that envelope, use it and add none); `bench/replay-start.ts`; tests for A-1 to A-20 |
| New, Part B | `src/where.ts`; `bench/replay-where.ts`; tests for B-1 to B-11 |
| **Removed from the plan** (no code exists for these) | `hfy outline` and the hook that rewrites the agent's commands; any reply cap; the MCP server; the cheap-model scouts, levels and findings store of `PLAN.md` section 2; `hfy ask` and the name-guessing test of `REDESIGN_PLAN.md`; the goal of 60% of cost |

Part A needs none of the search code and can start before `fix/search-faults` is merged. Part B needs that branch merged first.

**Phases.** S is a few days of agent work with review, as in the recommender design (guess).

| Phase | What | Paid runs | Its marks |
|---|---|---|---|
| **A1** | `scan`, `usage`, `replay-start`; checks A0.1 and A0.2; a results file with counts only | **None** | A-1 to A-4, A-19; the gate of A0.2 |
| A2 | `plan`, `apply`, `undo`, `need`, `pin`, `status`, `reset`, the notice and its hook; check A0.3 | None | A-5 to A-14, A-17, A-18; C-1 to C-6 |
| A3 | `hfy run`, `match`, the print-only agents | None | A-15, A-16, A-20 |
| A4 | Test E-A | $35 cap | 9.3 |
| B0 | `replay-where` with today's `pack --json` | None | The gate of 9.2 |
| B1 | `where`, `score --where` (only if B0 passes) | None | B-1 to B-4, B-8 to B-11 |
| B2 | `hook prompt`, `--pointers` | None | B-5 to B-7 |
| B3 | Test E-B | $75 cap | 9.4 |

A1 is the first useful phase: it tells the owner, from records that already exist, what is loaded, what is never used and what that costs. A1 and B0 are independent and can run side by side. Each is S.

---

## 11. Agents

| Agent | Part A | Part B | What was verified, and how |
|---|---|---|---|
| **Claude Code** (stable 2.1.352, latest 2.1.358, read from the package registry while this file was written) | Full: `--settings` with `deniedMcpServers`, `ENABLE_CLAUDEAI_MCP_SERVERS`, `disableClaudeAiConnectors`, `skillOverrides`, session-start hook | Full: prompt hook, `hfy run`, the shell command | The documentation pages of section 12, opened. **Not verified:** the field names inside session records; the folder where session records are kept; the exact output form of the prompt hook; whether a headless run can be resumed with a server newly switched on. Phase A1 confirms the first two on a real record before any counting is trusted |
| **Codex CLI** | Print-only. The server settings `enabled`, `enabled_tools` and `disabled_tools` exist | `hfy run` and the shell command | Two source files opened (`mcp_types.rs`, `spec_plan.rs`). Its documentation site was refused, so how to pass a setting for one run, its hooks and its session records are not verified |
| **Gemini CLI** | Print-only: `gemini mcp disable <name> [--session]`, `includeTools`, `excludeTools`. It has no deferred loading, and server instructions go into the system instructions, so the saving there may be larger | `hfy run` and the shell command | One documentation file opened |
| **OpenCode, Kiro, Cursor** | Not supported | `hfy run` works with any agent that takes its job as an argument; not tested | Nothing could be opened: their sites were refused |

"Supported" in this file means verified to the degree stated. The arithmetic of section 8 is measured on Claude Code alone [L8].

---

## 12. Sources

### 12.1 The paper sites

Both tests failed, exactly so (`raw/network_check.txt`):

```
curl 'https://export.arxiv.org/api/query?search_query=all:code&max_results=1'  ->  curl: (56) CONNECT tunnel failed, response 403
curl 'https://api.openalex.org/works?per-page=1'                               ->  curl: (56) CONNECT tunnel failed, response 403
```

The session's network settings refuse both hosts, and also `arxiv.org`, the two mirrors tried, the conference sites and the other agents' documentation sites. **No paper was read at its publisher. This is a blocked search, not an empty one.** What could be read in full is listed in 12.2. Papers that a search tool described but that could not be opened are in 12.4, and no requirement rests on them.

### 12.2 Studies and reports opened

| Source | What it measured | What this spec takes from it |
|---|---|---|
| [Stacklit agent A/B, round 1](https://raw.githubusercontent.com/glincker/stacklit/master/bench/agent-ab/RESULTS.md) and [round 2](https://raw.githubusercontent.com/glincker/stacklit/master/bench/agent-ab/RESULTS-round2.md) | Claude Code with a map added at session start. Round 1: searches 0.45 against 2.48 a session, cost ratio 1.00 (0.93 to 1.07), correct 88.0% against 94.0%. Round 2: cost 1.09 and 1.17 times the control; the authors blame fixed hook text read on every turn. Very small sessions (about $0.026) | The closest test of Part B. Fewer searches did not mean a lower bill. Hence one injection, 1,200 characters, a free gate, and the low odds |
| [SuperCoder evaluation](https://raw.githubusercontent.com/TransformerOptimus/supercoder-eval/main/README.md) | A code index on or off, 91 tasks, three seeds: solved 50.4% against 41.9% (p = 0.003); cost $1.15 against $1.19 (p = 0.73) | An index may raise quality and not lower cost. Hence "keep the lookups for quality" |
| [CodeScaleBench technical report](https://raw.githubusercontent.com/sourcegraph/CodeScaleBench/public/docs/technical_reports/TECHNICAL_REPORT.md) | Search tools against local tools, 370 tasks: cost −30%, but the search arm had its local source removed | Not our case. No saving borrowed |
| [LSP against grep study](https://raw.githubusercontent.com/agentconnect-md/lsp-vs-grep-token-study/main/lsp-vs-grep-token-study/README.md) | Unprompted use of an offered semantic tool: 0, 4 and 6% on finding code; tokens +6% and +118% on two models | A tool that waits to be chosen goes unused |
| [Token Savior](https://raw.githubusercontent.com/q-qp-p/token-savior/main/README.md) | Its own withdrawn result: with deferred loading, 1 of 143 sessions called the tool | hfy ships no MCP tool |
| [code-graph-vs-grep](https://raw.githubusercontent.com/nefayran/code-graph-vs-grep/main/README.md) | 252 runs: a code graph no cheaper than built-in read and grep; a 12,000-character reply cap turned 7 turns into 18 | No reply cap that makes the agent ask again |
| [context-mode](https://raw.githubusercontent.com/mksglu/context-mode/main/README.md) | A hook that stops whole-file reads over 16,384 bytes. Reports bytes kept out, no finished-task result | The mechanism the failed outline shared. Not adopted |
| [The Complexity Trap, repository](https://raw.githubusercontent.com/JetBrains-Research/the-complexity-trap/main/README.md) | Masking old tool output against summarising it; "around 50%" cost reduction in its own scaffolds | Not adopted: it rewrites earlier context, which requirement C-5 forbids |
| [How Do AI Agents Spend Your Money?](https://www.microsoft.com/en-us/research/publication/how-do-ai-agents-spend-your-money-analyzing-and-predicting-token-consumption-in-agentic-coding-tasks/) (summary page) | Runs of the same task differ by up to 30 times in tokens | The wide spread in 9.3 and 9.4; paired runs |
| [Tool-space interference in the MCP era](https://www.microsoft.com/en-us/research/blog/tool-space-interference-in-the-mcp-era-designing-for-agent-compatibility-at-scale/) | 1,470 servers surveyed; large tool spaces can lower performance by up to 85% for some models | Fewer tools is also a matter of quality |
| [Advanced tool use](https://www.anthropic.com/engineering/advanced-tool-use) | 58 tools from five servers about 55,000 tokens; tool search cuts this by 85% and lifts accuracy (79.5% to 88.1% on one model) | The agent already solved tool definitions. Part A handles only what remains |
| [Effective context engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents), [Code execution with MCP](https://www.anthropic.com/engineering/code-execution-with-mcp) | Retrieval just in time with `glob` and `grep`; "bloated tool sets" as a common failure | Search on demand, not an index pushed in |
| [Agentless](https://raw.githubusercontent.com/OpenAutoCoder/Agentless/main/README.md), [LocAgent](https://raw.githubusercontent.com/gersteinlab/LocAgent/master/README.md), [aider repository map](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/repomap.md) | Finding code in steps (file, then class, then line) with a model; a graph of the code; a ranked map in 1,000 tokens. None reports a cost comparison against a plain agent in the pages opened | The step-wise form of a pointer. Their model-driven parts are outside "plain code" |

**Lexical against embedding retrieval.** No opened source shows that embeddings lower the cost of a finished task. The agent's maker describes plain `glob` and `grep` on demand, and its own tool search offers a regular-expression and a BM25 form. hfy stays lexical: BM25 and exact names, no model, the same answer every time.

### 12.3 Official documentation opened

Claude Code: [MCP](https://code.claude.com/docs/en/mcp), [managed MCP](https://code.claude.com/docs/en/managed-mcp), [prompt caching](https://code.claude.com/docs/en/prompt-caching), [costs](https://code.claude.com/docs/en/costs), [skills](https://code.claude.com/docs/en/skills), [context window](https://code.claude.com/docs/en/context-window), [hooks](https://code.claude.com/docs/en/hooks) (first third), [CLI reference](https://code.claude.com/docs/en/cli-reference), [tools reference](https://code.claude.com/docs/en/tools-reference), [settings reference](https://code.claude.com/docs/en/settings-reference) (first fifth). Claude API: [tool search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool). Codex: [`mcp_types.rs`](https://raw.githubusercontent.com/openai/codex/main/codex-rs/config/src/mcp_types.rs), [`spec_plan.rs`](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/tools/spec_plan.rs). Gemini CLI: [MCP servers](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/tools/mcp-server.md).

Web pages were read through a tool that returns the page's text or an extract of it. Where only part of a long page was read, the list says so.

### 12.4 Not opened

Seen only as a search tool's summary. Listed so that the next person can open them. Nothing above depends on them.

| Paper | What the summary said |
|---|---|
| "Context Has a Price: Adding and Removing Context for LLM Coding Agents under Prefix Caching", arXiv 2611.22238 | Retrieved evidence packages cut turns but raised cost 33 to 42% with a tenth-price cache; swapping the package for a short index of its locations saved about a quarter |
| "Evaluating AGENTS.md", arXiv 2602.11988 | Repository context files raised cost by over 20% with no gain in success |
| "RAG-MCP", arXiv 2505.03275 | Retrieving tool descriptions halved prompt tokens and raised tool-selection accuracy from 13.6% to 43.1% on its own test |
| "Token Reduction Is Not Cost Reduction", arXiv 2607.12161; "Don't Break the Cache", arXiv 2601.06007 | Titles only |
| The LocAgent, Complexity Trap and token-consumption papers themselves | Only their repositories or summary pages were read |

If the first of these says what its summary says, it is the strongest support there is for sending locations and not code text. It should be the first paper opened once `arxiv.org` is allowed.

### 12.5 Similar projects, licences, and what is taken

Licences as read in the page opened. "Not read" means the licence file was not opened by this job.

| Project | Licence | Taken |
|---|---|---|
| Claude Code's own tool search, `/skill-doctor`, `/usage` | proprietary | Nothing is rebuilt; the scan points to them |
| Token Savior | MIT | The lesson on deferred tools. No code |
| Stacklit | not read | The lesson on injected text. No code |
| SuperCoder evaluation | MIT (analysis code) | The paired design with seeds |
| code-graph-vs-grep | MIT | The warning about reply caps |
| context-mode | Elastic License 2.0 | Nothing. The licence limits reuse, and the idea failed the replay here |
| The Complexity Trap | MIT | Nothing |
| Agentless | MIT (badge) | Nothing; needs a model |
| LocAgent, the LSP against grep study, CodeScaleBench | not stated or not read | Nothing |
| aider | not read by this job (Apache-2.0 according to the earlier research run) | Nothing. A map pushed into the prompt is what Stacklit tested |

No code from any of them is copied. hfy stays Apache-2.0 with no dependency added.

---

## 13. Review as a hostile reader

Done once, on the finished text. What was found and changed:

1. **Double counting.** Section 8.3 first added Part B to Part A against the plain agent only. A column against the hand-set rival was added, and E-B runs both arms with connectors off, so that the 15.9% can never be credited to pointers.
2. **A worst case that hid behind a gate.** The worst case of Part A (−4.8%) assumes the profile is applied where half the connector text cannot be removed and one session in ten misses. Gates A0.2 and A-18 would stop it earlier; the figure is kept because a gate can be skipped.
3. **A claim without a source.** "Agents ignore offered tools" rested on the earlier research run. It now rests on two pages opened here (1 of 143; 0 to 6%), and both are small and self-reported, which the text says.
4. **A route that the documentation does not support.** A draft wrote the deny-list into the project's local settings file. The documentation names only the `--settings` flag, user settings and managed settings for it, so 4.5 uses the flag and keeps the local file for the two keys documented for it.
5. **Specifying what the agent does.** A draft had hfy report the cost of every skill. Claude Code's `/skill-doctor` does this; the scan now keeps one size column, needed for the profile, and points there.
6. **A requirement that contradicted another.** The notice needs a hook, and A-8 lets `apply` write two keys only. hfy now installs no hook: the person pastes the lines that `hfy hook print` shows (4.4), and `hfy run` carries the notice itself.
7. **A replay step that could not be done as written.** B0 said "the first 8 items" of a pack, but a pack is ordered by path. It now uses all items and says that this flatters the result.
8. **A test that cannot show what it was for.** E-A's cost line cannot confirm a 14% saving with 8 pairs. Section 9.3 now says so and names the token count as the proof.
9. **Vague words.** "Cheap", "small" and "fast" were replaced by a figure and its label wherever they carried a claim.
10. **Sums.** The shares of section 1 add to 100.0. 35.0 − 19.4 = 15.6. 15.9 + 22.6 = 38.5. 14.32 + 1.03 = 15.35. (15.35 − 15.9) / 84.1 = −0.7%. 16 + 8 + 8 + 6 = 38 runs; 12 × 4 × 2 = 96. $24 + $56 = $80; $35 + $75 = $110. All are printed by the script.
11. **What stays weak.** Every input of section 8 except the shares is a guess. The eight sessions are one repository and one agent. The session kind of the recordings is unknown, and it decides whether Part A can act at all. No paper was read in full at its source. Field names of session records are unverified. Each of these has a free check named in section 9 or 11, and none needs money to settle.

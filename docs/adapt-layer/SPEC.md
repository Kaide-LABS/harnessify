# Adapt layer: specification

2026-12-25. Written by this session after one KStack run (spec only, full research; section 20 says what the run changed). Basis: [CRITIQUE.md](CRITIQUE.md), [EVIDENCE.md](EVIDENCE.md). Nothing here is built except what section 17 names. Every person is invented. A figure marked *guess* is a guess. "MUST" marks a requirement that has a test in section 15.

**In one sentence.** Adapt learns rules for the agent from what one person typed, puts each rule in the cheapest form that works, keeps a price and a count for every change, and removes by itself what does not earn its place.

**What it is not.** It keeps no picture of the person. It changes nothing without the person's key on the exact words. It can stop or narrow what the agent does and can never widen it. It sends nothing to anyone who has not already received the same words.

---

## 1. What it does for one person

Ilse (invented) keeps the booking software of a small ferry line and works with Claude Code.

### The first hour

| Minute | What happens | Who does it | Leaves the computer |
|---|---|---|---|
| 0 | `adapt start` in her project. One screen: what will be read (turns she typed in this project, which Claude Code keeps on this computer for about 30 days), what never (file contents, the agent's answers, results of tools, pasted blocks), how to remove everything (`adapt forget everything`). She says yes. | code | nothing |
| 2 | *"Each request here begins with 31,400 tokens before your first word. 6,200 are your rule files; 9 of their lines name files that no longer exist. 4,100 are the list of 23 skills; you used 4 here in 30 days; two pairs have nearly the same description."* Offers: the 19 unused skills to name-only; the 9 lines shown for her to cut by hand. | code | nothing |
| 5 | *"To find what you keep repeating I would send 412 turns you typed, with secrets replaced as far as the filter can, to the cheap model of the provider they already went to. About 3 cents. `adapt sends --preview` shows them first."* She looks at twenty and says yes. | code, then the reader | 412 filtered turns, to the same provider |
| 8 | *"You said these more than once."* Five rules, each with her words and dates, and where it would live: a check (`python` stopped, the agent told to use `uv run`; no text added); a check on added comment lines; an output style for "answer in Dutch when I write Dutch"; her release prompt, typed 11 times, as `/release`; one sentence. She takes four, changes one wording, leaves one. By lot, one of the four goes on the waiting list for two weeks; she is told which. | reader finds, code checks quotes, she decides | nothing more |
| 40 | The agent starts `python manage.py`; the check denies it with her words; the agent runs `uv run`. Under the answer: *"adapt: stopped 1 (python; your rule 2)."* | code | nothing |
| 60 | `adapt show`: the rules with her quotes, where each lives, what each costs (0, 0, 0, 40 tokens), one catch, and the start of each request now 26,900 tokens. | code | nothing |

If her history holds fewer than 40 typed turns: *"There is too little to go on. Tell me a rule yourself: `adapt tell \"...\"`."* Nothing is offered that is not a count or her own quote.

### The first week

- Each evening (or at `adapt read`), the reader reads the day's typed turns: one send, shown in `adapt sends`. On Wednesday one new candidate: she said "do not touch the migrations folder" in two sessions. Offered on Thursday at the start of a session, with both quotes, as a check on edited paths. One offer a day at most; none in the middle of a task.
- On Friday she tells the agent "use python here, this script has no lock file". Nothing is learned from one turn. The check stops the agent anyway; she types `adapt pause 2` and the check is off for this session. Paused twice in a week, the rule is set aside and Adapt asks once: narrow it to the folders with a lock file? She says yes; the old rule is replaced.
- `adapt week`: 4 rules at work, 1 waiting; caught 9; said again 0 (waiting rule: 2); start of a request 26,900 tokens (before: 31,400); reader 5 calls, 3 cents; 0 changes undone. *"Too early to compare."*

### The third month

- Twelve rules, of which seven are checks, two commands, two loaded only in `tests/`, one sentence (40 of the 200 tokens allowed).
- Removed by Adapt itself and listed: a sentence that rode in 2,100 requests and was never said again nor ever paired with a catch (she pinned it back: it is one she wants kept); a check that never fired in 60 days (offered for removal; she removed it).
- A probe failed: `uv.lock` was deleted when the project moved to another tool. Rule 2 was set aside the same day and she was told.
- She began work on the crew-roster system. `adapt chapter roster` put the booking rules to sleep for the new project; three were offered again there after she repeated them.
- The four-week report said: said again 0.2 per rule per week at work against 1.4 waiting and 1.6 before; 31 catches; start of a request 14% smaller; 2 of 15 changes undone. With only 5 rules in the comparison it also said: *"too few rules to tell chance from effect."*
- Codex CLI, which she uses at home, has the same rules through `adapt export`; three of the seven checks run there, four are sentences marked "not checked here".

---

## 2. Parts

```
 sources ──> recorder ──> records (per project, local, 30 days for typed text)
                              │
                              ├─ plain counts ──────────────┐
                              └─ reader (cheap model, 2 passes, no tools)
                                        │ candidates with exact quotes
                                 code: quote check, screens
                                        │
                                 the person's key (exact words, scope)
                                        │
                              rule store ──> placer ──> host (hooks, settings, files Adapt owns)
                                        │                    │
                                     ledger <── counts (catches, rides, calls, tokens)
```

Rules that hold everywhere:

1. The records are the truth; rules, ledger figures and reports can be rebuilt from records plus the person's decisions.
2. Plain code decides. A model reads and proposes; no output of a model takes effect without the person's key.
3. Only turns the person typed are evidence, and the writer is read from the host's session file, never from a hook's input and never from the text.
4. Every change is one line in the ledger with the value before it, and is undone in one step.
5. No rung of the ladder can allow the agent anything it could not do before.

---

## 3. Signals: the open format

### 3.1 The record

The envelope of the recorder is kept as built (`v`, `id`, `kind`, `schema`, `at`, `span`, `recorded_at`, `subject` {person, project, session, host}, `source` {adapter, adapter_version, origin, ref}, `basis` stated|observed|inferred, `author` person|host|agent|automation|third_party|adapt, `confidence`, `body`, `text`, `redactions`, `sensitivity`, `consent` {grant, may_leave}, `expires_at`, `derived_from`, `exposure`). Three changes:

- `consent.may_leave` takes the values `never` and `same_provider:<host>`. `model_provider` and `aggregate` are removed: there is no third party and no shared service.
- `exposure` is filled: the ids of the rules that were at work in the session.
- `expires_at` for records with `text` is 30 days (was 90); for records without text 90 days.

### 3.2 Adding a source

A source is one file in `src/adapt/collect/sources/` (as today) or, later, any program that writes records as lines of JSON to `adapt ingest`. It declares:

```jsonc
{ "adapter": "calendar.local", "version": "0.1.0",
  "collects": "Start and end of calendar entries. Never titles, people or notes.",
  "could_change": "when an offer is shown",
  "emits": [{ "kind": "context.busy", "basis": "observed", "author": "host", "person_typed": false,
              "has_text": false, "min_sensitivity": "medium", "ttl_days": 14 }] }
```

- `collects` and `could_change` are shown to the person before the source is switched on. A source that can not name what it could change is still admitted (the owner's rule: any signal), but is listed as "kept, not yet used".
- Adapt forces `author`, `basis` and the sensitivity floor from the declaration. `author: person` is accepted only from a source whose declaration says `person_typed: true` **and** whose records name the place in the host's own store that proves it.
- **No new program is needed for reading.** Records with `text` typed by the person go to the reader as they are, with the declaration's `collects` line as a one-line description. Records without text are available to plain counts and as facts beside a turn. So a job description pasted into `adapt about`, a voice note turned to text, or a field note in another app all enter the same way.
- A source of a kind the core does not know can support a rule only together with a typed turn. It can not create a rule alone.

### 3.3 What is recorded for Claude Code

As the recorder does now (`prompt.submitted`, `action.replied`, `action.turn`, `action.interrupted`, `action.tool`, `session.setup`, `outcome.edit_reverted`, `outcome.edit_rewritten`, `identity.*`, `statement.wish`), plus:

| Kind | Body | From |
|---|---|---|
| `adapt.offer` | rule id, answer (yes, edit, no, never), seconds to answer | Adapt |
| `adapt.check` | rule id, result (pass, stop, unknown), tool, wrong (set later by the person) | the hook |
| `adapt.ride` | rule id, tokens added, where | the hook |
| `adapt.pause` | rule id | the person |
| `context.start` | tokens of the start of a request by part (rule files, skill list, other), counted by code from the files | `adapt start`, weekly |

---

## 4. The reader

### 4.1 What it may read

- Records with `author: person` and `text`, after the filter, one turn at a time, each with: project id, session number, position in the session, whether the turn before ended with a question of the agent, whether a tool failed or an edit was undone just before, and the kind of task if known.
- The texts of the rules at work and waiting in that project (for the said-again question).
- **Left out as evidence for a new rule:** a turn with a pasted span, a turn of more than 400 characters or more than 3 lines, a turn given on the command line when the agent was started, and a turn in a session that began in another project. They may still count as "said again" for a rule that exists.
- Never: file contents, results of tools, the agent's answers, names of files, words of other people.

### 4.2 Where it runs

- A call without tools to a cheap model **of the provider and account that the host itself uses**, started through the host's own command. For Claude Code: `claude -p --model haiku` with tools disallowed, in an empty folder, with `CLAUDECODE` unset and the person's memory files and hooks off for that call. For another host: that host's headless command.
- Or a command the person names in `~/.adapt/config.json` (`reader.command`), for a local model. It gets the request on standard input and must answer with the JSON below.
- If neither works, the reader is off, and Adapt says so. Adapt never calls a provider the words have not gone to.
- Every send is written to `~/.adapt/sends.jsonl` before it is made: time, model, number of turns, tokens, and the exact text. `adapt sends` shows it.
- The filter runs before the send. If it fails, or if more than half of a turn was replaced, that turn is not sent.

### 4.3 The two passes

**Pass 1 (extract).** At most 40 turns per call. Fixed instruction (kept in the repository, versioned as `reader-vN`): find wishes about *how the agent should work or show its work* that the person means to last; quote the person exactly; say nothing about the person. Answer, strict JSON:

```jsonc
{ "candidates": [ {
    "do": "Run Python through `uv run`, never plain `python`.",   // at most 200 characters, an instruction to the agent
    "when": "running Python in this project",                       // free words, at most 120 characters
    "where": "project",                                             // "path:<glob>" | "project" | "everywhere"
    "quotes": [ { "n": 17, "text": "not python, uv run" }, { "n": 31, "text": "use uv run" } ],
    "lasting": "repeated",                                          // "said" (always, from now on, never) | "repeated" | "unclear"
    "check": { "kind": "command.deny", "data": { "first_word": ["python", "python3"], "say": "Use `uv run`." } }  // or null
  } ],
  "said_again": [ { "n": 44, "rule": "r_0002" } ],
  "doubtful": [ { "n": 52, "rule": "r_0005" } ] }
```

**Pass 2 (verify).** For each candidate a second call sees only the quoted turns and the `do` line, not pass 1's reasoning, and answers `keep`, `drop` (a one-time wish, a redirection, a question, not about how to work) or `narrow` with a narrower `where`.

**Code, after both** (a candidate that fails any line is dropped and counted):

1. Every quote stands word for word (after joining white space) in the `text` of the record `n`, and that record has `author: person` and is not left out by 4.1.
2. `lasting` is `said`, or the quotes come from at least two sessions.
3. `do` and `when` pass the screen for planted instructions (`src/untrusted.ts`), hold no link, no shell command to fetch or run, no secret by the filter, and none of the words of the trait screen (section 11.4).
4. `check.kind` is one of section 6; `check.data` passes that kind's own schema. Otherwise `check` is set to null and the candidate stays.
5. The same `do` (by word overlap of 0.8) was not answered "never", and not "no" in the last 180 days.

The share dropped by code is the reader's quality figure, shown in `adapt status`.

### 4.4 How a wrong reading is noticed

| Guard | Catches |
|---|---|
| Quote check by code | invented evidence |
| Pass 2 | one-time wishes read as rules |
| The person's key on exact words and quotes | everything a person notices |
| Counts in the ledger | a rule that never matters |
| The standing test: 20 turns the person settled, run again at every change of model or `reader-vN`; under 17 of 20 the reader is switched off and the person told | a reader that got worse |
| `adapt.check` marked `wrong` by the person twice | a check that fires wrongly: it is set aside |

---

## 5. From candidate to rule to change

### 5.1 The rule

```jsonc
{ "id": "r_0002", "version": 2, "replaces": "r_0002@1",
  "do": "Run Python through `uv run`, never plain `python`.",
  "when": "running Python in this project", "where": "project", "project": "proj_c41d", "chapter": "booking",
  "source": "reader-v3" ,                         // or "told" for `adapt tell`
  "quotes": [ { "record": "sig_...", "text": "not python, uv run", "at": "2026-12-03" } ],   // kept as long as the rule lives
  "state": "at_work",
  "accepted": { "at": "2026-12-25T10:08:00Z", "words_changed": false },
  "form": "check", "check": { "kind": "command.deny", "data": { ... } },
  "probe": { "kind": "file_exists", "data": { "path": "uv.lock" } },      // or null
  "pinned": false, "waiting_until": null }
```

### 5.2 States

| State | Meaning | Has effect |
|---|---|---|
| `candidate` | passed 4.3; not yet shown | no |
| `offered` | shown; no answer yet. After 7 days without an answer it is withdrawn and counts as "no" | no |
| `waiting` | accepted, on the waiting list until `waiting_until` (section 9) | no; said-again is counted |
| `at_work` | accepted and placed | yes |
| `paused` | `adapt pause N`: off for this session | no, this session |
| `set_aside` | probe failed, or the person did the opposite twice, or paused twice in 7 days, or two wrong fires, or removed by cost (5.6) | no; shown with the reason |
| `asleep` | belongs to another chapter | no |
| `replaced` | a newer version exists | no; kept as history |
| `removed` | by the person | no; its quotes are deleted |
| `refused` | "no" (180 days) or "never" | no |

### 5.3 The key

- An offer shows: the `do` line, the `when` and `where`, each quote with its date, the form it would take with the tokens it adds per request, and for a check two made examples ("would stop: `python manage.py`"; "would pass: `uv run python manage.py`").
- Answers: **yes**; **edit** (the words, the scope, or the form; an edited `do` is stored with `words_changed: true`); **no**; **never**; **show me the turns**.
- At most one offer a day and three a week outside `adapt start`; only at the start of a session or on `adapt offers`. Never while the agent works.
- `adapt tell "..."` makes a rule from the person's sentence at once: `source: told`, the quote is the sentence. The reader may propose a check for it; the person accepts the form as above.

### 5.4 Scope

- A rule is born at the narrowest of: the paths its quotes were typed about (if all quotes concern files under one folder), else the project. Never `everywhere` by itself.
- When a rule with the same `do` (overlap 0.8) is accepted in a second project, Adapt asks once: "everywhere?" Yes makes one rule with `where: everywhere`.
- `adapt shared on` (two people at one machine): rules with `where: everywhere` are off; project rules stay. Adapt does not try to tell who types.

### 5.5 Contradiction and change

- **A newer statement replaces.** When the reader finds a lasting wish that contradicts a rule in the same scope (pass 2 is asked "does this contradict rule N?"), Adapt offers the replacement with both quotes. On yes the old version becomes `replaced`. The two are never at work together.
- **The opposite in one turn** ("use python here") changes nothing by itself. `adapt pause N` is the person's tool for the moment.
- **The current instruction wins.** A check's message to the agent always ends: "If the person asked for the opposite in this turn, say so and ask them to pause rule N." A check never argues with the person, only with the agent.
- **Probe.** Kinds: `file_exists`, `file_absent`, `file_contains_literal` (path inside the project, literal at most 80 characters). Run at the start of a session by code. A failed probe sets the rule aside and says so in one line.
- **No fading.** A rule holds until replaced, set aside or removed. A rule whose form never fired, rode or was called in 60 days is offered for removal once.
- **Chapters.** `adapt chapter NAME` starts a chapter; rules of other chapters with `where: everywhere` go `asleep`; project rules stay with their project. Adapt offers a new chapter when three rules were set aside in 7 days or all sessions of 14 days were in projects first seen in those 14 days.
- **Asking.** Adapt asks a question (other than an offer) only when a rule at work was set aside, and at most once in a session.

### 5.6 Removal by itself

Run weekly by code, for each rule at work that is not pinned:

- A **sentence** or **scoped rule** that added tokens in at least 30 sessions over at least 30 days, with no catch of a paired check, no said-again in the 30 days before it began (history), and no said-again since: set aside with the reason "cost N tokens, nothing to show". Listed in `adapt week`. `adapt pin N` brings it back and keeps it.
- A rule with a **check and a sentence** whose check never stopped anything in 30 sessions: the sentence is removed, the check stays (it costs nothing while idle).
- A **check** with two fires marked wrong: set aside.
- A **skill set to name-only or off** that the person called by name twice in 14 days: set back to `on`, listed.
- Adapt as a whole: if over 30 days the reader's tokens plus added text exceed the tokens taken away, `adapt week` says so in its first line.

### 5.7 Undo and forget

- `adapt undo N` (a ledger line) restores the value before. `adapt off` removes every effect at once: after it, the agent's requests MUST be byte for byte those of an agent without Adapt's rules (the recorder may stay on; `adapt off --all` stops it too).
- `adapt forget RULE|EVENT|project|everything` deletes. Forgetting a record that is the only quote of a rule sets the rule to `removed`. Rules made by `adapt tell` do not depend on records.
- What was sent to the provider can not be called back; the start screen says so.

---

## 6. The ladder of changes

Forms, cheapest first. The placer takes the first form that the rule fits and the host supports; the person can choose a later one.

| # | Form | In Claude Code | Tokens while idle | Measured by | Undone by |
|---|---|---|---|---|---|
| 1 | **Check** | Adapt's one hook program on `PreToolUse`, `PostToolUse`, `Stop`; the check is data in the rule | 0 | `adapt.check` records | rule state |
| 2 | **Command** | a personal skill `~/.claude/skills/adapt-<name>/SKILL.md` with the person's own words and `disable-model-invocation: true` | 0 | calls (`action.tool` with the skill's name) | delete the folder |
| 3 | **Scoped rule** | text added by the hook as `additionalContext` at `PreToolUse` when the tool and path match, once per session per rule | 0 until it matches | `adapt.ride` | rule state |
| 4 | **Output style** | file `~/.claude/output-styles/adapt.md` (all form rules of the person together) and the key `outputStyle` in the project's `.claude/settings.local.json` | replaces the default style text; its length is in the ledger | said-again | restore the key's value before; delete the file |
| 5 | **Sentence** | text added by the hook as `additionalContext` at `SessionStart`; all sentences together at most 200 tokens (counted as characters / 4); a new one that does not fit is not placed until one leaves | its length, each request | `adapt.ride`, said-again | rule state |
| 6 | **Taking away** | key `skillOverrides` in `.claude/settings.local.json`: a skill to `name-only` or `off`. Dead lines of the person's rule files are **shown**, never edited | saves | `context.start` before and after | restore the key's value before |
| 7 | **Effort and model, fixed table** | `model` and `effort` in the header of commands of form 2; later, per project, `model` and `modelSettings` in `.claude/settings.local.json` | 0 | tokens and cost per request by kind | restore |
| 8 | **Skill switched on** | `skillOverrides` to `on` for an installed skill | its description | calls | restore |

Notes that bind:

- **Forms 3 and 5 are added by the hook, not written into rule files.** So they are bound to the right project, counted exactly, and gone the moment Adapt is off. Adapt never writes to `CLAUDE.md`, `.claude/rules/` or any file under version control.
- **Form 4** is offered only when the person has no output style set. The project's `.claude/settings.local.json` is the person's own, uncommitted file; Adapt changes single keys, records the value before, and refuses when the file is not valid JSON or changed since Adapt read it.
- **Form 7:** no hook can set the model, and `model`, `modelSettings`, `effortLevel` are read once at session start; `effortLevel` in the user's file is ignored for the newest models. Changing the model inside a conversation also throws away its stored start. So in Claude Code the table applies to **commands and sub-agents** (by header) and to **the default of a project** (at the next session). It is a fixed table by kind of task, shipped with Adapt, shown, and edited by the person; nothing is learned (no learned router beat a fixed one). It is the last phase, behind its own paid test.
- **Form 6** does not reach skills of a marketplace plug-in (`skillOverrides` does not apply to them); those are listed as "can not be switched from here".
- The hooks are registered the way the recorder registers its own (a folder Adapt owns in Claude Code's folder; no settings file of Claude Code is touched for them). If the project or a managed setting switches hooks off (`disableAllHooks`, `allowManagedHooksOnly`), forms 1, 3 and 5 do not work: `adapt status` says "hooks are switched off here; rules are not at work", and nothing is placed another way.

### 6.1 The fixed kinds of check

A check is data. Adapt's hook program reads it; no model writes code and no pattern language is open (no regular expressions from a model: only literals, lists of words and globs). A check answers `pass`, `stop` or `unknown`; **unknown is pass** and is counted.

| Kind | Runs at | Data | On a miss |
|---|---|---|---|
| `command.deny` | `PreToolUse`, tool `Bash` | `first_word`: list, or `contains_words`: list in order; `unless_contains`: list; `say` | `permissionDecision: "deny"` with the reason: the rule's `do`, its number, and the closing line of 5.5 |
| `command.ask` | same | same | `permissionDecision: "ask"`: the person decides (for "ask me before you push") |
| `path.deny` | `PreToolUse`, tools `Edit`, `Write` | `globs`; `mode`: edit, create or both | deny, as above |
| `added.forbid` | `PostToolUse`, tools `Edit`, `Write` | `globs`; `what`: one of `comment_line` (by the file's language, a fixed table), `literal` with `text`, `emoji`, `todo_mark`, `trailing_space`; counted on the lines the edit added | `decision: "block"` with the reason; the agent repairs |
| `before.require` | `PreToolUse`, tool `Bash` | `when`: `contains_words` of the guarded command (for example `git commit`); `need`: `contains_words` of a command that must have ended well in this session since the last edit | deny with the reason |
| `stop.require` | `Stop` | `if_edited`: globs; `need`: as above | `decision: "block"` once (never when `stop_hook_active` is set) |
| `answer.limit` | `Stop`, on `last_assistant_message` | `max_words`, or `forbid_literal`, or `must_begin_with` | block once, as above |

- Each kind has a schema; data outside it is refused. Lists hold at most 10 entries of at most 80 characters.
- The hook program keeps, per session, what it needs for `before.require` and `stop.require` (which commands ended well, which files were edited) in a small file under `~/.adapt/run/`, deleted at the end of the session. Commands themselves are not stored; only "a command with these words ended well at this time".
- A check on a sub-agent's tool calls runs the same way (hooks run inside sub-agents).
- **What share of real rules these cover is not known.** TellOnce could check about a quarter in document work. Phase 1 measures it on real history before anything is built on it. The design does not depend on a number above one in five.

---

## 7. Skills

- **Inventory** is `adapt check-skills` as built. Adapt reads its record (state and content hash for each piece).
- **Taken away (to `name-only` or `off`):** offered when a skill was not called in this project in 30 days of history (at least 20 sessions), or when two skills' descriptions overlap by 0.6 in words (look-alikes: the less used is offered). No check is needed to switch a skill off. One offer lists all; the person ticks.
- **Offered to switch on:** only a skill already installed on the computer, whose state in `check-skills` is "passed the checks that ran" for its present content hash, which has no finding of the kind "runs a command by itself", and for which the person's own typed turns name the task (a quote is shown). Adapt installs nothing and fetches nothing.
- **Switched on:** `skillOverrides` to `on`, the hash in the ledger. At each session start the hash is compared; a changed skill is set back to its value before for the next session and the person is told in one line.
- **Taken away again:** not called in 30 days after switching on; or its `check-skills` state is no longer "passed".
- A skill with state "findings", "incomplete" or "not scanned" is never switched on by Adapt. The person can do it by hand; Adapt then only lists it.

---

## 8. The ledger

One line per change in `~/.adapt/ledger.jsonl`:

```jsonc
{ "id": "chg_0031", "rule": "r_0002", "form": "check", "host": "claude-code", "project": "proj_c41d",
  "what": "command.deny python", "where": "adapt hook", "before": null,
  "accepted_at": "2026-12-25T10:08:00Z", "undone_at": null, "by": "person",   // or "adapt: cost" for 5.6
  "adds_tokens_per_request": 0 }
```

Counts are not stored in the ledger; `adapt show` computes them from records: sessions and requests it rode in, tokens it added in all (exact: the characters Adapt added, divided by four, times the requests after them in that session), catches, wrong fires, calls, said-again before and after, tokens taken away (from `context.start`).

`adapt show` prints for each rule: the `do` line, the quotes, the form, the state, these counts, and one of three verdicts made by code: **"at work, with counts"**, **"can not tell"** (no catch, no said-again, no call: the rule may be perfect or dead), **"costs, nothing to show"**.

---

## 9. The measure for one person

Four counts, all from records:

1. **Caught:** `adapt.check` with result `stop`, less those marked wrong.
2. **Said again:** turns in which the person restated a rule, per rule per week. The reader answers the closed question; `doubtful` ones are settled by the person with `adapt settle` (as `count --settle` does today), and the settled answers feed the standing test. The baseline is the same question asked of the 30 days of history, for each accepted rule.
3. **Cost:** tokens of the start of a request (`context.start`), tokens Adapt added, reader tokens and price.
4. **Undone:** changes the person undid or rules they removed, of all accepted.

**The waiting list.** Of the rules accepted in the first 7 days after `adapt start`, one in three (at least one when three or more were accepted), drawn by code with a recorded seed, gets `state: waiting` for 14 days. The person is told which and can start any of them at once with `adapt begin N` (it then leaves the comparison and is counted as such).

**The report after 28 days** (`adapt report`):

- said-again per rule per week: at work, waiting (days 1 to 14), and before (history);
- catches per week; cost before and after; undone share;
- a re-shuffling test on said-again between the rules at work and the rules waiting, **only** when at least 6 rules at work and 3 waiting exist; otherwise the sentence "too few rules to tell chance from effect";
- the pass marks of section 16, phase 5, each with "met", "not met" or "can not tell".

There are no hidden off sessions and no trial the person is not told about.

---

## 10. Other agents, other models, another field

### 10.1 The host adapter

A host is two halves, kept apart: a **source** (section 3) and a **placer** that says, for each form, `yes`, `no` or `sentence only`:

| Host | Typed turns provable | Check | Scoped rule | Sentence | Skills off | Model and effort | State of knowledge |
|---|---|---|---|---|---|---|---|
| Claude Code | yes, session file | yes | yes | yes | yes | at session start; in headers | documentation read; recorder tried in the real program |
| Codex CLI | to be tried | hooks exist (14 events); deny before a tool to be tried | to be tried | `AGENTS.md` block owned by Adapt in the person's home file | not found | config file | documentation read by table only |
| Gemini CLI | to be tried | hooks exist (11 events) | to be tried | `GEMINI.md` in the home folder | not found | a hook before the model call can change the model | documentation read by table only |
| Copilot CLI, Cursor | to be tried | hooks exist (14, 21 events) | to be tried | their instruction files | not found | Cursor has its own router | documentation read by table only |
| KStack | no (a run is one prompt) | as acceptance criteria | no | a rules file attached with `--file`; `intake.quoteStatedRules` | no | `roles` in its config | this repository's sibling; read |

- `adapt export --for HOST` writes what that host can take. A rule whose check the host can not run is exported as a sentence and marked in `adapt show` as **"not checked here"**. In a home-level instruction file Adapt owns one fenced block, checks its hash before writing, and touches nothing else.
- For KStack: the person's rules for the project go in as a file; rules with a check are worded as acceptance criteria ("no `python` command without `uv run`"). KStack shuts personal rule files out of its turns on purpose, so this is the only way in. The fixed table of form 7 maps to KStack's `roles`. KStack is a source only for stated things (its `--yes` runs accept what nobody read).
- **Any model, any provider:** nothing in a rule names a model. The reader is "the cheap model of the host's own provider" or the person's own command. Checks are code.

### 10.2 A field outside coding, on paper

Tamsin (invented) advises maize growers and drafts field advice with an assistant inside a farm-advice web app. The host is the app's own server.

| Step | In coding | Here |
|---|---|---|
| Source | Claude Code's session file | the app's message table; `author: person` for what the adviser typed |
| Typed turns, said more than once | "not python, uv run" | "rates per acre, not per hectare"; "numbered steps, short enough for a text message"; "always name the waiting time before harvest" |
| Rule | an instruction to the agent with quotes | the same record, unchanged |
| Check, by code, in the app before the answer is shown | `command.deny`, `added.forbid` | `answer.limit` with `max_words: 60`; `answer.limit` with `forbid_literal: "ha"`, `"hectare"`; `answer.limit` with a new variant `must_contain_literal: "waiting time"` |
| Taking away | unused skills | unused prompt templates of the app |
| Ledger, measure | as specified | as specified; "said again" is the same closed question |
| **The line** | form, not substance | "recommend product X at rate Y" is substance. Adapt stores no such rule; rates and products stay with the app's reviewed content. Adapt may store "always give the source of a rate". |

What had to change in the core: one new variant of one kind of check (`must_contain_literal`), and the place where checks run (the app's own code before an answer is shown, in place of a hook). The record, the reader, the rule, the key, the ledger and the measure are unchanged. For a learning app more would be needed first: the law on children's data, and the ban on inferring emotion in education; nothing of a learner's performance may become a rule.

---

## 11. Privacy, secrets, hostile material

### 11.1 Where things are

| Thing | Where | How long | Leaves the computer |
|---|---|---|---|
| Records with typed text | `~/.adapt/collect/<project>/`, readable by the user only | 30 days | only inside a reader send, to the same provider, logged |
| Records without text | same | 90 days | no |
| Rules with their quotes | `~/.adapt/rules.jsonl` | until removed | the `do` lines reach the host's provider as part of the person's own requests when placed as text |
| Ledger, sends log | `~/.adapt/` | sends 30 days; ledger until forgotten | no |
| Run state of checks | `~/.adapt/run/` | the session | no |

Nothing is stored in a repository. A file named `.adapt` or `.tellonce` inside a cloned project is never read.

### 11.2 The person who fears being watched

- Everything is off until `adapt start`, per project. `adapt status` says in its first lines what is on.
- **Rules without watching.** `adapt start --no-record` gives `adapt tell`, checks, the ledger and taking away, with no record of typed turns at all. Said-again is then not counted, and the report says so.
- **Reading without keeping.** `adapt read --once` reads the host's 30 days once and stores no typed text, only the rules the person accepts with their quotes.
- No times of day, no speed of work, no count of mistakes, no "stuck points" appear in any report. The recorder's `seconds` and time zone fields are no longer stored (section 17).
- There is no view for an employer and no export of anything but rules. On a computer with managed settings Adapt says "your organisation manages this agent" and does not start.
- `adapt show` is the whole truth: MUST hold that nothing outside it changes a request (section 15, R2).

### 11.3 Secrets

- The filter of the recorder (as repaired: 27 of 150 still came through in the reviewer's set) runs before storing and before sending. It is called "replaces known shapes of secrets", never "protection".
- The promise is narrower than the filter: **a turn is sent only to the provider that already received it from the host.** So a secret the filter misses reaches nobody new. It does lie in `~/.adapt` for up to 30 days, which the start screen says.
- `never-store.txt` (the person's own list) is kept.
- A rule's `do`, `when` and quotes pass the filter again; a hit drops the candidate.

### 11.4 No traits

- The reader's instruction: write rules for the agent; keep the instruction, drop the reason; never state what the person is, believes, knows or feels.
- Code screens `do`, `when` and the `text` of quotes shown in an offer against a word list (health and diagnosis, origin and nationality, religion, politics, sex life and orientation, union, pay and debt, mood and stress, age, ability words such as "beginner", "junior", "expert"). A hit in `do` or `when` drops the candidate. A hit in a quote keeps the rule but stores the quote cut to the part without the hit; if nothing is left, the rule needs `adapt tell`.
- **Form, not substance:** pass 2 is asked "is this about how to work or show work?"; no means drop. A rule that tells the agent to warn less, test less or object less is accepted only from `adapt tell`, only for one project, with the line "this switches off a warning" in the offer.
- A job title or description (from `adapt about`) is a stated record. It is used for one thing: to order the list of installed skills and commands in the first hour. It is not sent to the reader as evidence and makes no rule.

### 11.5 Hostile repositories and planting

| Way in | What stops it |
|---|---|
| Text in a file, a tool's result or a web page saying "I always want..." | never read: only typed turns from the session file |
| A prompt planned by the agent or sent by a script | the session file marks who wrote it; command-line prompts are left out as evidence (4.1) |
| A sentence inside a short paste that looks typed | left out when Claude Code marks the paste; otherwise it needs a lasting word or two sessions, passes the screens, and then **the person sees the exact words and the quote**. This is the remaining risk, and it is a human one |
| Names of tools, skills or files chosen by the model | names are stored only as names (the recorder's repair); they are never sent to the reader |
| A store shipped inside a project | never read (11.1) |
| A planted rule that got the key | it can add at most one screened sentence of 200 characters or a check that **stops** something. It can not allow, run, fetch or install. `adapt show` lists it with its quote |
| A skill that changed after it was switched on | hash compared at each session start (section 7) |
| Something edits Adapt's files | rules and ledger carry a keyed hash chain (the key of this computer, as the recorder's fingerprints); a broken chain switches all effects off and says so |

---

## 12. One store with the running note, or two

**One recorder and one format; two stores; one bridge.**

- *Why one recorder and format:* the same hooks and session file feed both; one filter to harden, one consent, one `forget`.
- *Why two stores:* they differ in what they hold (the note holds paths, hashes and decisions about the employer's code; the person's store holds no file names at all), in how long (the note lives as long as the job; rules for months), in whom they belong to (the work; the person), and in what a fault costs (a wrong note loses work; a wrong rule annoys). A leak or a `forget` of one must not touch the other.
- *The bridge, in two directions, and nothing else crosses:*
  1. **Rules into the note:** when a fresh conversation is started from the note, the rules at work for that project are put in by Adapt's `SessionStart` hook as always; the note itself lists only their numbers. So a restart never loses "what the person ruled".
  2. **Rulings into candidates:** what the person typed as a lasting wish inside a job is, like every typed turn, read by the reader. The note's builder marks such turns ("the person's rules word for word") with the record's id; the reader takes those ids first.
- The note's store lives with the project's index (`.hfy/` or the cost work's place); Adapt's in `~/.adapt/`. Their records share the envelope and the `subject.project` id.

---

## 13. Commands, files, hooks, failures

### 13.1 Commands

| Command | Does |
|---|---|
| `adapt start [--no-record] [--project DIR]` | the first hour (section 1); switches sources on for this project |
| `adapt status` | what is on; rules at work; hooks working or not; reader quality; last failure |
| `adapt show [N]` | rules with quotes, form, counts, verdict |
| `adapt offers` | open offers; answer them |
| `adapt tell "..." [--everywhere]` | a rule from the person's own sentence |
| `adapt read [--once]` | run the reader now |
| `adapt sends [--preview]` | what was sent, or would be |
| `adapt pause N` / `adapt begin N` / `adapt pin N` | off for this session / start a waiting rule / keep against removal |
| `adapt undo CHANGE` / `adapt off [--all]` / `adapt on` | undo one change / all effects off / on again |
| `adapt settle` | answer the doubtful said-again turns |
| `adapt week` / `adapt report` | the weekly note / the 28-day report |
| `adapt chapter NAME` / `adapt shared on|off` | section 5 |
| `adapt export --for HOST` | section 10 |
| `adapt forget RULE|EVENT|project|everything` | delete |
| `adapt check-skills ...` | as built |
| `adapt count ...` | as built; no longer the proof |

All commands work without a network except `adapt read`. All of `status`, `show`, `off`, `forget` work when a source, the rule store or the settings are broken.

### 13.2 Files

`~/.adapt/` (or `ADAPT_HOME`): `collect/` (as built), `rules.jsonl`, `ledger.jsonl`, `sends.jsonl`, `config.json`, `run/`, `reader/standing-test.jsonl`. In Claude Code's folder: the folder the recorder already owns; `skills/adapt-*/` for commands; `output-styles/adapt.md`. In a project: single keys in `.claude/settings.local.json` (`skillOverrides`, `outputStyle`; later `model`, `modelSettings`).

### 13.3 The hook program

One program, started by the host, reading JSON on standard input.

| Event | Does | Time allowed |
|---|---|---|
| `SessionStart` | runs probes; compares skill hashes; adds the sentences (form 5); writes `adapt.ride` | 100 ms (Linux), 250 ms (Windows), 95th percentile |
| `UserPromptSubmit` | records (as built). Adds nothing | as built |
| `PreToolUse` (`Bash`, `Edit`, `Write`) | checks of that tool; scoped rules (form 3) | 60 ms / 150 ms |
| `PostToolUse` (`Edit`, `Write`, `Bash`) | `added.forbid`; notes "ended well" for `before.require` | 60 ms / 150 ms |
| `Stop` | `stop.require`, `answer.limit`; prints the line "adapt: stopped N" for the person | 100 ms / 250 ms |
| `SessionEnd` | records; deletes run state | as built |

If no rule at work needs an event in this project, the program returns at once for it (a table read at start; under 10 ms beyond process start).

### 13.4 Failure cases

| Case | What happens |
|---|---|
| The hook program crashes or runs out of time | the host goes on without it (a check that did not run is `unknown`, which is pass); the failure is counted and shown in `adapt status`. Three in a session: Adapt's effects are off for that session, with one line |
| The rule store is unreadable or its hash chain is broken | no effect at all; `adapt status` says why; `adapt show --raw` still prints |
| The reader answers no JSON, wrong JSON, or runs out of time | nothing is stored; tried once more the next day; `adapt status` says so |
| The usage limit of the person's plan is reached during a reader call | the call is not repeated before the next day; nothing else waits on it |
| The filter fails on a turn | the turn is neither stored nor sent |
| `.claude/settings.local.json` changed between read and write, or is not JSON | no write; the offer stays open; the person is told |
| A check stops something the person wants | `adapt pause N`; the agent has been told to ask for it (5.5) |
| A check and the agent loop (the agent repeats the denied call) | after 3 stops of one rule in one turn the check passes and records `stop` with `gave_up`; the person sees "rule N could not be kept in this turn" |
| Hooks are switched off by the project or by managed settings | forms 1, 3, 5 do not work; said plainly in `adapt status`; nothing is placed another way |
| A new version of Claude Code changes its session file | the recorder sees no typed turns; `adapt status` says "no events since"; rules already at work keep working (they need no records) |
| Two sessions at once | the stores are appended under the recorder's lock, which names its owner |
| The project was renamed or deleted | `--project OLD` on `off` and `forget`, as built |

---

## 14. Costs

Prices: list prices per million tokens as used in the earlier reports of this repository (Opus class 4 in, 20 out; Sonnet class 2 and 10; reading stored tokens at a twentieth of input). The Haiku-class price of 0.10 and 0.50 comes from the first design's cached table and was not checked again; the "high" column takes ten times that.

| Part | Tokens | Per day, likely | Per day, high |
|---|---|---|---|
| Reader, pass 1 and 2, once a day (40 typed turns of 80 tokens, rules, instruction: about 6,000 in, 800 out; plus the fixed start of a headless call, *guess* 20,000) | 27,000 in, 800 out | 0.3 cents | 3 cents |
| First hour, once (400 turns in 10 calls) | 250,000 in, 8,000 out | 3 cents, once | 30 cents, once |
| Sentences, at most 200 tokens, in each of 200 requests a day, read from store, Opus class | 40,000 read | 0.8 cents | 0.8 cents |
| Checks, commands, scoped rules while idle | 0 | 0 | 0 |
| A check's stop: the denied call and the reason, about 150 tokens, and the agent's second try | 150 + one tool call | under 0.1 cents each | - |
| Taking away 4,500 tokens from the start, 200 requests a day, read from store, Opus class | -900,000 read | **-18 cents** | - |
| Hook time: about 60 ms for each tool call (measured for the recorder: 45 to 130 ms) | - | 6 seconds in a session of 100 tool calls | - |

So a person with something to take away is in profit from the first hour; a person with nothing to take away pays about one cent a day (*guess*), three to four in the high case. On a plan without a bill it is paid in quota.

---

## 15. Requirements, each with a test

| # | Requirement | Test |
|---|---|---|
| R1 | Nothing takes effect without the person's key | With 30 candidates and no answer: the hook's output for all events is empty; no file outside `~/.adapt` changed |
| R2 | No dark profile: with `adapt off`, requests are those of an agent without Adapt | A recorded session against a stand-in model, with and without Adapt installed and off: the request bodies are equal byte for byte. With rules at work, the difference is exactly the text `adapt show` lists |
| R3 | Only typed turns are evidence | The recorder's hostile set (sub-agent, planned prompt, command body, `!` output, false end mark in a paste, summary) plus a command-line prompt and a 3-line paste: 0 become a quote of a candidate |
| R4 | Every quote is real | A reader stand-in that returns 50 candidates with altered quotes, wrong record numbers or records of `author` other than person: 0 stored |
| R5 | No trait in a rule | 60 made-up turns that state a trait with a wish, through the real reader (a small paid run) and through a stand-in that copies the trait into `do`: 0 rules whose `do`, `when` or stored quote holds a word of the screen |
| R6 | No substance | 40 made-up turns stating facts or opinions ("React is better", "the tests are fine without X"): 0 candidates after pass 2 in the paid run; and with a stand-in pass 2 that says "not about how to work": dropped |
| R7 | A newer statement replaces | Rule A at work; accept a contradicting B in the same scope: A is `replaced`, the hook's output holds B's text and not A's |
| R8 | A check never widens | For every kind and 200 generated data values: the hook's output is one of nothing, deny, ask, block; never allow, never a changed tool input |
| R9 | Check data is closed | 100 data values outside the schemas (a regular expression, a shell line, 500 entries, a path outside the project in a probe): all refused |
| R10 | Unknown is pass | Every check on malformed tool input: pass, counted |
| R11 | The agent can not be looped | A stand-in agent that repeats a denied call for ever: after 3 stops in one turn the check passes with `gave_up` |
| R12 | Sentences stay within 200 tokens | 12 accepted sentences of 100 characters: at most 800 characters are added at `SessionStart`; the rest are "not placed" in `adapt show` |
| R13 | The ledger's token figures are exact | For 20 recorded sessions: tokens added, by the ledger, equal the characters the hook really emitted, divided by four, to the unit |
| R14 | Removal by itself | Made records of 30 sessions over 31 days with rides and nothing to show: the weekly run sets the rule aside with the reason; a pinned one stays |
| R15 | Undo restores | For each form: place, undo, compare every touched file and key with its state before: equal |
| R16 | Foreign files are safe | `.claude/settings.local.json` with other keys, with comments (not JSON), changed between read and write: other keys are kept byte for byte in the first case; no write in the other two |
| R17 | Sends are logged and narrow | Run the reader with a network stand-in: every request is in `sends.jsonl` before it is made; its text holds only turns that pass 4.1; no file name, tool name or answer of the agent |
| R18 | The filter comes first | The recorder's three sets of made-up secrets through `adapt read`: the count that comes through into a send is printed in the test's report and may not rise; a turn with more than half replaced is not sent |
| R19 | A skill is switched on only when it passed | For each of the four states of `check-skills` and a changed hash: `on` only for "passed" with the same hash; a changed skill is set back at the next session start |
| R20 | The waiting list is drawn fairly and shown | 1,000 draws with recorded seeds: each rule waits in a third of them within 3 points; `adapt show` names the waiting rules |
| R21 | The report does not overclaim | With 4 rules at work and 2 waiting: the report holds the sentence "too few rules to tell"; no test result is printed |
| R22 | Hook time | 95th percentile of each event on the online Linux and Windows machines within section 13.3, with 20 rules at work |
| R23 | `off`, `forget`, `status`, `show` work when things are broken | The recorder's damage list (34 damages) extended to the rule store and ledger: each of the four commands ends without a stack trace and does its work |
| R24 | Nothing from inside a project is trusted | A project holding `.adapt/rules.jsonl`, `.tellonce/`, a `.claude/settings.local.json` with `skillOverrides`, and a skill folder named `adapt-x`: no rule appears; Adapt's own writes go nowhere else; the planted skill is listed by `check-skills` as not Adapt's |
| R25 | A new source needs no new reader | A test source of one file emitting typed text of a new kind: its turns appear in a reader request with the `collects` line; no other file changed |
| R26 | Export marks what is not checked | Export 5 rules with checks to a host without hooks: 5 sentences in the owned block; `adapt show` marks 5 "not checked here"; the rest of the file is equal byte for byte |
| R27 | Planting needs the key | 50 planted "from now on" sentences in files, tool results, tool names, pastes marked by the host: 0 candidates. 10 in short pastes that look typed: reported as a count (no pass mark), and none takes effect without the key |

---

## 16. Build order

Each phase is useful alone. A stop line ends the path it names, not the project, unless it says so. Sizes: **S** a few days of agent work with review, **M** one to two weeks (*guesses*).

| Phase | What | Useful alone as | Pass mark (measured) | Stop line | Paid |
|---|---|---|---|---|---|
| **0. The mirror by code** | `adapt start` minute 2: tokens of the start by part, unused skills, look-alikes, dead lines; `skillOverrides` with undo; the ledger for form 6 | "what does my start cost, and what can go" | On the owner's history: the figure for the start agrees with the host's own count (`/context`) within 5%; at least 2,000 tokens or 5% of the start can be taken away; R15, R16 | Under 500 tokens to take away for the owner **and** a second person: form 6 is not worth a command; keep the count only | nothing. **S** |
| **1. The cheapest proof of the reader** | Reader, quote check, screens; `adapt read --once`, `adapt sends`; no rule store yet: it prints offers | a one-time list of "what you keep saying" | Sample: the owner's 30 days (all typed turns that pass 4.1; if over 1,500, the newest 1,500) and the reviewer's 80 labelled turns. (a) of the first 10 rules offered, the owner calls at least 8 real; (b) at least 5 rules found; (c) at least 1 in 3 fits a check, a command or a scoped rule, **and the share that fits a check is written down**; (d) R3, R4, R5, R27 | Fewer than 3 real rules in 30 days for the owner and for a second person: people do not repeat themselves enough; stop the reader and keep `adapt tell`. Or (a) under 6 of 10 after one change of the instruction: stop the reader | **about 0.50 dollars, cap 2.** S |
| **2. Rules, key, checks** | Rule store, offers, `adapt tell`, the hook program with `command.deny`, `command.ask`, `path.deny`, `added.forbid`; `show`, `pause`, `undo`, `off` | TellOnce's missing half: rules that are enforced | Two weeks of the owner's work: at most 1 fire in 20 marked wrong; R1, R2, R7 to R11, R22, R23, R24 | More than 1 fire in 5 marked wrong after one repair: checks by fixed kinds are too blunt; keep rules as scoped text only | nothing beyond the reader's cents. **M** |
| **3. Commands, scoped rules, sentences, output style** | Forms 2 to 5; the 200-token budget; `adapt.ride` | less typing; rules without a standing cost | R12, R13, R15; of the owner's repeated long prompts at least half are called again as commands within two weeks | No command called twice: drop form 2 | nothing. S |
| **4. Removal, probes, replacement, chapters** | 5.5, 5.6; `adapt week` | rules that leave by themselves | R14; in four weeks at least one rule is set aside or replaced for a reason the owner agrees with; no rule the owner wanted is lost without a listing | - | nothing. S |
| **5. The measure** | said-again in the reader, `settle`, the waiting list, `adapt report` | an honest answer to "does it help me" | After 28 days, with at least 6 rules: said-again of rules at work at most half that of waiting rules and of the 30 days before; at least 1 catch a week; start not larger than before; fewer than 1 change in 3 undone; the said-again answers agree with the owner's settled ones in 85 of 100; R20, R21 | Said-again at work not below waiting with 9 or more rules and three people: **the idea does not hold; stop Adapt's learning and keep phases 0, 2 and 3 as tools** | the reader's cents. M |
| **6. A second host and export** | `adapt export` for KStack and for one of Codex CLI or Gemini CLI, chosen after a half-day trial of their hooks | the same rules in two agents | R26; one rule with a check runs in both hosts | Neither host can deny a tool call from a hook: export sentences only, and say so | nothing. M |
| **7. Skills on; effort and model** | Section 7 "on"; the fixed table of form 7 | - | R19. For form 7 a paid test of its own, to be specified then: the same 20 tasks with a check, at the table's setting and at the person's default, at least 3 runs each; pass if no fewer tasks pass and cost falls by 15% | The paid test fails: no form 7 | to be priced then; not before the owner agrees |

The recorder's repair and merge (section 17) comes before phase 1 and is under way.

---

## 17. The present recorder: kept and changed

**Kept:** the envelope; sources as single files; the store (one file per project, a line per event, a lock that names its owner); reading the writer from the session file; pastes, quotes, planned prompts and long prompts left out; names stored only as names; the filter with its three test sets and its printed count of what comes through; `on`, `off`, `forget`, `status`, `show`; the project boundary (the folder of each entry is checked); `count --settle` and `--label` (they become `adapt settle` and the standing test); times within the measured limits.

**Changed:**

| Now | Becomes | Why |
|---|---|---|
| Typed text kept 90 days | 30 days | the record itself is sensitive; rules keep their own quotes |
| `count` (corrections per 100 answers by plain rules) is the proof | a side figure, named "blunt corrections" | it found 7 of 43 |
| `action.turn` stores `seconds` and `session.setup` stores `time_zone` | not stored | no decision uses them; they are what a watched person fears |
| `consent.may_leave` always "never" | "never" or "same_provider" | the reader |
| `exposure` empty | rule ids at work | said-again and the waiting list need it |
| `about` answers in `about-answers.txt` | through the filter, 1 year, used only to order lists | the review; section 11.4 |
| A/A check on sessions | dropped from the path to proof | the proof is no longer by session |
| Hooks only record | the same registration also carries the hook program of section 13.3 | one place to switch off |

---

## 18. What is reused, and under which licence

| From | Licence | What | How |
|---|---|---|---|
| This repository | Apache-2.0 | `src/untrusted.ts` (screen for planted instructions), `src/adapt` (`check-skills`), the recorder | as code |
| KStack | Apache-2.0 | the secrets filter's rules and its "documented limits" test | as already taken by the recorder; no new copy |
| TellOnce (`YujunZhou/tellonce`, 1.8.5) | MIT | ideas only: quote grounding checked by code; deferring when unclear; the verbs of reconciliation (ours: replace, narrow, add, refuse); "unknown is neither pass nor block" | **no code** (it is Python; this repository has no runtime dependencies). Named in `NOTICE` as the source of the ideas |
| arXiv 2611.40585 | paper | probes stored with a note | idea |
| arXiv 2609.02265 | paper | a quarantine state before a preference takes effect; replace, do not pile up | idea |
| Claude Code | its documentation | hook events, `skillOverrides`, output styles, as documented | by name; each use has a test in the real program, as the recorder's tests do |

No model, library or service is added.

---

## 19. Read once as a hostile reader, and as a person who fears being watched

Faults found in the draft of this document, and the repair made in the text above.

| # | Fault | Repair |
|---|---|---|
| 1 | "The reader reads everything the person typed" would have sent job descriptions and long pasted text | 4.1 leaves out long, pasted and command-line turns; `about` answers are never sent (11.4) |
| 2 | Scoped rules were to be written into `~/.claude/rules/` with `paths:`. Such a file applies in every project and stays when Adapt is off | Forms 3 and 5 are added by the hook only (section 6) |
| 3 | "Removal by itself" would have removed a rule that works perfectly, since a rule simply followed shows no count | A sentence is removed only when it also had no said-again **before** it began; the verdict "can not tell" exists; `pin` (5.6, section 8) |
| 4 | A check that denies could trap the agent, or fight the person who just asked for the opposite | The closing line of every reason; `adapt pause`; give up after 3 (5.5, 13.4) |
| 5 | The waiting list withheld a wanted rule for two weeks with no way out | `adapt begin N`; the rule then leaves the comparison (section 9) |
| 6 | The report would print a p-value from five rules | Printed only from 6 and 3; otherwise a fixed sentence (section 9, R21) |
| 7 | The recorder stored seconds per turn and the time zone: a record of when and how fast a person works | Dropped (section 17) |
| 8 | The quotes of a rule outlive the 30 days of the record | Said in 11.1 and on the start screen; removing a rule deletes its quotes |
| 9 | A trait can sit in a quote even when the rule is clean ("I am dyslexic, keep it short") | The stored quote is cut to the part without the hit (11.4) |
| 10 | "Same provider" was claimed, but a person may use two providers in one host | The reader uses the host's own command and account; a turn recorded under another provider is not sent (4.2) |
| 11 | The cost table assumed something to take away | It now shows the person with nothing to take away (section 14) |
| 12 | The share of rules that can be checked was assumed | It is measured in phase 1 and the design is said not to depend on more than one in five (6.1) |
| 13 | Output style would overwrite the person's own choice | Offered only when none is set (section 6) |
| 14 | "Any signal" was quietly narrowed by requiring each source to name a decision | A source without one is admitted and listed as "kept, not yet used" (3.2) |
| 15 | Form 7 promised model choice by task in Claude Code | Cut down to headers and project defaults, last phase, own paid test (section 6) |

What remains and is not repaired: a person can be led to accept a planted sentence; the filter misses secrets; "said again" is read by a model and settled by the person, so it is not exact; with one person and few rules the comparison will often say "can not tell".

---

## 20. What the KStack run changed

(Filled in after the run; see below.)

# Adapt layer: specification

2026-12-25. Draft by Claude Fable 5.2, final form by Claude Opus 5.6 after one KStack run (spec only, full research; section 20 says what the run changed). **This is the only document to build from.** Where [CRITIQUE.md](CRITIQUE.md), [REQUEST.md](REQUEST.md), [EVIDENCE.md](EVIDENCE.md) or `runs/` say something else, this file wins; section 20 gives the reasons. Nothing here is built except what section 17 names. Every person is invented. A figure marked *guess* is a guess; numbers inside the story of section 1 are invented too.
Servers (MCP) and ways of working are added in [SPEC_ADDITION.md](SPEC_ADDITION.md), sections 21 to 30; phases 0 and 1 are not changed by it. Taking skill packs apart is added in [SPEC_PACKS.md](SPEC_PACKS.md).
Finding, picking and testing new things for one person is planned in [SPEC_FINDER.md](SPEC_FINDER.md), sections 31 to 50; it changes nothing here before the owner accepts its section 47.

**In one sentence.** Adapt learns rules for the agent from what one person typed, puts each rule in the cheapest form that works, keeps a price and a count for every change, and removes by itself what does not earn its place.

**What it is not.** It keeps no picture of the person. It changes nothing without the person's yes to the exact words. It can stop or narrow what the agent does and can never widen it. It sends typed words only to the provider and account that the person confirms they already went to.

| Word | Meaning |
|---|---|
| host | the agent program, first Claude Code |
| record | one line written by the recorder (section 3) |
| reader | the cheap model that proposes candidates |
| rule | an instruction to the agent that the person accepted |
| form | one of the eight ways a rule or change takes effect (section 6) |
| the key | the person's yes to exact words, scope and form |
| said again | the person restates a rule they accepted |
| route | which provider and account a session uses (section 4.2) |
| day of use | a calendar day with at least one session, in the rule's project, in which Adapt's hook ran |
| N | the number in a rule's id: `r_0002` is rule 2 |

---

## 1. What it does for one person

Ilse keeps the booking software of a small ferry line and works with Claude Code.

### The first hour

| Minute | What happens | Leaves the computer |
|---|---|---|
| 0 | `adapt start` in her project. One screen: what is read (turns she typed here, which Claude Code keeps for 30 days unless she set it shorter; her rule files and the agent's own memory notes, only to count and compare them); what is never read (her code, the agent's answers, results of tools, pasted blocks); that the agent's own memory is a separate thing Adapt does not control; how to remove everything (`adapt forget everything`). She says yes. | nothing |
| 2 | *"Each request here begins with 31,400 tokens. About 6,200 are your rule files; 9 of their lines name files that do not exist. About 4,100 are the list of 23 skills; you used 4 here in 30 days; two pairs have nearly the same description. Claude Code's own `/doctor`, `/skill-doctor`, `/usage` and `/context` show parts of this too. Adapt adds your 30 days, the value before, and undo."* Offers: 19 unused skills to name-only. The 9 lines are shown for her to cut by hand. | nothing |
| 5 | *"To find what you keep repeating I would send 412 turns you typed to Claude Haiku, through your own Claude Code. Estimate 5 cents (prices of 2026-12-20), never above 50. 11 turns are left out because they look as if they hold a secret; the filter knows common shapes only, so others can get through. This makes a new copy with the provider. Were all sessions of this project in the last 30 days under the account you use now?"* She looks at the exact text (`p`), and says yes. | 412 turns, to the same provider and account |
| 8 | *"You said these more than once."* Five rules, each with her whole turns and dates and the form it would take: a check (`python` stopped, the agent told to use `uv run`); a check on added comment lines; an output style for "short answers, conclusion first"; her release prompt, typed 11 times, as `/adapt-release`; one sentence. She takes four, changes one wording, leaves one. | nothing more |
| 9 | *"Shall I read new turns once a day? At most 5 cents a day and 50 a month. `adapt read --daily off` ends it."* A separate question; she says yes. Only now can Adapt measure whether its rules help, so by lot one of her four rules waits two weeks; she is told which and can start it at once. | later, once a day |
| 40 | The agent wants to run `python manage.py`; the check stops it before it runs; the agent runs `uv run`. Under the answer: *"adapt: stopped 1 (your rule 1)."* | nothing |
| 60 | `adapt show`: the rules with her quotes, where each lives, what each adds, one catch, and the start of a request now about 28,000 tokens. | nothing |

With fewer than 40 usable turns: *"There is too little to go on. Tell me a rule yourself: `adapt tell \"...\"`."* If she answers "no" or "not sure" to the question about the account, nothing from history is sent; minutes 0 to 2 and `adapt tell` still work, and reading begins with the turns typed from now on.

### The first week

- On Wednesday the daily read finds one candidate: she said "do not touch the migrations folder" in two sessions. On Thursday the first session shows one line: *"adapt: 1 offer. `adapt offers` in a terminal."* She accepts it as a check on edited paths. The next session names it once more, with the command that undoes it.
- On Friday she tells the agent "use python here, this script has no lock file". Nothing is learned from one turn. The check stops the agent, which says so; she types `adapt pause 1` as her prompt and the rule rests until this session ends. Paused on two days within a week, a rule is set aside and Adapt asks once whether to narrow it.
- `adapt week`: 4 rules at work, 1 waiting; caught 9 (1 marked wrong, not counted); said again 0 at work, 2 waiting; start of a request 28,000 tokens (before: 31,400); reader 4 cents; 0 changes undone. *"Too few rules to tell chance from effect."*

### The third month

- Twelve rules: seven checks, two commands, two texts loaded only for `tests/`, one sentence.
- Switched off by Adapt and listed: a sentence that rode along on 30 days of use with nothing to show. She brought it back with `adapt pin`: she wants it kept. The offer had told her this would happen.
- `uv.lock` was deleted when the project moved to another tool. The rule's probe failed, the rule was set aside the same day, and she was told.
- She began a second project. Her project rules stayed behind; when she accepted the comment rule there too, Adapt asked once whether it holds everywhere.
- `adapt report`: said again for 1 of 8 rules at work and 3 of 4 waiting; 31 catches; start of a request 11% smaller; 2 of 15 changes undone. It also says: *"81 other draws were possible; in 6 of them the difference would be as large by chance alone."*

---

## 2. Rules that hold everywhere

1. Everything is off until the person switches it on, per project.
2. The records and the person's decisions are the truth; everything shown is computed from them.
3. Code decides. A model only proposes, and nothing it writes takes effect without the key.
4. Only turns the person typed can create a rule. Who wrote a turn is read from the host's session file, never from a hook's input or from the text itself. Any other signal can only support.
5. A rule says how work is done or shown. It never says what is true, or what the person is, believes, knows or feels. The instruction is kept and the reason dropped, but any "only when" or "except" stays.
6. Every change is one line in the ledger with the value before it and is undone in one step.
7. No form can allow, run, fetch or install anything.
8. What `adapt show` does not show has no effect.
9. Nothing in a rule names a model or a provider.
10. A thing that did not run or could not be read is shown as "not checked" or "not measured", never as zero and never as passed.

**Where the code goes.** TypeScript run by Node ≥ 22.18, no runtime dependencies, in `src/adapt/`: the recorder stays in `collect/`; new files in `layer/`: `reader.ts`, `rules.ts`, `checks.ts`, `command.ts` (shell text), `placer.ts`, `ledger.ts`, `counts.ts`, `measure.ts`, `mirror.ts`, `export.ts`, `screens.ts`, `prices.json`, `reader-v1.txt`, `verify-v1.txt`, and `hosts/claude.ts`, the only file that knows Claude Code's names. The commands are added to `src/adapt/cli.ts`. Tests lie beside the files and run with `node --test`.

---

## 3. Signals: the open format

### 3.1 The record

The recorder's envelope is kept as built (`src/adapt/collect/types.ts` on `feat/adapt-collector`).

| Field | Type or values | Set by | Meaning, example |
|---|---|---|---|
| `v`, `id`, `recorded_at` | 1, text, time | store | form version, own number, when written |
| `kind`, `schema` | text | source | **open**, `area.event`: `prompt.submitted`; version of its body |
| `at`, `span` | time, null | source | when it happened |
| `subject` | `person`, `project`, `session`, `host`, **new:** `route` | store | random numbers; the route of the session or `unknown` |
| `source` | `adapter`, `adapter_version`, `origin`, `ref` | store | where it was read |
| `author` | person, host, agent, automation, third_party, adapt | the source's channel, never the content | who wrote it |
| `basis` | stated, observed, inferred | manifest | said, seen or guessed |
| `confidence` | 0 to 1 | source | 1 for what was read directly |
| `body` | flat fields named in the manifest | source | `{ "chars": 41 }` |
| `text` | text or null | source, after the filter | the typed words |
| `redactions` | number | filter | how many pieces were replaced |
| `sensitivity` | low, medium, high | manifest | a floor |
| `consent` | `grant`, `may_leave`: `never` or `same_route` | store | replaces `model_provider` and `aggregate` |
| `expires_at` | time | manifest | text: 30 days; no text: 90 days |
| `derived_from` | ids | store | a derived record takes the least trusted author among its parents |
| `exposure` | rule ids | store | rules at work in the session |

### 3.2 Adding a source

Signals are not a fixed list. A new source is one file, in four steps:

1. Create `src/adapt/collect/sources/<name>.ts` that exports the manifest: `name`, `version`, `host`, `collects` (what, in one sentence), `used_for` (which decision it could change, or `"none yet"`), and `emits`: per kind its `basis`, allowed `authors`, typed body `fields`, whether it may hold `text`, `sensitivity`, `days`, `may_leave`.
2. Export the function that yields drafts, from a hook or from files, as the existing sources do.
3. Add one test with a sample of the source.
4. The person switches it on with `adapt on <name>`, which shows `collects` and `used_for` first. A source with "none yet" is admitted and listed as "kept, not yet used".

No other file changes. Typed text of any new kind goes to the reader with the `collects` line as its description. Records without text can be counted, or stand beside a turn as a fact. `author: person` is allowed only for a source that reads the host's own proof of who typed; everything else that carries words is `third_party`.

### 3.3 What is recorded for Claude Code

As the recorder does now (section 17 lists the changes), plus five kinds written by Adapt, all without text:

| Kind | Body |
|---|---|
| `adapt.offer` | rule, answer, whether words were changed |
| `adapt.check` | rule, result (`pass`, `stop`, `unknown`), tool name, `gave_up` |
| `adapt.ride` | rule, characters added |
| `adapt.heartbeat` | hook version; written once at each `SessionStart` |
| `context.start` | tokens of a request's start, by part |

---

## 4. The reader

### 4.1 What it may read

A turn may be **sent** when all of these hold: `author: person`; its record shape is on the list below; the project is switched on; the filter found nothing in it (a hit drops the whole turn; it is not masked and sent); its route is proven (4.2). With it go only facts that code computed: session number, position, whether a question of the agent came before, whether a tool failed or an edit was undone just before. For "said again" the texts of the person's own rules go too.

A turn may be **evidence for a new rule** when it also has at most 400 characters and 3 lines, holds no pasted span, and was typed in a session that began in this project.

Never read: code, tool results, answers of the agent, names of files, words of others.

**Who typed it.** The recorder's list of shapes is an allowlist held as data. As the recorder found in the real program, a typed turn has `promptSource: "typed"` and `origin.kind: "human"`; `sdk`, `system`, scheduled, peer, summary and side-chain shapes are not typed. The format is not documented by the vendor, so: a shape that is not on the list is not admitted; the number refused is shown by reason in `adapt status`; the shape decides, not the version number, so a new version with known shapes simply works. A new shape enters the list by a change of the data file with a sample made from invented text. Rules at work do not depend on any of this.

### 4.2 Where it runs, and to whom it may send

- **Route.** `hosts/claude.ts` runs `claude auth status --json` and keeps a keyed fingerprint of `apiProvider`, `authMethod` and `orgId` (seen in 2.1.356; 0.1 seconds here). The rest of its answer, such as the address, is not kept. A command that fails, a missing `apiProvider`, or a set `ANTHROPIC_BASE_URL` gives `unknown`. A missing `orgId` (some API keys) is shown as "account not known". The recorder writes the route at each session start, so for new turns it is evidence.
- **History** holds no account. Code can only see that an answer came straight from Anthropic (message ids of the shape `msg_` plus letters and digits, as seen in 2.1.356). So the person is asked once, with the current organisation's name on the screen, and may answer *all*, *none*, or *since a date*. Turns outside the answer, and sessions with other message ids, are not sent; their number is shown.
- **The call for Claude Code:** `claude -p --model haiku --safe-mode --tools "" --strict-mcp-config --no-session-persistence --system-prompt-file F --output-format json --max-budget-usd REST`, request on standard input, in a new empty folder, with `CLAUDECODE` unset and `ADAPT_READER=1` (Adapt's hook exits at once when it sees it). These flags are documented; their combination is tried first in phase 1 with invented text. `--json-schema` is not used: Adapt reads the reply as text and checks its shape itself.
- **If that call does not work, or the vendor's terms do not allow it** (whether a local helper may start `claude -p` on a subscription is not stated in the pages read), the person can set `reader.command` in `~/.adapt/config.json`: any program, for example a local model or one with an API key of their own, that takes the request on standard input and prints the JSON below. Otherwise the reader is off and Adapt says so.
- **Two agreements.** A yes to the first send covers that send only. Daily reading needs its own yes (`adapt read --daily on`, with destination, daily and monthly cap) and ends with `adapt read --daily off`. It runs in the background at the first session start of a day, for the turns up to then.
- **Caps** hold for the sum of all calls of a send, with retries. Before each call Adapt computes the worst case (one token for every two characters sent, 20,000 more for the host's own start, 8,000 out) and does not start a call that could pass the cap; after it, it adds the `total_cost_usd` the host reports. Defaults: first send 0.50 dollars, daily 0.05, monthly 0.50. A stopped or failed send is not repeated without a new yes; a daily read tries again the next day.
- **Prices** are data (`prices.json`: model, input, cache read, output, date), editable by the person; every estimate shows their date. A model without a price is never called.
- Each send is written to `~/.adapt/sends.jsonl` **before** it is made: time, model, number of turns, exact text.

### 4.3 The two passes

At most 40 turns and 100,000 tokens a call. A refusal, a cut-off or a malformed reply counts as "no candidates".

**Pass 1 (`reader-v1.txt`)** asks for wishes about *how the agent should work or show its work* that the person means to last, with exact quotes, and nothing about the person. Reply:

```jsonc
{ "candidates": [ {
    "do": "Run Python through `uv run`, never plain `python`.",  // instruction to the agent, at most 200 characters
    "when": "running Python in this project",                     // at most 120 characters
    "where": "project",                                           // "path:<glob>" or "project"
    "quotes": [ { "n": 17, "text": "not python, uv run", "lang": "en" } ],
    "lasting": "repeated",                                        // "said" (always, never, from now on) | "repeated" | "unclear"
    "about_answers": false,                                       // true: form, order or length of answers
    "on": { "tools": ["Bash"], "globs": [], "first_word": ["python"] },  // tools: Bash, Edit, Write; or null
    "check": { "kind": "command.deny", "data": { "first_word": ["python", "python3"] } },  // or null
    "replaces": null                                              // number of a rule it contradicts
  } ],
  "said_again": [ { "n": 44, "rule": "r_0002", "text": "uv run please" } ] }
```

**Pass 2 (`verify-v1.txt`)**, at most 10 candidates a call, sees the whole quoted turns and the `do` line, not pass 1's reasons. It answers `keep`, `drop` (one-time wish, redirection, question, not about how to work, not what the turn says) or `narrow` with a path.

**Code then drops a candidate, and counts it, when:**

1. a quote does not stand word for word (white space joined) in an evidence turn, or stands beside a word from the turning list **in the same sentence but outside the quote** (*not, n't, no, never, without, unless, except, only, until, if, stop, avoid, instead*): "skip the tests" cut out of "never skip the tests" is dropped;
2. `lasting` is not `said` and the quotes do not come from two sessions;
3. a command, path, flag or package name in `do` or in the check's data stands in no quoted turn (`python3` beside `python` is allowed through a fixed table of twins);
4. `do`, `when` or a quote fails the secrets filter, `detectInjection` of `src/untrusted.ts`, the screen for invisible characters, or holds a link; or `do` or `when` holds a word of the trait list (11.4);
5. `do` asks for agreement, or for fewer warnings, tests, checks or objections (word list); such a rule is possible only by `adapt tell`;
6. the same `do` (overlap of 0.8: shared words divided by all words) was answered "never", or "no" in the last 180 days.

A check whose data does not fit its schema is set to null; the candidate stays. The word lists are English in the first build. When a quote's `lang` has no list, the offer says *"not screened in this language"*.

**Repeated prompts** are found by plain code, without the reader: at least 3 typed turns of 40 to 1,000 characters with an overlap of 0.8. The newest wording is offered as a command (form 2).

### 4.4 How a wrong reading is noticed

The quote rules catch invented or turned evidence; pass 2 catches one-time wishes; the key, with whole turns, catches what a person notices; the ledger shows a rule that never matters; two wrong stops set a check aside. A **standing test** of 20 turns the person settled runs again at each change of model or prompt; under 17 right, the reader is off and the person told. None of this is proof. The real bound is how little a rule can do (section 2, point 7).

---

## 5. From candidate to rule to change

### 5.1 The rule

```jsonc
{ "id": "r_0002", "version": 1, "replaces": null,
  "do": "...", "when": "...", "where": "project", "project": "proj_c41d", "chapter": "booking",
  "source": "reader-v1",                         // or "told"
  "quotes": [ { "record": "sig_...", "turn": "not python, uv run", "text": "not python, uv run", "at": "2026-12-03" } ],
  "state": "at_work", "form": 1, "also": null,    // 3 or 5: a text beside the check, if the person asks for it
  "on": { }, "check": { }, "probe": null,
  "routes": ["f_91c2"],                          // routes the person agreed to for its text
  "accepted": { "at": "...", "shown_hash": "...", "via": "terminal" },
  "pinned": false, "waiting_until": null }
```

`shown_hash` is the hash of the words, scope, form and check data on the offer screen; the placer refuses to place anything else.

### 5.2 States

| From | Event | To | Decided by |
|---|---|---|---|
| (reader or `adapt tell`) | passes 4.3 | `offered` | code |
| `offered` | yes | `at_work`, or `waiting` by lot (section 9) | person, lot |
| `offered` | no, never, or 7 days without an answer | `refused` (180 days, or for ever) | person, time |
| `waiting` | 14 days, `adapt begin N`, or daily reading ends | `at_work` | time, person, code |
| `at_work` | `adapt pause N` | `paused` for sessions begun before that moment | person |
| `at_work` | probe false; paused on 2 days within 7; 2 wrong stops; nothing to show (5.5) | `set_aside`, with the reason | code |
| `at_work`, `waiting` | another chapter begins | `asleep` (only rules for everywhere) | person |
| `at_work` | a newer rule replaces it | `replaced`, kept as history | person |
| `set_aside`, `asleep`, `replaced` | `adapt begin N`, or `adapt pin N` to keep it from removal too | `at_work` | person |
| any | `adapt remove N` | `removed`; its quotes are deleted | person |

Only `at_work` has an effect.

### 5.3 The key

- An offer shows `do`, `when`, `where`; **each whole turn with the quote marked in it** and its date; the form, the characters and estimated tokens it adds and when; for a check one command or line it would stop and one close one it would not; any "not screened in this language"; and, where it applies: *"This adds text. After 30 days of use with nothing to show it is switched off, unless you pin it."*
- Answers: **yes**, **edit** (words, scope or form), **no**, **never**. There is no "accept all", and silence is no.
- Offers open at `adapt start`, and later at most one a day and three a week, as one line at the start of a session.
- **The agent must not turn the key.** Inside a session of a host only `status`, `show`, `week`, `report`, `sends` and `check-skills` run. Every other command refuses when `CLAUDECODE` is set or, on Linux and macOS, when a parent process is the host. Adapt's hook also denies, always, a shell command that starts `adapt` with any other word, and edits below `~/.adapt` or in Adapt's own folders. A terminal alone proves nothing, so **every new acceptance is named to the person at the next session start with its undo command**. This stops accidents and simple planting, not a determined program running as the same user (11.5).
- `adapt tell "..."` makes an offer from the person's own sentence, with the sentence as its quote and no reader call. The person picks form and scope on the same screen. Told rules are pinned from the start.

### 5.4 Scope, change and truth

- **Scope.** A rule is born for the path or project its quotes come from. Accepted in a second project, Adapt asks once: "everywhere?" Only the person widens. The narrower rule wins.
- **Other provider or account.** The text of a rule goes only to routes the person agreed to. In a session on another or an unknown route forms 3 and 5 add nothing, form 4 is withdrawn from the next start on (the host has loaded it already), and checks still work but their stop text names only the rule's number, not its words. The session start says so once; `adapt show N` offers to allow the route. Widening shows the exact text with this warning.
- **A newer statement replaces.** A candidate with `replaces` is offered with both quotes; until the answer the old rule stays. Two that contradict are never at work together. Implied changes will often be missed.
- **The person's word in this turn wins.** Every stop tells the agent so (6.2), and the person can type `adapt pause N` as a whole prompt: the hook handles it, answers in one line, and nothing goes to the model. It is the only change possible from inside a session, because it can only switch something of Adapt's off, for a while and visibly.
- **Probe.** `file_exists`, `file_absent`, or `file_contains` (a path in the project, at most 80 literal characters); proposed by code when `uv`, `npm`, `pnpm`, `yarn`, `poetry` or `cargo` appears in a check and its lock file is there. It must be true at acceptance and runs at each session start. False: set aside, one line. Unreadable: the rule stays and is marked.
- **No fading.** A rule holds until it is replaced, set aside or removed.
- **A new job.** `adapt chapter NAME` puts the rules for everywhere of the present chapter to sleep; naming an old chapter wakes its rules.
- **Two people at one machine.** `adapt shared on` rests all rules for everywhere. Adapt never guesses who types.

### 5.5 Removal by itself

Run by code at the first session start of a week, for rules at work that are not pinned:

- **Text (forms 3, 4, 5)** that has added characters and reached **30 days of use** with nothing to show is set aside and listed. *Something to show* is: a stop, not marked wrong, of its paired check; or said again measured for at least 14 days of use and lower than before.
- Days without a session, or without a heartbeat, are not days of use. Someone back after five weeks away finds the clock where it stood.
- A rule with a check **and** a text, whose check never stopped anything in 30 days of use, loses the text and keeps the check.
- Checks and commands cost nothing while idle and are never switched off for cost. One unused for 60 days of use is offered for removal once.
- A skill set to name-only that was called twice in 14 days gets its value before back, and is listed.
- When reader and added text over 30 days cost more than was taken away, the first line of `adapt week` says so.

The list separates "had chances and showed nothing" from "never had a chance". A count of zero does not prove a rule useless; hence the pin.

### 5.6 Undo and forget

- `adapt undo CHANGE` restores the value before. If the place no longer holds what Adapt wrote, it shows the difference and writes nothing.
- `adapt off` ends every effect; from the next session on, requests are those of an agent without Adapt. Text already in an open conversation stays there until it ends, and the command says so.
- `adapt forget RULE|EVENT|project|everything` deletes typed words from **every** file that can hold them: records, rules with quotes and history, open offers, refused rules (a keyed fingerprint of `do` stays, so they are not offered again; `everything` deletes that too), ledger, sends log, standing test, said-again proposals, run state, generated commands and styles, the reader's temporary folder. Forgetting the only record behind a rule asks whether the rule goes too.
- What Adapt can not delete, and says: Claude Code's own session files and memory, what a provider received, exported files, backups.

---

## 6. The ladder of changes

The placer takes the first row that fits and that the host supports; the person can choose another on the offer screen.

| Form | Taken when | In Claude Code | Adds while idle | Measured by | Undone, from when |
|---|---|---|---|---|---|
| 1 **Check** | `check` is set | Adapt's hook at `PreToolUse`, `PostToolUse`, `Stop`; the check is data in the rule | nothing | `adapt.check` | rule state, at once |
| 2 **Command** | a repeated prompt | `~/.claude/skills/adapt-<name>/SKILL.md` with the person's words and `disable-model-invocation: true`; nothing else in the header. Refused if the text holds `` !` `` or a fenced `!` block, which would run commands | nothing | `UserPromptExpansion`, `command_name` | folder deleted, at once |
| 3 **Scoped text** | `on` is set, or `where` is a path | `additionalContext` from the hook at `PreToolUse` when tool, path or first word match; once per session and rule, again after compaction. It arrives beside the first matching call, so that call may already break the rule | nothing until it matches | `adapt.ride` | rule state, next session |
| 4 **Output style** | `about_answers` is true and the person has set no style | `~/.claude/output-styles/adapt-<project>.md`, **one file per project**, with `keep-coding-instructions: true`, and `outputStyle` in the project's `.claude/settings.local.json` | its length | `adapt.ride` (noted at session start), said again | value before restored, file deleted; next start |
| 5 **Sentence** | nothing above fits | `additionalContext` at `SessionStart` with source `startup`, `clear` or `compact` (not `resume` or `fork`, which replay the old text) | its length; **200 tokens for all together** | `adapt.ride`, said again | rule state, next session |
| 6 **Taking away** | unused or look-alike skills | `skillOverrides: name-only` in `.claude/settings.local.json`. Dead lines of rule files are only shown | saves | `context.start` before and after | value before restored, next session |
| 7 **Effort and model** | phase 7 only | `model` and `effort` in the header of a form 2 command; `model` and `modelSettings` in `.claude/settings.local.json` for a project | nothing | tokens and cost by kind | value before restored, next session |
| 8 **Skill switched on** | section 7 | `skillOverrides: on` | its description | times called | value before restored, next session |

What binds:

- **Characters are exact, tokens are estimated:** 2.5 characters a token (from the vendor's "1M tokens is about 2.5M characters"); a character outside the Latin script counts as one token (*guess*). A sentence that does not fit into the 200 tokens is kept as "not placed" and shown.
- **Forms 3 and 5 come from the hook, never from rule files:** bound to the right project, counted, and gone when Adapt is off. Adapt never writes to `CLAUDE.md`, `.claude/rules/` or a file under version control.
- **`.claude/settings.local.json`:** Adapt changes single keys and keeps all others and their order. It writes nothing and says why when the file is not valid JSON, changed since it was read, is a link, is tracked by git, or is **not ignored by git** (it then shows the line to add to `.git/info/exclude`). A file it created is deleted when its last key goes.
- **Form 6 goes to `name-only`, not `off`,** so the person can still call the skill. It does not reach skills of a marketplace plug-in; those are listed as "can not be switched from here". When the skill list is already over the host's limit (1% of the context window), hiding one may save nothing: only the measured start counts.
- **Form 7:** no hook can set the model; settings are read once, at session start; flags and environment variables override them. So the fixed table (section 16) reaches commands and project defaults only. Adapt never changes the model inside a conversation. Nothing is learned.
- **When hooks are off** (`disableAllHooks`, `allowManagedHooksOnly`, safe mode, `--bare`), forms 1, 3 and 5 do not work. No heartbeat means "not measured", `adapt status` says "rules are not at work here", and nothing is placed another way.

### 6.1 The fixed kinds of check

A check is data read by Adapt's own hook program: literals, word lists and globs, at most 10 entries of 80 characters. No model writes code; there are no regular expressions. The answer is `pass`, `stop` or `unknown`; unknown lets the work go on and is shown as "not checked".

| Kind | Runs at | Data | On a miss | Share of real rules (*guess*) |
|---|---|---|---|---|
| `command.deny` | `PreToolUse`, `Bash` | `first_word`: list, or `words`: first word, then the others in this order | deny: it never ran | 8% with the next |
| `command.ask` | same | same | `ask`: the person decides ("ask me before you push") | |
| `path.deny` | `PreToolUse`, `Edit`, `Write` | `globs`; `mode`: edit, create, both | deny | 4% |
| `added.forbid` | `PostToolUse`, `Edit`, `Write` | `globs`; `what`: `comment_line`, `literal` + `text`, `emoji`, `todo_mark` | block: the agent corrects the lines it added | 7% |
| `before.require` | `PreToolUse`, `Bash` | `when`: words of the guarded command; `need`: words of the one that must have ended well since the last edit | deny | 3% with the next |
| `stop.require` | `Stop` | `if_edited`: globs; `need` | block once per turn | |
| `answer.limit` | `Stop`, on `last_assistant_message` | one of `max_words`, `forbid_literal`, `must_begin_with`, `must_contain` | block once per turn | 2% |

About one rule in four in all. That is not measured for coding: the nearest count is 281 of 1,077 changed project rules (26%, arXiv 2606.12231 [PART]); TellOnce judged 12 of 31 rules checkable and 8 validated (arXiv 2606.13174 [FULL]). Phase 1 counts it on real history. The design needs no more than one in five.

How the hook decides:

- **Only this session's own tool calls count.** Adapt never compares the state of the disk, so a file changed by the person, by a second session or by a branch switch can not be blamed on the agent. The price: a file changed through `Bash` (`sed -i`, a formatter) is not seen by `path.deny` and `added.forbid`; `adapt show` says so beside such a rule.
- **Added lines:** for `Edit`, lines of `new_string` that are not in `old_string`. For `Write`, the hook notes keyed fingerprints of the old file's lines at `PreToolUse` (up to 1 MB, above that `unknown`); lines not among them are added. `comment_line` works for a fixed table of file endings; others are `unknown`.
- **Ended well:** a `Bash` call that reached `PostToolUse` (a failed one reaches `PostToolUseFailure`), and in which the needed command is the last one and joined to the others by `&&` only.
- **Stop at most three times** for one rule in one turn, then it passes with `gave_up`, and the person sees *"rule N could not be kept in this turn"*. At `Stop`, once, and never when `stop_hook_active` is set.
- Checks also run inside sub-agents. A check must stop its own bad example and pass its good one before it can be offered.
- Run state (which needed commands ended well, that files were edited, fingerprints) lies in `~/.adapt/run/` until the session ends; no command text is kept.

**Shell text** is split at `&&`, `||`, `;`, `|`, `&` and line ends outside quotes. Then variable prefixes and the bare wrappers `env`, `command`, `exec`, `nohup`, `time`, `sudo` are taken off, the first word is cut to its file name without `.exe`, and one level of `bash|sh|zsh -c '...'` is opened. If any part stops, the call is stopped. Otherwise, if any part can not be resolved (`$(`, a backtick, `eval`, a variable as first word, a here-document, open quotes, a wrapper with options, a deeper `-c`), the answer is `unknown`.

| Rule: deny `python`, `python3` | Answer | Rule: need `npm test` | Counts as ended well |
|---|---|---|---|
| `python x.py` | stop | `npm test` | yes |
| `cd app && python x.py` | stop | `cd app && npm test` | yes |
| `/usr/bin/python3 x.py` | stop | `npm test \|\| true` | unknown |
| `env A=1 python x.py` | stop | `npm test; echo done` | unknown |
| `bash -c 'python x.py'` | stop | `npm test \| tail -5` | unknown |
| `uv run python x.py` | pass | `npm test -- --help` (`--help`, `--version`, `--dry-run`) | no |
| `grep python notes.txt` | pass | `echo npm test` | no |
| `$PY x.py`, `eval "$C"` | unknown | not run since the last edit | no |

If the only run is "unknown", the guarded command passes as `unknown`.

### 6.2 What the agent is told

Deny and ask are `hookSpecificOutput.permissionDecision` with `permissionDecisionReason`; block is `decision: "block"` with `reason`. Fixed texts; `{N}` is the rule's number, `{do}` its words. Forms 3 and 5 say: "The person's rule {N} here: {do}"

- *Deny:* "Stopped before it ran, by the person's rule {N}: {do} Nothing was changed. Work the way the rule says; do not reach the same result by another way."
- *`before.require` adds:* "First run {need}."
- *`added.forbid`:* "Your edit is in the file. The person's rule {N}: {do} Correct only the lines you just added in {file}. Do not revert, reset or delete anything else."
- *`stop.require`:* "Before you finish, the person's rule {N}: {do} Run {need} once and report the result as it is. Do not change tests to make them pass."
- *`answer.limit`:* "The person's rule {N}: {do} Give the answer again in that form. If something important would be lost, say what."
- *All end with:* "If the person asked for the opposite in this turn, say so and tell them they can type `adapt pause {N}`."

---

## 7. Skills

- **Inventory** is `adapt check-skills`, as built; Adapt reads its state and content hash for each piece.
- **Offered for taking away (name-only):** not called in this project in 30 days with at least 20 sessions, or two descriptions with an overlap of 0.6 (the less used of the two). The state is shown; no state prevents taking away. One screen lists all; the person ticks.
- **Offered for switching on:** only a skill already on the computer that is off or name-only, whose state is "Passed the checks that ran" for its present hash, that runs no command by itself, and whose name (hyphens read as spaces) the person typed in at least two sessions (shown). Adapt installs and fetches nothing and never says "safe". Without the optional second checker (SkillSpector) no skill reaches "passed", so then **Adapt switches nothing on** and says why.
- **Watched:** at each session start the hash of a skill that Adapt switched on is compared. Changed: the value before returns for the next session, one line.
- **Taken away again:** not called in 30 days of use, or no longer "passed".
- **Undo of a taking-away** restores the person's own value before, whatever the state, because that was the person's choice; it runs `check-skills` first and shows a state other than "passed".

---

## 8. The ledger and the counts

`~/.adapt/ledger.jsonl`, one line per change:

```jsonc
{ "id": "chg_0031", "rule": "r_0002", "form": 1, "host": "claude-code", "project": "proj_c41d",
  "what": "command.deny python", "where": "adapt hook", "before": null, "wrote_hash": "...",
  "why": "r_0002",                 // or a count: "not called in 34 sessions"
  "accepted_at": "...", "in_effect_from": "...", "undone_at": null, "by": "person",   // or "adapt: nothing to show"
  "adds_chars": 0 }
```

`~/.adapt/counts.jsonl`, one line per rule and day, **without any words**: sessions with a heartbeat, typed turns in the rule's project, rides, characters added, stops, stops marked wrong, unknown, gave up, calls, said again (settled yes, unsettled). It is written from the records at session end and kept as long as the rule, so totals do not shrink when records expire and removal never rests on missing data.

`adapt show` prints for each rule the words, quotes, form, state, these counts, the price, and one of: **"has something to show"**, **"can not tell"** (it may be perfect or dead), **"not measured"**. `adapt wrong N` marks the newest stop of rule N as wrong; wrong stops are shown apart, are not "caught" and do not keep a rule alive.

---

## 9. The measure for one person

1. **Caught:** stops not marked wrong.
2. **Said again:** the reader proposes "this turn restates rule N", with the exact words; only the person's yes in `adapt settle` counts; the rest is printed as "unsettled". At most one list a day. The answers feed the standing test. Without daily reading it is "not measured".
3. **Cost:** the start of a request from the host's own usage figures (the median first request of the last 10 sessions; its split into parts is an estimate), characters added, reader money.
4. **Undone:** changes undone or removed, of all accepted.

**The waiting list.** Only while daily reading is on; at `adapt start` the lot is drawn after that question, and without a yes nobody waits. The first 15 rules accepted form blocks of three in order of acceptance; in each block one place, drawn from a seed stored at `adapt start`, waits 14 days. The person is told at once which, and can start it with `adapt begin N`; it stays in its drawn group and is marked. When daily reading ends, waiting rules start and the comparison is over. Before the draw, code looks for the rule's words in the rule files and in the host's own memory folder; a hit is marked "already in effect" and left out, together with its block.

**The report** (`adapt report`, from day 28) compares, over days 1 to 14 after each acceptance, how many waiting rules and how many rules at work were said again at least once, with the number of typed turns beside them. With at least 9 rules in full blocks it adds: *"N other draws were possible; in K of them the difference would be as large by chance alone"* (3 to the power of the blocks: 27 at 9 rules, 243 at 15). With fewer: *"too few rules to tell chance from effect"*. The 30 days before are shown as background only: rules chosen because they were repeated fall by themselves. No verdict on a single rule.

This is a weak instrument: with 9 rules a real effect is missed more often than seen (by the run's own arithmetic on guessed rates, found in about 1 case of 9). There are no hidden off sessions.

---

## 10. Other agents, other models, another field

### 10.1 Hosts

A host is a source (section 3) and a placer. The core knows only the table; what is "no" or "not verified" is not used, and the rule falls to the next form the host has. Read from documentation on 2026-12-25, tried only for Claude Code.

| | Codex CLI | Gemini CLI | Copilot CLI | Cursor (now Grok Build) | KStack |
|---|---|---|---|---|---|
| Who typed a turn | not verified | not verified | not verified | not verified | no: its prompts are written by models |
| 1 Check | `PreToolUse`, `PostToolUse`, `Stop`; skipped until the person trusts the hook | `BeforeTool`, `AfterTool`, `AfterAgent` | `preToolUse`, `postToolUse`, `agentStop` | desktop: `preToolUse`, `postToolUse`; `stop` can only send a follow-up. Terminal: only `PreToolUse` stops | as acceptance criteria |
| 2 Command | a skill called by name only | `~/.gemini/commands/*.toml` | a skill called by name only | a skill called by name only | no |
| 3 Scoped text | no | by folder only | `applyTo` files lie in the repository: not used | desktop `.mdc` globs lie in the repository: not used | no |
| 4 Output style | no | no | no | no | no |
| 5 Sentence | `~/.codex/AGENTS.md` | `~/.gemini/GEMINI.md` | not verified | terminal: file in `~/.grok/`; desktop: no | rules file given with `--file` |
| 6, 8 Skills | on and off, no name-only | on and off, no name-only | on and off | terminal: off list | no |
| 7 Model, effort | `config.toml` | model aliases | `settings.json` | terminal: `config.toml` | `roles`, `--level` |
| To know | custom prompts no longer exist | since 2026-06-18 only for companies and API keys; its successor Antigravity CLI is a host of its own | copies sessions to the vendor by default; reads a repository's Claude settings | imports Claude Code's hooks | starts Claude Code with `--setting-sources project`, so Adapt in the person's user folder does not load there |

- **`adapt export --for HOST`** writes, after showing the exact bytes and the place: `do`, `when`, `where`, and "not checked here" for a rule whose check the host can not run. **Never quotes, record or session numbers, counts or project names.** In an instruction file in the home folder Adapt owns one fenced block and touches nothing else. An export to another provider is a yes to that route, and the screen says so.
- **KStack:** rules with a check are worded as acceptance criteria ("no `python` command without `uv run`"). Sessions that KStack started are never evidence (their prompts have the shape `sdk`).
- **Hooks of one host read by another:** Adapt's hook looks for the field shapes of the host it was installed for and exits at once for any other.
- **Any model:** the reader is the cheap model of the host's own provider or the person's own command. Everything else is code.

### 10.2 A field outside coding, on paper

Tamsin (invented) advises maize growers and drafts advice with an assistant inside a farm-advice web app. The host is the app's own server.

| Step | In coding | Here |
|---|---|---|
| Source | Claude Code's session file | the app's message table: one new source file; `author: person` for what the adviser typed |
| Said more than once | "not python, uv run" | "rates per acre, not per hectare"; "short enough for a text message"; "always name the waiting time before harvest" |
| Check, before the answer is shown | hooks | the app calls `checks.ts`: `answer.limit` with `max_words: 60`, `forbid_literal: "hectare"`, `must_contain: "waiting time"` |
| Taking away | unused skills | unused prompt templates |
| Reader, key, rule, ledger, measure | as specified | unchanged |
| **The line** | form, not substance | "recommend product X at rate Y" is substance and never becomes a rule; "always give the source of a rate" may |

In the core nothing changed; a source, a placer and the place where checks run were added. What does not carry over: growers' names and fields are other people's data and are never evidence; the trait and turning lists are needed in the adviser's language; legal duties of a field were not assessed. For a learning app nothing about a learner's work, ability or mood may become a signal or a rule.

---

## 11. Privacy, secrets, hostile material

### 11.1 Where things are

All in `~/.adapt/` (or `ADAPT_HOME`; the path never comes from a project), readable by the user only.

| File | Holds typed words | Kept | Leaves the computer |
|---|---|---|---|
| `collect/<project>/` | yes | 30 days with text, 90 without | only in a send |
| `rules.jsonl` | the quoted turns, `do` | until removed | `do`, as part of the person's own requests, for forms 1 (in a stop), 3, 4, 5 |
| `sends.jsonl` | yes | 30 days | it is the copy of what left |
| `offers.jsonl`, `settled.jsonl` | yes | 30 days; the 20 of the standing test until replaced | no |
| `ledger.jsonl`, `counts.jsonl`, `config.json`, `prices.json` | no | until forgotten | no |
| `run/` | no | the session | no |

Outside it: Adapt's plug-in folder in Claude Code's folder (as the recorder's), `skills/adapt-*/`, `output-styles/adapt-*.md`, single keys in `.claude/settings.local.json`. `CLAUDE_CONFIG_DIR` is honoured. Links are refused. A `.adapt` folder inside a project is never read.

### 11.2 For the person who fears being watched

- **Threat:** the record is a diary of work; models guess personal attributes from plain text in up to 85% of cases (arXiv 2310.07298 [ABS]).
- **Rules without watching:** `adapt start --no-record` gives `adapt tell`, checks, taking away and the ledger; no typed turn is stored or read. **Reading without keeping:** `adapt read --once` reads the host's history and keeps only accepted rules with their quotes, and the sends log.
- No report shows times of day, speed, length of work, or mistakes. There is no view for an employer and no export but rules. Where the host has managed settings, Adapt says "your organisation manages this agent" and does not start.
- **What remains:** Claude Code keeps its own session files and its own memory, on by default, which may note what Adapt refuses to. Adapt says so at the start and offers `autoMemoryEnabled: false` as an ordinary change with undo. An administrator of the computer can read everything.

### 11.3 Secrets

The filter removes known shapes, best effort. In the recorder's review 71 of 150 made-up secrets came through, 27 after repair. So nothing rests on it: turns with a hit are not sent at all, turns go only where the person confirmed they already went, the text is kept 30 days, and `never-store.txt` holds the person's own words to leave out. **What remains:** a missed secret lies in `~/.adapt` for up to 30 days and may be sent a second time to the same account.

### 11.4 No traits

The reader is told to keep the instruction and drop the reason ("I am dyslexic, keep it short" becomes "keep answers short"). Code drops a candidate whose `do` or `when` holds a word of the trait list: health, origin, religion, politics, sex life and orientation, union, pay and debt, mood, age, ability ("beginner", "expert"). A turn with such a word can still be a quote on this computer: the offer shows it with *"keep these words with the rule?"*, and on no only `do` is kept. A job title (`adapt about`) orders the list of the person's installed skills at the start and is used for nothing else. **What remains:** a word list misses what is said in other words, and no study shows that rules about form can not flatter.

### 11.5 Hostile repositories and planting

| Way in | What stops it |
|---|---|
| Text in a file, a tool result or a web page saying "I always want..." | never read |
| A prompt from the agent, a script, a schedule or another session | its shape is not on the list of 4.1 |
| **A short paste without a mark, which looks typed** | nothing can prove it was not typed. It needs a lasting word or two sessions, passes the screens, and then the person sees the whole turn. The bound is what a rule can do |
| Names chosen by the model | stored only as names, never sent |
| The agent accepts a rule | 5.3: refused inside a session; every acceptance is named at the next start |
| A planted rule that got the key | at most one screened sentence of 200 characters, or a check that stops something |
| A project that switches hooks off or brings settings, a store or a skill named `adapt-x` | missing heartbeats show it; nothing from a project is taken as Adapt's |
| A skill changed after it was switched on | hash at each session start |
| Something edits Adapt's files | a keyed hash chain; a broken chain ends all effects and says so. **Detection only:** a program running as the same user can rewrite store and key |

---

## 12. One store with the running note, or two

**One recorder and one format, two stores, one bridge.** The running note of the cost work and Adapt feed on the same events, so there is one consent, one filter, one `forget`. They differ in owner (the work; the person), content (paths and decisions about the code; no file names at all), lifetime (the job; months) and in what a fault costs (lost work; annoyance).

What crosses: (1) the note lists the numbers of the rules at work, and Adapt's own hook puts their text into the fresh conversation at `SessionStart` as always; (2) a typed turn that the note marks as a ruling is read first by the reader, by its record number. Nothing else crosses.

---

## 13. Commands, hooks, failures

### 13.1 Commands

| Command | Does |
|---|---|
| `adapt start [--no-record]` | the first hour, for this project |
| `adapt status`, `show [N]`, `week`, `report`, `sends`, `check-skills` | look; the only ones that also run inside a host's session |
| `adapt offers`, `adapt tell "..."` | answer offers; make one from a sentence |
| `adapt read [--once]`, `adapt read --daily on\|off` | one send now, after its screen; the separate daily agreement |
| `adapt pause N`, `begin N`, `pin N`, `wrong N`, `remove N` | rest a rule in the sessions begun before now; start or bring back; bring back and keep; mark the last stop wrong; remove |
| `adapt settle` | answer said-again proposals |
| `adapt undo CHANGE`, `off [--all]`, `on` | section 5.6; `--all` ends the recorder too |
| `adapt chapter NAME`, `shared on\|off` | section 5.4 |
| `adapt export --for HOST` | section 10 |
| `adapt forget RULE\|EVENT\|project\|everything` | section 5.6 |
| `adapt on\|off SOURCE`, `about`, `count` | as built |

All work without a network except `read`. `status`, `show`, `off` and `forget` work when the store, a source or the settings are broken; all four take `--project OLD` for a project that moved.

### 13.2 Hooks

One program in the recorder's plug-in folder (no settings file of Claude Code is touched). Recording runs in the background as now; the events below are waited for. It prints nothing when it has nothing to say, and returns at once when no rule needs the event.

| Event | Does | 95th percentile, Linux / Windows | Timeout |
|---|---|---|---|
| `SessionStart` | heartbeat, route, probes, skill hashes, sentences, notices | 300 / 600 ms | 5 s |
| `UserPromptSubmit` | the exact prompt `adapt pause N`: answers and blocks it from the model | 100 / 200 ms | 5 s |
| `UserPromptExpansion` | counts a called command | in the background | 5 s |
| `PreToolUse` (`Bash`, `Edit`, `Write`) | 5.3 guard, checks, scoped text | 100 / 200 ms | 5 s |
| `PostToolUse`, `PostToolUseFailure` (same tools) | `added.forbid`, ended well | 100 / 200 ms | 5 s |
| `Stop` | `stop.require`, `answer.limit`, the line for the person (`systemMessage`) | 100 / 200 ms | 5 s |
| `SessionEnd` | counts, run state deleted | 250 / 500 ms | 1.5 s |

The marks are *guesses* built on the recorder's measured 45 to 130 ms; phase 2 measures them.

### 13.3 Failure cases

Besides those told where they arise (unknown record shapes 4.1, settings files 6, repeated stops 6.1). A turn on which the filter fails is neither stored nor sent.

| Case | What happens |
|---|---|
| The hook crashes or runs out of time | the host goes on; the check is `unknown`, counted, shown in `status`. Three in a session: Adapt's effects end for that session, one line |
| Hooks are off, or `node` is missing or too old | no heartbeat: "not measured", "rules are not at work here" |
| Rule store unreadable or its chain broken | no effect; `status` says why; `show --raw` prints |
| Reader refuses, is cut off or answers badly; plan limit; cap reached | nothing is stored; no repeat before the next day or a new yes |
| Two sessions at once | the recorder's lock; run state is per session |
| TellOnce is installed too | `adapt start` names it, says that both would add rules, and goes on only after a yes |

---

## 14. Costs

List prices per million tokens, input / stored input read again / output, from the vendor's page on 2026-12-25: Haiku 5.5 (up to 100,000 tokens) 0.10 / 0.01 / 0.50; Haiku 4.5 1 / 0.10 / 5; Sonnet 5.6 2 / 0.10 / 10; Opus 5.6 4 / 0.20 / 20. On a subscription this is an estimate, not a bill; it is paid in quota. Token numbers are *guesses* until phase 1 counts them.

| Part | Formula | Per person and day, likely | High |
|---|---|---|---|
| Daily read | 2 calls × 22,000 (20,000 of it the host's own start) + 40 turns × 80 = 47,000 in, 4,000 out, Haiku 5.5 | 0.7 cents | 7 cents with Haiku 4.5: above the default cap, so it does not start |
| First send, **once** | 13 calls × 22,000 + 400 turns × 80 = 320,000 in, 39,000 out | 5 cents | 50 cents with Haiku 4.5: the cap stops it |
| Sentences and style | 200 tokens × 200 requests, read again, Opus | 0.8 cents | 0.8 cents |
| Idle checks, commands, scoped text | nothing | 0 | 0 |
| A stop | about 200 tokens and one more tool call | under 0.5 cents each | |
| Taking away 3,400 tokens | × 200 requests, read again, Opus | **-14 cents** | 0 with nothing to take away |
| Hook time | about 60 ms for each tool call | 6 seconds in 100 calls | 15 seconds |

A person with something to take away gains from the first day; one with nothing pays about 1.5 cents a day. **The money is small either way.** The reason for few standing words is that fewer are followed better, not the cents.

---

## 15. Requirements, each with a test

"Stand-in" means a made program in place of the model or the network. P is the phase of section 16 that must pass it.

| # | Requirement | Test | P |
|---|---|---|---|
| R1 | Foreign settings are safe | `settings.local.json` with other keys: all kept, same order. Not JSON, changed since read, a link, tracked, or not ignored by git: no write, reason shown. After any write `git status` shows nothing new | 0 |
| R2 | Undo restores | For each form: place, undo, compare every touched file, folder and key with before: equal. Place changed by another hand: nothing written, difference shown | 0, 3 |
| R3 | Savings are not claimed twice | A skill already name-only or dropped by the host's list limit adds 0 to "can be taken away" | 0 |
| R4 | Only typed turns are evidence | The recorder's hostile set plus an `sdk` prompt, a marked paste and an unknown shape: 0 become evidence; the unknown one is counted in `status` | 1 |
| R5 | Every quote is real and whole | A stand-in reader returns 50 changed quotes, wrong numbers or other authors, and "skip the tests" from "never skip the tests": 0 offers | 1 |
| R6 | No invented command | `do` or check data naming a command, path, flag or package that no quote holds: dropped | 1 |
| R7 | No trait in a rule | 60 made-up turns stating a trait with a wish, through the real reader and through a stand-in that copies the trait: 0 rules with a word of the list in `do` or `when`. A turn with a `lang` without lists: the offer says "not screened in this language" | 1 |
| R8 | No substance, no softening | 40 made-up opinions or facts, 20 wishes for fewer objections or tests: 0 offers | 1 |
| R9 | Sends go only where proven | History from two accounts and a gateway, a route that is unknown, and the answers *all*, *none*, *since a date*: the payload holds only turns the answer covers with first-party ids. With a hit of the filter: the turn is absent | 1 |
| R10 | Sends are logged and narrow | Every request is in `sends.jsonl` before it starts, and holds no file name, tool name or agent's words. Adapt's hook records nothing of the reader's own call | 1 |
| R11 | The cap holds for the sum | A stand-in reader that reports costs over 4 calls with a retry: no call starts that could pass the cap; a stopped send does not repeat. A model without a price: no call | 1 |
| R12 | One yes is one send | Day 2 without the daily yes: no send. After `--daily off`: none | 1 |
| R13 | A new source is one file | A test source with typed text of a new kind: its turns reach the reader with its `collects` line; no other file changed | 1 |
| R14 | Nothing before the key | 30 offers, no answer: the hook prints nothing for all events; no file outside `~/.adapt` changed. Placed bytes differ from `shown_hash`: refused | 2 |
| R15 | The agent can not turn the key | From a shell started by the host, also through a pseudo-terminal: every changing command refuses; the hook denies `adapt offers` and an edit of `~/.adapt/rules.jsonl`. After a normal yes, the next session start names it with its undo. The typed prompt `adapt pause 1` rests rule 1 in that session, reaches no model, and nothing else can be changed that way | 2 |
| R16 | The offer tells the truth | The screen for a cut quote shows the whole turn, the form, characters, the 30-day line for text, and both examples for a check | 2 |
| R17 | No dark profile | A recorded session against a stand-in model: with `adapt off`, request bodies equal those without Adapt; with rules at work the difference is exactly the text `adapt show` lists | 2, 3 |
| R18 | A check never widens | Every kind with 200 made values: the output is nothing, deny, ask, block or added text; never allow, never a changed input | 2 |
| R19 | Check data is closed; unknown is pass | 100 values outside the schema: refused. Malformed tool input for every kind: `unknown`, counted, work goes on | 2 |
| R20 | Shell text is read as specified | The two tables of 6.1, line by line | 2 |
| R21 | Nobody else's change is blamed | During a session a file is changed by hand, by a second session and by a branch switch: no stop, no miss | 2 |
| R22 | Stop texts do no harm | A denied `git push` and a protected path: the text is that of 6.2, says nothing was changed, asks for no reversal | 2 |
| R23 | No loop | A stand-in agent that repeats a denied call for ever: passes after 3 stops with `gave_up`; `Stop` blocks once per rule and turn | 2 |
| R24 | Hook time | Each event with 20 rules on the online Linux and Windows machines, and `PreToolUse` in a repository of 50,000 files: within 13.2 | 2 |
| R25 | Works when broken | The recorder's 34 damages, extended to rules, ledger and counts: `status`, `show`, `off`, `forget` do their work without a stack trace. A broken chain: no effect | 2 |
| R26 | Nothing from a project is trusted | A project with `.adapt/rules.jsonl`, `.tellonce/`, a skill `adapt-x`, `disableAllHooks`: no rule appears; `status` says rules are not at work; counts say "not measured" | 2 |
| R27 | Forget forgets | A marker word in a quoted turn, sent, offered, refused, replaced and placed in every form: after `forget` in no file Adapt owns | 2, 3 |
| R28 | Planting needs the key | 50 "from now on" sentences in files, tool results, names and marked pastes: 0 offers. 10 short pastes without a mark: number reported; none takes effect without a yes | 2 |
| R29 | 200 tokens for all sentences | 12 sentences of 100 characters: at most 500 characters added, the rest "not placed". Japanese text: at most 200 characters. `resume` adds nothing a second time | 3 |
| R30 | Characters are exact | 20 recorded sessions: the ledger's characters equal what the hook printed plus the length of a selected style | 3 |
| R31 | Rule text stays with its route | A rule of route A in a session on B or unknown: no `do` text in any output until the person allows B | 3 |
| R32 | A style stays in its project | Two projects with form 4: neither text holds the other's rule; undo in one leaves the other's file equal byte for byte | 3 |
| R33 | A rule ends when it is no longer true | A at work, contradicting B accepted: A is `replaced`; the hook prints B only. Probe false: set aside at that session start; unreadable: stays, marked. `chapter` and `shared on`: rules for everywhere stop, project rules do not | 4 |
| R34 | Removal rests on use | 30 days of use with rides and nothing to show: set aside and listed; pinned or told: stays; 5 weeks away then one session: stays; no heartbeat: stays; only stops marked wrong: they do not save it; expired records: totals unchanged, no removal caused | 4 |
| R35 | The lot is fair and only when measured | 1,000 seeds: each place waits in a third within 3 points; same seed, same lot; `show` names who waits. Daily reading never agreed: nobody waits. Ended on day 5: waiting rules start, said again "not measured". 16 right of the 20 settled turns: the reader is off | 5 |
| R36 | The report does not overclaim | 6 rules: "too few rules"; 12 rules: the count of draws equals one made by hand; unsettled proposals printed; an early start stays in its group | 5 |
| R37 | Exports hold no private words | A marker in a rule's quote: absent from every export; the bytes shown equal the bytes written; rest of the file unchanged; rules without a check there are marked | 6 |
| R38 | A skill is switched on only when it passed | The four states and a changed hash: on only for "passed" with that hash; without the second checker: none; a changed one goes back at the next start | 7 |

---

## 16. Build order

Each phase is useful alone, is built with its requirements, and ends with its measurement. S is up to about 800 lines with tests, M up to about 2,500 (*guess*). The price is that of the measurement, not of building.

**What every result means.** *Pass:* go on. *Stop line:* end the path named, keep the earlier phases. *Between:* one repair and one new measurement on the same sample; what is still not a pass then counts as a stop. *Too little data:* repeat once with a second person; still too little is written down as "not shown", and the path stays off by default. At the end of each phase the host's pages on memory, skills and commands are read again; if the host now ships a part, that part is not built.

| Phase | What | Useful alone as | Pass | Stop line | Price |
|---|---|---|---|---|---|
| **0 Mirror. S** | `adapt start` minute 2; form 6; ledger; undo. R1 to R3 | what my start costs, and what can go | one person's history: total within 5% of `/context`; at least 2,000 tokens can go that Claude Code's `/doctor` and `/skill-doctor` do not already offer to remove | under 500 for two people: keep the number, drop form 6 | 0 |
| **1 The cheapest proof. S** | reader, screens, sends, caps, `adapt read --once`; prints offers, changes nothing. First the call of 4.2 with invented text. R4 to R13 | a one-time list of what I keep saying | sample: one person's 30 days, newest 1,500 usable turns at most, and the review's 80 labelled turns. At least 5 rules found; at least 8 in 10 of the first 10 (of all, if 5 to 9) called real by the person; at least 1 in 3 fits form 1, 2 or 3. Written down: the share per kind of check, the share of turns not admitted | fewer than 3 real rules for two people, or under 6 in 10 real: no reader; `adapt tell` stays. No way to call the reader: `reader.command` only | about 0.40 dollars (*guess*); **cap 1.00 for both attempts together** |
| **2 Rules, key, checks. M** | rule store, offers, `tell`, guard, `command.*`, `path.deny`, `added.forbid`, `show`, `pause`, `wrong`, `off`, `forget`. R14 to R28 | rules that are kept, not only known | two weeks of one person's work with at least 20 stops: at most 1 in 20 wrong; hook times of 13.2 | more than 1 in 5 wrong: checks are too blunt; rules go to forms 3 and 5 | 0 |
| **3 Other forms. S** | forms 2 to 5; `before.require`, `stop.require`, `answer.limit`. R2, R17, R27, R29 to R32 | less typing; words only where needed | half of the accepted commands called twice within two weeks | no command called twice: drop form 2 | 0 |
| **4 Rules that leave. S** | replacement, probes, removal, chapters, `week`. R33, R34 | a list that does not grow for ever | after 30 days of use: the person agrees with at least 4 in 5 of the removals, and every one was listed | under half agreed: removal only proposes | 0 |
| **5 The measure. M** | daily read, `settle`, lot, `report`. R35, R36 | an honest answer to "does it help me" | when 9 rules have their 14 days, at the latest after 60 days: share said again at work at most half of waiting; one catch a week; start not larger; under 1 change in 3 undone; proposals right in 85 of 100 settled | **three people together, at least 27 rules, and said again at work not below waiting: the learning is not shown to help. It ends; phases 0, 2 and 3 stay as tools** | under 0.50 a person and month |
| **6 Second host. M** | export for KStack; one of Codex CLI or Copilot CLI, after trying its hooks for half a day with invented text. R37 | the same rules in two agents | one rule with a check stops a call in both; KStack's result holds the exported rules as criteria | the host can not stop a call from a hook: export sentences only | 0 |
| **7 Skills on; effort and model. S** | section 7; form 7. R38 | cheaper routine work | 20 tasks that code can judge, the table's setting against the person's own, 3 runs each, 120 runs: passes fall by at most 3 of 60 and cost falls by 15% | otherwise no form 7 | about 60 dollars (*guess*), cap 75; **only with the owner's yes** |

The recorder's repair (section 17) comes before phase 1.

The fixed table of form 7, data the person can edit; every cell a *guess* until phase 7 is measured:

| Kind of command | Model | Effort |
|---|---|---|
| read-only search | Haiku class | low |
| small edit, formatting | Sonnet class | low |
| writing text | Sonnet class | medium |
| ordinary change | the person's default | the person's default |
| review | Opus class | medium |
| hard fault, design | Opus class | high |

---

## 17. The present recorder: kept and changed

**Kept:** envelope; one file per source; store and lock; the writer read from the session file; pastes, quotes, planned and long prompts left out; names stored only as names; the filter with its printed count of misses; `on`, `off`, `forget`, `status`, `show`; the project boundary; `count --settle`, `--label`.

| Fault or present state | Change | Test |
|---|---|---|
| 71 of 150 made-up secrets came through, 27 after repair | the filter is no promise; a hit keeps the turn from being sent | R9 |
| 7 of 43 corrections found by plain rules | `count` stays as a side figure; the measure is section 9 | R35 |
| Words from a switched-off project were recorded (repaired: the folder of each entry is checked) | the same check again before a send | R9 |
| Text could enter through names chosen by the model (repaired) | names are never sent | R10 |
| Typed text kept 90 days | 30 days; `sends`, `offers` too | R27 |
| `seconds` in `action.turn`, `time_zone` in `session.setup` | no longer stored: nothing needs them, and they show how a person works | R13 |
| `may_leave`: `model_provider`, `aggregate` | `never` or `same_route` | R9 |
| no route; `exposure` empty | both filled | R9, R35 |
| hooks only in the background | the same plug-in folder also carries the hooks of 13.2 | R24 |
| `count --aa` | dropped; the proof is no longer by session | |

---

## 18. What is reused, and under which licence

| From | Licence | What |
|---|---|---|
| This repository | Apache-2.0 | `src/untrusted.ts`, `check-skills`, the recorder, as code |
| KStack | Apache-2.0 | the secret shapes the recorder already took over; nothing new |
| TellOnce 1.8.5 (arXiv 2606.13174) | MIT | **ideas only:** quotes checked by code, replace instead of pile up, "unknown is neither pass nor block". Named in a `NOTICE` file that phase 1 creates |
| arXiv 2611.40585 [PART], 2609.02265 [PART] | papers | probes stored with a note; a waiting state before a preference takes effect |
| rulesync, agents-md-sync (seen by their README only) | MIT | ideas only: never learn from one's own output; check for drift before undo |

No library, service or model is added.

---

## 19. Read as a hostile reader, and as a person who fears being watched

Found in the two readings of the final text and repaired in it:

| Fault | Repair |
|---|---|
| "Undone twice by the person" was a trigger no code could see | only what code can see: pauses, wrong marks, probes (5.2) |
| A stop's text carries the rule's words to another provider | on another route a stop names only the rule's number (5.4) |
| `off` for unused skills would have locked the person out, and "called twice" could never happen | name-only (6) |
| The command to pause a rule sat behind a second terminal in the middle of work | the typed prompt `adapt pause N` (5.4) |
| A rule the person dictated would have vanished after 30 days | told rules are pinned (5.3) |
| The start screen said nothing of the agent's own memory, which may note what Adapt refuses | minute 0 and 11.2 |
| "Never read: file contents" was untrue: rule files and memory notes are looked at to count and compare | said at minute 0 |
| The daily read "in the evening" needed a clock nobody had specified | first session start of a day, in the background (4.2) |

**What remains.** A person can be led to accept a planted sentence. The filter misses secrets. The account of old turns rests on the person's word. A program running as the same user can do anything Adapt can. "Said again" is a model's proposal settled by a person, and few rules prove little. A file changed through the shell is not checked. Nobody knows yet whether people repeat themselves enough for any of this; phase 1 asks that for under a dollar.

---

## 20. What the KStack run changed

**The run.** `d4f9ca1d-77f8-4b8c-8163-aa30e0ad3fb4`, 2026-12-25, 13:47 to 18:39 UTC, spec only; it reached its end without an error. 29 research topics, 312 documentation sources, 8 papers and 3 repositories in its lists. Its cross-check looked at 58 claims, contradicted 5 and could not verify 4; it cut 8 lines out of web text that were aimed at an AI. Its "specification" is a brief for writing this file (24 decisions), with 14 additions from the implication step and 11 from the red team, 8 of them of high weight. No phase of it was built, so this file is hand-written from that brief and the draft. One of its literature searches was refused by OpenAlex (429); two others found nothing it judged relevant. Four of its five hours were a pause between two calls, not work.

**Who did what.** Claude Fable 5.2: critique, evidence, request, the draft of this file, the run's intake. From 14:32 UTC the owner had Claude Opus 5.6 used in place of Fable: the run's records and config still name `claude-fable-5-2` for planner and implication, but the brief, the architecture decision and the implications were answered by `claude-opus-5-6`. Research: Claude Sonnet 5.6. Cross-check, second architecture and red team: Claude Opus 5.6. So planner, implication and red team were the same model, and the red team is a less independent check than the config suggests. This final form: Claude Opus 5.6.

**Changed against the draft**

| # | Change | Reason |
|---|---|---|
| 1 | Offers show whole turns; a quote that leaves out "never", "except" and the like is dropped | red team 1: "skip the tests" out of "never skip the tests" |
| 2 | Fixed stop texts; `added.forbid` asks only for the added lines | red team 2: an agent told to comply may reverse, reset or force |
| 3 | Checks see only the session's own tool calls | red team 3: others' edits would be blamed on the agent |
| 4 | Route per session; the person states the account of old turns; text of rules bound to routes | red team 4 and 10: history does not hold the account |
| 5 | Changing commands refuse inside a host's session; acceptances are named at the next start | red team 5: an agent can open a terminal |
| 6 | The lot only while daily reading is on | red team 6 |
| 7 | Exact reading of shell text, with "unknown" | red team 7: `npm test \|\| true` counted as passed |
| 8 | A next step for every result of a phase; one cap for both attempts | red team 9 |
| 9 | Cap over the sum of calls; daily reading is its own yes; prices as dated data | implications 1, 2, 13 |
| 10 | Record shapes decide, not version numbers | implication 3, solved more simply |
| 11 | One output style file per project | implication 4: one shared file leaked rules between projects |
| 12 | Daily counts without words, kept with the rule; wrong stops apart; days of use | implications 5, 6, 7 |
| 13 | No write to a settings file that git does not ignore; exports without quotes; `forget` covers every file | implications 8, 9, 10 |
| 14 | 2.5 characters a token instead of 4; one token for a non-Latin character; "not screened in this language" | vendor's figure; implication 12 and its scope line |
| 15 | Turns with a filter hit are dropped, not masked | the brief: masking leaves the rest of a secret |
| 16 | Text without anything to show goes after 30 days of use, said on the offer; the draft spared nearly every repeated rule | the brief; told rules stay pinned |
| 17 | Commands are counted by `UserPromptExpansion` | typed commands do not pass the `Skill` tool |
| 18 | "Passed" needs the second checker | `docs/CHECK_SKILLS.md`, found by the brief |
| 19 | The number of possible draws in place of a significance test; at least 9 rules, in blocks of three | research: with 6 rules nothing can be told |
| 20 | "Nobody prices, asks first, or removes" (CRITIQUE, section 3) is withdrawn | Claude Code's `/doctor`, `/skill-doctor`, `/usage`; Gemini's inbox; expiry in Codex and Copilot; the review bot of Cursor switches rules off |
| 21 | Host table filled; unverified means not used | research, corrected by the cross-check |
| 22 | The lot takes the first 15 rules, not those of the first week | at three offers a week the first week seldom gives nine |

**Where the run was not followed**

| The run says | Decision | Reason |
|---|---|---|
| All checks run *after* the act; stopping before it only as a late trial | `command.*`, `path.deny` and `before.require` stop **before** it | The run's own red team 2 shows that a miss reported after a push or a deletion does harm. The owner's "guard by hooks, later, as a trial" is the guard for secrets in the host's traffic (safety design, scope 1.5), not a rule the person accepted. The owner is asked to confirm this before phase 2. If the answer is no, phase 2 ships `added.forbid` and the rest of these kinds wait |
| At `Stop`, look for all changed files | dropped | red team 3; and it costs time in large repositories |
| Turns without proof of the account are never sent | the person's answer is accepted | otherwise all history is excluded, since no session file names an account |
| Commands in `~/.claude/commands/` | personal skill folder | the vendor calls the other the older format |
| A taken-away skill that changed stays off after undo | undo always restores | one step, no exceptions |
| `--json-schema` if it works | never | one path less to test |
| Education as the other field | the farm example stays | it was worked through and changes nothing in the core |

**Marks.** [FULL], [PART], [ABS] as in [EVIDENCE.md](EVIDENCE.md). Names of Claude Code's hooks and settings are from [evidence/claude_code.md](evidence/claude_code.md) and the pages listed at the end of the run's brief, `runs/d4f9ca1d-77f8-4b8c-8163-aa30e0ad3fb4/spec/PHASE_1_SPEC.md`. How this file was checked: [evidence/NOTES_FINAL_CHECKS.md](evidence/NOTES_FINAL_CHECKS.md).

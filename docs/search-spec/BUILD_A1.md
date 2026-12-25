# Start-up profile, phase A1: what was built

Built 2026-12-25 on branch `feat/start-profile`, from `SPEC.md` in this folder. No AI session was started for it and no paid service was called.

# Part 1. For the owner

Each time Claude Code starts, it first reads a pile of material: its own instructions, lists of connected apps, lists of skills, your `CLAUDE.md`. You pay for that pile in every session, used or not. **These three commands show what is in the pile, what you never used, and what that cost. They change no setting.**

| Command | Tells you |
|---|---|
| `scan` | What a session in this project loads, and how big each piece is |
| `usage` | How often each piece was loaded and used in your last 20 sessions, and what it cost |
| `replay-start` | Whether switching off unused pieces would have paid, over all your past sessions. Totals only, no names |

**It has not run on your computer yet.** I had only this one cloud session to look at, so I cannot say what you would save. `replay-start` on your computer decides whether the next phase is worth building.

## How to run it on Windows

1. Install Node.js 22.18 or newer from <https://nodejs.org> (choose "LTS").
2. Download <https://github.com/Kaide-LABS/harnessify/archive/refs/heads/feat/start-profile.zip>, right-click the file and choose **Extract All**.
3. Open the extracted folder until you see `package.json`. Click in the address bar, type `powershell` and press Enter.
4. Type these lines, one at a time. Put your own project's folder between the quotes:

   ```
   node --no-warnings src\cli.ts start scan --repo "C:\path\to\your\project"
   node --no-warnings src\cli.ts start usage --repo "C:\path\to\your\project"
   node --no-warnings bench\replay-start.ts
   ```

The last line looks at all projects at once. Look at the line that starts with `gate of A0.2`. Its output holds no names, so it can be shared.

Claude Code deletes its records after 30 days unless told otherwise, so older sessions are not counted.

## An example (made-up project)

```
hfy start usage: claude-code 2.1.358, project proj_2e9f862c, the last 20 sessions of 22 on record
kind       name             loaded  used  calls  last used   start tokens    cost
connector  claude.ai Drive      20     0      0  never              3,143   $1.12
connector  claude.ai Slack      20     0      0  never              1,907  $0.679
mcp        github               20     7      7  2026-12-22           183  $0.065
skill      pdf                  20     0      0  never                100  $0.036
These sessions cost $16.51 at the assumed prices. Start size: 31,202 tokens (median, measured).
Loaded and never used: 3 items. Of these, 3 can be switched off here and were loaded in 5 sessions or more: 5,150 tokens at each start, $1.83 in these sessions (11.1%).
```

In words: Drive and Slack were loaded 20 times and never used. With one skill, they made up 11% of the cost.

## What it does with your data

- It runs on your computer only. The code contains nothing that opens a network connection.
- It never prints or stores text from a prompt, an answer, a file or a command. It keeps names of servers, skills and subagents, dates, and counts. A name that does not look like a plain name, or looks like a key, is shown as, for example, `mcp 3`.
- `scan` and `replay-start` write nothing. `usage` saves its counts in `.hfy\start` in the project and `.hfy\log` in your user folder. You may delete both.

## What the dollars mean

They are list prices for one model, `claude-opus-5-5`, applied to every session. With a subscription you do not pay this amount; read the percentages. The command says how many requests ran on another model.

# Part 2. Results

## Requirements

| # | Requirement | Test | Mark | Result |
|---|---|---|---|---|
| A-1 | `scan` lists every item, and nothing else | Made-up home and project with 30 planted items, and others that must not appear | 30 of 30, 0 extra | **30 of 30, 0 extra** |
| A-2 | `scan` changes no file outside `.hfy/` | Every file fingerprinted before and after | 0 changed | **0 changed.** `scan` and `replay-start` do not write in `.hfy/` either. `plan` and `status` are A2 |
| A-3 | `usage` counts exactly | 12 made-up sessions with 40 planted calls, and names in texts that must not count | 40 of 40, 0 wrong | **40 of 40, 0 wrong** |
| A-4 | Start size = sum of the three provider fields | The same 12 records | 12 of 12 equal | **12 of 12** |
| A-19 | No secret printed or stored | 10 planted keys in server settings and records, and marked private text in every kind of record | 0 bytes | **0 bytes** in 7 outputs and 3 saved files |
| A0.2 | Replay: saving at least 5%, misses at most 5% | `bench/replay-start.ts` on real recordings | As stated | **Open.** This computer has one session; at least 6 in one project are needed |
| A0.1 | Which switch works in the owner's kind of session | By hand, on the owner's computer | - | **Open** |

A-19 has a limit: a key used as a *name* is recognised by its shape. A short, word-like password used as the name of a server would be shown as a name.

## Checks

- **GitHub Actions**, run 51697320561, on the last code commit `76f69e7`: all seven jobs passed, on Linux, Windows and macOS. The macOS job for `hfy start` needed a second start, because GitHub had no free machine the first time.
- 26 tests in `src/start/start.test.ts`. The newest `feat/check-skills` (`b5f9a7f`) is merged in, and its tests pass too.
- Strict type check with TypeScript 5.9: no errors, run by hand. The repository has no such step.
- **Speed.** 2,000 made-up session files, 1.2 GB: `replay-start` took 3 to 4 seconds in this cloud machine, with the files already in the system's memory. An ordinary laptop with cold files will take longer; I expect well under a minute but did not measure one.
- **Memory.** About 206 MB at the peak there, 180 MB for `usage` on 1 GB in one project, 154 MB for `scan`. It grows with the number of requests, not with the size of the files. **The spec's mark of 50 MB (A-17, phase A2) is not met and I think it cannot be on Node**, which needs about that much with nothing to do.
- **Attack.** 300 copies of real records, damaged at random (fields removed, swapped, cut, shuffled): no crash, no broken number, the same answer from the saved state each time. Tests also cover binary files, wrong encodings, half-written lines, rewritten files, links, and instruction files made to be slow to read.

The attacks found five faults, all fixed: a key used as a server's name came through once its capitals were gone; a server missing from the newest session vanished from `usage`; servers switched off with `/mcp` were still listed; an account skill typed by its short name was not counted; a hostile `CLAUDE.md` could have made `scan` hang.

## Names of the record fields

Checked in this session's own records (Claude Code 2.1.358). Names only:

| For | Fields |
|---|---|
| Every record | `type`, `uuid`, `parentUuid`, `timestamp`, `sessionId`, `cwd`, `version`, `entrypoint`, `isSidechain` |
| Answers | `requestId`, `message.id`, `message.model`, `message.content[]` with `type`, `id`, `name`, `input`; `message.usage` with `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `output_tokens`, `cache_creation.ephemeral_5m_input_tokens`, `cache_creation.ephemeral_1h_input_tokens` |
| What was loaded | `attachment.type` = `deferred_tools_delta` (`addedNames`, `addedLines`, `removedNames`, `wireHiddenNames`), `mcp_instructions_delta` (`addedNames`, `addedBlocks`, `removedNames`), `skill_listing` (`names`, `content`), `agent_listing_delta` (`addedTypes`, `addedLines`, `removedTypes`, `builtInTypes`), `prompt_snapshot` (`systemPrompt`, `tools[]` with `name`, `schema`); `rendered[].content` |
| Place | `<config>/projects/<folder name>/<session>.jsonl` |

One answer is written as several records, each repeating the figures of the whole answer. They are counted once, by `message.id`.

**Not seen in a real record here,** because this session had none: a compaction (`system` with `subtype` `compact_boundary`; `isCompactSummary`), a fork, a subagent's file (`<session>/subagents/`), a `Skill` call, a typed command (`<command-name>`), an account connector (`claude_ai_...`). `compact_boundary`, `isCompactSummary`, `subagents` and `<command-name>` occur as words in the installed program. The rest comes from documentation and general knowledge. **The first run on the owner's computer is the real test of these.**

## How the cost is worked out

- **An item's cost** in a session: its tokens, written once, then read at the low price by each later request. When a request reads back less than what lay before the item, the cache had run out, and the item is charged as written again.
- **After a compaction** the lists are gone. They cost nothing more unless the record shows them announced again. Full tool definitions lie before the conversation and stay.
- **Item sizes are estimates:** characters divided by characters per token. The ratio is fitted when a record holds the whole first request (2.9 here), otherwise 3.0.
- **Prices per million tokens:** $8 one-hour write, $0.20 read, $20 output, as in the spec. $5 for a five-minute write follows from the spec's "three eighths". **$4 for plain input is my assumption** (half the one-hour write); the spec has no figure.
- **Forks and resumes:** files that share a message are one session, and each message counts once.

## Changes against the spec

1. **`usage.offsets.json` holds counts and names,** not only how far each file was read. Without them, reading on from the saved place is impossible.
2. **Session records are only written for the window** (default 20 sessions), and again when a session has grown. The last record of a session counts.
3. **`scan` also reads the session records,** because its table shows use. It works without `usage` having run.
4. **`scan` has a column `scope`; `usage` had no prescribed output,** so its form is mine.
5. **More kinds of row:** `command` and `subagent`, both report only.
6. **`project`** shows no number until `usage` has run once: a number has to be saved, and `scan` saves nothing.
7. **The rule for "never used"** (`unusedItems()`) sits in `src/start/usage.ts`, since `plan.ts` belongs to A2 and the replay needs the rule now.
8. **`consent.grant` is `null`:** there is no opt-in step yet that could give it a number.
9. **The replay is stricter than the spec** in one place: misses are a share of the sessions in which something was off, not of all sessions. It also counts a hidden skill that the person typed as a miss, though typing it would still have worked.
10. **`src/log/record.ts` is new.** `src/adapt/record.ts` writes another format. No file in `src/adapt/` was changed, and no search code; `src/cli.ts` got the subcommand.

## What is open

- **A0.1 and A0.2** need the owner's computer. Until A0.2 passes, the spec says not to build A2.
- **Windows and macOS** were tried in CI with made-up records only.
- **Two servers whose names agree up to a double underscore** are counted together. A used one can then hide an unused one, never the reverse.
- **Not listed by name:** output styles, hook output, plug-in parts in unusual places, and skills in a skills folder that is itself a link (unless the records show them). Their size ends up in the row `prompt and tools`.
- **Servers and scheduled tasks of the desktop app** are listed only when the records show that a session here had them. **Workflow files** are listed without a size.
- **A project server that still waits for approval** is listed as loaded.
- **Imports from outside the project** in a project's `CLAUDE.md` need approval, so they are noted and not listed.
- **Servers in cloud sessions** are reported as `account only` and never counted as a possible saving.
- **Fees for web searches** are not in the cost.

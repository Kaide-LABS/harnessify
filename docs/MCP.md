# The search for AI tools: `hfy mcp`

`hfy mcp [--repo DIR]` speaks MCP (the protocol AI tools use to call other programs) on stdin and stdout. It has two tools, the same as the commands [`hfy find` and `hfy get`](FIND.md). Both change nothing in the project.

How good it is: with plain code alone the search did **not** meet its pass marks ([measurements](results/PHASE1A_QUALITY.md)). It gets better with a cheap model, the scout, which is off until a person types `hfy scout on` in the project.

## The two tools

| Tool | What it does | Arguments |
|---|---|---|
| `find` | answers "where is ..." with the exact current lines, each piece with a key; at most about 2,500 tokens | `question` (needed): plain words, a name, or "what calls X". `words`: up to 10 words or names that the code may use, if the AI knows some; the scout is then asked once and not twice. What is wrong in them is left out |
| `get` | gives the lines of a key again, or a path with a line range; says `STALE` if they changed | `ref` (needed): `E1a2b3c4d` or `path:10-40`. `around`: 0 to 200 more lines on both sides |

The project is `--repo`, else the variable `CLAUDE_PROJECT_DIR` if it is set, else the folder the server was started in; in a git repository all of it. **Your home folder and the root of a disk are refused.**

## The scout is the person's to switch

The server has no tool, argument or hint for it. With the scout off the answer says so in one line. `hfy scout on` refuses to work in a shell that an AI tool started (Claude Code was tried; for OpenCode and Cursor it goes by the variables they are said to set). This keeps an AI from doing it by the way. It is no wall against one that sets out to get around it.

## Claude Code

```
hfy on search
```

This writes one plugin file; no settings file of Claude Code is opened. Sessions started from then on load it. How often Claude used it in our few tries: [PLUGIN_FIND.md](results/PLUGIN_FIND.md). For the owner, step by step: [START_SEARCH.md](START_SEARCH.md).

## OpenCode

**OpenCode connects to it** (tried with `opencode mcp list` and the server before this one; no question was asked there). In `opencode.json` in the project:

```json
{ "mcp": { "hfy": { "type": "local", "command": ["hfy", "mcp"], "enabled": true } } }
```

## Cursor

**This was not tried.** In `.cursor/mcp.json`:

```json
{ "mcpServers": { "hfy": { "command": "hfy", "args": ["mcp", "--repo", "${workspaceFolder}"] } } }
```

## What it costs

The two tools, which an AI tool loads in every session, were 295 tokens in Claude Code 2.1.358. Since then `words` and a longer description have come: about 90 tokens more, reckoned from the letters and not measured. The last line of an answer, which says what was searched, takes about 85 tokens if the scout was asked, else about 30 to 60; two older lines went for it, about 35 tokens. The answers cost tokens as well. The scout costs money: on questions to `find` at most the daily limit. `hfy scout on` also gives Claude Code two helpers on the cheap model; what they cost is not counted and not limited.

## Time

The handshake is answered at once; the search runs beside it. The index is made at the first question. **A call ends after 50 seconds at the latest** and says in plain words if there is no answer yet; the index is then finished in the background. Claude Code waits longer than that (30 seconds for the start, then 2 minutes before it puts a call in the background); many other tools give up after 60 seconds. When the session ends, the server and a scout that still runs are stopped.

## What is not seen or served

- Files that git ignores. Only where git answers: in a folder without a repository (a ZIP), or with git missing, nothing says which files these are, and they may be served. The answer then begins with a warning if there is a `.gitignore` or a file that looks like a secret.
- Anything outside the project: `..`, absolute paths, and links that lead out.
- Files whose names look like secrets, also when git tracks them, and links to them.

**Names are a guess.** A file with an ordinary name and a secret inside is served, and so is a source file such as `secrets.py`. An answer may name a file as not looked at; it never shows a line of it. What the server gives to your AI tool, that tool may send to its provider.

## Where the index and the log lie

In `~/.local/state/harnessify/index/`, or under `XDG_STATE_HOME` if that is set: one file for each project and form of the index, never inside the project; that of an older hfy goes a week after it was last written. The server ignores `HFY_DB`. Indexes of deleted or moved projects stay until `hfy remove --data`.

Beside it, in `harnessify/log/`, one line for each question: how it was answered, time, tokens, cost of the scout. No question, no code, no file name; days older than a month go. `hfy log` shows today and the last seven days, `hfy log off` stops it.

## One limit of the protocol

A batch (several messages as one list on one line) is refused with an error.

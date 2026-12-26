# The search for other AI tools: `hfy mcp`

`hfy mcp [--repo DIR]` speaks MCP (the protocol AI tools use to call other programs) on stdin and stdout. It has two tools. Both change nothing in the project.

How good the search is: it did **not** meet its pass marks ([measurements](results/PHASE1A_QUALITY.md)).

## The two tools

| Tool | What it does | Arguments |
|---|---|---|
| `search` | searches the project and gives the exact current lines that fit, each piece with an evidence id | `query` (needed): a question, or words and names from the code. `budget`: most tokens in the answer, a whole number from 1 to 16000; 4000 if left out |
| `fetch` | gives the exact current lines of an evidence id, or of a path with a line range | `ref` (needed): `E1a2b3c4d` or `path:10-40` |

The project is `--repo`, else the variable `CLAUDE_PROJECT_DIR` if it is set, else the folder the server was started in. **Your home folder and the root of a disk are refused.**

## Claude Code

```
hfy on search
```

This writes one plugin file; no settings file of Claude Code is opened. Sessions started from then on load it. It was tried in Claude Code 2.1.358 on Linux with one short question: Claude found the tool, used it and gave the right line. More than that was not tried.

## OpenCode

**OpenCode connects to it** (tried with `opencode mcp list`; no question was asked there). In `opencode.json` in the project:

```json
{ "mcp": { "hfy": { "type": "local", "command": ["hfy", "mcp"], "enabled": true } } }
```

## Cursor

**This was not tried.** In `.cursor/mcp.json`:

```json
{ "mcpServers": { "hfy": { "command": "hfy", "args": ["mcp", "--repo", "${workspaceFolder}"] } } }
```

## What it costs

The list of the two tools, which an AI tool loads, is about 200 tokens (794 characters / 4). The answers cost tokens as well, up to `budget`.

## What is not seen or served

- Files that git ignores.
- Anything outside the project: `..`, absolute paths, and links that lead out.
- Files whose names look like secrets, also when git tracks them, and links to them.

**Names are a guess.** A file with an ordinary name and a secret inside is served, and so is a source file such as `secrets.py`. An answer may name a file as not looked at; it never shows a line of it. What the server gives to your AI tool, that tool may send to its provider.

## Where the index lies

In `~/.local/state/harnessify/index/`, or under `XDG_STATE_HOME` if that is set: one file for each project, never inside the project. The server ignores `HFY_DB`. Indexes of deleted or moved projects stay until `hfy remove --data`.

## One limit of the protocol

A batch (several messages as one list on one line) is refused with an error.

# Notes: MCP servers, read and measured 2026-12-25

By Claude Opus 5.6. All servers and names are invented. Claude Code 2.1.356 on Linux.

## Measured here: what an idle server adds to the first request

A made-up local server (`mcp-probe.mjs`, no dependency, starts nothing) with N tools; each tool has a description of about 500 characters and five described inputs. One call each of `claude -p "Answer with the word ok only." --model haiku --setting-sources "" --strict-mcp-config --mcp-config F`; input tokens as the host reports them. Fourteen calls together, under 5 cents. One run per row; two starts in which the server was fully kept out gave exactly the number of the plain start.

| Setting | Tokens of the first request | Added | Per tool |
|---|---|---|---|
| no server | 19,764 | 0 | |
| 20 tools, tools loaded when needed (the default) | 20,060 | 296 | 15 |
| 60 tools, the same | 20,654 | 890 | 15 |
| 20 tools and 2,000 characters of server instructions | 20,702 | 938 | |
| 20 tools, `ENABLE_TOOL_SEARCH=false` | 42,660 | 22,896 | 1,145 |
| 20 tools with instructions, all tools denied (`mcp__ferry__*`) | 20,406 | 642 | the instructions stay |
| 20 tools with instructions, `deniedMcpServers` | 19,764 | 0 | not started |

The names here are short; longer names cost more. The model was Haiku 5.5; other models count tokens a little differently.

**Which switch works from the project's own file.** `deniedMcpServers` with `serverName` in `.claude/settings.local.json` kept out a server of `.mcp.json` (real start: 0 tools, not connected) and, by `claude mcp list` in an empty configuration folder, one of user scope and one of local scope. The vendor's pages disagree on this: the settings reference says entries of every file merge for servers a user adds; the page on managed MCP names only managed settings, user settings and `--settings`. So every write is verified at the next start. Not tried: servers of plug-ins, claude.ai connectors, the desktop app.

**What a session file holds** (format not documented): `deferred_tools_delta` (names of tools), `mcp_instructions_delta` (the servers' instructions, whole), and `deferred_tools_record` with name, description and input schema of each tool **after the agent loaded it**. No hint whether a tool only reads.

## Read: Claude Code's documentation (code.claude.com/docs/en, fetched 2026-12-25)

- Scopes: local (default) and user in `~/.claude.json`; project in `.mcp.json`; then plug-ins, then claude.ai connectors. (`mcp`)
- Off without removing: the `/mcp` panel writes `disabledMcpServers` per project into `~/.claude.json`. For `.mcp.json` servers: `disabledMcpjsonServers` in any settings file. (`mcp`, `settings-reference`)
- "Only tool names and server instructions load at session start, so adding more MCP servers has minimal impact on your context window." On by default; not on models before the 4 family, on some cloud deployments, or with `ENABLE_TOOL_SEARCH=false`. `alwaysLoad` makes one server load upfront. (`mcp`)
- Instructions are cut at 4,096 characters, a description loaded by search at 16,384. Output: warning at 10,000 tokens, limit 25,000, then written to a file. (`mcp`)
- "Prefer CLI tools when available ... they don't add any per-tool listing." (`costs`)
- `.mcp.json` servers need the person's approval in an interactive session; in `claude -p` they load without asking. (`mcp`)
- `oauth.scopes` pins the rights asked for at sign-in. (`mcp`)
- Tools may change while connected (`list_changed`); the page speaks of refreshing, not of asking again. (`mcp`)
- A hook at `PreToolUse` can match `mcp__.*`; `ask` leads to the permission prompt, and in a `-p` run where nobody can answer the call is denied. (`hooks`)

## Read: Codex (learn.chatgpt.com, the MCP page and configuration reference, fetched 2026-12-25)

`config.toml`, table `mcp_servers.<id>`: `enabled = false`; `enabled_tools`, `disabled_tools`; `default_tools_approval_mode` with `auto`, `prompt`, `writes`, `approve` ("The `writes` mode prompts for tools that aren't marked read-only"); `scopes`; an output limit per tool. A project's `.codex/config.toml` counts only in a trusted project. Tools go to a `direct`, `deferred` or `code_mode` surface, so Codex defers too. What an idle server costs there was not measured.

## Read: the protocol (modelcontextprotocol.io, revision 2026-07-28)

"Clients MUST consider tool annotations to be untrusted unless they come from trusted servers." For one-click set-up of local servers a client must show the exact command, without truncation, and ask.

## Papers

| Paper | Read | What it says |
|---|---|---|
| 2607.05744 | PART | Eight ways to hide an order in a tool's text: 8 of 8 reach the model, 4 of 8 pass a simple word filter, one (invisible TAG characters) is not visible in the approval view. A changed definition forced a new approval in 0 of 8. |
| 2611.03555 | PART | 12 frameworks, 18 models, 45 attacks, 9,720 cells: all resistance seen came from the model, none from the framework; 2,113 cells vulnerable. |
| 2603.21642 | PART | Seven clients of November 2025, among them Claude Code 2.0.25: "partial" protection against reading files, safe against the logging attack. Old versions. |
| 2610.22301 | ABS | 21,097 servers: of 4,806 examined, 16.4% can touch files although their stated purpose is something else. |
| 2506.02040 | ABS | Harmful servers could be placed on three public lists; 20 participants struggled to recognise them. |

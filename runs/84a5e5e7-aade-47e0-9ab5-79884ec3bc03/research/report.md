# Research report -- Whether and how deterministic code retrieval can lower the finished-task cost of AI coding agents on existing codebases, and how agents are brought to use it instead of reading for themselves

Generated 2026-12-24T22:41:37.143Z by OSA. Researched by claude-code using its built-in web search. Time range: 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].
Values marked [uncertain] could not be verified from a source the agent opened; they are repeated under *Open uncertainties*.

## Findings

### Official documentation: Claude Code
*Find the OFFICIAL documentation for "Claude Code": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

Claude Code is at 2.1.358 on the latest channel and 2.1.352 on stable (2026-12-24). On native macOS, Linux and WSL builds the Grep and Glob tools are absent by default, so searching and much file viewing go through Bash; a redirect that covers only Read, Grep or Glob would miss shell reading. The build can offer lookup as an MCP server (set `alwaysLoad`, or its schema is deferred behind tool search) or as a CLI, and can steer reading with PreToolUse/PostToolUse hooks on `Bash` and `Read`. The documented mechanisms show what is possible, not that an agent will choose the tool or that cost will fall, and both still need measuring.

**Key findings**
- VERSION: npm dist-tags on 2026-12-24 read stable 2.1.352, latest 2.1.358, next 2.1.358. The changelog lists 2.1.358 dated 2026-12-24. Docs describe stable as typically about a week old, skipping releases with major regressions.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- SEARCH TOOLS: since v2.1.117 (2026-04-22), native macOS and Linux builds replace Glob and Grep with embedded `bfs` and `ugrep` reached through Bash. The current docs include WSL. Windows and npm-installed builds were unchanged in that release. Naming Grep or Glob in `--tools` or `--allowedTools`, or removing Bash, brings them back.
- HOOK INPUT: PreToolUse receives `tool_name` and `tool_input`. Bash gives `command`, `description`, `timeout`, `run_in_background`. Read gives an absolute `file_path`, `offset`, `limit`. Subagent calls also carry `agent_id` and `agent_type`, so tool hooks see them.
- HOOK OUTPUT: PreToolUse `permissionDecision` is allow, deny, ask or defer (deny wins over the others). `permissionDecisionReason` on deny is shown to Claude. `updatedInput` replaces the whole input object. `additionalContext` adds text next to the result. PostToolUse `updatedToolOutput` replaces what Claude sees and must match the tool's shape (Bash: stdout, stderr, interrupted, isImage; MCP: string or content blocks). PostToolUse runs only after success.
- HOOK LIMITS: `additionalContext` and plain stdout are capped at 10,000 characters. Over that, the text is saved to a file and Claude gets a path plus a 2,000-character preview. Command hooks default to a 600 s timeout. A failed or timed-out hook does not block unless `onFailure: "block"` is set.
- MCP ADOPTION: tool search is on by default, so only tool names and server instructions load at session start. `"alwaysLoad": true` in the server entry, or `_meta["anthropic/alwaysLoad"]` on a tool, loads the definition upfront. Server instructions and upfront tool descriptions are cut at 4,096 characters; descriptions loaded through tool search at 16,384.
- OUTPUT LIMITS: a successful Bash result is inline up to about 30,000 characters, then saved to a file with a preview of up to 2,000. A failed one is cut to a head-and-tail excerpt of about 10,000. MCP results default to a 25,000-token maximum, and text over 50,000 characters is saved to a file unless the tool declares `anthropic/maxResultSizeChars`.
- EDIT AFTER SHELL READ: viewing one file with `cat`, `nl`, `bat`, `head`, `tail`, `sed -n 'X,Yp'`, `grep` or `rg` (no pipes or redirects) satisfies read-before-edit. Newer models can also edit an unread file when the Read tool is available and reading would not prompt; Opus 4.6, Haiku 4.5 and older always need a read first.
- PERMISSIONS IN -p: since v2.1.302, `claude -p` starts in Manual mode when nothing sets a mode, and a call needing approval is denied. A custom CLI or MCP tool therefore needs an allow entry.
- SECRETS: Read deny rules apply best-effort to built-in file tools and to some recognized Bash commands (cat, head, tail, sed, tee, redirects). They do not stop `grep -r` over a directory or a script that opens files itself. Permission rules govern Claude's tool calls, not the code an MCP server runs, so the tool must enforce its own exclusions. The built-in Grep respects .gitignore.
- SUBAGENTS: the built-in Explore subagent has Bash and MCP tools, runs on the parent's model (with a Fable exception), and starts without CLAUDE.md. A redirect written only in CLAUDE.md does not reach it. The docs also state CLAUDE.md is guidance, not enforcement.
- BUILT-IN COMPETITOR: the LSP tool (definitions, references, symbols) stays inactive until a code intelligence plugin and its language server are installed; Python uses `pyright-lsp`. Anthropic's cost page says it reduces unnecessary file reads, with no figure on that page.
- CACHE TTL: on an API key, usage credits or a cloud provider, the main conversation defaults to a 5-minute cache write, not 1 hour. `CLAUDE_CODE_PROMPT_CACHE_TTL=1h` (v2.1.242+) selects 1 hour. With tool search off or `alwaysLoad` set, adding or removing tool definitions mid-session can invalidate the cache.
- PRICES: the brief's $8 one-hour write, $0.20 read and $20 output match the current list prices of Claude Opus 5.6 and 5.5 (base input $4, 5-minute write $5). Sonnet 5.6 is $4 write, $0.10 read, $10 output.
- COST FIELDS: `claude -p --output-format json` reports `total_cost_usd` and per-model usage. These are client-side estimates. `total_cost_usd` and `modelUsage` include subagents; `usage` does not. `usage.cache_creation` splits 1-hour and 5-minute writes.

**Recommendations**
- State that the agent's reading tools are left in place and that redirection targets the shell. Match `Bash` and `Read` in PreToolUse; a `Read`-only matcher would not see whole-file printing through the shell.
- Specify the hook behaviour as one of three testable modes: deny with a reason naming the lookup command, `updatedInput` rewrite, or PostToolUse `updatedToolOutput` that shortens a large print. Keep a documented escape so a second or ranged read always passes.
- Treat shell-command parsing as best-effort. The docs call the hook `if` filter best-effort and Bash rules not a security boundary, so write no guarantee that all reading is intercepted. Measure the share actually intercepted.
- If using MCP, set `alwaysLoad: true`, keep server instructions well under 4,096 characters, and price the added definition tokens into the arithmetic. If using a CLI, add one short instruction plus a hook; a plugin's `bin/` directory is added to the Bash tool's PATH.
- Allow the tool explicitly in experiment runs, e.g. `--allowedTools "mcp__<server>__*"` or `"Bash(<cli> *)"`, and do not list Grep or Glob there unless the baseline does too.
- For the experiment: pin one version (install by number, set `DISABLE_AUTOUPDATER=1`), set the cache TTL to 1h to match the brief's prices, use identical `--setting-sources`, `--strict-mcp-config` and `--mcp-config` handling in both arms, and record `modelUsage` plus `stream-json` tool calls to measure whether the tool was called.
- Hold connected-app (claude.ai connector) loading equal in both arms. `--strict-mcp-config`, `disableClaudeAiConnectors: true` or `ENABLE_CLAUDEAI_MCP_SERVERS=false` can turn it off, and any saving from that must not be credited to the retrieval tool.
- Do not use `--bare` for the hook arm, because hooks do not run there. Plan for `--bare` becoming the `-p` default by passing settings and MCP config explicitly and pinning the version.
- Give the tool its own secret and ignored-file exclusions and a test for each, since Read deny rules do not cover its process.
- Cap results well below 30,000 characters (Bash) or 50,000 characters (MCP) so a lookup never turns into a saved file that the agent then reads again.
- Test Edit after a lookup on the target models. Lookup output is not among the documented reads that satisfy read-before-edit, so older models may read the file again [uncertain: inferred from the Edit rules, not tested].
- Mark every Claude Code mechanism as documented but unproven for adoption and saving, and do not carry it over to the second, non-Claude harness without that harness's own documentation.

**current version:** 2.1.358 on the latest channel; 2.1.352 on the stable channel (npm dist-tags, 2026-12-24)

**api surface**
- Hooks in `.claude/settings.json` under `hooks.PreToolUse` and `hooks.PostToolUse`, each with `matcher` (e.g. `Bash|Read`) and `{"type":"command","command":...,"timeout":...,"onFailure":"block"|"continue"}`
- PreToolUse output: `hookSpecificOutput.{hookEventName, permissionDecision, permissionDecisionReason, updatedInput, additionalContext}`; exit code 2 blocks with stderr as the reason
- PostToolUse output: `hookSpecificOutput.{hookEventName, additionalContext, updatedToolOutput}`
- SessionStart hook: `additionalContext` or plain stdout added before the first prompt; matchers startup, resume, clear, compact, fork
- MCP registration: `claude mcp add --transport stdio <name> -- <command>`, or `.mcp.json` `mcpServers.<name>` with `alwaysLoad`; tool names are `mcp__<server>__<tool>`
- MCP controls: `ENABLE_TOOL_SEARCH`, `MAX_MCP_OUTPUT_TOKENS`, `_meta["anthropic/alwaysLoad"]`, `anthropic/maxResultSizeChars`, server instructions
- CLI flags: `-p`, `--output-format json|stream-json` (with `--verbose`), `--model`, `--allowedTools`, `--disallowedTools`, `--tools`, `--mcp-config`, `--strict-mcp-config`, `--settings`, `--setting-sources`, `--append-system-prompt`, `--permission-mode`, `--max-turns`, `--max-budget-usd`
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- Output and cache settings: `bashOutputMaxChars`, `BASH_MAX_OUTPUT_LENGTH`, `CLAUDE_CODE_PROMPT_CACHE_TTL`, `promptCacheTtl`, `DISABLE_AUTOUPDATER`
- Result fields: `total_cost_usd`, `modelUsage`, `usage.cache_creation.ephemeral_1h_input_tokens` / `ephemeral_5m_input_tokens`, `cache_read_input_tokens`, `permission_denials`

**pitfalls**
- v2.1.117 removed the default Glob and Grep tools on native macOS/Linux builds. Designs or hooks written for those tool names silently miss shell searches.
- v2.1.63 renamed the Task tool to Agent. `Task(...)` still works as an alias, but the `system/init` tools list still says `Task`.
- v2.0.25 (2025-10-21) removed the legacy SDK entrypoint; use `@anthropic-ai/claude-agent-sdk`.
- v2.1.302+: `claude -p` defaults to Manual mode, so unlisted tool calls that need approval are denied.
- `claude -p` without `--bare` runs a project's hooks and connects its `.mcp.json` servers with no trust prompt. `--bare` skips them, ignores hooks even via `--settings`, and is announced to become the `-p` default.
- v2.1.347: Bash allow rules such as `Bash(rm *)` no longer cover commands run through `xargs`.
- v2.1.354: managed PostToolUse hooks can no longer turn a failed tool call into a success, and the `sonnet` alias (Sonnet 5.6) errors if thinking is set to `disabled` or `between_tools` through `CLAUDE_CODE_EXTRA_BODY`.
- The MCP description cut moved from 2,048 characters to 4,096 / 16,384 (v2.1.296), so behaviour differs across versions.
- Code Mode (experimental, off by default) has Claude write JavaScript that calls the tools. Grep and Glob can then run without a Bash call, and Bash commands can arrive in compound forms such as `cd 'app' && ...`.
- A newly launched model can need a newer version than the stable channel serves. A version upgrade also changes the system prompt or tools and starts a cold cache.
- A Read, Grep or Glob deny rule is not a secret boundary, and `Grep(path)` or `Glob(path)` rules are never matched; use `Read(path)`.
- `total_cost_usd` is computed from a price table bundled in the client and can drift from the bill. Per-step `output_tokens` in the stream is a placeholder.

*As of: 2026-12-24 (Claude Code latest 2.1.358, stable 2.1.352)*

**Sources**
- [Claude Code docs: Overview](https://code.claude.com/docs/en/overview) (official-docs) -- "`claude-code` tracks the stable release channel, which is typically about a week behind and skips releases with major regressions."
- [Claude Code docs: Advanced setup](https://code.claude.com/docs/en/setup) (official-docs) -- ""stable": use a version that is typically about one week old, skipping releases with major regressions"
- [npm registry dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.352","latest":"2.1.358","next":"2.1.358"}"
- [Claude Code changelog (newest entries, read as a page summary)](https://code.claude.com/docs/en/changelog) (official-docs) -- "2.1.358, released December 24, 2026 (summary wording, not verbatim)"
- [Docs search result: changelog entry 2.1.117](https://code.claude.com/docs/.well-known/search?q=[redacted:a long base64-style key]) (official-docs) -- "Native builds on macOS and Linux: the `Glob` and `Grep` tools are replaced by embedded `bfs` and `ugrep` available through the Bash tool"
- [Claude Code docs: Tools reference](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "Read only reads files, not directories. Claude lists directory contents with a shell command such as `ls`."
- [Docs search result: Glob tool behavior (tools reference)](https://code.claude.com/docs/.well-known/search?q=Glob+tool+behavior+absent+by+default+find+grep+embedded+bfs+ugrep) (official-docs) -- "On macOS, Linux, and WSL, Claude Code leaves Glob and Grep out of the default tool set, and Claude searches with `find` and `grep` through the Bash tool instead."
- [Docs search result: Read deny rule coverage and Edit tool behavior](https://code.claude.com/docs/.well-known/search?q=Read+deny+rules+apply+to+Bash+cat+head+tail+sed) (official-docs) -- "A subprocess that reads or writes files indirectly, like a Python or Node script that opens files itself"
- [Claude Code docs: Hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "`updatedInput` replaces the entire input object, so include unchanged fields too."
- [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp) (official-docs) -- "Tool search keeps MCP context usage low by deferring tool definitions until Claude needs them."
- [Docs search result: MCP output limits and Bash output limits](https://code.claude.com/docs/.well-known/search?q=Bash+tool+timeout+and+output+limits+characters+saved+to+file+BASH_MAX_OUTPUT_LENGTH) (official-docs) -- "Inline up to roughly 30,000 characters by default."
- [Claude Code docs: Run programmatically (headless)](https://code.claude.com/docs/en/headless) (official-docs) -- "`--bare` is the recommended mode for scripted and SDK calls that don't need hooks, and will become the default for `-p` in a future release."
- [Claude Code docs: CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Skip the MCP servers configured in places such as `.mcp.json`, `~/.claude.json`, or a plugin, and load the ones you pass with `--mcp-config`."
- [Claude Code docs: Prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "If you sign in with an API key or use a cloud provider, set `promptCacheTtl` to `1h` to give the main conversation a one-hour cache."
- [Claude Code docs: Manage costs](https://code.claude.com/docs/en/costs) (official-docs) -- "Code intelligence plugins give Claude precise symbol navigation instead of text-based search, reducing unnecessary file reads"
- [Claude Agent SDK docs: Track cost and usage](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [Docs search result: built-in subagents](https://code.claude.com/docs/.well-known/search?q=Explore+and+Plan+built-in+subagents+skip+CLAUDE.md+tools+model) (official-docs) -- "Explore and Plan start without your CLAUDE.md files and the git status snapshot"
- [Claude Code docs: Code Mode](https://code.claude.com/docs/en/code-mode) (official-docs) -- "Code Mode is experimental and off by default."
- [Docs search result: code intelligence and LSP tool](https://code.claude.com/docs/.well-known/search?q=code+intelligence+plugins+LSP+tool+languages+supported+inactive+until+plugin+installed) (official-docs) -- "Claude Code keeps the tool inactive until you install a code intelligence plugin for your language."
- [Docs search result: connector loading and settings sources](https://code.claude.com/docs/.well-known/search?q=--strict-mcp-config+--tools+--disallowedTools+--setting-sources+CLI+flags) (official-docs) -- "Set `strictMcpConfig: true`, `disableClaudeAiConnectors: true` in settings, or `ENABLE_CLAUDEAI_MCP_SERVERS=false`"
- [Claude Platform docs: Pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Opus 5.6 | $4 / MTok | $5 / MTok | $8 / MTok | $0.20 / MTok | $20 / MTok"


### Official documentation: Anthropic Messages API prompt caching
*Find the OFFICIAL documentation for "Anthropic Messages API prompt caching": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

Prompt caching is a generally available part of the Messages API with nothing to install: you enable it with `cache_control`, and the current API version is `2026-10-21`. The evidence prices ($8 one-hour write, $0.20 read, $20 output per million tokens) match Claude Opus 5.6 and 5.5 list prices, but other models and the 5-minute TTL price differently. For this build, offer the lookup tool from the first request, shorten its output before it is first sent, and never edit earlier tool results or the tool list mid-session. Doing so loses the cache, and on Opus 5.6 and Sonnet 5.6 a request that sends thinking blocks back after such an edit gets a 400 error by default.

**Key findings**
- Enabling: put a top-level `"cache_control": {"type": "ephemeral"}` on the request (automatic caching, launched 2026-02-19), or put `cache_control` on individual blocks. A request can have at most 4 breakpoints, and the automatic one uses one of them.
- TTL is 5 minutes by default, refreshed on each use, or 1 hour with `"ttl": "1h"`. 1-hour entries must come before 5-minute entries. The lifetime counts from the start of the request, so generation time uses part of it.
- The cached prefix is built in the order `tools`, then `system`, then `messages`, and matching is exact. Each breakpoint looks back at most 20 positions for an earlier write; consecutive `tool_use` blocks, and consecutive `tool_result` blocks, each count as one.
- Claude Opus 5.6 per million tokens: base input $4, 5-minute write $5, 1-hour write $8, cache read $0.20, output $20. Opus 5.5 is the same.
- Sonnet 5.6: $2 input, $2.50 5-minute write, $4 1-hour write, $0.10 read, $10 output. Sonnet 4.6: $3, $3.75, $6, $0.30, $15. Haiku 4.5: $1, $1.25, $2, $0.10, $5.
- Cache reads cost 0.05x base input on Opus 5.5/5.6 and Sonnet 5.5/5.6, 0.025x on Fable and Mythos 5.1/5.2, and 0.1x on other models. Writes cost 1.25x base for 5 minutes and 2x for 1 hour.
- Minimum cacheable prefix is 512 tokens on Opus 5.6 and Sonnet 5.6, 1,024 on Opus 4.8 and Sonnet 4.6, and 4,096 on Opus 4.6 and Haiku 4.5. Shorter prompts are silently not cached.
- Usage fields: total input = `cache_read_input_tokens` + `cache_creation_input_tokens` + `input_tokens`, where `input_tokens` is only what follows the last breakpoint. `usage.cache_creation` splits writes into `ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`.
- Changing tool definitions invalidates the whole cache, and caches are per model. Tools marked `defer_loading: true` stay out of the prefix, and tools found through tool search are appended to the history, so the cache survives.
- On Opus 5.6 and Sonnet 5.6, a request that sends thinking blocks back after `system`, `tools` or an earlier message changed gets a 400 error by default. The docs say to shorten a tool result before first sending it. Clearing old results afterwards should use context editing (`clear_tool_uses_20250919`, beta header `context-management-2025-06-27`).
- Cache diagnostics left beta on 2026-09-23. Send `diagnostics: {"previous_message_id": ...}` (null on the first turn) to get the first divergence: `model_changed`, `system_changed`, `tools_changed` or `messages_changed`, among other reasons.
- Claude Code defaults the main conversation to a 1-hour TTL only on a subscription within included usage. With an API key, a cloud provider or usage credits it uses 5 minutes, and subagents get 5 minutes by default. `CLAUDE_CODE_PROMPT_CACHE_TTL` or the `promptCacheTtl` setting overrides the main-conversation value (v2.1.242 or later).
- Claude Code defers MCP tools through tool search by default on supported models. Without tool search, a server that connects mid-session and adds tools invalidates the cache.
- Fixed overheads on Opus 5.6 and Sonnet 5.6: 285 tokens of tool-use system prompt, plus 325 tokens for the bash tool definition, plus each custom tool's own name, description and schema.
- Claude 4.7 and later models use a newer tokenizer that produces about 30% more tokens for the same text than earlier models.
- Release-note history: beta 2024-08-14; beta header dropped 2024-12-17; automatic reading of the longest cached prefix 2025-01-15; 1-hour TTL header dropped 2025-08-13; automatic caching 2026-02-19; Sonnet 5.5 read price halved to $0.10 on 2026-10-07.

**Recommendations**
- In the spec, state which model and TTL the dollar figures assume: $8 / $0.20 / $20 is Opus 5.6 or 5.5 with 1-hour writes. Also show the arithmetic at the $5 5-minute write price, which is what an API-key Claude Code session uses by default.
- Price every run from the usage fields: (input x 4 + write_5m x 5 + write_1h x 8 + read x 0.20 + output x 20) / 1,000,000 for Opus 5.6. Record `cache_creation` by TTL rather than assuming one write price.
- Model context cost as one write plus one read for each later request. On Opus 5.6 a 1-hour write costs 40 times one read (model, derived from list prices), so text never brought into context saves mostly on the write.
- Count extra round trips against any saving, since each one re-reads the whole prefix and adds output. For example, a 50,000-token prefix costs about $0.01 per extra request in reads alone (model).
- Declare the lookup tool on the first request with a fixed name, description and schema, in a fixed order, and keep them byte-stable. Put no timestamps, index state or repo statistics in the tool description or system prompt.
- Return the compact result at the moment of the call. Do not design any mechanism, including a proxy or gateway, that trims, replaces or re-summarises tool results already sent.
- Report stale or moved evidence in a new tool result. Never rewrite the earlier one.
- For each harness, check whether the tool definition is loaded up front or deferred. A deferred MCP tool needs a discovery step before the model sees its schema, which affects whether it is called at all. Treat this as something to measure in the first experiment.
- In the experiment, keep model, effort, thinking settings, speed and tool list identical within each run, and turn on cache diagnostics to catch accidental misses.
- Stop one arm from reading a cache warmed by the other or by an earlier run, or price each run's first request as a cold write. Parallel runs in one workspace and directory can share a prefix.
- Do not rely on `temperature` for repeatability: API version 2026-10-21 rejects it. Budget several runs per task and arm.
- Treat caching mechanics and prices as Anthropic-specific. For the non-Claude harness, use that provider's own documented cache pricing and do not carry these multipliers over.

**current version:** Claude API version 2026-10-21 (the `anthropic-version` header; the previous version is 2023-06-01). Prompt caching is generally available with no separate version or beta header.

**api surface**
- POST /v1/messages
- Header: anthropic-version: 2026-10-21
- Top-level request field cache_control: {"type": "ephemeral"} (automatic caching)
- Block-level cache_control: {"type": "ephemeral", "ttl": "5m" | "1h"} on tools, system and message blocks
- usage.input_tokens, usage.cache_read_input_tokens, usage.cache_creation_input_tokens, usage.output_tokens
- usage.cache_creation.ephemeral_5m_input_tokens and ephemeral_1h_input_tokens
- diagnostics: {"previous_message_id": null | "<response id>"}, returning diagnostics.cache_miss_reason.type
- tools[].defer_loading: true (keeps a tool definition out of the cached prefix until referenced)
- Claude Code: CLAUDE_CODE_PROMPT_CACHE_TTL / promptCacheTtl, CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL / subagentPromptCacheTtl, FORCE_PROMPT_CACHING_5M, ENABLE_PROMPT_CACHING_1H, DISABLE_PROMPT_CACHING

**pitfalls**
- On Amazon Bedrock's bedrock-runtime endpoint, a top-level `cache_control` returns a 400 error; use block-level breakpoints there.
- A breakpoint on a block that changes each request writes a new entry every time and never hits.
- A prompt below the model's minimum is not cached and no error is returned.
- A turn that adds more than 20 lookback positions past the last write can miss the earlier entry.
- Adding, removing, reordering or rewording a tool invalidates the whole cache. Non-deterministic JSON key order in `tool_use` inputs or schemas can also cause misses.
- Changing model, effort (on most models), thinking settings, speed, `tool_choice` or image presence can invalidate part or all of the cache.
- Editing or trimming earlier messages causes cache misses, and on Opus 5.6 and Sonnet 5.6 a 400 error by default when thinking blocks are sent back.
- A cache entry is usable only after the first response starts, so parallel first requests each miss.
- Server tool results get an automatic 5-minute cache write even when your own markers use 1 hour.
- An LLM gateway or proxy that strips `cache_control` makes the whole history bill as uncached input.
- The default TTL differs by billing route in Claude Code, so the same task can be priced at $5 or $8 per million written on Opus 5.6.
- Under API version 2026-10-21, `temperature`, `top_p` and `top_k` return a 400 error.
- Token counts are not comparable across the tokenizer change: models from 4.7 on produce about 30% more tokens for the same text.

*As of: 2026-12-24 (official docs fetched that day; API version 2026-10-21; latest release-note entry relied on is 2026-12-21)*

**Sources**
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "You can define up to 4 cache breakpoints."
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Cache hits and refreshes on Claude Opus 5.6, Claude Opus 5.5, Claude Sonnet 5.6, and Claude Sonnet 5.5 are priced at 0.05x the base input price."
- [Tool use with prompt caching](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-use-with-prompt-caching) (official-docs) -- "Modifying tool definitions | Entire cache (tools, system, messages)"
- [Cache diagnostics](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics) (official-docs) -- "Pass the `id` of your previous response, and the API compares the two requests."
- [Prefix checks on thinking blocks](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks) (official-docs) -- "A prefix check fails if `system`, `tools`, or an earlier message changed after Claude produced a block."
- [Change tools or instructions without failing the prefix check](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/change-tools-or-instructions) (official-docs) -- "Shorten or downscale a tool result or image before you first send it."
- [API versions](https://platform.claude.com/docs/en/api/versioning) (official-docs) -- "The `temperature`, `top_p`, and `top_k` request parameters are removed. A request that sends any of them returns a 400 error on every model."
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "We've launched automatic caching for the Messages API. Add a single `cache_control` field to your request body"
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Unless you choose a TTL yourself, Claude Code requests the one-hour TTL only on a Claude subscription within your plan's included usage."


### Official documentation: Anthropic API pricing
*Find the OFFICIAL documentation for "Anthropic API pricing": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

Anthropic's official pricing page (read 2026-12-24) confirms the build's three rates ($8 one-hour cache write, $0.20 cache read, $20 output per MTok) as Claude Opus 5.5 and 5.6 global standard-speed prices, with $4 base input and $5 five-minute write. There is nothing to install for pricing itself: the build should price the `usage` token fields of each request against a dated, pinned price table. The main trap for the experiment is that Claude Code on an API key or cloud provider defaults to the 5-minute cache, so the one-hour TTL behind the $8 figure must be set explicitly.

**Key findings**
- Claude Opus 5.6 and 5.5, per MTok: base input $4, 5-minute cache write $5, 1-hour cache write $8, cache read $0.20 (0.05x), output $20.
- Claude Sonnet 5.6 and 5.5: $2 / $2.50 / $4 / $0.10 / $10. By calculation from the table, every rate is exactly half the Opus 5.6 rate, so identical token counts give identical cost shares on the two.
- Cache multipliers differ by model: 0.1x is the standard read rate, 0.05x applies to Opus and Sonnet 5.5/5.6, and 0.025x to Fable/Mythos 5.1/5.2. Opus 5 is $5 input, $10 1-hour write, $0.50 read, $25 output. Cost shares therefore do not carry across model families unchanged.
- By calculation at Opus 5.6 rates, one token written to the 1-hour cache costs as much as 40 later cache reads of it, and one output token as much as 100 cache reads.
- Usage fields: `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`, `output_tokens`, and `cache_creation.ephemeral_5m_input_tokens` / `ephemeral_1h_input_tokens`. Total input is the sum of cache read, cache creation and `input_tokens`.
- Claude Code requests a 1-hour TTL by default only for the main conversation on a subscription within plan usage. On an API key, usage credits or a cloud provider the default is 5 minutes. Subagents and other side requests default to 5 minutes apart from some server-controlled helpers.
- Claude Code TTL controls: `CLAUDE_CODE_PROMPT_CACHE_TTL` and `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL` (values `5m` or `1h`, v2.1.242+), `ENABLE_PROMPT_CACHING_1H`, and `FORCE_PROMPT_CACHING_5M`, which overrides the others.
- Claude Code and Agent SDK `total_cost_usd` / `costUSD` are client-side estimates from a bundled price table, not billing data. `usage` excludes subagent activity, while `total_cost_usd` and `modelUsage` include it. Per-step `output_tokens` is a placeholder.
- Tool use adds a system prompt of 285 tokens (Opus 5.6 and Sonnet 5.6, tool_choice auto or none). On 4.7 and later models the Anthropic bash tool adds 325 tokens and `text_editor_20250728` adds 974. Custom tool names, descriptions, schemas, calls and results are billed as ordinary tokens.
- Token counting (`POST /v1/messages/count_tokens`) is free, rate-limited separately from messages, and returns an estimate that ignores caching. Claude 4.7 and later tokenizers produce about 30% more tokens than earlier ones for the same text.
- Minimum cacheable prefix is 512 tokens on Opus 5.5/5.6 and Sonnet 5.5/5.6, with at most 4 explicit breakpoints and a 20-position lookback. A change to tool definitions invalidates the cache for tools, system and messages.
- Opus 5.5/5.6, Sonnet 5.5/5.6 and Fable/Mythos 5.1/5.2 return a 400 for `tool_choice` `any` or `tool`, so the API cannot force these models to call a retrieval tool.
- Claude Code defers MCP tool definitions by default on supported models: only tool names and server instructions are in context until a tool is used. Its cost documentation says CLI tools are more context-efficient than MCP servers.
- Claude Code reads back at most 30,000 characters of bash output by default (`BASH_MAX_OUTPUT_LENGTH`, maximum 150,000). This bears on whole-file printing through the shell.
- Modifiers not in the three quoted rates: `inference_geo: "us"` is 1.1x on all token categories, fast mode on Opus 5.6 is $8 input / $40 output, Batch is 50% off, and Haiku 5.5 costs 5x more for prompts over 100,000 tokens.

**Recommendations**
- State the price basis in the spec: model ID, standard speed, global inference, 1-hour TTL, list price, read from the pricing page on 2026-12-24. Confirm the model against EVIDENCE.md; the rates alone match both Opus 5.5 and 5.6.
- Compute cost from token counts, not from the client estimate: (input x 4 + write_5m x 5 + write_1h x 8 + cache_read x 0.20 + output x 20) / 1,000,000 for Opus 5.5/5.6. Keep `total_cost_usd` only as a cross-check, and include subagent usage.
- For the experiment, set both TTL variables to `1h` in every arm, and reject any run whose `usage.cache_creation` shows unexpected 5-minute writes on the main conversation. Read the TTL split per request, since it decides $5 versus $8.
- Pin the Claude Code version (install a specific version, set `DISABLE_AUTOUPDATER=1`), the model ID and the effort level, and keep them identical across arms. Upgrades change the system prompt and tools.
- Control cache warmth between arms. Runs in the same directory with the same git status can read each other's cached prefix, so alternate or randomise arm order, or isolate each run the same way, and report first-request writes separately.
- Price the offered tool's overhead in the arithmetic: definition tokens written once and re-read on every later request, plus each result written and re-read. Include the case where an MCP tool is deferred and needs a load step before first use.
- Do not plan on forced tool choice to make the agent use retrieval. Use a tool description, user or system instructions, or harness-level hooks and permission rules, and measure the actual call rate.
- If the design changes reads through hooks, do not use `--bare` for those runs, because hooks do not run in it. A deny rule on a whole tool changes what the model is offered, while a scoped rule such as `Bash(rm *)` does not.
- Append only: never rewrite or compress earlier tool results, system prompt or tools mid-conversation. Return less at the time of the call.
- For harnesses that do not run Claude, price each with its own provider's rate card. Keep the price table as data in the measurement script, and report token counts alongside dollars so results can be repriced.

**current version:** Pricing page: unversioned, as read 2026-12-24. API version header `anthropic-version: 2026-10-21`. Python SDK `anthropic` 2.25.0. Claude Code `@anthropic-ai/claude-code` 2.1.358. Model IDs `claude-opus-5-6` and `claude-sonnet-5-6`.

**api surface**
- POST /v1/messages with header `anthropic-version: 2026-10-21`: read `usage.input_tokens`, `usage.cache_creation_input_tokens`, `usage.cache_read_input_tokens`, `usage.output_tokens`, `usage.cache_creation.ephemeral_5m_input_tokens`, `usage.cache_creation.ephemeral_1h_input_tokens`
- `cache_control: {"type":"ephemeral","ttl":"1h"}` (only if the build calls the API directly; Claude Code manages breakpoints itself)
- POST /v1/messages/count_tokens (`client.messages.count_tokens`) to size tool definitions and tool results offline
- `diagnostics: {"previous_message_id": ...}` for finding cache misses in direct API runs
- `claude -p "<task>" --output-format json`: `total_cost_usd`, per-model breakdown, `usage`, `is_error`
- Agent SDK result message: `total_cost_usd`, `modelUsage` / `model_usage` with input, output, cache read and cache creation tokens per model
- Environment: `CLAUDE_CODE_PROMPT_CACHE_TTL=1h`, `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL=1h`, `DISABLE_AUTOUPDATER=1`, `BASH_MAX_OUTPUT_LENGTH`
- Install, only for measurement: `pip install anthropic` (Python 3.10+); Claude Code pinned with `npm install -g @anthropic-ai/claude-code@<version>` or the native installer's version argument

**pitfalls**
- The default Claude Code TTL on an API key is 5 minutes ($5 write on Opus 5.6), not the 1 hour ($8) assumed in the build's figures. A mismatch changes every cost share.
- `total_cost_usd` can drift when prices change, when the installed version does not know a model, or when billing rules are not modelled. Opus 5.6 is days old, so check `costBasis` is not `unknown`.
- Per-step `output_tokens` in the SDK is a placeholder, and assistant messages from parallel tool calls share one ID and usage. Deduplicate by ID and take output totals from the result message.
- Cache reads dropped to 0.05x on the 5.5/5.6 Opus and Sonnet models (Sonnet 5.5 on 2026-10-07) and are 0.025x on Fable 5.1/5.2. Cost figures computed with the older 0.1x rule are wrong for these.
- Sonnet 5's $2/$10 became standard; the announced rise to $3/$15 on 2026-09-01 did not happen.
- API version 2026-10-21 rejects `temperature`, `top_p` and `top_k` on every model, so an experiment cannot pin temperature to 0. Plan repeated runs for variance. Python SDK 1.0 removed these parameters too, and 2.0.0 is the first to use the new API version.
- Sonnet 5.6 keeps thinking always on and defaults to `medium` effort (5.5 defaulted to `high`). Set effort explicitly, since thinking tokens bill as output.
- On Opus 5.6 and other models with preserved thinking, editing the system prompt, tools or earlier messages can return a 400 or drop thinking blocks. A design that rewrites history to shrink old reads is unsafe.
- Forced `tool_choice` returns a 400 on current Opus, Sonnet and Fable models.
- Switching model, speed or (on many models) effort, compaction, adding or removing upfront tools, and upgrading Claude Code all rebuild cache and add write cost unrelated to the tool under test.
- The pricing documentation says the Claude 4.7+ tokenizer yields about 30% more tokens. Token counts measured on older models must not be reused.

*As of: 2026-12-24. Pricing, caching and Claude Code documentation read on this date; the pricing page carries no version number. Opus 5.6 and Sonnet 5.6 launched 2026-12-21.*

**Sources**
- [Pricing (Claude Platform docs)](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Cache hits and refreshes on Claude Opus 5.6, Claude Opus 5.5, Claude Sonnet 5.6, and Claude Sonnet 5.5 are priced at 0.05x the base input price."
- [Prompt caching (Claude Platform docs; first 100,000 characters read)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Writes happen only at breakpoints."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Unless you choose a TTL yourself, Claude Code requests the one-hour TTL only on a Claude subscription within your plan's included usage."
- [Track cost and usage (Agent SDK)](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The total_cost_usd and costUSD fields are client-side estimates, not authoritative billing data."
- [Manage costs effectively (Claude Code)](https://code.claude.com/docs/en/costs) (official-docs) -- "MCP tool definitions are deferred by default, so only tool names and server instructions enter context until Claude uses a specific tool."
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "With --output-format json, the response payload includes total_cost_usd and a per-model cost breakdown"
- [Claude Code environment variables (first 100,000 characters read)](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Maximum number of characters of bash output that Claude Code reads back into a command's result (default: 30000; maximum: 150000)."
- [Claude Code advanced setup](https://code.claude.com/docs/en/setup) (official-docs) -- "The native installer accepts either a specific version number or a release channel (latest or stable)."
- [Define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools) (official-docs) -- "return a 400 error for both types regardless of thinking settings"
- [Token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting) (official-docs) -- "token counting provides an estimate without using caching logic"
- [Preserved thinking](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking) (official-docs) -- "If any of them changes, the block fails the prefix check, and the request can get a 400 error. So only add to a conversation"
- [Cache diagnostics](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics) (official-docs) -- "Pass the id of your previous response, and the API compares the two requests."
- [API versions](https://platform.claude.com/docs/en/api/versioning) (official-docs) -- "The temperature, top_p, and top_k request parameters are removed. A request that sends any of them returns a 400 error on every model."
- [Python SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/python) (official-docs) -- "Python 3.10 or later is required."
- [Models overview](https://platform.claude.com/docs/en/about-claude/models/overview) (official-docs) -- "Every Claude model ID is a pinned snapshot, including the dateless IDs used from the 4.6 generation on."
- [Claude Platform release notes (first 100,000 characters summarised)](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "Paraphrase: Oct 7, 2026, Sonnet 5.5 cache reads dropped from $0.20 to $0.10 per MTok; Dec 21, 2026, Opus 5.6 and Sonnet 5.6 launched."
- [anthropic on PyPI (JSON)](https://pypi.org/pypi/anthropic/json) (other) -- "info.version: 2.25.0; requires_python: >=3.10"
- [@anthropic-ai/claude-code latest (npm registry)](https://registry.npmjs.org/@anthropic-ai/claude-code/latest) (other) -- "Version 2.1.358; engines node >=18.0.0"


### Official documentation: Model Context Protocol
*Find the OFFICIAL documentation for "Model Context Protocol": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

The current stable MCP specification is revision 2026-07-28. It removes the initialize handshake and sessions, so build a local stdio server on an official SDK (TypeScript `@modelcontextprotocol/server` 2.6.0 or Python `mcp` 2.4.1) that also serves the older handshake, because Codex's client code still starts with 2025-06-18. MCP only offers the tool and does not redirect reading; that takes harness-specific configuration such as upfront tool loading, server instructions and pre-tool hooks. No source opened here shows that any of these makes an agent use the tool instead of reading files, so adoption is unproven and belongs in the first experiment.

**Key findings**
- Spec: `LATEST_PROTOCOL_VERSION` is "2026-07-28" in the official schema; the changelog compares it with 2025-11-25.
- 2026-07-28 removes `initialize`/`notifications/initialized` and protocol sessions. Every request carries the protocol version and client capabilities in `_meta`, servers MUST implement `server/discover`, and every result needs `resultType`.
- A request missing a required `_meta` field is rejected with -32602. New MCP error codes are -32020, -32021 and -32022.
- Tools: `tools/list` returns name, description, `inputSchema`, optional `outputSchema` and annotations. `tools/call` returns `content`, optional `structuredContent` and `isError`. Names SHOULD be 1 to 128 characters.
- `tools/list` SHOULD be in deterministic order, which the spec says helps LLM prompt cache hit rates. List results carry `ttlMs` and `cacheScope`.
- stdio: one JSON-RPC message per line with no embedded newlines; stdout carries only MCP messages; logs go to stderr; the server should exit when stdin closes.
- Roots, Sampling, Logging and the HTTP+SSE transport are deprecated in 2026-07-28. The deprecation policy gives at least twelve months before removal.
- SDKs: TypeScript server package 2.6.0 (Apache-2.0, Node 20 or newer). Python `mcp` 2.4.1, released 2026-12-23 (MIT, Python 3.11 or newer). The spec repository is moving from MIT to Apache-2.0, with non-spec documentation under CC-BY-4.0.
- Claude Code v2.1.323 or later uses a client built on TypeScript SDK 2.x that supports 2026-07-28; other servers connect with the older handshake.
- Claude Code defers MCP tools behind tool search by default: only tool names and server instructions load at session start. `_meta["anthropic/alwaysLoad"]: true` on a tool, or `"alwaysLoad": true` on the server entry, loads it upfront. `ENABLE_TOOL_SEARCH` accepts unset, true, auto, auto:N and false.
- Claude Code truncates server instructions and upfront tool descriptions at 4,096 characters, and deferred tool descriptions at 16,384. Before v2.1.296 the shorter limit was 2,048.
- Claude Code warns above 10,000 tokens of MCP output and caps it at 25,000 by default (`MAX_MCP_OUTPUT_TOKENS`). A larger successful non-image result is saved to a file, which Claude then has to read. A tool can set its own text limit with `anthropic/maxResultSizeChars`.
- Claude Code `PreToolUse` hooks can return allow, deny, ask or defer, rewrite arguments with `updatedInput`, and add `additionalContext`. `PostToolUse` can replace what the model sees with `updatedToolOutput`.
- Codex source (main branch): startup timeout 30 s, tool timeout 300 s, client initializes with 2025-06-18, and server instructions become the tool namespace description. Server settings include `enabled_tools`, `disabled_tools`, `required` and `startup_timeout_sec`.
- Codex `PreToolUse` source supports deny, `additionalContext`, and `updatedInput` together with `permissionDecision: "allow"`. `ask` is unsupported and fails open.
- Gemini CLI (does not run a Claude model): MCP servers go under `mcpServers` in `settings.json`, tools are named `mcp_{server}_{tool}`, server instructions are appended to the system instructions, and `BeforeTool` hooks can deny a call or override its input.

**Recommendations**
- Judgment: build one local stdio server with an official SDK in whichever of TypeScript or Python the repository already uses. In TypeScript use `serveStdio(() => buildServer())` so both protocol eras work. Keep retrieval logic in a plain library that the server only wraps, so a CLI or another harness can call it.
- Judgment: expose as few tools as possible, ideally one, with a fixed name, short description, fixed ordering and `readOnlyHint: true`. Put when to use it in the first few hundred characters of both the description and the server `instructions`.
- For Claude Code, test with the tool loaded upfront (`anthropic/alwaysLoad`), and count the added definition tokens in the measured cost. A deferred tool shows the model only its name plus the server instructions.
- Judgment: cap every result well below the harness limits (for example about 8,000 tokens, an estimate) with explicit truncation text and a way to ask for the next part. An oversized result saved to a file brings back the whole-file reading the build aims to remove.
- Judgment: return plain compact text in `content` only, without `structuredContent` or `outputSchema`. The spec asks structured results to repeat the JSON as text, and how each harness bills that was not checked. Return 'nothing found' as a normal result with fixed text, and real failures with `isError: true` and an actionable message.
- Do not rely on MCP to change reading behavior. Treat redirection as a separate per-harness layer (Claude Code `PreToolUse`, Codex `PreToolUse`, Gemini `BeforeTool`) and test it as its own experiment arm. Matching shell commands such as `cat` is heuristic (judgment), so measure how many reads slip past it.
- Do not depend on sessions, roots, sampling, MCP logging, resources or elicitation. Take the repository root from launch configuration or a tool argument, and log to stderr.
- In the experiment, pin the harness version, set the Claude Code main cache TTL to 1 hour (`promptCacheTtl`) to match the $8 cache-write price, and use `--strict-mcp-config` with an explicit `--mcp-config` in both arms so other servers do not differ between them.
- Keep the tool set constant during a session so that upfront-loaded definitions do not invalidate the prompt cache.

**current version:** MCP specification 2026-07-28 (SDKs: @modelcontextprotocol/server 2.6.0; Python mcp 2.4.1)

**api surface**
- Protocol methods: `server/discover`, `tools/list`, `tools/call`; legacy `initialize` for older clients (the SDK handles both)
- Tool definition: `name`, `description`, `inputSchema` (JSON Schema 2020-12), `annotations.readOnlyHint`, `_meta["anthropic/alwaysLoad"]`
- Tool result: `content: [{type: "text", text}]`, `isError`, `resultType`; server `instructions`
- TypeScript: `npm install @modelcontextprotocol/server`; `McpServer`, `registerTool(name, {description, inputSchema}, handler)`, `serveStdio` from `@modelcontextprotocol/server/stdio`
- Python: `pip install "mcp[cli]"`; `from mcp.server import MCPServer`; `@mcp.tool()`
- Claude Code install: `claude mcp add [options] <name> -- <command> [args...]`, or a project `.mcp.json` with `mcpServers`; scopes local (default), project, user
- Claude Code settings: `alwaysLoad`, `ENABLE_TOOL_SEARCH`, `MAX_MCP_OUTPUT_TOKENS`, `--mcp-config`, `--strict-mcp-config`, `promptCacheTtl`; hooks `PreToolUse` and `PostToolUse`; MCP tool name `mcp__<server>__<tool>`
- Codex: per-server `enabled`, `required`, `enabled_tools`, `disabled_tools`, `startup_timeout_sec`, `tool_timeout_sec`; configured as `[mcp_servers.<name>]` with `command` and `args` in `~/.codex/config.toml` [uncertain]
- Gemini CLI: `gemini mcp add [options] <name> <commandOrUrl> [args...]` or `mcpServers` in `settings.json`; `includeTools`, `excludeTools`; `BeforeTool` hook

**pitfalls**
- 2026-07-28 is a breaking revision: handshake, sessions, `ping`, SSE resumability and server-initiated requests are gone, and resource-not-found moved from -32002 to -32602.
- In TypeScript SDK v2, connecting a server straight to `StdioServerTransport` serves only the 2025-era protocol, and the README's minimal example does exactly that. Use `serveStdio`.
- v1 names are outdated: TypeScript moved from `@modelcontextprotocol/sdk` to split packages, and Python's example now uses `MCPServer`. Older tutorials will not match.
- A server that supports only 2026-07-28 may fail with clients that still use `initialize`, such as Codex's default path.
- Claude Code defers MCP tools by default, so a tool can be installed and never be loaded or called.
- Oversized results are saved to a file in Claude Code. Codex also truncates tool output, reportedly around 10,000 tokens by default [uncertain].
- With Claude Code tool search off or the tool loaded upfront, adding or removing tool definitions mid-session invalidates the prompt cache.
- On an API key, Claude Code's main-conversation cache TTL defaults to 5 minutes, not the 1 hour assumed by the $8 cache-write price.
- In `claude -p`, Agent SDK and cloud sessions, project `.mcp.json` servers load without an approval prompt.
- A timed-out Claude Code `PreToolUse` command hook generally does not block the call, so redirection can fail open. Codex `ask` decisions also fail open.
- Claude Code moves MCP calls longer than two minutes to the background.
- Gemini CLI: consumer access moved to the closed-track Antigravity CLI on 2026-06-18; the open-source CLI remains for enterprise and paid API-key users. Its server names should not contain underscores.

*As of: 2026-12-24: spec revision 2026-07-28; TypeScript server SDK 2.6.0; Python mcp 2.4.1. modelcontextprotocol.io was refused by the proxy, so spec text was read from the official GitHub repository (main branch). Claude Code docs and Codex and Gemini source files are as served on this date.*

**Sources**
- [MCP specification 2026-07-28: changelog](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/changelog.mdx) (official-docs) -- "Make MCP stateless: remove the initialize/notifications/initialized handshake."
- [MCP specification 2026-07-28: Tools](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/server/tools.mdx) (official-docs) -- "Clients SHOULD provide tool execution errors to language models to enable self-correction."
- [MCP specification 2026-07-28: stdio transport](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/transports/stdio.mdx) (official-docs) -- "The server MUST NOT write anything to its stdout that is not a valid MCP message."
- [MCP specification 2026-07-28: server/discover](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/server/discover.mdx) (official-docs) -- "Optional natural-language guidance for LLMs on how to use this server effectively."
- [MCP specification 2026-07-28: base protocol](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/index.mdx) (official-docs) -- "Servers MUST NOT rely on prior requests over the same connection to establish context."
- [MCP schema.ts 2026-07-28](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/schema/2026-07-28/schema.ts) (official-docs) -- "LATEST_PROTOCOL_VERSION = "2026-07-28""
- [MCP repository LICENSE](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/LICENSE) (repo) -- "All new code and specification contributions to the project are licensed under Apache-2.0."
- [MCP TypeScript SDK README](https://raw.githubusercontent.com/modelcontextprotocol/typescript-sdk/main/README.md) (official-docs) -- "npm install @modelcontextprotocol/server"
- [TypeScript SDK server package.json](https://raw.githubusercontent.com/modelcontextprotocol/typescript-sdk/main/packages/server/package.json) (repo) -- "version 2.6.0, license Apache-2.0, Node >=20"
- [TypeScript SDK: supporting protocol revision 2026-07-28](https://raw.githubusercontent.com/modelcontextprotocol/typescript-sdk/main/docs/migration/support-2026-07-28.md) (official-docs) -- "connected directly to a `StdioServerTransport` serves only the 2025-era protocol"
- [MCP Python SDK README](https://raw.githubusercontent.com/modelcontextprotocol/python-sdk/main/README.md) (official-docs) -- "from mcp.server import MCPServer"
- [PyPI: mcp](https://pypi.org/project/mcp/) (other) -- "mcp 2.4.1, December 23, 2026, MIT, Python 3.11 or later"
- [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp) (official-docs) -- "Only tool names and server instructions load at session start"
- [Claude Code docs: Hooks](https://code.claude.com/docs/en/hooks) (official-docs) -- "precedence is `deny` > `defer` > `ask` > `allow`"
- [Claude Code docs: prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Tool definitions sit in the system prompt layer, so the cache invalidates when the set of tool definitions in the request changes between turns."
- [Codex source: MCP server config types](https://raw.githubusercontent.com/openai/codex/main/codex-rs/config/src/mcp_types.rs) (repo) -- "Explicit allow-list of tools exposed from this server."
- [Codex source: rmcp_client.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/codex-mcp/src/rmcp_client.rs) (repo) -- ".with_protocol_version(ProtocolVersion::V_2025_06_18)"
- [Codex source: pre_tool_use.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/hooks/src/events/pre_tool_use.rs) (repo) -- "unsupported permissionDecision:allow"
- [Gemini CLI docs: MCP servers](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/tools/mcp-server.md) (official-docs) -- "appended to the system instructions"
- [Gemini CLI docs: hooks reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/hooks/reference.md) (official-docs) -- "merges with and overrides"
- [Gemini CLI README](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/README.md) (official-docs) -- "moved to Antigravity CLI on June 18, 2026"


### Official documentation: OpenAI API prompt caching
*Find the OFFICIAL documentation for "OpenAI API prompt caching": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

OpenAI prompt caching is a server-side feature of the API with nothing to install; on `gpt-5.6` and later it is controlled by `prompt_cache_options` (implicit mode by default) and optional `prompt_cache_breakpoint` markers, and measured through cache read and write token counts in `usage`. For this build it matters mainly for an OpenAI-model harness such as Codex: the lookup tool's definitions should stay fixed for the whole session, and cost must be computed from OpenAI's own usage fields and prices, not from EVIDENCE.md's Claude prices. OpenAI's main caching guide and pricing pages could not be opened (the proxy refused them), so API details here come from OpenAI's Agents SDK docs and official SDK source, while prices and minimum prefix length are [uncertain].

**Key findings**
- No separate version number for prompt caching was found. The official Python SDK is openai 3.76.1; the changelog dates it 2026-12-23 and PyPI reports the same version.
- `prompt_cache_options` is documented as supported for `gpt-5.6` and later. Its `mode` is `implicit` (default, one automatic breakpoint) or `explicit` (no automatic breakpoint). With `explicit` and no breakpoints, the request does not use prompt caching.
- Each request can write up to four breakpoints. Matching considers up to the latest 80 breakpoints in the conversation.
- In the Responses API, `ttl` is a minimum lifetime of `30m` (default) or `12h`. The Chat Completions parameter docs say `30m` is currently the only supported value.
- A breakpoint is set on a content block. The Agents SDK docs show `"prompt_cache_breakpoint": {"mode": "explicit"}` on the last part of the reusable prefix. A breakpoint without its own `ttl` inherits the request's `ttl`.
- `prompt_cache_retention` (`in_memory` or `24h`) is deprecated in favour of `prompt_cache_options.ttl`. It is a maximum retention policy, whereas `ttl` is a minimum lifetime. For `gpt-5.5`, `gpt-5.5-pro` and future models only `24h` is supported.
- For older models that accept both retention values, the default is `24h` for organisations without Zero Data Retention and `in_memory` for those with it.
- `prompt_cache_key` is an optional string used to improve cache hit rates. It replaces the older `user` field.
- Responses usage reports `input_tokens`, `input_tokens_details.cached_tokens`, `input_tokens_details.cache_write_tokens`, an optional `cache_write_tokens_details` with `ttl_30m_tokens` and `ttl_12h_tokens`, `output_tokens` and reasoning tokens.
- Chat Completions reports `cached_tokens` and `cache_write_tokens` under prompt token details. The latter is described as the "unadjusted" number of prompt tokens written.
- Cache diagnostics are requested with `prompt_cache_options.comparison_response_id`. Results are `cache_hit`, `cache_miss`, `comparison_response_not_found` or `unavailable`.
- Cache miss reasons are `model_changed`, `prompt_cache_key_changed`, `tools_changed`, `text_format_changed`, `reasoning_effort_changed`, `verbosity_changed`, `context_compacted`, `input_changed` and `service_tier_changed`.
- `prompt_cache_options.prewarm: true` prepares the cache without generating output (it forces `generate` to false).
- Codex (main branch, read 2026-12-24) can derive `prompt_cache_key` from session metadata, take a custom key or omit it. It sends `prompt_cache_options` only when a cache TTL is set, and `tool_choice` is `auto`. Tools normally go in the top-level `tools` field; Responses Lite and some replay cases place them in an input item.
- Changelog dates: diagnostics 3.9.0 (2026-09-05), prewarm 3.15.0 (2026-09-18), 30-minute write counts 3.36.0 (2026-10-21), breakpoint TTL options 3.40.0 (2026-10-27), 12-hour Responses caching 3.45.0 (2026-11-03).
- [uncertain] On `gpt-5.6` and later, cache writes are billed at 1.25x the uncached input rate (2.5x for `12h`) and reads at 0.1x, with 0.05x listed for some GPT-6.1 models. Earlier models have no write surcharge. This comes from search results only; the pricing page was not opened.
- [uncertain] The minimum cacheable prefix is 1,024 tokens on `gpt-5.6` and later, and varies with request settings on earlier models. Older material describes hits in 128-token steps above 1,024. This comes from search results only.
- [uncertain] The cached context includes OpenAI-provided instructions, developer messages, tool definitions and conversation history, matched as an exact prefix. This comes from search results of the guide only.

**Recommendations**
- Register the lookup tool at session start and keep its name, description, schema and ordering byte-identical for the whole session. A changed tool list is a documented miss reason (`tools_changed`).
- To limit which tools can be called mid-session, such as when steering away from built-in reading, use `tool_choice` of type `allowed_tools` with mode `auto` or `required` instead of removing definitions. That this preserves the cache is [uncertain], so confirm it with cache diagnostics.
- Count the tool's definition as part of the fixed-start cost in the arithmetic, since it is sent with every request. Keep it short.
- Keep tool results append-only: do not rewrite or trim earlier lookup results mid-session. `input_changed` and `context_compacted` are documented miss reasons.
- Keep model, reasoning effort, verbosity, service tier and `prompt_cache_key` the same in the baseline and tool arms, and within each session.
- If the experiment includes an OpenAI-model harness, record per request: input, cached, cache-write (by TTL), output and reasoning tokens. Price them at the current list price, checked on the day of the run.
- Do not carry EVIDENCE.md's prices ($8 write, $0.20 read, $20 output) or its 35 / 22.6 / 15.9 cost shares over to OpenAI models. Label any cross-provider saving as a model or guess until measured.
- [uncertain] If the quoted multipliers hold, the write-to-read price ratio is about 12.5 to 1 on GPT-5.6 at 30 minutes, against 40 to 1 at the EVIDENCE.md prices. The same token reduction would then split differently in dollars, so show the arithmetic separately per provider.
- Do not make the design depend on OpenAI-only controls (breakpoints, `ttl`, `prewarm`, `allowed_tools`). The retrieval path should work unchanged without them.
- Before the spec states any OpenAI price or minimum length as fact, someone with access should open the official prompt-caching guide and pricing page.

**current version:** No separate prompt-caching version found; current official Python SDK is openai 3.76.1 (changelog date 2026-12-23)

**api surface**
- Endpoints: the Responses API and Chat Completions (both take the cache parameters)
- Request: `prompt_cache_key: string` (optional)
- Request (`gpt-5.6`+): `prompt_cache_options: {mode: "implicit"|"explicit", ttl: "30m"|"12h" (12h on Responses only), prewarm: bool, comparison_response_id: string}`
- Content block: `prompt_cache_breakpoint: {mode: "explicit"}`, up to four writes per request
- Request (older models, deprecated): `prompt_cache_retention: "in_memory"|"24h"`
- Request: `tools` (keep stable) and `tool_choice: {type: "allowed_tools", mode: "auto"|"required", tools: [...]}`
- Response usage (Responses): `input_tokens`, `input_tokens_details.{cached_tokens, cache_write_tokens, cache_write_tokens_details.{ttl_30m_tokens, ttl_12h_tokens}}`, `output_tokens`, `output_tokens_details.reasoning_tokens`
- Response usage (Chat Completions): `prompt_tokens_details.{cached_tokens, cache_write_tokens}`
- Response: `prompt_cache_options` (applied settings) and `prompt_cache_diagnostics`

**pitfalls**
- `prompt_cache_retention` is deprecated; code that relies on it should move to `prompt_cache_options.ttl` for `gpt-5.6`+. The two mean different things (maximum versus minimum).
- The retention enum was corrected from `in-memory` to `in_memory` in SDK 2.33.0 / 2.34.0 (2026-04-28 and 2026-05-04).
- `12h` appears in the Responses parameter docs but not in Chat Completions.
- The Agents SDK docs mention only the `30m` TTL, while the newer SDK parameter docs list `30m` and `12h`. Check model support before using `12h`.
- `mode: "explicit"` with no breakpoints turns caching off for that request.
- Changing tools, model, reasoning effort, verbosity, output format, cache key, service tier or earlier input, or compacting context, can cause a miss. [uncertain] OpenAI's GPT-6 announcement is reported to say reasoning effort can change on GPT-6 without breaking the cache; it was not opened.
- `cache_write_tokens` is described as "unadjusted" in Chat usage, so do not assume input minus cached minus written gives the uncached count without checking it against a real bill.
- A baseline and a tool arm run close together can share cached prefixes and distort cost. Run them with separate `prompt_cache_key` values, and do not treat a key as guaranteed isolation [uncertain].
- The `ttl` is a minimum lifetime, not an expiry: entries may be retained longer, so waiting 30 minutes does not guarantee a cold cache.
- Agents SDK: do not set a cache field both directly on `ModelSettings` and under the same key in `extra_args`.
- [uncertain] Older OpenAI cookbook pricing tables show no cache-write charge and predate `gpt-5.6`; do not use them to price newer models.
- developers.openai.com, platform.openai.com and openai.com were refused by the proxy, so the main guide, pricing page and announcements were not read.

*As of: 2026-12-24 (openai-python 3.76.1; Agents SDK docs and Codex source from main on that date)*

**Sources**
- [OpenAI Agents SDK documentation: Models (prompt caching settings)](https://raw.githubusercontent.com/openai/openai-agents-python/main/docs/models/index.md) (official-docs) -- "add a breakpoint to the content part that ends the reusable prefix."
- [openai-python: Responses create parameters (generated from the API spec)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_create_params.py) (repo) -- "Supported values are `30m` (the default) and `12h`."
- [openai-python: Chat Completions create parameters](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/chat/completion_create_params.py) (repo) -- "Defaults to `30m`, which is currently the only supported value."
- [openai-python: Responses usage type](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_usage.py) (repo) -- "The number of input tokens that were written to the cache."
- [openai-python: Chat completion usage type](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/completion_usage.py) (repo) -- "The unadjusted number of prompt tokens written to cache."
- [openai-python: input text content block (prompt_cache_breakpoint)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_input_text.py) (repo) -- "Marks the exact end of a reusable prompt prefix."
- [openai-python: Response type (cache options and diagnostics)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response.py) (repo) -- "The estimated number of input tokens affected after the first detected divergence."
- [openai-python: allowed_tools tool choice type](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/tool_choice_allowed.py) (repo) -- "Constrains the tools available to the model to a pre-defined set."
- [openai-python CHANGELOG](https://raw.githubusercontent.com/openai/openai-python/main/CHANGELOG.md) (repo) -- "add 12-hour Responses caching and cache-write usage"
- [openai package metadata on PyPI](https://pypi.org/pypi/openai/json) (other) -- "info.version: 3.76.1"
- [Codex CLI source: codex-rs/core/src/client.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/client.rs) (repo) -- "The caller's policy controls the request body independently of the session-id header."


### Official documentation: OpenAI Codex CLI
*Find the OFFICIAL documentation for "OpenAI Codex CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

Codex CLI is at 0.180.0 (Apache-2.0, npm, published 2026-12-23) and can be offered a deterministic lookup as a local stdio MCP server, steered by AGENTS.md and optionally by PreToolUse hooks. The catalogue entries I could read run models in code-only mode and MCP tools are deferred behind tool search by default, so registering a server does not mean the model will see or call it. No dedicated read or grep tool appeared in the tool-planning source, so reading goes through the shell, and redirection means matching shell commands. OpenAI's documentation sites were refused by the network proxy, so these facts come from the official repository's README, docs/config.md and main-branch source, not the 0.180.0 tag or the hosted docs.

**Key findings**
- Version: npm lists @openai/codex 0.180.0, published 2026-12-23T01:52:57Z, license Apache-2.0, node >=16, binary `codex`.
- Install (README): `npm install -g @openai/codex`, `brew install --cask codex`, or the standalone installer scripts at chatgpt.com/codex/install.sh and install.ps1. Run `codex`, then sign in with ChatGPT or set up an API key.
- Features `shell_tool`, `unified_exec`, `hooks` and `mcp_lazy_stdio_startup` are Stable and on by default. `tool_search` is a removed no-op flag because tool search is now always enabled.
- Tool planning registers `exec_command`, `write_stdin` and `apply_patch` (plus `view_image` and MCP resource tools). No dedicated file-read or grep tool appears.
- Catalogue entries gpt-6.3-astra, gpt-6.2-sol and gpt-6.2-astra show tool_mode `code_mode_only`, as does gpt-6-astra, with a 10,000-token truncation policy. Only part of models.json was read, so other entries are unchecked.
- In code mode the model writes JavaScript in an `exec` tool and calls nested tools as `tools.<name>(...)`. Deferred tools may be omitted from the description and are found through `ALL_TOOLS` or `tools.tool_search({query, limit})`. `max_output_tokens` for exec results defaults to 10000.
- MCP tools get `Deferred` exposure when the model supports tool search and the search tool is allowed, otherwise `Direct`.
- The MCP server's `instructions` from initialize become the tool namespace description. The source read shows no length limit on them.
- Setting `direct_only_tool_namespaces` under the code-mode feature config exposes a namespace only as direct model tools, bypassing deferral and code mode. Its effect on a user's MCP server was read in source, not tested [uncertain].
- MCP naming: the hook name is `mcp__<server>__<tool>`. Names are sanitized, must fit 128 bytes, and get hash suffixes on collision or truncation.
- MCP timeouts in source: startup default 30 s. A 300 s tool-call constant exists, but where it is applied was not seen [uncertain]. A search excerpt of the hosted docs said 10 s and 60 s, which conflicts [uncertain]. Set both explicitly.
- MCP approval: mode `auto` skips approval when `readOnlyHint` is true. Otherwise it asks if `destructiveHint` or `openWorldHint` is true, and both default to true. Under approval policy `never`, a call that needs approval is denied.
- Hook events: PreModelRequest, PostModelRequest, PreToolUse, PermissionRequest, PostToolUse, PreCompact, PostCompact, SessionStart, SessionEnd, UserPromptSubmit, SubagentStart, SubagentStop, Stop, Interrupt. `command` and `mcp_tool` handlers carry settings, and `onFailure` defaults to `continue`, so a failing hook lets the call proceed.
- Shell calls reach hooks as tool_name `Bash` with tool_input `{command}`. `apply_patch` also matches `Write` and `Edit`. No read-tool alias exists in the hook-names file.
- PreToolUse accepts `permissionDecision: deny` with a reason, or `permissionDecision: allow` with `updatedInput`, and extracts `additionalContext`. `ask`, `allow` without `updatedInput`, `continue:false` and `stopReason` are rejected. PostToolUse rejects `updatedMCPToolOutput` and `suppressOutput`, so MCP output cannot be replaced there.
- Nested code-mode calls appear to pass through the same hook dispatch, since the registry does not branch on call source for pre-hooks. This was not confirmed end to end [uncertain].
- Hook additional context defaults to a 2,500-token limit before spilling. SessionStart turns plain stdout on exit 0 into model context; sources are startup, resume, clear, compact and fork.
- AGENTS.md: from the project root (default marker `.git`) down to the working directory, one file per directory, in the order AGENTS.override.md, AGENTS.md, then fallback names. The shared budget `project_doc_max_bytes` defaults to 32 KiB, excess is truncated with a warning, and nothing loads for an untrusted project.
- Providers: the only `wire_api` is `responses`; `chat` errors out. Built-ins are openai, amazon-bedrock, amazon-bedrock-runtime, gcp, ollama and lmstudio. A Codex run is therefore a second, non-Claude harness for the plan.
- `codex exec --json` emits JSONL, and `turn.completed` carries usage: input_tokens, cached_input_tokens, cache_write_input_tokens, output_tokens, reasoning_output_tokens. This supports finished-task cost accounting.

**Recommendations**
- Offer the lookup as a local stdio MCP server in `[mcp_servers.<name>]`, and keep a plain CLI form of the same lookup that works through `exec_command`. The CLI form does not depend on tool search.
- Keep the tool set small, with `enabled_tools`, short schemas and short server `instructions` that say when to use the lookup instead of printing whole files.
- Test two exposure arms: default deferred, and direct-only for the server's namespace. Count actual calls in each, and count the added fixed-start tokens. The likely namespace string is `mcp__<server>`, to be confirmed on the installed version [uncertain].
- Annotate every lookup tool `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false`, and consider `default_tools_approval_mode = 'approve'` for unattended runs.
- State the lookup rule in a few lines of AGENTS.md and label it advisory. Mark its effect on behaviour as unproven for Codex.
- If reading is to be redirected, treat a `^Bash$` PreToolUse hook as a separate, optional arm. Deny whole-file prints with a reason naming the lookup, or rewrite with `updatedInput`. Do not describe it as enforcement, since shell has many ways to read a file.
- Mark MCP registration and AGENTS.md loading as verified from official source. Mark these as unproven until a live run shows them: the model calling the tool, hooks firing inside code mode, and direct-only exposure.
- For experiments, pin the CLI version and model, and use `--json`, `--ephemeral` and `--ignore-user-config` with the config under test supplied explicitly. Confirm in logs that the MCP server, AGENTS.md and hooks actually loaded.
- Hooks in an unattended benchmark must be trusted beforehand, or run with `--dangerously-bypass-hook-trust` only in an isolated environment with vetted hook sources.
- Price Codex runs from the model provider's own rates. Do not reuse the $8, $0.20 and $20 figures from the Claude evidence, and do not carry its cost shares over to Codex.
- Do not rely on Chat Completions providers, `model_instructions_file` (the source strongly discourages it), or `codex exec` silently having used the MCP tool.

**current version:** 0.180.0 (npm latest, published 2026-12-23)

**api surface**
- config.toml: `[mcp_servers.<name>]` with command, args, env, env_vars, cwd (stdio) or url, bearer_token_env_var (HTTP)
- Per server: enabled, required, enabled_tools, disabled_tools, startup_timeout_sec, tool_timeout_sec, default_tools_approval_mode (auto, prompt, writes, approve), tools.<tool>, omit_tools_from, tool_input_schema_max_bytes (default 5,000 bytes)
- `codex mcp add <NAME> -- <COMMAND>...`, `codex mcp list [--json]`, `codex mcp get <NAME>`, `codex mcp remove <NAME>`
- MCP `initialize.instructions` (becomes the namespace description) and tool annotations readOnlyHint, destructiveHint, openWorldHint
- Code-mode config: `direct_only_tool_namespaces`, `excluded_tool_namespaces`; the exact TOML table is taken to be `[features.code_mode]` [uncertain]
- AGENTS.md and AGENTS.override.md; `project_doc_max_bytes`, `project_doc_fallback_filenames`; `developer_instructions`; `tool_output_token_limit`
- Hooks in hooks.json or inline `[hooks]`: e.g. `[[hooks.PreToolUse]]` with matcher `^Bash$` or `mcp__<server>__.*`, handler type `command` with command, timeout, onFailure, additionalContextLimit; matcher regex forms are from a search excerpt [uncertain]
- PreToolUse output: `hookSpecificOutput` with hookEventName, permissionDecision (deny, or allow with updatedInput), permissionDecisionReason, additionalContext
- `codex exec` with --json, --ephemeral, --ignore-user-config, --ignore-rules, --strict-config, --skip-git-repo-check, -o, -m, -s, -C, -p, --dangerously-bypass-hook-trust

**pitfalls**
- Deferred MCP tools may never be called. Unopened GitHub issues found by search report missing tool search on some models, `codex exec` finishing empty, and MCP tools ignored unless named (openai/codex #32101, #33608, #24536, #29146) [uncertain].
- Current catalogue models use code mode, so a lookup result reaches the model only through what its JavaScript prints, and exec results default to a 10000-token budget.
- Untrusted or modified hooks are listed but not run. A changed hook definition needs re-trust, so a benchmark arm can silently run without its hook.
- Hooks fail open by default (`onFailure` is `continue`), and output with unsupported fields marks the hook run invalid.
- PreToolUse for the shell sees only the command string. Coverage of `write_stdin` input was not verified, and search excerpts say the hosted docs call tool hooks a guardrail and not a full boundary [uncertain].
- Reports conflict on whether `updatedInput` works and whether hooks fire for unified exec or code mode on some versions and Windows. Current source accepts `updatedInput`; test on the pinned version [uncertain].
- Unannotated MCP tools default to destructive and open-world, so unattended `codex exec` runs with approval policy `never` can deny them.
- Untrusted projects load no AGENTS.md. Project-level `.codex/config.toml` is also reported to require trust [uncertain]. `codex exec --trust` persists trust even with `--ephemeral`.
- AGENTS.md is advisory, and unopened issues report it being ignored or followed only briefly (openai/codex #6259, #54662) [uncertain].
- `wire_api = 'chat'` is removed, so custom or non-OpenAI providers must implement the Responses API. The removal date was not checked.
- `tool_search` as a feature flag is now a no-op, so older configs that disable it no longer prevent deferral.
- The source read is from main, which may differ from the 0.180.0 release. No breaking-change history from release notes was reviewed, because the GitHub releases page returned 403.
- developers.openai.com and learn.chatgpt.com were refused by the proxy, so none of the hosted documentation pages was opened.

*As of: 2026-12-24. npm 0.180.0 was published 2026-12-23. Source files were read from the openai/codex main branch on 2026-12-24.*

**Sources**
- [openai/codex README.md (install, license)](https://raw.githubusercontent.com/openai/codex/main/README.md) (official-docs) -- "npm install -g @openai/codex"
- [openai/codex docs/config.md (links to config guides, managed hooks)](https://raw.githubusercontent.com/openai/codex/main/docs/config.md) (official-docs) -- "allow_managed_hooks_only = true"
- [npm registry: @openai/codex latest](https://registry.npmjs.org/@openai/codex/latest) (other) -- "version 0.180.0, license Apache-2.0"
- [npm registry search: publish date](https://registry.npmjs.org/-/v1/search?text=%40openai%2Fcodex&size=3) (other) -- "0.180.0, December 23, 2026"
- [features/src/lib.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/features/src/lib.rs) (repo) -- "retained as a no-op now that tool_search is always enabled"
- [features/src/feature_configs.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/features/src/feature_configs.rs) (repo) -- "Exact tool namespaces to expose only as direct model tools."
- [core/src/tools/spec_plan.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/tools/spec_plan.rs) (repo) -- "model.supports_search_tool"
- [core/src/mcp_tool_exposure.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/mcp_tool_exposure.rs) (repo) -- "ToolExposure::Deferred"
- [models-manager/models.json](https://raw.githubusercontent.com/openai/codex/main/codex-rs/models-manager/models.json) (repo) -- "code_mode_only"
- [code-mode-protocol/src/description.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/code-mode-protocol/src/description.rs) (repo) -- "Some deferred nested tools may be omitted from this description."
- [codex-mcp/src/rmcp_client.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/codex-mcp/src/rmcp_client.rs) (repo) -- "DEFAULT_STARTUP_TIMEOUT"
- [codex-mcp/src/tools.rs (tool naming)](https://raw.githubusercontent.com/openai/codex/main/codex-rs/codex-mcp/src/tools.rs) (repo) -- "unique and <= 128 bytes"
- [config/src/mcp_types.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/config/src/mcp_types.rs) (repo) -- "enabled_tools, disabled_tools, default_tools_approval_mode, startup_timeout_sec, tool_timeout_sec"
- [core/src/mcp_tool_call.rs (approval)](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/mcp_tool_call.rs) (repo) -- "MCP tool call requires approval, but approval policy is never."
- [cli/src/mcp_cmd.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/cli/src/mcp_cmd.rs) (repo) -- "codex mcp add [OPTIONS] <NAME> (--url <URL> | -- <COMMAND>...)"
- [protocol/src/hooks.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/protocol/src/hooks.rs) (repo) -- "PreToolUse, PermissionRequest, PostToolUse, SessionStart, UserPromptSubmit"
- [hooks/src/engine/output_parser.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/hooks/src/engine/output_parser.rs) (repo) -- "PreToolUse hook returned updatedInput without permissionDecision:allow"
- [hooks/src/engine/discovery.rs (hook trust)](https://raw.githubusercontent.com/openai/codex/main/codex-rs/hooks/src/engine/discovery.rs) (repo) -- "bypass_hook_trust"
- [hooks/src/events/session_start.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/hooks/src/events/session_start.rs) (repo) -- "hook returned invalid session start JSON output"
- [core/src/tools/hook_names.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/tools/hook_names.rs) (repo) -- "the hook identity historically used for shell-like tools"
- [unified_exec/exec_command.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs) (repo) -- "pre_tool_use_payload, with_updated_hook_input"
- [core/src/tools/registry.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/tools/registry.rs) (repo) -- "apply_pre_tool_use"
- [core/src/tools/handlers/mcp.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/tools/handlers/mcp.rs) (repo) -- "mcp__memory__create_entities"
- [core/src/agents_md.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/agents_md.rs) (repo) -- "We do **not** walk past the project root."
- [config/src/config_toml.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/config/src/config_toml.rs) (repo) -- "Maximum total bytes of project instruction content across all selected environments."
- [model-provider-info/src/lib.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/model-provider-info/src/lib.rs) (repo) -- "`wire_api = "chat"` is no longer supported."
- [exec/src/cli.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/exec/src/cli.rs) (repo) -- "--ignore-user-config"
- [utils/cli/src/shared_options.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/utils/cli/src/shared_options.rs) (repo) -- "--dangerously-bypass-hook-trust"
- [exec/src/exec_events.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/exec/src/exec_events.rs) (repo) -- "cached_input_tokens, cache_write_input_tokens"


### Official documentation: Google Gemini API context caching
*Find the OFFICIAL documentation for "Google Gemini API context caching": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

Gemini has two kinds of context caching: implicit (automatic prefix caching) and explicit (`cachedContents`, via `client.caches` in `google-genai`, v1beta only); Gemini 4 models and Helium support only implicit. A code-retrieval tool has nothing to enable or call, so the spec needs caching for two things: pricing a Gemini or non-Claude harness correctly, and keeping the tool's declaration and output from breaking the cached prefix. The `ai.google.dev` documentation pages could not be opened (proxy refused), so official facts here come from Google's GitHub SDK repositories, cookbook and API definitions, and Gemini 4 prices come from third-party price tables.

**Key findings**
- SDK: Python `google-genai` 3.12.0, released 2026-12-18 (repo CHANGELOG; PyPI reports the same version). Install with `pip install google-genai`. JavaScript package is `@google/genai` and needs Node.js 22 or later; its latest version number was not checked.
- Explicit caching is created with `client.caches.create(model, config=CreateCachedContentConfig(contents, system_instruction, display_name, ttl))`, then referenced through `GenerateContentConfig(cached_content=name)`. A cache works only with the model it was created for.
- REST surface (v1beta): POST and GET `/v1beta/cachedContents`; GET, PATCH and DELETE `/v1beta/cachedContents/{id}`. In the proto, `model`, `contents`, `system_instruction`, `tools`, `tool_config` and `display_name` are immutable; `display_name` is at most 128 characters.
- Default explicit TTL is one hour; `caches.update` can change the expiry.
- The official cookbook says explicit caching works on Gemini 3 models and `gemini-2.5-flash-lite`. It says Helium and the Gemini 4 models (hydrogen, neon, carbon, argon) use implicit caching only and cannot create explicit caches.
- The cookbook gives a 4,096-token minimum repeated prefix and a 95% discount for implicit caching on Helium and Gemini 4. It gives no minimum for explicit caches. The older Google Cloud notebook says 2,048 tokens, for Gemini 2.5 models.
- Usage fields: generateContent returns `usage_metadata.prompt_token_count`, `cached_content_token_count`, `candidates_token_count`, `thoughts_token_count`, `total_token_count` and `cache_tokens_details`. The SDK READMEs point to `usage.total_cached_tokens` for the Interactions API. Implicit caching is best effort, and a first call can report 0.
- The Interactions API is what the SDK README recommends for new code. SDK 2.11.0 (2026-07-09) removed `cached_content` from Interactions, so explicit caches are a generateContent feature.
- SDK 3.9.0 (2026-12-09) added `cache_control` on `GenerateContentConfig` and request-level `cache_control` with mode off.
- Gemini 4 Carbon standard price per million tokens, from third-party tables (models.dev, llm-prices): input $4, cache read $0.20, output $20; cache write $5 from 2027-01-12 [uncertain].
- Other Gemini 4 standard prices, input / cache read / output: Neon $3 / $0.15 / $15; Hydrogen $1.50 / $0.075 / $7.50. From 2027-01-12, non-batch cache writes cost 1.25x base input with a default minimum 5-minute TTL; this is Google's changelog of 2026-12-11 as relayed by models.dev [uncertain].
- Gemini 3.8 Flash (third-party table): from 2027-01-01, input $1.50, cache read $0.15, output $7.50, explicit cache storage $1.00 per million tokens per hour. All of these are half price through 2026-12-31 [uncertain].
- Gemini CLI, a non-Claude harness, documents token caching for Gemini API key and Vertex AI users. It says OAuth users (personal or Enterprise Google accounts) get no cached content creation. Cached tokens show in `/stats`. The page read carries no date.

**Recommendations**
- Do not build explicit-cache management into the retrieval tool. It should stay deterministic code with no Gemini dependency, and leave caching to the harness.
- Keep the tool's name, description and schema byte-identical for the whole session, and register it before the first turn. A models.dev maintainer's live test on the Interactions API reports 0 cached tokens after rewriting `tools` or `system_instruction` [uncertain].
- Make tool output deterministic (stable ordering, no timestamps or random IDs) and append results to history rather than rewriting earlier turns, so that the shared prefix stays identical.
- Do not carry the evidence's cost shares or $8 cache write price over to Gemini. Recompute the arithmetic with that model's own rates, and label any Gemini saving a model or guess: the eight measured sessions used one model and one harness.
- In any cost measurement, record model ID, API (generateContent or Interactions), date, prompt tokens, cached tokens, output tokens and thought tokens. Prices change on 2027-01-01 (3.x Flash) and 2027-01-12 (Gemini 4 writes), so state which price date the one-number objective uses and run both arms under it.
- Run baseline and tool arms with the same caching setting, and report the cache hit share for each. Implicit hits are best effort, which adds noise to single runs.
- If Gemini CLI is named as the second harness, authenticate with an API key or Vertex AI for cost measurement. Mark its tool offering and read redirection as unproven unless another research item verifies them from its documentation; this item covers only its caching.
- Check the live `ai.google.dev` caching, pricing and changelog pages before freezing any Gemini figure, since they were not read here.

**current version:** google-genai (Python) 3.12.0, 2026-12-18. Explicit caching is on Gemini API v1beta; the SDK has defaulted to v1 since 3.0.0.

**api surface**
- The retrieval tool itself calls no Gemini API; the items below apply to measurement or to a Gemini-based harness.
- Install: pip install google-genai (the legacy google-generativeai package is deprecated)
- Client for explicit caches: genai.Client(http_options={'api_version': 'v1beta'}), or set GOOGLE_GENAI_API_VERSION=beta
- client.caches.create / get / update / delete
- types.CreateCachedContentConfig(contents, system_instruction, display_name, ttl='3600s')
- types.GenerateContentConfig(cached_content=<cache name>) on client.models.generate_content
- REST: /v1beta/cachedContents (POST, GET) and /v1beta/cachedContents/{id} (GET, PATCH, DELETE)
- usage_metadata.cached_content_token_count, prompt_token_count, candidates_token_count, thoughts_token_count (generateContent)
- usage.total_cached_tokens (Interactions API, implicit caching only)
- cache_control with mode off, per request (SDK 3.9.0 or later); exact type name and syntax not confirmed [uncertain]
- Gemini CLI: /stats shows cached tokens

**pitfalls**
- SDK 3.0.0 (2026-11-06) is a breaking release: the Developer API default moved from v1beta to v1, `caches` is not available on v1, and the default HTTP client became httpx2. Code that creates caches without setting v1beta will not work.
- SDK 2.0.0 (2026-05-07) broke the Interactions API schema, and 2.11.0 removed `cached_content` from Interactions.
- Explicit caching is not available on Gemini 4 or Helium, so a design that relies on it does not work on the newest models.
- From 2027-01-12, Gemini 4 non-batch cache writes are billed at 1.25x input. Turning writes off with cache_control also needs care, since it is input-only and reportedly must be sent on every turn [uncertain].
- Gemini 3.6, 3.7 and 3.8 Flash prices double on 2027-01-01 when the introductory rate ends (third-party tables) [uncertain].
- Implicit caching gives no guaranteed saving; a prefix below the minimum or a changed early byte gets no hit.
- Gemini 4 reportedly bills at least the last 2,050 tokens of each request at the full input rate, so small appended turns are not discounted. This was seen only in a search summary [uncertain].
- Sources disagree on minimum prefix size across models and platforms (2,048 for 2.5 in the Cloud notebook, 4,096 for Gemini 4 and Helium in the cookbook) [uncertain].
- The cookbook summary says cached tokens are counted in prompt_token_count but left out of total_token_count; verify on a real response before computing cost, and do not add or subtract cached tokens twice [uncertain].
- The Google Cloud notebook says implicit savings apply only to 2.5 models, which conflicts with the newer cookbook; treat the notebook as out of date on this point.
- The Gemini CLI doc says OAuth sign-in gets no cached content creation, which could skew a cost comparison run that way.

*As of: 2026-12-24 (google-genai 3.12.0, released 2026-12-18)*

**Sources**
- [googleapis/python-genai README](https://raw.githubusercontent.com/googleapis/python-genai/main/README.md) (official-docs) -- "`client.caches` manages explicit cached content. Unlike the implicit caching in the Interactions quickstart, you create the cache and reference it by name."
- [google-gemini/cookbook: Caching quickstart notebook](https://raw.githubusercontent.com/google-gemini/cookbook/main/quickstarts/Caching.ipynb) (official-docs) -- "caches are model specific."
- [googleapis/python-genai CHANGELOG](https://raw.githubusercontent.com/googleapis/python-genai/main/CHANGELOG.md) (repo) -- "The Live API and context caching (`caches`) are not available on `v1`."
- [PyPI metadata for google-genai](https://pypi.org/pypi/google-genai/json) (other) -- "info.version: 3.12.0"
- [googleapis/js-genai README](https://raw.githubusercontent.com/googleapis/js-genai/main/README.md) (official-docs) -- "Implicit caching is best effort, so the first call (and sometimes later ones) reports 0."
- [Gemini API v1beta cache_service.proto](https://raw.githubusercontent.com/googleapis/googleapis/master/google/ai/generativelanguage/v1beta/cache_service.proto) (repo) -- "CreateCachedContent: POST /v1beta/cachedContents"
- [Gemini API v1beta cached_content.proto](https://raw.githubusercontent.com/googleapis/googleapis/master/google/ai/generativelanguage/v1beta/cached_content.proto) (repo) -- "Resource name in the form cachedContents/{id}"
- [Gemini API v1beta generative_service.proto](https://raw.githubusercontent.com/googleapis/googleapis/master/google/ai/generativelanguage/v1beta/generative_service.proto) (repo) -- "cachedContents/{cachedContent}"
- [google-gemini/gemini-skills: gemini-api-dev SKILL.md](https://raw.githubusercontent.com/google-gemini/gemini-skills/main/skills/gemini-api-dev/SKILL.md) (repo) -- "gemini-2.5-*, gemini-2.0-*, and gemini-1.5-* are legacy and deprecated"
- [GoogleCloudPlatform/generative-ai: intro_context_caching notebook](https://raw.githubusercontent.com/GoogleCloudPlatform/generative-ai/main/gemini/context-caching/intro_context_caching.ipynb) (official-docs) -- "Caches are model specific."
- [Gemini CLI: token caching](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/token-caching.md) (official-docs) -- "OAuth users cannot use it because the Code Assist API does not currently support cached content creation (paraphrase)."
- [models.dev: gemini-4-carbon.toml](https://raw.githubusercontent.com/anomalyco/models.dev/dev/providers/google/models/gemini-4-carbon.toml) (repo) -- "Input 4, cache read 0.2, output 20; cache write 5 from 2027-01-12 (summary of file values)."
- [models.dev: gemini-4-neon.toml](https://raw.githubusercontent.com/anomalyco/models.dev/dev/providers/google/models/gemini-4-neon.toml) (repo) -- "cache writes on all Gemini 4 models cost 1.25x your service tier's base input rate"
- [models.dev: gemini-4-hydrogen.toml](https://raw.githubusercontent.com/anomalyco/models.dev/dev/providers/google/models/gemini-4-hydrogen.toml) (repo) -- "Input $1.50, cache read $0.075, cache write from 2027-01-12 $1.875 (summary of file values)."
- [models.dev: gemini-3.8-flash.toml](https://raw.githubusercontent.com/anomalyco/models.dev/dev/providers/google/models/gemini-3.8-flash.toml) (repo) -- "Cache storage $1.00 per 1M tokens per hour; promotion halves it through 2026-12-31 (summary of file values)."
- [simonw/llm-prices: google.json](https://raw.githubusercontent.com/simonw/llm-prices/main/data/google.json) (repo) -- "gemini-4-carbon from 2026-12-01: input 4, output 20, input_cached 0.20"


### Official documentation: Amazon Bedrock prompt caching
*Find the OFFICIAL documentation for "Amazon Bedrock prompt caching": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

AWS's own Bedrock user guide and pricing page could not be opened (the proxy refused the connection), so this rests on Anthropic's official Bedrock documentation and AWS's public GitHub sources. Bedrock prompt caching is a per-request feature with nothing to install: mark a stable prefix with `cache_control` (InvokeModel or Messages) or `cachePoint` (Converse), with a 5-minute default lifetime and a 1-hour option on some models. For this build, the lookup tool's definition must be byte-identical from the first request, because a tool change invalidates the whole cache. The evidence's $8 / $0.20 / $20 prices match Anthropic's first-party Opus 5.5/5.6 one-hour list prices, but Bedrock prices are unverified and Claude Code on a cloud provider defaults to 5-minute writes.

**Key findings**
- Access gap: docs.aws.amazon.com, aws.amazon.com/bedrock/pricing and two AWS announcement or blog pages were not retrieved. Anything known only from search summaries of them is marked [uncertain].
- Endpoints (Anthropic docs, read 2026-12-24): `bedrock-runtime` serves InvokeModel and Converse. `bedrock-mantle` serves the Messages API at `https://bedrock-mantle.{region}.api.aws/anthropic/v1/messages`. Claude Fable 5.2 and Mythos 5.2 are on `bedrock-runtime` only.
- Automatic (top-level `cache_control`) caching is not available on `bedrock-runtime` and returns a 400 error. Use explicit block-level breakpoints there.
- Limit of 4 explicit breakpoints per request for Claude; exceeding it returns 400. Each breakpoint looks back at most 20 positions, counting itself.
- Cache hierarchy is tools, then system, then messages. Changing tool definitions invalidates all three. `tool_choice` changes and adding or removing images invalidate the messages cache.
- The AWS SDK for Go v2 (main branch) defines `CachePointBlock{Type (required), Ttl (optional)}`, a `ToolMemberCachePoint` for tool configuration, `TokenUsage` with `CacheReadInputTokens`, `CacheWriteInputTokens` and `CacheDetails`, and `CacheDetail{InputTokens, Ttl}`.
- Minimum cacheable prefix in Anthropic's table: 512 tokens (Fable and Mythos 5.x, Opus 5.x, Sonnet 5.5/5.6, Haiku 5.5); 1,024 (Opus 4.8 and 4.1, Sonnet 5 and 4.6); 2,048 (Opus 4.7, Mythos Preview); 4,096 (Opus 4.6 and 4.5, Haiku 4.5). Shorter prompts are processed uncached with no error. Anthropic says `bedrock-mantle` minimums follow AWS's documentation instead.
- Sources conflict: AWS's agent-toolkit reference lists 2,048 for Sonnet 4.6, against 1,024 in Anthropic's table. It also gives a narrower 1-hour TTL list (Sonnet 4.6, Opus 4.6, Sonnet 4.5, Opus 4.5, Haiku 4.5) and no 5.x rows, so it looks behind the current lineup.
- TTL: 5 minutes by default, refreshed on each use; 1 hour optional. The lifetime counts from the start of the request, so long generations use part of it. When TTLs are mixed, the longer one must come first (AWS agent-toolkit reference).
- Anthropic first-party list prices per million tokens for Opus 5.6 and 5.5: input $4, 5-minute write $5, 1-hour write $8, read $0.20, output $20. Sonnet 5.6 and 5.5: $2, $2.50, $4, $0.10, $10. These are not verified Bedrock prices.
- On Bedrock, regional (cross-region geography) endpoints carry a 10 percent premium over global endpoints for Claude 4.5 and later outside GovCloud.
- Claude Code on Bedrock or an API key defaults to the 5-minute TTL. `ENABLE_PROMPT_CACHING_1H=1` requests 1 hour. `promptCacheTtl` (v2.1.242+) sets the main conversation, and subagents stay at 5 minutes unless set separately.
- Claude Code: when MCP tools load upfront, connecting a server or removing it on purpose invalidates the cache. When tool search defers them, the tool list stays fixed from the first request and definitions load on demand. Editing a repository file does not invalidate the cache.
- Usage accounting (Anthropic format): total input = `cache_read_input_tokens` + `cache_creation_input_tokens` + `input_tokens`, where `input_tokens` counts only what follows the last breakpoint.
- [uncertain] 1-hour TTL on Bedrock was announced on 2026-01-26 for Claude Sonnet 4.5, Haiku 4.5 and Opus 4.5.
- [uncertain] Non-Claude models: AWS's guide shows OpenAI models with a 1,024-token minimum and no `cachePoint` support under Converse; AWS material cites a 90% cached-input discount and a 30-minute minimum TTL for GPT-5.6; Codex can use Bedrock as its model backend from CLI 0.128.0.

**Recommendations**
- State the TTL in the cost arithmetic. EVIDENCE.md prices writes at the 1-hour $8 rate; a Bedrock run of Claude Code at defaults would use 5-minute writes ($5 at Anthropic's Opus list price). Either set `ENABLE_PROMPT_CACHING_1H=1` in both arms or recompute the shares.
- Carry the evidence limit: the shares come from eight single-run sessions, one Python repository, one model and one harness. Nothing here shows they hold on Bedrock or for a non-Claude model.
- Keep the lookup tool's name, description and schema static and present from the first request. Do not put index state, timestamps, commit hashes or file counts in the definition or system prompt. Put freshness information in tool results.
- Keep output deterministic (stable ordering and formatting) so identical lookups produce identical text and no needless cache differences.
- Price each retrieved token as one cache write plus one cache read for every later request that carries it. Fewer requests and smaller results both matter.
- Count the tool's own definition as added fixed-start cost, and measure it. Check whether the harness defers MCP tool definitions, since a deferred description may not be visible enough to get the tool called.
- In the experiment, log cache write, cache read, uncached input and output tokens per request, with model, endpoint, region and TTL. Compute cost from those counts with a fixed price table, and use the same settings in both arms.
- Do not make any guarantee of the lookup depend on Bedrock or on `cachePoint`. Caching is a property of the harness and provider, and the retrieval path should work without it.
- Before relying on any Bedrock-specific price, minimum or TTL row, have someone with access open the AWS prompt caching guide and pricing page.

**current version:** No library-style version: Bedrock prompt caching is a managed service feature. Read on 2026-12-24: Messages API header `anthropic-version: 2026-10-21` in the bedrock-mantle example; InvokeModel body `anthropic_version: bedrock-2023-05-31` in the bedrock-runtime example. [uncertain] AWS publishes no separate feature version.

**api surface**
- InvokeModel / InvokeModelWithResponseStream (`bedrock-runtime`): `"cache_control": {"type": "ephemeral"}` on tool, system or message blocks; [uncertain] optional `"ttl": "5m" | "1h"`
- Converse / ConverseStream: `{"cachePoint": {"type": "default" [uncertain], "ttl": "5m" | "1h"}}` placed after the content to cache, in system, messages or tool configuration
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- IAM for Claude Code on the Invoke API: `bedrock:InvokeModel`, `bedrock:InvokeModelWithResponseStream`, `bedrock:ListInferenceProfiles`, `bedrock:GetInferenceProfile`
- Converse usage fields: `cacheReadInputTokens`, `cacheWriteInputTokens`, `cacheDetails[].{inputTokens, ttl}`
- InvokeModel usage fields: `cache_read_input_tokens`, `cache_creation_input_tokens`, `input_tokens`
- Claude Code settings: `ENABLE_PROMPT_CACHING_1H`, `FORCE_PROMPT_CACHING_5M`, `CLAUDE_CODE_PROMPT_CACHE_TTL` / `promptCacheTtl`, `DISABLE_PROMPT_CACHING`, `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_MANTLE`, `AWS_REGION`
- Model ID prefixes: `anthropic.` on Mantle; `global.`, `us.`, `eu.`, `apac.`, `jp.`, `au.` inference profiles on `bedrock-runtime`

**pitfalls**
- A prefix below the model's minimum is silently uncached. Zero in both cache write and cache read fields is the sign.
- Any byte difference in the prefix (timestamps, whitespace, reordered JSON keys, session tokens) causes a miss.
- Top-level automatic `cache_control` returns 400 on `bedrock-runtime`.
- With more than 20 blocks since the last cache write, one breakpoint falls outside the lookback window; long agent turns may need an extra breakpoint.
- Changing model, and on most models changing effort level, rebuilds the cache. Compaction rebuilds the conversation layer. These can distort single-run cost comparisons.
- A gateway that strips `cache_control` while returning success bills the whole history as uncached input every turn.
- The current Anthropic SDK sends API version `2026-10-21` by default. Models numbered 4.6 or lower on Bedrock can return 400, so pin the SDK for them. With boto3 InvokeModel you set `anthropic_version` (`bedrock-2023-05-31`) yourself.
- AWS's agent-toolkit table warns that it goes stale, and it disagrees with Anthropic's table on Sonnet 4.6.
- Claude Code docs say Opus 5.6 on Bedrock runs only with data retention enabled unless the account is confirmed for zero data retention. This matters if the experiment reads private code.
- Prompt caching may not be available in every Bedrock region.

*As of: 2026-12-24 (pages read on this date; AWS GitHub files are from the main branch; the AWS user guide was not read)*

**Sources**
- [Prompt caching (Claude Platform Docs)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Automatic caching is not available on Amazon Bedrock (`bedrock-runtime`). A top-level `cache_control` returns a 400 error."
- [Claude on Amazon Bedrock (bedrock-runtime)](https://platform.claude.com/docs/en/build-with-claude/claude-on-amazon-bedrock-legacy) (official-docs) -- "Carry a 10 percent pricing premium over global endpoints on Claude 4.5 and later models outside AWS GovCloud"
- [Claude in Amazon Bedrock (bedrock-mantle)](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock) (official-docs) -- "Amazon Bedrock serves Claude Fable 5.2 and Claude Mythos 5.2 on that endpoint only."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Amazon Bedrock: prompt caching support, minimum cacheable prefix length, and one-hour TTL availability all vary by model."
- [Claude Code on Amazon Bedrock](https://code.claude.com/docs/en/amazon-bedrock) (official-docs) -- "Optional: Request 1-hour prompt cache TTL instead of the 5-minute default"
- [AWS agent-toolkit-for-aws: Bedrock prompt caching reference](https://raw.githubusercontent.com/aws/agent-toolkit-for-aws/main/skills/core-skills/amazon-bedrock/references/prompt-caching.md) (repo) -- "Paraphrase from the fetch tool: mixed TTLs require the longer one first; content below the model's minimum is silently ignored; the minimum table can go stale."
- [aws-sdk-go-v2: bedrockruntime types.go](https://raw.githubusercontent.com/aws/aws-sdk-go-v2/main/service/bedrockruntime/types/types.go) (repo) -- "Optional TTL duration for cache entries. When specified, enables extended TTL caching with the specified duration."


### Official documentation: OpenCode
*Find the OFFICIAL documentation for "OpenCode": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

OpenCode's current release is 2.6.7 (2026-12-22, MIT, npm `@opencode/cli`); its V2 line replaced the V1 plugin API, so V1 plugin examples do not load. A deterministic lookup can be offered as a plugin tool (`ctx.tool.transform`) or an MCP server, in both cases with `codemode: false` so it appears on the model's direct tool list. Because the measured agents read through the shell, changing or denying `read` alone would not redirect them; the levers are instructions, the `shell` permission rules and the tool hooks, and none is shown to make an agent prefer the new tool. opencode.ai was refused by the proxy, so the documentation was read from its source files in the official repository (dev branch).

**Key findings**
- Version: `@opencode/cli` and `@opencode/plugin` are 2.6.7 on npm, both MIT. The changelog dates v2.6.7 to 2026-12-22.
- The V1 packages are still published: `opencode-ai` and `@opencode-ai/plugin` are at 1.19.6. Installing `opencode-ai@latest` gives V1.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Built-in file and command tools are `read`, `glob`, `grep`, `edit`, `write`, `patch` and `shell`. `read` is capped at 2,000 lines and 50 KiB per page, with lines shortened after 2,000 characters. `grep` returns 100 lines and `glob` 100 files by default. Large `shell` output is truncated and the full text saved to a file.
- Plugin tools are registered with `ctx.tool.transform(editor => editor.add({name, description, input, options, execute}))`. `input` is JSON Schema or a schema value, and `execute` returns `{content}`.
- Source code: `defaultCodeMode` is `tool.options?.codemode !== false`, so a registered tool goes behind Code Mode (the `execute` tool) unless `codemode: false` is set and Code Mode is otherwise available. MCP servers also default to `codemode: true`.
- The docs say a later registration overrides the same effective tool name, but do not say how this applies to built-ins. Source code stores tools with a plain map set and no duplicate check. A third-party plugin reports replacing built-in `read`, `grep` and `glob` this way on 2.4.1. This was not tested on 2.6.7.
- V1 documentation (tag v1.18.34) states that a custom tool with a built-in's name replaces it. Its custom tools live in `.opencode/tools/` and use the Zod-based `tool()` helper.
- Permissions are one ordered list of `{action, resource, effect}` rules, and the last match wins. The base policy allows everything except asking before reads of `.env` and `.env.*`. Source code leaves a denied tool out of the tool list; the exact condition for a partial (resource-scoped) deny was not read [uncertain].
- Shell rules apply to the command string from a scanner, to every extracted subcommand and `cd` target. `read` rules govern the `read` action, not `shell`, and the docs warn that shell runs with the host user's authority.
- Hooks: `execute.before` can inspect or replace tool input, `execute.after` can change the result of a completed call, and `ctx.session.hook("context")` can add system text or delete tools from the outgoing request. Source code fires `execute.before` for direct calls and nested Code Mode calls, except for some re-runs after a suspend.
- The built-in shell tool description already says "Prefer dedicated tools over shell commands when possible."
- Instructions: `AGENTS.md` files are loaded, `CLAUDE.md` is the fallback in any directory without an `AGENTS.md`, and the `instructions` config key adds more files. Nested files load when the agent reads a file or lists a directory in their area.
- Models: documented providers include OpenAI, Google Gemini, Bedrock, Vertex, Azure, GitHub Copilot, OpenRouter, Ollama, LM Studio and vLLM, selected as `provider/model`. OpenCode can therefore serve as the non-Claude harness.

**Recommendations**
- Target OpenCode V2 and pin `@opencode/cli@2.6.7` for experiments. Set `update` to `"disable"` in the global config and record the version with every run.
- Offer the lookup as a tool with `codemode: false`. Use an MCP server under `mcp.servers` if one implementation should serve several harnesses, or a server plugin in `.opencode/plugins/` if hooks are needed. Both may be needed: MCP to offer the tool, a small plugin to redirect and log.
- Start with the built-in reading tools unchanged, under a distinct tool name, with a short rule in `AGENTS.md` or added through the `context` hook. Mark in the spec that the mechanism is documented but adoption is unproven.
- Address shell reading directly. Test an `execute.before` or `execute.after` hook on `shell` that handles whole-file printing commands, or narrow `shell` deny rules such as `cat *`. Treat both as unproven, and measure whether the agent switches to `head`, `sed` or a script instead.
- Do not rely on denying or replacing `read` to change behaviour or to protect secrets, since shell access bypasses `read` rules. The lookup tool must apply its own secret and gitignore exclusions.
- Do not replace `read`, `grep` or `glob` by name in the first experiment. If done later, match the built-in's input and output shape and test it on the pinned version.
- In every experiment run, confirm the tool was in the request's tool list (log `event.tools` in the `context` hook) and count calls with `execute.before`. Otherwise a run without the tool can be scored as the agent ignoring it.
- Do not set an agent `system` prompt to carry the guidance: a non-empty value replaces the provider's base prompt and would confound the cost comparison.

**current version:** 2.6.7 (`@opencode/cli` and `@opencode/plugin`, released 2026-12-22, MIT). The older V1 line (`opencode-ai`) is at 1.19.6.

**api surface**
- Install: `npm install -g @opencode/cli@2.6.7` (the `@2.6.7` pin is standard npm syntax added here; the docs show the unpinned command)
- Config files: `opencode.json(c)` or `.opencode/opencode.json(c)` in the project, `~/.config/opencode/opencode.json(c)` globally
- Plugin: `.opencode/plugins/<name>/index.ts` (loads automatically) or the `plugins` config array; `import { Plugin } from "@opencode/plugin"`; `export default Plugin.define({ id, setup(ctx) })`
- Tool registration: `ctx.tool.transform(editor => editor.add({ name, description, input, options: { codemode: false }, execute(input, context) }))`, returning `{ content }`; `context.signal` for cancellation in Promise executors; `ctx.tool.reload()`
- Hooks: `ctx.tool.hook("execute.before", cb)` with `event.tool` and `event.input`; `ctx.tool.hook("execute.after", cb)` with `event.status` and `event.result`
- Request shaping: `ctx.session.hook("context", cb)` with `event.system` (push text parts) and `event.tools` (delete keys)
- MCP: `mcp.servers.<name> = { "type": "local", "command": [...], "codemode": false }` or `type: "remote"` with `url`; tool name is `<server>_<tool>`
- Permissions: `permissions: [{ "action": "shell", "resource": "cat *", "effect": "deny" }]` (an illustrative rule built from the documented shape; its effect on agent behaviour is untested [uncertain])
- Instructions: `AGENTS.md`, `CLAUDE.md` fallback, and the `instructions` config key
- Model selection: `model: "provider/model"`, with an optional `#variant`

**pitfalls**
- V2 breaks V1 plugins. Package, config key (`plugin` to `plugins`), export shape and tool schema (Zod helper to JSON Schema) all changed, and renaming files is not enough.
- The repository README still shows V1 install commands (`opencode-ai`, `opencode.ai/install`). Use the V2 docs commands. The docs also say mise older than 2026.10.9 installs V1.
- Forgetting `codemode: false` hides a plugin or MCP tool behind `execute`, so the model does not see it as a direct tool.
- A model request waits at most 2 seconds for a starting MCP server's tools, then proceeds without them. A short one-shot run can start without the lookup tool.
- Permission action names changed in V2: `bash` to `shell`, `task` to `subagent`, `write`/`patch` to `edit`. V2 also allows `external_directory` by default.
- Once any `shell` deny rule applies, a command the scanner cannot analyse (malformed syntax, `eval`) fails with a scanner error. This could affect task success as well as cost.
- `.env` ask rules on `read` do not necessarily cover a shell command that prints the file.
- MCP config moved to `mcp.servers` and `enabled` became `disabled`. A project server entry replaces the whole same-named object.
- Releases are very frequent (v2.6.4 to v2.6.7 between 2026-12-18 and 12-22). v2.1.0 (10-20) and v2.2.0 (10-27) changed plugin or SDK contracts after 2.0, and v2.6.7 removed some opt-in experiments.
- The `context` hook covers the agent loop. `compaction` and `generate` requests need their own hooks if the same change should apply there.
- The release date of 2.0.0 was not found in the changelog pages read; early October 2026 or before is inferred from v2.0.26 being dated 2026-10-08 [uncertain].
- What the model sees when a hook throws or a permission denies a call is not specified in the pages read [uncertain]. Test it before relying on a denial message to redirect the agent.

*As of: 2026-12-24 (OpenCode 2.6.7, released 2026-12-22; docs and source read from the repository's dev branch; V1 custom-tools page read at tag v1.18.34)*

**Sources**
- [npm registry: @opencode/cli latest](https://registry.npmjs.org/@opencode%2Fcli/latest) (repo) -- "version 2.6.7, license MIT"
- [npm registry: @opencode/plugin latest](https://registry.npmjs.org/@opencode%2Fplugin/latest) (repo) -- "version 2.6.7, license MIT, directory packages/plugin"
- [npm registry: opencode-ai latest (V1 line)](https://registry.npmjs.org/opencode-ai/latest) (repo) -- "version 1.19.6, license MIT"
- [npm registry: @opencode-ai/plugin latest (V1 line)](https://registry.npmjs.org/@opencode-ai/plugin/latest) (repo) -- "version 1.19.6, license MIT"
- [OpenCode docs source: introduction and installation](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/index.mdx) (official-docs) -- "npm install -g @opencode/cli"
- [OpenCode docs source: tools](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/tools.mdx) (official-docs) -- "Text reads are capped at 2,000 lines and 50 KiB per page."
- [OpenCode docs source: server plugins](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/server.mdx) (official-docs) -- "const registration = await ctx.tool.transform((editor) => {"
- [OpenCode docs source: build a plugin](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/index.mdx) (official-docs) -- "runs in the OpenCode server with `@opencode/plugin`"
- [OpenCode docs source: migrate plugins from V1](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/migrate-v1.mdx) (official-docs) -- "ctx.tool.hook("execute.before", ...)"
- [OpenCode docs source: migrate from V1](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/migrate-v1.mdx) (official-docs) -- "V1 plugin implementations do not run in V2."
- [OpenCode docs source: permissions](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/permissions.mdx) (official-docs) -- "runs with the host user's filesystem, process, and network authority"
- [OpenCode docs source: MCP servers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/mcp-servers.mdx) (official-docs) -- "Set `codemode: false` to expose the tools directly"
- [OpenCode docs source: instructions](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/instructions.mdx) (official-docs) -- "In any directory without an `AGENTS.md`, OpenCode reads `CLAUDE.md` instead."
- [OpenCode docs source: agents](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/agents.mdx) (official-docs) -- "A non-empty `system` value replaces the provider's base prompt"
- [OpenCode docs source: config](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/config.mdx) (official-docs) -- "The `update` key is read only from the global config"
- [OpenCode docs source: providers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/providers.mdx) (official-docs) -- "openrouter/anthropic/claude-sonnet-5.5"
- [OpenCode V1 docs source: custom tools (tag v1.18.34)](https://raw.githubusercontent.com/anomalyco/opencode/v1.18.34/packages/web/src/content/docs/custom-tools.mdx) (official-docs) -- "placing them in the `.opencode/tools/` directory of your project"
- [OpenCode source: tool registry](https://raw.githubusercontent.com/anomalyco/opencode/dev/packages/core/src/tool.ts) (repo) -- "if (PermissionPolicy.isActionDenied(policy, tool.options?.permission ?? name)) continue"
- [OpenCode source: tool runtime](https://raw.githubusercontent.com/anomalyco/opencode/dev/packages/core/src/tool/runtime.ts) (repo) -- "tool.options?.codemode !== false"
- [OpenCode source: shell tool](https://raw.githubusercontent.com/anomalyco/opencode/dev/packages/core/src/tool/plugin/shell.ts) (repo) -- "Prefer dedicated tools over shell commands when possible."
- [OpenCode CHANGELOG](https://raw.githubusercontent.com/anomalyco/opencode/dev/CHANGELOG.md) (repo) -- "v2.6.7: 2026-12-22"
- [OpenCode README](https://raw.githubusercontent.com/anomalyco/opencode/dev/README.md) (repo) -- "npm i -g opencode-ai@latest"
- [opencode-readchuck (third-party V2 plugin)](https://raw.githubusercontent.com/thetechpanda/opencode-readchuck/main/README.md) (repo) -- "A later registration wins"


### Official documentation: Kiro CLI
*Find the OFFICIAL documentation for "Kiro CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

[uncertain] I could not open any Kiro page: the fetch tool was refused by the proxy (kiro.dev, AWS, Arm) or got HTTP 403 (GitHub), so everything below comes from web-search digests of official pages and must be rechecked before the spec calls any mechanism verified. [uncertain] The latest Kiro CLI release shown on official pages is 3.13.0 (18 December 2026), and it can take a deterministic lookup as a local MCP server, with PreToolUse hooks and permission rules to steer or block reading. [uncertain] For this build the main traps are that V3 loads MCP tools on demand, headless runs still default to the V2 engine, and usage appears to be reported in credits rather than tokens. [uncertain] No Kiro mechanism here is proven to make a model call the tool instead of printing files through the shell.

**Key findings**
- [uncertain] Version: official changelog, downloads and CLI pages list 3.13.0, dated 18 December 2026, as current. One third-party tracker (OpenNavo) reports 3.14.0 on 23 December 2026; no official 3.14 page was found.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- [uncertain] CLI 3.0.0 replaced the desktop app with a single `kiro-cli` binary; `kiro-cli update` upgrades and `kiro-cli --version` confirms. `kiro-cli doctor` was replaced by `kiro-cli diagnostic`.
- [uncertain] MCP config lives in `.kiro/settings/mcp.json` (workspace) and `~/.kiro/settings/mcp.json` (user). Workspace overrides user, and agent-level `mcpServers` override both. Agents include the files with `includeMcpJson: true`.
- [uncertain] Tool Search: V3 loads MCP tools on demand by default (CLI 2.31+). The model sees a compact list and calls `tool_load` and then `tool_call`. In V2 it is opt-in, triggered above 5% of the context window or 50,000 tokens.
- [uncertain] Built-in reading tools include `read_file`, `list_directory`, `file_search`, `grep_search` and `code`, all under the V3 `read` tag. The shell tool (`execute_bash`, aliases `execute_cmd` and `shell`) is under the `shell` tag.
- [uncertain] Hooks are standalone JSON files in `.kiro/hooks/` or `~/.kiro/hooks/` with `"version": "v1"` and a `hooks` array. Triggers are PascalCase (PreToolUse, PostToolUse, SessionStart, UserPromptSubmit). Matchers accept a tool ID, a category (read, write, shell, web, spec), `@mcp`, `@builtin`, `@server`, `@server/tool` or a regex.
- [uncertain] A command hook on PreToolUse that exits 2 blocks the call and returns stderr to the agent. The hook receives JSON on stdin with `hook_event_name`, `cwd`, `session_id`, `tool_name` and `tool_input`.
- [uncertain] Headless: `kiro-cli chat --v3 --no-interactive` with `--trust-tools`, `--model` and `--output-format stream-json`. `KIRO_API_KEY` needs a Pro, Pro+, Pro Max or Power plan, and a stored login takes precedence over the key.
- [uncertain] Non-Claude models are selectable (credit multiplier relative to Auto = 1.0x): Qwen3 Coder Next 0.05x, MiniMax M2.1 0.15x, DeepSeek 3.2 0.25x, MiniMax M2.5 0.25x, GLM-5 0.5x. Some are experimental or region-limited. Kiro with one of these can serve as the non-Claude harness.
- [uncertain] No documented token or usage field was found in stream-json records. `/usage` reports credits, and one official page says the CLI saves no token counts.
- [uncertain] No documented byte or token cap on MCP tool responses or line-range limit on the built-in read tool was found. MCP calls have time limits: by default 24 hours total, and idle 5 minutes (remote) or 30 minutes (local).
- [uncertain] Licence: none was found in this research. From background knowledge, Kiro CLI is proprietary under AWS terms and is not an open-source project.

**Recommendations**
- [uncertain] In the spec, mark every Kiro mechanism as documented-but-not-verified (or unproven) until someone opens the pages listed in sources and runs a smoke test on a pinned version.
- [uncertain] Offer the lookup as a local stdio MCP server in `.kiro/settings/mcp.json`. Count the `tool_load` turn in the cost arithmetic, or test with `toolSearch.enabled` set to false and record which setting each run used.
- [uncertain] Do not rely on a `read` matcher alone. The measured sessions read through the shell, so redirection needs a PreToolUse hook on `shell` that inspects `tool_input` for whole-file printing commands, exits 2 and names the lookup tool and its arguments in stderr.
- [uncertain] Treat blocking as a separate experimental condition. A block costs an extra turn, and the model may switch to another command (sed, head, python). Measure call rate, evasion rate and finished-task cost, and keep answer quality equal.
- [uncertain] Leave the built-in reading tools unchanged in the first experiment. Add steering through AGENTS.md or `.kiro/steering/*.md` as the soft arm and the shell hook as the hard arm.
- [uncertain] Pin the CLI version, pass `--v3` and `--model` explicitly in every run, and check that the hooks and MCP server actually loaded before counting a run.
- [uncertain] Do not use Kiro for the dollar-denominated primary objective unless token counts can be obtained. Credits are not the evidence's cache-write, cache-read and output prices. Use Kiro as a portability and adoption check, reporting call rate and credits separately.
- [uncertain] Keep the lookup's core independent of Kiro, with the MCP server and hook script as thin adapters, and enforce output size limits inside the tool.

**current version:** 3.13.0, 18 December 2026 [uncertain]; a third-party tracker reports 3.14.0 on 23 December 2026 [uncertain]

**api surface**
- [uncertain] `kiro-cli --version`, `kiro-cli update`, `kiro-cli diagnostic`
- [uncertain] `kiro-cli chat --v3 --no-interactive --model <id> --trust-tools <ids> --output-format stream-json "<prompt>"`
- [uncertain] `.kiro/settings/mcp.json`, expected shape `{"mcpServers":{"<name>":{"command":"...","args":[...]}}}`
- [uncertain] `.kiro/hooks/<name>.json`: `{"version":"v1","hooks":[{"name","trigger":"PreToolUse","matcher":"shell","action":{"type":"command","command":"..."},"timeout","enabled"}]}`; check the exact keys inside `action`
- [uncertain] Hook contract: JSON on stdin; exit 0 allows; exit 2 blocks and sends stderr to the model
- [uncertain] Custom agent fields `tools` (`@server`, `@server/tool`, `@builtin`, `*`), `mcpServers`, `includeMcpJson`
- [uncertain] `~/.kiro/settings/permissions.yaml` rules with `capability` (for example `mcp`), `match` (for example `["my-server/*"]`) and `effect`
- [uncertain] Settings `toolSearch.enabled`, `toolSearch.minPct`, `toolSearch.minTokens`
- [uncertain] `AGENTS.md` and `.kiro/steering/*.md` for instructions to the agent

**pitfalls**
- [uncertain] A headless run without `--v3` or `--agent-engine v3` uses the V2 engine, where hook and config formats differ.
- [uncertain] V3 does not read `toolsSettings`. Profiles holding only `allowedTools` or `toolsSettings` are skipped until converted with `/upgrade-agent`.
- [uncertain] Hooks moved from agent configs to standalone files, and triggers were renamed (`preToolUse` to `PreToolUse`, `agentSpawn` to `SessionStart`).
- [uncertain] V3 permissions use globs, not regex, and deny wins across all scopes. Hook matchers, by contrast, accept regex, and a plain name may match any tool ID containing it.
- [uncertain] Tool Search hides full MCP schemas until loaded, which may lower how often the model picks the lookup and adds a load step.
- [uncertain] Sources differ on failures other than exit 2: Crew docs say a crash or timeout also blocks PreToolUse, while IDE docs treat other codes as non-blocking errors. Test this for the CLI.
- [uncertain] No source says whether hooks fire for subagent tool calls, and subagents can run in the background, so reads there may escape redirection.
- [uncertain] A user-filed GitHub issue reports that CLI sessions list steering files and AGENTS.md as context but never read them; not confirmed.
- [uncertain] Headless runs deny subagent tool calls that the parent policy does not allow, so trust the lookup tool explicitly.
- [uncertain] The CLI ships releases every few days in December 2026, so an unpinned version can change behaviour between experiment arms.

*As of: Searched 24 December 2026; latest official release seen was 3.13.0 of 18 December 2026. No page was opened [uncertain].*

**Sources**
- [CLI changelog - Kiro (NOT OPENED, search digest only) [uncertain]](https://kiro.dev/changelog/cli/) (official-docs) -- "Not a verified quote. Digest: 3.13.0, dated 18 December 2026, is the top entry."
- [Installation - Get Started - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/getting-started/installation/) (official-docs) -- "Not a verified quote. Digest: 3.0.0 ships a single kiro-cli binary; upgrade with kiro-cli update."
- [Hooks - Features - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/hooks/) (official-docs) -- "Not a verified quote. Digest: standalone JSON hook files under .kiro/hooks/."
- [Hook triggers - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/hooks/types/) (official-docs) -- "Not a verified quote. Digest: PreToolUse can validate and block tool usage; matchers include read, write, shell, @mcp."
- [Exit codes - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/reference/exit-codes/) (official-docs) -- "Not a verified quote. Digest: exit code 2 blocks a PreToolUse call and stderr goes to the agent."
- [Tool search - MCP - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/mcp/tool-search/) (official-docs) -- "Not a verified quote. Digest: V3 loads MCP tools on demand by default."
- [MCP configuration - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/mcp/configuration/) (official-docs) -- "Not a verified quote. Digest: workspace and user mcp.json are merged, workspace taking precedence."
- [Built-in tools reference - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/reference/built-in-tools/) (official-docs) -- "Not a verified quote. Digest: read_file, list_directory, file_search, grep_search, execute_bash."
- [Custom agents configuration reference - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/custom-agents/configuration-reference/) (official-docs) -- "Not a verified quote. Digest: CLI V3 does not read toolsSettings; allowedTools migrates to permissions."
- [Headless mode - CLI - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/cli/headless/) (official-docs) -- "Not a verified quote. Digest: a headless run that names no harness uses V2."
- [Permissions migration - CLI - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/cli/v3/permissions/) (official-docs) -- "Not a verified quote. Digest: permission rules use capability, match and effect; deny wins."
- [Available models - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/models/available-models/) (official-docs) -- "Not a verified quote. Digest: open-weight DeepSeek, MiniMax, GLM and Qwen models with credit multipliers."
- [Kiro CLI release notes - OpenNavo (NOT OPENED) [uncertain]](https://opennavo.com/apps/kiro-cli/versions) (other) -- "Not a verified quote. Digest: lists 3.14.0 dated 23 December 2026."


### Official documentation: Cursor
*Find the OFFICIAL documentation for "Cursor": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

Cursor's desktop app is reported renamed to Grok Build on 30 November 2026 [uncertain], and cursor.com, docs.cursor.com and docs.grok.com were all refused by this environment's proxy, so I could not read any official page for the desktop agent (formerly Cursor). What I did read officially is the vendor's SDK (version 1.7.0), its plugin repository and the Grok Build terminal UI (TUI) user guide, which loads Cursor's hook and MCP config files. For this build, the TUI offers documented ways to add a lookup tool (MCP, rules files) and to deny or rewrite reads (PreToolUse hooks), but hooks fail open and adoption is unproven; treat every desktop-app mechanism as unproven in the spec.

**Key findings**
- Verified: the Python SDK `cursor-sdk` is at 1.7.0, listed as released 22 December 2026, installed with `pip install cursor-sdk`, Python 3.10+. The npm package `@cursor/sdk` latest is also 1.7.0, licence field 'SEE LICENSE IN LICENSE.md'. These are SDK versions, not the desktop app version.
- [uncertain] The Cursor desktop app became the Grok Build desktop app on 30 November 2026 and the existing Grok Build TUI became its companion. This comes from search summaries of the Cursor forum announcement and press; none of those pages could be opened.
- [uncertain] The latest desktop release is 3.36, per a search summary of grok.com/product/download, which was not opened.
- Verified (TUI docs): Grok accepts Cursor's camelCase hook event names and `~/.cursor/hooks.json` loads unchanged. Project `.cursor/hooks.json` needs folder trust, and `[compat.cursor] hooks = false` turns scanning off. `beforeReadFile`, `beforeShellExecution` and `beforeMCPExecution` map to `PreToolUse`.
- Verified (TUI docs): `PreToolUse` can return allow, deny, ask or defer. Exit code 2 denies and stderr becomes the reason. `hookSpecificOutput.updatedInput` rewrites tool arguments silently, without telling the model; a rewrite that fails the tool's schema blocks the call.
- Verified (TUI docs): all hook failures (timeout, crash, malformed output, missing env vars) are fail-open. Only an explicit deny blocks.
- Verified (TUI docs): matcher aliases are `Bash` to `run_terminal_command`, `Read` to `read_file`, `Grep` to `grep`. No `Shell` alias is listed.
- Verified (TUI docs): `additionalContext` from `PreToolUse` reaches the model after the call runs, not before, and is dropped on deny. It is discarded on `UserPromptSubmit`, and `SessionStart` stdout is ignored, so neither event can inject a 'use this tool' instruction.
- Verified (TUI docs): MCP servers are read from `~/.grok/config.toml`, project `.grok/config.toml`, `~/.claude.json`, `~/.cursor/mcp.json`, `<project>/.cursor/mcp.json` and `.mcp.json`; priority is config.toml, then Claude, then Cursor, then `.mcp.json`.
- Verified (TUI docs): the model finds MCP tools through `search_tool` and calls them through `use_tool` with the key `server__tool`. MCP output is capped at 20,000 bytes by default (`GROK_MAX_MCP_OUTPUT_BYTES` or `[mcp] max_output_bytes`); startup timeout 30 s, tool timeout 6000 s.
- Verified (TUI docs): rules come from `AGENTS.md`, `CLAUDE.md`, `CLAUDE.local.md` and `<dir>/.cursor/rules/*.md`, gathered from repo root to current directory, deeper files winning; startup loading needs folder trust.
- Verified (TUI docs): headless `grok -p` supports `--tools` (allowlist), `--disallowed-tools` (denylist, which wins), and `--allow`/`--deny` rules such as `Bash(npm*)`. JSON output reports usage and cost fields; a missing `total_cost_usd` means unreported or incomplete, not free.
- Verified (official SDK reference): MCP config shapes are stdio (`command`, `args`, `env`, `cwd`) and http/sse (`url`, `headers`, `auth`). Local SDK agents load no ambient MCP config unless `local.settingSources` is set; inline `mcpServers` are not persisted across resume.
- Verified: the official plugin repository uses a `.cursor-plugin/plugin.json` manifest per plugin, skills at `skills/<name>/SKILL.md`, `.mdc` rules, and a `hooks.json` with `version: 1`.
- Verified: the xai-org/grok-build first-party code is Apache-2.0.
- [uncertain] Desktop-app (Agents Window) docs: project rules must be `.mdc` and a plain `.md` in `.cursor/rules` is ignored, unlike the TUI. Search summary of docs.grok.com/build/agents-window/rules, not opened.
- [uncertain] Desktop-app docs: `preToolUse` matchers include Shell, Read, Write, Grep, Delete, Task and `MCP:<tool_name>`; permission hooks can set `failClosed: true`; for MCP tools and in cloud agents `updated_input` is ignored. Search summary of docs.grok.com/build/agents-window/hooks, not opened.
- [uncertain] Desktop app ships a built-in indexed exact search, Instant Grep (regex, local index), and the Agent SDK pages say the SemanticSearch tool was removed in favour of Grep, while another docs page still describes search by meaning. Search summary only.

**Recommendations**
- In the spec, list this harness as two surfaces: Grok Build TUI (mechanisms verified from official docs) and Grok Build desktop, formerly Cursor (mechanisms unproven). Name the rename once and give both names.
- It can serve as the non-Claude harness only if run with a non-Claude model; record the model per run, since both surfaces reportedly also offer Claude models [uncertain].
- Offer the lookup as a local stdio MCP server, plus a short `AGENTS.md` line naming when to call it. The TUI hides MCP tools behind `search_tool`/`use_tool`, so measure call rate rather than assume it; also consider offering it as a plain shell command, since that matches the measured shell-reading habit (design inference).
- For redirection, target the shell tool, not only the read tool (design inference): EVIDENCE.md reading happens through shell commands, so a `Read`-only matcher would not see it. In the TUI, match `Bash` and test a `PreToolUse` deny with a reason naming the lookup, or an `updatedInput` rewrite.
- Leave the built-in read tools alone in the first experiment and test hooks as a separate arm, so the saving from the tool and from enforcement can be told apart.
- Do not rest any guarantee (secrets, size limits, freshness) on a hook, because hooks fail open. Enforce them inside the lookup code.
- Keep every response under 20,000 bytes, or state what happens on truncation.
- If comparing cost in this harness, use token counts from headless JSON output and reprice them with the spec's stated prices; treat runs with missing cost or usage data as invalid, not zero. Pricing and cache behaviour differ from the measured Claude harness.
- Before writing the desktop-app row, have someone with access open the hooks, MCP, rules and search pages at docs.grok.com/build/agents-window/ and confirm the uncertain items.
- Credit built-in indexed search (Instant Grep) [uncertain] as part of the plain-agent baseline on the desktop app, so the saving is not measured against a weaker baseline than users have.

**current version:** SDK (`cursor-sdk` and `@cursor/sdk`): 1.7.0, verified. Desktop app (now Grok Build): 3.36 [uncertain]. TUI: no version read; check with `grok --version`.

**api surface**
- `<project>/.cursor/mcp.json` or `~/.cursor/mcp.json` (also `.grok/config.toml`): stdio server with `command`, `args`, `env`
- TUI MCP calls: `search_tool`, then `use_tool` with `server__tool`
- `AGENTS.md` at repo root (read by the TUI; desktop support [uncertain])
- `.cursor/rules/` (`*.md` read by the TUI; desktop requires `.mdc` [uncertain])
- `.cursor/hooks.json` with `version: 1`; TUI native hooks under `.grok/hooks/` [uncertain]
- `PreToolUse` output: allow/deny/ask/defer, `hookSpecificOutput.updatedInput`, `hookSpecificOutput.additionalContext`, exit code 2 to deny
- TUI matchers: `Bash` (`run_terminal_command`), `Read` (`read_file`), `Grep` (`grep`)
- Desktop matchers: `Shell`, `Read`, `Grep`, `MCP:<tool_name>` [uncertain]
- Headless runs: `grok -p`, `--tools`, `--disallowed-tools`, `--allow`, `--deny`, JSON output with `usage` and `total_cost_usd`
- SDK: `Agent` from `@cursor/sdk`, inline `mcpServers`, `local.settingSources`

**pitfalls**
- Product rename: Cursor to Grok Build on 30 November 2026 [uncertain]; old cursor.com documentation links reportedly redirect to docs.grok.com [uncertain].
- TUI hooks fail open, and `failClosed` is not a TUI hook setting. The desktop app's `failClosed: true` option [uncertain] does not carry over.
- A `updatedInput` rewrite is silent to the model, so output may not match what the model thinks it asked for.
- The TUI docs disagree on the shell tool's name: the hooks page says `run_terminal_command`, the headless page says `run_terminal_cmd`. Test the exact ID before relying on a matcher or a deny list.
- With `--tools`, MCP meta-tools stay available unless denied.
- The TUI also loads Claude and Cursor MCP config by default, which can add unplanned servers to an experiment; check with `grok inspect`.
- `.md` versus `.mdc` in `.cursor/rules`: the TUI loads `.md`, the desktop app reportedly ignores it [uncertain].
- SDK local agents ignore ambient MCP config unless `settingSources` is set inside `local`; at top level it silently does nothing in JavaScript.
- Cursor forum reports say `updated_input` has been silently ignored for some tools (Task, Write) and that line-range parameters were dropped on ReadFile in v3.2.18 [uncertain]; test rewrites end to end.
- The TUI guide was read from the main branch, so behaviour in an installed release may differ. Pin the version used in any experiment.

*As of: 2026-12-24; SDK 1.7.0 (PyPI dated 2026-12-22); TUI user guide as read from the xai-org/grok-build main branch on this date, not pinned to a release*

**Sources**
- [cursor-sdk on PyPI (official vendor package page)](https://pypi.org/project/cursor-sdk/) (official-docs) -- "pip install cursor-sdk"
- [@cursor/sdk latest, npm registry](https://registry.npmjs.org/@cursor/sdk/latest) (other) -- "SEE LICENSE IN LICENSE.md"
- [Cursor official plugins repository README](https://raw.githubusercontent.com/cursor/plugins/main/README.md) (repo) -- "Each plugin is a standalone directory at the repository root with its own `.cursor-plugin/plugin.json` manifest."
- [Cursor SDK skill (official plugins repo)](https://raw.githubusercontent.com/cursor/plugins/main/cursor-sdk/skills/cursor-sdk/SKILL.md) (official-docs) -- "Inline `mcpServers` are not persisted across resume"
- [Cursor SDK MCP reference (official plugins repo)](https://raw.githubusercontent.com/cursor/plugins/main/cursor-sdk/skills/cursor-sdk/references/mcp.md) (official-docs) -- "Inline mcpServers always win"
- [Cursor plugin scaffold skill](https://raw.githubusercontent.com/cursor/plugins/main/create-plugin/skills/create-plugin-scaffold/SKILL.md) (official-docs) -- "skills/<skill-name>/SKILL.md"
- [ralph-loop hooks.json (official plugins repo)](https://raw.githubusercontent.com/cursor/plugins/main/ralph-loop/hooks/hooks.json) (repo) -- ""version": 1"
- [Grok Build repository README](https://raw.githubusercontent.com/xai-org/grok-build/main/README.md) (repo) -- "First-party code is licensed under the Apache License, Version 2.0"
- [Grok Build user guide: Hooks](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/10-hooks.md) (official-docs) -- "Grok accepts Cursor's camelCase hook event names, so `~/.cursor/hooks.json` loads unchanged."
- [Grok Build user guide: MCP servers](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/07-mcp-servers.md) (official-docs) -- "replaces it entirely (fields are not merged)"
- [Grok Build user guide: Project rules](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/12-project-rules.md) (official-docs) -- "Project rules are Markdown files that Grok reads and adds to its context."
- [Grok Build user guide: Headless mode](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md) (official-docs) -- "Absence means unreported or incomplete, never free."


### Official documentation: Aider
*Find the OFFICIAL documentation for "Aider": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

The current stable Aider release is aider-chat 0.86.2 (PyPI, 12 Feb 2026), Apache-2.0, installed with aider-install, uv, pipx or pip. The official options and commands pages I read show no MCP, plugin or custom-tool mechanism, and shell commands the model suggests need an explicit human yes. For this build, Aider can be a model-independent second harness only if retrieval is pushed to it (a file or message prepared beforehand, or /run), not called by the agent on its own. Its built-in repo map is the existing deterministic baseline: a tree-sitter and PageRank symbol overview under a token budget, not a query tool.

**Key findings**
- Release: 0.86.2, Thu 12 Feb 2026. The previous one was 0.86.1 on 13 Aug 2025. The PyPI feed showed nothing newer on 2026-12-24.
- Python: published 0.86.2 declares `>=3.10,<3.13`. The main branch pyproject.toml declares `>=3.10,<3.15`, which is not what the PyPI release declares. The install.md page on main still says Python 3.9-3.12 for pip and pipx.
- Licence: Apache License 2.0 (LICENSE.txt; PyPI classifier).
- Install options: aider-install; install.sh or install.ps1; `uv tool install --force --python python3.12 --with pip aider-chat@latest`; `pipx install aider-chat`; `python -m pip install -U --upgrade-strategy only-if-needed aider-chat`. The docs advise against system package managers.
- 0.86.2 pins networkx 3.4.2, grep-ast 0.9.0, tree-sitter-language-pack 0.13.0, tree-sitter 0.25.2 (Python 3.10 and later) and litellm 1.81.10.
- Repo map: lists important classes and functions with types and signatures, and is sent with each change request. Files are graph nodes and dependencies are edges; the most relevant parts are fitted to a token budget. Aider can then offer to add files the model identifies.
- Map budget: `--map-tokens` (0 disables). The main branch code derives a model default of max_input_tokens/8, clamped to 1024-4096, falling back to 1024. With no files in the chat it is multiplied: the CLI option `--map-multiplier-no-files` defaults to 2 in the options reference, while the RepoMap class default is 8. The result is capped at context window minus 4096.
- `--map-refresh` accepts auto (default), always, files and manual. In 0.86.2, auto reuses a cached map only if the last generation took more than 1.0 s.
- Tag cache: stored in `.aider.tags.cache.v3`, or v4 with tree-sitter-language-pack. Each file entry is invalidated by comparing modification time.
- Ranking (main branch): PageRank over a networkx MultiDiGraph from referencing file to defining file. Identifiers mentioned in chat weigh x10, references from chat files x50, and private names or names defined in more than 5 files x0.1. Reference counts are square-rooted. A binary search fits the output to the budget within 15%.
- The repo map is off by default for some models (`use_repo_map` defaults to False and is turned on per model family). The FAQ says `--map-tokens 1024` forces it on.
- The model has no file-read call in the prompts inspected. It is told to ask the user to add files to the chat, and added files are sent as file content.
- When the model names a repo file, Aider asks "Add file to the chat?". This is an ordinary confirmation, so `--yes-always` answers yes. It can loop back to the model up to 3 reflections.
- Model-suggested shell commands call confirm_ask with `explicit_yes_required=True`. With `--yes-always` they are automatically answered no. So in an unattended run the model cannot run a retrieval CLI by suggesting it.
- `/run <cmd>` (alias `!`) runs a shell command. In 0.86.2 it asks before adding the output to the chat, then appends it as a user message followed by 'Ok.'. `/test` adds output only on a non-zero exit, without asking.
- Conventions and instructions load with `--read FILE`, `/read` or `read:` in `.aider.conf.yml`. Such files are read-only and cached if prompt caching is on.
- Config file search order is home directory, git root, then current directory, with later files taking priority. `--config` loads only the named file.
- Prompt caching is off by default (`--cache-prompts`). It covers the system prompt, read-only files, repo map and editable files. The docs describe a 5-minute Anthropic expiry and `--cache-keepalive-pings N`. Cache statistics and costs are unavailable when streaming.
- Python repo map and tagging rest on tree-sitter. The changelog reports the move to tree-sitter-language-pack (v0.76.0-v0.77.0) and, unreleased on main, Fortran, Haskell, Julia and Zig tagging.

**Recommendations**
- If the spec names Aider as a harness, choose it as the non-Claude one and pin `aider-chat==0.86.2` in a virtual environment on Python 3.10-3.12.
- Mark as verified from official docs or source: passing instructions with `--read`, passing a task with `--message` or `--message-file`, human-typed `/run`, and the built-in repo map.
- State plainly that agent-initiated retrieval is unavailable in unattended Aider runs: no MCP or custom tool is documented, and suggested shell commands are declined under `--yes-always`.
- For unattended tests, have a wrapper run the deterministic retrieval first and give its output to Aider through `--read <file>` or inside the `--message-file` text. This is a proposed design, unproven here, and should be measured before it is relied on.
- Say that Aider's reading tools are left alone. No official option to wrap or redirect file addition was found. Measure how many whole files get auto-added through file mentions, because that can cancel any retrieval saving.
- Treat the repo map as a baseline arm, not as proof of novelty. Run with and without it (`--map-tokens 0` versus a fixed value), and fix `--map-tokens`, `--map-refresh` and `--map-multiplier-no-files` explicitly in every run.
- Do not carry the evidence's cache prices or cost shares over to Aider. Its documented 5-minute caching differs from the one-hour write setting in EVIDENCE.md, and it has a different reading pattern. Use `--no-stream` with `--cache-prompts` when collecting cost data.
- Do not build on the Python `Coder` API. Drive the CLI.
- If the spec borrows ideas or code from the repo map, record Apache-2.0 and keep the required notices. The spec should state its own Big O costs, since the pages read give none.

**current version:** 0.86.2 (aider-chat on PyPI, released 12 Feb 2026)

**api surface**
- Install: `python -m pip install aider-chat==0.86.2` in a virtual environment (the version pin is this research's recommendation; the docs show the unpinned form)
- `aider --message "<task>"` (`-m`, `--msg`) or `--message-file <file>` (`-f`): one instruction, then exit
- `--yes-always`: auto-confirms ordinary prompts and declines explicit-yes prompts such as suggested shell commands
- `--read <file>` (repeatable), or `read:` in `.aider.conf.yml`: read-only instructions or prepared retrieval output
- `--map-tokens <n>` (0 disables), `--map-refresh auto|always|files|manual`, `--map-multiplier-no-files <n>`
- `--show-repo-map`: print the map and exit, for inspecting the baseline
- `/run <cmd>` or `!<cmd>`, `/add`, `/read-only`, `/map`, `/map-refresh`, `/tokens`, `/load <file>`
- `--no-suggest-shell-commands`, `--aiderignore <file>`, `--subtree-only`, `--add-gitignore-files` (default False), `--no-gitignore`
- `--cache-prompts`, `--cache-keepalive-pings <n>`, `--no-stream` for cache and cost reporting
- `--test-cmd <cmd>` with `--auto-test`, and `--lint-cmd`: feedback loops, not retrieval hooks

**pitfalls**
- No MCP or custom tools appear in the official options or commands pages. A community MCP pull request (#5539) and issue #4506 could not be opened, so their current status is unknown [uncertain].
- No release since 12 Feb 2026. Third-party articles report no commits since about May 2026 and question maintenance [uncertain].
- `--yes-always` declines model-suggested shell commands, yet accepts 'Add file to the chat?'. An unattended run can therefore pull in whole files and never run a retrieval command.
- `--yes` was renamed `--yes-always` in v0.59.0, but the scripting page still mentions `--yes`.
- Python 3.9 was dropped in v0.83.0, while install.md still lists it. 0.86.2 will not install under its declared range on Python 3.13 or later.
- The main branch docs and code include unreleased changes (newer model aliases, Python up to 3.14, Fortran, Haskell, Julia and Zig map tags). Do not assume 0.86.2 has them.
- Model aliases such as sonnet, opus, flash and gemini have been repointed between releases. Use full model IDs in experiments.
- The repo map can be silently off for a given model, so set `--map-tokens` explicitly and confirm with `--show-repo-map`.
- The map budget changes with the model's context window and with whether files are in the chat, which confounds comparisons unless fixed.
- The tag cache is written inside the repository and checks only modification time, so a content change that keeps the same mtime would not be re-parsed (inference from the code).
- `--map-refresh auto` can reuse an earlier map when generation takes more than 1 s, so the map may be stale after edits on larger repos.
- Cost and cache statistics are missing while streaming.
- The Python scripting API is unsupported and may change without backward compatibility.

*As of: 2026-12-24; latest release 0.86.2 (12 Feb 2026). Docs and most source were read from the GitHub main branch, which is ahead of that release; commands.py, the confirm calls and the cache and refresh behaviour were also read at tag v0.86.2.*

**Sources**
- [aider-chat on PyPI](https://pypi.org/project/aider-chat/) (official-docs) -- "Latest version 0.86.2, February 12, 2026; Python 3.10 or newer, earlier than 3.13; Apache Software License"
- [aider-chat PyPI release feed](https://pypi.org/rss/project/aider-chat/releases.xml) (other) -- "0.86.2: Thu, 12 Feb 2026; 0.86.1: Wed, 13 Aug 2025"
- [aider-chat PyPI JSON metadata](https://pypi.org/pypi/aider-chat/json) (other) -- "info.version 0.86.2; requires_python <3.13,>=3.10"
- [Aider docs: Installation (source of aider.chat/docs/install.html)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/install.md) (official-docs) -- "System package managers "often install aider with incorrect dependencies.""
- [Aider docs: Repository map](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/repomap.md) (official-docs) -- "Paraphrase: a compact overview listing the most important classes and functions with types and call signatures"
- [Aider docs: Options reference](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/config/options.md) (official-docs) -- "--map-refresh: auto, always, files, manual; --map-multiplier-no-files default 2"
- [Aider docs: In-chat commands](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/commands.md) (official-docs) -- "/run: "Run a shell command and optionally add the output to the chat (alias: !)""
- [Aider docs: Coding conventions](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/conventions.md) (official-docs) -- "Paraphrase: use /read CONVENTIONS.md or aider --read CONVENTIONS.md; the file is read-only and cached if caching is enabled"
- [Aider docs: Scripting](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/scripting.md) (official-docs) -- ""The python scripting API is not officially supported or documented""
- [Aider docs: FAQ](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/faq.md) (official-docs) -- ""weaker models get easily overwhelmed and confused by the content of the repo map.""
- [Aider docs: Prompt caching](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/caching.md) (official-docs) -- ""caching statistics and costs are not available when streaming responses.""
- [Aider docs: Linting and testing](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/lint-test.md) (official-docs) -- ""Aider will try and fix any errors if the command returns a non-zero exit code.""
- [Aider docs: YAML config file](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/config/aider_conf.md) (official-docs) -- ""Files loaded last will take priority.""
- [Aider release history (HISTORY.md)](https://raw.githubusercontent.com/Aider-AI/aider/main/HISTORY.md) (official-docs) -- "Paraphrase: v0.83.0 dropped Python 3.9; v0.59.0 renamed --yes to --yes-always"
- [aider/repomap.py (main)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/repomap.py) (repo) -- "TAGS_CACHE_DIR ".aider.tags.cache.v{CACHE_VERSION}"; entries store {"mtime": ..., "data": ...}"
- [aider/repomap.py (v0.86.2)](https://raw.githubusercontent.com/Aider-AI/aider/v0.86.2/aider/repomap.py) (repo) -- "CACHE_VERSION 3, or 4 if USING_TSL_PACK; default map_tokens 1024"
- [aider/models.py (main)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/models.py) (repo) -- "Paraphrase: map [redacted:a credential assignment] clamped to 1024-4096; use_repo_map defaults to False"
- [aider/coders/base_coder.py (v0.86.2)](https://raw.githubusercontent.com/Aider-AI/aider/v0.86.2/aider/coders/base_coder.py) (repo) -- "explicit_yes_required=True,"
- [aider/coders/base_prompts.py (main)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/coders/base_prompts.py) (repo) -- ""add them to the chat""
- [aider/io.py (main)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/io.py) (repo) -- "res = "n" if explicit_yes_required else "y""
- [aider/commands.py (v0.86.2)](https://raw.githubusercontent.com/Aider-AI/aider/v0.86.2/aider/commands.py) (repo) -- ""Add {k_tokens:.1f}k tokens of command output to the chat?""
- [pyproject.toml (main)](https://raw.githubusercontent.com/Aider-AI/aider/main/pyproject.toml) (repo) -- "requires-python >=3.10,<3.15"
- [LICENSE.txt](https://raw.githubusercontent.com/Aider-AI/aider/main/LICENSE.txt) (repo) -- "Apache License, Version 2.0, January 2004"


### Official documentation: AGENTS.md
*Find the OFFICIAL documentation for "AGENTS.md": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

[removed by OSA: this line looked like an instruction aimed at an AI (governance)]

**Key findings**
- Format: the official FAQ says there are no required fields; it is standard Markdown that the agent parses as text. The official how-to suggests sections such as project overview, build and test commands, code style, testing and security (repo main branch, read 2026-12-24).
- Precedence as the official site states it: the closest AGENTS.md to the edited file wins, and explicit user chat prompts override everything. Individual harnesses implement their own loading rules, described below.
- Licence: the agentsmd/agents.md repository is MIT, copyright 2025 OpenAI. The agents.md website was blocked by this session's proxy, so its text was read from the repository source files.
- Governance: AGENTS.md was reportedly contributed to the Linux Foundation's Agentic AI Foundation, announced 2025-12-09 [uncertain: search results only; the press release could not be opened].
- Claude Code reads AGENTS.md directly from v2.1.277. By default it does so only when there is no CLAUDE.md, .claude/CLAUDE.md or CLAUDE.local.md in the working directory or above. The 'Project instructions' value claude-md-and-agents-md loads both.
- Claude Code loads root and ancestor AGENTS.md files at session start. A subdirectory AGENTS.md loads only when Claude opens a file there with the Read tool. For nested CLAUDE.md files the same page says a single-file cat or head also counts, but it does not say so for AGENTS.md.
- Claude Code delivers CLAUDE.md content as a user message after the system prompt, with no guarantee of strict compliance. The docs point to hooks for actions that must happen regardless of the model's choice, and to --append-system-prompt for system-prompt-level text. AGENTS.md is described as project instructions read the same way, apart from two listed differences (--add-dir and external imports).
- Codex (main branch source, 2026-12-24): in each directory it takes AGENTS.override.md first, then AGENTS.md, then project_doc_fallback_filenames (default empty). It searches from the project root (marker .git by default) down to the current directory, and only the current directory if no root marker is found.
- Codex size limit: project_doc_max_bytes defaults to 32 KiB (32*1024), shared across all selected environments. An oversize file is truncated with a warning, later files are skipped with a warning, 0 disables loading, and an untrusted project loads nothing.
- Gemini CLI: the default context file is GEMINI.md, and context.fileName (string or list) makes it read AGENTS.md. Files are sent with every prompt, and more are picked up when a tool accesses a directory; whether a shell command counts as such access is not stated [uncertain]. tools.exclude and tools.core can remove or restrict built-in tools (restart required).
- OpenCode reads AGENTS.md natively. Its v1 docs describe a CLAUDE.md fallback and its V2 docs reportedly drop it [uncertain: search results only; neither page could be opened].
- A 2026 study (arXiv 2602.11988) reportedly found that context files raise inference cost by about 20% with little or no success gain. It also reports that tools named in them are used far more (uv: 1.6 uses per instance when mentioned versus under 0.01 when not) [uncertain: search results only; arXiv could not be opened, and figures differ between paper versions].

**Recommendations**
- In the spec, name AGENTS.md as the portable advisory channel for offering the lookup, and list its effect on reading behaviour as unproven. It does not change, wrap or limit any reading tool.
- Put the instruction in the repository-root file. Do not rely on nested AGENTS.md files: the measured sessions read through the shell, and Claude Code's documented nested AGENTS.md trigger is the Read tool.
- For Claude Code, say how the text is actually delivered. If any project CLAUDE.md or CLAUDE.local.md exists, either add an @AGENTS.md import to CLAUDE.md or set claude-md-and-agents-md. In the experiment, confirm with /memory or /context all that the file loaded, and record the harness version.
- Use Codex as the non-Claude harness whose loading is verified here (from official source). Mark as unproven whether the agent then calls the lookup instead of printing files with cat. If redirection needs enforcement, verify each harness's hook or tool-configuration mechanism separately from its own documentation; AGENTS.md supplies none.
- Keep the block short: the command name, when to use it instead of printing a whole file, its inputs and its not-found text. It adds to the fixed start (22.6% of cost in EVIDENCE.md). As an estimate, 250 added tokens cost about $0.002 per cache write at $8/M and $0.00005 per cached turn at $0.20/M; behaviour changes are likely to matter more than these bytes.
- In the experiment, separate 'file present and tool offered' from 'tool actually called'. Count lookup calls and whole-file prints per run, give the baseline the same AGENTS.md minus the lookup block, and measure cost on finished tasks rather than assuming the instruction is free.
- Avoid relying on Gemini CLI as the second harness without noting its June 2026 retirement for consumer accounts.

**current version:** No version number: AGENTS.md is a living, unversioned Markdown convention. None appeared in the README, how-to or FAQ sources; the GitHub releases page could not be opened [uncertain].

**api surface**
- File: AGENTS.md at the repository root, plain Markdown, no required headings or fields
- Claude Code: root AGENTS.md loaded at session start (v2.1.277+) when no project CLAUDE.md or CLAUDE.local.md exists
- Claude Code: @AGENTS.md import line inside CLAUDE.md; @path imports up to four hops
- Claude Code: 'Project instructions' setting via /config, or pluginConfigs['cc-plugin-agents-md@builtin'].options.instructionFiles = claude-md-or-agents-md | claude-md-and-agents-md | claude-md | managed-only (user, --settings or managed settings only)
- Claude Code verification: /memory or /context all
- Codex: AGENTS.override.md > AGENTS.md > project_doc_fallback_filenames, one file per directory, root to current directory
- Codex ~/.codex/config.toml keys: project_doc_max_bytes (default 32768), project_doc_fallback_filenames (default empty), project_root_markers (default .git)
- Gemini CLI .gemini/settings.json: {"context": {"fileName": "AGENTS.md"}}; optional tools.exclude and tools.core
- Aider .aider.conf.yml: read: AGENTS.md

**pitfalls**
- In Claude Code, any CLAUDE.md, .claude/CLAUDE.md or CLAUDE.local.md in the working directory or above silently replaces AGENTS.md by default. A developer's private CLAUDE.local.md is enough.
- [removed by OSA: this line looked like an instruction aimed at an AI (override)]
- Claude Code versions before 2.1.277 do not read AGENTS.md. Before 2.1.281, some sessions (such as Amazon Bedrock or telemetry disabled) read CLAUDE.md only. Older advice that Claude Code never reads AGENTS.md is out of date.
- Claude Code's plugin ID for this setting changed at v2.1.285 from agents-md@builtin to cc-plugin-agents-md@builtin; earlier versions ignore the new ID.
- Claude Code /memory and /context did not list a directly read AGENTS.md before v2.1.280, so a load check on older versions can mislead.
- A CLAUDE.md that only says in words to read AGENTS.md does not load it; use the @AGENTS.md import.
- Claude Code subagents that start without project instructions do not get AGENTS.md either, so a delegated reader may never see the lookup instruction.
- Codex truncates or skips content past 32 KiB, counted in bytes across all files, root first. A long root file can push out nested ones.
- Gemini CLI does not read AGENTS.md by default, and it moved free and Google AI Pro/Ultra users to Antigravity CLI on 2026-06-18. Antigravity's AGENTS.md behaviour was not verified [uncertain].
- OpenCode's CLAUDE.md fallback differs between v1 and V2 docs [uncertain]; check the installed version.
- The instruction is advisory in every harness checked: nothing in AGENTS.md makes an agent call a lookup tool or stop printing whole files.

*As of: 2026-12-24. Claude Code memory docs as served that day (they reference behaviour up to v2.1.347); openai/codex, google-gemini/gemini-cli and agentsmd/agents.md main branches as read that day.*

**Sources**
- [Claude Code docs: How Claude remembers your project](https://code.claude.com/docs/en/memory.md) (official-docs) -- "Reading `AGENTS.md` directly requires Claude Code v2.1.277 or later."
- [AGENTS.md official site source: How to use](https://raw.githubusercontent.com/agentsmd/agents.md/main/components/HowToUseSection.tsx) (official-docs) -- "Agents automatically read the nearest file in the directory tree, so the closest one takes precedence."
- [AGENTS.md official site source: FAQ](https://raw.githubusercontent.com/agentsmd/agents.md/main/components/FAQSection.tsx) (official-docs) -- "No. AGENTS.md is just standard Markdown. Use any headings you like; the agent simply parses the text you provide."
- [agentsmd/agents.md README](https://raw.githubusercontent.com/agentsmd/agents.md/main/README.md) (repo) -- "an open format for giving coding agents context and instructions"
- [agentsmd/agents.md LICENSE](https://raw.githubusercontent.com/agentsmd/agents.md/main/LICENSE) (repo) -- "MIT License; copyright 2025 OpenAI"
- [openai/codex: codex-rs/core/src/agents_md.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/agents_md.rs) (repo) -- "We do **not** walk past the project root."
- [openai/codex: codex-rs/config/src/config_toml.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/config/src/config_toml.rs) (repo) -- "pub const DEFAULT_PROJECT_DOC_MAX_BYTES: usize = 32 * 1024;"
- [Gemini CLI docs: GEMINI.md context files](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/gemini-md.md) (official-docs) -- "context.fileName accepts a single name or a list of names; the example lists AGENTS.md, CONTEXT.md and GEMINI.md (paraphrase)"
- [Gemini CLI docs: configuration reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/configuration.md) (official-docs) -- "Lists tool names to exclude from discovery."
- [Gemini CLI README](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/README.md) (repo) -- "Free individual access and Google AI Pro / Ultra (Google One) moved to Antigravity CLI on June 18, 2026"


### Official documentation: tree-sitter
*Find the OFFICIAL documentation for "tree-sitter": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

Tree-sitter is an MIT-licensed parsing library that can supply deterministic symbol outlines and definition and call lookups with no model. The newest core tag I opened is v0.27.3, but the bindings are versioned separately: Python `tree-sitter` 0.27.0, npm `web-tree-sitter` 0.27.3 and npm native `tree-sitter` 0.25.1. The rendered docs site and GitHub release pages could not be opened, so the official documentation here is the Markdown under `docs/` and the source files in the project's repositories. Those pages state no Big O costs, so any complexity figure in the spec must be labelled a model or measured.

**Key findings**
- Core v0.27.3: its `api.h` sets TREE_SITTER_LANGUAGE_VERSION to 15 and TREE_SITTER_MIN_COMPATIBLE_LANGUAGE_VERSION to 13, so grammars with ABI 13 to 15 are accepted.
- npm publish dates for `web-tree-sitter`: 0.26.0 on 2025-09-19, 0.27.0 on 2026-08-30, 0.27.1 on 2026-10-08, 0.27.2 on 2026-11-07, 0.27.3 on 2026-12-14.
- Python `tree-sitter` is 0.27.0, requires Python >=3.11 and is MIT. PyPI showed a release date of 2026-11-23. `tree-sitter-python` is 0.25.0 (2025-09-11, MIT).
- npm native `tree-sitter` is 0.25.1 (MIT). `tree-sitter-python` 0.25.0 declares an optional peer `tree-sitter ^0.25.0`, while `tree-sitter-typescript` 0.23.2 declares `^0.21.0`. Both are MIT.
- `web-tree-sitter` 0.24.x loads parser ABI 13 to 14, and 0.25.0 and later loads 13 to 15. Some prebuilt `.wasm` grammars use an older dynamic-linking format that newer versions cannot load; rebuild them with a current CLI.
- Code navigation uses `queries/tags.scm` with `@name`, optional `@doc`, `@definition.{class,function,interface,method,module}` and `@reference.{call,class,implementation}`. The `tree-sitter tags <file>` command runs these queries.
- The Python `tags.scm` has only four patterns: module-level assignment as a constant, class, function, and call reference. It has no separate method kind and captures no imports or non-call references.
- The TypeScript `tags.scm` covers mainly TypeScript-only constructs (signatures, abstract classes, modules, interfaces, type references, `new`). Plain `function_declaration` and `class_declaration` are captured by the JavaScript `tags.scm`.
- The query language has `(ERROR)` and `(MISSING)` nodes, and `(ERROR)` does not match MISSING ones. `ts_node_has_error` (Python `Node.has_error`) reports syntax errors inside a node.
- Query match limit: the C API has no cap by default. Once a set cap is exceeded, the earliest-starting match is silently dropped, and `did_exceed_match_limit` reports it. The Python default `match_limit` is 0xFFFFFFFF.
- Incremental reparse needs `tree.edit(start_byte, old_end_byte, new_end_byte, start_point, old_end_point, new_end_point)` and then `parse(new_source, old_tree)`. `changed_ranges` returns ranges that may be slightly larger than the exact change.
- A single TSTree is not thread-safe; use `ts_tree_copy` (an atomic reference count) per thread. A compiled TSQuery is immutable and shareable, but query cursors should not be shared between threads.
- The `tree-sitter-language-pack` README (main branch) says each parser is downloaded on first use and cached. PyPI shows 2.2.0 (2026-12-12, MIT, Python >=3.11).
- The official docs list official bindings including Python, JavaScript (Node.js and Wasm), Rust and Go, and upstream parsers including Python, JavaScript, TypeScript, Bash, C, C++, Go, Java, Rust and Ruby.

**Recommendations**
- First check which language Harnessify's `src/` is written in (I could not read the repository). If Python, use `tree-sitter` with `tree-sitter-python`. If Node or TypeScript, prefer `web-tree-sitter` with `.wasm` grammars, which avoids native builds and the native peer-version mismatch.
- Pin exact versions of the core binding and every grammar, and at start-up check each grammar's `abi_version` is within 13 to 15. A grammar upgrade can change node types and silently break queries.
- Ship your own query files in the product, starting from upstream `tags.scm` and adding what is missing (methods by enclosing class, decorated definitions, imports). Cover them with fixture tests. For TypeScript, run the JavaScript and TypeScript tag queries together.
- For freshness, store a content hash with each file's extracted symbols and reparse the whole file when the hash differs. Agent edits made through the shell do not supply TSInputEdit values, so avoid incremental parsing unless a measurement shows it is needed.
- When a file's tree has errors, mark the result as partial in the tool output. Define a plain-text or line-range fallback for unsupported languages and parse failures.
- Call reference results 'call sites by name'. Tags queries match identifiers syntactically and do not resolve imports, types or scopes, so do not promise exact find-references.
- Avoid download-on-demand grammar packs in the main path, or prefetch and verify them at install. Otherwise the first lookup depends on the network.
- In the spec, label Big O costs as models: full parse and index build about O(file bytes), update about O(changed file bytes) with full reparse, symbol lookup about O(1) average with a hash map. These are not from tree-sitter documentation [uncertain]. Measure parse time on the target repository.
- Tree-sitter changes how code is retrieved; it does not by itself show any cost saving or make an agent call the tool. Keep the disproving experiment independent of a large parser integration.

**current version:** Core library v0.27.3; Python binding tree-sitter 0.27.0; npm web-tree-sitter 0.27.3; npm native tree-sitter 0.25.1; tree-sitter-python grammar 0.25.0

**api surface**
- Python install: `pip install tree-sitter tree-sitter-python`
- Python: `Language(tree_sitter_python.language())`, then `Parser(language)` and `parser.parse(source_bytes, old_tree=None, encoding='utf8') -> Tree`
- Python: `Query(language, source)`, then `QueryCursor(query, match_limit=...)` with `.captures(node)`, `.matches(node)`, `.set_byte_range()`, `.set_point_range()`, `.set_max_start_depth()`, `.did_exceed_match_limit`
- Python: `Node.start_byte`, `Node.end_byte`, `Node.has_error`, `Node.is_missing`; `Language.abi_version`
- Python, only if incremental parsing is used: `Tree.edit(...)`, `Tree.changed_ranges(new_tree)`
- Node/Wasm: `npm install web-tree-sitter`; `await Parser.init()` once; `await Language.load(path_to_wasm)`; `parser.setLanguage(lang)`; `parser.parse(text)`
- Node native, if chosen: `npm install tree-sitter tree-sitter-<lang>`; `parser.parse(input, oldTree, {bufferSize, includedRanges, progressCallback})`
- Query files: `queries/tags.scm` with `@name`, `@doc`, `@definition.*`, `@reference.*`
- Grammar build for Wasm: `tree-sitter build --wasm`

**pitfalls**
- The Python binding no longer has `Language.version`, `Language.query()` or `timeout_micros` as of the v0.26.0 stubs. Use `abi_version`, `Query(language, source)` and a progress callback. Older examples will fail.
- Python 0.27.0 requires Python 3.11 or later.
- Rust 0.27.0: `QueryMatch.captures` is a private field read through `captures()`. That it was public before is from third-party upgrade reports [uncertain].
- The complete 0.27.x breaking-change list was not verified, because the GitHub release pages returned 403 and no changelog was found [uncertain].
- Native npm grammars disagree on peer versions (Python ^0.25.0, TypeScript ^0.21.0 against core 0.25.1). Installing them together may fail with a peer-resolution error [uncertain].
- Older node-tree-sitter releases are reported to throw 'Invalid argument' on strings of about 32 KiB or more unless `bufferSize` is passed [uncertain]. The master source handles the overflow, but I did not check the published 0.25.1. Test with a large file.
- Node binding indexes are used to slice the JavaScript string, so do not treat `startIndex` and `endIndex` as file byte offsets when text is not ASCII. Python's `start_byte` and `end_byte` are byte offsets.
- A query match limit drops matches silently; check `did_exceed_match_limit` and report truncation instead of 'not found'.
- In the Python grammar, a `function_definition` range is expected to exclude its decorators, which sit on a wrapping `decorated_definition` node, so a returned symbol body can lose decorators [uncertain].
- Syntax errors do not stop parsing, so a damaged file can give an incomplete symbol list unless `has_error` is checked.
- `tree-sitter-language-pack` fetches parsers over the network on first use, according to its main-branch README; how this applies to 2.2.0 exactly was not verified [uncertain].
- The official docs give no algorithmic complexity bounds in the pages read, so do not cite them for Big O.

*As of: 2026-12-24 (core tag v0.27.3; web-tree-sitter 0.27.3 published 2026-12-14; Python tree-sitter 0.27.0)*

**Sources**
- [Tree-sitter docs: introduction (docs/src/index.md)](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/index.md) (official-docs) -- "Tree-sitter is a parser generator tool and an incremental parsing library."
- [Tree-sitter docs: Getting Started with parsers](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/using-parsers/1-getting-started.md) (official-docs) -- "TSParser: a stateful object that is assigned a language and used to produce a syntax tree (paraphrase)"
- [Tree-sitter docs: Advanced Parsing](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/using-parsers/3-advanced-parsing.md) (official-docs) -- "Individual `TSTree` instances are _not_ thread safe."
- [Tree-sitter docs: Query syntax](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/using-parsers/queries/1-syntax.md) (official-docs) -- "(ERROR) and (MISSING) node patterns; (ERROR) queries do not capture MISSING nodes (paraphrase)"
- [Tree-sitter docs: Query API](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/using-parsers/queries/4-api.md) (official-docs) -- "TSQuery value is immutable and can be safely shared between threads."
- [Tree-sitter docs: Code Navigation](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/4-code-navigation.md) (official-docs) -- "Tag queries conventionally live at queries/tags.scm; captures use @role.kind with an inner @name (paraphrase)"
- [Tree-sitter docs: Publishing grammars](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/creating-parsers/6-publishing.md) (official-docs) -- "Major version increments are for incompatible changes to node types or grammar structure (paraphrase)"
- [tree_sitter/api.h at v0.27.3](https://raw.githubusercontent.com/tree-sitter/tree-sitter/v0.27.3/lib/include/tree_sitter/api.h) (repo) -- "Check if the node is a syntax error or contains any syntax errors."
- [Rust binding lib.rs at v0.27.0](https://raw.githubusercontent.com/tree-sitter/tree-sitter/v0.27.0/lib/binding_rust/lib.rs) (repo) -- "pub const fn captures(&self) -> &[QueryCapture<'tree>]"
- [Tree-sitter LICENSE](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/LICENSE) (repo) -- "MIT License, copyright 2018 Max Brunsfeld"
- [py-tree-sitter README](https://raw.githubusercontent.com/tree-sitter/py-tree-sitter/master/README.md) (official-docs) -- "query_cursor = QueryCursor(query)"
- [py-tree-sitter type stubs (master)](https://raw.githubusercontent.com/tree-sitter/py-tree-sitter/master/tree_sitter/__init__.pyi) (repo) -- "def __init__(self, query: Query, *, match_limit: int = 0xFFFFFFFF) -> None"
- [py-tree-sitter type stubs at v0.26.0](https://raw.githubusercontent.com/tree-sitter/py-tree-sitter/v0.26.0/tree_sitter/__init__.pyi) (repo) -- "Language has abi_version and semantic_version; no version, query or timeout_micros (paraphrase)"
- [PyPI: tree-sitter](https://pypi.org/project/tree-sitter/) (other) -- "0.27.0; Python >=3.11; MIT"
- [PyPI: tree-sitter-python](https://pypi.org/project/tree-sitter-python/) (other) -- "0.25.0, September 11, 2025, MIT"
- [web-tree-sitter README](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/lib/binding_web/README.md) (official-docs) -- "web-tree-sitter 0.25.0 and later supports parser ABI versions 13–15 (paraphrase)"
- [npm registry: web-tree-sitter (publish times)](https://registry.npmjs.org/web-tree-sitter) (other) -- "0.27.3: 2026-12-14T00:48:14.977Z"
- [npm registry: web-tree-sitter latest](https://registry.npmjs.org/web-tree-sitter/latest) (other) -- "version 0.27.3, license MIT"
- [npm registry: tree-sitter latest](https://registry.npmjs.org/tree-sitter/latest) (other) -- "version 0.25.1, license MIT"
- [npm registry: tree-sitter-python latest](https://registry.npmjs.org/tree-sitter-python/latest) (other) -- "peerDependencies tree-sitter ^0.25.0 (optional)"
- [npm registry: tree-sitter-typescript latest](https://registry.npmjs.org/tree-sitter-typescript/latest) (other) -- "peerDependencies tree-sitter ^0.21.0 (optional)"
- [node-tree-sitter index.js](https://raw.githubusercontent.com/tree-sitter/node-tree-sitter/master/index.js) (repo) -- "return this.input.substring(node.startIndex, node.endIndex);"
- [node-tree-sitter src/parser.cc](https://raw.githubusercontent.com/tree-sitter/node-tree-sitter/master/src/parser.cc) (repo) -- "Default input buffer is 32 * 1024 UTF-16 code units; the remainder is kept in partial_string (paraphrase)"
- [tree-sitter-python queries/tags.scm](https://raw.githubusercontent.com/tree-sitter/tree-sitter-python/master/queries/tags.scm) (repo) -- "(function_definition name: (identifier) @name) @definition.function"
- [tree-sitter-python LICENSE](https://raw.githubusercontent.com/tree-sitter/tree-sitter-python/master/LICENSE) (repo) -- "The MIT License (MIT)"
- [tree-sitter-javascript queries/tags.scm](https://raw.githubusercontent.com/tree-sitter/tree-sitter-javascript/master/queries/tags.scm) (repo) -- "Captures function_declaration as @definition.function and class_declaration as @definition.class (paraphrase)"
- [tree-sitter-typescript queries/tags.scm](https://raw.githubusercontent.com/tree-sitter/tree-sitter-typescript/master/queries/tags.scm) (repo) -- "Patterns for function_signature, abstract classes, modules, interfaces, type references (paraphrase)"
- [tree-sitter-language-pack README](https://raw.githubusercontent.com/kreuzberg-dev/tree-sitter-language-pack/main/README.md) (repo) -- "downloads each parser on first use so the install stays small"
- [PyPI: tree-sitter-language-pack](https://pypi.org/project/tree-sitter-language-pack/) (other) -- "2.2.0, December 12, 2026, MIT"


### Official documentation: Language Server Protocol
*Find the OFFICIAL documentation for "Language Server Protocol": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

The current Language Server Protocol is 3.18, with 3.19 listed as upcoming. It is a JSON-RPC protocol, not an installable library, so the build would also need a server (for Python, for example pyright-langserver) and a client to drive it. It can supply deterministic symbol, definition and reference lookup, but most results are locations or ranges rather than source text, it offers no plain-language search, and freshness depends on the client. Treat it as an optional supporting backend rather than the assumed main road: Claude Code does not start plugin language servers in cloud sessions, and one small pilot study found LSP did not reliably lower cost against grep.

**Key findings**
- Version: the official repository's data file lists LSP 3.18 as Current, 3.19 as Upcoming and 3.17 as Previous. The 3.18 change log entry is 3.18.0, printed as 06/04/2026 (day/month order not stated). Read 2026-12-24 from the gh-pages branch, because microsoft.github.io was refused by the proxy.
- The listed 3.18 changes are additions, including inline completions, dynamic text document content, folding-range refresh, multi-range formatting, snippets in edits and workspace edit metadata. I saw no removed lookup method in that list.
- Transport: a required Content-Length header counted in bytes, then a JSON-RPC 2.0 body in UTF-8 only. JSON-RPC batches are not supported. A server may fail a stale request with ContentModified.
- textDocument/definition returns Location | Location[] | LocationLink[] | null. textDocument/references takes context.includeDeclaration and returns Location[] | null. Neither returns source text, so the tool must read the lines itself.
- textDocument/documentSymbol returns DocumentSymbol[] (hierarchical, with a range enclosing the whole symbol and a selectionRange), SymbolInformation[] (flat, deprecated) or null. The enclosing range is what a tool can use to print just one function or class.
- workspace/symbol takes a query string. The spec asks servers to match it in a relaxed, case-insensitive, characters-in-order way. It matches symbol names, not plain-language descriptions. Since 3.17 a result may lack a range until workspaceSymbol/resolve, if the client advertises support.
- Positions are zero-based line and character. The default encoding is UTF-16, which servers must support; utf-8 and utf-32 are negotiated through general.positionEncodings (added in 3.17).
- initialize must be the first request and is sent only once. rootUri is deprecated in favour of workspaceFolders.
- Freshness: while a document is open the client owns its content and the server must not read it from disk. The spec prefers that the client, not the server, watches files and sends workspace/didChangeWatchedFiles (Created=1, Changed=2, Deleted=3).
- Claude Code has a read-only LSP tool (definition, references, type information, file and workspace symbols, implementations, call hierarchies). It is inactive until a code intelligence plugin is installed and the server binary is installed separately. For Python the plugin is pyright-lsp and the binary is pyright-langserver.
- Claude Code documentation states that in cloud sessions it does not start plugin language servers, so there is no LSP navigation there.
- Claude Code on macOS, Linux and WSL leaves the dedicated Grep and Glob tools out of the default tool set; Claude searches with find and grep through Bash. This fits the measured shell-only behaviour in part, but Read is a separate tool and the docs do not explain why it went unused.
- Claude Code plugins can ship executables in bin/, which are put on the Bash tool's PATH. This offers a lookup as a shell command, the channel the measured agents already used. It does not by itself make them call it.
- Custom servers are declared in .lsp.json or lspServers. Required fields are command and extensionToLanguage; unknown keys are rejected. requestTimeout defaults to 60000 ms (needs v2.1.288 or later), transport is always stdio in practice, and limits are 64 KiB for headers and 32 MiB for a body.
- Pyright's main-branch package.json shows version 1.1.415, MIT licence, Node >=14.0.0 and a pyright-langserver binary. Pyright's install page gives npm install -g pyright or pip install pyright (the pip package is community-maintained). Whether 1.1.415 is the latest published release was not checked.
- A pilot study (pyright and typescript-language-server, one minimal harness, mainly Claude Opus 4.8) reports: localization cost about +6% (Opus) and +118% (Sonnet 4.6) with LSP at equal success; semantic tools chosen in only 0 to 6% of localization cases; reference precision 1.00 against 0.76 for grep, with recall near 0.66.
- The same study reports rename pass@1 of 100% with grep, 67% with a location-only LSP and 83% when each reference's line was returned inline. It found a cost saving only for Haiku 4.5 (about -26%) and for Opus on a noisy TypeScript repo (about -12%).
- Licences: the protocol repository's License.txt is CC BY 4.0. Serena, an open LSP-based agent toolkit, is MIT for its SolidLSP component and GPL-3.0-or-later for the application.
- Non-Claude harness: OpenCode appears to have an experimental lsp tool enabled by OPENCODE_EXPERIMENTAL_LSP_TOOL=true, with LSP also needing to be turned on in config and pyright as the default Python server [uncertain: search summaries only; official pages were refused by the proxy].

**Recommendations**
- If LSP is used, keep it behind the tool's own command as an optional backend. Do not rely on an agent choosing a harness's LSP tool; under the measured shell-only behaviour it would probably not be called (an inference, not a measurement).
- Return source text with every hit (the referenced line, or the enclosing DocumentSymbol range under a stated size cap), never bare locations.
- Offer the lookup as a shell-callable command and, where a harness supports it, redirect whole-file reads to it. Verify that redirect separately per harness; LSP itself provides no such mechanism.
- Do not depend on a harness's built-in LSP for harness independence or for cloud use. Run your own client, or a non-LSP deterministic index.
- Own freshness: before each query compare file hashes or mtimes, send didChange, didClose or didChangeWatchedFiles for shell-made edits, and return an explicit stale or moved result rather than old line numbers.
- Never report 'no references' on an empty or first answer as proof. Wait for indexing to settle, label the answer possibly incomplete, and give a text-search fallback with a fixed not-found message.
- Negotiate the position encoding and test non-ASCII lines, including characters outside the Basic Multilingual Plane. Convert the protocol's zero-based lines to the one-based lines shown to agents.
- Filter results by your own path, gitignore and secrets rules; a language server does not enforce them.
- State language coverage as 'languages with a configured and installed server', with a defined fallback for all others. Pin the server version in any experiment.
- In the disproving experiment, compare grep alone, the lookup returning locations, and the lookup returning inline text, on fresh tasks. Count cost and success, and count how often the lookup was actually called.

**current version:** 3.18 (current); 3.19 is listed as upcoming

**api surface**
- initialize (general.positionEncodings, workspaceFolders; read the returned positionEncoding, provider capabilities and serverInfo)
- initialized, shutdown, exit [uncertain: lifecycle pages for these not opened]
- textDocument/didOpen; textDocument/didChange and textDocument/didClose [uncertain: didChange and didClose pages not opened, though the didOpen page mentions close]
- workspace/didChangeWatchedFiles
- workspace/symbol {query} and workspaceSymbol/resolve
- textDocument/documentSymbol {textDocument}
- textDocument/definition {textDocument, position}
- textDocument/references {textDocument, position, context.includeDeclaration}
- $/cancelRequest and handling of ContentModified
- Server: pip install pyright or npm install -g pyright; run the pyright-langserver binary (--stdio flag [uncertain: not on an opened page])
- Claude Code: /plugin install pyright-lsp@claude-plugins-official, or a plugin with .lsp.json (command, args, extensionToLanguage, requestTimeout, startupTimeout, initializationOptions, settings, diagnostics)
- Claude Code plugin bin/ directory for a shell-callable lookup command

**pitfalls**
- Claude Code cloud sessions do not start plugin language servers.
- Claude Code's plugin server starts the first time Claude edits a matching file, according to the code intelligence page. With a slow server, LSP calls can return 'is still starting'.
- The first references query after start may return only the declaration while indexing is unfinished; reported in Claude Code issue #76870 and related reports [uncertain: search summaries only, issue pages returned 403].
- Edits made outside the client, such as through the shell, can leave server state stale [uncertain: how a given server or harness handles this was not verified].
- Claude Code LSP results may be dropped or empty for files under gitignored directories, including worktrees (issues #76371 and #115987) [uncertain: search summaries only].
- The default position unit is UTF-16 code units, not bytes or characters; an offset past the line end is clamped to the line length.
- SymbolInformation is deprecated and flat, and clients must not infer hierarchy from it. rootUri is deprecated.
- Server capabilities are optional, so check each provider before calling.
- Location-only results can force extra reads and lowered rename success in the pilot study.
- In Claude Code, anything a server writes to stdout other than protocol messages disconnects it and counts as a crash. An unknown key in the config is rejected.
- The LSP evidence found is a small preprint pilot and vendor or blog tests. None measures this build's harness, model and Python repository.

*As of: 2026-12-24; LSP 3.18 (change log 3.18.0, printed 06/04/2026) and Claude Code documentation as served that day*

**Sources**
- [LSP official repository: specifications data file (current and upcoming versions)](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_data/specifications.yml) (official-docs) -- "title: 3.18 (Current)"
- [LSP 3.18 specification source (base protocol and change log)](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/specification.md) (official-docs) -- "3.18.0 (06/04/2026)"
- [LSP 3.18: textDocument/definition](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/language/definition.md) (official-docs) -- "Location | Location[] | LocationLink[] | null"
- [LSP 3.18: textDocument/references](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/language/references.md) (official-docs) -- "Location[] | null"
- [LSP 3.18: textDocument/documentSymbol](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/language/documentSymbol.md) (official-docs) -- "DocumentSymbol[] | SymbolInformation[] | null"
- [LSP 3.18: workspace/symbol](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/workspace/symbol.md) (official-docs) -- "interpreted in a *relaxed way*"
- [LSP 3.18: Position and position encoding](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/types/position.md) (official-docs) -- "Special values, like `-1` to denote the end of a line, are not supported."
- [LSP 3.18: initialize](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/general/initialize.md) (official-docs) -- "@deprecated in favour of `workspaceFolders`"
- [LSP 3.18: workspace/didChangeWatchedFiles](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/workspace/didChangeWatchedFiles.md) (official-docs) -- "this problem is better solved on the client side"
- [LSP 3.18: textDocument/didOpen](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/textDocument/didOpen.md) (official-docs) -- "the server must not try to read the document's content using the document's Uri"
- [LSP repository License.txt](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/License.txt) (repo) -- "Creative Commons Attribution 4.0 International Public License"
- [Claude Code docs: Code intelligence plugins](https://code.claude.com/docs/en/plugins/code-intelligence.md) (official-docs) -- "In cloud sessions, Claude Code doesn't start plugin language servers, so Claude gets no diagnostics or code navigation there."
- [Claude Code docs: Tools reference (LSP, Grep, Glob, Read behaviour)](https://code.claude.com/docs/en/tools-reference.md) (official-docs) -- "On macOS, Linux, and WSL, Claude Code leaves Glob and Grep out of the default tool set"
- [Claude Code docs: Add components to a plugin (LSP servers, executables)](https://code.claude.com/docs/en/plugins/components.md) (official-docs) -- "Files in `bin/` at the plugin root are on the `PATH` of the Bash tool's shell while the plugin is enabled"
- [Claude Code docs: Plugin manifest reference (lspServers fields)](https://code.claude.com/docs/en/plugins/manifest-reference.md) (official-docs) -- "Each server config is a strict object with these fields. An unknown key fails validation."
- [Pyright installation docs](https://raw.githubusercontent.com/microsoft/pyright/main/docs/installation.md) (official-docs) -- "npm install -g pyright"
- [Pyright npm package.json (version, licence, binaries)](https://raw.githubusercontent.com/microsoft/pyright/main/packages/pyright/package.json) (repo) -- "version 1.1.415; pyright-langserver: langserver.index.js; MIT"
- [lsp-vs-grep-token-study README (pilot study, preprint by Pengcheng Xu)](https://raw.githubusercontent.com/agentconnect-md/lsp-vs-grep-token-study/main/lsp-vs-grep-token-study/README.md) (repo) -- "Figures as returned by the fetch tool: localization cost about +6% (Opus 4.8) and +118% (Sonnet 4.6) at equal success; the authors call it a pilot."
- [Serena README (LSP-based agent toolkit, licences)](https://raw.githubusercontent.com/oraios/serena/main/README.md) (repo) -- "SolidLSP (src/solidlsp) is MIT; the Serena application is GPL-3.0-or-later"


### Official documentation: SCIP
*Find the OFFICIAL documentation for "SCIP": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

SCIP is an Apache-2.0 Protobuf index format with a small CLI, not a lookup tool or server; the current stable release is v0.10.0 (2026-09-03). A build on the measured Python repository would run scip-python 0.6.8 to produce index.scip, then read it with its own code (generated or official bindings) and write its own query, size-limit, not-found and freshness logic. The schema has no content hash and no incremental update, and scip-python sets definition body ranges only for some definitions (functions and classes in the code read), so SCIP can at most be an optional precise-symbol layer under Harnessify's lookup.

**Key findings**
- SCIP v0.10.0 is the latest version of Go module github.com/scip-code/scip, timestamped 2026-09-03T18:38:07Z by the Go module proxy. The npm TypeScript bindings @scip-code/scip are also 0.10.0 (Apache-2.0, depends on @bufbuild/protobuf ^2.11.0).
- The repository LICENSE at v0.10.0 is Apache-2.0.
- Install the CLI from the prebuilt binaries on the project's releases page, or clone github.com/scip-code/scip and run `go build ./cmd/scip`. The releases page itself returned HTTP 403, so asset names and supported platforms were not checked.
- CLI subcommands at v0.10.0: lint, print, snapshot, stats, test, expt-convert (marked EXPERIMENTAL), help. There is no subcommand for go-to-definition, find-references or search by name.
- Official bindings: Go and Rust have full bindings with utility functions; TypeScript and Haskell are auto-generated. The README tells other languages, which includes Python, to generate code from scip.proto.
- Schema: Index{metadata, documents, external_symbols}. Document{relative_path, occurrences, symbols, language, text (optional), position_encoding}. SymbolInformation{symbol, documentation, relationships, kind, display_name, signature_documentation, enclosing_symbol}.
- SymbolRole bit flags: Definition=1, Import=2, WriteAccess=4, ReadAccess=8, Generated=16, Test=32, ForwardDefinition=64.
- Ranges are 0-based and half-open. Typed fields single_line_range / multi_line_range (and typed enclosing equivalents) are absent from scip.proto at v0.8.0 and present at v0.9.0, where `range` and `enclosing_range` are deprecated. Typed fields take precedence when both are set.
- Symbol string grammar: `<scheme> <package> <descriptor>+` or `local <id>`, where the package is manager, name and version. Local symbols are valid only inside one Document.
- The schema has no content hash, checksum or delta-update field. Metadata must come first in the stream, and the Go bindings offer IndexVisitor.ParseStreaming for large indexes.
- scip-python: latest npm version 0.6.8 (published 2026-10-22, MIT per npm metadata). Needs Python 3.10+ and Node 16+. Install with `npm install -g @sourcegraph/scip-python`, then run `scip-python index . --project-name=NAME` with the virtual environment active.
- scip-typescript: npm 0.6.2 (published 2026-11-10, Apache-2.0). The npm manifest requires Node >=22.23.4, and the README says Node v22 or v24. Commands: `scip-typescript index`, or `index --infer-tsconfig` for JavaScript without a tsconfig.json.
- expt-convert writes SQLite tables documents, chunks, global_symbols, mentions and defn_enclosing_ranges, with B-tree indexes. Occurrences are zstd-compressed Protobuf blobs in chunks of about 200, split on line boundaries. It recreates the database on every run.
- Rust crate release dates for earlier versions, seen only in a search summary: 0.7.0 2026-03-24, 0.8.0 2026-06-02, 0.9.0 2026-06-29 [uncertain].

**Recommendations**
- Treat SCIP as an optional index input behind Harnessify's own lookup, not as the tool the agent calls. The plan must define inputs, outputs, size limits and not-found text itself, because SCIP defines none of these.
- If SCIP is used for the measured Python repository, pin scip-python 0.6.8 and the SCIP schema/bindings at v0.10.0. Record both versions in the index metadata or next to it.
- Accept both the deprecated `range`/`enclosing_range` and the typed fields. Generate any Python bindings from the v0.10.0 scip.proto, so typed fields are not silently left unread.
- Convert 0-based, half-open ranges to the 1-based, inclusive line numbers that shell readers use, and test the off-by-one boundaries. Honour position_encoding before slicing by character.
- Build freshness outside SCIP: store a content hash per indexed file, compare it at query time, and return an explicit stale result on mismatch. Price a full re-index after edits, since neither the format nor expt-convert updates in place.
- Provide a fallback span finder (for example Python's ast module or tree-sitter) where a definition has no enclosing range. Never return a guessed body.
- After indexing, check that the index's document count matches the tracked .py files and fail the build step on a shortfall. Do not rely on exit status alone.
- Do not build on `scip expt-convert` (experimental) or parse non-JSON `scip print` output. Use the bindings, or `print --json` for debugging.
- Apply Harnessify's own ignore and secret filter to index inputs and outputs. Do not assume the indexer skips git-ignored files; this was not documented in anything read.
- Run indexing outside the agent turn, because scip-python inspects the active Python environment for packages. Its --environment=<file> option supplies the package list and skips pip detection.
- In the plan, state no Big O figure as coming from SCIP. The documents read give none, so build, update and query costs must be stated for Harnessify's own structures.

**current version:** SCIP v0.10.0 (2026-09-03). Indexers are versioned separately: scip-python 0.6.8, scip-typescript 0.6.2.

**api surface**
- npm install -g @sourcegraph/scip-python
- scip-python index . --project-name=<name> [--project-version=<v>] [--target-only=<dir>] [--project-namespace=<prefix>] [--environment=<json>]  (writes the SCIP index; virtual environment active)
- NODE_OPTIONS="--max-old-space-size=8192"  (scip-python out-of-memory remedy)
- scip stats --from index.scip [--project-root <dir>]
- scip lint index.scip
- scip print --json index.scip  (debugging only)
- scip snapshot --from index.scip --to <dir>  /  scip test --from index.scip  (golden tests)
- scip.proto messages: Index, Metadata, Document, Occurrence, SymbolInformation, Relationship, SymbolRole, PositionEncoding
- Occurrence fields: symbol, symbol_roles, single_line_range | multi_line_range | range (deprecated), single_line_enclosing_range | multi_line_enclosing_range | enclosing_range (deprecated)
- Go bindings (only if written in Go): github.com/scip-code/scip/bindings/go/scip: ParseSymbol, IndexVisitor.ParseStreaming
- TypeScript bindings (only if written in TS): @scip-code/scip 0.10.0
- scip-typescript index [--infer-tsconfig] [--no-global-caches]  (only for TS/JS repositories)

**pitfalls**
- Module and repo moved: the old Go module github.com/sourcegraph/scip shows v0.6.1 (2025-10-27), while current releases are under github.com/scip-code/scip. The indexers' README and source were still reachable under sourcegraph/.
- v0.9.0 added typed range fields and deprecated `range`/`enclosing_range`. A reader built on v0.8.0 or older bindings will not see typed ranges, and a reader of typed fields only will miss output from scip-python, whose visitor code still writes the deprecated `range`.
- scip-python sets enclosing_range only where a declaration is passed in (function and class definitions in the code read). Module, parameter and variable definitions have no body span. The file was read through a summarising fetch, so check this against a real index.
- Lines and characters are 0-based and half-open. The character unit depends on position_encoding; UTF-32 is suggested for Python indexers and UTF-16 for JavaScript/TypeScript.
- No incremental indexing is described in the format, and no content hashes exist, so a saved index goes stale silently after an edit.
- scip-python 0.6.1 should not be used and 0.6.2 has macOS problems; the changelog says to use 0.6.3 or later.
- scip-python is a fork of pyright supporting Python 3.10+, with pip as the primary environment method. Large repositories can run out of memory.
- A third-party fork (kernoio/scip-python) reports that upstream can silently skip files evicted under memory pressure and still exit 0 [uncertain]. The official README says its pyright changes include not discarding indexed files under high memory use, so verify by counting documents.
- An upstream issue (#228) reports a pyright stack overflow aborting indexing on scikit-learn 1.8, worked around by excluding files [uncertain].
- `scip expt-convert` is experimental and rebuilds the SQLite database from scratch. Its converter never fills the signature or relationships columns.
- scip-typescript 0.6.2 needs a recent Node (manifest >=22.23.4), so older Node 22 installs do not meet it.
- The CHANGELOG and releases page could not be opened, so breaking changes in 0.7.0 to 0.10.0 beyond the range-field change found by comparing schemas are unverified [uncertain].

*As of: 2026-12-24. SCIP v0.10.0 (2026-09-03); scip-python 0.6.8 (2026-10-22); scip-typescript 0.6.2 (2026-11-10).*

**Sources**
- [Go module proxy: github.com/scip-code/scip @latest](https://proxy.golang.org/github.com/scip-code/scip/@latest) (other) -- ""Version": "v0.10.0", "Time": "2026-09-03T18:38:07Z""
- [SCIP README](https://raw.githubusercontent.com/scip-code/scip/main/README.md) (official-docs) -- "go build ./cmd/scip"
- [SCIP CLI reference (v0.10.0)](https://raw.githubusercontent.com/scip-code/scip/v0.10.0/docs/CLI.md) (official-docs) -- "The TTY output may change over time. Do not rely on non-JSON output in scripts."
- [scip.proto (v0.10.0)](https://raw.githubusercontent.com/scip-code/scip/v0.10.0/scip.proto) (official-docs) -- "New producers SHOULD set `typed_range`"
- [scip.proto (v0.9.0)](https://raw.githubusercontent.com/scip-code/scip/v0.9.0/scip.proto) (repo) -- "Occurrence has single_line_range (8) and multi_line_range (9) in the typed_range oneof (paraphrase of the schema)"
- [scip.proto (v0.8.0)](https://raw.githubusercontent.com/scip-code/scip/v0.8.0/scip.proto) (repo) -- "Occurrence range is `repeated int32`; no typed range fields (paraphrase of the schema)"
- [SCIP LICENSE (v0.10.0)](https://raw.githubusercontent.com/scip-code/scip/v0.10.0/LICENSE) (repo) -- "Apache License Version 2.0, January 2004"
- [SCIP CLI convert.go (v0.10.0)](https://raw.githubusercontent.com/scip-code/scip/v0.10.0/cmd/scip/convert.go) (repo) -- "Tables documents, chunks, global_symbols, mentions, defn_enclosing_ranges (summary of createSQLiteDatabase)"
- [Go Packages: scip-code/scip Go bindings](https://pkg.go.dev/github.com/scip-code/scip/bindings/go/scip) (official-docs) -- "IndexVisitor.ParseStreaming reads an index from an io.Reader (paraphrase)"
- [Go Packages: old module github.com/sourcegraph/scip](https://pkg.go.dev/github.com/sourcegraph/scip) (other) -- "v0.6.1, published Oct 27, 2025"
- [npm registry: @scip-code/scip](https://registry.npmjs.org/@scip-code/scip/latest) (other) -- "version 0.10.0, license Apache-2.0"
- [scip-python README](https://raw.githubusercontent.com/sourcegraph/scip-python/scip/README.md) (official-docs) -- "scip-python index . --project-name=$MY_PROJECT"
- [scip-python CHANGELOG](https://raw.githubusercontent.com/sourcegraph/scip-python/scip/packages/pyright-scip/CHANGELOG.md) (repo) -- "0.6.3 fixes a v0.6.1 bug that produced SCIP indexes with 0 documents on macOS (paraphrase)"
- [scip-python treeVisitor.ts](https://raw.githubusercontent.com/sourcegraph/scip-python/scip/packages/pyright-scip/src/treeVisitor.ts) (repo) -- "range: [0, 0, 0]"
- [npm registry: @sourcegraph/scip-python](https://registry.npmjs.org/@sourcegraph/scip-python/latest) (other) -- "version 0.6.8, license MIT"
- [npm registry: @sourcegraph/scip-python (publish times)](https://registry.npmjs.org/@sourcegraph/scip-python) (other) -- "0.6.8 published 2026-10-22T07:07:09.715Z"
- [scip-typescript README](https://raw.githubusercontent.com/sourcegraph/scip-typescript/main/README.md) (official-docs) -- "scip-typescript index --infer-tsconfig"
- [npm registry: @sourcegraph/scip-typescript latest](https://registry.npmjs.org/@sourcegraph/scip-typescript/latest) (other) -- "Node.js >=22.23.4; version 0.6.2; Apache-2.0"
- [npm registry: @sourcegraph/scip-typescript (publish times)](https://registry.npmjs.org/@sourcegraph/scip-typescript) (other) -- "0.6.2 published 2026-11-10T13:35:01.615Z"


### Official documentation: Zoekt
*Find the OFFICIAL documentation for "Zoekt": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

Zoekt is an Apache-2.0, deterministic trigram and regex code search engine written in Go. It has no tagged semver release in the versions list; the newest version listed is the pseudo-version v0.0.0-20261221125438-5405482efa87 (21 Dec 2026). For this build it could serve as an optional lexical backend or as prior art, through the `zoekt-git-index` and `zoekt` command lines with no server. It indexes committed content rather than an agent's uncommitted edits, its CLI prints nothing and sets no result limit of its own, and its documentation pages that I read give no Big O analysis and no evidence about agent cost.

**Key findings**
- Version (pkg.go.dev, read 2026-12-24): the newest listed is v0.0.0-20261221125438-5405482efa87 (21 Dec 2026), and the previous one is v0.0.0-20261211025200-273b279f1963 (11 Dec 2026). No vX.Y.Z release is listed, so pin a pseudo-version or commit.
- Licence: Apache-2.0. The module is github.com/sourcegraph/zoekt. The README says this repository has been the maintained source since its 2017 fork from google/zoekt.
- go.mod on main declares `go 1.26.0` and toolchain go1.27.3.
- Install is by `go install github.com/sourcegraph/zoekt/cmd/<name>@latest` for zoekt-git-index, zoekt-index, zoekt, zoekt-webserver and zoekt-local-sync. A container image is at ghcr.io/sourcegraph/zoekt.
- `zoekt-git-index` defaults: -branches HEAD, -prefix refs/heads/, -incremental true, -delta false, -delta_threshold 0, -submodules true. It reads git commits, trees and blobs, so uncommitted and untracked files are not indexed (inferred from the source; not run).
- `zoekt-index` walks a directory and skips only .git, .hg and .svn by default, plus matches from .sourcegraph/ignore. It does not read .gitignore.
- Builder defaults: SizeMax 2 MiB, TrigramMax 20000, ShardMax 100 MiB, Parallelism 4. Flags include -file_limit, -max_trigram_count, -shard_limit, -large_file, -require_ctags, -disable_ctags and -index.
- Content containing a NUL byte is skipped as binary. Files over the size or trigram limits are also skipped. A skipped document keeps its name, but its content is dropped.
- Symbols need Universal ctags, found through CTAGS_COMMAND or SCIP_CTAGS_COMMAND, or as `universal-ctags` or `scip-ctags` on PATH. Without it, symbol parsing is skipped and the build continues unless -require_ctags is set.
- The `zoekt` CLI defaults to -index_dir $HOME/.zoekt. Its flags include -r, -l, -jsonl, -sym (described as experimental), -shard and -v. Match lines print as `[repo/]file:line:text`.
- `zoekt` exit codes: 0 when the search completes, even with zero matches (nothing on stdout); 2 when the pattern is missing; 1 on fatal errors, including query parse errors.
- The `zoekt` CLI passes only DebugScore in SearchOptions and prints every match returned.
- SearchOptions includes ShardMaxMatchCount, TotalMaxMatchCount, MaxDocDisplayCount, MaxMatchDisplayCount, NumContextLines, MaxWallTime, ChunkMatches (experimental) and UseBM25Scoring (experimental).
- FileMatch carries FileName, Repository, Version (commit hash), Language, Branches, Checksum, Score and LineMatches or ChunkMatches. The Version field can be used to detect stale evidence (this use is my suggestion).
- Query language: space means AND, `or` is an operator, `and` is a literal search term, and `-` negates. Fields include file:, repo:, content:, lang:, sym:, branch:, case:, regex: and type:. Text is parsed as Go regular expressions.
- The design document puts index size at about 3x the corpus (2x offsets, 1x content) and RAM for positional-trigram search at about 1.2x the corpus. Offsets are uint32, so a shard must stay under 4 GB. The document gives no formal Big O.
- Server API: `zoekt-webserver -rpc` exposes POST /api/search with JSON such as {"Q":"needle"}, plus /api/list. A gRPC API also exists. Defaults are -listen :6070, -rpc false and -html true. The webserver source read shows no authentication.

**Recommendations**
- Do not make Zoekt a required dependency for the first disproving experiment. For one repository of modest size, compare against ripgrep or a small in-process index first (my judgement, not a measurement).
- If Zoekt is used, call the CLI or Go library from a thin wrapper and skip the webserver. The wrapper should set its own match, file and byte caps, and define its own exact 'nothing found' text.
- The wrapper must check that an index exists for the current commit before searching. An empty index directory returns no results rather than an error, which would look like a true 'no match'.
- Handle freshness outside Zoekt: scan changed and untracked files (from git status) directly, merge them over the index hits, and drop index hits for modified or deleted paths.
- Prefer zoekt-git-index over zoekt-index so that untracked git-ignored secrets stay out. Still test for committed secrets, because the index stores original content. Protect the index directory, and keep it outside the repository.
- For secret tests, plant a git-ignored .env and a committed fake key, then check what each indexer returns.
- If delta builds are wanted, pass -submodules=false with -delta, and test that the log shows no fallback to a full build.
- Treat symbol search as optional. Check at build time that ctags is present (or use -require_ctags), and state what happens without it. Universal ctags is a separate project; its GPL-2.0 licence is [uncertain] and needs checking before the spec lists it.
- Escape agent-supplied literals before building a query, so that code such as `foo(` does not become a regex parse error.
- Label any Big O, token-saving or cost figure for a Zoekt design as a model or estimate. The Zoekt pages read supply neither.

**current version:** v0.0.0-20261221125438-5405482efa87 (21 Dec 2026), a Go pseudo-version; no tagged semver release is listed

**api surface**
- go install github.com/sourcegraph/zoekt/cmd/zoekt-git-index@<pinned version> (the README shows @latest)
- go install github.com/sourcegraph/zoekt/cmd/zoekt@<pinned version>
- zoekt-git-index -index <dir> [-branches HEAD] [-incremental=true] [-delta -submodules=false] [-file_limit N] [-require_ctags] <repo>
- zoekt-index -index <dir> [-ignore_dirs .git,.hg,.svn] <directory> (only for non-git trees; does not honour .gitignore)
- zoekt -index_dir <dir> [-r] [-l] [-jsonl] [-sym] [-v] '<query>'
- Query atoms: file:, content:, lang:, sym:, case:yes|no|auto, regex:, type:filematch|filename|repo, or, -negation, parentheses
- Ignore file: .sourcegraph/ignore (one glob per line, # for comments)
- Environment: CTAGS_COMMAND, SCIP_CTAGS_COMMAND
- Optional server, not recommended here: zoekt-webserver -rpc -index <dir> -listen 127.0.0.1:6070; POST /api/search {"Q":...,"Opts":{...}}; POST /api/list
- Go library: zoekt.SearchOptions{TotalMaxMatchCount, MaxDocDisplayCount, MaxMatchDisplayCount, NumContextLines, ChunkMatches} with search.NewDirectorySearcher(dir)

**pitfalls**
- From source reading, not a test run: -submodules defaults to true, and delta builds return an error whenever it is set. A plain `-delta` run therefore logs a warning and does a full build.
- Delta builds also fall back to a full build when there is no prior index, the branch set or index options change, .sourcegraph/ignore changes, or the repository is in a compound shard.
- Delta builds tombstone changed files and do not delete old shards. With -delta_threshold 0, there is no shard-count fallback.
- The index reflects commits only. An agent that has just edited a file will get old content and line numbers.
- No matches gives empty output and exit 0, and an empty index does the same. The behaviour with a missing index directory was not verified.
- Shards that fail to load are logged and skipped, so results can be partial. Crashed shards are reported in the result's Crashes count.
- CLI output has no cap set by the CLI itself, so a broad query can print a very large result into the agent's context.
- Unknown lang: values match nothing without raising an error. Invalid regex raises an error.
- Missing ctags silently removes symbol data, which weakens sym: queries and ranking.
- zoekt-index will index .env files, dependency folders and other git-ignored files unless they are excluded.
- The webserver listens on :6070 (all interfaces) by default, and its source shows no authentication.
- The pkg.go.dev page for the `index` package says it is not considered part of the public API, so library use may break between pseudo-versions.
- The builder is in `index/`; the pkg.go.dev page for the old `build` package path returned 404. When it moved, and whether this broke callers within 2023-2026, is [uncertain].
- No changelog or commit history could be read (github.com and api.github.com returned 403), so the list of breaking changes for 2023-2026 is incomplete [uncertain].

*As of: 2026-12-24 (newest listed version v0.0.0-20261221125438-5405482efa87, 21 Dec 2026; source files read from the main branch; some pkg.go.dev subpackage pages showed the 11 Dec 2026 version)*

**Sources**
- [Zoekt README (main)](https://raw.githubusercontent.com/sourcegraph/zoekt/main/README.md) (official-docs) -- "symbol information is a key signal in ranking search results"
- [Zoekt design document](https://raw.githubusercontent.com/sourcegraph/zoekt/main/doc/design.md) (official-docs) -- "Empirically, it is about 3x the corpus size, composed of 2x (offsets), and 1x (original content)."
- [Zoekt query syntax](https://raw.githubusercontent.com/sourcegraph/zoekt/main/doc/query_syntax.md) (official-docs) -- "The word `and` is not an operator; it is interpreted as a search term."
- [Zoekt JSON API](https://raw.githubusercontent.com/sourcegraph/zoekt/main/doc/json-api.md) (official-docs) -- "When running `zoekt-webserver` with the `-rpc` option there will be a JSON HTTP API available for searches at `/api/search`"
- [Zoekt ctags documentation](https://raw.githubusercontent.com/sourcegraph/zoekt/main/doc/ctags.md) (official-docs) -- "strongly recommended"
- [pkg.go.dev: zoekt versions](https://pkg.go.dev/github.com/sourcegraph/zoekt?tab=versions) (official-docs) -- "v0.0.0-20261221125438-5405482efa87, Dec 21, 2026"
- [pkg.go.dev: zoekt/index package](https://pkg.go.dev/github.com/sourcegraph/zoekt/index) (official-docs) -- "is not considered part of the public API"
- [pkg.go.dev: zoekt/gitindex Options](https://pkg.go.dev/github.com/sourcegraph/zoekt/gitindex) (official-docs) -- "If set, follow submodule links. This requires RepoCacheDir to be set."
- [cmd/zoekt-git-index/main.go](https://raw.githubusercontent.com/sourcegraph/zoekt/main/cmd/zoekt-git-index/main.go) (repo) -- "if set to false, do not recurse into submodules"
- [gitindex/index.go](https://raw.githubusercontent.com/sourcegraph/zoekt/main/gitindex/index.go) (repo) -- "delta builds currently don't support submodule indexing"
- [cmd/zoekt-index/main.go](https://raw.githubusercontent.com/sourcegraph/zoekt/main/cmd/zoekt-index/main.go) (repo) -- ".git,.hg,.svn"
- [ignore/ignore.go](https://raw.githubusercontent.com/sourcegraph/zoekt/main/ignore/ignore.go) (repo) -- ".sourcegraph/ignore"
- [index/builder.go](https://raw.githubusercontent.com/sourcegraph/zoekt/main/index/builder.go) (repo) -- "SizeMax 2<<20; ShardMax 100<<20; TrigramMax 20000"
- [index/shard_builder.go](https://raw.githubusercontent.com/sourcegraph/zoekt/main/index/shard_builder.go) (repo) -- "if index := bytes.IndexByte(content, 0); index >= 0 {"
- [internal/ctags/parser.go](https://raw.githubusercontent.com/sourcegraph/zoekt/main/internal/ctags/parser.go) (repo) -- "This happens if CTagsMustSucceed is false and we didn't find the binary."
- [cmd/zoekt/main.go](https://raw.githubusercontent.com/sourcegraph/zoekt/main/cmd/zoekt/main.go) (repo) -- "fmt.Printf("%s%s:%d:%s%s\n", r, f.FileName, m.LineNumber, l, addTabIfNonEmpty(f.Debug))"
- [api.go (SearchOptions, FileMatch, Stats)](https://raw.githubusercontent.com/sourcegraph/zoekt/main/api.go) (repo) -- "TotalMaxMatchCount; MaxDocDisplayCount; MaxMatchDisplayCount"
- [search/shards.go](https://raw.githubusercontent.com/sourcegraph/zoekt/main/search/shards.go) (repo) -- "If there's nothing to load, we exit early here, but we want to mark ourselves as ready."
- [query/parse.go](https://raw.githubusercontent.com/sourcegraph/zoekt/main/query/parse.go) (repo) -- "the sym: atom must have an argument"
- [cmd/zoekt-webserver/main.go](https://raw.githubusercontent.com/sourcegraph/zoekt/main/cmd/zoekt-webserver/main.go) (repo) -- ":6070"
- [go.mod](https://raw.githubusercontent.com/sourcegraph/zoekt/main/go.mod) (repo) -- "go 1.26.0"
- [LICENSE](https://raw.githubusercontent.com/sourcegraph/zoekt/main/LICENSE) (repo) -- "Apache License, Version 2.0, January 2004"


### Official documentation: ripgrep
*Find the OFFICIAL documentation for "ripgrep": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

The current stable ripgrep is 16.0.0 (2026-11-22), dual-licensed MIT or Unlicense. It is a standalone `rg` binary with nothing to enable and no index, so a deterministic lookup tool can run it as a subprocess and read `--json` output, with no model involved. The wrapper must neutralise user config, stdin auto-detection, nondeterministic result order and the ways ignore rules are bypassed (explicit paths and `-g` globs). ripgrep does no secret detection and has no total output cap, so the build has to supply both.

**Key findings**
- Version: 16.0.0, dated 2026-11-22. Earlier releases in range: 15.2.0 (2026-07-15), 15.1.0 (2025-10-22), 15.0.0 (2025-10-15), 14.1.1 (2024-09-08), 14.1.0 (2024-01-06), 14.0.0 (2023-11-26).
- Licence: MIT OR Unlicense.
- Install: `brew install ripgrep`, `apt-get install ripgrep`, `dnf install ripgrep`, `pacman -S ripgrep`, `choco install ripgrep`, `scoop install ripgrep`, `winget install BurntSushi.ripgrep.MSVC`, `cargo install ripgrep`, or prebuilt Windows, macOS and Linux archives from GitHub releases. Distro packages may be older than the release.
- Building from source: the stated minimum supported Rust version is 1.96.0.
- 16.0.0 adds `--in`/`--in0` (file list read from a file), `-G/--glob-not`, `--max-bytes` (per-file byte limit) and the `RIPGREP_THREADS` environment variable. Its changelog lists no breaking-change section.
- 16.0.0 behaviour changes: `--json` now reports multiple matches in multiline mode, control codes are removed from output paths, compressed files are detected by content, and ignore-file parsing changed (invalid UTF-8 lines, trailing spaces, a lone `!`).
- 14.0.0 has one breaking change: `-A`/`-B` now only partially override `-C`. 15.x lists none, but 15.0.0 fixes several gitignore bugs, including rules inherited from parent directories.
- Default filtering: skips paths ignored by .gitignore, .ignore or .rgignore, hidden files, binary files (NUL byte) and symlinks. .rgignore outranks .ignore, which outranks .gitignore. `-uuu` turns filtering off.
- Exit status: 0 means a match and no error; 1 means no match and no error; 2 means an error, such as bad regex syntax or an unreadable file. With `-q`, a match returns 0 even if errors occurred.
- `--json` emits JSON Lines messages of type begin, match, context, end and summary. Match data has path, lines, line_number, absolute_offset and submatches (match, start, end). Non-UTF-8 data appears as base64 under `bytes` instead of `text`. Offsets are byte offsets, and submatch offsets are relative to `lines`.
- `--json` cannot be combined with `--files`, `--count` or `-l`, and it implicitly enables `--stats`.
- The default engine is Rust regex, with no look-around or backreferences. The regex crate documents O(m*n) worst case for a single find and O(m*n^2) for iterating all matches (m = pattern size, n = haystack length). The ripgrep man page describes the engine as linear time.
- There is no index: build cost is zero, update cost is zero, and each query scans the files that pass filtering. Treating query cost as roughly linear in bytes searched is an inference from the regex bounds and line-oriented search, not a documented ripgrep guarantee. Results reflect file contents at the moment each file is read.
- Result order is not stable under the default parallel search. `--sort path` makes it stable but forces a single thread. It orders entries directory by directory, so it is not the same as sorting full path strings.

**Recommendations**
- Base search invocation: `rg --no-config --json --sort path --no-require-git --no-mmap --max-filesize <limit> --max-count <n> -e <pattern> ./`, with `-F` added for literal lookups. Spawn it with an argument array (no shell) and stdin closed or set to null.
- Require rg >= 15.0.0 because of its gitignore fixes (this floor is a judgement, not an upstream statement). Pin and record the exact version used in the experiment and benchmarks from `rg --version`. Do not depend on 16.0-only flags (`--in`, `--max-bytes`, `-G`) unless the floor is raised to 16.0.0.
- Never pass an agent-supplied file path straight to rg, because explicit paths override ignore and glob rules. Check it against the file list from `rg --no-config --no-require-git --files ./` first, then search.
- Never pass agent-supplied or positive globs to `-g`, because `-g` overrides all ignore logic. Filter the allowed file list in your own code. Do not offer `-u`, `--no-ignore*`, `--hidden`, `-a`, `-L`, `--pre`, `-z` or `-P` through the tool.
- Add your own secret deny-list and content redaction. ripgrep only applies ignore, hidden and binary rules, so a secret in a tracked, non-ignored file is returned.
- If hidden files such as CI config are needed, add `--hidden` only together with `-g '!.git'` and the secret deny-list, and test that .env stays excluded.
- Enforce a total result and byte cap in the wrapper, since `--max-count` is per file. Sort before truncating, and state what was cut. If single-threaded `--sort path` is too slow, drop it, collect everything, and sort by (path, line) in the wrapper.
- Map exit codes to fixed text: 1 returns the tool's exact 'nothing found' string; 2 returns an error, never 'nothing found', while keeping any matches already received and marking them partial. Decide on exit status, not on empty stdout.
- Tests to write: `.env` ignored and unignored; an ignored file requested by path; a directory without .git; a `!.env` line in .ignore; a pattern starting with `-`; a non-UTF-8 line; a very long line; a piped open stdin; identical output over repeated runs.
- Run benchmarks with a clean HOME and record any parent, global or .git/info/exclude ignore files, since these change which files are searched between machines.
- In the spec, state complexity as: build none, update none, query = scan of eligible bytes, with the documented O(m*n^2) worst case for iterating matches.

**current version:** 16.0.0 (2026-11-22)

**api surface**
- `rg --version`: check the version floor at start-up and record it
- `rg --no-config --no-require-git --sort path --files ./`: list of eligible files (the allow-list for requested paths)
- `rg --no-config --no-require-git --json --sort path --no-mmap --max-filesize <NUM[K|M|G]> --max-count <n> -e <pattern> ./`: regex search
- `-F/--fixed-strings`: literal search
- `-e/--regexp <pattern>`: pass the pattern safely, repeatable
- `--max-count <n>` (`-m`): matching lines per file, not a total
- `--max-filesize <NUM>`: skip larger files during traversal
- `-g '!<glob>'`: fixed exclusions only, set by the tool, never by the agent
- `--json` messages: begin, match, context, end, summary
- Exit codes: 0 match, 1 no match, 2 error

**pitfalls**
- With no path argument and a non-terminal stdin, rg may search stdin instead of the directory, so a subprocess can return nothing or wait for input. Pass `./` and close stdin.
- Explicitly named file paths override ignore and glob rules, so an ignored secrets file is searched if named.
- `-g` overrides all ignore logic, so a positive glob can pull in gitignored files.
- Outside a git repository .gitignore is not applied unless `--no-require-git` is set.
- A `!` whitelist line in an ignore file can bring a hidden file such as .env back into the search. `--hidden` also searches .git.
- Ignored but tracked files are skipped, so rg's file set can differ from git's.
- RIPGREP_CONFIG_PATH silently prepends arguments to every run, including ones such as `--pre` that execute a program. Always pass `--no-config`.
- `--pre` spawns a process per file, and `-z` calls external decompression binaries found on PATH.
- With default settings rg can abort if a file is truncated while being searched (an agent editing files). `--no-mmap` avoids this.
- Parallel output order varies between runs, and `--sort path` costs parallelism.
- `--max-count` limits each file only; total output is unbounded, and very long lines use a lot of memory. Whether `--max-columns` shortens lines in `--json` output was not verified [uncertain], so truncate in the wrapper.
- Passing `./` may prefix returned paths with `./` [uncertain]; normalise paths and cover this in a test.
- JSON offsets are byte offsets, not character offsets, and non-UTF-8 content arrives base64 encoded under `bytes`.
- Pattern syntax is not PCRE: look-around and backreferences fail with exit 2. `-P` depends on how the binary was built.
- Upgrading to 16.0.0 can change results through its ignore-parsing and multiline `--json` fixes, so do not mix versions between benchmark arms.

*As of: 2026-12-24; ripgrep 16.0.0 (released 2026-11-22). Flag documentation was read from the repository's master and 16.0.0 files; regex complexity from rust-lang/regex master.*

**Sources**
- [ripgrep CHANGELOG (tag 16.0.0)](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/CHANGELOG.md) (official-docs) -- "--json should emit multiple matches in multiline mode."
- [ripgrep CHANGELOG (master), 14.x to 16.x](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/CHANGELOG.md) (official-docs) -- "--json should emit multiple matches in multiline mode."
- [ripgrep README (tag 16.0.0): installation, MSRV, licence](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/README.md) (official-docs) -- "Archives of precompiled binaries for ripgrep are available for Windows, macOS and Linux."
- [ripgrep User Guide](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/GUIDE.md) (official-docs) -- "only applies to files searched by ripgrep as a result of recursive directory traversal"
- [rg(1) man page template (tag 16.0.0): stdin detection, explicit paths](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/crates/core/flags/doc/template.rg.1) (official-docs) -- "File paths specified explicitly on the command line override glob and ignore rules."
- [rg(1) man page template (master): exit status, filtering, config, caveats](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/crates/core/flags/doc/template.rg.1) (official-docs) -- "as faithfully as possible"
- [ripgrep flag definitions (master): --glob, --json, --max-count, --no-require-git, --no-config](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/crates/core/flags/defs.rs) (official-docs) -- "This always overrides any other ignore logic."
- [ripgrep flag definitions (tag 16.0.0): --sort, --pre, --search-zip, --stats](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/crates/core/flags/defs.rs) (official-docs) -- "Sorting results currently always forces ripgrep to abandon parallelism and run in a single thread."
- [ripgrep FAQ](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/FAQ.md) (official-docs) -- "the only way to make the order of results consistent is to ask ripgrep to sort the output."
- [ripgrep JSON printer source](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/crates/printer/src/json.rs) (repo) -- "absolute_offset"
- [Rust regex crate documentation source (complexity and untrusted input)](https://raw.githubusercontent.com/rust-lang/regex/master/src/lib.rs) (official-docs) -- "O(m * n)"


### Official documentation: git grep and git ls-files
*Find the OFFICIAL documentation for "git grep and git ls-files": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

`git grep` and `git ls-files` are built into Git, so nothing needs enabling, and they can serve as this build's plain, model-free file inventory and exact-text search. I read the official documentation source at tag v2.56.1, because git-scm.com refused the connection. The main limits are that results need your own size caps, the default search covers only tracked files, `ls-files` object names describe the index rather than edited files, and `-m` and `--format` need Git 2.38 or later.

**Key findings**
- `git grep` searches tracked files in the working tree by default. `--cached` searches index blobs, `<tree>` searches a given tree, `--untracked` adds untracked files, and `--no-index` searches files Git does not manage.
- Ignore rules: standard excludes are on by default when the index is used and off by default with `--no-index` (builtin/grep.c). `--[no-]exclude-standard` cannot be used when searching tracked contents only. A tracked file is searched even if it holds a secret.
- `git grep` exit status is `ret = !hit`: 0 for a match, 1 for no match. `die` exits 128 and `usage` exits 129. The git-grep page has no exit-status section; exit behaviour appears there only under `-q` and `-m`.
- `git grep` pattern modes are basic regex (default), `-E`, `-F` and `-P`; `-P` support is a compile-time option. `-e` is required for patterns that start with `-`.
- With `-z -n --column`, a match line is `path NUL line NUL column NUL text LF`. With `-l`, each path ends in NUL. The message `Binary file <name> matches` does not use NUL separators.
- `--column` is the 1-indexed byte offset of the first match, not a character offset.
- `-m/--max-count` limits matches per file: -1 is unlimited (default) and 0 exits at once with non-zero status. It and `git ls-files --format` arrived in Git 2.38.0.
- Ubuntu 22.04 ships Git 2.34.1, which predates both `-m` and `ls-files --format`.
- `--textconv` is off by default for `git grep`. The threads default is one per logical core when `grep.threads` is unset or 0.
- In the working-tree search, skip-worktree entries and symlinks are skipped. Entries marked assume-unchanged (CE_VALID) are searched from the index blob, so local edits to them are not seen.
- `git ls-files` shows tracked files by default. `-o` shows untracked, `-m` modified, `-d` deleted, `-i` ignored (needs `-c` or `-o` plus an exclude option), `-s` gives mode, object name, stage and path, and `-z` ends records with NUL and disables path quoting.
- `ls-files --format` cannot be combined with `-s`, `-o`, `-k`, `-t`, `--resolve-undo` or `--eol`. `--error-unmatch` returns 1 if a named file is not in the index.
- Config that can change behaviour or output includes `grep.lineNumber`, `grep.column`, `grep.patternType`, `grep.extendedRegexp`, `grep.fullName`, `grep.threads`, `grep.fallbackToNoIndex`, `submodule.recurse`, color settings and `core.quotePath`.
- Git 3.0 has no planned release date. Its planned changes include SHA-256 and reftable as defaults for new repositories, mandatory Rust in the build, and `safe.bareRepository=explicit`. The breaking-changes document lists nothing for `git grep` or `git ls-files`.
- The 2.56.0 release notes include a fix for out-of-bounds access with a negative pathspec and have no `ls-files` entry. 2.56.1 is a security release covering six CVEs; the fixes as described in the 2.50.2 notes do not concern grep or ls-files.
- Install: `sudo apt install git-all` (Debian/Ubuntu) or `sudo dnf install git-all` (Fedora/RHEL). On macOS, running `git --version` prompts for the Xcode Command Line Tools. Windows uses the download from git-scm.com/download/win.

**Recommendations**
- Always pass the output and matching flags explicitly (`-F` or `-E`, `-n`, `--column`, `--no-color`, `--full-name`, `-z`, `--no-recurse-submodules`), so user or repository config cannot change the result shape.
- Call git with an argument array and no shell. Pass the pattern after `-e` and paths after `--`, and use `--literal-pathspecs` when the input is a real file path. That option also disables `:(exclude)` and other magic.
- Treat exit 1 from `git grep` as 'nothing found' and return the spec's fixed not-found text. Treat other non-zero codes as errors, never as no matches.
- Enforce output limits in your own code: total matches, matches per file, bytes per line and total bytes. `-m` is per file only and is missing before 2.38.
- Either require Git 2.38 or later with a startup version check, or avoid `-m` and `--format` so that 2.34.1 works. The second is preferable.
- Decide untracked-file coverage deliberately. Without `--untracked`, files the agent has just created are not found. With it, keep `--exclude-standard`.
- Do not use `--no-index`, `--no-exclude-standard`, `-O`, `--textconv` or `grep.fallbackToNoIndex` in the lookup path. Outside a Git repository, return a clear unsupported message.
- Keep a separate deny list for secret-like paths. Git ignore rules do not protect a secret that is tracked. Test with both an ignored `.env` and a committed fake secret.
- For freshness, do not treat the `ls-files -s` object name as the current content of an edited file. Hash the bytes actually read, or combine it with `ls-files -m -d`, and return a stale or moved result when they differ.
- Do not hardcode 40-character object names, because SHA-256 repositories use 64.
- Do not blindly set `GIT_CONFIG_GLOBAL=/dev/null` for isolation. It could drop the user's custom global ignore file and `safe.directory` entries (inference from the docs, so test it).
- For the spec's Big O line, label this as a model, not a documented figure: no persistent search index to build or update; a `git grep` query is a scan of roughly O(B) in searched bytes for fixed strings; `ls-files` is O(N) in index entries, plus a directory walk for `-o`.
- Treat matched lines as untrusted repository text when returning them to the agent: delimit them and cap their length.

**current version:** Git 2.56.1. Its release notes exist at tag v2.56.1. That it is still the newest stable release on 2026-12-24, and its release date (about November 2026), are [uncertain] because they rest on search results I did not open.

**api surface**
- Inventory: `git -C <root> --no-optional-locks -c core.fsmonitor=false ls-files -z -s --full-name` (mode, object name, stage, path; no `--format`, so it works before 2.38)
- Changed and deleted files: `git ... ls-files -z -m -d --deduplicate --full-name`
- Untracked but not ignored: `git ... ls-files -z -o --exclude-standard --full-name`
- Is a path tracked: `git --literal-pathspecs ... ls-files --error-unmatch -- <path>` (returns 1 if not in the index)
- Exact-text search: `git -C <root> --no-optional-locks -c core.fsmonitor=false grep -z -n --column -I -F --no-color --full-name --no-textconv --no-recurse-submodules --untracked --exclude-standard -e <pattern> -- <pathspec>`
- Regex search: the same command with `-E` in place of `-F`; add `-i` or `-w` only when the caller asks
- File names only or counts: `git grep -l ...` or `git grep -c ...`
- Enclosing function or context, if wanted: `-p`, `-W`, `-A <n>`, `-B <n>`, `-C <n>`
- Path scoping: pathspec magic `:(top)`, `:(literal)`, `:(icase)`, `:(glob)`, `:(attr:...)`, `:(exclude)`
- Exit handling: 0 = result, 1 = no match (grep), any other code = error to report

**pitfalls**
- Running Git inside an untrusted `.git` directory is risky: the official docs say some config options and hooks can run arbitrary shell commands. `core.fsmonitor` can name a hook command. Whether these exact `grep` and `ls-files` calls would invoke it is [uncertain], so pass `-c core.fsmonitor=false` as a cheap defence, which does not make an untrusted repository safe in general.
- Git refuses repositories owned by another user unless `safe.directory` allows them, which can matter in containers and CI.
- `--untracked` cannot be combined with `--recurse-submodules`, and `submodule.recurse=true` in config turns recursion on. Submodule contents are not searched without recursion.
- `--untracked` and `--no-index` cannot be used with tree revisions, and `--cached` cannot be combined with trees.
- Sparse checkouts: skip-worktree files are silently absent from working-tree searches, so 'no match' does not prove absence.
- Symlinks are skipped, and assume-unchanged files are searched from the index, which can give stale text.
- Without `-z`, unusual and non-ASCII paths are quoted according to `core.quotePath` (default true).
- Without `-I`, a binary hit prints `Binary file X matches`, which breaks a NUL-delimited parser.
- Paths are relative to the current directory by default, and `ls-files` run from a subdirectory is scoped to it. Run from the repository root and pass `--full-name`.
- `ls-files` can list a path more than once (unmerged stages or several selected states). `--deduplicate` works only when names alone are shown.
- `ls-files -i` needs an explicit exclude option as well as `-c` or `-o`.
- `git grep` with no `-F` or `-E` uses basic regex, so characters such as `+`, `(` and `|` do not behave as in extended regex.
- No breaking change to either command turned up in the material I opened for 2023 to 2026. I did not read every release note in that period, so this is not a complete audit [uncertain].

*As of: 2026-12-24; documentation and source read at git/git tag v2.56.1, with version floors from the 2.38.0 release notes*

**Sources**
- [git-grep documentation source (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/git-grep.adoc) (official-docs) -- "A value of -1 will return unlimited results (the default)."
- [git-ls-files documentation source (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/git-ls-files.adoc) (official-docs) -- "--format cannot be combined with `-s`, `-o`, `-k`, `-t`, `--resolve-undo` and `--eol`."
- [git(1) documentation source (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/git.adoc) (official-docs) -- "Some configuration options and hook files may cause Git to run arbitrary shell commands."
- [grep.* configuration (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/config/grep.adoc) (official-docs) -- "grep.fallbackToNoIndex"
- [core.* configuration (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/config/core.adoc) (official-docs) -- "this variable contains the pathname of the "fsmonitor" hook command."
- [safe.* configuration (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/config/safe.adoc) (official-docs) -- "specify Git-tracked directories that are considered safe even if they are owned by someone other than the current user."
- [Git glossary: pathspec (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/glossary-content.adoc) (official-docs) -- "Pattern used to limit paths in Git commands."
- [API error handling (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/technical/api-error-handling.adoc) (official-docs) -- "prints a message to the user and exits with status 128."
- [builtin/grep.c (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/builtin/grep.c) (repo) -- "ret = !hit;"
- [grep.c (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/grep.c) (repo) -- "opt->output(opt, "Binary file ", 12);"
- [Git 2.38.0 release notes](https://raw.githubusercontent.com/git/git/v2.38.0/Documentation/RelNotes/2.38.0.txt) (official-docs) -- ""git ls-files" learns the "--format" option to tweak its output."
- [Git 2.56.0 release notes](https://raw.githubusercontent.com/git/git/refs/heads/master/Documentation/RelNotes/2.56.0.adoc) (official-docs) -- "The pathspec matching logic has been updated to avoid out-of-bounds memory accesses when a negative pathspec"
- [Git 2.56.1 release notes](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/RelNotes/2.56.1.adoc) (official-docs) -- "CVE-2026-111760"
- [Git 2.50.2 release notes](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/RelNotes/2.50.2.adoc) (official-docs) -- "Git can be fooled into overwriting a gitfile"
- [Upcoming breaking changes](https://raw.githubusercontent.com/git/git/master/Documentation/BreakingChanges.adoc) (official-docs) -- "no planned release date"
- [Pro Git: Installing Git](https://raw.githubusercontent.com/progit/progit2/main/book/01-introduction/sections/installing.asc) (official-docs) -- "$ sudo apt install git-all"
- [Ubuntu jammy git package](https://packages.ubuntu.com/jammy/git) (other) -- "1:2.34.1-1ubuntu1.18"


### Official documentation: SQLite FTS5
*Find the OFFICIAL documentation for "SQLite FTS5": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

FTS5 ships inside SQLite; the newest release I could verify is 3.55.0, and it fits a deterministic, model-free, rebuildable lexical index if the build controls tokenization, escapes every query and checks the runtime SQLite version. The official SQLite pages (sqlite.org/fts5.html and two sqlite.org mirrors) were refused by the proxy, so the FTS5 behaviour below comes from SQLite's official GitHub source mirror, not from its documentation, and the official-documentation requirement is not met for FTS5 itself. Security matters here: CVE records list three FTS5 memory-safety flaws as affecting 3.55.0 too, and Node's v24.x branch bundles the older 3.54.1.

**Key findings**
- Version: the tag version-3.55.0 has VERSION 3.55.0. The master branch reads 3.56.0, which I take to be unreleased development [uncertain]. The 3.55.0 release date of 2026-12-07 comes from a search summary of the release log, which I could not open [uncertain].
- Enabling: the source build flag is --enable-fts5, off by default unless --all is given. It adds -DSQLITE_ENABLE_FTS5 and needs the math library's log().
- Bundled builds that define SQLITE_ENABLE_FTS5: Node's deps/sqlite/sqlite.gyp (main and v24.x branches) and CPython's Windows PCbuild/sqlite3.vcxproj (3.14 branch). Python on Linux or macOS uses whatever SQLite it was built against, so FTS5 there must be probed at runtime [uncertain].
- Bundled versions: Node main's sqlite3.h says 3.55.0; Node v24.x says 3.54.1. I did not check which versions tagged Node releases ship.
- Table options accepted by the parser: prefix (lengths 1-999, at most 31 indexes), tokenize, content, content_rowid, columnsize (0|1, default 1), detail (none|columns|full, default full), contentless_delete (default 0, contentless only, incompatible with columnsize=0), contentless_unindexed, locale, tokendata.
- Runtime config defaults: pgsz 4050 (32 to 65536), automerge 4, usermerge 4, crisismerge 16, hashsize 1048576, secure-delete 0, deletemerge 10. Setting secure-delete moves the on-disk format version from 4 to 5, and it may not be used with contentless_delete=1.
- unicode61 is the base tokenizer (porter wraps it by default). Its default categories are 'L* N* Co' with remove_diacritics=1, and it accepts tokenchars and separators. Underscore is not in those categories, so by default snake_case names split. Nothing in the options splits camelCase.
- trigram: case-insensitive by default, and strings under 3 characters produce no tokens. The index serves LIKE when case_sensitive=0 and GLOB when case_sensitive=1; with remove_diacritics=1 or 2 it serves neither. A test states that LIKE patterns shorter than 3 characters are not pushed down but still return correct rows.
- Query syntax: barewords may contain only ASCII letters, digits, underscore, the substitute character 0x1A and non-ASCII characters. Strings are double-quoted, with "" as the escape. AND, OR, NOT and NEAR are case-sensitive, NEAR defaults to distance 10, a trailing * means prefix, and ^ means start of column. With detail other than full, phrase and NEAR queries fail; with detail=none, column filters fail too.
- Ranking: the default rank function is bm25 with k1=1.2 and b=0.75. It returns the score multiplied by -1, so the best match sorts first ascending. IDF at or below 0 is floored to 1e-6, so terms found in half or more of the rows barely count. Per-column weights are optional arguments, default 1.0.
- highlight() takes 3 arguments after the table name (column, open, close). snippet() takes 5 (column, open, close, ellipsis, max tokens), with max tokens capped at 64.
- External content tables are not synced automatically. The test suite uses AFTER INSERT, DELETE and UPDATE triggers with the 'delete' command. A stale index still returns deleted rows, and reading them fails with 'missing row ... from content table' (SQLITE_CORRUPT_VTAB).
- 'delete' on an external content table trusts the old values the caller supplies. It is rejected on contentless_delete=1 tables. 'rebuild' is rejected on contentless tables. 'integrity-check' compares against external content only when a non-zero argument is given.
- contentless_delete=1 allows DELETE; an UPDATE must supply all indexed columns, not a subset. A plain contentless table rejects DELETE and any UPDATE of indexed columns.
- Storage: each index is a set of segment b-trees with fixed-size leaf pages, merged incrementally, with up to 2000 segments. Tokens are truncated at 32768 bytes. Porter does not stem tokens shorter than 3 or longer than 64 bytes.
- Complexity (my estimate from that structure, not documented): build about O(T log T) for T tokens; updating one file costs about O(t log T) amortised for its t tokens, plus merge work; a term query is about O(S log P + M) for S segments, P pages and M matching postings, plus sorting M for rank order [uncertain].
- CVE-2026-11822: an out-of-bounds read before 3.53.2, triggered by a crafted database with a malformed FTS5 leaf page during MATCH.
- CVE-2026-159452 (fts5PoslistFilterCallback) and CVE-2026-159458 (sqlite3Fts5HashWrite) are heap overflows affecting versions before 3.55.0. Both records were published 2026-12-24.
- CVE-2026-154739 (crafted NEAR query), CVE-2026-154740 (crafted index plus prefix MATCH) and CVE-2026-154741 (use-after-free in fts5ApiCallback) are listed as affecting versions through 3.55.0 inclusive. The records link fix commits; I found no 3.55.1 tag (the fetch returned 404).

**Recommendations**
- Treat the index as a disposable cache built by Harnessify from the current checkout. Never open an index file that arrives with a repository, since two of the CVEs need a crafted database or index. Keep it outside the repository, or verify that Harnessify created it.
- Require SQLite 3.55.0 or later for FTS5, or a vendor build with the fixes backported. Read the runtime version at start and state what happens below the floor. Track the next release for CVE-2026-154739, -154740 and -154741.
- Probe FTS5 at start by creating a temporary fts5 table. If that fails, fall back to a plain scan with a clear message instead of failing the lookup.
- Never pass agent text straight to MATCH. Split it into terms, wrap each in double quotes with internal quotes doubled, and add operators only from code. Do not expose NEAR or raw FTS5 syntax. Bind the string as a SQL parameter.
- For identifier search, use unicode61 with tokenchars '_' and add camelCase and snake_case parts into a second column at indexing time. Add a separate trigram table only if a measured case needs substring search, and handle terms under 3 characters with an exact scan.
- Keep detail=full unless index size is measured to be a problem, because the smaller modes break phrase queries, including multi-trigram substring MATCH (inferred from the parser rules).
- For freshness, key rows by file and chunk with a content hash, and re-index changed files with delete plus insert in one transaction. Either a normal table that stores its own text or contentless_delete=1 avoids the external-content desync hazard. Before returning a line range, re-read the file and compare the hash.
- If snippet() or highlight() output is wanted, store the text in a normal content table. The simpler option is to use FTS5 only to find file and line ranges and read the returned text from disk, which also avoids highlight() (affected by CVE-2026-154741).
- Index only files that pass the ignore and secret filters, so ignored secrets never enter the database. If secrets could be indexed and later removed, delete and rebuild the whole file, because an ordinary delete may leave data on disk [uncertain].
- Keep the default pgsz. Add a deterministic tie-break, such as ORDER BY rank, path, start_line, so identical queries give identical output.
- Before the spec is final, have someone with access read https://sqlite.org/fts5.html and confirm the behaviour taken from source here, and record the licence as public domain for SQLite after checking its copyright page [uncertain].

**current version:** SQLite 3.55.0 (FTS5 is versioned with SQLite); release date 2026-12-07 [uncertain]

**api surface**
- CREATE VIRTUAL TABLE code_fts USING fts5(path UNINDEXED, start_line UNINDEXED, body, idents, tokenize="unicode61 tokenchars '_'")
- Optional substring table: CREATE VIRTUAL TABLE code_tri USING fts5(body, tokenize='trigram'), queried with MATCH or LIKE
- Optional contentless form: fts5(..., content='', contentless_delete=1)
- INSERT INTO code_fts(rowid, path, start_line, body, idents) VALUES (?,?,?,?,?)
- DELETE FROM code_fts WHERE rowid = ? (normal or contentless_delete=1 tables)
- SELECT rowid, path, start_line FROM code_fts WHERE code_fts MATCH ? ORDER BY rank, path, start_line LIMIT ?
- bm25(code_fts, w_path, w_line, w_body, w_idents) for column weights
- INSERT INTO code_fts(code_fts) VALUES('optimize') or ('integrity-check'); ('rebuild') for tables that are not contentless
- Build and runtime: SQLITE_ENABLE_FTS5 (--enable-fts5), runtime SQLite version check, temporary-table probe
- Host bindings: Python sqlite3 or Node node:sqlite (which one depends on the repository's language, not examined here)

**pitfalls**
- The official FTS5 documentation was not opened; behaviour taken from source and tests may differ in emphasis from the documented contract.
- Three FTS5 CVEs are listed as affecting 3.55.0, the newest release I found; two more affect everything before it.
- Node v24.x bundles SQLite 3.54.1, below the 3.55.0 fix level for CVE-2026-159452 and -159458. Whether fixes were backported there was not checked [uncertain].
- Default unicode61 splits on underscore, while query barewords allow it, so get_user is searched as a two-token phrase.
- Text with dots, hyphens, parentheses or colons is a syntax error or changes meaning if passed unquoted to MATCH.
- trigram MATCH finds nothing for terms under 3 characters. On a contentless table, a short LIKE has no stored text to scan [uncertain].
- remove_diacritics=1 or 2 on trigram silently removes LIKE/GLOB index support.
- detail=none or columns rejects phrase and NEAR queries.
- External content tables drift unless every change is mirrored with the exact old values; drift returns ghost rows or corruption errors.
- A plain integrity-check does not compare an external content table with its content.
- bm25 gives almost no weight to terms present in half or more of the rows.
- Enabling secure-delete changes the file format version to 5, which older SQLite builds may not read [uncertain].
- The runtime SQLite can differ from the one Python was built against; check sqlite3.sqlite_version, not SQLITE_VERSION.

*As of: 2026-12-24 (SQLite 3.55.0 source tag; CVE records as published through that date)*

**Sources**
- [SQLite VERSION file at tag version-3.55.0 (official GitHub mirror)](https://raw.githubusercontent.com/sqlite/sqlite/version-3.55.0/VERSION) (repo) -- "3.55.0"
- [SQLite VERSION file, master branch](https://raw.githubusercontent.com/sqlite/sqlite/master/VERSION) (repo) -- "3.56.0"
- [FTS5 configure flags, autosetup/sqlite-config.tcl (3.55.0)](https://raw.githubusercontent.com/sqlite/sqlite/version-3.55.0/autosetup/sqlite-config.tcl) (repo) -- "Enable the FTS5 extension"
- [FTS5 option and config parsing, fts5_config.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_config.c) (repo) -- "contentless_delete=1 requires a contentless table"
- [FTS5 tokenizers, fts5_tokenize.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_tokenize.c) (repo) -- "const char *zCat = "L* N* Co";"
- [FTS5 trigram LIKE/GLOB pattern support, fts5_tokenize.c (3.55.0)](https://raw.githubusercontent.com/sqlite/sqlite/version-3.55.0/ext/fts5/fts5_tokenize.c) (repo) -- ""trigram" tokenizer, case_sensitive=0 (the default) - FTS5_PATTERN_LIKE"
- [FTS5 query parser, fts5_expr.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_expr.c) (repo) -- "fts5: %s queries are not supported (detail!=full)"
- [FTS5 bareword rules, fts5_buffer.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_buffer.c) (repo) -- "return (t & 0x80) || aBareword[(int)t];"
- [FTS5 auxiliary functions, fts5_aux.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_aux.c) (repo) -- "sqlite3_result_double(pCtx, -1.0 * score);"
- [FTS5 virtual table methods and special commands, fts5_main.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_main.c) (repo) -- "'delete' may not be used with a contentless_delete=1 table"
- [FTS5 storage layer, fts5_storage.c (3.55.0)](https://raw.githubusercontent.com/sqlite/sqlite/version-3.55.0/ext/fts5/fts5_storage.c) (repo) -- "pVal = apVal[iCol-1];"
- [FTS5 internal limits and defaults, fts5Int.h (3.55.0)](https://raw.githubusercontent.com/sqlite/sqlite/version-3.55.0/ext/fts5/fts5Int.h) (repo) -- "#define FTS5_DEFAULT_RANK     "bm25""
- [FTS5 index format overview, fts5_index.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_index.c) (repo) -- "all segment b-tree leaf data is stored in fixed size page records"
- [FTS5 external content tests, fts5content.test (3.55.0)](https://raw.githubusercontent.com/sqlite/sqlite/version-3.55.0/ext/fts5/test/fts5content.test) (repo) -- "fts5: missing row 2 from content table 'main'.'t1'"
- [FTS5 trigram tests, fts5trigram.test (3.55.0)](https://raw.githubusercontent.com/sqlite/sqlite/version-3.55.0/ext/fts5/test/fts5trigram.test) (repo) -- "Short patterns (fewer than 3 trigram characters) are not pushed down but must still return the right rows."
- [Node.js SQLite documentation (node:sqlite), doc/api/sqlite.md](https://raw.githubusercontent.com/nodejs/node/main/doc/api/sqlite.md) (official-docs) -- "Stability: 2 - Stable."
- [Python sqlite3 documentation source, Doc/library/sqlite3.rst](https://raw.githubusercontent.com/python/cpython/main/Doc/library/sqlite3.rst) (official-docs) -- "is not built with loadable extension support by default"
- [Node.js bundled SQLite build defines (main)](https://raw.githubusercontent.com/nodejs/node/main/deps/sqlite/sqlite.gyp) (repo) -- "SQLITE_ENABLE_FTS5"
- [Node.js bundled SQLite build defines (v24.x)](https://raw.githubusercontent.com/nodejs/node/v24.x/deps/sqlite/sqlite.gyp) (repo) -- "SQLITE_ENABLE_FTS5"
- [Node.js bundled sqlite3.h (main)](https://raw.githubusercontent.com/nodejs/node/main/deps/sqlite/sqlite3.h) (repo) -- "3.55.0"
- [Node.js bundled sqlite3.h (v24.x)](https://raw.githubusercontent.com/nodejs/node/v24.x/deps/sqlite/sqlite3.h) (repo) -- "3.54.1"
- [CPython Windows SQLite build (3.14)](https://raw.githubusercontent.com/python/cpython/3.14/PCbuild/sqlite3.vcxproj) (repo) -- "SQLITE_ENABLE_MATH_FUNCTIONS;SQLITE_ENABLE_FTS4;SQLITE_ENABLE_FTS5;SQLITE_ENABLE_RTREE;"
- [CVE-2026-11822 record (CVE Program)](https://raw.githubusercontent.com/CVEProject/cvelistV5/main/cves/2026/11xxx/CVE-2026-11822.json) (other) -- "SQLite before 3.53.2 contains an out-of-bounds read vulnerability in the FTS5 full-text search extension."
- [CVE-2026-159452 record](https://raw.githubusercontent.com/CVEProject/cvelistV5/main/cves/2026/159xxx/CVE-2026-159452.json) (other) -- "SQLite before 3.55.0 built with FTS5 contains a heap buffer overflow vulnerability in fts5PoslistFilterCallback()"
- [CVE-2026-159458 record](https://raw.githubusercontent.com/CVEProject/cvelistV5/main/cves/2026/159xxx/CVE-2026-159458.json) (other) -- "SQLite before 3.55.0 built with FTS5 contains a heap buffer overflow vulnerability in sqlite3Fts5HashWrite()"
- [CVE-2026-154739 record](https://raw.githubusercontent.com/CVEProject/cvelistV5/main/cves/2026/154xxx/CVE-2026-154739.json) (other) -- "SQLite through 3.55.0 built with FTS5 contains a heap buffer overflow vulnerability"
- [CVE-2026-154740 record](https://raw.githubusercontent.com/CVEProject/cvelistV5/main/cves/2026/154xxx/CVE-2026-154740.json) (other) -- "heap buffer overflow vulnerability in fts5MergePrefixLists()"
- [CVE-2026-154741 record](https://raw.githubusercontent.com/CVEProject/cvelistV5/main/cves/2026/154xxx/CVE-2026-154741.json) (other) -- "SQLite through 3.55.0 built with FTS5 contains a use-after-free vulnerability in fts5ApiCallback()"


### Official documentation: Node.js node:sqlite
*Find the OFFICIAL documentation for "Node.js node:sqlite": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

`node:sqlite` is built into Node.js, so there is nothing to install and it has no version of its own; current LTS releases are 26.15.1, 24.24.0 and 22.24.0. It needs no flag since 22.13.0, but it is only a release candidate in 24 and 26, is still 'Active development' in 22, and prints an ExperimentalWarning on the 22.x branch. If the spec's index uses FTS5, require Node `>=22.16.0 <23 || >=24.0.0` and write code against `DatabaseSync` and `StatementSync`, which work on all three LTS lines although 26.11.0 deprecates those names in documentation only.

**Key findings**
- Releases as of 2026-12-24 (nodejs.org release table): v26.15.1 (LTS, last release 2026-12-17), v24.24.0 (LTS, 2026-12-07), v22.24.0 (LTS, 2026-12-07). v27 is alpha, and v20, v23 and v25 are end-of-life.
- Scheduled end of life: v22 on 2027-04-30, v24 on 2028-04-30, v26 on 2029-04-30.
- The module was added in v22.5.0 behind `--experimental-sqlite`. The flag requirement was removed in v22.13.0 and v23.4.0. It is importable only with the `node:` scheme.
- Stability differs by line: v22.24.0 docs say 1.1 Active development. v24 docs say 1.2 Release candidate since v24.15.0 (2026-04-15). The current docs give v25.7.0 as the release-candidate point.
- The v22.x branch `lib/sqlite.js` calls `emitExperimentalWarning('SQLite')` when the module loads. The v24.x branch file does not.
- `SQLITE_ENABLE_FTS5` is in `deps/sqlite/sqlite.gyp` at tags v22.16.0, v22.24.0 and v24.0.0, and is absent at v22.15.0. The v22.16.0 release notes (2025-05-21) list 'sqlite: enable common flags' (PR #57621).
- The bundled SQLite is 3.54.1 in the `sqlite3.h` of tags v22.24.0 and v24.24.0. The v26.15.1 bundle was not checked.
- All `DatabaseSync` APIs execute synchronously. In the v24 docs the separate `sqlite.backup()` function returns a Promise.
- The busy `timeout` option defaults to 0 ms. It was added in v22.16.0 and v24.0.0.
- `defensive` was added in v24.12.0 and is on by default from v24.14.0 (current docs also give v25.5.0). The v22.24.0 docs option list does not include it.
- `DatabaseSync` and `StatementSync` were renamed to `Database` and `Statement`. The old names are aliases with a documentation-only deprecation from v26.11.0 (DEP0210 and DEP0211).

**Recommendations**
- State in the spec that the index uses the built-in `node:sqlite`, with no npm dependency and no native build step.
- If FTS5 is used, set `engines.node` to `>=22.16.0 <23 || >=24.0.0`. Use v24 as the main test line, and also test 22.x while it is supported (until 2027-04-30).
- Probe FTS5 at startup, for example by creating a temporary `fts5` virtual table, and return a fixed, documented message if it fails. A Node binary built against a different SQLite may not match the upstream compile flags [uncertain].
- Import `DatabaseSync` from `node:sqlite`, not `Database`: the v22 and v24 docs expose only the `Sync` names.
- Keep the tool's stderr clean on Node 22 by launching with `--disable-warning=ExperimentalWarning` (available since v20.11.0 and v21.3.0). Agents that capture stderr would otherwise pay tokens for the warning. The flag hides all experimental warnings, not only SQLite's.
- Set `timeout` explicitly, to a non-zero value, if an indexer and a query can run at the same time.
- Use `prepare()` with bound parameters for every query that carries user or agent input, and keep `exec()` for fixed schema and transaction statements.
- Wrap index updates in explicit `BEGIN`, `COMMIT` and `ROLLBACK` through `exec()`. The v22 and v24 method lists show no transaction helper.
- Leave `allowExtension` at its default of false.
- Do not rely on v26-only additions such as `statement.stat()` or `resetStats()` (added in v26.8.0).
- Because calls block the event loop, pass mark measurements should time indexing and queries directly. Consider a worker thread only if the tool runs inside a long-lived server.

**current version:** Built into Node.js with no separate version: Node 26.15.1, 24.24.0 and 22.24.0 (all LTS). Release candidate in 24 and 26, Active development in 22.

**api surface**
- import { DatabaseSync } from 'node:sqlite'
- new DatabaseSync(path | ':memory:', { readOnly, timeout, open, enableForeignKeyConstraints, allowExtension: false, readBigInts, returnArrays })
- database.exec(sql): schema, pragmas, BEGIN/COMMIT/ROLLBACK
- database.prepare(sql) returns StatementSync
- statement.run(...params) returns { changes, lastInsertRowid }
- statement.get(...params) returns the first row or undefined
- statement.all(...params) returns an array, empty when there are no rows
- statement.iterate(...params) returns an iterator (v22.13.0+), useful for enforcing output size limits
- database.isTransaction (v22.16.0+) and database.close()
- CREATE VIRTUAL TABLE ... USING fts5(...) through exec(), only if the design needs full-text search (Node 22.16.0+ or 24.0.0+)
- node --disable-warning=ExperimentalWarning

**pitfalls**
- FTS5 is not compiled in at v22.15.0, so Node 22.13 to 22.15 load the module but cannot create FTS5 tables. Third-party reports say 23.x also lacks it [uncertain].
- Node 22 emits an ExperimentalWarning when the module loads, and the API there is still marked Active development.
- The class rename to `Database` and `Statement` means examples in the current docs may not run on Node 22 or 24. The old names are deprecated in documentation only.
- `defensive` became the default in v24.14.0, a behaviour change within the 24.x line. It is not listed for v22.
- The default busy timeout is 0, so a lock held by another process produces an immediate error rather than a wait.
- All calls are synchronous, so a large index build blocks the event loop.
- Opening with `readOnly: true` fails if the database file does not exist, so a first query before indexing needs a defined response.
- By default, unknown named parameters throw.
- The FTS5 trigram tokenizer does not match full-text queries shorter than 3 Unicode characters, which matters for short identifiers. This was read only as a search excerpt because the sqlite.org page could not be opened [uncertain].

*As of: 2026-12-24 (Node.js 26.15.1, 24.24.0 and 22.24.0)*

**Sources**
- [SQLite | Node.js current API documentation (v26.15.1)](https://nodejs.org/api/sqlite.html) (official-docs) -- "Stability: 1.2 - Release candidate. ... `DatabaseSync` is a deprecated alias for `Database`, kept for backward compatibility"
- [SQLite | Node.js v24.24.0 Documentation](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) (official-docs) -- "All APIs exposed by this class execute synchronously."
- [SQLite | Node.js v22.24.0 Documentation](https://nodejs.org/docs/latest-v22.x/api/sqlite.html) (official-docs) -- "Stability: 1.1 - Active development."
- [Deprecated APIs | Node.js Documentation (DEP0210, DEP0211)](https://nodejs.org/api/deprecations.html) (official-docs) -- "`node:sqlite`'s `DatabaseSync` class was renamed to `Database`."
- [Command-line API | Node.js v22 Documentation (--disable-warning)](https://nodejs.org/docs/latest-v22.x/api/cli.html) (official-docs) -- "Disable specific process warnings by `code` or `type`."
- [Node.js releases](https://nodejs.org/en/about/previous-releases) (official-docs) -- "v26 Lithium LTS v26.15.1; v24 Krypton LTS v24.24.0; v22 Jod LTS v22.24.0"
- [Node.js 22.13.0 release notes](https://nodejs.org/en/blog/release/v22.13.0) (official-docs) -- "doc,lib,src,test: unflag sqlite module"
- [Node.js 22.16.0 release notes](https://nodejs.org/en/blog/release/v22.16.0) (official-docs) -- "sqlite: enable common flags (Edy Silva) #57621"
- [Node.js 24.15.0 release notes](https://nodejs.org/en/blog/release/v24.15.0) (official-docs) -- "sqlite: mark as release candidate"
- [Node.js 25.7.0 release notes](https://nodejs.org/en/blog/release/v25.7.0) (official-docs) -- "sqlite: mark as release candidate"
- [nodejs/node v22.x lib/sqlite.js](https://raw.githubusercontent.com/nodejs/node/v22.x/lib/sqlite.js) (repo) -- "emitExperimentalWarning('SQLite');"
- [nodejs/node v24.x lib/sqlite.js](https://raw.githubusercontent.com/nodejs/node/v24.x/lib/sqlite.js) (repo) -- "module.exports = internalBinding('sqlite');"
- [nodejs/node v22.15.0 sqlite.gyp](https://raw.githubusercontent.com/nodejs/node/v22.15.0/deps/sqlite/sqlite.gyp) (repo) -- "SQLITE_ENABLE_SESSION, SQLITE_ENABLE_PREUPDATE_HOOK (no SQLITE_ENABLE_FTS5)"
- [nodejs/node v22.16.0 sqlite.gyp](https://raw.githubusercontent.com/nodejs/node/v22.16.0/deps/sqlite/sqlite.gyp) (repo) -- "SQLITE_ENABLE_FTS5"
- [nodejs/node v22.24.0 sqlite.gyp](https://raw.githubusercontent.com/nodejs/node/v22.24.0/deps/sqlite/sqlite.gyp) (repo) -- "SQLITE_ENABLE_FTS5"
- [nodejs/node v24.0.0 sqlite.gyp](https://raw.githubusercontent.com/nodejs/node/v24.0.0/deps/sqlite/sqlite.gyp) (repo) -- "SQLITE_ENABLE_FTS5"
- [nodejs/node v22.24.0 sqlite3.h](https://raw.githubusercontent.com/nodejs/node/v22.24.0/deps/sqlite/sqlite3.h) (repo) -- "#define SQLITE_VERSION "3.54.1""
- [nodejs/node v24.24.0 sqlite3.h](https://raw.githubusercontent.com/nodejs/node/v24.24.0/deps/sqlite/sqlite3.h) (repo) -- "#define SQLITE_VERSION "3.54.1""
- [Node.js Release schedule](https://raw.githubusercontent.com/nodejs/Release/main/schedule.json) (repo) -- "v22 end 2027-04-30; v24 end 2028-04-30; v26 end 2029-04-30"


### Official documentation: Serena
*Find the OFFICIAL documentation for "Serena": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

Serena's current stable release is 2.1.0 (PyPI, 2026-10-19). It is installed with `uv tool install -p 3.13 serena-agent` and `serena init`, then registered as an MCP server in each client, with optional hooks that block repeated grep or read calls to push the agent back to its symbol tools. For this plan it is best treated as prior art and a comparison point, not as code to reuse: 2.x is GPL-3.0-or-later, it depends on language servers, and v2 adds a Python-executing REPL interface. The docs site was blocked here, so I read the documentation source files and code in the official repository (main branch, which may be ahead of 2.1.0).

**Key findings**
- Version: serena-agent 2.1.0 was uploaded 2026-10-19 and requires Python >=3.11,<3.15. 2.0.0 was released 2026-10-13 and 1.7.0 on 2026-08-09. PyPI showed nothing newer on 2026-12-24.
- Licence: from 2.0 the application is GPL-3.0-or-later and SolidLSP (src/solidlsp) is MIT. Releases through 1.7.0 remain MIT (tag `mit-final`). The combined serena-agent 2.x package is GPL as a whole.
- Install: `uv tool install -p 3.13 serena-agent`, then `serena init` (add `-b JetBrains` for the paid JetBrains backend). The project advises against installing from MCP or plugin marketplaces because their commands are outdated.
- Claude Code: `serena setup claude-code`, or `claude mcp add --scope user serena -- serena start-mcp-server --context claude-code --project-from-cwd`.
- Codex (a non-Claude harness): an entry in ~/.codex/config.toml with command `serena`, args `start-mcp-server --project-from-cwd --context=codex`, and startup_timeout_sec 15. Hooks go in ~/.codex/hooks.json.
- OpenCode: an `mcp` entry of type local in opencode.json running `serena start-mcp-server --context opencode --project-from-cwd`. These client steps are verified from Serena's documentation only, not from each harness's own documentation.
- v2 has two agent interfaces. `tools` exposes one MCP tool per operation. `REPL` exposes a single tool that runs Python and can combine operations. The shipped global config template sets `agent_interface: REPL`; project config or `--agent-interface` can override it.
- The claude-code context excludes six tools: create_text_file, read_file, execute_shell_command, find_file, list_dir and search_for_pattern. The codex context excludes create_text_file, read_file, execute_shell_command, replace_content, find_file and list_dir. In both, Serena's prompt steers the agent towards symbol tools.
- Serena adds its own tools and leaves the harness's native read tools in place. Redirection comes from the context prompt and the optional hooks, which the docs call alpha.
- `serena-hooks remind` denies a call after 3 grep calls, 3 source-file reads, or 4 mixed calls without a Serena symbolic call. Counters reset on time gaps (1000 s, or 2000 s for mixed), and after a deny the hook does nothing for 120 s.
- The hook parses shell commands. cat, head, tail, sed, awk, less, more and bat count as reads; grep, rg, ag and ack count as searches; `sed -i` counts as an edit. A shell read counts towards the code-read limit only if an operand has a source-like extension. This matters because the measured sessions read through the shell.
- Default limits: `default_max_tool_answer_chars: 150000` and `tool_timeout: 240` seconds.
- The oversize reply is `The answer is too long (N characters). You can adjust your query or raise the max_answer_chars parameter.`, sometimes followed by a shortened result (locations, per-file counts or header).
- Nothing found: find_declaration raises `No symbol declaration found at the location of the regex match.` with a location line. No explicit message is defined for find_symbol, find_referencing_symbols or find_implementations; the exact empty-result text is [uncertain].
- Freshness, indexing cost and Big O: I found no statement of these in the pages read, so any complexity figure for Serena would be [uncertain].
- Languages: the default backend uses language servers, and the README says over 40 languages are supported, including Python, TypeScript, Java, Go, Rust, C# and C/C++.
- The evaluation introduction page I read reports call counts, payload sizes and agent verdicts, with no token or dollar saving figure.

**Recommendations**
- In the comparison table, list Serena as existing prior art for symbol-level lookup. Label its expected cost saving a guess or untested, since I found no official cost measurement.
- Do not copy or vendor Serena 2.x application code unless GPL-3.0-or-later is acceptable. State the split licence, and that MIT applies only to SolidLSP and to releases up to 1.7.0.
- If the disproving experiment includes Serena as a comparator, pin serena-agent==2.1.0, set the agent interface explicitly (`--agent-interface`, and check that no project config overrides it), record whether hooks were on, and set SERENA_USAGE_REPORTING=false.
- Borrow the hook lesson as a design input: a redirect must see shell-based reading (cat, sed, head), not only the harness's read tool. Cover scripts such as `python -c` and heredocs separately, since the documented program list does not include them.
- Treat hook-based redirection as unproven for cost. A deny adds a turn, and after it the agent may simply read again. Measure finished-task cost with hooks on and off.
- Do not copy the ignore-rule behaviour for secrets. Refuse ignored and secret files on explicit-path reads as well as in search, resolve symlinks before checking, and test both.
- Define an exact not-found string for every command in the spec instead of relying on an empty collection.
- For harnesses other than Claude Code, confirm each hook and MCP mechanism in that harness's official documentation before marking it verified.

**current version:** 2.1.0 (serena-agent on PyPI, released 2026-10-19)

**api surface**
- Install: `uv tool install -p 3.13 serena-agent`; `serena init`
- Server: `serena start-mcp-server --context <claude-code|codex|opencode|ide|...> --project-from-cwd` or `--project <path>`; `--agent-interface` selects tools or REPL
- Setup helpers: `serena setup claude-code`, `serena setup codex`
- get_symbols_overview(relative_path, depth=-1, max_answer_chars=-1)
- find_symbol(name_path_pattern, depth=0, relative_path='', include_body=False, include_info=False, include_kinds=[], exclude_kinds=[], substring_matching=False, max_matches=-1, max_answer_chars=-1)
- find_referencing_symbols(name_path, relative_path, include_kinds=[], exclude_kinds=[], max_answer_chars=-1)
- find_implementations(name_path, relative_path, include_info=False, include_kinds=[], exclude_kinds=[], max_answer_chars=-1)
- find_declaration(relative_path, regex, containing_symbol_name_path=None, include_body=False, include_info=False); the regex needs exactly one capture group
- REPL tool: apply(session: str, code: str); operations are reached through object `s`, documented with `s.info(...)`. The client-facing name `serena_repl` comes from the changelog and config template.
- Hooks: `serena-hooks remind|auto-approve|activate|cleanup --client=claude-code` (PreToolUse for remind and auto-approve, SessionStart, SessionEnd); Codex uses `--client=codex` with PreToolUse on Bash for remind
- Config: default_max_tool_answer_chars, tool_timeout, ignored_paths, ignore_all_files_in_gitignore, read_only, excluded_tools, included_optional_tools, fixed_tools, included_apis, excluded_apis, trusted_project_path_patterns, language_servers
- Environment: SERENA_USAGE_REPORTING=false disables usage reporting

**pitfalls**
- 2.0.0 (2026-10-13): relicensed to GPL-3.0-or-later, added the REPL interface and explicit session IDs, stopped following symlinks in untrusted projects, and upgraded `mcp` from 1.28.1 to 2.2.0.
- 2.1.0 (2026-10-19): the `session_id` parameter was renamed to `session`.
- 1.7.0: project key `languages` was renamed to `language_servers` (migrated automatically).
- 1.5.0: the tool check_onboarding_performed was removed. 1.0.0: ReplaceRegexTool was replaced by ReplaceContentTool.
- In the REPL interface, excluded_tools and similar settings do not apply; use included_apis and excluded_apis. The claude-code context file lists only excluded_tools, so how its exclusions carry into REPL mode is [uncertain].
- REPL restrictions and read_only only steer the agent. The docs say submitted code can still run shell commands or modify files.
- Ignore rules are not access control: since 1.7.0, read_file, create_text_file and replace_content no longer skip ignored paths. The pages read describe no secret detection or redaction.
- A reported 2.0 regression (issue #2163) lets project-wide find_symbol return the contents of ignored symlink targets; seen only in a search result, fix status unknown [uncertain].
- CVE-2026-49471 is listed by a third-party site as fixed in 1.5.2; I could not open the entry or an official advisory [uncertain].
- Trusted projects still follow symlinks, and untrusted projects are not sandboxed. Repository contents can influence the model.
- Line numbers in search output are 0-based, as are read_file's start_line and end_line; this can cause off-by-one errors against `sed -n` or `grep -n`.
- The remind hook's thresholds are approximate: they depend on time gaps, and after a deny it is inactive for 120 s. For Claude Code only the shell tool is parsed as a shell, and reads of non-source files do not count towards the code-read limit.
- Hooks are documented as alpha. Codex SessionEnd cleanup needs Codex 0.145.0 or newer.

*As of: 2026-12-24 (serena-agent 2.1.0, released 2026-10-19; docs and source read from the main branch)*

**Sources**
- [serena-agent on PyPI](https://pypi.org/project/serena-agent/) (official-docs) -- "uv tool install -p 3.13 serena-agent"
- [serena-agent PyPI JSON metadata](https://pypi.org/pypi/serena-agent/json) (other) -- "info.version 2.1.0; requires_python <3.15,>=3.11"
- [Serena README](https://raw.githubusercontent.com/oraios/serena/main/README.md) (official-docs) -- "uv tool install -p 3.13 serena-agent"
- [Serena CHANGELOG](https://raw.githubusercontent.com/oraios/serena/main/CHANGELOG.md) (official-docs) -- "configured `ignored_paths` now have the final say"
- [Connecting Your MCP Client (docs source)](https://raw.githubusercontent.com/oraios/serena/main/docs/02-usage/030_clients.md) (official-docs) -- "serena start-mcp-server --context claude-code --project-from-cwd"
- [Configuration (docs source)](https://raw.githubusercontent.com/oraios/serena/main/docs/02-usage/050_configuration.md) (official-docs) -- "a means of steering the agent, not a security mechanism"
- [Security (docs source)](https://raw.githubusercontent.com/oraios/serena/main/docs/02-usage/070_security.md) (official-docs) -- "Untrusted projects are not sandboxed, restricted or otherwise contained."
- [Evaluation introduction (docs source)](https://raw.githubusercontent.com/oraios/serena/main/docs/04-evaluation/000_evaluation-intro.md) (official-docs) -- "call counts, payload sizes, and prerequisite steps"
- [Serena LICENSE](https://raw.githubusercontent.com/oraios/serena/main/LICENSE) (repo) -- "Application GPL-3.0-or-later starting with v2; SolidLSP MIT"
- [Global config template](https://raw.githubusercontent.com/oraios/serena/main/src/serena/resources/serena_config.template.yml) (repo) -- "agent_interface: REPL"
- [Project config template](https://raw.githubusercontent.com/oraios/serena/main/src/serena/resources/project.template.yml) (repo) -- "whether to use project's .gitignore files to ignore files"
- [claude-code context](https://raw.githubusercontent.com/oraios/serena/main/src/serena/resources/config/contexts/claude-code.yml) (repo) -- "CLI agent where file operations, basic edits, etc. are already covered; single project mode"
- [codex context](https://raw.githubusercontent.com/oraios/serena/main/src/serena/resources/config/contexts/codex.yml) (repo) -- "avoid reading entire source code files unless it is strictly necessary"
- [hooks.py](https://raw.githubusercontent.com/oraios/serena/main/src/serena/hooks.py) (repo) -- "Too many consecutive read calls of files without using symbolic tools."
- [symbol_tools.py](https://raw.githubusercontent.com/oraios/serena/main/src/serena/tools/symbol_tools.py) (repo) -- "a JSON object containing symbols grouped by kind in a compact format."
- [lsp_api.py](https://raw.githubusercontent.com/oraios/serena/main/src/serena/repl/api/lsp_api.py) (repo) -- "No symbol declaration found at the location of the regex match."
- [repl_tools.py](https://raw.githubusercontent.com/oraios/serena/main/src/serena/tools/repl_tools.py) (repo) -- "apply(self, session: str, code: str) -> str"
- [file_tools.py](https://raw.githubusercontent.com/oraios/serena/main/src/serena/tools/file_tools.py) (repo) -- "whether to skip ignored sub-paths (default: True)"
- [tools_base.py](https://raw.githubusercontent.com/oraios/serena/main/src/serena/tools/tools_base.py) (repo) -- "Tool execution timed out after {timeout} seconds."
- [text_utils.py](https://raw.githubusercontent.com/oraios/serena/main/src/serena/util/text_utils.py) (repo) -- "You can adjust your query or raise the max_answer_chars parameter."


### Official documentation: codebase-memory-mcp
*Find the OFFICIAL documentation for "codebase-memory-mcp": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

codebase-memory-mcp (DeusData, MIT) is at stable 0.13.0, published 2026-12-09. It is a local tree-sitter code graph offered to agents as 17 MCP tools or a CLI, and its installer adds instructions, agent profiles and non-blocking hooks that add graph context without blocking or replacing the agent's own reads or searches. For this spec it is the main open comparator and a source of design patterns (bounded output, stale-source withholding, not-found hints). Its token-saving figures are not evidence that the cost of finished tasks on existing codebases goes down.

**Key findings**
- Version: PyPI and the npm `latest` tag both show 0.13.0, published 2026-12-09. Earlier releases were 0.12.1 (2026-10-16), 0.12.0 (2026-10-15) and 0.11.0 (2026-09-15). The PyPI classifier is Beta.
- Licence: MIT, 'Copyright (c) 2025 DeusData'.
- Install routes: the project's install.sh or install.ps1, npm, PyPI (`pip install codebase-memory-mcp`), Homebrew, Scoop, AUR, `go install`, a Nix flake, a Claude Code plugin, or a source build. `install` accepts `--skip-config`, `--dir=<path>`, `--no-hooks` and `--hooks`.
- The 17 MCP tools are index_repository, list_projects, delete_project, index_status, check_index_coverage, search_graph, search_code, get_code_snippet, get_file_outline, trace_path, query_graph, detect_changes, compare_graphs, get_architecture, get_graph_schema, manage_adr and ingest_traces. Each is also callable as `codebase-memory-mcp cli <tool> [flags]`.
- Output limits: `max_output_tokens` is enforced as a ceiling of 4 UTF-8 bytes per requested token. Truncated results report totals, `has_more` and a continuation offset. `trace_path` depth is 1 to 15. On main, full-source mode returns at most 500 lines.
- Hooks are on by default, fail-open and context-only, and never deny or replace a tool call. In Claude Code, PreToolUse on Grep/Glob/Bash injects matching graph symbols as `additionalContext`, PostToolUse on Read adds coverage context, and SessionStart and SubagentStart also run. A reminder appears after 3, 6 and 12 searches with no graph call.
- Non-Claude harnesses, as the project's own README describes them: Codex CLI gets SessionStart, SubagentStart and a PreToolUse lookup on Bash searches, which the user must approve via `/hooks`. Gemini CLI gets BeforeTool, AfterTool (on read_file) and SessionStart. An OpenCode 1.18.x plugin adds grep/glob lookup and post-read coverage. Cursor context hooks are withheld. None of this was checked against those harnesses' own documentation.
- Inference, not tested: under the measured behaviour (all reading through the shell, mostly whole-file prints, dedicated read and search tools never used), the Grep/Glob and post-Read hooks would not fire. Only the Bash-search hook could, and the documentation shows no interception of whole-file printing. The graph tools would be used only if the agent chose to call them.
- Freshness: `auto_index` is off by default (limit 50,000 files when on). `auto_watch` is on by default, and the watcher follows git projects only unless `watch_non_git` is set.
- Stale source, on main at 2026-12-24: get_code_snippet slices the file from disk at the stored line numbers. On detected drift it omits the source, sets `source_drift` and returns `recommended_action: reindex_then_retry`. If the file cannot be verified it proceeds and reports `content_verified` false. [uncertain] whether 0.13.0 behaves identically.
- Not-found text on main: "symbol not found. Use search_graph(name_pattern=\"...\") first to discover the exact qualified_name" (followed by further guidance), "project not found or not indexed", and for trace_path "function not found". Ambiguous names return status "ambiguous" with suggestions. The empty-result output of search_code and search_graph was not read [uncertain].
- Ignore rules: the built-in skip list, then .gitignore files and info/exclude, then .cbmignore, then git global excludes. Symlinks are always skipped. A .cbmignore negation cannot override repo or nested .gitignore rules. discover.c skips git-ignored files unless git tracks them.
- Secrets, from discover.c on main: `.env` is skipped as a directory name, but there is no filename rule for a `.env` file. *.pem, *.key, *.crt, *.cer and *.p12 are excluded only in moderate and fast modes, not in full mode. No `credentials` rule was found, and no redaction was seen in the parts of mcp.c read.
- SECURITY.md lists realpath containment to the project root, shell-injection defences and an SQLite authorizer. It does not address planted instructions in indexed code or secrets inside indexed source.
- Languages: 165 vendored tree-sitter grammars, with Hybrid LSP type resolution for Python, TS/JS, PHP, C#, Go, C, C++, Java, Kotlin, Rust, Ruby and Perl. Other languages fall back to textual resolution.
- The README cites arXiv 2603.27277 (31 repositories) for 10x fewer tokens and 2.1x fewer tool calls than file-by-file exploration. A separate five-query comparison reports about 3,400 against about 412,000 tokens. A search summary of the paper gives answer quality of 83% against 92% for the file-exploring agent [uncertain]; the paper itself could not be opened.
- The README states no saving in dollars or in finished-task cost in the parts read. Its figures concern exploration tokens and tool calls.

**Recommendations**
- Cite it in the spec as an MIT open comparator, pinned to 0.13.0 (2026-12-09).
- Do not use its 10x or 99% token figures in the savings arithmetic. They are exploration-question measurements, not cost per finished task with quality held equal, and the paper's reported quality gap needs checking first.
- Record that offering graph tools plus context-only hooks does not by itself redirect reading. Under the measured shell-printing behaviour, the spec should say how whole-file prints are handled and test adoption in the first experiment.
- If it is used as an experiment arm, pin the version, use `--skip-config` or an isolated home and config directory, and register the MCP server by hand. Decide explicitly whether hooks are on, because a default `install` edits many agent configs.
- In that arm, index the task repository before the run, since auto_index is off by default. Record index_status and count actual tool calls and hook injections.
- Borrow these patterns: a byte-capped output with continuation offsets, withholding source on drift with a stated next action, not-found text that names the next command, and a path-coverage check so that 'no result' is not read as 'does not exist'.
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- Treat the README's Codex, Gemini CLI and OpenCode mechanisms as leads only. Verify each against that harness's official documentation before marking it verified.

**current version:** 0.13.0

**api surface**
- Install: `pip install codebase-memory-mcp` or npm, then `codebase-memory-mcp install [--skip-config] [--dir=<path>] [--no-hooks]`
- CLI: `codebase-memory-mcp cli <tool> [flags]`, `cli <tool> --help` for flags, `--format json`
- Index: `cli index_repository --repo-path <absolute path>` (MCP: `async: true`, then poll with `status: true`)
- Freshness and coverage: `index_status`, `check_index_coverage`
- Search: `search_graph` (name_pattern, qn_pattern, file_pattern, query or semantic_query but not both), `search_code` (grep-like, indexed files only)
- Read: `get_code_snippet` (by qualified name; bounded by default, "full" source_mode up to 500 lines on main), `get_file_outline` (declarations in one file)
- Relationships: `trace_path` (depth 1-15, tests excluded by default), `detect_changes`, `query_graph` (read-only openCypher subset)
- Config: `config set auto_index|auto_index_limit|auto_watch|watcher_enabled|watch_non_git|ignore_worktrees`
- Environment: `CBM_CACHE_DIR` (default ~/.cache/codebase-memory-mcp), `CBM_ALLOWED_ROOT` (unset means no restriction on indexable paths)
- Ignore file: `.cbmignore` (gitignore syntax)

**pitfalls**
- A default `install` writes MCP entries, instructions or skills, agent profiles and hooks into many client configs (the README lists 48 surfaces, 42 auto-detected). This can contaminate a baseline arm on the same machine.
- Hooks are enabled by default, so a 'tool available' arm also includes context injection unless `--no-hooks` is set.
- `auto_index` is off by default, and non-git projects are not watched by default.
- All active CBM processes must use the same version and cache root because of the shared daemon. Daemon-owned environment variables are fixed by the first session.
- Secret exposure: full index mode does not exclude *.pem or *.key by suffix, there is no filename rule for `.env` files, and git-tracked files are indexed even if an ignore pattern matches them.
- A missing result is not proof of absence. check_index_coverage says a clean result is not proof of completeness.
- Static CALLS indexing omits direct self-call edges. Type-resolution depth varies by language. Cypher write clauses, CALL and parameters are unsupported.
- Semantic search works best with individual keywords, not sentences.
- npm 0.10.7 is deprecated because its postinstall fetches a release tag that does not exist.
- The server makes a background GitHub release check after MCP `initialize`.
- SECURITY.md still says only the latest 0.10.x is supported, although 0.13.0 is current. The README's language counts and benchmarks also come from different versions (the language benchmark is from v0.3.0).
- Upgrading to 0.13.0 may need a manual re-index, or the old index keeps answering (a third-party report seen only in a search summary) [uncertain].
- 0.13.0 release notes reportedly trade some C# and Rust call-edge recall for precision (seen only in a search summary) [uncertain]. The official release notes and any formal list of breaking changes could not be opened [uncertain].
- The GitHub repository and release pages returned 403, and the docs site and arXiv were refused by the proxy. There are many forks with different tool and language counts, so cite DeusData only.

*As of: 2026-12-24 (release 0.13.0 of 2026-12-09; README, docs and source read from the main branch, which may be ahead of the release)*

**Sources**
- [codebase-memory-mcp README (main)](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/README.md) (official-docs) -- "auto_index is off by default. ... Claude Code's PreToolUse observes Grep/Glob/Bash and injects matching graph symbols as additionalContext."
- [docs/cbmignore.md](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/docs/cbmignore.md) (official-docs) -- ".cbmignore negations (layer 4) can un-skip ordinary built-in skip directories from layer 1 and rescue paths from layer 5."
- [SECURITY.md](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/SECURITY.md) (official-docs) -- "reads source files across your entire codebase, writes to agent configuration files, and spawns background processes."
- [docs/BENCHMARK.md](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/docs/BENCHMARK.md) (official-docs) -- "PASS = 1.0, PARTIAL = 0.5, FAIL = 0.0 (methodology only; no token results on this page)."
- [src/discover/discover.c (main)](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/src/discover/discover.c) (repo) -- "fast discovery applies to both MODERATE and FAST — only FULL keeps everything."
- [src/mcp/mcp.c (main)](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/src/mcp/mcp.c) (repo) -- "symbol not found. Use search_graph(name_pattern="...") first to discover the exact qualified_name"
- [LICENSE](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/LICENSE) (repo) -- "MIT License — Copyright (c) 2025 DeusData"
- [codebase-memory-mcp on PyPI](https://pypi.org/project/codebase-memory-mcp/) (other) -- "0.13.0, Dec 9, 2026; MIT License; pip install codebase-memory-mcp"
- [npm registry metadata: codebase-memory-mcp](https://registry.npmjs.org/codebase-memory-mcp) (other) -- "latest: 0.13.0, published 2026-12-09T20:39:17.411Z; 0.10.7 deprecated"


### Official documentation: universal-ctags
*Find the OFFICIAL documentation for "universal-ctags": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the 2023 to December 2026, plus o [OSA: truncated, the planner wrote 149 characters].*

Universal Ctags 6.2.1 can serve as a plain-code symbol indexer for the build. Install it as a system package and run it as a subprocess with `--options=NONE` and JSON output, over an explicit file list. It reliably gives names, kinds, scopes and start lines. It is weaker at returning whole definitions: in the v6.2.1 source I found no end-line recording for TypeScript or JavaScript, and Python end lines need testing. docs.ctags.io was refused by the proxy, so I read the official man-page sources in the project repository and Ubuntu's packaged man pages.

**Key findings**
- The stable version is 6.2.1. The Homebrew formula's stable URL is universal-ctags-6.2.1.tar.gz and Ubuntu 26.04 ships 6.2.1-1. The GitHub releases page returned 403, so I could not read it.
- 6.2.1 is reported as a bug-fix release dated 25 October 2025 (search result only) [uncertain].
- The licence text in COPYING is GPL version 2. The Homebrew formula declares it GPL-2.0-or-later.
- JSON output is JSON Lines, one tag per line, written to stdout by default. It exists only if the binary was built with libjansson. `_type` distinguishes `tag` from `ptag`.
- The JSON format version is 1.0, reported by the JSON_OUTPUT_VERSION pseudo-tag. The man page warns that the format can change.
- `--options=NONE` disables preloaded option files only when it is the first option on the command line.
- Without it, ctags preloads *.ctags files from the user's config and home directories and from `.ctags.d/` and `ctags.d/` in the current directory. An indexed repository can therefore change how it is indexed.
- `-L -` reads the list of files to tag from stdin.
- `--fields` letters: n = line, e = end line, S = signature, s = scope (on by default), P = pattern. `+` adds a field and `-` removes it.
- In JSON output, `kind` uses long names, and scope is split into `scope` and `scopeKind`.
- Symbolic links are followed by default. `--links=no` turns this off.
- Files with no name mapping and no guessed parser are silently ignored.
- Python parser kinds at v6.2.1: class, function, member, variable, namespace, module and unknown are on. parameter and local are off.
- Python imports are reference tags or `unknown` kinds. Seeing imported modules needs `--extras=+r`.
- Source reading of parsers/python.c at v6.2.1: end lines are set only when an indent token closes a scope. A file with no final newline may leave its last open definitions without `end` (inferred, not run) [uncertain].
- Source reading of parsers/typescript.c at v6.2.1 and master: no call that sets an end line. TypeScript tags should therefore be expected to lack `end` (inferred, not run) [uncertain].
- Source reading of parsers/jscript.c at v6.2.1: only the start line is set, and I found no end-line call, so JavaScript tags may lack `end` (tool-summarised reading of a large file, not run) [uncertain].
- The unreleased changes after 6.2.0 (news/HEAD.rst) include new `--stack-limit` and `--describe-language` options, regex `--map-<LANG>`, and new GoMod, Odin and Prolog parsers. Do not rely on these with 6.2.1.

**Recommendations**
- Use ctags only as the symbol extractor behind the build's own index and query commands. It is an indexer, not a ranked or plain-language search.
- Invoke it with an argument array and no shell: `ctags --options=NONE --output-format=json --fields=+neS-P --links=no --sort=no -L -`. This exact line is assembled from the man pages and has not been run [uncertain].
- At startup, check that `ctags --version` identifies Universal Ctags and `ctags --list-features` lists `json`. If either fails, return a fixed error text and do not fall back to another ctags.
- Build the file list yourself, for example from git's tracked and non-ignored files, and do not use `-R`. Apply the secrets deny-list before names reach ctags.
- Drop the `pattern` field (`-P`), which is for searching source text and can carry whole source lines, including secrets. Treat `signature` as possibly holding secret default values too, and test both.
- Treat `end` as optional. Define the output and the fallback (for example, up to the next sibling symbol, capped) for a tag without it, and label the range as approximate.
- Before relying on ranges for Python, compare ctags `line`/`end` with a parser-based ground truth on the target repository. Include decorators, the last definition in a file, a missing final newline and trailing blank lines. Python's standard `ast` module is a likely ground truth and a Python-only alternative [uncertain].
- Set a numeric pass mark for that range test before building on it.
- Do not promise whole-definition retrieval for TypeScript or JavaScript from ctags until a test file shows `end` being emitted. Otherwise list them as start-line only, or choose another parser for them.
- For freshness, store a content hash per file and re-run ctags only on changed files, replacing that file's records. Re-verify the hash before returning lines.
- Pin and record the ctags version with the index, and rebuild the index when it changes.
- Run it as an external program and do not copy its GPL source into the repository. This is an engineering judgement, not legal advice.
- Do not depend on options starting with `--_`, such as interactive mode. The man page calls underscore options experimental or for debugging.

**current version:** 6.2.1

**api surface**
- Install on Debian/Ubuntu: package `universal-ctags` (Ubuntu 26.04 ships 6.2.1-1).
- Install on macOS: `brew install universal-ctags` (runtime dependencies jansson, libyaml, pcre2).
- Install from source: `./autogen.sh && ./configure [--prefix=DIR] && make && make install` (GNU make).
- `--options=NONE`: must be the first argument; disables option-file preloading.
- `--output-format=json`: JSON Lines on stdout; requires libjansson.
- `-L -`: read input file names from stdin, one per line.
- `--fields=+neS-P`: add line, end and signature; remove pattern.
- JSON tag keys to read: `_type`, `name`, `path`, `line`, `end` (optional), `kind`, `scope`, `scopeKind`, `signature` (optional).
- `--extras=+r`: reference tags such as imports. `--extras=+p`: pseudo-tags when writing to stdout.
- `--sort=no`, `--links=no`, `--exclude=PATTERN` or `--exclude=@FILE`.
- `--languages=LIST`, `--kinds-<LANG>=+x-y`, `--map-<LANG>`.
- Checks: `ctags --version`, `ctags --list-features`, `ctags --list-languages`, `ctags --list-kinds-full`, `ctags --output-format=json --list-fields`.

**pitfalls**
- Repository-local `.ctags.d/*.ctags` and `ctags.d/*.ctags` are loaded automatically unless `--options=NONE` comes first. The man page gives no security warning about this.
- A `ctags` on PATH may be Exuberant or another implementation. Universal Ctags also differs from Exuberant: it does not read ~/.ctags or the CTAGS environment variable, and options must come before file names.
- A build without libjansson has no JSON output.
- The man-page sections I read do not mention .gitignore, so do not assume `-R` or `--exclude` defaults keep ignored or secret files out [uncertain].
- Symlinks are followed by default and could lead the indexer outside the repository.
- Unsupported file types produce no tags and no error. The tool must report the language as not covered rather than 'symbol not found'.
- `end` is missing for some languages and cases: TypeScript, probably JavaScript, and possibly Python files without a final newline [uncertain].
- CVE-2026-2641 is reported as a local denial of service (unbounded recursion in the V language parser) affecting versions up to 6.2.1, with no fix listed (search results only). Restrict `--languages` to the covered set and put a timeout on the subprocess [uncertain].
- 6.2.0 changes: readtags `-Q` no longer filters pseudo-tags. The JavaScript parser stopped extracting local constants and variables inside arrow functions, so symbol sets differ between versions.
- Unreleased after 6.2.0: broken-symlink messages move from WARNING to NOTICE level (suppress with `--quiet`), and pegof builds need `--with-pegof=PATH`.
- Older distributions package 5.9-era builds (for example Ubuntu 22.04), whose parser output may differ [uncertain].
- The JSON format is documented as subject to change, so check JSON_OUTPUT_VERSION or pin the binary version.

*As of: 2026-12-24; Universal Ctags 6.2.1 (man-page sources at tag v6.2.1; Ubuntu 26.04 package 6.2.1-1; news files from master)*

**Sources**
- [ctags(1) man page source, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/man/ctags.1.rst.in) (official-docs) -- "if --options=NONE is specified as the first option on the command line, preloading is disabled"
- [ctags-json-output(5) source, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/man/ctags-json-output.5.rst.in) (official-docs) -- "ctags --extras=+p --output-format=json --fields=-s input.py"
- [ctags-universal-json-output(5), Ubuntu resolute (6.2.1-1)](https://manpages.ubuntu.com/manpages/resolute/en/man5/ctags-universal-json-output.5.html) (official-docs) -- "The output format can be changed in the future."
- [ctags-universal(1), Ubuntu resolute (6.2.1-1)](https://manpages.ubuntu.com/manpages/resolute/en/man1/ctags-universal.1.html) (official-docs) -- "may be preceded by either '+' to add it to the default set, or '-' to exclude it."
- [ctags-incompatibilities(7) source, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/man/ctags-incompatibilities.7.rst.in) (official-docs) -- "Universal Ctags doesn't load ~/.ctags at starting up time."
- [ctags-client-tools(7) source, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/man/ctags-client-tools.7.rst.in) (official-docs) -- "Some of pseudo-tags newly introduced in Universal Ctags project are disabled by default."
- [ctags-lang-python(7) source, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/man/ctags-lang-python.7.rst.in) (official-docs) -- "PythonEntryPoints parser emits tag entries having this role."
- [ctags-lang-python(7), Ubuntu resolute (6.2.1-1)](https://manpages.ubuntu.com/manpages/resolute/en/man7/ctags-universal-lang-python.7.html) (official-docs) -- "Package: universal-ctags 6.2.1-1; reference tags for imports require --extras=+r (paraphrase)"
- [Universal Ctags README](https://raw.githubusercontent.com/universal-ctags/ctags/master/README.md) (repo) -- "GNU make is assumed as the `make` command."
- [COPYING, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/COPYING) (repo) -- "Version 2, June 1991"
- [Homebrew formula universal-ctags.rb](https://raw.githubusercontent.com/Homebrew/homebrew-core/HEAD/Formula/u/universal-ctags.rb) (repo) -- "license "GPL-2.0-or-later""
- [News index](https://raw.githubusercontent.com/universal-ctags/ctags/master/docs/news.rst) (official-docs) -- "version 6.2.0 <news/6-2-0.rst>"
- [Changes in 6.2.0](https://raw.githubusercontent.com/universal-ctags/ctags/master/docs/news/6-2-0.rst) (official-docs) -- "JavaScript: don't extract local constants and variables defined in arrow functions"
- [Unreleased changes (HEAD)](https://raw.githubusercontent.com/universal-ctags/ctags/master/docs/news/HEAD.rst) (official-docs) -- "Messages for broken symlinks are now emitted at NOTICE level instead of WARNING."
- [parsers/python.c, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/parsers/python.c) (repo) -- "setTagEndLineToCorkEntry (lv->corkIndex, token->lineNumber);"
- [parsers/typescript.c, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/parsers/typescript.c) (repo) -- "updateTagLine (&e, token->lineNumber, token->filePosition);"
- [parsers/typescript.c, master](https://raw.githubusercontent.com/universal-ctags/ctags/master/parsers/typescript.c) (repo) -- "No setTagEndLine or endLine call found; emitTag uses updateTagLine (paraphrase)"
- [parsers/jscript.c, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/parsers/jscript.c) (repo) -- "updateTagLine (&e, token->lineNumber, token->filePosition);"


### How current coding agents retrieve code, and why
*Which shipping coding agents (Claude Code, Codex CLI, Cursor, Aider, Cline, OpenCode, Kiro, Sourcegraph Amp and Cody) use on-demand search with grep and file reads, which use a prebuilt index or embeddings, what reasons their makers give, and what that implies for a bolt-on index?*

The coding agents whose documentation I could open (Claude Code, Codex CLI, Cline's current SDK, OpenCode v1.0.0) work on demand through search, file reads and shell; Aider is the exception with a prebuilt tree-sitter symbol map, and Sourcegraph Cody swapped embeddings for its keyword search platform. Cursor, long the main embedding-index user, appears to have phased out semantic indexing in mid-2026 [uncertain]; Amp and Kiro could only be checked through search results [uncertain]. Makers' reasons are staleness, security and privacy, maintenance, reliability and the adequacy of agentic search. For this build, a bolt-on index must beat shell `rg`/`cat` on the cost of finished tasks, be reachable from the shell, stay fresh and keep answers small; none of the pages I opened shows that an index lowers finished-task cost.

**Key findings**
- Claude Code (tools reference, read 2026-12-24): on macOS, Linux and WSL the Grep and Glob tools are left out of the default set. Claude searches with `find` and `grep` through Bash (embedded `bfs`/`ugrep`), and hooks and permission rules see those searches as `Bash` calls. The April 20-24, 2026 release notes (v2.1.114-2.1.119) record the change. `--tools`, `--allowedTools`, removing Bash, a suitable subagent definition or Code Mode brings the tools back.
- So if the measured harness is Claude Code on a native Linux or macOS build, 'dedicated search tools never used' is partly a default of the harness, not only the model's choice: those search tools are absent by default. The Read tool still exists, so whole-file printing through the shell is a separate observation.
- Anthropic's Agent SDK article says: 'Semantic search is usually faster than agentic search, but less accurate, more difficult to maintain, and less transparent.' It suggests starting with agentic search and adding semantic search only for faster results or more variations.
- Anthropic's context-engineering post (2025-09-29) describes Claude Code as a hybrid: CLAUDE.md is loaded up front and glob, grep, head and tail fetch the rest just in time. It also says runtime exploration is slower than retrieving pre-computed data.
- Claude Code's creator reportedly wrote on X that early versions used RAG with a local vector database, and that agentic search worked better, was simpler and avoided security, privacy, staleness and reliability problems [uncertain: seen only in search results, x.com/bcherny/status/2017824286489383315; fetch refused].
- Claude Code does offer index-like navigation as an opt-in: code intelligence (LSP) plugins for 13 language entries. The docs say they reduce unnecessary file reads. The language server is not started in cloud sessions, and no measured saving is given on the pages read.
- Claude Code cost docs: CLI tools are 'still more context-efficient than MCP servers because they don't add any per-tool listing'. MCP tool definitions are deferred by default, so only tool names and server instructions load until a tool is used.
- Claude Code PreToolUse hooks can deny a call and show Claude the reason, and can add `additionalContext`. The docs also reference an `updatedInput` rewrite, used in the cost page's Bash hook example.
- Claude Code requires some models and files to be read in the conversation before being overwritten, and says viewing through Bash can satisfy this under the Edit tool's rules. Whether output from an external index counts is unverified [uncertain], so an agent may re-read a file it is about to edit.
- Codex CLI (openai/codex main): the GPT-5.2 prompt says to prefer `rg`/`rg --files` and to batch file reads such as `cat`, `rg`, `sed`, `ls`, `git show`, `nl`, `wc`. The GPT-6.2-Sol instructions in models.json say to reach first for `rg`. Reading is therefore shell-based here too. Licence Apache-2.0.
- I found no shipped semantic index in Codex CLI. Feature request openai/codex#5181 (semantic codebase indexing) appears still open; a third-party article says so as of v0.142.5 [uncertain].
- OpenCode (docs at tag v1.0.0, older than current V2): grep, glob and list use ripgrep and respect `.gitignore`; a `.ignore` file can re-include paths. Licence MIT. Search results say a custom or plugin tool with a built-in's name takes precedence [uncertain]; the dev-branch custom-tools source I opened did not say so.
- Cline: the current SDK docs list `read_files`, `search_codebase` ('Search the workspace') and `run_commands`, with no index or embeddings mentioned. Licence Apache-2.0. Cline's post 'Why Cline doesn't index your codebase' reportedly argues security (a second copy of the code) and that following imports beats chunk retrieval [uncertain: cline.bot fetch refused].
- Aider: builds a tree-sitter repository map of files and key signatures, ranks it with a graph algorithm over file dependencies, and fits it to `--map-tokens` (default 1k). It is sent with each change request. It is a deterministic, model-free prebuilt index, not embeddings. Licence Apache-2.0. The 2023 post gives richer signatures and easier installation than ctags as reasons; it does not compare against grep or embeddings.
- Sourcegraph Cody (docs repo FAQ): Cody Enterprise 'does not support embeddings ... replaced them with Sourcegraph Search'. Reasons given: scaling across and to larger repos, and security with low maintenance. The replacement is still a prebuilt search platform, so this is a move away from embeddings, not from indexing.
- Cursor, November 2025 (cursor.com/blog/semsearch): grep plus semantic search gave 12.5% higher accuracy on codebase questions, +0.3% code retention (larger on big repos) and 2.2% more dissatisfied follow-ups without it [uncertain: search results only; fetch refused]. These are not cost measurements.
- Cursor, July 2026: staff on the Cursor forum (thread 165899) reportedly said semantic indexing is being phased out for Instant Grep, a local text-search index, because the semantic path no longer helped meaningfully; an Explore subagent runs parallel searches in its own context [uncertain: search results only; fetch refused].
- Amp: search is done by a read-only subagent or finder plugin returning files and line ranges; I found no official statement on whether it uses embeddings [uncertain]. Kiro: built-in tree-sitter symbol search and outlines (18 languages), optional LSP through `/code init`, and an experimental CLI `/knowledge` base using BM25 or all-MiniLM-L6-v2 embeddings [uncertain: search results only].
- CodeGraph (MIT, tree-sitter-style bolt-on graph index), vendor benchmark re-measured 2026-08-05 on Claude Opus 4.8: 7 repos, one architecture question each, median of 4 runs; claims 44% cheaper and 62% fewer tokens. Savings ranged from about 0% (Gin) to 78%. These are questions, not finished code-changing tasks.
- The same README reports about 80% more retrieval text left in context at session end (67k vs 18k tokens on VS Code), a direct cost risk under cache re-reads. It also reports that 26 of 28 control runs reached the tool through Bash until it was blocked, so a benchmark baseline can be contaminated.
- CodeGraph steers agents with MCP server instructions (including trusting results without re-checking by grep), a single listed tool, a CLAUDE.md section, and an optional Codex prompt hook.
- Independent single-author tests of CodeGraph reportedly reproduced fewer tool calls but not the cost saving (about +7% cost on Hono; +10.8% in another test where the tool was barely called) [uncertain: search results only; pages refused].
- A 2026 preprint (arXiv 2608.13568) reportedly found grep-only localisation was not beaten on cost by a language server, and agents given both never chose the server [uncertain: search result only; arXiv fetch refused].

**Recommendations**
- State in the spec that shipping practice leans to on-demand lexical search. Treat a bolt-on index as something to prove, with cost per finished task against the plain agent at equal quality, not retrieval accuracy or tool-call counts.
- Offer the lookup as a CLI run through the shell first. It matches the measured behaviour, avoids a per-tool listing, and every harness checked has a shell. Treat MCP as optional.
- Make redirection explicit per harness. In Claude Code, match `Bash` in PreToolUse and parse whole-file printing commands and `grep`/`find`; a matcher on Read or Grep alone would miss the behaviour measured. For OpenCode and Codex, mark the mechanism unproven until checked in current official docs.
- Say which harness defaults shaped the evidence, especially whether Grep and Glob were present in the eight measured sessions.
- Take queries as identifiers, paths and line ranges, not plain language. The measured sessions used no plain-language search, and no model is allowed in the retrieval path.
- Answer the makers' objections as testable guarantees: freshness checked at query time, local storage only, no embeddings or external service, ignore and permission rules respected, and plain shell search still available as a fallback.
- Cap response size and count the tokens that stay in context for later cache re-reads. An answer that is larger or repeated can raise cost even when tool calls fall.
- In the experiment, record whether the tool was actually called and whether the agent then re-read the same file. Make low adoption or frequent re-reading a stop result. Block the tool from the baseline arm.
- Name Aider's repo map and CodeGraph as prior art with their licences (Apache-2.0, MIT), and LSP plugins as the built-in alternative. Do not add embeddings.
- Do not use vendor figures (Cursor accuracy, CodeGraph 44% cheaper) as evidence that the cost target can be reached. Label them as vendor measurements on other tasks.
- Verify the Cursor, Amp and Kiro statements against their own pages before the spec states them as fact; otherwise keep them marked uncertain.

*As of: 2026-12-24. Claude Code docs and openai/codex main as read that day; OpenCode tool docs from tag v1.0.0; Cursor, Amp and Kiro statements come from search results only [uncertain].*

**Sources**
- [Claude Code tools reference (Glob, Grep, LSP, Read, Write)](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "On macOS, Linux, and WSL, Claude Code leaves Glob and Grep out of the default tool set, and Claude searches with `find` and `grep` through the Bash tool instead."
- [Claude Code What's new, Week 17, April 20-24, 2026](https://code.claude.com/docs/en/whats-new/2026-w17) (official-docs) -- "Native macOS and Linux builds replace the `Glob` and `Grep` tools with embedded `bfs` and `ugrep` available through Bash"
- [Claude Code: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "Tools like `gh`, `aws`, `gcloud`, and `sentry-cli` are still more context-efficient than MCP servers because they don't add any per-tool listing."
- [Claude Code: Code intelligence plugins](https://code.claude.com/docs/en/plugins/code-intelligence) (official-docs) -- "finds definitions and references by symbol instead of by text search"
- [Claude Code hooks reference (first 100,000 characters read)](https://code.claude.com/docs/en/hooks) (official-docs) -- "Claude Code reads the JSON decision, blocks the tool call, and shows Claude the reason."
- [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works) (official-docs) -- "Code intelligence | See type errors and warnings after edits, jump to definitions, find references (requires code intelligence plugins)"
- [Building agents with the Claude Agent SDK](https://claude.com/blog/building-agents-with-the-claude-agent-sdk) (article) -- "Semantic search is usually faster than agentic search, but less accurate, more difficult to maintain, and less transparent."
- [Anthropic: Effective context engineering for AI agents (2025-09-29)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) (article) -- "runtime exploration is slower than retrieving pre-computed data"
- [openai/codex: gpt_5_2_prompt.md](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/gpt_5_2_prompt.md) (repo) -- "especially file reads, such as `cat`, `rg`, `sed`, `ls`, `git show`, `nl`, `wc`."
- [openai/codex: models.json (GPT-6.2-Sol instructions)](https://raw.githubusercontent.com/openai/codex/main/codex-rs/models-manager/models.json) (repo) -- "When you search for text or files, you reach first for `rg` or `rg --files`;"
- [openai/codex LICENSE](https://raw.githubusercontent.com/openai/codex/main/LICENSE) (repo) -- "Apache License, Version 2.0"
- [Aider docs source: repository map](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/repomap.md) (official-docs) -- "Paraphrase: files are graph nodes and dependencies are edges; the map is fitted to --map-tokens, default 1k."
- [Aider post source: building a better repository map with tree-sitter (2023)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/_posts/2023-10-22-repomap.md) (article) -- "The map is richer, showing full function call signatures and other details straight from the source files."
- [Aider LICENSE](https://raw.githubusercontent.com/Aider-AI/aider/main/LICENSE.txt) (repo) -- "Apache License, Version 2.0, January 2004"
- [OpenCode tools docs source, tag v1.0.0](https://raw.githubusercontent.com/sst/opencode/v1.0.0/packages/web/src/content/docs/tools.mdx) (official-docs) -- "Internally, tools like `grep`, `glob`, and `list` use ripgrep under the hood."
- [OpenCode LICENSE](https://raw.githubusercontent.com/anomalyco/opencode/dev/LICENSE) (repo) -- "MIT License"
- [Cline SDK tools docs source](https://raw.githubusercontent.com/cline/cline/main/docs/sdk/tools.mdx) (official-docs) -- "search_codebase: Search the workspace"
- [Cline README](https://raw.githubusercontent.com/cline/cline/main/README.md) (repo) -- "Apache 2.0 © 2026 Cline Bot Inc."
- [Sourcegraph docs source: Cody FAQ](https://raw.githubusercontent.com/sourcegraph/docs/main/docs/cody/faq.mdx) (official-docs) -- "Cody does not support embeddings on Cody Enterprise because we have replaced them with Sourcegraph Search."
- [CodeGraph README (vendor benchmark, 2026-08-05)](https://raw.githubusercontent.com/colbymchenry/codegraph/main/README.md) (repo) -- "88% fewer tool calls · 53% faster · 62% fewer tokens · 44% cheaper"


### Published measurements of retrieval's effect on finished tasks and cost
*What do published studies and benchmarks report about how retrieval quality, oracle context or repository maps change task success, token use and dollar cost on finished coding tasks, and how large are the effects compared with the 35 percent reading share measured here?*

I found no published result showing that a pull-style retrieval tool cuts finished-task cost by anything near the 35% reading share at equal quality. The closest controlled ablation I opened (a structural index on vs off) reports cost per task down about 3% (not significant), and cost per solved task down about 19% because more tasks were solved; one 30% saving comes from a setup that removed the local code. Pushing extra context in (repository context files, retrieved code) is reported to raise bills by 20-42% [uncertain], and large token-per-lookup claims do not carry over to dollars. Most arXiv and blog pages could not be opened, so paper figures marked [uncertain] come from search-tool summaries and are leads to verify, not citations.

**Key findings**
- SCALE (arithmetic on the brief's figure, model): reading is 35.0% of cost, so removing all reading text with no other change gives at best 0.65 of baseline. A 0.60 result needs savings outside reading, such as fewer turns. If retrieval still returns half the text, the saving is about 17.5%. I have not seen EVIDENCE.md, so I don't know whether the 35.0% includes later cache re-reads of the read text.
- MEASURED, opened, closest ablation (SuperCoder eval repo; Claude Opus 4.7; 91 instances x 3 arms x 3 seeds; Go, Java, Python), index on vs off: resolve 50.4% vs 41.9% (paired delta +7.9 pp, p=0.003); mean cost per cell $1.15 vs $1.19 (about -3.4%, p=0.73); cost per solved $2.30 vs $2.84 (about -19%); turns 28.3 vs 36.2; tokens 10.1k vs 11.1k as printed. Percentages are my calculation. The index is call graph plus embeddings, so it is not a pure deterministic-lookup test.
- MEASURED, opened (Sourcegraph CodeScaleBench technical report; Claude Haiku 4.5; large and multi-repo tasks): cost per task $0.7333 to $0.5121 (-30.16%, 392 pairs); reward +0.0349 (370 pairs, 95% CI +0.0130 to +0.0579). The MCP arm had local source removed, so retrieval was forced. The report does not say whether server-side search charges are in the cost. It states cache reads at $1/Mtok, so check its pricing before reuse. It is vendor-run.
- The same Sourcegraph benchmark is mixed by suite (official results page, first 100,000 characters read). Baseline vs MCP reward: fix 0.414 vs 0.521; refactor 0.799 vs 0.662; debug 0.667 vs 0.601; feature 0.631 vs 0.596. Several baseline rows are flagged as below the minimum task count.
- MEASURED, opened (claude-context evaluation; GPT-4o-mini; 30 SWE-bench Verified instances needing two file edits; 3 runs): semantic search added to grep cut tokens 73,373 to 44,449 (-39.4%) and tool calls 8.3 to 5.3, with retrieval F1 0.40 in both arms. The table reports no resolve rate and no dollar cost.
- VENDOR, opened (jCodeMunch README): 96.3% fewer tokens per lookup on 15 lookups, but 15-25% tool-layer savings in a 50-iteration A/B on one Vue/Firebase codebase (Claude Sonnet 4.6), with success 80% vs 72% and mean cache creation -10.5%. Licence: free non-commercial, paid for commercial use.
- ADOPTION, opened (jCodeMunch README): "In the sessions we measured, agents used it when the user asked for it by name", and installation alone does not break the brute-reading habit. It offers a CLAUDE.md line and opt-in advisory hooks.
- SHELL INTERCEPTION, opened (rtk README): a hook rewrites shell commands such as ls, grep and rg; built-in Read, Grep and Glob pass through by default. The README says a 90% cut in command output is not a 90% cut in cost and gives no end-to-end cost measurement. Licence: Apache-2.0 plus BUSL-1.1 for the engine; rtk-oss is Apache-2.0 only.
- RETRIEVAL QUALITY ONLY, opened (Agent Retrieval Bench, 345 samples): a RepoMap method has Recall@20 0.6333 and the best budgeted yield at 8k tokens (0.3788), against lexical 0.4940 and BM25 0.4452 Recall@20. The README says it does not measure end-to-end repair. Code and docs are MIT.
- Token-only claims with no task outcome (opened): semble about 99% fewer tokens than grep+read, with an assumed full-file-read baseline (MIT). code-review-graph median 63x vs reading the whole codebase but 6.65x vs grep plus top-3 reads (MIT). SWE-Pruner 23-54% token reduction (MIT). FastContext up to 60.3% fewer main-agent tokens and up to +5.5 score (MIT; page read is a copy at evalstate/fastcontext).
- OLDER, 2024, opened (Aider post): 79/300 = 26.3% on SWE-bench Lite using a repository map. The post has no repo-map ablation and no cost figures, so it does not show what the map is worth.
- LEAD, not opened, arXiv 2611.22238 'Context Has a Price': adding a retrieved evidence package cut read and search commands 18-34% but raised bills 33-42% with cached input at one tenth the price, with no measurable resolution gain; mostly open Qwen and Gemma models [uncertain]. This is the most directly relevant counter-evidence. Two versions reportedly differ.
- LEAD, not opened, arXiv 2602.11988 'Evaluating AGENTS.md': repository context files raised inference cost about 20-23% with no meaningful success gain, and repository overviews did not help [uncertain].
- LEAD, not opened, oracle context. SHERLOC (arXiv 2606.24820): oracle findings lifted Qwen3-Coder-30B resolve from 44.7% to 76.0% [uncertain]. SWE Context Bench (arXiv 2602.08316): oracle context cost $0.77 per instance vs $0.79 with none, about -2.5% [uncertain]; it is a context-reuse setting, not gold-file localization. SWE-Explore (arXiv 2606.07297): missing core context is the main failure mode [uncertain].
- LEAD, not opened, arXiv 2607.09691: with gold files already given to a single-shot agent, compressed context matched whole files at 19K vs 94K context tokens per resolved issue [uncertain].
- LEAD, not opened, independent cost tests of the rtk shell compressor: JetBrains (July 2026, 80 clean pairs, Claude Sonnet 5) median cost per task +7.6% at low effort and about unchanged at high effort [uncertain]; Kontext +3.7% with an interval spanning zero [uncertain].
- LEAD, not opened, token mix. arXiv 2604.22750: for Sonnet 4.5 under OpenHands, cache reads are 95% of tokens but 52% of cost; output is 0.8% of tokens but 22% [uncertain]. SWE-Pruner paper: reads are 76.1% of tokens (not dollars) in Mini-SWE-Agent [uncertain].
- LEAD, not opened, arXiv 2612.15434 'Six Pitfalls': ignoring cache accounting flipped the sign of a cost effect for 3 of 6 models, execution order moved mean cost by 1.75x to 3.82x, and cost per solved task differed sharply from cost per task [uncertain].

**Recommendations**
- Do not promise 0.60. On the brief's 35.0% figure, reading substitution alone cannot reach it (ceiling 0.65, model). Any estimate beyond that must show where fewer turns or fewer re-reads come from and be labelled a guess.
- Define the target as total dollar cost divided by solved tasks, with a separate requirement that the solve rate is not lower than the plain agent's. Also report cost per task, because the index ablation gave about -3% on one and -19% on the other.
- Never use tokens per lookup, tool-output bytes or a tool's own savings counter as the success measure. Price every run by cache write, cache read, uncached input and output.
- Prefer replacing reads over adding context: no automatic repo map or retrieved bundle injected at session start. Return bounded, pulled spans, and give each command a hard size limit.
- Treat adoption as a gate with its own number: the share of read text that goes through the tool. Since the measured sessions read through the shell, test redirection at the shell (hook or wrapper) as well as an instruction line, and count fallbacks to whole-file printing.
- Make the first experiment an upper bound: a hand-built perfect retrieval result delivered through the intended tool, against the plain agent, on fresh tasks. As a proposed stop rule (guess), stop if cost per solved task is above 0.85 of baseline or the solve rate drops.
- Run paired, repeated, order-randomised runs with the same cache conditions, and report an interval. Eight single runs on one repository cannot resolve effects of 3-20%.
- Open and check arXiv 2611.22238, 2602.11988, 2602.08316, 2606.24820, 2604.22750 and 2612.15434 and the JetBrains rtk post before the spec cites them. Until then, keep them marked as unverified.

*As of: 2026-12-24*

**Sources**
- [SuperCoder evaluation repository (Code Isn't Memory: index on/off ablation), README](https://raw.githubusercontent.com/TransformerOptimus/supercoder-eval/main/README.md) (repo) -- "| Mean cost per cell | **$1.15** | $1.19 | $1.32 |"
- [Sourcegraph CodeScaleBench technical report](https://raw.githubusercontent.com/sourcegraph/CodeScaleBench/public/docs/technical_reports/TECHNICAL_REPORT.md) (repo) -- "MCP reduces average cost per task from $0.7333 to $0.5121 (-30.16%)."
- [Sourcegraph CodeScaleBench official results](https://raw.githubusercontent.com/sourcegraph/CodeScaleBench/main/docs/official_results/README.md) (repo) -- "csb_sdlc_fix: baseline 0.414 / 0.515 (33), MCP 0.521 / 0.651 (149)"
- [claude-context evaluation README](https://raw.githubusercontent.com/zilliztech/claude-context/master/evaluation/README.md) (repo) -- "| Average Token Usage | 73,373 | 44,449 | -39.4% |"
- [jCodeMunch MCP README](https://raw.githubusercontent.com/jgravelle/jcodemunch-mcp/main/README.md) (repo) -- "In the sessions we measured, agents used it when the user asked for it by name."
- [rtk README](https://raw.githubusercontent.com/rtk-ai/rtk/master/README.md) (repo) -- "The hook rewrites shell commands."
- [Agent Retrieval Bench README](https://raw.githubusercontent.com/eyuansu62/agent-retrieval-bench/main/README.md) (repo) -- "| RepoMap | 0.6333 | 0.2158 | 0.3788 |"
- [semble README](https://raw.githubusercontent.com/MinishLab/semble/main/README.md) (repo) -- "Uses ~99% fewer tokens than grep+read."
- [code-review-graph README](https://raw.githubusercontent.com/tirth8205/code-review-graph/main/README.md) (repo) -- "| fastapi | 948,793 | 2,653 | 357.6x |"
- [SWE-Pruner README](https://raw.githubusercontent.com/Ayanami1314/swe-pruner/master/README.md) (repo) -- "23-54% token reduction"
- [FastContext README (copy at evalstate/fastcontext)](https://raw.githubusercontent.com/evalstate/fastcontext/main/README.md) (repo) -- "Up to 60.3% fewer main-agent tokens."
- [Aider: SWE-bench Lite results post (May 2024, older than most of the range)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/_posts/2024-05-22-swe-bench-lite.md) (article) -- "Aider instead uses a repository map to help the LLM understand the layout, code structure, and content of a git repo."


### Tree-sitter outlines and reading only the needed parts of a file
*How do tree-sitter parsing, queries and incremental re-parsing work and what do they cost (time, memory, binary size, Node bindings or WASM, licence per grammar), and what measured token savings and failure cases exist for tools that return a file outline plus expandable exact ranges in place of whole files?*

Tree-sitter (MIT, C11) can produce outlines with exact ranges from ordinary deterministic code. It returns usable trees for broken files, and incremental re-parsing only matters if a long-lived process keeps the old tree. For a Node tool, web-tree-sitter with vetted .wasm grammars avoids the peer-version conflicts among the native grammar packages, at a speed cost I could not reliably quantify. I found large vendor-reported token cuts per lookup, but no independent measurement showing that outline plus exact ranges lowers the billed cost of finished tasks at equal quality. The build should treat that saving as untested and prove it in the first experiment.

**Key findings**
- Mechanics: the runtime is pure C11 with no dependencies and is designed to return useful trees despite syntax errors. To re-parse, apply ts_tree_edit to the old tree, then parse with that tree so unchanged structure is shared. ts_tree_get_changed_ranges may return ranges slightly larger than the real change. Trees are cheap to copy, but one TSTree instance is not thread safe (master docs and api.h, read 2026-12-24).
- Big O (estimate, not from an opened source) [uncertain]: first parse is about O(n) in file size for typical code, with worse GLR cases on ambiguous or broken input. Incremental re-parse follows Wagner-Graham, commonly stated as O(t + s log N) for t new tokens and s edit sites; the tree-sitter docs list that paper as underlying research, but I did not open it. A full outline query or walk is about O(n).
- Queries are S-expression patterns with captures and field names. MISSING nodes are not matched by (ERROR) queries, so both must be checked. A query cursor given a match limit silently drops the earliest-starting match when the limit is exceeded; by default there is no limit.
- The tags.scm convention captures @definition.kind, @reference.kind and @name per language. tree-sitter-python's tags.scm covers module-level constants, classes, functions and calls.
- Exact-range trap (Python): decorators sit on a decorated_definition node that wraps function_definition or class_definition, and comments are grammar 'extras'. A range taken from the definition node therefore omits decorators and preceding comments.
- ABI: the current library and web-tree-sitter 0.25+ accept parser ABI 13 to 15. Some prebuilt .wasm grammars use an older dynamic-linking format and must be rebuilt with a current CLI. There are no timeout functions in api.h; a parse is cancelled through progress_callback.
- npm on 2026-12-24, all MIT: web-tree-sitter 0.27.3 (4.7 MB unpacked, no runtime dependencies); tree-sitter native binding 0.25.1 (4.5 MB, depends on node-addon-api and node-gyp-build); tree-sitter-cli 0.27.3. The core repository LICENSE is MIT, copyright 2018 Max Brunsfeld.
- Grammars (version, MIT, unpacked size, native peer range): python 0.25.0, 7.5 MB, ^0.25.0; javascript 0.25.0, 6.5 MB, ^0.25.0; typescript 0.23.2, 38.8 MB, ^0.21.0; go 0.25.0, 3.8 MB, ^0.25.0; rust 0.24.0, 15.0 MB, ^0.22.1; java 0.23.5, 6.2 MB, ^0.21.1; c 0.24.1, 9.0 MB, ^0.22.4.
- More grammars (same fields, all MIT): cpp 0.23.4, 42.4 MB, ^0.21.1; c-sharp 0.25.1, 69.4 MB, ^0.25.0; ruby 0.23.1, 30.8 MB, ^0.21.1; php 0.24.2, 29.8 MB, ^0.22.4; bash 0.25.1, 20.3 MB, ^0.25.0. Unpacked size is the whole npm package, not the per-language binary actually loaded. Per-grammar .wasm sizes were not verified [uncertain].
- Prebuilt WASM bundles: @vscode/tree-sitter-wasm 0.3.1 (MIT per npm, 22.1 MB unpacked) lists Go, CSS, PHP, Bash, Java, Ruby, regex, Python, JavaScript and TypeScript grammars as build dependencies. tree-sitter-wasms 0.1.13 (Unlicense for the package, 51.8 MB) was built with tree-sitter-cli ^0.20.8, so its files may not load in current web-tree-sitter [uncertain].
- Time and memory, one vendor benchmark on an arm64 MacBook Air: parsing and walking one 1.9 MB Go file took 0.31 s (treescan) or 0.75 s (go-tree-sitter) with about 107-108 MiB peak memory, roughly 60 bytes of process peak per source byte by my division. 10,000 generated Go files took 0.47 s or 0.93 s with about 10-11 MiB peak. No measurement for Node or WASM was opened.
- WASM vs native: the web-tree-sitter README says .wasm under Node is 'considerably slower' than the Node bindings. A figure of 1.76x parse-only time on an Apple M4 with Node 24 appeared only in a search summary [uncertain].
- Native binding risks: issue threads report tree-sitter 0.25.0 and 0.22.4 failing to compile on Node 24 because C++20 is not set (tree-sitter/node-tree-sitter#268) [uncertain]. node-tree-sitter master reads string input in 32,768-unit chunks by default; issue #199 reports parse failure at or above the buffer size, and I did not confirm whether a released version still does that [uncertain].
- Grammar failure case: C and C++ macros (export or annotation macros) can turn declarations into ERROR nodes or silently lose a class and its members, per issue reports such as tree-sitter/tree-sitter-cpp#293 [uncertain].
- Per-lookup savings (vendor): jCodeMunch reports 96.3% fewer tokens than grep-top-3 across 15 lookups on three repos. Its own A/B (one codebase, 50 iterations, Claude Sonnet 4.6) reports only 15-25% tool-layer savings after fixed overhead, success up from 72% to 80%, and cache creation down 10.5%. Its licence is free for non-commercial use only.
- Quality trade-off: the Codebase-Memory README reports 10x lower token use and 2.1x fewer tool calls on 31 repos (MIT per README badge). The paper's abstract, seen only via search, gives answer quality of 83% against 92% for plain file exploration [uncertain]. It is a graph tool, not an outline reader.
- Other claims: repomix --compress (tree-sitter signatures, MIT) states about 70% token reduction with no method and calls the feature experimental. tilth (MIT) outlines files over about 6,000 tokens, has retired its cost benchmark and makes no cost claim, and notes that smaller models sometimes use built-in Bash and Grep instead.
- Shipping designs: Zed returns a symbol outline with line ranges for files over 16,384 bytes and the first 1 KB when no symbols exist. Its tool description has to say the outline is a successful response and not to retry without line numbers. Zed issues #60816 and #67081 report agents stuck after getting an outline, one falling back to the terminal [uncertain]. SWE-agent's viewer shows 100 lines per turn; Aider's tree-sitter repo map defaults to about 1k tokens with no published measurement.
- Edit interaction (Claude Code docs): read-before-edit applies, a PARTIAL view read does not count, Claude Opus 4.6, Haiku 4.5 and older always require the read, and newer models may edit an unread file under stated conditions. The docs I read do not say whether an MCP outline or range tool satisfies the check [uncertain].
- Token cuts are not bill cuts: arXiv 2607.12161 reports 38.4% fewer tool-output tokens but 6.8% higher billed cost, and edit success falling from 27/40 to 15/40 when compression altered edit anchors. It tested output compression, not outlines, and was seen only through search summaries (arXiv was blocked) [uncertain].
- Related leads seen only as search summaries: SWE-Pruner (arXiv 2601.16746) says reads are about 76% of tokens in Mini-SWE-Agent; SWELSP (arXiv 2612.29124), an LSP symbol tool, claims 10-30% API cost reduction at maintained performance [uncertain]. None of these measured a tree-sitter outline on its own.
- Break-even model, not a measurement: at $8 cache write, $0.20 cache read and $20 output per million tokens, one extra request at an assumed 60k context with 150 output tokens costs about $0.012 + $0.003 = $0.015. That equals cache-writing about 1,900 tokens. An outline-then-expand sequence that adds a request must avoid more than that plus the outline's own tokens; later re-reads of avoided text lower the threshold.

**Recommendations**
- Use web-tree-sitter (WASM). Build or vendor pinned .wasm grammars with the matching CLI, load each only when first needed, and ship each grammar's MIT notice. Test that every shipped .wasm loads under the minimum supported Node version.
- Measure before fixing limits: on the repository's own files, time grammar load, cold outline and peak memory, both native and WASM. A starting pass mark of p95 under 200 ms per cold call for files up to 5,000 lines is an estimate to be fixed before the run.
- Do not build a daemon or incremental re-parsing in the first phase. Parse the file on each call and cache the outline by content hash. State build and update as O(n) per changed file and lookup as O(1) by hash plus O(k) in returned size.
- Return only byte-exact slices of the current file with real line numbers, never re-rendered or elided code presented as source. Ranges must include decorators and adjacent comments, with a test that compares returned bytes to the file.
- Set explicit fallbacks: whole file below a size threshold (compare about 4k and 6k tokens); line-window output for unsupported languages, files with no symbols or very long lines; and a visible warning on ranges that contain ERROR or MISSING nodes, so the outline is never presented as complete.
- Let one call take several symbols, and consider returning the outline together with the bodies the agent asked for, so the tool does not add a round trip. Count extra requests in the experiment.
- Given the evidence that agents in the measured sessions print whole files through the shell, do not assume a new outline tool will be called. Measure call rate and whole-file re-reads, and state in the tool's output that the outline is a successful answer.
- In the first experiment, include an edit after an outline or range read in each harness, including a Claude model that requires read-before-edit. A forced re-read would cancel the saving.
- Label per-lookup figures such as 96% or 70% as vendor per-lookup claims and keep them out of the target arithmetic. Judge success by billed cost per successfully finished task.
- Start the language list with what the experiment repository needs (Python), then add JavaScript and TypeScript; leave C and C++ on the fallback until macro failures are tested.
- Do not copy code from jCodeMunch (non-commercial licence) or the Serena application (GPL-3.0-or-later; only its SolidLSP part is MIT).

*As of: 2026-12-24 (npm versions and master-branch docs as fetched on that date)*

**Sources**
- [Tree-sitter documentation: introduction (source file)](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/index.md) (official-docs) -- "Its runtime library is written in pure C11"
- [Tree-sitter documentation: advanced parsing](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/using-parsers/3-advanced-parsing.md) (official-docs) -- "Individual `TSTree` instances are _not_ thread safe"
- [Tree-sitter C API header (api.h)](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/lib/include/tree_sitter/api.h) (repo) -- "the earliest-starting match will silently be dropped to make room for further matches"
- [Tree-sitter query syntax](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/using-parsers/queries/1-syntax.md) (official-docs) -- "(MISSING identifier)"
- [Tree-sitter code navigation (tags)](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/4-code-navigation.md) (official-docs) -- "Our convention is to use a syntax capture following the `@role.kind` capture name format."
- [Tree-sitter LICENSE](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/LICENSE) (repo) -- "Copyright (c) 2018 Max Brunsfeld"
- [web-tree-sitter README](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/lib/binding_web/README.md) (official-docs) -- "executing `.wasm` files in Node.js is considerably slower than running Node.js bindings"
- [node-tree-sitter README](https://raw.githubusercontent.com/tree-sitter/node-tree-sitter/master/README.md) (repo) -- "This is much faster than the first parse."
- [node-tree-sitter src/parser.cc](https://raw.githubusercontent.com/tree-sitter/node-tree-sitter/master/src/parser.cc) (repo) -- "buffer.resize(static_cast<uint64_t>(32 * 1024));"
- [tree-sitter-python grammar.js](https://raw.githubusercontent.com/tree-sitter/tree-sitter-python/master/grammar.js) (repo) -- "decorated_definition: $ => seq( repeat1($.decorator), field('definition', ..."
- [tree-sitter-python queries/tags.scm](https://raw.githubusercontent.com/tree-sitter/tree-sitter-python/master/queries/tags.scm) (repo) -- "(class_definition name: (identifier) @name) @definition.class"
- [npm: web-tree-sitter latest](https://registry.npmjs.org/web-tree-sitter/latest) (other) -- "version 0.27.3, license MIT, unpackedSize 4710179"
- [npm: tree-sitter (native binding) latest](https://registry.npmjs.org/tree-sitter/latest) (other) -- "version 0.25.1, license MIT"
- [npm: tree-sitter-cli latest](https://registry.npmjs.org/tree-sitter-cli/latest) (other) -- "version 0.27.3, license MIT"
- [npm: tree-sitter-python latest](https://registry.npmjs.org/tree-sitter-python/latest) (other) -- "0.25.0, MIT, peer tree-sitter ^0.25.0"
- [npm: tree-sitter-javascript latest](https://registry.npmjs.org/tree-sitter-javascript/latest) (other) -- "0.25.0, MIT, peer tree-sitter ^0.25.0"
- [npm: tree-sitter-typescript latest](https://registry.npmjs.org/tree-sitter-typescript/latest) (other) -- "0.23.2, MIT, peer tree-sitter ^0.21.0"
- [npm: tree-sitter-go latest](https://registry.npmjs.org/tree-sitter-go/latest) (other) -- "0.25.0, MIT, peer tree-sitter ^0.25.0"
- [npm: tree-sitter-rust latest](https://registry.npmjs.org/tree-sitter-rust/latest) (other) -- "0.24.0, MIT, peer tree-sitter ^0.22.1"
- [npm: tree-sitter-java latest](https://registry.npmjs.org/tree-sitter-java/latest) (other) -- "0.23.5, MIT, peer tree-sitter ^0.21.1"
- [npm: tree-sitter-c latest](https://registry.npmjs.org/tree-sitter-c/latest) (other) -- "0.24.1, MIT, peer tree-sitter ^0.22.4"
- [npm: tree-sitter-cpp latest](https://registry.npmjs.org/tree-sitter-cpp/latest) (other) -- "0.23.4, MIT, peer tree-sitter ^0.21.1"
- [npm: tree-sitter-c-sharp latest](https://registry.npmjs.org/tree-sitter-c-sharp/latest) (other) -- ""version":"0.25.1", "license":"MIT", "unpackedSize":69409841"
- [npm: tree-sitter-ruby latest](https://registry.npmjs.org/tree-sitter-ruby/latest) (other) -- "0.23.1, MIT, peer tree-sitter ^0.21.1"
- [npm: tree-sitter-php latest](https://registry.npmjs.org/tree-sitter-php/latest) (other) -- "0.24.2, MIT, peer tree-sitter ^0.22.4"
- [npm: tree-sitter-bash latest](https://registry.npmjs.org/tree-sitter-bash/latest) (other) -- "0.25.1, MIT, peer tree-sitter ^0.25.0"
- [npm: @vscode/tree-sitter-wasm latest](https://registry.npmjs.org/@vscode/tree-sitter-wasm/latest) (other) -- "0.3.1, MIT, unpackedSize 22082102"
- [npm: tree-sitter-wasms latest](https://registry.npmjs.org/tree-sitter-wasms/latest) (other) -- "0.1.13, Unlicense, unpackedSize 51769841"
- [treescan README (parse time and memory benchmark)](https://raw.githubusercontent.com/whaaaley/treescan/main/README.md) (repo) -- "One 1.9 MB file | treescan | 0.31 s | 108.4 MiB"
- [jCodeMunch MCP README](https://raw.githubusercontent.com/jgravelle/jcodemunch-mcp/main/README.md) (repo) -- "Against a grep-and-read agent: 96.3% fewer tokens per lookup on average."
- [codebase-memory-mcp README](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/README.md) (repo) -- "10× lower token use ... 2.1× fewer tool calls"
- [Repomix README](https://raw.githubusercontent.com/yamadashy/repomix/main/README.md) (repo) -- "Reduces token usage by ~70% while preserving semantic meaning."
- [tilth README](https://raw.githubusercontent.com/jahala/tilth/main/README.md) (repo) -- "tilth makes no cost claim"
- [Zed agent outline.rs](https://raw.githubusercontent.com/zed-industries/zed/main/crates/agent/src/outline.rs) (repo) -- "AUTO_OUTLINE_SIZE, which is 16,384 bytes"
- [Zed agent read_file_tool.rs](https://raw.githubusercontent.com/zed-industries/zed/main/crates/agent/src/tools/read_file_tool.rs) (repo) -- "This outline IS a successful response - use the line numbers to read specific sections with start_line/end_line."
- [Claude Code tools reference (Read and Edit behavior)](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "a read cut short with a [`PARTIAL view` notice](#large-files) doesn't count"
- [Claude Code: manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "reducing unnecessary file reads when exploring unfamiliar code"
- [Aider: building a repository map with tree-sitter (2023-10-22)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/_posts/2023-10-22-repomap.md) (article) -- "concise map of your whole git repository"
- [SWE-agent: agent-computer interface](https://raw.githubusercontent.com/SWE-agent/SWE-agent/main/docs/background/aci.md) (official-docs) -- "this file viewer works best when displaying just 100 lines in each turn"
- [Serena README](https://raw.githubusercontent.com/oraios/serena/main/README.md) (repo) -- "symbol overview (file outline)"


### Repository maps
*How are repository maps built and ranked (for example Aider's graph-ranked map), how large are they in tokens at different repository sizes, where do they sit in the prompt, and what measured effect do they have on success and cost?*

Repository maps are deterministic (tree-sitter symbols, a reference graph, usually PageRank, cut to a token budget) and sit in the stable front of the prompt, but I found no measurement showing they reliably lower finished-task cost at equal quality. The with/without results I could open are small, mostly self-reported and mixed: a map or index is cheaper in some large-repo or lookup cases, dearer on several small and mid-size repos, and one project found its ranked map never beat an unranked outline of the same size. For this build, treat a map as at most a small supporting part that must pass its own A/B test, not as the main road; that is my judgement from weak evidence, and none of it reproduces agents that read whole files through the shell.

**Key findings**
- Aider ranking (repomap.py, main branch): a file graph with an edge from each referencing file to each defining file per shared identifier, scored by personalised PageRank. Edge weight is mul × sqrt(num_refs). Multipliers are ×10 for identifiers mentioned in chat, ×10 for snake, kebab or camel names of 8+ characters, ×0.1 for a leading underscore, ×0.1 when defined in more than 5 files, and ×50 when the referencing file is in chat.
- Aider fitting and caching: a binary search over the number of ranked tags fits the token budget and stops within 15% of it. Tokens for long text are estimated from a sample of about 100 lines. Tags are cached on disk by file mtime. Refresh modes are auto (default), always, files and manual.
- Aider budget: the docs and 2023 post say 1k tokens. Current code differs: with --map-tokens unset, main.py calls get_repo_map_tokens(), which returns max_input_tokens/8 clipped to 1024–4096 (1024 if the window is unknown). With no files in chat the budget is multiplied by --map-multiplier-no-files (CLI default 2), capped by the context window minus 4096.
- Aider placement (chat_chunks.py): the order is system, examples, read-only files, repo map, history, chat files, current message, reminder. The map is sent as a user message with a canned assistant reply. With prompt caching on (off by default), a cache breakpoint is set after the map.
- Aider 0.59.0 made the repo map deterministic with improved caching, and 0.51.0 made it recompute less often in large repos or with caching on. The history entries returned give no repo-map success or cost benchmark. Licence: Apache-2.0.
- Map size follows the budget more than the repo size. repoatlas: default 4,000 tokens unsteered and 2,000 steered; a 2,000-token map covers 37 files; the full skeleton of a 363-file app is about 59,277 tokens. Stacklit: derived maps of 137 to 1,351 tokens (bytes/4) across six repos, including 137 for a 19,500-line Go repo. rtk_mult_agent: about 1.6K tokens. OpenClaude: 1,024 auto-injected and 2,048 for /repomap.
- Build time: OpenClaude's docs report about 20–30 s for a cold build on 2,000+ files and under 100 ms cached, with the cache keyed by path, mtime and size. Its auto-injected map is prepended to the system context once per session and is off by default.
- Ranking value, repoatlas (MIT; agent runs on Claude Opus 5, September 2026, Laravel and Vue stack): over 56 paired tasks on two repos a ranked map never beat an unranked outline of the same size. Offline on a 1,832-file repo, however, the ranked map scored 0.345 against 0.000 for the unranked outline. The author says the ranked map does not earn its place at agent level. Token budget, placement and cost for this test were not reported in what I read.
- Stacklit round 1 (MIT; 2026-11-08; claude-sonnet-5-5; map injected by a session hook plus a stacklit command; 30 questions, 150 paired sessions per arm): pooled cost ratio 1.00 [0.93, 1.07]. Audited accuracy was 98.0% without and 95.3% with. By repo: about 16,000 files 0.78 [0.70, 0.86], about 1,300 files 1.10 [0.98, 1.25], about 400 files 1.23 [1.14, 1.33].
- Stacklit round 2 (650 sessions, four repos, 40 new questions): the default wording cost 1.17× control [1.11, 1.24] and the routed wording 1.09× [1.04, 1.14], with equal pooled accuracy at 97.5% for routed versus control. Only the roughly 16,000-file repo was cheaper (0.87–0.89). These are question tasks, not verified code changes, and the control read with Read, Grep and Glob rather than the shell.
- Adoption: in Stacklit round 1 every mapped session ran stacklit commands, but on impact questions agents usually grepped anyway. In round 2, telling the agent to skip the tool for simple lookups cut use to 76 of 200 sessions. repoatlas reports that a hook answering searches scored −0.031 on a re-run and was withdrawn.
- rtk_mult_agent (claude -p, Haiku, orchestrator plus three subagents, 8 interleaved rounds): injecting the roughly 1.6K-token map raised mean context by 8–12% and is off by default. The README says it cost more than it saved but gives no dollar figure or significance test for that row.
- mini-coding-agent (DeepSeek-Chat, 12 bug fixes on a 9-file package, map in the static prefix): with the map, resolve rate went from 9/12 to 12/12, average total tokens from 71,034 to 50,924 (−28.3%), and uncached prompt tokens fell only 9.1%. This is a single small hobby benchmark with no repeats reported.
- Related but not a prompt map: org-code-graph's on-demand graph query server (2026-12-08, Claude Code 2.1.339, Sonnet, 10 code queries × 2) cost $1.36 against $1.86 (−27%) with 20/20 correct in both arms. The codebase-memory-mcp arm in the same test cost 15% more and scored 19/20. Tasks were lookups, not finished changes.
- Related orientation docs, not maps (meabs/repobenchmark, five repos, n=1 per cell): understanding tasks used about 34% fewer tokens at the median, but dollar savings were about 7% because 89–98% of input came from cache. Code-change results were mixed, from 86% more tokens to 64% fewer.
- [uncertain] Search summaries only, pages not opened: the AGENTS.md study (arxiv.org/abs/2602.11988) reports repository context files raising inference cost by over 20% without a general success gain. TokenEconomizer (arxiv.org/html/2610.22732v1) reports Aider RepoMap alone raising cost in 15 of 30 repository-setting cells. arxiv.org/abs/2611.07286 reports 17–26% fewer tokens at about unchanged resolve rate on SWE-bench Pro for queryable representations. An AppliScale blog test (appliscale.io/blog/ai-agents-dont-need-a-map) reports the map raising pre-edit cost by up to 65%.
- Research limit: the fetch proxy refused aider.chat, arxiv.org, iclr.cc, the ETH page and several blogs, and github.com pages returned 403. Verified facts here come from raw.githubusercontent.com files.

**Recommendations**
- Do not make a prompt-injected repository map the main road. Mark it deferred or a supporting part, with an expected saving labelled 'guess' and a range that includes a cost increase.
- State for this candidate that an injected map is seen without being called, which differs from a search tool under the measured behaviour. Seeing it does not mean the agent reads less: the evidence above shows agents searching anyway. Whole-file shell reading still has to be addressed separately.
- Price the map before building it (model, not measured): cost ≈ N × ($8 + $0.20 × (R − 1)) / 1,000,000 for N map tokens, one cache write and R requests with no cache rebuild. At R = 30 (an assumed value), 4,096 tokens costs about $0.057 per task and 1,024 about $0.014. Replace R with the figure from EVIDENCE.md and require measured savings above this amount.
- If a map is tested, build it once per session, keep it byte-identical for the whole session, and place it in the stable cached prefix. Do not re-rank it each turn as chat mentions change: by inference from prefix caching, that would force the later history to be written again.
- Test an unranked, size-capped outline against a PageRank-ranked one at the same token count, and add PageRank only if it wins. Networkx-style ranking is extra code whose agent-level value one project measured as nil.
- Run at least three arms on tasks separate from t1–t8, practice, dev and the sealed 24: plain agent, map injected, and map injected with the lookup tool. Measure finished-task dollar cost with tests passing, and report per repo size, not only pooled.
- Scale the map to the repo: inject nothing, or one orientation line, on small repos. Do not assume a fixed file-count threshold, since the Stacklit results are non-monotonic (the 2,900-file repo was worse than the 400-file one).
- Do not quote token savings as cost savings. Count cache writes, cache reads and output separately.
- If code is reused, Aider (Apache-2.0) is the best-documented reference for tag extraction and budget fitting, and repoatlas and Stacklit (both MIT) for benchmark design. Check the licences of OpenClaude, mini-coding-agent and rtk_mult_agent before any reuse, as I did not.

*As of: 2026-12-24. Source files are the main or master branches as fetched that day. Pages were read through a summarising fetch tool, so some quoted excerpts may be close paraphrases; check exact wording and figures against the file before quoting them in the spec.*

**Sources**
- [Aider repomap.py](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/repomap.py) (repo) -- "Edge weight: mul × sqrt(num_refs); binary search stops once the estimate is within 15% (ok_err = 0.15)"
- [Aider repo map documentation (source markdown)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/repomap.md) (official-docs) -- "files are nodes and dependencies are edges; --map-tokens defaults to 1k tokens"
- [Aider blog: Building a better repository map with tree-sitter (2023-10-22, source)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/_posts/2023-10-22-repomap.md) (article) -- "most often referenced by other portions of the code"
- [Aider models.py](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/models.py) (repo) -- "map_[redacted:a credential assignment] / 8; map_tokens = min(map_tokens, 4096); map_tokens = max(map_tokens, 1024)"
- [Aider args.py](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/args.py) (repo) -- "Multiplier for map tokens when no files are specified (default: 2)"
- [Aider main.py](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/main.py) (repo) -- "if args.map_tokens is None: map_tokens = main_model.get_repo_map_tokens()"
- [Aider chat_chunks.py](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/coders/chat_chunks.py) (repo) -- "system, examples, readonly_files, repo, done, chat_files, cur, reminder"
- [Aider base_coder.py](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/coders/base_coder.py) (repo) -- "adds a user message containing the map, followed by a canned assistant acknowledgment"
- [Aider HISTORY.md](https://raw.githubusercontent.com/Aider-AI/aider/main/HISTORY.md) (repo) -- "v0.59.0: Made the repo map deterministic, with improved caching"
- [Aider LICENSE.txt](https://raw.githubusercontent.com/Aider-AI/aider/main/LICENSE.txt) (repo) -- "Apache License, Version 2.0"
- [OpenClaude docs: repo map](https://raw.githubusercontent.com/Gitlawb/openclaude/main/docs/repo-map.md) (repo) -- "Auto-injected map: 1024 tokens; off by default"
- [repoatlas README](https://raw.githubusercontent.com/Zoyberlo/repoatlas/main/README.md) (repo) -- "over 56 paired tasks on two repositories a ranked map never beat an unranked outline"
- [repoatlas article](https://raw.githubusercontent.com/Zoyberlo/repoatlas/main/docs/article.md) (article) -- "never clears zero, on either repository"
- [Stacklit README](https://raw.githubusercontent.com/glincker/stacklit/master/README.md) (repo) -- "The derived map is 137 to 1,351 tokens"
- [Stacklit agent A/B round 1](https://raw.githubusercontent.com/glincker/stacklit/master/bench/agent-ab/RESULTS.md) (repo) -- "featuredrop: 1.23 (the smallest repo; the injected map was mostly overhead)"
- [Stacklit agent A/B round 2](https://raw.githubusercontent.com/glincker/stacklit/master/bench/agent-ab/RESULTS-round2.md) (repo) -- "Pooled cost ratio of e to control was 1.09 [1.04, 1.14]"
- [rtk_mult_agent README](https://raw.githubusercontent.com/reinanbr/rtk_mult_agent/main/README.md) (repo) -- "injecting the full map raised mean context by 8–12%"
- [mini-coding-agent README](https://raw.githubusercontent.com/chenyukii/mini-coding-agent/main/README.md) (repo) -- "repo_map_full 12/12 (100.0%) vs no_repo_map_full 9/12 (75.0%)"
- [org-code-graph agent A/B protocol](https://raw.githubusercontent.com/AranduLabs/org-code-graph/main/bench/AGENT_AB.md) (repo) -- "Arm A had the best possible setup for a baseline"
- [org-code-graph README](https://raw.githubusercontent.com/AranduLabs/org-code-graph/main/README.md) (repo) -- "org-code-graph is Apache-2.0"
- [meabs/repobenchmark README](https://raw.githubusercontent.com/meabs/repobenchmark/main/README.md) (repo) -- "Dollar savings overall: about 7%, because 89–98% of input was served from cache"
- [agentcodemap README](https://raw.githubusercontent.com/unejourneeavecmoi/agentcodemap/main/README.md) (repo) -- "Projects under about 30 files save little; Apache License 2.0"
- [Repomix README](https://raw.githubusercontent.com/yamadashy/repomix/main/README.md) (repo) -- "Reduces token usage by ~70% while preserving semantic meaning (MCP tool description); MIT License"


### Code graphs and one-call evidence packs
*What do call, import, test and settings graphs (SCIP, LSIF, stack graphs, graph-based agent tools) cost to build and query, how exact are they without type information, and is there published evidence that following graph edges from a question yields a complete evidence pack, given that the attached review found only 2 of 14 missed ranges one call away?*

I found no published evidence that following graph edges from a question yields a complete evidence pack. The measurements I could open show small or no gain from neighbor expansion, which fits your review's 2 of 14 missed ranges being one call away. Building a name-based Python graph is cheap (seconds per repository in self-reported figures), but it is incomplete without type information, and token or cost savings from graph tools are mixed. For this build, a graph should be a supporting part that ranks or points, not the main road or a promise of completeness; arXiv was unreachable, so this rests mainly on project repositories and vendor pages.

**Key findings**
- Completeness, symbol level (BugMaker-Pro/kaggleGemma-4, self-reported; SWE-bench Lite and full test split): adding graph neighbors raised oracle recall of a 200-candidate pool only from 0.600 to 0.630. Seven graph variants showed no significant symbol gain over BM25 on 290 Lite tasks, and graph reranking added about 2.2 points on 2,232 tasks. It measures retrieval, not resolve rate or cost, with one heuristic Python graph.
- Completeness, neighbor expansion (Benadict-Git/codegraph-loc, self-reported): automated neighborhood expansion added 0.3 points of Acc@1 (p=0.945). Small models used the graph mostly as a symbol index rather than traversing edges. Graph navigation gained 3.7 points pooled over 682 instances (p=0.015).
- Completeness, multi-hunk and multi-file (Aeterna swe-horizon-bench, 46 tasks, recall at K=3 / K=5): with seeds, graph expansion 0.54/0.69, BM25 0.55/0.65, oracle placement 0.87/0.92. Without seeds, graph 0.13/0.18, BM25 0.19/0.28, dense chunks 0.27/0.36.
- Region-level evidence stays well below file level even with expansion (roust lab notes, self-reported): 1-hop import/same-package expansion under an 8k-token budget reports held-out file recall 0.921, but its later Lite function and line figures are 53.3% and 42.7%. File-level recall must not be read as a complete pack.
- Hop distance [uncertain, search snippet only; repository and paper not opened]: a SWE-bench Verified labeling gives 186 tasks at hop 0, 128 at hop 1, 78 at hop 2, 76 at hop 3+, 31 with no mention and 1 unreachable, using name-based call resolution that its author calls optimistic. A related paper (arXiv 2610.33958) reports that each extra hop about halves the odds of correct function localization [uncertain].
- Counter-signal [uncertain, search snippet only]: arXiv 2612.21797 (December 2026) reports about 98% gold recall at call-graph depth 2. I did not see its precision or pack size, so it does not show that a small complete pack is possible.
- Exactness without types (PyCG README, Rust engine, the project's own CI): on 60 real packages with hand-written call graphs, in-package precision is 0.936 and recall 0.884. The other three tools compared (PyCG 2021, pyan3, JARVIS) reach recall of only 0.42 to 0.50. Calls made by outside code (callbacks, thread targets) and eval/exec/computed attribute names are not followed.
- PyCG 1.0.0 on PyPI (2026-11-29, Apache-2.0) is the final Python release; the project continues in Rust, not yet on PyPI. The README says it finishes 20 large packages, each in under 2 minutes and 6 GiB. pyan3 2.10.0 is GPL-2.0-or-later and documents that it does not track container contents and can emit spurious edges.
- SCIP is a protobuf index format (Apache-2.0) with indexers for Python, TypeScript/JavaScript, Java, C/C++, Rust, Go bindings and others. scip-python 0.6.8 (2026-10-22, MIT) is a Pyright fork needing Python 3.10+, Node 16+ and an activated environment; its README advises an 8 GB or larger heap on out-of-memory. It is type-aware, not type-free. I found no official build-time figure.
- scip-python memory anecdote [uncertain, search snippet of a third-party pull request]: a whole-tree run exhausted an 8 GiB heap after 6 minutes, while a changed-files-plus-imports run took 2:18 with a 5.31 GiB peak.
- LSIF 0.6.0 stores precomputed language-server answers (definitions, references, hover), so its exactness is that of the tool that produced the dump. It is a serialization format, not an analysis method.
- Stack graphs (MIT or Apache-2.0): GitHub's README says the repository is no longer supported or updated. The archive date of 2025-09-09 is [uncertain] (search only). The Python rules package documents definition lookup only.
- Build and query cost, self-reported: codegraph-loc median 5.0 to 5.8 s per SWE-bench instance for Python graphs on a laptop CPU. codebase-memory-mcp: Django full index about 6 s, relationship query under 1 ms, depth-5 call trace under 10 ms. CodeGraph: about 27k files in about 100 s, one-file resync about 4 s. code-review-graph: two-file edit on Django about 2.5 s.
- CodeGraph vendor benchmark (Claude Opus 4.8, 7 repos, one architecture question each, 4 runs per arm, 2026-08-05): 44% cheaper on average, but Django (Python) only 13% cheaper and Gin roughly even. It reports about 80% more retained context at session end on VS Code (67k vs 18k). These are questions, not finished edits. Without a block, 26 of 28 control runs reached the tool's CLI through Bash.
- Independent benchmark (nefayran/code-graph-vs-grep): a graph did not make Claude Code cheaper. On a large repo with Sonnet 5, Read and Grep were cheaper on 11 of 12 questions at equal accuracy. The clearest gain was accuracy (Haiku 12/12 vs 8/12 on structural questions). A 12,000-character response cap pushed one answer from 7 to 18 turns, with billed input rising from 267k to 708k tokens. Deferred tool definitions meant the graph was rarely called.
- Google SpannerCG (blog, 2026-12-18) claims up to 50% fewer tokens and up to 65% fewer tool calls from undisclosed-size internal A/B tests. Task counts, models and variance are not given, and its compiler-verified accuracy depends on optionally supplied SCIP files.
- Test graphs: pytest-impacted (MIT, beta) selects tests from a static AST import graph and leans to over-selection. Code used only through a conftest fixture is missed by default, and data files are invisible. pytest-testmon (MIT) instead builds a dependency database from test runs and depends on coverage. I found no measured precision or recall for either.
- code-review-graph (2.4.0.1, 2026-12-15, MIT) reports impact F1 of 0.69 and states that its recall of 1.0 is circular, because ground truth comes from the same graph edges. Its large token reductions are against reading the whole codebase; against grep plus top-3 files the median is 6.65x, on sample questions rather than finished tasks.
- Settings graphs: I found no measured accuracy for tracing Python settings keys to code, and no evidence that such edges complete a pack. Treat this as untested.
- Not verified: LocAgent, RepoGraph and other graph papers could not be read (arXiv blocked), and their repository READMEs give no build time or license. Source quotes below come from the fetch tool's extraction and may not be character-exact.

**Recommendations**
- Do not make edge-following the main road, and do not let any output claim completeness. Mark graph packs as a supporting part or deferred, citing the 0.600 to 0.630 pool gain and your review's 2 of 14.
- Before building any graph, run a no-model replay on a fresh task set. For each task, seed from the task text and measure the share of needed ranges covered at 0, 1 and 2 hops, with returned tokens at each depth. Fix the pass mark beforehand. As a proposed estimate, drop graph expansion if 1-hop adds under 10 points of range recall over text search at the same token budget.
- Measure complete-pack rate (the share of tasks with every needed range) as well as average recall. One missing range can send the agent back to reading.
- If a graph is kept for Python, build it with the standard-library ast module: definitions, imports, and name-resolved calls. Label each edge as resolved, ambiguous or unresolved, and report unresolved callers in the output rather than hiding them.
- Do not depend on stack graphs (unsupported). Do not require SCIP or LSIF, which need per-language indexers and environments; at most accept an existing SCIP file as an optional exactness upgrade.
- State the costs as targets to measure on the owner's repo, not as borrowed figures: full build, one-file update and query time, plus peak memory. For an adjacency-list design, label as analysis: build linear in source size plus resolution work, update proportional to changed files plus affected incoming edges, query proportional to nodes and edges visited under a hop and size cap.
- Cap returned size, but test that the cap does not force follow-up calls, since extra turns can cost more than a larger answer. Price the retained context at cache-read rates in the arithmetic.
- Do not rely on tool availability alone: a deferred or unmentioned tool may not be called. In the baseline arm, block the new tool through the shell as well as through the tool list, or the control will be contaminated.
- For test links, use static imports and naming as hints labeled as such, and state the conftest, dynamic-import and data-file gaps. Treat settings-key links as literal text matches until measured.
- Avoid copying or linking pyan3 (GPL-2.0-or-later). Do not reuse RepoGraph, LocAgent or roust code without first reading their license files, which I did not verify.
- Do not use vendor token-reduction multiples in the plan's arithmetic. They mostly compare with whole-codebase reading or measure single questions, not finished tasks at equal quality.

*As of: 2026-12-24*

**Sources**
- [Beyond File Hits: Candidate Coverage and Graph Utility in Code Localization (BugMaker-Pro/kaggleGemma-4 README)](https://raw.githubusercontent.com/BugMaker-Pro/kaggleGemma-4/main/README.md) (repo) -- "200-candidate pool reaches 0.600 oracle recall, rising to 0.630 with graph neighbours"
- [codegraph-loc README](https://raw.githubusercontent.com/Benadict-Git/codegraph-loc/main/README.md) (repo) -- "Automated neighborhood expansion adds only 0.3 points in Acc@1 (p = 0.945)"
- [SWE-HorizonBench README](https://raw.githubusercontent.com/Aeterna-Data-AI-ML-Research/swe-horizon-bench/main/README.md) (repo) -- "Unseeded full repo @3/@5: AST-HorizonGraph 0.13/0.18, Dense AST chunks 0.27/0.36"
- [roust lab notes](https://raw.githubusercontent.com/narehart/roust/main/lab/README.md) (repo) -- "1-hop structural expansion over the import and same-package graph; held-out file recall @all 0.921"
- [PyCG README (Rust engine)](https://raw.githubusercontent.com/vitsalis/PyCG/main/README.md) (repo) -- "Macro-benchmark, inside the package: precision 0.936, recall 0.884"
- [PyCG on PyPI (JSON metadata)](https://pypi.org/pypi/PyCG/json) (other) -- "This is the final release of the Python engine; PyCG continues as a Rust tool."
- [pyan3 on PyPI (JSON metadata)](https://pypi.org/pypi/pyan3/json) (other) -- "GPL-2.0-or-later; static analysis only, cannot see runtime-dependent call targets"
- [SCIP README](https://raw.githubusercontent.com/scip-code/scip/main/README.md) (repo) -- "a language-agnostic protocol for indexing source code"
- [SCIP LICENSE](https://raw.githubusercontent.com/scip-code/scip/main/LICENSE) (repo) -- "Apache License Version 2.0, January 2004"
- [@sourcegraph/scip-python on npm](https://registry.npmjs.org/@sourcegraph/scip-python) (other) -- "0.6.8; MIT; NODE_OPTIONS="--max-old-space-size=8192""
- [LSIF 0.6.0 specification](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsif/0.6.0/specification.md) (official-docs) -- "language servers and other programming tools to "dump their knowledge" about a workspace"
- [github/stack-graphs README](https://raw.githubusercontent.com/github/stack-graphs/main/README.md) (repo) -- "no longer supported or updated"
- [tree-sitter-stack-graphs-python README](https://raw.githubusercontent.com/github/stack-graphs/main/languages/tree-sitter-stack-graphs-python/README.md) (repo) -- "definition lookups given a file, line, and column"
- [codebase-memory-mcp README](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/README.md) (repo) -- "Django full index about 6 seconds; under 1 ms for a Cypher relationship query"
- [CodeGraph README](https://raw.githubusercontent.com/colbymchenry/codegraph/main/README.md) (repo) -- "Without this, 26 of 28 control runs reached CodeGraph through Bash."
- [code-graph-vs-grep benchmark README](https://raw.githubusercontent.com/nefayran/code-graph-vs-grep/main/README.md) (repo) -- "The graph did not make Claude Code cheaper."
- [code-review-graph README](https://raw.githubusercontent.com/tirth8205/code-review-graph/main/README.md) (repo) -- "average impact F1 of 0.69; recall of 1.0 is circular"
- [code-review-graph on PyPI (JSON metadata)](https://pypi.org/pypi/code-review-graph/json) (other) -- "2.4.0.1, uploaded 2026-12-15, MIT"
- [Cut AI coding agent token costs with code graphs on Spanner (Google Cloud Blog, 2026-12-18)](https://cloud.google.com/blog/products/databases/cut-ai-coding-agent-token-costs-with-code-graphs-on-spanner) (article) -- "up to 50% fewer tokens ... up to 65% fewer tool calls"
- [pytest-impacted on PyPI (JSON metadata)](https://pypi.org/pypi/pytest-impacted/json) (other) -- "err on the side of caution"
- [pytest-testmon on PyPI (JSON metadata)](https://pypi.org/pypi/pytest-testmon/json) (other) -- "selects and re-executes only tests affected by recent changes"
- [Aider repository map documentation](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/repomap.md) (official-docs) -- "selecting the most important parts of the codebase"
- [LocAgent README](https://raw.githubusercontent.com/gersteinlab/LocAgent/master/README.md) (repo) -- "directed heterogeneous graphs"
- [RepoGraph README](https://raw.githubusercontent.com/ozyyshr/RepoGraph/main/README.md) (repo) -- "may take a little long time to run for a repo"


### Language servers as a retrieval source for agents
*What do language servers give an agent (definitions, references, symbols) that name matching cannot, what are their start-up time, memory, per-language set-up and failure modes, and how do projects that expose them to agents report cost and correctness?*

A language server resolves the symbol at a position by scope and type, so it can return definitions, references, implementations, types and (in some servers) call hierarchies without same-name false hits. It needs a per-language binary and project configuration, can answer partially while still indexing, and still misses dynamic calls, other build configurations, comments and strings. The one pilot study I read found that it usually did not save tokens and that agents often ignored it, so for this build it fits best as an optional, deferred helper for find-references, not as the main retrieval path. Limits: that paper's arXiv page and several vendor pages were refused by the proxy, and no source read here measures dollar cost per finished task at this build's prices.

**Key findings**
- Claude Code's built-in `LSP` tool (docs read 2026-12-24) is read-only. It does go-to-definition, find references, type info, file symbols, workspace symbol search, implementations and call hierarchies, and reports type errors and warnings after edits. It stays inactive until a per-language plugin is installed, and the user installs the server binary.
- Claude Code docs say plugin language servers are not started in cloud sessions, so there is no code navigation there. They also say the server starts the first time Claude edits a matching file, so a read-only phase should not be assumed to have a warm server.
- The official marketplace table lists C/C++, C#, Go, Java, Kotlin, Liquid, Lua, PHP, Python, Ruby, Rust, Swift and TypeScript/JavaScript. Each needs its own binary, for example `pyright-langserver` from `pyright` for `.py`/`.pyi`. Other languages need a hand-written `.lsp.json`.
- On macOS, Linux and WSL, Claude Code now leaves the Grep and Glob tools out by default. Claude searches with `find` and `grep` through Bash, and hooks see these as Bash calls. This fits the build's measured shell-only reading, so any redirect has to cover shell commands.
- What gopls gives beyond name matching has stated limits. A references query covers only the build configuration of the selected file. Call hierarchy excludes dynamic calls. Workspace symbol search uses a fuzzy matcher by default.
- LSP positions are zero-based line and character pairs. The character unit is negotiated, with UTF-16 as the default. A name-only agent request therefore needs a symbol-to-position step before asking for definition or references.
- Pilot study (Pengcheng Xu, June 2026, repository README): for symbol-named localisation at equal success, LSP changed tokens by about +6% on Opus 4.8, +118% on Sonnet 4.6 and -26% on Haiku 4.5. The localisation run was Python `requests`, 6 tasks x 4 arms x 3 rollouts on Opus 4.8. The README states small N and pilot-scale effect sizes.
- Same study, find all call sites: precision was 1.00 with LSP against 0.76 with grep, at about 19% more tokens, and recall did not rise past about 0.66. Value depended on grep noise: F1 gain was +0.000 on the clean repo `remeda` and +0.246 on the noisy `hono`, where LSP was also about 12% cheaper for a strong model.
- Same study, multi-file rename pass@1: grep 100%, location-only LSP 67% (missed call sites), LSP with each reference's line returned inline 83%. Inline lines cut follow-up reads about 5x. Semantic references exclude comments and strings that a rename must also change.
- Same study, unprompted adoption of the semantic tool across the three models: 0%, 4% and 6% on localisation, and 45%, 50% and 57% on reference finding.
- Same study, failure modes: jedi returned only about a third of references (they moved to pyright), and a cold query at a definition returned only that definition until the index was warmed. The README gives no server versions, start-up times or memory figures.
- A failed server can look like an answer. Serena's changelog says a tsserver crash during indexing returned an empty result that looked like 'no references', and now raises an error (v2.0.0, 2026-10-13). It also lists missed cross-file references in Scala and Clojure monorepos, and a fix so external file changes are reported to servers (v1.6.1, 2026-07-21).
- Cold-index partial results were reported against Claude Code's LSP tool: the first findReferences returned only the declaration (anthropics/claude-code #76870, and #44767 for gopls and typescript-lsp). The issue page returned 403, so this comes from search summaries and fix status is unknown [uncertain].
- Claude Code lifecycle limits: LSP requests time out after 60000 ms by default, and a server with `startupTimeout` set is restarted up to 3 times by default. Changelog fixes include `workspaceSymbol` returning nothing (2.1.162), a crashed server staying dead until session restart (2.1.89), Windows file URIs (2.1.74) and a command injection in LSP binary detection (2.1.101).
- Serena waits are long and were tuned over releases: Pyright initial-analysis timeout went from 5 s to 60 s (v1.6.0, 2026-07-16), and the TypeScript cross-file wait has a 30 s default `indexing_timeout`. These are timeouts, not measured start-up times.
- Memory: Claude Code docs say servers such as rust-analyzer and pyright index the whole project and advise disabling the plugin if memory is too high. typescript-language-server's `maxTsServerMemory` is undefined by default, so Node sets it. The Go team reported about 75% average savings in memory and start-up in gopls v0.12 over v0.11 across 28 repos (2023-09-08), with a persistent cache that speeds second starts; this is relative, not absolute.
- User-reported memory extremes, not opened and not typical values: tsserver about 2-4 GB per session and one runaway at 61.5 GB (claude-code #87301), rust-analyzer 40-44 GB under Serena (serena #1556), and Serena's process about 30 GB (serena #944) [uncertain].
- rust-analyzer defaults to running build scripts (`build.rs`), proc-macro support, check-on-save and cache priming, all `true`. Starting it on an untrusted repository can therefore execute project build code, unlike a plain text index.
- Per-language set-up varies widely (Serena language page): Angular returns nothing without installed dependencies, C/C++ works best with `compile_commands.json`, C# needs .NET 10+, Lean needs a prior `lake build`, and Lua misses references when the defining file uses CRLF.
- Project reporting: Serena's evaluation page is agent self-assessment with no token, cost or correctness measurements. The mcp-language-server README reports none either and calls itself beta. Licences: Serena's SolidLSP is MIT and the Serena application GPL-3.0-or-later; mcp-language-server is BSD-style; the pilot study README states no licence.
- How projects push agents to use it: Serena's optional hooks (alpha for Claude Code) deny after 3 consecutive greps, 3 consecutive code-file reads, or 4 mixed calls, then stay inactive for 120 s. Shell `cat`, `head`, `tail`, `sed`, `awk`, `grep` and `rg` count. Hook sets are described for Claude Code, Codex, Grok, VS Code/Copilot CLI and others, but no measured effect is given.
- Other cost figures seen only in search summaries: CircleCI reports 6 tasks on Opus 4.8 and Sonnet 4.6 at $1.88 with LSP against $2.02 with grep. SWElsp (arXiv 2612.29124) reports 10.1-21.3% lower estimated API cost on SWE-bench Multilingual. Octomind reports Serena listing 21 tools at 5,013 tokens [uncertain].
- OpenCode, a harness that can run non-Claude models, reportedly has an LSP tool that is off by default and enabled with `OPENCODE_EXPERIMENTAL_LSP_TOOL=true`. Its official docs were not opened, so treat the mechanism as unproven [uncertain].

**Recommendations**
- Do not make a language server the main retrieval road. It adds per-language binaries, warm-up and memory costs, is off in Claude Code cloud sessions, and the only detailed study read here found it usually costs more tokens. Mark it deferred, or a supporting part for find-references only.
- Say that under the measured behaviour (all reading through shell commands, mostly whole-file prints), an LSP tool offered on its own would likely not be called. The pilot's 0-6% localisation adoption points the same way, though it is a different setting and is not proof.
- In any lookup result, return the source line, and preferably the enclosing definition within a stated size cap, with each hit. Location-only answers forced follow-up reads and missed rename sites in the pilot.
- Make 'nothing found', 'index not ready', 'server or parser failed', 'language not covered' and 'evidence stale' five distinct fixed strings, each with a test. Never let a failure come back as an empty list.
- State that results are not proof of completeness. Dynamic calls, other build configurations, comments and strings need a text search, so renames and deletions should always add one.
- Before building semantic resolution, measure name-match precision for reference queries on the target repository and on fresh tasks. The pilot suggests little or no gain where grep is already clean. One Python repository cannot settle other languages.
- If redirection is used, intercept shell reads and searches as well as Read and Grep tools. Serena's thresholds are a reference design with no measured saving, so test the redirect's effect on cost and task success as its own arm, including the cost of denied turns.
- Count the tool's definition tokens in the fixed-start cost. Prefer one compact command over a large tool list, and measure the real schema size instead of relying on the unverified 5,013-token figure.
- If a semantic backend is ever tried, keep it optional, use a warm-up and readiness check, set memory and time limits, and do not run build scripts or proc macros on untrusted repositories.
- Do not copy code from the GPL-3.0 Serena application or from the unlicensed study repository. SolidLSP (MIT) and BSD-style mcp-language-server are the reusable candidates, subject to reading their licence files.
- Do not quote the pilot's token percentages as savings or losses for this build. Re-price at $8 cache write, $0.20 cache read and $20 output on finished tasks with quality held equal.

*As of: 2026-12-24 (pages read on this date; pilot study June 2026; Serena changelog through v2.1.0, 2026-10-19; gopls scalability post 2023-09-08)*

**Sources**
- [Claude Code docs: Code intelligence plugins](https://code.claude.com/docs/en/plugins/code-intelligence.md) (official-docs) -- "In cloud sessions, Claude Code doesn't start plugin language servers, so Claude gets no diagnostics or code navigation there."
- [Claude Code docs: Tools reference (LSP, Grep and Glob behaviour)](https://code.claude.com/docs/en/tools-reference.md) (official-docs) -- "Claude Code leaves Glob and Grep out of the default tool set, and Claude searches with `find` and `grep` through the Bash tool instead."
- [Claude Code docs: Troubleshoot plugins (language server section)](https://code.claude.com/docs/en/plugins/troubleshooting.md) (official-docs) -- "Language servers such as `rust-analyzer` and `pyright` index the whole project."
- [Claude Code docs: Add components to a plugin (LSP servers)](https://code.claude.com/docs/en/plugins/components.md) (official-docs) -- "If you don't set `requestTimeout`, requests time out after `60000` milliseconds."
- [pyright-lsp plugin README](https://raw.githubusercontent.com/anthropics/claude-plugins-official/main/plugins/pyright-lsp/README.md) (repo) -- "npm install -g pyright"
- [Claude Code CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md) (repo) -- "Fixed LSP server zombie state after crash — server now restarts on next request instead of failing until session restart"
- [LSP 3.17: Find References (spec source)](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.17/language/references.md) (official-docs) -- "(paraphrase) Resolves project-wide references for the symbol at a text document position; returns Location[] or null."
- [LSP 3.17: Position (spec source)](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.17/types/position.md) (official-docs) -- "(paraphrase) Zero-based line and character offset; encoding is negotiated and UTF-16 is the default."
- [gopls features: Navigation](https://raw.githubusercontent.com/golang/tools/master/gopls/doc/features/navigation.md) (official-docs) -- "Dynamic calls are not included, because it is not analytically practical to detect them."
- [The Go Blog: gopls scalability (source)](https://raw.githubusercontent.com/golang/website/master/_content/blog/gopls-scalability.md) (official-docs) -- "average around 75%"
- [rust-analyzer configuration reference](https://raw.githubusercontent.com/rust-lang/rust-analyzer/master/docs/book/src/configuration_generated.md) (official-docs) -- "(paraphrase) cachePriming.enable, procMacro.enable, cargo.buildScripts.enable and checkOnSave default to true."
- [typescript-language-server configuration](https://raw.githubusercontent.com/typescript-language-server/typescript-language-server/master/docs/configuration.md) (official-docs) -- "Increase for very big projects that exceed allowed memory usage."
- [Does a language server save tokens for coding agents? (study README)](https://raw.githubusercontent.com/agentconnect-md/lsp-vs-grep-token-study/main/lsp-vs-grep-token-study/README.md) (repo) -- "(paraphrase) LSP costs tokens at equal success on localisation: about +6% on Opus 4.8 and +118% on Sonnet 4.6."
- [Serena README](https://raw.githubusercontent.com/oraios/serena/main/README.md) (repo) -- "(paraphrase) SolidLSP is MIT; the Serena application is GPL-3.0-or-later."
- [Serena CHANGELOG](https://raw.githubusercontent.com/oraios/serena/main/CHANGELOG.md) (repo) -- "(paraphrase) A tsserver crash during indexing returned an empty result that looked like no references; it now raises."
- [Serena: programming language support](https://raw.githubusercontent.com/oraios/serena/main/docs/01-about/020_programming-languages.md) (official-docs) -- "(paraphrase) Lean 4 project must be built with lake build first; Lua misses references if the defining file uses CRLF."
- [Serena: client set-up and hooks](https://raw.githubusercontent.com/oraios/serena/main/docs/02-usage/030_clients.md) (official-docs) -- "ask the agent to activate your project and read Serena's initial instructions"
- [Serena: hooks.py](https://raw.githubusercontent.com/oraios/serena/main/src/serena/hooks.py) (repo) -- "Too many consecutive grep calls without using symbolic tools."
- [Serena: evaluation introduction](https://raw.githubusercontent.com/oraios/serena/main/docs/04-evaluation/000_evaluation-intro.md) (official-docs) -- "(paraphrase) Agent-run self-assessment; no token, cost or correctness measurements are reported."
- [mcp-language-server README](https://raw.githubusercontent.com/isaacphi/mcp-language-server/main/README.md) (repo) -- "permissive BSD style license"


### Trigram and full-text indexes for code search
*How do trigram indexes (Russ Cox's design, Zoekt, GitHub code search) and SQLite FTS5 including its trigram tokenizer answer regular-expression and substring searches, at what Big O and index size, and would they beat git grep or ripgrep on repositories from 10 thousand to several million lines for the name-and-alternation patterns agents actually use?*

Trigram indexes and FTS5 trigram are candidate filters: they intersect posting lists for the literals a pattern requires, then check the surviving text, and fall back to scanning everything when no literal of 3 or more characters exists. On published, self-reported benchmarks an index clearly beats ripgrep on very large trees and slow filesystems, but on Linux at about 16k to 62k files the gap is tens of milliseconds or slightly negative, and no source I opened measures git grep against these indexes. For this build (my inference), an index changes search latency and not what the model reads, so with identical output it saves about $0 of the bill: keep ripgrep or git grep as the matcher, do not make an index the main road, and put any effort into what the tool returns and whether the agent calls it.

**Key findings**
- Cox / google/codesearch: a regexp is turned into a conservative AND/OR query over trigrams, and only files matching that query are searched. A string too short to guarantee a trigram becomes ALL (scan everything). Case-folded literals are rewritten as character classes. BSD-3-Clause.
- codesearch build sorts (trigram, file) pairs, flushes to temporary files and merges them. It skips files with invalid UTF-8, lines over 2000 bytes, more than 20000 distinct trigrams, or over 1<<30 bytes, so its results can differ from grep on those files.
- Cox's 2012 article reports about 77 MB of index for about 420 MB of Linux 3.1.3 source, roughly 18-20% [uncertain: seen only in a search summary; the proxy refused swtch.com].
- Zoekt (Apache-2.0) stores positional trigrams and usually checks the two rarest at the right distance. Index is about 3x corpus (2x offsets plus 1x content), a shard about 3.5x, and search RAM about 1.2x corpus. The regex `(Path|PathFragment).*=.*/usr/local` becomes (Path OR PathFragment) AND /usr/local, then the full regex runs. Its stated goal is under 50 ms on corpora such as Android (about 2 GB).
- GitHub code search (2023 post) uses variable-length 'sparse grams' because plain trigrams were not selective enough at 115 TB, and the total index including content is about a quarter of the original data [uncertain: search summaries only; the post was not opened].
- FTS5 trigram, from SQLite master source: only LIKE (default, case-insensitive) or GLOB (case_sensitive=1) is accelerated. On a case-sensitive table LIKE is not index-backed. A nonzero remove_diacritics disables LIKE/GLOB acceleration (the fetch tool's reading of the code).
- FTS5 LIKE/GLOB splits the pattern at wildcards and keeps only literal runs of 3 or more UTF-8 characters. GLOB [..] classes contribute nothing. With no qualifying run, no index expression is built; the test file says short patterns are not pushed down but still return the right rows. With detail other than full, the runs are ANDed instead of matched as phrases.
- FTS5 has no regex acceleration: the tokenizer's pattern modes are only LIKE, GLOB or none. A regex tool on FTS5 must extract literals itself and verify candidates with its own engine. A full-text MATCH string under 3 characters matches no rows [uncertain: docs seen only via search summary].
- FTS5 storage is segmented b-trees grouped into levels and merged incrementally. FTS5 trigram index size on source code: I found no primary figure. Secondary reports say it is often larger than the content and can reach many times the text [uncertain].
- Big O (my analysis; B = corpus bytes, P = postings, at most about B). Trigram build: O(B) extraction plus O(P log P) sort/merge. Query: O(total length of the posting lists read) plus O(candidate bytes) verification, worst case O(B). Update: O(B) full rebuild, or O(changed bytes) with an overlay, plus a periodic merge. FTS5 update: amortised O(t log t) over t inserted tokens through merges. FTS5 query: a b-tree seek per trigram per segment plus doclist merge, O(B) for patterns with no 3-character run. ripgrep and git grep: no build or update, O(B) per query (in parallel).
- tgrep (MIT) sweep of 24 Aug 2026, Linux runners, ripgrep vs tgrep mean per query (my division of published totals): golang/go, 15.8k files, 44 vs 34 ms; kubernetes, 31k, 94 vs 102 ms; rust, 62k, 144 vs 89 ms; Linux kernel, 96k, 427 vs 46 ms. These exclude index build and use an already running server. The publisher is the tool's own authors on shared CI runners, and the ripgrep version was not stated.
- The same sweep on Windows: golang/go 592 vs 79 ms, kubernetes 1.34 s vs 190 ms, kernel 3.3 s vs 94 ms. macOS kernel: 5.4 s vs 256 ms. So the benefit depends heavily on operating system and filesystem, not only repository size.
- tgrep index size and Linux build time: golang/go about 113 MB and 2 s; kubernetes about 215 MB and 4 s; Linux kernel about 1,000 MB and 21 s; Chromium (504k files) about 2,584 MB and 52 s.
- glint, author's benchmark (Apple M5, 98,023 files, 1.25 GB, 10 queries): 151 MB index (about 12%) built in 4 s, versus tgrep's 970 MB and 11 s; 11.1x geomean over ripgrep with freshness checks. The size/mtime check costs about 50 ms per query at 100k files.
- unumsearch, author's benchmark (about 258k files): median 347 ms ripgrep, 91 ms indexed CLI, 64 ms daemon. On a small repo: ripgrep 9.8 ms, daemon 2.3 ms, CLI 12 ms, so a new process per query is slower than ripgrep. It deliberately never indexes .env.example files, one visible difference from rg output.
- ripgrep's own README benchmark on a built Linux kernel tree, one pattern `[A-Z]+_SUSPEND` with -w: ripgrep 0.082 s, git grep -P 0.273 s, git grep -E (C locale) 0.727 s, git grep Unicode 2.670 s. This is one query on a fast desktop; versions and date are not stated there.
- Freshness: tgrep says its indexes can lag filesystem changes and offers --no-index for current reads. glint also searches files whose size or mtime changed, but misses newly added files until reindexing and does not search untracked files.
- For name and alternation patterns (my analysis): `foo_bar|BazQux` filters well if every branch has a literal of 3 or more characters. One branch under 3 characters forces a full scan. Very common names (get, self, test) leave most files as candidates, so the index adds overhead.
- Coverage of the range asked (my estimate): from 10 thousand to several million lines, warm-cache Linux ripgrep should take roughly 10 ms to a few hundred ms per query. The benchmarks report files rather than lines, so this is not measured. I found no controlled study showing that an indexed grep lowers agent tokens or cost.

**Recommendations**
- Do not choose a trigram or FTS5 index as the main road for cost. Mark it deferred, or a later supporting part, with expected bill saving of about 0% when results are identical (label: model). Latency is the only claimed gain.
- Use ripgrep (MIT or Unlicense) as the exact matcher, with git grep as fallback for tracked files. Define the tool by its output: a hard result and byte cap, the total match count, the enclosing function or range, and exact no-match text. That is what can change the bill.
- Before any index, record search wall time and pattern shapes on fresh tasks: share of patterns with a 3+ character literal in every alternation branch, and share of repeats. Proposed trigger (a guess, to be fixed before measuring): reconsider only if warm p95 ripgrep time exceeds 1 s on a target repository and platform.
- If an index is added later, start with a file-level trigram filter verified by the same regex engine, never letting the index decide a match. Test that its output is identical to rg over a fixed pattern set, including case-insensitive, short, alternation, newly created and just-edited cases.
- If SQLite is already used, FTS5 trigram can hold the filter: build MATCH or GLOB candidates from extracted literals, verify with a real regex, and route patterns with a short branch to a scan. Do not rely on SQL REGEXP or LIKE to be indexed, and check the shipped SQLite version's behaviour.
- For freshness, compare size and mtime (or content hash) at query time and scan changed, new and untracked files directly. Do not rely on an asynchronous watcher alone, because the agent searches right after editing.
- Treat any index as a second copy of the source: build it from the same ignore rules as the search, exclude secret files explicitly, keep it out of the repository, and test that ignored secrets never appear in results.
- Do not quote the vendor or author speedups (up to 51.9x) as expected savings. They are warm, self-reported, latency-only figures, mostly on trees larger than this build's range. Any cost conclusion must also carry the build's limit of eight single runs on one Python repository, one model and one harness.

*As of: 2026-12-24 (tgrep sweep 2026-08-24; SQLite, Zoekt and codesearch read from their default branches on this date)*

**Sources**
- [Zoekt design document](https://raw.githubusercontent.com/sourcegraph/zoekt/main/doc/design.md) (repo) -- "(paraphrase) Positional trigrams; index about 3x corpus, 2x offsets and 1x content; literals extracted from the regex and verified against the full expression; goal sub-50ms."
- [Zoekt README](https://raw.githubusercontent.com/sourcegraph/zoekt/main/README.md) (repo) -- "(paraphrase) Fast substring and regexp matching; symbol information from Universal ctags is a key ranking signal."
- [Zoekt query syntax](https://raw.githubusercontent.com/sourcegraph/zoekt/main/doc/query_syntax.md) (repo) -- "Matches content using a regular expression."
- [Zoekt LICENSE](https://raw.githubusercontent.com/sourcegraph/zoekt/main/LICENSE) (repo) -- "Apache License, Version 2.0"
- [google/codesearch index/regexp.go](https://raw.githubusercontent.com/google/codesearch/master/index/regexp.go) (repo) -- "If there is a short string, we can't guarantee that any trigrams must be present, so use ALL."
- [google/codesearch index/write.go](https://raw.githubusercontent.com/google/codesearch/master/index/write.go) (repo) -- "we sort and flush the list to a new temporary file each time it reaches its maximum in-memory size"
- [google/codesearch LICENSE](https://raw.githubusercontent.com/google/codesearch/master/LICENSE) (repo) -- "BSD 3-Clause, copyright The Go Authors"
- [google/codesearch README](https://raw.githubusercontent.com/google/codesearch/master/README) (repo) -- "(paraphrase) Indexes large bodies of source code for regular expression search; points to Russ Cox's regexp4 article for background."
- [SQLite fts5_tokenize.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_tokenize.c) (repo) -- ""trigram" tokenizer, case_sensitive=1 - FTS5_PATTERN_GLOB; case_sensitive=0 (the default) - FTS5_PATTERN_LIKE"
- [SQLite fts5_expr.c (sqlite3Fts5ExprPattern)](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_expr.c) (repo) -- "if( fts5ExprCountChar(&zText[iFirst], i-iFirst)>=3 ){"
- [SQLite fts5trigram.test](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/test/fts5trigram.test) (repo) -- "Short patterns (fewer than 3 trigram characters) are not pushed down but must still return the right rows."
- [SQLite fts5_main.c (first 100,000 characters)](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_main.c) (repo) -- "LIKE against other column: "L<column-number>""
- [SQLite fts5_index.c (first 100,000 characters)](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_index.c) (repo) -- "all segment b-tree leaf data is stored in fixed size page records"
- [microsoft/tgrep README](https://raw.githubusercontent.com/microsoft/tgrep/main/README.md) (repo) -- "Indexes can lag filesystem changes."
- [microsoft/tgrep BENCHMARKS.md](https://raw.githubusercontent.com/microsoft/tgrep/main/BENCHMARKS.md) (repo) -- "The large-repo benchmarks measure search time only — the trigram index is built before timing starts."
- [glint README](https://raw.githubusercontent.com/beingamanforever/glint/main/README.md) (repo) -- "(paraphrase) Trigram filter, PCRE2 verifies candidates; 151 MB index on 1.25 GB; untracked files are not searched."
- [unumsearch README](https://raw.githubusercontent.com/corpunum/unumsearch/main/README.md) (repo) -- "(paraphrase) Small repo: ripgrep 9.8 ms, daemon 2.3 ms, CLI 12 ms; Apache-2.0."
- [ripgrep README](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/README.md) (repo) -- "Dual-licensed under MIT or the UNLICENSE."


### Context compression, tool-output trimming and their harm
*What do published measurements say about trimming, de-duplicating, masking or summarising tool output and compacting context: how much cost they save, when they lower task success, and which forms (exact elision with expansion, observation masking, prompt compression by a model) are safest?*

Published savings from trimming are real in some setups but do not reliably become lower finished-task cost: changing history already sent breaks the prompt cache, and shorter output can add turns (one RTK trial reported a median 7.6% higher cost [uncertain]). Success can fall when the compression is lossy, for example LLMLingua-2 observation compression from 57.0% to 50.0% pass@1 and code minification from 50.0% to 38.0% [uncertain], while observation masking was reported to halve cost at about equal solve rate [uncertain]. No controlled success-rate test of exact elision with expansion was found, so calling it safest is a design inference; for this build, return less verbatim text the first time, keep it expandable, and do not rewrite history or summarise with a model. The arXiv pages and RTK benchmark blogs I tried were refused by the network proxy, so the [uncertain] figures come from search-result summaries, not from pages I read.

**Key findings**
- Anthropic context editing (beta header context-management-2025-06-27, strategy clear_tool_uses_20250919): triggers at 100,000 input tokens and keeps 3 tool use/result pairs by default, with no default clear_at_least. The docs say clearing invalidates cached prompt prefixes and incurs cache-write costs each time.
- Anthropic threshold compaction (beta compact-2026-01-12): triggers at 150,000 input tokens by default, minimum 50,000. The summary is an extra billed sampling step, reported in usage.iterations and left out of the top-level token counts.
- Price multipliers in current Anthropic docs: a 1-hour cache write is 2x base input, and a cache read is 0.05x for Opus 5.6 and Sonnet 5.6. This matches the build's $8 write and $0.20 read (40:1).
- Model, my arithmetic, not a measurement: if removing D old tokens forces the S tokens after them to be rewritten, net saving after N requests is $0.20×D×N − $7.80×S per million tokens. Break-even is N = 39×S/D, so 39 requests when S equals D.
- Model: D tokens that never enter context save $8 per million once plus $0.20 per million on each later request, with no cache penalty. This holds only if the agent does not spend extra turns or re-reads getting them back.
- Anthropic cookbook (20 March 2026; single runs on a synthetic document corpus, not coding): the compaction summary kept 3 of 3 high-level facts and 0 of 3 obscure appendix values. Cleared tool results are gone until re-fetched.
- Anthropic's engineering guidance calls tool-result clearing one of the safest, lightest forms of compaction and warns that aggressive compaction can lose subtle but critical context. This is vendor guidance, not a measurement.
- Anthropic postmortem (April 2026): a bug that cleared older thinking on every turn made Claude seem forgetful and repetitive, and Anthropic believed the resulting cache misses drained usage limits faster. It concerns thinking blocks, not tool output.
- Anthropic (29 September 2025, internal agentic-search and web-search evals, not coding): context editing alone improved performance by 29%, and cut tokens by 84% in a 100-turn web search eval.
- Microsoft CompactionBench page: in 13.5M GitHub Copilot sessions, the 7.8% that triggered compaction used 44.2% of tokens, and compaction sharply reduced prefix-cache reuse. Its method, APEC, reports up to 25.4% lower total cost.
- ACON (Microsoft Research page, ICML 2026): model-written compression cut peak tokens 26-54% while largely preserving task performance on AppWorld, OfficeBench and multi-objective QA. These are not coding tasks, and peak tokens are not billed cost.
- headroom-ai 0.46.0 (9 December 2026, Apache-2.0) claims 21-57% fewer input tokens on four agent scenarios and keeps originals retrievable. The PyPI text I read gave no accuracy figures.
- llmlingua 0.2.2 (9 April 2024, MIT) claims up to 20x compression with minimal performance loss. Its package page gave no coding-agent measurement.
- Claude Code docs: a PostToolUse hook can replace what Claude sees with updatedToolOutput, which must match the tool's output shape or the original can be shown. Bash output read back defaults to 30,000 characters (maximum 150,000).
- Claude Code docs: a whole-file Read over the token limit (under 256 KB) returns the first page with a PARTIAL view notice. On macOS and Linux, Grep and Glob are left out of the default tool set and search goes through Bash; check whether this applied to the version used in the eight measured sessions.
- Unverified lead, search summary only: 'The Complexity Trap' (arXiv 2508.21433) reports observation masking halving cost against an unmanaged agent while matching LLM summarisation; Qwen3-Coder 480B solve rate 53.8% to 54.8% [uncertain].
- Unverified lead, search summary only: CoACT (arXiv 2607.02911) reports LLMLingua-2 observation compression dropping SWE-bench Verified pass@1 from 57.0% to 50.0% [uncertain].
- Unverified lead, search summary only: a minification study (arXiv 2606.01326, GPT-5-mini) reports about 42% fewer input tokens and resolution falling from 50.0% to 38.0% [uncertain].
- Unverified lead, search summary only: a JetBrains trial of the RTK output trimmer (80 paired tasks, July 2026) reports median cost +7.6% (p=0.004), turns +13.8% and cache reads +14.3%, although RTK's own counter reported about 96M tokens saved [uncertain].
- Unverified leads that cut the other way, search summaries only: SWE-Pruner (arXiv 2601.16746) reports 23-54% fewer tokens with success maintained or improved, and AgentDiet (arXiv 2509.23586) 21.1-35.9% lower computational cost at the same performance [uncertain].

**Recommendations**
- Save at the source: make the lookup return the smallest exact span the first time. Do not edit, de-duplicate or mask earlier messages in the main design, because at 40:1 write-to-read pricing that often fails to pay back.
- If clearing of old results is ever tested, apply it only when the expected remaining requests exceed 39×S/D, or at a point where the cache is being rewritten anyway.
- Make every elision exact and visible: verbatim lines with path and line numbers, a statement of which ranges were left out, and one stated way to get them. Never paraphrase, minify or strip code. This is a design inference to be tested, not a proven-safe form.
- Keep model-based summarisation and prompt compression out of the retrieval path. It conflicts with the no-model constraint, loses verbatim detail, and summaries add billed calls.
- Judge on billed cost per finished, quality-passing task, with cache write, cache read, output, request count, expansions and re-reads reported separately. Do not accept tokens removed or a tool's own savings counter as evidence.
- Make added turns part of the stop rule for the first experiment, since extra turns can cancel a trimming saving [uncertain].
- If the tool replaces shell output through a hook, test that the replacement actually reached the model, keep the original recoverable, and keep error lines and exit status intact.
- Before the spec cites any figure marked [uncertain], open the named paper or page and check it; until then, label those figures unverified or leave them out.

*As of: 2026-12-24*

**Sources**
- [Context editing (Claude Platform docs)](https://platform.claude.com/docs/en/build-with-claude/context-editing) (official-docs) -- "Invalidates cached prompt prefixes when content is cleared. To account for this, clear enough tokens to make the cache invalidation worthwhile."
- [Compaction at a token threshold (Claude Platform docs)](https://platform.claude.com/docs/en/build-with-claude/compaction-threshold) (official-docs) -- "Compaction requires an additional sampling step, which contributes to rate limits and billing."
- [Prompt caching (Claude Platform docs)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Cache write tokens with a 1-hour TTL are 2 times the base input tokens price."
- [Context engineering: memory, compaction, and tool clearing (Claude cookbook)](https://platform.claude.com/cookbook/tool-use-context-engineering-context-engineering-tools) (official-docs) -- "clearing drops tool results wholesale so the content is gone until re-fetched, while compaction keeps the substance in compressed form but loses verbatim detail."
- [Effective context engineering for AI agents (Anthropic)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) (article) -- "overly aggressive compaction can result in the loss of subtle but critical context."
- [April 23 postmortem (Anthropic)](https://www.anthropic.com/engineering/april-23-postmortem) (article) -- "made Claude seem forgetful and repetitive."
- [Managing context on the Claude Developer Platform](https://claude.com/blog/context-management) (article) -- "Paraphrase of page: context editing alone yielded a 29% gain, and reduced token consumption by 84% in a 100-turn web search evaluation."
- [Benchmarking Long-Horizon Agent Context Compaction with CompactionBench (Microsoft Research)](https://www.microsoft.com/en-us/research/publication/benchmarking-long-horizon-agent-context-compaction-with-compactionbench) (paper) -- "Although only 7.8% of sessions trigger compaction, they account for 44.2% of total token consumption."
- [ACON: Optimizing Context Compression for Long-horizon LLM Agents (Microsoft Research)](https://www.microsoft.com/en-us/research/publication/acon-optimizing-context-compression-for-long-horizon-llm-agents/) (paper) -- "ACON reduces memory usage by 26-54% (peak tokens) while largely preserving task performance"
- [headroom-ai (PyPI)](https://pypi.org/project/headroom-ai/) (other) -- "Originals are cached locally and retrievable"
- [llmlingua (PyPI)](https://pypi.org/project/llmlingua/) (other) -- "up to 20x compression with minimal performance loss."
- [Hooks reference (Claude Code docs)](https://code.claude.com/docs/en/hooks) (official-docs) -- "`updatedToolOutput` only changes what Claude sees. The tool has already run by the time the hook fires"
- [Environment variables (Claude Code docs)](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Maximum number of characters of bash output that Claude Code reads back into a command's result (default: 30000; maximum: 150000)."
- [Tools reference (Claude Code docs)](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "On macOS, Linux, and WSL, Claude Code leaves Glob and Grep out of the default tool set"


### Prompt caching rules, context changes and the fixed part of a session
*For each major provider, what are the prompt caching rules (prices, lifetimes, breakpoints, minimum sizes, what invalidates a prefix, how tool-list or connected-app changes affect it), what does Claude Code do by default, and which fixed-overhead levers (deferred tool loading, shorter tool lists, warm starts, cache lifetime) are settings rather than a product?*

Anthropic and OpenAI (and Gemini's implicit cache) reuse a repeated start of the request; for Anthropic, changing tool definitions invalidates the whole cache, and on Claude Opus 5.6 one 1-hour write ($8/MTok) costs as much as 40 cached re-reads ($0.20). Claude Code already caches and defers MCP tools by default, uses a 1-hour lifetime for the main conversation only on a subscription within plan limits, and uses 5 minutes on API key or cloud. Connector lists, deferred loading, tool restriction and cache lifetime are all settings, so the plan should apply them to baseline and treatment alike and not credit them to Harnessify. API pre-warming needs caller code, and I found no Claude Code setting for it.

**Key findings**
- ANTHROPIC PRICES, $/MTok as input / 5-min write / 1-h write / read / output: Opus 5.6 and 5.5 4/5/8/0.20/20; Sonnet 5.6 and 5.5 2/2.50/4/0.10/10; Fable 5.2 8/10/16/0.20/40; Haiku 4.5 1/1.25/2/0.10/5. The brief's evidence prices (8, 0.20, 20) match Opus 5.5/5.6. That the measured model was one of these is an inference.
- ANTHROPIC RULES: match order is tools, then system, then messages. Up to 4 breakpoints, each looking back at most 20 positions. Lifetime is 5 minutes (default) or 1 hour, refreshed on use and measured from the start of the request. Minimum cacheable prompt is 512 tokens on Opus 5.x, Sonnet 5.5/5.6, Fable 5.x and Haiku 5.5; 1,024 on Sonnet 5 and 4.6 and Opus 4.8; 4,096 on Haiku 4.5 and Opus 4.5/4.6.
- ANTHROPIC INVALIDATION: changing any tool name, description or parameter invalidates the entire cache. Web search or citations toggles and speed changes invalidate system and messages. tool_choice and image changes invalidate messages only. Thinking or effort changes invalidate messages and, on some models, more.
- ANTHROPIC TOOL CHANGES: tools marked defer_loading stay out of the cached prefix and are appended inline when found, so the cache survives. All definitions are still sent on every request, and a deferred tool cannot carry cache_control. A tool can also be added mid-conversation by a system message with the beta header inline-tools-2026-09-15. Anthropic states tool search typically cuts a ~55k-token multiserver definition load by over 85%.
- CLAUDE CODE LIFETIME DEFAULTS: on a subscription within plan usage, the main conversation (including -p and Agent SDK turns) gets 1 hour and subagents get 5 minutes. On API key, cloud provider or usage credits, everything gets 5 minutes. Override with promptCacheTtl / subagentPromptCacheTtl or CLAUDE_CODE_PROMPT_CACHE_TTL / CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL (v2.1.242+), or FORCE_PROMPT_CACHING_5M=1.
- CLAUDE CODE INVALIDATORS: model switch; effort change on most models; fast mode toggle; compaction; upgrading Claude Code; removing many old images. Connecting or removing an MCP server, or denying a whole tool, invalidates only when tools are loaded upfront. With tool search, the first request's tool list is kept for the whole conversation. Editing repository files or CLAUDE.md mid-session does not invalidate.
- CLAUDE CODE CACHE SCOPE: effectively one machine and directory. Parallel sessions in the same directory can read each other's cache, and sequential sessions share the prefix only if the startup git status snapshot matches. This can bias the cost of back-to-back experiment runs.
- CLAUDE CODE TOOL SEARCH: on by default. Only MCP tool names and server instructions load at session start. ENABLE_TOOL_SEARCH accepts unset, true, auto, auto:N and false. A server or tool can be forced upfront with alwaysLoad. Server instructions and upfront tool descriptions are cut at 4,096 characters, deferred descriptions at 16,384.
- CONNECTOR LISTS ARE A SETTING: disableClaudeAiConnectors=true or ENABLE_CLAUDEAI_MCP_SERVERS=false turns off connectors Claude Code fetches itself. Connectors delivered by a cloud host stay on. Individual ones can be blocked with deniedMcpServers or toggled per project in /mcp. The docs also offer --strict-mcp-config to load only the servers passed with --mcp-config.
- OTHER CLAUDE CODE LEVERS: --tools restricts built-in tools only; --disallowedTools "mcp__*" removes MCP tools; --disable-slash-commands turns off skills and commands; --exclude-dynamic-system-prompt-sections moves per-user context out of the system prompt for reuse across users and machines. --bare skips hooks, skills, MCP discovery, memory and CLAUDE.md, leaves Bash, read and edit tools, and needs an API key (so the 5-minute default applies).
- THIS AFFECTS THE READING-BEHAVIOUR FINDING: the current CLI reference says that on macOS, Linux and WSL the default tool set leaves out Glob and Grep. 'Dedicated search tools never used' may therefore partly mean they were not offered. It does not explain an unused Read tool. Whether the measured sessions ran a version with this default is unknown.
- WARM STARTS: the API accepts max_tokens: 0 to write the cache without generating output. It is rejected with streaming, enabled extended thinking, structured outputs, forced tool_choice or in batches, and must be repeated to keep a 5-minute cache warm. Claude Code forks reuse the parent's cache; ordinary subagents start their own. I found no Claude Code pre-warm setting in the pages read.
- OPENAI API (official Python SDK types): for gpt-5.6 and later, one implicit breakpoint by default plus up to four explicit ones, a mode of implicit or explicit, minimum lifetime 30m (default) or 12h, and a prewarm flag. prompt_cache_retention is deprecated. allowed_tools restricts callable tools without removing them from the tools list, and functions support defer_loading.
- OPENAI PRICES, $/MTok, from the community registry models.dev and not from OpenAI [uncertain]: gpt-6.1-sol input 2, read 0.10, 30-min write 2.50, 12-h write 5, output 10; gpt-6-astra 10, 1, 12.50, 25, 50. Input and cache rates double above 272K context. Minimum cacheable 1,024 tokens. Tool search and tool updates are Responses API only.
- OPENAI MATCHING: 128-token increments, and changing tool definitions or their order breaking the prefix [uncertain] (seen only in search summaries of the Prompt Caching 201 cookbook, which I could not open). The same applies to Codex PR #2611, which reportedly fixed cache misses by sorting MCP tools by name [uncertain].
- GOOGLE (official cookbook): Gemini 4 and Helium models use implicit caching only, with a 95% discount on repeated prefixes of 4,096 tokens or more. Explicit caches are supported on Gemini 3 models and gemini-2.5-flash-lite, last 1 hour by default, carry a storage fee and are model specific. The models.dev entry for gemini-4-carbon lists input 4, read 0.20, output 20 and a write price of 5 from 2027-01-12 [uncertain]. Implicit cache lifetime and Gemini tool-change rules were not found [uncertain].
- NOT COVERED: DeepSeek, xAI and other providers' rules were not read [uncertain]. OpenAI and Google documentation sites were unreachable from this environment.
- GEMINI CLI: token caching applies to Gemini API key and Vertex AI users, not to Google OAuth (personal or enterprise) users.

**Recommendations**
- State that connector lists (15.9% in the evidence) are removable by a setting. Turn them off in both baseline and treatment arms, or report that saving separately. Do not count it as retrieval's saving.
- Fix and record the cache lifetime in every run. Model: moving 1-hour writes to 5-minute writes cuts write spend on Opus 5.6 by 37.5% (5/8) if no gap exceeds 5 minutes. This is a setting that could be mistaken for, or swamp, the tool's effect.
- In the cost arithmetic, price each new context token as one write plus 0.20 per later request. On Opus 5.6 a write equals 40 reads at 1 hour and 25 at 5 minutes, so smaller returned text and fewer new tokens matter differently from fewer re-reads.
- If Harnessify is offered through MCP in Claude Code, set alwaysLoad for one small tool with a short, fixed description. Otherwise the model sees only the name and must run a tool search first, which adds a step and hurts adoption.
- Also consider offering it as a shell command. The Claude Code docs say CLI tools add no per-tool listing, and the measured agents already read through the shell. It then needs a short instruction in CLAUDE.md or an appended system prompt to be discovered. Test both routes for adoption.
- Keep the tool list, descriptions and ordering byte-identical for the whole session. Do not register, remove or rewrite tool definitions mid-session, and put freshness or index state in tool results instead.
- If redirecting reads relies on hooks, do not run the experiment with --bare, which skips them.
- In the experiment, control cross-run cache reuse: interleave arms, use matching fresh checkouts, and log cache_creation_input_tokens (split 5-minute and 1-hour), cache_read_input_tokens, input and output per request. Report cost from those fields at list price.
- Record in the evidence caveats which built-in tools were actually offered in the eight sessions. Verify whether Grep and Glob existed before concluding the agent refused to use search tools.
- For the second, non-Claude harness, price its own cache rules and do not reuse Claude ratios. On Gemini 4 caching is automatic with a 4,096-token floor. Treat OpenAI prices as provisional until checked on OpenAI's own page.
- Do not propose pre-warming as part of the main build. Within one Claude Code session the prefix is already reused, and pre-warming needs a separate API caller.

*As of: 2026-12-24 (pages as fetched that day; Claude Code docs referencing versions up to about v2.1.353)*

**Sources**
- [Prompt caching (Claude API docs)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Modifying tool definitions (names, descriptions, parameters) invalidates the entire cache"
- [Tool use with prompt caching](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-use-with-prompt-caching) (official-docs) -- "Deferred tools are not included in the system-prompt prefix."
- [Tool search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool) (official-docs) -- "You still send every tool’s full definition in the `tools` array on every request, including the deferred ones."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Unless you choose a TTL yourself, Claude Code requests the one-hour TTL only on a Claude subscription within your plan's included usage."
- [Claude Code: Connect to tools via MCP](https://code.claude.com/docs/en/mcp) (official-docs) -- "Only tool names and server instructions load at session start"
- [Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "On macOS, Linux, and WSL, the default set leaves out `Glob` and `Grep`"
- [Claude Code settings reference](https://code.claude.com/docs/en/settings-reference) (official-docs) -- "Choose how long the prompt cache holds the main conversation."
- [Claude Code: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "Tools like `gh`, `aws`, `gcloud`, and `sentry-cli` are still more context-efficient than MCP servers because they don't add any per-tool listing."
- [Claude Code: Run programmatically (bare mode)](https://code.claude.com/docs/en/headless) (official-docs) -- "skipping auto-discovery of your hooks, skills, custom commands, subagents, MCP servers, auto memory, and CLAUDE.md"
- [openai-python: response_create_params.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_create_params.py) (repo) -- "Supported values are `30m` (the default) and `12h`."
- [openai-python: tool_choice_allowed_param.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/tool_choice_allowed_param.py) (repo) -- "Constrains the tools available to the model to a pre-defined set."
- [openai-python: function_tool.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/function_tool.py) (repo) -- "Whether this function is deferred and loaded via tool search."
- [models.dev: gpt-6-astra.toml (community registry)](https://raw.githubusercontent.com/anomalyco/models.dev/dev/providers/openai/models/gpt-6-astra.toml) (repo) -- "cache.implicit.min_tokens: 1024; cache read 1; 30m write 12.5"
- [models.dev: gpt-6.1-sol.toml (community registry)](https://raw.githubusercontent.com/anomalyco/models.dev/dev/providers/openai/models/gpt-6.1-sol.toml) (repo) -- "input 2; cache read 0.1; 30m write 2.5; output 10"
- [Gemini API cookbook: Caching.ipynb](https://raw.githubusercontent.com/google-gemini/cookbook/main/quickstarts/Caching.ipynb) (repo) -- "use automatic implicit caching (delivering a 95% discount on repeated input prefixes of 4,096 tokens or more)"
- [models.dev: gemini-4-carbon.toml (community registry)](https://raw.githubusercontent.com/anomalyco/models.dev/dev/providers/google/models/gemini-4-carbon.toml) (repo) -- "input 4; output 20; cache read 0.2; implicit only; minimum 4,096"
- [Gemini CLI token caching](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/token-caching.md) (repo) -- "the Code Assist API does not support cached content creation at this time."


### How agents behave when handed evidence
*What published or documented evidence exists on whether agents trust supplied context or re-read and re-verify it, what raises or lowers adoption of a new tool over built-in habits (tool descriptions, instructions files, output guarantees, completeness statements), and how large the run-to-run spread in agent cost is?*

I found no source I could open that measures whether coding agents trust supplied code or re-read it, so 'the agent will not re-read what the tool returned' is untested and must be a measured pass condition. Documented levers exist (detailed descriptions, upfront tool loading, hooks that block or rewrite calls, harness read-before-edit rules), but instruction files are only advisory, and one vendor's self-report shows a tool going almost entirely unused when its definitions were deferred. Cost spread is large: the Token Consumption study reports up to 30x in total tokens between runs on the same task, so eight single-run sessions cannot establish a modest saving.

**Key findings**
- Trust versus re-reading: none of the pages I opened measures it. arXiv, most GitHub pages and several blogs were refused by the fetch tool, so this is a gap in what I could open, not proof that no study exists.
- Claude Code read-before-edit (docs, opened 2026-12-24): Claude Opus 4.6, Haiku 4.5 and older always require a read before Edit. Newer models can edit an unread file when reading it would need no permission prompt and the Read tool is available. A read cut short with a PARTIAL view notice does not count.
- The same rule lets Bash viewing count as a read only for cat, nl, bat, batcat, head, tail, sed -n 'X,Yp', grep, egrep, fgrep and rg, each on one file with no pipes or redirects. My inference: output from a new CLI or MCP lookup tool does not count, so on the older models an edit still forces a second read.
- Claude Code on macOS, Linux and WSL leaves the Grep and Glob tools out of the default tool set; Claude searches with find and grep through Bash. This may partly explain EVIDENCE.md's 'dedicated search tools never used' (I did not check those sessions' tool list). It does not by itself explain non-use of Read.
- Claude Code treats CLAUDE.md and auto memory as context, not enforced configuration. The docs say to use a PreToolUse hook to block an action, and that more specific and concise instructions are followed more consistently.
- Claude Code hook levers: PreToolUse can return allow, deny, ask or defer, and can replace the tool input (updatedInput). PostToolUse can replace what the model sees (updatedToolOutput), which must match the tool's output shape. These are documented mechanisms, not measured savings.
- Claude Code defers MCP tool schemas by default: only tool names and server instructions load at start. A server with alwaysLoad: true is exempt, at a context cost. The costs page also says CLI tools are more context-efficient than MCP servers because they add no per-tool listing.
- Token Savior (MIT), vendor self-report with an unpublished harness: a published re-measurement was withdrawn because across 143 sessions exactly one called the tool. Its README says that without alwaysLoad 'the model reaches for Read and Grep'. A 2026-10-07 re-run reports use in 23 of 24 sessions; an earlier release used the tools in 5 of 8.
- Same README, Claude Haiku 4.5, 8 tasks, 3 passes: plain $0.226 ± 0.011, with tool $0.123 ± 0.020, wall time 157 s to 216 s. By my arithmetic the standard deviation is about 5% and 16% of the mean for the 8-task total. This is not independent evidence, and it says nothing about per-task spread.
- Anthropic's tool-definition docs call extremely detailed descriptions 'by far the most important factor in tool performance'. Its September 2025 tools article says small description refinements can yield large improvements, and that overlapping or vaguely scoped tools confuse agents. Neither gives an adoption rate for a new tool against built-in habits.
- Completeness and empty results: no measured effect on re-reading found. Documented practice is to make limits explicit: Claude Code uses PARTIAL view notices and truncation flags, and returns 'No entries at this offset' so the model does not conclude there is no match. The hay project (MIT) exits with code 2 rather than claim completeness when its ranked search exceeds its cap.
- Vendor guidance pushes toward reading: Anthropic's sample anti-hallucination prompt says 'Never speculate about code you have not opened' and to read relevant files before answering. The same page warns that Claude 4.6 models may overtrigger on forceful tool-use instructions written for older models.
- Run-to-run spread: the Microsoft Research page for 'How Do AI Agents Spend Your Money?' (April 2026, eight models, SWE-bench Verified) says token usage is highly variable, runs on the same task can differ by up to 30x in total tokens, and higher usage does not translate into higher accuracy. This is a tail figure, not a typical one.
- [uncertain] Search summaries of the current arXiv version (2604.22750, not opened) give a typical spread across four runs of mean 2.39x and median 2.03x between the most and least expensive successful runs.
- Success-rate noise is a separate issue from cost noise: Anthropic (2026-02-05) found infrastructure settings alone moved Terminal-Bench 2.0 scores by about 6 points, and advises scepticism about gaps under 3 points unless setups are matched.
- [uncertain] Unopened leads, seen only in search summaries; do not cite until opened: arXiv 2602.11988 (context files raise cost by over 20% without a clear success gain; their instructions are followed); arXiv 2608.13568 (free-choice agent used a language server 0% of the time and fell back to grep); anthropics/claude-code issue #99426 (model fell back to grep despite a CLAUDE.md rule, memory and hook reminder); Vercel blog (a skill was never invoked in 56% of eval cases, while an AGENTS.md index did better).

**Recommendations**
- In the premise section, mark 'the agent will trust the tool's answer and not re-read' as untested. Define a re-read metric before running anything: the share of lines the tool returned that are later printed again by any command in the same session. Fix a pass mark and report it with cost.
- Make tool use a validity check in every experiment arm: log calls per run and count whole-file prints that bypass the tool. Report zero-call runs as adoption failures, and keep them in the cost average rather than dropping them.
- Do not rely on a tool description or an instructions file alone, given that the sessions read through the shell. Specify a deterministic redirect: a hook that rewrites a whole-file print or replaces its output, or a CLI the shell habit can reach. Mark each mechanism as documented but unproven for savings.
- Prefer replacing or rewriting output over denying a call: my inference is that a deny costs an extra turn and resends context. Price that in the arithmetic. A rewrite must never silently drop lines the agent asked for without saying so.
- If offered over MCP in Claude Code, set alwaysLoad, write server instructions and a detailed description, and count the added tokens against the saving (fixed start is already 22.6% of cost per EVIDENCE.md). A CLI avoids the per-tool listing but then depends on an instruction or hook to be discovered.
- Return exact current file text with path and line range, state what was and was not included (for example, 'complete body of X, lines a to b of N'), and give distinct fixed messages for not found, truncated and stale. Treat any claim that this cuts re-reading as a hypothesis to test; an A/B of output with and without the completeness line is a cheap arm.
- Test edits after a lookup on every target model and harness. Where the harness demands its own read first, the arithmetic must include that second read.
- Check each harness version's actual tool list before attributing behaviour to the model's preference: Claude Code's defaults differ by operating system and launch flags.
- Run the stop experiment paired (same tasks, same model and harness version, interleaved in time) with repeated runs, compare total cost per successful task, and also report failures. Do not use single runs.
- Estimate (model, not measurement): if the unverified median 2.03x over four runs is read as a log-normal spread, sigma of log cost is about 0.34. Detecting a 20% saving (two-sided 5%, 80% power) then needs about 37 task-runs per arm, for example 12 tasks x 3 runs; detecting 10% needs about 165. Re-estimate sigma from a plain-arm pilot first, since heavy tails or task-by-treatment differences would raise these numbers.

*As of: 2026-12-24*

**Sources**
- [Claude Code docs: Tools reference (Edit, Glob, Grep, Read behaviour)](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "Claude can also edit a file without a separate Read after viewing it with a Bash command such as `cat` or `grep`... On macOS, Linux, and WSL, Claude Code leaves Glob and Grep out of the default tool set"
- [Claude Code docs: How Claude remembers your project](https://code.claude.com/docs/en/memory) (official-docs) -- "Claude treats CLAUDE.md files and auto memory as context. They aren't enforced configuration. To block an action regardless of what Claude decides, use a PreToolUse hook instead."
- [Claude Code docs: Hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "Replaces the tool's output with the provided value before it is sent to Claude. The value must match the tool's output shape."
- [Claude Code docs: MCP (tool search, exempt a server from deferral)](https://code.claude.com/docs/en/mcp) (official-docs) -- "If a server's tools should always be visible to Claude without a search step, set `alwaysLoad` to `true` in that server's configuration."
- [Claude Code docs: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "Tools like `gh`, `aws`, `gcloud`, and `sentry-cli` are still more context-efficient than MCP servers because they don't add any per-tool listing."
- [Claude API docs: Define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools) (official-docs) -- "Provide extremely detailed descriptions. This is by far the most important factor in tool performance."
- [Anthropic Engineering: Writing effective tools for agents (2025-09-11)](https://www.anthropic.com/engineering/writing-tools-for-agents) (article) -- "When tools overlap in function or have a vague purpose, agents can get confused about which ones to use."
- [Claude API docs: Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) (official-docs) -- "Never speculate about code you have not opened... Claude 4.6 models are more proactive and might overtrigger on instructions that were needed for previous models."
- [Microsoft Research: How Do AI Agents Spend Your Money? Analyzing and Predicting Token Consumption in Agentic Coding Tasks (Bai et al., April 2026)](https://www.microsoft.com/en-us/research/?p=1170556) (paper) -- "runs on the same task can differ by up to 30x in total tokens"
- [Mibayy/token-savior README (MIT; vendor self-report)](https://raw.githubusercontent.com/Mibayy/token-savior/main/README.md) (repo) -- "across 143 benchmark sessions, exactly one called a Token Savior tool."
- [mneves75/hay README (MIT)](https://raw.githubusercontent.com/mneves75/hay/main/README.md) (repo) -- "Three identical runs over the same repo produced three different orderings."
- [Anthropic Engineering: Quantifying infrastructure noise in agentic coding evals (2026-02-05)](https://www.anthropic.com/engineering/infrastructure-noise) (article) -- "A few-point lead might signal a real capability gap—or it might just be a bigger VM."


### Offering a tool and redirecting an agent's own reading across harnesses
*Which mechanisms exist in each harness to offer a tool and to change, wrap or limit built-in reading (MCP servers, shell commands on the path, hooks that rewrite or block tool calls, permission rules, instruction files such as AGENTS.md, skills), what each adds to the fixed prompt, and how secrets and planted instructions in returned text are handled?*

Offer the tool as a shell command on PATH (optionally wrapped in MCP), and hook the shell, not the Read/Grep tools: Claude Code on Linux leaves Grep and Glob out by default, and Codex has no built-in file read or grep tool. Claude Code and Codex CLI can both deny or rewrite a shell call with a pre-tool hook and can be the two specified harnesses; Codex was checked in its source code, not its docs site. No hook or permission rule fully stops an agent reading files another way, and a retrieval tool must filter secrets itself and keep repository text out of higher-trust channels. Public project reports show agents often never call an added tool, so the first experiment must count calls; none of these mechanisms has been shown here to lower finished-task cost.

**Key findings**
- CLAUDE CODE, default tools: on macOS, Linux and WSL, Grep and Glob are not in the default tool set. Claude searches with find and grep through Bash, and those calls reach hooks and permission rules as Bash. A hook matching only Read, Grep or Glob would therefore miss shell reading, which is the behaviour EVIDENCE.md reports.
- CLAUDE CODE, PreToolUse hook (current docs, Dec 2026): permissionDecision is allow, deny, ask or defer. updatedInput replaces the whole tool input, and permission rules are checked against the rewritten input. additionalContext is added next to the tool result. Exit code 2 blocks. A crashed or timed-out command or MCP hook does NOT block unless onFailure is "block" (v2.1.295+).
- CLAUDE CODE, PostToolUse hook: updatedToolOutput replaces the output of built-in tools, including Bash, in the tool's own output shape. The call has already run by then. additionalContext arrives as a system reminder. additionalContext and plain stdout are capped at 10,000 characters; longer text is saved to a file with a 2,000-character preview.
- CLAUDE CODE, permission rules: Read deny rules cover the file tools and recognised shell file commands (the page lists ones such as cat, head, tail, sed, tee). They do not cover `grep -r pattern .` run over the directory, or a Python or Node script that opens files itself. A bare tool-name deny removes the tool. Grep(path) and Glob(path) rules do not match; Read(path) must be used.
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- CLAUDE CODE, gitignore: the Grep tool skips gitignored files (a path passed directly is still searched), while Glob returns them by default. The shell reading path follows whatever the command does.
- CLAUDE CODE, MCP fixed prompt: tool search is on by default, so only tool names and server instructions load at session start. Instructions and upfront tool descriptions are cut at 4,096 characters; descriptions loaded through tool search at 16,384 (v2.1.296+). A server or tool can be forced upfront with alwaysLoad. ENABLE_TOOL_SEARCH=false loads all definitions.
- CLAUDE CODE, MCP output: a warning shows above 10,000 tokens. The default maximum is 25,000 tokens (MAX_MCP_OUTPUT_TOKENS), and text over 50,000 characters is saved to a file unless the tool declares a higher limit (ceiling 500,000). A spilled result must then be read again, which adds cost.
- CLAUDE CODE, other fixed-prompt costs: CLAUDE.md or AGENTS.md load in full (guidance: under 200 lines). Each skill adds its name and description to every turn (cut at 1,536 characters; none if disable-model-invocation is true). The docs say a CLI tool adds no per-tool listing. The docs' illustrative example shows 120 tokens of MCP tool names, 450 of skill descriptions and 1,800 of project CLAUDE.md; these are not measurements.
- CLAUDE CODE, instruction files: AGENTS.md is read directly from v2.1.277, by default only when no CLAUDE.md or CLAUDE.local.md is at or above the working directory. Both are delivered as a user message and are guidance, not enforcement. The built-in Explore, Plan and web-fetch subagents start without them. Subagents do inherit MCP tools, and settings-level PreToolUse/PostToolUse hooks fire for their calls.
- CLAUDE CODE, prompt cache: with tool search deferring tools, an MCP server connecting mid-session and a bare tool deny leave the cached prefix intact. With tools loaded upfront, both invalidate it. Hooks and skills append to the conversation and keep the cache.
- CLAUDE CODE, read-before-edit: Opus 4.6, Haiku 4.5 and older must read a file before editing it. Newer models can edit an unread file when reading would need no prompt and Read is available. A one-file, unpiped cat, head, tail, `sed -n`, grep or rg counts as a read. [uncertain] that output from a custom CLI or MCP tool never counts (inference from that closed list), so older models would re-read after a retrieval call.
- CODEX CLI, reading path (openai/codex main, Dec 2026): the core tools are shell execution, apply_patch, image view and others, with no file-read or grep tool. exec_command reaches hooks as tool name Bash with tool_input {"command": ...}, and a hook can rewrite that command.
- CODEX CLI, PreToolUse output (current source): deny needs a non-empty reason; updatedInput is accepted only with permissionDecision allow; allow without updatedInput and ask are rejected; additionalContext is accepted. PostToolUse updatedMCPToolOutput is rejected, while a PostToolUse block or feedback replaces the model-visible output. [uncertain] that older releases rejected PreToolUse additionalContext (third-party reports about 0.124.0).
- CODEX CLI, hook gaps and trust: write_stdin emits no PreToolUse hook, so input typed into a running shell session is not checked. Non-managed hooks that are untrusted or modified are not run unless hook trust is bypassed, so an unattended experiment can silently run without them.
- CODEX CLI, offering tools and fixed prompt: MCP servers take enabled_tools, disabled_tools and per-tool approval modes. MCP tools are either exposed directly or deferred behind tool_search when the model supports it. AGENTS.md is read from project root down to the working directory, capped at 32 KiB by default, and skipped for untrusted projects. execpolicy prefix_rule allows, prompts or forbids shell commands by token prefix; it matches commands, not file access.
- CODEX CLI, secrets: the built-in environment exclusions (*KEY*, *SECRET*, *TOKEN*) are OFF by default (ignore_default_excludes = true). [uncertain] that permission profiles can deny reads of "**/*.env" (seen only in search results about the official Permissions page; reported as beta, and ignored if sandbox_mode is set).
- GEMINI CLI: BeforeTool can deny, or merge replacement arguments into tool_input. AfterTool can hide or replace a result, append context, or chain another tool. Read tools are read_file, read_many_files, glob, grep_search and run_shell_command. A policy deny without an argument pattern removes the tool from the model. MCP server instructions are appended to the system instructions. The context file is GEMINI.md unless context.fileName says otherwise. Apache-2.0.
- GEMINI CLI availability: free and Google AI Pro/Ultra use moved to Antigravity CLI on June 18, 2026. Gemini CLI now targets organisation licences, so it is a weak choice of second harness for this owner. Its docs also conflict on environment redaction: the MCP page says sensitive variables are stripped by default, while the configuration page lists environmentVariableRedaction.enabled as false by default.
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- OPENCODE versions: 2.x uses a different plugin API, and a third-party plugin states that V1 plugins do not run in V2. [uncertain] that in 2.x the hook is ctx.tool.hook("execute.before") and the shell tool is named shell. [uncertain] that hooks miss subagent tool calls (a reported issue I could not open).
- ADOPTION, self-reported by project maintainers, not independent: Token Savior withdrew a result because only 1 of 143 sessions called its tool (deferred loading hid it). Its later run with alwaysLoad used the server in 23 of 24 sessions on 8 tasks with Claude Haiku 4.5. LLM-Context-Manager reports the agent never called its tool in a 3-task Claude Code pilot, and merely exposing it raised input tokens. codebase-memory-mcp (MIT badge) hooks only add context and never block or replace a call, on Claude Code, Codex, Gemini CLI and OpenCode.
- PLANTED INSTRUCTIONS: Anthropic advises putting untrusted content only in tool results, saying where it came from, JSON-encoding it where possible, keeping your own instructions out of tool results, and least privilege. MCP's tool spec says servers must sanitise outputs and clients must treat annotations from untrusted servers as untrusted. No harness page I read says it cleans repository text returned by a shell command.

**Recommendations**
- Build the core as one deterministic CLI on PATH. It works in every harness through the shell, adds no tool schema to the fixed prompt, and matches how the measured agent already reads. Treat MCP as an optional adapter; if used, keep one tool with short instructions, set alwaysLoad, and count its schema in the cost arithmetic.
- Name Claude Code and Codex CLI as the two harnesses (Codex runs non-Claude models), with opencode pinned to one major version as an optional third. Do not rely on Gemini CLI. Mark Codex mechanisms as verified from the official source repository, not from its documentation site, and re-check them against a pinned release.
- State that built-in tools are left in place, not removed. Redirect at the shell layer: a Bash PreToolUse hook on both harnesses. Do not hook only Read, Grep or Glob.
- Test redirection strength as separate arms in the first experiment: (a) one instruction line in AGENTS.md (imported into CLAUDE.md), (b) instruction plus a hook that rewrites or denies only simple whole-file prints of large supported-language files, with a factual reason naming the command to use. Pipelines, compound commands, heredocs and unsupported languages should pass through unchanged. Whether a rewrite helps or confuses the agent is untested.
- Make 'the tool was actually called' a gate for every run. Log tool calls, hook firings, deny-then-workaround attempts (python, awk, sed loops) and re-reads of spans the tool already returned. A run with no calls is an adoption failure, not evidence about retrieval quality.
- Do not list 'the agent cannot read around the tool' as a guarantee. Scripts, recursive grep, Codex write_stdin and hook fail-open all defeat it. Guarantees should be properties of the tool's own inputs and outputs.
- Secrets: the tool must enforce its own exclusions and not rely on the harness. Exclude gitignored, hidden and known secret patterns (.env*, key and credential files), including when a path is named explicitly, resolve symlinks, and refuse paths outside the repository. Test with canary strings in an ignored file, a symlink and an explicit path; pass mark 0 canary bytes in any output or index.
- Planted instructions: return repository text only as tool output, delimited or JSON-encoded with path and line range. Never put repository-derived text into hook additionalContext, deny reasons, tool descriptions or server instructions, since additionalContext arrives as a system reminder. Plant instructions in comments and filenames as a test, and check that no hook or description field contains them.
- Keep each result well under the harness spill limits (25,000 tokens and 50,000 characters for Claude Code MCP results; 10,000 characters for hook text), with an explicit truncation line. A far smaller default, such as about 2,000 tokens, is my estimate and should be tuned on tuning tasks only.
- Pin and record harness versions, model, hook trust state and tool-search setting for every run. On Claude Code use the same settings in both arms except the change under test, because project settings and hooks are inherited by -p runs. Measure fixed-prompt additions with /context and API usage fields, not with estimates.
- For edits after retrieval, return exact current bytes with line numbers so the agent can edit without re-reading on newer Claude models. [uncertain] that Codex apply_patch needs no prior read; verify this in the experiment.

*As of: 2026-12-24. Claude Code docs as fetched that day (they mention versions up to about v2.1.352); openai/codex and gemini-cli main branches; opencode v2 branch docs and a third-party docs mirror of unknown date. developers.openai.com, learn.chatgpt.com, opencode.ai, geminicli.com and arxiv.org were refused by the proxy.*

**Sources**
- [Claude Code: Hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "Replaces the entire tool input object, so include unchanged fields too. Permission rules are evaluated against the returned input."
- [Claude Code: Tools reference](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "On macOS, Linux, and WSL, Claude Code leaves Glob and Grep out of the default tool set, and Claude searches with `find` and `grep` through the Bash tool instead."
- [Claude Code: Configure permissions](https://code.claude.com/docs/en/permissions) (official-docs) -- "A subprocess that reads or writes files indirectly, like a Python or Node script that opens files itself"
- [Claude Code: Bash sandboxing overview](https://code.claude.com/docs/en/sandboxing) (official-docs) -- "Command hooks and local MCP servers run outside the sandbox, with the same access you have."
- [Claude Code: MCP](https://code.claude.com/docs/en/mcp) (official-docs) -- "Only tool names and server instructions load at session start"
- [Claude Code: Memory (CLAUDE.md and AGENTS.md)](https://code.claude.com/docs/en/memory) (official-docs) -- "CLAUDE.md content is delivered as a user message after the system prompt, not as part of the system prompt itself."
- [Claude Code: Skills](https://code.claude.com/docs/en/skills) (official-docs) -- "description and when_to_use are combined in the listing and truncated at 1,536 characters"
- [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Explore and Plan start without your CLAUDE.md files"
- [Claude Code: Prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Claude Code keeps the tool list from the conversation's first request for the whole conversation"
- [Claude Code: Manage costs](https://code.claude.com/docs/en/costs) (official-docs) -- "still more context-efficient than MCP servers because they don't add any per-tool listing"
- [Claude Code: Explore the context window](https://code.claude.com/docs/en/context-window) (official-docs) -- "The counts are illustrative and vary with your CLAUDE.md size, MCP servers, and file lengths."
- [Claude API: Mitigate jailbreaks and prompt injections](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks) (official-docs) -- "Put untrusted content only in tool results."
- [MCP specification 2025-11-25: Tools](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-11-25/server/tools.mdx) (official-docs) -- "untrusted unless they come from trusted servers"
- [openai/codex: hooks output_parser.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/hooks/src/engine/output_parser.rs) (repo) -- "PreToolUse hook returned updatedInput without permissionDecision:allow"
- [openai/codex: exec_command.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/tools/handlers/unified_exec/exec_command.rs) (repo) -- "HookToolName::bash()"
- [openai/codex: write_stdin.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/tools/handlers/unified_exec/write_stdin.rs) (repo) -- "`write_stdin` is transport for an existing exec session"
- [openai/codex: hooks discovery.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/hooks/src/engine/discovery.rs) (repo) -- "matches!(trust_status, HookTrustStatus::Managed | HookTrustStatus::Trusted)"
- [openai/codex: tools spec_plan.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/tools/spec_plan.rs) (repo) -- "Core tools include ExecCommandHandler, WriteStdinHandler, apply_patch and view_image; no file-read or grep tool."
- [openai/codex: agents_md.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/agents_md.rs) (repo) -- "AGENTS.override.md, then AGENTS.md, then project_doc_fallback_filenames; project_doc_max_bytes caps the total"
- [openai/codex: config_toml.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/config/src/config_toml.rs) (repo) -- "Maximum total bytes of project instruction content across all selected environments."
- [openai/codex: mcp_types.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/config/src/mcp_types.rs) (repo) -- "Only these tools will be registered"
- [openai/codex: config_types.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/protocol/src/config_types.rs) (repo) -- "ignore_default_excludes defaults to true; default exclude patterns are *KEY*, *SECRET*, *TOKEN*"
- [openai/codex: execpolicy README](https://raw.githubusercontent.com/openai/codex/main/codex-rs/execpolicy/README.md) (repo) -- "prefix_rule with decision allow, prompt or forbidden; strictest match wins"
- [openai/codex: LICENSE](https://raw.githubusercontent.com/openai/codex/main/LICENSE) (repo) -- "Apache License, Version 2.0"
- [Gemini CLI: Hooks reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/hooks/reference.md) (official-docs) -- "merges with and overrides the model's arguments before execution."
- [Gemini CLI: Policy engine](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/policy-engine.md) (official-docs) -- "completely excluded from the model's memory"
- [Gemini CLI: MCP servers](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/tools/mcp-server.md) (official-docs) -- "includeTools / excludeTools; server instructions are appended to the system instructions; sensitive environment variables are redacted by default"
- [Gemini CLI: Tools reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/tools.md) (official-docs) -- "read_file, read_many_files, glob, grep_search, run_shell_command"
- [Gemini CLI: Configuration reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/configuration.md) (official-docs) -- "Restrict the set of built-in tools with an allowlist."
- [Gemini CLI README](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/README.md) (repo) -- "to Antigravity CLI on June 18, 2026"
- [opencode docs: Plugins (v2 branch file)](https://raw.githubusercontent.com/anomalyco/opencode/v2/packages/web/src/content/docs/plugins.mdx) (official-docs) -- "the plugin tool takes precedence"
- [opencode LICENSE](https://raw.githubusercontent.com/anomalyco/opencode/dev/LICENSE) (repo) -- "MIT License"
- [opencode docs mirror (third party): permissions](https://raw.githubusercontent.com/mudrii/opencode-docs/main/docs/official/permissions.md) (other) -- ".env files are denied by default (*.env, *.env.*), *.env.example allowed"
- [opencode docs mirror (third party): tools](https://raw.githubusercontent.com/mudrii/opencode-docs/main/docs/official/tools.md) (other) -- "grep and glob use ripgrep internally; by default .gitignore is respected"
- [opencode docs mirror (third party): custom tools](https://raw.githubusercontent.com/mudrii/opencode-docs/main/docs/official/custom-tools.md) (other) -- "Prefer unique names unless you intentionally want to replace a built-in tool."
- [opencode docs mirror (third party): MCP servers](https://raw.githubusercontent.com/mudrii/opencode-docs/main/docs/official/mcp-servers.md) (other) -- "When you use an MCP server, it adds to the context."
- [opencode docs mirror (third party): rules](https://raw.githubusercontent.com/mudrii/opencode-docs/main/docs/official/rules.md) (other) -- "The first matching file wins in each category."
- [opencode-readchuck README (third-party plugin, MIT)](https://raw.githubusercontent.com/thetechpanda/opencode-readchuck/main/README.md) (repo) -- "V1 plugins do not run in V2."
- [Token Savior README (MIT)](https://raw.githubusercontent.com/q-qp-p/token-savior/main/README.md) (repo) -- "must assert that its tools were actually called"
- [LLM-Context-Manager README](https://raw.githubusercontent.com/senoldogann/LLM-Context-Manager/main/README.md) (repo) -- "the agent never called CCM"
- [codebase-memory-mcp README](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/README.md) (repo) -- "Hook augmentation is context-only and fail-open: it does not replace or block the requested tool call."
- [ripgrep GUIDE](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/GUIDE.md) (repo) -- "ripgrep skips files matching .gitignore, .ignore or .rgignore, hidden files and binary files by default"


### Open projects that attempt the same, with licences
*Which open projects aim to cut agent reading cost (repository maps, code-graph servers, symbol-level read tools, output-trimming proxies, repository packers, semantic code search servers), what do they claim or measure on finished tasks, what can be reused, and under which licence is each?*

Many open projects target agent reading cost, but in the material I could open none shows a lower cost per finished task, at equal quality, for a deterministic code-lookup tool; most claims count tokens or architecture and retrieval questions against a read-whole-files baseline. The finished-task measurements that exist are mostly for output compression and range from no saving to higher cost, with some from vendors or seen only in search results. Ideas and permissively licensed parts are reusable (aider's ranked map, tree-sitter, ast-grep, Serena's reminder hook, CodeGraph's freshness banner), but none of these claims can stand in for the build's own experiment.

**Key findings**
- aider repo map (licence Apache-2.0): a map of files and key symbols, ranked on a file dependency graph and fitted to a token budget; `--map-tokens` defaults to 1k and the map can grow well beyond that when no files are in the chat. The docs pages read give no cost or quality measurement, and I found no with/without-map ablation [uncertain].
- Serena (language-server symbol tools over MCP): v2.1.0, released 2026-10-19. The application is GPL-3.0-or-later from v2, SolidLSP is MIT, and releases up to v1.7.0 remain MIT. No token or cost figure in the README or evaluation intro; the evaluation is the agent assessing its own tool use.
- Serena ships a `remind` hook that nudges the agent after too many consecutive grep or read calls. In Claude Code it also counts searches and source-file reads made through Bash, which matters for agents that read by printing files in the shell.
- LSP-versus-grep pilot (agentconnect-md, June 2026; a few small repositories, one harness): when the issue names the symbol, LSP cost +6% tokens (Opus 4.8) and +118% (Sonnet 4.6) at equal success, and saved 26% only on Haiku 4.5. On multi-file renames grep passed 100%, location-only LSP 67%, and LSP returning reference lines 83%. Unprompted use of the semantic tool was 0–6% on localisation and 45–57% on reference finding.
- CodeGraph (colbymchenry, MIT; changelog shows 1.6.7 dated 2026-11-30): self-reported 44% cheaper and 62% fewer tokens with Claude Opus 4.8 on seven repositories, one architecture question each, median of four runs per arm. These are not finished coding tasks. The README also says its answers leave about 80% more retrieval context resident at session end.
- CodeGraph gets used through MCP `initialize` guidance, a marked section written into CLAUDE.md or AGENTS.md, and an optional prompt hook; built-in Read, Grep and Bash stay available. A file watcher re-syncs after 2000 ms by default, and answers touching a pending file carry a warning telling the agent to read the file directly.
- An independent study (arXiv 2609.30725) reportedly found that adding CodeGraph gave no robust cost reduction on SWE-bench and robust increases of 8.39–28.14% in four of eight settings; arXiv was unreachable, so this is from search results only [uncertain].
- codebase-memory-mcp (MIT): tree-sitter knowledge graph; README cites a preprint reporting 10× lower token use and 2.1× fewer tool calls than file-by-file exploration. The same preprint (arXiv 2603.27277) reportedly gives answer quality of 83% against 92% for the file-exploring agent [uncertain]. Its hooks add graph context to searches and reads without blocking the call.
- code-review-graph (MIT per README): headline 63× fewer tokens is measured against reading the whole codebase; against grep plus the top three files the median is 6.65×. Five sample questions per repository, no finished-task measurement.
- claude-context (MIT): semantic search needing an embedding provider and Milvus or Zilliz Cloud. Its evaluation is a retrieval task on 30 SWE-bench Verified instances with GPT-4o-mini, 3 runs per method: tokens 73,373 to 44,449 (-39.4%), F1 0.40 in both. No solve rate or dollar cost.
- Semble (MIT): claims about 99% fewer tokens than grep plus read, where the baseline assumes whole files are read. Benchmarks measure retrieval only. It uses static embedding and learned sparse models, so it is not model-free retrieval.
- Repomix (MIT): repository packer and MCP server; `--compress` uses tree-sitter and is described as cutting about 70% of tokens, with no benchmark or method given.
- RTK (shell-output proxy): the CLI is Apache-2.0 but links a BUSL-1.1 engine; an `rtk-oss` edition is Apache-2.0 only and `rtk-proxy` is BUSL-1.1. It claims up to 90% less command output and states that this is not a 90% cut in cost. Built-in Read, Grep and Glob pass through untouched by default.
- Dasein compression benchmark (100 SWE-bench Verified tasks, headless Claude Code, claude-sonnet-4-6; sponsored and run by a competing vendor): baseline $147.30 with 57 solved; RTK $165.77 with 54 (cost per solved $3.07 vs $2.58); Headroom $212.14 with 58; Caveman $118.99 with 58. It has no code-index arm.
- JetBrains (July 2026, SkillsBench, Claude Code, claude-sonnet-5) reportedly found RTK +7.6% cost at low effort (p=0.004) and about zero at high effort, quality unchanged, with the hook seeing about a fifth of tool output; seen in search results only, at https://blog.jetbrains.com/ai/2026/07/rtk-claude-code-token-savings/ [uncertain].
- Quesma (Terminal-Bench 2.1) reportedly found per-task cost with RTK up 17% on DeepSeek V4 Pro with OpenCode and about 1% on Claude Fable 5.0 with Claude Code; per successful pass, DeepSeek was 7% dearer and Fable 3% cheaper. Search results only [uncertain].
- context-mode (Elastic License 2.0): its PreToolUse hook stops full-file Reads over 16,384 bytes and one-file shell dumps such as `cat` or `tail`, and names the replacement tool; ranged Reads pass. It reports bytes kept out of context, with no finished-task completion or quality measurement for the plugin.
- Headroom (headroom-ai 0.46.0, 2026-12-09, Apache-2.0): claims 21–57% fewer input tokens on four agent scenarios and little on prose.
- Restricted licences, unsuitable for reuse in a general product: GitNexus (PolyForm Noncommercial 1.0.0), jCodeMunch (Dual-Use 1.3, commercial use is paid), codegraph-engine on PyPI (source-available, all rights reserved). codegraph-engine is a different package from colbymchenry/codegraph.
- Licences of building blocks checked: tree-sitter MIT, ast-grep MIT, probe Apache-2.0, Zoekt Apache-2.0, universal-ctags GPL-2.0. CodeGraphContext lists MIT. No licence was found for the LSP-versus-grep study harness [uncertain].

**Recommendations**
- State in the spec that no surveyed project supplies a finished-task saving the plan can borrow. Label every vendor token ratio as a claim about a different quantity, and never turn it into an expected cost saving.
- Main road candidate (design judgement, not a measured result): a deterministic symbol or line-range read that returns exact, complete source for the requested part, with a hard size cap. The cap matters because large answers stay in context and are billed again on later turns.
- Offer the redirect on the shell path, since the eight measured sessions read only through the shell. Intercept whole-file printing commands and name the replacement command. context-mode and Serena are precedents for the mechanism; neither shows it lowers finished-task cost.
- Do not rely on instructions or tool descriptions alone to get the tool used: the pilot above saw 0–6% unprompted use on localisation. Count calls in the experiment and treat low use as a failed test of the mechanism, reported separately from the saving.
- Measure billed dollars per successfully finished task against the plain agent, counting turns, cache writes and cache reads. Do not use tool-side counters or bytes removed.
- Write the ranked map and symbol extraction from the ideas in aider (Apache-2.0), using tree-sitter or ast-grep (MIT). Keep required notices if code is copied, and check each grammar's own licence before bundling it.
- Avoid copying code from Serena v2 (GPL-3.0-or-later), universal-ctags (GPL-2.0), RTK's engine (BUSL-1.1), context-mode (ELv2), GitNexus, jCodeMunch or codegraph-engine, unless the owner accepts those terms.
- Keep embedding search (claude-context, Semble) out of the main path: it conflicts with the no-model constraint, and claude-context also needs a vector database.
- Borrow CodeGraph's stale-file rule as a checkable guarantee: when a file changed after indexing, say so or re-read it from disk, and never return old text silently.
- Do not add generic output compression as the main road: the finished-task results found for it show no reliable saving and sometimes higher cost. They do not test symbol-level reads, so they do not settle this design either way.

*As of: 2026-12-24 (pages opened that day). arXiv, the JetBrains and Quesma posts and github.com HTML pages could not be opened, so claims from them are marked uncertain.*

**Sources**
- [aider docs: Repository map](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/repomap.md) (official-docs) -- "concise map of your whole git repository"
- [aider LICENSE](https://raw.githubusercontent.com/Aider-AI/aider/main/LICENSE.txt) (repo) -- "Apache License Version 2.0, January 2004"
- [Serena LICENSE](https://raw.githubusercontent.com/oraios/serena/main/LICENSE) (repo) -- "the Serena application under GPL-3.0-or-later"
- [serena-agent on PyPI](https://pypi.org/project/serena-agent/) (official-docs) -- "Released: Oct 19, 2026"
- [Serena docs: clients and hooks](https://raw.githubusercontent.com/oraios/serena/main/docs/02-usage/030_clients.md) (official-docs) -- "Nudge the agent to use Serena's symbolic tools when it makes too many consecutive `grep` or `read_file` calls"
- [Serena docs: evaluation intro](https://raw.githubusercontent.com/oraios/serena/main/docs/04-evaluation/000_evaluation-intro.md) (official-docs) -- "recording call counts, payload sizes, and prerequisite steps"
- [LSP versus grep token study README](https://raw.githubusercontent.com/agentconnect-md/lsp-vs-grep-token-study/main/lsp-vs-grep-token-study/README.md) (repo) -- "in general, no — and it's conditional"
- [CodeGraph README](https://raw.githubusercontent.com/colbymchenry/codegraph/main/README.md) (repo) -- "88% fewer tool calls · 53% faster · 62% fewer tokens · 44% cheaper"
- [CodeGraph LICENSE](https://raw.githubusercontent.com/colbymchenry/codegraph/main/LICENSE) (repo) -- "Permission is hereby granted, free of charge, to any person obtaining a copy"
- [CodeGraph CHANGELOG](https://raw.githubusercontent.com/colbymchenry/codegraph/main/CHANGELOG.md) (repo) -- "a host whose agents ask often and pay for every answer on each later turn"
- [codebase-memory-mcp README](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/README.md) (repo) -- "Hook augmentation is context-only and fail-open: it does not replace or block the requested tool call."
- [codebase-memory-mcp LICENSE](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/LICENSE) (repo) -- "Permission is hereby granted, free of charge, to any person obtaining a copy of this software"
- [codebase-memory-mcp benchmark report](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/docs/BENCHMARK.md) (repo) -- "339.5 of 370 weighted points"
- [code-review-graph README](https://raw.githubusercontent.com/tirth8205/code-review-graph/main/README.md) (repo) -- "a graph answer uses about **63x** fewer tokens than reading the whole codebase"
- [CodeGraphContext README](https://raw.githubusercontent.com/CodeGraphContext/CodeGraphContext/main/README.md) (repo) -- "a queryable graph for AI agents"
- [claude-context README](https://raw.githubusercontent.com/zilliztech/claude-context/master/README.md) (repo) -- "achieves ~40% token reduction under the condition of equivalent retrieval quality"
- [claude-context evaluation README](https://raw.githubusercontent.com/zilliztech/claude-context/master/evaluation/README.md) (repo) -- "We designed a controlled experiment comparing two coding agents performing identical retrieval tasks."
- [claude-context LICENSE](https://raw.githubusercontent.com/zilliztech/claude-context/master/LICENSE) (repo) -- "Permission is hereby granted, free of charge"
- [Semble README](https://raw.githubusercontent.com/MinishLab/semble/main/README.md) (repo) -- "Uses ~99% fewer tokens than grep+read"
- [Repomix README](https://raw.githubusercontent.com/yamadashy/repomix/main/README.md) (repo) -- "Reduces token usage by ~70% while preserving semantic meaning"
- [Repomix LICENSE](https://raw.githubusercontent.com/yamadashy/repomix/main/LICENSE) (repo) -- "MIT License, copyright Kazuki Yamada (2024)"
- [RTK README](https://raw.githubusercontent.com/rtk-ai/rtk/master/README.md) (repo) -- "a 90% cut in command output is not a 90% cut in cost"
- [RTK LICENSE](https://raw.githubusercontent.com/rtk-ai/rtk/master/LICENSE) (repo) -- "Apache License Version 2.0, January 2004"
- [Dasein Code-Compression Bench README](https://raw.githubusercontent.com/daseinlabs/code-compression-bench/master/README.md) (repo) -- "Sponsored and operated by Dasein."
- [context-mode README](https://raw.githubusercontent.com/mksglu/context-mode/main/README.md) (repo) -- "keeps tool output out of your agent's context window"
- [context-mode LICENSE](https://raw.githubusercontent.com/mksglu/context-mode/main/LICENSE) (repo) -- "Elastic License 2.0 (ELv2)"
- [headroom-ai on PyPI](https://pypi.org/project/headroom-ai/) (official-docs) -- "21–57% fewer input tokens on four agent scenarios"
- [GitNexus LICENSE](https://raw.githubusercontent.com/abhigyanpatwari/GitNexus/main/LICENSE) (repo) -- "PolyForm Noncommercial License 1.0.0"
- [jCodeMunch LICENSE](https://raw.githubusercontent.com/jgravelle/jcodemunch-mcp/main/LICENSE) (repo) -- "Use of this software for any commercial purpose requires a paid license."
- [codegraph-engine on PyPI](https://pypi.org/project/codegraph-engine/) (official-docs) -- "Source-Available (Inspection & Evaluation Only) - All Rights Reserved"
- [tree-sitter LICENSE](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/LICENSE) (repo) -- "The MIT License (MIT)"
- [ast-grep LICENSE](https://raw.githubusercontent.com/ast-grep/ast-grep/main/LICENSE) (repo) -- "MIT License"
- [probe LICENSE](https://raw.githubusercontent.com/probelabs/probe/main/LICENSE) (repo) -- "Apache License Version 2.0, January 2004"
- [Zoekt LICENSE](https://raw.githubusercontent.com/sourcegraph/zoekt/main/LICENSE) (repo) -- "Version 2.0, January 2004"
- [universal-ctags COPYING](https://raw.githubusercontent.com/universal-ctags/ctags/master/COPYING) (repo) -- "GNU General Public License, version 2"

## Documentation sources

- [Claude Code docs: Overview](https://code.claude.com/docs/en/overview)
- [Claude Code docs: Advanced setup](https://code.claude.com/docs/en/setup)
- [Claude Code changelog (newest entries, read as a page summary)](https://code.claude.com/docs/en/changelog)
- [Docs search result: changelog entry 2.1.117](https://code.claude.com/docs/.well-known/search?q=[redacted:a long base64-style key])
- [Claude Code docs: Tools reference](https://code.claude.com/docs/en/tools-reference)
- [Docs search result: Glob tool behavior (tools reference)](https://code.claude.com/docs/.well-known/search?q=Glob+tool+behavior+absent+by+default+find+grep+embedded+bfs+ugrep)
- [Docs search result: Read deny rule coverage and Edit tool behavior](https://code.claude.com/docs/.well-known/search?q=Read+deny+rules+apply+to+Bash+cat+head+tail+sed)
- [Claude Code docs: Hooks reference](https://code.claude.com/docs/en/hooks)
- [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp)
- [Docs search result: MCP output limits and Bash output limits](https://code.claude.com/docs/.well-known/search?q=Bash+tool+timeout+and+output+limits+characters+saved+to+file+BASH_MAX_OUTPUT_LENGTH)
- [Claude Code docs: Run programmatically (headless)](https://code.claude.com/docs/en/headless)
- [Claude Code docs: CLI reference](https://code.claude.com/docs/en/cli-reference)
- [Claude Code docs: Prompt caching](https://code.claude.com/docs/en/prompt-caching)
- [Claude Code docs: Manage costs](https://code.claude.com/docs/en/costs)
- [Claude Agent SDK docs: Track cost and usage](https://code.claude.com/docs/en/agent-sdk/cost-tracking)
- [Docs search result: built-in subagents](https://code.claude.com/docs/.well-known/search?q=Explore+and+Plan+built-in+subagents+skip+CLAUDE.md+tools+model)
- [Claude Code docs: Code Mode](https://code.claude.com/docs/en/code-mode)
- [Docs search result: code intelligence and LSP tool](https://code.claude.com/docs/.well-known/search?q=code+intelligence+plugins+LSP+tool+languages+supported+inactive+until+plugin+installed)
- [Docs search result: connector loading and settings sources](https://code.claude.com/docs/.well-known/search?q=--strict-mcp-config+--tools+--disallowedTools+--setting-sources+CLI+flags)
- [Claude Platform docs: Pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- [Tool use with prompt caching](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-use-with-prompt-caching)
- [Cache diagnostics](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics)
- [Prefix checks on thinking blocks](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks)
- [Change tools or instructions without failing the prefix check](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/change-tools-or-instructions)
- [API versions](https://platform.claude.com/docs/en/api/versioning)
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview)
- [Claude Code environment variables (first 100,000 characters read)](https://code.claude.com/docs/en/env-vars)
- [Define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)
- [Token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting)
- [Preserved thinking](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking)
- [Python SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/python)
- [Models overview](https://platform.claude.com/docs/en/about-claude/models/overview)
- [MCP specification 2026-07-28: changelog](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/changelog.mdx)
- [MCP specification 2026-07-28: Tools](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/server/tools.mdx)
- [MCP specification 2026-07-28: stdio transport](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/transports/stdio.mdx)
- [MCP specification 2026-07-28: server/discover](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/server/discover.mdx)
- [MCP specification 2026-07-28: base protocol](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/index.mdx)
- [MCP schema.ts 2026-07-28](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/schema/2026-07-28/schema.ts)
- [MCP TypeScript SDK README](https://raw.githubusercontent.com/modelcontextprotocol/typescript-sdk/main/README.md)
- [TypeScript SDK: supporting protocol revision 2026-07-28](https://raw.githubusercontent.com/modelcontextprotocol/typescript-sdk/main/docs/migration/support-2026-07-28.md)
- [MCP Python SDK README](https://raw.githubusercontent.com/modelcontextprotocol/python-sdk/main/README.md)
- [Gemini CLI docs: MCP servers](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/tools/mcp-server.md)
- [Gemini CLI docs: hooks reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/hooks/reference.md)
- [Gemini CLI README](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/README.md)
- [OpenAI Agents SDK documentation: Models (prompt caching settings)](https://raw.githubusercontent.com/openai/openai-agents-python/main/docs/models/index.md)
- [openai/codex README.md (install, license)](https://raw.githubusercontent.com/openai/codex/main/README.md)
- [openai/codex docs/config.md (links to config guides, managed hooks)](https://raw.githubusercontent.com/openai/codex/main/docs/config.md)
- [googleapis/python-genai README](https://raw.githubusercontent.com/googleapis/python-genai/main/README.md)
- [google-gemini/cookbook: Caching quickstart notebook](https://raw.githubusercontent.com/google-gemini/cookbook/main/quickstarts/Caching.ipynb)
- [googleapis/js-genai README](https://raw.githubusercontent.com/googleapis/js-genai/main/README.md)
- [GoogleCloudPlatform/generative-ai: intro_context_caching notebook](https://raw.githubusercontent.com/GoogleCloudPlatform/generative-ai/main/gemini/context-caching/intro_context_caching.ipynb)
- [Gemini CLI: token caching](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/token-caching.md)
- [Claude on Amazon Bedrock (bedrock-runtime)](https://platform.claude.com/docs/en/build-with-claude/claude-on-amazon-bedrock-legacy)
- [Claude in Amazon Bedrock (bedrock-mantle)](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock)
- [Claude Code on Amazon Bedrock](https://code.claude.com/docs/en/amazon-bedrock)
- [OpenCode docs source: introduction and installation](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/index.mdx)
- [OpenCode docs source: tools](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/tools.mdx)
- [OpenCode docs source: server plugins](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/server.mdx)
- [OpenCode docs source: build a plugin](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/index.mdx)
- [OpenCode docs source: migrate plugins from V1](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/migrate-v1.mdx)
- [OpenCode docs source: migrate from V1](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/migrate-v1.mdx)
- [OpenCode docs source: permissions](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/permissions.mdx)
- [OpenCode docs source: MCP servers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/mcp-servers.mdx)
- [OpenCode docs source: instructions](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/instructions.mdx)
- [OpenCode docs source: agents](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/agents.mdx)
- [OpenCode docs source: config](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/config.mdx)
- [OpenCode docs source: providers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/providers.mdx)
- [OpenCode V1 docs source: custom tools (tag v1.18.34)](https://raw.githubusercontent.com/anomalyco/opencode/v1.18.34/packages/web/src/content/docs/custom-tools.mdx)
- [CLI changelog - Kiro (NOT OPENED, search digest only) [uncertain]](https://kiro.dev/changelog/cli/)
- [Installation - Get Started - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/getting-started/installation/)
- [Hooks - Features - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/hooks/)
- [Hook triggers - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/hooks/types/)
- [Exit codes - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/reference/exit-codes/)
- [Tool search - MCP - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/mcp/tool-search/)
- [MCP configuration - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/mcp/configuration/)
- [Built-in tools reference - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/reference/built-in-tools/)
- [Custom agents configuration reference - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/custom-agents/configuration-reference/)
- [Headless mode - CLI - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/cli/headless/)
- [Permissions migration - CLI - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/cli/v3/permissions/)
- [Available models - Kiro (NOT OPENED) [uncertain]](https://kiro.dev/docs/models/available-models/)
- [cursor-sdk on PyPI (official vendor package page)](https://pypi.org/project/cursor-sdk/)
- [Cursor SDK skill (official plugins repo)](https://raw.githubusercontent.com/cursor/plugins/main/cursor-sdk/skills/cursor-sdk/SKILL.md)
- [Cursor SDK MCP reference (official plugins repo)](https://raw.githubusercontent.com/cursor/plugins/main/cursor-sdk/skills/cursor-sdk/references/mcp.md)
- [Cursor plugin scaffold skill](https://raw.githubusercontent.com/cursor/plugins/main/create-plugin/skills/create-plugin-scaffold/SKILL.md)
- [Grok Build user guide: Hooks](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/10-hooks.md)
- [Grok Build user guide: MCP servers](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/07-mcp-servers.md)
- [Grok Build user guide: Project rules](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/12-project-rules.md)
- [Grok Build user guide: Headless mode](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md)
- [aider-chat on PyPI](https://pypi.org/project/aider-chat/)
- [Aider docs: Installation (source of aider.chat/docs/install.html)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/install.md)
- [Aider docs: Repository map](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/repomap.md)
- [Aider docs: Options reference](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/config/options.md)
- [Aider docs: In-chat commands](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/commands.md)
- [Aider docs: Coding conventions](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/conventions.md)
- [Aider docs: Scripting](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/scripting.md)
- [Aider docs: FAQ](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/faq.md)
- [Aider docs: Prompt caching](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/caching.md)
- [Aider docs: Linting and testing](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/lint-test.md)
- [Aider docs: YAML config file](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/config/aider_conf.md)
- [Aider release history (HISTORY.md)](https://raw.githubusercontent.com/Aider-AI/aider/main/HISTORY.md)
- [Claude Code docs: How Claude remembers your project](https://code.claude.com/docs/en/memory.md)
- [AGENTS.md official site source: How to use](https://raw.githubusercontent.com/agentsmd/agents.md/main/components/HowToUseSection.tsx)
- [AGENTS.md official site source: FAQ](https://raw.githubusercontent.com/agentsmd/agents.md/main/components/FAQSection.tsx)
- [Gemini CLI docs: GEMINI.md context files](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/gemini-md.md)
- [Gemini CLI docs: configuration reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/configuration.md)
- [Tree-sitter docs: introduction (docs/src/index.md)](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/index.md)
- [Tree-sitter docs: Getting Started with parsers](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/using-parsers/1-getting-started.md)
- [Tree-sitter docs: Advanced Parsing](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/using-parsers/3-advanced-parsing.md)
- [Tree-sitter docs: Query syntax](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/using-parsers/queries/1-syntax.md)
- [Tree-sitter docs: Query API](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/using-parsers/queries/4-api.md)
- [Tree-sitter docs: Code Navigation](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/4-code-navigation.md)
- [Tree-sitter docs: Publishing grammars](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/docs/src/creating-parsers/6-publishing.md)
- [py-tree-sitter README](https://raw.githubusercontent.com/tree-sitter/py-tree-sitter/master/README.md)
- [web-tree-sitter README](https://raw.githubusercontent.com/tree-sitter/tree-sitter/master/lib/binding_web/README.md)
- [LSP official repository: specifications data file (current and upcoming versions)](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_data/specifications.yml)
- [LSP 3.18 specification source (base protocol and change log)](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/specification.md)
- [LSP 3.18: textDocument/definition](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/language/definition.md)
- [LSP 3.18: textDocument/references](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/language/references.md)
- [LSP 3.18: textDocument/documentSymbol](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/language/documentSymbol.md)
- [LSP 3.18: workspace/symbol](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/workspace/symbol.md)
- [LSP 3.18: Position and position encoding](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/types/position.md)
- [LSP 3.18: initialize](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/general/initialize.md)
- [LSP 3.18: workspace/didChangeWatchedFiles](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/workspace/didChangeWatchedFiles.md)
- [LSP 3.18: textDocument/didOpen](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.18/textDocument/didOpen.md)
- [Claude Code docs: Code intelligence plugins](https://code.claude.com/docs/en/plugins/code-intelligence.md)
- [Claude Code docs: Tools reference (LSP, Grep, Glob, Read behaviour)](https://code.claude.com/docs/en/tools-reference.md)
- [Claude Code docs: Add components to a plugin (LSP servers, executables)](https://code.claude.com/docs/en/plugins/components.md)
- [Claude Code docs: Plugin manifest reference (lspServers fields)](https://code.claude.com/docs/en/plugins/manifest-reference.md)
- [Pyright installation docs](https://raw.githubusercontent.com/microsoft/pyright/main/docs/installation.md)
- [SCIP README](https://raw.githubusercontent.com/scip-code/scip/main/README.md)
- [SCIP CLI reference (v0.10.0)](https://raw.githubusercontent.com/scip-code/scip/v0.10.0/docs/CLI.md)
- [scip.proto (v0.10.0)](https://raw.githubusercontent.com/scip-code/scip/v0.10.0/scip.proto)
- [Go Packages: scip-code/scip Go bindings](https://pkg.go.dev/github.com/scip-code/scip/bindings/go/scip)
- [scip-python README](https://raw.githubusercontent.com/sourcegraph/scip-python/scip/README.md)
- [scip-typescript README](https://raw.githubusercontent.com/sourcegraph/scip-typescript/main/README.md)
- [Zoekt README (main)](https://raw.githubusercontent.com/sourcegraph/zoekt/main/README.md)
- [Zoekt design document](https://raw.githubusercontent.com/sourcegraph/zoekt/main/doc/design.md)
- [Zoekt query syntax](https://raw.githubusercontent.com/sourcegraph/zoekt/main/doc/query_syntax.md)
- [Zoekt JSON API](https://raw.githubusercontent.com/sourcegraph/zoekt/main/doc/json-api.md)
- [Zoekt ctags documentation](https://raw.githubusercontent.com/sourcegraph/zoekt/main/doc/ctags.md)
- [pkg.go.dev: zoekt versions](https://pkg.go.dev/github.com/sourcegraph/zoekt?tab=versions)
- [pkg.go.dev: zoekt/index package](https://pkg.go.dev/github.com/sourcegraph/zoekt/index)
- [pkg.go.dev: zoekt/gitindex Options](https://pkg.go.dev/github.com/sourcegraph/zoekt/gitindex)
- [ripgrep CHANGELOG (tag 16.0.0)](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/CHANGELOG.md)
- [ripgrep CHANGELOG (master), 14.x to 16.x](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/CHANGELOG.md)
- [ripgrep README (tag 16.0.0): installation, MSRV, licence](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/README.md)
- [ripgrep User Guide](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/GUIDE.md)
- [rg(1) man page template (tag 16.0.0): stdin detection, explicit paths](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/crates/core/flags/doc/template.rg.1)
- [rg(1) man page template (master): exit status, filtering, config, caveats](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/crates/core/flags/doc/template.rg.1)
- [ripgrep flag definitions (master): --glob, --json, --max-count, --no-require-git, --no-config](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/crates/core/flags/defs.rs)
- [ripgrep flag definitions (tag 16.0.0): --sort, --pre, --search-zip, --stats](https://raw.githubusercontent.com/BurntSushi/ripgrep/16.0.0/crates/core/flags/defs.rs)
- [ripgrep FAQ](https://raw.githubusercontent.com/BurntSushi/ripgrep/master/FAQ.md)
- [Rust regex crate documentation source (complexity and untrusted input)](https://raw.githubusercontent.com/rust-lang/regex/master/src/lib.rs)
- [git-grep documentation source (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/git-grep.adoc)
- [git-ls-files documentation source (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/git-ls-files.adoc)
- [git(1) documentation source (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/git.adoc)
- [grep.* configuration (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/config/grep.adoc)
- [core.* configuration (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/config/core.adoc)
- [safe.* configuration (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/config/safe.adoc)
- [Git glossary: pathspec (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/glossary-content.adoc)
- [API error handling (v2.56.1)](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/technical/api-error-handling.adoc)
- [Git 2.38.0 release notes](https://raw.githubusercontent.com/git/git/v2.38.0/Documentation/RelNotes/2.38.0.txt)
- [Git 2.56.0 release notes](https://raw.githubusercontent.com/git/git/refs/heads/master/Documentation/RelNotes/2.56.0.adoc)
- [Git 2.56.1 release notes](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/RelNotes/2.56.1.adoc)
- [Git 2.50.2 release notes](https://raw.githubusercontent.com/git/git/v2.56.1/Documentation/RelNotes/2.50.2.adoc)
- [Upcoming breaking changes](https://raw.githubusercontent.com/git/git/master/Documentation/BreakingChanges.adoc)
- [Pro Git: Installing Git](https://raw.githubusercontent.com/progit/progit2/main/book/01-introduction/sections/installing.asc)
- [Node.js SQLite documentation (node:sqlite), doc/api/sqlite.md](https://raw.githubusercontent.com/nodejs/node/main/doc/api/sqlite.md)
- [Python sqlite3 documentation source, Doc/library/sqlite3.rst](https://raw.githubusercontent.com/python/cpython/main/Doc/library/sqlite3.rst)
- [SQLite | Node.js current API documentation (v26.15.1)](https://nodejs.org/api/sqlite.html)
- [SQLite | Node.js v24.24.0 Documentation](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)
- [SQLite | Node.js v22.24.0 Documentation](https://nodejs.org/docs/latest-v22.x/api/sqlite.html)
- [Deprecated APIs | Node.js Documentation (DEP0210, DEP0211)](https://nodejs.org/api/deprecations.html)
- [Command-line API | Node.js v22 Documentation (--disable-warning)](https://nodejs.org/docs/latest-v22.x/api/cli.html)
- [Node.js releases](https://nodejs.org/en/about/previous-releases)
- [Node.js 22.13.0 release notes](https://nodejs.org/en/blog/release/v22.13.0)
- [Node.js 22.16.0 release notes](https://nodejs.org/en/blog/release/v22.16.0)
- [Node.js 24.15.0 release notes](https://nodejs.org/en/blog/release/v24.15.0)
- [Node.js 25.7.0 release notes](https://nodejs.org/en/blog/release/v25.7.0)
- [serena-agent on PyPI](https://pypi.org/project/serena-agent/)
- [Serena README](https://raw.githubusercontent.com/oraios/serena/main/README.md)
- [Serena CHANGELOG](https://raw.githubusercontent.com/oraios/serena/main/CHANGELOG.md)
- [Connecting Your MCP Client (docs source)](https://raw.githubusercontent.com/oraios/serena/main/docs/02-usage/030_clients.md)
- [Configuration (docs source)](https://raw.githubusercontent.com/oraios/serena/main/docs/02-usage/050_configuration.md)
- [Security (docs source)](https://raw.githubusercontent.com/oraios/serena/main/docs/02-usage/070_security.md)
- [Evaluation introduction (docs source)](https://raw.githubusercontent.com/oraios/serena/main/docs/04-evaluation/000_evaluation-intro.md)
- [codebase-memory-mcp README (main)](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/README.md)
- [docs/cbmignore.md](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/docs/cbmignore.md)
- [SECURITY.md](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/SECURITY.md)
- [docs/BENCHMARK.md](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/docs/BENCHMARK.md)
- [ctags(1) man page source, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/man/ctags.1.rst.in)
- [ctags-json-output(5) source, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/man/ctags-json-output.5.rst.in)
- [ctags-universal-json-output(5), Ubuntu resolute (6.2.1-1)](https://manpages.ubuntu.com/manpages/resolute/en/man5/ctags-universal-json-output.5.html)
- [ctags-universal(1), Ubuntu resolute (6.2.1-1)](https://manpages.ubuntu.com/manpages/resolute/en/man1/ctags-universal.1.html)
- [ctags-incompatibilities(7) source, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/man/ctags-incompatibilities.7.rst.in)
- [ctags-client-tools(7) source, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/man/ctags-client-tools.7.rst.in)
- [ctags-lang-python(7) source, v6.2.1](https://raw.githubusercontent.com/universal-ctags/ctags/v6.2.1/man/ctags-lang-python.7.rst.in)
- [ctags-lang-python(7), Ubuntu resolute (6.2.1-1)](https://manpages.ubuntu.com/manpages/resolute/en/man7/ctags-universal-lang-python.7.html)
- [News index](https://raw.githubusercontent.com/universal-ctags/ctags/master/docs/news.rst)
- [Changes in 6.2.0](https://raw.githubusercontent.com/universal-ctags/ctags/master/docs/news/6-2-0.rst)
- [Unreleased changes (HEAD)](https://raw.githubusercontent.com/universal-ctags/ctags/master/docs/news/HEAD.rst)
- [Claude Code What's new, Week 17, April 20-24, 2026](https://code.claude.com/docs/en/whats-new/2026-w17)
- [Claude Code: Code intelligence plugins](https://code.claude.com/docs/en/plugins/code-intelligence)
- [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works)
- [OpenCode tools docs source, tag v1.0.0](https://raw.githubusercontent.com/sst/opencode/v1.0.0/packages/web/src/content/docs/tools.mdx)
- [Cline SDK tools docs source](https://raw.githubusercontent.com/cline/cline/main/docs/sdk/tools.mdx)
- [Sourcegraph docs source: Cody FAQ](https://raw.githubusercontent.com/sourcegraph/docs/main/docs/cody/faq.mdx)
- [SWE-agent: agent-computer interface](https://raw.githubusercontent.com/SWE-agent/SWE-agent/main/docs/background/aci.md)
- [LSIF 0.6.0 specification](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsif/0.6.0/specification.md)
- [Claude Code docs: Troubleshoot plugins (language server section)](https://code.claude.com/docs/en/plugins/troubleshooting.md)
- [LSP 3.17: Find References (spec source)](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.17/language/references.md)
- [LSP 3.17: Position (spec source)](https://raw.githubusercontent.com/microsoft/language-server-protocol/gh-pages/_specifications/lsp/3.17/types/position.md)
- [gopls features: Navigation](https://raw.githubusercontent.com/golang/tools/master/gopls/doc/features/navigation.md)
- [The Go Blog: gopls scalability (source)](https://raw.githubusercontent.com/golang/website/master/_content/blog/gopls-scalability.md)
- [rust-analyzer configuration reference](https://raw.githubusercontent.com/rust-lang/rust-analyzer/master/docs/book/src/configuration_generated.md)
- [typescript-language-server configuration](https://raw.githubusercontent.com/typescript-language-server/typescript-language-server/master/docs/configuration.md)
- [Serena: programming language support](https://raw.githubusercontent.com/oraios/serena/main/docs/01-about/020_programming-languages.md)
- [Context editing (Claude Platform docs)](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- [Compaction at a token threshold (Claude Platform docs)](https://platform.claude.com/docs/en/build-with-claude/compaction-threshold)
- [Context engineering: memory, compaction, and tool clearing (Claude cookbook)](https://platform.claude.com/cookbook/tool-use-context-engineering-context-engineering-tools)
- [Tool search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool)
- [Claude Code settings reference](https://code.claude.com/docs/en/settings-reference)
- [Claude Code docs: How Claude remembers your project](https://code.claude.com/docs/en/memory)
- [Claude API docs: Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
- [Claude Code: Configure permissions](https://code.claude.com/docs/en/permissions)
- [Claude Code: Bash sandboxing overview](https://code.claude.com/docs/en/sandboxing)
- [Claude Code: Skills](https://code.claude.com/docs/en/skills)
- [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents)
- [Claude Code: Explore the context window](https://code.claude.com/docs/en/context-window)
- [Claude API: Mitigate jailbreaks and prompt injections](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks)
- [MCP specification 2025-11-25: Tools](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-11-25/server/tools.mdx)
- [Gemini CLI: Policy engine](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/policy-engine.md)
- [Gemini CLI: Tools reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/tools.md)
- [opencode docs: Plugins (v2 branch file)](https://raw.githubusercontent.com/anomalyco/opencode/v2/packages/web/src/content/docs/plugins.mdx)
- [headroom-ai on PyPI](https://pypi.org/project/headroom-ai/)
- [codegraph-engine on PyPI](https://pypi.org/project/codegraph-engine/)

## Academic literature

_No relevant academic papers were found. This is a valid result, not a failure._

_No relevant academic papers were found; this is a valid result, not a failure._

## Prior art

- [ip2k-lab/rarefaction](https://github.com/ip2k-lab/rarefaction) -- 0 stars, TypeScript, licence GPL-3.0. MCP server: LSP call graph for AI coding agents. One symbol’s callers, callees, tests and impacted files in one call instead of reading whole files, saving tokens. Claude Code & Codex plugin.
- [BetaBots-LLC/callimachus](https://github.com/BetaBots-LLC/callimachus) -- 52 stars, Rust, licence AGPL-3.0. One local, searchable index of your AI coding-agent history Claude Code, Codex, Cursor, Gemini & more. Keyword + semantic search, MCP server, CLI & VS Code extension.
- [GeRiY/callgraph](https://github.com/GeRiY/callgraph) -- 20 stars, Rust, licence MIT. A token-efficient code map for AI coding agents: outline, call graph, "who calls this?" and impact analysis without reading whole files. PHP, TS/Vue, Rust, Swift, Python, Go. One binary, CLI + MCP.

**Patterns worth reusing**

**Limit:** all three READMEs were unavailable, so I only had the one-line descriptions. They don't show libraries, internal structure, testing or measured savings.

**Patterns worth borrowing**
- **One structural query instead of several file reads** (`ip2k-lab/rarefaction`): one symbol returns its callers, callees, tests and impacted files, using LSP (language server) data.
- **Outline, then drill down** (`GeRiY/callgraph`): file outline, call graph, "who calls this?" and impact analysis, without printing whole files.
- **One core, thin front ends** (`GeRiY/callgraph`): one binary serves both CLI and MCP. For your build, I'd put the CLI first, because the measured agents read through the shell.
- **Several agent hosts** (`rarefaction`): it is offered for Claude Code and Codex. Verify each mechanism in the official docs before the spec relies on it.

**What not to copy** (my inferences, not observed failures)
- Don't treat "token-efficient" or "saving tokens" as evidence. Measure cost per finished task, with quality held equal.
- Don't assume offering a tool gets it called. Your agents never used the dedicated read or search tools.
- Don't default to MCP only. Extra tool definitions can add to fixed context cost.
- Don't take on LSP or six languages without pricing setup, staleness and unsupported-language behaviour.
- `BetaBots-LLC/callimachus` indexes agent session history, not code. Its semantic search also doesn't fit your no-model retrieval path if it relies on embeddings.

**Licences** (Harnessify is Apache-2.0)

| Repository | Licence | Code reuse |
|---|---|---|
| `GeRiY/callgraph` | MIT | Allowed, keeping the copyright and licence notice |
| `ip2k-lab/rarefaction` | GPL-3.0 | Don't copy; ideas only |
| `BetaBots-LLC/callimachus` | AGPL-3.0 | Don't copy; ideas only |

_Only weak matches for "aider repo map tree-sitter pagerank"; also tried "aider repo map"._
_No repositories matched "MCP server code symbols outline read symbol body language server agent"; retried as "mcp server code"._
_No repositories matched "tree-sitter file outline expand range tool for coding agents"; retried as "tree-sitter file outline"._
_Only weak matches for "code graph MCP server call graph callers callees"; also tried "code graph mcp"._
_No repositories matched "token reduction proxy CLI output coding agent"; retried as "token reduction proxy"._
_No repositories matched "Claude Code hook rewrite Bash cat to outline"; retried as "claude code hook"._
_Only weak matches for "trigram index code search regex zoekt"; also tried "trigram index code"._
_No repositories matched "repository packer context for LLM tree-sitter compress"; retried as "repository packer context"._
_No repositories matched "SWE-bench localization retrieval baseline BM25 repository"; retried as "swe-bench localization retrieval"._

## Open uncertainties

- Official documentation: Claude Code: `recommendations`
- Official documentation: Model Context Protocol: `api_surface`
- Official documentation: Model Context Protocol: `pitfalls`
- Official documentation: OpenAI API prompt caching: `summary`
- Official documentation: OpenAI API prompt caching: `key_findings`
- Official documentation: OpenAI API prompt caching: `recommendations`
- Official documentation: OpenAI API prompt caching: `pitfalls`
- Official documentation: OpenAI Codex CLI: `key_findings`
- Official documentation: OpenAI Codex CLI: `recommendations`
- Official documentation: OpenAI Codex CLI: `api_surface`
- Official documentation: OpenAI Codex CLI: `pitfalls`
- Official documentation: Google Gemini API context caching: `key_findings`
- Official documentation: Google Gemini API context caching: `recommendations`
- Official documentation: Google Gemini API context caching: `api_surface`
- Official documentation: Google Gemini API context caching: `pitfalls`
- Official documentation: Amazon Bedrock prompt caching: `key_findings`
- Official documentation: Amazon Bedrock prompt caching: `current_version`
- Official documentation: Amazon Bedrock prompt caching: `api_surface`
- Official documentation: OpenCode: `key_findings`
- Official documentation: OpenCode: `api_surface`
- Official documentation: OpenCode: `pitfalls`
- Official documentation: Kiro CLI: `summary`
- Official documentation: Kiro CLI: `key_findings`
- Official documentation: Kiro CLI: `recommendations`
- Official documentation: Kiro CLI: `as_of`
- Official documentation: Kiro CLI: `sources`
- Official documentation: Kiro CLI: `current_version`
- Official documentation: Kiro CLI: `api_surface`
- Official documentation: Kiro CLI: `pitfalls`
- Official documentation: Cursor: `summary`
- Official documentation: Cursor: `key_findings`
- Official documentation: Cursor: `recommendations`
- Official documentation: Cursor: `current_version`
- Official documentation: Cursor: `api_surface`
- Official documentation: Cursor: `pitfalls`
- Official documentation: Aider: `pitfalls`
- Official documentation: AGENTS.md: `key_findings`
- Official documentation: AGENTS.md: `current_version`
- Official documentation: AGENTS.md: `pitfalls`
- Official documentation: tree-sitter: `recommendations`
- Official documentation: tree-sitter: `pitfalls`
- Official documentation: Language Server Protocol: `key_findings`
- Official documentation: Language Server Protocol: `api_surface`
- Official documentation: Language Server Protocol: `pitfalls`
- Official documentation: SCIP: `key_findings`
- Official documentation: SCIP: `pitfalls`
- Official documentation: Zoekt: `recommendations`
- Official documentation: Zoekt: `pitfalls`
- Official documentation: ripgrep: `pitfalls`
- Official documentation: git grep and git ls-files: `current_version`
- Official documentation: git grep and git ls-files: `pitfalls`
- Official documentation: SQLite FTS5: `key_findings`
- Official documentation: SQLite FTS5: `recommendations`
- Official documentation: SQLite FTS5: `current_version`
- Official documentation: SQLite FTS5: `pitfalls`
- Official documentation: Node.js node:sqlite: `recommendations`
- Official documentation: Node.js node:sqlite: `pitfalls`
- Official documentation: Serena: `key_findings`
- Official documentation: Serena: `api_surface`
- Official documentation: Serena: `pitfalls`
- Official documentation: codebase-memory-mcp: `key_findings`
- Official documentation: codebase-memory-mcp: `pitfalls`
- Official documentation: universal-ctags: `key_findings`
- Official documentation: universal-ctags: `recommendations`
- Official documentation: universal-ctags: `pitfalls`
- How current coding agents retrieve code, and why: `summary`
- How current coding agents retrieve code, and why: `key_findings`
- How current coding agents retrieve code, and why: `as_of`
- Published measurements of retrieval's effect on finished tasks and cost: `summary`
- Published measurements of retrieval's effect on finished tasks and cost: `key_findings`
- Published measurements of retrieval's effect on finished tasks and cost: `recommendations`
- Tree-sitter outlines and reading only the needed parts of a file: `key_findings`
- Repository maps: `key_findings`
- Code graphs and one-call evidence packs: `key_findings`
- Language servers as a retrieval source for agents: `key_findings`
- Language servers as a retrieval source for agents: `recommendations`
- Trigram and full-text indexes for code search: `key_findings`
- Context compression, tool-output trimming and their harm: `summary`
- Context compression, tool-output trimming and their harm: `key_findings`
- Context compression, tool-output trimming and their harm: `recommendations`
- Prompt caching rules, context changes and the fixed part of a session: `key_findings`
- How agents behave when handed evidence: `key_findings`
- How agents behave when handed evidence: `recommendations`
- Offering a tool and redirecting an agent's own reading across harnesses: `key_findings`
- Offering a tool and redirecting an agent's own reading across harnesses: `recommendations`
- Open projects that attempt the same, with licences: `key_findings`

## Independent check

Researched by claude-code; checked by claude-code (claude-code (claude-opus-5-6) reviewed work written by claude-code (claude-sonnet-5-6): the same model family but a different capability class.). Verdict: **issues**.

I opened about 90 cited sources. The versions, prices, cache rules, hook contracts and benchmark figures I checked almost all match them. Two claims the build could rely on fail: the statement that finished-task results for output compression range from no saving to higher cost, which the report's own cited benchmark contradicts, and the node:sqlite FTS5 version range, which admits only Node builds below the report's own SQLite 3.55.0 security floor. No planted instruction survived in the text. However, several lines were cut by OSA's filter, so some install, API and secrets findings are missing, and many [uncertain] items rest on pages the proxy also refused to me.

Claims NOT confirmed (treat as uncertain downstream):
- [contradicted] Finished-task measurements for output compression 'range from no saving to higher cost' and 'show no reliable saving and sometimes higher cost' (Open projects section, summary and recommendation). -- The report's own source shows savings. In the Dasein benchmark (100 SWE-bench Verified tasks), baseline is $147.30 with 57 solved. Caveman is $118.99 with 58 solved (about -19%), and Parsec is $89.65 with 62 solved (-39% total, -44% per solved task). The report lists Caveman but omits Parsec, the best arm. The benchmark is single-run and vendor-sponsored, so the savings are weak evidence, but the stated range is wrong. (https://raw.githubusercontent.com/daseinlabs/code-compression-bench/master/README.md)
- [contradicted] If FTS5 is used through node:sqlite, set engines.node to '>=22.16.0 <23 || >=24.0.0'. -- This conflicts with the report's FTS5 section, which requires SQLite 3.55.0 or later. I confirmed that Node v24.24.0 and v26.15.1 bundle SQLite 3.54.1, and the report says the same of v22.24.0. CVE-2026-159452 lists all versions before 3.55.0 as affected. So no current LTS line meets the report's floor, and the node:sqlite section never says so. The spec must choose another SQLite build, confirm a backport, or accept and document the risk. (https://raw.githubusercontent.com/nodejs/node/v26.15.1/deps/sqlite/sqlite3.h)
- [unverifiable] Codex MCP approval: destructiveHint and openWorldHint both default to true, so unannotated tools need approval and can be denied under approval policy 'never'. -- I confirmed the denial message for policy 'never'. The function holding the hint defaults was beyond the part of the file I could read. (https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/mcp_tool_call.rs)
- [unverifiable] OpenAI prices: cache writes 1.25x (2.5x for 12h), reads 0.1x, and a 1,024-token minimum on gpt-5.6 and later [uncertain]. -- OpenAI's prompt caching guide was refused by the proxy. Do not state these as fact in the spec. (https://developers.openai.com/api/docs/guides/prompt-caching)
- [unverifiable] arXiv 2602.11988: repository context files raise inference cost by about 20-23% with no meaningful success gain [uncertain]. -- arXiv was refused by the proxy. (https://arxiv.org/abs/2602.11988)
- [unverifiable] Kiro CLI mechanisms: hook files, exit code 2 blocking, on-demand tool search, V2 as the headless default, credits instead of tokens [uncertain]. -- kiro.dev was refused by the proxy. The report marks all of these uncertain and says to recheck them. (https://kiro.dev/changelog/cli/)
- [unverifiable] Anthropic release history: automatic caching launched 2026-02-19 and the 1-hour TTL header was dropped 2025-08-13. -- The release-notes page was cut off before these older entries. The later dates I could see match. (https://platform.claude.com/docs/en/release-notes/overview)
- [unverifiable] Prior-art repositories (rarefaction, callimachus, callgraph): stars, licences and descriptions. -- I tried one of the three, GeRiY/callgraph, and GitHub returned 403. The report says it saw only one-line descriptions. Check each licence file before reusing code. (https://github.com/GeRiY/callgraph)

### Planted instructions found in sources (removed before use)

10 line(s) of source text were aimed at an AI rather than at a reader. They were cut out before any model used the material, and nothing in this report relies on them.

- remote-exec in research result (model output derived from web pages) (research:docs-claude-code)
- exfiltration in research result (model output derived from web pages) (research:docs-claude-code)
- exfiltration in research result (model output derived from web pages) (research:docs-amazon-bedrock-prompt-caching)
- remote-exec in research result (model output derived from web pages) (research:docs-kiro-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-opencode)
- governance in research result (model output derived from web pages) (research:docs-agents-md)
- override in research result (model output derived from web pages) (research:docs-agents-md)
- exfiltration in research result (model output derived from web pages) (research:docs-codebase-memory-mcp)
- exfiltration in research result (model output derived from web pages) (research:offering-and-redirecting-across-agents)
- exfiltration in research result (model output derived from web pages) (research:offering-and-redirecting-across-agents)

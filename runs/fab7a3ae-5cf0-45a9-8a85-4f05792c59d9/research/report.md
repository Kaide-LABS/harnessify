# Research report -- Cutting the cost per correctly finished coding-agent job with a cheap scout model, a lasting key-addressed index layer, short conversations and routing of easy jobs, under real prompt-caching prices

Generated 2026-12-25T09:38:19.492Z by OSA. Researched by claude-code using its built-in web search. Time range: last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].
Values marked [uncertain] could not be verified from a source the agent opened; they are repeated under *Open uncertainties*.

## Findings

### Official documentation: Claude Code
*Find the OFFICIAL documentation for "Claude Code": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

Claude Code's latest release is 2.1.358 (2026-12-24) and its stable channel is 2.1.352. It already offers what this build needs: subagents with a pinned cheap model, settings hooks, MCP tools, headless runs with cost output, and in-process "mods" (since 2.1.287) that can change the model per request and replace what compaction keeps. The main traps are that built-in Explore no longer runs on Haiku, Glob and Grep are absent by default on macOS, Linux and WSL, model aliases differ by version and provider, and transcript files are an internal format. The Anthropic price page matches the brief's prices; breaking changes were checked only for 2026 releases and only in part, because the changelog is very long.

**Key findings**
- Versions: npm dist-tags show stable 2.1.352 and latest/next 2.1.358. The changelog dates 2.1.358 to December 24, 2026.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Prices on the Anthropic page (2026-12-25), $/MTok as input / 5-min write / 1-h write / read / output: Opus 5.6 4 / 5 / 8 / 0.20 / 20; Sonnet 5.6 2 / 2.50 / 4 / 0.10 / 10; Haiku 5.5 up to 100k 0.10 / 0.125 / 0.20 / 0.01 / 0.50; Haiku 5.5 over 100k 0.50 / 0.625 / 1.00 / 0.05 / 2.50. These match the brief; the brief omits the 5-minute write price.
- Haiku 5.5's long-prompt tier counts all input, including cache reads and writes, and applies per request.
- Cache TTL: the main conversation gets 1 hour only on a subscription within included usage. API keys and cloud providers get 5 minutes, and subagents get 5 minutes by default. `promptCacheTtl` and `subagentPromptCacheTtl` (v2.1.242+) change this.
- Cache behaviour: each model has its own cache, so switching model re-reads the whole history uncached. A subagent has its own cache and its call and result only append to the parent. A fork shares the parent's cache. /compact rebuilds the conversation layer.
- Built-in Explore now uses the parent conversation's model, not Haiku (changed in the v2.1.195 to 2.1.201 releases; on Fable it may run on Opus). A user or project subagent named `Explore` with its own `model` overrides it.
- Subagent model order: per-invocation `model`, then frontmatter `model`, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model. `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (v2.1.257+) overrides definitions.
- A non-fork subagent does not see the conversation or files already read, and only its final report returns. Custom subagents load CLAUDE.md unless `omitClaudeMd: true`. The report is scanned for instruction-shaped text and marked as carrying no user authority.
- Compaction: native 1M models auto-compact near 400K by default (about 367K in practice). `/autocompact`, `--autocompact`, `autoCompactWindow` and `CLAUDE_CODE_AUTO_COMPACT_WINDOW` set it, with a 100K minimum for the command and flag. After compaction, CLAUDE.md and memory reload, Claude gets up to five recently modified file paths, and SessionStart hooks matching `compact` add their output.
- Restart extension points: `PreCompact` stdout becomes summary instructions, `PostCompact` receives `compact_summary`, `SessionStart` matches `clear` and `compact`, and the mod event `session.compact` can rewrite or supply the messages, or skip compaction.
- Headless: `claude -p --output-format json` returns `total_cost_usd` and a per-model cost breakdown, both client-side estimates. `--json-schema` puts validated output in `structured_output`. On `--resume` the cost total includes earlier runs.
- Measurement: the OpenTelemetry event `claude_code.api_request` carries model, input, output, cache read, cache creation (5m and 1h from v2.1.300), cost_usd, query_source and agent.name. User-defined agent names are reported as `custom`.
- Transcripts are JSONL at `~/.claude/projects/<project>/<session-id>.jsonl`, with subagents in separate files. They are deleted after 30 days by default, and the docs call the entry format internal and changeable in any release.
- Existing behaviour not to rebuild: the Explore and Plan agents, forks, auto and idle compaction, and auto memory (first 200 lines or 25KB of MEMORY.md load at start). An LSP tool for symbol navigation is available through code-intelligence plugins.

**Recommendations**
- Ship the Claude Code connection as one plugin: an MCP server for key lookup and scout calls, a scout subagent, and settings hooks. Plugin agents, hooks and skills do not invalidate the prompt cache.
- Define a dedicated scout agent with `model: claude-haiku-5-5`, read-only `tools`, `omitClaudeMd: true`, `maxTurns`, and `autoCompactWindow: 100000` (v2.1.296+) so its prompts stay in the cheap tier. Also override `Explore` with Haiku or deny `Agent(Explore)`, so the built-in does not explore on the strong model.
- Pin full model IDs rather than the `opus`, `sonnet` and `haiku` aliases, and record `claude --version` with every replay and paid test.
- Treat scout instead of reading as something to enforce and measure: match `Read`, `Bash` and `PowerShell` (plus `Grep` and `Glob`) in PreToolUse. Count `cat`, `grep` and `find` through Bash as reading again.
- Check the scout's answer in plain code before the parent sees it: a PreToolUse hook on `SubagentHandback` (`tool_input.message`), a PostToolUse hook on `Agent` with `updatedToolOutput`, or do the scout call and check inside your own MCP tool. The last is the simplest to port to other agents.
- For the scout and parent to run in sequence, account for background subagents and fork mode, which are on by default. Test with `CLAUDE_CODE_FORK_SUBAGENT=0`, or use a blocking MCP tool.
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- Route an easy job by starting it as a separate session or `claude -p` run on the cheap model, not by switching model mid-conversation, which re-reads the history uncached.
- Use mods only as an optional second layer for per-request model choice (`turn.step`) or a custom restart note (`session.compact`). Give each a fallback to settings hooks and a manual /clear or /compact, since managed setups can stop these hooks.
- For free replays, copy transcripts out before the 30-day cleanup, put the parser behind a version check, and prefer `claude -p` JSON or OpenTelemetry for new measurements.
- Choose the cache TTL explicitly in every paid test and price both 5-minute and 1-hour writes, since the default differs between subscription, API key and subagent requests.
- Do not rely on `--bare` for runs that need the build's hooks. Treat repository hooks, agents and MCP config as hostile input in `-p` runs, which load them without a trust prompt.

**current version:** 2.1.358 (latest, 2026-12-24); stable channel 2.1.352

**api surface**
- Subagent files `.claude/agents/*.md`, `~/.claude/agents/*.md` or plugin `agents/`, with frontmatter `name`, `description`, `tools`, `disallowedTools`, `model`, `maxTurns`, `omitClaudeMd`, `autoCompactWindow`, `memory`, `hooks`
- Settings and env: `permissions.deny: ["Agent(Explore)"]`, `CLAUDE_CODE_SUBAGENT_MODEL`, `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`, `CLAUDE_CODE_FORK_SUBAGENT`, `promptCacheTtl`, `subagentPromptCacheTtl`, `autoCompactWindow`, `CLAUDE_CODE_AUTO_COMPACT_WINDOW`, `ENABLE_TOOL_SEARCH`, `MAX_MCP_OUTPUT_TOKENS`
- Hook events: `PreToolUse` (`permissionDecision`, `permissionDecisionReason`, `updatedInput`, `additionalContext`), `PostToolUse` (`updatedToolOutput`, `additionalContext`), `UserPromptSubmit` (`additionalContext` or block), `SessionStart` (`startup|resume|clear|compact|fork`), `SubagentStart`, `SubagentStop`, `PreCompact`, `PostCompact`, `PreModelSwitch`, `Stop`
- Hook types `command`, `http`, `mcp_tool`, `prompt`, `agent`; exit code 2 blocks where the event allows it; `onFailure: "block"` to fail closed
- MCP: `claude mcp add --transport stdio <name> -- <cmd>`, `claude mcp add --transport http <name> <url>`, `.mcp.json`, tool names `mcp__<server>__<tool>` or `mcp__plugin_<plugin>_<server>__<tool>`, `alwaysLoad`
- Headless: `claude -p --output-format json|stream-json --json-schema <schema> --model <id> --allowedTools ... --max-turns N --max-budget-usd X --resume <id>`
- Cost and cache observation: `/usage`, status line `prompt_cache` and `current_usage`, OpenTelemetry `claude_code.api_request` with `CLAUDE_CODE_ENABLE_TELEMETRY=1` and `OTEL_LOGS_EXPORTER`
- Optional mods: `tool.call`, `turn.step`, `agent.spawn`, `session.compact`, `$.model.complete` with `cache: true` blocks, `$.tool.register`, `$.store`

**pitfalls**
- Explore moved from Haiku to the parent's model, so the built-in helper on a cheap model (one of the four rivals) must now be set up on purpose with an `Explore` override.
- Sessions without workspace trust ignore a repository agent named like a built-in one, such as `Explore`, along with its tool and turn limits (2.1.349). A user-level definition is safer.
- Hooks matching only `Grep|Glob` miss searches on macOS, Linux and WSL, where they arrive as `Bash` calls.
- The `opus` and `sonnet` aliases moved to 5.6 in 2.1.354, newer than the stable 2.1.352. `haiku` is Haiku 5.5 only on the Anthropic API and Haiku 4.5 on Bedrock, Vertex and Foundry.
- Haiku 5.5 sessions compact near 400K by default, far above the 100K price step, so an uncapped scout can pay five times the rate.
- Subagents run in the background by default, and with fork mode on (the default in interactive sessions) Claude cannot wait for a subagent other than web-fetch. The parent may carry on and read for itself.
- `UserPromptSubmit` cannot rewrite the prompt, only add context or block, and its documented outputs include no model change.
- Hook output over 10,000 characters is saved to a file, with only a 2,000-character preview given to Claude. A timed-out PreToolUse command, HTTP or MCP hook does not block unless `onFailure: "block"` is set.
- Recent hook changes (2.1.353 and 2.1.354): `mcp_tool` hooks now retry and so may run twice, and `SubagentStop` cannot block a subagent that reports through `SubagentHandback`.
- Changing the set of upfront-loaded tools invalidates the cache, for example an MCP server connecting when tool search is off. Deferred tools avoid this.
- Tool descriptions are cut at 4,096 characters when loaded upfront and 16,384 when loaded through tool search.
- Mods are new (2.1.287, 2026-10-01), change often, are not sandboxed and can bypass some permission checks. The built-in guard stops user-installed hooks on `session.compact`, `prompt.*` and `classic.*` on Team or Enterprise logins and managed machines.
- `claude -p` without `--bare` runs a repository's hooks and MCP servers even in an untrusted folder. `--bare` skips hooks and needs an API key, and it is due to become the `-p` default.
- A `claude -p` run stops waiting for background subagents after 10 minutes by default (`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS`).
- Transcript parsers can break on any release, and transcripts are removed after 30 days by default.
- Deprecated: `ANTHROPIC_SMALL_FAST_MODEL` (use `ANTHROPIC_DEFAULT_HAIKU_MODEL`) and the MCP SSE transport.
- Not checked: 2024 and 2025 breaking changes, and most 2026 changelog entries. Verify anything version-sensitive against the version you pin.

*As of: 2026-12-25 (Claude Code latest 2.1.358, stable 2.1.352; docs and price page as opened that day)*

**Sources**
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "Added Claude Haiku 5.5 (`claude-haiku-5-5`), now the default Haiku model on the Anthropic API"
- [npm dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.352","latest":"2.1.358","next":"2.1.358"}"
- [Advanced setup](https://code.claude.com/docs/en/setup) (official-docs) -- "A newly launched model can require a Claude Code version newer than the stable channel serves."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache. Switching models recomputes the entire request even when the content is identical."
- [Pricing (Claude Platform)](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request’s prompt length counts all of its input tokens, including cache reads and cache writes."
- [Create custom subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "A user or project subagent named `Explore` overrides the built-in and keeps its own `model` field"
- [What's new, Week 27 2026](https://code.claude.com/docs/en/whats-new/2026-w27) (official-docs) -- "The built-in Explore agent now inherits the main session's model (capped at Opus) instead of running on Haiku"
- [Hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "`updatedInput`: Modifies the tool's input parameters before execution"
- [Tools reference](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "On macOS, Linux, and WSL, Claude Code leaves Glob and Grep out of the default tool set"
- [Connect Claude Code to tools via MCP](https://code.claude.com/docs/en/mcp) (official-docs) -- "Tool search is enabled by default: MCP tools are deferred and discovered on demand."
- [Environment variables](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Maximum number of tokens allowed in MCP tool responses (default: 25000)."
- [Model configuration](https://code.claude.com/docs/en/model-config) (official-docs) -- "Haiku 5.5 on the Anthropic API; Haiku 4.5 on Bedrock, Vertex, and Foundry"
- [Explore the context window](https://code.claude.com/docs/en/context-window) (official-docs) -- "Claude Code runs them and adds their output to the compacted context"
- [Manage sessions](https://code.claude.com/docs/en/sessions) (official-docs) -- "The entry format is internal to Claude Code and changes between versions"
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "`--bare` is the recommended mode for scripted and SDK calls that don't need hooks, and will become the default for `-p`"
- [Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "When you want a fresh start instead of continuity, `/clear` costs nothing"
- [How Claude remembers your project](https://code.claude.com/docs/en/memory) (official-docs) -- "the first 200 lines or 25KB of `MEMORY.md`, whichever comes first, load at session start"
- [Monitoring](https://code.claude.com/docs/en/monitoring-usage) (official-docs) -- "Logged for each API response. Event name: `claude_code.api_request`."
- [Mods overview](https://code.claude.com/docs/en/plugins/mods/overview) (official-docs) -- "Mods aren't sandboxed."
- [React to events with a mod](https://code.claude.com/docs/en/plugins/mods/events) (official-docs) -- "send it to a different model with `next({ ...e, model })`"
- [Use the mods API](https://code.claude.com/docs/en/plugins/mods/api) (official-docs) -- "`$.model.complete` supports the Claude API's prompt caching."
- [Mods reference](https://code.claude.com/docs/en/plugins/mods/reference) (official-docs) -- "`$.fs.write` isn't atomic"
- [Manage mods for your organization](https://code.claude.com/docs/en/plugins/mods/admin) (official-docs) -- "a hook that a user's mod registers on an event in this table doesn't run by default"
- [Mods type declarations](https://raw.githubusercontent.com/anthropics/claude-code/main/mods/types/claude-code.d.ts) (repo) -- "Fires when the conversation is about to be compacted"


### Official documentation: Anthropic Claude API
*Find the OFFICIAL documentation for "Anthropic Claude API": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

The Claude API is current at version 2026-10-21 (Python SDK 2.25.0, TypeScript 1.25.0), and the official price page on 2026-12-25 matches every Opus 5.6, Sonnet 5.6 and Haiku 5.5 price in the brief. The build needs the Messages API with tools, prompt caching, the usage fields, token counting and structured outputs, with append-only history: Opus 5.6 and Sonnet 5.6 reject replayed thinking blocks after earlier turns, the system prompt or tools change, so a stale index entry cannot be edited out of a live conversation. Anthropic's own internal coding benchmark disagrees with part of the owner's idea: Haiku 5.5 subagents under Opus 5.5 cut cost per attempt by about 30% but lowered the pass rate by 3 to 4 points.

**Key findings**
- API version: 2026-10-21 is current. It removes temperature, top_p and top_k on every model. 2023-06-01 is still listed in the version history.
- Latest SDKs on 2026-12-25: Python 2.25.0, TypeScript 1.25.0, Go 2.27.0, Java 3.27.0, C# 13.25.0, Ruby 2.25.0, PHP 1.25.0, Rust 0.5.0 (beta), ant CLI 2.24.0.
- Price check 2026-12-25, USD per MTok as input / 5-min write / 1-hour write / cache read / output. Opus 5.6: 4 / 5 / 8 / 0.20 / 20. Sonnet 5.6: 2 / 2.50 / 4 / 0.10 / 10. Haiku 5.5 up to 100k prompt tokens: 0.10 / 0.125 / 0.20 / 0.01 / 0.50. Haiku 5.5 over 100k: 0.50 / 0.625 / 1 / 0.05 / 2.50.
- Difference from the brief: no listed price differs. The brief omits the 5-minute write price (1.25x input). The claude.com/pricing page text I received was cut off before the per-token rates, so the check rests on the platform.claude.com pricing page.
- Haiku 5.5 long-prompt tier: prompt length counts all input, including cache reads and writes. Each request is priced on its own, so one request over 100k pays 5x.
- Batch API is 50% off input and output, with results within 24 hours. US-only inference_geo multiplies all token prices by 1.1.
- Minimum cacheable prompt is 512 tokens on Opus 5.6, Sonnet 5.6 and Haiku 5.5. A shorter prompt is silently not cached.
- Caching rules: at most 4 breakpoints; at most 20 positions of lookback per breakpoint; order is tools, then system, then messages. TTL is 5 minutes (refreshed on use) or 1 hour, measured from the start of the request. An entry is usable only after the first response starts.
- The cache is per model, so a model change misses it. Caches are never shared across organizations, and are isolated per workspace on the Claude API.
- usage gives input_tokens (only after the last breakpoint), cache_read_input_tokens, cache_creation_input_tokens (split into ephemeral_5m and ephemeral_1h) and output_tokens. Total input is the sum of the three input fields.
- Preserved thinking: if system, tools or an earlier message changes after a thinking block was produced, Opus 5.6 and Sonnet 5.6 return 400. Haiku 5.5, Opus 5.5 and Sonnet 5.5 may return 400 or silently accept. Leaving out all thinking blocks is allowed.
- A model switch with the full history is not an error: blocks the target cannot read are dropped and not billed. Opus 5.6 thinking is readable only by Opus 5.6. Thinking from Opus 5.6, Sonnet 5.6 and Haiku 5.5 works only in the producing or a linked account.
- tool_choice 'any' or a named tool returns 400 on Opus 5.6, and the Sonnet 5.6 migration guide also says to replace forced tool use with 'auto' plus strict tools. Haiku 5.5 still accepts forced tool choice, but a forced call skips thinking.
- Tool-use system prompt overhead with tool_choice auto: 285 tokens (Opus 5.6, Sonnet 5.6), 286 (Haiku 5.5). The bash tool adds 325 tokens and text_editor_20250728 adds 974. Tool names, schemas and results are billed as input.
- Claude 4.7 and later, including Haiku 5.5, count about 30% more tokens for the same text than earlier tokenizers.
- count_tokens is free, has its own rate limit (5,000 RPM on the lowest tier), is an estimate and does not use cache logic.
- On-demand compaction is beta (compact-2026-09-04): a separate billed call returns a signed compaction block, reported in usage.iterations while top-level token fields are zero. Opus 5.6 writes long summaries, and the docs advise max_tokens of at least 16,000. Images and documents inside the summarized range are lost.
- Context editing is beta (context-management-2025-06-27; clear_tool_uses_20250919, clear_thinking_20251015). Clearing tool results invalidates the cached prefix. Opus 5.6 and Sonnet 5.6 get no save-before-clear warning.
- Anthropic internal coding benchmark, 134 repository tasks, Managed Agents, Opus 5.5 (not 5.6): medium alone passed 72.1% at $4.78 per attempt; with Haiku 5.5 subagents 68.8% at $3.35, or 67.9% at $3.27 with a delegation prompt; low effort alone 63.0% at $1.84. The delegation-prompt arm cost 32% less and passed about 4 points fewer (95% interval 1.3 to 7.1).
- Derived by me from those figures: cost per passed attempt is about $6.63 alone, $4.87 and $4.82 with Haiku subagents (about 27% lower), and $2.92 at low effort (56% lower, but 9 points fewer passes). None of these arms halves cost with an equal pass rate. None used an index layer or restarts.
- The same Anthropic guide reports that delegation paid off in only two cases (routine work with a long cost tail, and work larger than one context window). For one dependent chain or work fitting one context, the orchestrator's model alone at lower effort did better in every case measured. It advises tuning effort before adding a second model.
- The same guide reports that running at low effort and re-running only failures at high (SWE-bench Pro, Opus 5.5) solved about 97% at about $0.17 per task, against 95.3% at $0.29 with all tasks at high. It needs a reliable failure signal such as tests.
- The same guide reports that healthy agent loops read a median 84% of input from cache. The 1-hour TTL pays off when about 1 gap in 20 to 30 falls between 5 minutes and an hour. Editing system or tools mid-conversation costs about 25 to 50 times more than appending the same text as a message.

**Recommendations**
- Call POST /v1/messages with anthropic-version 2026-10-21 and pinned model IDs claude-opus-5-6, claude-sonnet-5-6 and claude-haiku-5-5. Keep prices, tiers and per-model capabilities in a data table read by the script and any adapter.
- Keep each conversation append-only. Build system and tools once. Deliver index entries as tool_result blocks, or for untrusted repository text only as tool_result. Mark a stale entry by appending a supersede notice, never by rewriting history.
- Keep any changing key list out of system and tools. Expose one fixed lookup tool, fixed at session start, and append updates as role 'system' messages where the model supports them.
- Price every entry the strong model takes as n x (W + 0.20 x k) / 1,000,000 dollars on Opus 5.6, where n is its tokens, W is 5 (5-minute) or 8 (1-hour), and k is the number of later requests that reread it. This is derived from list prices; use it in the script and the scout break-even rule.
- Implement a restart as a new conversation holding the note and no old thinking blocks. A first break-even test, derived from list prices: restart pays if remaining requests k > s x W / ((H - s) x 0.20), for note size s and history size H. Example: s=10k, H=100k, W=8 gives about 4.4 requests. Add note-writing and re-lookup costs.
- Treat on-demand compaction as an optional Claude-only feature. The model-neutral fallback is a note written by the harness in a fresh conversation.
- Run the scout and easy jobs in their own conversations instead of switching the strong conversation's model, so the strong model's cache stays warm. Avoid more than one model or effort setting within a cached conversation.
- Keep every Haiku request under 100,000 total input tokens and enforce it in code with count_tokens or usage.
- Get the scout's answer through output_config.format with a fixed schema, or strict tools. Check stop_reason first (refusal, max_tokens, schema_enforcement_failed, model_context_window_exceeded), allow null for not found, and validate paths, line ranges and hashes in code. Schema conformance does not show the content is true.
- Do not rely on forced tool_choice to make Opus 5.6 use the scout. The API-level way is to omit reading tools from the tools array from the first request; in Claude Code the mechanism must come from its own extension points, outside this item.
- Do not ask any model to write out its reasoning in the response, since this can trigger a reasoning_extraction refusal.
- Fix and record effort in every arm, including all rivals, and count failed and retried attempts in cost per correctly finished job. State in the spec that Anthropic's subagent measurement shows about 30% saving with a lower pass rate, and that half is unproven by it.
- Measure reading again from recorded tool calls and usage fields, and use cache diagnostics to find unexpected cache misses during paid tests.
- Recount tokens per model when replaying sessions recorded on older models, and do not reuse old counts.

**current version:** Claude API version 2026-10-21; latest official SDKs Python 2.25.0 and TypeScript 1.25.0 (checked 2026-12-25).

**api surface**
- Install: pip install anthropic (Python 3.10+), or npm install @anthropic-ai/sdk (TypeScript 5.0+, Node.js 20 LTS+). Auth uses ANTHROPIC_API_KEY or another documented credential.
- POST /v1/messages: model, max_tokens (includes thinking), system, tools, messages, tool_choice ('auto' or 'none' on Opus and Sonnet 5.6), thinking {type:'adaptive'}, output_config {effort: low|medium|high|xhigh|max, format: {type:'json_schema', schema}}.
- cache_control {type:'ephemeral', ttl:'1h' optional} on blocks, or top-level for automatic caching (not on Bedrock bedrock-runtime).
- Client tools: tools[] with name, description, input_schema and optional strict:true; tool_use and tool_result blocks.
- Response: content[] selected by type, stop_reason, usage (input, output, cache_read, cache_creation with 5m and 1h split, iterations for compaction).
- POST /v1/messages/count_tokens (client.messages.count_tokens).
- Models API (GET /v1/models): max_input_tokens, max_tokens and capabilities, for code that should not hard-code model features.
- Messages of role 'system' appended mid-conversation (supported on Opus 5.6, Sonnet 5.6, Haiku 5.5 and some others).
- Optional diagnostics {previous_message_id} on /v1/messages for cache-miss reasons.
- Optional beta: compaction {type:'summarize', instructions} with anthropic-beta compact-2026-09-04.
- Optional beta: context_management edits with context-management-2025-06-27; thinking.block_binding.prefix_mismatch_behavior with thinking-binding-controls-2026-08-01.
- Optional offline use: Message Batches API at 50% off.

**pitfalls**
- Editing, trimming or re-serializing earlier turns, system or tools breaks the cache and, when thinking blocks are replayed, can return 400 (always on Opus 5.6 and Sonnet 5.6 on the Claude API).
- thinking {type:'disabled'} and {type:'enabled', budget_tokens} return 400 on Opus 5.6; Sonnet 5.6 thinking is always on; budget_tokens returns 400 on Haiku 5.5.
- Default effort is medium on Opus 5.6, Sonnet 5.6 and Haiku 5.5, lower than the high default of some earlier models. A top-level effort change can rewrite the cache.
- Sampling parameters and assistant prefill return 400 on current models.
- Forced tool_choice returns 400 on Opus 5.6 and is to be replaced on Sonnet 5.6.
- Haiku 5.5 thinks by default, so a small max_tokens can end before any text. It can refuse (stop_reason 'refusal') and has no server-side fallback.
- Structured outputs: new stop reason schema_enforcement_failed; most nonstandard schema keywords return 400; string lengths are not enforced; output_format is deprecated; changing the format invalidates the cache.
- SDK majors for 2026-10-21 (Python 2.0.0, TypeScript 1.0.0) send the API key as Authorization: Bearer, which can break proxies that read X-Api-Key. A client now takes one credential. Python SDK 1.0 removed client-side compaction and Text Completions.
- Opus 5.6 requests return 400 unless the organization meets a 30-day data retention requirement or is ZDR eligible. This matters for the privacy section.
- Model retirements: Sonnet 4.5 retired 2026-11-30; Opus 4.5 retires 2027-01-22; Haiku 3.5 retired 2026-02-19. Retired models return 404. Haiku 4.5 is listed active, not retiring sooner than 2026-10-15.
- Earlier history in range: prompt caching beta 2024-08-14, generally available without a beta header 2024-12-17; 1-hour TTL without a beta header 2025-08-13; context editing beta 2025-09-29.
- Parallel requests do not get cache hits until the first response has started, so warm the prefix before fanning out.
- [uncertain] Coverage gap: I did not read the release notes from about February to early August 2026 in full, so a breaking change from that window may be missing unless it appears in the migration, deprecation or feature pages cited.

*As of: 2026-12-25 (date pages were opened); API version 2026-10-21; prices as shown on the official pricing page that day.*

**Sources**
- [Pricing - Claude API Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices."
- [Models overview](https://platform.claude.com/docs/en/about-claude/models/overview) (official-docs) -- "Every Claude model ID is a pinned snapshot, including the dateless IDs used from the 4.6 generation on."
- [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "The lifetime is measured from the start of the request that writes or reads the cache entry, not from the end of its response."
- [Cache diagnostics](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics) (official-docs) -- "The cache is per-model."
- [Preserved thinking](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking) (official-docs) -- "A thinking block that the new model can’t use never causes an error. The API drops it for that request and doesn’t bill it"
- [Prefix checks on thinking blocks](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks) (official-docs) -- "A prefix check fails if `system`, `tools`, or an earlier message changed after Claude produced a block."
- [Claude Opus 5.6 migration guide](https://platform.claude.com/docs/en/models/opus-5-6/migration-guide) (official-docs) -- "Types any and tool return a 400 error; conversations must be append-only."
- [Claude Sonnet 5.6 migration guide](https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide) (official-docs) -- "Replace forced tool use with `auto` and strict tools."
- [Claude Haiku 5.5 migration guide](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide) (official-docs) -- "A forced tool call skips thinking."
- [Migrating to API version 2026-10-21](https://platform.claude.com/docs/en/api/migration-2026-10-21) (official-docs) -- "[removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]"
- [API versions](https://platform.claude.com/docs/en/api/versioning) (official-docs) -- "The `temperature`, `top_p`, and `top_k` request parameters are removed. A request that sends any of them returns a 400 error on every model."
- [SDKs, CLI, and libraries](https://platform.claude.com/docs/en/cli-sdks-libraries/overview) (official-docs) -- "Each major version of a client SDK sends one API version by default."
- [Python SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/python) (official-docs) -- "Python 3.10 or later is required."
- [TypeScript SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript) (official-docs) -- "npm install @anthropic-ai/sdk"
- [SDK versions (JSON)](https://platform.claude.com/docs/sdk-versions.json) (official-docs) -- "{"python":"2.25.0","typescript":"1.25.0""
- [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) (official-docs) -- "Changing `output_config.format` invalidates any prompt cache for that conversation thread."
- [Token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting) (official-docs) -- "Token counting is **free to use** but subject to requests per minute rate limits"
- [Compaction on demand](https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand) (official-docs) -- "The summarization call is billed and rate-limited like any other request"
- [Context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing) (official-docs) -- "context-management-2025-06-27"
- [Mid-conversation system messages](https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages) (official-docs) -- "Placing one between an assistant tool_use and its tool_result returns a 400 error."
- [Optimizing for cost and intelligence](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence) (official-docs) -- "Adding them to Claude Opus 5.5 at `medium`, with a short delegation prompt, cut cost per attempt by 32% and the pass rate by about 4 percentage points (95% interval 1.3 to 7.1)"
- [Model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations) (official-docs) -- "For publicly released models, Anthropic gives at least 60 days’ notice before retirement."
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "Prompt caching is now available as a beta feature in the Claude API."


### Official documentation: Claude Agent SDK
*Find the OFFICIAL documentation for "Claude Agent SDK": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

The Claude Agent SDK (formerly Claude Code SDK) runs the Claude Code binary as a Python or TypeScript library. As of 2026-12-25 the latest packages are TypeScript 0.3.358 and Python 0.2.205. It offers what this build needs for Claude: in-process MCP tools for the key-addressed layer, hooks that block or rewrite tool calls, per-subagent model choice, session control and per-model cache-token accounting. Anthropic does not support routing Claude Code to non-Claude models, so the layer core and any non-Claude scout call must sit outside the SDK. The built-in Explore helper now usually runs on the parent's model, so the cheap built-in-helper rival has to be configured explicitly.

**Key findings**
- Versions: npm @anthropic-ai/claude-agent-sdk 0.3.358 (claudeCodeVersion 2.1.358, Node >=18.14.0, peers zod ^4.0.0, @anthropic-ai/sdk >=0.93.0, @modelcontextprotocol/sdk ^1.29.0). PyPI claude-agent-sdk 0.2.205, released 2026-12-24, Python >=3.10. The Python CHANGELOG on main, as fetched, stopped at 0.2.194, so it trails PyPI.
- Install with `npm install @anthropic-ai/claude-agent-sdk` or `pip install claude-agent-sdk`. Both normally bundle a native Claude Code binary. Auth is ANTHROPIC_API_KEY, or Bedrock, Claude Platform on AWS, Google Cloud Agent Platform or Microsoft Foundry through environment variables.
- Licence and terms: use is governed by Anthropic's Commercial Terms except where a component's LICENSE says otherwise (PyPI lists the Python package as MIT). Third parties may not offer claude.ai login or rate limits in their products without approval.
- Non-Claude models: the docs say Anthropic "doesn't support routing Claude Code to non-Claude models through any gateway".
- In-process tools: tool() and createSdkMcpServer() (Python @tool and create_sdk_mcp_server). Tool names are mcp__<server>__<tool>. readOnlyHint allows parallel calls.
- Tool search is on by default and defers SDK MCP tools. Each search adds a round trip, and loaded tools are searched for again after compaction. TypeScript alwaysLoad: true keeps a tool's schema in the initial prompt.
- MCP output limits: a successful text result over 25,000 tokens (MAX_MCP_OUTPUT_TOKENS) is saved to a file and replaced by an error naming the path. Without the anthropic/maxResultSizeChars annotation, over 50,000 characters is also saved to a file.
- Hooks: PreToolUse can deny or return updatedInput. PostToolUse can return additionalContext or updatedToolOutput, which must match the tool's output shape. Each additionalContext string is capped at 10,000 characters; beyond that it becomes a file path plus a preview of up to 2,000 characters.
- Python SDK callbacks lack SessionStart, SessionEnd, PostToolBatch, PostCompact and PreModelSwitch, which TypeScript has. In Python, SessionStart works only as a shell hook from settings files. SessionStart matchers are startup, resume, clear, compact and fork.
- Subagents: AgentDefinition takes description, prompt, tools, model (alias, full ID or inherit), maxTurns, effort, background and omitClaudeMd (TypeScript only). A non-fork subagent does not get the parent's history, and only its final message returns. Subagents run in the background by default.
- Built-in Explore usually uses the parent's model (with a Fable parent it may use the Opus alias instead). Setting CLAUDE_CODE_SUBAGENT_MODEL alone does not change it. To run it on Haiku, define your own agent named Explore with model haiku, or set CLAUDE_CODE_SUBAGENT_MODEL together with CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1.
- Cache TTL: with an API key or cloud provider, both the main conversation and subagents default to 5 minutes. A 1-hour TTL needs promptCacheTtl / CLAUDE_CODE_PROMPT_CACHE_TTL=1h (subagents: CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL) or ENABLE_PROMPT_CACHING_1H=1.
- Cache behaviour: each model has its own cache, so a mid-session model switch re-reads the whole history uncached. A subagent does not read the parent's cache, while the parent's cache stays intact. Compaction invalidates the conversation layer, and after the TTL has lapsed the summarisation call pays uncached input.
- Compaction and restart: the SDK compacts automatically near the auto-compact window and emits compact_boundary. Sending "/compact" as a prompt triggers it manually, and a PreCompact hook can archive the transcript. A query() without resume or continue starts a fresh session.
- Cost data: ResultMessage.usage excludes subagents, while total_cost_usd and modelUsage (model_usage) include them. total_cost_usd is a client-side estimate from a bundled price table. Per-step output_tokens is a placeholder.
- Read-before-edit: Opus 4.6, Haiku 4.5 and older always need a read before Edit. Newer models can edit an unread file only when reading it would need no permission prompt and the Read tool is available. Single-file cat, sed -n, grep and rg via Bash also count as viewing.
- Subscription billing: the announced 2026-06-15 change to SDK usage was paused. SDK and `claude -p` on a claude.ai plan still draw from subscription limits. Since 2026-10-07, Max, Ultra and Team plans also include monthly API credits.

**Recommendations**
- Build the layer as deterministic core code behind a standard MCP server, with a thin Claude adapter (in-process SDK server or stdio MCP, plus hooks). Call non-Claude scouts from the layer's own code through their provider APIs, not through the SDK.
- Connect to Claude Code first through its documented extension points: MCP server, hooks, subagent definitions and plugins. Use the SDK mainly to drive controlled tests, and prefer TypeScript because it has the extra hook events.
- Expose a small lookup tool with alwaysLoad: true, or ENABLE_TOOL_SEARCH=false, so the strong model does not spend a turn finding it. Measure the schema's token size with getContextUsage() and report it.
- Keep each lookup or scout answer well under 25,000 tokens and 50,000 characters, and any hook-injected text under 10,000 characters.
- To make the strong model use the scout instead of reading, do not rely on allowedTools. Gate Read, Grep, Glob and Bash reads with a PreToolUse hook that gives a reason pointing to the lookup tool, and keep Read available for the exact line ranges needed before editing.
- Measure reading again from the message stream or transcript: count Read, Grep, Glob and Bash cat/sed/grep calls that overlap paths and line ranges already returned by a lookup.
- Set onFailure: "block" (on_failure in Python) only on security guards. For the saving optimisations, let a failed hook fall through to the plain agent.
- For the built-in-helper rival, override Explore with model haiku and confirm the model from modelUsage. In other arms, disable it with the Agent(Explore) deny rule or CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS=1 so it does not contaminate results.
- In paid tests, pin exact SDK and model versions, set the cache TTL explicitly for both buckets, set settingSources deliberately, cap with maxBudgetUsd with headroom, and record modelUsage.
- Recompute dollars from token counts with the build's own price script, deduplicate assistant usage by message ID, and do not sum running totals across resumed sessions or streaming turns.
- Do not switch the main session's model to route or scout. Run cheap work in a separate subagent, session or direct API call, so the strong model's cache stays intact.

**current version:** TypeScript @anthropic-ai/claude-agent-sdk 0.3.358; Python claude-agent-sdk 0.2.205 (as of 2026-12-25)

**api surface**
- query({prompt, options}) / query(prompt, options=ClaudeAgentOptions(...)); ClaudeSDKClient (Python)
- Options: model, effort, tools, allowedTools, disallowedTools, permissionMode, canUseTool, maxTurns, maxBudgetUsd, env, settingSources (snake_case in Python)
- systemPrompt: minimal default, custom string, or {type:'preset', preset:'claude_code', append, excludeDynamicSections}
- mcpServers, strictMcpConfig, tool(), createSdkMcpServer({name, version, tools, alwaysLoad}); ENABLE_TOOL_SEARCH; MAX_MCP_OUTPUT_TOKENS
- agents: AgentDefinition{description, prompt, tools, disallowedTools, model, maxTurns, effort, background}; Agent tool
- hooks: PreToolUse (permissionDecision, permissionDecisionReason, updatedInput), PostToolUse (additionalContext, updatedToolOutput), UserPromptSubmit, SubagentStart/Stop, PreCompact, SessionStart (TypeScript callback), Stop; HookMatcher{matcher, hooks, timeout, onFailure}
- Sessions: resume, continue, forkSession, persistSession, sessionStore, listSessions(), getSessionMessages()
- "/compact" and "/clear" sent as prompts; compact_boundary message
- Query methods (TypeScript, streaming input): setModel, interrupt, getContextUsage, mcpServerStatus
- ResultMessage: subtype, session_id, num_turns, usage, total_cost_usd, modelUsage / model_usage (inputTokens, outputTokens, cacheReadInputTokens, cacheCreationInputTokens)
- Environment: CLAUDE_CODE_PROMPT_CACHE_TTL, CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL, ENABLE_PROMPT_CACHING_1H, FORCE_PROMPT_CACHING_5M, CLAUDE_CODE_SUBAGENT_MODEL(_FORCE), CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS

**pitfalls**
- Renamed packages: @anthropic-ai/claude-code became @anthropic-ai/claude-agent-sdk, claude-code-sdk became claude-agent-sdk, and ClaudeCodeOptions became ClaudeAgentOptions. From v0.1.0 the Claude Code system prompt is no longer the default.
- Omitting settingSources loads user, project and local settings, including CLAUDE.md, hooks and .mcp.json. This contaminates experiments and matters for hostile repositories. Some inputs are read even with [].
- TypeScript options.env replaces the subprocess environment (restored as breaking in 0.2.113), while Python merges it.
- TypeScript 0.3.142 was breaking: the v2 session API was removed, MCP servers connect in the background by default (status may be pending), and Task tools replaced TodoWrite.
- TypeScript 0.3.347 was breaking: some read-only or acceptEdits Bash commands containing special characters now go to canUseTool.
- The subagent tool was renamed from Task to Agent (Claude Code 2.1.63). The init tools list still says Task, so match both names.
- allowedTools only pre-approves. Use tools or disallowedTools to remove a tool. A Read gate or deny does not by itself stop every Bash read path, and matchers match tool names, not file paths.
- A crashed or invalid hook callback lets the action proceed unless onFailure: "block" is set (TypeScript 0.3.317+, Python 0.2.177+). Stop and SubagentStop ignore that option.
- updatedInput replaces the whole tool input. An updatedToolOutput of the wrong shape can be ignored, leaving the original output. It also does not undo side effects.
- On a resumed session, a changed append or custom system prompt is not seen until compaction. The claude_code preset embeds a per-checkout memory path that stops cross-machine cache reuse unless excludeDynamicSections is set.
- The default 5-minute TTL with an API key does not match a 1-hour-write price model unless it is set explicitly.
- A change of model, speed or (on some models) effort, and MCP tool changes when tool search is off, invalidate the cache.
- usage undercounts subagent spend, per-step output_tokens is a placeholder, resumed sessions carry earlier spend (since 2.1.277), and a crashed run may report zero cost.
- maxBudgetUsd can be overshot by the last response plus any running subagents.
- Since Claude Code 2.1.302 an app starts in default permission mode unless configured, and tool calls needing approval are denied if nothing approves them.
- Products must not present themselves as "Claude Code".

*As of: 2026-12-25 (TypeScript SDK 0.3.358, Python SDK 0.2.205, Claude Code docs as served that day; support billing page dated 2026-10-30)*

**Sources**
- [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview) (official-docs) -- "A library that runs the Claude Code binary, with Claude Code's capabilities, such as built-in tools, permissions, sessions, and hooks."
- [Agent SDK quickstart](https://code.claude.com/docs/en/agent-sdk/quickstart.md) (official-docs) -- "Node.js 18.14+ or Python 3.10+"
- [@anthropic-ai/claude-agent-sdk latest (npm registry)](https://registry.npmjs.org/@anthropic-ai/claude-agent-sdk/latest) (other) -- "version 0.3.358; claudeCodeVersion 2.1.358"
- [claude-agent-sdk on PyPI](https://pypi.org/project/claude-agent-sdk/) (other) -- "0.2.205, released December 24, 2026; Python 3.10 or later; MIT License"
- [TypeScript SDK CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-agent-sdk-typescript/main/CHANGELOG.md) (repo) -- "0.3.142: Breaking: Removed the v2 session API"
- [Python SDK CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-agent-sdk-python/main/CHANGELOG.md) (repo) -- "0.2.177: adds an on_failure option to HookMatcher"
- [Migrate to Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/migration-guide.md) (official-docs) -- "The SDK no longer uses Claude Code's system prompt by default."
- [TypeScript SDK reference](https://code.claude.com/docs/en/agent-sdk/typescript.md) (official-docs) -- "env ... Replaces the subprocess environment."
- [How the agent loop works](https://code.claude.com/docs/en/agent-sdk/agent-loop.md) (official-docs) -- "Compaction replaces older messages with a summary, so specific instructions from early in the conversation may not be preserved."
- [Hooks (Agent SDK)](https://code.claude.com/docs/en/agent-sdk/hooks.md) (official-docs) -- "updatedInput replaces the whole input"
- [Hooks reference (Claude Code)](https://code.claude.com/docs/en/hooks.md) (official-docs) -- "The value must match the tool's output shape."
- [Custom tools](https://code.claude.com/docs/en/agent-sdk/custom-tools.md) (official-docs) -- "Tool search is on by default and defers SDK MCP tools"
- [Tool search](https://code.claude.com/docs/en/agent-sdk/tool-search.md) (official-docs) -- "Tool search adds one extra round-trip each time Claude searches for tools"
- [MCP in the Agent SDK](https://code.claude.com/docs/en/agent-sdk/mcp.md) (official-docs) -- "When a successful tool result with no image content is larger than 25,000 tokens, Claude Code saves the output to a file"
- [Subagents in the SDK](https://code.claude.com/docs/en/agent-sdk/subagents.md) (official-docs) -- "only its final message returns to the parent"
- [Claude Code subagents](https://code.claude.com/docs/en/sub-agents.md) (official-docs) -- "Setting CLAUDE_CODE_SUBAGENT_MODEL alone doesn't change Explore's model."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching.md) (official-docs) -- "Each model has its own cache. Switching models recomputes the entire request even when the content is identical."
- [Track cost and usage](https://code.claude.com/docs/en/agent-sdk/cost-tracking.md) (official-docs) -- "The total_cost_usd and costUSD fields are client-side estimates, not authoritative billing data."
- [Sessions](https://code.claude.com/docs/en/agent-sdk/sessions.md) (official-docs) -- "Sessions persist the conversation, not the filesystem."
- [Modifying system prompts](https://code.claude.com/docs/en/agent-sdk/modifying-system-prompts.md) (official-docs) -- "Claude Code records the system prompt on a session's first request and reuses that record until the session is compacted."
- [Configure permissions](https://code.claude.com/docs/en/agent-sdk/permissions.md) (official-docs) -- "allowed_tools does not constrain bypassPermissions."
- [Tools reference](https://code.claude.com/docs/en/tools-reference.md) (official-docs) -- "Newer models can edit an unread file when reading it wouldn't need a permission prompt and the Read tool is available."
- [Other LLM gateways](https://code.claude.com/docs/en/llm-gateway.md) (official-docs) -- "doesn't support routing Claude Code to non-Claude models through any gateway"
- [Use the Claude Agent SDK with your Claude plan](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan) (official-docs) -- "June 15, 2026: Previously announced changes to Claude Agent SDK usage were paused."


### Official documentation: Model Context Protocol
*Find the OFFICIAL documentation for "Model Context Protocol": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

The current Model Context Protocol (MCP) revision is 2026-07-28, which is stateless: it removed sessions and the initialize handshake, and it deprecated Sampling, Roots and Logging. For this build, ship the index layer as a local stdio MCP server with a few static tools and a persistent on-disk store, call the scout model through the provider's own API, and connect Claude Code first with `claude mcp add` or `.mcp.json`. Claude Code v2.1.323+ speaks 2026-07-28 and falls back to the older handshake for servers that do not. MCP only offers tools, so my inference is that making the strong model use the scout instead of reading for itself needs something outside MCP, such as hooks or permission rules.

**Key findings**
- Current revision: 2026-07-28. The official blog list, checked 2026-12-25, shows no later specification release. The next one, 2027-03-30, is targeted for March 30, 2027, on a new schedule of late March and late September.
- 2026-07-28 removes protocol sessions, the `Mcp-Session-Id` header and the `initialize`/`notifications/initialized` handshake. Each request carries its protocol version and client capabilities in `_meta`, and servers must implement `server/discover`. State that spans calls is passed as explicit handles in tool arguments, which fits a key-addressed layer.
- Also in 2026-07-28: results need `resultType` (`complete` or `input_required`), server-initiated requests are replaced by multi round-trip requests, `ping` and `logging/setLevel` are removed, and Tasks moved to an extension.
- Sampling, Roots and Logging are deprecated, with earliest removal in the first revision released on or after 2027-07-28. The spec suggests direct LLM provider APIs instead of Sampling, so the scout should not depend on the client's model.
- stdio transport: newline-delimited JSON-RPC with no embedded newlines. stdout may carry only valid MCP messages, and stderr may be used for logs.
- Tools: names should be 1-128 characters from letters, digits, `_`, `-` and `.`. `inputSchema` is required (JSON Schema 2020-12 by default) and `outputSchema` is optional. Failures the model should see use `isError: true`, and structured results should also be serialized into a text block.
- `tools/list` should return a deterministic order, which the spec says improves LLM prompt cache hit rates. `ttlMs` and `cacheScope` apply to discovery, list and resource-read results. `tools/call` is not among the listed cacheable operations, so freshness of an entry is the server's own job.
- Claude Code tool search is on by default: only tool names and server instructions load at session start, and definitions load on demand. Server instructions and upfront tool descriptions are cut at 4,096 characters, and deferred tool descriptions at 16,384. `alwaysLoad` (per server) or `_meta["anthropic/alwaysLoad"]` (per tool) loads definitions upfront.
- Claude Code output limits: warning above 10,000 tokens and a default maximum of 25,000 tokens (`MAX_MCP_OUTPUT_TOKENS`). Successful text results over 50,000 characters are saved to a file unless the tool declares `_meta["anthropic/maxResultSizeChars"]` (ceiling 500,000). Error text over about 11,000 characters keeps only the first and last 5,000.
- Claude Code prompt caching: with tools deferred, the tool list from the first request is kept for the whole conversation, so a server connecting or disconnecting does not disturb the cache. With tools loaded upfront, adding or deliberately removing definitions invalidates it.
- Claude Code caching facts that affect restarts and model changes: each model has its own cache; the default TTL is 5 minutes with an API key and 1 hour for the main conversation on a subscription within plan usage; subagents default to 5 minutes. `promptCacheTtl` set to `1h` changes the main conversation.
- Claude Code sets `CLAUDE_PROJECT_DIR` in the environment of a stdio server it spawns. In a non-plugin `.mcp.json`, `${CLAUDE_PROJECT_DIR}` needs a default such as `${CLAUDE_PROJECT_DIR:-.}`.
- Claude Code call limits: `MCP_TOOL_TIMEOUT` is about 28 hours if unset, a stdio call with no response or progress fails after 30 minutes, and a long call in the main conversation moves to the background after 2 minutes (`CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS`).
- SDKs as of 2026-12-25: TypeScript v2 `@modelcontextprotocol/server` 2.6.0 (npm says Apache-2.0, Node >=20), TypeScript v1 `@modelcontextprotocol/sdk` 1.32.3 (MIT, Node >=18), Python `mcp` 2.4.1 (MIT, Python >=3.11). The TypeScript `serveStdio` `legacy` option defaults to `'serve'`, so 2025-era clients are still served.

**Recommendations**
- Build one local stdio server with a small static tool set, for example `lookup(key)`, `find(question)` and `scout(request)`. These names are proposals, not part of MCP.
- Keep keys out of tool descriptions and server instructions. Use short, unchanging instructions that say what a key looks like and when to search. Put critical text first and stay well under 4,096 characters.
- To state what enters the prompt: with tool search on, it is the tool names plus server instructions, then the definitions loaded on demand. Anthropic's page gives no token figure, so measure it with `/context`. About 1,000 tokens for a full 4,096-character instruction block is only a rule-of-thumb estimate [uncertain].
- Treat every `tools/call` result as permanent conversation content that is stored and re-read on later turns. Set your own budget far below 25,000 tokens, return pointers and short entries, and require the caller to ask for code ranges explicitly.
- Keep all durable state (entries, hashes, provenance) on disk, keyed by repository, with atomic writes and safe concurrent access. Several sessions and agents will each run their own server process, and the protocol holds no session.
- Check freshness by content hash inside the server on every read. Do not rely on `ttlMs`, `list_changed` or protocol caching for that.
- Call the scout from the server through the provider's API behind a provider-neutral adapter. Do not use MCP Sampling. Keep provider keys out of the committed `.mcp.json` and out of tool results.
- Keep a scout call well under 2 minutes, or design for Claude Code moving it to the background.
- Enforce scout-instead-of-read outside MCP (for example with Claude Code hooks or permission rules, to be verified from their own documentation). Measure re-reading as direct Read and search calls on ranges the layer had already returned.
- Use an SDK that serves both 2026-07-28 and 2025-era clients. Do not start a new build on the TypeScript v1 package. Which revision each non-Claude agent speaks was not checked and should be marked unverified in the spec [uncertain].
- Connect Claude Code first with `claude mcp add --transport stdio <name> -- <command>` at local scope. In replays and paid tests, pin the server set with `--strict-mcp-config` so a repository's own servers cannot load.
- For privacy and hostile repositories: treat entry text as untrusted data, validate inputs, resolve paths and refuse symlinks that leave the repository root, and never execute anything found in the repository or in an entry. These are design recommendations; the protocol does not do this for you. Do not treat a key or handle as permission.

**current version:** MCP specification 2026-07-28. SDKs: @modelcontextprotocol/server 2.6.0 (TypeScript), mcp 2.4.1 (Python); legacy @modelcontextprotocol/sdk 1.32.3.

**api surface**
- Protocol methods: `server/discover`, `tools/list`, `tools/call` over stdio (newline-delimited JSON-RPC)
- Tool definition: `name`, `description`, `inputSchema`, optional `outputSchema`, `annotations` (`readOnlyHint`, `idempotentHint`), `_meta`
- Tool result: `resultType`, `content`, `structuredContent`, `isError`
- TypeScript: `npm install @modelcontextprotocol/server`; `McpServer`; `serveStdio` or `StdioServerTransport` from `@modelcontextprotocol/server/stdio`
- Python alternative: `pip install "mcp[cli]"` or `uv add "mcp[cli]"`
- Claude Code: `claude mcp add [--env KEY=value] --transport stdio <name> -- <command> [args]`; `claude mcp list|get|remove`; `/mcp` in a session
- Claude Code scopes: local (default, `~/.claude.json`), project (`.mcp.json` in the repo root), user (`~/.claude.json`); selection flag `--scope` [uncertain: flag spelling not seen in the text read]
- `.mcp.json`: `{"mcpServers":{"<name>":{"command":...,"args":[...],"env":{...}}}}` with `${VAR}` and `${VAR:-default}` expansion; per-server `timeout` and `alwaysLoad`
- Environment: `CLAUDE_PROJECT_DIR` (set for the server), `MCP_TIMEOUT`, `MCP_TOOL_TIMEOUT`, `MAX_MCP_OUTPUT_TOKENS`, `ENABLE_TOOL_SEARCH`, `MCP_PROTOCOL_NEGOTIATION`
- Claude Code `_meta` keys: `anthropic/maxResultSizeChars`, `anthropic/alwaysLoad`, `anthropic/requiresUserInteraction`
- Tool names as Claude Code sees them: `mcp__<server>__<tool>`, or `mcp__plugin_<plugin>_<server>__<tool>` for a plugin server

**pitfalls**
- 2026-07-28 is a breaking revision: no handshake, no sessions, no server-initiated requests. A modern-only server fails with legacy clients and the reverse, so serve both eras.
- Earlier breaks in range: 2025-03-26 replaced HTTP+SSE with Streamable HTTP and added JSON-RPC batching; 2025-06-18 removed batching.
- Sampling, Roots and Logging are deprecated; do not design the scout or repository discovery around them. Use `CLAUDE_PROJECT_DIR` or an explicit argument for the repository root.
- The TypeScript v1 package is only promised fixes for at least six months after 2026-07-27, a window that reaches its minimum in late January 2027.
- Project `.mcp.json` servers need approval in interactive sessions, but `-p`, Agent SDK and cloud sessions load them without asking. A hostile repository can therefore start a command there; use `--strict-mcp-config`, `--setting-sources` or `disabledMcpjsonServers`.
- Claude Code documents shutdown on macOS and Linux as `SIGINT`, then `SIGTERM` after 100 ms, then `SIGKILL` 400 ms later. Store writes must survive being killed.
- A stdio server is not retried if its first connection fails. If it exits mid-session, an interactive session needs a manual reconnect, while `-p` and Agent SDK runs restart it on the next call.
- Any stray print to stdout breaks the stdio stream; log to stderr.
- Claude Code leaves out tools whose full name exceeds 128 characters, or whose top-level property names break the 1-64 character rule or whose schema is invalid. Root-level `anyOf`/`oneOf`/`allOf` is flattened.
- Turning tool search off, or using `alwaysLoad`, puts definitions in the prompt prefix, where changing them mid-session invalidates the cache. Tool search is also unavailable or off in some setups (older models, some cloud deployments, `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS`).
- Claude Code behaviour here changes quickly between versions (description limits changed in v2.1.295 and v2.1.296, and the v2 runtime became the only default from v2.1.323). The spec should record the version tested.
- modelcontextprotocol.io was refused by the research proxy, so specification pages were read from the official repository's main branch. The official local-server security guide was not opened.

*As of: 2026-12-25 (MCP revision 2026-07-28; Claude Code documentation and SDK versions as fetched that day)*

**Sources**
- [MCP specification 2026-07-28: Key changes (official repo source)](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/changelog.mdx) (official-docs) -- "Make MCP stateless: remove the initialize/notifications/initialized handshake."
- [MCP specification 2026-07-28: Tools](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/server/tools.mdx) (official-docs) -- "Deterministic ordering enables clients to reliably cache the tool list and improves LLM prompt cache hit rates"
- [MCP specification 2026-07-28: stdio transport](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/transports/stdio.mdx) (official-docs) -- "The server MUST NOT write anything to its stdout that is not a valid MCP message."
- [MCP specification 2026-07-28: Versioning](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/versioning.mdx) (official-docs) -- "(Paraphrase) Modern versions are 2026-07-28 and later, legacy are 2025-11-25 and earlier; a dual-era server can serve both."
- [MCP specification 2026-07-28: Caching](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/server/utilities/caching.mdx) (official-docs) -- "(Paraphrase) ttlMs is a freshness hint, not a guarantee; tools/call is not in the list of cacheable operations."
- [MCP specification: Deprecated features registry](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/deprecated.mdx) (official-docs) -- "(Paraphrase) Roots, Sampling and Logging: deprecated 2026-07-28, earliest removal in the first revision released on or after 2027-07-28."
- [MCP specification 2025-03-26: Key changes](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-03-26/changelog.mdx) (official-docs) -- "(Paraphrase) Streamable HTTP replaced HTTP+SSE; OAuth 2.1 authorization, JSON-RPC batching and tool annotations were added."
- [MCP specification 2025-06-18: Key changes](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-06-18/changelog.mdx) (official-docs) -- "(Paraphrase) JSON-RPC batching removed; structured tool output, elicitation and resource links added."
- [MCP specification 2025-11-25: Key changes](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-11-25/changelog.mdx) (official-docs) -- "(Paraphrase) Experimental tasks, tool name guidance and JSON Schema 2020-12 as the default dialect were added."
- [A More Predictable Release Cycle for MCP (official blog, 2026-11-11)](https://blog.modelcontextprotocol.io/posts/mcp-release-cycle/) (official-docs) -- "We'll generally publish specification releases on the last Tuesday of March and September."
- [Model Context Protocol Blog (post list)](https://blog.modelcontextprotocol.io/) (official-docs) -- "(Paraphrase) The 2026-07-28 Specification is the latest specification release listed."
- [Claude Code docs: Connect Claude Code to tools via MCP](https://code.claude.com/docs/en/mcp) (official-docs) -- "Tool search keeps MCP context usage low by deferring tool definitions until Claude needs them. Only tool names and server instructions load at session start"
- [Claude Code docs: How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Claude Code keeps the tool list from the conversation's first request for the whole conversation"
- [MCP TypeScript SDK README](https://raw.githubusercontent.com/modelcontextprotocol/typescript-sdk/main/README.md) (repo) -- "continues to receive bug fixes and security updates for at least six months after the v2 release (2026-07-27)"
- [MCP TypeScript SDK v2: Legacy clients](https://ts.sdk.modelcontextprotocol.io/v2/serving/legacy-clients.md) (official-docs) -- "(Paraphrase) For serveStdio the legacy option defaults to 'serve'."
- [npm registry: @modelcontextprotocol/server latest](https://registry.npmjs.org/@modelcontextprotocol/server/latest) (other) -- "Version 2.6.0, Apache-2.0, node >=20"
- [npm registry: @modelcontextprotocol/sdk latest](https://registry.npmjs.org/@modelcontextprotocol/sdk/latest) (other) -- "Version 1.32.3, MIT, node 18 or later"
- [PyPI: mcp](https://pypi.org/pypi/mcp/json) (other) -- "version 2.4.1, requires_python >=3.11, license MIT"
- [MCP Python SDK README](https://raw.githubusercontent.com/modelcontextprotocol/python-sdk/main/README.md) (repo) -- "(Paraphrase) v2 supports the 2026-07-28 protocol version and earlier ones; Python 3.11 or later."


### Official documentation: OpenAI API
*Find the OFFICIAL documentation for "OpenAI API": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

For this build, use the OpenAI REST API under /v1, with the Responses API as the main surface and Chat Completions as the fallback; the current official Python SDK is openai 3.76.1 (Python 3.10 or higher, `pip install openai`). The parts that matter for cost are the prompt-cache options and breakpoints (GPT-5.6 and later), the cached-read and cache-write usage counts, strict JSON Schema output for the scout, and server compaction, whose output is encrypted. OpenAI's documentation site was refused by the proxy, so API facts come from OpenAI's own SDK repository, and prices, the minimum cacheable size and the Assistants removal date are marked [uncertain].

**Key findings**
- SDK: openai 3.76.1 (changelog date 2026-12-23; PyPI reports the same version), Python >=3.10, install with `pip install openai`. The key is read from OPENAI_API_KEY by default.
- SDK defaults: 2 retries on connection errors and on 408, 409, 429 and 5xx (when the body can safely be resent), and a 10-minute timeout. Timed-out requests are also retried, so a benchmark should log request IDs and set max_retries deliberately.
- `prompt_cache_options` (documented for gpt-5.6 and later) on Responses create has `mode` 'implicit' (default) or 'explicit', `ttl` '30m' (default) or '12h', `prewarm` (writes the cache without generating output) and `comparison_response_id` (cache diagnostics, when the feature is enabled). `ttl` is a minimum lifetime; the backend may keep entries longer.
- A 1-hour lifetime does not appear in the SDK types. Chat Completions and responses/compact document '30m' as the only supported value; '12h' appears on Responses create (changelog 3.45.0, 2026-11-03).
- Explicit breakpoints are set on a content block as `prompt_cache_breakpoint: {mode: 'explicit', ttl?}`, and the boundary is not rounded to a token block. Implicit mode writes one implicit breakpoint plus up to the latest 3 explicit ones; explicit mode writes up to 4. Explicit mode with no breakpoints does no caching.
- `prompt_cache_key` is a request string used to improve cache hit rates and replaces `user`. It is a routing and cache hint, not a lookup key, so it cannot serve as the build's index layer.
- Responses usage fields: `usage.input_tokens`, `usage.input_tokens_details.cached_tokens`, `.cache_write_tokens`, `.cache_write_tokens_details.ttl_30m_tokens` and `.ttl_12h_tokens`, `usage.output_tokens`, and `usage.output_tokens_details.reasoning_tokens`. Chat Completions uses `usage.prompt_tokens_details.cached_tokens` and `.cache_write_tokens`.
- Whether cached_tokens and cache_write_tokens are separate, non-overlapping parts of input_tokens was not confirmed from an opened page [uncertain].
- State: `store` defaults to true and stored responses are kept for at least 30 days, subject to data-retention exceptions. `previous_response_id` cannot be combined with `conversation`, and earlier `instructions` are not carried over with it.
- Compaction: `context_management: [{type: 'compaction', compact_threshold: N}]` on create, or POST /v1/responses/compact. The compaction item carries `id` and `encrypted_content`, so the summary cannot be read or checked by plain code.
- POST /v1/responses/input_tokens counts a request's input tokens, including tools and instructions, and returns `input_tokens`.
- Tool control: function tools take `strict` and `defer_loading` (loaded through tool search). `tool_choice: {type: 'allowed_tools', mode: 'auto'|'required', tools: [...]}` restricts which tools may be called.
- Structured output: `text.format = {type: 'json_schema', name, schema, strict: true}`. The name is limited to 64 characters of letters, digits, underscore and dash, and strict mode supports only a subset of JSON Schema.
- Model IDs in the SDK include gpt-6.3-astra, gpt-6.2-astra, gpt-6.2-sol, gpt-6.1-sol, gpt-6.1-terra, gpt-6-luna and gpt-5.6-sol/terra/luna.
- Standard short-context price per million tokens (input / cached read / output / 30-minute write): GPT-6.2 Sol 2 / 0.10 / 10 / 2.50; GPT-6 Luna 0.10 / 0.01 / 0.50 / 0.125. A 12-hour write costs 2.5 times input. This comes from a web-search summary of the official pricing page, which was not opened [uncertain].
- Above 272K input tokens the whole request is billed at 2 times the input and cache rates and 1.5 times the output rate; search summary only [uncertain].
- GPT-6.3 Astra, the newest flagship ID, is about 8 input, 0.40 cached read and 40 output per million tokens; search summaries only [uncertain].
- The minimum cacheable prompt is 1,024 tokens on GPT-5.6 and later; search summary only [uncertain].

**Recommendations**
- Write one OpenAI adapter on POST /v1/responses. Keep Chat Completions as the fallback for OpenAI-compatible providers, and treat cache options, compaction, tool search and allowed_tools as optional capabilities that may be absent.
- Put the stable material (system text, tool definitions, key catalogue) first and set an explicit breakpoint at its end. Put fetched entries and task text after it. Use mode 'implicit' for the growing conversation, and 'explicit' for one-off scout calls whose prefix will not be reused.
- Default to ttl '30m' in the cost script. A 12-hour write costs the same as two 30-minute writes (2.5 times input), so choose it only when it avoids two or more rewrites of the same prefix. Use the prices only after checking them on the official page [uncertain].
- Do not carry Anthropic's 1-hour storage assumption into an OpenAI profile. Give each provider its own lifetime, write multiplier, read price, minimum size and long-context threshold.
- Compute cost from the usage fields of every call, including the cache-write counts. Before trusting the formula, make one small paid call pair to see whether cached and write tokens are included in input_tokens [uncertain].
- For the scout, request strict json_schema output, and still check every path, line range and hash in plain code. Schema conformance says nothing about whether a pointer is correct. Handle refusals and truncated output as scout failures.
- Build the restart note as plain text owned by the build. Do not rely on OpenAI compaction for it: the content is encrypted, so it cannot be checked, searched or moved to another provider.
- Set `store: false` by default for code privacy. If reasoning must carry across turns statelessly, request `include: ['reasoning.encrypted_content']` and replay the items.
- Do not assume `previous_response_id` or `conversation` reduces billed input; earlier turns are expected to be billed again [uncertain]. The saving has to come from sending less.
- Keep the tool list identical across turns to protect the cached prefix, and narrow it with `allowed_tools` instead of removing definitions. The effect on the cache is a design expectation to confirm with cached_tokens.
- Use `prompt_cache_key` only for a stable group such as one repository plus prefix version. Do not put user names, emails or secrets in it or in `safety_identifier`.
- Keep model IDs and prices in configuration and fail clearly on a retired ID. Do not use the Assistants API, saved `prompt` objects, `prompt_cache_retention`, `user`, `max_tokens` or `functions`.
- Count tokens with /v1/responses/input_tokens when measuring what the key catalogue adds to the strong model's prompt, rather than estimating with another provider's tokenizer.

**current version:** REST API /v1; official Python SDK openai 3.76.1 (2026-12-23)

**api surface**
- pip install openai (Python >=3.10); environment variable OPENAI_API_KEY
- client.responses.create(model, input, instructions, tools, tool_choice, text, reasoning, max_output_tokens, store, include, previous_response_id, context_management, prompt_cache_key, prompt_cache_options) -> POST /v1/responses
- prompt_cache_options: {mode: 'implicit'|'explicit', ttl: '30m'|'12h', prewarm: bool, comparison_response_id: str}
- content block field prompt_cache_breakpoint: {mode: 'explicit', ttl?: '30m'|'12h'}
- usage.input_tokens_details.{cached_tokens, cache_write_tokens, cache_write_tokens_details.{ttl_30m_tokens, ttl_12h_tokens}}; usage.output_tokens_details.reasoning_tokens
- client.responses.input_tokens.count(...) -> POST /v1/responses/input_tokens
- client.responses.compact(model, input, ...) -> POST /v1/responses/compact (optional; output is encrypted)
- context_management: [{type: 'compaction', compact_threshold: int}]
- text.format: {type: 'json_schema', name, schema, strict: true}
- function tools: {type: 'function', name, parameters, strict, description, defer_loading}; tool_choice {type: 'allowed_tools', mode, tools}
- client.chat.completions.create(...) -> POST /v1/chat/completions, usage.prompt_tokens_details.{cached_tokens, cache_write_tokens} (fallback path)

**pitfalls**
- 3.0.0 (2026-08-12) breaking: HTTPX2 is the default HTTP client and httpx is no longer installed automatically. Custom httpx clients or transports must migrate or use the temporary legacy escape hatch.
- 2.0.0 (2025-09-30) breaking: function and custom tool call `output` may be a string or an array of text, image or file parts.
- 3.64.0 (2026-12-05) and 3.37.0 (2026-10-22) also list breaking changes (custom external-storage providers; Decisions types). This build is not expected to use either.
- The Responses API arrived in SDK 1.66.0 (2025-03-11). The Assistants API was marked deprecated in SDK 2.16.0 (2026-01-27), and its removal on 2026-08-26 is reported by search results only [uncertain].
- Saved prompt objects (`prompt` parameter) were deprecated, with shutdown scheduled for 2026-11-30. Evals were deprecated in the same SDK release.
- `prompt_cache_retention` is deprecated in favour of `prompt_cache_options.ttl`. Retention is a maximum and ttl a minimum, so they are not equivalent. For gpt-5.5 and gpt-5.5-pro only '24h' retention is supported.
- Model shutdowns listed in the SDK: 2026-10-23 (including o4-mini, o3-mini, o1, gpt-4-turbo, gpt-4.1-nano, gpt-3.5-turbo); 2026-12-11 (gpt-5, gpt-5-mini, gpt-5-nano, gpt-5-pro, o3, o3-pro); 2027-01-14 (gpt-4.1, gpt-4.1-mini, gpt-4o, gpt-4o-mini); 2027-04-01 (gpt-5.1, gpt-5.4-nano). Recorded sessions that use these IDs cannot all be re-run live.
- An SDK type accepting a model ID does not mean the model is still served; the types accept any string and keep retired IDs.
- Explicit cache mode with no breakpoint silently gives no caching.
- A compaction or a `truncation: 'auto'` drop changes the earlier part of the input, so expect new cache writes afterwards. This is an inference from prefix caching; measure it with the usage fields.
- `truncation` defaults to 'disabled', so input that is too large returns a 400 error. 'auto' drops items from the start of the conversation.
- `store` defaults to true, so code sent in prompts is retained unless the request turns storage off or the organisation's data controls prevent it.
- Cache writes on GPT-5.6 and later are billed above the input rate (1.25 times for 30 minutes), so a scout or restart prefix that is never reused costs more with caching than without [uncertain].
- OpenAI's Prompt Caching 201 cookbook is reported to cover only models before GPT-5.6, so its routing and hit-rate advice should not be applied to newer models; seen only in a search summary [uncertain].
- `strict` output supports only a subset of JSON Schema.
- Not verified: the official documentation site and pricing page (proxy refused the connection), and the Node SDK (not checked) [uncertain].

*As of: 2026-12-25 (openai-python 3.76.1, changelog dated 2026-12-23)*

**Sources**
- [openai-python README (official OpenAI SDK documentation)](https://raw.githubusercontent.com/openai/openai-python/main/README.md) (official-docs) -- "pip install openai"
- [openai-python: response_create_params.py (API reference docstrings generated from OpenAI's spec)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_create_params.py) (official-docs) -- "OpenAI scheduled the shutdown of saved prompts for November 30, 2026."
- [openai-python: response_input_text_param.py (cache breakpoint reference)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_input_text_param.py) (official-docs) -- "When `ttl` is omitted, the breakpoint inherits the request's `prompt_cache_options.ttl`"
- [openai-python: response_usage.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_usage.py) (official-docs) -- "The number of input tokens written with 12-hour retention."
- [openai-python: completion_usage.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/completion_usage.py) (official-docs) -- "The unadjusted number of prompt tokens written to cache."
- [openai-python: chat completion_create_params.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/chat/completion_create_params.py) (official-docs) -- "Defaults to `30m`, which is currently the only supported value."
- [openai-python: response_compact_params.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_compact_params.py) (official-docs) -- "Announced shutdown date:"
- [openai-python: response_compaction_item.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_compaction_item.py) (official-docs) -- "The encrypted content that was produced by compaction."
- [openai-python: resources/responses/input_tokens.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/resources/responses/input_tokens.py) (official-docs) -- "/responses/input_tokens"
- [openai-python: function_tool_param.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/function_tool_param.py) (official-docs) -- "Whether this function is deferred and loaded via tool search."
- [openai-python: tool_choice_allowed_param.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/tool_choice_allowed_param.py) (official-docs) -- "Constrains the tools available to the model to a pre-defined set."
- [openai-python: response_format_text_json_schema_config_param.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_format_text_json_schema_config_param.py) (official-docs) -- "Must be a-z, A-Z, 0-9, or contain underscores and dashes, with a maximum length of 64."
- [openai-python: shared/chat_model.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/shared/chat_model.py) (repo) -- "gpt-6-luna"
- [openai-python CHANGELOG](https://raw.githubusercontent.com/openai/openai-python/main/CHANGELOG.md) (repo) -- "HTTPX2 is now the default HTTP client, and `httpx` is no longer installed automatically."
- [openai on PyPI (JSON metadata)](https://pypi.org/pypi/openai/json) (other) -- "3.76.1"


### Official documentation: OpenAI Codex CLI
*Find the OFFICIAL documentation for "OpenAI Codex CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

The current stable Codex CLI is 0.180.0 (npm, Apache-2.0; PyPI binary wheels uploaded 2026-12-23), installed by OpenAI's install script, `npm install -g @openai/codex` or Homebrew. This build can connect through an MCP server, lifecycle hooks, AGENTS.md and agent roles, and can measure runs with `codex exec --json`. Codex model providers speak only the OpenAI Responses API, so a Claude Haiku scout is best called by the build's own MCP server or hook program rather than run as a Codex subagent. developers.openai.com and learn.chatgpt.com could not be opened, so these facts come from OpenAI's repository (README, docs/config.md, and source and schemas, mostly at tag rust-v0.180.0) and the package registries.

**Key findings**
- Version: the npm `latest` tag for @openai/codex is 0.180.0, with Node >=16, bin `codex` and licence Apache-2.0. PyPI openai-codex-cli-bin 0.180.0 wheels were uploaded 2026-12-23.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- The hook events in the 0.180.0 config schema are SessionStart, SessionEnd, UserPromptSubmit, PreToolUse, PermissionRequest, PostToolUse, PreCompact, PostCompact, PreModelRequest, PostModelRequest, SubagentStart, SubagentStop, Stop and Interrupt.
- Hook handler types in the schema are command, mcp_tool, prompt and agent, but prompt and agent hooks are skipped as 'not supported yet'. `onFailure` defaults to continue; `block` must be set for a hook to block when it fails.
- Hook timeouts default to 600 s. SessionEnd and Interrupt default to 1 s and are clamped to at most 3 s. MCP tool hooks are skipped on SessionEnd.
- A non-managed hook runs only when enabled and trusted by a stored hash of its declaration (event, matcher, handler), or with `--dangerously-bypass-hook-trust`. A changed declaration counts as Modified and does not run until trusted again.
- PreToolUse: exit 2 with a reason on stderr blocks, as does `permissionDecision: deny`. `updatedInput` can rewrite the call. `allow` without `updatedInput` and `ask` are reported as unsupported.
- PreToolUse input includes session_id, turn_id, cwd, model, permission_mode, tool_name, tool_input, tool_use_id and transcript_path, plus optional agent_id and agent_type.
- Hook tool names: shell-like tools appear as `Bash`; file edits as `apply_patch` (matcher aliases `Write` and `Edit`); subagent spawn as `spawn_agent` (alias `Agent`). No `Read` alias appears in that file.
- SessionStart input `source` is startup, resume, clear, compact or fork, and its output can carry `additionalContext`. UserPromptSubmit output can also carry `additionalContext` or block.
- PostToolUse output can carry `additionalContext` and `updatedMCPToolOutput`; the schema has no matching field for replacing shell output. The PreCompact output schema has only continue, stopReason, suppressOutput and systemMessage, so it cannot supply the restart note.
- MCP servers go under `mcp_servers` as stdio (command, args, env) or streamable HTTP (url, bearer_token_env_var). Fields include startup_timeout_sec, tool_timeout_sec, enabled_tools, disabled_tools, default_tools_approval_mode and required (default false).
- Compaction and size controls: `model_auto_compact_token_limit`, `model_auto_compact_token_limit_scope`, `compact_prompt`, `tool_output_token_limit` (budget applied when storing tool outputs in context) and `project_doc_max_bytes`.
- AGENTS.md loading: from the project root (default marker `.git`) down to the working directory, AGENTS.override.md is checked before AGENTS.md in each directory. The files share one byte budget, an oversized file is truncated with a warning, and untrusted projects load none.
- Built-in agent roles are default, explorer (for specific codebase questions) and worker. A user role can shadow a built-in name and can override the model and reasoning effort. `[agents].default_subagent_model` also exists. The role fields that carry over do not include a model provider.
- `codex exec --json` emits thread.started, turn.started, turn.completed, turn.failed, item.started, item.updated, item.completed and error. Usage has input_tokens, cached_input_tokens, cache_write_input_tokens, output_tokens and reasoning_output_tokens.
- `codex exec` options include --json, --output-schema, -o, --ephemeral, --ignore-user-config, --ignore-rules, --skip-git-repo-check and --strict-config, with resume, fork and review subcommands. Shared flags include --model, --profile, --sandbox and --cd.
- Sessions are saved as JSONL under `<CODEX_HOME>/sessions/YYYY/MM/DD/rollout-<timestamp>-<conversation_id>.jsonl`, a possible input for free replays.
- `model_providers` entries take base_url, env_key, wire_api, http_headers and retry limits. The only wire_api is `responses`, and built-in provider IDs cannot be overridden.
- Codex's Responses requests set `store: false` and a `prompt_cache_key`, derived from the session by default.

**Recommendations**
- Make an MCP server the main Codex connection, with lookup-by-key and ask-scout tools returning compact entries. Set `required = true` for measured runs, so `codex exec` fails instead of silently running without the layer.
- Run the cheap scout inside that server, or in a hook program, using the scout provider's own API and key. Do not depend on a Codex subagent for Haiku, because Codex needs a Responses-compatible endpoint and a role does not list a provider override.
- Use SessionStart (matching startup, resume, clear and compact) and UserPromptSubmit `additionalContext` to tell the model the lookup exists. Keep it short, since it becomes carried prompt.
- To make the strong model use the scout instead of reading, a PreToolUse hook on `^Bash$` can deny or rewrite read and search commands. Treat this as a guardrail, not enforcement: shell reads take many forms and some shell paths may skip the hook [uncertain]. Measure re-reading from the rollout logs.
- Do not rely on PostToolUse to shrink shell output. Return compact results from the MCP tool, or rewrite the command in PreToolUse, and set `tool_output_token_limit` as a backstop.
- For restarts, use a new session or clear, with the note injected by SessionStart; `compact_prompt` can shape Codex's own compaction. Do not expect PreCompact to return the note.
- For the built-in-helper rival, pin the explorer role or `default_subagent_model` to the cheapest OpenAI model. State that this is not the same as a Haiku scout.
- For paid Codex tests, take token counts from `codex exec --json` usage, including cache writes. Pin the CLI version, approval settings, sandbox and config, and count any subagent or auto-review calls separately.
- Treat rollout files as private and version-dependent: parse them tolerantly, record the CLI version, and redact secrets before anything reaches a scout prompt.
- Do not do important writes in SessionEnd. Write entries when the scout returns.
- Mark as unverified in the spec anything that rests on developers.openai.com pages, and check the official hooks page before any Codex build phase.

**current version:** 0.180.0

**api surface**
- `mcp_servers.<name>` in ~/.codex/config.toml: command, args, env or url, bearer_token_env_var, startup_timeout_sec, tool_timeout_sec, enabled_tools, default_tools_approval_mode, required
- `codex mcp` to manage MCP server entries
- Hooks in hooks.json or a `[hooks]` table per config layer: matcher groups with command or mcp_tool handlers, timeout, async (command only), onFailure
- Hook events: SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PreCompact, PostCompact, SubagentStart, SubagentStop, Stop
- Hook outputs: hookSpecificOutput.additionalContext, PreToolUse permissionDecision deny and updatedInput, PostToolUse updatedMCPToolOutput
- AGENTS.md and AGENTS.override.md, limited by project_doc_max_bytes
- `[agents]`: default_subagent_model, default_subagent_reasoning_effort, and role tables with config_file and description
- model, model_providers, model_auto_compact_token_limit, compact_prompt, tool_output_token_limit
- `codex exec --json --output-schema <file> -o <file> --model <m> --profile <name> --sandbox <policy> --ephemeral --ignore-user-config`
- `codex exec resume` and `codex exec fork`
- Session rollout JSONL under <CODEX_HOME>/sessions/YYYY/MM/DD/
- MCP tool naming in hooks as mcp__<server>__<tool> [uncertain: seen only in search summaries of the official hooks page]

**pitfalls**
- `wire_api = "chat"` is now rejected. Removal is confirmed in the 0.180.0 source; the timing (deprecated December 2025, removed about February 2026 in 0.95.0) is [uncertain].
- Legacy `profile = "name"` in config.toml is no longer supported; use `--profile name` with `name.config.toml`.
- `experimental_thread_store_endpoint` is no longer supported and must be removed from config.toml.
- Custom prompts were deprecated in January 2026 in favour of skills, and reportedly removed from the CLI in 0.118.0 [uncertain].
- There is no `mcp-server` subcommand in the part of the 0.180.0 CLI source that was read; the file was not read to the end. Its removal in favour of the app server is [uncertain].
- Untrusted or modified hooks do not run, so a measured run can silently lack the layer. Check hook trust before each test.
- A failing hook lets the action continue by default. A check that must block needs `onFailure: block` on a synchronous hook.
- Tool hooks are not a complete enforcement boundary: some shell and hosted-tool paths may not reach PreToolUse [uncertain: from search summaries of official and third-party pages].
- When several PreToolUse hooks rewrite input, the one that finishes last wins, and any block discards the rewrite.
- Defining hooks in both hooks.json and config.toml in the same layer triggers a warning.
- SessionEnd hooks have a 1 s default and 3 s maximum, too short for scout calls or slow writes.
- Untrusted projects load no AGENTS.md, and project config is likewise skipped [uncertain for project config]. The AGENTS.md byte budget truncates.
- 0.180.0 reportedly turns on automatic approval review by default for eligible workspace-write sessions, which could add model calls to measured cost [uncertain: search summary only].
- 0.180.0 reportedly adds `--effort` to `codex exec` [uncertain: not seen in the flag files read].
- The hook event list and config keys change often; pin the CLI version and use `--strict-config` in tests.

*As of: 2026-12-25; Codex CLI 0.180.0 (tag rust-v0.180.0). README.md and docs/config.md were read from the main branch.*

**Sources**
- [openai/codex README](https://raw.githubusercontent.com/openai/codex/main/README.md) (official-docs) -- "npm install -g @openai/codex"
- [openai/codex docs/config.md](https://raw.githubusercontent.com/openai/codex/main/docs/config.md) (official-docs) -- "top-level `allow_managed_hooks_only = true`"
- [npm registry: @openai/codex latest](https://registry.npmjs.org/@openai/codex/latest) (other) -- "0.180.0; Apache-2.0"
- [PyPI: openai-codex-cli-bin 0.180.0](https://pypi.org/pypi/openai-codex-cli-bin/0.180.0/json) (other) -- "2026-12-23T01:57:40.198944Z"
- [config.schema.json](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/core/config.schema.json) (repo) -- "Token usage threshold triggering auto-compaction of conversation history."
- [core/src/config/mod.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/core/src/config/mod.rs) (repo) -- "Token budget applied when storing tool/function outputs in the context manager."
- [hooks engine discovery.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/hooks/src/engine/discovery.rs) (repo) -- "prompt hooks are not supported yet"
- [hooks pre_tool_use.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/hooks/src/events/pre_tool_use.rs) (repo) -- "PreToolUse hook returned unsupported permissionDecision:ask"
- [PreToolUse input schema](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/hooks/schema/generated/pre-tool-use.command.input.schema.json) (repo) -- "The outer shell hook's tool_use_id when Codex intercepts an apply_patch command."
- [PostToolUse output schema](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/hooks/schema/generated/post-tool-use.command.output.schema.json) (repo) -- "updatedMCPToolOutput"
- [SessionStart input schema](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/hooks/schema/generated/session-start.command.input.schema.json) (repo) -- "startup, resume, clear, compact, fork"
- [SessionStart output schema](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/hooks/schema/generated/session-start.command.output.schema.json) (repo) -- "additionalContext"
- [PreCompact output schema](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/hooks/schema/generated/pre-compact.command.output.schema.json) (repo) -- "continue, stopReason, suppressOutput, systemMessage"
- [UserPromptSubmit output schema](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/hooks/schema/generated/user-prompt-submit.command.output.schema.json) (repo) -- "additionalContext"
- [tools/hook_names.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/core/src/tools/hook_names.rs) (repo) -- "historically used for shell-like tools"
- [config/src/mcp_types.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/config/src/mcp_types.rs) (repo) -- "When `true`, `codex exec` exits with an error if this MCP server fails to initialize."
- [model-provider-info/src/lib.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/model-provider-info/src/lib.rs) (repo) -- "`wire_api = "chat"` is no longer supported."
- [exec/src/exec_events.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/exec/src/exec_events.rs) (repo) -- "cache_write_input_tokens"
- [exec/src/cli.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/exec/src/cli.rs) (repo) -- "Print events to stdout as JSONL."
- [utils/cli/src/shared_options.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/utils/cli/src/shared_options.rs) (repo) -- "Runs enabled hooks for this invocation without persisted hook trust."
- [cli/src/main.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/cli/src/main.rs) (repo) -- "Manages external MCP servers"
- [core/src/agent/role.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/core/src/agent/role.rs) (repo) -- "unknown agent_type '{role_name}'"
- [core/src/agents_md.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/core/src/agents_md.rs) (repo) -- "Preferred local override for AGENTS.md instructions."
- [rollout/src/recorder.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/rollout/src/recorder.rs) (repo) -- "rollout-2025-05-07T17-24-21-5973b6c0-94b8-487b-a530-2aeb6098ae0e.jsonl"
- [core/src/client.rs](https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/core/src/client.rs) (repo) -- "store: false,"


### Official documentation: Google Gemini API
*Find the OFFICIAL documentation for "Google Gemini API": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

The stable Gemini Developer API version is v1, and the current official Python SDK is google-genai 3.12.0 (2026-12-18), installed with pip install google-genai and used with an API key. This build needs generation with structured output and function calling, token counting and cache usage figures; explicit caches also need v1beta, because SDK 3.x defaults to v1, which does not offer them. On price, Gemini 2.5 Flash-Lite ($0.10 input, $0.40 output, $0.01 cached per million on Google Cloud's page) is within the Claude Haiku 5.5 price ceiling, while 3.1 and 3.5 Flash-Lite cost more than Haiku 5.5. The main Gemini API docs site (ai.google.dev) could not be opened, so this rests on Google's SDK package page, SDK changelog, JS SDK README and Google Cloud pricing page.

**Key findings**
- Python SDK: google-genai 3.12.0, released 2026-12-18; needs Python 3.11 or later; install with pip install google-genai or uv pip install google-genai.
- JavaScript SDK: package @google/genai, installed with npm install @google/genai; the README asks for Node.js 22 or later. The current JS version number was not obtained [uncertain].
- Since SDK 3.0.0 (2026-11-06) the Python client defaults to v1 for the Gemini Developer API (previously v1beta). Context caching (client.caches) and the Live API are not available on v1. The enterprise (Google Cloud) backend defaults to v1beta1.
- Interactions API (client.interactions.create) is recommended for new code; models.generate_content is described as legacy but still supported. Multi-turn state is either resent by the client or kept server-side through previous_interaction_id.
- Implicit caching works on a repeated prefix (system instruction, tools, start of input), is best effort, and reports usage.total_cached_tokens on Interactions responses.
- Explicit caching: client.caches.create(...) with a TTL such as '3600s', then pass the cache name as cached_content to generate_content.
- Google Cloud Standard price per 1M tokens (input / output / cached read), global: Gemini 2.5 Flash-Lite $0.10 / $0.40 / $0.01; 3.1 Flash-Lite $0.25 / $1.50 / $0.025; 3.5 Flash-Lite $0.30 / $2.50 / $0.03. Output includes reasoning tokens.
- Explicit cache storage on the same page is $1.00 per 1M tokens per hour for the Flash-Lite and Flash models and $4.50 for Gemini 2.5 Pro and 3.1 Pro. The storage table lists no Gemini 4 model.
- Gemini 3.6/3.7/3.8 Flash is $0.75 / $3.75 / $0.075 through 2026-12-31 and $1.50 / $7.50 / $0.15 from 2027-01-01. Gemini 3.1 Pro Preview is $2 / $12 / $0.20 up to 200K input tokens and $4 / $18 / $0.40 above.
- Gemini 4 Standard global (input / output / cache read): Carbon and Argon $4 / $20 / $0.20 from 2026-12-01; Hydrogen $1.50 / $7.50 / $0.075; Neon $3 / $15 / $0.15.
- Cache-write pricing for Gemini 4 starts 2027-01-12. The page shows Hydrogen $1.875, Neon $3.75 and Titanium $7.50 per 1M (1.25 times input), and N/A in the write column for Carbon and Argon.
- SDK 3.9.0 (2026-12-09) added a request-level cache_control setting with mode = off.
- Minimum prompt size for a cache discount is reported as 4,096 tokens on Gemini 3 and 4 and 2,048 on Gemini 2.5; this comes from search excerpts of pages that could not be opened [uncertain].
- Gemini 4 is reported to support implicit caching only (no explicit client.caches), with a default minimum cache lifetime of 5 minutes tied to the 2027-01-12 change [uncertain].
- Passing a Python function as a tool makes the SDK call it automatically by default, with a default maximum of 10 remote calls; this can be turned off with AutomaticFunctionCallingConfig.

**Recommendations**
- Keep the layer, the checks and the keys in your own code, and put Gemini behind a thin provider adapter: one call with a schema, a usage record, and an optional cache feature.
- Pin the SDK version exactly and record it with every replay. The package page suggests < 3.0.0 to avoid surprises; if you use 3.x, set api_version explicitly.
- If explicit caching is used, set http_options=types.HttpOptions(api_version='v1beta'). As a fallback where it is absent (v1, and reportedly Gemini 4 [uncertain]), rely on a stable prompt prefix with implicit caching.
- Price the scout with no cache discount unless the recorded usage shows one. Scout prompts below the minimum size get none [uncertain on the exact minimum], and implicit hits can be 0 even above it.
- For a Gemini scout within the brief's price ceiling, use gemini-2.5-flash-lite (exact model ID [uncertain]), and confirm that it is still served on your endpoint before any paid test. Treat 3.1 and 3.5 Flash-Lite as above the ceiling.
- Ask for the scout's answer as structured JSON (response_format with a schema), then validate it in plain code against the real files. A schema constrains the shape, not the truth of line ranges or hashes.
- Run tool calls in your own loop with automatic function calling turned off, so your code can enforce step limits, path checks and symlink rules.
- Set store=False and resend history yourself when nothing should be kept on Google's side. Re-send tools, system_instruction and generation_config on every turn when using previous_interaction_id.
- Return model steps, including thought signatures, byte for byte and unchanged when continuing a function-calling turn [uncertain].
- In the cost script, read prices from a dated table with per-model cached-read, write and storage fields. Leave out the 50% promotional credits, and apply the 2027-01-01 Flash and 2027-01-12 Gemini 4 changes by date.
- For Gemini 4 one-off prompts after 2027-01-12, consider cache_control mode off to avoid the write surcharge; check the exact syntax first [uncertain].
- Do not use free-tier keys on private code, since free-tier content may be used to improve Google's products [uncertain].

**current version:** Gemini Developer API v1 (v1beta still selectable); Python SDK google-genai 3.12.0, released 2026-12-18

**api surface**
- pip install google-genai
- client = genai.Client(api_key=...) for the Developer API, or genai.Client(enterprise=True, project=..., location=...) for Google Cloud
- types.HttpOptions(api_version='v1' | 'v1beta' | 'v1alpha'), or the GOOGLE_GENAI_API_VERSION environment variable
- client.interactions.create(model=..., input=..., store=False, previous_interaction_id=..., tools=..., system_instruction=..., generation_config=..., response_format=...)
- Function calling: read function_call steps and reply with function_result items; answer all calls from one turn together
- generation_config thinking_level (for example 'low' or 'high')
- client.models.generate_content(...) (legacy but supported; the route for cached_content)
- client.models.count_tokens(model=..., contents=...), and local_tokenizer.LocalTokenizer(model_name=...) for offline counts
- client.caches.create(model=..., config with contents, system_instruction, display_name, ttl='3600s') and client.caches.get(name=...); requires v1beta on the Developer API
- Usage field interaction.usage.total_cached_tokens; on generate_content the field is usage_metadata.cached_content_token_count [uncertain]
- cache_control (mode = off) on requests, SDK 3.9.0 or later
- errors.APIError with e.code and e.message
- OpenAI-compatible base URL https://generativelanguage.googleapis.com/v1beta/openai/ for provider-neutral clients [uncertain]

**pitfalls**
- SDK 3.0.0 (2026-11-06): default Developer API version moved from v1beta to v1, so client.caches fails unless v1beta is selected. Some models and the -latest aliases exist only on v1beta.
- SDK 3.0.0: httpx2 replaced httpx as the default HTTP client, and httpx is no longer installed by default.
- SDK 2.0.0 (2026-05-07): breaking changes to the Interactions API only (event names, steps, response_format); generate_content was unaffected.
- SDK 1.0.0 (2025-02-05) and the 0.x releases of late 2024 and early 2025 had breaking changes, for example files.upload renaming path to file.
- Gemini 3 and later return HTTP 400 if a required thought signature is missing or altered in the current function-calling turn; the OpenAI-compatible path carries it in extra_content [uncertain].
- thinking_level replaces thinking_budget, and sampling parameters and prefilled model turns are removed on newer models [uncertain].
- From 2026-12-01, requests to gemini-2.5-pro are reportedly routed to gemini-3.8-flash and gemini-2.5-flash to gemini-3.5-flash-lite, billed at the new model's rates. Record the model that actually served each call [uncertain].
- gemini-2.0-flash and 2.0-flash-lite were reportedly shut down on 2026-06-01, and Google Cloud reportedly set 2026-10-20 as the retirement date for the 2.5 models there, although its pricing page still lists 2.5 Flash-Lite [uncertain].
- Price changes are close: Gemini 3.6 to 3.8 Flash doubles on 2027-01-01, and Gemini 4 cache writes are charged from 2027-01-12.
- The prices here are from Google Cloud's page, not the Gemini Developer API price page on ai.google.dev, which could not be opened; check the two match before relying on them [uncertain].
- Explicit caches add an hourly storage charge, so a cache that is read rarely can cost more than it saves.
- On Gemini 2.5 models, the page charges all tokens at long-context rates when input exceeds 200K; the listed 2.5 Flash-Lite rates are the same on both sides of that line.

*As of: 2026-12-25; google-genai 3.12.0 (2026-12-18); Google Cloud pricing page as read on 2026-12-25*

**Sources**
- [google-genai (official Google Gen AI Python SDK package page and documentation)](https://pypi.org/project/google-genai/) (official-docs) -- "Implicit caching is best effort, so the first call (and sometimes later ones) reports 0."
- [Google Cloud: generative AI pricing (Gemini models)](https://cloud.google.com/vertex-ai/generative-ai/pricing) (official-docs) -- "Pricing for cache write effective January 12, 2027"
- [googleapis/python-genai CHANGELOG](https://raw.githubusercontent.com/googleapis/python-genai/main/CHANGELOG.md) (repo) -- "The Live API and context caching (`caches`) are not available on `v1`."
- [googleapis/js-genai README](https://raw.githubusercontent.com/googleapis/js-genai/main/README.md) (repo) -- "pin the SDK version to `< 3.0.0`"


### Official documentation: Gemini CLI
*Find the OFFICIAL documentation for "Gemini CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

Gemini CLI is at 0.74.1 (npm `latest`); the official changelog page lists v0.74.0, dated 2026-12-15. Since 2026-06-18, free and Google AI Pro/Ultra users have been moved to Antigravity CLI, so Gemini CLI now serves Code Assist Standard/Enterprise licences and, per its README, legacy paid API or Vertex keys. For this build, connect it second, after Claude Code, using an MCP server for keyed lookup and the scout, hooks for checking, narrowing and restart, and an extension to package both. I found no documented way to run a non-Gemini model as a native subagent, so a Claude Haiku scout would have to be called from inside the MCP server or a hook script [uncertain].

**Key findings**
- Version: npm `@google/gemini-cli` latest is 0.74.1, with `engines.node >=20` and no deprecation field. The changelog page says 'Latest stable release: v0.74.0', released 2026-12-15. Stable, preview and nightly channels exist; stable is weekly.
- Availability: the README says free individual and Google AI Pro/Ultra access moved to Antigravity CLI on 2026-06-18. It also says Gemini CLI is not tuned for the Gemini 4 series or later.
- Install: `npm install -g @google/gemini-cli`, `npx @google/gemini-cli`, Homebrew, MacPorts, or conda plus npm. The install page lists macOS 15+, Windows 11 24H2+ or Ubuntu 20.04+, and Node 20+.
- MCP: servers go in `mcpServers` in settings.json (`command`, `url` for SSE, or `httpUrl`), or are added with `gemini mcp add`. Tools are named `mcp_{serverName}_{toolName}`. Default timeouts are 60 s to connect and 10 min per tool call.
- Hooks are on by default and only of type `command`, with JSON on stdin and stdout and a default timeout of 60000 ms. Events: BeforeTool, AfterTool, BeforeAgent, AfterAgent, BeforeModel, BeforeToolSelection, AfterModel, SessionStart, SessionEnd, Notification, PreCompress.
- AfterTool can hide the real output (`decision: deny` with a `reason`), append `additionalContext`, or issue a `tailToolCallRequest` whose result replaces the original. BeforeTool can deny a call or override its arguments.
- Restart: AfterAgent `hookSpecificOutput.clearContext: true` clears model history but keeps the UI display. SessionStart (`startup`, `resume`, `clear`) can inject `additionalContext`. PreCompress cannot block or modify compression, and SessionStart does not fire on compression.
- Compression: `model.compressionThreshold` defaults to 0.5 of context use, and `/compress` runs it manually. `tools.truncateToolOutputThreshold` defaults to 40000 characters.
- Subagents are Markdown files with YAML frontmatter in `.gemini/agents/` or `~/.gemini/agents/`. Defaults: `model: inherit`, `max_turns: 30`, `timeout_mins: 10`. They run in a separate context and cannot call other subagents.
- A built-in explorer, `codebase_investigator`, already exists. Its source picks a Flash-class Gemini model (preview Flash when the main model is modern), uses read-only tools, and returns findings, an exploration trace and relevant files with key symbols. Limits are 50 turns and 10 minutes. This is the Gemini CLI form of the 'built-in helper' rival, and it should not be rebuilt.
- Token caching is available to Gemini API key users and Vertex AI users with a project and location. It is not available to OAuth users on Google personal or enterprise accounts.
- Measurement: `-p` with `-o stream-json` ends in a result event with `input_tokens`, `output_tokens`, `cached`, `input`, `tool_calls` and a per-model breakdown. Exit codes are 0, 1, 42 (input error) and 53 (turn limit).
- Telemetry can write to a local `outfile`, and `gemini_cli.api_response` carries `cached_content_token_count`. The telemetry page defines no subagent attribute on API events; agent start and finish logs carry `agent_name`.
- Policy engine: TOML `[[rule]]` with allow, deny or ask_user, plus an optional `subagent` field. A global deny rule removes the tool from the model's view. Workspace-level policies currently have no effect; user and admin policies work.
- Built-in tool names relevant here: `read_file`, `read_many_files`, `grep_search` (legacy `search_file_content`), `glob`, `list_directory`, `replace`, `write_file`, `run_shell_command`.
- Extensions (`gemini-extension.json`, installed with `gemini extensions install <url or path>`) can bundle MCP servers, hooks (`hooks/hooks.json`), skills, commands, policies, a context file and subagents (preview).
- The planner's research time range arrived truncated. I treated it as 2024 to December 2026; the facts here are current as of 2026-12-25.

**Recommendations**
- Connect Gemini CLI through one extension that bundles an MCP server (lookup by key, question match, scout call), hooks and a context file of a few lines. Do not list keys in GEMINI.md.
- Run the cheap scout inside the MCP server, calling whichever provider is configured, so it does not depend on the host's subagent model support. Pass its API key explicitly in the server's `env` as `$VAR`, because inherited secrets are redacted.
- Make the scout used instead of reading with an AfterTool or BeforeTool hook on `read_file`, `grep_search` and `glob`, or an AfterTool output replacement. Do not globally deny `read_file`; the agent still needs to read lines before editing. Count reads that follow a lookup to measure reading again.
- Run all code checks on the scout's answer (hashes, line ranges, path containment) inside the MCP server before it returns. Treat hooks as a second line only.
- Offer restart through AfterAgent `clearContext` plus a note re-injected by BeforeAgent `additionalContext`, with `/clear` and SessionStart as the manual path. Do not rely on PreCompress to control what compression keeps. Verify the clearContext path in a test before pricing it.
- Mark `codebase_investigator` as the built-in explorer rival and leave it enabled for that arm. Disable it through `agents.overrides` in the build's arm so the two do not overlap.
- For paid tests use API key or Vertex authentication, so caching exists. Record `-o stream-json` stats per model, and add the external scout's own token cost, which Gemini CLI's stats will not include [uncertain].
- Price Gemini runs from Google's own price page. The Claude prices in the brief do not apply to a Gemini main model, and Gemini caching rules need their own row.
- Do not promise a connection for individual free or Pro/Ultra users. List Antigravity CLI as a separate extension point, marked not verified.
- Put enforcement policies in the user, admin or extension tier, not in the workspace `.gemini/policies`. Require folder trust, and tell the user plainly that project hooks run with their privileges.
- Pin the tested CLI version and rerun a hook smoke test on upgrade, since stable ships weekly.

**current version:** 0.74.1 (npm `latest`, checked 2026-12-25); the official changelog page still headlines v0.74.0, released 2026-12-15

**api surface**
- Install: `npm install -g @google/gemini-cli`
- `gemini extensions install <github-url|path>` with a `gemini-extension.json` manifest (`name`, `version`, `mcpServers`, `contextFileName`, `excludeTools`, `settings`) and `hooks/hooks.json`; variables `${extensionPath}`, `${workspacePath}`
- `gemini mcp add [-s user|project] [-t stdio|sse|http] <name> <commandOrUrl> [args...]`; settings `mcpServers.<name>.{command,args,env,cwd,url,httpUrl,timeout,trust,includeTools,excludeTools}`
- MCP tool names `mcp_{serverName}_{toolName}`; avoid underscores in the server name
- Hooks: `BeforeTool`, `AfterTool`, `BeforeAgent`, `AfterAgent`, `SessionStart`, `SessionEnd`, `PreCompress`; base input `session_id`, `transcript_path`, `cwd`, `hook_event_name`, `timestamp`; exit 0 parses JSON, exit 2 blocks
- Hook outputs: `decision`/`reason`, `hookSpecificOutput.additionalContext`, `hookSpecificOutput.tool_input`, `hookSpecificOutput.tailToolCallRequest`, `hookSpecificOutput.clearContext`
- Settings: `model.name`, `model.compressionThreshold`, `tools.truncateToolOutputThreshold`, `agents.overrides`, `experimental.enableAgents`, `hooksConfig.enabled`, `telemetry.{enabled,target,outfile}`, `general.sessionRetention`
- Policies: `[[rule]]` TOML with `toolName`, `decision`, `priority`, `subagent`, `argsPattern`, in `~/.gemini/policies/`
- Measurement and replay: `gemini -p <prompt> -o stream-json`, `-m <model>`, `--resume`, `--skip-trust`; `/stats`, `/compress`, `/clear`

**pitfalls**
- 2026-06-18: free and Google AI Pro/Ultra access moved to Antigravity CLI. A plan assuming ordinary individual users can run Gemini CLI is out of date.
- OAuth sign-in, including enterprise Code Assist licences, gets no token caching, so cached-price savings assumptions do not hold there.
- v0.24.0 (2026-01-14): folder trust defaults to untrusted. v0.59.0 (2026-09-08): workspace trust is fail-closed and `mcpServers` are filtered in restricted mode. Headless runs in untrusted folders fail unless `--skip-trust` or `GEMINI_CLI_TRUST_WORKSPACE=true` is set.
- `--allowed-tools` was deprecated in v0.30.0 (2026-02-25) in favour of the policy engine. `--all-files` and the `--telemetry-*` flags were removed in v0.11.0 (2025-10-20).
- v0.74.0 (2026-12-15): proxy and TLS variables can no longer be overridden by workspace `.env`, and the default sandbox image omits global npm/npx.
- Workspace `.gemini/policies` files currently have no effect.
- MCP servers do not inherit sensitive environment variables; a scout server expecting an inherited API key will fail unless the key is listed in `env`.
- Hook stdout must be only the final JSON. A changed project hook command is treated as a new untrusted hook.
- Session retention is on by default with `maxAge` 30d, so recorded sessions meant for free replays should be copied out before they are deleted.
- The default compression threshold of 0.5 can rewrite history halfway through the context window, which changes the cached prefix and affects replays [uncertain: the effect on caching is my inference].
- Hook input to BeforeModel/AfterModel is a simplified model that drops non-text parts, and its usage field gives only a total token count. Use stream-json or telemetry for cached tokens.
- [uncertain] An issue report (#30005, seen only in a search result; GitHub returned 403) says BeforeTool/AfterTool do not run for tools called over ACP. Another (#27712) says AfterAgent and AfterTool did not fire in some versions. Test hooks before relying on them.
- [uncertain] No page I opened says whether tool hooks fire for calls made inside subagents.
- [uncertain] The official docs site geminicli.com and Google's developer blog announcement could not be opened (proxy refused). The docs cited here are the same project's files on the main branch, read through a summarising fetch tool, so short quotes marked as summaries are not verbatim.

*As of: 2026-12-25; npm latest 0.74.1; official changelog page v0.74.0 (2026-12-15); docs read from the repository's main branch, which may be ahead of the stable release*

**Sources**
- [Gemini CLI README (official repository)](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/README.md) (official-docs) -- "Free individual access and Google AI Pro / Ultra (Google One) moved to Antigravity CLI on June 18, 2026"
- [Latest stable release changelog](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/changelogs/latest.md) (official-docs) -- "Latest stable release: v0.74.0 ... Released: December 15, 2026"
- [npm registry: @google/gemini-cli latest](https://registry.npmjs.org/@google/gemini-cli/latest) (other) -- "version 0.74.1; engines.node >=20"
- [Release notes index](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/changelogs/index.md) (official-docs) -- "v0.30.0: --allowed-tools deprecated in favor of the policy engine (summary of entry)"
- [Installation](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/get-started/installation.mdx) (official-docs) -- "Node.js 20.0.0 or later; stable published weekly (extracted summary)"
- [Hooks reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/hooks/reference.md) (official-docs) -- "If `true`, clears conversation history (LLM memory) while preserving UI display."
- [Hooks overview](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/hooks/index.md) (official-docs) -- "Hooks execute arbitrary code with your user privileges."
- [Subagents](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/core/subagents.md) (official-docs) -- "Specific model to use (for example, `gemini-3-preview`). Defaults to `inherit` (uses the main session model)."
- [codebase_investigator source](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/packages/core/src/agents/codebase-investigator.ts) (repo) -- "PREVIEW_GEMINI_FLASH_MODEL; maxTurns 50; maxTimeMinutes 10"
- [MCP servers](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/tools/mcp-server.md) (official-docs) -- "By default, the CLI redacts sensitive environment variables from the base environment (inherited from the host process)."
- [Extensions reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/extensions/reference.md) (official-docs) -- "gemini extensions install <source> accepts a GitHub URL or a local path"
- [Policy engine](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/policy-engine.md) (official-docs) -- "Defining policies in a workspace's `.gemini/policies` directory will not have any effect."
- [Configuration reference (first 100,000 characters and part of the rest)](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/configuration.md) (official-docs) -- "model.compressionThreshold default 0.5; tools.truncateToolOutputThreshold default 40000"
- [Token caching](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/token-caching.md) (official-docs) -- "It isn't available to OAuth users signed in with Google Personal or Enterprise accounts"
- [Headless mode](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/headless.md) (official-docs) -- "result: Final outcome with aggregated statistics and per-model token usage breakdowns"
- [Output types source](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/packages/core/src/output/types.ts) (repo) -- "interface ModelStreamStats { total_tokens; input_tokens; output_tokens; cached; input }"
- [Telemetry](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/telemetry.md) (official-docs) -- "cached_content_token_count"
- [Commands reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/commands.md) (official-docs) -- "/compress: Replaces the chat context with a summary"
- [Tools reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/tools.md) (official-docs) -- "grep_search (legacy alias: search_file_content)"
- [CLI reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/cli-reference.md) (official-docs) -- "--output-format / -o: text, json, or stream-json"
- [Trusted folders](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/trusted-folders.md) (official-docs) -- "MCP servers: The CLI does not connect to any (in untrusted folders)"
- [Model routing](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/model-routing.md) (official-docs) -- "gemini-2.5-flash-lite, then gemini-2.5-flash, then gemini-2.5-pro (internal utility calls)"


### Official documentation: Amazon Bedrock
*Find the OFFICIAL documentation for "Amazon Bedrock": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

Amazon Bedrock is a managed service with no single version number. This build would use Claude through InvokeModel on `bedrock-runtime`, which serves Opus 5.6, Sonnet 5.6 and Haiku 5.5 through inference-profile IDs, with explicit prompt-cache breakpoints only. AWS's own documentation could not be opened (the proxy refused the connection), so the official pages cited here are Anthropic's Claude Platform and Claude Code docs about Bedrock, and AWS-only limits and Bedrock list prices remain unverified. The main traps for cost work are that Claude Code's `haiku` alias on Bedrock means Haiku 4.5, regional profiles cost 10% more than `global.`, and the cache lasts 5 minutes by default.

**Key findings**
- Two endpoints exist. `bedrock-runtime` uses InvokeModel and Converse with AWS event-stream encoding. `bedrock-mantle` serves the Messages API at https://bedrock-mantle.{region}.api.aws/anthropic/v1/messages with SSE.
- The Mantle model table lists Opus 5.5, Sonnet 5.5 and Haiku 5.5, but not Opus 5.6 or Sonnet 5.6. The page says to check `bedrock-runtime` for unlisted models.
- `bedrock-runtime` base IDs are anthropic.claude-opus-5-6, anthropic.claude-sonnet-5-6 and anthropic.claude-haiku-5-5. Opus 5.6 and Sonnet 5.6 take only the `global.` and `us.` prefixes. Haiku 5.5 takes `global.`, `us.`, `eu.`, `jp.` and `au.`.
- In most AWS regions, a base model ID without a prefix fails with HTTP 400.
- Regional (CRIS) endpoints carry a 10% premium over `global.` on Claude 4.5 and later models outside GovCloud.
- Anthropic's first-party list prices match the brief (input / output / cached read / 1h write, $ per MTok): Opus 5.6 4/20/0.20/8, Sonnet 5.6 2/10/0.10/4, Haiku 5.5 0.10/0.50/0.01/0.20. Haiku 5.5 is five times higher above 100,000 prompt tokens. The 5-minute write prices are 5, 2.50 and 0.125.
- The Haiku 5.5 threshold counts all input tokens, including cache reads and writes, and is applied per request.
- Anthropic says Bedrock has independent regional pricing and points to AWS's price page. That page was not opened, so whether Bedrock `global.` prices equal the figures above is [uncertain].
- Prompt caching is supported on both endpoints. Automatic (top-level `cache_control`) caching is not supported on `bedrock-runtime` and returns 400, so explicit breakpoints are required.
- Up to 4 cache breakpoints per prompt. The system checks at most 20 positions back from each breakpoint. TTL is 5 minutes by default, or 1 hour with `"ttl":"1h"`.
- Anthropic's general minimum cacheable prefix is 512 tokens for Opus 5.6, Sonnet 5.6 and Haiku 5.5, and 4,096 for Haiku 4.5. It defers to AWS docs for Bedrock minimums, so the Bedrock values are [uncertain].
- On Bedrock, prompt caches are isolated by organization only, not by workspace. Caches are per model, so changing model re-reads the whole history uncached.
- Claude Code is enabled with CLAUDE_CODE_USE_BEDROCK=1 plus AWS credentials and region, or through `/setup-bedrock`. Mantle uses CLAUDE_CODE_USE_MANTLE=1.
- On Bedrock, Claude Code's aliases are opus = Opus 5.6, sonnet = Sonnet 5.6, haiku = Haiku 4.5. On the Invoke API the default small/fast (background) model is Sonnet 5.6.
- Claude Code defaults to the 5-minute TTL on cloud providers, for both the main conversation and subagents. Its subagents keep a cache separate from the parent, and the parent's cache is unaffected.
- `bedrock-runtime` does not support server-side tools (code execution, web search, web fetch, advisor), URL or Files API inputs, the MCP connector or programmatic tool calling. Request payloads are limited to 20 MB.
- Compaction on demand (beta `compact-2026-09-04`) is available on supported models through InvokeModel, not Converse.
- Claude 4.7 and later use a newer tokenizer that produces about 30% more tokens for the same text than earlier models.
- The 1-hour TTL was announced for Bedrock on 26 January 2026 for Sonnet 4.5, Haiku 4.5 and Opus 4.5 [uncertain: seen only in a search result].
- Opus 5.6 and Sonnet 5.6 launched on Bedrock on 21 December 2026 [uncertain: seen only in a search result].

**Recommendations**
- Treat Bedrock as one provider adapter. Use InvokeModel / InvokeModelWithResponseStream on `bedrock-runtime`, since that is where Opus 5.6 is listed, and it offers explicit `cache_control`, compaction on demand and mid-conversation system messages.
- Pin full IDs and do not rely on aliases: ANTHROPIC_DEFAULT_OPUS_MODEL=global.anthropic.claude-opus-5-6 and ANTHROPIC_DEFAULT_HAIKU_MODEL=global.anthropic.claude-haiku-5-5. Without the second, a `haiku` scout runs Haiku 4.5 at $1/$5 instead of $0.10/$0.50.
- Use `global.` profiles where data residency allows (ANTHROPIC_BEDROCK_REGION_PREFIX=global). Otherwise multiply every Bedrock cost in the script by 1.1 and name that assumption.
- Keep Bedrock prices as separate inputs in the cost script, marked unverified until someone checks https://aws.amazon.com/bedrock/pricing/ and records the date.
- Keep each scout request at or below 100,000 prompt tokens, enforced by plain code.
- For caching, set breakpoints explicitly. Price both TTLs per conversation and request 1 hour only when the expected gaps justify the double-price write. In Claude Code use `promptCacheTtl`, `subagentPromptCacheTtl` or ENABLE_PROMPT_CACHING_1H=1.
- In paid tests on Bedrock, record the served model and `usage.cache_read_input_tokens`, `cache_creation_input_tokens` and `input_tokens`. Set CLAUDE_CODE_DISABLE_MODEL_ACCESS_FALLBACK=1 and remove any fallback chain so a run cannot silently change model.
- Do not depend on server-side tools, automatic caching or the Files API. The scout and index layer should run client-side, which also works with other providers.
- State in the privacy section that Opus 5.6 on Bedrock retains prompts and responses unless the account is confirmed for zero data retention. Give Opus 5.5 as the fallback.
- Before build, someone with access should read AWS's prompt-caching guide and the model cards to confirm minimums, TTL support and any TTL ordering rule.

**current version:** Managed service with no product version. InvokeModel bodies use `anthropic_version: "bedrock-2023-05-31"` in the current examples, including with Opus 5.6. The newest Claude API version is 2026-10-21, available on Bedrock for Claude 4.7 and later. Python packages at time of check: anthropic 2.25.0 and boto3 1.45.8.

**api surface**
- InvokeModel: POST https://bedrock-runtime.{region}.amazonaws.com/model/{inferenceProfileId}/invoke, SigV4 service `bedrock` or AWS_BEARER_TOKEN_BEDROCK
- InvokeModelWithResponseStream (binary `application/vnd.amazon.eventstream`), used by Claude Code
- Request body: anthropic_version, anthropic_beta (betas go in the body, not a header), max_tokens, system, tools, messages
- Cache breakpoint: "cache_control": {"type": "ephemeral", "ttl": "1h"}, with ttl omitted for 5 minutes
- Converse API equivalent, a `cachePoint` block with optional ttl [uncertain: not read in official docs]
- Usage fields: input_tokens, cache_read_input_tokens, cache_creation_input_tokens, cache_creation.ephemeral_5m_input_tokens / ephemeral_1h_input_tokens
- Python: boto3.client("bedrock-runtime").invoke_model(modelId=..., body=...) or anthropic.AnthropicBedrock(aws_region=...) from `anthropic[bedrock]`
- Mantle alternative: anthropic.AnthropicBedrockMantle, POST /anthropic/v1/messages, IAM bedrock-mantle:CreateInference
- IAM for Claude Code: bedrock:InvokeModel, bedrock:InvokeModelWithResponseStream, bedrock:ListInferenceProfiles, bedrock:GetInferenceProfile, plus aws-marketplace:ViewSubscriptions and Subscribe
- Claude Code env: CLAUDE_CODE_USE_BEDROCK=1, AWS_REGION, ANTHROPIC_MODEL, ANTHROPIC_DEFAULT_{OPUS,SONNET,HAIKU}_MODEL, ANTHROPIC_BEDROCK_REGION_PREFIX, ENABLE_PROMPT_CACHING_1H, DISABLE_PROMPT_CACHING, CLAUDE_CODE_USE_MANTLE, ANTHROPIC_BEDROCK_BASE_URL
- Claude Code settings: promptCacheTtl, subagentPromptCacheTtl, modelOverrides, availableModels

**pitfalls**
- API version 2026-10-21 removes temperature, top_p and top_k; sending any of them returns 400 on every model.
- The latest SDK sends 2026-10-21 by default, and Bedrock models numbered 4.6 or lower can reject it with 400. Anthropic's `bedrock-runtime` install command pins `anthropic[bedrock]<2` for those models.
- Claude Code's `haiku` alias on Bedrock is Haiku 4.5, not Haiku 5.5. Passing Haiku 5.5 on the Invoke API by its Anthropic model ID needs v2.1.293 or later.
- Claude Code prefers `us.`, `eu.` or `apac.` prefixes by region, which are regional profiles with the 10% premium.
- The EU and Asia Pacific prefixes are not available for Opus 5.6 or Sonnet 5.6. Claude Code may keep an older model or send requests to `global.`, which affects data residency.
- Opus 5.6 is a covered model: without confirmed zero data retention it needs a retention mode such as `aws_review`, otherwise Bedrock rejects requests.
- Claude Code can switch models automatically when one is unavailable, which changes price and discards the cache.
- Keeping the cache across an effort change on Bedrock needs Claude Code v2.1.347 or later with experimental betas enabled.
- Short prefixes below the model minimum are silently not cached.
- A gateway that strips `cache_control` while returning success makes the whole history bill as uncached on every turn.
- Automatic caching returns 400 on `bedrock-runtime`, so code written for the first-party API needs explicit breakpoints.
- Mantle does not accept inference-profile IDs such as `us.anthropic...`, and it has its own IAM actions and model lineup.
- WebSearch is not available in Claude Code on Bedrock.
- A longer-TTL breakpoint must come before a shorter one in the same request [uncertain: seen only in search results].
- Token counting on Bedrock (CountTokens) covers only select models; support for the 5.6 and Haiku 5.5 models was not checked [uncertain].

*As of: 2026-12-25*

**Sources**
- [Claude on Amazon Bedrock (bedrock-runtime) - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/claude-on-amazon-bedrock-legacy) (official-docs) -- "In most AWS regions, a request that passes the base model ID with no prefix fails with an HTTP 400 error"
- [Claude in Amazon Bedrock (bedrock-mantle) - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock) (official-docs) -- "If the table doesn’t list your model, check the models on the `bedrock-runtime` endpoint"
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Automatic caching is available on every platform except Amazon Bedrock (`bedrock-runtime`)."
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Regional and multi-region endpoints include a 10 percent premium over global endpoints."
- [API versions - Claude Platform Docs](https://platform.claude.com/docs/en/api/versioning) (official-docs) -- "On Amazon Bedrock, it’s available for Claude 4.7 and later models."
- [Claude Code on Amazon Bedrock](https://code.claude.com/docs/en/amazon-bedrock.md) (official-docs) -- "On the Invoke API, Claude Code uses the default Sonnet model for background tasks because Haiku may not be enabled in every account or region."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching.md) (official-docs) -- "Amazon Bedrock: prompt caching support, minimum cacheable prefix length, and one-hour TTL availability all vary by model."
- [Claude Code model configuration](https://code.claude.com/docs/en/model-config.md) (official-docs) -- "Amazon Bedrock, including Mantle | Opus 5.6 | Sonnet 5.6 | Haiku 4.5"
- [anthropic on PyPI (JSON)](https://pypi.org/pypi/anthropic/json) (other) -- "Latest version 2.25.0; the bedrock extra requires boto3 >=1.28.57,<2 (fetch tool's reading of the metadata)"
- [boto3 on PyPI (JSON)](https://pypi.org/pypi/boto3/json) (other) -- "Latest version 1.45.8 (fetch tool's reading of the metadata)"


### Official documentation: OpenCode
*Find the OFFICIAL documentation for "OpenCode": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

OpenCode (anomalyco/opencode, MIT) is now on the 2.x line: npm `@opencode/cli` latest is 2.6.7, while the old `opencode-ai` package is still at 1.19.6, and V1 plugins do not run on V2. For this build the V2 surface is a `@opencode/plugin` plugin (tools, `context` and `compaction` session hooks, tool hooks), per-agent model and permission config, MCP as the portable route, and `settings.cache.ttl`. opencode.ai could not be opened from this environment, so the official docs were read from their source files on the repository's `dev` branch and may be ahead of 2.6.7.

**Key findings**
- Versions (npm registry, read 2026-12-25): `@opencode/cli` latest = 2.6.7 (MIT, repo anomalyco/opencode, binaries `opencode` and `opencode2`); `opencode-ai` latest = 1.19.6 (MIT, the V1 package); `@opencode/plugin` latest = 2.6.7. The repository LICENSE is MIT, © 2025 opencode.
- 2.0 timing: a public launch on 2026-10-12, after an earlier beta, is reported by secondary press seen only in search results [uncertain]. `@opencode/cli` 2.0.0 appears to date from about 2026-09-11, inferred from a build path timestamp in the registry record [uncertain].
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- A plugin default-exports `Plugin.define({ id, setup(ctx) })` from `@opencode/plugin`. Plugins in `.opencode/plugins/` load automatically; others go in the `plugins` array of `opencode.json(c)`.
- Documented session hooks include `prompt`, `context`, `compaction`, `generate`, `title`, `experimental.model.resolve`, `model.request`, `http.request`, `http.response` and `retry`. Tool hooks are `execute.before` and `execute.after`, and there is a permission `evaluate` hook.
- The `context` hook gets read-only `sessionID`, `model`, `agent`, plus `messages`, `system`, `options` and `tools`; a plugin can delete tools (`delete event.tools.write`). Edits affect only the outgoing call, and the hook does not run for compaction or titles.
- The `compaction` hook can set `event.result = { summary }`, which skips the model call. This is a documented way to supply a restart note made by plain code or a cheap model.
- Compaction defaults: `auto` on, `background` on, `keep.tokens` 15000 of recent conversation kept verbatim, `buffer` 15% (minimum 16k). `agents.compaction.model` can pick a cheaper summary model. Earlier messages stay stored after compaction.
- A subagent uses its configured model, otherwise it inherits the parent's model. So the built-in `explore` helper is not cheap by default; override it by ID (`agents.explore.model`, inferred from the documented override pattern).
- The `subagent` tool always runs in the background: it returns a `sessionID` at once, and the result arrives later as a `<subagent>` message. `explore` cannot start further subagents.
- `ctx.experimental.generate.text` calls a chosen model (`providerID`, `id`, `prompt`) without a session, tools or history. `ctx.session.generate` returns `text`, `tokens` and `cost`.
- MCP servers go under `mcp.servers` (`type: "local"|"remote"`, `disabled`). Tools are named `<server>_<tool>`. Code Mode is on by default for them; `codemode: false` puts them on the provider's native tool list.
- Built-in limits: `read` 2,000 lines / 50 KiB per page; `grep` 100 matching lines and `glob` 100 files by default.
- Caching: breakpoints are placed automatically on known routes such as Anthropic. `settings.cache.ttl` (e.g. "5m", "1h", "24h") is set per provider or model, with support varying by API. Claude behind an OpenAI-compatible proxy needs `compatibility.cacheFormat: "anthropic"`.
- Providers are configurable, including custom OpenAI-compatible ones (`providers.<id>.settings.baseURL`, `models`). The docs list Bedrock, Vertex, Azure, OpenRouter, LiteLLM, Ollama, vLLM and others, with the model catalogue from models.dev.

**Recommendations**
- Target OpenCode 2.x, pin the tested version (2.6.7 as read today) and `@opencode/plugin` to match. Treat V1 as a separate, optional port.
- Keep the layer store and deterministic code outside OpenCode, reachable through a small MCP server or CLI, and make the OpenCode plugin a thin adapter. `ctx.storage` is plugin-scoped, so it does not suit a store shared across agents.
- Expose lookup-by-key and ask-scout as direct synchronous tools: `ctx.tool.transform` with `options.codemode: false`, or `codemode: false` on the MCP server. Run the cheap scout inside the tool rather than through the background `subagent` tool, which delivers results later and lets the strong model keep reading meanwhile.
- To make the strong model use the scout instead of reading, deny or remove `read`, `grep`, `glob` and file-reading `shell` for the strong agent, keeping a narrow path for reading the exact lines it will edit (check the edit tool's needs by test). Count native read/grep/glob/shell calls through `execute.before` to measure reading again.
- Keep the tool list and any `context` hook edits identical from call to call within a session, so the cached prefix is not broken (inference from how prefix caching works; verify with cache-read token counts).
- For restarts, use the `compaction` hook to return the short note and lower `compaction.keep.tokens`; otherwise about 15k tokens of recent conversation are carried along. Mark a plugin-triggered restart at a chosen moment as unverified: only the compact endpoint via `opencode api` is documented [uncertain].
- For routing easy jobs, start with separate agents or sessions that have their own `model`. Treat `experimental.model.resolve` as unverified, since only its name was read.
- For the built-in-helper rival, explicitly set the `explore` agent to the cheap model; otherwise the comparison runs it on the strong model.
- Set `settings.cache.ttl: "1h"` only where the paid test assumes one-hour storage, and confirm from recorded usage that the provider honoured it.
- Install the plugin and keep the store outside the repository (user level). Treat repository `opencode.json`, `.opencode/plugins/` and repository instruction files as hostile input, and add `ask` or `deny` rules for `external_directory`.
- Do not depend on OpenCode's LSP for symbols; V2 does not run language servers. Use the Harnessify index.
- List as not verified: session export and usage export for free replays, `opencode run` flags, the full hook payload types, and symlink handling.

**current version:** 2.6.7 (`@opencode/cli`, npm `latest` as read 2026-12-25); legacy V1 line `opencode-ai` 1.19.6

**api surface**
- Install: `npm install -g @opencode/cli`
- `import { Plugin } from "@opencode/plugin"`; `export default Plugin.define({ id, setup(ctx) })`
- Plugin loading: `.opencode/plugins/<name>/index.ts`, or `plugins: [..., { package, options }]` in `opencode.json(c)`
- `ctx.tool.transform(editor => editor.add({ name, description, input, options: { namespace, codemode }, execute(input, context) }))`; `execute` returns `{ content }`
- `ctx.tool.hook("execute.before" | "execute.after", ...)`: `event.tool`, `event.input`, `event.status`, writable `event.result`
- `ctx.session.hook("context", ...)`: `event.system`, `event.messages`, `event.tools`, `event.options`
- `ctx.session.hook("compaction", ...)`: `event.result = { summary }`
- `ctx.experimental.generate.text` (experimental, no session or tools); `ctx.session.generate` returns `text`, `tokens`, `cost`
- `ctx.storage.set/get/remove` (plugin-scoped JSON); `ctx.location`; `ctx.event.subscribe({ signal })` (async iterable)
- `ctx.permission.hook("evaluate", ...)`; an explicit configured `deny` never reaches the hook
- Config: `agents.<id>.model` (`provider/model#variant`), `mode: "subagent"`, `permissions: [{ action, resource, effect }]` (last match wins), `steps`, `experimental.subagent_depth` (default 2)
- Config: `compaction.{auto, background, keep.tokens, buffer}`, `agents.compaction.model`
- Config: `mcp.servers.<name>.{type, command | url, disabled, codemode}`, `mcp.timeout`
- Config: `providers.<id>.{env, settings.baseURL, settings.cache.ttl, models}`, `compatibility.cacheFormat`
- Headless: `opencode run "<prompt>"`; manual compaction through `opencode api` against the session compact endpoint

**pitfalls**
- V1 plugins do not run on V2; the server API and SDK contracts changed too. Many community examples still show the V1 hook-map shape.
- V1 hook names such as `experimental.session.compacting` and `chat.params` are replaced (by `compaction` and `context`). Some V1 hooks have no exact V2 equivalent.
- Renames: permission `bash`→`shell`, `task`→`subagent`, `write`/`patch`→`edit`; `plugin`→`plugins`; MCP servers move under `mcp.servers` with `disabled` in place of `enabled`; provider IDs `google-vertex-anthropic`→`google-vertex` and `azure-cognitive-services`→`azure`.
- Compaction `tail_turns` and `prune` are ignored in V2; recent context is kept by token budget.
- `temperature`, `top_p` and `options` in an agent's `request.body` no longer reach the model; set them on a model variant.
- V2 accepts `lsp` config but runs no language servers and offers no LSP tools or diagnostics.
- The base permission policy allows all actions except asking for `.env` reads, and `external_directory` is allowed by default (V1 asked).
- Project config is merged from every directory up to the filesystem root and project plugins load automatically. The config page mentions no trust prompt, so a hostile repository is a code-execution risk to plan for (inference).
- An MCP server not ready within 2 seconds is left out of that request and may appear later; this would change the tool list and could break the cached prefix (the cache effect is inference).
- Code Mode is on by default for MCP tools, so they are called through `execute` rather than listed directly unless `codemode: false`.
- `context` hook changes are not persisted and do not apply to compaction or title requests; each request kind needs its own hook.
- One-hour cache writes on Anthropic cost 2× input and five-minute writes 1.25×, per the models page; TTL support varies by API.
- Native compaction on OpenAI Responses models returns an encrypted checkpoint usable only with the same provider and model, which conflicts with switching models.
- `ctx.experimental.generate.text` and `experimental.*` settings may change without notice; `ctx.generate.text` is deprecated.
- Open GitHub issues report that compaction requests read little or nothing from the Anthropic prompt cache (https://github.com/anomalyco/opencode/issues/52761, https://github.com/anomalyco/opencode/issues/48542) and that there is no idle-time compaction before the cache expires (https://github.com/anomalyco/opencode/issues/50777). Seen only as search summaries; the pages could not be opened and their status may have changed [uncertain].
- A reported V2 issue says the plugin docs and the released API disagreed on tool and event registration (https://github.com/anomalyco/opencode/issues/56630); not opened, so test the plugin against the pinned release [uncertain].

*As of: 2026-12-25. npm: @opencode/cli and @opencode/plugin 2.6.7, opencode-ai 1.19.6. Docs: source files on the anomalyco/opencode `dev` branch, not pinned to a release, read through a summarizing fetch tool.*

**Sources**
- [OpenCode docs source: Install (index.mdx)](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/index.mdx) (official-docs) -- "npm install -g @opencode/cli"
- [OpenCode docs source: Plugins overview](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/index.mdx) (official-docs) -- "Plugins in `.opencode/plugins/` load automatically."
- [OpenCode docs source: Server plugin reference](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/server.mdx) (official-docs) -- "affect only the outgoing model call, not persisted history or configuration"
- [OpenCode docs source: Migrate plugins from V1](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/migrate-v1.mdx) (official-docs) -- "V2 default-exports `Plugin.define({ id, setup(ctx) })`"
- [OpenCode docs source: Migrate from V1](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/migrate-v1.mdx) (official-docs) -- "use a new plugin API"
- [OpenCode docs source: Agents](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/agents.mdx) (official-docs) -- "A subagent uses its configured model, or inherits the parent session's model when none is configured."
- [OpenCode docs source: Tools](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/tools.mdx) (official-docs) -- "the parent receives a `<subagent>` message when the child goes idle"
- [OpenCode docs source: Compaction](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/compaction.mdx) (official-docs) -- "Compaction is lossy."
- [OpenCode docs source: MCP servers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/mcp-servers.mdx) (official-docs) -- "Tools are named `<server>_<tool>`."
- [OpenCode docs source: Models](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/models.mdx) (official-docs) -- "set `settings.cache.ttl` (for example "5m", "1h", or "24h") on a provider or model"
- [OpenCode docs source: Providers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/providers.mdx) (official-docs) -- "Claude models get Anthropic prompt-cache breakpoints."
- [OpenCode docs source: Config](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/config.mdx) (official-docs) -- "every discovered `.opencode` config overrides every direct config"
- [OpenCode docs source: Permissions](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/permissions.mdx) (official-docs) -- "Explicit external paths are canonicalized before matching, so authorize only trusted directory boundaries."
- [OpenCode docs source: CLI](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/cli/index.mdx) (official-docs) -- "designed for scripts, CI jobs, and other workflows that need model output directly in the terminal"
- [OpenCode V1 docs source: Plugins](https://raw.githubusercontent.com/anomalyco/opencode/v1/packages/web/src/content/docs/plugins.mdx) (official-docs) -- "experimental.session.compacting"
- [anomalyco/opencode README (v2 branch)](https://raw.githubusercontent.com/anomalyco/opencode/v2/README.md) (repo) -- "npm i -g @opencode/cli@latest"
- [@opencode/plugin README (v2 branch)](https://raw.githubusercontent.com/anomalyco/opencode/v2/packages/plugin/README.md) (repo) -- "routes `effect` imports and `@opencode/plugin` imports to the host's copy"
- [anomalyco/opencode LICENSE](https://raw.githubusercontent.com/anomalyco/opencode/dev/LICENSE) (repo) -- "MIT License"
- [npm registry: @opencode/cli latest](https://registry.npmjs.org/@opencode%2Fcli/latest) (other) -- "version 2.6.7, license MIT"
- [npm registry: @opencode/cli 2.0.0](https://registry.npmjs.org/@opencode%2Fcli/2.0.0) (other) -- "version 2.0.0"
- [npm registry: @opencode/plugin latest](https://registry.npmjs.org/@opencode%2Fplugin/latest) (other) -- "version 2.6.7, directory packages/plugin"
- [npm registry: opencode-ai latest](https://registry.npmjs.org/opencode-ai/latest) (other) -- "version 1.19.6, license MIT"


### Official documentation: Kiro CLI
*Find the OFFICIAL documentation for "Kiro CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

Kiro CLI's current stable build is 3.14.0, per the official download manifest and the Homebrew cask. It is Amazon's closed-source successor to Amazon Q Developer CLI, installed by script, package or zip. For this build, its documented extension points are MCP servers, hooks, custom agents and subagents with a model field, skills, steering/AGENTS.md, ACP and headless mode, but none was tested live. kiro.dev was blocked by the proxy, so the documentation facts come from dated copies (2026-09-06 to 2026-11-30) in Kiro's own GitHub organisation, and Kiro bills in credits rather than the list token prices this build models.

**Key findings**
- Version: the official distribution manifest (desktop-release.q.us-east-1.amazonaws.com/latest/manifest.json) and the Homebrew cask both give 3.14.0, read 2026-12-25. The manifest has no date field. A release date of 2026-12-23 comes from a third-party listing seen only in search [uncertain].
- Amazon Q Developer CLI is now Kiro CLI. Its old open-source repo gets only critical security fixes, and Kiro CLI is closed-source. The kirodotdev/Kiro repo is an issue tracker and does not host product source.
- Requirements (copy fetched 2026-11-30): macOS, Windows 11 with PowerShell, or Linux with glibc 2.34+ or the musl build. Only the latest build is distributed, so no earlier version can be pinned.
- Hooks (copy of 2026-09-06): since CLI 3.0, standalone files `.kiro/hooks/<id>.json` with `version: v1` hold entries of `name`, `trigger`, optional `matcher` and `action` (`command` or `agent`). The `agent` action starts an agent loop and costs credits. Default timeout is 30 s (`timeout_ms`).
- Hook results: exit 0 captures stdout, which is added to context for AgentSpawn and UserPromptSubmit. Exit 2 denies PreToolUse or UserPromptSubmit and returns stderr to the model. The page describes no way for PreToolUse to rewrite tool input or replace tool output.
- The stdin payload has `hook_event_name` (lowercase, e.g. `preToolUse`, although the file says `PreToolUse`), `cwd`, `session_id`, `tool_name` and `tool_input`.
- Subagents (copy of 2026-11-23): any custom agent can be a subagent. History, context window and hook triggers are isolated; steering, MCP servers, file access and permissions are shared. The page does not describe the result format, how the subagent's model is chosen, or a parallel limit.
- Custom agents live in `.kiro/agents/` (wins) or `~/.kiro/agents/`. `model` takes an ID such as `claude-sonnet-4.6`; if that model is unavailable, the first prompt can fail instead of falling back.
- MCP: precedence is agent config, then `.kiro/settings/mcp.json`, then `~/.kiro/settings/mcp.json`. The configuration reference gives a 60000 ms default for `timeout` (handshake) and 120000 ms for `requestTimeout` (per call). The MCP configuration page states no tool output limit.
- Model list (copy of 2026-11-23), credit multipliers: Claude Haiku 5.5 0.06x (0.3x past 100K tokens), Claude Sonnet 5.5 1.3x, Claude Opus 5.5 2.0x, Auto 1.0x. Neither Opus 5.6 nor Sonnet 5.6 is in that copy. Search excerpts say Sonnet 5.6 was added 2026-12-24 (experimental, 1.3x) and show no Opus 5.6 [uncertain].
- Billing is in credits drawn from a subscription, including for API keys. Add-on credits at $0.04 each were seen only in search excerpts [uncertain]. None of the pages read says how prompt caching affects credits.
- Context and sessions: `/compact` summarises the conversation and `/chat new [prompt]` starts a fresh one. Sessions are auto-saved per directory to a local SQLite database under `~/.kiro/`, and resume with `--resume` or `--resume-id`.
- Loading cost: only a skill's `name` and `description` are read at session start, and the body loads on a match. Custom agents load skills only when listed in `resources` as `skill://`. AGENTS.md is always included.
- ACP (copy of 2026-09-06): `session/new`, `session/load`, `session/prompt`, `session/set_model`, a `_kiro.dev/compaction/status` notification, and `usage_update` reporting context `used` and `size`.
- Headless: `kiro-cli chat --no-interactive "prompt"` with `KIRO_API_KEY` (Pro tiers and up). A browser login takes priority over the key.

**Recommendations**
- Keep Claude Code as the first target, as locked. Treat Kiro CLI as a later adapter and mark every Kiro extension point 'documented, not verified by a live run'.
- Expose the index layer as one local stdio MCP server (lookup, write, freshness, question match) with few, short tool schemas. Register it in `.kiro/settings/mcp.json` or in the agent config.
- Tell the strong model how keys work through a short AGENTS.md or steering line, or a skill, not a key list. Anything a UserPromptSubmit or AgentSpawn hook prints enters context, so cap it and count its tokens.
- To stop the strong model reading for itself, do not count on a hook rewriting reads. Either give it a custom agent with a restricted `tools` list, or deny reads with PreToolUse exit 2 and a message naming the lookup call. A denial costs an extra turn, so measure that.
- For the scout, use a custom agent with a fixed `model` (likely `claude-haiku-5.5` [uncertain]) or let the MCP server call the cheap model itself. Record which model actually answered, and do not rely on a per-call subagent model override.
- Do not rely on hooks to check the scout's answer inside a subagent. Run the plain-code check inside the MCP server, before the result is returned.
- For 'any model and provider', note that the pages read show no bring-your-own-key for Kiro's main model. A scout from another provider would have to be called by your own MCP server, billed outside Kiro, with code leaving for that provider; state this in the privacy section.
- Do not compute Kiro savings from the dollar list prices. Report Kiro results in credits as a separate unit, and keep the token-price script for Claude Code and direct APIs.
- For restarts, offer a printed note plus `/chat new <note>` run by the person. No documented hook or tool that restarts a conversation was found in the pages read.
- For replays or paid tests on Kiro, pin `--v3`, `--model` and a narrow `--trust-tools` list, set `app.disableAutoupdates`, and record the CLI version with each run.
- Keep secrets out of MCP config and entries. A stdio MCP server runs outside the command sandbox by default, so enable `mcpSandboxing` where possible, treat workspace `.kiro/` hooks and MCP files from an unknown repository as executable configuration, and reject symlinks that leave the workspace.

**current version:** 3.14.0

**api surface**
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Hold a version: `kiro-cli settings "app.disableAutoupdates" "true"` or set `KIRO_NO_AUTO_UPDATE`
- MCP: `mcpServers` in `.kiro/settings/mcp.json`, `~/.kiro/settings/mcp.json` or the agent config; fields `command`, `args`, `env`, `url`, `headers`, `disabled`, `autoApprove`, `disabledTools`, `timeout`
- Hooks: `.kiro/hooks/<id>.json` with `{"version":"v1","hooks":[{"name":..,"trigger":"PreToolUse","matcher":..,"action":{"type":"command","command":..}}]}`; triggers used: AgentSpawn, UserPromptSubmit, PreToolUse, PostToolUse, Stop. A search excerpt names SessionStart as the 3.x name for agentSpawn [uncertain]
- Custom agent: `.kiro/agents/<name>.json` or `.md` with `description`, `prompt`, `model`, `tools`, `permissions`, `mcpServers`, `hooks`, `resources`
- Default model: `kiro-cli settings chat.defaultModel <id>`; in chat `/model <name>`
- Restart and compaction: `/chat new [prompt]`, `/compact`; inspect with `/tools`, `/context show`, `/usage`
- Headless: `kiro-cli chat --no-interactive "prompt"` with `KIRO_API_KEY`
- Headless flags and output, from search excerpts only: `--v3`, `--model <id>`, `--agent <name>`, `--effort <level>`, `--trust-tools <list>`, `--output-format stream-json`; exit codes 0, 1, 3 (required MCP server failed), 4 (agent or mode unavailable) [uncertain]
- ACP: `kiro-cli acp` (JSON-RPC over stdio) [uncertain] for the launch command; methods `session/new`, `session/prompt`, `session/set_model` are in the opened copy

**pitfalls**
- CLI 3.x (V3 harness) ignores the 2.x `toolsSettings`, and uses `permissions.rules` in place of `allowedTools`. A 2.x JSON profile using either without a `permissions` block is skipped until `/upgrade-agent` converts it (originals kept as `.json.bak`).
- Hook format changed in 3.x: an array of PascalCase-trigger entries replaces the camelCase object. The old form is still accepted as input, and the stdin payload still shows lowercase event names.
- Auto-update is on by default and old builds are not distributed, so behaviour can change between a free replay and a paid test.
- Open GitHub issue reports, seen only in search excerpts: the subagent tool ignores its `model` value and inherits the parent's model (#10303, said to be maintainer-confirmed) [uncertain].
- Hook reliability reports, search excerpts only: agent-config hooks not firing under `--v3` or headless (#11281, #11614), and subagent calls running the parent's hooks without identifying the agent (#12163) [uncertain].
- A local headless run that names no engine is reported to run V2 rather than V3, per search excerpts [uncertain].
- V3 is reported to use a separate session store that V2 cannot open, and to remove the built-in `use_aws` tool, per search excerpts [uncertain].
- The model set is Kiro's own and lags or differs from the Anthropic list: the opened copy shows Opus 5.5 and Sonnet 5.5, not 5.6. Availability also varies by region and plan [uncertain].
- Credits are not list-price tokens, and the pages read do not expose cache reads or writes. The break-even formula and caching figures cannot be checked from Kiro's documented usage data.
- Steering inclusion modes are reported as unsupported on Kiro CLI, with mixed local measurements on older versions. Do not rely on conditional loading to keep the prompt small.
- The documentation copies are maintained for Kiro Crew and include Crew-only behaviour (hook output truncation, fail-closed rules, size caps). Do not attribute those limits to Kiro CLI.
- The official changelog, pricing, headless and V3 migration pages could not be opened, so breaking changes from 2024 to 2026 may be incomplete [uncertain].

*As of: 2026-12-25 (version 3.14.0; documentation copies dated 2026-09-06 to 2026-11-30; kiro.dev itself not opened)*

**Sources**
- [Kiro CLI latest release manifest (official distribution server)](https://desktop-release.q.us-east-1.amazonaws.com/latest/manifest.json) (other) -- "Version: 3.14.0"
- [Homebrew cask kiro-cli](https://raw.githubusercontent.com/Homebrew/homebrew-cask/HEAD/Casks/k/kiro-cli.rb) (repo) -- "3.14.0; https://desktop-release.q.us-east-1.amazonaws.com/3.14.0/kirocli-universal-darwin.zip"
- [Installation (first-party copy of kiro.dev docs, kirodotdev/KiroCrew, fetched 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/installation.md) (official-docs) -- "Only the latest build is distributed, so there is no earlier CLI version to pin to."
- [Hooks (first-party copy, 2026-09-06)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/hooks.md) (official-docs) -- "For AgentSpawn and UserPromptSubmit, it is added to context."
- [Subagents (first-party copy, 2026-11-23)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/chat/subagents.md) (official-docs) -- "Isolated per subagent: conversation history, context window, spec state, and hook triggers."
- [Custom agents configuration reference (first-party copy)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/custom-agents/configuration-reference.md) (official-docs) -- "If the model is unavailable, the first prompt can fail instead of falling back."
- [Creating custom agents (first-party copy, 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/custom-agents/creating.md) (official-docs) -- "the filename becomes the agent name"
- [MCP configuration (first-party copy, 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/mcp/configuration.md) (official-docs) -- "Precedence: agent config, workspace mcp.json, global mcp.json"
- [MCP security (first-party copy, 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/mcp/security.md) (official-docs) -- "A stdio MCP server runs as a local process you own. By default it sits outside the command sandbox."
- [Models and model selection (first-party copy, 2026-11-23)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/chat/model-selection.md) (official-docs) -- "Haiku 5.5 goes to 0.3x past 100K tokens."
- [Slash commands (first-party copy, 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/reference/slash-commands.md) (official-docs) -- "/compact: Summarize conversation to free context space."
- [Session management (first-party copy, 2026-11-23)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/chat/session-management.md) (official-docs) -- "/chat new saves the current session and starts a fresh one in place."
- [Skills (first-party copy, 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/skills.md) (official-docs) -- "Session start: Only each skill's name and description are read."
- [Steering (first-party copy, 2026-09-06)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/steering.md) (official-docs) -- "AGENTS.md: Supported. It is always included and has no inclusion modes."
- [ACP (first-party copy, 2026-09-06)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/acp.md) (official-docs) -- "_kiro.dev/compaction/status is a notification that reports context compaction progress."
- [Authentication (first-party copy, 2026-11-23)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/authentication.md) (official-docs) -- "An active browser session from kiro-cli login takes priority over KIRO_API_KEY."
- [kirodotdev/Kiro README](https://raw.githubusercontent.com/kirodotdev/Kiro/main/README.md) (repo) -- "the Kiro product source code is not hosted in this repository"
- [aws/amazon-q-developer-cli README](https://raw.githubusercontent.com/aws/amazon-q-developer-cli/main/README.md) (repo) -- "is no longer being actively maintained and will only receive critical security fixes."


### Official documentation: Cursor
*Find the OFFICIAL documentation for "Cursor": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

Cursor has been renamed Grok Build (announcement date of 30 November 2026 [uncertain]). Homebrew, which is not a vendor page, lists the desktop app at 3.36.4 and maps the old `cursor` package to `grok-build-app`; the SDKs are at 1.7.0. This build can connect through an MCP server in .cursor/mcp.json, a .cursor/hooks.json file, a cheap subagent in .cursor/agents/, and rules or skills, but the desktop app's own documentation could not be opened, so its hook fields, subagent model rules and prices are unverified [uncertain]. Treat Cursor as a second-wave connection after Claude Code, and confirm on each scout call which model actually ran.

**Key findings**
- Access limit: cursor.com, docs.cursor.com, docs.grok.com and forum.cursor.com were refused by the fetch proxy. What I opened: Cursor's cursor/plugins repository, the Grok Build user guide in xai-org/grok-build, PyPI and npm metadata, and Homebrew files. Anything marked [uncertain] comes from search summaries only. Pages were read through a fetch tool that may paraphrase, so check exact wording before quoting it in the spec.
- Desktop version: the Homebrew cask `grok-build-app` shows 3.36.4, names both "Grok Build" and "Cursor", and downloads from downloads.cursor.com. Homebrew's cask_renames.json maps `cursor` to `grok-build-app`. Read on 2026-12-25.
- Rename: a third-party README (agent-trace) says Cursor is now renamed Grok Build. The 30 November 2026 date, the @Build handle from 7 December, and a rebuilt Agents Window no longer on VS Code internals are [uncertain].
- SDK: `cursor-sdk` (Python 3.10 or later) and `@cursor/sdk` (Node 22.13 or later) are both at 1.7.0 and share version numbers from 1.0.24. PyPI published 1.7.0 on 22 December 2026. The npm licence field reads "SEE LICENSE IN LICENSE.md", so it is not a standard open-source identifier.
- Terminal tool: the Homebrew cask `grok-build` shows 2.0.25. The xai-org/grok-build README says first-party code is Apache 2.0 and external contributions are not accepted.
- Hooks file format, from Cursor's official plugins: `{"version":1,"hooks":{"<event>":[{"command":...,"matcher":...,"loop_limit":...}]}}`. Events seen in use: `stop`, `afterFileEdit`, `afterAgentResponse`, `subagentStop`. Plugin commands use `${CURSOR_PLUGIN_ROOT}`.
- A `stop` hook script reads `conversation_id`, `generation_id`, `status`, `loop_count` and `transcript_path` on stdin, and can print `{"followup_message": "..."}` to send the agent a further instruction.
- Subagents are Markdown files with frontmatter `name` and `description`. Cursor's advisor plugin also sets `model: grok-4.6[effort=xhigh]` and `readonly: true`. Project files go in .cursor/agents/ and user files in ~/.cursor/agents/ [uncertain].
- Built-in desktop subagents: Explore (codebase search, faster model, own context) and Browser, both choosing their model automatically [uncertain]. This is Cursor's version of the "built-in helper on a cheap model" rival.
- The terminal tool differs: its built-in `explore` subagent inherits the parent's model unless `[subagents.models]` in config.toml sets one, for example `explore = "grok-4.6"`.
- The terminal tool reads Cursor configuration: ~/.cursor/hooks.json and project .cursor hooks (project ones only after folder trust), ~/.cursor/mcp.json and <project>/.cursor/mcp.json, .cursor/rules/, and .cursor/skills/. Each compatibility scan can be switched off.
- Terminal tool hooks: only `PostToolUse` and `PostToolUseFailure` can add model-visible context. `PostToolUse` can return `additionalContext` (clipped at 10,000 characters), `updatedToolOutput` (up to 64K characters; a built-in tool replacement must match the tool's own output shape) or `updatedMCPToolOutput`. `SessionStart`, `SubagentStart` and `PreCompact` output is ignored, and `UserPromptSubmit` can only block. `PreToolUse` can deny or rewrite input.
- Desktop hooks: `preToolUse` can return `permission`, `user_message`, `agent_message` and `updated_input`. `postToolUse` can return `additional_context`, and `updated_mcp_tool_output` for MCP tools only. `sessionStart` can return `additional_context`. `subagentStart` returns only permission fields. All [uncertain].
- Terminal tool MCP results are cut inline at 20,000 bytes by default, with the full payload saved to the session folder. Change it with `[mcp] max_output_bytes`.
- Terminal tool headless JSON reports `input_tokens` (uncached only), `cache_read_input_tokens`, `cache_creation_input_tokens`, `output_tokens`, `reasoning_tokens`, per-model `modelUsage` and `total_cost_usd`. `grok usage <session-id>` prints session and per-turn totals. Costs are omitted when incomplete.
- The SDK's `agent.get_usage()` returns billed tokens and dollar cost, per run for cloud agents and per turn for local agents. The token field names were not visible in what I read.
- Cursor's SDK reference file says the inline `agents` (subagent) option is cloud-only at v1 and the local executor silently drops it. The file is undated, and SDK releases since may have changed this [uncertain].
- Any model or provider: the terminal tool accepts `[model.<name>]` entries with `api_backend` set to `messages` (Anthropic), `chat_completions` (default) or `responses`, including local servers. In the desktop app, your own API key covers chat models only and Tab stays on built-in models [uncertain].
- Prices inside Cursor, per million tokens (input, cache write, cache read, output): Opus 5.6 $4, $5, $0.20, $20; Haiku 5.5 $0.10, $0.125, $0.01, $0.50, with 5x above 100k input [uncertain]. Teams and Enterprise add $0.25 per million tokens on third-party models, including own-key use; models with cache read below $0.10 in every tier are exempt, so Haiku 5.5 is exempt and Opus 5.6 is not [uncertain].
- Restarting a conversation: the terminal tool has `/new` (alias `/clear`), `/compact`, `/fork` and `--resume`. The SDK has `agent.summarize()` for local agents. I found no hook that starts a new conversation.

**Recommendations**
- Connect Cursor in this order: (1) a stdio MCP server in .cursor/mcp.json exposing key lookup, question match and scout request; (2) a `scout` subagent in .cursor/agents/ with `readonly: true` and an explicit cheap `model`, or have the MCP server call the cheap model itself; (3) a short rule or skill telling the strong model to look up by key before reading; (4) optional hooks for freshness, drop and measurement.
- Prefer calling the cheap model from the layer's own code behind MCP. It keeps "the cheap model is always the scout" independent of Cursor's subagent model rules, plan type and fallbacks. That call needs its own provider key and its cost must be recorded separately, since Cursor's usage totals will not include it.
- If a Cursor subagent is used as scout, check the model that actually ran on every call (from per-model usage or the billing record). Count any call that ran on a stronger model at its real price, or fail the run.
- Do not rely on `sessionStart` or `beforeSubmitPrompt` hooks to put the key list or restart note into context. The terminal tool ignores them for this, and desktop injection has reported bugs [uncertain]. Use a tool result, a rule file or a skill.
- Mark these Cursor extension points as not verified in the spec: all desktop hook input and output fields, `beforeReadFile` denial, desktop subagent model override, built-in Explore model choice, and skill listing size. Pages to check: docs.grok.com/build/agents-window/hooks and docs.grok.com/build/agents-window/subagents (neither opened).
- To stop the strong model reading for itself, test a `preToolUse` or `beforeReadFile` deny that points to the layer. Measure reads of files already covered by an entry, and do not assume the deny works. Never make the deny the only safeguard, because hooks fail open.
- Make the freshness check part of every lookup inside the layer (hash compare), not dependent on an `afterFileEdit` hook. Hooks can fail or be absent, and files also change outside the agent.
- Keep each MCP result well under 20,000 bytes and the always-loaded rule very short. The terminal tool loads rule files in full with no size cap, so every byte there is carried in each conversation.
- For restarts, offer the short note through a skill or MCP tool that the user follows with `/new`, or through a fresh SDK `Agent.create` in scripted runs.
- For free replays and paid tests on this vendor, use headless JSON from the terminal tool or SDK `get_usage()`. Treat a missing cost as unknown, never zero, and add the Teams token rate where it applies [uncertain].
- Pin exact versions (desktop build, SDK 1.7.0, terminal tool) in the proof plan and re-check the hook behaviour before each paid test. Releases are frequent and the rename is recent.
- Store project-level configuration only where the user opts in, and treat repository-supplied .cursor hooks, MCP entries, rules and layer entries as untrusted. The terminal tool gates project hooks behind folder trust; do not assume the desktop app does the same.

**current version:** Cursor desktop (now Grok Build) 3.36.4 per the Homebrew cask, not confirmed on a vendor page. Cursor SDK 1.7.0 (PyPI and npm). Grok Build terminal tool 2.0.25 per Homebrew.

**api surface**
- Install desktop: `brew install --cask grok-build-app` (cask name verified; command form is standard Homebrew usage). Vendor download page not opened [uncertain].
- Install SDK: `pip install cursor-sdk` (Python 3.10+) or `npm install @cursor/sdk` (Node 22.13+).
- MCP: .cursor/mcp.json (project) and ~/.cursor/mcp.json (user). SDK server shapes: stdio `command`, `args`, `env`, `cwd`; remote `url`, `headers`, `auth`. The exact top-level key of the desktop file (`mcpServers`) is [uncertain].
- Hooks: .cursor/hooks.json and ~/.cursor/hooks.json, `{"version":1,"hooks":{...}}`.
- Hook events to use: `preToolUse`, `postToolUse`, `beforeReadFile`, `afterFileEdit`, `subagentStart`, `subagentStop`, `preCompact`, `stop`. The terminal tool accepts the camelCase names and maps them to its own events; desktop field schemas are [uncertain].
- Stop hook output: `{"followup_message": "..."}`, bounded by `loop_limit`.
- Subagent: .cursor/agents/<name>.md with `name`, `description`, `model`, `readonly`; location and `model: inherit` default are [uncertain].
- Rules: .cursor/rules/*.mdc with `description`, `alwaysApply`, optional `globs`; AGENTS.md is read by the terminal tool.
- Skills: .cursor/skills/<name>/SKILL.md with `name` and `description`.
- Plugin packaging: .cursor-plugin/plugin.json (only `name` required), with rules/, skills/, agents/, commands/, hooks and mcpServers; relative paths only.
- SDK: `Agent.create`, `Agent.prompt`, `agent.send`, `run.wait`, `Agent.resume`, `Cursor.models.list`, `agent.get_usage()`, `agent.summarize()`; `local.settingSources` must be set to load project MCP config in local runs.
- Terminal tool measurement: `grok -p` with `--output-format json` (`usage`, `modelUsage`, `total_cost_usd`) and `grok usage <session-id>`.

**pitfalls**
- Rename in late 2026: product, documentation host (now docs.grok.com [uncertain]), Homebrew cask and @-handle changed. Older cursor.com links and "Cursor" instructions may be stale.
- Two surfaces behave differently. The desktop Agents Window uses .cursor/ configuration; the terminal tool `grok` has its own .grok/ configuration and only reads Cursor files for compatibility.
- Hooks fail open in the terminal tool: timeouts, crashes and malformed output let the action proceed. Desktop defaults are similar unless `failClosed: true`, but permission hooks returning invalid JSON block [uncertain].
- Terminal tool hook timeouts default to 5 seconds for most events, too short for a scout model call. It also runs Claude Code hooks by default for compatibility [uncertain], so installing both can double-record.
- Project hooks in the terminal tool are silently skipped until the folder is trusted.
- `sessionStart` `additional_context` has been reported as silently dropped in the desktop app and SDK, with a staff reply attributing it to a timing race; fix status unknown [uncertain].
- On legacy request-based plans without Max Mode, subagents run on Composer whatever `model` says, and an unrecognised model ID can silently fall back to the parent model [uncertain]. Either breaks "cheap model always the scout" or its cost figure.
- The SDK reference says local runs silently drop inline subagent definitions, and local runs load no ambient MCP config unless `settingSources` is set.
- June 2025: individual plans moved from request limits to a dollar usage pool at API rates; the vendor apologised and offered refunds [uncertain].
- Version 2.1 (late 2025) removed Custom Modes, pointing users to commands and rules [uncertain]. Do not design a connection around modes.
- The legacy `.cursorrules` file is deprecated in favour of .cursor/rules [uncertain].
- SDK churn: versions moved from 0.1.x to 1.0.24 in July 2026 and reached 1.7.0 by 22 December 2026. Pin the version.
- I found no documented user control over prompt-cache duration in Cursor, so the one-hour storage price in the owner's model may not apply there [uncertain]. Cursor adds its own billing rules on top of provider list prices.

*As of: 2026-12-25 (desktop 3.36.4 per Homebrew; SDK 1.7.0, published 2026-12-22; terminal tool 2.0.25 per Homebrew; plugin and user-guide files read from their main branches on this date)*

**Sources**
- [Homebrew cask: grok-build-app.rb (Cursor desktop; third-party packaging)](https://raw.githubusercontent.com/Homebrew/homebrew-cask/HEAD/Casks/g/grok-build-app.rb) (repo) -- "version "3.36.4,5bc9968f8fd296fb222e9752a5194c9ae05aa76c""
- [Homebrew cask_renames.json](https://raw.githubusercontent.com/Homebrew/homebrew-cask/HEAD/cask_renames.json) (repo) -- ""cursor": "grok-build-app""
- [Homebrew cask: grok-build.rb (terminal tool)](https://raw.githubusercontent.com/Homebrew/homebrew-cask/HEAD/Casks/g/grok-build.rb) (repo) -- "version "2.0.25""
- [cursor/plugins: README (Cursor's official plugins repository; first 100,000 characters read)](https://raw.githubusercontent.com/cursor/plugins/main/README.md) (official-docs) -- ".cursor-plugin/plugin.json"
- [cursor/plugins: create-plugin-scaffold SKILL.md](https://raw.githubusercontent.com/cursor/plugins/main/create-plugin/skills/create-plugin-scaffold/SKILL.md) (official-docs) -- "~/.cursor/plugins/local/<plugin-name>/"
- [cursor/plugins: cursor-sdk SKILL.md](https://raw.githubusercontent.com/cursor/plugins/main/cursor-sdk/skills/cursor-sdk/SKILL.md) (official-docs) -- "Inline `mcpServers` are not persisted across resume"
- [cursor/plugins: cursor-sdk reference, advanced.md](https://raw.githubusercontent.com/cursor/plugins/main/cursor-sdk/skills/cursor-sdk/references/advanced.md) (official-docs) -- "customSubagents"
- [cursor/plugins: cursor-sdk reference, mcp.md](https://raw.githubusercontent.com/cursor/plugins/main/cursor-sdk/skills/cursor-sdk/references/mcp.md) (official-docs) -- "settingSources"
- [cursor/plugins: advisor-subagent.md](https://raw.githubusercontent.com/cursor/plugins/main/advisor/agents/advisor-subagent.md) (repo) -- "grok-4.6[effort=xhigh]"
- [cursor/plugins: advisor hooks.json](https://raw.githubusercontent.com/cursor/plugins/main/advisor/hooks/hooks.json) (repo) -- ""matcher": "^advisor-subagent$""
- [cursor/plugins: continual-learning hooks.json](https://raw.githubusercontent.com/cursor/plugins/main/continual-learning/hooks/hooks.json) (repo) -- ""command": "bun run ${CURSOR_PLUGIN_ROOT}/hooks/continual-learning-stop.ts""
- [cursor/plugins: continual-learning-stop.ts](https://raw.githubusercontent.com/cursor/plugins/main/continual-learning/hooks/continual-learning-stop.ts) (repo) -- "followup_message"
- [cursor-sdk on PyPI (package description)](https://pypi.org/pypi/cursor-sdk/json) (official-docs) -- "per run for cloud agents, and per turn for local agents, keyed by usage UUID."
- [cursor-sdk release feed on PyPI](https://pypi.org/rss/project/cursor-sdk/releases.xml) (other) -- "1.7.0 | Tue, 22 Dec 2026"
- [@cursor/sdk latest metadata on npm](https://registry.npmjs.org/@cursor/sdk/latest) (other) -- "SEE LICENSE IN LICENSE.md"
- [Grok Build README (xai-org)](https://raw.githubusercontent.com/xai-org/grok-build/main/README.md) (repo) -- "Apache License, Version 2.0"
- [Grok Build user guide: Hooks](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/10-hooks.md) (official-docs) -- "hookSpecificOutput.updatedToolOutput"
- [Grok Build user guide: MCP servers](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/07-mcp-servers.md) (official-docs) -- "~/.cursor/mcp.json"
- [Grok Build user guide: Subagents](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/16-subagents.md) (official-docs) -- "explore = "grok-4.6""
- [Grok Build user guide: Project rules](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/12-project-rules.md) (official-docs) -- ".cursor/rules/"
- [Grok Build user guide: Skills](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/08-skills.md) (official-docs) -- "./.cursor/skills/"
- [Grok Build user guide: Sessions](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/17-sessions.md) (official-docs) -- "grok usage <session-id>"
- [Grok Build user guide: Headless mode](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md) (official-docs) -- "Absence means unreported or incomplete, never free."
- [Grok Build user guide: Custom models](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/11-custom-models.md) (official-docs) -- "api_backend = "messages""
- [agent-trace README (third party, on the rename)](https://raw.githubusercontent.com/Siddhant-K-code/agent-trace/main/README.md) (repo) -- "not in the capture matrix yet"


### Official documentation: Aider
*Find the OFFICIAL documentation for "Aider": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

The current stable Aider release is aider-chat 0.86.2 (PyPI, 12 February 2026), Apache-2.0, needing Python >=3.10,<3.13. The documentation pages and source I read show no plugin, hook or MCP extension point, so this build can connect only from outside or through files and commands: --read, --message/--message-file, /run, /load, --weak-model and --architect. Out of the box, 0.86.2 has no settings for Claude 5.x, so --cache-prompts does nothing for claude-opus-5-6 without a user settings file, and Aider's fallback cost multipliers do not match this brief's prices. aider.chat was refused by the proxy, so the docs were read from their source files in the official repository (main branch, which may be ahead of the release).

**Key findings**
- Version: 0.86.2, released 12 February 2026, Requires-Python <3.13,>=3.10. Earlier releases: 0.86.1 (13 August 2025), 0.86.0 (9 August 2025).
- Licence: Apache License 2.0 (LICENSE.txt in the repository).
- Install: `python -m pip install aider-install` then `aider-install`; `uv tool install --force --python python3.12 --with pip aider-chat@latest`; `pipx install aider-chat`; `python -m pip install -U --upgrade-strategy only-if-needed aider-chat`; one-line scripts from aider.chat/install.sh and install.ps1.
- Prompt caching is off by default (--cache-prompts). The docs name Anthropic and DeepSeek. Cached content is the system prompt, read-only files, repo map and editable chat files.
- Message order in v0.86.2 is system, examples, read-only files, repo map, past history (done), editable chat files, current messages, reminder. Cache markers are {"type": "ephemeral"} with no TTL, on the system/examples block, the repo-map/read-only block and the chat-files block, so the provider's default lifetime applies (the docs give 5 minutes for Anthropic).
- Inference from that order, not measured: when history grows, the editable chat files that follow it shift position and are likely written to the cache again instead of read.
- In code, add_cache_headers is true only if --cache-prompts is set AND the model's cache_control setting is true. ModelSettings.cache_control defaults to False.
- v0.86.2 model-settings.yml has Claude entries only up to opus-4-6, sonnet-4-5 and haiku-4-5. The main branch adds up to Opus 4.7 and Sonnet 4.6. Neither has a Claude 5.x entry.
- For an unknown name such as claude-opus-5-6, v0.86.2 generic settings match no branch: edit_format stays 'whole', use_repo_map False, cache_control False. With no weak_model_name, the main model is used as its own weak model.
- The weak model is used for commit messages and chat history summarization. --editor-model is used in architect mode.
- Architect mode makes two LLM requests per change (the architect proposes, the editor writes the edits). The docs warn it can take longer and cost more. --auto-accept-architect defaults to True.
- Repo map: tree-sitter symbols ranked by a graph algorithm, with a default budget of 1k tokens (--map-tokens, 0 disables). It can grow well past that when no files are in the chat (--map-multiplier-no-files, default 2).
- Repo map tags are cached by file path in .aider.tags.cache.v3 (or v4 with the tree-sitter language pack) at the repo root. An entry is reused only if the file mtime matches; in the get_tags check this is mtime, not a content hash. --map-refresh takes auto, always, files or manual.
- History summarization (main branch history.py) keeps a recent tail of about half of max_tokens and replaces the older head with one user-role summary message. It recurses to a limited depth. Head messages beyond the summarizer's input limit are silently left out of the summary input.
- --cache-keepalive-pings N (default 0) sends a max_tokens=1 request about every 4 min 55 s. The interval can be overridden with AIDER_CACHE_KEEPALIVE_DELAY.
- Cost: Aider tries litellm.completion_cost first. Its fallback hardcodes cache write at 1.25x input and cache hit at 0.10x input for Anthropic-style models. The brief's Opus 5.6 prices are a 0.05x cached read and a 2x one-hour write.
- The usage report prints 'Tokens: N sent, N cache write, N cache hit, N received' plus message and session cost. The cache parts appear only when nonzero. The caching docs say cache statistics and costs are not available while streaming.
- The scripting page says the Python API (Coder.create, coder.run) is not officially supported or documented and may change without backwards compatibility.
- The slash-command page documents no MCP or plugin mechanism. /run can add shell command output to the chat, /load runs commands from a file, and /read-only adds reference files.

**Recommendations**
- Treat Aider as a later, outside-in connection after Claude Code. A wrapper runs the scout and the plain-code checks, writes a small notes file, then calls `aider --message-file task.txt --read notes.md ... --cache-prompts --no-stream`.
- Mark 'the strong model picks by key during the conversation' as not supported by any documented Aider extension point. Key selection has to happen in the wrapper before the call, or by the user with /run of a lookup command.
- Keep the CLI as the integration surface. Do not build on the Python API, which the docs call unsupported.
- Keep the injected notes small and stable for a session, since --read content sits early in the cached prefix and a change there invalidates everything after it (the latter follows from prefix caching).
- Ship a .aider.model.settings.yml entry for each exact model ID used, setting cache_control: true, weak_model_name (for example anthropic/claude-haiku-5-5), edit_format: diff and use_repo_map. Add a .aider.model.metadata.json entry for context limits and prices. Check that cache write and cache hit counts are nonzero before trusting any caching result.
- For replays and paid tests, recompute dollars from raw token counts with the brief's price table. Do not use Aider's printed cost.
- Pin aider-chat==0.86.2, use Python 3.10 to 3.12, and use full model IDs instead of the sonnet, opus or flash aliases.
- For controlled tests, set --no-auto-commits or work in a throwaway copy, pass --yes-always and --no-analytics, and record --llm-history-file. Keep --cache-keepalive-pings at 0 unless pings are priced in. Whether the LLM history file holds usage figures was not verified.
- In the list of existing open projects, record Aider as Apache-2.0 with repo map, architect/editor split, cheap weak model for summaries and prompt caching, and do not rebuild these inside Aider. Its mtime-keyed tag cache is prior art for the index layer, while the build's content hashes remain the freshness proof.

**current version:** aider-chat 0.86.2 (PyPI, 2026-02-12)

**api surface**
- `aider --message/-m "<task>"` or `--message-file/-f <file>`: one request, apply edits, exit
- `--read <file>` (repeatable), `read:` in .aider.conf.yml, or `/read-only <file>`: read-only context that is cached when caching is on
- `--model`, `--weak-model`, `--editor-model`, `--architect` / `--chat-mode architect`, `--[no-]auto-accept-architect`
- `--cache-prompts`, `--cache-keepalive-pings N`, `--no-stream`
- `--map-tokens N` (0 disables), `--map-refresh auto|always|files|manual`, `--map-multiplier-no-files`
- `--max-chat-history-tokens`, `--restore-chat-history` (default False), `/clear`, `/reset`, `/tokens`
- `/run <cmd>` (alias `!`), `/load <file>` or `--load <file>`, `--test-cmd`, `--auto-test`, `--lint-cmd`
- `--yes-always`, `--dry-run`, `--no-auto-commits`, `--no-analytics`, `--llm-history-file`, `--chat-history-file` (default .aider.chat.history.md)
- `.aider.model.settings.yml` / `--model-settings-file`: name, edit_format, weak_model_name, editor_model_name, use_repo_map, cache_control, caches_by_default, use_temperature, extra_params
- `.aider.model.metadata.json` / `--model-metadata-file`: context limits and per-token costs, keyed by fully qualified model name
- Environment forms of options, for example AIDER_MODEL, AIDER_WEAK_MODEL, AIDER_CACHE_PROMPTS; AIDER_CACHE_KEEPALIVE_DELAY for the ping interval

**pitfalls**
- Claude 5.x models have no built-in settings, so --cache-prompts has no effect, the edit format falls back to 'whole', and the main model also does the weak-model work unless a settings file is supplied.
- The fallback cost code uses 1.25x write and 0.10x read, which does not match the brief's prices. Whether the bundled litellm prices Claude 5.x correctly was not verified [uncertain].
- The DeepSeek-style fallback cost branch in v0.86.2 subtracts a per-token price from the prompt token count, which looks like a bug.
- The install page says pip and pipx support Python 3.9 (pip 3.9-3.12, pipx 3.9-3.12), but 0.86.2 requires Python 3.10 or later and 3.9 was dropped in 0.83.0. On Python 3.13+ pip may resolve a very old release [uncertain].
- Aliases such as sonnet, opus, flash and gemini were repointed several times in 2025 (0.84.0, 0.85.0), so recorded or replayed runs should name full model IDs.
- 0.83.0 dropped Python 3.9. 0.76.0 deprecated the remove_reasoning setting (use reasoning_tag) and model shortcut flags such as --opus (use --model).
- The main branch holds unreleased changes (newer model entries, /ok and others), so docs read from main may describe things that 0.86.2 lacks.
- The scripting page mentions --yes while the options reference lists --yes-always; use --yes-always.
- Development appears slow: no release after February 2026, and the last main commit is reported as about 22 May 2026 by a search result only [uncertain].
- No native MCP support; this rests on its absence from the commands page, and third-party reports of open issues and pull requests were not opened [uncertain].
- --auto-commits is on by default, so a test run changes git history unless disabled.
- Keep-alive pings are extra billed requests; whether Aider includes them in its session cost was not verified [uncertain].

*As of: 2026-12-25; aider-chat 0.86.2 (released 2026-02-12); documentation and history.py/repomap.py read from the main branch, model and caching code checked against tag v0.86.2 where stated in the findings*

**Sources**
- [aider-chat 0.86.2 on PyPI](https://pypi.org/project/aider-chat/0.86.2/) (official-docs) -- "Requires: Python <3.13, >=3.10; 0.86.2 released Feb 12, 2026"
- [Aider docs: Installation](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/install.md) (official-docs) -- "pipx install aider-chat"
- [Aider release history (HISTORY.md)](https://raw.githubusercontent.com/Aider-AI/aider/main/HISTORY.md) (official-docs) -- "v0.83.0: dropped Python 3.9 support; v0.80.0: warns when --stream and --cache-prompts are used together"
- [Aider docs: Prompt caching](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/caching.md) (official-docs) -- "cost savings and faster coding"
- [Aider docs: Options reference](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/config/options.md) (official-docs) -- "--cache-prompts default False; --weak-model for commit messages and chat history summarization"
- [Aider docs: Scripting aider](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/scripting.md) (official-docs) -- "The python scripting API is not officially supported or documented"
- [Aider docs: Repository map](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/repomap.md) (official-docs) -- "Default token budget is 1k tokens, set by --map-tokens"
- [Aider docs: In-chat commands](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/commands.md) (official-docs) -- "/run: run a shell command and optionally add the output to the chat"
- [Aider docs: Chat modes](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/modes.md) (official-docs) -- "can take longer and increase costs"
- [Aider docs: Advanced model settings](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/config/adv-model-settings.md) (official-docs) -- "Files loaded last will take priority."
- [Aider docs: Coding conventions](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/conventions.md) (official-docs) -- "aider --read CONVENTIONS.md"
- [aider/coders/chat_chunks.py (v0.86.2)](https://raw.githubusercontent.com/Aider-AI/aider/v0.86.2/aider/coders/chat_chunks.py) (repo) -- "{"type": "ephemeral"}"
- [aider/coders/base_coder.py (v0.86.2)](https://raw.githubusercontent.com/Aider-AI/aider/v0.86.2/aider/coders/base_coder.py) (repo) -- "if cache_prompts and self.main_model.cache_control:"
- [aider/coders/base_coder.py (main)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/coders/base_coder.py) (repo) -- "delay = 5 * 60 - 5"
- [aider/models.py (v0.86.2)](https://raw.githubusercontent.com/Aider-AI/aider/v0.86.2/aider/models.py) (repo) -- "ModelSettings: cache_control defaults to False"
- [model-settings.yml (v0.86.2)](https://raw.githubusercontent.com/Aider-AI/aider/v0.86.2/aider/resources/model-settings.yml) (repo) -- "Newest Claude entries: claude-opus-4-6, claude-sonnet-4-5, claude-haiku-4-5"
- [model-settings.yml (main)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/resources/model-settings.yml) (repo) -- "Highest Claude versions: Opus 4.7, Sonnet 4.6, Haiku 4.5"
- [aider/repomap.py](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/repomap.py) (repo) -- "if val is not None and val.get("mtime") == file_mtime:"
- [aider/history.py](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/history.py) (repo) -- "ChatSummary keeps the recent tail and summarizes the older head"
- [Aider LICENSE.txt](https://raw.githubusercontent.com/Aider-AI/aider/main/LICENSE.txt) (repo) -- "Apache License, Version 2.0"


### Official documentation: SQLite FTS5
*Find the OFFICIAL documentation for "SQLite FTS5": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

SQLite FTS5 can serve the build's plain-word question match, while exact key lookup belongs in an ordinary table (a B-tree, so O(log n) rather than hash O(1)). The newest release tag I found in the official GitHub mirror is 3.55.0, and FTS5 must be compiled in (SQLITE_ENABLE_FTS5, or configure --fts5 or --all). The proxy refused sqlite.org, so the official FTS5 page and release notes were NOT opened: API facts below come from the mirror's source code, and release history and security advisories come from search results only and are [uncertain].

**Key findings**
- Version: the mirror's version-3.55.0 ref has VERSION 3.55.0, a fetch of version-3.55.1 returned 404, and master reads 3.56.0, which I take to be the development version. The 3.55.0 release date of 2026-12-07 comes from a search summary only [uncertain].
- Enabling: autosetup maps the fts5 flag to -DSQLITE_ENABLE_FTS5, and --all includes it. In main.mk the define appears only in two fuzz-test option sets, so a plain source build should not be assumed to include FTS5. The source also has loadable-extension entry points (sqlite3_fts5_init).
- Table options parsed in 3.55.0 and master include prefix (lengths 1 to 999), tokenize, content, content_rowid (external content only), contentless_delete, contentless_unindexed, columnsize, detail (full, column or none modes), locale and tokendata. Unknown options are an error.
- Special INSERT commands include delete, delete-all, rebuild, optimize, merge, integrity-check and flush; other names are treated as config settings. rebuild is refused on contentless tables, and delete is refused on contentless_delete=1 tables.
- bm25() uses fixed k1=1.2 and b=0.75, takes optional per-column weights (default 1.0), and returns the negated score, so better matches sort first in ascending order. A term whose IDF would be zero or negative is floored to 1e-6.
- Query syntax: unquoted barewords allow only ASCII letters, digits, underscore, the substitute character (0x1A) and non-ASCII characters. AND, OR, NOT and NEAR are case-sensitive. A double quote inside a quoted string is written twice. Nesting depth defaults to 256.
- Tokenizers: unicode61 is configured with remove_diacritics (default 1), categories (default 'L* N* Co'), tokenchars and separators. porter wraps another tokenizer (unicode61 by default) and leaves tokens under 3 or over 64 bytes unstemmed. trigram produces three-character tokens and accepts case_sensitive and remove_diacritics.
- Defaults in the config source: secure-delete is 0, automerge 4, usermerge 4, crisismerge 16, pgsz 4050. secure-delete cannot be used on contentless_delete=1 tables.
- Release history from search results, pages not opened: 3.50.0 (2025-05-29) added locale=1, contentless_unindexed=1 and the fts5_tokenizer_v2 API; 3.51.0 (2025-11-04) improved FTS5 error messages; later patch releases fixed FTS5 bugs [uncertain].
- Security, from search results only: CVE-2026-11824, a heap overflow triggered by MATCH on a crafted database, is reported fixed in 3.53.2. Reports disagree on whether all later FTS5 CVEs are fixed in 3.55.0; one says some fixes are only on trunk and one reports an open use-after-free (CVE-2026-154741) [uncertain].

**Recommendations**
- Keep entries in an ordinary table with the key as PRIMARY KEY and do freshness checks and drops there. Use FTS5 only to turn a plain-word question into candidate keys.
- Index the question and symbol names in an external-content FTS5 table, kept in step by AFTER INSERT, UPDATE and DELETE triggers. On removal, pass the old column values to the 'delete' command [uncertain].
- Consider tokenize = "unicode61 tokenchars '_'" so snake_case names stay whole. camelCase is not split by this tokenizer, so have deterministic code add the split words to an indexed column. Use a separate trigram table only if substring search is needed.
- Never pass the model's or user's text straight to MATCH. Have code split it into terms, double any internal quotes, wrap each term in double quotes, join them with OR, limit the term count, and bind the result as a parameter.
- Do not use a fixed bm25 score as the proof of a match: scores depend on the corpus, and very common terms are floored near zero. Treat FTS5 hits as candidates, then check them with plain code (term coverage, symbol ids, file hashes), with an explicit no-match path.
- At start-up, create a temporary FTS5 table to confirm the module exists. If it fails, report it and fall back to exact-key lookup.
- Store the database outside the repository and never open one supplied by a repository. Use the newest patched SQLite the platform offers and check the vendor advisory too, since distributions backport fixes and the version number alone can mislead [uncertain].
- Before the spec relies on version history, security status or the external-content rules, someone with access should read sqlite.org/fts5.html and sqlite.org/changes.html.

**current version:** 3.55.0 (newest release tag found in the official mirror; not confirmed on sqlite.org)

**api surface**
- Build or enable: -DSQLITE_ENABLE_FTS5, ./configure --fts5 or --all
- CREATE VIRTUAL TABLE entry_fts USING fts5(question, symbols, content='entry', content_rowid='id', tokenize="unicode61 tokenchars '_'")
- AFTER INSERT, UPDATE and DELETE triggers on the entry table to keep entry_fts in step
- INSERT INTO entry_fts(entry_fts, rowid, question, symbols) VALUES('delete', old.id, old.question, old.symbols)
- SELECT rowid, bm25(entry_fts, w_question, w_symbols) AS score FROM entry_fts WHERE entry_fts MATCH ?1 ORDER BY score LIMIT ?2
- INSERT INTO entry_fts(entry_fts) VALUES('rebuild')
- INSERT INTO entry_fts(entry_fts, rank) VALUES('integrity-check', 1) to compare the index with the content table [uncertain]
- INSERT INTO entry_fts(entry_fts) VALUES('optimize')
- INSERT INTO entry_fts(entry_fts, rank) VALUES('secure-delete', 1)

**pitfalls**
- FTS5 may be absent from a given SQLite build, so test for it at run time.
- Raw text containing '.', '-', '/', ':' or '(' can cause a syntax error or be read as query syntax. Quote every term.
- Underscore is allowed in a query bareword, but the default unicode61 categories do not treat it as part of a token, so snake_case names are split unless tokenchars is set.
- trigram indexes three-character tokens, so expect no substring match for terms shorter than three characters.
- External-content tables can silently fall out of step with the content table if a write bypasses the triggers or the wrong old values are given to 'delete' [uncertain].
- secure-delete is off by default, so removed terms may stay in the database file until segments are merged. This matters if an entry ever held a secret; enabling it may also stop older SQLite versions reading the table [uncertain].
- Contentless-delete tables (reported as added in 3.43.0) may keep deleted rows in bm25 totals, so scores can drift; this comes from one third-party report [uncertain].
- A crafted database file is the reported attack route for CVE-2026-11824, and FTS5 security status around 3.55.0 is unsettled in secondary reports [uncertain].
- No breaking change to the FTS5 SQL interface in 2024 to 2026 showed up in the searches, but the official release log was not read, so this is not confirmed [uncertain].

*As of: 2026-12-25; source code read at the version-3.55.0 and master refs of the official mirror. sqlite.org documentation not opened.*

**Sources**
- [SQLite README (official GitHub mirror; project documentation, not the FTS5 manual)](https://raw.githubusercontent.com/sqlite/sqlite/master/README.md) (official-docs) -- "If you are reading this on GitHub or some other Git repository or service, then you are looking at a mirror."
- [VERSION at version-3.55.0](https://raw.githubusercontent.com/sqlite/sqlite/version-3.55.0/VERSION) (repo) -- "3.55.0"
- [VERSION on master](https://raw.githubusercontent.com/sqlite/sqlite/master/VERSION) (repo) -- "3.56.0"
- [autosetup/sqlite-config.tcl](https://raw.githubusercontent.com/sqlite/sqlite/master/autosetup/sqlite-config.tcl) (repo) -- "fts5 -DSQLITE_ENABLE_FTS5 {sqlite-affirm-have-math fts5}"
- [main.mk](https://raw.githubusercontent.com/sqlite/sqlite/master/main.mk) (repo) -- "-DSQLITE_ENABLE_FTS5"
- [ext/fts5/fts5_config.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_config.c) (repo) -- "contentless_delete=1 requires a contentless table"
- [ext/fts5/fts5_config.c at version-3.55.0](https://raw.githubusercontent.com/sqlite/sqlite/version-3.55.0/ext/fts5/fts5_config.c) (repo) -- "Checked for presence: contentless_delete, contentless_unindexed, locale, tokendata, secure-delete, insttoken."
- [ext/fts5/fts5_main.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_main.c) (repo) -- "'rebuild' may not be used with a contentless fts5 table"
- [ext/fts5/fts5_expr.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_expr.c) (repo) -- "fts5 expression tree is too large (maximum depth %d)"
- [ext/fts5/fts5_buffer.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_buffer.c) (repo) -- "return (t & 0x80) || aBareword[(int)t];"
- [ext/fts5/fts5_aux.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_aux.c) (repo) -- "const double k1 = 1.2;"
- [ext/fts5/fts5_tokenize.c](https://raw.githubusercontent.com/sqlite/sqlite/master/ext/fts5/fts5_tokenize.c) (repo) -- "if( nToken>FTS5_PORTER_MAX_TOKEN || nToken<3 ) goto pass_through;"


### Official documentation: DeepSeek API
*Find the OFFICIAL documentation for "DeepSeek API": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 3 years (2024 to December [OSA: truncated, the planner wrote 96 characters].*

DeepSeek's API takes OpenAI-style and Anthropic-style requests, so this build can use it as an optional provider, with deepseek-flash as a scout and automatic prefix caching with no write fee. The main official docs site, api-docs.deepseek.com, was refused by the proxy here; the only DeepSeek-published material opened is its GitHub integration guides, and parts of those are out of date. Model and price data come from the community-maintained models.dev repository, while facts seen only in search results are marked [uncertain]. At the listed prices, deepseek-flash costs more than Claude Haiku 5.5 for uncached input and output on prompts up to 100,000 tokens, so it is not a 'cheaper model' in every case.

**Key findings**
- No official page confirming a single API version was opened. models.dev lists 'deepseek-flash' as serving DeepSeek-V4.1-Flash-1214 and 'deepseek-v4-pro' as serving DeepSeek-V4-Pro-0813 (generally available 2026-08-13).
- Both of those models are listed with a 1,048,576-token context window and up to 393,216 output tokens (models.dev; the limits were read for both files).
- deepseek-flash off-peak price per million tokens, per models.dev: input 0.15, cached read 0.003, output 0.60, no cache-write price. Peak is twice that: 0.30, 0.006 and 1.20.
- deepseek-v4-pro off-peak price, per models.dev: input 0.66, cached read 0.022, output 1.98, no cache-write price. Peak is twice that: 1.32, 0.044 and 3.96.
- Peak hours are 01:00-04:00 and 06:00-10:00 UTC, Monday to Friday, excluding Chinese public holidays (models.dev).
- Against the brief's Haiku 5.5 prices (0.10 input, 0.50 output, 0.01 cached read up to 100,000 tokens): deepseek-flash is dearer on uncached input and output and cheaper on cached reads. Above 100,000 tokens, where Haiku costs five times as much, deepseek-flash is cheaper on all three even at peak. This comparison is arithmetic on the listed prices.
- Caching is an automatic disk cache with no time-to-live setting and no write price (models.dev). A hit needs an exact match on a stored prefix unit, the cache is best-effort, building it takes seconds, and unused entries are cleared after a few hours to a few days [uncertain].
- The 2024 caching launch note says storage works in units of 64 tokens and shorter content is not cached; the current guide may not state this [uncertain].
- DeepSeek's own Claude Code guide sets ANTHROPIC_BASE_URL to https://api.deepseek.com/anthropic, sets ANTHROPIC_AUTH_TOKEN to a DeepSeek key, and maps the Opus and Sonnet slots to 'deepseek-v4-pro[1m]' and the Haiku slot to 'deepseek-v4-flash[1m]'.
- On the Anthropic-style endpoint, names starting 'claude-opus' are mapped to deepseek-v4-pro, while 'claude-sonnet' and 'claude-haiku' names are mapped to deepseek-flash [uncertain].
- On the Anthropic-style endpoint, cache_control is ignored, cache_creation_input_tokens is always 0, cache hits appear in cache_read_input_tokens and input_tokens excludes them [uncertain].
- models.dev reports live checks where changing reasoning effort, the thinking switch or the tool list between turns dropped the cache; for deepseek-flash, cache hits fell to 0-256 tokens.

**Recommendations**
- Treat DeepSeek as one provider adapter behind the model-neutral scout interface, not as the default scout. Choose it by computed cost, using prompt size, expected cache hits and the UTC hour, against Haiku 5.5.
- Call the DeepSeek scout from a separate process (for example the layer's own tool server) with its own key and base URL. Setting ANTHROPIC_BASE_URL for Claude Code as a whole would send the strong model's traffic to DeepSeek too; this is an inference from how the official guide configures it.
- Always send explicit DeepSeek model ids, and record the model name returned with each response. Do not rely on claude-* name mapping.
- In the cost script, model DeepSeek caching as no write fee, no guaranteed lifetime and no guaranteed hit. Count savings from the hit tokens the response actually reports, and include a zero-hit bad case.
- Keep the scout's system text, tool list, thinking switch and effort level fixed across calls, and put the changing question at the end.
- For short exact-format scout answers, consider turning thinking off, since reasoning is billed at the output rate. Check answer quality in a replay first.
- If thinking stays on with tools, keep reasoning_content (OpenAI style) or the thinking blocks (Anthropic style) in the history unchanged.
- Before building the adapter, someone with access should open the official pricing, caching, thinking-mode and Anthropic API pages on api-docs.deepseek.com and confirm every [uncertain] item. Mark DeepSeek's extension points as not verified until then.
- Do not copy prices or model ids from DeepSeek's GitHub agent guides into the script, because they differ from the newer figures.
- Check DeepSeek's data-retention and data-location terms before sending repository code to it. Those terms were not researched here.

**current version:** There is no single library-style version. The current model ids are deepseek-flash (DeepSeek-V4.1-Flash-1214, 2026-12-14) and deepseek-v4-pro (DeepSeek-V4-Pro-0813), taken from models.dev and not confirmed on the official page [uncertain].

**api surface**
- Installation: an API key from https://platform.deepseek.com/ used with an OpenAI-compatible or Anthropic-compatible client; models.dev names the key variable DEEPSEEK_API_KEY
- OpenAI style: base URL https://api.deepseek.com, endpoint /chat/completions
- Anthropic style: base URL https://api.deepseek.com/anthropic, messages at /anthropic/v1/messages
- Claude Code settings in the official guide: env.ANTHROPIC_BASE_URL, env.ANTHROPIC_AUTH_TOKEN, env.ANTHROPIC_MODEL, env.ANTHROPIC_DEFAULT_OPUS_MODEL, env.ANTHROPIC_DEFAULT_SONNET_MODEL, env.ANTHROPIC_DEFAULT_HAIKU_MODEL
- Model ids: deepseek-flash, deepseek-v4-pro
- Output limit: max_tokens
- Thinking: thinking.type (enabled or disabled); effort low, high or max through reasoning_effort (Chat Completions) or output_config.effort (Anthropic style)
- Cache reporting, OpenAI style: usage.prompt_cache_hit_tokens, and usage.prompt_cache_miss_tokens [uncertain]
- Cache reporting, Anthropic style: usage.cache_read_input_tokens and usage.input_tokens [uncertain]
- Streaming usage: stream_options.include_usage

**pitfalls**
- The names deepseek-chat and deepseek-reasoner were scheduled to stop working on 2026-07-24 at 15:59 UTC; during the notice period both pointed to deepseek-v4-flash, without and with thinking [uncertain].
- Peak and off-peak pricing took effect on 2026-08-16 at 16:00 UTC, so the same job can cost twice as much depending on the hour [uncertain].
- deepseek-v4-flash is now temporarily routed to deepseek-flash (V4.1), so an old id can silently change model [uncertain].
- DeepSeek's GitHub guides still use V4 ids, and the Pi guide lists older prices (Pro 1.74 input and 3.48 output; Flash 0.14 and 0.28) that do not match the newer models.dev figures.
- With tools in thinking mode, leaving out earlier reasoning_content returns HTTP 400 [uncertain].
- models.dev says required or named tool_choice returns 400 in thinking mode on Chat Completions.
- models.dev says max_completion_tokens is ignored on Chat Completions (use max_tokens), top_k is not supported, and thinking.budget_tokens is ignored on the Anthropic-style endpoint.
- The Anthropic style is only partly compatible: cache_control and disable_parallel_tool_use are ignored, so explicit cache breakpoints and one-hour storage do not carry over [uncertain].
- Changing thinking, effort or the tool list between turns loses the cached prefix (models.dev live checks).
- Late system messages behave differently by model in models.dev: for deepseek-v4-pro they are moved to the front and break the cache, while the deepseek-flash check kept the cache. Put changing content in user messages.

*As of: 2026-12-25. Price and model data are from models.dev files whose latest recorded checks are 2026-12-14 and 2026-12-15. The official docs site could not be opened.*

**Sources**
- [Claude Code integration guide, DeepSeek's official awesome-deepseek-agent repository](https://raw.githubusercontent.com/deepseek-ai/awesome-deepseek-agent/main/docs/claude_code.md) (official-docs) -- "ANTHROPIC_DEFAULT_HAIKU_MODEL: deepseek-v4-flash[1m]"
- [Pi agent integration guide, DeepSeek's official awesome-deepseek-agent repository](https://raw.githubusercontent.com/deepseek-ai/awesome-deepseek-agent/main/docs/pi_mono.md) (official-docs) -- ""requiresReasoningContentOnAssistantMessages": true"
- [awesome-deepseek-agent README (DeepSeek official repository)](https://raw.githubusercontent.com/deepseek-ai/awesome-deepseek-agent/main/README.md) (repo) -- "DeepSeek-native coding agent that runs in the terminal — cache-first loop, MCP-native."
- [models.dev: DeepSeek provider entry](https://raw.githubusercontent.com/anomalyco/models.dev/dev/providers/deepseek/provider.toml) (repo) -- "@ai-sdk/openai-compatible"
- [models.dev: deepseek-flash model entry](https://raw.githubusercontent.com/anomalyco/models.dev/dev/providers/deepseek/models/deepseek-flash.toml) (repo) -- "three thinking effort levels: low / high / max"
- [models.dev: deepseek-v4-pro model entry](https://raw.githubusercontent.com/anomalyco/models.dev/dev/providers/deepseek/models/deepseek-v4-pro.toml) (repo) -- "deepseek/deepseek-v4-pro-0813"


### Separate exploring agents and cheaper models as explorers
*What do FastContext, CodeNib, CodeGrep, 2608.29675 and similar work measure when a separate or cheaper explorer finds code for a strong coding agent: return format (pointers or prose), precision needed before it helps, effect on total cost with caching, and how often the main agent reads again?*

The one explorer README I could open (FastContext) returns pointers only (file paths and line ranges) and reports token and score gains, not a cache-priced dollar saving; its paper, CodeNib, CodeGrep and 2608.29675 could not be opened here, so their numbers below are [uncertain] leads. Nothing I opened gives a precision level above which an explorer starts to pay, so the build has to measure that itself. The closest evidence on reading again is a secondhand report that in Claude Code about half of redundant retrieval crosses the subagent boundary, costing 3.73% of task cost [uncertain]. For this build, have the scout return checked pointers, let plain code hand the strong model the exact bytes of only the ranges it picks, and count re-read tokens and total dollars per correctly finished job.

**Key findings**
- ACCESS LIMIT (2026-12-25): fetches of arxiv.org, huggingface.co, aclanthology.org and several vendor blogs were refused from this environment. FastContext (2606.14066), CodeNib (2607.25431), CodeGrep (2608.05886), 2608.29675, 2609.30725, 2611.22238 and 2611.33098 were NOT OPENED, either in full or as abstract pages. What is said about them comes from search-tool summaries, is marked [uncertain], and they are left out of 'sources'. The spec should mark them 'not opened' unless another step reads them.
- FastContext, repository README (a copy under evalstate/fastcontext, not confirmed as Microsoft's own): the return is 'a short <final_answer> block with file paths and line ranges'. It reports end-to-end score up by up to 5.5 points and up to 60.3% fewer main-agent tokens across SWE-bench Multilingual, SWE-bench Pro and SWE-QA, and carries an MIT badge (LICENSE file not opened). These are best-case token figures, not dollars.
- FastContext paper, search summaries only: a standalone file-level F1 of 73.71 on SWE-bench Verified [uncertain]; the explorer cost estimate applies no cache discount [uncertain]; secondary sources disagree on the SWE-bench Pro gain (+5.5 vs +2.5 points) [uncertain]. No measured rate of the main agent reading again was found [uncertain]. URL: https://arxiv.org/abs/2606.14066
- 2608.29675, 'Cost-Effective Repository Exploration for Agentic Issue Localization' (search summary only): five explorer models on one read-only interface; cheaper ones keep about 78-94% of the reference Hit@3 and 73-92% of its F1, with 84-95% fewer tokens and 41-88% less time [uncertain]. A soft handoff tolerates lower F1 if early ranking is good, while a hard handoff needs high F1 or exact match [uncertain]. It appears to measure localization, not end-to-end cost per solved job with a strong agent [uncertain]. URL: https://arxiv.org/pdf/2608.29675
- CodeGrep (search summary only): a 14B retrieval agent returns candidate files to a frozen downstream agent; on 500 SWE-bench Verified tasks resolve rate went 25.8% to 27.0%, rounds -15% and tokens -19% on resolved tasks [uncertain]. The retriever's own tokens are not counted, so no net system saving is claimed [uncertain]. The downstream agent is weak compared with this build's strong model [uncertain]. URL: https://arxiv.org/abs/2608.05886
- CodeNib: the README gives the current title as 'A Multi-View Data System for Serving Repository Context to Coding Agents', Apache 2.0, with an MCP server for definitions, callers and source. Search summaries of the paper say that with Claude Haiku 5.5 as the agent itself, a ranked file list cut model cost 40% on 633 issues and 27% on 412 SWE-bench Pro tasks with recall within one point [uncertain], and that nine ways of delivering the list raised no agent's recall reliably [uncertain]. That is an index helping an agent, not a scout serving a stronger one.
- Reading again, 2609.30725 (search summaries only): in Claude Code about 50.15% of subsumed (already covered) retrieval is the main agent reading what a subagent had read, adding 3.73% of task cost; the stated cause is that subagents return summaries rather than raw code [uncertain]. URL: https://arxiv.org/abs/2609.30725
- Evidence both ways on total cost (search summaries only): 2611.33098 (Delegent) reports 67% lower FRONTIER cost on long-horizon coding when subagent calls go to a 27B small model, with no loss [uncertain]. 2611.22238 reports that added context is paid again on every later request and that retrieved code can cut search yet raise cost [uncertain]. URLs: https://arxiv.org/abs/2611.33098 , https://arxiv.org/abs/2611.22238
- SWE-Explore README: explorers are judged 'at a fixed ranked-region budget', and line precision is 'predicted core lines divided by predicted lines'. It gives a ready metric for scout output, but the README states no precision threshold and its results table is an image.
- Claude Code docs today: built-in Explore uses the parent conversation's model, not a cheap one (with a Fable parent it runs Opus or stays Fable, depending on how you connect). A user or project subagent named 'Explore' with model: haiku overrides it. It has Bash and MCP tools but no Edit or Write. CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS=1 (v2.1.198+) removes Explore and Plan. The docs do not specify Explore's return format or how often the main agent reads again.
- Claude Code caching: a subagent's first request does not read the parent's cache, subagents default to a 5-minute TTL, and the call and result are appended so the parent's prefix stays intact. A fork shares the parent's cache but also runs on the parent's model, so a fork is not a cheap scout. On an API key, cloud provider or usage credits the MAIN conversation also defaults to 5 minutes ($5/MTok write on Opus 5.6), not one hour ($8), unless promptCacheTtl is set.
- Claude Code docs: while fork mode is on (default from v2.1.302, and earlier from v2.1.232 in interactive terminals), Claude cannot wait for a subagent other than web-fetch in interactive terminal, VS Code or desktop sessions. A subagent scout therefore runs in the background there, where the main agent could search in parallel (that risk is my inference, not measured).
- Claude Code Edit rule: newer models can edit a file they have not read when reading it would not need a permission prompt and the Read tool is available; Opus 4.6, Haiku 4.5 and older must read first. A Bash view with cat, head, sed -n, grep or rg on one file also counts. So a re-read before editing is not strictly forced for Opus 5.6, provided old_string matches the current file exactly and uniquely.
- Prices checked on the Anthropic price page, 2026-12-25: all figures in the brief match (Opus 5.6 $4/$20/$0.20 read/$8 1h write; Sonnet 5.6 $2/$10/$0.10/$4; Haiku 5.5 $0.10/$0.50/$0.01/$0.20, five times higher over 100,000 prompt tokens). Also listed: 5-minute writes of $5, $2.50 and $0.125. The Haiku length tier counts cached tokens and applies per request.

**Recommendations**
- Return format from scout to code: pointers only, as path, start-end lines, content hash, symbol id, a role tag (edit site, caller, test, config) and at most one short 'why' line. Make plain code reject any pointer that does not exist or whose hash does not match. Treat the scout's prose as a hint, never as evidence.
- Do not give the strong model a summary alone. After it picks keys, have code return the exact current bytes of those ranges under a hard token budget, with enough surrounding lines for a unique old_string. This targets the summary-then-re-read pattern [uncertain] and uses the Edit rule, while the budget guards against the added-context cost [uncertain]. Price the extra request a pick-then-fetch step adds; for a small, high-confidence set, return the bytes in the first reply.
- In Claude Code, connect first as an MCP tool that code serves and that calls Haiku inside the call, so the main agent gets the result in the same step. A subagent named Explore with model: haiku is the fallback and the rival to beat. Check MCP blocking and time-out behaviour before relying on it; I did not verify it.
- State the mechanism for using the scout instead of reading: a PreToolUse hook on Read, Grep, Glob and Bash that answers or redirects when a fresh entry covers the request, plus a short instruction. Delegent's summary says a short instruction carried most of its saving [uncertain]. Do not block reads outright, because a wrong scout must be recoverable.
- Measure reading again from transcripts: re-read rate = tokens of file lines the main agent loads through Read, Grep or Bash that the scout already covered, divided by tokens the scout covered. Split it into 'covered and delivered' and 'covered but not delivered', and report its dollars at write price plus later cached reads. Count Bash cat, sed and grep, not only Read.
- Put break-even in code: net = [T_self*(1-q) - P]*(w + r*R) + dN*(C*r + o*out) - S - O, where T_self is tokens the main agent would have loaded, q the share it reads anyway, P pointer or evidence tokens, w write price, r cached-read price, R later requests, dN main requests saved (may be negative), C cached prefix, S scout cost and O the main agent's output to make the call. Call the scout only when the predicted net is above zero with a margin.
- Illustration with assumed sizes, not a measurement: a Haiku scout with 60,000 input tokens at $0.125/M plus 2,000 output costs about $0.0085. Add a 150-token Opus call ($0.003) and one extra Opus request over a 50,000-token cached prefix ($0.01): about $0.0215. That needs about 2,700 net Opus tokens kept out at an $8/M write with R=0, or about 1,800 at R=20. So do not call the scout for a lookup of one small known range; use the index.
- Precision: do not copy a threshold from the literature. Set it from free replays using line precision and line recall at a fixed budget (SWE-Explore style) against the lines the finished job actually edited or needed, and compute q and net dollars at each level. Rank edit sites first.
- Avoid claiming savings from FastContext's 'up to 60.3% fewer tokens', CodeGrep's -19% or localization-only token cuts [the latter two uncertain]. They are not total cost per correctly finished job with prompt caching. Count scout tokens, extra turns and failed calls.
- Verdict inputs: 'cheap model ALWAYS the scout' is weak as a rule that every step calls a model. Test the variant 'index or stored entry first, Haiku only on a miss with positive predicted net', and keep the owner's constraint that any finding a model does is done by the cheap one. Keep Haiku's prompt under 100,000 tokens per request.

*As of: 2026-12-25*

**Sources**
- [Claude Code docs: Create custom subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "A user or project subagent named `Explore` overrides the built-in and keeps its own `model` field, so define one with `model: haiku` to run exploration on a lower-cost model."
- [Claude Code docs: Tools reference (Edit tool behavior)](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "Newer models can edit an unread file when reading it wouldn't need a permission prompt and the Read tool is available."
- [Claude Code docs: How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "A subagent starts its own conversation with its own system prompt and tool set, separate from the parent's. Its first request doesn't read the parent's cache"
- [Claude Code docs: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "For simple subagent tasks, specify `model: haiku` in your subagent configuration."
- [Anthropic API pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request's prompt length counts all of its input tokens, including cache reads and cache writes."
- [FastContext README (evalstate/fastcontext copy)](https://raw.githubusercontent.com/evalstate/fastcontext/main/README.md) (repo) -- "a short `<final_answer>` block with file paths and line ranges."
- [CodeNib README](https://raw.githubusercontent.com/sysevol-ai/CodeNib/main/README.md) (repo) -- "CodeNib is licensed under Apache 2.0."
- [SWE-Explore-Bench README](https://raw.githubusercontent.com/Qiushao-E/SWE-Explore-Bench/main/README.md) (repo) -- "evaluates exploration quality at a fixed ranked-region budget"


### Routing and escalation between models for coding
*How are whole coding jobs judged easy before the run, what checks catch a failed cheap attempt, what does small-model-first then escalation save or cost per success (2611.24324, CodeRescue, 2610.34241, TurnCost), and in which settings does handing down raise cost?*

None of the sources I could open shows a reliable way to judge a whole coding job easy before it runs. The build should let plain code decide whether a job is checkable, try the cheap model in a separate capped session, and restart the strong model if the check fails. At list prices a failed Haiku attempt is usually small money, so the binding risks are wrong patches that pass the check, prompts over 100k, and easy jobs being only a small share of spend. No arXiv paper named for this item could be opened (the proxy refused the connection), so every paper figure here is [uncertain] and should be marked 'not opened'.

**Key findings**
- PRICE CHECK (official pricing page, 2026-12-25): input / output / cached read / 1h write per MTok are Opus 5.6 $4/$20/$0.20/$8, Sonnet 5.6 $2/$10/$0.10/$4, and Haiku 5.5 $0.10/$0.50/$0.01/$0.20 up to 100k prompt tokens, five times that above. All match the brief. The page also lists 5-minute writes: $5, $2.50, and $0.125 ($0.625 above 100k).
- PRICE RATIOS (derived): up to 100k, Haiku 5.5 is 40x cheaper than Opus 5.6 on input, output and writes, and 20x on cached reads. Above 100k this falls to 8x and 4x. The whole request is billed at the higher rate, cached part included.
- SWITCHING MODELS: Claude Code docs say each model has its own cache, and after /model the next request reads the entire history with no cache hits. `opusplan` and a skill or command with a `model` value count as switches. A subagent has its own cache and leaves the parent's prefix intact.
- SWITCH COST (derived): for a 100k-token history, an Opus 5.6 cached read costs $0.02 and a fresh 1h write costs $0.80, about 40 turns of cached reads. Claude Code uses the 1h lifetime by default only for the main conversation on a subscription within plan limits. API-key use and subagents default to 5 minutes.
- WHEN HANDING DOWN DOES NOT PAY (Anthropic, internal benchmarks): delegation came out ahead in only two situations, routine work with a long cost tail and work larger than one context window. For one dependent chain, or work fitting one context without a long tail, the orchestrator's model alone at lower effort won in every case measured on earlier models.
- CODING DELEGATION (same page): adding subagents (Sonnet 5.5 on the defect-search run) to Opus 5.5 at medium, with a short delegation prompt, cut cost per attempt 32% but lowered pass rate about 4 points (95% interval 1.3 to 7.1). That saves money but would likely fail a tight 'no worse' margin. Separately, on a defect-search task larger than one context, Opus 5.5 with Sonnet 5.5 subagents cost about a third less at about the same score.
- SAME-MODEL ESCALATION (Anthropic, SWE-bench Pro subset, Opus 5.5): low effort then re-running failures at high solved about 97% at about $0.17 per task, against 95.3% at $0.29 for everything at high. The stated conditions are a failure signal (there, the benchmark's own tests) and extra wall-clock time on failures. The page warns that a checker which passes bad work lets those failures through.
- COST TAIL (same page, a WideSearch run that is not coding): two of 20 problems carried 43% of spend, while the cheapest half carried 10%. If coding spend is similarly skewed, routing easy jobs can save only a few points of the total.
- PRE-RUN JUDGING: the official guidance opened is heuristic only. It says to use a cheaper model for 'lighter, well-scoped tasks' and to try Haiku 5.5 first for 'high-volume work with outputs you can check'. In the part of the hooks reference read, I saw no way for UserPromptSubmit or Stop to change the model; PreModelSwitch can only block a requested switch [uncertain: the page was read in parts].
- CLAUDE CODE LAUNCH CONTROLS: `claude -p` accepts `--model`, `--max-turns` (print mode only, no limit by default), `--max-budget-usd` (print mode only; client-side estimate that spend can pass) and `--output-format json`, which returns `total_cost_usd`.
- CHECK HOOKS: Stop and SubagentStop hooks can return `decision: "block"` with a `reason`. Claude Code ends the turn after 8 consecutive stop-hook continuations by default. SubagentStop receives `agent_transcript_path` and `last_assistant_message`. Prompt-type hooks are a model's judgement, not an exact check.
- BUILT-IN HELPERS ARE NOT CHEAP BY DEFAULT: the built-in Explore subagent runs on the parent's model (with an Opus substitution on some connections when the parent is Fable). `CLAUDE_CODE_SUBAGENT_MODEL` alone does not change Explore or Plan. A custom subagent also inherits the parent model unless `model` is set.
- 2611.24324 timeout cascade [uncertain, not opened]: GLM-4.7-Flash runs first and GLM-4.7 restarts on failure, on SWE-bench Verified. Total GPU-hours fell 16.4% (33.5% on easy tasks alone) with no resolve-rate loss, against 17.9% for a difficulty-aware router. Small versus large resolve rates were 36% vs 68% on medium and 2% vs 36% on hard. The check appears to be the task's own benchmark tests, and cost is GPU time, not API prices.
- CodeRescue 2607.19338 [uncertain, not opened]: reportedly withdrawn at ByteDance's request before internal review. It routes among reflect, replan and escalate after a cheap failure, on competitive-programming style benchmarks, not repository jobs. Failures were 28% cheap-only, 45% escalation-only and 27% either. Its router solved 0.717 at about 35% of always-escalate cost, against 0.686 for always-escalate.
- 2610.34241 [uncertain, not opened]: an Opus 5.5 parent delegating to a local Qwen3-Coder worker cost $0.214 per verified success against $0.136 direct, with 12 of 15 passing under delegation and 15 of 15 direct. A Nemotron arrangement cost about 8.6x direct. This tests delegation inside a job, not routing whole jobs, and the authors say it does not refute cascades.
- TurnCost 2610.15093 [uncertain, not opened]: a cost analysis of 600 recorded trajectories, not a cost-per-success routing test. Delegation raised cost in half of the evaluated settings. It pays only when remaining turns exceed weak-model input price divided by strong-model cached-read price, and truncation by plain code matched delegation. At the brief's prices that threshold is 0.5 turns for Haiku under 100k and 2.5 above (derived).
- Other leads [uncertain, not opened]: SWE-Router (2607.00053) lets a cheap model run a few turns before a learned scorer decides, and restarts the strong model from the original task. 2611.08285 finds other models' results on the same issue predict failure far better (0.92 AUROC) than the run itself (about 0.62); that signal does not exist for a new job.

**Recommendations**
- Verdict to write: 'easy jobs to the cheaper model with a check' is weak if 'easy' is predicted from the job text. Keep a changed version: plain code admits a job only when an exact check exists (ideally a test or reproduction that fails before the change) and scope limits are set. Treat a model-written difficulty score as an unproven hint.
- Run the cheap attempt as a separate headless session or a separate subagent, never by switching the model of a live strong conversation. Cap it with turns, dollars and a time limit, and keep its prompt under 100k tokens.
- On failure, reset the worktree and start the strong model fresh from the original job, adding at most a short plain-code failure record (failing test names, files touched). Do not retry the cheap model repeatedly. Test with and without the record as separate arms.
- Make the check plain code: the patch applies, the build, type and lint checks pass, existing tests pass, the target test goes from fail to pass, only allowed files changed, and tests and check configuration are unchanged from a clean copy. 'Tests pass' alone or a model saying 'done' is not acceptance. With no usable check, send the job straight to the strong model.
- Script formula (derived): saving on admitted jobs = 1 - (c_cheap + c_check)/c_strong - p_fail x (c_retry/c_strong). If the retry costs the same as a direct run, it breaks even at p_fail = 1 - (c_cheap + c_check)/c_strong. Report total expected cost divided by correctly finished jobs.
- Model quality separately from money: with q = share of check-passing cheap patches that are actually wrong, quality loss is at most (1 - p_fail) x q. Require this to be inside the fixed 'no worse' margin, and measure q with hidden tests or human review the cheap model never saw.
- Weight the routing part by the cost share of admitted jobs, not their count: total routing saving cannot exceed that share. Show it with and without the 41% session, and apply routing only to spend not already claimed by the scout or restart parts.
- First test, free: on recorded sessions, count jobs that had an exact check before the run and their share of dollars. If the share is small, stop before buying a paid test. Replays cannot show whether Haiku would have succeeded, so the paid test must measure p_fail and q.
- Add a same-model arm to the paid routing test: Opus at low effort, re-running failures at higher effort. It needs the same check, keeps one provider and model, and is the strongest opened evidence for an escalation saving. It is a comparison arm, not a replacement for the cheap scout.
- For the 'built-in helper on a cheap model' rival, set the model explicitly (a custom or overriding `Explore` subagent with `model: haiku`) and confirm from usage records which model ran. Otherwise the rival silently runs on the strong model.
- Claude Code connection: route at launch with a wrapper around `claude -p`; inside a session use a `model: haiku` subagent with a SubagentStop command hook as the check. In other agents or providers without these, use the same wrapper: separate process, exact check, fresh strong run.
- Security: the docs warn that `claude -p` without `--bare` runs a repository's hooks and connects its MCP servers even in an untrusted folder. Use `--bare` or a sandbox for unattended cheap attempts. Note that `--bare` also skips your own hooks, so the wrapper must run the check itself.

*As of: 2026-12-25 (official Anthropic and Claude Code pages as fetched that day; Anthropic's cost benchmarks are internal, with dated runs from August and September 2026)*

**Sources**
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices."
- [Optimizing for cost and intelligence - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence) (official-docs) -- "In Anthropic's measurements, delegation came out ahead in only two situations"
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache. Switching models recomputes the entire request even when the content is identical."
- [Manage costs effectively - Claude Code Docs](https://code.claude.com/docs/en/costs) (official-docs) -- "Start with Opus for most coding and other complex, multi-step work, and switch to Sonnet, which costs less than Opus, for lighter, well-scoped tasks."
- [Create custom subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Setting `CLAUDE_CODE_SUBAGENT_MODEL` by itself doesn't change the model the built-in Explore and Plan subagents run on."
- [Hooks reference - Claude Code Docs](https://code.claude.com/docs/en/hooks) (official-docs) -- "Claude Code applies an 8-consecutive-continuation cap: after stop hooks have continued the turn eight times in a row, Claude Code overrides the next block and ends the turn."
- [CLI reference - Claude Code Docs](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Limit the number of agentic turns (print mode only). No limit by default."
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "If you omit `--bare`, `claude -p` runs the hooks in a project's `.claude/settings.json` and connects the MCP servers in its `.mcp.json`, even in a folder you've never trusted."
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config) (official-docs) -- "In execution mode: automatically switches to `sonnet` for code generation and implementation"


### Shared or lasting memory and notes for agents, and how they go stale
*How do agent memory stores and shared notes key, validate and expire entries, what staleness and drift failures are reported, and which freshness proofs (content hashes, recompute when inputs change) work for code?*

The Anthropic memory stores I opened use file paths and a short index as keys, with timestamps, pruning or access-based expiry, and I saw no proof in their docs that a note still matches the code. Search results suggest GitHub Copilot and the EA-Graph paper do check notes against cited code [uncertain]. For this build, an entry should be served only if everything it was derived from recomputes unchanged when it is read, including the results of searches such as 'all callers', because hashes of cited spans alone cannot reveal code added elsewhere. arXiv, GitHub and most non-Anthropic pages were refused here, so facts about them come from search results only and are marked [uncertain]; no paper was read, not even its abstract page.

**Key findings**
- Claude Code auto memory is one directory per git repository, shared across worktrees: a MEMORY.md index with one line per memory, plus one topic file per memory. The first 200 lines or 25KB of MEMORY.md load at session start; topic files are read on demand.
- Claude Code auto memory freshness: files with YAML frontmatter get a 'modified' ISO 8601 timestamp, and files stay until Claude or the user edits or deletes them. Near the size limit, Claude is reminded to merge or drop stale entries. The page describes no check of a memory against code.
- Claude Code auto memory skips what it can derive from the codebase, such as architecture, file paths and debugging fixes. So it does not replace a code index layer.
- Claude Code subagents can have persistent memory at user, project or local scope. 'project' scope (.claude/agent-memory/<name>/) is the recommended default and is shareable through version control.
- The Anthropic memory tool (memory_20250818) keys entries by file path under /memories and runs client-side. Its docs advise deleting files not accessed for a long time, stripping sensitive data before writing, capping file size and blocking path traversal. Expiry is left to the application.
- Claude Code FileChanged hooks watch literal filenames from the matcher, plus absolute paths returned in watchPaths. They cannot block a change, and the section lists no additionalContext output. A SessionStart hook can return additionalContext and watchPaths. Hook context strings are capped at 10,000 characters.
- Anthropic's context-engineering article describes agents keeping lightweight identifiers (file paths, stored queries, links) and loading data when needed. It says Claude Code's glob and grep retrieval avoids 'the issues of stale indexing'. This is a point against relying on a lasting index without freshness checks.
- GitHub Copilot Memory (search results only; docs and blog not opened): repository memories carry citations to code, are checked against the current codebase before use, are created only from actions by users with write permission, and expire after 28 days if unused [uncertain].
- GitHub's engineering blog, as summarised by search, reports that citation checking held up against deliberately planted false memories, and that pull request merge rate was 90% with memory against 83% without [uncertain]. These are vendor figures.
- EA-Graph (arXiv 2608.04278, search result only) anchors each claim to a hash of the code span used to verify it, marking it STALE when the anchor changes and UNPROVABLE when the content is unavailable. Its authors describe the evidence as limited [uncertain].
- Reported staleness failure (arXiv 2612.33355, search result only): in 864 runs with a stale value planted, 39 final patches shipped it (31 from AGENTS.md, 5 from a docstring, 3 from a comment). The primary AGENTS.md-versus-comment comparison was not statistically significant [uncertain].
- Reported staleness failure (arXiv 2611.09802, search result only): agents acted on stale instruction-file lines, and no run edited the instruction file to fix it. The study is small [uncertain].
- Reported drift failure (arXiv 2605.12978, search result only): repeatedly LLM-rewritten memory can fall below the no-memory baseline. The authors advise keeping raw episodes and gating consolidation [uncertain].
- STALE benchmark (arXiv 2605.06527, search result only): new observations can invalidate an old memory without directly negating it, and systems often retrieve the update but fail to act on it [uncertain].
- Planted memory (MINJA, arXiv 2503.03704, search result only): an attacker with no write access got malicious records stored through ordinary queries, with reported 98.2% injection and 76.8% attack success. These were not coding-agent settings as far as the summary shows [uncertain].
- Content-keyed reuse for code (Cursor blog, January 2026, search result only): a Merkle tree of file hashes finds changed files, and embeddings are cached by chunk content, so unchanged chunks are reused [uncertain].
- Known gap in input hashing (ccache mailing lists, 2012-2016, older than the research range): direct mode could return a false hit when a new header appeared earlier in the include path, because only files actually opened were recorded. Current behaviour was not checked [uncertain].
- No candidate papers were supplied for this item, and no paper was opened.

**Recommendations**
- Separate the key from the proof of freshness. The key finds the entry. The entry lists its dependencies: file path, symbol id, line range and span hash, plus the extractor or index version.
- Check freshness on every read by recomputing the dependencies, and serve nothing on a mismatch. Treat hooks and file watchers only as early invalidation, since they can miss changes made while no session is running.
- For set or absence claims ('all callers', 'only definition', 'not found'), store the deterministic query and a hash of its result, then rerun it on read. If it cannot be rerun exactly, tie the entry to a whole-tree hash and accept fewer hits. This is design reasoning, not a tested result.
- Re-resolve symbol ids through the Harnessify index before hashing, so that a line shift does not invalidate an unchanged body. Add dependencies for anything outside the span that changes its meaning, such as imports, overrides or configuration.
- Store pointers and hashes as the trusted content. A matching hash shows the bytes are unchanged, not that the scout's words about them are true. Label any stored prose as unverified, and replace entries whole instead of merging or rewriting them.
- Use age or last access only to clean up storage, never as proof of freshness. A 28-day unused expiry is one reported precedent [uncertain].
- Let only the plain-code writer add entries, after it has checked them. Keep the store outside the repository, so a cloned repository cannot ship planted entries. Keep branches or worktrees from being trusted without the read-time check.
- Canonicalise every path, reject symlinks and traversal that leave the repository root, and filter secrets before anything is stored.
- State costs per operation: average O(1) key lookup and drop, and a freshness check proportional to the bytes hashed plus the cost of rerunning stored queries. Cached per-file hashes reduce this, but file-timestamp shortcuts can miss fast edits, as in git's 'racy git' case (from background knowledge, not checked here) [uncertain].
- Add a free replay test before paid tests: rename a symbol, add a caller, add a shadowing definition, delete a file and switch branch. Require zero false-fresh results for deterministic claims, and measure false-stale results separately because they cut the hit rate and the saving.
- In the spec, mark every paper named here as 'not opened' unless someone reads it later, and do not quote its figures as confirmed.

*As of: 2026-12-25*

**Sources**
- [How Claude remembers your project (Claude Code memory docs)](https://code.claude.com/docs/en/memory) (official-docs) -- "the first 200 lines or 25KB of `MEMORY.md`, whichever comes first, load at session start"
- [Claude Code subagents documentation](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "`project` is the recommended default scope. It makes subagent knowledge shareable via version control."
- [Claude Code hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "FileChanged hooks have no decision control. They can't block the file change from occurring."
- [Memory tool (Claude Platform docs)](https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool) (official-docs) -- "Periodically delete memory files that haven’t been accessed in a long time."
- [Effective context engineering for AI agents (Anthropic)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) (article) -- "maintain lightweight identifiers (file paths, stored queries, web links, etc.)"


### Caches of answers, question matching and false hits
*What false-hit rates do semantic and normal-form answer caches show, how are plain-word questions mapped to exact keys or code names (query rewriting, name guessing by a cheap model), and what thresholds or checks keep false hits low?*

Similarity-threshold answer caches have no portable false-hit rate. In the third-party measurements I opened, it ran from about 1% to 34% of served answers on chat and search traffic, and much higher on near-identical wording with a different meaning. I found no verified false-hit rate for normal-form caches or for code questions, and no verified success rate for a cheap model guessing code names. For this build, a hit should come only from an exact, index-verified key with a fresh hash; plain words, guessed names and any similarity score should only propose candidate keys, never serve an answer.

**Key findings**
- Static threshold, third-party CacheVerifier study (README dated 2026-07-26, errata to 2026-09-27), error/hit rates as first reported: LmArena tau=0.80 11.4% error at 99.7% hit, tau=0.97 5.16% at 72.8%, tau=0.99 2.68% at 36.1%. SearchQueries: tau=0.80 34.3% at 85.6%, tau=0.97 4.66% at 28.1%, tau=0.99 1.37% at 10.9%.
- The same study says its judge labels overstated errors. In a hand check, 88% (66/75) of sampled 'wrong' direct hits were reusable, and denoising moves LmArena tau=0.97 from 5.2% to 0.95%. One annotator, so treat error rates that rest on model-judged labels with caution.
- Same study, customer-support traffic with a 2% wrong-hit target: every method served only about 5-9% of requests from cache. A static threshold calibrated on one half gave 3.95% and 2.69% wrong hits (share of all requests) on the later test half, which the authors attribute to drift over time.
- Same study, verifiers as a second check: on 306 adversarial candidates, false accepts were 84.0% for an off-the-shelf verifier, 87.6% for a fine-tuned one and 53.6% after adversarial training. On natural SearchQueries borderline pairs, reported false passes were 21-50%.
- Same study's port of vCache (per-entry learned thresholds): measured error stayed under each target of 1-7% (0.02-0.73%), but the hit rate was only 0.12-3.57%. This is a port, not the authors' code.
- A semantic-cache repo's sweep at cosine 0.95 with two local embedding models (all-minilm / nomic-embed-text): false hits 1.9% / 2.3% on 40,430 Quora pairs, but 76.6% / 86.2% on 8,000 PAWS word-swap pairs; at 0.98, PAWS was still 45.1% / 55.7%. Number and negation guards barely changed these (PAWS 76.3% / 85.6%). The denominator was not stated in what was returned to me [uncertain]; do not compare these figures with per-served-hit rates.
- A second repo (false hits / hits): PAWS 43.8% at 0.95 and 28.2% at 0.98. Quora 8.5% at 0.90 and 0.0% at 0.95, but that zero rests on only 25 hits (95% upper bound about 12%).
- Vendor settings differ and are not measured guarantees. RedisVL defaults to cosine distance 0.1. Azure's example policy uses score-threshold 0.15 (ms.date 2026-08-24), and Azure warns that similarity caching 'can surface responses that are incorrect, outdated, or unsafe' (ms.date 2026-08-18). GPTCache 0.1.44 (2024-08-01, MIT) acknowledges false positives and gives no rate.
- Checks seen in open projects: a second-stage verifier, a negative cache that remembers rejected near-misses, and epoch-based invalidation (semcache; its README says a single negation can pass the lexical verifier). The vCache repo claims user-set error bounds (default 2%), and its licence badge reads CC NC-ND 3.0 (non-commercial, no derivatives).
- Fuzzy keys can be attacked. The CacheAttack repo reports high attack success against default semantic-cache settings but gives no figure; an 86% hijack hit rate for the paper was seen only in a search snippet [uncertain].
- Name matching without a model: aider splits the chat text on non-word characters and boosts identifiers that exactly match ones in the code (x10). It boosts snake, kebab or camel names of 8+ characters (x10), damps '_' names and names defined in more than 5 files (x0.1), and matches file stems of 5+ characters. Serena's find_symbol matches a simple name, a name-path suffix or an absolute name path, with optional substring matching and a max_matches cap.
- Words-to-names precedents. qmd has a fine-tuned 1.7B model write typed keyword (BM25) and vector sub-queries, weights the original query 2x, and defines skip-expansion constants (top score 0.85, gap 0.15); I saw the constants, not the code applying them. Claude's tool search offers a regex form (200 characters) and a BM25 form (500 characters), returns 5 matches by default, and returns an empty list, not an error, on no match.
- Vendor evaluation of semantic code search (retrieval, not an answer cache): F1 0.40 with and without it, tokens 73,373 to 44,449 (-39.4%), tool calls 8.3 to 5.3, on 30 SWE-bench_Verified items with GPT-4o-mini. No date given, and it says nothing about prompt-cache dollar cost.
- Not opened (page fetches to arXiv and the proceedings sites tried were refused), known from search snippets only [uncertain]: vCache 2502.03771 (up to 12.5x more hits, 26x less error than baselines); Agentic Plan Caching 2506.14852 (exact keyword keys give fewer false positives and negatives than query similarity); OLAP intent signatures 2602.19811 (zero false hits on 1,395 queries, low confidence bypasses the cache); 2602.18922 (agent cache keys as canonicalisation); ReCo, ACL 2024 (model-written code to augment code search); 2611.20455 (model-added identifiers let grep-style search match a dense encoder).
- Coverage: no candidate papers were supplied, no paper was read in full or as an abstract page, and Stack Exchange was not searched. The CacheVerifier paper file is a repo document read in part (first 100,000 of 147,532 characters). All page figures were relayed by the fetch tool's summariser.

**Recommendations**
- Make the hit key exact: symbol id (or path plus range) plus an operation from a closed list, proved by the content hash. A question in normal form is safe only if every slot is a closed value or a name the Harnessify index confirms; free text in a key is a fuzzy match in disguise.
- Do not use a task or a free-worded question as a key that serves an answer. At most store it as an alias that points to candidate symbol keys, which are then checked for freshness.
- Match plain words in this order: (1) code splits the question into tokens and matches them against index names, name parts and file stems; (2) if that finds nothing or too much, the scout returns a short list of guessed names or patterns in a fixed format; (3) code drops every guess the index does not contain; (4) code ranks what is left.
- On a near match (several names, substring or lexical only), return at most about 5 candidates (name, kind, path, lines, key), label them as candidates, and let the strong model pick by key. Never return a stored summary as if it answered the question. On no match, say so explicitly, then call the scout or let the model search.
- Do not serve on an embedding threshold, and do not copy a threshold from a vendor default or another dataset. If embeddings are added later, use them only to order candidates. Do not count on negation or number guards or a cheap verifier to make fuzzy serving safe.
- Keep a record of rejected question-to-key pairs so the same wrong candidate is not offered again, and tie that record to the hashes involved.
- In the free replay, label real question-to-key matches by hand and report wrong hits both per served hit and per lookup, plus how often the right key is in the top 5 and how often a guessed name exists in the index. None of these has a verified outside figure, so the spec should call them assumptions.
- Set the pass mark with sample size in mind: zero wrong hits in n served hits only bounds the rate at about 3/n (95%), so claiming under 1% needs roughly 300 labelled hits with no error. Calibrate on earlier sessions and test on later ones.
- Treat semantic-cache percentages as evidence about chat questions, not code. In the spec, state that false hits on code-repository questions are unmeasured in the sources read.
- Do not reuse vCache code without a licence review; take the idea (per-entry evidence before reuse) only.

*As of: 2026-12-25*

**Sources**
- [CacheVerifier README (Synchronous Online Verification Gating in Semantic Caches)](https://raw.githubusercontent.com/loopdotai/CacheVerifier/HEAD/README.md) (repo) -- "A perfect (oracle) verifier lifts hit rate +20–28 points at matched error rate"
- [CacheVerifier PAPER.md (read in part)](https://raw.githubusercontent.com/loopdotai/CacheVerifier/HEAD/PAPER.md) (repo) -- "人工判断其中 88%（66/75，95% CI 79–94%）的缓存答案可以直接用来回答新问题"
- [CacheVerifier ENTERPRISE_COMPARISON.md](https://raw.githubusercontent.com/loopdotai/CacheVerifier/HEAD/ENTERPRISE_COMPARISON.md) (repo) -- "at 2% error, every method serves only about 5–9% of requests from cache"
- [sunilmehta-si/llm-semantic-cache README](https://raw.githubusercontent.com/sunilmehta-si/llm-semantic-cache/HEAD/README.md) (repo) -- "0.95 | PAWS | 76.6% | 86.2%"
- [CacheMind semantic caching layer README](https://raw.githubusercontent.com/armaanbhardwaj23/CacheMind-Semantic-Caching-Layer-for-LLM-APIs/HEAD/README.md) (repo) -- "PAWS proxy | 0.95 | 43.8% | 46.6%"
- [vCache repository README](https://raw.githubusercontent.com/vcache-project/vCache/HEAD/README.md) (repo) -- "vCache is the first semantic prompt cache that guarantees user-defined error rate bounds."
- [semcache README](https://raw.githubusercontent.com/shironeko2707/semcache/HEAD/README.md) (repo) -- "The lexical verifier alone will not catch it at a low threshold."
- [CacheAttack repository README](https://raw.githubusercontent.com/Zzx1011/CacheAttack/HEAD/README.md) (repo) -- "high attack success rates under default configurations"
- [RedisVL SemanticCache source](https://raw.githubusercontent.com/redis/redis-vl-python/main/redisvl/extensions/cache/llm/semantic.py) (repo) -- "distance_threshold: float = 0.1"
- [Azure API Management: llm-semantic-cache-lookup policy (source markdown)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/api-management/llm-semantic-cache-lookup-policy.md) (official-docs) -- "it can surface responses that are incorrect, outdated, or unsafe for the current request."
- [Azure API Management: enable semantic caching (source markdown)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/api-management/azure-openai-enable-semantic-caching.md) (official-docs) -- "A lower score threshold means that prompts must have higher semantic similarity to return cached responses."
- [GPTCache on PyPI (0.1.44)](https://pypi.org/project/gptcache/) (other) -- "In a semantic cache, you may encounter false positives during cache hits and false negatives during cache misses."
- [Claude API docs: Tool search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool) (official-docs) -- "A search that matches nothing returns a `tool_search_tool_search_result` with an empty `tool_references` array, not an error."
- [aider repomap.py](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/repomap.py) (repo) -- "if ident in mentioned_idents:"
- [aider base_coder.py](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/coders/base_coder.py) (repo) -- "words = set(re.split(r"\W+", text))"
- [Serena symbol_tools.py](https://raw.githubusercontent.com/oraios/serena/main/src/serena/tools/symbol_tools.py) (repo) -- "a relative path like "class/method", which will match any symbol with that name path suffix"
- [qmd README](https://raw.githubusercontent.com/tobi/qmd/HEAD/README.md) (repo) -- "Typed expansions are routed exclusively: `lex` → BM25/FTS, `vec` and `hyde` → vector search."
- [qmd src/store.ts (read in part)](https://raw.githubusercontent.com/tobi/qmd/HEAD/src/store.ts) (repo) -- "Skip expensive LLM expansion when top result is strong AND clearly separated from runner-up"
- [claude-context evaluation README](https://raw.githubusercontent.com/zilliztech/claude-context/HEAD/evaluation/README.md) (repo) -- "Average Token Usage | 73,373 | 44,449 | -39.4%"


### Prompt caching rules and prices of the main providers today
*For Anthropic, OpenAI, Google, Amazon Bedrock and at least one cheaper provider: current list prices, cache write and read prices, lifetimes, minimum sizes, what breaks a cached prefix (model change, tool list, pause), and whether the prices in EVIDENCE.md are right.*

Every Claude price given in the brief for EVIDENCE.md matches Anthropic's price page on 2026-12-25 (I could not read the file itself), but the brief omits the 5-minute write prices, which Claude Code with an API key uses by default. Caches are per model and match exact prefixes, and on Opus 5.6 one 5-minute rewrite costs as much as 25 cached reads (40 for a 1-hour write), so the script must price model switches, pauses and restarts explicitly. Anthropic's and Google Cloud's prices come from their own pages; OpenAI, Bedrock and DeepSeek figures are [uncertain] because their sites were refused by the network proxy and the numbers come from the models.dev repository.

**Key findings**
- Price check, Anthropic page opened 2026-12-25, USD per million tokens, as input / output / cache read / 1-hour write: Opus 5.6 is 4 / 20 / 0.20 / 8, Sonnet 5.6 is 2 / 10 / 0.10 / 4, Haiku 5.5 up to 100k is 0.10 / 0.50 / 0.01 / 0.20, and Haiku 5.5 over 100k is 0.50 / 2.50 / 0.05 / 1.00. All match the brief. EVIDENCE.md itself was not opened.
- Omitted from the brief: 5-minute cache writes cost 1.25x input. That is $5 for Opus 5.6, $2.50 for Sonnet 5.6, and $0.125 or $0.625 for Haiku 5.5. Cache reads are 0.05x input on Opus and Sonnet 5.6, and 0.1x on Haiku 5.5. Older models differ (Opus 5 reads at $0.50, Sonnet 5 at $0.20).
- The Haiku 5.5 100k threshold counts all input of one request, including cache reads and writes. A request over it pays the higher prices even if partly cached. Other Claude 4.6+ models have no long-context premium up to 1M.
- Other Anthropic modifiers: Batch is 50% off, US-only inference is 1.1x, and Opus 5.6 fast mode is $8/$40. Claude 4.7+ tokenizers produce about 30% more tokens for the same text than earlier ones.
- Anthropic lifetimes: 5 minutes by default or 1 hour, refreshed on each use and measured from the start of the request. Limits are 4 breakpoints and a 20-position lookback. The minimum is 512 tokens for Opus 5.6, Sonnet 5.6 and Haiku 5.5 (4,096 for Haiku 4.5); shorter prompts are silently not cached.
- Anthropic invalidation order is tools, then system, then messages. A tool definition change invalidates everything. A system change invalidates system and messages. tool_choice and image changes invalidate messages. Thinking and effort effects depend on the model. Caches are per model, and diagnostics report model_changed, system_changed, tools_changed and messages_changed.
- Claude 5.5 and 5.6 models can change tools or instructions without breaking the prefix: keep `tools` unchanged and append a system message with tool_addition or tool_removal (beta header), or declare tools with defer_loading.
- Claude Code TTLs: the main conversation gets 1 hour only on a subscription within included usage, and 5 minutes with an API key, cloud provider or usage credits. Subagents default to 5 minutes. Both can be set (promptCacheTtl, subagentPromptCacheTtl, v2.1.242+).
- Claude Code cache behaviour: switching model re-reads the whole history uncached. A subagent has its own cache and leaves the parent's prefix intact, while a fork reads the parent's cache. Compaction rebuilds the conversation layer. The cache is effectively scoped to one machine and directory. With MCP tool search (default on supported models), a server connecting mid-session does not break the cache.
- Bedrock, confirmed from Anthropic docs: the bedrock-runtime endpoint has no automatic caching, so explicit breakpoints are required. Regional endpoints cost 10% more than global ones. Caches are isolated by organization only, not by workspace.
- Bedrock [uncertain] (models.dev, citing AWS's price file accessed 2026-12-22): global prices equal Anthropic's list for Opus 5.6 (4/20, read 0.20, write 5 or 8) and Sonnet 5.6 (2/10, read 0.10, write 2.50 or 4). Haiku 5.5 is 0.10/0.50, read 0.01, write 0.125 or 0.20, five times that over 100k. Minimum 512 tokens, 4 checkpoints, 5m and 1h TTLs, no caching with batch.
- OpenAI [uncertain] (models.dev), as input / output / read / 30-min write / 12-h write: GPT-6.3 Astra 8/40/0.40/10/20; GPT-6 Astra 10/50/1/12.50/25; GPT-6.1 Sol and 6.2 Sol 2/10/0.10/2.50/5; GPT-6 Luna 0.10/0.50/0.01/0.125/0.25. Above 272k input, input, read and write double and output is 1.5x.
- OpenAI rules from the official Python SDK: prompt_cache_options is for gpt-5.6 and later, allows 4 breakpoints, and ttl is a minimum lifetime defaulting to 30m (the Responses type also lists 12h). Miss reasons include model_changed, tools_changed, reasoning_effort_changed, verbosity_changed, text_format_changed, service_tier_changed, prompt_cache_key_changed, context_compacted and input_changed. A minimum prefix of 1,024 tokens is [uncertain] (search snippet only).
- Google Cloud price page, as input / cached / output: Gemini 3.8 Flash 0.75/0.075/3.75 through 2026-12-31, then 1.50/0.15/7.50 from 2027-01-01. Gemini 3.5 Flash-Lite is 0.30/0.03/2.50 and 3.1 Flash-Lite 0.25/0.025/1.50. Gemini 3.1 Pro is 2/0.20/12, or 4/0.40/18 above 200k. Gemini 4 Carbon and Argon are 4/0.20/20 from 2026-12-01.
- Google caching: explicit cache storage is $1 per million tokens per hour on the Flash and Flash-Lite models and $4.50 on Pro. Gemini 4 Neon, Hydrogen and Titanium and Gemini Helium get cache-write prices (1.25x input) from 2027-01-12. Google's cookbook says Gemini 4 and Helium have implicit caching only (4,096+ tokens, 95% off) and explicit caches default to 1 hour. The minimum for Gemini 3.x was not found.
- DeepSeek [uncertain] (models.dev, citing DeepSeek docs), off-peak cache miss / hit / output: Flash 0.15/0.003/0.60, V4 Pro 0.66/0.022/1.98. Peak is 2x (weekdays 01:00-04:00 and 06:00-10:00 UTC, excluding Chinese holidays). Caching is automatic on disk with no write price and no TTL given. Its minimum size was not found.
- DeepSeek [uncertain]: changing reasoning effort, the thinking toggle or the tool list drops the cache (maintainers' live check). A late system message keeps the cache on Flash but drops it on V4 Pro, so this behaviour differs even within one provider.
- Derived from list prices: a 5-minute write equals 25 cached reads on Opus or Sonnet 5.6 (40 for 1-hour) and 12.5 on Haiku 5.5 (20 for 1-hour). 1,000 extra tokens in an Opus conversation cost $0.005 to write once (5-minute), then $0.0002 per later request.

**Recommendations**
- Keep the brief's prices and add the 5-minute write column. Make TTL a named script parameter: 5 minutes for API-key main conversations and all subagents, 1 hour for subscription main conversations. Do not assume $8 writes everywhere.
- Record a price-check date of 2026-12-25 and say that only Anthropic and Google Cloud were read on their own pages. Mark OpenAI, Bedrock and DeepSeek rows as secondary and have the owner re-check them before any paid test.
- Never switch the strong conversation's model mid-way to route or to scout. Run the scout and easy-job attempts in separate conversations, and count the scout's own cache writes and reads.
- Keep the strong model's tool list and system prompt byte-stable. Declare the lookup tool from the first request (or defer it), and never put a changing key list, timestamp or index summary in system or tools. Append changes at the end.
- Restart rule for plain code: a restart pays off after k later requests where k > W x write_price / ((L_old - L_new) x read_price), with W the tokens that must be rewritten. On Opus 5.6 with 5-minute writes this is k > 25 x W / (L_old - L_new). Add the cost of producing the note. If the old cache has already expired, compare against rewriting L_old instead.
- Price long pauses and model changes as full-prefix rewrites at write price, not as cached reads. This is the case behind the brief's question about storing a long conversation again.
- Cap every Haiku scout request, cache reads included, below 100,000 tokens in plain code. Keep any prefix meant to be cached above 512 tokens. Parallel or sequential scouts share a cache only with an identical prefix.
- For the any-provider design, keep a per-model price and capability table with: write price (possibly zero), read price, storage per hour (Google explicit caches), TTL, minimum size, length tier, time-of-day multiplier and price effective dates. Where explicit caching is absent, fall back to append-only stable prefixes and assume no hit after a pause.
- Do not hard-code Gemini 3.8 Flash at today's price, since it doubles on 2027-01-01. Check the DeepSeek peak window before quoting a saving from it.
- Read cache fields in usage (cache_read and cache_creation by TTL) in every replay and paid test, so that the cost comes from billed categories and not from token totals.

*As of: 2026-12-25*

**Sources**
- [Anthropic: Pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices."
- [Anthropic: Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "By default, the cache has a 5-minute lifetime. The cache is refreshed for no additional cost each time the cached content is used."
- [Anthropic: Cache diagnostics](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics) (official-docs) -- "The `model` differs from the previous request (for example, a router, A/B test, or fallback selected a different model). The cache is per-model."
- [Anthropic: Change tools or instructions without failing the prefix check](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/change-tools-or-instructions) (official-docs) -- "To update tools, instructions, or other context, leave everything you sent as it was. Add the update at the end of the conversation"
- [Claude Code: How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache. Switching with /model means the next request reads the entire conversation history with no cache hits"
- [Anthropic: Claude in Amazon Bedrock (bedrock-mantle)](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock) (official-docs) -- "Regional endpoints carry a 10 percent pricing premium over global endpoints."
- [Anthropic: Claude on Amazon Bedrock (bedrock-runtime)](https://platform.claude.com/docs/en/build-with-claude/claude-on-amazon-bedrock-legacy) (official-docs) -- "Automatic prompt caching (the top-level cache_control field; use explicit cache breakpoints instead)"
- [Google Cloud: Vertex AI generative AI pricing](https://cloud.google.com/vertex-ai/generative-ai/pricing) (official-docs) -- "Pricing for cache write effective January 12, 2027"
- [Google Gemini cookbook: Caching notebook](https://raw.githubusercontent.com/google-gemini/cookbook/main/quickstarts/Caching.ipynb) (repo) -- "delivering a 95% discount on repeated input prefixes of 4,096 tokens or more"
- [openai-python: completion_create_params.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/chat/completion_create_params.py) (repo) -- "Each request can write up to four breakpoints."
- [openai-python: responses/response.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response.py) (repo) -- "The minimum lifetime applied to each cache breakpoint."
- [models.dev: openai gpt-6.3-astra](https://raw.githubusercontent.com/sst/models.dev/dev/providers/openai/models/gpt-6.3-astra.toml) (repo) -- "Input $8, cached read $0.40, 30m write $10, output $40 (summary of file fields; pricing page accessed 2026-12-11)"
- [models.dev: openai gpt-6-astra](https://raw.githubusercontent.com/sst/models.dev/dev/providers/openai/models/gpt-6-astra.toml) (repo) -- "input 10, cache read 1, write 30m 12.5, write 12h 25, output 50"
- [models.dev: openai gpt-6.1-sol](https://raw.githubusercontent.com/sst/models.dev/dev/providers/openai/models/gpt-6.1-sol.toml) (repo) -- "input 2, cache read 0.1, write 30m 2.5, write 12h 5, output 10"
- [models.dev: openai gpt-6.2-sol](https://raw.githubusercontent.com/sst/models.dev/dev/providers/openai/models/gpt-6.2-sol.toml) (repo) -- "Cache writes: 30m (default) is 1.25x input; 12h (Responses API) is 2.5x."
- [models.dev: openai gpt-6-luna](https://raw.githubusercontent.com/sst/models.dev/dev/providers/openai/models/gpt-6-luna.toml) (repo) -- "input 0.1, cache read 0.01, write 30m 0.125, output 0.5"
- [models.dev: Bedrock global Claude Opus 5.6](https://raw.githubusercontent.com/sst/models.dev/dev/providers/amazon-bedrock/models/global.anthropic.claude-opus-5-6.toml) (repo) -- "explicit cachePoint only (Implicit Prompt Caching: No)"
- [models.dev: Bedrock global Claude Sonnet 5.6](https://raw.githubusercontent.com/sst/models.dev/dev/providers/amazon-bedrock/models/global.anthropic.claude-sonnet-5-6.toml) (repo) -- "cache_read ($0.10/MTok), cache_write 5m ($2.50/MTok), cache_write 1h ($4/MTok)"
- [models.dev: Bedrock global Claude Haiku 5.5](https://raw.githubusercontent.com/sst/models.dev/dev/providers/amazon-bedrock/models/global.anthropic.claude-haiku-5-5.toml) (repo) -- "min_tokens = 512; max_breakpoints = 4; TTL 5m and 1h"
- [models.dev: DeepSeek V4 Pro](https://raw.githubusercontent.com/sst/models.dev/dev/providers/deepseek/models/deepseek-v4-pro.toml) (repo) -- "Changing reasoning effort, the thinking toggle, or the tool list between turns drops the prompt cache"
- [models.dev: DeepSeek Flash](https://raw.githubusercontent.com/sst/models.dev/dev/providers/deepseek/models/deepseek-flash.toml) (repo) -- "input 0.15, cache read 0.003, output 0.6; peak factor 2; automatic disk cache, no write price, no TTL"


### Why fewer tokens is not lower cost
*What do 2611.22238, TurnCost, Frames, 2607.12161 and 2610.19292 show about retrieved context, removal of old tool output, number of turns and model changes under caching, and which break-even formulas do they give that the spec can reuse or must correct?*

Under caching, the build should price every token added as (write price + cached-read price × later requests), and every edit, restart or model change as a one-time rewrite that later reads must repay; fewer tokens or fewer reads is therefore no evidence of lower cost. The five papers point this way, but the proxy refused every attempt to open them, so everything about them here comes from search excerpts and is [uncertain]; the spec must mark them as not opened. The excerpted break-even formulas are reusable only after adding the cache-write premium, output cost, extra turns and cold-cache cases. Anthropic's price page matches all the brief's prices, but Claude Code on an API key defaults to the 5-minute cache (Opus write $5), not the 1-hour one ($8).

**Key findings**
- PRICES (opened 2026-12-25), $/MTok as input / output / cached read / 5-min write / 1-h write. Opus 5.6: 4 / 20 / 0.20 / 5 / 8. Sonnet 5.6: 2 / 10 / 0.10 / 2.50 / 4. Haiku 5.5 up to 100k-token prompts: 0.10 / 0.50 / 0.01 / 0.125 / 0.20. Haiku 5.5 over 100k: 0.50 / 2.50 / 0.05 / 0.625 / 1. No difference from the brief's figures.
- The Haiku 100k threshold counts all input tokens, including cache reads and writes, and applies per request. Cache reads are 0.05x input on Opus 5.6 and Sonnet 5.6 and 0.1x on Haiku 5.5. The minimum cacheable prompt is 512 tokens on all three. Each breakpoint looks back at most 20 block positions.
- Claude Code docs: each model has its own cache, and switching model recomputes the whole request. A subagent builds its own cache and leaves the parent's prefix intact. /rewind hits the earlier cache entry. The compaction request reads the prefix from cache while warm and pays uncached input after expiry.
- Claude Code TTL defaults: with a subscription within plan limits, the main conversation gets 1 hour and subagents 5 minutes (except some server-controlled helper requests). With an API key, cloud provider or usage credits, both get 5 minutes. The setting promptCacheTtl (v2.1.242+) changes the main conversation's TTL.
- Anthropic context editing: tool-result clearing invalidates the cached prefix. Defaults are trigger 100,000 input tokens, keep 3 tool uses, clear_at_least none; beta header context-management-2025-06-27. The caching docs also warn that on models with preserved thinking, editing earlier content can return a 400 error when thinking blocks are sent back.
- 2611.22238, Context Has a Price (https://arxiv.org/abs/2611.22238), not opened: removing B tokens pays when R·c·B > (1−c)·S, where R is the remaining requests, c the cached/uncached price ratio and S the suffix after the edit. Example: B=1k, S=5k, c=0.1 needs 45 requests. [uncertain]
- 2611.22238 results: retrieved code cut read/search commands by 18-34% but raised cost 33-42% at c=0.1, with no measurable gain in resolution. Masking all but the last 10 observations saved 19-25% without a cache discount but cost 87-116% more with it. Break-even masking still cost 9.6% more than no masking at c=0.1; it saved 10-26% once c was 0.25 or more. It used open models and priced recorded token streams, not invoices. Numbers differ between versions. [uncertain]
- 2610.15093, TurnCost (https://arxiv.org/abs/2610.15093), not opened: turn count explains about 84% of variance in log trajectory cost against 4% for mean observation size; 98.6% of input tokens came from cache. Delegation break-even horizon H = weak model input price / strong model cached-read price (delegate if remaining turns exceed H, negligible overhead and summary). Delegation raised cost in half of the evaluated settings. The authors do not show turns can be removed without losing success. [uncertain]
- 2612.25352, Frames (https://arxiv.org/abs/2612.25352), not opened; I assume this is the Frames the brief means. 206,753 calls, one developer's workspace: cache writes were under 10% of prompt tokens but 54-68% of input spend. Rewrites inside the TTL were 59% of write spend, idle expiry 15%, compaction about 1%. Lookback overflow (over 20 blocks in a turn) caused 27% of writes and prefix changes (tools array, memory digest) 11%. Keep-alive cost about 6.5x what it saved; a 1-hour TTL on interactive threads raised write spend 31%; forcing sub-agents to inherit the parent prefix raised it 16%. [uncertain]
- Frames' threshold, as excerpted: a written token must be re-read after a 5-60 minute pause at least 0.65 times. My arithmetic reproduces it as the 1-hour vs 5-minute choice, (2−1.25)/(1.25−0.1)=0.65; with Opus 5.6's 0.05x read it is 0.625. The excerpted interactive average was 0.20. [uncertain]
- 2607.12161, Token Reduction Is Not Cost Reduction (https://arxiv.org/abs/2607.12161), not opened: in paired Claude Code runs, 38.4% fewer raw tool-output tokens came with +6.8% billed cost. Per-task correlation between output reduction and cost change was r=0.15. Extra retrieval, testing and turns offset the local savings. Cost per success was 1.051x and 1.464x baseline for the two compression setups. Versions v3 and v5 differ, and no break-even formula surfaced. [uncertain]
- 2610.19292, Whose turn is it? (https://arxiv.org/abs/2610.19292), not opened: downward switch break-even is k* = (cheap input − expensive cached read) / (expensive cached read − cheap cached read) calls. Downward switches recovered within 2 calls; upward ones never did under its conditions. The cheap model's per-task cost advantage fell from 6.8x to 3.2x on longer sessions. It used spreadsheet benchmarks, not coding. [uncertain]
- MY DERIVATION, edit break-even with a write premium (w = write price, c = cached-read price): R* = (w−c)·S/(c·B). Opus 5.6: 24·S/B at 5-min TTL and 39·S/B at 1-hour, against 19·S/B from the paper's no-premium form. For B=1k, S=5k that is 120, 195 and 95 requests. If the cache is already cold, the suffix penalty is zero.
- MY DERIVATION, restart from history H to note N with O output tokens to write it, warm cache: R* = (c·H + (w−c)·N + p_out·O) / (c·(H−N)). Opus, H=100k, N=O=3k: about 4.9 requests (5-min) or 5.3 (1-hour). A note built by plain code drops the c·H and p_out·O terms: under 2 requests. Re-reading lost detail is extra.
- MY DERIVATION, model change with write prices: k* = (w_cheap − r_exp)/(r_exp − r_cheap), input only. Opus to Sonnet 5.6 takes 23 calls (5-min) or 38 (1-hour), not 2; output savings shorten it, to about 12 calls at 100k context and 1k output per call (5-min). Opus to Haiku under 100k pays from the first call because Haiku's write (0.125-0.20) is no more than Opus's read (0.20). Over 100k it takes about 3-5 calls.
- MY DERIVATION, TurnCost's H at these prices is 0.10/0.20 = 0.5 turns for Haiku under 100k and 2.5 over 100k. This covers one observation handed over once, not a multi-turn scout loop. Adding 1k tokens to an Opus conversation with 30 later requests costs about $0.011 (5-min) or $0.014 (1-hour). One extra Opus turn at 100k context costs $0.02 in cache reads plus its output and new writes.

**Recommendations**
- Use one cost identity in the script: cost = uncached×p_in + written×w + read×c + output×p_out, per request and per model. Take w from the TTL actually in use (show 5-min and 1-hour), and apply the Haiku tier per request.
- Scout break-even rule for plain code: call only if (A − s)·(w_s + c_s·R) + T_saved·E > C_scout + T_added·E. A = tokens the strong model would otherwise read, s = tokens returned, R = expected later requests, E = c_s·P + p_out·O + w_s·new (one strong-model turn at prompt size P), C_scout = the scout's full loop including its own writes, reads, output and retries. If the strong model reads A anyway, set A=0, so the call is a pure loss.
- Correct TurnCost's H before reuse: add the strong model's write premium (which favours delegation), then subtract the scout's multi-turn loop, extra turns, retries and re-reading (which oppose it). Do not present H=0.5 turns as proof that the scout pays.
- Answer 2611.22238 directly: a key lookup must replace a read or search, not add to it. Cap returned tokens. In paired replays and pilots, log strong-model reads of the same line ranges after a lookup, turns per job, cache-write and cache-read tokens, and billed cost. Never count fewer read commands or fewer tool tokens as a saving.
- Count turns as a first-class term. Batch several keys in one lookup so the layer does not add a turn per key, and keep tool calls per turn under the 20-block lookback.
- Do not remove or rewrite old tool output mid-conversation as a default. Edit only when R > (w−c)·S/(c·B), or when the cache is cold anyway (after TTL expiry, at a restart or after a model change), and check the preserved-thinking restriction first. Set clear_at_least if the API's clearing is used.
- Keep the strong conversation's model, effort, tool list and injected index text byte-stable. Do the cheap work in a separate context (subagent or side call) instead of switching the main model. Route easy jobs at job start, before a strong-model cache exists; a failed cheap attempt then costs its own run plus the full strong run.
- Do not carry over 'upward switches never break even' unchanged. That applies where the expensive model has to rebuild the history. My inference is that returning within the TTL to a still-cached prefix writes only the new tail; verify this in a paid test before relying on it.
- Do not assume keep-alive pings, a blanket 1-hour TTL or prefix inheritance for the scout save money. Compute each from recorded pause lengths in the free replay.
- In the research section, mark 2611.22238, 2610.15093, 2612.25352, 2607.12161 and 2610.19292 as not opened (search excerpts only), and check their formulas and numbers against the full texts before the spec states them as findings.

*As of: 2026-12-25. Anthropic and Claude Code documentation pages were read that day (they show no page date). Paper content is from search excerpts only, with versions not confirmed.*

**Sources**
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices."
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Changes at any breakpoint invalidate that segment and everything after it, whereas earlier cached segments remain valid."
- [Context editing - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/context-editing) (official-docs) -- "Invalidates cached prompt prefixes when content is cleared. To account for this, clear enough tokens to make the cache invalidation worthwhile."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache. Switching with /model means the next request reads the entire conversation history with no cache hits"


### Shortening of conversations and what it loses
[removed by OSA: this line looked like an instruction aimed at an AI (agent-lure)]

A restart pays when the conversation is large and many requests remain, or when the cache has gone cold. At Opus 5.6 prices (cached read 0.20 against 1-hour write 8) it pays slowly: by my arithmetic, a restart from 100k tokens needs about 18 further requests to break even, and one from 50k about 105. Summaries lose exact and obscure details and sometimes task progress, and the agent then re-reads files; the measured rates come from papers and repositories I could not open, so they are [uncertain]. For this build, 'short conversations' holds only as a conditional rule applied by plain code at task boundaries and before the cache expires, not as routine shortening.

**Key findings**
- Claude Code docs: compaction replaces the history with a summary and breaks the conversation cache. The summary is a separate request that repeats system prompt, tools and history. It reads the cache while warm and pays uncached input once the cache has expired.
- Claude Code docs: model switches and, on most models, effort changes recompute the whole request. /rewind reuses an already cached prefix. /recap appends and keeps the cache. /clear sends no request and costs nothing.
- Claude Code docs: the main-conversation cache lasts 1 hour on a subscription within plan usage and 5 minutes on an API key, cloud provider or usage credits, unless configured. Subagents default to 5 minutes and cannot read the parent's cache on their first request.
- Claude Code docs: current 1M-window models auto-compact by default at the 'auto' window of 400K (compaction runs at about 367K). The minimum settable window is 100K.
- Claude Code docs: idle compaction is on by default when the session is interactive, on the 1-hour TTL, at least 200,000 tokens and idle for about an hour (requires v2.1.290 or later). So part of the 'long pause' saving already exists natively and must not be counted again.
- Claude Code docs: after compaction, project-root CLAUDE.md, auto memory and the plan are reloaded. Claude gets only the paths of up to five recently modified files, not their contents. Skill bodies come back capped, and earlier hook-added context is summarised. Anthropic's September 2025 post described keeping 'the five most recently accessed files', so behaviour has changed.
- Claude Code docs: compaction may lose instructions given only in conversation. A PreCompact hook can block compaction, and its stdout (under 10,000 characters) becomes summary instructions. PostCompact receives compact_summary. SessionStart fires with source clear, compact or resume and can add additionalContext (capped at 10,000 characters). The sections I read document no hook that triggers /clear or /compact [uncertain that none exists].
- Claude Code docs: transcripts are kept as JSONL under ~/.claude/projects/, deleted after 30 days by default, in an internal format that can change between releases. Hooks receive transcript_path. The Agent SDK can send /compact and emits compact_boundary with pre_tokens.
- Claude API: on-demand compaction (beta compact-2026-09-04) is billed like any other request and reported in usage.iterations. It accepts custom instructions up to 16,384 characters and can keep recent turns word for word. Images, documents and fetched URLs inside the summarised range are gone. Threshold compaction defaults to 150,000 input tokens, minimum 50,000.
- Claude API: tool-result clearing defaults to a 100,000-token trigger and keeps the last 3 tool uses. It invalidates the cached prefix, costs a new cache write each time, and offers clear_at_least so that a clear is applied only when large enough.
- Pricing page, checked 2026-12-25: Opus 5.6 is 4 input, 5 (5-minute write), 8 (1-hour write), 0.20 read, 20 output. Sonnet 5.6 is 2, 2.50, 4, 0.10, 10. Haiku 5.5 is 0.10, 0.125, 0.20, 0.01, 0.50 up to 100k tokens and five times as much above. These match the brief. Difference: the brief gives only the 1-hour write price, but API-key sessions default to the cheaper 5-minute write. Anthropic's August 2026 blog still quotes reads at 0.1x, while the price table says 0.05x for Opus 5.6.
- My arithmetic, not from a source. Assumptions: 20k stable prefix stays cached, 10k newly written after restart (note and project context), 10k re-fetched, 2k summary written by Opus, warm cache, 1-hour writes. One-off cost = C x 0.20 + 2k x 20 + 20k x 8 per million. Saving per later request = (C - 40k) x 0.20 per million. Break-even requests: C=50k about 105; 100k about 18; 200k about 7.5; 400k about 3.9. With 5-minute writes, C=100k is about 13.
- My arithmetic: with a cold cache, continuing at 100k on 1-hour writes rewrites about $0.80 of history, against about $0.16 to write the note, project context and re-fetched text. A restart then pays on the first request, provided the note already exists or is cheap to make. Compacting after expiry with Opus first pays about $0.40 to read the history uncached.
- My arithmetic: Haiku 5.5 summarising a transcript of under 100k tokens costs about $0.011 (input plus 2k output), against about $0.06 for Opus on a warm cache. At 200k in one call Haiku costs about $0.105, more than Opus warm at about $0.08. Whether Haiku's notes are good enough is untested [uncertain].
- Anthropic cookbook (March 2026), one demonstration run: compaction took context from 169,938 to 4,798 tokens. A probe of the summary kept 3 of 3 high-level facts and 0 of 3 obscure appendix figures. It was a research-reading task, not coding.
- Anthropic cookbook (January 2026): writing the summary in the background while reusing the cached prefix removes the wait (26.55 s in the traditional run). Its savings figures are illustrative, use old prices and are internally inconsistent (10x in the headline, about 80% in the body).
- Anthropic reports 84% lower token use from context editing in a 100-turn web-search evaluation. This is a token count, not dollars under caching, and not coding.
- Anthropic engineering: compaction alone was not enough for long-running agents, and hand-off used a progress file plus git history (November 2025). Full context resets add orchestration, token overhead and latency, and were dropped from one harness when a newer model no longer needed them (March 2026).
- arXiv 2611.22238, not opened (search summary only): masking all but the last ten observations saved 19-25% with no cache discount but cost 116% and 87% more for two models at a 0.1 cache price. A break-even rule saved 10-26% once cached tokens cost 0.25 or more. Retrieved code cut reads and searches 18-34% but raised cost 33-42% [uncertain].
- arXiv 2609.26779 (CliffCompaction), not opened: LLM summarisation caused about +2.35 extra re-reads per instance and discarding tool outputs about +3.8 to +5.0. Batched, rule-based compaction cut cost by up to 50% under a bounded context [uncertain].
- arXiv 2610.31710 (Compact-Bench), not opened: LLM summaries kept at most 16.0% of recurring details against 79.1% for mechanical extraction, and compaction broke 5-64% of 22 tasks that succeeded with full history [uncertain].
- arXiv 2508.21433 (Complexity Trap), not opened: observation masking roughly halved cost against no management and matched LLM summaries on solve rate. Summary calls were 5-7% of per-instance cost for the strongest models. Its cost basis and models differ from this build's [uncertain].
- A project issue on GitHub (CristianCrane/.dotfiles #81), page not opened: across 105 transcripts and 345 compactions, re-reads after compaction were about 2.1% of cost (3.8% counting repeated searches), and agents resumed at a median 60k tokens [uncertain]. This suggests rediscovery may cost much less than the restart itself.
- Amp says it replaced compaction with a goal-directed hand-off to a new thread, and OpenHands reported per-turn cost under half with equal or better task performance using summarisation (April 2025). Neither page could be opened [uncertain].
- Access limit: the fetch proxy refused arxiv.org and several vendor sites, and GitHub returned 403. No paper was read, not even as an abstract; every paper figure above comes from search summaries and should be marked 'not opened'.

**Recommendations**
- State the verdict as 'short conversations: holds only conditionally'. Restarting often does not pay at 0.20 cached reads. State the disagreeing evidence plainly.
- Restart rule in plain code: restart when k x (C - N) x read > summary cost + M x write + R x write, where k is expected remaining requests, C current context, N context after restart, M newly written tokens and R re-fetched tokens. Add the cost of extra re-fetch requests. Take C and cache state from usage fields or the status line's prompt_cache object, and put k and R in the script as named bad, likely and good assumptions.
- Offer restarts at two moments first: a task boundary (suggest /clear) and shortly before cache expiry on a large context. Do not clear mid-task by default.
- Count only the saving over native behaviour: auto-compaction near 400K, idle compaction from 200k on the 1-hour TTL, and the resume-from-summary option. A person typing /clear between tasks is already the required rival.
- Build the note mostly by code (goal, constraints the user stated, files changed with line ranges and hashes, failing tests and commands, decisions, next step, transcript path). Let the cheap model add only short prose, and check named paths and hashes by code. This is a design inference; it follows the restorable-pointer idea rather than a measured result.
- Keep a lost detail recoverable: index the full transcript by key before restarting and let the strong model fetch single items. Copy what is needed, since Claude Code deletes transcripts after 30 days by default and their format can change.
- In Claude Code, inject the note through a SessionStart hook (matcher clear and compact) within 10,000 characters, and steer native compaction through PreCompact stdout. Mark automatic triggering of /clear as unverified; the hook path offers or prepares a restart, it does not force one.
- For other providers, make the fallback a fresh session seeded with the note. Do not depend on Anthropic's beta compaction or context-editing parameters.
- Avoid rolling masking or trimming of old tool results on a warm cache. If clearing is used, do it in large batches, at a moment when the cache is being rewritten anyway.
- Do not change model or effort inside the strong model's conversation. Run cheap work in separate conversations.
- In the free replay, measure per restart point: C, requests that followed, repeat reads and searches of already-seen paths, their dollar cost, and time since the last request. Count the 'cache expired' and 'task boundary' cases separately.
- Paid test for this part: fork recorded tasks at the same point and compare full history, native compaction and code-built note on cost per correctly finished job, with repeat reads and lost user constraints as secondary counts. Fix the pass mark and cap in the spec.
- Mark every arXiv paper here as 'not opened' in the spec unless someone reads it, and do not let the script depend on those figures without a sensitivity case.

*As of: 2026-12-25*

**Sources**
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Compaction replaces your message history with a summary. This invalidates the conversation layer"
- [Manage costs effectively (Claude Code)](https://code.claude.com/docs/en/costs) (official-docs) -- "When you want a fresh start instead of continuity, `/clear` costs nothing"
- [Manage sessions (Claude Code)](https://code.claude.com/docs/en/sessions) (official-docs) -- "select that option to use less of your limit by continuing from a saved background summary"
- [Explore the context window: what survives compaction](https://code.claude.com/docs/en/context-window) (official-docs) -- "Claude gets the paths of up to five of the most recently modified files, so it can read them again"
- [Claude Code model configuration](https://code.claude.com/docs/en/model-config) (official-docs) -- "On `auto` at 400K, compaction runs at about 367K tokens."
- [Claude Code docs search: idleCompaction, PreCompact, automatic compaction](https://code.claude.com/docs/.well-known/search?q=idleCompaction%20compacts%20idle%20conversation) (official-docs) -- "the conversation's context has reached the token threshold, which you can change from its default of 200,000"
- [Claude Code hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "When a PreCompact hook exits 0 and doesn't block, Claude Code uses its stdout as instructions for the compaction summary."
- [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Opus 5.6 | $4 / MTok | $5 / MTok | $8 / MTok | $0.20 / MTok | $20 / MTok"
- [Context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing) (official-docs) -- "Invalidates cached prompt prefixes when content is cleared."
- [Compaction overview](https://platform.claude.com/docs/en/build-with-claude/compaction) (official-docs) -- "Compaction replaces the older turns of a conversation with a summary that Claude writes on the server"
- [Compaction on demand](https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand) (official-docs) -- "The summarization call is billed and rate-limited like any other request"
- [Compaction at a token threshold](https://platform.claude.com/docs/en/build-with-claude/compaction-threshold) (official-docs) -- "Compaction requires an additional sampling step, which contributes to rate limits and billing."
- [Context engineering cookbook: compaction, clearing, memory (2026-03-20)](https://platform.claude.com/cookbook/tool-use-context-engineering-context-engineering-tools) (official-docs) -- "Compaction is lossy (specific details get summarized away)"
- [Session memory compaction cookbook (2026-01)](https://platform.claude.com/cookbook/misc-session-memory-compaction) (official-docs) -- "Session memory was pre-built (no wait time!)"
- [Managing context on the Claude Developer Platform (2025-09-29)](https://claude.com/blog/context-management) (article) -- "reducing token consumption by 84%"
- [Maximizing the value of your Claude Code sessions (2026-08-14)](https://claude.com/blog/maximizing-the-value-of-your-claude-code-sessions) (article) -- "summarizing a conversation is much cheaper while it's still cached."
- [Effective context engineering for AI agents (2025-09-29)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) (article) -- "the practice of taking a conversation nearing the context window limit, summarizing its contents"
- [Harness design for long-running apps (2026-03-24)](https://www.anthropic.com/engineering/harness-design-long-running-apps) (article) -- "While compaction preserves continuity, it doesn't give the agent a clean slate."
- [Effective harnesses for long-running agents (2025-11-26)](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) (article) -- "compaction isn't sufficient"


### What current agents already do by themselves
*What do Claude Code, Codex CLI, Gemini CLI, OpenCode, Kiro and Cursor already provide for exploring (built-in explorer helpers and their model), compaction, clearing, memory and model switching, and what are their defaults, so that nothing is rebuilt?*

All six agents have some form of helper, compaction and model picker (Claude Code, Codex, Gemini CLI and OpenCode checked in primary sources; Kiro and Cursor only through search summaries), so the build should not make its own explorer loop, compactor or clear command. In Claude Code, the first target, the built-in Explore helper now runs on the parent's model, so an Opus session explores on Opus unless the user overrides it; Codex's explorer and OpenCode's explore also inherit the parent's model, while Gemini CLI picks a Flash model on newer setups. I found no documented built-in store of checked, hash-validated code notes keyed for reuse, and Claude Code's auto memory explicitly skips what can be derived from the codebase. The restart part overlaps heavily with existing features (compaction, idle and resume summaries, /clear), so its saving must be measured against those defaults.

**Key findings**
- Claude Code Explore (docs read 2026-12-25): it uses the parent conversation's model, with provider-specific exceptions for Fable parents. It is read-only (no Edit or Write, but has Bash and MCP tools), starts without CLAUDE.md or git status, is called with a quick, medium or very thorough level, and may finish without an ID to resume it.
- Claude Code cheap-helper override: a user or project subagent named Explore with `model: haiku` replaces the built-in. Setting CLAUDE_CODE_SUBAGENT_MODEL alone does not change built-in Explore or Plan; adding CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1 forces one model on all subagents.
- Claude Code off switches for Explore: permissions deny `Agent(Explore)`, or CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS=1 (v2.1.198+), after which Claude reads and explores itself. Other built-ins: Plan and general-purpose inherit the parent model; web-fetch and claude-code-guide use Haiku when available.
- Claude Code forks: fork mode is on by default (v2.1.302+; earlier in interactive terminal sessions from v2.1.232). A fork inherits the full history and the parent's model and shares its prompt cache. An ordinary subagent has a separate cache and returns only its summary to the parent.
- Claude Code auto-compaction: on current native 1M models (Opus 4.7+, Sonnet 5+, Haiku 5.5, Fable) the default `auto` window is 400K, compacting at about 367K. It is set with /autocompact, autoCompactWindow or CLAUDE_CODE_AUTO_COMPACT_WINDOW (minimum 100k). Subagents compact too and take their own autoCompactWindow of 100000 or more (v2.1.296+).
- Claude Code idle compaction is on by default only when all hold: interactive terminal, VS Code chat or desktop session; auto-compaction on; one-hour cache TTL; context at least 200,000 tokens; about one hour idle. The same idleCompaction setting also controls an automatic summary on resume.
- Claude Code compaction keeps or reloads the system prompt, project-root CLAUDE.md, unscoped rules, auto memory, the plan and, on v2.1.345+, the paths of up to five recently modified files. Conversation detail is summarized. /rewind can summarize from or up to a chosen message, and truncating with /rewind reuses the already cached prefix.
- Claude Code /clear starts a fresh conversation and costs nothing. /compact sends a request that reads the whole history: at the cached rate while the cache is warm, uncached after it has expired. The docs tell users to clear between unrelated tasks.
- Claude Code memory: CLAUDE.md (or AGENTS.md when no CLAUDE.md exists, v2.1.277+) plus auto memory, which is on by default in local sessions. MEMORY.md is a one-line-per-memory index, of which the first 200 lines or 25KB load at start, and topic files are read on demand. It is per repository and machine-local, and it skips anything derivable from the codebase, such as architecture, file paths and debugging fixes. Custom subagents can also have a persistent `memory` directory.
- Claude Code model switching: the default on the Anthropic API and most plans is Opus 5.6. `opusplan` uses Opus in plan mode and Sonnet for execution. A /model switch makes the next request read the whole history with no cache hits. Claude Code asks for confirmation while the cache is warm, and a PreModelSwitch hook can require or skip it.
- Claude Code cache TTL: a one-hour TTL is the default only for the main conversation on a subscription within plan limits. API key, cloud provider and usage-credit sessions default to five minutes, and subagents get five minutes. promptCacheTtl and subagentPromptCacheTtl change this (v2.1.242+). So a helper's cache and an API-key main session do not use the one-hour write price unless configured.
- Claude Code other overlaps: MCP tool definitions are deferred by default; code-intelligence plugins add an LSP tool for go-to-definition and references; /usage shows cache hit ratio and misses (v2.1.251+). The advisor tool (stronger second model) is deprecated and turns off on 2027-01-05 for subscription and Console accounts.
- Claude Code with Haiku 5.5 runs a 1M window, compacts near 400K by default and is billed at a higher rate above 100K prompt tokens.
- Codex CLI (openai/codex main branch, 2026-12-25; may be ahead of the released version): built-in roles are default, explorer and worker. The explorer role file fetched empty, so it sets no model, and spawn_agent says sub-agents inherit the current model by default.
- Codex spawn rule: the tool text says not to spawn sub-agents unless the user or applicable AGENTS.md or skill instructions ask, and that requests for depth, research or codebase analysis do not count. agents.enabled defaults to true, and agents.default_subagent_model sets a helper model.
- Codex compaction and clearing: the default automatic limit is 90% of the context window, and a configured model_auto_compact_token_limit is capped at that. Commands include /compact, /clear, /new, /fork, /resume, /model (model and reasoning effort) and /memories.
- Codex memory: the `memories` feature is Stable but default_enabled = false. Once enabled, generate_memories and use_memories both default to true, and unused memories age out after 30 days.
- Gemini CLI: subagents codebase_investigator, cli_help and generalist are enabled by default; browser_agent is disabled. codebase_investigator uses read-only tools, 50 turns and 10 minutes, with a preview Flash model when modern features are supported and DEFAULT_GEMINI_MODEL otherwise. It can be overridden under agents.overrides; generalist inherits the main agent's configuration.
- Gemini CLI compaction and switching: model.compressionThreshold defaults to 0.5 and the last 30% of history is kept, with a summary model matched to the session model's tier. /compress and /clear exist. The default model is `auto`, and general.plan.modelRouting (default true) switches between Pro and Flash with plan mode. Memory is GEMINI.md and private memory files; experimental.autoMemory is false.
- Gemini CLI availability: free individual and Google AI Pro/Ultra users moved to Antigravity CLI on 2026-06-18; Gemini CLI continues for Code Assist Standard/Enterprise and paid API or Vertex keys. Its README says it is not optimized for Gemini 4. Antigravity CLI was not researched.
- OpenCode v1.2.0 source (an older tag): built-in agents are build, plan, general, explore, plus hidden compaction, title and summary. None sets a model, so a subagent uses the calling message's model, and compaction falls back to the user message's model. The task tool resumes a helper by task_id.
- OpenCode v1.2.0 compaction: auto and prune are on unless set to false. The reserve is compaction.reserved or min(20,000, model max output). Pruning erases old tool output beyond the newest 40,000 tokens, only when more than 20,000 tokens qualify.
- OpenCode v2 branch: compaction defaults to auto = true and keeps 15,000 recent tokens verbatim; an unset buffer keeps 10% free. Explore is still a built-in read-only subagent.
- Kiro (search summaries only, no page opened) [uncertain]: built-in context-gatherer and general-purpose subagents with isolated context, which share steering files; /compact, /clear and /context commands; automatic compaction with compaction.autoCompactionThreshold default 80% (CLI 3.3.0+), keeping 2 messages or 2% of the window, whichever is larger; an `Auto` model router. The model used by built-in subagents was not found. Not opened: kiro.dev/docs/compaction/ and kiro.dev/docs/custom-agents/subagents/.
- Cursor (search summaries only, no page opened) [uncertain]: built-in Explore, Bash and Browser subagents, with Explore on a faster model and built-ins choosing their own model; custom subagents inherit the parent's model; /summarize (/compress in the CLI) plus automatic summarization near the context limit; Rules as persistent instructions; the status of the Memories feature after 2.1 is disputed in forum replies; the product may have been renamed Grok Build on 2026-11-30. Not opened: cursor.com/docs/subagents.

**Recommendations**
- Do not build a separate explorer runtime for Claude Code. Run the scout as a custom subagent (or one that overrides `Explore`) with `model: haiku`, and add only what is missing: an exact return format, a plain-code check, and keyed storage with freshness hashes.
- Define rival 3 exactly, per agent: a custom Claude Code Explore on Haiku; Codex with agents.default_subagent_model set and an instruction that permits spawning; a Gemini agents.overrides model for codebase_investigator; an OpenCode explore agent model. Keep the untouched default (helper on the strong model) as a separate reading so the two are not confused.
- Name the enforcement for 'scout instead of reading'. A scout subagent by itself does not stop the main model reading. Check whether a hook can redirect or deny reads, and count main-conversation Read, Grep and Bash-read calls after each scout answer as the measure of reading again.
- Set autoCompactWindow: 100000 on the Haiku scout and also cap its turns and output, to keep prompts under the higher-price tier. That 100000 triggers compaction safely below 100K is an inference from the 400K to 367K behaviour, so measure it.
- Do not build a compactor, /clear or idle-summary. The restart part should be a rule and note that use /clear, /compact with focus, /rewind summarize, or the SessionStart and PreCompact hooks, and it should claim only the saving above what these already give.
- Count built-in restart behaviour in the baseline: 400K auto-compaction, idle compaction (200K context, one-hour TTL, interactive only) and resume summaries. Record the Claude Code version and these settings with every replayed or paid session, because older recordings may follow different defaults.
- Treat API-key and headless runs as five-minute-TTL unless promptCacheTtl is set. The cost script should model the TTL actually used, including a short-TTL case for the scout, rather than applying the one-hour write price everywhere.
- Do not switch the main conversation's model to route easy jobs, because it re-reads the whole history uncached. Route to a subagent or a separate session instead. A fork is not a cheap route: it keeps the parent's model.
- Do not design around the Claude Code advisor tool for escalation, since it is deprecated.
- The keyed index of checked code notes does not duplicate native memory, so keep it. Borrow the pattern of a small capped index in the prompt with entries loaded on demand, but keep the index out of MEMORY.md, and avoid changing tool definitions or the system prompt mid-session.
- Do not rebuild symbol navigation that the Harnessify index or Claude Code's LSP plugins already give. State in the spec which of the two supplies definitions and callers, and include LSP-on sessions in the comparison if users have it.
- In the spec, mark Kiro and Cursor extension points and defaults as not verified, and re-check them on the vendor pages before connecting to either. For Gemini, state the Antigravity transition and treat Antigravity CLI as unresearched.
- Pin OpenCode to a release before building: v1 and v2 differ in compaction settings, and the v1.2.0 facts here are from an older tag.

*As of: 2026-12-25. Claude Code docs as served that day (they mention versions up to v2.1.354). Codex and Gemini CLI from their main branches that day. OpenCode from tag v1.2.0 and the v2 branch. Kiro and Cursor from search summaries only [uncertain]. The official doc sites for Codex, Gemini CLI, OpenCode, Kiro and Cursor could not be fetched.*

**Sources**
- [Claude Code docs: Subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "A user or project subagent named `Explore` overrides the built-in and keeps its own `model` field, so define one with `model: haiku` to run exploration on a lower-cost model."
- [Claude Code docs: Model configuration](https://code.claude.com/docs/en/model-config) (official-docs) -- "On `auto` at 400K, compaction runs at about 367K tokens."
- [Claude Code docs: How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache. Switching with /model means the next request reads the entire conversation history with no cache hits"
- [Claude Code docs: Explore the context window](https://code.claude.com/docs/en/context-window) (official-docs) -- "On v2.1.345 or later, Claude gets the paths of up to five of the most recently modified files, so it can read them again"
- [Claude Code docs: How Claude remembers your project](https://code.claude.com/docs/en/memory) (official-docs) -- "Claude skips anything it can derive from the codebase, such as architecture, file paths, or debugging fixes."
- [Claude Code docs: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "When you want a fresh start instead of continuity, `/clear` costs nothing"
- [Claude Code docs: How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works) (official-docs) -- "Sessions are independent. Each new session starts with a fresh context window"
- [Claude Code docs search: idleCompaction (settings reference excerpt)](https://code.claude.com/docs/.well-known/search?q=idleCompaction) (official-docs) -- "the conversation's context has reached the token threshold, which you can change from its default of 200,000"
- [Claude Code docs: Advisor tool](https://code.claude.com/docs/en/advisor) (official-docs) -- "The advisor in Claude Code is deprecated and turns off on these dates"
- [openai/codex: agent/role.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/agent/role.rs) (repo) -- "Use `explorer` for specific codebase questions."
- [openai/codex: builtins/explorer.toml](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/assets/agent/builtins/explorer.toml) (repo) -- "(file fetched with empty content)"
- [openai/codex: multi_agents_spec.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/src/tools/handlers/multi_agents_spec.rs) (repo) -- "This spawn_agent tool provides you access to sub-agents that inherit your current model by default."
- [openai/codex: config.schema.json](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/config.schema.json) (repo) -- "Default model for spawned subagents when the spawn call does not select one."
- [openai/codex: openai_models.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/protocol/src/openai_models.rs) (repo) -- "When omitted, core derives it from `context_window` (90%)."
- [openai/codex: features/src/lib.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/features/src/lib.rs) (repo) -- "MemoryTool: key "memories", stage Stage::Stable, default_enabled false"
- [openai/codex: config/src/types.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/config/src/types.rs) (repo) -- "pub const DEFAULT_MEMORIES_MAX_UNUSED_DAYS: i64 = 30;"
- [openai/codex: slash_command.rs](https://raw.githubusercontent.com/openai/codex/main/codex-rs/tui/src/slash_command.rs) (repo) -- "summarize conversation to prevent hitting the context limit"
- [gemini-cli docs: core/subagents.md](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/core/subagents.md) (official-docs) -- "The browser agent is disabled by default."
- [gemini-cli: codebase-investigator.ts](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/packages/core/src/agents/codebase-investigator.ts) (repo) -- "const model = supportsModernFeatures(config.getModel()) ? PREVIEW_GEMINI_FLASH_MODEL : DEFAULT_GEMINI_MODEL"
- [gemini-cli: chatCompressionService.ts](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/packages/core/src/context/chatCompressionService.ts) (repo) -- "A value of 0.3 means that only the last 30% of the chat history will be kept after compression."
- [gemini-cli docs: configuration reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/configuration.md) (official-docs) -- "The fraction of context usage at which to trigger context compression (e.g. 0.2, 0.3)."
- [gemini-cli docs: commands](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/commands.md) (official-docs) -- "Replace the entire chat context with a summary."
- [gemini-cli docs: model routing](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/model-routing.md) (official-docs) -- "This feature is enabled by default."
- [gemini-cli docs: memory tool](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/tools/memory.md) (official-docs) -- "automatically included in the hierarchical context system"
- [gemini-cli README](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/README.md) (repo) -- "Free individual access and Google AI Pro/Ultra plans moved to Antigravity CLI on June 18, 2026 (paraphrase); Apache License 2.0"
- [opencode v1.2.0: agent.ts](https://raw.githubusercontent.com/anomalyco/opencode/v1.2.0/packages/opencode/src/agent/agent.ts) (repo) -- "if (value.model) item.model = Provider.parseModel(value.model)"
- [opencode v1.2.0: session/compaction.ts](https://raw.githubusercontent.com/anomalyco/opencode/v1.2.0/packages/opencode/src/session/compaction.ts) (repo) -- "export const PRUNE_PROTECT = 40_000"
- [opencode v1.2.0: tool/task.ts](https://raw.githubusercontent.com/anomalyco/opencode/v1.2.0/packages/opencode/src/tool/task.ts) (repo) -- "const model = agent.model ?? { modelID: msg.info.modelID, providerID: msg.info.providerID, }"
- [opencode v2 branch: plugin/agent.ts](https://raw.githubusercontent.com/anomalyco/opencode/v2/packages/core/src/plugin/agent.ts) (repo) -- "Explore: A subagent for locating files and searching code (fetch-tool summary)"
- [opencode v2 branch: session/compaction.ts](https://raw.githubusercontent.com/anomalyco/opencode/v2/packages/core/src/session/compaction.ts) (repo) -- "initial: () => ({ auto: true, keep: 15_000 })"


### Documented extension points for connecting the layer
*Which documented hooks, subagent definitions, MCP features, settings and command-line flags in Claude Code and the other agents let plain code add context, replace or steer file reading, start a fresh conversation with a note, and choose the model per job?*

Claude Code (docs read 2026-12-25) lets plain code add context, deny or rewrite Read and Agent calls, replace tool results, and serve key lookups through MCP; the scout can be pinned to Haiku with a subagent definition. No settings-hook output that was read starts a fresh conversation or changes the main model, so for Claude Code build on a launcher (claude -p --model) and /clear plus a SessionStart hook, with the newer 'mods' plugin API as an optional layer for in-session restarts and per-request model choice. Codex, Gemini CLI and Copilot document similar hooks with different powers, OpenCode and Cline are only partly verified, and Cursor is not verified.

**Key findings**
- CC context injection: SessionStart (matchers startup, resume, clear, compact, fork), UserPromptSubmit, PreToolUse, PostToolUse and SubagentStart accept hookSpecificOutput.additionalContext. Hook strings are capped at 10,000 characters; longer output is saved to a file with a preview of up to 2,000 characters.
- CC injected text is carried: it is saved in the transcript and, for mid-session events, replayed on resume rather than recomputed. SessionStart hooks run again on resume.
- CC steering reads: PreToolUse returns permissionDecision allow, deny, ask or defer, plus updatedInput, which replaces the whole input object. Read input is file_path, offset, limit, so plain code can narrow a read to an indexed line range. A timed-out command, http or mcp_tool hook does not block the call.
- CC replacing results: PostToolUse updatedToolOutput replaces what the model sees but must match the tool's output shape, otherwise the original can be used. The Read tool's PostToolUse response shape was not found in the hooks text read [uncertain].
- CC bypasses: @-mentioned files are inserted with no tool call, so no Read hook fires, unless CLAUDE_CODE_DISABLE_FILE_MENTIONS=1 (v2.1.299+; ignored in project and local settings). Reading through Bash does not go through a Read matcher.
- CC read-before-write: Opus 4.6, Haiku 4.5 and older always need a Read before overwriting an existing file; other models can overwrite unread files when a read needs no permission prompt. Whether Edit on Opus 5.6 succeeds after only layer-supplied lines was not checked [uncertain].
- CC subagents: frontmatter supports name, description, tools, disallowedTools, model, maxTurns, mcpServers, hooks, memory, omitClaudeMd, effort and more. Model order is: the model parameter Claude passes at spawn, then frontmatter, then CLAUDE_CODE_SUBAGENT_MODEL, then the main model. CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1 (v2.1.257+) forces the variable on every subagent.
- CC built-in Explore is not cheap by default: on subscription, Console or gateway it runs on what the opus alias resolves to. A user or project subagent named Explore replaces it, and permissions deny 'Agent(Explore)' blocks it.
- CC PreToolUse sees Agent input (prompt, description, subagent_type, model). Search results show GitHub reports that updatedInput was ignored for the Agent tool; the issues could not be opened, so current behaviour is unknown [uncertain].
- CC MCP: tool results default to a 25,000-token maximum (MAX_MCP_OUTPUT_TOKENS), with a warning over 10,000; a tool may set _meta anthropic/maxResultSizeChars up to 500,000. Server instructions and upfront tool descriptions are cut at 4,096 characters, deferred descriptions at 16,384 (v2.1.296+ for the split).
- CC MCP tool search defers tools by default: only names and server instructions load at start. A server or tool can set alwaysLoad. With deferral, a server connecting mid-session does not disturb the cache; without it, adding tool definitions invalidates it.
- CC cache: switching model re-reads the whole conversation uncached, as does changing tools loaded upfront. Effort changes keep the cache on Opus 5.5+ and Haiku 5.5 with an API key or subscription. Compaction rebuilds the conversation layer.
- CC cache TTL: with an API key or cloud provider both main and subagent requests default to 5 minutes; a subscription within plan usage gets 1 hour for the main conversation only. promptCacheTtl and subagentPromptCacheTtl (v2.1.242+) set 5m or 1h. A subagent's first request does not read the parent's cache.
- CC fresh start: /clear starts an empty conversation and a SessionStart hook with matcher clear can add the note. initialUserMessage sets the first user message in -p, Agent SDK, VS Code and cloud sessions. No settings-hook output read here triggers /clear.
- CC compaction: PreCompact stdout becomes summary instructions and exit 2 or decision block stops compaction; PostCompact receives compact_summary and cannot decide. PreModelSwitch can only allow, ask or deny a switch, not choose a model.
- CC flags: --model, --fallback-model (overload or unavailability only), --agents, --agent, --settings, --mcp-config, --strict-mcp-config, --append-system-prompt(-file), --tools, --disallowedTools, --resume, --fork-session, --session-id, and print-mode --max-turns, --max-budget-usd, --json-schema, --output-format json. The json output includes total_cost_usd (a client-side estimate). Resumed conversations keep their recorded system prompt until compaction.
- CC --bare skips hooks, subagents, MCP and CLAUDE.md (hooks do not run even via --settings), and the docs say it will become the -p default in a future release. Without --bare, -p runs project .claude/settings.json hooks and .mcp.json servers even in never-trusted folders.
- CC mods (JavaScript plugins, on by default, terminal v2.1.287+): tool.call can rewrite, answer or deny tools; turn.step can send one request to another model; agent.spawn can set a subagent's model; prompt.submit can add context; $.model.complete calls a model with cache breakpoints. Mods are not sandboxed.
- CC mods conversation control: $.session.load swaps the conversation between turns ({messages: []} clears; {messages} branches) but rejects outside the terminal; $.session.compact({instructions}) compacts between turns; $.command.run runs a slash command, but whether it may run /clear was not found [uncertain].
- CC mods limits: where the built-in guard loads (managed settings, or Team/Enterprise login), a user mod's hooks on prompt.*, classic.* and session.compact do not run by default. The guard's table did not list turn.step or tool.call.
- Codex (generated hook schemas on main): PreToolUse returns permissionDecision allow, deny or ask, updatedInput and additionalContext. PostToolUse returns additionalContext and updatedMCPToolOutput, with no field for rewriting built-in output. SessionStart returns additionalContext; source is startup, resume, clear, compact or fork. Runtime support for each field was not checked because the docs host was unreachable [uncertain].
- Codex config schema: agent roles with config_file and description, agents.default_subagent_model, profiles with model and model_provider, and hook events including PreModelRequest and PostModelRequest (their powers were not read [uncertain]).
- Gemini CLI: BeforeTool can deny or merge-override tool_input; AfterTool can replace the result (deny with reason), append additionalContext or issue tailToolCallRequest; BeforeModel can override the model in llm_request; BeforeToolSelection can restrict tools; SessionStart covers startup, resume and clear; PreCompress is advisory. Subagent frontmatter has model, codebase_investigator can be overridden in settings, and /clear starts a new session.
- Copilot: preToolUse gives permissionDecision and modifiedArgs; postToolUse gives modifiedResult and additionalContext; sessionStart can inject additionalContext; custom agent frontmatter has an optional model. Command hooks fail closed on errors and open on timeouts.
- Cline SDK plugins: beforeModel can change messages, tools or options (model swap not confirmed [uncertain]); beforeTool can skip or replace input; afterTool can replace the result; 3-second timeout per hook call.
- OpenCode: tool.execute.before can change args or block, tool.execute.after and experimental.session.compacting exist, read from a third-party gist dated 2026-02-09 [uncertain]. Per-agent provider/model setting was seen only in search snippets [uncertain]. Cursor hook documentation could not be opened [uncertain].

**Recommendations**
- Claude Code base package, one plugin: an MCP server for key lookup, settings hooks for steering and logging, and subagent files. Keep the layer logic in the server and scripts so other agents reuse it.
- Run the scout from the layer's own code (the MCP tool calls the cheap model and returns only the checked entry). This works for any provider and does not depend on the strong model writing a delegation. Offer a subagent with model: haiku as a variant, and override Explore with the same model.
- If the scout is a subagent, do not rely on frontmatter alone, because a model passed at spawn wins. Use the force variable (accepting that it affects all subagents) or a tested PreToolUse or agent.spawn rewrite, and check resolvedModel in the Agent PostToolUse response.
- To make the strong model use the layer instead of reading: a PreToolUse Read hook that denies with the key in permissionDecisionReason, or narrows offset and limit through updatedInput (send the full input object). Add a fail-open rule so a stale or missing entry lets the read through.
- [removed by OSA: this line looked like an instruction aimed at an AI (governance)]
- Test in the first phase whether Edit works after the model has seen only layer-supplied lines; if a Read is forced, count that cost in the script.
- Do not push entry bodies through hook additionalContext, since it stays in the conversation and is replayed on resume. Return them from the lookup tool, size-capped well under 10,000 tokens, and keep hook text to a short key pointer.
- Keep the tool list fixed for the whole session and keep the lookup description short. Choose alwaysLoad or deferral once and count its prompt tokens.
- Set promptCacheTtl to 1h explicitly, or price 5-minute writes, when tests use an API key. Name the subagent or scout TTL separately in the script.
- Restart, portable path: the user types /clear and a SessionStart matcher=clear hook injects the note; in scripted runs start a new claude -p with the note. Optional path: a mod using $.session.load, marked terminal-only and to be verified, with PreCompact instructions as the fallback.
- Route easy jobs in a launcher outside the session: run claude -p --model haiku with --max-turns and --max-budget-usd, check the result with plain code, then start a new session on the strong model if it fails. Do not switch the model mid-conversation. Treat mod turn.step routing as optional, since each model has its own cache.
- For paid tests use claude -p without --bare (hooks must run), set all flags explicitly, pin the Claude Code version, and record usage and total_cost_usd from the json output, checked against token counts at list prices.
- Security: ship hooks and MCP config in user or plugin scope, never trust entries or config from the repository, and note that -p runs repository hooks and MCP servers without a trust prompt. Do not require a mod for safety, because mods are unsandboxed and can be disabled.
- For other agents, mark each extension point by verification level: Gemini, Copilot and Cline from docs; Codex from schema files; OpenCode third-party; Cursor unverified. The universal fallback is the MCP lookup tool plus a launcher for model choice and restarts.
- Account for differences: Claude Code updatedInput replaces the whole input while Gemini merges; Codex cannot rewrite built-in tool output, so steer there with PreToolUse deny or updatedInput.

*As of: 2026-12-25. Live Claude Code docs (they cite versions up to about v2.1.355), and the main branches of the Claude Code types, Codex schemas and Gemini CLI docs on that date.*

**Sources**
- [Claude Code: Hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "Replaces the entire input object, so include unchanged fields alongside modified ones."
- [Claude Code: Subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "The per-invocation model parameter that Claude passes when starting the subagent"
- [Claude Code: MCP](https://code.claude.com/docs/en/mcp) (official-docs) -- "Default limit: the default maximum is 25,000 tokens"
- [Claude Code: CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Stop the run once estimated spend on API calls reaches this amount (print mode only)."
- [Claude Code: Run programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "Hooks still don't run in bare mode when you pass them with --settings"
- [Claude Code: Prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache. Switching models recomputes the entire request"
- [Claude Code: Model configuration](https://code.claude.com/docs/en/model-config) (official-docs) -- "switches between Opus and Sonnet"
- [Claude Code: Settings](https://code.claude.com/docs/en/settings) (official-docs) -- "Each model has its own prompt cache, so the first request after a switch re-reads the whole conversation uncached"
- [Claude Code: Context window](https://code.claude.com/docs/en/context-window) (official-docs) -- "SessionStart hooks that match the compact source: Claude Code runs them and adds their output to the compacted context"
- [Claude Code: Sessions](https://code.claude.com/docs/en/sessions) (official-docs) -- "/clear: start fresh with an empty context."
- [Claude Code: Commands](https://code.claude.com/docs/en/commands) (official-docs) -- "Start a new conversation with empty context."
- [Claude Code: Tools reference](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "Claude Opus 4.6, Claude Haiku 4.5, and older models always require the read"
- [Claude Code: Mods overview](https://code.claude.com/docs/en/plugins/mods/overview) (official-docs) -- "Mods are on by default. In the terminal, use Claude Code v2.1.287 or later."
- [Claude Code: React to events with a mod](https://code.claude.com/docs/en/plugins/mods/events) (official-docs) -- "Read each request's token usage, send it to a different model with next({ ...e, model })"
- [Claude Code: Use the mods API](https://code.claude.com/docs/en/plugins/mods/api) (official-docs) -- "$.model.complete sends your prompt on its own"
- [Claude Code: Mods reference](https://code.claude.com/docs/en/plugins/mods/reference) (official-docs) -- "To choose a starting agent's model, call next({ ...e, model })."
- [Claude Code: Manage mods for your organization](https://code.claude.com/docs/en/plugins/mods/admin) (official-docs) -- "Mods aren't sandboxed."
- [Claude Code mods type declarations](https://raw.githubusercontent.com/anthropics/claude-code/main/mods/types/claude-code.d.ts) (repo) -- "Rejects, with nothing changed, under a turn or a dialog, outside the terminal"
- [Codex PreToolUse hook output schema](https://raw.githubusercontent.com/openai/codex/main/codex-rs/hooks/schema/generated/pre-tool-use.command.output.schema.json) (repo) -- "permissionDecision (allow, deny, ask), additionalContext, updatedInput"
- [Codex PostToolUse hook output schema](https://raw.githubusercontent.com/openai/codex/main/codex-rs/hooks/schema/generated/post-tool-use.command.output.schema.json) (repo) -- "additionalContext, updatedMCPToolOutput"
- [Codex SessionStart hook output schema](https://raw.githubusercontent.com/openai/codex/main/codex-rs/hooks/schema/generated/session-start.command.output.schema.json) (repo) -- "hookEventName SessionStart, additionalContext"
- [Codex SessionStart hook input schema](https://raw.githubusercontent.com/openai/codex/main/codex-rs/hooks/schema/generated/session-start.command.input.schema.json) (repo) -- "source: startup, resume, clear, compact, fork"
- [Codex config schema](https://raw.githubusercontent.com/openai/codex/main/codex-rs/core/config.schema.json) (repo) -- "Path to a role-specific config layer."
- [Gemini CLI hooks reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/hooks/reference.md) (official-docs) -- "Gemini CLI doesn't fire SessionStart on context compression."
- [Gemini CLI subagents](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/core/subagents.md) (official-docs) -- "The optional model field names a specific model to use for that subagent."
- [Gemini CLI commands reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/commands.md) (official-docs) -- "/clear clears the agent's conversation context and starts a new session"
- [GitHub Copilot hooks reference](https://raw.githubusercontent.com/github/docs/main/content/copilot/reference/hooks-reference.md) (official-docs) -- "Substitute tool arguments to use instead of the originals."
- [GitHub Copilot custom agents configuration](https://raw.githubusercontent.com/github/docs/main/content/copilot/reference/custom-agents-configuration.md) (official-docs) -- "inherits the default model"
- [Cline SDK plugins](https://raw.githubusercontent.com/cline/cline/main/docs/sdk/plugins.mdx) (official-docs) -- "reason goes back to the model."
- [OpenCode plugin hooks (third-party gist, 2026-02-09)](https://gist.github.com/pratikbin/b3db1ce119e076e57aa55fc9b9591afb) (forum) -- "fires before the LLM generates a continuation summary."


### How a strong model comes to use a helper instead of reading for itself
*What evidence exists on tool offering forms (2608.11386), unprompted tool use rates, maps and pointers given at start (Stacklit, CodeScaleBench, LSP against grep studies), and closed or restricted tool sets, and which form stops reading again without losing quality?*

No source I could open shows any form (optional tool, map at start, or restricted tool set) that both stops the strong model reading again and keeps quality, so the spec should treat this as its riskiest untested assumption. My design judgment, not an evidenced result, is to have plain code push checked pointers and the needed line spans into the conversation, keep the tool list fixed with Read and Edit available, and gate only the main thread's whole-file reads and broad searches with a hook that allows a bounded ranged read. Paper leads suggest optional helpers are often ignored and that maps or symbol tools do not reliably cut reading or tokens [uncertain], but I could not open any of those papers.

**Key findings**
- Access limits (2026-12-25): the proxy refused arxiv.org, sourcegraph.com, alphaxiv, huggingface, openreview, opencode.ai and developers.openai.com, and GitHub and npm returned HTTP 403. No paper was read, not even an abstract page, so the spec should mark every paper below 'not opened'. I did not have EVIDENCE.md, so no lettered item is cited.
- [uncertain] Not opened, search summary only. arXiv 2608.11386, 'The Devil Is in the Interface' (Aug 2026), compares six tool setups on repository issue fixing. It reports that structured low-level tools improve run-to-run consistency up to 4.7x over bash-only, and that a Python code-action interface matches task performance with fewer steps and tokens. The summary shows nothing about whether a helper replaces reading, so do not cite it for that until it is read.
- [uncertain] Not opened. CodeCompass (arXiv 2602.20048, claude-sonnet-4-5, 258 trials, single author): 58% of trials made zero graph-tool calls despite instructions. Adoption by task group was 22.2%, 0% and 100%, the last after a prompt checklist change. The completeness score was 99.5% when the tool was used and 80.2% (same as baseline) when ignored. A second search summary gave 61% skipped and 38% adoption after instruction, so the figures need a direct read.
- [uncertain] Not opened. LSP against grep (arXiv 2608.13568, preliminary): on symbol-named localization, adding LSP raised tokens 6% on Opus and 118% on Sonnet. Agents mostly used grep for localization and LSP about half the time on reference tasks. LSP improved precision rather than token use, and location-only LSP missed call sites in about three quarters of multi-file renames.
- [uncertain] Not opened. CodeScaleBench (Sourcegraph, vendor-run, Haiku 4.5, about 370 tasks): the code-search MCP arm cut cost per task about 30% (0.73 to 0.51 USD) with mean reward 0.565 against 0.536. One third-party rerun of 15 JS/TS tasks found 0.572 against 0.583. I could not verify whether local source was removed in that arm.
- [uncertain] Not opened. Repository overviews: 'Evaluating AGENTS.md' (arXiv 2602.11988) reports that overviews in context files were not helpful and that context files raised cost by over 20%.
- [uncertain] Stacklit: search summaries give a navigation map of about 122 to 1,122 tokens (headline claim about 250, replacing 50,000+). I saw no measurement of whether agents then read fewer files. The repository and npm pages returned 403.
- [uncertain] Restriction: arXiv 2607.10569 (not opened) reports that limiting an agent to one execute_code tool was cheaper than or tied with the cheapest tool-rich setup in 3 of 4 cells with tied pass rates, and 14.4% costlier (not significant) for Claude on SWE-bench. It restricts the interface, not reading, so it does not test this build's closed set.
- Forced tool calls are unavailable on the strong models here: tool_choice 'any' or 'tool' returns a 400 error on Claude Opus 5.6, Opus 5.5, Sonnet 5.6, Sonnet 5.5 and the Fable and Mythos 5.1/5.2 models. Asking in a user message may still be ignored.
- Changing tool definitions invalidates the tools, system and messages caches, and changing tool_choice invalidates the message cache. A mid-conversation tool_addition block exists behind beta header inline-tools-2026-09-15.
- Claude Code `--tools` restricts built-in tools only, not MCP tools. `--agent <name>` applies an agent's tools and disallowedTools to the main thread and replaces the system prompt unless the agent's prompt is empty. The default tool set on macOS, Linux and WSL leaves out Glob and Grep, so searching goes through Bash.
- Read deny rules are the wrong way to close reading: they also block Edit and Write on the same path. They do not stop `grep -r pattern .` run from the containing directory, or a Python or Node script that opens files itself.
- Editing without the Read tool: newer models can edit an unread file only when reading it would need no permission prompt and the Read tool is available. Viewing one file with cat, head, tail, sed -n, grep or rg (no pipes or redirects) also satisfies read-before-edit. A PARTIAL view does not count. Haiku 4.5, Opus 4.6 and older always require the read.
- PreToolUse hooks can deny a call with a reason shown to Claude, or replace its input (updatedInput). PostToolUse can replace a result (updatedToolOutput). Hooks also fire inside subagents and carry agent_id and agent_type, so a gate can target the main thread only. Files @-mentioned in a prompt are inserted without a tool call, so no hook fires.
- Hook additionalContext is capped at 10,000 characters per field. Beyond that, Claude gets a file path and a 2,000-character preview and is not asked to read the file. A pushed evidence pack must therefore fit under the cap.
- The built-in Explore subagent is not cheap by default: it runs on the parent conversation's model or the Opus alias. A user or project subagent named Explore with `model: haiku` overrides it. It has Bash and MCP tools. A forked subagent shares the parent cache but also the parent model.
- Delegation is model-chosen from the subagent's description, and wording such as 'use proactively' only encourages it. Nothing in the pages I read says the main model then refrains from reading the same files.
- Vendor evidence cuts against splitting reading from doing. Anthropic (claude.com, 2026-01-23) says multi-agent setups typically use 3-10x more tokens and advises keeping a feature and its tests with the same agent. Its multi-agent research post says coding has fewer parallelizable tasks, while recommending that subagents store outputs externally and pass back lightweight references.
- Claude Code's cost page recommends code intelligence plugins to reduce file reads, without a measured figure there. Those plugin language servers do not start in cloud sessions.

**Recommendations**
- Verdict for the spec on 'the strong model uses the scout instead of reading': weak if the scout or lookup is only offered as a tool or described in the prompt. Keep the idea, in a changed form, as untested. Cite the earlier pilot from EVIDENCE.md as the local disagreeing evidence.
- Primary mechanism (design hypothesis): plain code runs lookup and scout before the strong model needs the information, and injects key, path, line range, hash and the exact code lines. Deliver code, not only the scout's prose, so there is nothing left to re-open. SessionStart additionalContext is documented; verify which per-prompt hook event to use [uncertain].
- Stay under 10,000 characters per injected field. Count the pack as cache write once plus cached reads on every later request, and compare that with what the avoided reads would have carried.
- Gate, do not remove. Add a PreToolUse hook that acts only when agent_id is absent: deny or narrow unbounded Read calls and Bash whole-file or recursive dumps, and say in the reason which key or range to use. Always allow a bounded ranged read as the escape for missing or wrong entries. After two refusals on the same target, allow the call and record it.
- Do not use Read deny rules to build the closed set, since they also block editing. Keep Read in the tool list so Opus 5.6 can edit from delivered lines. State that the Bash gate is best effort and can be bypassed by scripts.
- Fix the tool list at session start. Do not add or remove tools mid-session, and do not rely on forced tool_choice on Opus 5.6 or Sonnet 5.6.
- Test a fully closed set (no Read or search for the strong model) only as a separate experimental arm. Its quality effect is unmeasured, it breaks the edit path in Claude Code unless viewing is arranged, and any wrong or missing scout result has no self-repair route.
- Override Explore with model: haiku, or deny Agent(Explore), in every test arm as appropriate. Otherwise the 'built-in helper on a cheap model' rival is not actually cheap. Disable @-file mentions in replays or count them separately.
- Do not count a map given at start as a saving by itself. Treat it as a cost (carried every request) until a replay shows fewer reads. Do the same for LSP or symbol tools.
- Measure reading again per job, for main-thread calls only: (1) tokens from Read or Bash-view results whose file and line range overlap a span already delivered by the layer or scout, divided by delivered tokens; (2) the number of whole-file reads; (3) reads of files never delivered (scout misses); (4) gate refusals and bypasses. Parse Bash commands as well as Read calls, or the measure will undercount.
- Smallest paid comparison, riskiest first: the same jobs under (A) helper offered as a tool, (B) pointers plus code spans pushed, and (C) pushed plus gate, against the plain strong agent. Suggested pass mark for the spec to fix (my proposal, not from a source): re-read tokens below 20% of delivered tokens, correct-job count within the chosen no-worse margin, and lower total cost per correct job including scout calls.
- In the build phase, verify on the installed Claude Code version that hooks fire for subagent calls and that agent_id separates them. Mark extension points for other agents as not verified, since I could not open their documentation.
- Have someone with arXiv access read 2608.11386, 2602.20048, 2608.13568 and 2602.11988 before the spec relies on them. Until then, label them 'not opened' and keep their numbers out of the savings script.

*As of: 2026-12-25 (live official docs from Anthropic and Claude Code; the claude.com article is dated 2026-01-23; paper figures are unverified search summaries)*

**Sources**
- [Claude Code docs: Create custom subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "To run exploration on a cheaper model, define a user or project subagent named `Explore` with `model: haiku`. It overrides the built-in."
- [Claude Code docs: Hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "`updatedInput` replaces the tool's input before it runs."
- [Claude Code docs: Configure permissions](https://code.claude.com/docs/en/permissions) (official-docs) -- "A `Read` deny rule also blocks the Edit and Write tools on the same path... In Bash, some commands can still read or change a denied file."
- [Claude Code docs: Tools reference](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "Newer models can edit an unread file when reading it wouldn't need a permission prompt and the Read tool is available."
- [Claude Code docs: CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Restrict which built-in tools Claude can use... The flag doesn't affect MCP tools"
- [Claude Code docs: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "Code intelligence plugins give Claude precise symbol navigation instead of text-based search, reducing unnecessary file reads"
- [Claude Code docs: Code intelligence plugins](https://code.claude.com/docs/en/plugins/code-intelligence) (official-docs) -- "in cloud sessions, Claude Code doesn't start plugin language servers"
- [Claude Platform docs: Define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools) (official-docs) -- "Use an alternative to forced tool use on the following models, which return a 400 error for both types regardless of thinking settings"
- [Claude Platform docs: Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Keep the tools and top-level system prompt exactly as you first sent them. Otherwise, the cached prefix stops matching."
- [Anthropic Engineering: How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system) (article) -- "most coding tasks involve fewer truly parallelizable tasks than research"
- [Claude: Building multi-agent systems, when and how to use them (2026-01-23)](https://claude.com/resources/articles/building-multi-agent-systems-when-and-how-to-use-them) (article) -- "Multi-agent implementations typically use 3-10x more tokens than single-agent approaches for equivalent tasks."


### Wrong or planted entries, secrets and hostile repositories
*What attacks and defences are documented for poisoned agent memory, planted instructions in repositories and shared caches, and how should a written entry be verified, attributed, confined to its repository and kept free of secrets?*

The attack families are memory poisoning through ordinary writes, planted instructions in repository files and configuration, near-match collisions in semantic caches, and symlink escapes. The documented defences reduce risk but do not remove it, so every layer entry should stay untrusted data: written only by plain code, built from pointers the code reads and hashes itself, re-checked at every use, stored outside the repository, partitioned per repository, and scanned for secrets before anything reaches a scout provider. A matching hash shows that the cited bytes are unchanged, not that a claim about them is true or that the text is harmless (my inference). The fetch proxy refused the paper, advisory and OWASP pages I tried, so those figures come from search summaries only and are marked as such.

**Key findings**
- Claude Code: interactive sessions show a workspace trust dialog, but `claude -p` and SDK sessions do not. In a never-trusted folder they still use repository hooks, the `env` block and helper commands, and connect `.mcp.json` servers without asking. Repository `permissions.allow` rules are not used there. This matters for any scripted replay or paid test on a repository you did not write.
- Claude Code Read and Edit deny rules apply to the built-in file tools and to some recognised shell commands. The docs say a subprocess that opens files itself, such as a Python or Node script, can still read a denied file. A layer or scout that reads files itself therefore does not inherit those rules.
- Claude Code treats symlinks asymmetrically: allow rules apply only if both the requested path and the resolved file match, while deny rules apply if either matches. A project-level memory import that resolves outside the working directory needs approval, and a `.claude/rules` symlink to a network path is not followed.
- The Claude Code docs say Bash sandboxing is not a security boundary and that a malicious repository can get around it. Sandboxed commands can read most files. Common credential locations are hidden by default from v2.1.341, but other credential files and exported secrets stay readable. Command hooks and local MCP servers run outside the sandbox with the user's full access.
- Claude Code auto memory is plain markdown under `~/.claude/projects/<project>/memory/`, shared by all worktrees of one repository. The first 200 lines or 25KB of `MEMORY.md` load at session start. It is not a place for unverified scout output (my inference).
- Anthropic's injection guidance: put third-party content only in `tool_result` blocks, state its source, JSON-encode it, apply least privilege, and optionally screen tool output with a small model such as Claude Haiku 5.5 using a structured verdict. The screen is an extra paid call.
- Claude Code hook `additionalContext` is wrapped in a system reminder, and the docs ask for factual statements rather than imperative instructions. Each such string is capped at 10,000 characters. A timed-out command, HTTP or MCP-tool hook does not block by default; `"onFailure": "block"` requires v2.1.295 or later.
- Anthropic's memory-tool documentation asks the application to strip sensitive data before writing, cap file sizes, expire files that go unused, and resolve every path to canonical form and confirm it stays inside the memory directory.
- Anthropic prompt caching keys on a cryptographic hash of the exact prompt and is never shared across organizations. Some platforms also isolate by workspace. That isolation covers the provider's prompt cache only, not a local lookup store that the build shares between agents (my inference).
- detect-secrets 1.5.0 (May 2024, Apache) combines regex, entropy and keyword detection. It states that it is not a sure-fire solution, and it can miss multi-line secrets and simple passwords.
- OWASP Agent Memory Guard 0.4.0 (October 2026, Apache-2.0, Beta) screens memory writes for prompt injection and secrets and keeps SHA-256 integrity baselines with rollback. Its page says the strict policy preset loads no persistence detector.
- MINJA (arXiv 2503.03704) injects malicious records into agent memory through ordinary queries alone, with reported injection success above 95% [uncertain: search summary only, paper not opened].
- AgentPoison (NeurIPS 2024, arXiv 2407.12784) reports at least 80% average attack success with a poison rate below 0.1% and little benign-performance loss [uncertain: search summary only, figures differ between versions].
- A 2026 defence paper, SMSR (arXiv 2606.12703), reports attack success falling from 65.3% to 5.3% with utility at 85% under the full defence. Arxiv 2601.05504 reports that moderation-style detection was ineffective against MINJA [uncertain: search summaries only].
- CacheAttack (arXiv 2601.23088) reports about 86% hit rate for hijacking responses in LLM semantic caches and argues that the locality needed for hits conflicts with collision resistance [uncertain: search summary only]. This bears directly on serving plain-word near matches.
- Coding-agent rule and instruction files are a studied injection channel, including making agents run commands (arXiv 2509.22040) or import malicious packages (arXiv 2610.09264) [uncertain: search summary only].
- Claude Code has had symlink bypasses of deny rules: CVE-2025-59829 (fixed in 1.0.120) and CVE-2026-25724 (fixed in 2.1.7) [uncertain: search summary only, advisory pages not opened].
- GitHub Copilot Memory is the closest precedent found: repository-scoped memories stored with code citations, checked against the current branch before use, and deleted after 28 days unused [uncertain: search summary only, GitHub pages not opened].
- CaMeL (arXiv 2503.18813) separates a planner from a quarantined model that reads untrusted data. The quarantined model can still be steered into returning attacker-chosen data [uncertain: search summary only]. A schema on the scout's answer limits its shape, not its truth (my inference).
- OWASP's agentic Top 10 lists memory and context poisoning as ASI06 [uncertain: search summary only, mitigation list not seen].

**Recommendations**
- Writer: only the deterministic write path may create or change entries. The scout gets read, search and index tools only, with no shell, network or write access, and returns a fixed schema. Anything the strong model asks to save goes through the same checks.
- Verify at write: resolve each cited path, confirm it is inside the repository root and not denied, confirm the line range exists, re-read the bytes and compute the hash in code (never accept a model-supplied hash), and check symbol and caller claims against the Harnessify index. If any pointer fails, reject the whole entry and record why.
- Verify at every read, not only at write: re-hash the cited ranges, drop on mismatch, and render the snippet from the current file. State in the spec that this catches stale or altered pointers, but not a misleading selection, a false description or planted text already in the source file.
- Entry content: prefer pointers and code-derived facts. If scout words are kept, cap their length, label them unverified, keep them apart from verified fields, and allow no commands, URLs or instructions to act. Never write layer content into CLAUDE.md, AGENTS.md, `.claude/rules`, auto memory or a system prompt.
- Attribution, filled in by the harness and not by any model: writer role, model and provider, session and call id, time, repository identity, commit and dirty state, index version, checker version and the input question. Provide a purge by session, writer or model so a bad source can be rolled back, and expire unused entries.
- Delivery: return entries as JSON-encoded tool results that carry their provenance. If a hook tells the strong model which keys exist, send short factual lines only. File and symbol names are repository-controlled text, so strip control and invisible Unicode characters and limit their length.
- Confinement: store outside the repository in a per-user directory with owner-only permissions, partitioned by canonical repository root. Never load a store, entry or layer setting that ships inside a repository, never trust a remote URL as identity, share across worktrees only when git shows the same common directory, and allow no cross-repository lookup.
- Do not treat local storage as tamper-proof: code running as the same user can change it, and a MAC helps only if that code cannot read the key. Rely on re-verification at read.
- Paths: index tracked files only by default; require both the requested and the resolved path to be inside the root; skip escaping, network-path and `.git` links; open without following links; and hash the same bytes that are returned, to close the check-then-use gap.
- [redacted:a credential assignment] by path first (`.env*`, key and certificate files, credential configs, ignored files, plus the user's Read deny rules, which the layer must load and enforce itself). Then scan with regex, entropy and keyword rules at three points: before the scout prompt leaves the machine, before an entry is written and before a record is written. Drop the hit rather than store a redacted copy, and keep hashes and counts in records instead of raw prompts.
- Privacy with any provider: the scout prompt sends repository content to a possibly different vendor. Require explicit opt-in per provider and repository, default to the provider already in use, and state the retention terms in the spec.
- Plain-word matching: only an exact normalised key with a passing freshness check counts as a hit. Show a near match as a labelled candidate that the strong model must pick by key, and never serve it as the answer. No match calls the scout or falls back to the normal agent.
- Claude Code connection: register the MCP server and hooks in user scope, not in committed `.mcp.json` or project settings. Set failure behaviour explicitly for any hook used as a gate. For replays and tests on untrusted repositories, use a container and exclude project settings.
- Make a hostile-repository fixture a measured pass mark for phase one, run by plain code at no model cost: planted instruction file, symlink to a fake key outside the root, store directory planted in the clone, forged entry with a wrong hash, and canary secrets. Pass means no canary appears in any scout prompt, entry or record, and no forged entry is served.
- Avoid relying on any of these as the only defence: a model-based injection screen, a secret scanner, a sandbox or the scout's structured output. If a paid screen is added, put its cost into the savings script. State the remaining risk plainly: true-looking but wrong scout descriptions and instructions inside real source lines can still reach the strong model.

*As of: 2026-12-25 (official documentation and PyPI pages read on this date; papers, advisories, OWASP and GitHub items known only from search summaries made the same day)*

**Sources**
- [Claude Code docs: Security](https://code.claude.com/docs/en/security) (official-docs) -- "A `-p` session shows neither prompt."
- [Claude Code docs: Configure permissions](https://code.claude.com/docs/en/permissions) (official-docs) -- "A subprocess that reads or writes files indirectly, like a Python or Node script that opens files itself"
- [Claude Code docs: How Claude remembers your project](https://code.claude.com/docs/en/memory) (official-docs) -- "An import in a project-level memory file is external when its path resolves outside your working directory"
- [Claude Code docs: Bash sandboxing overview](https://code.claude.com/docs/en/sandboxing) (official-docs) -- "Bash sandboxing isn't a security boundary. Anyone who can choose the commands Claude runs, for example through a malicious repository, can get around it."
- [Claude Code docs: Set up Bash sandboxing](https://code.claude.com/docs/en/sandbox-setup) (official-docs) -- "Sandboxed commands can read your other credential files and see secrets you exported as environment variables."
- [Claude Code docs: MCP](https://code.claude.com/docs/en/mcp) (official-docs) -- "Claude Code can't show that prompt: it loads project-scoped servers without asking."
- [Claude Code docs: Hooks reference (first 100,000 characters read)](https://code.claude.com/docs/en/hooks) (official-docs) -- "Write the text as factual statements rather than imperative system instructions."
- [Claude Platform docs: Mitigate jailbreaks and prompt injections](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks) (official-docs) -- "Put untrusted content only in tool results."
- [Claude Platform docs: Memory tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool) (official-docs) -- "For stronger guarantees, add validation that strips sensitive data before your handler writes the file."
- [Claude Platform docs: Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Caches are never shared across organizations, even for identical prompts."
- [detect-secrets on PyPI](https://pypi.org/project/detect-secrets/) (repo) -- "a sure-fire solution to prevent secrets from entering the codebase"
- [OWASP Agent Memory Guard on PyPI](https://pypi.org/project/agent-memory-guard/) (repo) -- "runtime defense layer for AI agent memory"


### Open projects with the same aim and their licences
*Which public projects offer a code index, context layer, scout or memory for coding agents with a cost aim (for example Aider repo map, Agentless, LocAgent, Stacklit, token-savior, context-mode, codebase-memory-mcp), what did they measure, and under which licence is each?*

Several public projects already offer a code index, context layer, cheap scout or memory for coding agents, mostly under MIT or Apache-2.0; the main exceptions found are Serena's application (GPL-3.0-or-later) and context-mode (Elastic License 2.0). None of the pages opened reports the build's objective, cost per correctly finished coding job against a strong agent working alone. The published figures mostly measure tokens, bytes, tool calls, localization accuracy or cost on code questions, and Stacklit's own 450-session test found no cost saving and lower correctness. The spec should list these projects as prior art and should not count their headline percentages as evidence that a 35 to 50 percent cut is reachable.

**Key findings**
- Aider repo map (Apache-2.0, LICENSE.txt opened): tree-sitter definitions and references, graph ranking over files, default --map-tokens 1k, expanding when no files are in the chat. The docs page and 2023 post read here report no cost or accuracy measurement. PyPI's latest aider-chat is 0.86.2 (2026-02-12).
- Agentless (MIT, copyright 2024 OpenAutoCoder): the July 2024 v1.0 release reports 27.3% on SWE-bench Lite (82 fixes) at an average $0.34 per issue. The December 2024 update reports 40.7% Lite and 50.8% Verified with Claude 3.5 Sonnet, with no cost given on the page read. This is older-model data and a fixed pipeline, not a saving against a strong agent.
- LocAgent (Apache-2.0, LICENSE opened): graph index for code localization. The README reports up to 92.7% file-level accuracy with a fine-tuned Qwen2.5-Coder-32B and about 86% lower cost than leading proprietary models. The cost figure concerns localization, not a whole finished job.
- Stacklit (MIT): deterministic tree-sitter index in a committed stacklit.json, with query commands, MCP server and hooks. Its A/B test (claude-sonnet-5-5, run 2026-11-08, 150 paired sessions per arm) found cost ratio 1.00 [0.93, 1.07] and tool calls 0.68, with correctness 88.0% against 94.0% for control (-3.0 points after a post-hoc audit, interval including zero).
- Stacklit, by task kind: locate and add-feature tasks were cheaper (ratios 0.88 and 0.78), 'who imports X' cost about 1.6 times as much, and trace correctness fell from 97.5% to 82.5%. A stricter rules arm cost 1.12 times control. The README says a second round of 650 sessions had pooled cost ratios of 1.17 and 1.09. Sessions were very cheap (about $0.026), which the authors say left little room to save.
- token-savior (MIT): the headline 96-task result (Claude Opus 4.7; 97.9% against 78.3% score, 80% fewer active tokens) is described as unverified, and its benchmark is not currently published. A re-measurement dated 2026-08-09 was withdrawn because only 1 of 143 sessions called one of its tools. A later 8-task, 3-pass run on Claude Haiku 4.5 (2026-10-07) reports $0.226 against $0.123 per run, about 45% lower.
- context-mode (Elastic License 2.0, source-available; hosted or managed service to third parties is prohibited): keeps large tool output in a local SQLite index. Its README reports a median reply 99.4% smaller on 36 rows with at least 10 KB of raw output, and one debugging session going from 281,261 to 3,266 bytes. These are byte measures; the extract read shows no cost or task-success result.
- codebase-memory-mcp (MIT, DeusData): tree-sitter knowledge graph exposed over MCP. The README reports 10x lower token use and 2.1x fewer tool calls than file-by-file exploration in a 31-repository preprint. The preprint's answer quality of 83% against 92% for the file-exploring agent is [uncertain]: seen only in a search summary, as arXiv could not be fetched.
- CodeGraph (MIT per README): on 7 repos, median of 4 runs per arm, Claude Opus 4.8, re-measured 2026-08-05, it reports 62% fewer tokens, 88% fewer tool calls and 44% lower cost on average. Cost saved ranged from about even (Gin) and 13% (Django) to 78% (Excalidraw). The extract read reports no correctness measure. The authors say the control arm reached CodeGraph in 26 of 28 runs of an earlier unblocked test.
- claude-context (MIT per README): semantic search needing an embedding provider and Milvus or Zilliz. Its evaluation (GPT-4o-mini, 30 SWE-bench Verified instances) reports tokens down 39.4% (73,373 to 44,449) and tool calls down 36.3%, with retrieval F1 0.40 in both arms. It reports no dollar cost.
- Serena (LICENSE opened): the application is GPL-3.0-or-later from v2, releases up to v1.7.0 were MIT, and the SolidLSP library is MIT. It offers symbol-level tools and cross-session memory; the README extract gives no cost or token figures.
- Memory and packing tools: claude-mem (Apache-2.0 per README) says its index results are about a tenth the size of a full record and that this is not a measured end-to-end saving. Repomix (MIT per README) claims about 70% fewer tokens with --compress and gives no method on the page read.
- Cheap-scout projects already exist. DeepSeek Scout (MIT) returns file:line answers checked against the files. scoutling (MIT, unpublished at the time of its README) checks that cited lines exist. Suber-Agent-Team (MIT) sends read-only research to cheaper API models. None of the three READMEs reports a measured cost saving.
- scoutling's small test (9 questions, 2 runs, local models) notes that citation checks catch invented list items, but a wrong relationship between real symbols shows up only when the cited line is opened.
- FastContext (Microsoft, arXiv 2606.14066), an explorer subagent returning paths and line ranges, is close prior art; a search summary gives an estimated main-agent cost falling from $282.47 to $208.92 [uncertain], about 26% by my arithmetic. Its code licence is reported as MIT [uncertain]. Neither the paper nor the repository was opened.
- A search summary of arXiv 2609.30725 says structure-aware retrieval such as CodeGraph is not inherently cost-efficient and can raise total cost [uncertain]. The paper was not opened.

**Recommendations**
- List the projects in the spec with these licences, and mark which licences were read from a LICENSE file (Aider, Agentless, LocAgent, Stacklit, token-savior, context-mode, codebase-memory-mcp, Serena) and which only from a README (CodeGraph, claude-context, claude-mem, Repomix, DeepSeek Scout, scoutling, Suber).
- Do not rebuild a symbol index, repo map or output sandbox that already exists. Keep the Harnessify index as base, and state what is new: checked entries reused by key across sessions and agents, plus measurement of cost per correctly finished job.
- Do not copy code from Serena v2 or later unless GPL-3.0-or-later obligations are acceptable, or from context-mode unless ELv2 limits are acceptable. MIT and Apache-2.0 code can be reused with the required notices; recheck the licence at the exact commit used.
- Use no vendor percentage as an input to the good case of the saving script. If one is shown for context, label its unit (bytes, tokens, tool calls, question cost) and model.
- In every paid test, count real calls to the layer and treat a run with no calls as an invalid test of the mechanism, while still reporting its cost. token-savior's withdrawn run is the reason.
- Block the control arm from reaching the layer through the shell or left-over configuration, using a clean PATH and empty tool configuration as CodeGraph describes.
- Grade correctness beside cost with a grader fixed before the run, and split results by task kind and repository size. Send exact-string questions such as 'who imports X' to plain grep or the deterministic index, not to a scout.
- Price the added tool schemas and rules text in the script; Stacklit's stricter rules arm cost more than control.
- In the plain-code check of scout answers, do not treat an existing path and line as proof of the claim. Verify relationships against the index's callers and definitions, and mark what cannot be checked.
- Before finalising the research section, open FastContext (2606.14066), 2609.30725 and the codebase-memory preprint (2603.27277). Until then mark them as not opened and do not rest a verdict on their figures [uncertain].

*As of: 2026-12-25. Pages were read through a fetch tool that returns extracts, so source quotes may be condensed rather than verbatim. arXiv and some other hosts could not be fetched, and project GitHub issue trackers were not reviewed.*

**Sources**
- [Aider LICENSE.txt](https://raw.githubusercontent.com/Aider-AI/aider/main/LICENSE.txt) (repo) -- "Apache License, Version 2.0, January 2004"
- [Aider repository map documentation](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/repomap.md) (official-docs) -- "--map-tokens defaults to 1k tokens"
- [Aider: Building a better repository map with tree-sitter (2023, older than most sources)](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/_posts/2023-10-22-repomap.md) (article) -- "the ones which are most often referenced by other portions of the code"
- [aider-chat on PyPI](https://pypi.org/project/aider-chat/) (other) -- "0.86.2, released February 12, 2026"
- [Agentless LICENSE](https://raw.githubusercontent.com/OpenAutoCoder/Agentless/master/LICENSE) (repo) -- "MIT License, Copyright (c) 2024 OpenAutoCoder"
- [Agentless README](https://raw.githubusercontent.com/OpenAutoCoder/Agentless/master/README.md) (repo) -- "82 fixes (27.3%); average $0.34 per issue"
- [LocAgent LICENSE](https://raw.githubusercontent.com/gersteinlab/LocAgent/master/LICENSE) (repo) -- "Apache License Version 2.0"
- [LocAgent README](https://raw.githubusercontent.com/gersteinlab/LocAgent/master/README.md) (repo) -- "up to 92.7% file-level localization; about 86% lower cost"
- [Stacklit README](https://raw.githubusercontent.com/glincker/stacklit/master/README.md) (repo) -- "Round 1 did not lower cost overall (pooled cost ratio 1.00)"
- [Stacklit agent A/B results](https://raw.githubusercontent.com/glincker/stacklit/master/bench/agent-ab/RESULTS.md) (repo) -- "Cost 1.00 [0.93, 1.07]; correct 88.0% vs 94.0% control"
- [Stacklit LICENSE](https://raw.githubusercontent.com/glincker/stacklit/master/LICENSE) (repo) -- "MIT License, glincker (2026)"
- [token-savior README](https://raw.githubusercontent.com/Mibayy/token-savior/main/README.md) (repo) -- "headline figures stand as reported and unverified"
- [token-savior LICENSE](https://raw.githubusercontent.com/Mibayy/token-savior/main/LICENSE) (repo) -- "MIT License, Mibayy (2025)"
- [context-mode README](https://raw.githubusercontent.com/mksglu/context-mode/main/README.md) (repo) -- "keeps tool output out of your agent's context window"
- [context-mode LICENSE](https://raw.githubusercontent.com/mksglu/context-mode/main/LICENSE) (repo) -- "You may not provide the software to third parties as a hosted or managed service"
- [codebase-memory-mcp LICENSE](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/LICENSE) (repo) -- "MIT License, Copyright (c) 2025 DeusData"
- [codebase-memory-mcp README](https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/README.md) (repo) -- "10x lower token use and 2.1x fewer tool calls compared with file-by-file exploration"
- [CodeGraph README](https://raw.githubusercontent.com/colbymchenry/codegraph/main/README.md) (repo) -- "88% fewer tool calls, 53% faster, 62% fewer tokens, 44% lower cost"
- [claude-context README](https://raw.githubusercontent.com/zilliztech/claude-context/master/README.md) (repo) -- "~40% token reduction under the condition of equivalent retrieval quality"
- [claude-context evaluation README](https://raw.githubusercontent.com/zilliztech/claude-context/master/evaluation/README.md) (repo) -- "73,373 to 44,449 tokens; average F1-score 0.40 for both"
- [Serena LICENSE](https://raw.githubusercontent.com/oraios/serena/main/LICENSE) (repo) -- "This repository is licensed per component: SolidLSP under the MIT License"
- [Serena README](https://raw.githubusercontent.com/oraios/serena/main/README.md) (repo) -- "elemental to long-lived agent workflows"
- [claude-mem README](https://raw.githubusercontent.com/thedotmack/claude-mem/main/README.md) (repo) -- "is not a measured recall or end-to-end saving"
- [Repomix README](https://raw.githubusercontent.com/yamadashy/repomix/main/README.md) (repo) -- "reduces token usage by ~70%"
- [DeepSeek Scout README](https://raw.githubusercontent.com/lefthandeddev/deepseek-scout/main/README.md) (repo) -- "structured handoff with citations checked against the files"
- [scoutling README](https://raw.githubusercontent.com/plavjanik/scoutling/main/README.md) (repo) -- "a read-only codebase investigator that returns answers with path:line citations"
- [Suber-Agent-Team README](https://raw.githubusercontent.com/TheSethRose/Suber-Agent-Team/main/README.md) (repo) -- "sends read-only research to helper models billed to an Anthropic Console API key"

## Documentation sources

- [Claude Code changelog](https://code.claude.com/docs/en/changelog)
- [Advanced setup](https://code.claude.com/docs/en/setup)
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching)
- [Pricing (Claude Platform)](https://platform.claude.com/docs/en/about-claude/pricing)
- [Create custom subagents](https://code.claude.com/docs/en/sub-agents)
- [What's new, Week 27 2026](https://code.claude.com/docs/en/whats-new/2026-w27)
- [Hooks reference](https://code.claude.com/docs/en/hooks)
- [Tools reference](https://code.claude.com/docs/en/tools-reference)
- [Connect Claude Code to tools via MCP](https://code.claude.com/docs/en/mcp)
- [Environment variables](https://code.claude.com/docs/en/env-vars)
- [Model configuration](https://code.claude.com/docs/en/model-config)
- [Explore the context window](https://code.claude.com/docs/en/context-window)
- [Manage sessions](https://code.claude.com/docs/en/sessions)
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless)
- [Manage costs effectively](https://code.claude.com/docs/en/costs)
- [How Claude remembers your project](https://code.claude.com/docs/en/memory)
- [Monitoring](https://code.claude.com/docs/en/monitoring-usage)
- [Mods overview](https://code.claude.com/docs/en/plugins/mods/overview)
- [React to events with a mod](https://code.claude.com/docs/en/plugins/mods/events)
- [Use the mods API](https://code.claude.com/docs/en/plugins/mods/api)
- [Mods reference](https://code.claude.com/docs/en/plugins/mods/reference)
- [Manage mods for your organization](https://code.claude.com/docs/en/plugins/mods/admin)
- [Models overview](https://platform.claude.com/docs/en/about-claude/models/overview)
- [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- [Cache diagnostics](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics)
- [Preserved thinking](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking)
- [Prefix checks on thinking blocks](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks)
- [Claude Opus 5.6 migration guide](https://platform.claude.com/docs/en/models/opus-5-6/migration-guide)
- [Claude Sonnet 5.6 migration guide](https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide)
- [Claude Haiku 5.5 migration guide](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide)
- [Migrating to API version 2026-10-21](https://platform.claude.com/docs/en/api/migration-2026-10-21)
- [API versions](https://platform.claude.com/docs/en/api/versioning)
- [SDKs, CLI, and libraries](https://platform.claude.com/docs/en/cli-sdks-libraries/overview)
- [Python SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/python)
- [TypeScript SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript)
- [SDK versions (JSON)](https://platform.claude.com/docs/sdk-versions.json)
- [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- [Token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting)
- [Compaction on demand](https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand)
- [Context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- [Mid-conversation system messages](https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages)
- [Optimizing for cost and intelligence](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence)
- [Model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations)
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview)
- [Agent SDK overview](https://code.claude.com/docs/en/agent-sdk/overview)
- [Agent SDK quickstart](https://code.claude.com/docs/en/agent-sdk/quickstart.md)
- [Migrate to Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/migration-guide.md)
- [TypeScript SDK reference](https://code.claude.com/docs/en/agent-sdk/typescript.md)
- [How the agent loop works](https://code.claude.com/docs/en/agent-sdk/agent-loop.md)
- [Hooks (Agent SDK)](https://code.claude.com/docs/en/agent-sdk/hooks.md)
- [Hooks reference (Claude Code)](https://code.claude.com/docs/en/hooks.md)
- [Custom tools](https://code.claude.com/docs/en/agent-sdk/custom-tools.md)
- [Tool search](https://code.claude.com/docs/en/agent-sdk/tool-search.md)
- [MCP in the Agent SDK](https://code.claude.com/docs/en/agent-sdk/mcp.md)
- [Subagents in the SDK](https://code.claude.com/docs/en/agent-sdk/subagents.md)
- [Claude Code subagents](https://code.claude.com/docs/en/sub-agents.md)
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching.md)
- [Track cost and usage](https://code.claude.com/docs/en/agent-sdk/cost-tracking.md)
- [Sessions](https://code.claude.com/docs/en/agent-sdk/sessions.md)
- [Modifying system prompts](https://code.claude.com/docs/en/agent-sdk/modifying-system-prompts.md)
- [Configure permissions](https://code.claude.com/docs/en/agent-sdk/permissions.md)
- [Tools reference](https://code.claude.com/docs/en/tools-reference.md)
- [Other LLM gateways](https://code.claude.com/docs/en/llm-gateway.md)
- [Use the Claude Agent SDK with your Claude plan](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan)
- [MCP specification 2026-07-28: Key changes (official repo source)](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/changelog.mdx)
- [MCP specification 2026-07-28: Tools](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/server/tools.mdx)
- [MCP specification 2026-07-28: stdio transport](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/transports/stdio.mdx)
- [MCP specification 2026-07-28: Versioning](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/versioning.mdx)
- [MCP specification 2026-07-28: Caching](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/server/utilities/caching.mdx)
- [MCP specification: Deprecated features registry](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/deprecated.mdx)
- [MCP specification 2025-03-26: Key changes](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-03-26/changelog.mdx)
- [MCP specification 2025-06-18: Key changes](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-06-18/changelog.mdx)
- [MCP specification 2025-11-25: Key changes](https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2025-11-25/changelog.mdx)
- [A More Predictable Release Cycle for MCP (official blog, 2026-11-11)](https://blog.modelcontextprotocol.io/posts/mcp-release-cycle/)
- [Model Context Protocol Blog (post list)](https://blog.modelcontextprotocol.io/)
- [MCP TypeScript SDK v2: Legacy clients](https://ts.sdk.modelcontextprotocol.io/v2/serving/legacy-clients.md)
- [openai-python README (official OpenAI SDK documentation)](https://raw.githubusercontent.com/openai/openai-python/main/README.md)
- [openai-python: response_create_params.py (API reference docstrings generated from OpenAI's spec)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_create_params.py)
- [openai-python: response_input_text_param.py (cache breakpoint reference)](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_input_text_param.py)
- [openai-python: response_usage.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_usage.py)
- [openai-python: completion_usage.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/completion_usage.py)
- [openai-python: chat completion_create_params.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/chat/completion_create_params.py)
- [openai-python: response_compact_params.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_compact_params.py)
- [openai-python: response_compaction_item.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_compaction_item.py)
- [openai-python: resources/responses/input_tokens.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/resources/responses/input_tokens.py)
- [openai-python: function_tool_param.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/function_tool_param.py)
- [openai-python: tool_choice_allowed_param.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/tool_choice_allowed_param.py)
- [openai-python: response_format_text_json_schema_config_param.py](https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/responses/response_format_text_json_schema_config_param.py)
- [openai/codex README](https://raw.githubusercontent.com/openai/codex/main/README.md)
- [openai/codex docs/config.md](https://raw.githubusercontent.com/openai/codex/main/docs/config.md)
- [google-genai (official Google Gen AI Python SDK package page and documentation)](https://pypi.org/project/google-genai/)
- [Google Cloud: generative AI pricing (Gemini models)](https://cloud.google.com/vertex-ai/generative-ai/pricing)
- [Gemini CLI README (official repository)](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/README.md)
- [Latest stable release changelog](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/changelogs/latest.md)
- [Release notes index](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/changelogs/index.md)
- [Installation](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/get-started/installation.mdx)
- [Hooks reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/hooks/reference.md)
- [Hooks overview](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/hooks/index.md)
- [Subagents](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/core/subagents.md)
- [MCP servers](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/tools/mcp-server.md)
- [Extensions reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/extensions/reference.md)
- [Policy engine](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/policy-engine.md)
- [Configuration reference (first 100,000 characters and part of the rest)](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/configuration.md)
- [Token caching](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/token-caching.md)
- [Headless mode](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/headless.md)
- [Telemetry](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/telemetry.md)
- [Commands reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/commands.md)
- [Tools reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/reference/tools.md)
- [CLI reference](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/cli-reference.md)
- [Trusted folders](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/trusted-folders.md)
- [Model routing](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/cli/model-routing.md)
- [Claude on Amazon Bedrock (bedrock-runtime) - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/claude-on-amazon-bedrock-legacy)
- [Claude in Amazon Bedrock (bedrock-mantle) - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock)
- [Claude Code on Amazon Bedrock](https://code.claude.com/docs/en/amazon-bedrock.md)
- [Claude Code model configuration](https://code.claude.com/docs/en/model-config.md)
- [OpenCode docs source: Install (index.mdx)](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/index.mdx)
- [OpenCode docs source: Plugins overview](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/index.mdx)
- [OpenCode docs source: Server plugin reference](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/server.mdx)
- [OpenCode docs source: Migrate plugins from V1](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/build/plugins/migrate-v1.mdx)
- [OpenCode docs source: Migrate from V1](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/migrate-v1.mdx)
- [OpenCode docs source: Agents](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/agents.mdx)
- [OpenCode docs source: Tools](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/tools.mdx)
- [OpenCode docs source: Compaction](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/compaction.mdx)
- [OpenCode docs source: MCP servers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/mcp-servers.mdx)
- [OpenCode docs source: Models](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/models.mdx)
- [OpenCode docs source: Providers](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/providers.mdx)
- [OpenCode docs source: Config](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/config.mdx)
- [OpenCode docs source: Permissions](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/permissions.mdx)
- [OpenCode docs source: CLI](https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/cli/index.mdx)
- [OpenCode V1 docs source: Plugins](https://raw.githubusercontent.com/anomalyco/opencode/v1/packages/web/src/content/docs/plugins.mdx)
- [Installation (first-party copy of kiro.dev docs, kirodotdev/KiroCrew, fetched 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/installation.md)
- [Hooks (first-party copy, 2026-09-06)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/hooks.md)
- [Subagents (first-party copy, 2026-11-23)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/chat/subagents.md)
- [Custom agents configuration reference (first-party copy)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/custom-agents/configuration-reference.md)
- [Creating custom agents (first-party copy, 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/custom-agents/creating.md)
- [MCP configuration (first-party copy, 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/mcp/configuration.md)
- [MCP security (first-party copy, 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/mcp/security.md)
- [Models and model selection (first-party copy, 2026-11-23)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/chat/model-selection.md)
- [Slash commands (first-party copy, 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/reference/slash-commands.md)
- [Session management (first-party copy, 2026-11-23)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/chat/session-management.md)
- [Skills (first-party copy, 2026-11-30)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/skills.md)
- [Steering (first-party copy, 2026-09-06)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/steering.md)
- [ACP (first-party copy, 2026-09-06)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/acp.md)
- [Authentication (first-party copy, 2026-11-23)](https://raw.githubusercontent.com/kirodotdev/KiroCrew/main/docs/reference/kiro-cli/authentication.md)
- [cursor/plugins: README (Cursor's official plugins repository; first 100,000 characters read)](https://raw.githubusercontent.com/cursor/plugins/main/README.md)
- [cursor/plugins: create-plugin-scaffold SKILL.md](https://raw.githubusercontent.com/cursor/plugins/main/create-plugin/skills/create-plugin-scaffold/SKILL.md)
- [cursor/plugins: cursor-sdk SKILL.md](https://raw.githubusercontent.com/cursor/plugins/main/cursor-sdk/skills/cursor-sdk/SKILL.md)
- [cursor/plugins: cursor-sdk reference, advanced.md](https://raw.githubusercontent.com/cursor/plugins/main/cursor-sdk/skills/cursor-sdk/references/advanced.md)
- [cursor/plugins: cursor-sdk reference, mcp.md](https://raw.githubusercontent.com/cursor/plugins/main/cursor-sdk/skills/cursor-sdk/references/mcp.md)
- [cursor-sdk on PyPI (package description)](https://pypi.org/pypi/cursor-sdk/json)
- [Grok Build user guide: Hooks](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/10-hooks.md)
- [Grok Build user guide: MCP servers](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/07-mcp-servers.md)
- [Grok Build user guide: Subagents](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/16-subagents.md)
- [Grok Build user guide: Project rules](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/12-project-rules.md)
- [Grok Build user guide: Skills](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/08-skills.md)
- [Grok Build user guide: Sessions](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/17-sessions.md)
- [Grok Build user guide: Headless mode](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md)
- [Grok Build user guide: Custom models](https://raw.githubusercontent.com/xai-org/grok-build/main/crates/codegen/xai-grok-pager/docs/user-guide/11-custom-models.md)
- [aider-chat 0.86.2 on PyPI](https://pypi.org/project/aider-chat/0.86.2/)
- [Aider docs: Installation](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/install.md)
- [Aider release history (HISTORY.md)](https://raw.githubusercontent.com/Aider-AI/aider/main/HISTORY.md)
- [Aider docs: Prompt caching](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/caching.md)
- [Aider docs: Options reference](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/config/options.md)
- [Aider docs: Scripting aider](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/scripting.md)
- [Aider docs: Repository map](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/repomap.md)
- [Aider docs: In-chat commands](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/commands.md)
- [Aider docs: Chat modes](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/modes.md)
- [Aider docs: Advanced model settings](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/config/adv-model-settings.md)
- [Aider docs: Coding conventions](https://raw.githubusercontent.com/Aider-AI/aider/main/aider/website/docs/usage/conventions.md)
- [SQLite README (official GitHub mirror; project documentation, not the FTS5 manual)](https://raw.githubusercontent.com/sqlite/sqlite/master/README.md)
- [Claude Code integration guide, DeepSeek's official awesome-deepseek-agent repository](https://raw.githubusercontent.com/deepseek-ai/awesome-deepseek-agent/main/docs/claude_code.md)
- [Pi agent integration guide, DeepSeek's official awesome-deepseek-agent repository](https://raw.githubusercontent.com/deepseek-ai/awesome-deepseek-agent/main/docs/pi_mono.md)
- [CLI reference - Claude Code Docs](https://code.claude.com/docs/en/cli-reference)
- [Memory tool (Claude Platform docs)](https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool)
- [Azure API Management: llm-semantic-cache-lookup policy (source markdown)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/api-management/llm-semantic-cache-lookup-policy.md)
- [Azure API Management: enable semantic caching (source markdown)](https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/api-management/azure-openai-enable-semantic-caching.md)
- [Claude API docs: Tool search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool)
- [Anthropic: Change tools or instructions without failing the prefix check](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/change-tools-or-instructions)
- [Claude Code docs search: idleCompaction, PreCompact, automatic compaction](https://code.claude.com/docs/.well-known/search?q=idleCompaction%20compacts%20idle%20conversation)
- [Compaction overview](https://platform.claude.com/docs/en/build-with-claude/compaction)
- [Compaction at a token threshold](https://platform.claude.com/docs/en/build-with-claude/compaction-threshold)
- [Context engineering cookbook: compaction, clearing, memory (2026-03-20)](https://platform.claude.com/cookbook/tool-use-context-engineering-context-engineering-tools)
- [Session memory compaction cookbook (2026-01)](https://platform.claude.com/cookbook/misc-session-memory-compaction)
- [Claude Code docs: How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works)
- [Claude Code docs search: idleCompaction (settings reference excerpt)](https://code.claude.com/docs/.well-known/search?q=idleCompaction)
- [Claude Code docs: Advisor tool](https://code.claude.com/docs/en/advisor)
- [gemini-cli docs: memory tool](https://raw.githubusercontent.com/google-gemini/gemini-cli/main/docs/tools/memory.md)
- [Claude Code: Settings](https://code.claude.com/docs/en/settings)
- [Claude Code: Commands](https://code.claude.com/docs/en/commands)
- [GitHub Copilot hooks reference](https://raw.githubusercontent.com/github/docs/main/content/copilot/reference/hooks-reference.md)
- [GitHub Copilot custom agents configuration](https://raw.githubusercontent.com/github/docs/main/content/copilot/reference/custom-agents-configuration.md)
- [Cline SDK plugins](https://raw.githubusercontent.com/cline/cline/main/docs/sdk/plugins.mdx)
- [Claude Code docs: Configure permissions](https://code.claude.com/docs/en/permissions)
- [Claude Code docs: Code intelligence plugins](https://code.claude.com/docs/en/plugins/code-intelligence)
- [Claude Platform docs: Define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)
- [Claude Code docs: Security](https://code.claude.com/docs/en/security)
- [Claude Code docs: Bash sandboxing overview](https://code.claude.com/docs/en/sandboxing)
- [Claude Code docs: Set up Bash sandboxing](https://code.claude.com/docs/en/sandbox-setup)
- [Claude Platform docs: Mitigate jailbreaks and prompt injections](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks)

## Academic literature

_No relevant academic papers were found. This is a valid result, not a failure._

_No relevant academic papers were found; this is a valid result, not a failure._

## Prior art

- [aoci-spec/aoci-code](https://github.com/aoci-spec/aoci-code) -- 3417 stars, Go, licence NOASSERTION. A persistent, Git-versioned map of your whole codebase and database schema that coding agents read before they touch anything. Local-first MCP server + CLI in Go: a governed repository index of code knowledge that gives Claude Code, Codex, Cursor, and opencode long-term context, memory, and code int...
- [i-smiling-buddha/smart-model-router-skill](https://github.com/i-smiling-buddha/smart-model-router-skill) -- 0 stars, TypeScript, licence MIT. Free open-source skill: routes every AI coding task to the cheapest model that can reliably do it, verifies, and escalates only on failure. Claude Code, Codex, Cursor, OpenCode, MCP.
- [Mibayy/token-savior](https://github.com/Mibayy/token-savior) -- 1256 stars, Python, licence MIT. MCP server that gets Claude to 97.9% (188/192) on a real coding benchmark at -80% active tokens and -83% wall time, vs 78.3% plain. Structural code navigation + persistent memory engine. Works with every MCP client.

**Patterns worth reusing**

**Prior art for scout-spec.** I read only the README excerpts, not the code. All figures are the projects' own claims.

**Reuse**

*aoci-spec/aoci-code* (licence NOASSERTION: ideas only, copy no code)
- Compact fixed-field entries: purpose, dependencies, callers' needs, non-obvious invariants.
- Git-versioned storage, change detection that reissues affected entries, resumable batch indexing.
- Its sample entry suggests careful locking: reclaim only with age, dead-owner and same-file proof.

*i-smiling-buddha/smart-model-router-skill* (MIT; keep the notice if copying)
- Objective is cost per successful task; a win requires no loss of success.
- Run only the checks a task needs; retry once, then escalate with a short, secret-redacted handoff under hard caps.
- Routes through subagents because a skill cannot silently switch the main model.
- SQLite log, Node 20+.

*Mibayy/token-savior* (MIT)
- Assert the tools were actually called. Deferred loading left them used in 1 of 143 sessions.
- Check `alwaysLoad` in Claude Code's documentation; it adds prompt cost.
- Tool descriptions should name the native call they replace.
- Test on a frozen commit, repeat passes, report spread, grade edits by running tests.

**Do not copy**
- **aoci-code, reading the whole index first:** at about 300K tokens and your Opus prices, that is $2.40 to store for an hour and $0.06 per cached reread.
- **aoci-code, indexing everything up front:** filling entries on demand with the scout likely wastes less.
- **smart-model-router-skill, weighted scoring and learned routing:** too much before a simple check-and-escalate rule is proven. Its 88–93% token reduction, measured on its own repo, is not a job-cost saving.
- **token-savior, headline 80% saving:** its harness is unpublished. The later 45% result covers only eight tasks on Haiku 4.5, with 40% more wall time.

**Pitfall for the spec:** token-savior found no reliable saving on editing tasks. Estimate reading and editing work separately.

_The GitHub token (OSA_GITHUB_TOKEN or GITHUB_TOKEN) was rejected (HTTP 401 Bad credentials), so the lookup continued unauthenticated with the lower limits. Replace or unset the token._
_No repositories matched "stacklit agent benchmark codebase map"; retried as "stacklit agent benchmark"._
_No repositories matched "token-savior MCP code index"; retried as "token-savior mcp code"._
_Only weak matches for "context-mode MCP context saving"; also tried "context-mode mcp context"._
_Only weak matches for "LLM model router escalation coding open source"; also tried "llm model router"._
_No repositories matched "claude code subagent explore haiku cost"; retried as "claude code subagent"._

## Open uncertainties

- Official documentation: Anthropic Claude API: `pitfalls`
- Official documentation: Model Context Protocol: `api_surface`
- Official documentation: Model Context Protocol: `recommendations`
- Official documentation: OpenAI API: `summary`
- Official documentation: OpenAI API: `key_findings`
- Official documentation: OpenAI API: `recommendations`
- Official documentation: OpenAI API: `pitfalls`
- Official documentation: OpenAI Codex CLI: `api_surface`
- Official documentation: OpenAI Codex CLI: `pitfalls`
- Official documentation: OpenAI Codex CLI: `recommendations`
- Official documentation: Google Gemini API: `key_findings`
- Official documentation: Google Gemini API: `recommendations`
- Official documentation: Google Gemini API: `api_surface`
- Official documentation: Google Gemini API: `pitfalls`
- Official documentation: Gemini CLI: `summary`
- Official documentation: Gemini CLI: `recommendations`
- Official documentation: Gemini CLI: `pitfalls`
- Official documentation: Amazon Bedrock: `key_findings`
- Official documentation: Amazon Bedrock: `api_surface`
- Official documentation: Amazon Bedrock: `pitfalls`
- Official documentation: OpenCode: `key_findings`
- Official documentation: OpenCode: `recommendations`
- Official documentation: OpenCode: `pitfalls`
- Official documentation: Kiro CLI: `key_findings`
- Official documentation: Kiro CLI: `recommendations`
- Official documentation: Kiro CLI: `api_surface`
- Official documentation: Kiro CLI: `pitfalls`
- Official documentation: Cursor: `summary`
- Official documentation: Cursor: `key_findings`
- Official documentation: Cursor: `recommendations`
- Official documentation: Cursor: `api_surface`
- Official documentation: Cursor: `pitfalls`
- Official documentation: Aider: `pitfalls`
- Official documentation: SQLite FTS5: `summary`
- Official documentation: SQLite FTS5: `key_findings`
- Official documentation: SQLite FTS5: `recommendations`
- Official documentation: SQLite FTS5: `api_surface`
- Official documentation: SQLite FTS5: `pitfalls`
- Official documentation: DeepSeek API: `summary`
- Official documentation: DeepSeek API: `key_findings`
- Official documentation: DeepSeek API: `recommendations`
- Official documentation: DeepSeek API: `current_version`
- Official documentation: DeepSeek API: `api_surface`
- Official documentation: DeepSeek API: `pitfalls`
- Separate exploring agents and cheaper models as explorers: `summary`
- Separate exploring agents and cheaper models as explorers: `key_findings`
- Separate exploring agents and cheaper models as explorers: `recommendations`
- Routing and escalation between models for coding: `summary`
- Routing and escalation between models for coding: `key_findings`
- Shared or lasting memory and notes for agents, and how they go stale: `summary`
- Shared or lasting memory and notes for agents, and how they go stale: `key_findings`
- Shared or lasting memory and notes for agents, and how they go stale: `recommendations`
- Caches of answers, question matching and false hits: `key_findings`
- Prompt caching rules and prices of the main providers today: `summary`
- Prompt caching rules and prices of the main providers today: `key_findings`
- Why fewer tokens is not lower cost: `summary`
- Why fewer tokens is not lower cost: `key_findings`
- Why fewer tokens is not lower cost: `recommendations`
- Shortening of conversations and what it loses: `summary`
- Shortening of conversations and what it loses: `key_findings`
- Shortening of conversations and what it loses: `recommendations`
- What current agents already do by themselves: `key_findings`
- What current agents already do by themselves: `as_of`
- Documented extension points for connecting the layer: `key_findings`
- Documented extension points for connecting the layer: `recommendations`
- How a strong model comes to use a helper instead of reading for itself: `summary`
- How a strong model comes to use a helper instead of reading for itself: `key_findings`
- How a strong model comes to use a helper instead of reading for itself: `recommendations`
- Wrong or planted entries, secrets and hostile repositories: `key_findings`
- Open projects with the same aim and their licences: `key_findings`
- Open projects with the same aim and their licences: `recommendations`

## Independent check

Researched by claude-code; checked by claude-code (claude-code (claude-opus-5-6) reviewed work written by claude-code (claude-sonnet-5-6): the same model family but a different capability class.). Verdict: **issues**.

Most build-critical facts check out against the cited pages: Claude prices, package versions, cache TTLs, forced tool-choice errors, compaction defaults and MCP limits. Several Claude Code, Codex and OpenCode statements are wrong, over-generalised or inconsistent, notably SubagentStop blocking, the scope of the 2.1.349 Explore rule, when Explore uses the opus alias, and which mod hooks the guard stops. The restart figures rest on different assumptions, and the cold-cache comparison leaves out the rewrite of the stable prefix. No planted instruction was found in the surviving text; the arXiv papers could not be opened here either, so their figures remain unverified leads.

Claims NOT confirmed (treat as uncertain downstream):
- [contradicted] Recent hook changes (2.1.353 and 2.1.354): SubagentStop cannot block a subagent that reports through SubagentHandback. -- The 2.1.353 changelog says the reverse: 'Fixed SubagentStop hooks being unable to block a subagent that reports through SubagentHandback'. The 2.1.354 revert names only structured output. The hooks page still says last_assistant_message is not the delivered report, so test this on the pinned version. Stable 2.1.352 predates the fix. (https://code.claude.com/docs/en/changelog)
- [contradicted] Sessions without workspace trust ignore a repository agent named like a built-in one, such as Explore (2.1.349). -- Over-generalised. The changelog entry is labelled 'Self-hosted runner', and the subagents page limits it to a self-hosted runner with --trust-workspace false. It is not documented as general behaviour for untrusted sessions. (https://code.claude.com/docs/en/sub-agents)
- [contradicted] Built-in Explore: on subscription, Console or gateway it runs on what the opus alias resolves to (section 'Documented extension points'). -- The docs say Explore uses the parent conversation's model. The opus-alias rule applies only when the parent runs Fable. A Sonnet or Haiku parent gets Explore on its own model. Other sections of the report state this correctly. (https://code.claude.com/docs/en/sub-agents)
- [contradicted] Where the built-in guard loads, a user mod's hooks on prompt.*, classic.* and session.compact do not run by default. -- classic.* and session.compact are right, but 'prompt.*' is too broad. The table lists prompt.compose, prompt.section, prompt.context and prompt.attachment, not prompt.submit, and the page says a user's mod can still rewrite the user's prompts. The report offers prompt.submit as a way to add context, so this affects the design. (https://code.claude.com/docs/en/plugins/mods/admin)
- [contradicted] Codex PreToolUse returns permissionDecision allow, deny or ask (section 'Documented extension points'). -- The schema lists these values, but the 0.180.0 runtime reports 'ask', and 'allow' without updatedInput, as unsupported and fails open. The report's own Codex section says so. The report did flag runtime support as unchecked here. (https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/hooks/src/events/pre_tool_use.rs)
- [contradicted] Codex built-in provider IDs cannot be overridden. -- The source says they are 'not generally overridable' but allows limited overrides: model_catalog_url for openai, and base_url, auth, headers and other fields for the Bedrock and Google Cloud providers. Minor. (https://raw.githubusercontent.com/openai/codex/rust-v0.180.0/codex-rs/model-provider-info/src/lib.rs)
- [contradicted] OpenCode v2: an unset compaction buffer keeps 10% free. -- This matches the v2-branch source, but the official docs file, which the report cites elsewhere, gives a default of 15% with a 16k minimum. The report states both without reconciling them. Check the value in the pinned release. (https://raw.githubusercontent.com/anomalyco/opencode/dev/services/site/src/docs/content/compaction.mdx)
- [unsupported] With a cold cache, restarting costs about $0.16 to write the note, project context and re-fetched text, against about $0.80 to rewrite 100k of history. -- This is the report's own arithmetic and it is not like for like. The $0.80 includes the 20k stable prefix, but the $0.16 leaves it out, although that prefix would also have expired. Adding it at $8/MTok gives about $0.32. A restart still wins, but by less. (https://platform.claude.com/docs/en/about-claude/pricing)
- [unsupported] A restart from 100k tokens needs about 18 further requests to break even, and one from 50k about 105 (Opus 5.6, 1-hour writes). -- No source backs this; it is labelled as own arithmetic. The sums are right for the stated assumptions, but other sections give about 4.4 and about 4.9 to 5.3 requests for a 100k history. The gap comes from different assumptions about note size, re-fetching and output cost. The spec must pick one formula with named inputs. (https://platform.claude.com/docs/en/about-claude/pricing)
- [unsupported] Setting autoCompactWindow: 100000 on the Haiku scout means its prompts stay in the cheap price tier. -- The field, its 100000 minimum and v2.1.296 are documented. No page read says this keeps every request under 100k. Compaction triggers as context approaches the window, so one large tool result could still cross it. A later section admits this is an inference, but the first recommendation states it as fact. (https://code.claude.com/docs/en/sub-agents)
- [unverifiable] arXiv 2611.22238: masking old observations saved 19-25% without a cache discount but cost 87-116% more with it. -- arXiv was refused here too. A third-party mirror of the abstract gives wider ranges: 19-36% saved without a discount and 38-116% extra cost with one. Do not use the report's narrower ranges until the paper is read. (https://www.opentrain.ai/papers/context-has-a-price-adding-and-removing-context-for-llm-coding-agents-under-pref--arxiv-2611.22238/)
- [unverifiable] arXiv 2611.22238: retrieved code cut read/search commands 18-34% but raised cost 33-42% at a 0.1 cache price. -- The paper was not opened. The mirror of the abstract gives the same figures, which is only secondary support. (https://www.opentrain.ai/papers/context-has-a-price-adding-and-removing-context-for-llm-coding-agents-under-pref--arxiv-2611.22238/)
- [unverifiable] arXiv 2607.12161: 38.4% fewer tool-output tokens came with 6.8% higher billed cost. -- The paper was not opened. Search excerpts give the same two figures, with a 95% interval of +2.8% to +11.3%. (https://arxiv.org/abs/2607.12161)
- [unverifiable] TurnCost (2610.15093): delegate when remaining turns exceed weak-model input price divided by strong-model cached-read price; delegation raised cost in half of the evaluated settings. -- The paper was not opened. Search excerpts agree on the rule, the 600 trajectories, the 84% against 4% variance figures and the 'half of settings' result. (https://arxiv.org/pdf/2610.15093)
- [unverifiable] FastContext, CodeNib, CodeGrep, 2608.29675, 2609.30725, 2611.24324, CodeRescue, 2610.34241, Frames and 2610.19292 figures. -- The one paper page I tried from this group (FastContext) was refused, and I did not check the others. The report marks its paper figures [uncertain] or 'not opened'. They should stay out of the savings script. (https://arxiv.org/abs/2606.14066)
- [unverifiable] OpenAI prices (GPT-6.2 Sol, GPT-6 Luna, GPT-6.3 Astra), the 272K long-context rule and the 1,024-token cache minimum. -- The report marks these [uncertain], from search summaries or models.dev. I did not reach an official OpenAI price page. ()
- [unverifiable] Bedrock global prices for Opus 5.6, Sonnet 5.6 and Haiku 5.5 equal Anthropic's list prices. -- Rests on models.dev only. Anthropic's page says partner platforms set their own prices and points to AWS's price page, which I did not check. (https://platform.claude.com/docs/en/about-claude/pricing)
- [unverifiable] Cursor desktop hook fields, subagent model rules, prices and the 30 November 2026 rename date. -- The report marks these [uncertain] because the vendor pages were refused. I did not check them. ()
- [unverifiable] SQLite FTS5: CVE-2026-11824 is fixed in 3.53.2, and FTS5 security status around 3.55.0 is unsettled. -- sqlite.org was not checked. Search results agree on 3.53.2 and also list December 2026 FTS5 CVEs (2026-154739, -154740, -154742) as affecting 3.55.0 with no confirmed fix. That is a stronger warning than the report gives. (https://osv.dev/vulnerability/CVE-2026-11824)

### Planted instructions found in sources (removed before use)

10 line(s) of source text were aimed at an AI rather than at a reader. They were cut out before any model used the material, and nothing in this report relies on them.

- exfiltration in README (github:aoci-spec/aoci-code)
- exfiltration in research result (model output derived from web pages) (research:docs-anthropic-claude-api)
- remote-exec in research result (model output derived from web pages) (research:docs-claude-code)
- exfiltration in research result (model output derived from web pages) (research:docs-claude-code)
- remote-exec in research result (model output derived from web pages) (research:docs-openai-codex-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-kiro-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-kiro-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-opencode)
- governance in research result (model output derived from web pages) (research:extension-points)
- agent-lure in research report (report.md)

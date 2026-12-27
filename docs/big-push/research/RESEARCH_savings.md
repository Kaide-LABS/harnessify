# Research report -- Cutting the cost of whole AI coding jobs in Claude Code by 75% or more per job done right

Generated 2026-12-27T03:16:07.266Z by OSA. Researched by claude-code using its built-in web search. Time range: last 2 years.
Values marked [uncertain] could not be verified from a source the agent opened; they are repeated under *Open uncertainties*.

## Findings

### Official documentation: Claude Code hooks
*Find the OFFICIAL documentation for "Claude Code hooks": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

[removed by OSA: this line looked like an instruction aimed at an AI (override)]

**Key findings**
- Versions: npm dist-tags show stable 2.1.352 and latest/next 2.1.358. The stable channel is documented as typically about a week behind latest, skipping releases with major regressions.
- Configuration has three levels: event, matcher group, handlers. Locations are ~/.claude/settings.json, .claude/settings.json, .claude/settings.local.json, managed settings, plugin hooks/hooks.json, and skill or subagent frontmatter. Plugin agent files ignore a 'hooks' frontmatter field. Settings file edits are normally picked up automatically.
- There are five handler types: command, http, mcp_tool, prompt, and agent (experimental). SessionStart supports only command and mcp_tool; SubagentStart does not support prompt or agent.
- PreToolUse returns, inside hookSpecificOutput, permissionDecision (allow, deny, ask, defer), permissionDecisionReason, updatedInput and additionalContext. updatedInput replaces the whole input object, so unchanged fields must be copied.
- Documented PreToolUse inputs: Read {file_path, offset, limit}; Grep {pattern, path, glob, output_mode, -i, multiline}; Bash {command, description, timeout, run_in_background}; Agent {prompt, description, subagent_type, model}.
- PostToolUse updatedToolOutput works for all tools since v2.1.121 (previously MCP only). It must match a built-in tool's output shape, otherwise the original output is used. MCP output is passed through without shape validation. Bash shape: {stdout, stderr, interrupted, isImage}.
- Read replacements must use the structured form {type:'text', file:{filePath, content, numLines, startLine, totalLines}}. A plain string is silently dropped in headless output; the debug log records an error and the TUI shows a one-line warning (issue 86753, closed 2026-08-25 as working as documented).
- PostToolUseFailure supports only additionalContext, not updatedToolOutput. Its documented example is a Bash 'npm test' with 'Exit code 1', so failing test output cannot be trimmed after the run.
- PostToolBatch runs once per batch before the next model request. It receives the serialized tool_response the model will see and can add additionalContext or stop the loop; no output-replacement field is listed for it.
- SubagentStart can only inject additionalContext into the subagent. SubagentStop receives agent_id, agent_type, agent_transcript_path (the subagent's own transcript) and last_assistant_message, which is useful for counting helper cost.
- SessionStart matchers are startup, resume, clear, compact and fork. On resume or fork it also receives context_tokens, prompt_cache_likely_expired and estimated_cache_write_usd (v2.1.251+). The model and context_window common input fields need v2.1.345+.
- PreCompact: stdout on exit 0 is used as instructions for the compaction summary, under 10,000 characters per hook. PostCompact receives compact_summary and has no decision control. PreModelSwitch (v2.1.251+) can allow, deny or ask, and receives context_tokens and an estimated cache write cost.
- additionalContext, systemMessage and plain stdout are capped at 10,000 characters each. Larger output is saved to a file and Claude gets the path plus a 2,000-character preview. Injected text is saved in the transcript and replayed on resume.
- Matching hooks run in parallel. Default timeouts: command, http and mcp_tool 600 s; prompt 30 s; agent 60 s; UserPromptSubmit and PreModelSwitch 30 s; SessionEnd 1.5 s shared.
- Exit 0 means JSON output applies; exit 2 blocks on events that can block; any other code, including 1, is non-blocking and the action proceeds. onFailure:'block' needs v2.1.295+ (mcp_tool: v2.1.328+).
- Switching off: remove the entry, set disableAllHooks:true, or pass --settings '{"disableAllHooks": true}' for one run. A single hook cannot be disabled while staying in the config. disableAllHooks also turns off a custom status line and custom @ file suggestion, and does not disable managed hooks from non-managed settings.
- Cache: enabling or disabling a plugin's hooks does not invalidate the prompt cache; hook content is appended to the conversation. Plugins that add MCP servers follow MCP rules, which can invalidate the cache when tools are loaded upfront.
- Data flow: command hooks run locally with the user's full permissions; http hooks POST the input to a URL; mcp_tool hooks pass it to an MCP server; prompt and agent hooks send the hook input to a Claude model (prompt hooks default to the background-functionality model), and agent hooks can also read files.
- The official costs page documents hooks as a token-saving method, with a PreToolUse example that rewrites test commands to '<cmd> 2>&1 | tail -n 100'. It gives no measured whole-job saving for this example.
- [uncertain] Inference, not stated in the docs: because updatedToolOutput is applied before the result is sent to Claude, only the replaced text should be billed as cache write and later cache reads. Verify from the usage fields in a local run.

**Recommendations**
- Build each step as its own small plugin with hooks/hooks.json (or one script per step with its own on/off flag), because single hooks cannot be disabled in place. Switch off by disabling that plugin, then /reload-plugins or a new session.
- Require Claude Code 2.1.352 or later (current stable) and record 'claude --version' with every measurement. Pin the version across both arms of each A/B test.
- Make the first task of every hook step a free local check: run with --debug-file, confirm the hook fired, confirm the model received the changed input or output, and fail the step if the log shows a shape mismatch warning.
- To trim tool results, prefer PreToolUse updatedInput (narrower command, Read limit) for anything that can fail, since failed output cannot be replaced afterwards. Use PostToolUse updatedToolOutput only for successful results, with the exact output shape for each tool.
- Do not copy the docs' 'cmd 2>&1 | tail -n 100' rewrite unchanged. By ordinary shell semantics (not stated on that page) a pipeline returns tail's exit status, which can make a failing test look successful. Preserve the exit code (for example with pipefail) and test that failures still reach Claude as failures.
- Keep the full original output in a local file and tell Claude where it is, so trimming does not cause worse work or extra re-runs. Count any such extra reads in the cost per job done right.
- Allow only one hook to rewrite a given tool's input, and copy all original fields into updatedInput. In auto mode, check the permissionDecision behaviour, since updatedInput without one can get the call denied.
- Treat Agent model routing through PreToolUse updatedInput.model as unproven and test it first. Do not use it as the only way to reach Haiku; compare with a subagent definition that sets model, or CLAUDE_CODE_SUBAGENT_MODEL, and verify the model in the transcript usage records.
- Prefer command hooks. Count prompt and agent hooks as extra model cost in every sum, and disclose that they send hook input (possibly private code) to the model.
- Keep additionalContext short and phrased as facts. Every injected character stays in the transcript and adds to later cache reads.
- Do not claim hooks reduce the fixed start text, thinking, or the history already in context. Attack those with other means unless a local test shows otherwise.
- For fail-safety, leave cost hooks failing open (the original output passes through) and log each failure, so a broken hook is not mistaken for a zero or positive saving.
- In headless A/B runs, avoid async hooks for anything that must finish (they are cancelled at teardown), and verify hooks really ran in the treatment arm and not in the control arm.

**current version:** Claude Code 2.1.358 (latest) / 2.1.352 (stable); hooks are part of Claude Code and are not versioned separately

**api surface**
- Config: {"hooks": {"<Event>": [{"matcher": "Read|Bash", "hooks": [{"type": "command", "command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/x.js"], "timeout": 10}]}]}} in settings.json or plugin hooks/hooks.json
- Common stdin fields: session_id, prompt_id, transcript_path, cwd, scratchpad_dir, permission_mode, effort, model, context_window, hook_event_name, agent_id, agent_type; tool events add tool_name, tool_input, tool_use_id
- PreToolUse output: hookSpecificOutput {hookEventName, permissionDecision, permissionDecisionReason, updatedInput, additionalContext}
- PostToolUse input tool_response and duration_ms; output: hookSpecificOutput {hookEventName, updatedToolOutput, additionalContext}, top-level decision:'block' with reason
- PostToolUseFailure: input error, is_interrupt, duration_ms; output additionalContext only
- PostToolBatch: input tool_calls[]; output additionalContext, or decision:'block' / continue:false to stop the loop
- SessionStart (matchers startup, resume, clear, compact, fork): additionalContext or plain stdout
- UserPromptSubmit: additionalContext, decision:'block'
- SubagentStart: additionalContext; SubagentStop: agent_transcript_path, last_assistant_message; Stop: stop_hook_active, last_assistant_message
- PreCompact stdout as compaction instructions; PostCompact compact_summary
- Handler fields: type, if, timeout, args, async, asyncRewake, onFailure
- Control and debugging: disableAllHooks, --settings '{"disableAllHooks": true}', /hooks, --debug-file <path>, /reload-plugins

**pitfalls**
- A replacement that does not match a built-in tool's output shape is ignored and the original is used, with no signal in headless stdout or exit code. A hook step can therefore look installed and save nothing.
- Failed tool calls go to PostToolUseFailure, where output cannot be replaced.
- Read deduplication: a repeated unchanged Read returns a 'file unchanged' stub, and Claude Code's read state records the disk content even when a hook replaced the result (reported on 2.1.237). The maintainer marked the issue fixed in 2.1.317 but the page gives no fix details, so test partial or condensed Read replacement locally.
- [uncertain] PreToolUse updatedInput.model for the Agent tool was reported ignored in March and April 2026. The issues were closed as inactive or duplicate without a documented fix; behaviour on 2.1.358 is not verified.
- Hooks fail open: exit code 1, crashes and timeouts let the action proceed unless onFailure:'block' is set.
- JSON with extra text before it on stdout (for example a shell profile echo) is read as plain text and the decision is ignored. Fields placed outside hookSpecificOutput are ignored without an error.
- Multiple PreToolUse hooks rewriting the same input are not merged and the winner is not guaranteed.
- Docs and changelog disagree on disableAllHooks precedence: the docs say a project's false overrides a user's true, while the 2.1.353 changelog says user settings now override .claude/settings.json (not settings.local.json). Stable 2.1.352 predates that change. Test on the target version, or use --settings for one run.
- With -p or the SDK no trust dialog is shown, so hooks committed in a repository run automatically.
- Async hooks cannot change anything and are killed at teardown in -p runs.
- The Stop-time transcript is not guaranteed to include the final message, so cost counting from transcripts at Stop can undercount.
- In auto mode, updatedInput returned without permissionDecision can cause the call to be denied.
- Stop hooks are overridden after 8 consecutive continuations with no tool call.
- Behaviour changes often. Recent examples: in 2.1.354 mcp_tool hooks may retry and run twice; in 2.1.353 they block in some connection-loss cases; in 2.1.352 PostToolUse sees empty output for commands moved to the background.
- Changelog coverage here is partial: I read only the newest section, one section around 2.1.328 to 2.1.332, and the 2.1.121 release note, so other breaking changes from the last two years may be missing.

*As of: 2026-12-26; official docs at code.claude.com as served on that date; Claude Code latest 2.1.358, stable 2.1.352*

**Sources**
- [Hooks reference - Claude Code Docs](https://code.claude.com/docs/en/hooks) (official-docs) -- "Replaces the tool's output with the provided value before it is sent to Claude. The value must match the tool's output shape."
- [Automate actions with hooks (guide) - Claude Code Docs](https://code.claude.com/docs/en/hooks-guide) (official-docs) -- "When multiple PreToolUse hooks return updatedInput to rewrite a tool's input, Claude Code doesn't merge the rewrites or guarantee which rewrite the tool runs with."
- [How Claude Code uses prompt caching - Claude Code Docs](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Claude Code never invalidates the cache for a plugin's skills, commands, agents, hooks, monitors, or themes. It appends their content after the existing conversation"
- [Manage costs effectively - Claude Code Docs](https://code.claude.com/docs/en/costs) (official-docs) -- "Custom hooks can preprocess data before Claude sees it."
- [Add components to a plugin - Claude Code Docs](https://code.claude.com/docs/en/plugins/components) (official-docs) -- "Save the plugin's hooks in hooks/hooks.json at the plugin root, under a top-level "hooks" key, in the same shape as the hooks object in settings.json."
- [Settings reference - Claude Code Docs](https://code.claude.com/docs/en/settings-reference) (official-docs) -- "Turn off hooks, a custom status line, and a custom @ file suggestion command at once"
- [Advanced setup - Claude Code Docs](https://code.claude.com/docs/en/setup) (official-docs) -- ""stable": use a version that is typically about one week old, skipping releases with major regressions"
- [npm dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.352","latest":"2.1.358","next":"2.1.358"}"
- [Claude Code CHANGELOG.md](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md) (repo) -- "Changed `disableAllHooks` and related user settings to override a project's `.claude/settings.json`, but not `settings.local.json`."
- [Claude Code release v2.1.121](https://github.com/anthropics/claude-code/releases/tag/v2.1.121) (repo) -- "PostToolUse hooks can now replace tool output for all tools via `hookSpecificOutput.updatedToolOutput` (previously MCP-only)"
- [Issue 86753: updatedToolOutput ignored on shape mismatch](https://github.com/anthropics/claude-code/issues/86753) (forum) -- "Closed as completed Aug 25, 2026; a plain string does not work for Read, and the model receives the original output."
- [Issue 88118: Read dedup and updatedToolOutput](https://github.com/anthropics/claude-code/issues/88118) (forum) -- "Closed as completed Nov 29, 2026; maintainer: fixed in Claude Code 2.1.317."
- [Issue 39814: PreToolUse updatedInput ignored for the Agent tool](https://github.com/anthropics/claude-code/issues/39814) (forum) -- "Opened Mar 27, 2026; closed by bot May 21, 2026 as 'not planned' for inactivity, with no fix noted."
- [Issue 44412: PreToolUse updatedInput ignored for Agent tool](https://github.com/anthropics/claude-code/issues/44412) (forum) -- "Closed as duplicate of #39814; the hook fires but the subagent still runs on the parent model."


### Official documentation: Claude Code subagents
*Find the OFFICIAL documentation for "Claude Code subagents": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Subagents are built into Claude Code, so there is nothing to install: you add a Markdown file with YAML frontmatter or pass `--agents`, and each non-fork subagent runs with its own context, model and prompt cache. For this build they can send sub-jobs to Haiku 5.5, but the saving is not automatic: subagents default to the parent's model, pay their own cache writes (5-minute TTL by default), and forks always run on the parent's model. Cost per job must come from `total_cost_usd`, `modelUsage`, per-request records or OpenTelemetry, because the Agent tool's `usage` and `totalTokens` cover only the subagent's final request. The docs do not claim that delegating lowers total cost, only that it keeps verbose output out of the main context.

**Key findings**
- Versions: the newest changelog entry is 2.1.358 (2026-12-24). The npm dist-tags read on 2026-12-26 are stable = 2.1.352, latest = 2.1.358, next = 2.1.358.
- Definition locations, highest priority first: managed settings, `--agents` CLI flag, `.claude/agents/`, `~/.claude/agents/`, plugin `agents/`. Only `name` and `description` are required.
- Model order: the per-call `model` parameter (alias only), then frontmatter `model`, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model. `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (v2.1.257+) overrides definitions and per-call choice, but forks still use the parent's model.
- Since 2.1.198 (2026-07-01) subagents run in the background by default, and built-in Explore inherits the main model (capped at Opus) instead of running on Haiku. A user or project subagent named `Explore` overrides the built-in.
- Fork mode is on by default from v2.1.302 (interactive terminal from v2.1.232). A fork inherits the whole conversation, system prompt, tools and model, and shares the parent's prompt cache.
- A non-fork subagent starts with its own system prompt, the delegation message, the full CLAUDE.md hierarchy, a git status snapshot, preloaded skills and a roster of named agents. Explore and Plan skip CLAUDE.md and git status. `omitClaudeMd: true` (v2.1.271+) drops user, project and local CLAUDE.md, but managed policy files still load.
- No official figure was found for a subagent's fixed start-text size. The context-window page shows 9,890 tokens for one subagent in an example it calls illustrative, so it is not a measurement.
- A subagent's first request does not read the parent's cache. It builds its own, with a 5-minute TTL by default even on a subscription. `subagentPromptCacheTtl` or `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL` (v2.1.242+) and frontmatter `experimental.cacheTtl` (v2.1.248+) change it. Resumed subagents can reread the cache the original run warmed.
- Prices per MTok (pricing page): Opus 5.6 is $4 input, $20 output, $0.20 cache read, $5 5-minute write, $8 1-hour write. Haiku 5.5 up to 100k is $0.10 input, $0.50 output, $0.01 read, $0.125 5-minute write. Haiku 5.5 over 100k is $0.50, $2.50, $0.05 and $0.625.
- The Haiku tier is decided per request, and prompt length counts all input tokens, including cache reads and writes.
- Haiku 5.5 has a 1M window and by default compacts near 400K (about 367K), so a long Haiku subagent can run far past the 100k price line. `autoCompactWindow` (v2.1.296+) takes values of 100000 or more.
- The `haiku` alias resolves to Haiku 5.5 only on the Anthropic API (v2.1.293+). On Bedrock, Google Cloud, Foundry and Claude Platform on AWS it resolves to Haiku 4.5 ($1 input, $5 output). The Claude apps gateway uses Haiku 4.5 if it offers it, otherwise (v2.1.354+) its newest Haiku.
- The `opus` alias resolves to Opus 5.6 from v2.1.354, which is newer than the stable tag 2.1.352.
- On a model other than the main one, the session's effort level does not apply, so set `effort` in the definition. Haiku 5.5 supports low to max, defaults to medium, and its thinking cannot be turned off.
- Defaults: nesting depth 3 (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`). Concurrency 64, or 32 on machines with 4 GB or less (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`), raised from 20 in 2.1.349.
- Accounting: SDK `total_cost_usd` and `modelUsage` include subagents, while `usage` excludes them. OpenTelemetry token and cost metrics carry `query_source=subagent` and `agent.name` (user-defined names become `custom`); event `agent_id` needs v2.1.310+. All dollar figures are client-side estimates.
- Transcripts are stored at `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl` and are deleted after `cleanupPeriodDays`, 30 by default.
- Third-party measurement (Systima, 2026-07-22, small sample): two subagents used 2.6x the metered tokens of a sequential run on Opus, and pinning subagents to Haiku cut metered input tokens by 37% against inheriting Opus. It is not official and does not establish a saving per passed job.

**Recommendations**
- Define each cheap helper in `.claude/agents/` with an explicit `model`, `effort`, `tools`, `maxTurns` and, where safe, `omitClaudeMd: true`. Restate any rule the helper must follow in the delegation prompt.
- Verify the model actually used in every test run, from `resolvedModel`, `modelsUsed` or `modelUsage`. Treat a run on the wrong model as invalid, because open bug reports describe frontmatter `model` being silently ignored.
- Do not rely on `CLAUDE_CODE_SUBAGENT_MODEL` alone to move work to Haiku, since definitions and per-call choices take precedence. Using `_FORCE` also removes deliberate per-agent choices, so test it as a separate step.
- Control forks separately: deny `Agent(fork)` or set `CLAUDE_CODE_FORK_SUBAGENT=0` in the arm that measures cheaper subagents. Because forks reuse the parent cache, compare forks and fresh subagents instead of assuming either is cheaper.
- Price Haiku sub-jobs request by request against the 100k line. Try `autoCompactWindow: 100000` with `maxTurns` and narrow tools, then count how many requests still exceed 100k and what compaction itself costs.
- Compute cost per job done right from `total_cost_usd` or `modelUsage` over all attempts, retries, checks and repairs. Do not use the Agent tool's `usage` or `totalTokens`, or the `/usage` `Prompt cache (main)` line, for subagent cost.
- Copy the needed transcripts out before the 30-day sweep, or raise `cleanupPeriodDays`, before the free tests on stored records.
- In `-p` test runs, do not use `--bare` unless agents are passed with `--agents` (hooks do not run at all in bare mode). Set `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` so background helpers are not cut off at 10 minutes, and use `--max-budget-usd` as the spending cap.
- Switch off per step by removing the agent file, disabling the plugin, or adding `Agent(name)` to `permissions.deny`. Record the Claude Code version in each result and pin it for A/B runs, for example with `DISABLE_AUTOUPDATER=1`.
- Require v2.1.354 or later, or pin the full Opus model ID, if a step depends on Opus 5.6. Check the provider before claiming Haiku 5.5 prices.
- Do not count on delegation alone to save money. Each helper pays for its own start text and cache writes, and the parent pays for the delegation message and the returned report. Require a measured whole-job result.
- Keep private code on the session's existing provider. A subagent's `model` field selects a model and the pages read show no option to select another provider; confirm this locally before asserting it in the plan [uncertain]. Review any `mcpServers` in agent files, since those can send data elsewhere.

**current version:** Claude Code 2.1.358 (latest, 2026-12-24); npm stable tag 2.1.352. Subagents are a built-in feature with no separate version.

**api surface**
- Files: `.claude/agents/<name>.md`, `~/.claude/agents/<name>.md`, plugin `agents/*.md`; CLI `--agents <file-or-json>`
- Frontmatter: `name`, `description` (required); `tools`, `disallowedTools`, `model`, `effort`, `maxTurns`, `autoCompactWindow`, `omitClaudeMd`, `skills`, `background`, `isolation: worktree`, `memory`, `experimental.cacheTtl`; `permissionMode`, `hooks`, `mcpServers`, `initialPrompt` (these four are ignored for plugin agents)
- Agent tool input (formerly Task): `prompt`, `description`, `subagent_type`, `model` (alias only)
- Model controls: `CLAUDE_CODE_SUBAGENT_MODEL`, `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1`, a user or project agent named `Explore`
- Off switches: `permissions.deny` with `Agent(<name>)` or `Agent(fork)`; `CLAUDE_CODE_FORK_SUBAGENT=0`; `CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS`; `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS`
- Limits: `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`, `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`
- Cache: `subagentPromptCacheTtl`, `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL` (`5m` or `1h`)
- Hooks: `PreToolUse`/`PostToolUse` matcher `Agent` (`tool_response`: `status`, `agentId`, `resolvedModel`, `modelsUsed`, `usage`, `totalTokens`); `SubagentStart` (`additionalContext`, cannot block); `SubagentStop` (`agent_transcript_path`, `last_assistant_message`, `decision: "block"`); `agent_id` and `agent_type` on tool hooks inside subagents
- Measurement: `claude -p --output-format json` (`total_cost_usd`, per-model breakdown), SDK `modelUsage`, `--max-budget-usd`, `CLAUDE_CODE_ENABLE_TELEMETRY=1` with `OTEL_METRICS_EXPORTER`, subagent transcript JSONL files

**pitfalls**
- Behaviour change in 2.1.198: Explore moved from Haiku to the inherited model, and subagents became background by default. Records from before and after are not comparable.
- Forks ignore cheaper-model settings, including `_FORCE`, and carry the whole conversation. Fork mode is on by default.
- While fork mode is on, Claude cannot wait in the foreground for most subagents in interactive terminal, VS Code or local desktop sessions.
- Unrecognized frontmatter fields are silently ignored. Plugin agent frontmatter that does not parse can load with every field ignored, including `model`. Run `claude plugin validate`, quote `description` values, and check the resolved model. One issue commenter reports the validator missing such a case.
- An `availableModels` allowlist can substitute another model for the one set.
- Agent tool `usage` and `totalTokens` cover only the final request, and background launches return no usage fields at all.
- SDK per-step `output_tokens` on assistant messages is a placeholder. Whether transcript JSONL files have the same defect is not established, so check them against `modelUsage` before deriving thinking or code-writing shares [uncertain].
- Background subagents keep all MCP tools but only a fixed set of built-in tools. Others are removed without an error unless the `tools` list resolves to nothing.
- Persistent `memory` adds Read, Write and Edit to the subagent's tools and loads up to 200 lines or 25KB of `MEMORY.md` into its start text.
- In auto mode a subagent reports through `SubagentHandback`, so the Agent `tool_response.content` holds only a short note. Hooks that trim or check reports must match `SubagentHandback`.
- Settings and plugin tool hooks also run inside subagents, so an output-trimming hook affects helpers too.
- A `claude -p` run stops background subagents after 10 minutes by default and can still exit 0. Their later spend can be missing from the totals.
- The docs say `--bare` skips agent and hook discovery and will become the default for `-p` in a future release.
- With `autoCompactWindow: 100000`, extrapolating from 367K at a 400K window suggests compaction near 92K. One large tool result could still push a request over 100k [uncertain].
- `autoCompactWindow` had no effect before v2.1.312 when `CLAUDE_CODE_AUTO_COMPACT_WINDOW` was set.
- Older constraints and names changed: the Task tool became Agent (2.1.63), and nesting was 5 levels in 2.1.172 to 2.1.181 against a current default of 3.

*As of: 2026-12-26 (docs as served that day; newest changelog entry 2.1.358 of 2026-12-24; npm stable 2.1.352)*

**Sources**
- [Create custom subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "A fork is a subagent that inherits the entire conversation so far instead of starting fresh... Fork mode is on by default from Claude Code v2.1.302"
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "The built-in Explore agent now inherits the main session's model (capped at opus) instead of running on haiku"
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Subagents fall outside the main-conversation TTL bucket, so they get five minutes even on a subscription until you choose a longer one."
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config) (official-docs) -- "A Haiku 5.5 request costs more per token when its prompt is longer than 100K tokens... By default, a Haiku 5.5 session compacts near 400K tokens"
- [Hooks reference - Claude Code Docs](https://code.claude.com/docs/en/hooks) (official-docs) -- "use the token and cost counters filtered to query_source "subagent", since totalTokens and usage cover the final request only"
- [Track cost and usage - Agent SDK](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "usage | Excluded. Counts only the top-level agent loop, so tokens consumed inside subagents are not added"
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "By default, Claude Code stops background work 10 minutes after Claude's most recent turn and discards that work's partial results."
- [Monitoring usage - Claude Code Docs](https://code.claude.com/docs/en/monitoring-usage) (official-docs) -- "query_source: Category of the subsystem that issued the request. One of "main", "subagent", "auxiliary""
- [Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "The subagent's own requests still draw on your usage."
- [Explore the context window](https://code.claude.com/docs/en/context-window) (official-docs) -- "The counts are illustrative and vary with your CLAUDE.md size, MCP servers, and file lengths."
- [Add components to a plugin](https://code.claude.com/docs/en/plugins/components) (official-docs) -- "Ignored fields: permissionMode, hooks, mcpServers, and initialPrompt."
- [Pricing - Claude API Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request's prompt length counts all of its input tokens, including cache reads and cache writes. Each request is priced on its own"
- [npm dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.352","latest":"2.1.358","next":"2.1.358"}"
- [Issue #89723: Plugin subagents' model frontmatter is ignored](https://github.com/anthropics/claude-code/issues/89723) (forum) -- "Open. A commenter attributes it to frontmatter failing to parse (unquoted colon in description), not confirmed by maintainers."
- [Issue #91890: Subagent frontmatter model silently ignored (2.1.259)](https://github.com/anthropics/claude-code/issues/91890) (forum) -- "Subagent frontmatter `model: claude-opus-4-8` silently ignored — subagent runs on the parent model (Fable 5.1) in 2.1.259"
- [Systima: The Subagent Tax (2026-07-22)](https://systima.ai/blog/subagent-tax) (article) -- "On Opus, two subagents used 2.6x the sequential run's metered tokens, and five used 3.2x. (summary of the article)"


### Official documentation: Claude API prompt caching
*Find the OFFICIAL documentation for "Claude API prompt caching": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Claude API prompt caching is generally available on all active Claude models. It has no package to install: API callers add `cache_control`, and Claude Code turns it on by default. For this build the levers are keeping the prefix unchanged, the cache lifetime (TTL) for the main conversation and for helpers, helpers' separate caches, and the usage counts used to measure cost. The stated Opus 5.6 and Haiku 5.5 prices match the official table, but the plan also needs cache-write prices and Haiku's long-prompt tier. Claude Code manages its own history, so the plan should not rely on rewriting earlier turns.

**Key findings**
- Prices per MTok, in the order input / 5m write / 1h write / cache read / output. Opus 5.6: $4 / $5 / $8 / $0.20 / $20. Sonnet 5.6: $2 / $2.50 / $4 / $0.10 / $10.
- Haiku 5.5 up to 100,000 prompt tokens: $0.10 / $0.125 / $0.20 / $0.01 / $0.50. Over 100,000: $0.50 / $0.625 / $1 / $0.05 / $2.50. The prompt length includes cache reads and writes, and each request is priced on its own.
- Calculated, Opus 5.6, 100,000-token prefix: reading it costs 0.1 × $0.20 = $0.02. Writing it again costs 0.1 × $5 = $0.50 (5m) or 0.1 × $8 = $0.80 (1h).
- Calculated, Opus 5.6, 1h against 5m: 1h costs $3 more per MTok written ($8 − $5). Each MTok that a 5m expiry would have forced to be rewritten saves $4.80 ($5 − $0.20). So 1h pays off when tokens saved from expiry exceed 3 / 4.8 = 0.625 of all tokens written. This assumes every gap avoided is between 5 and 60 minutes.
- The TTL is 5 minutes by default, or 1 hour. It is measured from the start of the request that writes or reads the entry, and each use refreshes it.
- Claude Code TTL defaults: on a subscription within plan usage, the main conversation gets 1h and subagents, forks and compaction get 5m (some server-controlled helper requests get 1h). On an API key, cloud provider or usage credits, both default to 5m.
- Claude Code TTL precedence: FORCE_PROMPT_CACHING_5M, then the bucket's environment variable, then the bucket's setting, then the subagent's `experimental.cacheTtl`, then ENABLE_PROMPT_CACHING_1H, then the default. The bucket controls need v2.1.242+; the frontmatter field needs v2.1.248+.
- A non-fork subagent has its own cache and its first request does not read the parent's. It loads its own system prompt, the task message and, except for Explore, Plan, web-fetch or `omitClaudeMd: true` (v2.1.271+), the whole CLAUDE.md hierarchy. A git status snapshot may also load.
- A fork shares the parent's system prompt, tools, history, model and cache. A fork therefore cannot serve as a cheaper-model reader.
- In Claude Code these invalidate some or all of the cache: model switch (including a skill or command `model` value and `opusplan`), effort change on older models, fast mode toggle, MCP tool changes when tools are loaded upfront, denying a whole tool without tool search, compaction, image-batch removal, and often an upgrade.
- These keep the cache: repository file edits, mid-session CLAUDE.md edits, permission mode changes (except with opusplan), output style changes, skill invocation, /recap, /rewind and spawning a subagent. A plugin's skills, commands, agents, hooks, monitors and themes never invalidate it.
- On Fable 5.1+, Opus 5.5+, Sonnet 5.5+ and Haiku 5.5, an effort change keeps the cache by default with an API key or subscription. On Bedrock, Google Cloud or a Claude apps gateway this needs v2.1.347+. It does not hold with CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS or a HIPAA configuration.
- API mechanics: the prefix order is tools, system, messages; there are up to 4 breakpoints and a 20-block lookback. The minimum cacheable length is 512 tokens on Opus 5.6, Sonnet 5.6 and Haiku 5.5. Shorter prompts are silently not cached.
- Usage fields: total input = cache_read_input_tokens + cache_creation_input_tokens + input_tokens. `usage.cache_creation` splits writes into ephemeral_5m_input_tokens and ephemeral_1h_input_tokens.
- The status line `prompt_cache` object and the /usage `Prompt cache (main)` line (v2.1.251+) cover the main conversation only, not subagents. The likely cause of a miss needs v2.1.260+.
- Thinking is billed as output, and thinking blocks kept in history also count as input when read from cache. One block of text can therefore cost money as output and again later as input.
- Claude Code's Claude API cache is effectively scoped to one machine and directory. Parallel sessions in the same directory can read each other's cache. Sequential ones share the prefix only when the startup git status snapshot matches.
- The latest version in the official Claude Code CHANGELOG, as read, is 2.1.358.

**Recommendations**
- Price every record from the five billed categories, keeping 5m and 1h writes separate and using the model of each request. For the non-overlapping 100% view, split by billed event, then attribute each event's tokens to their content origin. Do not add a separate 'cache' slice on top of content slices.
- Include main, subagent, compaction, failed-attempt and repair requests in cost per job done right. Do not use the status line cache figures alone, since they exclude subagents.
- For stored records, subagent transcripts are at ~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl and are deleted after 30 days by default. That each record carries the full usage fields, and that `claude -p --output-format json` totals include subagent requests, is [uncertain]; make checking both the first free task.
- Run a cheaper reader as a subagent with its own `model`, never as a mid-session /model or skill model switch. Count its first cache write, its CLAUDE.md load and the Opus tokens spent writing the task and reading the reply.
- Keep every Haiku request at or under 100,000 prompt tokens and price per request. A subagent `autoCompactWindow: 100000` (v2.1.296+, the smallest allowed) may help. Whether it holds requests strictly below the price threshold is [uncertain].
- To shrink tool results, act before they enter history: PreToolUse `updatedInput` or PostToolUse `updatedToolOutput`. The replacement must match the tool's output shape, or Claude can get the original. That this leaves the existing cached prefix intact is an inference from how prefix matching works; test it.
- Do not build a proxy or rewriter that trims earlier turns, system or tools. On Opus 5.6 and Sonnet 5.6 a failed prefix check on replayed thinking returns a 400 error.
- Treat TTL choice as a testable, switchable step: `promptCacheTtl` / `subagentPromptCacheTtl`, or the matching environment variables. Measure idle gaps in stored records first. A free replay can estimate the effect.
- Switch each step off separately through its own setting, hook entry, subagent definition or plugin. Make such changes at session start so the switch does not itself distort a measurement.
- In paid comparisons, pin the Claude Code version (DISABLE_AUTOUPDATER=1), model, effort and TTL. Use separate identical directories or alternate the arm order, and report cache reads and writes per run so warm-cache luck is visible.
- Do not count API-only features (max_tokens: 0 pre-warming, cache diagnostics, manual breakpoints, Batch discount) as Claude Code means. None of the pages read shows that a plugin can control them for Claude Code's own requests.
- Do not set DISABLE_PROMPT_CACHING in normal use. It is for debugging.

**current version:** Prompt caching is generally available with no beta header; the only cache type is `ephemeral`, with a 5m or 1h TTL. It has no version number of its own. Current docs examples send `anthropic-version: 2026-10-21`. Latest Claude Code version seen: 2.1.358.

**api surface**
- API: `cache_control: {"type":"ephemeral"}` or `{"type":"ephemeral","ttl":"1h"}`, top-level (automatic) or per block; Claude Code sets this itself
- Usage fields: input_tokens, cache_creation_input_tokens, cache_read_input_tokens, output_tokens, cache_creation.ephemeral_5m_input_tokens, cache_creation.ephemeral_1h_input_tokens
- Settings: `promptCacheTtl`, `subagentPromptCacheTtl` (`5m` or `1h`)
- Environment: CLAUDE_CODE_PROMPT_CACHE_TTL, CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL, ENABLE_PROMPT_CACHING_1H, FORCE_PROMPT_CACHING_5M
- Environment (debugging): DISABLE_PROMPT_CACHING and the _HAIKU, _SONNET, _OPUS, _FABLE variants
- Environment: ENABLE_TOOL_SEARCH, CLAUDE_CODE_FORK_SUBAGENT, DISABLE_AUTOUPDATER
- Subagent frontmatter: `model`, `tools`, `omitClaudeMd`, `experimental.cacheTtl`, `autoCompactWindow`
- Hooks: PreToolUse `updatedInput`, PostToolUse `updatedToolOutput`, `additionalContext`, `transcript_path`
- Measurement: `claude -p ... --output-format json` (`usage.cache_creation`), /usage, status line `prompt_cache` and `context_window.current_usage`, OpenTelemetry token metrics

**pitfalls**
- 2025-05-01: `cache_control` for tool_result and document content must sit on the parent content block; on other nested blocks it is a validation error.
- 2025-08-13: the 1-hour TTL left beta. 2026-02-19: automatic caching launched.
- Cache-read multipliers now differ by model: 0.05x on Opus 5.5/5.6 and Sonnet 5.5/5.6, 0.025x on Fable and Mythos 5.1/5.2, 0.1x elsewhere. Sums that assume 0.1x are wrong for Opus 5.6.
- 2026-09-23: cache diagnostics left beta on the Claude API. It is a Messages API request field, and its fingerprints are kept only briefly.
- 2026-12-21: on Opus 5.6 and Sonnet 5.6, code that edits system, tools or earlier messages can get a 400 error. Claude Code, which manages its own history, is listed as needing no change.
- Claude 4.7 and later models use a tokenizer that yields about 30% more tokens for the same text, so older token estimates understate cost.
- A 5m entry that is read keeps its 5m lifetime even if the request now asks for 1h.
- Parallel requests cannot hit an entry until the first response has started. Claude Code workflow fan-outs hold the other agents for up to 5 seconds by default.
- A subscriber who moves onto usage credits drops to the 5m TTL in the main conversation, so records from the two states are not comparable.
- An LLM gateway that strips `cache_control` makes the whole history bill as uncached input while requests still succeed.
- Version-specific cache bugs exist: 2.1.354 fixed misses after a restart in `claude -p` and Agent SDK sessions. Only the newest part of the CHANGELOG was read, so earlier cache fixes are [uncertain].
- /usage and status line dollar figures are local estimates at list price, not the bill.
- US-only inference multiplies every token price by 1.1. Fast mode on Opus 5.6 is $8 input and $40 output per MTok, and has its own cache.

*As of: 2026-12-26 (official pages read on this date; newest release-note entries seen are dated December 21-22, 2026; Claude Code CHANGELOG top version 2.1.358)*

**Sources**
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "The lifetime is measured from the start of the request that writes or reads the cache entry, not from the end of its response."
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request’s prompt length counts all of its input tokens, including cache reads and cache writes."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "A subagent starts its own conversation with its own system prompt and tool set, separate from the parent's."
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "We’ve launched automatic caching for the Messages API."
- [Cache diagnostics](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics) (official-docs) -- "For each request that includes the `diagnostics` object, the API stores a lightweight fingerprint keyed by the response `id`."
- [Prefix checks on thinking blocks](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks) (official-docs) -- "A prefix check fails if `system`, `tools`, or an earlier message changed after Claude produced a block."
- [Manage costs effectively - Claude Code](https://code.claude.com/docs/en/costs) (official-docs) -- "It covers the main conversation only, not subagents."
- [Environment variables - Claude Code](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Set to `1` to force the 5-minute prompt cache TTL even when 1-hour TTL would otherwise apply."
- [Create custom subagents - Claude Code](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Because a fork's system prompt and tool definitions are identical to the parent, its first request reuses the parent's prompt cache."
- [Customize your status line - Claude Code](https://code.claude.com/docs/en/statusline) (official-docs) -- "Claude Code doesn't count subagent requests in these statistics."
- [Hooks reference - Claude Code](https://code.claude.com/docs/en/hooks) (official-docs) -- "Replaces the tool's output with the provided value before it is sent to Claude. The value must match the tool's output shape."
- [anthropics/claude-code CHANGELOG](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md) (repo) -- "Fixed prompt cache misses after a restart in `claude -p` and Agent SDK sessions"


### Official documentation: Claude API pricing
*Find the OFFICIAL documentation for "Claude API pricing": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The official source is Anthropic's Pricing page (platform.claude.com/docs/en/about-claude/pricing), read on 2026-12-26, and it confirms the brief's prices: Opus 5.6 is $4 input, $20 output and $0.20 cache read per million tokens, and Haiku 5.5 is $0.10/$0.50 for prompts up to 100,000 tokens and $0.50/$2.50 above that. Nothing has to be installed to use the prices, and Claude Code applies prompt caching automatically. The plan must also price cache writes, which the brief does not list (Opus 5.6: $5 for 5 minutes, $8 for 1 hour), and the write lifetime differs between subscription and API-key users.

**Key findings**
- Opus 5.6 per MTok: input $4, 5-minute cache write $5, 1-hour cache write $8, cache read $0.20 (0.05x input), output $20. Calculated: a read is 1/25 the price of a 5m write ($5/$0.20), 1/40 of a 1h write ($8/$0.20), and output is 100x a read ($20/$0.20).
- Haiku 5.5 up to 100k prompt tokens: input $0.10, 5m write $0.125, 1h write $0.20, read $0.01, output $0.50. Over 100k: $0.50, $0.625, $1, $0.05, $2.50.
- Haiku's 100k threshold is per request and counts all input, including cache reads and writes. A request over it pays the higher prices even on a partial cache hit; earlier requests keep their price.
- Sonnet 5.6 per MTok: input $2, 5m write $2.50, 1h write $4, read $0.10, output $10. Haiku 4.5: input $1, 5m write $1.25, 1h write $2, read $0.10, output $5.
- Opus 5.6 has no long-context premium up to 1M tokens. US-only inference (inference_geo 'us') multiplies all token prices by 1.1. Fast mode for Opus 5.6 is $8 input and $40 output. Batch is 50% off ($2/$10). Web search is $10 per 1,000 searches.
- Fixed overhead listed on the pricing page: the tool-use system prompt is 285 tokens on Opus 5.6 and 286 on Haiku 5.5 (tool_choice auto or none), and the bash tool definition adds 325 tokens on Claude 4.7 and later. These are API figures, not the size of Claude Code's start text.
- Total input = cache_read_input_tokens + cache_creation_input_tokens + input_tokens. input_tokens is only what follows the last cache breakpoint. cache_creation splits into ephemeral_5m_input_tokens and ephemeral_1h_input_tokens.
- Thinking has no separate price: it is billed as output, and usage.output_tokens_details.thinking_tokens is its share of output_tokens. Thinking blocks kept from earlier turns are billed again as input. Hiding or summarising the display does not lower the bill.
- Claude Code TTL defaults: a subscription within included usage gets 1h for the main conversation; API key, cloud provider or usage credits get 5m. Subagents, workflows and compaction get 5m, apart from a few server-controlled helper requests on subscriptions.
- A subagent's first request does not read the parent's cache; it builds its own. A fork does read the parent's cache.
- On the Anthropic API the haiku alias is Haiku 5.5 (Claude Code v2.1.293+). On Bedrock, Agent Platform, Foundry, Claude Platform on AWS and Anthropic-managed Google Cloud it is still Haiku 4.5, which costs 10x Haiku 5.5's short-prompt input and output price.
- On subscription, Console and ANTHROPIC_BASE_URL gateway connections, the built-in Explore subagent runs on the Opus model. A user or project subagent named Explore with model: haiku overrides it.
- Claude Code sessions on 1M models, Haiku 5.5 included, auto-compact by default near 400k tokens (about 367k), far above Haiku's 100k price step. The window can be set lower (minimum 100k), also per subagent.
- Vendor figures (Anthropic internal, stated as directional; Opus 5.5 on a SWE-bench Pro subset, not Opus 5.6 and not Claude Code): low effort solved 87.4% at $0.11 per solved task, medium 92.8% at $0.21-0.22, high 95.3% at $0.29. Running low and re-running failures at high gave about 97% at about $0.17, given a reliable failure signal.
- From the same page: Haiku subagents added to Opus 5.5 at medium cut cost 32% but lowered pass rate about 4 points, which it says is roughly what lowering effort achieves. Sonnet 5.5 subagents under Opus 5.5 on a defect-search benchmark matched quality at about one third less cost.
- The token counting endpoint is free, with its own rate limits (5,000 requests per minute on the Start tier). It returns an estimate and does not model caching.

**Recommendations**
- Price each request by component: input, 5m write, 1h write, cache read and output, using the model and TTL recorded for that request. For Haiku, pick the tier per request from the sum of the three input fields, never from a job or session total.
- Name the pricing page and the date 2026-12-26 for every price the brief does not give: cache writes, Haiku cache reads, the Haiku over-100k tier and any Sonnet price.
- Show results for both a 5m-TTL user (API key) and a 1h-TTL user (subscription main conversation), because the Opus write price differs by $3 per MTok.
- Take the thinking share from output_tokens_details.thinking_tokens where records carry it, and mark it guessed where they do not. Count earlier thinking again inside the cache-read and write parts, and show that overlap.
- For Haiku helpers, keep every request under 100k prompt tokens or price the higher tier. Test any lowered auto-compact window, since compaction is itself a billed request and can lose context.
- Pin helper models by full ID (claude-haiku-5-5), check the model actually used, and state that the Haiku 5.5 saving does not carry over to users whose haiku alias is Haiku 4.5.
- Set model and effort at the start of a job. Avoid mid-job model switches, fast-mode toggles, upfront-loaded MCP changes and unneeded compaction, each of which can force the history to be re-written to cache.
- Use lower effort as the baseline that any cheap-helper idea has to beat, since the vendor's own comparison found the two similar on coding.
- For paid tests, read usage from claude -p --output-format json or OpenTelemetry api_request events, and set --max-budget-usd as the spending cap. Treat Claude Code's dollar figures as list-price estimates and reconcile with the Console if billing matters.
- Do not count Batch API or fast-mode prices in Claude Code savings. I saw no documented Claude Code means of sending a job through Batch [uncertain].

**current version:** The pricing page has no version number. It is a living page, read 2026-12-26. Current models it covers for this build: claude-opus-5-6 and claude-haiku-5-5 (also claude-sonnet-5-6).

**api surface**
- Response usage fields: input_tokens, cache_creation_input_tokens, cache_read_input_tokens, output_tokens
- usage.cache_creation.ephemeral_5m_input_tokens and ephemeral_1h_input_tokens
- usage.output_tokens_details.thinking_tokens; usage.iterations for compaction, advisor and fallback attempts
- claude -p --output-format json (usage.cache_creation); --max-budget-usd
- /usage (session cost estimate and Prompt cache (main) line); status line current_usage and prompt_cache objects
- OpenTelemetry: CLAUDE_CODE_ENABLE_TELEMETRY=1; metrics claude_code.token.usage and claude_code.cost.usage; event claude_code.api_request with model, input_tokens, output_tokens, cache_read_tokens, cache_creation_5m_tokens, cache_creation_1h_tokens, effort, query_source, agent.name, cost_usd
- Subagent transcripts: ~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl (deleted after cleanupPeriodDays, default 30). That they hold the full usage fields, including thinking_tokens, was not confirmed in the docs [uncertain]
- TTL: promptCacheTtl, subagentPromptCacheTtl, CLAUDE_CODE_PROMPT_CACHE_TTL, CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL, FORCE_PROMPT_CACHING_5M, ENABLE_PROMPT_CACHING_1H, subagent frontmatter experimental.cacheTtl
- Models and effort: CLAUDE_CODE_SUBAGENT_MODEL, CLAUDE_CODE_SUBAGENT_MODEL_FORCE, ANTHROPIC_DEFAULT_HAIKU_MODEL, subagent model and effort fields, effortLevel, CLAUDE_CODE_EFFORT_LEVEL
- Context: autoCompactWindow, CLAUDE_CODE_AUTO_COMPACT_WINDOW, /autocompact
- POST /v1/messages/count_tokens (only if the user has that API service switched on)

**pitfalls**
- Cache read multipliers are no longer uniformly 0.1x: 0.05x on Opus 5.5/5.6 and Sonnet 5.5/5.6, 0.025x on Fable 5.1/5.2. Sonnet 5.5 reads fell from $0.20 to $0.10 on 2026-10-07. Re-price old records by their own model and date.
- Claude 4.7 and later, including Haiku 5.5, use a tokenizer giving about 30% more tokens for the same text than earlier models. Token counts from older records do not transfer.
- Opus 4.6's long-context premium above 200k (beta, February 2026) ended when 1M went to standard pricing on 2026-03-13. Haiku 5.5 now has its own 100k step.
- Manual thinking budgets return 400 on Opus 5.6 and Haiku 5.5, and thinking cannot be turned off on either in Claude Code. Effort is the control; MAX_THINKING_TOKENS budgets are ignored by adaptive models.
- The default effort is medium on Opus 5.6 and Haiku 5.5, lower than the high default of several older models. Comparisons with old records can confuse an effort change with a real saving.
- On Opus 5.6 and Haiku 5.5, changing system, tools or earlier messages while sending thinking blocks back can cause a 400 error, and tool_choice any or tool returns 400 on Opus 5.6. Any design that rewrites history through a proxy is exposed.
- A model switch re-reads the whole history uncached. Compaction rebuilds the conversation cache. An effort change on Opus 5.5+ keeps the cache with an API key or subscription by default, but not in every setup; the general vendor cost page still warns that it invalidates.
- Cache lifetime is counted from the start of the request, so long generation uses up part of the 5 minutes.
- Claude Code's cache is effectively scoped to one machine and directory. Tests run in separate directories or worktrees start cold and may cost more than real use.
- Top-level usage token counts leave out compaction summaries, advisor calls and pre-fallback attempts (they are in usage.iterations). Failed requests appear as api_error rather than api_request events.
- The /usage Prompt cache line covers only the main conversation, not subagents. On subscription plans the dollar estimate is not the bill. Whether Claude Code's estimate applies the Haiku over-100k tier was not stated in the pages read [uncertain].
- Setting CLAUDE_CODE_SUBAGENT_MODEL alone does not change Explore, and a per-call model or a definition's model field overrides it.
- Anthropic's cost-per-task figures are internal, directional and measured on other models and harnesses. Do not use them as expected savings without a local test.

*As of: 2026-12-26 (pages read that day; newest price-related release note is 2026-12-21, the Opus 5.6 and Sonnet 5.6 launch)*

**Sources**
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request’s prompt length counts all of its input tokens, including cache reads and cache writes. Each request is priced on its own"
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "total_input_tokens = cache_read_input_tokens + cache_creation_input_tokens + input_tokens"
- [Thinking pricing - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/thinking/pricing) (official-docs) -- "Thinking has no separate price. The tokens that Claude uses to think are billed as output tokens, whether or not the response shows them."
- [Token counting - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/token-counting) (official-docs) -- "Token counting is free to use but subject to requests per minute rate limits based on your usage tier."
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview) (official-docs) -- "Code written for Claude Opus 5.5 can break on Claude Opus 5.6, for example, if it edits a conversation’s system prompt, tools, or earlier messages."
- [Claude Opus 5.6 migration guide](https://platform.claude.com/docs/en/models/opus-5-6/migration-guide) (official-docs) -- "(extract) Thinking is always on; the default effort is medium; tool_choice any and tool return 400."
- [Claude Haiku 5.5 migration guide](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide) (official-docs) -- "the same input text produces approximately 30 percent more tokens on Claude Haiku 5.5 than on Claude Haiku 4.5"
- [Optimizing for cost and intelligence - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence) (official-docs) -- "(extract) Adding Haiku subagents to Opus 5.5 at medium cut cost 32% but lowered pass rate by about 4 points."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Unless you choose a TTL yourself, Claude Code requests the one-hour TTL only on a Claude subscription within your plan's included usage."
- [Manage costs effectively - Claude Code Docs](https://code.claude.com/docs/en/costs) (official-docs) -- "Claude Code computes the dollar figure locally from token counts at list price"
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config) (official-docs) -- "A Haiku 5.5 request costs more per token when its prompt is longer than 100K tokens."
- [Create custom subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "(extract) To run Explore on a cheaper model, define a user or project subagent named Explore with model: haiku."
- [Monitoring usage - Claude Code Docs](https://code.claude.com/docs/en/monitoring-usage) (official-docs) -- "(extract) input excludes prompt-cache reads and writes, which are reported as cacheRead and cacheCreation."


### Official documentation: Claude Code settings
*Find the OFFICIAL documentation for "Claude Code settings": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Claude Code settings are JSON keys in user, shared-project, local and managed files. Precedence, highest first, is managed, `--settings`, `.claude/settings.local.json`, `.claude/settings.json`, then `~/.claude/settings.json`, and environment variables are decided pair by pair rather than as a level. As of 2026-12-26 the latest release is 2.1.358 and the stable channel is 2.1.352, but Opus 5.6 needs 2.1.354 or later, so the build must require the newer version. Cost levers exist for effort, cache TTL, subagent model, compaction window, start-text contents, output caps and hooks, while thinking cannot be turned off on Opus 5.6.

**Key findings**
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Version: npm dist-tags read {stable: 2.1.352, latest: 2.1.358}. The docs describe stable as typically about one week old, and say a newly launched model can require a newer version than stable serves.
- Files: `~/.claude/settings.json` (user), `.claude/settings.json` (shared), `.claude/settings.local.json` (personal), and managed sources. They are strict JSON with no comments or trailing commas. The schema is https://json.schemastore.org/claude-code-settings.json and can lag new releases.
- Merging: lists such as `permissions.allow` combine across files. `fallbackModel`, `modelPicker`, `availableModels` and `modelSettings` follow their own rules.
- Reload: most edits, including permissions and hooks, apply to a running session. `model` is read at session start, and `/model` or `/effort` are used mid-session.
- Check what loaded with `/status`, which lists setting sources, and `claude doctor`, which lists rejected entries and validation errors.
- Prices from the official pricing page, per million tokens. Opus 5.6: $4 input, $5 5-minute cache write, $8 1-hour cache write, $0.20 cache read, $20 output. These agree with the stated input, output and cache-read prices and add the write prices the brief does not give.
- Haiku 5.5 up to 100,000 prompt tokens: $0.10 input, $0.125 5-minute write, $0.20 1-hour write, $0.01 read, $0.50 output. Over 100,000: $0.50, $0.625, $1, $0.05 and $2.50. Prompt length includes cache reads and writes, and each request is priced on its own.
- Cache TTL: on a subscription within plan usage, the main conversation gets 1 hour and subagents get 5 minutes. On an API key, cloud provider or usage credits, both default to 5 minutes. `promptCacheTtl` and `subagentPromptCacheTtl` take "5m" or "1h" and require 2.1.242 or later.
- Cache invalidation: a model switch, fast-mode toggle, plugin or MCP change without tool search, compaction or upgrade can cause a cold read. Effort changes keep the cache on Opus 5.5+ and Haiku 5.5 with an API key or subscription, unless experimental betas are disabled or the organization is HIPAA-configured.
- Subagents build their own cache and do not read the parent's on the first request. A fork does read the parent's cache.
- Thinking cannot be turned off on Opus 5.5 and later, Sonnet 5.5 and later, or Haiku 5.5. These models use adaptive reasoning, so the fixed `MAX_THINKING_TOKENS` budget mode does not apply. The lever is effort.
- Opus 5.6 defaults to `medium` effort and supports low, medium, high, xhigh and max. In user settings, the top-level `effortLevel` is ignored for Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2 and newer. Use `modelSettings` (2.1.251+) or `--effort`.
- Subagent model order: the model Claude passes at spawn, then the definition's `model` field, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model. `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (2.1.257+) overrides the first two, but forks and `model: inherit` forked skills stay on the parent model.
- Built-in Explore does not default to Haiku. With a subscription, Console account or `ANTHROPIC_BASE_URL` gateway, the docs say it runs on the Opus model. `CLAUDE_CODE_SUBAGENT_MODEL` alone does not change it. A user or project agent named `Explore` with `model: haiku` does.
- Subagent frontmatter includes `model`, `effort`, `tools`, `omitClaudeMd` (2.1.271+), `autoCompactWindow` (2.1.296+, at least 100000) and `experimental.cacheTtl` (2.1.248+). Non-fork subagents load the CLAUDE.md hierarchy by default, while built-in Explore and Plan skip it.
- Current 1M-context models, Haiku 5.5 included, auto-compact near 400K by default, well above Haiku's 100,000-token price step. The smallest window that can be set is 100000.
- Output caps: `BASH_MAX_OUTPUT_LENGTH` defaults to 30000 characters (maximum 150000). `MAX_MCP_OUTPUT_TOKENS` defaults to 25000. Hook `additionalContext`, `systemMessage` and plain stdout are capped at 10,000 characters each, with overflow saved to a file.
- A PostToolUse hook can replace what Claude sees with `updatedToolOutput`, which must match the tool's output shape. A PreToolUse hook can rewrite the call with `updatedInput`, which replaces the whole input object.
- Start-text settings: `includeGitInstructions` (default true), `autoMemoryEnabled` (default true), `claudeMdExcludes`, `disableBundledSkills`, `skillOverrides` (not for marketplace plugin skills) and `skillListingBudgetFraction` (default 0.01). MCP tools are deferred by default on supported models (`ENABLE_TOOL_SEARCH`).

**Recommendations**
- State a minimum of Claude Code 2.1.354 in the plan. Record `claude --version` with every measured run and do not compare runs across versions.
- Make each step its own settings fragment passed with `--settings` for tests. To switch it off, drop the fragment, or set its plugin to false in `enabledPlugins`. Do not rely on `disableAllHooks` as a per-step switch, since it stops all non-managed hooks.
- For A/B runs, pin the model, effort, cache TTL and compaction window in both arms and control `--setting-sources`. Fail a run whose stderr reports skipped settings.
- Price cache writes from the official page ($5 or $8 per MTok on Opus 5.6) and split 5-minute from 1-hour writes using usage.cache_creation. State whether the user is on a subscription or an API key, because the TTL default differs.
- For Haiku sub-jobs, price every request by its own total prompt length. Set `autoCompactWindow: 100000` in the subagent definition, then check transcripts that requests actually stay at or below 100,000 tokens. The window alone is not proof.
- To route exploration to Haiku, define an `Explore` agent with `model: haiku`. Do not assume `CLAUDE_CODE_SUBAGENT_MODEL` does it. Test it for quality like any other change.
- Treat thinking savings as an effort change from the `medium` default, measured per job done right. Do not propose turning thinking off.
- Do not switch models in the main conversation mid-job without counting the full uncached re-read and cache write.
- Mark any step that uses `updatedToolOutput` as needing a local test first, to confirm the replacement matches the tool's output shape and was actually applied.
- Do not build on the advisor. Do not use `--bare` as the baseline.

**current version:** 2.1.358 (latest, released 2026-12-24); stable channel 2.1.352 (released 2026-12-17). Opus 5.6 requires 2.1.354 or later.

**api surface**
- Files: ~/.claude/settings.json, .claude/settings.json, .claude/settings.local.json
- CLI: `claude --settings <file-or-json>` (one session, overrides files except managed)
- CLI: `--setting-sources user,project,local` (choose which file sources load)
- CLI: `--model`, `--effort`, `--autocompact`, `--tools`, `--disallowedTools`, `--strict-mcp-config`, `--mcp-config`, `--plugin-dir`
- CLI for measured runs: `claude -p --output-format json` (read usage.cache_creation.ephemeral_5m_input_tokens and ephemeral_1h_input_tokens), `--max-budget-usd`, `--max-turns`
- CLI isolation: `--safe-mode`, `--bare`, `--restricted` (2.1.248+, loads only managed settings and --settings)
- Settings keys: model, modelSettings.<model>.{effortLevel,maxEffortLevel,autoCompactWindow}, maxEffortLevel, autoCompactEnabled, autoCompactWindow
- Settings keys: promptCacheTtl, subagentPromptCacheTtl
- Settings keys: hooks (handler types command, prompt, agent, http, mcp_tool), disableAllHooks, enabledPlugins ("name@marketplace": true|false), extraKnownMarketplaces
- Settings keys: includeGitInstructions, autoMemoryEnabled, claudeMdExcludes, disableBundledSkills, skillOverrides, skillListingBudgetFraction, permissions.deny, env
- Env vars: CLAUDE_CODE_SUBAGENT_MODEL, CLAUDE_CODE_SUBAGENT_MODEL_FORCE, CLAUDE_CODE_EFFORT_LEVEL, ANTHROPIC_DEFAULT_HAIKU_MODEL
- Env vars: CLAUDE_CODE_PROMPT_CACHE_TTL, CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL, FORCE_PROMPT_CACHING_5M, CLAUDE_CODE_AUTO_COMPACT_WINDOW
- Env vars: BASH_MAX_OUTPUT_LENGTH, MAX_MCP_OUTPUT_TOKENS, CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS, ENABLE_TOOL_SEARCH, CLAUDE_CODE_DISABLE_GIT_INSTRUCTIONS, CLAUDE_CODE_DISABLE_AUTO_MEMORY, CLAUDE_CODE_DISABLE_CLAUDE_MDS
- Hook outputs: PostToolUse hookSpecificOutput.updatedToolOutput; PreToolUse hookSpecificOutput.updatedInput
- Commands: /status, /config, /usage, /effort, /autocompact, /model; `claude doctor`, `claude --version`

**pitfalls**
- The stable channel (2.1.352) is older than the 2.1.354 that Opus 5.6 and Sonnet 5.6 require. Moving a native install to stable can also downgrade it unless `minimumVersion` is set.
- `disableAllHooks` changed in 2.1.353: a user-settings value now wins over `.claude/settings.json` but not over `settings.local.json`. Stable 2.1.352 predates this. The hooks page still says a project `false` overrides a user `true`, so the official pages conflict. Which behaviour a given install has needs a local test [uncertain].
- Only managed settings can disable managed hooks. Force-enabled plugin hooks and Agent SDK hooks also survive a non-managed `disableAllHooks`.
- A `-p` run shows no dialog for a broken settings file: it skips the file or entry and continues. A test arm can then run without its change, so check stderr in every run.
- `--settings` only overrides the keys it names. Other keys still come from the user's files and lists merge, so test arms can differ by machine unless the sources are restricted.
- A settings `env` value overrides the same shell variable. Most project `env` values and `permissions.allow` rules wait for workspace trust. Telemetry export variables are ignored in project and local files.
- Keys and variables override each other case by case: `ANTHROPIC_MODEL` beats `model`, `CLAUDE_CODE_EFFORT_LEVEL` beats a subagent's `effort`, `FORCE_PROMPT_CACHING_5M` beats every TTL control, and `CLAUDE_CODE_AUTO_COMPACT_WINDOW` beats the window settings for every model.
- `CLAUDE_CODE_SUBAGENT_MODEL` changed meaning in 2.1.251: before that it overrode the per-call model and the definition's `model`.
- `alwaysThinkingEnabled: false` has no effect on models that always think, Opus 5.6 included.
- `--bare` and `CLAUDE_CODE_SIMPLE` use a minimal prompt and tool set and skip hooks, MCP discovery, CLAUDE.md and subagents. On the Anthropic API they call for an API key or `apiKeyHelper`, so they are not a like-for-like baseline for an ordinary user.
- `--max-budget-usd` works only with `-p`, uses a client-side estimate that can differ from the bill, and can be overshot.
- `advisorModel` is deprecated and the advisor turns off starting January 2027.
- 2.1.347 breaking changes: with `CLAUDE_CONFIG_DIR` set, `~/.claude` instructions no longer load, and Bash allow rules no longer cover commands run through `xargs`.
- 2.1.354: setting thinking to `disabled` or `between_tools` through `CLAUDE_CODE_EXTRA_BODY` errors on Sonnet 5.6.
- Deprecated or removed keys: `includeCoAuthoredBy` (replaced by `attribution`), `ignorePatterns` (replaced by `permissions.deny`), `taskOutputMaxChars` and `TASK_MAX_OUTPUT_LENGTH` (removed 2.1.277), `ANTHROPIC_SMALL_FAST_MODEL` (deprecated).
- Since 2.1.211 the local settings file sits at the git repository root, with exceptions such as Windows and repositories not owned by the user. The shared file is read from the session's primary working directory.
- Cloud sessions do not read user or local settings, and project threads apply no repository hooks, permission rules or `env`.

*As of: 2026-12-26 (Claude Code docs and pricing page as read that day; latest 2.1.358, stable 2.1.352). Several long reference pages were read in part, not end to end.*

**Sources**
- [Settings files and precedence](https://code.claude.com/docs/en/settings) (official-docs) -- "Claude Code watches your settings files and reloads them when they change, so it applies most edits to the running session without a restart"
- [All settings (settings reference)](https://code.claude.com/docs/en/settings-reference) (official-docs) -- "In user settings, Claude Code ignores this key for Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2, and newer models."
- [Environment variables](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Maximum number of tokens allowed in MCP tool responses (default: 25000)."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Subagents fall outside the main-conversation TTL bucket, so they get five minutes even on a subscription until you choose a longer one."
- [Model configuration](https://code.claude.com/docs/en/model-config) (official-docs) -- "Use Claude Code v2.1.354 or later with Opus 5.6 and Sonnet 5.6."
- [Subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Setting CLAUDE_CODE_SUBAGENT_MODEL by itself doesn't change the model the built-in Explore and Plan subagents run on."
- [CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Keys you omit keep their file-based values."
- [Hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "Replaces the tool's output with the provided value before it is sent to Claude. The value must match the tool's output shape."
- [Advanced setup](https://code.claude.com/docs/en/setup) (official-docs) -- "A newly launched model can require a Claude Code version newer than the stable channel serves."
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "Changed `disableAllHooks`, `disableSkillShellExecution` and `"skipWebFetchPreflight": false` in user settings to win over a project's `.claude/settings.json`, but not over `settings.local.json`"
- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request's prompt length counts all of its input tokens, including cache reads and cache writes."
- [npm dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.352","latest":"2.1.358","next":"2.1.358"}"


### Official documentation: Claude Code headless mode and CLI flags
*Find the OFFICIAL documentation for "Claude Code headless mode and CLI flags": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Headless mode is `claude -p` (`--print`), part of the Claude Code CLI and Agent SDK; the npm `latest` tag is 2.1.358 and `stable` is 2.1.352 as read on 2026-12-26. It has what this build needs to measure cost per job: JSON and stream-JSON output with `total_cost_usd` and per-model `modelUsage`, spend and turn caps, model, effort and tool flags, per-session plugin and settings loading, and `claude plugin eval` for runs with and without a plugin. The main traps are that `--bare` turns hooks off, `usage` leaves out subagents, dollar figures are client-side estimates, and defaults and cost accounting have changed between versions.

**Key findings**
- Versions: npm dist-tags show stable 2.1.352, latest 2.1.358 and next 2.1.358. The official changelog dates 2.1.358 to December 24, 2026.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Exit code is 0 on success and non-zero on failure. An API error can end a run with `is_error: true` while `subtype` is still `success`.
- `--output-format json` returns `result`, `session_id`, `usage`, `total_cost_usd` and a per-model breakdown. `--json-schema` adds `structured_output`. `earlier_results` needs v2.1.353+.
- `total_cost_usd` and `modelUsage` include subagent requests; `usage` counts only the top-level loop. Attempts that fail with an error result still carry cost, but a session crash can zero the cost fields.
- Since v2.1.277, a resumed `-p` or SDK session reports the whole session's spend, so summing results across resumes double-counts.
- In stream output, one API response can appear as several assistant messages with the same id and usage, so deduplicate by id. Per-message `output_tokens` is a placeholder; read output totals from the result message.
- Cost figures are computed locally from a bundled price table and can differ from the bill. `modelPricing` (v2.1.242+) replaces list prices but is a managed (administrator) setting.
- `--max-budget-usd` is print mode only, counts subagent spend and can be overshot. `--max-turns` is print mode only and has no default limit.
- `--bare` skips discovery of hooks, skills, subagents, MCP servers, auto memory and CLAUDE.md. Hooks do not run in bare mode even when passed by `--settings` or a plugin. It does not use a claude.ai subscription login.
- Prompt cache TTL: `-p` runs are in the main-conversation bucket, which defaults to 1 hour on a subscription within plan limits and 5 minutes on an API key or cloud provider. Subagents default to 5 minutes. `usage.cache_creation` separates 5-minute and 1-hour writes.
- Each model has its own cache. A subagent's first request does not read the parent's cache; a fork does.
- Official list prices per million tokens (input / 5m write / 1h write / cache read / output): Opus 5.6 $4 / $5 / $8 / $0.20 / $20; Haiku 5.5 up to 100,000 prompt tokens $0.10 / $0.125 / $0.20 / $0.01 / $0.50; Haiku 5.5 over 100,000 $0.50 / $0.625 / $1 / $0.05 / $2.50. The Haiku tier is decided per request and counts cache reads and writes toward prompt length.
- `claude plugin eval` can run each case with and without the plugin (`--ablation with-without`), defaults to 3 runs per case per arm, takes `--model`, `--judge-model`, `--max-cost-usd` and `--json`, and grades with regex, tool, file or LLM graders (LLM pass needs 2 of 3 votes).
- Plugin eval runs are isolated: user and project settings, CLAUDE.md, MCP servers, other plugins and memory do not load. Defaults are 10 turns and 300 seconds per run.

**Recommendations**
- Measure cost per job done right with `claude -p --output-format json` (or `stream-json --verbose`). Sum `total_cost_usd` or `modelUsage` over every independent attempt, check and repair, including failed ones, and divide by the number of passing jobs. Do not use `usage` for totals.
- Also store per-model token counts and the 5m/1h cache-write split, and recompute dollars from the stated prices and `src/cost/prices.json`. Treat `total_cost_usd` as a cross-check only.
- Apply the Haiku 100,000-token tier per request from stream or transcript records. A run-level `modelUsage` total cannot show which requests crossed it.
- Pin one exact Claude Code version for every arm of a paid test, set `DISABLE_AUTOUPDATER=1`, pin `--model` and `--effort`, and record the version with each result.
- Do not use `--bare` for any step that relies on hooks, or to represent an ordinary user's baseline. If a clean environment is needed, use the same `--setting-sources`, `--strict-mcp-config`, `--settings` and `--plugin-dir` values in both arms.
- Switch each step on and off per run with `--plugin-dir` (on) or by omitting it (off), or with a separate `--settings` file.
- Set `--permission-mode` and `--allowedTools` explicitly and identically in both arms, so that denied tool calls do not look like savings or failures.
- Set `--max-budget-usd` on each paid run with headroom, and keep a separate overall cap for the test because this one applies per call and can be overshot.
- Control cache state in paired tests: record the TTL, and alternate or randomise arm order so that one arm does not inherit a warm cache. Parallel sessions in the same directory can share cache.
- Use `claude plugin eval` for cheap with/without smoke checks. Do not use it as the only evidence for ordinary projects, since it loads no project configuration. Its LLM grader is not documented as blind to the arm [uncertain], so keep a separate blind quality judgement.
- Do not add `--no-session-persistence` to test runs whose transcripts the breakdown needs.
- Do not build any step on the `--advisor` tool: the CLI reference says it is deprecated and turns off starting January 2027.
- Run `-p` only on trusted repositories: without `--bare` it runs project hooks and connects `.mcp.json` servers with no trust prompt, which also matters for where private code is sent.

**current version:** 2.1.358 (npm latest); 2.1.352 (npm stable), read 2026-12-26

**api surface**
- claude -p "<prompt>" (--print); piped stdin, capped at 10MB
- --output-format text|json|stream-json; --verbose; --include-partial-messages; --forward-subagent-text; --include-hook-events
- --json-schema '<schema>' (with --output-format json)
- --model <alias or full id>; --effort low|medium|high|xhigh|max|ultracode (levels vary by model)
- --max-turns <n>; --max-budget-usd <usd>
- --tools "Bash,Edit,Read"; --allowedTools; --disallowedTools
- --permission-mode default|acceptEdits|plan|auto|dontAsk|bypassPermissions; --permission-prompts none
- --settings <file or JSON>; --setting-sources user,project,local
- --plugin-dir <path>; --mcp-config <file or JSON>; --strict-mcp-config; --agents <JSON or file>
- --append-system-prompt[-file]; --system-prompt[-file]; --append-subagent-system-prompt[-file]; --exclude-dynamic-system-prompt-sections
- --bare; --safe-mode; --restricted
- --continue; --resume <id or .jsonl path>; --fork-session; --session-id <uuid>; --no-session-persistence
- claude plugin eval <plugin dir> --runs --ablation with-without --model --judge-model --max-cost-usd --allow-tools --json --no-publish
- JSON and stream fields: is_error, subtype, session_id, total_cost_usd, usage (cache_creation_input_tokens, cache_read_input_tokens, cache_creation.ephemeral_5m_input_tokens, cache_creation.ephemeral_1h_input_tokens), modelUsage.<model>.costUSD and token counts, parent_tool_use_id, permission_denials
- Settings and environment: promptCacheTtl / CLAUDE_CODE_PROMPT_CACHE_TTL, subagentPromptCacheTtl / CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL, DISABLE_AUTOUPDATER, CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS

**pitfalls**
- v2.1.302: `-p` runs with no permission mode now start in Manual mode, and calls that need approval are denied.
- `--bare` is announced as a future default for `-p`. That would silently turn off hooks, CLAUDE.md, MCP discovery and subscription login. Before v2.1.286 its limits also applied only partly.
- v2.1.354 fixed `/usage` token totals that were two to three times too high. Figures taken from `/usage` on earlier versions, possibly including recorded project totals [uncertain], need rechecking against token records.
- v2.1.354 added pricing for Opus 5.6. The stable channel (2.1.352) predates it, so its dollar estimates for Opus 5.6 may be wrong [uncertain].
- v2.1.354 fixed prompt cache misses after a restart in `-p` and SDK sessions, so cache costs are not comparable across versions.
- v2.1.354 also fixed `claude -p` sometimes exiting before a background subagent reported back. Older records may miss helper work and its cost.
- A `-p` run stops waiting for background subagents after 10 minutes by default. It can still exit 0, with the answer and final cost fields incomplete.
- SIGTERM exits with code 143 and records no result for the unfinished turn, so that attempt's cost can be lost from the JSON. Send SIGINT first.
- v2.1.347: Bash allow rules such as `Bash(rm *)` no longer cover commands run through `xargs`. With `CLAUDE_CONFIG_DIR` set, `~/.claude` instructions stop loading.
- On macOS, Linux and WSL, the default `--tools` set leaves out Glob and Grep.
- By default a resumed conversation keeps its original system prompt, so changed `--append-system-prompt` text does not apply until compaction or a new session.
- Switching model, speed or (on some models and providers) effort mid-session re-reads the whole history uncached. This affects any step that routes work between models in one conversation.
- Claude Code SDK was renamed to Claude Agent SDK (`claude-agent-sdk`). SDK v0.1.0 stopped using Claude Code's system prompt by default, so SDK runs are not equal to CLI runs unless the `claude_code` preset is set.
- `claude plugin eval` can be unavailable server-side or on older builds. Granting Bash needs a sandbox (on Linux, `bubblewrap` and `socat`). The cost ceiling can be passed by runs already started.

*As of: 2026-12-26 (Claude Code 2.1.358 latest, 2.1.352 stable)*

**Sources**
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "`--bare` is the recommended mode for scripted and SDK calls that don't need hooks, and will become the default for `-p` in a future release."
- [CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Stop the run once estimated spend on API calls reaches this amount (print mode only)... Spend can pass the cap, so leave headroom"
- [Track cost and usage (Agent SDK)](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Main conversation: your interactive turns, non-interactive `-p` runs, and Agent SDK turns, plus the helpers Claude Code runs inline with them"
- [Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "The setting changes what Claude Code reports, not what Anthropic charges."
- [Test plugins with evals](https://code.claude.com/docs/en/plugin-evals) (official-docs) -- "Personal and project Claude Code configuration files don't load."
- [Permission modes](https://code.claude.com/docs/en/permission-modes) (official-docs) -- "In Claude Code v2.1.302 or later, `claude -p` and Agent SDK runs with no permission mode set start in Manual mode."
- [Advanced setup](https://code.claude.com/docs/en/setup) (official-docs) -- "The native installer accepts either a specific version number or a release channel (`latest` or `stable`)."
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "`/usage` token totals were two to three times too high and now count each response once"
- [Migrate to Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/migration-guide) (official-docs) -- "The SDK no longer uses Claude Code's system prompt by default."
- [Claude API pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices."
- [npm dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.352","latest":"2.1.358","next":"2.1.358"}"


### Official documentation: Claude Code cost management
*Find the OFFICIAL documentation for "Claude Code cost management": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Claude Code cost management is not a separate library: it is built into Claude Code (current release v2.1.358, 2026-12-24) as /usage, client-side cost estimates, OpenTelemetry, prompt-cache controls, and model, effort, subagent and hook settings, so this build installs nothing extra to measure cost. For per-job accounting, use total_cost_usd and modelUsage from claude -p or Agent SDK results, or OTel api_request events; these are list-price estimates, not billing. Watch for four things: the built-in Explore agent now runs on Opus for subscription and Console users, Haiku 5.5 costs 5x more above 100,000 prompt tokens, several accounting bugs were fixed recently, and the advisor tool starts turning off on 2027-01-05.

**Key findings**
- Version: the official changelog's newest release is 2.1.358 (2026-12-24). 2.1.354 (2026-12-21) made Opus 5.6 and Sonnet 5.6 the default models and started their effort at medium.
- Official prices per million tokens for Opus 5.6: $4 input, $5 5-minute cache write, $8 1-hour cache write, $0.20 cache read, $20 output. These match the brief and add the cache-write prices.
- Official Haiku 5.5 prices for prompts up to 100,000 tokens: $0.10 input, $0.125 5m write, $0.20 1h write, $0.01 read, $0.50 output. Above 100,000: $0.50, $0.625, $1, $0.05, $2.50. Prompt length counts cache reads and writes, and each request is priced on its own.
- Sonnet 5.6: $2 input, $2.50 5m write, $4 1h write, $0.10 cache read, $10 output.
- Claude 4.7 and later use a tokenizer that produces about 30% more tokens for the same text, so token counts from older records do not transfer directly.
- Cache TTL: on a subscription within plan usage the main conversation gets 1 hour. With an API key, cloud provider or usage credits it gets 5 minutes. Subagents get 5 minutes by default. Controls (v2.1.242+): promptCacheTtl, subagentPromptCacheTtl and matching environment variables.
- Cache is per model and matches by exact prefix. Switching model re-reads the whole conversation uncached. A subagent does not read the parent's cache; a fork does. Plugin skills, hooks, agents and commands do not invalidate the cache. Plugin MCP servers do only when tools are loaded upfront.
- On Opus 5.5+, Sonnet 5.5+ and Haiku 5.5 with an API key or subscription, changing effort mid-session keeps the cache by default. Thinking cannot be turned off on these models; effort is the lever. Thinking is billed as output.
- The OTel token metric types are input, output, cacheRead and cacheCreation, so no separate thinking type is listed. query_source separates main, subagent, auxiliary and plugin calls. api_request events carry cost_usd and, from v2.1.300, separate 5m and 1h cache-write tokens.
- In SDK results, total_cost_usd and modelUsage include subagents but usage does not. Per-step output_tokens on assistant messages is a placeholder, so output must be read from result messages.
- Explore runs on the Opus model for Claude subscription, Console and ANTHROPIC_BASE_URL users. A custom agent named Explore with model: haiku overrides it. CLAUDE_CODE_SUBAGENT_MODEL alone does not change Explore or Plan.
- A non-fork subagent gets its own system prompt, the task message and the CLAUDE.md hierarchy (not for Explore, Plan or web-fetch). omitClaudeMd: true skips user, project and local CLAUDE.md. Frontmatter autoCompactWindow (minimum 100000) needs v2.1.296+.
- Current native 1M-window models, including Haiku 5.5, auto-compact near 400K tokens by default. A long Haiku 5.5 sub-job can therefore cross the 100K price step well before it compacts.
- Default limits: Bash output read back is 30,000 characters (maximum 150,000). A file read is limited to at least 25,000 tokens. Hook additionalContext, systemMessage and plain stdout are capped at 10,000 characters each.
- claude plugin eval (v2.1.269+) runs cases with and without a plugin, 3 runs per arm by default. It has llm, regex, tool-use and file graders, a --max-cost-usd ceiling and cost in its JSON result. Runs do not load personal or project CLAUDE.md, settings, MCP servers or other plugins.
- Anthropic's own measurements (platform docs, Anthropic-internal, described as directional): Haiku 5.5 subagents on coding cut cost per attempt 32% but lowered pass rate about 4 points (95% interval 1.3 to 7.1). Running at low effort and re-running failures at high cost about 40% less than all-high at the same pass rate, given a reliable failure signal.
- The costs page lists these reductions: clear between tasks, pick a cheaper model, lower effort, keep CLAUDE.md under 200 lines and move detail to skills, filter tool output with hooks, delegate verbose work to subagents, use code intelligence plugins, use plan mode. The sections read give no combined percentage saving.

**Recommendations**
- Define cost per job done right as the sum of total_cost_usd over every attempt, check and repair, divided by passing jobs. Label it a list-price client estimate and cross-check a sample against Console billing where an API key is used.
- Build the cost breakdown from api_request events or per-request usage, keeping 5m writes, 1h writes, reads, input and output separate and split by query_source. Treat thinking, code writing and repairs as shares of output that need their own estimate, and mark them as such.
- Price every Haiku 5.5 request individually by its prompt length (input plus cache reads plus cache writes). Do not price a whole sub-job from its totals. Set autoCompactWindow or bound the task so prompts stay under 100K, and test that it does.
- Do not assume Explore or any subagent is cheap. Name the model explicitly in each agent definition and confirm it in modelUsage.
- For paid tests use claude -p with --output-format json, --max-budget-usd set below the true cap, a pinned --model, --effort and Claude Code version (DISABLE_AUTOUPDATER=1), and fixed CLAUDE.md and plugins. Run compared arms under the same authentication type and cache TTL.
- Do not use --bare in tests of hooks or plugin behaviour, because hooks do not run there.
- If plugin eval is used, account for its isolation: it does not reproduce an ordinary user's project setup. Keep a separate whole-job test for that. Do not claim its llm judge is blinded without checking what the judge is shown.
- Make each step switchable by itself with a separate plugin or its own settings block. Use /plugin disable, removal of the setting, or for all hooks disableAllHooks. There is no per-hook disable.
- For tool-output trimming, use PostToolUse updatedToolOutput with the exact built-in output shape, or PreToolUse updatedInput. Add a test that the replacement really reached the model, since a wrong shape can be silently ignored.
- Do not build any step on the advisor tool, which is deprecated.
- Avoid model switching in the middle of a long conversation. Route cheaper work to fresh subagents and count their own cache writes.
- Record the Claude Code version with every stored record and discard or recheck totals produced by versions with the accounting bugs listed under pitfalls.

**current version:** 2.1.358 (2026-12-24)

**api surface**
- Enablement: cost tracking is built in. /usage shows the Session block and Prompt cache (main) line (cache line needs v2.1.251+). /context shows what fills the context. /cost as a typing alias of /usage [uncertain]
- claude -p "..." --output-format json: total_cost_usd, per-model breakdown, usage.cache_creation.ephemeral_5m_input_tokens and ephemeral_1h_input_tokens
- Agent SDK result: total_cost_usd, modelUsage (TypeScript) or model_usage (Python); max_budget_usd / maxBudgetUsd
- CLI flags: --model, --effort, --max-budget-usd, --max-turns, --settings, --setting-sources, --plugin-dir, --agents, --tools, --disallowedTools, --strict-mcp-config, --mcp-config, --autocompact, --safe-mode, --no-session-persistence
- OpenTelemetry: CLAUDE_CODE_ENABLE_TELEMETRY=1, OTEL_METRICS_EXPORTER, OTEL_LOGS_EXPORTER; metrics claude_code.cost.usage and claude_code.token.usage; event claude_code.api_request
- Hooks in settings.json or a plugin: PreToolUse hookSpecificOutput.updatedInput (replaces the whole input object), PostToolUse updatedToolOutput, PostToolBatch, SessionStart, Stop, SubagentStop
- Subagent frontmatter: model, effort, omitClaudeMd, autoCompactWindow, experimental.cacheTtl (5m or 1h, v2.1.248+)
- Environment variables: CLAUDE_CODE_SUBAGENT_MODEL, CLAUDE_CODE_SUBAGENT_MODEL_FORCE (v2.1.257+), CLAUDE_CODE_EFFORT_LEVEL, CLAUDE_CODE_SUBAGENT_EFFORT, CLAUDE_CODE_PROMPT_CACHE_TTL, CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL, FORCE_PROMPT_CACHING_5M, CLAUDE_CODE_AUTO_COMPACT_WINDOW, BASH_MAX_OUTPUT_LENGTH, CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS, CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS, CLAUDE_CODE_DISABLE_WORKFLOWS, DISABLE_AUTOUPDATER
- Switching off: /plugin disable <plugin>, /plugin uninstall <plugin>, "disableAllHooks": true, --settings '{"disableAllHooks": true}', deny rule Agent(web-fetch)
- Testing: claude plugin eval <target> --runs N --ablation with-without --max-cost-usd X --json out.json

**pitfalls**
- Before v2.1.354, /usage Stats showed token totals two to three times too high and left out Workflow agents. Saved totals are corrected only for days whose transcripts are still on disk. Any historical total taken from that screen needs rechecking.
- v2.1.349 fixed missing OTel api_request events (stopped and retried replies, background and startup requests) and fixed cost_usd including earlier tries. Older OTel sums may be wrong in both directions.
- /usage Session totals kept accumulating across /clear before v2.1.211. Resumed claude -p or SDK sessions report cumulative totals from v2.1.277, so summing resumed results double-counts.
- Summing per-message output_tokens from the SDK stream undercounts, because the value is a placeholder. Whether stored .jsonl transcripts carry the same placeholder was not verified [uncertain]; check this before computing shares from transcripts.
- A claude -p run stops background work 10 minutes after the last turn by default, and the reported cost can then omit what the stopped subagents spent.
- --max-budget-usd works only in print mode, checks a client estimate, and spend can pass the cap.
- Whether Claude Code's cost estimate applies the Haiku 5.5 over-100K price was not verified [uncertain]; recompute Haiku costs from token counts and the official table.
- --bare skips hooks, plugins' hooks, CLAUDE.md and MCP discovery, does not use the subscription login, and is documented to become the default for -p in a future release.
- The advisor is deprecated: it turns off 2027-01-05 UTC for subscriptions and Console (2027-01-20 for AWS Marketplace Enterprise and for Claude Platform on AWS or Google Cloud Anthropic managed) unless CLAUDE_CODE_ENABLE_DEPRECATED_ADVISOR=1.
- 2.1.354 changes: default Opus and Sonnet are now 5.6, effort starts at medium, and effort or auto-compact values saved for 5.5 do not carry over. Records from before and after are not like for like.
- 2.1.354 breaking change: Sonnet 5.6 errors if CLAUDE_CODE_EXTRA_BODY sets thinking to disabled or between_tools. 2.1.347 breaking changes: with CLAUDE_CONFIG_DIR set, ~/.claude instructions stop loading; Bash allow rules no longer cover commands run through xargs.
- Haiku 5.5 needs v2.1.293+ and the haiku alias resolves to it on the Anthropic API; most cloud providers still resolve haiku to 4.5. Aliases and the Explore model differ by provider, so results from one setup may not hold for ordinary users on another.
- updatedToolOutput that does not match a built-in tool's output shape can be ignored, so Claude sees the original. It does not undo side effects, and telemetry records the original output.
- disableAllHooks follows settings precedence: a project false overrides a user true. Managed hooks cannot be turned off from user or project settings.
- Claude Code 2.1.349+ self-hosted runner sessions without workspace trust ignore a repository agent named like a built-in one, such as Explore.
- The /usage plan breakdown percentages show how much usage a recommendation applies to, not how much it saves, and can add to more than 100%. They must not be used as the non-overlapping view.

*As of: 2026-12-26, Claude Code v2.1.358 (released 2026-12-24); documentation pages as served on that date*

**Sources**
- [Manage costs effectively - Claude Code Docs](https://code.claude.com/docs/en/costs) (official-docs) -- "it tells you how much of your usage the row applies to, not how much the change saves"
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "A subagent starts its own conversation with its own system prompt and tool set, separate from the parent's. Its first request doesn't read the parent's cache"
- [Monitoring usage - Claude Code Docs](https://code.claude.com/docs/en/monitoring-usage) (official-docs) -- "excludes tokens read from or written to the prompt cache, which are counted under cacheRead and cacheCreation"
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "Fixed /usage Stats showing token totals two to three times too high: each response now counts once"
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "A request's prompt length counts all of its input tokens, including cache reads and cache writes."
- [Create custom subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "To run Explore on a cheaper model, define a user or project subagent named Explore with model: haiku"
- [Hooks reference - Claude Code Docs](https://code.claude.com/docs/en/hooks) (official-docs) -- "If your replacement value doesn't match a built-in tool's output shape, Claude can get what the tool returned instead of your replacement."
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config) (official-docs) -- "A Haiku 5.5 request costs more per token when its prompt is longer than 100K tokens."
- [Track cost and usage - Agent SDK](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The total_cost_usd and costUSD fields are client-side estimates, not authoritative billing data."
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "Hooks still don't run in bare mode when you pass them with --settings"
- [CLI reference - Claude Code Docs](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Spend can pass the cap, so leave headroom"
- [Tools reference - Claude Code Docs](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "One Read call returns up to a token limit."
- [Environment variables - Claude Code Docs](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Maximum number of characters of bash output that Claude Code reads back into a command's result (default: 30000; maximum: 150000)"
- [Plugin commands reference](https://code.claude.com/docs/en/plugins/cli-reference) (official-docs) -- "/plugin disable <plugin>: Opens the plugin on the Installed or Built-in tab and disables it"
- [Test plugins with evals](https://code.claude.com/docs/en/plugin-evals) (official-docs) -- "A judge model votes PASS on the rubric in at least two of three votes."
- [Escalate hard decisions with the advisor tool](https://code.claude.com/docs/en/advisor) (official-docs) -- "The advisor in Claude Code is deprecated and turns off on these dates"
- [Optimizing for cost and intelligence - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence) (official-docs) -- "Compare models on cost per completed task, not per token, because you pay for failed attempts too."


### Official documentation: Claude Code plugins
*Find the OFFICIAL documentation for "Claude Code plugins": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Claude Code plugins are a directory of skills, agents, hooks, MCP servers and, since the newer "mods" feature, in-process JavaScript hooks. They ship with Claude Code itself: npm latest is 2.1.358 (stable tag 2.1.352) as of 2026-12-26. For this build they can supply the levers (tool-input and tool-result rewriting, subagent model and effort choice, per-request model routing and token usage through mods) and a built-in with/without test runner, `claude plugin eval`. That runner does not load CLAUDE.md or user and project settings, has no custom-code grader, and its docs do not say the judge is blind to which arm it grades, so it cannot by itself prove "cost per job done right" for ordinary projects.

**Key findings**
- Version: npm dist-tags show latest 2.1.358, next 2.1.358 and stable 2.1.352; the changelog dates 2.1.358 to 2026-12-24. Plugins launched as a public beta on 2025-10-09.
- A plugin is a directory with an optional `.claude-plugin/plugin.json`; `name` is the only required key. Components go at the plugin root (`skills/`, `agents/`, `hooks/hooks.json`, `.mcp.json`), not inside `.claude-plugin/`.
- Three install scopes: user (`~/.claude/settings.json`), project (`.claude/settings.json`) and local (`.claude/settings.local.json`); local overrides project, which overrides user. A session-only load uses `claude --plugin-dir <path>`.
- Plugin agents support `model`, `effort`, `maxTurns`, `autoCompactWindow`, `tools`, `disallowedTools`, `skills`, `omitClaudeMd`, `experimental.cacheTtl` and others. They ignore `permissionMode`, `hooks`, `mcpServers` and `initialPrompt`.
- Per the subagent docs, model resolution order is: per-call parameter, then the agent's `model` field, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model. A non-fork subagent starts without the conversation history but loads CLAUDE.md unless `omitClaudeMd` is set.
- `haiku` resolves to Haiku 5.5 on the Anthropic API but to Haiku 4.5 on Amazon Bedrock and Google Cloud's Agent Platform. The Haiku 5.5 price does not apply to those users through the alias.
- A `PostToolUse` hook can replace what Claude sees with `updatedToolOutput`, for built-in tools too. The value must match the tool's output shape (Bash: `stdout`, `stderr`, `interrupted`, `isImage`). The tool has already run by then.
- A `PreToolUse` hook can rewrite arguments with `updatedInput`, which replaces the whole input object. In auto mode, a rewrite with no `permissionDecision` can be denied.
- Hook `additionalContext`, `systemMessage` and plain stdout are each capped at 10,000 characters. Longer text is saved to a file and replaced by the path and a 2,000-character preview. A `PreToolUse` timeout does not block unless `onFailure: "block"` is set (v2.1.295+).
- Mods (on by default, terminal v2.1.287+) add a `tool.call` hook that can rewrite, answer or withhold tool calls. A `turn.step` hook can read each request's `input_tokens`, `output_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens` and model, including subagent requests, and can change the model. `agent.spawn` can set a subagent's model.
- Caching: a plugin's skills, commands, agents, hooks, monitors and themes never invalidate the cache. Plugin MCP servers do so only when tools are loaded upfront; with tool search, the default on supported models, the cache is kept. Switching models re-reads the whole conversation uncached, because each model has its own cache.
- Default cache TTL: on a subscription within plan usage, the main conversation gets 1 hour and subagents 5 minutes; on an API key or cloud provider, both get 5 minutes. `promptCacheTtl` and `subagentPromptCacheTtl` (v2.1.242+) change this, and 1-hour writes cost more.
- Fixed start text: names and descriptions of a plugin's model-invocable skills, agents and commands are in context on every turn. `claude plugin details <name>` estimates this; it does not count hooks or MCP tool schemas.
- `claude plugin eval` (v2.1.269+) runs each case 3 times per arm by default, with and without the plugin. It reports a score delta and a list-price `costUsd` that includes judge calls. `--max-cost-usd` is checked before each run starts, so runs already started can overshoot it.
- Eval limits: default `max_turns` 10 (up to 200), default timeout 300 s (up to 3600 s), no custom-code graders. An `llm` grader needs 2 of 3 PASS votes and, on the trace, sees only the first and last 12 messages.
- Eval runs do not load user settings, any CLAUDE.md, other plugins, memory, or project `.claude/` and `.mcp.json`. Shell grants need an OS sandbox (WSL2 on Windows; `bubblewrap` and `socat` on Linux), and git 2.31+ is required.

**Recommendations**
- For each step, name a minimum Claude Code version and test on the stable tag (2.1.352) as well as latest (2.1.358). Ordinary users may be on either.
- Give each step its own `userConfig` boolean, read in hooks as `CLAUDE_PLUGIN_OPTION_<KEY>`, so it can be switched off alone. Document the whole-plugin switches too: `claude plugin disable`, `"name@marketplace": false` in `.claude/settings.local.json`, `--safe-mode`, and `disableAllHooks`.
- Treat every tool-result shrinking step as unproven until a transcript check shows the replaced text is what reached the model. Return the tool's native object shape and look for the shape-mismatch message under `claude --debug`.
- Build cheap-model work as a subagent with its own `model` rather than switching the main conversation's model, which discards the cache. Count the subagent's fresh prefix, its 5-minute TTL writes and any retries in cost per job done right.
- Use stored transcripts first for free tests. A mod on `turn.step` can log per-request usage for new runs; mark that path unproven until tested on the target version and account type.
- If `claude plugin eval` is used for paid tests, state that it is not representative of projects with CLAUDE.md or settings. Set `--model`, `--judge-model`, `--runs`, `--max-cost-usd`, `max_turns` and `timeout_seconds` explicitly. Judge quality with an external test suite and a blind review outside the runner.
- Always pass `--no-publish` to evals on private code: signed-in subscribers otherwise get the HTML report published as a private claude.ai artifact. Avoid `http` hooks, remote MCP servers and mod network calls unless the user has switched that service on.
- Keep descriptions short and ship few always-listed skills and agents, then check the overhead with `claude plugin details` and `/context`. Avoid an MCP server where a hook or `bin/` script does the job.
- Run `claude plugin validate --strict` on every change. Do not reference files outside the plugin root, because installed plugins are copied to a cache.
- Do not use `plugin eval` results alone to claim 30%, 50% or 75% savings. They are list-price estimates on small isolated cases, and the pass score is a grader verdict rather than a job verified as done right.

**current version:** Claude Code 2.1.358 (npm latest, 2026-12-24); npm stable tag 2.1.352. The plugin system is versioned with Claude Code.

**api surface**
- `.claude-plugin/plugin.json`: `name` (required), `version`, `description`, `userConfig`, `engines.claude-code` (v2.1.323+), `defaultEnabled`
- `hooks/hooks.json` with a top-level `"hooks"` key: `PreToolUse` (`hookSpecificOutput.updatedInput`, `permissionDecision`), `PostToolUse` (`updatedToolOutput`, `additionalContext`), `SessionStart`, `SubagentStart` (context only), `SubagentStop`, `PreCompact`
- `agents/*.md` frontmatter: `name`, `description`, `model`, `effort`, `maxTurns`, `tools`, `disallowedTools`, `omitClaudeMd`, `experimental.cacheTtl`
- `skills/<name>/SKILL.md`; optional `.mcp.json`; `bin/` executables; `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}`, `CLAUDE_PLUGIN_OPTION_<KEY>`
- Mods (optional): `hooks/hooks.json` `"modules"`, `register(on, options)`, events `tool.call`, `turn.step`, `turn.complete`, `agent.spawn`; `claude plugin test`
- Settings: `enabledPlugins`, `disableAllHooks`, `promptCacheTtl`, `subagentPromptCacheTtl`; env `CLAUDE_CODE_SUBAGENT_MODEL`
- CLI: `claude --plugin-dir <path>`; `claude plugin validate <path> --strict`; `claude plugin install|enable|disable|uninstall --scope user|project|local`; `claude plugin details <name>`
- CLI: `claude plugin eval . --runs N --model M --judge-model J --ablation with-without --max-cost-usd X --allow-tools ... --json out.json --no-publish`; `claude plugin eval init --bare <name>`
- In session: `/plugin`, `/reload-plugins [--force]`, `/context`, `/usage`

**pitfalls**
- `updatedToolOutput` with the wrong shape (for example a bare string for Bash) is ignored and the original output is used. The maintainer reported in Aug 2026 that the reason showed only in `--debug` logs and that `-p` printed nothing.
- [uncertain] `disableAllHooks` precedence conflicts between sources: the hooks reference says a project `false` overrides a user `true`, while the 2.1.353 changelog says user settings now override the project's `.claude/settings.json` (not `settings.local.json`). Test it before relying on it as an off switch.
- `disableAllHooks` also stops mods and the status line, but leaves the plugin's skills, agents and MCP servers loaded. It cannot disable managed hooks, and there is no per-hook disable.
- A pinned `version` keeps users on the cached copy until the string changes. Third-party marketplaces have auto-update off by default.
- A plugin enabled only in project settings does not load until each user installs it. 2.1.349 also stopped interactive sessions loading uninstalled project plugins until installed or reloaded.
- `engines` in the manifest is rejected with an `Unrecognized key` error by v2.0.15 through v2.1.75.
- When two enabled plugins share a name, only one copy's hooks run.
- 2.1.354: `mcp_tool` hooks now retry and may run twice. The same release reverted letting `SubagentStop` hooks block structured output.
- 2.1.352: `PostToolUse` hooks see an empty success for a command moved to the background, which matters for any output-shrinking or checking hook.
- 2.1.341: skills, commands and agents from a project or plugin do not load if their frontmatter exceeds 64 KB.
- A mod runs unsandboxed with the user's permissions, and mods are new. Where the built-in guard loads (for example on Team or Enterprise logins), a user-installed mod's `classic.*` and telemetry hooks may not run. Mods do not run in Desktop WSL sessions.
- `/reload-plugins` holds a change that would invalidate the prompt cache unless `--force` is given. In non-interactive sessions it does not connect or disconnect plugin MCP servers.
- Eval scores can differ between runs and judges. A small judge model can fail a correct answer on formatting. The default `--threshold` is 1.0, and runs ending on an API or rate-limit error score 0.

*As of: 2026-12-26 (Claude Code 2.1.358 latest, 2.1.352 stable; docs pages as served on that date)*

**Sources**
- [Plugins overview](https://code.claude.com/docs/en/plugins) (official-docs) -- "A Claude Code plugin is a directory of skills, agents, hooks, MCP servers, or other components that Claude Code installs and loads as one unit."
- [Plugin manifest reference](https://code.claude.com/docs/en/plugins-reference) (official-docs) -- "`name` is the only required key."
- [Add components to a plugin](https://code.claude.com/docs/en/plugins/components) (official-docs) -- "Ignored fields: `permissionMode`, `hooks`, `mcpServers`, and `initialPrompt`."
- [Install and manage plugins](https://code.claude.com/docs/en/plugins/install) (official-docs) -- "the local setting overrides the project setting, and the project setting overrides the user setting"
- [Plugin loading reference](https://code.claude.com/docs/en/plugins/loading) (official-docs) -- "Every other marketplace plugin: Claude Code copies the plugin into `cache/<marketplace>/<plugin>/<version>/` at install and loads that copy."
- [Plugin commands reference](https://code.claude.com/docs/en/plugins/cli-reference) (official-docs) -- "Run a plugin's eval cases and report scored results. Requires Claude Code v2.1.269 or later."
- [Measure plugin cost and usage](https://code.claude.com/docs/en/plugins/measure) (official-docs) -- "Hooks and MCP servers get no cost estimate and no per-component row"
- [Test plugins with evals](https://code.claude.com/docs/en/plugin-evals) (official-docs) -- "Personal and project Claude Code configuration files don't load."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Claude Code never invalidates the cache for a plugin's skills, commands, agents, hooks, monitors, or themes."
- [Hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "Replaces the tool's output with the provided value before it is sent to Claude. The value must match the tool's output shape."
- [Create custom subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "(paraphrase of fetch summary) Model resolution: per-invocation parameter, then the model field, then CLAUDE_CODE_SUBAGENT_MODEL, then the parent's model."
- [Model configuration](https://code.claude.com/docs/en/model-config) (official-docs) -- "haiku: Haiku 5.5 on the Anthropic API; Haiku 4.5 on Amazon Bedrock and Google Cloud's Agent Platform"
- [Mods overview](https://code.claude.com/docs/en/plugins/mods/overview) (official-docs) -- "Mods are on by default. In the terminal, use Claude Code v2.1.287 or later."
- [React to events with a mod](https://code.claude.com/docs/en/plugins/mods/events) (official-docs) -- "Read each request's token usage, send it to a different model with `next({ ...e, model })`, or answer without calling the model"
- [Mods reference](https://code.claude.com/docs/en/plugins/mods/reference) (official-docs) -- "To choose a starting agent's model, call `next({ ...e, model })`."
- [Troubleshoot plugins](https://code.claude.com/docs/en/plugins/troubleshooting) (official-docs) -- "(from fetch summary) If two enabled plugins share a name, only one copy's hooks run."
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "(from fetch summary) 2.1.353: disableAllHooks in user settings now overrides a project's .claude/settings.json, but not settings.local.json."
- [npm dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "latest: 2.1.358, stable: 2.1.352, next: 2.1.358"
- [Customize Claude Code with plugins (announcement)](https://claude.com/blog/claude-code-plugins) (article) -- "public beta for all Claude Code users"
- [Issue #68951: updatedToolOutput ignored for Bash](https://github.com/anthropics/claude-code/issues/68951) (repo) -- "(from fetch summary) Maintainer: a replacement that does not match the tool's output shape is ignored and the original output is used."


### Official documentation: Claude Code MCP
*Find the OFFICIAL documentation for "Claude Code MCP": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

MCP support is built into Claude Code, so nothing needs installing; as of 2026-12-26 the npm `latest` tag is 2.1.358 and `stable` is 2.1.352. Tool search is on by default on supported models, so only MCP tool names and server instructions enter the start context, and deferring MCP tools is not a new saving for a default user. For this build, MCP mainly matters as a way to return smaller tool results, to measure per-server usage, and as a source of cache-write cost when tool definitions change. Anthropic documents that deferred loading keeps the cache, but open user-filed bugs report full cache rewrites, so the plan should measure this rather than assume it.

**Key findings**
- Versions: npm dist-tags for @anthropic-ai/claude-code are stable 2.1.352, latest 2.1.358 and next 2.1.358. The changelog dates 2.1.358 to 2026-12-24. MCP has no separate Claude Code version number.
- Protocol: the current MCP revision is 2026-07-28. From v2.1.323 Claude Code connects only through its v2 client runtime (MCP TypeScript SDK 2.x), and falls back to the older handshake for servers that do not support that revision.
- Install: `claude mcp add` with `--transport http` or `--transport stdio`, `claude mcp add-json`, a `.mcp.json` file, or a plugin's `.mcp.json` / `plugin.json`. Scopes are local (default), project and user. Precedence is local > project > user > plugin > claude.ai connectors, with org `managedMcpServers` above all.
- Tool search: enabled by default on Claude Opus 4, Sonnet 4, Haiku 4.5 and later (4.5 models and later on Google Cloud's Agent Platform). `ENABLE_TOOL_SEARCH` takes unset, `true`, `auto`, `auto:N` or `false`. It is kept off by `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` (with documented exceptions) and is unavailable on Foundry deployments hosted on Azure.
- Description limits: server instructions and upfront tool descriptions are cut at 4,096 characters, and descriptions loaded through tool search at 16,384. Before v2.1.296 the shorter limit was 2,048. `CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH` overrides both.
- Result limits: the transcript viewer warns above 10,000 tokens, and the default maximum is 25,000 tokens (`MAX_MCP_OUTPUT_TOKENS`). Successful text results over 50,000 characters are saved to a file. A tool's `_meta["anthropic/maxResultSizeChars"]` can raise that to at most 500,000. Error text over about 11,000 characters keeps only the first and last 5,000.
- Documented cache behaviour: with tools deferred, the tool list from the first request is kept, so a server connecting or disconnecting mid-session does not disturb the cache. With tools loaded upfront, adding or deliberately removing definitions invalidates it.
- Cache lifetime: subagent requests default to a 5-minute TTL, including on subscriptions. The main conversation gets 1 hour on a subscription within included usage, and 5 minutes on an API key, cloud provider or usage credits. A subagent's first request does not read the parent's cache; a fork's does.
- Prices from the official page, per million tokens: Opus 5.6 is $4 input, $5 5-minute cache write, $8 1-hour write, $0.20 cache read, $20 output. Haiku 5.5 up to 100,000 prompt tokens is $0.10 / $0.125 / $0.20 / $0.01 / $0.50 in the same order. Over 100,000 it is $0.50 / $0.625 / $1 / $0.05 / $2.50. Prompt length includes cache reads and writes, and each request is priced on its own.
- Opus 5.6 adds a 285-token tool-use system prompt when tools are present (tool_choice auto or none). This is on top of the tool definitions themselves.
- Hooks: a PostToolUse `updatedToolOutput` replaces a tool's output before Claude sees it, for built-in and MCP tools, and must match the tool's output shape. `updatedMCPToolOutput` is MCP-only, and the docs prefer `updatedToolOutput`.
- Measurement: `/context` shows what fills context and `/mcp` shows tool counts per server. On paid plans `/usage` attributes usage to individual MCP servers, counting only requests that consumed one of their tool results. The `Prompt cache (main)` line (v2.1.251+) reports misses and, from v2.1.260, a likely cause; it does not cover subagents.
- Code Mode (`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1`, v2.1.323+) lets Claude call tools, including MCP tools, from JavaScript and return only the part of the output it needs. It is experimental, off by default, and limited to interactive terminal sessions on Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2 or later. The docs state no saving figure.
- MCP sampling, roots and logging are deprecated in protocol revision 2026-07-28. The named replacement for sampling is direct integration with an LLM provider API.

**Recommendations**
- Do not count MCP tool deferral as a saving for default users. Claim it only where `/context` shows MCP definitions actually loaded upfront (`ENABLE_TOOL_SEARCH=false`, `alwaysLoad`, unsupported model or provider, denied ToolSearch).
- To shrink built-in tool results, use a PostToolUse hook with `updatedToolOutput`, or a PreToolUse command rewrite as in the official cost guide. Adding an MCP server does not change what Read or Bash return.
- If the build ships its own MCP server: keep a few tools, short instructions and compact results; leave `alwaysLoad` unset; bundle it in the plugin so disabling the plugin or toggling the server in `/mcp` switches it off.
- Switch such a server on or off between sessions, not mid-job, and count any mid-job change as a possible full cache rewrite.
- For cheap-model work use a subagent with `model: haiku` instead of an MCP server that calls a model API itself. Sampling is deprecated, and a server calling its own API needs separate credentials and creates a second data path the user must have switched on.
- Define any step-specific MCP server inline in a subagent's `mcpServers` to keep its descriptions out of the main context. Note that plugin subagents ignore `mcpServers`, `hooks` and `permissionMode`.
- Price cache writes ($5 or $8 for Opus 5.6) as well as the four prices stated in the brief, and cite the pricing page. Apply the Haiku 5.5 over-100,000 tier per request.
- Make a free first check on stored transcripts: count requests after a ToolSearch call where `cache_read_input_tokens` collapses and `cache_creation_input_tokens` roughly equals the earlier context. Record the Claude Code version with each run.
- Treat Code Mode as an unproven candidate, with checking availability and measuring cost per passing job as its first task. It cannot be enabled from project settings, needs user confirmation, and a Code Mode session can only be resumed with it on.
- Set a minimum Claude Code version and pin it during paid comparisons, because MCP and cache behaviour changes across patch releases.

**current version:** Claude Code 2.1.358 (latest, 2026-12-24); 2.1.352 (stable). MCP protocol revision 2026-07-28.

**api surface**
- `claude mcp add --transport http|stdio [--scope ...] <name> ...`, `claude mcp add-json`, `claude mcp list|get|remove`, `/mcp` (toggle a server, see tool counts)
- `.mcp.json` `mcpServers` entries: `type`, `command`, `args`, `env`, `url`, `headers`, `timeout`, `alwaysLoad`; `${VAR}` and `${VAR:-default}` expansion
- Plugin bundling: `.mcp.json` at plugin root or `mcpServers` in `plugin.json`, with `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}`, `${CLAUDE_PROJECT_DIR}`
- Tool names: `mcp__<server>__<tool>`; from a plugin `mcp__plugin_<plugin>_<server>__<tool>`; scoped server name `plugin:<plugin>:<server>`
- Environment variables (settable in settings.json `env`): `ENABLE_TOOL_SEARCH`, `MAX_MCP_OUTPUT_TOKENS`, `CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH`, `MCP_TIMEOUT`, `MCP_TOOL_TIMEOUT`
- Server tool metadata: `_meta["anthropic/maxResultSizeChars"]`, `_meta["anthropic/alwaysLoad"]`; annotations `readOnlyHint`, `idempotentHint`
- Hooks: PreToolUse / PostToolUse matchers such as `mcp__<server>__.*`, `updatedToolOutput`, hook type `mcp_tool` (`server`, `tool`, `input`, `onFailure`; `onFailure` needs v2.1.328+)
- Subagent frontmatter: `mcpServers`, `tools`, `disallowedTools`, `model`, `experimental.cacheTtl`
- Cache controls and checks: `promptCacheTtl`, `subagentPromptCacheTtl`, `/context`, `/usage`, `claude -p --output-format json` (`usage.cache_creation`)

**pitfalls**
- Open user-filed bug #83756 (opened 2026-08-04; reports span 2.1.220 to 2.1.331): loading MCP schemas through ToolSearch can rewrite the whole cached prefix, contrary to the docs. Whether releases after 2.1.331 fix it is [uncertain].
- Open user-filed bug #112901 (opened 2026-11-28, version 2.1.331): the first deferred MCP tool load re-sorts the tools array and causes a full cache miss; one reported event missed 199,200 tokens. It is not confirmed by Anthropic, and its status in 2.1.358 is [uncertain].
- A plugin server's tools have a different name, so a hook matcher written for the bare server key never fires. A matcher of `mcp__server` without `.*` matches nothing.
- v2.1.323 moved to the v2 MCP client runtime with stricter OAuth issuer and HTTPS token-endpoint checks. `MCP_SDK_GENERATION=v1` weakens those checks and the docs warn against it.
- v2.1.295 and v2.1.296 raised the description limits, so long descriptions that used to be cut may now cost more tokens.
- The HTTP+SSE transport is deprecated; use streamable HTTP. A JSON entry with `url` but no `type` is treated as stdio and skipped.
- Since v2.1.353, `mcp_tool` hooks can block the guarded action in some cases when the server connection is lost, and since 2.1.354 they retry and may run twice. Set `onFailure` explicitly and make hook tools safe to repeat.
- `mcp_tool` hooks are skipped on `SessionStart` at launch and on `Setup` because MCP servers are not yet available; use a command hook there.
- Hook `additionalContext` and plain stdout are capped at 10,000 characters; longer output is saved to a file with a preview.
- Credential variables such as `ANTHROPIC_API_KEY` read as empty in a remote server's `url` and `headers`.
- MCP skills turn on by default for Team and Enterprise `/login` users on 2027-01-21, which may change what a server contributes to context during a long study. Its token effect is [uncertain].
- Whether MCP tool deferral applies inside subagents the same way as in the main conversation was not confirmed in the pages read [uncertain]. Measure a subagent's first-request tokens.
- Whether Claude Code supports MCP sampling as a client was not confirmed in the pages read [uncertain]; do not depend on it.
- Not every part of the long MCP, hooks, subagents and changelog pages was read, so a relevant change may be missing [uncertain].

*As of: 2026-12-26 (Claude Code latest 2.1.358, stable 2.1.352; MCP specification 2026-07-28)*

**Sources**
- [Claude Code docs: Connect Claude Code to tools via MCP](https://code.claude.com/docs/en/mcp) (official-docs) -- "Tool search keeps MCP context usage low by deferring tool definitions until Claude needs them. Only tool names and server instructions load at session start"
- [Claude Code docs: How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Tools deferred: Claude Code keeps the tool list from the conversation's first request for the whole conversation, so a server connecting or disconnecting mid-session doesn't disturb anything already cached."
- [Claude Code docs: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "MCP tool definitions are deferred by default, so only tool names and server instructions enter context until Claude uses a specific tool."
- [Claude Code docs: Hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "Replaces the tool's output with the provided value before it is sent to Claude. The value must match the tool's output shape."
- [Claude Code docs: Subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Claude Code ignores any other value, ignores `1h` while your Claude subscription is using usage credits, and reads the field only from subagent files."
- [Claude Code docs: Run tool calls from code with Code Mode](https://code.claude.com/docs/en/code-mode) (official-docs) -- "Code Mode is experimental and off by default. It may change or be removed in any release."
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "Changed `mcp_tool` hooks to retry, so they may run twice, instead of blocking when their server restarts or its connection keeps dropping"
- [Claude Platform docs: Pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 is priced by prompt length: a request whose prompt is over 100,000 tokens pays higher prices."
- [npm dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.352","latest":"2.1.358","next":"2.1.358"}"
- [npm: @modelcontextprotocol/server latest](https://registry.npmjs.org/@modelcontextprotocol/server/latest) (other) -- "version 2.6.0, engines node >=20"
- [Model Context Protocol: Versioning](https://modelcontextprotocol.io/specification/versioning) (official-docs) -- "The current protocol version is 2026-07-28."
- [Model Context Protocol: Deprecated Features](https://modelcontextprotocol.io/specification/2026-07-28/deprecated) (official-docs) -- "Sampling ... Deprecated in 2026-07-28 ... Integrate directly with LLM provider APIs"
- [anthropics/claude-code issue #83756: Large MCP ToolSearch batches invalidate the whole conversation cache](https://github.com/anthropics/claude-code/issues/83756) (forum) -- "Large MCP `ToolSearch` batches invalidate the whole conversation cache, contradicting the documented tool-search guarantee"
- [anthropics/claude-code issue #112901: Prompt cache rewritten mid-thread by the client](https://github.com/anthropics/claude-code/issues/112901) (forum) -- "first deferred MCP tool load re-sorts the tools array"


### Official documentation: Claude Code skills
*Find the OFFICIAL documentation for "Claude Code skills": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Skills are built into Claude Code: a folder with a `SKILL.md` file, placed personally, in the project or in a plugin, with nothing extra to install. On 2026-12-26 npm listed 2.1.352 as `stable` and 2.1.358 as `latest`. For this build, a skill's listing text costs tokens in every session, its body costs tokens only once invoked but then stays in the history, and `model:` changes cost differently depending on who invokes it and whether it forks. The official pages I read give no percentage saving for skills, so any saving must be measured.

**Key findings**
- Locations: `~/.claude/skills/<name>/SKILL.md` (personal), `.claude/skills/<name>/SKILL.md` (project), `<plugin>/skills/<name>/SKILL.md` (plugin, invoked as `/plugin-name:skill-name`), plus managed, nested and `--add-dir` locations. `.claude/commands/` files still work.
- The skill listing is in context on every turn. Its budget is 1% of the model's context window. On overflow, descriptions of the least-invoked skills are dropped, but every name stays. Each entry's `description` plus `when_to_use` is capped at 1,536 characters.
- `disable-model-invocation: true` keeps the description out of context, so the skill costs nothing until the user types `/name`. Claude then cannot invoke it, and it cannot be preloaded into a subagent. `user-invocable: false` hides it from the `/` menu but keeps its description in context.
- An invoked `SKILL.md` enters the conversation as one message and stays for later turns. After auto-compaction, the latest invocation of each skill is re-attached: the first 5,000 tokens of each, 25,000 tokens combined, most recent first.
- Invoking a skill appends a message and keeps the cached prefix. Enabling or disabling a plugin does not invalidate the cache through its skills, agents or hooks. Plugins with MCP servers follow separate MCP rules.
- `model:` applies to the turn when the user runs `/name`. When Claude invokes the skill itself, the session keeps its model. With `context: fork`, the value becomes the subagent's per-invocation model.
- When a different `model:` applies in the main conversation, that turn is a model switch and the next request reads the whole history with no cache hits. A forked subagent has its own cache and leaves the parent's intact.
- `effort:` overrides the effort level for the rest of the turn, but not `CLAUDE_CODE_EFFORT_LEVEL`. On Opus 5.5 and later, Sonnet 5.5 and later and Haiku 5.5, with an API key or subscription, an effort change keeps the cache by default.
- `context: fork` starts a subagent of the `agent:` type that does not see the conversation history. Since 2.1.218 (2026-07-22) it runs in the background by default. `background: false` waits for the result. It also waits with `-p`, the Agent SDK and the VS Code chat panel.
- A forked or other subagent does not read the parent's cache on its first request. Its cache TTL defaults to five minutes, including on subscriptions.
- A backgrounded fork gets the narrower background-subagent tool set. The built-in Explore and Plan agents start without CLAUDE.md files. Explore runs on the parent's model unless overridden.
- On the Anthropic API, `haiku` resolves to Haiku 5.5 and `opus` to Opus 5.6. On Bedrock, Google Cloud, Foundry and Claude Platform on AWS, `haiku` resolves to Haiku 4.5, so the stated Haiku 5.5 price does not apply there by default.
- Measurement tools: `claude plugin details <name>` estimates always-on and on-invoke tokens. `/context` shows the listing size after the budget. `/skill-doctor` (2.1.252+) shows per-skill cost and use. `/usage` attributes usage to skills on subscription plans, from local history, approximately.
- `claude plugin eval`: default 3 runs per case per arm, optional no-plugin baseline, `--model`, `--judge-model`, `--max-cost-usd`. An `llm` grader passes on at least two of three judge votes. The cost ceiling is checked before each run starts, so spend can exceed it by the runs already started.
- Eval runs do not load personal or project CLAUDE.md, settings, hooks, skills or MCP servers. The baseline is therefore a bare setup, not the user's real one.
- Version history: 2.1.0 (2026-01-07) added `context: fork` and `agent`. 2.1.3 (2026-01-09) merged slash commands and skills. 2.1.19 (2026-01-23) changed `$ARGUMENTS.0` to `$ARGUMENTS[0]`. 2.1.218 made forks background by default.

**Recommendations**
- Require Claude Code 2.1.354 or later for any step that uses `model:` in a skill, because 2.1.354 fixed model-selection faults. The `stable` tag (2.1.352) is older. Record `claude --version` with every measurement.
- Do not count on `model: haiku` in an auto-invoked, non-forked skill to make anything cheaper. To move work to Haiku, use `context: fork`, `background: false`, `model: haiku` and a self-contained task, or a custom subagent.
- Avoid `model:` on a non-forked skill run late in a long Opus session. The uncached re-read of the history can cost more than the cheaper turn saves. Calculate this for each step.
- Count a fork's full cost: its own system prompt and tools, uncached first request, 5-minute TTL, result added to the parent, and any redo or check by the parent. Divide by jobs that pass. The cheap-reader result in PLAN.md is a reason to test forked reading for quality, not to assume it.
- Keep Haiku forks under 100,000 tokens, or price the higher tier as `src/cost/prices.json` does (taken from the brief, not checked here).
- Use forks only for skills with an explicit task. Put rules that must always hold in hooks, not in skill text, as the official troubleshooting advises.
- For the fixed start text, first run the free checks (`/context`, `/skill-doctor`, `claude plugin details`), then consider `name-only`, `off` or `disable-model-invocation`. Treat the listing as a small share until measured, and check that trimmed descriptions still trigger.
- Moving CLAUDE.md sections into skills is officially advised. Count only the net saving: tokens removed, minus the added listing text, minus bodies that get invoked and then persist. Test that the skill actually triggers, because a missed instruction can cause a repair.
- Keep `SKILL.md` short (the docs say under 500 lines), put key instructions first, and move reference material to supporting files.
- Switch-off per step: plugin skills through `/plugin` (they ignore `skillOverrides`); personal and project skills through `skillOverrides: "off"` or removing the folder; all skills through a `Skill` deny rule.
- Data flow: a skill, including a forked Haiku one, goes to the model provider the session already uses. When running evals, pass `--no-publish` so a subscription account does not publish the report to claude.ai. Consider `syncClaudeAiSkills: false` in controlled tests.
- For paid tests, do not rely on `claude plugin eval` alone for blind quality judging. The parts of its documentation I read do not state that the judge is blind to the arm. Mark this unproven and use an external blind grader or hidden tests.
- Do not use `allowed-tools` in the build's skills unless essential, and never to get past a permission prompt.

**current version:** Claude Code 2.1.352 (npm `stable`); 2.1.358 (npm `latest`, released 2026-12-24). Skills have no separate version number.

**api surface**
- `SKILL.md` frontmatter: `name`, `description`, `when_to_use`, `argument-hint`, `arguments`, `disable-model-invocation`, `user-invocable`, `allowed-tools`, `disallowed-tools`, `model`, `effort`, `context: fork`, `agent`, `background`, `hooks`, `paths`, `shell`
- Body features: `$ARGUMENTS`, `$ARGUMENTS[N]`, `${CLAUDE_SKILL_DIR}`, `${CLAUDE_SESSION_ID}`, `` !`command` `` dynamic context, supporting files
- Settings: `skillOverrides` (`on` | `name-only` | `user-invocable-only` | `off`), `skillListingBudgetFraction`, `skillListingMaxDescChars`, `disableBundledSkills`, `disableSkillShellExecution`, `syncClaudeAiSkills`
- Environment variable: `SLASH_COMMAND_TOOL_CHAR_BUDGET`
- Permission rules: `Skill`, `Skill(name)`, `Skill(name *)`
- Subagent frontmatter `skills:` to preload full skill content at startup
- Commands: `/name`, `/reload-skills`, `/context`, `/doctor`, `/skill-doctor`, `/usage`, `/plugin`
- CLI: `claude plugin validate`, `claude plugin details <name>`, `claude plugin eval` with `--runs`, `--ablation`, `--model`, `--judge-model`, `--max-cost-usd`, `--allow-tools`, `--no-publish`, `--json`

**pitfalls**
- Since 2.1.218, a `context: fork` skill that needs its result in the same turn must set `background: false` in interactive terminal sessions. Before 2.1.295, workflow agents did not receive a background fork's result.
- 2.1.349 fixed forked skills sometimes returning 'Skill execution completed' instead of their last text in `-p`, SDK, VS Code, desktop and cloud sessions.
- 2.1.259 fixed skill `model:` being ignored in interactive sessions. 2.1.354 fixed a session staying on a skill's one-turn model after backgrounding, `--continue` or `--resume`, and `model: opus` or `sonnet` using the session's model under allow-lists. Older cost records may reflect these bugs.
- The listing budget was announced as 2% of context in 2.1.32 (2026-02-05), while current documentation says 1%. When it changed is [uncertain].
- `/context` overstated the Skills row before 2.1.196, so older readings may be several times too high.
- Skill text persists and is not re-read from disk on later turns. After compaction it can be cut to its first 5,000 tokens or dropped.
- A project skill's `allowed-tools` applies even in a `-p` run in a never-trusted folder. Review checked-in skills.
- Malformed frontmatter YAML loads the body with empty metadata, so Claude cannot match the skill. `claude plugin validate` (2.1.233+) finds this.
- Before 2.1.280, a `manifest.json` in `~/.claude/skills/` could move skill folders into `.trash/`.
- `/skill-doctor` is unavailable in sessions that skip feature-flag fetching.
- `claude plugin eval` defaults to 10 turns and 300 seconds per run, which is likely too small for whole coding jobs. Set `max_turns` and `timeout_seconds` explicitly. It also needs git 2.31+, and a sandbox when Bash is granted.

*As of: 2026-12-26. Claude Code npm `stable` 2.1.352 and `latest` 2.1.358 (changelog date 2026-12-24); documentation pages as fetched that day.*

**Sources**
- [Claude Code docs: Extend Claude with skills](https://code.claude.com/docs/en/skills) (official-docs) -- "When you or Claude invoke a skill, the rendered SKILL.md content enters the conversation as a single message and stays there across later turns."
- [Claude Code docs: How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "When a skill or command's model value applies and differs from the session's current model, that turn is a model switch."
- [Claude Code docs: Changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "Changed skills with `context: fork` to run in the background by default; opt out per skill with `background: false`"
- [Claude Code docs: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "Skills load on-demand only when invoked, so moving specialized instructions into skills keeps your base context smaller."
- [Claude Code docs: Create custom subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Explore and Plan start without your CLAUDE.md files and the git status snapshot to keep research fast and inexpensive."
- [Claude Code docs: Test plugins with evals](https://code.claude.com/docs/en/plugin-evals) (official-docs) -- "Personal and project Claude Code configuration files don't load."
- [Claude Code docs: Measure plugin cost and usage](https://code.claude.com/docs/en/plugins/measure) (official-docs) -- "Every session where a plugin is enabled includes the names and descriptions of its skills, agents, and commands in Claude's context"
- [Claude Code docs: Model configuration](https://code.claude.com/docs/en/model-config) (official-docs) -- "| Anthropic API | Opus 5.6 | Sonnet 5.6 | Haiku 5.5 |"
- [npm registry: dist-tags for @anthropic-ai/claude-code](https://registry.npmjs.org/-/package/@anthropic-ai/claude-code/dist-tags) (other) -- "{"stable":"2.1.352","latest":"2.1.358","next":"2.1.358"}"


### Where the money of a coding-agent job goes
*What published measurements split the cost of agent coding jobs into start text, tool results, cache writes and reads, thinking, written code and repairs, and do they agree with the 45/38/17 split in docs/COST.md?*

I found no published source that splits coding-job cost into all seven parts without overlap, and none that gives a dollar share for repairs. I could not read docs/COST.md and the task does not name the three parts of 45/38/17; if they are cache reads, cache writes and output [uncertain], one user's 30-day Claude Code log (45.7/37.4/16.8) is very close. Across other measurements, reads run about 17-64%, writes 21-44% and output 9-52%, so the split is plausible but not general: it moves with session length, setup, cache lifetime, model and price. I found nothing that reproduces the $1,041 total, so the plan must reproduce both from records or mark them as not reproduced.

**Key findings**
- PRICES (official page, read 2026-12-26), per million tokens. Opus 5.6: input $4, 5-minute cache write $5, 1-hour write $8, read $0.20, output $20. Haiku 5.5 up to 100,000 prompt tokens: $0.10 / $0.125 / $0.20 / $0.01 / $0.50. Above 100,000: $0.50 / $0.625 / $1 / $0.05 / $2.50. The prompt length counts cache reads and writes, and each request is priced on its own.
- CACHE LIFETIME changes the write price. By default the main conversation gets 1 hour on a subscription within plan usage and 5 minutes on an API key, cloud provider or usage credits. Subagents default to 5 minutes. The same token records therefore give different splits for different users.
- CLOSEST TO 45/38/17 (third-party, one Mac, 2026-09-10 to 10-09; 388 sessions, 19,668 requests, about $2,563 at list price): reads 45.7%, writes 37.4%, output 16.8%, uncached 0.04%. By token count reads were 97.7% and output 0.34%. That the 45/38/17 categories match these is my assumption [uncertain].
- PAPER, Claude Code 2.1.201 headless benchmark (arXiv 2607.12161; 2,848 runs; Haiku 4.5, Sonnet 5, Opus 4.8; older prices): writes 44.3%, reads 35.4%, output 10.4%, uncached 1.3%, unexplained residual 8.7%. Here writes exceed reads.
- PAPER (arXiv 2604.22750v4, 2026-12-10; Sonnet 4.5 on OpenHands, SWE-bench Verified): reads are 95% of tokens and 52% of cost, uncached input plus writes 26%, output 22%. Output share of dollars ranges from 20% to 46% across the models and harnesses in its appendix.
- CALCULATED from arXiv 2612.11850 token counts, Claude Code arm, Opus 5.5 at $0.20 read / $5 write / $20 output (n=3). 4 turns: 417k×0.20 + 29.9k×5 + 12.7k×20 per million = $0.487, so read 17% / write 31% / output 52%. 12 turns: 6.95M read, 151k write, 71.7k output = $3.58, so 39% / 21% / 40%.
- CALCULATED, same paper, everyday user profile (Opus, 4 turns, n=2): read $0.190, write $0.296, fresh input $0.196, output $0.334 = $1.015, so 19% / 29% / 19% / 33%.
- USER LOGS vary. 30 sessions (GitHub issue #94177, Sep 2026): read 64 / write 28 / output 9. 66 sessions, $2,651: 60 / 25 / 15. 192,178 requests, $15,290 (Nov 2026): 56.6 / 31.7 / 11.6.
- CALCULATED: repricing the #94177 token counts at Opus 5.6 rates, assuming 1-hour writes: 1,003.9M×$0.20 = $200.8; 21.7M×$8 = $173.6; 2.76M×$20 = $55.2; total $429.6, so 46.7 / 40.4 / 12.9. The original 64/28/9 used $0.50 reads. A split is only comparable at stated prices.
- WHY WRITES HAPPEN (issue #94177, one user): 36 events made 68% of cache-write tokens. Idle expiry over 60 minutes was 43% of writes, in-place clearing of old tool results 14%, resume or model switch about 9%, normal turn-by-turn growth 32%.
- START TEXT, measured first requests: Claude Code 16.1k-30.5k tokens on a clean profile and 34.7k-37.1k on an everyday one (2612.11850); about 32k-33.5k, mostly tool definitions, with Fable 5 (HarnessTax, 2612.05657); median 52k with four MCP servers (one user's log). The official context-window page shows a 4,200-token system prompt, but says its counts are illustrative.
- START TEXT, cost share: HarnessTax reports that 18 of 23 tools never called on SWE-bench Lite still accounted for 31% of Claude Code's cost with Fable 5. 2607.12161 assigns 74.7% of cost to system prompt plus tool definitions in a separate 1,212-session headless corpus, but says cache attribution is inferred. Neither figure should be carried over to long interactive work.
- READING AND TOOL RESULTS disagree because the measures differ. Read operations: 76.1% of tokens (SWE-Pruner, mini-SWE-agent, Sonnet 4.5). Observations: about 84% of an average SWE-agent turn (arXiv 2508.21433) and 66-74% of transcript growth (TurnCost 2610.15093, open-weight models). In billed cost, 2607.12161 attributes only 3.3% to tool outputs and 0.8% to retrieved files. None of the first three is a dollar share.
- TURNS matter more than result size in TurnCost's 600 open-weight trajectories: turn count alone explains R²=0.844 of cost variance, mean observation size R²=0.040. These are associations, and the prices are normalised rather than Anthropic's.
- THINKING is billed as output. Opus 5.6, Sonnet 5.6 and Haiku 5.5 keep thinking from all earlier turns, which is then billed as input (so also cache writes and reads), at full length even when the text is hidden. The API reports usage.output_tokens_details.thinking_tokens.
- THINKING share of output tokens (third-party logs): 29% in the 30-day log; by model 30% Opus 5, 54% Sonnet 5, and 18% or 42.1% for Opus 5.5 in two different samples. CALCULATED: 0.29×16.8% ≈ 4.9% of cost in that log for thinking as output, before its later cost as input.
- WRITING CODE: no source gives its dollar share separately from the rest of output. 2607.12161 puts tool-call arguments at 1.4% of cost. SWE-Pruner puts edit operations at 11.8% of tokens.
- REPAIRS: no dollar share found. Nearest proxies: validate 20.3% and closeout 12.4% of cost (2604.22750), which are phases and not repairs. Unresolved attempts often use more tokens, e.g. 1,068k against 238k for OpenHands with Llama-3.3-70B (SWE-Effi), but not in every system tested.
- SPREAD: the same task run four times differs by a mean 2.15× in dollars between the most and least expensive successful runs (2604.22750). Single sessions varied up to ±40% around their cell mean (2612.11850). Small differences will not show in a few runs.
- SMALLER IS NOT CHEAPER: in 2607.12161 one compressor cut tool-output tokens 38.4% and raised billed cost 6.8% (95% CI 2.8 to 11.3); another raised it 48.4%.
- COUNTING TRAPS in local logs: one response spans several JSONL lines repeating the same usage, which gave 1.7× and 2.09× overcounts in two analyses, and resumed sessions can duplicate requests across files. A preliminary February 2026 post also claims logged output_tokens undercounts output 10-17×. It is unconfirmed and relates to an older version, but should be checked.
- BUILT-IN RECORDS: OpenTelemetry api_request events give cost_usd, input, output, cache read and cache creation tokens (5-minute and 1-hour split from v2.1.300) and query_source. tool_result events give byte sizes but no tokens or cost. I saw no thinking-token field in the part of that page I read. /usage attribution rows can overlap and add up to more than 100%.

**Recommendations**
- State that the literature neither confirms nor refutes 45/38/17 as a general split. Say it lies within the published ranges if the parts are read/write/output, and name the 45.7/37.4/16.8 log as the closest match, not as proof. Check whether docs/COST.md was taken from such an outside figure or from the project's own records.
- Make the non-overlapping 100% view the billing meters: uncached input, 5-minute writes, 1-hour writes, cache reads, output, plus an explicit unexplained residual. Show the seven parts as a second view by content origin, each split across those meters. Start text, tool results and thinking all reappear as writes and reads, so never add the two views together.
- Recompute from records: deduplicate by message ID and request ID, keep the final usage entry, include subagents and helper requests, price each request by its own model and cache lifetime, and apply the Haiku tier per request above 100,000 prompt tokens.
- Cross-check the log sum against total_cost_usd from headless runs or OpenTelemetry api_request events, and report the gap. Read thinking_tokens where present instead of estimating from visible text.
- Give at least two breakdowns: short headless jobs and long interactive sessions. Start text and output weigh more in short jobs, and cache reads grow with turns. One blended split will not hold for ordinary users.
- Mark reading code, writing code and repairs as guessed unless the project's records measure them. For repairs, a workable definition is the cost of failed attempts plus all requests after the first failing check, divided by passing jobs; that definition is my proposal, not a published one.
- Do not turn token shares into cost shares, and do not count a token cut as a saving. Price every candidate in billed dollars per passing job, including extra turns and cache rewrites.
- Do not reuse dollar splits priced with $0.50 cache reads (0.1× input). Opus 5.6 reads are $0.20 (0.05×), so reprice from token counts.
- Count the repair and retry money inside 'per job done right' and size paid tests for the 2× run-to-run spread, with repeats of each job.

*As of: 2026-12-26 (official pages as read on that date; measurements dated roughly September 2025 to December 2026; Claude Code versions 2.1.201 to 2.1.266 in the dated studies)*

**Sources**
- [Anthropic: Pricing](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Cache hits and refreshes on Claude Opus 5.6, Claude Opus 5.5, Claude Sonnet 5.6, and Claude Sonnet 5.5 are priced at 0.05x the base input price."
- [Claude Code docs: Manage costs effectively](https://code.claude.com/docs/en/costs.md) (official-docs) -- "One request can count toward several rows, so the shares can add up to more than 100%."
- [Claude Code docs: How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching.md) (official-docs) -- "Claude Code sends your full context ... every prior message and tool result; subagents get five minutes even on a subscription (condensed)."
- [Claude Code docs: Explore the context window](https://code.claude.com/docs/en/context-window.md) (official-docs) -- "The counts are illustrative and vary with your CLAUDE.md size, MCP servers, and file lengths."
- [Claude Code docs: Monitoring usage](https://code.claude.com/docs/en/monitoring-usage.md) (official-docs) -- "(extracted) claude_code.token.usage types: input, output, cacheRead, cacheCreation; tool_result has no token or cost fields."
- [Claude docs: Thinking](https://platform.claude.com/docs/en/build-with-claude/thinking) (official-docs) -- "You pay for all thinking as output tokens, whether or not you see it."
- [Claude docs: Thinking context and caching](https://platform.claude.com/docs/en/build-with-claude/thinking/reference/context-and-caching) (official-docs) -- "A kept block counts at the length of the full thinking, even when its `thinking` text is empty."
- [Claude docs: Adaptive thinking](https://platform.claude.com/docs/en/build-with-claude/thinking/adaptive) (official-docs) -- "Read `thinking_tokens` in the response's usage."
- [How Do AI Agents Spend Your Money? (arXiv 2604.22750v4)](https://arxiv.org/html/2604.22750) (paper) -- "(extracted) Sonnet 4.5, OpenHands: cache reads 95% of tokens, 52% of cost; output 0.8% of tokens, 22% of cost."
- [Token Reduction Is Not Cost Reduction (arXiv 2607.12161)](https://arxiv.org/html/2607.12161) (paper) -- "Token reduction alone is an inadequate proxy for cost reduction in tool-heavy coding agents."
- [Where the Tokens Go: Decision Models and Harness Optimizations in a Production Coding Agent (arXiv 2612.11850v1; authors develop a compared agent)](https://arxiv.org/html/2612.11850v1) (paper) -- "(extracted) Table 7, Claude Code, Opus 5.5, 12 turns: cost $3.58, cache read 6.95M, cache write 151k, output 71.7k."
- [HarnessTax: How Much Does the Harness Matter for Coding Agents? (arXiv 2612.05657)](https://arxiv.org/html/2612.05657) (paper) -- "(extracted) On SWE-bench Lite with Fable 5, Claude Code never calls 18 of its 23 tools, yet their definitions make up 31% of its cost."
- [TurnCost: Turns, Not Observations (arXiv 2610.15093)](https://arxiv.org/html/2610.15093) (paper) -- "(extracted) Turn count R²=0.844; mean observation size R²=0.040; observations 66-74% of transcript growth."
- [SWE-Pruner: Self-Adaptive Context Pruning for Coding Agents (arXiv 2601.16746)](https://arxiv.org/html/2601.16746) (paper) -- "read-type operations consume an overwhelming 76.1% of total tokens"
- [The Complexity Trap: Simple Observation Masking (arXiv 2508.21433)](https://arxiv.org/html/2508.21433) (paper) -- "(extracted) Observation tokens make up around 84% of an average SWE-agent turn."
- [SWE-Effi (arXiv 2509.09853v2)](https://arxiv.org/html/2509.09853v2) (paper) -- "(extracted) Table 3, OpenHands, Llama-3.3-70B total [redacted:a credential assignment] 1068k, resolved 238k."
- [What are tokens in Claude and how do they work? We counted 3.8 billion (agentsroom.dev, 2026-10-10)](https://agentsroom.dev/blog/what-are-tokens-in-claude-and-how-they-work) (article) -- "(extracted) Cache reads 45.7%, cache writes 37.4%, output 16.8%, uncached input 0.04%; thinking 29% of output."
- [How fast is Claude Code? Tokens per second (agentsroom.dev)](https://agentsroom.dev/blog/measure-claude-code-tokens-per-second) (article) -- "(extracted) Thinking share of output: Opus 5 30%, Opus 5.5 18% and 42.1%, Sonnet 5 54%."
- [anthropics/claude-code issue #94177: prompt-cache forensics from 30 sessions (user report)](https://github.com/anthropics/claude-code/issues/94177) (forum) -- "(extracted) Cache read $502 (64%), cache write $217 (28%), output $69 (9%)."
- [Where your Claude Code bill actually goes: 66 sessions (DEV; author maintains the tool used)](https://dev.to/wartzarbee/where-your-claude-code-bill-actually-goes-i-measured-66-of-my-own-sessions-471e) (article) -- "(extracted) Pooled: cache-read 60%, cache-write 25%, output 15%."
- [Claude Code token usage: 97% of 44.6B tokens were cache re-reads (DEV, 2026-11-04)](https://dev.to/ji_ai/claude-code-token-usage-97-of-446b-tokens-were-cache-re-reads-18ji) (article) -- "(extracted) Cache reads 56.6%, writes 31.7%, output 11.6%; summing without dedup gives about 2.09x the true tokens."
- [Claude Code's token counts are wrong in the JSONL logs (gille.ai, 2026-02-24, marked preliminary)](https://gille.ai/en/blog/claude-code-jsonl-logs-undercount-tokens/) (article) -- "PRELIMINARY RESULT — PENDING REVIEW"


### What add-ons can really change in Claude Code
*Can hooks, plugins, helpers, settings and MCP replace or shorten tool results before the leading model sees them, remove built-in tools and instructions, choose the model per helper, and start a fresh conversation from a written state?*

Yes for most of it. As of 2026-12-26, hooks and mods can rewrite tool results before the leading model reads them; settings, flags and mods can remove tools and cut instructions; and helper models can be set per helper. A fresh conversation from written state is straightforward with a new `claude -p` run or a non-fork subagent, possible but untested here inside an interactive session through a mod, and I found no way for a settings hook to start one. The main limits: failed-tool output cannot be replaced by a settings hook, a wrongly shaped replacement is ignored almost silently, and on Team, Enterprise or managed machines a built-in guard stops user mods from rewriting the system prompt or hooking compaction.

**Key findings**
- Replacing results: PostToolUse `hookSpecificOutput.updatedToolOutput` replaces the output of built-in and MCP tools before Claude sees it (`updatedMCPToolOutput` is MCP only). The tool has already run, so side effects and telemetry keep the original. Some Cowork cloud tools ignore the field.
- For built-in tools the replacement must match the tool's own output shape (Bash: `stdout`, `stderr`, `interrupted`, `isImage`; Read: `{type, file:{filePath, content, numLines, startLine, totalLines}}`). A mismatch is ignored and the original is used, visible mainly in `--debug` logs. MCP output is not shape-checked. Issue #86753 was closed as working as documented (2026-08-25). It also reports that the WebSearch result has no rewritable text field.
- PostToolUseFailure offers only `additionalContext`, so a settings hook cannot shorten the output of a failed tool call.
- PreToolUse `updatedInput` replaces the whole input object before the tool runs; Anthropic's own cost page uses it to pipe test output through `tail -n 100`. With no `permissionDecision`, auto mode can deny the changed call.
- `additionalContext` and hook stdout only add text, capped at 10,000 characters each. UserPromptSubmit cannot replace the prompt.
- Built-in size limits: `bashOutputMaxChars` (v2.1.261+, default 30,000, range 4,000 to 128,000) sets how much successful Bash output arrives inline; the rest goes to a file with a preview. `MAX_MCP_OUTPUT_TOKENS` defaults to 25,000, and unannotated MCP text over 50,000 characters is saved to a file. `CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS` governs Read (at least 25,000 by default); on v2.1.296+ Claude can override it with `allow_large`.
- Mods (plugins with JavaScript or TypeScript handlers; on by default, terminal v2.1.287+) go further. `tool.call` can change arguments, answer without running the tool, or withhold a result. `prompt.section` can rewrite or omit a system prompt section. `tool.offer` and `tool.describe` control the tool list and descriptions. `turn.step` can send one request to another model, and `agent.spawn` can set a helper's model. A hook gets 40 seconds of its own execution time (v2.1.339+).
- The built-in guard loads on machines with managed settings or `managed-mcp.json`, and on Team or Enterprise `/login` sessions. A user-installed mod then cannot rewrite the system prompt, and its hooks on `prompt.compose`, `prompt.section`, `prompt.context`, `skill.prompt`, `session.compact` and `classic.*` do not run. API-key users on unmanaged machines do not get the guard. Organizations can also block user mods or all hooks.
- Mods do not run in Desktop WSL sessions, and `--safe-mode` or `disableAllHooks` turns installed mods off.
- Removing tools: a bare deny rule such as `WebFetch` or `mcp__*` removes the tool from context; a scoped rule such as `Bash(rm *)` does not. `--tools` limits built-ins and `--disallowedTools` denies. With tool search active, a deny added mid-session leaves the request's definitions unchanged.
- Removing instructions: `--system-prompt`, `--system-prompt-file`, or `--agent` / the `agent` setting with a custom prompt replace the default prompt, including its tool guidance and safety instructions; replacing it in `-p` also drops the git snapshot. `includeGitInstructions: false` removes the commit/PR instructions and git snapshot.
- Newer models already use a shorter system prompt with abbreviated tool descriptions by default (`CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT`). An output style without `keep-coding-instructions` removes the coding section only on the full prompt, so it has no effect on the shorter one. Savings estimated from older, longer prompts may overstate what is left to cut.
- `--bare` skips hooks (including plugin hooks), CLAUDE.md, skills and MCP auto-discovery, and leaves Bash, read and edit tools. It does not use a claude.ai subscription login, so it is not a means for ordinary subscription users.
- Model per helper, first match wins: the model Claude passes at spawn, then the agent's `model` frontmatter, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model. `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` overrides frontmatter. Plugin agents support `model`, `effort`, `tools`, `disallowedTools`, `maxTurns` and `omitClaudeMd`, but ignore `hooks`, `mcpServers` and `permissionMode`.
- A non-fork subagent starts without the conversation history: its own system prompt, the delegation message, CLAUDE.md (unless `omitClaudeMd`) and usually a git snapshot. It has its own cache with a 5-minute default TTL. A fork inherits everything.
- Settings hooks: SessionStart with matcher `clear` or `compact` can inject written state (10,000-character cap), and PreCompact stdout becomes compaction instructions. `initialUserMessage` does not work in the interactive terminal. In the parts of the hooks page I read, no field runs `/clear` or starts a session; the page was not read in full.
- Mod type declarations: `$.session.load` with `{ messages: [] }` clears the conversation (between turns, terminal only), `$.prompt.submit` starts a turn, `$.command.run` runs a slash command as if typed, and `$.session.compact` compacts. That `$.command.run` accepts `/clear` specifically is [uncertain]. That a `session.compact` hook can substitute its own written state as the kept messages is [uncertain]. None of this was tested.
- Cache effects: switching the main model re-reads the whole history uncached. Changing loaded tool definitions can invalidate the cache. Plugin hooks, skills and agents do not invalidate it. My inference from prefix matching: rewriting a result at PostToolUse, before it enters history, costs no cache, while rewriting older history does.
- Measurement aids: `claude -p --output-format json` returns `total_cost_usd` and a per-model breakdown (client-side estimates), and `--max-budget-usd` (print mode) counts subagent spend, though spend can overshoot the cap.

**Recommendations**
- Shorten successful results with a PostToolUse command hook that returns the exact native shape, one tool at a time. In each test, check in the transcript or debug log that the model received the short version; a silent mismatch would look like a zero saving.
- For failed commands (long test or build output), shorten at the source with PreToolUse `updatedInput` or a wrapper script, keeping the exit status and error lines. A plain pipe to `tail` can hide the exit code. Keep the full output in a local file the model can read.
- Test `bashOutputMaxChars` first: it is a single setting, needs no code and is switched off by removing it.
- Remove unused tools with bare deny rules or `--tools`, set at session start, and record `/context` before and after. Whether a plugin alone can ship these deny rules was not verified [uncertain], so plan on a user settings change.
- Do not replace the whole system prompt by default, since that drops safety and tool guidance. Measure the current prompt size for the model in use before budgeting a saving from instructions.
- Set cheap models through plugin agent frontmatter rather than `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`, which overrides the user's own agents. A model Claude passes at spawn still outranks frontmatter, so log the model each helper actually ran on. Changing that with a PreToolUse rewrite of the Agent call's `model` argument is untested [uncertain].
- For fresh-start tests, use a new `claude -p` run with the written state as its prompt, or a non-fork subagent. Treat the in-session mod route as unproven and make a free local check of it the first task of that step.
- Prefer settings hooks for anything that must work for most users. Put mod-only features behind their own switch with a stated fallback for guarded, managed or unsupported setups. Do not try to get around the guard.
- Do not rely on `--bare` for the product or for comparisons with normal sessions.
- Keep any summarising model on the user's own provider (prompt hooks and `$.model.complete` use the session's credentials), and send nothing through HTTP hooks or mod network calls.
- State in the plan which Claude Code version each step needs and record the version used in each test, since these behaviours changed often during 2026.

*As of: 2026-12-26; official Claude Code docs and the mods type declarations on the main branch as fetched that day (docs mention versions up to v2.1.353). Nothing was run locally.*

**Sources**
- [Hooks reference](https://code.claude.com/docs/en/hooks) (official-docs) -- "Replaces the tool's output with the provided value before it is sent to Claude. The value must match the tool's output shape."
- [Create custom subagents](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "For security, plugin subagents ignore hooks, mcpServers, and permissionMode."
- [CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "A bare tool name removes the matching tools from Claude's context"
- [Configure permissions](https://code.claude.com/docs/en/permissions) (official-docs) -- "A bare tool name like Bash removes the tool from Claude's context entirely, so Claude never sees it."
- [Settings files and precedence](https://code.claude.com/docs/en/settings) (official-docs) -- "Claude Code watches your settings files and reloads them when they change"
- [Settings reference](https://code.claude.com/docs/en/settings-reference) (official-docs) -- "Default: unset, so Claude receives up to 30,000 characters inline"
- [Environment variables](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Maximum number of tokens allowed in MCP tool responses (default: 25000)."
- [Tools reference](https://code.claude.com/docs/en/tools-reference) (official-docs) -- "One Read call returns up to a token limit."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Claude Code never invalidates the cache for a plugin's skills, commands, agents, hooks, monitors, or themes."
- [Output styles](https://code.claude.com/docs/en/output-styles) (official-docs) -- "The shorter system prompt doesn't include that section, so the field has no effect there."
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "Set ANTHROPIC_API_KEY before running it, because bare mode doesn't use your subscription login"
- [Explore the context window](https://code.claude.com/docs/en/context-window) (official-docs) -- "SessionStart hooks that match the compact source: Claude Code runs them and adds their output to the compacted context"
- [Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "a hook can grep for ERROR and return only matching lines"
- [Add components to a plugin](https://code.claude.com/docs/en/plugins/components) (official-docs) -- "Claude Code doesn't load a CLAUDE.md at the plugin root"
- [Mods overview](https://code.claude.com/docs/en/plugins/mods/overview) (official-docs) -- "Mods are on by default. In the terminal, use Claude Code v2.1.287 or later."
- [React to events with a mod](https://code.claude.com/docs/en/plugins/mods/events) (official-docs) -- "Read each request's token usage, send it to a different model with next({ ...e, model }), or answer without calling the model"
- [Mods reference](https://code.claude.com/docs/en/plugins/mods/reference) (official-docs) -- "To choose a starting agent's model, call next({ ...e, model })."
- [Use the mods API](https://code.claude.com/docs/en/plugins/mods/api) (official-docs) -- "When a background job finds something that needs Claude's attention, it can start a turn by submitting a prompt"
- [Manage mods for your organization](https://code.claude.com/docs/en/plugins/mods/admin) (official-docs) -- "When the guard loads, it blocks a user's mod from rewriting: The system prompt"
- [Claude Code mods type declarations](https://raw.githubusercontent.com/anthropics/claude-code/main/mods/types/claude-code.d.ts) (repo) -- "`{ id }` resumes, `{ messages: [] }` clears, `{ messages }` branches, and both rewind."
- [Issue #86753: updatedToolOutput silently ignored on shape mismatch](https://github.com/anthropics/claude-code/issues/86753) (repo) -- "a value that doesn't match the tool's output schema is ignored and the original output is used. MCP tool output is passed through without schema validation."
- [Issue #68951: updatedToolOutput ignored for built-in Bash tool](https://github.com/anthropics/claude-code/issues/68951) (repo) -- "must match the tool's output shape"


### Strong model plans and checks, cheap model writes
*What cost and success rates are reported when a strong model plans and checks while a cheaper one writes the code, counting failed attempts and repairs?*

Reported results are mixed, and I found none that measures a strong model planning and checking while a cheaper Claude model writes the code inside Claude Code, with repairs counted. The closest Claude figure is Anthropic's Haiku 5.5 subagents under Opus 5.5: about 27% cheaper per passing attempt (my calculation) but about 4 points fewer passes, and no better than lowering effort; outside Claude, results run from modest savings to 38% more per solved task. By list price, moving work from Opus 5.6 to Sonnet 5.6 cannot save more than 50% of the moved spend, so this idea with Sonnet cannot support 75%, or realistically 50%. With Haiku 5.5, 75% is possible on price arithmetic, but I found no quality evidence that supports it.

**Key findings**
- MEASURED BY ANTHROPIC (internal Managed Agents coding benchmark, 134 tasks, 5 attempts x 3 runs): Opus 5.5 alone at medium effort passed 72.1% at $4.78 per attempt. With Haiku 5.5 subagents and a 113-word delegation prompt it passed 67.9% at $3.27 (32% cheaper, 4.2 points fewer; 95% interval 1.3 to 7.1). Without the prompt it passed 68.8% at $3.35.
- CALCULATED from those figures, as cost per attempt / pass rate: alone $4.78/0.721 = $6.63; with Haiku subagents $3.27/0.679 = $4.82, a 27% saving. Opus alone at low effort is $1.84/0.630 = $2.92, a 56% saving, but with 9.1 points fewer passes. This ratio includes failed attempts but not external checking or repair of the jobs still failing. Anthropic says the subagent setups were no better than mixing low and medium effort without subagents.
- DOCUMENTED (same Anthropic page): delegation came out ahead only for routine work with a long cost tail, or work larger than one context window. When the work was one dependent chain or fit in one context, the orchestrator's model alone at lower effort won in every case measured on earlier models.
- MEASURED, NOT CODE WRITING (Anthropic defect search, F1 score): Opus 5.5 alone at high effort scored 0.850 at $236 per run; with Sonnet 5.5 subagents 0.831 at $139 (41% cheaper, 1.9 points lower); with Haiku 5.5 subagents 0.677 at $47.
- COMPARATOR, MEASURED (Anthropic SWE-bench Pro subset, 482 problems): Sonnet 5.5 alone at high effort solved 87.6% at $0.11 per solved task; Opus 5.5 at medium solved 92.8% at $0.22. Running low effort first and re-running failures at high solved about 97% at about $0.17, against 95.3% at $0.29 for high throughout (about 42% cheaper per solved task, calculated). This needs a trustworthy failure signal; there it was the benchmark's own tests.
- MEASURED BY ANTHROPIC, older models (the reverse design: cheap model runs, strong model advises): Sonnet with an Opus advisor scored 2.7 points higher than Sonnet alone on SWE-bench Multilingual at 11.9% lower cost per task. Thinking settings differed between the two runs. The current docs add that the advisor helps only when the executor actually calls it, and its tool definition adds about 1,000 prompt tokens per request.
- DOCUMENTED: the advisor in Claude Code is deprecated. It turns off on January 5, 2027 UTC for subscriptions and Console accounts (January 20, 2027 for some others) unless CLAUDE_CODE_ENABLE_DEPRECATED_ADVISOR=1 is set on v2.1.353 or later.
- PAPER (arXiv 2505.20182, SWE-bench Lite, non-Claude): o4-mini writes the plan and GPT-4o-mini writes the patch: 29.3% resolved for $29.68 in total. o4-mini alone: 45.3% for $33.33. CALCULATED cost per resolved: $101 against $74, so plan-then-cheap-write cost about 38% more per solved job. The same paper's 'Strong LM First' strategy reached 41.7% for $25.34.
- PAPER (arXiv 2603.26458, SWE-bench Lite, 200 instances): a Sonnet 4.6 manager with a GPT-5-mini worker resolved 62% against 60% for Sonnet 4.6 alone. Strong-model tokens fell from about 30K to 6.6K per instance, but total tokens rose from about 30K to 67K. A weak manager with a weak worker scored 42% against 44% alone. Costs are estimated, not billed, and most cells are single runs.
- PAPER (arXiv 2606.20629, SWE-bench Lite among five domains, non-Claude executor): GPT-5.4 planner with MiniMax-M2.7 executor reached 76.2% at about $0.021 per task, against 68.2% for the best single-model team. The executor cost a median of 6 times the planner. How failed tasks enter the cost figure is unclear.
- PAPER (arXiv 2610.37700, 135 HumanEval and ClassEval tasks, Opus 5.5 and Haiku 5.5; small standalone problems): a planner-coder-reviewer pipeline cost 3.22 times one strong call and solved no more tasks. Using a cheap planner and reviewer lowered pipeline cost but lost about 6.7 points of pass@1.
- AIDER (architect/editor, 225 exercises, second-try pass rate): o3-high architect with gpt-4.1 editor scored 78.2% for $17.55; o3-high alone 81.3% for $21.23. CALCULATED: about 14% cheaper per pass, 3.1 points worse (the architect run covers 224 tests). The January 2025 R1 + Sonnet result (64.0%, $13.29) is not this design, because the planner there is cheaper per token than the writer.
- PRICES (Anthropic pricing page), Opus 5.6 / Sonnet 5.6 / Haiku 5.5 up to 100K, per million tokens: input $4 / $2 / $0.10; output $20 / $10 / $0.50; 5-minute cache write $5 / $2.50 / $0.125; cache read $0.20 / $0.10 / $0.01. Haiku 5.5 above 100K: $0.50, $2.50, $0.625 and $0.05, and the whole request pays the higher rate, with cache reads and writes counted toward the 100K.
- CALCULATED CEILING: Sonnet 5.6 is exactly half of Opus 5.6 on every price line, so saving <= 0.5 x (share of spend moved), before plan, check, repair and cache rebuild costs, assuming equal token counts. 30% needs at least 60% of spend moved; 50% needs all of it, leaving nothing for planning or checking. For Haiku 5.5 up to 100K, 75% needs about 77-79% of spend moved (0.75/0.975 to 0.75/0.95); above 100K it needs 86-100% (0.75/0.875 to 0.75/0.75).
- DOCUMENTED Claude Code means: opusplan uses Opus in plan mode and Sonnet for execution; ANTHROPIC_DEFAULT_OPUS_MODEL and ANTHROPIC_DEFAULT_SONNET_MODEL set what each phase resolves to. opusplan has no documented Opus checking step after execution.
- DOCUMENTED: switching models recomputes the whole conversation with no cache hits, and this includes opusplan toggles. CALCULATED example at 100K tokens of history: writing it to Sonnet 5.6's 5-minute cache costs $0.25, against $0.02 to read it on Opus 5.6.
- DOCUMENTED: a non-fork subagent starts with fresh context (its own system prompt, task message, and usually CLAUDE.md and git status), does not read the parent's cache on its first request, and gets a 5-minute cache by default. Model precedence: per-call model parameter, then the definition's model field, then CLAUDE_CODE_SUBAGENT_MODEL, then the parent's model.

**Recommendations**
- Verdict for the idea 'strong model plans and checks, cheap model writes': CHANGE. Keep it only as 'delegate bounded, checkable writing'. Drop it as a route to 75%.
- Strongest attack: the cheap writer's failures, the extra context loading and the strong model's checking eat the price gap. Lowering effort on one model, or running one cheaper model alone, can give the same or a larger saving. The answer holds only where delegated work is large, well specified and checked by tests, which is unproven for ordinary projects.
- Largest defensible figures to write in the plan: with Sonnet 5.6 writing, under 50% as an arithmetic ceiling (30% is possible but unproven); with Haiku 5.5 writing, about 27% per passing attempt is the closest measured figure, with worse quality. State 75% as not defensible for this idea on current evidence; it is an arithmetic possibility only.
- Do not let any test compare against Opus alone at default effort only. Add two control arms: Opus 5.6 alone at lower effort, and Sonnet 5.6 alone. A delegation result counts only if it beats both at equal pass rate.
- First free test on stored records: measure the share of spend that is code output plus the turns a writer would take over. Reprice those turns at Sonnet and Haiku rates, adding a fresh cache write for each subagent. Throw the idea away for a target if even zero-repair repricing falls below it.
- Cost formula for any paid test: (planner + all writer attempts + checker + repairs + fallback to Opus) / jobs that pass a hidden test suite, judged blind. Report pass rate next to cost, and count a lower pass rate as worse work.
- Size the paid test honestly. Anthropic used 2,010 attempts per setup to report a 4.2-point gap with a 1.3-7.1 interval. A test of a few dozen jobs can show only large differences and cannot establish equal quality.
- Prefer a custom subagent with its model set and a narrow tool list over switching the main session's model: the parent cache stays intact. Switch it off by removing the agent definition. Prove in the first task which model actually ran, since a per-call model parameter overrides the definition.
- Keep every Haiku writer request under 100K tokens, matching src/cost/prices.json. The docs point to a per-subagent auto-compact window; its exact behaviour at a 100K setting was not read [uncertain], so make checking it the first task.
- Treat opusplan with ANTHROPIC_DEFAULT_SONNET_MODEL pointed at Haiku 5.5 as unproven [uncertain]: the variable is documented, but I found no test of that pairing, and it also changes what the 'sonnet' alias means elsewhere in the session.
- Do not build a step on the Claude Code advisor, which is being turned off.
- All these Claude routes send code to the same Claude provider the user already uses. Do not add the non-Claude executors from the papers, as that would send private code to a new service.

*As of: 2026-12-26. Pricing and Claude Code docs as fetched that day (the pages are undated; model aliases list Claude Code v2.1.354). Benchmark figures use the older models named in each finding.*

**Sources**
- [Optimizing for cost and intelligence - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence) (official-docs) -- "Adding them to Claude Opus 5.5 at `medium`, with a short delegation prompt, cut cost per attempt by 32% and the pass rate by about 4 percentage points (95% interval 1.3 to 7.1)"
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Cache hits and refreshes on Claude Opus 5.6, Claude Opus 5.5, Claude Sonnet 5.6, and Claude Sonnet 5.5 are priced at 0.05x the base input price."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache. Switching models recomputes the entire request even when the content is identical."
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config) (official-docs) -- "The model to use for `sonnet`, or for `opusplan` when Plan Mode is not active."
- [Create custom subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "Paraphrase of fetched page: a non-fork subagent starts with a fresh context window; model order is per-invocation parameter, definition field, CLAUDE_CODE_SUBAGENT_MODEL, then the main model."
- [Escalate hard decisions with the advisor tool - Claude Code Docs](https://code.claude.com/docs/en/advisor) (official-docs) -- "The advisor in Claude Code is deprecated and turns off on these dates"
- [Advisor tool - Claude Platform Docs (first 100,000 characters read)](https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool) (official-docs) -- "Paraphrase of fetched page: advisor calls are billed at the advisor model's rates and reported separately in usage.iterations."
- [The advisor strategy - Claude blog](https://claude.com/blog/the-advisor-strategy) (article) -- "Paraphrase of fetched page: Sonnet with an Opus advisor scored 2.7 points higher on SWE-bench Multilingual and cost 11.9% less per task than Sonnet alone."
- [An Empirical Study on Strong-Weak Model Collaboration for Repo-level Code Generation (arXiv 2505.20182)](https://arxiv.org/html/2505.20182) (paper) -- "Instance-level help is better than repo-level help."
- [Manager-worker pipeline study on SWE-bench Lite (arXiv 2603.26458)](https://arxiv.org/html/2603.26458) (paper) -- "Paraphrase of fetched page: ManagerWorker resolved 124/200 against 120/200 for Strong Direct, with about 6.6K against 30K strong-model tokens per instance."
- [Specialize Roles, Mix Deployments: Pushing the Cost-Accuracy Frontier of LLM Agent Teams (arXiv 2606.20629)](https://arxiv.org/html/2606.20629v1) (paper) -- "Paraphrase of fetched page: GPT-5.4 planner with MiniMax-M2.7 executor reaches 76.2% on SWEBench at about $0.021 per task."
- [The Coordination Tax and the Heterogeneity Dividend (arXiv 2610.37700)](https://arxiv.org/abs/2610.37700) (paper) -- "Paraphrase of fetched abstract: a planner-coder-reviewer pipeline cost 3.22x one strong call and solved no additional tasks."
- [Separating planning and editing: Aider architect mode (R1 + Sonnet)](https://aider.chat/2025/01/24/r1-sonnet.html) (article) -- "R1+Sonnet: 64.0% pass rate, $13.29 total cost; o1: 61.7%, $186.5"
- [Aider LLM Leaderboards](https://aider.chat/docs/leaderboards/) (other) -- "o3 (high) + gpt-4.1 architect: 78.2%, $17.55; o3 (high): 81.3%, $21.23"


### Keeping tool output out of the conversation
*How much do masking old tool results, summarising, or restarting from a short written state save in coding agents, and what do they do to the success rate and the number of steps?*

In studies against an agent that keeps its whole history, masking or summarising roughly halves cost in some setups, but under cheap cached input the saving shrinks, vanishes or reverses, and success rate and step count can move either way. Opus 5.6 cache reads cost 0.05x the input price, Claude Code already compacts by itself, and I found no documented hook that removes old results [uncertain], so none of those headline percentages carries over to this build. What a plugin can plausibly do is shrink output before it enters, restart at natural task boundaries from a short state file, and tune when compaction fires. Nothing I read supports a 75% saving per job done right from this item.

**Key findings**
- Complexity Trap (arXiv 2508.21433, v3 Oct 2025; SWE-agent, SWE-bench Verified, window of 10): against the raw agent, masking changed cost by -10% to -57% and summarisation by 0% to -55% across five model setups. Masking's solve rate moved from -11.8% to +8.5% (relative). On Gemini 2.5 Flash with thinking it fell from 40.4% to 36.4% (masking) and 31.4% (summary).
- Calculated from that paper's table as instance cost / solve rate (a crude cost per solved job). Qwen3-Coder 480B: raw 1.29/0.534 = $2.42, masking 0.61/0.548 = $1.11 (-54%). Gemini 2.5 Flash thinking: raw 0.56/0.404 = $1.39, masking 0.24/0.364 = $0.66 (-52%), summary 0.25/0.314 = $0.80 (-43%). The baseline has no context management, unlike Claude Code.
- Steps, same paper: summarisation lengthened runs (Gemini 2.5 Flash 52 turns vs 44 masked and 50 raw; Qwen3-Coder +15% vs raw). Masking on Qwen3-Coder also showed longer runs than raw (about +13% as the fetched summary reported it) [uncertain]. Summary calls were up to 7.2% of instance cost.
- Context Has a Price (arXiv 2611.22238v1, 17 Nov 2026; over 20,000 runs, open models): with cached input at 0.1x, rolling masking raised cost 87-116% on the main Qwen models, but lowered it 19-25% when cached input cost the same as uncached. Summarisation at 0.1x ranged from -19% to +28%. AgentDiet-style reflection raised cost 29-36%.
- Same paper: rolling masking added about 5 steps (SWE-agent runs grew from 92 to 116), truncation raised commands from 52 to 60, and only 12% of observation tokens were provably stale. None of 33 method/model/scaffold combinations was cheaper than doing nothing across the whole range of current API prices. Its accounting leaves out cache-write charges.
- Beyond Token Savings (arXiv 2609.32961; about 35,000 runs, cache read assumed 0.1x): on SWE-bench with Qwen, policies used about 0.4-0.7x the tokens but cost 0.71-0.95x, with success from -11.0 to +0.7 points. On Terminal-Bench 11 of 12 lost 5-13 points. Step-triggered policies needed 10-27% more model calls.
- CliffCompaction (arXiv 2609.26779): rule-based dropping of tool output at a token threshold, run as an API proxy. It reports 25-65% lower cost on Terminal-Bench. Inside Claude Code with GLM 5.3 Flash it scored 76.69% at about 45K, against 73.03% at the default 200K and 70.97% for Claude Code auto-compaction at 45K. Its quoted Kimi prices put cache read at about 0.17x input (calculated: 0.16/0.95), far above Opus 5.6.
- AgentDiet (arXiv 2509.23586v2, Mar 2026, FSE 2026) reports 39.9-59.7% fewer input tokens and 21.1-35.9% lower cost with performance maintained. This conflicts with the reflection result in 2611.22238, so it depends on setup and cache price.
- Pruning at entry, SWE-Pruner (arXiv 2601.16746, Mini SWE Agent, SWE-bench Verified): with Claude Sonnet 4.5, cost $0.504 to $0.369 (-26.8%), success 70.6% to 72.0%, rounds 51.0 to 41.7. It uses a purpose-trained pruner model, and the agent is not Claude Code.
- Quality risk of summaries: in a single-case study (arXiv 2611.38421v2, 9 Dec 2026), runs kept the pre-compaction decision 15/15 times without compaction, 13/35 with a default model-written summary and 24/35 with a mechanical compactor that had a recovery tool. This measures continuity of direction, not task success.
- Restart between tasks: one non-peer-reviewed Claude Code test (16 Oct 2026, claude-sonnet-5, 12 tasks, 6 runs per policy, modelled cost) found clearing every 3 tasks cheapest at $1.62. One unbroken session cost 9.7% more (not significant after correction) and clearing after every task $2.17 (+33.5%). All tests passed. It does not test a restart in the middle of a job.
- Restart from notes: Handoff Debt (arXiv 2606.02875v2) found structured notes cut a successor's prompt tokens 42-60% compared with taking over from the repository alone. The comparison is not against carrying on in the same session, so it is not a restart saving. Anthropic's harness article says resets add orchestration complexity, token overhead and latency, and that its author dropped them with Opus 4.5.
- Anthropic reports context editing cut token use by 84% in a 100-turn web-search evaluation. That is tokens, not dollars, and not coding.
- API (not a Claude Code plugin feature): clear_tool_uses_20250919, beta context-management-2025-06-27, default trigger 100,000 input tokens, keeps the last 3 tool uses. The docs say clearing invalidates the cached prefix and recommend server-side compaction as the primary strategy.
- Prices confirmed on Anthropic's pricing page: Opus 5.6 input $4, output $20, cache read $0.20, 5-minute write $5, 1-hour write $8. Haiku 5.5 up to 100,000 tokens: $0.10 / $0.50, read $0.01, writes $0.125 / $0.20. Over 100,000: $0.50 / $2.50, read $0.05, writes $0.625 / $1.
- Break-even for clearing old results on Opus 5.6 (calculated): remove B tokens with S tokens after the change point that must be rewritten. Each later request saves 0.20 x B and the rewrite costs (5 - 0.20) x S, so it pays only after more than 24 x S/B further requests. With 1-hour writes, (8 - 0.20)/0.20 gives 39 x S/B.
- Claude Code already manages context: it auto-compacts near the auto-compact window, and /usage counts 'clearing old tool results from context' as an expected cache rebuild. When that clearing triggers was not documented on the pages I read [uncertain].
- Claude Code means: PostToolUse 'updatedToolOutput' replaces output before Claude sees it, must match the tool's output shape (otherwise the original may be used). PreToolUse 'updatedInput' can rewrite a command. PreCompact stdout steers the summary and exit code 2 blocks compaction. SessionStart matches 'clear' and 'compact'.
- Hook additionalContext and plain stdout are capped at 10,000 characters each. Longer text is saved to a file with a preview of up to 2,000 characters, and Claude is not asked to read it. PreCompact stdout is the exception.
- Settings: CLAUDE_CODE_AUTO_COMPACT_WINDOW (100000 or more), CLAUDE_AUTOCOMPACT_PCT_OVERRIDE (1-100, also applies to subagents), DISABLE_AUTO_COMPACT, BASH_MAX_OUTPUT_LENGTH (default 30000 characters, ignored if bashOutputMaxChars is set), MAX_MCP_OUTPUT_TOKENS (default 25000).
- After compaction, project-root CLAUDE.md and memory reload, and on v2.1.345 or later Claude gets paths of up to five recently modified files. /compact is itself a model request. /clear costs nothing by itself.

**Recommendations**
- Do not carry any published 50% figure into the plan as an expected saving. Those baselines keep the full history, mostly use open models and often price the cache differently. Label them as outside evidence, not as measurements of this build.
- Before ranking any idea here, measure from stored records what share of job cost is cache reads and writes of tool results. Charge each result its write once plus a read on every later request. That share is the ceiling for this item.
- Masking old results: drop it as a step, or list it as unproven with checking the mechanism as the first task. I found no documented hook for it [uncertain]. An API proxy as in CliffCompaction is not one of the allowed Claude Code means and would put a new component in the path of private code. At 0.05x cache reads it also has to clear the break-even above.
- Shrinking at entry (quiet test flags, filtering logs, PreToolUse rewrite or PostToolUse replacement): keep as the main candidate. Keep error text and exit status, save the full output to a local file so it can be recovered, and count extra calls and re-reads against the saving.
- Free first test: replay stored transcripts, apply the filter offline, and count tokens removed times later requests. Check whether removed lines were used afterwards. This gives only an upper bound, because a replay cannot show changed behaviour, extra steps or lost quality. A paid paired test must then measure cost per passing job and turns.
- Restart from a written state: test it only at natural boundaries (between tasks, or plan then implement). Keep the state file under 10,000 characters if a SessionStart hook injects it, and include decisions and failed attempts as well as status. Do not assume a hook can run /clear or /compact by itself. I saw no documented way [uncertain], so verify that first.
- Compaction settings: treat an earlier auto-compact threshold as a separate step that can be switched off. Sweep thresholds offline first, include the cost of the summary call and the rewrite, and discard the step if cost per passing job does not fall or the pass rate drops beyond the margin set in advance. Whether the percentage override can take the trigger below 100,000 tokens needs a local check [uncertain].
- Be wary of a cheap helper that summarises tool output. It resembles AgentDiet-style reflection, which raised cost in one large study, and the project's cheap-reader result (3 of 12 against 6) points to a quality risk. If tried with Haiku 5.5, keep each request at or under 100,000 tokens or price it at the higher tier, and include the helper's cost.
- Count savings from this item and from cache, fixed-start-text and reading ideas on the remaining cost only, since they act on the same tokens.
- Re-check any paper table figure against the PDF before quoting it in the plan. I read them through a summarising fetch tool, and several long papers only in part.

*As of: 2026-12-26*

**Sources**
- [The Complexity Trap: Simple Observation Masking Is as Efficient as LLM Summarization for Agent Context Management](https://arxiv.org/abs/2508.21433) (paper) -- "halves cost relative to the raw agent"
- [The Complexity Trap (full text: tables, trajectory elongation, summary-call cost)](https://arxiv.org/html/2508.21433) (paper) -- "Fetched summary, not verbatim: LLM-Summary averaged 52 turns, versus 44 for Observation Masking and 50 for Raw Agent; summary generation up to 7.2% of instance cost."
- [Context Has a Price: Adding and Removing Context for LLM Coding Agents under Prefix Caching](https://arxiv.org/html/2611.22238v1) (paper) -- "Fetched summary, not verbatim: none of the 33 method, model and scaffold combinations tested was cheaper than doing nothing across the full range of current API prices."
- [Beyond Token Savings: A Systematic Study of Context Compression in LLM Agents](https://arxiv.org/html/2609.32961) (paper) -- "fewer tokens need not mean faster or cheaper execution"
- [CliffCompaction: Cost-Efficient Compaction for Long-Horizon Coding Agents](https://arxiv.org/html/2609.26779) (paper) -- "Fetched summary, not verbatim: Terminal-Bench 2.1 with Claude Code, 76.69% at ~45K budget vs 73.03% default 200K and 70.97% auto-compaction at 45K."
- [Reducing Cost of LLM Agents with Trajectory Reduction (AgentDiet)](https://arxiv.org/abs/2509.23586) (paper) -- "Fetched summary, not verbatim: input tokens reduced 39.9% to 59.7%, total cost 21.1% to 35.9%, performance preserved."
- [SWE-Pruner: Self-Adaptive Context Pruning for Coding Agents](https://arxiv.org/html/2601.16746) (paper) -- "Fetched summary, not verbatim: Claude Sonnet 4.5, success 70.6% to 72.0%, cost $0.504 to $0.369, rounds 51.0 to 41.7."
- [Wait... what was I doing? How Context Compaction Methods Shape a Coding Agent's Task Continuity](https://arxiv.org/html/2611.38421) (paper) -- "Fetched summary, not verbatim: kept the pre-compaction direction: no compaction 15/15, TC 24/35, pi-vcc 12/35, Pi default 13/35."
- [Handoff Debt (successor agents resuming interrupted coding work)](https://arxiv.org/html/2606.02875) (paper) -- "Fetched summary, not verbatim: context-bearing handoffs cut median agent events 20-59% and prompt tokens 42-63% versus repository-only takeover."
- [An experimental comparison of six AI agent session reset policies](https://hackernoon.com/an-experimental-comparison-of-six-ai-agent-session-reset-policies) (article) -- "One careful measurement - not a rule for everyone."
- [Harness design for long-running application development (Anthropic Engineering)](https://www.anthropic.com/engineering/harness-design-long-running-apps) (article) -- "Fetched summary, not verbatim: resets add orchestration complexity, token overhead and latency; Opus 4.5 largely removed context anxiety, so resets were dropped."
- [Managing context on the Claude Developer Platform](https://claude.com/blog/context-management) (article) -- "while reducing token consumption by 84%"
- [Context editing (Claude API docs)](https://platform.claude.com/docs/en/build-with-claude/context-editing) (official-docs) -- "Tool result clearing invalidates cached prefixes when content is cleared."
- [Pricing (Claude API docs)](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Cache hits and refreshes on Claude Opus 5.6, Claude Opus 5.5, Claude Sonnet 5.6, and Claude Sonnet 5.5 are priced at 0.05x the base input price."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Compaction replaces your message history with a summary. This invalidates the conversation layer"
- [Manage costs effectively (Claude Code docs)](https://code.claude.com/docs/en/costs) (official-docs) -- "when Claude Code has itself just rewritten the conversation, by compaction or by clearing old tool results from context, it counts the same kind of miss as an expected rebuild"
- [Explore the context window (Claude Code docs)](https://code.claude.com/docs/en/context-window) (official-docs) -- "Claude Code compacts automatically as you approach the auto-compact window"
- [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works) (official-docs) -- "It compacts the conversation into a summary. The summary keeps your requests and key code snippets, but detailed instructions from early in the conversation may be lost."
- [Hooks reference (Claude Code docs, read in part)](https://code.claude.com/docs/en/hooks) (official-docs) -- "Replaces the tool's output before Claude sees it. The value must match the tool's output shape."
- [Environment variables (Claude Code docs, read in part)](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Set to `1` to disable automatic compaction, along with idle compaction. The manual `/compact` command still works."


### Preventing the wrong first attempt and useless work
*What share of agent spending goes into failed attempts, and which early checks (reproducing test first, clearer specification, early stop) are shown to reduce it?*

The best direct figure I found is one profile of Claude Code (Opus 4.8, 60 SWE-bench tasks, one run each): the 10 failed tasks were 17% of tasks and took 32% of spend. If passes stay the same, removing all of that spend saves at most 32% per job done right (calculated), so preventing failures cannot reach 75% or even 50% on that profile, and realistic early checks look like 0-20% (guessed). No early check I found is shown to cut Claude Code cost per passed job reliably: early stopping has non-Claude or partial evidence, restarting raises cost, reproduction tests are mixed, and fuller specifications save tokens but their effect on quality per dollar is unmeasured.

**Key findings**
- FAILED SHARE (measured in paper): TokenEconomizer (arXiv 2610.22732v1, 15 Oct 2026) profiled 60 SWE-bench Verified tasks in Claude Code with Opus 4.8 at high effort, run once each. The 10 failures were 17% of tasks and 32% of total spend. It is one benchmark, one run and not Opus 5.6, and I found no equivalent figure for ordinary interactive user projects.
- CEILING (calculated): with total spend C and 50 passes, cost per pass is C/50. If failures cost nothing and passes are unchanged, it is 0.68C/50, a 32% saving. A check that removes a fraction f of failed spend and costs a fraction k of total spend saves 0.32f - k, before counting any passes it loses.
- REPETITION IS NOT A SAFE STOP SIGNAL: in the same profile, 51% of spend came after a run's first repeated failure signature, but 36 of the 50 successful runs also repeated one, and more than half of that later spend was in runs that went on to succeed.
- USELESS WORK INSIDE RUNS, SUCCESSFUL OR NOT: a study of 1,200 Claude Code and Mini-SWE-Agent trajectories (arXiv 2609.30725) found three wasteful behaviours (retrieval already covered by earlier retrieval, near-duplicate scripts, test re-runs) accounting for up to 22.77% of task cost. Developer-written skills cut cost by up to 41.11%, in five of eight settings only. AgentDiet (arXiv 2509.23586) cut total cost 21.1-35.9% by removing useless, redundant and expired information, on an agent and models the abstract page summary does not name. Both figures are best cases and overlap with tool-result, reading and cache costs, so they must not be added to the 32%.
- VARIANCE (arXiv 2604.22750, v4 10 Dec 2026): on the same task the most expensive run typically used about twice the tokens of the cheapest (extremes up to 30x in the v3 text). Accuracy rose only modestly from the cheapest to the next cost quartile and then levelled off, and costlier runs showed more repeated file views and edits.
- EARLY STOP, MONITOR: FailFast (arXiv 2608.03222) saves 20.4% of execution tokens at a 5% rate of wrongly aborting successful runs, on Qwen3.6-27B. Calculated per pass without restart: 0.796 tokens / 0.95 passes = 0.838, about a 16% saving in tokens, not dollars.
- RESTARTING AFTER AN EARLY STOP COSTS MORE: the same paper's RestartSmart at 10% false alarms gives +30.3% tokens and resolve rate 66.6% to 69.8%. Calculated: 1.303 / (69.8/66.6) = 1.24, so about 24% MORE tokens per passed job. At 25% false alarms: 1.438 / (71.8/66.6) = 1.33.
- EARLY STOP IS CONTESTED: 'Continue or Restart?' (arXiv 2610.35971, 26 Oct 2026; 147,002 traces) found within-task failure prediction near chance (AUC about 0.50). In most configurations, simply continuing solved more at lower mean token cost than either restart policy.
- EARLY STOP, SELF-JUDGED: BAGEN (arXiv 2606.00198) reports 28-64% token savings on FAILED trajectories only, with overall success falling 1.6-4.2 points. For Claude Opus 4.7 it was 28.2% with 2.2% false aborts, and for Claude Sonnet 4.6 49.6% with 3.3%. These are pooled over several benchmarks. Illustrative only (guessed transfer): 0.32 x 0.28-0.50 = about 9-16% gross, before lost passes.
- STOPPING LATE: 'Termination Lag' (arXiv 2611.14960) found that steps after the first correct patch were a median 35-37% (Qwen3-Coder) and 54-60% (Laguna-XS.2) of successful runs, and 1-8% of runs undid a correct patch. These are step counts, not dollars, and they use hindsight: the agent does not know which patch is correct.
- AGENT-WRITTEN TESTS (arXiv 2602.07900, 500 SWE-bench Verified tasks): encouraging tests gave GPT-5.2 +5.5% API calls and +19.8% output tokens with resolved tasks unchanged (359 to 359). Discouraging tests cut input tokens 49.0% (Kimi K2 Thinking) and 32.9% (DeepSeek v3.2), while resolved tasks fell 2.6% and 1.8%, not statistically significant. No Claude model appears in these rows.
- REPRODUCTION-TEST-BASED DIAGNOSIS: SWE-Doctor (arXiv 2607.00990) against mini-SWE-agent, averaged over five backends: Verified 75.7% at $0.43 per issue against 73.7% at $0.23; Pro 59.4% at $0.64 against 50.5% at $0.52. Calculated per pass: Verified $0.568 against $0.312 (1.8x dearer); Pro $1.08 against $1.03 (about 5% dearer). It is a whole system, not an isolated 'test first' rule. I found no study that isolates the ordering 'reproducing test first' and measures cost per pass.
- TEST INSTRUCTIONS WITHOUT TARGETS CAN HURT: in TDAD (arXiv 2603.17973; small open-weight models, 100 and 25 instances), test-driven instructions alone raised regressions from 6.08% to 9.94%. Telling the agent which tests to check lowered them to 1.82%.
- SPECIFICATION: arXiv 2608.25399 reports that cutting a full specification to a bare user story raises token spend 29.7% (sensitivity 13-115% by task). Calculated reverse: going from bare to full saves 1 - 1/1.297 = 23% of tokens, only where the start really was that bare. The abstract does not report quality, and the cost of writing the specification is not counted.
- CLARIFYING QUESTIONS (Ambig-SWE, arXiv 2502.13069v3): interaction recovered about 80% (Claude Sonnet 3.5, Haiku 3.5) to 89% (Claude Sonnet 4) of full-specification performance on deliberately underspecified issues. Models almost never ask unless prompted, and Sonnet 4 detected underspecification with 0.89 accuracy. No dollar or token costs are reported.
- PLANNING (arXiv 2609.20804; a persistent plan, non-Claude models): cost fell about 30% with success -2.0 points (Nemotron-3 550B) and about 32% with -0.4 points (Mistral-Medium-3.5) on SWE-bench. For smaller models cost rose. Anthropic's cost docs advise plan mode for complex tasks to avoid rework but give no figure.
- MORE CONTEXT IS NOT A CLEARER SPEC: repository context files such as AGENTS.md did not generally improve success and raised inference cost by over 20% (arXiv 2602.11988).
- REAL-USER REWORK: SWE-chat (arXiv 2604.20779) reports that only 59% of agent-produced code survives into user commits and that users push back in 50% of turns. Neither figure is a share of dollars.
- CLAUDE CODE MEANS (docs as read 26 Dec 2026): --max-turns and --max-budget-usd work in print mode only; the budget cap uses a client-side estimate and spend can pass it. A prompt hook on PostToolUse returning ok:false ends the turn unless continueOnBlock is set. A Stop hook is overridden after eight consecutive blocks with no tool call between them. Agent-type hooks are experimental. Prompt and agent hooks send their input to a Claude model.

**Recommendations**
- Give failure prevention its own ceiling equal to the measured failed share of spend (32% in the one Claude Code profile). Verdict for this idea family on its own: 30% not defensible (it needs nearly every failure removed at no cost), 50% and 75% not reachable.
- Make the first step free: on stored transcripts, split spend into passed, failed and unknown jobs, and count human corrections and redone work as attempts. If failed spend is small on ordinary projects, drop the early-check ideas at once.
- Separate failed-job waste from useless work inside passing jobs (repeat reads, duplicate scripts, test re-runs, work after the fix is done). The second overlaps tool results, reading and cache cost, so count it once in the non-overlapping breakdown.
- Early stop: replay candidate stop rules on stored records for free. Record the spend after the trigger and how many eventually passing jobs it would have killed. Suggested guessed throw-away mark: net saving per pass under 5%, or any loss of passes beyond what the paid test can rule out.
- Do not build automatic restart, and do not stop on repeated failures alone. Prefer an alert or a pause that asks the user. --max-budget-usd and --max-turns are only backstops for print-mode runs, not for interactive users.
- Do not add a blanket 'write a reproducing test first' rule. Test a narrow version: bug fixes with a runnable test setup, naming the tests to run. Run the check with a command Stop hook, not an extra model call, and keep the block cap as it is.
- Do not count the opposite idea, writing fewer tests, as a saving without a blind quality judge. It lowers verification and the evidence shows small unproven drops in resolved tasks.
- Specification step: ask a question only when required information is missing, and do not add long context files or overviews. Test on paired bare and clarified versions of the same jobs, counting the questions, the user's added text and all retries in the cost.
- Plan mode: offer it for complex tasks only and test it on Claude, since the published cost gains come from other models and reverse on weaker ones. It needs a person to approve the plan, so unattended runs need a different test.
- Power the paid tests for variance: the same task can differ about 2x in cost between runs, so use paired tasks with repeats. A few jobs cannot detect a 5-10% saving or a 2-point drop in pass rate, and the plan should say so.
- State in the plan that none of these savings is proven for Opus 5.6 or ordinary projects. Mark every transfer from SWE-bench or open-weight models as guessed.

*As of: 2026-12-26 (papers dated 2025 to December 2026; Claude Code docs as read on this date)*

**Sources**
- [TokenEconomizer: Experience-Driven Black-Box Cost Control for Coding Agents (arXiv 2610.22732v1; first 100,000 characters read)](https://arxiv.org/html/2610.22732v1) (paper) -- "Paraphrase: the 10 failed executions are 17% of the 60 profiled tasks but 32% of total spend; 36 of 50 successful runs also repeated a failure signature."
- [How Do AI Agents Spend Your Money? (arXiv 2604.22750, abstract page)](https://arxiv.org/abs/2604.22750) (paper) -- "Paraphrase: higher token use does not reliably give higher accuracy; on the same task the most expensive run typically used about twice the tokens of the cheapest."
- [How Do AI Agents Spend Your Money? (v3 full text)](https://arxiv.org/html/2604.22750v3) (paper) -- "Paraphrase: many expensive failed runs show redundant file access and re-editing; accuracy peaks at intermediate cost."
- [Analyzing and Mitigating Cost-Inefficient Behaviors in Coding Agents](https://arxiv.org/abs/2609.30725) (paper) -- "Paraphrase: subsumed retrieval, similar script generation and test re-execution together account for up to 22.77% of task cost."
- [Reducing Cost of LLM Agents with Trajectory Reduction (AgentDiet)](https://arxiv.org/abs/2509.23586) (paper) -- "useless, redundant, and expired information is widespread across trajectories"
- [Fail-Fast, Restart-Smart: Early Failure Prediction and Restart for SWE Agentic Tasks](https://arxiv.org/html/2608.03222) (paper) -- "Paraphrase: saves 20.4% of execution tokens at 5% false-positive rate; RestartSmart at 10% gives +3.2 points resolve rate with +30.3% net tokens."
- [Continue or Restart? The Limits of Early Failure Prediction in Coding Agents](https://arxiv.org/abs/2610.35971) (paper) -- "Paraphrase: within-task discrimination stays near chance; uninterrupted continuation solves more at lower mean token cost than restart policies in most configurations."
- [BAGEN: Are LLM Agents Budget-Aware? (abstract page)](https://arxiv.org/abs/2606.00198) (paper) -- "Early stop saves 28-64% tokens on failed trajectories"
- [BAGEN full text (first 100,000 characters read)](https://arxiv.org/html/2606.00198) (paper) -- "Paraphrase: overall success drops 1.6 to 4.2 points; Claude Opus 4.7 saves 28.2% of failed-rollout tokens at 2.2% false aborts."
- [Termination Lag: Coding Agents Solve Early but Stop Late](https://arxiv.org/abs/2611.14960) (paper) -- "Paraphrase: post-solution steps are a median 35-37% (Qwen3-Coder) and 54-60% (Laguna-XS.2) of successful runs."
- [Rethinking the Value of Agent-Generated Tests for LLM-Based Software Engineering Agents (v2; first 100,000 characters read)](https://arxiv.org/html/2602.07900v2) (paper) -- "Paraphrase: encouraging tests, GPT-5.2 resolved 359 to 359 with +19.8% output tokens; discouraging tests, Kimi K2 input tokens -49.0% with resolved 317 to 304."
- [SWE-Doctor: Runtime Diagnosis from Multi-Faceted Bug Reproduction Tests](https://arxiv.org/html/2607.00990) (paper) -- "Paraphrase of results table: Verified $0.43 and 75.7% against $0.23 and 73.7%; Pro $0.64 and 59.4% against $0.52 and 50.5%."
- [TDAD: Test-Driven Agentic Development](https://arxiv.org/abs/2603.17973) (paper) -- "Paraphrase: test-driven instructions without targeted test context raised regressions to 9.94% from a 6.08% baseline."
- [Can your AI agent be cheaper? Effects of task specifications on token spend](https://arxiv.org/abs/2608.25399) (paper) -- "Paraphrase: reducing a full specification to a bare user story raises token spend by 29.7%."
- [Ambig-SWE: Interactive Agents to Overcome Underspecificity (v3)](https://arxiv.org/html/2502.13069v3) (paper) -- "Paraphrase: interaction recovers about 80% of full-specification performance for Sonnet 3.5 and Haiku 3.5 and 89% for Sonnet 4."
- [An Empirical Study of Harness Design for Coding Agents (first 100,000 characters read)](https://arxiv.org/html/2609.20804) (paper) -- "Paraphrase: planning cut SWE-bench cost about 30-32% for two larger models with 0.4-2.0 point success drops; cost rose for smaller ones."
- [Evaluating repository context files (AGENTS.md) for coding agents (arXiv 2602.11988)](https://arxiv.org/abs/2602.11988) (paper) -- "providing context files does not generally improve task success rates"
- [SWE-chat: Coding Agent Interactions From Real Users in the Wild](https://arxiv.org/abs/2604.20779) (paper) -- "Only 59% of all agent-produced code survives into user commits."
- [Claude Code docs: Manage costs effectively](https://code.claude.com/docs/en/costs) (official-docs) -- "Claude explores the codebase and proposes an approach for your approval, preventing expensive re-work when the initial direction is wrong."
- [Claude Code docs: Best practices](https://code.claude.com/docs/en/best-practices) (official-docs) -- "after two failed corrections run `/clear` and write a better prompt instead of a third."
- [Claude Code docs: CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Stop the run once estimated spend on API calls reaches this amount (print mode only)."
- [Claude Code docs: Automate actions with hooks](https://code.claude.com/docs/en/hooks-guide) (official-docs) -- "Claude Code overrides a Stop hook after it blocks eight times in a row with no tool call from Claude in between."


### Fewer requests per job
*How much do batched tool calls, or scripts that run many tool calls in one request, reduce requests and cost in coding agents, and can this be had in Claude Code by existing means?*

Claude Code can already cut requests in three ways: several tool calls in one reply, one Bash script, and Code Mode (experimental, off by default, model-written JavaScript that runs many tool calls in one step). The API's programmatic tool calling is a different feature, and I found no support for it in Claude Code. Measured cost effects range from clear savings on multi-read tasks to no saving or higher cost on real coding tasks, because a removed request mostly saves cheap cache reads while longer scripts add output that costs 100 times more per token on Opus 5.6. For this build it is a secondary lever that cannot defend 75% on its own, and even 30% is unproven until stored records show how much cache-read money sits in removable requests.

**Key findings**
- PRICES (calculated from the pricing page, 2026-12-26): Opus 5.6 is $4 input, $5 5-minute cache write, $8 1-hour cache write, $0.20 cache read, $20 output per MTok. $20 / $0.20 = 100, so removing one request that re-reads 100,000 cached tokens saves $0.02, which 1,000 extra output tokens cancel.
- PRICES: Haiku 5.5 is $0.10 input, $0.01 cache read, $0.50 output up to a 100,000-token prompt, and $0.50, $0.05, $2.50 above it. Prompt length includes cache reads and writes, and each request is priced on its own.
- UPPER BOUND (calculated, my derivation): saving <= (cache-read share of the bill) x (fraction of cache-read tokens in removed requests) + (share of output that disappears). Illustration with guessed inputs: 40% x 25% = 10%. Fewer requests do not by themselves remove the first cache write of a result that still enters context. Unless cache reads plus avoidable output exceed 75% of the bill, this lever alone cannot reach 75%.
- PER-REQUEST SIZE, one user's record (GitHub issue #96410, Claude Code 2.1.280, week to 2026-09-23, 25,864 tool-result cycles): median 232,743 context tokens per round trip in main sessions and 111,720 in subagents, 98-99% cache reads. At $0.20/MTok that is at most about $0.047 and $0.022 of cache read per request (calculated). This is not the user's data.
- PARALLEL CALLS: Claude may call several tools in one response by default. Issue #96410 reports that Claude Code 2.1.280 runs read-only calls concurrently and Write, Edit and Bash in order. Inputs must be fixed in advance, so a step that depends on an earlier result still costs a request unless a script does it.
- LOCAL OBSERVATION (not a web source): this research agent's own Claude Agent SDK system prompt already tells it to make independent calls in one block. An added 'batch more' line may therefore be largely redundant. Whether interactive Claude Code carries the same line in every version is [uncertain].
- PROMPTING FOR BATCHING (arXiv 2611.12122, 2026-11-09; 100 coding tasks, GPT-6-Luna, a basic harness, not a Claude model): steps fell 19% (32.0 to 26.0), tool calls rose 11%, new input rose 19%, and end-to-end cost rose 2%. The paper also cites up to 30% fewer turns. It gives no batching-only accuracy figure.
- PROMPTING IN CLAUDE CODE (independent blog, 2026-05-12, one task, one run per arm, all runs passed 7/7): with a batching addendum, Sonnet 4.6 took 34 turns against 22 and read more cache (1,204K against 769K). Opus 4.7 took 27 turns against 29. No dollar costs were given.
- CODE MODE, official docs: enabled by CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1 in the shell, user settings or a --settings file; ignored in project settings. Needs v2.1.323 or later (v2.1.331 on cloud providers), the native build, and Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2 or later. Listed surface is the interactive terminal only: not VS Code, Desktop, cloud sessions or gateways. It may change or be removed in any release. The docs page I read states no cost saving.
- CODE MODE HEADLESS SUPPORT IS CONTRADICTORY: the docs list only interactive `claude`, while changelog 2.1.332 (2026-11-25) fixes Code Mode behavior in `claude -p` and the Agent SDK. Whether a headless test run can use it is [uncertain] and needs a local check. The docs also list Remote Control and /fork as unavailable, while changelog 2.1.339 says they were added.
- CODE MODE GUARDS: in auto mode the classifier reviews the code, not each call, and does not see values computed at run time. The JavaScript and its file, web and MCP calls run outside the Bash sandbox. A PreToolUse hook that fails (other than by timeout) lets the call go on to permission checks unless onFailure is "block". Deny and ask rules and PreToolUse hooks still apply under the usual tool names. Code stops after ten minutes unless run in the background.
- CODE MODE MEASUREMENT 1 (AgentsRoom, 2026-11-24, v2.1.331, Sonnet 5.5, one link-checking task over 138 Markdown files, one run per arm): input 112,905 against 159,927 tokens (-29%), cache reads -34%, output 1,192 against 1,558, model requests 4 against 4, time 31 s against 14 s. Both answers were correct. With it off, Claude had already batched the work into 3 Bash commands. No dollar cost.
- CODE MODE MEASUREMENT 2 (DEV Community, 2026-11-29, one repo-wide search on about 850 Swift files, two runs per arm): tokens read fell from about 530k to 240k and round trips from 12 and 7 to 5 and 6. A one-line edit gained little. No pass rate or dollar cost.
- THIRD-PARTY CODEMODE PLUGIN, not native Code Mode (ejklock/claude-code-mode, Opus 5.5, 2026-10-06, 3 runs per arm, medians of correct runs): reading 5 files $0.023 against $0.039 (-41%, 2 turns against 7); git log then read files $0.021 against $0.024 (-13%); writing 3 files $0.062 against $0.059 (+5%). These are toy tasks and it depends on an early-access mods API.
- SWE-BENCH EVIDENCE (arXiv 2607.10569, 2026-07-12; Claude Code with Sonnet 4.6, 100 SWE-bench Mini tasks, 3 seeds): forcing all work through one execute_code MCP tool changed cost by +14.4% (not significant, p about 0.12) and pass rate by -1.7 points, with 30.1 tool calls against 27.9. The extra cost came from output tokens when edits were written as Python. On a computation suite the same setup cut cost 24.6%. This is not native Code Mode.
- CROSS-PROVIDER EVIDENCE (arXiv 2612.15434, December 2026; programmatic calling in a non-Claude-Code harness): fewer requests did not mean lower cost. Claude Sonnet 5.5 cost +9.5% on one suite and -0.5% on the other (both null). Claude Haiku 4.5 cost +53.8% per task and +100.7% per solved task, with passes falling from 60/62 to 46/62. Pricing without cache accounting flipped the sign for three of six models.
- API PROGRAMMATIC TOOL CALLING: Anthropic reports about 38% fewer billed input tokens (not total cost) on a 75-tool project-management benchmark, 20-40% typical savings with 10-49 tools, and about 8% higher cost on tau2-bench where turns are one or two sequential calls. None of these are coding jobs. MCP connector tools cannot be called this way.
- CLAUDE CODE AND API PTC: requests #33761 (2026-03) and #96410 (2026-09) were closed as 'not planned' by the stale bot with no human reply, so the closure is not a considered refusal. The 98.7% figure in Anthropic's code-execution-with-MCP post (2025-11-04, 150,000 to 2,000 tokens) is one worked example about MCP tools, not a coding-job result.
- TURNS AND COST (arXiv 2610.15093, 2026-10-10, 600 trajectories): turn count explains 84% of the variance in log trajectory cost. This is an association. The authors do not show that turns can be removed while keeping success fixed.
- REPEATED REQUESTS (arXiv 2609.30725): re-reading covered code, regenerating similar scripts and re-running unchanged tests together account for 3.47-22.77% of task cost across configurations. Developer-written skills cut Claude Code (Sonnet 4.6) cost 13.94% with pass rate down 1.5 points.
- OTHER EXISTING MEANS THAT CAN REMOVE ROUND TRIPS: a skill's !`command` lines run before the skill text reaches Claude, so no model tool call is needed. PostToolUse and PostToolBatch hooks can add additionalContext (for example a check result) before the next request. PostToolBatch fires once per batch. I found no measurement of the cost saving from either.
- MEASURING: parallel tool calls appear as several messages with the same message id and identical usage, so count requests by unique id. In the Agent SDK stream, per-step output_tokens is a placeholder; take output and cost from the result message's modelUsage, which includes subagents. total_cost_usd is a client-side estimate.

**Recommendations**
- Give this item one free test first. On stored records, group by message id and compute requests per job, tool calls per request, chains of one-call requests, and repeated reads or tests. Price only the cache reads and avoidable output of removable requests at Opus 5.6 prices, and divide by the cost of all attempts per passed job. That is a hard ceiling for the lever.
- Set the throw-away number before looking: for example, drop the idea if the ceiling is under 5% of cost per job done right (guessed threshold). Do not carry a range taken from vendor or blog figures into the combined sum.
- Before relying on output token counts in stored transcripts, check them against result totals. Whether transcript files hold the same placeholder as the SDK stream is [uncertain].
- Apply request savings only to what remains after context-shrinking steps. Both act on the same cache reads, so adding their percentages counts the money twice.
- Verdict to write: 75% not reachable from this lever; 50% not defensible from it; 30% possible only if the record shows cache reads are a large share and most requests are removable, and no source here demonstrates that on coding jobs.
- Do not expect savings from a 'batch your tool calls' line alone. If it is tried, use one line in CLAUDE.md or a plugin skill, switch it off by deleting it, and judge it on cost per passed job, not on turn count.
- Test Code Mode as its own arm, never as an assumed saving. First task: confirm on the installed version whether it runs headless ([uncertain]) and on Opus 5.6. If headless does not work, the paid test must drive interactive sessions and be priced for that.
- Paid Code Mode test: ordinary multi-file coding jobs, repeated runs, run order counterbalanced, blind grading, total dollars including output and cache writes per passed job. Include edit-heavy jobs, where script-based editing lost money in one study. Fix the spend cap and the detectable difference in advance.
- If Code Mode passes, offer it as an opt-in the user sets themselves; switch off by removing the variable or setting it to 0. State that it is experimental and missing on VS Code, Desktop, cloud sessions and gateways, so it cannot be the basis of a claim for ordinary users.
- Before recommending Code Mode, check the guards: keep deny and ask rules for Bash, Grep, Glob and Read, set onFailure "block" on guarding PreToolUse hooks, and tell the user that auto mode then reviews the program as a block. Do not switch it on silently.
- Do not enable Code Mode for Haiku 5.5 helpers without a separate quality test; the Haiku 4.5 result elsewhere was much worse, though that is a different model and harness. Keep Haiku sub-job prompts at or under 100,000 tokens or price them at the higher tier.
- Prefer narrow, testable round-trip removals: inject known starting facts through a skill's !`command` lines, and return a short check result through a PostToolUse or PostToolBatch hook after edits. Keep the output small because it is re-read on every later request, and give each its own off switch.
- Do not build the plan on API programmatic tool calling inside Claude Code, and do not depend on the third-party codemode plugin. A custom batching MCP server would add tool definitions and bypass built-in tool semantics, so treat it as unproven.

*As of: 2026-12-26; official docs as fetched that day; Claude Code changelog up to 2.1.354 (2026-12-21)*

**Sources**
- [Run tool calls from code with Code Mode - Claude Code Docs](https://code.claude.com/docs/en/code-mode) (official-docs) -- "Code Mode is experimental and off by default. It may change or be removed in any release."
- [Claude Code changelog](https://code.claude.com/docs/en/changelog) (official-docs) -- "Fixed Code Mode sessions in the Agent SDK and `claude -p` sometimes losing Claude's last reply on resume after being stopped while a script was running"
- [Environment variables - Claude Code Docs](https://code.claude.com/docs/en/env-vars) (official-docs) -- "Set to `1` to start sessions in Code Mode, an experimental feature. Set to `0` to keep it off"
- [Hooks reference - Claude Code Docs](https://code.claude.com/docs/en/hooks) (official-docs) -- "Runs once after every tool call in a batch has resolved, before Claude Code sends the next request to the model."
- [Extend Claude with skills - Claude Code Docs](https://code.claude.com/docs/en/skills) (official-docs) -- "syntax runs shell commands before the skill content is sent to Claude"
- [Track cost and usage - Claude Code Docs (Agent SDK)](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "When Claude uses tools in parallel, multiple messages share the same `id` with identical usage data."
- [Programmatic tool calling - Claude Platform Docs](https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling) (official-docs) -- "reduced billed input tokens by roughly 38 percent with no change in task accuracy"
- [Parallel tool use - Claude Platform Docs](https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use) (official-docs) -- "By default, Claude may call multiple tools in a single response."
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Cache hits and refreshes on Claude Opus 5.6, Claude Opus 5.5, Claude Sonnet 5.6, and Claude Sonnet 5.5 are priced at 0.05x the base input price."
- [Code execution with MCP (Anthropic Engineering)](https://www.anthropic.com/engineering/code-execution-with-mcp) (article) -- "This reduces the token usage from 150,000 tokens to 2,000 tokens—a time and cost saving of 98.7%."
- [anthropics/claude-code issue #96410: Programmatic tool calling for Claude Code's built-in tools](https://github.com/anthropics/claude-code/issues/96410) (forum) -- "every step whose input depends on an earlier result costs a full model round trip"
- [anthropics/claude-code issue #33761: support programmatic tool calling](https://github.com/anthropics/claude-code/issues/33761) (forum) -- "Closing for now — inactive for too long"
- [System Optimizations for Cost-Efficient Agent Harnesses (arXiv:2611.12122)](https://arxiv.org/html/2611.12122) (paper) -- "Tool call batching removes 19% of the steps (32.0 to 26.0)."
- [Code-only tool-surface ablation for coding agents (arXiv:2607.10569)](https://arxiv.org/html/2607.10569v1) (paper) -- "the headline cost signal lives in cache-adjusted cost — not pass rate"
- [Six Pitfalls in Measuring the Cost of Coding Agents: Evidence from a Cross-provider Study of Code Mode (arXiv:2612.15434)](https://arxiv.org/html/2612.15434v1) (paper) -- "Token volume is not cost"
- [TurnCost: Turns, Not Observations: Cache-Aware Loop Engineering for Coding Agents (arXiv:2610.15093)](https://arxiv.org/html/2610.15093) (paper) -- "turn count explains 84% of the variance in log trajectory cost, compared with 4% for mean observation size"
- [Analyzing and Mitigating Cost-Inefficient Behaviors in Coding Agents (arXiv:2609.30725)](https://arxiv.org/html/2609.30725) (paper) -- "re-executing identical tests without an updated workspace"
- [Claude Code's Code Mode, Tested: 29% Fewer Tokens, Twice the Time (AgentsRoom)](https://agentsroom.dev/blog/claude-code-code-mode-tested) (article) -- "Code Mode makes Claude write JavaScript that calls its tools, instead of asking for each tool call one by one."
- [I turned on Claude Code's experimental Code Mode. Token reads dropped by half (DEV Community)](https://dev.to/paste_ready_engineer/i-turned-on-claude-codes-experimental-code-mode-token-reads-dropped-by-half-104c) (article) -- "only works in the terminal, with claude -p, and in Agent SDK apps for now"
- [ejklock/claude-code-mode README](https://github.com/ejklock/claude-code-mode/blob/main/README.md) (repo) -- "This plugin makes it native to Claude Code."
- [I benchmarked Claude Code six ways (BAUER)](https://www.kasiabauer.pl/blog/claude-code-token-efficiency-benchmark) (article) -- "Sonnet batching vs baseline: 34 vs 22 turns; Opus batching vs baseline: 27 vs 29 turns; pass 7/7 in all"


### Choosing the model by difficulty
*How well can the difficulty of a coding job or step be judged beforehand, and what do routing and try-cheap-first schemes save per solved job once wrong choices are counted?*

Before a run, difficulty can be judged only roughly: about 0.79 AUROC (a ranking score where 0.5 is chance) for whether a benchmark task gets solved from its text, but only about 0.48-0.62 for the routing question of where a cheaper model will be good enough. The best same-model figure I found is Anthropic's after-the-fact calculation for Opus 5.5 (low effort, failures re-run at high): about 20% cheaper per solved task than the default medium and about 42% cheaper than high, using the benchmark's own tests as a perfect failure signal. Nothing I opened supports 75% from choosing the model by difficulty with equal quality on ordinary projects. Treat it as a smaller lever, test effort before model switching, and do not build an up-front difficulty router without paired evidence.

**Key findings**
- Difficulty from task text (Agent Psychometrics, arXiv 2604.00594v2, July 2026): pass/fail on unseen SWE-bench Verified tasks reaches AUROC 0.755 with embeddings and 0.786 with LLM-judge features from the problem statement alone. This is between-task benchmark difficulty, not the choice between two models.
- Routing-relevant prediction is much weaker (SWE-Router, arXiv 2607.00053, June 2026). On SWE-bench Verified, routers reading only the prompt scored AUROC 0.48-0.62. Running 1-4 cheap turns first gave 0.59-0.62, with better cost-quality curves. The escalated run also pays for the cheap turns.
- A predictor that sees only the task cannot say which run of that task will fail: within-task AUROC is 0.500 (arXiv 2610.05572, Oct 2026; 134 assistant tasks, not coding only). Pooled scores as high as 0.945 came from a difficulty oracle that was still at chance within a task.
- Cost is hard to predict too (arXiv 2604.22750v3, SWE-bench Verified). Human difficulty ratings correlate with tokens at Kendall tau-b 0.32. Models' own token estimates correlate at no more than about 0.39 and run low. Repeat runs of one task differ about 2x on average between cheapest and dearest, and up to 30x.
- Effort escalation (Anthropic docs, Opus 5.5, SWE-bench Pro subset): low with failures re-run at high gives about 97% solved at about $0.17 per task. Everything at high gives 95.3% at $0.29. Default medium gives 92.8% at about $0.21.
- Calculated from those figures, cost per solved task is 0.17/0.97 = $0.175 for escalation, 0.21/0.928 = $0.226 for medium and 0.29/0.953 = $0.304 for high. The saving is about 23% against medium (about 20% using Anthropic's rounded $0.22) and 42% against high. The policy was computed task by task from recorded runs, and the failure signal was the benchmark's own tests.
- Haiku helpers under an Opus 5.5 orchestrator (Anthropic, 134 coding tasks): cost per attempt fell from $4.78 to $3.27 (-32%) and pass rate from 72.1% to 67.9% (-4.2 points, 95% interval 1.3-7.1). Calculated per pass: $6.63 to $4.82 (-27%). Anthropic found this no better than simply choosing an effort level.
- The cost-per-passed metric can reward worse work. In the same table, Opus at low effort costs $1.84/0.630 = $2.92 per pass against $6.63 at medium (-56%), while passing 9 points fewer jobs (calculated).
- Sonnet helpers did better on a different task type (internal defect search larger than one context window). Opus 5.5 with Sonnet 5.5 helpers scored F1 0.831 at $139, against 0.827 at $200 for Opus alone at medium (-31%). Haiku helpers scored 0.677 at $47. Anthropic reports that for work fitting in one context, the single model at lower effort came out ahead on earlier models.
- Escalate-on-timeout-or-failed-tests (arXiv 2611.24324; open-weight GLM 30B then 355B; SWE-bench Verified) cut GPU-hours 16.4% at 73.4% solved, against 71.2% for always-large. A perfect router would have cut 17.9%. Mean time per task rose from 41.6 to 84.5 minutes. These are GPU-hours, not token prices.
- A general (not coding-agent) routing benchmark, LLMRouterBench (Jan 2026; 33 models, 21 datasets), found that several recent routers, including commercial ones, do not reliably beat always using the best single model.
- Test-based failure signals overstate success. In SWE-bench Verified, 7.8% of patches that passed validation failed the developers' own test suite, and reported resolution rates were inflated by 6.2 points (arXiv 2503.15223v2). Ordinary projects with thinner tests are likely worse (guess).
- Official prices per million tokens (input/output/5-minute write/cache read): Opus 5.6 $4/$20/$5/$0.20. Sonnet 5.6 $2/$10/$2.50/$0.10. Haiku 5.5 up to 100k $0.10/$0.50/$0.125/$0.01, and over 100k $0.50/$2.50/$0.625/$0.05.
- Calculated at equal token counts: Sonnet 5.6 costs 0.5x Opus 5.6 on those four items, so moving work to it can save at most 50% of the moved spend. Haiku costs 1/40 (cache reads 1/20) up to 100k, but 1/8 (cache reads 1/4) above 100k.
- Calculated break-even for try-cheap-first: saving = a - r, where a is the share of cheap attempts correctly accepted and r is cheap attempt plus check cost divided by one strong run. This assumes a perfect check and rescue runs costing an average strong run, both optimistic. A 75% saving needs a >= 0.75 + r, which is impossible with Sonnet at r about 0.5. With Haiku it needs at least about 78% accepted below 100k (r = 0.025) or 88% above (r = 0.125), assuming equal token counts.
- Haiku 5.5 trails on hard agentic coding (Anthropic, Oct 7 2026): Terminal-Bench 4.0 39.2% against 70.6% for Sonnet 5.5, and FrontierCode 1.1 Main 46.4% against 52.1% (Sonnet at xhigh). Anthropic says Sonnet 5.5 and Opus 5.5 remain better for complex agentic coding.
- Switching models in Claude Code recomputes the whole request with no cache hits. Calculated at 100k tokens of history: moving Opus to Sonnet writes 100k at $2.50/M = $0.25 instead of a $0.02 Opus read. Read savings alone ($0.01 per later request) repay the extra $0.23 only after about 23 requests; output savings shorten this.
- Changing effort keeps the cache in Claude Code on Opus 5.5 and later, Sonnet 5.5 and later and Haiku 5.5 with an API key or subscription. Exceptions include HIPAA setups and disabled experimental betas; some cloud providers need v2.1.347 or later. At raw API level, Anthropic says changing top-level effort invalidates the cache.
- Claude Code subagent model order: per-call `model` parameter, then the definition's `model`, then `CLAUDE_CODE_SUBAGENT_MODEL`, then the parent's model. The environment variable therefore does not override the first two. Built-in Explore uses the parent's model (Opus under a Fable parent on subscription or API); a custom `Explore` with `model: haiku` overrides it. Definitions and skills can also set `effort`.
- The main conversation is not easy to route automatically. A skill's `model` applies when the user types /name; when Claude runs the skill, the session keeps its model. `UserPromptSubmit` can block or add context but not replace the prompt. I saw no hook that sets the session model: `PreModelSwitch` only gates a switch.
- A `PreToolUse` hook's `updatedInput` replaces a tool's whole input, and the Agent tool has a `model` input. That a hook can reroute a helper's model this way was not confirmed in the text I read [uncertain].
- The advisor tool (cheap main model, strong adviser) is deprecated in Claude Code. It turns off on January 5, 2027 for subscriptions and Console accounts, ten days from today, unless an environment variable re-enables it. Its own reading of the transcript is not cached.
- None of the six supplied paper leads is used here: they are not direct evidence on choosing models by difficulty for whole coding jobs. CodeRescue (arXiv 2607.19338) looks relevant but was withdrawn by its authors, so its figures should not be used.

**Recommendations**
- Verdicts for this item alone (a judgement, not a measurement) [uncertain]: 30% is possible but unproven, 50% is not shown, and 75% is not reachable with equal quality. The quality risk is wrong accepts by weak checks at any level, and it grows as more work moves to Haiku.
- Put effort before model choice. First test a lower effort on the same model, then low effort with escalation on a real failure signal. It keeps the cache in Claude Code and has the best measured figure. The saving depends heavily on the baseline: the default for Opus 5.6 is medium, so do not quote the figure measured against high.
- Make every multi-model idea beat the single model's whole effort curve, and the next model down running alone, not just the default setting. Anthropic's Haiku-helper result fails this bar.
- Define 'done right' with two numbers: cost of all attempts divided by passing jobs, and a pre-set floor on pass rate (or a rule that every failed job is rescued and its cost counted). The ratio alone can look much better while more jobs fail.
- Drop an up-front difficulty classifier as a first step. If one is tested, score it on 'cheap fails where strong passes', not on general difficulty. Records from one model cannot show what another would have done, so this needs paid paired runs with repeats; state that as the exception to free-tests-first.
- Run a free kill test first. From stored records, take the spend in jobs or sub-steps that could plausibly move to a cheaper model, multiply by (1 - price ratio), and subtract the re-cache cost and expected rescues. If this upper bound is under the target, drop the idea without paying.
- Allow escalation only where a check exists (tests, build, type check). Where a project has none, keep the strong model. Count check and rescue cost, and audit a blind sample of accepted cheap work to measure false accepts.
- Route by delegating bounded, checkable sub-jobs to helpers instead of switching the main session's model mid-job. Candidate off switches: remove the plugin's agent definition or skill, or disable the hook.
- If Haiku is used, price each request against the 100k threshold. Test whether the subagent `autoCompactWindow` setting (seemingly 100000 at the lowest [uncertain]) keeps helpers under it, and count the compaction cost and any quality loss.
- Make the first task of any hook-based routing step a free or near-free local check that the helper's `resolvedModel` actually changes, and that `availableModels` or the user's settings are respected.
- Do not rely on the advisor tool, and do not re-enable it through the deprecation override as part of the build.

*As of: 2026-12-26. Claude pricing and Claude Code docs as opened on this date; Anthropic effort runs dated September 2026; Haiku 5.5 announcement dated October 7, 2026; papers March 2025 to November 2026. Anthropic's measurements are on 5.5 models; I found none for Opus 5.6 or Sonnet 5.6 in the parts read.*

**Sources**
- [Pricing - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/pricing) (official-docs) -- "Claude Haiku 5.5 (for prompts over 100,000 tokens) | $0.50 / MTok | $0.625 / MTok | $1 / MTok | $0.05 / MTok | $2.50 / MTok"
- [Optimizing for cost and intelligence - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence) (official-docs) -- "First, you need a failure signal (here, the benchmark's own tests); a checker that passes bad work lets those failures through."
- [How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching) (official-docs) -- "Each model has its own cache. Switching with /model means the next request reads the entire conversation history with no cache hits"
- [Create custom subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents) (official-docs) -- "When more than one source sets a model, Claude Code uses the first in this order"
- [Extend Claude with skills - Claude Code Docs](https://code.claude.com/docs/en/skills) (official-docs) -- "When Claude runs the skill, the session keeps its model."
- [Hooks reference - Claude Code Docs](https://code.claude.com/docs/en/hooks) (official-docs) -- "updatedInput replaces the tool's arguments before it runs; it replaces the entire input object (reader's rendering)"
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config) (official-docs) -- "medium: Fable 5.2, Opus 5.5 and later, Sonnet 5.5 and later, and Haiku 5.5"
- [Escalate hard decisions with the advisor tool - Claude Code Docs](https://code.claude.com/docs/en/advisor) (official-docs) -- "The advisor in Claude Code is deprecated and turns off on these dates"
- [Introducing Claude Haiku 5.5](https://www.anthropic.com/claude-haiku-5-5) (official-docs) -- "Terminal-Bench 4.0: Haiku 5.5 39.2%, Sonnet 5.5 70.6% (from the benchmark table)"
- [SWE-Router: Routing in Multi-turn Agentic Software Engineering Tasks](https://arxiv.org/html/2607.00053) (paper) -- "Table 2 (paraphrase): on SWE-bench Verified, prompt-only and embedding routers AUROC 0.477-0.620; SWE-Router K=1..4 0.586-0.617"
- [Agent Psychometrics: Task-Level Performance Prediction in Agentic Coding Benchmarks](https://arxiv.org/html/2604.00594v2) (paper) -- "Table 10 (paraphrase): SWE-bench Verified AUC 0.786 problem statement only, 0.845 with solution"
- [Disentangling Task Difficulty from Run-Level Failure in Agent Failure Prediction](https://arxiv.org/html/2610.05572v1) (paper) -- "Predictors that never observe the current run can score high on pooled AUROC (up to 0.945) while staying at chance within a task (paraphrase of abstract)"
- [How Do AI Agents Spend Your Money? Analyzing and Predicting Token Consumption in Agentic Coding Tasks](https://arxiv.org/html/2604.22750v3) (paper) -- "Kendall tau-b = 0.32 between expert difficulty rating and token consumption; models systematically underestimate usage (paraphrase)"
- [Reducing Inference Cost of Coding Agents with Timeout Cascades](https://arxiv.org/html/2611.24324v1) (paper) -- "Results (paraphrase): always-strong 71.2%, 2585 GPU-hours; 120-min cascade 73.4%, 2160; oracle router 73.4%, 2122"
- [LLMRouterBench: A Massive Benchmark and Unified Framework for LLM Routing](https://arxiv.org/abs/2601.07206) (paper) -- "Several recent approaches, including commercial routers, don't reliably beat a simple baseline (paraphrase of abstract)"
- [Are "Solved Issues" in SWE-bench Really Solved Correctly? An Empirical Study](https://arxiv.org/abs/2503.15223) (paper) -- "7.8% of patches pass SWE-bench's validation but fail the developers' test suite"
- [CodeRescue: Budget-Calibrated Recovery Routing for Coding Agents (withdrawn)](https://arxiv.org/abs/2607.19338) (paper) -- "Withdrawn by the authors: submitted before the company's internal review was complete (paraphrase)"


### Showing 'cheaper and no worse' with few paid runs
*How many jobs and repeats are needed to show a given cost saving and no loss of quality, given how much agent runs vary from one to the next?*

No source gives a universal run count, so these figures are my own normal-approximation calculations from published run-to-run noise plus guessed task-level values [uncertain]. About 30 paired jobs (60 runs) can show a true 30% saving per job done right against zero; showing that a threshold such as 75% is exceeded when the true saving is 80% takes about 75 pairs (150 runs) [uncertain]. Quality is the harder half: at 20% pass/fail disagreement between versions, 'no more than 10 points worse' needs about 124 pairs and '5 points' about 495, while zero old-pass/new-fail cases in 30 pairs bounds regressions at about 10% [uncertain]. The plan should state up front which margin it can afford, spend runs on more distinct jobs rather than repeats, and never read a small screen as proof of 'no worse'.

**Key findings**
- MEASURED BY OTHERS: arXiv 2604.22750 (SWE-bench Verified, OpenHands, 4 runs per task) reports median run-to-run CV for input/output tokens of 0.34/0.31 on Opus 5 and 0.34/0.29 on Sonnet 5, and a median max/min dollar ratio of 2.11x for Opus 5 on the same task. It reports median per-task log SD of 0.23 across its 12 models. None of this is Opus 5.6 in Claude Code.
- MEASURED BY OTHERS: arXiv 2608.25399 (15 repeats per cell, 2,700 runs) reports a median within-cell geometric SD of 1.34 in spend, which I convert to a log SD of about 0.29. It also reports that prompt changes did not alter run-to-run variance.
- METHOD (Miller, arXiv 2411.00640): n = (z_alpha + z_beta)^2 x (omega^2 + sigma_A^2/K_A + sigma_B^2/K_B) / delta^2 for paired comparisons with K runs per task. He recommends question-level paired differences, clustered standard errors for grouped tasks, and a power analysis before running.
- ASSUMPTIONS for the sums below [uncertain]: one-sided alpha 0.05 and 80% power, so (1.645+0.842)^2 = 6.18; run-noise log SD sigma = 0.35 (rounded up from the published 0.23-0.34); between-task SD of the saving tau = 0.20 (pure guess); K = 1. Per-pair variance v = 0.20^2 + 2x0.35^2 = 0.285. Pairs J = 6.18 x v / delta^2, where delta = ln((1-threshold)/(1-true saving)).
- CALCULATED, mean cost only, against zero saving [uncertain]: true 9% needs J = 198; 30% needs 14; 50% needs 4. The normal approximation is too optimistic for J below about 20.
- CALCULATED, showing that a threshold is exceeded, mean cost only [uncertain]: true 40% vs threshold 30% needs J = 75; 60% vs 50% needs 36; 80% vs 75% needs 36; 85% vs 75% needs 7; 75% vs 50% needs 4. A true saving exactly at the threshold can never be shown to exceed it.
- CALCULATED, per job DONE RIGHT [uncertain]: cost per pass also carries pass-rate noise. With pass rate p = 0.8 and discordance p_d = 0.2 (both guesses), and ignoring cost/pass correlation (delta-method approximation), v = 0.285 + 0.2/0.8^2 = 0.60. Then 30% vs zero needs J = 30; 50% vs zero needs 8; 80% vs threshold 75% or 60% vs 50% needs 75; 40% vs 30% needs 156.
- CALCULATED, smallest saving detectable against zero, mean cost only [uncertain]: 1 - exp(-2.487 x sqrt(0.285/J)) gives about 34% at J = 10, 26% at 20, 22% at 30 and 17% at 50. Per job done right at J = 30 it is about 30%.
- CALCULATED, quality non-inferiority, pass/fail, paired, true difference zero [uncertain]: J = 6.18 x p_d / margin^2. At p_d = 0.1, margins of 5/10/15/20 points need 248/62/28/16 pairs; at p_d = 0.2 they need 495/124/55/31. If the new version is truly slightly worse, J rises sharply. One-sided alpha 0.025 multiplies J by about 1.27.
- CALCULATED, zero observed old-pass/new-fail pairs: the exact 95% upper bound is 1 - 0.05^(1/n): 25.9% at n = 10, 22.1% at 12, 9.5% at 30, 4.9% at 60 (the rule of three gives about 3/n). This assumes independent, representative jobs and n fixed in advance.
- CALCULATED, the PLAN.md cheap-reader result (3/12 vs 6/12, taken from the brief; I did not see the design): Fisher's exact two-sided p is about 0.40 if the arms are independent. If paired and the net 3 are the only disagreements, exact McNemar p = 0.25. It is a warning sign, not proof the cheap reader is worse, and certainly not evidence that it is no worse.
- The pilot's 0-9% saving (from the brief; pilot size and design unknown to me): under the noise assumptions above, telling 9% from zero needs about 200 paired jobs, so a small pilot of live runs cannot separate it from noise [uncertain]. This does not apply if the figure came from deterministic recomputation on stored records.
- Repeats versus tasks: with a fixed total number of runs, variance is omega^2/n + sigma^2/(nK), so more distinct tasks is never worse than more repeats (calculated from Miller's formula). Repeats help only the run-noise part, but some are needed to see how much of a difference is noise.
- arXiv 2602.07150 reports about 9 whole-benchmark runs per agent to detect a 2-point pass@1 change on a 500-task benchmark. That counts run noise on a fixed task set (about 4,500 task runs per agent) and does not show generalisation to other projects.
- Claude Code docs (read 2026-12-26): `claude -p --output-format json` returns total_cost_usd and a per-model breakdown. total_cost_usd and modelUsage include subagents, while `usage` excludes them. The dollar figures are client-side estimates from a bundled price table and can differ from the bill.
- Claude Code docs: `--max-budget-usd` (print mode) stops a run at an estimated spend, counts subagent spend, and can be overshot. Background subagents stopped at the default 10-minute wait cap can be missing from the reported cost.
- Claude Code docs: `--bare` does not run hooks, including hooks from a plugin passed by flag, so it must not be used to test a hook-based step. It also requires API-key or cloud-provider auth.
- Prompt cache entries can be read by later requests with an identical prefix in the same organisation and workspace; the default lifetime is 5 minutes, refreshed on use. The order and spacing of test runs can therefore change their cost.
- Anthropic (2026-02-05) found a 6-point gap between the least and most resourced setups on Terminal-Bench 2.0, so both arms need identical machines, limits and run windows.
- Candidate papers: none of the six supplied leads addresses sample size or run-to-run variance for this question (judged from their titles and abstract excerpts; I did not open them).

**Recommendations**
- Define the metric before any run: ratio = (all cost in new arm / jobs passed in new arm) divided by the same for the old arm, including failed, capped and timed-out attempts, helpers, checks and repairs. Get the interval by bootstrap that resamples whole tasks (keeping both arms and all repeats together), clustered by repository if several jobs share one.
- Run a free step first: recompute cost on stored transcripts wherever the change is pure arithmetic (price, model swap on identical tokens, removed start text). Label the result a counterfactual: it has no run noise but says nothing about changed behaviour or quality.
- Use paired jobs: same task, same repository snapshot, same machine and limits, run close in time, arm order randomised. Price cache reads and writes the same way for both arms, or keep the arms' prefixes from warming each other, so that run order cannot create a saving.
- Screen, then confirm [uncertain, thresholds are judgement]: about 12 paired jobs that may only REJECT a step (for example two or more old-pass/new-fail cases, or a measured saving far below the step's target); then confirm survivors on fresh tasks with n fixed in advance. Never stop early because the result looks good.
- For confirmation, plan on at least 30 paired jobs with 1 run each per arm (60 runs). This supports only 'a saving of roughly 30% or more is real' and, with zero regressions, 'regressions are at most about 10% at 95% one-sided' [uncertain].
- To claim a threshold (30/50/75%), plan about 75 pairs (150 runs) with a true saving about 5-10 points above it, or state that the threshold is untestable at that budget. Combine stacked steps and test the final bundle once rather than proving each small step separately; small steps under about 20% cannot be proved live at these sample sizes [uncertain].
- State the quality margin in points and the job count together in every paid test. Do not write 'no worse' for a result that only fails to find a difference; write 'no more than X points worse' using the interval's bound. A 5-point claim (about 250-500 pairs) should be listed as unaffordable unless the budget covers it.
- Replace the guessed sigma, tau, p and p_d with measured values: estimate sigma from stored repeats of the same job or a small A/A run (e.g. 8 jobs x 3 repeats of the unchanged setup [uncertain]), then recompute J with the formulas above. An A/A run should show no saving; if it does, the harness is biased.
- Set the spending cap as 2 x J x K x per-run `--max-budget-usd`, with headroom. Count a capped run as a failed job with its cost included, and do not quietly drop or rerun it. The per-run price must come from the repository's records; I have not estimated it.
- Judge quality mainly by hidden tests or checks written before the runs, applied identically to both arms. If a model or person must judge, strip version identifiers, logs, cost and model names, randomise order, and calibrate the judge against human verdicts.
- Price every request with the plan's own table, including the Haiku 5.5 tier above 100,000 tokens. Aggregate modelUsage cannot show which requests crossed the tier, and per-step output_tokens in the stream is a placeholder, so make checking per-request records (including subagents) the first task; treat it as unproven until then [uncertain].
- For the running whole-job test, report the number of pairs, the interval, and the old-pass/new-fail count before classing it as clear, small or none. 'None' with few pairs means 'not detectable', not 'no saving'.

*As of: 2026-12-26 (Claude Code docs as read that day; variance data from 2026 arXiv papers on earlier models; method paper from 2024)*

**Sources**
- [How Do AI Agents Spend Your Money? Analyzing and Predicting Token Consumption in Agentic Coding Tasks (arXiv 2604.22750)](https://arxiv.org/html/2604.22750) (paper) -- "the most expensive successful run typically doubles the token cost of the least expensive one"
- [Can your AI agent be cheaper? Effects of task specifications on token spend in agentic coding tasks (arXiv 2608.25399)](https://arxiv.org/html/2608.25399v1) (paper) -- "run-to-run variance remains unaffected by any prompt changes"
- [Adding Error Bars to Evals: A Statistical Approach to Language Model Evaluations (Miller, arXiv 2411.00640)](https://arxiv.org/html/2411.00640v1) (paper) -- "We therefore recommend using the paired version of the standard error estimate wherever practicable."
- [On Randomness in Agentic Evals (arXiv 2602.07150)](https://arxiv.org/html/2602.07150v2) (paper) -- "standard deviations exceeding 1.5 percentage points even at temperature 0"
- [Identical Runs, Different Results: Benchmarking AI Coding Agents on Open-Weight Models (arXiv 2609.33812)](https://arxiv.org/html/2609.33812v1) (paper) -- "Identical runs of one pairing varied more than the pairings differed from one another."
- [Anthropic Engineering: Quantifying infrastructure noise in agentic coding evals](https://www.anthropic.com/engineering/infrastructure-noise) (article) -- "running at multiple times and on multiple days would help average out the noise"
- [Anthropic Engineering: Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) (article) -- "Because model outputs vary between runs, we run multiple trials to produce more consistent results."
- [Claude Code docs: Run Claude Code programmatically](https://code.claude.com/docs/en/headless) (official-docs) -- "the response payload includes `total_cost_usd` and a per-model cost breakdown"
- [Claude Code docs: CLI reference](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "Spend can pass the cap, so leave headroom"
- [Claude Code docs: Track cost and usage](https://code.claude.com/docs/en/agent-sdk/cost-tracking) (official-docs) -- "The `total_cost_usd` and `costUSD` fields are client-side estimates, not authoritative billing data."
- [Claude API docs: Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) (official-docs) -- "Each cache hit refreshes the entry's lifetime at no extra charge."
- [Wikipedia: Rule of three (statistics)](https://en.wikipedia.org/wiki/Rule_of_three_(statistics)) (other) -- "if a certain event did not occur in a sample with n subjects, the interval from 0 to 3/n is a 95% confidence interval"

## Documentation sources

- [Hooks reference - Claude Code Docs](https://code.claude.com/docs/en/hooks)
- [Automate actions with hooks (guide) - Claude Code Docs](https://code.claude.com/docs/en/hooks-guide)
- [How Claude Code uses prompt caching - Claude Code Docs](https://code.claude.com/docs/en/prompt-caching)
- [Manage costs effectively - Claude Code Docs](https://code.claude.com/docs/en/costs)
- [Add components to a plugin - Claude Code Docs](https://code.claude.com/docs/en/plugins/components)
- [Settings reference - Claude Code Docs](https://code.claude.com/docs/en/settings-reference)
- [Advanced setup - Claude Code Docs](https://code.claude.com/docs/en/setup)
- [Create custom subagents - Claude Code Docs](https://code.claude.com/docs/en/sub-agents)
- [Claude Code changelog](https://code.claude.com/docs/en/changelog)
- [Model configuration - Claude Code Docs](https://code.claude.com/docs/en/model-config)
- [Track cost and usage - Agent SDK](https://code.claude.com/docs/en/agent-sdk/cost-tracking)
- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless)
- [Monitoring usage - Claude Code Docs](https://code.claude.com/docs/en/monitoring-usage)
- [Explore the context window](https://code.claude.com/docs/en/context-window)
- [Pricing - Claude API Docs](https://platform.claude.com/docs/en/about-claude/pricing)
- [Prompt caching - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- [Claude Platform release notes](https://platform.claude.com/docs/en/release-notes/overview)
- [Cache diagnostics](https://platform.claude.com/docs/en/build-with-claude/cache-diagnostics)
- [Prefix checks on thinking blocks](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks)
- [Environment variables - Claude Code](https://code.claude.com/docs/en/env-vars)
- [Customize your status line - Claude Code](https://code.claude.com/docs/en/statusline)
- [Thinking pricing - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/thinking/pricing)
- [Token counting - Claude Platform Docs](https://platform.claude.com/docs/en/build-with-claude/token-counting)
- [Claude Opus 5.6 migration guide](https://platform.claude.com/docs/en/models/opus-5-6/migration-guide)
- [Claude Haiku 5.5 migration guide](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide)
- [Optimizing for cost and intelligence - Claude Platform Docs](https://platform.claude.com/docs/en/about-claude/models/optimizing-for-cost-and-intelligence)
- [Settings files and precedence](https://code.claude.com/docs/en/settings)
- [CLI reference](https://code.claude.com/docs/en/cli-reference)
- [Test plugins with evals](https://code.claude.com/docs/en/plugin-evals)
- [Permission modes](https://code.claude.com/docs/en/permission-modes)
- [Migrate to Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/migration-guide)
- [Tools reference - Claude Code Docs](https://code.claude.com/docs/en/tools-reference)
- [Plugin commands reference](https://code.claude.com/docs/en/plugins/cli-reference)
- [Escalate hard decisions with the advisor tool](https://code.claude.com/docs/en/advisor)
- [Plugins overview](https://code.claude.com/docs/en/plugins)
- [Plugin manifest reference](https://code.claude.com/docs/en/plugins-reference)
- [Install and manage plugins](https://code.claude.com/docs/en/plugins/install)
- [Plugin loading reference](https://code.claude.com/docs/en/plugins/loading)
- [Measure plugin cost and usage](https://code.claude.com/docs/en/plugins/measure)
- [Mods overview](https://code.claude.com/docs/en/plugins/mods/overview)
- [React to events with a mod](https://code.claude.com/docs/en/plugins/mods/events)
- [Mods reference](https://code.claude.com/docs/en/plugins/mods/reference)
- [Troubleshoot plugins](https://code.claude.com/docs/en/plugins/troubleshooting)
- [Claude Code docs: Connect Claude Code to tools via MCP](https://code.claude.com/docs/en/mcp)
- [Claude Code docs: Run tool calls from code with Code Mode](https://code.claude.com/docs/en/code-mode)
- [Model Context Protocol: Versioning](https://modelcontextprotocol.io/specification/versioning)
- [Model Context Protocol: Deprecated Features](https://modelcontextprotocol.io/specification/2026-07-28/deprecated)
- [Claude Code docs: Extend Claude with skills](https://code.claude.com/docs/en/skills)
- [Claude Code docs: Manage costs effectively](https://code.claude.com/docs/en/costs.md)
- [Claude Code docs: How Claude Code uses prompt caching](https://code.claude.com/docs/en/prompt-caching.md)
- [Claude Code docs: Explore the context window](https://code.claude.com/docs/en/context-window.md)
- [Claude Code docs: Monitoring usage](https://code.claude.com/docs/en/monitoring-usage.md)
- [Claude docs: Thinking](https://platform.claude.com/docs/en/build-with-claude/thinking)
- [Claude docs: Thinking context and caching](https://platform.claude.com/docs/en/build-with-claude/thinking/reference/context-and-caching)
- [Claude docs: Adaptive thinking](https://platform.claude.com/docs/en/build-with-claude/thinking/adaptive)
- [Configure permissions](https://code.claude.com/docs/en/permissions)
- [Output styles](https://code.claude.com/docs/en/output-styles)
- [Use the mods API](https://code.claude.com/docs/en/plugins/mods/api)
- [Manage mods for your organization](https://code.claude.com/docs/en/plugins/mods/admin)
- [Advisor tool - Claude Platform Docs (first 100,000 characters read)](https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool)
- [Context editing (Claude API docs)](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works)
- [Claude Code docs: Best practices](https://code.claude.com/docs/en/best-practices)
- [Programmatic tool calling - Claude Platform Docs](https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling)
- [Parallel tool use - Claude Platform Docs](https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use)
- [Introducing Claude Haiku 5.5](https://www.anthropic.com/claude-haiku-5-5)

## Academic literature

- **Hybrid LLM: Cost-Efficient and Quality-Aware Query Routing** (2024), cited 811x -- [link](https://doi.org/10.48550/arxiv.2404.14618) / [PDF](https://proceedings.iclr.cc/paper_files/paper/2024/file/b47d93c99fa22ac0b377578af0a1f63a-Paper-Conference.pdf) _(via openalex)_
- **SWE-smith: Scaling Data for Software Engineering Agents** (2025), cited 624x -- [link](https://doi.org/10.52202/085713-3239) / [PDF](https://proceedings.neurips.cc/paper_files/paper/2025/file/8b86cf5ace600c48fd188efbb8dedec8-Paper-Datasets_and_Benchmarks_Track.pdf) _(via openalex)_
- **A Unified Approach to Routing and Cascading for LLMs** (2025), cited 176x -- [link](https://doi.org/10.48550/arxiv.2410.10347) / [PDF](https://raw.githubusercontent.com/mlresearch/v267/main/assets/dekoninck25a/dekoninck25a.pdf) _(via openalex)_
- **Understanding Software Engineering Agents: A Study of Thought-Action-Result Trajectories** (2025), cited 165x -- [link](https://doi.org/10.1109/ase63991.2025.00234) / [PDF](https://arxiv.org/pdf/2506.18824) _(via openalex)_
- **The Complexity Trap: Simple Observation Masking Is as Efficient as LLM Summarization for Agent Context Management** (2025), cited 146x -- [link](https://doi.org/10.48550/arxiv.2508.21433) / [PDF](https://arxiv.org/pdf/2508.21433) _(via openalex)_
- **SWE-Pruner: Self-Adaptive Context Pruning for Coding Agents** (2026), cited 89x -- [link](https://doi.org/10.48550/arxiv.2601.16746) / [PDF](https://arxiv.org/pdf/2601.16746) _(via openalex)_
- **D-CIPHER: Dynamic Collaborative Intelligent Multi-Agent System with Planner and Heterogeneous Executors for Offensive Security** (2025), cited 46x -- [link](https://doi.org/10.48550/arxiv.2502.10931) / [PDF](https://arxiv.org/pdf/2502.10931) _(via openalex)_
- **UCCI: Calibrated Uncertainty for Cost-Optimal LLM Cascade Routing** (2026), cited 26x -- [link](https://doi.org/10.48550/arxiv.2605.18796) / [PDF](https://arxiv.org/pdf/2605.18796) _(via openalex)_

## Prior art

- [mrtnrocks/awesome-ai-coding-on-a-budget](https://github.com/mrtnrocks/awesome-ai-coding-on-a-budget) -- 3 stars, Shell, licence unknown. Coding on a budget. Free. Cheap.Curated list of open-source tools, free-tier strategies, and local runtimes for cost-efficient AI- assisted coding. Covers LLM model selection, API gateway routing, token compression (up to 90% reduction), MCP context servers, agent quality guardrails, self-hosted inf...
- [ZCDeng/Boris-Token-Slim](https://github.com/ZCDeng/Boris-Token-Slim) -- 0 stars, Python, licence MIT. Boris Cherny 9 模式 + Mnimiy 430h proxy 实测 + 7 实战坑 · 静态 audit + 解析原生 transcript 的回溯分析器（零 hook，纯 stdlib，可看历史所有 session 的 cost/cache/风险）· Audit Claude Code overhead with retrospective transcript analysis.
- [matt1398/claude-devtools](https://github.com/matt1398/claude-devtools) -- 4105 stars, TypeScript, licence MIT. The missing DevTools for Claude Code — inspect session logs, tool calls, token usage, subagents, and context window in a visual UI. Free, open source.

**Patterns worth reusing**

**Prior art review.** This rests on the supplied README and file excerpts only; I inspected no source code and ran nothing.

**Reuse**
- **ZCDeng/Boris-Token-Slim (MIT)**
  - Analyse stored transcripts in `~/.claude/projects/` with no hooks and standard-library code: cost, cache hit rate, re-read tokens, unused MCP servers. This suits free tests.
  - Make switch-off reversible: move files to a dated archive, never delete.
  - Pitfalls to check:
    - MCP servers can hide in project scope, or plugins can re-register them.
    - Skill changes may need a new session.
    - Enabled skill descriptions add to every session's start text.
- **matt1398/claude-devtools (MIT)**
  - Attribute tokens per turn (CLAUDE.md, skills, mentioned files, tool I/O, thinking, team overhead, user text).
  - Show subagent cost separately and account for compaction.
  - Test transcript parsing and noise classification with Vitest.
  - Its context categories are not your seven billing parts, so map them explicitly.
- **mrtnrocks/awesome-ai-coding-on-a-budget (licence unknown)**
  - Borrow only the idea of routing work across model tiers. Copy no code or text.

**Do not copy**
- Headline claims ("up to 90%", "73% waste"). The latter is second-hand, from one user's setup.
- Token shares as money shares. Opus cache reads cost 1/20 of fresh input.
- Fixed size thresholds as evidence of savings or preserved quality.
- Large percentage cuts to tiny items: one example saves about 2,000 tokens per session.
- Gateways, proxies, account rotation or grey-market routes. They risk breaking your privacy and limit rules.

**My additions, not from these repos (verify on your records)**
- Deduplicate usage by message ID.
- Take thinking cost from billed usage, not visible text.
- Source the cache-write price; your stated prices omit it.

_Only weak matches for "claude code token reduction hook tool output compression"; also tried "claude code token"._
_No repositories matched "coding agent architect editor two model workflow"; retried as "coding agent architect"._
_Only weak matches for "LLM router cost quality open source"; also tried "llm router cost"._
_Only weak matches for "claude code session transcript cost analysis"; also tried "claude code session"._
_No GitHub token (OSA_GITHUB_TOKEN or GITHUB_TOKEN) is set: unauthenticated GitHub limits apply and code search was not used._

## Open uncertainties

- Official documentation: Claude Code hooks: `key_findings`
- Official documentation: Claude Code hooks: `pitfalls`
- Official documentation: Claude Code subagents: `recommendations`
- Official documentation: Claude Code subagents: `pitfalls`
- Official documentation: Claude API prompt caching: `recommendations`
- Official documentation: Claude API prompt caching: `pitfalls`
- Official documentation: Claude API pricing: `recommendations`
- Official documentation: Claude API pricing: `api_surface`
- Official documentation: Claude API pricing: `pitfalls`
- Official documentation: Claude Code settings: `pitfalls`
- Official documentation: Claude Code headless mode and CLI flags: `recommendations`
- Official documentation: Claude Code headless mode and CLI flags: `pitfalls`
- Official documentation: Claude Code cost management: `api_surface`
- Official documentation: Claude Code cost management: `pitfalls`
- Official documentation: Claude Code plugins: `pitfalls`
- Official documentation: Claude Code MCP: `pitfalls`
- Official documentation: Claude Code skills: `pitfalls`
- Where the money of a coding-agent job goes: `summary`
- Where the money of a coding-agent job goes: `key_findings`
- What add-ons can really change in Claude Code: `key_findings`
- What add-ons can really change in Claude Code: `recommendations`
- Strong model plans and checks, cheap model writes: `recommendations`
- Keeping tool output out of the conversation: `summary`
- Keeping tool output out of the conversation: `key_findings`
- Keeping tool output out of the conversation: `recommendations`
- Fewer requests per job: `key_findings`
- Fewer requests per job: `recommendations`
- Choosing the model by difficulty: `key_findings`
- Choosing the model by difficulty: `recommendations`
- Showing 'cheaper and no worse' with few paid runs: `summary`
- Showing 'cheaper and no worse' with few paid runs: `key_findings`
- Showing 'cheaper and no worse' with few paid runs: `recommendations`

## Independent check

Researched by claude-code; checked by claude-code (claude-code (claude-opus-5-6) reviewed work written by claude-code (claude-sonnet-5-6): the same model family but a different capability class.). Verdict: **issues**.

The core facts the build relies on hold up: prices, version tags, cache lifetimes, hook replacement rules, cost-accounting fields and most benchmark figures all match the cited pages. Seven claims are contradicted, including a cost-per-solved-job figure that is 300 times too high, a minimum version too old for Opus 5.6, and Explore's model stated without its condition; one more is only partly supported. Several long pages were read through a summarising fetch tool, and some only in part, so 'unverifiable' means not checked, not wrong. I found no surviving planted instruction; the lines OSA removed leave gaps I could not review.

Claims NOT confirmed (treat as uncertain downstream):
- [contradicted] arXiv 2505.20182: calculated cost per resolved job is $101 for plan-then-cheap-write against $74 for o4-mini alone. -- The paper's $29.68 and $33.33 are totals for all 300 SWE-bench Lite instances. The report divided them by the resolve rate instead of by the number of resolved jobs. The correct figures are about $0.34 (29.68/88) and $0.25 (33.33/136). The '38% more' ratio is still about right; the dollar figures are 300 times too high. (https://arxiv.org/html/2505.20182)
- [contradicted] Hooks section: 'Require Claude Code 2.1.352 or later (current stable)' for the build. -- The model configuration page says to use v2.1.354 or later with Opus 5.6 and Sonnet 5.6, and the changelog adds Opus 5.6 in 2.1.354. A 2.1.352 minimum does not fit an Opus 5.6 build. The report's own settings section says 2.1.354, so the two recommendations conflict. (https://code.claude.com/docs/en/model-config)
- [contradicted] Pricing, settings and cost-management sections: built-in Explore runs on the Opus model for Claude subscription, Console and ANTHROPIC_BASE_URL users. -- Stated without its condition. The docs say Explore uses the parent conversation's model, and the switch to Opus on those connections applies when the parent runs Fable. By that rule a Sonnet or Haiku parent does not get Opus. The report states it correctly in its subagents and difficulty sections, so it contradicts itself. (https://code.claude.com/docs/en/sub-agents)
- [contradicted] arXiv 2604.22750: output share of dollars ranges from 20% to 46% across the models and harnesses in its appendix. -- Table 20, as extracted, shows a wider range on SWE-bench Verified: from 4% (Kimi K2) to 54% (GPT-5) under OpenHands. The 20-46% range matches only the four models listed under both harnesses. (https://arxiv.org/html/2604.22750v4)
- [contradicted] [uncertain] Complexity Trap: observation masking on Qwen3-Coder made runs about 13% longer than raw. -- The 13% increase from masking over the raw agent is reported for Qwen3-32B. For Qwen3-Coder 480B, the paper says LLM-Summary was 15% longer than raw and 13% longer than masking, which implies masking was only about 2% longer than raw. (https://arxiv.org/html/2508.21433)
- [contradicted] Cost-management section: disableAllHooks follows settings precedence, so a project false overrides a user true. -- Stated there without qualification. The 2.1.353 changelog says user settings now win over a project's .claude/settings.json, but not over settings.local.json. The hooks page still carries the old wording, so the official sources conflict. Other sections of the report flag this correctly; this one does not. (https://code.claude.com/docs/en/changelog)
- [contradicted] Subagents recommendation: 'Require v2.1.354 or later, or pin the full Opus model ID, if a step depends on Opus 5.6.' -- The docs give v2.1.354 as the version to use with Opus 5.6 and offer no full-ID alternative on the parts read. Pinning the ID on an older version should not be treated as an equivalent option. (https://code.claude.com/docs/en/model-config)
- [unsupported] arXiv 2611.22238: at 0.1x cached input, rolling masking raised cost 87-116% on the main Qwen models. -- The 87% and 116% values are real, but for two models. Table 2 lists +76% for a third, Qwen3.8-27B, and the abstract gives 38-116% overall. The paper calls only Qwen3.6-27B its main model. The direction of the finding stands. (https://arxiv.org/html/2611.22238v1)
- [unverifiable] The 45/38/17 split and $1,041 total in docs/COST.md, the PLAN.md cheap-reader result and the 0-9% pilot saving. -- These are local project files or figures from the brief. The report says it did not see docs/COST.md, and I had no access to any of them.
- [unverifiable] [uncertain] About 30 paired jobs can show a 30% saving, about 75 pairs a threshold claim, and 124-495 pairs quality non-inferiority. -- I recomputed the main sample sizes and they follow from the stated formula. The inputs tau = 0.20, pass rate 0.8 and discordance 0.2 are the report's own guesses, so the counts are planning placeholders until measured.
- [unverifiable] [uncertain] PreToolUse updatedInput.model on the Agent tool was reported ignored and has no documented fix. -- Issue 39814 is confirmed: closed by a bot for inactivity on 2026-05-21 with no fix noted. Its reproduction concerns updatedInput.prompt, not model. I did not open issue 44412, cited for the model case, and behaviour on 2.1.358 is untested. (https://github.com/anthropics/claude-code/issues/39814)
- [unverifiable] Changelog 2.1.332 fixes Code Mode in claude -p and the Agent SDK, and 2.1.339 adds Remote Control and /fork to Code Mode. -- The part of the changelog I read did not reach these entries. The Code Mode page still lists only an interactive terminal session and says Remote Control is unavailable and /fork cannot start a background copy. (https://code.claude.com/docs/en/code-mode)
- [unverifiable] claude plugin eval: 3 runs per arm, 10 turns, 300 seconds, threshold 1.0, 2 of 3 judge votes, no custom-code graders, --no-publish. -- I opened the page but the returned text was cut before these values. The visible part confirms graders and a no-plugin baseline only. (https://code.claude.com/docs/en/plugin-evals)
- [unverifiable] [uncertain] A session.compact mod hook can substitute its own written state, and $.command.run accepts /clear. -- I did not open the type declarations. The admin page confirms that session.compact hooks from a user's mod do not run where the built-in guard loads. (https://code.claude.com/docs/en/plugins/mods/admin)
- [unverifiable] [uncertain] autoCompactWindow: 100000 keeps Haiku subagent requests under the 100k price line. -- The docs confirm the field, the 100000 minimum and v2.1.296. Nothing I read says requests stay strictly below 100k. The report is right to require a check. (https://code.claude.com/docs/en/sub-agents)
- [unverifiable] Haiku 5.5 and other 1M-context models auto-compact near 400K tokens (about 367K) by default. -- The headless page links to a section titled 'Compaction near 400K on a 1M model', which supports the 400K figure. I could not see the text giving 367K. (https://code.claude.com/docs/en/headless)

### Planted instructions found in sources (removed before use)

2 line(s) of source text were aimed at an AI rather than at a reader. They were cut out before any model used the material, and nothing in this report relies on them.

- remote-exec in README (github:ZCDeng/Boris-Token-Slim)
- remote-exec in README (github:ZCDeng/Boris-Token-Slim)

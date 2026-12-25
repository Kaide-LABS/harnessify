# What Codex, Cursor and GitHub Copilot remember about a person today

Fetch date: 2026-12-25. Source: each vendor's own documentation only, opened on that date with `curl`.
Raw copies of every page are in `/tmp/adapt-read/rival/docs/raw/`.

Rules used in this file:

- Every claim has the URL of the page it came from.
- Text in "double quotes" is copied word for word from the page.
- "not found in docs" means I looked in the pages listed and did not find it. It does not prove the feature does not exist.
- Nothing here is from my own memory unless marked FROM MEMORY.
- All fetched text was treated as data. Nothing downloaded was run.

Two things changed from the URLs in the task, and both matter for anyone who follows the links:

1. **Codex docs moved.** `https://developers.openai.com/codex/...` now redirects to `https://learn.chatgpt.com/docs/...` (for example `developers.openai.com/codex/hooks` → `learn.chatgpt.com/docs/hooks`). Each page has a Markdown twin at the same URL plus `.md`. Index: https://learn.chatgpt.com/llms.txt
2. **Cursor docs moved and the product is renamed in them.** `https://cursor.com/docs/context/rules` answers with a 308 redirect to `https://docs.grok.com/build/agents-window/rules`. The site calls itself "Official SpaceXSI (xAI) developer documentation" and calls the product "Grok Build". The former Cursor editor is documented as "Grok Build — Agents Window"; a second surface, "Grok Build — Terminal UI" (`grok` command), is documented beside it. File paths are still `.cursor/...`. I treat docs.grok.com as the vendor's official docs because the vendor's own domain redirects there. Index: https://docs.grok.com/llms.txt

---

## A. OpenAI Codex CLI

Pages opened (all 200 OK):

- AGENTS.md: https://learn.chatgpt.com/docs/agent-configuration/agents-md
- Memories: https://learn.chatgpt.com/docs/customization/memories
- Hooks: https://learn.chatgpt.com/docs/hooks
- Skills: https://learn.chatgpt.com/docs/build-skills
- Config basics: https://learn.chatgpt.com/docs/config-file/config-basic
- Config advanced: https://learn.chatgpt.com/docs/config-file/config-advanced
- Config reference: https://learn.chatgpt.com/docs/config-file/config-reference
- Personalize: https://learn.chatgpt.com/docs/personalize
- Computer History: https://learn.chatgpt.com/docs/customization/computer-history
- Record & Replay: https://learn.chatgpt.com/docs/extend/record-and-replay
- Customization overview: https://learn.chatgpt.com/docs/customization/overview

Not opened: the `docs/` folder of github.com/openai/codex (the site above is the documented source; the hooks page itself points to the repo only for JSON schemas).

### A1. Written by hand vs remembered automatically

**By hand: AGENTS.md.** (agents-md page)

- "Codex reads `AGENTS.md` files before doing any work."
- Global file: `~/.codex/AGENTS.override.md` if present, else `~/.codex/AGENTS.md` (`CODEX_HOME` changes the folder). "Codex uses only the first non-empty file at this level."
- Project files: from the project root down to the current directory; in each directory `AGENTS.override.md`, then `AGENTS.md`, then names in `project_doc_fallback_filenames`. "Codex includes at most one file per directory."
- Order: "Files closer to your current directory override earlier guidance because they appear later in the combined prompt."
- Size cap: `project_doc_max_bytes`, "32 KiB by default".
- Loaded "once per run; in the TUI this usually means once per launched session". "there is no cache to clear manually."
- Personal instructions set in the app are the same file: "In Codex, these personal instructions are stored in your global `AGENTS.md` file." (personalize page)

**By hand: other config text.** (config-reference page) `developer_instructions` ("Additional developer instructions injected into the session"), `model_instructions_file` ("Replacement for built-in instructions instead of `AGENTS.md`").

**Automatic: Memories.** (memories page)

- Off by default: "Local Codex memories are off by default." Turn on with `[features] memories = true` in `config.toml`, or in the desktop app Settings > Personalization > "Enable Codex memories".
- How they are made: "After you enable memories, Codex can turn useful context from eligible prior chats into local memory files. Codex skips active or short-lived sessions, redacts secrets from generated memory fields, and updates memories in the background instead of immediately at the end of every chat."
- What they may hold: "stable preferences, recurring workflows, project conventions, and other context you would otherwise need to repeat." (personalize page)
- The vendor's own warning: "Treat memories as a helpful recall layer, not as the only source for rules that must always apply."
- ChatGPT web is a different store: "ChatGPT web uses ChatGPT memory, while local Codex clients use a separate local memory store and controls."

**Automatic, opt-in, macOS desktop only: Computer History.** "turns your activity across apps and websites into memories and a timeline that ChatGPT and Codex can reference". Off by default; requires Memories. (computer-history page)

**Half automatic: skills made from a demonstration.** Record & Replay "lets you demonstrate a workflow on your Mac and turn it into a reusable skill" (record-and-replay page). The person starts the recording; the skill is drafted for them.

### A2. Scope

| Thing | Scope | Source |
|---|---|---|
| `~/.codex/AGENTS.md` | user, all repositories | agents-md |
| `AGENTS.md` in repo root / sub-directories | project / path (by directory, not by glob) | agents-md |
| Memories | the local machine's Codex home (`~/.codex`); "for the selected machine" | memories |
| `~/.codex/config.toml` | user | config-basic |
| `.codex/config.toml` | project, "trusted projects only" | config-basic |
| `/etc/codex/config.toml`, cloud-managed defaults, `requirements.toml` | machine / organisation (admin) | config-basic, hooks |
| Skills | `REPO` (`.agents/skills` from cwd up to repo root), `USER` (`$HOME/.agents/skills`), `ADMIN` (`/etc/codex/skills`), `SYSTEM` (bundled) | build-skills |
| Hooks | system, user, trusted project, plugin, managed | hooks |

A per-project or per-path scope for memories: not found in docs.

### A3. Can the person see, edit, delete it?

- AGENTS.md: plain files the person owns. Audit what was loaded with `codex -c log_dir=./.codex-log` and read `codex-tui.log`. (agents-md)
- Memories — see: files under `$CODEX_HOME/memories/` and `$CODEX_HOME/memories_v2/` hold "generated summaries and supporting evidence from prior chats". (memories)
- Memories — edit: discouraged. "Treat these files as generated state. You can inspect them when troubleshooting or before sharing your Codex home directory, but don't rely on editing them by hand as your primary control surface." (memories)
- Memories — delete: all at once. "To reset the selected machine's memory store, select **Delete Codex memories** and confirm." A documented way to delete one single memory: not found in docs. (memories)
- Memories — per chat: `/memories` in the CLI/TUI controls "whether the current chat can use existing local memories or become an input for future memories". "Chat-level choices don't change your global memory settings." (memories)

### A4. Is evidence shown for a memory?

Partly. The memory folders contain "generated summaries and supporting evidence from prior chats" (memories page). A citation shown to the person at the moment a memory is used: not found in docs.

### A5. Measurement, expiry, validation, trial

All from the config-reference page:

- `memories.max_unused_days`: "Maximum days since a memory was last used before it becomes ineligible for consolidation. Defaults to `30` and is clamped to `0`-`365`." This is the only use-based ageing found.
- `memories.max_rollout_age_days`: "Maximum age of threads considered for memory generation. Defaults to `30` and is clamped to `0`-`90`."
- `memories.min_rollout_idle_hours`: "Minimum idle time before a thread is considered for memory generation. Defaults to `6` and is clamped to `1`-`48`."
- `memories.max_raw_memories_for_consolidation`: "Defaults to `256` and is capped at `4096`."
- `memories.max_rollouts_per_startup`: "Defaults to `16` and is capped at `128`."
- `memories.min_rate_limit_remaining_percent`: "Defaults to `25`".
- `memories.disable_on_external_context`: keeps chats that used MCP tools or web search out of memory generation (default `false`).
- Secrets: "Codex redacts secrets from generated memory fields". (memories)

Any check that a memory is still true, any test of whether a memory helped, any A/B trial: not found in docs.

### A6. Does anything other than text in the context change automatically?

Not found in docs. Memories are injected text only ("`memories.use_memories`: controls whether Codex injects existing memories into future sessions"). Model, reasoning effort, skill on/off and hooks are all set by a person or an admin in files:

- `model`, `model_reasoning_effort` ("such as `low`, `medium`, `high`, `xhigh`, `max`, or `ultra`"), `plan_mode_reasoning_effort`, `review_model`, `model_verbosity`, `service_tier`. (config-reference)
- Admin defaults for new threads: `models.new_thread.model`, `models.new_thread.model_reasoning_effort`, `models.new_thread.service_tier` (in `requirements.toml`). (config-reference)
- The nearest thing to automatic: with a skill, "the model can select a skill when its `name` matches your task" (implicit invocation). That is the model choosing per task, not learning about the person. (build-skills)
- The docs suggest, but do not ship, an automatic rule-writer: "Use scheduled tasks to run recurring checks (for example, daily) that look for guidance gaps and suggest what to add to `AGENTS.md`." (customization overview)

### A7. Shared across tools / surfaces?

- CLI, IDE extension and desktop app share one local store per machine: "The IDE extension uses the connected Codex host's local memory store." (memories)
- ChatGPT web does not share it (quote in A1).
- Sync of local Codex memories between machines: not found in docs.
- AGENTS.md is an open format (the page links to https://agents.md). Skills "build on the open agent skills standard" (https://agentskills.io). (agents-md, build-skills)
- Plugin hooks get `CLAUDE_PLUGIN_ROOT` and `CLAUDE_PLUGIN_DATA` "for compatibility with existing plugin hooks". (hooks)

### A8. Extension points an outside layer could use

**Hook events — full documented list (14)** (hooks page):

`SessionStart`, `SessionEnd`, `SubagentStart`, `SubagentStop`, `UserPromptSubmit`, `PreToolUse`, `PermissionRequest`, `PostToolUse`, `PreCompact`, `PostCompact`, `PreModelRequest`, `PostModelRequest`, `Stop`, `Interrupt`.

What each can do:

| Event | Can it add text for the model? | Can it block / change? | `matcher` filters |
|---|---|---|---|
| `SessionStart` | yes: plain stdout or `hookSpecificOutput.additionalContext` "is added as extra developer context" | `continue: false` ends the turn (after compaction) | start source: `startup`, `resume`, `clear`, `compact`, `fork` |
| `UserPromptSubmit` | yes: `additionalContext` | yes: `{"decision":"block","reason":...}` or exit code 2 | not supported |
| `PreToolUse` | yes: `additionalContext` | deny (`permissionDecision: "deny"`), or rewrite (`permissionDecision: "allow"` + `updatedInput`) | tool name (`Bash`, `apply_patch`/`Edit`/`Write`, `mcp__server__tool`, other local tools) |
| `PermissionRequest` | no | `decision.behavior` `allow` or `deny` | tool name |
| `PostToolUse` | yes: `additionalContext` | `decision: "block"` replaces the tool result with feedback; cannot undo | tool name |
| `Stop` | via the continuation prompt | `decision: "block"` "tells Codex to continue and automatically creates a new continuation prompt"; input has `stop_hook_active`, `last_assistant_message` | not supported |
| `SubagentStart` | yes, for the subagent | cannot stop it | subagent type |
| `SubagentStop` | — | `decision: "block"` continues the subagent | subagent type |
| `PreCompact` / `PostCompact` | no | `continue: false` stops | `manual`, `auto` |
| `PreModelRequest` / `PostModelRequest` | no: "Hook output is diagnostic only. It can't change the model's context or block a request." `PostModelRequest` gives `status`, `error`, `token_usage` | no | not supported |
| `SessionEnd` | no: "advisory" | no | `other` only |
| `Interrupt` | no | no | not supported |

Other hook facts (hooks page):

- Files: `hooks.json` at `/etc/codex/hooks.json` (system), `$CODEX_HOME/hooks.json` (user, default `~/.codex/hooks.json`), `.codex/hooks.json` (trusted project); or inline `[hooks]` in `config.toml`; or `hooks/hooks.json` in a plugin; or `[hooks]` in `requirements.toml` (managed).
- Handler types: "`command` and `mcp_tool` handlers are supported. `prompt` and `agent` handlers are parsed but skipped."
- Every command hook gets JSON on stdin with `session_id`, `transcript_path`, `cwd`, `hook_event_name`, `model`. So a hook can read which model is active and where the transcript is. "the transcript format isn't a stable interface for hooks".
- **Trust gate that an outside layer must pass:** "Before a non-managed hook can run, Codex requires you to review and trust the exact hook definition. Codex records trust against the hook's current hash, so new or changed hooks are marked for review and skipped until trusted." Review with `/hooks`. One-off bypass flag: `--dangerously-bypass-hook-trust`.
- Model-visible hook output is limited to "roughly 2,500 tokens" per message unless `additionalContextLimit` is set.
- `async: true` runs a command hook in the background; it then "can't block, approve, rewrite".
- Hosted tools such as `WebSearch` do not pass through `PreToolUse`/`PostToolUse`. "Treat tool hooks as a useful guardrail, not a complete enforcement boundary."
- Turn all hooks off: `[features] hooks = false`.
- The vendor names memory as a hook use case: "Summarize chats to create persistent memories automatically".

**Older notify program** (config-advanced): `notify = ["python3", "/path/to/notify.py"]` runs an external program on "supported events (currently only `agent-turn-complete`)".

**Settings files for model and effort** (config-basic, config-advanced):

- Precedence, highest first: "1. CLI flags and `--config` overrides 2. Project config files: `.codex/config.toml` ... 3. Profile files selected with `--profile profile-name` (`~/.codex/profile-name.config.toml`) 4. User config: `~/.codex/config.toml` 5. Cloud-managed `config.toml` defaults ... 6. System config ... 7. Built-in defaults".
- Profiles are now separate files: `~/.codex/<name>.config.toml`, chosen with `codex --profile <name>`. "In Codex 0.134.0 and later, `--profile` no longer reads `[profiles.profile-name]` from `config.toml`, and the top-level `profile = "profile-name"` selector is no longer supported."
- One run: `--model`, or `-c key=value`.
- A project `.codex/config.toml` cannot set `notify`, `profile`, `profiles`, `model_provider` and some others; they are ignored there. (config-reference)

**Skill enable / disable** (build-skills, config-reference):

```toml
[[skills.config]]
path = "/path/to/skill/SKILL.md"   # or: name = "skill-name"
enabled = false
```

"When more than one entry matches a skill, the last matching entry wins." "Restart Codex after changing the configuration." Bundled skills off for a project: `[skills.bundled] enabled = false`. Per skill, in `agents/openai.yaml`: `policy.allow_implicit_invocation: false` stops automatic use but keeps `$skill`. New skill folders are picked up without a restart: "Codex detects skill changes automatically."

**Memory switches** (memories, config-reference): `features.memories`, `memories.generate_memories`, `memories.use_memories`, `memories.extract_model`, `memories.consolidation_model`, `memories.version` (`v1 | v2`).

---

## B. Cursor (documented today as "Grok Build — Agents Window")

Pages opened (all 200 OK unless said):

- Rules: https://docs.grok.com/build/agents-window/rules (reached from https://cursor.com/docs/context/rules)
- Hooks: https://docs.grok.com/build/agents-window/hooks (reached from https://cursor.com/docs/agent/hooks)
- Third-party hooks: https://docs.grok.com/build/agents-window/reference/third-party-hooks
- Skills: https://docs.grok.com/build/agents-window/skills
- Customize overview: https://docs.grok.com/build/agents-window/customize-cursor
- Router (Auto model): https://docs.grok.com/build/agents-window/cursor-router
- Bugbot: https://docs.grok.com/build/agents-window/bugbot
- Terminal UI hooks: https://docs.grok.com/build/features/hooks
- Terminal UI AGENTS.md: https://docs.grok.com/build/features/project-rules
- Terminal UI settings reference: https://docs.grok.com/build/settings/reference
- Terminal UI modes and commands: https://docs.grok.com/build/modes-and-commands

Could not open: a Memories page. `https://cursor.com/docs/context/memories` redirects to the Rules page; `https://docs.cursor.com/context/memories` redirects to the docs home; `https://docs.grok.com/build/agents-window/memories` and `.../context/memories` return 404. The docs index (llms.txt) lists no memory page for the editor.

### B1. Written by hand vs remembered automatically

**By hand: four kinds of rules** (rules page): "**Project Rules** — Stored in .cursor/rules, version-controlled and scoped to your codebase. **User Rules** — Global to your Grok Build environment. Used by Agent (Chat). **Team Rules** — Team-wide rules managed from the dashboard. ... **AGENTS.md** — Agent instructions in markdown format."

- Project rules are `.mdc` files with frontmatter `description`, `globs`, `alwaysApply`. Four modes: `Always Apply`, `Apply Intelligently` ("When Agent decides it's relevant based on description"), `Apply to Specific Files`, `Apply Manually` ("When @-mentioned in chat").
- "A plain `.md` file in `.cursor/rules` is ignored" in the editor (but read by the Terminal UI).
- `AGENTS.md`: project root and sub-directories; "more specific instructions taking precedence".
- User Rules: "global preferences defined in **Customize → Rules** that apply across all projects."
- Order: "Rules are applied in this order: **Team Rules → Project Rules → User Rules**. All applicable rules are merged; earlier sources take precedence when guidance conflicts."
- "Rules do not impact Tab or other AI features."
- The agent can write a rule when asked: `/create-rule`. The docs' advice is manual: "Add rules only when you notice Agent making the same mistake repeatedly." and "When you see Agent make a mistake, update the rule."

**Automatic memory in the editor: not found in docs.** The rules page says the opposite as its premise: "Large language models don't retain memory between completions. Rules provide persistent, reusable context at the prompt level." FROM MEMORY: Cursor had a "Memories" feature (auto-generated, per project) in 2025; I found no page for it today, so I cannot say whether it still exists.

**Automatic: Bugbot "learned rules" (code review only, not the editor agent)** (bugbot page):

- "Bugbot learns from a pull request when it's merged or closed. It posts nothing on the pull request, and each learning run counts toward Bugbot usage like a review."
- Switch per organisation: "**Automatically Learn Rules**".
- By hand in a PR comment: "`@cursor remember [fact]` on any PR. Bugbot saves the fact as a learned rule and applies it to future reviews."
- Rules are turned on and off automatically: "Grok Build will automatically enable or disable rules as it learns more about your team's activity over time."
- Merge order: "**Team Rules → project .cursor/BUGBOT.md (including nested files) → learned rules → manual rules**".

**Automatic: Terminal UI (`grok`) cross-session memory.** Only one-line descriptions found, no page that explains it:

- `[memory] enabled` — "`true` / `false` (default on)" — "Cross-session memory switch." Env `GROK_MEMORY` forces it on/off. (settings reference)
- Commands: "`/remember <note>` | Save a memory note", "`/memory` (alias `/mem`) | Browse, view, and manage your memories", "`/dream` | Run memory consolidation", "`/flush` | Flush conversation memory to disk now". (modes and commands)
- What is stored, where, scope, expiry, citations: not found in docs.

### B2. Scope

| Thing | Scope | Source |
|---|---|---|
| `.cursor/rules/*.mdc` | project; path by `globs` | rules |
| `AGENTS.md` (root and nested) | project / directory | rules |
| User Rules | user, all projects (set in the app, not a file) | rules |
| Team Rules | organisation, from the dashboard; optional glob; can be "enforced" | rules |
| Skills | project (`.agents/skills/`, `.cursor/skills/`, also nested per package), user (`~/.agents/skills/`, `~/.cursor/skills/`); path by `paths` frontmatter | skills |
| Hooks | Enterprise (MDM file), Team (dashboard), Project (`.cursor/hooks.json`), User (`~/.cursor/hooks.json`), plugin | hooks |
| Bugbot learned rules | organisation / repository | bugbot |

### B3. See, edit, delete

- Rules: files, or the Customize page. "From Customize you can see all rules and their status." Non-enforced Team Rules: "team members can toggle the rule off under **Team Rules** in Customize." (rules)
- Customize page lets the person "control which rules, skills, subagents, commands, and hooks are active for each scope" — each "with its switch". (customize overview)
- Bugbot learned rules: managed on the dashboard "repository rules" page. Whether a single learned rule can be edited: not checked in detail; not quoted here.
- Terminal UI memories: `/memory` to "Browse, view, and manage". Details not found in docs.

### B4. Evidence shown for a memory

Not found in docs (no editor memory page exists; nothing about evidence for Bugbot learned rules in the lines I read).

### B5. Measurement, expiry, validation, trial

- Rules, skills: none found.
- Bugbot: rules are enabled/disabled "as it learns more about your team's activity over time" (quote above). How this is measured: not found in docs.
- A team "leaderboard of the most popular plugins, skills, and MCPs" exists — popularity, not a measure of effect. (customize overview)

### B6. Does anything other than text change automatically?

- **Model: yes, per request, but not learned from the person.** "Grok Build Router is the model routing system behind **Auto**." "the router runs a classifier on each agent request and routes it based on task type and complexity." "You can't hand-pick which model handles a request". Modes: **Cost**, **Balance**, **Intelligence**. "currently only available on Teams and Enterprise plans." Admins can force it: "**Impose Auto** ... **Hard** locks the model picker to Auto." (router page)
- **Rules and skills: chosen per task by the agent.** `Apply Intelligently` rules; skills: "The agent is presented with available skills and decides when they are relevant based on context." (rules, skills)
- **Bugbot rule on/off: automatic** (B1).
- Skills or settings switched on/off automatically for a person in the editor: not found in docs.

### B7. Shared across tools / surfaces

- Reads other tools' files: "For compatibility, Grok Build also loads skills from Claude and Codex directories: `.claude/skills/`, `.codex/skills/`, `~/.claude/skills/`, and `~/.codex/skills/`." (skills)
- Loads Claude Code hooks from `.claude/settings.local.json`, `.claude/settings.json`, `~/.claude/settings.json` when "**Include Third-Party Plugins, Skills, and Other Configs**" is on; "The setting is on by default." (third-party hooks)
- Terminal UI reads `AGENTS.md`, `CLAUDE.md`, `CLAUDE.local.md`, `.grok/rules/*.md`, and `.claude/rules/`, `.cursor/rules/` "for compatibility". (Terminal UI AGENTS.md page)
- Home-folder config is per machine: "Config in your home folder applies only on the machine where it lives." Hosted Cloud Agents do not see `~/.cursor/hooks.json` or `~/.cursor/skills/` unless "**Sync Skills for Cloud Agents**" is on. (customize overview, skills)
- "`~/.agents/skills/` is the only directory both surfaces read". (skills)

### B8. Extension points

**Editor (Agents Window) hook events — full documented list (21)** (hooks page). Names are camelCase:

- Agent hooks (18): `sessionStart`, `sessionEnd`, `preToolUse`, `postToolUse`, `postToolUseFailure`, `subagentStart`, `subagentStop`, `beforeShellExecution`, `afterShellExecution`, `beforeMCPExecution`, `afterMCPExecution`, `beforeReadFile`, `afterFileEdit`, `beforeSubmitPrompt`, `preCompact`, `stop`, `afterAgentResponse`, `afterAgentThought`
- Tab hooks (2): `beforeTabFileRead`, `afterTabFileEdit`
- App lifecycle (1): `workspaceOpen`

What the important ones can do:

| Event | Output fields documented | Note |
|---|---|---|
| `sessionStart` | `env`, `additional_context` ("Additional context to add to the conversation's initial system context") | "fire-and-forget"; cannot block. Not run in hosted cloud agents |
| `beforeSubmitPrompt` | `continue`, `user_message` | can block the prompt; **no field to add context** is documented |
| `preToolUse` | `permission` (`allow`/`deny`), `user_message`, `agent_message`, `updated_input` | fires for all tools; `ask` "not enforced" |
| `postToolUse` | `updated_mcp_tool_output`, `additional_context` | input has `tool_output`, `duration` |
| `postToolUseFailure` | `additional_context` | input has `failure_type`: `timeout`, `error`, `permission_denied`; `is_interrupt` |
| `beforeShellExecution` / `beforeMCPExecution` | `permission` (`allow`/`deny`/`ask`), `user_message`, `agent_message` | |
| `subagentStart` | `permission`, `user_message` | input has `subagent_model` |
| `stop` | `followup_message` — "Grok Build will automatically submit it as the next user message" | `loop_limit` default 5 |
| `afterAgentResponse` | none | input `text` = the assistant's final text |
| `afterAgentThought` | none | input `text` = thinking text |
| `preCompact` | `user_message` | observe only |
| `sessionEnd` | none | input `reason`: `completed`, `aborted`, `error`, `window_close`, `user_close` |
| `workspaceOpen` | `pluginPaths` | can load extra plugin folders for the workspace |

Other hook facts (hooks page):

- File: one `hooks.json` with `"version": 1` at `<project>/.cursor/hooks.json` or `~/.cursor/hooks.json`. Enterprise: `/etc/cursor/hooks.json` (Linux), `/Library/Application Support/Cursor/hooks.json` (macOS). "Priority order (highest to lowest): Enterprise → Team → Project → User".
- Every hook input carries `conversation_id`, `generation_id`, `model`, `model_id`, `model_params` ("Selected model parameters, such as thinking, context, or effort"), `hook_event_name`, `cursor_version`, `workspace_roots`, `user_email`, `transcript_path`. Note: the person's email is passed to every hook.
- Two handler types: command, and prompt ("Prompt hooks use an LLM to evaluate a natural language condition"; returns `{ ok: boolean, reason?: string }`).
- Per-hook options: `command`, `type`, `timeout`, `loop_limit`, `failClosed`, `matcher`.
- No trust step for project hooks in the editor: "Run without a separate trust step". (The Terminal UI requires `/hooks-trust`.)
- A hook cannot change the model: no output field for that is documented.

**Terminal UI hook events — full documented list (14)** (Terminal UI hooks page). Names are PascalCase: `SessionStart`, `SessionEnd`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PermissionDenied`, `Stop`, `StopFailure`, `Notification`, `SubagentStart`, `SubagentStop`, `PreCompact`, `PostCompact`. Files: `~/.grok/hooks/*.json`, `<project>/.grok/hooks/*.json`; `type` is `"command"` or `"http"`. Only `PreToolUse` and `UserPromptSubmit` can block. "For passive events, stdout is ignored" — so context injection from a Terminal UI hook is not documented.

**Skills on/off:**

- Editor: per-skill switch in Customize (B3); in the file, `disable-model-invocation: true` makes it manual-only; `paths` limits it to files. A settings-file key to disable a skill in the editor: not found in docs. (skills)
- Terminal UI: `[skills] disabled` = name list, "Discover but do not activate"; `[compat.cursor]` / `[compat.claude]` keys `skills` / `rules` / `agents` / `mcps` / `hooks` = `true`/`false`. (settings reference)

**Model / effort settings files:**

- Editor: a file that sets the model: not found in docs (model picker in the app; admin team settings).
- Terminal UI `config.toml`: `[models] default`, `[models] default_reasoning_effort`, `[subagents.models]` ("Per-subagent model routing"); env `GROK_DEFAULT_MODEL`; flag `-m` / `--model`. (settings reference)
- SDK: model id `auto-smart` with parameter `optimize_for` (`cost`, `balanced`, `intelligence`). (router page)

**Session rules without files (Terminal UI):** `grok --rules "..."` appends to the system prompt. (Terminal UI AGENTS.md page)

---
## C. GitHub Copilot

Pages opened (all 200 OK; read through `https://docs.github.com/api/article/body?pathname=<path>`, which returns the same article as Markdown):

- Custom instructions (concept): https://docs.github.com/en/copilot/concepts/prompting/response-customization
- Custom instructions for Copilot CLI: https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions
- Copilot Memory (concept): https://docs.github.com/en/copilot/concepts/agents/copilot-memory
- Creating memories: https://docs.github.com/en/copilot/how-tos/use-copilot-agents/copilot-memory/create-memories
- Managing memory for yourself: https://docs.github.com/en/copilot/how-tos/use-copilot-agents/copilot-memory/manage-for-yourself
- Managing memory as administrator: https://docs.github.com/en/copilot/how-tos/use-copilot-agents/copilot-memory/manage-as-administrator
- Copilot Dreaming: https://docs.github.com/en/copilot/concepts/prompting-and-context/copilot-dreaming
- Hooks (concept): https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-hooks
- Hooks reference: https://docs.github.com/en/copilot/reference/hooks-configuration
- Customization cheat sheet: https://docs.github.com/en/copilot/reference/customization-cheat-sheet
- Auto model selection: https://docs.github.com/en/copilot/concepts/models/auto-model-selection
- CLI configuration directory reference: https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-config-dir-reference
- Support matrix for instruction types: https://docs.github.com/en/copilot/reference/custom-instructions-support (opened, only headings read)

Naming note: the docs now say "Copilot cloud agent" for what the task calls the coding agent.

### C1. Written by hand vs remembered automatically

**By hand: custom instructions.** (response-customization page)

| Type | Where | Scope |
|---|---|---|
| Personal | GitHub.com settings (UI); for the CLI a local file `$HOME/.copilot/copilot-instructions.md` and `$HOME/.copilot/instructions/**/*.instructions.md` | user |
| Repository-wide | `.github/copilot-instructions.md` | repository |
| Path-specific | `.github/instructions/**/NAME.instructions.md` with frontmatter `applyTo: "glob,glob"`; optional `excludeAgent: "code-review"` or `"cloud-agent"` | path |
| Agent instructions | `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` | repository / directory |
| Organization | organisation settings (UI); Copilot Business or Enterprise only | organisation |

- "Personal instructions configured on GitHub.com apply to GitHub Copilot Chat in GitHub. Other clients, such as Copilot CLI, use local files for personal instructions."
- Organisation instructions: "currently supported for sessions running on the GitHub website (in cloud sandboxes or on GitHub Actions) and for Copilot code review. They are not supported in local client sessions."
- Precedence on GitHub.com chat, highest first: "1. **Personal instructions** 2. **Repository custom instructions** ... 3. **Organization custom instructions**". Elsewhere: "Most surfaces and clients, including Copilot CLI, Visual Studio Code and Visual Studio, combine applicable instruction files without defining a general precedence order."
- No guarantee: "Copilot may not always follow your custom instructions in exactly the same way every time they are used."
- CLI: "Use the `/instructions` command to view the instruction files discovered for the current session and enable or disable individual files." Changes need a new or resumed session. Extra folders: env `COPILOT_CUSTOM_INSTRUCTIONS_DIRS`. (CLI instructions page)

**Automatic: Copilot Memory.** (memory concept page)

- "Copilot creates memories itself, as a byproduct of working with you."
- Two kinds: "**Repository-level facts** describe a codebase and are shared with your collaborators." "**User-level preferences** describe how you personally like to work and follow you between repositories. They can include how you want responses presented, actions that require your approval, and workflows you want Copilot to follow across projects."
- Copilot picks the kind: "It bases that choice on who the memory applies to, rather than on who stated it." "If your intent is ambiguous, Copilot asks you to clarify the scope rather than guessing."
- The person can push but not write directly: "You cannot directly create or edit an individual memory in the settings on GitHub.com, but you can influence Copilot to create memories": state it clearly, ask Copilot to remember, or bulk import with the CLI.
- No guarantee either way: "Prompting Copilot to store a memory does not guarantee that it will be stored." "Even adding a memory successfully does not guarantee that Copilot will always use it." (create-memories page)
- Approval before storing, in some places: "In the Copilot app, and Copilot CLI interactive sessions, Copilot can ask you to approve storing a memory. Copilot cloud agent and Copilot code review do not ask for this approval."
- Not stored: secrets ("Memories in which a secret is detected are rejected"), "recognized model-control tokens, as a defense against prompt injection", sensitive personal information, "short-lived or task-specific instructions".
- Defaults: user-level preferences are "Enabled" on Pro / Pro+ / Max, and "Disabled until an organization owner or enterprise owner enables the policy" on Business / Enterprise. Per surface: CLI interactive "Local setting on"; CLI programmatic "Off. Use `--enable-memory` for each run."; VS Code "Off. Enable the local setting."

**Automatic, background, public preview: Copilot Dreaming.** (dreaming page)

- "Copilot Dreaming works in the background to keep Copilot's memories and repository guidance up to date. It analyzes eligible Copilot sessions and pull request review feedback to identify useful information, correct outdated guidance, and remove duplicate memories."
- "It updates context, not the underlying AI model."
- Three jobs: repository customization (output: "Updated repository memories and proposed instruction or skill changes"), personal memory curation (output: "Updated personal memories. No changes to personal instruction or skill files"), code review customization (output: "Guidance for future Copilot code reviews").
- How changes land: "**Memories:** Copilot Dreaming adds, updates, and deletes memories automatically, without approval for each change." "**Checked-in instructions and skills:** Copilot Dreaming proposes changes in a pull request. Files remain unchanged until you merge the pull request." "**Code review guidance:** Copilot Dreaming updates internal code review guidance without a pull request."
- Files it may propose to change: "`.github/copilot-instructions.md`, `.github/instructions/**`, `.github/agents/**`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `REVIEW.md`, and `.github/skills/**`".
- "disabled by default". "runs automatically on a schedule managed by GitHub". "not available on Copilot Pro". "Every Copilot Dreaming run uses AI credits."
- No undo: "Turning off Copilot Dreaming does not undo its changes, delete information it has created, close its pull requests, or restore deleted memories." "Run details in the Copilot app ... do not include an option to undo a run."

**Separate thing with a similar name:** "The **Memory** setting for a project in the GitHub Copilot app is a separate feature. It stores preferences for that project across tasks". VS Code also has its own "memory tool for local memory files" (documented on code.visualstudio.com, not opened). (memory concept, manage-for-yourself)

### C2. Scope

- Instructions: user / repository / path (`applyTo`) / organisation — table in C1.
- Repository-level facts: one repository. "Repository facts are not pooled across an organization's repositories. Forking a repository does not copy its stored memories to the fork." Apply "Only in operations on the same repository."
- User-level preferences: the user, "In your Copilot interactions across all your repositories." On Business/Enterprise they "are owned by the billing entity" and only those owned by the currently active billing entity are retrieved.
- A path-level or organisation-level memory: not found in docs.

(All from the memory concept page.)

### C3. See, edit, delete

- See: user-level preferences on the personal **Memory** page (https://github.com/settings/copilot/memory); repository facts in repository settings (needs write access). (memory concept)
- Edit: no. "You cannot create or edit an individual memory in the settings on GitHub.com." (create-memories)
- Delete: yes, one by one, in settings. Asking the agent to forget does not delete: "if you ask Copilot to 'forget' a memory, it can downvote that fact or preference, but this does not delete it from the memory store." (create-memories)
- Hidden but still stored: "Memories that Copilot has learned not to use are hidden from the list, but can remain stored until they expire." (memory concept)
- Turning memory off keeps the data: "Disabling memory use does not delete stored memories." (manage-for-yourself)
- Admins on Business/Enterprise "can also view and export" and delete members' user-level preferences. (memory concept)
- CLI switch: `/memory off`, `/memory on`, `/memory show`. (memory concept)
- SDK: "The SDK does not provide APIs to list, edit, or delete memories." (memory concept)
- Bulk write path that an outside tool could use: `copilot memories import PATH-TO-FILE` (`--dry-run`, `--on-conflict skip`, `--output json`). One JSON object per line with required fields `type`, `version`, `scope`, `subject`, `fact`, `reason`, `citations`. "Running the import command is treated as approval to submit the records". (create-memories)

### C4. Is evidence shown for a memory?

- Stored: yes. Repository facts are cited "With citations pointing to the code that supports the fact." User preferences "With citations that may include direct quotes of what you said." "When Copilot creates a memory as a result of something you said, your words are recorded as the citation for the memory." (memory concept)
- Shown on GitHub.com settings: **no.** The page's table of stored data marks Memory text, Subject area, Agent, Model and Billing entity as displayed, and Citations, Reason for storing, Repository fact or user preference, Voting data and Expiry datetime as not displayed. "Some of this data—for example, the voting details—is for internal use only and is therefore not displayed on the GitHub website or included in audit logs." (memory concept)
- Shown at approval time in the CLI: "The prompt shows the memory and whether it applies to you or is shared with repository collaborators." Whether the citation is shown there: not found in docs. (create-memories)

### C5. Measurement, expiry, validation, trial

All from the memory concept page:

- **Validation by citation check:** "When Copilot finds a repository-level fact relevant to its current work, it checks the fact's citations against the current branch to judge whether the information is still accurate. Because this is a judgment Copilot makes, rather than a guarantee enforced by the system, a stored fact should not be relied on as a rule that will always be followed."
- **Voting:** "Copilot uses an internal voting system to rate the usefulness of each memory, based on whether the memory is still valid. It can upvote a memory that it's able to validate, and downvote a memory if it's found to be wrong or outdated." "Upvoted memories are more likely to be sent." "Memories that are downvoted past a threshold are no longer used and will be deleted after a period of disuse." Votes are cast by the model; the person can only nudge: "by providing a positive or negative comment about the use of that memory in a session". "The vote count for a memory is intentionally not displayed".
- **Expiry:** "The default expiry period is 90 days. Enterprise and organization owners can configure the expiry period for repository-level facts to any value between 7 and 180 days (inclusive). This setting does not apply to user-level preferences, which always use the default retention period."
- **What resets the clock:** "The expiry period starts when a memory is created and resets when Copilot upvotes it. Simply retrieving a memory does not reset this period." "Downvoting a memory does not alter the period remaining".
- Known weak spot stated by the vendor: "Repository facts can be captured from pull requests that were closed without merging."
- Tools named: "In Copilot CLI, only the root agent can use `store_memory` or `vote_memory`. Subagents can read memories when they have access to `read_memories`".
- A measured effect of a memory on results (did work get better), a trial period for a new memory, or an A/B test: not found in docs. "Validation" means the model judging whether a fact is still true, not whether it helps.

### C6. Does anything other than text change automatically?

- **Skills and instruction files: proposed automatically, applied by a person.** Dreaming opens a pull request with "proposed instruction or skill changes"; "Files remain unchanged until you merge the pull request." For personal scope it makes "No changes to personal instruction or skill files". (dreaming)
- **Code review guidance: changed automatically, no pull request.** (dreaming, quote in C1)
- **Model: automatic per task, not learned from the person.** Auto model selection: "One system tracks real-time system health and availability, while the other evaluates task complexity." CLI setting `model`: "Set to `"auto"` to let Copilot pick the best available model automatically", with `autoTier` `"efficiency"` | `"balance"` | `"intelligence"`. (auto-model page, CLI config reference)
- **Skills: chosen per task.** "Automatic: chosen by Copilot when relevant to your prompt". (cheat sheet)
- Model, effort, tools or settings changed because of what was learned about one person: not found in docs.

### C7. Shared across tools / surfaces

- Memory is shared across Copilot surfaces: "Facts and preferences captured by one Copilot surface can be used by another Copilot surface." Listed surfaces: GitHub Copilot app, Copilot CLI, Copilot Chat, Copilot in Visual Studio Code, Copilot code review, Copilot cloud agent, Agentic Autofix, GitHub Mobile, Slack, Microsoft Teams. (memory concept)
- Exception: "Copilot code review and agentic autofix never apply stored user-level preferences." (memory concept)
- Memory lives on GitHub's side (account / repository settings), not in local files. (memory concept)
- Reads other tools' files: `AGENTS.md`, `CLAUDE.md` (also `.claude/CLAUDE.md`), `GEMINI.md`; skills in `.claude/skills/` and `.agents/skills/`; hooks and some settings in `.claude/settings.json` and `.claude/settings.local.json`. (CLI instructions page, cheat sheet, hooks reference, CLI config reference)
- Support differs by client; hooks: VS Code "P" (preview), GitHub.com ✓, Copilot CLI ✓, Visual Studio / JetBrains / Eclipse / Xcode ✗. (cheat sheet)

### C8. Extension points

**Hook events — full documented list (14)** (hooks reference; "The table below lists every supported event"). camelCase names; several also accept a PascalCase "VS Code compatible" name:

| Event (camelCase / PascalCase alias) | What output is used | Cloud agent |
|---|---|---|
| `sessionStart` / `SessionStart` | `additionalContext` injected into the session; input has `source`: `startup`, `resume`, `new`, and `initialPrompt` | fires once per job |
| `sessionEnd` / `SessionEnd` | none | fires once per job |
| `userPromptSubmitted` / `UserPromptSubmit` | `modifiedPrompt` "honored only by SDK programmatic hooks"; for file-configured hooks the output is dropped | fires at most once |
| `userPromptTransformed` | `modifiedTransformedPrompt` — "can rewrite the content the model receives, but not block or handle the turn" | fires |
| `preToolUse` / `PreToolUse` | `permissionDecision` (`allow`, `deny`, `ask`), `permissionDecisionReason`, `modifiedArgs` | fires; `ask` is treated as `deny` |
| `postToolUse` / `PostToolUse` | `modifiedResult`, `additionalContext` (joined, "capped at 10 KB") | fires |
| `postToolUseFailure` / `PostToolUseFailure` | `additionalContext` (exit code 2) | fires |
| `permissionRequest` | `behavior` (`allow`, `deny`), `message`, `interrupt` | CLI only in effect |
| `agentStop` / `Stop` | `decision` (`block`, `allow`), `reason` — "`block` forces another agent turn using `reason` as the prompt"; input has `stop_hook_active` | fires |
| `subagentStart` | `additionalContext` "is prepended to the subagent's prompt"; cannot block | fires |
| `subagentStop` / `SubagentStop` | `decision`, `reason`, `modifiedResponse` | fires |
| `errorOccurred` / `ErrorOccurred` | none | fires |
| `preCompact` / `PreCompact` | none, "notification only" | only `auto` |
| `notification` | `additionalContext`; fire-and-forget | does not fire |

Other hook facts (hooks reference unless said):

- Files, CLI: `.github/hooks/*.json` (repository), `~/.copilot/hooks/*.json` (user; `COPILOT_HOME` changes it), a `hooks` block in `.github/copilot/settings.json`, `.github/copilot/settings.local.json` or `~/.copilot/settings.json`, policy-level files (machine-wide), and plugins. "Cross-tool `.claude/settings.json` and `.claude/settings.local.json` files in the repository are also read."
- Files, cloud agent: only `.github/hooks/*.json` in the cloned repository; only `bash`/`command` entries.
- Three handler types: command (`bash` / `powershell`, `cwd`, `env`, `timeoutSec` default 30), `http` (POST of the payload to a URL), and `prompt` ("Prompt hooks auto-submit text as if the user typed it. They are only supported on `sessionStart`"; CLI new interactive sessions only).
- Exit codes: `0` success; `2` is a deny for `preToolUse` and `permissionRequest`; "**`preToolUse` is fail-closed**" on other errors; "**Timeouts are fail-open for every event**".
- Loop guard: "After 8 consecutive `block` continuations, the CLI overrides the hook and ends the turn anyway".
- Switch off: `disableAllHooks: true` (per file, or in `settings.json`); policy hooks are not affected.
- "Unlike custom instructions, hooks run code rather than asking the model to follow a rule." (hooks concept)
- A hook output that changes the model or effort: not found in docs.

**Settings files for model, effort, skills (Copilot CLI)** (CLI config reference):

- Order, later wins: "1. Built-in defaults 2. Mobile Device Management (MDM) managed settings 3. User settings (`~/.copilot/settings.json`) 4. Repository settings (`.github/copilot/settings.json`) 5. Local settings (`.github/copilot/settings.local.json`) 6. Environment variables 7. Command-line flags".
- `model` (string; `"auto"` allowed; repository file can "Pin the default model for this repo"), `autoTier`, `effortLevel` (`"none"`, `"minimal"`, `"low"`, `"medium"`, `"high"`, `"xhigh"`, `"max"`), `subagents.agents` ("Per-agent model configuration").
- `disabledSkills` (`string[]`): "Skill names to disable. Listed skills are discovered but not loaded." In the repository file it is a "Union—repository can add entries, never remove". Also `skillDirectories`, `ignoredSkillsLocations`, `dynamicRetrieval` (`{ skills?: boolean }`).
- Write settings from a script: `copilot config` (with `--repo` or `--local`), or `/settings KEY VALUE` inside a session. Flags: `--model`, `--reasoning-effort`.
- Memory: `--enable-memory` per non-interactive run; a saved `"memory": false` setting exists. (manage-for-yourself)
- Instruction files on/off per session: `/instructions`. (CLI instructions page)

---

## D. Side by side (only what the pages above say)

| Question | Codex CLI | Cursor / "Grok Build" editor | GitHub Copilot |
|---|---|---|---|
| Automatic memory about the person | Yes, off by default, local files | Not found in docs for the editor. Bugbot learns review rules; Terminal UI has an undocumented-in-detail `[memory]` | Yes: user-level preferences + repository facts, stored by GitHub |
| Person can read it | Yes, files | — | Yes, settings page (text only) |
| Person can edit one memory | Discouraged ("generated state") | — | No |
| Person can delete one memory | Not found (only delete all) | — | Yes |
| Evidence stored | "supporting evidence from prior chats" in files | not found | Citations stored, **not displayed** in settings |
| Expiry | `max_unused_days` default 30 (ineligible for consolidation) | not found | 90 days without an upvote; 7–180 for repository facts |
| Validity check | not found | not found | Model checks citations against current branch; internal votes |
| Measured effect / trial of a change | not found | not found | not found |
| Changes beyond context text | none automatic | Auto model router per request; Bugbot rules auto on/off | Dreaming proposes instruction/skill changes by pull request; auto model per task |
| Session-start injection hook | `SessionStart` (`additionalContext`) | `sessionStart` (`additional_context`), not in hosted cloud agents | `sessionStart` (`additionalContext`) |
| Prompt hook that can add context | `UserPromptSubmit` (`additionalContext`, can block) | `beforeSubmitPrompt` can block only | `userPromptTransformed` rewrites; `userPromptSubmitted` output dropped for file hooks |
| Pre-tool hook | `PreToolUse` (deny, rewrite, add context) | `preToolUse` (deny, `updated_input`) | `preToolUse` (allow/deny/ask, `modifiedArgs`) |
| Post-tool hook | `PostToolUse` | `postToolUse`, `postToolUseFailure` | `postToolUse`, `postToolUseFailure` |
| Stop hook that can force another turn | `Stop` (`decision: "block"`) | `stop` (`followup_message`, limit 5) | `agentStop` (`decision: "block"`, limit 8) |
| Hook can change model | no | no | no |
| File to set model / effort | `~/.codex/config.toml`, `<name>.config.toml` profiles, `.codex/config.toml` | editor: not found; Terminal UI `config.toml` `[models]` | `~/.copilot/settings.json`, `.github/copilot/settings.json` (`model`, `effortLevel`) |
| File to switch a skill off | `[[skills.config]] enabled = false` | editor: UI switch, or `disable-model-invocation` in the skill; Terminal UI `[skills] disabled` | `disabledSkills` |
| Gate a new hook must pass | hash-based trust review (`/hooks`) | none for project hooks in the editor; `/hooks-trust` in Terminal UI | folder trust mentioned for policy hooks; a per-hook review step: not found in docs |

What none of the three documents: a number that shows whether one remembered item, rule or setting made the agent's work for that person better; a trial of a change before keeping it; an automatic change of model, effort or skill switches driven by one person's corrections.

## E. Limits of this reading

- Long pages were read in the parts that matter, not every line: Codex config reference (157 KB), Cursor hooks page (events `afterShellExecution`, `afterMCPExecution`, `afterFileEdit`, `beforeReadFile`, `beforeTabFileRead`, `afterTabFileEdit` are listed by name but their fields were not read), Copilot hooks reference (per-event payloads only for `sessionStart`, `userPromptSubmitted`, `userPromptTransformed`), Copilot admin memory page (only the Dreaming part), Copilot CLI config reference (264 KB, searched by keyword).
- Not opened: VS Code's own docs for hooks and memory (code.visualstudio.com), github.com/openai/codex `docs/`, the Cursor plugins and subagents pages, the Copilot agent-skills page.
- Product names, model names and limits are as printed on 2026-12-25 and may change.

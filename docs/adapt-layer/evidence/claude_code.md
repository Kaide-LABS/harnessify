# Claude Code: what it remembers about a person today, and where an outside layer can plug in

Source: Claude Code's own documentation only, https://code.claude.com/docs/en/ (page index: https://code.claude.com/docs/llms.txt).
Fetch date: 2026-12-25. Pages were fetched as markdown (`<page>.md`) with curl; raw copies are in `/tmp/adapt-read/rival/docs/cc/`.

How to read this file:
- Every claim carries the page it came from. Short URLs: `memory` means https://code.claude.com/docs/en/memory , `hooks` means https://code.claude.com/docs/en/hooks , and so on.
- Text in "quotes" is copied from the page.
- "not found in docs" means I looked in the pages listed below and did not find it.
- "FROM MEMORY" marks anything that comes from my own recollection and not from a page.

Pages read in full: memory, output-styles.
Pages read in part (the sections named in this file, found by heading and by search): hooks (308 KB), settings, settings-reference (503 KB), skills, sub-agents, model-config, cli-reference, env-vars, claude-directory, statusline, plugins/components, plugins/manifest-reference, plugins/mods/overview, plugins/mods/events, plugins/mods/reference, plugins/measure.
Fetched but not read beyond a keyword search: hooks-guide, permissions, commands, features-overview, plugins/overview, plugins/create, plugins/loading, plugins/install.
All pages opened; none failed.

Version notes: the docs name client versions up to about v2.1.348 and models such as Opus 5.5, Fable 5.2. Several features below carry a "requires Claude Code v2.1.x" note; I repeat it where it matters.

---

## 1. Memory

Two mechanisms carry knowledge across sessions (memory): "**CLAUDE.md files**: instructions you write" and "**Auto memory**: notes Claude writes itself based on your corrections and preferences".

Both are only context. "Claude treats CLAUDE.md files and auto memory as context. They aren't enforced configuration. To block an action regardless of what Claude decides, use a PreToolUse hook instead." (memory)

### 1.1 CLAUDE.md (hand-written)

Locations, in load order from broadest to most specific (memory, "Choose where to put CLAUDE.md files"):

| Scope | Location | Shared with |
|---|---|---|
| Managed policy | macOS `/Library/Application Support/ClaudeCode/CLAUDE.md`; Linux and WSL `/etc/claude-code/CLAUDE.md`; Windows `C:\Program Files\ClaudeCode\CLAUDE.md` | all users in the organization |
| User | `~/.claude/CLAUDE.md` (or `CLAUDE.md` in `CLAUDE_CONFIG_DIR`) | "Only you (all projects)" |
| Project | `./CLAUDE.md` or `./.claude/CLAUDE.md` | team, through source control |
| Local | `./CLAUDE.local.md` (add to `.gitignore`) | "Only you (current project)" |

- Managed content can also be put inline with the `claudeMd` key in `managed-settings.json`; "Setting `claudeMd` in user, project, or local settings has no effect." (memory)
- Loading: files in the working directory and in the directories above it load at launch; files in subdirectories load "once Claude reads, writes, or edits another file in that subdirectory". "All discovered files are concatenated into context rather than overriding each other." Within a directory `CLAUDE.local.md` comes after `CLAUDE.md`. (memory)
- Delivery: "CLAUDE.md content is delivered as a user message after the system prompt, not as part of the system prompt itself." (memory)
- Imports: `@path/to/import`; relative to the importing file; "maximum depth of four hops"; imports do not reduce context cost. An import that points outside the working directory from a project file needs a one-time approval dialog. (memory)
- HTML block comments are stripped before injection. (memory)
- Size: "target under 200 lines per CLAUDE.md file"; a file over 4 MiB is skipped. (memory)
- Exclusion: `claudeMdExcludes` setting (globs on absolute paths, any settings layer, arrays merge); cannot exclude the managed file. (memory)
- After `/compact`: "Project-root CLAUDE.md survives compaction: after `/compact`, Claude re-reads it from disk and re-injects it". (memory)
- `AGENTS.md`: read by default only when no `CLAUDE.md`/`CLAUDE.local.md` exists in the working directory or above (v2.1.277+); the "Project instructions" setting has values `claude-md-or-agents-md` (default), `claude-md-and-agents-md`, `claude-md`, `managed-only`; it can be set in `pluginConfigs` under `cc-plugin-agents-md@builtin`, option `instructionFiles`, read only from user settings, `--settings`, or managed settings. (memory)
- `--add-dir` directories do not load their CLAUDE.md unless `CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD=1`. (memory)
- `/init` writes a starting CLAUDE.md; `/import` copies another coding agent's configuration once. (memory)
- `CLAUDE_CODE_DISABLE_CLAUDE_MDS=1`: "prevent loading any CLAUDE.md memory files into context, including user, project, and auto memory files". (env-vars)

### 1.2 `.claude/rules/` (hand-written, optionally path-scoped)

- Project: `.claude/rules/*.md`, found recursively. User: `~/.claude/rules/` ("apply to every project on your machine"). User rules load before project rules; "Neither set overrides the other". (memory)
- "Rules without `paths` frontmatter are loaded at launch with the same priority as `.claude/CLAUDE.md`." (memory)
- Path scope: YAML frontmatter `paths:` (list or comma-separated string of globs, brace expansion allowed). "`paths` is the only field Claude Code reads from a rule; any other field is ignored without an error." (memory)
- When a path-scoped rule loads: "when Claude uses the Read, Write, or Edit tool on a matching file", or views it with a Bash command that counts as a read (`cat`, `head`). Not when a shell command such as `sed -i` changes the file. (memory)
- Pattern base: project rules are relative to the directory holding `.claude`; user rules are relative to the session's primary working directory. (memory)
- Symlinks are supported; a link target outside the working directory is treated like an external import. (memory)
- On-demand files (path-scoped rules, subdirectory CLAUDE.md) have a per-file limit: 40,000 characters on a 200K window; Claude gets only the start plus a note. (memory)

### 1.3 Auto memory (written by Claude)

- What it stores: "As it works, Claude saves four kinds of notes for itself. Claude records the kind as a `type` field in the memory file's frontmatter": `user` ("your role, expertise, and working preferences"), `feedback` ("corrections you give Claude and approaches you confirm"), `project` ("ongoing work, deadlines, and decisions that Claude can't derive from the code or git history"), `reference` ("where to find information outside the project"). (memory)
- What it skips: "anything it can derive from the codebase" and "anything your CLAUDE.md files already say". "Claude doesn't save something every session. It decides what's worth remembering". (memory)
- Explicit request: "When you ask Claude to remember something ... Claude saves it to auto memory. To add instructions to CLAUDE.md instead, ask Claude directly". (memory)
- Where: `~/.claude/projects/<project>/memory/`. "The `<project>` path is derived from the git repository, so all worktrees and subdirectories within the same repo share one auto memory directory." Can be moved with the `autoMemoryDirectory` setting (absolute path or `~/`). (memory)
- Layout: "a `MEMORY.md` index and one topic file per memory" (examples `user_role.md`, `feedback_testing.md`). `MEMORY.md` is "Index, one line per memory, loaded at session start". (memory)
- How much loads: "the first 200 lines or 25KB of `MEMORY.md`, whichever comes first, load at session start". Topic files are not loaded at startup; "Claude reads them on demand using its standard file tools". (memory)
- Upkeep: after a write to `MEMORY.md` Claude Code checks the size; near the limit it reminds Claude to "merge or drop stale entries"; over the limit it returns an error asking for a rewrite. (memory)
- On by default "in local sessions"; off by default in a self-hosted environment outside Claude Tag sessions. (memory)
- Turn off: `/memory` toggle (writes `autoMemoryEnabled` to `~/.claude/settings.json`); `"autoMemoryEnabled": false` in a project settings file for one project; `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` (and `=0` forces it on). `--bare` also skips auto memory. (memory, settings-reference#automemoryenabled, env-vars, cli-reference)
- `/memory` command: "lists your CLAUDE.md, CLAUDE.local.md, and other memory file locations across user and project scopes", opens a file in the editor, toggles auto memory, and offers "Open auto-memory folder". (memory)

### 1.4 The questions asked

| Question | Answer from the docs |
|---|---|
| Automatic or hand-written? | CLAUDE.md and rules: hand-written ("Who writes it: You"). Auto memory: written by Claude ("Who writes it: Claude"). (memory) |
| Scope | CLAUDE.md: "Project, user, or org" plus local. Rules: user or project, optionally by path. Auto memory: "Per repository, shared across worktrees". No user-wide (all-project) auto memory for the main session is documented. Subagent memory can be `user`, `project` or `local` (see section 6). (memory, sub-agents) |
| Can the person see, edit, delete? | Yes. "Auto memory files are plain markdown you can edit or delete at any time." `/memory` opens them. (memory) |
| Is the person told when a memory is saved or used? | A message only: "When you see messages like "Saved 2 memories" or "Recalled 2 memories", Claude is updating or reading its auto memory." (memory) |
| Is evidence shown for a memory (which correction, which session)? | not found in docs. The only recorded metadata are the `type` field and a `modified` timestamp. |
| Measurement of a memory (does it help)? | not found in docs. |
| Expiry | None. "`MEMORY.md` and topic files stay until you or Claude edits or deletes them." They are excluded from the `cleanupPeriodDays` sweep. The `modified` frontmatter field (ISO 8601) "shows how current the fact is, both to you and to Claude". (memory) |
| Trial or probation of a memory before it is kept | not found in docs. |
| Approval before a memory is saved | not found in docs (Claude decides; the person can edit afterwards). |
| Shared across machines | not found in docs. The files live under `~/.claude/` on the local machine; claude-directory lists `projects/<project>/memory/` as "Global only" and not committed. Skills and plugins have a claude.ai sync; nothing of the kind is described for memory. |
| Shared across tools | Auto memory: not found in docs. Instructions: `AGENTS.md` is read so "a repository already set up for other coding agents works"; `/init` and `/import` copy from Cursor, Copilot and others. (memory) |

Related checks the docs offer for hand-written instructions (not for auto memory): `/doctor prompt-audit` looks for outdated or conflicting instruction files and proposes edits (v2.1.283+); `/context all` lists loaded "Memory files"; `/status` warns when a file is too large. (memory)

---

## 2. Does anything besides text in the context change automatically?

From the pages read, nothing in Claude Code changes the model, the effort level, the enabled skills, the tools, the hooks or the settings as a result of what it has learned about a person. What is automatic:

- Auto memory writes notes (text) as in section 1.3. (memory)
- The settings file is written when the person makes a choice: `/model` "saves your choice as the default for new sessions by writing the `model` field in your user settings"; `/effort` saves a per-model level under `modelSettings`; `/output-style` and the `/skills` menu write `.claude/settings.local.json`; `/memory` writes `autoMemoryEnabled`; "Yes, and don't ask again" saves a permission rule. These are the person's own actions. (model-config, settings-reference, output-styles, skills, hooks#configchange)
- The model can change by itself for reasons that have nothing to do with the person: "Automatic model fallback" when a safety classifier flags a request, fallback model chains when a model is overloaded, `opusplan` entering or leaving plan mode. (model-config, hooks#postmodelswitch)
- Skills load themselves by relevance: Claude "can load it automatically when relevant to your conversation"; a skill with `paths` activates on matching files. (skills)
- Usage reports exist but act on nothing: `/skill-doctor` shows "what each of your skills costs and how often it gets used, so you can decide which ones to turn off" (v2.1.252+); `claude plugin details` shows a plugin's context cost. The person decides. (skills, plugins/measure)
- A learned, automatic change of model, effort, skills or checks per person: not found in docs.

---

## 3. Hooks

"Hooks are user-defined shell commands, HTTP endpoints, MCP tool calls, LLM prompts, or subagents that execute automatically at specific points in Claude Code's lifecycle." (hooks)

### 3.1 Handler types (five)

`type`: `"command"`, `"http"`, `"mcp_tool"`, `"prompt"`, `"agent"` ("Agent hooks are experimental and may change"). (hooks#hook-handler-fields)

A sixth kind lives elsewhere: "A plugin can also register hooks as JavaScript functions that Claude Code calls in its own process ... A plugin that does is a mod". See section 8.4. (hooks)

Common handler fields: `type`, `if` (one permission rule such as `"Bash(git *)"`; only on tool events and `PreSkillShellCommand`), `timeout`, `statusMessage`, `once` (skill frontmatter only). Prompt and agent hooks add `prompt` and `model` ("Model to use for evaluation"; this is the model of the hook itself, not of the session). Command hooks can run in the background with `async: true`, and then "can't block or rewrite the result". `onFailure: "block"` makes a failed hook block. (hooks)

Matching hooks "run in parallel". (hooks)

### 3.2 Where hooks are configured

(hooks#hook-locations)

| Location | Scope |
|---|---|
| `~/.claude/settings.json` | all your projects |
| `.claude/settings.json` | one project, committable |
| `.claude/settings.local.json` | one project, not committed |
| Managed policy settings | organization |
| Plugin `hooks/hooks.json` | when the plugin is enabled |
| Skill frontmatter (`hooks`) | from the moment the skill is invoked until the conversation is left |
| Subagent frontmatter (`hooks`) | "While that subagent is running"; a `Stop` hook there becomes `SubagentStop`; ignored for plugin subagents |

- "Hook entries merge across settings levels rather than replacing each other". The same handler in several settings files runs once. (hooks)
- Hooks from settings, managed settings and plugins "also run inside subagents"; the input then carries `agent_id` and `agent_type`. (hooks)
- "Direct edits to hooks in settings files are normally picked up automatically by the file watcher." (hooks)
- `"disableAllHooks": true` turns all hooks off (and the custom status line); "There is no way to disable an individual hook while keeping it in the configuration." Managed `allowManagedHooksOnly` blocks user, project, local and plugin hooks. (hooks, settings-reference)
- `/hooks` is "a read-only browser for your configured hooks". (hooks)

### 3.3 Input common to hooks

JSON on stdin (command) or as POST body (http). (hooks#common-input-fields)

| Field | Meaning |
|---|---|
| `session_id` | current session |
| `prompt_id` | UUID of the user prompt being processed; absent until the first input |
| `transcript_path` | "Path to conversation JSON"; written asynchronously and may lag |
| `cwd` | working directory |
| `scratchpad_dir` | session scratchpad (v2.1.257+) |
| `permission_mode` | `"default"`, `"plan"`, `"acceptEdits"`, `"auto"`, `"dontAsk"`, `"bypassPermissions"`; not on all events |
| `effort` | object with `level` (`"low"` … `"max"`); on events with a tool-use context; also in `$CLAUDE_EFFORT` |
| `model` | ID of the model in use; on events such as `PreToolUse`, `PostToolUse`, `PermissionRequest`, `Stop`, `SubagentStop` (v2.1.345+) |
| `context_window` | object with `context_window_size` (v2.1.345+) |
| `hook_event_name` | event name |
| `agent_id`, `agent_type` | which subagent or `--agent` the hook fired in |

### 3.4 Output common to hooks

- Exit code 0: success; stdout may hold a JSON object. Exit code 2: "stop, don't do this", effect depends on the event (table below). Other codes: non-blocking error. (hooks)
- Universal JSON fields: `continue` (`false` ends the turn), `stopReason`, `suppressOutput` ("Has no effect"), `systemMessage` (shown to the user), `terminalSequence`. (hooks#json-output)
- `additionalContext` (inside `hookSpecificOutput`): "passes a string from your hook into Claude's context window. Claude Code wraps the string in a system reminder". Capped at 10,000 characters. Advice: "Write the text as factual statements rather than imperative system instructions." On resume the saved text is replayed, the hook is not re-run (except `SessionStart`). (hooks#add-context-for-claude)
- Events that accept `additionalContext`: `SessionStart`, `SubagentStart`, `UserPromptSubmit`, `UserPromptExpansion`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PostToolBatch`, `Stop`, `SubagentStop`, `PostModelSwitch`. (hooks)
- Content rewriting: "`PreToolUse`: `updatedInput` ... replaces a tool's arguments before it runs"; "`PermissionRequest`: `updatedInput` inside the `decision` object"; "`PostToolUse`: `updatedToolOutput` replaces the tool's result"; "`UserPromptSubmit`: can't replace the prompt; it only injects `additionalContext` alongside it". (hooks#decision-control)

### 3.5 Setting the model from a hook

- No settings hook can choose the session's model. `PreModelSwitch` can only allow, deny or ask about a switch that "you or a client requested"; it "doesn't accept `"defer"`, `updatedInput`, or `additionalContext`". `PostModelSwitch` can only add context. (hooks#premodelswitch, hooks#postmodelswitch)
- A hook can read the model: `model` in the common input, `model` on `SessionStart`, `from_model`/`to_model` on the two switch events. (hooks)
- Indirect ways a hook's script could affect model or effort that the docs do describe: it may edit a settings file (but `model`, `effortLevel` and `modelSettings` are read "only once, at session start", settings#when-edits-take-effect), and `SessionStart`/`Setup` hooks can write `CLAUDE_ENV_FILE`, which affects later Bash commands, not the session's model (env-vars).
- A mod (in-process plugin hook) can: `turn.step` "send a request to a different model", and `agent.spawn` can "choose a starting agent's model". See section 8.4. (plugins/mods/events, plugins/mods/reference)

### 3.6 Every documented event (35)

Exact names from the table "when each event fires" (hooks#hook-lifecycle). "Blocks on exit 2" and "JSON control" come from hooks#exit-code-2-behavior-per-event and hooks#decision-control. Type column: 5 = command, http, mcp_tool, prompt, agent; 3 = command, http, mcp_tool (hooks#prompt-based-hooks).

| Event | When it fires | Matcher filters | Exit 2 | JSON control | Types |
|---|---|---|---|---|---|
| `SessionStart` | "When a session begins or resumes" | how it started: `startup`, `resume`, `clear`, `compact`, `fork` | no ("Shows stderr to user only") | context only: `additionalContext`, plus `initialUserMessage`, `sessionTitle`, `watchPaths`, `reloadSkills`; plain stdout also becomes context | command, mcp_tool only |
| `Setup` | start with `--init-only`, or `--init`/`--maintenance` in `-p` mode | `init`, `maintenance` | ignored | none | command only |
| `InstructionsLoaded` | "When a CLAUDE.md or `.claude/rules/*.md` file is loaded into context" (start and lazy loads; also AGENTS.md on v2.1.346+) | load reason: `session_start`, `nested_traversal`, `path_glob_match`, `include`, `compact` | ignored | none; "They can't block or modify instruction loading." Input: `file_path`, `memory_type` (`"User"`, `"Project"`, `"Local"`, `"Managed"`), `load_reason`, `globs`, `trigger_file_path`, `parent_file_path` | 3 |
| `UserPromptSubmit` | "When a prompt is submitted, before Claude processes it"; also on scheduled tasks, background subagent reports, messages from other sessions | none | blocks the prompt | `decision: "block"` + `reason`; `additionalContext`; `sessionTitle`; `suppressOriginalPrompt`; plain stdout becomes context. Input adds `prompt`, `session_title`, `attachments`. Default timeout 30 s | 5 |
| `UserPromptExpansion` | "When a user-typed command expands into a prompt, before it reaches Claude" (typed `/skill`) | command name | blocks the expansion | `decision: "block"`; `additionalContext` | 5 |
| `PreSkillShellCommand` | before a skill's injected shell command runs (v2.1.332+) | `Bash`, `PowerShell` | blocks the command | `permissionDecision`; "can only block" | 3 |
| `MessageDisplay` | "While assistant message text is displayed" | none | original text shown | `displayContent` replaces what is on screen only; "the transcript and what Claude sees keep the original" | 3 |
| `PreToolUse` | "Before a tool call executes. Can block it" | tool name (`Bash`, `Edit\|Write`, `mcp__.*`) | blocks the tool call | `hookSpecificOutput`: `permissionDecision` (`"allow"`, `"deny"`, `"ask"`, `"defer"`), `permissionDecisionReason`, `updatedInput` ("Replaces the entire input object"), `additionalContext`. Precedence `deny` > `defer` > `ask` > `allow`. "Deny and ask rules are still evaluated regardless of what the hook returns". Input: `tool_name`, `tool_input`, `tool_use_id` | 5 |
| `PermissionRequest` | "When a tool call needs a permission decision" | tool name | not read as a decision | `hookSpecificOutput.decision.behavior` (`allow`/`deny`), `updatedInput` inside `decision`, and permission update entries so the user is not asked again | command, http, mcp_tool, prompt |
| `PermissionDenied` | "When auto mode denies a tool call" | tool name | ignored | `hookSpecificOutput.retry: true` | 5 |
| `PostToolUse` | "After a tool call succeeds" | tool name | no; "Shows stderr to Claude; the tool already ran" | `decision: "block"` + `reason` (adds the reason next to the result); `additionalContext`; `updatedToolOutput` ("Replaces the tool's output ... before it is sent to Claude"); `updatedMCPToolOutput`; `classifierContext`. Input adds `tool_response`, `duration_ms` | 5 |
| `PostToolUseFailure` | "After a tool call fails" | tool name | no; stderr to Claude | `decision: "block"`; `additionalContext` | 5 |
| `PostToolBatch` | "After a full batch of parallel tool calls resolves, before the next model call" | none | "Stops the agentic loop before the next model call" | `decision: "block"`; `additionalContext` | 5 |
| `Notification` | "When Claude Code sends a notification" | type: `permission_prompt`, `idle_prompt`, `auth_success`, `agent_needs_input`, `agent_completed`, `plugin_notification`, and others | ignored | none | 3 |
| `SubagentStart` | "When a subagent is spawned" (also on resume) | agent type (`general-purpose`, `Explore`, `Plan`, custom names, `^my-plugin:reviewer$`) | no | context only: `additionalContext` | 3 |
| `SubagentStop` | "When a subagent finishes" | agent type | "Prevents the subagent from stopping" | same as `Stop` | 5 |
| `TaskCreated` | "When a task is being created via `TaskCreate`" | none | "Rolls back the task creation" | `decision: "block"` | 5 |
| `TaskCompleted` | "When a task is being marked as completed" | none | prevents completion | `decision: "block"` | 5 |
| `Stop` | "When Claude finishes responding" (not on user interrupt, not on API error) | none | "Prevents Claude from stopping, continues the conversation" | `decision: "block"` + `reason` ("Tells Claude why it should continue"); `hookSpecificOutput.additionalContext` ("Non-error feedback for Claude. The conversation continues"). Input: `stop_hook_active`, `last_assistant_message`, `background_tasks`, `session_crons`. Cap: 8 continuations in a row (`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`). `/goal` is "a built-in shortcut for a session-scoped prompt-based Stop hook" | 5 |
| `StopFailure` | "When the turn ends due to an API error" | error type: `rate_limit`, `authentication_failed`, `billing_error`, `server_error`, `max_output_tokens`, `unknown`, and others | ignored | none | 3 |
| `Interrupt` | "When an interrupt ends the main conversation's turn" | `user`, `session`, `system` | ignored | none | 3 |
| `TeammateIdle` | an agent-team teammate is about to go idle | none | keeps it working | `decision: "block"` | 5 |
| `ConfigChange` | "When a configuration file changes during a session" | source: `user_settings`, `project_settings`, `local_settings`, `policy_settings`, `skills` (`skills` = a Markdown file in user or project `.claude/skills/`, `.claude/commands/`, `.claude/agents/`) | "Blocks the reload that follows the change (except `policy_settings`)" | `decision: "block"`. Input: `source`, `file_path`. Not fired for changes saved from inside the same session by `/permissions`, `/model`, or "Yes, and don't ask again" | 3 |
| `CwdChanged` | working directory changes | none | no | none | 3 |
| `DirectoryAdded` | a working directory is added mid-session | `slash_command`, `register_repo_root` | no | none | 3 |
| `FileChanged` | "When a watched file changes on disk", whatever changed it | literal filenames to watch, e.g. `.envrc\|.env` | no | none | 3 |
| `WorktreeCreate` | a worktree is being created; "Replaces default git behavior" | none | any non-zero exit fails creation | prints the path on stdout / `worktreePath` | 3 |
| `WorktreeRemove` | a hook-created worktree is being removed | none | non-zero exit fails removal | none | 3 |
| `PreCompact` | "Before context compaction" | `manual`, `auto` | "Blocks compaction" | `decision: "block"`; on exit 0 "Claude Code uses its stdout as instructions for the compaction summary". Input: `trigger`, `custom_instructions` | 3 |
| `PostCompact` | "After context compaction completes" | `manual`, `auto` | no | none. Input: `trigger`, `compact_summary` | 3 |
| `PreModelSwitch` | "Before Claude Code applies a model switch that you or a client requested" (v2.1.251+) | canonical name of the target model | "Blocks the model switch" | `permissionDecision` (`"allow"`, `"deny"`, `"ask"`) or `decision: "block"`. Input: `from_model`, `to_model`, `requested_model`, `source`, cost fields | 3 |
| `PostModelSwitch` | "After the session's model changes, including changes Claude Code makes on its own" | canonical name of the new model | no | context only: `additionalContext` or plain stdout, delivered "with the next request after the switch" | 3 |
| `Elicitation` | an MCP server asks the user for input | MCP server name | declines | `action` (accept/decline/cancel), `content` | 3 |
| `ElicitationResult` | after the user answers an elicitation | MCP server name | blocks the response | `action`, `content` | 3 |
| `SessionEnd` | "When a session terminates" | reason: `clear`, `resume`, `logout`, `prompt_input_exit`, `other` | no | none; cannot block. Default timeout 1.5 s (raise with per-hook `timeout` up to 60 s or `CLAUDE_CODE_SESSIONEND_HOOKS_TIMEOUT_MS`). Input: `reason` | 3 |

Notes:
- "If you add a `matcher` field to an event without matcher support, it is silently ignored." A matcher of only letters, digits, `_`, `-`, spaces, `,` and `|` is an exact string or list; anything else is an unanchored JavaScript regular expression. (hooks#matcher-patterns)
- `PreToolUse` on the `Skill` tool "fires only when Claude calls the tool, but typing `/skillname` directly bypasses `PreToolUse`"; `UserPromptExpansion` covers that path. (hooks#userpromptexpansion)
- `PostToolUse` with `Edit|Write` does not fire when Bash or an outside process rewrites the file; `FileChanged` does. (hooks#posttooluse)
- Details I did not read: the full input schemas of `SubagentStart`, `SubagentStop`, `TaskCreated`, `TaskCompleted`, `TeammateIdle`, `Notification`, `Elicitation*`, `Worktree*`, and the per-tool `tool_input` schemas.

---

## 4. Settings files

### 4.1 Locations and precedence

(settings)

| Scope | File |
|---|---|
| User | `~/.claude/settings.json` |
| Shared project | `.claude/settings.json` |
| Project local | `.claude/settings.local.json` |
| Managed | `managed-settings.json` and other managed sources (MDM, server-managed) |

"Settings precedence, highest first: managed settings, command line, project local, shared project, user." The command line level is `--settings <file-or-json>`, "for one session only"; it "can't set `Managed` or `Global config` keys or some user settings keys". (settings)

- "Environment variables aren't a level in this stack." Each variable/key pair has its own rule. An `env` block inside a settings file is an ordinary key. (settings)
- "When you set the same list key, such as `permissions.allow`, in more than one file, Claude Code combines the lists". (settings)
- Live reload: "Claude Code watches your settings files and reloads them when they change, so it applies most edits to the running session without a restart, including edits to `permissions`, `hooks`". Exceptions read "only once, at session start": `model`, `effortLevel`, `modelSettings`. (settings#when-edits-take-effect)
- Files are strict JSON. `/status` shows the "Setting sources" in use. `--setting-sources user,project,local` picks which file sources load. (settings, cli-reference)

### 4.2 Keys an outside layer would care about

All from settings-reference unless noted. "Any file" means any of the four scopes.

| Key | What it does | Scope | Notes |
|---|---|---|---|
| `model` | "Set the model every new session uses" | Any file | `--model` > `ANTHROPIC_MODEL` > this key. Read at session start only |
| `effortLevel` | default effort "for models you haven't saved a level for"; values `"low"`, `"medium"`, `"high"`, `"xhigh"` (not `max`) | Any file | "In your user settings file, `~/.claude/settings.json`, Claude Code ignores this key for Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2, and newer models." Works in project, local, managed, `--settings`. `--effort` beats it; `CLAUDE_CODE_EFFORT_LEVEL` beats both |
| `modelSettings` | per-model object with `effortLevel`, `maxEffortLevel`, `autoCompactWindow` (v2.1.251+) | Any file | `/effort` writes here |
| `maxEffortLevel` | cap on effort (v2.1.267+) | Any file | lowest cap across scopes applies |
| `availableModels` | "Restrict which models users can pick" | Any file | a managed list replaces the others |
| `deniedModels`, `availableModelsMatch` | block models / exact-version matching | Managed | |
| `fallbackModel` | backup models when the primary is overloaded | Any file | |
| `outputStyle` | "Select an output style by name" | Any file | applies "starting with your next message" |
| `statusLine` | "Run your own command to render a status line"; object with `type: "command"`, `command`, optional `padding`, `refreshInterval`, `hideVimModeIndicator` | Any file | |
| `hooks` | hook configuration (section 3) | Any file | merges across levels |
| `disableAllHooks` | turns off hooks, custom status line, custom file suggestion | Any file | |
| `permissions` (`allow`, `ask`, `deny`, `defaultMode`, `additionalDirectories`, …) | permission rules | Any file | lists merge |
| `env` | "Set environment variables for every session and its subprocesses" | Any file | |
| `enabledPlugins` | "Turn individual plugins on or off", object of `plugin-name@marketplace-name` → Boolean | Any file | written by `/plugin` and `claude plugin enable` |
| `extraKnownMarketplaces` | register marketplaces for a repository | Any file | |
| `pluginConfigs` | stored answers of a plugin's configuration dialog | User or managed | |
| `skillOverrides` | "Hide or collapse a skill without editing its `SKILL.md`" (see 4.3) | Any file | |
| `disableBundledSkills` | turn off the skills shipped with Claude Code | Any file | |
| `disableSkillShellExecution` | stop skills running inline shell | Any file | |
| `skillListingBudgetFraction`, `skillListingMaxDescChars` | size of the skill listing in context | Any file | |
| `agent` | "Run the main thread as a named subagent, so Claude Code applies that subagent's system prompt, tool restrictions, and model to your session" | Any file | `--agent` beats it |
| `autoMemoryEnabled` | Boolean, default `true`; "When `false`, Claude doesn't read from or write to the auto memory directory" | Any file | `CLAUDE_CODE_DISABLE_AUTO_MEMORY` beats it "in either direction" |
| `autoMemoryDirectory` | where auto memory is stored | Any file | |
| `claudeMdExcludes` | skip CLAUDE.md or rules files | Any file | |
| `claudeMd` | inline managed instructions | Managed | |
| `allowManagedHooksOnly`, `strictPluginOnlyCustomization` | organization locks on hooks, skills, agents, MCP | Managed | |
| `language` | response language | Any file | |

### 4.3 Turning skills on or off for one project through a settings file

Three documented mechanisms (skills):

1. `skillOverrides` setting: object of skill name → `"on"` (name and description listed to Claude), `"name-only"`, `"user-invocable-only"` (hidden from Claude, `/name` still works), `"off"` (hidden from both). "A skill that is absent from `skillOverrides` is treated as `"on"`." "The `/skills` menu writes to `.claude/settings.local.json`." Limit: "Skills from plugins installed from a marketplace aren't affected by `skillOverrides`. Manage those through `/plugin` instead." (skills#override-skill-visibility-from-settings, settings-reference#skilloverrides)
2. Permission rules on the Skill tool, in `permissions.deny` / `permissions.allow`: `Skill` (deny all), `Skill(name)` "for exact match", `Skill(name *)` "for prefix match with any arguments". "When you add allow rules, Claude isn't limited to the skills they name." (skills#restrict-claudes-skill-access)
3. For plugin skills: `enabledPlugins` (whole plugin on or off). (settings-reference#enabledplugins)

Inside the skill file itself: `disable-model-invocation: true` and `user-invocable: false` (section 5). Per session: `--disable-slash-commands` "Disable all skills and commands for this session". (cli-reference)

Subagents are turned off with `permissions.deny` entries of the form `Agent(subagent-name)`. (sub-agents#disable-specific-subagents)

---

## 5. Skills

Locations (skills#choose-where-skills-load):

| Level | Path |
|---|---|
| Enterprise | `.claude/skills/<skill-name>/SKILL.md` in the managed settings directory |
| Personal | `~/.claude/skills/<skill-name>/SKILL.md` |
| Project | `.claude/skills/<skill-name>/SKILL.md` |
| Nested | `<subdir>/.claude/skills/<skill-name>/SKILL.md` |
| Additional directory | `.claude/skills/...` in a `--add-dir` directory |
| Plugin | `<plugin>/skills/<skill-name>/SKILL.md`, invoked as `/plugin-name:skill-name` |
| claude.ai account | skills synced from the account (stored in `~/.claude/skills/synced/`) |

Older format: `.claude/commands/*.md`, same frontmatter "except `name` and `paths`". (skills)

Live edits: "When you add, edit, or remove a skill under `~/.claude/skills/`, the project `.claude/skills/`, or a `.claude/skills/` inside an `--add-dir` directory, Claude Code picks up the change within the current session." Otherwise `/reload-skills`. A `SessionStart` hook can return `reloadSkills`. (skills, hooks)

Frontmatter fields, every one in the table (skills#frontmatter-reference). "All fields are optional." Unknown fields are ignored without an error.

| Field | Meaning |
|---|---|
| `name` | command name; defaults to the directory name |
| `description` | "What the skill does and when to use it. Claude uses this to decide when to apply the skill." |
| `when_to_use` | extra trigger text; with `description` cut at 1,536 characters in the listing |
| `argument-hint` | autocomplete hint |
| `arguments` | named positional arguments |
| `disable-model-invocation` | `true` = "prevent Claude from automatically loading this skill"; the description is then not in context |
| `user-invocable` | `false` = hidden from the `/` menu, only Claude invokes it |
| `allowed-tools` | "Tools Claude can temporarily use without asking permission once this skill is invoked" |
| `disallowed-tools` | tools denied while the skill is active |
| `model` | "Model for the turn when you run this skill with `/name`. Accepts `/model` values, or `inherit` ... When Claude runs the skill, the session keeps its model." With `context: fork` it is the forked subagent's model |
| `effort` | "Effort level for the rest of the current turn. Overrides the session effort level, but not the `CLAUDE_CODE_EFFORT_LEVEL` environment variable." Options `low`, `medium`, `high`, `xhigh`, `max` |
| `context` | `fork` = run in a subagent that does not see the conversation |
| `agent` | subagent type used with `context: fork` |
| `background` | with `context: fork`; `false` = wait for the result |
| `hooks` | hook definitions scoped to the skill |
| `paths` | "Glob patterns for the files that activate this skill" |
| `shell` | `bash` or `powershell` for injected commands |
| `metadata` | free-form map; "Claude Code doesn't act on its contents" |
| `license`, `compatibility` | accepted, not acted on |

So a skill sets model and effort only for its own turn or its own forked subagent, and `model` applies in the main conversation only when the person types `/name`. (skills)

Lifecycle: skill descriptions are in context every turn; the full text enters when invoked and "stays there across later turns". (skills)

Measurement: `/skill-doctor` (usage and context cost per skill; flags "skills in the listing that have never been invoked"). Skill evaluation with the `skill-creator` plugin is described under "Evaluate and iterate on a skill" (not read in detail). (skills)

---

## 6. Subagents

Locations and priority (sub-agents#choose-the-subagent-scope): managed settings (1, highest); `--agents` CLI flag, JSON, current session (2); `.claude/agents/` (3); `~/.claude/agents/` (4); plugin `agents/` directory (5). Markdown files with YAML frontmatter; the body is the system prompt.

Frontmatter fields (sub-agents#frontmatter-reference). "Only `name` and `description` are required." Multi-word names are camelCase.

| Field | Meaning |
|---|---|
| `name` | identifier; hooks receive it as `agent_type` |
| `description` | "When Claude should delegate to this subagent" |
| `tools` | allowed tools; inherits all if omitted |
| `disallowedTools` | tools removed |
| `model` | `sonnet`, `opus`, `haiku`, `fable`, a full model ID, or `inherit` |
| `permissionMode` | `default`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions`, `plan` (ignored for plugin subagents) |
| `maxTurns` | turn limit |
| `autoCompactWindow` | lower compaction window |
| `skills` | "Skills to preload into the subagent's context at startup. The full skill content is injected" (up to 32) |
| `mcpServers` | extra MCP servers (ignored for plugin subagents) |
| `hooks` | hooks scoped to the subagent (ignored for plugin subagents) |
| `memory` | "Persistent memory scope: `user`, `project`, or `local`. Enables cross-session learning" |
| `background` | keep in the background |
| `omitClaudeMd` | start without user, project and local CLAUDE.md |
| `effort` | "Effort level when this subagent is active. Overrides the session effort level, but not the `CLAUDE_CODE_EFFORT_LEVEL` environment variable." |
| `isolation` | `worktree` |
| `color` | display color |
| `initialPrompt` | first user turn when run as the main agent (ignored for plugin subagents) |
| `experimental` | map; `cacheTtl` key |

Per-subagent persistent memory (sub-agents#enable-persistent-memory):

| `memory` value | Directory |
|---|---|
| `user` | `~/.claude/agent-memory/<name-of-agent>/` |
| `project` | `.claude/agent-memory/<name-of-agent>/` (shareable through version control; "the recommended default scope") |
| `local` | `.claude/agent-memory-local/<name-of-agent>/` |

- The subagent "uses this directory to build up knowledge over time, such as your preferences, your corrections, and project decisions."
- Its system prompt gets instructions for the directory and "the first 200 lines or 25KB of `MEMORY.md`".
- "Subagent memory is part of auto memory": turning auto memory off disables it.
- Note that `memory: user` gives a user-wide memory for a subagent, which the main session's auto memory does not have.

Model of a subagent, first that applies (sub-agents#choose-a-model): 1. the per-invocation `model` parameter Claude passes; 2. the `model` field in its definition; 3. `CLAUDE_CODE_SUBAGENT_MODEL`; 4. the main conversation's model. `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` forces one model on all subagents (v2.1.257+). "If an installed mod sets a model in its `agent.spawn` hook, Claude Code uses that model in place of the per-invocation parameter."

Effort of a subagent (sub-agents#choose-an-effort-level): per-invocation `effort` parameter (v2.1.292+) > `effort` field; `CLAUDE_CODE_EFFORT_LEVEL` beats both; default for subagents `CLAUDE_CODE_SUBAGENT_EFFORT` (v2.1.315+).

Whole session as an agent: `--agent <name>` or the `agent` setting. (cli-reference, settings-reference)

---

## 7. Setting model and effort: every documented way

### Model, main session

Priority order as the docs list it (model-config#setting-your-model):
1. `/model <alias|name>` during the session, or the picker. `Enter` saves as default (writes `model` in user settings); `s` switches "for this session only".
2. `claude --model <alias|name>` at startup.
3. `ANTHROPIC_MODEL=<alias|name>`.
4. The `model` key in a settings file (also through `--settings '{"model": "..."}'`).
5. `ANTHROPIC_DEFAULT_MODEL=<alias|name>` (v2.1.236+), only "when none of these selects a model".

Also: an organization default model and `availableModels` can override or restrict. From outside the session, an Agent SDK host or Remote Control can send a `set_model` request. (model-config, hooks#premodelswitch)

A running session's model changes only by `/model`, the picker, `/config`, fast mode, a `set_model` request, automatic fallback, or `opusplan`. Editing the `model` key in a file does not reach a running session. (settings, hooks)

### Model, per skill and per subagent

- Skill frontmatter `model` (turn only, and only when typed as `/name`; or the fork's model). (skills)
- Subagent frontmatter `model`; Agent tool `model` parameter; `CLAUDE_CODE_SUBAGENT_MODEL`; `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`. (sub-agents)
- Prompt/agent hook `model` field: the model that evaluates the hook. (hooks)
- Mod: `turn.step` and `agent.spawn`. (plugins/mods)

### Effort

Resolution order for the session, first that applies (model-config#adjust-effort-level):
1. `CLAUDE_CODE_EFFORT_LEVEL` environment variable (`low`, `medium`, `high`, `xhigh`, `max`; `auto` or `unset` sends none).
2. "A level you pick in the session, such as with `/effort`, the `/model` picker, or `applyFlagSettings()`".
3. "Launching with `--effort`" (`low`, `medium`, `high`, `xhigh`, `max`, or `ultracode`).
4. Settings: per-model `modelSettings` or top-level `effortLevel`.
5. The model's default effort (`medium` for Fable 5.2, Opus 5.5 and later, Sonnet 5.5 and later, Haiku 5.5).

Other ways: `Shift+Up`/`Shift+Down` (session only); the word `ultrathink` in a prompt (one turn, can raise to `xhigh`); skill `effort` (until the end of the turn); subagent `effort`; `CLAUDE_CODE_SUBAGENT_EFFORT`; `maxEffortLevel` as a cap. "While either one applies, the skill or subagent runs at its level, whatever level you launch with, save, or pick. If `CLAUDE_CODE_EFFORT_LEVEL` is set, that level applies instead." (model-config)

No hook output field sets effort: not found in docs. Hooks can read it (`effort.level`, `$CLAUDE_EFFORT`). (hooks)

### System prompt text at launch

`--append-system-prompt`, `--append-system-prompt-file` (append); `--system-prompt`, `--system-prompt-file` (replace). (cli-reference)

---

## 8. Output styles, status line, plug-ins, mods

### 8.1 Output styles

- What: "a set of instructions that sets Claude's role, tone, and response format for every response in a session". Built-in besides Default: Proactive, Concise, Explanatory, Learning. "Claude Code sends the active style's instructions with every request." Not enforced: "It doesn't guarantee that something always happens or never happens." (output-styles)
- Stored: user `~/.claude/output-styles`; project `.claude/output-styles` (every such directory up to the repository root); managed `.claude/output-styles` in the managed settings directory. Markdown with frontmatter `name`, `description`, `keep-coding-instructions`, `force-for-plugin`. (output-styles)
- Selected: `/output-style <style>`, `/config`, or the `outputStyle` key. "The command and both menus save your choice to `.claude/settings.local.json`". A mid-session switch applies "starting with your next message"; a new or edited style file needs a restart of the terminal session. (output-styles)

### 8.2 Status line

- Configured with the `statusLine` settings key (`type: "command"`, `command`, optional `padding`, `refreshInterval`, `hideVimModeIndicator`) or the `/statusline` command. The script gets JSON on stdin (model, context window, cost and more) and prints text. Display only. (settings-reference#statusline, statusline)
- Turned off by `disableAllHooks`; under `allowManagedHooksOnly` only the managed value runs. (settings-reference)

### 8.3 Can a plug-in ship or change the output style or status line?

- Output style: yes. "Plugins can also ship output styles in an `output-styles/` directory." (output-styles) "A plugin can include color themes and output styles. Both appear in the same pickers as the user's own." It appears in `/output-style` "as `<plugin>:<name>`"; manifest key `outputStyles`. (plugins/components#themes-and-output-styles)
- A plug-in can also force its style: `force-for-plugin`: "Plugin output styles only. Set to `true` to apply this style automatically whenever the plugin is enabled. Overrides the user's `outputStyle` setting. If multiple enabled plugins set this, Claude Code uses the first one loaded." (output-styles#frontmatter-reference)
- Status line: a statement that a plug-in can set the `statusLine` setting was not found in docs (searched all fetched plugin pages for "statusLine" and "status line"). What the docs do say: a mod can draw "a pane beside the transcript or a band above the prompt" and "replace or restyle parts Claude Code draws itself". (plugins/mods/overview)
- A `settings.json` file inside a plug-in, and which keys it may hold: not found in docs (the manifest reference and standard layout list no such file). FROM MEMORY: earlier versions of the plugin reference described a plugin-root `settings.json` limited to the `agent` and `subagentStatusLine` keys; the pages fetched today do not mention it, and "subagentStatusLine" appears in none of them.

### 8.4 What else a plug-in may ship

Standard layout (plugins/manifest-reference#standard-layout):

| Component | Default location |
|---|---|
| Manifest | `.claude-plugin/plugin.json` (optional; only `name` required) |
| Skills | `skills/<name>/SKILL.md` |
| Commands | `commands/` |
| Agents | `agents/` |
| Hooks | `hooks/hooks.json` ("in the same shape as the `hooks` object in `settings.json`") |
| MCP servers | `.mcp.json` |
| LSP servers | `.lsp.json` |
| Output styles | `output-styles/` |
| Workflows | `workflows/` |
| Themes | `themes/` |
| Monitors | `monitors/monitors.json` |
| Executables | `bin/` (on the Bash tool's `PATH`) |

Also: `userConfig` (values asked from the user, stored under `pluginConfigs`), `channels`, `dependencies`, `defaultEnabled`. Data that survives updates: `${CLAUDE_PLUGIN_DATA}` → `~/.claude/plugins/data/<id>/`. (plugins/manifest-reference, plugins/components)

Limits:
- "A `CLAUDE.md` at the plugin root isn't loaded as context ... To include instructions that load into Claude's context, put them in a skill." (plugins/manifest-reference)
- Plugin agents: `permissionMode`, `hooks`, `mcpServers`, `initialPrompt` are ignored; `model`, `effort`, `skills`, `memory`, `tools` are supported. (plugins/components)
- `skillOverrides` does not reach marketplace plugin skills. (skills)
- Enabling: `enabledPlugins` in any settings file; `--plugin-dir` for one session; a personal or project skill folder with `.claude-plugin/plugin.json` loads as plugin `<name>@skills-dir`. Project-scope plugins need the workspace trust check. (settings-reference, cli-reference, skills, plugins/loading)

Mods: plug-ins with in-process code (plugins/mods/overview, events, reference):
- "A mod is a plugin that changes how Claude Code looks and behaves. It's made of JavaScript or TypeScript event handlers". Files: `hooks/hooks.json` with `modules: ["./register.js"]` and the module exporting `register(on, options)`.
- Documented events that matter here: `prompt.submit` (rewrite the prompt text, add `context` only Claude reads, or `{ drop }`); `prompt.section` ("each section of the system prompt"), `prompt.context`, `skill.prompt` (a skill's text); `tool.call` / `tool.check` (guard, change, answer a tool call); `tool.offer` (change the tool list); `turn.step` ("To send a request to a different model, pass `next` the event with `model` changed, as in `yield* next({ ...e, model: 'haiku' })`"); `agent.spawn` ("To choose a starting agent's model, call `next({ ...e, model })`"); `settings.read` (change or refuse a settings read, including "Claude Code's own read", v2.1.304+; per-source keys such as `env` are not affected); `telemetry.log`; `classic.<EventName>` for every settings hook event, for example `classic.Stop`.
- Cautions in the docs: "A mod is code that runs with your permissions." On Team or Enterprise logins a "built-in guard" can skip some hooks (`settings.read`, `telemetry.log`, `classic.*`) of mods the user installed. `disableAllHooks` stops installed mods too. Mods behave differently in `claude -p` and cloud sessions ("Where mods run", not read).
- The full event list is in a type-declaration file on GitHub, which is outside the documentation site and was not fetched.

---

## 9. Extension points an outside adapt layer could use (exact documented names)

Text that Claude reads (not enforced):
1. `~/.claude/CLAUDE.md`, `./CLAUDE.md`, `./.claude/CLAUDE.md`, `./CLAUDE.local.md`, with `@path` imports.
2. `.claude/rules/*.md` and `~/.claude/rules/*.md`, with `paths:` frontmatter for path scope.
3. Auto memory directory `~/.claude/projects/<project>/memory/` (`MEMORY.md` index plus topic files with `type` and `modified` frontmatter); settings `autoMemoryEnabled`, `autoMemoryDirectory`; subagent `memory: user|project|local`.
4. Output styles: `~/.claude/output-styles`, `.claude/output-styles`, key `outputStyle`; plugin `output-styles/` with `force-for-plugin`.
5. Hook `additionalContext` on `SessionStart`, `UserPromptSubmit`, `UserPromptExpansion`, `PreToolUse`, `PostToolUse`, `PostToolUseFailure`, `PostToolBatch`, `Stop`, `SubagentStop`, `SubagentStart`, `PostModelSwitch`; `PreCompact` stdout as compaction instructions.
6. `--append-system-prompt`, `--append-system-prompt-file`.

Signals coming in (observation):
7. Hooks `UserPromptSubmit` (`prompt`), `PostToolUse` / `PostToolUseFailure` (`tool_input`, `tool_response`), `Stop` (`last_assistant_message`), `Interrupt`, `PermissionRequest`, `PermissionDenied`, `SessionStart`, `SessionEnd`, `PreCompact` / `PostCompact` (`compact_summary`), `InstructionsLoaded` (which rule file loaded and why), `ConfigChange`, `PreModelSwitch` / `PostModelSwitch`, `FileChanged`; common fields `session_id`, `prompt_id`, `transcript_path`, `cwd`, `model`, `effort`, `agent_type`.
8. The transcript file at `transcript_path`.
9. `/skill-doctor`, `claude plugin details` (usage and cost reports).

Checks run by code (enforced):
10. `PreToolUse` with `permissionDecision` (`allow`/`deny`/`ask`/`defer`) and `updatedInput`; exit code 2.
11. `PostToolUse` with `decision: "block"`, `updatedToolOutput`.
12. `Stop` / `SubagentStop` with `decision: "block"` and `reason` (keep working until a check passes); `TaskCompleted`; `PostToolBatch`.
13. `UserPromptSubmit` with `decision: "block"`.
14. `permissions.allow` / `permissions.ask` / `permissions.deny` rules in settings.
15. Hook handler types `command`, `http`, `mcp_tool`, `prompt`, `agent`; fields `matcher`, `if`, `timeout`, `async`, `onFailure`.

Skills on or off:
16. `skillOverrides` (`"on"`, `"name-only"`, `"user-invocable-only"`, `"off"`) in any settings file.
17. Permission rules `Skill`, `Skill(name)`, `Skill(name *)`; `Agent(subagent-name)` for subagents.
18. Skill frontmatter `disable-model-invocation`, `user-invocable`, `paths`, `description`, `when_to_use`.
19. `enabledPlugins`; `disableBundledSkills`; `--disable-slash-commands`.
20. Adding or removing files under `~/.claude/skills/` or `.claude/skills/` (picked up live; `reloadSkills` from a `SessionStart` hook).

Model and effort:
21. New sessions: `model`, `effortLevel` (not honoured in user settings for the newest models), `modelSettings`, `maxEffortLevel`, `availableModels`, `fallbackModel` in settings; `--settings`, `--model`, `--effort`; `ANTHROPIC_MODEL`, `ANTHROPIC_DEFAULT_MODEL`, `CLAUDE_CODE_EFFORT_LEVEL` (also through the settings `env` block).
22. Per skill: frontmatter `model`, `effort`, `context: fork`, `agent`.
23. Per subagent: frontmatter `model`, `effort`; `CLAUDE_CODE_SUBAGENT_MODEL`, `CLAUDE_CODE_SUBAGENT_MODEL_FORCE`, `CLAUDE_CODE_SUBAGENT_EFFORT`; `--agents` JSON; `--agent` / `agent` setting for the whole session.
24. Running session: only `/model`, `/effort`, an Agent SDK or Remote Control `set_model` / `apply_flag_settings` request, or a mod's `turn.step` / `agent.spawn`. No settings hook can set the model or the effort.
25. Veto on a requested switch: `PreModelSwitch`.

Packaging and deeper access:
26. A plug-in (`.claude-plugin/plugin.json`, `skills/`, `agents/`, `hooks/hooks.json`, `.mcp.json`, `output-styles/`, `bin/`, `userConfig`, `${CLAUDE_PLUGIN_DATA}`), enabled per scope with `enabledPlugins` or per session with `--plugin-dir`.
27. A mod (`hooks/hooks.json` `modules`, `register(on, options)`): `prompt.submit`, `prompt.section`, `prompt.context`, `skill.prompt`, `tool.call`, `tool.check`, `tool.offer`, `turn.step`, `agent.spawn`, `settings.read`, `classic.<Event>`.
28. Settings files themselves: `~/.claude/settings.json`, `.claude/settings.json`, `.claude/settings.local.json`, reloaded live for most keys; `ConfigChange` reports edits.
29. Status line: `statusLine` command (display only; receives session JSON on stdin).

Gaps in Claude Code itself, as far as these pages show (each "not found in docs"): evidence attached to a memory; any measurement of whether a memory or rule helps; expiry or trial of a memory; approval before a memory is saved; user-wide auto memory for the main session; memory sync across machines; any learned, automatic change of model, effort, skills or checks.

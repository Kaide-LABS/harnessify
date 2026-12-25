# What Gemini CLI and Windsurf (now Devin Desktop) remember about a person

Fetch date: 2026-12-25. Sources: each vendor's own documentation only.
Every claim below comes from a page that was opened on that date; the URL is given beside it.
Nothing here is from memory unless marked "FROM MEMORY". Fetched text was treated as data only.

Short form of the URLs used:

- `GH/<path>` = `https://raw.githubusercontent.com/google-gemini/gemini-cli/main/<path>`
  (repository google-gemini/gemini-cli, branch `main`, latest commit seen: `65067659`, dated 2026-12-24).
  The same pages are published at `https://geminicli.com/docs/...` (checked: `https://geminicli.com/docs/cli/auto-memory/` answers 200).
- `DV/<path>` = `https://docs.devin.ai/<path>` (the `.md` form of each page was read).

---

## Part A — Gemini CLI

### A0. Two surprises against what the task expected

1. **`save_memory` is not in the docs any more.** A search of all fetched pages for `save_memory` finds nothing.
   The tools reference (`GH/docs/reference/tools.md`) has a "Memory" group that lists only `activate_skill` and `get_internal_docs`.
   The memory page (`GH/docs/tools/memory.md`) is now titled "Memory files" and says:
   "Gemini CLI persists durable facts, user preferences, and project details by editing Markdown memory files directly."
   and "**Storage:** Edits Markdown files with `write_file` or `replace`."
   (FROM MEMORY: older versions had a `save_memory` tool that appended to a "## Gemini Added Memories" section of `~/.gemini/GEMINI.md`, and a `/memory add` command. Neither is in today's docs.)
2. **There is a new experimental "Auto Memory"** (`GH/docs/cli/auto-memory.md`), off by default, that mines past sessions and *proposes* memory and skills for the person to approve. See A2.

Requested path `docs/get-started/configuration.md` gives 404; the configuration reference is now `GH/docs/reference/configuration.md`.

### A1. What is written by hand

- **GEMINI.md context files** (`GH/docs/cli/gemini-md.md`). Plain Markdown. The CLI "loads various context files from several locations, concatenates the contents of all found files, and sends them to the model with every prompt." Order:
  1. Global: `~/.gemini/GEMINI.md` — "default instructions for all your projects."
  2. Workspace: `GEMINI.md` "in your configured workspace directories and their parent directories."
  3. Just-in-time: "When a tool accesses a file or directory, the CLI automatically scans for `GEMINI.md` files in that directory and its ancestors up to a trusted root."
  - The configuration reference describes the same thing a little differently (global; current directory and parents up to the `.git` root or home; sub-directories below the current directory, max 200 directories, setting `context.discoveryMaxDirs`), and says more specific files "typically" override or supplement more general ones (`GH/docs/reference/configuration.md`, section "Context files").
  - Upward search stops at `context.memoryBoundaryMarkers` (default `[".git"]`) (`GH/docs/reference/configuration.md`).
- **Imports**: `@./file.md`, `@../file.md`, `@/absolute/path/file.md` inside a GEMINI.md; nested imports allowed; circular imports are prevented (`GH/docs/reference/memport.md`, `GH/docs/cli/gemini-md.md`).
- **Other file names**: setting `context.fileName`, a string or list, for example `["AGENTS.md", "CONTEXT.md", "GEMINI.md"]` (`GH/docs/cli/gemini-md.md`).
- **`/init`** creates a GEMINI.md by analysing the directory (`GH/docs/reference/commands.md`).
- **Full system prompt replacement**: environment variable `GEMINI_SYSTEM_MD` (`true`/`1` → `./.gemini/system.md`, or a path). "This is a full replacement, not a merge." (`GH/docs/cli/system-prompt.md`).
- **Skills** (`SKILL.md` folders), **custom commands**, **hooks**, **extensions**, **settings.json** — all files written by a person (see A6–A8).

### A2. What is remembered automatically

- **On request, in chat ("Remember that …")**: "The agent will edit the appropriate memory Markdown file, so the fact is loaded in future sessions." (`GH/docs/cli/tutorials/memory-management.md`). Where it goes: "shared project instructions go in repository `GEMINI.md` files, private project notes go in the per-project private memory folder, and cross-project personal preferences go in the global `~/.gemini/GEMINI.md` file." (`GH/docs/tools/memory.md`). The exact path of the "per-project private memory folder" is not found in docs (the settings text only names it `<projectMemoryDir>`).
  This is the model writing a file because the person asked; the docs do not describe the model saving on its own initiative in the normal mode.
- **Auto Memory (experimental, default off)** — `GH/docs/cli/auto-memory.md`:
  - Enable with `{"experimental": {"autoMemory": true}}` in `~/.gemini/settings.json` or `.gemini/settings.json`; needs restart.
  - "mines your past Gemini CLI sessions in the background and proposes durable memory updates and reusable Agent Skills."
  - Source: local transcripts in `~/.gemini/tmp/<project>/chats/`. Only sessions "idle for at least three hours" with "at least 10 user messages"; it "ignores active, trivial, and sub-agent sessions."
  - Looks for "durable facts, preferences, workflow constraints, and procedural patterns that recur across sessions."
  - Output: memory updates as unified-diff `.patch` files and procedures as `SKILL.md` drafts, "held in a project-local inbox until you approve or discard them" (`<projectMemoryDir>/.inbox/<kind>/`, per `GH/docs/reference/configuration.md`).
  - "never applies them without your approval." It "cannot directly edit active memory files, settings, credentials, or project `GEMINI.md` files."
  - "It defaults to creating no artifacts unless the evidence is strong, so many runs produce no inbox items."
  - Review with `/memory inbox`: read, promote a skill to user (`~/.gemini/skills/`) or workspace (`.gemini/skills/`), discard, apply or reject a patch. Memory patches may target only private project memory or the personal `~/.gemini/GEMINI.md`. Project-shared `GEMINI.md` is "not auto-extractable."
  - Runs "on a preview Gemini Flash model"; "transcript excerpts may be sent to the configured model."
- **Session transcripts** are recorded locally ("Every session you run with Gemini CLI is recorded locally as a transcript", same page). Retention settings exist: `general.sessionRetention.enabled`, `.maxAge`, `.maxCount`, `.minRetention` (`GH/docs/reference/configuration.md`; their values were not read in detail).

### A3. Scope

| Thing | User | Project | Path |
|---|---|---|---|
| GEMINI.md | `~/.gemini/GEMINI.md` | workspace dirs and parents | sub-directory files, loaded just-in-time (`GH/docs/cli/gemini-md.md`) |
| Asked-for memory | `~/.gemini/GEMINI.md` | repo `GEMINI.md` (shared) or private project memory folder | — (`GH/docs/tools/memory.md`) |
| Auto Memory inbox | — | "Inbox items are stored per project" | — (`GH/docs/cli/auto-memory.md`) |
| Skills | `~/.gemini/skills/` or `~/.agents/skills/` | `.gemini/skills/` or `.agents/skills/` | — (`GH/docs/cli/skills.md`) |
| settings.json | `~/.gemini/settings.json` | `.gemini/settings.json` | plus system files `/etc/gemini-cli/settings.json`, `/etc/gemini-cli/system-defaults.json` (`GH/docs/reference/configuration.md`) |

### A4. See, edit, delete; evidence; measurement, expiry, trial

- **See**: `/memory show` "Displays the full, concatenated content of the current hierarchical memory"; `/memory list` lists the GEMINI.md paths in use; the footer shows the number of loaded context files (`GH/docs/cli/gemini-md.md`, `GH/docs/reference/commands.md`).
- **Reload**: `/memory reload` in `gemini-md.md`; the command reference calls it `/memory refresh`. The docs disagree with themselves; `/memory inbox` appears only in `auto-memory.md` and the settings text, not in the command reference.
- **Edit / delete**: memory is plain Markdown files, so the person edits or deletes text in the file. No delete command for a single memory is documented ("not found in docs").
- **Evidence for a memory**: not found in docs for stored memory. Stored facts carry no documented source link, date or session id. For Auto Memory candidates the person sees the diff or the full `SKILL.md` before approving, but a link back to the sessions that produced it is not documented. Concatenated context has "separators indicating their origin and path" (which file a line came from) (`GH/docs/reference/configuration.md`).
- **Measurement of whether a memory helps**: not found in docs.
- **Expiry**: not found in docs for memories. Advice only: "Periodically check your `GEMINI.md` files to remove outdated rules." (`GH/docs/cli/tutorials/memory-management.md`).
- **Trial / A-B / probation**: not found in docs. The nearest thing is the approval inbox of Auto Memory (a person's yes/no, not a measured trial).

### A5. Does anything besides text-in-context change automatically?

- **Skills**: Auto Memory can *draft* skills, but only the person promotes them (`GH/docs/cli/auto-memory.md`). Skills are switched on/off by the person (`/skills enable|disable <name>`, default scope `user`, `--scope workspace`; setting `skills.disabled`, `skills.enabled`) (`GH/docs/cli/skills.md`, `GH/docs/reference/configuration.md`). No automatic switching from the person's signals is documented.
- **Model**: the default is `auto`; "Auto" lets "the system choose the best" model per task complexity (`GH/docs/cli/model.md`, `GH/docs/cli/model-routing.md`). This routing depends on the task, not on what is known about the person. On model failure there is a fallback, "by default always prompts you" (`GH/docs/cli/model-routing.md`). Precedence: `--model` flag, then `GEMINI_MODEL`, then `model.name` in settings.json, then local Gemma router (experimental), then default `auto` (same page). `/model set <model-name> [--persist]` (`GH/docs/reference/commands.md`).
- **Thinking effort**: `thinkingConfig` (`thinkingBudget`, `thinkingLevel`) appears inside `modelConfigs` aliases in settings (`GH/docs/reference/configuration.md`); set by hand. No automatic per-person change documented.
- **Tools, settings, hooks**: Auto Memory "cannot directly edit active memory files, settings, credentials". Nothing documented that changes tools or settings from a person's signals.
- **Model steering (experimental)**: text typed while the agent works is injected as a hint for the next turn; it is not said to be saved (`GH/docs/cli/model-steering.md`).

**Answer: no.** By the docs, only text (memory files, and skills after approval) changes, and the automatic part needs approval.

### A6. Shared across tools?

- Skills: "`~/.agents/skills/` alias" and "`.agents/skills/` alias" — "an interoperable path … compatible across different AI tools"; based on the "Agent Skills open standard" (`GH/docs/cli/skills.md`).
- Context: `context.fileName` can include `AGENTS.md` (`GH/docs/cli/gemini-md.md`). Not on by default as far as these pages say.
- Hooks: environment variable "`CLAUDE_PROJECT_DIR`: (Alias) Provided for compatibility." (`GH/docs/hooks/index.md`).
- Memory itself (`~/.gemini/GEMINI.md`, private project memory): no sharing with other tools documented.

### A7. Hooks — every documented event (`GH/docs/hooks/index.md`, `GH/docs/hooks/reference.md`)

Hooks are configured in `settings.json` under `hooks` (project `.gemini/settings.json`, user `~/.gemini/settings.json`, system `/etc/gemini-cli/settings.json`, or an extension's `hooks/hooks.json`). Only `"type": "command"` is supported. Input is JSON on stdin (`session_id`, `transcript_path`, `cwd`, `hook_event_name`, `timestamp` + event fields); output is one JSON object on stdout. Exit 0 = parse JSON; exit 2 = "System Block", stderr is the reason; other = warning, continue. Default timeout 60000 ms. Hooks run synchronously. Project hooks are fingerprinted; a changed hook is treated as new and untrusted.

Common output fields: `systemMessage`, `suppressOutput`, `continue`, `stopReason`, `decision` (`"allow"` / `"deny"`, alias `"block"`), `reason`.

| Event (exact name) | When | What a hook may change |
|---|---|---|
| `SessionStart` | startup, resume, `/clear` (`source`: `startup`/`resume`/`clear`) | `hookSpecificOutput.additionalContext` — "Injected as the first turn in history" (interactive) or "Prepended to the user's prompt" (non-interactive); `systemMessage`. Cannot block. |
| `SessionEnd` | exit, clear | `systemMessage` only; CLI does not wait. |
| `BeforeAgent` | after the person submits a prompt, before planning; input `prompt` | `hookSpecificOutput.additionalContext` "appended to the prompt for this turn only"; `decision: "deny"` blocks the turn and discards the message; `continue: false` blocks but keeps the message. |
| `AfterAgent` | once per turn after the final response; input `prompt`, `prompt_response`, `stop_hook_active` | `decision: "deny"` "reject the response and force a retry", `reason` is "sent to the agent as a new prompt"; `continue: false` stops; `hookSpecificOutput.clearContext`. This is the stop hook. |
| `BeforeModel` | before each LLM request; input `llm_request` (`model`, `messages`, `config`) | `hookSpecificOutput.llm_request` "overrides parts of the outgoing request (for example, changing models or temperature)"; `hookSpecificOutput.llm_response` (synthetic answer, skips the call); `decision: "deny"`. |
| `AfterModel` | after every response chunk | `hookSpecificOutput.llm_response` replaces the chunk; `decision: "deny"`; `continue: false`. |
| `BeforeToolSelection` | before the LLM picks tools | `hookSpecificOutput.toolConfig.mode` (`"AUTO"`, `"ANY"`, `"NONE"`), `hookSpecificOutput.toolConfig.allowedFunctionNames` (whitelist; several hooks' lists are combined). No `decision`, `continue`, `systemMessage`. |
| `BeforeTool` | before a tool runs; matcher is a regex on tool name; input `tool_name`, `tool_input` | `decision: "deny"` with `reason` (sent to the agent as a tool error); `hookSpecificOutput.tool_input` "merges with and overrides the model's arguments"; `continue: false`. |
| `AfterTool` | after a tool runs; input adds `tool_response` | `decision: "deny"` hides the result, `reason` replaces it; `hookSpecificOutput.additionalContext` appended to the result; `hookSpecificOutput.tailToolCallRequest` (`{name, args}`) runs another tool whose result replaces this one; `continue: false`. |
| `PreCompress` | before context compression (`trigger`: `auto`/`manual`) | `systemMessage` only; cannot block; no context injection. |
| `Notification` | system alert (`notification_type`: `"ToolPermission"`) | `systemMessage` only; "cannot block alerts or grant permissions automatically." |

Hook management: `/hooks panel`, `/hooks enable-all`, `/hooks disable-all`, `/hooks enable <name>`, `/hooks disable <name>`; settings `hooksConfig.enabled`, `hooksConfig.disabled`, `hooksConfig.notifications` (`GH/docs/hooks/index.md`, `GH/docs/reference/configuration.md`). Hook environment: `GEMINI_PROJECT_DIR`, `GEMINI_PLANS_DIR`, `GEMINI_SESSION_ID`, `GEMINI_CWD`, `CLAUDE_PROJECT_DIR`.

### A8. Other extension points an outside layer could use

- **Settings files** (JSON, 4 layers; later wins: system defaults → user → project → system override → environment variables → command-line) (`GH/docs/reference/configuration.md`). Useful keys seen: `model.name`, `modelConfigs.*` (aliases with `thinkingConfig`), `context.fileName`, `skills.enabled`, `skills.disabled`, `hooks.*`, `hooksConfig.*`, `tools.core`, `tools.allowed`, `tools.exclude`, `experimental.autoMemory`, `experimental.modelSteering`, `general.defaultApprovalMode`, `policyPaths`.
- **Environment**: `GEMINI_MODEL`, `GEMINI_SYSTEM_MD` (`GH/docs/cli/model-routing.md`, `GH/docs/cli/system-prompt.md`).
- **Skills**: discovery tiers, lowest to highest: built-in, extension, user, workspace; `.agents/skills/` wins over `.gemini/skills/` inside a tier. Only name and description are in the system prompt; the model calls `activate_skill`; the person sees a consent prompt. Terminal: `gemini skills list|install|uninstall`, `--scope user|workspace` (`GH/docs/cli/skills.md`).
- **Extensions**: "package prompts, MCP servers, custom commands, themes, hooks, sub-agents, and agent skills". Manifest `gemini-extension.json` with `contextFileName`, `excludeTools`, `mcpServers`, `settings`; hooks in `hooks/hooks.json`; skills in `skills/`; policies in `policies/`. Commands `gemini extensions install|uninstall|enable|disable|update|link` and `/extensions` (`GH/docs/extensions/index.md`, `GH/docs/extensions/reference.md`).
- **Policy engine**: `GH/docs/reference/policy-engine.md` was downloaded but not read in detail.
- **Transcripts on disk**: `~/.gemini/tmp/<project>/chats/` (`GH/docs/cli/auto-memory.md`) and `transcript_path` given to every hook (`GH/docs/hooks/reference.md`) — a source of signals for an outside layer.

---

## Part B — Windsurf (Cascade)

### B0. The product was renamed and the agent was replaced — read this first

- **Redirect.** `https://docs.windsurf.com/windsurf/cascade/memories` answers 308 → `https://docs.devin.ai/desktop/cascade/memories` → 308 → `https://docs.devin.ai/desktop/devin-local/customizations`. The same happens for `/hooks`, `/skills`, `/agents-md`. `/workflows` ends at `https://docs.devin.ai/desktop/cascade`. (`https://docs.windsurf.com/llms.txt` still answers 200 and lists the old page names, but the pages themselves redirect.)
- **Rename.** "On June 2, 2026, Windsurf is becoming Devin Desktop." "Devin Desktop is the new name for Windsurf." (`DV/desktop/devin-desktop-faq`). The vendor is Cognition.
- **Cascade is legacy.** "Cascade is the legacy agent in Devin Desktop. Devin Desktop no longer starts new Cascade conversations and no longer opens old ones. New conversations start with Devin Local." (`DV/desktop/cascade`).
- **Memories were dropped from the local agent.** The FAQ says Devin Local "replaces memories and workflows with rules and skills" (`DV/desktop/devin-desktop-faq`). The Devin Local customizations page lists Rules, Skills, Plugins, MCP servers, Hooks — no memories (`DV/desktop/devin-local/customizations`).
- "Because Devin Local shares its agent harness with Devin CLI, every customization uses the Devin CLI format and discovery" (same page). So the Devin CLI pages (`DV/cli/extensibility/...`) are the detailed reference for the Windsurf successor.

So there are three things to describe: (B1) legacy Cascade memories, still documented only for the Windsurf editor plugins; (B2) Devin Local today; (B3) "Devin Memory", a separate automatic memory documented for Devin (cloud).

### B1. Legacy Cascade memories and rules (`DV/windsurf/plugins/cascade/memories` — the page for Windsurf Plugins in JetBrains, VS Code and others)

- "There are two mechanisms for this in Cascade: Memories, which can be automatically generated by Cascade, and rules, which are manually defined by the user at both the local and global levels."
- Automatic: "During conversation, Cascade can automatically generate and store memories if it encounters context that it believes is useful to remember." Also on request: "create a memory of ...".
- Scope: "Cascade's autogenerated memories are associated with the workspace that they were created in and Cascade will retrieve them when it believes that they are relevant. Memories generated in one workspace will not be available in another."
- See / edit: via the `Customizations` icon; "To edit an existing memory, simply click into it and then click the `Edit` button." Delete of a memory: not found in docs on this page. Where memories are stored on disk: not found in docs on this page.
- Evidence, measurement, expiry, trial: not found in docs.
- Cost: "Creating and using auto-generated memories do NOT consume credits".
- Rules (hand-written): `global_rules.md` ("rules applied across all workspaces"); `.windsurf/rules` (workspace, "tied to globs or natural language descriptions"), discovered in the workspace, sub-directories, and parents up to the git root; "Rules files are limited to 12000 characters each."; enterprise system rules in `/etc/windsurf/rules/*.md` (Linux) and OS equivalents, shown with a "System" label and not deletable by end users.
- Workflows (legacy, `DV/desktop/cascade`): Markdown files in `.devin/workflows/` (or legacy `.windsurf/workflows/`), global in `~/.codeium/windsurf/global_workflows/*.md`; run as `/[name-of-workflow]`; "Workflows are **manual-only** — Cascade will never invoke a workflow automatically." 12000 characters limit. "Devin Local does not support them. Migrate your workflows to skills."
- Legacy Cascade hooks: the old hooks page now redirects; the only legacy hook still documented is `post_setup_worktree` in `.windsurf/hooks.json` (`DV/desktop/cascade`, section "Setup hook"). (FROM MEMORY: the old Cascade hooks page listed events such as `pre_read_code`, `post_read_code`, `pre_write_code`, `post_write_code`, `pre_run_command`, `post_run_command`, `pre_mcp_tool_use`, `post_mcp_tool_use`, `pre_user_prompt`, `post_cascade_response`; that page could not be opened today — it redirects — so these names are unverified.)

### B2. Devin Local (the agent in Devin Desktop today) — all hand-written

**Rules** (`DV/desktop/devin-local/customizations`, `DV/cli/extensibility/rules`):
- "Rules are persistent instructions … injected into the agent's context at the start of every session".
- `AGENTS.md`, `AGENTS.local.md` ("personal rules you keep out of version control"), `AGENT.md` — always-on; read at the workspace root and in each directory between the root and the working directory; sub-directory files "discovered lazily when the agent accesses files in that directory".
- Global: `~/.config/devin/AGENTS.md` (Windows `%APPDATA%\devin\AGENTS.md`); also `~/.devin/rules/*.md`, `~/.devin/global_rules.md`.
- Rule files: `.devin/rules/*.md`, one rule per file, with `trigger` frontmatter. **Activation modes** (exact values): `always_on` (every session), `glob` (with `globs`, when the agent works with matching files), `model_decision` (the agent decides from the description), `manual` (only when invoked). The CLI page lists one more value, `agent`, without explaining it.
- `.devin/global_rules.md` — single always-on file.
- Legacy: "`.windsurf/rules/*.md`, `.windsurf/global_rules.md`, and `.windsurfrules` files are imported by default"; when both `global_rules.md` exist "only `.devin/global_rules.md` loads".
- Enterprise system-level rules are mentioned in the FAQ (`DV/desktop/devin-desktop-faq`); details not read.

**Skills** (`DV/desktop/devin-local/customizations`, `DV/cli/extensibility/skills/overview`, `DV/cli/extensibility/skills/creating-skills`):
- Folder with `SKILL.md` (frontmatter `name`, `description`). "only the skill's `name` and `description` are shown to the model by default."
- Workspace: `.devin/skills/<name>/` (also `.agents/skills/`, legacy `.windsurf/skills/`). Global: `~/.config/devin/skills/<name>/` (also `~/.agents/skills/`, `~/.codeium/<channel>/skills/`). Plugin skills.
- Invoked by the model when relevant or by the person with `/skill-name`. Frontmatter `triggers: [user, model]`; "Set `triggers: [user]` to prevent the agent from invoking a skill on its own." Other frontmatter: `model` ("Override the model used when running this skill"), `allowed-tools`, `permissions`, `subagent`, `agent`, `argument-hint`.
- A per-skill enable/disable switch in a settings file: not found in docs (the nearest are `triggers` in the skill itself and the import switches below).

**Hooks** — see B5.

**Model** (`DV/cli/models`, `DV/cli/reference/configuration/config-file`, `DV/desktop/adaptive`):
- Chosen by the person: model picker, `/model <name>`, `devin --model <name>`, or `agent.model` in `~/.config/devin/config.json`; also `agent.subagent_model`, `agent.pinned_models`.
- Thinking level: "You can cycle the thinking level with `Alt+T`"; a config-file key for it is not found in docs.
- "Adaptive" is a router that "analyzes your prompt and routes it to the model that will deliver the best result" — by task, not by what is known about the person. Off by default for enterprise.

**What the person can see**: "The **Customize** page in the Agents window has tabs for **Plugins**, **Skills**, **MCPs**, **Hooks**, **Rules**, and **Subagents**. Each tab lists what the agent has loaded" (`DV/desktop/devin-local/customizations`). `/hooks` lists loaded hooks and their source files (`DV/cli/extensibility/hooks/overview`). Everything is a file the person can edit or delete.

**Automatic memory in Devin Local**: not documented on the Devin Local pages. But the cloud-setup page says Devin Desktop can send "Memory — Notes that your coding agents saved on this computer", listing "each memory file with its name (for example `test-command.md`)" and "Each note in the `MEMORY.md` file of an agent" (`DV/work-with-devin/cloud-setup`). So some local agents on the machine do keep memory files; which agents, and whether Devin Local itself writes them, is not stated on the pages opened.

### B3. Devin Memory and Dreaming (`DV/product-guides/memory`) — the vendor's automatic memory today

This page is in the Devin (cloud) product guides. Whether it also runs inside Devin Local on the desktop is not stated on the page; the Devin Desktop FAQ says Devin Local uses rules and skills instead of memories. Treat it as the same vendor's current design, not as proven Windsurf-editor behaviour.

- **Automatic**: "Devin saves these on its own as you work". Saved: preferences, "Corrections, with the rule to follow next time", "Decisions and the reasons you gave", "Gotchas about your repos and environment". Not saved: session summaries, task state, "Anything cheap to rediscover", secrets.
- **Storage**: "a **memory drive**: a persistent Git repository of Markdown notes" with `MEMORY.md` ("general preferences") and topic files in folders. Each session "receives `MEMORY.md` as context. Devin searches and reads the other notes only when the task needs them."
- **Evidence is shown**: "Each entry is a one-line bullet tagged with the ID of the session where it was learned", for example
  `- Use bun, not npm; the lockfile is bun.lock [source: 3f9c2a71b8e44d0fa6c5e1d907b2a48c; added: 2026-10-05]`.
  "An **Updated memory** card in the session shows what changed."
- **Timing**: "New memories apply to future sessions, not the one that wrote them."
- **Scope**: "Memory is **personal to you** within each organization. It is not shared with your teammates or your organization." (A Devin Bot has its own shared memory.) Sessions started by automations "don't read or write your memory."
- **Dreaming** (the closest thing to expiry): "a background session that runs about once a day"; it "Consolidates overlapping notes", "Removes transient details and stale notes that no session has used", "Adds useful lessons that weren't captured", reorganizes. "Source links and explicit preferences are preserved."
- **See / edit / delete**: "Open **Customize → Memory** to browse your memory files and see recent dreaming sessions with what each one changed." But "Memory files are read-only in the app. Ask Devin in a session, for example 'forget that I prefer npm'". Switches: "Turn off personal memory", "Turn off dreaming". Admin: organization and enterprise switches (Default on / Default off / Always on / Always off). "Memory is on by default."
- **Measurement / trial**: not found in docs. The only use-based rule is the removal of "stale notes that no session has used".
- **Shared across tools**: "built on Agent Memory Repo, an open spec that treats agent memory as a Git repository with a `MEMORY.md` entry point, one-line entries with `[source: …; added: …]` metadata, and `[[path]]` links between files. You can use the same format in your own agents." Cloud setup can upload local agents' memory files, with local file paths redacted and all rows unselected at first (`DV/work-with-devin/cloud-setup`).

### B4. Does anything besides text-in-context change automatically? Shared across tools?

- From a person's signals: only memory notes (B3) or legacy Cascade memories (B1). No documented automatic change of model, skills, tools, permissions or settings from the person's behaviour. Model routing ("Adaptive") is per task.
- Cross-tool reading is wide and on by default (`DV/cli/extensibility/rules`, `DV/cli/reference/configuration/config-file`, `DV/cli/extensibility/skills/overview`, `DV/cli/extensibility/hooks/overview`):
  - Rules: `AGENTS.md`, `CLAUDE.md` (and `~/.claude/CLAUDE.md` as a global rule), `.cursor/rules/*.md|*.mdc`, `.windsurf/rules`, `.windsurfrules`.
  - Skills: `.agents/skills/`, `.claude/skills/`, `.github/skills/`, `.codex/skills/`, `.kiro/skills/`.
  - Hooks: `.claude/settings.json`, `.claude/settings.local.json`, `~/.claude.json`, `~/.claude/settings.json` ("Claude Code format").
  - Switches: `read_config_from` in `~/.config/devin/config.json` or `.devin/config.json`, keys `agents_standard`, `cursor`, `windsurf`, `claude`, `copilot`, `codex`, `kiro`, `opencode`, `zed` (all default `true`).
  - Consequence for an adapt layer: a rule, skill or hook written in Claude Code's place is also picked up by Devin Local / Devin CLI unless switched off.

### B5. Hooks of Devin Local / Devin CLI — every documented event (`DV/cli/extensibility/hooks/overview`, `DV/cli/extensibility/hooks/lifecycle-hooks`)

Where: project `.devin/hooks.v1.json` (the whole file is the hooks object), or the `"hooks"` key in `.devin/config.json`, `.devin/config.local.json`; user `~/.config/devin/config.json` (Windows `%APPDATA%\devin\config.json`); plus the Claude Code files named in B4. Project files are found in the working directory and its parents up to the repository root. Plugins can ship hooks. Hooks do not load in Restricted Mode.

Hook `type`: `"command"` (shell; JSON on stdin; JSON on stdout) or `"prompt"` ("evaluate an LLM prompt"; no further detail on the pages read). Fields: `matcher` (regex on `tool_name`), `command`, `prompt`, `timeout` (seconds). Every payload has `session_id` and `prompt_id` (per turn). Environment: `DEVIN_PROJECT_DIR`. Exit codes: 0 success; 2 block; other = error, logged, does not block.

Output fields: `decision` (`"approve"` or `"block"`), `reason` ("Explanation shown to the agent"), `hookSpecificOutput.hookEventName`, `hookSpecificOutput.additionalContext` ("for `UserPromptSubmit`, `SessionStart`, `PostToolUse`"), `hookSpecificOutput.updatedInput` ("for `PreToolUse`"), `hookSpecificOutput.sessionTitle`.

| Event (exact name) | When | What a hook may change |
|---|---|---|
| `SessionStart` | session starts (`source: startup`) or resumes (`source: resume`) | Inject `additionalContext` ("Locally the agent has it from the first turn"); locally "a `block` decision refuses the session". |
| `UserPromptSubmit` | the person submits a message; stdin `prompt` | Inject `additionalContext`. |
| `PreToolUse` | before a tool runs; stdin `tool_name`, `tool_input` | Block (exit 2 or `"decision": "block"`); rewrite arguments with `updatedInput` (merged). |
| `PostToolUse` | after a tool finishes; stdin adds `tool_response` (`success`, `output`, `error`) | Inject `additionalContext`. |
| `PermissionRequest` | a permission decision is needed | `decision: "approve"` (example: auto-approve git commands) or block. |
| `Stop` | "When the agent wants to stop"; stdin `stop_hook_active` | `decision: "block"` with `reason` keeps the agent going (warning: can loop). |
| `PreCompact` | before context compaction; payload `context_usage_percent`, `context_tokens`, `context_window_size` | What it may change: not found in docs. |
| `PostCompaction` | after compaction; stdin `summary` | Documented use: logging, "re-injecting context"; exact output not stated. |
| `SessionTitle` | generated title is ready (new session only; not in cloud) | Replace the title with `hookSpecificOutput.sessionTitle`. |
| `SessionEnd` | session ends; stdin `reason` (not in cloud) | Cleanup or logging only. |

"The same events fire in the Devin CLI, Devin Desktop, and cloud sessions (through plugins)"; cloud sessions don't fire `SessionTitle` or `SessionEnd`.
Tool names for matchers: `read`, `write`, `edit`, `apply_patch`, `notebook_read`, `notebook_edit`, `grep`, `glob`, `exec`, `get_output`, `write_to_process`, `kill_shell`, `webfetch`, `ask_user_question`, `todo_write`, `exit_plan_mode`, `skill`, `run_subagent`, `read_subagent`, `request_scope`, `mcp_list_servers`, `mcp_list_tools`, `mcp_call_tool`, `mcp_read_resource`; MCP tools as `mcp__<server>__<tool>`.
No hook that changes the model of a request is documented (unlike Gemini's `BeforeModel`).

### B6. Other extension points

- Config file `~/.config/devin/config.json` and `.devin/config.json` / `.devin/config.local.json`: `agent.model`, `agent.subagent_model`, `agent.pinned_models`, `permissions`, `mcpServers`, `read_config_from`, `hooks` (`DV/cli/reference/configuration/config-file`). Several keys are marked "user only".
- Plugins: "installable bundles that contribute skills, rules, hooks, MCP servers, and subagents" (`DV/desktop/devin-local/customizations`).
- MCP config: `.devin/mcp_config.json`, `.devin/mcp_config.local.json`, `~/.config/devin/mcp_config.json` (same page).

---

## Part C — Side by side

| Question | Gemini CLI | Windsurf → Devin Desktop |
|---|---|---|
| Automatic memory | Only experimental Auto Memory, off by default, proposals need approval. Otherwise the agent writes a memory file when asked. | Legacy Cascade: yes, auto-generated, per workspace (now only in plugin docs). Devin Local: replaced by rules and skills. Devin Memory (cloud guide): yes, on by default, saves corrections on its own. |
| Hand-written | GEMINI.md hierarchy + `@` imports, skills, settings, hooks, extensions | AGENTS.md, `.devin/rules` with `trigger`, skills, hooks, plugins, config |
| Scope | user / project / sub-directory | user / project / sub-directory / glob; Devin Memory is personal per organization |
| See, edit, delete | `/memory show`, `/memory list`; edit the files; `/memory inbox` for proposals | Customize page; files; Devin Memory is read-only in the app, change by asking the agent |
| Evidence shown | Not for stored memory (only file of origin; diff at approval) | Devin Memory: yes, `[source: <session id>; added: <date>]` and an "Updated memory" card. Legacy Cascade memories: not found. |
| Measurement / expiry / trial | None found | No measurement or trial. Dreaming removes "stale notes that no session has used". |
| Non-text automatic change | None from the person's signals (model auto-routing is per task) | None from the person's signals (Adaptive routing is per task) |
| Shared across tools | `.agents/skills/`, optional `AGENTS.md` | Reads Claude Code, Cursor, Codex, Kiro, Copilot files by default; open "Agent Memory Repo" format |
| Session-start injection | `SessionStart` → `additionalContext` | `SessionStart` → `additionalContext` |
| Prompt hook | `BeforeAgent` | `UserPromptSubmit` |
| Pre/post tool | `BeforeTool` (rewrite `tool_input`), `AfterTool` | `PreToolUse` (`updatedInput`), `PostToolUse`, `PermissionRequest` |
| Stop hook | `AfterAgent` (deny = retry) | `Stop` (block = continue) |
| Model by hook | Yes: `BeforeModel` → `llm_request` | Not found |
| Tool filter by hook | Yes: `BeforeToolSelection` | Not found (only block per call) |
| Model in settings file | `model.name`, `GEMINI_MODEL`, `--model` | `agent.model`, `--model`; per-skill `model` |
| Effort in settings file | `thinkingConfig` inside `modelConfigs` | Not found (keyboard `Alt+T` only) |
| Skill on/off | `/skills enable|disable`, `skills.disabled` | `triggers` in the skill; no central switch found |

## Part D — What was not opened or not found

- `GH/docs/get-started/configuration.md`: 404 (moved to `docs/reference/configuration.md`).
- Old Windsurf pages `docs.windsurf.com/windsurf/cascade/{memories,hooks,skills,agents-md,workflows}`: could not be read in their old form; they redirect to docs.devin.ai as described in B0. The old Cascade hook event list is therefore unverified.
- Not read in detail: `GH/docs/reference/policy-engine.md`, `GH/docs/hooks/writing-hooks.md`, `GH/docs/hooks/best-practices.md`, `GH/docs/cli/custom-commands.md`, `DV/cli/extensibility/plugins/overview`, `DV/cli/reference/permissions`, `DV/desktop/devin-local/overview` (only searched), Devin enterprise pages.
- Not found in docs: path of Gemini's private project memory folder; a delete command for one Gemini memory; any measurement, A/B or trial of a memory in either product; whether Devin Memory runs inside Devin Local; details of `"prompt"`-type hooks in Devin; what `PreCompact` may change in Devin.

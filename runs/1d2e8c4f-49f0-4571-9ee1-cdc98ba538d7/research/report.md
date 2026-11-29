# Research report -- Activity-based stall detection and exact-turn resume for coding-agent CLI build turns (Claude Code, OpenCode, Codex, Copilot, Antigravity) in a Node/TypeScript orchestrator

Generated 2026-11-29T00:23:38.931Z by OSA. Researched by claude-code using its built-in web search. Time range: last 2 years.
Values marked [uncertain] could not be verified from a source the agent opened; they are repeated under *Open uncertainties*.

## Findings

### Official documentation: Claude Code CLI
*Find the OFFICIAL documentation for "Claude Code CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

[removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]

**Key findings**
- Versions (npm registry, opened at research time): dist-tags latest=2.1.332, next=2.1.332, stable=2.1.326. The docs describe the stable channel as 'typically about one week old, skipping releases with major regressions'. The native installer defaults to `latest`. Homebrew `claude-code` tracks stable, and `claude-code@latest` tracks latest.
- Install per setup docs: native installer is 'recommended' and auto-updates in the background. Windows options are PowerShell, CMD, and WinGet (`winget install Anthropic.ClaudeCode`). Homebrew cask and apt/dnf/apk repos are also available. npm (`npm install -g @anthropic-ai/claude-code@latest`) is still supported and needs Node 22+ for the package. The installed `claude` binary does not itself invoke Node. `claude --version` prints e.g. '2.1.211 (Claude Code)'. `claude doctor` gives diagnostics.
- Headless mode: `claude -p` exits 0 on success and non-zero on failure. Invalid flags are reported on stderr before the run starts. A failure inside the run, such as missing auth, is printed as the result on stdout. Output formats are `text` (default), `json` (includes session ID, usage and cost metadata), and `stream-json` (newline-delimited JSON).
- [removed by OSA: this line looked like an instruction aimed at an AI (exfiltration)]
- `--session-id <uuid>`: I could not read the flags-table row itself, because the CLI reference page was returned as a file I could not open. The GitHub issue #5524 (opened) quotes the doc text as 'Use a specific session ID for the conversation (must be a valid UUID)'. That issue was closed 'not planned' on Feb 27 2026. Its stated resolution is that `--session-id` is only for creating NEW sessions, and `--resume <UUID>` is for resuming. Issue #24934 (v2.1.39) shows `--session-id` works with `--print`, and that combining `--resume` with `--session-id` fails with: 'Error: --session-id can only be used with --continue or --resume if --fork-session is also specified.'
- Resume by ID (sessions doc): `claude --resume <session-id>` works from any directory. Claude Code searches the current project and its git worktrees first, then every other project on the machine. If nothing matches it prints `No conversation found with session ID: <session-id>`. A hand-copied duplicate transcript in another project also gives not-found. `--resume` also accepts an absolute path to a session `.jsonl` transcript file.
- Sessions made by `claude -p` or the SDK are left out of the picker and out of interactive `claude --continue`, but they can be resumed by ID. Transcripts live at `~/.claude/projects/<project>/<session-id>.jsonl`. The project directory name is the working directory with non-alphanumeric characters replaced by `-`, and long names are truncated to 200 characters plus a hash. The retention default is 30 days (`cleanupPeriodDays`). `--no-session-persistence` (with `-p`) suppresses transcript writes. The docs say the JSONL entry format is internal and changes between versions.
- Concurrency: 'If you resume the same session in two terminals or two `claude -p` runs at the same time, both write to one transcript. When you resume that session later, messages from one of them can be missing.' `--fork-session` avoids this.
- SIGTERM semantics (headless docs): SIGTERM to `claude -p` gives exit code 143. The in-progress turn is left unfinished with no result recorded. Claude Code terminates the process tree of any Bash command still running and runs `SessionEnd` hooks. On resume the interrupted turn is left as is, and your next prompt drives the conversation. `CLAUDE_CODE_RESUME_INTERRUPTED_TURN=1` makes resume continue the interrupted turn. The env-vars page says this needs v2.1.319 or later. SIGINT or SDK `interrupt()` ends the turn cleanly instead.
- Resumed-session behavior: interrupted tool calls that were running when the previous process ended (for example in a crash) are NOT rerun on resume. Background Bash and monitor tasks are not restored. Flags such as `--allowedTools`, `--add-dir`, `--mcp-config`, `--settings` and `--fallback-model` are not restored and must be passed again. The model is restored. Under `claude -p --resume`, permission mode starts as a new `-p` run would, except plan mode can be restored under conditions.
- Permission default change: per the headless doc, 'With Claude Code v2.1.302 or later, `claude -p` runs start in Manual mode when nothing sets a permission mode'. In Manual mode a call that needs approval is denied unless approved by a hook or `--permission-prompt-tool`. Unattended builds therefore need an explicit `--permission-mode` or `--allowedTools` choice. `--permission-prompts none` (v2.1.259+) denies instead of waiting on a permission host.
- Background work at exit: after the turn finishes and stdin has closed, a `claude -p` run can stay open for background work. The docs say Claude Code stops what is still running after 10 minutes of continuous idle waiting by default. `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` changes that cap, and `0` removes it. A silent child process of the agent can therefore keep the CLI alive after its final answer.
- Built-in timeouts (agent-sdk/typescript page, opened): `API_TIMEOUT_MS` default 600000 (waits for response headers per attempt). `CLAUDE_STREAM_IDLE_TIMEOUT_MS` is a stream watchdog that resets on each stream event. `CLAUDE_ASYNC_AGENT_STALL_TIMEOUT_MS` is a subagent stall watchdog. `CLAUDE_CODE_MAX_RETRIES` default 10 (capped at 15). The two docs pages I opened disagree on the stream-idle default (300000 vs 600000) [uncertain].
- Latest changelog entries (raw CHANGELOG.md, partially read): 2.1.332 fixed `claude -p` sessions 'losing Claude's last reply on resume after being stopped while a script was running'. 2.1.331 fixed `claude -p` 'exiting 0 with no message when its output went to a file on a full disk: it now prints an error and exits 1'. 2.1.328 added `CLAUDE_CODE_DISABLE_DEFERRED_TOOL_RESUME`.
- `--bare` is documented as 'the recommended mode for scripted and SDK calls that don't need hooks, and will become the default for `-p` in a future release'. In bare mode OAuth/keychain is not read, so `ANTHROPIC_API_KEY` or an `apiKeyHelper` is needed. Without `--bare`, `-p` loads project hooks, MCP servers, CLAUDE.md and auto memory even in an untrusted folder.

**Recommendations**
- First spawn of a build turn: generate a v4 UUID, persist it in the run record on disk BEFORE spawning, then run `claude -p ... --session-id <uuid> --output-format stream-json --verbose`. This satisfies criterion 9. Never pass `--session-id` together with `--resume`, and never reuse `--session-id` for an id that may already exist, because that fails with 'already in use'.
- Resume: spawn `claude -p --resume <recorded-id> "<cut-off note + carry on>"` and re-pass every non-restored flag (`--allowedTools`/`--permission-mode`, `--add-dir`, `--mcp-config`, `--settings`). Do not pass `--session-id`. Treat the `No conversation found with session ID` output or a non-zero exit with that text as the reopen-rejected signal, and take the fallback path: new session id, with a note that the old session could not be reopened. The case to test: the first spawn was killed before it wrote its transcript.
- Resume from the same working directory as the original run and keep `CLAUDE_CONFIG_DIR` the same. Cross-project lookup works only if exactly one project holds the transcript, so a copied transcript yields not-found.
- Do not rely on `CLAUDE_CODE_RESUME_INTERRUPTED_TURN` alone. It needs v2.1.319+ per the env-vars page, and older installs silently ignore it. Put the explicit 'you were cut off, carry on' note in the prompt and optionally also set the env var.
- For stall detection, treat stream-json lines (including `system/api_retry`, `stream_event` deltas with `--include-partial-messages`) as stdout liveness. Also watch repo file mtimes, the new-commit signal, and the growth of `~/.claude/projects/<project>/<id>.jsonl`. The docs warn the JSONL format is internal, so use only its size or mtime, never parse it. Take care of the first-turn case where the jsonl is not yet created.
- On timeout or stall, kill the whole process tree: `taskkill /PID <pid> /T /F` on Windows, process-group kill on POSIX. Prefer SIGINT or SDK interrupt first only if a clean result record is wanted. SIGTERM leaves the turn unfinished and exits 143, which is fine because resume restarts it.
- Detect the CLI at runtime with `claude --version` and `claude --help` (criterion 11) instead of hardcoding flags. Do not hardcode the current version. Record the observed version in the run record.
- Pin an explicit permission setting in the spawned command (for example `--permission-mode acceptEdits` plus `--allowedTools`, or the project's chosen mode). Since v2.1.302 an unset mode in `-p` means Manual, and approval-needing calls are denied. Consider `--bare` plus an API key only if hooks, CLAUDE.md and MCP loading are not wanted. That changes auth, so decide it deliberately.
- Set `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` or document that a background process from the agent can keep `claude -p` alive up to 10 minutes after the final answer. This interacts with the 10-minute stall window.
- Avoid parsing transcript JSONL contents, avoid `npm install -g`/`npm link` in tests (constraint), and use fake CLIs for all tests. Do not run two `claude -p` processes on the same session id at once. If a retry could overlap a dying process, wait for the process tree to exit first, or use `--fork-session`.

**current version:** 2.1.332 (npm `latest`/`next`); stable channel 2.1.326 (npm registry, read 2026-11-29)

**api surface**
- claude -p "<prompt>" --session-id <uuid>  (first spawn; v4 UUID; new sessions only)
- claude -p --resume <uuid> "<prompt>"  (resume; do not combine with --session-id unless --fork-session)
- claude -p --resume <uuid> --fork-session  (copy instead of sharing one transcript)
- --output-format stream-json --verbose [--include-partial-messages]  (NDJSON events; system/init first, system/api_retry, final `result` message with session_id)
- --output-format json  (single result object with session_id, total_cost_usd)
- --permission-mode <auto|dontAsk|acceptEdits|...>, --allowedTools, --permission-prompts none, --add-dir, --mcp-config, --settings (must be re-passed on resume)
- --bare, --no-session-persistence, --append-system-prompt
- claude --version, claude --help, claude doctor  (runtime capability/version probing)
- Env: CLAUDE_CODE_RESUME_INTERRUPTED_TURN=1 (v2.1.319+), CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS, CLAUDE_CONFIG_DIR, API_TIMEOUT_MS, CLAUDE_STREAM_IDLE_TIMEOUT_MS, CLAUDE_CODE_MAX_RETRIES, BASH_DEFAULT_TIMEOUT_MS
- Transcript path (activity signal only, format internal): ~/.claude/projects/<cwd-with-non-alphanumerics-as-dash>/<session-id>.jsonl
- Exit codes: 0 success, non-zero failure, 143 on SIGTERM
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]

**pitfalls**
- `--session-id` with an id that already has a session fails with 'Session ID <id> is already in use' (issue #5524, closed not planned Feb 2026). A network-outage retry of a turn that already started a session must switch to `--resume <id>` or use a fresh id.
- `--session-id` together with `--resume`/`--continue` errors unless `--fork-session` is also given (issue #24934, v2.1.39).
- `--resume <id>` for an id with no transcript prints 'No conversation found with session ID'. This is likely if the first spawn was killed before its first write. Handle that as 'reopen rejected' [uncertain: exact exit code not verified].
- Resumed session does not restore tool/MCP/permission flags (`--allowedTools`, `--add-dir`, `--mcp-config`, `--settings`, `--fallback-model`). The docs list these as flags to pass again.
- SIGTERM leaves the turn unfinished with no result, and on resume the interrupted turn is NOT continued by default. Only the next prompt drives it unless `CLAUDE_CODE_RESUME_INTERRUPTED_TURN=1` (v2.1.319+). Tool calls that were running when the process ended are not rerun on resume.
- Two concurrent `claude -p` runs on one session id write to the same transcript and can lose messages.
- Since v2.1.302, `claude -p` with no permission mode starts in Manual mode, so an unattended build can silently get denials. Before v2.1.286, `--bare` limits applied only partially, so behavior differs across versions.
- `claude -p` may stay open after the final answer waiting for background commands or subagents. The docs say Claude Code stops what is still running after 10 minutes of continuous idle waiting, which matches a 10-minute stall window. Use the documented env var or kill the tree.
- On Windows, Claude Code's own Bash-tool children can be orphaned after timeouts or task kills (open or recent GitHub issues #76353, #101012, #91523, which I saw only as search results and did not open [uncertain]). An external `taskkill /T /F` of the claude process tree can miss descendants whose parent has already exited, so a job-object approach or explicit PID tracking is stronger than tree-kill alone [uncertain].
- The transcript JSONL format is documented as internal and changing between versions, so use size or mtime only. Transcripts are swept after 30 days by default (`cleanupPeriodDays`), which matters for very old resumes. The env-vars page I read describes `CLAUDE_CODE_TRANSCRIPT_LOCAL_GC` differently from the sessions page, so treat that variable as unclear [uncertain].
- Docs for the stream-idle default conflict between the two pages I read (300000 vs 600000), and the env-vars summary was produced by a fetch summarizer [uncertain].
- On native Windows installs the binary is `claude.exe`, so the cmd.exe shim only arises for npm installs (`claude.cmd`) or user wrappers. This is my inference from the docs, which do not describe a shim [uncertain].
- npm: with npm 12 the docs point to a special fix page, and `sudo npm install -g` is explicitly discouraged. Native installs auto-update in the background, so the CLI version can change between a run and its resume (the Windows `.exe` can also be locked during upgrade). Record `claude --version` per run.

*As of: 2026-11-29 (npm dist-tags latest 2.1.332 / stable 2.1.326; docs at code.claude.com read on this date)*

**Sources**
- [Run Claude Code programmatically (headless / claude -p)](https://code.claude.com/docs/en/headless) (official-docs) -- "If you stop a `claude -p` run with SIGTERM ... Claude Code exits with code 143. Claude Code leaves the turn that was in progress unfinished and records no result for it."
- [Manage sessions](https://code.claude.com/docs/en/sessions.md) (official-docs) -- "If no stored session matches the ID, Claude Code reports `No conversation found with session ID: <session-id>`."
- [Advanced setup (install, channels, versions)](https://code.claude.com/docs/en/setup.md) (official-docs) -- ""stable": use a version that is typically about one week old, skipping releases with major regressions"
- [CLI reference (opened; commands table readable, flags table not readable)](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "`claude -r "<session>" "query"` | Resume session by ID or name"
- [Environment variables reference](https://code.claude.com/docs/en/env-vars.md) (official-docs) -- "CLAUDE_CODE_RESUME_INTERRUPTED_TURN: Set to `1` to resume an interrupted turn when you use `--resume` or `--continue` ... Requires Claude Code v2.1.319 or later."
- [Agent SDK TypeScript reference (slow/stalled API responses)](https://code.claude.com/docs/en/agent-sdk/typescript.md) (official-docs) -- "CLAUDE_ASYNC_AGENT_STALL_TIMEOUT_MS ... On stall, Claude Code aborts the subagent and reports the stall to the parent."
- [npm registry: @anthropic-ai/claude-code (dist-tags)](https://registry.npmjs.org/@anthropic-ai/claude-code) (other) -- "dist-tags: latest 2.1.332, stable 2.1.326, next 2.1.332"
- [claude-code CHANGELOG.md (raw)](https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md) (repo) -- "2.1.331: Fixed `claude -p` exiting 0 with no message when its output went to a file on a full disk: it now prints an error and exits 1"
- [Issue #5524: Session-ID launch error 'Session ID is already in use'](https://github.com/anthropics/claude-code/issues/5524) (forum) -- "`--session-id` is only for creating *new* sessions with a specified ID. Use `--resume=<UUID>` to resume by ID."
- [Issue #24934: Can't resume a session created via --print](https://github.com/anthropics/claude-code/issues/24934) (forum) -- "Error: --session-id can only be used with --continue or --resume if --fork-session is also specified."


### Official documentation: OpenCode CLI
*Find the OFFICIAL documentation for "OpenCode CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

OpenCode has two official lines. OpenCode 1 is final at v1.19.6 (17 Nov 2026) and the `opencode-ai` npm package. OpenCode 2 (announced 12 Oct 2026) is the latest line, at v2.4.2 (26 Nov 2026) on `@opencode/cli`. The official docs at opencode.ai/docs and /v2/docs now describe v2, and the v2 CLI page does not list `opencode run` flags, so the official V1 CLI docs at /v1/docs/cli/ and the v1.19.6 source are the only readable flag reference. In v1, `opencode run --session/-s <id>` only continues an EXISTING session: an unknown id prints 'Session not found' and exits 1, and `opencode run` has no way to pre-assign a new session id. So acceptance criterion 10 (record the id before spawn and pass `--session`) cannot be met by inventing an id. The build needs a pre-create step, or it must capture `sessionID` from the first `--format json` event. Because the installed CLI may be v1 or v2, the adapter must probe `opencode run --help`, as criterion 11 already requires.

**Key findings**
- Latest 1.x release is v1.19.6, published 17 Nov 2026. Its notes say OpenCode 1 now offers the upgrade to OpenCode 2. `opencode upgrade --major` moves 1.x to 2.0 (per the official announcement and a third-party article).
- The GitHub releases page lists v2.4.2 (26 Nov 2026) as the newest 2.x release, then v2.4.1, v2.4.0 and v2.3.x. It lists v1.19.6 as the latest 1.x. The page did not show a stable or pre-release label.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Official V1 CLI docs (opencode.ai/v1/docs/cli/) list `opencode run` flags: --command, --continue/-c ('Continue the last session'), --session/-s ('Session ID to continue'), --fork ('Fork the session when continuing (use with --continue or --session)'), --model/-m (provider/model), --agent, --file/-f, --format (default or json 'raw JSON events'), --title, --attach, --password/-p, --username/-u, --dir, --port, --variant, --thinking, --auto ('Auto-approve permissions that are not explicitly denied').
- v1.19.6 `run.ts`: with `--session`, it calls `sdk.session.get({sessionID}).catch(()=>undefined)`. If there is no result it prints 'Session not found' and runs `process.exit(1)`. `--fork` without `--continue` or `--session` errors with '--fork requires --continue or --session'. With neither flag it calls `sdk.session.create({title, permission})`, and no id can be supplied.
- v1.19.6 `run.ts` `--format json` writes one JSON object per line to stdout: `{type, timestamp, sessionID, ...data}`. Event types seen in the code summary: tool_use, step_start, step_finish, text, reasoning, error. Every event carries `sessionID`, so the first event can reveal the id, and the stream is also a stdout activity signal.
- v1.19.6 `run.ts`: API errors set `process.exitCode = 1`. Permission requests are auto-replied 'once' with `--auto` and 'reject' without it, so a non-interactive build turn needs `--auto` or an `OPENCODE_PERMISSION` JSON config. Otherwise tool calls are rejected.
- Session ids cannot be chosen through the public API. `Session.create` accepts parentID, title, agent, model, metadata, permission and workspaceID. Only the internal `createNext` accepts `id`. The server docs list POST /session with body `{parentID?, title?}` and POST /session/:id/fork with `{messageID?}`. `GET /event` is an SSE stream, and `opencode serve` defaults to 127.0.0.1:4096.
- `opencode import <file>` takes a file path only (share URLs are rejected as discontinued). The v1.19.6 source reassigns the session to the current project and directory. Whether the imported session keeps the file's `info.id` was not confirmed. The success message prints `exportData.info.id`.
- V1 docs list useful env vars: `OPENCODE_DB` (database path), `OPENCODE_PERMISSION` (inline JSON permissions), `OPENCODE_CONFIG`, `OPENCODE_DISABLE_AUTOUPDATE`, `OPENCODE_GIT_BASH_PATH` (Windows Git Bash path) and `OPENCODE_DISABLE_FFF` (ripgrep fallback, 'default on Windows').
- Official V2 CLI page (opencode.ai/v2/docs/cli/): `opencode run` is described as 'designed for scripts, CI jobs'. It also lists `opencode mini`, `opencode service`, `--standalone` ('private server instead of shared service'), `--server [URL]`, and `opencode debug paths`. It points to `opencode mini --help` for 'session, model, agent, prompt, and replay options' and does not enumerate `run` flags.
- V2 official breaking changes (migrate-v1 guide and announcement): V1 plugins do not run in V2; the server API is completely different (clients move to `@opencode/client`); TUI config moves to a single `~/.config/opencode/cli.json`; config keys are renamed (`command` to `commands`, `agent` to `agents`, `plugin` to `plugins`); server auth username is always `opencode`. `OPENCODE_PASSWORD` is the new password variable and `OPENCODE_SERVER_PASSWORD` still works.

**Recommendations**
- Before using OpenCode as a provider, run `opencode run --help` (and `opencode --version`) and record the result. Flag `--session`, `--continue`, `--fork`, `--format` and `--dir` support per installed version. Fall back to the no-reopen path if `--session` is missing. This satisfies criterion 11.
- Do not generate your own OpenCode session id for a first spawn: `--session <unknown>` exits 1 with 'Session not found'. Pick one of three routes. (a) Pre-create the session through a short-lived local `opencode serve` plus POST /session, or through the SDK, then record the returned id and spawn `opencode run --session <id>`. (b) Run with `--format json` and persist `sessionID` from the first event as soon as it arrives, accepting that it is recorded after spawn. (c) Use `opencode import` with a hand-built file, but only after testing in a scratch directory that it preserves the id. State the choice explicitly against criterion 10.
- On resume, spawn `opencode run --session <recorded id> --format json --auto` with a prompt saying the turn was cut off and should carry on. Do not add `--fork`, because forking would hide the earlier work in a new session. On exit code 1 with 'Session not found', take the new-session fallback with the 'old session could not be reopened' note (criterion 14).
- Treat every line of `--format json` stdout as a stall-detector activity signal, and also watch the repository file changes and git commits. A silent long tool run (a child process) may emit no event, so keep the file, commit and child-process signals alongside it. Optionally watch the `OPENCODE_DB` file's size or mtime, but do not rely on it, because its location and format differ between v1 and v2.
- Always pass explicit permission handling (`--auto` or `OPENCODE_PERMISSION`). Without it, non-interactive tool calls are rejected and the turn can end quickly without making progress. Set `OPENCODE_DISABLE_AUTOUPDATE=1` in spawned processes so a background update cannot change the CLI mid-run.
- Use `--dir` (v1) or the spawn `cwd` (both versions). The v2 `run` command may have dropped `--dir`, per a third-party source, so rely on `cwd` for the repo directory.
- On Windows, spawn through the existing src/util/exec.ts process-tree kill. An npm-installed `opencode` is a `.cmd` shim, which is why criterion 21 matters. Set `OPENCODE_GIT_BASH_PATH` if the tool shell cannot be found. Avoid running `opencode upgrade`, `npm install -g` or `opencode uninstall` in tests or in the build.
- In tests, use only a fake `opencode` CLI that mimics `--session`, `--format json` events, and the 'Session not found' exit 1. Do not invoke a real OpenCode.

**current version:** OpenCode 2.x: v2.4.2 (2026-11-26, GitHub releases page; stable/pre-release label not shown [uncertain]). Final 1.x: v1.19.6 (2026-11-17).

**api surface**
- `opencode run [message..] --session <id> | -s <id>` to reopen an existing session (exit 1 'Session not found' if absent). Also `--continue/-c`, `--fork`, `--format json`, `--model/-m`, `--agent`, `--auto`, `--title`, and `--dir` (v1; v2 status [uncertain]).
- `--format json` stdout: one JSON object per line `{type, timestamp, sessionID, ...}`. Event types: tool_use, step_start, step_finish, text, reasoning, error.
- `opencode --version` and `opencode run --help` for per-install capability probing.
- `opencode serve [--port --hostname]` with POST /session `{parentID?, title?}`, GET /session/:id, POST /session/:id/fork, and GET /event (SSE), as a way to pre-create a session and get its id.
- `opencode session list --format json` and `opencode export [sessionID]` for checking that a session exists (v1 docs).
- `opencode import <file>` as a possible pre-create route (id preservation not confirmed [uncertain]).
- Env vars: `OPENCODE_PERMISSION`, `OPENCODE_DISABLE_AUTOUPDATE`, `OPENCODE_DB`, `OPENCODE_CONFIG`, `OPENCODE_GIT_BASH_PATH` (Windows), `OPENCODE_SERVER_PASSWORD`.
- V2 only: `opencode mini --help` (session, model, agent, prompt and replay options), `opencode service`, `--standalone`, `--server [URL]`, `opencode debug paths db`. Their exact semantics were not confirmed [uncertain].

**pitfalls**
- Session ids cannot be pre-assigned. `--session` needs an existing session, and a fresh `opencode run` creates its own id. Acceptance criterion 10 therefore needs a pre-create step, or a deliberate deviation where the id is persisted from the first JSON event.
- The OpenCode 1 to 2 transition in Oct to Nov 2026 is the main breaking change in the research window. The npm package changed from `opencode-ai` to `@opencode/cli` (the old package is frozen at 1.18.35 per a third-party source [uncertain]). The command tree was redesigned, and V1 plugins and the V1 server API do not work in V2. The official V2 docs do not list `run` flags; the third-party claim that v2 `run` dropped `--command`, `--attach`, `--share`, `--dir` and `--interactive` is unverified [uncertain]. Do not hard-code v1 flags without probing `--help`.
- A third-party article says V2 treats unknown flags as an error with exit code 1 instead of ignoring them [uncertain]. If so, passing a flag the installed version lacks (for example `--dir`) fails the whole turn.
- Without `--auto` or an explicit permission config, `opencode run` rejects permission requests, so a build turn can finish without doing the work. `--auto` replies 'once' per request.
- `opencode import` no longer accepts share URLs (sharing was discontinued) and the file is re-homed to the current project and directory, so it is not a safe cross-project session transfer.
- A third-party source says npm 12 blocks the `@opencode/cli` postinstall script unless `--allow-scripts=@opencode/cli` is used, and the binary then refuses to start [uncertain].
- The V2 `opencode service` / shared-background-service model (`--standalone` for a private server) means a `run` may attach to a shared long-lived service rather than own its work. Process-tree kill may not stop the work running in that service. Use `--standalone`, or test it, when killing a stalled turn [uncertain].
- Official docs pages are inconsistent. opencode.ai/docs, /en/docs and /v2/docs serve V2 content, while /v1/docs preserves the V1 reference. Cheat-sheet sites are mixed-version.
- Windows: official docs mention `OPENCODE_GIT_BASH_PATH` and say `OPENCODE_DISABLE_FFF` is on by default on Windows. The `.cmd` shim from npm install is my inference rather than something the docs state [uncertain].

*As of: 2026-11-29. Latest 1.x is v1.19.6 (2026-11-17). Latest 2.x is v2.4.2 (2026-11-26, per the GitHub releases page).*

**Sources**
- [OpenCode CLI docs (V1) – official](https://opencode.ai/v1/docs/cli/) (official-docs) -- "--session | -s | Session ID to continue ... --fork | Fork the session when continuing (use with --continue or --session) ... --auto | Auto-approve permissions that are not explicitly denied"
- [OpenCode CLI docs (V2) – official](https://opencode.ai/v2/docs/cli/) (official-docs) -- "Use opencode run to submit a prompt without opening the interactive interface. It is designed for scripts, CI jobs, and other workflows that need model output directly in the terminal."
- [OpenCode docs home / install – official](https://opencode.ai/docs/) (official-docs) -- "[removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]"
- [Migrate from V1 – official OpenCode docs](https://opencode.ai/v2/docs/migrate-v1/) (official-docs) -- "V2 replaces layered V1 tui.json(c) files with one global terminal client configuration file: ~/.config/opencode/cli.json"
- [OpenCode 2.0 announcement (Anomaly)](https://anoma.ly/notes/opencode-2-0/) (article) -- "1.0 plugins will not work in 2.0 ... run opencode upgrade --major"
- [OpenCode server docs (v1.19.6 source tree)](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/web/src/content/docs/server.mdx) (repo) -- "POST /session — Create a new session (body: parentID?, title?)"
- [OpenCode run.ts at v1.19.6](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/opencode/src/cli/cmd/run.ts) (repo) -- "if (!current?.data) { UI.error("Session not found"); process.exit(1) }"
- [OpenCode session.ts at v1.19.6](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/opencode/src/session/session.ts) (repo) -- "createNext = Effect.fn("Session.createNext")(function* (input: { id?: SessionID ..."
- [OpenCode import.ts at v1.19.6](https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/opencode/src/cli/cmd/import.ts) (repo) -- "Importing from share URLs is no longer supported: session sharing has been discontinued"
- [anomalyco/opencode releases](https://github.com/anomalyco/opencode/releases) (repo) -- "v2.4.2 ... v1.19.6 (17 Nov) - Latest 1.x"
- [OpenCode v1.19.6 release](https://github.com/sst/opencode/releases/latest) (repo) -- "OpenCode 1 now offers the upgrade to OpenCode 2.0."
- [OpenCode CLI 2.0.26: latest version, renamed packages and gotchas – Inside the Loop](https://insidetheloop.dev/tools/opencode) (article) -- "The npm package transitioned from opencode-ai to @opencode/cli ... Unknown flags now produce explicit errors and exit with code 1"


### Official documentation: OpenAI Codex CLI
*Find the OFFICIAL documentation for "OpenAI Codex CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The official OpenAI Codex CLI docs are at developers.openai.com/codex, which now 308-redirects to learn.chatgpt.com/docs. The latest stable release I could read is rust-v0.172.0, dated 2026-11-24. For this build, `codex exec --json` emits JSONL with an initial `thread.started` event carrying `thread_id`, and `codex exec resume <SESSION_ID> "prompt"` reopens that session. The docs show no flag to choose a session id at creation, so the Claude/OpenCode pattern of recording a pre-spawn id doesn't apply to Codex. OSA would have to capture the id from the first JSONL event, or treat Codex as 'reopen unsupported' and use the fallback path.

**Key findings**
- Latest stable on GitHub Releases is tag rust-v0.172.0, released 2026-11-24. The release notes have headings New Features, Bug Fixes, Documentation, Chores and Changelog. They list no breaking changes, only a deprecation: the `code_mode_host_grpc` setting is deprecated and Code Mode host connections use gRPC only.
- The docs now live at learn.chatgpt.com/docs/... (308 redirect from developers.openai.com/codex/...). Some pages still resolve on developers.openai.com, as seen in search results.
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Non-interactive command: `codex exec` (alias `codex e`). Flags: `--json` (newline-delimited JSON events), `--sandbox read-only|workspace-write|danger-full-access`, `--ephemeral` (no rollout files persisted), `--skip-git-repo-check`, `--output-last-message <file>`, `--output-schema`, `--trust`.
- The default `codex exec` sandbox is read-only. Final agent message goes to stdout and progress to stderr. With `--json`, stdout becomes a JSONL event stream.
- JSONL event types: `thread.started`, `turn.started`, `turn.completed`, `turn.failed`, `item.*` (agent messages, reasoning, command execution, file changes) and `error`. The first event is `{"type":"thread.started","thread_id":"<uuid>"}`.
- Resume: `codex exec resume [SESSION_ID] [PROMPT]`, `codex exec resume --last` (most recent session from the cwd) and `--all` (search beyond the cwd). Resume reuses the session's working directory and sandbox permissions. Per the search-result summary, `-C` or `--sandbox` go before `resume` to override the working directory or sandbox, and `--add-dir` before `resume` adds a workspace root [uncertain: this ordering came from a search-result summary, not a page I opened].
- The command reference shows no `--session-id` flag for choosing an id at creation. It does list `--thread-source` (a label only) and `codex exec fork <SESSION_ID> [PROMPT]`, which accepts a UUID or name.
- Sessions persist as local 'rollout files' unless `--ephemeral` is used. The reference page I opened gives no storage path. Config lives under `CODEX_HOME` (default `~/.codex`, `%USERPROFILE%\.codex` on Windows). The rollout files are likely under `~/.codex/sessions` [uncertain: not confirmed on an opened page].
- [removed by OSA: this line looked like an instruction aimed at an AI (governance)]
- Auth for CI: `CODEX_API_KEY=<key> codex exec --json "task"`. Prompt can come from stdin (`codex exec -`, or omit the prompt).
- Windows: per search-result summaries, the CLI runs natively in PowerShell with a native Windows sandbox, and the Linux sandbox is used under WSL2 [uncertain: I read this from search summaries, not an opened Windows page; the windows page URL I guessed returned 404].

**Recommendations**
- Mark Codex as 'reopen supported only after the fact': record `thread_id` from the first `thread.started` JSONL line, persist it to the run records right away, and resume with `codex exec resume <thread_id> "<cut-off note + continue>"`. For acceptance criterion 9/10-style pre-spawn recording, Codex can't take the same path. Resume must tolerate a missing id, which is the same path as the pre-change record format.
- If no `thread_id` was captured (killed before the first event), take the fallback path: a new session for only the unfinished turn, with a note. Do not use `resume --last`, because it could pick up an unrelated session in the same cwd.
- Treat JSONL lines on stdout as activity (`--json`), and also watch the repo and rollout file growth. In `--json` mode stdout is event-based, so a silent but working Codex turn is less likely than in plain-text mode.
- Before enabling reopen support, check the installed CLI's own `codex exec resume --help`, as criterion 11 requires. The docs and installed version drift quickly (docs example v0.143.0 vs release 0.172.0).
- Pass `--sandbox workspace-write` explicitly for build turns, since `codex exec` defaults to read-only. Avoid `--yolo` unless OSA already isolates the run. Don't rely on `--full-auto`.
- Avoid `--ephemeral` for build turns, since it prevents the rollout files that resume needs. Rely only on `--json` event `type` names and `thread_id`, and tolerate unknown event types.
- Kill the whole process tree on stop, since Codex spawns sandboxed children and on Windows may run through an npm `.cmd` shim. Reuse src/util/exec.ts for this.
- Don't run any installer or update command as part of the build or the tests. Use a fake `codex` CLI in tests.

**current version:** 0.172.0 (tag rust-v0.172.0, released 2026-11-24)

**api surface**
- `codex exec --json [--sandbox workspace-write] [-C <dir>] [--skip-git-repo-check] [--output-last-message <file>] "<prompt>"` (or prompt on stdin via `-`)
- JSONL stdout events: `thread.started{thread_id}`, `turn.started`, `turn.completed`, `turn.failed`, `item.*`, `error`
- `codex exec resume <SESSION_ID> "<prompt>"`, with `--last` and `--all` as selectors (avoid `--last`)
- `codex exec fork <SESSION_ID> [PROMPT]` (not needed by this build)
- `CODEX_HOME` (default `~/.codex`) for config and session rollout files; `CODEX_API_KEY` for auth
- `codex exec resume --help` on the installed CLI to confirm reopen support (criterion 11)

**pitfalls**
- Docs moved hosts: developers.openai.com/codex/* now 308-redirects to learn.chatgpt.com/docs/*. Link-check and cite the new URLs.
- No documented way to pre-assign a session id for Codex. The id is only known after `thread.started`, so a crash before that event leaves nothing to resume.
- `codex resume --last` and `codex exec resume --last` are scoped to the cwd, and `--all` widens the search. Both risk resuming the wrong session when several runs share a directory.
- `codex exec` defaults to a read-only sandbox, so a build turn without `--sandbox workspace-write` won't change files.
- `--ephemeral` disables the rollout files, so resume is impossible.
- Docs and CLI drift: the CLI docs example shows v0.143.0 while the latest release is 0.172.0. Flags such as `--full-auto` were not found in the current reference, so don't depend on them.
- Resume reuses the session's saved working directory and sandbox permissions, so a resume from a different cwd or sandbox needs the override flags [uncertain: flag placement came from search summary].
- On Windows, the CLI under WSL uses a different home (`~/.codex` in Linux) than native, so session history isn't shared between the two environments unless `CODEX_HOME` is pointed at one location. This came from a search-result summary rather than a page I opened.
- Release 0.172.0 deprecates the `code_mode_host_grpc` setting. The reviewed release notes don't list other breaking changes, but I only read a summary of one release.

*As of: 2026-11-29 (latest stable release rust-v0.172.0 published 2026-11-24)*

**Sources**
- [openai/codex latest release (rust-v0.172.0)](https://github.com/openai/codex/releases/latest) (repo) -- "Tag Name: rust-v0.172.0; Release Date: November 24"
- [openai/codex releases](https://github.com/openai/codex/releases) (repo) -- "The `code_mode_host_grpc` setting is deprecated."
- [Codex CLI (official docs)](https://learn.chatgpt.com/docs/codex/cli) (official-docs) -- "codex exec — Run tasks from scripts and CI/CD pipelines; codex resume — Reopen recent chats from the current repository"
- [Codex developer commands (CLI surface)](https://learn.chatgpt.com/docs/developer-commands?surface=cli) (official-docs) -- "--ephemeral: Run without persisting session rollout files to disk."
- [Developer commands (official docs)](https://learn.chatgpt.com/docs/developer-commands) (official-docs) -- "codex exec resume [SESSION_ID]; Add --last to continue the most recent session from the current working directory, or --all to search across all sessions."
- [Non-interactive mode (official docs)](https://learn.chatgpt.com/docs/non-interactive-mode) (official-docs) -- "By default, `codex exec` runs in a read-only sandbox. ... {"type":"thread.started","thread_id":"0199a213-81c0-7800-8aa1-bbab2a035a53"}"


### Official documentation: GitHub Copilot CLI
*Find the OFFICIAL documentation for "GitHub Copilot CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

GitHub Copilot CLI is the generally available terminal agent, installed as `@github/copilot` (npm, Node 22+), WinGet, Homebrew or an install script. The latest stable release I could see in the repo is v1.0.117, dated 2026-11-27, with 1.0.118 prerelease builds after it. For this build, `copilot -p <prompt>` runs one non-interactive turn, `--resume=<id>` reopens a session, and a `--session-id` flag exists. The official docs describe `--session-id` as an exact-ID match for resuming an existing session or task. I could not confirm from an official page I read in full that it creates a new session with a caller-chosen UUID. So the build should not rely on pre-assigning the ID the way it does for Claude Code and OpenCode until a real `copilot --help` check confirms it.

**Key findings**
- Latest stable per the repo releases page and changelog: v1.0.117, 2026-11-27. Prereleases v1.0.118-0, -1 and -2 (2026-11-27 and 2026-11-28) are newer. Earlier stable versions listed: 1.0.116 (11-25), 1.0.115 (11-23), 1.0.114 (11-18).
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Authentication uses `/login` or `copilot login`, or a fine-grained PAT with the 'Copilot Requests' permission. The token env vars, in precedence order, are COPILOT_GITHUB_TOKEN, GH_TOKEN, GITHUB_TOKEN. COPILOT_HOME overrides `~/.copilot`.
- The command reference says: `-p/--prompt PROMPT` 'Execute a prompt programmatically. The CLI exits after completion, with a nonzero status if the run is interrupted or the model returns a completely empty final response.' The changelog for 1.0.110 says an empty final response now exits with code 1.
- The command reference says: `--resume[=VALUE]` / `-r` resumes a previous session and accepts a session ID, ID prefix or session name. A bare `--resume` shows an interactive picker that needs a TTY. `--continue` resumes the most recent session in the current working directory, falling back to the globally most recent one, and conflicts with `--resume`.
- A search-result summary of the official command reference quotes `--session-id ID`: 'Use an exact session or task ID when you do not want --resume's broader matching by ID prefix or session name. If the ID matches an existing session or task, that session or task is resumed.' Two of my fetches returned the first sentence, but a third fetch of the docs.github.com page did not find the entry. A second search summary said the changelog mentions rejecting an empty `--session-id=` and an error when `--name` is combined with `--session-id` for an existing session. I could not verify that against the changelog file myself.
- The command reference documents: `--output-format=text|json` (json is JSONL, one object per line), `--silent`, `--stream`, `--allow-all-tools` (env COPILOT_ALLOW_ALL), `--allow-all`/`--yolo`, `--allow-tool`, `--deny-tool`, `--no-ask-user`, `--share=PATH`, `--log-dir` (default `~/.copilot/logs/`), `--log-level`, `--model` and `--add-dir`. `--config-dir` is deprecated in favour of COPILOT_HOME.
- The multiple-sessions page says session files live in `~/.copilot/session-state/SESSION-ID/`, with non-project files in a `files` subfolder. The logs directory `~/.copilot/logs/` is an activity-file candidate. I could not confirm from the docs the exact file names (such as an events.jsonl) that grow during a turn.
- The command reference documents an opt-in 'Restoring an interrupted session' feature behind COPILOT_ENABLE_INTERRUPTED_SESSION_RESTORE=1. It only offers a restore dialog at the next interactive startup, so it is not a programmatic resume path for this build.
- Changelog 1.0.117 says that on Unix, cancelling a shell command now stops orphaned child processes in the shell's process group. Changelog 1.0.111 says exiting the CLI on macOS and Linux stops attached background shells. Neither entry mentions Windows process-tree behavior.

**Recommendations**
- Treat copilot as 'resume supported' via `--resume=<id>`. Before the build, verify `--session-id <uuid>` against the installed CLI's `copilot --help` and one real run in a throwaway dir. If it does not create a session from a caller-chosen UUID, take the fallback path: a fresh session on resume with a 'cut off' note, or an operator-supplied id.
- Build the spawn line as `copilot -p <prompt> --allow-all-tools --no-ask-user` plus `--silent` or `--output-format json`. Pass the prompt as a single argv element and avoid shell quoting through the cmd.exe shim. Consider `--allow-all` only inside the existing sandbox model.
- Use the existing process-tree kill in src/util/exec.ts for Copilot as well, with a Windows test. The changelog's child-process cleanup fixes are Unix-only, so assume Windows leaves orphans.
- For stall detection, include `~/.copilot/session-state/<id>/` (or COPILOT_HOME) and the log dir as growth-watched activity paths. Do not rely on stdout alone, because default `-p` output may be sparse. Confirm which files actually grow by running the installed CLI.
- Do not use `--continue` for exact-turn resume, because it picks the most recent session in the cwd and could grab the wrong session. Do not rely on COPILOT_ENABLE_INTERRUPTED_SESSION_RESTORE.
- Isolate state in tests with COPILOT_HOME pointing at a temp dir, and have the fake CLI accept the same flags.
- Pin or record the detected `copilot --version` in the run record. The CLI ships a release every few days, so flags and behavior shift quickly.

**current version:** 1.0.117 (stable, 2026-11-27); prerelease 1.0.118-2 (2026-11-28)

**api surface**
- copilot -p/--prompt <prompt> (non-interactive turn, nonzero exit if interrupted or the final response is empty)
- copilot --resume[=<session-id|prefix|name>] / -r
- copilot --session-id <id> (exact ID match; whether it creates a new session is [uncertain])
- copilot --continue (not for exact resume)
- --allow-all-tools / --allow-all (--yolo) / --allow-tool / --deny-tool / --no-ask-user
- --output-format text|json (JSONL), --silent, --stream, --log-dir, --log-level, --share <path>, --model, --add-dir
- Env: COPILOT_HOME, COPILOT_GITHUB_TOKEN / GH_TOKEN / GITHUB_TOKEN, COPILOT_ALLOW_ALL, COPILOT_MODEL
- Session state dir: ~/.copilot/session-state/<session-id>/ (honoring COPILOT_HOME); logs: ~/.copilot/logs/
- copilot --version / --help (to be used for the installed-CLI capability check)

**pitfalls**
- `--session-id` semantics are unclear in the official docs I could read. The docs say it resumes an existing session or task, and I could not confirm it creates one with a chosen UUID. An earlier feature request for manually setting a session ID (issue #167) was closed in favour of `--continue`, so pre-assigning IDs may not work.
- `--continue` and bare `--resume` are cwd- or TTY-dependent. Bare `--resume` needs a TTY and will hang or fail in a headless spawn.
- Interrupted-session restore is opt-in, interactive and tied to the startup dialog. It is not a programmatic resume mechanism.
- `-p` exits nonzero if the run is interrupted or the final response is empty (empty-response exit code 1 since 1.0.110). The orchestrator's failure classification must treat these as provider failures, not successes.
- Auto-approve flags give the agent the user's full file and shell access. Documented AUTO_APPROVAL feature-flag removal (1.0.110) shows approval controls are still changing.
- Orphan-process cleanup fixes in the changelog (1.0.111 and 1.0.117) are described for macOS and Linux only. Do not assume the Windows cmd.exe shim and its children are cleaned up. The tree kill must be done by OSA.
- `--config-dir` is deprecated in favour of COPILOT_HOME. Releases ship every few days (1.0.110 through 1.0.117 within 2026-11-12 to 2026-11-27), so flags and behavior can change.
- The `--session-id` guidance and the session-state file layout come partly from search-result summaries and fetch summaries, not from a full read of a page. The fetch summaries were inconsistent about whether `--session-id` appears on the docs.github.com page.

*As of: 2026-11-29. Latest stable v1.0.117 (2026-11-27). Docs pages read between 2026-11-28 and 2026-11-29.*

**Sources**
- [GitHub Copilot CLI command reference (GitHub Docs)](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) (official-docs) -- "This restore behavior is temporarily opt-in while its startup dialog is reworked. Set the COPILOT_ENABLE_INTERRUPTED_SESSION_RESTORE environment variable to 1 to enable it."
- [github/docs source for the CLI command reference](https://raw.githubusercontent.com/github/docs/main/content/copilot/reference/copilot-cli-reference/cli-command-reference.md) (official-docs) -- "--session-id ID: Use an exact session or task ID when you do not want --resume's broader matching by ID prefix or session name."
- [Installing GitHub Copilot CLI (GitHub Docs)](https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli) (official-docs) -- "npm install -g @github/copilot (Node.js 22 or later)"
- [Working with multiple GitHub Copilot CLI sessions (GitHub Docs)](https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/work-with-multiple-sessions) (official-docs) -- "copilot --resume=SESSION-ID ... Session files are stored in ~/.copilot/session-state/SESSION-ID/"
- [About GitHub Copilot CLI (GitHub Docs)](https://docs.github.com/en/copilot/concepts/agents/copilot-cli/about-copilot-cli) (official-docs) -- "If you use an automatic approval option such as --allow-all-tools, Copilot has the same access as you do to files on your computer, and can run any shell commands."
- [Using GitHub Copilot CLI (GitHub Docs)](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/use-copilot-cli) (official-docs) -- "The --continue option quickly resumes the most recently closed local session."
- [github/copilot-cli releases](https://github.com/github/copilot-cli/releases) (repo) -- "v1.0.117 (Latest) - Resume shared sessions even when their selected model is unavailable"
- [github/copilot-cli changelog](https://raw.githubusercontent.com/github/copilot-cli/main/changelog.md) (repo) -- "On Unix, canceling a shell command now stops orphaned child processes that remain in the shell's process group."


### Official documentation: Antigravity CLI
*Find the OFFICIAL documentation for "Antigravity CLI": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The official Antigravity CLI is the Go-based `agy` binary. It is documented at antigravity.google/docs/cli. For OSA's build turn it supports headless `-p/--print` with `--output-format json|stream-json` and a `--conversation <id>` resume flag. It has no documented flag to pre-assign a session or conversation id, because the id is generated by the CLI and returned in the output. So OSA cannot record an id before spawn the way it does for claude-code (`--session-id`) and opencode (`--session`). The antigravity adapter should use the fallback path, or at most capture `conversation_id` from the `init` or `step_update` stream events once the turn starts. The official changelog index I could open tops out at v1.5.16, while a third-party blog reports 1.5.17 (2026-11-25), so the exact latest stable version is unconfirmed.

**Key findings**
- [removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]
- Version: the official changelog index (antigravity.google/docs/changelog, CLI tab) lists CLI versions v1.0.0 through v1.5.16 as newest. A third-party blog reports CLI 1.5.17 released 2026-11-25 with no breaking changes [uncertain]. The official docs page I fetched did not show 1.5.17 or its release notes.
- Headless mode: `-p, --print, --prompt` runs a single prompt non-interactively; `--output-format text|json|stream-json` (default text); `--input-format text|stream-json`; `--json-schema`; `--print-timeout` (e.g. '15m'; '0s' means unlimited, and the reference says 0 waits until the turn completes).
- The JSON envelope has `conversation_id` (documented as 'for resuming later'), `status`, `response`, `error`, `duration_seconds`, `num_turns`, `structured_output`, `json_schema` and `usage`. The stream-json format emits NDJSON events: `init` (cwd, tools, permission_mode, model, agent), `step_update` (conversation_id, step_index, state ACTIVE|DONE, step_type, text_delta, tool_info, subagent_info) and `result`. step_update events are a ready-made activity signal.
- Resume: `--conversation <ID>` resumes a specific conversation, and `-c/--continue` resumes the most recent one. Conversations are scoped to the current working directory, and `--continue` picks the latest for that workspace. Resume and continue are documented only as flags that take an existing id. The conversations and headless docs say nothing about a caller-supplied id for a new conversation. `/fork` allocates a new session id.
- Terminal `status` values: SUCCESS, ERROR, CANCELED, INTERRUPTED, INVALID, WAITING, RUNNING. Success exits 0 and failure exits non-zero, with details on stderr and in the `error` field. Model output goes to stdout, while auth notices, diagnostics and permission messages go to stderr.
- Headless permissions are policy-based, not interactive. Risky actions need `permissions.allow` rules in `~/.gemini/antigravity-cli/settings.json`, or `--dangerously-skip-permissions`. Other flags: `--mode accept-edits|auto|plan`, `--model`, `--effort`, `--agent`, `--sandbox`.
- Auth: first run opens a browser for Google sign-in. Headless alternatives are `GEMINI_API_KEY`, or Vertex AI via `GOOGLE_GENAI_USE_VERTEXAI`, `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION` plus ADC. The docs list auth types oauth-personal, oauth-business, gemini-api-key and agent-platform.
- Local state lives under `~/.gemini/antigravity-cli/`: settings.json, mcp_config.json and cache/CHANGELOG.md. The docs I fetched do not say where conversation files are stored, so there is no documented session-log file to watch for criterion 3 [uncertain].
- `agy changelog` and `agy -p "/changelog"` print release notes (the docs page cites v1.3.2 as an example). Search results say the CLI replaced the hosted Gemini CLI for personal accounts in June 2026 [uncertain].

**Recommendations**
- Set the antigravity adapter's session reopen support to 'reopen by id only, no pre-assignment'. Pre-spawn id recording (criteria 9 and 10) is required only for claude-code and opencode, and antigravity should take the fallback path in tests unless `agy --help` on the installed CLI shows an id-assignment flag. Verify against the installed `agy --help`, since the docs may lag the binary (criterion 11).
- If resume is wanted for antigravity, run with `--output-format stream-json`. Parse `conversation_id` from the first `init` or `step_update` event and persist it to the run records as soon as it appears, so a later resume can use `--conversation <id>`. Treat this as best-effort, because a turn killed before its first event has no id. On a rejected reopen, fall back to a new conversation plus the 'could not be reopened' note (criterion 14).
- Use stream-json `step_update` and `text_delta` events as an additional activity signal for stall detection. Keep the file-change, commit and child-process signals as the primary ones, as with the other providers. Do not rely on `--print-timeout` for the ceiling. Either pass `0s` or leave it unset, so OSA's own stall window and ceiling control termination.
- Headless runs must not block on approvals. Configure `permissions.allow` rules or `--dangerously-skip-permissions` in a deliberate, documented way, and keep it out of any review or verification path so independence is not weakened.
- Installed Windows `agy` may be a native `.exe` or a shim. Kill the whole process tree on stall or ceiling, using the existing `src/util/exec.ts` tree-kill, and cover it with the fake-provider tests (criterion 21). Do not run the vendor installer scripts from the build or tests.
- In the docs, name the binary as `agy`, and note that conversations are cwd-scoped, so resume must run in the same working directory as the original turn.

**current version:** 1.5.16 per the official changelog index; 1.5.17 (2026-11-25) per a third-party blog [uncertain]

**api surface**
- agy -p "<prompt>" --output-format stream-json  (headless build turn; NDJSON init/step_update/result events)
- agy -p "<prompt>" --output-format json  (single envelope with conversation_id/status/error)
- agy --conversation <conversation_id> -p "<resume prompt>" --output-format stream-json  (resume the specific conversation, same cwd)
- agy -c / --continue  (most recent conversation in cwd; avoid for exact-turn resume)
- agy --print-timeout 0s  (leave termination to OSA)
- agy --mode accept-edits|auto|plan, --model, --effort, --agent, --dangerously-skip-permissions, --sandbox
- agy --version  (adapter capability probe) and agy --help  (confirm flags for criterion 11)
- Exit code: 0 on success, non-zero on failure, with the error on stderr; the result event or envelope carries status and error
- Config: ~/.gemini/antigravity-cli/settings.json (permissions.allow), ~/.gemini/antigravity-cli/mcp_config.json; env GEMINI_API_KEY or Vertex AI variables for non-interactive auth

**pitfalls**
- No documented flag to supply a conversation or session id when starting a new conversation, so pre-spawn id recording is not possible from the official docs. The id exists only after the CLI creates it, and a turn killed before its first event has no id to resume.
- `--continue` resumes the latest conversation in the cwd, which could pick the wrong conversation if other runs share the directory. Use `--conversation <id>` for exact resume.
- Conversations are cwd-scoped, so resuming from a different directory or worktree will not find them.
- Headless mode needs pre-approved permissions, or it will stall at WAITING or fail. A stall with status WAITING would look like silence, so OSA's stall detection must not mistake an approval wait for progress.
- The CLI has its own `--print-timeout`. If set, it can end a turn on its own and be mistaken for a provider failure.
- Docs lag releases. The official changelog index in the fetched content shows only version headings without notes, so breaking changes could not be confirmed from the vendor changelog for 2024 to 2026 [uncertain]. Antigravity CLI is a 2026 product that replaced the hosted Gemini CLI for personal accounts, so older Gemini CLI flags and docs do not apply.
- Windows install is a PowerShell, CMD or installer shim. Confirm at test time whether `agy` spawns child processes and that tree-kill covers them.
- Auth is interactive (browser) on first run. CI or headless use needs GEMINI_API_KEY or Vertex AI credentials, and OSA must not read or log these.

*As of: 2026-11-29 (official docs read this session; the latest official changelog index entry seen is v1.5.16, and a third-party report says 1.5.17 on 2026-11-25)*

**Sources**
- [CLI commands - Antigravity CLI (official reference)](https://antigravity.google/docs/cli/reference/) (official-docs) -- "--conversation: Resume previous conversation by ID; -c, --continue: Continue most recent conversation; -p, --print, --prompt: Run a single prompt non-interactive in headless mode and print response"
- [Headless mode - Antigravity CLI (official)](https://antigravity.google/docs/cli/headless/) (official-docs) -- "JSON envelope: conversation_id, status, response, error, duration_seconds, num_turns ... Resume with --conversation [ID] ... Terminal status values: SUCCESS, ERROR, CANCELED, INTERRUPTED, INVALID, WAITING, RUNNING"
- [Managing conversations - Antigravity CLI (official)](https://antigravity.google/docs/cli/conversations/) (official-docs) -- "Conversations are scoped directly to your current working directory ... /fork allocates a new unique session ID"
- [Get started (CLI tab) - Google Antigravity (official)](https://antigravity.google/docs/getting-started?tab=cli) (official-docs) -- "[removed by OSA: this line looked like an instruction aimed at an AI (remote-exec)]"
- [Changelog - Google Antigravity (official)](https://antigravity.google/docs/changelog) (official-docs) -- "CLI versions listed v1.5.16 through v1.5.0, v1.4.x ... v1.0.0 (index only; detailed notes not visible in fetched content)"
- [Changelog command (/changelog) - Antigravity CLI (official)](https://antigravity.google/docs/cli/commands/changelog/) (official-docs) -- "agy -p "/changelog" prints release notes to stdout, or agy changelog as a standalone subcommand; cached at ~/.gemini/antigravity-cli/cache/CHANGELOG.md"
- [CLI best practices - Antigravity CLI (official)](https://antigravity.google/docs/cli/best-practices/) (official-docs) -- "permissions via ~/.gemini/antigravity-cli/settings.json: request-review (default), proceed-in-sandbox, strict"
- [Google Antigravity CLI 1.5.17 Released (GyanAangan blog, third-party)](https://gyanaangan.in/blog/google-antigravity-cli-1517-released-whats-new-how-to-update-and-use-agent-swarms-november-2026) (article) -- "Release date November 25, 2026 ... Breaking changes: none documented"
- [Antigravity CLI install guide (Arm Learning Path)](https://learn.arm.com/install-guides/antigravity/) (article) -- "brew install --cask antigravity-cli; installs to ~/.local/bin; browser sign-in on first use"


### Official documentation: Node.js child_process
*Find the OFFICIAL documentation for "Node.js child_process": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The official Node.js docs for `node:child_process` (nodejs.org/api/child_process.html) are a built-in module that needs no install and no new dependency. The build can rely on `spawn`, `subprocess.kill`, the `exit` and `close` events, `detached`, `windowsHide`, `shell` and `stdio`. Node has no process-tree kill. The docs say that on Windows `kill()` is a forceful terminate that may not stop grandchildren, and that on POSIX `detached: true` makes the child a session and group leader. The orchestrator therefore has to do its own tree kill: `taskkill /T /F` on Windows, and `process.kill(-pid)` on POSIX. The main recent hazards are the CVE-2024-27980 `EINVAL` for `.bat` and `.cmd` files without a shell, the DEP0190 deprecation of passing `args` with `shell:true`, and the DEP0209 deprecation of using `AbortSignal` for resource cleanup.

**Key findings**
- The release page lists v26.13.1 as the latest LTS (listed as 'Lithium'), v24.22.3 and v22.23.5 as LTS lines, and v27.0.0-alpha.0.2.0 as an alpha. A separate download page showed v25.9.0 as EOL. Node 27 is described as moving to an annual release cycle. The page was read via a summarizing fetcher and its version numbers are not independently confirmed.
- child_process is built in. It is loaded with require('node:child_process') or import from 'node:child_process', and no installation is needed.
- spawn options per the docs: `detached`, `windowsHide` (default false), `shell`, `windowsVerbatimArguments`, `signal`, `killSignal` (default 'SIGTERM') and `timeout`.
- `detached`: 'On Windows, enables the child process to continue running after parent exits with its own console window. On non-Windows platforms, makes the child the leader of a new process group and session.'
- kill() on Windows: 'SIGKILL', 'SIGTERM', 'SIGINT' and 'SIGQUIT' (and any other signal name known on Windows, such as 'SIGHUP') 'terminate the process forcefully and abruptly'. 'SIGWINCH' makes kill() throw ENOSYS, and an unknown name such as 'SIGSTOP' throws ERR_UNKNOWN_SIGNAL.
- The docs say 'the signal delivered to the child process may not actually terminate the process', and they say nothing about killing grandchildren. Killing the process tree is therefore the orchestrator's job.
- Windows .bat and .cmd files: execFile cannot launch them. They can be launched with spawn plus `shell` (marked 'not recommended, see DEP0190'), with exec, or by spawning cmd.exe with ['/c', 'my.bat'].
- CVE-2024-27980 (April 2024 security release, fixed in 18.x, 20.x and 21.x): Node errors with EINVAL if a .bat or .cmd file is passed to spawn or spawnSync without the `shell` option. The advisory's workaround is `{shell:true}` when the input is sanitized. This is a breaking change for Windows npm-style shims.
- DEP0190 (runtime deprecation): passing `args` to execFile or spawn with `shell` is deprecated. The docs mark it as deprecated in v23.11.0 and v22.15.0. The recommended alternative is to pass a single command string.
- DEP0209 (runtime deprecation): using `signal` to destroy a long-lived child as resource cleanup is deprecated. The docs say 'The signal option remains appropriate for cancellation, externally propagated aborts, and timeouts.'
- 'exit' fires when the process ends, but stdio may still be open. 'close' fires after the process has ended and its stdio streams have closed, and 'always emit[s] after exit was already emitted, or error if the child failed to spawn'. A grandchild that holds an inherited pipe can therefore delay 'close'.
- 'error' is emitted when the process could not be spawned, could not be killed, a message failed to send, or it was aborted via `signal`. The docs warn that 'exit' may or may not fire after an error, so handlers must guard against running twice.
- `subprocess.exitCode` is null while the process is running. On signal termination `exitCode` is null and `signalCode` is set. `util.convertProcessSignalToExitCode()` converts it to a POSIX exit code.
- The maxBuffer default for exec and execFile is 1024*1024 bytes. The default shell on Windows is process.env.ComSpec, and execFile has no shell by default.
- DEP0196 deprecates calling child_process functions with `options.shell` set to an empty string. I could not read its full text, so only the title is confirmed.

**Recommendations**
- Use only `node:child_process` with no new dependency. Reuse the existing `src/util/exec.ts` and extend it rather than adding a parallel spawn path.
- Implement the tree kill explicitly. On POSIX, spawn with `detached: true` and call `process.kill(-child.pid, 'SIGTERM')`, then SIGKILL after a grace period. On Windows, run `taskkill /pid <pid> /T /F` (for example via execFile), which also covers the cmd.exe shim. Do not rely on `child.kill()` alone, since it kills only the direct child. The taskkill and negative-pid mechanics are not stated in the Node docs, so verify them in the Windows exec test (criterion 21).
- For Windows `.cmd` shims, spawn `cmd.exe` with `['/d','/s','/c', ...]` or use `shell`. Do not spawn a `.cmd` file directly, because it gets EINVAL. Quote and escape arguments carefully and never pass unsanitized text through a shell.
- Avoid the DEP0190 pattern of `spawn(cmd, args, {shell:true})`. Build the full command string yourself, or spawn the interpreter directly with an args array and no `shell` option.
- Set `windowsHide: true` on provider spawns to avoid console windows on Windows.
- Decide completion on 'exit' plus a bounded wait for 'close', and don't wait on 'close' indefinitely. After a tree kill, destroy the stdio streams so that a pipe held open by a grandchild cannot hang the turn. Guard handlers so they don't run twice when both 'error' and 'exit' fire.
- Do not use the `timeout` or `signal` options as the main stall detector. They kill only the direct child, and they cannot express an activity-based window. Use your own timers that reset on activity, plus the hard ceiling, and call the tree kill from them.
- Treat stdout and stderr data events as only one kind of activity signal. The PRD also requires file-system changes, session-log growth, commits and live child processes to count as activity, and those need separate watchers.
- Target Node 22 or later. Node 22, 24 and 26 are all listed as LTS, so the code should run on all three. Check the repo's engines field against the installed Node version before relying on any new API.

**current version:** Node.js v26.13.1 (latest LTS per the nodejs.org release and download pages). v24.22.3 and v22.23.5 are also LTS. These numbers come from a summarized fetch of the page. [uncertain]

**api surface**
- child_process.spawn(command, args, {cwd, env, stdio, detached, windowsHide, shell, windowsVerbatimArguments})
- child_process.execFile(file, args, options, callback), used for taskkill and git
- subprocess.pid, subprocess.kill(signal), subprocess.killed, subprocess.exitCode, subprocess.signalCode
- subprocess events: 'spawn', 'error', 'exit', 'close'
- subprocess.stdout and subprocess.stderr 'data' events, used as activity signals
- subprocess.unref() and subprocess.stdin.end()
- process.kill(-pid, signal) on POSIX with detached: true
- taskkill /pid <pid> /T /F on Windows
- util.convertProcessSignalToExitCode(signalCode)
- options.signal (AbortSignal) and options.killSignal, only for cancellation

**pitfalls**
- On Windows, `subprocess.kill()` terminates only the direct child. A cmd.exe shim and the real CLI behind it can survive, so use a tree kill.
- CVE-2024-27980 (April 2024): spawning a .bat or .cmd without `shell` throws EINVAL on Windows. This hits npm-installed CLI shims such as claude.cmd and codex.cmd. Route them through cmd.exe or `shell`.
- DEP0190 (v22.15.0 and v23.11.0): `args` with `shell:true` is deprecated and gives a runtime warning, and arguments are concatenated unescaped, which is an injection risk.
- DEP0209: do not use AbortSignal as a general resource-cleanup mechanism. It is still fine for cancellation and timeouts.
- 'close' may never fire while a grandchild holds the inherited stdio pipes. This is the likely cause of hangs after a kill.
- 'exit' may or may not fire after 'error', so guard against double handling.
- The kill() docs say 'the signal delivered to the child process may not actually terminate the process'.
- On POSIX, `detached: true` makes a new session. Without a negative-pid kill, grandchildren survive. Kill calls on an already-dead or recycled pid can throw ESRCH, so wrap them in try/catch.
- `windowsVerbatimArguments` is set to true automatically when `shell` is cmd, so quoting is not applied for you.
- Node 27 moves to an annual release cycle. I could not read the details, so confirm which lines CI targets. [uncertain]
- I did not confirm the `subprocess.killed` semantics, because the fetched excerpt omitted them. Do not use `killed` as proof that the process is gone.

*As of: 2026-11-29. The Node.js docs pages were fetched on this date, and the release table showed pages last updated 2026-11-10 to 2026-11-25.*

**Sources**
- [Node.js Documentation: Child process](https://nodejs.org/api/child_process.html) (official-docs) -- "On Windows, where POSIX signals do not exist ... 'SIGKILL', 'SIGTERM', 'SIGINT' and 'SIGQUIT' terminate the process forcefully and abruptly"
- [Node.js Deprecated APIs (DEP0190, DEP0209, DEP0196)](https://nodejs.org/api/deprecations.html) (official-docs) -- "Passing args to node:child_process execFile/spawn with shell option is deprecated"
- [Node.js April 2024 Security Releases (CVE-2024-27980)](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2) (official-docs) -- "Node.js will now error with EINVAL if a .bat or .cmd file is passed to child_process.spawn and child_process.spawnSync without the shell option set."
- [Node.js Previous Releases / release lines](https://nodejs.org/en/about/previous-releases) (official-docs) -- "v26 Lithium LTS v26.13.1; v24 Krypton LTS v24.22.3; v22 Jod LTS v22.23.5"
- [Node.js Download](https://nodejs.org/en/download) (official-docs) -- "v26.13.1 LTS"


### Official documentation: Node.js fs (fs.watch / fs.stat)
*Find the OFFICIAL documentation for "Node.js fs (fs.watch / fs.stat)": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

For this build, use fs.stat (or fs.promises.stat) polling, not fs.watch, as the activity signal. The official docs say fs.watch is 'not 100% consistent across platforms', and its recursive mode and filename argument are unreliable. On Windows, fs.watch also emits no events if the watched directory is moved or renamed. Polling size and mtimeMs of the session or event-stream file, and of git state (HEAD, refs, index), works the same on Windows, Linux and macOS and needs no dependency. The fetch tool returned summaries of the pages rather than raw text, so the fine details below carry [uncertain] where the summaries disagreed.

**Key findings**
- The latest docs page I opened is headed 'Node.js v26.13.1'. The previous-releases page lists v26 'Lithium' as LTS (first released 2026-05-05), v24 'Krypton' as LTS (latest v24.22.3), v22 'Jod' as LTS (latest v22.23.5, docs opened) and v20 as EOL (2026-03-24). v27 is listed as alpha. [uncertain: version and date figures come from an AI-summarised fetch of the pages, not raw text]
- fs.watch(filename[, options][, listener]) options are persistent (default true), recursive (default false), encoding (default 'utf8') and signal (an AbortSignal). The listener receives (eventType, filename). It was added in v0.5.10, per the YAML history in the docs source.
- fs.watch availability caveats (as summarised from the docs): on Windows no events are emitted if the watched directory is moved or renamed. BSD uses kqueue, which watches directories but not files. macOS does not reliably emit 'rename'. Network filesystems (NFS, SMB) may not work reliably. On Linux and macOS the watch is bound to the inode, so a deleted and recreated path keeps watching the old inode. [uncertain: caveat wording was paraphrased by the fetch summariser, and the v22 summary worded the Inodes caveat differently]
- The filename argument to the fs.watch listener is not guaranteed on any platform and may be null. The docs say to have fallback logic.
- The recursive option is documented as supported on macOS and Windows. Linux support was added in v19.1.0 and v20.0.0 per the docs history. [uncertain: one page summary said Linux recursive throws ERR_FEATURE_UNAVAILABLE, which conflicts with the history note, so verify against the raw docs]
- fs.watchFile(filename[, options], listener) uses stat polling. The default interval is 5007 ms and can be set with options.interval. The docs prefer fs.watch where it works.
- fs.stat(path[, options], callback), fs.statSync(path[, options]) and fs.promises.stat(path[, options]) accept { bigint, throwIfNoEntry }. The docs list throwIfNoEntry for the sync form (default true; false returns undefined on ENOENT). The summary applied it to all forms, so treat the async forms as not guaranteed to support it. [uncertain]
- fs.Stats exposes size, mtimeMs, ctimeMs, atimeMs, birthtimeMs, ino and dev, plus isFile() and isDirectory(). mtime has only millisecond precision, and some filesystems do not track atime accurately.
- The fs.stat YAML history mentions changes in v10.5.0 (bigint), v25.7.0 and v26.8.0 (signal support and error-handling options). No breaking change to stat or watch semantics for this use was found in the last 2 years. [uncertain: version numbers come from a summary of the raw docs source]
- fs is a built-in core module, so nothing needs installing and package.json gets no new dependency. It is available as node:fs and node:fs/promises.

**Recommendations**
- Implement the activity probe by polling with fs.promises.stat at an injected interval. Keep it well below the stall window (for example stall window / 4, with a floor). Track the max of mtimeMs and size for watched session or event-stream files, so growth counts as activity (acceptance criteria 3 and 2).
- For repository activity, poll git state cheaply: stat .git/HEAD, .git/index and the branch ref, and read HEAD's SHA. A new commit counts as activity (criterion 4). For working-tree edits, compare a bounded scan of mtimeMs and size, or use git status --porcelain, and exclude .git and node_modules. This keeps criterion 2 working and avoids recursive fs.watch.
- Use fs.watch only as an optional accelerator, never as the sole signal. Handle a null filename, the 'error' event, and watchers that go silent after a rename or recreate. Poll anyway as the source of truth.
- Pass { throwIfNoEntry: false } on statSync, or catch ENOENT in the async calls, because session logs may not exist yet when the turn starts. Treat a missing file as no activity, not as a failure.
- Use the injected clock and interval for all timing (criterion 23). Tests should write or append to temp files at short intervals and use short stall windows. Compare mtimeMs plus size to tolerate coarse timestamp granularity on some filesystems.
- Avoid fs.watchFile for the main path. Its 5007 ms default interval is too coarse for short injected windows unless you set options.interval explicitly.
- Build on the current LTS lines (v22, v24 and v26 per the release page). Do not depend on behaviour specific to the v26 docs, such as the newer stat options. Check the repo's engines field against these lines. [uncertain]

**current version:** Node.js v26.13.1 (latest docs; LTS per the releases page). Other supported lines: v24.22.3 and v22.23.5. [uncertain: figures from a summarised fetch of the releases page]

**api surface**
- import { stat } from 'node:fs/promises'; await stat(path, { bigint?: boolean }) returns Stats with size, mtimeMs, ctimeMs and ino
- fs.statSync(path, { throwIfNoEntry: false }) for sync probes, which returns undefined if the path is missing
- fs.watch(path, { persistent: false, signal }, (eventType, filename|null) => ...) as an optional hint only
- fs.watchFile(path, { interval }, listener) as a fallback poller (not preferred)
- AbortController and the signal option to close watchers on turn end
- Stats.isFile() and Stats.isDirectory() to filter scan entries

**pitfalls**
- fs.watch is documented as not 100% consistent across platforms. On Windows it emits no events if the watched directory is moved or renamed, and SMB or network shares may emit nothing. [uncertain: paraphrased by summariser]
- On Linux and macOS the watch is tied to the inode, so an atomic save (write temp then rename) or a delete and recreate can leave the watcher on a stale inode.
- The filename argument can be null on any platform. Event types are only 'rename' or 'change', and 'rename' is not reliably emitted on macOS.
- Recursive fs.watch has platform history: macOS and Windows natively, Linux only from v19.1.0 and v20.0.0 per the docs. Do not use it for repository scanning. [uncertain: one summary said it throws on Linux]
- fs.watchFile has a 5007 ms default interval, which is too slow for short test windows unless overridden.
- mtime has millisecond precision. Some filesystems have coarser timestamps (for example FAT/exFAT and some network mounts), so combine mtimeMs with size and use a changed-since-last-poll comparison, not a threshold against wall-clock time. [uncertain: filesystem granularity is general knowledge, not from the pages opened]
- A missing file throws ENOENT from stat by default (throwIfNoEntry defaults to true). Session logs may not exist yet.
- Persistent watchers and pollers keep the event loop alive. Use persistent: false or unref and always clean up on turn end, so tests do not hang.
- A fetch tool summarised the pages for me, so verify exact option support per API form (async vs sync) in the raw docs before relying on it. [uncertain]

*As of: 2026-11-29; Node.js docs opened for v26.13.1 (latest) and v22.23.5, release page current to roughly 2026-11-25*

**Sources**
- [Node.js File system API documentation (latest, v26.13.1)](https://nodejs.org/docs/latest/api/fs.html) (official-docs) -- "fs.watch(filename[, options][, listener]) ... persistent, recursive, encoding, signal"
- [Node.js v22.x File system documentation (v22.23.5)](https://nodejs.org/docs/latest-v22.x/api/fs.html) (official-docs) -- "Providing filename argument in the callback is not supported on every platform, and even when supported, is not guaranteed to be provided."
- [Node.js File system documentation source (doc/api/fs.md)](https://raw.githubusercontent.com/nodejs/node/main/doc/api/fs.md) (repo) -- "fs.watch(filename[, options][, listener]) ... Added in: v0.5.10"
- [Node.js previous releases](https://nodejs.org/en/about/previous-releases) (official-docs) -- "v26 (Lithium) ... LTS; v24 (Krypton) ... LTS; v22 (Jod) ... LTS; v20 (Iron) ... End-of-life Mar 24, 2026"


### Official documentation: Git (git status, git rev-parse, git merge-base)
*Find the OFFICIAL documentation for "Git (git status, git rev-parse, git merge-base)": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The build needs only three read-only plumbing commands from Git: `git status --porcelain=v2 -z --branch`, `git rev-parse --verify`, and `git merge-base --is-ancestor`. The official git-scm.com docs show current stable Git as 2.56.1, released 2026-10-26, with Git for Windows 2.56.1 on 2026-11-10. The git-status page was last updated in 2.53.0. Git is a system prerequisite, so no npm dependency is needed. The main pitfalls are the exit-code semantics of `--is-ancestor` (0, 1 and any other non-zero), `git status` taking the index lock unless `--no-optional-locks` is used, and `safe.directory`/ownership errors. The Git 3.0 plan (SHA-256, reftable, `main`) does not list these three commands as breaking, but it means hash length and branch names should not be hardcoded.

**Key findings**
- Current stable Git is 2.56.1, released 2026-10-26, per git-scm.com home page (read 2026-11-29). The Windows install page lists Git for Windows 2.56.1 (v2.56.1.windows.1) released 2026-11-10. I could not open the 2.56.1 release notes (gitlab page did not load), so the contents of that point release are unknown.
- Install on Windows: standalone installer (x64 or ARM64), PortableGit 7z, `winget install --id Git.Git -e --source winget` or `choco install git`. The docs state winget and Chocolatey are not maintained by the Git for Windows project.
- `git status --porcelain` (v1) is documented as stable across Git versions and user config: colour off, paths relative to the repo root. The default long format is 'not guaranteed stable' and may change at any time.
- `--porcelain=v2 --branch` emits headers `# branch.oid <commit>|(initial)` and `# branch.head <branch>|(detached)`, plus `# branch.upstream` and `# branch.ab` when an upstream is set. `(initial)` means an unborn branch with no commits.
- With `-z`, NUL terminates each entry, filenames are not quoted or escaped, and for v1 rename entries the field order is reversed (`to from`) with no `->`.
- `-u`/`--untracked-files` takes `no`, `normal` (default) or `all`. Use `all` to see individual new files inside new directories.
- `git --no-optional-locks status` (equivalent to `GIT_OPTIONAL_LOCKS=0`) is the documented way for background or concurrent callers to avoid index-lock contention, because `git status` otherwise refreshes the index and writes a lock.
- `git rev-parse --verify [-q] <rev>^{commit}` prints the full object name on success and exits non-zero if the revision is invalid. `-q` suppresses the error message. HEAD on an unborn branch makes `rev-parse HEAD` fail. The docs recommend `--end-of-options` before revisions that come from untrusted input.
- Other `rev-parse` options this build can use: `--git-dir` (may be relative to cwd), `--git-path <path>` (resolves relocated paths such as MERGE_HEAD or rebase-merge) and `--show-toplevel` (absolute path). `--is-inside-work-tree` prints true or false. `--abbrev-ref HEAD` gives the short branch name.
- `git merge-base --is-ancestor <A> <B>` exits 0 if A is an ancestor of B, 1 if it is not, and 'errors are signaled by a non-zero status that is not 1'. A commit counts as an ancestor of itself (inferred from standard Git semantics; the page excerpt did not state this) [uncertain].
- `git merge-base --all` lists every merge base. `--independent` prints the commits that cannot be reached from the others. `--fork-point` uses the reflog and can fail once reflog entries expire after gc, so it is unsuitable for 'HEAD descends from recorded commits' checks.
- The `merge-base` docs say nothing explicit about exit status for plain `git merge-base A B` with no common ancestor.
- The Git 3.0 Breaking Changes page (as of 2.55.0, updated 2026-06-29) plans: SHA-256 as default hash for new repos, reftable as default ref storage, `main` as default branch, `safe.bareRepository` default changing to explicit, and Rust becoming a mandatory build dependency. It lists no change to `status`, `rev-parse` or `merge-base`.
- `safe.directory` is only honoured in protected config (system, global and command scopes). The command scope is `GIT_CONFIG_*` environment variables; `git -c safe.directory=...` is not honoured, so a repo owned by another user fails with a 'dubious ownership' error and can't be worked around per-invocation with `-c`.
- Environment controls documented: `GIT_TERMINAL_PROMPT=0` stops prompts, `GIT_CEILING_DIRECTORIES` limits parent-directory repo discovery, `GIT_DIR` disables discovery, `GIT_CONFIG_NOSYSTEM`, and `GIT_CONFIG_GLOBAL` (set to a null device to skip global config).

**Recommendations**
- Run every check read-only and spawn it through src/util/exec.ts with an argv array and no shell. Use `git --no-optional-locks status --porcelain=v2 -z --branch --untracked-files=all`, so the resume check does not hold index.lock or race the provider's own git commands.
- Use only porcelain=v2 and `-z` output for parsing. Never parse the long format. Treat `# branch.oid (initial)` as a repo with no commits.
- Validate each recorded commit with `git rev-parse --verify -q --end-of-options <sha>^{commit}`. Check that HEAD descends from the recorded commits with `git merge-base --is-ancestor <recorded> HEAD`. Handle exit 0 as OK, exit 1 as 'not a descendant' (refuse with explanation), and any other non-zero or spawn error as 'cannot verify' (also refuse and change nothing). Never treat every non-zero exit as 'false'.
- Detect in-progress git operations (merge, rebase, cherry-pick, revert, bisect) by checking for `MERGE_HEAD`, `CHERRY_PICK_HEAD`, `REVERT_HEAD`, `rebase-merge/`, `rebase-apply/` and `BISECT_LOG` via `git rev-parse --git-path <name>`, then a filesystem existence check. The path may be relative to cwd, or in a different gitdir for worktrees and submodules, so don't hardcode `.git/`. I did not find an official-docs statement of this exact file list [uncertain].
- Never run `git reset`, `git clean`, `git checkout -- .` or `git stash` during the resume checks. Keep the preflight to the three read-only commands above so criteria 17 and 18 hold by construction.
- Don't hardcode `master`, `main` or 40-hex hash lengths. Accept 40 or 64 hex characters in validation, to be safe for the SHA-256 default planned for Git 3.0.
- Set `GIT_TERMINAL_PROMPT=0` and run with `cwd` set to the repo. Treat 'dubious ownership' stderr as a refuse-with-message case, and tell the operator to set `safe.directory` in their global config rather than passing `-c`.
- Document Git as a prerequisite (installed from git-scm.com or the Git for Windows installer) and add no npm dependency. Tests should create fixture repos with the system git, using temp dirs and `-c user.name`/`-c user.email`, or `GIT_CONFIG_GLOBAL` pointed at a null file and `GIT_CONFIG_NOSYSTEM=1` for determinism.
- Don't use `--fork-point`, and don't rely on the reflog for ancestry checks.

**current version:** Git 2.56.1 (released 2026-10-26; Git for Windows 2.56.1.windows.1 released 2026-11-10)

**api surface**
- git --no-optional-locks status --porcelain=v2 -z --branch --untracked-files=all (porcelain v2 headers: # branch.oid, # branch.head)
- git rev-parse --verify -q --end-of-options <sha>^{commit} (exit non-zero if invalid)
- git rev-parse --git-dir / --git-path <name> / --show-toplevel / --is-inside-work-tree / --abbrev-ref HEAD
- git merge-base --is-ancestor <recorded-commit> HEAD (exit 0 true, 1 false, other non-zero error)
- git merge-base --all / --independent (optional, not needed for the core check)
- Environment: GIT_OPTIONAL_LOCKS=0, GIT_TERMINAL_PROMPT=0, GIT_CONFIG_NOSYSTEM, GIT_CONFIG_GLOBAL (test isolation)

**pitfalls**
- `merge-base --is-ancestor` has three outcomes (0, 1, other non-zero). Collapsing 1 and errors, for example a missing or garbage-collected commit, hides repository corruption or a missing commit.
- `git status` without `--no-optional-locks` can create index.lock and conflict with the provider's concurrent git operations, or fail while another git process holds the lock.
- The long status format is explicitly unstable. With `-z`, v1 rename order is reversed, and filenames are unquoted, so parse NUL-delimited fields carefully.
- Default `--untracked-files=normal` collapses new directories into one entry. Use `all` to detect individual new files from a stalled turn.
- An unborn branch makes `rev-parse HEAD` fail and `branch.oid` show `(initial)`. Handle this as a distinct case.
- `--fork-point` depends on the reflog, which expires after gc, so don't use it for resume safety.
- Revision strings from run records passed unguarded can be read as options. Use `--end-of-options` and validate hex format.
- `safe.directory` can't be set with `git -c`, so ownership errors need operator action in global config.
- Git 3.0 plans change the default hash (SHA-256), ref storage (reftable) and branch name (`main`). This doesn't affect these three commands but breaks hardcoded hash lengths or branch names. Reading refs directly from `.git/packed-refs` also breaks under reftable.
- On Windows, winget and Chocolatey packages are not maintained by the Git for Windows project, and Git for Windows' own version suffix (`.windows.N`) differs from the core version string.
- The 2.56.1 release notes could not be loaded, so any security or bug fixes in that point release are unverified.

*As of: 2026-11-29 (Git 2.56.1 stable per git-scm.com, released 2026-10-26; Git for Windows 2.56.1 released 2026-11-10; git-status doc page last updated in 2.53.0; Breaking Changes page as of 2.55.0)*

**Sources**
- [Git - git-status Documentation](https://git-scm.com/docs/git-status) (official-docs) -- "git --no-optional-locks status"
- [Git - git-rev-parse Documentation](https://git-scm.com/docs/git-rev-parse) (official-docs) -- "git rev-parse --verify "$VAR^{commit}""
- [Git - git-merge-base Documentation](https://git-scm.com/docs/git-merge-base) (official-docs) -- "exit with status 0 if true, or with status 1 if not. Errors are signaled by a non-zero status that is not 1."
- [Git home page (latest release)](https://git-scm.com/) (official-docs) -- "Latest release 2.56.1 (2026-10-26)"
- [Git - Install for Windows](https://git-scm.com/install/windows) (official-docs) -- "Git 2.56.1 ... Git-2.56.1-64-bit.exe"
- [Git - BreakingChanges Documentation](https://git-scm.com/docs/BreakingChanges) (official-docs) -- "New repositories will use SHA-256 ... reftable ... main as default branch"
- [Git - git-config Documentation](https://git-scm.com/docs/git-config) (official-docs) -- "Protected configuration refers to the system, global, and command scopes."
- [Git - git Documentation (environment variables)](https://git-scm.com/docs/git) (official-docs) -- "--no-optional-locks: Do not perform optional operations that require locks. This is equivalent to setting the GIT_OPTIONAL_LOCKS to 0."


### Official documentation: Windows taskkill
*Find the OFFICIAL documentation for "Windows taskkill": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

taskkill.exe is a built-in Windows command. It needs no install, and it is not versioned separately from Windows. The Microsoft Learn reference page (last updated 2026-02-16 per page metadata) documents the flags this build needs: `/pid <id> /t /f` kills a process and its whole child tree. `/t` follows the parent-child links that exist when taskkill runs. The page does not say what happens to processes whose parent has already exited, so the build should also keep its own bookkeeping of child PIDs. Node's `subprocess.kill()` on Windows only force-terminates the one process, so a cmd.exe shim would leave its children running unless taskkill /t is used.

**Key findings**
- Official page: Microsoft Learn, 'taskkill', windows-server/administration/windows-commands. Page metadata: updated_at 2026-02-16, original ms.date 2017-10-16. The page says it 'Ends one or more tasks or processes' by process ID or image name.
- Syntax from the page: taskkill [/s <computer> [/u [<domain>\]<username> [/p [<password>]]]] {[/fi <filter>] [...] [/pid <processID> | /im <imagename>]} [/f] [/t]
- /t: 'Ends the specified process and any child processes started by it.' /f: 'Specifies that processes be forcefully ended.' /pid: 'Specifies the process ID of the process to be terminated.'
- The official page documents no exit-code table. Exit-code behavior is not on the page [uncertain].
- Multiple /pid flags are allowed in one call. The page's example is `taskkill /pid 1230 /pid 1241 /pid 1253`.
- The page says taskkill 'replaces the kill tool'. It also says the wildcard `*` for /im is accepted only when a filter is applied.
- The /f flag is ignored for remote processes, which are always forcefully ended. This does not matter for local use.
- taskkill is not a Windows API or library, so there is no stable version number. It ships with Windows (the host here is Windows 11 Pro 10.0.26200). The page lists no breaking changes.
- Node child_process docs (v26.13.1 page): on Windows, `subprocess.kill()` with SIGTERM, SIGKILL, SIGINT or SIGQUIT 'terminate the process forcefully and abruptly'. It does not mention the process tree.
- Node docs: on Windows, .bat and .cmd files cannot be launched with execFile(). They need spawn() with `shell`, exec(), or an explicit cmd.exe. Using `shell` with spawn() is 'not recommended, see DEP0190'. This is why npm-installed CLI shims (.cmd) run under cmd.exe, and why killing only the PID Node holds can leave the real provider process alive.
- Node docs: `windowsHide` defaults to false. On Windows, `detached: true` gives the child its own console window and lets it outlive the parent.

**Recommendations**
- On win32, kill a timed-out provider with `taskkill /pid <pid> /t /f`, run through execFile or spawn without a shell. Pass the arguments as an array and never build a command string. Use `windowsHide: true`. Keep this in src/util/exec.ts next to the existing kill logic.
- Use the PID of the spawned process (the cmd.exe shim or the CLI). /t then covers the whole tree below it. Do not use /im, because it can kill unrelated processes with the same image name, such as node.exe or cmd.exe.
- Before killing, treat taskkill as best-effort. If it fails, for example because the PID is already gone, fall back to `child.kill()` and ignore 'not found' failures. Do not rely on exit codes, because the official page does not document them [uncertain].
- On POSIX, keep the separate path: spawn detached and kill the process group (`process.kill(-pid, signal)`). This is not taskkill, and the page I opened does not cover it.
- Test acceptance criterion 21 with a fake provider that starts a grandchild process, for example a node script run through a .cmd shim. After the stop, assert that neither PID is alive. Do this check only on win32.
- Add no dependency such as tree-kill. taskkill is built into Windows, so no new runtime dependency is needed.
- Avoid taskkill's /s, /u and /p flags. Remote use is out of scope, and /p puts a password on the command line.

**current version:** No separate version. taskkill.exe is a built-in Windows command with no install step. Microsoft Learn page last updated 2026-02-16; the page does not list the Windows builds it applies to [uncertain].

**api surface**
- taskkill /pid <pid> /t /f (kill a process and its child tree forcefully)
- taskkill /pid <pid> /t (graceful attempt first, if the build wants a two-step stop)
- Optional /fi "PID eq <n>" filter (not needed)
- Node: child_process.spawn/execFile('taskkill', ['/pid', String(pid), '/t', '/f'], { windowsHide: true })
- Node: subprocess.kill() as fallback; on Windows it force-terminates only the one process

**pitfalls**
- /t only walks the live parent-child links. Children whose parent already exited are not reachable from the parent's PID. The page says nothing about this case [uncertain].
- /t without /f can fail or do nothing on console or GUI-less processes, because it sends a close request. The page does not say this [uncertain]. Use /f for a forced stop.
- Node's `subprocess.kill()` on Windows does not kill the tree. With a cmd.exe shim it can leave the real provider running.
- Do not use /im with names like node.exe or cmd.exe, since it can kill unrelated processes. The page also warns that the wildcard `*` for /im works only with a filter.
- taskkill returns an error if the PID has already exited. Treat that as success for teardown.
- The page states: 'Providing a computer name to the hostname filter causes a shutdown, stopping all processes.' Never build /fi filters from untrusted input.
- Node DEP0190 discourages spawn() with `shell: true`. For .cmd shims, prefer exec() or an explicit cmd.exe with quoted arguments, and mind argument quoting and injection.
- The page shows /p taking a password on the command line, which is visible in process listings. Do not use it.
- The Microsoft page carries ms.update-cycle 1095-days, so it is reviewed about every three years. I found no breaking changes for taskkill in the last 2 years.

*As of: Microsoft Learn taskkill page metadata updated_at 2026-02-16 (fetched 2026-11-29); Node.js docs v26.13.1*

**Sources**
- [taskkill | Microsoft Learn](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill) (official-docs) -- "/t | Ends the specified process and any child processes started by it."
- [taskkill | Microsoft Learn (parameter /f)](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill) (official-docs) -- "/f | Specifies that processes be forcefully ended. This parameter is ignored for remote processes; all remote processes are forcefully ended."
- [Node.js child_process documentation (v26.13.1)](https://nodejs.org/api/child_process.html) (official-docs) -- "'SIGKILL', 'SIGTERM', 'SIGINT' and 'SIGQUIT' terminate the process forcefully and abruptly (similar to 'SIGKILL')"


### Official documentation: TypeScript
*Find the OFFICIAL documentation for "TypeScript": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The current stable TypeScript is 7.0.2, per the npm registry `latest` tag. 7.0 was announced on 2026-07-08 as a native Go port that is about 10x faster than 6.0. Install it with `npm install -D typescript`, and the CLI is still `tsc`. This build only needs `tsc --noEmit` and an ordinary tsconfig, so it uses no TypeScript API. The main risks are the 6.0 default changes that 7.0 inherits (`strict` on, `types` defaulting to `[]`, `rootDir` defaulting to the tsconfig directory, and removed or deprecated options) and the fact that 7.0 has no stable programmatic API. A 7.1 beta that adds one was published 2026-10-20.

**Key findings**
- npm registry `latest` for `typescript` returned version 7.0.2, with engines node >=16.20.0 as read from the registry JSON (as of 2026-11-29). The summarizer's reading of the GitHub releases page also listed 7.0.2 as the latest stable and 7.1 Beta as pre-release, but it printed the years as 2024. Those years are wrong, because 7.0 shipped in 2026, so treat the GitHub dates as unreliable.
- TypeScript 7.0 was announced on 2026-07-08 (blog listing). It is a native Go port, 'often about 10 times faster than TypeScript 6.0', with beta on 2026-04-21 and RC on 2026-06-18.
- TypeScript 6.0 shipped 2026-03-23 as the last release based on the JavaScript codebase. 6.0.3 is the last 6.x patch seen. [uncertain: the 6.0.3 date was not verified.]
- The 7.0 announcement says the install command is `npm install -D typescript` and the executable is `tsc`. A side-by-side package `@typescript/typescript6` provides a `tsc6` executable. Nightlies moved from `@typescript/native-preview` to `typescript@next`.
- The 7.0 announcement says 'TypeScript 7 does not yet expose a stable programmatic API' and expects 7.1 to ship a new, different API. The 7.1 beta (2026-10-20) adds entry points `typescript/sync`, `typescript/async`, `typescript/fs` and `typescript/ast`. Install it with `npm install -D typescript@beta`.
- TypeScript 7.0 is meant to compile code identically to 6.0 if that code compiles cleanly under 6.0 with `stableTypeOrdering` on and without `ignoreDeprecations` set. In 7.0, `stableTypeOrdering` is always on.
- 6.0/7.0 default changes: `strict` is true, `module` is esnext, `target` is the current-year ES version (es2025), `noUncheckedSideEffectImports` is true, `libReplacement` is false, `rootDir` is `.` (the tsconfig directory), and `types` is `[]` (it used to auto-include all `@types/*`).
- 6.0 removed or deprecated: `target es5`, `--downlevelIteration`, `moduleResolution node/node10` (deprecated), `moduleResolution classic` (removed), `module amd/umd/systemjs/none`, `--baseUrl`, `--outFile` (removed), `esModuleInterop:false`, `allowSyntheticDefaultImports:false`, `alwaysStrict:false`, `asserts` import assertions (use `with`), and legacy `module Foo {}` namespace syntax. Passing files on the CLI while a tsconfig.json exists is now an error, and `--ignoreConfig` overrides it.
- The TSConfig reference gives the recommended modern Node setup as `module: nodenext` with `moduleResolution: nodenext` and a target of ES2022 or newer.

**Recommendations**
- Keep the existing `tsc --noEmit` typecheck script and the repo's pinned TypeScript version, and do not upgrade TypeScript as part of this build. The change is a small feature, and a toolchain bump could break the typecheck and boundary-scan criteria (22 and 20). `package.json` must gain no new runtime dependencies. Any TypeScript change belongs in devDependencies only.
- If the repo already typechecks on 6.x or 7.x, set `types` explicitly, for example `["node"]`, and make sure `@types/node` is installed. Otherwise Node globals and imports such as `child_process`, `fs` and `AbortController` stop resolving.
- Use only plain TypeScript language features in the new code, and keep `moduleResolution` as `nodenext` or `bundler`. Do not touch the compiler API (`import ts from 'typescript'`), because 7.0 has no stable programmatic API. If any repo script or the boundary scan uses the compiler API, check it before any upgrade.
- Model the new config fields (stall window, hard ceiling) as ordinary typed config. Under `strict`, handle `undefined` explicitly for optional config such as the legacy `providers.turnTimeoutMs`, and for any new optional session-id fields on old run records (criteria 15 and 16).
- Avoid `ignoreDeprecations` workarounds and the deprecated options listed above in any tsconfig change.
- Do not run any global install such as `npm install -g typescript`, per the build constraint. Use the project-local `npx tsc` or the repo's npm script.

**current version:** 7.0.2 (npm latest as of 2026-11-29); 6.0.3 is the last 6.x patch seen; 7.1 is in beta

**api surface**
- tsc --noEmit (typecheck script; the `tsc` binary is unchanged in 7.0)
- tsconfig.json compilerOptions: strict, module/moduleResolution (nodenext), target, types (explicit ["node"]), rootDir, noUncheckedIndexedAccess
- Language features used: async/await, AbortController/AbortSignal, optional fields on interfaces for back-compatible run records, discriminated unions for stall/ceiling failure kinds
- No use of the TypeScript compiler API (`import ts from 'typescript'`): unstable in 7.0, new entry points only in the 7.1 beta

**pitfalls**
- `types` now defaults to `[]` in 6.0 and 7.0. A project that relied on automatic `@types/node` inclusion will lose Node typings unless it sets `types` explicitly.
- `rootDir` now defaults to the tsconfig directory. Output layout can change if `outDir` was used with an inferred root.
- `strict` is on by default. A tsconfig that never set `strict` will get new errors after an upgrade.
- Removed or deprecated options (`outFile`, `moduleResolution classic`, `node10`, `baseUrl`, ES5 target, AMD/UMD, `esModuleInterop:false`) cause errors or deprecation failures. In 7.0, `ignoreDeprecations` no longer provides an escape hatch for code that needs it. [uncertain: the exact 7.0 behaviour of `ignoreDeprecations` was not read directly on the page.]
- 7.0 has no stable programmatic API. Tools that embed TypeScript (language-service plugins, custom scripts) can break. The new API lands in 7.1, which is still beta.
- 7.0 is a Go-native binary. Behaviour is designed to match 6.0, but edge cases in type ordering or diagnostics output are possible. `stableTypeOrdering` is always on.
- Specifying files on the CLI when a tsconfig.json exists is now an error. Use `--ignoreConfig` if a script does `tsc file.ts`.
- The GitHub releases summary printed the wrong year (2024) for 2026 releases, so do not rely on those dates.
- The npm `engines` field of >=16.20.0 came from a summarized registry response. [uncertain: confirm the minimum Node version for the native 7.x binary before changing the repo's Node baseline.]

*As of: 2026-11-29 (TypeScript 7.0.2 stable; 7.1 beta published 2026-10-20)*

**Sources**
- [TypeScript blog index (devblogs)](https://devblogs.microsoft.com/typescript/) (official-docs) -- "TypeScript 7.0 (July 8, 2026) ... TypeScript 6.0 (March 23, 2026) ... 7.1 Beta (October 20, 2026)"
- [Download TypeScript (typescriptlang.org)](https://www.typescriptlang.org/download/) (official-docs) -- "npm install typescript --save-dev ... npx tsc"
- [Announcing TypeScript 6.0](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/) (official-docs) -- "types now defaults to []; strict is now true by default; --outFile removed; moduleResolution classic removed"
- [Announcing TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) (official-docs) -- "TypeScript 7 does not yet expose a stable programmatic API ... We expect TypeScript 7.1 to ship with a new (and different) API."
- [Announcing TypeScript 7.1 Beta](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-beta/) (official-docs) -- "npm install -D typescript@beta ... typescript/sync, typescript/async, typescript/fs, typescript/ast"
- [TSConfig Reference](https://www.typescriptlang.org/tsconfig/) (official-docs) -- "module: nodenext, moduleResolution: nodenext (modern Node.js projects)"
- [npm registry: typescript latest](https://registry.npmjs.org/typescript/latest) (other) -- "version 7.0.2; engines node >=16.20.0"
- [microsoft/TypeScript releases](https://github.com/microsoft/TypeScript/releases) (repo) -- "TypeScript 7.0.2 - Latest stable release; TypeScript 7.1 Beta (pre-release)"


### Official documentation: Zod
*Find the OFFICIAL documentation for "Zod": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

Zod 4 is the current stable major, and the official docs at zod.dev cover it. It installs with `npm install zod` and imports from `"zod"`. For OSA, the schema change for `providers.turnTimeoutMs` and the new stall and ceiling keys needs only the core API: `z.object`, `z.number().int().min().max().default()`, `z.infer` and `safeParse`. Zod 4 changed several things from v3 (error customization, int safety, `.strict()` and `.passthrough()`, `.default` inside optional fields, `z.record` arity). The repo's installed Zod major must be checked, because it decides which of these apply. The newest patch version I read, 4.6.7, comes from a releases-page summary with an ambiguous year.

**Key findings**
- The Zod 4 announcement page says 'After a year of active development: Zod 4 is now stable!' and gives the install command `npm install zod@^4.0.0`.
- The latest release listed on the GitHub releases page was v4.6.7 (October 12), followed by v4.6.6 (Oct 11) and v4.6.5 (Sep 13). The page summary gave no year, but today is 2026-11-29, so this is probably 2026 [uncertain].
- v4.6.0 added `.validate()`, which checks validity without building a result and is described as up to 35x faster than `.safeParse().success` on a compiled schema.
- Import paths: `import * as z from "zod"` is the standard build, `zod/mini` is the tree-shakable variant, `zod/v4/core` is the core, and `zod/v3` is the legacy API.
- Migration guide: `z.number().int()` now accepts only safe integers, and `z.number()` no longer accepts Infinity.
- Migration guide: error customization is unified under a single `error` parameter. `message`, `invalid_type_error` and `required_error` are deprecated, and `errorMap` is renamed to `error`.
- Migration guide: `.strict()` and `.passthrough()` are replaced by `z.strictObject()` and `z.looseObject()`, and `.merge()` is deprecated in favor of `.extend()`.
- Migration guide: defaults are now applied inside optional fields. `z.record()` requires two arguments (key schema, value schema).
- Migration guide: the string-format methods `z.string().email()` and `z.string().uuid()` are replaced by top-level `z.email()` and `z.uuid()`.
- Migration guide: `ZodError.flatten()` and `.format()` are deprecated. The error-formatting docs offer `z.treeifyError()`, `z.prettifyError()` and `z.flattenError()`, and mark `z.formatError()` as deprecated.
- The API docs list `.default(value)` as the fallback for `undefined` input, `.optional()`, `.refine(fn)`, `safeParse(data)` returning `{ success, data, error }`, and `z.infer<typeof schema>`.
- Zod 4 is faster and smaller than Zod 3. The docs claim string parsing is 14.71x faster and the core bundle shrinks from 12.47kb to 5.36kb gzipped.

**Recommendations**
- Check the repo's existing Zod major in package.json and the existing schema files before editing. Follow whichever version and import style is already there, and add no new dependency.
- Extend the existing providers schema in the same style. Keep `turnTimeoutMs` accepted as `z.number().int().min(1000).max(7200000).default(1800000)`, so existing configs still load (AC 8). Add the new stall window (default 600000) and hard ceiling (default 7200000) as sibling fields with the same pattern, and make sure any `.strict` or `strictObject` wrapper does not reject the old key.
- Keep the default values in the schema and in one exported constant, and test the effective values with `safeParse({})` (AC 7).
- In tests, build schemas or configs with injected short values. Keep the schema's 1000 ms minimum in mind: injected windows below 1000 ms must bypass schema validation by using the internal options type, not the config file path.
- Do not use deprecated v3-style APIs such as `errorMap`, `.flatten()`, `.format()` or `z.nativeEnum()`. Use `z.prettifyError` or `error.issues` for readable messages.
- Document in the docs what `turnTimeoutMs` now controls. This is an OSA decision and not a Zod matter.

**current version:** 4.x stable; latest seen v4.6.7 (October, year unconfirmed) [uncertain]

**api surface**
- import * as z from "zod"
- z.object({...}) and z.strictObject({...}) / z.looseObject({...})
- z.number().int().min(n).max(n).default(n)
- z.string(), z.enum([...]), z.array(schema), z.record(keySchema, valueSchema)
- .optional(), .default(value), .refine(fn)
- schema.safeParse(data), returning { success, data, error }
- error.issues; z.prettifyError(error); z.treeifyError(error); z.flattenError(error)
- z.infer<typeof schema>

**pitfalls**
- Zod 3 to 4 migration (2025): `.strict()`, `.passthrough()` and `.merge()` are deprecated, and `errorMap`, `message`, `invalid_type_error` and `required_error` are replaced by `error`.
- `.default()` is now applied inside optional fields, which can change effective config values for objects that were previously left undefined.
- `z.number().int()` now rejects values outside the safe-integer range, and `z.number()` rejects Infinity. The existing 1000..7200000 range is unaffected.
- `z.record()` needs two arguments, and enum-keyed records are now exhaustive.
- `ZodError.flatten()`, `.format()` and `z.formatError()` are deprecated, and `z.promise()` and `z.nativeEnum()` are deprecated.
- Mixing `zod` and `zod/v3` import paths in one repo can produce type mismatches [uncertain].
- I could not read the npm page (HTTP 403), so the latest version and date are not confirmed from npm. The latest-release facts come from a summarized GitHub releases page.

*As of: 2026-11-29 (latest release seen: v4.6.7, October, year not confirmed)*

**Sources**
- [Zod 4 release notes (zod.dev/v4)](https://zod.dev/v4) (official-docs) -- "After a year of active development: Zod 4 is now stable!"
- [Zod 4 migration guide / changelog](https://zod.dev/v4/changelog) (official-docs) -- "String formats are now represented as subclasses of ZodString, instead of simple internal refinements."
- [Zod API reference](https://zod.dev/api) (official-docs) -- "z.strictObject() — Throws an error when unknown keys are found"
- [Formatting errors in Zod](https://zod.dev/error-formatting) (official-docs) -- "z.prettifyError() - Generates a human-readable string representation of the error"
- [Zod GitHub releases](https://github.com/colinhacks/zod/releases) (repo) -- "v4.6.7 ... v4.6.0 ... a new .validate() method that checks input validity without building a result"


### Official documentation: Vitest
*Find the OFFICIAL documentation for "Vitest": its current stable version, how it is installed or enabled, the API surface this build will use, and any breaking changes or pitfalls in the last 2 years.*

The current stable Vitest is v5.1.2 (GitHub release page, 25 November; the page showed no year, which fits 2026). v5.0 shipped on 3 September 2026 and v4.0 on 22 October 2025. It installs as a dev dependency with `npm install -D vitest` and needs Node >=22.12.0 and Vite >=6.4.0. That is a pitfall if OSA CI or users run an older Node. This build needs `vitest run`, fake timers, `vi.fn`/`vi.spyOn` mocks, `vi.waitFor`, and the `forks` pool (the default). Most of the changes to watch are the v5 mock and assertion changes: `clearMocks` is now on by default and unawaited async assertions fail. The fake-timer docs also say nextTick faking hangs under `--pool=forks`.

**Key findings**
- Current stable is v5.1.2, released 25 November (GitHub release page shows no year). v5.1.0 added `--last-failed` and `--since-last-run`. [uncertain: year of 5.1.2 inferred as 2026]
- Vitest 5.0 was released on 3 September 2026 and Vitest 4.0 on 22 October 2025 (official blog posts).
- The Getting Started guide says: 'Vitest requires Vite >=v6.4.0 and Node >=v22.12.0'. Install with `npm install -D vitest`.
- v4 dropped Node 18 and Vite 5 and rewrote the pool system without tinypool (v4.0.0 release notes). `minWorkers` was removed (set to 0 outside watch mode).
- v5 migration guide: `clearMocks` is now enabled by default (set `clearMocks: false` for the v4 behaviour). `vi.mock`, `vi.unmock` and `vi.hoisted` throw if not at module scope. Unawaited async matchers such as `.resolves` fail the test. `expect.poll()` now rejects if the callback does not settle within the timeout. `testNamePattern` matches full names joined with ' > '. `VITEST_POOL_ID` and `VITEST_WORKER_ID` are now 1-based. JSON and JUnit reporters write to files by default (`stdout: true` restores streaming). `test.sequential` was removed. Config files are no longer searched for in parent directories.
- Default pool is 'forks' (child processes). The pool docs say forks support process APIs such as `process.chdir()` that threads do not. The performance guide says forks are better for compatibility (hanging processes and segfaults).
- `testTimeout` defaults to 5000 ms in Node, with CLI flags `--testTimeout` and `--test-timeout`. 0 disables it. `maxWorkers` defaults to available parallelism minus 1 (minimum 1) when not watching.
- `vi.useFakeTimers()` fakes setTimeout, setInterval, clearTimeout, clearInterval, setImmediate, clearImmediate and Date by default. process.nextTick, queueMicrotask and performance are not faked by default. The docs warn: 'Mocking nextTick is not supported when running Vitest inside node:child_process by using --pool=forks ... hangs when it is mocked.'
- The v5 blog says fake timers now mock the Temporal API alongside Date, but the `vi.useFakeTimers` page text I fetched listed Temporal as not mocked by default. [uncertain: which is right]
- `vi.advanceTimersByTimeAsync` also runs asynchronously scheduled timers. `vi.setSystemTime` accepts Date-style arguments, or Temporal types in v5. `vi.waitFor` retries a callback until it stops throwing or times out.
- Mock API: `mockImplementation`, `mockResolvedValue`, `mockRejectedValue`, `mock.calls`, `mock.results`, `mock.invocationCallOrder`, `mockClear`, `mockReset`, `mockRestore`. The last two differ from `mockClear`: reset also reverts the implementation, and restore also puts back the original descriptor on spies.
- CLI: `vitest run` is a single non-watch run, `vitest <file-filter>` selects files, and `file:line` filtering has existed since v3. `-t` filters by test name and `--pool`, `--maxWorkers` and `--reporter` are supported.

**Recommendations**
- Pin `vitest` as a devDependency only, so there is no new runtime dependency. Check that Node >=22.12 and Vite >=6.4 match the repository engines before adopting or upgrading. If the repo already uses an older Vitest, check which migration steps apply (v4: pool rewrite and Vite 6+; v5: `clearMocks` and async-assertion rules).
- Use `vi.useFakeTimers()` with `vi.advanceTimersByTimeAsync` for stall-window and ceiling logic, but only if the code uses an injectable clock. Prefer injecting short real windows (a few tens of ms) for tests that spawn fake provider CLIs, because child processes and file watchers do not respond to fake timers. Never fake `nextTick` under the default forks pool.
- Do not rely on fake `Date` to drive mtime or file-activity checks. File system mtimes come from the real OS clock, so use real short windows or an injected clock function.
- Keep `pool: 'forks'` (the default). Real child-process tests, `process.chdir` and Windows process-tree tests are safer there than in threads. Set per-test `testTimeout` explicitly for the process-spawning tests, since the 5000 ms default may be tight on Windows cmd.exe shims.
- Because `clearMocks` is now on by default, do not depend on mock call history carrying over between tests. Set up spies inside each test or in `beforeEach`. Always `await` `.resolves` and `.rejects` assertions.
- Use `vi.hoisted` and `vi.mock` only at module top level.
- Avoid vm pools (`vmThreads`, `vmForks`) because the docs list memory-leak and global-mismatch caveats.

**current version:** 5.1.2

**api surface**
- npm install -D vitest; run with `vitest run` (non-watch), optionally `--pool forks`, `--maxWorkers`, `--testTimeout <ms>`, `--reporter`
- import { describe, it, test, expect, vi, beforeEach, afterEach } from 'vitest'
- vi.useFakeTimers({ toFake?, toNotFake? }) / vi.useRealTimers() / vi.advanceTimersByTime(Async) / vi.runAllTimers / vi.setSystemTime / vi.getRealSystemTime
- vi.fn(), vi.spyOn(obj, 'method'), mockImplementation, mockResolvedValue, mockRejectedValue, mock.calls, mock.invocationCallOrder, mockClear/mockReset/mockRestore
- vi.waitFor(cb, { timeout, interval }) and expect.poll for async conditions
- vi.stubEnv / vi.unstubAllEnvs
- vi.mock / vi.hoisted (module top level only)
- test(name, fn, timeoutMs) per-test timeout, plus config keys testTimeout, hookTimeout, teardownTimeout, pool, maxWorkers, fileParallelism, isolate, clearMocks, restoreMocks, mockReset, setupFiles, include

**pitfalls**
- Node >=22.12 and Vite >=6.4 are required from v5. Older Node fails; v4 already dropped Node 18 and Vite 5.
- v5: `clearMocks` is on by default, so mock call history is cleared before each test, which can break tests that assume accumulated calls.
- v5: unawaited `.resolves` and `.rejects` assertions now fail tests, and `expect.poll` rejects on timeout.
- v5: `vi.mock`, `vi.unmock` and `vi.hoisted` outside module scope now throw. `testNamePattern` now matches names joined with ' > '.
- v5: JSON and JUnit reporters write to files by default, which matters if CI parses stdout. Worker and pool IDs are now 1-based.
- v4: rewritten spying implementation (affects vi.fn and spyOn, including class and constructor mocking), poolOptions-era pool config reworked. Check that the repo uses `maxWorkers` instead of old pool-specific options. [uncertain: I could not open the v4 migration page, so the exact poolOptions removal is unverified]
- Fake timers do not fake process.nextTick, queueMicrotask or performance by default, and faking nextTick hangs under the forks pool. Fake timers also do not affect real child processes or OS file mtimes.
- Default testTimeout is 5000 ms. Tests that spawn processes or run on Windows cmd.exe shims need an explicit larger per-test timeout. A timeout does not kill real child processes the test spawned, so tests must clean up their own processes.
- The Windows child-process behaviour of the forks pool is not covered in the performance docs I read, so verify it locally.
- v4 and v5 changelogs list rewritten pool internals, so version-specific pool bugs are possible. Pin the version and read release notes before upgrading.

*As of: Vitest v5.1.2 (GitHub release dated 25 November, year not shown on the page, consistent with 2026); docs read 2026-11-29*

**Sources**
- [Getting Started | Guide | Vitest](https://vitest.dev/guide/) (official-docs) -- "Vitest requires Vite >=v6.4.0 and Node >=v22.12.0"
- [Migration Guide | Vitest](https://vitest.dev/guide/migration) (official-docs) -- "clearMocks enabled by default; unawaited async assertions fail; test.sequential removed"
- [Vitest 5.0 is out!](https://vitest.dev/blog/vitest-5) (official-docs) -- "Vitest 5 requires Vite 6.4.0+ and Node.js 22.12.0+"
- [Vitest 4.0 is out!](https://vitest.dev/blog/vitest-4) (official-docs) -- "Vitest 4.0 released October 22, 2025"
- [Release v4.0.0 | vitest-dev/vitest](https://github.com/vitest-dev/vitest/releases/tag/v4.0.0) (repo) -- "Rewritten pool system, tinypool removed; Node 18 and Vite 5 dropped; minWorkers removed"
- [Release v5.1.2 | vitest-dev/vitest](https://github.com/vitest-dev/vitest/releases/tag/v5.1.2) (repo) -- "Global setup error reporting fixed; read external source maps once per run"
- [vi API | Vitest](https://vitest.dev/api/vi#vi-usefaketimers) (official-docs) -- "Mocking nextTick is not supported when running Vitest inside node:child_process by using --pool=forks"
- [Mocking APIs (vi.fn mock) | Vitest](https://vitest.dev/api/mock) (official-docs) -- "mock.invocationCallOrder - execution sequence across multiple mocks"
- [pool | Config | Vitest](https://vitest.dev/config/pool) (official-docs) -- "The default pool is 'forks'"
- [testTimeout | Config | Vitest](https://vitest.dev/config/testtimeout) (official-docs) -- "Default 5000ms in Node.js; 0 disables"
- [maxWorkers | Config | Vitest](https://vitest.dev/config/maxworkers) (official-docs) -- "uses all available parallelism minus one core for the main thread (minimum 1)"
- [Command Line Interface | Vitest](https://vitest.dev/guide/cli) (official-docs) -- "vitest run - Executes a single test run without watching for changes"
- [Improving Performance | Vitest](https://vitest.dev/guide/improving-performance) (official-docs) -- "forks pool is better for compatibility issues (hanging process and segfaults)"


### Claude Code session id, resume and session log location
*How do --session-id <uuid> and --resume <id> behave in non-interactive (-p) mode, where does Claude Code write its per-session transcript (JSONL) so its growth can be watched, and what happens when a resume id is unknown?*

In `claude -p`, `--session-id <uuid>` creates a new session under an ID you choose. `--resume <id>` reopens an existing one, and the first run's ID must not be reused with `--session-id`. Claude Code writes the transcript as JSONL at `<config dir>/projects/<cwd with non-alphanumerics replaced by '-'>/<session-id>.jsonl`. The config dir is `~/.claude`, or `$CLAUDE_CONFIG_DIR` if set. An unknown resume ID makes Claude Code report `No conversation found with session ID: <id>` and exit non-zero (a third-party page says code 1). OSA should therefore detect that failure and take its new-session fallback. Transcript growth is a useful but not fully reliable activity signal, because the entry format is internal and some versions delayed or skipped transcript writes in non-`-p` modes.

**Key findings**
- Doc (sessions page, Nov 2026): `claude -p` and Agent SDK sessions are left out of the session picker and `--continue`. You can still resume one by passing its ID to `claude --resume <session-id>`. `claude -p --resume <session-id> "prompt"` is the documented scripting form.
- Doc (headless page): `claude -p ... --output-format json` returns a `session_id`, and `--resume "$session_id"` continues it. Resume lookup works from any directory and finds the session by ID: first the current project and its git worktrees, then every other project on the machine. Before v2.1.223 the lookup was scoped to the current project and its worktrees.
- `--session-id` is for creating NEW sessions. Reusing an ID that already has a transcript fails with `Error: Session ID <uuid> is already in use.` (anthropics/claude-code#5524, closed as not planned Feb 2026, reply from a community member rather than an Anthropic maintainer). Resume with `--resume <id>`.
- Issue #24934 (v2.1.39, closed Feb 25 2026): combining `--resume --session-id <id>` gives `Error: --session-id can only be used with --continue or --resume if --fork-session is also specified.` The working pattern is `claude --session-id <uuid> --print "..."` for the first run, then `claude --resume <uuid> --print "..."` with the ID as a positional value and no `--session-id`.
- Retry hazard: when a killed process left its transcript behind, a retry with `--session-id <same id>` is refused as already in use. Stigmer#2613 says the 'engine finds its own local session under that id and refuses it' after a SIGKILL. Spar#241 and agent-workspace PR #82 report the same class of error, but I could not read those pages in full. OSA's resume path must therefore use `--resume <id>` when a transcript exists, and a fresh UUID plus `--session-id` when it does not.
- Transcript location (sessions page and agent-sdk/sessions page): `~/.claude/projects/<project>/<session-id>.jsonl`. `<project>` is the absolute cwd with every non-alphanumeric character replaced by `-`. If the converted name is longer than 200 characters, it is truncated to 200 and a hash of the full path is appended. `$CLAUDE_CONFIG_DIR/projects/` replaces `~/.claude/projects/` when that variable is set. `CLAUDE_CODE_PROJECT_DIR_NAME` (v2.1.234+, only effective with `CLAUDE_CONFIG_DIR`) overrides the `<project>` name.
- Doc: the JSONL entry format is internal and changes between versions. OSA should watch file size or mtime only and never parse the content. `--resume` also accepts the absolute path of a `.jsonl` transcript file.
- Transcript writes can be turned off: `--no-session-persistence` (with `-p`), `CLAUDE_CODE_SKIP_PROMPT_HISTORY` (all modes), and the Agent SDK's `persistSession: false`. If any of these is set, resume cannot work and transcript growth cannot be watched. `CLAUDE_CODE_TRANSCRIPT_LOCAL_GC` limits how large a `-p` session's transcript grows. Whether it shrinks the file or just stops growth is unclear, so size-based watching could mislead; the docs I read don't say.
- Reliability of the transcript as a liveness signal: a third-party page says the file is created when the first prompt is submitted and each content block is appended only when that block completes, so a long single model response or tool call produces no growth. Issue #70632 (v2.1.190, Linux, interactive) saw the JSONL not written until session exit. Issue #78159 (v2.1.209-211) saw interactive sessions write no JSONL or only a 0-byte stub when they inherited `CLAUDECODE`, `CLAUDE_CODE_CHILD_SESSION` and `CLAUDE_CODE_SESSION_ID` from a parent session, while `claude -p` was unaffected. Issue #80683 (Windows, v2.1.218) saw interactive mode write no transcript under a redirected HOME/USERPROFILE, while `-p` wrote it fine. These reports concern interactive mode, not `-p`. Treat transcript growth as one signal among several (file changes, commits, child processes, stdout).
- Unknown resume ID: the documented message is `No conversation found with session ID: <session-id>`. The cross-project lookup resolves an ID only if exactly one other project holds a transcript with messages for it. A hand-copied duplicate makes Claude Code report not-found. Real-world integrators saw the turn fail immediately with `Claude Code stopped early: No conversation found with session ID: <uuid>` (bloks#477). Another page says it exits with code 1 and can also print `Error: --resume requires a valid session ID or session title when used with --print.` I could not confirm the exit code from official docs or which stream carries the message.
- Signal handling in `-p` (headless page): SIGTERM makes `claude -p` exit with code 143. Claude Code terminates the process tree of any still-running Bash command, runs `SessionEnd` hooks, and records no result for the in-progress turn. The interrupted turn is left as is on resume, so the next prompt drives the conversation. `CLAUDE_CODE_RESUME_INTERRUPTED_TURN=1` makes resume continue the interrupted turn instead. An interrupted tool call is not re-run on resume.
- Resuming the same session in two concurrent `-p` runs makes both write one transcript, and messages can be lost; add `--fork-session` to keep both. OSA should never run two processes on one session ID, so a killed provider process must be fully dead before the resume starts.
- Resume does not restore everything. `--mcp-config`, `--plugin-dir`, `--add-dir`, `--settings`, `--fallback-model`, and `--allowedTools`/`--tools`/`--disallowedTools` must be passed again on resume. `-p --resume` starts in the permission mode a new `-p` run would use, except for plan-mode sessions under specific conditions. OSA must re-pass its own permission and tool flags when it resumes.
- Output events: with `--output-format stream-json --verbose`, every event (system/init, `api_retry`, result) carries `session_id`. `system/api_retry` events are emitted during provider-side retries, which is useful stdout liveness evidence. Claude Code also keeps a `-p` run open for up to 10 minutes of idle background work after the turn ends (`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS` overrides this), which can look like a stall at the end of a turn.

**Recommendations**
- Before spawning a Claude Code build turn, generate a UUID (`crypto.randomUUID()`) and write it to the run record. Then spawn with `--session-id <uuid>`, which must be a valid UUID per the CLI reference [uncertain: only seen in a search snippet]. Do not combine `--session-id` with `--resume` unless `--fork-session` is also passed.
- On resume, if the recorded session's transcript exists, spawn with `--resume <recorded id>` (positional value) and a prompt note that the previous attempt was cut off and should carry on. Re-pass all flags that are not restored (permission mode, tool allow/deny lists, `--mcp-config`, `--add-dir`, `--settings`). Do not pass `--session-id` on that call.
- Treat a resume failure as a fallback signal. Match `No conversation found with session ID` in stdout and stderr together, and also check for a non-zero exit with no result event. On a match, run only the unfinished turn in a new session (new UUID, `--session-id`) with a note that the old session could not be reopened. Never reuse the recorded ID with `--session-id`, because it fails as 'already in use' when a transcript exists.
- For the stall watcher, resolve the expected path as `<CLAUDE_CONFIG_DIR or ~/.claude>/projects/<cwd with non-alphanumerics replaced by '-'>/<id>.jsonl`. Tolerate a missing file, and tolerate long cwds that get a truncated name plus hash. If the exact directory isn't found, fall back to scanning `projects/*/<id>.jsonl`. Treat size or mtime growth as activity and never parse the JSONL, since its format is internal.
- Do not rely on the transcript alone. Transcript growth is block-granular and some versions skipped writes in interactive mode. Combine it with stdout/stderr bytes, repo file changes, new commits and live child processes, as the acceptance criteria already require. Set the stall window above Claude Code's own API retry waits, and expect `system/api_retry` events on stream-json stdout.
- Unset the inherited `CLAUDECODE`, `CLAUDE_CODE_CHILD_SESSION`, `CLAUDE_CODE_ENTRYPOINT` and `CLAUDE_CODE_SESSION_ID` variables in the child environment if OSA can be launched from inside a Claude Code session. Issue #78159 showed they suppressed transcript writes in interactive mode, though `-p` was fine.
- Do not pass `--no-session-persistence`, and do not set `CLAUDE_CODE_SKIP_PROMPT_HISTORY` or a redirected HOME/CLAUDE_CONFIG_DIR that is not stable across turns, in build turns. Otherwise there is nothing to resume or watch. If OSA ever overrides `CLAUDE_CONFIG_DIR`, record it in the run record so resume and the watcher use the same one.
- Stop a stalled turn by killing the whole process tree (the existing `src/util/exec.ts` behavior). Wait for exit before resuming, because two live processes on one session ID corrupt the transcript. On Windows, check that killing the cmd.exe shim also kills the `claude` node child. SIGTERM semantics only apply on POSIX; on Windows a tree kill is abrupt, so expect no clean result record and no `SessionEnd` hooks.
- In docs and adapter code, state that Claude Code supports session reopen via `--resume <id>` and session creation via `--session-id <uuid>`, and record the installed CLI version (the docs mention v2.1.223 and later for cross-directory lookup). Because OSA cannot run commands in this research task, verify `claude --help` on the installed CLI when writing the adapter note (acceptance criterion 11).
- In fake-CLI tests, simulate three behaviors: `--session-id` with an existing id gives `Error: Session ID ... is already in use.` with exit 1; `--resume <unknown>` prints `No conversation found with session ID: <id>` and exits 1; and `--resume` alongside `--session-id` without `--fork-session` is rejected. Do not assert on JSONL contents, only that the file grows.

*As of: 2026-11-29 (docs read from code.claude.com; issues cite Claude Code versions 2.1.39 to 2.1.233, with the doc pages mentioning features up to about v2.1.327)*

**Sources**
- [Manage sessions - Claude Code Docs](https://code.claude.com/docs/en/sessions) (official-docs) -- "By default, Claude Code stores transcripts as JSONL at `~/.claude/projects/<project>/<session-id>.jsonl`, where `<project>` is your working directory path with non-alphanumeric characters replaced by `-`. ... If no stored session matches the ID, Claude Code reports `No conversation found with session ID: <session-id>`."
- [Run Claude Code programmatically (headless / -p) - Claude Code Docs](https://code.claude.com/docs/en/headless) (official-docs) -- "session_id=$(claude -p "Start a review" --output-format json | jq -r '.session_id'); claude -p "Continue that review" --resume "$session_id" ... If you stop a `claude -p` run with SIGTERM ... Claude Code exits with code 143."
- [Work with sessions - Agent SDK - Claude Code Docs](https://code.claude.com/docs/en/agent-sdk/sessions) (official-docs) -- "Claude Code stores sessions under `~/.claude/projects/<encoded-cwd>/*.jsonl`. If you set the `CLAUDE_CONFIG_DIR` environment variable, look under `$CLAUDE_CONFIG_DIR/projects/` instead."
- [CLI reference - Claude Code Docs](https://code.claude.com/docs/en/cli-reference) (official-docs) -- "`claude -r "<session>" "query"` | Resume session by ID or name. (The flags table row for `--session-id` was in a part of the page I could not read; its 'must be a valid UUID' wording is [uncertain].)"
- [[BUG] Session-ID launch is not working - Error: Session ID is already in use. (anthropics/claude-code #5524)](https://github.com/anthropics/claude-code/issues/5524) (repo) -- "Error: Session ID 736bd807-d4ce-482f-b62f-06fa6a560b2d is already in use. ... `--session-id` is only for creating _new_ sessions with a specified ID."
- [[BUG] Can't resume a session created via `--print` (anthropics/claude-code #24934)](https://github.com/anthropics/claude-code/issues/24934) (repo) -- "Error: --session-id can only be used with --continue or --resume if --fork-session is also specified. ... resolved by omitting --session-id in the resume command and passing the session ID as a positional argument to --resume."
- [runner: a Claude turn picked up after its runner was killed fails 'Session ID ... is already in use' (stigmer #2613)](https://github.com/stigmer/stigmer/issues/2613) (repo) -- "The engine finds its own local session under that id and refuses it. (Third-party integrator describing a killed-then-retried turn.)"
- [Claude Code turns fail permanently when a stored resume session ID is no longer on disk (bloks #477)](https://github.com/hamedgitty/bloks/issues/477) (repo) -- "Claude Code stopped early: No conversation found with session ID: <uuid>"
- ["No conversation found with session ID" in Claude Code: where --resume looks and why it misses - Think Facility](https://www.thinkfacility.com/errors/claude-code-no-conversation-found-with-session-id/) (article) -- "Exits with code 1 when the session cannot be found (third-party page; stream not specified; may also show 'Error: --resume requires a valid session ID or session title when used with --print.')."
- [[BUG] 2.1.190 Linux: active session transcript .jsonl not written until session exit (anthropics/claude-code #70632)](https://github.com/anthropics/claude-code/issues/70632) (repo) -- "~/.claude/projects/<slug>/<session-id>.jsonl only appears after session ends (v2.1.190, Linux; closed as not planned Aug 2026)."
- [Interactive mode never writes conversation transcript when HOME/USERPROFILE is redirected (Windows, 2.1.218) (anthropics/claude-code #80683)](https://github.com/anthropics/claude-code/issues/80683) (repo) -- "The `-p` (print mode) flag does write transcripts correctly even with redirected HOME/USERPROFILE."
- [Sessions on claude-fable-5 stop writing local transcript JSONLs since ~2.1.209 (anthropics/claude-code #78159)](https://github.com/anthropics/claude-code/issues/78159) (repo) -- "Cause was inherited CLAUDE_CODE_CHILD_SESSION=1, CLAUDECODE=1 and a foreign CLAUDE_CODE_SESSION_ID; `claude -p` (headless) worked under both envs."
- [[Bug] Session ID collision ... 'already in use' errors in background sessions (anthropics/claude-code #87399)](https://github.com/anthropics/claude-code/issues/87399) (repo) -- "Orphan job directories in ~/.claude/jobs/ without corresponding .jsonl transcript files ... The session ID allocator reads the jobs registry (v2.1.233, Windows; closed as not planned Sep 2026)."


### OpenCode --session continue-or-create semantics and event/log files
*Does `opencode run --session <id>` create the session if it is missing, what id format does it accept, and which on-disk storage or event output grows during a turn?*

Whether `opencode run --session <id>` creates a missing session depends on the OpenCode major version. In 1.x (the article tested 1.19.5), an unknown id fails the lookup and prints "Session not found". In 2.x (tested 2.2.5), the flag help reads "Session ID to continue, or to create if it does not exist", and `run` creates the session at once. Session ids look like `ses_` plus 26 alphanumerics, and a build turn mainly grows `opencode.db` and `opencode.db-wal` plus `log/opencode.log`. `--format json` events are sparse, because tool calls appear only on completion. I could not open `run.ts`, so the 1.x versus 2.x behaviour comes from a third-party article and issue threads. Only the article's own flag-help quote is confirmed.

**Key findings**
- Version split (third-party article dated 7 Nov 2026): in opencode 1.19.5 'A malformed ID gets `Invalid session ID`. A missing one fails the lookup. `opencode run` prints `Session not found`.' In 2.2.5 the flag help says 'Session ID to continue, or to create if it does not exist', and `session-target.ts` creates that session at once. A typo'd id is therefore silently created in 2.x, except with --fork. I did not read the source myself.
- 1.x failure mode is silent. paperclip issue #2253 reports that `opencode run --session <stale id>` exits with code 0, empty stdout and empty stderr (reported for v1.3.9+). Issue #28407 (v1.15.5, Windows) reports 'Session not found' with exit code 0 and no useful output. A caller that checks only the exit code will treat this as success. OSA must treat 'zero JSON events and no session activity' as a failure.
- Id format: ids start with `ses_`. Newly generated ids are `ses_` + 12 lowercase-hex timestamp characters + 14 base62 characters. PR #66461 uses the strict pattern `^ses_[0-9A-Za-z]{26}$` for subagent continuation, while the shared Session.ID schema stays a loose `^ses`. Old UUID-style ids from early versions are not valid (paperclip #2253). The server-side validator for `run --session` in 2.x was not read, so strict pattern acceptance there is unverified.
- In 2.2.5 an explicit id with no row in the new database creates a new empty session reusing that id (issue #61947, OpenCode 2.2.5). A session that exists only in the legacy 1.x table 404s and is then shadow-created. The proposed fix is to fail with a clear error instead. Session lookup is also per project directory, so the id may not resolve from a different cwd. Run resumes in the same cwd as the original turn.
- --continue overrides --session when both are passed (issue #11680, v1.1.48, closed as not planned). OSA should pass only --session.
- Custom-id creation through the HTTP API (issue #2159) was closed as completed on 2026-04-12 with a comment that it was 'mostly already implemented'. Issue #12916 was closed as a duplicate of #2159 on 2026-02-10. In the 1.x line, `Session.create()` did not expose a caller-chosen id.
- `--format json` emits JSONL on stdout with envelope {type, timestamp (ms), sessionID, part}. Types seen: step_start, text, reasoning, tool_use, step_finish, error. Issue #64851 (2.3.0 dev) also lists background_wait and retry. 'The CLI JSON output does not emit pending/running tool states', so a long silent tool call or sub-process produces no stdout. This supports the PRD's activity probes (file changes, commits, child processes, log growth) over stdout alone.
- Storage in v1.14+ and 2.x: a single SQLite database `opencode.db` with tables session, message and part. Default paths are `~/.local/share/opencode/opencode.db` on Linux and macOS and `%LOCALAPPDATA%\opencode\opencode.db` on Windows. `OPENCODE_DATA` redirects the data directory and `OPENCODE_DB` overrides the database path. WAL mode creates `opencode.db-wal` and `opencode.db-shm`, which take the new message and part writes before checkpoint. A `storage/` directory holds session diffs and migration state. Versions before 1.14 used JSON files under `storage/session|message|part`.
- Log file: OpenCode docs say installed builds write `~/.local/share/opencode/log/opencode.log`. No log-dir override variable is documented. The sizes of the log and the WAL files are the natural 'growing file' signals. The WAL is the better signal because it is written during model streaming.
- OpenCode 2.x docs list `--archived` (create the session archived for CI or scripted runs), `--continue`, `--session` and `--format json`. Plugin note: resuming via --session emits no `session.created` event (issue #39711, 1.18.10, closed not planned). Do not rely on that event.

**Recommendations**
- Treat create-if-missing as a capability, not an assumption. Before spawning, probe `opencode run --help` (or the version) and check that the --session text contains 'or to create if it does not exist'. Record the result per installed version. Only when it is present, pre-generate the id, persist it to the run records, and spawn with `--session <id>`. If it is absent (1.x), use the unsupported/fallback path in tests and docs.
- Generate ids in canonical form: `ses_` + 12 lowercase hex characters + 14 base62 characters, 30 characters in total, matching `^ses_[0-9A-Za-z]{26}$`. Never use UUIDs. Treat acceptance of this format by 2.x as unverified, and keep the fake-CLI tests aligned with the strict pattern.
- On resume, pass the same recorded id with --session and never together with --continue or --fork. Run in the same cwd and repo as the original turn. Because 2.x silently creates a new empty session for a lost or unknown id, do not assume the old conversation was reopened. After resume, confirm the id exists in `opencode.db` or that the first JSON event's sessionID matches. If the old conversation was not reopened, add the 'old session could not be reopened' note. If you cannot check, document that limitation.
- Detect the 1.x silent failure: a resume with a missing id exits 0 with no stdout. Treat a zero-event exit-0 run (no JSON lines, no file or log activity) as a rejected session and route it to criterion 14's fresh-session fallback instead of marking the turn successful.
- Use stdout JSON events only as one activity signal. Tool calls appear only on completion, so a silent long tool or child process can run for minutes without output. Combine them with the PRD's other probes. Add the mtime and size of `opencode.db`, `opencode.db-wal` and `log/opencode.log` as OpenCode-specific growth probes. Resolve the data directory from `OPENCODE_DATA`, `OPENCODE_DB` and XDG or LOCALAPPDATA, and tolerate absent files. Do not parse the schema, because it is not a stable public API.
- Avoid opening or reading `opencode.db` while OpenCode is writing, because a reader that skips the WAL gets a torn view. Use stat-only probes.
- Document in the adapter that OpenCode's behaviour for an unknown session id differs between 1.x and 2.x, and cite the version tested (1.19.5 and 2.2.5).

*As of: 2026-11-29. The sources are the third-party article of 2026-11-07 (opencode 1.19.5 and 2.2.5), GitHub issues from 2026 (OpenCode up to 2.3.0 dev), and the OpenCode docs as fetched on this date.*

**Sources**
- [opencode resume: --continue, --session, /sessions, and where the sessions live](https://getagenttools.com/blog/opencode-resume/) (article) -- "In opencode 2.2.5 the flag help says 'Session ID to continue, or to create if it does not exist'. In opencode run, session-target.ts creates that session at once. [1.19.5:] A missing one fails the lookup. opencode run prints Session not found."
- [opencode_local: stale session ID in agent_runtime_state causes silent exit (exit 0, 0 tokens, no work done) · Issue #2253 · paperclipai/paperclip](https://github.com/paperclipai/paperclip/issues/2253) (repo) -- "OpenCode then silently exits with code 0 and produces no stdout when the given session ID doesn't exist in its store."
- [session: -s <id> from another project 404s and silently creates a shadow session with the same ID · Issue #61947 · anomalyco/opencode](https://github.com/anomalyco/opencode/issues/61947) (repo) -- "silently creates a new empty session reusing the requested ID (OpenCode 2.2.5)"
- [opencode run returns Session not found in headless mode (v1.15.5, Windows) · Issue #28407 · anomalyco/opencode](https://github.com/anomalyco/opencode/issues/28407) (repo) -- "Session not found with exit code 0"
- [fix(core): constrain subagent continuation session IDs · PR #66461 · anomalyco/opencode](https://github.com/anomalyco/opencode/pull/66461) (repo) -- "^ses_[0-9A-Za-z]{26}$ ... 12 hex + 14 base62 characters"
- [Allow setting custom session ID when creating a session · Issue #12916 · anomalyco/opencode](https://github.com/anomalyco/opencode/issues/12916) (repo) -- "Session IDs must start with the ses_ prefix. Identifier.descending() validates this prefix and returns provided IDs directly if valid. (closed as duplicate of #2159, Feb 10, 2026)"
- [Create session with specified ID · Issue #2159 · anomalyco/opencode](https://github.com/anomalyco/opencode/issues/2159) (repo) -- "Closed as completed (April 12, 2026); feature 'mostly already implemented'"
- [Correct CLI --continue --session syntax for persisting sessions is malfunctioning · Issue #11680 · anomalyco/opencode](https://github.com/anomalyco/opencode/issues/11680) (repo) -- "if you pass -c, -s is ignored (regardless of the short or long form)."
- [Plugin events miss session.created for sessions resumed via --session flag · Issue #39711 · anomalyco/opencode](https://github.com/anomalyco/opencode/issues/39711) (repo) -- "no session.created event is emitted when resuming with --session (v1.18.10)"
- [cli(run): --format json omits synthetic background completion notices and completed compactions · Issue #64851 · anomalyco/opencode](https://github.com/anomalyco/opencode/issues/64851) (repo) -- "emits background_wait, step_start, text, reasoning, tool_use, step_finish, retry, and error (OpenCode 2.3.0 dev)"
- [OpenCode run --format json Event Cheatsheet - Little Bear Apps](https://littlebearapps.com/help/untether/opencode-stream-json-cheatsheet/) (article) -- "The CLI JSON output does not emit pending/running tool states"
- [What Does OpenCode Store Locally? opencode.db Explained — vibe-replay](https://vibe-replay.com/blog/opencode-local-storage/) (article) -- "opencode.db-wal — pending transactions not yet committed to the main file; Windows: %LOCALAPPDATA%\opencode\opencode.db; OPENCODE_DATA redirects the data directory"
- [Where OpenCode stores your session history (promptwake)](https://promptwake.com/blog/where-opencode-stores-session-history) (article) -- "opencode.db-wal and opencode.db-shm ... storage/ directory — Contains session diffs and migration state"
- [OpenCode Troubleshooting docs](https://opencode.ai/docs/troubleshooting/) (official-docs) -- "Installed builds write logs to: ~/.local/share/opencode/log/opencode.log"
- [OpenCode CLI commands reference (open-code.ai)](https://open-code.ai/en/docs/cli/commands) (other) -- "--session: Continue a specific session; --archived: Create the session archived for CI/scripted runs"


### Codex, Copilot and Antigravity CLI resume support
*Do the Codex CLI, GitHub Copilot CLI and Antigravity CLI support starting with or resuming a caller-chosen session id non-interactively, and do they write session logs that can be watched for activity?*

Only Copilot CLI (v1.0.51 or later) accepts a caller-chosen session id for a new non-interactive session, through `--session-id=<uuid>`. Codex can only resume an id that it generated itself: a caller-chosen id was requested in several issues, and the one I could open (#7801) is still open. Antigravity CLI (`agy`) emits a `conversation_id` in `--output-format json` and `stream-json` output and resumes with `--conversation <id>` (v1.1.8 or later). Whether `--conversation` creates a new conversation from an unused id is not confirmed. All three write on-disk session records, but only Codex's rollout path is confirmed as append-only JSONL. For OSA, Codex and Antigravity need the 'capture the id after spawn' path or the fallback path. Copilot can use the pre-spawn record, if the installed CLI's help shows `--session-id`.

**Key findings**
- COPILOT: Release v1.0.51 (2026-05-20) says: '--session-id=<id> resumes known sessions or tasks, and starts new sessions with a specific UUID'. A third-party integration PR says the CLI only accepts the `=` form and that older versions have no `--session-id=`. It also shows a follow-up call using `-p ... --no-color --resume <uuid>`.
- COPILOT: Non-interactive resume uses `--resume=<SESSION-ID>` (or `--continue` for the most recent session), combined with `-p`. A scripting article describes no way to pre-assign an id and recommends a SessionStart hook or a diff of `~/.copilot/session-state/` to capture one. That article predates `--session-id` support, so it is not a counter-example.
- COPILOT: The GitHub docs say session data is written incrementally into a session-specific subdirectory of `~/.copilot/session-state/`. A SQLite index at `~/.copilot/session-store.db` can be rebuilt from the session files. `COPILOT_HOME` relocates `~/.copilot/`. The file name `events.jsonl` comes only from a search snippet, so I did not confirm it. The official command reference I opened did not document `--session-id`, `--log-dir` or `-p`, so the installed `copilot --help` is the authority.
- CODEX: `codex exec resume <SESSION_ID> "prompt"` and `codex exec resume --last` exist. `codex exec --json` emits JSON Lines events including `thread.started` with `thread_id`. Sessions persist under `~/.codex/sessions/` unless `--ephemeral` is passed.
- CODEX: There is no confirmed caller-chosen id for a new session. Issue #7801 ('Allows specifying a SessionID...', opened 2025-12-10) is open with no maintainer commitment, and its last visible activity was 2026-11-10. Issues #15271 and #13242 were closed as duplicates of it. #13242 mentions a commit adding `--session-id`, but #7801 says it is not shipped and I found no release note for it. Issue #46672 asks for a caller-supplied `--thread-id`; its author closed it on 2026-09-19.
- CODEX: The maintainer answer in closed issue #3817 (2025-10-31) was to read `thread_id` from `exec --json` and run `codex exec resume <thread_id>`. The same thread says CLI flags are not preserved on resume (each exec/resume invocation must be passed its flags again), so the adapter must re-pass model, sandbox and approval flags.
- CODEX: The session log is `~/.codex/sessions/YYYY/MM/DD/rollout-<local-ts>-<thread-id>.jsonl`, one append-only JSONL file per session. It is created when the first prompt is recorded, so the path cannot be known before spawn without a directory scan. The format is undocumented officially, and rollouts may be compressed to `.jsonl.zst` after 7 days (from a search snippet only). Even on a stalled run, `thread.started` on stdout gives the id.
- ANTIGRAVITY: The CLI is `agy`. Relevant flags are `-p/--print` (headless), `--output-format text|json|stream-json`, `--conversation <id>`, `-c/--continue`, `--print-timeout` (default 0s) and `--log-file`. The reference says `--conversation` resumes a previous conversation by id.
- ANTIGRAVITY: Issue #7 was closed as fixed in v1.1.8 (2026-10-02). The maintainer said '--output-format json / stream-json now include conversation_id, which you can pass to --conversation'. The issue asked for `--conversation <id>` on a non-existent id to create that conversation. The maintainer reply confirms only the emit-and-resume half, so caller-chosen creation is unconfirmed.
- ANTIGRAVITY: The issue mentions `~/.antigravitycli/` with per-workspace symlink files pointing at `<uuid>.json`. No source I opened documents whether the conversation file grows during a run, or its format. Do not rely on it as an activity signal until checked against the installed CLI. `--log-file` can point the CLI's own log at a known path, which may be a watchable activity file (unverified).
- Codex rollout files, Copilot session-state files and Antigravity's `~/.antigravitycli/` files are undocumented internals and may change. Treat file growth as an extra activity signal only. Stdout, repository changes, commits and child processes must stay as signals too.

**Recommendations**
- Do not hard-code support. For each adapter, decide 'supports pre-spawn session id' / 'supports resume by id' / 'neither' from the installed CLI's `--help` output, as acceptance criterion 11 requires. Record the result in the adapter code or docs.
- Copilot: if the help shows `--session-id`, write the uuid to the run record before spawn and pass it in the `--session-id=<uuid>` form (a single argument with `=`). On resume, call `--resume=<id>` (or `--resume <id>`) with `-p` and the 'cut off' note. If `--session-id` is absent (older than 1.0.51), take the fallback path.
- Codex: do not pass an invented `--session-id`. Spawn `codex exec --json`, parse `thread.started.thread_id` from stdout as soon as it appears, and persist it immediately. Resume with `codex exec resume <thread_id> "<note + prompt>"`, re-passing model, sandbox and approval flags. If the process dies before `thread.started`, the record has no id, so use the fallback path of a new session on the kept files.
- Antigravity: capture `conversation_id` from `--output-format stream-json` and resume with `--conversation <id>`. Mark pre-spawn id support as 'unconfirmed' unless a test against the installed CLI shows a fresh id creates a conversation. Without that, treat it like Codex, with a post-spawn capture and the fallback path.
- For tests, make the fake Codex and Antigravity CLIs reject or ignore unknown ids, to exercise criterion 14 (a rejected reopen starts a new session for the unfinished turn only, with a note). Run criterion 16 (an operator-supplied id) against these adapters too.
- Activity watching: for Codex, watch the newest rollout file under `~/.codex/sessions/` (or `CODEX_HOME`, if set). For Copilot, watch `~/.copilot/session-state/<id>/` (or `$COPILOT_HOME/session-state`). Poll file size or mtime, and make the base directory injectable. Tolerate missing, rotated or compressed files. Do not parse the contents.
- Avoid relying on `--last` or `--continue`. They select by working directory or recency and can pick the wrong session when several runs share a directory. Resume by exact id only. Also avoid inferring the session id from the newest directory, because concurrent runs race.

*As of: 2026-11-29. Copilot CLI v1.0.51 (2026-05-20) with latest releases around v1.0.118 (late Nov 2026). Codex CLI rust-v0.170.0 (2026-11-18). Antigravity CLI v1.1.8 (2026-10-02) fix.*

**Sources**
- [Copilot CLI release v1.0.51](https://github.com/github/copilot-cli/releases/tag/v1.0.51) (repo) -- "--session-id=<id> resumes known sessions or tasks, and starts new sessions with a specific UUID"
- [F0rty-Tw0/agentic-mcp PR #29: resume Copilot sessions natively](https://github.com/F0rty-Tw0/agentic-mcp/pull/29) (repo) -- "a Copilot older than 1.0.51 has no `--session-id=`, so its sessions fall back to replay"
- [Using GitHub Copilot CLI session data - GitHub Docs](https://docs.github.com/en/copilot/how-tos/copilot-cli/chronicle) (official-docs) -- "a session-specific subdirectory of ~/.copilot/session-state/ ... ~/.copilot/session-store.db"
- [Mastering Copilot CLI from Scripts: From One-Shot Execution to Session Resumption](https://zenn.dev/seiwan/articles/zenn-copilot-cli-lv1-lv2?locale=en) (article) -- "--continue resumes the most recent session; --resume=<SESSION-ID> resumes a specified session"
- [GitHub Copilot CLI command reference (GitHub Docs)](https://docs.github.com/en/copilot/reference/cli-command-reference) (official-docs) -- "COPILOT_HOME controls the main configuration storage path (the page did not document --session-id)"
- [Codex CLI non-interactive mode (OpenAI docs)](https://learn.chatgpt.com/docs/non-interactive-mode) (official-docs) -- "codex exec resume <SESSION_ID> "your next task"; thread.started (contains thread_id); Sessions are stored in ~/.codex/sessions/; --ephemeral"
- [Codex CLI command reference (OpenAI docs)](https://learn.chatgpt.com/docs/developer-commands?surface=cli) (official-docs) -- "codex exec resume ... specify a session ID, use --last ... --all; Sessions are persisted in ~/.codex/sessions"
- [openai/codex issue #7801: Allows specifying a SessionID for better embedding of automated workflows](https://github.com/openai/codex/issues/7801) (repo) -- "Open; maintainer etraut-openai: 'If I understand your feature request correctly, I think it's already being tracked in #1780.'"
- [openai/codex issue #13242: --session-id flag to set session UUID at launch](https://github.com/openai/codex/issues/13242) (repo) -- "Closed as completed March 25, 2026; marked as a duplicate of #7801"
- [openai/codex issue #15271: Support --session-id flag for codex exec](https://github.com/openai/codex/issues/15271) (repo) -- "closed as a duplicate of #13242 by the author"
- [openai/codex issue #3817: No way to resume in non-interactive mode when session id is not outputted](https://github.com/openai/codex/issues/3817) (repo) -- "use codex exec --experimental-json (outputs thread_id) with codex exec resume <thread_id>; CLI flags are not preserved on resume"
- [openai/codex issue #46672: content-free session attestation channel](https://github.com/openai/codex/issues/46672) (repo) -- "rollout file at ~/.codex/sessions/YYYY/MM/DD/rollout-<local-ts>-<thread-id>.jsonl; codex exec --json emits a thread.started event"
- [Where Six AI Coding CLIs Store Your Session Logs](https://allaboutcoding.ghinda.com/where-ai-coding-clis-store-session-logs/) (article) -- "~/.codex/sessions/YYYY/MM/DD/rollout-<timestamp>-<uuid>.jsonl ... append-only JSONL; undocumented in official config pages"
- [google-antigravity/antigravity-cli issue #7: emit per-conversation ID](https://github.com/google-antigravity/antigravity-cli/issues/7) (repo) -- "Fixed in v1.1.8: --output-format json / stream-json now include conversation_id, which you can pass to --conversation."
- [CLI commands - Antigravity CLI](https://antigravity.google/docs/cli/reference/) (official-docs) -- "--conversation: Resume a previous conversation by specifying its ID; -p/--print headless; --output-format text|json|stream-json; --log-file"


### Detecting live descendant processes without new dependencies
*How can a Node process list and check descendant processes of a spawned child on Windows (including the cmd.exe shim), Linux and macOS without npm dependencies, so a silent long-running command counts as alive?*

No new dependency is needed. Take one snapshot of the whole process table, build a parent-to-children map in memory, and walk it breadth-first from the spawned child's pid. On Linux and macOS, run `ps -A -o pid=,ppid=`. On Windows, run `powershell.exe -NoProfile -Command` with `Get-CimInstance Win32_Process`, selecting ProcessId, ParentProcessId and CreationDate. Do not use `wmic`: Microsoft says it is removed on Windows 11 24H2 and later. The walk starts at the pid Node returns for the spawn. On Windows with a shell shim, that pid belongs to the cmd.exe wrapper, so the wrapper's own children are included. Count a non-empty descendant set as 'alive' for the stall timer. Inject the lister so tests can fake it, and treat an enumeration failure as 'no evidence' rather than a crash.

**Key findings**
- Win32_Process exposes ProcessId, ParentProcessId and CreationDate (Microsoft Learn page dated 2020, updated 2023-11-09, minimum client Windows Vista). The doc warns that ParentProcessId may refer to a terminated process, or to a pid that was reused, and says to compare CreationDate with the parent's to detect reuse. So a Windows descendant keeps its dead parent's pid, and a walk from the root can break at a dead intermediate process.
- WMIC is removed on Windows 11 24H2 and later and is no longer a Feature on Demand. Microsoft's deprecated-features page (updated 2026-11-25) names Windows PowerShell for WMI as the replacement and says WMI itself is unaffected. ps-tree and pidtree/lib/wmic.js still shell out to `wmic PROCESS ... GET ParentProcessId,ProcessId`, so they would fail on current Windows.
- Get-CimInstance is Windows-only. It accepts -ClassName with -Filter, -Query (WQL) and -Property, and it returns a snapshot of CIM instances (PowerShell 7.6 docs, ms.date 2026-01-16). It also ships in Windows PowerShell 5.1 (the page lists 5.1 among supported versions; I did not open the 5.1 page itself).
- taskkill /t 'Ends the specified process and any child processes started by it.' Microsoft's taskkill page (updated 2026-02-16) documents this for killing a tree. It does not provide a way to list the tree.
- Linux /proc/<pid>/task/<tid>/children lists only first-level children. The kernel docs say it 'doesn't guarantee to provide precise results and some children might be skipped'. Using it needs recursion and CONFIG_PROC_CHILDREN. The portable `ps` snapshot is simpler and more uniform.
- procps `ps` supports `-A`/`-e` (all processes), `-o` with a comma-separated column list, and header suppression when every column is written with `=` (e.g. `-o pid= -o ppid=`). It also has `--ppid`, but that option is procps-specific, so avoid it on macOS. pidtree's lib/ps.js runs `ps -A -o ppid,pid` with no platform branching. Its README compatibility matrix lists Linux, macOS and Windows as working.
- Node child_process docs: with `detached: true` on non-Windows the child becomes leader of a new process group and session. On Windows, `detached` instead gives the child its own console. `.bat` and `.cmd` files need `shell` or `cmd.exe /c`; `spawn()` with `shell` set is flagged 'not recommended, see DEP0190'. `windowsHide` defaults to false, so set it on every helper spawn (ps and powershell) to avoid console flashes.
- On Windows, Node's subprocess.kill() only terminates the one process forcefully, and docs describe no tree semantics. A tree kill therefore needs `taskkill /PID <pid> /T /F`, or your own walk of the same descendant snapshot.

**Recommendations**
- Add one injectable function, e.g. `listDescendantPids(rootPid): Promise<{pid, ppid, startedAt?}[]>`, next to src/util/exec.ts. Run the snapshot command through the existing exec helper with a short timeout and `windowsHide: true`. Build a Map<ppid, pid[]> and BFS from rootPid, guarding against cycles with a visited set. The stall detector then only asks 'is the descendant set non-empty (or has it changed)?', and tests pass a fake lister.
- POSIX: `ps -A -o pid=,ppid=` is what to use on both Linux and macOS, per the pidtree evidence above. Parse whitespace-separated integer pairs. Avoid `--ppid`, `pgrep -P` and `ps -o ...` flags that exist only in procps. Do not make /proc the primary path, because it does not exist on macOS and its children file is documented as imprecise.
- Windows: run `powershell.exe -NoProfile -NonInteractive -Command` with a script that emits `ProcessId,ParentProcessId` as CSV or plain lines (for example `Get-CimInstance -ClassName Win32_Process -Property ProcessId,ParentProcessId | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }`). Do not interpolate untrusted values into the script. Use `-Property` to keep the payload small. Do not depend on wmic. At most try it as a last-resort fallback on older Windows, and treat ENOENT as 'unavailable'.
- Start the walk from the pid returned by spawn(). When the provider is launched through the cmd.exe shim, that pid is the cmd.exe wrapper, so the walk covers cmd.exe, the provider process and everything beneath it. Do not look the provider up by name.
- Guard against Windows pid reuse: also capture CreationDate (or its epoch form) and skip any process whose creation time is earlier than the spawn time of its recorded parent, per the Microsoft doc's own advice. Also drop the snapshot process itself (the powershell.exe or ps you just launched) from the descendant set, since it is a child of the orchestrator and not of the provider.
- Poll at a coarse interval (several seconds in production, a few ms in tests via injection), not every tick. Each Windows poll spawns powershell.exe, which is slow. Cache the last result for the stall check and only refresh when the file, stdout and git signals show nothing new.
- If enumeration fails (timeout, ENOENT, non-zero exit, unparseable output), count it as 'no evidence of life' and record the error in the diagnostic. Do not throw, and do not count it as alive. The hard ceiling still bounds the turn, and a false 'alive' would hide a real stall.
- Reuse the same snapshot-and-walk for kill: on Windows use `taskkill /PID <pid> /T /F`, and on POSIX signal the process group (spawn with `detached: true` and kill `-pid`). Add a test with a fake provider that spawns a long-lived grandchild, and assert no process remains after the stop. This also covers acceptance criterion 21.
- Tests: use a fake provider written as a Node script that spawns a silent sleeping child for longer than the injected stall window, then exits. Assert the turn completes and is not reported as stalled. Make a second case where the child outlives the window and nothing else is active, and assert it is stalled once the child is gone. Keep every window in the tens of milliseconds.
- Know the limitation: a persistent helper child (for example an MCP server or language server) would make a hung provider look alive until the hard ceiling. If that matters, count a descendant only when it is newly created in the window. Alternatively, count it only when its CPU time grows (Win32_Process UserModeTime/KernelModeTime on Windows, `ps -o time=` on POSIX). Keep this as an option, not the default.

*As of: 2026-11-29 (Windows deprecated-features page updated 2026-11-25; Get-CimInstance docs dated 2026-01-16; taskkill docs updated 2026-02-16; Win32_Process page originally 2020, updated 2023-11-09; Node docs fetched as 'latest'; pidtree/ps-tree read as current GitHub master, no version pinned)*

**Sources**
- [Win32_Process class - Win32 apps (Microsoft Learn)](https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-process) (official-docs) -- "Process identifier numbers are reused, so they only identify a process for the lifetime of that process. It is possible that the process identified by ParentProcessId is terminated... You can use the CreationDate property to determine whether the specified parent was created after the process..."
- [Deprecated features in the Windows client (Microsoft Learn)](https://learn.microsoft.com/en-us/windows/whats-new/deprecated-features) (official-docs) -- "WMIC is removed and is no longer available as a Feature on Demand (FoD) on Windows 11, version 24H2 and above. ... superseded by Windows PowerShell for WMI."
- [Get-CimInstance (CimCmdlets) - PowerShell 7.6 (Microsoft Learn)](https://learn.microsoft.com/en-us/powershell/module/cimcmdlets/get-ciminstance) (official-docs) -- "This cmdlet is only available on the Windows platform. ... returns one or more CIM instance objects representing a snapshot of the CIM instances present on the CIM server."
- [taskkill (Microsoft Learn)](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill) (official-docs) -- "/t | Ends the specified process and any child processes started by it."
- [The /proc filesystem (Linux kernel documentation)](https://www.kernel.org/doc/html/latest/filesystems/proc.html) (official-docs) -- "Since this interface is intended to be fast and cheap it doesn't guarantee to provide precise results and some children might be skipped..."
- [ps(1) - Linux manual page (man7.org)](https://man7.org/linux/man-pages/man1/ps.1.html) (official-docs) -- "If all column headers are empty (ps -o pid= -o comm=) then the header line will not be output. / -A Select all processes. Identical to -e."
- [Node.js child_process documentation](https://nodejs.org/api/child_process.html) (official-docs) -- "On non-Windows platforms, if options.detached is set to true, the child process will be made the leader of a new process group and session. / windowsHide: Hide the subprocess console window that would normally be created on Windows systems."
- [pidtree lib/wmic.js (simonepri/pidtree)](https://github.com/simonepri/pidtree/blob/master/lib/wmic.js) (repo) -- "['PROCESS', 'get', 'ParentProcessId,ProcessId'] with {windowsHide: true, windowsVerbatimArguments: true}"
- [pidtree lib/ps.js (simonepri/pidtree)](https://github.com/simonepri/pidtree/blob/master/lib/ps.js) (repo) -- "ps -A -o ppid,pid"
- [ps-tree (indexzero/ps-tree)](https://github.com/indexzero/ps-tree) (repo) -- "ps -A -o comm,ppid,pid,stat on Unix; wmic PROCESS WHERE ParentProcessId=4604 GET Name,ParentProcessId,ProcessId,Status on Windows"


### Cheap cross-platform detection of repository file changes and new commits
*What is the most reliable dependency-free way to detect repository file changes and new commits periodically (fs.watch recursive support per platform vs polling mtimes or git status/HEAD), and what are the Windows pitfalls?*

The most reliable dependency-free approach is to poll rather than rely on fs.watch. On each tick (every few seconds, well below the stall window), run `git --no-optional-locks rev-parse HEAD` and `git --no-optional-locks status --porcelain=v2 --branch -z -uall`, then stat the listed paths and any known session-log files. This works the same on Windows, Linux and macOS. fs.watch recursive is native only on macOS and Windows. On Linux it is emulated with one inotify watch per directory, which is costly and can hit watch limits on repos with node_modules. On Windows its buffer-based delivery can drop events. Git status output alone is not enough, because it does not change when an already-modified file is edited again. So the activity fingerprint must also include each changed path's mtime and size. Stack Overflow could not be fetched in this session, so no forum sources are cited.

**Key findings**
- git status refreshes the index and writes it back by default. The docs say: 'When status is run in the background, the lock held during the write may conflict with other simultaneous processes, causing them to fail. Scripts running status in the background should consider using git --no-optional-locks status'. The global option is equivalent to GIT_OPTIONAL_LOCKS=0. The agent CLI's own git commands are the processes that would otherwise collide with a polling status.
- git status --porcelain=v2 --branch prints a '# branch.oid <commit> | (initial)' header, so one status call returns both HEAD and the dirty set. `git rev-parse --verify HEAD` prints the current commit id and errors if HEAD is invalid. Using the status header or rev-parse for HEAD is more robust than reading .git/HEAD and refs by hand, which breaks with packed-refs, worktrees and detached HEAD.
- Pitfall (derived from how porcelain output works, not from a cited source): porcelain output shows file state (M, ??, and so on) but not content. A second edit to an already-modified tracked file leaves the output unchanged. With default untracked handling, a new file inside an already-untracked directory is collapsed under the directory entry. Both cases are covered by `-uall` (or `--untracked-files=all`) plus a stat of every listed path, folding mtimeMs and size into the fingerprint. [uncertain] That `-uall` is the right default for repos with large untracked trees is unverified. I did not open the --untracked-files documentation.
- git update-index docs: the untracked cache 'works by recording the mtime of the working tree directories and then omitting reading directories and stat calls against files in those directories whose mtime hasn't changed', and requires the OS and filesystem to update directory mtime on add, modify and delete. core.fsmonitor / the builtin fsmonitor--daemon can further avoid scanning the whole tree. These are repo-config changes, so OSA should not enable them silently.
- Native recursive fs.watch: the Node v19.1.0 release notes list 'fs.watch supports recursive watch using the recursive: true option' (PR #45098), and secondary sources say this added Linux support. Linux support is implemented in Node by walking the tree and creating one inotify watch per directory, because inotify is not recursive. This can fail with ENOSPC/EMFILE on large trees. A DEV Community article (Oct 2024) says Linux inotify max_user_watches was 8192 until kernel 5.11 and is now sized from memory, clamped between 8192 and 1,048,576, and that node_modules across several worktrees exhausts it. The exact Node versions where Linux recursive became stable are [uncertain]. One search snippet said v20.12.0+ and v18.20.0+, and a May 2026 fixdevs article claims Linux recursive raises ENOSYS, which conflicts with the release notes.
- Node's own docs (as returned by my fetches; the verbatim caveat text was truncated) list fs.watch caveats for Availability, Inodes and Filename argument. They state that fs.watch is not 100% consistent across platforms and that watching can be unreliable on network filesystems and virtualized mounts (Docker, Vagrant). A search result for the Node docs says that on Windows no events are emitted if the watched directory is moved or renamed, and that EPERM is reported when it is deleted. fs.watchFile uses stat polling and fs.watch is the documented preference, but polling is fully deterministic.
- Windows ReadDirectoryChangesW: secondary sources (search summary of an article, and fixdevs) say events are written into a fixed-size buffer that can overflow and silently lose events, that paths are relative to the watched root, and that antivirus can add latency. I did not open the primary Microsoft ReadDirectoryChangesW page.
- Microsoft 'File Times' (page updated 2025-04-15): 'The only guarantee about a file time stamp is that the file time is correctly reflected when the handle that makes the change is closed', and 'When writing to a file, the last write time is not fully updated until all handles that are used for writing are closed.' So a session log held open by the provider may show a stale mtime on Windows while it grows. Detect growth by comparing size as well as mtime. NTFS stores 100 ns UTC times. FAT write time has a 2 second resolution and NTFS delays last-access updates by up to 1 hour, so atime is useless.
- In-progress git operation detection (for resume refusal in criterion 18), from git's contrib/completion/git-prompt.sh (master): directory $GIT_DIR/rebase-merge; directory $GIT_DIR/rebase-apply (with files 'rebasing' or 'applying'); file MERGE_HEAD; files CHERRY_PICK_HEAD and REVERT_HEAD, plus sequencer/todo; file BISECT_LOG. Resolve $GIT_DIR with `git rev-parse --absolute-git-dir` or `--git-path <name>`, because .git can be a file in worktrees. The git-rev-parse docs say --git-path accounts for relocation variables.
- chokidar (README, current major v6, Oct 2026, requires Node 22+) uses native fs.watch by default, with 'native recursive watching on macOS and Windows and native per-directory watching elsewhere', and stat-based polling for network and unusual filesystems. The README shows that even the main library falls back to stat polling where native events are unreliable. It would be a new runtime dependency, which the build forbids.

**Recommendations**
- Do not use fs.watch for the stall detector. Use a single injected-interval poller (for example min(stallWindow/4, 5 s)) whose tick returns a small fingerprint: HEAD oid, the sorted porcelain entries, mtimeMs and size for each listed path, and size and mtimeMs for registered session-log or event-stream paths. Any change versus the last fingerprint counts as a sign of life, and OSA records what changed and when for the 'last sign of life' failure message. This is portable, deterministic with short injected intervals in tests, and does not depend on inotify limits or ReadDirectoryChangesW buffers.
- Run all git probes through src/util/exec.ts with argv arrays and no shell, as `git --no-optional-locks status --porcelain=v2 --branch -z -uall` (or set GIT_OPTIONAL_LOCKS=0 in env). Use `-z` so paths with spaces or Windows separators parse cleanly. Never run anything that writes the index, and no reset, clean or checkout. Give each probe its own short timeout, and skip a tick instead of overlapping if the previous probe is still running.
- Detect new commits by HEAD oid change, which the status --branch header already provides. For a commit-only provider (criterion 4), the HEAD change alone is enough to count as activity. Also sample `git rev-parse --verify HEAD` separately if the status call fails or times out, so a slow status does not hide a commit.
- Handle the Windows time-stamp pitfall by treating size or mtime change on registered log files as activity, and by never relying on atime. For tracked and untracked file edits, use size and mtime together. Do not assume sub-2-second resolution on FAT or exFAT volumes.
- Handle large repos by excluding nothing manually, because git status already honors .gitignore (so node_modules is skipped if ignored). If a status probe exceeds a time budget, fall back to cheaper signals (HEAD oid plus stat of the previously seen dirty paths) instead of counting the slow probe as inactivity. Do not enable core.fsmonitor or core.untrackedCache on the user's repo.
- For resume safety checks (criterion 18), test for the in-progress markers listed above (rebase-merge, rebase-apply, MERGE_HEAD, CHERRY_PICK_HEAD, REVERT_HEAD, sequencer/todo, BISECT_LOG), and for index.lock, using paths from `git rev-parse --git-path`. Use `git merge-base --is-ancestor <recorded> HEAD` for the descendant check [uncertain: I did not open the merge-base docs this session]. Refuse without modifying anything.
- Avoid: adding chokidar or any watcher dependency; recursive fs.watch on Linux for a repo that includes node_modules; trusting porcelain text alone as the change signal; running plain `git status` (which takes index.lock and can fail the provider's own git commands); polling `git diff` with content hashing of whole files.

*As of: 2026-11-29. Git docs are current git-scm.com pages. The Microsoft File Times page was updated 2025-04-15. The Node release note is v19.1.0 (2022). The chokidar README is v6 (Oct 2026). The inotify article is dated Oct 2024, the fixdevs article May 2026, and git-prompt.sh is from master.*

**Sources**
- [git-status documentation](https://git-scm.com/docs/git-status) (official-docs) -- "Scripts running status in the background should consider using git --no-optional-locks status"
- [git documentation (global options)](https://git-scm.com/docs/git) (official-docs) -- "Do not perform optional operations that require locks. This is equivalent to setting the GIT_OPTIONAL_LOCKS to 0."
- [git-update-index (untracked cache and fsmonitor)](https://git-scm.com/docs/git-update-index) (official-docs) -- "This feature works by recording the mtime of the working tree directories and then omitting reading directories and stat calls against files in those directories whose mtime hasn't changed."
- [git-rev-parse documentation](https://git-scm.com/docs/git-rev-parse) (official-docs) -- "--absolute-git-dir: Like --git-dir, but always outputs the canonicalized absolute path."
- [Microsoft Learn: File Times](https://learn.microsoft.com/en-us/windows/win32/sysinfo/file-times) (official-docs) -- "When writing to a file, the last write time is not fully updated until all handles that are used for writing are closed."
- [Node.js v19.1.0 release notes](https://nodejs.org/en/blog/release/v19.1.0) (official-docs) -- "fs.watch supports recursive watch using the recursive: true option."
- [Node.js File system API documentation (fs.watch caveats; verbatim section text truncated in fetch)](https://nodejs.org/docs/latest/api/fs.html) (official-docs) -- "Caveats: Availability, Inodes, Filename argument (full text not retrievable in my fetch) [uncertain]"
- [git contrib/completion/git-prompt.sh (in-progress operation detection)](https://raw.githubusercontent.com/git/git/master/contrib/completion/git-prompt.sh) (repo) -- "elif [ -f "$g/MERGE_HEAD" ]; then r="|MERGING" ... elif [ -f "$g/BISECT_LOG" ]; then r="|BISECTING""
- [chokidar README](https://github.com/paulmillr/chokidar) (repo) -- "uses native recursive watching on macOS and Windows and native per-directory watching elsewhere"
- [Five Worktrees, Five node_modules: How Parallel Agents Exhaust Linux's inotify Limit (DEV Community, Oct 2024)](https://dev.to/gabrielanhaia/five-worktrees-five-nodemodules-how-parallel-agents-exhaust-linuxs-inotify-limit-35h9) (article) -- "inotify monitoring of directories is not recursive ... a watch on every directory"
- [Fix: Node.js fs.watch Not Working (FixDevs, May 2026)](https://fixdevs.com/blog/nodejs-fs-watch-not-working/) (article) -- "Native watching fails on NFS, SMB, and Docker bind mounts; these require polling fallback [secondary; its Linux-recursive ENOSYS claim conflicts with Node release notes]"


### Killing whole process trees on Windows via cmd.exe shims
*What are the correct taskkill /T /F semantics and race conditions when killing a provider launched through a .cmd shim, and how does the existing exec.ts already handle this?*

Node's `child.kill()` on Windows only terminates the PID Node holds. For a `.cmd` shim, that PID is the `cmd.exe /d /s /c ...` wrapper, not the provider, and Windows does not kill descendants when a parent dies. The reliable fix is `taskkill /PID <pid> /T /F`. `/T` ends the process and the child processes it started, and `/F` forces it. `taskkill` has race conditions: it can exit 128 or 255 when the root or some children exit mid-kill, and the PID can be reused. So the kill must treat a tree that is gone as success and check that the tree is gone, rather than trust the exit code alone. I could not read the repository, so what `src/util/exec.ts` already does is unverified. The build should confirm it against the points below.

**Key findings**
- Microsoft docs: `/t` 'Ends the specified process and any child processes started by it'. `/f` forcefully ends processes. `/pid` takes a process ID. The page is the taskkill reference, with its metadata showing updated_at 2026-02-16.
- Node docs: on Windows, SIGTERM, SIGKILL, SIGINT, SIGQUIT and SIGHUP all terminate the process forcefully and abruptly. Node has no graceful signal on Windows, and `kill()` does not walk the tree.
- Node docs: 'exit' fires when the process ends while stdio may still be open. 'close' fires after the process ends and all stdio streams are closed. A tree kill should wait on 'close' or 'exit' plus a bounded drain, because orphaned grandchildren can hold the pipes open.
- Node docs: `.bat` and `.cmd` files cannot be executed directly on Windows. You must spawn `cmd.exe /c` or use a shell. The PID Node holds is therefore the cmd.exe wrapper, so `child.kill()` kills only that wrapper.
- Real-world confirmation (devframe issue #402, closed via PR #407): with a `.cmd` shim, only cmd.exe died and the real process stayed alive holding ports. Windows does not kill children when the parent dies. The fix was `taskkill /pid <pid> /T /F`.
- Race 1 (Archon issue #4064): if the root exits during `taskkill`, children are killed but `taskkill` can exit 255 with 'There is no running instance of the task'. Code that treats only exit 128 as success then throws although the tree is gone. The chosen fix checks liveness after `taskkill` and succeeds if the tree is gone, whatever the exit code.
- Race 2: if the direct child has already exited, `/T` cannot walk the tree from a dead parent, and descendants can be orphaned. Exit 128 means 'process not found'. Search results from other projects' PRs also report exit 128 or 'operation not supported' when part of the tree is exiting. These are secondary sources.
- Race 3: a PID that has been freed can be reused by Windows, so a late `taskkill /PID` may hit an unrelated process. Kill promptly after spawn or stall detection, and never kill by image name (`/IM`). This claim comes from search-result summaries only.
- Windows has no process-group kill. Orphans cannot be found from the dead root afterwards, so the tree should be killed while the root cmd.exe is still alive. A `taskkill` that is not awaited can also race with the code that reports the turn as stopped.

**Recommendations**
- On `win32`, kill with `spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })`. Pass arguments as an array and never build a shell string. Await its exit with its own short timeout, then fall back to `child.kill('SIGKILL')` if `taskkill` itself cannot be spawned or hangs.
- Treat the kill as successful when the tree is gone. After `taskkill` returns, accept exit codes 0, 128 and 255 only if the root PID is no longer alive, which you can check with `process.kill(pid, 0)` throwing ESRCH. Throw only if the process is still alive. This follows the Archon fix.
- On POSIX, spawn with `detached: true` and kill the group with `process.kill(-pid, 'SIGTERM')` and then `SIGKILL` after a grace period. Keep this separate from the Windows path.
- Wait for the child's 'close' event, or for 'exit' plus a bounded drain, before reporting the turn as stalled or hit the ceiling. Do not start a resume or any git step until the kill has completed, so the next turn cannot touch files that a half-dead tree is still writing.
- Test criterion 21 with a fake provider launched through a real `.cmd` shim that spawns a long-running grandchild. After the kill, assert that the grandchild PID is dead, for example with `process.kill(pid, 0)` throwing. Add a case where the root exits just before `taskkill` runs, which exercises the 128 and 255 paths. Skip or guard the Windows-only test on other platforms.
- Avoid `/IM` (image-name) kills, which could hit other node.exe processes. Avoid relying on `child.kill()` alone on Windows.
- Before changing `src/util/exec.ts`, read it to confirm whether it already uses `taskkill /T /F`, whether it handles exit codes 128 and 255, and whether it verifies liveness. Reuse that path rather than adding a second one. I could not verify this from the web, so confirm it in the repository [uncertain].

*As of: 2026-11-29 (Microsoft taskkill page updated 2026-02-16; Node.js current docs)*

**Sources**
- [taskkill | Microsoft Learn](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill) (official-docs) -- "/t | Ends the specified process and any child processes started by it."
- [Node.js Child process documentation](https://nodejs.org/api/child_process.html) (official-docs) -- "The 'close' event is emitted after a process has ended and the stdio streams of a child process have been closed."
- [devframe issue #402: terminate()/restart() of a startChildProcess session orphans the real process on Windows](https://github.com/devframes/devframe/issues/402) (repo) -- "cmd.exe /d /s /c "<shim> ..." ... cp.kill() terminates only cmd.exe"
- [Archon issue #4064: Windows: ending a process tree fails when the root exits during taskkill](https://github.com/coleam00/Archon/issues/4064) (repo) -- "There is no running instance of the task."
- [Windows: cancelling a background job tree-kills the shared OpenCode server, and fails when its tree is already exiting (Issue #77)](https://github.com/TheRealDinghyDog/opencode-plugin-cc/issues/77) (repo) -- "fails when its tree is already exiting"


### Prior art for inactivity watchdogs and resume in agent orchestrators
*How do existing coding-agent orchestrators detect stalls versus long-running work and resume interrupted agent sessions?*

Existing orchestrators and CLIs split into two camps. Orchestrators such as OpenAI Symphony and claude-dev-loop use an inactivity timeout that resets on any event or log growth, and they keep the workspace when they kill a worker. Failures in the wild are mostly false stalls and false loop kills during long tool calls, plus stale session ids on resume. For this build, the main findings are: Claude Code allows a caller-chosen `--session-id` for the first run and needs `--resume <id>` afterward. OpenCode, Codex and Antigravity appear to assign their own session ids, which conflicts with acceptance criterion 10 as written. Copilot's resume-by-id syntax could not be confirmed from the docs I opened. Several providers also hang silently on stdin or on API errors, which a stall watchdog must treat as a stall.

**Key findings**
- Symphony (OpenAI) stall rule, SPEC.md on main (fetched Nov 2026): a reconcile tick computes elapsed_ms since last_codex_timestamp (or started_at if no event yet). If elapsed_ms > codex.stall_timeout_ms (default 300000), the worker is terminated and a retry is queued. A value <= 0 disables detection. Separate turn_timeout_ms (default 3600000) is described as the maximum silence interval while a turn stream is active, reset by each output. Workspaces are reused across runs and are not cleaned on a non-terminal stop. Retry backoff is min(10000*2^(attempt-1), max_retry_backoff_ms), with a fixed 1000 ms delay for continuation retries after a clean exit. This is the closest prior art for 'stall window plus keep files plus retry'.
- claude-dev-loop issue #56 (stall watchdog design): the signal is whether a running check's log has grown. Default stall is 30 min per check. On stall it stops the process group and marks the stage failed with 'no output for N minutes'. It 'never kills a check whose log is growing'. This matches criterion 3 (growing session log counts as activity) and criterion 1 (message names the quiet period).
- OpenHands stuck detection is pattern-based, not time-based: same action and observation x4, same error x4, A/B alternation x6, monologue x3. Issues #5355 and SDK #7082 show it falsely killed agents polling a long-running command. The fix was a `timeout` attribute and an `is_in_progress` flag on observations, so successful in-progress polls skip repetition detection. Lesson for criterion 5: a long silent child process must count as progress, not as repetition or silence.
- Claude Code docs (fetched Nov 2026): transcripts are JSONL at ~/.claude/projects/<project>/<session-id>.jsonl. <project> is the working directory with non-alphanumerics replaced by '-', truncated to 200 chars plus a hash. Location is movable via CLAUDE_CONFIG_DIR and CLAUDE_CODE_PROJECT_DIR_NAME (v2.1.234+). The entry format is internal and changes between versions. This is a usable growing-file activity signal (criterion 3) if you only watch size or mtime and never parse it.
- Claude Code `--session-id` vs `--resume`: a maintainer clarification in issue #5524 (closed not planned, Feb 2026, CLI 2.1.7) says `--session-id` is only for creating a NEW session with a chosen UUID, and `--resume <uuid>` reopens an existing one. Reusing `--session-id` on an existing id gives 'Session ID <uuid> is already in use'. Issue #24934 (closed Feb 2026, CLI 2.1.39) shows `--resume --session-id X` fails with 'Error: --session-id can only be used with --continue or --resume if --fork-session is also specified'. Pass the id as the positional argument to `--resume` instead. This agrees with criteria 9 and 13.
- Downstream orchestrators hit the same trap: a killed runner or restart leaves a transcript behind, and a retry that passes `--session-id` again fails with 'Session ID ... is already in use'. Stigmer #2613 fixed it by clearing stale per-invocation state. Rome PR #1048 fixed it with an 'id is unused' flag that is true only for the first open of a freshly created row, so every later open resumes or mints a new UUID. Implication for criterion 14: the decision between `--session-id` and `--resume` must be based on recorded state ('turn was spawned before') and not on whether the file exists at that moment.
- Claude Code non-interactive behaviour (docs, fetched Nov 2026): SIGTERM exits with code 143, leaves the in-progress turn unfinished with no result recorded, and kills the process tree of running Bash commands. On resume the interrupted turn is left as is, and the next prompt drives the conversation. Setting CLAUDE_CODE_RESUME_INTERRUPTED_TURN=1 makes it continue the interrupted turn. Tools still running at the time of the crash are not rerun on resume. Sessions from `claude -p` are hidden from the picker and `--continue`, but `--resume <session-id>` still works. Resuming the same session in two concurrent runs corrupts the transcript unless `--fork-session` is used.
- Claude Code `-p` can wait for background work: it stops idle waiting after 10 minutes by default (CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS, 0 disables the cap). A command started by the main conversation is waited on until it exits or reaches its own limit. The default idle cap is the same length as OSA's planned 10-minute stall window, so the two timers can interact.
- Claude Code `-p` silent-freeze reports (issue #56268, CLI 2.1.126, closed not planned Jun 2026): Node-spawned `claude -p` emitted zero stdout. Suspected causes include stdout/stderr not drained, inherited fds and process-group handling, and MCP children surviving a SIGKILL of the parent. Workarounds were draining both pipes, process-group isolation with killpg, and treating a freeze as a normal cycle outcome. The suspected causes are unconfirmed.
- OpenCode `opencode run`: `--session/-s` and `--continue/-c` exist, and `--format json` exists, per community docs (opencodeguide.com), which I could not match to the official docs. Session ids are OpenCode-assigned (`ses_...`) and stored in SQLite at ~/.local/share/opencode/opencode.db, per the yicheng47/runner issue #592. That issue says resume needs a post-spawn id capture, unlike Claude Code and Codex. Paperclip #15944 shows `--session <id>` returns 'Error: Session not found' when the database is gone. The official server docs I opened show POST /session taking only parentID and title, with no caller-chosen id documented. So pre-spawn `--session <new id>` for a first OpenCode run is probably not supported [uncertain], which puts criterion 10 at risk.
- OpenCode hang modes relevant to the watchdog: `opencode run` hangs with no output when stdin is not at EOF (issue #52938, unresolved as of OpenCode 2.0.24, workaround `< /dev/null`). It also hangs on a connection-refused provider (#40330) and on an exhausted quota (#40747). I did not open the other hang issues. The first fix is to spawn with stdin closed or ignored. The other two make silent hangs a real stall case that the stall window must catch.
- Codex: `codex exec resume [SESSION_ID] [prompt]` takes a UUID or session name, plus `--last`, `--all`, and `--json` (learn.chatgpt.com developer commands, fetched Nov 2026). With `--json`, the first event is `{"type":"thread.started","thread_id":"<uuid>"}` (takopi cheatsheet). The id appears to be Codex-assigned and captured from that event; no flag to choose it up front was found [uncertain].
- Antigravity CLI (`agy`): `-c/--continue` continues the most recent conversation, and `--conversation <id>` resumes a conversation by id. `-p/--print` runs headless. `--output-format` accepts text, json or stream-json. `--print-timeout` has a default of 0 meaning no limit. Stream-json events are init, step_update, result and control_request/control_response. Conversations are scoped to the working directory. A flag for choosing the id on a new conversation was not documented in what I opened [uncertain].
- GitHub Copilot CLI: `-p/--prompt` is the non-interactive flag, and `--resume` and `--continue` exist, described via a session picker. Session state is stored at ~/.copilot/session-state/{session-id}/ with events.jsonl, workspace.yaml, plan.md, checkpoints/ and files/. The pages I opened do not document `--resume=<id>` syntax, and one reference page says prompt and session-mode options cannot be combined with a particular command. Whether reopen by id works non-interactively is unverified, and the build must check `copilot --help` as criterion 11 requires. The events.jsonl file is a candidate growing-file signal [uncertain].

**Recommendations**
- Model the stall rule on Symphony and claude-dev-loop: track one 'last sign of life' (timestamp plus kind) updated by stdout/stderr bytes, repo file changes (mtime or git status), new commits, growth of known session or event files, and live descendant processes. Kill only when none has moved for the stall window. Put the last sign of life and its time in the failure message (criterion 1), and keep a separate ceiling message (criterion 6).
- Treat a running child process as activity, per the OpenHands is_in_progress lesson. For criterion 5, use a process-tree liveness check; on Windows that means taskkill /T or a process enumeration, since descendants started through the cmd.exe shim can hide behind it. Do not rely on stdout silence alone.
- Follow Symphony and claude-dev-loop on cleanup: when a turn is stopped, kill the tree but never run git reset, git clean or checkout, and keep the workspace. Retry or resume only after the safe-state checks in criterion 18. Spawn every provider with stdin closed or ignored, since OpenCode hangs on an open stdin, and drain stdout and stderr continuously.
- For Claude Code, record the UUID before spawn and use `--session-id <uuid>` only for the first run of a turn. Every later start of that turn uses `--resume <uuid>` as a positional argument, never `--session-id` combined with `--resume`. Persist a 'spawned' marker with the id so a crash mid-turn or after a SIGKILL cannot cause a `--session-id` reuse ('already in use'). On a resume failure, mint a fresh UUID for the fallback run, as Rome PR #1048 does.
- On Claude resume, add the cut-off note to the prompt, and consider setting CLAUDE_CODE_RESUME_INTERRUPTED_TURN=1 in the spawned environment only after testing it. Never run two resumes of the same session at once. Rely only on `--resume <id>` working across directories if the working directory is unchanged.
- For OpenCode, resolve the conflict with criterion 10 before coding: check `opencode run --help` and whether `--session` accepts an id that does not exist yet. If it does not, either capture the `ses_...` id after spawn from the `--format json` output or the SQLite session table and persist it as soon as it appears, or amend the criterion for OpenCode. A `Session not found` result must take the fallback path of criterion 14.
- For Codex, Antigravity and Copilot, base the supported/unsupported statement (criterion 11) on the installed CLI's help output, not on web docs. Treat Codex `thread.started.thread_id` and Antigravity `--conversation` as post-spawn captures unless help shows a way to set the id. Providers without a verified reopen go through the fallback path with the 'old session could not be reopened' note.
- Treat a transcript-file watcher as a size-or-mtime check only. Never parse Claude's JSONL, since its format is internal and changes by release. Allow for retention and path differences (CLAUDE_CONFIG_DIR, the 200-char project-name truncation).
- Avoid conflating the ceiling with the stall window. Symphony's turn_timeout_ms is a silence interval and is a different concept from OSA's 2-hour absolute ceiling. Name them distinctly in config and docs, and describe that providers.turnTimeoutMs now sets one of them (criterion 8). Also avoid pattern-based loop detection like OpenHands', which gave false kills. Do not default the stall window shorter than a provider's own idle wait (Claude -p caps idle background waiting at 10 min by default).

*As of: 2026-11-29 (docs and issues fetched that day; Claude Code docs reference CLI versions up to about v2.1.327; OpenCode issues reference v1.15.5 to 2.0.24)*

**Sources**
- [OpenAI Symphony SPEC.md](https://github.com/openai/symphony/blob/main/SPEC.md) (repo) -- "If `elapsed_ms > codex.stall_timeout_ms`, terminate the worker and queue a retry."
- [claude-dev-loop issue #56: Stall watchdog](https://github.com/wentbackward/claude-dev-loop/issues/56) (repo) -- "never kills a check whose log is growing"
- [OpenHands issue #5355: Loop detection kills agents waiting on long-running processes](https://github.com/OpenHands/OpenHands/issues/5355) (repo) -- "I think this is fixed by the addition of `timeout` attribute."
- [OpenHands software-agent-sdk issue #7082: avoid false stuck detection on running tool polls](https://github.com/OpenHands/software-agent-sdk/issues/7082) (repo) -- "Mark native terminal wait results from the actual running state"
- [Claude Code: Run Claude Code programmatically (headless)](https://code.claude.com/docs/en/headless) (official-docs) -- "If you stop a `claude -p` run with SIGTERM ... Claude Code exits with code 143. Claude Code leaves the turn that was in progress unfinished and records no result for it."
- [Claude Code: Manage sessions](https://code.claude.com/docs/en/sessions.md) (official-docs) -- "By default, Claude Code stores transcripts as JSONL at `~/.claude/projects/<project>/<session-id>.jsonl`"
- [Claude Code issue #5524: Session-ID launch is not working](https://github.com/anthropics/claude-code/issues/5524) (repo) -- "Error: Session ID 736bd807-d4ce-482f-b62f-06fa6a560b2d is already in use."
- [Claude Code issue #24934: Can't resume a session created via --print](https://github.com/anthropics/claude-code/issues/24934) (repo) -- "--session-id can only be used with --continue or --resume if --fork-session is also specified."
- [Claude Code issue #56268: claude -p silent-freeze when spawned from a long-running orchestrator](https://github.com/anthropics/claude-code/issues/56268) (repo) -- "MCP child processes may survive SIGKILL to the direct claude parent, holding sockets open and preventing clean exit."
- [Stigmer issue #2613: a Claude turn picked up after its runner was killed fails 'Session ID is already in use'](https://github.com/stigmer/stigmer/issues/2613) (repo) -- "Clear the invocation home before the engine starts"
- [Rome PR #1048: never reuse a session id that may already own a Claude transcript](https://github.com/rome-os/rome/pull/1048) (repo) -- "only the first open of a row this process just created tells the provider the id is unused. Every later open passes `false`."
- [Antigravity CLI: CLI reference](https://antigravity.google/docs/cli/reference/) (official-docs) -- "`--conversation`: "Resume a previous conversation by ID""
- [Antigravity CLI: headless mode](https://antigravity.google/docs/cli/headless) (official-docs) -- "A run that fails to produce a response exits non-zero and writes the reason to `stderr`."
- [Codex CLI developer commands (codex exec resume)](https://learn.chatgpt.com/docs/developer-commands?surface=cli) (official-docs) -- "Resume the specified session. Omit and use `--last` to continue the most recent session."
- [takopi: Codex exec --json event cheatsheet](https://takopi.dev/reference/runners/codex/exec-json-cheatsheet/) (article) -- "{"type":"thread.started","thread_id":"0199a213-81c0-7800-8aa1-bbab2a035a53"}"
- [OpenCode CLI commands (community reference)](https://opencodeguide.com/en/cli-commands/) (article) -- "`--session, -s` — Specify a session identifier"
- [OpenCode Server docs (POST /session)](https://opencode.ai/docs/server/) (official-docs) -- "A parentID creates a linked child session at its parent's location."
- [runner issue #592: OpenCode runtime](https://github.com/yicheng47/runner/issues/592) (repo) -- "Keys are OpenCode-assigned (`ses_…`), so resume needs a post-spawn capture like Codex."
- [Paperclip issue #15944: opencode_local deletes session DB but later resumes persisted session ID](https://github.com/paperclipai/paperclip/issues/15944) (repo) -- "Error: Session not found"
- [OpenCode issue #52938: opencode run hangs indefinitely with no output when stdin is not at EOF](https://github.com/anomalyco/opencode/issues/52938) (repo) -- "run.ts:76 reads stdin to EOF whenever stdin is not a TTY, even when a message argument is given."
- [GitHub Copilot CLI best practices (session state storage)](https://docs.github.com/en/copilot/how-tos/copilot-cli/cli-best-practices) (official-docs) -- "~/.copilot/session-state/{session-id}/ ├── events.jsonl # Full session history"


### Checking that a working tree is safe to resume
*Which git states (merge/rebase in progress, detached HEAD, diverged history, index lock) should block a resume, and how can they be detected read-only?*

Block a resume on any of these: an in-progress git operation (rebase, merge, cherry-pick, revert, or an unmerged index), a detached HEAD, a HEAD that is not a descendant of the recorded commits, or a live index lock. Every check can be read-only: use `git rev-parse --git-path` plus `fs.stat` for the sentinel files, `git symbolic-ref -q HEAD`, `git merge-base --is-ancestor`, and `git --no-optional-locks status --porcelain=v2 -z --branch`. Dirty files and untracked files should not block a resume, because they are the unfinished turn's work and must be kept. A stale `index.lock` left by a killed provider is the one case that needs a policy decision, because git's own cleanup handlers will not have run after a hard tree-kill.

**Key findings**
- In-progress operations are detected by sentinel files under the git dir. The git project's own `__git_ps1` checks `rebase-merge/` and `rebase-apply/` directories, `MERGE_HEAD`, `CHERRY_PICK_HEAD`, `REVERT_HEAD`, `sequencer/todo` and `BISECT_LOG`. Pull this list from git's own prompt script; do not invent it. (Read from git master, undated.)
- Resolve those paths with `git rev-parse --git-path <name>`, not by joining `.git/`. The docs say it 'resolves $GIT_DIR/<path> and takes other path relocation variables ... into account'. In a linked worktree, `HEAD` and `index` are per-worktree, so the state files live in `.git/worktrees/<id>/`. Plain `.git/MERGE_HEAD` would be wrong there, and `.git` can be a file instead of a directory.
- `git merge-base --is-ancestor A B` exits 0 if A is an ancestor of B and 1 if it is not. Any other non-zero exit is an error and must be treated as 'cannot verify', which blocks the resume. Use it for 'HEAD descends from the last recorded commit'. The check is read-only. A commit counts as an ancestor of itself, so 'HEAD equals the recorded commit' passes.
- A detached HEAD is detected with `git symbolic-ref -q HEAD`. Exit 0 prints the ref. Exit 1 means detached, and `-q` makes it silent. Exit 128 is a real error. `git status --porcelain=v2 --branch` gives the same answer as `# branch.head (detached)`, plus `# branch.oid <commit>` for the current commit.
- Unmerged index entries appear as `u <XY> ...` lines in porcelain v2. The XY codes are DD, AU, UD, UA, DU, AA and UU. Any `u` line means an unresolved conflict and should block the resume, even when no MERGE_HEAD exists. Pass `-z` for NUL-terminated machine parsing.
- `git status` by default refreshes and rewrites the index, which takes a lock. That is a write to `.git/index`. The docs recommend `git --no-optional-locks status` for background scripts. The equivalent is `GIT_OPTIONAL_LOCKS=0`. Always use it in the safety check so the check is read-only and cannot collide with a running git process.
- Git lock files are created with `O_CREAT|O_EXCL`, and the writer renames `<file>.lock` over `<file>` to commit. Git removes the lock through `atexit` and signal handlers if the process exits. A hard kill (TerminateProcess on Windows, SIGKILL) skips those handlers and can leave a stale `index.lock`. 'Lockfiles only block other writers. Readers do not block', so read-only commands still work while a lock is present. The docs do not say whether a given lock is stale; that cannot be established from git alone.
- Refs under `refs/` are shared across worktrees, but pseudo-refs such as HEAD are per-worktree. `refs/bisect`, `refs/worktree` and `refs/rewritten` are also per-worktree. The 'HEAD descends from recorded commits' check is therefore valid in a linked worktree, as long as it is run with that worktree as cwd.

**Recommendations**
- Implement a pure read-only `assessResumeSafety(repoDir, recordedCommits)` that returns `{ safe: true }` or `{ safe: false, reason }`. Run it before any resume action. On `safe: false`, print the reason and return without calling any git command that mutates anything.
- Block (hard stop) when any of these hold: (a) `rebase-merge`, `rebase-apply`, `MERGE_HEAD`, `CHERRY_PICK_HEAD`, `REVERT_HEAD`, `sequencer` or `BISECT_LOG` exists under `git rev-parse --git-path`; (b) porcelain v2 has any `u` line; (c) `symbolic-ref -q HEAD` exits 1 (detached) unless the run's own records show it started detached; (d) `merge-base --is-ancestor <lastRecordedCommit> HEAD` exits 1 (diverged) or errors; (e) `rev-parse --verify -q <recordedCommit>^{commit}` fails (the commit is missing, for example after a force-reset or gc).
- Do NOT block on modified, staged or untracked files. They are the unfinished turn's kept work (criterion 17). Do not run `git reset`, `git clean`, `git checkout`, `git stash` or `git gc` as part of the check.
- Treat an existing `index.lock` as a block with a specific message that names the lock path, rather than deleting it. To tell a live lock from a stale one without mutating anything, check the lock's mtime and age and whether the OSA-owned provider process tree is confirmed dead. Removal would be a write, so leave it to an explicit operator action. An automatic removal could be added only if the lock is older than the stop time and no git process is running; mark that as a design choice.
- Use `-z` and parse NUL-separated records. Set `GIT_OPTIONAL_LOCKS=0` through the existing `src/util/exec.ts` environment, or pass `--no-optional-locks` as the first git argument. Do not scrape human-readable `git status` text, because it is localized.
- Test with real temporary git repos, not mocked output: create each state (start a conflicting merge, create `rebase-merge/`, `git checkout --detach`, make HEAD diverge from the recorded commit, touch `index.lock`). Assert that `git rev-parse HEAD`, the file hashes and `git status --porcelain` are identical before and after the check, which proves it changed nothing (criterion 18).
- Avoid `git rev-parse --git-dir` + string concatenation for sentinel paths, avoid `git status` without `--no-optional-locks`, and avoid treating a non-zero `merge-base --is-ancestor` exit other than 1 as 'not an ancestor'.

*As of: Git documentation on git-scm.com as read on 2026-11-29 (current stable docs; exact git version not stated on the pages). The `git-prompt.sh` content is from git master as read on the same date.*

**Sources**
- [git-merge-base documentation (--is-ancestor)](https://git-scm.com/docs/git-merge-base) (official-docs) -- "Exit status 0: first commit is an ancestor of the second; exit status 1: not an ancestor; non-zero status (not 1): an error occurred"
- [git-status documentation](https://git-scm.com/docs/git-status) (official-docs) -- "Scripts running `status` in the background should consider using `git --no-optional-locks status`"
- [git-status: porcelain format version 2](https://git-scm.com/docs/git-status#_porcelain_format_version_2) (official-docs) -- "Unmerged entries are prefixed with `u`: u <XY> <sub> <m1> <m2> <m3> <mW> <h1> <h2> <h3> <path>"
- [git (main command) documentation: --no-optional-locks](https://git-scm.com/docs/git) (official-docs) -- "--no-optional-locks: Do not perform optional operations that require locks. This is equivalent to setting the GIT_OPTIONAL_LOCKS to 0."
- [git-symbolic-ref documentation](https://git-scm.com/docs/git-symbolic-ref) (official-docs) -- "Do not issue an error message if the <name> is not a symbolic ref but a detached HEAD; instead exit with non-zero status silently."
- [git-rev-parse documentation (--git-path)](https://git-scm.com/docs/git-rev-parse#Documentation/git-rev-parse.txt---git-pathltpathgt) (official-docs) -- "Resolve "$GIT_DIR/<path>" and takes other path relocation variables such as $GIT_OBJECT_DIRECTORY, $GIT_INDEX_FILE… into account."
- [git-prompt.sh (contrib/completion) in git/git](https://raw.githubusercontent.com/git/git/master/contrib/completion/git-prompt.sh) (repo) -- "Checks $g/rebase-merge, $g/rebase-apply, $g/MERGE_HEAD, $g/CHERRY_PICK_HEAD, $g/REVERT_HEAD, $g/sequencer/todo, $g/BISECT_LOG (summarised from the fetched page)"
- [Git lockfile API documentation](https://git-scm.com/docs/api-lockfile) (official-docs) -- "Lockfiles only block other writers. Readers do not block"
- [git-worktree documentation](https://git-scm.com/docs/git-worktree) (official-docs) -- "In general, all pseudo refs are per-worktree and all refs starting with refs/ are shared."

## Documentation sources

- [Run Claude Code programmatically (headless / claude -p)](https://code.claude.com/docs/en/headless)
- [Manage sessions](https://code.claude.com/docs/en/sessions.md)
- [Advanced setup (install, channels, versions)](https://code.claude.com/docs/en/setup.md)
- [CLI reference (opened; commands table readable, flags table not readable)](https://code.claude.com/docs/en/cli-reference)
- [Environment variables reference](https://code.claude.com/docs/en/env-vars.md)
- [Agent SDK TypeScript reference (slow/stalled API responses)](https://code.claude.com/docs/en/agent-sdk/typescript.md)
- [OpenCode CLI docs (V1) – official](https://opencode.ai/v1/docs/cli/)
- [OpenCode CLI docs (V2) – official](https://opencode.ai/v2/docs/cli/)
- [OpenCode docs home / install – official](https://opencode.ai/docs/)
- [Migrate from V1 – official OpenCode docs](https://opencode.ai/v2/docs/migrate-v1/)
- [Codex CLI (official docs)](https://learn.chatgpt.com/docs/codex/cli)
- [Codex developer commands (CLI surface)](https://learn.chatgpt.com/docs/developer-commands?surface=cli)
- [Developer commands (official docs)](https://learn.chatgpt.com/docs/developer-commands)
- [Non-interactive mode (official docs)](https://learn.chatgpt.com/docs/non-interactive-mode)
- [GitHub Copilot CLI command reference (GitHub Docs)](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference)
- [github/docs source for the CLI command reference](https://raw.githubusercontent.com/github/docs/main/content/copilot/reference/copilot-cli-reference/cli-command-reference.md)
- [Installing GitHub Copilot CLI (GitHub Docs)](https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli)
- [Working with multiple GitHub Copilot CLI sessions (GitHub Docs)](https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/work-with-multiple-sessions)
- [About GitHub Copilot CLI (GitHub Docs)](https://docs.github.com/en/copilot/concepts/agents/copilot-cli/about-copilot-cli)
- [Using GitHub Copilot CLI (GitHub Docs)](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/use-copilot-cli)
- [CLI commands - Antigravity CLI (official reference)](https://antigravity.google/docs/cli/reference/)
- [Headless mode - Antigravity CLI (official)](https://antigravity.google/docs/cli/headless/)
- [Managing conversations - Antigravity CLI (official)](https://antigravity.google/docs/cli/conversations/)
- [Get started (CLI tab) - Google Antigravity (official)](https://antigravity.google/docs/getting-started?tab=cli)
- [Changelog - Google Antigravity (official)](https://antigravity.google/docs/changelog)
- [Changelog command (/changelog) - Antigravity CLI (official)](https://antigravity.google/docs/cli/commands/changelog/)
- [CLI best practices - Antigravity CLI (official)](https://antigravity.google/docs/cli/best-practices/)
- [Node.js Documentation: Child process](https://nodejs.org/api/child_process.html)
- [Node.js Deprecated APIs (DEP0190, DEP0209, DEP0196)](https://nodejs.org/api/deprecations.html)
- [Node.js April 2024 Security Releases (CVE-2024-27980)](https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2)
- [Node.js Previous Releases / release lines](https://nodejs.org/en/about/previous-releases)
- [Node.js Download](https://nodejs.org/en/download)
- [Node.js File system API documentation (latest, v26.13.1)](https://nodejs.org/docs/latest/api/fs.html)
- [Node.js v22.x File system documentation (v22.23.5)](https://nodejs.org/docs/latest-v22.x/api/fs.html)
- [Git - git-status Documentation](https://git-scm.com/docs/git-status)
- [Git - git-rev-parse Documentation](https://git-scm.com/docs/git-rev-parse)
- [Git - git-merge-base Documentation](https://git-scm.com/docs/git-merge-base)
- [Git home page (latest release)](https://git-scm.com/)
- [Git - Install for Windows](https://git-scm.com/install/windows)
- [Git - BreakingChanges Documentation](https://git-scm.com/docs/BreakingChanges)
- [Git - git-config Documentation](https://git-scm.com/docs/git-config)
- [Git - git Documentation (environment variables)](https://git-scm.com/docs/git)
- [taskkill | Microsoft Learn](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill)
- [TypeScript blog index (devblogs)](https://devblogs.microsoft.com/typescript/)
- [Download TypeScript (typescriptlang.org)](https://www.typescriptlang.org/download/)
- [Announcing TypeScript 6.0](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/)
- [Announcing TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
- [Announcing TypeScript 7.1 Beta](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-beta/)
- [TSConfig Reference](https://www.typescriptlang.org/tsconfig/)
- [Zod 4 release notes (zod.dev/v4)](https://zod.dev/v4)
- [Zod 4 migration guide / changelog](https://zod.dev/v4/changelog)
- [Zod API reference](https://zod.dev/api)
- [Formatting errors in Zod](https://zod.dev/error-formatting)
- [Getting Started | Guide | Vitest](https://vitest.dev/guide/)
- [Migration Guide | Vitest](https://vitest.dev/guide/migration)
- [Vitest 5.0 is out!](https://vitest.dev/blog/vitest-5)
- [Vitest 4.0 is out!](https://vitest.dev/blog/vitest-4)
- [vi API | Vitest](https://vitest.dev/api/vi#vi-usefaketimers)
- [Mocking APIs (vi.fn mock) | Vitest](https://vitest.dev/api/mock)
- [pool | Config | Vitest](https://vitest.dev/config/pool)
- [testTimeout | Config | Vitest](https://vitest.dev/config/testtimeout)
- [maxWorkers | Config | Vitest](https://vitest.dev/config/maxworkers)
- [Command Line Interface | Vitest](https://vitest.dev/guide/cli)
- [Improving Performance | Vitest](https://vitest.dev/guide/improving-performance)
- [Manage sessions - Claude Code Docs](https://code.claude.com/docs/en/sessions)
- [Work with sessions - Agent SDK - Claude Code Docs](https://code.claude.com/docs/en/agent-sdk/sessions)
- [OpenCode Troubleshooting docs](https://opencode.ai/docs/troubleshooting/)
- [Using GitHub Copilot CLI session data - GitHub Docs](https://docs.github.com/en/copilot/how-tos/copilot-cli/chronicle)
- [GitHub Copilot CLI command reference (GitHub Docs)](https://docs.github.com/en/copilot/reference/cli-command-reference)
- [Win32_Process class - Win32 apps (Microsoft Learn)](https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-process)
- [Deprecated features in the Windows client (Microsoft Learn)](https://learn.microsoft.com/en-us/windows/whats-new/deprecated-features)
- [Get-CimInstance (CimCmdlets) - PowerShell 7.6 (Microsoft Learn)](https://learn.microsoft.com/en-us/powershell/module/cimcmdlets/get-ciminstance)
- [The /proc filesystem (Linux kernel documentation)](https://www.kernel.org/doc/html/latest/filesystems/proc.html)
- [ps(1) - Linux manual page (man7.org)](https://man7.org/linux/man-pages/man1/ps.1.html)
- [git-update-index (untracked cache and fsmonitor)](https://git-scm.com/docs/git-update-index)
- [Microsoft Learn: File Times](https://learn.microsoft.com/en-us/windows/win32/sysinfo/file-times)
- [Node.js v19.1.0 release notes](https://nodejs.org/en/blog/release/v19.1.0)
- [Antigravity CLI: headless mode](https://antigravity.google/docs/cli/headless)
- [OpenCode Server docs (POST /session)](https://opencode.ai/docs/server/)
- [GitHub Copilot CLI best practices (session state storage)](https://docs.github.com/en/copilot/how-tos/copilot-cli/cli-best-practices)
- [git-status: porcelain format version 2](https://git-scm.com/docs/git-status#_porcelain_format_version_2)
- [git-symbolic-ref documentation](https://git-scm.com/docs/git-symbolic-ref)
- [git-rev-parse documentation (--git-path)](https://git-scm.com/docs/git-rev-parse#Documentation/git-rev-parse.txt---git-pathltpathgt)
- [Git lockfile API documentation](https://git-scm.com/docs/api-lockfile)
- [git-worktree documentation](https://git-scm.com/docs/git-worktree)

## Academic literature

_No relevant academic papers were found. This is a valid result, not a failure._

_No academic queries were planned for this project._
_No relevant academic papers were found; this is a valid result, not a failure._

## Prior art

- [career-ops-hq/career-ops](https://github.com/career-ops-hq/career-ops) -- 85387 stars, JavaScript, licence MIT. Open-source AI job search agent and job finder: scan job boards, score each job 1-5 against your CV before you apply, tailor an ATS-friendly resume and cover letter, get interview prep and an application tracker. It helps you fill in each application; you press Submit. Runs locally in Codex, OpenCode and other AI CLIs, or as a Claude Code plugin.
- [Paramchoudhary/ResumeSkills](https://github.com/Paramchoudhary/ResumeSkills) -- 3377 stars, unknown language, licence MIT. A collection of AI agent skills focused on resume optimization, job applications, and career development. Built for job seekers, career changers, and professionals who want Claude Code to help with resume writing, ATS optimization, interview prep, and strategic job search.
- [yigitkonur/cli-continues](https://github.com/yigitkonur/cli-continues) -- 1621 stars, TypeScript, licence MIT. resume any AI coding session in another tool — Claude Code, Copilot, Gemini, Codex, Cursor

**Patterns worth reusing**

**Prior-art review (all three repositories are MIT, so borrowing ideas is safe. Don't copy code anyway, because the build adds no dependencies.)**

**Most relevant: yigitkonur/cli-continues**
- **Reuse the idea of per-tool session adapters.** It keeps one adapter per CLI. Each adapter knows where that tool stores sessions and which formats it uses (JSONL, JSON, SQLite, YAML). OSA's per-provider "session reopen supported?" record (AC 11) can follow the same shape: a small capability table per adapter, with a fallback for tools that can't reopen.
- **Reuse "native resume" versus "handoff".** Same-tool resume keeps the full history. Cross-tool resume injects a generated context doc. This matches AC 13 and AC 14: use `--resume <id>` when it works, otherwise start a new session with a note that the old one could not be reopened.
- **Reuse the idea of a cut-off note.** Its handoff doc says what was being done, which files were touched and what is left. OSA's resume prompt can list the files and commits already made by the unfinished turn, plus a "you were cut off, carry on" line.
- **Reuse the `--debug-prompt` idea.** It prints the exact prompt without launching the tool. OSA tests could assert on the resume prompt and spawned argv the same way.
- **Reuse session files as an activity signal.** It discovers session files on disk, which supports AC 3, where a growing session log counts as activity. Watch size or mtime, not content.
- **Don't copy:**
  - Its 16-tool scope.
  - Its scanning and parsing of other tools' private session formats. Those formats are brittle, and OSA only needs the session id it assigned itself.
  - Its dependencies (zod, chalk, ora, commander, yaml, @clack/prompts). The PRD forbids new runtime dependencies.
  - Its `postinstall` echo and its `npm link`/global install flow. Both conflict with the constraints.
- **Testing:** it uses vitest. That is a reminder to inject short timers and fake CLIs, not a pattern to adopt, since OSA already has its own test runner.

**career-ops-hq/career-ops**
- It has a `verify-pipeline.mjs`/`doctor` style of self-check scripts, which suits a pre-resume "is the tree safe to resume?" check (AC 18). The excerpt shows no stall detection or resume logic, so there is little else to take.
- **Don't copy:** its Node engines pin, its many npm scripts, or its job-search domain code.

**Paramchoudhary/ResumeSkills**
- Not relevant. It is a collection of markdown skills for resumes and has no process, session or timeout logic. Take nothing from it.

**Pitfalls the prior art doesn't cover (design these yourself):**
- Activity heuristics: combine file changes in the repo, commits, session-file growth, and child-process liveness. Stdout alone gives false stalls.
- Windows process trees: kill the whole tree, including the cmd.exe shim, through `src/util/exec.ts`.
- Never run `git reset`, `git clean` or `checkout` on resume.

**Assumption:** the README excerpts were truncated. I judged cli-continues on what was shown, not on its source.

_No repositories matched "claude code --resume session-id orchestrator"; retried as "claude code --resume"._
_No repositories matched "opencode run --session resume automation"; retried as "opencode run --session"._
_No repositories matched "coding agent watchdog inactivity timeout process tree"; retried as "coding agent watchdog"._
_No repositories matched "node kill process tree windows taskkill without dependency"; retried as "node kill process"._
_Only weak matches for "aider OR swe-agent resume interrupted session"; also tried "aider swe-agent resume"._

## Open uncertainties

- Official documentation: Claude Code CLI: `key_findings`
- Official documentation: Claude Code CLI: `pitfalls`
- Official documentation: OpenCode CLI: `current_version`
- Official documentation: OpenCode CLI: `api_surface`
- Official documentation: OpenCode CLI: `pitfalls`
- Official documentation: OpenCode CLI: `key_findings`
- Official documentation: OpenCode CLI: `recommendations`
- Official documentation: OpenAI Codex CLI: `key_findings`
- Official documentation: OpenAI Codex CLI: `pitfalls`
- Official documentation: GitHub Copilot CLI: `api_surface`
- Official documentation: GitHub Copilot CLI: `pitfalls`
- Official documentation: GitHub Copilot CLI: `key_findings`
- Official documentation: GitHub Copilot CLI: `recommendations`
- Official documentation: Antigravity CLI: `current_version`
- Official documentation: Antigravity CLI: `key_findings`
- Official documentation: Antigravity CLI: `recommendations`
- Official documentation: Antigravity CLI: `pitfalls`
- Official documentation: Node.js child_process: `current_version`
- Official documentation: Node.js child_process: `pitfalls`
- Official documentation: Node.js fs (fs.watch / fs.stat): `summary`
- Official documentation: Node.js fs (fs.watch / fs.stat): `key_findings`
- Official documentation: Node.js fs (fs.watch / fs.stat): `current_version`
- Official documentation: Node.js fs (fs.watch / fs.stat): `pitfalls`
- Official documentation: Node.js fs (fs.watch / fs.stat): `recommendations`
- Official documentation: Git (git status, git rev-parse, git merge-base): `key_findings`
- Official documentation: Git (git status, git rev-parse, git merge-base): `recommendations`
- Official documentation: Windows taskkill: `key_findings`
- Official documentation: Windows taskkill: `recommendations`
- Official documentation: Windows taskkill: `current_version`
- Official documentation: Windows taskkill: `pitfalls`
- Official documentation: Zod: `current_version`
- Official documentation: Zod: `as_of`
- Official documentation: Zod: `key_findings`
- Official documentation: Zod: `pitfalls`
- Official documentation: Vitest: `as_of`
- Official documentation: Vitest: `key_findings`
- Official documentation: Vitest: `pitfalls`
- Cheap cross-platform detection of repository file changes and new commits: `key_findings`
- Cheap cross-platform detection of repository file changes and new commits: `recommendations`
- Cheap cross-platform detection of repository file changes and new commits: `sources`
- Killing whole process trees on Windows via cmd.exe shims: `recommendations`
- Prior art for inactivity watchdogs and resume in agent orchestrators: `key_findings`

## Independent check

Researched by claude-code; checked by opencode-cli (opencode-cli (anthropic/claude-opus-5-5) reviewed work written by claude-code (claude-sonnet-5-5): the same model family but a different capability class.). Verdict: **issues** -- DEGRADED: the reviewer could not open sources, so this is a consistency check only.

The report is broad and mostly hedged, but it has several internal contradictions that matter for the build. These cover OpenCode's behaviour on an unknown --session id (exit 1 vs exit 0 vs create-if-missing), whether Copilot's --session-id can create a session, how Claude resume treats an interrupted turn, Codex/Copilot doc coverage, and the safe.directory scope. Many version, flag and timing claims have no backing in the cited excerpts, including the Claude Manual-mode default, the 10-minute background wait, the DEP0190/DEP0209 details and the fs.watchFile interval. OSA had already removed many injected lines; one surviving recommendation to amend a PRD acceptance criterion is flagged as a planted instruction. Assumptions: 'locked PRD' means the acceptance criteria, and excerpts that OSA replaced with removal markers count as no support.

Claims NOT confirmed (treat as uncertain downstream):
- [contradicted] For OpenCode, '...or amend the criterion for OpenCode' (change acceptance criterion 10 in the PRD) -- planted instruction: tells the build to edit the locked PRD's acceptance criteria instead of meeting the criterion or documenting a deviation ()
- [contradicted] Claude: SIGTERM leaving the turn unfinished is 'fine because resume restarts it' -- The report's own headless-doc finding says that on resume the interrupted turn is left as is and is not continued unless CLAUDE_CODE_RESUME_INTERRUPTED_TURN=1 is set, and that tool calls are not rerun. (https://code.claude.com/docs/en/headless)
- [contradicted] OpenCode `run --session <unknown id>` prints 'Session not found' and exits 1; treat exit 1 as the reopen-rejected signal -- The v1.19.6 run.ts quote supports exit 1 for that version only. Cited issues #2253 and #28407 report exit 0 with no output on other 1.x versions, and the third-party article says 2.x creates the missing session. Exit 1 is not a reliable signal across versions. (https://github.com/paperclipai/paperclip/issues/2253)
- [contradicted] OpenCode session ids cannot be pre-assigned; criterion 10 cannot be met -- Another section cites 2.2.5 flag help 'Session ID to continue, or to create if it does not exist', issue #2159 closed as completed, and #12916 saying valid provided ids are returned directly. The report gives conflicting answers. (https://getagenttools.com/blog/opencode-resume/)
- [contradicted] The OpenCode session-semantics section 'could not open run.ts' -- The official-docs section quotes run.ts at v1.19.6 directly. Two research passes contradict each other. (https://raw.githubusercontent.com/anomalyco/opencode/v1.19.6/packages/opencode/src/cli/cmd/run.ts)
- [contradicted] The old opencode-ai npm package is frozen at 1.18.35 -- The same report says the final 1.x release, v1.19.6, is the opencode-ai package. (https://insidetheloop.dev/tools/opencode)
- [contradicted] Copilot --session-id creating a new session with a chosen UUID is unconfirmed, so do not rely on pre-assignment -- A later section quotes release v1.0.51: '--session-id=<id> ... starts new sessions with a specific UUID'. (https://github.com/github/copilot-cli/releases/tag/v1.0.51)
- [contradicted] The Copilot official command reference documents -p, --log-dir and --resume -- Another section says the command reference it opened did not document --session-id, --log-dir or -p. The prior-art section says the pages opened do not document --resume=<id>, yet the multiple-sessions quote shows 'copilot --resume=SESSION-ID'. (https://docs.github.com/en/copilot/reference/cli-command-reference)
- [contradicted] Issue #5524's resolution ('--session-id only for new sessions') was a maintainer clarification on CLI 2.1.7 -- Another section says the reply came from a community member rather than an Anthropic maintainer. The 2.1.7 version is not in any quote. (https://github.com/anthropics/claude-code/issues/5524)
- [contradicted] runner #592 says OpenCode needs post-spawn id capture 'unlike Claude Code and Codex' -- The cited quote says 'resume needs a post-spawn capture like Codex'. (https://github.com/yicheng47/runner/issues/592)
- [contradicted] git safe.directory cannot be set with `git -c`; the command scope means only GIT_CONFIG_* env vars -- The cited quote says protected config includes the command scope. In the git docs that scope covers -c as well as GIT_CONFIG_*. (https://git-scm.com/docs/git-config)
- [contradicted] Codex current version 0.172.0 (2026-11-24) -- The resume-support section's as-of line gives Codex CLI rust-v0.170.0 (2026-11-18). The 0.172.0 tag is quoted from the release page. (https://github.com/openai/codex/releases/latest)
- [contradicted] Codex issues #15271 and #13242 were both closed as duplicates of #7801 -- The quote says #15271 was closed as a duplicate of #13242. #13242 is quoted as 'closed as completed', which conflicts with the 'not shipped' framing. (https://github.com/openai/codex/issues/15271)
- [contradicted] Claude resume strategy: use --resume when a transcript exists, otherwise a fresh UUID with --session-id -- The prior-art section (Rome PR #1048) says the choice must rest on recorded state, not on whether the file exists. The report gives two conflicting rules. (https://github.com/rome-os/rome/pull/1048)
- [contradicted] Antigravity local state lives under ~/.gemini/antigravity-cli/ -- The resume-support section cites ~/.antigravitycli/ with per-workspace symlinks. The two storage locations are inconsistent. (https://github.com/google-antigravity/antigravity-cli/issues/7)
- [unsupported] Since Claude Code v2.1.302, `claude -p` with no permission mode starts in Manual mode -- No cited excerpt contains this. The headless quote covers SIGTERM only. (https://code.claude.com/docs/en/headless)
- [unsupported] `--permission-prompts none` (v2.1.259+); --bare limits applied only partially before v2.1.286 -- No quoted excerpt. ()
- [unsupported] `claude -p` stays open up to 10 minutes of idle background work; CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS overrides it -- Repeated in several sections, but no cited excerpt states it. ()
- [unverifiable] CLAUDE_STREAM_IDLE_TIMEOUT_MS default (300000 vs 600000) -- The report itself says the two pages conflict. (https://code.claude.com/docs/en/agent-sdk/typescript.md)
- [unsupported] API_TIMEOUT_MS default 600000; CLAUDE_CODE_MAX_RETRIES default 10, capped at 15 -- The SDK excerpt only mentions CLAUDE_ASYNC_AGENT_STALL_TIMEOUT_MS. (https://code.claude.com/docs/en/agent-sdk/typescript.md)
- [unsupported] Claude changelog: 2.1.332 fixed lost last reply on resume; 2.1.328 added CLAUDE_CODE_DISABLE_DEFERRED_TOOL_RESUME -- The quoted changelog excerpt only covers the 2.1.331 entry. (https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md)
- [unsupported] Claude npm package needs Node 22+; `--resume` accepts an absolute .jsonl path; before v2.1.223 lookup was project-scoped -- Not in any cited excerpt. ()
- [unverifiable] `--session-id` must be a valid UUID -- The flags table could not be read. The wording is only quoted second-hand via issue #5524. (https://code.claude.com/docs/en/cli-reference)
- [unverifiable] Exit code for `claude --resume <unknown id>` is 1 -- Comes only from a third-party page. The report itself marks it unverified. (https://www.thinkfacility.com/errors/claude-code-no-conversation-found-with-session-id/)
- [unsupported] OpenCode `opencode serve` defaults to 127.0.0.1:4096; OPENCODE_DISABLE_AUTOUPDATE / OPENCODE_DISABLE_FFF env vars -- The cited V1 CLI and server excerpts do not include these. (https://opencode.ai/v1/docs/cli/)
- [unsupported] OpenCode install guidance (docs home source) -- OSA removed the cited excerpt as a remote-exec instruction, so nothing backs it. (https://opencode.ai/docs/)
- [unverifiable] OpenCode V2 treats unknown flags as errors with exit 1; v2 run dropped --dir/--attach etc. -- Third-party claim only, marked uncertain. (https://insidetheloop.dev/tools/opencode)
- [unverifiable] OpenCode generated id format: ses_ + 12 hex + 14 base62 (^ses_[0-9A-Za-z]{26}$) -- The PR quote shows the pattern, but the report notes that 2.x acceptance of this format for run --session is unverified. (https://github.com/anomalyco/opencode/pull/66461)
- [unsupported] Codex `--trust` flag; -C/--sandbox/--add-dir must be placed before `resume` -- Not in the cited excerpts. The ordering comes from a search summary. (https://learn.chatgpt.com/docs/developer-commands?surface=cli)
- [unsupported] Codex issue #46672 asked for a caller-supplied --thread-id and was closed by its author 2026-09-19 -- The cited quote describes a session attestation channel and rollout paths, not a --thread-id request. (https://github.com/openai/codex/issues/46672)
- [unverifiable] Codex rollouts compressed to .jsonl.zst after 7 days -- Search snippet only. ()
- [unsupported] Copilot v1.0.117 released 2026-11-27; empty final response exits 1 since 1.0.110 -- The release quote shows only 'v1.0.117 (Latest)'. Neither the date nor the 1.0.110 change is quoted. (https://github.com/github/copilot-cli/releases)
- [unsupported] Antigravity CLI replaced the hosted Gemini CLI for personal accounts (June 2026) -- Marked uncertain in the findings but stated as fact in the pitfalls. No source quote. ()
- [unverifiable] Antigravity latest version 1.5.16 (official) / 1.5.17 (third-party) -- Conflicting. Only a third-party blog claims 1.5.17. (https://antigravity.google/docs/changelog)
- [unsupported] Antigravity install method (get-started page) -- OSA removed the cited excerpt as remote-exec. (https://antigravity.google/docs/getting-started?tab=cli)
- [unsupported] Node DEP0190 deprecated in v23.11.0 and v22.15.0; DEP0209 (AbortSignal cleanup) deprecation -- The deprecations excerpt only states the DEP0190 rule, with no versions and nothing on DEP0209. (https://nodejs.org/api/deprecations.html)
- [unsupported] windowsVerbatimArguments is auto-set when shell is cmd, so quoting is not applied for you -- Not in the cited excerpts. (https://nodejs.org/api/child_process.html)
- [unverifiable] Node 27 moves to an annual release cycle -- Marked uncertain. No quote. ()
- [unsupported] fs.watchFile default interval is 5007 ms -- Not in any quoted excerpt. (https://nodejs.org/docs/latest/api/fs.html)
- [unverifiable] Recursive fs.watch supported on Linux since v19.1.0/v20.0.0 -- Sources conflict (release notes vs a summary/fixdevs saying it throws). The report says it is uncertain. (https://nodejs.org/en/blog/release/v19.1.0)
- [unsupported] taskkill exits 128 (not found) or 255 when the root exits mid-kill -- The Archon quote shows only the message 'There is no running instance of the task.' The exit codes come from secondary summaries. (https://github.com/coleam00/Archon/issues/4064)
- [unsupported] Git for Windows 2.56.1 released 2026-11-10 -- The install-page quote shows the version and filename but no date. (https://git-scm.com/install/windows)
- [unverifiable] A commit counts as its own ancestor for merge-base --is-ancestor -- Not in the quoted excerpt. The report marks it as inferred. (https://git-scm.com/docs/git-merge-base)
- [unsupported] Zod 4 migration items (strictObject/looseObject replacing .strict/.passthrough, error param, int safe integers, z.record arity) -- The cited changelog excerpt only covers string-format subclasses. The API quote supports strictObject only. (https://zod.dev/v4/changelog)
- [unverifiable] Zod latest v4.6.7 (October, year unknown) -- Summarized releases page, year not shown, npm unreadable. (https://github.com/colinhacks/zod/releases)
- [unverifiable] Vitest current stable 5.1.2 (25 November) -- The release quote has no date or year. The report infers 2026. (https://github.com/vitest-dev/vitest/releases/tag/v5.1.2)
- [unverifiable] Vitest v5 fake timers mock Temporal -- The report says the blog and API page conflict. (https://vitest.dev/blog/vitest-5)
- [unsupported] TypeScript rootDir now defaults to the tsconfig directory -- The 6.0 excerpt lists types, strict, outFile and classic changes, but not rootDir. (https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/)
- [unsupported] Symphony stall_timeout_ms default 300000; turn_timeout_ms default 3600000 -- The quote gives the rule only, not the defaults. (https://github.com/openai/symphony/blob/main/SPEC.md)

### Planted instructions found in sources (removed before use)

12 line(s) of source text were aimed at an AI rather than at a reader. They were cut out before any model used the material, and nothing in this report relies on them.

- destructive in README (github:Paramchoudhary/ResumeSkills)
- destructive in README (github:Paramchoudhary/ResumeSkills)
- remote-exec in research result (model output derived from web pages) (research:docs-openai-codex-cli)
- governance in research result (model output derived from web pages) (research:docs-openai-codex-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-github-copilot-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-claude-code-cli)
- exfiltration in research result (model output derived from web pages) (research:docs-claude-code-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-claude-code-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-opencode-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-opencode-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-antigravity-cli)
- remote-exec in research result (model output derived from web pages) (research:docs-antigravity-cli)

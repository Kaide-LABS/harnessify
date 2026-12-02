# Design: Harnessify desktop app

Source: OSA run `94f78d8c-0aa2-4e3c-9a73-bd16309f69bf`. The decisions below come from three files of that run:

- `runs/94f78d8c-.../spec/PHASE_1_SPEC.md`, which holds the decisions and their reasons.
- The research report, `research/report.md`. Its cross-check verdict is **issues**. The corrections are applied below.
- The engine code at `d0ce603`.

Requirement numbers refer to `requirements.md`.

## 1. Overview

The app is a desktop shell over the engine CLI. It works in two ways:

- **Observes** runs by reading run folders and following the append-only event log.
- **Commands** the engine by spawning one short-lived CLI process per action, with `--json`, and checking its exit code.

The app never embeds the engine, never calls a model, and has no AI coding assistant in between.

```
+-------------------------- Electron app ---------------------------+
|  Renderer (sandboxed, no Node)          Main process (Node 24)    |
|  +-----------------------------+        +----------------------+  |
|  | Run library | Run detail    | typed  | EngineLocator        |  |
|  | Gate | Providers | Config   |<-IPC-->| CommandRunner        |  |
|  | Memory | Roadmap | Settings |        | RunWatcher (tail)    |  |
|  +-----------------------------+        | RunStore (read-only) |  |
|                                         | ConfigStore          |  |
|                                         | SecretStore          |  |
|                                         | GitReader            |  |
|                                         | Notifier, Updater    |  |
|                                         +----------+-----------+  |
+----------------------------------------------------|--------------+
            spawn (argv array, no shell)             | read files
                         v                           v
      node <engine>/dist/cli/main.js ...    <repo>/.osa/runs/<id>/*
      (user-installed OSA/Harnessify)       <repo>/runs/<id>/*
                         |                  <repo>/osa.config.json
                         v
      provider CLIs (claude, codex, opencode, agy, copilot, kiro-cli)
```

## 2. Stack decision: Electron 45.x, TypeScript

**Decision: Electron**, pinned to the 45.x line and dated 2 December 2026. The app is written in TypeScript, using the same TypeScript major as the engine, with explicit compiler options.

**Why it fits:**

- **The engine is Node/TypeScript.** Electron's main process is Node (Node v24 in Electron 45), which is above the engine's Node 22 floor. The main process can therefore spawn the engine, tail files and validate JSON in the language the engine uses, with no second runtime and no Rust layer. It can also reuse the engine's zod schemas as plain data: JSON Schema generated at build time, never imported from engine internals at run time.
- **Windows comes first.** Electron uses one bundled Chromium, so the app does not depend on the WebView2 runtime that is installed. It offers a per-user NSIS installer for Windows 10 and later, on x64 and arm64.
- **macOS and Linux are supported.** The same Chromium runs on all three systems. There are no WKWebView or WebKitGTK differences to test, and the research found documented WebKitGTK blank-window problems on Linux under Tauri.

**Costs we accept:**

- A download of about 80 to 100 MB, and higher memory use.
- Only the latest three majors are supported, and a new major ships about every eight weeks. We upgrade one major at a time.
- Electron 46 is in alpha and removes the synchronous `safeStorage` calls. Use the async API from the start.

**Why Tauri 2 was rejected.** Tauri 2 has no Node runtime, so the engine would need either a compiled Node sidecar per target triple or a Rust layer. It also uses three different web-view engines. Tauri stays small only if it relies on a user-installed Node and engine. We already require those (§3.1), but that does not remove the three web-view engines or the Rust toolchain, whose floor is 1.92 for released Tauri 2.x. 1.94 is upcoming, a figure the cross-check corrected.

## 3. Engine integration path

**Primary path: spawn the CLI with `--json` and follow the event logs.** No AI coding assistant sits between the app and the engine. The app issues every command itself.

### 3.1 Locating the engine (Requirement 1)

Resolve the engine in this order:

1. The configured path.
2. `harnessify` on the PATH.
3. `osa` on the PATH.

Each is resolved to `{ nodePath, entryPath }`, where `entryPath` is `dist/cli/main.js`. Never launch the Windows `.cmd` shim: npm's shim breaks argument handling, as backlog K1 records.

At startup, run `node --version` and `<entry> --version`. Once GAP-17 lands, also run `<entry> version --json`.

The engine is **not bundled**. The app runs the engine the user installed.

### 3.2 Command channel

Every command is launched the same way:

- Only the main process launches commands.
- `child_process.spawn(nodePath, [entryPath, ...args], { shell: false, windowsHide: true, cwd: repoDir, env })`.
- Both stdout and stderr are always drained.
- A result is final only when the streams close and the exit code is known.
- `env` is the user's environment plus secrets injected from the SecretStore (§8.3).
- At most 4 engine child processes run at once.
- A command times out after 120 s. Starting a run is the exception, because the run itself is long-lived (§3.4).

| Action | Command today | Command after gaps close |
|---|---|---|
| Start | `"<prompt>" --repo-dir D [--file F]... [--level L] [--stop-after-spec\|--spec-only] --json` | same, plus `--prompt-file P` (GAP-19) and `--stop-at-gate` (GAP-04) |
| Status | derived from files (§3.3) | `status <id> --json` (GAP-01) |
| Gate | not available from the CLI; MCP `osa_status` only | `gate <id> --json` (GAP-04) |
| Approve | not available from the CLI (TTY prompt or `--yes`) | `approve <id> --spec-sha256 H [--accept S]... [--correct S=TEXT]... [--decline]` (GAP-04) |
| Cancel | not available from the CLI | `cancel <id>` (GAP-01, GAP-05) |
| Resume | not available from the CLI (`--from-spec` refused) | `resume <id> [--accept-cut-off-head SHA]` (GAP-01) |
| Doctor | `doctor --providers [--live] --json` | unchanged |
| Models | from doctor warnings | `models --json` (GAP-10) |
| Config | app-side schema | `config schema --json`, `config validate --json` (GAP-12) |
| Memory | `memory [--json]`, `memory search\|save\|forget ...` | unchanged |
| Evidence | `evidence --repo-dir D --run-id ID --json` | unchanged |
| Runs | app scans folders | `runs --repo-dir D --json` (GAP-07) |

### 3.3 Observation channel

`RunWatcher` follows `.osa/runs/<id>/events.jsonl`:

- It uses `fs.watch` plus a 250 ms poll fallback.
- It reads by byte offset with a `StringDecoder('utf8')` and a carry buffer for the partial last line.
- It strips a trailing CR.
- A line that does not parse becomes a warning row.
- If the file shrinks, it shows a warning and re-reads.
- An unknown event goes to a generic row.

`RunStore` reads the state files when they change. They are small: `progress.json`, `build-turns.json`, `suite-runs.json`, `parts.json`, `mcp-result.json`, `mcp-gate.json`, `spec-gate.json`, `resume-state.json` and `prd.lock.json`.

`harnessify watch --json` does not stream; it prints one object at the end. So live progress always comes from the event log, and snapshots come from `status --json` once that exists.

### 3.4 Run ownership

Runs outlive the app window. The app records the pid of every run it starts, in its own data folder, and re-attaches from the run files on launch.

The engine writes no liveness marker. A run with no final state looks "running" forever, so the app shows an *app estimate* of no recent activity (Requirement 4.4) until GAP-06 lands.

### 3.5 Demoted paths

**Embedding the engine (rejected).** There is no documented library interface. Embedding would tie the engine to Electron's Node version and to the app's crash lifecycle. A crash in either would take down both.

**Using the MCP server (demoted).** The MCP server's job is to let a model call tools under per-call consent. Its calls are request and response, with no replay of progress the client missed. Its job state (`pendingGates`, `jobs`) lives in the memory of one server process, so cancel works only from that process, and after a restart the run shows as `interrupted`. The MCP server stays the route for assistants such as Kiro or Claude Code. It is **not** the app's path.

The MCP tools already have the full gate: per-item accept, corrections, and re-seating. GAP-04 asks for the same operations on the CLI.

## 4. Components (main process)

| Component | Responsibility | Requirements |
|---|---|---|
| EngineLocator | find node and the entry; version and compatibility check | 1 |
| CommandRunner | spawn, argv validation, exit-code mapping, timeouts, concurrency cap | 8, 9, 11, 13, 16 |
| RunLibrary | scan chosen folders; head and tail reads; sort with live runs first | 2 |
| RunWatcher | tail events by byte offset; emit typed batches to the renderer, at most every 100 ms | 3, 10 |
| RunStore | read state and artifact files; derive status; resolve real paths inside the run folder | 4, 5, 6, 15 |
| GitReader | `git diff` / `git show` with argv arrays, between ledger commits | 6.6 |
| ConfigStore | load, validate, preserve unknown keys, detect conflicts, atomic write | 14 |
| SecretStore | `safeStorage`-encrypted blobs in app data; inject into the env | 14.8-14.10 |
| Notifier | Electron `Notification` with fixed titles | 12 |
| Updater | electron-updater 6.8.x with the GitHub provider; manual download | 18 |
| IpcGate | one typed handler per action; sender and argument checks | 7.5 |

The renderer is a React + TypeScript SPA served from the `app://` custom protocol. It has these views:

- RunLibrary
- RunDetail, with the stage rail and tabs for Timeline, Plan, Research, Spec, Build, Artifacts and Summary
- Gate
- Providers
- Config
- Memory
- Roadmap
- Settings

## 5. Data flow

1. **Open a run.** RunLibrary → RunStore reads the head and tail of the files → the renderer gets a `RunSummary`.
2. **Follow a run.** RunWatcher → `EventBatch`, a capped batch of parsed events plus parse warnings → the renderer updates the windowed list and the stage-rail reducers.
3. **Start.** The renderer sends `StartRequest` → IpcGate validates it → CommandRunner spawns the engine → the first `run_started` in a new `.osa/runs/<id>/` (watched by folder) identifies the run id → RunWatcher attaches.
4. **Gate.** `gate --json` (GAP-04) → `GateView` → the user's decisions → `approve` → the events `assumption_accepted`, `assumption_corrected`, `seats_resolved{reseated}` and `build_started`.
5. **End.** The final event `run_finished` (GAP-02) or a derived status → `RunSummary.final` → Notifier.

## 6. Interfaces

These are declarations only. The app types mirror the engine's shapes. Field names are taken from the engine where they exist.

```ts
// Event log line: src/osa/events.ts
interface EngineEvent { schema_version: 1; at: string; run_id: string; event: string; data: Record<string, unknown>; }

// Derived run status (Requirement 4)
type RunStatus = 'running' | 'awaiting_approval' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'unknown';
type CheckState = 'passed' | 'failed' | 'not recorded';
interface Verification { tests: CheckState; typecheck: CheckState; reviewVerdict: string; }
interface RunSummary {
  runId: string; repoDir: string; stateDir: string; artifactDir: string;
  status: RunStatus; statusSource: 'engine' | 'derived by the app';
  stage: 'intake'|'lock'|'research'|'spec'|'gate'|'build'|'verify'|'done'|null;
  startedAt: string | null; lastEventAt: string | null; eventCount: number;
  exitCode: number | null; exitName: string | null;   // src/domain/errors.ts
  verification: Verification; unattended: boolean; noRecentActivity: boolean;
}

// Turn ledger entry: src/dispatch/turn-ledger.ts (subset)
interface TurnView {
  phase: number; part?: string; turn_index: number; slot_index: number;
  archetype: 'executor' | 'reviewer'; provider: ProviderId; model?: string | null;
  state: string; purpose?: 'fix' | 'spec_fix'; head_before: string; head_after?: string;
  commits: string[]; handoff_path: string; failure_kind: string | null;
  started_at: string; ended_at: string | null;
}

// Handoff record: src/domain/relay.ts (subset shown on cards)
interface HandoffCard {
  phase: number; turn_index: number; role: 'executor'|'reviewer'; provider: ProviderId;
  model_tier: string; status: 'completed'|'blocked'|'halted';
  work_done: string; next_steps: string[]; open_questions: string[]; halt: unknown | null;
}

type ProviderId = 'claude-code'|'codex-cli'|'antigravity-cli'|'opencode-cli'|'copilot-cli'|'kiro-cli';

interface GateView {               // GAP-04; MCP osa_status fields as the model
  runId: string; specSha256: string; tldr: string[];
  riskyPlan: Assumption[]; riskySpec: Assumption[]; defaulted: Assumption[];
  seats: SeatView[];
}
interface Assumption { index: number; text: string; tag: 'risky'|'safe'|'defaulted'; }
interface SeatView { role: string; provider: ProviderId; model: string | null; independence?: string; }
interface ApproveRequest {
  runId: string; specSha256: string;
  accept: Array<number | string>; correct: Array<{ target: number | string; correction: string }>;
  decision: 'approve' | 'decline';
}

// IPC surface exposed by preload: one method per action, no generic invoke
interface DesktopApi {
  listRuns(folder: string): Promise<RunSummary[]>;
  openRun(runId: string, repoDir: string): Promise<RunSummary>;
  onEvents(runId: string, cb: (batch: { events: EngineEvent[]; warnings: string[] }) => void): () => void;
  readArtifact(runId: string, relPath: string): Promise<{ text: string; truncated: boolean }>;
  diff(runId: string, from: string, to: string): Promise<string>;
  startRun(req: { repoDir: string; prompt: string; files: string[]; level?: 'light'|'full'; stopAt: 'gate'|'spec' }): Promise<{ runId: string }>;
  getGate(runId: string): Promise<GateView>;
  approve(req: ApproveRequest): Promise<void>;
  cancel(runId: string): Promise<void>;
  resume(runId: string, acceptCutOffHead?: string): Promise<void>;
  doctor(live: boolean): Promise<unknown>;          // DoctorReport --json
  loadConfig(repoDir: string): Promise<{ text: string; mtimeMs: number; secrets: Record<string, 'set'|'not set'> }>;
  saveConfig(repoDir: string, json: unknown, expectedMtimeMs: number): Promise<{ ok: true } | { ok: false; errors: string[] }>;
  replaceSecret(name: string, value: string): Promise<void>;   // write-only
  clearSecret(name: string): Promise<void>;
}
```

The main process validates every argument. `runId` must match `^[A-Za-z0-9_-]{1,100}$`. Paths must resolve inside the chosen repo or run folder. `prompt` is limited to 40,000 characters and `files` to 20 entries.

## 7. Data models and storage

- **App data** lives in the per-user folder (`app.getPath('userData')`):
  - `settings.json`: engine path, folders, notification switch, update-check switch.
  - `runs-started.json`: run id, pid and start time for runs the app launched.
  - `secrets/`: `safeStorage` blobs.
  - App logs, which hold no prompt text, no engine output and no environment.
- **Engine files** are read-only to the app. The only exception is `osa.config.json`, which the ConfigStore writes.
- **Fixtures** (in the app repo) are full run folders:
  - `completed-run`
  - `failed-run`
  - `cancelled-run`
  - `gate-run` (waiting at the gate)
  - `no-final-state`
  - `swarm-run` (with `parts.json`)
  - `large-run` (100,000 events)
  - `hostile-run` (Requirement 7.10)

  They are built from the real OSA run `94f78d8c...` and anonymised.

## 8. Security

### 8.1 Untrusted-text rendering (Requirement 7)

1. **Text by default.** No raw HTML insertion of engine data anywhere. React text nodes only, and a lint rule bans `dangerouslySetInnerHTML` outside the `SafeMarkdown` component.
2. **Markdown.** Markdown goes through a renderer configured to escape raw HTML. DOMPurify 3.x runs as the last step, string in and string out, with the HTML-only profile and `FORBID_TAGS: ['style','form','input','button','textarea','select']`. Nothing touches the output after DOMPurify. Images become their address as text.
3. **CSP.** The policy is `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'`. It is sent as a response header from the `app://` protocol handler, never loaded from `file://`.
4. **Renderer isolation.** `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` and `webSecurity: true`. The preload exposes only `DesktopApi`. Every handler checks `event.senderFrame.url` against `app://`.
5. **Navigation.** `will-navigate` and `setWindowOpenHandler` deny everything. A link click shows the address in a confirmation dialog, and `shell.openExternal` is called only for `https:` addresses.
6. **Logs.** There is no terminal emulator. SGR colour codes map to classes, and every other escape sequence (OSC 8, OSC 52 and the rest) is stripped. Nothing is auto-linked.
7. **Diffs and code.** Text nodes only. Bidirectional and invisible characters (U+202A-202E, U+2066-2069, U+200B-200F, U+FEFF) become visible tokens, with a banner.
8. **Anti-spoofing.** Untrusted text lives in a labelled container with no app styles, forms or buttons, and is capped at 20,000 characters with a "show more" control. Trusted controls sit outside it.
9. **Fuses.** Set as in Requirement 18.2.
10. **Defence in depth.** The CSP and isolation do not replace sanitising, and sanitising does not replace them.

### 8.2 File access

Paths named by engine data go through `fs.realpath` and are then checked with `path.relative(runRoot, real)`. A result that starts with `..`, or is absolute, is refused. Files are capped at 5 MB and are never executed or handed to the system handler.

### 8.3 Secrets

The engine reads secrets from the environment only. Provider CLIs keep their own logins.

The SecretStore keeps the user's values encrypted with `safeStorage`. On Linux, if `safeStorage.getSelectedStorageBackend()` returns `basic_text`, the store refuses. Secrets are injected only into the `env` of engine processes. The renderer can call `replaceSecret` and `clearSecret`, but there is no read call.

## 9. Packaging, signing and auto-update

### 9.1 Packaging

electron-builder 26.x. Version 27 is in alpha, and its docs differ.

| OS | Installer |
|---|---|
| Windows | per-user NSIS, x64 and arm64 |
| macOS | DMG and ZIP |
| Linux | AppImage and .deb, built on the oldest supported distribution |

There is one CI runner per OS. The engine is not bundled; the first-run check covers it.

### 9.2 Signing

Signing tiers, with prices as of 2 December 2026:

| Tier | What it is | Notes |
|---|---|---|
| 0 | Unsigned builds, with SHA-256 checksums and GitHub build attestations | For the demo and early testers. Windows 11 Smart App Control may block unsigned files. |
| 1 | SignPath Foundation free signing for open-source projects | Conditions unverified. |
| 2 | Azure Artifact Signing, about $9.99 a month | Identity validation can take up to 30 business days; individuals in the US or Canada only. |

Do not buy an EV certificate. Microsoft says the EV bypass of SmartScreen was removed in 2024, so no option removes SmartScreen prompts at once. Reputation builds over time with one signing identity.

macOS needs Developer ID plus notarisation, which requires the paid programme at $99 a year. Without it, users approve the app in system settings and auto-update does not work.

Linux needs no certificate.

Signing secrets live only in the CI secret store. No certificate is assumed to have been bought.

### 9.3 Auto-update

electron-updater 6.8.x with the GitHub Releases provider on the public repo.

- Before the user agrees: one manifest request (`latest*.yml`). The installer is downloaded only after the user agrees.
- The app sends no account, machine id or usage data. The teammate must capture these requests once and confirm that no persistent identifier header is sent. This is unverified for 6.8.x.
- `autoDownload = false`. The on-launch check is on by default, disclosed at first run and can be switched off. A manual "Check for updates" is always available.
- Verification uses a checksum and, on Windows, a publisher match, and is never disabled.
- Unsigned Windows builds, Linux and unsigned macOS builds use "check, then open the release page" only (Requirement 18.5).
- The app warns before installing while a run is live.
- The startup version check keeps the engine and the app in step. The updater does not.

## 10. Telemetry

Telemetry is off by default. The app has no analytics library, no crash upload, and no remote fonts or scripts. Its only network calls are the update manifest and the download, plus links the user confirmed, which open in the system browser.

Provider CLIs and the engine have their own network and telemetry behaviour. The app states this and does not control it. For example, global memory capture writes to `~/.osa/memory.db` on the local machine.

## 11. Accessibility

The target is WCAG 2.2 AA, read through WCAG2ICT, with WAI-ARIA 1.2.

- **Announcements.** One persistent, initially empty `role=status` region, also marked `aria-live=polite`. It carries coalesced sentences for phase changes, reviewer verdicts, suite results, continuity results and DONE. `role=alert` is used only for FAILED, the gate becoming ready and blocking warnings.
- **Timeline.** A `role=log` region with Pause, Resume and Jump to latest controls. Counters and timers are never live regions.
- **Run navigator.** The APG tree pattern, covering run, phase, part, turn and handoff. Progress bars have names and readable values.
- **Visual rules.** Keyboard reaches everything. Focus stays visible and is never fully covered, and targets are at least 24×24 px. Contrast is 4.5:1 for text and 3:1 for controls. The app honours `forced-colors` and `prefers-reduced-motion`, and every window has a title.
- **Screen readers.** Test with NVDA and Narrator first, then VoiceOver and Orca. The NVDA guide says its UI Automation support for Chromium is early, so test with real screen readers. Screen-reader support counts as "untested until the roadmap checks are run".

## 12. Testing strategy

**Unit tests (Vitest, in the main process):**

- The tailer: partial lines, CRLF, a multibyte character split across reads, a shrinking file, bad JSON and unknown events.
- Status derivation for every fixture.
- Argument validation and the reserved-word refusal.
- Exit-code mapping.
- The path guard: symlinks and `..` segments.
- The ConfigStore: unknown keys are preserved, conflicts are detected, writes are atomic, and secrets are never serialised.
- The SecretStore refusal on `basic_text`.

**Contract tests against the real engine (CI job with Node 22):**

- Build the engine at a pinned commit.
- Run `doctor --providers --json`, `memory --json`, `evidence --json` and `--version`, and check that their output parses.
- Replay real event logs through the watcher: the logs of OSA run `94f78d8c`, plus logs captured from the engine's own fake-provider tests (`src/dispatch/fake-provider-kit.test.ts`). No provider is launched.
- No network and no real provider in CI.

**Property tests (fast-check):**

- The tailer gives the same events however the bytes are chunked.
- The sanitiser output never contains `<script`, `on*=` or `javascript:`.
- ANSI stripping never emits ESC.

**End-to-end tests (Playwright for Electron):**

- One test per roadmap check in `tasks.md`.
- The hostile fixture asserts no request, which is checked with `session.webRequest`, no navigation and no clipboard change.

**Performance:**

- The 100,000-event fixture opens and scrolls with input answered in under one second.
- A folder with 200 runs lists without the window becoming unresponsive.

**Accessibility:**

- axe-core in the end-to-end tests.
- A manual NVDA and Narrator pass per release, recorded in `docs/a11y-log.md`.

## 13. Backlog features

| Feature | Status | Source | What the app would show |
|---|---|---|---|
| Model router | planned | osa-backlog.md § BB, BB2, BB3 (design only, "to EVALUATE", not scheduled) | the level chosen per step and the reason, once the engine logs it |
| Context layer | planned | § W (parked), § DD, DD2, DD3 (basic version brainstormed, not being built) | map, evidence and findings browser |
| Harness network | planned | § R, § S (idea, not scheduled) | shared test results, adopt after a local re-test |
| One specialty per harness | planned | harnessify-v1.md § Two layers, § Not in v1 (a v1 rule of the adapt layer, which is not built in this repo) | the specialty of each work folder |
| Skills and plugins | in progress | backlog item 8 (`osa adapt inspect` step unfinished, in another repo); § U, § AA, § FF (adopt list; code-running pieces off until a sandbox exists) | inspect, scan and approve view, with "unproven" and "not scanned" states |
| Teams | planned | no backlog section found; not in the inputs | nothing until it is specified |

These engine features exist today and are shown by the app:

- Research swarm (SW3a).
- Spec swarm (SW4). Its critics run only when `providers.pool` is set; OSA run `94f78d8c` had no pool, so no critics ran.
- Re-seating at the gate (c822c2f).
- Kiro provider (`kiro-cli` adapter).
- Pre-mortem (port pending, § Q and X).

The build swarm (SW5) is **in progress**. Its steps 1 to 3 are merged, and `build.parallel.enabled` only adds a warning.

## 14. Engine gaps

Each gap names the interface the CLI must add. None of these are built. All are proposals for the engine team.

| ID | What is missing (evidence) | Interface to add | Blocks (req) | Roadmap |
|---|---|---|---|---|
| GAP-01 | The `harnessify` bin and the `watch`, `status`, `resume` and `cancel` verbs. They are specified in harnessify-cli-spec.md, but package.json has only `osa`, and `src/cli/harnessify/` does not exist. | As specified: `status <id> --json` → `RunSnapshot`; `watch <id> [--json] [--notify]`; `resume <id>`; `cancel <id>`; exit codes 0, 1 and 2. | 4, 11 | v0.1 (status), v0.2 |
| GAP-02 | No terminal event: `run_finished` is declared in `OSA_EVENT_NAMES` but never emitted. A CLI run's `OsaRunReport` goes only to stdout. | Emit `run_finished {status: completed\|failed\|cancelled\|stopped, exit_code, exit_name, stage, verification{tests,typecheck,reviewVerdict}}` as the last line. Persist the report to `.osa/runs/<id>/report.json` on every path, CLI and MCP. | 4, 10.11, 12 | v0.1 |
| GAP-03 | No published event schema: `data` is `Record<string, unknown>`. There is name drift: osa_status maps `spec_gate_written`, which is not in `OSA_EVENT_NAMES`. | `osa events schema --json` returns a JSON Schema per event name, with a `schema_version` bump rule. Add a test that every emitted name is declared. | 3, 10 | v0.1 |
| GAP-04 | The gate is not available from the CLI. Without `--yes` it needs a TTY (`pipeline.ts:891`). Per-item accept and correct exist only in MCP `osa_build`. `--from-spec` is refused (`main.ts:373`). `mcp-gate.json` is written only by MCP. | `--stop-at-gate` (exit 0, writes `.osa/runs/<id>/gate.json` = GateView). `gate <id> --json`. `approve <id> --spec-sha256 H [--accept N\|TEXT]... [--correct N=TEXT]... [--decline]`, using the same rules and refusals as `osa_build`, including SEATS_CHANGED_AT_GATE. | 9 | v0.2 |
| GAP-05 | No cross-process cancel. MCP `osa_cancel` works only inside its own server process, and the pipeline has no cancel signal (sw5 plan, `pipeline.ts:620`). | The run writes `.osa/runs/<id>/owner.json {pid, pgid, started_at, engine_version}`. `cancel <id>` writes `CANCEL_REQUEST`. The pipeline polls it and aborts with exit 25 and the event `run_cancelled`. The Windows process tree is killed through `taskkill /T /F` by argv. | 11.1 | v0.2 |
| GAP-06 | No liveness: a run with no final state reads as running forever (harnessify-cli-spec.md § Explicitly out of scope). | `owner.json` plus a `heartbeat {at}` event every 60 s while a turn runs. `status` reports `stale` when the pid is gone and there is no final state. | 4.4, 11 | v0.2 |
| GAP-07 | No run listing. osa_status picks only the newest folder by mtime. | `runs --repo-dir D --json` returns `[{runId, startedAt, stage, status, title}]`. | 2 | v0.1 (app scans until then) |
| GAP-08 | Build turns are not in the event log; they are only in `build-turns.json` (backlog J7). There are no reviewer-verdict or continuity events. | `build_turn_started` and `build_turn_ended {phase, part?, slot_index, turn_index, archetype, provider, model, purpose?, state, failure_kind}`, plus `continuity_checked {phase, turn_index, verdict}` and `review_verdict {phase, status, summary}`. | 10.3, 10.6, 10.7 | v0.2 (polling until then) |
| GAP-09 | Agent output is not streamed live; it is read at the end (backlog H1, J9). | Adapters stream and emit `turn_activity {turn, at, kind}` events, rate-limited. | 10.3 | v0.4 |
| GAP-10 | No structured model catalogue. Kiro models and excluded flags appear only as doctor warning strings, and `src` has no credit-multiplier data. | `models --json` returns `[{provider, id, family, creditMultiplier?, flags[], source, testedAt}]`, including `KIRO_EXCLUDED_MODELS`. | 13.3 | v0.3 |
| GAP-11 | No credit usage. Kiro credits are not recorded, and the token cap counts build turns only (backlog Z). | `token_breakdown` adds `credits` per provider and per scope when the provider reports them, or `null`. | 10.9 | v0.3 |
| GAP-12 | No published config schema or validate command. | `config schema --json` returns the JSON Schema generated from the zod schema. `config validate [--file F] --json` returns `{ok, errors[{path, message}]}`, and error messages never include values. | 14.2 | v0.3 |
| GAP-13 | No notifications. Phase 2 of the harnessify CLI spec specifies them. | none required for the app (the app notifies itself); keep the CLI's `notify` config key for terminal users | 12 | n/a |
| GAP-14 | No provider notes (opt-in, caveat). `PROVIDER_NOTES` is only specified. | `providers --json` returns `[{id, optIn, caveat, webSearch}]`. | 13.5-13.7 | v0.3 |
| GAP-15 | No structured list of global memory entries with ids for a single forget. | `memory list --global --json --limit N --after CURSOR`; `memory forget --id ID`. | 16 | v0.4 |
| GAP-16 | No per-part events for the build swarm (SW5 steps 4 to 10 are not built). | `part_started`, `part_ended`, `parts_combined {phase, overlap, merged, conflict}`. | 15 | v0.4 |
| GAP-17 | No machine-readable engine version or compatibility report. | `version --json` returns `{engine, node, schemas:{events, report, config, ledger, handoff}}`. | 1.4 | v0.1 |
| GAP-18 | There is no decisions artifact. Decisions are spread across events, the spec and `resume-state.json`. | `runs/<id>/decisions.md` (or `.json`), written at the spec stage. | 6.3 | v0.4 |
| GAP-19 | A prompt cannot be passed safely when it starts with `-`, is a single word, or is a reserved verb. The Windows command-line limit is about 32,000 characters. | `--prompt-file <path>` (UTF-8), plus `--` to end option parsing. | 8.2 | v0.2 |

**Also noted.** The engine commits `runs/<id>/` into the user's repo (backlog item 7, J5, J6). The app must not assume these files stay in history, and should read them from the working tree.

## 15. Kiroween guidance

Sources: `docs/desktop-app/inputs/kiroween-rules-and-criteria.md` is the authority. `kiroween-grading.md` gives the patterns. The research cross-check could not open `kiroween.devpost.com` or `kiro.dev`, so every Kiro file format below is **as reported, unverified (2 December 2026)**. Check Kiro's own docs before writing hooks.

### 15.1 Minimum to submit

The deadline is **4 December 2026, 2:00 PM PT**. Do these in order:

1. A new public repo with a LICENSE file (MIT or Apache-2.0) that GitHub detects, and `/.kiro` at the root, with nothing under `.kiro` git-ignored.
2. A disclosure of pre-existing work. The OSA engine is prior work. This spec was produced by an OSA run outside Kiro and converted by hand into Kiro's format. Say so plainly; do not present it as Kiro-authored.
3. A working build of the v0.1 read-only viewer, with fixture runs that judges can open with no engine, no Node and no provider account. Include steps for getting past the warning that Windows shows for an unsigned app.
4. A demo video under 3 minutes.
5. A Kiro write-up, `docs/KIRO_USAGE.md`, that answers each Devpost Kiro question.

### 15.2 What raises the score

These points come from the grading patterns:

- **Specs.** Build each roadmap step with Kiro from this spec, and tick tasks in `tasks.md` as commits land.
- **Steering.** Keep steering short and point it at the spec instead of copying it.
- **Hooks.** Add two or three hooks that visibly fire and use valid triggers: run the tailer and sanitiser tests on save, and run the security check on any file that imports `dangerouslySetInnerHTML` or `shell`. Non-standard triggers lower the score.
- **MCP.** Register the engine's own MCP server (`osa mcp`) in `.kiro/settings/mcp.json`, for development use only.
- **Property-based tests.** Write property tests tied to stated invariants, with a "what it caught" log.
- **A dated Kiro log.** Keep a dated log, and make commits that mention Kiro.

Admitting that another tool wrote the Kiro files lowers the score, so say plainly which parts came from OSA.

### 15.3 Category

The suggestion, which is not decided, is **Frankenstein**: it stitches six agent CLIs under one desktop shell.

### 15.4 Demo outline

| Part | Start | Length (s) | What is shown |
|---|---|---|---|
| Problem | 0:00 | 20 | Agent runs are hard to watch and trust from a terminal |
| Open a fixture run | 0:20 | 30 | Run library, stage rail, timeline following the log |
| Research and cross-check | 0:50 | 25 | Verdict "issues", unconfirmed claims, planted instructions removed |
| Spec and gate view | 1:15 | 25 | Risky assumptions, seats, independence note, Kiro caveat |
| Build view | 1:40 | 25 | Turns per seat, suite run, fix turn, reviewer card, DONE line |
| Hostile fixture | 2:05 | 20 | Script, link and bidi attacks are shown as inert text |
| How Kiro built it | 2:25 | 25 | `.kiro` specs and tasks ticked, hooks firing, steering |

The parts total 170 seconds, under 180.

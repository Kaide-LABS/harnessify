# Requirements: Harnessify desktop app

## Introduction

Harnessify is a general-purpose, model-agnostic harness for any goal: you bring your own agent CLIs and API keys. It is the enhanced OSA (One-Shot Anything). One prompt goes through these steps in order:

1. A plan with tagged assumptions (risky, safe, defaulted), then a lock.
2. Research by an agent swarm, with an independent cross-check.
3. A spec written with a swarm of critics.
4. One approval gate.
5. A build by builder and reviewer seats across providers (Claude Code, Codex, OpenCode, Antigravity, Kiro CLI), with a test-suite gate, a single fix turn and a review.

The engine is a Node/TypeScript CLI (`osa` today; the `harnessify` bin is specified but not built) plus an MCP server.

This document specifies a desktop app that sits on that CLI, as the Claude Code and Codex desktop apps sit on theirs. No AI coding assistant sits between the app and the engine. The app issues every command itself.

**Where this comes from.** These requirements convert the output of OSA run `94f78d8c-0aa2-4e3c-9a73-bd16309f69bf` into Kiro's format. That output is `runs/94f78d8c-.../baby-prd.md`, `research/report.md` and `spec/PHASE_1_SPEC.md`, including its "Implications" criteria S1 to S12. They are checked against the engine code at commit `d0ce603` on branch `spec/desktop-app`.

**How status is marked.** Engine behaviour is marked as follows:

- **[engine: exists]**: the behaviour is in the code today.
- **[engine: specified]**: a written spec exists but no code does. This applies to the `harnessify` verbs in `docs/desktop-app/inputs/harnessify-cli-spec.md`.
- **[engine: GAP-nn]**: the CLI must add it. See `design.md` § Engine gaps.

A requirement that depends on a gap is still a requirement for the app. Its task in `tasks.md` is blocked until that gap is closed.

## Glossary

- **Engine**: the OSA/Harnessify CLI, `dist/cli/main.js`, run on the user's own Node.js 22 or newer.
- **Run**: one pass of the flow, identified by a UUID run id.
- **Engine state folder**: `<repo>/.osa/runs/<id>/`. It is git-ignored and holds `events.jsonl`, `measurements.json`, `prd.lock.json`, `spec-gate.json`, `resume-state.json`, `progress.json`, `build-turns.json`, `suite-runs.json`, `parts.json`, `handoff/`, and the MCP-path files `mcp-result.json` and `mcp-gate.json`.
- **Artifact folder**: `<repo>/runs/<id>/`. It is committed by the engine and holds `baby-prd.md`, `research/`, `spec/`, `spec-swarm/`, `step14/`, `application/` and `summary.md`.
- **Event log**: `.osa/runs/<id>/events.jsonl`. It is append-only, and each line is `{schema_version, at, run_id, event, data}`.
- **Seat**: a provider plus model pair that holds a role. `providers.pair` and `providers.seatModels` set seat 0 and seat 1.
- **Pool**: up to three providers that may work at the same time (`providers.pool`).
- **Approval gate**: the single point after the spec where risky assumptions are accepted or corrected and the seats may be changed before the build.
- **Untrusted text**: any string that comes from the engine, a provider, a fetched page or a run folder.
- **Fixture run**: a run folder committed to the app repo for tests and the demo. It holds no credentials.

## Requirements

### Requirement 1: Engine discovery and compatibility

**User Story:** As a user, I want the app to find my installed engine and tell me if it can work with it, so that I never get a broken screen with no explanation.

#### Acceptance Criteria

1. WHEN the app starts, THE SYSTEM SHALL find the engine from a configured path. If no path is configured, it SHALL look for `osa` or `harnessify` on the system PATH and resolve it to the `node` executable plus the CLI's JavaScript entry, never the Windows `.cmd` shim.
2. WHEN the engine is found, THE SYSTEM SHALL run `--version` and check that Node.js is version 22 or newer. If either check fails, THE SYSTEM SHALL show the exact reason and the fix.
3. IF no engine or no Node.js 22 is found, THEN THE SYSTEM SHALL still open run folders read-only (Requirements 2 to 6). It SHALL disable each start, approve, cancel, resume and doctor control, and show a message naming the missing piece.
4. WHEN the engine reports a machine-readable compatibility record [engine: GAP-17], THE SYSTEM SHALL compare the `schema_version` of events, the run report and the config with the versions the app supports. On a mismatch it SHALL show a warning and keep the read-only views working.
5. THE SYSTEM SHALL never bundle or modify the engine. It SHALL run whatever engine the configured path points to.

### Requirement 2: Run library

**User Story:** As a user, I want to see every run in the project folders I choose, so that I can find past and live runs quickly.

#### Acceptance Criteria

1. WHEN the user adds a project folder, THE SYSTEM SHALL list the runs found under `<folder>/.osa/runs/*/` and `<folder>/runs/*/`, keyed by run id. The engine has no list command, so the app scans the folders itself [engine: GAP-07].
2. THE SYSTEM SHALL show each run's id, its start time (the first event's `at`), its last stage, its status (Requirement 4) and the first line of its prompt or PRD title, read from `runs/<id>/baby-prd.md`.
3. WHEN listing runs, THE SYSTEM SHALL NOT parse full event logs. It SHALL read only the first and last lines of each log and the small state files.
4. WHEN a folder holds 200 runs, THE SYSTEM SHALL list them without the window becoming unresponsive. Input SHALL be answered within one second.
5. THE SYSTEM SHALL list runs whose status is running first.
6. IF a run folder is incomplete or a file in it does not parse, THEN THE SYSTEM SHALL show the run with a visible "unreadable: <file>" note and SHALL NOT crash.

### Requirement 3: Event timeline

**User Story:** As a user, I want to see every event of a run as it happens, so that I know what the engine is doing.

#### Acceptance Criteria

1. WHEN a run is opened, THE SYSTEM SHALL read `.osa/runs/<id>/events.jsonl` from the start. It SHALL then follow the file by byte offset, using a file watcher plus a polling fallback no faster than every 250 ms [engine: exists].
2. WHILE following the log, THE SYSTEM SHALL decode UTF-8 as a stream and hold a partial last line until its newline arrives. It SHALL also strip a trailing CR.
3. IF a line does not parse as JSON, THEN THE SYSTEM SHALL show a visible warning row and continue.
4. IF the file shrinks below the saved offset, THEN THE SYSTEM SHALL show a warning and re-read the file from the start. It SHALL never write to the file.
5. WHEN an event name is not known to the app, THE SYSTEM SHALL show it in a generic row (time, name, a short summary of its data) and SHALL NOT break the view.
6. WHEN a run has 100,000 events (about 50 MB), THE SYSTEM SHALL open and scroll it with input answered within one second. To do this it SHALL parse the log incrementally and render it in a windowed list.
7. THE SYSTEM SHALL show the event time in the user's local time zone, with the UTC value on hover or focus.

### Requirement 4: Run status and the DONE or FAILED summary

**User Story:** As a user, I want one clear line that says whether a run finished, failed or was cancelled, so that I know the result without reading logs.

#### Acceptance Criteria

1. WHEN the engine provides `harnessify status <id> --json` [engine: specified, GAP-01], THE SYSTEM SHALL use its snapshot as the status. The snapshot fields are runId, folder, status, stage, eventCount, lastEventType and verification.
2. UNTIL GAP-01 and GAP-02 are closed, THE SYSTEM SHALL derive the status from these files, in this order:
   - `mcp-result.json` (`report`, `error`, `cancelled`, `abandoned`)
   - the stored run report (GAP-02)
   - `progress.json`
   - the last event

   It SHALL label the result "derived by the app".
3. WHEN a run ends, THE SYSTEM SHALL show one summary line: `DONE` or `FAILED`, the run id, tests, typecheck, the review verdict and the folder. A cancelled run SHALL show `FAILED` with the word "cancelled". This matches the final line in `harnessify-cli-spec.md` § Behaviour.
4. WHILE a run has no final state and its event log has not grown for longer than `providers.turnStallMs` (default 600,000 ms), THE SYSTEM SHALL show "no recent activity (app estimate)". This SHALL never be shown as an engine status [engine: GAP-06].
5. THE SYSTEM SHALL show the engine's exit code and its name, using the exit code table in `src/domain/errors.ts`. For example, 19 is PRD_LOCK_REFUSED and 25 is RUN_CANCELLED.
6. WHEN a fixture run has no final state, THE SYSTEM SHALL show it as running with the no-activity estimate, never as completed or failed.

### Requirement 5: Plan and assumptions

**User Story:** As a user, I want to read the plan and see which assumptions are risky, so that I can judge them before anything is built.

#### Acceptance Criteria

1. WHEN a run has `runs/<id>/baby-prd.md`, THE SYSTEM SHALL render it as sanitised Markdown (Requirement 7). The TL;DR, scope, acceptance criteria and research plan sections SHALL be reachable from an outline.
2. THE SYSTEM SHALL list every assumption with its tag (risky, safe, defaulted). Risky assumptions come first and are marked by text, not only by colour.
3. WHEN the PRD is locked, THE SYSTEM SHALL show the lock state and the hash. These come from `prd.lock.json` and the `prd_locked` event (`sha256`, `unattended`).
4. WHEN the spec adds assumptions (`spec_assumption` events, and the "Spec assumptions" section of `spec/PHASE_N_SPEC.md`), THE SYSTEM SHALL list them separately from the plan assumptions.
5. WHEN `assumption_accepted` or `assumption_corrected` events exist, THE SYSTEM SHALL show which assumptions were accepted or corrected, and the correction text.

### Requirement 6: Artifacts

**User Story:** As a user, I want to open everything a run produced, so that I can check the research, the spec and the build evidence.

#### Acceptance Criteria

1. THE SYSTEM SHALL show the research report (`runs/<id>/research/report.md`). The cross-check verdict SHALL be pinned at the top. It comes from the `research_crosscheck` event (`verdict`, `claimsChecked`, `unsupported`, `contradicted`, `unverifiable`, `plantedInstructions`) and the report's "Independent check" section. The list of claims that were not confirmed SHALL be shown.
2. THE SYSTEM SHALL show the spec (`runs/<id>/spec/context.md` and `PHASE_N_SPEC.md`) and the critic notes (`runs/<id>/spec-swarm/`). Critic notes SHALL be labelled as outside the approved spec hash.
3. THE SYSTEM SHALL show the decisions of a run: the architecture decision (`spec_assumption` events that start "Architecture decision"), the lateral architecture result (`lateral_arch_done`), the implication review (`implication_done` and the spec's "Implications" section), and `resume-state.json`. There is no separate decisions file, so the app SHALL label this view "collected by the app" [engine: GAP-18].
4. THE SYSTEM SHALL show the handoff records (`.osa/runs/<id>/handoff/<phase>/NNN-<role>-<provider>.json`) as structured cards. Each card shows role, provider, model tier, status, work done, next steps, open questions and halt. A card SHALL never show raw JSON by default.
5. THE SYSTEM SHALL show the step 14 notes (`runs/<id>/step14/executor-context.md`, `phase-N-handoff.md`, `phase-N-summary.md`).
6. THE SYSTEM SHALL show diffs for a turn or a phase. It SHALL compute them by running `git diff` with an argument array, no shell, between the `head_before` and `head_after` or `commits` recorded in `build-turns.json`. The engine stores no diffs.
7. THE SYSTEM SHALL show the evidence: `runs/<id>/application/report.md` and `evidence.json`, plus the output of `osa evidence --repo-dir <dir> --run-id <id> --json`.
8. WHEN the app opens a file named by engine data, THE SYSTEM SHALL resolve its real path, following symbolic links and relative segments. It SHALL refuse the file unless the real path lies inside that run's artifact or engine state folder.
9. THE SYSTEM SHALL cap the size of an opened artifact at 5 MB. A larger artifact SHALL show a "show more" or "open as text file" control. The app SHALL never execute an artifact or open it with the system handler.

### Requirement 7: Safe rendering of untrusted text

**User Story:** As a user, I want text from models and web pages to be shown safely, so that a hostile run folder cannot run code, leak data or trick me.

#### Acceptance Criteria

1. THE SYSTEM SHALL treat every string from the engine, a provider or a run folder as untrusted data. This includes model output, research text, diffs, logs, Markdown, warnings, notification text, file paths, provider names, model names and config values.
2. THE SYSTEM SHALL render untrusted text as text nodes by default. It SHALL never insert raw HTML from engine data.
3. WHEN Markdown is rendered, THE SYSTEM SHALL escape raw HTML and pass the output through DOMPurify 3.x with the HTML-only profile, with style and form elements forbidden, as the last step. It SHALL not modify the output afterwards. It SHALL show Markdown images as their address in text and SHALL NOT fetch them.
4. THE SYSTEM SHALL load its UI from a custom app protocol, with a content security policy that allows no remote origin and no inline or evaluated script.
5. THE SYSTEM SHALL run the renderer with context isolation on, the sandbox on and Node integration off. It SHALL expose one narrowly typed preload method per action, and check the sender and validate the arguments of every IPC message in the main process.
6. WHEN the user clicks a link in untrusted content, THE SYSTEM SHALL show the full address as text. After the user confirms, it SHALL open only `https` addresses in the system browser. All in-app navigation and new windows SHALL be denied.
7. WHEN logs or CLI output contain terminal control sequences, THE SYSTEM SHALL map colour codes to style classes at most and strip every other sequence. This covers hyperlink (OSC 8) and clipboard (OSC 52) sequences. Addresses in logs SHALL NOT be turned into links.
8. WHEN text contains bidirectional-override or invisible characters, THE SYSTEM SHALL show them as visible tokens, with a banner.
9. THE SYSTEM SHALL place trusted controls (approve, cancel, status, seat selectors) outside every scrolling region that holds untrusted content.
10. WHEN the hostile fixture run is opened, THE SYSTEM SHALL execute no script, make no network request, leave the clipboard unchanged, perform no navigation, and show the hidden characters. The fixture contains a script element, an image with an error handler, a remote image, a `javascript:` link, OSC 8 and OSC 52 sequences, a right-to-left override, an artifact path outside the run folder and a symbolic link.
11. THE SYSTEM SHALL NOT detect or redact secrets inside engine output. "Never shows secrets" applies to the config editor (Requirement 14). The app's own log files SHALL never copy prompt text, engine output bodies or environment variables.

### Requirement 8: Starting a run

**User Story:** As a user, I want to start a run from a prompt and files, so that I do not need a terminal.

#### Acceptance Criteria

1. WHEN the user starts a run, THE SYSTEM SHALL spawn the engine with an argument array and no shell: `<node> <entry> "<prompt>" --repo-dir <dir> [--file <path>]... [--level light|full] [--spec-only | --stop-after-spec] --json`. These are flags of `parsePromptArgs` in `src/cli/main.ts` [engine: exists].
2. IF the prompt starts with `-`, is a single word without spaces, or its first word is `watch`, `status`, `resume` or `cancel`, THEN THE SYSTEM SHALL NOT launch it unchanged. It SHALL use the engine's prompt-file input [engine: GAP-19] or refuse with a message until that exists.
3. THE SYSTEM SHALL NOT pass `--yes` or `--accept-risky` by default, from a remembered setting, or as the Accept action at the gate.
4. WHERE the user explicitly turns on "run unattended (accept risky assumptions I have not seen)" for one run, THE SYSTEM SHALL pass `--yes --accept-risky` for that run only. It SHALL label the run "unattended" everywhere it is shown.
5. WHEN attached files are chosen, THE SYSTEM SHALL pass each one as its own `--file` argument. It SHALL show a count and total size before starting. The MCP limits are 20 files and 40,000 prompt characters; the app SHALL warn above them.
6. IF the engine exits before writing a run id, THEN THE SYSTEM SHALL show the exit code, its name and the stderr text, as untrusted text.
7. WHEN the repo-wide lock `.osa/run.lock` is held (exit 8, LOCK_HELD), THE SYSTEM SHALL say that another run is active in that folder and link to it if it is known.
8. WHEN a run with default options reaches the approval gate, THE SYSTEM SHALL stop there and SHALL NOT build.

### Requirement 9: Approval gate

**User Story:** As a user, I want one place where I accept or correct risky assumptions and choose the builder and reviewer models, so that nothing is built on terms I did not approve.

#### Acceptance Criteria

1. THE SYSTEM SHALL present exactly one approval gate per run, after the spec is written and before any build turn.
2. WHEN a run is waiting at the gate, THE SYSTEM SHALL show the TL;DR, the spec hash, the risky plan assumptions, the risky spec assumptions and the seats a build would use now. This data comes from `harnessify gate <id> --json` [engine: GAP-04]. Today the same data comes from the MCP `osa_status` tool and the files `mcp-gate.json`, `spec-gate.json` and `resume-state.json`.
3. WHEN the user accepts a risky assumption, THE SYSTEM SHALL record the acceptance by its 1-based number or exact text, and send it with the approval [engine: GAP-04; the MCP equivalent is `osa_build.accepted_assumptions`].
4. WHEN the user corrects a risky assumption, THE SYSTEM SHALL send `{target, correction}` with the approval [engine: GAP-04; the MCP equivalent is `osa_build.assumption_corrections`]. After the engine writes `assumption_corrected`, the app SHALL show the correction.
5. THE SYSTEM SHALL require every risky assumption, from the plan and from the spec, to be accepted or corrected before Approve is enabled.
6. WHEN the user changes the builder or reviewer seat or model at the gate, THE SYSTEM SHALL write the change to `providers.pair` and `providers.seatModels`, or `roles`, in `osa.config.json` through the config editor (Requirement 14). It SHALL then approve. The engine re-reads seats when a run is carried on from the gate and emits `seats_resolved` with `reseated`, `previous` and `now` [engine: exists, commit c822c2f].
7. IF the engine refuses the approval because the seats changed while the run is parked (SEATS_CHANGED_AT_GATE), THEN THE SYSTEM SHALL explain the refusal and offer "cancel the gate, then approve again".
8. WHEN the user approves, THE SYSTEM SHALL send the spec hash it showed. IF the engine reports a different hash, THEN THE SYSTEM SHALL refuse to approve and reload the gate.
9. WHEN the user declines, THE SYSTEM SHALL send the engine's cancel decision. The run SHALL stay resumable from its saved spec.

### Requirement 10: Live progress tracking

**User Story:** As a user, I want to watch every stage as it runs, so that I can see progress, problems and cost.

#### Acceptance Criteria

1. THE SYSTEM SHALL show research items per provider from `research_item_done` (`slug`, `status`, `provider`, `attempts`, `uncertain`), `research_validated`, `research_routed` and `research_swarm`, grouped by provider.
2. THE SYSTEM SHALL show spec critics from `spec_swarm_started`, `spec_critic_done`, `spec_swarm_merged` and `spec_swarm_skipped`. WHEN the swarm is skipped because no pool is set, THE SYSTEM SHALL say so.
3. THE SYSTEM SHALL show build turns per seat and phase from `build-turns.json`: phase, part, slot, archetype, provider, model, state, purpose, start and end. WHEN turn events exist [engine: GAP-08], THE SYSTEM SHALL use them instead of polling the ledger.
4. THE SYSTEM SHALL show suite runs from `test_suite_run` (`kind`, `phase`, `result`, `duration_ms`) and `suite-runs.json`, with a link to `suite-output/<id>.log` rendered as untrusted text.
5. THE SYSTEM SHALL show the single fix turn: the ledger entry with `purpose: "fix"`, labelled "fix turn (1 of 1)".
6. THE SYSTEM SHALL show reviewer verdicts from the reviewer handoff record (`status`, `work_done`, `open_questions`) and the run report `review` field. A structured verdict event is GAP-08.
7. THE SYSTEM SHALL show continuity checks. WHEN a continuity verdict event exists [engine: GAP-08], it SHALL show CONTINUED or the failure. Until then it SHALL show only failures, from exit code 6 (CONTINUITY_FAILED) and the run report.
8. THE SYSTEM SHALL show warnings from `config_loaded.warnings`, `seats_resolved.notes`, `injection_flagged`, `http_rate_limited` and the run report `warnings`, de-duplicated with a count.
9. THE SYSTEM SHALL show token usage from `token_breakdown` and `measurements.json`. It SHALL show Kiro credit usage WHEN the engine records it [engine: GAP-11]. Until then it SHALL show "credits: not recorded by the engine".
10. THE SYSTEM SHALL raise notifications according to Requirement 12.
11. WHEN the run ends, THE SYSTEM SHALL show the DONE or FAILED summary (Requirement 4.3).
12. THE SYSTEM SHALL show the stage rail: intake, lock, research, spec, gate, build, verify, done. It SHALL use `progress_marked`, `prd_locked`, `spec_written`, `build_started` and `step14_done`, and mark the current stage by text and shape.

### Requirement 11: Cancel, carry on and resume

**User Story:** As a user, I want to stop a run, leave it running when I close the window, and resume it later, so that I stay in control of time and cost.

#### Acceptance Criteria

1. WHEN the user cancels a running run, THE SYSTEM SHALL issue the engine's cancel command [engine: specified `harnessify cancel <id>`, GAP-01 and GAP-05]. It SHALL show "cancel requested" until the engine reports cancelled.
2. THE SYSTEM SHALL NOT kill engine processes itself in normal use, and SHALL NOT edit run files to force a state.
3. WHEN the user closes the last window while a run the app started is live, THE SYSTEM SHALL show a notice that the run continues and keeps using provider usage, with the choices Cancel run and Keep running.
4. WHEN the app starts again, THE SYSTEM SHALL re-attach to live runs from their run files and continue following their event logs.
5. WHEN the user resumes a failed or cancelled run, THE SYSTEM SHALL issue `harnessify resume <id>` [engine: specified, GAP-01]. IF the run is not failed or cancelled, THEN THE SYSTEM SHALL disable Resume and give the reason.
6. WHEN a resume is refused (`build_resume_refused`), THE SYSTEM SHALL show the engine's reason. WHEN the engine needs a cut-off commit to be accepted, it SHALL show the commit and ask before passing it.
7. WHEN a run is paused after a phase (`build_paused`), THE SYSTEM SHALL show "paused after phase N of M" with a Carry on control that resumes it.

### Requirement 12: Notifications

**User Story:** As a user, I want an optional desktop notification when a run ends or needs me, so that I can work on something else.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep notifications off by default, with a setting to turn them on.
2. WHERE notifications are on, WHEN a run ends or reaches the approval gate, THE SYSTEM SHALL show one operating-system notification. The title SHALL be fixed text: "Run completed", "Run failed", "Run cancelled" or "Approval needed". The body SHALL hold the validated run id and the verification values.
3. THE SYSTEM SHALL never put prompt text, model output or reviewer verdict text in a notification.
4. WHEN the user activates a notification, THE SYSTEM SHALL open that run.

### Requirement 13: Providers and models

**User Story:** As a user, I want to see which providers and models I can use, whether I am signed in, and what each one costs, so that I can choose seats with confidence.

#### Acceptance Criteria

1. WHEN the user opens Providers, THE SYSTEM SHALL run `doctor --providers --json`, and `--live` only on request. For each of `claude-code`, `codex-cli`, `opencode-cli`, `antigravity-cli`, `copilot-cli` and `kiro-cli`, it SHALL show the version, whether that version is in range, and the auth state [engine: exists].
2. THE SYSTEM SHALL show the sign-in state exactly as doctor reports it. An UNKNOWN state SHALL read "could not confirm", never "not signed in". THE SYSTEM SHALL never offer a login form or store provider credentials. It SHALL tell the user to sign in with the provider's own CLI.
3. THE SYSTEM SHALL show model lists per provider, with credit multipliers and flags (for example "Kiro Excluded Model" and the indemnity warning for `kimi-k3`), WHEN the engine provides a structured catalogue [engine: GAP-10]. Until then it SHALL show the free-text model warnings from doctor, labelled as such.
4. THE SYSTEM SHALL show independence notes: the `review_independence` level (same-model, different-class and so on) and the `seats_resolved.notes` text, for every role pair.
5. THE SYSTEM SHALL mark opt-in providers. Kiro CLI SHALL be opt-in, and enabling it SHALL require an explicit acknowledgement next to the control.
6. WHEN `kiro-cli` is in any seat or pool entry, THE SYSTEM SHALL show this text verbatim: "Kiro's pricing page says third-party automation harnesses that route requests outside Kiro's native interfaces are not permitted. Confirm Kiro's terms before relying on it." It SHALL be followed by "This wording is unverified against Kiro's own pages (2 December 2026)."
7. THE SYSTEM SHALL say that research needs a web-search-capable provider on one of the two seats, and SHALL warn when only Kiro seats are chosen for a run that still needs research.

### Requirement 14: Config editor, seats and pool

**User Story:** As a user, I want to edit my configuration with validation, without ever seeing a secret, so that I cannot break a run or leak a key.

#### Acceptance Criteria

1. THE SYSTEM SHALL edit `<repo>/osa.config.json`. This is the only config file the engine reads; there is no global config file.
2. WHEN the user saves, THE SYSTEM SHALL validate the whole file. It SHALL use `osa config validate --json` [engine: GAP-12] when that exists, and otherwise a JSON Schema shipped with the app and generated from `src/domain/osa-config.ts`. An invalid config SHALL never be written.
3. WHEN validation fails, THE SYSTEM SHALL name the field and the problem, and SHALL never echo a secret value.
4. THE SYSTEM SHALL preserve keys it does not recognise unchanged on save. It SHALL NOT display their values.
5. IF the file changed on disk since it was loaded, THEN THE SYSTEM SHALL refuse to save and offer to reload.
6. THE SYSTEM SHALL save by writing a temporary file in the same folder and renaming it over the original.
7. THE SYSTEM SHALL provide a seat and pool editor for:
   - `providers.pair` and `providers.seatModels`
   - `providers.pool` (1 to 3 entries, `maxConcurrent` 1 to 4, which must include both pair providers)
   - `providers.fallback` and `providers.independence`
   - `roles`
8. THE SYSTEM SHALL show a secret as "Set" or "Not set" only, with Replace and Clear actions. A secret is a value read from `OSA_GITHUB_TOKEN`, `GITHUB_TOKEN`, `S2_API_KEY`, `OPENALEX_API_KEY` or the variable named by `index.semantic.apiKeyEnv`. The field SHALL never be pre-filled, SHALL have no reveal toggle, and SHALL never show a length or trailing characters.
9. WHEN the user replaces a secret, THE SYSTEM SHALL store it encrypted with the operating-system store (Electron `safeStorage`: DPAPI on Windows, Keychain on macOS, libsecret or kwallet on Linux). It SHALL inject it only as an environment variable into the engine processes the app spawns. IF no operating-system store is available, THEN THE SYSTEM SHALL refuse to store the secret and SHALL never fall back to plain text.
10. THE SYSTEM SHALL never write a secret into `osa.config.json` and SHALL never expose a "read secret" call to the renderer.

### Requirement 15: Parallel build swarm views

**User Story:** As a user, I want to see parts of a phase built at the same time, so that I understand a swarm build and where it stopped.

#### Acceptance Criteria

1. WHEN `.osa/runs/<id>/parts.json` exists, THE SYSTEM SHALL show one lane per part (`p<phase>-<letter>`), with its worktree branch, its turns from `build-turns.json` (filtered by `part`), and its state.
2. THE SYSTEM SHALL show the combine step: the overlap check, the merge, the combine record (`.osa/runs/<id>/combine/phase-<N>.json`), the single suite run and the single review.
3. WHEN a phase was built sequentially because a precondition failed, THE SYSTEM SHALL show the engine's warning reason.
4. THE SYSTEM SHALL label the build swarm "in progress, off by default" while `build.parallel.enabled` only adds a warning in the engine (SW5 plan).
5. WHEN per-part events exist [engine: GAP-16], THE SYSTEM SHALL use them instead of polling.

### Requirement 16: Project and global memory

**User Story:** As a user, I want to view and manage what the harness remembers, so that I can correct or remove it.

#### Acceptance Criteria

1. THE SYSTEM SHALL show project memory from `osa memory --repo-dir <dir> --json`. The files behind it are `.osa/memory/{decisions,conventions,failures,preferences}.md`.
2. THE SYSTEM SHALL search memory with `osa memory search <q> [--project <name>] [--limit 1..100] --json` and show global memory, which is stored in `~/.osa/memory.db` or at `OSA_MEMORY_DB`.
3. WHEN the user saves a memory, THE SYSTEM SHALL issue `osa memory save <text> [--project <name>] [--kind fact|decision|note]`.
4. WHEN the user forgets memory, THE SYSTEM SHALL issue `osa memory forget --project <name>` or `osa memory forget --all`, only after a confirmation that names what will be removed.
5. THE SYSTEM SHALL show `memory_written` and `global_memory_written` counts on the run that wrote them.

### Requirement 17: Planned backlog features

**User Story:** As a user, I want to see which bigger features exist and which are only planned, so that I am not misled.

#### Acceptance Criteria

1. THE SYSTEM SHALL show a Roadmap page that lists the model router, context layer, harness network, one specialty per harness, skills and plugins, and teams. Each SHALL be marked with exactly one of existing, in progress or planned, plus its backlog source, as in `design.md` § Backlog features.
2. THE SYSTEM SHALL NOT show a control for a feature marked planned.
3. WHEN a backlog feature's status changes in a new app release, THE SYSTEM SHALL show the new status and source.

### Requirement 18: Packaging, signing and auto-update

**User Story:** As a user, I want to install and update the app safely on Windows first, and also on macOS and Linux.

#### Acceptance Criteria

1. THE SYSTEM SHALL ship the following installers:
   - Windows: a per-user NSIS installer for x64 and arm64.
   - macOS: a DMG plus a ZIP.
   - Linux: an AppImage plus a .deb.

   All are built with electron-builder 26.x.
2. THE SYSTEM SHALL enable these Electron fuses: RunAsNode off, EnableNodeOptionsEnvironmentVariable off, EnableNodeCliInspectArguments off, OnlyLoadAppFromAsar on, EnableEmbeddedAsarIntegrityValidation on, GrantFileProtocolExtraPrivileges off.
3. WHEN the update check is on, THE SYSTEM SHALL make only a manifest request to the app's public GitHub Releases. It SHALL download an installer only after the user agrees.
4. THE SYSTEM SHALL disclose the on-launch update check at first run, and SHALL let the user turn it off and use "Check for updates" instead.
5. IF the running build is unsigned, or the update is not signed by the same publisher, THEN THE SYSTEM SHALL NOT install the update in-app. It SHALL offer "open the release page" instead.
6. WHILE a run the app started is live, THE SYSTEM SHALL warn before installing an update.
7. THE SYSTEM SHALL publish SHA-256 checksums and build attestations for every release asset.

### Requirement 19: Privacy and telemetry

**User Story:** As a user, I want the app to send nothing about me by default.

#### Acceptance Criteria

1. THE SYSTEM SHALL keep telemetry off by default. It SHALL include no analytics library, no crash upload, and no remote fonts or scripts.
2. THE SYSTEM SHALL make only these network calls: the update manifest and the download (Requirement 18), and links the user confirmed in the system browser.
3. THE SYSTEM SHALL state in Settings that provider CLIs and the engine have their own network and telemetry behaviour, which the app does not control.

### Requirement 20: Accessibility

**User Story:** As a user who relies on a keyboard or a screen reader, I want to use every feature.

#### Acceptance Criteria

1. THE SYSTEM SHALL meet WCAG 2.2 Level AA, as read for desktop software through WCAG2ICT, using WAI-ARIA 1.2 roles and native elements first.
2. THE SYSTEM SHALL announce phase changes, verdicts and the DONE summary through one persistent polite `role=status` region. It SHALL use `role=alert` only for FAILED, the gate becoming ready and blocking warnings.
3. THE SYSTEM SHALL render the event log as an append-only `role=log` region, with Pause, Resume and Jump to latest controls. Counters and timers SHALL NOT be in a live region.
4. THE SYSTEM SHALL make every action reachable by keyboard, with visible focus that is never fully covered. It SHALL use no single-key shortcuts unless they can be remapped, and no drag-only actions.
5. THE SYSTEM SHALL make targets at least 24 by 24 CSS pixels and SHALL never show status by colour alone. Text contrast SHALL be at least 4.5:1 and control contrast at least 3:1.
6. THE SYSTEM SHALL honour Windows contrast themes (`forced-colors`) and reduced motion (`prefers-reduced-motion`).
7. THE SYSTEM SHALL present the run navigator as an ARIA tree with the full arrow-key set, and the timeline as a list or table.

### Requirement 21: Repository and Kiro workflow

**User Story:** As the team, we want the app repository to show real Kiro use and meet the Kiroween rules, so that the entry is eligible and scores well.

#### Acceptance Criteria

1. THE SYSTEM's repository SHALL be public, SHALL have an open-source licence file that GitHub detects, and SHALL have `/.kiro` at its root, with no `.kiro` path git-ignored.
2. THE SYSTEM's repository SHALL disclose pre-existing work: the OSA engine, and the fact that this spec was produced by an OSA run outside Kiro and converted by hand.
3. THE SYSTEM's repository SHALL contain fixture runs, including the hostile fixture of Requirement 7.10. Judges SHALL be able to open them with no engine, no Node and no provider account.
4. THE SYSTEM's demo SHALL be under three minutes and SHALL show only behaviour that works in that judge setup.
5. THE SYSTEM's demo and submission SHALL NOT show Harnessify driving Kiro CLI as a provider unless Kiro's terms have been confirmed.

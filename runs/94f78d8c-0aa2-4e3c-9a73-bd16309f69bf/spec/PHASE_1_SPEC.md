# Phase 1: The Harnessify desktop app spec

## Goal
Produce `docs/desktop-app/harnessify-desktop-spec.md`: a product and engineering spec a teammate engineer can build the Harnessify desktop app from. It covers every screen, decides the stack and the engine connection, lists what the engine cannot yet do, sets a five-step roadmap and gives Kiroween guidance. This phase completes the whole request.

## Scope
- Create and commit exactly one file: `docs/desktop-app/harnessify-desktop-spec.md`.
- Read (never change) the seven files in `docs/desktop-app/inputs/`. Engine source under `src/` and `README.md` may be read to understand, but see rule R3.
- No other tracked file is added or changed, including notes and scratch files.

## Rules that apply to both parts

**R1. Fixed outline.** The file has one H1 (`# Harnessify desktop app: product and engineering spec`) and these H2 headings, in this order, with exactly this text:

```
## Table of contents
## How to read this spec
## Product framing
## Glossary
## Engine primer
## Desktop stack
## Engine connection
## App shell and navigation
## Starting a run from a prompt and files
## Plan and assumptions
## Approval gate
## Live progress tracking
## Cancel carry on and resume
## Parallel build swarm views
## Providers and models
## Artifacts
## Project and global memory
## Config editor
## Planned backlog features
## Safe rendering of untrusted text
## Packaging
## Signing
## Auto-update
## Telemetry
## Accessibility
## Engine gaps
## Roadmap
## Kiroween guidance
## Out of scope
## Open questions and unverified claims
## References
```
H3 and H4 may be added freely. Headings use letters, digits, spaces and hyphens only. Heading levels are never skipped. The table of contents links to every H2 with a GitHub-style anchor (lower case, spaces to hyphens).

**R2. Citation tag.** Every engine statement (sentence, bullet or table row) ends with:
```
[source: <input file name> § <heading text copied from that file>]
```
Several sources are separated by `; ` inside one tag. The cited heading must contain text that supports the statement. A statement that combines a cited fact with an inference labels the inference "(inference)".

**R3. Nothing invented (AC19).** A command, flag, file, field or event is described as existing only if an input file says so. Names seen only in engine source are not used in the body; they go in the engine-gaps list as "observed in source, not stated in an attached document". Where source and an input file disagree, record both in "Open questions and unverified claims" and do not pick.

**R4. Engine gap record.** The "Engine gaps" section holds one table:
```
| ID | What is missing | App feature it blocks | Roadmap step affected | Evidence (where the inputs stop) | App behaviour until it exists |
```
IDs are `GAP-01`, `GAP-02`, ... and never reused. "Roadmap step affected" is one of `Step 1` to `Step 5`. Every `GAP-nn` used in the body exists in the table, and every row is referenced at least once in the body.

**R5. Status words.** External facts not confirmed by the research carry "unverified (2 December 2026)". The words existing, in progress and planned are used as backlog status only in the "Planned backlog features" table.

**R6. No near-code.** The desktop spec gives screens, states, data sources, error cases and rules. It may name libraries, settings and versions. It contains no function bodies and no file-by-file layout.

**R7. Verified anchors.** These were checked in the input files and may be used as starting points; re-read each before citing it.

| Fact | Where |
|---|---|
| `watch`, `status`, `resume`, `cancel` verbs; `--json` for watch and status; `--notify` for watch | harnessify-cli-spec.md § Behaviour; § Phase 2: control and notification |
| Final line `DONE <runId> \| tests: ... \| typecheck: ... \| review: ... \| folder: ...`, or `FAILED` for failed and cancelled | harnessify-cli-spec.md § Behaviour |
| `watch --json` waits for the end and prints one object (runId, status, verification, folder, eventCount); it does not stream | harnessify-cli-spec.md § Behaviour; § Spec assumptions |
| Snapshot fields: runId, folder, status, stage, eventCount, lastEventType, verification (tests, typecheck, reviewVerdict) | harnessify-cli-spec.md § Interfaces (declarations only) |
| Status values running, completed, failed, cancelled; precedence rules | harnessify-cli-spec.md § Run status precedence |
| Exit codes 0, 1, 2; failed, cancelled and unknown run all exit 1 | harnessify-cli-spec.md § Spec assumptions; § Noted, no action |
| Logical run files EVENT_LOG, FINAL_STATE, VERIFICATION; cancel request CANCEL_REQUEST; runs under `runs/<id>` | harnessify-cli-spec.md § Logical run files; § Spec assumptions; § Edge cases and tests |
| A run with no final state is treated as running forever; no liveness check | harnessify-cli-spec.md § Explicitly out of scope |
| Start-of-run summary on stderr: `Plan: <n> seats`, one line per seat, opt-in and note lines | harnessify-cli-spec.md § Behaviour (Part B) |
| Notification titles and body; config key `notify` (boolean, default false) | harnessify-cli-spec.md § Behaviour (Phase 2) |
| Existing flow and flags (`--yes`, `--accept-risky`, `--spec-only`, `--level`) and other commands (doctor, index, search, memory, run, drive, evidence, mcp, setup) | osa-backlog.md § II. Harnessify CLI |
| Risky spec assumptions must be accepted before the build | osa-backlog.md § CC. Approval gap found while checking SW4 |
| Kiro models and credit multipliers seen on one login; "Kiro Excluded Model" flag; open terms question | osa-backlog.md § HH. Kiro as an OSA provider |
| Model router: design only, not scheduled | osa-backlog.md § BB, § BB2, § BB3 |
| Context layer: parked, then basic version brainstormed, not being built | osa-backlog.md § W, § DD, § DD2, § DD3 |
| Harness network: idea, not scheduled | osa-backlog.md § R, § S |
| "v1 does one specialty per harness" | harnessify-v1.md § Not in v1 |
| Code-running pieces (skills, plugins, hooks, MCP servers) stay off until a sandbox exists | osa-backlog.md § FF. Shortlist and decisions |
| Kiroween: licence file visible in About; `/.kiro` at root and not git-ignored; video under three minutes; new projects only with disclosure; Stage One pass/fail then equally weighted criteria | kiroween-rules-and-criteria.md (find the exact headings) |
| Other-tool authorship of Kiro files lowers the score; non-standard hook triggers lower it | kiroween-grading.md § 1. How the grading was done, and its limits |

**R8. Checks instead of tests.** This phase changes no code, so no project test applies and the project test suite must not be run by agents (OSA runs it once per code state). Each part runs the document checks listed for it, by reading and searching, and commits no checker.

**R9. Commits.** Each part ends with at least one commit that changes the spec file. Commit messages say what was written and list any difference found between source and input files.

---

## Part A (first agent)

### Files
- Create `docs/desktop-app/harnessify-desktop-spec.md`.

### Content and behaviour

Create all 31 H2 headings from R1. Write the sections below in full. Under each heading that Part B owns (Safe rendering of untrusted text, Packaging, Signing, Auto-update, Telemetry, Accessibility, Roadmap, Kiroween guidance, Open questions and unverified claims, References) put only the line `<!-- PART-B-TODO -->`.

**How to read this spec.** Audience (an engineer who knows TypeScript and web UIs but not the engine). The citation tag, the gap IDs, the "unverified" marker. A one-paragraph statement that this is a spec only.

**Product framing.** Harnessify as a general-purpose, model-agnostic harness for any goal, not only code: bring your own agent plus API keys. The flow in the person's words: one prompt, a plan with tagged assumptions, lock, research by an agent swarm with an independent cross-check, a spec written with a swarm of critics, ONE approval gate, then a build by builder and reviewer seats across providers with a test-suite gate, a single fix turn and a review. Name all five providers: Claude Code, Codex, OpenCode, Antigravity and Kiro CLI (AC9). State that it ships as a CLI and an MCP server and that the app sits on the CLI as the Claude Code and Codex desktop apps sit on theirs. Each engine statement is cited or turned into a gap.

**Glossary.** Seat, pool, phase, turn, handoff, continuity check, run, run folder, stage, approval gate, lock, cross-check verdict, suite gate, fix turn, engine gap, opt-in provider. Engine meanings are cited.

**Engine primer.** Explain, before any screen uses them: the stages of a run in order; the run folder and the logical run files; the four verbs, their flags, outputs and exit codes; the final line; the start-of-run summary; notifications; the status precedence rules; what happens when no final state is ever written. One table of commands (command, what it prints, exit codes, source). Everything cited.

**Desktop stack (AC13).** Pick exactly one: Electron. Give the decision in the first sentence. Reasons must mention all three: the Node/TypeScript engine (Electron's main process is Node v24 in Electron 45, above the engine's Node.js 22 floor, so no second runtime and no Rust); Windows first (per-user installer with no dependence on a WebView2 runtime being present; Windows 10 and later, x64 and arm64); macOS and Linux support (one bundled Chromium on all three, so no WKWebView or WebKitGTK differences to test). State the costs: roughly 80 to 100 MB download, higher memory, only the latest three majors supported with a new major about every eight weeks, so plan one major upgrade at a time. Pin Electron 45.x; note 46 is alpha and removes the synchronous safeStorage calls. Record why Tauri 2 was rejected: no Node runtime (a compiled sidecar per target triple or a Rust layer), three web-view engines, documented WebKitGTK blank-window problems on Linux. Record the honest exception (Tauri stays small if it relies on a user-installed Node and engine) and why it does not change the pick. State TypeScript as the app language, with the instruction to match the engine's TypeScript major and to set compiler options explicitly; do not quote TypeScript release dates.

**Engine connection (AC14).** Pick exactly one primary path: spawn the CLI with `--json` and follow event logs. State plainly: "No AI coding assistant sits between the app and the engine; the app issues every command itself."
- Two channels. Command channel: one short-lived child process per command, output parsed, exit code checked. Observation channel: tail the run's event log by byte offset.
- Because `watch --json` does not stream, live progress comes from the event log, and snapshots from `status --json`.
- Launch rules: main process only; a Node executable plus the CLI's script entry, never the Windows `.cmd` shim; no shell; arguments as an array; hidden console window; both output streams always drained; results finalised when the streams close.
- Tail rules: read only new bytes; hold a partial last line until its newline arrives; decode UTF-8 as a stream; a line that does not parse becomes a visible warning, never a crash; reset if the file shrinks; a file watcher plus a polling fallback; unknown event types are shown generically and never break the view.
- Engine location: the user's installed engine, found from a configured path or the system path; a start-up check of Node version (22 or newer) and engine version. A machine-readable engine version or compatibility report is a gap unless an input file documents one.
- Run ownership: runs outlive the app window and are re-attached from run files. The lack of a liveness marker is a gap; cite the CLI spec's statement that a run with no final state waits forever.
- Demoted paths, each with reasons. Embed the engine: no library interface is documented; it ties the engine to the app's Node version and crash lifecycle. MCP server: tools are meant to be invoked by a model with per-call consent; request and response with no replay of missed progress; it stays the route for assistants such as Kiro. What the engine's MCP server exposes is a gap unless documented.

**App shell and navigation.** Run list, run detail with tabs or tree, global areas (providers, memory, settings). First-run flow. Empty, loading and error states. Where trusted app controls sit relative to untrusted content.

**The eleven feature sections (AC4).** Each has: purpose; screen description in words or a text layout; states (empty, loading, live, ended, error); a data-source table (`| UI element | Engine data source | Citation or GAP |`); user actions with the command each one issues; error cases. Specific duties:

- *Starting a run from a prompt and files.* Prompt entry, file attachment, level and other options the inputs document. How the prompt reaches the engine without a shell. If the inputs name no way to pass files or long prompts safely, that is a gap. Note the reserved first words (watch, status, resume, cancel) cited from the CLI spec.
- *Plan and assumptions.* The plan, assumption tags, the lock. Read-only view first. Where the plan is stored or printed, cited or a gap.
- *Approval gate (AC5).* State in one sentence that there is exactly one approval gate. Describe accepting a risky assumption, correcting a risky assumption, and changing builder and reviewer seats and models. For each, give the documented engine route if one exists (for example the documented flags) and otherwise the gap ID; do not design a workaround that pretends the route exists. Include the backlog decision that risky spec assumptions must also be accepted, cited.
- *Live progress tracking (AC6, AC7).* A table with exactly these eleven entries as rows: research items per provider; spec critics; build turns per seat and phase; suite runs; the fix turn; reviewer verdicts; continuity checks; warnings; token and credit usage; notifications; the DONE or FAILED summary. Columns: `| Entry | What the user sees | Engine data source | Citation or GAP |`. Each row has a citation to an input file or is marked as a gap with its ID. A documented event catalogue with stable types and payloads is expected to be a gap; check the inputs before saying so.
- *Cancel carry on and resume.* Cancel and resume as the CLI spec defines them, including refusals (resume only on failed or cancelled; cancel on a completed run; second cancel) and the status a cancelled run shows. "Carry on" as defined in the assumptions: the run continues when the window closes; the app re-attaches; the view continues past non-blocking warnings. Say that Windows offers no graceful stop signal, so the app uses the engine's own cancel and never kills engine processes itself in normal use.
- *Parallel build swarm views.* Lanes per part or seat, when parts may run together, gate and comparison, drawn from `sw5-build-swarm-plan.md`. State which parts of that plan the inputs mark as built and which are not; undocumented per-part data is a gap.
- *Providers and models (AC8, AC9).* Seven subsections with these exact topics: doctor; sign-in checks; model lists with credit multipliers and flags; seat and pool editor; independence notes; opt-in providers; Kiro third-party-harness terms caveat. The app shows what the engine reports and never calls a provider CLI itself. The app never offers a provider login form or stores provider credentials; it tells the user to sign in with the provider's own tool. Kiro usage is in credits; other providers report tokens; say so only as far as the inputs do. The caveat subsection contains this text verbatim, cited to `harnessify-cli-spec.md § Behaviour`, followed by the sentence "This wording is unverified against Kiro's own pages (2 December 2026)." (AC25):
  > Kiro's pricing page says third-party automation harnesses that route requests outside Kiro's native interfaces are not permitted. Confirm Kiro's terms before relying on it.

  The spec does not say whether Harnessify's use of Kiro CLI is permitted. Kiro CLI stays opt-in with an explicit acknowledgement next to the control.
- *Artifacts (AC10).* A subsection or table row for each of: research report with cross-check verdict; spec; decisions; handoffs; step 14 notes; diffs; evidence. For each: what it is, where the engine keeps it (cited or gap), how it is shown, and that it is untrusted text.
- *Project and global memory.* What the inputs say about memory (the `memory` command, storage) and the project versus global split; viewing first, editing later; anything else a gap.
- *Config editor (AC11).* State that values are validated before saving and that an invalid config is never written. State that secrets are never displayed. Say how a secret field is shown instead: a fixed status "Set" or "Not set" with Replace and Clear actions; never pre-filled; no reveal toggle; no length or trailing characters shown. Validation runs on the trusted side against a schema shipped with the app; a published engine config schema is a gap unless documented. Errors name the field and the problem and never echo a secret value. Saving writes a temporary file and renames it. Known documented keys are listed with citations.
- *Planned backlog features (AC12).* One table with exactly six rows: model router; context layer; harness network; one specialty per harness; skills and plugins; teams. Columns: `| Feature | Status | Source | What the app would show | Notes |`. Status is exactly one of existing, in progress, planned. Use "existing" only if an input file says it is built, merged or installed; "in progress" only if an input file says work has started and is unfinished; otherwise "planned". Source names the backlog section or input file. Where no section or status can be found (expected for teams), say so in Notes and mark it planned.

**Engine gaps (first version).** The table from R4 with every gap raised so far.

**Out of scope (AC24).** A list that includes app code, engine changes and publishing, plus creating `.kiro` files, creating the public repository or choosing its licence, recording the demo, buying certificates, setting up update servers, and editing the input documents.

### Edge cases Part A must handle
- An input heading contains characters that would confuse the tag: copy it exactly anyway.
- Two input files disagree: cite both and record the disagreement under a short H3 "Differences found" inside "Engine primer"; Part B moves it to its final section.
- An input file is silent: gap, not a guess. Research-derived knowledge of provider CLIs is never used as an engine fact.
- A feature exists by name only (for example a command listed with no described output): say that it is named, cite it, and gap the missing detail.

### Checks for Part A (run before the final commit)
- A1. The file exists and has the 31 H2 headings in order, one H1, no skipped levels, closed code fences, well-formed tables.
- A2. Each of the eleven feature sections has a data-source table.
- A3. The live progress table has exactly the eleven named rows, each with a citation or a gap ID.
- A4. The approval gate section contains the four required elements and the phrase "exactly one approval gate".
- A5. All five provider names appear. The Kiro caveat text matches the input file character for character.
- A6. The backlog table has six rows, one status word each, and a source each.
- A7. Every `GAP-nn` in the body is in the gaps table and the reverse.
- A8. Pick 20 engine statements across Part A's sections; open each cited heading; confirm support. Fix any that fail.
- A9. `git diff --name-only <starting commit>` lists only the spec file.

### Interface to Part B
The `<!-- PART-B-TODO -->` markers, the gap table and its next free ID, and the stack and connection decisions that Part B's sections must follow.

---

## Part B (second agent)

Continue from Part A's commits. Do not rewrite Part A's sections; change them only to fix a failed check, and say so in the commit message.

### Files
- Edit `docs/desktop-app/harnessify-desktop-spec.md`.

### Content and behaviour

**Safe rendering of untrusted text.** Open with the rule: every string that comes from the engine is untrusted data (model output, research text, diffs, logs, Markdown artifacts, warnings, notification text, file paths, provider and model names, config values). Then the layers:
1. Text by default. No raw HTML insertion of engine data anywhere in app code.
2. Markdown through a renderer that escapes raw HTML, with a sanitiser as the last step (DOMPurify, latest 3.x release, string in and string out, HTML-only profile, style and form elements forbidden, output never modified afterwards). Markdown images are not fetched; they show the address as text.
3. Content security policy with no remote origin at all, no inline or evaluated script, delivered as a response header from a custom app protocol, not from `file://`.
4. An unprivileged renderer: context isolation on, sandbox on, no Node integration, one narrowly typed preload method per action, sender checked on every message, arguments validated in the main process (run IDs and paths checked against the run folder), no generic bridge.
5. Navigation and new windows always denied. A link click shows the full address as text; on confirmation the main process opens only `https` addresses in the system browser.
6. Logs and CLI output: no terminal emulator; colour codes become style classes at most; every other control sequence is stripped; addresses in logs are never auto-linked.
7. Diffs and code: text nodes only; bidirectional and invisible characters shown as visible tokens with a banner.
8. Anti-spoofing: trusted controls (approve, cancel, status, seat selectors) sit outside scrolling untrusted regions; untrusted text sits in a labelled container, gets no styles, forms or buttons, and has a length cap with "show more".
9. Packaging-time hardening switches (fuses): run-as-Node off, Node options off, inspect arguments off, load only from the app archive on, archive integrity check on, extra file-protocol privileges off.

State that the policy and isolation are defence in depth and do not replace sanitising.

**Packaging.** electron-builder 26.x (27 is alpha; its docs differ). Windows: per-user NSIS installer, x64 and arm64. macOS: DMG plus ZIP. Linux: AppImage plus .deb, built on the oldest supported distribution. One build runner per operating system. The engine is not bundled; the installer's first-run check covers Node and engine version. App data and logs live in a per-user writable location. No config or build files are shown as code.

**Signing.** Two separate things: operating-system code signing and update verification. State that no option removes SmartScreen prompts immediately and that reputation builds over time with one signing identity. Three tiers with dated costs: (0) unsigned builds with published checksums and build attestations, acceptable for the demo and early testers, with the warning that Windows 11 Smart App Control may block unsigned files; (1) free signing for qualifying open-source projects through SignPath Foundation, conditions unverified; (2) Azure Artifact Signing (formerly Trusted Signing) at about $9.99 per month, with identity validation that can take up to 30 business days and regional eligibility limits (individuals in the United States or Canada only). Do not recommend an extended-validation certificate. macOS: Developer ID plus notarisation needs the paid programme (99 USD per year); without it, users approve the app in system settings and auto-update does not work. Linux: no certificate needed. All signing secrets live in build-system secret storage only. The spec assumes no certificate has been bought.

**Auto-update.** electron-updater 6.8.x with public GitHub Releases. State exactly which requests are made (a manifest request, then an installer download after consent) and what is not sent (no account, no machine identifier, no usage data). Automatic download off; the on-launch check is on by default, disclosed at first run and switchable off; a manual "Check for updates" action. Require the teammate to capture the update requests and confirm no persistent identifier header is sent; if one is, disable it or disclose it (unverified for the 6.8.x line). Verification: checksum match plus Windows publisher match; never disabled. Warn before installing while a run is live. Linux and unsigned macOS fall back to "check, then open the release page". Engine and app versions are kept in step by the start-up version check, not by the updater. Publishing is out of scope; this is a design.

**Telemetry (AC16).** First sentence: "Telemetry is off by default." No analytics library, no crash upload, no remote fonts or scripts. List every network call the app can make (update check and download; user-confirmed links opened in the browser). Say separately that provider CLIs and the engine have their own network and telemetry behaviour the app does not control.

**Accessibility.** Target: WCAG 2.2 Level AA as interpreted for desktop software by WCAG2ICT; WAI-ARIA 1.2 roles; native elements first. Requirements: one persistent polite status region for phase changes, verdicts and the DONE summary; an alert region only for FAILED, the approval gate becoming ready, and blocking warnings; the event log as an append-only log region with Pause, Resume and "Jump to latest"; counters and timers never in a live region; named progress bars with readable values; the run navigator as a tree with the full arrow-key set or, failing that, headings and disclosure buttons; the timeline as a list or table; every action reachable by keyboard; visible focus never fully covered; no single-key shortcuts unless remappable; no drag-only actions; targets at least 24 by 24 CSS pixels; status never by colour alone; contrast 4.5:1 for text and 3:1 for controls; Windows contrast themes via forced colours; reduced motion honoured; every window titled. Screen-reader support (NVDA and Narrator on Windows first, VoiceOver, Orca) is "untested until the roadmap checks are run".

**Roadmap (AC20, AC21).** Five H3 steps in this order with these names: `Step 1 Read-only run viewer`; `Step 2 Start approve cancel resume`; `Step 3 Providers models config`; `Step 4 Swarm views and memory`; `Step 5 Backlog items`. Each step has: what ships; which gaps block it (by ID); and its own list of checks under a heading or label "Checks", each one a question a teammate answers yes or no by running the app (at least five per step, including one security check and one accessibility check). Step 1 includes the hostile-fixture check: a run whose artifacts contain a script element, an image with an error handler, a remote image, a script-scheme link, terminal link and clipboard sequences and a right-to-left override shows no script execution, no network request, no clipboard change, no navigation, and visible hidden characters. Mark step 1 as the demo target and steps 2 to 5 as after 4 December 2026 unless time allows.

**Kiroween guidance (AC22, AC23).** Authority: `kiroween-rules-and-criteria.md`, cited by heading; `kiroween-grading.md` for patterns. Subsections for each of: specs; steering; hooks; MCP; public repo with a licence; root `.kiro` folder that is not git-ignored; demo under three minutes. Content:
- The entry rules as the attached file states them: deadline 4 December 2026, 2:00 PM Pacific Time; new projects only; pre-existing work disclosed. The engine (and OSA) is pre-existing work to disclose; the desktop app is the new work. The spec is repo-neutral and does not choose the repository or its licence.
- Specs, steering, hooks and MCP: what the teammate should create **with Kiro itself**, one Kiro spec per roadmap step, steering for product, technology and structure that points at this spec instead of copying it, two or three hooks that visibly fire, and the engine's MCP server registered for use during development. File layouts and trigger names are "as reported, unverified (2 December 2026); check Kiro's documentation before authoring". No secrets in steering. This run creates none of these files.
- The grading patterns: admissions that another tool wrote Kiro files lower the score; non-standard hook triggers lower it.
- MCP use by Kiro is separate from the app's engine path; the app still has one primary path.
- A mapping from the judging criteria in the attached file to what the project should show.
- A category suggestion (Frankenstein) with reasons, labelled "suggestion, not decided".
- A submission checklist (category, repository address, a free way for judges to test a desktop build, description, Kiro write-up, video).
- A demo outline table `| Part | Start | Length (s) | What is shown |` whose lengths are written as numbers and add up to 170 seconds or less, with the total stated as "Total: N seconds (under 180)".

**Open questions and unverified claims.** Every "unverified" item in one list with what to check; the differences between source and inputs moved here from Part A; decisions the teammate may revisit (engine bundling, update-check default).

**References.** Two lists: the seven input files with the headings used; external documentation, using only addresses from "Documentation sources" below.

**Final reconciliation.**
- Add gaps raised by Part B's sections; make sure every gap names the app feature it blocks and the roadmap step it affects (AC17).
- Citation audit (AC18, AC19): read the whole document; every engine statement has a tag; sample at least 40 across all sections, open each cited heading and confirm support and no contradiction; fix or convert to a gap.
- Remove every `<!-- PART-B-TODO -->`.
- Regenerate the table of contents and confirm each link resolves.

### Edge cases Part B must handle
- A Part A statement fails the audit: correct it, or turn it into a gap, and say so in the commit message.
- An external fact has two conflicting values in this spec's guidance: use the more cautious one and list it as unverified.
- The demo outline total reaches 180: cut parts until it is 170 or less.
- A roadmap check cannot be answered by running the app (for example "the code is clean"): rewrite it as something observable.
- A heading in an input file changed case or punctuation from what Part A cited: fix the tag to match the file.

### Checks for Part B (run before the final commit)
- B1. Check A1 again on the whole file; no `PART-B-TODO` remains; every table-of-contents link matches a heading (AC1).
- B2. `git diff --name-only <starting commit>` lists only `docs/desktop-app/harnessify-desktop-spec.md`; nothing under `inputs/`; no file with a source extension anywhere (AC2, AC3).
- B3. Six separate H2 headings exist for safe rendering, packaging, signing, auto-update, telemetry and accessibility (AC15); the telemetry section states telemetry is off by default (AC16).
- B4. Five roadmap steps in the fixed order, each with its own checks list of yes/no questions (AC20, AC21).
- B5. The Kiroween section addresses all seven topics and its demo lengths sum to less than 180 (AC22, AC23). Add the numbers by hand and record the sum in the commit message.
- B6. Stack section names exactly one stack as chosen; connection section names exactly one primary path, rejects or demotes the other two with reasons, and has the no-assistant sentence (AC13, AC14).
- B7. Gap table complete in both directions; every row has a blocked feature and a step (AC17). Every live progress row has a citation or a listed gap (AC7).
- B8. Citation audit done; count of statements sampled and fixed recorded in the commit message (AC18, AC19).
- B9. Re-run A3 to A6 (AC5, AC6, AC8 to AC12, AC25) and confirm the out-of-scope list (AC24).

---

## Acceptance-criteria mapping
- AC1: Part A creates the file and outline; Part B finalises the table of contents (B1).
- AC2: both parts commit only the spec file (A9, B2).
- AC3: both parts add no source file (A9, B2).
- AC4: Part A, the eleven feature sections under the R1 headings.
- AC5: Part A, "Approval gate".
- AC6: Part A, the eleven-row live progress table.
- AC7: Part A writes citations or gap IDs per row; Part B verifies (B7).
- AC8: Part A, seven subsections of "Providers and models".
- AC9: Part A, "Product framing" and "Providers and models".
- AC10: Part A, "Artifacts".
- AC11: Part A, "Config editor".
- AC12: Part A, the six-row backlog table.
- AC13: Part A, "Desktop stack"; Part B verifies (B6).
- AC14: Part A, "Engine connection"; Part B verifies (B6).
- AC15: Part B, six separately headed sections.
- AC16: Part B, "Telemetry".
- AC17: Part A starts the gap table; Part B completes it (B7).
- AC18: Part A cites and samples (A8); Part B audits the whole document (B8).
- AC19: rule R3 in both parts; Part B audit (B8).
- AC20: Part B, "Roadmap" step order.
- AC21: Part B, per-step checks.
- AC22: Part B, "Kiroween guidance" seven topics.
- AC23: Part B, demo outline under three minutes.
- AC24: Part A, "Out of scope"; Part B verifies (B9).
- AC25: Part A, caveat wording and unverified marking; Part B verifies (B9).

## Documentation sources
Only these addresses may appear in the desktop spec's References section.
- https://raw.githubusercontent.com/electron/website/main/blog/electron-45-0.md
- https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/electron-timelines.md
- https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/process-model.md
- https://raw.githubusercontent.com/electron/electron/main/docs/why-electron.md
- https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/security.md
- https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/sandbox.md
- https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/context-isolation.md
- https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/ipc.md
- https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/fuses.md
- https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/asar-archives.md
- https://raw.githubusercontent.com/electron/electron/main/docs/api/protocol.md
- https://raw.githubusercontent.com/electron/electron/main/docs/api/shell.md
- https://raw.githubusercontent.com/electron/electron/main/docs/api/web-contents.md
- https://raw.githubusercontent.com/electron/electron/main/docs/api/safe-storage.md
- https://raw.githubusercontent.com/electron/electron/main/docs/api/utility-process.md
- https://raw.githubusercontent.com/electron/electron/main/docs/tutorial/accessibility.md
- https://raw.githubusercontent.com/electron/electron/45-x-y/docs/breaking-changes.md
- https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/learn/sidecar-nodejs.mdx
- https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/sidecar.mdx
- https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/concept/process-model.md
- https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/reference/webview-versions.md
- https://raw.githubusercontent.com/tauri-apps/tauri-docs/v2/src/content/docs/develop/Debug/linux-graphics.md
- https://nodejs.org/api/child_process.html
- https://nodejs.org/api/fs.html
- https://nodejs.org/api/process.html
- https://nodejs.org/api/deprecations.html
- https://nodejs.org/en/about/previous-releases
- https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2
- https://raw.githubusercontent.com/MicrosoftDocs/windowsserverdocs/main/WindowsServerDocs/administration/windows-commands/taskkill.md
- https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/index.mdx
- https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/server/tools.mdx
- https://raw.githubusercontent.com/modelcontextprotocol/modelcontextprotocol/main/docs/specification/2026-07-28/basic/transports/stdio.mdx
- https://raw.githubusercontent.com/cure53/DOMPurify/main/README.md
- https://raw.githubusercontent.com/wiki/cure53/DOMPurify/Security-Goals-&-Threat-Model.md
- https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/http/guides/csp/index.md
- https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.md
- https://raw.githubusercontent.com/xtermjs/xtermjs.org/master/_docs/guides/security.md
- https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/features/auto-update.md
- https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/features/code-signing/code-signing-win.md
- https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/features/code-signing/code-signing-mac.md
- https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/contents.md
- https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/publish.md
- https://raw.githubusercontent.com/electron-userland/electron-builder/electron-builder@26.18.0/website/docs/tutorials/adding-electron-fuses.md
- https://raw.githubusercontent.com/electron-userland/electron-builder/electron-updater%406.8.11/website/docs/features/auto-update.md
- https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/package-and-deploy/smartscreen-reputation.md
- https://raw.githubusercontent.com/MicrosoftDocs/windows-dev-docs/docs/hub/apps/package-and-deploy/code-signing-options.md
- https://raw.githubusercontent.com/MicrosoftDocs/azure-docs/main/articles/artifact-signing/quickstart.md
- https://developer.apple.com/tutorials/data/documentation/security/notarizing-macos-software-before-distribution.json
- https://developer.apple.com/programs/whats-included/
- https://developer.apple.com/news/?id=saqachfa
- https://raw.githubusercontent.com/github/docs/main/content/actions/concepts/security/artifact-attestations.md
- https://raw.githubusercontent.com/github/docs/main/content/repositories/releasing-projects-on-github/linking-to-releases.md
- https://raw.githubusercontent.com/w3c/wcag/main/guidelines/index.html
- https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/21/status-messages.html
- https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/20/pause-stop-hide.html
- https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/22/focus-not-obscured-minimum.html
- https://raw.githubusercontent.com/w3c/wcag/main/guidelines/sc/22/target-size-minimum.html
- https://raw.githubusercontent.com/w3c/wcag2ict/main/introduction.md
- https://raw.githubusercontent.com/w3c/wai-intro-aria/master/index.md
- https://raw.githubusercontent.com/w3c/aria-practices/main/content/patterns/treeview/treeview-pattern.html
- https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/accessibility/aria/guides/live_regions/index.md
- https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/css/reference/at-rules/@media/forced-colors/index.md
- https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/css/reference/at-rules/@media/prefers-reduced-motion/index.md
- https://raw.githubusercontent.com/nvaccess/nvda/master/user_docs/en/userGuide.md
- https://json-schema.org/draft/2020-12/json-schema-validation
- https://raw.githubusercontent.com/ajv-validator/ajv/master/docs/security.md
- https://raw.githubusercontent.com/OWASP/CheatSheetSeries/master/cheatsheets/Logging_Cheat_Sheet.md
- https://kiro.dev/docs/specs/
- https://kiro.dev/docs/steering/
- https://kiro.dev/docs/hooks/
- https://kiro.dev/docs/mcp/configuration/
- https://kiro.dev/faq/
- https://kiro.dev/pricing/
- https://raw.githubusercontent.com/kirodotdev/Kiro/main/README.md
- https://kiroween.devpost.com/rules

The `kiro.dev` and `kiroween.devpost.com` addresses were not opened by the research; cite them only as "to be checked by the teammate".

## Out of scope for this phase
- App code, engine changes, publishing.
- Any file other than `docs/desktop-app/harnessify-desktop-spec.md`, including companion Markdown files, notes and checkers.
- Creating or editing anything under `.kiro` or `docs/desktop-app/inputs/`.
- Creating the public repository, choosing its licence file, recording the demo video.
- Buying certificates, setting up update servers, opening web pages, installing packages.
- Images, design files, near-code interfaces and file-by-file layouts.
- Deciding the Kiroween category or the entry repository.

## Spec assumptions

Gaps found while writing this spec were resolved as follows (nobody was asked):

- [risky] The desktop spec picks Electron (45.x line) over Tauri 2. The teammate will build on this choice and it is costly to reverse once app code exists.
- [risky] The primary engine connection is "spawn the CLI with --json and follow event logs"; embedding and the MCP server are demoted. The engine is the user's separately installed `harnessify` (Node.js 22 or newer), not a copy bundled in the installer, so the app runs whatever engine the configured path points to and must do a version check first.
- [risky] The whole deliverable is one file, docs/desktop-app/harnessify-desktop-spec.md. No companion Markdown files are created, so every acceptance criterion that says "the spec contains" is met by that file alone.
- [risky] AC19 is applied strictly: a file name, field name or event name found only in engine source code (not in an attached document) is not described as existing. It is listed only in the engine-gaps list as "observed in source, not stated in an attached document". The body of the spec uses the logical names the attached CLI spec uses (EVENT_LOG, FINAL_STATE, VERIFICATION, CANCEL_REQUEST).
- [risky] "Carry on" does not appear in any attached document. It is specified as app-side behaviour only: a run keeps going when the app window closes and the app re-attaches from the run files, and the view keeps following a run past non-blocking warnings. Any engine-side "continue" control goes in the engine-gaps list.
- [risky] The on-launch update check is on by default, disclosed at first run, switchable off in settings, and sends no identifier. Downloads never start without the user's consent. This favours security fixes over zero network calls.
- [risky] Secrets are never stored in the config file by the app and no "read secret" call exists for the web view. How the engine itself receives provider credentials is treated as an engine gap unless an attached document states it.
- [risky] No web page is opened during the build. Every external (non-engine) fact comes from this spec and context; anything the research could not confirm is written into the desktop spec with the marker "unverified".
- [risky] Kiro file layouts, hook triggers, pricing and the Kiro FAQ sentence were not confirmed on Kiro's own pages. The desktop spec describes them as "as reported, unverified" and tells the teammate to check Kiro's pages and create the files with Kiro itself.
- [risky] Build agents commit only docs/desktop-app/harnessify-desktop-spec.md. They commit no notes, handoff, scratch or checker file anywhere in the repository, because AC2 and AC3 are checked against the whole diff.
- [risky] The roadmap marks step 1 (read-only run viewer) as the Kiroween demo target and steps 2 to 5 as after the 4 December 2026 deadline unless time allows, as the locked PRD assumes.
- [safe] The desktop spec uses a fixed set of H2 headings (listed in the phase spec) with letters, digits, spaces and hyphens only, so table-of-contents anchors resolve in GitHub-flavoured Markdown.
- [safe] Engine citations use one fixed tag format: `[source: <file name> § <heading>]`. Engine gaps use IDs `GAP-01`, `GAP-02`, and so on.
- [safe] Part A leaves a literal marker `<!-- PART-B-TODO -->` under each heading that Part B owns; the finished document contains none.
- [safe] The recommended Kiroween category is given as a suggestion with reasons (Frankenstein) and is labelled "not decided".
- [defaulted] Accessibility target is WCAG 2.2 Level AA, read for desktop software through WCAG2ICT, with WAI-ARIA 1.2 roles. Screen-reader compatibility is stated as "untested until the roadmap checks are run".
- [defaulted] Packaging names electron-builder 26.x with per-user NSIS on Windows, DMG plus ZIP on macOS, AppImage plus .deb on Linux, and electron-updater 6.8.x with public GitHub Releases as the update host.
- [defaulted] Signing is written as three tiers (unsigned with checksums, free open-source signing, paid cloud signing) with dated prices, and assumes no certificate has been bought.
- [defaulted] The demo outline totals 170 seconds or less.
- [defaulted] "Starting commit" for the diff checks is the commit the run branch started from; if that is unclear, the parent of the first commit that adds the spec file.
- [defaulted] There are no code tests in this project phase. "Tests" are the document checks listed in the phase spec, run by hand or with read-only tools, with nothing committed.

## Implications

Second-order consequences found by an independent review of this spec. This section only adds to the spec; the locked PRD is unchanged.

### Additional acceptance criteria

S1. The 'Starting a run from a prompt and files' section states what the app does when the prompt's first token is watch, status, resume or cancel, or begins with '-'. The app never launches such a prompt unchanged. Any escape mechanism not stated in an attached document is a GAP, not a design. The Step 2 checks include a yes/no check that a prompt beginning with '--accept-risky' and a prompt consisting only of 'cancel' are not interpreted as a flag or a verb. _(security: A prompt is passed to the CLI as arguments. The attached CLI spec routes on the first argument and says there is no build-mode escape flag for the reserved verbs (harnessify-cli-spec.md § Explicitly out of scope). A prompt that is exactly a verb, or that starts with a dash (for example '--accept-risky ...'), could be read as a command or a flag instead of as goal text. That could silently skip the approval gate or cancel a run.)_
S2. The 'Approval gate' section states that the app never passes --yes or --accept-risky by default, from a remembered setting, or as the implementation of the in-app Accept action. If the app offers either flag, the control is labelled as accepting assumptions not yet shown, is off for every new run, and is described separately from the approval gate. Step 2 has a yes/no check that a run started with default options stops at the gate. _(user-impact: The only approval route the inputs document is start-time flags (--yes, --accept-risky; osa-backlog.md § II). Assumptions do not exist yet at start time. An app that wires these flags to the gate would accept risky assumptions nobody has seen, then spend provider tokens or credits on a build the user never approved.)_
S3. The spec defines an app-side 'no recent activity' indicator for a running run, based on the age of the last event-log write. It is labelled as an app inference and never shown as an engine status. A cancel request the engine has not honoured is shown as 'cancel requested', never as cancelled. The spec names the GAP that blocks recovering such a run, and says the app does not edit run files to force a state. Step 1 has a yes/no check using a fixture run with no final state. _(user-impact: The engine has no liveness check: a run with no final state reads as running forever (harnessify-cli-spec.md § Explicitly out of scope). Resume is refused unless the run is failed or cancelled. A crashed run would show as live indefinitely, a cancel request would never be honoured, and the user would have no way out.)_
S4. The 'Cancel carry on and resume' section states that closing the last window while a run the app started is live shows a notice that the run continues and keeps using provider usage, with Cancel run and Keep running choices. It also states that live runs are listed first on the next launch. Step 2 has a yes/no check for this. _(cost: 'Carry on' means the run keeps going after the window closes. Closing the app then looks like stopping, while builder and reviewer seats keep using paid tokens or Kiro credits.)_
S5. The 'App shell and navigation' section states how the run list is populated: which folders are scanned, that the user chooses them, and a citation or GAP for enumerating runs. It also states which Step 1 functions work from run files alone when no engine or Node is found, and which are disabled with a message. Step 1 has a yes/no check: with no engine installed, opening a folder that contains a finished run shows its events and its DONE or FAILED summary. _(data: The phase spec never says how the run list finds runs, or what works when no engine is installed. Runs live under runs/<id> in whatever folder the CLI was run from. Step 1 as specified also needs 'status --json', so a judge or new user without Node 22 and the engine would get an empty or broken first screen.)_
S6. The spec states numeric limits: events are parsed incrementally and rendered in a windowed list; the run list does not parse full event logs; there is a maximum number of concurrent CLI child processes and a minimum polling interval. Step 1 has a yes/no check that a fixture run with 100,000 events (about 50 MB) opens and scrolls, with input answered within one second, and that a folder with 200 runs lists without the window going unresponsive. _(performance: The spec caps long untrusted text but sets no bound for the event log or the run list. Reading whole logs, rendering every event, or spawning one Node process per run per poll will freeze the window on a long swarm run or a folder with many runs, worst on Windows where process start is slow.)_
S7. The 'Safe rendering of untrusted text' section states that the main process opens a file named by engine data only if its real path, after resolving symbolic links and relative segments, lies inside that run's folder. It also states that such files have a size cap and are never executed or opened with the system handler. The Step 1 hostile-fixture check also includes an artifact reference pointing outside the run folder and a symbolic link inside it, and neither file's contents are shown. _(security: Artifact, diff and evidence locations come from engine data, which the spec calls untrusted. 'Paths checked against the run folder' as a string comparison is defeated by a symbolic link or relative segment, so a hostile run folder could make the app display any file the user can read.)_
S8. The 'Config editor' section states three things. Keys the shipped schema does not recognise are preserved unchanged on save. The value of an unrecognised key is not displayed (it is treated as a possible secret). A save is refused, with a reload prompt, if the file changed on disk since it was loaded. Step 3 has a yes/no check for each. _(data: A published engine config schema is expected to be a gap, so the app validates against its own shipped schema. An editor that rewrites the file from that schema drops keys a newer engine added, overwrites edits made by the CLI or a text editor in the meantime, and displays unknown keys that may be secrets.)_
S9. The 'Config editor' section states where a replaced secret is stored on each of Windows, macOS and Linux. It states that when no operating-system secret store is available the app refuses to store the secret and never falls back to plain text. It states that while the engine's way of receiving credentials is a GAP, Replace and Clear are shown disabled with that GAP ID instead of storing a secret nothing reads. _(security: The spec gives Replace and Clear for secrets and says secrets are never written to the config file, but it does not say where a replaced secret goes. How the engine receives credentials is a gap. The result would be a secret store the engine never reads, or on a Linux desktop with no keyring, a store that quietly falls back to weak protection.)_
S10. The 'Auto-update' section states that an unsigned Windows build never downloads and installs an update in-app. It uses the same 'check, then open the release page' fallback as Linux and unsigned macOS. In-app install is enabled only when the running build and the update are signed by the same publisher. One roadmap check asks whether an unsigned build offers only the release-page route. _(security: The update rule is 'checksum match plus Windows publisher match; never disabled', yet tier 0 ships unsigned Windows builds with no publisher to match. The checksum sits in the same GitHub release as the installer, so in-app install on unsigned builds would let anyone who controls the release account run code on every user's machine.)_
S11. The 'Kiroween guidance' section states that this spec was produced by OSA outside Kiro and must be listed in the disclosure of pre-existing work, alongside the engine. It states that the spec's text must not be pasted into .kiro spec files as if Kiro wrote it. It states that the demo and submission must not show Kiro CLI being driven by Harnessify as a provider unless the teammate has confirmed Kiro's terms, citing the 'Third Party Integrations' rule and osa-backlog.md § HH. _(user-impact: The attached rules require a new project built in the submission period, disclosure of pre-existing work, and authorised use of third-party tools (kiroween-rules-and-criteria.md, 'New Projects Only' and 'Third Party Integrations'). This spec was itself written by OSA, not Kiro. The Kiro terms question is still open in the backlog (§ HH). Copying this spec into .kiro/specs, or demoing Harnessify driving Kiro CLI as a provider, could lower the score or put eligibility at risk.)_
S12. The 'Kiroween guidance' section contains an ordered 'minimum to submit' list that separates items the attached rules require from items that only raise the score, and states how much time remains from 2 December 2026. The submission checklist says how a judge with no engine, no Node and no provider accounts can run what the video shows: a sample run folder to open, plus the steps to get past the Windows unsigned-app warning. The demo outline shows only behaviour available in that judge setup. _(user-impact: The spec is dated 2 December 2026 and the deadline is 4 December 2026, 2:00 PM Pacific Time. The rules require the project to install, run and work as shown in the video. The engine is not bundled, the Windows build is unsigned, and judges have no provider accounts. Without an ordered minimum, the teammate may spend the remaining two days on score-raising items and miss a required one, or submit a build judges cannot open.)_

### Explicitly out of scope

- Out of scope: the app does not detect or redact secrets that appear inside engine output (event log, artifacts, diffs, evidence, provider replies). 'Never shows secrets' applies to the config editor only. The spec says this in 'Safe rendering of untrusted text', states that the app's own log files never copy prompt text, engine output bodies or environment variables, and tells the teammate to record the demo from a fixture run that holds no credentials. _(security)_

### Noted, no action

- Part B's edge-case rule already covers this: use the more cautious value (eight weeks, three supported majors) and list the conflict in 'Open questions and unverified claims'. Every pinned version and price should carry the date 2 December 2026 so the teammate knows to re-check before building. _(maintenance)_
- No certificate purchase is assumed and tier 0 costs nothing. Provider usage is the user's own and is not controlled by the app; the 'carry on' criterion above covers the one place where the app could hide that spend. _(cost)_

# Baby PRD -- Desktop app over a Node/TypeScript command-line engine (Harnessify): stack choice, engine connection, safe rendering, packaging, signing, updates, ac [OSA: truncated, the planner wrote 202 characters]

## TL;DR
- A written spec (no app code) that a teammate engineer can follow to build the Harnessify desktop app on top of the existing harnessify command-line tool.
- It covers every screen the app needs: starting a run, the plan and its assumptions, the single approval step, live progress, cancel and resume, providers and models, results, memory, settings, and the planned future features.
- It decides and justifies the technical choices: Tauri or Electron, one main way for the app to talk to the engine, safe display of untrusted text, installers, signing, updates, no tracking by default, and accessibility.
- It lists what the engine cannot yet do for the app, sets a five-step roadmap starting with a read-only run viewer, and shows how the project can score well on the Kiroween criteria.
- You will know it works when every topic you listed has its own section, every claim about the engine points to an attached document or sits in the engine-gaps list, and nothing outside the spec folder has changed.

## Scope
narrow

## Baby PRD

### Problem
Harnessify runs today only as a command-line tool and an MCP server. There is no desktop app, and no written plan a teammate could build one from. The teammate needs a single product and engineering spec that says what the app shows, how it drives the existing engine, which desktop stack to use and why, what the engine is missing, and how the work supports the Kiroween entry, without inventing engine features.

### Users / who it's for
Primary reader: a teammate engineer who will build the desktop app from this spec. End users of the app: people who run Harnessify for any goal (not only code) with their own agents and API keys, on Windows first, with macOS and Linux supported. Secondary audience: Kiroween judges, who look at how well Kiro is used, the public repo and the demo.

### In scope
- A product and engineering spec for the Harnessify DESKTOP APP, written so a teammate engineer can build it; this run produces a spec only, not app code
- Product framing: Harnessify as a general-purpose, model-agnostic harness for any goal (bring your own agent plus API keys), the enhanced OSA: one prompt, then a plan with tagged assumptions, lock, research by an agent swarm with an independent cross-check, a spec written with a swarm of critics, ONE approval gate where risky assumptions are accept [OSA: truncated, the planner wrote 585 characters]
- The harnessify CLI (watch/status with a DONE or FAILED line and --json, resume, cancel, a start-of-run seat summary, notifications, a Kiro terms note) as the engine and basis of the desktop app, as the Claude Code and Codex desktop apps sit on their CLIs
- Starting a run from a prompt and files
- The plan and assumptions
- The approval gate: accept or correct risky assumptions, change seats and models
- Live progress tracking of every stage: research items per provider, spec critics, build turns per seat and phase, suite runs, the fix turn, reviewer verdicts, continuity checks, warnings, token and credit usage, notifications, the DONE or FAILED summary
- Cancel, carry on and resume
- Parallel build swarm views
- Providers and models: doctor, sign-in checks, model lists with credit multipliers and flags, seat and pool editor, independence notes, opt-in providers and the Kiro third-party-harness terms caveat
- Artifacts: research report with cross-check verdict, spec, decisions, handoffs, step 14 notes, diffs, evidence
- Project and global memory
- A validated config editor that never shows secrets
- The planned backlog features (model router, context layer, harness network, one specialty per harness, skills and plugins, teams), each marked as existing, in progress, or planned with its backlog section
- A decided and justified desktop stack: Tauri versus Electron, given a Node/TypeScript engine, Windows first, macOS and Linux supported
- A decided and justified way the app talks to the engine: spawn the CLI with --json and follow event logs, embed the engine, or use the MCP server; one primary path picked; no AI coding assistant in between
- Safe rendering of untrusted text
- Packaging, signing and auto-update
- No telemetry by default
- Accessibility
- An engine-gaps list
- Roadmap in this order: read-only run viewer first, then start/approve/cancel/resume, then providers/models/config, then swarm views and memory, then backlog items
- Guidance that helps the project score well on the attached Kiroween criteria: how well Kiro is used (specs, steering, hooks, MCP), public repo with licence and a root .kiro folder, demo under three minutes
- Engine claims grounded in the attached documents, with no invented engine features

### Out of scope
- App code
- Engine changes
- Publishing
- Creating or editing files under .kiro in this run (the spec describes them; see assumptions)
- Creating the public repository, choosing its licence file, or recording the demo video
- Buying signing certificates or setting up update servers
- Editing the attached input documents under docs/desktop-app/inputs/

### Acceptance criteria
1. A spec file exists at docs/desktop-app/harnessify-desktop-spec.md and is valid Markdown with a table of contents
2. git diff --name-only against the starting commit lists only Markdown files directly under docs/desktop-app/ and no file under docs/desktop-app/inputs/
3. The diff adds no source code file (no .ts, .tsx, .js, .rs, .json, .toml, .html or .css file is added or changed anywhere in the repository)
4. The spec contains a separately headed section for each of: starting a run from a prompt and files; the plan and assumptions; the approval gate; live progress tracking; cancel, carry on and resume; parallel build swarm views; providers and models; artifacts; project and global memory; the config editor; the planned backlog features
5. The approval gate section describes accepting a risky assumption, correcting a risky assumption, and changing builder and reviewer seats and models, and states there is exactly one approval gate
6. The live progress section has an entry for each of: research items per provider, spec critics, build turns per seat and phase, suite runs, the fix turn, reviewer verdicts, continuity checks, warnings, token and credit usage, notifications, and the DONE or FAILED summary
7. Each live progress entry names its engine data source with a citation to an attached document, or is marked as an engine gap that appears in the engine-gaps list
8. The providers and models section covers each of: doctor, sign-in checks, model lists with credit multipliers and flags, the seat and pool editor, independence notes, opt-in providers, and the Kiro third-party-harness terms caveat
9. The spec names all five providers: Claude Code, Codex, OpenCode, Antigravity and Kiro CLI
10. The artifacts section covers each of: research report with cross-check verdict, spec, decisions, handoffs, step 14 notes, diffs, and evidence
11. The config editor section states that values are validated before saving and that secrets are never displayed, and says how a secret field is shown instead
12. Each of the six backlog features (model router, context layer, harness network, one specialty per harness, skills and plugins, teams) is marked with exactly one of existing, in progress or planned, and names the backlog section or attached document it comes from
13. The stack section picks exactly one of Tauri or Electron and gives reasons that mention the Node/TypeScript engine, Windows first, and macOS and Linux support
14. The engine connection section picks exactly one primary path out of: spawn the CLI with --json and follow event logs, embed the engine, or use the MCP server; it gives reasons for rejecting or demoting the other two; and it states that no AI coding assistant sits between the app and the engine
15. The spec has separately headed sections for safe rendering of untrusted text, packaging, signing, auto-update, telemetry and accessibility
16. The telemetry section states that telemetry is off by default
17. The spec contains an engine-gaps list in which every gap names the app feature it blocks and the roadmap step it affects
18. Every statement about what the engine does carries a citation to an attached document (file name and section or heading); a reviewer sampling 20 engine statements finds none without a citation and none that the cited text contradicts
19. No engine command, flag, file or event is described as existing unless an attached document says so; anything else appears only in the engine-gaps list
20. The roadmap lists five steps in this order: read-only run viewer; start/approve/cancel/resume; providers/models/config; swarm views and memory; backlog items
21. Each roadmap step has its own list of checks that a teammate can answer yes or no by running the app
22. The Kiroween section addresses each of: specs, steering, hooks, MCP, a public repo with a licence, a root .kiro folder that is not git-ignored, and a demo under three minutes
23. The Kiroween section includes a demo outline whose timed parts add up to less than three minutes
24. The spec states its own out-of-scope list, which includes app code, engine changes and publishing
25. The Kiro terms caveat in the spec uses the wording given in the attached CLI spec and is marked as unverified against Kiro's own pages unless the research stage confirmed it

### Constraints
- Deliverable is a spec only: no app code, no engine changes, no publishing
- Engine claims must be grounded in the attached documents; engine features must not be invented
- The harnessify CLI is the engine and the basis of the app
- Exactly one primary path between app and engine, with no AI coding assistant in between
- The engine is Node/TypeScript (Node.js 22 or newer per the attached CLI PRD)
- Windows first; macOS and Linux supported
- No telemetry by default
- The config editor never shows secrets
- Roadmap order is fixed: read-only run viewer, then start/approve/cancel/resume, then providers/models/config, then swarm views and memory, then backlog items
- Must support the attached Kiroween criteria: Kiro use (specs, steering, hooks, MCP), public repo with an open-source licence and a root .kiro folder, demo under three minutes
- Attached rules give the submission deadline as 4 December 2026, 2:00 PM Pacific Time, and allow new projects only, with pre-existing work disclosed
- Backlog features must each be marked existing, in progress or planned, with their backlog section

### Research plan
- Topic: Desktop app over a Node/TypeScript command-line engine (Harnessify): stack choice, engine connection, safe rendering, packaging, signing, updates, ac [OSA: truncated, the planner wrote 202 characters]
- Time range: last 2 years
- Items:
  1. tauri-vs-electron-node-engine | Tauri versus Electron for an app whose engine is Node/TypeScript | With a Node/TypeScript engine and Windows first, what are the real differences between Tauri 2 and Electron in running a Node process (sidecar versus built-in Node), installer size, WebView2 and WebKitGTK behaviour, security model, and team effort, and which fits better? | modules: general-web, github-debug, stackoverflow
  2. app-to-cli-connection | Driving a CLI engine from a desktop app | What are the proven patterns for spawning a CLI with JSON output, following an append-only JSONL event log, and managing the process tree on Windows, macOS and Linux, compared with embedding the engine as a library or calling an MCP server over stdio, and how do published desktop apps that sit on coding CLIs do it? | modules: general-web, github-debug, stackoverflow
  3. safe-untrusted-text-rendering | Safe rendering of untrusted text in a desktop web view | How should model output, fetched research text, diffs, logs and Markdown be rendered so they cannot run script, load remote content, spoof the interface or reach privileged app functions (content security policy, sanitising, link handling, terminal escape codes, process isolation)? | modules: general-web, github-debug, stackoverflow
  4. packaging-signing-windows-first | Packaging and code signing on Windows, macOS and Linux | What installer formats, signing options and costs apply today (Windows certificates and cloud signing, SmartScreen reputation, macOS notarisation, Linux package formats), and what can a small open-source team do without paid certificates? | modules: general-web, stackoverflow
  5. auto-update-without-telemetry | Auto-update that is signed and sends no tracking data | How do the Tauri updater and Electron updaters verify updates, where can update files be hosted (for example GitHub Releases), how is a bundled or separately installed CLI engine kept in step with the app, and what network calls does an update check make? | modules: general-web, github-debug
  6. accessible-live-progress | Accessibility for live run tracking | What do WCAG 2.2 and WAI-ARIA require for live-updating status views, long logs, tree and timeline views, keyboard-only use, screen readers on Windows (Narrator, NVDA), high contrast and reduced motion? | modules: general-web, stackoverflow
  7. kiro-features-and-terms | Kiro specs, steering, hooks, MCP, powers and third-party harness terms | What are the current Kiro file formats and valid hook triggers under .kiro, how are specs, steering, hooks, MCP, custom agents and powers set up, and what exactly do Kiro's pricing and billing pages say about third-party automation harnesses? | modules: general-web, github-debug
  8. secrets-and-config-editing | Config editing that never shows secrets | How should a desktop app validate a config file against a schema, keep API keys out of the web view and logs, and use the operating system's credential stores on Windows, macOS and Linux? | modules: general-web, stackoverflow
- Official docs to read:
  - Tauri
  - Electron
  - Node.js
  - TypeScript
  - Model Context Protocol
  - Kiro IDE
  - Kiro CLI
  - Kiro specs
  - Kiro steering
  - Kiro hooks
  - Kiro powers
  - Kiro pricing page
  - Claude Code
  - Codex CLI
  - OpenCode
  - Antigravity
  - Microsoft WebView2
  - WebKitGTK
  - electron-builder
  - electron-updater
  - Tauri updater plugin
  - Tauri shell and sidecar plugin
  - Microsoft code signing (Trusted Signing and SmartScreen)
  - Apple notarization
  - WCAG 2.2
  - WAI-ARIA
  - Content Security Policy
  - DOMPurify
  - GitHub Releases
  - Devpost Kiroween 2026 official rules
- Academic searches:
  - (none)
- Prior-art searches:
  - tauri desktop app node sidecar spawn cli json events
  - electron desktop app wrapping coding agent cli jsonl event log
  - open source desktop gui for claude code cli
  - opencode desktop app tauri
  - codex cli desktop gui open source
  - multi-agent git worktree parallel agents desktop app
  - tauri updater github releases signed update example
  - kiro hooks steering specs example repository .kiro

## Assumptions
- [risky] The spec is written as Markdown in this repository at docs/desktop-app/harnessify-desktop-spec.md (with optional companion Markdown files in the same folder); the attached input files in docs/desktop-app/inputs/ are read but never changed.
- [risky] No files are created under .kiro in this run. This repository has no .kiro folder today, and the attached grading shows that Kiro files written by another tool lower the score, so the spec instead describes which Kiro specs, steering files, hooks and MCP settings the teammate should create with Kiro itself.
- [risky] The prompt does not say which repository will be the Kiroween entry. The spec is written repo-neutral, states the entry rules (new public repo, open-source licence, root .kiro folder, disclosure of prior work such as OSA) and does not create or choose a repository.
- [risky] No Kiroween category was stated. The spec recommends one category with reasons as a suggestion only and does not treat it as decided.
- [risky] Because the attached rules put the deadline at 4 December 2026, the spec treats the first roadmap step (read-only run viewer) as the target for the demo and marks later steps as after the deadline unless the teammate has time.
- [risky] None of the links in the prompt or attachments were opened at intake, and their contents are not guessed. Official pages are read in the research stage; any claim that depends on an unread link is marked unverified in the spec.
- [risky] Two attachments arrived cut off (osa-backlog.md after section DD2, and kiroween-rules-and-criteria.md partway through the official rules). The spec is written from the full files in docs/desktop-app/inputs/, and nothing is claimed about the unseen parts until they are read.
- [risky] The attached documents are the authority for engine behaviour. The engine source code in this repository may be read, without changing it, to confirm file and field names; where code and attached documents disagree, the spec records the difference and does not pick silently.
- [risky] Wherever the attached documents do not show an engine capability the app needs (for example approving or correcting assumptions from outside a chat assistant, changing seats at the gate, doctor output, model lists with credit multipliers and flags, streaming progress, memory files, credit usage), it goes in the engine-gaps list and is not designed around as if it existed.
- [risky] Backlog status (existing, in progress, planned) is taken only from the attached backlog and the v1 brief. Where no status or no backlog section can be found for a feature (for example teams, or one specialty per harness, which appears in the v1 brief), the spec says so and marks it planned.
- [risky] The Kiro third-party-harness caveat uses the wording from the attached CLI spec; it stays marked unverified unless the research stage confirms it on Kiro's own pages.
- [risky] The spec gives signing and update options with their costs and a no-cost fallback, and does not assume the team has or will buy certificates.
- [safe] The reader is an engineer comfortable with TypeScript and web interfaces who does not know the engine's internals, so the spec explains run files and stages before using them.
- [safe] Screens are described in words, tables and simple text layouts; no image or design files are produced.
- [safe] The spec is in English and uses plain language, with a glossary for engine terms such as seat, pool, phase, turn, handoff and continuity check.
- [safe] Each roadmap step gets its own yes-or-no checks so the teammate can tell when it is finished.
- [safe] The spec is detailed down to screens, states, data sources, error cases and security rules, and stops short of code, file-by-file layouts or near-code interfaces.

## Recommended questions
- (none)

## Original request (authoritative)

The person's own words, unedited. Where anything above differs from this, this request wins.

> Write the product and engineering spec for the Harnessify DESKTOP APP so a teammate engineer can build it; this run produces a spec only, not app code. Harnessify is a general-purpose, model-agnostic harness for any goal (bring your own agent plus API keys), the enhanced OSA (One-Shot Anything): one prompt, then a plan with tagged assumptions, lock, research by an agent swarm with an independent cross-check, a spec written with a swarm of critics, ONE approval gate where risky assumptions are accepted or corrected and the builder and reviewer models can be changed, then a build by builder and reviewer seats across providers (Claude Code, Codex, OpenCode, Antigravity, Kiro CLI) with a test-suite gate, a single fix turn and a review. It ships as a CLI and an MCP server; the `harnessify` CLI (watch/status with a DONE or FAILED line and --json, resume, cancel, a start-of-run seat summary, notifications, a Kiro terms note; its spec is attached) is the engine and basis of the desktop app, as the Claude Code and Codex desktop apps sit on their CLIs. The app must cover: starting a run from a prompt and files; the plan and assumptions; the approval gate (accept or correct risky assumptions, change seats and models); live progress tracking of every stage (research items per provider, spec critics, build turns per seat and phase, suite runs, the fix turn, reviewer verdicts, continuity checks, warnings, token and credit usage, notifications, the DONE or FAILED summary); cancel, carry on and resume; parallel build swarm views; providers and models (doctor, sign-in checks, model lists with credit multipliers and flags, seat and pool editor, independence notes, opt-in providers and the Kiro third-party-harness terms caveat); artifacts (research report with cross-check verdict, spec, decisions, handoffs, step 14 notes, diffs, evidence); project and global memory; a validated config editor that never shows secrets; and the planned backlog features (model router, context layer, harness network, one specialty per harness, skills and plugins, teams), each marked as existing, in progress, or planned with its backlog section. Decide and justify the desktop stack (Tauri versus Electron, given a Node/TypeScript engine, Windows first, macOS and Linux supported), how the app talks to the engine (spawn the CLI with --json and follow event logs, embed the engine, or use the MCP server; pick one primary path; no AI coding assistant in between), safe rendering of untrusted text, packaging, signing, auto-update, no telemetry by default, accessibility, and an engine-gaps list. Roadmap: read-only run viewer first, then start/approve/cancel/resume, then providers/models/config, then swarm views and memory, then backlog items. The spec must help the project score well on the attached Kiroween criteria (how well Kiro is used: specs, steering, hooks, MCP; public repo with licence and a root .kiro folder; demo under three minutes). Ground claims about the engine in the attached documents; do not invent engine features. Out of scope: app code, engine changes, publishing.

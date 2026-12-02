# Harnessify desktop app: spec handover

This folder holds the spec for the Harnessify desktop app, in Kiro's format. It contains no app code.

To use it, copy `docs/desktop-app/.kiro/` into the root of the app's own repository, so that the app repo has `/.kiro/specs/harnessify-desktop/` and `/.kiro/steering/desktop-app.md`.

## What is here

| File | What it is |
|---|---|
| `.kiro/specs/harnessify-desktop/requirements.md` | 21 user stories, each with numbered acceptance criteria in EARS form (WHEN ... THE SYSTEM SHALL ...), 141 criteria in total |
| `.kiro/specs/harnessify-desktop/design.md` | The architecture and the decisions behind it: stack, engine path, components, interfaces, security, packaging and signing, telemetry, accessibility, testing, backlog status, the 19 engine gaps with the exact CLI interfaces to add, and Kiroween guidance with a 170-second demo outline |
| `.kiro/specs/harnessify-desktop/tasks.md` | 38 ordered tasks, one pull request each, every one citing requirement numbers, grouped into the milestones v0.1 to v0.4 and Later, with yes-or-no checks per milestone |
| `.kiro/steering/desktop-app.md` | Short rules for agents working on the app |
| `inputs/` | The seven input documents the spec was grounded in |

## Where it came from (disclose this)

The spec was produced by **OSA run `94f78d8c-0aa2-4e3c-9a73-bd16309f69bf`**, which ran OSA's plan, research and spec stages with Claude Code on both seats. Its output is committed in this repo under `runs/94f78d8c-0aa2-4e3c-9a73-bd16309f69bf/`:

- `baby-prd.md`: the locked plan, with 17 assumptions, 12 of them risky.
- `research/report.md`: 38 research items. The independent cross-check verdict is **issues**: of 60 claims checked, 5 were contradicted, 1 was unsupported and 10 could not be verified, and 14 planted instructions were removed from the sources.
- `spec/PHASE_1_SPEC.md`: the decisions plus 12 implication criteria. No spec critics ran, because no provider pool was set.

That output was then converted by hand into Kiro's format and checked against the engine code at commit `d0ce603`. **This spec was not written in Kiro.** For Kiroween, list it as pre-existing work alongside the OSA engine, and build the app itself with Kiro.

## What exists today and what is planned

**Exists in the engine:**

- The `osa` CLI runs one prompt through plan, lock, research, spec, the gate, build and review. Its flags are `--file`, `--repo-dir`, `--level`, `--spec-only`, `--stop-after-spec`, `--yes`, `--accept-risky` and `--json`.
- `doctor --providers [--live] --json`, `memory ...`, `evidence --json` and the MCP server (`osa mcp`).
- An append-only event log at `.osa/runs/<id>/events.jsonl`.
- Run artifacts under `runs/<id>/`.
- Re-seating at the gate (MCP path), six provider adapters including `kiro-cli`, the research swarm, and the spec swarm when a pool is set.

**Specified but not built:**

- The `harnessify` bin and its `watch`, `status`, `resume` and `cancel` verbs, specified in `inputs/harnessify-cli-spec.md`.

**Missing for the app** (all listed in `design.md` § 14, with the exact interfaces to add):

- A terminal `run_finished` event.
- Approve, accept and correct from the CLI.
- Cancel from another process.
- A liveness heartbeat.
- A structured model catalogue with credit multipliers.
- A config schema and validate command.
- Turn, verdict and continuity events.

**Desktop app:** nothing exists yet. Every app feature is planned.

## Key decisions

- **Stack: Electron 45.x with TypeScript.** Its main process is Node, which matches the engine. It uses one Chromium on Windows, macOS and Linux, and needs no Rust or Node sidecar. Tauri 2 was rejected. `design.md` § 2 gives the reasons.
- **Engine path: spawn the CLI with `--json` and follow the event log.** Embedding the engine was rejected. The MCP server stays the route for assistants only. No AI coding assistant sits between the app and the engine.
- **Roadmap:**
  - v0.1: a read-only run viewer, which is the demo target.
  - v0.2: start, approve, cancel and resume.
  - v0.3: providers, models and config.
  - v0.4: swarm views and memory.
  - Later: backlog items.

## Where to start

1. Read `requirements.md` § Introduction and Glossary, then `design.md` §§ 1 to 3 and § 14.
2. Start at `tasks.md` task 1. v0.1 needs no engine change: it reads run folders, and the fixture runs come from run `94f78d8c`.
3. v0.2 is blocked mostly by GAP-01, GAP-04 and GAP-05. Raise them with the engine owner early.
4. Kiroween: the deadline is 4 December 2026, 2:00 PM PT. Follow `design.md` § 15.1, "Minimum to submit", in order.

## Unverified items to check before relying on them

- The Kiro file formats and hook trigger names. The research could not reach kiro.dev.
- The Kiro third-party-harness terms sentence.
- Whether electron-updater 6.8.x sends any persistent identifier.
- SignPath Foundation's conditions.
- All prices, dated 2 December 2026.

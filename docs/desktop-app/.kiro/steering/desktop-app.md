---
inclusion: always
---

# Harnessify desktop app: rules for agents

The spec lives in `.kiro/specs/harnessify-desktop/` (requirements, design, tasks). Read the task you are working on and the requirements it cites before you write code. Do not copy the spec into other files.

## Product boundaries
- The app is a shell over the engine CLI. It never embeds the engine, never calls a model, and never puts an AI assistant between itself and the engine.
- Primary path: spawn `node <engine>/dist/cli/main.js ... --json` with an argument array and `shell: false`, and follow `.osa/runs/<id>/events.jsonl` by byte offset. Never launch the Windows `.cmd` shim. Do not use the MCP server as the app's path.
- Engine files are read-only. The one exception is `osa.config.json`, which is written only through the ConfigStore (validated, atomic, unknown keys preserved).
- Do not invent engine features. If the app needs something the engine does not do, use the engine-gap entry in `design.md` § 14 and its "until it exists" behaviour. Never fake a command, and never edit run files to force a state.
- Never pass `--yes` or `--accept-risky` unless the user explicitly opted in for that one run.

## Security
- Treat every engine, provider or run-folder string as untrusted. Use text nodes by default. Markdown goes only through `SafeMarkdown`, which runs DOMPurify last. There is no `dangerouslySetInnerHTML` anywhere else.
- Keep the renderer sandboxed (context isolation on, no Node). Each IPC method is typed, and every handler checks the sender and validates its arguments.
- Resolve any path that comes from engine data with `realpath`, and only open it if it lies inside the run folder.
- Never display, log or serialise a secret. Secrets go through `safeStorage` and are passed only into the environment of engine child processes.
- No telemetry. The only network calls are the update manifest and download, and links the user has confirmed.

## Quality
- Write in TypeScript with strict options. Every PR maps to one task in `tasks.md` and ticks it when merged.
- Write tests first for the tailer, status derivation, the path guard, the ConfigStore and the sanitiser. Use fast-check for invariants. End-to-end tests run against the fixture runs and never against real providers or the network.
- Accessibility is part of done: keyboard first, one polite status region, a `role=log` timeline, and never colour alone.
- Write plain English in the UI. Show exact engine reasons and exit-code names.

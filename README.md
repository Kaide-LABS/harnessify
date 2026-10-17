# OSA -- One-Shot Anything

> **Formerly `multi-loopr`.** The CLI binary is now `osa`. The `multi-loopr` command still works as a
> deprecated alias: it prints one notice line and forwards to `osa`. The MCP server is now named `osa`;
> a registration under the old `multi-loopr` name keeps working for one release (`osa setup` tells you
> how to migrate it). Project config is `osa.config.json`; the old `multi-loopr.config.json` is read as a
> fallback with a deprecation warning. The on-disk data directory is still `.multi-loopr/` (renaming it
> would orphan existing run data and chat logs).

OSA is a local, headless harness that runs loopr's spec discipline across three AI coding provider CLIs --
Claude Code, Codex CLI, and Antigravity CLI -- on a single repository, without depending on a hosted or closed
orchestrator. It uses each provider's own existing (BYOA) credentials, runs entirely on the
operator's own machine, and hands a loopr-disciplined build phase off from one provider's agent
to the other so the second genuinely continues the first's work.

A `osa run --config <path>` command dispatches one loopr phase's sequential turn sequence.
`run` mechanically enforces that every turn genuinely references loopr's own `baby_prd.md`/
`context.md`/phase spec, and that the reviewer turn genuinely produces the next loopr artifact. By
default, the two configured providers alternate through the executor and reviewer roles, with the
reviewer defaulting to whichever provider did not produce the diff under review. An operator may
instead pin either provider exclusively to the executor role or exclusively to the reviewer role
via the run config's `role_pins` field, producing clean single-role separation instead of the
default alternation; an impossible pinning is rejected before any turn is dispatched, and a pinning
that would force a reviewer to review its own prior work is surfaced plainly in the run's own
output rather than silently proceeding.

Antigravity CLI requires operator-configured authentication via either headless mode
(`modelProvider: "gemini"` and a non-empty `GEMINI_API_KEY`) or a signed-in Google account
(subscription) session (`agy`'s own sign-in flow, observed from `~/.gemini/oauth_creds.json`).
osa only observes that state; it never configures credentials.
`osa evidence --repo-dir <path> --run-id <uuid>` independently re-derives PRD AC1 (continuity),
AC2 (clean completion), and AC3 (artifact reference and production) from a completed run's own
persisted handoff records, offline and without trusting anything the run itself reported live.
`osa mcp` starts a local, stdio-only Model Context Protocol server that exposes the same
`run`/`drive`/`doctor`/`evidence` capabilities as MCP tools, so an MCP-capable client (Claude Code,
or any other MCP host) can drive a phased build conversationally without hand-constructing a config
file and shelling out to the CLI directly. Every tool call does exactly what the equivalent CLI
invocation would do -- it is a thin translation layer over the same commands, not a second
orchestration engine.

## Setup

`osa setup` registers three stdio MCP servers into your Claude Code configuration in one
non-interactive command: `osa`'s own server, plus two optional research servers,
`arxiv-mcp` and `paper-search-mcp`, that give loopr's own Step 10 research pass access to arXiv and
broader academic search. All three are registered at `user` scope, so the registration is not tied
to any one project directory. Each server is attempted independently and verified afterward with an
independent `claude mcp get` check -- a registration is only ever reported as "registered" once that
check confirms it, never from `claude mcp add`'s exit code alone.

**arXiv and paper-search are optional -- osa works fully without them.** If either cannot be
installed on your machine (no `uvx` and no importable Python module), `setup` skips it by name with
a plain-language reason and a copy-pasteable remediation line; it never fails the command, and a
subsequent `run`/`drive` invocation still completes exactly the same either way. Re-running
`osa setup` at any time is safe and idempotent: an already-registered server is left alone.

## Examples

`examples/toy-build/` is a small, real, two-file Node.js CLI build (`wordcount.mjs`) with its own
loopr artifacts, meant to be driven end to end through `osa run` then `osa evidence`
as a live demonstration of the full cross-provider handoff. See `examples/toy-build/README.md` for
the exact, copy-pasteable procedure. This README makes no claim that a live toy-build run has been
performed on any particular machine; whether one has is recorded in `COMPREHENSION.md`.

## Persistent chat log

Every `osa run` and every `osa drive` invocation writes a durable,
appended-as-it-goes, **verbatim** log into the **target** repository: `.multi-loopr/chat-log/<id>.jsonl`,
one file per standalone `run`, one file per whole `drive` (every phase of one drive shares the same
file, so it reads in real dispatch order).

Each line is one JSON object: an `entry_kind` of `"prompt"` (the exact constructed prompt, written
before the provider process is spawned) or `"response"` (the full captured stdout/stderr, written
immediately after), plus which provider and abstract model tier handled the turn, the operator's
model override if any, the run id, phase, turn index, role, the turn's own spec reference, and its
real outcome. **Turns that failed, halted, timed out, or were rejected by the continuity gate are
logged identically to successful ones** -- osa never skips or shapes these entries by
outcome, because they are usually the entries an operator most wants.

The chat-log directory is **gitignored by default**, via a directory-local `.gitignore` osa
manages inside `.multi-loopr/chat-log/`. To make it trackable, set `"chat_log_gitignored": false` in
your `run`/`drive` config and run again -- osa will remove the managed ignore file and the
logs become trackable by git.

**osa does not claim the log is safe to commit.** It is a verbatim record of everything the
provider CLIs actually emitted, and captured stdout is a known credential-leakage channel. osa
flags credential-shaped content it recognises (`sk-`, `ghp_`, `xoxb-` prefixed tokens) as a warning,
but never redacts, masks, or alters the payload, and that detector is explicitly advisory -- it will
miss a credential of any other shape. Read a log before you make it trackable.

## Requirements

- Node.js `>=24.0.0`

## Scripts

- `npm run typecheck` -- type-checks the project with `tsc -p tsconfig.json`.
- `npm run test` -- runs the test suite with Node's built-in test runner.
- `npm run check` -- runs `typecheck`, then `test`, then `doctor --boundary`.

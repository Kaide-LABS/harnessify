# Baby PRD

## TL;DR
Operators who already use Google's Antigravity CLI as their coding-agent provider can select it
inside multi-loopr's own run/drive workflows -- as executor, reviewer, or either role in a
role-pinned two-provider build -- the same way claude-code and codex-cli work today. Today
Antigravity CLI cannot be named in a RunConfig/DriveConfig at all; PROVIDER_IDS is a closed,
hardcoded two-member enum. The outcome is: a third real provider identity recognized end-to-end
(config validation, role pinning, prompt construction, process invocation, result interpretation,
chat-log capture, boundary/conformance checks) -- not a stub, not partial recognition in only some
of those schemas. -- 1 acceptance criterion(ia), 1 scope edge(s) named.

## Problem statement
Operators who already use Google's Antigravity CLI as their coding-agent provider can select it
inside multi-loopr's own run/drive workflows -- as executor, reviewer, or either role in a
role-pinned two-provider build -- the same way claude-code and codex-cli work today. Today
Antigravity CLI cannot be named in a RunConfig/DriveConfig at all; PROVIDER_IDS is a closed,
hardcoded two-member enum. The outcome is: a third real provider identity recognized end-to-end
(config validation, role pinning, prompt construction, process invocation, result interpretation,
chat-log capture, boundary/conformance checks) -- not a stub, not partial recognition in only some
of those schemas.

## Acceptance criteria
- 1. Author a RunConfig with provider "antigravity-cli" (executor or reviewer role) and run `multi-loopr
   run` against a real target repo. It must not be rejected at config-validation time (zod schema
   accepts the new enum member), and the process must actually invoke the real Antigravity CLI binary
   (observable via the recorded chat-log entry's provider/model fields and the actual subprocess
   invocation, not a mocked stand-in).
2. Run a two-provider role-pinned build (`role_pins: {"claude-code":"executor","antigravity-cli":
   "reviewer"}` or the reverse) end-to-end via `drive`, across at least two phases, and confirm the
   handoff between providers works: reviewer's output is correctly interpreted, boundary/conformance
   checks run against Antigravity's own output the same way they do for the existing two providers,
   and the chat log records both providers' turns with correct provider/model attribution.
3. Confirm Antigravity CLI can run headless (no browser OAuth) using its Gemini-API-key auth mode --
   this is the mode multi-loopr's existing no-interactive-prompt design constraint actually requires;
   a provider that can only authenticate via an interactive browser flow fails this project's B6
   boundary rule (observe auth, never trigger interactive setup).
4. Grep `PROVIDER_IDS`, `ProviderId`, and every zod schema/type that currently hardcodes
   `["claude-code", "codex-cli"]` -- confirm the third value is present everywhere the existing two
   are, with no schema left silently excluding it (RunConfig, DriveConfig, role_pins,
   model_overrides, any CLI arg parser, any MCP tool schema).
5. Run the existing test suite plus new adapter-specific tests mirroring `claude-code.ts`/
   `codex-cli.ts`'s own test coverage (preflight, buildInvocation, interpretResult) -- all pass, no
   regression in the two existing providers' own behavior.

## Scope edges
- **out**: Out of scope for this feature:
1. Antigravity's desktop app, SDK, and enterprise cloud integration -- only the standalone CLI binary
   (the thing that can be shelled out to, mirroring how claude-code.ts/codex-cli.ts invoke their own
   CLIs) is in scope.
2. Antigravity's own Agent Skills/Hooks/Subagents/"Antigravity plugins" system -- multi-loopr never
   uses a provider's own agent-orchestration features; it only needs the CLI's prompt-in/response-out
   exec contract, same as the existing two adapters.
3. Interactive browser-OAuth or system-keyring auth flows -- only the headless Gemini-API-key auth
   mode is supported. multi-loopr's B6 boundary rule (observe auth, never trigger interactive setup)
   already forbids driving any interactive sign-in; this is not a new restriction being invented for
   Antigravity, it is the existing rule applied to a new provider.
4. Generalizing role_pins/model_overrides beyond the current two-slot (executor/reviewer) model to
   support three or more providers active in a single run/drive invocation. This feature adds a third
   *selectable* provider identity to the existing two-role structure; it does not redesign role
   pinning to support N concurrent providers.
5. Any Gemini CLI compatibility/migration shim. Antigravity CLI is a distinct, separately-installed
   binary that replaces Gemini CLI at the vendor level -- multi-loopr never supported Gemini CLI and
   is not adding a migration path from it.
6. The `multi-loopr setup` installer's own bundling logic being extended to auto-install Antigravity
   CLI itself (mirroring how it does not install Claude Code or Codex CLI today) -- setup can wire up
   MCP registration once Antigravity is a recognized provider, but it does not become responsible for
   installing the Antigravity binary. -- user-stated

## Boundary
PROPOSED BOUNDARY (draft -- confirm or tweak at Gate 2)

This build covers: recognizing Google's Antigravity CLI as a third, fully-fledged provider identity across multi-loopr's existing two-provider architecture -- config validation, role pinning, prompt construction, process invocation, result interpretation, chat-log capture, and boundary/conformance checks -- so it can be selected as executor or reviewer in `run` and `drive`, on equal footing with the existing claude-code and codex-cli providers. This means widening the closed PROVIDER_IDS enum (and every zod schema/type that currently hardcodes the two existing provider names) to include Antigravity, and writing a new adapter conforming to the existing ProviderAdapter interface, exercising the CLI only via its headless Gemini-API-key auth mode (no interactive browser or system-keyring sign-in is ever triggered, per this project's existing B6 boundary rule applied to the new provider). A two-provider role-pinned build using Antigravity alongside one of the existing providers, across a real multi-phase drive, is in scope as the acceptance test for this.

This build does not cover: Antigravity's desktop app, SDK, or enterprise cloud integration (CLI binary only); Antigravity's own Agent Skills/Hooks/Subagents/plugin system (multi-loopr only uses a provider's prompt-in/response-out exec contract, never its own orchestration features); any interactive browser-OAuth or keyring auth flow; generalizing role_pins/model_overrides beyond the current two-slot executor/reviewer structure to support three or more concurrently active providers; any Gemini CLI compatibility or migration path (Antigravity is a distinct, separately-installed replacement, and multi-loopr never supported Gemini CLI); and extending the `multi-loopr setup` installer to auto-install the Antigravity binary itself (setup may wire up MCP registration once Antigravity is a recognized provider, but does not become responsible for installing it).

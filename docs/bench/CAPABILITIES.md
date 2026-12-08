# Can the swarm be benchmarked from the cloud environment?

Checked on 2026-12-08 in a Claude Code cloud session (Linux, Node 22). Only harmless commands were used: `--version`, `osa doctor`, and one prompt of a few tokens to `claude`. No secret, account name or token is written here.

**Short answer: no, not today.** The build swarm needs two *different* building providers. This environment has one.

## What is installed and usable

| Provider | CLI | Found | Version | Signed in | Works non-interactively |
|---|---|---|---|---|---|
| Claude Code | `claude` | yes | 2.1.339 | yes (`osa doctor`: "authenticated") | yes: `claude -p "Reply with the single word ok" --max-turns 1` answered `ok`, exit 0 |
| Codex CLI | `codex` | no | - | no | no |
| OpenCode | `opencode` | no | - | no | no |
| Kiro | `kiro-cli` | no | - | no | no |
| Antigravity / Gemini | `antigravity`, `gemini` | no | - | no | no |
| Copilot | `copilot` | no | - | no | no |

`osa doctor` (after `npm ci && npm run build`) agrees: claude-code is in range and authenticated; codex-cli, antigravity-cli, opencode-cli, copilot-cli and kiro-cli are "not found". There are no credential folders for the other CLIs and no API-key variables for them in the environment. The npm registry is reachable through the environment's proxy, so the other CLIs could be installed at session start; installing is not the blocker, signing in is.

## What the swarm needs

From `docs/osa/DEFAULT_CHANGES.md` ("Swarm speed and part shape", item 3): the two parts of a phase run at the same time only when two different building providers each have a free slot (neither pinned to the reviewer role). One provider with one slot builds the parts one after the other, and one provider with a pool of 2 or more slots is a different shape, not the one the objective describes. With only `claude` there is no second building provider, so the swarm cannot engage in the way the owner's objective describes, and simulating one provider as two would not measure the real thing. Nothing was simulated.

A second condition: the swarm also refuses to run until a parallel-parts gate record exists for the exact build (`OSA_PARALLEL_GATE`, `src/osa/parallel-gate.ts`), which is meant to be earned by three real passing runs. Nothing in the repository writes that record outside of tests. The benchmark harness writes a benchmark-only record to a temporary file so the swarm can be measured at all (see `bench/README.md`); the owner should decide whether that is acceptable.

## What the owner would have to add to the cloud environment

1. A second agent CLI in the environment image or its setup script. The cheapest is `codex` (`npm i -g @openai/codex`), then `opencode` or the Antigravity CLI.
2. A way for that CLI to sign in without a person at a terminal: an API key or token stored as a secret environment variable of the cloud environment (for Codex, an OpenAI API key), never in the repository. Interactive browser logins cannot be completed in a scheduled cloud session.
3. Outbound network access from the environment to that provider's API host (the environment's network policy must allow it; the npm registry already works).
4. A spending decision. The harness prints an estimate (about 1.5 million tokens, about $15 at a placeholder rate, for 5 tasks once) and refuses to start real mode without `--confirm-spend`. That estimate is a guess, not a measurement.

When that is done, `node dist/cli/main.js doctor` should show two providers as authenticated, and the proof run is `node bench/run.ts --mode real --proof --providers <a>,<b> --confirm-spend`.

## Not verified

- Whether `claude` keeps working with the same sign-in for a long multi-turn build (only a one-turn prompt was run).
- Whether a real swarm run completes at all; the swarm has never been run with real providers (`DEFAULT_CHANGES.md`: "The wall-time, token and missed-defect targets are unmeasured").

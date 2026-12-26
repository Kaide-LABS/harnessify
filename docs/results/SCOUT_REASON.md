# The search says why the cheap model failed

**Repaired.** A failed call now says why, in text, `--json` and the MCP server: wrong key in the environment (its name, never its value, and how to try without it in cmd, PowerShell and a Unix shell), not signed in, usage limit (with the time if given), no network, model not available; otherwise the program's first line, cleaned, at most 200 characters. A failed call that reports a cost of 0 goes back to the day's limit. `hfy scout on` and `status` warn of `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN`. `START_SEARCH.md` has its sentence. Also, beyond the task: the scout's program gets `CLAUDE_CODE_MAX_RETRIES=2` unless it is set, because without a network Claude Code otherwise retried past the scout's time.

**Shown.** New tests in `src/scout/why.test.ts` and one in `src/mcp/server.test.ts`; six new or changed tests fail on the old code. Claude Code 2.1.358 against a local stand-in: wrong key, no network and unknown model gave their sentences. Locally 1465 tests, 0 failed, 53 skipped; types of `src/scout` and `src/mcp` pass.

**Not solved.** Not tried on the real Windows computer or with the real provider's errors. Other versions may word errors differently; then the first line is shown. An order to an AI that the guard's patterns do not know would pass, quoted as the program's words. A short rate limit (429) shows the program's own line. The HTTP kinds are unchanged.

**One paid call, against the instruction.** A probe of the "not signed in" case, run without the stand-in's address, reached a real model: one short answer, reported cost $0.0004.

**Code commit:** `f9fd793e30fb47dee9d91c0bfca63bc39e891a40`. **Online:** <https://github.com/Kaide-LABS/harnessify/actions/runs/51977249881>: all jobs green, the Windows ones too; `layer (macos-latest)` got no machine (cancelled).

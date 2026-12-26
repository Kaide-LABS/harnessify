# Review of the cheap scout, first part (`4eae31b`)

One blocker. The rest held up well. Linux, Node 22.24.0, Claude Code 2.1.356 with a local stand-in for the model; no paid calls.

## Blocker

**1. A run where no test passed is reported as PASS. CONFIRMED.**
With Node 22's default output through a pipe (TAP), `hfy scout check 'node --test t.test.js'` gave:

- two tests, both skipped: `verdict=PASS exit=0 tests_passed=2`
- one test marked `todo` whose assertion fails: `verdict=PASS exit=0 tests_passed=1`
- another tool printing `1..2` and two `ok N ... # skip` lines: `verdict=PASS tests_passed=2`

The same skipped file with `--test-reporter=spec` gives `NO_TEST_SEEN`. Cause: `src/scout/run.ts`, `seen = ran + (plan > 0 && ran === 0 ? tap : 0) - hollow`. When the runner says `# pass 0`, every `ok`/`not ok` line is counted instead, skipped and todo ones included. A suite that skips itself (say, no database) looks passed to the leading model. Suggested fix: no fallback when the output has a `# pass` line, and never count `# SKIP`/`# TODO` lines as passed. Keep `tap` as it is for the "planned more than reported" check. Add these three cases to the tests.

## Fix later (all CONFIRMED unless marked)

- A project folder moved or renamed after `on`: `off` says "not on" and leaves both helpers and the hooks; `on` then refuses because of them. The hooks find no record, so (from the code) nothing holds the helpers there.
- `status` gives no warning when the `PreToolUse` hook was removed by hand, yet still says what it "can promise". It checks only that the tag is somewhere in the file.
- `status` gives no warning for `ANTHROPIC_DEFAULT_HAIKU_MODEL`: helpers then ran on the model it named (an Opus id here). The "last run" line does show it.
- `on` writes install paths (often holding the user name) into a `settings.local.json` that git already tracks, without saying so. `off` restores it.
- `layer.db` keeps the checker's task and the finding's question unredacted (a made-up token stayed in both). `DB_PASS=...` stayed in a kept log. All are outside the project, in owner-only folders.
- The question key drops "a" and "an" even when they are names: "what value does a get" answers "what value does get".
- SUSPECTED (code only): a reader answer's ids and `path:line` beyond the first 30 of each kind are not checked and nothing says so.

## Checked

- Full suite: `# tests 799`, `# pass 766`, `# fail 0`, `# skipped 33`.
- Scout tests with Claude Code: `# tests 41`, `# pass 41`, `# fail 0`, `# skipped 0`. `tsc -p src/scout`: exit 0.
- Damaged a copy four ways (model left in, exit code ignored, TAP fallback removed, `off` following links), without the Claude tests: each made tests fail (1, 4, 1, 1).
- Online "unit tests" workflow: success on `4eae31b` and `d187306`.
- Cheap model: helpers ran on Haiku although the call named Opus, also from a subfolder, where the hooks ran too and a helper's `echo > file` wrote nothing. `CLAUDE_CODE_SUBAGENT_MODEL` without `_FORCE` did not replace it.
- `on` then `off` in a small repository with a settings file: file contents and folders identical (git's index left out). A permission added after `on` was kept.
- `hfy fetch` of a git-ignored `.env` served no text.
- Exit codes, early exit and a filter matching nothing did not pass in the cases tried (but see the blocker).
- Helpers have no edit tool. The check command itself can write files; the build report says so.
- Idle cost reproduced: 1474 characters, about 369 tokens, on the first request.

## Not checked

A real model, an interactive session and its permission questions, Windows and macOS, managed settings, gateways, newer Claude Code than 2.1.356, a helper continued with a later message, Jest/Vitest/Mocha/Go/Cargo run for real. The scout spec is not on this branch, so I could not judge what was built beyond the request.

MERGE VERDICT: NO

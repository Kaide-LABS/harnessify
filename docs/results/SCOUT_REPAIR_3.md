# The cheap scout: third repair

Both blockers and the two chosen points under "Fix later" are repaired, and `origin/main` is merged without a conflict. Last code commit: `acd5c98`. No real model was called.

| Fault | Before | After |
|---|---|---|
| Failed Node test file that ends with `after(() => process.exit(0))`; the same with `exit()`, an async `after`, a callback (`server.close(() => process.exit(0))`), beside a `describe`, `exit` from an ES import | PASS | UNSURE |
| Such a file started without `--test`, after a good one, in an npm script | PASS | UNSURE |
| A test script that sets `NODE_OPTIONS` anew, or uses `node --permission`: the scout sees no file end | PASS, also over the lost failure | UNSURE, says why |
| Linked work folder, scout on in the main folder only | helpers offered without hooks, nothing says so | still so, but `on` says it, and `status` there warns and names `hfy scout on` in that folder; the guide too |
| `status` and guide on helpers that the Agent tool did not start (Workflow tool, `context: fork`) | seemed promised | named as not promised |
| Passing test that prints `$ tool --dry-run` | NO_TEST_SEEN | PASS |

## Decisions

- **One rule instead of a list.** Each Node test process leaves a mark when it starts and signs it off only when it ends in order: Node had nothing more to do, or Node ended it itself (`--test-force-exit`). PASS needs marks, and all of them signed off.
- **Other ways to leave**, tried on Node 22, 24 and 26: `process.kill` of itself reads FAIL, and so does an exit code set to 0 in `after`; both did before. `process.reallyExit(0)` was PASS and is UNSURE by the same rule.
- **Price:** a passing file that calls `process.exit` is UNSURE, and so is an npm script such as `NODE_OPTIONS=... node --test`. The one expectation that said otherwise (`good.test.cjs`) is changed; its other half, a program under test that leaves, still stands.
- **Linked folders are warned about, not held.** I found no simple way to hold them: the review saw that a hook inside the helper file does not run there. `on` in the linked folder does hold.
- **Workflow tool: no refusal.** A hook sees only a script written in the call, not a saved one, so the promise was taken back instead.
- `--dry-run` in a line that npm or yarn shows counts only if the line names Mocha, the one supported runner known to have the flag.

## Tests

- The new and changed tests on the old code: `# tests 29`, `# pass 25`, `# fail 4`. They are the four that cover these faults.
- Scout tests with Claude Code 2.1.358 and the local stand-in, on Node 22.24.0, 24.24.0 and 26.15.1, each: `# tests 72`, `# pass 71`, `# fail 0`, `# skipped 1` (Windows only). One new test shows in Claude Code itself that a helper in a linked folder runs on Opus unheld, and on Haiku with the note after `on` there.
- Full suite, Linux, Node 22: `# tests 857`, `# pass 821`, `# fail 0`, `# skipped 36`. Types of `src/scout` and `src/limit`: exit 0.
- Real passing runs of Mocha (also `--exit` and TAP), Jest (also `--forceExit`), Vitest and `tsx --test` read PASS.
- `feat/find` at `a05264e` merges with this without a conflict; its tests were not run on the result.
- Online, on `acd5c98`: all 16 jobs green at the first run, the scout on Windows and macOS and with Claude Code on Linux and Windows included.

## Known limits

- A test file that starts its real tests in a program of its own, which leaves early with 0, still reads PASS (tried): what a test starts is the test's own business.
- If one script runs Node's tests twice and only one part sets `NODE_OPTIONS` anew, that part is not noticed.
- `node --test` with a plain helper file under `test/` stays UNSURE. The limits of the second repair stand.

## Not tried

A real model; an interactive session; `claude --worktree` itself (the test uses `git worktree add`); the Workflow tool; Windows and macOS on a machine of my own.

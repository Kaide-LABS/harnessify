# Third review of the cheap scout (`2575896`, code `12768d0`)

Two blockers. Everything the second review listed is repaired as described, except that the Node early-exit repair misses the commonest form. Linux, Node 22.24.0, 24.24.0 and 26.15.1, Claude Code 2.1.356 with a local stand-in for the model; no paid calls.

## Blockers

**1. A failed test still reads PASS when a Node test file ends with `after(() => process.exit(0))`. CONFIRMED.**
Real run: a small HTTP server, two async tests, the last one fails, then `after(() => { server.close(); process.exit(0); })`, a usual way to end a test that would hang. `verdict=PASS exit=0 tests_passed=1`, 3 of 3 times on each Node version. The same with `exit()`, in a `describe`, and (tried on 22) in an async `after` or a callback. Node loses the result and reports success too; the scout says it sees this.
Cause: `src/scout/early.cjs` registers its own `after` first, so `done` is true before the file's `after` runs, while results are still unsent.
Smallest repair tried: mark every `process.exit` of a test process unless the direct caller is Node itself (`--test-force-exit`). All these forms became UNSURE; normal runs and `--test-force-exit` stayed PASS (22 and 26). Price: one existing expectation fails (`good.test.cjs`, which leaves 200 ms after the end); a passing file that exits this way is UNSURE as well.
Same class: Mocha and Jest files that leave like this gave no PASS.

**2. In a linked work folder the helpers run unheld and unchecked, and nothing warns. CONFIRMED.**
Scout on in the main folder, then `git worktree add` or `claude --worktree`. Claude Code offers the main folder's `reader` and `checker` there, but does not run the hooks. With `model: "opus"` the reader ran on `claude-opus-5-6`; without a model, a checker answered "PASS all tests passed" having run nothing, with no note. `status` there says only "is off", and `on` in the main folder does not mention it. With the scout off everywhere the helper is not found. Older than the repair; earlier reviews tried only a worktree made by the Agent tool.
Cause: `find` and the hooks are per folder; Claude Code's search for helpers is not.
Smallest repair tried: a warning from `on`, and one from `status` in a linked folder ("on in the main folder, helpers offered here without hooks, run `on` here"). Both appear, and `on` in the linked folder does hold: Haiku, note present. It warns but does not hold. A hook inside the helper file did not run there.

## Fix later (CONFIRMED)

- The Workflow tool with `agentType: 'reader', model: 'opus'`: Opus, no note. The person must ask for a workflow and the leader must pick our helper, so uncommon; but `status` promises otherwise. Refusing such a script in a `PreToolUse` hook worked. A skill with `context: fork`, `agent: reader`, `model: opus` does the same, by the person's own text.
- New: a passing test that prints a line such as `$ tool --dry-run` gives NO_TEST_SEEN (PASS before). Uncommon, safe direction.
- `node --test` with a plain helper file under `test/` is UNSURE. Common, not new, safe direction.

## Checked

- Full suite: `# tests 842`, `# pass 806`, `# fail 0`, `# skipped 36`. `tsc -p src/scout`: exit 0.
- Scout tests with Claude Code: `# tests 69`, `# pass 68`, `# fail 0`, `# skipped 1`.
- Three damages, scout tests without Claude Code (`# tests 69`, `# skipped 5`): names compared with case (`# fail 2`), any program counts as a runner (`# fail 1`), early exit ignored (`# fail 1`).
- Merge `9472466`: the same tree as git makes by itself. `main` has 7 newer commits (writing limit); they merge without conflict, scout tests on that result: `# tests 69`, `# pass 64`, `# fail 0`, `# skipped 5`.
- Real passing runs read PASS: Mocha, Jest, Vitest, pytest, unittest, Node (TAP, spec), `go test -v`, `cargo test`. Go without `-v` reads NO_TEST_SEEN and says why. With a failing test each of these reads FAIL (but see blocker 1).
- Other spellings: Claude Code either refused the name or ran it on Haiku with the note. From a subfolder, through another helper, with a `name`, and with `CLAUDE_CODE_SUBAGENT_MODEL=opus`: Haiku, note present.
- `on` then `off`, 12 cases, contents, folders and rights the same: no settings, BOM and CRLF, empty file, own helpers, ignore list without a last line end or missing, no git, `on` twice, after use, moved, `git clean`, record lost. A permission added meanwhile stayed.
- Online (public API): all 16 jobs green on `12768d0` and on the head `2575896`.

## Not checked

A real model, an interactive session, Windows and macOS on a machine of my own, managed settings, gateways, a newer Claude Code, a helper continued by message.

MERGE VERDICT: NO

# The cheap scout: second repair

Both blockers and all points under "Fix later" are repaired, and `origin/main` is merged. Last code commit: `12768d0`; all its online jobs are green, the scout on Windows and macOS included. No real model was called.

| Fault | Before | After |
|---|---|---|
| `Reader`, ` READER`, `read_er`, `Checker` called with `model: "opus"` (Claude Code 2.1.356) | ran on Opus, answer not checked | Haiku, shell held, answer checked. Only letters and digits of a name count, in any case, in every hook |
| Test marker `abcd` | hex, found by chance in a hash | `zq-abcd`; every marker holds a `-` |
| `bash -o pipefail -c`, `eval`, `cmd //c`, `"bash" -c`, `$SHELL -c` over a failed step | PASS | UNSURE |
| `mocha --dryRun`; also in `MOCHA_OPTIONS` or in an npm script | PASS | NO_TEST_SEEN |
| Node test file that calls `process.exit(0)` on a timer | PASS | UNSURE |
| Folder moved, new one at its old place, `on` there | takes over the record; the moved folder can not be cleaned | two folders, each comes back byte for byte |
| The helper's own words in a finding | printed, "NOT CHECKED" | not taken, not kept, not printed |
| Text between two backticked spans | counts as a given command | does not |

## Decisions

- **PASS needs one plain call of a known runner** (`npm test`, `npx jest`, `pytest`, `node --test`, `go test`, `cargo test` and the like). There is no list of shells any more. The price: `cd sub && npm test`, `node my-tests.js` and `make test` are now UNSURE, and the answer says to run the runner alone. A build with no test in its output still reads NO_TEST_SEEN.
- **Helper's words: pointers only.** `--say` is gone. The reader's answer is asked to be one line per pointer, at most ten words each; that length is asked for, not enforced.
- **A folder is known by what `on` left in it**, not by its path. If the record is lost, `off` still takes everything out, but the settings file may get another layout.
- A name with a prefix (`hfy:reader`) is not ours: Claude Code does not start our helper for it.
- To see an early exit, a check loads a small file into Node's test processes through `NODE_OPTIONS`.
- Also closed: a Cargo test program that stops before its result line (hand-made output) is CUT.

## Tests

- Each fault was first shown by a failing test. For the marker, a count: 207 of 200000 random hashes held `abcd`.
- Full suite on Linux, in three parts: `# tests 283`, `# pass 261`, `# fail 0`, `# skipped 22`; `# tests 276`, `# pass 274`, `# fail 0`, `# skipped 2`; `# tests 284`, `# pass 271`, **`# fail 1`**, `# skipped 12`.
- The failure is `src/limit/limit.test.ts`, whose files are the same as on main. Its 12 tests passed; deleting a temporary repository afterwards failed (`ENOTEMPTY`). It failed again in the next run of that file alone, then passed three times (`# tests 12`, `# pass 12`, `# fail 0`). I did not see it on main in three runs. I suspect git's own background clean-up, have not shown it, and left it alone.
- Scout tests with Claude Code 2.1.356 and a local stand-in for the model: `# tests 69`, `# pass 68`, `# fail 0`, `# skipped 1` (Windows only). `tsc -p src/scout`: exit 0.
- Real Mocha 12 was run for its rows.

## Not tried

A real model; an interactive session; real Cargo and Go; Claude Code on macOS; a helper started by something other than the Agent tool.

Still wrong: `dry-run` in a Mocha config file gives PASS, and so can an npm script that hides its exit code. In a linked work folder whose `.claude` was deleted by hand, `off` leaves its lines in git's ignore list.

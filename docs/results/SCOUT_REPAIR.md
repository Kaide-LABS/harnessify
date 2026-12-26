# The cheap scout: repair after the review

The blocker is repaired, and so are all the points under "Fix later". The scout's tests now run on Windows and macOS. Last code commit: `07d9efe`; its online jobs are all green. No real model was called.

| Fault (same case before and after) | Before | After |
|---|---|---|
| Node: two skipped tests; a failing `todo`; another tool's `ok … # skip` lines | PASS | NO_TEST_SEEN |
| Node: a skipped test that prints `pass 3`; a test that holds only skipped tests; an empty file run from its own folder | PASS | NO_TEST_SEEN |
| Node spec output: a failing `todo` (Node 22) | UNSURE | NO_TEST_SEEN |
| `go test` without `-v`; with `-v` and every test skipped | PASS | NO_TEST_SEEN |
| unittest: only expected failures, or cut before `OK`; TAP from Mocha or Vitest, all skipped; a summary with no test line | PASS | NO_TEST_SEEN |
| A line of prose "2 passing lanes"; a Cargo `no_run` doc test; `mocha --dry-run` | PASS | NO_TEST_SEEN |
| `bash -ec '…; true'`, `cmd /c "… & exit 0"`, `pwsh -c` | PASS | UNSURE |
| Vitest "1 passed \| 1 expected fail" (a real pass) | NO_TEST_SEEN | PASS |
| Folder renamed after `on`: `off`, `on`, the hooks | "not on"; refused; helpers not held | cleans up; starts again; held |
| `PreToolUse` hook removed by hand | no warning | warning, "can promise: nothing" |
| `ANTHROPIC_DEFAULT_HAIKU_MODEL` set | no warning | warning |
| `on` writes paths into a file git would commit | silent | says so |
| Secrets in a checker's task, a question, `DB_PASS=…` | kept | not kept |
| "what does a get" and "what does get" | one key | two keys |
| More than 30 ids or lines in a reader's answer (was SUSPECTED; true) | rest silently unchecked | "NOT CHECKED: 3 more …" |
| Windows: `--test-name-pattern='a real one'`; `WANTED=1 node …` | NO_TEST_SEEN; FAIL | PASS; PASS |
| Windows: a failing check with `'x & exit 0 & y'` | **PASS** | FAIL |
| Several commands open a new layer at once (seen on the macOS job) | `database is locked` | all open it |

## What changes for the user

- **A pass needs evidence.** A summary of Node or TAP counts only beside a result line of a test that passed. **Go needs `-v`**, and the answer says so.
- **On Windows a check runs in Git Bash**, Claude Code's own shell there. Without Git Bash it runs in `cmd.exe`, and single quotes no longer hide a `&` from the judge.

## Recorded and hand-made output

Recorded from the real runners, installed in `/tmp`: Node 22.24.0 and 24.24.0, pytest 9.2.0, unittest (Python 3.10), Jest 30.5.2, Vitest 5.1.2, Mocha 12.0.3, Go 1.27.5, Cargo 1.101.0. Test cases named "hand-made" are not recordings. The fixtures are shortened.

## Test counts

- Full suite on Linux, run as `hfy scout check 'npm test'`: `# tests 821`, `# pass 787`, `# fail 0`, `# cancelled 0`, `# skipped 34`, `# todo 0`. The scout said `verdict=PASS tests_passed=786`: it does not count a test that holds only skipped tests.
- Scout tests, Linux: `# tests 63`, `# pass 59`, `# fail 0`, `# skipped 4`.
- The same with Claude Code 2.1.356 and the local stand-in: `# tests 63`, `# pass 62`, `# fail 0`, `# skipped 1` (Windows only).
- Online: scout tests on Windows and macOS, and the scout in Claude Code 2.1.358 on Linux and Windows, passed. Their printed counts need a sign-in and were not read.
- `tsc -p src/scout`: exit 0.

## Decisions I made

- "the" is still ignored in a question; "a" and "an" are not.
- The hooks and `off` find a moved folder through the record's name, written into the hook's arguments. A copy is cleaned and the first folder stays on.
- `hfy scout check` still exits 0 for NO_TEST_SEEN with exit code 0, so a build does not look failed. Only the printed verdict says pass.
- Failed tests of the Windows and macOS jobs are shown as annotations (`.github/annotate.mjs`), readable without a sign-in.

## PASS can still be wrong

A test with an empty body; output that forges a runner's summary and result lines; a script (`package.json`) that hides its exit code or adds `--dry-run`. A suite made mostly of skipped groups can read NO_TEST_SEEN although a test passed. Output such as `go test -json` or JUnit reads NO_TEST_SEEN.

## Not tried

- A real model, an interactive session and its permission questions; managed settings, gateways.
- Claude Code on macOS. On Windows: a machine without Git Bash, and a leading model that uses the PowerShell tool instead of Bash.
- A home folder with a space: covered by the tests' folders and a harness copy in such a folder, not by a real user account.
- Jest, Vitest, Mocha, pytest, Go and Cargo on Windows or macOS; their output was recorded on Linux only.
- Harnessify itself lying inside the project that is renamed: the hooks then cannot start, and nothing holds the helpers.
- A renamed folder without git whose hooks were also removed by hand: `off` cannot find its record.
- Whether the scout saves anything. `hfy find`, restarts and easy jobs are not built.

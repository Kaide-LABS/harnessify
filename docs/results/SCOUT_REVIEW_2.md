# Second review of the cheap scout, first part (`b12eee3`)

Two blockers, both small to repair. All seven "Fix later" points of the first review are gone. Linux, Node 22.24.0, Claude Code 2.1.356 with a local stand-in for the model; no paid calls.

## Blockers

**1. A helper named with a capital runs on the dear model, and nothing checks its answer. CONFIRMED.**
With the scout on, the leader's call `subagent_type: "Reader"` (or `"Checker"`), `model: "opus"`, ran that helper on `claude-opus-5-6`; the small letters ran on Haiku. Claude Code finds the helper whatever the case; `isHelper` in `src/scout/hook.ts` compares exactly. So the model is not removed, `status` still says "no helper has run here yet", and no "by plain code" note is put beside the answer: a "PASS, all tests passed" from such a checker arrived with no warning. The helper's shell was still held. Older than the repair. Repair: compare the name without case in the Agent hooks, and add this test.

**2. A test is red online on the reviewed head. CONFIRMED red; cause SUSPECTED.**
`scout (windows-latest)` failed on `b12eee3`: "no secret stays in the state folder", for the marker `abcd`. The same code passed on `07d9efe` (only the report was added since). `abcd` is valid hex and the state folder holds random hashes and ids: in 2903 runs of `on`, one record held `abcd` by chance. So the test is most likely flaky and not a leak, but I could not read the failing run's files. Repair: a marker that is not hex, for example `zq-abcd`.

## Fix later (CONFIRMED unless marked)

- A failed step is still PASS through `bash -o pipefail -c '…; …; echo done'` and `eval '…'` (run for real: a script that exits 1 without a runner's wording, after a passing test). `cmd //c "… & echo done"` (how Git Bash calls `cmd`), `"bash" -c` and `$SHELL -c` pass the judge the same way (fed made-up output). A failure that a runner names still gives UNSURE, which is why I do not call this a blocker.
- `mocha --dryRun` (real Mocha, the other spelling of `--dry-run`): PASS, 2 tests "passed", none run.
- Node's runner: a test file that calls `process.exit(0)` on a timer loses a later failing test; verdict PASS. `node --test` itself reports success here too.
- Move a folder, make a new one at the old path, run `on` there: the new one takes over the record. After its `off`, the moved folder says "is off", keeps helpers and hooks, and `on` refuses. The new folder's settings file is also rewritten in another layout (same content).
- Against the plan (4.1): the helper's own words are printed to the strong model (marked NOT CHECKED); the plan says pointers only.
- From the code only: text standing between two backticked spans of a task also counts as a command the checker was given.

## Checked

- Full suite, two runs on a loaded machine: `# tests 822`, `# pass 786`, `# fail 2`, `# skipped 34`; then `tests 821`, `pass 784`, `fail 3`, `skipped 34`. The three of the second run are time limits outside the scout (`measure.test.ts`, `time.test.ts`, `runs.test.ts`). Those three files alone: `tests 19`, `pass 19`, `fail 0`. I did not read the names in the first run.
- Scout tests with Claude Code: `tests 63`, `pass 62`, `fail 0`, `skipped 1` (Windows only). `tsc -p src/scout`: exit 0.
- Three damages, each in its own copy, without the Claude tests (`tests 63`, `skipped 4`): PASS without a result line (`fail 2`), moved paths not mapped (`fail 4`), question kept unredacted (`fail 1`).
- Real Mocha, Jest, Vitest, pytest, unittest, Node: skips, dry runs (except above) and early exits tried gave no PASS; plain passing runs still do.
- `on` then `off`: the same files for a tracked settings file (BOM, CRLF, a space in the path), a move, move then `on`, a copy, two work folders of one repository.
- The first review's points: move, removed hook, `ANTHROPIC_DEFAULT_HAIKU_MODEL`, tracked-file warning, secrets, "a" in a question, more than 30 lines. All behave as the repair says.
- Helpers: no edit tool; a shell write, `--db`, `--repo`, `scout on`/`off` and a command not given were refused. A worktree helper stayed on Haiku.
- Online (public API): all jobs green on `07d9efe`. The scout tests do run on Windows (54 to 61 s) and macOS (36 to 37 s); their counts need a sign-in.
- Beyond the plan: restarts, easy jobs and `hfy find` are not built. The `checker` helper is not in the plan. The plan's own phase 1 is `hfy cost`, so "first part" here means the build report's scout.

## Not checked

A real model, an interactive session and its permission questions, Windows and macOS on a machine of my own, real Go and Cargo, managed settings, gateways, a newer Claude Code, a Harnessify folder inside a renamed project. A continued helper could not be tried (no `SendMessage` in this client run).

MERGE VERDICT: NO

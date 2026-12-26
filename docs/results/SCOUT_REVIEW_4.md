# Fourth review of the cheap scout, short (`42914f4`, code `acd5c98`)

No blocker. Both blockers of the third review are gone: a failed Node test file that ends itself early no longer reads PASS, and linked work folders are now warned about. Ordinary passing projects still read PASS. Linux, Node 22.24.0, 24.24.0 and 26.15.1, Claude Code 2.1.358 with the local stand-in for the model; no paid calls. Only the points of review 3 and what this repair touched.

## Blockers

None.

## Checked

**1. Failed runs that end early: never PASS** (ten files, each on the three Node versions).

- Forms of review 3: `after` with `process.exit(0)` and a server, with `exit()`, async in a `describe`: UNSURE. So is the server one through `npm test`-style scripts, `tsx --test` and `c8`. The callback form is in the repair's own tests, which pass.
- My own: exit on a timer during a test, and exit from an `uncaughtException` handler: UNSURE. `setImmediate` in `after`, `beforeExit`, exit code set to 0 at the end: FAIL. A test that never settles, with an exit in the `exit` event: FAIL on 22, CUT on 24 and 26.
- Started as `node file.js` without `--test`: NO_TEST_SEEN on 22, UNSURE on 24 and 26.

**2. Ordinary passing runs: PASS on all three versions.**

- Node's runner: `node --test`, npm scripts, spec output, coverage, `c8`, `nyc`, `--test-force-exit`, `cross-env NODE_ENV=test`, a server closed in `after`, a test that starts a program or worker that exits, a test that mocks `process.exit`.
- TypeScript: `tsx --test` in a script, `node --import tsx`, type stripping, `tsc` first and then the tests.
- Mocha (also `--exit`, `nyc`), Jest (also `--forceExit`, `NODE_OPTIONS=--experimental-vm-modules`), Vitest, pytest.
- On Node 22 only: Express in an ES module project, `ts-node`, `ts-jest`.

UNSURE among passing runs: only the cases under "Fix later".

**3. Marks.** Eight checks at once in one project, four good and four bad: each got its own right answer, the project was unchanged, no mark folder stayed. A read-only or missing temporary folder: the bad file stays UNSURE, a good one PASS. State folder full: hfy stops with an error, or the bad file is UNSURE; never PASS (tried with 0 to 6 free file entries, and with no free bytes).

**4. Linked folder.** `on` in the main folder says it; `status` in the linked folder warns and names the command to run there; after `on` there the warning is gone, after `off` there it is back, and with the scout off everywhere or in an unrelated repository there is none. The guide says the same. The Claude Code test shows it for real: Opus unheld before `on` there, Haiku with the note after.

**5. Tests.**

- New tests on the old code (`2575896`): `# tests 29`, `# pass 25`, `# fail 4`, the four that cover these faults.
- Full suite, Node 22: `# tests 857`, `# pass 821`, `# fail 0`, `# skipped 36`. Claude Code tests of the scout on 22: 5 of 5.
- All scout tests with Claude Code on 24 and on 26, each: `tests 72`, `pass 71`, `fail 0`, `skipped 1`.
- Types of `src/scout` and `src/limit` (TypeScript 6.0.3): exit 0.
- Online, `acd5c98`: 16 of 16 jobs green. Those of `42914f4`, which adds only the report, were still waiting when I looked.
- `origin/main` (`2b7cc1d`) is already contained in `feat/scout`, so there is nothing to conflict.

## Fix later (all in the safe direction: UNSURE although all is well)

- A script that sets `NODE_OPTIONS` anew before `node --test`. The report names it and the message says what to do.
- `node --test` with a plain helper file under `test/`. Common, known since review 3. The message could name the file and suggest a pattern such as `node --test "test/**/*.test.js"`.
- `npx tsx --test a.test.ts` typed directly: `tsx` is not in the list of known runners. In an npm script it reads PASS. Not from this repair.
- A check killed with `kill -9` leaves its small mark folder in the state folder, not in the project. The code removes it when the record of that run grows old; I read that and did not wait for it.

## Not checked

A real model; an interactive session; `claude --worktree` itself (`git worktree add` was used); the Workflow tool; Windows and macOS beyond the online jobs; pnpm and yarn; parts that earlier reviews passed; the limits that the repair report names, which I took as stated.

MERGE VERDICT: YES

# Adapt phase 0 "Mirror": the third repair

Branch `feat/adapt-mirror`, 2026-12-26. Last code commit `740eae7`. **Use** as before.

One function, `held` in `layer/holds.ts`, answers what is still held and where, for the whole computer or for one folder. The sentences about the computer and about a folder's records and changes take their answer from it, and say which of the two they mean.

| Fault (same made-up case) | Before (`c13239e`) | After |
|---|---|---|
| **Blocker:** change in one project, `show` from another | "Nothing is recorded" | "No source is switched on, on this computer", and names the change and its folder |
| `forget project` while another folder in the ledger can not be looked at | "It did not work: EACCES", nothing removed | removes its own records, names the other folder |
| `undo` after a rename, with an empty folder at the old path | done, marked undone | refused; the change stays on record |
| Pipe as `.git/worktrees/x/gitdir`, `forget project` elsewhere | hangs (stopped after 15 s) | answers |
| `show` when the record folder may not be read | "0 events" | "The record … can not be read", with the file |
| A change in a folder below, no repository | no test noticed a break | a test does |

**Tests.** `layer/held.test.ts` runs every command named in `adapt --help` in 28 states and checks each sentence of this kind against the files. A sentence it does not know also fails it.

- `held.test.ts`, alone: `tests 32, pass 32, fail 0, skipped 0`
- `npm test`, load about 12: `tests 456, suites 7, pass 450, fail 2, cancelled 0, skipped 4, todo 0`. The two failures are timing tests of the recorder's hook, not touched here; those tests passed 3 of 3 times alone.
- `tsc -p src/adapt/layer` and `collect`: exit 0. Online on `740eae7`: all 18 check runs succeeded.
- Nine deliberate damages. Three went unnoticed at first (folder below, a blind folder called gone, damaged settings called "nothing on"); the tests were repaired, and all nine are now noticed.

**Decided, and differing**

- Sentences about one project's own rows (`on: nothing`, `0 events`, `not on for`, no answer yet) still read that project's settings and record, after checking that they can be read. The test checks them, but they do not all call `held`.
- The "command table" is the help text. A new command is run automatically.
- The ledger now notes the project folder's number on the disk, to tell a new folder at an old path.
- If `.adapt/collect` itself can not be read, `forget everything` takes out the connection, says so, and keeps the ledger, so `undo` still works.
- `feat/adapt-reader` also changes `collect/cli.ts`, mostly in `forget`: expect conflicts there. After the merge, this test will probably fail on that branch's new sentences until they are listed in it.
- The `mirror` job's time limit is now 20 minutes.

**Not tried:** a real Claude Code, model or account; Windows and macOS other than the online jobs (states that take rights away, link loops and pipes are skipped on some of them); two commands at once; the merge with the reader branch.

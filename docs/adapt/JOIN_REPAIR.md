# The last repair after the review of the join

Branch `feat/adapt`, last code commit `504c87d`. It answers [JOIN_REVIEW.md on `review/adapt`](https://github.com/Kaide-LABS/harnessify/blob/review/adapt/docs/adapt/JOIN_REVIEW.md). `main` (`a6249b8`, with `hfy find` and the scout) is merged in; only `README.md` was in conflict, and both parts stay. Made-up data only, no real AI model.

| | Before | After |
|---|---|---|
| **`forget` and `check-skills`** (blocker 1) | The record of the skill checker stayed, and the screen said that all was gone | `forget everything` removes it with its damaged and half-made copies. `forget project` takes out that project, and what names no project. `status` and the other screens name it as held |
| **The test of all commands** | Left out `check-skills` by its pattern | Counts all 13. Each is brought to keep what it can keep; then `forget` runs and every file left is looked at. A new command turns it red until it is entered there |
| **List of names** (blocker 2) | UTF-16, the double ending and old ANSI files were out of use without a word | UTF-8 and UTF-16 are read, with or without a mark. Double ending, ANSI with accents, a folder in its place, two ways of writing in one file: `on` and `read` stop with the reason, before anything is stored, asked or sent. A source that is on stores nothing |
| **Number of words** | Not said | `on`, `read` and `status` say it; for 0, whether the file is empty or missing |
| **START.md** | "Make the file" | One line to type, for Windows PowerShell 5.1 and PowerShell 7 |
| **"Gone from our files"** | Not true with `hfy` and `hfy-limit` beside it | "Adapt's files", and one sentence that the other two keep files of their own; USE.md says where |
| **"Only `read` ever sends anything"** | Not true | Only `read` sends what you typed; `check-skills` may look up names of packages, if its second checker is installed |
| **`sizes`** | `# Let's commit` before a commit hid the commit | It counts. A commit inside a comment does not |
| **Pattern `CHANGES`** | 54 seconds on a hostile command (the reviewer's figure) | Below 10 ms. 1.5 million random commands: judged as by the old pattern |

The reviewer's repairs were taken, with one fault put right: `forget project`, typed inside the project, also took out the notes on skills for all projects, because the word "user" was read as a folder.

## Tests

- **New tests on the old code:** all that ask for a repair fail there.
- **Full suite here,** in two parts side by side: `tests 1233, pass 1184, fail 0, skipped 49`. Types: all four parts clean. No test was weakened; in the old ones only "our files" became "Adapt's files".
- **Online,** `504c87d`: `mirror` (run 51950830627) green on Linux, Windows and macOS. `unit tests` (run 51950830566): 25 of 34 jobs green, none red; 9 got no machine before the run was cancelled from the owner's account, and were not started again. 5 of these 9 were green on `008547b` (run 51948950081), the same code but for one test. **Without an online result: 4 Windows jobs,** `collect-windows` `join`, `switch` and `repair`, and `limit-windows (speed)`. Later commits have runs of their own.
- **On Windows, in the real `powershell.exe` (5.1) and `pwsh` (7):** the line is taken out of START.md and run as it stands. Both listed names were hidden in what is stored and in what would be sent. `>` in both shells works as well; `Set-Content` without an encoding stops in 5.1.
- The first push had one red test: it did not know two new, true sentences for a folder that may not be read. The test now checks them.

## Known limits

- A list in UTF-16 without a mark, with one single name in Chinese or the like and no line end, can be taken for other letters. The number of words is then right and the name is not hidden. Names that a program wrote as `?` are not noticed either.
- `forget project` also takes out what was noted about folders named to `check-skills` by hand, for all projects: that note does not say where they lie.
- Not repaired here, as it was not asked for: a command of 200,000 empty lines takes `sizes` 30 seconds, in the pattern for commits (`COMMIT` in `size.ts`). `c274474`, by another session, says that it repairs this.
- The other points under "Fix later" in the review stay open.

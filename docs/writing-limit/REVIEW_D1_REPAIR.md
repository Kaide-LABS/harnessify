# Writing limit: check of the small repair after D1

Checked: `110b0a3`, only what changed since `b49260e` (three lines of code in `src/limit/tree.ts`, four tests, one sentence in the README), and the join `b49260e` with main. Linux, git 2.56.1, Node 22.24.

## Blockers

None. The blocker of `REVIEW_D1.md` is closed: with `merge.conflictStyle = diff3` the size is no longer 700 of 920.

## To fix later (none is new, none is a blocker)

- **One unit too many** after most conflicts where both sides are kept (921 for 920), with or without any setting. Known.
- **Main holds the shared code at another place, or changed:** 700 or 860 of 920, the same before this repair and without any setting. The earlier review names these cases.
- **A conflict style that git does not know** still ends the check with one sentence. The report on the repair says so.

## What I checked

| | Before (`b49260e`) | Now |
|---|---|---|
| `diff3` in the person's settings, merge and rebase | 700 of 920 | 921, as without the setting |
| `diff3` in the project's settings | not run | the same |
| Zero byte late in a file, at 3 places, with the usual style and `diff3` | the check stops, 6 of 6 | 921 of 920, 6 of 6 |
| The 8 cases of the table, `diff3` set by the person, in the project, or not at all | 8 right (set by the person) | 8 of 8 right, each time |
| All 44 tasks of the earlier review, `diff3` set by the person | 30 right | 33 right, and every line is the same as without the setting |
| Own commits pushed after a pull, `i18n.logOutputEncoding` or `i18n.commitEncoding` with 5 values each | 0 of 160 in 6 of 10 | 160 in 10 of 10 |

**Own conflict cases:** 12, with the setting in force both while git merges and while the tool measures. Besides `diff3` and `zdiff3` they use `rerere`, `diff.algorithm`, `core.autocrlf`, `core.whitespace`, `merge.renames`, the `apply` way of rebase, a UTF-16 log, `color.ui = always`, `diff.external`, `core.pager` and `diff.context`. All 12 give the same as without the setting, from the person's and from the project's settings: 1 exact, 11 one unit too many. Before, 9 of 12 were too small. In two of them I first expected 920; the task also deletes functions there, and that lowers the size just as much with no merge at all.

**The new tests hold:** I took each of the three repairs out alone. Each time exactly its own test in `fixes4.test.ts` fails (18 of 19 pass).

**The join:** compared by script. `package.json` holds the three commands and both scripts. `test.yml` holds all seven jobs; those of the writing limit are unchanged, and those of main too, but for `fetch-depth: 0` in `test`, which the writing limit needs. Git's own merge differs from the join only in these two files, where it had conflicts. All of main is contained.

**Tests, as printed**
- `src/limit`: `tests 193`, `pass 193`, `fail 0`, `skipped 0`.
- `npm test`: `tests 650`, `pass 640`, `fail 0`, `skipped 10`.
- Type check (`tsc -p src/limit`, TypeScript 6.0.3): no errors.

Scripts and results: `docs/writing-limit/raw/review-d1-repair/`.

## What I did not check

- Windows, macOS, an older git, and the online jobs: I did not look at their results.
- The 10 skipped tests: they need Windows, root, Claude Code or a live scanner.
- The 81 settings that the report on the repair names: I ran only my own.
- Everything in the writing limit that did not change since `b49260e`.

MERGE VERDICT: YES

# Writing limit: repairs after the check of D1

**The blocker is repaired.** Checked on Linux, git 2.56.1. Each repair is one line in `src/limit/tree.ts`; its test failed before and fails again when the repair is taken out.

| Case | Before | Now |
|---|---|---|
| `merge.conflictStyle = diff3`, set by the person or in the project | 700 of 920 | 920 |
| A zero byte late in a file | the check stops | right size |
| Found in step 2: `i18n.logOutputEncoding = UTF-16` (also `i18n.commitEncoding`), own commits pushed after a pull | 0 of 160 judged as the task's | 160 |

`zdiff3` was right before too; its test only guards it. In the third case the total was right, but own commits were taken for other people's.

**Other settings.** I ran `check` with 81 settings, one at a time, on 12 kinds of task, among them `diff.*`, `merge.*`, `core.autocrlf`, `core.quotePath`, `log.*` and `color.ui`. Apart from the third case, only `core.excludesFile` changes a size: files it ignores are not counted. The README names that already, so I left it. 15 settings that were there from before the start, also with `measure`, changed nothing.

**README:** says that the check needs a temporary folder it can write to.

**Tests**
- `src/limit`: `tests 193`, `pass 193`, `fail 0`, `skipped 0`. Type check: no errors.
- `npm test`: `tests 650`, `pass 640`, `fail 0`, `skipped 10` (they need Windows, root, Claude Code or a live scanner).

**Not done:** no run on Windows, macOS or an older git; no online jobs, since nothing was pushed. A conflict style that git does not know still ends the check with one sentence, as the review says.

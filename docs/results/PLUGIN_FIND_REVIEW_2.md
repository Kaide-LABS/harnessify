# Second review of `feat/plugin-find`, joined with `main`

26 December 2026. Only what the repair changed (code `a859f91`), then the join with `main` (`68ead5d`, with the adapt layer). Tried on Linux with Claude Code 2.1.358 and a local stand-in for the model; nothing was paid. **Windows was tried only by the online tests, not by hand.**

**The commit that may be merged: `142df0162dffdc79fcc226222291656f6efbc8bb`** on `review/plugin-find-2` (this report on top of it changes no code).

## The three blockers are repaired

From a real install (`npm pack` and also the download from GitHub, `npm install -g`, blanks in every path):

1. **Hooks and helpers work.** In Claude Code itself, from the installed copy, the reader runs on Haiku and its shell is held.
2. **`hfy scout on` refuses** the home folder and the root of a disk, and changes nothing there.
3. **The $1 a day** is said to count only questions to `find`, before the question and in `status`; the helpers are said to be neither counted nor limited.

I found no new fault in the other changes of that repair.

## Repaired by me (each test fails without its repair)

- **One blocker, new with the join: `hfy remove` left adapt's recorder running.** It said "Harnessify is uninstalled", but the recorder's copy in Claude Code went on recording, and the command to stop it was gone. Now `hfy remove` stops first, names the folders and says what to type (`adapt off`, or `adapt forget everything`). It also says that it does not delete what `adapt` recorded. INSTALL.md says the same. Commit `f908822`.
- **The Windows rename (EPERM), as asked.** `scout on` and `off`, the limit's switch and the record of `check-skills` try again for about a second, by `patient` of `src/limit/state.ts`. If it is refused for good, the first two end with the plain error and the old file; the record of `check-skills` reports, as before, that it was not written. Commit `1425cf3`.
- **START_SEARCH**, followed line by line: Enter after each line, open the window only after the installs, how to see that the install is done, your own folder in `cd /d`, and what `hfy remove` does if something is still on. The hint to use `feat/plugin-find` in place of `main` is gone: it is wrong after the merge. **Until the merge, line 2 does not work with `main`**; write `review/plugin-find-2` there. Commit `142df01`.

## The join (`git log`: the merge before `f908822`)

One conflict, `package.json`: `bin/...` is kept. `bin/adapt.mjs` loads `src/adapt/main.ts`, which lets `pack` through. The test of the installed copy now also runs the recorder with its hook, the mirror and `pack look`; with the old `bin/adapt.mjs` it is red. `node --no-warnings src/adapt/main.ts ...`, as START.md says, works for all four parts; `sizes` and `read` only up to the point where they ask for a terminal.

## Tests

- **Here:** the full suite in two parts side by side, on `1425cf3`: 1,459 tests, 1,406 passed, 53 skipped, 0 failed. After it only START_SEARCH changed. The skipped search, scout and limit tests that need Claude Code then ran against it: all passed. Types clean in all five parts.
- **Online on `142df01`:** "unit tests" ([51973573454](https://github.com/Kaide-LABS/harnessify/actions/runs/51973573454)) is green, 36 of 36 jobs, among them the Windows scout tests with "many on and off at the same moment". "mirror" (51973573456): 3 of 4 green; **`mirror (macos-15-intel)` is not red, it had got no machine yet** when I wrote this. On `1425cf3`, which differs only in START_SEARCH, that job was green.

## Fix later

- `hfy remove` calls what `adapt` recorded "yours" and leaves it; `--data` could offer to delete it.
- After `hfy remove`, a change that `adapt start` made to a settings file can not be undone by a command. INSTALL.md says to type `adapt undo` first; `hfy remove` itself does not.
- `adapt check-skills` cuts a path with a blank in our own helper files (`fix/lib/...` for `pre fix/lib/...`) and so says that it could not check them fully.
- USE.md of adapt still says to delete the files of `hfy` by hand; `hfy remove --data` does it.
- Known and unchanged: the helpers' cost is not counted; no saving has been shown.

**Not checked:** Windows and macOS by hand, a real model, npm 11 and 12.

MERGE VERDICT: YES

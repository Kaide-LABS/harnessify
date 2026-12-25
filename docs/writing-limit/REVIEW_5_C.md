# Writing limit, phase 5: short last check, and the join

Checked: `feat/writing-limit-5` at `ecf2cbb` (code `486aeec`), only what changed since `e218828`. Real Claude Code 2.1.358 with a stand-in model, on Linux and Windows. No paid call, no sign-in. Scripts and results: [raw/review-5-c/](raw/review-5-c/).

## Summary

**Phase 5 itself is ready: I found no blocker in it.** The three holes are closed, and the new step at the start of a session disturbed nothing I tried.

**The joined branch must still wait for one line.** It brings phases 1 to 4 along, and with them the open point of [REVIEW_D1.md](REVIEW_D1.md): for people who use git's `diff3` conflict style, own code is free after a conflict (700 units given, 920 true). I tried that line on the join: the cases are right and the limit's tests pass. **With it and a test, my answer for the join is yes.**

## The start of a session

**Our folder goes on the path only where the limit is on.** The task for this check assumed everywhere; the code already limits it. Elsewhere our program runs, looks at the settings and ends without writing anything. It cannot easily be limited further, and need not be.

| Tried in Claude Code | Result |
|---|---|
| Path with and without the limit | The same, but for our folder in front. It holds only `hfy-limit`, so it hides nothing of the person |
| The person's own `CLAUDE_ENV_FILE`; their own start hook, before or after ours | Untouched, and both work |
| A virtual environment, set before the start or by a hook | Its `python` and `node` still win. A path set only in `.bashrc` (nvm) is not taken over by Claude Code, with or without us |
| Homes with blanks, quotes, dollar sign, backtick, Cyrillic and Chinese letters; on Linux also a line end | All work |
| `/clear`, resume, a sub-agent | Our command is found. After a resume our folder stands there twice, harmless |
| `off` while a session runs | The session goes on, no message |
| 30 everyday commands | The same three bring a question to the person, with and without the limit |
| Time | 41 ms where it is on, 39 ms where it is off; Node alone takes 26 ms |

**Small, not a blocker:** if the file for the path cannot be written, the limit rests for the whole session. The person is told, and nothing is held up. Four lines would keep the limit working ([trial repairs](raw/review-5-c/trial-repairs.diff)).

## The rest

- **Hole 1, odd blanks:** 21 signs in three places. None is let through.
- **Hole 2, patterns and shares:** 120 lines with patterns, braces, backslashes and shares. None is let through.
- **Hole 3, files of the person:** 13 kinds, before and after `on`. All stayed, and `off` named each.
- **`on` through a link:** ten kinds. It writes only to a file that already holds valid settings of the limit; a dead link, a loop, a folder or another JSON file is an error and stays as it was. A project cannot choose the place: a settings file and an `.env` in it changed nothing.
- **Eight small damages:** all noticed.
- **Tests of `ecf2cbb`:** type check and the test in Claude Code pass. In the full suite three tests failed at first: two pass when run alone without my own files, and one needs a folder open to other users. All online jobs are green, Windows too.

## The join

**Commit `9b79eb4d7bc643c7f1db66ac139a4999726a1e0d`** on `join/writing-limit-5`: `join/writing-limit-1-4` (`71bab41`), then main with the skill checker (`ebb7923`), then `ecf2cbb`. **Online: all 14 jobs are green**, on Linux, Windows and macOS.

- **Kept whole:** the three commands `hfy`, `hfy-limit` and `adapt`, all scripts, and every online job. Where both sides had a job of the limit, the one of phase 5 stands.
- **One change to the product was needed.** The copy that Claude Code runs lacked the shared `src/git.ts` and would not have started. `src/limit/copy.ts` now takes it along, and two tests do the same. Please have its author look at these few lines, since I wrote them.
- **Here:** the type check and the test in Claude Code pass. In the full suite six tests failed: two needed the change above, three have time marks and ran beside other work, one needs the open folder. Each passes now when run alone.

## Not checked

A real model, macOS with Claude Code, zsh and PowerShell, a share on another computer. `compact` ran only in the existing test, not with my own variants.

MERGE VERDICT: NO

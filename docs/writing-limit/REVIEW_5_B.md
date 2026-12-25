# Writing limit, phase 5: check before the merge

Checked: `feat/writing-limit-5` at `e218828` (code `bc9d465`), only the connection to Claude Code. Real Claude Code 2.1.358, empty homes, a stand-in model. No paid call. Scripts and results: [raw/review-5-b/](raw/review-5-b/).

## Summary

**Not ready to merge yet: three small holes are left, in the lines that closed B1, B2 and S2.** The repair is two changed lines and one import ([diff](raw/review-5-b/trial-repairs.diff)). I tried it: the holes close, and the tests of the hooks, of the switch and in Claude Code pass. It needs a test for each hole.

Everything else held. All sentences I read in ordinary jobs were true, and no failure stopped the work.

## Blockers

**1. A planted program can still run without a question. CONFIRMED on Linux.**
- The hook takes any blank before `hfy-limit`, also a no-break space. For the shell that is a letter, so the full path becomes a path *inside the project*. A program lying there ran, with no question.
- It needs a project made for this, which knows the home folder's path, and a Claude led to type that character. On Windows nothing ran ("No such file").
- **Repair:** in `OWN` (`hook.ts`), `[ \t\n]*` in place of `\s*`. Claude Code then refuses such a line itself.

**2. The command without a question reaches a network share. CONFIRMED on Windows.**
- `hfy-limit status //server/share/*`: the shell looks into the share before our program starts. The name of a file in it came back. Claude Code asks for `echo` and `ls` with the same path; our "allowed" takes that question away.
- Windows may offer the person's sign-in to such a server (SUSPECTED, not tried).
- File names in other local folders show in the same way, but Claude Code's own `echo` allows that too.
- **Repair:** no `*`, `?`, `[` or `~` in `OWN`. A reason with a question mark then brings a question.

**3. `off` deletes a note of the person. CONFIRMED.**
- Any file in `skills/hfy-limit` that holds our sentence counts as ours, whatever its name. A `notes.md` quoting it and an edited `hooks.json.mine` were deleted, and `off` said "Nothing of it is left". `on` did not refuse either.
- Rare, but a lost file.
- **Repair:** in `isOurs`, ask for one of our file names as well as the sentence.

## Should be fixed, not blockers

- **A longer line that the person allows still starts the planted program. CONFIRMED.** With `hfy-limit` allowed by the person, `cd . && hfy-limit status` and `hfy-limit status 2>&1` ran the planted one. Smallest repair: a sentence in the guide not to allow `hfy-limit` for good; better, put in the full path there too, without "allowed".
- **`on` replaces a link by a file. CONFIRMED.** If `config.json` of the limit is a link to a file kept elsewhere, the link is gone afterwards; the file itself is unchanged. Repair: write to the real path.

## What was checked

| | Result |
|---|---|
| **B1** | Planted in four places of the path, as plain file, `.cmd`, `.bat` and `.ps1`, on both systems. Homes with blank, quote, dollar sign, semicolon (Linux also double quote, backtick, star): ours always ran. Eleven deny and ask rules and hooks of the person, in two homes each: the person always won. 45 stretched lines: only blockers 1 and 2. |
| **B2** | Ten kinds, before `on` and, where possible, between `on` and `off`: pipe, hard link, dead link, link to a file with our sentence, folder, repository, empty and very large file were left alone. Two kinds were not (blocker 3). `skills` or `.claude` as a link: fine. |
| **B3** | Nineteen jobs, the twelve asked for among them: no untrue sentence. After an interruption where the person leaves, no line is shown, but the record is right. |
| **S1** | Git at 1 s, 2.5 s or hanging: 5 s once at the prompt, or 3 s at a write, then rest. At 0.4 s a call nothing rests: 2.5 s at the prompt, 2.7 s at each larger write, 3.8 s at the end, each time. The report names this only for the prompt. |
| **S6** | Hanging program: 10, 6 and 10 s, as stated. Killed each time: no wait. Killed while holding the lock: 3 s once. All writes that were not refused went through. |
| **S5** | Repository changed or moved during a session: that session went on, the next one said so. |
| **S2** | `--repo` and `--task` are refused in every form tried. Left: blocker 2. |
| **Tests** | Type check passes. Full suite here: 284 pass, 1 fails, 1 left out. The failure comes from my closed test folder and passes in an open one; the one left out is the speed test, which passes alone. **All online jobs are green, Windows too.** |

**Damages: 11 of 21 noticed** ([list](raw/review-5-b/results/damage.txt); one more line there is the repair itself). One of the ten cannot show here, because the tests ran as the administrator. Worth a test:
- a second line after an option (`hfy-limit status x`, new line, `id`) would be let through;
- the send-back names "your estimate" where there was no plan;
- a request for a plan before a second session came is not told;
- the lock is waited for longer than the hook's time;
- a very large file with our sentence counts as ours.

## Ready for the hand check with a real model?

**Yes, in a project of your own that you trust,** with nothing of yours in `skills/hfy-limit`. All three holes need a hostile project, a misled Claude or such a note. Repairing first is better, and quick.

**Not checked:** a real model, macOS, the terminal view, a share on another computer.

MERGE VERDICT: NO

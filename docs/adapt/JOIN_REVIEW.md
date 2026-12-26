# Review of the joined adapt layer (`9aea889`, code `f76f91c`)

Two blockers, both small. Nothing that a part had repaired was found lost. All data made up; no real AI tool was started.

## Blockers

**1. CONFIRMED: `forget` does not reach the skill checker, and says that all is gone.** I ran `check-skills`, then `forget project`, then `forget everything`, in a home folder with a space. The screen: "Everything is gone from our files on this computer" and only "two notes without words" stay. Still there: `.adapt/check-skills.json`, with the project's path, the names of its skills and dates; by its code also reasons typed with `--accept`. "All records of ... are gone" after `forget project` is false in the same way.
- *Cause:* the checker came in with `main`; `forgetLayer` in `screens.ts` does not know its file. The test of all commands (`held.test.ts`) leaves `check-skills` out by its pattern, so nothing noticed.
- *Repair tried:* `forget everything` removes the file and its damaged copy; `forget project` takes that project out. Then nothing of it was left, and another project's notes stayed.

**2. The list of names can be out of use, and nothing says so.** START.md tells a beginner on Windows to make `never-store.txt`. CONFIRMED: if the file is really `never-store.txt.txt`, or was saved as UTF-16, `on history` stores the listed name in plain words. With the first, `read` also sent it to the made-up model. An old "ANSI" file misses names with accents. No screen says how many names were found. SUSPECTED, not tried on Windows: a new text file made in Explorer gets the double ending, because Windows hides endings, and `>` in Windows PowerShell writes UTF-16.
- *Cause:* `names()` in `store.ts` takes a missing list for an empty one and reads everything as UTF-8.
- *Repair tried:* read UTF-16; stop with a clear sentence at the wrong name or unreadable letters; `on` and `read` print the number of words on the list. No listed name was stored in the four cases.

Both repairs: [repairs.patch](raw/join-review/repairs.patch). With them, 11 adapt test files: `tests 143, pass 140, fail 0, skipped 3`. New tests are still needed.

## Fix later

- `sizes`: an apostrophe in a comment before a commit (`# Let's commit`, then `git commit -m 'x'`) hides the commit, so two jobs count as one. Now and then. `time git commit` and `if ...; then git commit` are missed too; rare.
- `sizes` on Windows: `Set-Content`, `Remove-Item` and the like are not counted as commands that may have changed files. The verdict does not use this number.
- A command of 200,000 letters without a blank, with many `/`, took `sizes` 54 seconds (`CHANGES` in `transcript.ts`; the recorder uses it too). Rare.
- Secrets without a telling word pass `read`: 9 of my 58, such as `use Heron58!tide to log in`, `log in with moss / Otter4463`, a bare AWS secret key with `/` in it. The screen and USE.md warn of this. Look at `p` before you type yes.
- "Only `read` ever sends anything": `check-skills --public NAME` may look up package names, if the second checker is installed.
- `main` has moved on: merging it now gives a conflict in `README.md` only.

## Checked

- **Full suite:** `tests 1075, pass 1041, fail 1, cancelled 0, skipped 33`. The red one is a time limit of the writing limit (`measure.test.ts`, 11.1 s, limit 10 s) while the machine was at load 10, partly from my own checks. Alone it passed 3 of 3 (3.7 s). The writing limit's tests again: `tests 293, pass 272, fail 0, skipped 21`. Not a fault of the code.
- **Types** (TypeScript 7.1.2): both exit 0. **Online,** `825e871` (same code): 35 of 35 jobs green. On `9aea889`, `unit tests` was still queued.
- **Parts against the join:** every test name is still there, but for three that were renamed with a changed wish (worktrees, the count's words, the filter's last look).
- **Old reviewers' scripts:** the fourth review's leaks 8 of 8 clean; its 50 sentences: 0 left; `cmp.mjs`: nothing left that an older version hid; the sets of 50, 80, 100 and 150: 7, 7, 10, 26 through, as before. `attacks.mjs` and `probes.mjs`: no leak; one check in `attacks.mjs` stopped because the file it looks for is rightly gone. 14 of 14 damages noticed.
- **START.md,** from a copy without git, home and project with a space, `/` for `\`: each command does what it says, but for the two blockers. Claude Code's files and the projects were unchanged after `on history`, `count`, `start --numbers`, `read` and `sizes`.
- **`read`:** "y", "yes", "YES" and a wrong number send nothing. Haiku only; its price is right today. Nothing of an unchosen, nested, linked or gone folder, a script or a paste was let through. After `forget` nothing older is sent.
- **`sizes`:** 600 random histories with forks, sub-agents and commits against a count of my own: 1,947 jobs, 0 differ. The verdict agrees with the plan at every mark; 15 example requests are right.
- **JOIN.md:** its figures for harmless prompts came out the same. A typed `<system-reminder>` block is still cut, and `密码现在是 ...` is still missed, as it says.

## Not checked

Windows, PowerShell and macOS myself; real session files; a real Claude Code. `read` and `sizes` refuse to run below an AI agent, so I called them as their tests do, not at a real keyboard. `start` with a change, and `undo`, only through the tests. `window.mjs` and `dead-lock.mjs` were not run to an end.

MERGE VERDICT: NO

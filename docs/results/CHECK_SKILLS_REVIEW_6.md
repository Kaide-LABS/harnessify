# Sixth review of `adapt check-skills`

Reviewed: `feat/check-skills`, code commit `b15f83a`, head `f18197c`, only what changed since `84b21f0`. Date: 25 December 2026 (UTC). Scripts and answers: [`review/check-skills-6/`](../../review/check-skills-6/README.md).

**Not yet. Finding 1 is closed in the command, but not in the line below it.** One line of code is missing; I tried it, and it works. Everything else is fine.

## Blocker

**A password set in PowerShell still stands on the screen.** For `$env:DB_PASSWORD='postgres'; node s.js` it prints:

```
$env:DB_PASSWORD='[hidden: secret next to a telling word, 8 characters]'; node s.js
(NOT CHECKED, and a change there will not be noticed: $env:DB_PASSWORD=postgres; s.js)
```

- **When:** no blank before `=`, and a password of letters only (also with hyphens), or of several words. In quotes too. On the short screen, in `--details` and in `--json`. Values that mix letters and digits, as most real keys do, are hidden.
- **Why a blocker:** `2cc5243` hid it. The report of round 6 says "In quotes it is hidden", and that is not so.
- **Cause:** `started.ts` repeats the word without its quotes, and then it reads like a program.
- **Repair:** name only the variable there (`trial-fix.py`), and add a test that looks at the whole screen with a password of letters. With it, my 100 forms show no key, the 60 planted commands give the same answer, and the tests of the command pass (170, 8 skipped).

## The checks

| Check | Result |
|---|---|
| 1. My 100 ways to set a key (476 cases) | 2 forms show it, and `2cc5243` hid both: the blocker, and the rare `[string]$env:NAME='key'`, which the trial also repairs. `84b21f0` showed 49 forms, `2cc5243` 9 |
| 2. My 60 planted commands (115 cases) | None without a sign. In 77 cases the program is named; in 38 it is hidden |
| 3. Findings 2, 3, 4, 6, 8, 9, 10 | All closed, one or more tries each. Finding 7: both tests are there and pass |
| 4. Ten small damages | 8 noticed. Not noticed: a known program behind `=`, and `%X%` as a program in cmd. Minor |
| Full suite | 217 pass, 1 fails, 8 skipped. The one that fails needs a folder that others can read, and mine is private; online it passes |
| Type check, strict | No errors |
| Live test, Claude Code 2.1.358 | 64 of 64, no network, no sign-in |
| Online, `b15f83a` and `f18197c` | All six jobs green on both (Linux, Windows, Mac) |

**The choice under "Where I decided" is acceptable.** For `$env:TOKEN=evil7` the screen says that a command runs by itself, puts a label where the word stood, and names the file and line to read it. The same holds when a hidden value is run in a roundabout way, such as `$b=$token; & $b`. One sentence there is not exact: `$env:TOKEN=a1b2c3d4e5 --all` is hidden too, although a word follows.

**Also shown, as in all three versions:** a key that begins with `/`, because it looks like a place on the disk. Not a blocker.

**Rare, and hidden by `2cc5243`:** with blanks around `=`, a password that looks like the name of a computer (`$env:DB_PASSWORD = 'Q8.sunflower'`). The trial does not repair it. Too rare for a blocker.

## The merge with main

- **Commit `162df6f82885ecda204bbf4ea0ff8b06b2ee473c`** on `review/check-skills-6-joined`. Parents: `4f6ef91` (main) and `f18197c`. No conflict.
- **Online:** all seven jobs green, and "newest Claude Code" too.
- **Here:** 443 pass, 1 fails (the same private folder), 9 skipped.
- It holds the blocker. After the repair, make the merge again.

## Not checked

PowerShell and cmd themselves: I only looked at what our screen prints. The trial repair did not run online or in the live test. One command of mine was stopped by the safety check of this environment because it removed folders; I ran the same checks without removing anything.

## Before merging

Repair the one line, with its test. A look at that change and a green run are enough.

MERGE VERDICT: NO

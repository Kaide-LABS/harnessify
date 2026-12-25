# Sixth round of corrections to `adapt check-skills`

Branch `feat/check-skills`. Answers the fifth review (`docs/results/CHECK_SKILLS_REVIEW_5.md` on branch `review/check-skills-5`). Last code commit: `b15f83a`. Date: 25 December 2026 (UTC).

# Summary in plain words

- **The blocker is closed.** A key set as `$env:NAME='value'` is hidden on the short screen, in `--details` and in `--json`. The name and the commands behind it stay readable.
- **The smaller findings 2, 3, 4, 6, 7, 8, 9 and 10 are done too.** Finding 5 needs no code: after the merge, start the weekly job once by hand and check GitHub's notification settings.
- **One choice needs your eye:** see "Where I decided".

# What changed

| Finding | Now |
|---|---|
| 1. Keys in PowerShell and cmd | Hidden in every form you named: quotes, no quotes, `${env:NAME}`, upper and lower case, blanks, `powershell`/`pwsh -Command`, hooks with `shell: powershell`, `set NAME=...&&`, `set "NAME=..."`. Also `$name='...'`, passwords of several words, and keys under names that say nothing, such as `$env:JWT` |
| 2. Header with escapes | No plain 0 any more. In the real Claude Code, none of the review's 11 headers ran a hook without a sign in the first lines |
| 3. Full stop | "Follow the steps in test_setup.md." is a finding again. The short screen says how many notes would be findings elsewhere |
| 4. Unusual names | Hidden behind `Bearer`, `--token` and the like. Still shown when the variable is also used elsewhere, or could be what is started |
| 6. 20,000 lists | The hook stands on the screen after 1 second; before, 30 seconds and no hook |
| 7. Missing tests | Both added |
| 8. A list that is a link | The screen says that it is a link and was not followed |
| 9, 10. `host-test.sh` | It cleans up when stopped (not when killed with `kill -9`), and a value set beforehand no longer keeps the network on |

**The review's patch** was right for findings 2 and 3, and I used both ideas. For finding 1 it was too small: with a blank behind `=`, or a brace, the key stayed. And in `"$env:A='1'; npx --token evilprog"` it hid the program.

# Secrets, compared with `2cc5243` and `84b21f0`

- **My forms:** 2,601 with a key. This version shows none; `84b21f0` showed 1,671 and `2cc5243` showed 621.
- **Planted commands:** 137 written to look like a variable. All are shown.
- **Random commands:** about 790,000. No key came back that either older version hid, and no program vanished that `84b21f0` showed. An earlier run of this test found two mistakes of mine, which are corrected.
- **The review's 100 forms:** 9 on the short screen, before 11. All 9 were shown by both older versions.

# Where I decided

**Without quotes, PowerShell does not set a value: it starts it.** `$env:TOKEN=evilprog` runs `evilprog`. So your two rules (hide the key, never hide a program) collide there. A lone word with digits is hidden as a key. A word of letters only, a script, a known program, or a word with something behind it stays visible, unless its letters and digits change places as in a key: `$env:TOKEN=a1b2c3d4e5 --all` is hidden too.

- A password of letters only, without quotes, is therefore shown. `2cc5243` hid it. In quotes it is hidden.
- A program is hidden there when it stands alone and has a digit in its name (`$env:TOKEN=evil7`), or when its name looks like a key (`a1b2c3d4`). `84b21f0` showed these. Commands behind it are still shown.

# What still shows a key

No version ever hid these, and they were not part of this round: `setx NAME key`, `[Environment]::SetEnvironmentVariable(...)`, `Set-Item Env:NAME key`, `$env:NAME=('key')`, and what follows a `;` or `$` inside a password.

# Checks on the last code commit

| Check | Result |
|---|---|
| Full suite here | 218 pass, 0 fail, 5 skipped (4 parts side by side) |
| New tests on `84b21f0` | 9 of 11 fail there, as they should; the other two are the missing tests of finding 7, and both notice the damages that the review made |
| Type check | strict, no errors |
| Live test with Claude Code 2.1.358 | 64 pass; no network, no sign-in, nothing paid |
| Small damages | 18 made, 18 noticed |
| Online | all six jobs green on `b15f83a`. The Mac job needed three tries: twice GitHub had no Mac free and never started it; the seventh, "newest Claude Code", starts only when its own files change and was green on `46f5bee`, just before |

**Not checked:** PowerShell and cmd themselves. I only looked at what our screen prints.

**One slip:** my first repair of finding 10 did not work. While trying it, the script laid its copy over `/etc` of this throw-away computer for a moment and took it away again. Nothing was left behind.

# Seventh round of corrections to `adapt check-skills`

Branch `feat/check-skills`. Answers the sixth review (`docs/results/CHECK_SKILLS_REVIEW_6.md` on branch `review/check-skills-6`). Last code commit: `2f76664`. Date: 25 December 2026 (UTC).

**The blocker is closed.** For `$env:DB_PASSWORD='postgres'; node s.js` the line "NOT CHECKED" now names only `$env:DB_PASSWORD`. I saw the leak first on the short screen, in `--details` and in `--json`.

# What changed

| Point | Now |
|---|---|
| The line "NOT CHECKED" | Names only the variable. The trial repair was right but too small: a password with `/` in it took another way to the same line. That is closed too |
| `[string]$env:NAME='key'` | Hidden, also as `[string]$name` and with a blank behind `]` |
| Other lines that repeat a word | What is hidden in the command is now hidden in "NOT CHECKED" as well, whatever way the word took. One more leak found: a finding that quotes a line of a settings file showed passwords behind quotes within quotes (`\\\"`). Closed |
| The two damages that went unnoticed | Both have a test now |
| Texts | The sentence in `CHECK_SKILLS_FIXES_6.md` is corrected. The guide (point 17) names the two rare forms |

The new test sets six kinds of password in 41 usual forms of PowerShell, 3 of cmd and 8 of sh, as connectors and as hooks, and asserts that they stand nowhere in the three views.

# Checks

| Check | Result |
|---|---|
| Full suite here | 222 pass, 0 fail, 8 skipped, in parts side by side |
| Type check | strict, no errors |
| Live test, Claude Code 2.1.358 | 64 of 64; no network, no sign-in, nothing paid |
| The 60 planted commands | the same answer as before, line by line |
| The review's 100 forms (476 cases) | none shows a key |
| My wider search (2,065 cases, twice, with ten kinds of password) | only the forms under "What is left" show one |
| The review's other scripts | findings 2, 3, 4, 6, 8 and 9 as before; `values.mjs` shows only the two rare forms |
| Small damages | 8 made, 8 noticed. At first two went unnoticed, so I added a test |
| Online | `f10bc03` (all of the program code): all six jobs green (Linux, Windows, Mac). `2f76664` (one more test): five green, the Mac job still waited for a free machine when this was written. The result of the head stands in `CHECK_SKILLS_JOINED.md` on `join/check-skills` |

# What is left

- The two rare forms in the guide: a password that begins with `/`, and, with blanks around `=`, one that looks like the name of a computer. The second also shows behind an option with a blank (`--password 'sunflower.field'`) and behind `Bearer`; it is the same old rule.
- **New, and not changed:** a shell inside a shell, `bash -c "sh -c \"DB_PASSWORD='key' node s.js\""`, shows the password in the command itself. It did so before this round.

**Not checked:** PowerShell and cmd themselves. I only looked at what our screen prints.

# Repair of `feat/plugin-find`

26 December 2026. Code commit **`a859f91138a6bb2299a8382406a9614a80a48eac`**. `main` is merged up to `499465e` (`find-words` landed during the work; both joins as the review names them). Tried on Linux with Claude Code 2.1.358 and a local stand-in for the model; nothing was paid.

## Repaired

| what | how shown (each test is red without the repair) |
|---|---|
| After a real install the scout's hooks and helper commands work: they start from `bin/`, not from `.ts` files below `node_modules` | the day's test starts all four hooks and the helpers' commands from a packed, installed copy, also on Windows online. In Claude Code itself, from an installed copy: the reader runs on Haiku and its shell is held (Linux and Windows) |
| `hfy scout on` refuses the home folder and the root of a disk, also where the home folder is a repository; START_SEARCH says `cd /d` | test of the refusal. Unlike the review's patch, the home folder is known by the server's own rule, not by its spelling |
| The $1 a day is said to count only questions to `find`; the helpers are not counted and not limited (START_SEARCH, `scout on`, `scout status`, FIND.md, MCP.md, README) | test of the texts |
| `find` and `get` warn where there is a `.gitignore` and git gives no answer (ZIP, git missing) | tests by command and by server |
| `hfy off search` leaves no folder that `on` made | test: the home is as before |
| `hfy scout on` shows its plan and asks; `--yes` skips the question | test without a terminal; `y` and `n` tried by hand |
| START_SEARCH: about 20 seconds for the first question on Windows, no saving shown; "Does it help?" promises only what the log holds | test of the text |

## Online

Run [51969198000](https://github.com/Kaide-LABS/harnessify/actions/runs/51969198000) on `a859f91`: **17 of 18 jobs green**. `check-skills (macos-latest)` is **not red, it got no machine** (no step ran; "not acquired by Runner"), so GitHub marks the whole run failed. The same happened to that job on the commit before. Here, the full suite in two parts side by side: 1,092 tests, 1,080 passed, 12 skipped, 0 failed. Types clean.

## Not solved

- Windows was not tried by hand. No saving has been shown.
- The helpers' cost is only said, not counted or limited. When the scout is skipped is unchanged.
- Whoever switched the scout on before this must run `hfy scout on` again. If that was in the home folder: `hfy scout off` there.
- A `.gitignore` *above* the searched folder is not looked for.
- A script that runs `hfy scout on` now needs `--yes`.
- The join with `adapt` is not made; the review says what it needs.

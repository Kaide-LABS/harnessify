# Leftovers of the last reviews (`fix/leftovers-1`)

26 December 2026. From `main` `ae8f82a`. **The commit to review: `291405cb24e76e91de45de399d22a3e47a7ff299`** (this page on top changes no code). No paid call: Claude Code 2.1.358 ran only with an empty home and a stand-in on the same computer. `labels/v1` was not opened.

| | before | now |
|---|---|---|
| 1. `hfy find` | silent for seconds while the index is built | after about a second one line on stderr: `hfy: building the index of this project, which has none yet. ...`; or made by another version, files changed, or another hfy is writing it. Nothing on stdout, in `--json` or to an AI through the MCP server |
| 2. `adapt servers` | servers that are off stood as connected | groups: connected, not known (with the reason), seen in sessions only, desktop app, off (with the reason) |
| 3. `hfy adapt ...` | unknown | the same as `adapt ...`, also installed, with the same exit codes and refusals; `hfy` alone names it |
| 4. last line, more than 24 words | named all words as searched | `searched 284 files for 27 of the question's 30 different words: ...` |
| 5. `hfy job run` | `0.00 dollars`; `/clear` ran and counted as done well | `less than 0.01 dollars`; refused before anything starts, exit code 2 |
| 6. time line | `0 of them thinking` when not reported | says nothing of thinking (`null` in `--json`) |

**What to know**

- **"Seen in sessions only"** means: an earlier session here had this server, but no file that Adapt reads sets it up now. The app or an option at the start of that session brought it, or its set-up was removed since. **Whether it is on now can not be told from the files**; the screen says so, gives the day it was last seen, and points to `/mcp`. So the 4 of the Windows run are neither on nor off for certain.
- **A server of `.mcp.json` that is not approved is off only in your own sessions.** `claude -p` started it without asking. The screen says so, and it can still be taken away.
- The rules for approvals and allowed servers were tried in Claude Code, and a test compares our list with `claude mcp list`. Two surprises: an allowed name with a dot, blank or colon does not count there, and `allowedMcpServers` of a project counts too. For a connector the list gives "not known", because its address is not on the computer.
- **Refused, not sent as text:** a blank line in front made `/clear` plain text in 2.1.358, but only a refusal is certain in every version. So every `/word` at the start is refused, also a skill of yours; a path such as `/etc/hosts` is not. `hfy job text` refuses too.
- Point 4: a word that stands nowhere counts as searched. The list for the cheap model goes by up to 64 words, so there the line rarely changes.
- **The search is unchanged:** 109 questions on main and here gave the same places, order, scores, pieces for the cheap model and shown lines. Only the last line of 8 long questions is longer, by at most 44 letters.

**Tests**

- **Here:** 1,630 tests in four parts side by side: 1,603 passed, 25 skipped, 2 failed. One has a limit of 3 seconds and took 3.4 on the busy machine; its file passes alone. The other needs a network without a way out; with its own script it passes. After that run one small change was made (how an address is held against `allowedMcpServers`); the server tests, also those with Claude Code, and the type check were run again and are clean.
- **New tests:** each fails on `main` and passes here, but for one that only shows what Claude Code does with `/clear`.
- **Online on the commit above:** "mirror" 4 of 4 green; "unit tests" ([52009952746](https://github.com/Kaide-LABS/harnessify/actions/runs/52009952746)) 35 of 37 green, Linux and Windows all, none red. `check-skills (macos-latest)` and `layer (macos-latest)`: got no machine. So the new server tests have not run on a Mac.

**Open**

- Claude Code itself says 0 thinking when the service told it nothing; then the line still says `0 of them thinking`.
- The line of point 1 does not cover the time git needs to list the files.
- Not tried: a real claude.ai account (that the switch for connectors works was seen in Claude Code's own log), an organisation's settings in Claude Code itself (only our reading of them), a person at a Windows computer.
- Nothing of the list was left out.

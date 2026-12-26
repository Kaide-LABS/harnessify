# Review of the VS Code repair

**Checked.** The difference 68ead5d to 3652cfd, and Claude Code 2.1.358 against a local stand-in model (no paid call), driven as VS Code does: typed, picture, pasted editor selection, queued, slash command,
script, `claude -p`, a scheduled prompt. Scripts, tool results and the scheduled prompt (marked `isMeta`, `system`, `scheduled`) did not count; typed and queued messages did. Rewriting keeps numbers,
adds nothing, and replaces the file in one step.

**Repaired**, each with a test that fails without it (`dc6ab06`):
- Privacy: the blocks VS Code puts beside your words for a terminal or browser tab (`@terminal`, `@browser`) would have been stored as typed, terminal output included. Names taken from the program's own list.
- A list of never-stored words that could not be read left older records unrepaired for good.
- `count` could say "0 messages left out", and called every left-out message a script's, also an old one whose session file is gone.

**Tests.** Joined with main `fc5e040`: 1,516 here, 0 failed, 53 skipped; type check clean. Online: mirror green; unit tests green on every job but `scout (macos-latest)`, which got no machine (so that run reads as failed).

**Fix later.** The terminal, browser and desktop blocks come from the program's text, not from a real VS Code or desktop session. Rewriting old records reads the settings at every line of every session file
(slow with much history). The points under "Not solved" in VSCODE_PROMPTS.md stand.

**May be merged:** `e6b28abe5ec104c7b3ad2fe8b54dfc8160dd46ed`

MERGE VERDICT: YES

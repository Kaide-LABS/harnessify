# Phase 0b, "Servers shown"

**Use (Windows).** In PowerShell of your own, not inside Claude Code, in the folder of this repository (`git switch feat/adapt-servers` first), with your project's folder for `C:\my project`:

```
node --no-warnings src\adapt\main.ts servers --project "C:\my project"                     # list; offers to take away
node --no-warnings src\adapt\main.ts servers --numbers --project "C:\my project"           # numbers without names, to share
node --no-warnings src\adapt\main.ts check-servers --project "C:\my project"               # findings; add "claude.ai Name" for its texts
node --no-warnings src\adapt\main.ts servers --tool "name" --project "C:\my project"       # nothing of yours is changed through it
node --no-warnings src\adapt\main.ts undo                                                  # list; then: undo chg_0001
```

**Screen** (invented servers, shortened):

```
2 servers are connected here; you used 0 here in 30 days (22 sessions). The others add about 30 tokens to each request.
Of the newest session, as `adapt start` says it:  about 30  what connected servers add
  1  claude.ai Fern Mail   [account]
       from: claude.ai connector
       starts here: nothing on this computer; a service reached through claude.ai
       in every session: about 26 tokens;  not called in 22 sessions of 30 days
       signs: a claude.ai connector
  2  garden   [account]
       from: .mcp.json of a project
       starts here: the program npx -y garden-server
       in every session: about 5 tokens;  not called in 22 sessions of 30 days
       no sign seen, which proves nothing
Take away which? Numbers from the list like `1 3`, or just Enter for none: 1
  claude.ai Fern Mail  under "deniedMcpServers"
This saves about 26 tokens a request. The better reason: a program that is not started and an account that is not open can do nothing wrong.
Change the file? Type yes: yes
Done: claude.ai Fern Mail, written down as chg_0001. To bring it back: adapt undo chg_0001
```

**Tried on Claude Code 2.1.358** (empty home, invented servers, stand-in for the model and for claude.ai, no network): one entry in the project's `.claude/settings.local.json` keeps out a server of `.mcp.json`, of this project, of the person, of a plug-in (`plugin:x:y`) and a claude.ai connector (exact name, `claude.ai Fern Mail`). Paid check: 3 Haiku calls, 0.0064 dollars together; one made-up server added 998 tokens, Adapt said 952.

**What the tests show** (`servers.test.ts`, `servers.claude.test.ts`):

- R39: 20 made entries are all "account" with their signs; only the person's yes makes a tool server; a changed entry is an account again.
- R40: 20 tools give about 15 tokens each when loaded as needed, their whole size when upfront, else "not measured"; same figure as `adapt start`.
- R41: taken away, other entries keep value and order; undo gives the same bytes; a server still seen is said and its entry taken out after a yes. In Claude Code itself: not started, and started again after undo.
- R42: every command starts no program, opens no connection, leaves `~/.claude.json` and `.mcp.json` alone and prints no sign-in value.
- R43: 30 made texts shown whole, invisible characters as codes; no server ever "passed"; `npx x` is Incomplete.
- 13 damages of my own (value shown, wrong name denied, undo restoring an old file, no yes asked and others): all noticed.

**Differs from the plan.**

- No Adapt hook exists yet: the "did it stay away" check, and the lines of 22.3 and 22.4, run at your next `adapt servers`, not at session start. A newly added server is not announced.
- You may take away any server, not only an unused one.
- Values in a start command and in addresses are hidden, not "shown whole". A short key written bare, with no switch before it, could still show.
- If the settings file was written since (Claude Code does that), undo takes out only Adapt's entry.
- Cost is in tokens only. `--seen` belongs to phase 2b. `adapt sizes` has no server figures.
- Small fix in `check-skills`: with `CLAUDE_CONFIG_DIR` set to `~/.claude`, personal servers were missed.

**claude.ai connectors: what can not be done.**

- Listed are those that connected in Claude Code on this computer (`claudeAiMcpEverConnected` in `~/.claude.json`, and session files). Never connected there, or only used in chat or desktop: not listed. Removed since: may still be listed.
- The entry holds for one project, in terminal and VS Code. It does not reach the desktop app, chat or cloud sessions, and a renamed connector escapes it. Switch off everywhere at https://claude.ai/customize/connectors; for one project also with `/mcp`.

**Not tried:** a real account with connectors; VS Code; desktop app; cloud sessions; managed settings; a plug-in installed from a marketplace; the interactive window; a person at a Windows computer; macOS for the new tests.

**Code and runs.** Code commit `7718be1`. Local, four parts: 1,535 tests, 1,481 passed, 0 failed, 54 skipped; type check clean. Online on that commit: [unit tests](https://github.com/Kaide-LABS/harnessify/actions/runs/51996144495) (all Linux and Windows jobs green; `layer (macos-latest)` and `setup-and-mcp (macos-latest)` got no machine) and [mirror](https://github.com/Kaide-LABS/harnessify/actions/runs/51996144535) (green).

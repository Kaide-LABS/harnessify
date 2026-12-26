# Review: the search says why the cheap model failed

**Checked** (Elixir `main` `fc5e040` joined; Claude Code 2.1.358 only against a local stand-in): secrets and quoting in the reason, the day's limit, the reasons and shell commands, the retry setting, calls and costs when all works (no difference found in code or tests).

**Repaired**, each with a test that failed before:
- A home folder or an e-mail address in the program's line reached text, `--json` and MCP. Both are now taken out. So are half a JSON answer and 30 or more signs repeated from what was sent.
- A quotation mark in that line could close the quotation. It can no longer.
- A failed call reporting more than was set aside was counted too low.
- 2 retries made a fault of 3 or 4 seconds fail, which `main` got over. Now 4: a lost network is still told after about 8 s.

The cmd, PowerShell and sh commands are now run by a test. With a made-up login on Linux, Claude Code used the login once the key was unset.

**Tests:** 1514 locally, 0 failed, 53 skipped; types of `scout`, `mcp`, `limit` pass. Online: all jobs that ran are green, Windows included; `check-skills (macos-latest)` and `setup-and-mcp (macos-latest)` got no machine, so the run as a whole shows as failed. `main` has since moved to `71bf8a0` (`adapt` only): it joins without conflict, and the `scout` and `adapt` tests of the joined tree pass locally.

**Fix later:** a fault longer than about 8 s can still fail where `main` waited it out. A secret of unknown form or a short piece of code can still pass. An order the guard does not know passes, quoted. Through MCP, "in this window only" does not say that Claude Code must be started again. Not tried with the real provider.

**May be merged:** `356142fa46b5b75ae9a03462eec69ce011245665`

MERGE VERDICT: YES

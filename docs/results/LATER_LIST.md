# The "Fix later" list of three reviews, cleared

27 December 2026, branch `fix/later-list`. Last code commit: `079fe285c729ad5e9221d3ea6baae9402fa9a720`. No paid AI call: Claude Code 2.1.358 ran only with an empty home, a made-up model on the same computer and no network. No prompt to the scout was changed, and `labels/v1` was not opened.

| Point | Result |
|---|---|
| **Labels:** slang keeps a message back | Done. Slang, small slips and stretched letters are read as ordinary words |
| `rebuild` does not say that damaged lines are lost | Done. It says so before it asks |
| The count means little when most is "unclear" | Done. If the rules could judge less than half, that comes first, with how many messages got no label |
| Only Claude Code is recognised in a terminal | Done for tools that set a variable (Codex, Gemini, Cursor, OpenCode, Cline), and by program name on Linux and macOS. **Not done:** looking at the programs above on Windows, because that starts PowerShell at every command |
| `limit-windows` was red once: twelve commands, one lock | Done. A typed command waits up to a minute while the queue moves; a stuck lock still ends after 5 seconds. The cause of that one red run is a guess |
| **Servers:** only common fields checked for a wrong kind | Done. All fields of the public list; the table agrees with Claude Code in 1,780 of 1,780 tries |
| `managed-mcp.json` | Done. All other servers are off; claude.ai connectors "not known" |
| Servers denied by address or command | Done, as Claude Code does it. A connector's address is not on the computer: "not known" |
| `my_server` for `my.server` | Done |
| Taking away on Windows, session in a subfolder | Done as a warning before the yes. **Not done:** writing into every subfolder, as nobody knows where a session will begin |
| `.mcp.json` in a subfolder | Done, if you stand in that folder or below it |
| "NaN tokens" for a server named `constructor` | Done |
| `hfy job run` refuses `/tmp is full` | **Not done:** a skill may be called `/tmp` or `/run` and would run, paid, in place of the request. The message says what to do |
| A real claude.ai account, a person at a Windows computer | **Not done:** neither exists here |
| **Search:** `FIND_CHOOSE.md` blames the model | Done. A correction stands at its top |
| The last sentence of the instruction stands below the line | **Not done:** it would change a prompt |
| Added lines can show a password beside a pick | Done. Lines with a secret that hfy recognises are not added |
| A pick that ends one line behind is refused | Done. The extra line is cut off |
| Refused picks are counted nowhere | Done, in `--verbose` and `--json` |

The two repairs on `test/all-features` (plain commands) were left alone.

## The two sets of loose messages

| | before (`main`) | now |
|---|---:|---:|
| private, 140: sent to the reader / got a label | 3 / 4 | **0 / 0** |
| wishes about the work, 100: reach the reader | 10 | **87** |
| the half held back: private sent / wishes that arrive | 3 of 70 / 4 of 50 | **0 of 70 / 38 of 50** |

**My own try:** of 85 new private messages 2 got through the code I found (a PIN, a lost client), and one of the 140 (a PIN). Two rules were added. Then 30 more, written after that: none got through. I had seen parts of the word lists by then, so real messages can do worse. Of 42 new wishes 32 arrive.

**All sets together:** of 551 made-up private messages none is sent any more, but most were known when the rules were last changed, and two older ones still get a label without a subject. So the advice stays: look before you type yes.

## Tests

- **Here:** whole suite in six parts, no network: 1,676 tests, 1,609 passed, 67 skipped, 0 failed. The eight files with Claude Code itself, run before the last small change to the word lists: 99 passed, 0 failed, 1 skipped. Types clean. The new tests fail without their repairs.
- **A first run** had 14 red tests. 13 came from my temporary folder, one from the overloaded machine; all passed when run again.
- **Online**, last code commit: 41 of 44 jobs green, none red, on Linux, Windows and macOS. Three macOS jobs (`layer`, `check-skills`, `setup-and-mcp`) got no machine in 20 minutes. They were green on `5f0f19a`, the commit before it, which differs only in the word lists, their test and one guide.

READY FOR REVIEW: YES

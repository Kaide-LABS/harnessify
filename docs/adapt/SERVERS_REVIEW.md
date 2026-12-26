# Review of `adapt servers` and `adapt check-servers`

Reviewed: `7718be1`. Work on `review/adapt-servers`, with `main` (`e7f5c0e`) merged in. No paid AI call: Claude Code 2.1.358 ran only with an empty home and a local stand-in for the model.

**Checked and seen**

1. *Nothing is lost.* Comments, wrong types, double keys: refused, file unchanged. Byte order mark, Windows line ends and a change between list and yes: kept. 72 runs in groups of six at once, half of them set to be killed at a random moment: no entry lost, and undo in random order gave back the same bytes. A link is refused in the code. A read-only file is replaced on Linux (it stays read-only), as `adapt start` does.
2. *The right server.* In Claude Code itself names count exactly: blanks, signs, other scripts and `*` work, and a `*` takes only the server of that name. A wrong number takes nothing. In a real terminal nothing is asked when `CLAUDECODE` is set.
3. *Secrets.* Keys planted in 13 entries, all screens and `--numbers`: none shown after the repair. `--numbers` holds no names or paths.
4. *Nothing is started*: the builder's spy test passes; the code starts only `git`, before a write.
5. *Hostile texts* come out as codes, each line behind `|`; a 700,000-character text took under a second.
6. *Installed package:* `adapt servers` and `adapt check-servers` work from a packed install. `hfy adapt` does not exist on `main`.

**Repaired** (each with a test that fails without it)

- **Blocker:** a server of `.mcp.json` with the same name as a personal one: Adapt said "Done", and Claude Code started the personal one in its place. Now both stay out. Seen in Claude Code before and after.
- Keys that still showed: bare ones with `/`, only letters or only digits; words in capitals after `--token`; `-pKEY`, `--token:KEY`, `NAME=KEY program`; quoted words of a headers command; short keys in an address.
- "Not called" was untrue for servers used only by subagents, and for names in other scripts or with `__`. Two servers whose tools share a name are now marked.
- Servers seen only in old sessions counted as connected; one that is off showed a cost; a broken `.mcp.json` could be "taken away"; a `~/.claude.json` over 2 MB was partly ignored without a word.
- Undo in another order left an empty list or file; undo with the settings file gone failed for ever; undo and forget printed a server's name with its escape codes.

**Tests.** Local, four parts, no network: 1,587 tests, 1,522 passed, 0 failed, 65 skipped; type check clean. New: `servers-review.test.ts` (11 tests), and one more case in `servers.claude.test.ts`. Online on `7ab5ccc`: all Linux and Windows jobs and `mirror (macos-15-intel)` green. `layer`, `scout`, `check-skills` and `setup-and-mcp` on `macos-latest`: got no machine. So the new server tests have not run on a Mac.

**Fix later**

- A short key written bare (such as `pumpkin`) still shows; no sure rule tells it from a word.
- Listed as connected although off: a `.mcp.json` server not yet approved, connectors switched off by `disableClaudeAiConnectors`, servers outside `allowedMcpServers`.
- Use of a server's resources or prompts, without a tool call, is not counted.
- `hfy adapt ...` as a second way in.
- Not tried: a real claude.ai account, VS Code, the desktop app, the file open in another program on Windows, a person at a Windows computer.

**May be merged:** `7ab5ccc72c8b0329fc19d903a31f0ec759e5d4e9` (branch `review/adapt-servers`; only this page comes after it).

MERGE VERDICT: YES

# Review of `fix/leftovers-1`

26 December 2026, by someone who did not write it. **Verdict: may be merged, with the repairs of this review. The commit to merge: `8f2ec272e34fbe197f25586a222699b8571b2765`** on `review/leftovers-1`. It holds `291405c`, the repairs and `main` `9db57cf`, which had moved (one line of `find.ts` had changed on both sides; both changes are kept). This page on top changes no code. No paid call: Claude Code 2.1.358 ran only with an empty home and shut or local addresses.

## Blockers: `adapt servers` called servers off that Claude Code starts. Repaired

I compared the screen with Claude Code itself in about 145 set-ups. These stood as OFF and were on:

| Case | Now |
|---|---|
| Approved in the main checkout of a git worktree | connected |
| Approved, or not denied, only for the subfolder you stand in | not known, with the reason |
| Not approved, but you once agreed to sessions that bypass permissions: these start it without asking | not known |
| Denied in a settings file with a value of a wrong kind (`"model": 5`): Claude Code leaves out the whole file | connected; nothing is written into such a file |
| Allowed by address, but written with `:443`, a sign-in, `..` or no path | connected; another port: not known |
| Connectors switched off by a variable in the project's own files, which had no effect in `claude -p` | not known |
| Entries that name two things at once or an empty command; one name without a list | as Claude Code reads them |

On Windows, a session in a subfolder or worktree did not read `settings.local.json` of the top or main folder; on Linux it did. There the screen says "not known". Four new tests and one longer one (with Claude Code) fail without the repairs. `START.md` says the new rules.

## Tried, and in order

- **`hfy find`:** 74 questions on two projects, on `main` and here: same places, order and text for a made-up cheap model. The line comes only on stderr; `--json` is the same with and without it. No harm with stderr closed, full or its reader gone. `index`, `update`, `pack` and `stats` say nothing.
- **`adapt servers`:** names with blanks, dots, colons, control characters or none; broken, nested and 3 MB files; wrong types. No crash and no secret on the screen. `undo` brought back exactly the file that was there, also with odd line ends or a byte mark.
- **`hfy adapt`:** 31 command lines from the installed package, each also in two kinds of AI shell: same exit codes, words and refusals, but for the command's name in one hint. In a terminal it asks and undoes. No way round a refusal found. Windows paths: only through the online tests.
- **`hfy job run`:** 35 beginnings (paths, Unicode blanks, a slash alone and more) against Claude Code. All that is let through arrives letter for letter; what would run as a command is refused.

## Tests

- **Here, on the commit above:** 1,639 tests, four files at a time, without a network: 1,572 passed, 67 skipped, 0 failed. The tests with Claude Code itself, run apart: 56 of 56. Type check clean. One run before the last commit had one failure in a recorder test (`write EPIPE` on the busy machine; code not touched here); it passed in every run since.
- **Online, same commit:** "mirror" 4 of 4 and "time of the plain search" 2 of 2 green; "unit tests" ([52018879072](https://github.com/Kaide-LABS/harnessify/actions/runs/52018879072)) 36 of 37 green, none red. `setup-and-mcp (macos-latest)`: got no machine. The server tests did run on a Mac this time.

## Fix later

- Only the common fields of a settings file are checked for a wrong kind. With another one, such as an unknown `defaultMode`, a denied server can still stand as off though it is on.
- Shown as on though off (the lesser fault): all others if the organisation has a `managed-mcp.json`; servers denied by address or command; `disabledMcpjsonServers` with `my_server` for `my.server`.
- Taking a server away on Windows is written at the top; a session begun in a subfolder may not read it.
- `.mcp.json` in a subfolder is not listed. A server named `constructor` shows "about NaN tokens".
- `hfy job run` also refuses a path of one part, such as `/tmp is full`; the message says what to do.
- Not tried: a real claude.ai account, a person at a Windows computer.

MERGE VERDICT: YES

# Review of phase 0, "Mirror" (`feat/adapt-mirror` at `089a58e`)

"Real" below means Claude Code 2.1.356 in a throwaway home, answered by a local stand-in that counts exactly 4 characters a token. No paid service was called.

## Blockers

1. **CONFIRMED. Savings and parts are overstated.** Characters per token are measured without the tools: in real session files the first `prompt_snapshot` has no `tools` (they come in a second one, after the first answer), yet the token total counts them. With a large `CLAUDE.md`, Adapt measured 2.58 (terminal run: 2.54) instead of 4, and showed rule files as "about 15,347" tokens for about 9,600. All savings grow by the same factor. The test sessions put `tools` in the first snapshot, so tests do not see it. (With a small `CLAUDE.md` the value is rejected and 4 is used.)
2. **CONFIRMED. The start leaves out what `SessionStart` hooks add.** `hook_success` is not in the list `START`, so it is subtracted like typed text. Real run with a hook printing about 8,000 characters: Adapt said 12,580; the first request was 14,583 (14% low; mark 1 allows 5%). A made-up session gives 1,990 for 2,990.
3. **CONFIRMED. Savings that will not happen, when the skill list is over its limit (R3).** `described()` reads one line only. A description written as `>-` or `|` counts as 1 or 2 characters, one on the next line as 0. Claude Code lists such a text in full, or cuts it. Real run, 30 cut skills of about 750 characters, list limit set to 6,000 characters: Adapt said "36 tokens of descriptions are cut off" and showed 1,496 tokens of 11 built-in skills (as "not offered yet", one session). Setting those 11 to name-only made the request 180 tokens smaller.
4. **CONFIRMED. `adapt forget everything` says something false about private data.** After one change it printed "Everything is gone from our files", and `ledger.jsonl` stayed, with a full copy of `settings.local.json` (my made-up token in `env` was in it). The build report admits the gap; the program tells the person the opposite.

## Fix later

- A repository can ship `.claude/settings.json` as a link to `/dev/zero`: `start --numbers` took 8.5 GB and crashed. Links are followed on reading.
- `.claude/rules` linked to `/` stops `adapt start` with a fault. A `CLAUDE.md` linked outside the project has lines of that file shown (on screen only).
- `adapt undo CHANGE` asks without naming the project or the change, and changes the project in the ledger, wherever you stand.
- A kill just before the rename leaves `settings.local.json.<id>.tmp`, a copy that git does **not** ignore.
- Built-in deferred tools are shown as "what connected servers add" (no server was set up).
- If the made file is deleted by hand, undo leaves the empty `.claude` folder. The ledger lacks some fields of spec section 8.

## What I checked

- `mirror.test.ts`: `tests 15, pass 15, fail 0, skipped 0`. `npm test`: `tests 393, suites 7, pass 389, fail 0, cancelled 0, skipped 4, todo 0`. `tsc -p src/adapt/layer`: exit 0. Public API: `mirror` and `unit tests` succeeded on `1753cab` and `089a58e`.
- Numbers by hand, made-up home without hooks or cut: start 2,990, offers 25 / 50 / 100, total 175. All as printed.
- Undo: CRLF, byte-order mark, emoji, odd spacing come back byte for byte (values that would not survive are refused); hand edit, hand revert, deleted file, two changes in and out of order, file mode, moved project, link put in later. Kill before the rename, after it, and halfway through the ledger line: the settings file was whole each time and undo did no harm.
- Changes without a yes: none found; the tests for no keyboard, inside Claude Code and a piped "yes" pass. `--numbers` wrote nothing.
- Hostile git settings (`fsmonitor`, pager, hooks, filters) and a `git` program in the project: nothing ran.
- Shareable output: numbers and fixed words only; I found no name or path.
- Real Claude Code applies the settings file of the repository root also when started in a subfolder.
- Later phases: nothing of them is built. The only change outside `layer/` is four lines in `cli.ts`, plus the workflow and report.

## Not checked

A real model, tokenizer or account, so neither mark; `/doctor` and `/skill-doctor`; Windows and macOS myself; the desktop app and editors; the builder's 13 deliberate damages; two `adapt` commands at once; managed settings.

I decided alone: a wrong figure counts as a blocker even though the build report says neither mark was tried, because the person would act on it.

MERGE VERDICT: NO

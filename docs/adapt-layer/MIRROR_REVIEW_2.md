# Second review of phase 0, "Mirror" (`feat/adapt-mirror` at `46f6c53`)

The four old blockers are gone. One new fault of the same kind as the fourth remains. "Real" means Claude Code 2.1.356 in a throwaway home, answered by a local stand-in that counts 4 characters a token. No paid service was called.

## Blocker

1. **CONFIRMED. `adapt forget project` says nothing is recorded, while a copy of the settings file stays.** A person who only ran `adapt start` (all that phase 0 needs) gets "Nothing was found that is recorded for [the project]". `ledger.jsonl` names that project and holds its whole `settings.local.json`; my made-up token was still in it. The same happens after `adapt on` with no source switched on, run from a subfolder. The text goes on to name `forget everything`, but the first sentence is false. Cause: `collect/cli.ts:571` stops before the look at the ledger (line 583). Tried with the real command line in a made-up home.

## The old blockers, tried again

- **Characters a token:** large rule file with an import and a rules folder: 4.00, as sent.
- **Start:** `adapt` against the request less what was typed: plain 15,830 / 15,830; hooks, `@file` and a long prompt 27,981 / 27,982; fake MCP server and output style 17,169 / 17,169; plan mode 17,690 / 17,690; interactive window 17,076 / 17,076.
- **Cut skill list:** the program cuts to the bare name, as assumed. Claimed / real saving: 0 to 1,006 / 0; 199 to 3,020 / 200; 5,034 to 5,437 / 5,028 (6 under the lower end).
- **`forget everything`:** ledger and token gone; what stays is named.

## Fix later

- A project's `.claude/settings.json` with `"skillOverrides": {"a": {"toString": 1}}` makes `adapt start` stop with "unexpected fault" (`claude-start.ts`, `String(v)`).
- `forget everything` with a ledger that can not be read removes it without saying that undo ends or what stays. If `ledger.jsonl` is a link, only the link goes, and "Everything is gone" is printed.
- Unusual headers (quoted key, space before the colon, a key twice) are read much shorter than the program lists them, so the lower figure can be too high if such a skill is cut.
- SUSPECTED: neither the ledger line nor the new file is flushed to disk, so a power cut could keep the change and lose the line.

## What I checked

- `npm test`: `tests 408, suites 7, pass 404, fail 0, cancelled 0, skipped 4, todo 0`.
- `src/adapt/layer/*.test.ts`: `tests 30, pass 30, fail 0, cancelled 0, skipped 0, todo 0`. `tsc -p` for `layer` and `collect` (compiler in a throwaway folder): exit 0.
- Public API at `46f6c53`: `mirror` and `unit tests` succeeded (both failed on the middle commit `9458b53`).
- By hand, 19 then 20 sessions: 395 characters give 69 tokens, 803 give 141, both 210; offered only at 20.
- Undo: two changes in both orders, hand edit, deleted file or folder, file mode, byte-order mark with CRLF: right bytes or a refusal. Real kills before, during and after the ledger line and the rename, in write and undo: undo gave the original bytes, `git status` stayed empty.
- Hostile project: links to `/dev/zero`, to `/` and outside, a pipe, a linked `.claude`, a tracked settings file, git settings naming a program: nothing outside was shown or written, nothing ran.
- Changes without a yes: none found. Shareable output: numbers and fixed words only.
- Later phases: nothing of them in `layer/`.

## Not checked

A real model, tokenizer or account, so neither mark; `/context`, `/doctor`, `/skill-doctor`; Windows and macOS myself; the desktop app and editors; the 12 deliberate damages; two `adapt` commands at once; managed settings; plug-in skills in the real program.

I decided alone: the false sentence is a blocker, because a person would believe their settings copy is gone or was never made, as with the first review's fourth.

MERGE VERDICT: NO

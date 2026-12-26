# Adapt phase 0 "Mirror": the repair

Branch `feat/adapt-mirror`, 2026-12-25. Last code commit `8b11541`. Use it as in [MIRROR_BUILD.md](MIRROR_BUILD.md): `adapt start --numbers` (reads only), `adapt start`, `adapt undo CHANGE`, and now `adapt forget everything` also removes the list of changes and its copies.

## Before and after, same made-up case

| Fault | Before | After |
|---|---|---|
| **B1** characters a token, large rule file (true 4; rules 6,000 tokens) | 2.79; 8,617 | 4.00; 6,000 |
| **B2** start with `SessionStart` hooks (true 4,806) | 1,396 | 4,806 |
| **B3** 100-word description written `>-`, `\|`, next line (true 499 characters) | 2, 1, 0 | 499 each |
| **B3** real program, list over its limit: saving claimed for 11 built-ins (real 256) | 2,619 | 0 to 1,554 |
| **B4** `forget everything` | "Everything is gone", copy of settings stays | ledger removed; what stays in settings files is named |
| Settings file linked to `/dev/zero` | crash (memory, bounded in my run) | not read, and said |
| `.claude/rules` linked to `/` | fault `EACCES` | not read |
| Project `CLAUDE.md` or rules linked outside | 2 outside lines shown | 0 |
| `undo CHANGE` question | names nothing | change, project, "not the folder you are in" |
| Killed before the rename | `git status`: a `.tmp` copy | nothing |
| Built-in deferred tools | "connected servers add 4" | not counted as servers' |
| Made file deleted by hand, then undo; ledger fields | `.claude` stays; 12 | gone; 20 |
| *Same kind:* output style and plan mode text (true 3,106) | 1,744 | 3,106 |
| *Same kind:* text of an unknown kind (3,306 sent) | 1,673 | 2,306 to 3,306 |
| *Same kind:* picture in the first message | start 89,992 | not measured |
| *Same kind:* list of skills given in two pieces (6) | 1 | 6 |
| *Same kind:* a call repeated by a copied session | counted twice, wrong skill offered | once |
| *Same kind:* tool descriptions, stored twice in the file | counted twice | once |

With Claude Code 2.1.356, a throwaway home and a local stand-in (4 characters a token): start 19,646 for a real 19,676 (old code 15,328). Name-only for 26 skills: 2,110 claimed, 2,101 measured.

## Requirements and counts

R1 and R2: the earlier tests still pass; new ones cover the leftover copy, the hand-deleted file and `forget`. R3: names-only and cut-off descriptions add 0 to the lower figure; the cut ones are measured as Claude Code lists them.

- `mirror.test.ts` and `repair.test.ts` here: `tests 30, pass 30, fail 0, cancelled 0, skipped 0, todo 0`
- `npm test` here: `tests 408, suites 7, pass 404, fail 0, cancelled 0, skipped 4, todo 0`
- `tsc -p src/adapt/layer` and `collect`: exit 0. Online on `8b11541`: `mirror` 4 of 4 jobs, `unit tests` 14 of 14.
- All 15 new tests failed on the old code. 12 deliberate damages, each noticed: tools from the first snapshot only; hooks counted as typed; one-line descriptions; no range for unknown kinds; unknown cut length ignored; copied calls twice; built-in tools as a server's; ledger left by `forget`; link out of the project followed; new file written beside the old; `undo` not naming the project; empty folder left.

## Decided, and differing from the plan

- **A cut list gives a range.** Claude Code writes its limit nowhere, so how much of the freed room cut descriptions take back is unknown. The lower figure is what is sure. **Mark 2 then can often not be judged.** The ledger records the lower figure.
- `forget everything` ends undo, and says so before the yes (with `--yes`, only after). `forget project` keeps the ledger, so that undo works, and says so.
- Project files that lead out of the project, or are over 2 MB, are not read, though Claude Code may read them.
- The temporary settings file is made in the `.git` folder. On another disk, or without git, it is made beside the file as before; the next change or undo removes a leftover.
- Without a measurement, 4 characters a token is used and marked "assumed" (plan: 2.5).
- `in_effect_from` holds the words "the next session"; `wrote` (full text) is kept beside `wrote_hash`.
- Size: about 1,700 lines with tests in `layer/`, well over the plan's 800. Shared files: a few lines in `collect/cli.ts`, `store.ts` and the workflow.

## Not tried

A real model, tokenizer or account, so neither mark. `/context`, `/doctor`, `/skill-doctor`. Real Claude Code on Windows or macOS, the desktop app, editors, other versions. The kinds of text known as "before the first word" or "with the prompt" are from 2.1.356 and reading; a new one gives a range. Description headers are read by a small reader, not a full YAML one. Two `adapt` commands at once; managed settings.

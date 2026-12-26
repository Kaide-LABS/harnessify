# Adapt phase 0 "Mirror": the second repair

Branch `feat/adapt-mirror`, 2026-12-26. Last code commit `61e3744`. **Use** as before: `adapt start --numbers` (reads only), `adapt start`, `adapt undo CHANGE`, `adapt forget project`, `adapt forget everything`.

While `ledger.jsonl` names a folder or holds a copy of its settings, `forget`, `status`, `show`, `count`, `ask` and `off` now name it. "The same project" means that folder, one above or below it, a link to it, or a worktree of its repository. Changes of folders that are gone are named too, as they may be this project under an old name.

## Before and after, same made-up case

| Fault | Before (`46f6c53`) | After |
|---|---|---|
| **Blocker:** `forget project` after only `adapt start`; also from a subfolder | "Nothing was found that is recorded" | names the ledger, the folder, the change and how to remove it |
| `show`, same case | "no source was ever switched on" | no source is on, and what the ledger holds |
| `status`, same case | "Everything lies in" the sources' folder; ledger not named | names the ledger |
| `forget project`, settings damaged or gone, from a subfolder | "Nothing was found" | the records are found and removed |
| A record that can not be read, in `status` | "can not be read", then "0 events" | no count |
| `undo` list after `forget everything` | "Adapt has changed nothing" | "No change … is on record"; what was set stays |
| `undo` after the project folder was renamed | "Put back"; the file kept `name-only` | refused; the change stays on record |
| `{"waters": {"toString": 1}}` under `skillOverrides` | "unexpected fault" | runs; that skill is left alone |
| `forget everything`, ledger damaged | no word about undo | says before and after that undo ends and what stays |
| `forget everything`, ledger is a link | "Everything is gone" | "but for what is named here", with the target's path |
| 40-character description: quoted key, space before the colon, key twice | read as 2, 2, 1 | 40, 40, 40 (of a key twice, the longer) |
| Flush of the ledger line and the new file | none | line, then new file, then its folder; undo: file, then line |
| Fault after the new file took its place | recorded as "not written" | stays recorded as made |

## What the tests show

`src/adapt/layer/repair2.test.ts`, 16 tests; 15 failed on the old code (the other is the control: with nothing recorded, the old words stand). R1 and R2 keep their earlier tests; undo and forget are covered further by the new ones. R3 has the header test.

- `src/adapt/layer/*.test.ts`: `tests 46, pass 46, fail 0, skipped 0`
- `npm test`: `tests 424, suites 7, pass 420, fail 0, cancelled 0, skipped 4, todo 0`
- `tsc -p src/adapt/layer` and `collect`: exit 0. Online on `61e3744`: `mirror` and `unit tests` succeeded.

Nine deliberate damages, each noticed: only the exact folder matched (2 tests fail); worktrees not joined (2); gone folders not named (1); damaged ledger taken as whole (2); link not noticed (1); line not flushed (1); new file not flushed (1); records without settings not found (2); first of two keys taken (1).

## Decided, and differing

- `forget project` still keeps the ledger, so that undo works, though section 5.6 of the plan has `forget` delete from the ledger too. When only the ledger holds something, it removes nothing and exits 1.
- `undo` refuses when the project folder is gone.
- Shared with the recorder: `collect/cli.ts` (the messages and `forget`), `store.ts` (the flush), one expected sentence in `count.test.ts`. Its branch may conflict in these.
- Code is in the new `layer/holds.ts` and in `ledger.ts`. The phase was already well over the plan's size, and this adds to it.

## Not tried, and limits

- **One case the program can not know:** a project was renamed and another folder now stands at its old path. Asked from the new name, the ledger's entry counts as that other folder's and is not named.
- No real power cut: the test shows only the order of the flush calls. Windows gives no flush for folders.
- No real Claude Code, model or account in this repair. Windows and macOS only through the online jobs.
- Headers are still not read by a full YAML reader (flow style, anchors).

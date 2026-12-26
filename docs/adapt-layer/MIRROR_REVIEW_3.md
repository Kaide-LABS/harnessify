# Third review of phase 0, "Mirror" (`feat/adapt-mirror` at `c13239e`)

The second review's blocker is gone for the project that was changed. One sentence of the same kind is still there. All cases used made-up homes, projects and tokens. No AI tool was run.

## Blocker

1. **CONFIRMED. "Nothing is recorded" while `ledger.jsonl` holds a copy of a settings file.** Run only `adapt start` in a project and accept a change. Then run `adapt show`, `count` or `ask` from a folder unrelated to it: "Nothing is recorded: no source is switched on." The ledger still held my made-up token. `status` and `undo` from the same folder list the change. Cause: `collect/cli.ts`, `settings()` asks `holds()` only about the current folder, then speaks for everything. `listed(null)` in that test would fix it.
   The old code said much the same, so the repair did not add it. It is narrower than the last blocker: the person must be in another folder. I count it because the sentence names no folder, is false, and a person would not notice.

## Fix later (all CONFIRMED)

- **New with the repair:** if one folder named in the ledger can not be looked at (no permission, or a link loop), `forget project` in *another* project stops with "It did not work: EACCES" (or `ELOOP`) and removes nothing. `show` there prints its count, then the same. `46f6c53` removed the records. `forget everything` was not tried in this state.
- `undo` after a project was renamed **and** a new empty folder made at the old path, with no settings file before the change: "Put back as it was", the change is marked undone, and the renamed folder keeps `name-only`. It does say "not the folder you are in". The repair names this limit for `forget` only.
- Test gap: with `under(a, b)` taken out of `related()` (a change in a folder *below* the one asked from), all 46 layer tests still pass.
- Far-fetched: a pipe as `.git/worktrees/x/gitdir` in a project on record makes `forget project` from another folder hang (stopped after 30 s).

## What I checked

- **Old blocker:** `forget project`, `status`, `show`, `count`, `ask`, `off` after only `adapt start`, and `forget project` from a subfolder and from the folder above: the ledger and project are named.
- **Second review's points:** six odd `skillOverrides` values run; header spellings (quoted key, space or tab before the colon, key twice) all read as 40 characters; flush order seen by wrapping the calls: ledger line, new file, rename, folder (undo: file first, then line). `forget everything` with the ledger damaged, a link, a pipe, a folder, unreadable: the words matched what was left.
- `npm test`: `tests 424`, `suites 7`, `pass 420`, `fail 0`, `cancelled 0`, `skipped 4`, `todo 0`.
- `src/adapt/layer/*.test.ts`: `tests 46`, `pass 46`, `fail 0`. `tsc -p` for `layer` and `collect` (TypeScript 7.1.2 in a throwaway folder): exit 0.
- **Damages, layer tests:** "not written" recorded after the file took its place: 1 fails. No link warning before `forget everything`: 1 fails. The third, `under(a, b)` above: not noticed.
- **Online, public API, `c13239e`:** 18 of 18 check runs succeeded.

## Not checked

A real Claude Code, model or account; Windows and macOS myself; a real power cut; two `adapt` commands at once; the earlier blockers in code the repair did not touch (start measurement, characters a token, skill-list cut).

I decided alone: item 1 is a blocker, by the standard of the second review.

MERGE VERDICT: NO

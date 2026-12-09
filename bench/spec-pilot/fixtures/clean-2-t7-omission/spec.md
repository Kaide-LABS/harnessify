# Phase 1: notes tool

## Part A (first agent)
Build the storage module `src/store.js`.
Files: src/store.js, test/store.test.js

## Part B (second agent)
Build the command line `src/cli.js` with `main(argv, env)`.
Files: src/cli.js, test/cli.test.js

## Contract between parts
- `loadNotes(path)` | `Promise<{nextId:number, notes:{id:number,text:string,done:boolean}[]}>`; a missing file gives `{nextId:1, notes:[]}` | owner A | used by B
- `saveNotes(path, state)` | `Promise<void>`, writes `state` | owner A | used by B
- File format | JSON `{"version":1,"nextId":number,"notes":[{"id","text","done"}]}` | owner A | used by A only (B never reads the file)
- `CorruptNotesFileError` | thrown by `loadNotes` for an unreadable file; B maps it to exit code 2 | owner A | used by B
- `path` | B resolves it from `env.NOTES_FILE` or `.notes.json` in `env.cwd` and passes it in | owner B | used by A

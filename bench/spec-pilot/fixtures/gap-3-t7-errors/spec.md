# Phase 1: notes tool

## Part A (first agent)
Build `src/store.js`. A file that exists but is not a notes file is reported to the caller.
Files: src/store.js, test/store.test.js

## Part B (second agent)
Build `src/cli.js`. A notes file that cannot be read exits with code 2 and prints `corrupt notes file`.
Files: src/cli.js, test/cli.test.js

## Contract between parts
- `loadNotes(path)` | `Promise<{nextId:number, notes:{id,text,done}[]}>` | owner A | used by B
- `saveNotes(path, state)` | `Promise<void>` | owner A | used by B
- File format | JSON `{"version":1,"nextId":number,"notes":[...]}` | owner A | used by A

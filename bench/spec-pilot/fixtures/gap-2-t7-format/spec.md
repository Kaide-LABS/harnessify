# Phase 1: notes tool

## Part A (first agent)
Build the storage module `src/store.js`: it keeps the notes in a JSON file.
Files: src/store.js, test/store.test.js

## Part B (second agent)
Build the command line `src/cli.js`: `main(argv, env)` uses the store for everything it saves or loads.
Files: src/cli.js, test/cli.test.js

## Contract between parts
- `loadNotes(path)` | reads the notes file | owner A | used by B
- `saveNotes(path, notes)` | writes the notes file | owner A | used by B
- Notes file | a JSON file | owner A | used by A

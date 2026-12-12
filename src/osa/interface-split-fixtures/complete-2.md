# Phase 1 - Notes store and CLI

## Goal

A notes store (Part A) and a command line on top of it (Part B).

## Part A (first agent)

Files: src/store.js, test/store.test.js

Build the store in `src/store.js` and test it in `test/store.test.js`.

## Part B (second agent)

Files: src/cli.js, test/cli.test.js

Build the command line in `src/cli.js` and test it in `test/cli.test.js`. Test it against a fake of the store that satisfies the interface below.

## Contract between parts

### Interface: Part A provides to Part B
Provider: Part A
Consumer: Part B
File: src/store.js
Relies on: signature only
Exports:
- `export class CorruptNotesError extends Error {}` throws: none
- `export function load(filePath: string): Promise<{ nextId: number, notes: Note[] }>` throws: rejects with CorruptNotesError when the file is not valid notes JSON; rejects with the file system error for any other read failure
- `export function save(filePath: string, data: { nextId: number, notes: Note[] }): Promise<void>` throws: rejects with the file system error when the write fails
- `export function addNote(data: { nextId: number, notes: Note[] }, text: string): { nextId: number, notes: Note[], id: number }` throws: Error when the next id would not be a safe integer

`Note` is `{ id: number, text: string, done: boolean }`.

## Acceptance-criteria mapping

AC1 to AC3: Part A. AC4 to AC6: Part B.

# Phase 1 - Notes store, service and CLI

## Part A (first agent)

Files: src/store.js, test/store.test.js

## Part B (second agent)

Files: src/service.js, test/service.test.js

Builds the service on the store interface, with a fake store in its own tests.

## Part C (third agent)

Files: src/cli.js, test/cli.test.js

Builds the command line on the service interface, with a fake service in its own tests.

## Contract between parts

### Interface: Part A provides to Part B
Provider: Part A
Consumer: Part B
File: src/store.js
Relies on: signature only
Exports:
- `export function load(filePath: string): Promise<{ nextId: number, notes: Note[] }>` throws: rejects with the file system error when the file cannot be read
- `export function save(filePath: string, data: { nextId: number, notes: Note[] }): Promise<void>` throws: rejects with the file system error when the write fails

### Interface: Part B provides to Part C
Provider: Part B
Consumer: Part C
File: src/service.js
Relies on: signature only
Exports:
- `export async function addText(filePath: string, text: string): Promise<{ id: number }>` throws: rejects with Error when text is empty
- `export async function listAll(filePath: string): Promise<Note[]>` throws: none

`Note` is `{ id: number, text: string, done: boolean }`.

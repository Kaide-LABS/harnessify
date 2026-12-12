# Phase 1 - Notes store and CLI

Parts are not independent.
Reason: src/cli.js imports load and save from src/store.js, so Part B cannot be built or tested without Part A's module.

## Part A (first agent)

Files: src/store.js, test/store.test.js

## Part B (second agent)

Files: src/cli.js, test/cli.test.js

## Contract between parts

### Interface: Part A provides to Part B
Provider: Part A
Consumer: Part B
File: src/store.js
Relies on: signature only
Exports:
- `export function load(filePath: string): Promise<Note[]>` throws: none

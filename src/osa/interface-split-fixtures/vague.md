# Phase 1 - Notes store and CLI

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
- `export function load(filePath)` throws: see Part A
- `export function save(filePath: string, data: any): any` throws: errors as needed
- the usual add, remove and mark functions, etc.

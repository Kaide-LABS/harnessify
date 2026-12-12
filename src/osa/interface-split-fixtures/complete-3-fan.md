# Phase 1 - Parser with two users

## Part A (first agent)

Files: src/parse.js, test/parse.test.js

## Part B (second agent)

Files: src/render.js, test/render.test.js

## Part C (third agent)

Files: src/lint.js, test/lint.test.js

## Contract between parts

### Interface: Part A provides to Part B and Part C
Provider: Part A
Consumer: Part B, Part C
File: src/parse.js
Relies on: signature only
Exports:
- `export function parse(text: string): { blocks: Block[] }` throws: TypeError when text is not a string
- `export const MAX_DEPTH: number` throws: none

`Block` is `{ kind: string, text: string }`.

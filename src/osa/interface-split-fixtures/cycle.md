# Phase 1 - Two modules that use each other

## Part A (first agent)

Files: src/a.js, test/a.test.js

## Part B (second agent)

Files: src/b.js, test/b.test.js

## Contract between parts

### Interface: Part A provides to Part B
Provider: Part A
Consumer: Part B
File: src/a.js
Relies on: signature only
Exports:
- `export function fromA(x: number): number` throws: RangeError when x is negative

### Interface: Part B provides to Part A
Provider: Part B
Consumer: Part A
File: src/b.js
Relies on: signature only
Exports:
- `export function fromB(x: number): number` throws: none

# Phase 1 - Two parts that both claim one file

## Part A (first agent)

Files: src/job.js, test/retry.test.js

## Part B (second agent)

Files: src/job.js, test/pause.test.js

## Contract between parts

### Interface: Part A provides to Part B
Provider: Part A
Consumer: Part B
File: src/job.js
Relies on: signature only
Exports:
- `export class Job { constructor(options?: { maxRetries?: number }); start(): void; fail(): void }` throws: Error when the transition is not allowed

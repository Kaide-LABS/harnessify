# Phase 1 - Job state machine and its pause tests

## Part A (first agent)

Files: src/job.js, test/retry.test.js

## Part B (second agent)

Files: test/pause.test.js

## Contract between parts

### Interface: Part A provides to Part B
Provider: Part A
Consumer: Part B
File: src/job.js
Relies on: the pause, resume and cancel transitions that Part A implements
Exports:
- `export class Job { constructor(options?: { maxRetries?: number }); pause(): void; resume(): void; cancel(): void }` throws: Error when the transition is not allowed

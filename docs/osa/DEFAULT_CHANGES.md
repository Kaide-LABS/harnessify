# Changed defaults

Every change to OSA's default behaviour is listed here, newest phase last. Each entry gives the change, the previous behaviour, the new behaviour, the justification, and how to opt out (or "none").

## Phase 1: measurement

### 1. Every run writes `.osa/runs/<id>/measurements.json`

- **Previous behaviour**: a run left no timing or test record beyond its events and turn ledger.
- **New behaviour**: every run writes a local measurement record (see `docs/osa/MEASURING.md`). It holds wall times, environment, seats, and what cannot be observed. It holds no prompts, secret values or test output.
- **Justification**: needed for trustworthy before/after comparisons. The record is local and never committed, and a failure to write it gives one warning and never fails the build.
- **Opt-out**: none.

### 2. Build-turn prompts include an optional test self-report paragraph

- **Previous behaviour**: build-turn prompts did not mention test reporting.
- **New behaviour**: each executor and reviewer prompt has one more paragraph, inviting the agent to write an optional JSON self-report of the tests it ran, at a path OSA gives it. Agents that ran no tests are told not to write the file. The paragraph does not change what agents must do.
- **Justification**: lets agents' own test runs be counted and labelled separately from OSA's results. OSA never treats a self-report as proof that tests passed.
- **Opt-out**: none.

### 3. No existing configuration default changed in Phase 1

- **Previous behaviour**: as documented in each config key.
- **New behaviour**: unchanged. The only additions are the two items above, and a new event name `measurements_write_failed`, which is emitted only when a measurement write fails.
- **Justification**: Phase 1 is measurement only. Behaviour that affects scheduling, retries, continuity, attestation, the stall monitor and resume is not changed.
- **Opt-out**: none.

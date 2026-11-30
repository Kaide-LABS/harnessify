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

## Phase 2: test command and its safe runner

### 1. The approval TL;DR shows the test command

- **Previous behaviour**: the approval summary said nothing about tests.
- **New behaviour**: the summary has one `**Test command:**` line naming the command, where it came from, and the total time limit. A repository with no command, or one OSA cannot determine, says so, and says its tests are unverified.
- **Justification**: the person approves what will run, and sees when no tests will be checked.
- **Opt-out**: none.

### 2. After approval, the test command makes one baseline run

- **Previous behaviour**: OSA never ran the project's tests.
- **New behaviour**: once the person approves the spec, the detected or configured command runs once on the starting commit, before the first phase. A result other than a pass is recorded in `.osa/runs/<id>/suite-runs.json`, and one warning says whether tests were already failing before the build, or that OSA cannot tell. The build never stops because of the baseline.
- **Justification**: separates failures that already existed from failures the build introduced, so neither is blamed on the build nor hidden.
- **Opt-out**: `tests.baseline: false`.

### 3. The test command is detected from project files

- **Previous behaviour**: no test command existed.
- **New behaviour**: when `tests.command` is not set, OSA reads the project's `package.json` `scripts.test` (npm, pnpm or yarn by lockfile), or the pytest, go or cargo markers. Two or more ecosystems give `unknown`. Detection never reads model text.
- **Justification**: OSA needs a command to run, and the project already declares it.
- **Opt-out**: `tests.detect: false`, or set `tests.command` to an argv array.

### 4. Each test run has a 30 minute limit and no stall window

- **Previous behaviour**: not applicable (no test runs).
- **New behaviour**: each test run is killed after `tests.timeoutMs` (default 1 800 000 ms, that is 30 minutes), along with its whole process tree on every platform. No output-silence (stall) limit applies, so a quiet but long test run is not killed.
- **Justification**: a silent test suite is normal; the total limit protects against a hang.
- **Opt-out**: set `tests.timeoutMs` (10 000 to 14 400 000 ms).

### 5. The test command's environment drops OSA secrets and provider credentials

- **Previous behaviour**: not applicable.
- **New behaviour**: the test process does not receive OSA's secrets or any provider credential variable. Other project variables pass through unchanged.
- **Justification**: a project's tests run code the person wrote; they do not need OSA's or the providers' keys.
- **Opt-out**: none.

### 6. New warnings and events

- **Previous behaviour**: no such warnings or events.
- **New behaviour**: warnings for a baseline result that is not a pass, for a test command changed during the build (`test_command_changed`, one per kind and per run), for a pin that cannot be read, for a run that predates the test command, and for a measurement flush that times out. Events `test_command_pinned`, `test_command_approved`, `test_command_changed` and `test_suite_run` are appended. None of them carries the command's arguments, output or reason text.
- **Justification**: make an unverified or changed state visible without leaking content.
- **Opt-out**: none.

### 7. `measurements.json` gains `starting_commit` and the `baseline` stage

- **Previous behaviour**: records had no starting commit and no baseline stage.
- **New behaviour**: `starting_commit` holds the HEAD read when the run started, and `baseline` is a stage. Records written by Phase 1 still load unchanged.
- **Justification**: "same starting commit" is needed for the comparison in `docs/osa/MEASURING.md`.
- **Opt-out**: none.

### 8. Runs started by an older OSA have no pin and keep their old process

- **Previous behaviour**: as before.
- **New behaviour**: a run with no saved test command (or an unreadable one) is carried on without pinning, approving, the baseline, or drift checks. Its tests are reported as unverified.
- **Justification**: an interrupted older run finishes under the process it started with.
- **Opt-out**: none.

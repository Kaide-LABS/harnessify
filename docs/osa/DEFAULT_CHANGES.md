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

## Phase 3: one test run per code state, before each review

### 1. OSA runs the approved test command before each review and accepts a phase only on a pass

- **Previous behaviour**: OSA never ran the project's tests after the baseline. A phase was accepted on the reviewer's verdict alone.
- **New behaviour**: after a phase's executor turns and before its reviewer turn, OSA runs the approved test command itself, once per code state. A result belongs to the commit it was run on: any later code change (a fix turn, a continuity retry, a reviewer's change, a resume) makes it stale and the suite runs again. A commit that changes only files under `runs/` is not a code change, so step 14 and a reviewer who writes only the next spec never cause a second run. A final-phase reviewer who writes `BUILD_COMPLETE.md` at the repository root does, so that phase runs the suite twice. After the reviewer's turn the phase is accepted only if a pass exists for the code state being accepted. Every attempt is kept in `.osa/runs/<id>/suite-runs.json` and mirrored into `measurements.json`.
- **Justification**: tests an agent says it ran are not evidence. Running them once per code state, by OSA, is the cheapest way to make acceptance rest on a real result.
- **Opt-out**: none for runs with an approved command. `tests.detect: false` without `tests.command` turns tests off; the phases then report their tests as unverified.

### 2. A failing suite gets at most one fix turn, then the run stops as unverified

- **Previous behaviour**: not applicable.
- **New behaviour**: a failed, timed-out, cancelled or not-started run is never a pass. If the last executor slot has not used its continuity retry and the phase has had no fix turn, it gets one more turn with a notice naming the commit, the result and the local log path (no output is copied into the prompt). That turn counts against the existing retry budget, not a new one. If the suite still does not pass, or there is no budget, the run stops with `TESTS_NOT_PASSED` (exit code 26): all commits and uncommitted files are kept and no reviewer turn runs. Carrying the run on starts at the reviewer: the suite runs again once, and a phase never gets a second fix turn. A failure found after the reviewer's turn gets no fix turn, because a fix would change code the reviewer did not review.
- **Justification**: a failure is a reason to stop and say so, not to loop. One bounded fix keeps the cost of a cheap mistake low.
- **Opt-out**: none.

### 3. The reviewer prompt includes the suite result

- **Previous behaviour**: the reviewer prompt said nothing about OSA's own test run.
- **New behaviour**: when a gate is in use, the reviewer prompt has one paragraph: "OSA ran the project's test command on commit <full sha>: passed (<duration>)", or says the tests are unverified and why. The paragraph never carries the command, its output or model text. A failing suite never reaches the reviewer.
- **Justification**: the reviewer can rely on the result and knows exactly which commit it describes.
- **Opt-out**: none.

### 4. Phase notes and the summary carry a "Tests:" line

- **Previous behaviour**: no test result appeared in either.
- **New behaviour**: each phase note ends with one deterministic line: "Tests: passed at <sha12>.", "Tests: unverified (<reason>).", or "Tests: did not pass at <sha12> (<result> (<pre-existing, new or cannot tell>))." The run summary has a "Tests" section with one line per stage. A run with no command, an unknown command, or no saved command says its tests are unverified and never says they passed. A run that started before OSA ran test commands says so.
- **Justification**: the person sees at a glance what was and was not checked.
- **Opt-out**: none.

### 5. Agents are told to run targeted tests

- **Previous behaviour**: the protocol instructions suggested a narrower command only for commands that would take over two minutes.
- **New behaviour**: the spec-author prompt, the protocol instructions and the first executor context tell agents to run the tests relevant to the files they change, and the tests of code that depends on them where that can be determined, and not to run the whole suite repeatedly: OSA runs it once per code state. The two-minute foreground rule stays.
- **Justification**: repeated full runs by agents cost the most time and are replaced by OSA's single run.
- **Opt-out**: none.

### 6. `suite-output/.gitignore` is written

- **Previous behaviour**: not applicable (suite output was written only by the Phase 2 baseline).
- **New behaviour**: before the first test log of a run is written, `.osa/runs/<id>/suite-output/.gitignore` is created with `*` when it is absent, so an agent's `git add -A` cannot commit test output. A file OSA did not write is never overwritten or deleted. This does not keep the rest of `.osa/` out of history, which is a separate decision.
- **Justification**: test output may hold anything the project prints.
- **Opt-out**: none.

### 7. Runs that started earlier keep their old process

- **Previous behaviour**: as before.
- **New behaviour**: a run with no saved test command (or an unreadable one) has no gate: no suite runs, no suite paragraph for the reviewer, no fix turn. A run whose command is `none` or `unknown` has a gate that only reports "unverified".
- **Justification**: an interrupted older run finishes under the process it started with.
- **Opt-out**: none.

### 8. New exit code, event data and a plain write failure

- **Previous behaviour**: the exit codes ended at 25. A failure to save the test command at spec time surfaced as the raw file error.
- **New behaviour**: exit code 26 is `TESTS_NOT_PASSED`. `test_suite_run` events with `kind: "phase"` are appended. `measurements.json` has `osa_process.per_phase_full_suite: true` when a gate is in use. A test command that changed files outside `.osa/` gives one warning per run with a count and no names. Saving the pin still stops the run when it fails, now with "OSA could not save the test command for this run (<path>); nothing was built."
- **Justification**: make the new states visible without leaking content.
- **Opt-out**: none.

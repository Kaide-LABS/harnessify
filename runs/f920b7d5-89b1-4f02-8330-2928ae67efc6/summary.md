# What OSA got done before it stopped

## In short
- OSA will spend less time on each build while catching the same problems it catches today.
- Agents will run only the tests related to what they changed. OSA will then run the whole test suite once for each version of the code and show the reviewer the result.
- Small, low-risk tasks will get a lighter process, but only when there is clear evidence for it. Specs will get shorter, and building independent parts at the same time will be added last and left off by default.
- Every run will record timings and test results locally. You'll know it works when the new tests, typecheck and boundary scan pass and the recorded numbers can be compared between runs.

## It did not finish
The build paused after phase 6.

## Stage by stage

### Stage 1
#### What was built

OSA now keeps a timing record for every build. It notes how long each step takes, which helpers did the work, and basic facts about the computer. Agents can now also send their own short report of the tests they ran. Those reports are stored separately from OSA's own results. New guides explain how to read the numbers. All checks passed, with no failures across more than 1,600 tests.

#### What was decided

- If saving the numbers fails, the build carries on with a warning, so measuring never breaks a build.
- Saving is capped at five seconds, so a stuck save can't hold up a build.
- Agents' reports are kept apart from OSA's results because they are unchecked.
- The numbers are only recorded and don't change how OSA behaves, so they stay neutral.

#### What is uncertain

- This stage finished, but some planned safeguards are missing. Builds don't yet record which version of the code they started from. A save that runs out of time gives no warning. Several edge cases have no tests.
- One of the measures for spotting problems after a build hasn't been defined yet.
- A warning raised at the very end of a build may not show up in the final report.
- **Needs your attention:** the reviewer's chat log may contain a password or key. It was saved unedited. Please check it and remove anything sensitive.

### Stage 2
#### What was built
OSA now works out how to run a project's automated checks. It shows that method on the approval screen and uses it only after you approve. Before any changes are made, it runs every check once to record a starting point and saves the results on your computer. It warns you if the way the checks run changes partway through, and it stops check runs that take too long. This stage finished, and its own checks passed: 1,674 passed, none failed and 16 were skipped.

#### What was decided
- **Time limit:** each check run stops after 30 minutes by default, which covers most projects.
- **Unclear setups:** when a project's setup is unclear, OSA doesn't guess, so it never runs the wrong thing.
- **Windows:** OSA first confirms the program exists, because Windows reports missing programs in a misleading way.

#### What is uncertain
- OSA's working files show up as new files in your project, and saved check logs could be stored in the project's history by accident. **You need to decide** whether to hide them.
- **You need to decide** whether OSA's project notes should keep being saved into the project's history.
- A few planned warnings and tests are still missing. They have been moved to the next stage.
- Nobody has decided what OSA should do if saving the approved method fails.
- Something that looks like a password or access key was saved unchanged in a review log. Please check it.

### Stage 3
#### What was built
After each stage of a build, OSA now runs the project's full set of tests once and shows the result to the reviewer. It runs them again on the final version before accepting it. If nothing has changed since tests last passed, it reuses that result. If tests fail, the agent gets one chance to fix them. If they still fail, the build stops with a plain message and keeps all the work. Stage notes and the run summary now report test results.

#### What was decided
- Only one fix attempt is allowed, so failing runs don't drag on.
- A passing result is reused when the code hasn't changed, to save time.
- Test failures that existed before the build are labelled separately, so new work isn't blamed for them.
- Older runs are marked "tests unverified", to be honest about what was checked.

#### What is uncertain
- The stage completed. In the one full test run, 12 tests were stopped for running too long while the machine was busy. They were not re-run.
- On Windows, projects that start their tests in a common way currently always fail. A fix is planned for the next stage.
- When a paused build is resumed, it may lose track of whether its retry was already used.
- One test runs only on Mac or Linux and has not been run there yet.
- The chat logs contain what look like passwords or keys, and nothing was hidden. Please check them.

### Stage 4
#### What was built
The stage was completed. OSA now checks that every requirement in a project plan is assigned to a stage of the build. It checks once when the plan is first written and again before each later stage starts. If a requirement is missing, OSA gets one chance to fix the plan. If it's still missing after that, the build stops and explains why. OSA also records how long each stage's instructions are, so you can see whether they are getting shorter. Running tests on Windows now works reliably, and the guides were updated.

#### What was decided
- **Only one chance to fix a plan:** this stops the build from going round in circles.
- **Retries count across restarts:** a build that is stopped and started again does not get extra tries.
- **The Windows fix was kept narrow:** this avoids touching how other tools are started.

#### What is uncertain
- **Possible secret in a log:** something that looks like a password or key was saved word for word in a conversation log. Please check it. I assumed it may be real.
- **Final check incomplete:** the builder ran all the tests in three groups and they passed, but the reviewer did not rerun them all.
- **Small gaps:** a few tests and one guide entry are missing. They are scheduled for the next stage.
- **This project doesn't use the new check:** it started before the check existed.

### Stage 5
#### What was built

OSA can now judge at the start whether a task is small and low-risk, and it saves that decision. A small task gets a lighter process: one builder and one reviewer instead of three steps, less research and a shorter plan. If a light task touches a sensitive area, or files it didn't say it would touch, OSA stops it and keeps the work. You can also choose light or full yourself. The saved timing records now show which process was used.

#### What was decided

- Changes to OSA's own core parts always get the full process, to be careful.
- The approval question stays a simple yes or no, so it stays simple.
- If you force a light task without listing which files it will touch, it stops at its first change, to be careful.
- The limit on research sources is a request to the agent and is not enforced.

#### What is uncertain

- The stage finished, but the option to carry on after a safety stop can't be used yet.
- Accepting the risk once also accepts every later warning in that build.
- Some whole-process tests are missing. All tests ran in four groups but never in one pass.
- Saved chat logs may contain passwords or keys. Nothing was hidden, so please check them.
- These fixes have been moved to the next stage.

### Stage 6
#### What was built
OSA can now switch a build to the lighter process at the approval step, not just at the start. Lighter builds now use fewer research sources. If a lighter build stops near a risky area, you can now continue it by approving exactly those areas. Groundwork for building two parts at once also exists, but it is switched off. Every check that was run passed.

#### What was decided
- Building parts at the same time stays off: recovering from crashes or clashes is not safe yet.
- If it is ever turned on, it will build at most two parts at once, to keep it simple.
- You can't choose the lighter process when continuing a stopped build, because there is no approval step there.

#### What is uncertain
This stage finished. However:
- The tests ran in groups that together covered everything, but never all at once.
- The decision to keep it off comes from reading the code, not from measuring anything.
- The reviewer found problems, which are planned for the next stage. For example, switching to lighter at approval doesn't apply its limits, and the approval summary doesn't show the change.
- The saved chat logs may contain what look like passwords or keys. Nothing was hidden or removed, so please check them.

## Choices made for you
- (you confirmed this risky one) 'What cannot be observed' covers at least: how many test runs agents actually make inside provider sessions (only self-reports are available), and time spent inside the provider waiting for tokens versus running tools
- (you confirmed this risky one) Agents' targeted test selection is guided by prompt instructions (spec and context.md); OSA does not run or enforce the per-turn tests itself, and the per-phase full run is the guarantee
- (you confirmed this risky one) A baseline full-suite run happens once on the starting commit before the first phase whenever an approved test command exists; this adds one suite duration to each run, and 'cannot tell' is recorded if it is skipped or fails to run
- (you confirmed this risky one) Detecting a test command covers at least the package.json 'test' script and is executed as program plus argument list (for example the package manager binary with 'test') through the existing runner, without a shell
- (you confirmed this risky one) The change check for the test command hashes the approved command and the content of the package.json script entry it calls (and any obviously referenced config file only if cheap to identify); other indirect changes are reported as not monitored
- (you confirmed this risky one) Default full-suite timeout is 30 minutes and can be configured; the stall window is not applied to the test process, and only the total timeout applies
- (you confirmed this risky one) If an interrupted run is missing the new fields in its saved state, it is treated as created by the old version and keeps its original process (no per-phase suite, full level, sequential)
- (you confirmed this risky one) Process-level classification combines deterministic signals (declared file areas, risky-area path patterns, estimated size) with the intake model's assessment; any missing signal or disagreement yields full, and full is the default
- (you confirmed this risky one) Risky areas are detected after a phase by matching changed file paths against a configurable list of patterns, plus the intake-stated risky areas; an unmatched path in a light run that cannot be classified counts as risky
- (you confirmed this risky one) The acceptance-criterion mapping check relies on stable criterion IDs and requires each phase spec to list the IDs it covers; it runs both after the spec author and after each reviewer-written phase spec
- (you confirmed this risky one) Parallel parts integrate through cherry-pick or merge onto the phase branch in a fixed part order, chosen after research; on conflict the integration is aborted, part branches/worktrees are kept and recorded, and the run stops for the person
- (you confirmed this risky one) The worktree base path defaults to a short directory such as a drive-root-level or user-temp folder named after the run ID, recorded in run state; it is configurable
- (you confirmed this risky one) Parts get their own node_modules only when the person configures an install step; by default parts run without installing, and tests needing dependencies run after integration in the main tree
- (you confirmed this risky one) The default changes are: per-phase OSA full-suite run turned on when a test command is approved, and spec templates changed to targeted testing; parallel stays off and the process level defaults to full
- Speed measurements are saved only on your own computer and never added to your project's saved history, so they don't clutter it or create extra saves.
- Measuring is always on and can't be switched off. This is listed with the other changed defaults, so you know it's new.
- Timings come from records the tool already keeps reliably, so the numbers stay accurate even if a run stops partway.
- The AI helpers can optionally report how their test runs went. Only counts and fixed labels are kept, never their own wording, so nothing unexpected gets into your records.
- The record keeps which AI services and models were used, so you can compare runs fairly. It never keeps instructions, private settings, test output or the helpers' free text.
- If a saved measurement file is damaged, it is left untouched and you get one warning. If saving fails, you also get one warning and it keeps trying, so you don't lose data and aren't flooded with messages.
- The work is split into small steps in this order: measuring, safer test checks, then the other speed-ups, with working on several parts at once coming last. Each step works on its own, so you can stop after any of them. Results for the full set of tests only appear from step 3 on.
- The plan keeps the simplest safe design and reuses existing parts. It rejects options that add risk or write extra data into your project. The questions about working on several parts at once will be settled later using official git guides only. The research on those questions was unclear or unfinished.

## How it was checked
- Research: 35 official documentation source(s), 8 academic paper(s) and 3 existing project(s) were consulted.
- A second AI reviewed the research, but could not open the web sources, so it only checked for consistency.
- Every build stage was written by one AI and reviewed by a different one, and every change was recorded in git.

## What to look at
- This run was carried on from its saved spec: intake, research and spec were not repeated.
- The build was carried on from phase 6: phases 1 to 5 were already finished and kept. 1 commit(s) from the interrupted attempt were folded back into the working tree so the reviewer still sees that work.
- phase 6: chat log: credential-shaped content detected in phase 6 turn 0 (executor/claude-code, prompt entry). The log was written verbatim -- nothing was redacted, masked, or altered.
- phase 6: chat log: credential-shaped content detected in phase 6 turn 1 (executor/claude-code, prompt entry). The log was written verbatim -- nothing was redacted, masked, or altered.
- phase 6: chat log: credential-shaped content detected in phase 6 turn 2 (reviewer/opencode-cli, prompt entry). The log was written verbatim -- nothing was redacted, masked, or altered.
- phase 6: chat log: credential-shaped content detected in phase 6 turn 2 (reviewer/opencode-cli, response entry). The log was written verbatim -- nothing was redacted, masked, or altered.

## For engineers (technical detail)

_Everything above is written for non-engineers; this is the raw detail behind it._

- `decision: The measurement record is stored at '.osa/runs/<osa-run-id>/measurements.json'. That is the OSA run's existing local run directory, next to 'build-turns.json' and 'events.jsonl'. '.osa/' is not committed, so measurements stay local and never create commits. The committed 'runs/<id>/' directory was rejected because measurements would then end up in the target project's history.`
- `decision: Measurement recording is always on and has no config switch. This is a new behaviour, so it is listed in 'docs/osa/DEFAULT_CHANGES.md'.`
- `decision: Per-turn wall times are taken from the existing durable build-turn ledger ('started_at'/'ended_at'), not from new timers inside 'run-loop.ts'. The ledger is already written before each provider starts and updated when it ends, so it is the most reliable source.`
- `decision: Per-phase wall time is measured in the pipeline's existing 'beforePhase'/'afterPhase' hooks. It is split into the dispatch time and the whole phase time, which includes step 14.`
- `decision: Agent-reported test runs come from an optional JSON self-report file that the agent writes to '.osa/runs/<phase-run-id>/test-reports/<phase>/<NNN>-<role>-<provider>.json'. The strict 'HandoffRecord' schema (version 1) is not changed. OSA copies only enum and number values from the file, so no free text from the agent can reach the measurement record.`
- `decision: The self-report file sits in its own 'test-reports/' directory, not in 'handoff/', so the existing handoff directory scans (step 14, resume planning) are not affected.`
- `decision: The measurement record keeps provider ids and the model names from config. Model names are not secrets and are needed for the "same models" comparison. Prompt text, environment values, test output and agent free text are never stored.`
- `decision: An existing 'measurements.json' that cannot be parsed is never overwritten. The recorder turns itself off for that run and reports one warning. This follows the ledger's "never overwrite an unreadable file" convention.`
- `decision: A failed measurement write is reported once, as a warning and the new event 'measurements_write_failed'. Later writes are still attempted, because the in-memory record stays complete.`
- `decision: Phase 1 defines the full-suite result schema and the 'recordSuiteRun' API. Phase 1 has no OSA full-suite runs yet, so 'osa_suite_runs' is always empty after a Phase 1 build. AC1's full-suite part is completed in Phase 3.`
- `decision: The before/after comparison method lives in 'docs/osa/MEASURING.md'. The list of changed defaults lives in 'docs/osa/DEFAULT_CHANGES.md'. The repository has no CHANGELOG file.`
- `decision: The phase plan splits B1 into two phases (the test command and its safe runner, then per-commit gating in the build loop) and B4 into two phases (worktree safety and the design go/no-go, then parallel execution). This keeps each phase shippable on its own and keeps the PRD's order: measurement, B1, B3, B2, B4.`
- `decision: The worktree locking advice and the routine prune advice are contradicted or unconfirmed in the research report. They are not used here. Phase 6 decides from the official git-worktree page alone.`
- `decision: The "verifiable-integration" research topic was not completed. Phase 6 must choose between merge and cherry-pick from the official git-merge and git-cherry-pick pages and record the choice in the B4 design note.`
- `decision: Architecture: kept the original plan after an independent review -- The deciding trade-off is how much risk each alternative adds compared with what it gives back, measured against the PRD's rule to reuse what already exists. The PRD requires reusing the existing process runner, stall monitor and turn ledger. Alternative 1, the sidecar verifier, would add a second supervised process, a channel between processes, and new crash and resume cases on Windows, and it saves no time. Alternative 2, git notes, would write refs into the user's repository. That side effect is not requested, and`
- `tokens (estimated): 413814 total -- file_exploration 41%, research_input 0%, handoffs 10%, spec_prd 7%, tool_output 1%, model_output 42%`

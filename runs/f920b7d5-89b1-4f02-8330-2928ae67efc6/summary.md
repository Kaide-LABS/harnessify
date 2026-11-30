# What OSA got done before it stopped

## In short
- OSA will spend less time on each build while catching the same problems it catches today.
- Agents will run only the tests related to what they changed. OSA will then run the whole test suite once for each version of the code and show the reviewer the result.
- Small, low-risk tasks will get a lighter process, but only when there is clear evidence for it. Specs will get shorter, and building independent parts at the same time will be added last and left off by default.
- Every run will record timings and test results locally. You'll know it works when the new tests, typecheck and boundary scan pass and the recorded numbers can be compared between runs.

## It did not finish
One of the AI tools stopped the build on purpose and said it should not continue.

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

### Stage 4 (did not complete)
#### What was built

OSA can now check that every one of the project's goals is assigned to a stage of the plan. When OSA writes the plan, it runs this check. If any goals are missing, it tries once more and names the ones it missed. The plan-writing instructions now also ask for shorter plans. The related tests and safety checks passed.

#### What was decided

- **One extra try** when goals are missing, to fix gaps without looping.
- **Recheck only when the plan changes,** to avoid wasted work.
- **OSA receives the full list of goals rather than just how many there are.** It needs the list to name what is missing.

#### What is uncertain

**This stage did not finish. It stopped and reported that it was stuck.**

- **Not started:** about half the planned work, including:
  - a second check that runs at review time
  - a clear stop message when goals stay missing
  - recording how long plans are
  - a warning for older runs
  - two leftover fixes from earlier stages
  - the written guides
- **Windows fix unconfirmed:** a fix for running tests on Windows failed once and passed later. Its Windows-specific cases were never confirmed. You need to decide whether to keep it.
- **Not run:** the full test suite.
- **Needs your call:** two small points where the work differs from the original plan.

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
- Speed measurements are saved only on your own computer, next to each run's other records. They never go into your project's shared history, so they won't clutter it or create extra saved versions.
- Measuring is always on and can't be turned off. This is a new default, and it's listed in a document of changed defaults, so it won't surprise you.
- Timings are taken from records the tool already keeps for each work step, with each stage also timed from start to finish. Reusing those records makes the numbers more reliable.
- The AI helpers can optionally report their own test results. Only counts and fixed choices are kept, never their free-form writing, so nothing unexpected ends up in your records.
- Your records keep which AI service and model was used, because you need that to compare runs fairly. Prompts, private settings, test output and the helpers' own wording are never stored.
- If the measurement file is damaged, the tool leaves it alone and warns you once instead of overwriting it. If saving fails, you get one warning and it keeps trying, so you don't lose data.
- Full test-suite results are only planned for now and will show up from the third stage of the work. Until then that section will be empty, which is expected.
- The work is split into small stages that each work on their own: measurement first, then the remaining improvements in the order you asked for. You can stop safely after any stage. Running parts side by side comes last, and only after a written design compares the safe options. Riskier alternatives were rejected because they added risk without saving time.

## How it was checked
- Research: 35 official documentation source(s), 8 academic paper(s) and 3 existing project(s) were consulted.
- A second AI reviewed the research, but could not open the web sources, so it only checked for consistency.
- Every build stage was written by one AI and reviewed by a different one, and every change was recorded in git.

## What to look at
- This run was carried on from its saved spec: intake, research and spec were not repeated.
- The build was carried on at turn 1 of phase 4: phases 1 to 3 and 0 finished turn(s) of phase 4 were kept, and nothing was reset. 3 commit(s) since the turn first started are counted as its work: OSA's record of where each attempt stopped shows they are the turn's own. The unfinished turn reopened its earlier conversation.
- phase 4: Turn 1 of phase 4 (executor/claude-code): the provider could not find its earlier conversation 96999a54-13f9-467e-b115-9543b460c343, so the turn ran again in a new session (279422f0-ed72-4d0f-9610-06fe8ba44dcd). The old id is kept in the build-turn ledger (attempt 2 of .osa/runs/f920b7d5-89b1-4f02-8330-2928ae67efc6/build-turns.json); to try it again, call osa_build with it as session_id.

## For engineers (technical detail)

_Everything above is written for non-engineers; this is the raw detail behind it._

- `Phase 4's own runDispatch() call did not complete successfully: turn reported status "blocked".`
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
- `tokens (estimated): 57021 total -- file_exploration 25%, research_input 0%, handoffs 19%, spec_prd 31%, tool_output 2%, model_output 24%`

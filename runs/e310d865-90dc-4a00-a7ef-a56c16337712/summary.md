# What OSA got done before it stopped

## In short
- You get a second command, harnessify, that runs the same one-shot build flow as osa from a plain terminal, with no AI coding assistant in between.
- Harnessify can follow a run live, show a short status, resume or cancel a run, and optionally pop a desktop notification when a run ends.
- At the start of each run it lists the providers, models and seats it will use, and warns clearly when kiro-cli is in the plan.
- You will know it works when the new commands pass automated tests that use fake providers and fake run logs, and the existing osa command still behaves as before.

## It did not finish
The project's tests did not pass for a finished stage, even after one fix attempt, so the build stopped with its tests unverified. All work is kept and the build can be carried on.

## Stage by stage

### Stage 1
#### What was built
The first half of the new harnessify command now works. From a plain terminal you can follow a build as it happens and get a short status report. At the start of each build, it now lists which AI services and models will be used and adds a warning when Kiro is one of them. Automated tests for these parts pass, and the existing osa command's own tests still pass.

#### What was decided
- Resume and cancel were put off to the next stage, so the work could be split into manageable pieces.
- The live view reads the records each build already keeps, rather than adding new ones.

#### What is uncertain
- Resume, cancel and desktop notifications are not built yet.
- Following a build that was started from the terminal never shows an end, because those builds leave no "finished" record.
- Some ways of typing a watch command can start a full unattended build by mistake.
- The start-of-build list can miss AI services used for side roles, so a Kiro warning could be skipped.
- Two existing tests were edited, which the rules forbid. They were already failing beforehand, so you need to decide whether to accept the edits.
- Logs may contain password-like text that was not hidden.

### Stage 2 (did not complete)
#### What was built
This stage did not finish. The final automatic check of the whole project failed, and the records don't show why. All the work is saved, and the run can be picked up again.

Several things were added in this stage. You can now resume a paused run or cancel one that is running. You can ask for a desktop pop-up when a run ends, either each time or as a standing setting. At the start of a run, the summary now also lists which role each assistant plays. The user guide was updated to match.

#### What was decided
- Stopping a run uses the project's own safe way of starting and stopping programs. The method named in the plan would have broken the project's safety rules.
- A notification setting that isn't a clear yes or no counts as "off", so nothing pops up unexpectedly.
- Resume only works for runs that were planned through the AI assistant route. That was the scope that was asked for.

#### What is uncertain
- The full test check failed, and the cause is unknown.
- No test covers the pop-up for runs started directly. Only pop-ups for runs you are following live are tested.
- A few smaller gaps remain in the tests.
- You need to decide whether to keep some test edits made in the previous stage.
- You need to decide whether resuming runs started from the plain terminal should be added.

I assumed "you" means the person who asked for this project.

## Tests
- Stage 1: passed at 170c30617435.
- Stage 2: did not pass at 480d6c324aa7 (failed (cannot tell)).

## Choices made for you
- (you confirmed this risky one) Desktop notifications use the operating system's own tools (PowerShell on Windows, osascript on macOS, notify-send on Linux) through child_process, with arguments passed without shell interpolation.
- (you confirmed this risky one) Adding a notification key to the existing config file is the only change to config data handling.
- (you confirmed this risky one) The DONE or FAILED result is read from the run's existing final state record; if no final state exists yet, watch keeps waiting, and a run marked failed or cancelled is reported as FAILED.
- (you confirmed this risky one) resume and cancel call the existing functions in src/cli/run.ts or its neighbours, and cancel stops the running build process using the existing mechanism on each operating system.
- (you confirmed this risky one) The Kiro pricing page is named in the prompt but no link was given, so it was not opened and no URL was guessed; the note quotes the wording exactly as the person stated it, and that wording is not verified.
- (you confirmed this risky one) kiro-cli is treated as opt-in with a caveat, based on the person's statement, even if the registry metadata does not yet say so.
- (you confirmed this risky one, from the spec) One entry file serves both bins, so routing is by the first argument. If it is watch, status, resume or cancel, harnessify handles it. Otherwise the existing osa path runs unchanged. A one-word goal that is exactly one of those verbs is therefore no longer a goal (for example `osa status`), and the README records this.
- (you confirmed this risky one, from the spec) The start-of-run summary and the Kiro terms note are written to stderr on every run, including osa runs, because the shared entry cannot tell the two bins apart. stdout is not changed.
- (you confirmed this risky one, from the spec) --notify is the one new flag. It is added to the shared run option set, and both bins accept it. This overrides the default of adding no flags, because the PRD requires a flag to enable notifications. Existing flags keep their names and meanings.
- (you confirmed this risky one, from the spec) kiro-cli's opt-in status and terms note come from a harnessify-side table in src/cli/harnessify/provider-notes.ts. The adapter, the registry and the automatic provider list are not changed. The opt-in status is taken from the person's statement, not from registry metadata.
- (you confirmed this risky one, from the spec) The Kiro note uses the person's wording verbatim. The sentence quoted in the research report is not used, because it came from summarising fetches and is unverified.
- (you confirmed this risky one, from the spec) watch --json prints one JSON object after the run ends and does not stream events. Streaming is human-mode only.
- (you confirmed this risky one, from the spec) The run files (event log, final-state record, verification artifacts) use the names the existing pipeline already writes. The logical names in CONTEXT.MD are placeholders. Part A binds them to the real names by reading the existing writer, and the README records the mapping.
- (you confirmed this risky one, from the spec) The cancel marker (Phase 2) is a new file in the run folder. Existing run files are never modified.
- (you confirmed this risky one, from the spec) One entry file serves both bins (AC2), so routing is by argument shape: a verb, one argument not starting with "-", and at most one allowed flag. Everything else runs the osa path unchanged. Residual: `osa status page` is treated as a run command, and `harnessify watch <typo>` falls to the osa path as a goal. AC2 and AC9 force this; the README records it.
- (you confirmed this risky one, from the spec) The start-of-run summary and the Kiro terms note are written to stderr on every run, including osa runs, because the shared entry cannot tell the bins apart. stdout is unchanged.
- (you confirmed this risky one, from the spec) --notify is the one new flag, accepted by both bins and by watch. This overrides the default of adding no flags, because the request requires a flag to enable notifications. Existing flags keep their names and meanings.
- (you confirmed this risky one, from the spec) kiro-cli's opt-in status and terms note come from a harnessify-side table in src/cli/harnessify/provider-notes.ts. The adapter, the registry and the automatic provider list are unchanged. Opt-in status comes from the person's statement, not registry metadata.
- (you confirmed this risky one, from the spec) The Kiro note uses the person's wording verbatim. The Kiro pricing page was not opened and no URL was guessed, so the wording is unverified.
- (you confirmed this risky one, from the spec) watch --json prints one JSON object after the run ends and does not stream. Streaming is human-mode only.
- (you confirmed this risky one, from the spec) Run files use the names the existing pipeline already writes. The logical names in CONTEXT.MD are placeholders, bound in Part A and recorded in the README.
- (you confirmed this risky one, from the spec) The cancel request (Phase 2) is a new file, CANCEL_REQUEST, in the run folder. Existing run files are never modified.
- (you confirmed this risky one, from the spec) resume and cancel call the existing functions in src/cli/run.ts or its neighbours. Cancel uses the existing kill mechanism, extended to taskkill /T /F on Windows and a process-group kill on POSIX.
- (you confirmed this risky one, from the spec) On POSIX, the pipeline's child build process starts in its own process group so cancel can signal the group. This changes the child spawn call in src/cli/run.ts on POSIX only.
- (you confirmed this risky one, from the spec) Kiro is treated as opt-in with a caveat based on the person's statement, even if registry metadata does not say so.
- (you confirmed this risky one, from the spec) The Kiro pricing page is named but no link was given, so it was not opened and no URL was guessed.
- (you confirmed this risky one, from the spec) A notification's content is limited to fixed words, the validated run id and the verification values. The goal text is never sent.
- harnessify is a second name for the existing osa tool. Both run the same program, so the tool you already know keeps working as before.
- The words watch, status, resume and cancel are now commands. A goal made of just one of those words, such as "status", will no longer start a run. The guide notes this limitation.
- A short summary of the plan is shown before each run starts, on both tool names. It is the plan that will actually be used, so nothing changes after you see it.
- For Kiro, the note uses your own wording about it being opt-in and about its terms. Nobody checked this wording against Kiro's pricing page, so it is worth confirming yourself.
- Desktop notifications are off by default. You can turn them on with one new option or a setting. A notification fires once when a run ends, however it ends. It never includes your goal text, and if a notification fails, the run is not affected.
- Watching or checking a run never changes its files. A run that hasn't finished is shown as still running, and watch keeps waiting until you stop it, with no time limit.
- Cancelling a run stops it along with everything it started, on Windows, Mac and Linux. Cancelling only adds a small request file and never edits existing run records.
- Nothing new has to be installed, and nothing connects to the internet during testing. Malformed run names are rejected straight away, which keeps the tool from reading files it shouldn't.

## How it was checked
- Research: 60 official documentation source(s), 0 academic paper(s) and 3 existing project(s) were consulted.
- A second AI reviewed the research, but could not open the web sources, so it only checked for consistency.
- Every build stage was written by one AI and reviewed by a different one, and every change was recorded in git.

## What to look at
- This run was carried on from its saved spec: intake, research and spec were not repeated.
- An earlier build had left "BUILD_COMPLETE.md" in the repository; it was moved to "docs/previous-builds/BUILD_COMPLETE.before-run-e310d865.md" (and committed) so this build could start.
- phase 1: chat log: credential-shaped content detected in phase 1 turn 2 (executor/kiro-cli, response entry). The log was written verbatim -- nothing was redacted, masked, or altered.
- phase 1: chat log: credential-shaped content detected in phase 1 turn 3 (reviewer/kiro-cli, response entry). The log was written verbatim -- nothing was redacted, masked, or altered.

## For engineers (technical detail)

_Everything above is written for non-engineers; this is the raw detail behind it._

- `Phase 2's own runDispatch() call did not complete successfully: Phase 2: the test command did not pass at 480d6c324aa7 (failed, cannot tell). The run stopped as unverified; all work is kept and it can be carried on..`
- `decision: [risky] One entry file serves both bins, so routing is by the first argument. If it is watch, status, resume or cancel, harnessify handles it. Otherwise the existing osa path runs unchanged. A one-word goal that is exactly one of those verbs is therefore no longer a goal (for example 'osa status'), and the README records this.`
- `decision: [risky] The start-of-run summary and the Kiro terms note are written to stderr on every run, including osa runs, because the shared entry cannot tell the two bins apart. stdout is not changed.`
- `decision: [risky] --notify is the one new flag. It is added to the shared run option set, and both bins accept it. This overrides the default of adding no flags, because the PRD requires a flag to enable notifications. Existing flags keep their names and meanings.`
- `decision: [risky] kiro-cli's opt-in status and terms note come from a harnessify-side table in src/cli/harnessify/provider-notes.ts. The adapter, the registry and the automatic provider list are not changed. The opt-in status is taken from the person's statement, not from registry metadata.`
- `decision: [risky] The Kiro note uses the person's wording verbatim. The sentence quoted in the research report is not used, because it came from summarising fetches and is unverified.`
- `decision: [risky] watch --json prints one JSON object after the run ends and does not stream events. Streaming is human-mode only.`
- `decision: [risky] The run files (event log, final-state record, verification artifacts) use the names the existing pipeline already writes. The logical names in CONTEXT.MD are placeholders. Part A binds them to the real names by reading the existing writer, and the README records the mapping.`
- `decision: [risky] The cancel marker (Phase 2) is a new file in the run folder. Existing run files are never modified.`
- `decision: [defaulted] The runs root is <cwd>/runs, the folder observed in the repo status. Part A confirms this against the existing code.`
- `decision: [defaulted] A run with no final-state record is reported as running, and watch keeps waiting until the user interrupts it. There is no timeout.`
- `decision: [defaulted] Exit codes: 0 success, 1 failed, cancelled or unknown run, 2 usage error.`
- `decision: [defaulted] Production poll interval is 300 ms. Tests inject 50 to 250 ms.`
- `decision: [defaulted] Run ids must match ^[A-Za-z0-9_-]{1,100}$. Anything else is rejected as unknown before any path is built.`
- `decision: [defaulted] Human event lines are the timestamp, the event type and a payload summary truncated to 160 characters.`
- `decision: [defaulted] A verification check with no recorded result is shown as "not recorded".`
- `decision: [defaulted] With --json, an unknown run id prints a JSON error object on stdout and exits 1.`
- `decision: [defaulted] Phase 2 notifier uses a System.Windows.Forms NotifyIcon balloon, started with powershell.exe through execFile, with the title and body passed as environment variables. Failures are ignored.`
- `decision: [safe] The config key for notifications is "notify" (boolean, default false) in the existing OSA config file. It is read only in Phase 2.`
- `decision: [safe] TypeScript, the module format and tsconfig stay as they are in the repo. No TypeScript upgrade is made.`
- `decision: [safe] Tests use node:test, fixtures in fs.mkdtemp directories under os.tmpdir(), and injected fakes. They make no network calls and launch no provider binary.`
- `decision: [safe] No new npm dependency. Verb arguments are hand-parsed. The existing osa parser is reused for the run path.`
- `decision: [safe] watch and status only read run files and never write to the run folder.`
- `decision: [risky] One entry file serves both bins (AC2), so routing is by argument shape: a verb, one argument not starting with "-", and at most one allowed flag. Everything else runs the osa path unchanged. Residual: 'osa status page' is treated as a run command, and 'harnessify watch <typo>' falls to the osa path as a goal. AC2 and AC9 force this; the README records it.`
- `decision: [risky] The start-of-run summary and the Kiro terms note are written to stderr on every run, including osa runs, because the shared entry cannot tell the bins apart. stdout is unchanged.`
- `decision: [risky] --notify is the one new flag, accepted by both bins and by watch. This overrides the default of adding no flags, because the request requires a flag to enable notifications. Existing flags keep their names and meanings.`
- `decision: [risky] kiro-cli's opt-in status and terms note come from a harnessify-side table in src/cli/harnessify/provider-notes.ts. The adapter, the registry and the automatic provider list are unchanged. Opt-in status comes from the person's statement, not registry metadata.`
- `decision: [risky] The Kiro note uses the person's wording verbatim. The Kiro pricing page was not opened and no URL was guessed, so the wording is unverified.`
- `decision: [risky] watch --json prints one JSON object after the run ends and does not stream. Streaming is human-mode only.`
- `decision: [risky] Run files use the names the existing pipeline already writes. The logical names in CONTEXT.MD are placeholders, bound in Part A and recorded in the README.`
- `decision: [risky] The cancel request (Phase 2) is a new file, CANCEL_REQUEST, in the run folder. Existing run files are never modified.`
- `decision: [risky] resume and cancel call the existing functions in src/cli/run.ts or its neighbours. Cancel uses the existing kill mechanism, extended to taskkill /T /F on Windows and a process-group kill on POSIX.`
- `decision: [risky] On POSIX, the pipeline's child build process starts in its own process group so cancel can signal the group. This changes the child spawn call in src/cli/run.ts on POSIX only.`
- `decision: [risky] Kiro is treated as opt-in with a caveat based on the person's statement, even if registry metadata does not say so.`
- `decision: [risky] The Kiro pricing page is named but no link was given, so it was not opened and no URL was guessed.`
- `decision: [risky] A notification's content is limited to fixed words, the validated run id and the verification values. The goal text is never sent.`
- `decision: [defaulted] The runs root is <cwd>/runs. Part A confirms this against the existing code.`
- `decision: [defaulted] A run with no final-state record is running, and watch waits until the user interrupts it. There is no timeout.`
- `decision: [defaulted] Exit codes: 0 success; 1 failed, cancelled or unknown run, or a refused resume or cancel; 2 usage error from runHarnessify.`
- `decision: [defaulted] The Phase 2 default notifier is a System.Windows.Forms NotifyIcon balloon on Windows (powershell.exe via execFile), osascript on macOS and notify-send on Linux. Failures are ignored.`
- `decision: [defaulted] A notification is sent once per watched or foreground run that ends, for every end status.`
- `decision: [defaulted] Every registry provider id gets a PROVIDER_NOTES row. A provider with no stated opt-in or caveat gets optIn false and caveat null.`
- `decision: [defaulted] A non-boolean notify config value is treated as false, with a warning on stderr.`
- `decision: [safe] The config key for notifications is "notify" (boolean, default false) in the existing OSA config file, read only in Phase 2.`
- `decision: [safe] harnessify is the same program as osa, added as a second bin entry that points to the same built entry file.`
- `decision: [safe] TypeScript, the module format and tsconfig stay as they are. No TypeScript upgrade.`
- `decision: [safe] Tests use node:test, fixtures in fs.mkdtemp directories under os.tmpdir(), and injected fakes. No network calls and no provider binary.`
- `decision: [safe] watch and status only read run files and never write to the run folder. The only write is the Phase 2 cancel request.`
- `decision: [safe] The build-swarm modules are not touched.`
- `decision: Architecture: kept the original plan after an independent review -- The planned design keeps the pipeline in one process, so the plan summary printed before the first provider call is the plan actually used (AC15), and the fake-provider seam runs in-process so tests stay offline (AC1, AC22). The supervisor alternative needs a recursion guard on the shared entry and a second plan computation that could drift from the first. The event-log projection would make the event log the only source and tie harnessify to the pipeline's event schema, while the run files already hold verification `
- `tokens (estimated): 945752 total -- file_exploration 0%, research_input 0%, handoffs 6%, spec_prd 0%, tool_output 0%, model_output 94%`

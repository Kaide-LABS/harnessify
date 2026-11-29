# What OSA got done before it stopped

## In short
- OSA's build phase will stop cutting off a working build step after a fixed 30 minutes. Instead it will watch for signs of activity and stop a step only after 10 quiet minutes, or after 2 hours in total as a safety limit.
- Before each build step starts, OSA will save which AI conversation that step uses. If the run stops for any reason, all files and saved changes are kept.
- Resuming will restart at the step that did not finish. Steps that already finished are skipped, and the AI picks up its old conversation with a note that it was cut off.
- You will know it works when the automated tests, using simulated AI tools and short timers, show stalled and over-limit steps reported correctly. They must also show a resume that continues only the unfinished step without losing any work.

## It did not finish
One of the AI tools needed for the build was not ready (missing, out of date, or not signed in), so nothing could be built.

## Stage by stage

### Stage 1 (did not complete)
#### What was built
Nothing. This stage did not finish, and it stopped before any work began. None of the planned changes exist yet: the smarter build-step timer, the saving of AI conversations, and the ability to resume.

#### What was decided
No choices were made for you. The stage stopped before any decisions came up.

#### What is uncertain
- **The stage did not complete.** Before starting, the system checks that the AI tool it uses to do the work is ready. That check failed.
- The system tried to find out whether the AI tool is signed in, and the attempt itself returned an error. So we don't know whether it is signed in or not. This is different from being signed out. It just means the answer couldn't be read.
- **What you need to do:** ask whoever set up the AI tool on this computer to check its sign-in status by hand. Once that's fixed, run this stage again from the start.
- I'm assuming no files were changed, since the stage stopped before doing any work. The facts I was given don't say so directly.

## Choices made for you
- (you confirmed this risky one) Existing turnTimeoutMs is reinterpreted as the hard ceiling for build turns, so a config that sets it caps the turn at that value. Its default for build turns changes from 30 minutes to 2 hours, and a separate new setting holds the stall window.
- (you confirmed this risky one) Active monitoring applies only to build-phase turns. Other phases keep the fixed turnTimeoutMs behaviour.
- (you confirmed this risky one) A silent long-running command counts as alive when the provider's process tree still has running descendant processes other than the provider itself. This is found by a dependency-free process listing for each platform.
- (you confirmed this risky one) Files under the run's own records directory, .git internals other than refs and HEAD, and dependency or build output folders are ignored as file-change signals, so OSA's own writes do not keep a stalled turn alive.
- (you confirmed this risky one) The session id is stored in the existing run records and resume-state file (alongside src/osa/resume-state.ts data), written and synced before the provider process is spawned, as an optional field so older records still load.
- (you confirmed this risky one) Codex, Copilot and Antigravity are treated as unsupported for caller-chosen session reopen unless their installed CLI help shows an equivalent flag. Those providers use the new-session fallback.
- (you confirmed this risky one) The optional operator-supplied session id for pre-change runs is given as a new option on the existing resume command (for example --session-id <id>), and applies only to the unfinished turn.
- (you confirmed this risky one) Conditions that make resume unsafe include: a git merge, rebase or cherry-pick in progress; a held index.lock; HEAD no longer containing the recorded commits of completed turns; or a missing working tree. In these cases OSA stops with an explanation and does not modify anything.
- (you confirmed this risky one) The cut-off note added to the resumed or fallback prompt is a short fixed text appended to the existing turn prompt, not a rewritten prompt.
- (you confirmed this risky one) Stall and ceiling stops are classified with the existing failure-kind module as new resumable failure kinds, separate from network-outage retries. They are not retried automatically within the same run.
- **Builds can run for up to 2 hours (up from 30 minutes).** This is still a single time limit you can change, so long jobs aren't cut off too early.
- **A build is also stopped if it shows no signs of life for 10 minutes.** This is a separate setting you can change. Signs of life include printed output, new saves to the project, changed files, growing log files and helper programs still running. A frozen build gets caught quickly instead of tying things up for hours.
- **Only the building and reviewing steps are watched this way.** The other writing steps (gathering requirements, research, writing the spec) keep their current fixed time limits.
- **When a build is stopped, the program it started and all of that program's helper programs are shut down too, on Windows, Mac and Linux.** Nothing is left running in the background. One side effect on Mac and Linux: pressing Ctrl+C in the terminal no longer reaches the build tool directly. The normal cancel option still stops everything.
- **Stopped builds give a clear message.** It says whether the build "stalled" or "hit the hard ceiling," and when the last sign of life was seen. The build is not retried automatically, so you decide what happens next.
- **Monitoring is careful not to stop a working build by mistake.** It never reads the contents of the AI tools' logs, only whether they are growing. If a check itself fails, the error is added to the message instead of being hidden.
- **Later phases let you pick up an unfinished build where it stopped.** Each build step is recorded so it survives a crash. You can give a session id when resuming, but only through the existing build-resume option, not a new command. Older runs still open normally.
- **The original design and the locked requirements stay as they are.** The design was kept after an outside review because it is simpler and more reliable. The settings are documented in the README's existing settings section; no new document is added.

## How it was checked
- Research: 85 official documentation source(s), 0 academic paper(s) and 3 existing project(s) were consulted.
- A second AI reviewed the research, but could not open the web sources, so it only checked for consistency.
- Every build stage was written by one AI and reviewed by a different one, and every change was recorded in git.

## What to look at
- The research check by opencode-cli was consistency-only: it has no web access to open the cited sources.
- 61 research claim(s) were not confirmed by the independent check.

## For engineers (technical detail)

_Everything above is written for non-engineers; this is the raw detail behind it._

- `Phase 1's own runDispatch() call did not complete successfully: executor_providers[0] names opencode-cli, which is not healthy: OpenCode's credential state could NOT be determined (opencode auth list exited 1). This is not the same as being signed out; run 'opencode auth list' yourself..`
- `decision: 'providers.turnTimeoutMs' is now the hard ceiling for build turns. Its allowed range stays 1000–7200000 ms and its default changes from 1800000 to 7200000. No separate 'turnCeilingMs' key is added, so there is only one ceiling setting.`
- `decision: New key 'providers.turnStallMs' sets the stall window: integer, 1000–7200000, default 600000. A stall window equal to or longer than the ceiling is accepted without a validation error. The ceiling then decides.`
- `decision: 'RunConfig.turn_stall_ms' and 'DriveConfig.turn_stall_ms' are optional with no schema default. Existing test fixtures that build these objects by hand therefore still typecheck. The default is applied in one place, 'src/domain/turn-limits.ts'.`
- `decision: The 'turn_timeout_ms' schema default in 'RunConfig' and 'DriveConfig' also becomes 7200000. The one existing test that asserts the old 1800000 default ('src/domain/driver.test.ts') is updated. It is not a review-independence, git-verification, hashing or attestation test.`
- `decision: Only turns dispatched through 'runTurn' ('src/dispatch/turn.ts') are monitored. That covers both build executor turns and the build reviewer turn. Text calls (intake, research, spec, agents, step 14) keep the fixed 'textTimeoutMs' path in 'runProcess' with no changes.`
- `decision: A build turn's signs of life are: stdout/stderr bytes; a change of HEAD (a new commit); a change in the path, size or mtime of modified or untracked, non-ignored repo files ('.osa/' and 'node_modules/' excluded); growth of the provider's session-log files (best effort, per provider); and running descendant processes below the provider process.`
- `decision: A descendant counts as a sign of life only at depth 1 or more below the spawned process. When 'runProcess' relaunched through the 'cmd.exe' shim, it must be at depth 2 or more, because the provider itself is then a child of 'cmd.exe'.`
- `decision: Activity is detected by polling, never by 'fs.watch'. A stall is decided only at the end of a completed probe round. Activity is credited at the time it was detected, so a slow probe (for example PowerShell on Windows) cannot cause a false stall.`
- `decision: A probe that fails or throws counts as "no evidence", never as alive. Its error text is kept, at most 3 distinct messages, and appended to the failure message.`
- `decision: Windows process listing uses 'powershell.exe -NoProfile -NonInteractive -Command' with 'Get-CimInstance Win32_Process', never 'wmic'. POSIX uses 'ps -A -o pid= -o ppid='. Both run through 'runProcess'.`
- `decision: On POSIX, monitored provider spawns use 'detached: true', and the whole process group is stopped (SIGTERM, then SIGKILL after 5 s). On Windows, OSA runs 'taskkill /pid <pid> /T /F' and waits for it to finish, then kills any descendant PIDs seen in the last snapshot that are still alive. Non-monitored spawns keep today's kill behaviour.`
- `decision: A monitored POSIX child is in its own process group, so it no longer receives the terminal's SIGINT directly. 'osa_cancel' and the cancel scope still kill its whole group.`
- `decision: Stall and ceiling stops still use 'TurnTimeoutError', so the exit code (10) is unchanged. They carry 'details.failureKind' '"stalled"' or '"ceiling"' plus 'details.stop'. The network-outage retry does not retry them, and nothing retries them within the same run.`
- `decision: The failure-message templates are fixed in Phase 1 §A.6. A stall message always contains the word "stalled". A ceiling message always contains "hit the hard ceiling". Both contain "Last sign of life:" with a kind label and an ISO-8601 UTC time.`
- `decision: No PID-reuse guard (CreationDate comparison) is added in Phase 1. A tracked PID is killed only if it is still alive straight after the tree kill.`
- `decision: Session-log watch targets in Phase 1, resolved from the turn's merged spawn environment:`
- `decision: claude-code: '<CLAUDE_CONFIG_DIR or ~/.claude>/projects/<cwd with every non-alphanumeric character replaced by '-'>/*.jsonl'. If the encoded name is longer than 200 characters, OSA watches 'projects/*/*.jsonl' instead.`
- `decision: opencode-cli: the 'opencode.db', 'opencode.db-wal' and 'log/*.log' files under its data directory.`
- `decision: codex-cli: today's and yesterday's 'sessions/YYYY/MM/DD/*.jsonl' under 'CODEX_HOME'.`
- `decision: copilot-cli: 'session-state/**' and 'logs/*' under 'COPILOT_HOME'.`
- `decision: antigravity-cli: none.`
- `decision: Phase 2 narrows the claude-code target to '<session-id>.jsonl'. File contents are never parsed, only size and mtime.`
- `decision: The Claude Code adapter keeps '--output-format json' in Phase 1. Liveness for Claude never depends on its stdout.`
- `decision: Fake provider CLIs are Node scripts written into temp directories at test time and started with 'process.execPath', following the existing 'src/util/exec.test.ts' pattern. A shared kit lives in a file ending '.test.ts' so the boundary scan skips it.`
- `decision: Tests use node:test (the repository's runner), not Vitest. Injected windows are 300–600 ms stall, 50 ms poll and at most 3000 ms ceiling. Every process-spawning test sets its own '{ timeout }' of at most 20000 ms.`
- `decision: Phases 2–3: the durable per-turn ledger is stored at '.osa/runs/<osa-run-id>/build-turns.json', next to 'resume-state.json'. 'resume-state.json' gets no new required field, and older runs, which have no ledger, still load.`
- `decision: Phase 3: the person supplies an optional session id through a new optional 'session_id' field on the existing 'osa_build' resume input. The CLI has no resume command. The id applies only to the unfinished turn.`
- `decision: Phase 2: OpenCode's accepted session-id format is checked against the installed 'opencode run --help' and a fake CLI. Codex, Copilot and Antigravity count as "no caller-chosen id", and take the fallback, unless their installed '--help' shows an equivalent flag. Phase 2 checks this for each one.`
- `decision: One recommendation in the research report, to amend acceptance criterion 10, is ignored. The locked PRD is immutable.`
- `decision: Documentation goes into README.md's existing config section. No new document is created.`
- `decision: Architecture: kept the original plan after an independent review -- The PRD tells us to reuse 'src/util/exec.ts' as the process runner, and our design keeps the code that kills the process tree and reports results in one place. Alternative 1 would split that work across two processes and add a message protocol between them. It would also add another launch layer on top of the Windows 'cmd.exe' shim, which makes the AC21 tree-kill tests harder and goes against the reuse constraint. Alternative 1's main benefit is that monitoring keeps running after OSA itself crashes, but the PRD does`
- `tokens (estimated): 701112 total -- file_exploration 0%, research_input 50%, handoffs 0%, spec_prd 35%, tool_output 0%, model_output 15%`

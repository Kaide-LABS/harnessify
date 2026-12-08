# What OSA got done before it stopped

## In short
- OSA's build phase will stop cutting off a working build step after a fixed 30 minutes. Instead it will watch for signs of activity and stop a step only after 10 quiet minutes, or after 2 hours in total as a safety limit.
- Before each build step starts, OSA will save which AI conversation that step uses. If the run stops for any reason, all files and saved changes are kept.
- Resuming will restart at the step that did not finish. Steps that already finished are skipped, and the AI picks up its old conversation with a note that it was cut off.
- You will know it works when the automated tests, using simulated AI tools and short timers, show stalled and over-limit steps reported correctly. They must also show a resume that continues only the unfinished step without losing any work.

## It did not finish
The finished project did not pass the final check against the requirements.

## Stage by stage

### Stage 1
#### What was built

This stage is finished. A build step is no longer cut off after a fixed 30 minutes. OSA now watches for signs that the AI is still working, such as saved changes, edited files, its conversation log growing, or programs it is running. It stops a step only after 10 quiet minutes, or after 2 hours in total. When it stops a step, it says why and when the AI last showed activity. Work already done is kept, and any leftover helper programs are shut down. The plan for the next stage, saving conversations and resuming, has been written. That part is not built yet.

#### What was decided

- OSA ignores a standard Windows background helper, because counting it made every AI look busy all the time.
- OSA never stops a step on its very first check, because slow first checks were stopping steps that were still working.
- On a busy computer, tests allow more time, so they don't fail just because the machine is slow.

#### What is uncertain

- The full set of tests has not yet passed in one run on this busy computer. Some tests ran out of time, but none gave a wrong result.
- One test sometimes fails and then passes when run again.
- A few smaller safety items are still unfinished or untested on Mac and Linux.
- In the worst case, one phase could run for about 6 hours.

### Stage 2
#### What was built

Stage 2 is finished. Before each build step starts, OSA now saves a record of which AI conversation that step will use. The record is saved before any work begins, and it is updated when the step finishes, stops or fails. This record is what will later let a stopped run pick up where it left off. When a step stalls, OSA now explains more clearly why. It is also more careful to stop only its own processes. The written guide was updated, and a detailed plan for the next stage was written.

#### What was decided

- Two of the AI tools, Claude Code and OpenCode, get saved conversations. Three others, Codex, Copilot and Antigravity, don't, because they can't start a conversation under a name OSA picks.
- If OpenCode refuses a new conversation before doing any work, OpenCode runs that step again without one, so the build keeps going.

#### What is uncertain

- Resuming a stopped run is not built yet. That is the next stage.
- The full set of tests was never run all at once. It was run in parts, and those parts passed.
- One test only runs on Mac or Linux, so it has never been run.
- Two unrelated tests failed once when the computer was busy, then passed.
- A step marked "finished" in the record may still not have been accepted.
- Copilot wasn't installed, so it wasn't checked.

### Stage 3
#### What was built

When a build stops partway through, it can now restart at the step that didn't finish. Steps that already finished are skipped, and the AI goes back to its earlier conversation with a note that it was cut off. Before restarting, the system checks that the project is in a safe state. If it isn't, it explains why and changes nothing. Builds started before this change can also be resumed. A guide explaining all of this was written.

#### What was decided

- If the AI's earlier conversation can't be found, the step restarts in a new conversation, so the build can still go on.
- You can provide a conversation to continue, but it is refused if it doesn't match the one on record, to avoid mixing up work.
- A finished step whose saved work later went missing is redone, not refused, so the build can carry on.

#### What is uncertain

- The stage completed, but the reviewer found a real risk. In one failure case during a restart, unsaved work from the step that was cut off can be erased. This goes against the promise that no work is lost, and you need to decide how to handle it.
- The full test suite was never run in one go on a machine that wasn't busy. One slow test sometimes ran out of time.
- One test only runs on Mac or Linux and has not been run yet.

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
- Each build step can now run for up to 2 hours instead of 30 minutes, so long jobs aren't cut off early. There's still just one time limit setting.
- A new setting stops a build step that shows no activity for 10 minutes (adjustable), so a stuck tool doesn't waste your time. If this is set longer than the overall limit, the overall limit wins.
- "Activity" means output from the tool, new saved work, changed project files, growing tool log files or helper programs still running. Slow checks on Windows won't wrongly mark a step as stuck, and a check that fails never counts as a sign of activity.
- Only the building and build-review steps are watched this way. Planning, research and writing steps keep their current fixed time limits.
- When a step is stopped, the tool and every helper program it started are shut down, on Windows and on Mac/Linux. One side effect: on Mac/Linux, pressing Ctrl+C in the terminal no longer stops these tools directly, but OSA's own cancel still stops everything.
- A stopped step fails the same way a timeout does today, so anything that reacts to that result keeps working. The message will say "stalled" or "hit the hard ceiling" and give the last time activity was seen. Stopped steps are not retried automatically.
- Later phases will save a record of each build step, so you can resume an unfinished step after a crash and optionally give the tool's session ID. This is only possible through OSA's build resume option, as there is no command-line resume command. Older runs still load.
- The approved requirements stay as they are, one research suggestion to change them was set aside, and the new settings are explained in the existing settings section of the README. I assumed testing and internal design choices don't matter to you, so I left them out.

## How it was checked
- Research: 85 official documentation source(s), 0 academic paper(s) and 3 existing project(s) were consulted.
- A second AI reviewed the research, but could not open the web sources, so it only checked for consistency.
- Every build stage was written by one AI and reviewed by a different one, and every change was recorded in git.

## Does it actually work?
- The final check could NOT be carried out (claude-code: The AI provider took too long to answer and was stopped.), so the result is unverified.

## What to look at
- This run was carried on from its saved spec: intake, research and spec were not repeated.
- The build was carried on from phase 1: phases 1 to 0 were already finished and kept. 2 commit(s) from the interrupted attempt were folded back into the working tree so the reviewer still sees that work.

## For engineers (technical detail)

_Everything above is written for non-engineers; this is the raw detail behind it._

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
- `tokens (estimated): 1539016 total -- file_exploration 10%, research_input 0%, handoffs 6%, spec_prd 3%, tool_output 1%, model_output 80%`

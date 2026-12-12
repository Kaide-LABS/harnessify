# The hung swarm build: what the record shows, the cause, and the fix

Run: benchmark `speed3`, exprlang, swarm, run 3 of 3 (kiro-cli on both seats, `--part-reviewers`). Result row: build wall 7,378 s, error `osa exited 10: ... hit the hard ceiling of 2h 0m 0s (providers.turnTimeoutMs) ... Last sign of life: running child process (3 running child process(es) (pids 27396, 27714, 27717), using CPU) at 2026-12-12T01:08:06.830`. The other five runs of the same benchmark built in 246 to 381 s. The test counts in the row (89 pass, 0 fail, acceptance 37/37) are those of the build as it stood; the turn that hung was the last one.

## What the process list shows

`health.log` (one block a minute: `rss`, `pcpu`, `args` of the five largest processes by memory; no pid, no parent). It cannot show the pids named in the error, and a process outside the five largest never appears.

| Time (UTC) | What the list shows |
| --- | --- |
| 23:05 to 23:07 | two `kiro-cli acp ... --effort low` (the two part builders, executor tier), then one |
| 23:08:45 | one `kiro-cli acp ... --effort high` (a reviewer-tier turn: the narrowed turn after the parts). The builders are gone |
| 23:09:45 | `node p.mjs` appears, 224 MB, `pcpu` 100 |
| 23:09:45 to 01:07:47 | `node p.mjs` in 119 of 119 blocks at `pcpu` 100; RSS 224 MB, 246 MB at 23:19, 276 MB at 23:39, 297 MB at 01:07. The `kiro-cli acp` process sits at 0.1 to 0.4% the whole time |
| 01:08:47 | everything of the run is gone, including `bench/run.ts`. The error's last sign of life is 01:08:06 |

The brief put the hang at about 23:20 to 01:20. The list says the turn started about 23:08 and ended about 01:08, which matches the 2-hour ceiling to the minute.

## What the three processes were

Established:
- One of them was `node p.mjs`: a relative script name, so a script the agent wrote and ran from the turn's working directory. It is the only descendant that appears in the list.
- `ps` `pcpu` is CPU time divided by the process's age. It was 100 in the first block, one minute after the process started, and 100 in every block after. A process that waits (a watcher, a server, a prompt) averages far below that. This one never waited: a loop that never ends.
- Memory grew by about 73 MB over the two hours, fast in the first minute and slowly after, so the loop kept allocating (for example a list that grows). The script is a throwaway of the agent's, not a part of the code under build.
- The provider process used 0.1 to 0.4% CPU throughout: the model was not working. It was waiting for the command it had started (its shell tool) to return. It never did.

Not established:
- What `p.mjs` did. The file is not in the record, nor is the part's worktree. With the exprlang task a parser or tokenizer loop that does not advance on some input is likely, but that is a guess.
- The other two pids. They are small processes (a shell and a wrapper such as `timeout` or `sh -c`, probably, as the shell tool starts the command through one); the list cannot show them, and ppid is not recorded, so the parent chain is inferred, not seen.
- Which turn it was beyond "after both part builders": the effort level and the order point to the narrowed turn (reviewer tier). The run's `events.jsonl` was not kept. The error text says "Phase 1's own runDispatch() call", which is the driver's wrapper for any stop in the phase.
- Whether the turn had written or committed anything before it hung. Nothing in the record says.

## Why the turn did not end

1. The agent started a command that never returned. The turn's shell tool had no limit of its own that stopped it.
2. The watchdog (`src/util/exec.ts`) stops a turn after `providers.turnStallMs` (10 minutes) without a sign of life. Idle children were already bounded by the change of `feat/swarm-more-parts` (30 minutes).
3. `processTreeProbe` (`src/dispatch/activity.ts`) returned `busy` on every poll in which the descendants used at least 5% of a core over the last 2 minutes and at least 1 s of CPU. `busy` is recorded as activity, so the stall clock restarted on every poll. A spinning process passes that test for ever. Nothing bounded it except `providers.turnTimeoutMs`, the 2-hour ceiling.
4. Per-part timeouts in the swarm are the same turn limits; the swarm has no clock of its own. A part whose turn was stopped as stalled was retried once (`retryableCause`), but the combined review, the turn that hung here, had no retry: a stop ended the run.

So it was a command that never ends (a loop), seen by the harness as a busy child, with the model waiting on it. It was not a test watcher, a server left running, an open handle, or a model turn waiting on something else.

## The fix

See `DEFAULT_CHANGES.md`, "A turn kept alive only by busy child processes is stopped after a no-progress window". In short: child activity is now evidence that something is running, not that it gets anywhere. Real progress (output, commit, file change, session-log growth) and, for the CPU window, a command that starts or ends restart the clock. After `turnBusyChildMs` (40 min) of CPU-only children, or `turnChildChurnMs` (60 min) of children that only launch commands, the turn is stopped, its process group and descendants are killed, `turn_no_progress` is logged, and the stopped part or combined review is run once more, told why.

What was not verified: the fix has not been run with a real model, and the hung command was not reproduced (its source is not in the record). The real-process test spins a loop under a real `ps` and shows the kill and the bystander left alone; it does not show kiro-cli's own behaviour when its tool process is killed (the provider is killed with its process group, so its session ends with the turn).

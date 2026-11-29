# Stage 2

## What was built

Stage 2 is finished. Before each build step starts, OSA now saves a record of which AI conversation that step will use. The record is saved before any work begins, and it is updated when the step finishes, stops or fails. This record is what will later let a stopped run pick up where it left off. When a step stalls, OSA now explains more clearly why. It is also more careful to stop only its own processes. The written guide was updated, and a detailed plan for the next stage was written.

## What was decided

- Two of the AI tools, Claude Code and OpenCode, get saved conversations. Three others, Codex, Copilot and Antigravity, don't, because they can't start a conversation under a name OSA picks.
- If OpenCode refuses a new conversation before doing any work, OpenCode runs that step again without one, so the build keeps going.

## What is uncertain

- Resuming a stopped run is not built yet. That is the next stage.
- The full set of tests was never run all at once. It was run in parts, and those parts passed.
- One test only runs on Mac or Linux, so it has never been run.
- Two unrelated tests failed once when the computer was busy, then passed.
- A step marked "finished" in the record may still not have been accepted.
- Copilot wasn't installed, so it wasn't checked.

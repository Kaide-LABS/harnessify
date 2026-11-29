# Stage 3 (final)

## What was built

When a build stops partway through, it can now restart at the step that didn't finish. Steps that already finished are skipped, and the AI goes back to its earlier conversation with a note that it was cut off. Before restarting, the system checks that the project is in a safe state. If it isn't, it explains why and changes nothing. Builds started before this change can also be resumed. A guide explaining all of this was written.

## What was decided

- If the AI's earlier conversation can't be found, the step restarts in a new conversation, so the build can still go on.
- You can provide a conversation to continue, but it is refused if it doesn't match the one on record, to avoid mixing up work.
- A finished step whose saved work later went missing is redone, not refused, so the build can carry on.

## What is uncertain

- The stage completed, but the reviewer found a real risk. In one failure case during a restart, unsaved work from the step that was cut off can be erased. This goes against the promise that no work is lost, and you need to decide how to handle it.
- The full test suite was never run in one go on a machine that wasn't busy. One slow test sometimes ran out of time.
- One test only runs on Mac or Linux and has not been run yet.

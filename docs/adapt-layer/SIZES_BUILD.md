# Adapt phase 1b: how big are my jobs?

Built on `feat/adapt-sizes`. It has not been run on anyone's real history, so there is **no measurement and no verdict yet**. The hint itself is not built.

## How to use it

In the folder of this repository, in your own terminal (PowerShell or Windows Terminal on Windows), not inside Claude Code; Node 22.18 or newer:

    git fetch origin && git switch feat/adapt-sizes
    node --no-warnings src/adapt/collect/cli.ts sizes

It lists your projects (paths, on your screen only), asks which take part, and prints numbers only. That block, from "Measurement of phase 1b" down, can be shared. It calls no model, sends nothing, installs nothing and writes no file. As with every `adapt` command, Adapt's own copies of typed words older than 30 days are removed.

## What the tests show (`src/adapt/layer/size.test.ts`, invented text only)

- **R47:** six files by `Edit`, one changed by hand and one by `sed -i`: 6 files, the right lines. A commit by the agent begins a new job. Nothing is stored.
- **R48:** 90 small and 20 large jobs, with lists that call every job small, or every job large: "stop", no hint. With 14 large ones: "too little data".
- **R49:** more than 60 typed requests each give what section 23.4 names. Pasted, code-block and quoted words do not count. A script's request is counted nowhere. The "same request body with and without the hint" part waits for phase 3b.
- **Also:** failed and refused edits, sub-agent files, resumed and forked copies counted once, no names or words in the printed numbers, a home folder with a space, Windows line ends inside edits, lines of 3 MB and one over 16 MB.

Full suite, Linux, Node 22.24: `tests 444, suites 7, pass 440, fail 0, cancelled 0, skipped 4, todo 0`. The new file: `tests 13, pass 13, fail 0`. `tsc`: exit 0.

Online run on `e6b4c2c`: success. The run before it had one job (macOS) that GitHub never gave a machine.

Eight deliberate damages, each caught (tests failed, of 13): failed edits counted 2; commits ignored 6; copies not joined 1; sub-agent files not read 1; large only above 6 files 2; "not" ignored 1; "no better than the share" dropped 1; script requests counted 1.

A made file of 802 MB with 356 jobs: 3.5 s, 127 MB of memory.

## What differs from the plan, or had to be decided

- **Sub-agent files** note no result for an edit that worked, so the reader of phase 1 would have missed all of them. Edits are read from the call and whether it succeeded. A `Write` over an existing file there counts every line.
- **A job** has at least one edit. It counts if its first edit is within 30 days. **Lines** are, for each edit, the added or the removed ones, whichever are more.
- **The call for a job** is the last "small" or "large" among your typed requests before its first edit. With none, as when the agent commits and goes on by itself, it is unsure.
- **Long requests** (over 1,000 characters or 6 lines) are unsure: the reader takes them as not typed by hand. If you write long orders, the measurement does not test the lists on them.
- **Files named** are recognised by common endings. "Just do it", "no plan" and "first a plan" give no line.
- **Not counted:** Claude Code's own notes, plans and scratch folder; notebooks. Other files outside the project are counted, as the hook of 23.4 would.
- **Left out:** edits in worktrees or in folders that are gone (the count is printed). Sub-agents in a worktree are counted with their session.
- **A commit** is a `git commit` in a shell command that succeeded. One by hand, inside `bash -c`, or followed by a failing command does not end a job.
- **Forks** that share an uncommitted edit count as one job.
- **Shell changes:** files are counted only where the session file names them. Otherwise only commands that *can* change files are counted, which is far too many if read as changes.
- A fourth verdict, **between** (section 16), is printed. "Two people together" means adding two printouts by hand.
- Shared files: a few lines in `transcript.ts` (hand over each entry), `screens.ts` (two exports) and `cli.ts`.

## Not tried

- Real history, and the command with a person at the keyboard (the tests call it, and check that a pipe is refused).
- Session shapes were seen for one Claude Code version, by field names, in this build's own session and one throw-away sub-agent. Resumed, forked and nested sub-agent files are made up after the plan and may differ.
- Windows and macOS only through the online jobs.

# Review of Job 2: `hfy job run --check` and `--lean`

Branch `review/job-check`, made from `build/job-check` (`d41a8ef`); main was at `757f92e`, already in it. Last code commit: `b803d34`. No paid call: here only stand-ins ran; Claude Code itself ran only in the online tests, in an empty home against a listener on the same computer.

## Found and repaired, each with a test that failed before

1. **The cost could come out too low.** The code trusted that Claude Code counts a continued conversation from its beginning. If it counts from its own start, or can not take the conversation up, the first part was lost (0.10 in place of 0.20 dollars). The record now tells which it is, and the first part is added if it is missing. That the real one ever does this was not seen: with another session in between, the sum was right online, but that test does not show whether the repair was needed there.
2. **"Check passed" without proof.** If the check was green before the job and nothing was done, the line said only `Check passed at low.` It now adds that it passed before the job too and does not show that the job was done. The history gains `check_before`.
3. **A check that ended in time could count as late,** if it left a program running and the limit fell into the two seconds after it. That could have cost a needless second part.
4. **Windows, checks that mislead.** `a ; b` runs only `a` and can pass without `b`; `./x` is never found, yet Claude was started and paid; in a network folder `cmd.exe` works in the Windows folder. All three are now refused before anything is paid.
5. **`-wNAME`,** the short form of `--worktree`, was let through, so that the check looked at another folder than Claude. Refused.
6. Links that programs write for the terminal are taken out of what goes to Claude, as colours were.

JOB.md now also says that only the last exit code counts (`npm test | tail` passes when the tests fail), and what to write on Windows.

## Tried without finding harm

- **Money:** never a third start. After Ctrl-C (once and twice) or a closed window, in a real Linux terminal, nothing more started, and nothing was left running, in the check before the job and in the first part; Ctrl-C also in the check after it and in the second part. A usage limit in the first part: no second part. `--max-budget-usd` holds for both parts.
- **The person's work:** nothing in the code undoes or commits anything. A check that is too late is ended with all it started, on Windows too.
- **The check command:** quotes, spaces, pipes, `&&`, 100 MB of coloured output (under three seconds). No output of the check and no command in the history.
- **Without the new options:** five command lines against main: the same calls, history and error codes. Only the usage text is longer.

## Tests

- Whole suite in two halves side by side, on `9085494`: 1,694 tests, 1,623 passed, 71 skipped, 0 failed. After the last change, which touched only `src/job`, those tests ran again: 0 failed. Types clean.
- Online on `b803d34`: "unit tests" ([52063716352](https://github.com/Kaide-LABS/harnessify/actions/runs/52063716352)) 40 of 40 and "mirror" 4 of 4 green, **at the second attempt**. At the first, one test of the scout on Windows was red (`src/scout/talk.test.ts`, a program still running after five seconds) and one macOS part was cancelled. This branch does not touch the scout, that part was green on the commit before, and it was once red on main too, in another test. The cause was not looked for.

## Left as it is

- Not tried: Ctrl-C and a closed window on Windows; `--check` on a Mac.
- A program that the check leaves in the background can run on, as when it is run by hand; JOB.md says so.
- If the second part breaks off, the sum is "not known"; the figures of the first part stand only on the screen.
- With the person's own `--resume` and a cap, the old cost may count too: then there is no second part, never too much spending.
- Merely imaginable: after `kill -9` or Ctrl-\ a check runs on until it ends by itself.
- That `--check` or `--lean` saves money is still unproven; JOB.md says so.

MERGE VERDICT: YES

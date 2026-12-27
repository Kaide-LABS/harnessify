# Job 2: `hfy job run --check` and `--lean`

Branch `build/job-check`, last code commit `d41a8ef`, from main `757f92e`. No paid call was made: Claude Code 2.1.358 itself ran only in an empty home against a listener on the same computer.

## What was built

- **`--check "npm test"`**: the check runs before the job; Claude starts at low effort; the check runs again. Red: the same conversation is continued once at medium with the last 4,000 bytes of the check, then the check runs a last time. Still red: an error code, the files stay. The history gains `check`.
- **`--check-minutes N`** changes the limit of 10 minutes. The plan named a default but no way to change it.
- **`--lean`**: the 13 tools are not allowed, for this run only; also without `--check`. No file is written. The list is in `src/job/lean.ts`.
- Without the new options the call to Claude Code and the history are as before.

Only `src/job/**` and `docs/JOB.md` were touched. No line was needed elsewhere.

## What differs from the plan, and why

1. **The two parts must not be added up.** Claude Code already counts a continued conversation from its beginning. The last figures are the sum.
2. **"Over 4 minutes: probably paid again" is replaced by what the record shows.** The cache lasts five minutes or an hour, so the clock would often be wrong. The line speaks only if the continuation really read less than half of the conversation from the cache, and gives the tokens.
3. **The change from low to medium should not cost the cache.** Claude Code sends the new effort with the new message and leaves the tools, the instructions and the earlier messages as they were (seen in its requests).
4. **`CLAUDE_CODE_EFFORT_LEVEL` goes before `--effort`.** So it counts as the person's own effort. With their own effort the continuation runs at the same one, not at medium. The line names the effort found in the record.
5. **`--max-budget-usd` is counted anew at each start.** The second part gets only what is left; with nothing left there is none.
6. **A first part that ended badly is not continued**, but the check still runs. `--no-session-persistence` and `--worktree` are refused with `--check`.
7. **`--lean` may save less than the plan says.** In 2.1.358, in an empty home, only three of the 13 (Workflow, ScheduleWakeup, ReportFindings) are described at the start: 12,900 characters, very roughly 3,200 tokens instead of 4,869. The others are only named until they are searched for. P1 has a pass mark of 4,000 tokens and may miss it.
8. **A tool that the person names after `--` stays on.** For notebooks that is needed: `--lean` does not look for `.ipynb` files, and Claude is not told what is missing.

## Tests

- 21 new tests: 19 with a stand-in for Claude Code (17 of them also on Windows), 2 with Claude Code itself. In copies of the code, 26 single parts were taken out one by one; each time the test for it failed.
- Full suite here: 1,686 tests, 1,617 passed, 69 skipped, 0 failed. That run had no Claude Code named; all of `src/job` was also run with it, 0 failed. Types clean.
- Online on `d41a8ef`: "unit tests" ([52055880700](https://github.com/Kaide-LABS/harnessify/actions/runs/52055880700)) 40 of 40 green, "mirror" 4 of 4, on Linux, Windows and macOS. The tests of `src/job` run there on Linux and Windows, not on macOS.

## Not proven

- That `--check` or `--lean` saves money or does more jobs right: that is P3. Both are options, and JOB.md says so.
- That the real service keeps the cache when the effort changes. Only the requests were seen.
- Ctrl-C and a closed window on Windows during a check; `--check` on a Mac; a real `npm test` (the tests use small Node programs).
- A missing program is noticed only if it is the first word: `cd sub && nothing-there` counts as a red check, and Claude starts.
- That the list equals the one of Job 1: Job 5 is to test that.

READY FOR REVIEW: YES

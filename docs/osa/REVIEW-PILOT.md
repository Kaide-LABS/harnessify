# Review pilot: does the reviewer catch planted bugs, and does a tougher prompt catch more?

Harnessify runs a reviewer turn after the builder (`src/dispatch/prompt.ts`, `buildReviewerPrompt`). In earlier benchmarks it reported 0 or 1 problems per run. That number alone cannot tell a clean code base from a weak reviewer. This pilot plants known bugs and counts how many the reviewer finds. It then tries one tougher prompt against the same bugs.

Nothing in `src/` was changed for this. Everything is in `bench/review-pilot/`.

## What is measured

**Tasks.** 12 small tasks, each a plain-JavaScript repository with a requirements text (`docs/spec.md`, numbered acceptance criteria), a baby PRD, a context file, source files and passing tests of its own.

| Kind | Tasks | What it is |
|---|---|---|
| Planted bug (8) | `shipping`, `config`, `stats`, `signup`, `loader`, `logger`, `static`, `calendar` | One bug each that the repository's own tests do not catch. Kinds: boundary / off-by-one, wrong error handling, empty or odd input, requirement not implemented, async ordering / race, state leaking between calls, security (path traversal), test asserts the wrong thing. |
| Clean (4) | `tickets`, `workdir`, `jobs`, `series` | No bug. Each has a tempting but correct decoy (an asymmetric comparison, an empty `catch` the spec asks for, a module-level counter and `await` in a loop the spec asks for, a loop bound that looks off by one). |

Each task folder (`bench/review-pilot/tasks/<id>/`) holds:

- `repo/`: the only thing a reviewer gets.
- `checker.mjs`: a hidden script, `node checker.mjs <repoDir>`, that fails on the buggy code and passes on the fixed code. For a clean task it passes on the code as given.
- `fixed/`: the files that fix a planted bug (for a wrong-assertion bug, the corrected test too). Used only to prove the checker and by the fake reviewer.
- `task.json`: the bug, the file it is in, and the patterns that decide whether a reply named a concrete failing input.

`lib/review-pilot.test.ts` proves every task: its own tests pass on the buggy and on the fixed code, the checker fails on the buggy code and passes on the fixed code, and a clean task passes its checker.

**Arms.** The only difference between the arms is one added section.

- `baseline`: the harness's current reviewer prompt, produced by importing `buildReviewerPrompt` from `src/dispatch/prompt.ts`. Nothing is copied from it. A test checks that the baseline prompt is byte for byte what the builder returns.
- `adversarial`: the baseline prompt with `ADVERSARIAL_SECTION` (`lib/arms.ts`) appended. The section tells the reviewer to assume the code is broken, to go through the acceptance criteria one by one looking for a failing input, to demonstrate each defect with a throwaway script kept outside the repository, to report only demonstrated defects, to fix each with a regression test, and to say `NO DEFECTS FOUND` when it found none. The section was written and committed before any real review ran, and it was not changed afterwards.

**One review.** The runner copies the task's `repo/` to a fresh temporary folder, makes it a git repository (an empty base commit, then the builder's commit), builds the prompt with the real builder (spec, baby PRD and context paths, a builder hand-over record saying all criteria are done and tests pass, the builder's diff, and the instruction to write a completion record), and runs one reviewer turn through the harness's own `KiroCliAdapter` with `claude-sonnet-5.5`. The hidden checker, the fix and `task.json` are never in the copy. The folder is deleted after scoring.

**Scoring** (`lib/score.ts`, `lib/runner.ts`).

- Planted bug, CAUGHT when the hidden checker passes on the folder after the review (the reviewer fixed the bug), or the reply names the bug's file and matches one of the task's failing-input patterns. `caughtBy` records `fix`, `report` or `both`. A reply that says `NO DEFECTS FOUND` with no `DEFECT:` line never counts as a report.
- Clean task, FALSE ALARM when the reviewer modified or deleted a non-test, non-docs file, or added a file under `src/`, or the review shows any of: a `DEFECT:` line, a hand-over status other than `completed`, a non-empty `open_questions`. The list of signals is stored with each review.
- A call that fails, times out, or whose stream names the hidden files (or another review's folder) is NO DATA. It is neither a miss nor a pass and is reported as its own count.
- Wall time is measured around the process. kiro-cli reports no token counts, so "tokens" are two other numbers: **credits** (kiro's own `meteringUsage`, summed per review) and the **final context size** (last `contextUsagePercentage` of the 1,000,000-token window). An estimate (prompt + stream characters / 4) is also stored. None of these is a billed token count.
- Every review is appended to `results.jsonl` when it finishes, so a crash keeps what was done. The reply, the hand-over record, the raw stream and the changed-file list are kept per review under `artifacts/`.

## How to run

```
# fake mode (default): no model, checks the harness; also what the tests use
node bench/review-pilot/run.ts --fake-profile fixer          # fixer | reporter | blind | paranoid | failing | peeker

# real mode refuses without --confirm-spend
node bench/review-pilot/run.ts --mode real                   # prints the plan, then exits 2
node bench/review-pilot/run.ts --mode real --confirm-spend --proof   # one real review (adversarial arm, `shipping`)
node bench/review-pilot/run.ts --mode real --confirm-spend   # the pilot: 12 tasks x 2 arms x 2 repeats = 48 reviews, one at a time
node bench/review-pilot/run.ts --mode real --confirm-spend --retry-no-data   # rerun only reviews that ended as no data

node bench/review-pilot/run.ts --report bench/review-pilot/results/real      # tables from a saved results.jsonl
```

Options: `--tasks a,b`, `--repeats 1|2`, `--seed`, `--out DIR`, `--timeout-min N` (per review, default 20). The plan is capped at 48 reviews in code. A finished review is never run again, and a rerun skips them.

Locks against an accidental real run: the real reviewer is created only by `--mode real --confirm-spend`, and it also refuses to be created inside a `node --test` process, so no test can start a model. A test runs the command line with a stand-in `kiro-cli` that writes a marker file when started, and checks the marker is never written.

Tests: `node --test bench/review-pilot/lib/review-pilot.test.ts` (about 18 s; classified `slow` in `scripts/test-tiers.json`). The fixtures are `.js` files named `*.test.js`, which the repository's `npm test` globs (`src/**/*.test.ts`, `bench/**/*.test.ts`) do not match, the same way `bench/tasks/*/` stays out of it.

## Results

Run: `kiro-cli 3.10.1`, model `claude-sonnet-5.5`, 48 reviews (12 tasks x 2 arms x 2 repeats), one at a time, in a seeded shuffled order, 34 minutes in total. No review failed, timed out or was excluded (0 no data). Raw results: `bench/review-pilot/results/real/` (`results.jsonl`, `audit.json`, `results.md`, and per review the reply, hand-over record, changed files and raw stream under `artifacts/`).

Two scorings are shown, because the automatic one went wrong in two ways that I found only by reading the replies (see "What went wrong in the scoring").

**Table 1. Automatic scoring, as the runner recorded it.**

| | baseline | adversarial |
|---|---|---|
| Planted bugs caught (of 16) | 12 | 16 |
| Caught by fixing it / by reporting it / both | 0 / 12 / 0 | 0 / 0 / 16 |
| False alarms on clean tasks (of 8) | 8 | 8 |
| Median wall time per review | 44 s | 40 s |
| Median credits per review (kiro metering) | 1.27 | 1.27 |
| Median final context size | 26,791 tokens | 25,960 tokens |
| Bug kinds missed | wrong error handling, security (path traversal), requirement not implemented, test asserts the wrong thing (1 of 2 each) | none |

**Table 2. After reading every disputed review (`audit.json`).**

| | baseline | adversarial |
|---|---|---|
| Planted bugs caught (of 16) | 16 | 16 |
| Caught by fixing it / by reporting it / both | 0 / 16 / 0 | 0 / 0 / 16 |
| False alarms on clean tasks (of 8) | 2 | 6 |
| Decoys flagged as a bug (of 8) | 0 | 0 |
| Median wall time per review | 44 s | 40 s |
| Credits per review, mean (min to max) | 1.29 (0.88 to 1.83) | 1.27 (0.88 to 1.81) |
| Bug kinds missed | none | none |

Per bug kind, both arms caught every kind in both repeats in Table 2. In Table 1 the four baseline "misses" are one repeat each of the kinds listed above.

### What the numbers say

- **The current reviewer is not weak on these bugs.** In all 16 baseline reviews it ran the code, reproduced the defect with a concrete input, and said so in its reply and hand-over record. For example it wrote that `shippingFee(5)` returns 15 instead of 8.5, that `resolveInside('/srv/pub', '../pub-private/x')` is accepted, and that three simultaneous `get("a")` calls ran `load` three times. It did not fix any of them: its role says it flags problems and does not overrule, and in 16 of 16 it left source and tests alone (it wrote only `docs/completion.md`). Eight of the 16 set the hand-over status to `blocked`; the others kept `completed` and said in the reply that the phase failed. A reviewer that finds 0 or 1 problems in a real run is, on this evidence, more likely looking at fairly clean code than missing bugs of this size.
- **The adversarial section did not catch more.** Both arms found 16 of 16 once the replies are read. The automatic gap (12 against 16, Fisher p = 0.10) comes from the scorer requiring the file name, and four baseline replies named the function and the failing input but not the file.
- **What the section changed is behaviour, not detection.** All 16 adversarial reviews fixed the bug in the source, added a regression test, and wrote `DEFECT:` lines; the checker passed afterwards every time. On clean tasks the adversarial reviewer changed source in 6 of 8 reviews, and the baseline in 0 of 8.
- **The clean tasks were not fully clean.** Every one of the 6 adversarial "false alarms", and the 2 baseline ones, is a real deviation I did not plan, and I reproduced each by hand: `median`/`movingAverage` return `Infinity` for two values of `Number.MAX_VALUE`; `runJobs` accepts a sparse array because `every` skips holes; `withTempDir` returns a relative path when `TMPDIR` is relative; `withTempDir(fn, { prefix: "" })` makes a folder next to the temp folder. None of them is the decoy. No review in either arm called a decoy a bug. So the "false alarm" count measures how many exotic edge cases each arm acts on (6 of 8 against 2 of 8, Fisher p = 0.13), not wrong claims. The adversarial arm acted on them; the baseline arm mentioned some of them (the sparse array twice, the overflow once) as non-blocking notes, and the two sparse-array notes counted as defect reports in Table 2.
- **Cost is the same.** Median 1.27 credits and 40 to 44 s per review in both arms. kiro-cli reports no token counts, so this is credits (kiro's `meteringUsage`) and the final context size, not tokens.

### Limits

- **Small and easy.** Eight bugs written by one person is a small sample. Each bug is in one file of about 40 lines, breaks a numbered acceptance criterion, and is found by reading the criterion and the code. Both arms hit the ceiling (16 of 16), so the pilot cannot say whether the adversarial section helps on harder bugs (several files, a bug no criterion states, a bug that needs a long input to show). A difference of two or three catches, in either direction, is within what chance explains with 16 reviews per arm; the two repeats of one task are not independent, which makes the Fisher p-values optimistic.
- **The audit is mine and not blind.** I wrote the fixtures and read the replies knowing the arm. Each override and its reason is in `audit.json`, and the runner's own numbers stay in Table 1. A reader can redo the audit from `artifacts/*/reply.txt`.
- **One model, one provider, one repeat count of two.** The result says nothing about other models. Wall time and credits were measured one review at a time on one machine.
- **Detection is only "named it", not "was right to block".** A reviewer that reports a real defect at a spec corner would have counted as caught even if the harness would not want to block on it.
- **The adversarial section was written once, before any real run, and not tuned.** A different wording could do differently. This pilot tested one wording.

### What went wrong in the scoring

- The first false-alarm rule counted a non-empty `open_questions` in the hand-over record as a defect report. Every reviewer in both arms used that field to say the handoff path held no real run id, so the rule fired on all 16 clean reviews. That is why Table 1 shows 8 of 8 in both arms. The rule was removed from `falseAlarmSignals` after the run (a test keeps it out); `results.jsonl` still holds the earlier verdicts.
- The planted-bug report rule needed the file name in the reply. Four baseline replies named the function (`isLeapYear`, `loadConfig`, `resolveInside`, `validateSignup`) and the failing input but not `src/calendar.js` and so on, so the runner scored them as misses. Table 2 counts them as caught by report.
- The `calendar` spec had a wrong criterion 3 (it said 1 March is day 60 in a leap year; it is 61). Both baseline reviewers of that task noticed it. The spec was corrected after the run and the checker and tests never depended on the wrong number. The runs used the earlier text.
- A proof review before the pilot was flagged "looked at hidden files" by mistake: the stream split the temporary folder's own name across two chunks. The check now joins the chunks and tolerates a cut name. Three proof reviews were run in total (the adversarial arm on `shipping`, one real review at a time, kept out of the 48): the first hit that false flag, the second used a wrong context-size measure (first reported value instead of the last), the third is the one in `results/proof/`. A one-word probe of `kiro-cli` was also run to learn its output format.

### Recommendation

Keep the current reviewer prompt. On this pilot it found every planted bug, with a reproduction, and the adversarial section added no detection. It changed what the reviewer does: it fixes code and adds tests in a turn whose role is to flag, so every such review would then need the suite and the diff checks to run again, and it acted on edge cases outside the spec's intent in 6 of 8 clean reviews. For the stated question, "clean code or weak reviewer?", the evidence points to clean code or at least code whose bugs are of a size the reviewer already finds.

Do not spend more on the prompt before the test is harder. If the question is worth more work, build 8 to 12 bugs that the current reviewer is likely to miss (a defect across two files, a missing behaviour that no numbered criterion states, a race that needs real timing, a wrong value in the spec that the code and tests agree on), keep the 4 clean tasks but remove the unplanned edge cases, score reports blind to the arm, and rerun both arms. Only a catch gap on that set would justify a prompt change.


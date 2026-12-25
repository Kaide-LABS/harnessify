# Writing limit: five fixes to the counter before phase 3

## Summary

All five weak spots of `hfy-limit measure` named for this job are fixed. Phase 3 was not started.

The two wrong sizes found before are gone. On the same 1,599 commits, all 7 false charges for packed data and all size counted for `go.mod` disappeared. Fewer commits get an alarm that would stop work: 52 instead of 62.

**The alarms are still hints, not verdicts.** Most "guard removed" alarms I read on new repositories were code rewritten in another form. And the speed test on Windows passes with little to spare.

## What changed

| # | Problem | Rule now |
|---|---|---|
| 1 | Pinned commit ids were charged as packed data | A run of exactly 40 or 64 hexadecimal digits is not packed data **when the line names it** and it is the only such run on the line. |
| 2 | `go.mod` and `.gitmodules` were code | `config`, together with `go.work`, `Pipfile` and `requirements*.in`. `go.work.sum` is `lock`, like `go.sum`. |
| 3 | Guard findings read comments | Whole comment lines are blanked before old and new are compared, so code turned into a comment counts as removed. The same for removed test cases and for `low-guard-density`. |
| 4 | "Unfinished work" matched ordinary words | `TODO FIXME XXX HACK` in capitals, **in comments**. In code: `raise NotImplementedError`, `throw new NotImplemented…`, `todo!(`, `unimplemented!`, `TODO(`, or a thrown "TODO" or "not implemented" message. |
| 5 | A zero byte made a source file count 0 | If the file is text with its zero bytes left out, it is counted that way (note `zero-bytes:`). If not, the new finding `unreadable-source` is given, which stops work. |

**Why the blob rule is this narrow.** "Names it" means that directly before the digits stands `@`, or one of `sha sha1 sha256 commit rev revision ref digest checksum hash`, with at most a quote, `:`, `=` or `=>` between. So `uses: a/b@…`, `rev: …`, `"sha256": "…"`, `sha256:…` and `GIT_COMMIT=…` pass. Still charged: any other length, two or more on one line, and a bare list of 40 or 64 digit pieces. A rule by length alone would have let any data through in pieces of 40.

**Why zero bytes: both count and report.** Counting alone would let a file with some junk added look binary and count 0. A finding alone would give no size for a file that is plainly code, such as one saved as UTF-16. "Text" means at most 1 in 20 characters is a control character or not UTF-8. A file above 5,000,000 bytes is still not read. Real binary files stay at 0. A new random 4.9 MB binary is rejected in about 1 ms, and a 4.9 MB source file with a zero byte is read in about 0.3 s.

## Differences from the spec

SPEC.md was not edited.

- `STUB` is narrower than 8.5 and depends on whether the text is a comment, code or a string.
- The class table of 5.2 has the new names above.
- R-C3 says a file with a zero byte has 0 units. For source files that is no longer so.
- `unreadable-source` is a new blocking finding; 8.2 does not list it.

## Tests

New tests are in `src/limit/fixes.test.ts`. Those for the five fixes failed before them, except one that guards behaviour to be kept (packed data is still charged). The full suite, 101 tests, and the type check pass.

Existing tests changed because they asserted the old behaviour:

- `counter.test.ts`, R-C3: the zero-byte example is now `a.dat`, not `a.ts`.
- `hostile.test.ts`: a UTF-16 source file is now counted; a change to `.gitmodules` now counts 0.
- `findings.test.ts`: `STUB` is no longer required to equal the recorded pattern (its recorded cases are still tested), and `unreadable-source` has a new pair.
- `time.test.ts`: three more kinds of slow line were added.

No test was removed or skipped, and no pass mark was changed.

## The same repositories again

flask, gin and express, the last 533 non-merge commits of each. The first run's script was not committed, so I rebuilt it: [raw/compare.mjs](raw/compare.mjs). The commit window is inferred; all 20 hand-check commits fall in it and the old counter gives their reported sizes.

| 1,599 commits | Before | After |
|---|---:|---:|
| Same size as the second calculation | 1,591 | 1,591 |
| Units counted, all commits | 104,232 | 90,652 |
| Charges for packed data | 7 commits, 8,534 units | 0 |
| `blob` findings | 98 | 0 |
| Commits with an alarm that stops work | 62 | 52 |
| `stubs` | 9 | 4 |
| `guards-removed`: errors, checks, security | 19, 17, 3 | 15, 16, 2 |
| `low-guard-density` | 22 | 16 |

- *Corrected after the independent review.* This report first said 1,590, and put all 9 differing commits down to the re-wrap rule. That was wrong for one of them. In express `3bb6d96b` a line holds a Chinese file name, and `compare.mjs` still used the old unit rule, which counts each Chinese character as one unit. With the present rule that commit agrees, and the result is 1,591, as BUILD_1_2.md said.
- The other 8 (seven in flask, one in gin) differ by exactly what the re-wrap rule leaves out. The review worked this out commit by commit.
- The second calculation takes each file's class from the counter it is compared with, so it does not check the classes.
- Every commit whose size changed (139) has a `go.mod` change (132) or had a blob charge (7).

**Hand check, the same 20 commits.**

| Commit | Before | After |
|---|---|---|
| gin 48667a2d | size wrong, 115 units | 0 units |
| flask 9822a035 | false "error handling removed" | gone |
| gin f05f966a | false "stub" | gone |
| flask d597db67 | false "checks removed" (`assert` became `raise AssertionError`) | **still there** |
| express 0b746953 | right "error handling removed"; false "short names" | unchanged |

The other 15 are unchanged. Of the alarms that stop work, 3 of 4 were false; now 1 of 2.

## Repositories not used before

The last 150 non-merge commits of requests (at `76dfda3d`), cobra (`7e34714`), ripgrep (`496a9db`) and vite (`532716776`): 600 commits. The rules were not changed after seeing these.

| 600 commits | Before | After |
|---|---:|---:|
| Commits with an alarm that stops work | 28 | 24 |
| Such alarms | 38 | 30 |
| `blob` findings | 48 | 10 |
| Charges for packed data | 0 | 0 |

The size was the same as the second calculation in 593 (worked out with the old unit rule; not repeated). No commit held a source file with a zero byte, so fix 5 was checked only by its tests.

What I found on reading the alarms that remain. I judged them from the flagged and changed lines, not from a full review of each commit.

- **`blob`, all 10 false.** Each is a long name, such as a Rust test function or a TypeScript helper. Not charged, because a commit never reached 1,000 characters.
- **Stubs, 8 commits, all right:** seven TODO or FIXME comments and one `throw new Error('Not implemented')`.
- **Tests removed (2 commits) and skipped (1):** the flagged lines were really removed or skipped.
- **Guards, 19 alarms.**
  - 2 false: the word "escape" in a CSS comment inside an HTML file, and "parameterized" in a lint message.
  - 5 where the protection is still there in another form (`try` became `?` or `getattr`, a check moved into a helper).
  - The other 12 are lines that really went, mostly with a reverted or removed feature. That is not the same as harm.

On flask, two of the four remaining stubs are `raise NotImplementedError` in base classes, which is how Python marks an abstract method. Arguably false.

## What was not done and what remains open

- **A check written another way is still reported as removed.** The findings count words.
- **Long names still look like packed data.** 1,000 characters of them would be charged.
- **The blob rule can be passed** by naming every piece, one to a line (`rev: …`). Cutting data into pieces of 39 characters already passed before, as the spec accepts. An honest bare list of digests is charged once it is long.
- **Comments are not always found:** in files of unknown kind (`.flake8` gave one false alarm), CSS or script comments inside HTML, `{/* … */}` in JSX, and `/*` opened after code on a line.
- **A trailing TODO can be missed** after a quote inside a pattern such as `/["']/`.
- **Zero bytes:** a source file above 5,000,000 bytes still counts 0 (noted). A file of a kind not known here (for example `.clj`) with a zero byte counts 0 with no note. A real `.ts` video file would raise `unreadable-source`.
- **Not treated as dependency lists:** `requirements.txt` stays `docs` because the spec classes `.txt` so. `setup.py`, `Gemfile` and `build.gradle` are programs and stay code.
- **Windows speed has little margin.** See below.
- The other open points are in BUILD_1_2.md, "What is open".

## Online tests

All three jobs passed on the last code commit, `34374e3`.

They did not pass at first. After a commit that changed only documents, the Windows speed test (20 commits in under 10 s) took 11.0 s; the same code had just passed at 9.8 s.

- My first explanation, that other tests were loading the machine, was wrong: running the files one at a time gave 11.1 s.
- A temporary step then timed the old and new command on the same Windows runner: 8.3 to 9.5 s before the fixes, 8.2 to 8.9 s after. The fixes did not slow it. Starting git takes about 38 ms there, and each measurement starts it several times.
- The speed test now runs in its own step, first, on a fresh runner. It is the same test with the same mark. The temporary step is removed; its commits are still in the history.

It passed with about half a second to spare, so it can fail again on a slow runner. Starting git fewer times per measurement would give a real margin; I did not change that here.

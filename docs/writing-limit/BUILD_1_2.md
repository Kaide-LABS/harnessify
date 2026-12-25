# Writing limit: phases 1 and 2, what was built and how it was checked

## Summary for the owner

There is now a command, `hfy-limit measure`, that says how much code a change adds. It gives the same number on every machine, and joining lines, using short names or moving code between files does not lower it (only names longer than 16 characters cost a little more). It counts tests apart from other code. It also points out things a reader should look at: unfinished work marked TODO, deleted tests, removed error handling, code hidden in data files, new packages.

It only measures. It does not limit anything yet; that starts in phase 4. It uses no AI, no network and no paid service.

**A real example.** A commit in the public web framework gin (`dbd8a251`) added one small function with a three-line explanation above it, and a test:

| | Units |
|---|---:|
| Code | 30 |
| The explanation (comments) | 53 |
| Test code, shown apart, never limited | 238 |
| **Counted** | **78** |

A unit is about one word, number or symbol. A few comments are free (up to 15 percent of the code, here 5 units); the other 48 are counted, so 30 + 48 = 78.

**How good is it?** Every requirement of the two phases is met, on Linux and Windows. Three requirements were worded more strongly than can be true and are tested in a corrected form (below). On 1,599 real commits of three public projects the size was the same as from a second, separate calculation in 1,591; the other 8 are changes that partly only re-wrap lines, which the rule is meant to leave out.

**What to know before using it as a limit.** The check found two cases where the size is wrong, both easy to fix: updating Go packages counts as code, and updating pinned GitHub Actions can add a false charge of about 1,000 units. The *findings* are hints, not verdicts: of the four alarms in the hand check that would stop work, three were false. I recommend settling the first five points under "What is open" before phase 4. **Since then:** those five are fixed; see [COUNTER_FIXES.md](COUNTER_FIXES.md). The tables below describe the counter as it was first built.

## Requirements

All pass marks are the spec's own, fixed before the first run. None was lowered. "Corrected" is explained in the next section.

| Id | Test (in `src/limit/`) | Pass mark | Result |
|---|---|---|---|
| R-U1 | `counter.test.ts`, table | 22 of 22 | 22 of 22 |
| R-U2 | same, 20,000 random strings and the ASCII files of `src/` | 0 differences | 0 |
| R-U3 | same, 2,000 random edits | 0 changes | 0 |
| R-U4 | same, names replaced in all files of `src/` | 0 changes | 0, corrected |
| R-U5 | same, six scripts | 6 to 10 units each | 6 to 10 |
| R-C1 | same, table | 30 of 30 | 30 of 30 |
| R-C2 | same, repository and table | 5 of 5 | 5 of 5 |
| R-C3 | same | both 0 units | both 0 |
| R-C4 | same, two samples and one file per family | 100 percent of lines | 100 percent |
| R-M1 | `measure.test.ts` | 3 of 3 give 0 | 3 of 3 |
| R-M2 | same | 0 units | 0 |
| R-M3 | same | 0, 7, 22 | 0, 7, 22 |
| R-M4 | same | exact | exact |
| R-M5 | same, 200 random deletions | 0 lower | 0, corrected |
| R-M6 | same, 4 diff settings, committed or not | 8 of 8 equal | 8 of 8 |
| R-M7 | same, two runs and two clones | 0 differing bytes | 0 |
| R-M8 | same | 8 of 8 | 8 of 8 |
| R-M9 | same | 1,000, 1,000, 1,250 | the same |
| R-M10 | same | 12 of 12 | 12 of 12; two charges with numbers given by hand, see below |
| R-M13 | same, last 20 non-merge commits of `main` | 0 differences on comparable commits | 0 on all 20 |
| Phase 1 speed | same, those commits through the command | under 10 s | 2.7 s here; passes in CI |
| R-F1 | `findings.test.ts` | 100 percent | 100 percent |
| R-F2 | same, 25 findings, each with a near miss | 100 percent of pairs | 25 of 25 |
| R-F3 | same | 0 findings | 0 |
| R-F4 | same | 5 of 5 types | 5 of 5, corrected |
| R-X1 to R-X3 | `measure.test.ts` | 0, 0, 0 | 0, 0, 0 |

**Safety and time** (`hostile.test.ts`, `time.test.ts`):

- **Runs nothing.** Filters, monitors, hooks, diff programs and aliases set in the repository, also inside a submodule, are not run. The same trap does go off under plain `git status`.
- **Stays inside.** Links that lead out, a work tree set elsewhere and named pipes are not read. Nothing is written. A partial clone does not connect to anything; it gives an error.
- **Does not hang.** Input 8 times larger took about 8 times longer for 25 kinds of line made to be slow. This guards against squared growth; the test allows a factor of 24 plus one second. 48 MB of new code took 21 s.
- **A trap that worked, and is fixed.** A tiny commit that unfolds into ten billion files made git use up all memory. It is now refused in under a second. A change of more than about 110 MB of ordinary code is refused with exit code 2.
- **Also tried:** rename, move, delete, a file that becomes a folder, generated and binary files, odd encodings and file names, merge commits, submodules, nested and empty repositories, bare repositories, files git was told not to look at, and code on one line.

**Tests apart from other code.** `size.test.added` and `size.code.added` are separate in every result, which is what the comparison with arXiv 2612.04613 and 2611.34875 needs. Nothing else was built for those papers.

## Hand check

Three public repositories: flask (Python, BSD-3-Clause), gin (Go, MIT) and express (JavaScript, MIT). `measure` ran on 1,599 commits without an error; the slowest took 0.12 s. Twenty commits were drawn at random (fixed seed) among those that add 20 to 1,500 units of code, and read. For five of them (db461112, dbd8a251, e3118cc3, c70197ad, 3dc96995) the units of code were also added up by hand; all five agreed.

| Commit | Counted | Reading |
|---|---:|---|
| flask 83d777be | 22 | Right. |
| flask db461112 | 74 | Right: 30 code, the rest a docstring. |
| flask 91044c4d | 204 | Right by the rule. One name changed in many lines; each edited line counts in full. |
| flask 714ccefe | 1,015 | Right. |
| flask 9822a035 | 282 | Size right. **Finding wrong:** "error handling removed" was the word "try/finally" in a deleted comment. |
| flask e13373f8 | 73 | Right. Moved test files add 0. |
| flask d597db67 | 903 | Size right. **Finding wrong:** "checks removed", but `assert` became `raise AssertionError`. |
| gin dbd8a251 | 78 | Right. |
| gin 440eb14a | 470 | Right. |
| gin 3f5b0afa | 67 | Right. |
| gin f05f966a | 188 | Size right. **Finding wrong:** "stub" was the test value `"xxx"`. |
| gin 48667a2d | 115 | **Size wrong:** only version numbers in `go.mod` changed. That is configuration, not code. |
| gin e3118cc3 | 38 | Right. |
| gin 8791c969 | 217 | Right. |
| express 0b746953 | 125 | Size right. "Error handling removed" is right. **Finding wrong:** "short names" were letters inside a search pattern (does not stop work). |
| express c70197ad | 26 | Right. |
| express 9482b82d | 46 | Right. |
| express 980d881e | 84 | Right by the rule: four edited lines, each counted in full. |
| express 9a3f7ff4 | 68 | Right. |
| express 3dc96995 | 26 | Right. |

**Seen in the other commits.** All 7 charges for packed data ("blobs") were false: each was a list of GitHub Actions pinned by a 40-character commit id, and the rule starts at 40 characters. The file name `todo.txt` was reported as unfinished work in 3 express commits. `comment-heavy` appeared on 166 of 1,599 commits, too often to say much.

## Changes against the spec

**Requirements that cannot hold as worded**

| Id | Why | What is tested instead |
|---|---|---|
| R-U4 | A name of 17 characters or more costs 2 units, so shortening it does change the count. The spec says so itself in 5.1. | Names of up to 16 characters; longer ones stay as they are. |
| R-M5 | Deleting an old line that was also newly added elsewhere is a move, and R-M1 says a move adds nothing. So the count does fall. | Deletions of lines whose text was not also added. |
| R-F4 | Go has no dev dependencies; the table the spec keeps says "none". | For Go, an indirect dependency is left out. |

**Parts that need a later phase.** `outside_writes`, `inline_scripts` and "the agent wrote this file itself" come from a session's write log, which phase 5 builds. The rules are in place and tested with numbers given by hand. `hfy-limit measure` always reports 0 for the two charges. `over-line` is given when `--max-units` is passed; `settings-changed` when `.hfy-limit.json` in the root changed.

**Small corrections where the written rule failed**

- *Comments.* The end of a long Python string was taken for the start of a comment, so the code after it was called comment (36 lines in two of flask's 83 files). Code after `/* … */` on one line was also called comment, though the spec defines a comment line as wholly comment. Both fixed.
- *Two search patterns* (`IMPORT_TEST`, `NESTED`) could be made to run almost for ever. They are rewritten to give the same answers in steady time, compared with the originals on 40,000 random lines.
- *Blobs.* Chinese, Japanese, Korean, Thai and similar text has no spaces and would have been charged as packed data. It is left out.
- *`code_in_tests`.* The test file's name must appear as a whole name, not as any part of a line.
- *Golf.* Words such as `if` and `in` are not short names. A database's `exec` method is not `exec`.
- *Dependencies.* `uvicorn[standard]` ended a Python list too early. Manifests in vendored folders are not read, and those in test folders are never charged.

**Choices the spec left open**

- The output has two more keys: `new_dependencies`, and `notes` (`submodule:`, `nested-repository:`, `unreadable:`, `manifest-unreadable:`, `source-not-counted:`).
- Symbolic links count 0. Files marked "assume unchanged" or "skip worktree" are still counted.
- Changed files are found with lower-level git commands than `git status`, because `git status` can run programs.
- The tests, not the product, import two reference files copied from the plan branch. SPEC.md also names files that stayed on that branch, among them EARLIER_SPEC.md.

## What is open

In order of weight. The first five points of the earlier list (the blob charge for pinned commit ids, `go.mod` as code, guards reading comments, the wide `STUB` pattern, zero bytes) are closed; [COUNTER_FIXES.md](COUNTER_FIXES.md) has the evidence and what each fix still misses.

1. **`NESTED` misses and over-reports.** It misses `a ? (b ? 1 : 2) : 3`, and takes two optional TypeScript parameters on one line (`a?: string, b?: string`) for nested conditions.
2. **Long names look like packed data.** A line that is mostly one name of 40 characters or more (long test names) is called a blob. It does not stop work, but 1,000 such characters would be charged.
3. **Guard findings count words.** A check written in another form (`try` turned into `?`) is reported as removed.
4. **Hiding places left:** a source file above 5,000,000 bytes counts 0 (a note says so); a file of a kind not known here with a zero byte counts 0 without a note.
5. **An edited line counts in full,** as designed. A rename across many lines therefore looks like new code (flask 91044c4d).
6. **Merge commits** are measured against the revision you name. Against the first parent, everything merged counts.
7. **Unseen, as the spec accepts:** ignored files, the inside of submodules and nested repositories (both are named in `notes`), and dependencies under `[target.….dependencies]` in Cargo.

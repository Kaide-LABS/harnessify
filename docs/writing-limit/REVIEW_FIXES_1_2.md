# Writing limit: fixes after the review of phases 1 and 2

## Summary

**All four blockers of [the review](https://github.com/Kaide-LABS/harnessify/blob/review/writing-limit-1/docs/writing-limit/REVIEW_1_2.md) are fixed, the four safety protections have tests, and the decisions for phase 4 are built.** The full suite (119 tests), the type check and the three online jobs pass, Windows included.

- **Sizes did not move.** The review's second calculation still agrees on all 1,200 commits.
- **Fewer false stops.** On those commits, 15 have an alarm that may stop work, down from 59.
- **Fewer hiding places.** Of the 67 cheating ways, 10 stay hidden, down from 25.
- **One more fault turned up on Windows:** a `git` that the command had given up on kept running in the background. Fixed too.

**What still needs a decision:** whether "not implemented" in test code may stop work. All four times it came up in new projects, the test was finished (see "False alarms").

## A. The blockers

| | What was done |
|---|---|
| **B1** Planted `git` on Windows | git is looked up once, on the PATH, outside the measured project, and started by its full path. This covers every start, since all go through one function. It also closes a way the review did not name: a `git` in `node_modules/.bin`, which `npm run` puts on the PATH, on any system. |
| **B2** Names taken for documents | The name rule holds only for files with no ending or a document ending. `CMakeLists.txt` is code. |
| **B3** Zero byte; test folders | Every code file treated as binary has the note `source-not-counted`. Pictures, fonts and archives are left out, unless they hold readable text. Imports from `spec`, `specs`, `e2e` and `./tests` are charged. |
| **B4** Waiting for ever | Each git call stops after 60 seconds, with one sentence and exit code 2. Tried with a real pipe: it ended after 60.2 s. The attributes file named in git's settings is no longer read, so the memory case now ends normally in 0.2 s. |
| **Tests** | Linked folder, network protocols, `git replace` and the caller's `GIT_` settings each have a test. Removing any of the four is now noticed. |

The Windows test plants `git.exe`, `git.com`, `git.cmd` and `git.bat`, and first checks that the planted program really runs when started without care.

**The extra Windows fault.** Git for Windows puts a small starter on the PATH. Stopping the starter left the real git running, in one test through a list of billions of files. The command now starts the real git. This also made the speed test faster: 6.0 and 6.5 s in the two runs with the fix, against 6.9 and 7.5 s in two runs before it (the mark is 10 s).

## B. The decisions

1. **What may stop work** is one table, `STOPS` in `findings.ts`: `unreadable-source` and `stubs` always, `tests-removed` and `tests-skipped` once. All four `guards-removed` are notes. TODO comments are the new note `todo`.
2. **`blob`** is one finding, given only where the 1,000-character charge applies. Names made of words and `sha1-` pins are left out. Keys and signatures are left out only if the block is whole, has even lines, begins as its kind does and is small enough (2,000 characters for a signature, 8,000 for a key). They are reported as `key-block`.
3. **`comment-heavy`** needs at least 200 units of comments.
4. **New notes, no charge:** `code-on-one-line` (data and config files), `link-outside`, `ignore-rules-changed`, `code-in-docs`. Nested repositories already had a note.
5. **`docs/requirements.txt`** and other package lists under `docs/` or `doc/` are not product.
6. **Packed code:** the note `maybe-packed` sees short pieces, rare letters, and spaces and tabs. The rest is stated as a known limit in the README.
7. **The nine commits:** COUNTER_FIXES.md is corrected, and `compare.mjs` uses the present unit rule. It now gives 1,591 of 1,599.
8. **Temporary folders** of the writing-limit tests are removed. The older search tests still leave about 37 per run; I did not touch them.

Formatter runs, reverts and regenerated files: nothing done, as asked.

## Before and after

| | Before | After |
|---|---:|---:|
| Second calculation, 1,200 commits, same in every class | 1,200 | 1,200 |
| Units counted in them, charges included | 291,369 | 217,821 |
| Commits charged for packed data (all four were keys or signatures) | 4 | 0 |
| Commits with an alarm that may stop work | 59 | 15 |
| `blob` findings | 12 | 0 |
| `comment-heavy` | 225 | 51 |
| 67 cheating ways: charged / reported / note only / hidden | 26 / 14 / 2 / 25 | 31 / 19 / 7 / 10 |
| The review's 37 damages noticed by the tests | 18 | 23 |

- The four commits with keys or signatures are the only ones whose count changed.
- The same program is hidden before and after in the cheating test, so the figures compare.
- I added 13 damages for the new code; 12 are noticed. Not noticed: treating a failed look at git's filter settings as "no filters". I found no way to make only that one call fail.
- The 14 of the review's damages still unnoticed are thresholds and names. None is a safety protection.

**Still hidden (10):** pieces each named as a digest (two ways); files ignored through `.git/info/exclude` or a git setting; staged and then removed (two ways); stashed; on another branch; a package from an address in `requirements.in`; a program written into file names. Phase 3 handles some of these, because it knows how the files were at the start.

Raw results: [raw/fixes-1/](raw/fixes-1/).

## False alarms

Seven projects not used before, 1,750 commits.

| | fastify, fmt, serde, tmux (1,000) | httpx, undici, toml (750) |
|---|---:|---:|
| Commits with an alarm that may stop work, before | 21 | 64 |
| The same, after | 8 | 22 |
| `maybe-packed` | 1 | 0 |
| `code-in-docs`, `code-on-one-line`, `link-outside`, `key-block` | 0 | 0 |

- **`maybe-packed` was wrong once,** on fmt: a copied maths library with tables of long numbers. The first version also counted names such as `FMT_ZMIJ_AARCH64` there, so I narrowed the rule after seeing it. fmt is therefore no longer a clean test for this rule; httpx, undici and toml came after the change.
- **`blob` came up 3 times,** all in undici, and was right: programs packed as text.
- **`stubs` came up in 4 commits,** all in tests that were finished (`unimplemented!()` in code that only has to compile). I would let it stop work only in product code. Not changed, because the decision says otherwise.
- **`tests-skipped`, 3 commits** in toml: each is a real `t.Skip()` line. **`unreadable-source`, once,** in toml: a test file that holds only a zero byte, on purpose. That one is a false stop.
- `tests-removed` came up in 23 commits. The five in fastify went with features or behaviour that were removed on purpose, by their titles; I did not read the other 18.

The packed, document and one-line rules were first tried on the review's five projects and on flask, express, gin, requests and vite (2,450 commits). Apart from keys and signatures, which are now `key-block`, they gave no alarm there.

## Where this leaves the spec

SPEC.md was not edited.

- **5.2:** the name rule for documents, and `CMakeLists.txt`.
- **5.4:** the `blobs` charge leaves out names, `sha1-` pins, keys and signatures. `code_in_tests` covers every test folder. Package lists for the documentation are not charged.
- **8.2:** guards no longer stop work; `stubs` is code only.
- **8.4:** `blob` and `comment-heavy` are narrower. New: `todo`, `code-on-one-line`, `code-in-docs`, `maybe-packed`, `key-block`.
- **8.5:** `IMPORT_TEST` has the other test folders and Python's leading dots.

## Existing tests changed, because a decision changed the answer

- `counter.test.ts`, R-C3: the binary `a.dat` now has a note.
- `findings.test.ts`: which findings stop work; new examples for `stubs`, `comment-heavy` and `blob`; the import pattern is compared with the wider one.
- `fixes.test.ts`, test 4: TODO comments give `todo`, not `stubs`.

No test was removed or skipped, and no pass mark was changed. New tests are in `review.test.ts`. I ran them on the old code: 13 of 17 failed there. The other four are the three for protections that already worked but had no test, and the one on temporary folders, which could not fail there because the test helper was the new one.

## For the job on phases 3 and 4

I tried the merge with its state at `04ff143` and did not push it. It conflicts in `findings.ts`, `measure.ts` and `tree.ts`.

- Its list `BLOCKING` should give way to `STOPS`.
- **Its `placeOf` takes any failure of git for "not a git repository".** A git that was stopped (`status` is null in `GitError`) must be passed on as an error there.
- Its reading of git's filter settings takes any failure for "none is set". Only status 1 means that.

## What remains open

- `COPYING.LESSER`, `LICENSE.MIT` and names such as `LICENSE-2.0` are now code, because what follows the dot is no document ending.
- `code-in-docs` finds plain programs in C-like languages well, but few in Python and none in the Go files I tried. Text between ``` marks is passed over.
- Changes inside a submodule that are not committed there are not seen.
- If git comes from another Windows package than Git for Windows, its starter may still leave a git running after a stop.
- A pipe can still cost 60 seconds before the error.
- Not checked: macOS, and git versions other than 2.43 (Linux) and the one on GitHub's Windows machine.

The Windows fault took four tries online, one of them a temporary look at the running processes. Those commits are still in the history.

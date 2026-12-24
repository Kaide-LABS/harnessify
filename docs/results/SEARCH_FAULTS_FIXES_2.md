# Search faults, second round of fixes

Branch `fix/search-faults`, from `c04d6dd` to `9552bb1` (last code commit). Answers `docs/results/SEARCH_FAULTS_REVIEW.md` on branch `review/search-faults`. "Before" is `c04d6dd`. Raw results: `docs/results/search-faults-2-raw/`.

## Summary

- **Both blockers are fixed.** No file I tried can make the tool hang any more, and it no longer says "none found" when a file still holds a possible call.
- **One check is missing: the practice score.** Its questions exist only on the branch `labels/v1`, which I was told not to open. Instead I asked 833 other questions on the same four projects. Every one got the same evidence before and after.
- **PHP is now read correctly.** The review counted 7,719 hidden names in WordPress and Laravel. Now there are none.
- **When the tool is unsure, it says so.** It lists places that look like a call but were not counted, and says what each one is, for example "in a comment".
- **Speed is the same as before**, apart from normal variation.
- **It is still a scanner, not a full reader of each language.** It can still misread rare cases, but then it lists the place.
- **Ready for a new review.** All tests pass here and on GitHub.

## Findings

Tests are in `src/faults2.test.ts`. On the old code 46 of its 47 tests fail; the other is a guard and is named so.

| finding | what changed | test | before | after | what is left |
|---|---|---|---|---|---|
| **1. Blocker: a tiny file hangs the tool** | Openings without an end are remembered. Work for each file is limited. Beyond the limit the file is plain text, and the answer names it. | "blocker 1", 4 tests with 35 hostile files | 121 bytes: no end | the review's 20 samples at 390 KB: at most 0.47 s | none of 26,184 real files reaches the limit |
| **2. Blocker: false "none found"** | `?>` in PHP strings, block comments and here-documents is text. In every language, each `name(` that is not counted is listed with what it was taken for. | "blocker 2", 18 tests, one over 12 languages | 67 false "none found" in 6,900 names on 5 repositories | 0 | see "Not fixed" |
| **3. Calls taken for declarations** | The words before the name must be types and must begin a statement. What still looks like a declaration is listed. | "finding 3", 9 tests | C# 99.78%, C 99.78% of calls | C# 99.92%, C 100% | the 4 C# calls left are listed |
| **4. Definitions cut short** | Ruby `rescue`, `ensure` and closing `}`; type parameters over several lines; C# `#pragma`. An end that is a guess is marked END UNCERTAIN. | "finding 4", 9 tests | Ruby 2,848 too short, PHP 21, JS/TS 20, C# 3 | Ruby 97, PHP 0, JS/TS 4, C# 0 | see "Definitions" |
| **5. Git gives no answer** | Files that look like secrets are refused, and every answer warns. | "finding 5" | `.env` was printed | refused, with a warning | an ignored file with an ordinary name can still be shown |
| **6. One very long line** | Only 300 characters before a name and 600 after it are read. | "finding 6", 2 tests | over 10 s at 380 KB (review: 24 s) | 0.14 s | nothing |
| **7. Links on macOS** | Links outside the repository are followed. Links inside it, and an index file that is itself a link, are refused. | "finding 7" | 5 tests fail with a linked temporary folder | all pass | simulated on Linux, not tried on a Mac |
| **9. "calls the view"** | A plain word after "the", "a" or "our" is a thing, not a name. | "finding 9" | 1 of 20 plain questions taken over | 0 of 20 | caller questions recognised: 22 of 28, as before |
| **Odd quotes in Ruby and Rust** | `?'`, `%w[...]`, `$'`, regular expressions with code, here-documents, `b'"'` | in "blocker 2" | rails: 1,252 names hidden; the one Rust file: 348 | rails 50, Rust 0 | the rails files I opened were `%i(` lists, not calls |
| **Suspected: `.GIT/config` on a Mac** | The git folder is refused in any spelling. | "the git folder is off limits" | read | refused | not tried on a Mac |

**Why finding 5 refuses only some files:** refusing everything would make the tool useless in containers, where this happens often. Going round git's own refusal would switch off a safety check. So the tool refuses what looks like a secret (`.env`, keys, `secret.yaml`) and warns about the rest.

## Measurements

### Call sites found or counted, by language

Same 4,563 names asked of both versions, 16 repositories, checked against a separate parser.

| language | call sites | before | after | the rest |
|---|---:|---:|---:|---|
| **PHP** | 3,709 | **98.73%** | **100%** | |
| Ruby | 1,082 | 98.80% | 99.63% | 3 listed, 1 is the keyword `else` |
| C# | 4,954 | 99.78% | 99.92% | 4 listed |
| C/C++ | 927 | 99.78% | 100% | |
| Java | 2,119 | 99.39% | 99.39% | 13 listed (`String.format`) |
| Kotlin | 4,653 | 99.85% | 99.85% | 7 listed (`String.format`) |
| JavaScript/TypeScript | 4,598 | 98.98% | 98.98% | 47 listed (`JSON.stringify` and the like) |
| Rust | 5,211 | 98.50% | 98.50% | 78 calls of `with`, see below |
| Go, Python, Swift | 6,408 | 100% | 100% | |
| **all** | 33,661 | **99.35%** | **99.55%** | 74 listed, 79 said to be not known |

- **The review's own script** gives 99.20 percent before, exactly its figure (35,467 sites), and 99.54 after (33,244 sites). It draws names from the tool's own table, which changed, so the table above is the fairer comparison.
- **On up to 1,500 names each** for five repositories, call sites found went from 97.87 to 99.79 percent on WordPress and from 98.67 to 99.95 on Laravel.
- **The answers stay short:** the line about callers grew from 140 to 158 characters on average.

### Names the scanner hides, PHP

| | names with a bracket | hidden before | hidden after |
|---|---:|---:|---:|
| WordPress | 176,408 | 5,292 | 0 |
| Laravel | 223,613 | 2,427 | 0 |

Of the review's 116 hard samples, 9 are now wrong (before: 33). Seven are JavaScript, mostly odd characters in the text of a page element; one Rust and one Ruby sample are not valid code.

### Definitions, 17 repositories

- **PHP** definitions that end too early: 21 before, 0 now. That run into the next one: 42 before, 0 now.
- **Ruby:** 2,848 of 46,250 ended too early, now 97 of 46,501. In those I opened, the checking script had paired two definitions of the same name.
- **Rust** did not change (117). The ones I looked at have the same cause: a type and its `impl` share a name.
- **END UNCERTAIN is rare:** none in Python, Go or PHP on Laravel, under 1 percent on rails, 3 percent on excalidraw, and 9 percent in Scala, where I chose caution.

### Scores

| | before | after |
|---|---:|---:|
| dev: recall / precision / file recall@10 | 52.6 / 25.7 / 87.0 | identical, for every question |
| practice: recall / precision | 58.7 / 22.0 (first report) | **not measured** |
| 833 other questions on the four practice repositories | | 0 with other evidence |

The table of code pieces and definitions is also identical on those four repositories, so I expect the practice score to be unchanged. That is an inference, not a measurement.

### Speed

Same machine, one after the other, final code. Build: five runs each, three for vscode.

| | express | mizan | caddy | django | vscode |
|---|---:|---:|---:|---:|---:|
| build before / after, s | 0.21 / 0.19 | 0.95 / 0.81 | 1.26 / 1.03 | 5.42 / 4.39 | 13.6 / 12.7 |
| peak memory before / after, MB | 92 / 92 | 131 / 132 | 131 / 131 | 181 / 181 | 268 / 270 |
| pack p50 before / after, ms | 10.3 / 9.8 | 30.2 / 32.3 | 24.0 / 23.3 | 25.2 / 27.1 | 39.9 / 45.5 |
| pack p95 before / after, ms | 20 / 20 | 56 / 54 | 94 / 79 | 60 / 56 | 90 / 95 |
| slowest pack before / after, ms | 36 / 32 | 80 / 85 | 141 / 136 | 614 / 585 | 2,017 / 1,743 |

- **All marks pass:** build slope 0.90 (before 0.94), latency slope 0.24 (0.21), one changed file on django 85 ms (85), 105 of 105 changed pointers flagged, 3 of 581 unchanged ones wrongly stale (the same 3 as before).
- **Pack p50 is slower on three repositories here.** An earlier run the same evening had vscode at 45.7 before and 39.5 after, so I read this as variation. Update, stale and one-file figures come from that earlier run, just before a small last change to the chunker.

### Other checks

- Random edits: 36 rounds, no difference from a clean rebuild, no wrong text served.
- Four packs at once, five builds stopped with `kill -9`, and the move from the old index: all sound.
- The older `probes.mjs` still prints its one BUG line, explained in the first report.
- Type check: clean. It found one unused variable before.

## Tests I changed

- **"When not everything was searched"** expected "none found" although every file held the name in a comment. That is what blocker 2 forbids. It now expects the places to be listed.
- **"An index path that is a symlink"** expected a link outside the repository to be refused, which is finding 7. It now checks that such a link can not lead past a link inside the repository.

## Not fixed

- **8.** "Found" still includes some declarations, such as methods in Go and TypeScript interfaces.
- **10.** `pack --no-update` can show a file that git began to ignore later. A file excluded only by a nested repository's own list is still served.
- **11.** Evidence ids from before the move to the new index are lost. The index format changed again (version 9), so every index is rebuilt once and older ids are lost again.
- **12.** Calls of names that are also keywords, such as `with`, are still not found. The answer now says "not known" instead of "none found".
- **Page text in JavaScript** with a single back quote or `/*` is still misread; the place is listed.
- **Existing limits stay:** callers are matched by name, not by type, and at most 3,000 files are read for one name.

## GitHub Actions

`9552bb1` was pushed together with later commits, so it has no run of its own. The run for `5e5ba30`, with the same code, **succeeded**: 160 tests, 159 passed, none failed, 1 skipped. The skipped one ("an unreadable file is skipped") needs root, was skipped there before too, and passes here.

The claims the review calls too strong are corrected in `SEARCH_FAULTS_REPORT.md`.

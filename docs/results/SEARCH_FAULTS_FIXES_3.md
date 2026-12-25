# Search faults, third round of fixes

**Corrected after the third review:** the claims below that "none found" is no longer said about names that are called did not hold for Scala (36 names in three projects). See `SEARCH_FAULTS_FIXES_4.md`.

Branch `fix/search-faults`, from `a3510d6` ("before") to `02f556c` (last code commit). Answers `docs/results/SEARCH_FAULTS_REVIEW_2.md` on branch `review/search-faults-2`. Raw results: `docs/results/search-faults-3-raw/`.

## Summary

- **All three blockers are fixed**, and so are findings 4 to 7.
- **Long runs of one character no longer block the tool.** 390 KB of `$` or `#` took about 6 minutes and now takes 0.25 seconds. I tried every run of one and of two characters in every language at 400 KB.
- **"None found" is no longer said about a name that is called without brackets.** On ten projects it was said for 492 of 731 such names, now for none.
- **The price:** "none found" is also said less often where it was true. If a function is only handed over, as in `map(audit)`, the answer is now "no certain call", and it lists the place. That is the rule you set. See "Your choice" below.
- **If git's list fails or can not be right, secrets are refused and every pack warns.**
- **The dev score is identical**, question by question. Speed and memory are unchanged, and `fetch` is faster.
- **Ready for a last review.** All 222 tests pass, and GitHub Actions succeeded.

## Findings

Tests are in `src/faults3.test.ts` and `src/runs.test.ts`. Of the 57 new tests, 51 fail on `a3510d6`. The other 6 are guards and are named so.

| finding | what changed | test | before | after | what is left |
|---|---|---|---|---|---|
| **1. Blocker: runs of one character** | I read every pattern of the scanner. Those for `#`, `$`, `@` and quotes now begin only where a run begins, or take at most 64 marks. | "blocker 1": a sweep in 11 languages, and 6 mixed samples | C# `$`, 100 KB: 38 s | 390 KB: 0.22 s | a raw string that opens with more than 64 marks is not read as one |
| **The same fault, not in the review** | Lines that almost end a Ruby here-document were read again and again, and the limit on work did not count it. | in "blocker 1" | 1.0 s at 400 KB | 6 ms | |
| **2. Blocker: false "none found"** | It is said only if the name stands in code nowhere but in definitions and imports. Otherwise: "no certain call", with the places. | "blocker 2", 22 tests of places that can be calls | 492 of 731 names | 0 | a function named only in a string, such as a PHP callback, still gets "none found" |
| `*` in type arguments, Kotlin `by`, `type` before code in a string | These are now counted as calls. Kotlin's `by` line no longer defines the function it calls. | "blocker 2: this is a call", 14 tests and 3 guards | not counted | counted | |
| Ruby `empty?(x)` | Counted as a call. It was listed as a use without a call. | in the same group | not counted | counted | |
| **3. Blocker: git answers only half** | One call, `git ls-files`, now decides what is ignored. An error, a list that is cut off or belongs to another folder, or a warning about the ignore rules counts as no answer. | "blocker 3", 3 tests with 11 kinds of damage, and a guard | `.env` printed | refused, with a warning | if `.gitignore` itself is gone, git ignores nothing, and neither does the tool |
| **4. Secret files not recognised** | The files the review names, and others like them. Unknown files that start with a dot are refused, apart from a short list. | "finding 4", and a guard | 40 of 83 names printed | 4 of 83 | `secrets.py`, `secrets.ts`, `credentials.go` (modules) and `server.crt` (public) |
| **5. END UNCERTAIN in C** | The cause was not `#if`: a parameter such as `struct item *x,` on its own line was taken for a definition without an end. It is no longer marked. | "finding 5" | 1,160 right ends marked on curl | 10 | such a parameter still counts as a definition; wrong ends are marked as before |
| **6. Guard only saw `name(`** | In misread page text it now also sees `<Name`, `name (`, `name?.(` and `name<T>(`. | "finding 6" | missed | listed | in comments only `name(` counts, because prose has "name (see above)" |
| **7. Types that end in `>`** | The last line belongs to the type. | "finding 7" | 68 cut short in preact, 19 in vite | 9 and 6 | |

## Your choice: how strict "none found" is

Names that are defined but never called, by the parsers' count, on 16 projects:

| | "none found" before | "none found" now |
|---|---:|---:|
| JavaScript, Python, Go, C, Java, Rust | 3,625 | 1,072 |
| Kotlin, Scala, Swift | 4,378 | 2,756 |
| Ruby | 3,371 | 147 |

- **In Ruby the old figure was wrong for 1,988 names:** they are now found as called, because they are written like `empty?(x)`. The parsers' list leaves out names with a question mark.
- **For the rest, the answer is now "no certain call".** The name stands somewhere: handed over, assigned, or as a type. I read about 130 such places, and one was an import (`export import X = ...` in TypeScript). A function in Python or Go can not be called there without brackets, so "none found" was strictly true.
- **I kept to your rule**, because it is simple and never wrong. In these languages the answer still says "uses without a call", so nothing is lost.
- **To soften it later:** apply the rule only to Ruby, Kotlin, Scala and Swift. That would bring back most of the 2,553 answers in the first row. It would also bring back "none found" for `new X;` and for properties that run code.

## Measurements

### False "none found"

| | before | after |
|---|---:|---:|
| the review's seven projects, names only called without brackets (519) | 348 | 0 |
| three others: sinatra, Alamofire, ktor (212) | 144 | 0 |
| a real call is shown, of all 731 | 556 | 579 |
| every called name of 16 projects, about 32,600 | 2,279 | 15 |

- The 15 are mistakes of the parser: it takes `private fun X() {` in nowinandroid for a call.
- My count for the seven projects is 348, the review's was 356, because the projects have moved on since.
- **Length:** the sentence about callers has 90 to 268 characters at the median, depending on the project (before: 90 to 208). The longest has 1,957 characters, because of long paths (before: 1,537).
- 68 new small samples, made to break the fix: all as they should be. On `a3510d6`, 48 were not.

### Time grows with size

- **Every run of one and two characters at 400 KB:** 20,160 samples in 12 kinds of file, the slowest 0.25 s.
- **6,823 random hostile files of 200 KB, final code:** the slowest 0.26 s.
- **The review's 116 and 132 hostile samples:** all finish. The slowest question took 1.7 s with two checks running at once. Alone, the same kind of file takes 0.6 s, before and after.

### Quality

- **Dev:** 52.6 recall, 25.7 precision, 87.0 file recall at 10. The detailed output is identical to `a3510d6`.
- **Practice: not measured.** Its questions are on `labels/v1`, which I did not open.
- **Same evidence:** 2,967 of 3,000 questions on 12 projects. The differences I looked at follow from Ruby calls that are now counted, Kotlin `by`, and the last line of types.
- **Updates:** 36 rounds of random edits on five projects gave the same index as a clean rebuild. No wrong text was served.
- **Crashes:** 8 builds stopped with `kill -9`, four packs at once on an older index, and updates during changes: all sound.
- **Links:** nothing was read or written outside the repository.

### Speed and memory

Versions taken in turn, nothing else running. Build: median of three. Pack: 200 questions, mean of two runs.

| | express | mizan | caddy | rubocop | django | ktor |
|---|---:|---:|---:|---:|---:|---:|
| build before / after, s | 0.15 / 0.15 | 0.22 / 0.21 | 0.83 / 0.82 | 1.96 / 2.04 | 3.92 / 3.59 | 1.74 / 1.81 |
| peak memory before / after, MB | 89 / 92 | 102 / 101 | 128 / 128 | 145 / 143 | 179 / 181 | 146 / 144 |
| pack p50 before / after, ms | 11.5 / 10.6 | 22.7 / 23.2 | 20.9 / 20.2 | 16.2 / 17.2 | 23.6 / 23.9 | 24.2 / 23.4 |
| fetch p50 before / after, ms | 8.4 / 4.6 | 8.5 / 4.8 | 8.7 / 4.8 | 11.6 / 6.2 | 13.0 / 7.4 | 10.9 / 6.3 |

vscode was not measured this time.

## Tests I changed

- **"Finding 3: generic, optional and decorator calls"** expected "none found" for a function that is handed to `map`. Your rule forbids that. It now expects "no certain call", and the place is still shown.
- No other existing test was changed.

## Claims corrected in the second report

In `SEARCH_FAULTS_FIXES_2.md`: that no file can hang the tool, and that "none found" is never said when a possible call exists. I also corrected the line that END UNCERTAIN is rare, because C had not been checked.

## Open

- **8 of the second review:** equal scores are ordered by position in the index, so a pack can differ after an update.
- **9 of the second review:** one older test depends on the speed of the machine.
- **When git gives no answer**, an ignored file with an ordinary name can still be shown, with the warning.
- **A folder that a parent repository ignores as a whole** is indexed without the check for secrets, as before. The same is true without any repository.
- **From the earlier reports:** "found" includes some declarations; `pack --no-update` can show a file ignored since; names that are also keywords are answered with "not known".
- **The index format changed (version 10).** Every index is rebuilt once, and older evidence ids are lost.
- **Not tried:** Windows and a real Mac.

## Checks

- **GitHub Actions** for `02f556c`: succeeded. 222 tests, 221 passed, none failed, 1 skipped (it needs root, and passes here).
- **Strict type check:** clean.
- **Trial merge:** no conflict with `main` or with `feat/check-skills`.
- The random edits, crashes, links, evidence comparison and hostile files ran before the last small change, which only touched the wording of the caller sentence.

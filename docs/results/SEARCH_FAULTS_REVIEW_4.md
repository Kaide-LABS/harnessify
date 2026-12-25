# Fourth review of the search fixes

Reviewed: `fix/search-faults`, last code commit `09bcb30` ("now"), against `02f556c` ("before") and `main` at `c1e1351`. The branch was not changed. No model or paid service was called, and `labels/v1` was not opened. Scripts and raw results: `review/search-faults-4/`.

## Summary

- **Not ready to merge. One small thing must change.** The tool sometimes takes a *use* of a name for its *definition*, and then says two false things with full certainty.
- **Example.** A Java folder holds one file, `public class NotFound extends RuntimeException {`. Someone asks "who uses RuntimeException". The answer is "none found", and "NotFound.java:1 defines RuntimeException, and in all files of this folder the name stands nowhere else". `NotFound` uses it, and Java itself defines it. `main` shows the line and claims nothing.
- **The harm is limited.** It happens only if the name stands once in the whole folder and comes from elsewhere. The answer names the place, so a reader who looks can see the mistake. I found no hidden call of a function in the real projects. It is a blocker because it meets your rule: a false statement, presented as certain, in ordinary code, and `main` does not make it.
- **The main idea of this round works.** I asked about 16,011 names that stand more than once, in 16 projects. None was told "none found".
- **Secrets are safer than on `main`.** The three open cases are closed. One new leftover should be cleaned up: the stored words of a file stay in the index after git is told to ignore it.
- **No hang, no lost data.** All tests pass, and the author's numbers for the dev score are right.

## Blocker

**1. BLOCKER, CONFIRMED. "None found" and "X defines NAME" where X only uses the name.** Reproduce: `ask.mjs`, `once.mjs` with `is-definition.py`, `wrong-on.mjs`.

I took every name that stands once in the code of 38 public projects and asked about 49,736 of them. 7,906 were told "none found". A separate parser (tree-sitter) then looked at each place. In 23 cases it is no definition. A simple text check of all 7,906 places, without a parser, led to the same 23. The projects were reduced to their text files for this. On the untouched downloads, 16 of the 23 are still told "none found", in 5 projects; `main` says it for none.

| form that is taken for a definition | seen in |
|---|---|
| Swift `extension NSMenuItem: P {}` | 20 names: Kingfisher, RxSwift, vapor, swift-argument-parser |
| Java `throws ReflectiveOperationException {` on a line of its own | playframework |
| C++ `friend class X;` | leveldb |
| Kotlin `fun SequenceScope<Path>.collect(` | okio |
| Java `extends X {`, `implements X {`, `assert x;` | small samples |
| C++ `class X;` and `extern template class X;` | small samples |
| C `static foo(x) {`, where a macro defines the function; the author names this form | small samples |
| Python `name=1)` at the left margin inside a call | small sample |

- **Why it is not more frequent:** most Java and Kotlin names from elsewhere are also imported, so they stand twice. What remains are names that need no import, such as `RuntimeException`, and most names in Swift and C++.
- **Not new in this round:** `02f556c` has it too, and the third review did not see it. It is new against `main`.
- **Cause:** `definesHere` in `callers.ts`. For Java, C and C# it accepts any words before a name as a type, if `{`, `;` or `=` follows. For Swift, `extension` counts as a word that defines.
- **Fix:** do not take the place for a definition after `extends`, `implements`, `throws`, `permits`, `assert`, `friend` or Swift's `extension`, in `class X;` without a body, or for the type before the dot in `fun X.name(`. The answer then becomes the weaker one, which is true.

## Important

**2. IMPORTANT, CONFIRMED, new. The stored words of a file are never removed.** Reproduce: `secrets4.sh`.
- If `.env` is there and git is not told to ignore it, the first question that needs the words stores its path and a 32-bit number for each of its words. They stay after `.gitignore` names the file, and even after the file is deleted. Nothing deletes from the table `words`.
- The words can not be read from the index. But someone who has the index can check whether a guessed password was in the file, and can find very short ones by trying them all.
- It is not a blocker: `fetch` prints such a file anyway while git does not ignore it, on `main` too, and the index lies in the same folder.
- **Fix:** at each update, delete the rows whose file is no longer listed. Do not store words for names that look like secrets; naming them as "not looked at" is enough.

**3. IMPORTANT, CONFIRMED, already on `main`. One file can stop the whole index.** Reproduce: `one-file-crash.sh`. A file of 390 KB with one unbroken run of Chinese or Korean letters ends `index`, and so every question, with "Maximum call stack size exceeded". At 300 KB it works. The cause is `out.push(...pairs(...))` in `tokenize.ts`.

## Minor

- **4. CONFIRMED. Calls in another spelling that are still denied.** None was seen in the real projects.
  - Python `box._Box__name()` for a private method `__name`. `main` too.
  - A Swift method that is called from Objective-C under its longer name, `target_goWith:`.
  - Lombok's `withName`.
  - A C name broken by a backslash at the end of a line.
  - `target&#95;fn` in HTML, `\x5f` in a string, `%5F` in a link.
- **5. CONFIRMED. PDF files are not counted as packed**, though their text usually is. Text in base64 is not mentioned either.
- **6. CONFIRMED. The same mistake in the weaker answer.** On playframework it says of the `throws` line "the name was seen nowhere but at its definition". The fix for finding 1 should cure this too.
- **7. CONFIRMED. Paths of ignored files are shown**, such as `.env (git ignores it)`. That follows from the rule that the answer must name what was not looked at. Their words are not shown. A file name with a line break in it puts its text on a line of its own in the answer.
- **8. CONFIRMED. The index can grow very large.** Files outside the index are bounded one by one (5 MB), but not in total. 150 log files of 4.9 MB made the index grow from under 1 MB to 170 MB, and the first question took 6.5 s and 341 MB. With 100 files of only different words it was 392 MB and 554 MB of memory. It grows in step with size.

## The checks

**1. "None found".**
- Besides the 38 projects, 79 small folders: 21 false "none found" now, 30 before, 16 on `main`. The answers of `main` are weaker, "no call was found ... weak leads". Two samples can be disputed: `class X;`, and a PDF whose content says nothing.
- 28 of the 38 projects had not been used in an earlier round, among them cats and zio-http (Scala), okio and kotlinx.coroutines (Kotlin), Kingfisher, swift-nio and RxSwift (Swift), simple_form and rouge (Ruby).
- UTF-16, UTF-32, `\u005f`, characters that can not be seen, accents in two forms, very short and very common names, and names with `!` or `$` were all handled well.
- What was not looked at was named in every case I tried: ignored files, `node_modules` with and without git, links, packed files, repositories inside.

**2. Time and memory.** Whole command, on 4 cores:

| folder | index | first caller question | second |
|---|---:|---:|---:|
| `node_modules` with 100,000 files, ignored | 0.14 s | 0.18 s | 0.19 s |
| the same without git | 0.16 s | 0.21 s | 0.17 s |
| 100,000 files that git ignores one by one | 0.17 s | 0.33 s | 0.33 s |
| 50,000 files in `node_modules`, not ignored | 0.20 s | 1.26 s | 0.69 s |
| 50,000 code files | 1.84 s | 1.72 s | 0.95 s |

- **Hostile files:** 26 kinds at two sizes, inside and outside the index. The slowest question took 0.6 s at 4.9 MB, and time grew in step with size. One kind stopped the index: finding 3.
- **kill -9:** 27 tries on netty. 18 hit the question while it ran, 17 of them before the words were stored. All 27 gave the right answer afterwards, and the database was sound. The words are stored all together or not at all, so an interrupted first reading starts again.
- **Three processes at once,** from nothing, three rounds: all answers right.
- **Speed,** nothing else running, versions in turn, build median of three:

| | okhttp | playframework | netty |
|---|---:|---:|---:|
| build, `main` / before / now, s | 0.75 / 0.96 / 0.97 | 1.31 / 1.64 / 1.67 | 3.21 / 3.96 / 3.94 |
| caller question, mean, ms | 24 / 31 / 39 | 18 / 26 / 35 | 22 / 36 / 52 |
| slowest caller question, ms | 51 / 92 / 199 | 35 / 117 / 252 | 63 / 235 / 541 |
| other question, p50, ms | 20 / 21 / 21 | 16 / 17 / 17 | 19 / 18 / 18 |

Caller questions take about twice as long as on `main`. I judge that acceptable.

**3. Secrets.**
- In the three newly closed cases, and in a folder without a readable git, `.env` and `conf/secret.yaml` are printed by nothing and are not in the index. `main` prints them in all of these.
- A file with an ordinary name (`plain.json`) is still shown there, as the author says.
- In a healthy repository no word and no path of an ignored file is in the index.
- What is left are findings 2 and 7.

**4. Tests.**
- **All 239 pass**, and GitHub Actions succeeded for `09bcb30`. In my work folder one test failed at first, because another user could not read that folder. The third review met the same.
- **On `02f556c` 12 of the 17 new tests fail**, as the author says.
- **The three changed tests** follow from the stricter rule, and still demand that the place is shown. None was weakened.
- **20 small damages: 11 noticed, 9 not.** I count these as real gaps:
  - words of an indexed file that has changed since are used
  - nothing is said when git does not list what it ignores
  - nothing is said when files were left out for their names
  - a search that was cut short counts as whole
  - characters that can not be seen split a name
  - text that is not clear is not named

  The other three (a hash of 0 or 1, too many words in one file, the outer repository in `fetch`) hardly change what the tool does.

**5. Dev score at 8k, code only.** The author's numbers are confirmed.

| | recall at 2k | recall | precision | file recall at 10 |
|---|---:|---:|---:|---:|
| `main` | 50.9 | 52.6 | 25.4 | 87.0 |
| before | 50.9 | 52.6 | 25.7 | 87.0 |
| now, folder without git | 49.1 | 52.6 | 26.0 | 87.0 |
| now, git repository | 50.9 | 52.6 | 25.7 | 87.0 |

The loss at 2k is one range, and only where there is no git. That is acceptable.

**6. Length of the answers.** They are clear, but longer than they need to be. In 700 names each of playframework and netty the middle one has 589 and 455 characters, the longest 2,033 and 2,707. File paths and the list of what was not looked at cost most. What could go, the largest gain first:
- **The list of what was not looked at** (16 to 17 percent). It is the same for every question. Two names and a number are enough.
- **Repeated folders.** Write `a/b/C.java:26, 48, 72` instead of the full path each time.
- **Places in tests and in comments, once there are likelier ones.** The number is enough.
- **"every indexed code file that holds the name was read (3)"** (6 to 8 percent). Say it only when it is not so. For a name that stands only in tests it reads "(0)", which confuses.
- **"some of the places named here may be calls"** repeats "no certain call".

I estimate a third to a half less, without losing a fact that an agent acts on.

**7. Trial merges, not pushed.**

| with | conflict | tests |
|---|---|---|
| `main` (`c1e1351`) | none, it is already part of the branch | 239 pass |
| `feat/check-skills` (`2cc5243`) | none | 339 pass, 5 skipped, none fail |
| `feat/writing-limit-3-4` (`16a9f1d`) | **one, in `README.md`**, a heading; both sides can be kept | 376 pass, none fail |

When I ran several suites at once, one time limit test failed in each of the last two. Alone, all pass.

## Not checked

- Windows, a real Mac, power loss, and vscode.
- The practice score. Its questions are on `labels/v1`.
- In rouge, ktor, okhttp, spdlog and netty more names stand once than I asked about, so there may be more wrong ones. In rouge and mux no name was told "none found", so they prove little.
- Names that stand once and only in a test file were left out.
- Links and random edits were not tested again; that code did not change in this round.

## What must change before the merge

1. A use must not be taken for the one definition: finding 1. Add a test for each form in the table.

Worth doing in the same step, but not required: finding 2 (delete stored words of files that are no longer listed), finding 3 (one line in `tokenize.ts`), and tests for the six gaps.

MERGE VERDICT: NO

# Search faults, fourth round of fixes

Branch `fix/search-faults`, from `02f556c` ("before") to `09bcb30` (last code commit, "now"). Answers `docs/results/SEARCH_FAULTS_REVIEW_3.md` on branch `review/search-faults-3`. Raw results: `docs/results/search-faults-4-raw/`.

## Summary

- **The blocker is fixed at its root.** "None found" no longer depends on the language or the scanner. It is said only if the name stands once in the whole folder, at its own definition, and every file was looked at.
- **False "none found": 0**, on 12 new projects in 11 languages (13,010 called names) and on the review's three Scala projects. Before: 3 and 44.
- **The price is high.** On the 12 projects "none found" was said for 1,554 names that nothing calls, and is now said for 308. More than half of the loss comes from packed files, such as `gradle-wrapper.jar`, that can not be looked into. See "Your choice".
- **Secrets are refused, with a warning, in all three open cases:** a folder that a repository around it ignores, a damaged repository inside another one, and no repository.
- **Two limits were not fully kept.**
  - **Time:** builds and the average question are as fast as before. But a question about a name that stands only at its definition is slower: 24 to 59 ms on django, 21 to 142 ms on lila. The first such question reads all files once and takes 1.1 to 1.3 s there.
  - **Dev score:** identical in a git repository. On the usual snapshots, which have no `.git`, recall at 2k fell from 50.9 to 49.1. See "Dev score".
- **Ready for a review.** All 239 tests pass, and GitHub Actions succeeded.

## 1. The new rule

**What is said now**

| the name stands | answer |
|---|---|
| once, at its definition, and every file was looked at | "none found", with the place of the definition |
| anywhere else: code, string, comment, import, second definition, README, settings, template | "no certain call", the places, the likeliest first, and "some of the places named here may be calls" |
| once, but something was not looked at | "no certain call", and what was not looked at |

- **Plain text decides.** `src/words.ts` takes every run of letters and digits from the bytes of each file. It knows no language.
- **Marks and spellings:** `?`, `!`, `=`, `$`, `_`, back quotes and upper case do not count. `getName`, `setName` and `isName` are taken for `name` in Java, Kotlin, Scala and Swift, `my-box` for `MyBox`, and `[Box]` for `BoxAttribute` in C#. Names written with `\u005f`, in wide letters, in UTF-16 or after `\n` in a string are found too.
- **Files outside the index** are looked at as well: `Makefile`, `.vue`, `vendor/`, files too large for the index. Pictures, sound and fonts count as holding no code.
- **Not looked at, so no "none found":** what git ignores, packed files, files above 5 MB, repositories inside, links that lead out, missing or unreadable files, secret names that were left out, and an index that was not updated.
- **Needless special cases:** about 37 lines went, the function that decided by language what is "certainly" a key, a variable or an import. 20 lines came in that recognise the one definition. In total the source grew by about 330 lines, 250 of them `words.ts`.
- **Scala:** `name:` with a block is now a call. `$name` in a string is listed first, as a likely call. A name after a one-line import list is listed as a use that can be a call.

### Proof

| | names that are called | "none found", false: before | now |
|---|---:|---:|---:|
| 12 new projects | 13,010 | 3 (http4s) | 0 |
| gatling, lila, pekko (whole) | 28,964 | 7 + 27 + 10 | 0 |

- **The 12:** http4s (Scala), arrow (Kotlin), swift-composable-architecture (Swift), devise (Ruby), vuejs/core (TypeScript), click (Python), jq (C), cobra (Go), serilog (C#), clap (Rust), guice (Java), guzzle (PHP). Parsers: tree-sitter, and those of Ruby, Python, Go and PHP.
- **The other way round:** for each of the 308 names told "none found", a separate Python script read every file of the project. Each name stands exactly once.
- **The review's scripts:** `samples`: 0 of 120 wrong (before: 15). `denied-on`: 0 of 44 denied. `secrets`: nothing printed in any case.
- 210 files of the 12 projects could not be read by the parsers, most of them in arrow (112) and swift-composable-architecture (49).

### The price

Names that are defined, and called nowhere by the parsers' count:

| | names | "none found" before | now |
|---|---:|---:|---:|
| arrow | 940 | 785 | **0** |
| http4s | 444 | 214 | **0** |
| clap | 324 | 143 | 115 |
| swift-composable-architecture | 280 | 129 | 73 |
| serilog | 339 | 103 | 49 |
| guice | 234 | 44 | 11 |
| click | 108 | 36 | 24 |
| devise | 143 | 30 | 21 |
| jq | 290 | 25 | 5 |
| vuejs/core | 730 | 24 | 10 |
| cobra | 40 | 19 | **0** |
| guzzle | 30 | 2 | 0 |
| **all** | **3,902** | **1,554** | **308** |

**Why the names lost it:** 830 because a file could not be looked at (all in arrow and http4s), 282 because of code, strings and mixed cases, 94 because of prose, settings or templates, 24 only because of comments, 16 because of imports. In Go nearly every function has a comment that begins with its name.

**These are fresh clones.** In a folder where somebody works there is nearly always something that git ignores, such as `node_modules/`. There "none found" will hardly ever be said. The answer then reads "the name was seen nowhere but at its definition, but this was not looked at, or not clear, and may hold it: node_modules/ (git ignores it)".

## Your choice

I took your rule by the letter. Two changes would bring much of it back, and neither is made:

- **Look into packed files.** Node can unpack zip and gzip without a dependency, in about 20 lines. That would settle most of the 830.
- **Do not count what git ignores.** The sentence would then say "in all files that git does not ignore".

## 2 to 4. Secrets, tests, minor findings

| finding | what changed | what is left |
|---|---|---|
| **2 and 3: folders where nothing says what is private** | Treated as when git is silent. The warning names the reason. Without a repository there is a warning only if a file was left out. | an ordinary name, such as `config.json`, is still shown |
| **4: secret names** | The six names of the review, and `.p8` files and `wallet.json`. | 42 of the review's 69 names are still printed, nearly all ordinary settings files |
| **7: seven unnoticed damages** | Five now have a test. The code of the sixth (`name:` after a line that ends in `?`) is gone. The seventh was a line that counted the same work twice, and I removed it. I made 19 small damages, 5 of them the review's: all are noticed. | |
| **5 and 6: other false "none found", misread page text** | Settled by the new rule. | |

## Measurements

**Speed and memory**, versions in turn. Build: median of five.

| | express | caddy | django | lila |
|---|---:|---:|---:|---:|
| build before / now, s | 0.14 / 0.14 | 0.74 / 0.73 | 3.25 / 3.16 | 6.01 / 6.02 |
| peak memory of a build, MB | 89 / 92 | 132 / 131 | 182 / 181 | 290 / 290 |
| pack p50, ms | 9.3 / 9.4 | 18.3 / 18.6 | 23.2 / 24.1 | 23.2 / 22.9 |
| 240 caller questions, mean, ms | not measured | 67 / 72 | 129 / 136 | 55 / 56 |

- The versions differ from run to run by as much as they differ from each other. In the review's own script, with only 50 caller questions, the median on lila went from 35 to 47 ms.
- **The index grows once the words are read:** django 20 to 27 MB, lila 25 to 33 MB.
- **The sentence about callers is longer:** its median grew by up to 111 characters (devise, 249 to 360), and the longest has about 4,000 (before: 3,130).

**Dev score at 8k:** recall 52.6 before and now, precision 25.7 before and 26.0 now, file recall at 10 87.0 before and now.
- In a git repository every question gives the same result as before.
- The usual snapshots have no `.git`. There the check of names now leaves out three `.emitted_from.json` files, because unknown files that start with a dot are refused. That shifts the ranking a little: at 2k one range fewer is found. I kept it, because you asked for the same check there.
- Practice was not measured. Its questions are on `labels/v1`, which I did not open.

**Hostile files**
- **I made one such fault myself, and fixed it.** A file full of accents made the new code run for more than a minute, until I stopped it. It now takes 12 ms at 400 KB, and a test guards it.
- 19 new samples for the plain text: the slowest takes 70 ms at 400 KB.
- The review's questions, 330 samples in 6 languages: the slowest takes 1.1 s, in step with size, as before.

**The rest**
- **Same evidence as before:** 500 of 500 questions on clap and vuejs/core.
- **Crashes, random edits, links:** 20 builds and updates hit with `kill -9`, 16 rounds of edits on two projects, and the review's link checks: all sound.

## Tests

- **17 new tests** in `src/faults4.test.ts`. 12 of them fail on `02f556c`; the other 5 are guards.
- **Three older tests changed, because the rule changes the wanted answer:**
  - "finding 3: 450 calls in tests ...": a name that is called in tests gets "no certain call outside tests".
  - "guard for blocker 2 ... 'none found' is still said": the name stands in a comment, so the answer is weaker. The same test now also checks "none found" without the comment.
  - "blocker 2: 'none found' is still said where the name is only defined and imported": for the 10 cases with an import the answer is now the weaker one, with the place. The 8 cases with only a definition are as before.

## Open

- **The one definition is still recognised by patterns.** If the only place of a name is a use that looks like a definition, "none found" would be false. I know of one such form: a lower-case C macro from elsewhere that defines a function, `static foo bar(x) {`. The answer always names the place that it takes for the definition.
- **Calls that do not write the name** (by a framework, an operator, or a name put together at run time) can not be seen. The answer says so.
- **The index format changed (version 11).** Every index is built again once, and older evidence ids are lost.
- **Not tried:** Windows, a real Mac, vscode.

## Checks

- **GitHub Actions** for `09bcb30`: succeeded. Here all 239 tests pass, none skipped. The strict type check is clean.
- **Trial merge** with `main`: no conflict.

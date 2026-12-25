# Search: the last small faults

Branch `fix/search-answers`, from `3158456` ("before") to `e9a6b11` (last change in `src/`, "now"). `9b78f46` adds check scripts and raw results: `docs/results/search-last-faults-raw/`.

## Summary

- **"None found" no longer depends on a guess.** It says that nothing was found outside the one place where the name stands, and shows that line. So it is true whatever the line is.
- **False "none found": 0.** Checked on 12 projects, the review's 79 samples and 23 names, and 23,690 names from 25 new projects.
- **All seven points are done**, the last one only partly: the slower question on the command line is still slow.
- **One called name of 14,456 still gets "none found".** The sentence is true, and the line it shows is the call. See "Limits".
- **All 255 tests pass**, the type check is clean, and GitHub Actions succeeded on Linux and Windows.

## 1. The new sentence

> calls of ReflectiveOperationException: none found outside dev-mode/.../DevServerRunner.java:27, the only place of the name in the 2746 files that git does not ignore; 6 packed files were not opened: ...
> That line: throws ReflectiveOperationException {
> Calls that do not write the name as a word of its own (by a framework, an operator, or a name made at run time) can not be seen

- **"Definition" is said only if the index lists one.** Then the second line begins "That line, which the index lists as a definition". The weaker answer follows the same rule.
- **The line is cut to about 120 characters** and passes the same guard as all shown text.
- **`definesHere` is gone, with its patterns.** Two short patterns remain. They only decide when to be more careful: if the one place can itself be a call (`foo x` in Ruby, `new X { }` in C#), the answer stays "no certain call". A mistake there can not make the sentence false.

| check | result |
|---|---|
| the review's 23 names | 18 get "none found" with the line shown, none is called a definition. For the other 5 the tool says nothing about callers, as before |
| the 28 names that lost it last time | 23 have it back; the other 5 are the same 5 |
| the review's 79 samples | "none found" 48 times, false 0 |
| 12 projects, 14,456 called names | no call outside the place that is named |
| 25 projects not used before, 23,690 names that stand once | "none found" 3,480 times, false 0 |

- **How it was checked:** a separate Python script reads all files from the bytes. It checks the number of files, the place, the shown line, and that the name stands nowhere else.
- **The review's own `ask.mjs` now counts 41 "false" ones.** It counts every "none found" about a used name, also where the sentence shows that use. In 9 of the 79 samples another file writes the name in another way (`%5F`, base64, `_Box__name`). The third line of the answer says that this can not be seen.
- **For names that nothing calls** "none found" is said as often as before: 1,123 times on the 12 projects, before 1,122.

## 2 to 7

- **Stored words (finding 2).** They are deleted at the next update when git no longer lists the file. For names that look like secrets none are stored. Outside the index such files are not read, and the answer names them.
  - I found one more leftover: words of an indexed file that git ignores by now stayed in the bytes of the index. They are now wiped too. That takes about 0.1 s on django, once.
- **Long runs of Chinese or Korean letters (finding 3)** no longer stop the index. The same pattern was changed in four other places where a list can grow large. Where the list is always short I left it.
- **Total limit (finding 8):** 100 MB of files outside the index, the smallest first. What does not fit is named, and the answer is then the weaker one. With 468 MB of such files the index stays at 79 MB, and the first question takes 1.9 s.
- **The six gaps:** all closed. Tests of the last job already covered two of them. Of 42 small damages 39 are noticed. One of the others shows only on Windows, two are second lines of defence.
- **The time test** compares one file of 384 KB with six of 64 KB, in processor time. With 12 busy processes on 4 cores it passed twice. A scanner that I made quadratic on purpose failed all three times, once quiet and twice busy.
- **The slower question:** I found no simple way to win the 33 to 66 ms back. Most of it is one more call of git and looking at each file once. I saved about 10 ms in reading the question, and the new checks use about as much.

## Measurements

- **Dev score:** identical for every question, with and without git. Recall at 8k is 52.6.
- **Secrets:** nothing new is printed in the review's script or in `attack-git.sh`. One old case is still open, as before: if `.gitignore` is a folder, nothing is ignored.

| build, median | before | now |
|---|---:|---:|
| express | 173 ms | 175 ms |
| caddy | 934 ms | 905 ms |
| django | 4,234 ms | 3,948 ms |

Memory is about 5 MB higher. The differences in time are noise.

| one question, whole command, median | before | now |
|---|---:|---:|
| arrow, "none found" | 248 ms | 243 ms |
| http4s, "none found" | 259 ms | 260 ms |
| django, "none found" | 462 ms | 469 ms |
| django, a name with calls | 344 ms | 338 ms |
| django, another question | 304 ms | 318 ms |

## Limits

- **The one called name is `gt` in click:** `(operator.ge if ... else operator.gt)(rv, max)`. The tool takes it for a value that is passed on.
- **The index itself is sometimes wrong about definitions.** For `class X;` in C++, `impl X` in Rust and `fun X.go()` in Kotlin it lists X. The sentence then says only that the index lists it. I did not change the index.
- **Five of the 28 names** (`NSCell`, `UIAction`, `UICommand`, `Int16`, `UInt16`) get an ordinary search and no word about callers. The index does not know them as names: nothing defines or calls them, and they have no lower-case letter before a capital. That was so before, and nothing false is said.
- **A tracked file that is deleted without telling git** is still listed by git. If it is outside the index, its words stay until git is told. Its text is in the git history anyway.
- **An indexed file whose name looks like a secret** (`conf/secret.yaml`, not ignored) is still indexed and searched, as on `main`. Only its stored words are gone, so it is read again for each such question.
- **Five of the 25 new projects never get "none found"**, because they hold files above 5 MB: consul, efcore, lucene, prometheus, webpack.
- **The sentence is longer** when it shows a long line: up to 760 characters. The longest answer of all kinds is still 1,888.
- **Not tried:** a real Mac.

## Tests whose wanted sentence changed

None was removed or skipped.

| file | what changed |
|---|---|
| `answers.test.ts` | the new sentence in "names what git ignores", "a submodule", and "a program named git" |
| `answers.test.ts`, "the only place of a name is a use ..." | rewritten: it wanted the weaker answer, now it wants the exact place, the line, and "definition" only if the index lists it |
| `faults2`, `faults3`, `ranking`, and the pattern in `faults4` | the new sentence |
| `faults4`, "what was not looked at is named" | "seen in one place only" instead of "nowhere but at its definition" |
| `faults4`, "one place that uses what is defined elsewhere ..." | "none found" is allowed if it names the place; for `$` in a name and Kotlin `by` it is still forbidden |
| `faults2`, the time test | new way to measure, see above |

6 tests are new, in `answers.test.ts`.

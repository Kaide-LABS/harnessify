# Merge check of the search answers

Reviewed: `fix/search-answers` at `7963498` (code `f8d7d9a`), only the changes since `f51470e`. The branch and `main` were not changed. Scripts and raw results: `review/search-merge-check/`.

## Summary

- **Ready to merge.** The blocker is closed, and I found no new one.
- **One false "none found" remains, in a rare case:** a name in Cyrillic or Chinese letters that is used in a UTF-16 file. It is older than these changes, and the repair is a few lines.
- **The changes hold in all seven checks.** The findings below can wait until after the merge.

## Findings

**1. IMPORTANT, CONFIRMED, already in `f51470e`, new against `main`. "None found" is false for names in other scripts in UTF-16 files.**
- Example: `a.py` defines `имя_функции`, and a UTF-16 file calls it. The answer says "the only place of the name in the 2 files", and does not name the other file. `main` makes no such claim.
- Names with Latin letters are found in UTF-16, also with an umlaut. In UTF-8 all names are found.
- **Not a blocker:** it needs both a UTF-16 file and a name with letters outside the Latin alphabet.
- **Repair:** `raw/trial-repair.diff`. For such names, files with zero bytes that show no match are named as "not clear". On a copy, all 61 cases I ran again then name the file, and no test breaks.

**2. MINOR, CONFIRMED, not new. "The only place of the name in the 868 files" also counts files that were not opened.**
- Two of 630 "none found" answers: in lobsters the name also stands in a file whose name looks like a secret, in pip inside a packed file. The same answer gives the number of such files, but names only three.
- **Repair:** say "in the N files that were read".

**3. MINOR, CONFIRMED, already on `main`. A word that is removed from a file by an edit stays in the bytes of the index.** It is not shown in answers. The wipe covers only files that became ignored or look like secrets. **Repair:** wipe after edits too, or name this limit in the report.

**4. MINOR, CONFIRMED. Three of my 15 damages are not noticed by a test:** a far smaller limit for zero bytes, other spellings counted as the name, and unsearched texts not counted. The third one deserves a test, because "at least" depends on it.

## The checks

**1. The blocker is closed.** Its example, with and without git, names both template lines, twice the same.
- **Nine public projects**, not used in the report: flask, lobsters (templates), hugo, serde, laravel, Newtonsoft.Json, gson, pip (packed files), Pillow (large and binary files). 400 names each, half asked twice.

| | answers | wrong |
|---|---:|---:|
| none found | 630 | 0, but see finding 2 |
| one place only | 572 | 0 |
| "at least N", always with its scope | 1,001 | 0 |
| exact number | 47 | 0 |
| second answer against the first | 1,800 | 0 differ |

- **The last review's `check.py` prints four kinds of lines.** I looked at each: the places are in programs, packed files or files that look like secrets, and the answer says that those were not searched. Its count of pictures in lobsters includes two that the tool lists as secrets.
- **`forgets.py` on lobsters:** 40 helpers used in templates, all answered the same twice, "one place only" never said.
- **Nothing that `main` gives is lost:** 1,279 calls of `main` in four projects. The 34 that no longer count are strings, declarations and definitions.

**2. The two shortcuts hide nothing**, apart from finding 1.
- **Hyphens:** 400,000 random texts, in which a name stands 521,658 times. None was ruled out. The code before missed 1,262.
- **Odd files:** 324 cases (UTF-16, zero bytes, hyphens, underscores, dollar signs, other scripts, lines of 3 MB, more than 20 MB with zero bytes). 24 are wrong, all of them finding 1.

**3. The unfinished wipe is finished.** 48 tries, 32 killed in time, 13 of those between the two steps; some repairs were killed too. After the next update no removed word was left, no database was damaged, and nothing hung.

**4. Git starts and fetches nothing.** The attack script has 48 cases; only finding 8 (submodule) starts a program, as known. Also clean: six cases with a real partial clone and missing objects, and four with hostile submodules.

**5. Time**, median in ms, `main` / before / now, nothing else running. It matches the report.

| | sinatra | phpmyadmin |
|---|---:|---:|
| build | 239 / 299 / 295 | 1,465 / 1,908 / 1,715 |
| first caller question | 186 / 228 / 234 | 257 / 5,620 / 3,073 |
| later, name that stands once | 162 / 216 / 207 | 244 / 2,702 / 311 |
| later, name with calls | 130 / 182 / 179 | 206 / 255 / 246 |
| other question | 153 / 190 / 190 | 214 / 257 / 239 |

**6. Tests.** Linux: 274 pass, 1 is skipped (Windows only), and the strict type check is clean. Windows, online, on `7963498`: 263 pass, 12 skipped, 0 fail. Of my 15 damages 12 are noticed.

**7. Trial merge with `main` (`c1e1351`).** `main` is already part of the branch. There is no conflict and the merged files are identical, so the test result above is also the one after the merge.

## Not checked

- Forem and kubernetes, a real Mac, and speed on Windows.
- In a folder that other users can not read, one test fails (an unreadable file). It passes in a normal folder. The last review saw this too.

MERGE VERDICT: YES

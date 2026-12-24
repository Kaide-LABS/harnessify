# Search faults: what was fixed

Branch `fix/search-faults`, made from `main` at `c1e1351`. Findings are those of `docs/results/PHASE1A_FINAL_REVIEW.md` on branch `review/index-v2-quality`. No model or paid service was called, no dependency was added, and the sealed question file was not opened. Raw output: `docs/results/search-faults-raw/`.

> **Corrected after the second review** (`SEARCH_FAULTS_REVIEW.md` on branch `review/search-faults`). Five claims below were too strong; each is marked "Corrected". What was done about them is in `SEARCH_FAULTS_FIXES_2.md`.

## Summary

- **Every finding reproduced on the old code**, including suspected finding 8, which turned out to be real. **Corrected: not every one was fixed.** Findings 2 (strings that hide code) and 4 (definitions cut short) were still open for PHP and Ruby, and in rare cases for other languages, and the new scanner could run without end on a hostile file.
- **Caller lists are now nearly complete and say what they leave out.** On caddy the lookup returns 99.1 percent of call sites (before: 80.2). In the check on four repositories it never said "no call" when there was one (before: 20 times). Corrected: those four hold Go, Python and JavaScript. On 16 repositories in 11 languages the review found 8 names of 4,560 where it did.
- **Most of the untraced losses on caddy had one cause:** the search kept only the first 60 ranges and dropped the rest without a word.
- **Plain questions are no longer hijacked:** 0 of the reviewer's 20, before 9.
- **"What does X do" returns the whole definition.** No Python function or class in django or mizan is cut short any more (before: 5,397). Corrected: whole definitions were checked for Python and Go only. In Ruby many methods were still cut short (2,782 of 45,450 on rails), and a few in PHP, TypeScript and C#, without the word CUT.
- **The verdict is gone.** A pack lists the words that occur nowhere and draws no conclusion.
- **The cost:** the practice set loses the one range you accepted (60.9 to 58.7 percent recall), and builds take 7 to 37 percent longer. All speed marks still pass.
- **This does not make the search pass its marks.** Practice precision is 22.0 and dev recall 52.6, both under the marks, as before. Questions in plain words are as hard as they were.

## Findings, status and tests

All tests are in `src/faults.test.ts`, named after the finding, unless another file is given. I ran that file against the old code: 45 of 46 fail there and all 46 pass now. The one that passes on both is a guard and is named so.

| finding | status | what changed | tests |
|---|---|---|---|
| 1. Plain questions taken for "what calls X?" | fixed | The rule shaped by one practice question is removed. The wording must clearly ask for callers, with a code name in the right place. A plain word counts only after "calls" or "invokes", and only if it is a symbol. An acronym such as "JSON" is not the function `json`. | 3 tests, and `ranking.test.ts` "which questions ask for callers" |
| 2. Strings that hide code, and Python `//` | fixed, except in PHP and Ruby, and a rare case in Rust (corrected) | A new scanner, `src/lexer.ts`, knows strings, comments, doc strings and code inside strings. It covers JavaScript/TypeScript, Python, Go, Rust, Java, C/C++, C#, PHP, Ruby, Kotlin/Scala and Swift. | 12 tests by language, and 19 in `lexer.test.ts` |
| 3. Caller lists that are incomplete | fixed | Counts of found and shown calls, always. No limit of 60 or 400. Tests no longer hide the code. New forms: `parse<T>(x)`, `cached?.(x)`, `Pick[int](x)`, decorators, JSX, and a one-word function passed as a value. | 8 tests |
| 4. Definitions cut short | fixed for Python and Go, mostly for the others (corrected) | The end is found by brackets, with strings and comments left out. A definition that does not fit is shown from its start, marked CUT, with its other members and their lines. | 12 tests |
| 5. Index path through a symlink | fixed | Refused before anything is opened or written. This also covers `index.db-wal`, `-shm`, `-journal` and `.hfy/.gitignore`. | 2 tests |
| 6. "NO STRONG MATCH" and "match: ok" | removed | See "The new pack text" below. The scorer prints "removed" and says that this is not a pass. | 2 tests, and `hfy.test.ts` "pack: nothing relevant" |
| 7a. `fetch` hangs on a named pipe | fixed | Only regular files are read, and opening never waits. | 1 test |
| 7b. Wrong MOVED reason | fixed | The pack records which files were already identical, so a copy is called a copy and only a new file is described as one that appeared since. | 1 test |
| 7c. `server.ts` read as the name `ts` | fixed | Also "read/write". `res.json` is still a method unless such a file exists. | 1 test |
| 7d. Bench scripts with a fixed folder | fixed | `--work DIR`, or a new temporary folder. | 1 test |
| 7e. Missing note in section (g) | fixed | Added to `PHASE1A_QUALITY.md`. | none, text only |
| 7f. `fetch` of files that git ignores | refused, but only where git answers (corrected) | Also through a symlink and by evidence id. Tracked files are still served. | 1 test, and the guard |
| 8. Several reads without a transaction | reproduced, fixed | An update in the middle of a search made hits disappear. Each search now uses one read transaction, which costs two short statements. | 1 test |

### The new pack text

```
calls of save_item: 150 found, 31 shown, 119 NOT shown
calls of drop_item: none found outside tests and its own definition; every indexed code file that holds the name was read (1); calls in tests, not shown: ...
definitions of PriceBook: 1 found, shown, but CUT (see the note under it)
words of the question that occur nowhere in the index: zeppelin
```

If not every file was read, the answer says how many were, and that there may be more.

## Why callers were lost on caddy

The review left 522 lost call sites under "other" and could not trace most of them, and 13 under "line taken for a comment".

| cause | call sites |
|---|---:|
| The search kept 60 ranges in total and dropped the rest silently | 481 |
| Only the first use of a name on a line was looked at, so in `storage := ctx.Storage()` the variable hid the call | 41 |
| Code hidden by `"text/*"` and similar strings | 13 |

What is still not listed on caddy is 25 calls inside a function of the same name. The answer counts them and gives their places.

## Numbers before and after

### Questions (code only, 8k budget)

| | dev before | dev after | practice before | practice after |
|---|---:|---:|---:|---:|
| range recall | 52.6 | 52.6 | 60.9 | **58.7** |
| precision | 25.4 | 25.7 | 23.4 | **22.0** |
| file recall@10 | 87.0 | 87.0 | 93.8 | 93.8 |
| mean tokens | 1,584 | 1,571 | 1,508 | 1,582 |
| not-found questions flagged | 24 of 24 | removed | 4 of 4 | removed |
| real questions wrongly flagged | 6 of 23 | removed | 10 of 16 | removed |

- **The practice loss is one question, ex-p02**, which the removed rule was written for. No other question on either set lost or gained a range.
- No weight, budget or ranking rule was changed. Five other questions have slightly different packs, because chunks end in better places and names in strings no longer count as calls.
- The old held-out set and the hidden set were not run.

### The reviewer's checks

| check | before | after |
|---|---|---|
| plain questions taken over (`hijack.mjs`) | 9 of 20 | 0 of 20 |
| call sites returned, express | 86.4% | 87.7% |
| call sites returned, mizan | 97.9% | 99.2% |
| call sites returned, caddy | 80.2% | 99.1% |
| call sites returned, django | 83.2% | 98.5% |
| "no call" said though there is one, all four | 20 names | 0 names |
| `probes.mjs`, lines marked BUG | 17 | 1 (see below) |
| Python definitions cut short, django and mizan | 5,397 | 0 |
| Go functions cut short, caddy | 37 | 1, an error of the script |
| random edits against a clean rebuild | 18 rounds, 0 differences | 36 rounds, 0 differences |
| evidence ids after those edits | wrong text 0 | 1,700 fetches, wrong text 0, false stale 0 |
| repository with a symlinked index (`dbsymlink.sh`) | wrote into the other database | refused, database unchanged |

- **Django reads 83.2 before, not the review's 96.2**, because I sampled 500 names per repository and it drew other names. Before and after use the same setting, but the better symbol table changes which names are drawn: 3,425 call sites after, 2,278 before.
- On express, 16 of the 31 sites not returned are calls such as `JSON.stringify`, which are not calls of the repository's own function. The rest are inside the function's own code.
- **The one BUG line left in `probes.mjs`** is the copy of a deleted file. The script objects to the status MOVED. The review's text says the reason was wrong, not the text, so I corrected the reason and kept the status.
- `calls.mjs`, `ends.mjs` and `hijack.mjs` read fields that no longer exist. Adapted copies are in `bench/checks/`.

### Speed

Same machine (4 cores), one after the other. Five builds each, one for vscode.

| | express | mizan | caddy | django | vscode (2.1M lines) |
|---|---:|---:|---:|---:|---:|
| build before, s | 0.14 | 0.59 | 0.65 | 2.85 | 7.9 |
| build after, s | 0.15 | 0.64 | 0.88 | 3.64 | 10.8 |
| peak memory before / after, MB | 89 / 91 | 129 / 131 | 127 / 131 | 177 / 182 | 261 / 267 |
| pack p50 before / after, ms | 8.1 / 9.2 | 23.1 / 26.5 | 18.1 / 22.5 | 20.6 / 23.5 | 35.3 / 43.7 |
| pack p95 before / after, ms | 14 / 21 | 39 / 49 | 38 / 81 | 38 / 53 | 60 / 85 |
| slowest pack before / after, ms | 24 / 31 | 59 / 75 | 94 / 110 | 53 / 527 | 79 / 1,887 |

| mark in the test plan | after | verdict |
|---|---|---|
| p50 under 50 ms at 100k lines, under 200 ms at 1M | 22.5 ms (caddy), 43.7 ms (vscode) | PASS |
| latency slope at most 0.5 | 0.20, four repositories | PASS |
| build slope 0.9 to 1.15 | 0.93, four repositories | PASS |
| 1M lines in under 10 minutes and 4 GB | 2.1M lines in 10.8 s, 267 MB | PASS |
| one-file update under 1 s | 82 ms on django, not measured on vscode | PASS as far as measured |
| update work does not grow with the repository (under 2x) | 1.1x, express to django | PASS |
| changed pointers flagged, no stale text served | 105 of 105, none served | PASS |

- **Asking for the callers of a very common name is now slower**, up to 1.9 s on vscode, because every file that holds the name is read. That is the price of a true count.
- 3 of 581 unchanged pointers were reported stale. As before, they belong to a file that the test renamed, and the tool can no longer see it. The old code had 2 of 574.
- vscode is release 1.99.3, not the commit used in the earlier reports, so compare it only within this table.

## Not fixed, and why

- **Callers are matched by name, not by type.** Another function with the same name is listed too, and `Contains` and `contains` count as one name. Telling them apart needs a real parser.
- **Some calls are not recognised:** Ruby calls without brackets (listed as "uses without a call"), calls through reflection, and calls in templates or other files that are not code.
- **A one-word name passed as a value is a guess.** It may be a variable of the same name, and the pack says so.
- **At most 3,000 files are read for one name.** Beyond that the answer says how many were read.
- **Broken files:** where brackets do not balance, the end of a definition is judged by indentation as before. Of about 9,600 code files in six repositories, one is like that, a test sample in vscode.
- **23 Python definitions end a few lines late**, by the count of `ends.py`. In the ones I looked at this is an indented comment after the last statement.
- **An index path given with `--db` must have no symlink anywhere in it.** On macOS that refuses paths under `/tmp`; the message says to give the real path. How you reach the repository folder itself is not checked, so a repository opened through a symlink still works.
- **Noticed, not changed:** a repository could ship a real, forged `.hfy/index.db`. The text shown would still be the live text, but the ranking could be steered. This was not in the review.
- **The gap named in the first report stays:** if cited text is edited and its old text is pasted lower in the same file, `fetch` answers MOVED.

- **Evidence ids from before the move to the new index are lost** (added after the review). `fetch` says that no pack has them.

The index format changed (version 8), so existing indexes are rebuilt once, on the next update.

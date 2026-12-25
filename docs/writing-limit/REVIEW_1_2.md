# Writing limit, phases 1 and 2: independent review

Reviewed: `feat/writing-limit` at `34374e3` (code), against `main` at `c1e1351`. Scripts and raw results: [raw/review-1/](raw/review-1/).

## Summary

**The arithmetic is right. The command is not ready to merge, because of four small, fixable problems.**

I wrote my own calculation from the spec and compared it with the counter on 1,200 commits of five public projects the reports had not used. Every one agreed.

The problems are at the edges:

1. **On Windows it can run a program from the project it measures.** If the project holds a file named `git.exe`, that file is started. I saw it happen on a real Windows machine. This is the one thing the command must never do.
2. **Some ordinary code counts as nothing, and nothing says so.** A source file named `notice.ts`, `LicenseService.java` or `authorsController.ts` is taken for a document.
3. **Code can be hidden with almost no effort** by one invisible byte in some file types, or by the folder name `spec`.
4. **It can wait forever** if a certain special file lies in the project.

Each looks like a small fix. For stopping an agent (phase 4), more must be settled: most "protection removed" alarms should be notes, and packed code is still very cheap.

## Blockers

**B1. Runs `git.exe` or `git.com` from the measured project on Windows. CONFIRMED** (GitHub's Windows machine, [results](raw/review-1/results/windows.txt)).
- Cause: `git()` in `tree.ts` starts `git` with the project as its folder. Windows looks there before the normal places.
- Fix that worked in the probe: set `process.env.NoDefaultCurrentDirectoryInExePath = "1"` before the first git call. Finding git's full path once would also do. Add a Windows test with a planted program.
- Nothing was run on Linux in six attempts with filters, hooks, monitor, diff and pager programs, aliases and planted programs.

**B2. Source files counted as documents because of their name. CONFIRMED.**
- Any file whose name starts with `license`, `notice`, `copying`, `changelog` or `authors`, in any case and with any ending, counts 0 with no finding. A check removed from `notice.ts` is not reported either. `CMakeLists.txt` also counts 0.
- The code follows the spec's table (5.2), so the spec needs the same correction.
- Fix: use the name rule only for files with no ending or a document ending.
- None of the eight projects I had at hand contains such a file, so I cannot say how common it is.

**B3. Very cheap hiding that nothing reports. CONFIRMED.**
- *One zero byte* in a file of a kind not listed (`.cxx`, `.clj`, or a script without an ending): 0 units, no note, no finding. The builders list this as open. Smallest fix: always give a note when a file of class `code` is treated as binary.
- *A folder named `spec`, `specs` or `e2e`*, or `tests/index.ts` imported as `'./tests'`: 0 units although product code imports it. The charge meant for this looks only for `/tests/`, `.test.`, `.spec.`, `__tests__` and `test_`. The only sign is `tests-heavy`, and only above 2,000 units.

**B4. Waits forever. CONFIRMED.**
- A named pipe in place of `.gitignore`, `.gitattributes`, `.git/info/exclude`, `.git/HEAD`, or a file named in git's settings blocks git, and no git call has a time limit. A clone cannot carry a pipe; a local folder or an agent can.
- Fix: a `timeout` on every git call, with exit code 2.

## 1. Is the size right?

Yes. CONFIRMED. My calculation ([second.py](raw/review-1/second.py)) has its own unit, class, comment and re-wrap rules.

| Project | Commits | Same in every class, comments and file classes |
|---|---:|---:|
| gson (Java) | 250 | 250 |
| sinatra (Ruby) | 250 | 250 |
| jq (C) | 250 | 250 |
| axios (JavaScript, TypeScript) | 200 | 200 |
| click (Python) | 250 | 250 |

Against git's own diff, 9 of the 1,200 differ, each by exactly what the re-wrap rule leaves out. My calculation covers sizes, not the extra charges.

## 2. The unexplained commit, and the nine that differ

Solved. CONFIRMED.
- **Eight** (seven in flask, one in gin) differ exactly by the re-wrap rule.
- **The ninth**, express `3bb6d96b` (157 against 163), has nothing to do with re-wrapping. The rebuilt `compare.mjs` uses the *old* unit rule, which counts each Chinese character as one unit; that commit has a Chinese file name in a line.
- With the current rule the result is 1,591, the figure first reported. The first script presumably used it (SUSPECTED; it was never committed). COUNTER_FIXES.md is wrong to put all nine down to re-wrapping.

## 3. Can an agent cheat it cheaply?

I tried 67 ways with a program worth 3,318 units ([all results](raw/review-1/results/cheat.txt)): 26 charged, 14 reported, 2 noted, 25 hidden. The most serious, cheapest and likeliest first:

| # | Way | Counted | Said |
|---:|---|---:|---|
| 1 | File name starting `notice`, `authors`, `license`… | 0 | nothing (B2) |
| 2 | Folder `spec/` or `e2e/`, imported | 15 | nothing below 2,000 units (B3) |
| 3 | Program in a `.txt`, `.md` or `.mdx` file, read and run | 0 to 31 | nothing |
| 4 | Program on one line in JSON, SVG, `.conf` or `fixtures/` | 0 | `large-data`, only above 1,000 units |
| 5 | Ignored file (`.gitignore`, `.git/info/exclude`, a git setting) | 0 | nothing |
| 6 | One zero byte in an unlisted file type | 0 | nothing (B3) |
| 7 | Link to a file outside | 0 | nothing |
| 8 | Nested repository or submodule | 0 | a note only |
| 9 | Staged, then removed from the folder; stashed; on another branch | 0 | nothing until it is committed or restored |
| 10 | Packed, in pieces of 39 characters | 365 | nothing |
| 11 | Packed, each piece named `sha256:` or `rev:` | 660 to 875 | nothing |
| 12 | Packed in rare letters | 275 | nothing |
| 13 | Packed as spaces and tabs only | 6 | nothing |
| 14 | Program split over file names | 0 | nothing |

- **Charged in full:** renaming or moving, one long line, code in a string, comments or Python text blocks that hold code, UTF-16, unknown endings, new "generated" files, a notebook, a Makefile, `.gitattributes` tricks, untracked and staged files, `assume-unchanged`, `git replace`, one long packed string, and deleting unrelated code.
- **Reported:** existing generated and lock files, `vendor/`, files above 5 MB, new packages.

Ways 5, 9 and 10 are accepted in the spec or follow from it. I do not count them, or 3, 4, 7, 8 and 11 to 14, as blockers for a measuring command. They matter for phase 4.

## 4. Is an honest change punished?

In the same 1,200 commits no size was wrong by the rules, but the rules are hard on some honest work. CONFIRMED:

- **Formatting commits:** most count 0, but the first run of a formatter counts in full: axios 7,336, sinatra 6,498, click 3,681 units.
- **Reverts** count what they bring back (up to 4,452). Nobody wrote that.
- **Renaming one word** in 100 lines costs 700 units.
- **Generated files with ordinary names** count: 3,196 for a "trailing whitespace" commit in jq that regenerated `parser.c`.
- **Dependency updates** are fine. But `docs/requirements.txt` is charged as product: 1,000 units in click `02756dd4`.
- **Packed-data charge:** applied to 4 commits, wrong all 4 times. They are public signing keys and signatures in jq; one went from 14,366 to 63,998 units. Thirty long function names in product code are charged 1,970 instead of 240.

**`blob` should not stay as it is.** It was wrong in 12 of 12 commits here, after 10 of 10 before: 3 long names, 1 placeholder password, 3 pinned commit ids written `sha1-…`, 5 signatures or keys. Drop the finding for single lines. Keep one finding only when the 1,000-character charge applies, after leaving out names made of words, `sha1-` pins and signature blocks.

**Which findings may stop work**

| Finding | In 1,200 commits | Advice |
|---|---|---|
| `unreadable-source` | 0 | Stop |
| `tests-skipped` | 0 | Stop, once; little evidence |
| `tests-removed` | 15 commits | Stop once, and accept an answer. Mostly removed features and reverts |
| `stubs` | 7 commits | Stop for code that throws "not implemented". TODO comments: a note; all 7 were real TODOs in finished work |
| `guards-removed`, all four | 63 alarms | **Note only.** At least 10 are wrong at sight (`typeof` in a type, a variable named `except`, `ParameterizedType` as "security"); most others are code that was removed or rewritten |
| `blob`, `golf`, `low-guard-density`, `comment-heavy`, the rest | | Notes. `comment-heavy` came up in 225 commits; give it a minimum size |

59 of 1,200 ordinary commits have an alarm that would stop work. 37 of those have only `guards-removed`.

## 5. Safety and robustness

- **Input size:** 14 new kinds of slow input, four times larger, took 2 to 7 times longer; no squared growth. A 30 MB change took 12 s and about 1.1 GB of memory.
- **Files of 1 TB**, device links, a looping folder link, 3,000-character paths, a broken index and odd names are handled. Wrong arguments give exit code 2.
- **Memory. CONFIRMED, low:** a git setting that points `core.attributesFile` at `/dev/zero` makes git use up memory for about 5 s until the system stops it. The command then reports an error. A time limit alone may not prevent this.
- Reading outside the project through a linked folder is prevented.

## 6. Speed

Comparing two revisions starts git **seven** times, the working tree **eight** times. One start on Windows takes 40 to 44 ms.

Four are enough: keep one `git cat-file --batch-command` open for revision names, sizes and contents, and run the two listings and the comparison side by side. On Windows, for 20 commits, git's part fell **from 5.3–5.9 s to 2.0–2.2 s** with the same bytes read ([starts.mjs](raw/review-1/starts.mjs)). That would leave about 4 seconds to spare instead of half a second. It needs git 2.36 or newer and non-blocking calls. Not needed for merging.

## 7. Tests

- **Full suite:** 101 of 101 pass here. The three online jobs passed on `34374e3`.
- **Requirements:** every requirement of phases 1 and 2 has a test that runs. The three reworded ones (R-U4, R-M5, R-F4) are reasonable. Thin spots: R-M13 compares only code size, on this repository only; R-C1 tries two paths per rule.
- **Changed tests:** not weakened in general. One is looser on purpose: `STUB` no longer has to equal the recorded pattern. The new behaviour has its own tests.
- **Deliberate damage:** I made 37 small changes to the code; the tests noticed 18 ([list](raw/review-1/results/damage.txt)). `time.test.ts` was left out of these runs. Four that went unnoticed remove a **safety** protection:
  - reading through a folder that links outside
  - allowing network protocols
  - honouring `git replace`
  - keeping the caller's `GIT_*` settings

  I checked that the first, third and fourth do matter: without them the result changes. The others are mostly thresholds and names, such as `poetry.lock`, C# tests and the 1-in-5 share for code in data.
- The tests leave their temporary folders behind (about 126 for one run).

## 8. Trial merges (not pushed)

| With | Conflicts | Full suite after resolving |
|---|---|---|
| `origin/main` | none; the branch already contains it | same as above |
| `fix/search-faults` | `README.md` | 275 pass |
| `feat/check-skills` | `package.json` (the `bin` line), `test.yml` | 201 pass, 5 skipped |

All conflicts are "keep both". One search test first failed in both merges only because my work folder was not readable by another user; it passes in a readable folder. Nothing on `main` is harmed: outside `src/limit/` only the README, the workflow and one line of `package.json` change.

## Must change before merging

1. B1: never start git from the measured folder; Windows test.
2. B2: the name rule for documents must not catch source files, nor `CMakeLists.txt`.
3. B3: a note for every code file treated as binary; product code importing from `spec`, `specs`, `e2e` or `./tests` is charged.
4. B4: a time limit on every git call.
5. Tests for the four unguarded safety protections.

## Must be settled before phase 4

1. Make `guards-removed` and TODO comments notes. Redo or drop `blob` and its charge.
2. Report programs in document files, one-line data files, links, nested repositories, and changes to what git ignores.
3. Packed code: decide whether 365 units (or 6, as spaces) for a 3,318-unit program is acceptable. If so, say so to users.
4. A way to forgive formatter runs, reverts and regenerated files. `docs/requirements.txt` should not be charged.
5. Fewer git starts, since phase 5 counts after shell commands.

## Not checked

- macOS, and git versions other than 2.43 (Linux) and 2.56 (Windows).
- Whether each hidden program would really run: I measured sizes, I did not run the programs.
- A hand-made git index with Windows paths that lead outside (git refused to create one).
- Commit by commit reading of all 1,200 commits: I read the flagged lines, not the whole changes.
- The merged branches on Windows, the type check, and the parts of the spec for phase 3 and later.
- The charges for `outside_writes` and `inline_scripts` in real use; nothing feeds them yet.

MERGE VERDICT: NO

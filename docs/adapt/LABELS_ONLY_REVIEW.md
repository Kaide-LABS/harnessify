# Review of "Adapt keeps labels, not words"

**It may be merged with the repairs of this branch: commit `c8e013ca261ec8dda83d1252f8163bc94bceac87`, not `8246997`.** It holds the newest main (`fe5e295`, with `review/leftovers-1`). All messages were made up; no paid AI was called.

**Blocker, repaired.** Whoever updated and typed `adapt rebuild` as the *first* command read "From now on only labels are recorded", but the earlier hook went on running and stored the next message in words (tried with the real earlier program). `rebuild` now stops that hook before it asks, and does nothing more if it can not.

**The open point: closed for some, not for all.** Any `hfy` command now ends the earlier hook too, also when Claude Code starts `hfy` as search server or the scout's hook. For those who use only `adapt`, nothing of ours runs after an update. So USE.md (at the top), START.md and INSTALL.md now say: type `adapt status` once.

**Two small repairs:** a session number made of words became the name of a file; "I want to kill myself" got an empty label and was on no list. Each repair has a test that fails without it.

**1. The rule holds.** 158 private messages in 17 languages and 75 ordinary ones, written before I read the lists (I had seen a few lines of the French and Spanish ones). They went through history, hooks, git, `about`, `ask`, `--settle` and `--label`, also as names of files, branch, tools and skills. I searched every file and all 2,167 writes, temporary ones and names too, for 652 words: **none was found**. The hook printed nothing. 2 of the 158 got a label, neither with a task or a subject. Labels with times show when you work and on what kind of task, not a private subject. The path of a project is kept, and the guide says so.

**2. Old records** of the real earlier program: 15,000 events, four projects, damaged lines, a full disk, a file that can not be removed, a lock held by another program, two windows at once. A stop at each step is in the suite. No label was lost, words left behind were named each time, a file of mine stayed. What the screen says beforehand is true. It refuses through a pipe and inside Claude Code. Windows: only the online tests.

**4. The reader.** The last two rows I wrote after reading the lists.

| My messages | Got through |
|---|---|
| private: English / other languages | 0 of 121 / 0 of 37 |
| harmless: English / other languages | 39 of 64 / 6 of 11 |
| private, on purpose in plain words of the work | **5 of 30** |
| wishes in loose, spoken English | **15 of 40** |

The screen is honest: some private things can still be among them, so look first. **For a person who writes loosely the reader is of little use now.** One "pls", "ur" or "im" keeps a message back, so "no emojis pls" and "short answer pls" never arrive.

**5. Still works:** count, show, status, off, ask, forget, settle, label, `hfy remove`. A hook takes 2.1 to 4.5 starts of Node (57 to 117 ms).
**6. The guides** are true with the additions. START.md is short enough; USE.md is long for ordinary people.

**Tests** of the joined state. Whole suite, no network: 1,665 tests, 1,598 passed, 0 failed, 67 skipped. Real Claude Code 2.1.358 with an empty home and a local stand-in: 7 of 7. Types clean. Online, on that commit: 43 of 44 jobs green on Linux, Windows and macOS; `layer (macos-latest)` got no machine in 20 minutes.

**Fix later**
- Put slang ("pls", "u", "ur", "im", "gimme") on the list of plain words; it says nothing private.
- `rebuild` counts damaged lines but does not say that they are lost.
- Of AI tools only Claude Code is recognised in a terminal, on Windows only by its environment variable.
- 367 of 467 answers in my set were "unclear": the count means little without `--settle`.
- `limit-windows (2/3)` was red once online, on an earlier commit: twelve `hfy-limit` commands waiting for one lock, in code that this change does not touch. Green in both later runs.

MERGE VERDICT: YES

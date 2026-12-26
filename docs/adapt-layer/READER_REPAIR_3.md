# Adapt, phase 1 (the reader): the third repair

Code `067c501` on `feat/adapt-reader`; online run green, 16 of 16 jobs. Made-up programs and text only. Use it as before: `node --no-warnings src/adapt/collect/cli.ts read --once`, in a terminal of its own.

| Fault (same made-up case) | Before | After |
|---|---|---|
| **Blocker:** a message with a code block, quoted line, image mark, leading path or slash word, tag-like text, control character, or too long | Code, quotes, marks, paths and tags were cut out and the rest offered as "your words" | Not sent, not offered; counted with its reason on the screen |
| `forget` in a worktree of bare `x/lib.git` | Also noted `x`, muting its neighbours | Notes `lib.git` and the worktree |
| Project moved, `forget` there, moved back | The old words were sent | Not sent: the folder itself is noted too, not only its name |
| `forget --project` on a subfolder that is not there | The repository's words were still sent | The repository around it is noted too, and named before the yes |

**The one check** is in `admit` (`layer/turns.ts`), where every turn, and so every offer, is made. It holds the cleaned and filtered text against the raw typed text. Blank space around line ends does not count, and what is sent is the raw text (Windows line ends become `\n`). Only these are removed first, as whole blocks before or after your words, each with its own test: `system-reminder`, `ide_*` (tested: `ide_opened_file`, `ide_selection`), `user-prompt-submit-hook`.

**Made-up turns now left out:** of 181 ordinary ones (the repository's 155 harmless prompts and 26 of the filter's test), 0 more than before; 3 were already left out as possible secrets. All the new faulty cases are left out. These 181 are one-line texts, so **they do not tell what share of a real person's messages goes**; the reasons on the first screen will. If it is over about a fifth, I propose (not built) to offer such a message whole, code and quoted lines included, instead of cutting it.

**Tests** (`layer/whole.test.ts`, 10; 6 failed before the repair, the 4 on program blocks guard what already worked)
- Full suite on this machine: `tests 431, suites 7, pass 426, fail 1, cancelled 0, skipped 4, todo 0`. The failure was a 6-second hook deadline under load; its file alone then gave `tests 11, pass 10, fail 0, skipped 1`.
- `src/adapt/layer/*.test.ts`: `tests 53, pass 53, fail 0, skipped 0`. Type check: exit 0.
- Nine deliberate damages, each noticed: either half of the check; a later step cutting the offer; a tag removed mid-sentence; `ide_*` not removed; a picture unnoticed; each of the three `forget` repairs.

**Limits and not tried**
- No real `claude`: the list of what the program adds comes from the reader's code and made-up session files. If it adds something else, those messages are left out, not cut.
- A block of those names that you type yourself on its own line, first or last, is taken as the program's.
- An emoji built with a hidden character (such as ❤️) now loses its message.
- Other sources' records keep only filtered text, so the check can not see what was taken when they were recorded.
- The screen still shows a line break as a space.
- A project copied, or moved to another disk, is a new folder: give `forget` its old name. A `forget` made before this repair noted names only.
- Windows and macOS only through the online jobs.

# Third review of the join: the list of names, and `main`

2026-12-26. Only what the last repair changed (`c274474`), then the join with `main` (`cfcd22b`). Made-up data and a made-up `claude` only.
**One blocker found, small, repaired here. The commit that may go into `main`: `0a006dfc3372795aef87478b10c61a7cfba9d6fc`** (this report on top of it changes no code).

## Blocker, repaired in `0a006df`

**Names in one line with the comma of another alphabet were not hidden.** `田中、佐藤`, `王小明，李华` and `أحمد، سارة` were each taken for one name, so both names were stored and sent in plain words. The number said 1. So did lines such as `1 Acme`, `(Acme)`, `→ Acme`, `✅ Acme`, `Acme:`, `'Acme' 'Globex'`, `Acme / Globex`, and the last two of `Acme, Globex and Initech`.
The repair is in `names.ts` only. Four new tests; all four fail without it. A telephone number with blanks is not taken for a numbered line.

## The rest of point 1

- **Ordinary ways:** about 95 lines tried, with bullets, numbers, quotes, commas, apostrophes and nine other alphabets. What is still not hidden stands under "Fix later". UTF-8 and UTF-16, with and without BOM, Windows line ends: right. One stops with a reason instead: UTF-16 without BOM that holds only Chinese letters and no line end. Notepad writes a BOM.
- **The screen is true:** number and names agreed with what was hidden, in a real terminal.
- **Who sees names:** only a terminal. Not a pipe, not Claude Code (tried), no file but the list itself.
- **"winter" hidden:** little harm. `Winter, Zoë` makes "the winter release" into "the [[LISTED_1]] release", and `read` leaves such a prompt out. Nothing breaks.
- **`forget`, `sizes`:** right. `forget project` no longer contradicts itself; `forget everything` left only the two notes it names. The changed pattern for commits judged 46 million random commands as the old one did.

## The join

- `2ccf704`: merge, no conflict. `b37f07f`: the four edits by hand, alone. `0a006df`: the repair.
- **Types:** all four parts clean. **Full suite** on `0a006df`, two parts side by side: 1349 tests, 1300 passed, 49 skipped, **0 failed**.
- **By hand in the terminal:** `on` (all four sources), `off`, `status`, `show`, `count` (also `--settle`), `ask`, `read` to a made-up send without a name in it, `sends`, `sizes`, `check-skills`, `pack look`, `undo`, `forget project`, `forget everything`, the help. All work together. `start` was tried with `--numbers` and up to its question, where I stopped it.
- **Online** on `0a006df`: 56 of 58 jobs green, among them `mirror` on all three systems and the list in Windows PowerShell 5.1 and 7. `scout` and `check-skills` on macOS **did not run**: GitHub gave no machine in 15 minutes and cancelled them (no step was started). GitHub therefore marks the run "unit tests" (51961476122) as failed; no test in it is red.

## Fix later

- Not hidden, and shown as they stand, so the person can see it: a remark beside the name (`Acme (client)`, `Client: Acme`, `Zoë Winter <address>`), several names with only blanks, `-` or `&` between them, `a. Acme` with a blank, `Acme!`. `Dr. Zoë Winter` does not hide `Zoë Winter`.
- `#1 Acme` counts as a remark, so it hides nothing; the number tells it.
- More is hidden than before: `Acme, sales and support` also hides the word "support".
- Other AI tools that run commands in a terminal of their own are not recognized, so they could see the first five names in `status`. I did not try one.
- One line of tens of thousands of bullets or blanks in the list takes seconds (20,000 bullets: 25 s). No ordinary list has one.

**Not checked:** Word, Notepad and macOS themselves; a real Claude Code by hand; `start` with a real change by hand (its tests pass).

MERGE VERDICT: YES

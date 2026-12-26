# Review of the new order of the search (`feat/find-order`, `a104168`)

26 December 2026. On `review/find-order`: `a104168`, small repairs, and the newer `main` (`e7f5c0e`, the job counter; two easy conflicts). Tried by hand on Linux; Windows and macOS only by the online tests. No model was called, nothing was paid. `labels/v1` was not opened.

**The commit that may be merged: `baaeff3da23d7c1317b142d0bf950faa55a1aee6`** (this report on top changes no code).

## Repaired (each has a test that fails without it)

1. **Two versions rebuilt the index for ever.** The server of an older hfy lives as long as its session. Beside a new one in the same project, every question to either built the whole index anew (about 1 s at 573 files, 7 s at 7,840) and the keys given before were lost. Now the server's index has the version in its file name: 0.3 s. What an older version left goes a week after it was last written.
2. **An older hfy could break the new index for good.** If it had the index open during the renewal, it wrote rows without the new column, and searches that met them failed ("Cannot read properties of null").
3. **"Which tests cover X" got only the definition of X.** Main showed other places too, tests among them. Now it does again.
4. **A full disk said "cannot rollback"** (old fault). Now the true reason is told.

## What I tried, and saw

- **Renewal.** Five programs at once on an index of main: five equal answers. Killed at seven moments: the next answer was right, no file lost or doubled. Full disk: an error, and right again once there was room. Read-only folder: a clear refusal, as on main. The first question at 7,840 files took 8.4 s (main 7.0 s). **The command does not say why it takes so long.**
- **Cutting.** 22,313 files of 12 projects: no line lost.
- **Short answers.** With names from two projects, "why is X needed" showed a use of X in 45 of 50 cases on main and in none now. The answer says so, and its way works: with `--words X` 23 of 25 got a use, with "who calls X" all 25. "Where is X read" was as short on main, but silent about it.
- **Last line.** True for: scout off, words given, nothing found, ignored, too large and binary files; the tests cover the scout on and failed. It never promises a whole answer. One small untruth stands below.
- **Its price** (letters / 4): about 87 tokens after the scout, 33 after a name, before about 35. Tool list 196 → 288 a session, start text 297 → 337. Direct answers fell from about 800 to 270 tokens, so one direct question pays for a session. Whether it saves searches is not known.
- **Money and privacy.** A key block of 40 lines cut into small pieces, passwords, a token and an ignored file: none was in a request. Largest request 67,000 bytes. `--words` spares a call, is not sent, and hostile words broke nothing.
- **Ctrl+C** during a long update with an early `claude`: ended after 10 ms, nothing left. The test of repair 2 is there and passes.
- **Speed**, median of nine plain questions, main → now: 100 files 174 → 168 ms, 573 files 178 → 182, 7,840 files 363 → 360. With the scout, plain code at 762 files: 323 → 382 ms. Index 32 → 46 MB at 7,840 files.
- **Scout off, plain questions:** 9 of 174 places, main 8. Not worse, and still weak.

## The numbers

Scored again from the raw data, before and after my repairs: **every figure of the lists, the direct questions and the scout-off runs came out the same** (list 64 → 77%, held back 62 → 71%, direct precision 36 → 97%).

- **"Held back" is true for the building, but it is no new proof.** The rule and its constants were frozen in `plan/find-80`, and the same half was already scored there (72.0%) before this branch began. The 71% confirms the code, not the idea.
- **The marks** I found nowhere before the report itself. The plan's own mark, 5 points, was meant for new questions.
- **Fitted to used questions:** the two new caller forms, as the report says. Direct questions have no held-back part.

## Tests

- **Here:** 1,591 tests in three parts side by side: 1,522 passed, 64 skipped, 5 failed. The five have time limits and the machine was overloaded by my own run; their files pass when run alone. Types clean.
- **Online on `baaeff3`:** "unit tests" ([52003758289](https://github.com/Kaide-LABS/harnessify/actions/runs/52003758289)): 33 of 37 jobs green, Linux and Windows all, none red. The four on macOS (`scout`, `layer`, `check-skills`, `setup-and-mcp`): **got no machine** in 20 minutes, so the repairs were not tried on macOS, except by "mirror", which is green.

## Fix later

- Say on the command line that the index is being renewed.
- A question with more than 24 different words: plain code searches the 24 rarest, the last line counts all.
- `hfy` commands of two installed versions still share `.hfy/index.db` and rebuild it in turn; since repair 2 without harm.
- The short answer could also name "who calls X" as a way to the rest.
- An answer does not say that a file was too large to be indexed (as on main).
- The paid test on new questions, before anything is said about places found.

MERGE VERDICT: YES

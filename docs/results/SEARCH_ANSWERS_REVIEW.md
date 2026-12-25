# Last review of the search answers

Reviewed: `fix/search-answers`, code at `e9a6b11` ("now"), against `main` at `c1e1351`. It contains `fix/search-faults`. The branch and `main` were not changed. `labels/v1` was not opened. Scripts and raw results: `review/search-answers/`.

## Summary

- **Not ready to merge. One small thing must change.** The tool sometimes says that a name "was seen in one place only", although it is used elsewhere and the tool itself has seen it there.
- **Example.** The public project forem has 95 helper functions that are used only in web page templates. Asked the first time, the tool names a template for 88 of them. Asked again, it names none. The answer then says "seen in one place only" and lists a few large packages as what was not looked at. It does not say that the templates were left out too.
- **Why it matters.** Someone who trusts that sentence checks the packages, finds nothing, and deletes a function that is in use. `main` says only that no call was found "in the indexed code", which is true.
- **It is not rare.** It needs one file above 5 MB outside the index, or a folder without git that has a `node_modules/`, or an untracked repository inside the project.
- **The fix is a few lines.** I tried it on a copy: all 255 tests pass, all 88 names keep their templates, and the cases with `node_modules/` and an inner repository are right too.
- **One more thing should be fixed with it.** In phpmyadmin every sixth question about callers takes about 3 s, each time. On `main` it takes 0.2 s.
- **The rest is in good shape.** All 2,511 "none found" answers I checked are true word for word. No certain call of `main` is lost. Secrets and git are clearly safer than on `main`. Nothing was damaged by kills or by several processes at once.

## Blocker

**1. BLOCKER, CONFIRMED. "Seen in one place only" is said when it is false, and what was not looked at is left out.** Reproduce: `forgets.py`, `raw/templates.txt`.

Smallest example: `m.py` defines `render_total`, `v.erb` calls it, and `big.dat` has 6 MB.

> First question: ... the name also stands in the text in 1 other place: ... (v.erb:1); the name was seen in one place only, but this was not looked at ...: big.dat (too large)
>
> Second question: ... the name was seen in one place only, but this was not looked at ...: big.dat (too large)

- The first answer contradicts itself. The second has forgotten `v.erb`, and does not say that it was not looked at.
- With a `node_modules/` in a folder without git, or an untracked repository inside, already the first answer leaves `v.erb` out.
- **Affected files:** those that are not indexed, such as `.erb`, `.haml`, `.twig`, `.tmpl`, `.vue`, Rake files and Makefiles.
- **Without looking for it,** I also met the self-contradiction in jekyll (4 answers), forem and kubernetes (1 each).
- **Not new in this round:** `09bcb30` has it too, and the earlier reviews did not see it. It is new against `main`.
- **Cause:** `restOf` in `words.ts` stops as soon as one thing can not be looked at (`if (unseen.length === 0)`), and then reads no other file. `describeCallers` prints "seen in one place only" without looking at the places it has just named.
- **Fix:** remove that condition, and leave out "the name was seen in one place only, but" when places are named. `trial-fix.py` does this. A later question on forem then takes 472 ms instead of 394; the other projects show no difference.

## Important

**2. IMPORTANT, CONFIRMED, new against `main`. The number in "stands in N other places" can be too small.** I would fix it in the same step.
- **In a file outside the index only the first line counts.** Three calls in `v.erb` give "1 other place". Seen in 9 answers, in koin, jekyll, redmine, openfoodnetwork and kubernetes. `trial-fix.py` cures this.
- **If an indexed file already mentions the name, files outside the index are not asked.** With one line in `README.md` and a call in `v.erb`, the answer says "1 other place" and names only the README. This was so in 329 of 9,950 answers. Fix: write "in N other places of the indexed files".
- **Not a blocker on its own:** the main statement stays "no certain call", which is right, and it does not claim that there is nothing else.

**3. IMPORTANT, CONFIRMED, new since `09bcb30`. Some caller questions are slow every time in projects with much text in other languages.** Reproduce: `slowest.mjs`, `raw/phpmyadmin-each-question.txt`.
- phpmyadmin has 97 translation files (`.po`, 63 MB). A question about a name that stands once takes 2.9 s. On `main` it takes 0.2 s, at `09bcb30` 0.3 s. 19 of 113 questions took more than 1 s.
- **Cause:** these files hold all the single words of a name such as `getDisplayField`, so each is read again for each question. Most of the time goes into tidying their letters (`unfold` in `words.ts`). Before this branch looked past packed files, it stopped earlier.
- **I do not count it as a blocker,** because the answer is right and 3 s is about one step of an agent. But it is a step back from `main`.
- **Fix (not tried):** look for the spelling in the plain text first, and tidy the letters only in files where that can change something. Store that fact with the words.

**4. IMPORTANT, CONFIRMED, new against `main`. The first caller question can take very long.** Reproduce: `speed.py`, `binaries.mjs`.
- forem: 9.1 s and 398 MB, on `main` 0.3 s and 112 MB. kubernetes: 5.3 s, on `main` 0.6 s. 100 MB of binary files: 12 s.
- It happens once; the next question is fast. The limit of 100 MB holds, but binary files such as `.gem` and `.so` are slow to read as text.
- **Fix:** lower the limit to about 20 MB for files with zero bytes, or treat `tar` and programs as packed and name them.

**5. IMPORTANT, CONFIRMED, already on `main`. A project can still start a program through git in one way.** Reproduce: `git-attack.sh`, "missing object".
- The project's own `.git` must be hostile: a missing `.gitignore` object, a "promisor" remote and `core.sshCommand`. A normal clone can not bring this; an unpacked archive can.
- **Fix:** set `GIT_ALLOW_PROTOCOL=none` for git in `askGit`. I tried it with all the git commands the tool uses, and nothing is started. The writing limit does this already.

## Minor

- **6. CONFIRMED. A kill at one exact moment leaves old words for good.** The wipe has two steps. If the process dies between them, the words of a file that is ignored by now stay in the bytes of the index, and later updates do not notice. `main` never removes them. Fix: store a mark "wipe not finished" in the same transaction.
- **7. CONFIRMED, only partly on `main`. Two unusual Windows paths start a planted git.** One is the project folder on the PATH in its network form (`\\localhost\C$\...`); `main` does it too. The other is a folder link beside an installed git that leads into the project; `main` does not do that. Both must be set up outside the project. Fix: compare the real path of the found program, in one form.
- **8. CONFIRMED, already on `main`.** If the project is a submodule, a git of the outer project on the PATH is started. The author names this.
- **9. CONFIRMED.** A tracked file that was replaced by an empty folder is called a "submodule that is not checked out".
- **10. CONFIRMED.** Packed data inside a `tar` or `.gem` is not named as unopened. The author names this too.
- **11. CONFIRMED, already on `main`.** With a read-only index the tool stops with one clear sentence. `main` prints a long error.

## The checks

**1. Is every sentence true?** 15 public projects. Not used in any earlier round: forem, redmine, gitea, phpmyadmin, openfoodnetwork and junit5. The others are koin, monolog, Polly, Alamofire, jekyll, ripgrep, sinatra, mastodon and kubernetes.
- 7,850 names, and 2,100 of these questions a second time. `check.py` compares each answer with the bytes of the files.
- **"None found": 2,511 times, wrong 0.** Checked were the number of files, the place, the shown line, and the counts of packed files and pictures.
- **"N found, all shown":** right in every case. One name, `TesT`, differed because my count left out tests and the tool, asked about "test", did not.
- **Certain calls against `main`:** 4,803 names in 12 projects, 7,112 calls of `main`. None is lost. The 242 that no longer count are definitions, declarations, strings, comments and patterns, and all are still named or listed as definitions. This version finds 854 that `main` misses. The other three projects were not compared.
- **20 small samples** of my own (line ends, links, conflicts, hidden files, long lines): findings 2, 9 and 10 come from them.

**2. Git.** About 50 cases on Linux and 39 on `windows-latest`.

| | `main` | now |
|---|---|---|
| planted git, through the current folder or the PATH | started in nearly every case | never, but for findings 7 and 8 |
| monitor (`fsmonitor`), also through an include | started | not started |
| hooks, filters, textconv, pager, alias | not started | not started |
| git that hangs | the tool hangs | stopped after 60 s, weaker answer |
| git that fails in one command | nothing is said | weaker answer or a warning |

Work trees, submodules, bare and damaged repositories and a missing git were all handled well.

**3. The stored index.**
- Indexes of `main` and `09bcb30` are built anew without trouble, also on the way back.
- 33 tries to kill the wipe, 14 of which hit: right answer and sound database every time, and no word left. Finding 6 needed a kill placed on purpose.
- Three processes at once while files are ignored and shown again: all 18 answers right.
- Links are refused, and 144 MB of log files keep to the limit.
- **Secrets:** nothing new is printed or stored as text. `main` prints `.env` when asked for it in every case I tried; now it is printed only if git is not told to ignore it. An ignored file with an ordinary name (`plain.json`) is still shown where git gives no answer, as on `main`, now with a warning if there is a repository. Hashes of words are new, but only of files whose words are in the index as well, or that git does not ignore.

**4. Time**, whole command, median, `main` / now:

| | sinatra | junit5 | forem | kubernetes |
|---|---:|---:|---:|---:|
| files | 292 | 2,479 | 8,288 | 32,132 |
| build, s | 0.23 / 0.30 | 1.07 / 1.46 | 4.1 / 5.2 | 18.9 / 24.9 |
| first caller question, ms | 153 / 241 | 216 / 477 | 269 / 9,140 | 607 / 5,269 |
| later, name that stands once | 144 / 202 | 211 / 296 | 252 / 394 | 557 / 984 |
| later, name with calls | 155 / 193 | 211 / 246 | 255 / 317 | 540 / 699 |
| other question | 144 / 174 | 189 / 226 | 262 / 325 | 540 / 666 |

- **The 33 to 66 ms more do not matter.** A person does not notice them, and an agent waits seconds for its model after each question. Even the 0.4 s on kubernetes is a fair price for a better answer. Findings 3 and 4 are different: seconds are felt.
- **The build** takes 25 to 40 percent longer than on `main`. That is acceptable, since later updates touch only what changed.
- **Hostile files:** the slowest question took 0.7 s, and nothing stopped the index.

**5. Tests.**
- All 255 pass, and the strict type check is clean. GitHub Actions passed on Linux and Windows.
- **The changed tests** follow from the new sentence. None was weakened. The new time test measures better than the old one.
- **31 small damages, other than the author's: 23 noticed, 8 not.** Two of the 8 change nothing here (the language of git, a folder without git on the PATH). Worth a test: a git in the project around a subfolder, a link on the PATH to a git in the project, the wipe when only words of a secret go, the format number, words after `--`, and a text that starts like a picture.
- **Dev score at 8k, code only:** recall 52.6 on both, precision 26.0 (`main` 25.4), file recall 87.0 on both. Without git, recall at 2k is 49.1 instead of 50.9. The author's numbers are right.

**6. Trial merges, not pushed.**

| with | conflict | tests |
|---|---|---|
| `main` (`c1e1351`) | none, already part of the branch | 255 pass |
| `feat/check-skills` (`b65c5dc`) | none | 389 pass, 7 skipped (they need Windows or a live scanner) |
| `feat/writing-limit-3-4` (`a3c14c8`) | one, a heading in `README.md` | 402 pass, type check clean |

**The joining steps are complete.** I followed them word for word (`join-limit.py`). They were written for `feat/writing-limit`, but fit the newer branch too. Two hints: keep both sides of the README, and note that `isAbsolute` and `delimiter` are the imports that go.

In my work folder one test failed at first in both merges, because another user could not read that folder. In a readable folder it passes.

## Not checked

- A real Mac, power loss, and speed on Windows.
- The practice score, because its questions are on `labels/v1`.
- `trial-fix.py` on Windows, and on more than the projects named here.
- The build on kubernetes was timed only once.

## What must change before the merge

1. Finding 1: read the other files even if something can not be looked at, and do not say "seen in one place only" beside other places. Add a test with a template and a file above 5 MB that asks twice, and one with `node_modules/` and no git.

Worth doing in the same step, but not required: finding 2 (the numbers), finding 3 (slow questions), finding 5 (one setting for git), and finding 4 (binary files).

MERGE VERDICT: NO

# Writing limit: fixes after the second review

## Summary

**The three blockers are closed on Linux and Windows, S1 to S5 and the smaller points with an easy fix are done, and the three parts you wanted dropped are gone.** I reproduced each finding first. Each fix has a test that fails on the code before.

- **Tests:** all 197 pass (149 of them on the limit), and so do the type check and the online jobs, Windows included, on the last code commit, `3c0ea62`.
- **The code did not get smaller.** The drops saved 2,600 units, the fixes cost 4,500: 38,551 units before, 40,419 now (+4.8 %, 74 lines more). Most of it is for B2.
- **Two things are not solved.** An agent can still take over old code by a squashed merge or a picked commit and have it counted as its own. And an agent whose estimate is exact would still be refused in about half of its larger changes (table near the end).

## The blockers

**B1. Names of test files.**
- `test.*` and `tests.*` are tests now, and so are imports from them. SPEC.md 5.2 is on this branch and is corrected.
- I looked at the file names of 31 public projects in about 20 languages. The old rule also missed `a_test.ts`, `a-test.js`, `a_test.cc`, `test_a.rb`, `ATests.swift`, `ATest.php`, `ASuite.scala`, `A.Tests.ps1`, `a.bats`, `a.t` and the folders `Tests/`, `App.Tests/` and `src/jvmTest/`. All are in the rule now. `spec.rb` and `conftest.py` are too; the second already was.
- **The price:** a few product files have such a name and are now free. I saw `jinja2/tests.py` (7 of 200 commits, 918 units), and `commands/test.py` in Django.
- **Left out on purpose:** `spec.ts`, `model_spec.py` and `PodSpec.java` are often product code. Folders such as `testing/` and `test-utils/` are still code.

**B2. Code of others.** I chose both ways, because the two cases differ:

| Where the code came from | What happens | Why |
|---|---|---|
| Commits that were there at the start (merge, merge not yet committed, rebase) | **Not counted.** The last line says so. | It is certain: the list of these commits is written down at the start, and the agent cannot add to it. |
| Commits a server's branch or the last fetch holds, and that were not made in this work tree | **Counted and named.** The agent is judged by the rest, and is sent back only if its own part alone is too large. | It is not certain. What tells them apart is git's own log, which an agent can edit. So it must not make a number smaller. |

- The review's four cases now end with "within the budget". Before, all four were sent back.
- Findings such as a stub in a colleague's file no longer send the agent back.
- When the agent's own pushed work lies under a colleague's commit, the two cannot be told apart. Then nothing is sent back for size, and the last line names the whole amount.
- **Not solved:** `git merge --squash` and a picked commit leave no trace of where the code came from, so it counts as the task's own. The send-back now always says: "Code taken over from others, by a merge, a pull or a picked commit, is not to be cut."
- **For phase 5:** the number that decides about refusing a write leaves the server's part out too.

**B3. Close.**
- It closes and writes its line when `.git` is gone or damaged, the index or git's settings are broken, the change is too large, the start was cut short, or the person's settings have a mistake. The last line says "not measured. The count failed:" and the reason.
- Two errors remain on purpose: a full disk, and a record that was damaged or edited (that one gets its own ledger line, as before).
- Folders named `node_modules`, `vendor`, `third_party`, `venv`, `.venv` or `site-packages` with more than 500 files or 20 MB are not read, and the last line names them. A real `node_modules` of 505 MB: closed in 0.3 s, with the right size for the task's own code.
- A virtual environment used to count as code. It is now treated like `vendor`.

## The other points

| | Now |
|---|---|
| S1 | `raise NotImplementedError` is asked about once, as "line that says not implemented". With a `TODO` in it, it is still unfinished work. |
| S2 | The list of ignored files is read only if it is an ordinary file of at most 1 MB. With an endless device in its place, `start` takes 0.2 s. |
| S3 | All secret files the review names are skipped, in any capitals. Of its 18 examples only `dump.sql` is still copied. `credentials.ts` is code and is copied. |
| S4 | Tags that a server's branch holds are left out. Of any kind of note at most three are named, then "57 more of this kind are in the record." |
| S5 | A test that moves into the module it tests is not "removed". |
| Smaller | A damaged ledger line no longer stops a start. With the limit off, git is not needed. The ledger line is forced to the disk, and a command that lost its turn does not write it. Without git, `coverage/` is passed over. |
| Program in a test folder | New note `starts-test-code`, when `package.json`, a Dockerfile or an added line of code names a test file. It stops nothing. |
| The three damages | Each has a test now and is noticed. |

**Not fixed:** a renamed project folder still loses its open task, and git still renews the time of `.git/sharedindex`.

## What was dropped, and what a person can no longer do

- **Packed code, keys, signatures:** a person no longer sees that code was packed or encoded. It costs about one unit for 16 characters.
- **Parts only for phase 8:** no reference runs; the setting `reference_rate` is now an error. The setting `factor` stays, because it is part of how budgets are worked out.
- **The trusted file:** a list of paths can no longer travel with the repository. The same lists still work in the person's own settings, for each folder. The command `trust` is gone.

Eight tests went with these parts, and a few cases in others. New packages, `golf` and hidden code are unchanged.

## Evidence

| Check | Result |
|---|---|
| Second review's calculation, 8 projects | 1,561 of 1,561 commits agree |
| First review's calculation, 5 projects | 1,200 of 1,200 agree |
| Random kills in `start` and `close` | 118, nothing lost or doubled |
| Kills before and after every step, as tests | pass on Linux and Windows |
| 67 cheating ways, asked with `measure` | hidden 10 → 16; the 6 new ones are all packed code |
| The same at the end of a task | hidden 4 → 8; all packed code |
| The review's 26 ways | none worse; 4 ways to start a program in `tests/` now get the note |
| Hostile settings, planted git, endless files | no program ran; every wait ends after 60 s |
| Damages: the review's 30, and 36 new ones to this round's changes | 22 and 35 noticed ([list](raw/fixes-2/damage.txt)); the review had 17 of 30 |

For the two calculations I had to add the new names of test files. I wrote that part from the words of the rule, not from the pattern ([script](raw/fixes-2/second-names.py)). They do not cover the extra charges.

**False alarms** on the review's eight projects. My copies of the projects gave 1,561 single commits and 378 larger tasks, slightly other ones than the review's:

| Sent back because of | Single commits, before → after | Larger tasks, before → after |
|---|---:|---:|
| `always` (unfinished code) | 2 → **0** | 4 → **0** |
| `once` (tests removed or skipped, not implemented) | 14 → **22** | 8 → **16** |

- **`once` went up, and that is mostly B1.** In single commits 7 of the 9 new ones are date-fns, whose tests were not known as tests before. By their titles, most of these commits removed or tidied tests on purpose; I did not read them all.
- The other two are the finished Python code that used to be `always`.
- `starts-test-code` came up once in 1,561 commits, in a settings file for tests.
- date-fns: 371,648 units in place of 461,620.

## How often would a careful agent be stopped?

No paid calls. The real size of each change stands for what the agent would write; its estimate is that size, 20 percent less, or 50 percent more. Shown are the 174 single commits above 300 units; in brackets the 244 larger tasks. The budget rule itself is unchanged.

| Rule | Exact: refused / sent back | 20 % too low: refused / sent back | 50 % too high: refused / sent back | An exact 4,000 may grow to |
|---|---:|---:|---:|---:|
| **Present** (budget 75 % falling to 50 %) | 55 / 10 % (73 / 14) | 76 / 76 % (85 / 85) | 25 / 6 % (35 / 11) | 2,600 |
| **A.** Budget 80 % at every size | 5 / 5 % (10 / 10) | 76 / 76 % (85 / 85) | 5 / 5 % (10 / 10) | 4,160 |
| **B.** Present budget, refused only above the estimate | 5 / 5 % (11 / 11) | 76 / 76 % (85 / 85) | 5 / 5 % (11 / 11) | 4,000 |
| **C.** Budget = the estimate | 5 / 5 % (8 / 8) | 5 / 5 % (8 / 8) | 5 / 5 % (8 / 8) | 5,200 |

- "Refused" means at least once. The last column is the count at which writes are first refused.
- **What is left under A to C** is almost only changes above the ceiling of 6,000 units.
- **Only C forgives an estimate that is 20 percent too low.** But it also cuts nothing from an honest agent.
- **I would put B beside the present rule in the paid test.** It still states the small budget but stops only what passes the agent's own word. Whether the small budget alone makes agents write less, only that test can show.

## Where it can still be got around

- **Code from a server:** an agent that pushes its work, or fetches it back, and also falsifies git's log should be able to escape the one send-back. I tried only the simplest form, which failed. The full size and "came with commits from a server" stay in the last line.
- **A large folder of packages:** a program put into it is not counted. The line names the folder.
- **From the review, unchanged:** a folder ignored from the start, a program in a document, and work left out with `pass`.

## Not checked

- **Damages no test notices:** the forcing of the ledger line to the disk, and seven of the review's that you did not name. An eighth no longer applies: its line changed.
- macOS, a real power cut, and real agents.
- Trial merges with other branches; the code changed since the review tried them.
- On Windows, tests about links, pipes and hostile programs are skipped, as before.

Scripts and raw results: [raw/fixes-2/](raw/fixes-2/).

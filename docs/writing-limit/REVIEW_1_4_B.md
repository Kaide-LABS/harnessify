# Writing limit, phases 1 to 4: last review before the merge

Reviewed: `feat/writing-limit-3-4`, code at `3c0ea62`, against `origin/main`. What changed since `b656cda` got the most attention. Scripts and raw results: [raw/review-3/](raw/review-3/).

## Summary

**Almost ready. One blocker is left, with a fix of five changed lines that I tried.** The rest is sound: nothing in a person's repository was harmed, no program of a project ran, no record was lost, and false alarms are rare.

- **The blocker:** after merging or pulling, a package that a colleague added can be charged to the agent. The agent is told "this task added 660 units" when it wrote 160. The last line says at the same time that merged work is not in the size.
- **When:** both sides changed the same `Cargo.toml`, `pyproject.toml` or `go.mod`. That is rare in single merges (about 2 in 100 of the real ones I replayed), but then it happens every time, without any trick.
- **Why it counts:** wrong code after a merge was a blocker last time (B2). This is what is left of it, and the reports do not name it.

If you would rather merge now and fix this before phase 5, the harm until then is small, because nothing calls the tool by itself. By the rules set for this review it is a blocker.

## Blocker

**N1. Packages others added are charged to the task. CONFIRMED** (from start to end with the command, and in real merges of `fd` and `caddy`).

| Case, with 160 units of own code | Should be | Is |
|---|---:|---:|
| Merge of `main`; each side had added one package | 160 | **660**, sent back |
| Merge of `main` that brings a package, then the task adds one | 660 | **1,160**, sent back |
| `git pull`; the task and a colleague each added one | 660 own | **1,160 own**, sent back |
| `package.json`, second case | 660 | **160**: the task's own package is missed |

- **Cause:** when both sides changed a file, `credited()` in `tree.ts` puts the others' lines at the end of the old text. A list of packages can then no longer be read properly: the added line stands in the wrong section, or the JSON is broken.
- **How often:** I replayed 128 real merges of ten projects in three ways, as a task that writes nothing. 6 of the 384 results were 500 or 1,000 in place of 0. In a second sample of 124 merges it was 6 of 372. Every one was a package.
- **Fix:** keep the others' version of the file, and call a package new only if neither side had it ([diff](raw/review-3/trial-fix-packages.diff)). With it all 372 results of the second sample are 0, every case in the table is right, and all 149 limit tests and the type check pass. It needs a test for a merge and one for a pull.

## Should be fixed, before phase 5 at the latest

| | Finding | Smallest fix |
|---|---|---|
| **N2** CONFIRMED | **`close` does not always close.** It says "no open task" and writes no line when the project lies inside another repository and its own `.git` is gone or damaged, or when a repository is made around a plain folder during the task. When the work folder itself was deleted, as with a removed linked work tree, it ends with a system error. The task stays open; nothing is lost. | Two conditions in `at()` ([diff](raw/review-3/trial-fix-close.diff)). It closes the first three cases; the 65 tests I ran on it pass. The deleted folder needs a few lines more |
| **N3** CONFIRMED | **Code in a file named like a test is free with some imports:** `@/a-test`, `src/a-test` and `#a-test` in TypeScript, `from . import tests` in Python, `mod tests;` in Rust, and any use in Java, C#, Swift and PHP. `from . import tests` and `mod tests;` were charged before this round. FIXES_REVIEW_2.md says imports are charged. The size does appear in the last line, as "units in tests" | Two patterns for the first two languages ([diff](raw/review-3/trial-fix-small.diff)); name the other languages in the README |
| **N4** CONFIRMED | **Removed tests can go unnoticed.** Since S5, any `.test(` in added product code, such as `/a/.test(x)`, makes up for one removed test. Three removed tests and three such lines gave no finding | Do not accept a dot before `test` (same diff). The recorded pattern in the test R-F1 must follow |
| **N5** CONFIRMED | **`f(); // TODO(name): later` counts as unfinished code** and is named "Unresolved" at the end. The same comment on a line of its own is only a note. The one `always` alarm in my replay was such a comment, in a Gradle file. Not new | Look for it only before the comment (same diff) |
| **N6** CONFIRMED | **Renamed files defeat the merge rule.** If the branch renamed a file that `main` went on changing, or the task renames a merged file, the others' code counts as its own: 1,760 in place of 160. It did not come up in any real merge I replayed. The message does say that taken over code is not to be cut | Say in the last line that a merge took place, also in this case; or compare over all files and not file by file |
| **N7** CONFIRMED | **Some secret files are still copied** while a task is open, if uncommitted and not ignored: `prod.env`, `auth.json`, `client_secret_1.json`, `.kube/config`, `terraform.tfvars`, `key.ppk`, `.vault-token`. Only the owner can read the copies, and `close` deletes them | Extend `SECRET` |

**Smaller, all CONFIRMED:**
- Switching the limit off while a task is open leaves it open. After switching on again, the next task within two hours is not limited.
- `counted_paths` does not help for a large folder under `vendor/`: it is left out all the same, and named.
- `venv/` now means "other people's code" everywhere, also for product folders such as `Lib/venv/` in Python itself.
- A stash that was there before the start counts as the task's own once it is taken out.

## 1. The earlier blockers

**B1, names: closed, except for N3.** Ten projects not used before (click, express, fd, gin, gson, dart-lang/http, httpx, pinia, ripgrep, sinatra). 67 of 2,630 files have a new class. Nearly all are real tests. The few others are helpers for tests, workflow files, a picture and one page of a demo. Two packages of dart-lang/http whose product is a set of tests are now free as well; I saw no other product code.

**B2, code of others: closed, except for N1 and N6.** 27 cases, with the same sizes on Linux and Windows:
- **Right:** conflicts, two merges in a row, a merge of three branches, a stopped rebase, linked work trees, submodules, branch switches, shallow clones in three forms, and a pull request squashed on the server.
- **Too small:** only the missed package of N1, and the unlimited part of code from a server, which is named.
- **As the report says, not solved:** squashed merges and picked commits count as the task's own.
- **100,000 commits:** 0.1 to 0.6 s for each command.

**B3, close: closed, except for N2.** 15 of 20 things that can go wrong end in a closed task with one line, on Linux and on GitHub's Windows machine. The other five are N2. (My killed start came out only on Linux; on Windows it was killed before there was a record.)

## 2. Records

- **Kills:** 79 commands on Linux, of which 29 were killed in time, and 72 on Windows, all killed. Nothing lost, nothing doubled.
- **Several commands at once:** one line in the ledger.
- **Full disk:** a clear error, and the task closes once there is room.
- **A task opened by the version before** can be checked and closed, with the right size.
- **One thing to know:** a person who still has `reference_rate` in the settings gets an error at every start. The message names the setting.

## 3. S1 to S5, and what was dropped

- **S1 to S5 are done;** see N4 and N5 for what S5 opened and S1 left.
- **Large package folders** are left out and named, also when they lay there at the start.
- **Nothing is left of what was dropped:** no setting, text or dead code. The spec still describes it but says at the top what no longer holds.

## 4. Safety

No program ran from hostile settings, hooks, filters, a submodule or a planted git. No file, time or setting in the repository changed, except the time of `.git/sharedindex`, which the reports name. Waits end after 60 s, and no git is left running.

## 5. Texts

Start 166 units, sent back 150, last line 44 in a plain case. Short and clear. Untrue is only what N1 and N6 describe, and "Unresolved" in N5.

## 6. False alarms

900 single commits and 258 larger tasks (eight commits in a row) of the ten projects:

| Sent back because of | Single commits | Larger tasks |
|---|---:|---:|
| `once` (tests removed or skipped, not implemented) | 7 (0.8 %) | 19 (7.4 %) |
| `always` (unfinished code) | 0 | 1 (0.4 %), wrong: N5 |

- Low enough for a fair paid test. By their titles most of the seven did remove or skip tests; I did not read them all.
- **Counts:** a second calculation agrees on 900 of 900 commits. It does not cover the extra charges, such as packages.
- **Exact estimates:** 43 of the 77 commits above 300 units would be refused at least once, and 9 sent back. The report says so too; it is a decision for you before phase 5.

## 7. Tests

- **All 197 tests and the type check pass** here; the online jobs pass too, Windows included.
- **Changed tests:** what went belongs to the dropped parts. One check was loosened on purpose, for the new names of test files.
- **30 new small damages:** 20 noticed, 10 not ([list](raw/review-3/results/damage.txt)); most of the ten are small. Three deserve a test, because they guard numbers phase 5 will use: the server's part is left out when a replan is judged, and when a write is refused; and `--first-parent` in the rule for moved branches.

## 8. Could it be smaller?

A little, not much. Most of what was added in this round answers a finding.

| Could go without loss now | Units |
|---|---:|
| Refusing writes and its texts (`admit`, W1b, W3, W3a, W4, W5, W5b). Nothing calls them before phase 5; they could come with it | 1,070 |
| `outside_writes` and `inline_scripts` in `measure.ts`, for the same reason | 150 |
| Settings and record fields nothing uses yet: `on_error`, `agent`, `agent_version`, `shown`, `writes` | a few dozen |

- That is 3 percent of the code. The spec asks for these parts, and tests cover most of them; only the timing is open.
- **I would keep the rest.** The new rules for merges cost 1,230 units. They are the hardest part to follow and the place of N1 and N6, but without them B2 is open again.

## 9. Trial merges (not pushed)

**`origin/main`:** already contained. No conflict.

**`fix/search-answers`** (at `f51470e`), one conflict:
1. `README.md`: keep the section "Size of a change", then use the other side's heading "The retrieval core".
2. `src/limit/tree.ts`: delete `within`, `programs`, `program` and `GIT_TIME` with their comments. Add `import { GIT_TIME, program, within } from "../git.ts";` and `export { GIT_TIME };`. Remove `delimiter` and `isAbsolute` from the import of `node:path`.
3. `src/limit/measure.test.ts`, test "R-X1 to R-X3": change the pattern to `/^(node:|\.\/|\.\.\/git\.ts$)/`.

The type check passes, and 403 of 404 tests.

**`feat/check-skills`** (at `42360d9`), two conflicts:
1. `package.json`: `"bin": { "hfy": "src/cli.ts", "hfy-limit": "src/limit/cli.ts", "adapt": "src/adapt/cli.ts" }`. Both scripts stay.
2. `.github/workflows/test.yml`: take this branch's file whole and add the other side's three jobs, `check-skills`, `check-skills-live` and `check-skills-host`, at its end. Git mixes the jobs, so do not settle it piece by piece.

The type check passes, and 351 of 360 tests; 8 are skipped. While I worked the branch moved on to `5d2bcd3`. That commit joins with no further conflict; there I ran only the tests of `src/adapt`, and all pass or are skipped.

The one failure in both is a search test that needs a folder other users can read. My work folder was closed to them. In an open folder it passes; I tried that for `fix/search-answers`.

## Must change before merging

1. **N1:** the diff above, with a test for a merge and one for a pull.

I would do N2 and N4 in the same round; each is a line or two.

## Not checked

- macOS, a real power cut, real agents.
- The joined online jobs, the merged branches on Windows, and both branches merged together.
- Hostile settings on Windows, apart from the planted git.
- Whether hidden programs would really run. I measured sizes only.
- The trial fixes on Windows. The one for N3 to N5 was run against five of the test files only; there only R-F1 fails, as said in N4.

MERGE VERDICT: NO

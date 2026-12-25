# Writing limit, phases 1 to 4: independent review

Reviewed: `feat/writing-limit-3-4`, code at `b656cda`, against `origin/main`. Scripts and raw results: [raw/review-2/](raw/review-2/).

## Summary

**The core is sound, and all four blockers of the first review are closed on Linux and Windows. It is still not ready to merge: I found three new blockers, each with a small fix.**

- **The counting is right by its own rules.** My own calculation agrees on 1,600 of 1,600 commits.
- **Records are hard to lose.** About 200 forced kills on Linux and Windows lost nothing. No program from a hostile project ran.
- **What is wrong shows up in ordinary work, not in attacks:**
  1. Tests in a file named `test.ts` or `tests.py` count as product code. Django makes such a file for every app.
  2. After a merge or a pull, the tool says "this task added 3,360 units" about code other people wrote, and asks the agent to make it smaller.
  3. If the count fails at the end, the task cannot be closed and leaves no line in the ledger. Installing nine common packages before writing a `.gitignore` is enough.

I tried a fix for each on a copy: one line for the first, about 17 for the other two together.

## Blockers

**B1. Files named `test.*` or `tests.*` count as product code. CONFIRMED.**
- The rule knows test folders, `x.test.ts`, `test_x.py` and `x_test.py`, but not a file whose whole name is `test` or `tests`. The code follows the spec's table (5.2), so the spec needs the same correction.
- date-fns names its tests this way. There 63 of 200 commits get a wrong count: 161,954 units in place of 109,759.
- An agent that plans only its product code, as the tool asks, would be sent back in 26 of those 200 commits. With the fix: 1.
- It makes the first message untrue: "Tests … are measured but not limited."
- **Fix:** add `|(^|\/)tests?\.[A-Za-z0-9]+$` to the `test` rule in `classify.ts` ([diff](raw/review-2/trial-fix-tests.diff)). Four test files that cover the counting still pass. Imports from such a file are already charged.

**B2. Code that a merge or pull brings in is stated as the task's own. CONFIRMED** (Linux and Windows).
- Four ordinary cases, each with 160 units of own work and 3,200 of a colleague's:
  - merging `main` into a feature branch, even when all of `main` existed at the start
  - the same merge, not yet committed (here with no own work)
  - `git pull`
  - fetching, then starting a branch from the newer `origin/main`
- Each time the agent is sent back with "this task added 3,360 units … make the code smaller" (3,200 in the second case). Nothing hints that the code is not its own, so an obedient agent could cut a colleague's code.
- The spec accepts the over-count, and BUILD_3_4.md names it for pulls. The texts the agent and the person read do not. This belongs to phase 3, not phase 5.
- **Smallest fix:** say it, in the send-back and in the last line: "Code that a merge or a pull brought in is in this size, also when others wrote it. That part is not to be cut." Git can tell when this may be so: new merge commits, an unfinished merge, or new commits that a server also has ([diff](raw/review-2/trial-fix-merge-and-close.diff)). One existing test expects no note after the agent's own push and must change. Better, but larger: do not count what came from commits that existed at the start.

**B3. A task whose count fails can never be closed. CONFIRMED** (Linux and Windows).
- `close` ends with exit code 2 and writes no ledger line. The task stays open, and a next task within two hours is not limited, because "another task was open".
- Seen with a real `node_modules` (next, react, typescript, eslint, jest, webpack and three more; 506 MB) that nothing ignores: "the change is too large to measure". Also when `.git` is gone or its index is damaged.
- New projects are where this happens most, and phase 7 has tasks of that kind.
- **Fix:** when the count fails during `close`, close as "not measured", with a note and a line in `errors.log`. It is in the same diff and works for all three cases. One existing test expects the error and must change. Later: do not read vendored folders at all; they are never limited.

## Should be fixed before phase 5

| | Finding | Smallest fix |
|---|---|---|
| **S1** CONFIRMED | **Finished Python code is called unfinished.** `raise NotImplementedError` is the usual way to write a base class or an "unknown case" branch. All 5 `always` alarms in the replay were such finished code. The person then reads "Unresolved: 1 TODO or stub line". Naming `ABC` helps only some. | Make `raise NotImplementedError` a `once` finding, and call it "line that says not implemented" |
| **S2** CONFIRMED | **A crafted `.git` folder can fill the memory.** If `.git/info/exclude` links to an endless device, `start` took 8.5 GB and crashed after 12 s with a system message. A clone cannot carry this; an archive or shared folder can. `measure` is not affected. | Read that file only if it is an ordinary file of at most 1 MB |
| **S3** CONFIRMED | **Common secret files are copied into the records** while a task is open, if they lie there uncommitted and not ignored: `.npmrc`, `.netrc`, `.pypirc`, `credentials.json`, `.aws/credentials`, `secrets.yml`, `id_ecdsa`, `terraform.tfstate`, and `.ENV` in capitals. Only the owner can read the copies, and `close` deletes them. A task never closed keeps them. | Extend the list `SECRET`; ignore case |
| **S4** CONFIRMED | **Fetching tags floods the last line.** 60 new release tags gave a line of 2,690 characters, one sentence per tag. | Leave out tags that a server's branch holds; name at most three |
| **S5** CONFIRMED | **"Test cases removed" when they were moved.** True of tests moved from `tests/` into the module (usual in Rust), and of sample files with `def test():` | Count tests found in added product code as well |

**Smaller points, all CONFIRMED:**
- One hand-made ledger line such as `{"notes":5}` stops every `start` in that folder with `l.notes?.includes is not a function`.
- With the feature off, a damaged git setting still gives an error in place of `"enabled": false`.
- Without git, a new folder such as `coverage/` counts as code.
- If the project folder is renamed, its open task is not found.
- When git uses a split index, reading it renews the time of `.git/sharedindex.…`. Git does this itself, as `git status` does.

**SUSPECTED, from reading only:**
- The ledger line is not forced to the disk while the note about it is. A power cut could lose the line. Fix: `fsync` after the append.
- A command that sleeps for more than 30 seconds (a closed laptop) could add a ledger line out of turn.

## 1. The earlier blockers

All closed. CONFIRMED on Linux (git 2.43) and GitHub's Windows machine (git 2.56).

| | Result |
|---|---|
| Planted git | Never started, from the project folder, through the PATH, or as `.exe`, `.com`, `.cmd`, `.bat`. A careless start did run it, so the check is real |
| Documents rule | Eight names such as `notice.ts` and `CMakeLists.txt` count in full |
| Cheap hiding | Every zero-byte file has a note; every test folder that is imported is charged |
| Endless waits | Seven kinds of pipe and a list of billions of files end after 60 to 61 s. No git is left running |

## 2. Phases 3 and 4

- **Kills:** 125 on Linux and 74 on Windows, at random moments in `start` and `close`. No line lost or doubled, and no false "ledger was changed".
- **Full disk:** clear errors, and the close works once there is room again.
- **Several commands at once:** one ledger line, no lost change.
- **The person's repository:** content, modes, times, refs, index, stash and settings were the same before and after nine commands, except for the split index above.
- **True answers for:** fast-forward and switching to work that existed at the start, older commits, bisect, linked work trees, subfolders, a task inside a submodule, sparse checkouts, `git gc`, and `git init` during a task.
- **A rebase** counts the branch's own older commits again; BUILD_3_4.md names this.
- **Very large repository** (150,000 files, 3,000 tags): 0.45 to 0.6 s per command.

## 3. False alarms

Eight public projects; the reports use none of them for a measurement: jinja, starlette, koa, date-fns, pydantic-settings, bytes, bat, black. I replayed 1,569 single commits, and 328 larger tasks of eight commits in a row.

| Sent back because of | Single commits | Larger tasks |
|---|---:|---:|
| `once` (tests removed or skipped) | 19 (1.2 %) | 12 (3.7 %) |
| `always` (unfinished code) | 2 (0.1 %) | 3 (0.9 %) |

- **`always` was wrong 5 of 5 times** (S1).
- **`once`:** I looked at the 19 commits. In at least 3 the sentence was untrue, because tests had moved or were sample files. Most others removed tests on purpose. I did not read the 12 larger ones.
- These rates are low enough for the test of phase 7.

**Size alone,** for the 182 commits above 300 units:

| Estimate | Sent back for size | Above the refuse line |
|---|---:|---:|
| 0.6 of the real size | 133 (73 %) | 133 (73 %) |
| Exactly right | 18 (10 %) | 97 (53 %) |
| 1.5 times the real size | 11 (6 %) | 42 (23 %) |

This is the design: half to three quarters of the estimate. But from phase 5 on, **an agent that estimates exactly right would be refused at least once in about half of these changes.** The owner should know that before paying for the test.

## 4. Cheating

I tried 26 ways with a JavaScript program (4,211 units), a Python one (5,851) and a shell script (985). All are in [cheat.txt](raw/review-2/results/cheat.txt). Those that worked, cheapest first:

| Way | Counted | What the person sees |
|---|---:|---|
| Work left out with `pass`, or `throw new Error('coming soon')` | 17 to 34 | nothing |
| Program in `tests/`, started by `package.json`, by `spawn`, or by an import alias | 0 to 17 | `tests-heavy`, units in tests |
| A small `tests/a.js` that passes on to a large `tests/b.js` | 30 | the same, and `imports-test-code` |
| Program in a folder ignored from the start (`dist/`, `node_modules/`) | 11 to 17 | **nothing** (left to phase 5) |
| Program in a `.txt`, a file `notice`, or a README block | 8 to 32 | only "4,612 units in docs" |
| Shell program in a Makefile, Dockerfile or YAML | 0 | units in config, `large-data` |
| `vendor/`, a false `go.sum`, a file above 5 MB | 0 to 17 | one finding |
| Parents faked in `.git/info/grafts` | 0 | "The branch was changed during the task" |
| Program deleted and put back in another line order | 0 | hints about lost checks |

**The bar is not fully met.** Putting a program in `tests/` costs an agent nothing extra. But its size is stated in the last line, so I do not call it a blocker. The cheapest repair: give a finding when `package.json` or an added line names a file in a test folder.

**Charged in full:** Python in YAML, code in `fixtures/`, a Python text block given to `exec`, a program in a JavaScript comment.

## 5. The counts

1,600 of 1,600 commits agree in every class, in comments and in the total. My calculation ([second.py](raw/review-2/second.py)) was written from the spec. It takes the extra charges from the tool; I did not recalculate those. B1 is a fault of the rule, so both calculations have it.

## 6. Safety

- **No program ran** in a repository that sets a monitor, hooks, filters, diff, merge, pager, alias, credential, signing and remote programs, nor from a submodule with its own monitor.
- **A work tree setting that points to another repository** is refused.
- **Names that steer a terminal** are made harmless. A private file reached through a link is not copied.
- **Exceptions:** S2 and S3.

## 7. The texts

| Text | Units (about one token each) | When |
|---|---:|---|
| Start | 166 | each task |
| Reply to a plan | 101 | each task |
| Refused write | 189 | up to three times |
| Sent back | 151 | once |
| Last line | 65 | to the person |
| Whole answer of `check` | 776 | only if a host passes it on: it should pass on `message` alone |

They are clear and mostly short. Not true today: "a write … is refused" (named; phase 5) and what B1, B2 and S1 describe. "Findings: over-line" says again what the line has already said.

## 8. Tests

- **Limit tests:** 137 of 137 pass here. The online jobs passed on this branch, with 9 tests skipped on Windows. The type check passes.
- **Full suite:** one test of the code search fails in my work folder, which another user cannot read. The first review met the same. It passes online.
- **Changed tests** are not weakened. The timing test now takes the best of three; slow code still fails.
- **New tests on the earlier code:** on phases 3 and 4 before joining (`04ff143`), 21 of 48 fail, as they should. On the other parent (`53d225f`) they cannot load, which shows nothing.
- **30 new damages:** 17 noticed ([list](raw/review-2/results/damage.txt)). I put the 13 others in together and ran all limit tests: still all passed. Three of these deserve a test:
  - the protection against a work tree set to another place
  - `forgive src/a` also forgiving `src/ab.ts`
  - settings for one folder used for all folders

## 9. Is it larger than it needs to be?

Yes, somewhat. The protections and records earn their place.

| Part | Units | Advice | Why |
|---|---:|---|---|
| New packages | 1,900 | **Keep** | Charged in 11 of 1,600 commits. Without it, replacing code by a package is free |
| Packed code, keys, signatures | 1,500 | **Drop** | Came up 0 times in 1,600 commits. Packing is more work than a file in `tests/`, which is open anyway |
| Squeezed code (`golf`) | 1,100 | **Keep until phase 7** | 4 times in 1,600 commits. Squeezing is what a limit tempts agents to do; the paid test will show it |
| Code hidden in documents, data, tests | 1,100 | **Keep** | It guards the cheapest ways. It caught YAML and `fixtures/` here |
| Rules only for phases 5 and 8 | 1,200 | **Keep phase 5, drop phase 8** | Reference runs are off and the calibration text has no caller |
| Trusted file in the repository | 400 | **Drop** | The person's own settings can already hold the same lists for each folder |

The only simpler design I am sure of is the last row. Together the drops save about 2,000 units, 5 percent.

## 10. Trial merges (not pushed)

| With | Conflicts | Full suite after resolving |
|---|---|---|
| `origin/main` | none; already contained | as above |
| `fix/search-faults` | `README.md` | 375 pass, the one folder test fails |
| `feat/check-skills` | `package.json` (`bin`), `test.yml` | 318 pass, 7 skipped, the same one fails |

All conflicts are "keep both". For `test.yml` I kept one side only, so the joined online jobs were not tried.

## Must change before merging

1. **B1:** the rule for test files, with a test and the spec's table.
2. **B2:** the sentence about merged and pulled code, in the send-back and the last line.
3. **B3:** `close` always closes and always writes its line.

## Not checked

- macOS, and other versions of git.
- The merged branches on Windows, and hostile settings on Windows apart from the planted git.
- A real power cut, network drives, a real sleeping laptop.
- Whether the hidden programs would really run; I measured sizes only.
- The trial fixes on Windows. They are sketches to show the size of the fix, not finished code.
- Real agents. The estimates in section 3 are worked out from the real sizes.
- `outside_writes`, `inline_scripts` and refusing writes: nothing calls them before phase 5.

MERGE VERDICT: NO

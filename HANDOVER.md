# Handover 2: repair of the recorder

Paused by the owner. **Unfinished state:** this branch is `feat/adapt-collector` (`9389ef9`, unchanged on origin) plus this file, `docs/adapt/raw/repair/big.mjs` and a test repair in `testkit.ts` and `repair.test.ts`. The full suite and the type check have **not** run on that repair, `damage.mjs` is only partly run on it, and the report is not written. The older `handover/recorder` has nothing more that is needed.

## The task, as given

First the message to the previous session (on branch `handover/recorder`):

> You take over an unfinished job from another session. You are on its handover branch. Read HANDOVER.md in the root of the repository first: it holds the full text of the task, what is done, and what is left. Check what it says against the code; do not trust it blindly. Then finish the task exactly as its text asks, with its rules, on the branches it names (not on the handover branch): make those branches from the state of the handover branch where that is ahead, without HANDOVER.md in them. Do not repeat work that is done. Never start claude, codex, opencode or kiro-cli with a real request; call no paid service. If an online job for macOS never got a machine, say so in the report and go on. The report docs/adapt/COLLECTOR_REPAIR.md on the branch feat/adapt-collector is committed and pushed last and alone.
> Every commit message ends with this line:
> Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>
>
> Where an older text of this task names another model in the last line of commit messages, write "Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>" instead.
>
> How this machine works. You run without a person at the keyboard: nobody answers questions, so decide yourself and say in the report what you decided. Several jobs share 4 cores and 15 GB: run a full test suite, or any other heavy command, only as `flock ~/jobs/heavy <command>` so that one runs at a time; small tests run freely. Wait for a long command in the foreground (up to an hour is allowed), or start it with `setsid nohup ... &` and look every few minutes with a foreground `sleep`; do not end your turn while something you need is still running. There is no `gh`; read online jobs from the public API without a sign-in, at most once every 4 minutes. If a command is refused, do the same step in a simpler form; never look for a way around a rule. Push with git only to the branches your job names; never force, never main, no pull request. Never open the branch labels/v1. Touch nothing outside your own folder, `/tmp` and `~/jobs/heavy`; other people's folders on this machine are not yours. No sign-in value is ever printed, copied or committed, and no personal details go into any file: the repositories are public.

Then the task itself:

> Public repository Kaide-LABS/harnessify. The branch feat/adapt-collector (head 8928622) holds a recorder that keeps, only on the person's own computer and only when switched on, what they type and what happens to it. Its review lies on the branch review/adapt-collector: docs/adapt/REVIEW_COLLECTOR.md, with scripts and docs/adapt/raw/review/repairs.patch. Read them first, then the design on the branch plan/recommender and plan/adapt-safety as far as you need it. Work only on feat/adapt-collector.
>
> 1. Reproduce and repair blockers 1 to 7, a failing test first for each. The reviewer's patch is tried; read it critically, use what is right, and look for the same kind of fault in neighbouring places. For blocker 2 the rule is: an entry is kept only if the folder it was typed in belongs to a project that is on, at that moment.
> 2. The filter for secrets and personal details: 46 of 150 made-up secrets came through although the guide does not admit it. Lower this clearly with simple rules (the plain bugs, tell-tale words in several languages, home paths in every form, addresses with a password, identity and card numbers with their check digits, health and salary words are a limit you name and do not chase). Measure with the reviewer's 150 AND with 100 new ones that you write down before changing the filter; give both figures, and how many harmless texts are damaged. When in doubt remove more. The guide states plainly what still comes through, so that the person can decide.
> 3. `off`, `status` and `forget` always work, even with a broken source, a broken settings file or a renamed project (let them take the old path). `forget everything` leaves nothing, checked by listing the folder.
> 4. Store the small facts named under "Store now" (model, effort, version, permission mode, tokens, time taken, a fingerprint of branch and commit instead of their names, time zone, fingerprint of the active instructions, whether the last answer ended with a question). No text.
> 5. The count of corrections must not mislead: let the person settle the unclear ones and use these answers, show the range and how many are unclear before any single figure, and say that polite corrections and other languages are mostly missed. Do not tune rules to the reviewer's 80 turns.
> 6. The six missing tests under "Damages", and the 800 MB case on a busy machine: it must get on a little each time and never start over for ever.
>
> Then the full suite, the type check, ten new damages of your own that the tests must notice, and the Windows test that failed online: 20 fresh online runs or the reviewer's way of repeating it, with the count in the report. Everything stays off by default; no network code. Do not join other branches.
>
> Rules: no pull request, no merge, no force-push. No paid call and not this session's own sign-in; fake or made-up records only, never real session records of this machine, none committed. Made-up secrets only, in a form that no scanner takes for real ones. No personal names, addresses or private details. Do not open the branch labels/v1. Simple code, no new dependency.
>
> Report: docs/adapt/COLLECTOR_REPAIR.md, at most one page of short plain English. Commit and push it LAST and alone after the online jobs of the last code commit are green, because its arrival signals that the job is done.
>
> End every commit message with:
> Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

(The last line is replaced by the Sonnet line above, as the newer message says.)

## Done

All in `9389ef9`, in `src/adapt/collect/` unless said otherwise. I read the diffs of `store`, `core`, `claude`, `hook` and `sources/`: they match what is claimed. I did not reread `cli.ts`, `filter.ts` and `transcript.ts` closely.

- Blockers 1 to 7, tests in `repair.test.ts` (29). 1: a lock carries its holder's mark, a dead holder's is free at once, a silent one's after 60 s. 2: each entry is checked by its own folder; another repository or submodule inside is another project, a worktree is not. 3, 4, 6: `forget`/`off` wait for the lock and remove half-written copies, damaged lines and file names; a running `count` stops. 5: names must look like names. 7: guide `docs/adapt/USE.md` rewritten, `ask` answers filtered and deleted after a year.
- `off`, `status`, `forget` work with broken sources, broken or missing settings, renamed projects.
- Small facts: events `action.turn` and `session.setup`. Count: range and unclear first, `adapt count --settle`, "no" after a question is unclear. The six missing tests; reading in steps.

New on this branch only:

- `docs/adapt/raw/repair/big.mjs`: the 800 MB measurement.
- Repair of a flaky test, "switched off, or forgotten, while a hook waits for its turn". It failed with "it waits" in 3 of 6 rounds of two copies side by side. The fault was in the test, not the collector: the hook stands at the lock for 1 s only, and `spawnSync` in concurrent tests of the same process hid that second from the async poll. Now `testkit.ts` looks synchronously (`seenWaiting()` replaces `waits()`), and `later()` gives the hook its input from a file.

## Tested (2026-12-25, this machine, Linux, Node 22.24.0)

On `9389ef9` + `big.mjs`, **before** the test repair:

- Full suite: 378 tests, 374 pass, 0 fail, 4 skipped.
- Type check: clean (TypeScript 6.0.3, in a copy under `/tmp`).
- Reviewer's 150 secrets: 27 through (20 of 25 of kinds the guide admits, 7 of 125 others).
- My 100: 10 through (2 of contacts and places, 8 of 8 health/pay/people). 155 harmless: 2 changed.
- Reviewer's 80 turns: 19 per 100, range 10 to 58 (54 by label), agreement 74 of 100 where clear.
- Full `damage.mjs`: all damages "noticed", but **not valid**: the control (nothing changed) of `repair` failed through the flaky test. In particular "no limit on the size of the record" was credited to that test.

**After** the test repair:

- `repair.test.ts`: 12 of 12 runs passed (6 rounds, two side by side).
- `damage.mjs`: cut off by the session ending. 40 of 51 damages run and all 40 noticed; all 7 controls NOT SEEN, as they should be. 11 not run: hook reads on when time is up; stored although switched off meanwhile; tokens counted per part; count ignores the person's decision; account number check digits; forgotten while a hook waited; switched off while a hook waited; any file named by a hook is read; cut file never read again; no limit on the record size; session paths kept for ever.

Online, on `9389ef9`: run 51775565078 (unit tests, all jobs) success; run 51775565259 (20 fresh Windows machines) success, 20 of 20. The four jobs the first handover saw running are thereby green. No job ran for macOS; the workflows name none.

Earlier session's figures, **not rechecked**: before-figures 71 (150) and 54 (100); a helper's 100 blind secrets 30 before, 9 after, 1 after repairs; helper's 150 harmless 21 changed (set not committed: some keys look real to a scanner); Claude Code 2.1.358 on Linux without network 5 of 5; 800 MB on a quiet machine: two hooks, 2.0 s and 0.6 s.

**Not tested:** suite and type check after the test repair; the repair on Windows; 800 MB on a busy machine (no result yet).

## Left, in order

1. Put the work on the real branch, without this file:
   ```
   git fetch origin
   git checkout -B feat/adapt-collector origin/feat/adapt-collector
   git checkout origin/handover/recorder-2 -- docs/adapt/raw/repair/big.mjs src/adapt/collect/testkit.ts src/adapt/collect/repair.test.ts
   ```
2. Suite: `flock ~/jobs/heavy node --no-warnings --test "src/**/*.test.ts"` (about 15 min or less).
3. Type check, outside the repository:
   ```
   D=$(mktemp -d); cp -r src package.json "$D"/; cd "$D"
   npm install --no-save --no-package-lock typescript@6.0.3 @types/node@22 && npx tsc -p src/adapt/collect
   ```
4. Commit the test repair and `big.mjs`.
5. Damages, about 25 min. Start detached; a foreground run died with the session:
   ```
   setsid nohup flock ~/jobs/heavy sh -c 'node docs/adapt/raw/damage.mjs > /tmp/damage.txt 2>&1; echo "exit $?" >> /tmp/damage.txt' >/dev/null 2>&1 &
   ```
   All 7 controls must say NOT SEEN, all others "noticed". Look at which test noticed: only the first failing one is named. Then copy to `docs/adapt/raw/damage.txt` (still the old list), without the `exit` line, and commit.
6. Busy machine: `flock ~/jobs/heavy node --no-warnings docs/adapt/raw/repair/big.mjs 12`. Each hook must end in time, get further, and the last prompt must arrive (`first,last`).
7. `git push origin feat/adapt-collector`. Wait for green online jobs: `curl -s "https://api.github.com/repos/Kaide-LABS/harnessify/actions/runs?head_sha=$(git rev-parse HEAD)"`, at most once every 4 minutes. The 20-machine workflow runs only when its own file changes; its subject (`claude.test.ts`) is unchanged since the 20 of 20.
8. Write `docs/adapt/COLLECTOR_REPAIR.md` (one page), commit it alone, push last. Say what was decided, the flaky test, and that the 9 of the helper's set is the only blind figure.

Rerunning the reviewer's measurements (temporary files, remove after):
```
mkdir -p docs/adapt/raw/review
for f in secrets.mjs count80.mjs turns.txt; do git show origin/review/adapt-collector:docs/adapt/raw/review/$f > docs/adapt/raw/review/$f; done
node --no-warnings docs/adapt/raw/review/secrets.mjs; node --no-warnings docs/adapt/raw/review/count80.mjs; node --no-warnings docs/adapt/raw/repair/secrets100.mjs
rm -r docs/adapt/raw/review
```

## Found out

- Claude Code 2.1.358 writes model, effort, version, permission mode, tokens, branch and time of each turn into its session file. After `/cd` it moves that file to the other project's folder, while `CLAUDE_PROJECT_DIR` keeps naming the first project.
- A killed hook can leave an event written twice. It has one number and counts once: tests compare by number.
- Being switched off while a hook waits is guarded in two places, so damaging one alone does no harm; `damage.mjs` removes both.
- Trap: blocking the event loop in a test also blocks an async child's stdin from being closed. My first repair (a synchronous poll alone) failed 12 of 12 for that reason.
- Trap: `damage.mjs` prints in order of completion, and a flaky test makes "noticed" meaningless. Read the controls first.
- Still open by nature, and said in the guide: names, health, pay, street addresses, passwords without a telling word, short pastes that look typed.
- Pushing any branch starts `test.yml` online.

## Files under /tmp

Still useful ones are copied to `~/jobs/t-recorder/keep/`:

- `damage-partial.txt`: the cut-off damage run after the test repair.
- `flaky-repair.sh`: runs `repair.test.ts` 6 rounds, two side by side (it starts with a `cd` into the repository).
- `suite-before-test-fix.log`: the 374-pass suite run.

The rest (`/tmp/trec_*`: run list, test logs, type-check copy) is not needed. No process of this job is left running.

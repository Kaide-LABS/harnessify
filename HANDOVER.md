# Handover: repair of the recorder

Work stopped at the owner's request. All code is on `feat/adapt-collector`, pushed at `9389ef9`. This branch, `handover/recorder`, is that commit plus this file and `docs/adapt/raw/repair/big.mjs`.

## The task, in full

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

The later message that ended the work asked for this file, all work committed, and a push to `handover/recorder`.

## Done

- **Blockers 1 to 7:** reproduced on the old code by failing tests, then repaired. Tests: `src/adapt/collect/repair.test.ts` (29).
  - 1: a lock carries its holder's mark; a dead holder's lock is free at once, a silent one's after 60 s.
  - 2: every entry is checked by its own folder. A repository or submodule inside a project is another project; a worktree inside it is not. A home folder in git no longer switches everything on.
  - 3, 4, 6: `forget` and `off` wait for the project's lock, and also remove half-written copies, damaged lines and names of files. A running `count` stops when the project is switched off.
  - 5: names must look like names, and are kept only if the call went through or the tool is Claude Code's own.
  - 7: guide (`docs/adapt/USE.md`) rewritten; answers to `ask` go through the filter first and are deleted after a year.
- **`off`, `status`, `forget`** work with broken sources, broken or missing settings, and the old path of a renamed project.
- **Small facts:** new events `action.turn` and `session.setup`.
- **Count:** range and unclear ones first; new `adapt count --settle`; "no" after a question by Claude is unclear.
- **The six missing tests,** and reading in steps for huge files.

## Measurements

| Made-up secrets that came through | Before | Now |
|---|---:|---:|
| Reviewer's 150 | 71 | 27 (7 of a kind the old guide did not admit; was 46) |
| My 100, committed before the filter was changed | 54 | 10 |
| 100 by a helper that had not seen the filter | 30 | 9; 1 after I repaired gaps it showed |

- Only the 9 is a blind figure: I had seen what came through of the first two sets when I wrote the rules.
- Harmless prompts changed: 7, now 2, of my 155; 20, then 23, now 21, of the helper's 150. The helper's set is not committed, because some of its keys look real to a scanner.
- **800 MB file, quiet machine:** two hooks, 2.0 s and 0.6 s. The run beside 12 busy programs was stopped before it gave a result. A test with a slowed-down 100 MB file passes.
- **Reviewer's 80 turns:** still 19 per 100, range 10 to 58, against 54 by label.

## Checks

- **Windows test, fresh machines:** 20 of 20 passed (run 51775565259, commit `9389ef9`).
- **Other online jobs of `9389ef9`** (run 51775565078), when last looked at: 10 green, none failed, 4 still running: `test`, `search-windows`, `collect-windows (repair)`, `collect-claude-code (ubuntu-latest)`.
- **Here:** type check clean; search tests 274 of 274; `repair.test.ts` 29 of 29, three times side by side. The last run of all collector tests together was before the last small changes to filter, waits and test kit; it had one failure, the guide not naming the new fields, which was then written. The other collector test files passed one by one on the committed code, as controls of the damage script.
- **Claude Code 2.1.358 itself, on Linux without a network:** 5 of 5, before those last changes.
- **Damages** (`docs/adapt/raw/damage.mjs`, 11 new ones and the six of the review): each was noticed in its latest run, but in several partial runs. The full run on the final code was stopped after the controls. `docs/adapt/raw/damage.txt` is still the old list.

## Left

1. See the four running jobs end.
2. Run `damage.mjs` in full and renew `damage.txt`.
3. Run `big.mjs 12` for the busy machine.
4. Write `docs/adapt/COLLECTOR_REPAIR.md`, one page, on `feat/adapt-collector`.

## Found out

- Claude Code 2.1.358 writes model, effort, version, permission mode, tokens, branch and time of each turn into its session file. After `/cd` it moves that file to the other project's folder, while `CLAUDE_PROJECT_DIR` keeps naming the first project.
- A killed hook can leave an event written twice. It has one number and counts once, so tests have to compare by number.
- Being switched off while a hook waits is guarded in two places, so a damage to one alone does no harm; the damage script removes both.
- Still open by nature: names, health, pay, street addresses, passwords without a telling word, and short pastes that look typed. The guide says so.

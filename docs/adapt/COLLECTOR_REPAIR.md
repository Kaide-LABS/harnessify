# Collector: the repair

Code `6defb34`. Everything is still off by default, and there is no network code and no new dependency. Guide: [USE.md](USE.md).

## Done

- **Blockers 1 to 7 are repaired,** and the same kind of fault next to them. Of the 29 tests in `repair.test.ts`, 27 fail on the old code (not each checked for why); the other 2 guard what already worked.
- **`off`, `status` and `forget`** work with a broken source, broken settings or a renamed project (give the old path). `forget everything` looks into the folder afterwards.
- **Small facts** of each turn and session are stored, without text.
- **The count** shows the range and the unclear answers first; `count --settle` lets the person decide them.
- **The six missing tests** are there.

## Secrets that came through word for word

| Made-up set | Before | Now |
|---|---:|---:|
| 150 of the reviewer | 71 | 27 (20 of them of kinds the guide names) |
| 100 written before the filter was changed | 54 | 10 (8 health, pay, people) |
| 100 by a helper who had not seen the filter | 30 | 9 |

Only the 9 is a blind figure: after further repairs that set gave 1. Harmless texts changed: 2 of 155, but **21 of 150** of the helper's tricky ones. The helper's figures were not rechecked, and that set is not committed. Health, pay, names, streets and passwords without a telling word still come through.

## Checks

- **Suite:** 378 tests, 374 pass, 0 fail, 4 skipped. **Type check:** clean.
- **Damages:** 51 deliberate ones, all noticed; 7 runs with nothing changed, all quiet ([damage.txt](raw/damage.txt)).
- **800 MB session file, 12 busy programs on 4 cores:** 13 hooks of at most 2.05 s; each got further, and the last prompt arrived.
- **The reviewer's 80 turns:** the rules say 19 per 100, range 10 to 58; by label 54. Not tuned to them.
- **Online:** all 14 jobs green on `6defb34`, Linux and Windows. No macOS job: the workflows name none.
- **The Windows test that failed:** 20 of 20 fresh machines, on `9389ef9`. Since then only a test helper, one test, a measuring script and the damage list changed.

## Found on the way

A new test, "switched off while a hook waits", failed on a busy machine: the test could miss the one second in which the hook waits. The test was repaired, not the collector. An earlier damage run that relied on it was thrown away and repeated.

## Decided without asking

- A home folder that is in git as a whole is not one project; a git worktree inside a project belongs to it.
- When in doubt the filter removes more; long numbers, commit numbers and `~/` paths are often lost.
- Health and pay words are not chased, as the task said.

**Still so:** polite corrections and other languages are mostly missed, so do not compare counts before settling the unclear ones.

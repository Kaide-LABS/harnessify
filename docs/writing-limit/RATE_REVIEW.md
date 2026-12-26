# Writing limit: review of the repair of rate and refusals

Reviewed: `origin/fix/writing-limit-rate` at `2c1ffff`, against `main`.

## Blockers

None by the job's definition (lost work, leak, project code run, wrong result nobody would notice, red test). A refusal writes nothing, I found no loop, and with the limit off nothing happens. **The stop before a write is much weaker, though.** The person learns of it only at the end of the job.

## Fix later, the first two before any paid test (all CONFIRMED unless marked)

1. **Three small writes switch the stop off.** Plan 200 lines (line 2,000 units), write 1,950, then 700, 5 and 5 more. Each passes with "cut". A write of 100,000 units then goes in without a word; `main` refuses it. The cut's own advice can do this: two small helper files added while cutting used up the last two. The job is still sent back once at the end.
2. **One repeat gets any size in.** A 100,000-unit write with no plan is refused; plan 200 lines, send it again: it goes in, 50 times the line. `main` refuses. The same holds after a size refusal, also with other, smaller content under the same name. RATE_FIX.md's "Further additions are still refused" holds for one more refusal, then writes pass.
3. **The rate counts other people's code** in `external/`, `deps/`, `Pods/`, `3rdparty/`, `bower_components/` or a committed `dist/`: own code at 9 units a line measured 25. Large data tables in `.ts` files gave 30. Both loosen the limit, never past 3 times.
4. **Large projects are sampled from the front of the alphabet.** Sampling stops at 20,000 lines. Constructed case: 29 measured, the whole project is about 15.
5. **The language goes by file count.** 12 two-line `.js` files beat 10 Python files of 100 lines at 21: rate 9, so fair work is refused sooner.
6. **The model can push the rate up.** Dense files written by a command in one job raised the next job from 10 to 30. No new prompt was needed, only a `Write` after the job closed. RATE_FIX.md names the threefold bound.
7. **A job open during the update is not sent back.** Its record lacks `margin` and `cut_up_to`, so the end check compares with "not a number". `main` sends it back; the branch only says it is over.
8. Unplanned writes now pass up to 1.25 times `plan_above` (about 187 lines); USE.md says 150.
9. SUSPECTED: if taking the rate runs out of time, it is 10 with no note. Scala, Dart, Lua and Elixir always get 10.

## Checked

- `npm test`: `tests 740`, `pass 709`, `fail 0`, `cancelled 0`, `skipped 31`.
- Type check (TypeScript 6.0.3, as online): exit 0.
- Stand-in model in Claude Code **2.1.356** (not 2.1.358): `tests 20`, `pass 19`, `fail 1`. The failure is the version number in one expected line; `main` fails the same way.
- Online "unit tests" runs on `e2297a5` and `2c1ffff`: success.
- Rate: empty and one-file projects give 10; 14 file endings and Windows line ends measure right (21); long lines are capped. Folder without git has a rate (tests).
- Time of the first prompt: 374 ms (7,000 files), 464 ms (30,000), 501 ms (150 large files, no git).
- Off: no output, no records, a 100,000-unit write passes. git's fsmonitor stays off for the new listing.
- Counting, findings and file classes are unchanged, so the earlier ways of hiding code are as they were.

## Not checked

- Windows and macOS by hand; no real model.
- The report's replays, cheating replays, merge replay and 15 deliberate faults were not run again.
- The starting values per language against real projects.
- Whether the change saves money.

MERGE VERDICT: YES

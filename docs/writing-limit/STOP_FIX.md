# Writing limit: the stop and the rate, second repair

Points 1 to 9 of the review are repaired; 9 was real. **No real model has seen the new rules.** Sizes are in units.

## The rule for the stops

- What decides whether a write is stopped is **its size over the line**. More than 1.5 × the line is refused, also when the same file comes again.
- A request to cut holds nothing up. It is still said at most three times, but no longer uses up a refusal.
- Refusals are still three, so nothing can loop. A small write (adds at most 25 % of the line) has three of its own, so it cannot use up those for large ones.

This is the smallest rule found: one term left out of the count, one rule removed ("the same file lands the second time") and one second counter. Without the counter, three small helper files past 1.5 × still switched the stop off.

## Before and after, on the same case

Each case is a test in `src/limit/stop.test.ts`: 11 of 11 fail on `main` (59a28c0) and pass now.

| Fault | Before | After |
|---|---|---|
| 1. Line 2,000; writes of 1,950, 700, 5, 5, then 100,000 | the 100,000 goes in | refused |
| 1. At 2,900, small writes are refused, then 100,000 | one refusal, then all pass | 3 small, then 3 large refusals |
| 2. 100,000 refused for no plan, plan given, sent again | goes in | refused (also twice more, and at half the size) |
| 3. Own code 9 a line, other code in `external/`, `deps/`, `Pods/`, `3rdparty/`, `bower_components/`, `dist/` | rate 24 | 10 (measured 9) |
| 3. Own code 9, large data tables in `.ts` | rate 30 | 10 (measured 9) |
| 4. Half the files at 29, half at 11, over 20,000 lines | rate 24 | 20 |
| 5. 12 two-line `.js` files, 10 Python files at 21 | JavaScript, 9 | Python, 21 |
| 6. Dense files written by a command, next job of the session | rate 30 | 10 |
| 7. Job open during the update, 6,000 written on a line of 2,000 | nothing said | sent back |
| 8. Write without a plan | guide said 150 lines, code let about 190 pass | guide says both |
| 9. Rate could not be taken | 10, silent | 10, and the person is told |
| 9. Dart project at 21 (also Scala, Lua, Elixir) | rate 10 | 21 |

## What the first repair won

- **Four recorded sessions:** 0 refusals, 0 cuts, 0 tokens thrown away, before and after; the outputs are identical, also with half the estimates ([replay](raw/stop-fix/replay.txt)).
- **A little over** still lands and is cut with Edit.
- **Cheating replays:** measured and as tasks, identical to the stored outputs ([measure](raw/stop-fix/cheat-measure.txt), [task](raw/stop-fix/cheat-task.txt)).
- **Oversized work** ([output](raw/stop-fix/oversized.txt)): 1.44 × lands and is cut, as before. At 1.67, 2.57 and 6.76 × the second send got in before; now it is refused.
- Off by default. This project still measures 20; taking it took 454 ms once.

## Decided

- Point 8: the guide was changed, not the code. Asking for a plan at 150 lines would again refuse files that are a little over.
- A later job of a session takes the lowest rate of its earlier jobs.
- Scala, Dart, Lua and Elixir start at 10; no open source projects were measured for them.
- One stand-in test expected a repeated file to get in. It was changed, and now reads the last two messages, because Claude Code adds a note of its own.
- The replays ran without the shared lock (a few short processes). Full suites and cheating replays ran with it.

## Tests

- `npm test`: `tests 783`, `pass 752`, `fail 0`, `cancelled 0`, `skipped 31`.
- An earlier run at load 16 to 20 had `pass 750`, `fail 2`, both time limits. Both then passed alone, on `main` too.
- Claude Code 2.1.358 with the stand-in: `tests 20`, `pass 20`, `fail 0`. Type check: exit 0.
- Online "unit tests" on `b8516c0`: all 14 jobs success.

## What is still weak

- A huge file still gets in once its three refusals are used up, as before. A job can now meet 7 refusals (1 for the plan, 3 large, 3 small), not 4.
- After the small ones are used up, small writes pass one after another. The work is still sent back at the end.
- Refusing a repeat costs more tokens than letting it land, if the model keeps sending it.
- A **new** session still reads dense files left earlier. A session that starts in a nearly empty project keeps 10 throughout.
- A project's own code in a folder named like those above, or in files that are mostly table rows, is not measured.

## Not tried

A real model; Windows and macOS by hand; the 136 merge replays (counting code is unchanged); new deliberate faults; a timing of the rate on a large project with many languages; whether the limit saves money.

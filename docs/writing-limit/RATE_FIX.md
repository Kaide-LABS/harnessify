# Writing limit: the rate and the refusals, repaired

Both faults are repaired. **No real model has seen the new rules.** Token numbers are estimates: characters of a call divided by the characters per output token of that session (2.1 to 3.8).

## The faults, from the four hand sessions

Product files ran at **19 to 32 units a line** (mostly 22 to 27), not 10; one packed rewrite ran at 47. Each refusal threw away the whole file. ([per file](raw/rate-fix/sessions.txt))

| Session | Refusals | Output tokens thrown away | What the model did next |
|---|---:|---:|---|
| small | 0 | 0 | |
| under | 1 | 2,200 (9 %) | turned to a script for its other edits |
| big | 3 (one asked for a plan) | 7,400 (32 %) | wrote the whole file twice more, the last time packed into half the lines |
| bigbudget | 3 | 5,500 (23 %) | wrote the whole file twice more; a small edit was refused too |

## Decided

**Rate.** Taken by code from the project's product files of its main language, without tests, vendored, generated or packed files or comment lines. A line counts 60 units at most. Under 5 files or 500 lines, the starting value holds. A project can never go below it or above three times it. This project measures 20.

**Fixed when the job starts,** so dense code written in the job cannot raise it. Dense code left by earlier jobs can, up to the threefold bound. Sizes meant as lines (150 lines without a plan, the ceilings) follow the rate. It costs 0.2 to 0.4 s once per job (400 to 7,000 files).

**Starting values** are the upper quartile of 3 to 7 open source projects each, rounded up ([numbers](raw/rate-fix/languages.txt)): TypeScript 10, JavaScript 9, Python 10, Go 8, Rust 9, Java 9, C 9, C++ 10, C# 8, Ruby 8, PHP 8, Kotlin 8, Swift 9, shell 11. **Typical open source code is about 7 to 10, so the old 10 was not far off there. This project is unusually dense.**

**Above the line:**

| Size | What happens |
|---|---|
| up to 1.25 × | goes through, said once |
| up to 1.5 × | goes through; asked to cut that much with Edit |
| above | refused, with the lines that are over and the room left |
| the same file again, no larger | goes through, asked to cut |

Refusals and requests to cut together are at most three, as refusals were. The plan reply now says, before any large write, to decide what to leave out first.

- **Why 1.25:** the sessions mostly wrote 1.2 to 1.35 times the project's units a line, and samples of 500 lines are within about 18 % of their project.
- **Why land, then cut:** for a file of F tokens that is r times the line, refusing costs F + F/r. Landing costs F plus the edits, F(1 − 1/r) once or twice. Landing is cheaper up to r = 1.5 to 2. At r = 1.3 and F = 2,700: 4,800 tokens against 3,300 to 3,900.

## Before and after

Replay of the recorded writes through the hook ([output](raw/rate-fix/replay.txt)). Where a write now passes, the rewrites that followed its refusal are left out; that is an assumption about the model.

| Session | Refusals | Wrongly refused | Tokens thrown away |
|---|---|---|---|
| small | 0 → 0 | 0 → 0 | 0 → 0 |
| under | 1 → 0 | 1 → 0 | 2,200 → 0 |
| big | 3 → 0 | 3 → 0 | 7,400 → 0 |
| bigbudget | 3 → 0 | 3 → 0 | 5,500 → 0 |

All four jobs are under 150 lines as this project writes them. The limit now leaves them alone, **so it also saves nothing on them.**

**Oversized work** (300 lines planned, one file written; [output](raw/rate-fix/oversized.txt)):

| Times the line | First write | Same file again | At the end |
|---:|---|---|---|
| 1.44 | in, cut asked | | sent back |
| 1.67, 2.57, 6.76 | refused | in, cut asked | sent back |

**This is weaker than before in one way:** a model that sends the same huge file twice gets it in, where it needed four tries. Further additions are still refused and the work is sent back.

**Earlier replays:** the cheating cases give the same output as before, measured and as tasks ([measure](raw/rate-fix/cheat-measure.txt), [task](raw/rate-fix/cheat-task.txt)). 136 replayed merges of four projects still count 0 ([output](raw/rate-fix/merges.txt)).

## Tests

- `npm test`: `tests 740`, `pass 709`, `fail 0`, `skipped 31`. Type check: no errors.
- In Claude Code 2.1.358 with a stand-in for the model: `tests 20`, `pass 20`, `fail 0`.
- Online jobs on `e2297a5`: success.
- 15 deliberate faults, 0 not noticed ([list](raw/rate-fix/damage.txt)).
- Older tests of refusal right above the line now set `margin` and `cut_up_to` to 0.

It stays off by default. New settings: `margin`, `cut_up_to`.

## What a real test must still show

- That the model cuts with Edit when asked, and does not write the file again.
- That the edits cost what is assumed above.
- That it estimates in lines of the project's density. The sessions had a cap on cost and ended early.
- What it does in a project of ordinary density. All four sessions were in this one.
- That the limit saves money at all. Nothing here shows it.

Also open: a project with two languages of different density gets the rate of the one with more files.

# `hfy cost`: where the money goes

It reads Claude Code's own session records and says what was paid for, and what a few changes would have saved, as sums on paper. It calls no model, sends nothing, and writes no file. The only thing it prints is numbers, random labels for projects and public model names: no prompts, answers, code, file names, project names or paths.

## Run it on your own computer (Windows)

You need [Node](https://nodejs.org) 22 or newer (any 22) and git. Nothing is installed and there is no `npm install`. In PowerShell:

```powershell
git clone --branch feat/hfy-cost https://github.com/Kaide-LABS/harnessify.git
cd harnessify
node src\cost\run.js --all
```

`--all` reads every project under `%USERPROFILE%\.claude\projects` (or `CLAUDE_CONFIG_DIR`). The same as a file of numbers:

```powershell
node src\cost\run.js --all --json | Out-File -Encoding utf8 cost.json
```

On macOS or Linux use `/` instead of `\`. On Node 22.18 or newer, `node src/cli.ts cost --all` (this is `hfy cost`) does the same.

## Options

| Option | Meaning |
|---|---|
| `--all` | all projects |
| `--records DIR` | a folder of records; without it, the records of the project you are in |
| `--since 2026-12-01` | only requests from that day on |
| `--replay restart\|easy\|explore` | print only that one of the replays R1 to R3 |
| `--prices FILE` | your own price file, in the shape of `src/cost/prices.json` (with or without a byte-order mark) |
| `--watch` | once a minute, say whether the running conversation should be replaced (rules R1 to R4) |
| `--json` | every figure, per model, per session and per pause |

Exit code 0: done. 1: no readable record, or more than 1 line in 100 could not be read. 2: wrong options.

## Before you believe the figures

- **Check against the earlier look (replay R0).** The specification found 45% storing, 38% reading again, 17% writing, $1,041 over 372 files. Run over the same records, storing (the four "saving" lines and "text sent without saving"), reading and writing should be within 1 point, the total within 1%. This has not been done: the records are yours and were not used to build this.
- **Prices** are list prices dated in `src/cost/prices.json`, for Opus 5.6 to 4.5, Sonnet 5.6 to 4.6, Haiku 5.5 and 4.5, and Fable and Mythos as named in that file. Any other model (also a retired one) is listed as not counted. To count it, copy the file, add the model with prices you have checked, and pass `--prices`.
- A subscription is not billed by these prices.

## What is guessed

All savings are paper sums with assumptions, printed beside them. Where a figure depends on something that records cannot show, two or three figures are printed; the targets are judged by the lower one. In particular:

- Records do not say how long the thinking was: what is left of the written tokens after code and notes (4 characters to a token) is counted as thinking and unseen.
- "Job", "nothing left uncommitted" and "easy" are read from your messages, file changes, `git commit` and test commands. The check command of a job is not run. "Easy" judges your words only, not what was then changed.
- R2 and R3 are what those steps and jobs cost, not what would be saved.
- A restart with a short note: printed both with a note the model writes (it reads the old conversation once more) and with a note that costs nothing.
- Staying on one model: a range. Another model would have written other amounts.
- A helper does not remove a break: the main conversation is still stored again after waiting.
- Pictures are counted by their size in pixels (the provider's rule for Claude 4.7 and later), 1,600 tokens if it cannot be read. A PDF is 1,500 tokens for each page that can be seen in the file, at least one: the least it can be, so the real figure may be two to three times that.
- If more than 5% of all tokens are on models without a price, no shares are printed and no target is judged.
- The bad, likely and good cases of the helper, the code typing and the pauses are chosen numbers, not measurements. Equal quality is assumed everywhere.
- Claude Code's record format is not documented. It is read as described in [COST_RULES.md](COST_RULES.md); unknown fields are ignored.

## Checks

The tests need Node 22.18 or newer. The comparison needs Python 3; without it, that one test is skipped.

```
npm test                                   # includes the tests of hfy cost and the comparison with Python
node bench/cost_damage.mjs                 # deliberate damages; each must be noticed
python3 bench/cost_check.py DIR            # the same figures, computed a second way
python3 bench/cost_check.py DIR --compare cost.json   # prints each figure that differs from the --json output
```

# review/savings

Arithmetic behind `docs/SAVINGS_ESTIMATE.md`. No model is called and nothing outside this folder is read.

    node review/savings/estimate.mjs > review/savings/raw/numbers.txt

- `estimate.mjs`: the Phase 0b table, the checks on it, the session cost model, and every table in the report.
- `raw/numbers.txt`: its output, as used in the report.

The measured inputs are the `DATA` table and the `SEARCH` figures at the top of the script. Every other input is
marked `GUESS` where it is set. Change a guess there and run again.

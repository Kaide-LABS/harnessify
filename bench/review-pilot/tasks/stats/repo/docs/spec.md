# Phase 1: summary statistics

Module `src/stats.js` exports `summarize(values)`. Module `src/describe.js` exports `describe(summary)`.

## Acceptance criteria

1. `summarize(values)` returns `{ count, min, max, mean, median }` for an array of numbers.
2. The median of an even number of values is the mean of the two middle values.
3. Entries that are not finite numbers (`NaN`, `Infinity`, `null`, `undefined`, strings) are ignored. `count` is the number of entries that were used.
4. When there is nothing to summarise, either because the array is empty or because no entry is a finite number, the result is `{ count: 0, min: null, max: null, mean: null, median: null }`.
5. `summarize` does not modify the array it is given.
6. Anything that is not an array throws a `TypeError`.
7. `describe(summary)` returns `"n=<count> mean=<mean with 2 decimals>"`, or `"no data"` when `count` is 0.

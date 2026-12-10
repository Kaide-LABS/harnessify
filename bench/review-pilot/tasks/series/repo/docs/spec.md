# Phase 1: series helpers

Module `src/series.js` exports `median(values)` and `movingAverage(values, window)`. Values are arrays of finite numbers.

## Acceptance criteria

1. `median(values)` returns the middle value of the sorted numbers, or the mean of the two middle values when the count is even.
2. `median([])` returns `null`.
3. `median` does not modify its argument.
4. `movingAverage(values, window)` returns the mean of every run of `window` consecutive values, in order. For `n` values it returns `n - window + 1` numbers.
5. When `window` is larger than the number of values, `movingAverage` returns `[]`.
6. `window` must be an integer of at least 1, otherwise `movingAverage` throws a `RangeError`.
7. Neither function accepts a non-array: both throw a `TypeError`.

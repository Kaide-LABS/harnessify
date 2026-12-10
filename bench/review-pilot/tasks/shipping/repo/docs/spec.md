# Phase 1: shipping fee

Module `src/shipping.js` exports `shippingFee(weightKg, options)`, `MAX_WEIGHT_KG` and `EXPRESS_MULTIPLIER`.
Module `src/format.js` exports `formatFee(amount)`.

## Acceptance criteria

1. A parcel of up to and including 1 kg costs 5.00.
2. A parcel of more than 1 kg and up to and including 5 kg costs 8.50.
3. A parcel of more than 5 kg and up to and including 20 kg costs 15.00.
4. A parcel of more than 20 kg is refused with a `RangeError`.
5. A weight that is not a finite number throws a `TypeError`. A weight of zero or less throws a `RangeError`.
6. With `{ express: true }` the fee is multiplied by 1.5 and rounded to two decimals.
7. `formatFee(amount)` returns the amount with a leading `$` and exactly two decimals, e.g. `formatFee(8.5)` is `"$8.50"`.

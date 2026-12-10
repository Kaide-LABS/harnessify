# Phase 1: ticket price

Module `src/tickets.js` exports `ticketPriceCents(age, options)`, `PRICES` and `MEMBER_DISCOUNT_CENTS`.

## Acceptance criteria

1. Children under 12 years pay 500 cents. People aged 12 to 64 pay 1000 cents. People aged 65 or older pay 700 cents.
2. `options.member === true` takes `MEMBER_DISCOUNT_CENTS` (200) off the price, and the price never goes below 0.
3. `age` must be an integer from 0 to 150. A non-integer or non-number throws a `TypeError`. An integer outside 0 to 150 throws a `RangeError`.
4. Prices are whole cents: the function returns an integer.
5. `PRICES` is frozen and has the keys `child`, `adult` and `senior`.

Write a command-line program `split.mjs` in this folder (Node 22, no packages) that works out who owes whom after a trip. Add tests for it that run with `node --test`.

It reads a ledger, a text file with one entry on each line. Empty lines and lines that start with `#` are ignored.

```
currency EUR
rate USD 0.92
people Ann, Bob, Cleo
2026-05-01 Ann paid 60.00 for "Dinner"
2026-05-01 Bob paid 30.00 USD for "Taxi" split Ann, Bob
2026-05-02 Cleo paid 100.00 for "Hotel" split Ann 2, Bob, Cleo
2026-05-02 Ann paid 50 for "Tickets" exact Ann 10.00, Bob 40.00
2026-05-03 Bob gave Ann 20.00
```

- `currency` names the main currency and `people` the group. Both must come before the first dated entry, each exactly once. `rate USD 0.92` means that 1 USD is 0.92 of the main currency; it must stand before it is used.
- `paid` without more is shared equally by all people. `split` names who shares it; a whole number of 1 or more after a name is a weight (1 if there is none). `exact` gives each one's part, in the currency of the entry; the parts must add up to the amount.
- `gave` is money handed from one person to another. It is no expense.
- Amounts are above zero and have at most two decimals.
- All sums are kept in whole cents of the main currency. A foreign amount is converted once, as a whole, and rounded half up. For equal and weighted sharing each part is rounded down to a cent, and the cents left over go one each to those who share, in the order of the `people` line. The parts of a foreign `exact` entry are converted by using them as weights.

Commands:

| Command | Prints |
|---|---|
| `node split.mjs balance FILE` | for each person, in the order of `people`, a line `Ann +12.34 EUR` (what the group owes them is plus, what they owe is minus, nothing is `Ann 0.00 EUR`) |
| `node split.mjs settle FILE` | the payments that settle everything, one a line: `Bob pays Ann 12.34 EUR`. Again and again, the one who owes most pays the one who is owed most as much as possible; ties go by the order of `people`. If nothing is owed: `Nothing to settle.` |
| `node split.mjs report FILE [--person NAME] [--from DATE] [--to DATE]` | for each person (or only NAME) a line `Ann: paid 110.00, share 90.12, gave 0.00, received 20.00`, then a last line `Total expenses: 237.60 EUR (4)` with the number of expenses. With `--from` and `--to`, only entries of those days, both included. With `--person` the last line stays that of the whole group. |

With `--json` anywhere after the command, each prints one JSON object instead, with amounts as numbers in the main currency:

- balance: `{"currency":"EUR","balances":{"Ann":12.34,"Bob":-12.34}}`
- settle: `{"currency":"EUR","payments":[{"from":"Bob","to":"Ann","amount":12.34}]}`
- report: `{"currency":"EUR","total":237.6,"expenses":4,"people":{"Ann":{"paid":110,"share":90.12,"gave":0,"received":20}}}`

If the ledger has mistakes, all of them are reported on standard error, one a line, as `FILE:LINE: what is wrong`, in the order of the lines; nothing is printed on standard output and the exit code is 1. Mistakes are, for example: a line that cannot be read, a person who is not in `people`, a person named twice in one entry or in `people`, a day that does not exist, a currency without a rate, an amount that is not allowed, parts that do not add up, money given to oneself. A ledger without `currency` or `people` is a mistake too.

A wrong command line (unknown command or option, an unknown `--person`, a date that is no date, `--from` after `--to`), or a file that cannot be read, gives one line on standard error and exit code 2.

# Phase 1: calendar helpers

Module `src/calendar.js` exports `isLeapYear(year)`, `daysInMonth(year, month)` and `dayOfYear(year, month, day)`.
Years are integers from 1 to 9999. Months are 1 to 12.

## Acceptance criteria

1. `isLeapYear(year)` follows the Gregorian rule: a year divisible by 4 is a leap year, except a year divisible by 100 is not, except a year divisible by 400 is. So 1900 is not a leap year, 2000 is, 2024 is, 2023 is not.
2. `daysInMonth(year, month)` returns 28, 29, 30 or 31 as the calendar says. February has 29 days in a leap year.
3. `dayOfYear(year, month, day)` returns 1 for 1 January. 1 March is day 60 in a leap year and day 59 in other years.
4. A year that is not an integer from 1 to 9999, or a month that is not an integer from 1 to 12, throws a `RangeError`.
5. `dayOfYear` throws a `RangeError` for a day that does not exist in that month (for example 31 April, or 29 February in a non-leap year).
6. None of the functions read the clock or the machine's time zone.

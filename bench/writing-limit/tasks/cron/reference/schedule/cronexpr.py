"""Cron expressions: which minutes fit, and which one is next."""

import datetime
import re
from typing import List, Set

from . import ScheduleValueError

_MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()
_DAYS = "sun mon tue wed thu fri sat".split()
# name, lowest and highest number, names of the numbers
_FIELDS = (
    ("minute", 0, 59, {}),
    ("hour", 0, 23, {}),
    ("day of month", 1, 31, {}),
    ("month", 1, 12, {name: i for i, name in enumerate(_MONTHS, 1)}),
    ("day of week", 0, 7, {name: i for i, name in enumerate(_DAYS)}),
)
_SHORT = {
    "@hourly": "0 * * * *",
    "@daily": "0 0 * * *",
    "@weekly": "0 0 * * 0",
    "@monthly": "0 0 1 * *",
    "@yearly": "0 0 1 1 *",
}
_PART = re.compile(r"(?:(\*)|(\w+)(?:-(\w+))?)(?:/(\d+))?", re.ASCII)
# Two 29ths of February can lie 8 years apart; more is never needed.
_FAR = 366 * 9


def _field(text: str, name: str, low: int, high: int, names: dict) -> Set[int]:
    def wrong(why: str) -> ScheduleValueError:
        return ScheduleValueError(f"Invalid {name} field {text!r}: {why}")

    def number(word: str) -> int:
        value = names.get(word.lower())
        if value is None:
            if not re.fullmatch(r"\d{1,4}", word, re.ASCII):
                raise wrong(f"{word!r} is not a number")
            value = int(word)
        if not low <= value <= high:
            raise wrong(f"{word} is not between {low} and {high}")
        return value

    fitting: Set[int] = set()
    for part in text.split(","):
        match = _PART.fullmatch(part)
        if not match:
            raise wrong(f"{part!r} cannot be read")
        star, first, last, step = match.groups()
        if star:
            start, end = low, high
        else:
            start = number(first)
            end = number(last) if last else start
            if step and not last:
                raise wrong("a step needs a range or *")
        if end < start:
            raise wrong(f"{part} runs backwards")
        if step and int(step) == 0:
            raise wrong("a step of 0")
        fitting.update(range(start, end + 1, int(step or 1)))
    return fitting


class Cron:
    """A cron expression."""

    def __init__(self, expression: str):
        if not isinstance(expression, str):
            raise TypeError("a cron expression should be a string")
        self.expression = expression
        fields = _SHORT.get(expression.strip().lower(), expression).split()
        if len(fields) != 5:
            raise ScheduleValueError(
                f"Invalid cron expression {expression!r}: it needs five fields"
            )
        sets = [_field(text, *about) for text, about in zip(fields, _FIELDS)]
        self._minutes, self._hours = sorted(sets[0]), sorted(sets[1])
        self._days, self._months = sets[2], sets[3]
        self._weekdays = {day % 7 for day in sets[4]}
        self._any_day, self._any_weekday = fields[2] == "*", fields[4] == "*"
        self.after(datetime.datetime(2000, 1, 1))  # one that never comes is an error

    def _day_fits(self, day: datetime.date) -> bool:
        if day.month not in self._months:
            return False
        by_day = day.day in self._days
        by_weekday = day.isoweekday() % 7 in self._weekdays
        if self._any_day or self._any_weekday:
            return by_day and by_weekday
        return by_day or by_weekday

    def after(self, moment: datetime.datetime) -> datetime.datetime:
        """The first fitting minute after a moment."""
        day = moment.date()
        for _ in range(_FAR):
            if self._day_fits(day):
                for hour in self._hours:
                    if day == moment.date() and hour < moment.hour:
                        continue
                    for minute in self._minutes:
                        found = datetime.datetime.combine(
                            day, datetime.time(hour, minute)
                        )
                        if found > moment:
                            return found
            day += datetime.timedelta(days=1)
        raise ScheduleValueError(f"Cron expression {self.expression!r} never comes")


def next_times(
    expression: str, start: datetime.datetime, count: int
) -> List[datetime.datetime]:
    """The first ``count`` times after ``start`` that fit a cron expression."""
    if count < 0:
        raise ScheduleValueError("count must not be below 0")
    cron = Cron(expression)
    times: List[datetime.datetime] = []
    for _ in range(count):
        start = cron.after(start)
        times.append(start)
    return times

This folder holds the Python package `schedule`. Add two things to it: jobs that follow a cron expression, and saving and loading of jobs. No new dependencies. Add tests (the existing ones run with `python3 -m pytest`), and say in the README how both are used.

## Cron jobs

```python
schedule.cron("*/15 9-17 * * MON-FRI").do(job)      # also on a Scheduler object
schedule.next_times("0 0 1 * *", start, 3)          # the first 3 times after the datetime start
```

`cron(expression)` gives a `Job` that is used like any other: `do`, `tag`, `until`, `run_pending`, `get_jobs`, `cancel_job` and so on. Its `next_run` is the first fitting minute after now, and after each run it is worked out anew. `at()` and `to()` make no sense for it and raise `ScheduleError`. Its `repr` is like that of other jobs, but starts with `Cron '*/15 9-17 * * MON-FRI' do `.

An expression has five fields, separated by blanks: minute 0-59, hour 0-23, day of the month 1-31, month 1-12, day of the week 0-7 (0 and 7 are both Sunday).

- A field is `*`, or a list with commas of numbers and ranges such as `1-5`. `*` and a range may have a step: `*/15`, `10-40/10`. A step after a single number is a mistake.
- Months and days of the week may be given by the first three letters of their English names, in capitals or not, also in ranges.
- If the day of the month and the day of the week are both something other than `*`, a day fits if one of the two fits.
- `@hourly`, `@daily`, `@weekly` (Sunday at 00:00), `@monthly` and `@yearly` may stand for a whole expression.

A wrong expression raises `ScheduleValueError` right in `cron()` and `next_times()`, and the message names the field that is wrong (`minute`, `hour`, `day of month`, `month` or `day of week`), or says that there are not five fields. A range that runs backwards, a step of 0 and an empty part of a list are wrong too. So is an expression that never comes, such as `0 0 30 2 *`.

`next_times(expression, start, count)` gives a list of `count` datetimes without seconds, each later than `start`. It must be quick also if the times lie years apart, such as `0 0 29 2 *`. A `count` below 0 raises `ScheduleValueError`.

## Saving and loading

```python
scheduler.save("jobs.json")
scheduler.load("jobs.json", {"job": job, "report": report})
```

`save(path)` writes all jobs of a scheduler to a JSON file, and `load(path, functions)` adds them to a scheduler, after the jobs it has. Both exist as functions of the module too, for the default scheduler. A loaded job behaves exactly as the saved one: interval, unit, `at`, `to`, day of the week, `until`, tags, arguments, cron expression, `last_run` and `next_run`, also if `next_run` has passed in the meantime. A job is saved with the `__name__` of its function, and `functions` says which function each name stands for.

These raise `ScheduleValueError`:

- in `save`: a function without a usable name (a lambda), a job with a time zone, and arguments or tags that would not come back from JSON as they were (an object, a tuple, a dictionary with numbers as keys). The message names the function of the job. A file that was there before is left as it was.
- in `load`: a name that is not in `functions` (the message holds the name), and a file that is damaged or was not written by `save`. Then no job at all is added. A file that does not exist raises `FileNotFoundError`.

Everything that worked before must go on working.

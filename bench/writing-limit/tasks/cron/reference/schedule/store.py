"""Jobs as a JSON file, and back."""

import datetime
import functools
import json
import os
from typing import Any, Callable, Dict, List

from . import ScheduleValueError
from .cronexpr import Cron

_FORMAT = "schedule-jobs-1"
_UNITS = ("seconds", "minutes", "hours", "days", "weeks")
_PLAIN = ("interval", "latest", "unit", "start_day")


def _to_dict(job) -> Dict[str, Any]:
    function = getattr(job.job_func, "__name__", None)
    if not function or function == "<lambda>":
        raise ScheduleValueError(f"{job.job_func!r} has no name to save it by")
    if job.at_time_zone is not None:
        raise ScheduleValueError(f"{function}: a time zone cannot be saved")
    given = {
        "args": list(job.job_func.args),
        "kwargs": job.job_func.keywords,
        "tags": list(job.tags),
    }
    try:
        same = json.loads(json.dumps(given)) == given
    except (TypeError, ValueError):
        same = False
    if not same:
        raise ScheduleValueError(
            f"{function}: its arguments or tags cannot be saved as JSON"
        )

    def iso(value):
        return None if value is None else value.isoformat()

    return {
        "function": function,
        **given,
        **{key: getattr(job, key) for key in _PLAIN},
        "cron": job.cron and job.cron.expression,
        "at": iso(job.at_time),
        "until": iso(job.cancel_after),
        "last_run": iso(job.last_run),
        "next_run": iso(job.next_run),
    }


def save_jobs(jobs, path) -> None:
    text = json.dumps(
        {"format": _FORMAT, "jobs": [_to_dict(job) for job in jobs]}, indent=1
    )
    temporary = f"{os.fspath(path)}.{os.getpid()}.tmp"
    try:
        with open(temporary, "w", encoding="utf-8") as file:
            file.write(text)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.remove(temporary)


def _from_dict(data: Dict[str, Any], function: Callable, scheduler):
    from . import Job

    def moment(key):
        return data[key] and datetime.datetime.fromisoformat(data[key])

    job = Job(data["interval"], scheduler)
    for key in _PLAIN:
        setattr(job, key, data[key])
    job.cron = Cron(data["cron"]) if data["cron"] is not None else None
    job.at_time = data["at"] and datetime.time.fromisoformat(data["at"])
    job.cancel_after = moment("until")
    job.last_run = moment("last_run")
    job.next_run = moment("next_run")
    job.tags = set(data["tags"])
    job.job_func = functools.partial(function, *data["args"], **data["kwargs"])
    functools.update_wrapper(job.job_func, function)
    if job.next_run is None or (job.cron is None and job.unit not in _UNITS):
        raise ValueError("a job without a time")
    if type(job.interval) is not int:
        raise ValueError("a job without an interval")
    return job


def load_jobs(path, functions: Dict[str, Callable], scheduler) -> List:
    with open(path, encoding="utf-8") as file:
        content = file.read()
    try:
        data = json.loads(content)
        if data["format"] != _FORMAT:
            raise ValueError("another format")
        missing = [
            j["function"] for j in data["jobs"] if j["function"] not in functions
        ]
        if not missing:
            return [
                _from_dict(j, functions[j["function"]], scheduler)
                for j in data["jobs"]
            ]
    except (ValueError, KeyError, TypeError, AttributeError, ScheduleValueError) as e:
        raise ScheduleValueError(f"{path} is damaged or no file of saved jobs: {e}")
    raise ScheduleValueError(f"There is no function for {', '.join(map(repr, missing))}")

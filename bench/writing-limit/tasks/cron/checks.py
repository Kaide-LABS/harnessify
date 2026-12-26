import json, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))
import checks_lib as L
from checks_lib import check, eq, ok

PRE = '''
import datetime, json, os, schedule
from datetime import datetime as D, timedelta
from schedule import Scheduler, ScheduleError, ScheduleValueError
ran = []
def job(*a, **k): ran.append([list(a), k])
def report(): ran.append("report")
def wrong(f, *words, kind=ScheduleValueError):
    try: f()
    except kind as e:
        for w in words: assert w.lower() in str(e).lower(), (w, str(e))
        return
    raise AssertionError("no error")
def times(x, start, n): return [t.isoformat(" ", "minutes") for t in schedule.next_times(x, D.fromisoformat(start), n)]
def same(a, b):
    if a != b: raise AssertionError(f"got {a!r}, wanted {b!r}")
'''

def py(d, code):
    r = L.run("python3", "-c", PRE + code, cwd=d)
    ok(r.code == 0, r.err.strip().split("\n")[-1])
    return r.out


@check("feature")
def next_times_plain(d):
    py(d, '''
same(times("*/15 9-10 * * *", "2026-03-02 09:20", 5), ["2026-03-02 09:30","2026-03-02 09:45","2026-03-02 10:00","2026-03-02 10:15","2026-03-02 10:30"])
same(times("0 0 1 * *", "2026-01-31 12:00", 2), ["2026-02-01 00:00","2026-03-01 00:00"])
same(times("5,10-12 8 * * *", "2026-03-02 08:05", 4), ["2026-03-02 08:10","2026-03-02 08:11","2026-03-02 08:12","2026-03-03 08:05"])''')

@check("feature")
def names_and_shorts(d):
    py(d, '''
same(times("0 9 * jan-FEB Mon", "2026-02-20 00:00", 2), ["2026-02-23 09:00","2027-01-04 09:00"])
same(times("@weekly", "2026-03-02 00:00", 1), ["2026-03-08 00:00"])
same(times("@yearly", "2026-03-02 00:00", 1), ["2027-01-01 00:00"])
same(times("@hourly", "2026-03-02 00:00", 1), ["2026-03-02 01:00"])
same(times("@daily", "2026-03-02 00:00", 1), ["2026-03-03 00:00"])
same(times("@monthly", "2026-03-02 00:00", 1), ["2026-04-01 00:00"])''')

@check("feature")
def cron_job_runs(d):
    py(d, '''
s = Scheduler()
j = s.cron("*/5 * * * *").do(job, 1, a=2).tag("x")
now = D.now(); same(j.next_run in (schedule.next_times("*/5 * * * *", now, 1)[0], schedule.next_times("*/5 * * * *", now - timedelta(seconds=5), 1)[0]), True)
s.run_pending(); same(ran, [])
j.next_run = D.now() - timedelta(minutes=9)
s.run_pending(); same(ran, [[[1], {"a": 2}]]); same(j.next_run > D.now(), True); same(s.get_jobs("x"), [j])
k = schedule.cron("@daily").do(report); same(schedule.get_jobs(), [k])
same(repr(j).startswith("Cron '*/5 * * * *' do job(1, a=2) (last run: "), True)''')

@check("feature")
def save_and_load(d):
    py(d, '''
s = Scheduler()
a = s.every(3).to(7).minutes.do(job, "x", n=[1, {"b": None}]).tag("t", 5)
b = s.every().monday.at("10:30").do(report)
c = s.cron("0 3 * * *").until(D(2099, 1, 1, 5, 6)).do(report)
a.last_run = D(2026, 1, 2, 3, 4, 5, 678)
s.save("j.json")
t = Scheduler(); t.every().day.do(report); t.load("j.json", {"job": job, "report": report})
same(len(t.jobs), 4); x, y, z = t.jobs[1:]
for o, n in ((a, x), (b, y), (c, z)):
    for k in ("interval", "latest", "unit", "at_time", "start_day", "cancel_after", "tags", "last_run", "next_run"): same((k, getattr(n, k)), (k, getattr(o, k)))
    same(repr(n), repr(o))
x.run(); same(ran, [[["x"], {"n": [1, {"b": None}]}]])
z.run(); same(z.next_run, c.next_run); same(z.scheduler is t, True)''')

@check("feature")
def module_functions(d):
    py(d, '''
schedule.every(2).hours.do(report); schedule.save("m.json"); schedule.clear(); schedule.load("m.json", {"report": report})
same(len(schedule.get_jobs()), 1)''')

@check("edge")
def either_day(d):
    py(d, '''
same(times("0 0 13 * 5", "2026-03-01 00:00", 4), ["2026-03-06 00:00","2026-03-13 00:00","2026-03-20 00:00","2026-03-27 00:00"])
same(times("0 0 15 * 1", "2026-03-10 00:00", 2), ["2026-03-15 00:00","2026-03-16 00:00"])
same(times("0 0 */10 * *", "2026-03-10 00:00", 3), ["2026-03-11 00:00","2026-03-21 00:00","2026-03-31 00:00"])''')

@check("edge")
def sunday_twice(d):
    py(d, '''
for x in ("0 0 * * 0", "0 0 * * 7", "0 0 * * sun"): same(times(x, "2026-03-02 00:00", 2), ["2026-03-08 00:00","2026-03-15 00:00"])
same(times("0 0 * * 5-7", "2026-03-02 00:00", 4), ["2026-03-06 00:00","2026-03-07 00:00","2026-03-08 00:00","2026-03-13 00:00"])''')

@check("edge")
def leap_days_quick(d):
    py(d, '''
import time; t = time.time()
same(times("0 0 29 2 *", "2026-03-02 00:00", 2), ["2028-02-29 00:00","2032-02-29 00:00"])
same(times("0 0 29 2 *", "2096-03-02 00:00", 1), ["2104-02-29 00:00"])
same(times("59 23 31 12 *", "2026-03-02 00:00", 20)[-1], "2045-12-31 23:59")
same(time.time() - t < 5, True)''')

@check("edge")
def later_than_start(d):
    py(d, '''
same(times("30 12 * * *", "2026-03-02 12:30", 1), ["2026-03-03 12:30"])
same(times("30 12 * * *", "2026-03-02 12:29:59.5", 1), ["2026-03-02 12:30"])
same(schedule.next_times("* * * * *", D(2026,3,2,1,1,30,5), 1), [D(2026,3,2,1,2)]); same(times("* * * * *", "2026-03-02 12:30", 0), [])''')

@check("edge")
def missed_run_after_load(d):
    py(d, '''
s = Scheduler(); j = s.cron("0 0 1 1 *").do(report); j.next_run = D(2020, 1, 1); s.save("j.json")
t = Scheduler(); t.load("j.json", {"report": report}); same(t.jobs[0].next_run, D(2020, 1, 1)); t.run_pending(); same(ran, ["report"])''')

@check("edge")
def until_ends_a_cron_job(d):
    py(d, '''
s = Scheduler(); j = s.cron("0 0 1 1 *").until(timedelta(seconds=30)).do(report); j.next_run = D.now() - timedelta(seconds=1)
s.run_pending(); same(ran, ["report"]); same(s.jobs, [])''')

@check("error")
def wrong_fields(d):
    py(d, '''
for x, w in (("60 * * * *", "minute"), ("* 24 * * *", "hour"), ("* * 0 * *", "day of month"), ("* * * 13 *", "month"), ("* * * * 8", "day of week"), ("* * * * MOO", "day of week"), ("a * * * *", "minute"), ("* -1 * * *", "hour"), ("* * * feb-foo *", "month")):
    wrong(lambda: schedule.cron(x), w); wrong(lambda: schedule.next_times(x, D(2026,1,1), 1), w)''')

@check("error")
def wrong_shapes(d):
    py(d, '''
for x, w in (("30-10 * * * *", "minute"), ("* 5/2 * * *", "hour"), ("*/0 * * * *", "minute"), ("1,,2 * * * *", "minute"), ("* * * * FRI-MON", "day of week"), ("1- * * * *", "minute"), ("* * 1,40 * *", "day of month")): wrong(lambda: schedule.cron(x), w)
for x in ("* * * *", "* * * * * *", "", "@never"): wrong(lambda: schedule.cron(x))
wrong(lambda: schedule.next_times("* * * * *", D(2026,1,1), -1))''')

@check("error")
def never_comes(d):
    py(d, '''
for x in ("0 0 30 2 *", "0 0 31 4,6,9,11 *"): wrong(lambda: schedule.cron(x)); wrong(lambda: schedule.next_times(x, D(2026,1,1), 1))''')

@check("error")
def at_and_to(d):
    py(d, '''
wrong(lambda: Scheduler().cron("@daily").at("10:00"), kind=ScheduleError); wrong(lambda: Scheduler().cron("@daily").to(5), kind=ScheduleError)''')

@check("error")
def save_refuses(d):
    py(d, '''
open("j.json", "w").write("old")
for make in (lambda s: s.every().day.do(job, object()), lambda s: s.every().day.do(job, (1, 2)), lambda s: s.every().day.do(job, x={1: 2}), lambda s: s.every().day.do(job).tag((1, 2))):
    s = Scheduler(); s.every().day.do(report); make(s); wrong(lambda: s.save("j.json"), "job"); same(open("j.json").read(), "old"); same(os.listdir("."), ["j.json"])
s = Scheduler(); s.every().day.do(lambda: 1); wrong(lambda: s.save("j.json")); same(open("j.json").read(), "old")''')

@check("error")
def load_refuses(d):
    py(d, '''
s = Scheduler(); s.every().day.do(report); s.every().day.do(job); s.save("j.json"); text = open("j.json").read()
t = Scheduler(); wrong(lambda: t.load("j.json", {"report": report}), "job"); same(t.jobs, [])
for bad in (text[:len(text)//2], "", "[]", "{}", '{"jobs": 5}', '[{"x": 1}]', "null"):
    open("b.json", "w").write(bad); wrong(lambda: t.load("b.json", {"report": report, "job": job})); same(t.jobs, [])
wrong(lambda: t.load("none.json", {}), kind=FileNotFoundError)''')

@check("regression")
def old_tests(d):
    import shutil
    shutil.copy(L.START / "test_schedule.py", d / "test_old.py")
    r = L.run("python3", "-m", "pytest", "-q", "-p", "no:cacheprovider", "test_old.py", cwd=d)
    ok(r.code == 0, r.out[-200:])

@check("regression")
def other_jobs_as_before(d):
    py(d, '''
j = schedule.every(2).hours.do(job, 1); same(repr(j).startswith("Every 2 hours do job(1) (last run: [never], next run: "), True); same(str(j), "Job(interval=2, unit=hours, do=job, args=(1,), kwargs={})")
wrong(lambda: schedule.every(2).minute); wrong(lambda: schedule.every().day.at("25:00"))''')

L.main()

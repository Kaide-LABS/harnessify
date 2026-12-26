import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))
import checks_lib as L
from checks_lib import check, eq, ok, clean


def go(d, *a):
    return L.run("node", L.PROJECT / "rooms.mjs", *a, cwd=d)

def start(d):
    eq(go(d, "add-room", "Blue", "--seats", 6).out.strip(), "Added Blue.")
    eq(go(d, "add-room", "Amber", "--seats", 12).code, 0)

def book(d, room, date, a, b, title="Talk", *more):
    return go(d, "book", room, "--date", date, "--from", a, "--to", b, "--title", title, *more)

def refused(d, *a, code=2):
    before = (d / "rooms.json").read_bytes()
    r = go(d, *a)
    eq((a, r.code, r.out), (a, code, "")); ok(clean(r), f"{a}: stack trace or silent")
    eq((d / "rooms.json").read_bytes(), before)
    return r.err.strip().split("\n")


@check("feature")
def book_and_list(d):
    start(d)
    eq(book(d, "Blue", "2026-03-02", "09:00", "10:30", "Team meeting").out.strip(), "Booked 1.")
    eq(book(d, "Amber", "2026-03-02", "09:00", "10:00", "Talk").out.strip(), "Booked 2.")
    eq(go(d, "list").out.strip().split("\n"), ["2026-03-02 09:00-10:00 Amber #2 Talk", "2026-03-02 09:00-10:30 Blue #1 Team meeting"])
    eq(go(d, "list", "--room", "Blue", "--json").json, [{"date": "2026-03-02", "from": "09:00", "to": "10:30", "room": "Blue", "id": 1, "title": "Team meeting"}])

@check("feature")
def series(d):
    start(d)
    book(d, "Blue", "2026-02-23", "09:00", "10:00", "Weekly", "--repeat", "weekly", "--until", "2026-03-09")
    book(d, "Amber", "2026-02-27", "09:00", "10:00", "Daily", "--repeat", "daily", "--until", "2026-03-01")
    eq([x["date"] for x in go(d, "list", "--room", "Blue", "--json").json], ["2026-02-23", "2026-03-02", "2026-03-09"])
    eq([x["date"] for x in go(d, "list", "--room", "Amber", "--json").json], ["2026-02-27", "2026-02-28", "2026-03-01"])
    eq([x["date"] for x in go(d, "list", "--from", "2026-03-01", "--to", "2026-03-02", "--json").json], ["2026-03-01", "2026-03-02"])

@check("feature")
def free(d):
    start(d)
    book(d, "Blue", "2026-03-02", "09:00", "10:30"); book(d, "Blue", "2026-03-02", "11:00", "17:30")
    eq(go(d, "free", "--date", "2026-03-02", "--minutes", 30).out.strip().split("\n"), ["Amber 08:00-18:00", "Blue 08:00-09:00", "Blue 10:30-11:00", "Blue 17:30-18:00"])
    eq(go(d, "free", "--date", "2026-03-02", "--minutes", 31, "--json").json, [{"room": "Amber", "from": "08:00", "to": "18:00"}, {"room": "Blue", "from": "08:00", "to": "09:00"}])
    eq(go(d, "free", "--date", "2026-03-02", "--minutes", 60, "--seats", 7, "--json").json, [{"room": "Amber", "from": "08:00", "to": "18:00"}])

@check("feature")
def cancel(d):
    start(d)
    book(d, "Blue", "2026-03-02", "09:00", "10:00", "S", "--repeat", "daily", "--until", "2026-03-04")
    eq(go(d, "cancel", 1, "--date", "2026-03-03").out.strip(), "Cancelled 1 on 2026-03-03.")
    eq([x["date"] for x in go(d, "list", "--json").json], ["2026-03-02", "2026-03-04"])
    eq(book(d, "Blue", "2026-03-03", "09:00", "10:00").code, 0)
    eq(go(d, "cancel", 1).out.strip(), "Cancelled 1.")
    eq([x["id"] for x in go(d, "list", "--json").json], [2])

@check("feature")
def move(d):
    start(d)
    book(d, "Blue", "2026-03-02", "09:00", "10:00", "S")
    eq(go(d, "move", 1, "--room", "Amber", "--to", "11:00").out.strip(), "Moved 1.")
    eq(go(d, "list").out.strip(), "2026-03-02 09:00-11:00 Amber #1 S")

@check("feature")
def clash_names_all(d):
    start(d)
    book(d, "Blue", "2026-03-03", "09:30", "10:30", "B"); book(d, "Blue", "2026-03-02", "09:00", "09:45", "A"); book(d, "Blue", "2026-03-02", "09:45", "10:15", "C")
    err = refused(d, "book", "Blue", "--date", "2026-03-01", "--from", "09:15", "--to", "10:00", "--title", "S", "--repeat", "daily", "--until", "2026-03-05", code=3)
    eq(err, ["2026-03-02 09:00-09:45 Blue #2 A", "2026-03-02 09:45-10:15 Blue #3 C", "2026-03-03 09:30-10:30 Blue #1 B"])

@check("edge")
def touching_is_no_clash(d):
    start(d)
    book(d, "Blue", "2026-03-02", "09:00", "10:00")
    eq(book(d, "Blue", "2026-03-02", "10:00", "11:00").code, 0); eq(book(d, "Blue", "2026-03-02", "08:00", "09:00").code, 0)

@check("edge")
def move_not_in_own_way(d):
    start(d)
    book(d, "Blue", "2026-03-02", "09:00", "10:00"); book(d, "Blue", "2026-03-02", "11:00", "12:00")
    eq(go(d, "move", 1, "--from", "09:30", "--to", "10:30").code, 0)
    refused(d, "move", 1, "--to", "11:30", code=3)

@check("edge")
def numbers_never_again(d):
    start(d)
    book(d, "Blue", "2026-03-02", "09:00", "10:00"); book(d, "Blue", "2026-03-02", "10:00", "11:00")
    go(d, "cancel", 2)
    eq(book(d, "Blue", "2026-03-02", "10:00", "11:00").out.strip(), "Booked 3.")

@check("edge")
def nothing_there(d):
    eq(go(d, "list").out.strip(), "Nothing booked."); eq(go(d, "list", "--json").json, []); eq(go(d, "free", "--date", "2026-03-02", "--minutes", 5).out.strip(), "Nothing free.")
    ok(not (d / "rooms.json").exists(), "reading made a file")

@check("edge")
def full_day_and_leap_day(d):
    start(d)
    eq(book(d, "Blue", "2028-02-28", "08:00", "18:00", "All", "--repeat", "daily", "--until", "2028-03-01").code, 0)
    eq([x["date"] for x in go(d, "list", "--json").json], ["2028-02-28", "2028-02-29", "2028-03-01"])
    eq(go(d, "free", "--date", "2028-02-29", "--minutes", 1, "--json").json, [{"room": "Amber", "from": "08:00", "to": "18:00"}])

@check("edge")
def other_data_file(d):
    eq(go(d, "add-room", "Red", "--seats", 1, "--data", "x.json").code, 0)
    ok((d / "x.json").exists() and not (d / "rooms.json").exists()); refused_file = [p.name for p in d.iterdir()]
    eq(refused_file, ["x.json"])

@check("error")
def days_and_times(d):
    start(d)
    for date, a, b in (("2026-02-30", "09:00", "10:00"), ("2027-02-29", "09:00", "10:00"), ("2026-3-2", "09:00", "10:00"), ("2026-03-02", "09:60", "10:00"), ("2026-03-02", "10:00", "10:00"), ("2026-03-02", "11:00", "10:00")):
        refused(d, "book", "Blue", "--date", date, "--from", a, "--to", b, "--title", "x")

@check("error")
def outside_hours(d):
    start(d)
    refused(d, "book", "Blue", "--date", "2026-03-02", "--from", "07:59", "--to", "09:00", "--title", "x")
    refused(d, "book", "Blue", "--date", "2026-03-02", "--from", "17:00", "--to", "18:01", "--title", "x")

@check("error")
def series_options(d):
    start(d)
    base = ["book", "Blue", "--date", "2026-03-02", "--from", "09:00", "--to", "10:00", "--title", "x"]
    for more in (["--repeat", "daily"], ["--until", "2026-03-04"], ["--repeat", "monthly", "--until", "2026-05-01"], ["--repeat", "daily", "--until", "2026-03-01"]):
        refused(d, *base, *more)

@check("error")
def rooms_and_seats(d):
    start(d)
    refused(d, "add-room", "Blue", "--seats", 3); refused(d, "add-room", "Red", "--seats", 0); refused(d, "add-room", "Red", "--seats", "2.5"); refused(d, "add-room", "Red")
    refused(d, "book", "Red", "--date", "2026-03-02", "--from", "09:00", "--to", "10:00", "--title", "x")
    refused(d, "free", "--date", "2026-03-02", "--minutes", 0); refused(d, "list", "--room", "Red"); refused(d, "list", "--colour"); refused(d, "dance")

@check("error")
def cancel_and_move(d):
    start(d)
    book(d, "Blue", "2026-03-02", "09:00", "10:00", "S", "--repeat", "weekly", "--until", "2026-03-16"); book(d, "Blue", "2026-03-03", "09:00", "10:00")
    refused(d, "cancel", 9); refused(d, "cancel", 1, "--date", "2026-03-03"); refused(d, "move", 1, "--to", "11:00"); refused(d, "move", 2); refused(d, "move", 2, "--to", "08:30")
    go(d, "cancel", 1, "--date", "2026-03-09"); refused(d, "cancel", 1, "--date", "2026-03-09")

@check("error")
def damaged_file(d):
    for text in ('{"rooms": {"Bl', "[]", '{"a": 1}', "null"):
        (d / "rooms.json").write_text(text)
        refused(d, "add-room", "Red", "--seats", 2); refused(d, "list")

L.main()

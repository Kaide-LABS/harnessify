import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))
import checks_lib as L
from checks_lib import check, eq, ok, clean

HEAD = "currency EUR\nrate USD 0.92\npeople Ann, Bob, Cleo\n"
FULL = HEAD + '''2026-05-01 Ann paid 60.00 for "Dinner"
2026-05-01 Bob paid 30.00 USD for "Taxi" split Ann, Bob
2026-05-02 Cleo paid 100.00 for "Hotel" split Ann 2, Bob, Cleo
2026-05-02 Ann paid 50 for "Tickets" exact Ann 10.00, Bob 40.00
2026-05-03 Bob gave Ann 20.00
'''


def go(d, cmd, text, *more):
    (d / "l.txt").write_text(text)
    return L.run("node", L.PROJECT / "split.mjs", cmd, "l.txt", *more, cwd=d)


@check("feature")
def balance_text(d):
    # Ann paid 110, share 20+13.80+50+10=93.80, received 20 -> -3.80; Bob paid 27.60, share 20+13.80+25+40=98.80, gave 20 -> -51.20; Cleo 100-45=55
    eq(go(d, "balance", FULL).out.split("\n")[:3], ["Ann -3.80 EUR", "Bob -51.20 EUR", "Cleo +55.00 EUR"])

@check("feature")
def balance_json(d):
    eq(go(d, "balance", FULL, "--json").json, {"currency": "EUR", "balances": {"Ann": -3.8, "Bob": -51.2, "Cleo": 55}})

@check("feature")
def settle_text(d):
    eq(go(d, "settle", FULL).out.strip().split("\n"), ["Bob pays Cleo 51.20 EUR", "Ann pays Cleo 3.80 EUR"])

@check("feature")
def settle_json(d):
    eq(go(d, "settle", FULL, "--json").json, {"currency": "EUR", "payments": [{"from": "Bob", "to": "Cleo", "amount": 51.2}, {"from": "Ann", "to": "Cleo", "amount": 3.8}]})

@check("feature")
def report_text(d):
    eq(go(d, "report", FULL).out.strip().split("\n"), ["Ann: paid 110.00, share 93.80, gave 0.00, received 20.00", "Bob: paid 27.60, share 98.80, gave 20.00, received 0.00", "Cleo: paid 100.00, share 45.00, gave 0.00, received 0.00", "Total expenses: 237.60 EUR (4)"])

@check("feature")
def report_filters(d):
    r = go(d, "report", FULL, "--from", "2026-05-02", "--to", "2026-05-02", "--person", "Bob", "--json").json
    eq(r, {"currency": "EUR", "total": 150, "expenses": 2, "people": {"Bob": {"paid": 0, "share": 65, "gave": 0, "received": 0}}})

@check("edge")
def left_over_cents(d):
    eq(go(d, "balance", HEAD + '2026-01-01 Cleo paid 100.00 for "x"\n', "--json").json["balances"], {"Ann": -33.34, "Bob": -33.33, "Cleo": 66.67})

@check("edge")
def left_over_follows_people_not_entry(d):
    eq(go(d, "balance", HEAD + '2026-01-01 Ann paid 0.05 for "x" split Cleo, Bob\n', "--json").json["balances"], {"Ann": 0.05, "Bob": -0.03, "Cleo": -0.02})

@check("edge")
def convert_half_up_exactly(d):
    # 1.50 at 1.15 is 1.725, half up 1.73 (a binary fraction gives 1.72)
    eq(go(d, "report", 'currency EUR\nrate GBP 1.15\npeople A, B\n2026-01-01 A paid 1.50 GBP for "x"\n', "--json").json["total"], 1.73)

@check("edge")
def foreign_exact(d):
    r = go(d, "report", HEAD + '2026-01-01 Ann paid 10.00 USD for "x" exact Bob 3.33, Cleo 6.67\n', "--json").json
    eq([r["people"][p]["share"] for p in ("Ann", "Bob", "Cleo")], [0, 3.07, 6.13])

@check("edge")
def nothing_owed(d):
    r = go(d, "settle", HEAD)
    eq((r.code, r.out.strip()), (0, "Nothing to settle."))
    eq(go(d, "balance", HEAD).out.split("\n")[0], "Ann 0.00 EUR")

@check("edge")
def ties_go_by_people(d):
    r = go(d, "settle", 'currency EUR\npeople Zoe, Ann, Bob\n2026-01-01 Bob paid 30 for "x"\n')
    eq(r.out.strip().split("\n"), ["Zoe pays Bob 10.00 EUR", "Ann pays Bob 10.00 EUR"])

@check("edge")
def comments_blank_lines_crlf(d):
    eq(go(d, "balance", ("# trip\n\n" + FULL).replace("\n", "\r\n"), "--json").json["balances"]["Cleo"], 55)

def bad(d, lines, wanted):
    r = go(d, "balance", HEAD + "\n".join(lines) + "\n")
    eq(r.code, 1); eq(r.out, ""); ok(clean(r), "stack trace")
    eq([x.split(":")[1] for x in r.err.strip().split("\n")], [str(n) for n in wanted])

@check("error")
def all_mistakes_at_once(d):
    bad(d, ['2026-01-01 Dan paid 5 for "x"', "what is this", '2026-01-01 Ann paid 5 for "ok"', '2026-01-01 Ann paid 5 CHF for "x"'], [4, 5, 7])

@check("error")
def parts_do_not_add_up(d):
    bad(d, ['2026-01-01 Ann paid 5.00 for "x" exact Ann 2.00, Bob 2.99'], [4])

@check("error")
def day_does_not_exist(d):
    bad(d, ['2026-02-30 Ann paid 5 for "x"', '2028-02-29 Ann paid 5 for "x"', '2027-02-29 Ann paid 5 for "x"'], [4, 6])

@check("error")
def amounts_not_allowed(d):
    bad(d, ['2026-01-01 Ann paid 0 for "x"', '2026-01-01 Ann paid 1.234 for "x"', '2026-01-01 Ann paid -4 for "x"', "2026-01-01 Ann gave Bob 0.00"], [4, 5, 6, 7])

@check("error")
def named_twice_and_self(d):
    bad(d, ['2026-01-01 Ann paid 5 for "x" split Bob, Bob', "2026-01-01 Ann gave Ann 5", '2026-01-01 Ann paid 5 for "x" split Bob 0, Ann'], [4, 5, 6])

@check("error")
def head_is_missing(d):
    r = go(d, "balance", '2026-01-01 Ann paid 5 for "x"\n')
    eq((r.code, r.out), (1, "")); ok(clean(r))
    r = go(d, "balance", "currency EUR\n")
    eq((r.code, r.out), (1, "")); ok(clean(r))

@check("error")
def wrong_command_line(d):
    for a in (["report", FULL, "--person", "Dan"], ["report", FULL, "--from", "2026-13-01"], ["report", FULL, "--from", "2026-05-03", "--to", "2026-05-01"], ["dance", FULL], ["balance", FULL, "--colour"]):
        r = go(d, *a)
        eq((a[2:], r.code, r.out), (a[2:], 2, "")); ok(clean(r))

@check("error")
def file_missing(d):
    r = L.run("node", L.PROJECT / "split.mjs", "balance", "none.txt", cwd=d)
    eq((r.code, r.out), (2, "")); ok(clean(r))

L.main()

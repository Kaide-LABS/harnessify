import csv, io, json, shutil, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))
import checks_lib as L
from checks_lib import check, eq, ok, clean

PEOPLE = [
    {"name": "Ann", "age": 31, "address": {"city": "Paris"}},
    {"name": "Bob", "age": 25, "address": {"city": "Rome"}, "tags": ["x"]},
    {"name": "Cleo", "age": 40, "vip": True},
    {"name": "Dan", "age": "old", "vip": 1, "note": None},
]

def go(d, *a, stdin=""):
    return L.run("python3", "-m", "tinydb", "db.json", *a, cwd=d, stdin=stdin)

def seed(d, docs=PEOPLE, table="_default"):
    (d / "db.json").write_text(json.dumps({table: {str(i): x for i, x in enumerate(docs, 1)}}))

def names(d, where, *more):
    r = go(d, "find", where, *more)
    ok(r.code == 0, f"{where}: {r.err}")
    return "".join(x["name"][0] for x in r.json)

def refused(d, *a, stdin="", word=""):
    before = {p.name: p.read_bytes() for p in d.iterdir()}
    r = go(d, *a, stdin=stdin)
    eq((a, r.code, r.out), (a, 2, "")); ok(clean(r) and r.err.startswith("tinydb: ") and len(r.err.strip().split("\n")) == 1 and word in r.err, f"{a}: {r.err}")
    eq({p.name: p.read_bytes() for p in d.iterdir()}, before)


@check("feature")
def conditions(d):
    seed(d)
    for where, want in (("age >= 30", "AC"), ('name == "Bob"', "B"), ('address.city == "Paris" or age > 35', "AC"), ('age >= 30 and (address.city == "Paris" or not name ~ "^A")', "AC"), ('name in ["Bob","Dan",3]', "BD"), ("has vip", "CD"), ("not has address", "CD"), ("id > 2", "CD"), ('name ~ "o"', "BC"), ("note == null", "D")):
        eq((where, names(d, where)), (where, want))

@check("feature")
def find_json_and_lines(d):
    seed(d)
    eq(go(d, "find", 'name == "Ann"').json, [{"_id": 1, **PEOPLE[0]}]); eq(len(go(d, "find").json), 4)
    r = go(d, "find", "age < 35", "--format", "lines", "--fields", "name,address.city,id").out.strip().split("\n")
    eq([json.loads(x) for x in r], [{"name": "Ann", "address.city": "Paris", "id": 1}, {"name": "Bob", "address.city": "Rome", "id": 2}])

@check("feature")
def find_csv(d):
    seed(d)
    eq(list(csv.reader(io.StringIO(go(d, "find", "--format", "csv").out))), [["_id", "name", "age", "address", "tags", "vip", "note"], ["1", "Ann", "31", '{"city": "Paris"}', "", "", ""], ["2", "Bob", "25", '{"city": "Rome"}', '["x"]', "", ""], ["3", "Cleo", "40", "", "", "true", ""], ["4", "Dan", "old", "", "", "1", "null"]])
    eq(go(d, "find", "--format", "csv", "--fields", "address.city,name", "--limit", 1).out, "address.city,name\nParis,Ann\n")

@check("feature")
def sort_skip_limit(d):
    seed(d)
    eq(names(d, "has name", "--sort", "age"), "BACD"); eq(names(d, "has name", "--sort", "age", "--desc"), "DCAB"); eq(names(d, "has name", "--sort", "address.city", "--desc"), "BACD")
    eq(names(d, "has name", "--sort", "age", "--skip", 1, "--limit", 2), "AC"); eq(names(d, "has name", "--sort", "id", "--desc"), "DCBA")

@check("feature")
def insert_and_count(d):
    eq(go(d, "insert", '{"a": 1}').out, "1\n"); eq(go(d, "insert", '[{"a": 2}, {"a": "é"}]').out, "2\n3\n"); eq(go(d, "insert", "-", "--table", "other", stdin='{"b": 1}').out, "1\n")
    eq(go(d, "tables").out, "_default\nother\n"); eq(go(d, "count").out, "3\n"); eq(go(d, "count", "a >= 2").out, "1\n"); eq(go(d, "count", "--table", "other").out, "1\n")

@check("feature")
def update_and_delete(d):
    seed(d)
    eq(go(d, "update", "age < 35", "--set", "address.zip=[1,2]", "--set", 'name="X"', "--unset", "age", "--unset", "nope").out, "Updated 2.\n")
    eq(go(d, "find", "id == 1").json, [{"_id": 1, "name": "X", "address": {"city": "Paris", "zip": [1, 2]}}])
    eq(go(d, "delete", 'name == "X"').out, "Deleted 2.\n"); eq(names(d, "has name"), "CD"); eq(go(d, "delete", "id == 77").out, "Deleted 0.\n")

@check("feature")
def imports(d):
    (d / "x.csv").write_text('name,age,ok,note\nAnn,31,true,"a, b"\nBob,,null,007\n'); (d / "x.json").write_text('[{"name": "Cy"}]')
    eq(go(d, "import", "x.csv").out, "Imported 2.\n"); eq(go(d, "import", "x.json").out, "Imported 1.\n")
    eq(go(d, "find").json, [{"_id": 1, "name": "Ann", "age": 31, "ok": True, "note": "a, b"}, {"_id": 2, "name": "Bob", "ok": None, "note": "007"}, {"_id": 3, "name": "Cy"}])

@check("edge")
def binding(d):
    seed(d)
    eq(names(d, 'name == "Ann" or name == "Bob" and age > 30'), "A"); eq(names(d, 'not name == "Ann" and age < 41'), "BC"); eq(names(d, 'not (name == "Ann" or age < 41)'), "D"); eq(names(d, "(age>30)and(age<35)"), "A")

@check("edge")
def missing_and_unlike(d):
    seed(d)
    eq(names(d, 'address.city != "Rome"'), "A"); eq(names(d, "age < 1000"), "ABC"); eq(names(d, "vip == true"), "C"); eq(names(d, "vip == 1"), "D"); eq(names(d, "vip != 1"), "C"); eq(names(d, 'age ~ "o"'), "D"); eq(names(d, "vip in [1]"), "D"); eq(names(d, "name.x == 1"), "")

@check("edge")
def words_inside_values(d):
    seed(d, [{"name": "a and b", "order": 1}, {"name": "(or", "inner": 2}])
    eq(go(d, "count", 'name == "a and b"').out, "1\n"); eq(go(d, "count", "order == 1 or inner == 2").out, "2\n"); eq(go(d, "count", 'name == "(or"').out, "1\n")

@check("edge")
def own_id_field(d):
    seed(d, [{"id": 9, "name": "A"}, {"name": "B"}])
    eq(names(d, "id == 9"), "A"); eq(names(d, "id == 2"), "B"); eq(names(d, "id == 1"), "")

@check("edge")
def nothing_found(d):
    seed(d)
    eq(go(d, "find", "age > 99").json, []); eq(go(d, "find", "age > 99", "--format", "lines").out, ""); eq(go(d, "count", "age > 99").out, "0\n"); eq(go(d, "update", "age > 99", "--set", "a=1").out, "Updated 0.\n")

@check("edge")
def documents_share_nothing(d):
    seed(d, [{}, {}])
    go(d, "update", "id < 3", "--set", "a={}"); go(d, "update", "id == 1", "--set", "a.b.c=1")
    eq(go(d, "find").json, [{"_id": 1, "a": {"b": {"c": 1}}}, {"_id": 2, "a": {}}])

@check("error")
def unreadable_conditions(d):
    seed(d)
    for where, pos in (("age = 3", "at 5"), ("age > 3 and", "at 12"), ("age > ", "at "), ("(age > 3", "at 9"), ("age > 3 name", "at 9"), ("and > 3", "at 1"), ("age in 3", "at 8"), ("age > Paris", "at 7")):
        refused(d, "find", where, word=pos if pos != "at 8" else "at ")
    refused(d, "find", 'name ~ "("'); refused(d, "delete", ""); refused(d, "count", "age > 3 or or")

@check("error")
def wrong_json(d):
    seed(d)
    refused(d, "insert", "{a: 1}"); refused(d, "insert", "5"); refused(d, "insert", '[{"a": 1}, 5]'); refused(d, "insert", "-", stdin="")
    refused(d, "update", "id == 1", "--set", "a=Paris"); refused(d, "update", "id == 1", "--set", "a"); refused(d, "update", "id == 1")

@check("error")
def update_all_or_nothing(d):
    seed(d)
    refused(d, "update", "has name", "--set", "age=1", "--set", "address.city.street=1")

@check("error")
def import_all_or_nothing(d):
    seed(d)
    (d / "x.csv").write_text("a,b\n1,2\n1,2,3\n"); (d / "x.json").write_text('[{"a": 1}, 2]'); (d / "x.txt").write_text("a\n1\n")
    for f in ("x.csv", "x.json", "x.txt", "none.csv"):
        refused(d, "import", f)

@check("error")
def no_file_is_made(d):
    for a in (["find"], ["count"], ["tables"], ["update", "id == 1", "--set", "a=1"], ["delete", "id == 1"], ["insert", "nope"], ["import", "none.json"], ["dance"], []):
        refused(d, *a)

@check("error")
def damaged_database(d):
    for text in ('{"_default": {"1": {"a"', "[1, 2]", '{"_default": [1]}'):
        (d / "db.json").write_text(text)
        refused(d, "find"); refused(d, "insert", '{"a": 1}')

@check("error")
def wrong_options(d):
    seed(d)
    for a in (["find", "--limit", "-1"], ["find", "--limit", "x"], ["find", "--format", "xml"], ["find", "--colour"], ["find", "a == 1", "b == 2"]):
        refused(d, *a)

@check("regression")
def old_tests(d):
    shutil.copytree(L.START / "tests", d / "tests")
    r = L.run("python3", "-m", "pytest", "-q", "-p", "no:cacheprovider", "tests", cwd=d)
    ok(r.code == 0, r.out[-200:])

@check("regression")
def library_as_before(d):
    r = L.run("python3", "-c", "from tinydb import TinyDB, where; db = TinyDB('q.json'); print(db.insert({'a': 1}), db.search(where('a') == 1))", cwd=d)
    eq(r.out, "1 [{'a': 1}]\n")

L.main()

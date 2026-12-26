import sys, pathlib, csv, io
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))
import checks_lib as L
from checks_lib import check, eq, ok, clean


def go(d, *a):
    return L.run("python3", L.PROJECT / "sheet.py", *a, cwd=d)

def put(d, rows):
    with open(d / "s.csv", "w", newline="") as f:
        csv.writer(f, lineterminator="\n").writerows(rows)

def read(d):
    return list(csv.reader(open(d / "s.csv", newline="")))

def values(d, formulas, extra=()):
    """Formulas in column A from row 11 on, the cells of `extra` above."""
    rows = [list(r) for r in extra] + [[] for _ in range(10 - len(extra))] + [[f] for f in formulas]
    put(d, rows)
    r = go(d, "show", "s.csv")
    eq(r.code, 0)
    return [x[0] if x else "" for x in list(csv.reader(io.StringIO(r.out)))[10:]]

def at(rows, r, c):
    return rows[r][c] if r < len(rows) and c < len(rows[r]) else ""


@check("feature")
def arithmetic(d):
    eq(values(d, ["=1+2*3", "=(1+2)*3", "=2^3^2", "=-2^2", "=50%*4", "=7/2", "=10-3-2", "=0.1+0.2", "=1/3"]), ["7", "9", "64", "4", "2", "3.5", "5", "0.3", "0.3333333333"])

@check("feature")
def texts_and_comparisons(d):
    eq(values(d, ['="a"&"b"&1', '="say ""hi"""', '="abc"="ABC"', "=1<2", '=5>"a"', "=2<>2", '=1+1&"x"', "=3>=3"]), ["ab1", 'say "hi"', "TRUE", "TRUE", "FALSE", "FALSE", "2x", "TRUE"])

@check("feature")
def functions(d):
    x = [["1", "2", "x"], ["3", "", "5"]]
    eq(values(d, ["=SUM(A1:C2)", "=AVERAGE(A1:C2)", "=MIN(A1:C2)", "=MAX(A1:C2,9)", "=COUNT(A1:C2)", "=sum(a1,b1,10)", "=ROUND(2.345,2)", "=ROUND(-2.5,0)", '=LEN("four")', "=UPPER(C1)", '=IF(A1=1,"yes","no")'], x),
       ["11", "2.75", "1", "9", "4", "13", "2.35", "-3", "4", "X", "yes"])

@check("feature")
def show_and_get(d):
    put(d, [["Item", "Price"], ["Tea, green", "2.50"], ["Sum", "=B2*2"]])
    eq(list(csv.reader(io.StringIO(go(d, "show", "s.csv").out))), [["Item", "Price"], ["Tea, green", "2.5"], ["Sum", "5"]])
    eq(go(d, "get", "s.csv", "B3").out, "5\n")

@check("feature")
def set_grows(d):
    put(d, [["1"]])
    r = go(d, "set", "s.csv", "C3", "=A1+1")
    eq((r.code, r.out), (0, "")); eq(go(d, "get", "s.csv", "c3").out.strip(), "2"); eq(at(read(d), 2, 2), "=A1+1")

@check("feature")
def copy_moves_references(d):
    put(d, [["1", "=A1+$A$1+A$1+$A1"], ["2"], ["3"]])
    eq(go(d, "copy", "s.csv", "B1", "B2:C3").code, 0)
    rows = read(d)
    eq([at(rows, 1, 1), at(rows, 2, 1), at(rows, 1, 2)], ["=A2+$A$1+A$1+$A2", "=A3+$A$1+A$1+$A3", "=B2+$A$1+B$1+$A2"])

@check("feature")
def insert_row(d):
    put(d, [["1"], ["2"], ["3"], ["=SUM(A1:A3)+A2+$A$3"]])
    go(d, "insert-row", "s.csv", 2)
    rows = read(d)
    eq(at(rows, 4, 0), "=SUM(A1:A4)+A3+$A$4"); eq(at(rows, 1, 0), ""); eq(go(d, "get", "s.csv", "A5").out.strip(), "11")

@check("feature")
def delete_row(d):
    put(d, [["1"], ["2"], ["3"], ["=SUM(A1:A3)+A3"], ["=A2+1"]])
    go(d, "delete-row", "s.csv", 2)
    rows = read(d)
    eq([at(rows, 2, 0), at(rows, 3, 0)], ["=SUM(A1:A2)+A2", "=#REF!+1"]); eq(go(d, "get", "s.csv", "A3").out.strip(), "7"); eq(go(d, "get", "s.csv", "A4").out.strip(), "#REF!")

@check("edge")
def ranges_at_their_ends(d):
    put(d, [["1"], ["2"], ["3"], ["=SUM(A1:A2)"], ["=SUM(A2:A3)"], ["=SUM(A1:A1)"]])
    go(d, "delete-row", "s.csv", 1)
    rows = read(d)
    eq([at(rows, i, 0) for i in (2, 3, 4)], ["=SUM(A1:A1)", "=SUM(A1:A2)", "=SUM(#REF!)"])

@check("edge")
def references_inside_texts_stay(d):
    put(d, [["1"], ["2"], ['="A2"&A2']])
    go(d, "insert-row", "s.csv", 1)
    eq(at(read(d), 3, 0), '="A2"&A3')

@check("edge")
def copy_off_the_sheet(d):
    put(d, [["1", ""], ["", "=A1"]])
    go(d, "copy", "s.csv", "B2", "A1")
    eq(go(d, "get", "s.csv", "A1").out.strip(), "#REF!")

@check("edge")
def empty_and_mixed_values(d):
    eq(values(d, ["=B1+1", '=B1&"x"', '="3"*2', "=TRUE+1", "=IF(FALSE,1)", "=IF(TRUE,1,1/0)", "=SUM(B1:B2)", "=COUNT(B1:B2)"], [["a", ""], ["b", ""]]), ["1", "x", "6", "2", "FALSE", "1", "0", "0"])

@check("edge")
def columns_after_z(d):
    put(d, [[str(i) for i in range(1, 30)]])
    eq(go(d, "get", "s.csv", "AB1").out.strip(), "28")
    go(d, "set", "s.csv", "A2", "=Z1"); go(d, "copy", "s.csv", "A2", "B2")
    eq(at(read(d), 1, 1), "=AA1")

@check("edge")
def long_chain(d):
    put(d, [["1"]] + [[f"=A{i}+1"] for i in range(1, 6000)])
    r = go(d, "show", "s.csv")
    eq(r.code, 0); eq(r.out.strip().split("\n")[-1], "6000"); eq(go(d, "get", "s.csv", "A6000").out.strip(), "6000")

@check("error")
def error_values(d):
    eq(values(d, ["=1/0", '="a"+1', "=NOPE(1)", "=nope", "=1+", "=(1", "=AVERAGE(B1:B2)", "=A1:A2+1", "=ROUND(1)", "=IF()"], [["a"], ["b"]]),
       ["#DIV/0!", "#VALUE!", "#NAME?", "#NAME?", "#SYNTAX!", "#SYNTAX!", "#DIV/0!", "#VALUE!", "#VALUE!", "#VALUE!"])

@check("error")
def errors_pass_on(d):
    eq(values(d, ["=1/0", "=A11+1", "=SUM(A11:A12)", "=NOPE(1)+1/0", "=1/0+NOPE(1)", '=IFERROR(A12,"none")', "=IFERROR(5,1)", '=IF(A11,1,2)']), ["#DIV/0!", "#DIV/0!", "#DIV/0!", "#NAME?", "#DIV/0!", "none", "5", "#DIV/0!"])

@check("error")
def cycles(d):
    eq(values(d, ["=A12", "=A11", "=A12+1", "=A14", "7", "=SUM(A15:A16)", "=A15+1"]), ["#CYCLE!", "#CYCLE!", "#CYCLE!", "#CYCLE!", "7", "#CYCLE!", "8"])

@check("error")
def wrong_command_line(d):
    put(d, [["1", "=A1"]])
    before = (d / "s.csv").read_bytes()
    for a in (["get", "s.csv", "1A"], ["set", "s.csv", "A0", "x"], ["insert-row", "s.csv", "0"], ["delete-row", "s.csv", "1.5"], ["copy", "s.csv", "A1", "B"], ["show", "none.csv"], ["dance", "s.csv"], ["get", "s.csv"], []):
        r = go(d, *a)
        eq((a, r.code), (a, 2)); ok(clean(r), f"{a}: stack trace or silent")
    eq((d / "s.csv").read_bytes(), before)

@check("error")
def odd_content(d):
    r = values(d, ["=" + "(" * 3000 + "1" + ")" * 3000, "=9^999^9", "=@", "=(-8)^0.5", "=A99999", "5"])
    eq(r[5], "5"); eq(r[2], "#SYNTAX!"); ok(r[1].startswith("#") and r[3].startswith("#"), r)

L.main()

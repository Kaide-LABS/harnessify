#!/usr/bin/env python3
"""A small spreadsheet: a CSV file with formulas."""
import csv
import io
import math
import operator
import os
import re
import sys
from decimal import ROUND_HALF_UP, Decimal

NUMBER = re.compile(r"\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*", re.I | re.A)
CELL = re.compile(r"(\$?)([A-Za-z]{1,3})(\$?)([1-9]\d{0,6})", re.A)
ERRORS = ("#DIV/0!", "#VALUE!", "#NAME?", "#REF!", "#CYCLE!", "#SYNTAX!")
TOKEN = re.compile(
    r"""\s*(?:(?P<text>"(?:[^"]|"")*")|(?P<error>%s)|(?P<number>(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)"""
    r"""|(?P<ref>\$?[A-Za-z]{1,3}\$?[1-9]\d{0,6}(?![\w(]))|(?P<name>[A-Za-z_]\w*)|(?P<op><>|<=|>=|[-+*/^&=<>%%(),:]))"""
    % "|".join(map(re.escape, ERRORS)), re.A)
MAX_DEPTH = 60  # of parentheses in one formula


class CellError(Exception):
    """An error that is a value. `code` is what the cell shows."""

    def __init__(self, code):
        super().__init__(code)
        self.code = code


class Problem(Exception):
    """A wrong command line."""


class Needs(Exception):
    """A cell must be worked out before this one."""


def column(letters):
    n = 0
    for c in letters.upper():
        n = n * 26 + ord(c) - 64
    return n - 1


def letters(col):
    out = ""
    while col >= 0:
        col, rest = divmod(col, 26)
        out = chr(65 + rest) + out
        col -= 1
    return out


def position(ref):
    """`$B$2` as (row, column), counted from 0."""
    m = CELL.fullmatch(ref)
    return int(m[4]) - 1, column(m[2])


def tokens(formula):
    """The formula, without its `=`, as (kind, text, start, end)."""
    out, at, end = [], 0, len(formula.rstrip())
    while at < end:
        m = TOKEN.match(formula, at)
        if not m:
            raise CellError("#SYNTAX!")
        out.append((m.lastgroup, m[m.lastgroup], m.start(m.lastgroup), m.end()))
        at = m.end()
    return out


class Parser:
    """Turns a formula into nested tuples."""

    LEVELS = (("=", "<>", "<", "<=", ">", ">="), ("&",), ("+", "-"), ("*", "/"), ("^",))

    def __init__(self, formula):
        self.tokens, self.at, self.depth = tokens(formula), 0, 0

    def parse(self):
        tree = self.binary(0)
        if self.at < len(self.tokens):
            raise CellError("#SYNTAX!")
        return tree

    def take(self, *ops):
        if self.at < len(self.tokens) and self.tokens[self.at][0] == "op" and self.tokens[self.at][1] in ops:
            self.at += 1
            return self.tokens[self.at - 1][1]
        return None

    def need(self, op):
        if not self.take(op):
            raise CellError("#SYNTAX!")

    def binary(self, level):
        if level == len(self.LEVELS):
            return self.percent()
        left = self.binary(level + 1)
        while op := self.take(*self.LEVELS[level]):
            left = ("op", op, left, self.binary(level + 1))
        return left

    def percent(self):
        signs = []
        while sign := self.take("-", "+"):
            signs.append(sign)
        value = self.atom()
        for sign in reversed(signs):
            value = ("sign", sign, value)
        while self.take("%"):
            value = ("op", "/", value, ("value", 100.0))
        return value

    def atom(self):
        if self.take("("):
            self.depth += 1
            if self.depth > MAX_DEPTH:
                raise CellError("#SYNTAX!")
            inner = self.binary(0)
            self.need(")")
            self.depth -= 1
            return inner
        if self.at == len(self.tokens):
            raise CellError("#SYNTAX!")
        kind, text, *_ = self.tokens[self.at]
        self.at += 1
        if kind == "number":
            return ("value", float(text))
        if kind == "text":
            return ("value", text[1:-1].replace('""', '"'))
        if kind == "error":
            return ("error", text)
        if kind == "ref":
            if not self.take(":"):
                return ("ref", position(text))
            if self.at == len(self.tokens) or self.tokens[self.at][0] != "ref":
                raise CellError("#SYNTAX!")
            self.at += 1
            (r1, c1), (r2, c2) = position(text), position(self.tokens[self.at - 1][1])
            return ("range", (min(r1, r2), min(c1, c2)), (max(r1, r2), max(c1, c2)))
        if kind == "name":
            if not self.take("("):
                return ("value", text.upper() == "TRUE") if text.upper() in ("TRUE", "FALSE") else ("error", "#NAME?")
            self.depth += 1
            if self.depth > MAX_DEPTH:
                raise CellError("#SYNTAX!")
            args = []
            if not self.take(")"):
                args.append(self.binary(0))
                while self.take(","):
                    args.append(self.binary(0))
                self.need(")")
            self.depth -= 1
            return ("call", text.upper(), args)
        raise CellError("#SYNTAX!")


def finite(x):
    if isinstance(x, complex) or not math.isfinite(x):
        raise CellError("#VALUE!")
    return x


def number(value):
    if value is None:
        return 0.0
    if isinstance(value, str):
        if not NUMBER.fullmatch(value):
            raise CellError("#VALUE!")
        value = float(value)
    return finite(float(value))


def shown(value):
    """A value as it is printed."""
    if value is None:
        return ""
    if isinstance(value, CellError):
        return value.code
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, str):
        return value
    if value == int(value) and abs(value) < 1e15:
        return str(int(value))
    text = f"{value:.10g}"
    if "e" in text and 1e-7 <= abs(value) < 1e15:
        text = f"{Decimal(text):f}"
    return text


def rank(value, other):
    """What decides a comparison: numbers before texts before truth values."""
    if value is None:
        value = "" if isinstance(other, str) else 0.0
    if isinstance(value, bool):
        return (2, value)
    return (1, value.lower()) if isinstance(value, str) else (0, float(shown(value)))


COMPARE = {"=": operator.eq, "<>": operator.ne, "<": operator.lt, "<=": operator.le, ">": operator.gt, ">=": operator.ge}
ARITHMETIC = {"+": operator.add, "-": operator.sub, "*": operator.mul, "/": operator.truediv, "^": operator.pow}


def apply(op, a, b):
    if op in COMPARE:
        return COMPARE[op](rank(a, b), rank(b, a))
    if op == "&":
        return shown(a) + shown(b)
    a, b = number(a), number(b)
    try:
        return finite(ARITHMETIC[op](a, b))
    except ZeroDivisionError:
        raise CellError("#DIV/0!") from None
    except OverflowError:
        raise CellError("#VALUE!") from None


def round_half_up(value, digits):
    digits = int(number(digits))
    if abs(digits) > 300:
        return number(value)
    return float(Decimal(repr(number(value))).scaleb(digits).quantize(Decimal(1), ROUND_HALF_UP).scaleb(-digits))


def average(numbers):
    if not numbers:
        raise CellError("#DIV/0!")
    return math.fsum(numbers) / len(numbers)


OVER_MANY = {"SUM": math.fsum, "AVERAGE": average, "COUNT": len, "MIN": lambda n: min(n, default=0.0), "MAX": lambda n: max(n, default=0.0)}
OVER_ONE = {"ROUND": (2, round_half_up), "LEN": (1, lambda t: len(shown(t))), "UPPER": (1, lambda t: shown(t).upper())}


class Sheet:
    def __init__(self, rows):
        self.rows = rows
        self.values = {}
        self.trees = {}

    def raw(self, cell):
        row, col = cell
        return self.rows[row][col] if row < len(self.rows) and col < len(self.rows[row]) else ""

    def value(self, cell):
        """The value of a cell. Cells it depends on are worked out first, with a list and not by recursion, so that long chains are no trouble."""
        stack, waiting = [cell], {cell}
        while stack:
            now = stack[-1]
            try:
                self.values[now] = self.compute(now)
            except CellError as e:
                self.values[now] = e
            except Needs as e:
                needed = e.args[0]
                if needed not in waiting:
                    stack.append(needed)
                    waiting.add(needed)
                    continue
                # Everything from the needed cell to here goes round in a circle.
                for c in stack[stack.index(needed):]:
                    self.values[c] = CellError("#CYCLE!")
                while stack and stack[-1] in self.values:
                    waiting.discard(stack.pop())
                continue
            waiting.discard(stack.pop())
        return self.values[cell]

    def compute(self, cell):
        raw = self.raw(cell)
        if raw == "":
            return None
        if raw.startswith("="):
            if cell not in self.trees:
                self.trees[cell] = Parser(raw[1:]).parse()
            value = self.work_out(self.trees[cell])
            return 0.0 if value is None else value
        if NUMBER.fullmatch(raw) and math.isfinite(float(raw)):
            return float(raw)
        return raw

    def look(self, cell):
        """The value of another cell, which may be an error."""
        if cell not in self.values:
            if self.raw(cell) == "":
                return None
            raise Needs(cell)
        return self.values[cell]

    def work_out(self, tree):
        kind = tree[0]
        if kind == "value":
            return tree[1]
        if kind == "error":
            raise CellError(tree[1])
        if kind == "ref":
            value = self.look(tree[1])
            if isinstance(value, CellError):
                raise value
            return value
        if kind == "sign":
            value = number(self.work_out(tree[2]))
            return -value if tree[1] == "-" else value
        if kind == "op":
            _, op, left, right = tree
            # A long sum leans to the left; going down it in a loop keeps the recursion short.
            chain = [(op, right)]
            while left[0] == "op":
                _, op, left, right = left
                chain.append((op, right))
            value = self.work_out(left)
            for op, right in reversed(chain):
                value = apply(op, value, self.work_out(right))
            return value
        if kind == "call":
            return self.call(tree[1], tree[2])
        raise CellError("#VALUE!")  # a range where one value is needed

    def call(self, name, args):
        if name == "IF":
            if len(args) not in (2, 3):
                raise CellError("#VALUE!")
            if number(self.work_out(args[0])) != 0:
                return self.work_out(args[1])
            return self.work_out(args[2]) if len(args) == 3 else False
        if name == "IFERROR":
            if len(args) != 2:
                raise CellError("#VALUE!")
            try:
                return self.work_out(args[0])
            except CellError:
                return self.work_out(args[1])
        if name in OVER_MANY:
            if not args:
                raise CellError("#VALUE!")
            return float(finite(OVER_MANY[name](self.numbers(args))))
        if name in OVER_ONE:
            count, function = OVER_ONE[name]
            if len(args) != count:
                raise CellError("#VALUE!")
            return function(*[self.work_out(a) for a in args])
        raise CellError("#NAME?")

    def numbers(self, args):
        found = []
        for arg in args:
            if arg[0] != "range":
                found.append(number(self.work_out(arg)))
                continue
            (r1, c1), (r2, c2) = arg[1:]
            for row in range(r1, min(r2 + 1, len(self.rows))):
                for col in range(c1, min(c2 + 1, len(self.rows[row]))):
                    value = self.look((row, col))
                    if isinstance(value, CellError):
                        raise value
                    if isinstance(value, float):
                        found.append(value)
        return found


def rewrite(raw, change):
    """Changes the references of a formula. `change` gets one reference, or the two ends of a range, and gives the new text."""
    if not raw.startswith("="):
        return raw
    formula = raw[1:]
    try:
        found = tokens(formula)
    except CellError:
        return raw
    out, at, i = "", 0, 0
    while i < len(found):
        kind, text, start, end = found[i]
        if kind == "ref":
            refs = [text]
            if [t[0] for t in found[i + 1:i + 3]] == ["op", "ref"] and found[i + 1][1] == ":":
                refs.append(found[i + 2][1])
                end = found[i + 2][3]
                i += 2
            out += formula[at:start] + change(*refs)
            at = end
        i += 1
    return "=" + out + formula[at:]


def moved(ref, rows, cols):
    """A reference after its formula was copied somewhere else."""
    fixed_col, col, fixed_row, row = CELL.fullmatch(ref).groups()
    new_col = column(col) + (0 if fixed_col else cols)
    new_row = int(row) + (0 if fixed_row else rows)
    return f"{fixed_col}{letters(new_col)}{fixed_row}{new_row}" if new_col >= 0 and new_row >= 1 else "#REF!"


def copied(raw, rows, cols):
    def change(*refs):
        new = [moved(r, rows, cols) for r in refs]
        return "#REF!" if "#REF!" in new else ":".join(new)
    return rewrite(raw, change)


def with_row(ref, row):
    fixed_col, col, fixed_row, _ = CELL.fullmatch(ref).groups()
    return f"{fixed_col}{col}{fixed_row}{row}"


def after_insert(at):
    def change(*refs):
        rows = [int(CELL.fullmatch(r)[4]) for r in refs]
        return ":".join(with_row(r, row + (row >= at)) for r, row in zip(refs, rows))
    return change


def after_delete(at):
    def change(*refs):
        rows = [int(CELL.fullmatch(r)[4]) for r in refs]
        if all(row == at for row in rows):
            return "#REF!"
        low = min(rows)
        # The upper end stays where it is if its row goes; the lower end moves up.
        return ":".join(with_row(r, row - (row > at or (row == at and row != low))) for r, row in zip(refs, rows))
    return change


def cell_of(text):
    if not CELL.fullmatch(text):
        raise Problem(f'"{text}" is not a cell')
    return position(text)


def row_of(text):
    if not re.fullmatch(r"[1-9]\d{0,6}", text, re.A):
        raise Problem(f'"{text}" is not a row number')
    return int(text)


def load(path):
    csv.field_size_limit(sys.maxsize)
    try:
        with open(path, encoding="utf-8-sig", newline="") as f:
            return list(csv.reader(f))
    except (OSError, UnicodeDecodeError, csv.Error) as e:
        raise Problem(f"{path} cannot be read: {e}") from None


def as_csv(rows):
    out = io.StringIO()
    csv.writer(out, lineterminator="\n").writerows(rows)
    return out.getvalue()


def save(path, rows):
    temporary = f"{path}.{os.getpid()}.tmp"
    try:
        with open(temporary, "w", encoding="utf-8", newline="") as f:
            f.write(as_csv(rows))
        os.replace(temporary, path)
    except OSError as e:
        raise Problem(f"{path} cannot be written: {e}") from None


def put(rows, cell, text):
    row, col = cell
    rows.extend([] for _ in range(row + 1 - len(rows)))
    rows[row].extend([""] * (col + 1 - len(rows[row])))
    rows[row][col] = text


def show(rows):
    sheet = Sheet(rows)
    sys.stdout.write(as_csv([shown(sheet.value((r, c))) for c in range(len(row))] for r, row in enumerate(rows)))


def get(rows, cell):
    print(shown(Sheet(rows).value(cell_of(cell))))


def set_cell(rows, cell, text):
    put(rows, cell_of(cell), text)
    return rows


def copy(rows, source, target):
    start = cell_of(source)
    ends = [cell_of(t) for t in target.split(":")]
    if len(ends) > 2:
        raise Problem(f'"{target}" is not a range')
    raw = Sheet(rows).raw(start)
    (r1, c1), (r2, c2) = ends[0], ends[-1]
    for row in range(min(r1, r2), max(r1, r2) + 1):
        for col in range(min(c1, c2), max(c1, c2) + 1):
            put(rows, (row, col), copied(raw, row - start[0], col - start[1]))
    return rows


def insert_row(rows, at):
    at = row_of(at)
    rows = [[rewrite(raw, after_insert(at)) for raw in row] for row in rows]
    if at <= len(rows):
        rows.insert(at - 1, [])
    return rows


def delete_row(rows, at):
    at = row_of(at)
    rows = [[rewrite(raw, after_delete(at)) for raw in row] for row in rows]
    del rows[at - 1:at]
    return rows


# What each command takes after the file. Those that give rows back change the file.
COMMANDS = {"show": (0, show), "get": (1, get), "set": (2, set_cell), "copy": (2, copy), "insert-row": (1, insert_row), "delete-row": (1, delete_row)}


def main(argv):
    try:
        if not argv or argv[0] not in COMMANDS:
            raise Problem(f"use one of the commands {', '.join(COMMANDS)}")
        count, command = COMMANDS[argv[0]]
        if len(argv) != count + 2:
            raise Problem(f"{argv[0]} takes a file and {count} more")
        rows = command(load(argv[1]), *argv[2:])
        if rows is not None:
            save(argv[1], rows)
    except Problem as e:
        print(f"sheet: {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

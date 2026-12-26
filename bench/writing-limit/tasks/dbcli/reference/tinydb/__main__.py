"""The command line: ``python3 -m tinydb FILE COMMAND ...``."""

import argparse
import csv
import io
import json
import os
import re
import sys
from typing import Any, Callable, Dict, List, NoReturn, Optional, Tuple

from . import JSONStorage, TinyDB
from .table import Document

MISSING = object()
FIELD = r'[^\W\d][\w-]*'
Test = Callable[[Document], bool]


class Mistake(Exception):
    """Something the person who typed the command can put right."""


def parse_json(text: str, what: str) -> Any:
    def refuse(name: str) -> NoReturn:
        raise ValueError(f'{name} is not JSON')

    try:
        return json.loads(text, parse_constant=refuse)
    except (ValueError, RecursionError) as e:
        raise Mistake(f'{what} is not valid JSON: {e}') from None


def path_of(text: str) -> Tuple[str, ...]:
    if not re.fullmatch(rf'{FIELD}(\.{FIELD})*', text):
        raise Mistake(f'{text!r} is not a field')
    return tuple(text.split('.'))


def look_up(doc: Document, path: Tuple[str, ...]) -> Any:
    if path == ('id',) and 'id' not in doc:
        return doc.doc_id
    value: Any = doc
    for name in path:
        if not isinstance(value, dict) or name not in value:
            return MISSING
        value = value[name]
    return value


# Conditions


def is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def equal(a: Any, b: Any) -> bool:
    """Equal as JSON: ``True`` is not ``1``, at any depth."""
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(map(equal, a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(equal(a[k], b[k]) for k in a)
    return a == b


def ordered(compare: Callable[[Any, Any], bool]) -> Callable[[Any, Any], bool]:
    def test(a: Any, b: Any) -> bool:
        alike = (is_number(a) and is_number(b)) or (
            isinstance(a, str) and isinstance(b, str)
        )
        return alike and compare(a, b)

    return test


OPERATORS: Dict[str, Callable[[Any, Any], bool]] = {
    '==': equal,
    '!=': lambda a, b: not equal(a, b),
    '<': ordered(lambda a, b: a < b),
    '<=': ordered(lambda a, b: a <= b),
    '>': ordered(lambda a, b: a > b),
    '>=': ordered(lambda a, b: a >= b),
    '~': lambda a, b: isinstance(a, str) and b.search(a) is not None,
    'in': lambda a, b: any(equal(a, item) for item in b),
}
WORDS = ('and', 'or', 'not', 'has', 'in')
MAX_DEPTH = 100


class Condition:
    """Reads a WHERE and gives a test for one document."""

    def __init__(self, text: str):
        self.text, self.at, self.depth = text, 0, 0

    def fail(self, why: str) -> NoReturn:
        raise Mistake(f'the condition cannot be read at {self.at + 1}: {why}')

    def skip(self) -> None:
        while self.at < len(self.text) and self.text[self.at].isspace():
            self.at += 1

    def take(self, pattern: str) -> Optional[str]:
        self.skip()
        match = re.compile(pattern).match(self.text, self.at)
        if match is None:
            return None
        self.at = match.end()
        return match[0]

    def word(self, word: str) -> bool:
        return self.take(rf'{word}(?![\w.-])') is not None

    def parse(self) -> Test:
        test = self.either()
        self.skip()
        if self.at < len(self.text):
            self.fail('"and", "or" or the end is expected')
        return test

    def either(self) -> Test:
        tests = [self.both()]
        while self.word('or'):
            tests.append(self.both())
        return tests[0] if len(tests) == 1 else lambda d: any(t(d) for t in tests)

    def both(self) -> Test:
        tests = [self.single()]
        while self.word('and'):
            tests.append(self.single())
        return tests[0] if len(tests) == 1 else lambda d: all(t(d) for t in tests)

    def single(self) -> Test:
        self.depth += 1
        if self.depth > MAX_DEPTH:
            self.fail('too deeply nested')
        try:
            if self.word('not'):
                test = self.single()
                return lambda d: not test(d)
            if self.take(r'\('):
                test = self.either()
                if not self.take(r'\)'):
                    self.fail('")" is expected')
                return test
            if self.word('has'):
                there = self.field()
                return lambda d: look_up(d, there) is not MISSING
            return self.comparison()
        finally:
            self.depth -= 1

    def field(self) -> Tuple[str, ...]:
        self.skip()
        start = self.at
        name = self.take(rf'{FIELD}(\.{FIELD})*')
        if name is None or name in WORDS:
            self.at = start
            self.fail('a field is expected')
        return tuple(name.split('.'))

    def comparison(self) -> Test:
        path = self.field()
        name = self.take(r'==|!=|<=|>=|<|>|~|in(?![\w.-])')
        if name is None:
            self.fail('one of == != < <= > >= ~ in is expected')
        self.skip()
        start = self.at
        try:
            value, self.at = json.JSONDecoder().raw_decode(self.text, start)
        except (ValueError, RecursionError):
            self.fail('a value in JSON is expected')
        if name == 'in' and not isinstance(value, list):
            self.at = start
            self.fail('an array is expected')
        if name == '~':
            try:
                value = re.compile(value)
            except (re.error, TypeError) as e:
                self.at = start
                self.fail(f'not a regular expression ({e})')
        compare = OPERATORS[name]

        def test(doc: Document) -> bool:
            found = look_up(doc, path)
            return found is not MISSING and compare(found, value)

        return test


def everything(doc: Document) -> bool:
    return True


# Output


def sort_key(doc: Document, path: Tuple[str, ...]) -> Tuple[int, Any]:
    value = look_up(doc, path)
    if is_number(value):
        return (0, value)
    if isinstance(value, str):
        return (1, value)
    return (2, json.dumps(value, sort_keys=True))


def pick(doc: Document, fields: Optional[List[str]]) -> Dict[str, Any]:
    if fields is None:
        return {'_id': doc.doc_id, **doc}
    found = ((name, look_up(doc, path_of(name))) for name in fields)
    return {name: value for name, value in found if value is not MISSING}


def as_csv(rows: List[Dict[str, Any]], fields: Optional[List[str]]) -> str:
    names = fields or list(dict.fromkeys(['_id', *(n for r in rows for n in r)]))
    out = io.StringIO()
    writer = csv.writer(out, lineterminator='\n')
    writer.writerow(names)
    for row in rows:
        cells = [row.get(name, '') for name in names]
        writer.writerow(
            c if isinstance(c, str) else json.dumps(c, ensure_ascii=False)
            for c in cells
        )
    return out.getvalue()


# Commands. Each gets the table and the arguments and gives the text to print.


def matching(table, where: Optional[str]) -> List[Document]:
    test = everything if where is None else Condition(where).parse()
    return [doc for doc in table if test(doc)]


def find(table, args) -> str:
    docs = matching(table, args.where)
    if args.sort:
        path = path_of(args.sort)
        there = [d for d in docs if look_up(d, path) is not MISSING]
        lacking = [d for d in docs if look_up(d, path) is MISSING]
        there.sort(key=lambda d: sort_key(d, path), reverse=args.desc)
        docs = there + lacking
    docs = docs[args.skip:]
    docs = docs if args.limit is None else docs[:args.limit]
    fields = None if args.fields is None else args.fields.split(',')
    for name in fields or []:
        path_of(name)
    rows = [pick(doc, fields) for doc in docs]
    if args.format == 'csv':
        return as_csv(rows, fields)
    if args.format == 'lines':
        return ''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in rows)
    return json.dumps(rows, indent=2, ensure_ascii=False) + '\n'


def objects(value: Any, what: str) -> List[Dict[str, Any]]:
    if not isinstance(value, list) or not all(isinstance(v, dict) for v in value):
        raise Mistake(f'{what} must hold objects')
    return value


def insert(table, args) -> str:
    text = sys.stdin.read() if args.json == '-' else args.json
    value = parse_json(text, 'the document')
    docs = objects(value if isinstance(value, list) else [value], 'the JSON')
    return ''.join(f'{i}\n' for i in table.insert_multiple(docs))


def change(doc: Dict[str, Any], path: Tuple[str, ...], value: Any) -> None:
    """Sets a field, or takes it out if the value is MISSING."""
    for name in path[:-1]:
        if value is MISSING and name not in doc:
            return
        doc = doc.setdefault(name, {})
        if not isinstance(doc, dict):
            raise Mistake(f'{".".join(path)}: {name} is no object')
    if value is MISSING:
        doc.pop(path[-1], None)
    else:
        doc[path[-1]] = value


def update(table, args) -> str:
    changes = []
    for text in args.set:
        name, sign, value = text.partition('=')
        if not sign:
            raise Mistake(f'--set needs FIELD=JSON, not {text!r}')
        changes.append((path_of(name), sys.stdin.read() if value == '-' else value))
    changes = [(p, parse_json(v, f'the value of {".".join(p)}')) for p, v in changes]
    changes += [(path_of(name), MISSING) for name in args.unset]
    if not changes:
        raise Mistake('update needs --set or --unset')
    docs = matching(table, args.where)

    def transform(doc) -> None:
        for path, value in changes:
            # A copy for each document, so that they share no nested object.
            fresh = value if value is MISSING else json.loads(json.dumps(value))
            change(doc, path, fresh)

    if docs:
        table.update(transform, doc_ids=[d.doc_id for d in docs])
    return f'Updated {len(docs)}.\n'


def delete(table, args) -> str:
    ids = [doc.doc_id for doc in matching(table, args.where)]
    if ids:
        table.remove(doc_ids=ids)
    return f'Deleted {len(ids)}.\n'


def read_csv(text: str) -> List[Dict[str, Any]]:
    def value(cell: str) -> Any:
        if not re.fullmatch(r'-?\d.*|true|false|null', cell):
            return cell
        try:
            return parse_json(cell, cell)
        except Mistake:
            return cell

    try:
        rows = list(csv.reader(io.StringIO(text, newline=''), strict=True))
    except csv.Error as e:
        raise Mistake(f'the CSV file cannot be read: {e}') from None
    if not rows:
        return []
    names = rows[0]
    if len(set(names)) < len(names) or '' in names:
        raise Mistake('the first line of the CSV file must name each field once')
    for i, row in enumerate(rows, 1):
        if len(row) > len(names):
            raise Mistake(f'row {i} of the CSV file has more fields than the first')
    return [{n: value(c) for n, c in zip(names, r) if c != ''} for r in rows[1:] if r]


def import_file(table, args) -> str:
    kind = os.path.splitext(args.datafile)[1].lower()
    if kind not in ('.json', '.csv'):
        raise Mistake('only .json and .csv files can be imported')
    with open(args.datafile, encoding='utf-8-sig', newline='') as file:
        text = file.read()
    docs = read_csv(text) if kind == '.csv' else parse_json(text, args.datafile)
    return f'Imported {len(table.insert_multiple(objects(docs, args.datafile)))}.\n'


class Parser(argparse.ArgumentParser):
    def error(self, message: str) -> NoReturn:
        raise Mistake(message)


def whole(text: str) -> int:
    if not re.fullmatch(r'[0-9]+', text):
        raise argparse.ArgumentTypeError(f'{text!r} is not a whole number')
    return int(text)


def arguments() -> Parser:
    parser = Parser(prog='tinydb', description='Read and change a database file.')
    parser.add_argument('file')
    commands = parser.add_subparsers(dest='command', required=True)

    def command(name: str, act: Callable, *positional: str, **more: Any):
        sub = commands.add_parser(name, allow_abbrev=False)
        for argument in positional:
            sub.add_argument(argument, **more)
        sub.add_argument('--table', default=TinyDB.default_table_name)
        sub.set_defaults(act=act)
        return sub

    command('tables', lambda table, args: None)
    command('count', lambda t, a: f'{len(matching(t, a.where))}\n', 'where', nargs='?')
    sub = command('find', find, 'where', nargs='?')
    sub.add_argument('--sort')
    sub.add_argument('--desc', action='store_true')
    sub.add_argument('--skip', type=whole, default=0)
    sub.add_argument('--limit', type=whole)
    sub.add_argument('--fields')
    sub.add_argument('--format', choices=('json', 'csv', 'lines'), default='json')
    command('insert', insert, 'json')
    sub = command('update', update, 'where')
    sub.add_argument('--set', action='append', default=[])
    sub.add_argument('--unset', action='append', default=[])
    command('delete', delete, 'where')
    command('import', import_file, 'datafile')
    return parser


def check(data: Any) -> None:
    """Is this what TinyDB writes?"""
    good = data is None or isinstance(data, dict) and all(
        isinstance(table, dict)
        and all(re.fullmatch('[0-9]+', i) and isinstance(d, dict) for i, d in table.items())
        for table in data.values()
    )
    if not good:
        raise Mistake('the database file is damaged')


def run(argv: List[str]) -> str:
    args = arguments().parse_args(argv)
    creates = args.command in ('insert', 'import')
    new = not os.path.exists(args.file)
    if new and not creates:
        raise Mistake(f'there is no file {args.file}')
    changes = creates or args.command in ('update', 'delete')
    done = False
    try:
        with TinyDB(args.file, storage=JSONStorage, encoding='utf-8',
                    access_mode='r+' if changes else 'r') as db:
            check(db.storage.read())
            if args.command == 'tables':
                out = ''.join(f'{name}\n' for name in sorted(db.tables()))
            else:
                out = args.act(db.table(args.table), args)
        done = True
        return out
    finally:
        if new and not done and os.path.exists(args.file):
            os.remove(args.file)


def main(argv: Optional[List[str]] = None) -> int:
    try:
        sys.stdout.write(run(sys.argv[1:] if argv is None else argv))
    except (Mistake, OSError, UnicodeDecodeError, json.JSONDecodeError) as e:
        print('tinydb:', ' '.join(str(e).split()), file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())

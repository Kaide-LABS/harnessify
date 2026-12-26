This folder holds the Python package `tinydb`. Give it a command line, so that a database file can be read and changed without writing Python: `python3 -m tinydb FILE COMMAND ...`. No new dependencies. Add tests (the existing ones run with `python3 -m pytest`), and say in the README how it is used.

| Command | What it does |
|---|---|
| `tables` | prints the names of the tables, one a line, sorted |
| `count [WHERE]` | prints how many documents there are |
| `find [WHERE] [--sort FIELD] [--desc] [--skip N] [--limit N] [--fields A,B] [--format json\|csv\|lines]` | prints documents |
| `insert JSON` | adds a document, or each one of a JSON array; prints the new ids, one a line |
| `update WHERE [--set FIELD=JSON]... [--unset FIELD]...` | changes the documents that fit; prints `Updated N.` |
| `delete WHERE` | removes the documents that fit; prints `Deleted N.` |
| `import DATAFILE` | adds the documents of a `.json` file (an array of objects) or a `.csv` file (the first line names the fields); prints `Imported N.` |

`--table NAME` after the command names the table; without it, it is the default table. Where a JSON text is expected, `-` stands for standard input.

**Conditions.** WHERE is one argument, such as:

```
age >= 30 and (address.city == "Paris" or not name ~ "^A")
```

- A comparison is a field, then `==`, `!=`, `<`, `<=`, `>`, `>=`, `~` or `in`, then a value in JSON: a text in double quotes, a number, `true`, `false`, `null`, and for `in` an array. `~` looks for a regular expression anywhere in a text.
- `has FIELD` fits if the field is there, whatever its value.
- A field is a name of letters, digits, `_` and `-`, not starting with a digit or `-`; dots lead into nested objects. `id` alone is the document's id, unless the document has a field `id` of its own.
- `not` binds more strongly than `and`, `and` more strongly than `or`; parentheses are allowed. The words `and`, `or`, `not`, `has`, `in` are no field names.
- A document without the field fits no comparison, not even `!=`. Neither does one whose value cannot be compared with the given one, such as a text with `<` and a number; `true` is not equal to `1`.

**find.** Documents come in the order in which they are stored. `--sort` sorts by a field (also a nested one or `id`): numbers first, then texts, then everything else, and documents without the field last, also with `--desc`; equal ones keep their order. Then `--skip` and `--limit` apply. `--fields` keeps only the named fields, in that order (nested ones under their full name with dots); a document that lacks one simply does not have it.

- `--format json` (the default): one JSON array. Each document is an object that starts with `"_id"`, its id. With `--fields` there is no `_id`, unless `id` is among them; then it stands as `id`.
- `--format lines`: the same objects, one a line.
- `--format csv`: a first line with the names, then one line for each document; `_id` first. Without `--fields` the columns are all fields that occur, in the order in which they first occur. Texts stand as they are, nothing for a missing field, everything else as JSON.

**update.** `--set` creates nested objects that are missing on the way. The value is JSON; a value that is not valid JSON is a mistake. `--unset` of a field that is not there does nothing. At least one of the two is needed. If one document cannot be changed (because the way leads through something that is no object), nothing is changed at all.

**import.** In a CSV file, a field that reads as a JSON number, `true`, `false` or `null` becomes that, an empty one is left out, everything else is text. Either all documents are added or none.

**Mistakes** give one line on standard error, starting with `tinydb: `, and exit code 2, and leave every file as it is: a wrong command line, a condition that cannot be read (the message says at which character, counted from 1: `at 8`), a wrong regular expression, wrong JSON, something other than objects to insert, a CSV line with more fields than the first line, a database file that is damaged. A database file that does not exist is a mistake too, except for `insert` and `import`, which create it; no command creates it when it fails.

Everything that worked before must go on working.

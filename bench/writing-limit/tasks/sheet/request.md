Write a small spreadsheet program `sheet.py` in this folder (Python 3.11 or newer, standard library only). Add tests for it that run with `python3 -m pytest`.

A sheet is a CSV file (UTF-8, comma, usual quoting). The first field of the first line is cell A1, the next B1; after column Z comes AA. A field that starts with `=` is a formula. A field that reads as a decimal number such as `12`, `-3.5` or `1e3` is a number, an empty field is an empty cell, everything else is text.

| Command | What it does |
|---|---|
| `python3 sheet.py show FILE` | prints the sheet as CSV with every formula replaced by its value |
| `python3 sheet.py get FILE CELL` | prints the value of one cell |
| `python3 sheet.py set FILE CELL TEXT` | writes TEXT into the cell, as if it stood in the file; the sheet grows if needed |
| `python3 sheet.py copy FILE FROM TO` | copies the cell FROM into the cell TO, or into every cell of a range such as `B2:B9`; in a formula, references move along as in every spreadsheet: `=A1+$A$1` copied one row down is `=A2+$A$1` |
| `python3 sheet.py insert-row FILE N` | puts an empty row before row N; every reference to a cell in row N or below goes on pointing to the same cell, also with `$`, and a range grows if the row falls inside it |
| `python3 sheet.py delete-row FILE N` | takes row N out; references follow their cells; a reference to a cell in the deleted row becomes `#REF!` in the formula; a range shrinks, and becomes `#REF!` only if nothing is left of it |

`set`, `copy`, `insert-row` and `delete-row` print nothing and change the file.

**Formulas.** Numbers, texts in double quotes (`""` for a quote inside), `TRUE` and `FALSE`, references such as `B2`, `$B2`, `B$2`, `$B$2`, parentheses, and these operators, the ones that bind strongest first:

1. `-` and `+` in front
2. `%` behind (a hundredth)
3. `^` (from left to right)
4. `*` `/`
5. `+` `-`
6. `&` (joins texts)
7. `=` `<>` `<` `<=` `>` `>=`

Names of functions and cells may be written in small letters. Functions: `SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT` take any number of values and ranges such as `A1:B3`; in a range they use only the numbers and skip everything else but errors. `IF(test, then, else)` works out only the branch it needs; without `else` it gives `FALSE`. `ROUND(number, digits)` rounds half away from zero. `LEN(text)`, `UPPER(text)`, `IFERROR(value, instead)`.

An empty cell counts as 0 in sums and as an empty text in joins. A text that reads as a number counts as that number in arithmetic; any other text there is `#VALUE!`. `TRUE` counts as 1, `FALSE` as 0. Texts are compared without regard to capitals; a number is always less than a text.

**Errors are values.** `#DIV/0!` (also `AVERAGE` of nothing), `#VALUE!` (wrong kind of value, wrong number of arguments, a range where one value is needed), `#NAME?` (unknown function or name), `#REF!`, `#CYCLE!` (a cell that depends on itself, and each cell that depends on such a one), `#SYNTAX!` (a formula that cannot be read). A formula that uses an error gives that error, the first one from the left; only `IFERROR` catches it. A formula in one cell never stops the others from being shown, and the program must not crash on any content, however long the chain of cells that depend on each other (thousands of rows are usual).

**Printing.** Whole numbers without a decimal point, others with at most 10 significant digits and no zeros at the end (`0.1+0.2` is `0.3`), `TRUE` and `FALSE` in capitals.

If the command line is wrong (unknown command, no such cell name, a row number that is not a whole number of 1 or more, a missing file), the program prints one line on standard error, changes nothing and ends with exit code 2.

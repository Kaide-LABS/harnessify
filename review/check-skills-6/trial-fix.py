# The trial repair for the line "NOT CHECKED" (and for the rarer form [string]$env:...). Usage: python3 trial-fix.py <checkout>
# A trial, not finished code. It changes two lines in a copy.
import pathlib, sys


def put(name, old, new):
    p = pathlib.Path(sys.argv[1], "src/adapt", name)
    t = p.read_text()
    assert t.count(old) == 1, old
    p.write_text(t.replace(old, new))


put("started.ts", r"else if (/^\$/.test(w.text)) unchecked.add(w.text);", r"""else if (/^\$/.test(w.text)) unchecked.add(w.text.replace(/^(\$\{?[\w:]+\}?)[ \t]*\+?=.*$/s, "$1"));""")
put("shell.ts", r"const POWERSHELL_SETS = /(?:[\w-]*\{)?(", r"const POWERSHELL_SETS = /(?:[\w-]*\{)?(?:\[[\w.]{1,40}\])?(")

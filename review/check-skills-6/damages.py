# Ten small damages to the lines that changed since 84b21f0, one at a time, each in a copy of its own.
# Usage: python3 damages.py <checkout> <new empty folder>
import concurrent.futures as cf, pathlib, shutil, subprocess, sys

src, scratch = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
M = [
    ("shell", r"const RUNS_NEXT = /^(?:\.|iex|", r"const RUNS_NEXT = /^(?:iex|", "`. $x` runs what the variable holds"),
    ("shell", ".length >= 3;\n/** Without quotes", ".length >= 1;\n/** Without quotes", "how much a word has to look like a key"),
    ("shell", "|| LAUNCHER.test(programName(value)) ||", "||", "a known program behind ="),
    ("shell", r'if (w.text === "|" && /^\s*(?:iex', r'if (w.text === "~" && /^\s*(?:iex', "`$x | iex`"),
    ("shell", '(program && w.text.startsWith("%"))', "false", "cmd: %X% as a program"),
    ("text", r"""(?=\\\\?"|[|&\n]|$)""", r"""(?=\\\\?")""", "`set X=key&&` without quotes"),
    ("facts", "used.secret.get(n) === used.all.get(n)", "true", "a variable that is used elsewhere too"),
    ("facts", r"at === null && !/\\[xuU\r\n]/.test(raw) ?", "at === null ?", "escapes in a header"),
    ("check", 'x.endsWith(".") ? [x, withoutStop(x)] : [x]', "[x]", "the full stop"),
    ("inventory", "if (listed.unread !== undefined) unread", "if (false) unread", "a list that is a link"),
]


def run(i):
    f, a, b, what = M[i]
    d = scratch / f"d{i}"
    shutil.copytree(src / "src", d / "src")
    shutil.copy(src / "package.json", d)
    p = d / "src/adapt" / f"{f}.ts"
    t = p.read_text()
    if t.count(a) != 1:
        return f"{i+1:2} NOT APPLIED ({t.count(a)}) {what}"
    p.write_text(t.replace(a, b))
    hit = None
    for x in ["review5", "review4", "review3", "review2", "review", "look"]:
        r = subprocess.run(["node", "--no-warnings", "--test", "--test-reporter=tap", f"src/adapt/{x}.test.ts"], cwd=d, capture_output=True, text=True, timeout=200)
        if r.returncode:
            hit = x + ": " + next((l.strip()[7:90] for l in r.stdout.splitlines() if l.strip().startswith("not ok")), "?")
            break
    return f"{i+1:2} {'noticed ' if hit else 'SURVIVED'} {f}.ts: {what}" + (f"  <- {hit}" if hit else "")


with cf.ThreadPoolExecutor(3) as ex:
    for r in ex.map(run, range(len(M))):
        print(r, flush=True)

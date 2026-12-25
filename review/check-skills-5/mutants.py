# Damages the code that changed since 1936dd6 in small ways, one at a time, and runs the tests of the command until the first file fails.
# Usage: python3 mutants.py <checkout> <scratch folder> <lanes> [numbers]
import os, sys, shutil, subprocess, pathlib, concurrent.futures as cf
src, scratch, lanes = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), int(sys.argv[3])
M = [
("shell", "const HANDS_ON = /^(?:-[itdPq]*e|--env|--env-file)$/;", "const HANDS_ON = /^(?:-e|--env|--env-file)$/;", "`docker run -ie NAME`"),
("shell", "const CONTAINER = /^(?:docker|podman|nerdctl)$/i;", "const CONTAINER = /^(?:docker)$/i;", "podman and nerdctl hand on a variable"),
("shell", "!TAKES_ANY_OPTION.test(starter) && FOR_A_SECRET.test(w.text)", "false", "strict starters: the word behind --token"),
("shell", "!(step && looking) && ", "", "`npm exec x`: exec is a step"),
("shell", "!NO_CODE.test(starter) && ", "", "`ionice -c 3 x`"),
("text", "looksRandom(part);\n", "false;\n", "a random part in the path of an address in a variable"),
("text", "from: number, to: number): boolean {\n  let [low, high] = [0, all.length];", "from: number, to: number): boolean {\n  let [low, high] = [1, all.length];", "the first readable place is not asked"),
("facts", "started.includes(n)), raw:", "false), raw:", "a program named by a variable may lose a part of its address"),
("facts", "for (const n of odd)", "for (const n of [] as string[])", "variables with an odd name are not shown beside the command"),
("facts", "at === null ? undefined : true);", "undefined);", "a header that is not understood does not count in the first lines"),
("check", "|| piece.away !== undefined;", ";", "a plug-in that lies elsewhere counts as looked at"),
("check", "report.ahead?.(r);\n      const also", "const also", "the start of a long command is not told ahead"),
("check", "return !names.some(isNamed);", "return true;", "a README that another text names is a note"),
("check", "n === 0 || !/^(?!file:)", "n === 0 || !/^", "file: in a variable is not looked at"),
("inventory", "for (const at of local) {", "for (const at of [] as string[]) {", "lists in a folder are not read"),
("inventory", "[...new Set([root, project, dirname(dirname(file))])]", "[project]", "a relative list counts only from the start folder"),
("inventory", "if (typeof own === \"string\") keep(own, p);", "", "the list's own name does not count"),
("inventory", "...(listed.under === undefined ||", "...(true || listed.under === undefined ||", "metadata.pluginRoot is passed over"),
("inventory", "const path = inPlace[0] ?? recorded;", "const path = recorded === \"\" ? (inPlace[0] ?? \"\") : recorded;", "the copy in the record comes before the folder that runs"),
("inventory", "what(join(versions, v, \".orphaned_at\")) === \"none\"", "true", "(control: an old version is shown too; saying too much)"),
("inventory", "for (const f of managedFiles) readVariables(f);", "", "folders named by the organisation"),
("inventory", "for (const f of [\"settings.json\", \"remote-settings.json\"]) readVariables", "for (const f of [\"remote-settings.json\"]) readVariables", "folders named in the person's settings"),
("inventory", "if (MOVES_FOLDERS.test(n) &&", "if (false &&", "a project that names further folders is not mentioned"),
("inventory", "if (isObj(e.source)) {", "if (false) {", "a plug-in on GitHub in a local list: no address"),
("inventory", "addresses.add(addressOf(source));", "", "the address of a list is not named"),
("output", "const whole = u.cut === 0 && l.notices.length === 0;", "const whole = true;", "a plain 0 although something was not opened"),
("output", "if (rank(f.severity) < 2 && ++medium > MAX_MEDIUM) {", "if (++medium > MAX_MEDIUM) {", "high findings are left out after five kinds"),
("output", "const left = all.slice(shown)", "const left = all.slice(all.length)", "commands left out are not counted"),
("output", "if (rest.length > 0) out.push(`- and ${s(rest.reduce", "if (false) out.push(`- and ${s(rest.reduce", "blocks left out are not counted"),
("output", "r.hidden === true || /", "/", "two commands behind labels become one entry"),
("output", "(keep.some(([a, b]) => a < i + m.length && i < b) ? m : OWN)", "OWN", "different programs become one entry"),
("output", "top(b) - top(a)", "0", "the gravest does not come first"),
("pool", "child.on(\"close\", () => fail(", "child.on(\"exit\", () => fail(", "(control: the end may come before the last answer)"),
("tree", "if (GIT_STORE.test(rel)) return;", "", "the store of git is read as text"),
("place", "if (/^\\/+$/.test(p)) return null;", "", "`//` in a pattern is another computer"),
]
FILES = ["review4", "review3", "review2", "review", "look", "states", "hostile", "network", "marks", "header", "secrets", "ways"]
FILES = os.environ["FILES"].split(",") if "FILES" in os.environ else FILES # first the most telling ones, then the rest for those that survived
FILES = [x for x in FILES if (src / "src/adapt" / f"{x}.test.ts").exists()]
def run(i):
    f, a, b, what = M[i]
    d = scratch / f"m{i}"
    shutil.rmtree(d, ignore_errors=True)
    shutil.copytree(src, d, symlinks=True, ignore=shutil.ignore_patterns(".git", "review", "bench", "docs"))
    p = d / "src/adapt" / f"{f}.ts"
    t = p.read_text()
    if t.count(a) != 1:
        return f"{i+1:2} NOT APPLIED ({t.count(a)})  {what}"
    p.write_text(t.replace(a, b))
    hit = None
    for x in FILES:
        r = subprocess.run(["node", "--no-warnings", "--test", "--test-reporter=tap", f"src/adapt/{x}.test.ts"], cwd=d, capture_output=True, text=True, timeout=200)
        if r.returncode:
            hit = x + ": " + next((l.strip()[7:100] for l in r.stdout.splitlines() if l.strip().startswith("not ok")), "?")
            break
    return f"{i+1:2} {'noticed ' if hit else 'SURVIVED'}  {f}.ts: {what}" + (f"   <- {hit}" if hit else "")
which = [int(x) - 1 for x in sys.argv[4].split(',')] if len(sys.argv) > 4 else range(len(M)) # numbers, from 1
with cf.ThreadPoolExecutor(lanes) as ex:
    for r in ex.map(run, which):
        print(r, flush=True)

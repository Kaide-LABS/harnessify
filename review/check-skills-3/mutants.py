# Damages the code in small ways, one at a time, and runs the tests of the command until the first file fails. Usage: python3 mutants.py <checkout> <scratch folder> <lanes>
import sys, shutil, subprocess, pathlib, concurrent.futures as cf
src, scratch, lanes = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), int(sys.argv[3])
M = [("place", "[path, resolve(path)].some", "[path].some", "only the path as written is judged"), ("place", "check(readlinkSync(path))", "readlinkSync(path)", "the target of a link is not judged"), ("place", 'return `${mount[1]}/${mount[2] ?? ""}`;', "return null;", "automount folders are ordinary"),
("place", 'if (device !== null) return', 'if (false) return', "device paths of Windows are ordinary"), ("scanner", ".filter((d) => isAbsolute(d))", "", "relative and empty entries of PATH count"), ("scanner", "const forms = [path, real(path, gate)];", "const forms = [path];", "a link to a planted SkillSpector is not seen"),
("look", "[...inventory.pieces, ...(everything?.pieces ?? [])]", "[...inventory.pieces]", "installed plug-ins do not count when one folder is named"), ("started", 'SYSTEM.test(posix.normalize(word.replaceAll("\\\\", "/")))', "SYSTEM.test(word)", "/bin/../x is a program of the system"), ("started", "prefix|project)|-C)", "prefix|project))", "-C is unknown"),
("started", "if (gate.far(raw) || (word", "if ((word", "the raw word is not judged"), ("started", "(spent += st.size) > MAX_ALL", "(spent += st.size) > Infinity", "no limit of 1 GB"), ("screens", "!DO_IT.test(w.text)", "true", "an order before a quote counts as an example"), ("screens", "w.text, weaker || undefined)", "w.text)", "weaker by a quote is not said"),
("facts", "} else if (when === undefined) r.find(6, \"LOW\"", "} else if (false) r.find(6, \"LOW\"", "an ordinary variable has no note"), ("facts", 'if (cmd === "" && isObj(get(v, "headers")))', "if (false)", "variables that a hook sends are not named"), ("inventory", "git === undefined || closed(git)", "git === undefined", ".git file: the text is not judged first"), ("inventory", 'if (lacks("agents"))', "if (false)", "sub-agents of the main checkout are missing"),
("output", "if (u.cut > 0)", "if (false)", "the first lines do not say that more may be missing"), ("check", "unchecked: [NO_TIME]", "unchecked: []", "no sign that the files behind were not looked for"), ("text", 'const END = "\\\\s\\"\'`|;&<>(){}$";', 'const END = "\\\\s\\"\'`|;&<>";', "a label may cover $( )"), ("mentions", '(l[f.end] === "(" && !f.link) || ', "", "a call in code is a program"), ("states", "if (notes.length === 0) return", "if (true) return", "passed does not say that there are notes")]
FILES = ["network", "review2", "review", "look", "states", "hostile", "marks", "header"]
def run(i):
    f, a, b, what = M[i]; d = scratch / f"m{i}"; shutil.copytree(src, d, symlinks=True, ignore=shutil.ignore_patterns(".git", "review")); p = d / "src/adapt" / f"{f}.ts"; t = p.read_text()
    if t.count(a) != 1: return f"{i+1:2} NOT APPLIED ({t.count(a)})  {what}"
    p.write_text(t.replace(a, b)); hit = None
    for x in FILES:
        r = subprocess.run(["node", "--no-warnings", "--test", "--test-reporter=tap", f"src/adapt/{x}.test.ts"], cwd=d, capture_output=True, text=True, timeout=200)
        if r.returncode: hit = x + ": " + next((l.strip()[7:100] for l in r.stdout.splitlines() if l.strip().startswith("not ok")), "?"); break
    shutil.rmtree(d); return f"{i+1:2} {'noticed ' if hit else 'SURVIVED'}  {f}.ts: {what}" + (f"   <- {hit}" if hit else "")
with cf.ThreadPoolExecutor(lanes) as ex:
    for r in ex.map(run, range(len(M))): print(r, flush=True)

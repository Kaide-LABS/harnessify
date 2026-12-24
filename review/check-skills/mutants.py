#!/usr/bin/env python3
"""Check 7: do the author's tests notice when the code is weakened? Usage: mutants.py <checkout of the reviewed branch>. Works on copies only. Optional: first and last number of the changes to try."""
import subprocess, shutil, sys, tempfile, os
from concurrent.futures import ThreadPoolExecutor
SRC = os.path.abspath(sys.argv[1]); FROM = int(sys.argv[2]) if len(sys.argv) > 2 else 0; TO = int(sys.argv[3]) if len(sys.argv) > 3 else 99
M = [
 ("all hooks ignored", "facts.ts", "if (events === null || events === undefined) return;", "return;"),
 ("hooks in headers ignored", "facts.ts", 'hookFacts(get(header, "hooks"), role.agent ? 2 : 1, file, src, r);', ""),
 ("load-time commands ignored", "facts.ts", "  loadCommands(src, file, role.rendered, r);\n", ""),
 ("connector commands ignored", "facts.ts", 'if (cmd !== "") r.run({ check: 4, when: `to start the ${who}', 'if (false) r.run({ check: 4, when: `to start the ${who}'),
 ("monitors ignored", "facts.ts", 'if (role === "monitors") return monitorFacts(v, file, src, r);', ""),
 ("language servers ignored", "facts.ts", 'if (role === "lsp") return lspFacts(v, file, src, r);', ""),
 ("header doubt swallowed", "facts.ts", "if (role.rendered || role.agent || /\\b(?:hooks", "if (false && /\\b(?:hooks"),
 ("doubled header field accepted", "header.ts", 'if (key === "<<" || key in out)', 'if (key === "<<")'),
 ("partial scan counts as whole", "scanner.ts", 'if (whole.is_complete !== true || whole.status !== "complete") {', "if (false) {"),
 ("scanner version not compared", "scanner.ts", "if (meta.skillspector_version !== SCANNER_VERSION)", "if (false)"),
 ("scanner keeps the real environment", "scanner.ts", "const env: NodeJS.ProcessEnv = { PATH:", "const env: NodeJS.ProcessEnv = { ...process.env, PATH:"),
 ("scanner may come from the project", "scanner.ts", "isAbsolute(d) && !inside(d, project)", "isAbsolute(d)"),
 ("secrets not masked", "text.ts", "visible(maskSecrets(whole ? s : s.slice(0, MASK_LIMIT)))", "visible(whole ? s : s.slice(0, MASK_LIMIT))"),
 ("control characters not shown as codes", "text.ts", "const t = visible(maskSecrets(whole ? s : s.slice(0, MASK_LIMIT)));", "const t = maskSecrets(whole ? s : s.slice(0, MASK_LIMIT));"),
 ("checking process without its fence", "pool.ts", '"--permission", "--allow-fs-read=*", ', ""),
 ("links followed", "tree.ts", "else if (st.isSymbolicLink()) {", "else if (false) {"),
 ("acceptance survives a change", "look.ts", "let accepted = same ? [...before.accepted] : [];", "let accepted = [...(before?.accepted ?? [])];"),
 ("unfinished checks still pass", "states.ts", "if (!ownWhole || scanner.status", "if (scanner.status"),
]
def one(m):
    name, f, a, b = m
    d = tempfile.mkdtemp(prefix="rv-mut-"); r = os.path.join(d, "r")
    try:
        shutil.copytree(SRC, r, ignore=shutil.ignore_patterns(".git", "bench"))
        p = os.path.join(r, "src/adapt", f); s = open(p, encoding="utf-8").read()
        if s.count(a) != 1: return f"?? {name}: text found {s.count(a)} times"
        open(p, "w", encoding="utf-8").write(s.replace(a, b))
        o = subprocess.run(["node", "--no-warnings", "--test"] + [f"src/adapt/{t}.test.ts" for t in ("states", "header", "marks", "look", "hostile")], cwd=r, capture_output=True, text=True, timeout=75, start_new_session=True).stdout
        bad = [l[7:].split(" - ", 1)[-1][:60] for l in o.splitlines() if l.startswith("not ok")]
        return f"{'noticed ' if bad else 'MISSED  '} {name}  ({len(bad)} tests fail)"
    except subprocess.TimeoutExpired: return f"noticed  {name}  (the test run does not end; stopped after 75 s)"
    finally: shutil.rmtree(d, ignore_errors=True)
with ThreadPoolExecutor(3) as ex:
    for r in ex.map(one, M[FROM:TO]): print(r, flush=True)

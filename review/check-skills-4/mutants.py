# Damages the changed code in small ways, one at a time, and runs the tests of the command until the first file fails. Usage: python3 mutants.py <checkout> <scratch folder> <lanes>
import sys, shutil, subprocess, pathlib, concurrent.futures as cf
src, scratch, lanes = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), int(sys.argv[3])
M = [
("shell", '(option || step ||', '(step ||', "an option may no longer take the next word as its value"),
("shell", 'if (depth > 4) return out;', 'if (depth > 0) return out;', "commands inside commands are not read"),
("shell", 'if (w.text === "--" && ENDS_THERE.test(starter)) looking = false;', '', "`cargo run -- x`: what follows counts as a name"),
("shell", 'const script = RUNS_SCRIPTS.test(starter) && SCRIPT_NAME.test(w.text);', 'const script = false;', "`node -r a b.js --token x`: the script does not end the search"),
("shell", 'const key = /:\\/\\/[^\\s/?#]*@/.exec(command.slice(from, to));', 'const key = null as RegExpExecArray | null;', "a sign-in inside a kept address is shown"),
("shell", 'const ask = /:\\/\\/[^?]*\\?/.exec(command.slice(from, end));', 'const ask = null as RegExpExecArray | null;', "what stands behind ? in a kept address is shown"),
("shell", 'for (const i of inserted(raw)) out.push(', 'for (const i of [] as { text: string; at: number }[]) out.push(', "programs in $( ) may be covered"),
("text", 'if (/[ \\t]["\']?$/.test(keep) && HOST.test(value)) continue;', '', "`curl --anyauth HOST` hides the computer"),
("text", '|| NO_OPTION.test(text.slice(Math.max(0, m.index - 40), from))', '', "`--no-auth x` hides x"),
("text", 'return whole && reading === "command" ?', 'return false ?', "the end of a long command is not shown"),
("text", '&& !SCRIPT_END.test(text.slice(from + m.index + m[0].length, from + m.index + m[0].length + 6))', '', "a random-looking name of a script is hidden"),
("check", 'if (rawCommands.some((o) => o.key === key &&', 'if (runs.some((o) => o.command === show(r.command, undefined, "command")) || rawCommands.some((o) => o.key === key &&', "commands are compared after hiding"),
("check", '...(hidden ? { hidden } : {})', '', "it is not said that something is hidden"),
("check", 'cut ||= mayRun === true;', '', "the first lines do not count a piece with an unread part"),
("check", 'commandsOnly.add(f.path);\n      t = hostText(f.bytes);', 'continue;', "files that are no clean text are not read for commands"),
("check", "...also.flatMap((b) => (b.raw === undefined ? [] : [b.raw]))", "", "what stands beside a command is not checked"),
("facts", 'const named = text(o.type) || shape.otherwise;', 'const named = text(get(o, "type")) || shape.otherwise;', "`Type` counts like `type`"),
("facts", "sure && others.has(k)", "others.has(k)", "`the AI tool does not use this` is said although nobody knows"),
("facts", 'if (also.length > MAX_BESIDE)', 'if (false)', "more than 30 fields: the rest is not mentioned"),
("facts", "...(started.includes(n) ? { starts: true as const } : {})", "", "a variable that names the program may be hidden"),
("facts", "NO_FILTER.test(event)", "false", "a filter that Claude Code ignores is shown as one"),
("facts", "if (found === 0) odd(", "if (false) odd(", "a hook of an unknown form is passed over"),
("inventory", 'return enabled.get(`${typeof own === "string" && own !== "" ? own : basename(folder)}@${source}`) ?? true;', 'return enabled.get(`${basename(folder)}@${source}`) ?? true;', "a plug-in looks switched off by the name of its folder"),
("inventory", 'if (git === "link") linked ??= [...out];', 'if (git === "link") return out;', "a dead .git link ends the search"),
("inventory", 'door([path, resolve(path), home, realOwn(home), process.cwd()]).real(resolve(path))', 'realpathSync(resolve(path))', "a typed folder is opened wherever its links lead"),
("inventory", 'else id += "|2";', 'else return;', "a second connector of the same name is dropped"),
("inventory", 'if (dirname(d) === d) break;\n  }', 'break;\n  }', ".mcp.json above the project is not looked for"),
("output", "grave(b) - grave(a) ||", "", "the gravest command does not come first"),
("output", "if (l.notices.length > 0) out.push(`  Not everything", "if (false) out.push(`  Not everything", "the first lines do not say that something was not looked at"),
("tree", 'b.toString("utf16le")', 'b.toString("latin1")', "UTF-16 is not read"),
("started", 'if (expecting) {\n      const set', 'if (expecting) {\n      if (/^OUT=/.test(w.text)) continue;\n      const set', "(control: harmless, should survive)"),
]
FILES = ["review3", "review2", "look", "network", "review", "states", "hostile", "marks", "header"]
def run(i):
    f, a, b, what = M[i]; d = scratch / f"m{i}"; shutil.copytree(src, d, symlinks=True, ignore=shutil.ignore_patterns(".git", "review")); p = d / "src/adapt" / f"{f}.ts"; t = p.read_text()
    if t.count(a) != 1: shutil.rmtree(d); return f"{i+1:2} NOT APPLIED ({t.count(a)})  {what}"
    p.write_text(t.replace(a, b)); hit = None
    for x in FILES:
        r = subprocess.run(["node", "--no-warnings", "--test", "--test-reporter=tap", f"src/adapt/{x}.test.ts"], cwd=d, capture_output=True, text=True, timeout=200)
        if r.returncode: hit = x + ": " + next((l.strip()[7:100] for l in r.stdout.splitlines() if l.strip().startswith("not ok")), "?"); break
    shutil.rmtree(d); return f"{i+1:2} {'noticed ' if hit else 'SURVIVED'}  {f}.ts: {what}" + (f"   <- {hit}" if hit else "")
with cf.ThreadPoolExecutor(lanes) as ex:
    for r in ex.map(run, range(len(M))): print(r, flush=True)

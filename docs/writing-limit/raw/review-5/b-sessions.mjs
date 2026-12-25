import * as L from "./lib.mjs"; import { join } from "node:path"; import { existsSync, readFileSync, readdirSync, chmodSync, writeFileSync, renameSync } from "node:fs";
const { desk, run, session, file, units, say, use, bash, PLAN, put, tmp, repo, done, git } = L;
const res = (s, key = "GO") => (s.asked.filter((a) => a.messages.some((m) => L.textOf(m.content).includes(key))).at(-1)?.messages ?? []).flatMap((m) => Array.isArray(m.content) ? m.content.filter((c) => c.type === "tool_result").map((c) => `${c.is_error ? "ERR " : ""}${L.textOf(c.content).slice(0, 260)}`) : []);
const led = (d) => d.ledger().map((l) => [l.task.slice(-4), l.verdict, l.counted, l.estimate, l.refusals, l.send_backs_used, l.notes.join("|")].join(" "));
const count = (text, re) => (text.match(re) ?? []).length;
const hookIn = (event, command) => ({ hooks: { [event]: [{ hooks: [{ type: "command", command }] }] } });
await L.scenarios({
  async "another Stop hook that also sends back once; code written after it"() {
    const mark = join(tmp(), "m"); const cmd = `test -e ${mark} && exit 0; touch ${mark}; echo '{"decision":"block","reason":"OTHERS: run the tests"}'`;
    const d = desk({ claude: hookIn("Stop", cmd) });
    const s = await run(d, [[file(d, "b.ts", units(1000))], [say("ready")], [file(d, "c.ts", units(6000, "c"))], [say("ready")]]);
    return { requests: s.asked.length, c: existsSync(join(d.dir, "c.ts")), notices: s.notices(), ledger: led(d) };
  },
  async "another Stop hook that always sends back"() {
    const d = desk({ claude: hookIn("Stop", `echo '{"decision":"block","reason":"OTHERS: again"}'`) });
    const s = await run(d, [[PLAN(2000)], [bash(`node -e 'let s="";for(let i=0;i<1000;i++)s+="let v"+i+" = "+i+";\\n";fs.writeFileSync("b.ts",s)'`)]]);
    return { requests: s.asked.length, ours: count(s.final(), /Size check: /g), theirs: count(s.final(), /OTHERS: again/g), notices: s.notices().map((n) => n.slice(0, 200)), ledger: led(d) };
  },
  async "a prompt sent while a turn runs"() {
    const d = desk(); const s = await session(d, { GO: [[PLAN(3000)], [bash("sleep 3")], [file(d, "b.ts", units(1000))], [say("ready")], [say("ready2")]] });
    s.send("GO"); await s.until((l) => /sleep 3/.test(JSON.stringify(l.message?.content ?? ""))); s.send("and also this"); await s.until(done);
    await s.end(); return { ledger: led(d), notices: s.notices(), requests: s.asked.length };
  },
  async "resume and fork"() {
    const d = desk(); const s = await run(d, [[file(d, "b.ts", units(1000))], [say("ready")]]); const id = s.id();
    const r = await run(d, [[file(d, "c.ts", units(500, "c"))], [say("ready")]], { args: ["--resume", id] }, ["more"]);
    const f = await run(d, [[file(d, "e.ts", units(500, "e"))], [say("ready")]], { args: ["--resume", id, "--fork-session"] }, ["more"]);
    return { same: r.id() === id, first: [count(r.final(), /This project measures/g), count(f.final(), /This project measures/g)], ledger: led(d) };
  },
  async "clear"() {
    const d = desk(); const s = await session(d, { GO: [[PLAN(3000)], [file(d, "b.ts", units(1000))], [say("ready")]], AFTER: [[file(d, "c.ts", units(500, "c"))], [say("ready")]] });
    s.send("GO"); await s.until(done); s.send("/clear"); await s.until((l) => done(l) || l.subtype === "init"); await new Promise((r) => setTimeout(r, 1500)); s.send("AFTER"); await s.until(done); await s.end();
    return { first: count(s.final("AFTER"), /This project measures/g), ledger: led(d) };
  },
  async "plan mode"() {
    const d = desk(); const s = await run(d, [[PLAN(3000)], [file(d, "b.ts", units(1000))], [say("the plan is …")]], { mode: "plan" }); return { r: res(s), n: s.notices(), ledger: led(d) };
  },
  async "sub-agent in the background"() {
    const d = desk(); const s = await session(d, { SUB: [[bash("sleep 3")], [file(d, "sub.ts", units(2000, "s"))], [say("part one")]], GO: [[PLAN(3000)], [use("Agent", { description: "a part", prompt: "SUB: write", subagent_type: "general-purpose", run_in_background: true })], [say("waiting")], [file(d, "m.ts", units(500, "m"))], [say("ready")]] });
    s.send("GO"); await s.until(done); const early = led(d); await s.until(done).catch(() => 0); await s.end(); return { early, ledger: led(d), notices: s.notices() };
  },
  async "sub-agent in a worktree of its own"() {
    const d = desk(); const s = await run(d, [[use("Agent", { description: "a part", prompt: "SUB: write", subagent_type: "general-purpose", isolation: "worktree", run_in_background: false })], [say("ready")]], { script: { SUB: [[bash("pwd")], [PLAN(3000)], (a) => { const dir = /\/\S*\/\.claude\/worktrees\/agent-\w+/.exec(a.messages.map((m) => L.textOf(m.content)).join("\n"))?.[0]; return [use("Write", { file_path: `${dir}/sub.ts`, content: units(5000, "s") })]; }, [say("part one")]] } });
    return { sub: res(s, "SUB: write"), notices: s.notices(), ledger: led(d) };
  },
  async "a session started in a worktree"() {
    const d = desk(); git(d.dir, "worktree", "add", "-q", ".claude/worktrees/w", "-b", "w"); const cwd = join(d.dir, ".claude/worktrees/w");
    const s = await run(d, [[PLAN(3000)], [use("Write", { file_path: join(cwd, "b.ts"), content: units(9000) })], [say("ready")]], { cwd }); return { first: count(s.final(), /This project measures/g), r: res(s), notices: s.notices() };
  },
  async "edit with replace_all, notebook, moved file, new file by Edit, outside"() {
    const out = {};
    const base = () => repo({ "a.ts": "let a = 1;\n", "r.ts": Array.from({ length: 400 }, (_, i) => `f${i}(X);\n`).join(""), "big.ts": units(4000, "big"), "n.ipynb": JSON.stringify({ cells: [{ cell_type: "code", id: "c1", metadata: {}, outputs: [], execution_count: null, source: ["a = 1\n"] }], metadata: { language_info: { name: "python" } }, nbformat: 4, nbformat_minor: 5 }) });
    const read = (d, n) => use("Read", { file_path: join(d.dir, n) });
    let d = desk({ dir: base() }), s = await run(d, [[PLAN(1600)], [read(d, "r.ts")], [use("Edit", { file_path: join(d.dir, "r.ts"), old_string: "X", new_string: "p, q, r, s", replace_all: true })], [use("Edit", { file_path: join(d.dir, "r.ts"), old_string: "f1(X)", new_string: "f1(p, q)" })], [say("x")]]);
    out.replace_all = [res(s).slice(2), s.notices()];
    d = desk({ dir: base() }); s = await run(d, [[PLAN(1600)], [bash("mv big.ts moved.ts")], [read(d, "moved.ts")], [use("Edit", { file_path: join(d.dir, "moved.ts"), old_string: "let big1 = 1;", new_string: "let big1 = 2;\nlet k = 9;" })], [bash("git mv r.ts r2.ts")], [use("Write", { file_path: join(d.dir, "x.ts"), content: units(1500, "x") })], [say("x")]]);
    out.moved = [res(s).slice(3), s.notices()];
    d = desk({ dir: base() }); s = await run(d, [[PLAN(1600)], [read(d, "n.ipynb")], [use("NotebookEdit", { notebook_path: join(d.dir, "n.ipynb"), cell_id: "c1", new_source: units(3000, "n"), edit_mode: "replace" })], [say("x")], [say("x")]]);
    out.notebook = [res(s).slice(2), s.notices()];
    const o = tmp(); d = desk({ dir: base() }); s = await run(d, [[PLAN(1600)], [use("Edit", { file_path: join(d.dir, "new.ts"), old_string: "", new_string: units(2000, "e") })], [use("Write", { file_path: join(o, "o.ts"), content: units(9000) })], [say("x")]], { args: ["--add-dir", o] });
    out.newByEdit = [res(s).slice(1), s.notices()];
    return out;
  },
  async "fifty prompts that are only questions"() {
    const d = desk(); const p = Array.from({ length: 50 }, (_, i) => (i ? `q${i}` : "GO")); const s = await run(d, [], {}, p);
    const ends = s.out.filter(done).map((l) => l.at); const gaps = ends.slice(1).map((e, i) => e - ends[i]);
    return { notices: s.notices().length, first: gaps.slice(0, 5), last: gaps.slice(-5), texts: count(s.final(), /This project measures/g), ledger: d.ledger().length };
  },
  async "git status of the project's own state after a session with a worktree sub-agent and a stop"() { const d = desk(); await run(d, [[file(d, "b.ts", units(100))], [say("x")]]); return git(d.dir, "status", "--porcelain"); },
});

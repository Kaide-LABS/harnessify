// Consent, forgetting, harm. Each check says what was tried and what came out. node --no-warnings docs/adapt/raw/review/attacks.mjs [name...]     Everything in throw-away folders.
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { appendFileSync, chmodSync, existsSync, mkdirSync, openSync, writeSync, closeSync, readFileSync, readdirSync, renameSync, statSync, symlinkSync, writeFileSync, cpSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
// ADAPT_ROOT: another copy of the repository, for example one with repairs.patch
const { CLI, Desk, git, print, put, tmp } = await import(pathToFileURL(join(process.env.ADAPT_ROOT ?? fileURLToPath(new URL("../../../../", import.meta.url)), "src/adapt/collect/testkit.ts")).href);
const ms = (work) => { const t = Date.now(); work(); return Date.now() - t; };
const soon = () => new Date(Date.now() + 1000);
const run = (d, args, more = {}) => new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", CLI, ...args], { env: { ...d.env, ...more }, cwd: d.home, stdio: ["ignore", "pipe", "pipe"] }); let o = ""; p.stdout.on("data", (b) => (o += b)); p.stderr.on("data", (b) => (o += b)); p.on("close", () => ok(o)); });
const has = (d, w) => (d.kept().includes(w) ? "IN THE STORE" : "not in the store");
const T = {
  "a folder above other projects, or a home folder that is in git": () => {
    const d = new Desk(); const home = d.home; git(home, "init", "-q"); mkdirSync(join(home, "notes"));
    const said = execFileSync(process.execPath, ["--no-warnings", CLI, "on", "hooks", "--project", join(home, "notes")], { env: d.env, encoding: "utf8" }).split("\n")[0];
    const other = join(home, "work/client"); put(other, { "a.txt": "x" }); git(other, "init", "-q");
    const s = d.session(soon()); s.prompt("PLANTED said in the client project").answer();
    d.hook("Stop", s, { cwd: other }, { CLAUDE_PROJECT_DIR: other });
    return `on in ~/notes answers "${said.replace(home, "~")}"; a prompt in ~/work/client, its own git project: ${has(d, "PLANTED")}`;
  },
  "a session that moves to a project that is off, read by history": () => {
    const d = new Desk(); const s = d.session().prompt("hello").answer(); s.line({ type: "user", promptId: "x", cwd: "/somewhere/else", message: { role: "user", content: "PLANTED said elsewhere" }, origin: { kind: "human" }, promptSource: "typed" });
    d.ok("on", "history"); return has(d, "PLANTED");
  },
  "off, then a running session": () => { const d = new Desk(); d.ok("on", "hooks"); const s = d.session(soon()).prompt("one").answer(); d.hook("Stop", s); cpSync(dirname(d.hookFile()), join(d.home, "old"), { recursive: true }); d.ok("off"); s.prompt("PLANTED after off").answer(); spawnSync(process.execPath, ["--no-warnings", join(d.home, "old/hook.mjs"), d.store], { input: d.payload("Stop", s), env: d.env }); return has(d, "PLANTED"); },
  "off and on again: what was said in between": () => { const d = new Desk(); d.ok("on", "hooks"); const s = d.session(soon()).prompt("one").answer(); d.hook("Stop", s); d.ok("off"); s.now = Date.now(); s.prompt("PLANTED in between").answer(); spawnSync("sleep", ["3"]); d.ok("on", "hooks"); d.hook("Stop", s); return has(d, "PLANTED"); },
  "after off, names of files that Claude edited": () => {
    const d = new Desk(); d.ok("on", "hooks"); d.ok("on", "git"); const s = d.session(soon()).prompt("one").edit("acme-merger-plan.ts", "alpha one\nbeta two\ngamma three\n").answer(); d.hook("Stop", s); d.ok("off");
    const f = join(d.folder, "git-waiting.json"); const a = JSON.parse(readFileSync(f)); a[0].at -= 40 * 86_400_000; writeFileSync(f, JSON.stringify(a)); // forty days go by
    d.ok("count"); d.ok("status"); return `forty days after off, name of the file: ${has(d, "acme-merger-plan")}`;
  },
  "about: a password typed into `ask`, and its age": () => {
    const d = new Desk(); d.ok("on", "about"); d.adapt(["ask", "--yes"], "tester, my password is Winter2031\n\n\n");
    const f = join(d.folder, "about-answers.txt"); execFileSync("touch", ["-d", "400 days ago", f]); const e = join(d.folder, "events.jsonl"); writeFileSync(e, readFileSync(e, "utf8").replace(/"expires_at":"[^"]+"/g, '"expires_at":"2020-01-01T00:00:00.000Z"')); d.ok("count");
    return `password as typed: ${has(d, "Winter2031")}; after more than a year: ${d.events().length} events, answers.txt still holds ${readFileSync(f, "utf8").includes("tester") ? "the answer" : "nothing"}`;
  },
  "forget everything while count reads": async () => {
    const d = new Desk(); d.ok("on", "history"); const s = d.session();
    let big = ""; for (let i = 0; i < 40_000; i++) big += JSON.stringify({ type: "user", isSidechain: false, uuid: `u${i}`, timestamp: new Date().toISOString(), cwd: d.project, sessionId: s.id, promptId: `p${i}`, message: { role: "user", content: `PLANTED prompt number ${i} please` }, origin: { kind: "human" }, promptSource: "typed" }) + "\n";
    appendFileSync(s.file, big); const c = run(d, ["count", "--project", d.project]); await new Promise((r) => setTimeout(r, 900));
    const f = await run(d, ["forget", "everything", "--yes"]); await c;
    const left = existsSync(d.store) ? Object.keys(print(d.store)) : [];
    return `it says "${f.slice(0, 33)}"; left afterwards: ${left.length} files, ${left.reduce((n, x) => n + statSync(x).size, 0)} bytes, prompts ${left.some((x) => readFileSync(x, "utf8").includes("PLANTED")) ? "AMONG THEM" : "not among them"}`;
  },
  "forget everything while hooks run": async () => {
    let bad = 0; const n = 12;
    for (let i = 0; i < n; i++) { const d = new Desk(); d.ok("on", "hooks"); const s = d.session(soon()).prompt("PLANTED").answer(); const f = run(d, ["forget", "everything", "--yes"]); const h = []; for (let k = 0; k < 6; k++) { h.push(d.later("Stop", s)); await new Promise((r) => setTimeout(r, 25)); } await Promise.all([f, ...h]); if (existsSync(d.store) && Object.keys(print(d.store)).length > 0) bad++; }
    return `files are left in ${bad} of ${n} tries`;
  },
  "forget an event: does a half-written copy keep it": () => { const d = new Desk(); d.session().prompt("PLANTED secret").answer(); d.ok("on", "history"); const e = join(d.folder, "events.jsonl"); writeFileSync(`${e}.0b0b0b0b-0000-4000-8000-000000000000.tmp`, readFileSync(e)); const id = d.events().find((r) => r.text)?.id; d.ok("forget", id); d.ok("count"); return `events.jsonl.*.tmp of a killed hook is kept: ${has(d, "PLANTED")}`; },
  "forget an event, then the files are read again, twice at once": async () => { const d = new Desk(); const s = d.session().prompt("PLANTED secret").answer(); d.ok("on", "history"); const id = d.events().find((r) => r.text)?.id; const c = [run(d, ["count", "--project", d.project]), run(d, ["count", "--project", d.project])]; const f = await run(d, ["forget", id, "--project", d.project]); await Promise.all(c); s.prompt("more").answer(); d.ok("count"); return `${f.trim().slice(0, 40)}; ${has(d, "PLANTED")}`; },
  "a project that was renamed": () => {
    const d = new Desk(); d.session().prompt("PLANTED").answer(); d.ok("on", "history"); d.ok("on", "hooks"); const old = d.project; renameSync(old, `${old}2`);
    const a = spawnSync(process.execPath, ["--no-warnings", CLI, "forget", "project", "--yes", "--project", `${old}2`], { env: d.env, encoding: "utf8" }); const b = spawnSync(process.execPath, ["--no-warnings", CLI, "off", "--project", old], { env: d.env, encoding: "utf8" });
    return `forget at the new place: "${a.stderr.trim().replace(d.home, "")}"; off at the old one: "${b.stderr.trim()}"; ${has(d, "PLANTED")}`;
  },
  "a link in the project, a worktree elsewhere": () => { const d = new Desk(); d.ok("on", "hooks"); const w = join(d.home, "tree"); git(d.project, "worktree", "add", "-q", w); const s = d.session(soon()).prompt("PLANTED").answer(); d.hook("Stop", s, { cwd: w }, { CLAUDE_PROJECT_DIR: w }); return `worktree elsewhere: ${has(d, "PLANTED")}`; },
  "free words in fields that Claude Code or Claude fills": () => {
    const d = new Desk(); const s = d.session(); const t = (n) => `PLANTED${n} contents of a file`; s.prompt("go", { promptId: t(1) }); s.turn = t(1); s.tool("Skill", { skill: t(2) }, "x", {}, true).tool(t(3), {}, "x", {}, true).answer(); s.line({ type: "assistant", sessionId: t(4), message: { role: "assistant", content: [{ type: "text", text: "x" }] } }); s.prompt("next", { sessionId: t(5) });
    d.ok("on", "history"); return [1, 2, 3, 4, 5].map((n) => `${["promptId -> ref", "Skill input", "tool name", "sessionId", "sessionId"][n - 1]}: ${has(d, `PLANTED${n}`)}`).join("; ");
  },
  "many damaged lines in the log, a failure, a refusal: words in the state files": () => { const d = new Desk(); d.ok("on", "hooks"); const s = d.session(soon()).raw('{"type":"user" PLANTED broken').prompt("ok").answer(); d.hook("Stop", s); put(d.store, { "never-store.txt": "x\n" }); chmodSync(join(d.store, "never-store.txt"), 0); return `${has({ kept: () => readFileSync(join(d.folder, "events.jsonl"), "utf8") + readFileSync(join(d.folder, "hooks-sessions.json"), "utf8") }, "PLANTED")}`; },
  "who can read the files": () => { const d = new Desk(); process.umask(0); d.session().prompt("x").edit("b.ts", "a b c d\n").answer(); for (const x of ["history", "hooks", "git", "about"]) d.ok("on", x); d.adapt(["ask", "--yes"], "a\nb\n\n"); d.hook("Stop", d.session(soon()).prompt("y").answer()); const m = (f) => (statSync(f).mode & 0o777).toString(8); const all = readdirSync(d.store, { recursive: true }).map((f) => join(d.store, f)); return `folder ${m(d.store)}, inside ${[...new Set(all.map(m))].join(", ")}; the copy of the program: ${m(d.hookFile())}`; },
  "a huge session file: time of each hook": () => {
    const d = new Desk(); d.ok("on", "hooks"); d.ok("on", "git"); const s = d.session(soon()).prompt("one").answer(); const fd = openSync(s.file, "a"); const line = Buffer.from(JSON.stringify({ type: "user", isSidechain: false, uuid: "u", timestamp: soon().toISOString(), cwd: d.project, sessionId: s.id, promptId: "p", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t", content: "x".repeat(200_000) }] } }) + "\n"); const many = Buffer.concat(Array(50).fill(line)); for (let i = 0; i < 80; i++) writeSync(fd, many); closeSync(fd);
    const t = [ms(() => d.hook("SessionStart", s)), ms(() => d.hook("SessionEnd", s)), ms(() => d.hook("SessionEnd", s))]; return `${Math.round(statSync(s.file).size / 1e6)} MB: first ${t[0]} ms, end of the session ${t[1]} ms, again ${t[2]} ms`;
  },
  "a hostile session line: many short lines, deep nesting, a slow pattern": () => { const d = new Desk(); d.ok("on", "hooks"); const s = d.session(soon()); s.prompt("<system-reminder>".repeat(60_000)); s.prompt("<pasted_content>".repeat(60_000)); const a = ms(() => d.hook("Stop", s)); const s2 = d.session(soon()); s2.prompt("x"); s2.tool("Bash", { command: "git " + "a ".repeat(100_000) }, "x"); return `Stop ${a} ms with repeated open marks; ${ms(() => d.hook("Stop", s2))} ms with a long command`; },
  "one broken source file, and off": () => { const root = join(tmp(), "copy"); cpSync(join(dirname(CLI), "../../.."), root, { recursive: true, filter: (f) => !/node_modules|\.git$|\/\.git\//.test(f) }); const d = new Desk(); d.ok("on", "hooks"); writeFileSync(join(root, "src/adapt/collect/sources/calendar.ts"), "export const helper = 1;\n"); const r = spawnSync(process.execPath, ["--no-warnings", join(root, "src/adapt/collect/cli.ts"), "off", "--project", d.project], { env: d.env, encoding: "utf8" }); return `off: status ${r.status}, ${(r.stderr || r.stdout).split("\n").find((l) => /Error|Off/.test(l))}`; },
  "broken store, no rights, full": () => {
    const d = new Desk(); d.ok("on", "hooks"); const s = d.session(soon()).prompt("one").answer(); const out = [];
    const t = (n, w) => { w(); const r = d.hook("SessionEnd", s); out.push(`${n}: ${r.status} "${r.out}${r.err}"`); }; const cfg = readFileSync(join(d.store, "config.json"));
    t("damaged settings", () => writeFileSync(join(d.store, "config.json"), "{")); t("settings are a folder", () => { execFileSync("rm", [join(d.store, "config.json")]); mkdirSync(join(d.store, "config.json")); });
    t("store is a file", () => { execFileSync("rm", ["-r", d.store]); writeFileSync(d.store, "x"); }); void cfg; return out.join("; ");
  },
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(T);
for (const n of names) { const t = Date.now(); let r; try { r = await T[n](); } catch (e) { r = `ERROR ${String(e.stack).slice(0, 300)}`; } console.log(`${n}\n    -> ${r}   [${Date.now() - t} ms]`); }
void symlinkSync;

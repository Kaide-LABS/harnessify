// Probes of the second review. Everything in throw-away folders, all made up. node --no-warnings docs/adapt/raw/review2/probes.mjs [name...]
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CLI, Desk, git, print, put, tmp } from "../../../../src/adapt/collect/testkit.ts";

const soon = () => new Date(Date.now() + 1000);
const has = (d, w) => (d.kept().includes(w) ? "STORED" : "not stored");
const raw = (d, args, env = {}, cwd = d.home) => { const r = spawnSync(process.execPath, ["--no-warnings", CLI, ...args], { env: { ...d.env, ...env }, cwd, encoding: "utf8" }); return `[${r.status}] ${(r.stdout + r.stderr).trim().replaceAll("\n", " / ")}`; };
const run = (d, args, input = "") => new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", CLI, ...args, "--project", d.project], { env: d.env, cwd: d.home }); let o = ""; p.stdout.on("data", (b) => (o += b)); p.stderr.on("data", (b) => (o += b)); p.stdin.end(input); p.on("close", (c) => ok(`[${c}] ${o.trim().replaceAll("\n", " / ")}`)); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const left = (d) => (existsSync(d.store) ? Object.keys(print(d.store)).map((f) => f.slice(d.store.length + 1)) : []);
const big = (d, s, n) => { let t = ""; for (let i = 0; i < n; i++) t += JSON.stringify({ type: "user", isSidechain: false, uuid: `u${i}`, timestamp: new Date().toISOString(), cwd: d.project, sessionId: s.id, promptId: `p${i}`, message: { role: "user", content: `PLANTED number ${i} please` }, origin: { kind: "human" }, promptSource: "typed" }) + "\n"; appendFileSync(s.file, t); };

const T = {
  "live: the session moves (nested repo, sibling, back)": () => {
    const d = new Desk(); d.ok("on", "hooks"); d.ok("on", "git");
    const nested = join(d.project, "vendor/other"); put(nested, { "a.txt": "x" }); git(nested, "init", "-q");
    const out = tmp(); const s = d.session(soon()).prompt("here one").answer(); d.hook("Stop", s);
    for (const [w, place] of [["NESTEDWORD", nested], ["SIBLINGWORD", out]]) { s.place = place; s.prompt(`${w} said elsewhere`).answer(); s.queued(`${w}QUEUED`); d.hook("UserPromptSubmit", s, { cwd: place }); d.hook("Stop", s, { cwd: place }); d.hook("Interrupt", s, { cwd: place, prompt_id: `${w}ID`, source: "user" }); d.hook("SessionEnd", s, { cwd: place }); }
    s.place = d.project; s.prompt("BACKWORD again").answer(); d.hook("Stop", s); d.ok("count");
    return ["NESTEDWORD", "SIBLINGWORD", "BACKWORD"].map((w) => `${w}: ${has(d, w)}`).join("; ");
  },
  "home folder in git": () => {
    const d = new Desk(); const h = tmp(); git(h, "init", "-q"); mkdirSync(join(h, "notes/sub"), { recursive: true }); const other = join(h, "work/client"); put(other, { a: "x" }); git(other, "init", "-q"); mkdirSync(join(h, "plain"));
    const env = { HOME: h };
    const a = raw(d, ["on", "history", "--project", join(h, "notes")], env).split(" / ")[0].replace(h, "~");
    const b = raw(d, ["on", "history", "--project", join(other)], env).split(" / ")[0].replace(h, "~");
    const d2 = new Desk(); const c = raw(d2, ["on", "history", "--project", h], env).split(" / ")[0].replace(h, "~");
    return `in ~/notes: ${a} | in ~/work/client: ${b} | in ~ itself: ${c}`;
  },
  "forget project while count reads": async () => { const d = new Desk(); d.ok("on", "history"); big(d, d.session(), 40000); const c = run(d, ["count"]); await wait(900); const f = await run(d, ["forget", "project", "--yes"]); await c; return `${f.slice(0, 90)} | left: ${left(d).join(",") || "nothing"}`; },
  "forget everything while `on history` reads": async () => { const d = new Desk(); big(d, d.session(new Date()), 40000); const c = run(d, ["on", "history"]); await wait(1200); const f = await run(d, ["forget", "everything", "--yes"]); const o = await c; return `${f.slice(0, 70)} | on: ${o.slice(-120)} | left: ${left(d).join(",") || "nothing"}`; },
  "forget everything while hooks read a long file": async () => { const d = new Desk(); d.ok("on", "hooks"); const s = d.session(soon()); big(d, s, 40000); const h = d.later("Stop", s); await wait(500); const f = await run(d, ["forget", "everything", "--yes"]); await h; return `${f.slice(0, 70)} | left: ${left(d).join(",") || "nothing"}`; },
  "forget everything while `ask` waits for an answer": async () => { const d = new Desk(); d.ok("on", "about"); const p = spawn(process.execPath, ["--no-warnings", CLI, "ask", "--yes", "--project", d.project], { env: d.env }); let o = ""; p.stdout.on("data", (b) => (o += b)); p.stderr.on("data", (b) => (o += b)); await wait(900); d.ok("forget", "everything", "--yes"); p.stdin.end("PLANTEDANSWER\n\n\n"); const c = await new Promise((r) => p.on("close", r)); return `ask ended ${c}: ${o.trim().split("\n").at(-1)} | left: ${left(d).join(",") || "nothing"}`; },
  "half-written copy of the answers, then forget": () => { const d = new Desk(); d.ok("on", "about"); d.adapt(["ask", "--yes"], "PLANTEDROLE\n\n\n"); const f = join(d.folder, "about-answers.txt"); writeFileSync(`${f}.0b0b0b0b-0000-4000-8000-000000000000.tmp`, readFileSync(f)); const id = d.events().find((r) => r.text)?.id; d.ok("forget", id); d.ok("count"); return has(d, "PLANTEDROLE"); },
  "off with broken settings": () => {
    const out = [];
    const cases = { "cut in the middle": (c) => writeFileSync(c, '{"v":1,'), "newer version": (c) => writeFileSync(c, readFileSync(c, "utf8").replace('"v": 1', '"v": 2')), "a folder": (c) => { rmSync(c); mkdirSync(c); }, "not readable": (c) => chmodSync(c, 0), "empty": (c) => writeFileSync(c, ""), "null": (c) => writeFileSync(c, "null") };
    for (const [n, harm] of Object.entries(cases)) {
      const d = new Desk(); d.ok("on", "hooks"); d.ok("on", "git"); const s = d.session(soon()).prompt("one").edit("acme-plan.ts", "alpha one\nbeta two\n").answer(); d.hook("Stop", s); const folder = d.folder;
      harm(join(d.store, "config.json"));
      const r = d.adapt(["off"]); const st = d.adapt(["status"]);
      out.push(`${n}: off ${r.status}, connection ${existsSync(d.hookFile()) ? "STILL THERE" : "gone"}, waiting ${existsSync(join(folder, "git-waiting.json")) ? "STILL THERE" : "gone"}, status ${st.status}`);
    }
    return out.join(" | ");
  },
  "off with a store that can not be written": () => { const d = new Desk(); d.ok("on", "hooks"); chmodSync(d.store, 0o500); const r = d.adapt(["off"]); chmodSync(d.store, 0o700); return `${r.status} ${(r.out + r.err).trim()} | connection ${existsSync(d.hookFile()) ? "STILL THERE" : "gone"}`; },
  "hooks killed at any moment": async () => {
    const d = new Desk(); d.ok("on", "hooks"); d.ok("on", "git"); const s = d.session(soon()); let n = 0;
    for (let i = 0; i < 60; i++) {
      s.prompt(`KILL prompt ${i}`).answer(); n++;
      const file = join(tmp(), "in"); writeFileSync(file, d.payload("Stop", s));
      const p = spawn("sh", ["-c", `exec "${process.execPath}" --no-warnings "${d.hookFile()}" "${d.store}" < "${file}"`], { env: d.env, stdio: "ignore" });
      const done = new Promise((r) => p.on("close", r)); await wait(40 + Math.random() * 200); p.kill("SIGKILL"); await done;
    }
    const t = Date.now(); d.hook("SessionEnd", s); const ms = Date.now() - t; d.ok("count");
    const got = d.events().filter((r) => r.kind === "prompt.submitted");
    const locks = readdirSync(d.store).filter((f) => f.includes(".lock"));
    const shown = d.ok("status");
    const unique = new Set(got.map((r) => r.id)).size;
    const g = d.adapt(["forget", "everything", "--yes"]);
    return `${n} prompts, ${unique} recorded (${got.length} lines); last hook ${ms} ms; locks left: ${locks.join(",") || "none"}; damaged: ${/damaged line/.test(shown)}; forget everything ${g.status}, left ${left(d).length}`;
  },
  "nothing leaves: no socket is opened": () => { const r = spawnSync("sh", ["-c", "grep -rnE \"node:(net|http|https|http2|dgram|tls|dns)|\\bfetch\\(|WebSocket|https?://\" src/adapt/collect/*.ts src/adapt/collect/sources | grep -v test"], { encoding: "utf8" }); return r.stdout.trim() || "no network module or call in the program"; },
  "names that carry text": () => {
    const d = new Desk(); const s = d.session(); s.prompt("go").tool("mcp__x__PLANTED_words_of_a_file", {}, "x").tool("Skill", { skill: "PLANTED.skill@mara.example" }, "x").tool("Bad", {}, "x", {}, true).answer(); s.prompt("/PLANTEDcommand now"); s.answer(); d.ok("on", "history");
    return JSON.stringify(d.events().filter((r) => r.kind !== "action.replied").map((r) => [r.body.tool, r.body.skill, r.body.command].filter(Boolean)));
  },
  "e-mail with an accent, through the real path": () => { const d = new Desk(); const s = d.session(); for (const t of ["write to josé.álvarez@example.org today", "write to zoë@example.com today", "write to mara@büro.example today", "the password is actually Otter4463", "the password was changed to Otter4464"]) s.prompt(t).answer(); d.ok("on", "history"); return JSON.stringify(d.events().filter((r) => r.kind === "prompt.submitted").map((r) => r.text)); },
  "count: what a label does to it": () => {
    const d = new Desk(); const s = d.session(); s.prompt("add a parser").answer(); for (let i = 0; i < 4; i++) s.prompt("Please use tabs in the file").answer(); d.ok("on", "history");
    const a = d.ok("count").split("\n")[0]; const l = d.adapt(["count", "--label"], "y\ny\ny\ny\n"); const b = d.ok("count");
    return `before: ${a} | after --label with yes: ${b.trim().replaceAll("\n", " / ")}`;
  },
  "count: corrections in other words": () => {
    const d = new Desk(); const s = d.session(); s.prompt("add a parser").answer();
    for (const t of ["Could we please go with tabs here", "Das ist leider falsch, bitte in Tabs", "Arregla esto, vuelve a hacerlo como antes", "I was hoping for a table"]) s.prompt(t).answer(); d.ok("on", "history"); return d.ok("count").trim().replaceAll("\n", " / ");
  },
};
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(T);
for (const n of names) { let r; try { r = await T[n](); } catch (e) { r = `ERROR ${String(e.stack).slice(0, 500)}`; } console.log(`${n}\n    -> ${r}`); }

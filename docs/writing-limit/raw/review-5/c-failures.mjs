// Our program fails, hangs, is slow or is gone; what does Claude Code do and what does the person see? And: does off end it in running sessions?
import * as L from "./lib.mjs"; import { join } from "node:path"; import { cpSync, existsSync, readFileSync, readdirSync, rmSync, chmodSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
const { desk, run, session, file, units, say, use, bash, PLAN, put, tmp, repo, done } = L;
const copy = () => { const c = tmp(); cpSync(join(L.ROOT, "src"), join(c, "src"), { recursive: true }); writeFileSync(join(c, "package.json"), '{"type":"module"}'); return c; };
const hookLines = (s) => { const n = {}; for (const h of s.hooks()) { const k = `${h.hook_event ?? h.hook_name} ${h.outcome} exit ${h.exit_code} ${(h.stderr || "").split("\n").find((l) => /Error|error|ENOENT/.test(l))?.slice(0, 140) ?? ""}`; n[k] = (n[k] ?? 0) + 1; } return n; };
const look = (s, d) => ({ wrote: ["b.ts", "c.ts"].map((f) => existsSync(join(d.dir, f))), notices: s.notices().map((n) => n.slice(0, 330)), hooks: hookLines(s), seconds: s.out.filter(done).map((l) => (l.duration_ms / 1000).toFixed(1)) });
const two = (d) => [[file(d, "b.ts", units(4000))], [file(d, "c.ts", units(4000, "c"))], [say("ready")]];
/** Breaks something after the first answer of a running session. */
async function midway(d, breaks) { const s = await session(d, { GO: [() => (breaks(), two(d)[0]), ...two(d).slice(1)] }); s.send("GO"); await s.until(done); s.send("again"); await s.until(done); await s.end(); return s; }
const slowGit = (d, seconds) => { const bin = tmp(); const real = L.git ? "/usr/bin/git" : ""; writeFileSync(join(bin, "git"), `#!/bin/sh\nsleep ${seconds}\nexec ${real} "$@"\n`); chmodSync(join(bin, "git"), 0o755); d.env.PATH = `${bin}:${d.env.PATH}`; };
await L.scenarios({
  async "our repository is moved away during a session"() { const c = copy(); const d = desk({ cli: join(c, "src/limit/cli.ts") }); return look(await midway(d, () => renameSync(join(c, "src"), join(c, "moved"))), d); },
  async "Node is gone when a session starts"() { const d = desk(); const f = join(d.home, ".claude/skills/hfy-limit/hooks/hooks.json"); writeFileSync(f, readFileSync(f, "utf8").replaceAll(process.execPath, "/gone/node")); return look(await run(d, two(d)), d); },
  async "our program crashes"() { const c = copy(); const d = desk({ cli: join(c, "src/limit/cli.ts") }); writeFileSync(join(c, "src/limit/hook.ts"), "throw new Error('broken')\n"); return look(await run(d, two(d)), d); },
  async "our program ends with code 2"() { const c = copy(); const d = desk({ cli: join(c, "src/limit/cli.ts") }); writeFileSync(join(c, "src/limit/hook.ts"), "console.error('x');process.exit(2)\n"); return look(await run(d, two(d)), d); },
  async "our program hangs for ever"() { const c = copy(); const d = desk({ cli: join(c, "src/limit/cli.ts") }); return look(await midway2(d, c), d); },
  async "git takes 2.5 seconds for each call"() { const d = desk(); slowGit(d, 2.5); const s = await run(d, two(d)); return { ...look(s, d), tasks: d.tasks().map((t) => [t.closed, t.notes]) }; },
  async "git hangs"() { const d = desk(); slowGit(d, 60); return look(await run(d, two(d)), d); },
  async "off during a session"() { const d = desk(); let r; const s = await midway(d, () => { r = d.hfy(["off"]); }); return { off: r.stdout, plugin: existsSync(join(d.home, ".claude/skills/hfy-limit")), ...look(s, d) }; },
  async "off during a session when the settings cannot be written (as with a full disk)"() {
    const d = desk(); let r; const s = await midway(d, () => { r = d.hfy(["off"], d.dir, { NODE_OPTIONS: `--import ${new URL("../../../../src/limit/meddle.mjs", import.meta.url).href}`, FULL_AT: "1" }); });
    return { off: r.stdout + r.stderr, ...look(s, d) }; },
  async "on during a session that is already open"() { const d = desk({ on: false }); let r; const s = await midway(d, () => { r = d.hfy(["on"]); }); return { on: r.stdout, ...look(s, d) }; },
  async "the records folder is damaged in the middle"() { const d = desk(); const s = await midway(d, () => { for (const x of readdirSync(d.records)) for (const t of readdirSync(join(d.records, x, "tasks"))) writeFileSync(join(d.records, x, "tasks", t), "{}"); }); const later = await run(d, two(d)); return { this: look(s, d), next: look(later, d) }; },
  async "killed hard, then a new session"() { const d = desk(); const s = await session(d, { GO: [[PLAN(3000)], [file(d, "b.ts", units(1000))], [bash("sleep 60")]] }); s.send("GO"); await s.until((l) => /sleep 60/.test(JSON.stringify(l.message?.content ?? ""))); s.p.kill("SIGKILL"); await s.closed; return { ...look(await run(d, two(d)), d), left: d.tasks().filter((t) => !t.closed).length }; },
  async "the settings of Claude Code after a session"() { const d = desk({ claude: { theme: "dark" } }); const f = join(d.home, ".claude/settings.json"); const a = readFileSync(f, "utf8"); const s = await run(d, [[say("x")]]); d.hfy(["off"]); return { same: readFileSync(f, "utf8") === a, dot: readFileSync(join(d.home, ".claude.json"), "utf8").match(/.{0,60}hfy-limit.{0,80}/g), plugins: s.out.find((l) => l.subtype === "init")?.plugins, left: readdirSync(join(d.home, ".claude"), { recursive: true }).filter((x) => /hfy-limit(\/|$)/.test(x)) }; },
}, 4);
async function midway2(d, c) { return midway(d, () => writeFileSync(join(c, "src/limit/hook.ts"), "setInterval(()=>{},1000)\n")); }

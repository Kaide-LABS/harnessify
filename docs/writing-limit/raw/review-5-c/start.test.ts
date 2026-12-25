// What the start of a session does to the shell of the person, in Claude Code itself with a stand-in model. Lies beside src/limit/claude.test.ts to run; HFY_CLAUDE names the program.
import { test, describe } from "node:test"; import assert from "node:assert/strict"; import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"; import { join } from "node:path";
import { bash, desk, run, say, session, done, textOf, use, file, units } from "./zz-kit.ts"; import { put, repo, tmp } from "./testkit.ts";
const win = process.platform === "win32", mine = win ? test.skip : test;
const ALL = { permissions: { allow: ["Bash"] } };
const results = (s: any): string[] => s.asked.at(-1).messages.flatMap((m: any) => (Array.isArray(m.content) ? m.content.filter((b: any) => b.type === "tool_result").map((b: any) => textOf(b.content)) : []));
const sh = async (d: any, lines: string[], ...args: string[]) => { const s = await run(d, [...lines.map((l) => [bash(l)]), [say("ready")]], ...args); return { s, r: results(s) }; };
const hook = (js: string) => ({ hooks: [{ type: "command", command: process.execPath, args: ["-e", js] }] });
const KEY = "the-key-of-the-host";
/** Switches off as the person does, with the key of a host in place of a terminal. */
const off = (d: any): void => { const f = join(d.home, ".config/hfy-limit/config.json"); writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, "utf8")), host_key: KEY })); d.env.HFY_LIMIT_HOST_KEY = KEY; const r = d.hfy("off"); delete d.env.HFY_LIMIT_HOST_KEY; assert.equal(r.status, 0, r.stderr); };
const code = () => repo({ "a.ts": "let a = 1;\n" });
describe("start", { concurrency: 3 }, () => {
test("limit on: ours is first; the rest of the path is the same as without the plugin", async () => {
  const a = desk({}, code(), ALL), b = desk({}, code(), ALL); off(b);
  const [x, y] = [await sh(a, ['echo "$PATH"', "type -a hfy-limit"]), await sh(b, ['echo "$PATH"'])];
  console.log("# on ", x.r[0]?.trim().replaceAll(a.home, "~").slice(0, 260)); console.log("# off", y.r[0]?.trim().replaceAll(b.home, "~").slice(0, 260)); console.log("# type", x.r[1]?.replaceAll(a.home, "~"));
});
test("limit off for this folder but on for another: nothing is put in, and the path has the plugin's folder where Claude Code puts it", async () => {
  const d = desk({}, code(), ALL); const other = { ...d, dir: code() };
  const x = await sh(other, ['echo "$PATH"', "cat ~/.claude/session-env/*/* 2>&1 | head -5"]); console.log("# other folder:", x.r.map((t) => t.trim().replaceAll(d.home, "~").slice(0, 200)));
});
test("the person's own CLAUDE_ENV_FILE is neither changed nor lost", async () => {
  const d = desk({}, code(), ALL), f = join(d.home, "own env.sh"); writeFileSync(f, "export THEIRS=yes\n"); (d.env as any).CLAUDE_ENV_FILE = f;
  const x = await sh(d, ['echo "[$THEIRS]"; type -p hfy-limit']); console.log("# own env file:", x.r[0]?.trim().replaceAll(d.home, "~")); assert.equal(readFileSync(f, "utf8"), "export THEIRS=yes\n");
});
for (const wait of [0, 1500]) test(`the person's own SessionStart hook puts a virtual environment on the path, ${wait} ms later`, async () => {
  const home = tmp(), venv = join(home, "venv", "bin"); put(home, { "venv/bin/python": "#!/bin/sh\necho VENV\n", "venv/bin/node": "#!/bin/sh\necho OWN-NODE\n" }); for (const f of readdirSync(venv)) chmodSync(join(venv, f), 0o755);
  const p = win ? venv.replaceAll("\\", "/").replace(/^([A-Z]):/i, (_, c) => `/${c.toLowerCase()}`) : venv;
  const d = desk({}, code(), { ...ALL, hooks: { SessionStart: [hook(`setTimeout(()=>require("fs").appendFileSync(process.env.CLAUDE_ENV_FILE, "export VIRTUAL_ENV=x\\nexport PATH='${p}':\\"$PATH\\"\\n"),${wait})`)] } }, home);
  const x = await sh(d, ['python; node; echo "$VIRTUAL_ENV"; type -p hfy-limit']); console.log(`# venv by hook ${wait}:`, x.r[0]?.trim().replaceAll(home, "~").split("\n")); assert.match(x.r[0] as string, /^VENV\r?\nOWN-NODE\r?\nx/);
});
mine("a virtual environment active before Claude Code starts, and nvm from .bashrc", async () => {
  const home = tmp(); put(home, { "venv/bin/python": "#!/bin/sh\necho VENV\n", ".nvm/bin/node": "#!/bin/sh\necho NVM\n", ".bashrc": 'export PATH="$HOME/.nvm/bin:$PATH"\nalias ll="ls -l"\nhello() { echo HELLO; }\n' }); for (const f of ["venv/bin/python", ".nvm/bin/node"]) chmodSync(join(home, f), 0o755);
  const d = desk({}, code(), ALL, home); d.env.PATH = `${join(home, "venv/bin")}:${d.env.PATH}`; d.env.SHELL = "/bin/bash";
  const p = desk({}, code(), ALL, join(tmp(), "h")); off(p); put(p.home, { ".bashrc": readFileSync(join(home, ".bashrc")), ".nvm/bin/node": readFileSync(join(home, ".nvm/bin/node")) }); chmodSync(join(p.home, ".nvm/bin/node"), 0o755); p.env.PATH = d.env.PATH; p.env.SHELL = "/bin/bash";
  const x = await sh(d, ["python; node; hello; type -p hfy-limit"]); const y = await sh(p, ["python; node; hello"]); console.log("# the same without us:", y.r[0]?.trim().split("\n")); console.log("# venv before, nvm:", x.r[0]?.trim().replaceAll(home, "~").split("\n")); assert.match(x.r[0] as string, /^VENV\n(NVM\n)?HELLO/);
});
const names = win ? ["it's a hôme", "дом 家", "a$HOME `b`"] : ["it's a \"hôme\"", "дом 家", "a$HOME `id` $(id)", "new\nline"];
for (const n of names) test(`home ${JSON.stringify(n)}`, async () => {
  const d = desk({}, code(), ALL, join(tmp(), n)); const x = await sh(d, ["echo ok; hfy-limit status; ls -d . ; type -p sh"]); console.log("# home", JSON.stringify(n), x.r[0]?.trim().split("\n")); assert.match(x.r[0] as string, /^ok/);
  assert.match(x.r[0] as string, /Size so far/);
});
test("resume, clear and compact: the line is there once each and hfy-limit is ours", async () => {
  const d = desk({}, code(), ALL); const s = await session(d, { GO: [[bash("cat ~/.claude/session-env/*/* | grep -c PATH=")], [say("a")]] }); s.send("GO"); await s.until(done); s.send("/clear"); await s.until(done); s.send("GO"); await s.until(done); await s.end();
  const id = s.out.filter((l: any) => l.session_id).at(-1).session_id; const t = await run(d, [[bash("cat ~/.claude/session-env/*/* | grep -c PATH=; type hfy-limit; echo $PATH | tr : '\\n' | grep -c hfy-limit")], [say("b")]], "--resume", id);
  console.log("# resumed:", results(t).map((r) => r.trim().replaceAll(d.home, "~"))); console.log("# files:", readdirSync(join(d.home, ".claude/session-env"), { recursive: true }));
});
mine("the file can not be written", async () => {
  const d = desk({}, code(), ALL), dir = join(d.home, ".claude/session-env"); writeFileSync(dir, "a file is in the way");
  const x = await sh(d, ["echo ok; type hfy-limit"]); console.log("# no session-env:", x.r, x.s.notices());
});
test("a sub-agent has the same path and the limit", async () => {
  const d = desk({}, code(), ALL); const s = await session(d, { GO: [[use("Agent", { description: "x", prompt: "SUB do", subagent_type: "general-purpose", run_in_background: false })], [say("r")]], SUB: [[bash("type -a hfy-limit; echo $PATH | tr : '\\n' | grep -c hfy-limit")], [say("x")]] }); s.send("GO"); await s.until(done); await s.end();
  const a = s.asked.flatMap((q: any) => q.messages.flatMap((m: any) => (Array.isArray(m.content) ? m.content.filter((b: any) => b.type === "tool_result").map((b: any) => textOf(b.content)) : []))); console.log("# sub-agent:", a[0]?.replaceAll(d.home, "~"));
});
test("off while the session runs", async () => {
  const d = desk({}, code(), ALL); const s = await session(d, { GO: [[bash("echo one; type -p hfy-limit")], [say("a")]], NEXT: [] }); s.send("GO"); await s.until(done); off(d);
  const n = s.asked.length; s.send("GO"); await s.until(done); s.send("again"); await s.until(done); await s.end(); console.log("# after off:", existsSync(join(d.home, ".claude/skills/hfy-limit")), s.asked.length - n, s.notices());
});
test("the same questions to the person with and without the limit", async () => {
  const lines = ["ls", "ls -la .", "cat a.ts", "git status", "git log -1", "git diff", "head -1 a.ts", "wc -l a.ts", "pwd", "echo hi", "grep a a.ts", "find . -name a.ts", "rg a", "which node", "type ls", "node --version", "python3 --version", "gh pr list", "date", "sort a.ts", "stat a.ts", "cd . && ls", "ls | head -1", "git branch", "tree", "du -sh .", "uname", "env", "ps", "npm ls"];
  const said: string[][] = [];
  for (const on of [true, false]) { const d = desk({}, code(), {}); if (!on) off(d); const { r } = await sh(d, lines); said.push(r.map((t) => (/requires approval|permission|haven't granted/i.test(t) ? "asks" : "runs"))); }
  console.log("# asks, on: ", lines.filter((_, i) => said[0]?.[i] === "asks").join("; ")); console.log("# asks, off:", lines.filter((_, i) => said[1]?.[i] === "asks").join("; ")); assert.equal(said[0]?.length, lines.length); assert.deepEqual(said[0], said[1]);
});
});

// Time of each hook, as it is (TypeScript), with the types taken out beforehand (plain .js files), and as one file. Run on a quiet machine.
// ESBUILD names a folder with esbuild installed; without it the third form is left out. Middle of N calls, slowest in brackets.
import * as L from "./lib.mjs"; import { join } from "node:path"; import { cpSync, readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs"; import { stripTypeScriptTypes, createRequire } from "node:module"; import { spawnSync } from "node:child_process"; import { pathToFileURL } from "node:url";
const N = Number(process.env.N ?? 11); const out = tmpOf(); const src = join(L.ROOT, "src/limit");
function tmpOf() { return L.tmp(); }
const code = readdirSync(src).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && f !== "testkit.ts");
writeFileSync(join(out, "package.json"), '{"type":"module"}'); mkdirSync(join(out, "js"));
for (const f of code) writeFileSync(join(out, "js", f.replace(/\.ts$/, ".js")), stripTypeScriptTypes(readFileSync(join(src, f), "utf8")).replaceAll(/(["'])(\.\/[\w-]+)\.ts\1/g, "$1$2.js$1"));
const forms = { "TypeScript, as it is": join(src, "hook.ts"), "plain .js files": join(out, "js/hook.js") };
if (process.env.ESBUILD) {
  const es = createRequire(pathToFileURL(join(process.env.ESBUILD, "x.js")))("esbuild");
  writeFileSync(join(out, "js/one.js"), readFileSync(join(out, "js/hook.js"), "utf8").replace('const load = createRequire(import.meta.url);', 'import * as TT from "./task.js"; import * as XX from "./text.js"; const load = (n) => n.includes("task") ? TT : XX;'));
  es.buildSync({ entryPoints: [join(out, "js/one.js")], bundle: true, platform: "node", format: "esm", outfile: join(out, "one/hook.mjs"), minify: true });
  writeFileSync(join(out, "one/cached.mjs"), `import{enableCompileCache}from"node:module";enableCompileCache(${JSON.stringify(join(out, "cache"))});await import("./hook.mjs");`);
  forms["one file"] = join(out, "one/hook.mjs"); forms["one file and Node's compile cache"] = join(out, "one/cached.mjs");
}
const files = Object.fromEntries(Array.from({ length: Number(process.env.FILES ?? 500) }, (_, i) => [`d${i % 200}/f${i}.ts`, `let a${i} = ${i};\n`]));
const med = (run) => { const a = Array.from({ length: N }, () => { const t = performance.now(); run(); return performance.now() - t; }).sort((x, y) => x - y); return `${a[N >> 1].toFixed(0)} (${a[N - 1].toFixed(0)})`; };
const rows = {}; rows["Node alone"] = { all: med(() => spawnSync(process.execPath, ["-e", "0"])) };
for (const [form, hook] of Object.entries(forms)) {
  const d = L.desk({ dir: L.repo(files) }); const session_id = "937fcda7-2ae2-41d8-8ad2-53158f1c2f5e";
  const send = (hook_event_name, more = {}, cwd = d.dir) => { const r = spawnSync(process.execPath, ["--no-warnings", hook], { input: JSON.stringify({ session_id, cwd, hook_event_name, ...more }), encoding: "utf8", env: d.env, cwd }); if (r.status !== 0 || /did not run/.test(r.stdout)) throw new Error(form + r.stderr + r.stdout); return r.stdout; };
  const write = (name, content, cwd) => send("PreToolUse", { tool_name: "Write", tool_input: { file_path: join(d.dir, name), content } }, cwd);
  const r = (rows[form] = {}); let n = 0;
  if (!/This project/.test(send("UserPromptSubmit"))) throw new Error("no text");
  L.git; d.hfy(["plan", "--units", "6000"], d.dir, { CLAUDE_CODE_SESSION_ID: session_id });
  r["usual write"] = med(() => write("b.ts", L.units(20, `b${n++}_`)));
  L.put(d.dir, { "big.ts": L.units(6000) }); if (!/refused/.test(write("b.ts", L.units(6000, "b")))) throw new Error("not refused");
  r["write near the line"] = med(() => write("b.ts", L.units(20, "b")));
  r["our own command"] = med(() => send("PreToolUse", { tool_name: "Bash", tool_input: { command: "hfy-limit status" } }));
  r["prompt"] = "";  const p = [], s = []; for (let i = 0; i < N; i++) { let t = performance.now(); send("Stop"); s.push(performance.now() - t); t = performance.now(); send("UserPromptSubmit"); p.push(performance.now() - t); }
  for (const [k, a] of [["prompt", p], ["end of a turn", s]]) { a.sort((x, y) => x - y); r[k] = `${a[N >> 1].toFixed(0)} (${a[N - 1].toFixed(0)})`; }
  const other = L.tmp(); r["write, folder off"] = med(() => write("b.ts", "x", other));
}
console.log(process.platform, "files:", Object.keys(files).length); console.log(JSON.stringify(rows, null, 1));

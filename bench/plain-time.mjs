// Where the plain part of `hfy find` spends its time, without a model: a made-up scout needs a second to start and then answers at once. For any system; needs git and Node only.
//   node bench/plain-time.mjs [checkout of hfy, default this one] [project to search, default this one] [rounds]
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = fileURLToPath(new URL("..", import.meta.url));
const [hfy = here, project = here, rounds = "5"] = process.argv.slice(2);
const base = mkdtempSync(join(realpathSync.native(tmpdir()), "hfy-time-"));
const dir = join(base, "project");
const git = (...a) => spawnSync("git", a, { cwd: dir, encoding: "utf8" });
cpSync(resolve(project), dir, { recursive: true, filter: (f) => !/[\\/](\.git|node_modules|\.hfy)$/.test(f) });
git("init", "-q"); git("config", "core.autocrlf", "false"); git("add", "-A"); git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x");
const home = join(base, "home");
mkdirSync(join(home, ".config", "hfy"), { recursive: true });
const scout = join(base, "scout.cjs");
// it takes a second to start, as Claude Code does, and then answers at once, one question or several
const START_MS = 1000;
writeFileSync(scout, `let n = 0; const turns = process.argv.includes("--input-format");
const answer = (p) => { const say = (t) => console.log(JSON.stringify({ type: "result", result: t, total_cost_usd: 0, duration_api_ms: 0, usage: { output_tokens: 1 } }));
  if (!p.includes('{"picks": [{"piece": 3')) return say('{"names": ["update"], "words": ["changed", "stale", "refresh"]}');
  const picks = [...p.matchAll(/^piece (\\d+): .*\\n(\\d+)\\| (.*)/gm)].flatMap((m) => { const a = /[A-Za-z_]{3,}/.exec(m[3]); return a ? [{ piece: +m[1], from: +m[2], to: +m[2], anchor: a[0] }] : []; }).slice(0, 5);
  say(JSON.stringify({ picks, none: picks.length === 0 })); };
setTimeout(() => { let all = ""; process.stdin.on("data", (b) => { all += b; let i; while (turns && (i = all.indexOf("\\n")) >= 0) { const l = all.slice(0, i); all = all.slice(i + 1); answer(JSON.parse(l).message.content); } }).on("end", () => { if (!turns) answer(all); }); }, ${START_MS});`);
const { config } = await import(pathToFileURL(join(resolve(hfy), "src/scout/back.ts")).href);
writeFileSync(join(home, ".config", "hfy", "config.json"), JSON.stringify({ scout: { command: [process.execPath, scout, ...config("/none").command.slice(1)], price: { input: 0, output: 0 } } }));
const env = { ...process.env, HOME: home, USERPROFILE: home, XDG_STATE_HOME: join(home, "state"), XDG_CONFIG_HOME: join(home, ".config"), HFY_DB: "", CLAUDE_CONFIG_DIR: join(home, ".claude") };
for (const k of ["HFY_DB", "CLAUDECODE", "AI_AGENT", "CLAUDE_PROJECT_DIR"]) delete env[k]; // as the tests do: a home and a project that are made up
// counts what the program asks of the system
const watch = join(base, "watch.mjs");
const out = join(base, "out.json");
writeFileSync(watch, `import { createRequire, syncBuiltinESMExports } from "node:module"; import { writeFileSync } from "node:fs";
const require = createRequire(import.meta.url); const seen = {}; const from = performance.now(); let inside = false;
const wrap = (of, name, label) => { const real = of[name]; const f = function (...a) { if (inside) return real.apply(this, a); inside = true; const t = performance.now(); try { return real.apply(this, a); } finally { inside = false; const k = label(a); (seen[k] ??= [0, 0])[0]++; seen[k][1] += performance.now() - t; } }; Object.assign(f, real); of[name] = f; if (real.native) f.native = real.native; };
const cp = require("node:child_process"), fs = require("node:fs");
wrap(cp, "spawnSync", (a) => /git/.test(a[0]) ? "git " + a[1].slice(2, 5).join(" ") : a[0]); wrap(cp, "spawn", () => "start of the scout");
for (const n of ["lstatSync", "realpathSync", "readFileSync", "existsSync", "statSync", "readdirSync", "mkdtempSync", "rmSync", "openSync"]) wrap(fs, n, () => n); wrap(fs.realpathSync, "native", () => "realpathSync.native");
syncBuiltinESMExports(); process.on("exit", () => writeFileSync(${JSON.stringify(out)}, JSON.stringify({ started: from, all: performance.now(), seen })));`);
const run = (args, more = []) => { const t = performance.now(); const r = spawnSync(process.execPath, [...more, join(resolve(hfy), "bin", "hfy.mjs"), ...args], { cwd: dir, env, encoding: "utf8", maxBuffer: 1 << 26 }); return { ms: performance.now() - t, out: r.stdout, err: r.stderr }; };
const say = run(["scout", "on", "--yes"]); if (say.err) console.log(say.err.slice(0, 500));
const first = run(["find", "update", "--no-scout"]);
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const bare = Array.from({ length: 5 }, () => { const t = performance.now(); spawnSync(process.execPath, ["-e", "0"]); return performance.now() - t; });
console.log(`${process.platform}, node ${process.version}; ${git("ls-files").stdout.trim().split("\n").length} files; the index ${(["", "-wal"].reduce((n, x) => n + (statSync(join(dir, ".hfy", "index.db") + x, { throwIfNoEntry: false })?.size ?? 0), 0) / 1e6).toFixed(1)} MB; the first question ${first.ms.toFixed(0)} ms; an empty node ${mid(bare).toFixed(0)} ms`);
const kinds = { "with the scout": (i) => ["find", `how does the index notice that a file has changed, round ${i}`, "--json"], "by a name": () => ["find", "tryUpdate", "--json"], "scout off": (i) => ["find", `how does the index notice that a file has changed, round ${i}`, "--no-scout", "--json"] };
for (const [name, args] of Object.entries(kinds)) {
  const plain = [], whole = [], watched = [];
  for (let i = 0; i < +rounds; i++) {
    const r = run(args(i)); const t = JSON.parse(r.out).time; plain.push(t.plain); whole.push(r.ms);
    run(args(`w${i}`), ["--import", pathToFileURL(watch).href]); watched.push(JSON.parse(readFileSync(out, "utf8")));
  }
  console.log(`\n${name}: plain code (as --verbose says) ${mid(plain)} ms, whole process ${mid(whole).toFixed(0)} ms`);
  const keys = [...new Set(watched.flatMap((w) => Object.keys(w.seen)))];
  for (const [k, n, ms] of keys.map((k) => [k, mid(watched.map((w) => w.seen[k]?.[0] ?? 0)), mid(watched.map((w) => w.seen[k]?.[1] ?? 0))]).sort((a, b) => b[2] - a[2]).filter((x) => x[2] >= 0.5)) console.log(`  ${ms.toFixed(1).padStart(7)} ms  ${String(n).padStart(5)} x  ${k}`);
}
// a server that lives between questions
const server = spawn(process.execPath, [join(resolve(hfy), "bin", "hfy.mjs"), "mcp"], { cwd: dir, env, stdio: ["pipe", "pipe", "ignore"] });
let rest = "", got = () => {};
server.stdout.on("data", (b) => { rest += b; if (rest.endsWith("\n")) { const t = rest; rest = ""; got(t); } });
const ask = (question) => new Promise((ok) => { const t = performance.now(); got = () => ok(performance.now() - t); server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "find", arguments: { question } } })}\n`); });
const opening = await ask("tryUpdate");
const names = [], scouts = [];
for (let i = 0; i < +rounds; i++) { names.push(await ask("tryUpdate")); scouts.push(await ask(`how does the index notice that a file has changed, server ${i}`)); }
console.log(`\nserver: first question ${opening.toFixed(0)} ms (the index is built), then by a name ${mid(names).toFixed(0)} ms, with the scout ${mid(scouts).toFixed(0)} ms, starts of ${START_MS} ms included`);
server.stdin.end();
await new Promise((ok) => server.once("close", ok));
rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

// Where the plain part of `hfy find` spends its time, without a model: a made-up scout answers at once. For any system; needs git and Node only.
//   node bench/plain-time.mjs [checkout of hfy, default this one] [project to search, default this one] [rounds]
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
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
writeFileSync(scout, `let p = ""; process.stdin.on("data", (b) => (p += b)).on("end", () => {
  if (!p.includes('{"picks": [{"piece": 3')) return console.log('{"names": ["update"], "words": ["changed", "stale", "refresh"]}');
  const picks = [...p.matchAll(/^piece (\\d+): .*\\n(\\d+)\\| (.*)/gm)].flatMap((m) => { const a = /[A-Za-z_]{3,}/.exec(m[3]); return a ? [{ piece: +m[1], from: +m[2], to: +m[2], anchor: a[0] }] : []; }).slice(0, 5);
  console.log(JSON.stringify({ picks, none: picks.length === 0 })); });`);
writeFileSync(join(home, ".config", "hfy", "config.json"), JSON.stringify({ scout: { command: [process.execPath, scout], price: { input: 0, output: 0 } } }));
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
console.log(`${process.platform}, node ${process.version}; ${git("ls-files").stdout.trim().split("\n").length} files; the first question ${first.ms.toFixed(0)} ms; an empty node ${mid(bare).toFixed(0)} ms`);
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
rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

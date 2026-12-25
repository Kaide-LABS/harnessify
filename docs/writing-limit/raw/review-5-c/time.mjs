// The time of our program at the start of a session, 25 runs each. TOOL=<repository> node time.mjs
import { spawnSync, execFileSync } from "node:child_process"; import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const h = mkdtempSync(join(tmpdir(), "t-")), env = { PATH: process.env.PATH, HOME: h }, on = join(h, "on"), offd = join(h, "off"), bare = join(h, "bare");
for (const d of [on, offd]) execFileSync("git", ["init", "-q", d]); mkdirSync(bare);
spawnSync(process.execPath, ["--no-warnings", join(process.env.TOOL, "src/limit/cli.ts"), "on"], { cwd: on, env });
const go = (cwd, source, extra = {}) => { const t = performance.now(), r = spawnSync(process.execPath, ["--no-warnings", join(h, ".claude/skills/hfy-limit/lib/hook.mjs")], { env: { ...env, CLAUDE_ENV_FILE: join(h, "e.sh"), ...extra }, encoding: "utf8", input: JSON.stringify({ hook_event_name: "SessionStart", session_id: "s", cwd, source }) }); return [performance.now() - t, r.stdout + r.stderr]; };
const mid = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)].toFixed(0);
for (const [n, d] of [["limit on", on], ["limit off", offd], ["no git", bare]]) { rmSync(join(h, "e.sh"), { force: true }); const all = Array.from({ length: 25 }, () => go(d, "startup")); console.log(n, "| median ms", mid(all.map((a) => a[0])), "| said", JSON.stringify(all[0][1]), "| env file", existsSync(join(h, "e.sh")) ? readFileSync(join(h, "e.sh"), "utf8").split("\n").length - 1 + " line" : "none"); }
console.log("node alone | median ms", mid(Array.from({ length: 25 }, () => { const t = performance.now(); spawnSync(process.execPath, ["-e", "0"]); return performance.now() - t; })));
writeFileSync(join(h, ".config/hfy-limit/config.json"), "{ no JSON"); console.log("broken settings, folder that is off:", go(offd, "startup", {})[1].slice(0, 170)); rmSync(h, { recursive: true });

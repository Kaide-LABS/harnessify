// Shared by the attack scripts: folders, git, the command as a host or agent runs it.
import { execFileSync, spawnSync, spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync, existsSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
export const TOOL = process.env.TOOL;
const made = [];
process.on("exit", () => { for (const d of made) rmSync(d, { recursive: true, force: true }); });
export const tmp = () => { const d = realpathSync(mkdtempSync(join(tmpdir(), "rv-"))); made.push(d); return d; };
export const git = (dir, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "protocol.file.allow=always", ...a], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
export const put = (dir, files) => { for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), t); } };
export const commit = (dir, files = {}, m = "c") => { put(dir, files); git(dir, "add", "-A"); git(dir, "commit", "-q", "--allow-empty", "-m", m); return git(dir, "rev-parse", "HEAD"); };
/** So many lines of plain code, 8 units each, none like another. */
export const code = (n, tag = "v") => Array.from({ length: n }, (_, i) => `const ${tag}${i} = f(${i});`).join("\n") + "\n";
export function desk(files = { "a.ts": "let a = 1;\n" }, settings = {}, dir = tmp()) {
  const home = tmp();
  if (files) { git(dir, "init", "-q", "-b", "main"); commit(dir, files); }
  put(home, { "config/hfy-limit/config.json": JSON.stringify(settings) });
  const env = { ...process.env, XDG_STATE_HOME: join(home, "state"), XDG_CONFIG_HOME: join(home, "config"), HFY_LIMIT: "1" };
  const runIn = (cwd, ...a) => { const t0 = Date.now(); const r = spawnSync(process.execPath, ["--no-warnings", join(TOOL, "src/limit/cli.ts"), ...a, "--repo", cwd], { encoding: "utf8", env, timeout: 100000, maxBuffer: 1 << 28 }); let j = null; try { j = JSON.parse(r.stdout); } catch {} return { s: r.status, out: r.stdout.trim(), err: r.stderr.trim(), j, ms: Date.now() - t0 }; };
  const later = (...a) => new Promise((ok) => { const p = spawn(process.execPath, ["--no-warnings", join(TOOL, "src/limit/cli.ts"), ...a, "--repo", dir], { env }); let o = "", e = ""; p.stdout.on("data", (b) => (o += b)); p.stderr.on("data", (b) => (e += b)); p.on("close", (s) => ok({ s, out: o.trim(), err: e.trim() })); });
  const rec = () => { const h = join(home, "state/hfy-limit"); return existsSync(h) ? join(h, readdirSync(h)[0]) : null; };
  return { dir, home, env, run: (...a) => runIn(dir, ...a), runIn, later, rec, ledger: () => existsSync(join(rec(), "ledger.jsonl")) ? readFileSync(join(rec(), "ledger.jsonl"), "utf8").trim().split("\n") : [] };
}
export const line = (r) => (r.j?.message ? `[${r.j.verdict ?? ""}] ${r.j.message.replace(/\n/g, " / ")}` : r.j?.summary ? `[${r.j.verdict}] ${r.j.summary}` : r.out || r.err) + (r.s ? ` (exit ${r.s})` : "");
/** Runs parts side by side, a few at a time, and prints each under its name. */
export async function cases(list) { const only = process.argv[2]; for (const [name, act] of list) { if (only && !name.includes(only)) continue; try { console.log(`## ${name}\n${await act()}`); } catch (e) { console.log(`## ${name}\nSCRIPT ERROR ${e.message.slice(0, 300)}`); } } }

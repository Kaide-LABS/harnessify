// Folders, git and the command, for the scripts beside this one. NEW and OLD are the two versions of the tool.
import { execFileSync, spawnSync } from "node:child_process"; import { cpSync, mkdtempSync, mkdirSync, writeFileSync, realpathSync, rmSync } from "node:fs"; import { tmpdir } from "node:os"; import { join, dirname } from "node:path";
export const { NEW, OLD } = process.env, made = [];
process.on("exit", () => { for (const d of made) rmSync(d, { recursive: true, force: true }); });
export const tmp = () => { const d = realpathSync(mkdtempSync(join(tmpdir(), "rd-"))); made.push(d); return d; };
export const git = (dir, ...a) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...a], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_EDITOR: "true", GIT_AUTHOR_NAME: "t", GIT_COMMITTER_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_EMAIL: "t@example.invalid" } }).trim();
export const put = (dir, files) => { for (const [p, t] of Object.entries(files)) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), t); } };
export const commit = (dir, files = {}) => { put(dir, files); git(dir, "add", "-A"); git(dir, "commit", "-q", "--allow-empty", "-m", "c"); };
export const repo = (files) => { const d = tmp(); git(d, "init", "-q", "-b", "main"); commit(d, files); return d; };
export const copy = (dir) => { const d = tmp(); cpSync(dir, d, { recursive: true }); git(d, "status"); return d; };
/** Starts a task; the answer gives its own size when asked. */
export function task(tool, dir) {
  const home = tmp(), env = { ...process.env, XDG_STATE_HOME: join(home, "s"), XDG_CONFIG_HOME: join(home, "c"), HFY_LIMIT: "1" };
  const run = (...a) => { const r = spawnSync(process.execPath, ["--no-warnings", join(tool, "src/limit/cli.ts"), ...a, "--repo", dir], { encoding: "utf8", env, timeout: 100000 }); try { return JSON.parse(r.stdout); } catch { throw new Error(`${a[0]}: ${r.stderr.slice(0, 200)}`); } };
  run("start", "--task", "t", "--units", "9000", "--kind", "feature");
  return () => { const c = run("check"); return { own: c.counted - c.fetched, stops: c.findings.filter((f) => f.blocking).map((f) => f.id), notes: c.notes, summary: c.summary }; };
}
export const code = (n, tag = "v", from = 0) => Array.from({ length: n }, (_, i) => `const ${tag}${from + i} = f(${from + i});\n`).join(""); // 8 units a line, none like another

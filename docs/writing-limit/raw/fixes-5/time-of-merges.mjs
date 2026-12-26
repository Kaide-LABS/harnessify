// Real merges, both versions by turns, time of changesSince only.
import { execFileSync } from "node:child_process"; import { mkdirSync, writeFileSync, rmSync } from "node:fs"; import { join } from "node:path"; import { createHash } from "node:crypto"; import { pathToFileURL } from "node:url";
const [now, old, project, work] = process.argv.slice(2), V = await Promise.all([now, old].map((t) => import(pathToFileURL(join(t, "src/limit/tree.ts")).href)));
rmSync(work, { recursive: true, force: true }); mkdirSync(work, { recursive: true }); const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
const git = (...a) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "gc.auto=0", ...a], { cwd: work, env, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).trim();
git("init", "-q"); writeFileSync(join(work, ".git/objects/info/alternates"), join(project, ".git/objects") + "\n");
const files = new Map(), store = { put: (b) => { const h = createHash("sha256").update(b).digest("hex"); files.set(h, b); return h; }, get: (h) => files.get(h) };
const sum = [0, 0]; let n = 0, worst = 0; const end = Date.now() + 45000;
for (const [a, b] of execFileSync("git", ["-C", project, "log", "--merges", "--max-parents=2", "--format=%P"], { encoding: "utf8", maxBuffer: 1 << 28 }).trim().split("\n").map((l) => l.split(" "))) {
  if (Date.now() > end || n >= 60) break;
  try { const base = git("merge-base", a, b); if (base === a || base === b) continue; } catch { continue; }
  try { git("merge", "--abort"); } catch {}
  git("checkout", "-q", "-f", "-B", "feat", a); git("clean", "-qfdx"); git("update-ref", "refs/heads/other", b);
  const s = V.map((v) => v.takeBaseline(v.placeOf(work), store, "/nowhere", () => false));
  try { git("merge", "-q", "--no-edit", b); } catch { continue; }
  n++; const t = [Infinity, Infinity]; for (let r = 0; r < 3; r++) for (const i of n % 2 ? [0, 1] : [1, 0]) { const x = performance.now(); V[i].changesSince(V[i].placeOf(work), s[i], store, "/nowhere"); t[i] = Math.min(t[i], performance.now() - x); }
  sum[0] += t[0]; sum[1] += t[1]; worst = Math.max(worst, t[0] - t[1]);
}
console.log(project.split("/").pop(), n, "merges | mean ms now", (sum[0] / n).toFixed(1), "before", (sum[1] / n).toFixed(1), "| largest difference", worst.toFixed(0));

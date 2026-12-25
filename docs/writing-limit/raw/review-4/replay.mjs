// Real merges of public projects, made again by git itself (merge, rebase, pull), as tasks that write nothing. Wanted: 0. No hooks, no program of a project.
//   node replay.mjs REPO_OF_THE_TOOL PROJECT COUNT WORKDIR
import { execFileSync } from "node:child_process"; import { mkdirSync, rmSync, writeFileSync } from "node:fs"; import { basename, join } from "node:path"; import { createHash } from "node:crypto"; import { pathToFileURL } from "node:url";
const [tool, project, count, work] = process.argv.slice(2), at = (f) => import(pathToFileURL(join(tool, "src/limit", f)).href);
const { placeOf, takeBaseline, changesSince } = await at("tree.ts"), { measure } = await at("measure.ts");
const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_EDITOR: "true", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
mkdirSync(work, { recursive: true });
const git = (...a) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "gc.auto=0", ...a], { cwd: work, env, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).trim();
git("init", "-q"); writeFileSync(join(work, ".git/objects/info/alternates"), join(project, ".git/objects") + "\n");
const merges = execFileSync("git", ["-C", project, "log", "--merges", "--max-parents=2", "--format=%H %P"], { encoding: "utf8", maxBuffer: 1 << 28 }).trim().split("\n").map((l) => l.split(" "));
const files = new Map(), store = { put: (b) => { const h = createHash("sha256").update(b).digest("hex"); files.set(h, b); return h; }, get: (h) => files.get(h) };
const step = Math.max(1, merges.length / (count * 1.6)), end = Date.now() + 90_000; let n = 0;
for (let k = 0; Math.floor(k) < merges.length && n < Number(count) && Date.now() < end; k += step) {
  const [m, a, b] = merges[Math.floor(k)]; let used = false;
  try { const base = git("merge-base", a, b); if (base === a || base === b) continue; } catch { continue; }
  for (const [way, from, other] of [["merge", a, b], ["back", b, a], ["rebase", b, a], ["pull", a, b]]) {
    try { git("rebase", "--abort"); } catch {} try { git("merge", "--abort"); } catch {}
    git("checkout", "-q", "-f", "--detach", from); for (const r of git("for-each-ref", "--format=%(refname)").split("\n").filter(Boolean)) git("update-ref", "-d", r);
    git("checkout", "-q", "-f", "-B", "feat", from); git("clean", "-qfdx"); rmSync(join(work, ".git/logs"), { recursive: true, force: true }); rmSync(join(work, ".git/ORIG_HEAD"), { force: true }); if (way !== "pull") git("update-ref", "refs/heads/other", other);
    const start = takeBaseline(placeOf(work), store, "/nowhere", () => false);
    if (way === "pull") git("update-ref", "refs/remotes/origin/main", other);
    try { way === "rebase" ? git("rebase", "-q", other) : git("merge", "-q", "--no-edit", other); } catch { console.log(`conflict | ${basename(project)} | ${way} | ${m.slice(0, 9)}`); continue; }
    const all = changesSince(placeOf(work), start, store, "/nowhere"), r = measure(all.own ?? all); used = true;
    console.log(`${r.counted === 0 ? "ok" : "NOT 0"} | ${basename(project)} | ${way} | ${m.slice(0, 9)} | ${r.counted}${r.counted ? " " + JSON.stringify([r.charges, r.files.filter((f) => f.added).slice(0, 3)]) : ""}`);
  }
  if (used) n++;
}

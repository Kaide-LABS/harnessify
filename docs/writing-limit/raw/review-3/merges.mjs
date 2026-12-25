// Real merges of public projects, played as a task that does nothing else. Git's own automatic merge gives the same files as the real one, so the task wrote nothing: the size must be 0.
// Three ways: the first parent merges the second, the other way round, and the second rebased onto the first (one commit with the merged files on top of the first).
//   node --no-warnings merges.mjs REPO_OF_THE_TOOL PROJECT COUNT WORKDIR
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
const [tool, project, count, work] = process.argv.slice(2);
const at = (f) => import(join(tool, "src/limit", f));
const { placeOf, takeBaseline, changesSince } = await at("tree.ts"), { measure } = await at("measure.ts"), { STOPS } = await at("findings.ts");
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
mkdirSync(work, { recursive: true });
const git = (...a) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "core.autocrlf=false", ...a], { cwd: work, env, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).trim();
git("init", "-q");
writeFileSync(join(work, ".git/objects/info/alternates"), join(project, ".git/objects") + "\n");
const merges = execFileSync("git", ["-C", project, "log", "--merges", "--min-parents=2", "--max-parents=2", "--format=%H %P", "HEAD"], { encoding: "utf8" }).trim().split("\n").filter(Boolean).map((l) => l.split(" "));
const files = new Map(); const store = { put: (b) => { const h = createHash("sha256").update(b).digest("hex"); files.set(h, b); return h; }, get: (h) => files.get(h) };
const step = Math.max(1, Math.floor(merges.length / Number(count)));
for (let i = 0, n = 0; i < merges.length && n < Number(count); i += step) {
  const [m, a, b] = merges[i];
  let auto; try { auto = git("merge-tree", "--write-tree", a, b).split("\n")[0]; } catch { continue; } // a conflict
  if (auto !== git("rev-parse", `${m}^{tree}`)) continue; // changed by hand
  try { if (git("merge-base", a, b) === a) continue; } catch { continue; } // nothing to merge into
  n++;
  for (const [way, from, other, parents] of [["merge", a, b, [a, b]], ["back", b, a, [b, a]], ["rebase", b, a, [a]]]) {
    git("update-ref", "refs/heads/other", other); git("update-ref", "refs/heads/feat", from); git("symbolic-ref", "HEAD", "refs/heads/feat"); git("reset", "-q", "--hard"); git("clean", "-qfdx");
    const base = takeBaseline(placeOf(work), store, "/nowhere", () => false);
    git("reset", "-q", "--hard", git("commit-tree", `${m}^{tree}`, ...parents.flatMap((p) => ["-p", p]), "-m", "x"));
    const c = changesSince(placeOf(work), base, store, "/nowhere"), r = measure(c);
    console.log(JSON.stringify({ way, m: m.slice(0, 9), counted: r.counted, code: r.size.code.added, tests: r.size.test.added, charge: r.charges.dependencies, deps: r.new_dependencies.filter((d) => d.charged).map((d) => d.name), stops: r.findings.filter((f) => f.id in STOPS).map((f) => [f.id, f.count, f.where[0]]), files: r.files.filter((f) => f.added > 0 && f.class === "code").slice(0, 2).map((f) => `${f.path} ${f.added}`), said: c.notes.filter((x) => /merged|head-moved/.test(x)) }));
  }
}

// The counter over the last N non-merge commits, one JSON line per commit, for compare.py. Git objects only.
//   node --no-warnings counter.mjs SRC_LIMIT_DIR REPO N
import { execFileSync } from "node:child_process";
const [src, repo, n] = process.argv.slice(2);
const { measure } = await import(`${src}/measure.ts`);
const { readChanges } = await import(`${src}/tree.ts`);
const rows = execFileSync("git", ["-C", repo, "rev-list", "--no-merges", "--parents", "-n", n, "HEAD"], { encoding: "utf8" }).trim().split("\n");
for (const r of rows) {
  const [sha, parent = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"] = r.split(" ");
  const t = performance.now();
  const c = readChanges(repo, parent, sha);
  const m = measure(c);
  const line = (w, id) => { const [, p, l] = /^(.*):(\d+)$/.exec(w) ?? []; const f = c.changes.find((x) => x.path === p); return p === undefined ? w : `${w}: ${((/removed/.test(id) ? f?.old : f?.now)?.text ?? "").split("\n")[l - 1]?.trim().slice(0, 170)}`; };
  console.log(JSON.stringify({ sha: sha.slice(0, 10), ms: Math.round(performance.now() - t), subject: execFileSync("git", ["-C", repo, "log", "-1", "--format=%s", sha], { encoding: "utf8" }).trim(), ...m, findings: m.findings.map((f) => ({ ...f, lines: f.where.map((w) => line(w, f.id)) })) }));
}

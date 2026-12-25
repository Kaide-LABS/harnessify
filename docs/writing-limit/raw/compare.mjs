// The comparison of docs/writing-limit/COUNTER_FIXES.md: the last N non-merge commits of a repository, measured by the counter before and after the fixes,
// and by a second calculation (git's diff, lines matched as a multiset, no re-wrap rule; the unit rule is the present one, of units2.mjs). Reads git objects only; nothing from the repository is run.
//   git archive cb10e13 src/limit | tar x -C OLD
//   node --no-warnings docs/writing-limit/raw/compare.mjs REPO N OLD/src/limit "$PWD/src/limit" "$PWD/review/writing-limit/lib.mjs" OUT.json [SKIP]
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { units } from "./units2.mjs";
const [repo, n, oldDir, newDir, libPath, out, skip = "0"] = process.argv.slice(2);
const load = async (d) => ({ ...(await import(`${d}/measure.ts`)), ...(await import(`${d}/tree.ts`)) });
const [O, N, lib] = [await load(oldDir), await load(newDir), await import(libPath)];
const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8", maxBuffer: 1 << 29, input: "" });
const classes = [await import(`${oldDir}/classify.ts`), await import(`${newDir}/classify.ts`)];
const rows = [];
for (const sha of git("rev-list", "--no-merges", `--skip=${skip}`, "-n", n, "HEAD").trim().split("\n")) {
  const parent = git("rev-list", "--parents", "-n", "1", sha).trim().split(" ")[1] ?? git("hash-object", "-t", "tree", "--stdin").trim();
  const row = { sha: sha.slice(0, 8), subject: git("log", "-1", "--format=%s", sha).trim() };
  for (const [key, V] of [["old", O], ["now", N]]) {
    const t = performance.now();
    const m = V.measure(V.readChanges(repo, parent, sha));
    row[key] = { ms: Math.round(performance.now() - t), added: m.size.code.added, counted: m.counted, charges: m.charges, findings: m.findings, notes: m.notes, test: m.size.test.added, config: m.size.config.added };
    const changes = V.readChanges(repo, parent, sha).changes;
    for (const f of m.findings) f.lines = f.where.map((w) => { const [, p, l] = /^(.*):(\d+)$/.exec(w) ?? []; if (p === undefined) return w; const c = changes.find((x) => x.path === p); const gone = /removed/.test(f.id); return `${w}: ${((gone ? c?.old : c?.now)?.text ?? "").split("\n")[l - 1]?.trim().slice(0, 160)}`; });
  }
  const diff = git("show", "--format=", "--unified=0", "--no-renames", "--no-color", "--no-ext-diff", "--no-textconv", sha).split("\n");
  for (const [key, C] of [["second", classes[0]], ["secondNow", classes[1]]]) {
    const added = [], removed = [];
    let path = "", existed = true, inHunk = false;
    for (const l of diff) {
      if (l.startsWith("diff --git ")) { inHunk = false; existed = true; }
      else if (l.startsWith("@@")) inHunk = true;
      else if (!inHunk && (l.startsWith("+++ ") || l.startsWith("--- "))) { if (l === "--- /dev/null") existed = false; else if (!l.endsWith(" /dev/null")) path = l.slice(6).replace(/\t$/, ""); }
      else if (inHunk && /^[+-]/.test(l) && C.classOf(path, { existed }) === "code") (l[0] === "+" ? added : removed).push(l.slice(1));
    }
    row[key] = units(lib.netAdded(added, removed).join("\n"));
  }
  rows.push(row);
}
writeFileSync(out, JSON.stringify(rows));
console.log(repo.split("/").pop(), rows.length, "old=second", rows.filter((r) => r.old.added === r.second).length, "new=second", rows.filter((r) => r.now.added === r.secondNow).length);

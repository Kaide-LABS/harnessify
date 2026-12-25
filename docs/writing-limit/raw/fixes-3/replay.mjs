// Real merges of public projects, played as tasks that write nothing: the size must be 0. After merges.mjs of the third review, with a fourth way (a pull) and
// a choice of the merges in which both sides changed a list of packages. No program of a project runs; git makes the same merge again and hooks are off.
//   node --no-warnings replay.mjs REPO_OF_THE_TOOL PROJECT COUNT WORKDIR all|lists
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
const [tool, project, count, work, which = "all"] = process.argv.slice(2);
const at = (f) => import(pathToFileURL(join(tool, "src/limit", f)).href);
const { placeOf, takeBaseline, changesSince } = await at("tree.ts"), { measure } = await at("measure.ts"), { STOPS } = await at("findings.ts");
const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_LFS_SKIP_SMUDGE: "1" };
mkdirSync(work, { recursive: true });
const git = (...a) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "core.autocrlf=false", ...a], { cwd: work, env, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).trim();
git("init", "-q");
writeFileSync(join(work, ".git/objects/info/alternates"), join(project, ".git/objects") + "\n");
let merges = execFileSync("git", ["-C", project, "log", "--merges", "--max-parents=2", "--format=%H %P", "HEAD"], { encoding: "utf8", maxBuffer: 1 << 28 }).trim().split("\n").filter(Boolean).map((l) => l.split(" "));
const LIST = /(^|\/)(package\.json|requirements[^\/]*\.txt|pyproject\.toml|go\.mod|Cargo\.toml)$/;
const lists = (a, b) => git("diff-tree", "-r", "--name-only", "--no-renames", a, b).split("\n").some((p) => LIST.test(p));
const files = new Map(), store = { put: (b) => { const h = createHash("sha256").update(b).digest("hex"); files.set(h, b); return h; }, get: (h) => files.get(h) };
const step = which === "lists" ? 1 : Math.max(1, Math.floor(merges.length / (Number(count) * 1.5)));
const end = Date.now() + 100_000;
for (let i = 0, n = 0; i < merges.length && n < Number(count) && Date.now() < end; i += step) {
  const [m, a, b] = merges[i];
  try {
    const base = git("merge-base", a, b);
    if (base === a || base === b) continue; // nothing to merge into
    if (which === "lists" && !(lists(base, a) && lists(base, b))) continue;
    if (git("merge-tree", "--write-tree", a, b).split("\n")[0] !== git("rev-parse", `${m}^{tree}`)) continue; // changed by hand
  } catch { continue; } // a conflict
  n++;
  for (const [way, from, other, parents] of [["merge", a, b, [a, b]], ["back", b, a, [b, a]], ["rebase", b, a, [a]], ["pull", a, b, [a, b]]]) {
    for (const r of git("for-each-ref", "--format=%(refname)").split("\n").filter(Boolean)) git("update-ref", "-d", r);
    if (way !== "pull") git("update-ref", "refs/heads/other", other);
    git("update-ref", "refs/heads/feat", from); git("symbolic-ref", "HEAD", "refs/heads/feat"); git("reset", "-q", "--hard"); git("clean", "-qfdx");
    const start = takeBaseline(placeOf(work), store, "/nowhere", () => false);
    if (way === "pull") git("update-ref", "refs/remotes/origin/main", other);
    git("reset", "-q", "--hard", git("commit-tree", `${m}^{tree}`, ...parents.flatMap((p) => ["-p", p]), "-m", "x"));
    const all = changesSince(placeOf(work), start, store, "/nowhere"), r = measure(all.own ?? all);
    const unread = r.notes.filter((x) => x.startsWith("manifest-unreadable"));
    console.log(JSON.stringify({ project: basename(project), way, m: m.slice(0, 9), counted: r.counted, code: r.size.code.added, deps: r.new_dependencies.filter((d) => d.charged).map((d) => `${d.manifest}:${d.name}`), unread, stops: r.findings.filter((f) => f.id in STOPS).map((f) => f.id), files: r.files.filter((f) => f.added > 0 && f.class === "code").slice(0, 2).map((f) => `${f.path} ${f.added}`) }));
  }
}

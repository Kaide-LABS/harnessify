// Tasks that write something around a merge, rebase or pull, with a size known beforehand. The command itself runs.
//   TOOL=repo node known.mjs PART PARTS
import { desk, git, put, commit, code, tmp } from "./kit.mjs";
import { renameSync, rmSync, readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path";
const [part, parts] = process.argv.slice(2).map(Number);
const pkg = (l) => JSON.stringify({ name: "x", dependencies: Object.fromEntries(l.map((n) => [n, "1"])) }, null, 2) + "\n";
const deps = ["d1", "d2", "d3", "d4", "d5", "d6"], A = code(40, "a"), TH = code(200, "th"), P = join;
const ways = {
  merge: { go: (d) => git(d, "merge", "-q", "--no-edit", "main") },
  rebase: { go: (d) => git(d, "rebase", "-q", "main") },
  pull: { far: true, go: (d) => git(d, "pull", "-q", "--no-rebase", "--no-edit", "origin", "main") },
  "pull --rebase": { far: true, go: (d) => git(d, "pull", "-q", "--rebase", "origin", "main") },
};
// after: what the task does once the work of others is in. before: what it does first. want: its true size.
const works = {
  "new file": { after: (d) => put(d, { "mine.ts": code(20, "m") }), want: 160 },
  "own commit before, new file after": { before: (d) => commit(d, { "pre.ts": code(10, "p") }), after: (d) => put(d, { "mine.ts": code(20, "m") }), want: 240 },
  "edits a merged file": { after: (d) => put(d, { "th.ts": TH + code(20, "m") }), want: 160 },
  "edits a file both have": { after: (d) => put(d, { "a.ts": readFileSync(P(d, "a.ts"), "utf8") + code(20, "m") }), want: 160 },
  "git mv of a merged file": { after: (d) => { git(d, "mv", "th.ts", "moved.ts"); put(d, { "mine.ts": code(20, "m") }); }, want: 160 },
  "plain mv of a merged file": { after: (d) => { renameSync(P(d, "th.ts"), P(d, "moved.ts")); put(d, { "mine.ts": code(20, "m") }); }, want: 160 },
  "plain mv, then commit": { after: (d) => { renameSync(P(d, "th.ts"), P(d, "moved.ts")); commit(d, { "mine.ts": code(20, "m") }); }, want: 160 },
  "plain mv of a file both have": { after: (d) => { renameSync(P(d, "a.ts"), P(d, "b.ts")); put(d, { "mine.ts": code(20, "m") }); }, want: 160 },
  "merged function moved to a new file": { after: (d) => put(d, { "th.ts": code(100, "th"), "half.ts": TH.split("\n").slice(100).join("\n"), "mine.ts": code(20, "m") }), want: 160 },
  "merged file deleted, other code written": { after: (d) => { rmSync(P(d, "th.ts")); put(d, { "mine.ts": code(200, "m") }); }, want: 1600 },
  "own package": { after: (d) => put(d, { "package.json": pkg([...deps, "own", "zzz"]), "mine.ts": code(20, "m") }), want: 660 },
  "own package, list moved with plain mv": { after: (d) => { rmSync(P(d, "package.json")); put(d, { "app/package.json": pkg([...deps, "zzz"]), "mine.ts": code(20, "m") }); }, want: 160 },
};
let n = 0;
for (const [way, w] of Object.entries(ways)) for (const [work, k] of Object.entries(works)) {
  if (n++ % parts !== part) continue;
  try {
    const d = desk({ "a.ts": A, "package.json": pkg(deps) }), dir = d.dir; let o = dir;
    git(dir, "config", "user.name", "t"); git(dir, "config", "user.email", "t@example.invalid");
    if (w.far) { const f = tmp(); git(f, "init", "-q", "--bare", "-b", "main"); git(dir, "remote", "add", "origin", f); git(dir, "push", "-q", "origin", "main"); o = tmp(); git(o, "clone", "-q", f, "."); }
    git(dir, "checkout", "-qb", "feat"); commit(dir, { "x.ts": code(5, "x") });
    const theirs = () => { if (!w.far) git(dir, "checkout", "-q", "main"); commit(o, { "th.ts": TH, "a.ts": code(30, "q") + A, "package.json": pkg([...deps, "zzz"]) }); if (w.far) git(o, "push", "-q", "origin", "main"); else git(dir, "checkout", "-q", "feat"); };
    if (!w.far) theirs();
    const s = d.run("start", "--task", "t", "--units", "3000", "--kind", "feature"); if (s.s) throw new Error(s.err);
    if (w.far) theirs();
    k.before?.(dir); w.go(dir); k.after(dir);
    const c = d.run("check").j, own = c.counted - c.fetched;
    console.log(`${own === k.want ? "ok   " : own > k.want ? "LARGE" : "SMALL"} | ${way} | ${work} | want ${k.want} | own ${own} | counted ${c.counted}`);
  } catch (e) { console.log(`ERROR | ${way} | ${work} | ${e.message.slice(0, 200)}`); }
}

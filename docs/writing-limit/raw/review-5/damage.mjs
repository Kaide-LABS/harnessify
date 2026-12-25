// Ten small damages to the changed lines, other ones than the author's.  node damage.mjs REPO WORKDIR PART PARTS
import { execFileSync, spawnSync } from "node:child_process"; import { readFileSync, writeFileSync, readdirSync } from "node:fs"; import { join } from "node:path";
const [repo, work, part, parts] = process.argv.slice(2);
const M = [
  ["a merged line can be taken twice", "brought.set(key(l), b - by);", ""],
  ["a wanted line can be taken twice", "wanted.set(key(l), w - by);", ""],
  ["surplus lines of the task count too in what lacks", "Math.min(w, 0)", "w"],
  ["one line too many is called moved", "+ Math.min(w, 0) > 0", "+ Math.min(w, 0) >= 0"],
  ["a line moved with another indentation is not known", "l.replace(/\\s+/g, \"\")", "l"],
  ["a file that is still there has an empty old side", "old: here.get(path) ?? null, now: here.get(path)", "old: null, now: here.get(path)"],
  ["a binary file that is still there is taken in", " && here.get(t.path)?.text !== null)", ")"],
  ["a file too large to read is not left out", " || typeof found === \"number\") touched", ") touched"],
  ["after a move to another branch every file counts as lost", "(to === null || t.old !== null) && ", ""],
  ["a changed file is read a second time and not credited", "paths.has(shown(raw)) || !there.has(raw)", "!there.has(raw)"],
];
const dir = join(work, `m${part}`); execFileSync("git", ["clone", "-q", repo, dir]);
const all = readdirSync(join(dir, "src/limit")).filter((f) => f.endsWith(".test.ts") && !/^(crash|time)/.test(f)), first = ["fixes4.test.ts", "fixes3.test.ts"];
for (const [i, [what, from, to]] of M.entries()) {
  if (i % parts != part) continue;
  const p = join(dir, "src/limit/tree.ts"), text = readFileSync(p, "utf8");
  if (text.split(from).length !== 2) { console.log(`NOT APPLIED | ${what}`); continue; }
  writeFileSync(p, text.replace(from, () => to)); let by = "";
  for (const group of [first.slice(0, 1), [...first.slice(1), ...all.filter((f) => !first.includes(f))]]) { const r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-concurrency=1", "--test-reporter=tap", ...group.map((f) => `src/limit/${f}`)], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 28 }); if (r.status !== 0) { by = /^\s*not ok \d+ - (.*)$/m.exec(r.stdout)?.[1].slice(0, 90) ?? "stops"; break; } }
  writeFileSync(p, text); console.log(`${by ? "noticed" : "NOT NOTICED"} | ${what} | ${by}`);
}

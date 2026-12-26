// Small damages to the lines changed after the short check, and the three that no test had noticed. Each should be noticed by a test.
//   node damage.mjs REPO WORKDIR PART PARTS [WORD]
import { execFileSync, spawnSync } from "node:child_process"; import { readFileSync, writeFileSync, readdirSync } from "node:fs"; import { join } from "node:path";
const [repo, work, part, parts, word = ""] = process.argv.slice(2);
const M = [
  ["tree", "a renamed file is looked for in the index only", "|| linked(raw) ? null : open(raw)", "|| linked(raw) ? null : (open(raw) ?? { length: 0, includes: () => false, toString: () => '' })"],
  ["tree", "the index is not asked", "|| !there.has(raw) || linked", "|| linked"],
  ["tree", "links in the path are not looked for", " || linked(raw) ?", " ?"],
  ["tree", "only the last part of a path is looked at for a link", "raw.split(\"/\").some((_, i, parts) =>", "raw.split(\"/\").some((_, i, parts) => i === parts.length - 1 &&"],
  ["tree", "a file that is there counts as gone", ": side(found));", ": null);"],
  ["tree", "files that are there get credit on another branch too", "|| (to !== null && found !== null) ||", "||"],
  ["tree", "large folders of others are read", "      leaveOut(root, touched, [], notes);\n", ""],
  ["tree", "the moved part also counts on another branch", "merged && by === 1 &&", "by === 1 &&"],
  ["tree", "the moved part is charged", "w * by <= 0 && !moved", "w * by <= 0"],
  ["tree", "a line that both sides added is free", "+ Math.min(w, 0) > 0", "> 0"],
  ["tree", "a line that is still there is free", "(lacking.get(key(l)) ?? 0) + Math.min(w, 0) > 0", "true"],
  ["tree", "what is missing is counted the wrong way round", "tally(theirs, now)", "tally(now, theirs)"],
  ["deps", "a list that is still there also makes packages known", "c.now === null && nameOf", "nameOf"],
  ["stranded", "a relative link is read from the wrong folder", "real(resolve(dirname(path), readlinkSync(path)))", "real(resolve(readlinkSync(path)))"],
  ["task", "every command looks for a lost folder, not only close", "closing ? stranded(repo, id) : null", "stranded(repo, id)"],
];
const dir = join(work, `m${part}`); execFileSync("git", ["clone", "-q", repo, dir]);
const all = readdirSync(join(dir, "src/limit")).filter((f) => f.endsWith(".test.ts") && !/^(crash|time)/.test(f)), first = ["fixes4.test.ts", "fixes3.test.ts"];
for (const [i, [file, what, from, to]] of M.filter((m) => m[1].includes(word)).entries()) {
  if (i % parts != part) continue;
  const p = join(dir, `src/limit/${file}.ts`), text = readFileSync(p, "utf8");
  if (text.split(from).length !== 2) { console.log(`NOT APPLIED | ${file} | ${what}`); continue; }
  writeFileSync(p, text.replace(from, () => to)); let by = "";
  for (const group of [first.slice(0, 1), first.slice(1), all.filter((f) => !first.includes(f))]) { const r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-concurrency=1", "--test-reporter=tap", ...group.map((f) => `src/limit/${f}`)], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 28 }); if (r.status !== 0) { by = /^\s*not ok \d+ - (.*)$/m.exec(r.stdout)?.[1].slice(0, 90) ?? "stops"; break; } }
  writeFileSync(p, text); console.log(`${by ? "noticed" : "NOT NOTICED"} | ${file} | ${what} | ${by}`);
}

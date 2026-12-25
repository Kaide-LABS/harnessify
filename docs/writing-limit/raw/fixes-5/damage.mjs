// Six small damages to the lines changed for D1. Each should be noticed by a test.
//   node damage.mjs REPO WORKDIR PART PARTS [WORD]
import { execFileSync, spawnSync } from "node:child_process"; import { readFileSync, writeFileSync, readdirSync } from "node:fs"; import { join } from "node:path";
const [repo, work, part, parts, word = ""] = process.argv.slice(2);
const M = [
  ["tree", "the repair never runs", "(brought.get(k) ?? 0) > 0)) {", "false)) {"],
  ["tree", "in such a file nothing counts as brought in", "Math.min(n, Math.max(0, more.get(k) ?? 0))", "0"],
  ["tree", "the versions are in the wrong order", "[old, was, theirs].map(", "[was, old, theirs].map("],
  ["tree", "a clash is an error", "\"--union\", ", ""],
  ["tree", "a copy with another indentation is not known", "lines(s).map(key)", "lines(s)"],
  ["tree", "the temporary folder stays", "    rmSync(dir, { recursive: true, force: true });\n", ""],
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

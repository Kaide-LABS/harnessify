// Fifteen small damages to the changed lines. Each should be noticed by a test.  node damage.mjs REPO WORKDIR PART PARTS
import { execFileSync, spawnSync } from "node:child_process"; import { readFileSync, writeFileSync, readdirSync } from "node:fs"; import { join } from "node:path";
const [repo, work, part, parts] = process.argv.slice(2);
const M = [
  ["deps", "a list that is still there also makes packages known", "c.now === null && nameOf", "nameOf"],
  ["tree", "the version at the start is not kept", "[...(c.old?.versions ?? [c.old]), t.now]", "[...(c.old?.versions ?? []), t.now]"],
  ["tree", "a file from elsewhere is not marked", "old: null, now: null, elsewhere: true", "old: null, now: null"],
  ["tree", "before and after of the others exchanged", "credited(c.old, t.old, t.now, c.now)", "credited(c.old, t.now, t.old, c.now)"],
  ["tree", "only files that are gone get credit", "(paths.has(shown(raw)) || !there.has(raw))", "!there.has(raw)"],
  ["tree", "the credit for files changed at the start runs backwards", "credit(base.tree as string, tree as string,", "credit(tree as string, base.tree as string,"],
  ["tree", ".kube/config is copied", "|\\.kube\\/config", ""],
  ["tree", "key.ppk is copied", "|key|ppk|", "|key|"],
  ["stranded", "a repository made around the folder is taken for it", "placeOf(at).root === at ? null : at", "null"],
  ["stranded", "only a named task is found", "!t.closed || ", ""],
  ["stranded", "a relative link is read from the wrong folder", "real(resolve(dirname(path), readlinkSync(path)))", "real(resolve(readlinkSync(path)))"],
  ["task", "every command looks for a lost folder, not only close", "closing ? stranded(repo, id) : null", "stranded(repo, id)"],
  ["measure", "the mark of a file from elsewhere is lost", "({ ...c, old: opened", "({ path: c.path, old: opened"],
  ["findings", "a name that ends in test, as in latest(, counts as a test", "/(?<![.\\w$])((Deno", "/(?<![.$])((Deno"],
  ["findings", "from . import a_test is not seen", "(tests?|\\w+_tests?|test_\\w+)\\b/.test(line)) return true;\n  const", "(tests?|test_\\w+)\\b/.test(line)) return true;\n  const"],
];
const dir = join(work, `m${part}`); execFileSync("git", ["clone", "-q", repo, dir]);
const all = readdirSync(join(dir, "src/limit")).filter((f) => f.endsWith(".test.ts") && !/^(crash|time)/.test(f)), order = ["fixes3.test.ts", ...all.filter((f) => f !== "fixes3.test.ts")];
for (const [i, [file, what, from, to]] of M.entries()) {
  if (i % parts != part) continue;
  const p = join(dir, `src/limit/${file}.ts`), text = readFileSync(p, "utf8");
  if (text.split(from).length !== 2) { console.log(`NOT APPLIED | ${file} | ${what}`); continue; }
  writeFileSync(p, text.replace(from, () => to)); let by = "";
  for (const group of [order.slice(0, 1), order.slice(1)]) { const r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-concurrency=2", "--test-reporter=tap", ...group.map((f) => `src/limit/${f}`)], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 28 }); if (r.status !== 0) { by = /^\s*not ok \d+ - (.*)$/m.exec(r.stdout)?.[1].slice(0, 90) ?? "stops"; break; } }
  writeFileSync(p, text); console.log(`${by ? "noticed" : "NOT NOTICED"} | ${file} | ${what} | ${by}`);
}

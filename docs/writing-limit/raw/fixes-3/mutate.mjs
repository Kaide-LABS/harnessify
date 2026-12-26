// Small damages to what this round changed, and the three of the third review that guard numbers of phase 5. Each must be noticed by a test.
//   node mutate.mjs REPO WORKDIR PART PARTS
import { execFileSync, spawnSync } from "node:child_process"; import { readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path";
const [repo, work, part, parts] = process.argv.slice(2);
const M = [
  ["tree", "review 3: a first parent is not enough for the move", '"--first-parent", "--parents"', '"--parents"'],
  ["task", "review 3: the part of a server is in the number that refuses writes", "c.measure.counted - c.fetched, counted_at", "c.measure.counted, counted_at"],
  ["task", "review 3: a replan is judged with the part of a server", "counted: measured.counted - c.fetched", "counted: measured.counted"],
  ["deps", "a merged list is read as put together", "old?.versions ?? [old]", "[old]"],
  ["deps", "a list that has moved is not known", "flatMap((c) => c.old?.versions ?? [])", "flatMap(() => [])"],
  ["deps", "a moved list of any name makes packages known", "&& nameOf(c.path) === nameOf(path)", ""],
  ["tree", "only the start's version is kept", "[...(c.old?.versions ?? [c.old]), t.now]", "[c.old]"],
  ["tree", "only the last merged version is kept", "[...(c.old?.versions ?? [c.old]), t.now]", "[c.old, t.now]"],
  ["tree", "files with another name are not looked for", "|| !there.has(raw)", ""],
  ["tree", "files that are only on the branch left behind are free", "&& (to === null || t.old !== null)", ""],
  ["tree", "after a rebase no renamed file is found", "(to === null || t.old !== null)", "to === null"],
  ["tree", "of a file that is gone nothing is credited", "(now !== null && w * by <= 0)", "w * by <= 0"],
  ["tree", "a file gone on both sides ends the credit", "theirs !== null && theirs.text", "theirs?.text"],
  ["tree", "files changed at the start know nothing of a pull", "if (to !== null && base.dirty.length > 0) credit", "if (false) credit"],
  ["tree", "that credit is given for every file", "only === undefined || only.has(raw)", "true"],
  ["tree", "a merge is named only sometimes", 'if (to === null) notes.push("merged")', 'if (false) notes.push("merged")'],
  ["tree", "a deleted folder is measured as empty", 'if (!existsSync(root)) throw new Error("the folder of this task is gone");', ""],
  ["tree", "prod.env is copied", "\\.(env|pem", "\\.(pem"],
  ["tree", "auth.json is copied", "(auth|token|", "(token|"],
  ["measure", "lines of a file that is elsewhere count as removed", ".filter((l) => !elsewhere.has(l.path))", ""],
  ["stranded", "a deleted folder has no real path", '["ENOENT", "ENOTDIR"]', '["ENOTDIR"]'],
  ["stranded", "a link to a deleted folder is not followed", "?.isSymbolicLink() === true", " === null"],
  ["stranded", "the search goes past another repository", 'existsSync(join(at, ".git")) || dirname', "dirname"],
  ["stranded", "a task that is named and closed is not found", " || t.task === id", ""],
  ["stranded", "a damaged git counts as in order", "return at;", "return null;"],
  ["task", "a task switched off stays open", "!(closing && isOpen(around, id))", "true"],
  ["cli", "a deleted folder under the shell stops close", "return process.env.PWD;", "throw e;"],
  ["findings", "imports with @/ are not seen", "|@\\/|src\\/)/", "|src\\/)/"],
  ["findings", "imports with src/ are not seen", "|@\\/|src\\/)/", "|@\\/)/"],
  ["findings", "imports with # are not found", "<>{},;#]+", "<>{},;]+"],
  ["findings", "from . import tests is not seen", "import\\b[^#]*\\b(tests?|", "import\\b[^#]*\\b("],
  ["findings", "a word in a comment is an import", "import\\b[^#]*", "import\\b.*"],
  ["findings", "a pattern at work counts as a test", "/(?<![.\\w$])((Deno", "/\\b((Deno"],
  ["findings", "Deno.test is no test", "(Deno|QUnit|t|test)", "(QUnit|t|test)"],
  ["findings", "a TODO after code stops work", "l.text.slice(0, l.text.length - comment.length)", "l.text"],
  ["findings", "code behind ; is a comment", 'comment.startsWith(";")', "false"],
];
const dir = join(work, `d${part}`); execFileSync("git", ["clone", "-q", repo, dir]);
for (const [i, [file, what, from, to]] of M.entries()) {
  if (i % Number(parts) !== Number(part)) continue;
  const p = join(dir, `src/limit/${file}.ts`), text = readFileSync(p, "utf8");
  if (text.split(from).length !== 2) { console.log(`NOT APPLIED | ${file} | ${what} | ${text.split(from).length - 1}`); continue; }
  writeFileSync(p, text.replace(from, () => to)); let by = "";
  for (const t of ["fixes3", "fixes2", "findings", "around"]) { const r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", `src/limit/${t}.test.ts`], { cwd: dir, encoding: "utf8", timeout: 200000 }); if (r.status !== 0) { by = `${t}: ${/^not ok \d+ - (.*)$/m.exec(r.stdout)?.[1].slice(0, 80) ?? "stops"}`; break; } }
  console.log(`${by === "" ? "NOT NOTICED" : "noticed"} | ${file} | ${what} | ${by}`); writeFileSync(p, text);
}

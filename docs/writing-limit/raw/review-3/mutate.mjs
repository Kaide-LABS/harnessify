// Small damages to what this round changed; none is on the lists of the reports. Each must be noticed by a test.  node mutate.mjs REPO WORKDIR PART PARTS
import { execFileSync, spawnSync } from "node:child_process"; import { readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path";
const [repo, work, part, parts] = process.argv.slice(2);
const M = [
  ["classify", "Tests/ folders are code", "|([^\\/]+\\.)?Tests|", "|"],
  ["classify", "src/jvmTest is code", "|src\\/[a-z][A-Za-z0-9]*Test)", ")"],
  ["classify", "test_a.rb is code", "test[-_][^\\/]+\\.[A-Za-z0-9]+$|", "test[-_][^\\/]+\\.py$|"],
  ["classify", "conftest.py is code", "|(^|\\/)conftest\\.py$", ""],
  ["classify", "node_modules is taken only at the top", "const VENDORED = /(^|\\/)", "const VENDORED = /(^)"],
  ["findings", "a TODO in NotImplementedError is only asked about once", "(?!.*\\b(TODO|FIXME|XXX)\\b)/", "/"],
  ["findings", "a comment counts as a moved test", "CASE, s.live.code.added", "CASE, code.added"],
  ["findings", "a Dockerfile that starts a test file is not seen", "(package\\.json|Dockerfile)$/.test(l.path))].filter", "(package\\.json)$/.test(l.path))].filter"],
  ["findings", "import_module of tests is not seen", "if (/\\b(import_module|__import__|run_module)", "if (/\\b(xx)"],
  ["findings", "settings of tools count as a start", "TOOL_SETTINGS.test(l.path) || ", ""],
  ["tree", "a first parent is not enough for the move", '"--first-parent", "--parents"', '"--parents"'],
  ["tree", "a merge is not named", 'if (changed.size > 0 && to === null) notes.push("merged");', ""],
  ["tree", "a merge is named also after a move", "if (changed.size > 0 && to === null)", "if (changed.size > 0)"],
  ["tree", "without a common commit nothing is credited", 'shared === "" ? emptyTree(root) : shared', 'shared === "" ? tip : shared'],
  ["tree", "an unchanged merged file is credited line by line only", "if (theirs?.text === now?.text) return theirs;", ""],
  ["tree", "FETCH_HEAD is not looked at", 'one(git(root, ["rev-parse", "--revs-only", "FETCH_HEAD"]))', '""'],
  ["tree", "a fast-forward pick passes for its own", ": fast-forward$|", "xx: fast-forward$|"],
  ["tree", "the start of a rebase passes for its own", "\\((start|finish)\\)", "\\((finish)\\)"],
  ["tree", "folders over 20 MB with few files are read", "|| s.bytes > LARGE.bytes", ""],
  ["tree", "a large folder of the start is copied", "  leaveOut(root, entries, notes);\n  const there", "  const there"],
  ["tree", "files in a large folder known at the start are asked for", "leaveOut(root, entries, notes, base.notes);", "leaveOut(root, entries, notes);"],
  ["tree", "coverage/ is walked without git", '"coverage", ', ""],
  ["tree", "git's words for no repository are not asked for", "if (base.tree !== null && repository === null) throw", "if (false) throw"],
  ["task", "the part of a server is in the number that refuses writes", "c.measure.counted - c.fetched, counted_at", "c.measure.counted, counted_at"],
  ["task", "a replan is judged with the part of a server", "counted: measured.counted - c.fetched", "counted: measured.counted"],
  ["task", "a mistake in the settings opens a new task too", "if (!closing || !known) throw e;\n  }\n  if (!settings", "if (!known) throw e;\n  }\n  if (!settings"],
  ["task", "the reason is not written to errors.log", "    logError(dir, `task ${t.task}: ${reason}`);\n    return unknown", "    return unknown"],
  ["text", "a reason with a full stop gets two", '.replace(/\\.$/, "")', ""],
  ["budget", "an earlier line is not forgiven its server part in over_by", "counted - c.fetched - (t.budget", "counted - (t.budget"],
  ["state", "tidy keeps halves of files for ever", "(f.endsWith(\".tmp\") && age > STALE_MS)", "false"],
];
const dir = join(work, `n${part}`); execFileSync("git", ["clone", "-q", repo, dir]);
for (const [i, [file, what, from, to]] of M.entries()) {
  if (i % Number(parts) !== Number(part)) continue;
  const p = join(dir, `src/limit/${file}.ts`), text = readFileSync(p, "utf8");
  if (text.split(from).length !== 2) { console.log(`NOT APPLIED | ${file} | ${what} | ${text.split(from).length - 1}`); continue; }
  writeFileSync(p, text.replace(from, () => to)); let by = "";
  for (const t of ["fixes2", "findings", "counter", "state", "fixes", "review", "around", "joined", "limit"]) { const r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-reporter=tap", `src/limit/${t}.test.ts`], { cwd: dir, encoding: "utf8", timeout: 120000 }); if (r.status !== 0) { by = `${t}: ${/^not ok \d+ - (.*)$/m.exec(r.stdout)?.[1].slice(0, 80) ?? "stops"}`; break; } }
  console.log(`${by === "" ? "NOT NOTICED" : "noticed"} | ${file} | ${what} | ${by}`); writeFileSync(p, text);
}

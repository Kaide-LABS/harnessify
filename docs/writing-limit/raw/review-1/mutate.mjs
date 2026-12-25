// Damages the counter in small ways, one at a time, and runs its tests (all but the slow time.test.ts).
//   node --no-warnings mutate.mjs REPO WORKDIR PART PARTS      (WORKDIR gets one clone per part)
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
const [repo, work, part, parts] = process.argv.slice(2);
const M = [
  ["tree", "monitor program not switched off", '["core.fsmonitor", "false"], ', ""],
  ["tree", "filters not switched off", "return [[`${d}.clean`", "X"], // replaced below
  ["tree", "replaced objects are honoured", '"--no-replace-objects", ', ""],
  ["tree", "a folder that links outside is read", "if (inside.get(folder) !== true) return null;", ""],
  ["tree", "network protocols allowed", 'GIT_ALLOW_PROTOCOL: "none", GIT_NO_LAZY_FETCH: "1", ', ""],
  ["tree", "GIT_* variables of the caller are kept", 'filter(([k]) => !k.toUpperCase().startsWith("GIT_"))', "filter(() => true)"],
  ["tree", "one object under many names is charged once", "spend(cost(s) * (uses.get(oid) as number))", "spend(cost(s))"],
  ["tree", "skip-worktree files not looked at", 'tag === "S" || ', ""],
  ["tree", "unmerged path forgets its old side", "?? before, now:", "?? null, now:"],
  ["tree", "no note for a submodule", "notes.push(`submodule:", "void (`submodule:"],
  ["tree", "links are read as files", "/^100/", "/^1[02]0/"],
  ["measure", "comment allowance rounded down", "Math.round(COMMENT_ALLOWANCE", "Math.floor(COMMENT_ALLOWANCE"],
  ["measure", "re-wrap: closing comma kept", ".replace(/,(?=[)\\]}])/g, \"\")", ""],
  ["measure", "re-wrap: quote style kept", ".replace(/'/g, '\"')", ""],
  ["measure", "re-wrap: one removed run pays for many", "if (n > 0) from.set(r.joined, n - 1);", ""],
  ["measure", "blob charge starts one character later", ">= BLOB_CHARS", "> BLOB_CHARS"],
  ["measure", "blob charge does not subtract the units", "- paid(l), 0)", ", 0)"],
  ["measure", "no note when a source file is not counted", "notes.push(`source-not-counted:", "void (`source-not-counted:"],
  ["measure", "file list not cut at 20", "files.slice(0, 20)", "files"],
  ["measure", "zero bytes: tests not reported", '(cls === "code" || cls === "test") && isSource', 'cls === "code" && isSource'],
  ["classify", "new files in generated-looking places are free", "(facts.existed === true || under(path, facts.generated))", "true"],
  ["classify", "C# tests are code", "Tests?\\.(java|kt|cs)$", "Tests?\\.(java|kt)$"],
  ["classify", ".mdx is code", "md|mdx|rst", "md|rst"],
  ["classify", "poetry.lock is code", "poetry\\.lock|", ""],
  ["classify", "text files up to 6 MB are read", "MAX_TEXT_BYTES = 5_000_000", "MAX_TEXT_BYTES = 6_000_000"],
  ["units", "scripts without spaces: three characters a unit", "Math.ceil(points(d[0]) / 2)", "Math.ceil(points(d[0]) / 3)"],
  ["findings", "removed tests: comments count as tests", 'lost("tests-removed", s.live.test', 'lost("tests-removed", s.lines.test'],
  ["findings", "code in data from 11 lines", "s.code >= 10", "s.code >= 11"],
  ["findings", "code in data: share not looked at", " && s.code * 5 >= s.all", ""],
  ["findings", "low guard density at 0.4", "(0.5 * g.oldGuards)", "(0.4 * g.oldGuards)"],
  ["findings", "dense lines: old share not doubled", "(2 * old.dense)", "(1 * old.dense)"],
  ["findings", "every finding lists all places", "where: where.slice(0, 5) });\n  };", "where });\n  };"],
  ["deps", "a new manifest is charged", "charged: old !== null && kind", "charged: kind"],
  ["deps", "optional dependencies not seen", '"optionalDependencies", ', ""],
  ["deps", "vendored manifests are read", 'cls === "vendored" || ', ""],
  ["cli", "limit reached counts as above", "result.counted > max", "result.counted >= max"],
  ["cli", "an error exits with 1", "process.exitCode = 2", "process.exitCode = 1"],
];
M[1] = ["tree", "filters not switched off", "[...drivers].flatMap", "([] as string[]).flatMap"];
const dir = join(work, `m${part}`);
if (!existsSync(dir)) execFileSync("git", ["clone", "-q", "--shared", repo, dir]);
for (const [i, [file, what, from, to]] of M.entries()) {
  if (i % parts !== Number(part)) continue;
  const p = join(dir, `src/limit/${file}.ts`), text = readFileSync(p, "utf8");
  if (text.split(from).length !== 2) { console.log(`NOT APPLIED | ${file} | ${what} | ${text.split(from).length - 1}`); continue; }
  writeFileSync(p, text.replace(from, () => to));
  const r = spawnSync(process.execPath, ["--no-warnings", "--test", "--test-concurrency=2", "--test-skip-pattern=under 10 seconds", ...["counter", "measure", "findings", "fixes", "hostile"].map((t) => `src/limit/${t}.test.ts`)], { cwd: dir, encoding: "utf8", timeout: 60000 });
  const bad = [...new Set([...r.stdout.matchAll(/^\s*not ok \d+ - (.*)$/gm), ...r.stdout.matchAll(/^✖ (.*?) \(/gm)].map((x) => x[1]))].filter((x) => !x.endsWith(".ts") && !x.startsWith("failing"));
  console.log(`${r.status === 0 ? "NOT NOTICED" : "noticed"} | ${file} | ${what} | ${bad.map((b) => b.slice(0, 60)).join("; ")}`);
  writeFileSync(p, text);
}

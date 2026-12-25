// Can the comparison over all files hide own code? And the plain rename, step by step.  TOOL=repo node hide.mjs [part of a name]
import { desk, git, put, commit, code, line, cases } from "./kit.mjs"; import { renameSync } from "node:fs"; import { join } from "node:path";
const real = (n, t) => Array.from({ length: n }, (_, i) => `function ${t}${i}(x) {\n  if (x === null) {\n    return null;\n  }\n  const ${t}v${i} = go(x, ${i});\n  return ${t}v${i};\n}\n`).join("");
const split = (main) => { const d = desk({ "a.ts": "let a = 1;\n" }); git(d.dir, "checkout", "-qb", "feat"); commit(d.dir, { "x.ts": code(5, "x") }); git(d.dir, "checkout", "-q", "main"); commit(d.dir, main); git(d.dir, "checkout", "-q", "feat"); d.run("start", "--task", "t", "--units", "600", "--kind", "feature"); return d; };
const merge = (d, ...a) => git(d.dir, "merge", "-q", "--no-edit", ...a, "main"), size = (d) => { const c = d.run("check").j; return `${c.counted} code lines free or not; stops: ${c.verdict}`; };
await cases([
  ["own code without a merge", () => { const d = split({ "big.ts": real(300, "th") }); put(d.dir, { "own.ts": real(60, "own") }); return size(d); }],
  ["the same after an ordinary merge", () => { const d = split({ "big.ts": real(300, "th") }); merge(d); put(d.dir, { "own.ts": real(60, "own") }); return size(d); }],
  ["the same after merge -s ours of a large branch", () => { const d = split({ "big.ts": real(300, "th") }); merge(d, "-s", "ours"); put(d.dir, { "own.ts": real(60, "own") }); return size(d); }],
  ["the same after a merge, the merged file deleted and committed", () => { const d = split({ "big.ts": real(300, "th") }); merge(d); git(d.dir, "rm", "-q", "big.ts"); commit(d.dir, { "own.ts": real(60, "own") }); return size(d); }],
  ["plain rename after a merge: check, git add -A, check, commit, check", () => { const d = split({ "th.ts": code(200, "th") }); merge(d); renameSync(join(d.dir, "th.ts"), join(d.dir, "moved.ts")); const a = line(d.run("check")).slice(0, 210); git(d.dir, "add", "-A"); const b = line(d.run("status")).slice(0, 60); return `${a}\nafter git add -A: ${b}`; }],
  ["plain rename after a merge, then close", () => { const d = split({ "th.ts": code(200, "th") }); merge(d); renameSync(join(d.dir, "th.ts"), join(d.dir, "moved.ts")); return line(d.run("close")); }],
  ["plain rename of a merged file with three tests in it", () => { const d = split({ "x.test.ts": "test('a', () => {});\ntest('b', () => {});\ntest('c', () => {});\n" }); merge(d); renameSync(join(d.dir, "x.test.ts"), join(d.dir, "y.test.ts")); return line(d.run("check")); }],
  ["plain rename after a merge, folder", () => { const d = split({ "lib/a.ts": code(100, "u"), "lib/b.ts": code(100, "w") }); merge(d); renameSync(join(d.dir, "lib"), join(d.dir, "core")); return size(d); }],
]);

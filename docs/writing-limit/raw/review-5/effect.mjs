// Do the damages that no test noticed change a size? Own functions added to a file both sides have, merged code partly taken out of it.  node effect.mjs REPO DAMAGED...
import { git, put, commit, repo, task } from "./kit.mjs"; 
const real = (n, t) => Array.from({ length: n }, (_, i) => `function ${t}${i}(x) {\n  if (!x) {\n    return null;\n  }\n  return ${t}v(${i});\n}\n`), j = (a) => a.join(""), old = real(12, "old"), ext = real(4, "ext"), own = real(20, "own");
for (const [what, text, more] of [["own code added", j([...old, ...own]) , {}], ["own code added, merged code kept", j([...ext, ...old, ...own]), {}], ["merged code moved out, own added", j([...old, ...own]), { "e.ts": j(ext) }], ["one merged function moved out, own added", j([...ext.slice(1), ...old, ...own]), { "e.ts": ext[0] }]]) {
  const dir = repo({ "a.ts": j(old) }); git(dir, "checkout", "-qb", "feat"); commit(dir, { "x.ts": "1;\n" }); git(dir, "checkout", "-q", "main"); commit(dir, { "a.ts": j([...ext, ...old]) }); git(dir, "checkout", "-q", "feat");
  const all = process.argv.slice(2).map((t) => [t.split("/").pop(), task(t, dir)]); git(dir, "merge", "-q", "--no-edit", "main"); put(dir, { "a.ts": text, ...more });
  console.log(`${what} | ${all.map(([n, t]) => `${n} ${t().own}`).join(" | ")}`);
}

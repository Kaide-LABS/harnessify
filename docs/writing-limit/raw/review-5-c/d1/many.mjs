// Many files, and one hard file, to which both sides had added the same. NEW=<tool> node many.mjs
import { NEW, git, commit, repo, task, code } from "./kit.mjs";
const e = (t) => `function ${t}(x) {\n  return null;\n}\n`;
const go = (name, base, feat, main) => { const d = repo(base); git(d, "checkout", "-qb", "feat"); commit(d, feat); git(d, "checkout", "-q", "main"); commit(d, main); git(d, "checkout", "-q", "feat"); const c = task(NEW, d); try { git(d, "merge", "-q", "--no-edit", "main"); } catch { git(d, "checkout", "--ours", "."); commit(d); } const s = Date.now(); let v; try { v = c().own; } catch (x) { v = x.message; } console.log(name, "| units", v, "|", Date.now() - s, "ms"); };
const all = (n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`f${i}.ts`, f(i)]));
for (const n of [100, 1000]) go(`${n} files`, all(n, (i) => code(40, `a${i}_`)), all(n, (i) => e("me") + code(40, `a${i}_`)), all(n, (i) => code(40, `a${i}_`) + e("th")));
let r = 7; const rnd = (n, k) => Array.from({ length: n }, () => `l${(r = (r * 48271) % 2147483647) % k};\n`).join("");
go("one file, 100,000 lines of 50 kinds in no order, three times other", { "a.ts": rnd(100000, 50) }, { "a.ts": rnd(100000, 50) }, { "a.ts": rnd(100000, 50) });

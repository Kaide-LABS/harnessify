// Time and memory of one check after a merge of a very large branch, new and old by turns.  NEW=.. OLD=.. node speed.mjs FILES
import { spawnSync } from "node:child_process"; import { renameSync } from "node:fs"; import { join } from "node:path"; import { NEW, OLD, git, put, commit, repo, tmp, code } from "./kit.mjs";
const N = Number(process.argv[2]), dir = repo({ "a.ts": code(20, "a") }); git(dir, "checkout", "-qb", "big");
commit(dir, Object.fromEntries(Array.from({ length: N }, (_, i) => [`src/m${i % 100}/f${i}.ts`, code(40, `b${i}_`)]))); git(dir, "checkout", "-qb", "feat", "main"); commit(dir, { "x.ts": "let x = 1;\n" });
const homes = [NEW, OLD].map((t) => [t, tmp()]);
const run = ([tool, home], ...a) => { const t0 = performance.now(), r = spawnSync("/usr/bin/env", ["node", "--no-warnings", join(tool, "src/limit/cli.ts"), ...a, "--repo", dir], { encoding: "utf8", env: { ...process.env, XDG_STATE_HOME: join(home, "s"), XDG_CONFIG_HOME: join(home, "c"), HFY_LIMIT: "1" } }), j = r.stdout ? JSON.parse(r.stdout) : {}; return [Math.round(performance.now() - t0), j.counted ?? r.stderr.trim(), j.notes]; };
for (const h of homes) run(h, "start", "--task", "t", "--units", "9000", "--kind", "feature");
git(dir, "merge", "-q", "--no-edit", "big"); put(dir, { "mine.ts": code(20, "m") });
const three = (name) => homes.forEach((h, i) => { const r = [1, 2, 3].map(() => run(h, "check")); console.log(`${N} files | ${name} | ${i ? "before" : "now"} | ${r.map((x) => x[0]).join(", ")} ms | ${JSON.stringify(r[0].slice(1))}`); });
three("merged, own file"); renameSync(join(dir, "src/m1"), join(dir, "core")); three("one folder renamed with mv"); renameSync(join(dir, "src"), join(dir, "lib")); three("every file renamed with mv");

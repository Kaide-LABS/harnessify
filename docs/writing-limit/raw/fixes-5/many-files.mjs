const { git, commit, repo, task, code } = await import(process.env.KIT);
const N = 300, all = (f) => Object.fromEntries(Array.from({ length: N }, (_, i) => [`f${i}.ts`, f(i)])), e = "function E(x) {\n  return null;\n}\n";
const dir = repo(all((i) => code(40, `a${i}_`))); git(dir, "checkout", "-qb", "feat"); commit(dir, all((i) => e.replace("E", "me") + code(40, `a${i}_`)));
git(dir, "checkout", "-q", "main"); commit(dir, all((i) => code(40, `a${i}_`) + e.replace("E", "th"))); git(dir, "checkout", "-q", "feat");
const t = [process.env.NEW, process.env.OLD].map((x) => task(x, dir)); git(dir, "merge", "-q", "--no-edit", "main");
for (let k = 0; k < 3; k++) console.log(...t.map((c) => { const s = performance.now(), v = c().own; return `${v} units ${Math.round(performance.now() - s)} ms`; }));

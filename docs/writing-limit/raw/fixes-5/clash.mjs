// Both sides add functions at the same place, the task keeps both. Right: 0, and 530 with 10 own functions.  KIT=.../review-5/kit.mjs NEW=.. OLD=.. node clash.mjs
const { git, put, commit, repo, task } = await import(process.env.KIT);
const real = (n, t) => Array.from({ length: n }, (_, i) => `export function ${t}${i}(x: number) {\n  if (x === null) {\n    return null;\n  }\n  const ${t}v${i} = load${t}(x, ${i});\n  try {\n    save(${t}v${i});\n  } catch (e) {\n    throw e;\n  }\n  return ${t}v${i};\n}\n\n`).join("");
for (const start of [real(3, "a"), null]) for (const [n, m] of [[1, 1], [5, 8], [12, 4]]) for (const p of [0, 5]) for (const way of ["merge", "rebase"]) {
  const s = start ?? "", both = real(p, "p"), dir = repo({ "r.ts": "1;\n", ...(start ? { "a.ts": s } : {}) }); git(dir, "checkout", "-qb", "feat"); commit(dir, { "a.ts": s + both + real(n, "me") });
  git(dir, "checkout", "-q", "main"); commit(dir, { "a.ts": s + both + real(m, "th") }); git(dir, "checkout", "-q", "feat");
  const all = [process.env.NEW, process.env.OLD].map((t) => task(t, dir)); try { git(dir, way, "-q", ...(way === "merge" ? ["--no-edit"] : []), "main"); console.log("no conflict"); } catch {}
  put(dir, { "a.ts": s + both + real(n, "me") + real(m, "th") }); git(dir, "add", "-A"); git(dir, way, "--continue");
  const a = all.map((t) => t().own); put(dir, { "a.ts": s + both + real(n, "me") + real(m, "th") + real(10, "own") }); console.log(way, start ? "old file" : "new file", n, m, "shared", p, "| nothing own: now, before", ...a, "| 10 own (530)", ...all.map((t) => t().own));
}

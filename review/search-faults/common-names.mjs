// How slow is "what calls X?" for common names, how common are they, and what would a limit on files cost? node common-names.mjs <src dir> <repo> <db>
import { pathToFileURL } from "node:url"; const [src, repo, db] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { HfyIndex } = await i("index.ts"), { buildPack } = await i("pack.ts"), { LiveFiles, isTestFile } = await i("search.ts"), { findCallers, describeCallers } = await i("callers.ts"), { nameKey } = await i("tokenize.ts");
const ix = new HfyIndex(repo, db); ix.update(); const time = (f) => { const t = performance.now(); const r = f(); return [performance.now() - t, r]; };
const names = ix.db.prepare("SELECT name, count(*) n FROM symbols WHERE length(name) > 3 GROUP BY lname ORDER BY lname").all(); for (let a = 0; a < 20; a++) buildPack(ix, `what calls ${names[a * 7].name}()?`, { save: false });
const step = Math.max(1, Math.floor(names.length / 500)), t = []; for (let a = 0; a < names.length; a += step) t.push([time(() => buildPack(ix, `what calls ${names[a].name}()?`, { save: false }))[0], names[a].name]);
t.sort((a, b) => a[0] - b[0]); const q = (p) => t[Math.min(t.length - 1, Math.floor(p * t.length))][0].toFixed(0);
console.log(`${repo.split("/").pop()}: ${names.length} names, ${t.length} asked evenly: p50 ${q(.5)}, p90 ${q(.9)}, p95 ${q(.95)}, p99 ${q(.99)}, max ${q(1)} ms; over 500 ms: ${t.filter((x) => x[0] > 500).length}, over 1 s: ${t.filter((x) => x[0] > 1000).length}; slowest ${t.slice(-4).map((x) => x[1]).join(" ")}`);
const top = names.sort((a, b) => b.n - a.n).slice(0, 8).map((x) => x.name).concat(["dispose", "create", "update", "render"]);
for (const n of [...new Set(top)]) { const [ms, p] = time(() => buildPack(ix, `what calls ${n}()?`, { save: false })); const c = p.search.callers[0]; if (!c) { console.log(`  ${n}: not a caller answer (${p.search.intent})`); continue; }
  const out = []; for (const max of [300, 1000]) { const lf = new LiveFiles(ix); const [m, r] = time(() => findCallers(ix, (x) => lf.get(x), n, nameKey(n), (x) => isTestFile(x), max)); out.push(`limit ${max}: ${m.toFixed(0)} ms, ${r.calls.length} calls found`); if (max === 300 && n === "dispose") console.log("  text at 300:", describeCallers(r, 40).slice(0, 260)); }
  console.log(`  ${n}: ${ms.toFixed(0)} ms, ${c.filesRead} files read, ${c.calls.length} calls; ${out.join("; ")}`); }

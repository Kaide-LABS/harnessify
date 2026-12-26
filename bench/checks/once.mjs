// Asks about names that stand exactly once in the code of a project, in the project as it is. Counted here, not by the tool. The answers are then checked by strong-true.py.
// node once.mjs <src dir> <repo> <db> <most names> <json out>
import { lstatSync, readFileSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { execFileSync } from "node:child_process"; import { pathToFileURL } from "node:url";
const [src, repo, db, N, out] = process.argv.slice(2), i = (x) => import(pathToFileURL(`${src}/${x}`).href);
const { HfyIndex } = await i("index.ts"), { isTestFile, LiveFiles } = await i("search.ts"), { nameKey } = await i("tokenize.ts"), { findCallers, describeCallers } = await i("callers.ts"), { languageOf } = await i("lexer.ts");
const seen = new Map();
for (const p of execFileSync("git", ["ls-files", "-z"], { cwd: repo, maxBuffer: 1 << 28 }).toString().split("\0")) {
  if (p === "" || !lstatSync(join(repo, p), { throwIfNoEntry: false })?.isFile()) continue; const t = readFileSync(join(repo, p)); if (t.length > 5_000_000 || t.includes(0)) continue;
  const code = languageOf(p) !== null && t.length <= 400_000; for (const m of t.toString("utf8").matchAll(/[A-Za-z_]\w*/g)) { const k = m[0].replaceAll("_", "").toLowerCase(); const o = seen.get(k); if (o) o.n++; else seen.set(k, { n: 1, w: m[0], p, code }); }
}
const once = [...seen.values()].filter((o) => o.n === 1 && o.code && o.w.replaceAll("_", "").length > 2 && !isTestFile(o.p)), step = Math.max(1, once.length / Number(N));
const ix = new HfyIndex(repo, db); ix.update(); const live = new LiveFiles(ix), all = [], t0 = performance.now();
for (let a = 0; a < once.length; a += step) { const o = once[Math.floor(a)], t = describeCallers(findCallers(ix, (p) => live.get(p), o.w, nameKey(o.w).replaceAll("$", ""), isTestFile), 0); all.push({ name: o.w, kind: /: none found/.test(t) ? "none" : /: no certain call/.test(t) ? "weak" : /not known/.test(t) ? "unknown" : "calls", t }); }
const f = (k) => all.filter((x) => x.kind === k).length, why = {}; for (const x of all) if (x.kind === "weak") { const w = /may hold it: [^(]*\(([^)]*)\)/.exec(x.t)?.[1] ?? "in a comment or string, or can be a call"; why[w] = (why[w] ?? 0) + 1; }
console.log(`${repo.split("/").pop()}: ${once.length} names stand once in code, ${all.length} asked: none found ${f("none")}, weaker ${f("weak")} ${JSON.stringify(why)}, calls ${f("calls")}, unknown ${f("unknown")}; ${((performance.now() - t0) / all.length).toFixed(1)} ms a name`);
writeFileSync(out, JSON.stringify(all)); ix.close();

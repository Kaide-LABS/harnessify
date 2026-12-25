// Asks "what calls NAME()?" for all names, then for every second name again with a new index object.   node ask.mjs <src dir> <repo> <db> <names.json> <out.json>
import { readFileSync, writeFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, repo, db, names, out] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { HfyIndex } = await i("index.ts"), { buildPack } = await i("pack.ts"), { isTestFile, LiveFiles } = await i("search.ts"), { nameKey } = await i("tokenize.ts"), { findCallers } = await i("callers.ts");
const N = JSON.parse(readFileSync(names, "utf8")), all = [], pl = (l) => (l ?? []).map((x) => `${x.path}:${x.line}`);
for (const r of [0, 1]) { const ix = new HfyIndex(repo, db); ix.update(); const live = new LiveFiles(ix);
  for (const [k, name] of N.entries()) { if (r && k % 2) continue;
    const t0 = performance.now(), note = buildPack(ix, `what calls ${name}()?`, { save: false }).notes.find((n) => n.startsWith("calls of ")) ?? null, ms = performance.now() - t0;
    const c = r ? null : findCallers(ix, (f) => live.get(f), name, nameKey(name).replaceAll("$", ""), isTestFile);
    all.push({ r, name, note, ms, ...(c && { calls: pl(c.calls), listed: pl(["calls", "values", "imports", "unclear", "own", "testCalls", "loose", "doubts", "definitions"].flatMap((q) => c[q] ?? [])), mentions: c.mentions.map((m) => ({ at: `${m.path}:${m.line}`, other: m.other === true })), everywhere: c.everywhere, unseen: c.unseen, not: c.not }) }); }
  ix.close(); }
writeFileSync(out, JSON.stringify(all));

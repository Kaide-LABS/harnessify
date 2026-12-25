// Asks one version of the tool "what calls NAME()?" for many names of a project, twice: with a new index, and again in a second index object (as a second process would).
// node ask.mjs <src dir> <repo> <db> <names.json> <out.json>
import { readFileSync, writeFileSync } from "node:fs"; import { pathToFileURL } from "node:url";
const [src, repo, db, names, out] = process.argv.slice(2), i = (f) => import(pathToFileURL(`${src}/${f}`).href);
const { HfyIndex } = await i("index.ts"), { buildPack } = await i("pack.ts"), { isTestFile, LiveFiles } = await i("search.ts"), { nameKey } = await i("tokenize.ts"), { findCallers } = await i("callers.ts").catch(() => ({}));
const all = []; const round = (r) => { const ix = new HfyIndex(repo, db); ix.update(); const live = new LiveFiles(ix);
  for (const name of JSON.parse(readFileSync(names, "utf8")).slice(0, r ? 150 : undefined)) { const p = buildPack(ix, `what calls ${name}()?`, { save: false }); let c = null; try { c = findCallers(ix, (f) => live.get(f), name, nameKey(name).replaceAll("$", ""), isTestFile); } catch (e) { c = { error: String(e) }; }
    const pl = (l) => (l ?? []).map((x) => `${x.path}:${x.line}`); all.push({ r, name, notes: p.notes, items: p.items.map((x) => [x.path, x.start, x.end]), calls: pl(c.calls), own: pl(c.own), test: pl(c.testCalls), listed: pl(["calls", "values", "imports", "unclear", "own", "testCalls", "loose", "doubts", "definitions"].flatMap((k) => c[k] ?? [])), mentions: pl(c.mentions), more: c.more, unseen: c.unseen, error: c.error }); }
  ix.close(); };
round(0); if (process.argv[7] !== "once") round(1); writeFileSync(out, JSON.stringify(all));

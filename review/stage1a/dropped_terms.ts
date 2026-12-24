// How often the "common term" rule (df >= 3000 or > 30% of chunks) throws away query words, and end-to-end CLI time. usage: dropped_terms.ts name=dir=db ...
import { readFileSync } from "node:fs";
import { HfyIndex, DF_CAP } from "../../src/index.ts";
import { queryTerms } from "../../src/query-terms.ts";
import { stem, tokenize } from "../../src/tokenize.ts";
for (const a of process.argv.slice(2)) { const [name, dir, db] = a.split("="); const ix = new HfyIndex(dir!, db!); const N = ix.totalChunks();
  const syms = ix.db.prepare("SELECT DISTINCT name FROM symbols WHERE length(name) >= 6 ORDER BY lname").all() as { name: string }[]; let n = 0, some = 0, all = 0, kw = 0;
  for (let i = 0; i < syms.length; i += Math.max(1, Math.floor(syms.length / 500))) { const s = syms[i]!.name; const qt = queryTerms(s); const t = [...new Set([...qt.words.map(stem), ...tokenize(qt.identifiers.join(" "))])]; if (!t.length) { kw++; continue; } const d = t.filter((x) => { const df = ix.df(x); return df >= DF_CAP || df / N > 0.3; }).length; n++; if (d) some++; if (d === t.length) all++; }
  console.log(name, "chunks", N, "symbol queries", n, "lose at least one word", `${(100 * some / n).toFixed(0)}%`, "lose every word", `${(100 * all / n).toFixed(0)}%`, "no searchable term at all", kw); }

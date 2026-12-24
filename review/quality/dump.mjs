// Collects packs and ranked hits for a question file, using the tool as a user would get it: no options except the budget.
// Output holds ids, paths and line numbers of what the TOOL returned, never the question text. Keep the output of a sealed set outside the repository.
//   node --no-warnings dump.mjs --src <harnessify>/src --questions F --db DIR --out OUT.json [--kstack DIR] --root name=dir ...
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
const A = process.argv.slice(2), many = (n) => A.flatMap((a, i) => (a === `--${n}` ? [A[i + 1]] : [])), one = (n, d) => many(n)[0] ?? d;
const roots = Object.fromEntries(many("root").map((s) => [s.slice(0, s.indexOf("=")), s.slice(s.indexOf("=") + 1)]));
const imp = (p) => import(pathToFileURL(p).href);
const src = one("src"), db = one("db"); mkdirSync(db, { recursive: true });
const { HfyIndex } = await imp(`${src}/index.ts`), { buildPack } = await imp(`${src}/pack.ts`), { searchIndex } = await imp(`${src}/search.ts`);
const qs = JSON.parse(readFileSync(one("questions"), "utf8")).queries.filter((q) => roots[q.repo]);
const cfg = JSON.parse(one("cfg", "{}"));
const ix = {}, out = [], base = {};
if (one("kstack")) {
  const { GrepEngine, LexicalEngine } = await imp(`${one("kstack")}/src/code-index/engine.ts`);
  for (const r of new Set(qs.map((q) => q.repo))) { const l = new LexicalEngine(roots[r], { refreshOnSearch: false }); await l.refresh(); base[r] = { grep: new GrepEngine(roots[r]), lexical: l }; }
}
for (const q of qs) {
  const i = (ix[q.repo] ??= (() => { const x = new HfyIndex(roots[q.repo], `${db}/${q.repo}.db`); x.update(); return x; })());
  const s = searchIndex(i, q.query, cfg), row = { id: q.id, intent: s.intent ?? "", direct: s.direct ?? 0, hits: s.hits.map((h) => [h.path, h.start, h.end, h.score, h.symbol]), packs: {} };
  for (const b of [2000, 4000, 8000, 16000]) { const p = buildPack(i, q.query, { ...cfg, budget: b, save: false }); row.packs[b] = { r: p.items.map((x) => [x.path, x.start, x.end]), weak: p.weak, reason: (p.weakReason ?? "").replace(/:.*/s, "").replace(/\d+%/, "N%"), used: p.usedTokens }; }
  for (const e of Object.keys(base[q.repo] ?? {})) if ((q.expect ?? []).length) row[e] = (await base[q.repo][e].search(q.query, { k: 100 })).hits.map((h) => [h.path, h.startLine, h.endLine]);
  out.push(row);
}
writeFileSync(one("out"), JSON.stringify(out));

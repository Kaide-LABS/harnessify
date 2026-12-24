// KStack baselines with a chosen number of hits, to see what happens when they are allowed to fill the budget. usage: baselines_k.ts <snaps> <qdir> <kstack> <k> <out>
import { readFileSync, writeFileSync } from "node:fs";
const [snaps, qdir, kstack, k, out] = process.argv.slice(2) as string[];
const { GrepEngine, LexicalEngine } = await import(`${kstack}/src/code-index/engine.ts`);
const qs = ["queries.json", "queries-heldout.json"].flatMap((f) => JSON.parse(readFileSync(`${qdir}/${f}`, "utf8")).queries).filter((q: any) => q.repo !== "hostel");
const res: any = { grep: {}, lexical: {} }; const lex: any = {};
const m = (h: any) => ({ path: h.path, startLine: h.startLine, endLine: h.endLine });
await Promise.all([0, 1, 2].map(async (w) => { for (const [i, q] of qs.entries()) if (i % 3 === w) res.grep[q.id] = (await new GrepEngine(`${snaps}/${q.repo}`).search(q.query, { k: Number(k) })).hits.map(m); }));
for (const q of qs) { if (!lex[q.repo]) { lex[q.repo] = new LexicalEngine(`${snaps}/${q.repo}`, { refreshOnSearch: false }); await lex[q.repo].refresh(); } res.lexical[q.id] = (await lex[q.repo].search(q.query, { k: Number(k) })).hits.map(m); }
writeFileSync(out!, JSON.stringify(res));

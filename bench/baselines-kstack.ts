// Runs KStack's own engines (plain grep = GrepEngine, old lexical index = LexicalEngine) over the labelled queries and writes their hit lists as JSON,
// so bench/eval31.ts can score every engine with the same scorer. Needs a KStack checkout (--kstack DIR); makes no model calls.
import { readFileSync, writeFileSync } from "node:fs";

const arg = (n: string, d: string): string => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? (process.argv[i + 1] as string) : d; };
const kstack = arg("kstack", "/home/user/kstack");
const snaps = arg("snaps", "/home/user/work/snaps");
const out = arg("out", "/home/user/work/out/baselines.json");
const files = arg("queries", "").split(",").filter(Boolean);
const { GrepEngine, LexicalEngine } = await import(`${kstack}/src/code-index/engine.ts`);
const repoDir: Record<string, string> = { osa: `${snaps}/osa`, hms: `${snaps}/hms`, "osa-clean": `${snaps}/osa-clean` };
const queries = files.flatMap((f) => (JSON.parse(readFileSync(f, "utf8")) as { queries: { id: string; repo: string; query: string }[] }).queries).filter((q) => repoDir[q.repo] !== undefined);
const result: Record<string, Record<string, { path: string; startLine: number; endLine: number; ms: number }[]>> = { grep: {}, lexical: {} };
const lex: Record<string, any> = {};
for (const q of queries) {
  const dir = repoDir[q.repo] as string;
  const g = new GrepEngine(dir);
  const a = await g.search(q.query, { k: 20 });
  result.grep![q.id] = a.hits.map((h: any) => ({ path: h.path, startLine: h.startLine, endLine: h.endLine, ms: a.ms }));
  if (lex[q.repo] === undefined) { lex[q.repo] = new LexicalEngine(dir, { refreshOnSearch: false }); await lex[q.repo].refresh(); }
  const b = await lex[q.repo].search(q.query, { k: 20 });
  result.lexical![q.id] = b.hits.map((h: any) => ({ path: h.path, startLine: h.startLine, endLine: h.endLine, ms: b.ms }));
}
writeFileSync(out, JSON.stringify(result));
console.log("queries", queries.length, "grep avg hits", Object.values(result.grep!).reduce((n, h) => n + h.length, 0) / queries.length, "lexical avg hits", Object.values(result.lexical!).reduce((n, h) => n + h.length, 0) / queries.length);

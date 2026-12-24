// CONFIRMED finding: the JS "method" regex matches control flow, so `if (...) {` starts a new "symbol" and functions are cut into pieces.
//   node --no-warnings review/stage1a/chunk_keywords.ts <dir>...
import { readFileSync } from "node:fs";
import { chunkFile } from "../../src/chunker.ts";
import { isIndexable, listCandidateFiles } from "../../src/files.ts";
const KW = new Set(["if", "for", "while", "switch", "catch", "with", "else", "return", "function"]);
const demo = "export function outer(a: number) {\n  const b = a;\n  if (a > 1) {\n    b++;\n  }\n  for (const x of [1]) {\n    b += x;\n  }\n  return b;\n}\n";
console.log("demo:", chunkFile("a.ts", demo).map((c) => `${c.symbol}@${c.startLine}-${c.endLine}`).join("  "));
for (const d of process.argv.slice(2)) {
  let sym = 0, kw = 0, len = 0, js = 0; const by: Record<string, number> = {};
  for (const f of listCandidateFiles(d).filter((p) => isIndexable(p) && /\.[cm]?[jt]sx?$/.test(p))) {
    let t: string; try { t = readFileSync(`${d}/${f}`, "utf8"); } catch { continue; }
    if (t.length > 400_000) continue;
    for (const c of chunkFile(f, t)) { js++; len += c.endLine - c.startLine + 1; if (c.symbol) { sym++; if (KW.has(c.symbol)) { kw++; by[c.symbol] = (by[c.symbol] ?? 0) + 1; } } }
  }
  console.log(d, "js/ts chunks", js, "named", sym, "named after a control keyword", kw, `${(100 * kw / Math.max(1, sym)).toFixed(1)}%`, "mean lines", (len / js).toFixed(1), JSON.stringify(by));
}

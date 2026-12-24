import { evalMine, loadQueries } from "./eval31.ts";
const qs = loadQueries("dev"); const code = qs.filter((q) => q.kind !== "spec-artifact");
const pct = (x: number): string => (x * 100).toFixed(1).padStart(5);
const base = { ratio: 0.2, maxLines: 80, maxRanges: 10 };
for (const [name, w] of [["A", { file: 2, fileTop: 5 }], ["B symbol1.5", { file: 2, fileTop: 5, symbol: 1.5 }], ["C rrfK120", { file: 2, fileTop: 5, rrfK: 120 }], ["D bm25=4", { file: 2, fileTop: 5, bm25: 4 }], ["E sym1.5 bm25=4 rrfK120", { file: 2, fileTop: 5, symbol: 1.5, bm25: 4, rrfK: 120 }]] as [string, any][]) {
  const c = { ...base, weights: w };
  const a = evalMine(qs, c); const d = evalMine(code, c);
  console.log(`${name.padEnd(24)} | rng8k all ${pct(a.rangeAll[2]!)} code ${pct(d.rangeAll[2]!)} | file@5 ${pct(d.fileK[5]!)} @10 ${pct(d.fileK[10]!)} | prec8k ${pct(d.prec[2]!.good / d.prec[2]!.all)} | rng2k/4k/16k ${pct(d.rangeAll[0]!)} ${pct(d.rangeAll[1]!)} ${pct(d.rangeAll[3]!)}`);
}

import { evalMine, loadQueries } from "./eval31.ts";
const qs = loadQueries("dev"); const code = qs.filter((q) => q.kind !== "spec-artifact");
const pct = (x: number): string => (x * 100).toFixed(1).padStart(5);
console.log("variant | rng8k(all) rng8k(code) | file@5 file@10 (code) | prec8k(code) | rng2k rng4k rng16k (code)");
for (const [name, cfg] of [["file=0", { weights: { file: 0 } }], ["file=1", {}], ["file=2", { weights: { file: 2 } }], ["file=1 top2", { weights: { fileTop: 2 } }], ["file=1 top5", { weights: { fileTop: 5 } }], ["file=2 top5", { weights: { file: 2, fileTop: 5 } }]] as [string, any][]) {
  const c = { ratio: 0.3, maxLines: 80, maxRanges: 8, ...cfg };
  const a = evalMine(qs, c); const d = evalMine(code, c);
  console.log(`${name.padEnd(12)} | ${pct(a.rangeAll[2]!)} ${pct(d.rangeAll[2]!)} | ${pct(d.fileK[5]!)} ${pct(d.fileK[10]!)} | ${pct(d.prec[2]!.good / d.prec[2]!.all)} | ${pct(d.rangeAll[0]!)} ${pct(d.rangeAll[1]!)} ${pct(d.rangeAll[3]!)}`);
}

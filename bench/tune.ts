// Small grid over fusion/pack knobs on the DEV set only (never the held-out set). Prints one line per setting.
import { evalMine, flagTest, loadNegatives, loadQueries } from "./eval31.ts";

const qs = loadQueries("dev");
const code = qs.filter((q) => q.kind !== "spec-artifact");
const negs = loadNegatives();
const pct = (x: number): string => (x * 100).toFixed(1).padStart(5);
const grid: Record<string, unknown>[] = [];
for (const docPenalty of [1, 0.5, 0.25])
  for (const ratio of [0.3, 0.5, 0.7])
    for (const maxLines of [50, 80])
      for (const maxRanges of [4, 8])
        grid.push({ weights: { docPenalty, docBoost: 1 }, ratio, maxLines, maxRanges });
console.log("docPen ratio maxLn maxRg | rng8k(all) rng8k(code) | file@10(code) | prec8k(all) prec8k(code) | rng2k(code) rng4k(code)");
for (const cfg of grid) {
  const a = evalMine(qs, cfg);
  const c = evalMine(code, cfg);
  const w = cfg.weights as { docPenalty: number };
  console.log(`${w.docPenalty} ${cfg.ratio} ${cfg.maxLines} ${cfg.maxRanges} | ${pct(a.rangeAll[2]!)} ${pct(c.rangeAll[2]!)} | ${pct(c.fileK[10]!)} | ${pct(a.prec[2]!.good / a.prec[2]!.all)} ${pct(c.prec[2]!.good / c.prec[2]!.all)} | ${pct(c.rangeAll[0]!)} ${pct(c.rangeAll[1]!)}`);
}

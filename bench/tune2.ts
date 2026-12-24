// One-at-a-time perturbations around a base config, DEV set only.
import { evalMine, loadQueries } from "./eval31.ts";
const qs = loadQueries("dev");
const code = qs.filter((q) => q.kind !== "spec-artifact");
const pct = (x: number): string => (x * 100).toFixed(1).padStart(5);
const base = { weights: {} as Record<string, number>, ratio: 0.3, maxLines: 80, maxRanges: 8 };
const variants: [string, Record<string, unknown>][] = [["base", {}]];
for (const [k, vs] of Object.entries({ bm25: [1, 4], name: [0.5, 3], symbol: [1.5, 6], grep: [0.5, 4], concept: [0, 1.2], rrfK: [20, 120], testPenalty: [0.15, 0.7], docPenalty: [0.15, 0.5], colSym: [2, 10], colPath: [1, 6] }))
  for (const v of vs) variants.push([`${k}=${v}`, { weights: { [k]: v } }]);
for (const mr of [6, 10, 12, 16]) variants.push([`maxRanges=${mr}`, { maxRanges: mr }]);
for (const r of [0.15, 0.2, 0.4]) variants.push([`ratio=${r}`, { ratio: r }]);
variants.push(["grep off", { grep: false }]);
console.log("variant | rng8k(all) rng8k(code) | file@5 file@10 (code) | prec8k(code) | rng2k rng4k rng16k (code)");
for (const [name, v] of variants) {
  const cfg = { ...base, ...v, weights: { ...base.weights, ...((v.weights as object) ?? {}) } };
  const a = evalMine(qs, cfg);
  const c = evalMine(code, cfg);
  console.log(`${name.padEnd(16)} | ${pct(a.rangeAll[2]!)} ${pct(c.rangeAll[2]!)} | ${pct(c.fileK[5]!)} ${pct(c.fileK[10]!)} | ${pct(c.prec[2]!.good / c.prec[2]!.all)} | ${pct(c.rangeAll[0]!)} ${pct(c.rangeAll[1]!)} ${pct(c.rangeAll[3]!)}`);
}

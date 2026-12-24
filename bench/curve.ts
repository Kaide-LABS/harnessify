// Tuning harness. Scores settings on the allowed questions only (kstack dev set + evals/v1 practice), per repo group, as recall at fixed token cuts.
//   node --no-warnings bench/curve.ts --settings settings.json|'[{"name":"x","weights":{...}}]' [--log docs/results/phase1a-quality-raw/tuning-log.md] + the --questions/--root options of score.ts
import { appendFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { Bench, args, isCode, isFound, loadQuestions, precisionOf, rootsFrom } from "./score.ts";
import type { Question } from "./score.ts";

const a = args(process.argv);
const files = a.many("questions");
if (files.some((f) => /heldout|hidden/.test(f))) throw new Error("tuning on a held-out set is not allowed");
const roots = rootsFrom(a.many("root"));
const { qs } = loadQuestions([...files, ...a.many("negatives")], roots);
/** hms and mizan are two commits of one repo: they are left out together. */
export const groupOf = (repo: string): string => (repo === "hms" ? "mizan" : repo);
const CUTS = [1000, 1500, 2000, 3000, 4000, 8000];
const raw = a.one("settings", "[{}]");
const settings = JSON.parse(raw.startsWith("[") ? raw : readFileSync(raw, "utf8")) as Record<string, unknown>[];
const b = new Bench(roots, 100, a.one("db", `${tmpdir()}/hfy-bench`), resolve(new URL("../src", import.meta.url).pathname));
await b.init();
const code = qs.filter(isCode);
const neg = qs.filter((q) => q.expect.length === 0);
const groups = [...new Set(code.map((q) => groupOf(q.repo)))].sort();
const f1 = (x: number): string => (100 * x).toFixed(1).padStart(5);
const out = [`| setting | ${CUTS.map((c) => `recall@${c / 1000}k`).join(" | ")} | mean | ${groups.map((g) => `${g} mean`).join(" | ")} | default pack: recall / precision / mean tokens | file@10 | flags neg, pos | ms/query |`, `|---|${"---:|".repeat(CUTS.length + groups.length + 5)}`];
console.log(out.join("\n"));
for (const s of settings) {
  const { name, ...cfg } = s as { name?: string };
  const per = new Map<string, { n: number; found: number[] }>();
  let pf = 0, good = 0, all = 0, n = 0, file = 0, weakPos = 0;
  const t0 = performance.now();
  for (const q of code as Question[]) {
    const g = per.get(groupOf(q.repo)) ?? { n: 0, found: CUTS.map(() => 0) };
    per.set(groupOf(q.repo), g);
    g.n += q.expect.length;
    n += q.expect.length;
    CUTS.forEach((c, i) => { g.found[i]! += q.expect.filter((e) => isFound(e, b.pack(q, c, { ratio: 0, floor: 0, maxRanges: 999, ...cfg, fill: true }).ranges)).length; });
    const p = b.pack(q, 8000, cfg);
    pf += q.expect.filter((e) => isFound(e, p.ranges)).length;
    const pr = precisionOf(q.expect, p.ranges, (x) => b.linesOf(q.repo, x));
    good += pr.good; all += pr.all;
    if (p.weak) weakPos++;
    const top = new Set(b.hits(q, cfg).slice(0, 10).map((h) => h.path));
    if (q.expect.some((e) => top.has(e.path))) file++;
  }
  const ms = (performance.now() - t0) / (code.length * (CUTS.length + 2));
  const at = CUTS.map((_, i) => [...per.values()].reduce((x, g) => x + g.found[i]!, 0) / n);
  const mean = (xs: number[]): number => xs.reduce((x, y) => x + y, 0) / xs.length;
  const flagged = neg.filter((q) => b.pack(q, 8000, cfg).weak).length;
  const row = `| ${name ?? JSON.stringify(cfg)} | ${at.map(f1).join(" | ")} | ${f1(mean(at))} | ${groups.map((g) => f1(mean(per.get(g)!.found.map((x) => x / per.get(g)!.n)))).join(" | ")} | ${f1(pf / n)} / ${f1(good / all)} / ${Math.round(all / code.length)} | ${f1(file / code.length)} | ${flagged}/${neg.length}, ${weakPos}/${code.length} | ${ms.toFixed(0)} |`;
  console.log(row);
  out.push(row);
}
if (a.one("log", "") !== "") appendFileSync(a.one("log", ""), `\n### ${a.one("title", new Date().toISOString())}\n\n${out.join("\n")}\n`);

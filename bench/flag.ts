// The not-found flag's trade-off: how many absent and how many real "behaviour" questions are flagged when no single place holds a given share of the question.
//   node --no-warnings bench/flag.ts + the --questions / --negatives / --root options of score.ts
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { WEAK } from "../src/pack.ts";
import { Bench, args, loadQuestions, rootsFrom } from "./score.ts";
const a = args(process.argv);
const roots = rootsFrom(a.many("root"));
const { qs } = loadQuestions([...a.many("questions"), ...a.many("negatives")], roots);
const b = new Bench(roots, 60, a.one("db", `${tmpdir()}/hfy-bench`), resolve(new URL("../src", import.meta.url).pathname));
await b.init();
const rows = qs.map((q) => ({ real: q.expect.length > 0, r: b.result(q) })).filter((x) => x.r.direct === 0);
const n = (real: boolean, t: number): string => { const s = rows.filter((x) => x.real === real); return `${s.filter((x) => x.r.missingShare >= WEAK.missing || x.r.topCover < t).length} of ${s.length}`; };
console.log("| share | not-found questions flagged | real behaviour questions flagged |\n|---:|---:|---:|");
for (const t of [0, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6]) console.log(`| ${t === 0 ? "missing words only" : `${Math.round(t * 100)}%`} | ${n(false, t)} | ${n(true, t)} |`);

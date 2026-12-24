// Dumps the features of every candidate for the allowed tuning questions, with a label, for bench/fit.py.
//   node --no-warnings bench/features.ts --questions ... --root ... --out features.json
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { Bench, args, isCode, loadQuestions, precisionOf, rootsFrom } from "./score.ts";
import { FEATURES } from "../src/search.ts";
const a = args(process.argv);
const files = a.many("questions");
if (files.some((f) => /heldout|hidden/.test(f))) throw new Error("fitting on a held-out set is not allowed");
const roots = rootsFrom(a.many("root"));
const { qs } = loadQuestions([...files, ...a.many("negatives")], roots);
const b = new Bench(roots, 100000, a.one("db", `${tmpdir()}/hfy-bench`), resolve(new URL("../src", import.meta.url).pathname));
await b.init();
const out = qs.filter((q) => isCode(q) || q.expect.length === 0).map((q) => {
  const r = b.result(q, {});
  return {
    id: q.id, repo: q.repo === "hms" ? "mizan" : q.repo, kind: q.kind, missing: r.missingShare,
    expect: q.expect.map((e) => e.endLine - e.startLine + 1),
    cands: r.hits.map((h: any) => ({
      x: FEATURES.map((k) => h.features[k]), path: h.path, start: h.start, end: h.end, tokens: Math.round(h.tokens + (h.end - h.start + 1) * 1.4 + 25),
      over: q.expect.map((e) => (e.path === h.path ? Math.max(0, Math.min(e.endLine, h.end) - Math.max(e.startLine, h.start) + 1) : 0)),
      good: q.expect.some((e) => e.path === h.path) ? Math.round(precisionOf(q.expect, [h], (p) => b.linesOf(q.repo, p)).good) : 0,
    })),
  };
});
writeFileSync(a.one("out", "features.json"), JSON.stringify({ features: FEATURES, questions: out }));
console.log(out.length, "questions,", out.reduce((n, q) => n + q.cands.length, 0), "candidates");

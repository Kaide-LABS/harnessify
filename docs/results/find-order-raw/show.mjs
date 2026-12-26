import { readFileSync, existsSync } from "node:fs"; import { join } from "node:path"; const [W, ...tags] = process.argv.slice(2);
const DEV = ["actual", "fd", "lobsters", "medplum", "ntfy", "kanboard"], HELD = ["sqlite-utils", "miniflux", "jsoup", "fineract", "livebook", "atuin"]; const m = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const D = (q) => ["exact-name", "callers"].includes(q.kind);
for (const tag of tags) { const all = [...DEV, ...HELD].filter((r) => existsSync(join(W, "out", tag, r + ".json"))).map((r) => JSON.parse(readFileSync(join(W, "out", tag, r + ".json"))));
  const qs = all.flatMap((a) => a.q.map((q) => ({ ...q, repo: a.repo })));
  const lst = (f, src = "think") => { let g = 0, n = 0; for (const q of qs.filter((q) => !D(q) && f(q))) { const r = q.runs.filter((r) => r.src === src); if (!r.length) continue; g += m(r.map((x) => x.listed)); n += q.n; } return n ? `${(100 * g / n).toFixed(1)}` : "-"; };
  const off = (f) => { const x = qs.filter(f); const n = x.reduce((a, q) => a + q.n, 0), g = x.reduce((a, q) => a + q.off.found, 0), good = x.reduce((a, q) => a + q.off.good, 0), t = x.reduce((a, q) => a + q.off.all, 0); return `${g}/${n} p${(100 * good / t).toFixed(1)} tok${Math.round(t / x.length)}`; };
  console.log(`== ${tag} | list: all ${lst(() => 1)} dev ${lst((q) => DEV.includes(q.repo))} held ${lst((q) => HELD.includes(q.repo))} set1 ${lst((q) => q.set === "q1")} set2 ${lst((q) => q.set === "q2")} | fast answers set2 ${lst(() => 1, "fast")} held ${lst((q) => HELD.includes(q.repo), "fast")}`);
  console.log("   by project", [...DEV, "|", ...HELD].map((r) => r === "|" ? r : `${r} ${lst((q) => q.repo === r)}`).join(" "));
  console.log("   by kind", [...new Set(qs.filter((q) => !D(q)).map((q) => q.kind))].map((k) => `${k} ${lst((q) => q.kind === k)}`).join(", "));
  console.log("   scout off, plain: all", off((q) => !D(q)), "| dev", off((q) => !D(q) && DEV.includes(q.repo)), "| held", off((q) => !D(q) && HELD.includes(q.repo)), "| set1", off((q) => !D(q) && q.set === "q1"), "| set2", off((q) => !D(q) && q.set === "q2"));
  console.log("   direct: all", off(D), "| set1", off((q) => D(q) && q.set === "q1"), "| set2", off((q) => D(q) && q.set === "q2"));
  console.log("   list ms median", [...qs.flatMap((q) => q.runs.map((r) => r.ms))].sort((a, b) => a - b)[Math.floor(qs.flatMap((q) => q.runs).length / 2)]?.toFixed(0), "| pieces mean", m(qs.flatMap((q) => q.runs.filter((r) => r.asked).map((r) => r.pieces))).toFixed(0), "chars", m(qs.flatMap((q) => q.runs.filter((r) => r.asked).map((r) => r.chars))).toFixed(0), "| fineract ms", (qs.filter((q) => q.repo === "fineract").flatMap((q) => q.runs.map((r) => Math.round(r.ms))).join(" ")));
}

// Scores the raw runs beside this file against the keys. No model calls.
//   node --no-warnings score.mjs <repos> <questions.json> <checkout of NEW> [raw folder]
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [repos, keys, src, raw = dirname(fileURLToPath(import.meta.url))] = process.argv.slice(2);
const at = (f) => import(pathToFileURL(resolve(src, f)).href);
const { isFound, precisionOf, toLines } = await at("bench/score.ts");
const { checked } = await at("src/scout/find.ts");
const qs = JSON.parse(readFileSync(keys, "utf8")).queries;
const VERSIONS = ["old", "new"];
const RUNS = [1, 2, 3];
const DIRECT = new Set(["exact-name", "callers"]);
const files = new Map();
const linesOf = (repo, path) => {
  const k = `${repo}/${path}`;
  if (!files.has(k)) files.set(k, toLines(readFileSync(join(repos, k), "utf8")));
  return files.get(k);
};

const json = (text) => {
  for (const t of [text, text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)]) {
    try { const v = JSON.parse(t); if (v && typeof v === "object") return v; } catch {}
  }
  return null;
};

/** Why a required range was not found: the first that is true. */
function why(e, row) {
  if (row.scout === "failed") return "call failed";
  if (!isFound(e, row.list)) return "never in the list";
  const said = row.calls.filter((c) => c.kind === "picks").map((c) => json(c.text ?? "")?.picks).filter(Array.isArray).at(-1) ?? [];
  const given = said.flatMap((p) => (row.list[p.piece - 1] ? [{ path: row.list[p.piece - 1].path, start: p.from, end: p.to }] : []));
  if (!given.some((r) => r.path === e.path && r.start <= e.endLine && e.startLine <= r.end)) return "in the list, not chosen";
  if (!isFound(e, given)) return "chosen with too few lines";
  const list = row.list.map((p) => ({ ...p, file: { lines: linesOf(row.repo, p.path) } }));
  return isFound(e, checked(said.slice(0, 8), list).map((c) => ({ path: c.piece.path, start: c.from, end: c.to }))) ? "cut by the budget" : "cut by the check";
}

const rows = {};
for (const v of VERSIONS) for (const r of RUNS) {
  const all = new Map(readFileSync(join(raw, `${v}-${r}.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l)).map((x) => [x.id, x]));
  rows[`${v}${r}`] = new Map(qs.map((q) => {
    const x = all.get(q.id);
    if (!x) throw new Error(`no row ${v} ${r} ${q.id}`);
    const p = precisionOf(q.expect, x.ranges, (path) => linesOf(q.repo, path));
    const found = q.expect.map((e) => isFound(e, x.ranges));
    return [q.id, { ...x, found, n: found.filter(Boolean).length, good: p.good, all: p.all, right: q.expect.some((e) => x.ranges.some((y) => y.path === e.path)) ? 1 : 0, why: q.expect.map((e, i) => (found[i] ? "found" : why(e, x))) }];
  }));
}

const mean = (a) => a.reduce((n, x) => n + x, 0) / Math.max(1, a.length);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2; };
function measure(v, r, set) {
  const x = set.map((q) => rows[`${v}${r}`].get(q.id));
  const sum = (f) => x.reduce((n, d) => n + f(d), 0);
  const ranges = set.reduce((n, q) => n + q.expect.length, 0);
  return { found: (100 * sum((d) => d.n)) / ranges, count: sum((d) => d.n), ranges, precision: (100 * sum((d) => d.good)) / Math.max(1e-9, sum((d) => d.all)), file: (100 * sum((d) => d.right)) / set.length, median: median(x.map((d) => d.ms)) / 1000, slowest: Math.max(...x.map((d) => d.ms)) / 1000, cent: (100 * sum((d) => d.usd)) / set.length, dearest: 100 * Math.max(...x.map((d) => d.usd)) };
}
const groups = [["all 40", qs], ["30 plain", qs.filter((q) => !DIRECT.has(q.kind))], ["10 direct", qs.filter((q) => DIRECT.has(q.kind))], ...["fineract", "medplum", "atuin", "ntfy", "kanboard", "livebook"].map((n) => [n, qs.filter((q) => q.repo === n)]), ["two large", qs.filter((q) => ["fineract", "medplum"].includes(q.repo))], ["34 without livebook", qs.filter((q) => q.repo !== "livebook")]];
const f = (x, d = 1) => x.toFixed(d);
for (const [name, set] of groups) {
  const m = Object.fromEntries(VERSIONS.map((v) => [v, RUNS.map((r) => measure(v, r, set))]));
  const cell = (k, d = 1) => VERSIONS.map((v) => f(mean(m[v].map((x) => x[k])), d)).join(" / ");
  console.log(`| ${name} (${set.length}q, ${m.old[0].ranges}p) | found ${cell("found")} (${VERSIONS.map((v) => m[v].reduce((n, x) => n + x.count, 0)).join(" / ")}) | file ${cell("file")} | prec ${cell("precision")} | med ${cell("median")} | slow ${cell("slowest")} | cent ${cell("cent", 3)} | dearest ${cell("dearest", 3)} |`);
  if (name === "all 40") for (const v of VERSIONS) for (const k of ["found", "file", "precision", "median", "slowest", "cent"]) console.log(`  runs ${v} ${k}: ${m[v].map((x) => f(x[k], k === "cent" ? 3 : 1)).join(", ")}`);
}

// the questions drawn anew
let seed = 1;
const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const per = (v, q) => ({ n: mean(RUNS.map((r) => rows[`${v}${r}`].get(q.id).n)), good: RUNS.map((r) => rows[`${v}${r}`].get(q.id).good), all: RUNS.map((r) => rows[`${v}${r}`].get(q.id).all) });
const data = qs.map((q) => ({ ranges: q.expect.length, old: per("old", q), new: per("new", q) }));
const draws = { gain: [], new: [], precision: [] };
for (let i = 0; i < 10000; i++) {
  const d = data.map(() => data[Math.floor(random() * data.length)]);
  const ranges = d.reduce((n, x) => n + x.ranges, 0);
  const found = (v) => (100 * d.reduce((n, x) => n + x[v].n, 0)) / ranges;
  draws.gain.push(found("new") - found("old"));
  draws.new.push(found("new"));
  draws.precision.push(mean(RUNS.map((_, r) => (100 * d.reduce((n, x) => n + x.new.good[r], 0)) / Math.max(1e-9, d.reduce((n, x) => n + x.new.all[r], 0)))));
}
for (const [k, a] of Object.entries(draws)) { a.sort((x, y) => x - y); console.log(`95% ${k}: ${f(a[250])} to ${f(a[9750])}`); }
console.log(`share of draws with a gain of 8 points or more: ${f((100 * draws.gain.filter((g) => g >= 8).length) / draws.gain.length)}%`);

console.log("\nmisses over three runs");
for (const v of VERSIONS) {
  const n = {};
  for (const r of RUNS) for (const d of rows[`${v}${r}`].values()) d.why.forEach((w) => { const k = d.repo === "livebook" && w !== "found" ? `${w} (livebook)` : w; n[k] = (n[k] ?? 0) + 1; });
  console.log(v, JSON.stringify(n));
}

console.log("\nplaces by question: runs that found it, old -> new");
let [lost, gained, lostQ, gainedQ] = [0, 0, 0, 0];
const lostWhy = {};
for (const q of qs) {
  const count = (v, i) => RUNS.filter((r) => rows[`${v}${r}`].get(q.id).found[i]).length;
  const diffs = q.expect.map((_, i) => count("new", i) - count("old", i));
  const total = diffs.reduce((a, b) => a + b, 0);
  if (total < 0) lostQ++;
  if (total > 0) gainedQ++;
  diffs.forEach((d, i) => {
    if (d < 0) { lost -= d; for (const r of RUNS) { const w = rows[`new${r}`].get(q.id).why[i]; if (w !== "found") lostWhy[w] = (lostWhy[w] ?? 0) + 1; } }
    if (d > 0) gained += d;
  });
  if (diffs.some((d) => d !== 0)) console.log(q.id, q.kind, q.expect.map((_, i) => `${count("old", i)}>${count("new", i)}`).join(" "));
}
console.log({ lostPlaceRuns: lost, gainedPlaceRuns: gained, questionsWorse: lostQ, questionsBetter: gainedQ, lostWhy });
const asked = (v) => RUNS.flatMap((r) => [...rows[`${v}${r}`].values()].filter((d) => d.calls.length > 0));
for (const v of VERSIONS) console.log(v, "asked", asked(v).length, "median of asked", f(median(asked(v).map((d) => d.ms)) / 1000), "cent of asked", f(100 * mean(asked(v).map((d) => d.usd)), 3), "calls", asked(v).reduce((n, d) => n + d.calls.length, 0), "none chosen", asked(v).filter((d) => d.ranges.length === 0).length, "scout not used", [...new Set([...rows[`${v}1`].values()].filter((d) => d.path !== 5).map((d) => d.id))].join(","));

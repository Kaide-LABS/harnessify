// Scores the final test on set 4 with the functions of bench/score.ts. No model calls. Marks and joining: RULES.md.
//   node --no-warnings score.mjs <repos> <questions.json> <unknown projects, a,b,c> [folder with new-1.jsonl ...] [--lost]
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isFound, precisionOf, toLines } from "../../../bench/score.ts";

const [repos, keys, young, raw = dirname(fileURLToPath(import.meta.url))] = process.argv.slice(2).filter((a) => a !== "--lost");
const unknown = young.split(",");
const qs = JSON.parse(readFileSync(keys, "utf8")).queries;
for (const u of unknown) if (!qs.some((q) => q.repo === u)) throw new Error(`no project ${u}`);
const files = new Map();
const linesOf = (repo, path) => files.get(`${repo}/${path}`) ?? files.set(`${repo}/${path}`, toLines(readFileSync(join(repos, repo, path), "utf8"))).get(`${repo}/${path}`);
const direct = (q) => ["exact-name", "callers"].includes(q.kind);
const scored = (q, x) => {
  const p = precisionOf(q.expect, x.ranges, (path) => linesOf(q.repo, path));
  const on = (l) => q.expect.map((e) => isFound(e, l));
  return { ...x, found: on(x.ranges), listed: on(x.list), shown: on([...x.list, ...(x.second ?? [])]), withCut: on([...x.ranges, ...x.cut]), good: p.good, all: p.all, lines: new Set(x.ranges.flatMap((r) => Array.from({ length: r.end - r.start + 1 }, (_, i) => `${r.path}:${r.start + i}`))).size };
};
const read = (name, change = (x) => x) => {
  const file = join(raw, `${name}.jsonl`);
  if (!existsSync(file)) return null;
  const all = new Map(readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((x) => [x.id, x]));
  if (!qs.every((q) => all.has(q.id))) { console.log(`NOT FINISHED, left out: ${name}, ${all.size} of ${qs.length}`); return null; }
  return new Map(qs.map((q) => [q.id, scored(q, change(all.get(q.id)))]));
};
const rounds = (name, change) => [1, 2].map((n) => read(`${name}-${n}`, change)).filter((r) => r !== null);
const now = rounds("new"), before = rounds("choose"), main = rounds("main");
const first = rounds("new", (x) => ({ ...x, ranges: x.firstRanges ?? x.ranges, second: [] }));

const sum = (a) => a.reduce((n, x) => n + x, 0);
const mean = (a) => (a.length === 0 ? NaN : sum(a) / a.length);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length === 0 ? NaN : (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2; };
/** Several rounds together: all places and all tokens in one sum. */
const quick = (rs, set) => { let n = 0, places = 0, good = 0, all = 0; for (const r of rs) for (const q of set) { const d = r.get(q.id); n += d.found.filter(Boolean).length; places += d.found.length; good += d.good; all += d.all; } return { count: n, places, found: (100 * n) / places, precision: (100 * good) / Math.max(1e-9, all) }; };
const measure = (rs, set) => {
  const x = rs.flatMap((r) => set.map((q) => r.get(q.id))), asked = x.filter((d) => d.path === 5);
  const places = sum(asked.map((d) => d.found.length));
  const of = (is) => asked.flatMap((d) => d.found.filter((_, i) => is(d, i)));
  const listed = of((d, i) => d.listed[i]), late = of((d, i) => d.shown[i] && !d.listed[i]);
  return { ...quick(rs, set), "on list %": (100 * listed.length) / places, "picked %": (100 * listed.filter(Boolean).length) / listed.length, "only 2nd": late.length, "2nd picked": late.filter(Boolean).length,
    tokens: mean(x.map((d) => d.all)), lines: mean(x.map((d) => d.lines)), ranges: mean(x.map((d) => d.ranges.length)), cent: 100 * mean(x.map((d) => d.usd)), "s median": median(x.map((d) => d.ms)) / 1000, "s max": Math.max(...x.map((d) => d.ms)) / 1000 };
};
const f = (x) => (Number.isFinite(x) ? (Number.isInteger(x) ? String(x) : x.toFixed(2)) : "-");
const arms = [["new", now], ...now.map((r, i) => [`new ${i + 1}`, [r]]), ["new, first", first], ["choose", before], ["main", main]].filter(([, r]) => r.length > 0);
const is = (list, name) => [name, (q) => list.includes(q.repo)];
const groups = [["all 40", () => true], ["plain", (q) => !direct(q)], ["direct", direct], ["plain, projects no model knows", (q) => !direct(q) && unknown.includes(q.repo)], ["plain, other projects", (q) => !direct(q) && !unknown.includes(q.repo)],
  ...[...new Set(qs.map((q) => q.kind))].map((k) => [`kind ${k}`, (q) => q.kind === k]), ...[...new Set(qs.map((q) => q.repo))].map((n) => is([n], `project ${n}`))];
console.log(`rounds: new ${now.length}, choose ${before.length}, main ${main.length}. "new, first": the same answers without the second look`);
for (const [name, g] of groups) {
  const set = qs.filter(g);
  if (set.length === 0) continue;
  const cols = arms.map(([, r]) => measure(r, set));
  console.log(`\n${name}: ${set.length} questions, ${sum(set.map((q) => q.expect.length))} places\n  ${"".padEnd(11)}${arms.map(([n]) => n.padStart(11)).join("")}`);
  for (const k of Object.keys(cols[0])) console.log(`  ${k.padEnd(11)}${cols.map((c) => f(c[k]).padStart(11)).join("")}`);
}
// chance: the questions drawn anew, all rounds of all versions of a question together
let seed = 1;
const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
let better = "UNCLEAR";
console.log("\n95% of 5,000 draws");
for (const [name, g] of groups.slice(0, 6)) {
  const set = qs.filter(g);
  if (set.length < 2) continue;
  const rs = [["choose", before], ["main", main], ["new, first", first]].filter(([, r]) => r.length > 0);
  const draws = Array.from({ length: 5000 }, () => { const d = set.map(() => set[Math.floor(random() * set.length)]), a = quick(now, d); return [a.found, a.precision, ...rs.flatMap(([, r]) => { const b = quick(r, d); return [a.found - b.found, a.precision - b.precision]; })]; });
  const ends = (i) => { const s = draws.map((d) => d[i]).sort((a, b) => a - b); return [s[125], s[4874]]; };
  const range = (i) => ends(i).map(f).join(" to ");
  console.log(`${name}: places ${range(0)}, precision ${range(1)}${rs.map(([n], i) => `; minus ${n}: places ${range(2 + 2 * i)}, precision ${range(3 + 2 * i)}`).join("")}`);
  if (name === "all 40" && before.length > 0) better = ends(2)[0] > 0 ? "YES" : quick(now, qs).found <= quick(before, qs).found ? "NO" : "UNCLEAR";
}
const why = (d, i) => (d.found[i] ? "found" : d.path !== 5 ? "by name, not shown" : d.scout === "failed" ? "scout failed" : !d.shown[i] ? "never shown to the model" : d.withCut[i] ? "picked, cut by the budget" : d.listed[i] ? "on the list, not picked" : "in the second look, not picked");
console.log("");
for (const [name, rs] of arms) { const n = {}; for (const r of rs) for (const q of qs) q.expect.forEach((_, i) => { const w = why(r.get(q.id), i); n[w] = (n[w] ?? 0) + 1; }); console.log(`${name}: ${Object.entries(n).map(([k, v]) => `${k} ${v}`).join("; ")}`); }
const plain = now.flatMap((r) => [...r.values()].filter((d) => d.path === 5));
console.log(`second look: asked in ${plain.filter((d) => d.calls.some((c) => c.kind === "again")).length} of ${plain.length}, failed ${plain.filter((d) => d.calls.some((c) => c.kind === "again" && c.error !== undefined)).length}, answer changed ${plain.filter((d) => d.firstRanges !== undefined && JSON.stringify(d.firstRanges) !== JSON.stringify(d.ranges)).length}, thinking ${Math.max(0, ...plain.flatMap((d) => d.calls.map((c) => c.model?.thinking ?? 0)))}`);
for (const [name, rs] of [["new", now], ["choose", before], ["main", main]]) rs.forEach((r, i) => { for (const d of r.values()) if (d.first !== undefined || d.scout === "failed" || d.calls.some((c) => !c.priced)) console.log(`${name} ${i + 1}: ${d.id} attempt ${d.attempt}, ${d.scout} (${d.reason})${d.first === undefined ? "" : `, first: ${d.first.reason}`}, calls without a price ${d.calls.filter((c) => !c.priced).length}`); });
if (process.argv.includes("--lost")) for (const q of qs) q.expect.forEach((e, i) => { const w = now.map((r) => why(r.get(q.id), i)); if (w.some((x) => x !== "found")) console.log(q.id, `place ${i + 1}`, w.join(" | ")); });
const m = now.length === 2 ? quick(now, qs) : null;
console.log(`\nMARKS: ${m !== null && m.found >= 60 && m.precision >= 50 ? "MET" : "MISSED"}${m === null ? " (new code not finished)" : ` (places ${m.count} of ${m.places}, ${m.found.toFixed(2)}%; precision ${m.precision.toFixed(2)}%)`}\nBETTER THAN BEFORE: ${better}`);

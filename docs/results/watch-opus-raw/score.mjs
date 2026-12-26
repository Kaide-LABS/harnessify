// Scores Opus beside the two stored rounds of Haiku, with the functions of bench/score.ts. No model calls. Rules: RULES.md.
//   node --no-warnings score.mjs <work> [folder with pick.jsonl and free.jsonl] [--each]      SET=1: the questions of labels/find-new
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isFound, precisionOf, toLines } from "../../../bench/score.ts";

const here = new URL(".", import.meta.url).pathname;
const [work, raw = here] = process.argv.slice(2).filter((a) => a !== "--each");
const ONE = process.env.SET === "1", TAG = ONE ? "-1" : "";
const h1name = ONE ? join(raw, "haiku-1.jsonl") : join(here, "../find-order-paid-raw/order-1.jsonl");
const did = new Set((existsSync(h1name) ? readFileSync(h1name, "utf8") : "").split("\n").filter(Boolean).map((l) => JSON.parse(l).id));
const qs = JSON.parse(readFileSync(join(work, `labels/questions${TAG}.json`), "utf8")).queries.filter((q) => did.has(q.id) && !["exact-name", "callers"].includes(q.kind));
const files = new Map();
const linesOf = (repo, path) => files.get(`${repo}/${path}`) ?? files.set(`${repo}/${path}`, toLines(readFileSync(join(work, "repos", repo, path), "utf8"))).get(`${repo}/${path}`);
const read = (file) => new Map((existsSync(file) ? readFileSync(file, "utf8") : "").split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((x) => [x.id, x]));
const mark = (rows, list) => new Map(qs.filter((q) => rows.has(q.id)).map((q) => {
  const x = rows.get(q.id);
  const p = precisionOf(q.expect, x.ranges, (path) => linesOf(q.repo, path));
  return [q.id, { ...x, found: q.expect.map((e) => isFound(e, x.ranges)), listed: q.expect.map((e) => isFound(e, (list ?? rows).get(q.id).list)), good: p.good, all: p.all,
    lines: new Set(x.ranges.flatMap((r) => Array.from({ length: r.end - r.start + 1 }, (_, i) => `${r.path}:${r.start + i}`))).size }];
}));
const h1 = read(h1name), h2 = ONE ? h1 : read(join(here, "../find-order-paid-raw/order-2.jsonl")); // for set 1 there is one round: both columns are the same
const H1 = mark(h1), H2 = mark(h2), P = mark(read(join(raw, `pick${TAG}.jsonl`))), F = mark(read(join(raw, `free${TAG}.jsonl`)), h1);
const sum = (a) => a.reduce((n, x) => n + x, 0);
const f = (x) => (Number.isFinite(x) ? (Number.isInteger(x) ? String(x) : x.toFixed(1)) : "-");
const measure = (r, set) => {
  const x = set.map((q) => r.get(q.id));
  const on = x.flatMap((d) => d.listed.map((l, i) => [l, d.found[i]]));
  return { places: sum(x.map((d) => d.found.length)), found: sum(x.map((d) => d.found.filter(Boolean).length)), "found %": (100 * sum(x.map((d) => d.found.filter(Boolean).length))) / sum(x.map((d) => d.found.length)),
    "precision %": (100 * sum(x.map((d) => d.good))) / Math.max(1e-9, sum(x.map((d) => d.all))), "on list": on.filter(([l]) => l).length, "of these found": on.filter(([l, g]) => l && g).length,
    "picked %": (100 * on.filter(([l, g]) => l && g).length) / Math.max(1, on.filter(([l]) => l).length), "not on list, found": on.filter(([l, g]) => !l && g).length,
    "pieces, mean": sum(x.map((d) => d.ranges.length)) / x.length, "lines, mean": sum(x.map((d) => d.lines)) / x.length, "tokens, mean": sum(x.map((d) => d.all)) / x.length,
    "whole answers": x.filter((d) => d.found.every(Boolean)).length, "cent, mean": (100 * sum(x.map((d) => d.usd))) / x.length, "seconds, mean": sum(x.map((d) => d.ms)) / x.length / 1000 };
};
const table = (name, set, cols) => {
  if (set.length === 0) return;
  const m = cols.map(([, r]) => measure(r, set));
  console.log(`\n${name}: ${set.length} questions\n  ${"".padEnd(20)}${cols.map(([n]) => n.padStart(11)).join("")}`);
  for (const k of Object.keys(m[0])) console.log(`  ${k.padEnd(20)}${m.map((c) => f(c[k]).padStart(11)).join("")}`);
};
/** Questions drawn anew, both sides of a question together: the range of the difference b minus a. */
const chance = (name, a, b, set) => {
  let seed = 1;
  const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const draws = Array.from({ length: 4000 }, () => { const d = set.map(() => set[Math.floor(random() * set.length)]); const [x, y] = [measure(a, d), measure(b, d)]; return [y["found %"] - x["found %"], y["precision %"] - x["precision %"], y["picked %"] - x["picked %"]]; });
  const range = (i) => { const s = draws.map((d) => d[i]).sort((x, y) => x - y); return `${f(s[100])} to ${f(s[3899])}`; };
  const [x, y] = [measure(a, set), measure(b, set)];
  console.log(`${name}: places ${f(y["found %"] - x["found %"])} (${range(0)}), precision ${f(y["precision %"] - x["precision %"])} (${range(1)}), picked of listed ${f(y["picked %"] - x["picked %"])} (${range(2)})`);
};
const pick = qs.filter((q) => P.has(q.id)), freed = qs.filter((q) => F.has(q.id)), both = (pick.length === 0 ? qs : pick).filter((q) => F.has(q.id));
const four = [["Haiku 1", H1], ["Haiku 2", H2], ["Opus list", P]];
table("the same list (Opus had the list of Haiku 1)", pick, four);
table("free search", both, [...four, ["Opus free", F]]);
const lost = both.filter((q) => H1.get(q.id).listed.some((l, i) => !l && !H2.get(q.id).listed[i]));
table("free search, questions with a place that was on neither list", lost, [...four, ["Opus free", F]]);
table("free search, the others", both.filter((q) => !lost.includes(q)), [...four, ["Opus free", F]]);
for (const repo of [...new Set(qs.map((q) => q.repo))]) { table(repo, pick.filter((q) => q.repo === repo && !F.has(q.id)), four); table(repo, both.filter((q) => q.repo === repo), [...four, ["Opus free", F]]); }
console.log("\ndifferences in points, with the middle 95% of the draws");
if (pick.length > 0) { chance("Opus with the list minus Haiku 1 (same text)", H1, P, pick); chance("Haiku 2 minus Haiku 1 (other list)", H1, H2, pick); }
if (both.length > 0) { chance("Opus free minus Haiku 1", H1, F, both); chance("Opus free minus Opus with the list", P, F, both); }

// the listed places by where they stand
const where = {};
for (const q of pick) q.expect.forEach((e, i) => {
  if (!P.get(q.id).listed[i]) return;
  const at = h1.get(q.id).list.findIndex((p) => p.path === e.path && p.start <= e.endLine && p.end >= e.startLine) + 1;
  const t = (where[at <= 10 ? "01 to 10" : at <= 25 ? "11 to 25" : at <= 45 ? "26 to 45" : "46 and later"] ??= [0, 0, 0]);
  t[0]++; t[1] += H1.get(q.id).found[i]; t[2] += P.get(q.id).found[i];
});
console.log("\nplaces on the list of round 1, by the number of the piece: all, Haiku 1, Opus");
for (const [k, v] of Object.entries(where).sort()) console.log(`  ${k.padEnd(14)}${v.map((x) => String(x).padStart(5)).join("")}`);
const only = (a, b) => pick.flatMap((q) => { const n = a.get(q.id).found.filter((x, i) => x && !b.get(q.id).found[i]).length; return n === 0 ? [] : [`${q.id} ${n}`]; }).join(", ") || "none";
console.log(`\nplaces that Opus had with the list and Haiku 1 not: ${only(P, H1)}\nplaces that Haiku 1 had and Opus not: ${only(H1, P)}\nplaces on the list that neither took: ${pick.flatMap((q) => { const n = P.get(q.id).listed.filter((l, i) => l && !P.get(q.id).found[i] && !H1.get(q.id).found[i]).length; return n === 0 ? [] : [`${q.id} ${n}`]; }).join(", ") || "none"}`);
const odd = [...P.values(), ...F.values()].filter((d) => d.first?.ranges !== undefined || d.before !== undefined || d.scout === "failed" || d.usable === false || d.closed || d.priced === false || d.calls?.length > 1);
console.log(`\nout of the ordinary: ${odd.map((d) => `${d.version} ${d.id}: ${[d.scout === "failed" ? d.reason : "", d.usable === false ? "no usable answer" : "", d.closed ? "money used up, then answered" : "", d.first?.ranges !== undefined || d.before !== undefined ? "asked twice" : "", d.calls?.length > 1 ? `${d.calls.length} calls` : ""].filter(Boolean).join(", ")}`).join("; ") || "none"}`);
if (process.argv.includes("--each")) for (const q of qs) { const s = (r) => (r.has(q.id) ? `${r.get(q.id).found.map((x) => (x ? "x" : ".")).join("")} ${String(Math.round((100 * r.get(q.id).good) / Math.max(1e-9, r.get(q.id).all))).padStart(3)}%` : "-").padEnd(12); console.log(q.id.padEnd(14), "listed", H1.get(q.id).listed.map((x) => (x ? "x" : ".")).join("").padEnd(6), s(H1), s(H2), s(P), s(F)); }

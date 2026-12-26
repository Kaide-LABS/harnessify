// Scores the final test on set 3 with the functions of bench/score.ts: the two rounds of the new search, beside one round of the old one. No model calls. Marks and joining: RULES.md.
//   node --no-warnings score.mjs <repos> <questions.json> [folder with new-1.jsonl, new-2.jsonl and old-1.jsonl] [--lost]
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isFound, precisionOf, toLines } from "../../../bench/score.ts";

const here = dirname(fileURLToPath(import.meta.url));
const [repos, keys, raw = here] = process.argv.slice(2).filter((a) => a !== "--lost");
const qs = JSON.parse(readFileSync(keys, "utf8")).queries;
const files = new Map();
const linesOf = (repo, path) => files.get(`${repo}/${path}`) ?? files.set(`${repo}/${path}`, toLines(readFileSync(join(repos, repo, path), "utf8"))).get(`${repo}/${path}`);
const direct = (q) => ["exact-name", "callers"].includes(q.kind);
const read = (file) => {
  const all = new Map((existsSync(file) ? readFileSync(file, "utf8") : "").split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((x) => [x.id, x]));
  return new Map(qs.filter((q) => all.has(q.id)).map((q) => {
    const x = all.get(q.id);
    const p = precisionOf(q.expect, x.ranges, (path) => linesOf(q.repo, path));
    const lines = new Set(x.ranges.flatMap((r) => Array.from({ length: r.end - r.start + 1 }, (_, i) => `${r.path}:${r.start + i}`)));
    const inKey = q.expect.flatMap((e) => Array.from({ length: e.endLine - e.startLine + 1 }, (_, i) => `${e.path}:${e.startLine + i}`));
    return [q.id, { ...x, found: q.expect.map((e) => isFound(e, x.ranges)), listed: q.expect.map((e) => isFound(e, x.list)), cutted: q.expect.map((e) => isFound(e, [...x.ranges, ...(x.cut ?? [])])),
      good: p.good, all: p.all, lines: lines.size, exact: new Set(inKey.filter((l) => lines.has(l))).size }];
  }));
};
const [before, one, two] = ["old-1", "new-1", "new-2"].map((f) => read(join(raw, `${f}.jsonl`)));

const withOld = qs.every((q) => before.has(q.id)); // the old round decides nothing; without all of it nothing is compared
// a project that is not finished in both rounds does not count (RULES.md)
const repoNames = [...new Set(qs.map((q) => q.repo))];
const whole = repoNames.filter((n) => qs.filter((q) => q.repo === n).every((q) => one.has(q.id) && two.has(q.id)));
const used = qs.filter((q) => whole.includes(q.repo));
if (whole.length < repoNames.length) console.log(`NOT FINISHED in both rounds: ${repoNames.filter((n) => !whole.includes(n)).join(", ")}`);

const sum = (a) => a.reduce((n, x) => n + x, 0);
const mean = (a) => (a.length === 0 ? NaN : sum(a) / a.length);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length === 0 ? NaN : (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2; };
/** Several rounds together: all places and all tokens in one sum. */
const measure = (rounds, set) => {
  const x = rounds.flatMap((r) => set.map((q) => r.get(q.id)));
  const asked = x.filter((d) => d.calls.length > 0);
  const listed = x.filter((d) => d.path === 5).flatMap((d) => d.listed.map((l, i) => [l, d.found[i]])).filter(([l]) => l);
  const askedPlaces = sum(x.filter((d) => d.path === 5).map((d) => d.found.length));
  const n = sum(x.map((d) => d.found.filter(Boolean).length));
  const places = sum(x.map((d) => d.found.length));
  return {
    places, count: n, found: (100 * n) / places, precision: (100 * sum(x.map((d) => d.good))) / Math.max(1e-9, sum(x.map((d) => d.all))),
    "list %": (100 * listed.length) / askedPlaces, "picked %": (100 * listed.filter(([, f]) => f).length) / listed.length,
    lines: mean(x.map((d) => d.lines)), "lines med": median(x.map((d) => d.lines)), "in key %": (100 * sum(x.map((d) => d.exact))) / sum(x.map((d) => d.lines)), ranges: mean(x.map((d) => d.ranges.length)),
    cent: 100 * mean(x.map((d) => d.usd)), "s median": median(x.map((d) => d.ms)) / 1000, "s max": Math.max(...x.map((d) => d.ms)) / 1000,
    tokens: mean(x.map((d) => d.all)), thinking: Math.max(0, ...asked.flatMap((d) => d.calls.map((c) => c.model?.thinking ?? 0))),
  };
};
const f = (x) => (Number.isFinite(x) ? (Number.isInteger(x) ? String(x) : x.toFixed(2)) : "-");
const groups = [["all 40", () => true], ["plain", (q) => !direct(q)], ["direct", direct],
  ...repoNames.map((n) => [n, (q) => q.repo === n]), ...[...new Set(qs.map((q) => q.kind))].map((k) => [`kind ${k}`, (q) => q.kind === k])];
for (const [name, is] of groups) {
  const set = used.filter(is);
  if (set.length === 0) continue;
  const cols = [...(withOld ? [measure([before], set)] : []), measure([one], set), measure([two], set), measure([one, two], set)];
  console.log(`\n${name}: ${set.length} questions, ${sum(set.map((q) => q.expect.length))} places\n  ${["", ...(withOld ? ["old"] : []), "round 1", "round 2", "both"].map((s, i) => (i === 0 ? s.padEnd(10) : s.padStart(9))).join("")}`);
  for (const k of Object.keys(cols[0])) console.log(`  ${k.padEnd(10)}${cols.map((c) => f(c[k]).padStart(9)).join("")}`);
}

// chance: the questions drawn anew, both rounds of a question together
let seed = 1;
const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
for (const [name, is] of groups.slice(0, 3)) {
  const set = used.filter(is);
  const draws = Array.from({ length: 5000 }, () => {
    const d = set.map(() => set[Math.floor(random() * set.length)]);
    const now = measure([one, two], d);
    const then = withOld ? measure([before], d) : { found: NaN, precision: NaN };
    return [now.found, now.precision, now.found - then.found, now.precision - then.precision];
  });
  const range = (i) => { const s = draws.map((d) => d[i]).sort((a, b) => a - b); return `${f(s[125])} to ${f(s[4875])}`; };
  console.log(`\n${name}, 95% of draws: found ${range(0)}, precision ${range(1)}; gain in found ${range(2)}, in precision ${range(3)}; draws that meet both marks ${f((100 * draws.filter((d) => d[0] >= 60 && d[1] >= 50).length) / draws.length)}%`);
}
const differ = used.filter((q) => one.get(q.id).found.join() !== two.get(q.id).found.join());
console.log(`\nquestions whose found places differ between the rounds: ${differ.length}; places that differ: ${sum(differ.map((q) => one.get(q.id).found.filter((x, i) => x !== two.get(q.id).found[i]).length))}`);

// where places were lost
const why = (d, i) => (d.found[i] ? "found" : d.path !== 5 ? "by name, not shown" : d.scout === "failed" ? "scout failed" : !d.listed[i] ? "not on the list" : d.cutted[i] ? "picked, cut by the budget" : "on the list, not picked");
for (const [name, r] of [...(withOld ? [["old", before]] : []), ["round 1", one], ["round 2", two]]) {
  const n = {};
  for (const q of used) q.expect.forEach((_, i) => { const w = why(r.get(q.id), i); n[w] = (n[w] ?? 0) + 1; });
  console.log(`${name}: ${Object.entries(n).map(([k, v]) => `${k} ${v}`).join("; ")}`);
}
if (process.argv.includes("--lost")) for (const q of used) q.expect.forEach((e, i) => { const w = [one, two].map((r) => why(r.get(q.id), i)); if (w.some((x) => x !== "found")) console.log(q.id, `${e.path}:${e.startLine}-${e.endLine}`, w.join(" | ")); });
for (const [i, r] of [["new 1", one], ["new 2", two], ["old 1", before]]) for (const d of r.values()) if (d.first !== undefined || d.scout === "failed" || d.calls.some((c) => !c.priced)) console.log(`${i}: ${d.id} attempt ${d.attempt}, ${d.scout}${d.reason === "" ? "" : ` (${d.reason})`}${d.first === undefined ? "" : `, first: ${d.first.reason}`}, calls without a price ${d.calls.filter((c) => !c.priced).length}`);

const m = used.length === 0 ? null : measure([one, two], used);
if (m !== null) console.log(`\nMARKS: ${whole.length === repoNames.length && m.found >= 60 && m.precision >= 50 ? "MET" : "MISSED"} (found ${m.count} of ${m.places}, ${m.found.toFixed(2)}%; precision ${m.precision.toFixed(2)}%; whole projects ${whole.length} of ${repoNames.length})`);

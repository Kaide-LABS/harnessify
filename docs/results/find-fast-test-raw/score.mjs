// Scores fast-1.jsonl beside the three stored rounds with the functions of find-words-test-raw/score.mjs (test/find-words). No model calls.
//   node --no-warnings score.mjs <repos> <questions.json> <folder with new-1..3.jsonl> [folder with fast-1.jsonl]
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isFound, precisionOf, toLines } from "../../../bench/score.ts";

const [repos, keys, stored, raw = dirname(fileURLToPath(import.meta.url))] = process.argv.slice(2);
const qs = JSON.parse(readFileSync(keys, "utf8")).queries;
const files = new Map();
const linesOf = (repo, path) => files.get(`${repo}/${path}`) ?? files.set(`${repo}/${path}`, toLines(readFileSync(join(repos, repo, path), "utf8"))).get(`${repo}/${path}`);
const read = (file) => {
  const all = new Map(readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l)).map((x) => [x.id, x]));
  return new Map(qs.map((q) => {
    const x = all.get(q.id);
    const p = precisionOf(q.expect, x.ranges, (path) => linesOf(q.repo, path));
    const found = q.expect.map((e) => isFound(e, x.ranges));
    return [q.id, { ...x, found, listed: q.expect.map((e) => isFound(e, x.list)), n: found.filter(Boolean).length, good: p.good, all: p.all, right: q.expect.some((e) => x.ranges.some((y) => y.path === e.path)) ? 1 : 0 }];
  }));
};
const rounds = [1, 2, 3].map((i) => read(join(stored, `new-${i}.jsonl`)));
const fast = read(join(raw, "fast-1.jsonl"));
const mean = (a) => a.reduce((n, x) => n + x, 0) / Math.max(1, a.length);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length === 0 ? NaN : (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2; };
const measure = (round, set) => {
  const x = set.map((q) => round.get(q.id));
  const asked = x.filter((d) => d.calls.length > 0);
  const turn = (kind) => asked.flatMap((d) => d.calls.filter((c) => c.kind === kind));
  const ms = (kind) => median(turn(kind).map((c) => c.ms)) / 1000;
  const listed = x.flatMap((d) => d.listed.map((l, i) => [l, d.found[i]])).filter(([l]) => l);
  const places = set.reduce((n, q) => n + q.expect.length, 0);
  return {
    found: (100 * mean(x.map((d) => d.n)) * x.length) / places, count: x.reduce((n, d) => n + d.n, 0), file: 100 * mean(x.map((d) => d.right)),
    precision: (100 * x.reduce((n, d) => n + d.good, 0)) / Math.max(1e-9, x.reduce((n, d) => n + d.all, 0)),
    listed: (100 * listed.length) / places, chosen: (100 * listed.filter(([, f]) => f).length) / Math.max(1, listed.length),
    cent: (100 * x.reduce((n, d) => n + d.usd, 0)) / x.length, centAsked: 100 * mean(asked.map((d) => d.usd)),
    all: median(x.map((d) => d.ms)) / 1000, asked: median(asked.map((d) => d.ms)) / 1000, slowest: Math.max(...x.map((d) => d.ms)) / 1000, names: ms("names"), picks: ms("picks"),
    ...(asked[0]?.calls[0]?.model === undefined ? {} : { start1: median(turn("names").map((c) => c.ms - c.model.ms)) / 1000, start2: median(turn("picks").map((c) => c.ms - c.model.ms)) / 1000, thinking: Math.max(...asked.flatMap((d) => d.calls.map((c) => c.model.thinking))), out1: median(turn("names").map((c) => c.model.out)), out2: median(turn("picks").map((c) => c.model.out)) }),
  };
};
const f = (x) => x.toFixed(2);
const groups = [["all 40", qs], ["34 without livebook", qs.filter((q) => q.repo !== "livebook")], ...["fineract", "medplum", "atuin", "ntfy", "kanboard", "livebook"].map((n) => [n, qs.filter((q) => q.repo === n)])];
for (const [name, set] of groups) {
  const [r, now] = [rounds.map((x) => measure(x, set)), measure(fast, set)];
  console.log(`\n${name}: ${set.length} questions, ${set.reduce((n, q) => n + q.expect.length, 0)} places`);
  for (const k of Object.keys(now)) console.log(`  ${k.padEnd(10)} stored ${r[0][k] === undefined ? "-" : `${f(mean(r.map((x) => x[k])))} (${r.map((x) => f(x[k])).join(", ")})`}   fast ${f(now[k])}`);
}

// how far one round lies from another by chance alone, and the questions drawn anew
let seed = 1;
const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
for (const [name, set] of groups.slice(0, 2)) {
  const places = (d) => d.reduce((n, q) => n + q.expect.length, 0);
  const diff = (d) => (100 * d.reduce((n, q) => n + fast.get(q.id).n - mean(rounds.map((r) => r.get(q.id).n)), 0)) / places(d);
  const draws = Array.from({ length: 10000 }, () => diff(set.map(() => set[Math.floor(random() * set.length)]))).sort((a, b) => a - b);
  // one round against the mean of the other two
  const chance = [0, 1, 2].map((i) => (100 * set.reduce((n, q) => n + rounds[i].get(q.id).n - mean(rounds.filter((_, j) => j !== i).map((r) => r.get(q.id).n)), 0)) / places(set));
  console.log(`\n${name}: difference ${f(diff(set))} points; 95% of draws ${f(draws[250])} to ${f(draws[9750])}; a stored round against the other two: ${chance.map(f).join(", ")}`);
  const by = set.map((q) => fast.get(q.id).n - mean(rounds.map((r) => r.get(q.id).n)));
  console.log(`  questions with more places ${by.filter((x) => x > 0.01).length}, with fewer ${by.filter((x) => x < -0.01).length}`);
}

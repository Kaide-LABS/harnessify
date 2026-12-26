// Looked at after the run, not a rule fixed before: which of the listed places were picked, and how right the picks are by their order. No model calls.
//   node --no-warnings why.mjs <repos> <questions.json>
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isFound, precisionOf, toLines } from "../../../bench/score.ts";

const here = dirname(fileURLToPath(import.meta.url));
const [repos, keys] = process.argv.slice(2);
const qs = JSON.parse(readFileSync(keys, "utf8")).queries;
const read = (f) => new Map(readFileSync(join(here, f), "utf8").trim().split("\n").map((l) => JSON.parse(l)).map((x) => [x.id, x]));
const before = read("../find-fast-test-raw/fast-1.jsonl");
const rounds = [read("order-1.jsonl"), read("order-2.jsonl")];
const share = ([a, b]) => `${Math.round(a)} of ${Math.round(b)} (${((100 * a) / b).toFixed(0)}%)`;
const table = (name, t) => { console.log(`\n${name}`); for (const [k, v] of Object.entries(t).sort(([a], [b]) => (a < b ? -1 : 1))) console.log(`  ${k.padEnd(28)}${share(v)}`); };

const place = {}, history = {}, order = { before: {}, now: {} }, half = {}, missed = {};
const add = (t, k, a, b) => { t[k] ??= [0, 0]; t[k][0] += a; t[k][1] += b; };
let left = 0, pieces = 0, n = 0;
for (const [name, r] of [["before", before], ["now", rounds[0]], ["now", rounds[1]]]) for (const q of qs) {
  const x = r.get(q.id);
  add(half, `${["medplum", "ntfy", "kanboard"].includes(q.repo) ? "developed on" : "held back"}, ${name}`, q.expect.filter((e) => isFound(e, x.ranges)).length, q.expect.length);
  if (x.path !== 5) continue;
  const text = x.calls.at(-1).text;
  const picks = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)).picks ?? [];
  picks.forEach((p, i) => {
    const at = x.list[p.piece - 1];
    if (at === undefined) return;
    const s = precisionOf(q.expect, [{ path: at.path, start: p.from, end: p.to }], (path) => toLines(readFileSync(join(repos, q.repo, path), "utf8")));
    add(order[name], i < 3 ? "pick 1 to 3" : i < 5 ? "pick 4 and 5" : "pick 6 and later", s.good, s.all);
  });
  if (name === "before") continue;
  pieces += x.list.length; n++;
  for (const e of q.expect) {
    const was = isFound(e, before.get(q.id).list);
    if (!isFound(e, x.list)) { if (was) left++; continue; }
    const f = isFound(e, x.ranges) ? 1 : 0;
    const at = x.list.findIndex((p) => p.path === e.path && p.start <= e.endLine && p.end >= e.startLine) + 1;
    add(place, at <= 10 ? "piece 01 to 10" : at <= 25 ? "piece 11 to 25" : at <= 45 ? "piece 26 to 45" : "piece 46 and later", f, 1);
    add(history, was ? "on the list before too" : "new on the list", f, 1);
    if (f === 0) missed[q.id] = (missed[q.id] ?? 0) + 1;
  }
}
console.log(`both rounds, plain questions; pieces on a list, mean: ${(pieces / n).toFixed(0)}; places that were on the list before and are not now: ${left}`);
table("listed places that were picked, by where they stand", place);
table("listed places that were picked, by whether the old list had them", history);
table("tokens that belong, by the order of the picks: before", order.before);
table("tokens that belong, by the order of the picks: now", order.now);
table("places found, by project half of the building", half);
console.log("\non the list and not picked, both rounds, by question:", Object.entries(missed).map(([k, v]) => `${k} ${v}`).join(", "));

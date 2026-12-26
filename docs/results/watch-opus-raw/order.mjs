// The order of the free searches, fixed before the first paid call: first the plain questions with a place that was on the list in neither stored round, then those with a place that one list
// missed, then the rest; in each group whole projects, in the order of the old test. No model calls.
//   node --no-warnings order.mjs <questions.json>      writes order.json (names of questions only)
import { readFileSync, writeFileSync } from "node:fs";
import { isFound } from "../../../bench/score.ts";
const qs = JSON.parse(readFileSync(process.argv[2], "utf8")).queries.filter((q) => !["exact-name", "callers"].includes(q.kind));
const rounds = [1, 2].map((r) => new Map(readFileSync(new URL(`../find-order-paid-raw/order-${r}.jsonl`, import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l)).map((x) => [x.id, x])));
const groups = { never: [], once: [], whole: [] };
let places = 0, never = 0, first = 0;
for (const repo of ["fineract", "medplum", "atuin", "ntfy", "kanboard", "livebook"]) for (const q of qs.filter((x) => x.repo === repo)) {
  const on = q.expect.map((e) => rounds.map((r) => isFound(e, r.get(q.id).list)));
  places += on.length; never += on.filter(([a, b]) => !a && !b).length; first += on.filter(([a]) => !a).length;
  groups[on.some(([a, b]) => !a && !b) ? "never" : on.some(([a, b]) => !a || !b) ? "once" : "whole"].push(q.id);
}
writeFileSync(new URL("order.json", import.meta.url), `${JSON.stringify(groups, null, 1)}\n`);
console.log(`${qs.length} plain questions, ${places} places; not on the list of round 1: ${first}, on neither list: ${never}; questions: ${Object.entries(groups).map(([k, v]) => `${k} ${v.length}`).join(", ")}`);

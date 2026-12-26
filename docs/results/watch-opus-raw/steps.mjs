// Prints the steps of the free searches, and for each needed place whether it was on a list and the first step that showed its file and its lines. No model calls.
//   node --no-warnings steps.mjs <work> [ids]      SET=1 for labels/find-new; DATA=1 prints rows for reach.jsonl instead
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isFound } from "../../../bench/score.ts";
const [work, ...ids] = process.argv.slice(2);
const TAG = process.env.SET === "1" ? "-1" : "";
const rows = (f) => new Map(readFileSync(new URL(f, import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l)).map((x) => [x.id, x]));
const F = rows(`free${TAG}.jsonl`), H1 = rows(TAG ? "haiku-1.jsonl" : "../find-order-paid-raw/order-1.jsonl"), H2 = TAG ? H1 : rows("../find-order-paid-raw/order-2.jsonl");
const P = rows(`pick${TAG}.jsonl`);
for (const q of JSON.parse(readFileSync(join(work, `labels/questions${TAG}.json`), "utf8")).queries) {
  const x = F.get(q.id);
  if (x === undefined || (ids.length > 0 && !ids.includes(q.id))) continue;
  const reach = q.expect.map((e) => {
    const list = isFound(e, H1.get(q.id).list) ? "list" : isFound(e, H2.get(q.id).list) ? "list2" : "never";
    const steps = x.steps.filter((s) => s.tool);
    const file = steps.findIndex((s) => (s.tool === "Read" ? s.input.file_path === e.path : (s.back ?? "").includes(e.path) || s.input.path === e.path));
    const lines = steps.findIndex((s) => s.tool === "Read" ? s.input.file_path === e.path && (s.input.offset ?? 1) <= e.endLine && (s.input.offset ?? 1) + (s.input.limit ?? 2000) > e.startLine : (s.back ?? "").split("\n").some((l) => { const m = /^(?:(.+?)[:-])?(\d+)[:-]/.exec(l); return m !== null && (m[1] ?? s.input.path) === e.path && Number(m[2]) >= e.startLine && Number(m[2]) <= e.endLine; }));
    return { place: `${e.path}:${e.startLine}-${e.endLine}`, list, found: isFound(e, x.ranges), pick: P.has(q.id) ? isFound(e, P.get(q.id).ranges) : null, file, lines };
  });
  console.log(`\n=== ${q.id} [${q.kind}] ${q.query}`);
  x.steps.filter((s) => s.tool).forEach((s, i) => console.log(`  ${i} t${s.turn} ${s.tool} ${JSON.stringify(s.input).slice(0, 600)} -> ${s.lines}`));
  for (const r of reach) console.log("  *", JSON.stringify(r));
  for (const r of x.ranges) console.log("   pick", `${r.path}:${r.start}-${r.end}`, "|", r.how);
}

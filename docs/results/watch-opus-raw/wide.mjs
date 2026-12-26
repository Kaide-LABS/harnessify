// Two free rules on what was picked, tried on the stored answers without a model: short picks made wider, and how right the picks of both models are. Made after the paid run.
//   node --no-warnings wide.mjs <work>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isFound, precisionOf, toLines } from "../../../bench/score.ts";
const work = process.argv[2];
const files = new Map();
const linesOf = (repo, path) => files.get(`${repo}/${path}`) ?? files.set(`${repo}/${path}`, toLines(readFileSync(join(work, "repos", repo, path), "utf8"))).get(`${repo}/${path}`);
for (const [set, key, list] of [["set 2", "questions.json", [["Haiku, both rounds", ["../find-order-paid-raw/order-1.jsonl", "../find-order-paid-raw/order-2.jsonl"]], ["Opus", ["pick.jsonl"]]]], ["set 1", "questions-1.json", [["Haiku", ["haiku-1.jsonl"]], ["Opus", ["pick-1.jsonl"]]]]]) {
  const qs = new Map(JSON.parse(readFileSync(join(work, "labels", key), "utf8")).queries.map((q) => [q.id, q]));
  for (const [name, from] of list) {
    const rows = from.flatMap((f) => readFileSync(new URL(f, import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l))).filter((r) => r.path === 5);
    let picks = 0, wrong = 0, elsewhere = 0, short = 0;
    for (const r of rows) for (const a of r.ranges) { const e = qs.get(r.id).expect; picks++; if (a.end - a.start < 3) short++; if (!e.some((x) => x.path === a.path && a.start <= x.endLine + 10 && a.end >= x.startLine - 10)) { wrong++; if (!e.some((x) => x.path === a.path)) elsewhere++; } }
    console.log(`\n${set}, ${name}: ${picks} picks, ${Math.round((100 * wrong) / picks)}% beside the point, ${Math.round((100 * elsewhere) / picks)}% in a file without a needed place, ${Math.round((100 * short) / picks)}% of 1 to 3 lines`);
    for (const least of [1, 8, 12, 20]) {
      let found = 0, places = 0, good = 0, all = 0;
      for (const r of rows) {
        const q = qs.get(r.id);
        const wide = r.ranges.map((a) => { const more = Math.max(0, least - (a.end - a.start + 1)); return { path: a.path, start: Math.max(1, a.start - Math.floor(more / 2)), end: Math.min(linesOf(q.repo, a.path).length, a.end + Math.ceil(more / 2)) }; });
        places += q.expect.length; found += q.expect.filter((e) => isFound(e, wide)).length;
        const p = precisionOf(q.expect, wide, (path) => linesOf(q.repo, path)); good += p.good; all += p.all;
      }
      console.log(`  at least ${String(least).padStart(2)} lines a pick: places ${found} of ${places} (${((100 * found) / places).toFixed(1)}%), precision ${((100 * good) / all).toFixed(1)}%, tokens ${Math.round(all / rows.length)}`);
    }
  }
}

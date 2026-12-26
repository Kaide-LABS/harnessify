// Requirement S-8 of the scout spec (and S-5, S-7 with it): is the scout of `hfy find` right often enough? Real calls to the model that ~/.config/hfy/config.json
// names (without that file: `claude -p --model haiku`). Each question is asked as new. Today's search is scored beside it with the same budget.
//
//   node --no-warnings bench/find.ts --questions practice.json --root express=/repos/express ... [--max-usd 3] [--budget 2500] [--detail]
//
// Like score.ts it leaves its indexes in the system's temporary folder.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HfyIndex } from "../src/index.ts";
import { buildPack } from "../src/pack.ts";
import { back, config, destination, most } from "../src/scout/back.ts";
import type { Ask } from "../src/scout/back.ts";
import { find } from "../src/scout/find.ts";
import { DEFAULTS } from "../src/scout/install.ts";
import { layer } from "../src/scout/state.ts";
import { args, isCode, isFound, loadQuestions, precisionOf, rootsFrom, toLines } from "./score.ts";
import type { Question, Range } from "./score.ts";

const a = args(process.argv);
const roots = rootsFrom(a.many("root"));
const files = a.many("questions");
if (files.length === 0 || Object.keys(roots).length === 0) {
  console.error("usage: find.ts --questions FILE --root repo=dir [--root ...] [--max-usd 3] [--budget 2500] [--detail]");
  process.exit(2);
}
const budget = Number(a.one("budget", "2500"));
const limit = Number(a.one("max-usd", "3"));
const c = config();
const { qs, skipped } = loadQuestions(files, roots);
if (skipped.length > 0) console.log(`skipped, no --root: ${skipped.join(", ")}`);
const work = mkdtempSync(join(tmpdir(), "hfy-find-bench-"));
let spent = 0;
let calls = 0;
interface Done { q: Question; path: number; scout: string; reason: string; ms: number; usd: number; calls: number; find: Range[]; today: Range[] }
const done: Done[] = [];
for (const [repo, root] of Object.entries(roots)) {
  const ix = new HfyIndex(root, join(work, `${repo}.db`));
  ix.update();
  const real = back(c, root);
  // a call without a reported price counts as the most it can have cost
  const ask: Ask = async (prompt, ms) => {
    const top = most(c, prompt);
    if (spent + top > limit) throw new Error("the money for this run is spent");
    calls++;
    spent += top;
    const r = await real(prompt, ms);
    spent += (r.usd ?? top) - top;
    return r;
  };
  for (const q of qs.filter((x) => x.repo === repo && isCode(x))) {
    const db = layer({ root, dir: join(work, q.id), exclude: null } as never);
    const before = [spent, calls] as const;
    const t = performance.now();
    const r = await find({ ix, db, ask, why: "", limits: DEFAULTS, timeout: c.timeout }, q.query, budget);
    db.close();
    done.push({
      q, path: r.path, scout: r.scout, reason: r.reason, ms: performance.now() - t, usd: spent - before[0], calls: calls - before[1],
      find: r.ranges.map((x) => ({ path: x.path, start: x.from, end: x.to })),
      today: buildPack(ix, q.query, { budget, save: false }).items.map((i) => ({ path: i.path, start: i.start, end: i.end })),
    });
  }
  ix.close();
}

const share = (n: number, of: number): string => `${((100 * n) / Math.max(1, of)).toFixed(1)}% (${Math.round(n)}/${Math.round(of)})`;
function row(name: string, set: readonly Done[], of: (d: Done) => Range[]): string {
  let [found, ranges, good, all, right] = [0, 0, 0, 0, 0];
  for (const d of set) {
    found += d.q.expect.filter((e) => isFound(e, of(d))).length;
    ranges += d.q.expect.length;
    const p = precisionOf(d.q.expect, of(d), (path) => toLines(readFileSync(join(roots[d.q.repo] as string, path), "utf8")));
    good += p.good;
    all += p.all;
    if (d.q.expect.some((e) => of(d).some((r) => r.path === e.path))) right++;
  }
  return `| ${name} | ${set.length} | ${share(found, ranges)} | ${share(good, all)} | ${share(right, set.length)} |`;
}
const plain = done.filter((d) => d.path !== 2);
console.log(`scout: ${destination(c)}; budget ${budget} tokens\n\n| | questions | recall of required ranges (mark 60%) | precision, tokens (mark 60%) | right file (mark 85%) |\n|---|---:|---:|---:|---:|`);
console.log([row("plain words, hfy find", plain, (d) => d.find), row("plain words, today's search", plain, (d) => d.today), row("all, hfy find", done, (d) => d.find), row("all, today's search", done, (d) => d.today)].join("\n"));
const asked = done.filter((d) => d.calls > 0);
const times = asked.map((d) => d.ms / 1000).sort((x, y) => x - y);
const at = (p: number): string => (times[Math.min(times.length - 1, Math.floor(times.length * p))] ?? 0).toFixed(1);
console.log(`\nquestions that asked the scout: ${asked.length}, calls: ${calls}, failed: ${asked.filter((d) => d.scout === "failed").length}\ntime: median ${at(0.5)} s, 95th percentile ${at(0.95)} s\ncost: mean ${((100 * asked.reduce((n, d) => n + d.usd, 0)) / Math.max(1, asked.length)).toFixed(3)} cent, in all $${spent.toFixed(4)}`);
if (a.has("detail")) for (const d of done) console.log(JSON.stringify({ id: d.q.id, path: d.path, scout: d.scout, reason: d.reason, s: +(d.ms / 1000).toFixed(1), cent: +(d.usd * 100).toFixed(3), required: d.q.expect.length, found: d.q.expect.filter((e) => isFound(e, d.find)).length, today: d.q.expect.filter((e) => isFound(e, d.today)).length }));

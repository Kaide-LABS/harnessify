// SW5 step 11: the comparison's arithmetic, from canned results. The pass bar is the plan's (section 4): median wall time at most 75% of
// sequential, tokens at most 115%, and zero extra missed defects.

import { test } from "node:test";
import assert from "node:assert/strict";
import { median, parseCompareArgs, renderMarkdown, summarise, type RunMeasure } from "./compare.ts";

const TASKS = ["t1", "t2", "t3", "t4", "t5"];
const DEFECT_TASKS = new Set(["t3", "t5"]);

/** Three sequential and three parallel runs of every task: sequential wall `seqWall`, parallel `seqWall * wallRatio`, the same for tokens. */
function canned(wallRatio: number, tokenRatio: number, parMisses = 0, seqMisses = 0): RunMeasure[] {
  const runs: RunMeasure[] = [];
  let seqMissed = 0;
  let parMissed = 0;
  TASKS.forEach((task, t) => {
    const seqWall = 100_000 * (t + 1);
    const seqTokens = 50_000 * (t + 1);
    for (let rep = 1; rep <= 3; rep++) {
      const jitter = rep === 1 ? 0.9 : rep === 2 ? 1 : 1.3;
      const defect = DEFECT_TASKS.has(task);
      const seqCaught = !(defect && seqMissed < seqMisses && (seqMissed += 1) > 0);
      const parCaught = !(defect && parMissed < parMisses && (parMissed += 1) > 0);
      runs.push({ task, mode: "sequential", rep, wallMs: seqWall * jitter, tokens: seqTokens * jitter, defectTask: defect, defectCaught: defect ? seqCaught : null, ok: true, problems: [] });
      runs.push({ task, mode: "parallel", rep, wallMs: seqWall * jitter * wallRatio, tokens: seqTokens * jitter * tokenRatio, defectTask: defect, defectCaught: defect ? parCaught : null, ok: true, problems: [] });
    }
  });
  return runs;
}

test("median: odd and even counts, and order does not matter", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([7]), 7);
  assert.ok(Number.isNaN(median([])));
});

test("a parallel build at 60% of the wall time and 110% of the tokens, missing nothing more, passes the bar", () => {
  const r = summarise(canned(0.6, 1.1), 2);
  assert.ok(Math.abs(r.wallRatio - 0.6) < 1e-9, String(r.wallRatio));
  assert.ok(Math.abs(r.tokenRatio - 1.1) < 1e-9, String(r.tokenRatio));
  assert.equal(r.extraMissed, 0);
  assert.equal(r.criteria.wall.pass, true);
  assert.equal(r.criteria.tokens.pass, true);
  assert.equal(r.criteria.defects.pass, true);
  assert.equal(r.pass, true);
  assert.equal(r.runsPerMode.sequential, 15);
  assert.equal(r.runsPerMode.parallel, 15);
});

test("exactly 75% wall and exactly 115% tokens still pass: the bar is 'at most'", () => {
  const r = summarise(canned(0.75, 1.15), 2);
  assert.equal(r.criteria.wall.pass, true, String(r.wallRatio));
  assert.equal(r.criteria.tokens.pass, true, String(r.tokenRatio));
  assert.equal(r.pass, true);
});

test("fails on tokens just over the bar: 118% of sequential", () => {
  const r = summarise(canned(0.5, 1.18), 2);
  assert.equal(r.criteria.tokens.pass, false, String(r.tokenRatio));
  assert.equal(r.pass, false);
});

test("fails on wall time alone: 80% of sequential", () => {
  const r = summarise(canned(0.8, 1.0), 2);
  assert.equal(r.criteria.wall.pass, false);
  assert.equal(r.criteria.tokens.pass, true);
  assert.equal(r.criteria.defects.pass, true);
  assert.equal(r.pass, false);
});

test("fails on tokens alone: 130% of sequential", () => {
  const r = summarise(canned(0.5, 1.3), 2);
  assert.equal(r.criteria.wall.pass, true);
  assert.equal(r.criteria.tokens.pass, false);
  assert.equal(r.criteria.defects.pass, true);
  assert.equal(r.pass, false);
});

test("fails on defects alone: parallel misses one planted defect more than sequential", () => {
  const r = summarise(canned(0.5, 1.0, 2, 1), 2);
  assert.equal(r.missed.sequential, 1);
  assert.equal(r.missed.parallel, 2);
  assert.equal(r.extraMissed, 1);
  assert.equal(r.criteria.wall.pass, true);
  assert.equal(r.criteria.tokens.pass, true);
  assert.equal(r.criteria.defects.pass, false);
  assert.equal(r.pass, false);
});

test("parallel missing fewer defects than sequential is not an extra miss", () => {
  const r = summarise(canned(0.5, 1.0, 0, 2), 2);
  assert.equal(r.extraMissed, 0);
  assert.equal(r.criteria.defects.pass, true);
});

test("the ratio is the median of the per-task ratios of medians, so one slow repetition does not decide it", () => {
  const runs = canned(0.6, 1.0);
  const slow = runs.find((r) => r.task === "t1" && r.mode === "parallel" && r.rep === 3);
  assert.ok(slow !== undefined);
  (slow as { wallMs: number }).wallMs = 10_000_000;
  const r = summarise(runs, 2);
  assert.ok(Math.abs(r.wallRatio - 0.6) < 1e-9, String(r.wallRatio));
});

test("the markdown table names every criterion with its value and PASS or FAIL", () => {
  const md = renderMarkdown(summarise(canned(0.8, 1.3, 1, 0), 2));
  assert.match(md, /\| Wall time \(median, parallel \/ sequential\) \| 80\.0% \| <= 75% \| FAIL \|/);
  assert.match(md, /\| Tokens \(median, parallel \/ sequential\) \| 130\.0% \| <= 115% \| FAIL \|/);
  assert.match(md, /\| Extra missed defects \| 1 \| 0 \| FAIL \|/);
  assert.match(md, /Overall: FAIL/);
});

test("arguments: defaults are fake, 2 parts, 3 repetitions; --parts takes 2, 3 or 4 and nothing else", () => {
  const d = parseCompareArgs([]);
  assert.equal(d.mode, "fake");
  assert.equal(d.parts, 2);
  assert.equal(d.reps, 3);
  assert.equal(parseCompareArgs(["--parts", "3"]).parts, 3);
  assert.equal(parseCompareArgs(["--parts", "4"]).parts, 4);
  assert.throws(() => parseCompareArgs(["--parts", "5"]), /--parts/);
  assert.equal(parseCompareArgs(["--real", "--yes-spend"]).mode, "real");
  assert.equal(parseCompareArgs(["--dry-run"]).mode, "dry-run");
});

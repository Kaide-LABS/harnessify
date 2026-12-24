import { test } from "node:test";
import assert from "node:assert/strict";
import { fileHitAt, isFound, packRanked, precisionOf } from "../bench/score.ts";

const e = (path: string, startLine: number, endLine: number) => ({ path, startLine, endLine });
const r = (path: string, start: number, end: number) => ({ path, start, end });

test("scorer: file recall@k counts k hits, not k distinct files", () => {
  const hits = [r("a", 1, 2), r("a", 3, 4), r("a", 5, 6), r("b", 1, 2)];
  assert.equal(fileHitAt([e("b", 1, 2)], hits, 3), false); // b is the 2nd file but only the 4th hit
  assert.equal(fileHitAt([e("b", 1, 2)], hits, 4), true);
});

test("scorer: a range is found at half its lines, over several pack ranges", () => {
  assert.equal(isFound(e("a", 1, 10), [r("a", 1, 2), r("a", 8, 10)]), true);
  assert.equal(isFound(e("a", 1, 10), [r("a", 1, 4), r("b", 5, 10)]), false);
});

test("scorer: precision counts lines within 10 lines of a required range, and no line twice", () => {
  const lines = Array.from({ length: 40 }, () => "abc");
  assert.deepEqual(precisionOf([e("a", 11, 11)], [r("a", 1, 40), r("a", 1, 40)], () => lines), { good: 21, all: 40 });
});

test("scorer: ranked hits fill the budget and never exceed it", () => {
  const lines = Array.from({ length: 200 }, () => "x".repeat(39));
  const p = packRanked([r("a", 1, 50), r("a", 51, 150), r("a", 151, 160)], 800, () => lines);
  assert.deepEqual(p, [r("a", 1, 50), r("a", 151, 160)]);
});

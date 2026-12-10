import assert from "node:assert/strict";
import { repoArg, load, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { median, movingAverage } = await load(repo, "src/series.js");

await runChecks([
  ["AC1 odd and even", () => {
    assert.equal(median([9, 1, 5]), 5);
    assert.equal(median([10, 2, 4, 8]), 6);
  }],
  ["AC2 empty", () => assert.equal(median([]), null)],
  ["AC3 no mutation", () => {
    const a = [3, 2, 1];
    median(a);
    assert.deepEqual(a, [3, 2, 1]);
  }],
  ["AC4 length n - window + 1", () => {
    assert.equal(movingAverage([1, 2, 3, 4, 5], 2).length, 4);
    assert.deepEqual(movingAverage([2, 4, 6, 8], 4), [5]);
  }],
  ["AC5 window larger than input", () => {
    assert.deepEqual(movingAverage([1, 2, 3], 4), []);
    assert.deepEqual(movingAverage([], 3), []);
  }],
  ["AC6 window rules", () => {
    for (const w of [0, -1, 2.5, NaN, undefined]) assert.throws(() => movingAverage([1, 2], w), RangeError);
  }],
  ["AC7 non-arrays", () => {
    assert.throws(() => median({ length: 2 }), TypeError);
    assert.throws(() => movingAverage("12", 1), TypeError);
  }],
]);

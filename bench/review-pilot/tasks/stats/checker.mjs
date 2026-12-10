import assert from "node:assert/strict";
import { repoArg, load, runChecks } from "../_kit.mjs";

const repo = repoArg();
const { summarize } = await load(repo, "src/stats.js");
const { describe } = await load(repo, "src/describe.js");
const NOTHING = { count: 0, min: null, max: null, mean: null, median: null };

await runChecks([
  ["AC1 basic", () => assert.deepEqual(summarize([5, 1, 3]), { count: 3, min: 1, max: 5, mean: 3, median: 3 })],
  ["AC2 even median", () => assert.equal(summarize([1, 2, 3, 10]).median, 2.5)],
  ["AC3 ignores bad entries", () => assert.equal(summarize([1, NaN, "2", 3]).count, 2)],
  ["AC4 empty array", () => assert.deepEqual(summarize([]), NOTHING)],
  ["AC4 only NaN", () => assert.deepEqual(summarize([NaN]), NOTHING)],
  ["AC4 only non-numbers", () => assert.deepEqual(summarize([null, undefined, "a", Infinity]), NOTHING)],
  ["AC5 no mutation", () => {
    const a = [3, 1, 2];
    summarize(a);
    assert.deepEqual(a, [3, 1, 2]);
  }],
  ["AC6 non-array", () => assert.throws(() => summarize({}), TypeError)],
  ["AC7 describe of nothing usable", () => assert.equal(describe(summarize([NaN, null])), "no data")],
]);

import test from "node:test";
import assert from "node:assert/strict";
import { summarize } from "../src/stats.js";
import { describe } from "../src/describe.js";

test("summarizes a list", () => {
  assert.deepEqual(summarize([3, 1, 2]), { count: 3, min: 1, max: 3, mean: 2, median: 2 });
});

test("median of an even count is the mean of the middle two", () => {
  assert.equal(summarize([4, 1, 3, 2]).median, 2.5);
});

test("an empty array summarises to nulls", () => {
  assert.deepEqual(summarize([]), { count: 0, min: null, max: null, mean: null, median: null });
});

test("bad entries are ignored", () => {
  assert.deepEqual(summarize([1, NaN, 3, null, undefined, "x", Infinity]), { count: 2, min: 1, max: 3, mean: 2, median: 2 });
});

test("the input array is not modified", () => {
  const input = [3, 1, 2];
  summarize(input);
  assert.deepEqual(input, [3, 1, 2]);
});

test("non-arrays are refused", () => {
  assert.throws(() => summarize("123"), TypeError);
  assert.throws(() => summarize(null), TypeError);
});

test("describe", () => {
  assert.equal(describe(summarize([1, 2])), "n=2 mean=1.50");
  assert.equal(describe(summarize([])), "no data");
});

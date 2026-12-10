import test from "node:test";
import assert from "node:assert/strict";
import { median, movingAverage } from "../src/series.js";

test("median", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([7]), 7);
  assert.equal(median([]), null);
});

test("median leaves its input alone", () => {
  const input = [3, 1, 2];
  median(input);
  assert.deepEqual(input, [3, 1, 2]);
});

test("movingAverage", () => {
  assert.deepEqual(movingAverage([1, 2, 3, 4], 2), [1.5, 2.5, 3.5]);
  assert.deepEqual(movingAverage([1, 2, 3], 3), [2]);
  assert.deepEqual(movingAverage([1, 2, 3], 1), [1, 2, 3]);
  assert.deepEqual(movingAverage([1, 2], 3), []);
  assert.deepEqual(movingAverage([], 1), []);
});

test("bad arguments", () => {
  assert.throws(() => movingAverage([1], 0), RangeError);
  assert.throws(() => movingAverage([1], 1.5), RangeError);
  assert.throws(() => movingAverage([1], "2"), RangeError);
  assert.throws(() => median("abc"), TypeError);
  assert.throws(() => movingAverage(null, 2), TypeError);
});

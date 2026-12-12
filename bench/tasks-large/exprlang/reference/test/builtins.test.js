import { test } from "node:test";
import assert from "node:assert/strict";
import { builtins, show, truthy, RuntimeError } from "../src/builtins.js";

const bad = (fn) => assert.throws(fn, (e) => e instanceof RuntimeError);

test("len, abs, floor, min, max", () => {
  assert.equal(builtins.len("abc"), 3);
  assert.equal(builtins.len([1, 2]), 2);
  assert.equal(builtins.abs(-2), 2);
  assert.equal(builtins.floor(2.7), 2);
  assert.equal(builtins.min(3, 1, 2), 1);
  assert.equal(builtins.max(3, 1, 2), 3);
  bad(() => builtins.len(5));
  bad(() => builtins.min());
  bad(() => builtins.max(1, "a"));
});

test("map, filter, reduce, range, append, join", () => {
  assert.deepEqual(builtins.map((x) => x + 1, [1, 2]), [2, 3]);
  assert.deepEqual(builtins.filter((x) => x % 2, [1, 2, 3]), [1, 3]);
  assert.equal(builtins.reduce((a, x) => a + x, [1, 2, 3], 10), 16);
  assert.deepEqual(builtins.range(3), [0, 1, 2]);
  assert.deepEqual(builtins.range(2, 5), [2, 3, 4]);
  assert.deepEqual(builtins.range(5, 2), []);
  assert.deepEqual(builtins.append([1], 2), [1, 2]);
  assert.equal(builtins.join([1, "a", null], "-"), "1-a-null");
  bad(() => builtins.range(1.5));
  bad(() => builtins.map(1, [1]));
  bad(() => builtins.reduce((a) => a, [1]));
});

test("show and truthy", () => {
  assert.equal(show(1.5), "1.5");
  assert.equal(show(null), "null");
  assert.equal(show(true), "true");
  assert.equal(show(["a", 1, [null]]), '["a", 1, [null]]');
  assert.equal(show(() => 1), "<fn>");
  assert.deepEqual([0, "", [], null, false].map(truthy), [false, false, false, false, false]);
  assert.deepEqual([1, "a", [0], true].map(truthy), [true, true, true, true]);
});

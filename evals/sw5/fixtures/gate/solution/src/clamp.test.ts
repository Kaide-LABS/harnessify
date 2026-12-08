import { test } from "node:test";
import assert from "node:assert/strict";
import { clamp } from "./clamp.ts";

test("clamp keeps a value inside the range", () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
});

test("clamp refuses a range whose min is above its max", () => {
  assert.throws(() => clamp(1, 3, 0), RangeError);
});
